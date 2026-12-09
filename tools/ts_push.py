#!/usr/bin/env python3
"""Technically Speaking: take the animation set-up pushed from Puppet Mode into the repo.

    python3 tools/ts_push.py <<'DOC'
    <the puppet/push document, pasted exactly as the artifact's store returns it: one JSON object on one line>
    DOC

The document has {at, json, len, sum, elements}. `json` is the set-up as text; `len` is its length and `sum` its
FNV-1a (32-bit, over UTF-16 units, as eight hex digits), both written by the push button, so a copy with any
character wrong is refused here. An older document without them is accepted with a warning.

The set-up is checked field by field (the same fields and kinds the page itself accepts) and written, compact, to
technically-speaking/puppet.json. Nothing else is touched: commit and push are the caller's.
Prints one line of JSON: {at, chars, elements, panels, changed}. Exits 1 with the reason when the copy is refused.
"""
import json, os, sys

SCENES = ("light", "above", "palm", "lotus", "back", "shrug")
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "technically-speaking", "puppet.json")


def fnv(s):
    b, h = s.encode("utf-16-le"), 0x811C9DC5
    for i in range(0, len(b), 2):
        h = ((h ^ (b[i] | b[i + 1] << 8)) * 0x01000193) & 0xFFFFFFFF
    return "%08x" % h


def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) != float("inf")


def adj(k):
    r = {n: k[n] for n in ("dx", "dy", "s", "r", "z", "b", "v", "t", "h", "c") if num(k.get(n))}
    if isinstance(k.get("m"), str):
        r["m"] = k["m"][:24]
    if isinstance(k.get("p"), dict):
        r["p"] = {n[:12]: [d[0], d[1]] for n, d in k["p"].items() if isinstance(d, list) and len(d) >= 2 and num(d[0]) and num(d[1])}
    return r


def sane(o):
    """The set-up with only what Puppet Mode writes; mirrors pupSane in the page."""
    out = {"v": 1, "scenes": {}}
    for sn, sc in (o.get("scenes") or {}).items():
        if sn not in SCENES or not isinstance(sc, dict):
            continue
        S = out["scenes"][sn] = {}
        for i, e in sc.items():
            if not isinstance(e, dict):
                continue
            E, g = {}, e.get("grid")
            if isinstance(e.get("base"), dict):
                E["base"] = adj(e["base"])
            if isinstance(e.get("keys"), list):
                E["keys"] = [adj(k) for k in e["keys"] if isinstance(k, dict)][:4000]
            if isinstance(e.get("marks"), dict):
                E["marks"] = {n[:24]: v for n, v in e["marks"].items() if num(v)}
            if isinstance(e.get("pins"), list) and isinstance(g, dict) and all(num(g.get(n)) for n in ("x0", "y0", "cell", "nx", "ny")) \
                    and g["cell"] > 0 and g["nx"] > 0 and g["ny"] > 0 and g["nx"] * g["ny"] < 2000:
                E["pins"] = [{"k": q["k"][:12], "at": [q["at"][0], q["at"][1]]} for q in e["pins"]
                             if isinstance(q, dict) and isinstance(q.get("k"), str) and isinstance(q.get("at"), list) and len(q["at"]) >= 2 and num(q["at"][0]) and num(q["at"][1])]
                E["grid"] = {"x0": g["x0"], "y0": g["y0"], "cell": g["cell"], "nx": round(g["nx"]), "ny": round(g["ny"])}
            s = e.get("soft")
            if isinstance(s, dict) and num(s.get("pin")) and num(s.get("reach")) and s["reach"] > s["pin"]:
                E["soft"] = {"pin": s["pin"], "reach": s["reach"]}
            S[i[:40]] = E
    return out


def take(text, out=OUT):
    line = next((l for l in text.splitlines() if l.strip().startswith("{")), None)
    if not line:
        raise ValueError("no document: paste the puppet/push line as the store returned it")
    doc = json.loads(line)
    js = doc.get("json")
    if not isinstance(js, str):
        raise ValueError("the document has no json field")
    warn = []
    if "len" in doc or "sum" in doc:
        if doc.get("len") != len(js.encode("utf-16-le")) // 2:
            raise ValueError("the copy is %d characters, the push says %s: copy it again" % (len(js.encode("utf-16-le")) // 2, doc.get("len")))
        if doc.get("sum") != fnv(js):
            raise ValueError("the copy's checksum is %s, the push says %s: a character is wrong, copy it again" % (fnv(js), doc.get("sum")))
    else:
        warn.append("no checksum in this push (made before the button wrote one): the copy is unverified")
    data = sane(json.loads(js))
    kept = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    n = sum(len(s) for s in data["scenes"].values())
    if "elements" in doc and doc["elements"] != n:
        warn.append("the push counted %s elements, %d were kept" % (doc["elements"], n))
    old = open(out).read().strip() if os.path.exists(out) else ""
    with open(out, "w") as f:
        f.write(kept + "\n")
    return {"at": doc.get("at"), "chars": len(kept), "elements": n, "panels": {s: len(v) for s, v in data["scenes"].items() if v},
            "changed": old != kept, **({"warnings": warn} if warn else {})}


if __name__ == "__main__":
    try:
        print(json.dumps(take(sys.stdin.read())))
    except Exception as e:  # noqa: BLE001
        sys.exit("ts_push: refused: %s" % e)
