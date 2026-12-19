#!/usr/bin/env python3
"""Local steps of the "process my voice notes" pipeline (Claude runs these; Drive and Notion steps go through its connectors).

  notes.py setup                                   deps + speech model + fonts (once per session; ~1-2 min)
  notes.py prepare AUDIO --id ID --title T [--recorded ISO] [--vocab FILE]
        transcribe (accurate settings + forced alignment) -> WORK/ID/: captions.json, listen.m4a, verbatim.txt, clean.txt
  notes.py join OUT PART [PART ...] [--sha256 HEX]  rebuild a long recording from its Drive "Parts" pieces
  notes.py restore AUDIO CAPTIONS.json             rebuild WORK/ID in a fresh session (before apply/render)
  notes.py apply WORK/ID EDITS.json [--vocab FILE] [--render-later]
        bake the studio's word corrections in (re-timed), rev+1, remap for the app. Refuses while a video asked for in the
        studio is not made: render first, then apply (--render-later applies anyway)
  notes.py retime AUDIO CAPTIONS.json              fix captions that drift from the audio (same words and rev; studio edits still fit)
  notes.py edges AUDIO CAPTIONS.json               check word edges against the voice: a word placed in a pause moves onto its
                                                   sound (same words and rev; no transcription; for captions made before Dec 5, 2026)
  notes.py glossary ROWS.json [-o glossary.json]    Notion Glossary rows -> glossary.json (themes, colors, terms)
  notes.py tag CAPTIONS.json glossary.json [--vocab vocabulary.txt]   color glossary terms by theme; prints themes for the Notion row
  notes.py publish CAPTIONS.json ... [--extra FILE ...] [--library library.json] [--drive-dir DIR]
        hand a run's files to Drive in one step: updates Captions/library.json; with --drive-dir writes into a Drive for desktop
        folder, otherwise prints one upload plan for the Drive connector
  notes.py render WORK/ID EDITS.json               render the requested video (+ .srt) with the studio's look. Before `apply` when
                                                   both are due; after it, the look follows its words through the captions' remap
  notes.py clean WORK/ID AUDIO                    noise-reduced listening copies (light, full, deep) for a recording already transcribed
  notes.py thumb WORK/ID EDITS.json [--glossary glossary.json]   the studio's thumbnail as a PNG (3840 x 2160 for 16:9)
  notes.py deck WORK/ID DRAFT.json                 Via Voce: store Claude's slide draft (anchored to quotes) in the captions (same rev)
  notes.py media WORK/ID EDITS.json               which Drive files the render needs (Via Voce images/clips, the added sound); joins
                                                   downloaded byte parts
  notes.py set WORK/ID key=value ...               set captions fields before upload (listen=<Drive id of the listening copy>)
  notes.py tidy CAPTIONS.json --show [A B] [--edits EDITS.json [--remap]]
        the words for prose punctuation: ‖ a pause of 1.5 s or more, [a filler], {a word he edited, left as it is}
  notes.py tidy CAPTIONS.json PROSE.txt [--edits EDITS.json [--remap]]
        the same words written as prose (¶ before a paragraph, @A at the start of a stretch) -> data.tidy and data.paras (same rev)
  notes.py ref FILE                                file reference for the Drive connector's create_file (no bytes through chat)

Drive layout (inside "Voice Notes Inbox"):
  <recordings>.m4a            the phone app's uploads (Parts/ holds <=9 MB pieces of long ones)
  Captions/ID.captions.json   written here: {v, audioId, title, recordedAt, duration, rev, listen, video, remap, timing, data}
  Captions/ID.mp4, ID.srt     rendered on request
  Captions/vocabulary.txt     names and terms for the transcriber (grows from corrections)
  Captions/library.json       {items: {ID: {rev, title, duration, notion, videoId, videoAt, srtId, themes}}}: what the Library shows
  Captions/glossary.json      copy of the Notion Glossary (themes, colors, terms)
  Listening copies/ID.m4a     small copy that Notion's audio player fetches (folder shared by link)
  Listening copies/ID.light.m4a, ID.full.m4a   noise-reduced copies; description {snr, rec, level}; the studio's Sound switch plays them
                              (over 3 MB they go up as byte parts ID.full.m4a.p1of3 ..., which the studio joins)
  Studio/ID.edits.json        written by the app: {base, params, fixes, render, glossary, thumb, deckReq}; params.adds holds
                              words added in the studio ({place: {id, w, s, e}}), put in before fixes are read
  Studio/media/               pictures and clips placed on Via Voce slides (clips over 9 MB also as NAME.p1ofN byte parts)
  Via Voce assets/            a library of public-domain images and clips for slides (optional)
  Studio/ID.thumbnail.png     the studio's thumbnail, when saved to Drive from the Thumbnail tab
"""
import argparse, difflib, hashlib, json, os, re, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get("VN_WORK", "/home/claude/vn")
VC = os.path.join(HERE, "vc.py")
NOTION_MAX = 5 * 1024 * 1024  # Notion free workspaces fetch files up to 5 MiB
PART_MAX = 3_000_000  # the Drive connector takes about 3.1 MB of file per call; larger listening copies go up as byte parts


def sh(*cmd, **kw):
    return subprocess.run(list(cmd), check=True, **kw)


def ref(path):
    path = os.path.abspath(path)
    h = hashlib.sha256(open(path, "rb").read()).hexdigest()
    return f"sha256:{h}:{path}"


def vocab_prompt(path):
    if not path or not os.path.exists(path):
        return None
    terms = [t.strip() for t in re.split(r"[\n,]+", open(path).read()) if t.strip() and not t.strip().startswith("#")]
    return ", ".join(dict.fromkeys(terms))[:600] + "." if terms else None


def listening_copy(src, dest, dur):
    # mono AAC sized for Notion's player: 48 kb/s when it fits under 5 MiB, else 32 kb/s; longer notes get a Drive link only
    for kbps in (48, 32):
        if dur * kbps * 1000 / 8 < NOTION_MAX * 0.97:
            sh("ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", "24000", "-c:a", "aac", "-b:a", f"{kbps}k", "-movflags", "+faststart", dest)
            return os.path.getsize(dest) < NOTION_MAX
    sh("ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", "24000", "-c:a", "aac", "-b:a", "32k", "-movflags", "+faststart", dest)
    return False


def _pcm16(src):
    """SRC as 16 kHz mono float samples (for measuring noise)."""
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0


def _kbps(dur):
    for kbps in (48, 32):
        if dur * kbps * 1000 / 8 < NOTION_MAX * 0.97:
            return kbps
    return 32


def make_clean_copies(src, d, aid, dur, words=None, timed=None):
    """Noise-reduced listening copies of SRC (D/<aid>.light.m4a, D/<aid>.full.m4a, and D/<aid>.deep.m4a when the deep-filter
    program is installed), plus D/clean.json with the measured noise and the recommended level. The studio switches between
    these and the original; Notion gets the recommended one. Deep is never the recommended level: it plays when chosen.
    WORDS (fillers left out) measure the noise; TIMED (every timed word, fillers too) keeps the deep level's ducking off speech."""
    sys.path.insert(0, HERE)
    import vc
    snr, rec = vc.noise_level(_pcm16(src), words)
    kb = _kbps(dur)
    files = {}
    for level in ("light", "full", "deep"):
        if level == "deep" and not vc.deep_filter_bin():
            print("deep copy skipped: deep-filter is not installed (notes.py setup fetches it)", file=sys.stderr)
            continue
        dest = f"{d}/{aid}.{level}.m4a"
        vc.clean_audio(src, level, dest, ["-ac", "1", "-ar", "24000", "-c:a", "aac", "-b:a", f"{kb}k", "-movflags", "+faststart"], words=timed or words)
        files[level] = dest
    info = {"snr": snr, "rec": rec, "at": int(time.time() * 1000)}
    json.dump(info, open(f"{d}/clean.json", "w"))
    return info, files


def texts(words):
    verb = " ".join(w["w"].strip() for w in words)
    clean = " ".join((w.get("wh") or w["w"]).strip() for w in words if not w.get("fl"))
    clean = re.sub(r"\s+([,.;:!?])", r"\1", re.sub(r",\s*,", ",", clean))
    return verb, clean


def write_captions(d, meta, data):
    cap = dict(meta, v=1, data=data)
    json.dump(cap, open(f"{d}/captions.json", "w"), separators=(",", ":"))
    json.dump({k: v for k, v in cap.items() if k != "data"}, open(f"{d}/meta.json", "w"), indent=1)
    return cap


def timing_summary(d, prev=None):
    """What the timing stage reports about its own output, kept in captions.json as "timing": which engine and aligner made
    it, how many words the aligner placed, the stretches (s) it could not place ("left", still on the engine's timing) and the
    ones the timing check could not settle ("check"). PREV (the captions' earlier "timing") supplies the engine after a re-time."""
    p = f"{d}/timing_report.json"
    if not os.path.exists(p):
        return prev
    r = json.load(open(p)); al = r.get("align") or {}; asr = r.get("asr") or {}; by = al.get("by") or {}
    eng = f"{asr['engine']}/{asr['model']}" if asr.get("engine") else (prev or {}).get("engine")
    t = {"engine": eng, "aligner": "+".join(x for x in (by.get("aligner"), by.get("g2p")) if x) or None, "code": by.get("code") or asr.get("code"),
         "at": by.get("at") or asr.get("at"), "words": al.get("words"), "aligned": al.get("aligned"),
         "left": [x[:2] for x in al.get("left", [])][:60], "check": r.get("check", [])[:60], "g2p": len(al.get("g2p") or {})}
    return {k: v for k, v in t.items() if v is not None}


def describe(meta):
    """Short JSON for the Drive file description of ID.captions.json; the app's Library reads it without downloading.
    Carries notion / videoId / srtId once they are set (notes.py set ... notion=URL videoId=ID srtId=ID)."""
    m = {"rev": meta.get("rev", 1), "title": meta.get("title"), "duration": round(meta.get("duration") or 0)}
    if meta.get("notion"): m["notion"] = meta["notion"]
    if meta.get("videoId"): m.update(videoId=meta["videoId"], videoAt=(meta.get("video") or {}).get("at", 0), srtId=meta.get("srtId"))
    return json.dumps(m, separators=(",", ":"))


def top_themes(data, k=5):
    """The themes a recording explores most, for the Library: [[name, Notion colour, words], ...], most words first."""
    names, cols, cnt = data.get("themes") or [], data.get("themeColors") or [], {}
    for w in data.get("words", []):
        t = w.get("th")
        if t is None or w.get("fl") or not isinstance(t, int) or t >= len(names): continue
        cnt[t] = cnt.get(t, 0) + 1
    return [[names[t], cols[t] if t < len(cols) else None, n] for t, n in sorted(cnt.items(), key=lambda x: -x[1])[:k]]


def cmd_prepare(a):
    d = os.path.join(WORK, a.id)
    os.makedirs(d, exist_ok=True)
    prompt = vocab_prompt(a.vocab)
    t0 = time.time()
    sys.path.insert(0, HERE)
    import vc
    src = a.audio
    est, est_rec = vc.noise_level(_pcm16(a.audio))
    if est_rec == "full":  # very noisy (car, wind): Whisper and the voice analysis work on the cleaned sound
        src = vc.clean_audio(a.audio, "full", f"{d}/transcribe_src.flac", ["-ac", "1", "-c:a", "flac"])
    sh(sys.executable, VC, "run", src, "--out", d, *(["--prompt", prompt] if prompt else []))
    if src != a.audio:  # the video's master stays the original; the studio and renders pick the cleaning level
        sh("ffmpeg", "-v", "error", "-y", "-i", a.audio, "-vn", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", "-ac", "2", "-c:a", "flac", f"{d}/master.flac")
    data = json.load(open(f"{d}/data.json"))
    words = data["words"]
    verb, clean = texts(words)
    open(f"{d}/verbatim.txt", "w").write(verb)
    open(f"{d}/clean.txt", "w").write(clean)
    dur = data.get("duration") or words[-1]["e"]
    fits = listening_copy(a.audio, f"{d}/listen.m4a", dur)
    noise, cfiles = make_clean_copies(a.audio, d, a.id, dur, [w for w in words if not w.get("fl")], words)
    meta = {"audioId": a.id, "title": a.title, "recordedAt": a.recorded, "duration": dur, "rev": 1, "listen": None, "video": None, "remap": None,
            "noise": {"snr": noise["snr"], "rec": noise["rec"]}, "timing": timing_summary(d)}
    write_captions(d, meta, data)
    out = {"dir": d, "words": len(words), "fillers": sum(1 for w in words if w.get("fl")), "clean_words": len(clean.split()),
           "duration_min": round(dur / 60, 2), "minutes_taken": round((time.time() - t0) / 60, 1),
           "captions_ref": ref(f"{d}/captions.json"), "captions_bytes": os.path.getsize(f"{d}/captions.json"),
           "listen_ref": ref(f"{d}/listen.m4a"), "listen_bytes": os.path.getsize(f"{d}/listen.m4a"), "listen_fits_notion": fits,
           "noise": noise, "transcribed_cleaned": src != a.audio,
           "clean_files": {k: os.path.basename(v) for k, v in cfiles.items()},
           "notion_audio": "listen.m4a" if noise["rec"] == "off" else os.path.basename(cfiles[noise["rec"]]),
           "description": describe(meta)}
    if os.path.exists(f"{d}/timing_report.json"):
        out["timing_check"] = json.load(open(f"{d}/timing_report.json"))  # "check": stretches (s) left unverified, worth a look in the studio
    print(json.dumps(out, indent=1))


def cmd_join(a):
    sh(sys.executable, os.path.join(HERE, "join_parts.py"), a.out, *a.parts, *(["--sha256", a.sha256] if a.sha256 else []))


def read_edits(path, cap):
    """The studio's edits file as places in these captions: edits saved by the word's identity (v 2) are converted (vc.edits_places)."""
    E = json.load(open(path))
    if isinstance(E, dict) and E.get("v") == 2 and E.get("ids"):
        sys.path.insert(0, HERE)
        import vc
        return vc.edits_places(E, cap)
    return E


def cmd_apply(a):
    """Word corrections from the studio: index -> new text ("" removes), and words added in the studio (params.adds, put in
    their places first, as the studio shows them, so the indices are the studio's). Re-time with forced alignment, bump rev,
    remap indices."""
    d = a.dir
    cap = json.load(open(f"{d}/captions.json"))
    E = read_edits(a.edits, cap)
    if (E.get("base") or 1) != cap.get("rev", 1):
        sys.exit(f"edits were made on rev {E.get('base')} but captions are rev {cap.get('rev')}; open the studio once to refresh")
    fixes = {int(k): v for k, v in (E.get("fixes") or {}).items()}
    adds = (E.get("params") or {}).get("adds") or {}
    if not fixes and not adds:
        print(json.dumps({"changed": False})); return
    if render_pending(E, cap) and not a.render_later:
        sys.exit("the studio has asked for a video that is not made yet. Render first (notes.py render DIR EDITS.json), so the video"
                 " shows the corrections exactly as the studio does; then apply. --render-later applies now, and the render then"
                 " carries the look through the remap")
    sys.path.insert(0, HERE)
    import vc
    old = vc.expand(cap["data"], adds)["words"]
    added = [i for i, w in enumerate(old) if w.get("added") and i not in fixes]
    toks, src = [], []  # new token list and, for each, the old index it came from (-1 = inserted)
    for i, w in enumerate(old):
        if i in fixes:
            for k, t in enumerate(fixes[i].split()):
                toks.append(t); src.append(i if k == 0 else -1)
        else:
            toks.append(w["w"].strip()); src.append(i)
    # the aligner anchors on the current words; keep the pre-fix file as the anchor source
    shutil.copy(f"{d}/words.json", f"{d}/words.before-rev{cap.get('rev', 1)}.json")
    sh(sys.executable, VC, "fix", d, "--text", _tmp(" ".join(toks)))
    data = json.load(open(f"{d}/data.json"))
    remap = {str(o): n for n, o in enumerate(src) if o >= 0}
    # every word keeps its permanent identity (vc.word_ids): Claude's words their own, a word added in the studio "a<its id>",
    # a word that came out of a correction written as several a new one; and what was applied is recorded, so edits saved by
    # identity know which corrections are done (vc.edits_places)
    W0 = vc.word_ids(cap); ids0 = [W0[int(x[1:])] if x[0] == "b" else x for x in vc.add_order(len(W0), adds)]
    newrev = cap.get("rev", 1) + 1
    if len(data["words"]) == len(src):
        for n, w in enumerate(data["words"]):
            w["id"] = ids0[src[n]] if src[n] >= 0 else f"{newrev}.n{n}"
    applied = {"at": E.get("updatedAt"), "fixes": {ids0[i]: v for i, v in fixes.items() if 0 <= i < len(ids0)}}
    if not adds:   # Claude's punctuation and paragraphs (tidy) go through the same remap
        T, PR = cap["data"].get("tidy"), cap["data"].get("paras")
        if T and T.get("punct"):
            data["tidy"] = dict(T, punct={str(remap[k]): v for k, v in T["punct"].items() if k in remap}, **{"from": remap.get(str(T.get("from", 0)), T.get("from", 0))})
        if PR and PR.get("at"):
            data["paras"] = {"from": remap.get(str(PR.get("from", 0)), PR.get("from", 0)), "at": sorted(remap[str(j)] for j in PR["at"] if str(j) in remap)}
    # only names and rare words go to the transcriber; emoji, punctuation, case changes and everyday words would skew it
    old_words = {old[i]["w"].strip(".,;:!?\"'()").lower() for i in fixes if 0 <= i < len(old) and not old[i].get("added")}
    typed = [fixes[i] for i in fixes] + [old[i]["w"] for i in added]
    new_terms = sorted({t for t in (x.strip(".,;:!?\"'()…") for v in typed for x in v.split())
                        if vocab_worthy(t) and t.lower() not in old_words})
    if a.vocab:
        have = set(vocab_prompt(a.vocab).rstrip(".").split(", ")) if vocab_prompt(a.vocab) else set()
        add = [t for t in new_terms if t not in have]
        if add:
            with open(a.vocab, "a") as f:
                f.write("\n" + "\n".join(add))
    meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
    meta.update(rev=newrev, remap={"from": cap.get("rev", 1), "map": remap}, appliedAt=E.get("updatedAt"), applied=applied)
    meta["timing"] = timing_summary(d, cap.get("timing"))
    write_captions(d, meta, data)
    verb, clean = texts(data["words"])
    open(f"{d}/verbatim.txt", "w").write(verb); open(f"{d}/clean.txt", "w").write(clean)
    print(json.dumps({"changed": True, "rev": meta["rev"], "fixes": len(fixes), "added": len(added), "new_terms": new_terms,
                      "captions_ref": ref(f"{d}/captions.json"), "description": describe(meta)}, indent=1))


def _tmp(text):
    p = f"/tmp/vn-text-{os.getpid()}.txt"
    open(p, "w").write(text)
    return p


def cmd_clean(a):
    """Noise reduction for a recording that was already transcribed: the cleaned listening copies, without touching its captions."""
    d = a.dir
    cap = json.load(open(f"{d}/captions.json"))
    aid = cap.get("audioId") or os.path.basename(d)
    words = [w for w in cap["data"]["words"] if not w.get("fl")]
    info, files = make_clean_copies(a.audio, d, aid, cap.get("duration") or words[-1]["e"], words, cap["data"]["words"])
    print(json.dumps({"noise": info, "files": {k: {"name": os.path.basename(v), "ref": ref(v), "mb": round(os.path.getsize(v) / 1e6, 2)} for k, v in files.items()},
                      "next": "upload them to Listening copies (or pass them to publish with --listening)"}, indent=1))


# what the studio keeps by a word's place: it moves with its word when `apply` changes the words. The same lists as the studio's
# own hand-over (studio.html boot; transcript.js AK)
PLACE_KEYS = ("edits", "thEdits", "marks", "times", "breaks", "punctAdd")
PLACE_RANGES = ("spans", "styles")


def carry_look(params, cap, base):
    """A look saved on an earlier rev of the captions, as the studio holds it once it has opened the newer rev (studio.html
    boot): emphasis, themes, marks, word times, joins and added punctuation follow their words through the remap `apply` wrote,
    stretches and styled words follow their first and last word, and the added words (now in the captions themselves) are left
    out. A look saved on the captions' own rev comes back as it is. With no map from the look's rev the places cannot be
    trusted, and nothing is drawn (16 Dec 2026: a video rendered after `apply` had every join, mark and emphasis after the
    first changed word on the wrong word)."""
    base, rev = base or 1, cap.get("rev", 1)
    if base >= rev or not params:
        return params
    P = {k: v for k, v in params.items() if k != "adds"}
    if not any(P.get(k) for k in PLACE_KEYS + PLACE_RANGES + ("sunHolds",)):
        return P
    rm = cap.get("remap") or {}
    m = rm.get("map")
    if rm.get("from") != base or not isinstance(m, dict):
        sys.exit(f"the look was saved on rev {base} of the captions, which are now rev {rev} and carry no map from rev {base}"
                 f" (theirs is from rev {rm.get('from')}): nothing rendered. Opening the recording in the studio once saves the look"
                 f" on rev {rev}; then render again")

    def to(i):
        n = m.get(str(i))
        return n if isinstance(n, int) and not isinstance(n, bool) and n >= 0 else None
    for k in PLACE_KEYS:
        if isinstance(P.get(k), dict):
            P[k] = {str(to(i)): v for i, v in P[k].items() if to(i) is not None}
    if isinstance(P.get("sunHolds"), list):
        P["sunHolds"] = [to(i) for i in P["sunHolds"] if to(i) is not None]
    for k in PLACE_RANGES:
        if isinstance(P.get(k), list):
            P[k] = [dict(r, a=to(r.get("a")), b=to(r.get("b"))) for r in P[k]
                    if isinstance(r, dict) and to(r.get("a")) is not None and to(r.get("b")) is not None and to(r.get("b")) >= to(r.get("a"))]
    return P


def render_look(E, cap):
    """What a render draws with, as (look, corrections). Edits made on the captions' own rev: the look as saved, and the
    corrections `apply` has not baked in yet, shown the way the studio shows them. Edits from an earlier rev (`apply` ran
    first): the look carried to its words (carry_look), and no corrections, since the captions hold them."""
    params = (E.get("render") or {}).get("params") or E.get("params") or {}
    if (E.get("base") or 1) >= cap.get("rev", 1):
        return params, (E.get("fixes") or {})
    return carry_look(params, cap, E.get("base")), {}


def render_pending(E, cap):
    """True when the studio has asked for a video that is not made yet (the Library's own test: renderAt later than videoAt)."""
    at = (E.get("render") or {}).get("at") or 0
    return bool(at) and at > ((cap.get("video") or {}).get("at") or 0)


def _timed_words(cap, params):
    """Every word's time for the deep level's ducking: Claude's, with the times moved in the studio over them."""
    W = [{"s": w["s"], "e": w["e"]} for w in cap["data"]["words"]]
    moved = {} if (params or {}).get("adds") else ((params or {}).get("times") or {})  # with added words the places count them too
    for k, v in moved.items():
        if str(k).isdigit() and int(k) < len(W) and isinstance(v, (list, tuple)) and len(v) == 2:
            W[int(k)] = {"s": v[0], "e": v[1]}
    return W


def render_audio(d, params, cap):
    """The video's sound at the noise-reduction level chosen in the studio ("auto" = the recommended one); None = master.flac as is."""
    level = (params or {}).get("denoise") or "auto"
    if level == "auto":
        info = json.load(open(f"{d}/clean.json")) if os.path.exists(f"{d}/clean.json") else None
        if not info:
            sys.path.insert(0, HERE)
            import vc
            snr, rec = vc.noise_level(_pcm16(f"{d}/master.flac"), [w for w in cap["data"]["words"] if not w.get("fl")])
            info = {"snr": snr, "rec": rec}
        level = info["rec"]
    if level not in ("light", "full", "deep"):
        return None, "off"
    sys.path.insert(0, HERE)
    import vc
    dest = f"{d}/master.{level}.flac"
    if not os.path.exists(dest) or os.path.getmtime(dest) < os.path.getmtime(f"{d}/master.flac"):
        vc.clean_audio(f"{d}/master.flac", level, dest, ["-ar", "48000", "-ac", "2", "-c:a", "flac"],
                       words=_timed_words(cap, params))
    return dest, level


VV_REG = os.path.join(HERE, "..", "design", "viavoce.json")
WORD_RE = re.compile(r"[^\w']+", re.U)


def _toks(s):
    return [t for t in WORD_RE.sub(" ", str(s or "").lower()).split() if t]


def _anchor(words, quote, after=0):
    """Index of the first word of QUOTE (its first few words) in the transcript, at or after word AFTER; None if absent."""
    q = _toks(quote)[:6]
    if not q:
        return None
    seq = [(i, _toks(w.get("w"))) for i, w in enumerate(words) if not w.get("fl")]
    flat = [(i, t) for i, ts in seq for t in ts]
    for n in range(len(q), 1, -1):  # the longest prefix of the quote that is heard
        for k in range(len(flat) - n + 1):
            if flat[k][0] >= after and [t for _, t in flat[k:k + n]] == q[:n]:
                return flat[k][0]
    return None


def norm_deck(draft, data):
    """Claude's draft -> the deck the stage reads. A slide may say where it starts as "at" (a quote of the words it starts on,
    matched in the transcript), "start" (seconds) or "startMs". Ends default to the next slide. Layout and clip names are checked
    against design/viavoce.json."""
    reg = json.load(open(VV_REG)) if os.path.exists(VV_REG) else {"layouts": {}, "polyominoes": {}}
    lays, clips = set(reg["layouts"]) - {"voice"}, set(reg["polyominoes"]) | {"none"}
    words, dur = data["words"], data.get("duration") or 0
    slides, after, problems = [], 0, []
    for k, s in enumerate(draft.get("slides", draft) if isinstance(draft, dict) else draft):
        s = dict(s)
        if s.get("startMs") is None:
            if s.get("at"):
                i = _anchor(words, s["at"], after)
                if i is None:
                    problems.append(f"slide {k + 1}: quote not heard: {s['at'][:40]!r}"); continue
                s["startMs"] = int(max(0, words[i]["s"] - 0.25) * 1000); after = i
            else:
                s["startMs"] = int(float(s.get("start") or 0) * 1000)
        if s.get("endMs") is None and s.get("until"):
            i = _anchor(words, s["until"], after)
            if i is not None:
                j = i + len(_toks(s["until"])) - 1
                s["endMs"] = int(min(dur, words[min(j, len(words) - 1)]["e"] + 0.3) * 1000)
        if s.get("layout") not in lays:
            problems.append(f"slide {k + 1}: layout {s.get('layout')!r} -> split-aperture"); s["layout"] = "split-aperture"
        for key in ("media", "speaker"):
            m = s.get(key)
            if isinstance(m, dict) and m.get("clip") and m["clip"] not in clips:
                problems.append(f"slide {k + 1}: clip {m['clip']!r} -> none"); m["clip"] = "none"
        for x in ("at", "until", "start"):
            s.pop(x, None)
        s.setdefault("id", f"s{k + 1:02d}")
        slides.append(s)
    slides.sort(key=lambda s: s["startMs"])
    for k, s in enumerate(slides):
        nxt = slides[k + 1]["startMs"] if k + 1 < len(slides) else int(dur * 1000)
        if not s.get("endMs") or s["endMs"] > nxt or s["endMs"] <= s["startMs"]:
            s["endMs"] = nxt
    return [s for s in slides if s["endMs"] > s["startMs"]], problems


def cmd_deck(a):
    """Store a Via Voce slide draft in the captions (data.deck, deckAt); the words and rev stay the same."""
    d = a.dir
    cap = json.load(open(f"{d}/captions.json"))
    deck, problems = norm_deck(json.load(open(a.draft)), cap["data"])
    cap["data"]["deck"] = deck
    meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
    meta["deckAt"] = int(time.time() * 1000)
    write_captions(d, meta, cap["data"])
    if os.path.exists(f"{d}/data.json"):
        D = json.load(open(f"{d}/data.json")); D["deck"] = deck; json.dump(D, open(f"{d}/data.json", "w"), separators=(",", ":"))
    for p in problems:
        print("note:", p)
    print(json.dumps({"slides": len(deck), "layouts": sorted({s["layout"] for s in deck}), "captions_ref": ref(f"{d}/captions.json"),
                      "next": "upload captions.json to Captions (same name), then publish"}, indent=1))


def deck_in_force(params, data):
    if not (params.get("stage") or str(params.get("preset", "")).startswith("Via Voce")) or not params.get("deckOn", 1):
        return []
    return params["deck"] if isinstance(params.get("deck"), list) else data.get("deck") or []


def cmd_media(a):
    """List the Drive media a Via Voce render needs (into WORK/ID/media), and join any byte parts downloaded for large clips."""
    d = a.dir
    cap_m = json.load(open(f"{d}/captions.json"))
    E = read_edits(a.edits, cap_m)
    params = (E.get("render") or {}).get("params") or E.get("params") or {}
    data = cap_m["data"]
    mdir = f"{d}/media"; os.makedirs(mdir, exist_ok=True)
    have = os.listdir(mdir)
    need, seen = [], set()
    snd = params.get("snd") if isinstance(params.get("snd"), dict) else None   # the added sound (track.js), a file like the slides' media
    for s in list(deck_in_force(params, data)) + ([{"media": dict(snd, type="audio")}] if snd else []):
        for m in [s.get("media"), s.get("speaker")] + list(s.get("peripheral") or []):
            if not isinstance(m, dict) or not str(m.get("src", "")).startswith("drive:") or m["src"] in seen:
                continue
            seen.add(m["src"]); fid = m["src"][6:]; name = m.get("name") or fid
            ext = os.path.splitext(name)[1] or (".mp4" if str(m.get("type", "")).startswith("video") else ".mp3" if m.get("type") == "audio" else ".jpg")
            if any(f.split(".")[0] == fid for f in have if not re.search(r"\.p\d+of\d+$", f)):
                continue
            parts = sorted((f for f in have if re.fullmatch(re.escape(name) + r"\.p(\d+)of(\d+)", f)), key=lambda f: int(re.search(r"\.p(\d+)of", f).group(1)))
            n = int(m.get("parts") or 0)
            if n and len(parts) == n:
                with open(f"{mdir}/{fid}{ext}", "wb") as o:
                    for f in parts:
                        o.write(open(f"{mdir}/{f}", "rb").read())
                print(f"joined {n} parts -> media/{fid}{ext}"); continue
            need.append({"id": fid, "name": name, "save_as": f"{mdir}/{fid}{ext}"} if not n else
                        {"parts_named": [f"{name}.p{k}of{n}" for k in range(1, n + 1)], "folder": "Studio/media", "save_in": mdir, "then": "run notes.py media again"})
    print(json.dumps({"media_dir": mdir, "download": need, "ready": not need}, indent=1))


def cmd_render(a):
    d = a.dir
    cap0 = json.load(open(f"{d}/captions.json"))
    E = read_edits(a.edits, cap0)
    req = E.get("render") or {}
    # corrections made in the studio go into the video as the studio shows them, whether or not `apply` has re-timed them yet;
    # after `apply`, the look follows its words to their new places
    params, fixes = render_look(E, cap0)
    if (E.get("base") or 1) < cap0.get("rev", 1):
        print(f"look carried from rev {E.get('base') or 1} to rev {cap0.get('rev', 1)} by the captions' remap", file=sys.stderr)
    json.dump(dict(params, fixes=fixes) if fixes else params, open(f"{d}/params.json", "w"))
    if os.path.exists(f"{d}/data.json"):  # the work copy follows the captions' Via Voce draft
        cap0, D = json.load(open(f"{d}/captions.json")), json.load(open(f"{d}/data.json"))
        if cap0["data"].get("deck") != D.get("deck"):
            D["deck"] = cap0["data"].get("deck"); json.dump(D, open(f"{d}/data.json", "w"), separators=(",", ":"))
    audio, level = render_audio(d, params, json.load(open(f"{d}/captions.json")))
    sh(sys.executable, VC, "render", d, "--params", f"{d}/params.json", *(["--audio", audio] if audio else []))
    sh(sys.executable, VC, "srt", d, "--params", f"{d}/params.json")
    cap = json.load(open(f"{d}/captions.json"))
    meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
    meta["video"] = {"at": req.get("at") or int(time.time() * 1000), "params": params, "denoise": level}
    write_captions(d, meta, cap["data"])
    mp4 = f"{d}/voicecap_full.mp4"
    print(json.dumps({"mp4_ref": ref(mp4), "mp4_mb": round(os.path.getsize(mp4) / 1e6, 1), "srt_ref": ref(f"{d}/captions.srt"),
                      "next": "upload mp4 + srt to Captions, then: notes.py set DIR videoId=<mp4 id> srtId=<srt id>, upload captions.json, set its description"}, indent=1))


def cmd_thumb(a):
    """Render the thumbnail set up in the studio's Thumbnail tab (edits.json "thumb"), with the captions' themes and the glossary's colors."""
    d = a.dir
    cap = json.load(open(f"{d}/captions.json"))
    E = read_edits(a.edits, cap)
    data = cap["data"]
    if a.glossary and os.path.exists(a.glossary):  # the studio adds the glossary's themes (with their Notion colors) to the recording's
        G = json.load(open(a.glossary))
        themes, colors = list(data.get("themes") or []), list(data.get("themeColors") or [])
        for t in G.get("themes", []):
            if t.get("name") and t["name"] not in themes:
                themes.append(t["name"]); colors.append(t.get("color"))
        data = dict(data, themes=themes, themeColors=colors)
    th = dict(E.get("thumb") or {})
    if not (th.get("title") or th.get("subtitle")):  # never opened in the studio: start from the recording title, split at the colon
        t = cap.get("title") or ""
        k = t.find(":")
        th.update({"title": t[:k].strip(), "subtitle": t[k + 1:].strip()} if k > 0 else {"title": t})
    spec = {"thumb": th, "params": carry_look(E.get("params") or {}, cap, E.get("base"))}
    sp, dp = f"{d}/thumb.spec.json", f"{d}/thumb.data.json"
    json.dump(spec, open(sp, "w")); json.dump(data, open(dp, "w"))
    out = a.out or f"{d}/thumbnail.png"
    sh(sys.executable, VC, "thumb", d, "--spec", sp, "--data", dp, "--out", out)
    print(json.dumps({"png_ref": ref(out), "mb": round(os.path.getsize(out) / 1e6, 2), "name": f"{cap.get('audioId', os.path.basename(d))}.thumbnail.png"}, indent=1))


def cmd_restore(a):
    sys.path.insert(0, HERE)
    import vc
    cap = json.load(open(a.captions))
    d = os.path.join(WORK, cap["audioId"])
    os.makedirs(d, exist_ok=True)
    vc.prepare(a.audio, d)
    data = cap["data"]
    words = {"duration": data.get("duration"), "lang": data.get("lang", "en"), "words": data["words"]}
    json.dump(words, open(f"{d}/words.json", "w"))
    json.dump(words, open(f"{d}/words.whisper.json", "w"))  # current timings anchor any re-alignment
    json.dump(data, open(f"{d}/data.json", "w"))
    shutil.copy(a.captions, f"{d}/captions.json")
    json.dump({k: v for k, v in cap.items() if k != "data"}, open(f"{d}/meta.json", "w"), indent=1)
    verb, clean = texts(data["words"])
    open(f"{d}/verbatim.txt", "w").write(verb); open(f"{d}/clean.txt", "w").write(clean)
    print(json.dumps({"dir": d, "rev": cap.get("rev", 1), "words": len(data["words"])}))


def cmd_retime(a):
    """Captions made before the timing check (Nov 23, 2026) can drift by up to ~20 s around long pauses. Re-time them in place:
    same words, same order, same rev, so the studio's edits and pending corrections keep their word indices."""
    cmd_restore(a)
    cap = json.load(open(a.captions))
    d = os.path.join(WORK, cap["audioId"])
    old = cap["data"]["words"]
    sh(sys.executable, VC, "retime", d)
    data = json.load(open(f"{d}/data.json"))
    if len(data["words"]) != len(old):
        sys.exit(f"retime changed the word count ({len(old)} -> {len(data['words'])}); captions left as they were")
    shifts = sorted(abs(n["s"] - o["s"]) for n, o in zip(data["words"], old))
    meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
    meta["retimedAt"] = int(time.time() * 1000)
    meta["timing"] = timing_summary(d, cap.get("timing"))
    write_captions(d, meta, data)
    rep = json.load(open(f"{d}/timing_report.json")) if os.path.exists(f"{d}/timing_report.json") else {}
    print(json.dumps({"dir": d, "words": len(old), "moved_over_1s": sum(1 for x in shifts if x > 1), "max_shift_s": round(shifts[-1], 1),
                      "timing_check": rep,
                      "captions_ref": ref(f"{d}/captions.json"), "description": describe(meta),
                      "next": "upload captions.json to Captions as <id>.captions.json, set its description, trash the old file"}, indent=1))


TIMING_KEYS = ("s", "e", "gap", "pitch", "slope", "loud", "bright", "stretch", "pz", "emph")


def cmd_edges(a):
    """Captions made before the word-edge check (Dec 5, 2026) often start the first word after a pause inside the pause. Check
    every word's edges against the voice (vc.refine_edges) and keep everything else: same words, same rev, tags, forms, terms,
    themes and slides, so the studio's edits and pending corrections keep their word indices. Cheap: no transcription."""
    cmd_restore(a)
    cap = json.load(open(a.captions))
    d = os.path.join(WORK, cap["audioId"])
    old = cap["data"]
    sh(sys.executable, VC, "analyze", d)
    new = json.load(open(f"{d}/data.json"))
    if len(new["words"]) != len(old["words"]):
        sys.exit("the word count changed; captions left as they were")
    words = []
    for o, n in zip(old["words"], new["words"]):
        w = dict(o); w.update({k: n[k] for k in TIMING_KEYS if k in n}); words.append(w)
    data = dict(old, words=words, env=new.get("env", old.get("env")))
    meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
    meta["edgesAt"] = int(time.time() * 1000)
    write_captions(d, meta, data)
    rep = json.load(open(f"{d}/edges.json")) if os.path.exists(f"{d}/edges.json") else {}
    print(json.dumps({"dir": d, "words": len(words), "edges": rep, "captions_ref": ref(f"{d}/captions.json"), "description": describe(meta),
                      "next": "upload captions.json to Captions as <id>.captions.json (same name), set its description"}, indent=1))


# ---------- glossary: Notion themes + terms -> tags on the words of a transcript
# Theme vocabulary (same names and colors as the Theme property in Notion's Substack Articles / Glossary)
THEMES = [("Masculine/Feminine", "pink"), ("Contingency of knowing", "blue"), ("Science as worldview", "purple"), ("Re-enchantment", "green"),
          ("Soul-making", "orange"), ("Attention economy", "red"), ("Religion & theology", "brown"), ("Ethics & politics", "gray"),
          ("Psychology & psychotherapy", "yellow"), ("Ecology & design", "default")]
UNVERIFIED = "[unverified — from training data]"


def _fold(s):
    import unicodedata
    s = unicodedata.normalize("NFKD", s.lower().replace("’", "'"))
    return "".join(c for c in s if not unicodedata.combining(c))


def _tok(s):
    return re.sub(r"[^\w'\-]", "", _fold(s)).strip("'-")


def _variants(term, forms):
    out = set()
    for v in [term] + [f.strip() for f in (forms or "").split(";") if f.strip()]:
        seq = tuple(t for t in (_tok(x) for x in re.split(r"[\s,]+", v)) if t)
        if not seq:
            continue
        out.add(seq)
        last = seq[-1]
        for suf in ("s", "es", "'s"):  # plural and possessive of the last word come free
            out.add(seq[:-1] + (last + suf,))
    return out


def build_glossary(rows, themes=None):
    """Notion Glossary rows (Term, Theme, Status, Forms, Definition, Source, Verified, url) -> glossary.json for the studio and tagging."""
    themes = themes or THEMES
    terms = []
    for r in rows:
        t = (r.get("Term") or "").strip()
        if not t or r.get("Status") == "Rejected":
            continue
        src = (r.get("Source") or "").strip()
        terms.append({"term": t, "theme": r.get("Theme") or "", "forms": [f.strip() for f in (r.get("Forms") or "").split(";") if f.strip()],
                      "def": (r.get("Definition") or "").strip(), "src": src.replace(UNVERIFIED, "").strip(),
                      "verified": r.get("Verified") in (True, "__YES__", "Yes"), "status": r.get("Status") or "Suggested", "url": r.get("url") or ""})
    terms.sort(key=lambda x: x["term"].lower())
    return {"v": 1, "updatedAt": int(time.time() * 1000), "themes": [{"name": n, "color": c} for n, c in themes], "terms": terms}


def tag_data(data, G):
    """Tag glossary terms in captions data: words get th (theme index), data.themes/themeColors list every theme in glossary order,
    data.terms lists each term found with its occurrences [[first word, word count]]. Matching ignores filler words, case,
    accents and punctuation; longer terms win. Returns per-theme stats."""
    names = [t["name"] for t in G["themes"]]
    W = data["words"]
    for w in W:
        w.pop("th", None)
    idx = [i for i, w in enumerate(W) if not w.get("fl")]
    toks = [_tok(W[i]["w"]) for i in idx]
    pats = []
    for k, t in enumerate(G["terms"]):
        if t["theme"] not in names:
            continue
        for v in _variants(t["term"], ";".join(t["forms"])):
            pats.append((len(v), v, k))
    pats.sort(key=lambda p: -p[0])
    taken = [False] * len(toks)
    first = {}  # term index -> occurrences
    for n, v, k in pats:
        f0 = v[0]
        for j in range(len(toks) - n + 1):
            if toks[j] != f0 or any(taken[j:j + n]) or tuple(toks[j:j + n]) != v:
                continue
            for q in range(j, j + n):
                taken[q] = True
            a, b = idx[j], idx[j + n - 1]
            first.setdefault(k, []).append([a, b - a + 1])
    terms_out, stats = [], {}
    for k, o in sorted(first.items(), key=lambda kv: min(x[0] for x in kv[1])):
        t = G["terms"][k]; th = names.index(t["theme"]); o.sort()
        for a, n in o:
            for i in range(a, a + n):
                if not W[i].get("fl"):
                    W[i]["th"] = th; W[i]["fn"] = False
        terms_out.append({"t": t["term"], "th": th, "st": "a" if t["status"] == "Accepted" else "s", "def": t["def"], "src": t["src"],
                          "v": bool(t["verified"]), "url": t["url"], "occ": o})
        s = stats.setdefault(t["theme"], {"occurrences": 0, "terms": []})
        s["occurrences"] += len(o); s["terms"].append(t["term"])
    data["themes"] = names
    data["themeColors"] = [t["color"] for t in G["themes"]]
    data["terms"] = terms_out
    return stats


def hard_to_spell(term):
    """Names, non-English words and rare technical terms: the ones worth giving the transcriber."""
    if any(c.isupper() for c in term) or any(ord(c) > 127 for c in term):
        return True
    try:
        from wordfreq import zipf_frequency
        return min(zipf_frequency(w, "en") for w in term.split()) < 2.6
    except ImportError:
        return any(len(w) >= 11 for w in term.split())


def vocab_worthy(t):
    """A word from a studio correction that is worth giving the transcriber: letters only (no emoji or marks), written in ordinary
    or title case, and a name or a rare word. "That", "symptoms" or "💕" are not."""
    if len(t) < 3 or not re.fullmatch(r"[^\W\d_]+(?:['’-][^\W\d_]+)*", t) or not (t.islower() or t.istitle()):
        return False
    try:
        from wordfreq import zipf_frequency
        z = zipf_frequency(t.lower(), "en")
        return z < 2.6 or (t.istitle() and z < 3.2)
    except ImportError:
        return len(t) >= 11


def add_vocab(path, G):
    """Glossary terms (their names, never the listed forms: those include mishearings) go into vocabulary.txt."""
    have = {l.strip().lower() for l in open(path)} if os.path.exists(path) else set()
    add = [t["term"] for t in G["terms"] if t.get("status") != "Rejected" and hard_to_spell(t["term"]) and t["term"].lower() not in have]
    if add:
        with open(path, "a") as f:
            f.write(("" if open(path).read().endswith("\n") else "\n") + "\n".join(add) + "\n")
    return add


def note_themes(stats):
    """Themes to suggest on the note's Notion row: 4+ tagged occurrences, or 3+ spread over 2+ different terms.
    (A single passing name-drop does not make a theme.)"""
    return [th for th, s in sorted(stats.items(), key=lambda kv: -kv[1]["occurrences"])
            if s["occurrences"] >= 4 or (s["occurrences"] >= 3 and len(set(s["terms"])) >= 2)]


def cmd_publish(a):
    """Everything a run hands to Drive's Captions folder, in one step.
    Updates library.json (the Library's summary of every captions file). With --drive-dir (a Google Drive for desktop copy of
    "Voice Notes Inbox") it writes the files there and Drive syncs them as updates (the app reads files by name, newest first). Otherwise it prints a
    compact upload plan for the Drive connector: create each file, then trash the previous copy with the same name."""
    cap_dir = os.path.join(a.drive_dir, "Captions") if a.drive_dir else None
    lib_path = a.library or (os.path.join(cap_dir, "library.json") if cap_dir else os.path.join(WORK, "library.json"))
    lib = {"v": 1, "items": {}}
    if os.path.exists(lib_path):
        try: lib = json.load(open(lib_path)); lib.setdefault("items", {})
        except ValueError: pass
    files = []
    for c in a.captions:
        cap = json.load(open(c))
        aid = cap.get("audioId") or os.path.basename(os.path.dirname(os.path.abspath(c)))
        meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
        lib["items"][aid] = dict(json.loads(describe(meta)), at=int(time.time() * 1000))
        if isinstance(cap.get("data"), dict): lib["items"][aid]["themes"] = top_themes(cap["data"])
        files.append((c, f"{aid}.captions.json", describe(meta)))
    for x in a.extra or []:
        files.append((x, os.path.basename(x), None))
    listening = []
    for x in a.listening or []:  # <id>.light.m4a / .full.m4a / .deep.m4a, described from clean.json beside them
        cj = os.path.join(os.path.dirname(os.path.abspath(x)), "clean.json")
        info = json.load(open(cj)) if os.path.exists(cj) else {}
        name = os.path.basename(x)
        aid = name.split(".")[0]
        level = "off" if name == f"{aid}.m4a" else name.rsplit(".", 2)[-2]  # <id>.m4a: the plain listening copy (the studio's Original)
        listening.append((x, name, json.dumps(dict(info, level=level), separators=(",", ":"))))
        if aid in lib["items"] and info:
            lib["items"][aid]["noise"] = {"snr": info.get("snr"), "rec": info.get("rec")}
    lib["updatedAt"] = int(time.time() * 1000)
    out_lib = os.path.join(WORK, "library.json") if not cap_dir else lib_path
    os.makedirs(os.path.dirname(out_lib), exist_ok=True)
    tmp = out_lib + ".tmp"; json.dump(lib, open(tmp, "w"), ensure_ascii=False, separators=(",", ":")); os.replace(tmp, out_lib)
    if cap_dir:
        os.makedirs(cap_dir, exist_ok=True)
        for folder, group in ((cap_dir, files), (os.path.join(a.drive_dir, "Listening copies"), listening)):
            os.makedirs(folder, exist_ok=True)
            for src, name, _ in group:
                dst = os.path.join(folder, name)
                if os.path.abspath(src) != os.path.abspath(dst):
                    shutil.copyfile(src, dst + ".tmp"); os.replace(dst + ".tmp", dst)
        print(json.dumps({"written_to": cap_dir, "files": [n for _, n, _ in files] + ["library.json"], "library_items": len(lib["items"])}, indent=1))
        return
    plan = [{"name": n, "ref": ref(src), **({"description": d} if d else {})} for src, n, d in files]
    plan.append({"name": "library.json", "ref": ref(out_lib)})
    for src, n, d in listening:
        for pn, pp in split_parts(src, n):
            plan.append({"folder": "Listening copies", "name": pn, "ref": ref(pp), "description": d,
                         "mime": "audio/mp4" if pn == n else "application/octet-stream"})
    print(json.dumps({"folder": "Captions", "upload": plan,
                      "then": "create each file (its mime, else application/json or text/plain; no conversion), then trash the older files with "
                              "the same name; for a listening copy also trash older parts or whole copies of it (<name> and <name>.p*). "
                              "Descriptions are optional now that library.json carries them"}, indent=1, ensure_ascii=False))


def split_parts(src, name):
    """[(name, path)] for one upload: the file itself when it fits in a connector call, else byte parts NAME.p1ofN ... beside it
    in parts/. The studio downloads the parts and joins them back into the original file."""
    size = os.path.getsize(src)
    if size <= PART_MAX:
        return [(name, src)]
    n = -(-size // PART_MAX)
    d = os.path.join(os.path.dirname(os.path.abspath(src)), "parts")
    os.makedirs(d, exist_ok=True)
    out = []
    with open(src, "rb") as f:
        for i in range(1, n + 1):
            pn = f"{name}.p{i}of{n}"
            open(os.path.join(d, pn), "wb").write(f.read(-(-size // n)))
            out.append((pn, os.path.join(d, pn)))
    return out


def cmd_glossary(a):
    rows = json.load(open(a.rows))
    rows = rows.get("results", rows) if isinstance(rows, dict) else rows
    G = build_glossary(rows)
    json.dump(G, open(a.out, "w"), ensure_ascii=False, indent=1)
    print(json.dumps({"glossary": a.out, "terms": len(G["terms"]), "ref": ref(a.out)}, indent=1))


def cmd_tag(a):
    """Tag a captions file in place (same rev: words and indices are unchanged)."""
    G = json.load(open(a.glossary))
    cap = json.load(open(a.captions))
    stats = tag_data(cap["data"], G)
    json.dump(cap, open(a.captions, "w"), separators=(",", ":"))
    found = sorted({t["t"] for t in cap["data"]["terms"]})
    vocab_add = add_vocab(a.vocab, G) if a.vocab else []
    meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
    print(json.dumps({"captions": a.captions, "captions_ref": ref(a.captions), "description": describe(meta),
                      "terms_found": found, "themes": stats, "set_notion_themes": note_themes(stats), "vocab_added": vocab_add}, indent=1, ensure_ascii=False))


MARKS = {",": ",", ".": ".", "?": "?", "!": "!", ";": ";", ":": ":", "…": "…", "...": "…", "—": "—", "--": "—", "–": "—", "-": "-"}
_core = lambda t: re.sub(r"[^\w']+", "", t.replace("’", "'")).lower()


def _tidy_load(a):
    cap = json.load(open(a.captions)); W = cap["data"]["words"]; held = set()
    if a.edits:   # his corrected words and his own marks are left as they are
        E = read_edits(a.edits, cap); P = E.get("params") or {}
        keys = list((E.get("fixes") or {}).keys()) + list((P.get("punctAdd") or {}).keys())
        rm = cap.get("remap") or {}
        if (E.get("base") or 1) != cap.get("rev", 1):
            if not (a.remap and rm.get("from") == E.get("base")):
                sys.exit(f"edits are on rev {E.get('base')}, captions rev {cap.get('rev', 1)}: pass --remap (it maps from rev {rm.get('from')})")
            keys = [rm["map"][k] for k in keys if k in rm.get("map", {})]
        held = {int(k) for k in keys}
    return cap, W, held


def cmd_tidy(a):
    """Claude's punctuation and paragraphs for the studio (process-voice-notes 3b; VV-3, 12 Dec 2026). Writes data.tidy =
    {at, from, punct: {index: mark | ""}} for every word of the stretch but his own, and data.paras = {from, at: [index]}, merged
    with what earlier stretches wrote; the words' own trailing marks in the stretch move into the proposal, and a capital the
    prose writes in lower case, or a sentence start's capital on a word that appears in lower case elsewhere, is dropped. Same rev: the studio merges the marks once (applyTidy) as one step."""
    cap, W, held = _tidy_load(a)
    if a.show is not None:
        lo, hi = (int(a.show[0]), int(a.show[1])) if len(a.show) == 2 else (0, len(W))
        out, prev = [f"@{lo}"], None
        for i in range(lo, min(hi, len(W))):
            w = W[i]; t = w["w"].strip()
            if prev is not None and w["s"] - prev >= 1.5: out.append("‖")
            prev = w["e"]; bare = t.rstrip(".,;:!?…—-") or t
            out.append("{" + t + "}" if i in held else "[" + bare + "]" if w.get("fl") else bare)
        print(" ".join(out)); return
    text = open(a.prose).read().replace("¶", " ¶ ")
    toks = text.split(); i = None; punct, paras, first, last, said = {}, set(), None, None, {}
    for k, tok in enumerate(toks):
        if tok.startswith("@") and tok[1:].isdigit(): i = int(tok[1:]); continue
        if i is None: i = 0
        if tok == "¶": paras.add(i); continue
        if tok == "‖": continue
        if tok in MARKS or tok in ("—", "–", "--"):   # a dash standing between words belongs to the word before
            if i > 0: punct[i - 1] = MARKS.get(tok, "—")
            continue
        core = _core(tok.strip("[]{}"))
        if i >= len(W) or core != _core(W[i]["w"]):
            ctx = " ".join(x["w"].strip() for x in W[max(0, i - 4):i + 5]) if i < len(W) else "(past the last word)"
            sys.exit(f"mismatch at word {i}: the prose has {tok!r}, the captions {W[i]['w'].strip() if i < len(W) else None!r}\n  around: {ctx}")
        tail = re.search(r"(\.\.\.|--|[.,?!;:…—–-])[\"”’)\]}]*$", tok.strip("[]{}"))
        punct[i] = MARKS.get(tail.group(1), "") if tail else ""; said[i] = tok.strip("[]{}\"“‘(")
        if first is None: first = i
        last = i; i += 1
    if first is None: sys.exit("the prose holds no words")
    D = cap["data"]; T = D.get("tidy") or {}; PR = D.get("paras") or {}
    mine = {str(j): m for j, m in punct.items() if j not in held}
    old = {k: v for k, v in (T.get("punct") or {}).items() if not first <= int(k) <= last}
    lower = {(_core(w["w"])) for w in W if w["w"].strip()[:1].islower()}
    ends = {j for j, m in punct.items() if m in (".", "?", "!", "…")}
    for j in range(first, last + 1):
        if j in held: continue
        w = W[j]; t = w["w"].strip(); bare = t.rstrip(".,;:!?…—-") or t
        start = j - 1 in ends or j == first
        if bare[:1].isupper() and bare != "I" and not bare.startswith("I'") and ((start and _core(bare) in lower) or (not start and said.get(j, "")[:1].islower())):
            bare = bare[0].lower() + bare[1:]   # a capital only for the sentence: the studio capitalizes after . ? !
        if bare != t: w["w"] = w["w"].replace(t, bare)
    D["tidy"] = {"at": int(time.time() * 1000), "from": min([first] + [int(k) for k in old]), "punct": dict(sorted({**old, **mine}.items(), key=lambda kv: int(kv[0])))}
    D["paras"] = {"from": min([first] + ([PR["from"]] if "from" in PR else [])), "at": sorted({j for j in PR.get("at", []) if not first <= j <= last} | paras)}
    meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
    write_captions(os.path.dirname(os.path.abspath(a.captions)), meta, D)
    print(json.dumps({"words": last - first + 1, "from": first, "to": last, "marks": sum(1 for m in mine.values() if m), "paragraphs": len(paras),
                      "left": len([j for j in range(first, last + 1) if j in held]), "captions_ref": ref(a.captions)}, indent=1))


def cmd_set(a):
    cap = json.load(open(f"{a.dir}/captions.json"))
    meta = {k: v for k, v in cap.items() if k not in ("data", "v")}
    for kv in a.pairs:
        k, v = kv.split("=", 1)
        meta[k] = None if v in ("", "null") else v
    write_captions(a.dir, meta, cap["data"])
    print(json.dumps({"captions_ref": ref(f"{a.dir}/captions.json"), "description": describe(meta)}, indent=1))


def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("setup")
    p = sp.add_parser("prepare"); p.add_argument("audio"); p.add_argument("--id", required=True); p.add_argument("--title", required=True)
    p.add_argument("--recorded"); p.add_argument("--vocab")
    j = sp.add_parser("join"); j.add_argument("out"); j.add_argument("parts", nargs="+"); j.add_argument("--sha256")
    x = sp.add_parser("apply"); x.add_argument("dir"); x.add_argument("edits"); x.add_argument("--vocab"); x.add_argument("--render-later", action="store_true")
    r = sp.add_parser("render"); r.add_argument("dir"); r.add_argument("edits")
    f = sp.add_parser("ref"); f.add_argument("file")
    cl = sp.add_parser("clean"); cl.add_argument("dir"); cl.add_argument("audio")
    tb = sp.add_parser("thumb"); tb.add_argument("dir"); tb.add_argument("edits"); tb.add_argument("--glossary"); tb.add_argument("--out")
    rs = sp.add_parser("restore"); rs.add_argument("audio"); rs.add_argument("captions")
    dk = sp.add_parser("deck"); dk.add_argument("dir"); dk.add_argument("draft")
    md = sp.add_parser("media"); md.add_argument("dir"); md.add_argument("edits")
    st = sp.add_parser("set"); st.add_argument("dir"); st.add_argument("pairs", nargs="+")
    td = sp.add_parser("tidy"); td.add_argument("captions"); td.add_argument("prose", nargs="?"); td.add_argument("--show", nargs="*")
    td.add_argument("--edits"); td.add_argument("--remap", action="store_true")
    rt = sp.add_parser("retime"); rt.add_argument("audio"); rt.add_argument("captions")
    eg = sp.add_parser("edges"); eg.add_argument("audio"); eg.add_argument("captions")
    gl = sp.add_parser("glossary"); gl.add_argument("rows"); gl.add_argument("-o", "--out", default=os.path.join(WORK, "glossary.json"))
    tg = sp.add_parser("tag"); tg.add_argument("captions"); tg.add_argument("glossary"); tg.add_argument("--vocab")
    pb = sp.add_parser("publish"); pb.add_argument("captions", nargs="*"); pb.add_argument("--extra", nargs="*", help="other files for Captions (glossary.json, vocabulary.txt)")
    pb.add_argument("--library", help="current library.json (downloaded from Captions)")
    pb.add_argument("--listening", nargs="*", help="noise-reduced copies (<id>.light.m4a, <id>.full.m4a) for Listening copies, and <id>.m4a (a copy of listen.m4a) when it is too large for one upload"); pb.add_argument("--drive-dir", help="local Google Drive for desktop copy of Voice Notes Inbox")
    a = ap.parse_args()
    if a.cmd == "setup":
        sh(sys.executable, VC, "setup")
    elif a.cmd == "prepare":
        cmd_prepare(a)
    elif a.cmd == "join":
        cmd_join(a)
    elif a.cmd == "apply":
        cmd_apply(a)
    elif a.cmd == "render":
        cmd_render(a)
    elif a.cmd == "thumb":
        cmd_thumb(a)
    elif a.cmd == "clean":
        cmd_clean(a)
    elif a.cmd == "restore":
        cmd_restore(a)
    elif a.cmd == "tidy":
        if a.show is None and not a.prose: sys.exit("tidy: --show, or a prose file")
        cmd_tidy(a)
    elif a.cmd == "set":
        cmd_set(a)
    elif a.cmd == "deck":
        cmd_deck(a)
    elif a.cmd == "media":
        cmd_media(a)
    elif a.cmd == "retime":
        cmd_retime(a)
    elif a.cmd == "edges":
        cmd_edges(a)
    elif a.cmd == "glossary":
        cmd_glossary(a)
    elif a.cmd == "tag":
        cmd_tag(a)
    elif a.cmd == "publish":
        cmd_publish(a)
    elif a.cmd == "ref":
        print(ref(a.file))


if __name__ == "__main__":
    main()
