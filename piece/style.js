/* A piece's style: what a visitor can turn (piece/viewer.html loads this; tools/piece.py copies it beside the page).

   Three composite dials, after Technically Speaking's three: each runs through anchor looks, with the piece as made at its
   middle, so one move changes many of the look's keys together. Two wheels, after Realms' light wheel (stage/ui/lightwheel.js):
   each wedge is a whole setting, the wheel turns under a fixed mark, neighbours blend, and the centre shows letters as they
   will be drawn. Four overlays drawn over the finished frame, which the dials bring in.

     PieceStyle.compose(P0, state)  -> { P, fx }     state = { dials: {weather, matter, voice}, wheels: {letters, motion}, font }
     PieceStyle.wheel(host, opts)   -> { node, set(pos), redraw() }
     PieceStyle.playMark(g, r, ink), eye(g, r, o)    the play mark of every play knob; the eye of the knob that opens the rest
     PieceStyle.overlay(ctx, scene, t, fx, boxes, playing) */
(function (root) {
  "use strict";
  const clamp = (v, a, b) => Math.min(b == null ? 1 : b, Math.max(a == null ? 0 : a, v)), lerp = (a, b, u) => a + (b - a) * u;
  const rad = (d) => d * Math.PI / 180;
  const RANGE = { sunNight: [0, 1], sunTex: [0, 1], sunFlow: [0, 1], sunWordTex: [0, 1], sunCouple: [0, 1], sunMist: [0, 2.5], sunWind: [0, 2], sunLife: [0, 2.5], sunLit: [0.3, 1.6],
    sunContrast: [2, 7], linger: [0, 1], ripple: [0, 1], sway: [0, 1], shimmer: [0, 1], glow: [0, 1], enterMs: [0, 900], ghost: [0, 0.4] };
  const EXPRESSIVE = ["weightAmt", "sizeAmt", "lift", "tilt", "stretch", "attack", "emphasis"];
  /* sway is out of the public page and held at zero (Behnam, 17 Dec 2026: with some of the other energies it made the words
     "illegibly glitchy"); its column stays so the five keep the studio's order */
  const ENERGY = { still: [0, 0, 0, 0, 0], echo: [0.45, 0.8, 0, 0, 0.15], tide: [1, 0.3, 0, 0, 0], ember: [0.7, 0.35, 0, 0.2, 0.85], charge: [0.5, 0.2, 0, 0.8, 0.3], chorus: [1, 0.65, 0, 0.15, 0.45] };
  const LIVE = ["linger", "ripple", "sway", "shimmer", "glow"], en = (n) => Object.fromEntries(LIVE.map((k, i) => [k, ENERGY[n][i]]));

  /* the dials: [low anchor, high anchor]; the middle is the piece as made. `exp` scales the look's own voice-to-type amounts;
     keys under fx bring an overlay in. A choice (a word, not a number) is taken once the dial is past half way to its anchor. */
  const DIALS = [
    { key: "weather", tip: "From a clear, still evening to a night of wind and mist that drags the light.",
      lo: { sunNight: 0, sunMist: 0.2, sunWind: 0, sunLife: 0.5, sunLit: 1.3, sunFlow: 0.15 },
      hi: { sunNight: 1, sunMist: 2.5, sunWind: 2, sunLife: 2.2, sunLit: 0.7, sunFlow: 1, fx: { trails: 1 } } },
    { key: "matter", tip: "From a fine drawn line to coarse pixels under a two-ink print screen.",
      lo: { sunTex: 0, sunWordTex: 0 },
      hi: { sunTex: 1, sunWordTex: 0.7, fx: { print: 1 } } }];
  /* the voice dial is gone (Behnam, 17 Dec 2026: "for the three sliders remove the 'voice' one"); its two overlays ride on the
     other two: the stars come out with the night, the voice's line with the print */

  /* the wheels: wedge 0 is the piece as made; the rest are whole settings of the keys in the studio's "words in the field"
     and "motion" sections */
  const WHEELS = {
    letters: { label: "letters", sun: true, tip: "letters\n\nTurn the ball: which way chooses how the letters are made and stand in the field, how far is how much. Its window shows them.", at: [
      { name: "as made" },
      { name: "drawn", set: { sunLetters: "drawn", sunDepth: "front", sunCouple: 0, sunWordTex: 0, sunLit: 1, sunContrast: 4.5, sunMist: 1, sunWind: 0.6, sunLife: 1 } },
      { name: "stamped", set: { sunLetters: "stamped", sunDepth: "among", sunCouple: 0.3, sunWordTex: 0.7, sunLit: 1, sunContrast: 4.5, sunMist: 0.6, sunWind: 1, sunLife: 1 } },
      { name: "sown", set: { sunLetters: "sown", sunDepth: "among", sunCouple: 0.6, sunWordTex: 0.9, sunLit: 0.8, sunContrast: 3.5, sunMist: 1.6, sunWind: 1.4, sunLife: 1.5 } },
      { name: "cel", set: { sunLetters: "cel", sunDepth: "front", sunCouple: 0.5, sunWordTex: 0.15, sunLit: 1.2, sunContrast: 4.5, sunMist: 0.4, sunWind: 0.8, sunLife: 1.2 } },
      { name: "ember", set: { sunLetters: "ember", sunDepth: "among", sunCouple: 1, sunWordTex: 0.35, sunLit: 0.5, sunContrast: 3, sunMist: 2, sunWind: 0.3, sunLife: 2 } }] },
    motion: { label: "motion", tip: "motion\n\nTurn the ball: which way chooses how the words arrive and what they do once typed, how far is how much. Its window plays it.", at: [
      { name: "as made" },
      { name: "still", set: Object.assign({ unit: "word", entrance: "instant", after: "settle", enterMs: 0, ghost: 0 }, en("still")) },
      { name: "echo", set: Object.assign({ unit: "letter", entrance: "fade", after: "live", enterMs: 220, ghost: 0 }, en("echo")) },
      { name: "tide", set: Object.assign({ unit: "syllable", entrance: "rise", after: "live", enterMs: 340, ghost: 0.15 }, en("tide")) },
      { name: "ember", set: Object.assign({ unit: "letter", entrance: "blur", after: "live", enterMs: 420, ghost: 0 }, en("ember")) },
      { name: "charge", set: Object.assign({ unit: "letter", entrance: "scale", after: "live", enterMs: 160, ghost: 0 }, en("charge")) },
      { name: "chorus", set: Object.assign({ unit: "syllable", entrance: "fade", after: "live", enterMs: 260, ghost: 0.1 }, en("chorus")) },
      { name: "breathe", set: Object.assign({ unit: "word", entrance: "blur", after: "breathe", enterMs: 520, ghost: 0.25 }, en("still")) }] } };

  /* the pull: how the words answer a tug, as whole feels round a wheel of its own (Behnam, 18 Dec 2026: "map all the tugs
     dimension onto a 4th sphere ... combine or make composites to reduce dimension"). Each is a setting of the mesh's seven
     values; the middle is the piece as made. Not a look: compose never reads it. */
  const TUGS = { label: "pull", tip: "pull\n\nTurn the ball: which way chooses how the words answer a tug, how far is how much. The ball itself stretches and comes back that way.", at: [
    { name: "as made" },
    { name: "rubber", set: { stiffness: 0.14, damping: 0.8, reach: 0.1, ripple: 0.03, squish: 0.3, creep: 0.1, slow: 0.6 } },
    { name: "jelly", set: { stiffness: 0.05, damping: 0.95, reach: 0.16, ripple: 0.11, squish: 0.15, creep: 0.1, slow: 1 } },
    { name: "water", set: { stiffness: 0.03, damping: 0.93, reach: 0.3, ripple: 0.15, squish: 0.05, creep: 0.3, slow: 2 } },
    { name: "honey", set: { stiffness: 0.02, damping: 0.74, reach: 0.2, ripple: 0.06, squish: 0.1, creep: 0.9, slow: 9 } },
    { name: "clay", set: { stiffness: 0.09, damping: 0.72, reach: 0.07, ripple: 0.01, squish: 0.34, creep: 0.95, slow: 12 } }] };

  /* where a wheel's ball points (Behnam, 17 Dec 2026: "how far in a direction one pulls denotes intensity, while the rotational
     orientation still decides as before toward which (or which intermediate, blended combination of two) styles"): v is a vector
     in the unit disc. Its direction, clockwise from the top, runs through the settings after "as made"; between two it blends
     them (u); its length is how much of that the piece takes (k), 0 being the piece as made. */
  function wheelMix(w, v) { const n = w.at.length - 1, k = clamp(Math.hypot(v ? v[0] : 0, v ? v[1] : 0)); if (k < 1e-4) return { a: 1, b: 1, u: 0, k: 0, n };
    const p = ((Math.atan2(v[0], v[1]) / (2 * Math.PI) * n) % n + n) % n, i = Math.floor(p) % n; return { a: 1 + i, b: 1 + (i + 1) % n, u: p - Math.floor(p), k, n }; }
  const wheelDir = (w, i) => { const a = (i - 1) / (w.at.length - 1) * 2 * Math.PI; return [Math.sin(a), Math.cos(a)]; };   // the way setting i lies
  const CHOICE = 0.3;
  function wheelSet(w, v, base) { const s = wheelMix(w, v), o = {}; if (!s.k) return o; const A = w.at[s.a].set, B = w.at[s.b].set;
    for (const k of Object.keys(A)) { const a = A[k], b = B[k] != null ? B[k] : base[k];
      if (typeof a === "number" && typeof b === "number") o[k] = lerp(+base[k], lerp(a, b, s.u), s.k); else if (s.k >= CHOICE) o[k] = s.u < 0.5 ? a : b; }
    return o; }   // a choice (a word, not a number) is taken once the pull is this strong

  function compose(P0, st) {
    const VC = root.VC, base = VC.params(P0), P = JSON.parse(JSON.stringify(P0)), fx = { trails: 0, print: 0 }, sun = +base.sun > 0;
    const val = (k) => (P[k] != null ? P[k] : base[k]);
    const put = (k, v) => { if (!sun && k.slice(0, 3) === "sun") return; P[k] = typeof v === "number" && RANGE[k] ? +clamp(v, RANGE[k][0], RANGE[k][1]).toFixed(3) : v; };
    for (const [id, w] of Object.entries(WHEELS)) {
      if (w.sun && !sun) continue;
      const V = (st.wheels || {})[id] || [0, 0], S1 = wheelSet(w, V, base); let out = S1;
      if (V.length >= 5 && V[4] > 0.001) { const S0 = wheelSet(w, [V[2], V[3]], base); out = {};   // rolling over the rim: the side it left fades into the side it comes up on
        for (const k of new Set(Object.keys(S0).concat(Object.keys(S1)))) { const a = S1[k] !== undefined ? S1[k] : base[k], b = S0[k] !== undefined ? S0[k] : base[k];
          out[k] = typeof a === "number" && typeof b === "number" ? lerp(a, b, V[4]) : V[4] > 0.5 ? b : a; } }
      for (const k of Object.keys(out)) if (out[k] !== undefined) put(k, out[k]);
    }
    for (const d of DIALS) {
      const v = (st.dials || {})[d.key]; if (v == null || Math.abs(v - 0.5) < 1e-6) continue;
      const T = v < 0.5 ? d.lo : d.hi, u = Math.abs(v - 0.5) * 2;
      for (const [k, t] of Object.entries(T)) {
        if (k === "fx") { for (const [f, a] of Object.entries(t)) fx[f] = Math.max(fx[f], a * u); }
        else if (k === "exp") { for (const e of EXPRESSIVE) if (+base[e] > 0) P[e] = +(base[e] * lerp(1, t, u)).toFixed(4); }
        else if (typeof t === "number") put(k, +val(k) + (t - +base[k]) * u);
        else if (u > 0.5) put(k, t);
      }
    }
    if (st.font && VC.FONTS[st.font]) { P.font = st.font; const W = VC.FONTS[st.font].w; if (W) P.weight = clamp(+val("weight"), W[0], W[1]); }
    if (st.aspect) P.aspect = st.aspect;
    P.sway = 0; P.trace = 0; for (const sp of P.spans || []) if (sp.look) { if (sp.look.sway) sp.look.sway = 0; if (sp.look.trace) sp.look.trace = 0; }   // no sway, and no line of the voice's melody anywhere (Behnam, 17 Dec 2026)
    return { P, fx };
  }

  /* ---------- letters as each setting makes them, small, for the wheels (a 2D likeness of the field's letter passes) */
  const INK = "#f6e9cf", DARK = "#1b0d14";
  function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const tmp = () => { const c = document.createElement("canvas"); return c; };
  function letters(g, mode, text, cx, cy, px, fam, weight, alpha) {
    const pad = Math.ceil(px * 0.7), c = tmp(), dpr = g.__dpr || 1; let w, h;
    g.save(); g.font = `${weight} ${px}px "${fam}", Georgia, serif`; w = Math.ceil(g.measureText(text).width) + pad * 2; h = Math.ceil(px * 1.5) + pad * 2; g.restore();
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr); const x = c.getContext("2d"); x.scale(dpr, dpr);
    x.font = `${weight} ${px}px "${fam}", Georgia, serif`; x.textAlign = "center"; x.textBaseline = "middle"; const mx = w / 2, my = h / 2 + px * 0.04;
    if (mode === "stamped") {
      const k = Math.max(2, Math.round(px / 7)), s = tmp(); s.width = Math.ceil(w / k); s.height = Math.ceil(h / k); const sx = s.getContext("2d");
      sx.scale(1 / k, 1 / k); sx.font = x.font; sx.textAlign = "center"; sx.textBaseline = "middle"; sx.fillStyle = INK; sx.fillText(text, mx, my);
      x.imageSmoothingEnabled = false; x.globalAlpha = 0.9; x.filter = "none";
      const d = tmp(); d.width = s.width; d.height = s.height; const dx = d.getContext("2d"); dx.drawImage(s, 0, 0); dx.globalCompositeOperation = "source-in"; dx.fillStyle = DARK; dx.fillRect(0, 0, d.width, d.height);
      x.drawImage(d, k, k, s.width * k, s.height * k); x.globalAlpha = 1; x.drawImage(s, 0, 0, s.width * k, s.height * k);
    } else if (mode === "sown") {
      x.fillStyle = INK; x.fillText(text, mx, my); x.globalCompositeOperation = "destination-out"; const r = rnd(text.length * 977 + Math.round(px)), n = Math.round(w * h / 14);
      for (let i = 0; i < n; i++) { const q = 1 + r() * Math.max(1, px / 14); x.fillRect(r() * w, r() * h, q, q); }
    } else if (mode === "cel") {
      x.lineJoin = "round"; x.lineWidth = Math.max(2, px / 9); x.strokeStyle = DARK; x.strokeText(text, mx, my); x.fillStyle = INK; x.fillText(text, mx, my);
      x.globalCompositeOperation = "source-atop"; const gr = x.createLinearGradient(0, my - px * 0.5, w * 0.25, my + px * 0.6); gr.addColorStop(0.55, "rgba(0,0,0,0)"); gr.addColorStop(0.56, "rgba(120,60,70,.55)");
      x.fillStyle = gr; x.fillRect(0, 0, w, h); x.globalCompositeOperation = "source-over"; x.lineWidth = Math.max(1, px / 22); x.strokeText(text, mx, my);
      x.globalCompositeOperation = "destination-over"; x.lineWidth = Math.max(2, px / 9); x.strokeText(text, mx, my);
    } else if (mode === "ember") {
      x.shadowColor = "#ff7a1c"; x.shadowBlur = px * 0.45; x.fillStyle = "#ff9d3c"; x.fillText(text, mx, my); x.shadowBlur = px * 0.18; x.fillStyle = "#fff1c4"; x.fillText(text, mx, my);
    } else { x.shadowColor = "rgba(20,8,14,.6)"; x.shadowBlur = px * 0.12; x.fillStyle = INK; x.fillText(text, mx, my); }
    g.save(); g.globalAlpha *= alpha == null ? 1 : alpha; g.drawImage(c, cx - w / 2, cy - h / 2, w, h); g.restore();
  }
  /* the sky in the windows: the evening's own, top, middle and low (the page hands them over as the hour moves, PieceStyle.skySet) */
  const SKY = ["#4a3466", "#b0587a", "#f0a04a"];
  function skySet(a) { let ch = false; for (let i = 0; i < 3; i++) if (a[i] && a[i] !== SKY[i]) { SKY[i] = a[i]; ch = true; } return ch; }
  function sky(g, x, y, w, h) { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, SKY[0]); gr.addColorStop(0.55, SKY[1]); gr.addColorStop(1, SKY[2]); g.fillStyle = gr; g.fillRect(x, y, w, h); }

  /* the motion wheel's centre: a word arriving and living, on a loop, as the setting has it */
  function motionAt(set, base) { const o = {}; for (const k of ["unit", "entrance", "after", "enterMs", "ghost"].concat(LIVE)) o[k] = set && set[k] != null ? set[k] : base[k]; return o; }
  function mixMotion(A, B, u) { const o = {}; for (const k of Object.keys(A)) o[k] = typeof A[k] === "number" ? lerp(A[k], B[k], u) : (u < 0.5 ? A : B)[k]; return o; }
  function playWord(g, M, time, cx, cy, px, fam, weight, word, alpha) {
    word = word || "voice"; alpha = alpha == null ? 1 : alpha; const L = [...word].length, half = Math.ceil(L / 2);
    const groups = M.unit === "word" ? [L] : M.unit === "syllable" ? [half, L - half].filter(Boolean) : Array(L).fill(1), T = 3.2, t = time % T, live = M.after === "live";
    g.save(); g.font = `${weight} ${px}px "${fam}", Georgia, serif`; g.textBaseline = "middle"; g.textAlign = "left";
    const ws = [...word].map((ch) => g.measureText(ch).width), tot = ws.reduce((a, b) => a + b, 0); let x = cx - tot / 2, li = 0;
    const out = clamp((T - 0.35 - t) / 0.3);
    groups.forEach((n, gi) => { const on = 0.25 + gi * (M.unit === "word" ? 0 : 1.1 / groups.length), dur = Math.max(0.001, M.enterMs / 1000);
      for (let j = 0; j < n; j++, li++) {
        const e = clamp((t - on) / dur), since = t - on; let a = t < on ? M.ghost : M.ghost + (1 - M.ghost) * (M.entrance === "instant" ? 1 : e), dy = 0, sc = 1, col = INK, blur = 0;
        if (t >= on) { if (M.entrance === "rise") dy = (1 - e) * px * 0.3; else if (M.entrance === "scale") sc = 0.55 + 0.45 * e; else if (M.entrance === "blur") blur = (1 - e) * px * 0.35; }
        if (since > 0) {
          const hold = live ? 0.35 + M.linger * 0.65 : 0;
          if (live) { dy += Math.sin(time * 2.2 + li * 0.7) * px * 0.11 * M.sway * hold; sc *= 1 + Math.max(0, Math.sin(time * 5 - li * 0.9)) * 0.22 * M.ripple * hold;
            if (M.shimmer > 0) { dy += (Math.sin(time * 31 + li * 12.9) * 0.5) * px * 0.06 * M.shimmer; a *= 1 - 0.25 * M.shimmer * (0.5 + 0.5 * Math.sin(time * 23 + li * 7)); }
            if (M.glow > 0) { const k = M.glow * (0.5 + 0.5 * Math.sin(time * 2.6 - li * 0.5)); col = `rgb(${Math.round(246 + 9 * k)},${Math.round(233 - 90 * k)},${Math.round(207 - 150 * k)})`; } }
          else if (M.after === "breathe") a *= 0.7 + 0.3 * Math.sin(time * 2.4);
        }
        g.save(); g.globalAlpha = clamp(a * out) * alpha; g.translate(x + ws[li] / 2, cy + dy); g.scale(sc, sc); g.fillStyle = col; g.shadowColor = blur ? col : "rgba(20,8,14,.6)"; g.shadowBlur = blur || px * 0.1;
        g.fillText([...word][li], -ws[li] / 2, 0); g.restore(); x += ws[li];
      } });
    g.restore();
  }

  /* the size at which a word fits a width */
  function fitPx(text, fam, weight, maxW, maxPx) { const c = fitPx.c || (fitPx.c = document.createElement("canvas").getContext("2d")); c.font = `${weight} 100px "${fam}", Georgia, serif`;
    return Math.min(maxPx, 100 * maxW / Math.max(1, c.measureText(text).width)); }

  /* ---------- the ball: weather across and matter up as one dot on a round pad (Behnam, 17 Dec 2026: "condensed into a 2d
     cartesian mapping ... the location of a dot along a two-d grid, have it visually look almost like a magic 8 ball, where the
     center morphs to be a pictographic representation of which direction each will take you"). The window in the middle
     holds a small sky: its sun sets into a crescent with stars and wind as the dot goes right, and the whole picture coarsens
     into pixels under a print screen as the dot goes up. The disc maps onto the square of the two values, so every pair can be
     reached. PieceStyle.ball(host, { value: [x, y], onInput(x, y), tip }) */
  let pictA = null, pictB = null;
  function pict(g, wx, my, cx, cy, r) {
    const n = 96, A = pictA || (pictA = Object.assign(document.createElement("canvas"), { width: n, height: n })), a = A.getContext("2d");
    const mixc = (c0, c1, u) => `rgb(${c0.map((v, i) => Math.round(lerp(v, c1[i], u))).join(",")})`, sm = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
    const night = sm((wx - 0.25) / 0.6), sky = a.createLinearGradient(0, 0, 0, n);
    const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    sky.addColorStop(0, mixc(hx(SKY[0]), [10, 12, 40], night)); sky.addColorStop(1, mixc(hx(SKY[2]), [36, 30, 78], night)); a.fillStyle = sky; a.fillRect(0, 0, n, n);
    const bx = 48, by = 44, br = 15, body = mixc([255, 240, 176], [232, 236, 255], night);
    a.strokeStyle = body; a.lineCap = "round"; a.lineWidth = 3; a.globalAlpha = clamp(1 - wx * 2.2);   // rays: a clear, still evening
    for (let q = 0; q < 8; q++) { const t = q * Math.PI / 4; a.beginPath(); a.moveTo(bx + Math.cos(t) * (br + 5), by + Math.sin(t) * (br + 5)); a.lineTo(bx + Math.cos(t) * (br + 12), by + Math.sin(t) * (br + 12)); a.stroke(); }
    a.globalAlpha = 1; a.fillStyle = body; a.beginPath(); a.arc(bx, by, br, 0, 2 * Math.PI); a.fill();
    a.globalAlpha = sm((wx - 0.3) / 0.35); a.fillStyle = mixc([150, 110, 170], [14, 15, 48], night); a.beginPath(); a.arc(bx + 9, by - 5, br * 0.95, 0, 2 * Math.PI); a.fill();   // the crescent
    a.globalAlpha = sm((wx - 0.55) / 0.3); a.fillStyle = "#fff";
    for (const [x, y, q] of [[14, 20, 2], [78, 16, 2.4], [70, 40, 1.6], [22, 52, 1.6], [84, 62, 2]]) { a.beginPath(); a.arc(x, y, q, 0, 2 * Math.PI); a.fill(); }
    a.globalAlpha = sm((wx - 0.4) / 0.4) * 0.85; a.strokeStyle = "#e6e2f2"; a.lineWidth = 3;                // wind and mist
    for (const [y, x0, x1] of [[70, 8, 66], [79, 26, 90], [88, 12, 58]]) { a.beginPath(); a.moveTo(x0, y); a.bezierCurveTo(x0 + 14, y - 5, x1 - 20, y + 5, x1, y - 1); a.stroke(); }
    a.globalAlpha = 1;
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 2 * Math.PI); g.clip();
    const cells = Math.round(lerp(n, 11, sm((my - 0.12) / 0.88)));
    if (cells >= n) { g.imageSmoothingEnabled = true; g.drawImage(A, cx - r, cy - r, 2 * r, 2 * r); }
    else { const B = pictB || (pictB = document.createElement("canvas")); B.width = B.height = cells; const b = B.getContext("2d"); b.imageSmoothingEnabled = true; b.drawImage(A, 0, 0, cells, cells);
      g.imageSmoothingEnabled = false; g.drawImage(B, cx - r, cy - r, 2 * r, 2 * r); g.imageSmoothingEnabled = true; }
    const pr = sm((my - 0.55) / 0.45); if (pr > 0.01) { g.fillStyle = `rgba(20,10,30,${(0.5 * pr).toFixed(2)})`; for (let y = cy - r; y < cy + r; y += 5) for (let x = cx - r + ((Math.round((y - cy + r) / 5) % 2) ? 2.5 : 0); x < cx + r; x += 5) { g.beginPath(); g.arc(x, y, 1.1, 0, 2 * Math.PI); g.fill(); } }
    g.restore();
  }
  /* One ball for all three (Behnam, 17 Dec 2026: "a nice, opaquely translucent glass instead of dark. Have the other two
     circles look and feel the same way"). Clear glass with the sphere's lines on it; the window is where its face points.
       square (weather and matter): the disc maps onto the square of two values in 0..1, value [x, y]
       polar  (o.polar = a wheel): the disc is the wheel's vector, value [vx, vy]; marks on the rim show where each setting lies
     o.window(g, r, time, info) paints the window, centred on 0,0; info = { x, y } or { mix, shown }. o.canvas is what the page
     may draw into the field in place of showing it (o.onDraw tells it when the ball has changed). */
  function ball(host, o) {
    const SIZE = o.size || 108, C = SIZE / 2, R = C - 4, dpr = Math.min(2, root.devicePixelRatio || 1), W = o.polar || null, VM = W ? 0.6 : 0.74, AL = rad(o.al || (W ? 37 : 30));
    const still = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches, REST = 1.9;
    const el = document.createElement("div"); el.className = "pball" + (o.goo ? " pgoo" : ""); el.tabIndex = 0; el.setAttribute("role", "slider"); el.setAttribute("aria-label", o.label || "weather and matter"); if (o.tip) el.setAttribute("data-tip", o.tip); el.style.width = el.style.height = SIZE + "px";
    /* a gooey ball (o.goo, a function giving the pull's values now): the ball is drawn on a canvas of its own (bc) and shown
       through a stretch on a wider one, so the pulled part has room past the rim */
    const GOO = o.goo || null, PAD = GOO ? 0.8 : 0, SIDE = Math.round(SIZE * (1 + 2 * PAD));
    const cv = document.createElement("canvas"); cv.width = cv.height = SIDE * dpr; const bc = GOO ? document.createElement("canvas") : cv; if (GOO) { bc.width = bc.height = SIZE * dpr; Object.assign(cv.style, { inset: "auto", left: -PAD * 100 + "%", top: -PAD * 100 + "%", width: (1 + 2 * PAD) * 100 + "%", height: (1 + 2 * PAD) * 100 + "%", pointerEvents: "none" }); }
    const g0 = bc.getContext("2d"); g0.scale(dpr, dpr); g0.__dpr = dpr; el.append(cv); host.append(el); let g = g0;
    /* the ball in two parts beside the whole, for a page that paints them apart (the glass through the words' own pass, the
       window's picture over it): gb = the glass, its lines, marks and rims with no picture; wb = the window's picture alone */
    const mk = (n) => { const c = document.createElement("canvas"); c.width = c.height = n; return c; };
    const gb = mk(SIZE * dpr), wb = mk(SIZE * dpr), g1 = gb.getContext("2d"), g2 = wb.getContext("2d"); g1.scale(dpr, dpr); g1.__dpr = dpr; g2.scale(dpr, dpr); g2.__dpr = dpr;
    const gcv = GOO ? mk(SIDE * dpr) : gb, wcv = GOO ? mk(SIDE * dpr) : wb;
    const toDisc = (sx, sy) => { const l2 = Math.hypot(sx, sy), li = Math.max(Math.abs(sx), Math.abs(sy)), k = l2 ? li / l2 : 0; return [sx * k, sy * k]; };          // square -> disc
    const toSquare = (vx, vy) => { const l2 = Math.hypot(vx, vy), li = Math.max(Math.abs(vx), Math.abs(vy)), k = li ? l2 / li : 0; return [vx * k, vy * k]; };
    const unit = (d) => { const l = Math.hypot(d[0], d[1]); return l > 1 ? [d[0] / l, d[1] / l] : [d[0], d[1]]; };
    const val0 = o.value || (W ? [0, 0] : [0.5, 0.5]);
    const home = W ? [0, 0] : toDisc(val0[0] * 2 - 1, val0[1] * 2 - 1);
    let d = W ? unit(val0) : home.slice(), drag = null, shown = 0, hot = false, anim = 0, wakeUntil = 0, roll = 0, vel = [0, 0], from = null, fromW = 0, flip = null, facing = 1, ext = null;
    const r3 = (q) => +(+q).toFixed(3) || 0;
    const value = () => (W ? (from && fromW > 0.001 ? [r3(d[0]), r3(d[1]), r3(from[0]), r3(from[1]), r3(fromW)] : [r3(d[0]), r3(d[1])]) : toSquare(d[0], d[1]).map((q) => +clamp((q + 1) / 2).toFixed(3)));
    /* the name in a wheel's window is one name: it changes once the turn is well past half way between two, and "as made" holds the middle */
    function nameAt(m) { if (m.k < (shown ? 0.1 : 0.16)) return (shown = 0); if (shown !== m.a && shown !== m.b) shown = m.u < 0.5 ? m.a : m.b; else if (shown === m.a && m.u > 0.62) shown = m.b; else if (shown === m.b && m.u < 0.38) shown = m.a; return shown; }
    function ring(n, u, w, al) { g.beginPath(); let pen = false;
      for (let q = 0; q <= 72; q++) { const t = q / 72 * 2 * Math.PI, ca = Math.cos(al), sa = Math.sin(al), px = n[0] * ca + (u[0] * Math.cos(t) + w[0] * Math.sin(t)) * sa, py = n[1] * ca + (u[1] * Math.cos(t) + w[1] * Math.sin(t)) * sa, pz = n[2] * ca + (u[2] * Math.cos(t) + w[2] * Math.sin(t)) * sa;
        if (pz < 0) { pen = false; continue; } g[pen ? "lineTo" : "moveTo"](C + px * R, C - py * R); pen = true; } }
    function draw(time) { let val, mix, info;
      for (let part = 0; part < 3; part++) { g = part === 1 ? g1 : part === 2 ? g2 : g0; const r = paint(part, time); if (!part && r) { val = r.val; mix = r.mix; info = r.info; } } g = g0;
      if (o.bare) { el.setAttribute("aria-valuetext", o.text ? o.text() : ""); }
      else { const txt = W ? (mix.k < 0.02 ? W.at[0].name : `${W.at[info.shown || mix.a].name} ${Math.round(mix.k * 100)}%`) : (o.text ? o.text(val) : `weather ${Math.round(val[0] * 100)}%, matter ${Math.round(val[1] * 100)}%`);
        el.setAttribute("aria-valuetext", txt); el.setAttribute("aria-valuenow", String(Math.round((W ? mix.k : val[0]) * 100))); }
      if (GOO) gooPaint();
      if (o.onDraw) o.onDraw();
    }
    /* part 0: the whole ball; 1: all but the window's picture; 2: the window's picture alone */
    function paint(part, time) {
      g.clearRect(0, 0, SIZE, SIZE);
      /* a bare knob (o.bare(g, R, time)): no glass, no window, no rim; only its face, which leans toward the hand as a face does */
      if (o.bare) { const v = [d[0] * VM, d[1] * VM], nz = Math.sqrt(Math.max(0, 1 - v[0] * v[0] - v[1] * v[1])), phi = Math.atan2(-v[1], v[0]);
        if (part === 2) return null;
        g.save(); g.translate(C + v[0] * R * 0.35, C - v[1] * R * 0.35); g.rotate(phi); g.scale(0.6 + 0.4 * nz, 1); g.rotate(-phi); o.bare(g, R, time == null ? REST : time); g.restore(); return null; }
      const pic = part !== 1, body = part !== 2;
      if (body) {
      const sph = g.createRadialGradient(C - R * 0.3, C - R * 0.36, R * 0.05, C, C, R);   // glass: light gathers at the highlight and again at the rim
      /* the glass alone (part 1) is for the words' pass, which takes anything over half there as solid: its highlight is kept under that */
      sph.addColorStop(0, part === 1 ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.5)"); sph.addColorStop(0.3, part === 1 ? "rgba(236,228,250,.22)" : "rgba(236,228,250,.2)"); sph.addColorStop(0.8, part === 1 ? "rgba(225,215,245,.18)" : "rgba(225,215,245,.16)"); sph.addColorStop(1, "rgba(255,255,255,.42)");
      g.fillStyle = sph; g.beginPath(); g.arc(C, C, R, 0, 2 * Math.PI); g.fill(); }
      const F = flip || ext, v = F ? [F.n[0] * Math.sin(F.th), F.n[1] * Math.sin(F.th)] : [d[0] * VM, d[1] * VM], nz = F ? Math.cos(F.th) : Math.sqrt(Math.max(0, 1 - v[0] * v[0] - v[1] * v[1])), n = [v[0], v[1], nz]; facing = nz;   // going over, the face is anywhere on the sphere, the back included
      const l = Math.hypot(v[0], v[1]), u = l > 1e-6 ? [v[0] / l * nz, v[1] / l * nz, -l] : [1, 0, 0], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      if (body) { g.save(); g.beginPath(); g.arc(C, C, R, 0, 2 * Math.PI); g.clip(); g.lineWidth = 1; g.strokeStyle = "rgba(255,255,255,.34)";
      for (const al of [56, 74, 92, 110, 128]) { ring(n, u, w, rad(al)); g.stroke(); }
      for (let q = 0; q < 6; q++) { const t = q * Math.PI / 6, m = [u[0] * Math.cos(t) + w[0] * Math.sin(t), u[1] * Math.cos(t) + w[1] * Math.sin(t), u[2] * Math.cos(t) + w[2] * Math.sin(t)];   // meridians through the face
        g.beginPath(); let pen = false; for (let k = -75; k <= 75; k += 5) { const a = rad(k); if (Math.abs(k) < 42) { pen = false; continue; } const px = n[0] * Math.cos(a) + m[0] * Math.sin(a), py = n[1] * Math.cos(a) + m[1] * Math.sin(a), pz = n[2] * Math.cos(a) + m[2] * Math.sin(a); if (pz < 0) { pen = false; continue; } g[pen ? "lineTo" : "moveTo"](C + px * R, C - py * R); pen = true; } g.stroke(); }
      g.restore(); }
      const mix = W ? wheelMix(W, d) : null, info = W ? { mix, shown: nameAt(mix) } : { x: value()[0], y: value()[1] };
      if (W && body) for (let i = 1; i < W.at.length; i++) { const q = wheelDir(W, i), near = clamp(1 - Math.min(Math.abs(i - mix.a - mix.u), Math.abs(i - mix.a - mix.u + mix.n), Math.abs(i - mix.a - mix.u - mix.n))) * mix.k;   // where each setting lies
        g.beginPath(); g.arc(C + q[0] * (R - 3.5), C - q[1] * (R - 3.5), 1.6 + 1.6 * near, 0, 2 * Math.PI); g.fillStyle = near > 0.5 ? "#ff8a3c" : `rgba(255,255,255,${(0.55 + 0.45 * near).toFixed(2)})`; g.fill(); }
      /* the window: seen at the angle the face is turned to */
      const wx = C + n[0] * Math.cos(AL) * R, wy = C - n[1] * Math.cos(AL) * R, rw = R * Math.sin(AL) * (W ? 1.12 : 1.25), phi = Math.atan2(-v[1], v[0]);
      if (nz > 0.015) {                                                                                             // round the back of the ball the window is out of sight
      g.save(); g.beginPath(); g.arc(C, C, R, 0, 2 * Math.PI); g.clip(); g.translate(wx, wy); g.rotate(phi); g.scale(nz, 1); g.rotate(-phi);
      if (pic) { g.save(); g.beginPath(); g.arc(0, 0, part ? rw - 0.5 : rw, 0, 2 * Math.PI); g.clip(); o.window(g, rw, time == null ? REST : time, info); g.restore(); }
      if (body) { g.beginPath(); g.arc(0, 0, rw, 0, 2 * Math.PI); g.lineWidth = 2; g.strokeStyle = "#f6efe4"; g.stroke(); } g.restore(); }
      if (body) { g.beginPath(); g.arc(C, C, R - 5, rad(200), rad(250)); g.lineWidth = 2.5; g.lineCap = "round"; g.strokeStyle = "rgba(255,255,255,.75)"; g.stroke();   // the gloss stays with the light, not the ball
      g.beginPath(); g.arc(C, C, R - 0.5, 0, 2 * Math.PI); g.lineWidth = 1.5; g.strokeStyle = "rgba(255,255,255,.6)"; g.stroke(); }
      return { val: value(), mix, info };
    }
    /* The goo (Behnam, 18 Dec 2026: "a 'gooey' knob so it deforms and stretches when pulled in a direction deforming in the
       style of the direction pulled, maintaining the direction its pointing toward but returning back to its sphere shape using
       the same settings that that direction indicates"). The hand draws the ball's near side out after it; let go, the shape
       comes back on the very spring the words would: stiffness and damping ring it, creep and slow give the last of it back
       slowly, reach says how much of the ball goes with the hand, squish how thin the drawn part gets, ripple how it wobbles. */
    const A = GOO ? document.createElement("canvas") : null, hc = GOO ? cv.getContext("2d") : null, goo = { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0, hand: null, tau: 0.3, raf: 0, acc: 0, last: 0 };
    if (A) A.width = A.height = SIZE * dpr;
    const hg = GOO ? gcv.getContext("2d") : null, hw = GOO ? wcv.getContext("2d") : null;
    function gooPaint() { gooOne(bc, hc); gooOne(gb, hg); gooOne(wb, hw); }
    function gooOne(bc, h) { const N = SIZE * dpr, S = cv.width; h.setTransform(1, 0, 0, 1, 0, 0); h.clearRect(0, 0, S, S);
      const L = Math.hypot(goo.x, goo.y); if (L < 0.4) { h.drawImage(bc, (S - N) / 2, (S - N) / 2); return; }
      const T = GOO(), a = Math.atan2(goo.y, goo.x), ag = A.getContext("2d"); ag.setTransform(1, 0, 0, 1, 0, 0); ag.clearRect(0, 0, N, N); ag.translate(N / 2, N / 2); ag.rotate(-a); ag.drawImage(bc, -N / 2, -N / 2);   // the pull lies along x
      const p = lerp(4.2, 1.3, clamp((T.reach - 0.03) / 0.32)), q = lerp(0.12, 0.75, clamp(T.squish / 0.35)), Ld = L * dpr, sp = Math.hypot(goo.vx, goo.vy);
      const wob = Math.min(R * dpr * 0.22, sp * dpr * clamp(T.ripple / 0.15) * 1.6), ph = performance.now() / 1000 * 16, map = (u) => u * N / 2 + Ld * Math.pow((u + 1) / 2, p), st = Math.max(1, Math.round(dpr));
      h.translate(S / 2, S / 2); h.rotate(a);
      for (let i = 0; i < N; i += st) { const u0 = i / N * 2 - 1, x0 = map(u0), x1 = map((i + st) / N * 2 - 1), uu = (u0 + 1) / 2, ky = Math.pow(1 + Ld / (N / 2) * p / 2 * Math.pow(uu, p - 1), -q), oy = wob * Math.sin(uu * 5 - ph) * uu;   // each slice goes out by its share, thinner the more it is drawn
        h.drawImage(A, i, 0, st, N, x0, -N / 2 * ky + oy, x1 - x0 + 0.75, N * ky); }
      h.setTransform(1, 0, 0, 1, 0, 0); }
    function gooTick() { const T = GOO(), s0 = T.stiffness;
      if (goo.hand) { const hk = Math.max(0.35, s0 * 7), dm = Math.min(T.damping, 0.72); goo.vx = (goo.vx + (goo.hand[0] - goo.x) * hk) * dm; goo.vy = (goo.vy + (goo.hand[1] - goo.y) * hk) * dm; }
      else { goo.vx = (goo.vx + (goo.px - goo.x) * s0) * T.damping; goo.vy = (goo.vy + (goo.py - goo.y) * s0) * T.damping; }
      goo.x += goo.vx; goo.y += goo.vy; }
    function gooRun(now) { goo.raf = 0; const dt = Math.min(0.1, (now - goo.last) / 1000); goo.last = now; goo.acc += dt; let n = 0; while (goo.acc >= 1 / 60 && n < 6) { gooTick(); goo.acc -= 1 / 60; n++; } if (n === 6) goo.acc = 0;
      if (!goo.hand) { const f = Math.exp(-dt / goo.tau); goo.px *= f; goo.py *= f;
        if (Math.hypot(goo.x, goo.y) < 0.3 && Math.hypot(goo.vx, goo.vy) < 0.05 && Math.hypot(goo.px, goo.py) < 0.3) { goo.x = goo.y = goo.vx = goo.vy = goo.px = goo.py = 0; gooPaint(); if (o.onDraw) o.onDraw(); return; } }
      gooPaint(); if (o.onDraw) o.onDraw(); goo.raf = requestAnimationFrame(gooRun); }
    const gooWake = () => { if (!goo.raf) { goo.last = performance.now(); goo.raf = requestAnimationFrame(gooRun); } };
    function gooPull(x, y) { if (!GOO || still) return; const T = GOO(), mx = R * lerp(1.45, 0.75, clamp((T.stiffness - 0.01) / 0.19)), l = Math.hypot(x, y) || 1e-6, k = mx * Math.tanh(l / mx) / l; goo.hand = [x * k, y * k]; gooWake(); }
    function gooFree() { if (!GOO || !goo.hand) return; const T = GOO(), cr = clamp(T.creep, 0, 0.95); goo.hand = null; goo.px = goo.x * cr; goo.py = goo.y * cr; goo.tau = 0.3 + Math.max(0, T.slow) * clamp(Math.hypot(goo.x, goo.y) / (1.2 * R)); gooWake(); }
    /* a window that moves (the motion wheel's word) does so only while attention is on the ball, or just after a turn */
    function loop(ts) { anim = 0; const on = o.live && !still && (hot || drag || ts < wakeUntil); draw(on ? ts / 1000 : REST); if (on) anim = requestAnimationFrame(loop); }
    const wake = () => { if (!o.live) return; wakeUntil = performance.now() + 3400; if (!anim) anim = requestAnimationFrame(loop); };
    const setDisc = (q, tell) => { d = unit(q); draw(); wake(); if (tell) o.onInput(...value()); };
    const ptr = (e) => { const r = el.getBoundingClientRect(), k = SIZE / r.width; return [((e.clientX - r.left) * k - C) / (R * VM), -((e.clientY - r.top) * k - C) / (R * VM)]; };
    /* a press takes hold of the ball where it is; the face follows the hand by as much as the hand moves. A press with no move
       sends the ball back to where it was made (Behnam, 17 Dec 2026: "have clicking always return it to the default"). Let go
       while the hand is moving and the ball rolls on (his words: "if I drag and release with momentum it will roll around to the
       opposite side of the circle, blending between the two opposite styles, slowly returning to rest via some physics-simulated
       slow down"): the face goes over the rim and comes up on the far side, friction slows it. On a wheel the setting it left
       fades into the one it comes up on over a third of a second; the weather ball has edges to its square, so it rebounds. */
    const stopRoll = () => { cancelAnimationFrame(roll); roll = 0; from = null; fromW = 0; flip = null; };
    function rollOn(v0) { stopRoll(); vel = v0; let last = performance.now();
      /* Over the rim a wheel's face keeps turning on the sphere (Behnam, 18 Dec 2026: "the front colored circular portion fully
         disappears around the back before it reappears on the other side"): from its tilt at the rim, T0, through the limb, round
         the back out of sight, and up over the far limb to T0 on the other side. The turn is not slowed, so it never stalls behind;
         the two settings cross-fade over the whole of it. */
      const T0 = Math.asin(VM), SPAN = 2 * Math.PI - 2 * T0, ease = (x) => x * x * (3 - 2 * x);
      const step = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (flip) { flip.th += flip.w * dt; const pr = (flip.th - T0) / SPAN, n = flip.n;
          if (pr >= 1) { d = [-n[0], -n[1]]; flip = null; from = null; fromW = 0; }
          else if (pr < 0.5) { d = n.slice(); from = [-n[0], -n[1]]; fromW = ease(pr); } else { d = [-n[0], -n[1]]; from = n.slice(); fromW = 1 - ease(pr); }
          draw(); wake(); o.onInput(...value()); roll = requestAnimationFrame(step); return; }
        let q = [d[0] + vel[0] * dt, d[1] + vel[1] * dt]; const l = Math.hypot(q[0], q[1]);
        if (l > 1) { const n = [q[0] / l, q[1] / l];
          if (W) { const sp = Math.hypot(vel[0], vel[1]); flip = { n, th: T0, w: Math.max(5, sp * 1.7) }; vel = [n[0] * sp * 0.85, n[1] * sp * 0.85]; q = n; }   // it comes out heading the way it went in
          else { const vn = vel[0] * n[0] + vel[1] * n[1]; vel = [(vel[0] - 2 * vn * n[0]) * 0.7, (vel[1] - 2 * vn * n[1]) * 0.7]; q = n; } }
        const f = Math.exp(-dt / 0.85); vel = [vel[0] * f, vel[1] * f]; d = q; draw(); wake(); o.onInput(...value());
        roll = flip || Math.hypot(vel[0], vel[1]) > 0.06 ? requestAnimationFrame(step) : 0; };
      roll = requestAnimationFrame(step); }
    function goHome() { stopRoll(); const a = d.slice(), t0 = performance.now();
      const step = (now) => { const u = Math.min(1, (now - t0) / 260), e = 1 - Math.pow(1 - u, 3); d = [a[0] + (home[0] - a[0]) * e, a[1] + (home[1] - a[1]) * e]; draw(); wake(); o.onInput(...value()); roll = u < 1 ? requestAnimationFrame(step) : 0; };
      roll = requestAnimationFrame(step); }
    el.addEventListener("pointerdown", (e) => { if (e.button) return; stopRoll(); const p = ptr(e); drag = { p, d: d.slice(), moved: false, log: [[p, performance.now()]], c: [e.clientX, e.clientY] }; el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation(); });
    el.addEventListener("pointermove", (e) => { if (!drag) return; if (e.pointerType !== "touch" && !(e.buttons & 1)) { drag = null; gooFree(); return; }
      const p = ptr(e); if (!drag.moved && Math.hypot(p[0] - drag.p[0], p[1] - drag.p[1]) < 0.04) return; drag.moved = true; drag.log.push([p, performance.now()]); if (drag.log.length > 6) drag.log.shift();
      setDisc([drag.d[0] + p[0] - drag.p[0], drag.d[1] + p[1] - drag.p[1]], true);
      if (GOO) { const k = SIZE / el.getBoundingClientRect().width; gooPull((e.clientX - drag.c[0]) * k, (e.clientY - drag.c[1]) * k); } });
    el.addEventListener("pointerup", () => { const q = drag; drag = null; if (!q) return; if (!q.moved) { goHome(); return; } if (GOO) { gooFree(); return; }   // goo does not roll: it comes back
      const now = performance.now(), b = q.log[q.log.length - 1], a = q.log.find((k) => b[1] - k[1] <= 160) || b, dt = (b[1] - a[1]) / 1000;
      if (still || now - b[1] > 140 || dt < 0.012) return; let v = [(b[0][0] - a[0][0]) / dt, (b[0][1] - a[0][1]) / dt]; const sp = Math.hypot(v[0], v[1]);
      if (sp < 0.9) return; if (sp > 7) v = [v[0] / sp * 7, v[1] / sp * 7]; rollOn(v); });
    for (const ev of ["pointercancel", "lostpointercapture"]) el.addEventListener(ev, () => { drag = null; gooFree(); });
    el.addEventListener("click", (e) => e.stopPropagation());
    el.addEventListener("keydown", (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] }[e.key];
      if (e.key === "Home" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); stopRoll(); setDisc(home, true); return; } if (!m) return; e.preventDefault(); e.stopPropagation(); stopRoll();
      if (!W) { const q = e.shiftKey ? 0.25 : 0.05, val = value(), sq = [clamp(val[0] + m[0] * q) * 2 - 1, clamp(val[1] + m[1] * q) * 2 - 1]; setDisc(toDisc(sq[0], sq[1]), true); return; }
      /* a wheel: left and right turn it (Shift: to the next whole setting), up and down are how strongly */
      const mx = wheelMix(W, d), n = mx.n; let k = mx.k, pos = mx.k ? mx.a - 1 + mx.u : 0;
      if (m[0]) { if (k < 0.05) { k = 1; pos = m[0] > 0 ? 0 : n - 1; } else pos = e.shiftKey ? (m[0] > 0 ? Math.floor(pos + 1e-6) + 1 : Math.ceil(pos - 1e-6) - 1) : pos + m[0] * 0.125; }
      else k = clamp(k + m[1] * (e.shiftKey ? 0.5 : 0.1));
      const a = pos / n * 2 * Math.PI; setDisc([Math.sin(a) * k, Math.cos(a) * k], true); });
    el.addEventListener("pointerenter", () => { hot = true; wake(); }); el.addEventListener("pointerleave", () => { hot = false; });
    el.addEventListener("focus", () => { hot = true; wake(); }); el.addEventListener("blur", () => { hot = false; });
    draw();
    return { node: el, canvas: cv, glass: gcv, win: wcv, pad: PAD, get goo() { return { x: goo.x, y: goo.y, held: !!goo.hand, live: !!goo.raf }; }, pull(x, y) { gooPull(x, y); }, free() { gooFree(); }, polar: !!W, get value() { return value(); }, get shown() { return shown; }, get mix() { return W ? wheelMix(W, d) : null; }, get rolling() { return !!roll; }, get facing() { return facing; }, roll(vx, vy) { rollOn([vx, vy]); },
      set(a, b) { stopRoll(); d = W ? unit([a, b]) : toDisc(clamp(a) * 2 - 1, clamp(b) * 2 - 1); draw(); }, redraw(t) { draw(t); },
      turn(nx, ny, th) { ext = th == null ? null : { n: [nx, ny], th }; } };   // the whole ball turned by th toward (nx, ny), its face going round the back; shown at the next set or redraw. null: as it lies
  }

  /* ---------- one play mark for every play knob (Behnam, 18 Dec 2026, 4:18 PM: "have all instances of the play button be the new
     knob version, retire the various stylized versions"): a plain triangle with rounded corners, drawn at the origin, radius r */
  function playMark(g, r, ink) { g.save(); g.fillStyle = g.strokeStyle = ink || "#fff8ec"; g.lineJoin = "round"; g.lineWidth = r * 0.16;
    g.beginPath(); g.moveTo(-r * 0.3, -r * 0.44); g.lineTo(r * 0.5, 0); g.lineTo(-r * 0.3, r * 0.44); g.closePath(); g.fill(); g.stroke(); g.restore(); }

  /* ---------- an eye, for the knob that opens the controls (same day: "have the inner gradient look like an eye that, when the
     cursor gets close will look toward the cursor ... when you hover over the eye knob it blinks and is replaced with the word
     \"style\""). Drawn at the origin in a window of radius r: the sky's own colours for the lids, an opening between them
     (open 0..1), and in it the eye (flat: a white, an iris in one of the sky's colours, the pupil, a glint), its iris off centre by
     (lx, ly), -1..1; or, with o.word, the word in its stead. The lids' edges are drawn last, so a shut eye is a line. */
  const mixHex = (a, b, u) => "#" + [1, 3, 5].map((i) => Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), u)).toString(16).padStart(2, "0")).join("");
  function eye(g, r, o) {
    const open = clamp(o.open == null ? 1 : o.open), wide = o.word ? 0.8 : 0.58, aw = r * 0.96, ah = r * wide * open;
    const lens = (h) => { g.beginPath(); g.moveTo(-aw, 0); g.quadraticCurveTo(0, -2 * h, aw, 0); g.quadraticCurveTo(0, 2 * h, -aw, 0); g.closePath(); };
    const lid = g.createLinearGradient(0, -r, 0, r); lid.addColorStop(0, SKY[0]); lid.addColorStop(1, SKY[1]); g.fillStyle = lid; g.fillRect(-r, -r, 2 * r, 2 * r);   // the lids: the sky's upper colours,
    g.fillStyle = "rgba(14,8,24,.3)"; g.fillRect(-r, -r, 2 * r, 2 * r);                                                                                     // a shade deeper
    if (ah > 0.4) { g.save(); lens(ah); g.clip();
      if (o.word) { sky(g, -r, -r, 2 * r, 2 * r); if (o.drawWord) o.drawWord(g, r); }
      else { const ri = r * 0.46, ta = o.turn || 0, tc = Math.cos(ta), ts = Math.sin(ta);   // turn: the eye rolled by that angle as a ball (o.side: sideways), its iris going over the rim and round the back
        const ix = o.turn != null && o.side ? r * 1.0 * ts : (o.lx || 0) * r * 0.3, iy = o.turn != null && !o.side ? r * 0.95 * ts : -(o.ly || 0) * r * 0.22;
        /* flat shapes, as a drawn eye has (Behnam, 18 Dec 2026, 4:44 PM: "slightly less... lifelike? A little bit more in a simplified,
           animated style"): one white, one iris colour, a large pupil, one round glint; no gradients, no lid shadow */
        /* the white is glass, as the knobs are (same day, 5:18 PM: "can the white of the eye actually be the same semi translucent/opaque
           as the rest of the knobs?"): the lids' colour is taken out of the opening and a thin white laid in */
        g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.fillRect(-r, -r, 2 * r, 2 * r); g.globalCompositeOperation = "source-over";
        g.fillStyle = "rgba(251,244,238,.3)"; g.fillRect(-r, -r, 2 * r, 2 * r);
        if (tc > 0.02) { g.save(); g.translate(ix, iy); if (o.turn != null) g.scale(o.side ? tc : 1, o.side ? 1 : tc);   // seen from the side the iris is an ellipse; from behind there is none
          g.fillStyle = mixHex(SKY[1], SKY[2], 0.3); g.beginPath(); g.arc(0, 0, ri, 0, 2 * Math.PI); g.fill();
          g.strokeStyle = "#1c1024"; g.lineWidth = Math.max(1.2, r * 0.07); g.stroke();
          g.fillStyle = "#1c1024"; g.beginPath(); g.arc(0, 0, ri * (o.pupil || 0.52), 0, 2 * Math.PI); g.fill();
          g.fillStyle = "#ffffff"; g.beginPath(); g.arc(-ri * 0.34, -ri * 0.36, ri * 0.2, 0, 2 * Math.PI); g.fill(); g.restore(); } }
      g.restore(); }
    g.save(); g.lineCap = "round"; g.strokeStyle = "#fff4e4"; const h = Math.max(ah, 0.01);
    g.lineWidth = Math.max(1.4, r * 0.1); g.lineJoin = "round"; g.beginPath(); g.moveTo(-aw, 0); g.quadraticCurveTo(0, -2 * h, aw, 0); g.quadraticCurveTo(0, 2 * h, -aw, 0); g.closePath(); g.stroke(); g.restore();   // one even line round the eye
  }

  /* the frame the word "style" once stood in, one per kind of face (serif, pixel, gothic, seal), back for the opening's plates
     (Behnam, 18 Dec 2026, 5:17 PM: "can you use the border styling of the old \"styles\", just for this opening?"). unit: the
     measure its strokes follow (else the frame's height); under: a seal is filled with this and outlined, not cut */
  const MARKS = { "Grenze Gotisch": "gothic", "Jacquard 24": "seal", "Pixelify Sans": "pixel", "Doto": "pixel", "Handjet": "pixel", "Workbench": "pixel", "Silkscreen": "pixel", "Press Start 2P": "pixel", "VT323": "pixel" };
  function markKind(fam) { return MARKS[fam] || (/gotisch|fraktur|blackletter|unifraktur/i.test(fam || "") ? "gothic" : /pixel|mono|bit/i.test(fam || "") ? "pixel" : "serif"); }
  function diamond(g, x, y, r) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); }
  function frame(g, kind, x, y, w, h, ink, unit, under) {
    g.save(); g.fillStyle = g.strokeStyle = ink; g.lineJoin = "miter"; const u = unit || h; let cut = false;
    if (kind === "pixel") { const c0 = Math.max(1, u * 0.1), nx = Math.max(6, Math.round(w / c0)), ny = Math.max(4, Math.round(h / c0)), cx = w / nx, cy = h / ny, px = (i, j) => g.fillRect(x + i * cx - 0.3, y + j * cy - 0.3, cx + 0.6, cy + 0.6);
      for (let i = 1; i < nx - 1; i++) { px(i, 0); px(i, ny - 1); } for (let j = 1; j < ny - 1; j++) { px(0, j); px(nx - 1, j); } }
    else if (kind === "gothic") { g.lineWidth = u * 0.06; g.strokeRect(x, y, w, h); g.lineWidth = u * 0.028; const d = u * 0.13; g.strokeRect(x + d, y + d, w - 2 * d, h - 2 * d);
      for (const [a, b] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) diamond(g, a, b, u * 0.13); for (const [a, b] of [[x + w / 2, y], [x + w / 2, y + h], [x, y + h / 2], [x + w, y + h / 2]]) diamond(g, a, b, u * 0.075); }
    else if (kind === "seal") { g.beginPath(); const n = 72, per = 2 * (w + h);
      for (let q = 0; q <= n; q++) { let d = q / n * per, px, py; if (d < w) { px = x + d; py = y; } else if (d < w + h) { px = x + w; py = y + d - w; } else if (d < 2 * w + h) { px = x + w - (d - w - h); py = y + h; } else { px = x; py = y + h - (d - 2 * w - h); }
        const o = u * (0.07 + 0.05 * Math.sin(q * 1.9 + 1) + 0.03 * Math.sin(q * 0.7)), ax = px - (x + w / 2), ay = py - (y + h / 2), l = Math.hypot(ax, ay) || 1; g[q ? "lineTo" : "moveTo"](px + ax / l * o, py + ay / l * o); }
      g.closePath(); if (under) { g.fillStyle = under; g.fill(); g.lineWidth = u * 0.055; g.stroke(); } else { g.fill(); cut = true; } }
    else { g.lineWidth = u * 0.055; g.strokeRect(x, y, w, h); const b = u * 0.2, t = u * 0.075;
      for (const sx of [0, 1]) for (const sy of [0, 1]) g.fillRect(x + sx * w - b, y + sy * h - t / 2, 2 * b, t); }
    g.restore(); return cut;
  }

  /* ---------- overlays: drawn over the finished frame, in the canvas's own pixels */
  let trailC = null, dotC = null, dotKey = "", starLog = [];
  function overlay(ctx, scene, t, fx, boxes, playing) {
    const cv = ctx.canvas, W = cv.width, H = cv.height, k = W / scene.W, u = Math.min(W, H) / 1080;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    /* trails: a long exposure. What was bright stays a while, so words and grass drag their light */
    if (fx.trails > 0.01) {
      if (!trailC || trailC.width !== W || trailC.height !== H) { trailC = document.createElement("canvas"); trailC.width = W; trailC.height = H; }
      const b = trailC.getContext("2d");
      if (playing) { b.globalCompositeOperation = "destination-out"; b.fillStyle = `rgba(0,0,0,${(0.26 - 0.14 * fx.trails).toFixed(3)})`; b.fillRect(0, 0, W, H); }
      b.globalCompositeOperation = "lighten"; b.drawImage(cv, 0, 0);
      ctx.globalCompositeOperation = "lighten"; ctx.globalAlpha = 0.5 * fx.trails; ctx.drawImage(trailC, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    } else trailC = null;
/* no constellation: the hairlines between the words just spoken are taken out (Behnam, 18 Dec 2026: "fully remove the constellation variable ... the way we did the melodic line") */
    /* print: two inks and a dot screen, as a risograph lays them */
    if (fx.print > 0.01) {
      ctx.globalCompositeOperation = "color"; ctx.globalAlpha = 0.45 * fx.print; const gr = ctx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#2b3f8f"); gr.addColorStop(1, "#e2552f"); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      const cell = Math.max(4, Math.round(7 * u)), key = cell + "";
      if (dotKey !== key) { dotKey = key; dotC = document.createElement("canvas"); dotC.width = dotC.height = cell * 2; const d = dotC.getContext("2d"); d.fillStyle = "#fff"; d.fillRect(0, 0, cell * 2, cell * 2); d.fillStyle = "#3a2a2a";
        for (const [x, y] of [[cell / 2, cell / 2], [cell * 1.5, cell * 1.5]]) { d.beginPath(); d.arc(x, y, cell * 0.36, 0, 6.283); d.fill(); } }
      ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 0.3 * fx.print; ctx.fillStyle = ctx.createPattern(dotC, "repeat"); ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }


  /* The faces on a glass die (Behnam, 18 Dec 2026: "almost the exact same look as the spheres but instead of a sphere have it be
     like one of those 12-16-or 20 sided die used in DnD, where some sample of the faces are the same translucent silhouette as
     the three spheres"). Twenty sides, a face of type on each (the list goes round again if it is shorter). It is turned by hand
     like a ball; let go moving it tumbles on and slows; it always settles with one side square to the eye, and that side's face
     is the one chosen. A press that does not move gives the face as made. o.items, o.index, o.home, o.weight(f), o.onInput(i). */
  function die(host, o) {
    const SIZE = o.size || 108, C = SIZE / 2, R = C - 5, dpr = Math.min(2, root.devicePixelRatio || 1), N = o.items.length;
    const still = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = document.createElement("div"); el.className = "pball pdie"; el.tabIndex = 0; el.setAttribute("role", "spinbutton"); el.setAttribute("aria-label", o.label || "face"); el.style.width = el.style.height = SIZE + "px";
    const cv = document.createElement("canvas"); cv.width = cv.height = SIZE * dpr; const g0 = cv.getContext("2d"); g0.scale(dpr, dpr); el.append(cv); host.append(el); let g = g0;
    const gb = document.createElement("canvas"), wb = document.createElement("canvas"); gb.width = gb.height = wb.width = wb.height = SIZE * dpr; const g1 = gb.getContext("2d"), g2 = wb.getContext("2d"); g1.scale(dpr, dpr); g2.scale(dpr, dpr);   // the glass apart from the front side's picture, as the balls have them
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
    const mm = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return r; };
    const tr = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
    const rot = (ax, an) => { const [x, y, z] = nrm(ax), c = Math.cos(an), s = Math.sin(an), t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
    const PHI = (1 + Math.sqrt(5)) / 2, V = [];
    for (const a of [-1, 1]) for (const b of [-PHI, PHI]) { V.push(nrm([0, a, b])); V.push(nrm([a, b, 0])); V.push(nrm([b, 0, a])); }
    const EDGE = 2 / Math.hypot(1, PHI), F = [];
    for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let c = b + 1; c < 12; c++) { const near = (p, q) => Math.abs(Math.hypot(...sub(V[p], V[q])) - EDGE) < 0.01;
      if (near(a, b) && near(b, c) && near(a, c)) { const cen = [(V[a][0] + V[b][0] + V[c][0]) / 3, (V[a][1] + V[b][1] + V[c][1]) / 3, (V[a][2] + V[b][2] + V[c][2]) / 3], n = nrm(cen), u = nrm(sub(V[a], cen)); F.push({ v: [a, b, c], cen, n, u, r: cross(u, n) }); } }
    F.sort((p, q) => (q.n[1] - p.n[1]) || (Math.atan2(p.n[0], p.n[2]) - Math.atan2(q.n[0], q.n[2])));          // from the top round and down, so a step goes to a side close by
    const faceOf = (i) => { for (let k = 0; k < F.length; k++) if (k % N === i) return k; return 0; }, square = (k) => [...F[k].r, ...F[k].u, ...F[k].n];   // the turn that sets side k square to the eye, upright
    let M = square(faceOf(o.index || 0)), target = M.slice(), want = faceOf(o.index || 0), w = [0, 0, 0], drag = null, anim = 0, last = (o.index || 0), front = want;
    function draw() { for (let part = 0; part < 3; part++) { g = part === 1 ? g1 : part === 2 ? g2 : g0; paint(part); } g = g0; el.setAttribute("aria-valuetext", o.items[front % N]); if (o.onDraw) o.onDraw(); }
    function paint(part) { const pic = part !== 1, body = part !== 2;
      g.clearRect(0, 0, SIZE, SIZE); const P = V.map((v) => mv(M, v)), X = (p) => C + p[0] * R, Y = (p) => C - p[1] * R, fs = F.map((f, k) => ({ k, n: mv(M, f.n) })).sort((a, b) => a.n[2] - b.n[2]);
      front = fs[fs.length - 1].k; g.lineJoin = "round";
      const path = (f) => { g.beginPath(); g.moveTo(X(P[f.v[0]]), Y(P[f.v[0]])); g.lineTo(X(P[f.v[1]]), Y(P[f.v[1]])); g.lineTo(X(P[f.v[2]]), Y(P[f.v[2]])); g.closePath(); };
      for (const q of fs) { const f = F[q.k], z = q.n[2];
        if (z <= 0) { if (body) { path(f); g.strokeStyle = "rgba(255,255,255,.22)"; g.lineWidth = 0.8; g.stroke(); } continue; }                         // the far sides, seen through the glass
        const lit = Math.max(0, q.n[0] * -0.42 + q.n[1] * 0.5 + z * 0.76), fr = q.k === front && z > 0.9; path(f);
        if (!body && !fr) continue;
        if (fr) { if (pic) { g.save(); g.clip(); g.globalAlpha = 0.92; sky(g, 0, 0, SIZE, SIZE); g.restore(); } else { g.fillStyle = "rgba(236,228,250,.3)"; g.fill(); } if (body) { path(f); g.strokeStyle = "#f6efe4"; g.lineWidth = 2; g.stroke(); } }
        else { g.fillStyle = `rgba(236,228,250,${(0.16 + 0.34 * lit * lit).toFixed(3)})`; g.fill(); g.strokeStyle = `rgba(255,255,255,${(0.45 + 0.4 * z).toFixed(2)})`; g.lineWidth = 1.3; g.stroke(); }
        const al = clamp((z - 0.2) / 0.6); if (al <= 0.01 || (fr && !pic)) continue;
        const r3 = mv(M, f.r), u3 = mv(M, f.u), c3 = mv(M, f.cen), fam = o.items[q.k % N];
        g.save(); g.transform(r3[0], -r3[1], -u3[0], u3[1], X(c3), Y(c3)); g.globalAlpha = al * (q.k === front ? 1 : 0.7); g.textAlign = "center"; g.textBaseline = "middle";
        g.font = `${o.weight ? o.weight(fam) : 400} ${Math.round(R * 0.33)}px "${fam}", Georgia, serif`; g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 3; g.fillStyle = "#fff8ec"; g.fillText("Aa", 0, R * 0.04); g.restore(); }
    }
    const tell = () => { const i = front % N; if (i !== last) { last = i; o.onInput(i); } };
    function run() { cancelAnimationFrame(anim); let t0 = performance.now();
      const step = (now) => { const dt = Math.min(0.05, (now - t0) / 1000); t0 = now; let done = false;
        if (target == null) { const sp = Math.hypot(w[0], w[1], w[2]); if (sp > 1.4) { M = mm(rot(w, sp * dt), M); const f = Math.exp(-dt / 0.55); w = [w[0] * f, w[1] * f, w[2] * f]; }
          else { let best = 0, bz = -2; F.forEach((f, k) => { const z = mv(M, f.n)[2]; if (z > bz) { bz = z; best = k; } }); want = best; target = square(best); } }   // slowed, it falls onto the side now nearest the eye
        else { const D = mm(target, tr(M)), an = Math.acos(clamp((D[0] + D[4] + D[8] - 1) / 2, -1, 1));
          if (an < 0.006) { M = target.slice(); done = true; } else { const ax = [D[7] - D[5], D[2] - D[6], D[3] - D[1]]; M = mm(rot(Math.hypot(...ax) < 1e-6 ? [1, 0, 0] : ax, an * (1 - Math.exp(-dt * 9))), M); } }
        draw(); tell(); anim = done ? 0 : requestAnimationFrame(step); };
      anim = requestAnimationFrame(step); }
    const go = (k) => { want = ((k % F.length) + F.length) % F.length; target = square(want); if (still) { M = target.slice(); draw(); tell(); } else run(); };
    el.addEventListener("pointerdown", (e) => { if (e.button) return; cancelAnimationFrame(anim); anim = 0; drag = { x: e.clientX, y: e.clientY, moved: false, log: [[e.clientX, e.clientY, performance.now()]] }; el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation(); });
    el.addEventListener("pointermove", (e) => { if (!drag) return; if (e.pointerType !== "touch" && !(e.buttons & 1)) { drag = null; go(front); return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 4) return; drag.moved = true; drag.x = e.clientX; drag.y = e.clientY;
      drag.log.push([e.clientX, e.clientY, performance.now()]); if (drag.log.length > 6) drag.log.shift();
      const k = SIZE / el.getBoundingClientRect().width / R; M = mm(rot([1, 0, 0], dy * k), mm(rot([0, 1, 0], dx * k), M)); target = null; draw(); tell(); });      // the near side goes with the hand
    el.addEventListener("pointerup", () => { const q = drag; drag = null; if (!q) return; if (!q.moved) { go(faceOf(o.home || 0)); return; }
      const now = performance.now(), b = q.log[q.log.length - 1], a = q.log.find((k) => b[2] - k[2] <= 160) || b, dt = (b[2] - a[2]) / 1000, k = SIZE / el.getBoundingClientRect().width / R;
      if (still || now - b[2] > 140 || dt < 0.012) { go(front); return; } w = [(b[1] - a[1]) * k / dt, (b[0] - a[0]) * k / dt, 0]; const sp = Math.hypot(w[0], w[1]); if (sp > 16) w = [w[0] / sp * 16, w[1] / sp * 16, 0]; target = null; run(); });
    for (const ev of ["pointercancel", "lostpointercapture"]) el.addEventListener(ev, () => { if (drag) { drag = null; go(front); } });
    el.addEventListener("wheel", (e) => { e.preventDefault(); go(want + Math.sign(e.deltaY)); }, { passive: false });
    el.addEventListener("keydown", (e) => { const m = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
      if (e.key === "Home" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); go(faceOf(o.home || 0)); return; } if (!m) return; e.preventDefault(); e.stopPropagation(); go(want + m); });
    el.addEventListener("click", (e) => e.stopPropagation());
    draw();
    return { node: el, canvas: cv, glass: gb, win: wb, die: true, sides: F.length, get index() { return front % N; }, get turning() { return !!anim; }, get held() { return !!drag; }, spin(wx, wy) { w = [wx, wy, 0]; target = null; run(); },
      set(i) { cancelAnimationFrame(anim); anim = 0; want = faceOf(i); M = square(want); target = M.slice(); last = i; draw(); }, step(n) { go(want + n); }, redraw() { draw(); } };
  }


  /* ---------- the pointer as a dandelion clock, a seed let go, and a stalk of grass (18 Dec 2026). Glass like the balls: pale,
     see-through; the page paints them on the field's layer for things */
  function tuft(g, x, y, a, len, sp) { for (let q = -2; q <= 2; q++) { const b = a + q * sp; g.moveTo(x, y); g.lineTo(x + Math.cos(b) * len, y + Math.sin(b) * len); } }
  function dandelion(g, o) {
    const k = o.k, op = o.open, fold = Math.max(0, Math.min(1, (0.8 - op) / 0.5)), N = 18, L = k * (7 + 11 * op), t = o.time || 0, bx = ((o.bend || [0, 0])[0] || 0) * k, by = ((o.bend || [0, 0])[1] || 0) * k;
    g.save(); g.translate(o.x, o.y); g.lineCap = "round";
    g.strokeStyle = "rgba(246,239,228,.85)"; g.lineWidth = k * 1.7; { const sx = Math.sin(t * 1.1) * k * 1.6 + Math.sin(t * 2.7 + 1) * k * 0.6;   // the stem hangs from the head: its foot swings behind the lean of the hairs, and a little by itself
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(k * 3 + bx * 0.5 + sx * 0.4, k * 16 - by * 0.3, -k * 6 - bx * 1.5 + sx, k * 30 - by * 0.8); g.stroke(); }
    const gr = g.createRadialGradient(0, 0, k, 0, 0, L + k * 5); gr.addColorStop(0, "rgba(255,250,240,.34)"); gr.addColorStop(1, "rgba(255,250,240,0)"); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, L + k * 5, 0, 6.283); g.fill();
    g.strokeStyle = "rgba(255,250,240,.95)"; g.lineWidth = k * 1.1; g.beginPath();
    for (let i = 0; i < N; i++) { if (i % 2 && (i >> 1) < (o.lost || 0)) continue;
      let a = i / N * 6.283 + 0.3 * Math.sin(i * 12.9898) + Math.sin(t * 1.7 + i) * 0.05; const d = Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)); a = -Math.PI / 2 + d * (1 - 0.74 * fold);   // a press folds the hairs upward, as a hand closes
      const l = L * (0.84 + 0.16 * Math.sin(i * 78.233)), sw = 0.7 + 0.5 * Math.abs(Math.sin(i * 39.3)), x = Math.cos(a) * l + bx * sw, y = Math.sin(a) * l + by * sw; a = Math.atan2(y - Math.sin(a) * l * 0.5, x - Math.cos(a) * l * 0.5);   // each hair bends its own amount with the hand's movement
      let x1 = x, y1 = y; for (const B of o.balls || []) { const ex = x1 - B.x, ey = y1 - B.y, d = Math.hypot(ex, ey); if (d < B.r && d > 0.5) { const m = Math.min(l * 0.8, (B.r - d) * 0.65); x1 += ex / d * m; y1 += ey / d * m; } }   // on a ball the hairs give way round it, as a brush's do on anything round
      if (x1 !== x || y1 !== y) a = Math.atan2(y1 - y * 0.5, x1 - x * 0.5);
      g.moveTo(0, 0); g.quadraticCurveTo(x * 0.5 - bx * sw * 0.42, y * 0.5 - by * sw * 0.42, x1, y1); tuft(g, x1, y1, a, k * (1.8 + 3 * op) * (1 - 0.6 * fold), 0.44 * (1 - 0.6 * fold)); }
    g.stroke(); g.fillStyle = "#f6efe4"; g.beginPath(); g.arc(0, 0, k * 2.6, 0, 6.283); g.fill(); g.restore();
  }
  function seed(g, x, y, k, rot, al) { g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = Math.max(0, Math.min(1, al)); g.lineCap = "round"; g.strokeStyle = "rgba(255,250,240,.95)"; g.fillStyle = "#f6efe4"; g.lineWidth = k * 1.1;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -k * 10); tuft(g, 0, -k * 10, -Math.PI / 2, k * 5, 0.46); g.stroke(); g.beginPath(); g.ellipse(0, k * 1.2, k * 1.1, k * 2, 0, 0, 6.283); g.fill(); g.restore(); }
  function stalk(g, x, y0, h, k, o) {
    if (h < k * 1.5) return; const lean = (o.lean || 0) * h + (o.sway || 0), wb = k * (2.4 + 1.6 * (o.fat == null ? 0.5 : o.fat)), tx = x + lean, ty = y0 - h, cx = x + lean * 0.15, cy = y0 - h * 0.6;
    g.save(); if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = k * 16; } g.fillStyle = o.fill; g.strokeStyle = o.line; g.lineWidth = k; g.lineJoin = "round";
    g.beginPath(); g.moveTo(x - wb, y0); g.quadraticCurveTo(cx - wb * 0.7, cy, tx, ty); g.quadraticCurveTo(cx + wb * 0.7, cy, x + wb, y0); g.closePath(); g.fill(); g.stroke();
    if (h > k * 22) { const s = o.side || 1, bx = x + lean * 0.12, by = y0 - h * 0.36, lx = bx + s * h * 0.24, ly = by - h * 0.28;
      g.beginPath(); g.moveTo(bx, by + k * 3); g.quadraticCurveTo(bx + s * h * 0.17, by - h * 0.02, lx, ly); g.quadraticCurveTo(bx + s * h * 0.06, by - h * 0.11, bx, by - k * 3); g.closePath(); g.fill(); g.stroke(); }
    g.restore();
  }
  root.PieceStyle = { DIALS, WHEELS, TUGS, ENERGY, compose, playMark, eye, frame, markKind, fitPx, ball, die, pict, wheelMix, wheelSet, wheelDir, CHOICE, letters, playWord, motionAt, mixMotion, overlay, sky, skySet, skyGet: () => SKY.slice(), dandelion, seed, stalk };
})(window);
