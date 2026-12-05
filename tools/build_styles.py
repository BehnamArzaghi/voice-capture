#!/usr/bin/env python3
"""Build the app's style layer from the Arzaghi2.0 design system.

  python3 tools/build_styles.py

Reads design/tokens.json, design/styles.json and design/idioms.json (exact copies of the Arzaghi2.0
design-system artifact, https://claude.ai/artifact/ViXiudKbELAJ25QwuaUy7G) and writes:
  arzaghi.css  the tokens on :root, the role colours of each style under [data-theme="<id>"], each
               style's type, layout and motion, each idiom's drawing and motion under [data-idiom="<id>"],
               the role classes (.ds-*) and the 2.0 controls (tile, chip, meter, tip, item card,
               first-time note, echo). The design system's components/bundle.css, plus its tokens.
  arzaghi.js   window.Arzaghi (the design system's components/bundle.js: setStyle, setIdiom, restore,
               fontsHref, decay, meter, tips, firstTime, echo), applied before first paint, remembered
               per device, with the Settings picker.
  viavoce.tokens.js  the Via Voce stage registry: design/viavoce.json with its colours resolved from
               design/viavoce-palette.json (the stage's own palette and grounds) and design/tokens.json.

Adding a style or an idiom: add it to the registries, run this, run tools/bump.py. No page code
changes. All three outputs are generated: edit the JSON, never the output.
"""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(name):
    return json.load(open(os.path.join(ROOT, "design", name)))
T, R, I = load("tokens.json"), load("styles.json"), load("idioms.json")

# ---------- checks: every style has a theme, every font role a family, every role a value
themes = [t["id"] for t in T["color"]["themes"]]
missing = [s["id"] for s in R["styles"] if s["id"] not in themes]
if missing:
    raise SystemExit(f"styles.json names styles with no theme in tokens.json: {missing}")
fams = set(T["type"]["families"])
for s in R["styles"]:
    for role, f in s["fonts"].items():
        if f not in fams:
            raise SystemExit(f"{s['id']}: font role {role} names family '{f}', not in tokens.json type.families")
palette = {t["name"]: t["value"] for t in T["color"]["tokens"] if isinstance(t["value"], str)}
def res(v, pal=palette):
    return re.sub(r"\{([\w-]+)\}", lambda m: pal[m.group(1)], v)
roles = [t for t in T["color"]["tokens"] if isinstance(t["value"], dict)]
shadow = next(t for t in T["shadow"]["tokens"] if t["name"] == "shadow-lift")["value"]
for s in R["styles"]:
    gaps = [r["name"] for r in roles if s["id"] not in r["value"]] + ([] if s["id"] in shadow else ["shadow-lift"])
    if gaps:
        raise SystemExit(f"style {s['id']} has no value for: {gaps}")

def lum(hexc):
    c = [int(hexc.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def ground(sid):
    return res(next(r for r in roles if r["name"] == "ground")["value"][sid])

GEN = "generated from design/tokens.json, styles.json and idioms.json by tools/build_styles.py. Do not edit."
PIX = "polygon(2px 0,calc(100% - 2px) 0,100% 2px,100% calc(100% - 2px),calc(100% - 2px) 100%,2px 100%,0 calc(100% - 2px),0 2px)"

# ---------- arzaghi.css
css = [f"/* Arzaghi2.0: {GEN} */", "", "/* ---------- tokens: families, palette, space, radius, stroke, duration, easing, control ---------- */"]
rootv = [f"--font-{k}:{v}" for k, v in T["type"]["families"].items()]
rootv += [f"--{k}:{v}" for k, v in palette.items()]
for group in ("spacing", "radius", "stroke", "duration", "easing", "control"):
    rootv += [f"--{t['name']}:{t['value']}" for t in T[group]["tokens"]]
css.append(":root {\n  " + ";\n  ".join(rootv) + ";\n}")

# separation -> (panel bg, panel shadow, section bg, section ink)
SEP = {"panel": ("var(--surface)", "var(--shadow-lift)", "transparent", "var(--ink)"),
       "rule":  ("transparent", "none", "transparent", "var(--ink)"),
       "field": ("var(--surface)", "none", "var(--field)", "var(--on-field)")}
css.append("\n/* ---------- styles: colour, type, layout, motion (one block per styles.json entry) ---------- */")
for s in R["styles"]:
    sid, L, M, F, ty = s["id"], s["layout"], s["motion"], s["fonts"], s["type"]
    v = [f"--{r['name']}:{res(r['value'][sid])}" for r in roles]
    v += [f"--shadow-lift:{shadow[sid]}", f"color-scheme:{'dark' if lum(ground(sid)) < 0.25 else 'light'}"]
    v += [f"--font-{r}-role:var(--font-{F[r]})" for r in ("display", "body", "label", "pixel")]
    for role, (size, lh, w, tr) in ty.items():
        v += [f"--{role}-size:{size}", f"--{role}-leading:{lh}", f"--{role}-weight:{w}", f"--{role}-tracking:{tr}"]
    bg, sh, sbg, sink = SEP[L["separation"]]
    v += [f"--align:{L['align']}", f"--justify:{'center' if L['align'] == 'center' else 'flex-start'}",
          f"--radius:var(--{L['radius']})", f"--control-radius:var(--{L['control-radius']})",
          f"--panel-bg:{bg}", f"--panel-shadow:{sh}", f"--section-bg:{sbg}", f"--section-ink:{sink}",
          f"--rule:{L['rule']}", f"--rule-color:var(--{L['rule-color']})",
          f"--numbering:{'inline' if L['numbering'] else 'none'}", f"--measure:{L['measure']}",
          f"--entrance-rise:{M['rise']}", f"--motion-energy:{M['energy']}"]
    sel = f':root, [data-theme="{sid}"]' if sid == R["default"] else f'[data-theme="{sid}"]'
    css.append(sel + " {\n  " + ";\n  ".join(v) + ";\n}")

css.append("\n/* ---------- idioms: drawing and motion (one block per idioms.json entry) ---------- */")
for d in I["idioms"]:
    v = [f"--i-ease:var(--{d['ease']})", f"--i-ease-leave:var(--{d['ease-leave']})", f"--i-ease-move:var(--{d['ease-move']})",
         f"--i-blink:{'var(--ease-blink)' if d['ease'] == 'ease-step' else 'var(--ease-move)'}",
         f"--i-head-font:{'var(--font-pixel-role)' if d['titles'] == 'pixel' else 'var(--font-label-role)'}",
         f"--i-dot-radius:{'0' if d['dots'] == 'square' else '50%'}",
         f"--i-smoothing:{'none' if d['titles'] == 'pixel' else 'auto'}",
         f"--i-frame:{'pixel' if d['frame'] == 'pixel' else 'style'}"]
    sel = f':root, [data-idiom="{d["id"]}"]' if d["id"] == I["default"] else f'[data-idiom="{d["id"]}"]'
    css.append(sel + " {\n  " + ";\n  ".join(v) + ";\n}")

css.append(f"""
/* ---------- role classes: components use only these and role tokens, never a style or idiom name ---------- */
[data-theme] {{ background: var(--ground); color: var(--ink); transition: background-color var(--duration-scene) var(--i-ease-move), color var(--duration-scene) var(--i-ease-move); }}
.ds-display, .ds-title, .ds-body, .ds-label {{ margin: 0; }}
.ds-display {{ font-family: var(--font-display-role); font-size: var(--display-size); line-height: var(--display-leading); font-weight: var(--display-weight); letter-spacing: var(--display-tracking); }}
.ds-title {{ font-family: var(--font-display-role); font-size: var(--title-size); line-height: var(--title-leading); font-weight: var(--title-weight); letter-spacing: var(--title-tracking); }}
.ds-body {{ font-family: var(--font-body-role); font-size: var(--body-size); line-height: var(--body-leading); font-weight: var(--body-weight); max-width: var(--measure); }}
.ds-label {{ font-family: var(--font-label-role); font-size: var(--label-size); line-height: var(--label-leading); font-weight: var(--label-weight); }}
.ds-head {{ display: inline-flex; align-items: center; gap: var(--space-2); font-family: var(--i-head-font); font-size: 11px; line-height: 1; letter-spacing: .06em; text-transform: uppercase; -webkit-font-smoothing: var(--i-smoothing); }}
.ds-head::before {{ content: ""; width: 5px; height: 5px; background: var(--accent); border-radius: var(--i-dot-radius); }}
.ds-muted {{ color: var(--muted); }}
.ds-accent {{ color: var(--accent); }}
.ds-stage {{ text-align: var(--align); display: flex; flex-direction: column; align-items: var(--justify); }}
.ds-panel {{ background: var(--panel-bg); box-shadow: var(--panel-shadow); border-radius: var(--radius); }}
.ds-section {{ border-top: var(--rule) solid var(--rule-color); background: var(--section-bg); color: var(--section-ink); }}
.ds-section .ds-number {{ color: inherit; }}
.ds-number {{ display: var(--numbering); font-family: var(--font-label-role); color: var(--muted); margin-right: var(--space-2); }}
.ds-button {{ font-family: var(--font-label-role); font-size: var(--label-size); font-weight: var(--label-weight); background: var(--field); color: var(--on-field); border: 0; border-radius: var(--control-radius); padding: var(--space-2) var(--space-4); cursor: pointer; transition: transform var(--duration-tap) var(--i-ease-move); }}
.ds-button:active {{ transform: translateY(1px); }}
.ds-button.quiet {{ background: transparent; color: var(--ink); box-shadow: inset 0 0 0 var(--stroke-hair) var(--neutral); }}
.ds-bar {{ position: relative; height: 3px; overflow: hidden; }}
.ds-bar::before {{ content: ""; position: absolute; inset: 0; background: var(--neutral); opacity: .4; }}
.ds-bar > i {{ position: relative; display: block; height: 100%; background: var(--ink); transition: width var(--duration-settle) var(--i-ease-move); }}
.ds-bar.accent > i {{ background: var(--accent); }}
.ds-dots {{ display: inline-flex; flex-wrap: wrap; gap: 2px; }}
.ds-dots > i {{ width: 5px; height: 5px; background: var(--neutral); border-radius: var(--i-dot-radius); }}
.ds-dots > i.on {{ background: var(--accent); }}
.ds-blink {{ animation: ds-blink 1s var(--i-blink) infinite alternate; }}
.ds-word {{ display: inline-block; animation: ds-arrive var(--duration-word) var(--i-ease) both; }}
.ds-aged {{ position: relative; }}
.ds-decay {{ position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; image-rendering: pixelated; border-radius: inherit; }}
@keyframes ds-arrive {{ from {{ opacity: 0; transform: translateY(calc(var(--entrance-rise) * var(--motion-energy))); }} to {{ opacity: 1; transform: none; }} }}
@keyframes ds-blink {{ from {{ opacity: 1; }} to {{ opacity: .25; }} }}

/* ---------- game idiom: pixel frames, square controls, overgrowth ---------- */
[data-idiom="game"] .ds-panel, [data-idiom="game"] .ds-frame {{ border-radius: 0; box-shadow: none; border: var(--stroke-rule) solid var(--neutral); clip-path: {PIX}; }}
[data-idiom="game"] .ds-frame:hover {{ border-color: var(--ink); }}
[data-idiom="game"] .ds-button {{ border-radius: 0; clip-path: {PIX}; }}
[data-idiom="game"] .ds-button.quiet {{ box-shadow: inset 0 0 0 var(--stroke-rule) var(--ink); }}
[data-idiom="game"] .ds-bar {{ height: 4px; }}
[data-idiom="game"] .ds-dots > i {{ width: 4px; height: 4px; }}
[data-idiom="studio"] .ds-decay {{ display: none; }}
[data-idiom="studio"] .ds-aged {{ opacity: calc(1 - min(var(--age, 0), 8) * .05); transition: opacity var(--duration-scene) var(--i-ease-move); }}

@media (prefers-reduced-motion: reduce) {{
  [data-theme] {{ transition: none; }}
  .ds-blink {{ animation: none; }}
  @keyframes ds-arrive {{ from {{ opacity: 0; }} to {{ opacity: 1; }} }}
}}
""")
css.append(r"""
/* ---------- 2.0 controls: the item card idiom. Tile, chip, pixel meter, help tip, item card, first-time note, echo ---------- */
.ds-tiles { display: flex; flex-wrap: wrap; gap: 4px; }
.ds-tile { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: var(--space-1); height: var(--control-height, 28px); min-width: var(--control-min, 40px); padding: 0 6px; box-sizing: border-box; background: var(--surface); color: var(--muted); border: var(--stroke-hair) solid var(--neutral); border-radius: var(--radius); font-family: var(--font-label-role); font-size: 12px; line-height: 1; cursor: pointer; transition: background-color var(--duration-tap) var(--i-ease-move), color var(--duration-tap) var(--i-ease-move); }
.ds-tile > * { transition: opacity var(--duration-tap) var(--i-ease-move); }
.ds-tile[aria-pressed="false"] > * { opacity: var(--fade-unchosen, .45); }
.ds-tile:hover > *, .ds-tile:focus-visible > * { opacity: 1; }
.ds-tile:hover { color: var(--ink); }
.ds-tile[aria-pressed="true"] { color: var(--ink); background: color-mix(in srgb, var(--accent) var(--tint-chosen, 9%), var(--surface)); }
.ds-tile:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.ds-tile.chip { min-width: 0; padding: 0 5px; }
.ds-tile svg { display: block; }
.ds-meter { display: grid; grid-template-columns: 4.5em minmax(0, 1fr) auto; align-items: center; gap: var(--space-2); font-family: var(--font-label-role); font-size: 11px; color: var(--muted); outline: none; }
.ds-meter .cells { display: grid; grid-template-columns: repeat(var(--n, 12), minmax(0, 1fr)); gap: var(--meter-gap, 2px); height: 12px; padding: 2px 0; cursor: pointer; touch-action: none; }
.ds-meter .cells > i { background: color-mix(in srgb, var(--ink) 12%, transparent); border-radius: 2px; transition: background-color var(--duration-tap) linear; }
.ds-meter .cells > i.f { background: color-mix(in srgb, var(--accent) 50%, var(--surface)); }
.ds-meter .cells > i.hd { background: var(--accent); transform: scaleY(1.35); }
.ds-meter .v { color: var(--ink); font-weight: 500; font-variant-numeric: tabular-nums; min-width: 3em; text-align: right; }
.ds-meter:focus-visible .cells { outline: 2px solid var(--accent); outline-offset: 3px; }
.ds-tip { position: fixed; z-index: 50; left: 0; top: 0; max-width: 260px; padding: var(--space-2) var(--space-3); background: var(--surface); color: var(--muted); border: var(--stroke-hair) solid var(--neutral); border-radius: var(--radius); box-shadow: var(--panel-shadow); font-family: var(--font-label-role); font-size: 11px; line-height: 1.45; pointer-events: none; opacity: 0; transition: opacity var(--duration-tap) var(--i-ease-move); }
.ds-tip.on { opacity: 1; }
.ds-tip b { display: block; color: var(--ink); font-weight: 500; margin-bottom: 2px; }
.ds-card { position: relative; display: inline-flex; align-items: center; gap: 7px; height: 30px; padding: 0 8px; box-sizing: border-box; background: var(--surface); color: var(--ink); border: var(--stroke-rule) solid color-mix(in srgb, var(--c, var(--neutral)) 75%, var(--neutral)); border-radius: var(--radius); font-family: var(--font-label-role); font-size: 13px; cursor: pointer; transition: background-color var(--duration-tap) var(--i-ease-move); }
.ds-card::before { content: ""; width: 6px; height: 6px; flex: none; background: var(--c, var(--accent)); border-radius: var(--i-dot-radius); }
.ds-card[aria-pressed="true"] { background: color-mix(in srgb, var(--c, var(--accent)) 15%, var(--surface)); }
.ds-card .count, .ds-card .x { font-size: 10px; color: var(--muted); font-variant-numeric: tabular-nums; opacity: 0; transition: opacity var(--duration-tap) var(--i-ease-move); }
.ds-card:hover .count, .ds-card[aria-pressed="true"] .count, .ds-card:hover .x { opacity: 1; }
.ds-first { margin: 0 0 var(--space-2); max-height: 8em; overflow: hidden; font-family: var(--font-label-role); font-size: 11px; line-height: 1.4; color: var(--muted); transition: opacity var(--duration-settle) var(--i-ease-leave), max-height var(--duration-settle) var(--i-ease-leave); }
.ds-first.out { opacity: 0; max-height: 0; margin: 0; }
[data-item] { transition: opacity var(--duration-settle) var(--i-ease-move); }
.ds-echo [data-item]:not(.lit) { opacity: var(--echo-dim, .32); }
.ds-echo [data-item].lit:not(.ds-card) { box-shadow: inset 0 -2px 0 color-mix(in srgb, var(--c, var(--accent)) 70%, transparent); }
[data-idiom="game"] .ds-tile, [data-idiom="game"] .ds-card, [data-idiom="game"] .ds-tip { border-radius: 0; clip-path: {PIX}; }
[data-idiom="game"] .ds-tile, [data-idiom="game"] .ds-tip { border: var(--stroke-rule) solid var(--ink); box-shadow: none; }
[data-idiom="game"] .ds-card { border-width: var(--frame-pixel, 3px); }
[data-idiom="game"] .ds-tile:focus-visible { outline-offset: -5px; }
[data-idiom="game"] .ds-meter .cells > i { border-radius: 0; }

/* ---------- the Settings picker: one chip per style, each drawn in its own style; the idioms as tiles ---------- */
.az-styles { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: var(--space-2); }
.az-styles button { appearance: none; position: relative; display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; gap: var(--space-2); min-height: 64px; padding: 10px 10px 9px; box-sizing: border-box; border: var(--stroke-hair) solid var(--neutral); border-radius: var(--radius); cursor: pointer; text-align: left; transition: transform var(--duration-tap) var(--i-ease-move); }
.az-styles button b { font-family: var(--font-display-role); font-weight: var(--title-weight); letter-spacing: var(--title-tracking); font-size: 18px; line-height: 1.05; }
.az-styles button i { display: block; width: 22px; height: 4px; background: var(--accent); }
.az-styles button[aria-pressed="false"] { opacity: .78; }
.az-styles button[aria-pressed="true"] { opacity: 1; box-shadow: 0 0 0 2px var(--ground), 0 0 0 4px var(--ink); }
.az-styles button:active { transform: translateY(1px); }
.az-idioms { margin-top: var(--space-3); }
[data-idiom="game"] .az-styles button { border-radius: 0; clip-path: {PIX}; border: var(--stroke-rule) solid var(--ink); }
[data-idiom="game"] .az-styles button[aria-pressed="true"] { clip-path: none; }
""".replace("{PIX}", PIX))
open(os.path.join(ROOT, "arzaghi.css"), "w").write("\n".join(css))

# ---------- arzaghi.js
reg = {"defaultStyle": R["default"], "defaultIdiom": I["default"],
       "styles": [{"id": s["id"], "name": s["name"], "google": s["google"], "ground": ground(s["id"])} for s in R["styles"]],
       "idioms": [{"id": d["id"], "name": d["name"], "summary": d["summary"]} for d in I["idioms"]]}
js = """/* Arzaghi2.0: """ + GEN + """
   Load in <head> before the page's own styles: it sets data-theme and data-idiom on <html> before first paint. */
(function () {
  var REG = """ + json.dumps(reg, separators=(",", ":")) + """;
  function el(x) { return x || document.documentElement; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function has(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return true; return false; }
  function find(id) { for (var i = 0; i < REG.styles.length; i++) if (REG.styles[i].id === id) return REG.styles[i]; return null; }
  /* the page's fonts: the chosen style's families only (the picker asks for all of them) */
  function fonts(ids) {
    var href = fontsHref(ids), l = document.querySelector("link[data-arz-fonts]");
    if (!l) { l = document.createElement("link"); l.rel = "stylesheet"; l.setAttribute("data-arz-fonts", ""); document.head.appendChild(l); }
    if (l.getAttribute("data-ids") === String(ids)) return; l.setAttribute("data-ids", String(ids)); l.href = href;
  }
  function chrome(id) {
    var s = find(id), m = document.querySelector('meta[name="theme-color"]'); if (s && m) m.setAttribute("content", s.ground);
    if (!document.querySelector("link[data-arz-fonts][data-ids=all]")) fonts([id]);
  }
  function setStyle(id, root) { if (!has(REG.styles, id)) id = REG.defaultStyle; el(root).setAttribute("data-theme", id); store("arzaghi-style", id);
    if (!root) { chrome(id); document.dispatchEvent(new CustomEvent("arz:style", { detail: id })); } refresh(root); return id; }
  function setIdiom(id, root) { if (!has(REG.idioms, id)) id = REG.defaultIdiom; el(root).setAttribute("data-idiom", id); store("arzaghi-idiom", id);
    if (!root) document.dispatchEvent(new CustomEvent("arz:idiom", { detail: id })); refresh(root); return id; }
  function restore(root) { setStyle(store("arzaghi-style") || REG.defaultStyle, root); setIdiom(store("arzaghi-idiom") || REG.defaultIdiom, root); }
  function current() { return el().getAttribute("data-theme") || REG.defaultStyle; }
  function idiom() { return el().getAttribute("data-idiom") || REG.defaultIdiom; }
  /* Google Fonts stylesheet URL for some styles (default: all). */
  function fontsHref(ids) {
    var seen = {}, fam = [];
    REG.styles.forEach(function (s) { if (ids && ids.indexOf(s.id) < 0) return; s.google.forEach(function (g) { if (!seen[g]) { seen[g] = 1; fam.push("family=" + g); } }); });
    return "https://fonts.googleapis.com/css2?" + fam.join("&") + "&display=swap";
  }
  /* Neglect: decay(node, days). Studio idiom fades the node; game idiom grows dust (1+ days), rust (2+) and moss (4+) over it. */
  function hash(s) { var x = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
  function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function draw(node) {
    var d = Math.max(0, +node.getAttribute("data-age") || 0);
    node.style.setProperty("--age", d);
    var cv = node.querySelector(":scope > canvas.ds-decay");
    if (!d) { if (cv) cv.remove(); return; }
    if (!cv) { cv = document.createElement("canvas"); cv.className = "ds-decay"; cv.setAttribute("aria-hidden", "true"); node.appendChild(cv); }
    var W = Math.ceil(node.clientWidth / 2), H = Math.ceil(node.clientHeight / 2);
    cv.width = W; cv.height = H;
    var g = cv.getContext("2d"), cs = getComputedStyle(node), R = rng(hash((node.id || node.className) + ":" + d));
    var dust = cs.getPropertyValue("--decay-dust").trim(), rust = cs.getPropertyValue("--decay-rust").trim(), moss = cs.getPropertyValue("--decay-moss").trim();
    function sq(x, y, c, a) { g.globalAlpha = a; g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
    var n = Math.floor(W * H / 380 * Math.min(d, 4)), i, k;
    for (i = 0; i < n; i++) sq(R() * W, R() * H, dust, .2 + R() * .35);
    if (d >= 2) for (i = 0; i < Math.min(d, 8) * 18; i++) { var e = R(), x, y; if (e < .25) { x = R() * W; y = R() * 6; } else if (e < .5) { x = R() * W; y = H - R() * 6; } else if (e < .75) { x = R() * 7; y = R() * H; } else { x = W - R() * 7; y = R() * H; } for (k = 0; k < 3; k++) sq(x + (R() - .5) * 3, y + (R() - .5) * 3, rust, .3 + R() * .4); }
    if (d >= 4) { var hm = Math.min(15, 4 + (d - 4) * 2); for (x = 3; x < W; x += 5 + R() * 15) { var hh = hm * (.3 + R() * .7), xx = x; for (k = 0; k < hh; k++) { xx += (R() - .5); sq(xx, H - 1 - k, moss, .25 + R() * .35); } } }
  }
  function decay(node, days) { node.classList.add("ds-aged"); node.setAttribute("data-age", Math.max(0, Math.round(days || 0))); draw(node); }
  var pending = null;
  function refresh(root) { clearTimeout(pending); pending = setTimeout(function () { var ns = el(root).querySelectorAll(".ds-aged[data-age]"); for (var i = 0; i < ns.length; i++) draw(ns[i]); }, 640); }

  /* ---------- 2.0: controls that follow the interaction principles (principles.md) ---------- */
  function cssNum(name, fb) { var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)); return isNaN(v) ? fb : v; }
  /* meter(node, o): a pixel meter in place of a slider. o: label, min, max, step, value, format(v), tip, onInput(v), onChange(v).
     Drag across the cells, or use the arrow keys, Home and End. */
  function meter(node, o) {
    o = o || {}; var min = o.min || 0, max = o.max == null ? 100 : o.max, step = o.step || 1, span = (max - min) || 1, fmt = o.format || String;
    var n = Math.max(2, Math.min(12, Math.round(span / step) + 1)), cur, drag = false;
    function snap(x) { return Math.min(max, Math.max(min, +(Math.round((x - min) / step) * step + min).toFixed(6))); }
    node.classList.add("ds-meter"); node.setAttribute("role", "slider"); node.tabIndex = 0;
    node.setAttribute("aria-label", o.label || ""); node.setAttribute("aria-valuemin", min); node.setAttribute("aria-valuemax", max);
    if (o.tip) node.setAttribute("data-tip", (o.label ? o.label + "\\n\\n" : "") + o.tip);
    node.innerHTML = ""; var lab = document.createElement("span"), cells = document.createElement("span"), val = document.createElement("b");
    lab.textContent = o.label || ""; cells.className = "cells"; cells.style.setProperty("--n", n); val.className = "v";
    for (var i = 0; i < n; i++) cells.appendChild(document.createElement("i"));
    node.appendChild(lab); node.appendChild(cells); node.appendChild(val);
    function paint() { var k = Math.round((cur - min) / span * (n - 1)); for (var i = 0; i < n; i++) cells.children[i].className = i < k ? "f" : i === k ? "f hd" : ""; val.textContent = fmt(cur); node.setAttribute("aria-valuenow", cur); node.setAttribute("aria-valuetext", fmt(cur)); }
    function set(x, commit) { var v = snap(x); if (v !== cur) { cur = v; paint(); if (o.onInput) o.onInput(cur); } if (commit && o.onChange) o.onChange(cur); }
    function at(e) { var r = cells.getBoundingClientRect(); return min + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * span; }
    cells.addEventListener("pointerdown", function (e) { drag = true; cells.setPointerCapture(e.pointerId); set(at(e)); e.preventDefault(); });
    cells.addEventListener("pointermove", function (e) { if (drag) set(at(e)); });
    function end() { if (drag) { drag = false; set(cur, true); } }
    cells.addEventListener("pointerup", end); cells.addEventListener("pointercancel", end);
    var ks = Math.max(step, snap(min + span / (n - 1)) - min);
    node.addEventListener("keydown", function (e) { var m = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (m) { e.preventDefault(); set(cur + m * ks, true); } else if (e.key === "Home") { e.preventDefault(); set(min, true); } else if (e.key === "End") { e.preventDefault(); set(max, true); } });
    cur = snap(o.value == null ? min : o.value); paint();
    return { get value() { return cur; }, set: function (v) { cur = snap(v); paint(); } };
  }
  /* tips(root): the one form of help on hover. Any [data-tip] ("name\\n\\none line"; a title is turned into one) shows in a shared .ds-tip
     after --duration-tip. Inside an element marked data-tip-side="left" or "right" the tip sits beside it, never over the next control. */
  var TIP = { el: null, t: 0, box: null };
  function tipBox() { if (!TIP.box) { TIP.box = document.createElement("div"); TIP.box.className = "ds-tip"; TIP.box.setAttribute("role", "tooltip"); document.body.appendChild(TIP.box); } return TIP.box; }
  function tipShow(el) { var b = tipBox(), parts = String(el.getAttribute("data-tip")).split("\\n\\n"), h = document.createElement("b"); b.innerHTML = ""; h.textContent = parts[0]; b.appendChild(h);
    if (parts.length > 1) b.appendChild(document.createTextNode(parts.slice(1).join(" "))); b.classList.add("on");
    var r = el.getBoundingClientRect(), w = b.offsetWidth, hh = b.offsetHeight, side = el.closest("[data-tip-side]"), x, y;
    if (side && innerWidth >= 900) { var s = side.getBoundingClientRect(); x = side.getAttribute("data-tip-side") === "left" ? s.left - w - 10 : s.right + 10; y = Math.min(innerHeight - hh - 8, Math.max(8, r.top + r.height / 2 - hh / 2)); }
    else { x = Math.min(innerWidth - w - 8, Math.max(8, r.left)); y = r.bottom + 8; if (y + hh > innerHeight - 8) y = Math.max(8, r.top - hh - 8); }
    b.style.left = Math.round(x) + "px"; b.style.top = Math.round(y) + "px"; }
  function tipHide() { clearTimeout(TIP.t); if (TIP.box) TIP.box.classList.remove("on"); }
  function tips(root) { root = root || document;
    root.addEventListener("pointerover", function (e) { if (e.pointerType && e.pointerType !== "mouse") return; var t = e.target.closest && e.target.closest("[data-tip],[title]");
      if (t && t.hasAttribute("title")) { var s = t.getAttribute("title"); t.removeAttribute("title"); if (s) t.setAttribute("data-tip", s); }
      if (t === TIP.el) return; clearTimeout(TIP.t); TIP.el = t; if (!t) { tipHide(); return; }
      TIP.t = setTimeout(function () { if (TIP.el === t && t.isConnected) tipShow(t); }, TIP.box && TIP.box.classList.contains("on") ? 0 : cssNum("--duration-tip", 260)); }, true);
    root.addEventListener("pointerout", function (e) { if (!TIP.el) return; var to = e.relatedTarget; if (to && TIP.el.contains(to)) return; TIP.el = null; tipHide(); }, true);
    root.addEventListener("pointerdown", function () { tipHide(); }, true); }
  /* firstTime(key, note, area): show a first-time note until something in area is used, then fade it out; remembered per device.
     Keep the same words behind the section's i. */
  function firstTime(key, note, area) { var k = "arzaghi-learned-" + key, a = area || note.parentNode; if (store(k)) { note.remove(); return; } note.classList.add("ds-first");
    function once() { store(k, "1"); note.classList.add("out"); setTimeout(function () { note.remove(); }, 400); a.removeEventListener("pointerdown", once, true); }
    a.addEventListener("pointerdown", once, true); }
  /* echo(container, ids, colour): light the [data-item] elements whose ids are given and quiet the rest; echo(container) clears.
     Call it from both ends of a relation, so pointing at either side shows the other. */
  function echo(container, ids, colour) { var items = container.querySelectorAll("[data-item]"), i, set = {};
    if (!ids) { container.classList.remove("ds-echo"); for (i = 0; i < items.length; i++) items[i].classList.remove("lit"); return; }
    ids.forEach(function (x) { set[x] = 1; }); if (colour) container.style.setProperty("--c", colour);
    for (i = 0; i < items.length; i++) items[i].classList.toggle("lit", !!set[items[i].getAttribute("data-item")]); container.classList.add("ds-echo"); }
  /* picker(el): the Settings picker. One chip per style, each drawn in its own style (its ground, ink, accent and display face),
     and the idioms as tiles. Choosing applies at once and is remembered on this device. */
  function picker(node) {
    node.innerHTML = ""; fonts("all"); var lk = document.querySelector("link[data-arz-fonts]"); if (lk) lk.setAttribute("data-ids", "all");
    var st = document.createElement("div"), id = document.createElement("div");
    st.className = "az-styles"; st.setAttribute("role", "group"); st.setAttribute("aria-label", "Style");
    id.className = "az-idioms ds-tiles"; id.setAttribute("role", "group"); id.setAttribute("aria-label", "Idiom");
    function sync() { [].forEach.call(st.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.style === current())); });
      [].forEach.call(id.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.idiom === idiom())); }); }
    REG.styles.forEach(function (s) {
      var b = document.createElement("button"); b.type = "button"; b.dataset.style = s.id; b.setAttribute("data-theme", s.id);
      b.innerHTML = "<b></b><i></i>"; b.firstChild.textContent = s.name;
      b.onclick = function () { setStyle(s.id); sync(); }; st.appendChild(b);
    });
    REG.idioms.forEach(function (d) {
      var b = document.createElement("button"); b.type = "button"; b.className = "ds-tile"; b.dataset.idiom = d.id;
      b.setAttribute("data-tip", d.name + "\\n\\n" + d.summary); b.innerHTML = "<span></span>"; b.firstChild.textContent = d.name.toLowerCase();
      b.onclick = function () { setIdiom(d.id); sync(); }; id.appendChild(b);
    });
    node.appendChild(st); node.appendChild(id); sync(); return node;
  }
  /* first visit after the LOG look or the first Arzaghi layer: carry the choice over once */
  if (!store("arzaghi-style")) { var old = store("log.style") || store("arz.style"); if (old && has(REG.styles, old)) store("arzaghi-style", old); }
  if (!store("arzaghi-idiom")) { var oi = store("log.idiom"); if (oi && has(REG.idioms, oi)) store("arzaghi-idiom", oi); }
  restore();
  /* another tab or page changed the style */
  window.addEventListener("storage", function (e) { if (e.key === "arzaghi-style" || e.key === "arzaghi-idiom") restore(); });
  window.Arzaghi = { version: 3, release: "Arzaghi2.0", styles: REG.styles, idioms: REG.idioms, defaults: { style: REG.defaultStyle, idiom: REG.defaultIdiom },
    setStyle: setStyle, setIdiom: setIdiom, restore: restore, current: current, idiom: idiom, fontsHref: fontsHref, decay: decay, refresh: refresh,
    meter: meter, tips: tips, tipShow: tipShow, tipHide: tipHide, firstTime: firstTime, echo: echo, picker: picker };
})();
"""
assert "</script" not in js and "<!--" not in js
open(os.path.join(ROOT, "arzaghi.js"), "w").write(js)
print("arzaghi.css, arzaghi.js:", len(R["styles"]), "styles,", len(I["idioms"]), "idioms")

# ---------- Via Voce stage registry (the caption renderer's Gen 2 stage): design/viavoce.json with its colours resolved
VV_PATH = os.path.join(ROOT, "design", "viavoce.json")
if os.path.exists(VV_PATH):
    V, VP = json.load(open(VV_PATH)), load("viavoce-palette.json")
    vpal = dict(palette, **{t["name"]: t["value"] for t in VP["palette"]})
    role_of = {r["name"]: dict(r["value"]) for r in roles}
    for name, vals in VP["roles"].items():
        role_of.setdefault(name, {}).update(vals)
    def vres(v, tid):
        if isinstance(v, str):
            def sub(m):
                k = m.group(1)
                if k.startswith("role:"):
                    return res(role_of[k[5:]][tid], vpal)
                return vpal[k]
            return re.sub(r"\{([\w:-]+)\}", sub, v)
        if isinstance(v, list):
            return [vres(x, tid) for x in v]
        if isinstance(v, dict):
            return {k: vres(x, tid) for k, x in v.items()}
        return v
    V["themes"] = {tid: vres(t, tid) for tid, t in V["themes"].items()}
    left = re.findall(r"\{[\w:-]+\}", json.dumps(V["themes"]))
    if left:
        raise SystemExit(f"viavoce.json: unresolved tokens {left}")
    open(os.path.join(ROOT, "viavoce.tokens.js"), "w").write(
        "/* Via Voce stage registry. Generated by tools/build_styles.py from design/viavoce.json and design/tokens.json. Do not edit. */\n"
        "(function (root) { var V = " + json.dumps(V, separators=(",", ":"), ensure_ascii=False) + ";\n"
        "  if (typeof module !== \"undefined\" && module.exports) module.exports = V; else root.VVTokens = V;\n"
        "})(typeof window !== \"undefined\" ? window : globalThis);\n")
    print("viavoce.tokens.js:", len(V["themes"]), "themes,", len(V["idioms"]), "idioms,", len(V["layouts"]), "layouts")
