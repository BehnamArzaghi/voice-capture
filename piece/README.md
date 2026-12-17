# Pieces

A piece is one recording as a public page: the voice with its captions on their ground, and a few dials a visitor can turn while it plays. Technically Speaking is the precedent for the form (a title, a press to play, a style panel lying on the picture).

## Contract (17 Dec 2026)

Behnam's words: "a public-facing version similar to how Technically speaking worked, where people exploring the page could play with a few sliders and interact with the environment"; "we can remove the spatial audio capacity as an element to customize for now".

- What it is: a viewer page (`piece/viewer.html`) and a build step (`tools/piece.py`) that turn a recording and its studio edits into one self-contained folder.
- The one property that must hold: the piece shows what the studio shows. The look and the corrections are taken as a render takes them (`notes.render_look`, with the studio's current look, not an earlier render request's), drawn by the same engine files.
- The ceiling: no editing, no sign-in, nothing kept on the visitor's device, no request to any other host. No switch for the voice in space (a look that has it on still sounds that way).
- Precedent: Technically Speaking for the form; the studio for the controls (`Arzaghi.meter`, tips, a panel that leaves the picture in sight).
- Where it lives and runs: sources here; a built piece is a folder of static files. Nothing in the build uploads or pushes. A piece goes public only on Behnam's word, piece by piece.
- Judged by eye: the opening, a frame mid-recording, and the style panel, on a phone (390×844) and a desktop (1440×900): `tests/shots/piece-*.png`.

## Build

```bash
python3 tools/piece.py build WORK/ID EDITS.json --slug NAME --out OUT
```

`WORK/ID` is the recording's work folder (`captions.json`, `master.flac`), as `notes.py render` uses it. The command prints every file and the total size. `--audio FILE` uses a voice file as it is; `--cover-at SECONDS` picks the opening picture's moment (default: the ground just before the first word); `--with-sound` mixes the sound added under the voice in the studio.

What the folder holds: `index.html`, `piece.json` (words with corrections and added words in, the look, the faces on offer), `voice.m4a` (the video's sound: cuts left out, the voice's preset, the evening under it), `cover.jpg`, the engine files as they were at the build, and the look's font files. Later changes to the studio do not alter a built piece; building again picks them up.

## What a visitor can turn (`piece/style.js`; second round, 17 Dec 2026, provisional until Behnam's yes)

His words: "make the sliders less overtly about moving a single dimension, like how in the public tchnically speaking the sliders were composites"; "remove the playback bar and button, instead just have clicking anywhere on the screen play or resume"; "3 alternate fonts"; "two wheel-like modifier that works just like Realms' visually intuitive lighting wheel but displays in their center how the font will be rendered"; "anyone using mobile have the window default to the tall 9:16 format".

Derived:
- Three composite dials (`DIALS`): weather, matter, voice. The piece as made is the middle of each; each end is an anchor look, and a move adds that anchor's difference from the made look to many keys at once.
- Four overlays drawn over the finished frame (`overlay`), brought in by the dials, with no switch of their own: trails (weather's far end), print (matter's), ribbon and stars (voice's).
- Faces: the look's own and three others (`ALT_FONTS` in `tools/piece.py`, or `--fonts "A,B,C"`), as `piece.json` `fonts`.
- Two wheels (`WHEELS`, `wheel`), after `stage/ui/lightwheel.js` in Realms: wedge 0 is the piece as made, the others whole settings of the studio's "words in the field" keys (letters) and motion keys (motion); neighbours blend, each wedge holds for the middle of its arc; the centre shows the letters in the chosen face (a 2D likeness of each letter pass) and, on the motion wheel, plays the motion while attention is on it.
- No play bar: a press anywhere on the picture plays or pauses; Space, and the arrow keys for 5 s steps, on a computer; S opens style.
- A phone held upright (coarse pointer, narrow, portrait) builds the scene at 9:16; `?aspect=9:16` forces it.
- "as made" puts dials, wheels and face back exactly. On the Infinite Desert, dials that follow a line are not moved by the composites yet.

## Rights

- The sound added under the voice in the studio (`P.snd`) is left out unless `--with-sound` is passed. It is usually someone else's recording; whether it may go on a public page is Behnam's call for each one.
- The evening's beds (klankbeeld, freesound.org, CC BY 4.0) are credited on the opening when they are in the mix.
- Via Voce slide pictures and clips are not carried into a piece yet; the build says so when a look has them.

## Not built (offers)

A page listing the pieces; a transcript beside the picture; chapters on the line; a link that carries a visitor's dial settings; slide media; the piece's own service worker for offline listening.

## Checks

`python3 tests/test_piece.py` builds a piece from the synthetic recording and drives it in Chrome at both sizes.
