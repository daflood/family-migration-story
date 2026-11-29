// Write a numbered recording script for a human narrator: every narration line of src/data/story.json in screen
// order, under its scene, with the file name to save the take as.
// usage: node scripts/export-script.mjs [--out recording-script.md] [--dir recordings]
//   --dir  mark each line as recorded / missing / text changed since recording, from the files in that folder
import fs from "node:fs";
import { AUDIO_EXT, lineList, matchRecordings, readMeta, readSources } from "./vo-files.mjs";

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const OUT = opt("--out", "recording-script.md");
const DIR = opt("--dir", null);

const story = JSON.parse(fs.readFileSync("src/data/story.json", "utf8"));
const meta = readMeta();
const lines = lineList(story);
if (!lines.length) throw new Error("story.json has no narration lines yet");
const found = DIR ? matchRecordings(DIR, lines.map((l) => l.base)).found : null;
const sources = readSources();
const pad = (n) => String(n).padStart(String(lines.length).length < 3 ? 3 : String(lines.length).length, "0");

const status = (l) => {
  if (!found) return "";
  if (!found.has(l.base)) return " · **not recorded yet**";
  const s = sources[l.base];
  if (s?.engine === "recorded" && s.text !== l.text) return " · recorded, but **the text changed since**: re-record";
  return " · recorded";
};

const out = [];
const title = meta.title ? `Recording script: ${meta.title}` : "Recording script";
const words = lines.reduce((a, l) => a + l.text.split(/\s+/).length, 0);
out.push(`# ${title}`, "");
out.push(`${lines.length} lines in ${new Set(lines.map((l) => l.scene)).size} scenes, about ${words} words (roughly ${Math.max(1, Math.round(words / 140))} min read aloud).`, "");
out.push("**How to record**", "");
out.push(`- One file per line, named exactly as shown, e.g. \`${lines[0].base}.m4a\`. Any of ${AUDIO_EXT.join(" ")} works; the number in front (\`001\`) may be part of the name for sorting (\`001_${lines[0].base}.m4a\`) or left out.`);
out.push("- Put all files in one folder (e.g. `recordings/` in the video project), then run `npm run vo -- --engine recorded --dir recordings`.");
out.push("- Leave about half a second of quiet before and after each line; the silence is trimmed automatically. Keep the same room, microphone and distance for every take.");
out.push("- Fluffed a line? Record the whole line again under the same name (the newest file wins). Read numbers and dates the way you would say them.");
out.push("- Lines you have not recorded yet are filled in with a placeholder computer voice and listed after each run.");
out.push("- Record from the final text: line names are positional (scene id + line number), so adding or removing a line renumbers the rest of that scene.");
if (found) out.push("", `Status from \`${DIR}\`: ${lines.filter((l) => found.has(l.base)).length} of ${lines.length} lines recorded.`);
out.push("");

let n = 0, sn = 0;
for (const sc of story) {
  const say = sc.say || [];
  if (!say.length) continue;
  sn++;
  const head = [sc.years, sc.title].filter(Boolean).join(" · ") || sc.id;
  out.push(`## Scene ${sn}: ${head}`, "");
  if (sc.card) out.push(`*Chapter card on screen: ${[sc.cardKick, sc.card, sc.cardSub].filter(Boolean).join(" / ")}*`, "");
  say.forEach((text, k) => {
    n++;
    const l = { base: `${sc.id}-${k + 1}`, text };
    out.push(`**${pad(n)}** \`${l.base}\`${status(l)}`, "", `> ${text.replace(/\n/g, " ")}`, "");
  });
}
fs.writeFileSync(OUT, out.join("\n"));
console.log(`${OUT}: ${lines.length} lines, ${sn} scenes${found ? `, ${lines.filter((l) => found.has(l.base)).length} recorded` : ""}`);
