/* glyphs.js: the caption fonts as outlines (window.GLYPHS), for letters drawn as paths rather than by the browser.
   Outlines come from HarfBuzz (harfbuzzjs, vendored in vendor/harfbuzz by tools/vendor_harfbuzz.py), which reads the same
   font files the renderer uses (VC.FONTS[f].gh, paths in github.com/google/fonts at the renderer's pinned commit) and can set
   every axis a variable font has, not only weight: Sixtyfour's bleed and scanlines, Handjet's element shape, Doto's roundness.
   A canvas can set none of those. Nothing loads until a family is asked for; until it has loaded, glyph() returns null and
   the caller draws with the browser's text. Renders (tools/vc.py) wait for ready() before the first frame. */
(function (root) {
  "use strict";
  const SHA = "cc5661d43cd4f9aad5567033a8e15ca28dc35c86";            // tools/vc.py FONT_SHA: the same files as a render
  const FAM = {}, CACHE = new Map();
  let hbP = null, hb = null;
  const base = (() => { const s = root.document && root.document.currentScript; return s && s.src ? s.src.replace(/[^/]*$/, "") : ""; })();

  function hbLoad() {
    if (hbP) return hbP;
    hbP = (async () => {
      if (!root.HBLoad) await new Promise((ok, no) => { const s = root.document.createElement("script"); s.src = base + "vendor/harfbuzz/hb.js"; s.onload = ok; s.onerror = no; root.document.head.appendChild(s); });
      const wasm = root.VC_HB_WASM || base + "vendor/harfbuzz/harfbuzz.wasm";
      hb = await root.HBLoad({ locateFile: () => wasm });
      return hb;
    })();
    hbP.catch(() => { hbP = null; });
    return hbP;
  }
  const fontUrl = (p) => (root.VC_FONT_URL ? root.VC_FONT_URL(p) : `https://raw.githubusercontent.com/google/fonts/${SHA}/` + p.replace(/\[/g, "%5B").replace(/\]/g, "%5D"));
  function bytes(url) {
    if (url.startsWith("file:")) return new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open("GET", url); x.responseType = "arraybuffer"; x.onload = () => (x.response ? ok(x.response) : no(new Error("empty " + url))); x.onerror = () => no(new Error(url)); x.send(); });
    return fetch(url).then((r) => { if (!r.ok) throw new Error(r.status + " " + url); return r.arrayBuffer(); });
  }
  /* the files of a family: [[path, weight or null (variable), style]] */
  function files(fam) {
    const F = root.VC && root.VC.FONTS && root.VC.FONTS[fam]; if (!F || !F.gh) return null;
    return typeof F.gh === "string" ? [[F.gh, null, "normal"]] : F.gh.map(([p, w, st]) => [p, w, st]);
  }
  /* start loading a family (and HarfBuzz); returns a promise that settles when it can be drawn, or has failed */
  function want(fam) {
    if (FAM[fam]) return FAM[fam].p;
    const list = files(fam), rec = FAM[fam] = { st: "loading", faces: [] };
    if (!list) { rec.st = "fail"; return (rec.p = Promise.resolve(false)); }
    rec.p = (async () => {
      try {
        const H = await hbLoad();
        for (const [p, w, st] of list) {
          const face = new H.Face(new H.Blob(await bytes(fontUrl(p))));
          const font = new H.Font(face), axes = face.getAxisInfos ? face.getAxisInfos() : {};
          rec.faces.push({ w, st, face, font, axes, upem: face.upem });
        }
        rec.st = "ok"; return true;
      } catch (e) { console.warn("glyphs: " + fam, e); rec.st = "fail"; return false; }
    })();
    return rec.p;
  }
  const status = (fam) => (FAM[fam] ? FAM[fam].st : "none");
  function pick(rec, weight, style) {
    let best = null, bd = 1e9;
    for (const f of rec.faces) { const d = (f.st === style ? 0 : 5000) + (f.w == null ? 0 : Math.abs(f.w - weight)); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  /* an SVG path string (absolute M L Q C Z, as HarfBuzz writes it) as commands [[op, x, y, ...]] in font units, y up */
  function parse(d) {
    const out = [], re = /([MLQCZ])([^MLQCZ]*)/g; let m;
    while ((m = re.exec(d))) { const n = m[2].trim() ? m[2].trim().split(/[\s,]+/).map(Number) : []; out.push([m[1]].concat(n)); }
    return out;
  }
  /* one glyph of a family at a weight, style, set of axes ({TAG: value}) and size in px (for the optical size):
     {cmds, adv, upem}; null until loaded */
  function glyph(fam, weight, style, ch, axes, px) {
    const rec = FAM[fam]; if (!rec) { want(fam); return null; }
    if (rec.st !== "ok") return null;
    const f = pick(rec, weight, style || "normal"); if (!f) return null;
    const vars = {}; if (f.w == null && f.axes.wght) vars.wght = Math.min(f.axes.wght.max, Math.max(f.axes.wght.min, weight));
    if (px && f.axes.opsz) vars.opsz = Math.min(f.axes.opsz.max, Math.max(f.axes.opsz.min, Math.round(px / 4) * 4));   // as a browser sets it: the size in pixels
    if (axes) for (const [k, v] of Object.entries(axes)) if (f.axes[k]) vars[k] = Math.min(f.axes[k].max, Math.max(f.axes[k].min, v));
    const vk = Object.entries(vars).map(([k, v]) => k + (Math.round(v * 2) / 2)).join(","), key = fam + "|" + f.st + "|" + (f.w || "") + "|" + vk + "|" + ch;
    let g = CACHE.get(key); if (g) return g;
    if (f.vk !== vk) { f.font.setVariations(Object.entries(vars).map(([k, v]) => new hb.Variation(k, v))); f.vk = vk; }
    const buf = new hb.Buffer(); buf.addText(ch); buf.guessSegmentProperties(); hb.shape(f.font, buf);
    const inf = buf.getGlyphInfos(), pos = buf.getGlyphPositions(), cmds = []; let x = 0;
    for (let i = 0; i < inf.length; i++) {
      for (const c of parse(f.font.glyphToPath(inf[i].codepoint))) { for (let j = 1; j < c.length; j += 2) { c[j] += x + pos[i].xOffset; c[j + 1] += pos[i].yOffset; } cmds.push(c); }
      x += pos[i].xAdvance;
    }
    g = { cmds, adv: x, upem: f.upem };
    if (CACHE.size > 6000) CACHE.clear();
    CACHE.set(key, g); return g;
  }
  /* for renders: every family the scene can draw (its look and its stretches' looks), loaded before the first frame */
  function familiesOf(scene) {
    const s = new Set(), add = (P) => { if (!P) return; for (const k of ["font", "accentFont", "tagFont"]) if (P[k]) s.add(P[k]); };
    add(scene.P); for (const sp of scene.spans || []) add(sp.scene && sp.scene.P);
    return [...s];
  }
  const ready = (scene) => Promise.all(familiesOf(scene).map(want));
  root.GLYPHS = { want, status, glyph, ready, familiesOf, loaded: () => !!hb };
})(typeof window !== "undefined" ? window : globalThis);
