#!/usr/bin/env python3
"""Measure the pipeline on recordings kept outside the repo, so a change to the engine, the aligner or the vocabulary is
judged by numbers. The set lives in the folder EVAL_DIR names (a private Drive folder, or anywhere on disk); nothing in it
belongs in the repo, and nothing this prints contains transcript text.

  evaluate.py add CAPTIONS.json AUDIO [--edits EDITS.json] [--name NAME]
        add a recording to the set. Its reference is the captions as the studio shows them: corrected words (edits "fixes")
        are the text to match, and words moved by hand (params "times") are the only timing known to be right.
  evaluate.py run [--label TEXT] [--only NAME] [--keep DIR]
        process every recording from scratch (VC_ENGINE picks the engine), score it, and append the result to
        EVAL_DIR/history.jsonl. EVAL_DIR/vocabulary.txt, when present, is given to the transcriber.
  evaluate.py compare A.json B.json
        word and timing differences between two versions of one recording (captions.json, data.json or words.json).

Scores: wer = word errors against the reference text (fillers left out, case and punctuation ignored); onset = how far word
starts lie from the reference (median, share within 50 and 100 ms, words over 0.5 s off); hand = the same over the words
timed by hand. Onset against words nobody checked measures agreement with the stored captions, not accuracy.
"""
import argparse, difflib, json, os, shutil, subprocess, sys, tempfile, time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import vc  # noqa: E402


def eval_dir():
    d = os.environ.get("EVAL_DIR")
    if not d:
        sys.exit("set EVAL_DIR to the folder that holds the evaluation set (outside the repo)")
    os.makedirs(d, exist_ok=True)
    return d


def load_words(path):
    J = json.load(open(path))
    return (J.get("data") or J)["words"]


def _text(words):
    return [t for t in (vc._norm(w.get("w") or "") for w in words if not w.get("fl")) if t]


def edit_distance(a, b):
    """Word-level Levenshtein distance (substitutions, deletions and insertions each count one)."""
    ids = {}
    A = np.array([ids.setdefault(t, len(ids)) for t in a], dtype=np.int64)
    B = np.array([ids.setdefault(t, len(ids)) for t in b], dtype=np.int64)
    ar = np.arange(len(B) + 1)
    row = ar.copy()
    for i, t in enumerate(A, 1):
        new = np.empty_like(row)
        new[0] = i
        new[1:] = np.minimum(row[:-1] + (B != t), row[1:] + 1)
        row = np.minimum.accumulate(new - ar) + ar  # insertions: a running minimum along the row
    return int(row[-1])


def _stats(err):
    if not err:
        return None
    e = np.array(err)
    return {"n": len(err), "median_ms": round(float(np.median(e)) * 1000), "p90_ms": round(float(np.percentile(e, 90)) * 1000),
            "within50": round(float((e <= 0.05).mean()), 3), "within100": round(float((e <= 0.1).mean()), 3), "over500": int((e > 0.5).sum())}


def score(hyp, ref):
    """Scores of the words HYP against the reference words REF (see the module docstring)."""
    rt, ht = _text(ref), _text(hyp)
    out = {"words": len(rt), "wer": round(edit_distance(rt, ht) / max(len(rt), 1), 4)}
    sm = difflib.SequenceMatcher(a=[vc._norm(w["w"]) for w in ref], b=[vc._norm(w["w"]) for w in hyp], autojunk=False)
    pairs = [(ref[i + q], hyp[j + q]) for i, j, n in sm.get_matching_blocks() for q in range(n)]
    out["onset"] = _stats([abs(h["s"] - r["s"]) for r, h in pairs])
    out["hand"] = _stats([abs(h["s"] - r["s"]) for r, h in pairs if r.get("hand")])
    return out


def cmd_add(a):
    cap = json.load(open(a.captions))
    P = dict((json.load(open(a.edits)) if a.edits else {}).get("params") or {})
    if a.edits:
        P["fixes"] = json.load(open(a.edits)).get("fixes") or {}
    data = vc.with_fixes(cap["data"], P)
    times = P.get("times") or {}
    words = []
    for k, w in enumerate(data["words"]):
        if not (w.get("w") or "").strip():
            continue  # struck out in the studio
        r = {"w": w["w"].strip(), "s": w["s"], "e": w["e"]}
        if w.get("fl"):
            r["fl"] = True
        t = times.get(str(k))  # keyed by the word's place once the studio's added words are in
        if t:
            r.update(s=float(t[0]), e=float(t[1]), hand=True)
        words.append(r)
    name = a.name or cap.get("audioId") or os.path.splitext(os.path.basename(a.audio))[0]
    d = os.path.join(eval_dir(), name)
    os.makedirs(d, exist_ok=True)
    shutil.copy(a.audio, os.path.join(d, "audio" + os.path.splitext(a.audio)[1].lower()))
    json.dump({"name": name, "audioId": cap.get("audioId"), "rev": cap.get("rev", 1), "addedAt": int(time.time() * 1000), "words": words},
              open(os.path.join(d, "reference.json"), "w"))
    print(json.dumps({"added": name, "words": len(words), "corrected": len(P.get("fixes") or {}), "hand_timed": sum(1 for w in words if w.get("hand"))}))


def items(only=None):
    d = eval_dir()
    for name in sorted(os.listdir(d)):
        ref = os.path.join(d, name, "reference.json")
        audio = [f for f in os.listdir(os.path.join(d, name)) if f.startswith("audio.")] if os.path.isdir(os.path.join(d, name)) else []
        if os.path.exists(ref) and audio and (not only or name == only):
            yield name, os.path.join(d, name, audio[0]), ref


def cmd_run(a):
    d = eval_dir()
    vocab = os.path.join(d, "vocabulary.txt")
    import notes
    prompt = notes.vocab_prompt(vocab)
    res = {}
    for name, audio, ref in items(a.only):
        out = os.path.join(a.keep, name) if a.keep else tempfile.mkdtemp()
        t0 = time.time()
        subprocess.run([sys.executable, os.path.join(HERE, "vc.py"), "run", audio, "--out", out, *(["--prompt", prompt] if prompt else [])],
                       check=True, stdout=subprocess.DEVNULL)
        r = score(load_words(f"{out}/data.json"), json.load(open(ref))["words"])
        rep = json.load(open(f"{out}/timing_report.json")) if os.path.exists(f"{out}/timing_report.json") else {}
        al = rep.get("align") or {}
        r.update(minutes=round((time.time() - t0) / 60, 1), aligned=al.get("aligned"), left=len(al.get("left") or []), check=len(rep.get("check") or []))
        res[name] = r
        print(name, json.dumps(r), flush=True)
        if not a.keep:
            shutil.rmtree(out, ignore_errors=True)
    if not res:
        sys.exit("no recordings in EVAL_DIR (evaluate.py add ...)")
    n = sum(r["words"] for r in res.values())
    mean = {"wer": round(sum(r["wer"] * r["words"] for r in res.values()) / max(n, 1), 4)}
    for k in ("onset", "hand"):
        got = [r[k] for r in res.values() if r[k]]
        if got:
            m = sum(g["n"] for g in got)
            mean[k] = {f: round(sum(g[f] * g["n"] for g in got) / m, 3) for f in ("within50", "within100")}
    eng = os.environ.get("VC_ENGINE", "whisper")
    line = {"at": int(time.time() * 1000), "label": a.label, "by": vc.provenance("eval", engine=eng), "mean": mean, "items": res}
    with open(os.path.join(d, "history.jsonl"), "a") as f:
        f.write(json.dumps(line) + "\n")
    print(json.dumps({"mean": mean, "recordings": len(res), "history": os.path.join(d, "history.jsonl")}, indent=1))


def cmd_compare(a):
    A, B = load_words(a.a), load_words(a.b)
    r = score(B, A)
    print(json.dumps({"words_a": len(A), "words_b": len(B), "word_difference": r["wer"], "onset_difference": r["onset"]}, indent=1))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("add"); p.add_argument("captions"); p.add_argument("audio"); p.add_argument("--edits"); p.add_argument("--name")
    p = sp.add_parser("run"); p.add_argument("--label"); p.add_argument("--only"); p.add_argument("--keep")
    p = sp.add_parser("compare"); p.add_argument("a"); p.add_argument("b")
    a = ap.parse_args()
    {"add": cmd_add, "run": cmd_run, "compare": cmd_compare}[a.cmd](a)


if __name__ == "__main__":
    main()
