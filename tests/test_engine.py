#!/usr/bin/env python3
"""Checks of the caption engine's own rules, run in Node with no browser (about a second).

  python3 tests/test_engine.py

engine.js loads in Node as it does in the page, so what it decides from the words, the look and a measure alone (where phrases
break, where the box puts the lines) is checked here, on made-up words and on the synthetic recording. What needs a real page
(the controls, the picture, saving) stays in run_tests.py.
"""
import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools")); sys.path.insert(0, HERE)
import fixture  # noqa: E402
from harness import Check  # noqa: E402

JS = r"""
const VC = require(process.argv[1]), DATA = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8')).data, out = [];
const C = (ok, what, got) => out.push([!!ok, what, got === undefined ? null : got]);
const measure = (c, f, wt, s) => s * 0.5 * [...c].length;   // every letter half its size wide: no fonts, the same on any machine

// ---- phrasing: phrases follow pauses (default) or syntax; a long pause mid-sentence splits a phrase only in the first
const run = (texts, P) => { let t = 0;
  const words = texts.map(([w, gap]) => { t += gap; const o = { w: ' ' + w, s: t, e: t + 0.3, gap, p: 1 }; t += 0.3; return o; });
  const sc = VC.buildScene({ words, duration: t + 1 }, P, measure);
  return sc.placement === 'page' ? sc.lines.map((L) => (L.para ? '¶' : '') + L.words.map((w) => w.text).join(' '))
                                 : sc.phrases.map((ph) => ph.words.map((w) => w.text).join(' ')); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const talk = [["So", 0], ["the", .1], ["thing", .1], ["is...", .1], ["that", 3.0], ["creativity", .1], ["begins.", .1],
              ["Whitehead", .5], ["calls", .1], ["it", .1], ["concrescence.", .1]];
const pause = run(talk, {});
C(same(pause, ["So the thing is...", "that creativity begins.", "Whitehead calls it concrescence."]), "phrasing: Pauses splits at a long pause mid-sentence", pause);
const syn = run(talk, { phrasing: "syntax" });
C(same(syn, ["So the thing is... that creativity begins.", "Whitehead calls it concrescence."]), "phrasing: Syntax keeps a sentence whole across its pauses", syn);
const low = run(talk, { phrasing: "syntax", preset: "Score", punct: false });
C(low.length === 2 && low[1].startsWith("whitehead"), "phrasing: Syntax reads the transcript even when a look lowercases it and hides punctuation", low);
const long = "When the many become one, the novel entity arises from them all.".split(" ").map((x) => [x, .1]);
const cut = run(long, { phrasing: "syntax", maxLines: 1 });
C(cut[0] === "When the many become one," && cut.join(" ") === long.map((x) => x[0]).join(" "), "phrasing: a sentence too long for the screen splits at its comma", cut);
let page = run(talk, { phrasing: "syntax", preset: "Manuscript" });
C(!page.some((L) => L.startsWith("¶")), "phrasing: on a Page, Syntax starts no paragraph mid-sentence", page);
page = run(talk, { preset: "Manuscript" });
C(page.some((L) => L.startsWith("¶that")), "phrasing: on a Page, Pauses starts a paragraph at the long pause", page);

// ---- the box the text lands in (P.frame): the lines keep inside it and to the side the snap names, in every layout
const P0 = VC.params({}), FR = [0.04, 0.3, 0.52, 0.72];
const rest = VC.buildScene(DATA, P0, measure);
C(rest.land && rest.land.set === false, "box: with no box set by hand, the layout's own box is where the text lands", rest.land);
for (const side of ["left", "right"]) for (const lay of ["block", "page", "ticker", "editorial"]) {
  const sc = VC.buildScene(DATA, Object.assign({}, P0, { placement: lay, snap: side, frame: { [P0.aspect]: FR } }), measure), L = sc.land;
  const rows = (lay === "page" ? sc.lines : sc.phrases.flatMap((p) => p.lines)).filter((l) => l.words.length);
  const off = rows.map((l) => side === "left" ? l.words[0].x - L.x0 : l.words[0].x + l.width - L.x1).filter((d) => Math.abs(d) >= 1.5);
  C(L.set === true && rows.length > 0 && !off.length, `box: snap ${side} holds in the ${lay} layout`, [L, rows.length, off.slice(0, 3)]);
}
{ const sc = VC.buildScene(DATA, Object.assign({}, P0, { frame: { [P0.aspect]: FR } }), measure), L = sc.land, ws = sc.phrases.flatMap((p) => p.words);
  const got = [Math.min(...ws.map((w) => w.x)), Math.max(...ws.map((w) => w.x + w.width)), Math.min(...sc.phrases.map((p) => p.top)), Math.max(...sc.phrases.map((p) => p.bottom))];
  C(Math.abs(L.x0 / sc.W - FR[0]) < 1e-9 && Math.abs(L.y1 / sc.H - FR[3]) < 1e-9, "box: the box set by hand is where the text lands", L);
  C(got[0] >= L.x0 - 2 && got[1] <= L.x1 + 2 && got[2] >= L.y0 - 2 && got[3] <= L.y1 + 2, "box: every phrase lands inside the box", [got, L]);
  C(sc.P.size === P0.size, "box: a box never scales the letters", [sc.P.size, P0.size]); }

console.log(JSON.stringify(out));
"""

C = Check()
FX = fixture.make()
r = subprocess.run(["node", "-e", JS, os.path.join(HERE, "..", "engine.js"), FX["captions"]], capture_output=True, text=True)
if r.returncode:
    sys.exit("engine checks did not run (they need Node):\n" + r.stderr[-2000:])
for ok, what, got in json.loads(r.stdout):
    C(ok, what, got)
print(f"\n{C.n - len(C.fails)} of {C.n} checks passed" + ("" if not C.fails else ":\n  " + "\n  ".join(C.fails)))
sys.exit(1 if C.fails else 0)
