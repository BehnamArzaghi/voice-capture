# Pieces

A piece is one recording as a public page: the voice with its captions on their ground, and a few dials a visitor can turn while it plays. Technically Speaking is the precedent for the form (a title, one button, a small style panel over the picture).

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

What the folder holds: `index.html`, `piece.json` (words with corrections and added words in, the look, the dials), `voice.m4a` (the video's sound: cuts left out, the voice's preset, the evening under it), `cover.jpg`, the engine files as they were at the build, and the look's font files. Later changes to the studio do not alter a built piece; building again picks them up.

## The dials

- On a ground (`sun` on): night, texture, flow, wind. They write the look's own keys (`sunNight`, `sunTex`, `sunFlow`, `sunWind`) on the scene as it stands. On the Infinite Desert a dial that follows a line moves the whole line.
- voice: scales the look's voice-to-type amounts (`weightAmt`, `sizeAmt`, `lift`, `tilt`, `stretch`, `attack`, `emphasis`, `trace`) from plain words (0) to as made (1), and lays the words out again.
- captions (on a ground): the words on or off. "as made" puts every dial back.
- The cursor stirs the field (`SUN.stir`), as in the studio.

## Rights

- The sound added under the voice in the studio (`P.snd`) is left out unless `--with-sound` is passed. It is usually someone else's recording; whether it may go on a public page is Behnam's call for each one.
- The evening's beds (klankbeeld, freesound.org, CC BY 4.0) are credited on the opening when they are in the mix.
- Via Voce slide pictures and clips are not carried into a piece yet; the build says so when a look has them.

## Not built (offers)

A page listing the pieces; a transcript beside the picture; chapters on the line; a link that carries a visitor's dial settings; slide media; the piece's own service worker for offline listening.

## Checks

`python3 tests/test_piece.py` builds a piece from the synthetic recording and drives it in Chrome at both sizes.
