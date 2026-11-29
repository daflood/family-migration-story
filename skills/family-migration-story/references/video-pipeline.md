# Video pipeline

Contents: 1. Set up · 2. Fill the data · 3. Map and checks · 4. Voice · 5. Preview and render · 6. Deliver and QA · 7. Troubleshooting

`$SKILL` below is this skill's directory. Commands run from the video project folder unless noted.

## 1. Set up

```bash
zsh $SKILL/scripts/new_project.sh <workdir>/video     # copies assets/template, runs npm ci (Remotion 4)
zsh $SKILL/scripts/setup_tts.sh                       # once per machine: ~/.cache/family-migration-story/venv
```

Requirements: Node 20+, ffmpeg/ffprobe, uv (for the Python venv). The yazgi model (~1.2 GB) downloads on the first synthesis; faster-whisper "small" (~0.5 GB) on the first ASR check. Check free disk space first (`df -h ~`); keep at least 5 GB free.

## 2. Fill the data

Write these from the dossier and the story (formats in `data-formats.md`):

1. `src/data/meta.json`: language, UI strings, the credits paragraph (family data source, voice, map data "Natural Earth", "dotted routes are representative").
2. `src/data/branches.json`: one branch per lineage you want coloured (usually by the origin place of each grandparent's line: 2-5 branches).
3. `src/data/places.json`: every family place (birthplaces, register places, residences) with coordinates from the dossier (`places.py`).
4. `src/data/context.json`: 6-15 neighbouring cities and the seas, for orientation. Use `onlyIn` for labels that matter in one scene only.
5. `src/data/routes.json`: each journey. For sea and long land routes give 8-25 waypoints that follow the coast or the road/rail of the period, not a straight line. Mark unknown exact paths `dotted`.
6. `src/data/zones.json`: only if a scene needs a highlighted area or line; else `[]`.
7. `src/data/story.json`: the scenes.
8. Images: write `research/images.tsv` (`key<TAB>File:Title.jpg`) and run
   `python3 -I $SKILL/scripts/research/commons_fetch.py research/images.tsv public/img src/data/credits.json`.

## 3. Map and checks

```bash
npm run geo      # crops Natural Earth to all places, routes and scene cameras (+margin)
npm run check    # story <-> data consistency (missing places/routes/images, long lines, stale timeline)
                 # and framing: warns when a focus place lands under the photo card, header, fact chips or subtitles
```

`npm run geo -- --bbox w,s,e,n` forces a frame (e.g. to include a far-off capital in context). Borders on the map are today's; the credits should say so.

## 4. Voice

The engine and voice default from `meta.json` `lang`: Turkish uses yazgi, every other language uses macOS `say` with a voice for that language.

Turkish, best quality:
```bash
npm run vo -- --engine yazgi --voice male-01
```
Other languages, or a quick draft in any language (macOS built-in voices, `say -v '?'` lists them; English "Samantha", British "Daniel", German "Anna", Greek "Melina"):
```bash
npm run vo -- --engine say --voice Samantha
```

### Recorded narration (a person's own voice)

Draft the whole film with `say` first, then replace the voice line by line:

1. Freeze the narration text, then write the recording script:
   ```bash
   npm run script                       # recording-script.md: scenes in screen order, every line numbered with its file name
   ```
2. The narrator records one file per line, named after its line id `<scene id>-<n>` (the n-th line of that scene, from 1): `intro-1.m4a`, `intro-2.m4a`, `harbor-1.wav` … in one folder, e.g. `recordings/`. Accepted: `.wav .m4a .aiff .aif .mp3 .flac .caf`; a sorting prefix (`007_intro-1.m4a`) is ignored. A phone voice memo, QuickTime "New Audio Recording" or any DAW works; a quiet room and a steady distance to the microphone matter more than the microphone.
3. Import and re-time:
   ```bash
   npm run vo -- --engine recorded --dir recordings
   ```
   Each take is converted to 48 kHz mono WAV, leading and trailing silence is trimmed conservatively (keeps 0.2 s before and 0.3 s after the voice; threshold `--trim-db -50`), and `timeline.json` is written exactly as for TTS. Lines with no recording yet get a `say` placeholder (`--placeholder-voice Samantha`) and are listed at the end of the run and by `npm run check`. If takes differ in level, the run says so; `--even-levels` brings every take to the median loudness (linear gain, peaks kept below -1 dBFS). Every run redoes all lines, so a re-recorded take (newest file wins) is always picked up; `--only id,id` redoes just those.
4. Progress: `npm run script -- --dir recordings` marks each line recorded / not recorded yet / recorded before the text changed.

Then check every line by ear-proxy (local Whisper; the language defaults to `meta.json` `lang`):
```bash
zsh $SKILL/scripts/setup_tts.sh --asr-only     # once, if you don't need yazgi (speech check only, ~0.5 GB model)
~/.cache/family-migration-story/venv/bin/python -I $SKILL/scripts/asr_check.py . --lang en
```
For a recorded line that is flagged, listen first (the recogniser mishears names), then re-record it if a word is really missing. For each flagged yazgi line, add a seed to `scripts/seeds.json` (`{"scene-2": 11}`) and run `npm run vo -- --engine yazgi --only scene-2`. After editing narration text: `npm run vo -- --engine yazgi --only <changed lines>`; after editing anything else only: `npm run vo -- --timeline-only`.

yazgi voices: male-01 … male-04, female-01 … female-04. male-01 held up best over long narration in testing; offer the user a short sample of two voices if they care.

## 5. Preview and render

Look at stills before the full render (fast, catches layout problems):
```bash
npx remotion still FamilyStory out/check/s-<n>.jpg --frame=<frame> --scale=0.5
```
Take frames from `src/data/timeline.json` (scene `from` + ~120): a scene with a photo card, one with many facts, the closing origins scene, the credits. Read the JPGs and fix overlaps, then:
```bash
npm run render        # out/master.mp4, h264 CRF 18. On an M-series Mac 2:15 of video took 1-5 min depending on machine load; budget ~0.5x-2x the video length.
```
Run long renders in the background. Remotion Studio (`npm run dev`) is useful when the user wants to scrub through it live.

## 6. Deliver and QA

```bash
zsh $SKILL/scripts/deliver.sh out/master.mp4 out/<name>     # <name>.mp4 (1080p) + <name>-720p.mp4, loudness -16 LUFS
zsh $SKILL/scripts/qa_video.sh out/<name>.mp4 20 95 240     # loudness, long silences, subtitle-band jitter
```
Expect: integrated loudness about -16 LUFS; silences over 3.5 s only at chapter cards and the end; jitter PSNR `inf` (or > 45 dB) on still text.

## 7. Troubleshooting

| symptom | cause and fix |
|---|---|
| text shimmers or jitters | labels must stay in the HTML layer with `translate3d` (they are in the template); don't move text into the SVG or scale it per frame |
| map shows empty sea at the edge | the camera is clamped to `geo.json`; widen with `npm run geo -- --margin 0.3` or a `--bbox` |
| a place label overlaps another | adjust its `dx`/`dy`/`anchor`, or make one `minor` / `onlyFar` |
| a place sits under the photo card, the header or the fact chips (`npm run check` warns) | the photo card covers the left 40% of the screen, the header the top-left, facts the top-right. In scenes with a photo, move `cam` west so the place lands at about 60% of the width; for scenes with many facts, move `cam` north so the place sits lower. Re-check with `npm run check` and a still |
| photo card covers the facts | captions stay inside the card; keep 1 image at a time and ≤ 6 facts in that scene |
| subtitle wraps to 3 lines | split the line in `story.json` (≤ 200 chars) |
| narration too quiet | the delivery encode normalises to -16 LUFS; the master is not normalised |
| a line mispronounces a name | respell it phonetically in `say` (keep the real spelling in facts) and resynthesize that line |
| `npm run check` says timeline stale | text changed after synthesis: `npm run vo -- --engine … --only <ids>` |
| `npm run check` lists placeholder lines | those lines have no recording in the folder: check the file names against `npm run script -- --dir recordings` (the run also lists files that match no line id) |
| a recorded line starts or ends too abruptly | the trim found the voice too late (very quiet start): lower the threshold, `--trim-db -60`, or leave more silence in the take |
| recorded lines keep dead air at the start or end (the run prints `trimmed 0.0x s`, or a note about room noise) | the room noise is near the -50 dB threshold: use the `--trim-db` value the note suggests (e.g. `-46`, or `-40` in a noisy room) |
| a recorded line has a long silence inside | only the ends are trimmed; edit the take or record it again |
