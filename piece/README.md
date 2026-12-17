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
- Two wheels (`WHEELS`, `wheel`), after `stage/ui/lightwheel.js` in Realms, made small (third round, his words: "have the wheels be smaller, and the movement between any two adjacent elements blend them instantaneously/live, and no need to have the outer images ... have the inner rendering be the name of the thing"): a disc that writes the setting's name as the setting draws it (the letters wheel in a 2D likeness of each letter pass, the motion wheel playing the motion while attention is on it), inside a ring of marks that turns under a fixed mark. Setting 0 is the piece as made; between two settings every number is blended straight across with no hold, and both names show. A drag turns it, a press steps to the next setting on that side, arrows turn by an eighth (shift: a whole setting).
- The play mark (`mark`; his words: "when paused, have a play button ... hovering where the text would be, rendered in the same dynamic style as the text is currently configured"): paused, a ring and a triangle stand where the words sit, drawn into the words' own pass, so the field makes them as it makes the letters; they move by the look's after-motion.
- Music (his words: "have the music toggle-able on and off"): with `--with-sound` the added sound is `music.m4a`, a file of its own (`piece.json` `music`), played by a second audio element kept within 0.15 s of the voice; "music" in the style row mutes it.
- The default look: the studio's current look. First asked to match the rendered video ("make sure the default matches this one, the one I used for the youtube video"), which the build read as the render request's look; that came out darker than his video, and he set the studio by eye and said "yes the brighter as the default" (17 Dec 2026). `--look render` takes the look keys of the edits' render request instead; everything kept per recording (cuts, timings, marks, stretches) is the studio's either way.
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

## Play marks by face (17 Dec 2026)
His words: "for the play buttons, can you have a different one for each font, I've provided a starter direction of play button designs, feel free to more or less use them as is". Built in `piece/style.js` (`MARK`, `markKind`), drawn in code after his two sheets, in the words' ink and the words' pass: gothic (an illuminated roundel; Grenze Gotisch), serif (a ring with four cardinal serifs and a serifed triangle; Newsreader and any face not named), pixel (8-bit steps; Pixelify Sans, Doto, Handjet, Workbench), seal (a wax seal with the triangle cut out; Jacquard 24, Claude's choice, since his sheets name four styles and Jacquard had none). Offers, not built: the double-ring serif and the dithered pixel ring from his first sheet; the sheets' own pictures traced as outlines.

## Wheels, fourth round (17 Dec 2026)
His words: "the outer wheels in the first version felt and moved better, and don't fade/blend the actual text in the middle circle, blend the resultant effect. Wait for the name to change after a certain tipping point." and "avoid the inner hexagon shape though, find a happy medium between the two". Built: the outer ring is back (each setting's picture on one round band that turns with the hand; a press on a picture turns to it), at 108 px between the first 132 and the second 84, with no wedge edges, so no polygon shows; the centre writes one name, which changes once the turn is past 62 % and changes back under 38 % (`nameAt`), while the way the letters are made and moved blends straight across.

## Word energies in the public page (17 Dec 2026)
His words: "there are some combinations of the word energies, I think mostly due to the \"sway\" pattern that causes it to be illegibly glitchy, let's remove that setting from the public version and set it to zero" and "also have glow set to maximum for the default". Built: sway is 0 in every piece (the build writes it so, in the look and in each stretch's look; `compose` holds it there; the voice dial and the motion wheel's settings no longer carry it, and the wheel's pictures show four bars). `--set KEY=NUMBER` gives one piece's default a word energy apart from the studio's (`SETTABLE`); Miracles is built with `--set glow=1`.

## Moving the words, music from the start, the ball (17 Dec 2026)
His words: "can you have it so the location of the text can be moved by click+dragging the text around? And maybe even squished and deformed if pushed too far up or down, using the same kind of deformation that occurs when the mouse moves over the text? And then for the music, can you have it on as a default, starting even at the very beginning even though in the rendered version I had it muted until about minute 2:33, and have the volume be adjustable. And for the three sliders remove the \"voice\" one, and for the other two, have them be condensed into a 2d cartesian mapping ... have it visually look almost like a magic 8 ball, where the center morphs to be a pictographic representation of which direction each will take you." and "when you click and drag on the magic 8 ball itll look and feel like you're re-orienting/pointing its face in a different direction".
- Words (`wordsM`, `onWords` in `viewer.html`): on the Sunset ground a press on the words (paused: on the play mark) and a drag moves them; the move is the transform of the words' pass, so nothing is laid out again and the ground stays. Past 14 % from the top or bottom they flatten to as little as 38 % and widen, and spring back on release. The hand's movement is the field's wind as before. A drag never plays or pauses. Kept for the visit only; "as made" puts them back. Not built: moving on a plain ground, remembering the place, the gap in the grass following the moved words.
- Music: `--sound-from-start` fills the silent opening of the studio's volume line with the level the line has 15 s after it first sounds. A pixel meter under the switches sets the music's level (`mu.volume`). iOS Safari does not let a page set an audio element's volume, so on an iPhone the meter is expected to do nothing until the music is routed through Web Audio (not built).
- The ball (`PieceStyle.ball`, `pict`): the voice dial is gone; its two overlays moved (stars to the night end of weather, the voice's line to the coarse end of matter). Weather (across) and matter (up) are where the ball's face points: a drag turns the ball, its window sliding and foreshortening over rings on the sphere; a press turns the face to that spot; arrows turn it by steps. The window holds a small sky: sun to crescent, stars and wind with weather; coarser pixels and a print screen with matter. The disc maps onto the square of the two values, so both ends can be reached together.

## Elastic words, glass balls, no melody line (17 Dec 2026)
His words: "can the dragging of text be much less free, more sticky, stretchy, and elastic? ... you should never be able to full pull the text off screen ... squished and deformed as if they were soft clay being sat on, but the moment you release them they reform proportionally (e.g. if you drag reeeeeeallly far they might only return 80% of the way back ... in the first 4-6 seconds, slowly, asymptotically"; "the side to side squish right now is less convincing ... a much more variable box/form that changes text by text, try to give that some more precision"; "fully remove the melodic spectrum from being shown visually anywhere"; "the feel of the magic 8 ball is perfect. Let's have its rendered style be effected by the changes in render as well (in otherwords have it among the field, and have it be a nice, opaquely translucent glass instead of dark. Have the other two circles look and feel the same way (where how far in a direction one pulls denotes intensity, while the rotational orientation still decides as before toward which (or which intermediate, blended combination of two) styles you are configuring".
- Words (`wordsM`, `phraseX`, `PULL`, `TAU`): a pull, not a move. The words follow by `room * tanh(pull / room)`, so they stop at the picture's edge whatever its shape; what the hand asks beyond presses them (to 30 % at most) with the far edge held on the picture's edge, and they widen the other way only as far as there is room. Sideways the room is measured against the whole caption line, typed or not, and the box eases between captions. Released, the pull decays as exp(-t / tau), tau from 0.3 s to 3.2 s with how far it was (3.2 s is four fifths home in about five seconds). Nothing about the place is kept.
- No melody line: the voice-line overlay ("ribbon") is deleted, and `trace` (the engine's melody line) is held at 0 like sway.
- The balls (`PieceStyle.ball`, `wheelMix`): all three are clear glass. A wheel's ball: the direction of its face, clockwise from the top, runs through the settings after "as made" (marks on the rim), blending two neighbours between them; how far it is turned is how much of that the piece takes, numbers in proportion and choices (a kind of letter, a unit) once past 30 %. The middle is the piece as made. Keys: left and right turn, up and down are how much.
- In the picture (`fieldBalls`): on the Sunset ground the balls are painted into the picture canvas, cut to about the ground's pixel size as texture rises, cooled with night, under the overlays. Tried first and dropped: the letters' pass, which reads everything as ink. Not built: the grass crossing in front of them, the field's own light on them (both need the ground's shader).
