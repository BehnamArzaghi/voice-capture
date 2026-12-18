#!/usr/bin/env python3
"""A recording as a public page: the voice with its captions on their ground, and a few dials a visitor can turn.

    python3 tools/piece.py build DIR EDITS --slug NAME --out OUT [--title T] [--by NAME] [--cover-at SECONDS] [--audio FILE] [--with-sound] [--fonts "A,B,C"]

DIR is a recording's work folder (captions.json and master.flac, as `notes.py render` uses it) and EDITS its studio edits
file. OUT/NAME/ is written whole and holds everything the page needs, with relative paths only:

    index.html          the viewer (piece/viewer.html with the title and the share card filled in)
    piece.json          the words as the studio shows them (corrections and added words in), the look, the dials on offer
    voice.m4a           the video's sound: the voice without its cuts, through its preset, the evening under it
    cover.jpg           one frame, for the share card and the opening
    engine.js ...       the engine files as they were at the build, so a later change to the studio never alters the piece
    fonts/              the look's font files (the same files a render reads)

The look and the corrections are taken exactly as a render takes them (notes.render_look), so the piece shows what the studio
shows. Nothing here uploads or pushes: a piece is public only once its folder is put in the site on Behnam's word.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import notes, vc  # noqa: E402

VIEWER = os.path.join(REPO, "piece", "viewer.html")
# the engine as the piece keeps it (the render page's list, vc._stage_js, plus the page's own chrome)
ENGINE_FILES = ("engine.js", "viavoce.tokens.js", "viavoce.js", "glyphs.js", "sunset.js", "arzaghi.js", "arzaghi.css",
                "vendor/harfbuzz/hb.js", "vendor/harfbuzz/harfbuzz.wasm", "vendor/harfbuzz/LICENSE")
# what a visitor can turn is in piece/style.js (three composite dials, two wheels, four overlays); the build offers the faces
# what belongs to the recording and not to a look (engine.js PER_RECORDING)
SETTABLE = ("glow", "linger", "ripple", "shimmer")   # the word energies a piece may set apart from the studio (sway is always 0)
PER_RECORDING = ("edits", "thEdits", "thOff", "marks", "aspect", "deck", "deckOn", "vvSeed", "spans", "styles", "sunKeys", "sunAuto", "sunHolds", "times", "cuts",
                 "squeeze", "breaks", "punctAdd", "adds", "snd", "denoise")
ALT_FONTS = ("Newsreader", "Pixelify Sans", "Jacquard 24", "Doto", "Grenze Gotisch")   # the other faces offered, in order; the look's own is always first
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{1,40}$")


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def look_fonts(P):
    """Every caption family the look draws with: its own, each stretch's and each styled run's."""
    fams = [vc_param(P, "font")]
    for sp in (P.get("spans") or []):
        lk = (sp or {}).get("look") or {}
        fams.append(lk.get("font") or preset_font(lk.get("preset")))
    for st in (P.get("styles") or []):
        fams.append(((st or {}).get("set") or {}).get("font"))
    return [f for f in dict.fromkeys(fams) if f and f in vc.FONT_FILES]


def engine_table(name):
    """A table of engine.js (PRESETS, DEFAULTS) read through Node, so this file never keeps a copy of it."""
    r = subprocess.run(["node", "-e", f"const VC=require({json.dumps(vc.ENGINE)});process.stdout.write(JSON.stringify(VC.{name}))"],
                       capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


_TABLES = {}


def table(name):
    if name not in _TABLES:
        _TABLES[name] = engine_table(name)
    return _TABLES[name]


def preset_font(preset):
    return (table("PRESETS").get(preset or "") or {}).get("font") or table("DEFAULTS").get("font")


def vc_param(P, key):
    """A look key as the engine resolves it: the look's own, else its preset's, else the default."""
    if P.get(key) is not None:
        return P[key]
    pre = table("PRESETS").get(P.get("preset") or "") or {}
    return pre.get(key, table("DEFAULTS").get(key))


def piece_sound(d, P, data, audio, dest):
    """The video's sound, as vc.render makes it (the cuts left out, the voice's preset, the evening, an added sound), as AAC."""
    cuts = vc.norm_cuts(P, data["duration"], data["words"])
    total = data["duration"] - sum(b - a for a, b in cuts)
    sound = audio or f"{d}/master.flac"
    if cuts:
        cut = os.path.join(os.path.dirname(dest), "_cut.flac")
        sound = vc.cut_audio(sound, cuts, data["duration"], cut) or cut
    mixed = vc.sound_mix(d, P, data, cuts, total, sound)
    stereo = mixed != sound or bool(float(P.get("spOn") or 0))
    vc.sh(["ffmpeg", "-v", "error", "-y", "-i", mixed, "-t", f"{total:.3f}", "-vn", "-ac", "2" if stereo else "1", "-ar", "48000",
           "-c:a", "aac", "-b:a", "112k" if stereo else "64k", "-movflags", "+faststart", dest])
    if os.path.exists(os.path.join(os.path.dirname(dest), "_cut.flac")):
        os.remove(os.path.join(os.path.dirname(dest), "_cut.flac"))
    return total, cuts


def cover(P, data, at, dest):
    """One frame of the piece as a JPEG 1200 px wide (the share card's size), drawn by the render page."""
    with tempfile.TemporaryDirectory() as tmp:
        json.dump(data, open(f"{tmp}/data.json", "w"))
        png = vc.frames(tmp, json.dumps(P), [at], f"{tmp}/cover")[0]
        vc.sh(["ffmpeg", "-v", "error", "-y", "-i", png, "-vf", "scale=1200:-2", "-q:v", "3", dest])
    return dest


def build(d, edits, slug, out, title=None, by="Behnam Arzaghi", cover_at=None, audio=None, with_sound=False, fonts=None, look="studio", sets=None, sound_from_start=False, low_ok=False, wait_after=None, music_db=0.0, says=None, tune=False):
    if not SLUG.match(slug):
        sys.exit("slug: lower-case letters, digits and hyphens")
    cap = json.load(open(f"{d}/captions.json"))
    E = notes.read_edits(edits, cap) if edits else {}
    # the words, cuts, timings and the look as the studio holds them now (Behnam, 17 Dec 2026, of the studio's current
    # settings against the darker render request: "yes the brighter as the default"). --look render takes the look keys of
    # the edits' render request instead, when there is one
    params, fixes = notes.render_look(dict(E, render=None), cap)
    rp = (E.get("render") or {}).get("params")
    if look == "render" and rp:
        params = dict({k: v for k, v in params.items() if k in PER_RECORDING}, **{k: v for k, v in rp.items() if k not in PER_RECORDING})
    P = dict(params, fixes=fixes) if fixes else dict(params)
    # the public page's own rules over the look. Sway is held at zero everywhere (Behnam, 17 Dec 2026: with some of the other
    # word energies it is "illegibly glitchy"); --set gives this piece's default a value of its own ("glow set to maximum")
    P.update(sets or {}); P["sway"] = 0; P["trace"] = 0   # and no line of the voice's melody ("fully remove the melodic spectrum")
    if P.get("spans"):
        P["spans"] = [dict(sp, look=dict(sp["look"], sway=0, trace=0)) if isinstance(sp.get("look"), dict) else sp for sp in P["spans"]]
    raw = cap["data"]
    data = vc.with_fixes(raw, P)                      # the words as the studio shows them
    # a caption put right for the page alone (--say "AS SHOWN=AS SAID"): the same number of words, found once; the studio's
    # transcript is not changed by this
    for pair in says or []:
        old, _, new = pair.partition("=")
        ow, nw, W = old.split(), new.split(), data["words"]
        hit = [i for i in range(len(W) - len(ow) + 1) if [str(w.get("w") or "").strip() for w in W[i:i + len(ow)]] == ow]
        if not ow or len(ow) != len(nw) or len(hit) != 1:
            sys.exit(f"--say: {old!r} is shown {len(hit)} times, or the two sides differ in their number of words")
        words = list(W)
        for k, t in enumerate(nw):                    # as vc.with_fixes puts a correction in: the word keeps its time and loses its letter timing
            c = {x: v for x, v in words[hit[0] + k].items() if x not in ("lo", "lc", "la", "lp", "sy")}
            c.update(w=" " + t, wh=" " + t, fl=False, fixed=True, p=1); words[hit[0] + k] = c
        data = dict(data, words=words)
    # a public page carries no link into his Notion, and no definition that is not verified (those are never shown)
    data["terms"] = [{k: v for k, v in t.items() if k != "url" and (t.get("v") or k not in ("def", "src"))} for t in data.get("terms") or []]
    deck, media = vc.stage_sources(P, raw)
    notes_out = []
    if media:
        notes_out.append(f"{len(media)} slide picture(s) or clip(s) are not carried into a piece yet: they draw as labelled plates")
    dest = os.path.join(out, slug)
    if os.path.exists(dest):
        shutil.rmtree(dest)
    os.makedirs(os.path.join(dest, "fonts"))
    # The added sound (P.snd: music or ambience he placed under the voice) is someone else's recording more often than not, and a
    # piece is public: it stays out unless asked for by name (--with-sound), which is his call on the rights.
    snd = vc.snd_norm(P.get("snd"))
    if snd and not with_sound:
        notes_out.append(f"the added sound ({snd.get('name') or 'unnamed'}) is left out: pass --with-sound once its rights allow a public page")
    PS = dict(P, snd=None)     # the added sound is a file of its own beside the voice, so a visitor can turn it off
    if audio:
        level = "given"
        # a piece's voice comes from the master, never a listening copy (Behnam, 18 Dec 2026): those are 24 kHz and cleaned for the phone
        rate = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=sample_rate", "-of", "csv=p=0", audio], capture_output=True, text=True).stdout.strip()
        if rate.isdigit() and int(rate) < 44100 and not low_ok:
            sys.exit(f"nothing built: {os.path.basename(audio)} is {rate} Hz, a listening copy by the look of it. Give the master (master.flac), or pass --allow-low-rate if this is the best there is.")
    else:
        audio, level = notes.render_audio(d, params, cap)
    total, cuts = piece_sound(d, PS, data, audio, os.path.join(dest, "voice.m4a"))
    music = None
    if snd and with_sound:
        PM = P
        if sound_from_start:      # the volume line's silent opening is filled: from the very beginning the sound holds the level the
            sn = dict(P["snd"]); pts = [list(k) for k in (sn.get("pts") or [])]   # line has 15 s after it first sounds (past any swell it opens with)
            i = next((j for j, k in enumerate(pts) if float(k[1]) > 0.001), None)
            if i:
                import numpy as np
                v0 = float(np.interp(pts[i][0] + 15, [k[0] for k in pts], [k[1] for k in pts]))
                pts = [[0.0, v0]] + [[k[0], v0] for k in pts[:i] if k[0] > 0] + pts[i:]
                sn["pts"] = pts; PM = dict(P, snd=sn)
        wav = vc.snd_track(d, PM, cuts, total, os.path.join(dest, "_music.wav"))
        vc.sh(["ffmpeg", "-v", "error", "-y", "-i", wav, "-t", f"{total:.3f}", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", os.path.join(dest, "music.m4a")])
        os.remove(wav); music = "music.m4a"
    credits = []
    if float(vc_param(P, "sun") or 0) == 1 and float(vc_param(P, "sunAmb") if vc_param(P, "sunAmb") is not None else 0.45) > 0:
        credits.append({"what": "Evening sound", "who": "klankbeeld", "where": "freesound.org", "href": "https://freesound.org/people/klankbeeld/", "licence": "CC BY 4.0", "changes": "excerpts, levelled and mixed"})
    title = title or cap.get("title") or "Voice note"
    head, _, sub = title.partition(": ")
    first = next((w["s"] for w in data["words"] if not w.get("fl") and (w.get("w") or "").strip()), 0.0)
    at = cover_at if cover_at is not None else max(0.0, first - 0.6)   # the ground at its first hour, before any word: the title sits on it
    cover(P, raw, at, os.path.join(dest, "cover.jpg"))
    made_font = vc_param(P, "font")
    alts = [f for f in (fonts if fonts is not None else list(ALT_FONTS) + [k for k in vc.FONT_FILES if k not in ALT_FONTS]) if f != made_font and f in vc.FONT_FILES]   # the other faces on the wheel: every face there is unless --fonts names them
    fams, faces = list(look_fonts(P)) + alts, []
    for fam, path, w, st in vc.font_faces():
        if fam not in fams:
            continue
        name = os.path.basename(path); src = os.path.join(vc.FONT_DIR, name)
        if not os.path.exists(src):
            sys.exit(f"font file missing: {src} (run: python3 tools/notes.py setup)")
        shutil.copy(src, os.path.join(dest, "fonts", name))
        faces.append({"family": fam, "file": "fonts/" + name, "weight": w, "style": st})
    shutil.copy(os.path.join(REPO, "piece", "style.js"), os.path.join(dest, "style.js"))
    for f in ENGINE_FILES:
        src = os.path.join(REPO, f)
        if os.path.exists(src):
            os.makedirs(os.path.dirname(os.path.join(dest, f)), exist_ok=True)
            shutil.copy(src, os.path.join(dest, f))
    look = {k: v for k, v in P.items() if k not in ("fixes", "snd")}
    # places where the piece waits for a click (Behnam, 18 Dec 2026: "the one place in the preview that requires a click to
    # continue the talk"): each --wait-after names the words a screen ends on; the page pauses under half a second after the last of them
    waits = []
    for text in wait_after or []:
        key = lambda t: re.sub(r"[^a-z0-9]+", "", str(t).lower())
        want, W = key(text), [w for w in data["words"] if key(w.get("w"))]
        hit = [j for j in range(len(W)) for i in range(max(0, j - 40), j + 1) if "".join(key(w["w"]) for w in W[i:j + 1]) == want]
        if len(hit) != 1 or hit[0] + 1 >= len(W):
            sys.exit(f"--wait-after: {text!r} is heard {len(hit)} times in the words as shown; give words that end one screen only")
        waits.append(round(min(W[hit[0]]["e"] + 0.45, max(W[hit[0]]["e"] + 0.15, W[hit[0] + 1]["s"] - 0.3)), 3))   # while the screen is still up
    piece = {"v": 1, "title": head, "subtitle": sub, "by": by, "recordedAt": cap.get("recordedAt"), "duration": round(total, 3),
             "audio": "voice.m4a", "music": music, "cover": "cover.jpg", "faces": faces, "fonts": [made_font] + alts, "credits": credits, "look": look, "waits": sorted(waits), "musicDb": float(music_db or 0), "tune": 1 if tune else 0, "data": data,
             "built": {"rev": cap.get("rev"), "base": E.get("base"), "denoise": level,
                       "code": subprocess.run(["git", "-C", REPO, "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()}}
    json.dump(piece, open(os.path.join(dest, "piece.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    mins = max(1, round(total / 60))
    desc = (sub[:1].upper() + sub[1:] + ". " if sub else "") + f"A voice note by {by}, {mins} min."
    css = "\n".join(f'@font-face{{font-family:"{f["family"]}";src:url("{f["file"]}");font-weight:{f["weight"]};font-style:{f["style"]};font-display:block;}}'
                    for f in faces)
    html = open(VIEWER).read()
    for k, v in (("__TITLE__", esc(head)), ("__DESC__", esc(desc)), ("__BY__", esc(by)), ("/*FACES*/", css)):
        html = html.replace(k, v)
    open(os.path.join(dest, "index.html"), "w").write(html)
    files = sorted((os.path.relpath(os.path.join(r, f), dest), os.path.getsize(os.path.join(r, f))) for r, _, fs in os.walk(dest) for f in fs)
    report = {"folder": dest, "title": head, "subtitle": sub, "minutes": round(total / 60, 1), "cuts": len(cuts), "words": len(data["words"]),
              "corrections_shown": len(fixes), "fonts": fams, "dials": ["weather", "matter"], "faces_offered": piece["fonts"],
              "files": [{"path": p, "mb": round(n / 1e6, 2)} for p, n in files], "total_mb": round(sum(n for _, n in files) / 1e6, 1), "notes": notes_out}
    print(json.dumps(report, indent=1, ensure_ascii=False))
    return report


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    b = sp.add_parser("build"); b.add_argument("dir"); b.add_argument("edits", nargs="?")
    b.add_argument("--slug", required=True); b.add_argument("--out", required=True); b.add_argument("--title"); b.add_argument("--by", default="Behnam Arzaghi")
    b.add_argument("--allow-low-rate", action="store_true", help="build although --audio is under 44.1 kHz")
    b.add_argument("--cover-at", type=float); b.add_argument("--audio", help="the voice file to use as it is (else master.flac at the studio's noise level)")
    b.add_argument("--fonts", help="the other faces a visitor can choose, comma-separated (default: every face, ALT_FONTS first)")
    b.add_argument("--look", choices=("render", "studio"), default="studio", help="studio: the studio's current look (default); render: the look keys of the edits' render request, when there is one")
    b.add_argument("--sound-from-start", action="store_true", help="with --with-sound: the added sound is heard from the beginning, where the studio's volume line holds it silent at first")
    b.add_argument("--set", action="append", metavar="KEY=NUMBER", help="a value of this piece's default look that differs from the studio's (one of SETTABLE), e.g. --set glow=1")
    b.add_argument("--wait-after", action="append", metavar="WORDS", help="the piece waits for a click once these words have been shown (the last words of one screen, heard once)")
    b.add_argument("--tune", action="store_true", help="show the temporary sliders for the grass wave (a trial build, never a public one)")
    b.add_argument("--music-db", type=float, default=0.0, metavar="DB", help="with --with-sound: the level the added sound starts at on the page, against its level in the video (e.g. -3)")
    b.add_argument("--say", action="append", metavar="SHOWN=SAID", help="a caption put right on this page only: the words as shown, =, the words as said (the same number of words, shown once)")
    b.add_argument("--with-sound", action="store_true", help="carry the sound added under the voice in the studio, as a file of its own a visitor can turn off (only when its rights allow a public page)")
    a = ap.parse_args()
    if a.cmd == "build":
        sets = {}
        for kv in a.set or []:
            k, _, v = kv.partition("=")
            if k not in SETTABLE: sys.exit(f"--set: {k} is not one of {', '.join(SETTABLE)}")
            sets[k] = float(v)
        build(a.dir, a.edits, a.slug, a.out, a.title, a.by, a.cover_at, a.audio, a.with_sound, [f.strip() for f in a.fonts.split(",")] if a.fonts else None, a.look, sets, a.sound_from_start, a.allow_low_rate, a.wait_after, a.music_db, a.say, a.tune)


if __name__ == "__main__":
    main()
