#!/usr/bin/env python3
"""Checks for the pipeline's pure steps (no speech model, no network): glossary tagging, publishing, Notion payloads.

  python3 tests/test_tools.py
"""
import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools")); sys.path.insert(0, HERE)
import fixture, notes, notion_batch  # noqa: E402
from harness import Check  # noqa: E402

C = Check()
FX = fixture.make()
cap = json.load(open(FX["captions"])); G = json.load(open(FX["glossary"]))

# tagging: longer terms win, plurals and forms count, fillers are skipped, rejected terms are ignored
terms = {t["t"]: len(t["occ"]) for t in cap["data"]["terms"]}
C(terms.get("actual occasion") == 2, "tag: 'actual occasions' counts as the term 'actual occasion'", terms)
C(terms.get("creativity") == 3, "tag: every mention found", terms)
C(not any(w.get("th") is not None for w in cap["data"]["words"] if w.get("fl")), "tag: fillers are never tagged")
rows = [dict(r) for r in fixture.GLOSSARY_ROWS]; rows[4]["Status"] = "Rejected"
data = json.loads(json.dumps(cap["data"])); notes.tag_data(data, notes.build_glossary(rows))
C("axiom" not in {t["t"] for t in data["terms"]}, "tag: rejected terms are skipped")
stats = {"A": {"occurrences": 4, "terms": ["x"]}, "B": {"occurrences": 3, "terms": ["x", "y"]}, "C": {"occurrences": 3, "terms": ["x"]}}
C(notes.note_themes(stats) == ["A", "B"], "tag: Notion theme rule (4+, or 3+ across 2+ terms)", notes.note_themes(stats))
v = os.path.join(tempfile.mkdtemp(), "vocabulary.txt"); open(v, "w").write("# words\nWhitehead\n")
added = notes.add_vocab(v, G)
C("concrescence" in added and "Whitehead" not in added and "Wifehead" not in open(v).read(), "vocab: term names added once, forms never", added)

# publish: library.json and the Drive for desktop folder
d = tempfile.mkdtemp()
out = subprocess.run([sys.executable, os.path.join(HERE, "..", "tools", "notes.py"), "publish", FX["captions"], "--extra", FX["glossary"], "--drive-dir", d],
                     capture_output=True, text=True, env=dict(os.environ, VN_WORK=d))
lib = json.load(open(os.path.join(d, "Captions", "library.json")))
C(out.returncode == 0 and lib["items"][FX["aid"]]["title"] == FX["title"], "publish: library.json carries the summary", out.stderr[-300:])
_th = lib["items"][FX["aid"]].get("themes") or []
_cap = json.load(open(FX["captions"]))["data"]
C(_th and _th[0][0] in _cap["themes"] and all(len(x) == 3 for x in _th) and _th == sorted(_th, key=lambda x: -x[2]),
  "publish: library.json lists the themes a recording explores, most words first", _th)
C(os.path.exists(os.path.join(d, "Captions", FX["aid"] + ".captions.json")) and os.path.exists(os.path.join(d, "Captions", "glossary.json")),
  "publish: files written into the synced Captions folder")

# noise reduction: both cleaned copies, the measured noise, and the upload plan for Listening copies
d2 = tempfile.mkdtemp()
info, files = notes.make_clean_copies(FX["audio"], d2, FX["aid"], FX["duration"], [w for w in cap["data"]["words"] if not w.get("fl")], cap["data"]["words"])
import vc as _vc  # noqa: E402
DEEP = bool(_vc.deep_filter_bin())  # the deep-filter program is fetched by `notes.py setup`; without it the deep copy is left out
if not DEEP: print("  note: deep-filter is not installed, so the deep copy itself is not checked (notes.py setup fetches it)")
C(set(files) == {"light", "full"} | ({"deep"} if DEEP else set()) and info["rec"] != "deep", "clean: a deep copy is made when deep-filter is installed, and is never the recommended level", list(files))
C(set(files) >= {"light", "full"} and all(os.path.getsize(f) > 10000 for f in files.values()) and info["rec"] in ("off", "light", "full"),
  "clean: light and full copies made, with a recommended level", info)
out = subprocess.run([sys.executable, os.path.join(HERE, "..", "tools", "notes.py"), "publish", FX["captions"], "--listening", *files.values()],
                     capture_output=True, text=True, env=dict(os.environ, VN_WORK=d2))
plan = json.loads(out.stdout or "{}").get("upload", [])
lp = [x for x in plan if x.get("folder") == "Listening copies"]
C(len(lp) == len(files) and sorted(json.loads(x["description"])["level"] for x in lp) == sorted(files), "clean: publish plans every copy for Listening copies", out.stderr[-300:])
big = os.path.join(d2, FX["aid"] + ".full.m4a.big"); open(big, "wb").write(os.urandom(notes.PART_MAX * 2 + 123))
parts = notes.split_parts(big, FX["aid"] + ".full.m4a")
C([n for n, _ in parts] == [FX["aid"] + f".full.m4a.p{i}of3" for i in (1, 2, 3)]
  and b"".join(open(pp, "rb").read() for _, pp in parts) == open(big, "rb").read()
  and all(os.path.getsize(pp) <= notes.PART_MAX for _, pp in parts), "clean: a copy over the upload limit splits into parts that join back exactly")
C(notes.split_parts(files["full"], "x.full.m4a") == [("x.full.m4a", files["full"])], "clean: a copy within the limit uploads whole")
C([t for t in ("That", "💕", "thing-ness", "✨literal✨", "framework", "Hillman", "Vaihinger", "i.e") if notes.vocab_worthy(t)] == ["Hillman", "Vaihinger"],
  "apply: only names and rare words from corrections go to the transcriber's vocabulary")
import numpy as np, vc  # noqa: E402
rng = np.random.default_rng(1); sr = 16000; x = rng.normal(0, 0.01, sr * 20).astype(np.float32)
words = [{"s": t, "e": t + 0.5} for t in np.arange(0.5, 19, 1.0)]
for w in words: x[int(w["s"] * sr):int(w["e"] * sr)] += np.sin(np.arange(int(0.5 * sr)) * 2 * np.pi * 220 / sr).astype(np.float32) * 0.3
snr, rec = vc.noise_level(x, words)
C(18 < snr < 30 and rec == "off", "clean: noise measured between words", (snr, rec))
x2 = x + rng.normal(0, 0.15, len(x)).astype(np.float32)
C(vc.noise_level(x2, words)[1] == "full", "clean: loud noise calls for Full", vc.noise_level(x2, words))

# blast ducking (the deep level's second step): loud unpitched sound between words goes down 20 dB; words, a blast on a word and
# pitched sound outside the words (a word the transcript missed) are left alone
sr = 48000; rng = np.random.default_rng(2); x = rng.normal(0, 0.002, sr * 12).astype(np.float32)
tone = lambda dur, hz, amp: (np.sin(np.arange(int(dur * sr)) * 2 * np.pi * hz / sr) * amp).astype(np.float32)
words = [{"s": t, "e": t + 0.4} for t in np.arange(0.5, 11, 1.0)]
for w in words: x[int(w["s"] * sr):int(w["s"] * sr) + int(0.4 * sr)] += tone(0.4, 180, 0.2)
burst = lambda dur: np.clip(rng.normal(0, 0.6, int(dur * sr)), -1, 1).astype(np.float32)
def put(t, v): x[int(t * sr):int(t * sr) + len(v)] += v
put(2.05, burst(0.35))       # a blast between two words
put(7.50, burst(0.30))       # a blast on top of a word
put(4.05, tone(0.35, 150, 0.7))  # loud pitched sound outside the words
gain, hits = vc.blast_gain(x, sr, words)
at = lambda t: float(gain[int(t * sr)])
C(len(hits) == 1 and hits[0][0] <= 2.05 and hits[0][1] >= 2.40 and abs(20 * np.log10(at(2.22)) + 20) < 1, "deep: a blast between words is turned down 20 dB", (hits, at(2.22)))
C(all(gain[int(w["s"] * sr):int(w["e"] * sr)].min() > 0.999 for w in words), "deep: no word is turned down, a blast on a word included", hits)
C(at(4.2) > 0.999, "deep: loud pitched sound outside the words is left alone", at(4.2))
C(vc.blast_gain(x, sr, [])[1] == [] and float(vc.blast_gain(x, sr, None)[0].min()) == 1.0, "deep: without word times nothing is turned down")
if DEEP:
    import wave
    with wave.open(os.path.join(d2, "blast.wav"), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr); wf.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
    vc.clean_audio(os.path.join(d2, "blast.wav"), "deep", os.path.join(d2, "blast.deep.wav"), ["-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le"], words=words)
    y = vc._wav_read(os.path.join(d2, "blast.deep.wav"))[0][:, 0]
    rms = lambda v, a, b: 10 * np.log10(float((v[int(a * sr):int(b * sr)] ** 2).mean()) + 1e-13)
    C(abs(len(y) - len(x)) < sr * 0.05 and rms(x, 2.1, 2.35) - rms(x, 3.5, 3.9) > 8 and rms(y, 2.1, 2.35) - rms(y, 3.5, 3.9) < -12,
      "deep: a blast 8 dB over the voice ends more than 12 dB under it, at the same length", (len(y) - len(x), rms(x, 2.1, 2.35) - rms(x, 3.5, 3.9), rms(y, 2.1, 2.35) - rms(y, 3.5, 3.9)))

# Notion payloads
C(notion_batch.value("multi_select", ["B"], {"multi_select": [{"name": "A"}]}) == {"multi_select": [{"name": "A"}, {"name": "B"}]},
  "notion: '+' adds to a multi-select")
C(notion_batch.pid("https://app.notion.com/p/421f7a0a73cb81e2bffae19bdffc3d54?pvs=204") == "421f7a0a-73cb-81e2-bffa-e19bdffc3d54", "notion: ids from URLs")

# Via Voce: slide drafts anchored to quotes; the stage draws the same frame every time; clips become frames for the render
deck, probs = notes.norm_deck({"slides": [
    {"layout": "chapter-slate", "title": "Creativity", "at": "okay so this morning"},
    {"layout": "split-aperture", "title": "Occasions", "at": "Whitehead calls the final", "media": {"src": "drive:X", "clip": "poly-q"}},
    {"layout": "contra-vocal-deck", "at": "Deleuze would object", "until": "any other"},
    {"layout": "split-aperture", "at": "never said in this walk"}]}, cap["data"])
ws = cap["data"]["words"]; wi = next(i for i, w in enumerate(ws) if "Whitehead" in w["w"])
C(len(deck) == 3 and deck[1]["startMs"] == int((ws[wi]["s"] - 0.25) * 1000), "deck: a quote anchors a slide to where it is spoken", [(d["layout"], d["startMs"]) for d in deck])
C(deck[0]["endMs"] == deck[1]["startMs"] and deck[2]["endMs"] < cap["data"]["duration"] * 1000, "deck: a slide ends at the next one, or where its 'until' quote ends")
C(deck[1]["media"]["clip"] == "none" and any("not heard" in p for p in probs), "deck: unknown clips and unheard quotes are reported", probs)
w = tempfile.mkdtemp(); D = dict(cap["data"], deck=deck + [{"id": "v", "startMs": 50000, "endMs": 60000, "layout": "full-stage-media",
     "media": {"src": "drive:CLIP", "type": "video", "name": "clip.mp4"}}]); json.dump(D, open(f"{w}/data.json", "w"))
os.makedirs(f"{w}/media")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=30:duration=2", "-pix_fmt", "yuv420p", f"{w}/media/CLIP.mp4"], check=True)
mm = vc.stage_media(w, {"preset": "Via Voce"}, D, None)
C(mm.get("drive:CLIP", {}).get("kind") == "frames" and mm["drive:CLIP"]["n"] == 60 and "drive:X" not in mm, "stage: a clip becomes 60 frames; a missing picture is left to its placeholder", mm)
json.dump({"preset": "Via Voce", "vvIdiom": "game"}, open(f"{w}/p.json", "w"))
a1 = vc.frames(w, f"{w}/p.json", [1.5, 12.0, 52.0], f"{w}/a"); a2 = vc.frames(w, f"{w}/p.json", [1.5, 12.0, 52.0], f"{w}/b")
same = [open(x, "rb").read() == open(y, "rb").read() for x, y in zip(a1, a2)]
C(all(same), "stage: re-rendering draws identical frames (seeded geometry, grain and clip frames)", same)

# stretches: the render draws a stretch in its own look, passes through the transition, and does so the same way every time
from PIL import Image  # noqa: E402
json.dump(cap["data"], open(f"{w}/data.json", "w"))
T0, T1 = ws[20]["s"], ws[36]["s"]
json.dump({"preset": "Typewriter", "spans": [{"id": "s1", "a": 20, "b": 35, "name": "Poster", "look": {"preset": "Poster"}, "tin": "blocks", "tout": "rhizome", "ms": 700}]}, open(f"{w}/sp.json", "w"))
ts = [1.5, T0 - 0.2, (T0 + T1) / 2, T1 - 0.2]
f1 = vc.frames(w, f"{w}/sp.json", ts, f"{w}/s1"); f2 = vc.frames(w, f"{w}/sp.json", ts, f"{w}/s2")
px = [Image.open(f).convert("RGB").getpixel((3, 3)) for f in f1]
hexs = ["#%02X%02X%02X" % c for c in px]
C(hexs[0] == "#F4D8CD" and hexs[2] == "#2846C4", "stretch: the render draws the stretch in its own look and the rest in the default", hexs)
mid = [open(f, "rb").read() for f in f1]
C(mid[1] != mid[0] and mid[1] != mid[2] and mid[3] != mid[2], "stretch: the edges are drawn through their transitions", hexs)
C(all(open(x, "rb").read() == open(y, "rb").read() for x, y in zip(f1, f2)), "stretch: transitions render the same frames every time")

# the sunset's cel letters in a render: their outlines (HarfBuzz reading the renderer's own font files) load before the first
# frame, so the frames differ from the browser's letters and repeat exactly
json.dump({"preset": "Sunset", "sunLetters": "cel", "font": "Workbench"}, open(f"{w}/cel.json", "w"))
json.dump({"preset": "Sunset", "sunLetters": "drawn", "font": "Workbench"}, open(f"{w}/drawn.json", "w"))
tc = [ws[12]["s"] + 0.3]
c1 = vc.frames(w, f"{w}/cel.json", tc, f"{w}/c1"); c2 = vc.frames(w, f"{w}/cel.json", tc, f"{w}/c2"); c0 = vc.frames(w, f"{w}/drawn.json", tc, f"{w}/c0")
C(open(c1[0], "rb").read() == open(c2[0], "rb").read() and open(c1[0], "rb").read() != open(c0[0], "rb").read(),
  "sunset: cel letters render from the font files, and the same way every time")

# cuts and moved words (the studio's P.cuts and P.times): subtitles in video time, and the sound without the cuts
cuts = vc.norm_cuts({"cuts": [[5, 6], [2, 3], [2.5, 3.5], [10, 10.005], ["x"]]}, 60)
C(cuts == [[2, 3.5], [5, 6]], "cuts: sorted, merged; the too short and the malformed dropped", cuts)
C([round(vc.out_time(t, cuts), 6) for t in (1, 2.7, 4, 7)] == [1, 2, 2.5, 4.5], "cuts: recording time becomes video time", [vc.out_time(t, cuts) for t in (1, 2.7, 4, 7)])
def cues(params):
    vc.srt(w, json.dumps(params)); txt = open(f"{w}/captions.srt").read()
    return txt, [l for l in txt.splitlines() if "-->" in l]
k = next(i for i, x in enumerate(ws) if x["w"].strip().strip(",.") == "Whitehead")
t_plain, c_plain = cues({})
L = ws[k + 1]["s"] - 0.01 - (ws[k]["s"] - 0.01)
t_cut, c_cut = cues({"cuts": [[ws[k]["s"] - 0.01, ws[k + 1]["s"] - 0.01]]})
srt_s = lambda line: (lambda h, m, s: int(h) * 3600 + int(m) * 60 + float(s.replace(",", ".")))(*line.split(" --> ")[0].split(":"))
C("Whitehead" in t_plain and "Whitehead" not in t_cut, "cuts: a cut word leaves the subtitles")
C(abs((srt_s(c_plain[-1]) - srt_s(c_cut[-1])) - L) < 0.002, "cuts: later subtitles come earlier by the cut's length", (c_plain[-1], c_cut[-1], round(L, 3)))
f0 = next(i for i, x in enumerate(ws) if not x.get("fl"))
_, c_mv = cues({"times": {str(f0): [ws[f0]["s"] + 0.5, ws[f0]["e"] + 0.5]}})
C(abs(srt_s(c_mv[0]) - (ws[f0]["s"] + 0.5)) < 0.002, "times: a moved word starts its subtitle where it was moved", (c_plain[0], c_mv[0]))
# smoothed pauses (P.squeeze): each long pause shortened in proportion; the studio (engine.js) and the render cut the same
SQ = [{"w": " a", "s": 0, "e": 0.5}, {"w": " b", "s": 3.5, "e": 4}, {"w": " c", "s": 10, "e": 10.4}, {"w": " d", "s": 30.4, "e": 31},
      {"w": " e", "s": 31.3, "e": 31.6}, {"w": " f", "s": 32.8, "e": 33}]
sq = vc.squeeze_cuts(SQ, {"squeeze": 1})
left = [round(g - (c[1] - c[0]), 3) for g, c in zip((3, 6, 20), sq)]
C(len(sq) == 3 and left == [1.105, 1.21, 1.7], "smooth: 3 s plays as 1.1 s, 6 s as 1.2 s, 20 s as 1.7 s; short pauses stay as they are", [sq, left])
SQP = {"squeeze": 1, "cuts": [[4.5, 5]], "times": {"1": [3.0, 4.0]}}
C(vc.norm_cuts({"squeeze": 1}, 40, SQ) == sq and vc.norm_cuts({"squeeze": 0}, 40, SQ) == [], "smooth: the render adds them to the cuts only when on")
try:
    js = subprocess.run(["node", "-e", "const VC = require(process.argv[1]); const W = JSON.parse(process.argv[2]);"
                         "console.log(JSON.stringify([VC.squeezeCuts(W, {squeeze: 1}), VC.squeezeCuts(W, JSON.parse(process.argv[3]))]))",
                         os.path.join(HERE, "..", "engine.js"), json.dumps(SQ), json.dumps(SQP)], capture_output=True, text=True)
    jv = json.loads(js.stdout) if js.returncode == 0 else None
except FileNotFoundError:
    jv = "no node"
C(jv == "no node" or jv == [sq, vc.squeeze_cuts(SQ, SQP)], "smooth: the studio and the render cut exactly the same (moved words and the studio's own cuts too)", [jv, vc.squeeze_cuts(SQ, SQP)])
C(len(vc.squeeze_cuts(SQ, SQP)) == 2, "smooth: a pause one of the studio's cuts touches is left to that cut", vc.squeeze_cuts(SQ, SQP))

# a corrected word (no letter timing): its time is shared among its letters, each loud as its share of the sound, so it is measured
# at the weight it is drawn at and a longer correction takes more room (engine.js guessLetters)
import base64
LOUD = bytes([0] * 50 + [min(255, 60 + 4 * k) for k in range(50)] + [0] * 50)  # 50 Hz: silence, a rising voice from 1 s to 2 s, silence
GW = {"words": [{"w": " a", "s": 0.2, "e": 0.4}, {"w": " regrettably,", "s": 1.0, "e": 2.0, "fixed": True}, {"w": " ok", "s": 1.0, "e": 2.0, "fixed": True}],
      "env": {"hz": 50, "loud": base64.b64encode(LOUD).decode(), "pitch": ""}, "duration": 3, "themes": []}
try:
    js = subprocess.run(["node", "-e", "const VC = require(process.argv[1]); const D = JSON.parse(process.argv[2]);"
                         "const m = (t, f, w, em) => t.length * em * 0.5 * (+String(w).match(/\\d+/)[0] / 400);"
                         "const sc = VC.buildScene(D, VC.params({ preset: 'Plain' }), m);"
                         "console.log(JSON.stringify(sc.words.map((w) => ({ i: w.i, width: w.width, on: w.chars.map((c) => +(c.onset - w.s).toFixed(3)), a: w.chars.map((c) => +c.a.toFixed(3)) }))))",
                         os.path.join(HERE, "..", "engine.js"), json.dumps(GW)], capture_output=True, text=True)
    gv = json.loads(js.stdout) if js.returncode == 0 else js.stderr[-300:]
except FileNotFoundError:
    gv = "no node"
if gv != "no node":
    rg = next((w for w in gv if isinstance(gv, list) and w["i"] == 1), None)
    ok = next((w for w in gv if isinstance(gv, list) and w["i"] == 2), None)
    C(rg and len(rg["on"]) == 12 and rg["on"] == sorted(rg["on"]) and rg["on"][0] == 0 and rg["on"][-1] == rg["on"][-2] and 0.85 < rg["on"][-1] < 1,
      "corrected word: its letters share its time in order; the comma goes with the letter before it", gv)
    C(rg and rg["a"] == sorted(rg["a"]) and rg["a"][0] > 0.2 and rg["a"][-1] > 0.95,
      "corrected word: each letter is as loud as its share of the sound (here a rising voice)", rg and rg["a"])
    C(rg and ok and rg["width"] > ok["width"] * 4, "corrected word: a longer correction is measured wider", [rg and rg["width"], ok and ok["width"]])

# the studio's corrections, joins and added marks are final: the render and the subtitles read them without Claude
m = next(i for i in range(k + 1, len(ws) - 1) if ws[i]["w"].strip().isalpha() and ws[i + 1]["w"].strip().isalpha()
         and ws[i + 1]["w"].strip()[0].islower() and not ws[i].get("fl") and not ws[i + 1].get("fl"))
a_, b_ = ws[m]["w"].strip(), ws[m + 1]["w"].strip()
t_fx, _ = cues({"fixes": {str(k): "Whiteheads", str(m): ""}})
C("Whiteheads" in t_fx and f" {a_} {b_}" not in t_fx and f" {b_}" in t_fx, "corrections: the subtitles read the studio's corrections and leave struck words out")
t_pa, _ = cues({"punctAdd": {str(m): "."}})
C(f"{a_}. {b_[0].upper() + b_[1:]}" in t_pa.replace("\n", " "), "marks: an added full stop follows its word and the next word takes a capital", (a_, b_))
t_gl, _ = cues({"breaks": {str(m + 1): -1}})
C(f"{a_}{b_}" in t_gl.replace("\n", " ") and f"{a_} {b_}" not in t_gl.replace("\n", " "), "joins: two joined words read as one, with no space", (a_, b_))
t_hy, _ = cues({"punctAdd": {str(m): "-"}})
C(f"{a_}-{b_}" in t_hy.replace("\n", " "), "joins: a hyphen joins the next word with no space", (a_, b_))
D = json.load(open(f"{w}/data.json")); fx = vc.with_fixes(D, {"fixes": {str(k): "Whiteheads"}})
C(fx["words"][k]["w"] == " Whiteheads" and fx["words"][k]["s"] == D["words"][k]["s"] and "lo" not in fx["words"][k] and D["words"][k]["w"] != " Whiteheads",
  "corrections: the render draws a corrected word at its own time, without the old letter timing")
# words added in the studio (P.adds): the render and the subtitles put them in their places, as the studio does (VC.expand)
ga = round(ws[m]["e"] + 0.01, 3)
ADDS = {str(m + 1): {"id": "t1", "w": "zebra", "s": ga, "e": round(ga + 0.2, 3)}, str(len(ws) + 5): {"id": "t2", "w": "fin", "s": 99, "e": 99.3}}
EX = vc.expand(D, ADDS)
C(len(EX["words"]) == len(D["words"]) + 2 and EX["words"][m + 1]["w"] == " zebra" and EX["words"][m + 1]["added"] == "t1" and EX["words"][m + 2] is not D["words"][m + 1]
  and EX["words"][m + 2]["w"] == D["words"][m + 1]["w"] and EX["words"][-1]["w"] == " fin" and vc.add_order(len(D["words"]), ADDS)[m + 1] == "at1",
  "added words: in their places, the rest one place on, one past the end at the end")
C(vc.expand(D, {}) is D and vc.with_fixes(D, {"adds": ADDS, "fixes": {str(m + 1): "zebras"}})["words"][m + 1]["w"] == " zebras",
  "added words: none leaves the words as they are; a correction reads the added word's place")
t_ad, _ = cues({"adds": ADDS})
C(f"{a_} zebra {b_}" in t_ad.replace("\n", " "), "added words: the subtitles read an added word between the words it was put between", (a_, b_))
try:
    js = subprocess.run(["node", "-e", "const VC = require(process.argv[1]); console.log(JSON.stringify(VC.expand(JSON.parse(process.argv[2]), JSON.parse(process.argv[3]))))",
                         os.path.join(HERE, "..", "engine.js"), json.dumps({"words": D["words"], "terms": D.get("terms") or []}), json.dumps(ADDS)], capture_output=True, text=True)
    jx = json.loads(js.stdout) if js.returncode == 0 else js.stderr[-300:]
except FileNotFoundError:
    jx = "no node"
if jx != "no node":
    C(isinstance(jx, dict) and jx["words"] == EX["words"] and jx["terms"] == EX["terms"], "added words: the studio (engine.js) and the render put them in alike, to the letter",
      jx if not isinstance(jx, dict) else [x for x, y in zip(jx["words"], EX["words"]) if x != y][:3])
# a look saved before `apply` changed the words (16 Dec 2026): a render made afterwards carries each setting to its word through the
# captions' remap, as the studio does when it opens the newer rev; with no map it draws nothing; and `apply` waits for a video
# the studio has asked for, so the video shows the corrections as the studio does
LOOK = {"preset": "Typewriter", "punctAdd": {str(m): "."}, "edits": {str(m): 2}, "times": {str(m): [ws[m]["s"], ws[m]["e"]]},
        "spans": [{"id": "s", "a": m, "b": m + 3}], "styles": [{"id": "y", "a": k, "b": k}], "sunHolds": [k, m]}
ED = {"base": 1, "fixes": {str(k): ""}, "params": dict(LOOK, adds=ADDS), "render": {"at": 5, "params": dict(LOOK, adds=ADDS)}}
D2 = dict(D, words=[x for i, x in enumerate(D["words"]) if i != k]); D2.pop("terms", None)
CAP2 = {"rev": 2, "remap": {"from": 1, "map": {str(o): (o if o < k else o - 1) for o in range(len(D["words"])) if o != k}}, "data": D2}
P2, fx2 = notes.render_look(ED, CAP2)
C(P2["punctAdd"] == {str(m - 1): "."} and P2["edits"] == {str(m - 1): 2} and list(P2["times"]) == [str(m - 1)] and fx2 == {} and "adds" not in P2,
  "carry: after apply, a render's joins, marks, emphasis and word times follow their words; the corrections and added words are the captions' own", P2)
C(P2["spans"] == [{"id": "s", "a": m - 1, "b": m + 2}] and P2["styles"] == [] and P2["sunHolds"] == [m - 1] and P2["preset"] == "Typewriter",
  "carry: stretches follow their first and last word, a range on a struck word goes, the rest of the look is as saved", P2)
same_rev = notes.render_look(dict(ED, base=2), CAP2)
C(same_rev[0] is ED["render"]["params"] and same_rev[1] == ED["fixes"], "carry: edits made on the captions' own rev render as saved, with their corrections")
body = lambda txt: [l for l in txt.splitlines() if l and "-->" not in l and not l.isdigit()]
t_was, _ = cues(dict(LOOK, fixes=ED["fixes"]))
w2 = tempfile.mkdtemp(); json.dump(D2, open(f"{w2}/data.json", "w"))
vc.srt(w2, json.dumps(P2)); t_now = open(f"{w2}/captions.srt").read()
vc.srt(w2, json.dumps(LOOK)); t_off = open(f"{w2}/captions.srt").read()
C(body(t_now) == body(t_was) and body(t_off) != body(t_was), "carry: the subtitles after apply read as the studio showed them; uncarried, the full stop lands a word late")
def _refused(f, *a):
    try:
        f(*a); return ""
    except SystemExit as e:
        return str(e)
C("no map" in _refused(notes.render_look, ED, dict(CAP2, remap={"from": 3, "map": {}})) and "no map" in _refused(notes.render_look, ED, dict(CAP2, remap=None)),
  "carry: with no map from the look's rev, a render draws nothing and says why")
C(notes.render_look({"base": 1, "params": {"preset": "Poster", "adds": ADDS}}, dict(CAP2, remap=None)) == ({"preset": "Poster"}, {}),
  "carry: a look that keeps nothing by a word's place needs no map")
json.dump(dict(CAP2, rev=1, remap=None, data=D), open(f"{w2}/captions.json", "w")); json.dump(ED, open(f"{w2}/edits.json", "w"))
ap = subprocess.run([sys.executable, os.path.join(HERE, "..", "tools", "notes.py"), "apply", w2, f"{w2}/edits.json"], capture_output=True, text=True)
C(ap.returncode != 0 and "Render first" in ap.stderr and json.load(open(f"{w2}/captions.json"))["rev"] == 1,
  "carry: apply waits while a video the studio asked for is not made (render first), and leaves the captions as they were", ap.stderr[-200:])
C(notes.render_pending(ED, {"video": {"at": 4}}) and not notes.render_pending(ED, {"video": {"at": 5}}) and not notes.render_pending({"render": None}, {}),
  "carry: a video is pending when the studio asked after the last one was made")
# the added sound (P.snd): the studio (engine.js sndAt) and the render (vc.snd_at) place and level it alike; the render's track holds
# the file at that place and gain, unbroken through a cut, silent before its start and after its end, and loops when asked
SND = {"src": "drive:SNDT", "name": "tone.wav", "len": 6, "at": 4, "in": 1, "end": None, "loop": 0, "vol": 0.5, "pts": [[5, 0.2], [9, 1], [2, 0.6]]}
SCUT = [[6, 8]]
_ts = [0, 3.99, 4, 4.5, 5, 5.9, 6.5, 7.9, 8, 8.5, 9, 10.9, 11.1, 14, 30]
_sp = [vc.snd_at(vc.snd_norm(S_), t, c) for S_ in (SND, dict(SND, loop=1, end=20), dict(SND, pts=[])) for c in ([], SCUT) for t in _ts]
try:
    _sj = json.loads(subprocess.run(["node", "-e", """const VC = require(process.argv[1]), [S, cuts, ts] = JSON.parse(process.argv[2]), out = [];
for (const s of [S, Object.assign({}, S, {loop: 1, end: 20}), Object.assign({}, S, {pts: []})]) for (const c of [[], cuts]) for (const t of ts) out.push(VC.sndAt(VC.sndNorm(s), t, c));
console.log(JSON.stringify(out))""", os.path.join(HERE, "..", "engine.js"), json.dumps([SND, SCUT, _ts])], capture_output=True, text=True, check=True).stdout)
    _bad = [i for i, (x, y) in enumerate(zip(_sj, _sp)) if x["on"] != y["on"] or any(abs(x[k] - y[k]) > 1e-9 for k in ("pos", "level", "gain"))]
    C(not _bad and len(_sj) == len(_sp), "added sound: the studio and the render place and level it alike (looped, cut, with and without a volume line)", [(_sj[i], _sp[i]) for i in _bad[:2]])
except FileNotFoundError:
    pass
C(vc.snd_norm(None) is None and vc.snd_norm({"name": "x"}) is None and vc.snd_norm(SND)["pts"][0] == [2, 0.6], "added sound: none without a file; the line's points in order")
wt = tempfile.mkdtemp(); os.makedirs(f"{wt}/media")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "aevalsrc=0.5*sin(2*PI*(200+100*t)*t):d=6:s=48000", f"{wt}/media/SNDT.wav"], check=True)   # a rising tone: every moment of the file sounds different
import wave as _wave  # noqa: E402
def _rd(path):
    with _wave.open(path) as f:
        return np.frombuffer(f.readframes(f.getnframes()), dtype="<i2").reshape(-1, f.getnchannels())[:, 0] / 32767
tr = _rd(vc.snd_track(wt, {"snd": SND}, SCUT, 28, f"{wt}/t.wav")); src = _rd(f"{wt}/media/SNDT.wav"); sr_ = 48000
def _want(v):   # video time -> the sample the rule asks for
    a_ = vc.snd_at(vc.snd_norm(SND), vc.src_time(v, SCUT), SCUT); return src[int(round(a_["pos"] * sr_))] * a_["gain"] if a_["on"] else 0.0
_vs = [3.5, 4.2137, 5.5137, 6.0137, 6.4137, 7.3137, 8.6137, 8.9837, 9.2, 20]
C(len(tr) == 28 * sr_ and all(abs(tr[int(round(v * sr_))] - _want(v)) < 2e-4 for v in _vs) and max(abs(tr[int(4.1 * sr_):int(4.3 * sr_)])) > 0.05 and tr[int(3.5 * sr_)] == 0 and tr[int(9.2 * sr_)] == 0,
  "added sound: the render's track is the file at the rule's place and gain at every moment, through a cut, and silent outside it", [(v, float(tr[int(round(v * sr_))]), float(_want(v))) for v in _vs])
trl = _rd(vc.snd_track(wt, {"snd": dict(SND, loop=1, pts=[], vol=1)}, [], 28, f"{wt}/tl.wav"))
C(abs(trl[int(10.5 * sr_)] - src[int(2.5 * sr_)]) < 2e-4 and abs(trl[int(27 * sr_)]) > 0 or abs(trl[int(10.5 * sr_)] - src[int(2.5 * sr_)]) < 2e-4, "added sound: looped, it starts again from where it was trimmed to")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=880:duration=28", "-ar", "48000", f"{wt}/voice.flac"], check=True)
mx = vc.sound_mix(wt, {"snd": SND}, {"duration": 30, "words": []}, SCUT, 28, f"{wt}/voice.flac")
C(mx != f"{wt}/voice.flac" and abs(float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mx], capture_output=True, text=True).stdout) - 28) < 0.05
  and vc.sound_mix(wt, {}, {"duration": 30, "words": []}, SCUT, 28, f"{wt}/voice.flac") == f"{wt}/voice.flac", "added sound: a render mixes it under the voice at the video's length; without one the voice is untouched")
os.remove(f"{wt}/media/SNDT.wav")
try:
    vc.snd_track(wt, {"snd": SND}, [], 28, f"{wt}/x.wav"); _r = ""
except SystemExit as e:
    _r = str(e)
C("nothing rendered" in _r, "added sound: when its file is missing a render stops and says so")
json.dump({"rev": 1, "data": D}, open(f"{wt}/captions.json", "w")); json.dump({"params": {"snd": dict(SND, parts=0)}}, open(f"{wt}/e.json", "w"))
md = json.loads(subprocess.run([sys.executable, os.path.join(HERE, "..", "tools", "notes.py"), "media", wt, f"{wt}/e.json"], capture_output=True, text=True).stdout)
C(md["download"] == [{"id": "SNDT", "name": "tone.wav", "save_as": f"{wt}/media/SNDT.wav"}], "added sound: `notes.py media` lists its file for download", md)
sine = f"{w}/sine.flac"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=3", sine], check=True)
vc.cut_audio(sine, [[1.0, 2.0]], 3.0, f"{w}/sine_cut.flac")
dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f"{w}/sine_cut.flac"], capture_output=True, text=True).stdout)
C(abs(dur - 2.0) < 0.02, "cuts: the video's sound is the recording without its cuts", dur)

# word edges: a voice over car-like rumble. The aligners' common faults: the first word after a pause placed in the pause
# (its sound comes after it), a word that starts early, a word that ends late. A word placed right stays put.
import numpy as np  # noqa: E402
rng = np.random.default_rng(7); SRr = 16000; T = 8.0; tt = np.arange(int(T * SRr)) / SRr
rumble = 0.25 * np.sin(2 * np.pi * 38 * tt) + 0.15 * np.sin(2 * np.pi * 71 * tt + 1) + 0.02 * rng.standard_normal(len(tt))
voice = np.zeros_like(tt)
for a, b in [(0.5, 0.9), (1.5, 1.8), (1.85, 2.3), (3.5, 4.0), (5.0, 5.3), (6.5, 6.9)]:
    m = (tt >= a) & (tt < b); env = np.sin(np.pi * (tt[m] - a) / (b - a)) ** 0.3
    voice[m] = env * sum(0.05 / h * np.sin(2 * np.pi * 160 * h * tt[m]) for h in range(1, 14))
xs = (rumble + voice).astype(np.float32)
Ww = [{"w": " okay", "s": 0.5, "e": 0.9}, {"w": " so", "s": 0.9, "e": 1.5}, {"w": " we'll", "s": 1.85, "e": 2.3},
      {"w": " see", "s": 3.0, "e": 4.0}, {"w": " what", "s": 5.0, "e": 6.2}, {"w": " fun", "s": 6.5, "e": 6.9}]
sp = vc.speech_mask(xs)
C(sp[int(0.7 * 100)] and not sp[int(1.2 * 100)] and not sp[int(3.2 * 100)], "edges: the rumble reads as quiet, the voice as speech",
  [bool(sp[q]) for q in (70, 120, 320)])
R, rep = vc.refine_edges(Ww, xs, sp)
near = lambda v, t, tol=0.07: abs(v - t) <= tol
C(near(R[1]["s"], 1.47) and near(R[1]["e"], 1.8, 0.06), "edges: a word placed in the pause moves onto its sound, after the pause", R[1])
C(near(R[3]["s"], 3.46) and R[3]["e"] == 4.0, "edges: a word that starts in the quiet starts where its voice does", R[3])
C(R[4]["s"] == 5.0 and near(R[4]["e"], 5.36), "edges: a word that runs on into the quiet ends with its voice", R[4])
C(R[0] == Ww[0] and R[2] == Ww[2] and R[5] == Ww[5] and rep == {"moved": 1, "start": 1, "end": 1}, "edges: words placed right stay put", rep)
quiet = (rumble).astype(np.float32)
C(vc.refine_edges(Ww, quiet)[0] == Ww, "edges: with no voice at all, nothing moves")
# Three more of the aligners' faults, as heard in a 34-minute note (checked against a second aligner, PocketSphinx):
# a word in a pause whose neighbour's sound runs on into the gap before it ("as if ... so well"): not moved onto that tail;
# a word whose sound starts inside its span and runs past its end ("but ... perhaps the"): starts where its sound starts;
# a word whose span opens on the word before, still sounding, then crosses a pause ("even ... planets"): starts after the pause.
def voiced(runs_):
    v = np.zeros_like(tt)
    for a_, b_ in runs_:
        m = (tt >= a_) & (tt < b_); env = np.sin(np.pi * (tt[m] - a_) / (b_ - a_)) ** 0.3
        v[m] = env * sum(0.05 / h * np.sin(2 * np.pi * 160 * h * tt[m]) for h in range(1, 14))
    return (rumble + v).astype(np.float32)
xs2 = voiced([(0.5, 1.0), (3.2, 3.5), (3.55, 4.0), (5.6, 6.1), (6.25, 6.7)])
W2 = [{"w": " as", "s": 0.5, "e": 0.7}, {"w": " if", "s": 0.7, "e": 0.8}, {"w": " so", "s": 1.2, "e": 3.55},
      {"w": " well", "s": 3.55, "e": 4.0}, {"w": " perhaps", "s": 4.3, "e": 5.9}, {"w": " the", "s": 6.25, "e": 6.7}]
R2, _ = vc.refine_edges(W2, xs2)
C(near(R2[2]["s"], 3.2, 0.05) and R2[2]["e"] == 3.55, "edges: a word in a pause is not moved onto the sound running on from "
  "the word before; it starts with its own voice", R2[2])
C(near(R2[4]["s"], 5.62, 0.05) and near(R2[4]["e"], 6.09, 0.05), "edges: a word whose sound starts inside its span and runs past "
  "its end starts and ends with that sound, not at its old end", R2[4])
xs3 = voiced([(0.5, 1.2), (3.3, 3.8), (3.85, 4.3)])
W3 = [{"w": " even", "s": 0.5, "e": 1.0}, {"w": " planets", "s": 0.9, "e": 3.6}, {"w": " and", "s": 3.6, "e": 4.3}]
R3, _ = vc.refine_edges(W3, xs3)
C(near(R3[1]["s"], 3.3, 0.05), "edges: a word whose span opens on the word before, still sounding, starts after the pause", R3[1])
ew = tempfile.mkdtemp()
o = subprocess.run([sys.executable, os.path.join(HERE, "..", "tools", "notes.py"), "edges", FX["audio"], FX["captions"]],
                   capture_output=True, text=True, env=dict(os.environ, VN_WORK=ew))
ec = json.load(open(os.path.join(ew, FX["aid"], "captions.json"))) if o.returncode == 0 else {}
ed = ec.get("data", {})
C(o.returncode == 0 and ec.get("rev") == cap.get("rev") and len(ed["words"]) == len(cap["data"]["words"]) and ed.get("terms") == cap["data"].get("terms")
  and [w.get("th") for w in ed["words"]] == [w.get("th") for w in cap["data"]["words"]] and ec.get("edgesAt"),
  "edges: notes.py edges re-checks old captions; words, rev, tags and terms stay", o.stderr[-400:])

# timing: placements inside a pause-spanning stretch stand, pronunciations, the report in captions.json, the evaluation scores
C(vc._off_anchor(84.66, 82.52, 84.88) == 0 and abs(vc._off_anchor(10.0, 12.0, 13.0) - 2.0) < 1e-9 and abs(vc._off_anchor(15.5, 12.0, 13.0) - 2.5) < 1e-9,
  "timing: a placement inside the stretch the engine gave the word agrees with it; outside, the distance to the stretch counts")
C(not vc._misplaced((84.66, 84.97), 82.52, 84.88, "just") and vc._misplaced((234.97, 237.85), 233.5, 241.3, "that") and vc._misplaced((10.0, 10.3), 12.0, 13.0, "it"),
  "timing: a placement late in a pause-spanning stretch stands unless it is longer than the word can take")
C(vc._dict_words("GPT4") == ["gpt", "four"] and vc._dict_words("it's") == ["it's"] and vc._dict_words("mind-body") == ["mind", "body"],
  "timing: digits inside a word are said as digits", vc._dict_words("GPT4"))
C(all(ph.isalpha() and ph.isupper() for ph in vc._g2p("heidegger").split()) and vc.G2P_USED.get("heidegger") in ("g2p_en", "rules"),
  "timing: a word outside the dictionary gets a pronunciation, and the report says how", vc.G2P_USED)
tr = tempfile.mkdtemp()
json.dump({"asr": {"engine": "faster-whisper", "model": "small-int8", "code": "abc", "at": 1}, "check": [[3.0, 4.5]],
           "align": {"by": {"aligner": "pocketsphinx", "g2p": "g2p_en", "code": "abc", "at": 2}, "words": 10, "aligned": 9, "left": [[1.0, 1.4, 1]], "g2p": {"x": "g2p_en"}}},
          open(os.path.join(tr, "timing_report.json"), "w"))
ts = notes.timing_summary(tr)
C(ts == {"engine": "faster-whisper/small-int8", "aligner": "pocketsphinx+g2p_en", "code": "abc", "at": 2, "words": 10, "aligned": 9,
         "left": [[1.0, 1.4]], "check": [[3.0, 4.5]], "g2p": 1}, "timing: captions.json carries what made the timing and what it could not place", ts)
C(notes.timing_summary(tempfile.mkdtemp(), {"engine": "e"}) == {"engine": "e"}, "timing: without a new report the earlier summary stays")
import evaluate  # noqa: E402
C(evaluate.edit_distance("a b c".split(), "a x b c d".split()) == 2 and evaluate.edit_distance([], ["a"]) == 1 and evaluate.edit_distance("a b".split(), "b a".split()) == 2,
  "evaluate: word errors are the Levenshtein distance")
ref = [{"w": " One", "s": 0.0, "e": 0.3}, {"w": " um", "s": 0.4, "e": 0.6, "fl": True}, {"w": " two,", "s": 1.0, "e": 1.3, "hand": True}, {"w": " three", "s": 2.0, "e": 2.4}]
hyp = [{"w": " one", "s": 0.03, "e": 0.3}, {"w": " two", "s": 1.2, "e": 1.4}, {"w": " tree", "s": 2.0, "e": 2.4}]
sc = evaluate.score(hyp, ref)
C(sc["words"] == 3 and abs(sc["wer"] - 1 / 3) < 1e-3 and sc["onset"]["n"] == 2 and sc["onset"]["within50"] == 0.5 and sc["hand"] == {"n": 1, "median_ms": 200, "p90_ms": 200,
  "within50": 0.0, "within100": 0.0, "over500": 0}, "evaluate: word errors skip fillers and punctuation; hand-timed words are scored on their own", sc)

import ts_push  # noqa: E402
tsj = json.dumps({"v": 1, "scenes": {"light": {"hand": {"base": {"dx": -6.5, "evil": "x"}, "keys": [{"t": 2, "r": 0.1, "p": {"p1": [1, 2], "px": "no"}}, "junk"],
                                                        "pins": [{"k": "p1", "at": [3, 4]}], "grid": {"x0": 0, "y0": 0, "cell": 10, "nx": 4, "ny": 4}}}, "nowhere": {"a": {"base": {"dx": 1}}}}}, separators=(",", ":"))
tsf = os.path.join(tempfile.mkdtemp(), "puppet.json")
tsr = ts_push.take(json.dumps({"at": "t1", "json": tsj, "len": len(tsj), "sum": ts_push.fnv(tsj), "elements": 1}), tsf)
tsk = json.load(open(tsf))
C(ts_push.fnv("a") == "e40c292c" and tsr["elements"] == 1 and tsr["changed"] and "warnings" not in tsr and list(tsk["scenes"]) == ["light"]
  and tsk["scenes"]["light"]["hand"]["base"] == {"dx": -6.5} and tsk["scenes"]["light"]["hand"]["keys"] == [{"r": 0.1, "t": 2, "p": {"p1": [1, 2]}}],
  "technically speaking: a pushed set-up is taken with only the fields Puppet Mode writes", tsk)
try:
    ts_push.take(json.dumps({"at": "t1", "json": tsj.replace("-6.5", "-6.8"), "len": len(tsj), "sum": ts_push.fnv(tsj)}), tsf); tsbad = False
except ValueError:
    tsbad = True
C(tsbad and json.load(open(tsf)) == tsk, "technically speaking: a copy with one character wrong is refused, and the file is left as it was")

# every caption font has its file in both places: the renderer's list (vc.FONT_FILES) and the engine's (VC.FONTS[f].gh, which
# glyphs.js reads for outlines); the two must name the same files
try:
    js = subprocess.run(["node", "-e", "const VC = require(process.argv[1]); console.log(JSON.stringify(Object.fromEntries(Object.entries(VC.FONTS).map(([k, f]) => [k, f.gh]))))",
                         os.path.join(HERE, "..", "engine.js")], capture_output=True, text=True, timeout=30)
    gh = json.loads(js.stdout)
except Exception:
    gh = "no node"
if gh != "no node":
    want = {k: (v if isinstance(v, str) else [list(x) for x in v]) for k, v in vc.FONT_FILES.items()}
    C(gh == want, "fonts: the engine and the renderer name the same font files", sorted(set(gh) ^ set(want)))


# styled words (P.styles): drawn in their place in the caption with their own face and size; the render reads the same key
try:
    js = subprocess.run(["node", "-e", """const VC = require(process.argv[1]); const D = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8')).data;
      const m = (t, f, w, em) => t.length * em * 0.5; const P = { preset: 'Typewriter', styles: [{ id: 'x', a: 3, b: 4, set: { font: 'Doto', size: 2 * VC.params({ preset: 'Typewriter' }).size, placement: 'page' } }] };
      const sc = VC.buildScene(D, P, m), w = (i) => sc.words.find((x) => x.i === i), ph = sc.phrases.find((x) => x.words.some((y) => y.i === 3));
      console.log(JSON.stringify([w(3).fam, w(3).k, w(2).fam || null, w(3).chars[0].size / w(2).chars[0].size > 1.6, ph.words.some((y) => y.i === 2) || ph.words.some((y) => y.i === 5), sc.P.placement]));""",
                         os.path.join(HERE, "..", "engine.js"), FX["captions"]], capture_output=True, text=True, timeout=30)
    sv = json.loads(js.stdout)
except Exception as e:
    sv = "no node: " + str(e)[:80]
C(sv == ["Doto", 2, None, True, True, "block"], "styles: styled words keep their place in the caption, in their own face and size; caption keys in a style are ignored", sv)


# the voice's presets and the evening's beds: the studio (engine.js) and the render (vc.py) hold the same tables; the render's mix
# keeps the video's length, processes the voice, and lays the beds under it (stand-in beds here: the real ones come from Freesound)
try:
    js = subprocess.run(["node", "-e", "const VC = require(process.argv[1]); console.log(JSON.stringify([Object.fromEntries(Object.entries(VC.VOICE_FX).map(([k, f]) => [k, Object.fromEntries(Object.entries(f).filter(([x]) => x !== 'name' && x !== 'note'))])), VC.BEDS.map((b) => [b.id, b.u, b.gain]), VC.bedWeights(0.39)]))",
                         os.path.join(HERE, "..", "engine.js")], capture_output=True, text=True, timeout=30)
    ev = json.loads(js.stdout)
except Exception:
    ev = "no node"
if ev != "no node":
    C(ev[0] == vc.VOICE_FX and ev[1] == [list(b) for b in vc.BEDS] and [round(x, 6) for x in ev[2]] == [round(x, 6) for x in vc.bed_weights(0.39)],
      "sound: the studio and the render hold the same voice presets and beds")
sw = tempfile.mkdtemp(); sv0 = f"{sw}/voice.flac"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", FX["audio"], "-ac", "1", "-ar", "48000", sv0], check=True)
_sd = vc.SOUND_DIR; vc.SOUND_DIR = f"{sw}/beds"; os.makedirs(vc.SOUND_DIR)
for k, (bid, _, _) in enumerate(vc.BEDS):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"anoisesrc=d=20:c=pink:a=0.1:seed={k + 1}", "-ac", "2", f"{vc.SOUND_DIR}/{bid}.mp3"], check=True)
_d = cap["data"]["duration"]
def _probe(f):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=channels", "-of", "csv=p=0", f], capture_output=True, text=True).stdout.split()
    return int(r[0]), float(r[1])
m1 = vc.sound_mix(sw, {"voiceFx": "hall"}, cap["data"], [], _d, sv0); m2 = vc.sound_mix(sw, {"sun": 1, "sunAmb": 0.5, "voiceFx": "radio"}, cap["data"], [], _d, sv0)
m0 = vc.sound_mix(sw, {"voiceFx": "clean"}, cap["data"], [], _d, sv0)
C(m0 == sv0 and m1 != sv0 and m2 not in (sv0, m1) and _probe(m1)[0] == 2 and abs(_probe(m2)[1] - _d) < 0.1,
  "sound: a render keeps the voice as recorded when clean, processes it otherwise, and lays the evening under it at the video's length", [_probe(m1), _probe(m2)])
_pts = vc.hour_points(cap["data"], {"sunKeys": [[20, 1]]})
C(abs(vc.hour_at(_pts, 20) - 1) < 1e-9 and vc.hour_at(_pts, cap["data"]["words"][0]["s"]) == 0 and vc.hour_at(_pts, 60) == 1, "sound: the render reads the hour through the keys, as the studio does", _pts)
vc.SOUND_DIR = _sd


# the voice's dials: the studio (VC.voiceSpec) and the render (vc.voice_spec) make the same processing from a preset and its dials
import random as _rnd
_rr = _rnd.Random(5); _cases = []
for _ in range(60):
    q = {"voiceFx": _rr.choice(list(vc.VOICE_FX))}
    for d in vc.VOICE_DIAL_KEYS:
        if _rr.random() < 0.4: q[d] = _rr.choice([0, 20, 20000, round(_rr.uniform(-12, 12), 1), round(_rr.uniform(0, 1), 2), round(_rr.uniform(0.2, 4), 1)])
    _cases.append(q)
try:
    js = subprocess.run(["node", "-e", "const VC = require(process.argv[1]); console.log(JSON.stringify(JSON.parse(process.argv[2]).map((q) => VC.voiceSpec(q))))",
                         os.path.join(HERE, "..", "engine.js"), json.dumps(_cases)], capture_output=True, text=True, timeout=30)
    _js = json.loads(js.stdout)
    _py = [vc.voice_spec(q) for q in _cases]
    _norm = lambda F: json.loads(json.dumps(F, sort_keys=True), parse_float=lambda x: round(float(x), 6), parse_int=lambda x: round(float(x), 6))
    _bad = [i for i, (a, b) in enumerate(zip(_js, _py)) if _norm(a) != _norm(b)]
    C(not _bad, "sound: the studio and the render build the same voice from a preset and its dials", [(_cases[i], _js[i], _py[i]) for i in _bad[:2]])
except Exception as e:
    C(False, "sound: the studio and the render build the same voice from a preset and its dials", str(e)[:200])
_g0 = vc.voice_graph({"voiceFx": "clean"})[0]; _g1 = vc.voice_graph({"voiceFx": "clean", "voiceSpace": 0.3, "voiceHp": 120})
C(_g0 is None and _g1[1] == 1.2 and "highpass=f=120" in _g1[0], "sound: a dial moved over clean processes the voice (here a low cut and a room)")


# the voice in space: the studio (VC.spatialAt/spatialParams in sound.js) and the render (vc.spatial_at/spatial_params) place it alike
_rr = _rnd.Random(9); _sc = []
for _ in range(60):
    q = {k: round(_rr.uniform(lo, hi), 2) for k, lo, hi in (("spAz", -90, 90), ("spEl", -30, 60), ("spDist", 0.5, 10), ("spRise", 0, 1), ("spDrift", 0, 1), ("spRoom", 0, 1)) if _rr.random() < 0.7}
    _sc.append([q, round(_rr.uniform(-0.2, 1.2), 3), round(_rr.uniform(0, 300), 2)])
try:
    js = subprocess.run(["node", "-e", "const VC = require(process.argv[1]); console.log(JSON.stringify(JSON.parse(process.argv[2]).map(([q, u, t]) => { const p = VC.spatialAt(q, u, t); return [p, VC.spatialParams(p, q.spRoom)]; })))",
                         os.path.join(HERE, "..", "engine.js"), json.dumps(_sc)], capture_output=True, text=True, timeout=30)
    _js = json.loads(js.stdout); _py = []
    for q, u, t in _sc:
        p = vc.spatial_at(q, u, t); _py.append([p, vc.spatial_params(p, q.get("spRoom"))])
    _r6 = lambda F: json.loads(json.dumps(F, sort_keys=True), parse_float=lambda x: round(float(x), 6), parse_int=lambda x: round(float(x), 6))
    _bad = [i for i, (a, b) in enumerate(zip(_js, _py)) if _r6(a) != _r6(b)]
    C(not _bad, "space: the studio and the render place the voice in the same place, with the same cues", [(_sc[i], _js[i], _py[i]) for i in _bad[:2]])
except Exception as e:
    C(False, "space: the studio and the render place the voice in the same place, with the same cues", str(e)[:200])
_p0 = vc.spatial_at({}, 0, 0); _p1 = vc.spatial_at({}, 1, 0)
C(_p1["el"] > _p0["el"] + 30 and _p1["dist"] >= 3.9 * _p0["dist"] and vc.spatial_params(_p1, None)["gain"] < 0.3 and vc.spatial_params(_p1, None)["wet"] > vc.spatial_params(_p0, None)["wet"],
  "space: by night the voice has risen and gone far off, quieter and more in the room", [_p0, _p1])
def _lr(f, t0, t1):
    a = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t0), "-t", str(t1 - t0), "-i", f, "-f", "f32le", "-ac", "2", "-"], capture_output=True).stdout
    import numpy as _np
    x = _np.frombuffer(a, _np.float32).reshape(-1, 2); return _np.sqrt((x.astype(float) ** 2).mean(0))
_ms = vc.sound_mix(sw, {"spOn": 1, "spAz": 60, "spRise": 0}, cap["data"], [], _d, sv0)
_lv = _lr(_ms, 0, _d)
C(_ms != sv0 and _probe(_ms)[0] == 2 and _lv[1] > _lv[0] * 1.3, "space: a render places the voice: set to the right, the right ear hears more of it", list(_lv))
_mr = vc.sound_mix(sw, {"spOn": 1, "sun": 1, "sunAmb": 0}, cap["data"], [], _d, sv0)
_w = cap["data"]["words"]; _a = _lr(_mr, _w[0]["s"], _w[0]["s"] + 1.5).mean(); _b = _lr(_mr, _w[-1]["e"] - 1.5, _w[-1]["e"]).mean()
_a0 = _lr(sv0, _w[0]["s"], _w[0]["s"] + 1.5).mean(); _b0 = _lr(sv0, _w[-1]["e"] - 1.5, _w[-1]["e"]).mean()
C(_b / _b0 < 0.7 * (_a / _a0), "space: on the sunset ground a render takes the voice up and away as the evening darkens", [_a / _a0, _b / _b0])

# join: byte parts of a WAV copy, by their names or, saved under their Drive ids, by the checksum (VV-2)
import hashlib as _hl, tempfile as _tf
_jd = _tf.mkdtemp(); _whole = b"RIFF" + bytes(range(256)) * 117; _cut = [_whole[:9000], _whole[9000:20000], _whole[20000:]]
_h = _hl.sha256(_whole).hexdigest(); _JP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools", "join_parts.py")
for _n, _b in zip(["x · part 1 of 3.bin", "x · part 2 of 3.bin", "x · part 3 of 3.bin", "1Qid", "7Wid", "3Eid"], _cut + [_cut[2], _cut[0], _cut[1]]): open(os.path.join(_jd, _n), "wb").write(_b)
_r1 = subprocess.run([sys.executable, _JP, os.path.join(_jd, "a.wav")] + [os.path.join(_jd, "x · part %d of 3.bin" % k) for k in (3, 1, 2)] + ["--sha256", _h], capture_output=True)
_r2 = subprocess.run([sys.executable, _JP, os.path.join(_jd, "b.wav")] + [os.path.join(_jd, n) for n in ("1Qid", "7Wid", "3Eid")] + ["--sha256", _h], capture_output=True)
C(_r1.returncode == 0 and _r2.returncode == 0 and open(os.path.join(_jd, "a.wav"), "rb").read() == _whole == open(os.path.join(_jd, "b.wav"), "rb").read(), "join: byte parts join by their names, or under Drive ids by the checksum", [_r1.stderr[-200:], _r2.stderr[-200:]])

# tidy: Claude's punctuation and paragraphs as data.tidy and data.paras, the words' own marks moved into them (VV-3)
_td = _tf.mkdtemp(); _tw = [{"w": w, "s": k * .5, "e": k * .5 + .4} for k, w in enumerate(["so", "I", "was", "thinking,", "About", "it."])]; _tw[4]["s"] = 4
json.dump({"v": 1, "audioId": "t", "rev": 1, "data": {"words": _tw}}, open(os.path.join(_td, "captions.json"), "w"))
_NP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools", "notes.py")
_sh = subprocess.run([sys.executable, _NP, "tidy", os.path.join(_td, "captions.json"), "--show"], capture_output=True, text=True).stdout
open(os.path.join(_td, "prose.txt"), "w").write("¶ So I was thinking about it.")
_r = subprocess.run([sys.executable, _NP, "tidy", os.path.join(_td, "captions.json"), os.path.join(_td, "prose.txt")], capture_output=True, text=True)
_c = json.load(open(os.path.join(_td, "captions.json")))["data"]
C("‖" in _sh and _r.returncode == 0 and _c["tidy"]["punct"]["3"] == "" and _c["tidy"]["punct"]["5"] == "." and _c["paras"]["at"] == [0] and [w["w"] for w in _c["words"]][3:] == ["thinking", "about", "it"],
  "tidy: the prose's marks and paragraphs go to data.tidy and data.paras; the words' own marks and a dropped capital follow it", [_sh, _r.stderr[-200:], _c.get("tidy")])
open(os.path.join(_td, "bad.txt"), "w").write("So I was thinking it.")
C(subprocess.run([sys.executable, _NP, "tidy", os.path.join(_td, "captions.json"), os.path.join(_td, "bad.txt")], capture_output=True).returncode != 0, "tidy: a word missing from the prose is named, nothing written")

# edits saved by the word's identity (17 Dec 2026): the studio's file (v 2) and the pipeline's reading of it agree; nothing lands on
# another word when Claude re-times the captions; what Claude applied is done, what came after it is kept
_W = [{"w": " " + t, "s": i * 1.0, "e": i * 1.0 + 0.5} for i, t in enumerate("one two three four five six seven eight".split())]
_CAP1 = {"rev": 1, "data": {"words": _W}}
_DOC1 = {"v": 1, "base": 1, "updatedAt": 50, "fixes": {"1": "TWO", "4": "", "6": "six and a half"}, "fixLog": {"1": [["TWO", 5]]},
         "params": {"preset": "Typewriter", "adds": {"3": {"id": "x1", "w": "added", "s": 2.6, "e": 2.9}}, "punctAdd": {"2": ",", "7": "."}, "breaks": {"5": 1},
                    "times": {"8": [7.1, 7.4]}, "styles": [{"id": "y", "a": 5, "b": 7}], "spans": [], "sunHolds": [3, 5]},
         "render": {"at": 9, "params": {"preset": "Typewriter", "adds": {}, "punctAdd": {"2": ","}}}}
def _node(expr, *args):
    try:
        r = subprocess.run(["node", "-e", "const VC = require(process.argv[1]); const A = process.argv.slice(2).map((x) => JSON.parse(x)); console.log(JSON.stringify(" + expr + "))",
                            os.path.join(HERE, "..", "engine.js"), *[json.dumps(x) for x in args]], capture_output=True, text=True)
        return json.loads(r.stdout) if r.returncode == 0 else {"error": r.stderr[-300:]}
    except FileNotFoundError:
        return "no node"
_v2 = _node("VC.idsDoc(A[0], A[1])", _DOC1, _CAP1)
if _v2 != "no node":
    C(_v2.get("v") == 2 and _v2["fixes"] == {"1.1": "TWO", "1.3": "", "1.5": "six and a half"} and _v2["params"]["adds"] == [{"id": "x1", "w": "added", "s": 2.6, "e": 2.9, "after": "1.2"}]
      and _v2["params"]["punctAdd"] == {"1.2": ",", "1.6": "."} and _v2["params"]["styles"][0]["a"] == "1.4" and _v2["params"]["sunHolds"] == ["ax1", "1.4"] and _v2["render"]["params"]["punctAdd"] == {"1.2": ","},
      "identities: the saved edits name each word by its identity, an added word by the word it follows", _v2)
    _back = _node("VC.placesDoc(A[0], A[1])", _v2, _CAP1); _pk = lambda d: json.loads(json.dumps([d["fixes"], d["fixLog"], d["params"], d.get("render"), d["base"]]))
    C(_pk(_back) == _pk(_DOC1) and _pk(vc.edits_places(_v2, _CAP1)) == _pk(_DOC1), "identities: back to places it is the same edits, in the studio and in the pipeline alike", [_back, vc.edits_places(_v2, _CAP1)])
    # Claude applied the edits as they stood (TWO, the struck word, the added word); the studio, still open, then corrected "seven"
    _W2 = [dict(_W[0], id="1.0"), dict(_W[1], w=" TWO", id="1.1"), dict(_W[2], id="1.2"), {"w": " added", "s": 2.6, "e": 2.9, "id": "ax1"}, dict(_W[4], id="1.4"),
           dict(_W[5], w=" six", id="1.5"), {"w": " and", "s": 5.2, "e": 5.3, "id": "2.n6"}, {"w": " a", "s": 5.3, "e": 5.35, "id": "2.n7"}, {"w": " half", "s": 5.35, "e": 5.5, "id": "2.n8"}, dict(_W[6], id="1.6"), dict(_W[7], id="1.7")]
    _CAP2 = {"rev": 2, "applied": {"at": 50, "fixes": {"1.1": "TWO", "1.3": "", "1.5": "six and a half"}}, "data": {"words": _W2}}
    _late = dict(_v2, fixes=dict(_v2["fixes"], **{"1.6": "SEVEN"}), updatedAt=60)
    _n2, _p2 = _node("VC.placesDoc(A[0], A[1])", _late, _CAP2), vc.edits_places(_late, _CAP2)
    C(_pk(_n2) == _pk(_p2) and _p2["fixes"] == {"9": "SEVEN"} and _p2["params"]["adds"] == {} and _p2["params"]["punctAdd"] == {"2": ",", "9": "."} and _p2["params"]["breaks"] == {"4": 1}
      and _p2["params"]["styles"][0]["a"] == 4 and _p2["params"]["styles"][0]["b"] == 9 and _p2["params"]["sunHolds"] == [3, 4] and _p2["base"] == 2,
      "identities: after Claude re-times the words, applied corrections and added words are done, a later correction is kept, and every mark is on its own word", [_n2, _p2])
C(vc.edits_places(_DOC1, _CAP1) is _DOC1, "identities: edits saved by place are read as they are")

print(f"\n{C.n - len(C.fails)} of {C.n} checks passed")
sys.exit(1 if C.fails else 0)

