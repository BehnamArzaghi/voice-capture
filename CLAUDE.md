# Voice capture: notes for Claude

Behnam Arzaghi's voice recorder and caption studio. It is an iPhone web app on GitHub Pages (https://behnamarzaghi.github.io/voice-capture/). Google Drive and Notion are its backend, and the Python pipeline in `tools/` does the processing. Read `README.md` for how it works. This file covers how to work on it.

## Writing for Behnam
- Plain declarative prose. No first-person phrasing ("I think", "I'll"), no praise, no exclamation marks. UI text follows the same rules.
- Claims about what a thinker or text holds are checked against a source, or marked "[unverified — from training data]". This applies to glossary definitions too.
- He works mostly from an iPhone, and sometimes from a desktop browser. Every feature must work on a phone.

## Layout
| Path | What |
|---|---|
| `index.html`, `app.js` | Recorder and Library tabs |
| `studio.html` | Caption studio: state, saving, drawing, the word, term and slide sheets. Its own tabs (Look, Voice, Motion, Words, Thumbnail, Stage) are retired from view; `?classic=1` shows them (old tests, repair) |
| `viavoce.js`, `studio-stage.js` | Via Voce (Gen 2): the stage around the captions (slides, images, clips, tetris, caption plate, grain), shared by studio and renderer; and the slide editing (`window.__stage`: `deckNow`, `openSlide`, `addSlide`, `useDraft`, `askDraft`) |
| `transcript.js`, `transcript.css` | The studio's interface, in LOG's form: three centre views (transcript, video, thumbnail) over the studio's code, one home per function, one undo history; stretches in their own looks |
| `viavoce.tokens.js` | **Generated** by `tools/build_styles.py` from `design/viavoce.json` + `design/tokens.json`: the stage's themes, idioms, layouts and polyominoes |
| `engine.js` | Caption engine (video frames, stretches in other looks with their transitions, and thumbnails with `buildThumb`/`drawThumb`). The studio and the renderers share it, so changes show in both |
| `shared.js` | `VCDrive`: Drive helpers used by both pages |
| `log.css`, `log.js` | LOG's look for every page: house look plus eight style options (Typewriter, Manuscript, Poster, Mission, Night, Score, Ticker, Plain) and two idioms (pixel, rounded), picked in Settings, remembered per device (`log.style`, `log.idiom`). Keeps the old `window.ArzStyle` API |
| `arzaghi.css`, `arzaghi.js` | The retired Arzaghi app styles. **Generated** by `tools/build_styles.py`; no page loads them now. Kept so they can come back |
| `design/` | Copies of the Arzaghi design-system tokens and style registry (artifact https://claude.ai/artifact/ViXiudKbELAJ25QwuaUy7G) |
| `sw.js` | Service worker, network first with revalidation. **Run `python3 tools/bump.py` whenever a shipped file changes**: it raises `CACHE` (vc-shell-vN) and the `?v=N` on every local script and stylesheet in `index.html` and `studio.html`, so phones holding older files fetch the new ones |
| `tools/notes.py` | Pipeline commands: prepare, apply, retime, clean, glossary, tag, publish, render, thumb (see its docstring) |
| `tools/vc.py` | Analysis, alignment and rendering (headless Chrome running `engine.js`) |
| `tools/notion_batch.py` | Many Notion updates in one command (needs `NOTION_TOKEN`; desktop runs) |
| `tests/` | Browser tests (Playwright) and pipeline checks, on a synthetic recording |

## Test before every push
```bash
python3 tests/test_tools.py        # pipeline checks, a few seconds
python3 tests/run_tests.py         # browser tests, about 1 minute; screenshots in tests/shots/
python3 tests/run_tests.py themes  # one group: library, looks, follow, themes, words, phrasing, cards, requests, thumb, sound, styles, stage, transcript
```
- The tests serve the repo locally and stand in for Google Drive with local files. They need Playwright for Python and a Chrome or Chromium: `python3 tools/notes.py setup` installs them, or `pip install playwright && playwright install chromium`.
- Look at the screenshots for anything visual. Check both a phone viewport (390×844) and a desktop one (1440×900).
- Personal data (real captions, audio, transcripts) never goes in the repo, which is public. To try a real recording, point the `CAPS`, `AUDIO` and `AID` environment variables at files outside it.

## Commit and push
- Push straight to `main`; GitHub Pages deploys in about a minute. In Claude's cloud workspace, use `git -c push.negotiate=true push origin HEAD:main`.
- Keep commit messages short. In the body, say what changed for Behnam.
- End the message with the attribution lines the session asks for (Co-Authored-By and Claude-Session).
- After a change to shipped files: `python3 tools/bump.py`, run the tests, push. Tell him to pull to refresh in the app.

## Styles (LOG's look)
- Every page loads `log.js` (in `<head>`, before first paint) and `log.css`, and has `class="lg"` on `<body>` (the studio's view is `#tx`). `log.js` sets LOG's variables (`--paper --card --ink --ink2 --ink3 --line --acc --accsoft --acclit --on-acc --sans --serif --radius-arz`) and the pixel-frame images (`--px-btn --px-pop --px-accb --px-inv`); `log.css` maps every older page variable (`--ground`, `--surface`, `--accent`, `--fill`, `--hi`, status colours, radii, fonts) onto them, so page CSS keeps its tokens.
- The style values live in `log.js` (`THEMES`), copied from Behnam's LOG artifact. Adding or retuning one: change it there, run `python3 tools/bump.py`, run `python3 tests/run_tests.py styles`.
- `data-log` (style) and `data-idiom` (`game` = pixel frames, `studio` = rounded lines) sit on `<html>`. Page CSS may branch on the idiom, never on a style name.
- The app style is separate from caption looks (`engine.js` presets), which belong to each recording.

## Via Voce stage (Gen 2 caption renderer)
- Spec: Behnam's "Master Brand & Production Style Card v1.0" (two grounds, three spot pigments, four type voices, polyomino apertures, chaotic-tetris, celestial hairlines, fresco grain, Studio and Game idioms, five layout modes). `design/viavoce.json` holds every value; `viavoce.js` never branches on a theme or idiom name. Change the JSON, run `tools/build_styles.py`, bump `sw.js`.
- A look with `stage: 1` (the presets "Via Voce" and "Via Voce Riso") hands drawing to `VV.draw`. The stage builds one caption scene per caption plate (`P.region`, `anchor: "bottom"`) with the same engine, so word timing, voice mapping, themes and edits all carry over.
- Contrast: every reading pair is checked against 4.5:1 (`VV.audit`). Upcoming words (muted at 55%) and the decay tones are lifted to the floor (`decayFloor`, default 4.5), so `decay-2`/`decay-3` read nearly alike. Lower `decayFloor` only for non-reading history.
- Determinism: geometry is seeded by `hash(seed + slide id)` (Mulberry32); grain is a seeded fractal tile; video clips are decoded to JPEG frames once (`vc.stage_media`) and loaded before each frame (`VV.prepare`). Re-rendering gives identical frames (tested).
- Media: `drive:<id>` sources. The studio uploads to `Studio/media` (pictures as JPEG <= 2400 px; clips over 9 MB also as `NAME.p1ofN` byte parts) and lists the optional `Via Voce assets` folder in the inbox. Renders read `WORK/ID/media/<id>.<ext>` (`notes.py media` lists what to download and joins parts). A missing source draws a labelled placeholder, never a gap.
- Only public-domain works or Behnam's own pictures go into production renders. The style card keeps Tolkien's drawings, Jung's Red Book and Alan Lee's art as moodboard only.

## The studio (LOG view)
- `studio.html` opens straight into the LOG view (`transcript.js`), built from Behnam's LOG artifact (https://claude.ai/artifact/TVxQGdFmDkQpJhpLA4HoLP). The old tabs stay in the page, hidden (`html.logui .wrap`), and their code keeps running: saving, rendering, thumbnails, sheets. `?classic=1` shows the old page instead.
- Header: `‹ library`, the pixel title (VIA VOCE), the recording's name, save state, undo/redo, the panel buttons (looks, picture), and the view switch (transcript · video · thumbnail; keys 1 2 3; remembered per device). LOG's filter, sets, theme filter cards, time map and page/mark/select tools were taken out as not serving captioning.
- One home per function:
  - Words (corrections, strikes, emphasis, marks, themes, glossary requests): the transcript (word card on tap, selection card on drag or hold). A word tapped on the picture opens the same card (`openWord` is overridden).
  - Stretches (held words played in another look, then back to the default): the "play this stretch in" row of the held-words card; each stretch's chip in the transcript opens its card (look, transition in, transition out, length, preview, back to the default). The left panel lists them; the video view's timeline shows them as a looks track.
  - The default look (looks, colour, typeface, format, voice, meaning with the theme colour switches, motion, sound, stage, render): the left panel.
  - Slides: the timeline under the picture in the video view; a block opens the slide sheet (`studio-stage.js`).
  - The thumbnail: its own view, with the studio's thumbnail panel (`#p-thumb`) moved beside the picture (desktop) or under it (phone).
- One canvas: the studio's `#stage` moves between the picture section of the tools (transcript view) and the middle (`#txvbox`, video and thumbnail views); `stageBox` is overridden to fit where it is. In the video view on desktop the transcript moves to the side column (`#txcol`) and the picture takes the middle; on a phone the picture sits above the transcript. The picture panel (picture, keys) shows only in the transcript view.
- It writes only what the old controls wrote (`fixes`, `P.*`, `GL`, `TH`), through `act()`, `look()` and a wrapped `setT()`, so one undo history covers words, look and thumbnail (a slider drag is one step). Struck words are `fixes[i] = ""`: out of the captions, still shown crossed out.
- Theme colours in the captions are switched in the left panel's meaning section (`P.thOff`); words are themed from their cards.
- Studio messages that used to replace the page (not signed in, not processed yet) show in the transcript area (`block` is wrapped).
- Class names carry an `x` prefix where the studio's CSS uses the same name.

## Stretches (P.spans, drawn by engine.js)
- `P.spans`: `[{id, a, b, name, look, tin, tout, ms}]`; `a`..`b` are word indices (inclusive), `look` is a look recipe (`{preset}` or a saved look's `params`), `tin`/`tout` are keys of `VC.TRANSITIONS` (cut, fade, wipe, push, pixel, mosaic, blocks, rhizome), `ms` the transition length. Per recording (in `KEEP`, never in a look).
- `buildScene` keeps each run of words (a stretch, or the default look between stretches) in its own scene: the top scene holds the default runs, `scene.spans[k].scene` each stretch (`spanParams`: the stretch's look with the recording's edits, themes, marks, format and slides). A phrase never crosses a run's edge, and a phrase hands over where the next run starts. `scene.runs` lists the runs in order.
- `draw` picks the run being spoken; across an edge it draws both scenes into buffers and composes them with the transition, starting 0.8 × length before the new run's first word. Cell transitions (pixel, blocks, rhizome) are seeded by the stretch id, so renders repeat exactly (tested in `tests/test_tools.py`). Blocks use the style card's three spot pigments; rhizome grows along a random tree and draws its tips as hairlines.
- Re-minding's own transitions were not consulted for this; the set above is drawn from the style card's motifs.

## Data contracts (keep backward compatible)
- `Captions/<audio id>.captions.json`: `{audioId, title, rev, duration, notion, listen, video, remap, data}`. `data` holds `words` (w, s, e, p, fl, fn, th, emph, pitch, ...), `env`, `themes`, `themeColors` and `terms`. Raise `rev` only when the words change (`notes.py apply`), and store an index remap when it does.
- `Captions/library.json`: `{items: {id: {rev, title, duration, notion, videoId, videoAt, srtId}}}`. The Library reads this, and also each file's Drive description (older runs); whichever is newer wins.
- `Captions/glossary.json`: a copy of the Notion Glossary. `updatedAt` marks which studio requests are done.
- `Studio/<id>.edits.json`, written by the studio: `{base, params, fixes, render, glossary, thumb}`.
  - `thumb`: `{title, subtitle, follow, look, tSize, subRatio, rule, edits, thEdits}`. `follow: true` means the video's look (`params`); otherwise `look` holds its own, like a saved look. Its `edits` and `thEdits` are keyed by word and occurrence (`"myth#0"`), not by index, so they survive changes to the text.
  - `params.thEdits` maps a word index to a theme name, with `""` for no theme. Older edits use numeric indices.
  - `params.thOff` lists hidden themes. Like `edits` and `thEdits`, it belongs to the recording and is never saved in a look.
  - `params.marks` maps a word index to `strike`, `accent`, `tag` or `none` (typed marks `~~x~~`, `^x^`, `[X]` work too). Per recording.
  - `params.spans`: stretches in other looks (see Stretches).
  - `params.deck`: the Via Voce slides once edited in the studio (per recording; null = use Claude's draft, `data.deck`). A slide: `{id, startMs, endMs, layout, kicker, title, body, note, part, captions, cards[{text, voice, tone}], media{src, type, name, clip, fit, loop, start, parts}, speaker{...}}`. Stage look keys: `stage, vvTheme, vvIdiom, vvVoice, upcoming, history, grain, decayFloor, hairlines, deckOn`.
  - `deckReq`: `{at}` when he asks Claude for a slide draft. Claude answers with `notes.py deck` (sets `data.deck` and the captions' `deckAt`, same rev).
- `Studio/<id>.thumbnail.png`: the thumbnail, saved from the Thumbnail tab.
- `Listening copies/<id>.light.m4a`, `<id>.full.m4a`: noise-reduced copies (`notes.py clean`, or made by `prepare`). Each description holds `{snr, rec, level}`, and `library.json` items repeat `noise`. `params.denoise` is "auto" (= rec), "off", "light" or "full". It belongs to the recording (in `KEEP`), and renders use it (`render_audio`). Copies over 3 MB are uploaded as byte parts `<name>.p1ofN` (`publish` splits them; the studio joins a complete set, and a whole file wins). When `listen.m4a` is over 3 MB, `publish --listening` also takes a copy named `<id>.m4a`; its parts (`<id>.m4a.p1ofN`) are what the studio's Original plays, so it never downloads a large original.
- `Studio/looks.json`: saved looks.

## Where things live
- Drive (account behnam@uni.minerva.edu): folder "Voice Notes Inbox" `151MROBuPUjVyZ_im8uOH4qT6pNw0-oC5`, with Captions `1TBs6zCDELTV4K249mr8mdL4qc8Qq0EGP`, Listening copies `1pQU1la_Ufv3bJMuziN4oPV3qzcgq4YaS`, Studio and Parts.
- Notion data sources:
  - Voice Notes `41af7a0a-73cb-81ac-97af-000bbb3d1008`
  - Glossary `421f7a0a-73cb-81a1-9853-000b5d8bd43c`
  - Substack Articles `5ed7680b-e340-4b05-b2dc-dc74130bc60e`
  - Task List `cae389a6-de1d-48a6-9d44-fc5ecbfdd6b9`
- Processing a recording follows the `process-voice-notes` skill in his account. Code changes belong here, in the repo.

## Gotchas
- iOS web apps can't record with the screen locked. Keep the screen-awake behavior.
- The standard setup is cloud only. Drive and Notion go through Claude's connectors, because the cloud workspace's shell can't reach googleapis.com or api.notion.com. Don't introduce tokens, local installs or machine-specific steps; Behnam wants it hardware-independent and simple. `--drive-dir` and `notion_batch.py` are an optional speed-up on a computer, and nothing depends on them.
- The nightly scheduled task runs a cheap gate first: a few Drive searches compared against `Captions/library.json`. It does real work only when there is some. Keep `library.json` current, through `notes.py publish`, so the gate stays accurate.
- The noise model is vendored at `tools/models/sh.rnnn` (GregorR/rnnoise-models, not subject to copyright), so cleaning needs no download.
- The Drive connector uploads about 3.1 MB of file per call (the 4.2 MB request cap). `publish` keeps uploads under it.
- The Drive connector downloads at most 10 MB per file; recordings over 9 MB also arrive as `Parts/`. The recorder's own recordings are split into playable fragments; other large audio in the inbox or a folder inside it (Voice Memos imports) is split by the Library's "Prepare for Claude" into byte parts (`<name> · part N of M.bin`, appProperties `partOf`, `bytes: "1"`, `sha256`). A WAV over 9 MB is instead read in ranges and its parts are of a 16 kHz mono WAV copy (appProperties `copy: "wav16k"`), so a 400 MB field recording becomes about 2 MB per minute. `tools/join_parts.py` (`notes.py join`) rebuilds any of these and checks the SHA-256.
- Theme colors come from Notion color names (`themeColors`). `engine.js` turns each name into a color that reads on the chosen palette.
