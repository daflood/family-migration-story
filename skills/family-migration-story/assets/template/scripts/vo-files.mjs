// Shared by gen-vo.mjs, export-script.mjs and check-story.mjs: narration line ids, default voices,
// and matching a folder of human recordings to those ids.
import fs from "node:fs";
import path from "node:path";

// Every narration line is "<scene id>-<n>": the n-th entry (from 1) of that scene's `say` array.
export const lineList = (story) => {
  const out = [];
  for (const sc of story) (sc.say || []).forEach((text, k) => out.push({ base: `${sc.id}-${k + 1}`, scene: sc.id, text }));
  return out;
};

export const readMeta = () => (fs.existsSync("src/data/meta.json") ? JSON.parse(fs.readFileSync("src/data/meta.json", "utf8")) : {});

// macOS `say` voice per narration language (meta.json "lang"); `say -v '?'` lists what is installed.
const SAY_VOICES = { tr: "Yelda", en: "Samantha", "en-gb": "Daniel", de: "Anna", el: "Melina", fr: "Thomas", es: "Monica", it: "Alice", nl: "Xander" };
export const defaultSayVoice = (lang = "en") => {
  const l = String(lang).toLowerCase();
  return SAY_VOICES[l] || SAY_VOICES[l.split("-")[0]] || "Samantha";
};

export const AUDIO_EXT = [".wav", ".m4a", ".aiff", ".aif", ".mp3", ".flac", ".caf"];

// Match recordings to line ids. A file counts for line "intro-2" when its name (without extension, any case of
// extension) is "intro-2", or is "intro-2" after a numeric prefix used for sorting: "007_intro-2", "007 intro-2", "007-intro-2".
// Returns { found: Map(id -> absolute path), dupes: [[id, [files]]], unknown: [files that match no line] }.
export const matchRecordings = (dir, ids) => {
  const idSet = new Set(ids);
  const files = fs.readdirSync(dir).filter((f) => !f.startsWith(".") && AUDIO_EXT.includes(path.extname(f).toLowerCase()));
  const byId = new Map();
  const unknown = [];
  for (const f of files) {
    const stem = path.basename(f, path.extname(f)).trim();
    const id = idSet.has(stem) ? stem : stem.match(/^\d+[ _.-]+(.+)$/)?.[1];
    if (!id || !idSet.has(id)) { unknown.push(f); continue; }
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(path.join(dir, f));
  }
  const found = new Map(), dupes = [];
  for (const [id, list] of byId) {
    // several files for one line (e.g. intro-1.m4a and intro-1.wav): use the newest, report the rest
    list.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    found.set(id, path.resolve(list[0]));
    if (list.length > 1) dupes.push([id, list.map((p) => path.basename(p))]);
  }
  return { found, dupes, unknown };
};

// Where each public/vo/<id>.wav came from: { "<id>": { engine, voice|file, text, placeholder? } }.
export const SOURCES = "src/data/vo-sources.json";
export const readSources = () => (fs.existsSync(SOURCES) ? JSON.parse(fs.readFileSync(SOURCES, "utf8")) : {});
