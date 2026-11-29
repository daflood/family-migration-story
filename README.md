# Family Migration Story

**Give it your family tree, and Claude researches every place your ancestors lived in their own era, writes a cited report, and tells your family's migration story as a narrated map video.**

> This is an English-language fork of [family-migration-story](https://github.com/f/family-migration-story) by Fatih Kadir Akın. All credit for the skill goes to the original. This fork adds English defaults, a recorded-narration mode (narrate the video in your own voice) and archive guides for US, British and German research.

`family-migration-story` is a skill and plugin for [Claude Code](https://code.claude.com). As input it accepts the PDF of the Turkish e-Devlet "Alt-Üst Soy Bilgisi" (the Turkish government's official ancestry and descendants record), a GEDCOM file exported from MyHeritage / Ancestry / FamilySearch, or a list written by hand.

![From the example video: the population-exchange route from Thessaloniki to Izmir](docs/ornek-rota.gif)

<sub>The images above come from the made-up "Örnek family" below ("örnek" is Turkish for "example"). The people are fictional; the places, dates and sources are real.</sub>

## What does it produce?

1. **A research dossier** (`research/dossier.json`): every place the family lived is researched for the years the family was there. Sources include the Ottoman archive catalog, salnames (Ottoman provincial yearbooks), censuses, Wikidata, academic papers (OpenAlex, Crossref, DergiPark) and digitized books (Internet Archive, HathiTrust). Every finding is written down with its source and a confidence level.
2. **An HTML report** (`report.html`), containing:
   - the distribution of origins
   - the people, generation by generation
   - each place then and now
   - a timeline that combines family events with world events
   - open questions
   - a bibliography
3. **A map video** (`video/out/*.mp4`), built with [Remotion](https://www.remotion.dev):
   - The mother's and father's sides are not told separately but interwoven on a single timeline.
   - Migration routes are drawn on the map, and period photographs are shown.
   - World and Turkish events such as wars, treaties, the mübadele (the 1923 Greek-Turkish population exchange) and the Surname Law become part of the story.
   - The narration is generated on your computer; for Turkish it uses [yazgi-tts](https://huggingface.co/erkamk/yazgi-tts-1).

## Recommended model: Claude Opus 5.5, effort `xhigh`

This skill does a long, multi-step job: it reads dozens of sources, makes hundreds of tool calls, grades its findings, then builds and checks the story and the video. It gives the best results with **Claude Opus 5.5** at **xhigh** effort. A smaller model or a lower effort reads fewer sources and produces shallower research.

Start Claude Code with these settings:

```bash
claude --model claude-opus-5-5 --effort xhigh
```

In an open session you can set the same with `/model claude-opus-5-5` followed by `/effort xhigh`. Opus 5.5 needs a current Claude Code; run `claude update` first if needed.

The skill's own settings also include `model: claude-opus-5-5` and `effort: xhigh`. So when you call it with `/family-migration-story`, Claude Code uses this model and effort for that turn. If this model is not enabled on your account, it continues with your session's model; in that case pick the strongest model and the highest effort you have.

## Installation

Two commands in the terminal:

```bash
claude plugin marketplace add daflood/family-migration-story
```

```bash
claude plugin install family-migration-story@family-migration-story
```

Or in an open Claude Code session:

```text
/plugin marketplace add daflood/family-migration-story
/plugin install family-migration-story@family-migration-story
```

After installing, restart Claude Code or type `/reload-plugins` in the session.

To install the original Turkish version instead, use `f/family-migration-story` in place of `daflood/family-migration-story`. Both use the same plugin and marketplace name, `family-migration-story`.

To update and uninstall:

```bash
claude plugin update family-migration-story@family-migration-story
```

```bash
claude plugin uninstall family-migration-story@family-migration-story
```

If you would rather use only the skill folder instead of the plugin system:

```bash
git clone https://github.com/daflood/family-migration-story.git && cp -R family-migration-story/skills/family-migration-story ~/.claude/skills/
```

### Requirements

| For | You need |
|---|---|
| Everything | A current Claude Code, with web search enabled |
| Reading the e-Devlet PDF | [uv](https://docs.astral.sh/uv/) (installs pypdf temporarily) |
| Research and report | Python 3.10+ (standard library only) |
| Video | Node.js 20+, ffmpeg/ffprobe, uv and about 5 GB of free disk space |

The models the video needs are downloaded once, on first use:
- the yazgi-tts model (~1.2 GB)
- faster-whisper for verification (~0.5 GB)
- the browser Remotion uses

The skill was developed and tested on macOS. For languages other than Turkish, macOS's built-in voices (`say`) are used, or you can record the narration yourself (see [English narration](#english-narration)).

## Usage

Give your family tree to Claude Code and write what you want:

- "Research the attached e-Devlet family tree; prepare a cited report and a map video with Turkish narration."
- "Research where my family in the `family.ged` file I exported from MyHeritage came from, and write a cited report. No video for now."
- "My maternal grandmother's family came from Kavala in 1924, my father's side is from Rize. I have these names and birth years; let's make a migration video."

To call the skill directly, type `/family-migration-story`.

**How do you get the e-Devlet PDF?**
1. On turkiye.gov.tr, open the "Alt-Üst Soy Bilgisi Sorgulama" (ancestry and descendants record query) service.
2. Create the document and download it as a PDF.
3. Drag the PDF into the chat.

### Stages

Each stage leaves behind the files the next stage reads. The work can stop at any stage and resume later where it left off.

| Stage | What happens | Output |
|---|---|---|
| 0. Intake | The family tree is converted to a single format and validated. You are asked for the stories told in the family (a steamship, a trunk, why they migrated). | `familytree.json` |
| 1. Research | Every place is researched for the years the family lived there. Findings are written down with sources and confidence levels. World events and "the other side of the mirror" (for example, who left that village in the population exchange) are added too. | `research/dossier.json` |
| 2. Report | The findings become a readable report. It is shown to you, and you are asked whether anything is missing or wrong. | `report.html` |
| 3. Story | The scenes are written: one timeline, "meanwhile…" transitions between branches, chapter cards. The draft is shown to you before narration. | `video/src/data/story.json` |
| 4. Video | The narration is generated locally, and every line is checked with local speech recognition. Then the video is rendered, and audio levels and text flicker are checked. | 1080p and 720p `.mp4` |

### Confidence levels

Every finding carries a level. The wording in the narration is chosen to match it:

| Level | Meaning | How the video says it |
|---|---|---|
| `documented` | Stated clearly in a primary or reliable secondary source | As a plain sentence |
| `probable` | The sources point strongly to it | "most likely", "the records point to" |
| `tradition` | Told in the family or the village, not documented | "the family says", "local memory has it" |
| `speculative` | Plausible but without evidence | "perhaps", "it may have been" |

## English narration

Run the commands in this section inside the video project folder (`video/`). Set `"lang": "en"` in `src/data/meta.json`. The video template now defaults to English on-screen text, and the default `say` voice follows the `lang` in `meta.json` (`en` → Samantha, `de` → Anna, `tr` → Yelda).

**Draft voice.** macOS's built-in `say` makes a quick placeholder narration:

```bash
npm run vo -- --engine say --voice Samantha
```

To list the installed voices:

```bash
say -v '?'
```

**Your own voice.** First write the recording script:

```bash
npm run script
```

This writes `recording-script.md`: every narration line in screen order, numbered, with the file name to save it under. Record one file per line, named `<scene-id>-<n>`: for example `intro-1.m4a` and `intro-2.m4a` are the first and second lines of the scene with id `intro`. Save them as `.wav`, `.m4a`, `.aiff`/`.aif`, `.mp3` or `.flac`, all in one folder (for example `recordings/`). A numeric prefix for sorting, such as `007_intro-1.m4a`, is also accepted. Then:

```bash
npm run vo -- --engine recorded --dir recordings
```

This converts the recordings to 48 kHz mono WAV, trims leading and trailing silence conservatively, measures the durations and writes `src/data/timeline.json`. Lines without a recording get a `say` placeholder and are listed in a warning; record them and run the command again. To see which lines are already recorded:

```bash
npm run script -- --dir recordings
```

Options for `--engine recorded`: `--even-levels` evens out loudness between takes; `--placeholder-voice <name>` picks the `say` voice for missing lines.

**Check.** Check the story and timing:

```bash
npm run check
```

Then check every line with local Whisper speech recognition. If you have not set up its environment yet, install the speech-recognition-only version first (the full install, without `--asr-only`, also adds the Turkish yazgi-tts model). `$SKILL` is the skill folder:

```bash
SKILL=~/.claude/skills/family-migration-story   # if you installed the plugin: ask Claude for the path to the skill folder
zsh $SKILL/scripts/setup_tts.sh --asr-only
```

Then run the check:

```bash
~/.cache/family-migration-story/venv/bin/python -I $SKILL/scripts/asr_check.py . --lang en
```

**Tip:** freeze the narration text before you record. Line ids are positional (`scene-n`), so inserting a line renumbers the rest of that scene.

## Example: the Örnek family (made up)

This family is entirely made up and lives inside the skill in the [`assets/example/`](skills/family-migration-story/assets/example) folder. The places, dates and sources are real.

```mermaid
flowchart BT
  ali["Ali Örnek<br/>1895, Thessaloniki"] --> hasan
  emine["Emine Örnek<br/>1900, Thessaloniki"] --> hasan
  hasan["Hasan Örnek<br/>1925, Izmir"] --> murat
  fatma["Fatma Örnek<br/>1930, Izmir"] --> murat
  mehmet["Mehmet Yılmaz<br/>1935, Of"] --> ayse
  zehra["Zehra Yılmaz<br/>1938, Of"] --> ayse
  murat["Murat Örnek<br/>1960, Izmir"] --> deniz
  ayse["Ayşe Örnek<br/>1964, Of"] --> deniz
  deniz["Deniz Örnek<br/>1992, Kadıköy"]
```

That is all that is known: birthplaces, years and a single sentence told in the family:

> "In 1924 they boarded a steamship with a single trunk and came to Izmir."

Deniz writes:

> Prepare a migration video with Turkish narration and a cited report from this family tree. Tell the mother's and father's sides interleaved, in chronological order.

**What the research found** (each one with its source in the report):
- **Thessaloniki (Selanik):** At the turn of the century the largest community in Thessaloniki was Jewish; Muslims, Greeks and Bulgarians also lived in the city. *(documented)*
- **Balkan War:** The Greek army entered the city on 8 November 1912. Ali was 17 at the time, and the city he was born in now belonged to another state. *(documented)*
- **The Great Fire:** The fire of 18 August 1917 burned most of the city's historic center. *(documented)*
- **Population exchange:** Under the convention signed at Lausanne on 30 January 1923, the Muslims of Greece and the Greek Orthodox of Turkey were exchanged. *(documented)*
- **Steamship and trunk:** The family's story of the steamship and the trunk remains family tradition. The video says so too: "The family says…" *(tradition)*
- **Surname:** With the Surname Law of 1934 the family takes the surname "Örnek". *(documented)*

**Report:**

![Example report: distribution of origins, the people and the history of the places](docs/ornek-rapor.jpg)

**Video** (8 scenes, 18 lines, 2 minutes 15 seconds). [Watch the whole video with sound (720p, 5.2 MB; Turkish narration)](https://github.com/f/family-migration-story/releases/download/v1.0.0/ornek-aile-720p.mp4).

| | |
|---|---|
| ![1895, Thessaloniki](docs/ornek-selanik.jpg) | ![1923-1924, the population-exchange route](docs/ornek-mubadele.jpg) |
| **1895 · A port city.** The story begins in Thessaloniki; a period photograph and the family details appear on screen. | **1923-1924 · A steamship, a trunk.** The convention at Lausanne and the family's route to Izmir, drawn as a representative line. |
| ![1935, Of](docs/ornek-of.jpg) | ![1895-today, the whole family](docs/ornek-hepsi.jpg) |
| **1935 · Meanwhile, on the Black Sea.** The narration switches to the other branch: the mother's father, Mehmet, is born in Of. | **1895-today · One map, one family.** All the routes and the distribution of origins together. |

Producing the example on your own computer also tests your setup; it takes a few minutes:

```bash
SKILL=~/.claude/skills/family-migration-story   # if you installed the plugin: ask Claude for the path to the skill folder
zsh $SKILL/scripts/new_project.sh /tmp/ornek/video && cd /tmp/ornek/video
cp $SKILL/assets/example/video-data/*.json src/data/
python3 -I $SKILL/scripts/research/commons_fetch.py $SKILL/assets/example/images.tsv public/img src/data/credits.json
zsh $SKILL/scripts/setup_tts.sh
npm run geo && npm run vo -- --engine yazgi && npm run check && npm run render
```

## Privacy

Family trees contain the names, birth dates and places of living people. The skill protects them like this:

- **No names in searches.** Web searches, archive and paper APIs, and image searches contain only place, year and topic.
- **Audio is generated and checked locally.** Narration (yazgi-tts, macOS `say`, your own recordings) and speech recognition (faster-whisper) run on your computer; the narration is not sent to a cloud voice service.
- **Outputs stay local.** The report and the video stay on your computer as files; they are not uploaded anywhere unless you want them to be.
- **Record searches by name happen only with your approval.** Searches such as passenger lists, archive name indexes and FamilySearch are made only if you explicitly allow them.

Your family tree is processed as part of your conversation with Claude. The rules above make sure the data does not leave that conversation (to search engines, archives or voice services).

## Folder structure

```text
.claude-plugin/          plugin and marketplace definition
skills/family-migration-story/
  SKILL.md               the workflow (the instructions Claude reads)
  references/            research guide, archives by region, story and video guide, data formats
  scripts/               e-Devlet and GEDCOM import, family-tree tools, research tools, report, audio check, delivery
  assets/template/       Remotion video project template
  assets/example/        the made-up Örnek family
evals/                   two test scenarios that run with `claude plugin eval`
docs/                    the images on this page
```

## Limitations

- This is a research assistant, not an official genealogical record. Check important findings yourself against the sources given in the report.
- Some archives (Library of Congress, Gallica, the Turkish State Archives catalog) are closed to automated access. For these archives the skill gives you links you can open in your browser.
- The borders on the map are today's borders. Dotted routes are representative; if the family's actual route is not documented, the narration says so.

## Contributing

Bug reports and pull requests are welcome. Contributions in these areas are especially useful:
- archive sources for other regions (`references/archives-by-region.md`)
- other e-Devlet PDF layouts
- local voices for other languages

Do not add real family data when contributing; examples must be made up.

## License

The code is licensed under [MIT](LICENSE). The third-party components used have their own licenses:

- **Remotion** is distributed under its own license. It is free for individuals and small teams; larger companies need a company license ([remotion.dev/license](https://www.remotion.dev/license)).
- **yazgi-tts-1** is licensed Apache-2.0 and **faster-whisper** MIT. **Natural Earth** map data is in the public domain.
- **Wikimedia Commons images** are used under their own licenses. Every video shows the author and license of its images on screen and in the closing credits. The photographs in the example frames on this page are in the public domain:
  - Thessaloniki: Bain News Service
  - Trabzon: Dmitri Ermakov
