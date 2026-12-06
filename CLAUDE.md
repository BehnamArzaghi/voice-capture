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
| `transcript.js`, `transcript.css` | The studio's interface: three centre views (transcript, video, thumbnail) over the studio's code, one home per function, one undo history; stretches in their own looks; cards (`place`/`show`/`shut`), cuts and word times (`cutAdd`, `cutDrop`, `timeSet`). Shares its internals with the three files below as `window.__txi` |
| `deck.js` | The slide card (`__txi.deck`): layout, time, text, cards, media, captions. Beside the picture on a desktop (over the transcript column), a sheet on a phone. `window.__stage.card` |
| `timeline.js` | The video view's timeline (`__txi.timeline`): a 20 s window by default (`WIN`; the whole recording when shorter) that follows the playhead (`follow`: a third of the way in while playing; paused, a jump elsewhere is brought into sight; held 2.5 s after a scroll, zoom or press in it), zoom, sound, words (blocks to drag, stretch and snap once zoomed in), looks and slides tracks with draggable edges, cuts (select, trim, keep, hear the join), the pause finder |
| `timing.js` | The word-timing overlay (`__txi.timing`): hold a word and drag (closes on release), or double-click to keep it open (move, stretch edges, nudge, zoom) |
| `viavoce.tokens.js` | **Generated** by `tools/build_styles.py` from `design/viavoce.json` + `design/tokens.json`: the stage's themes, idioms, layouts and polyominoes |
| `engine.js` | Caption engine (video frames, stretches in other looks with their transitions, and thumbnails with `buildThumb`/`drawThumb`). The studio and the renderers share it, so changes show in both |
| `shared.js` | `VCDrive`: Drive helpers used by both pages |
| `arzaghi.css`, `arzaghi.js` | The Arzaghi2.0 design system for every page: tokens, eight styles, two idioms, the 2.0 controls (tile, chip, meter, tip, first-time note) and `window.Arzaghi`. **Generated** by `tools/build_styles.py` from `design/` |
| `app.css` | The app's layer over Arzaghi2.0: older page variables mapped onto the 2.0 roles, and the shared parts (section heads, buttons, tiles, fields, sheets, toast) |
| `ui.js` | `window.UI`: sheets that drag away, confirm in place (`sure`), FLIP size changes (`flip`), `arrive`/`leave`, the i behind a section (`info`) |
| `log.css`, `log.js` | LOG's look, retired: no page loads them. Kept so they can come back |
| `design/` | Exact copies of the Arzaghi2.0 design system (artifact https://claude.ai/artifact/ViXiudKbELAJ25QwuaUy7G): `tokens.json`, `styles.json`, `idioms.json`, plus the Via Voce stage registry (`viavoce.json`, `viavoce-palette.json`) |
| `sw.js` | Service worker, network first with revalidation. **Run `python3 tools/bump.py` whenever a shipped file changes**: it raises `CACHE` (vc-shell-vN) and the `?v=N` on every local script and stylesheet in `index.html` and `studio.html`, so phones holding older files fetch the new ones |
| `tools/notes.py` | Pipeline commands: prepare, apply, retime, clean, glossary, tag, publish, render, thumb (see its docstring) |
| `tools/vc.py` | Analysis, alignment and rendering (headless Chrome running `engine.js`) |
| `tools/notion_batch.py` | Many Notion updates in one command (needs `NOTION_TOKEN`; desktop runs) |
| `tests/` | Browser tests (Playwright) and pipeline checks, on a synthetic recording |

## Test before every push
```bash
python3 tests/test_tools.py        # pipeline checks, a few seconds
python3 tests/run_tests.py         # browser tests, about 1 minute; screenshots in tests/shots/
python3 tests/run_tests.py themes  # one group: library, looks, follow, themes, words, phrasing, cards, requests, thumb, sound, styles, stage, transcript, timeline, edit, lines
```
- The tests serve the repo locally and stand in for Google Drive with local files. They need Playwright for Python and a Chrome or Chromium: `python3 tools/notes.py setup` installs them, or `pip install playwright && playwright install chromium`.
- Look at the screenshots for anything visual. Check both a phone viewport (390×844) and a desktop one (1440×900).
- Personal data (real captions, audio, transcripts) never goes in the repo, which is public. To try a real recording, point the `CAPS`, `AUDIO` and `AID` environment variables at files outside it.

## Commit and push
- Push straight to `main`; GitHub Pages deploys in about a minute. In Claude's cloud workspace, use `git -c push.negotiate=true push origin HEAD:main`.
- Keep commit messages short. In the body, say what changed for Behnam.
- End the message with the attribution lines the session asks for (Co-Authored-By and Claude-Session).
- After a change to shipped files: `python3 tools/bump.py`, run the tests, push. Tell him to pull to refresh in the app.

## Styles (Arzaghi2.0)
- Every page loads `arzaghi.js` (in `<head>`, before first paint), then `arzaghi.css`, then `app.css`; `ui.js` before the page script. `arzaghi.js` puts `data-theme` (style: typewriter, manuscript, poster, mission, night, score, ticker, plain) and `data-idiom` (`studio` = rounded lines, `game` = pixel frames) on `<html>`, remembered per device (`arzaghi-style`, `arzaghi-idiom`; older `log.style`/`log.idiom` choices carry over). The Library's Settings holds the picker (`Arzaghi.picker`).
- Page CSS uses the 2.0 roles (`--ground --surface --ink --muted --neutral --accent --accent-text --field --on-field`), durations (`--duration-tap/word/settle/arm/tip`) and easings (`--i-ease`, `--i-ease-leave`, `--i-ease-move`). `app.css` maps the older names (`--paper`, `--card`, `--acc`, `--fill` ...) onto them. Page CSS may branch on the idiom, never on a style name.
- The design system's principles, followed everywhere: chosen on a tint, help as `data-tip` ("name\n\none line"), confirm in place (`UI.sure`), no modal dialogs beyond the word-timing overlay, first-time notes (`Arzaghi.firstTime`), meters in place of sliders (`Arzaghi.meter`), arrive/leave with leaving at about two-thirds the time, size changes animated from where things were, never move what the pointer is on, reduced motion honoured, nothing hover-only on a phone.
- Adding or retuning a style or idiom: edit `design/*.json` (the artifact's copies), run `python3 tools/build_styles.py`, `python3 tools/bump.py`, `python3 tests/run_tests.py styles`.
- The app style is separate from caption looks (`engine.js` presets), which belong to each recording.

## Via Voce stage (Gen 2 caption renderer)
- Spec: Behnam's "Master Brand & Production Style Card v1.0" (two grounds, three spot pigments, four type voices, polyomino apertures, chaotic-tetris, celestial hairlines, fresco grain, Studio and Game idioms, five layout modes). `design/viavoce.json` holds every value; `viavoce.js` never branches on a theme or idiom name. Change the JSON, run `tools/build_styles.py`, bump `sw.js`.
- A look with `stage: 1` (the presets "Via Voce" and "Via Voce Riso") hands drawing to `VV.draw`. The stage builds one caption scene per caption plate (`P.region`, `anchor: "bottom"`) with the same engine, so word timing, voice mapping, themes and edits all carry over.
- Contrast: every reading pair is checked against 4.5:1 (`VV.audit`). Upcoming words (muted at 55%) and the decay tones are lifted to the floor (`decayFloor`, default 4.5), so `decay-2`/`decay-3` read nearly alike. Lower `decayFloor` only for non-reading history.
- Determinism: geometry is seeded by `hash(seed + slide id)` (Mulberry32); grain is a seeded fractal tile; video clips are decoded to JPEG frames once (`vc.stage_media`) and loaded before each frame (`VV.prepare`). Re-rendering gives identical frames (tested).
- Media: `drive:<id>` sources. The studio uploads to `Studio/media` (pictures as JPEG <= 2400 px; clips over 9 MB also as `NAME.p1ofN` byte parts) and lists the optional `Via Voce assets` folder in the inbox. Renders read `WORK/ID/media/<id>.<ext>` (`notes.py media` lists what to download and joins parts). A missing source draws a labelled placeholder, never a gap.
- Only public-domain works or Behnam's own pictures go into production renders. The style card keeps Tolkien's drawings, Jung's Red Book and Alan Lee's art as moodboard only.

## The studio (LOG view)
- `studio.html` opens straight into the LOG view (`transcript.js`), first built from Behnam's LOG artifact (https://claude.ai/artifact/TVxQGdFmDkQpJhpLA4HoLP) and now drawn in Arzaghi2.0. The old tabs stay in the page, hidden (`html.logui .wrap`), and their code keeps running: saving, rendering, thumbnails, sheets. `?classic=1` shows the old page instead.
- Header: `‹ library`, the pixel title (VIA VOCE), the recording's name (from `Studio/names.json` when renamed in the Library), save state, undo/redo icons, the panel buttons (looks, picture), one transcript/video button (`#txswap`: the open view's icon is larger, lit and on the left; a tap swaps), the thumbnail icon (`#txthumbb`), and `#txrender` (render video: asks for a render, `renderReq`). Keys 1 2 3; the view is remembered per device. LOG's filter, sets, theme filter cards, time map and page/mark/select tools were taken out as not serving captioning.
- Play bar (`#txpb`): back 5 s, play, on 5 s (← → with nothing held), the scrub and the speed dial (`.xdial`: drag up/down, tap steps, double-click 1×); no time numbers. The scrub is one thin line (`.trk`, `.fill` clipped at `--p`, `.knob`; cuts are gaps through the `--cutmask` mask, made again only when the cuts or the width change); hovering thickens it, lights `.hov` up to `--h` and shows `#txprev`, the picture at that moment drawn by `VC.draw` on a small canvas with its time (and "cut"), placed over the line inside the window (`prevShow`, `prevDraw`, `prevHide`; on touch only while dragging). The buttons answer hover without moving (`@media (hover:hover)`). A selected word always shows on the picture while paused (`jumpTo(i)`). Follow is a setting in the transcript's row (`#txtv [data-tv=follow]`, `prefs.follow`; `.held` while scrolled away). `layout()` puts the bar over the bottom of the picture in the desktop video view (`data-pb="float"`, shown on hover, focus or `.wake`; always on touch), under the picture on a phone (one row), at the foot otherwise.
- One hover: `TXI.hover(i)` lights a word in the transcript (`.xw.hov`), the timeline (`.tw`) and the picture (`.xhov`, from the scene's boxes).
- Word timing shared by the timeline's word blocks and the overlay: `wdStart`, `wdApply` (neighbours give way, `TMIN` 40 ms), `wdLabel`; snapping: `voiced(t0, t1)` finds sound in `TXI.wave`, `soundOf(i)` (a word in a pause takes the next sound), `snapWord(i, "a" | "m" | "b")`, `snapRow` (the three arrows over a lit word).
- Corrections: `correct(i, v, also)`; the word field's "all N" (`sameAs(i)`, exact characters, struck words left out) applies one correction everywhere as one step. Corrections are final as shown: the studio draws them, and `notes.py render` passes the unapplied `fixes` to `vc.frames`/`vc.srt` (`vc.with_fixes`) when the edits' `base` is the captions' `rev`. Nothing in the studio waits for Claude; Claude's `apply` only re-times them and updates Notion.
- Transcript layouts (`prefs.flow`): "lines" = one caption phrase per `.blk` (`phraseStarts()`, the first word of each phrase of the scene and its stretch scenes); "para" = running prose, paragraphs at long pauses, phrase ends as `.sp.pb`. `#txtv` (the row over the transcript) holds the two layouts, "punctuation" (`prefs.punct`) with "add all N", and "smooth pauses". `#txgut` shows a line's time beside the line under the pointer (desktop); a click plays from its first word. The `.bt` time label carries `data-at`, never `data-i` (`[data-i]` selects words).
- The cursor between words (`TX.caret = {j, at, p}`: before word j, or after word p's mark): `caretAt`, `caretDraw` (the caret `#txcaret` and its row `#txjr`, over the line or under it near the top; two rows on a narrow screen), `caretKey`. Joins (`jState(j)`: "line" | "space" | "glue", from `P.breaks`, hyphens and `phraseStarts`): Enter sets 1 (once), Backspace steps line → space (0) → glue (-1) after taking off a mark before the cursor, Space on a glue sets 0. Typed marks set `P.punctAdd[p]` ("." twice = "…"; "-" also drops a hand-set break at j). Word edges (mouse 5 px, touch 12 px) and line ends place the cursor; the rest of a word opens its card.
- Punctuation suggestions (`suggest()`, local, prosody only): gaps against this recording's own 70th/90th percentiles, pitch fall/rise (`slope`, `pz` or pitch z-score), reset, drawn-out (`stretch`), a repeated word → "—". Nothing is added until accepted; `punctAdd[i] = ""` keeps a refused one off. Words with their own mark are skipped.
- The held-words card opens on release with a mouse or pen (`TX.ptr`), not during the drag. Cards keep inside the window (`place` sets `maxHeight`, cards scroll).
- Focus rings show only after Tab: `ui.js` puts `ptr` on `<html>` on pointer use.
- Every press-and-drag (scrub, speed dial, timeline, timing overlay) ends on `pointerup`, `pointercancel` or `lostpointercapture`, and on a mouse or pen move with no button held (`!(e.buttons & 1)`): a drag that moved ends as shown, a press that never moved does nothing. A press the handler never hears end must never turn hovering into seeking (the play bar's scrub sits invisibly over the bottom of the picture).
- One home per function:
  - Words (corrections, strikes, emphasis, marks, themes, glossary requests): the transcript (word card on tap, selection card on drag or hold). A word tapped on the picture opens the same card (`openWord` is overridden).
  - Stretches (held words played in another look, then back to the default): the "play this stretch in" row of the held-words card; each stretch's chip in the transcript opens its card (look, transition in, transition out, length, preview, back to the default). The left panel lists them; the video view's timeline shows them as a looks track.
  - The default look (looks, colour, typeface, format, voice, meaning with the theme colour switches, motion, sound, stage, render): the left panel.
  - Slides: the timeline under the picture in the video view; a block opens the slide card (`deck.js`), and its edges move its start and end.
  - Cuts: the timeline (drag across the sound, then "cut"; a cut's edges trim it; tap for keep or hear the join; "pauses" cuts long silences in one step; "smooth" = `P.squeeze`) and the held-words card. Everything that reads cuts uses `VC.cutsOf(P, data)` (`TXI.CUTS()` in the studio), which adds the smoothed pauses; auto cuts draw as `.cutb.auto`.
  - Joins, new lines and added punctuation: the cursor between words in the transcript.
  - Word timing: the overlay (`timing.js`), from a held word (mouse or pen), a double-click, the word card's "timing", or T with words held.
  - The thumbnail: its own view, with the studio's thumbnail panel (`#p-thumb`) moved beside the picture (desktop) or under it (phone).
- One canvas: the studio's `#stage` moves between the picture section of the tools (transcript view) and the middle (`#txvbox`, video and thumbnail views); `stageBox` is overridden to fit where it is. In the video view on desktop the transcript moves to the side column (`#txcol`) and the picture takes the middle; on a phone the picture sits above the transcript. The picture panel (picture, keys) shows only in the transcript view.
- It writes only what the old controls wrote (`fixes`, `P.*`, `GL`, `TH`), through `act()`, `look()` and a wrapped `setT()`, so one undo history covers words, look and thumbnail (a slider drag is one step). Struck words are `fixes[i] = ""`: out of the captions, still shown crossed out.
- Theme colours in the captions are switched in the left panel's meaning section (`P.thOff`); words are themed from their cards.
- Studio messages that used to replace the page (not signed in, not processed yet) show in the transcript area (`block` is wrapped).
- Class names carry an `x` prefix where the studio's CSS uses the same name.
- Cards: `place(pop, rect, how)` positions a card by its anchor, or docks it as a bottom sheet on a phone when it has `data-dock="narrow"` (held words, stretch, slide), with a grab that drags it away. `show` swaps a card's contents with a FLIP; `shut` lets a copy fade out while the real card is hidden at once. Undo, redo, the picture, the timeline and the play bar never close an open card.
- Every change runs `__txi.hooks` (`changed()`), so the timeline, the slide card and the timing overlay redraw from the same state.

## Stretches (P.spans, drawn by engine.js)
- `P.spans`: `[{id, a, b, name, look, tin, tout, ms}]`; `a`..`b` are word indices (inclusive), `look` is a look recipe (`{preset}` or a saved look's `params`), `tin`/`tout` are keys of `VC.TRANSITIONS` (cut, fade, wipe, push, pixel, mosaic, blocks, rhizome), `ms` the transition length. Per recording (in `KEEP`, never in a look).
- `buildScene` keeps each run of words (a stretch, or the default look between stretches) in its own scene: the top scene holds the default runs, `scene.spans[k].scene` each stretch (`spanParams`: the stretch's look with the recording's edits, themes, marks, format and slides). A phrase never crosses a run's edge, and a phrase hands over where the next run starts. `scene.runs` lists the runs in order.
- `draw` picks the run being spoken; across an edge it draws both scenes into buffers and composes them with the transition, starting 0.8 × length before the new run's first word. Cell transitions (pixel, blocks, rhizome) are seeded by the stretch id, so renders repeat exactly (tested in `tests/test_tools.py`). Blocks use the style card's three spot pigments; rhizome grows along a random tree and draws its tips as hairlines.
- Re-minding's own transitions were not consulted for this; the set above is drawn from the style card's motifs.

## Data contracts (keep backward compatible)
- `Captions/<audio id>.captions.json`: `{audioId, title, rev, duration, notion, listen, video, remap, data}`. `data` holds `words` (w, s, e, p, fl, fn, th, emph, pitch, ...), `env`, `themes`, `themeColors` and `terms`. Raise `rev` only when the words change (`notes.py apply`), and store an index remap when it does.
- `Captions/library.json`: `{items: {id: {rev, title, duration, notion, videoId, videoAt, srtId, noise, themes}}}`. `themes`: up to five `[name, Notion colour, words]`, most words first (`notes.py publish`). The Library reads this, and also each file's Drive description (older runs); whichever is newer wins.
- `Studio/names.json`: `{v: 1, items: {id: {title, at}}}`, names given in the Library. The Library and the studio show them over `title`; the pipeline never writes it.
- `Captions/glossary.json`: a copy of the Notion Glossary. `updatedAt` marks which studio requests are done.
- `Studio/<id>.edits.json`, written by the studio: `{base, params, fixes, render, glossary, thumb}`. Its Drive description is a summary the Library reads without opening the file: `{base, fixes, glossary, renderAt, deckAt, updatedAt, times, cuts, cutSec, spans, marks, emph, th, deck, themes, joins, punct, squeeze}` (`editSummary`; the edit meter weighs these).
  - `thumb`: `{title, subtitle, follow, look, tSize, subRatio, rule, edits, thEdits}`. `follow: true` means the video's look (`params`); otherwise `look` holds its own, like a saved look. Its `edits` and `thEdits` are keyed by word and occurrence (`"myth#0"`), not by index, so they survive changes to the text.
  - `params.thEdits` maps a word index to a theme name, with `""` for no theme. Older edits use numeric indices.
  - `params.thOff` lists hidden themes. Like `edits` and `thEdits`, it belongs to the recording and is never saved in a look.
  - `params.marks` maps a word index to `strike`, `accent`, `tag` or `none` (typed marks `~~x~~`, `^x^`, `[X]` work too). Per recording.
  - `params.spans`: stretches in other looks (see Stretches).
  - `params.times`: words moved in the studio, `{index: [s, e]}` in seconds of the recording. The engine (`VC.timed`), the renderer and the subtitles (`vc.srt`) use them in place of Claude's timing. Per recording.
  - `params.cuts`: `[[from, to], ...]` seconds of the recording left out of the video (`VC.normCuts` sorts and merges them). The studio skips them while playing; the render joins the kept sound with 6 ms fades (`vc.cut_audio`) and maps video time to recording time; subtitles leave cut words out and shift the rest (`vc.out_time`). Per recording.
  - `params.breaks`: `{index: 1 | 0 | -1}`, the join before a word: 1 starts a new phrase there, 0 keeps it in the same phrase with a space, -1 joins it to the word before with no space. Missing = automatic (pauses, sentence ends, a hyphen at the end of the word before or the start of this one joins). The engine honours them in every phrasing (`brOf`, `gapOf`, `fit`/`carry`: a joined pair never splits across lines). `vc.shown_words` reads them for the subtitles. Per recording.
  - `params.punctAdd`: `{index: mark}`, punctuation added after a word (`, . ? … — ; : ! -`); `""` = a suggestion refused. After an added `. ? !` the next shown word takes a capital (captions with `textCase` as-is, transcript, subtitles). "-" joins the next word. Per recording.
  - `params.squeeze`: 0/1, long pauses smoothed: a pause g keeps `min(g, 1 + 0.035 g)`, its middle cut (45% kept before, 55% after), skipped where a studio cut touches it or under 0.25 s would go. `VC.squeezeCuts` and `vc.squeeze_cuts` must agree to the millisecond (tested through Node). Per recording.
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
- Google's sign-in lasts an hour and only the Library can renew it (a redirect round trip). The studio keeps every unsaved edit in `localStorage["vc2-pending:<id>"]` until Drive has it (newer than Drive's copy, it wins at the next open and is saved). Near the end of the hour (under 25 min at boot; under 6 min and quiet while open) it goes to `./?renew=<studio address>`; `app.js` signs in quietly with `back` in the OAuth state and returns; `sessionStorage["vc2-resume"]` restores the time and the scroll. `renewAt` limits this to once in 4 minutes.
- The standard setup is cloud only. Drive and Notion go through Claude's connectors, because the cloud workspace's shell can't reach googleapis.com or api.notion.com. Don't introduce tokens, local installs or machine-specific steps; Behnam wants it hardware-independent and simple. `--drive-dir` and `notion_batch.py` are an optional speed-up on a computer, and nothing depends on them.
- The nightly scheduled task runs a cheap gate first: a few Drive searches compared against `Captions/library.json`. It does real work only when there is some. Keep `library.json` current, through `notes.py publish`, so the gate stays accurate.
- The noise model is vendored at `tools/models/sh.rnnn` (GregorR/rnnoise-models, not subject to copyright), so cleaning needs no download.
- The Drive connector uploads about 3.1 MB of file per call (the 4.2 MB request cap). `publish` keeps uploads under it.
- The Drive connector downloads at most 10 MB per file; recordings over 9 MB also arrive as `Parts/`. The recorder's own recordings are split into playable fragments; other large audio in the inbox or a folder inside it (Voice Memos imports) is split by the Library's "Prepare for Claude" into byte parts (`<name> · part N of M.bin`, appProperties `partOf`, `bytes: "1"`, `sha256`). A WAV over 9 MB is instead read in ranges and its parts are of a 16 kHz mono WAV copy (appProperties `copy: "wav16k"`), so a 400 MB field recording becomes about 2 MB per minute. `tools/join_parts.py` (`notes.py join`) rebuilds any of these and checks the SHA-256.
- Theme colors come from Notion color names (`themeColors`). `engine.js` turns each name into a color that reads on the chosen palette.
