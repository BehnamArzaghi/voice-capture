#!/usr/bin/env python3
"""A recording as a public page: the voice with its captions on their ground, and a few dials a visitor can turn.

    python3 tools/piece.py build DIR EDITS --slug NAME --out OUT [--title T] [--by NAME] [--cover-at SECONDS] [--audio FILE] [--with-sound]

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
# what a visitor can turn. A dial on the ground writes its look key; "expressive" scales the look's own voice-to-type amounts
# (0 = plain words, 1 = as made). Ground dials are offered only when the look has a ground.
GROUND_DIALS = [
    {"key": "sunNight", "label": "night", "min": 0, "max": 1, "step": 0.05, "tip": "The palette, from ember to deep night. The hour itself follows the recording."},
    {"key": "sunTex", "label": "texture", "min": 0, "max": 1, "step": 0.05, "tip": "From fine line to coarse pixels."},
    {"key": "sunFlow", "label": "flow", "min": 0, "max": 1, "step": 0.05, "tip": "How far the picture runs and swirls."},
    {"key": "sunWind", "label": "wind", "min": 0, "max": 2, "step": 0.1, "tip": "The wind through the field."},
]
EXPRESSIVE = {"key": "expressive", "label": "voice", "min": 0, "max": 1, "step": 0.05, "tip": "How far the voice shapes the letters: plain words at one end, as made at the other."}
EXPRESSIVE_KEYS = ("weightAmt", "sizeAmt", "lift", "tilt", "stretch", "attack", "emphasis", "trace")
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


def dials_for(P):
    out = []
    if float(vc_param(P, "sun") or 0) > 0:
        for d in GROUND_DIALS:
            out.append(dict(d, value=float(vc_param(P, d["key"]) if vc_param(P, d["key"]) is not None else (d["min"] + d["max"]) / 2)))
    if any(float(vc_param(P, k) or 0) > 0 for k in EXPRESSIVE_KEYS):
        out.append(dict(EXPRESSIVE, value=1, keys=[k for k in EXPRESSIVE_KEYS if float(vc_param(P, k) or 0) > 0]))
    return out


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


def build(d, edits, slug, out, title=None, by="Behnam Arzaghi", cover_at=None, audio=None, with_sound=False):
    if not SLUG.match(slug):
        sys.exit("slug: lower-case letters, digits and hyphens")
    cap = json.load(open(f"{d}/captions.json"))
    E = notes.read_edits(edits, cap) if edits else {}
    # the look as the studio holds it now, not the one saved with an earlier render request
    params, fixes = notes.render_look(dict(E, render=None), cap)
    P = dict(params, fixes=fixes) if fixes else dict(params)
    raw = cap["data"]
    data = vc.with_fixes(raw, P)                      # the words as the studio shows them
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
    PS = P if with_sound else dict(P, snd=None)
    if audio:
        level = "given"
    else:
        audio, level = notes.render_audio(d, params, cap)
    total, cuts = piece_sound(d, PS, data, audio, os.path.join(dest, "voice.m4a"))
    credits = []
    if float(vc_param(P, "sun") or 0) == 1 and float(vc_param(P, "sunAmb") if vc_param(P, "sunAmb") is not None else 0.45) > 0:
        credits.append({"what": "Evening sound", "who": "klankbeeld", "where": "freesound.org", "href": "https://freesound.org/people/klankbeeld/", "licence": "CC BY 4.0", "changes": "excerpts, levelled and mixed"})
    title = title or cap.get("title") or "Voice note"
    head, _, sub = title.partition(": ")
    first = next((w["s"] for w in data["words"] if not w.get("fl") and (w.get("w") or "").strip()), 0.0)
    at = cover_at if cover_at is not None else max(0.0, first - 0.6)   # the ground at its first hour, before any word: the title sits on it
    cover(P, raw, at, os.path.join(dest, "cover.jpg"))
    fams, faces = look_fonts(P), []
    for fam, path, w, st in vc.font_faces():
        if fam not in fams:
            continue
        name = os.path.basename(path); src = os.path.join(vc.FONT_DIR, name)
        if not os.path.exists(src):
            sys.exit(f"font file missing: {src} (run: python3 tools/notes.py setup)")
        shutil.copy(src, os.path.join(dest, "fonts", name))
        faces.append({"family": fam, "file": "fonts/" + name, "weight": w, "style": st})
    for f in ENGINE_FILES:
        src = os.path.join(REPO, f)
        if os.path.exists(src):
            os.makedirs(os.path.dirname(os.path.join(dest, f)), exist_ok=True)
            shutil.copy(src, os.path.join(dest, f))
    look = {k: v for k, v in P.items() if k not in ("fixes", "snd")}
    piece = {"v": 1, "title": head, "subtitle": sub, "by": by, "recordedAt": cap.get("recordedAt"), "duration": round(total, 3),
             "audio": "voice.m4a", "cover": "cover.jpg", "faces": faces, "dials": dials_for(P), "credits": credits, "look": look, "data": data,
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
              "corrections_shown": len(fixes), "fonts": fams, "dials": [x["label"] for x in piece["dials"]],
              "files": [{"path": p, "mb": round(n / 1e6, 2)} for p, n in files], "total_mb": round(sum(n for _, n in files) / 1e6, 1), "notes": notes_out}
    print(json.dumps(report, indent=1, ensure_ascii=False))
    return report


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    b = sp.add_parser("build"); b.add_argument("dir"); b.add_argument("edits", nargs="?")
    b.add_argument("--slug", required=True); b.add_argument("--out", required=True); b.add_argument("--title"); b.add_argument("--by", default="Behnam Arzaghi")
    b.add_argument("--cover-at", type=float); b.add_argument("--audio", help="the voice file to use as it is (else master.flac at the studio's noise level)")
    b.add_argument("--with-sound", action="store_true", help="mix the sound added under the voice in the studio (only when its rights allow a public page)")
    a = ap.parse_args()
    if a.cmd == "build":
        build(a.dir, a.edits, a.slug, a.out, a.title, a.by, a.cover_at, a.audio, a.with_sound)


if __name__ == "__main__":
    main()
