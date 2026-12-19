#!/usr/bin/env python3
"""voicecap v2: voice memo -> expressive kinetic captions (live player + YouTube MP4).

  vc.py setup                          install deps, speech model, fonts (once per session)
  vc.py run AUDIO --out DIR [opts]     prepare + transcribe + analyze (letters, envelopes, function words)
  vc.py fix DIR --text corrected.txt   replace transcript words, keep timings
  vc.py concepts DIR --file c.json     color key concepts by theme
  vc.py player DIR [--params p.json]   build DIR/player/ (index.html, audio.mp4, data.json)
  vc.py render DIR [--params p.json] [--start S --dur D] [--out file.mp4]
  vc.py text DIR | vc.py srt DIR       plain transcript | captions.srt for YouTube
  vc.py thumb DIR --spec s.json [--out f.png] [--data captions.json]   the studio's thumbnail as a PNG
"""
import argparse, base64, difflib, hashlib, json, math, os, re, shutil, subprocess, sys, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
# the drawing engine is shared with the phone app's studio page, so it lives at the repo root
ENGINE = next(p for p in (os.path.join(HERE, "engine.js"), os.path.join(HERE, "..", "engine.js")) if os.path.exists(p))
MODEL_DIR = os.path.expanduser("~/.cache/voicecap/whisper-small")
NPM = "https://registry.npmjs.org/@skillninja/shortmovie-telop-model-p{i}/-/shortmovie-telop-model-p{i}-1.0.0.tgz"
NPM_SHA512 = [
    "mbI7QraPOHdI8bSLHV+QpTJ4FGB9+JMRFzPqL40FuqHR5gbLslQhXdph1dIJsZinz1WrzoPN5AdAzfw4aAz/Gg==",
    "t6TNxvNeJcqXIazyw3gKlw/OgNlDxtkaCthho3rcd0aLETMFTnpjspPet8CGACyhLO2XYh3PxNkehsA6PZUPDA==",
    "k5GgG+xSLyXmp55tuUgy7ftLMOre0G+Bdy/8+FbGNngwr9uBY1ObOmsbtHogyTGBaSanN5TU9Gl+u8bAHYJWuw==",
    "0awk1t9YzTjFj33z6ktzBwmWyq4xtAP3hAGsrjXaUzf8bwoOx3o3WFlkBsE7526uCSpFwIudi1ziTEPPdT9hKQ==",
]
MODEL_SHA256 = "ca732cb1379efc49417d028465f543d83a39de2c61f3027678de103dc404ce73"
SR = 16000
HOP = 160  # 10 ms analysis frames
ALIGN_TOL = 1.2  # s: a forced-alignment placement further than this from its checked timing is rejected (see fix, _off_anchor)


FONT_SHA = "cc5661d43cd4f9aad5567033a8e15ca28dc35c86"
FONT_FILES = {  # family -> path in github.com/google/fonts (variable TTFs)
    "EB Garamond": "ofl/ebgaramond/EBGaramond[wght].ttf",
    "Newsreader": "ofl/newsreader/Newsreader[opsz,wght].ttf",
    "Fraunces": "ofl/fraunces/Fraunces[SOFT,WONK,opsz,wght].ttf",
    "Source Serif 4": "ofl/sourceserif4/SourceSerif4[opsz,wght].ttf",
    "Hanken Grotesk": "ofl/hankengrotesk/HankenGrotesk[wght].ttf",
    "Inter": "ofl/inter/Inter[opsz,wght].ttf",
    "DM Sans": "ofl/dmsans/DMSans[opsz,wght].ttf",
    "Bricolage Grotesque": "ofl/bricolagegrotesque/BricolageGrotesque[opsz,wdth,wght].ttf",
    # Via Voce voices: static files, one per weight/style -> (path, weight, style)
    "IM Fell English": [("ofl/imfellenglish/IMFeENrm28P.ttf", 400, "normal"), ("ofl/imfellenglish/IMFeENit28P.ttf", 400, "italic")],
    "IBM Plex Mono": [("ofl/ibmplexmono/IBMPlexMono-Regular.ttf", 400, "normal"), ("ofl/ibmplexmono/IBMPlexMono-Medium.ttf", 500, "normal"),
                      ("ofl/ibmplexmono/IBMPlexMono-SemiBold.ttf", 600, "normal"), ("ofl/ibmplexmono/IBMPlexMono-Italic.ttf", 400, "italic")],
    "Special Elite": [("apache/specialelite/SpecialElite-Regular.ttf", 400, "normal")],
    "Silkscreen": [("ofl/silkscreen/Silkscreen-Regular.ttf", 400, "normal"), ("ofl/silkscreen/Silkscreen-Bold.ttf", 700, "normal")],
    "Syne Tactile": [("ofl/synetactile/SyneTactile-Regular.ttf", 400, "normal")],
    # Technically Speaking's worlds: needlework pixels, modular elements, dot matrix, CRT, blackletter, 1980s pixels
    "Jacquard 24": [("ofl/jacquard24/Jacquard24-Regular.ttf", 400, "normal")],
    "Handjet": "ofl/handjet/Handjet[ELGR,ELSH,wght].ttf",
    "Doto": "ofl/doto/Doto[ROND,wght].ttf",
    "Workbench": "ofl/workbench/Workbench[BLED,SCAN].ttf",
    "Grenze Gotisch": "ofl/grenzegotisch/GrenzeGotisch[wght].ttf",
    "Pixelify Sans": "ofl/pixelifysans/PixelifySans[wght].ttf",
}


def font_faces():
    """(family, path in google/fonts, css weight, style) for every font file the renderer loads."""
    for fam, v in FONT_FILES.items():
        if isinstance(v, str):
            yield fam, v, "100 1000", "normal"
        else:
            for path, w, st in v:
                yield fam, path, str(w), st
FONT_DIR = os.path.expanduser("~/.cache/voicecap/fonts")
CHROME_CANDIDATES = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]


def chrome_path():
    for c in CHROME_CANDIDATES:
        if os.path.exists(c):
            return c
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            return p.chromium.executable_path if os.path.exists(p.chromium.executable_path) else None
    except Exception:
        return None


def setup_fonts_and_browser():
    os.makedirs(FONT_DIR, exist_ok=True)
    for fam, path, _, _ in font_faces():
        dest = os.path.join(FONT_DIR, os.path.basename(path))
        if os.path.exists(dest) and os.path.getsize(dest) > 8000:
            continue
        url = f"https://raw.githubusercontent.com/google/fonts/{FONT_SHA}/" + path.replace("[", "%5B").replace("]", "%5D")
        sh(["curl", "-sSf", "-o", dest, url])
    try:
        import pocketsphinx  # noqa
    except ImportError:
        sh([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "pocketsphinx>=5.1"])
    try:  # pronunciations for names and terms the aligner's dictionary lacks; without it the letter rules stand in
        import g2p_en  # noqa
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "g2p_en"])
    try:
        import nltk
        for pkg, where in (("averaged_perceptron_tagger", "taggers"), ("averaged_perceptron_tagger_eng", "taggers"), ("cmudict", "corpora")):
            try:
                nltk.data.find(f"{where}/{pkg}")
            except LookupError:
                nltk.download(pkg, quiet=True)
    except Exception:
        pass
    try:
        import playwright  # noqa
    except ImportError:
        sh([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "playwright"])
    if not chrome_path():
        sys.exit("no Chrome/Chromium found for the video renderer")


# ---------------------------------------------------------------- analysis v2 helpers
FUNCTION_WORDS = set("""a an the and or but nor so yet for of in on at to from by with without within about into onto over under
than then as if that this these those there here it its it's is are was were be been being am do does did done have has had having
will would shall should can could may might must not no i me my mine myself you your yours yourself he him his she her hers we us our
ours they them their theirs what which who whom whose when where why how all any some such very just also too really like um uh oh
well kind sort lot gonna wanna i'm you're it's that's there's i've i'll i'd don't doesn't didn't isn't aren't wasn't weren't can't
won't wouldn't couldn't shouldn't let's maybe actually even more most much many each every one own other another same okay yeah right
you've you'd we're they're he's she's what's here's who's thing things something anything stuff get got go going know mean say said
up out off down just quite rather sometimes always never often because while though although whether either neither both""".split())
DIGRAPHS = ("th", "sh", "ch", "ph", "wh", "ck", "ng", "gh", "qu")
VOWELS = set("aeiouy")
SONORANT = set("lrmnwy")
FRIC = set("sfvzhj")
CLASS_TARGET = {"V": 1.0, "S": 0.6, "F": 0.22, "P": 0.08}


def _units(word):
    """Split a word into grapheme units [(class, [char idx...])]; non-letters attach to the previous unit."""
    s = word.lower()
    units, i = [], 0
    while i < len(s):
        ch = s[i]
        if not ch.isalpha():
            if units:
                units[-1][1].append(i)
            else:
                units.append(["X", [i]])
            i += 1
            continue
        if ch in "aeiou" or (ch == "y" and not (i == 0 and i + 1 < len(s) and s[i + 1] in "aeiou")):
            j = i
            while j < len(s) and s[j] in VOWELS:
                j += 1
            units.append(["V", list(range(i, j))]); i = j
            continue
        two = s[i:i + 2]
        if two in DIGRAPHS:
            cls = "S" if two == "ng" else ("F" if two in ("th", "sh", "ph", "gh") else "P")
            if two == "wh":
                cls = "S"
            if two == "qu":
                cls = "P"
            units.append([cls, [i, i + 1]]); i += 2
            continue
        cls = "S" if ch in SONORANT else ("F" if ch in FRIC else "P")
        units.append([cls, [i]]); i += 1
    # silent final e
    letters = [u for u in units if u[0] != "X"]
    if len(letters) >= 3 and letters[-1][0] == "V" and s[letters[-1][1][0]:letters[-1][1][-1] + 1] == "e" \
            and sum(1 for u in letters if u[0] == "V") >= 2:
        letters[-1][0] = "E"
    return units


def _align_word(units, son):
    """Monotonic DP: each unit gets >=1 frame; vowels sit on sonorous frames. Returns frame start per unit."""
    M, N = len(units), len(son)
    tgt = np.array([CLASS_TARGET.get(c, 0.3) if c != "E" else 0.3 for c, _ in units])
    if N < M:
        return [int(round(k * N / M)) for k in range(M)]
    o = son
    if o.max() - o.min() > 1e-6:
        o = (o - o.min()) / (o.max() - o.min())
    cost = np.abs(o[:, None] - tgt[None, :])
    cost[:, [k for k, (c, _) in enumerate(units) if c == "E"]] += 0.4  # silent e: as short as possible
    dp = np.full((N, M), np.inf); bk = np.zeros((N, M), int)
    dp[0, 0] = cost[0, 0]
    for f in range(1, N):
        stay = dp[f - 1]
        move = np.concatenate([[np.inf], dp[f - 1, :-1]])
        better = move < stay
        dp[f] = np.where(better, move, stay) + cost[f]
        bk[f] = np.where(better, 1, 0)
    starts, u = [0] * M, M - 1
    for f in range(N - 1, 0, -1):
        if bk[f, u]:
            starts[u] = f; u -= 1
            if u == 0:
                break
    return starts


def _b64u8(arr):
    return base64.b64encode(np.asarray(arr, np.uint8).tobytes()).decode()


def letters_and_envelopes(W, st, db, floor):
    """Adds per-letter timing/loudness/pitch to words; returns 50 Hz envelopes (base64 uint8)."""
    p97 = np.percentile(db[db > floor + 8], 97) if np.any(db > floor + 8) else floor + 30
    loud = np.clip((db - floor) / max(1e-3, p97 - floor), 0, 1)
    voiced = ~np.isnan(st)
    son = loud * (0.4 + 0.6 * voiced)
    nF = len(st)
    for w in W:
        text = w["w"].strip()
        a = min(nF - 1, int(w["s"] * 100)); b = max(a + 1, min(nF, int(round(w["e"] * 100))))
        units = _units(text)
        letter_units = [u for u in units if u[0] != "X"] or units
        starts = _align_word(letter_units, son[a:b])
        onset = [0] * len(text); cls = ["X"] * len(text); amp = [0] * len(text); pit = [0] * len(text)
        kmap = {id(u): k for k, u in enumerate(letter_units)}
        for u in units:
            if id(u) not in kmap:
                f0, f1 = 0, 1
            else:
                k = kmap[id(u)]
                f0 = starts[k]; f1 = max(f0 + 1, starts[k + 1] if k + 1 < len(starts) else (b - a))
            seg_l = loud[a + f0:a + f1]; seg_p = st[a + f0:a + f1]
            pk = int(round(255 * float(seg_l.max()))) if len(seg_l) else 0
            pp = seg_p[~np.isnan(seg_p)]
            pv = int(np.clip(round(float(np.median(pp)) * 8) + 128, 1, 255)) if len(pp) else 0
            for ci in u[1]:
                onset[ci] = f0 * 10; cls[ci] = u[0]; amp[ci] = pk; pit[ci] = pv
        for ci, ch in enumerate(text):  # punctuation inherits previous char timing
            if not ch.isalpha():
                cls[ci] = "X"
                if ci > 0:
                    onset[ci] = onset[ci - 1]; amp[ci] = amp[ci - 1]; pit[ci] = pit[ci - 1]
        sy, prev = [0], None  # syllables: a vowel after the first takes the consonant unit right before it
        seen_v = False
        for u in letter_units:
            if u[0] == "V":
                if seen_v:
                    start = prev[1][0] if prev is not None and prev[0] in "SFP" else u[1][0]
                    if start > sy[-1]:
                        sy.append(start)
                seen_v = True
            prev = u
        w.update({"lo": onset, "lc": "".join(cls), "la": amp, "lp": pit, "sy": sy,
                  "fn": re.sub(r"[^\w']", "", text.lower()) in FUNCTION_WORDS})
    # 50 Hz envelopes
    l50 = np.convolve(loud, np.ones(3) / 3, mode="same")[::2]
    s50 = st[::2]
    p8 = np.where(np.isnan(s50), 0, np.clip(np.round(np.nan_to_num(s50) * 8) + 128, 1, 255))
    return {"hz": 50, "loud": _b64u8(np.round(l50 * 255)), "pitch": _b64u8(p8)}


def apply_concepts(out, spec):
    """spec: {"themes":[{"name":..}], "terms":[{"term":"archetype","theme":"Soul-making"}, ...]}"""
    D = json.load(open(f"{out}/data.json"))
    themes = [t["name"] if isinstance(t, dict) else t for t in spec.get("themes", [])]
    for t in spec.get("terms", []):
        if t["theme"] not in themes:
            themes.append(t["theme"])
    norm = lambda s: re.sub(r"'s$", "", re.sub(r"[^\w'-]", "", s.lower()))

    def stem(x):
        for suf in ("ically", "ality", "ness", "ally", "ical", "ings", "ing", "ies", "ied", "es", "ed", "al", "ly", "s", "e", "y"):
            if x.endswith(suf) and len(x) - len(suf) >= 4:
                return x[: -len(suf)]
        return x
    terms = []
    for t in spec.get("terms", []):
        toks = [stem(norm(x)) for x in t["term"].split()]
        terms.append((toks, themes.index(t["theme"])))
    terms.sort(key=lambda x: -len(x[0]))
    W = D["words"]
    toks = [stem(norm(w["w"])) for w in W]
    for w in W:
        w.pop("th", None)
    hits = 0
    for i in range(len(W)):
        for tt, th in terms:
            if toks[i:i + len(tt)] == tt and all("th" not in W[j] for j in range(i, i + len(tt))):
                for j in range(i, i + len(tt)):
                    W[j]["th"] = th; W[j]["fn"] = False
                hits += 1
                break
    D["themes"] = themes
    json.dump(D, open(f"{out}/data.json", "w"), separators=(",", ":"))
    log(f"concepts: {len(themes)} themes, {hits} term hits across {sum(1 for w in W if 'th' in w)} words")


def log(*a):
    print(*a, flush=True)


def sh(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


# ---------------------------------------------------------------- setup
def setup(_=None):
    try:
        import faster_whisper  # noqa
    except ImportError:
        sh([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "faster-whisper"])
    setup_fonts_and_browser()
    setup_deep_filter()
    mb = os.path.join(MODEL_DIR, "model.bin")
    if os.path.exists(mb) and os.path.getsize(mb) > 2e8:
        log("setup ok (model cached)")
        return
    os.makedirs(MODEL_DIR, exist_ok=True)
    tmp = os.path.join(MODEL_DIR, "dl")
    os.makedirs(tmp, exist_ok=True)
    procs = [subprocess.Popen(["curl", "-sSf", "-o", f"{tmp}/p{i}.tgz", NPM.format(i=i)]) for i in range(4)]
    if any(p.wait() for p in procs):
        sys.exit("model download failed (npm registry unreachable?)")
    for i in range(4):
        dg = base64.b64encode(hashlib.sha512(open(f"{tmp}/p{i}.tgz", "rb").read()).digest()).decode()
        if dg != NPM_SHA512[i]:
            sys.exit(f"integrity mismatch on model part {i}; refusing to use it")
        sh(["tar", "xzf", f"{tmp}/p{i}.tgz", "-C", tmp])
        for f in os.listdir(f"{tmp}/package"):
            if f.endswith((".json",)) and f != "package.json":
                shutil.copy(f"{tmp}/package/{f}", MODEL_DIR)
            if f.startswith("model.bin.part"):
                shutil.move(f"{tmp}/package/{f}", f"{tmp}/{f}")
        shutil.rmtree(f"{tmp}/package")
    with open(mb, "wb") as o:
        for i in range(4):
            with open(f"{tmp}/model.bin.part{i}", "rb") as f:
                shutil.copyfileobj(f, o)
    if hashlib.sha256(open(mb, "rb").read()).hexdigest() != MODEL_SHA256:
        os.remove(mb)
        sys.exit("model checksum mismatch")
    shutil.rmtree(tmp)
    log("setup ok (Whisper small int8 installed)")


# ---------------------------------------------------------------- prepare
def probe(path):
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,channels",
                                   "-of", "json", path], capture_output=True, text=True).stdout or "{}")
    dur = float(j.get("format", {}).get("duration", 0) or 0)
    has_audio = any(s.get("codec_type") == "audio" for s in j.get("streams", []))
    return dur, has_audio


def prepare(src, out, normalize=True):
    os.makedirs(out, exist_ok=True)
    dur, ok = probe(src)
    if not ok:
        sys.exit("no audio stream found in input")
    log(f"input: {os.path.basename(src)}  {dur/60:.1f} min")
    sh(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", f"{out}/a16.wav"])
    af = ["-af", "loudnorm=I=-16:TP=-1.5:LRA=11"] if normalize else []
    sh(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", *af, "-ar", "48000", "-ac", "2", "-c:a", "flac", f"{out}/master.flac"])
    kbps = int(max(24, min(64, 19.5 * 8 * 1024 / max(dur, 1))))
    sh(["ffmpeg", "-v", "error", "-y", "-i", f"{out}/master.flac", "-ac", "1", "-c:a", "aac", "-b:a", f"{kbps}k",
        "-movflags", "+faststart", f"{out}/audio.m4a"])
    return dur


def load16(out):
    import wave
    with wave.open(f"{out}/a16.wav") as w:
        return np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0


# ---------------------------------------------------------------- noise reduction
# RNNoise (Valin, 2018) through ffmpeg's arnndn, with the "somnolent-hogwash" model trained for speech under recording noise
# (GregorR/rnnoise-models; the model files are not subject to copyright). On Behnam's car and wind recordings it lowered the
# noise between words by 10-17 dB without hurting transcription (Whisper agreed with the transcript as well or better).
RNN_MODEL = os.path.join(HERE, "models", "sh.rnnn")
CLEAN_LEVELS = ("off", "light", "full", "deep")


def clean_chain(level):
    """ffmpeg -af chain for a noise-reduction level. Light keeps some room sound; Full also removes the steady hiss left after RNNoise."""
    m = RNN_MODEL.replace("\\", "/").replace(":", "\\:")
    # cleaning lowers the voice too; speechnorm brings it back up per phrase without lifting the quiet gaps (dynaudnorm did, and
    # undid about 2 dB of the gain)
    level_up = "speechnorm=e=6:r=0.0001:l=1,alimiter=limit=0.95"
    if level == "light":
        return f"highpass=f=80,arnndn=m={m}:mix=0.85,{level_up}"
    if level == "full":
        return f"highpass=f=100,arnndn=m={m},afftdn=nr=10:nf=-50:tn=1,{level_up}"
    return None


def clean_audio(src, level, dest, extra=(), words=None):
    """Write SRC with noise reduction LEVEL to DEST (format from its extension; EXTRA = output options such as codec and bitrate).
    WORDS (timed) let the deep level also turn down mic blasts between words."""
    if level == "deep":
        return deep_clean(src, dest, extra, words)
    chain = clean_chain(level)
    sh(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", *(["-af", chain] if chain else []), *extra, dest])
    return dest


# The deep level: DeepFilterNet3 (Schröter, Rosenkranz, Escalante-B., Maier, Interspeech 2023), run through the project's own
# prebuilt `deep-filter` program (MIT/Apache-2.0, the model is inside it), then blast ducking. On Behnam's "No one knows how it
# works" (breath blasts on the mic, 9-14 dB over the voice) the blasts ended 33-61 dB under the voice, against 6-30 dB with Full
# (trial of 19 Dec 2026, on a 10 s stretch of the 32 kbps listening copy). It runs at about 0.13x real time on 4 CPUs.
DEEP_VERSION = "0.5.6"
DEEP_URL = "https://github.com/Rikorose/DeepFilterNet/releases/download/v{v}/deep-filter-{v}-{target}"
DEEP_SHA256 = {
    "x86_64-unknown-linux-musl": "70775e251eee44c0f2451a1e833326cf8bcbbe304d3e7cd12851e6fce72ef7da",
    "aarch64-unknown-linux-gnu": "14e02a1c0028f3ca0bdf83b62b3336e56ba0556894ef295a95e8573f06557166",
    "aarch64-apple-darwin": "4601e7f4e4c03e59a4c5b5000216ef3add3e808799cfccd95e14e83ea4611081",
    "x86_64-apple-darwin": "d3be84003acb7c23e738ad7f70a158ec779a8d233a82e7fa3e717d112eb5b50f",
}
DEEP_DIR = os.path.expanduser("~/.cache/voicecap/deep-filter")
DUCK_OVER = 3.0   # a blast: sound outside the words more than this many dB over the median word peak (in the original)
DUCK_CUT = 20.0   # how far a blast is turned down, in dB


def _deep_target():
    import platform
    m = platform.machine().lower()
    arch = "aarch64" if m in ("arm64", "aarch64") else "x86_64" if m in ("x86_64", "amd64") else None
    tail = {"linux": {"x86_64": "unknown-linux-musl", "aarch64": "unknown-linux-gnu"}, "darwin": {"x86_64": "apple-darwin", "aarch64": "apple-darwin"}}
    t = tail.get(sys.platform.rstrip("0123456789"), {}).get(arch)
    return f"{arch}-{t}" if t else None


def deep_filter_bin():
    """Path of the deep-filter program, or None: $VC_DEEP_FILTER, the copy `setup` keeps (checksum verified when installed), or one on PATH."""
    env = os.environ.get("VC_DEEP_FILTER")
    if env:
        return env if os.path.exists(env) else None
    p = os.path.join(DEEP_DIR, f"deep-filter-{DEEP_VERSION}")
    return p if os.path.exists(p) else shutil.which("deep-filter")


def setup_deep_filter():
    """Fetch the deep-filter program for this machine once, refusing a file whose SHA-256 is not the pinned one. False = not available."""
    if deep_filter_bin():
        return True
    target = _deep_target()
    if target not in DEEP_SHA256:
        log(f"deep level: no prebuilt deep-filter for this machine ({sys.platform}); Light and Full still work")
        return False
    os.makedirs(DEEP_DIR, exist_ok=True)
    tmp = os.path.join(DEEP_DIR, "dl")
    if subprocess.run(["curl", "-sSfL", "-o", tmp, DEEP_URL.format(v=DEEP_VERSION, target=target)]).returncode:
        log("deep level: download of deep-filter failed (github.com unreachable?); Light and Full still work")
        return False
    if hashlib.sha256(open(tmp, "rb").read()).hexdigest() != DEEP_SHA256[target]:
        os.remove(tmp)
        sys.exit("checksum mismatch on deep-filter; refusing to use it")
    os.chmod(tmp, 0o755)
    os.replace(tmp, os.path.join(DEEP_DIR, f"deep-filter-{DEEP_VERSION}"))
    log("deep-filter installed")
    return True


def _voiced_frac(m, sr, i0, i1, N):
    """Share of the 50 ms frames i0..i1 of M that carry a pitch (75-300 Hz): the autocorrelation of the 150-3500 Hz band has a
    peak over 0.5 at a pitch period."""
    hits = 0
    for i in range(i0, i1):
        f = m[max(0, i * N - N // 2):(i + 1) * N + N // 2]
        F = np.fft.rfft(f * np.hanning(len(f)), 2 * len(f))
        hz = np.fft.rfftfreq(2 * len(f), 1 / sr)
        F[(hz < 150) | (hz > 3500)] = 0
        ac = np.fft.irfft(np.abs(F) ** 2)[:len(f)]
        hits += ac[0] > 0 and (ac[sr // 300:sr // 75].max() / ac[0]) > 0.5
    return hits / max(1, i1 - i0)


def blast_gain(orig, sr, words, over=DUCK_OVER, cut=DUCK_CUT):
    """Per-sample gain that turns down mic blasts (breath or wind hitting the microphone) by CUT dB, and the stretches it found
    as (start, end) seconds. A blast is a run of 50 ms frames of the ORIGINAL sound (mono) that is louder than the median word
    peak by OVER dB, lies outside every timed word (50 ms of margin) and carries no pitch. Sound inside a word is never touched,
    and neither is pitched sound outside one: word times can be late, and a word can be missing from the transcript."""
    N = int(0.05 * sr); n = len(orig) // N
    words = [w for w in (words or []) if w.get("e", 0) > w.get("s", 0)]
    if n < 4 or not words:
        return np.ones(len(orig), np.float32), []
    lv = 10 * np.log10((orig[:n * N].reshape(n, N) ** 2).mean(1) + 1e-13)
    peaks = [lv[int(w["s"] * sr / N):int(w["e"] * sr / N) + 1].max() for w in words if int(w["s"] * sr / N) < n]
    if not peaks:
        return np.ones(len(orig), np.float32), []
    t = (np.arange(n) + 0.5) * N / sr
    inw = np.zeros(n, bool)
    for w in words:
        inw |= (t >= w["s"] - 0.05) & (t <= w["e"] + 0.05)
    hot = (lv > np.median(peaks) + over) & ~inw
    g = np.zeros(n); hits = []
    i = 0
    while i < n:
        if not hot[i]:
            i += 1; continue
        j = i
        while j < n and hot[j]:
            j += 1
        if _voiced_frac(orig, sr, i, j, N) < 0.3:
            a, b = max(0, i - 1), min(n, j + 1)  # one frame of margin each side, never into a word
            while a < i and inw[a]: a += 1
            while b > j and inw[b - 1]: b -= 1
            g[a:b] = -cut; hits.append((round(a * N / sr, 2), round(b * N / sr, 2)))
        i = j
    gs = np.convolve(g, np.ones(3) / 3, "same")  # ramps of about 100 ms, so no step is heard
    gs[inw] = 0  # and a ramp is over before a word's margin begins
    gain = 10 ** (np.interp(np.arange(len(orig)), (np.arange(n) + 0.5) * N, gs) / 20)
    return gain.astype(np.float32), hits


def _wav_read(path):
    import wave
    with wave.open(path) as w:
        ch, sr = w.getnchannels(), w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0
    return x.reshape(-1, ch), sr


def _wav_write(path, x, sr):
    import wave
    with wave.open(path, "wb") as w:
        w.setnchannels(x.shape[1]); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


def deep_clean(src, dest, extra=(), words=None):
    """SRC through DeepFilterNet3, then blast ducking when timed WORDS are given, then back to a speaking level, written to DEST.
    The blasts are found in the original and turned down in the cleaned sound."""
    exe = deep_filter_bin()
    if not exe:
        sys.exit("the deep level needs the deep-filter program: run `python3 tools/notes.py setup` (it is fetched from github.com once)")
    import tempfile
    with tempfile.TemporaryDirectory() as td:
        sh(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", "-ar", "48000", "-c:a", "pcm_s16le", f"{td}/in.wav"])
        r = subprocess.run([exe, "-D", "-o", f"{td}/out", f"{td}/in.wav"], capture_output=True, text=True)
        if r.returncode or not os.path.exists(f"{td}/out/in.wav"):
            sys.exit("deep-filter failed: " + (r.stderr or r.stdout)[-400:])
        y, sr = _wav_read(f"{td}/out/in.wav")
        hits = []
        if words:
            x, _ = _wav_read(f"{td}/in.wav")
            gain, hits = blast_gain(x.mean(1), sr, words)
            n = min(len(gain), len(y))
            y = y[:n] * gain[:n, None]
        want = int(round(probe(f"{td}/in.wav")[0] * sr))
        if 0 < want - len(y) < sr:  # deep-filter drops the last few milliseconds; the copy keeps the recording's length
            y = np.concatenate([y, np.zeros((want - len(y), y.shape[1]), np.float32)])
        _wav_write(f"{td}/duck.wav", y, sr)
        # the blasts were the loudest thing in the recording; with them down, the voice is brought back to the master's level
        sh(["ffmpeg", "-v", "error", "-y", "-i", f"{td}/duck.wav", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", *extra, dest])
    log(f"deep: {len(hits)} blast{'s' * (len(hits) != 1)} turned down" + (": " + ", ".join(f"{a}-{b}" for a, b in hits[:12]) if hits else ""))
    return dest


def noise_level(x, words=None, sr=SR):
    """How much louder the voice is than the background, in dB (higher is cleaner), and the cleaning level that suits it.
    With word timings: speech frames against the gaps between words (at least 0.2 s from any word). Without (before
    transcription): a rough estimate from the spread of loudness, mapped onto about the same scale."""
    hop = sr // 50
    n = len(x) // hop
    db = 10 * np.log10((x[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-10)
    fps = sr / hop
    if words:
        sp = np.zeros(n, bool); near = np.zeros(n, bool)
        for w in words:
            a, b = int(w["s"] * fps), int(w["e"] * fps) + 1
            sp[a:b] = True; near[max(0, a - int(0.2 * fps)):b + int(0.2 * fps)] = True
        if sp.sum() > 50 and (~near).sum() > 50:
            snr = float(np.median(db[sp]) - np.median(db[~near]))
            return round(snr, 1), ("full" if snr < 8 else "light" if snr < 16 else "off")
    spread = float(np.percentile(db, 95) - np.percentile(db, 15))
    return round(spread - 10, 1), ("full" if spread < 17 else "light" if spread < 25 else "off")


# ---------------------------------------------------------------- transcribe
_CODE = []


def provenance(stage, **kw):
    """What produced a stage's output: the stage, the code revision, the time, and whatever the stage adds (engine, model, settings)."""
    if not _CODE:
        r = subprocess.run(["git", "-C", HERE, "rev-parse", "--short", "HEAD"], capture_output=True, text=True)
        _CODE.append(r.stdout.strip() or None)
    return dict(stage=stage, code=_CODE[0], at=int(time.time() * 1000), **kw)


class WhisperEngine:
    """faster-whisper small (int8, CPU). A speech-to-text engine gives words as {w, s, e, p}; the aligner sets the final times.
    Whisper's own word times can slide across long pauses (DRIFTS), so this engine also offers the two extra passes the timing
    check needs: timing_words (silences cut out) and listen (one short window). An engine without drift needs neither."""
    name, model, DRIFTS = "faster-whisper", "small-int8", True
    # a filler-style prompt makes Whisper write um/uh, so their sound gets its own timestamps instead of stretching neighbours
    FILLERS = "Umm, let me think like, hmm... Okay, here's what I'm, like, thinking. Uh, so, um,"

    def __init__(self):
        from faster_whisper import WhisperModel
        self.m = WhisperModel(MODEL_DIR, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 2)

    def words(self, audio, lang=None, prompt=None, quality="accurate"):
        """(words, language, settings). PROMPT carries the person's vocabulary (names, terms) so they are spelled right."""
        dur, t0 = len(audio) / SR, time.time()
        if quality == "fast":  # quick draft: greedy, skips silences, no carried context (can drop words)
            kw = dict(beam_size=1, vad_filter=True, vad_parameters={"min_silence_duration_ms": 500}, condition_on_previous_text=False)
        else:  # accurate (default): beam search over the whole recording, context carried between segments;
            # on a 6-min memo this recovered phrases the fast settings dropped (a silence-skipping option dropped a word, so it is off)
            kw = dict(beam_size=5, vad_filter=False, condition_on_previous_text=True)
        segs, info = self.m.transcribe(audio, language=lang, initial_prompt=self.FILLERS + (" " + prompt if prompt else ""),
                                       hotwords="Um, uh, hmm" + (" " + prompt if prompt else ""), word_timestamps=True, **kw)
        words, last = [], 0
        for s in segs:
            for w in s.words or []:
                words.append({"w": w.word, "s": round(w.start, 3), "e": round(w.end, 3), "p": round(w.probability, 3)})
            if s.end - last > 30 or s.end >= dur - 1:
                last = s.end
                el = time.time() - t0
                log(f"transcribe {100*s.end/dur:5.1f}%  ({el/60:.1f} min elapsed, ~{el*(dur/max(s.end,1)-1)/60:.1f} min left)")
        return words, info.language, dict(kw, quality=quality, vocabulary=len(prompt.split(", ")) if prompt else 0)

    def timing_words(self, audio, lang=None):
        """A quick second transcription with silences cut out (VAD). Each stretch of speech is timed on its own, so its timestamps
        cannot drift through a long pause the way a whole-recording pass can (seen: up to 20 s on a 36-min walk). Used for timing only."""
        segs, _ = self.m.transcribe(audio, language=lang, beam_size=1, condition_on_previous_text=False, word_timestamps=True,
                                    vad_filter=True, vad_parameters={"min_silence_duration_ms": 700, "speech_pad_ms": 300})
        return [{"w": w.word, "s": round(w.start, 3), "e": round(w.end, 3)} for s in segs for w in (s.words or [])]

    def listen(self, audio, lang=None):
        """Words of one short window (too short to drift or to skip a pause), timed from the window's start."""
        segs, _ = self.m.transcribe(audio, language=lang, beam_size=5, word_timestamps=True, condition_on_previous_text=False,
                                    vad_filter=False)
        return [{"w": w.word, "s": w.start, "e": w.end} for s in segs for w in (s.words or [])]


ENGINES = {"whisper": WhisperEngine}  # VC_ENGINE picks one; every engine has name, model, DRIFTS and words()
_ENGINE = {}


def engine(name=None):
    name = name or os.environ.get("VC_ENGINE", "whisper")
    if name not in _ENGINE:
        _ENGINE[name] = ENGINES[name]()
    return _ENGINE[name]


def transcribe(out, lang=None, prompt=None, quality="accurate"):
    audio = load16(out)
    dur = len(audio) / SR
    eng = engine()
    t0 = time.time()
    words, lang, settings = eng.words(audio, lang, prompt, quality)
    log(f"transcribed {len(words)} words, language={lang}, {(time.time()-t0)/60:.1f} min")
    by = provenance("asr", engine=eng.name, model=eng.model, settings=settings)
    # the engine's output as it came, before any timing repair: what a later engine or aligner is compared against
    json.dump({"by": by, "duration": dur, "lang": lang, "words": words}, open(f"{out}/asr.raw.json", "w"))
    rep = {}
    if quality != "fast" and eng.DRIFTS:  # pin the whole-recording pass's timestamps to a pass that skips silence
        prop, moved = reanchor(words, anchor_pass(audio, lang, eng))
        words, rep = arbitrate(words, prop, moved, audio, eng, lang)
    json.dump(dict(rep, asr=by), open(f"{out}/timing_report.json", "w"))
    json.dump({"duration": dur, "lang": lang, "words": words}, open(f"{out}/words.json", "w"))
    shutil.copy(f"{out}/words.json", f"{out}/words.whisper.json")  # anchors for later fixes


def anchor_pass(audio, lang=None, eng=None):
    """The engine's silence-skipping timing pass (see WhisperEngine.timing_words)."""
    t0 = time.time()
    ref = (eng or engine()).timing_words(audio, lang)
    log(f"timing pass: {len(ref)} words, {(time.time()-t0)/60:.1f} min")
    return ref


def reanchor(words, ref, tol=0.8):
    """Move words whose time disagrees with the timing pass REF. A word moves when it and most of its matched neighbours are off
    by more than TOL seconds (so one common word matched to the wrong place moves nothing). Words REF lacks, next to a moved
    stretch, are spread between their moved neighbours. Text is untouched; returns (words, number moved)."""
    import bisect
    sm = difflib.SequenceMatcher(a=[_norm(w["w"]) for w in words], b=[_norm(w["w"]) for w in ref], autojunk=False)
    m = {}
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            for q in range(i2 - i1):
                m[i1 + q] = j1 + q
    keys = sorted(m)
    off = [ref[m[i]]["s"] - words[i]["s"] for i in keys]
    out = [dict(w) for w in words]
    moved = set()
    for k, i in enumerate(keys):
        nb = sorted(abs(x) for x in off[max(0, k - 3):k + 4])
        if abs(off[k]) > tol and nb[len(nb) // 2] > tol:
            r = ref[m[i]]; out[i]["s"], out[i]["e"] = r["s"], r["e"]; moved.add(i)
    for _ in range(3):  # a matched word left just under TOL can end up out of order with moved neighbours: move it too
        for k, i in enumerate(keys):
            if i in moved:
                continue
            p = keys[k - 1] if k > 0 else None; q = keys[k + 1] if k + 1 < len(keys) else None
            if (p in moved and out[p]["s"] > out[i]["s"]) or (q in moved and out[q]["s"] < out[i]["s"]):
                r = ref[m[i]]; out[i]["s"], out[i]["e"] = r["s"], r["e"]; moved.add(i)
    n, i = len(words), 0
    while i < n:  # runs of unmatched words
        if i in m:
            i += 1; continue
        j = i
        while j < n and j not in m:
            j += 1
        k = bisect.bisect_left(keys, i)
        a = keys[k - 1] if k > 0 else None
        b = keys[k] if k < len(keys) else None
        if (a in moved) or (b in moved):
            t0 = out[a]["e"] if a is not None else 0.0
            t1 = out[b]["s"] if b is not None else max(t0, words[-1]["e"])
            if t1 < t0 + 0.05 * (j - i):
                t1 = t0 + 0.05 * (j - i)
            step = (t1 - t0) / (j - i)
            for q in range(i, j):
                out[q]["s"], out[q]["e"] = round(t0 + step * (q - i), 3), round(t0 + step * (q - i + 1), 3)
                moved.add(q)
        i = j
    for q in range(1, n):  # keep order
        if out[q]["s"] < out[q - 1]["s"]:
            out[q]["s"] = out[q - 1]["s"]; out[q]["e"] = max(out[q]["e"], out[q]["s"] + 0.03)
    return out, moved


VOICED_RATE_MAX = 7.0  # words per second: faster than this is not speech, it is a timing error


def _voiced(x):
    fr = x[: len(x) // HOP * HOP].reshape(-1, HOP)
    db = 20 * np.log10(np.sqrt((fr ** 2).mean(1)) + 1e-9)
    return db > np.percentile(db, 15) + 8  # per 10 ms frame


def _acoustic_fit(x, toks, t0, t1, dec):
    """Mean acoustic score per frame when TOKS are forced onto x[t0:t1] (higher = the words fit the sound better), or None."""
    words = []
    for t in toks:
        for dw in _dict_words(t):
            if not dec.lookup_word(dw):
                dec.add_word(dw, _g2p(dw), True)
            words.append(dw)
    if not words or t1 - t0 < 0.3:
        return None
    pcm = (np.clip(x[max(0, int(t0 * SR)):int(t1 * SR)], -1, 1) * 32767).astype(np.int16).tobytes()
    try:
        dec.set_align_text(" ".join(words))
        dec.start_utt(); dec.process_raw(pcm, full_utt=True); dec.end_utt()
        dec.set_alignment()
        dec.start_utt(); dec.process_raw(pcm, full_utt=True); dec.end_utt()
        ws = [a for a in dec.get_alignment() if not a.name.startswith(("<", "[", "+"))]
    except Exception:
        return None
    fr = sum(a.duration for a in ws)
    return sum(a.score for a in ws) / fr if len(ws) == len(words) and fr else None


def arbitrate(words, prop, moved, x, eng, lang=None, tol=0.8):
    """Decide, stretch by stretch, whether the timing pass's proposal (PROP) or the original timing (WORDS) is right.
    Cheapest evidence first: (1) physical rules, (2) a fresh transcription of just that window, (3) the forced aligner's
    acoustic fit at both positions. When nothing is confident the original stays and the stretch is reported for a check."""
    n = len(words); out = [dict(w) for w in words]
    idx = sorted(i for i in moved if abs(prop[i]["s"] - words[i]["s"]) > 0.05)
    runs, cur = [], []
    for i in idx:  # stretches: moved words with at most 2 unmoved words between them
        if cur and i - cur[-1] > 3:
            runs.append(cur); cur = []
        cur.append(i)
    if cur: runs.append(cur)
    runs = [r[c:c + 25] for r in runs for c in range(0, len(r), 25)]  # long stretches are judged in pieces of up to 25 words
    act = _voiced(x); dur = len(x) / SR
    vfrac = lambda a, b: float(act[int(a * 100):max(int(a * 100) + 1, int(b * 100))].mean()) if b > a else 0.0
    rep = {"stretches": 0, "rule": 0, "listen": 0, "aligner": 0, "small": 0, "kept": 0, "check": []}
    dec = None
    for r in runs:
        i, j = r[0], r[-1] + 1
        shift = max(abs(prop[k]["s"] - words[k]["s"]) for k in range(i, j))
        if shift <= tol:  # small refinements need no proof
            for k in range(i, j): out[k] = dict(prop[k])
            rep["small"] += 1; continue
        rep["stretches"] += 1
        m = j - i
        os_, oe, ps, pe = words[i]["s"], words[j - 1]["e"], prop[i]["s"], prop[j - 1]["e"]
        orate, prate = m / max(oe - os_, 0.05), m / max(pe - ps, 0.05)
        verdict, how, times = None, None, None
        # (1) rules: impossible speech rates, words placed in silence, a proposal with stacked (zero-length) words
        stacked = sum(1 for k in range(i, j) if prop[k]["e"] - prop[k]["s"] < 0.03) >= 0.5 * m
        if m >= 4 and prate > VOICED_RATE_MAX and orate <= VOICED_RATE_MAX: verdict = "orig"
        elif m >= 4 and orate > VOICED_RATE_MAX and prate <= VOICED_RATE_MAX: verdict = "prop"
        elif stacked: verdict = "orig"
        else:
            vo, vp = vfrac(os_, oe), vfrac(ps, pe)
            if vp < 0.2 and vo > 0.5: verdict = "orig"
            elif vo < 0.2 and vp > 0.5: verdict = "prop"
        if verdict: how = "rule"
        # (2) listen again: transcribe only this window (short, so it can neither drift nor skip a pause)
        if not verdict:
            w0, w1 = max(0.0, min(os_, ps) - 2), min(dur, max(oe, pe) + 2)
            if w1 - w0 <= 60:
                loc = [{"w": w["w"], "s": w0 + w["s"], "e": w0 + w["e"]} for w in eng.listen(x[int(w0 * SR):int(w1 * SR)], lang)]
                sm = difflib.SequenceMatcher(a=[_norm(words[k]["w"]) for k in range(i, j)], b=[_norm(w["w"]) for w in loc], autojunk=False)
                pairs = [(i + a + q, b + q) for a, b, size in sm.get_matching_blocks() for q in range(size)]
                if len(pairs) >= max(3, 0.3 * m):
                    do = sorted(abs(loc[b]["s"] - words[k]["s"]) for k, b in pairs)[len(pairs) // 2]
                    dp = sorted(abs(loc[b]["s"] - prop[k]["s"]) for k, b in pairs)[len(pairs) // 2]
                    if dp < 1.0 and do > max(2.0, 2 * dp): verdict, how = "prop", "listen"
                    elif do < 1.0 and dp > max(2.0, 2 * do): verdict, how = "orig", "listen"
                    if verdict == "prop":  # use the fresh pass's times; spread words it lacks between their neighbours
                        times = {k: (loc[b]["s"], loc[b]["e"]) for k, b in pairs}
        # (3) tie-breaker: how well do these exact words fit the sound at each position (equal-length windows)?
        if not verdict:
            if dec is None:
                from pocketsphinx import Decoder
                dec = _decoder(Decoder)
            L = max(oe - os_, pe - ps) + 1.5
            toks = [words[k]["w"].strip() for k in range(i, j)]
            fo, fp = _acoustic_fit(x, toks, os_ - 0.75, os_ - 0.75 + L, dec), _acoustic_fit(x, toks, ps - 0.75, ps - 0.75 + L, dec)
            if fo is not None and fp is not None:
                if fp > fo and fo / fp > 1.4: verdict, how = "prop", "aligner"
                elif fo > fp and fp / fo > 1.4: verdict, how = "orig", "aligner"
        if verdict == "prop":
            if times:
                known = sorted(times)
                for k in range(i, j):
                    if k in times: out[k]["s"], out[k]["e"] = round(times[k][0], 3), round(times[k][1], 3)
                lo = out[i - 1]["e"] if i > 0 else 0.0
                k = i
                while k < j:
                    if k in times: k += 1; continue
                    q = k
                    while q < j and q not in times: q += 1
                    a = out[k - 1]["e"] if k > i or i > 0 else lo
                    b = out[q]["s"] if q < n and (q in times or q >= j) else a + 0.3 * (q - k)
                    if b < a + 0.05 * (q - k): b = a + 0.05 * (q - k)
                    st = (b - a) / (q - k)
                    for z in range(k, q): out[z]["s"], out[z]["e"] = round(a + st * (z - k), 3), round(a + st * (z - k + 1), 3)
                    k = q
            else:
                for k in range(i, j): out[k] = dict(prop[k])
            rep[how] += 1
        else:
            if verdict == "orig": rep[how] += 1
            else:
                rep["kept"] += 1; rep["check"].append([round(os_, 1), round(oe, 1)])
    for q in range(1, n):  # keep order
        if out[q]["s"] < out[q - 1]["s"]:
            out[q]["s"] = out[q - 1]["s"]; out[q]["e"] = max(out[q]["e"], out[q]["s"] + 0.03)
    log(f"timing check: {rep['stretches']} disputed stretches — settled by rules {rep['rule']}, by a fresh listen {rep['listen']}, "
        f"by the aligner {rep['aligner']}; {rep['kept']} left as they were for a check" + (f" at {rep['check']}" if rep["check"] else ""))
    return out, rep


def retime(out):
    """Re-time an existing transcript in OUT (words.json + a16.wav, e.g. after notes.py restore) without changing its words:
    timing pass -> reanchor -> forced alignment. Word count and order stay the same, so studio edits keep their word indices."""
    J = json.load(open(f"{out}/words.json"))
    keep = [{k: w[k] for k in ("th", "fn", "wh") if k in w} for w in J["words"]]
    themes = None
    if os.path.exists(f"{out}/data.json"):
        themes = json.load(open(f"{out}/data.json")).get("themes")
    toks = [w["w"].strip() for w in J["words"]]
    base = [{"w": w["w"], "s": w["s"], "e": w["e"], "p": w.get("p", 1)} for w in J["words"]]
    eng = engine("whisper")  # the check needs an engine with a timing pass, whichever one wrote the words
    x = load16(out)
    prop, moved = reanchor(base, anchor_pass(x, J.get("lang"), eng))
    anchored, rep = arbitrate(base, prop, moved, x, eng, J.get("lang"))
    json.dump(rep, open(f"{out}/timing_report.json", "w"))
    json.dump(dict(J, words=anchored), open(f"{out}/words.whisper.json", "w"))
    clean = open(f"{out}/clean.txt").read() if os.path.exists(f"{out}/clean.txt") else None
    fix(out, " ".join(toks), clean)
    D = json.load(open(f"{out}/data.json"))
    if len(D["words"]) == len(keep):  # theme tags and display forms carry over by index
        for w, k in zip(D["words"], keep):
            for f in ("th", "wh"):
                if f in k: w[f] = k[f]
            if "th" in k: w["fn"] = False
        if themes: D["themes"] = themes
        json.dump(D, open(f"{out}/data.json", "w"), separators=(",", ":"))
    return rep


# ---------------------------------------------------------------- prosody
def frames_features(x):
    """10 ms frames: f0 (Hz, nan if unvoiced), rms dB, spectral centroid (Hz). YIN, numpy only."""
    W, tmin, tmax = 1024, SR // 500, SR // 60
    L = W - tmax
    n = 1 << int(math.ceil(math.log2(W + L)))
    x = np.concatenate([x, np.zeros(W)])
    N = (len(x) - W) // HOP
    f0 = np.full(N, np.nan, np.float32); db = np.zeros(N, np.float32); cen = np.zeros(N, np.float32)
    win = np.hanning(W).astype(np.float32)
    freqs = np.fft.rfftfreq(W, 1 / SR)
    taus = np.arange(tmax + 1)
    for a in range(0, N, 3000):
        b = min(N, a + 3000)
        idx = (np.arange(a, b) * HOP)[:, None] + np.arange(W)[None, :]
        fr = x[idx]
        F = np.fft.rfft(fr, n)
        acf = np.fft.irfft(np.conj(np.fft.rfft(fr[:, :L], n)) * F, n)[:, : tmax + 1]
        c = np.concatenate([np.zeros((len(fr), 1), np.float32), np.cumsum(fr ** 2, 1)], 1)
        e0 = c[:, L][:, None]
        et = c[:, taus + L] - c[:, taus]
        d = np.maximum(e0 + et - 2 * acf, 0)
        d[:, 0] = 0
        cm = np.cumsum(d[:, 1:], 1)
        cmnd = np.ones_like(d)
        cmnd[:, 1:] = d[:, 1:] * taus[1:] / np.maximum(cm, 1e-12)
        seg = cmnd[:, tmin:tmax]
        below = seg < 0.15
        first = np.where(below.any(1), below.argmax(1), seg.argmin(1))
        # walk to local minimum
        for _ in range(6):
            nxt = np.minimum(first + 1, seg.shape[1] - 1)
            better = seg[np.arange(len(seg)), nxt] < seg[np.arange(len(seg)), first]
            first = np.where(better, nxt, first)
        ap = seg[np.arange(len(seg)), first]
        t = first + tmin
        tl, tr = np.clip(t - 1, 1, tmax), np.clip(t + 1, 1, tmax)
        yl, yc, yr = cmnd[np.arange(len(t)), tl], cmnd[np.arange(len(t)), t], cmnd[np.arange(len(t)), tr]
        den = yl - 2 * yc + yr
        shift = np.where(np.abs(den) > 1e-9, 0.5 * (yl - yr) / np.where(den == 0, 1, den), 0)
        tt = t + np.clip(shift, -1, 1)
        rms = np.sqrt(e0[:, 0] / L + 1e-12)
        db[a:b] = 20 * np.log10(rms + 1e-9)
        f = SR / tt
        f0[a:b] = np.where(ap < 0.3, f, np.nan)
        S = np.abs(np.fft.rfft(fr * win, W))
        cen[a:b] = (S * freqs).sum(1) / (S.sum(1) + 1e-9)
    floor = np.percentile(db, 15)
    f0[db < floor + 8] = np.nan
    # remove octave blips: median filter on voiced runs
    st = 12 * np.log2(f0 / np.nanmedian(f0))
    from numpy.lib.stride_tricks import sliding_window_view
    pad = np.concatenate([[np.nan] * 2, st, [np.nan] * 2])
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        med = np.nanmedian(sliding_window_view(pad, 5), axis=1)
    med[np.isnan(st)] = np.nan
    return med, db, cen, floor


def speech_mask(x, sr=SR):
    """Per 10 ms frame: True where there is speech. Energy in the voice band (300-4000 Hz) against a running noise floor (the
    quietest moments within 3 s), so steady background (car, wind, room) reads as quiet even when it is loud. When faster-whisper
    is installed, its voice detector (Silero) also rules out bursts that are not voice."""
    n = max(0, (len(x) - 400) // HOP + 1)
    if n < 10:
        return np.zeros(n, bool)
    win = np.hanning(400).astype(np.float32)
    fq = np.fft.rfftfreq(512, 1 / sr); band = (fq >= 300) & (fq <= 4000)
    db = np.empty(n, np.float32)
    for a in range(0, n, 4096):  # blocks keep memory flat on long recordings
        b = min(n, a + 4096)
        idx = np.arange(a, b)[:, None] * HOP + np.arange(400)[None, :]
        P = np.abs(np.fft.rfft(x[idx] * win, 512, axis=1)) ** 2
        db[a:b] = 10 * np.log10(P[:, band].sum(1) + 1e-10)
    cell = 25  # 0.25 s cells: their 10th percentile, then the lowest within 3 s either side
    m = int(math.ceil(n / cell))
    pad = np.pad(db, (0, m * cell - n), mode="edge").reshape(m, cell)
    lo = np.percentile(pad, 10, axis=1)
    k = 12
    lp = np.pad(lo, (k, k), mode="edge")
    floor = np.min(np.lib.stride_tricks.sliding_window_view(lp, 2 * k + 1), axis=1)
    floor = np.repeat(floor, cell)[:n]
    sp = (db > floor + 6) & (db > np.percentile(db, 50) - 25)
    try:  # optional: the transcriber's own voice detector
        from faster_whisper.vad import get_speech_timestamps, VadOptions
        v = np.zeros(n, bool)
        for seg in get_speech_timestamps(x.astype(np.float32), VadOptions(min_silence_duration_ms=150, speech_pad_ms=100)):
            v[seg["start"] // HOP:seg["end"] // HOP + 1] = True
        if v.any():
            sp &= v
    except Exception:
        pass

    def runs(mask):
        d = np.diff(np.concatenate([[0], mask.astype(np.int8), [0]]))
        return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))
    for a, b in runs(~sp):  # a closure inside a word (stops, short dips) is not a pause
        if b - a < 6 and a > 0 and b < n:
            sp[a:b] = True
    for a, b in runs(sp):  # clicks are not speech
        if b - a < 4:
            sp[a:b] = False
    return sp


def refine_edges(W, x, sp=None):
    """Word edges checked against where the voice actually is (speech_mask). Two faults are common in the aligners' output:
    the first word after a pause starts in the pause (its sound comes later), and a word sits wholly in a pause while its sound,
    claimed by no word, comes just after it. So, in order:
      move:  a word with under a quarter of speech, next to a stretch of unclaimed speech (>= 80 ms, <= 1.5 s, in a gap of
             >= 0.12 s), moves onto it; the gap after it is tried first, then the gap before. Onto the gap after: if that sound
             began inside the word's own span, the word starts where it began. Onto the gap before: only sound that follows
             >= 100 ms of quiet after the word before (sound running straight on is that word's tail);
      start: a word that begins with >= 120 ms of quiet and has speech later starts 40 ms before that speech; so does a word
             whose span opens on the word before, still sounding (up to 0.6 s), and then crosses a pause of >= 0.26 s;
      end:   a word that ends with >= 200 ms of quiet ends 60 ms after its last speech.
    Order is kept and a word stays at least 60 ms long. Returns (words, counts)."""
    if sp is None:
        sp = speech_mask(x)
    n, N = len(sp), len(W)
    fr = lambda t: min(n, max(0, int(round(t * 100))))
    rep = {"moved": 0, "start": 0, "end": 0}

    def frac(s, e):
        a, b = fr(s), fr(e)
        return float(sp[a:b].mean()) if b > a else 0.0

    def cluster(a, b, last):  # the speech in frames a..b, as runs merged across dips under 150 ms; the one nearest an edge
        if b <= a:
            return None
        seg = sp[a:b]
        d = np.diff(np.concatenate([[0], seg.astype(np.int8), [0]]))
        rs = [[a + s, a + e] for s, e in zip(np.where(d == 1)[0], np.where(d == -1)[0])]
        if not rs:
            return None
        cl = [rs[0]]
        for r in rs[1:]:
            if r[0] - cl[-1][1] < 15:
                cl[-1][1] = r[1]
            else:
                cl.append(r)
        c = cl[-1] if last else cl[0]
        return c if 8 <= c[1] - c[0] <= 150 else None

    W = [dict(w) for w in W]
    for k, w in enumerate(W):
        s, e = w["s"], w["e"]
        pe = W[k - 1]["e"] if k > 0 else 0.0
        ns = W[k + 1]["s"] if k + 1 < N else n / 100
        if e - s >= 0.05 and frac(s, e) < 0.25:
            c = cluster(fr(e), fr(ns), True) if ns - e >= 0.12 else None
            if c:
                s2, e2 = max(e, c[0] / 100 - 0.03), min(ns - 0.005, c[1] / 100 + 0.04)
                j = fr(e)
                if c[0] <= j + 1:  # the sound began inside the word's own span and runs past its end: start where it starts
                    while j > fr(s) and sp[j - 1]:
                        j -= 1
                    s2 = min(s2, max(s, j / 100 - 0.04))
            else:
                c = cluster(fr(pe), fr(s), False) if s - pe >= 0.12 else None
                if c and c[0] - fr(pe) < 10:  # sound that runs straight on from the word before is that word's, not this one's
                    c = None
                s2, e2 = (max(pe + 0.005, c[0] / 100 - 0.03), min(s, c[1] / 100 + 0.04)) if c else (s, e)
            if c and e2 - s2 >= 0.06:
                w["s"], w["e"] = round(s2, 3), round(e2, 3); rep["moved"] += 1
                continue
        a, b = fr(s), fr(e)
        if b - a >= 18:
            on = np.where(sp[a:b])[0]
            first = on[0] if len(on) else 0
            if len(on) and first < 12 and s <= pe + 0.05 and sp[max(0, a - 3):a].any():
                # The span opens on the word before, still sounding, then crosses a pause: this word's sound is after the pause
                gap = np.where(np.diff(on) >= 26)[0]
                if len(gap) and on[gap[0]] - on[0] <= 60 and len(on) - (gap[0] + 1) >= 5:
                    first = on[gap[0] + 1]
            if len(on) >= 5 and first >= 12:
                s2 = (a + first) / 100 - 0.04
                if e - s2 >= 0.06:
                    w["s"] = round(s2, 3); rep["start"] += 1
            if len(on) >= 5 and (b - a) - 1 - on[-1] >= 20:
                e2 = (a + on[-1] + 1) / 100 + 0.06
                if e2 - w["s"] >= 0.06:
                    w["e"] = round(e2, 3); rep["end"] += 1
    for k in range(1, N):  # keep order
        if W[k]["s"] < W[k - 1]["s"]:
            W[k]["s"] = W[k - 1]["s"]; W[k]["e"] = max(W[k]["e"], W[k]["s"] + 0.03)
    return W, rep


def rz(v):
    v = np.asarray(v, float)
    ok = ~np.isnan(v)
    if ok.sum() < 3:
        return np.zeros_like(v)
    m = np.median(v[ok]); s = 1.4826 * np.median(np.abs(v[ok] - m)) + 1e-6
    return np.where(ok, np.clip((v - m) / s, -3, 3), 0)


def analyze(out):
    J = json.load(open(f"{out}/words.json"))
    x = load16(out)
    t0 = time.time()
    st, db, cen, floor = frames_features(x)
    nF = len(st)
    W = J["words"]
    for w in W:
        if is_filler(w["w"]):
            w["fl"] = True
    if any(w.get("fl") for w in W) and not any("wh" in w for w in W):
        for k, v in _clean_forms([w["w"].strip() for w in W], None).items():
            W[k]["wh"] = " " + v
    W, er = refine_edges(W, x)  # words that start in a pause, or sit in one while their sound comes after it
    json.dump(er, open(f"{out}/edges.json", "w"))
    if any(er.values()):
        log(f"word edges: {er['moved']} words moved onto their sound, {er['start']} starts and {er['end']} ends trimmed to the voice")
    pitch, slope, loud, bright, stretch, contour = [], [], [], [], [], []
    act = db > floor + 8
    for k, w in enumerate(W):  # trim trailing silence that Whisper folds into word ends
        a, b = int(w["s"] * 100), min(nF, int(w["e"] * 100))
        on = np.where(act[a:b])[0]
        if len(on):
            e2 = (a + on[-1]) / 100 + 0.06
            if w["e"] - e2 > 0.15:
                w["e"] = round(max(e2, w["s"] + 0.08), 3)
    for k, w in enumerate(W):
        a, b = int(w["s"] * 100), max(int(w["s"] * 100) + 1, int(w["e"] * 100))
        a, b = min(a, nF - 1), min(b, nF)
        s = st[a:b]; ok = ~np.isnan(s)
        if ok.sum() >= 3:
            s = np.clip(s, np.median(s[ok]) - 5, np.median(s[ok]) + 5)
            pitch.append(float(np.median(s[ok])))
            tt = np.arange(len(s))[ok] / 100.0
            slope.append(float(np.clip(np.polyfit(tt, s[ok], 1)[0], -30, 30)) if ok.sum() >= 5 and tt[-1] > 0.05 else 0.0)
            bins = np.array_split(np.arange(len(s)), 6)
            c = [float(np.nanmedian(s[bb])) if np.any(ok[bb]) else np.nan for bb in bins]
            c = np.array(c); good = ~np.isnan(c)
            c = np.interp(np.arange(6), np.where(good)[0], c[good]) if good.any() else np.zeros(6)
            contour.append([round(float(v), 2) for v in c])
        else:
            pitch.append(np.nan); slope.append(0.0); contour.append([])
        p = 10 ** (db[a:b] / 10)
        loud.append(10 * math.log10(p.mean() + 1e-12))
        voiced = db[a:b] > floor + 8
        bright.append(float(np.median(cen[a:b][voiced])) if voiced.any() else np.nan)
        letters = re.sub(r"[^a-zA-Z\u00C0-\u024F]", "", w["w"]).lower()
        syl = max(1, len(re.findall(r"[aeiouy]+", letters)) or max(1, len(w["w"].strip()) // 3))
        stretch.append(math.log(max(0.04, w["e"] - w["s"]) / syl))
    pitch = np.array(pitch)
    zl, zb, zs, zp = rz(loud), rz(bright), rz(stretch), rz(pitch)
    emph = rz(zl + 0.5 * np.nan_to_num(zp) + 0.5 * zs)
    prev = 0.0
    for k, w in enumerate(W):
        w.update({"pitch": None if np.isnan(pitch[k]) else round(float(pitch[k]), 2), "slope": round(slope[k], 2),
                  "contour": contour[k], "loud": round(float(zl[k]), 2), "bright": round(float(zb[k]), 2),
                  "stretch": round(float(zs[k]), 2), "pz": round(float(zp[k]), 2), "emph": round(float(emph[k]), 2),
                  "gap": round(max(0.0, w["s"] - prev), 3)})
        prev = w["e"]
    env = letters_and_envelopes(W, st, db, floor)
    for w in W:
        w.pop("contour", None)
    data = {"version": 2, "duration": J["duration"], "lang": J.get("lang"), "words": W, "env": env}
    json.dump(data, open(f"{out}/data.json", "w"), separators=(",", ":"))
    if os.path.exists(f"{out}/concepts.json"):
        apply_concepts(out, json.load(open(f"{out}/concepts.json")))
    log(f"analyzed prosody for {len(W)} words in {time.time()-t0:.0f}s")


# ---------------------------------------------------------------- fix transcript
FILLER_RE = re.compile(r"^(u+m+|u+h+|e+r+m*|h+m+|m+h*m+|a+h+)$")
_norm = lambda s: re.sub(r"[^\w']", "", s.lower().replace("’", "'"))


def is_filler(tok):
    return bool(FILLER_RE.match(_norm(tok)))


# crude letter-to-sound rules for words missing from the CMU dictionary (good enough to align, not to pronounce)
_G2P = [("tch", "CH"), ("sch", "S K"), ("th", "TH"), ("sh", "SH"), ("ch", "CH"), ("ph", "F"), ("ng", "NG"), ("ck", "K"), ("qu", "K W"),
        ("wh", "W"), ("gh", ""), ("kn", "N"), ("wr", "R"), ("ee", "IY"), ("ea", "IY"), ("oo", "UW"), ("ou", "AW"), ("ow", "OW"),
        ("ai", "EY"), ("ay", "EY"), ("oi", "OY"), ("oy", "OY"), ("au", "AO"), ("aw", "AO"), ("ie", "IY"), ("ei", "EY"), ("oa", "OW"),
        ("tion", "SH AH N"), ("sion", "ZH AH N"), ("ture", "CH ER"), ("er", "ER"), ("ir", "ER"), ("ur", "ER"), ("ar", "AA R"), ("or", "AO R")]
_G1 = {"a": "AE", "e": "EH", "i": "IH", "o": "AA", "u": "AH", "b": "B", "d": "D", "f": "F", "h": "HH", "j": "JH", "k": "K", "l": "L",
       "m": "M", "n": "N", "p": "P", "r": "R", "s": "S", "t": "T", "v": "V", "w": "W", "x": "K S", "z": "Z", "'": ""}
_DIG = "zero one two three four five six seven eight nine".split()


_G2P_NET = []


def _g2p_net():
    if not _G2P_NET:
        try:
            from g2p_en import G2p
            _G2P_NET.append(G2p())
        except Exception:  # not installed, or its data could not be fetched
            _G2P_NET.append(None)
    return _G2P_NET[0]


G2P_USED = {}  # word -> "g2p_en" or "rules": pronunciations made for words the aligner's dictionary lacks (goes in the timing report)


def _g2p(w):
    """Pronunciation (CMU phones) for a word the aligner's dictionary lacks: g2p_en's trained model (Park & Kim, 2019) when it
    is installed, else the letter rules below."""
    letters = re.sub(r"[^a-z]", "", w)
    if _g2p_net() and letters:
        try:
            ph = [re.sub(r"\d", "", p) for p in _g2p_net().predict(letters)]
            if ph and all(re.fullmatch(r"[A-Z]+", p) for p in ph):
                G2P_USED[w] = "g2p_en"
                return " ".join(ph)
        except Exception:
            pass
    G2P_USED[w] = "rules"
    return _g2p_rules(w)


def _g2p_rules(w):
    w = re.sub(r"(.)\1+", r"\1", w)
    if len(w) > 3 and w.endswith("e") and w[-2] not in "aeiou":
        w = w[:-1]
    out, i = [], 0
    rules = sorted(_G2P, key=lambda r: -len(r[0]))
    while i < len(w):
        for g, p in rules:
            if w.startswith(g, i):
                out.append(p); i += len(g); break
        else:
            c = w[i]
            if c == "c":
                out.append("S" if i + 1 < len(w) and w[i + 1] in "eiy" else "K")
            elif c == "g":
                out.append("JH" if i + 1 < len(w) and w[i + 1] in "eiy" and i > 0 else "G")
            elif c == "y":
                out.append("Y" if i == 0 else "IY")
            else:
                out.append(_G1.get(c, ""))
            i += 1
    ph = " ".join(p for p in out if p).split()
    return " ".join(ph) or "AH"


def _dict_words(tok):
    t = tok.lower().replace("’", "'")
    out = []
    for part in re.split(r"[-–—/]+", t):
        part = re.sub(r"[^a-z0-9']", "", part).strip("'")
        if not part:
            continue
        for run in re.findall(r"\d+|[a-z']+", part):  # "gpt4" is said as "gpt" "four"
            if run.isdigit():
                out += [_DIG[int(c)] for c in run]
            elif run.strip("'"):
                out.append(run.strip("'"))
    return out


def _silences(x, min_len=0.25):
    fr = x[: len(x) // HOP * HOP].reshape(-1, HOP)
    db = 20 * np.log10(np.sqrt((fr ** 2).mean(1)) + 1e-9)
    quiet = db < np.percentile(db, 15) + 8
    out, s = [], None
    for i, q in enumerate(np.append(quiet, False)):
        if q and s is None:
            s = i
        elif not q and s is not None:
            if i - s >= min_len * 100:
                out.append((s / 100, i / 100))
            s = None
    return out


_DEC = []


def _decoder(Decoder):
    """One pocketsphinx decoder per process: each new one keeps its acoustic model in memory, and a long recording's
    re-alignment pass makes hundreds of calls (that ran out of memory on 16–30 minute notes)."""
    if not _DEC:
        _DEC.append(Decoder(samprate=SR, bestpath=False, loglevel="FATAL", beam=1e-100, wbeam=1e-80, pbeam=1e-100))
    return _DEC[0]


def force_align(x, tokens, anc_s, anc_e, anchored, chunk_min=10.0, chunk_max=30.0, quiet=False):
    """Align tokens (fillers included) to 16 kHz float audio with PocketSphinx, in chunks cut at silences between anchored words.
    A chunk that fails is split at an inner silence and retried. Returns per-token (start, end) or None."""
    from pocketsphinx import Decoder
    dur = len(x) / SR
    sil = _silences(x, 0.12)

    def cut_at(k, min_gap, min_ov):  # silence between tokens k-1 and k, or None
        if not (anchored[k - 1] and anchored[k]) or is_filler(tokens[k - 1]) or is_filler(tokens[k]):
            return None
        g0, g1 = anc_e[k - 1], anc_s[k]
        if g1 - g0 < min_gap:
            return None
        best = None
        for a, b in sil:
            ov = min(b, g1) - max(a, g0)
            if ov >= min_ov and (best is None or ov > best[1]):
                best = ((max(a, g0) + min(b, g1)) / 2, ov)
        return best[0] if best else None

    strict = [(k, t) for k in range(1, len(tokens)) for t in [cut_at(k, 0.2, 0.15)] if t is not None]
    cuts, last = [(0, 0.0)], 0.0
    for k, t in strict:
        if t - last >= chunk_min and k > cuts[-1][0]:
            cuts.append((k, t)); last = t
    cuts.append((len(tokens), dur))
    dec = _decoder(Decoder)
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    res = [None] * len(tokens)
    stats = {"ok": 0, "fail": 0}

    def try_align(i0, i1, t0, t1):
        words, owner = [], []
        for k in range(i0, i1):
            for dw in _dict_words(tokens[k]):
                if not dec.lookup_word(dw):
                    try:
                        dec.add_word(dw, _g2p(dw), True)
                    except RuntimeError:  # no pronunciation for it (digits, symbols): leave this stretch on Whisper's timing
                        return False
                words.append(dw); owner.append(k)
        if not words:
            return True
        buf = pcm[int(t0 * SR):int(t1 * SR)].tobytes()
        try:
            dec.set_align_text(" ".join(words))
            dec.start_utt(); dec.process_raw(buf, full_utt=True); dec.end_utt()
            dec.set_alignment()
            dec.start_utt(); dec.process_raw(buf, full_utt=True); dec.end_utt()
            segs = [(a.name, a.start, a.duration) for a in dec.get_alignment() if not a.name.startswith(("<", "[", "+"))]
        except Exception:
            return False
        if len(segs) != len(words):
            return False
        for (name, st, du), k in zip(segs, owner):
            s, e = t0 + st / 100, t0 + (st + du) / 100
            res[k] = (s, e) if res[k] is None else (res[k][0], e)
        return True

    def span(i0, i1, t0, t1, depth=0):
        if t1 - t0 <= chunk_max or depth >= 4:
            if try_align(i0, i1, t0, t1):
                stats["ok"] += 1; return
            if depth >= 4:
                stats["fail"] += 1; return
        mid = (t0 + t1) / 2
        inner = [(k, t) for k in range(i0 + 1, i1) for t in [cut_at(k, 0.05, 0.06)] if t is not None and t0 + 1 < t < t1 - 1]
        if not inner:
            if t1 - t0 > chunk_max and try_align(i0, i1, t0, t1):
                stats["ok"] += 1
            else:
                stats["fail"] += 1
            return
        k, t = min(inner, key=lambda kt: abs(kt[1] - mid))
        span(i0, k, t0, t, depth + 1); span(k, i1, t, t1, depth + 1)

    for (i0, t0), (i1, t1) in zip(cuts[:-1], cuts[1:]):
        span(i0, i1, t0, t1)
    if not quiet:
        log(f"forced alignment: {stats['ok']} chunks aligned, {stats['fail']} left on Whisper timing")
    return res


def _clean_forms(tokens, clean_text):
    """Display text for each token when fillers are hidden. From a cleaned transcript if given, else punctuation rules."""
    vis = [k for k, t in enumerate(tokens) if not is_filler(t)]
    wh = {}
    if clean_text:
        cl = clean_text.split()
        sm = difflib.SequenceMatcher(a=[_norm(tokens[k]) for k in vis], b=[_norm(c) for c in cl], autojunk=False)
        for op, i1, i2, j1, j2 in sm.get_opcodes():
            if op == "equal" or (op == "replace" and i2 - i1 == j2 - j1):
                for q in range(i2 - i1):
                    wh[vis[i1 + q]] = cl[j1 + q]
    trail = lambda t: re.search(r"[.?!…,;:]+$", t).group(0) if re.search(r"[.?!…,;:]+$", t) else ""
    strength = lambda p: 3 if re.search(r"[.?!]", p) and "..." not in p else (2 if ("..." in p or "…" in p) else (1 if p else 0))
    k = 0
    while k < len(tokens):
        if not is_filler(tokens[k]):
            k += 1; continue
        j = k
        while j < len(tokens) and is_filler(tokens[j]):
            j += 1
        A = k - 1 if k > 0 else None
        B = j if j < len(tokens) else None
        if A is not None and A in wh and B is not None and B in wh:
            k = j; continue  # cleaned transcript already decided
        run_p = max((trail(tokens[q]) for q in range(k, j)), key=strength, default="")
        a_txt = wh.get(A, tokens[A]) if A is not None else ""
        a_p = trail(a_txt)
        cap = A is None or strength(a_p) == 3
        if A is not None and strength(a_p) < 3 and strength(run_p) == 3:
            wh[A] = a_txt[: len(a_txt) - len(a_p)] + run_p[:1]; cap = True
        elif A is not None and a_p == "," and strength(run_p) <= 1:
            wh[A] = a_txt[:-1]
        if cap and B is not None:
            b = wh.get(B, tokens[B])
            wh[B] = b[:1].upper() + b[1:]
        k = j
    return {k: v for k, v in wh.items() if v != tokens[k]}


def _off_anchor(start, a_s, a_e):
    """How far (s) a placement's start lies outside the stretch the engine gave the word. The engine starts the first word after
    a pause where the last word ended, so its stretch spans the pause and the word is really said at its end: a placement
    anywhere inside the stretch agrees with it (measuring from the stretch's start threw away 10 correct placements in a
    4-minute note and left one word 2.3 s early)."""
    return max(a_s - start, start - a_e, 0.0)


def _misplaced(v, a_s, a_e, tok):
    """Is the aligner's placement V (start, end) of a word too far from the stretch the engine gave it? Outside the stretch by
    more than ALIGN_TOL, or deep inside a pause-spanning stretch but longer than the word can take (a 4-letter word over 2.9 s:
    the aligner swallowed something else in the pause)."""
    if _off_anchor(v[0], a_s, a_e) > ALIGN_TOL:
        return True
    return v[0] - a_s > ALIGN_TOL and v[1] - v[0] > 0.35 + 0.12 * len(_norm(tok))


def fix(out, text, clean=None):
    """Replace the transcript with TEXT (verbatim, fillers kept). Word and filler timings come from forced alignment against the audio,
    anchored by Whisper's words; fillers are flagged so captions can hide them. CLEAN (optional) supplies display text with fillers removed."""
    J = json.load(open(f"{out}/words.json"))
    anc_src = f"{out}/words.whisper.json"
    if not os.path.exists(anc_src):
        shutil.copy(f"{out}/words.json", anc_src)
    old = json.load(open(anc_src))["words"]
    toks = text.split()
    sm = difflib.SequenceMatcher(a=[_norm(w["w"]) for w in old], b=[_norm(t) for t in toks], autojunk=False)
    n = len(toks)
    anc_s, anc_e, anchored, prob = [None] * n, [None] * n, [False] * n, [1.0] * n
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            for q in range(i2 - i1):
                w = old[i1 + q]; anc_s[j1 + q], anc_e[j1 + q], anchored[j1 + q], prob[j1 + q] = w["s"], w["e"], True, w.get("p", 1)
    known = [k for k in range(n) if anchored[k]]
    for k in range(n):  # interpolate unanchored tokens between anchored neighbours
        if anchored[k]:
            continue
        a = max([q for q in known if q < k], default=None); b = min([q for q in known if q > k], default=None)
        t0 = anc_e[a] if a is not None else 0.0
        t1 = anc_s[b] if b is not None else J["duration"]
        lo = a if a is not None else -1; hi = b if b is not None else n
        f0, f1 = (k - lo) / (hi - lo), (k + 1 - lo) / (hi - lo)
        anc_s[k], anc_e[k] = t0 + (t1 - t0) * f0, t0 + (t1 - t0) * f1
    try:
        al = force_align(load16(out), toks, anc_s, anc_e, anchored)
    except ImportError:
        log("pocketsphinx missing (run setup); keeping Whisper timings"); al = [None] * n
    # the aligner fits every token of a chunk into its audio; a word Whisper wrote twice can squeeze a whole stretch seconds early.
    # Anchors are now checked against a silence-skipping pass (see reanchor), so a placement far from its anchor is the aligner's error.
    far = 0
    for k in range(n):
        if al[k] and anchored[k] and _misplaced(al[k], anc_s[k], anc_e[k], toks[k]):
            al[k] = None; far += 1
    if far:  # align those stretches again on their own, in the window their checked timing gives
        x16, k, again = load16(out), 0, 0
        while k < n:
            if al[k] or not anchored[k]:
                k += 1; continue
            j = k
            while j < n and not al[j] and anchored[j]:
                j += 1
            pe = next((al[q][1] for q in range(k - 1, -1, -1) if al[q]), 0.0)
            ns = next((al[q][0] for q in range(j, n) if al[q]), J["duration"])
            t0, t1 = max(pe, anc_s[k] - 0.5), min(ns, anc_e[j - 1] + 0.5)
            if t1 - t0 > 0.15 * (j - k):
                try:
                    sub = force_align(x16[int(t0 * SR):int(t1 * SR)], toks[k:j], [v - t0 for v in anc_s[k:j]], [v - t0 for v in anc_e[k:j]],
                                      anchored[k:j], quiet=True)
                except Exception:
                    sub = [None] * (j - k)
                for q, v in enumerate(sub):
                    if v and not _misplaced((v[0] + t0, v[1] + t0), anc_s[k + q], anc_e[k + q], toks[k + q]):
                        al[k + q] = (v[0] + t0, v[1] + t0); again += 1
            k = j
        log(f"{far} words the aligner put over {ALIGN_TOL:g} s from their checked timing; {again} re-aligned on their own, the rest keep that timing")
    # rescue: a voiced stretch no aligned word covers, where Whisper heard a word that the aligner squeezed elsewhere
    x = load16(out)
    fr = x[: len(x) // HOP * HOP].reshape(-1, HOP)
    db = 20 * np.log10(np.sqrt((fr ** 2).mean(1)) + 1e-9)
    act = db > np.percentile(db, 15) + 8
    cov = np.zeros(len(act), bool)
    for v in al:
        if v:
            cov[int(v[0] * 100):int(v[1] * 100)] = True
    runs, s0 = [], None
    for i, v in enumerate(np.append(act & ~cov, False)):
        if v and s0 is None:
            s0 = i
        elif not v and s0 is not None:
            if i - s0 >= 25:
                runs.append((s0 / 100, i / 100))
            s0 = None
    rescued = 0
    for r0, r1 in runs:
        for k in range(n):
            if not (anchored[k] and al[k]) or is_filler(toks[k]):
                continue
            # a word placed late in a stretch that spans a pause (see _off_anchor) keeps the aligner's placement: the stretch
            # says nothing about where in it the word is, and the other sound in the pause is a breath or a filler left out
            if al[k][0] - anc_s[k] > ALIGN_TOL:
                continue
            if r1 - r0 > 2 * (0.35 + 0.12 * len(_norm(toks[k]))):  # twice what the word can take: that sound is not this word
                continue
            if min(anc_e[k], r1) - max(anc_s[k], r0) >= 0.5 * (r1 - r0) and not (al[k][0] < r1 and al[k][1] > r0):
                pe = next((al[q][1] for q in range(k - 1, -1, -1) if al[q]), 0.0)
                ns = next((al[q][0] for q in range(k + 1, n) if al[q]), 1e9)
                if pe <= r0 + 0.02 and r1 <= ns + 0.02:
                    al[k] = (r0, r1); rescued += 1
                break
    if rescued:
        log(f"moved {rescued} words onto voiced stretches Whisper heard them in")
    wh = _clean_forms(toks, clean)
    res, n_al = [], 0
    for k, t in enumerate(toks):
        s, e = al[k] if al[k] else (anc_s[k], anc_e[k])
        n_al += bool(al[k])
        w = {"w": " " + t, "s": round(s, 3), "e": round(max(e, s + 0.03), 3), "p": prob[k] if anchored[k] else 1}
        if is_filler(t):
            w["fl"] = True
        if k in wh:
            w["wh"] = " " + wh[k]
        res.append(w)
    for k in range(1, n):  # keep order monotonic
        if res[k]["s"] < res[k - 1]["s"]:
            res[k]["s"] = res[k - 1]["s"]; res[k]["e"] = max(res[k]["e"], res[k]["s"] + 0.03)
    k = 1
    while k < n:  # words left on one instant by the step above would land as a burst: spread them over the room around them
        if res[k]["s"] != res[k - 1]["s"]:
            k += 1; continue
        a, b = k - 1, k
        while b < n and res[b]["s"] == res[a]["s"]:
            b += 1
        hi = res[b]["s"] if b < n else res[a]["s"] + 0.3 * (b - a)
        lo = res[a]["s"]
        if hi - lo < 0.12 * (b - a):
            lo = max((res[a - 1]["s"] + 0.05) if a > 0 else 0.0, hi - 0.12 * (b - a))
        step = (hi - lo) / (b - a)
        if step > 0.02:
            for q in range(a, b):
                res[q]["s"] = round(lo + step * (q - a), 3); res[q]["e"] = round(max(res[q]["s"] + 0.03, min(res[q]["e"], lo + step * (q - a + 1))), 3)
        k = b
    J["words"] = res
    json.dump(J, open(f"{out}/words.json", "w"))
    log(f"transcript updated: {n} words ({sum(1 for w in res if w.get('fl'))} fillers), {n_al} placed by forced alignment")
    # what the aligner could not place stays on the engine's timing: report those stretches, and the pronunciations made up
    left, k = [], 0
    while k < n:
        if al[k]:
            k += 1; continue
        j = k
        while j < n and not al[j]:
            j += 1
        left.append([res[k]["s"], res[j - 1]["e"], j - k]); k = j
    said = {dw for t in toks for dw in _dict_words(t)}
    rp = f"{out}/timing_report.json"
    rep = json.load(open(rp)) if os.path.exists(rp) else {}
    rep["align"] = {"by": provenance("align", aligner="pocketsphinx", g2p="g2p_en" if _g2p_net() else "rules"),
                    "words": n, "aligned": n_al, "far": far, "rescued": rescued, "left": left,
                    "g2p": {w: s for w, s in sorted(G2P_USED.items()) if w in said}}
    json.dump(rep, open(rp, "w"))
    analyze(out)


# ---------------------------------------------------------------- render

# ---------------------------------------------------------------- outputs
def text(out):
    print(" ".join(w["w"].strip() for w in json.load(open(f"{out}/words.json"))["words"]))


def _r3(x):
    """Rounded to the millisecond the way engine.js rounds (Math.round), so both sides cut at the same place."""
    return math.floor(x * 1000 + 0.5) / 1000


def squeeze_cuts(words, P):
    """Long pauses smoothed (P.squeeze), as engine.js squeezeCuts: a pause longer than about a second keeps 1 s + 3.5% of its
    length (3 s -> 1.1 s, 6 s -> 1.2 s, 20 s -> 1.7 s); its middle is left out, 45% of what stays before the cut and 55% after.
    Pauses that one of the studio's cuts touches stay, and so do ones that would lose under 0.25 s."""
    times = (P or {}).get("times") or {}
    manual = [(float(c[0]), float(c[1])) for c in ((P or {}).get("cuts") or []) if isinstance(c, (list, tuple)) and len(c) >= 2]
    ts = []
    for i, d in enumerate(words or []):
        t = times.get(str(i)) or times.get(i)
        a, b = (float(t[0]), float(t[1])) if t else (float(d["s"]), float(d["e"]))
        if b > a:
            ts.append((a, b))
    ts.sort()
    out, end = [], -1.0
    for a, b in ts:
        if end >= 0 and a > end:
            g = a - end
            keep = min(g, 1 + 0.035 * g)
            if g - keep >= 0.25 and not any(c1 > end and c0 < a for c0, c1 in manual):
                out.append([_r3(end + keep * 0.45), _r3(a - keep * 0.55)])
        end = max(end, b)
    return out


def norm_cuts(P, total=None, words=None):
    """The studio's cuts ([[from, to], ...] seconds of the recording, left out of the video), with the smoothed pauses when
    P.squeeze is on and the words are given: sorted, merged, inside the recording."""
    xs = []
    extra = squeeze_cuts(words, P) if words is not None and (P or {}).get("squeeze") else []
    for c in list((P or {}).get("cuts") or []) + extra:
        try:
            a, b = max(0.0, float(c[0])), float(c[1])
        except (TypeError, ValueError, IndexError):
            continue
        b = min(b, total) if total else b
        if b - a >= 0.01:
            xs.append([a, b])
    out = []
    for a, b in sorted(xs):
        if out and a <= out[-1][1] + 0.001:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def out_time(t, cuts):
    """Recording time -> video time (as engine.js outTime)."""
    o = t
    for a, b in cuts:
        if t >= b:
            o -= b - a
        else:
            if t > a:
                o -= t - a
            break
    return o


def kept_segments(total, cuts):
    segs, at = [], 0.0
    for a, b in cuts:
        if a > at:
            segs.append((at, a))
        at = max(at, b)
    if total > at:
        segs.append((at, total))
    return segs


def cut_audio(src, cuts, total, dest):
    """The sound with the cuts left out: the kept stretches joined, each edge faded over 6 ms so a join never clicks."""
    segs = kept_segments(total, cuts)
    parts = []
    for k, (a, b) in enumerate(segs):
        d = b - a; f = min(0.006, d / 3)
        parts.append(f"[0:a]atrim=start={a:.4f}:end={b:.4f},asetpts=PTS-STARTPTS,afade=t=in:d={f:.4f},afade=t=out:st={max(0.0, d - f):.4f}:d={f:.4f}[s{k}]")
    graph = ";".join(parts) + ";" + "".join(f"[s{k}]" for k in range(len(segs))) + f"concat=n={len(segs)}:v=0:a=1[out]"
    sh(["ffmpeg", "-v", "error", "-y", "-i", src, "-filter_complex", graph, "-map", "[out]", "-c:a", "flac", dest])
    return dest



# ---------------------------------------------------------------- sound around the voice (the render's side of sound.js)
# The voice's presets: the same table as engine.js VOICE_FX (tested through Node). Keys: hp, lp (Hz), low, high [Hz, dB] shelves,
# peak [Hz, dB, octaves], drive (0..1), comp [threshold dB, ratio], rev [seconds, wet], gain (dB).
VOICE_FX = {
    "clean": {},
    "warm": {"hp": 70, "low": [200, 3], "high": [6000, -2.5], "comp": [-22, 3]},
    "close": {"hp": 80, "low": [150, 2.5], "peak": [4000, 3, 0.8], "comp": [-26, 5]},
    "radio": {"hp": 320, "lp": 3400, "peak": [1500, 5, 1], "drive": 0.35, "comp": [-24, 4]},
    "room": {"hp": 60, "rev": [0.7, 0.2]},
    "hall": {"hp": 60, "rev": [2.8, 0.32]},
    "field": {"hp": 120, "lp": 5500, "high": [4000, -4], "rev": [1.6, 0.38], "gain": -3},
}
VOICE_DIAL_KEYS = ["voiceHp", "voiceBody", "voicePres", "voiceAir", "voiceLp", "voiceGrit", "voiceLevel", "voiceSpace", "voiceSize", "voiceGain"]


def _jsround(x, k):
    """Math.round(x * k) / k, as JavaScript rounds (half up), not Python's half to even."""
    return math.floor(x * k + 0.5) / k


def voice_spec(P):
    """engine.js voiceSpec: the preset (P.voiceFx) with every dial that was moved over it; {} = the voice as recorded."""
    P = P or {}; F0 = VOICE_FX.get(P.get("voiceFx") or "clean") or {}
    F = {k: (list(v) if isinstance(v, list) else v) for k, v in F0.items()}
    def v(k):
        x = P.get(k)
        return None if x is None or x == "" else float(x)
    x = v("voiceHp")
    if x is not None:
        if x <= 20: F.pop("hp", None)
        else: F["hp"] = x
    x = v("voiceLp")
    if x is not None:
        if x >= 20000: F.pop("lp", None)
        else: F["lp"] = x
    for key, part, f0, extra in (("voiceBody", "low", 180, False), ("voicePres", "peak", 3500, True), ("voiceAir", "high", 6000, False)):
        x = v(key)
        if x is not None:
            if not x: F.pop(part, None)
            else: F[part] = [F0[part][0] if F0.get(part) else f0, x] + ([F0[part][2] if F0.get(part) else 1] if extra else [])
    x = v("voiceGrit")
    if x is not None:
        if not x: F.pop("drive", None)
        else: F["drive"] = x
    x = v("voiceLevel")
    if x is not None:
        if not x: F.pop("comp", None)
        else: F["comp"] = [_jsround(-10 - 20 * x, 10), _jsround(1 + 5 * x, 100)]
    wet, size = v("voiceSpace"), v("voiceSize")
    if wet is not None or size is not None:
        w = wet if wet is not None else (F0["rev"][1] if F0.get("rev") else 0)
        sz = size if size is not None else (F0["rev"][0] if F0.get("rev") else 1.2)
        if not w: F.pop("rev", None)
        else: F["rev"] = [sz, w]
    x = v("voiceGain")
    if x is not None:
        if not x: F.pop("gain", None)
        else: F["gain"] = x
    return F


# The evening's beds (engine.js BEDS): klankbeeld's field recordings on freesound.org, Attribution 4.0; files in sounds/klankbeeld/
BEDS = [(240108, 0.0, 0.9), (238734, 0.28, 1.0), (639744, 0.74, 1.1), (690282, 1.0, 1.2)]   # 189324 taken out: a fly buzzing close
SOUND_DIR = os.path.join(os.path.dirname(ENGINE), "sounds", "klankbeeld")


def _mulberry(seed):
    a = seed & 0xFFFFFFFF
    def nxt():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = a
        t = ((t ^ (t >> 15)) * (1 | t)) & 0xFFFFFFFF
        t = (t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF) ^ t) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return nxt


def reverb_ir(sec, dest, sr=48000):
    """The reverb's impulse as sound.js makes it: seeded noise (7 left, 8 right), a one-pole smoothing that opens toward the tail,
    falling 60 dB over its length; written as a 32-bit float WAV for ffmpeg's afir."""
    import wave
    n = max(1, int(round(sr * sec))); ch = []
    for c in range(2):
        r = _mulberry(7 + c); lp = 0.0; d = np.empty(n, np.float32)
        x = np.array([r() * 2 - 1 for _ in range(n)], np.float64); k = np.arange(n) / n; coef = 0.9 - 0.6 * k
        for i in range(n):
            lp += (x[i] - lp) * coef[i]; d[i] = lp
        ch.append(d * np.exp(-6.9 * k).astype(np.float32))
    st = np.stack(ch, 1); st /= max(1e-9, np.sqrt((st ** 2).sum(0)).max())   # unit energy, as a normalized ConvolverNode
    pcm = (np.clip(st, -1, 1) * 32767).astype("<i2")
    with wave.open(dest, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())
    return dest


def voice_graph(P, ir=None):
    """An ffmpeg filter graph from [0:a] (the voice) to [vx]: the preset's processing mixed with the dry voice by voiceAmt.
    Returns (graph, needs_ir_seconds or None); None when the voice stays as recorded."""
    F = voice_spec(P)
    if not F:
        return None, None
    amt = min(1.0, max(0.0, float((P or {}).get("voiceAmt", 1) if (P or {}).get("voiceAmt") is not None else 1)))
    f = []
    if F.get("hp"): f.append(f"highpass=f={F['hp']}")
    if F.get("lp"): f.append(f"lowpass=f={F['lp']}")
    if F.get("low"): f.append(f"bass=f={F['low'][0]}:g={F['low'][1]}")
    if F.get("high"): f.append(f"treble=f={F['high'][0]}:g={F['high'][1]}")
    if F.get("peak"): f.append(f"equalizer=f={F['peak'][0]}:t=o:w={F['peak'][2]}:g={F['peak'][1]}")
    if F.get("drive"):   # tanh(k x) / tanh(k), as sound.js's wave shaper
        k = 1 + F["drive"] * 6; f.append(f"volume={k:.3f},asoftclip=type=tanh,volume={1 / math.tanh(k):.4f}")
    if F.get("comp"): f.append(f"acompressor=threshold={F['comp'][0]}dB:ratio={F['comp'][1]}:attack=10:release=150:knee=2")
    chain = ",".join(f) or "anull"
    g = 10 ** ((F.get("gain") or 0) / 20) * amt
    parts = [f"[0:a]aformat=channel_layouts=stereo,asplit=2[vd][vw]", f"[vw]{chain}[vp]"]
    if F.get("rev"):
        sec, wet = F["rev"]
        parts += [f"[vp]asplit=2[vp1][vp2]", f"[vp2][2:a]afir=dry=0:wet=10:gtype=none[vr]",
                  f"[vp1]volume={1 - wet * 0.5:.4f}[vpd]", f"[vr]volume={wet:.4f}[vrw]", "[vpd][vrw]amix=inputs=2:normalize=0[vq]"]
        last = "vq"
    else:
        last = "vp"
    parts += [f"[vd]volume={1 - amt:.4f}[vdd]", f"[{last}]volume={g:.4f}[vqq]", "[vdd][vqq]amix=inputs=2:normalize=0[vx]"]
    return ";".join(parts), (F["rev"][0] if F.get("rev") else None)


def hour_points(data, P):
    """sunset.js hourPoints: gold at the first word, night at the end, through P.sunKeys."""
    W = data.get("words") or []; a = float(W[0]["s"]) if W else 0.0; b = max(a + 1, float(data.get("duration") or (W[-1]["e"] if W else 1)))
    K = sorted([(float(k[0]), min(1.0, max(0.0, float(k[1])))) for k in ((P or {}).get("sunKeys") or []) if isinstance(k, (list, tuple)) and len(k) >= 2])
    pts = ([] if any(k[0] <= a + 0.5 for k in K) else [(a, 0.0)]) + K + ([] if any(k[0] >= b - 0.5 for k in K) else [(b, 1.0)])
    return pts


def hour_at(pts, t):
    if t <= pts[0][0]:
        return pts[0][1]
    for (t0, u0), (t1, u1) in zip(pts, pts[1:]):
        if t <= t1:
            return u1 if t1 <= t0 else u0 + (u1 - u0) * (t - t0) / (t1 - t0)
    return pts[-1][1]


def bed_weights(u):
    u = min(1.0, max(0.0, u)); out = []
    for i, (_, bu, _) in enumerate(BEDS):
        a = BEDS[i - 1][1] if i else -1.0; c = BEDS[i + 1][1] if i < len(BEDS) - 1 else 2.0
        out.append(0.0 if (u <= a or u >= c) else (u - a) / (bu - a) if u <= bu else (c - u) / (c - bu))
    return out


def src_time(T, cuts):
    """Video time -> recording time (engine.js srcTime)."""
    t = T
    for a, b in cuts:
        if t >= a:
            t += b - a
        else:
            break
    return t


def ambience(out, P, data, cuts, total, dest, sr=24000):
    """The evening's sound for a render: each bed (the first 4 minutes of its file, looped with a 2 s crossfade) weighted by the
    hour at each moment of the video and lowered a little while the voice is loud, as sound.js plays it. None when no bed file
    is there (sounds/klankbeeld/<id>.mp3; tools/fetch_sounds.py) or the level is 0."""
    import wave
    lv = float((P or {}).get("sunAmb") if (P or {}).get("sunAmb") is not None else 0.45)
    if not (P or {}).get("sun") or lv <= 0:
        return None
    files = [os.path.join(SOUND_DIR, f"{i}.mp3") for i, _, _ in BEDS]
    if not any(os.path.exists(f) for f in files):
        log("evening's sound: no bed files in sounds/klankbeeld (tools/fetch_sounds.py); the video has the voice only")
        return None
    beds = []
    for (bid, _, gain), f in zip(BEDS, files):
        if not os.path.exists(f):
            beds.append(None); continue
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-t", "240", "-ac", "2", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).reshape(-1, 2).copy(); xf = int(2 * sr)
        if len(x) > 3 * xf:   # a seamless loop: the tail fades into the head
            r = np.linspace(0, 1, xf, dtype=np.float32)[:, None]; x[:xf] = x[:xf] * r + x[-xf:] * (1 - r); x = x[:-xf]
        off = int((bid % 97) / 97 * max(0, len(x) - 30 * sr)) if len(x) > 30 * sr else 0
        beds.append((x, gain, off))
    env = (data.get("env") or {}); hz = env.get("hz") or 50
    try:
        loud = np.frombuffer(base64.b64decode(env.get("loud") or ""), np.uint8).astype(np.float32) / 255
    except Exception:
        loud = np.zeros(0, np.float32)
    pts = hour_points(data, P); n = int(total * sr); blk = sr // 20; duck = 1.0
    dk = min(1.0, max(0.0, float((P or {}).get("sunAmbDuck") if (P or {}).get("sunAmbDuck") is not None else 0.4)))
    with wave.open(dest, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
        g0 = None
        for s0 in range(0, n, blk):
            m = min(blk, n - s0); T = (s0 + m) / sr; t = src_time(T, cuts)
            l = float(loud[min(len(loud) - 1, int(t * hz))]) if len(loud) else 0.0
            duck += ((1 - dk * min(1.0, l * 1.6)) - duck) * 0.25
            W = bed_weights(hour_at(pts, t)); g1 = np.array([W[i] * lv * (b[1] if b else 0) * duck * 1.6 for i, b in enumerate(beds)], np.float32)
            if g0 is None: g0 = g1
            ramp = np.linspace(0, 1, m, endpoint=False, dtype=np.float32)[:, None]; acc = np.zeros((m, 2), np.float32)
            for i, b in enumerate(beds):
                if not b or (g0[i] < 1e-4 and g1[i] < 1e-4): continue
                x, _, off = b; idx = (np.arange(s0, s0 + m) + off) % len(x)
                acc += x[idx] * (g0[i] + (g1[i] - g0[i]) * ramp)
            g0 = g1
            w.writeframes((np.clip(acc, -1, 1) * 32767).astype("<i2").tobytes())
    return dest


# ---------------------------------------------------------------- the voice in space (engine.js spatialAt / spatialParams)
def spatial_at(P, u, t):
    P = P or {}; num = lambda k, d: d if P.get(k) is None or P.get(k) == "" else float(P.get(k))
    rise = min(1.0, max(0.0, num("spRise", 0.6))); dr = min(1.0, max(0.0, num("spDrift", 0))); u = min(1.0, max(0.0, u))
    return {"az": min(90.0, max(-90.0, num("spAz", 0) + dr * 35 * math.sin(2 * math.pi * t / 45))),
            "el": min(90.0, max(-30.0, num("spEl", 0) + rise * u * 55)), "dist": max(0.3, num("spDist", 1.2) * (1 + rise * u * 5))}


def spatial_params(pos, room):
    th = abs(pos["az"]) * math.pi / 180; itd = (0.0875 / 343) * (th + math.sin(th)); sh = -12 * math.sin(th); right = pos["az"] >= 0
    e = min(90.0, max(-30.0, pos["el"])); up = min(1.0, max(0.0, e / 60)); room = 0.5 if room is None or room == "" else min(1.0, max(0.0, float(room)))
    q = {"dL": itd if right else 0, "dR": 0 if right else itd, "shL": sh if right else 0, "shR": 0 if right else sh,
            "notchF": 6000 + 5000 * min(1.0, max(0.0, (e + 30) / 120)), "notchG": -9 * (1 - 0.6 * up), "lift": 6 * up,
            "gain": min(1.0, 1.2 / pos["dist"]), "air": max(2500.0, min(20000.0, 20000 * math.sqrt(1.2 / pos["dist"]))),
            "wet": room * 0.8 * min(1.0, max(0.0, (pos["dist"] - 1) / (pos["dist"] + 3)))}
    q["gL"] = q["gain"] * 10 ** (0.3 * q["shL"] / 20); q["gR"] = q["gain"] * 10 ** (0.3 * q["shR"] / 20)
    return q


def _bq(kind, f, sr, g=0.0, q=0.7071):
    """Biquad coefficients as the Web Audio specification defines them (the RBJ cookbook): highshelf (S = 1), peaking (Q), lowpass
    (Q in dB)."""
    w = 2 * math.pi * min(f, sr * 0.49) / sr; c = math.cos(w); sn = math.sin(w)
    if kind == "highshelf":
        A = 10 ** (g / 40); al = sn / 2 * math.sqrt(2); r = 2 * math.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)]
        a = [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r]
    elif kind == "peaking":
        A = 10 ** (g / 40); al = sn / (2 * q); b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    else:
        al = sn / (2 * 10 ** (q / 20)); b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]
    return np.array(b) / a[0], np.array(a) / a[0]


def spatialize(src, dest, P, data, cuts, sr=48000):
    """The voice (src, any audio, the video's time) placed in space as sound.js places it, written to dest as a stereo WAV: per ear a
    delay that glides, the head's shade, the outer-ear notch, the lift above, the air and the level, updated every 50 ms from the hour
    (P.sunKeys through hour_points) and the time; and a room (the 1.6 s seeded impulse) whose share grows with distance."""
    import wave
    from scipy.signal import lfilter, oaconvolve
    pts = hour_points(data, P) if (P or {}).get("sun") else None
    ir_path = reverb_ir(1.6, dest + ".ir.wav", sr)
    with wave.open(ir_path) as w:
        ir = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2).astype(np.float32) / 32767
    ir /= max(1e-9, float(np.sqrt((ir ** 2).sum(0)).max()))
    proc = subprocess.Popen(["ffmpeg", "-v", "error", "-i", src, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], stdout=subprocess.PIPE)
    blk = sr // 20; chunk = blk * 200; hist = np.zeros(1024, np.float32); tail = np.zeros((len(ir) - 1, 2), np.float32)
    zi = {k: np.zeros(2) for k in ("Ls", "Ln", "Ll", "La", "Rs", "Rn", "Rl", "Ra")}; pos0 = 0
    def at(n):
        t = n / sr; u = hour_at(pts, src_time(t, cuts)) if pts else 0.0
        return spatial_params(spatial_at(P, u, src_time(t, cuts)), (P or {}).get("spRoom"))
    q0 = at(0)
    with wave.open(dest, "wb") as wo:
        wo.setnchannels(2); wo.setsampwidth(2); wo.setframerate(sr)
        while True:
            raw = proc.stdout.read(chunk * 4)
            if not raw: break
            x = np.frombuffer(raw, np.float32); m = len(x); xx = np.concatenate([hist, x]); out = np.zeros((m, 2), np.float32); wet = np.zeros(m, np.float32)
            for s0 in range(0, m, blk):
                n = min(blk, m - s0); q1 = at(pos0 + s0 + n); r = np.linspace(0, 1, n, endpoint=False, dtype=np.float32)
                idx = np.arange(s0, s0 + n, dtype=np.float32) + len(hist)
                for ch, E in ((0, "L"), (1, "R")):
                    d = (q0["d" + E] + (q1["d" + E] - q0["d" + E]) * r) * sr
                    at_ = idx - d; i0 = np.floor(at_).astype(np.int64); f = at_ - i0
                    y = (xx[i0] * (1 - f) + xx[np.minimum(i0 + 1, len(xx) - 1)] * f).astype(np.float64)
                    for kind, key, f, g, qq in (("highshelf", "s", 1500, q1["sh" + E], 0), ("peaking", "n", q1["notchF"], q1["notchG"], 4),
                                                ("peaking", "l", 8000, q1["lift"], 1.4), ("lowpass", "a", q1["air"], 0, -3.01)):
                        b, a = _bq(kind, f, sr, g, qq); y, zi[E + key] = lfilter(b, a, y, zi=zi[E + key])
                    out[s0:s0 + n, ch] = y * (q0["g" + E] + (q1["g" + E] - q0["g" + E]) * r)
                wet[s0:s0 + n] = x[s0:s0 + n] * (q0["wet"] + (q1["wet"] - q0["wet"]) * r); q0 = q1
            rv = oaconvolve(wet[:, None], ir, axes=0).astype(np.float32)   # m + len(ir) - 1 long: overlap-add the room's tail
            rv[:len(tail)] += tail; out += rv[:m]; tail = rv[m:]
            wo.writeframes((np.clip(out, -1, 1) * 32767).astype("<i2").tobytes())
            hist = xx[-1024:]; pos0 += m
    proc.wait()
    return dest


def snd_norm(S):
    """The added sound (P.snd), as engine.js sndNorm: None, or {src, name, parts, len, at, in, end, loop, vol, pts}."""
    if not isinstance(S, dict) or not S.get("src"):
        return None

    def n(v, d):
        try:
            v = float(v)
        except (TypeError, ValueError):
            return d
        return v if math.isfinite(v) else d
    c01 = lambda v: max(0.0, min(1.0, v))
    at = max(0.0, n(S.get("at"), 0.0)); pts = []
    for p in (S.get("pts") if isinstance(S.get("pts"), list) else []):
        if isinstance(p, (list, tuple)) and len(p) >= 2 and n(p[0], None) is not None and n(p[1], None) is not None:
            pts.append([max(0.0, n(p[0], 0.0)), c01(n(p[1], 0.0))])
    pts.sort(key=lambda p: p[0])
    end = n(S.get("end"), None)
    return {"src": str(S["src"]), "name": str(S.get("name") or ""), "parts": n(S.get("parts"), 0), "len": max(0.0, n(S.get("len"), 0.0)), "at": at,
            "in": max(0.0, n(S.get("in"), 0.0)), "end": None if end is None else max(at, end), "loop": 1 if n(S.get("loop"), 0) else 0,
            "vol": c01(n(S.get("vol"), 0.5)), "pts": pts}


def snd_video(S, cuts):
    """The same in video time (engine.js sndVideo): where it starts and stops, and the volume line's points."""
    return {"a": out_time(S["at"], cuts), "b": math.inf if S["end"] is None else out_time(S["end"], cuts), "pts": [[out_time(p[0], cuts), p[1]] for p in S["pts"]]}


def snd_at(S, t, cuts):
    """At recording time t: {on, pos, level, gain}, as engine.js sndAt."""
    V = snd_video(S, cuts); v = out_time(t, cuts); span = S["len"] - S["in"]
    on = span > 0.01 and V["a"] <= v < V["b"]; pos = S["in"] + (v - V["a"])
    if on and pos >= S["len"]:
        if S["loop"]:
            pos = S["in"] + math.fmod(pos - S["in"], span)
        else:
            on = False
    level, K = S["vol"], V["pts"]
    if K:
        if v <= K[0][0]:
            level = K[0][1]
        elif v >= K[-1][0]:
            level = K[-1][1]
        else:
            for i in range(1, len(K)):
                if v <= K[i][0]:
                    w = K[i][0] - K[i - 1][0]
                    level = K[i - 1][1] + (K[i][1] - K[i - 1][1]) * (v - K[i - 1][0]) / w if w > 1e-9 else K[i][1]
                    break
    return {"on": on, "pos": pos if on else 0, "level": level, "gain": level * level if on else 0}


def snd_file(out, S):
    """The added sound's file in WORK/ID/media (notes.py media lists it for download), or None."""
    fid = S["src"][6:] if S["src"].startswith("drive:") else S["src"]
    for f in sorted(os.listdir(f"{out}/media")) if os.path.isdir(f"{out}/media") else []:
        if f.split(".")[0] == fid and not re.search(r"\.p\d+of\d+$", f):
            return f"{out}/media/{f}"
    return None


def snd_track(out, P, cuts, total, dest, sr=48000):
    """The added sound for a render, as the studio plays it (track.js): the file from `in`, started at `at` and
    advancing with video time through the cuts, looped or stopped at its end, at the gain of its volume line at every sample;
    5 ms fades where it starts and stops. `total` is the video's length. None when the look has no added sound."""
    import wave
    S = snd_norm((P or {}).get("snd"))
    if not S:
        return None
    src = snd_file(out, S)
    if not src:
        sys.exit(f"the added sound “{S['name'] or S['src']}” is not in {out}/media: nothing rendered. `notes.py media` lists what to download")
    # a one-channel file goes to both ears at full level, as a browser plays it (ffmpeg's own mono-to-stereo lowers it by 3 dB)
    ch = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels", "-of", "csv=p=0", src], capture_output=True, text=True).stdout.strip()
    nc = 1 if ch == "1" else 2
    # an hour of music is over a gigabyte once decoded: it goes to a file read in place, and the track is made 20 s at a time
    rawf = dest + ".src.f32"
    sh(["ffmpeg", "-v", "error", "-y", "-i", src, "-f", "f32le", "-ac", str(nc), "-ar", str(sr), rawf])
    nsrc = os.path.getsize(rawf) // (4 * nc)
    x = np.memmap(rawf, dtype=np.float32, mode="r", shape=(nsrc, nc)) if nsrc else np.zeros((1, nc), dtype=np.float32)
    S = dict(S, len=min(S["len"], nsrc / sr) if S["len"] > 0 else nsrc / sr)   # the studio saved the length its browser read
    V = snd_video(S, cuts); n = int(round(total * sr)); span = S["len"] - S["in"]; K = V["pts"]; fade = 0.005
    s0 = V["a"]; e0 = min(V["b"], total) if S["loop"] else min(V["b"], V["a"] + max(span, 0.0), total)   # the one stretch of the video it sounds in
    with wave.open(dest, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
        for b0 in range(0, n, 20 * sr):
            v = np.arange(b0, min(n, b0 + 20 * sr), dtype=np.float64) / sr
            pos = S["in"] + (v - s0); on = (v >= s0) & (v < e0) & (span > 0.01)
            if S["loop"]:
                pos = S["in"] + np.mod(pos - S["in"], max(span, 1e-9))
            level = np.interp(v, [k[0] for k in K], [k[1] for k in K]) if K else np.full(len(v), S["vol"])
            env = np.clip(np.minimum((v - s0) / fade, (e0 - v) / fade), 0, 1)
            idx = np.clip(np.round(pos * sr).astype(np.int64), 0, max(0, nsrc - 1))
            y = np.asarray(x[idx], dtype=np.float64) * ((level * level) * on * env)[:, None]
            if nc == 1:
                y = np.repeat(y, 2, axis=1)
            w.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())
    del x
    os.remove(rawf)
    return dest


def sound_mix(out, P, data, cuts, total, sound):
    """The video's sound: the voice through its preset with the evening under it (sound_mix0), and the added sound (P.snd)
    under both, at its own place and volume line."""
    base = sound_mix0(out, P, data, cuts, total, sound)
    S = snd_norm((P or {}).get("snd"))
    if not S:
        return base
    f = snd_file(out, S)
    key = hashlib.md5((json.dumps(S, sort_keys=True) + json.dumps(cuts) + base + str(os.path.getmtime(base)) + str(total) + (f + str(os.path.getmtime(f)) if f else "")).encode()).hexdigest()[:8]
    dest = f"{out}/sound_with_{key}.flac"
    if os.path.exists(dest):
        return dest
    tr = snd_track(out, P, cuts, total, f"{out}/snd_{key}.wav")
    sh(["ffmpeg", "-v", "error", "-y", "-i", base, "-i", tr, "-filter_complex",
        "[0:a]aresample=48000,aformat=channel_layouts=stereo[v];[v][1:a]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.97[o]", "-map", "[o]", "-t", f"{total:.4f}", "-ar", "48000", "-c:a", "flac", dest])
    return dest


def sound_mix0(out, P, data, cuts, total, sound):
    """The video's sound: the voice (already without its cuts) through its preset, with the evening's sound under it."""
    graph, irs = voice_graph(P); amb_key = (P or {}).get("sun") and float((P or {}).get("sunAmb") if (P or {}).get("sunAmb") is not None else 0.45) > 0
    sp = bool(float((P or {}).get("spOn") or 0))
    if not graph and not amb_key and not sp:
        return sound
    key = hashlib.md5((json.dumps({k: (P or {}).get(k) for k in ("voiceFx", "voiceAmt", "sun", "sunAmb", "sunAmbDuck", "sunAmbTone", "sunKeys", "spOn", "spAz", "spEl", "spDist", "spRise", "spDrift", "spRoom", *VOICE_DIAL_KEYS)}, sort_keys=True) + json.dumps(cuts)
                       + sound + str(os.path.getmtime(sound)) + "".join(str(os.path.getmtime(os.path.join(SOUND_DIR, f"{b[0]}.mp3"))) for b in BEDS if os.path.exists(os.path.join(SOUND_DIR, f"{b[0]}.mp3")))).encode()).hexdigest()[:8]
    dest = f"{out}/sound_mix_{key}.flac"
    if os.path.exists(dest):
        return dest
    amb = ambience(out, P, data, cuts, total, f"{out}/ambience_{key}.wav") if amb_key else None
    if not graph and not amb and not sp:
        return sound
    if sp:   # the voice through its preset first, then placed in space; the mix below takes it as it is
        vfx = f"{out}/voice_fx_{key}.wav"
        if graph:
            ins0 = ["-i", sound, "-i", sound] + (["-i", reverb_ir(irs, f"{out}/ir_{irs:.2f}.wav")] if irs else [])
            sh(["ffmpeg", "-v", "error", "-y", *ins0, "-filter_complex", graph, "-map", "[vx]", "-ac", "1", "-ar", "48000", vfx])
        else:
            vfx = sound
        sound = spatialize(vfx, f"{out}/voice_space_{key}.wav", P, data, cuts); graph, irs = None, None
    ins = ["-i", sound]; ir = None
    if graph and irs:
        ir = reverb_ir(irs, f"{out}/ir_{irs:.2f}.wav")
    if not graph:
        graph = "[0:a]aformat=channel_layouts=stereo[vx]"
    ins += ["-i", amb if amb else sound]
    if ir:
        ins += ["-i", ir]
    tone = min(1.0, max(0.0, float((P or {}).get("sunAmbTone") if (P or {}).get("sunAmbTone") is not None else 1)))
    lpf = 1500 * (20000 / 1500) ** tone   # the evening's tone, as sound.js's lowpass on the beds
    fc = graph + (f";[1:a]aresample=48000,aformat=channel_layouts=stereo{f',lowpass=f={lpf:.0f}:p=2' if tone < 0.999 else ''}[am];[vx][am]amix=inputs=2:normalize=0,alimiter=limit=0.97[o]" if amb else ";[vx]alimiter=limit=0.97[o]")
    sh(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", fc, "-map", "[o]", "-ar", "48000", "-c:a", "flac", dest])
    return dest

def _add_keys(adds):
    out = []
    for k in (adds or {}):
        try:
            i = int(k)
        except (TypeError, ValueError):
            continue
        if i >= 0:
            out.append((i, k))
    return sorted(out)


def add_order(n0, adds):
    """Every word's identity in order once the studio's added words are in (engine.js VC.order): "b<n>" for Claude's n-th word,
    "a<id>" for an added one; an added word's key is its place, and past the end they follow in order."""
    keys, out, b, q = _add_keys(adds), [], 0, 0
    for k in range(n0 + len(keys)):
        if (q < len(keys) and keys[q][0] == k) or b >= n0:
            a = adds[keys[q][1]] or {}
            out.append("a" + str(a.get("id") if a.get("id") is not None else keys[q][1])); q += 1
        else:
            out.append(f"b{b}"); b += 1
    return out


ID_MAPS, ID_RANGES = ("edits", "thEdits", "marks", "times", "breaks", "punctAdd"), ("spans", "styles")


def word_ids(cap):
    """Each of Claude's words' permanent identity (engine.js VC.wordIds): its `id`, or "<rev>.<index>" until ids are written."""
    r = cap.get("rev") or 1
    return [str(w["id"]) if w.get("id") is not None else f"{r}.{k}" for k, w in enumerate((cap.get("data") or {}).get("words") or [])]


def _params_places(P, W, words):
    have = set(W)
    seq = [{"x": x, "s": float(words[k].get("s") or 0)} for k, x in enumerate(W)]
    for a in (P.get("adds") if isinstance(P.get("adds"), list) else []):
        if not a or a.get("id") is None or not str(a.get("w") or "").strip():
            continue
        x = "a" + str(a["id"])
        if x in have or any(q["x"] == x for q in seq):
            continue
        after = a.get("after")
        at = -1 if after == "" else next((k for k, q in enumerate(seq) if q["x"] == after), -1)
        if after != "" and at < 0:
            for k, q in enumerate(seq):
                if q["s"] <= float(a.get("s") or 0):
                    at = k
        seq.insert(at + 1, {"x": x, "s": float(a.get("s") or 0), "a": a})
    at = {q["x"]: k for k, q in enumerate(seq)}
    adds = {str(k): {"id": str(q["a"]["id"]), "w": q["a"].get("w"), "s": q["a"].get("s"), "e": q["a"].get("e")} for k, q in enumerate(seq) if q.get("a")}
    by = lambda o: {str(at[x]): v for x, v in (o or {}).items() if x in at}
    p1 = dict(P, adds=adds)
    for k in ID_MAPS:
        if isinstance(P.get(k), dict):
            p1[k] = by(P[k])
    for k in ID_RANGES:
        if isinstance(P.get(k), list):
            p1[k] = [dict(r, a=at[r["a"]], b=at[r["b"]]) for r in P[k] if r.get("a") in at and r.get("b") in at and at[r["a"]] <= at[r["b"]]]
    if isinstance(P.get("sunHolds"), list):
        p1["sunHolds"] = [at[x] for x in P["sunHolds"] if x in at]
    return p1, at, seq, by


def edits_places(doc, cap):
    """The studio's saved edits (v 2: everything kept by the word's identity) as places in these captions, the form the rest of
    the pipeline reads (engine.js VC.placesDoc, which this must agree with). Edits saved by place (v 1) come back as they are."""
    if not isinstance(doc, dict) or doc.get("v") != 2 or not doc.get("ids"):
        return doc
    words = (cap.get("data") or {}).get("words") or []
    W = word_ids(cap)
    done = ((cap.get("applied") or {}).get("fixes")) or {}
    p1, at, seq, by = _params_places(doc.get("params") or {}, W, words)
    fixes = {}
    for x, v in (doc.get("fixes") or {}).items():
        if x not in at or not isinstance(v, str):
            continue
        k = at[x]
        if x in done and done[x] == v:
            continue
        if not seq[k].get("a") and v != "" and v == str(words[W.index(x)].get("w") or "").strip():
            continue
        fixes[str(k)] = v
    out = dict(doc, v=1, base=cap.get("rev") or 1, params=p1, fixes=fixes, fixLog=by(doc.get("fixLog")))
    out.pop("ids", None)
    if isinstance(doc.get("render"), dict) and doc["render"].get("params"):
        out["render"] = dict(doc["render"], params=_params_places(doc["render"]["params"], W, words)[0])
    return out


def expand(data, adds):
    """Claude's words with the studio's added words (P.adds, {place: {id, w, s, e}}) in their places, as engine.js VC.expand does:
    an added word has no letter timing, the pause before it and the one after it are measured again, and the glossary terms'
    places move along."""
    keys = _add_keys(adds)
    if not data or not keys:
        return data
    W = data["words"]
    ids = add_order(len(W), adds)
    by = {}
    for i, k in keys:
        a = adds[k] or {}
        by["a" + str(a.get("id") if a.get("id") is not None else k)] = a
    words, pos = [], {}
    for k, x in enumerate(ids):
        if x[0] == "b":
            b = int(x[1:]); pos[b] = k; words.append(W[b]); continue
        a = by.get(x) or {}
        s0 = max(0.0, float(a.get("s") or 0)); e0 = max(s0 + 0.04, float(a.get("e") or 0))
        words.append({"w": " " + re.sub(r"\s+", " ", str(a.get("w") or "")).strip(), "s": round(s0, 3), "e": round(e0, 3), "p": 1, "added": x[1:]})
    for k in range(len(words)):
        prev, d = (words[k - 1] if k else None), words[k]
        if not (d.get("added") or (prev and prev.get("added"))):
            continue
        g = round(max(0.0, d["s"] - prev["e"]), 3) if prev else round(d["s"], 3)
        if g != d.get("gap"):
            words[k] = dict(d, gap=g)
    terms = []
    for t in data.get("terms") or []:
        occ = []
        for a0, n in t.get("occ") or []:
            x, y = pos.get(a0), pos.get(a0 + n - 1)
            if x is not None and y is not None:
                occ.append([x, y - x + 1])
        terms.append(dict(t, occ=occ))
    return dict(data, words=words, terms=terms)


def with_fixes(data, P):
    """The studio's added words (P["adds"], expand) and the word corrections that Claude has not re-timed yet (P["fixes"],
    index -> text, "" strikes), applied the way the studio shows them: the corrected word keeps its time, takes the new text, and
    loses its letter timing (engine.js then shares its time among its letters and takes their loudness and pitch from the sound:
    guessLetters)."""
    data = expand(data, (P or {}).get("adds"))
    fixes = (P or {}).get("fixes") or {}
    if not fixes:
        return data
    words = list(data["words"])
    for k, t in fixes.items():
        try:
            i = int(k)
        except (TypeError, ValueError):
            continue
        if 0 <= i < len(words) and isinstance(t, str):
            c = {x: v for x, v in words[i].items() if x not in ("lo", "lc", "la", "lp", "sy")}
            c.update(w=" " + t if t else "", wh=" " + t if t else "", fl=False, fixed=True, p=1)
            words[i] = c
    return dict(data, words=words)


GLUE_END, GLUE_START = re.compile(r"[^\W\d_][-‐‑]$"), re.compile(r"^[-‐‑][^\W\d_]")


def shown_words(data, P):
    """The words as the captions show them (engine.js): fillers left out, punctuation added in the studio (P.punctAdd) after
    its word, a capital after an added sentence end, and each word's join to the one before (P.breaks, or a hyphen)."""
    B, PA, out, cap = (P or {}).get("breaks") or {}, (P or {}).get("punctAdd") or {}, [], False
    for i, w in enumerate(data["words"]):
        if w.get("fl"):
            continue
        t = (w.get("wh", w["w"]) or "").strip()
        if not t:
            continue
        if cap and t[:1].islower():
            t = t[:1].upper() + t[1:]
        pa = PA.get(str(i), PA.get(i))
        if isinstance(pa, str) and pa:
            t += pa
        cap = isinstance(pa, str) and pa[-1:] in ".?!"
        b = B.get(str(i), B.get(i))
        glue = bool(out) and (b == -1 or (b is None and (bool(GLUE_END.search(out[-1]["t"])) or bool(GLUE_START.search(t)))))
        out.append({"i": i, "t": t, "glue": glue, "br": b})
    return out


def srt(out, params=None):
    """Subtitles in video time: words moved in the studio (P.times) sit where they were moved, cut words are left out, the
    studio's corrections, added punctuation and joined words read as they do in the captions."""
    P = load_params(params)
    data = with_fixes(json.load(open(f"{out}/data.json")), P)
    cuts, times = norm_cuts(P, data.get("duration"), data["words"]), P.get("times") or {}
    W = []
    for x in shown_words(data, P):
        i, w = x["i"], data["words"][x["i"]]
        t = times.get(str(i)) or times.get(i)
        s, e = (float(t[0]), float(t[1])) if t else (w["s"], w["e"])
        if cuts and any(a <= (s + e) / 2 < b for a, b in cuts):
            continue
        W.append(dict(w, w=x["t"], glue=x["glue"] and bool(W), s=out_time(s, cuts), e=out_time(e, cuts)))
    prev = 0.0
    for w in W:  # gaps relative to the previous visible word
        w["gap"] = max(0.0, w["s"] - prev); prev = w["e"]
    cues, cur = [], []
    txt = lambda c: "".join(("" if (k == 0 or x.get("glue")) else " ") + x["w"].strip() for k, x in enumerate(c))
    for w in W:
        if cur and not (w.get("glue") and len(txt(cur + [w])) <= 100):  # a joined word stays with the word before
            if len(txt(cur + [w])) > 84 or (re.search(r"[.?!]$", cur[-1]["w"].strip()) and len(cur) >= 4) \
               or (w["gap"] >= 2.0 and len(cur) >= 6) or w["gap"] >= 4 or w["s"] - cur[0]["s"] > 8:
                cues.append(cur); cur = []
        cur.append(w)
    if cur:
        cues.append(cur)
    f = lambda t: f"{int(t//3600):02d}:{int(t%3600//60):02d}:{int(t%60):02d},{int(round((t%1)*1000))%1000:03d}"
    lines = []
    for i, c in enumerate(cues):
        end = min(c[-1]["e"] + 0.6, cues[i + 1][0]["s"]) if i + 1 < len(cues) else c[-1]["e"] + 0.6
        body = txt(c)
        if len(body) > 42:
            ws = body.split(); k = min(range(1, len(ws)), key=lambda k: abs(len(" ".join(ws[:k])) - len(" ".join(ws[k:]))))
            body = " ".join(ws[:k]) + "\n" + " ".join(ws[k:])
        lines.append(f"{i+1}\n{f(c[0]['s'])} --> {f(end)}\n{body}\n")
    open(f"{out}/captions.srt", "w").write("\n".join(lines))
    log(f"wrote {out}/captions.srt ({len(cues)} cues)")


def load_params(path):
    if not path:
        return {}
    if os.path.exists(path):
        raw = open(path).read()
    else:
        raw = path
    raw = raw.strip()
    if raw.startswith("voicecap"):
        raw = raw[raw.index("{"):]
    return json.loads(raw)


def player(out, params=None, title="Voice captions"):
    d = f"{out}/player"; os.makedirs(d, exist_ok=True)
    shutil.copy(f"{out}/audio.m4a", f"{d}/audio.mp4"); shutil.copy(f"{out}/data.json", d)
    html = open(os.path.join(HERE, "player.html")).read()
    html = html.replace("/*ENGINE*/", open(ENGINE).read())
    html = html.replace("/*INITIAL_PARAMS*/{}", json.dumps(load_params(params))).replace("__TITLE__", title.replace("<", ""))
    open(f"{d}/index.html", "w").write(html)
    log(f"player ready: {d}/index.html (+ audio.mp4 {os.path.getsize(d+'/audio.mp4')/1e6:.1f} MB, data.json {os.path.getsize(d+'/data.json')/1e6:.2f} MB)")


RENDER_JS = r"""
let scene, cv, ctx, MEAS, QP = 24;
async function vcFonts() {
  const fams = Object.keys(VC.FONTS);
  await Promise.all(fams.flatMap((f) => [100, 400, 500, 600, 700, 900].map((w) => document.fonts.load(`${w} 40px "${f}"`)))
    .concat(fams.filter((f) => VC.FONTS[f].italic).map((f) => document.fonts.load(`italic 400 40px "${f}"`))));
  await document.fonts.ready;
}
async function vcInit(data, P, mediaMap) {
  await vcFonts();
  if (window.VV && mediaMap) VV.media.frames = mediaMap;
  const m = new OffscreenCanvas(8, 8).getContext("2d");
  MEAS = (t, fam, w, em) => { if (!t) return 0; m.font = `${w} ${em}px "${fam}"`; return m.measureText(t).width; };
  scene = VC.buildScene(data, P, MEAS);
  // the sunset's cel letters are drawn from the font files: their outlines load before the first frame, so a render repeats
  const cel = (Q) => Q && +Q.sun > 0 && Q.sunLetters === "cel";
  if (window.GLYPHS && (cel(scene.P) || (scene.spans || []).some((s) => cel(s.scene && s.scene.P)))) await GLYPHS.ready(scene);
  cv = new OffscreenCanvas(scene.W, scene.H); ctx = cv.getContext("2d");
  const ok = document.fonts.check(`400 40px "${scene.P.font}"`);
  return { W: scene.W, H: scene.H, fontOk: ok, phrases: scene.phrases.length, lines: scene.lines.length };
}
async function vcChunk(f0, n, fps, bitrate) {
  const out = []; let err = null;
  const enc = new VideoEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); out.push(b); }, error: (e) => { err = String(e); } });
  const base = { codec: scene.W * scene.H > 2073600 ? "avc1.640032" : "avc1.640028", width: scene.W, height: scene.H, framerate: fps, avc: { format: "annexb" } };
  const qcfg = Object.assign({ bitrateMode: "quantizer" }, base);
  const useQ = (await VideoEncoder.isConfigSupported(qcfg)).supported;
  enc.configure(useQ ? qcfg : Object.assign({ bitrate, bitrateMode: "variable" }, base));
  for (let i = 0; i < n; i++) {
    const t = VC.srcTime((f0 + i) / fps, scene.P.cuts || []);  // video time -> recording time (cuts are left out)
    if (scene.vv) await VV.prepare(scene, t);
    VC.draw(ctx, scene, t);
    const fr = new VideoFrame(cv, { timestamp: Math.round(((f0 + i) * 1e6) / fps), duration: Math.round(1e6 / fps) });
    enc.encode(fr, useQ ? { keyFrame: i % (fps * 10) === 0, avc: { quantizer: QP } } : { keyFrame: i % (fps * 10) === 0 }); fr.close();
    while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 0));
  }
  await enc.flush(); enc.close();
  if (err) throw new Error(err);
  let len = 0; for (const b of out) len += b.length;
  const all = new Uint8Array(len); let o = 0; for (const b of out) { all.set(b, o); o += b.length; }
  let s = ""; for (let i = 0; i < all.length; i += 0x8000) s += String.fromCharCode.apply(null, all.subarray(i, i + 0x8000));
  return btoa(s);
}
async function vcFrame(t) { if (scene.vv) await VV.prepare(scene, t); VC.draw(ctx, scene, t); const b = await cv.convertToBlob({ type: "image/png" }); const u = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
"""


THUMB_JS = r"""
async function vcThumb(data, TH, P, scale) {
  await vcFonts();
  const m = new OffscreenCanvas(8, 8).getContext("2d");
  const meas = (t, fam, w, em) => { if (!t) return 0; m.font = `${w} ${em}px "${fam}"`; return m.measureText(t).width; };
  const sc = VC.buildThumb(data, TH, P, meas);
  // on a ground with cel letters the title is drawn from the font's outlines: they load first, as for a video
  if (window.GLYPHS && +sc.P.sun > 0 && sc.P.sunLetters === "cel") { try { await GLYPHS.ready({ P: sc.P }); } catch (e) {} }
  const c = new OffscreenCanvas(Math.round(sc.W * scale), Math.round(sc.H * scale)), x = c.getContext("2d");
  x.setTransform(scale, 0, 0, scale, 0, 0); VC.drawThumb(x, sc);
  const b = await c.convertToBlob({ type: "image/png" }), u = new Uint8Array(await b.arrayBuffer());
  let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return { png: btoa(s), W: c.width, H: c.height, heard: sc.heard, total: sc.total, font: sc.P.font, fontOk: document.fonts.check(`400 40px "${sc.P.font}"`) };
}
"""


def _stage_js():
    """viavoce.tokens.js + viavoce.js (the Via Voce stage), HarfBuzz + glyphs.js (letters as outlines) and sunset.js (the Sunset ground), loaded after the engine in the render page."""
    d = os.path.dirname(ENGINE)
    # glyphs.js finds HarfBuzz's wasm and the font files through these two (file:// pages read them with XHR)
    hb = os.path.join(d, "vendor", "harfbuzz")
    pre = (f"<script>window.VC_HB_WASM={json.dumps('file://' + os.path.join(hb, 'harfbuzz.wasm'))};"
           f"window.VC_FONT_URL=(p)=>{json.dumps('file://' + FONT_DIR + '/')}+p.split('/').pop();</script>")
    names = ("viavoce.tokens.js", "viavoce.js", "vendor/harfbuzz/hb.js", "glyphs.js", "sunset.js")
    return pre + "".join(f"<script>{open(os.path.join(d, n)).read()}</script>" for n in names if os.path.exists(os.path.join(d, n)))


def _render_page(out, extra=""):
    faces = "\n".join(
        f'@font-face{{font-family:"{fam}";src:url("file://{os.path.join(FONT_DIR, os.path.basename(p))}");font-weight:{w};font-style:{st};}}'
        for fam, p, w, st in font_faces())
    page = f"<!DOCTYPE html><html><head><meta charset='utf-8'><style>{faces}</style></head><body><script>{open(ENGINE).read()}</script>{_stage_js()}<script>{RENDER_JS}{extra}</script></body></html>"
    path = f"{out}/render_page.html"; open(path, "w").write(page)
    return path


def _browser(fn):
    import asyncio
    from playwright.async_api import async_playwright

    async def go():
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=chrome_path(), args=["--allow-file-access-from-files"])
            try:
                pg = await b.new_page()
                errors = []
                pg.on("pageerror", lambda e: errors.append(str(e)))
                return await fn(pg, errors)
            finally:
                await b.close()
    return asyncio.run(go())


def thumb(out, spec, dest=None, scale=2.0, data_path=None):
    """The studio's thumbnail as a PNG. SPEC: {"thumb": edits.json "thumb", "params": the video look}; the same engine draws it."""
    S = load_params(spec)
    D = json.load(open(data_path or f"{out}/data.json"))
    if "words" not in D and "data" in D:
        D = D["data"]
    dest = dest or f"{out}/thumbnail.png"
    page = _render_page(out, THUMB_JS)

    async def fn(pg, errors):
        await pg.goto("file://" + page)
        r = await pg.evaluate("([d,t,p,s]) => vcThumb(d,t,p,s)", [D, S.get("thumb") or {}, S.get("params") or {}, scale])
        if errors:
            raise RuntimeError("; ".join(errors[:3]))
        return r
    r = _browser(fn)
    open(dest, "wb").write(base64.b64decode(r.pop("png")))
    if not r.get("fontOk"):
        log(f"warning: {r.get('font')} did not load; run setup")
    log(f"wrote {dest}  {r['W']}x{r['H']}  {os.path.getsize(dest)/1e6:.2f} MB  ({r['heard']} of {r['total']} words heard in the recording)")
    return dest


VIDEO_EXT = (".mp4", ".mov", ".m4v", ".webm", ".mkv")


def stage_sources(P, data):
    """The Via Voce deck in force (the studio's, else Claude's draft) and every media item it names."""
    if not (P.get("stage") or str(P.get("preset", "")).startswith("Via Voce")):
        return [], []
    deck = P.get("deck") if isinstance(P.get("deck"), list) else data.get("deck") or []
    if not P.get("deckOn", 1):
        deck = []
    items = []
    for sl in deck:
        for m in [sl.get("media"), sl.get("speaker")] + list(sl.get("peripheral") or []):
            if isinstance(m, dict) and m.get("src"):
                items.append((sl, m))
    return deck, items


def stage_media(out, P, data, media_dir, fps=30):
    """Map each Via Voce media source to pixels the render page can load: images as files, videos as JPEG frames
    (decoded once with ffmpeg, so every render frame is deterministic). Files are looked up in MEDIA_DIR by Drive id
    (drive:<id> -> <id>.*) or by name. Missing sources render as labelled placeholder plates."""
    deck, items = stage_sources(P, data)
    if not items:
        return {}
    media_dir = media_dir or f"{out}/media"
    files = os.listdir(media_dir) if os.path.isdir(media_dir) else []
    out_map, missing = {}, []
    for sl, m in items:
        src = m["src"]
        if src in out_map:
            continue
        key = src.split(":", 1)[1] if ":" in src else src
        hit = next((f for f in files if f == key or f.split(".")[0] == key or f == (m.get("name") or "")), None)
        if not hit:
            missing.append(m.get("name") or src); continue
        path = os.path.join(media_dir, hit)
        is_video = (m.get("type") or "").startswith("video") or hit.lower().endswith(VIDEO_EXT)
        if not is_video:
            out_map[src] = {"kind": "image", "url": "file://" + path}; continue
        span = max(1.0, (sl.get("endMs", 0) - sl.get("startMs", 0)) / 1000 if sl.get("endMs") else 60.0) + float(m.get("start") or 0)
        fdir = os.path.join(media_dir, "frames_" + hashlib.md5((hit + str(os.path.getmtime(path)) + str(fps)).encode()).hexdigest()[:10])
        if not os.path.exists(fdir + "/.ok"):
            os.makedirs(fdir, exist_ok=True)
            sh(["ffmpeg", "-v", "error", "-y", "-t", str(min(span, 600)), "-i", path, "-vf", f"fps={fps},scale='min(1280,iw)':-2", "-q:v", "3", f"{fdir}/%05d.jpg"])
            open(fdir + "/.ok", "w").close()
        n = len([f for f in os.listdir(fdir) if f.endswith(".jpg")])
        out_map[src] = {"kind": "frames", "url": "file://" + fdir + "/%05d.jpg", "fps": fps, "n": n}
    if missing:
        log("stage: media not found in", media_dir, "->", ", ".join(missing), "(drawn as placeholders)")
    return out_map


def frames(out, params, times, prefix, media_dir=None):
    """PNG stills at given times (seconds) — for checking a look without rendering video."""
    P = load_params(params); data = with_fixes(json.load(open(f"{out}/data.json")), P); page = _render_page(out)
    mm = stage_media(out, P, data, media_dir)

    async def fn(pg, errors):
        await pg.goto("file://" + page)
        info = await pg.evaluate("([d,p,m]) => vcInit(d,p,m)", [data, P, mm])
        paths = []
        for t in times:
            b = await pg.evaluate("(t) => vcFrame(t)", t)
            path = f"{prefix}_{t:.1f}.png"; open(path, "wb").write(base64.b64decode(b)); paths.append(path)
        if errors:
            log("page errors:", errors[:3])
        return info, paths
    info, paths = _browser(fn)
    log("frames", info, *paths)
    return paths


def render(out, params=None, start=0.0, dur=None, dest=None, fps=30, abr="128k", chunk=60.0, bitrate=2_500_000, audio=None, media_dir=None):
    """Draws every frame with the same engine as the player (headless Chrome), encodes H.264 in resumable chunks, muxes audio."""
    P = load_params(params); data = with_fixes(json.load(open(f"{out}/data.json")), P)
    cuts = norm_cuts(P, data["duration"], data["words"])
    total = data["duration"] - sum(b - a for a, b in cuts)  # the video's length: the recording without its cuts
    dur = min(dur or total, total - start)
    tag = "preview" if dur < total - 0.5 else "full"
    dest = dest or f"{out}/voicecap_{tag}.mp4"
    json.dump(P, open(f"{out}/params.used.json", "w"), indent=1)
    mm = stage_media(out, P, data, media_dir, fps)
    key = hashlib.md5((json.dumps(P, sort_keys=True) + str(os.path.getmtime(f"{out}/data.json")) + f"{fps}{start}{dur}{chunk}{bitrate}"
                       + open(ENGINE).read() + _stage_js() + RENDER_JS + json.dumps(mm, sort_keys=True)).encode()).hexdigest()[:8]
    cdir = f"{out}/chunks_{key}"; os.makedirs(cdir, exist_ok=True)
    nframes = int(round(dur * fps)); per = int(chunk * fps); n = max(1, math.ceil(nframes / per))
    f_start = int(round(start * fps))
    page = _render_page(out)
    t0 = time.time()

    async def fn(pg, errors):
        await pg.goto("file://" + page)
        info = await pg.evaluate("([d,p,m]) => vcInit(d,p,m)", [data, P, mm])
        log("scene", json.dumps(info))
        if not info.get("fontOk"):
            log("warning: font did not load; check ~/.cache/voicecap/fonts")
        done = 0
        for i in range(n):
            part = f"{cdir}/c{i:04d}.h264"
            cnt = min(per, nframes - i * per)
            if os.path.exists(part + ".ok"):
                done += cnt; continue
            b64 = await pg.evaluate("([a,b,c,d]) => vcChunk(a,b,c,d)", [f_start + i * per, cnt, fps, bitrate])
            open(part, "wb").write(base64.b64decode(b64)); open(part + ".ok", "w").close()
            done += cnt
            el = time.time() - t0
            log(f"render {100*done/nframes:5.1f}%  ({done/max(el,1e-3):.0f} fps, ~{(nframes-done)/max(done/max(el,1e-3),1)/60:.1f} min left)")
            if errors:
                raise RuntimeError("; ".join(errors[:3]))
    _browser(fn)
    allp = f"{cdir}/all.h264"
    with open(allp, "wb") as o:
        for i in range(n):
            with open(f"{cdir}/c{i:04d}.h264", "rb") as f:
                shutil.copyfileobj(f, o)
    log("muxing audio…")
    sound = audio or f"{out}/master.flac"
    if cuts:  # the sound without the cuts, made once per set of cuts
        ck = hashlib.md5((json.dumps(cuts) + sound + str(os.path.getmtime(sound))).encode()).hexdigest()[:8]
        dest_a = f"{out}/sound_cut_{ck}.flac"
        sound = dest_a if os.path.exists(dest_a) else cut_audio(sound, cuts, data["duration"], dest_a)
    sound = sound_mix(out, P, data, cuts, total, sound)   # the voice's preset and the evening's sound, when the look has them
    sh(["ffmpeg", "-v", "error", "-y", "-r", str(fps), "-f", "h264", "-i", allp, "-ss", str(start), "-t", str(dur),
        "-i", sound, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-bsf:v", f"h264_metadata=tick_rate={2 * fps}",
        "-c:a", "aac", "-b:a", abr, "-ar", "48000",
        "-t", str(dur), "-movflags", "+faststart", dest])
    os.remove(allp)
    log(f"wrote {dest}  {os.path.getsize(dest)/1e6:.1f} MB  in {(time.time()-t0)/60:.1f} min")
    return dest


# ---------------------------------------------------------------- cli
def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("setup")
    r = sp.add_parser("run"); r.add_argument("audio"); r.add_argument("--out", required=True)
    r.add_argument("--lang"); r.add_argument("--prompt"); r.add_argument("--quality", default="accurate", choices=["accurate", "fast", "high"])
    r.add_argument("--no-normalize", action="store_true")
    f = sp.add_parser("fix"); f.add_argument("dir"); f.add_argument("--text", required=True); f.add_argument("--clean")
    a = sp.add_parser("analyze"); a.add_argument("dir")
    sp.add_parser("retime").add_argument("dir")
    c = sp.add_parser("concepts"); c.add_argument("dir"); c.add_argument("--file", required=True)
    v = sp.add_parser("render"); v.add_argument("dir"); v.add_argument("--params"); v.add_argument("--start", type=float, default=0)
    v.add_argument("--dur", type=float); v.add_argument("--out"); v.add_argument("--fps", type=int, default=30); v.add_argument("--abr", default="128k")
    v.add_argument("--audio", help="sound for the video (default DIR/master.flac); notes.py passes the noise-reduced version")
    v.add_argument("--media", help="folder with the Via Voce stage's images and videos (default DIR/media)")
    fr = sp.add_parser("frames"); fr.add_argument("dir"); fr.add_argument("--params"); fr.add_argument("--times", required=True); fr.add_argument("--prefix", default="/tmp/vcframe"); fr.add_argument("--media")
    th = sp.add_parser("thumb"); th.add_argument("dir"); th.add_argument("--spec", required=True, help='{"thumb": ..., "params": ...} or a file with it')
    th.add_argument("--out"); th.add_argument("--scale", type=float, default=2.0); th.add_argument("--data", help="captions.json or data.json (default DIR/data.json)")
    pl = sp.add_parser("player"); pl.add_argument("dir"); pl.add_argument("--params"); pl.add_argument("--title", default="Voice captions")
    sp.add_parser("text").add_argument("dir"); st = sp.add_parser("srt"); st.add_argument("dir"); st.add_argument("--params")
    A = ap.parse_args()
    if A.cmd == "setup":
        setup()
    elif A.cmd == "run":
        prepare(A.audio, A.out, not A.no_normalize); transcribe(A.out, A.lang, A.prompt, A.quality)
        if A.quality != "fast":  # forced alignment: words and fillers get their real onsets (see fix)
            fix(A.out, " ".join(w["w"].strip() for w in json.load(open(f"{A.out}/words.json"))["words"]))
        else:
            analyze(A.out)
    elif A.cmd == "fix":
        fix(A.dir, open(A.text).read(), open(A.clean).read() if A.clean else None)
    elif A.cmd == "analyze":
        analyze(A.dir)
    elif A.cmd == "retime":
        retime(A.dir)
    elif A.cmd == "concepts":
        spec = json.load(open(A.file)); shutil.copy(A.file, f"{A.dir}/concepts.json") if os.path.abspath(A.file) != os.path.abspath(f"{A.dir}/concepts.json") else None
        apply_concepts(A.dir, spec)
    elif A.cmd == "render":
        render(A.dir, A.params, A.start, A.dur, A.out, A.fps, A.abr, audio=A.audio, media_dir=A.media)
    elif A.cmd == "frames":
        frames(A.dir, A.params, [float(x) for x in A.times.split(",")], A.prefix, A.media)
    elif A.cmd == "thumb":
        thumb(A.dir, A.spec, A.out, A.scale, A.data)
    elif A.cmd == "player":
        player(A.dir, A.params, A.title)
    elif A.cmd == "text":
        text(A.dir)
    elif A.cmd == "srt":
        srt(A.dir, A.params)


if __name__ == "__main__":
    main()
