# Voice capture

A one-button voice recorder for iPhone that saves straight to a Google Drive folder ("Voice Notes Inbox" by default), where the voice-caption studio picks recordings up.

- Records with the phone's microphone; every 4 seconds of audio is written to the phone as it's recorded, so a crash or closed app loses at most a few seconds.
- Uploads to Google Drive with resumable uploads; a dropped connection picks up where it left off.
- Works offline; recordings wait on the phone until there's signal and a Google sign-in.
- Asks Google only for access to files this app creates (`drive.file`).

## Setup
1. Google Cloud: create a project, enable the Google Drive API, set up Google Auth Platform (External, Testing, add yourself as a test user), and create a **Web application** client with
   - Authorized JavaScript origin: `https://behnamarzaghi.github.io`
   - Authorized redirect URI: `https://behnamarzaghi.github.io/voice-capture/`
2. Put the client ID in `config.js` (or paste it in the app's Settings).
3. Open the site in Safari → Share → **Add to Home Screen**. Open it from the Home Screen, tap Settings → Connect Google Drive.

For one-tap recording, turn on Settings → "Start recording when the app opens"; tapping the Home Screen icon then starts recording.

## Long recordings: the Parts folder
Claude's Google Drive connector downloads at most 10 MB per file (about 10 minutes at the default quality). So after a recording over 9 MB reaches Drive in full, the app also uploads it as pieces under 9 MB into `Voice Notes Inbox/Parts`, named "… · part 2 of 4.m4a".

- iPhone recordings are fragmented MP4: a header, then one fragment every ~4 s. Each piece is the header plus a run of whole fragments, so every piece plays on its own.
- The original is part 1 followed by every later part without its header, byte for byte. Each part's description and `appProperties` carry the header length and the SHA-256 of the original.
- `tools/join_parts.py OUT.m4a PART… --sha256 HEX` rebuilds and verifies the original; parts can be given in any order.

## Library and caption studio
The Library tab lists the recordings in Drive. After Claude processes them ("process my voice notes" in Claude), each one has captions you can tune in the studio (`studio.html`): look, voice mapping, motion, word corrections and a render request. Everything is saved to Drive:

- `Captions/<audio id>.captions.json`: written by Claude (words, timings, voice analysis). The file description holds a short JSON summary (rev, title, Notion link, video id) for the Library.
- `Captions/<audio id>.mp4` and `.srt`: rendered videos, made when the studio asks for one.
- `Studio/<audio id>.edits.json`: written by the app (look, corrections, joins and added punctuation, render request, thumbnail). Corrections are final as the studio shows them: the studio, the rendered video and the subtitles all read them as they are, without waiting for Claude. On a later run Claude may re-time corrected words in the transcript (and update Notion); it then raises `rev` and stores an index remap so every edit keyed by word carries over.
- `Studio/<audio id>.thumbnail.png`: the thumbnail, when saved to Drive from the Thumbnail tab.
- `Listening copies/<audio id>.light.m4a` and `.full.m4a`: noise-reduced copies. Each file's description holds `{snr, rec, level}`, and `library.json` repeats `noise: {snr, rec}`.
- `Captions/vocabulary.txt`: names and terms given to the transcriber; corrected words and hard-to-spell glossary terms are added.
- `Captions/library.json`: the Library's summary of every captions file (title, rev, Notion link, video, the themes it explores most with their Notion colours); written by `notes.py publish`.
- `Studio/names.json`: names given to recordings in the Library (the pencil beside a name). They win over Claude's titles in the app; Notion keeps its own title.
- `Captions/glossary.json`: a copy of the Notion **Glossary** database (themes with their Notion colors; terms with forms, definition, source, status, verified). Claude refreshes it on each run.

## Large recordings
Claude's Drive connection downloads files up to 10 MB. Recordings made in the app are also saved as pieces under 9 MB in `Parts/`. Other large audio, such as Voice Memos imports placed in the inbox or a folder inside it, shows in the Library as **Too large**; **Prepare for Claude** copies it into byte pieces in `Parts/` from the phone. Claude joins the pieces, checks them against the original's SHA-256, and processes the recording as usual. The originals are not changed.

## Noise reduction
Recordings made while driving or walking in wind carry steady background noise. Claude makes two noise-reduced copies of each recording, using RNNoise (Valin, 2018; through ffmpeg's `arnndn`, with a model trained for speech under recording noise):
- **Light:** most of the noise removed, some room sound kept.
- **Full:** also removes the steady hiss left after the first pass.

Both copies are brought back up to an even speaking level, and are saved as `Listening copies/<audio id>.light.m4a` and `.full.m4a`. Claude's Drive connector takes about 3 MB per upload, so a longer copy goes up in byte parts (`.full.m4a.p1of3`, ...), and the studio joins them back into the original file. Claude measures how far the voice stands above the background (in dB, between words) and recommends a level: Full below 8 dB, Light below 16 dB, the original above that. On the noisiest test recordings the noise between words fell by about 10 dB with Full, and transcription agreed with the existing transcript as well or better.

In the studio, **Sound** (top of the Voice tab) switches between Original, Light and Full while playing; a dot marks the recommended level. The choice is saved with the recording, and rendered videos use it. New recordings are cleaned when they are processed. A very noisy one (estimated before transcription) is transcribed and analyzed from the Full copy, so the voice-driven type follows the voice rather than the wind.

## Thumbnails
The studio's Thumbnail tab makes a still title card for the video, drawn by the same engine as the captions. It starts from the recording's title, split at the first colon into title and subtitle, and uses the video's look until a look control in the tab changes it. From then on it keeps its own look: the same looks, saved looks, colors, typefaces, placements, formats (16:9, 9:16, 1:1, 4:5) and voice and meaning settings as the captions, plus title and subtitle size, case (including Title Case) and a divider.

Words of the title that are heard in the recording borrow the loudness and pitch of the moment they are spoken, so weight, size, lift and lean work as they do in the video; Melody line turns the divider into the tune of the title as it was said. Glossary terms take their theme's color. Tap a word on the image (or in the tab's word list) to emphasize it, quiet it or change its theme; edits stay with the word when the text changes.

Save image exports a PNG at twice the video frame (3840 × 2160 for 16:9). On a phone it opens the share sheet (Save Image, Save to Files); on a computer it downloads. Save to Drive writes `Studio/<audio id>.thumbnail.png`. The text, look and word edits are saved in the recording's `edits.json` (`thumb`), and `tools/notes.py thumb WORK/ID EDITS.json` draws the same image in the pipeline.

## Via Voce stage

The looks "Via Voce" (dark) and "Via Voce Riso" (parchment) turn the captions into a stage: slides, pictures and clips in five layouts (split aperture, full stage, contra-vocal deck, speaker + deck, chapter slate), seeded tetris shards, celestial hairlines, fresco grain and a hard-edged two-line caption plate. The Stage tab sets the ground (Nocturnal or Parchment), the idiom (Studio or Game), the caption voice and the slides. Claude drafts slides from the transcript on request ("Ask Claude for a draft"); editing any slide makes the deck the recording's own. Pictures and clips come from this device (saved to Studio/media) or from a Drive folder named "Via Voce assets". The video renders what the studio plays, frame for frame.

## The Library
Each recording shows its time and length on the left; its name (the pencil renames it in place: enter keeps it, esc leaves it); its state; five cells for how much it was changed in the studio (corrections, moved words, cuts, stretches, marks, emphasis, theme changes, glossary requests, slides; the tip lists them); and the themes it explores, each in its Notion colour, most words first. On a computer the row's buttons (studio, notion, video, audio) show under the pointer in their own column, so they never cover the name or the length. "sort" orders the list by date (grouped by day), edits (most edited first), length (longest first) or theme (grouped under each recording's main theme). The edit cells and themes come from the studio's saved summary and from `library.json`; a recording opened in the studio since this change has both, older ones get their themes on Claude's next run.

## The studio

"Open studio" in the Library opens the recording in Via Voce. The header holds undo and redo (icons), "looks" and "picture" (the side panels), one transcript / video button (the open view is the larger, lit icon on the left; a tap swaps them), the thumbnail icon, and **render video** at the right: a tap asks Claude to render the video on its next run, and it then reads "render asked" (or "render again" once a video exists). Three views (keys 1, 2, 3):

- **transcript**: the words as the captions group them. Two layouts sit above it: **lines** (one caption phrase per line, exactly as the phrases change on screen) and **paragraph** (running prose, a new paragraph after a long pause, a thin mark where each phrase ends). Point at a line on a computer and its time shows beside it: a click plays from its first word.
  - **between words**: click (or tap) between two words, or at the very edge of a word, and a cursor stands there with a small row over it. Enter starts a new line there (a new phrase on screen; once is enough, so a second Enter does nothing). Backspace joins: a new line becomes a space (the two phrases share the screen), and a space becomes no space (two words joined, as in "well-trained" spelt in two parts). Space gives the space back. A mark typed at the cursor (, . ; : ? ! … — -) follows the word before it; a full stop typed twice trails off (…); after a full stop, question mark or exclamation the next word takes a capital. Backspace takes a mark off before it touches the join. ← → move the cursor, Esc lets it go. On a phone the row's buttons do the same.
  - **hyphens**: a word that ends in a hyphen (or a hyphen typed at the cursor) joins the next word with no space, in the captions and the subtitles, and the two stay on the same line.
  - **punctuation**: suggests marks from the voice, not from grammar. It compares each pause with your own pauses in that recording, and reads whether the voice falls into the pause (an end), lifts (a list, a thought still going), draws a word out, or says a word again (a restart). A long pause that does not fall trails off (…); a long pause that falls ends a sentence; a shorter one, a drawn-out word or a lift gets a comma; a repeated word a dash. Suggestions stay faint until a tap adds one; "add all N" adds the rest as one step; a mark taken off stays off. Words said one after another ("love, taste-for, yearning, pulling towards") get a comma where the voice pauses or lifts between them, and nothing else: no word is changed, moved or dropped to fit grammar.
  - **smooth pauses**: shortens every pause over about a second in proportion to its length rather than to one fixed length: 3 s plays as 1.1 s, 6 s as 1.2 s, 20 s as 1.7 s (1 s plus 3.5% of the pause). The rest of the pause is left out of the video, its sound and its subtitles, like a cut. Off, the pauses play as recorded. The same switch is in the video view's timeline ("smooth").
  - Tap a word for its card (correct it, strike it, theme it). Drag across words (or hold one on a phone) for the held-words card. Its first row, "play this stretch in", gives the stretch a look of its own: the captions play that stretch in it, then go back to the default look. The stretch's chip in the transcript opens its card: the look, the transition in, the transition out (cut, fade, wipe, push, pixel dissolve, mosaic, tetris blocks, rhizome), their length, a preview of each, and "back to the default look". The same card has strike, retype, heavier, quieter, the three marks, and themes. With a mouse the held-words card opens when the button is let go, not during the drag. When a word is corrected and the same characters appear elsewhere, a quiet "all N" beside the field applies the correction to every one of them as one step. Enter corrects, Tab keeps the correction and moves to the next word, Delete strikes, L opens the looks for the held words, Space plays, ⌘Z undoes. Cards that would run past the window open on the side with more room and scroll inside.
- **video**: the picture in the middle, the transcript beside it on a desktop (under it on a phone). Under the picture is the timeline: the sound, the words, the looks track (stretches) and the slides. − and + (or ctrl/⌘ and the wheel, or a pinch) zoom from the whole recording down to single words; "whole" zooms back out. Zoomed in far enough, the words become blocks on the timeline: drag one to move it, drag its edges to stretch it (the words beside it give way), double-click it for the timing view. A tap lights a word and three arrows show above it: snap left (the word starts where its sound starts), snap to the middle (centred on its sound) and snap right (the word ends where its sound ends). A word sitting in a pause snaps to the sound after it. The timing view has the same arrows above its lit word. Drag the edges of a stretch or a slide to move where it starts and ends. Tap a slide to open its card (layout, time, text, picture or clip, captions; beside the picture on a desktop, a sheet on a phone); "+ slide" adds one at the playhead.
- **cuts**: drag across the sound in the timeline to select a stretch of time, then "cut". Cut time is hatched, left out of the playback and of the rendered video and its subtitles; the readout says "recording 1:22 → video 1:09". Drag a cut's edges to trim it; tap it for "keep" (undo the cut) or "hear the join". "pauses" finds every silence longer than a set length and cuts it down to a set remainder, as one step. Held words can be cut from their card too.
- **word timing**: hold a word (mouse or pen) and the sound around it opens under a dimmed page, with the words stacked over their exact moments. Drag left or right to move the word; past the edge the view scrolls. Let go and it closes. Double-click a word (or tap "timing" in its card, or press T with words held) to keep it open: drag any word to move it, drag the lit word's edges to stretch it, drag the sound to look along, and use ← → to nudge by 10 ms (shift 50 ms; alt moves the end), Tab for the next word, Space to play, Esc or done to close. The grey bar under a moved word marks Claude's timing; "back" returns to it. Neighbours give way rather than overlap.
- **thumbnail**: the thumbnail, with its text, look and words beside it, and save to Drive or save image.
- **playing**: the play bar sits over the bottom of the picture in the video view on a computer (it shows when the pointer comes to the picture), under the picture on a phone, and at the foot of the transcript view. It has back 5 s and on 5 s (also ← and → when no word is held), play, the time, the scrub, a speed dial (drag up or down from 0.5× to 2.5×; a tap steps 1, 1.25, 1.5, 2; a double-click returns to 1×), "jump to the word" (on by default: the picture shows the word selected in the transcript or the timeline while paused) and follow.
- **one hover**: a word under the pointer lights in the transcript, on the timeline and on the picture (where it is drawn) at once.

Signing in: Google's sign-in lasts an hour, and only the Library can renew it. Every edit is kept on the device until Drive has it. Near the end of the hour, at a quiet moment (paused, nothing open, no touch for a few seconds), the studio saves, goes through the Library and comes back to the same recording, the same moment and the same place in the transcript. Edits made after a sign-in ran out are saved the next time the studio opens.

The left panel lists the stretches (when there are any), then the default look: looks, colour, typeface, format, voice, meaning (with the switches for each theme's colour), motion, sound and stage. One undo history covers words, stretches, look, timing, cuts, slides and thumbnail. The rendered video draws the stretches and transitions exactly as the studio shows them. `?classic=1` at the end of the studio's address opens the earlier tabbed studio.

## Themes and the glossary
Theme colors come from Notion: the Glossary database's Theme options (the same ten as Substack Articles) keep their Notion color in every recording, adjusted for contrast on each palette. When Claude processes a note it tags the glossary's terms in the transcript (`notes.py tag`), and suggests themes for the note's Notion row when a theme is heard at least 4 times, or 3 times across 2 different terms.

In the studio, the Voice tab lists the themes heard in the recording: tap one (or a term) to jump to its next mention, or hide a theme's color. Tap any word to tag it: ‹ › widen the selection to a phrase; choose a theme for this place, the whole recording, or the glossary (Claude adds the term to Notion on its next run). Terms Claude suggested are underlined with dashes in Words; Accept or Reject them from the word or term sheet. These requests are saved in the recording's `edits.json` (`glossary`), and Claude applies them in Notion. Definition cards show a term's definition in the video where it is first heard, only for definitions marked Verified in Notion; unchecked definitions carry an "unverified" label in the studio.

The Library needs read access to Drive files the app didn't create (`drive.readonly`), because the captions are written by Claude. Keep this the only GitHub Pages site on the account: every Pages site under the same `*.github.io` address shares the browser storage that holds the sign-in token.

## Processing tools
`tools/notes.py` runs the local steps of processing (transcription with forced alignment, captions, listening copy for Notion, applying corrections, glossary tagging, rendering); `tools/vc.py` is the caption engine's Python side and shares `engine.js` with the studio.

Caption timing is checked against a second, silence-skipping transcription pass: on long recordings with pauses, a single whole-recording pass can slide its timestamps by up to ~20 s. `notes.py retime AUDIO CAPTIONS.json` repairs captions made before this check (Nov 23, 2026) without changing their words, so studio edits still fit.

Word edges are checked against the voice itself (`vc.speech_mask`, `vc.refine_edges`, run in `analyze`): the aligner tends to give the pause before a phrase to the first word after it, and in wind or car noise a single loudness floor cannot see that pause. The check finds speech in the voice band (300 to 4000 Hz) against a noise floor measured locally (the quietest tenth of each quarter second, over ±3 s), with Silero VAD when faster-whisper is installed. A word that sits in a pause moves onto its sound; a start with more than 120 ms of quiet before the voice, or an end with more than 200 ms after it, is trimmed. A word whose sound starts inside its own span and runs past its end starts where that sound starts. A word moves back onto earlier sound only if at least 100 ms of quiet separates that sound from the word before; sound running straight on is that word's tail. A word whose span opens on the word before, still sounding, and then crosses a pause starts after the pause. Checked on a 34-minute note against a second aligner (PocketSphinx): 239 of 262 changed starts land within 0.3 s of it. `analyze` writes the counts to `edges.json`. `notes.py edges AUDIO CAPTIONS.json` re-checks captions made before this (Dec 5, 2026): the same words, rev and tags, new times, so studio edits still fit.

## Optional: running on a computer
The standard setup is fully in the cloud. A Claude chat in the "Voice Capture" project does the work through its Google Drive and Notion connectors, and a nightly scheduled task processes new recordings. Nothing needs to be installed. The steps below are an optional speed-up for bulk work on one computer, and nothing depends on them.

**Google Drive for desktop.** Install it (https://www.google.com/drive/download/), sign in as the Drive account the app uses, and make "Voice Notes Inbox" available on the computer: either mirror My Drive, or stream it and set the folder to "Available offline". Then `notes.py publish CAPTIONS.json ... --drive-dir "<path to Voice Notes Inbox>"` writes the captions, `glossary.json`, `vocabulary.txt` and `library.json` straight into `Captions/`. Drive syncs them as updates to the existing files. The app looks files up by name and uses the newest, so nothing needs trashing, and no file descriptions are needed because the Library reads `library.json`. New recordings and studio edits appear in the same folder as ordinary files.

**Notion integration token.** At https://www.notion.so/profile/integrations, create an internal integration and copy its token. Then share the Voice Notes and Glossary databases with it: open each database, then the ••• menu, then Connections. With `NOTION_TOKEN` set, `python3 tools/notion_batch.py changes.json` applies many property updates (themes, glossary status, relations) in one command. Writing note pages (transcripts, TL;DRs) still goes through Claude's Notion connector.

**Tools.** Python 3.10+, ffmpeg, and `python3 tools/notes.py setup` (speech model, aligner, fonts; it needs Chrome or `playwright install chromium`). The scheduled nightly run stays in the cloud unless it is set to require this computer, which must then be awake.

## Tests
`python3 tests/test_tools.py` (pipeline checks) and `python3 tests/run_tests.py` (browser tests for the Library and studio). Both use a synthetic recording, so no personal data is in the repo. See `CLAUDE.md`.

## Design
Every page is drawn with the Arzaghi2.0 design system (`design/`, copied from its artifact): eight styles (Typewriter, Manuscript, Poster, Mission, Night, Score, Ticker, Plain) and two idioms (Studio: rounded lines; Game: pixel frames), picked in the Library's Settings and remembered on each device. Choices show as tinted tiles, settings as meters, help as tips on hover (on a computer) and as a line under each setting, and a destructive control asks once in its own place ("sure? tap again"). Cards and sheets arrive and leave with the system's timings; a sheet on a phone can be dragged down to close. Reduced motion is honoured.

## Desktop
On screens 900 px and wider the studio shows its side panels beside the transcript, and the video view puts the picture in the middle with the transcript in a column beside it. The Library shows recordings in a grid. Below 900 px the panels open as sheets from the header.

## Limits
Web apps on iPhone can't record with the screen locked, so the app keeps the screen awake while recording. Uploads happen while the app is open.
