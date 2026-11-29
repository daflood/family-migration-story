// Make the narration, one WAV per subtitle line, then write src/data/timeline.json
// (frame timings for every line and scene). Nothing leaves the machine.
//
// usage:
//   node scripts/gen-vo.mjs --engine say   --voice Samantha           # macOS built-in voices, any installed language
//   node scripts/gen-vo.mjs --engine yazgi --voice male-01            # Turkish, open-source yazgi-tts-1 (best Turkish quality)
//   node scripts/gen-vo.mjs --engine recorded --dir recordings        # a human narrator: one recording per line (see below)
//   node scripts/gen-vo.mjs --timeline-only                           # re-time after editing story.json without re-synthesizing
//   ... --only intro-2,harbor-1                                       # redo just these lines
//
// Defaults follow src/data/meta.json "lang": Turkish uses yazgi, every other language uses `say` with a voice for
// that language (en: Samantha, en-GB: Daniel, de: Anna, tr: Yelda; see scripts/vo-files.mjs).
//
// Recorded narration (--engine recorded):
//   Record each line as its own file named after its line id, "<scene id>-<n>" (the n-th line of that scene), e.g.
//   recordings/intro-1.m4a, recordings/intro-2.wav; a sorting prefix such as "007_intro-1.m4a" is fine.
//   Accepted: .wav .m4a .aiff .aif .mp3 .flac .caf. `npm run script` writes the numbered list of lines and file names.
//   Each recording is converted to 48 kHz mono WAV, leading/trailing silence is trimmed conservatively (keeps 0.2 s
//   before and 0.3 s after the voice), and durations go into timeline.json exactly as for the TTS engines.
//   Lines without a recording get a `say` placeholder (--placeholder-voice, default for the language) and are listed.
//   --even-levels       bring every recorded line to the median loudness of the takes (linear gain, peak-safe)
//   --trim-db -50       silence threshold for the trim in dB (lower = trims less; the run suggests a value if the room is noisy)
//   Every run in this mode redoes all lines (or the --only ones), so a new or re-recorded take is always picked up.
//
// yazgi needs the venv from the skill's setup_tts.sh (or set FMS_TTS_PYTHON to a python that has yazgi-tts).
// Per-line seed overrides (yazgi): scripts/seeds.json  {"giris-2": 11}
// Where each line's audio came from is kept in src/data/vo-sources.json (read by npm run check and npm run script).
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defaultSayVoice, lineList, matchRecordings, readMeta, readSources, SOURCES } from "./vo-files.mjs";

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const LANG = String(readMeta().lang || "en");
const SAY_DEFAULT = defaultSayVoice(LANG);
const ENGINE = opt("--engine", LANG.toLowerCase().startsWith("tr") ? "yazgi" : "say");
const VOICE = opt("--voice", ENGINE === "yazgi" ? "male-01" : SAY_DEFAULT);
const ONLY = opt("--only") ? new Set(opt("--only").split(",")) : null;
const TIMELINE_ONLY = args.includes("--timeline-only");
const REC_DIR = opt("--dir", "recordings");
const PH_VOICE = opt("--placeholder-voice", SAY_DEFAULT);
const TRIM_DB = parseFloat(opt("--trim-db", "-50"));

const FPS = 30;
const LEAD = 0.7, GAP = 0.5, TAIL = 1.1, CARD_LEAD = 2.1; // seconds
const story = JSON.parse(fs.readFileSync("src/data/story.json", "utf8"));
const seeds = fs.existsSync("scripts/seeds.json") ? JSON.parse(fs.readFileSync("scripts/seeds.json", "utf8")) : {};
fs.mkdirSync("public/vo", { recursive: true });
fs.mkdirSync(".vo-tmp", { recursive: true });

const lines = lineList(story).map(({ base, text }) => ({ base, text, seed: seeds[base] ?? 7 }));
fs.writeFileSync(".vo-tmp/all-lines.json", JSON.stringify(lines, null, 1));
if (ONLY) for (const id of ONLY) if (!lines.some((l) => l.base === id)) throw new Error(`--only: no line "${id}" in story.json`);

const dur = (f) => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
const sources = readSources();
const notes = []; // printed after the timeline line

const sayLines = (list, voice) => {
  for (const l of list) {
    fs.writeFileSync(".vo-tmp/line.txt", l.text);
    execFileSync("say", ["-v", voice, "-f", ".vo-tmp/line.txt", "-o", `.vo-tmp/${l.base}.aiff`]);
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `.vo-tmp/${l.base}.aiff`, `.vo-tmp/${l.base}.wav`]);
    console.log(l.base);
  }
};

// integrated loudness (LUFS) and sample peak (dBFS) of a file, from ffmpeg's ebur128 summary
const lufs = (f) => {
  const err = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", f, "-af", "ebur128=peak=sample", "-f", "null", "-"], { encoding: "utf8" }).stderr || "";
  const sum = err.slice(err.lastIndexOf("Summary:"));
  const I = parseFloat((sum.match(/I:\s+(-?[\d.]+)\s+LUFS/) || [])[1]);
  const peak = parseFloat((sum.match(/Peak:\s+(-?[\d.]+)\s+dBFS/) || [])[1]);
  return { I: Number.isFinite(I) && I > -70 ? I : null, peak: Number.isFinite(peak) ? peak : null };
};

// RMS level (dB) of the first 0.25 s of a file, or of the last 0.25 s with end=true: an estimate of the room noise
const edgeRms = (f, end) => {
  const af = `${end ? "areverse," : ""}atrim=0:0.25,astats=metadata=0:reset=0`;
  const err = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", f, "-af", af, "-f", "null", "-"], { encoding: "utf8" }).stderr || "";
  const m = [...err.matchAll(/RMS level dB:\s+(-?[\d.]+|-inf)/g)].pop();
  return m && m[1] !== "-inf" ? parseFloat(m[1]) : -120;
};

// Convert one human recording to .vo-tmp/<id>.wav: 48 kHz mono, conservative silence trim at both ends.
const importRecording = (id, src) => {
  const raw = `.vo-tmp/${id}.raw.wav`, out = `.vo-tmp/${id}.wav`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", src, "-vn", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s24le", raw]);
  const rawDur = dur(raw);
  if (!(rawDur > 0)) throw new Error(`${src}: no audio`);
  const floor = Math.min(edgeRms(raw, false), edgeRms(raw, true));
  // trim the start, then reverse and trim the end; start_duration ignores clicks shorter than 30 ms
  const sr = (keep) => `silenceremove=start_periods=1:start_duration=0.03:start_threshold=${TRIM_DB}dB:start_silence=${keep}:detection=rms:window=0.02`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", raw, "-af", `${sr(0.2)},areverse,${sr(0.3)},areverse`, "-c:a", "pcm_s24le", out]);
  let d = fs.existsSync(out) ? dur(out) : 0;
  if (!(d >= 0.3)) {
    fs.copyFileSync(raw, out);
    notes.push(`${id}: trimming left ${(d || 0).toFixed(2)} s of ${rawDur.toFixed(2)} s, so the recording is used untrimmed. Is it silent or very quiet? (or try --trim-db -60)`);
    d = rawDur;
  } else if (rawDur - d > 4) {
    notes.push(`${id}: trimmed ${(rawDur - d).toFixed(1)} s of silence (${rawDur.toFixed(1)} s -> ${d.toFixed(1)} s); listen to public/vo/${id}.wav to be sure nothing was cut`);
  }
  fs.rmSync(raw);
  return { d, cut: rawDur - d, floor };
};

if (!TIMELINE_ONLY) {
  let todo;
  if (ENGINE === "recorded") {
    todo = ONLY ? lines.filter((l) => ONLY.has(l.base)) : lines;
    if (!fs.existsSync(REC_DIR) || !fs.statSync(REC_DIR).isDirectory()) throw new Error(`no recordings folder "${REC_DIR}" (pass --dir <folder>)`);
    const { found, dupes, unknown } = matchRecordings(REC_DIR, lines.map((l) => l.base));
    for (const [id, files] of dupes) notes.push(`${id}: ${files.length} recordings (${files.join(", ")}); used the newest, ${files[0]}`);
    if (unknown.length) notes.push(`files in ${REC_DIR} that match no line id (typo? renumbered scene?): ${unknown.join(", ")}`);
    const rec = todo.filter((l) => found.has(l.base));
    const missing = todo.filter((l) => !found.has(l.base));
    const uncut = [], floors = [];
    for (const l of rec) {
      const src = found.get(l.base), file = path.relative(process.cwd(), src), mtime = Math.round(fs.statSync(src).mtimeMs);
      const { d, cut, floor } = importRecording(l.base, src);
      floors.push(floor);
      // keep the text as it was when this take was first imported, so a later text change is caught
      const prev = sources[l.base];
      const same = prev?.engine === "recorded" && prev.file === file && prev.mtime === mtime;
      sources[l.base] = { engine: "recorded", file, mtime, text: same ? prev.text : l.text };
      if (cut < 0.1) uncut.push(l.base);
      console.log(`${l.base}\t${d.toFixed(2)} s\t(trimmed ${cut.toFixed(2)} s)\t<- ${path.basename(src)}`);
    }
    // room noise near or above the trim threshold means silence is only partly trimmed
    const fl = floors.filter((x) => x > -100).sort((a, b) => a - b), medFloor = fl.length ? fl[Math.floor(fl.length / 2)] : -120;
    if (medFloor > TRIM_DB - 6 && medFloor < -25)
      notes.push(`room noise in the takes is about ${medFloor.toFixed(0)} dB, close to or above the trim threshold (${TRIM_DB} dB), so silence at the ends may not be trimmed fully; try --trim-db ${Math.round(medFloor + 8)}`);
    else if (uncut.length >= 2 && uncut.length >= rec.length / 2)
      notes.push(`no silence was trimmed from ${uncut.length} of ${rec.length} takes (${uncut.slice(0, 6).join(", ")}${uncut.length > 6 ? ", …" : ""}); fine if they start and end right on the voice`);
    const lv = rec.map((l) => ({ id: l.base, ...lufs(`.vo-tmp/${l.base}.wav`) })).filter((x) => x.I !== null);
    // reference level: the median of every recorded line, including ones recorded earlier and not redone now (--only)
    const recIds = new Set(rec.map((l) => l.base));
    const older = lines.filter((l) => !recIds.has(l.base) && sources[l.base]?.engine === "recorded" && fs.existsSync(`public/vo/${l.base}.wav`));
    const all = [...lv.map((x) => x.I), ...older.map((l) => lufs(`public/vo/${l.base}.wav`).I).filter((I) => I !== null)].sort((a, b) => a - b);
    const med = all.length ? all[Math.floor(all.length / 2)] : 0;
    if (args.includes("--even-levels")) {
      for (const x of lv) {
        // cap the correction at +-12 dB and never push a peak above -1 dBFS
        const g = Math.max(-12, Math.min(12, med - x.I, x.peak === null ? 12 : -1 - x.peak));
        if (Math.abs(g) < 0.5) continue;
        execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `.vo-tmp/${x.id}.wav`, "-af", `volume=${g.toFixed(2)}dB`, "-c:a", "pcm_s24le", `.vo-tmp/${x.id}.lvl.wav`]);
        fs.renameSync(`.vo-tmp/${x.id}.lvl.wav`, `.vo-tmp/${x.id}.wav`);
        console.log(`${x.id}\tlevel ${x.I.toFixed(1)} LUFS -> ${g > 0 ? "+" : ""}${g.toFixed(1)} dB`);
      }
    } else if (lv.length > 2) {
      const off = lv.filter((x) => Math.abs(x.I - med) > 4);
      if (off.length) notes.push(`loudness differs by more than 4 LU from the other takes: ${off.map((x) => `${x.id} (${x.I - med > 0 ? "+" : ""}${(x.I - med).toFixed(1)})`).join(", ")}; re-record or add --even-levels`);
    }
    if (missing.length) {
      console.log(`placeholder voice (say/${PH_VOICE}) for ${missing.length} line(s) without a recording:`);
      sayLines(missing, PH_VOICE);
      for (const l of missing) sources[l.base] = { engine: "say", voice: PH_VOICE, text: l.text, placeholder: true };
    }
  } else {
    todo = ONLY ? lines.filter((l) => ONLY.has(l.base)) : lines.filter((l) => !fs.existsSync(`public/vo/${l.base}.wav`) || args.includes("--all"));
    if (!ONLY && !args.includes("--all") && todo.length < lines.length) console.log(`${lines.length - todo.length} lines already exist (use --all to redo them)`);
    if (todo.length && ENGINE === "yazgi") {
      const py = process.env.FMS_TTS_PYTHON || path.join(os.homedir(), ".cache/family-migration-story/venv/bin/python");
      if (!fs.existsSync(py)) throw new Error(`no TTS python at ${py}: run the skill's scripts/setup_tts.sh first`);
      fs.writeFileSync(".vo-tmp/lines.json", JSON.stringify(todo, null, 1));
      execFileSync(py, ["-I", "scripts/tts_yazgi.py", ".vo-tmp/lines.json", ".vo-tmp", VOICE], { stdio: ["ignore", "inherit", "inherit"] });
    } else if (todo.length && ENGINE === "say") {
      sayLines(todo, VOICE);
    } else if (todo.length) {
      throw new Error(`unknown engine ${ENGINE} (say | yazgi | recorded)`);
    }
    for (const l of todo) sources[l.base] = { engine: ENGINE, voice: VOICE, text: l.text };
  }
  for (const l of todo) {
    // 48 kHz mono, with 30 ms fades so cuts never click
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `.vo-tmp/${l.base}.wav`, "-af", "afade=t=in:d=0.03,areverse,afade=t=in:d=0.03,areverse",
      "-ar", "48000", "-ac", "1", `public/vo/${l.base}.wav`]);
  }
  const ids = new Set(lines.map((l) => l.base));
  for (const k of Object.keys(sources)) if (!ids.has(k)) delete sources[k]; // lines no longer in story.json
  fs.writeFileSync(SOURCES, JSON.stringify(sources, null, 1));
}

// ---- timeline ----
const scenes = [];
let cursor = 0;
for (const sc of story) {
  let t = LEAD + (sc.card ? CARD_LEAD : 0);
  const out = (sc.say || []).map((text, k) => {
    const f = `public/vo/${sc.id}-${k + 1}.wav`;
    if (!fs.existsSync(f)) throw new Error(`missing ${f}: run without --timeline-only`);
    const d = dur(f);
    const line = { file: `vo/${sc.id}-${k + 1}.wav`, text, from: Math.round(t * FPS), frames: Math.ceil(d * FPS) };
    t += d + GAP;
    return line;
  });
  const frames = out.length ? Math.ceil((t - GAP + TAIL) * FPS) : Math.round((sc.dur || 6) * FPS);
  scenes.push({ id: sc.id, from: cursor, frames, lines: out });
  cursor += frames;
}
// "voice" names what made the audio now in public/vo, e.g. "say/Samantha" or "recorded + say/Samantha"
const kinds = [...new Set(lines.map((l) => sources[l.base]).filter(Boolean).map((s) => (s.engine === "recorded" ? "recorded" : `${s.engine}/${s.voice}`)))];
const voice = kinds.join(" + ") || `${ENGINE}/${VOICE}`;
fs.writeFileSync("src/data/timeline.json", JSON.stringify({ fps: FPS, total: cursor, voice, scenes }, null, 1));
console.log(`timeline: ${(cursor / FPS).toFixed(1)} s, ${lines.length} lines, ${scenes.length} scenes`);

// warnings last, so they are the last thing on screen
for (const n of notes) console.log(`NOTE  ${n}`);
const stale = lines.filter((l) => sources[l.base]?.engine === "recorded" && sources[l.base].text !== l.text).map((l) => l.base);
if (stale.length) console.log(`WARN  the text of ${stale.length} recorded line(s) changed after recording: ${stale.join(", ")} (re-record them)`);
const ph = lines.filter((l) => sources[l.base]?.placeholder);
if (ph.length) {
  console.log(`WARN  ${ph.length} of ${lines.length} lines have NO recording yet and use the placeholder voice:`);
  for (const l of ph) console.log(`        ${l.base}   "${l.text.length > 72 ? l.text.slice(0, 72) + "…" : l.text}"`);
  console.log(`      record them (file name = line id + .m4a/.wav/...) and run npm run vo -- --engine recorded --dir ${ENGINE === "recorded" ? REC_DIR : "<folder>"} again`);
}
