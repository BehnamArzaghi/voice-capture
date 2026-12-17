/* A piece's style: what a visitor can turn (piece/viewer.html loads this; tools/piece.py copies it beside the page).

   Three composite dials, after Technically Speaking's three: each runs through anchor looks, with the piece as made at its
   middle, so one move changes many of the look's keys together. Two wheels, after Realms' light wheel (stage/ui/lightwheel.js):
   each wedge is a whole setting, the wheel turns under a fixed mark, neighbours blend, and the centre shows letters as they
   will be drawn. Four overlays drawn over the finished frame, which the dials bring in.

     PieceStyle.compose(P0, state)  -> { P, fx }     state = { dials: {weather, matter, voice}, wheels: {letters, motion}, font }
     PieceStyle.wheel(host, opts)   -> { node, set(pos), redraw() }
     PieceStyle.mark(g, scene, time)                 the play mark, for the words' pass
     PieceStyle.overlay(ctx, scene, t, fx, boxes, playing) */
(function (root) {
  "use strict";
  const clamp = (v, a, b) => Math.min(b == null ? 1 : b, Math.max(a == null ? 0 : a, v)), lerp = (a, b, u) => a + (b - a) * u;
  const RANGE = { sunNight: [0, 1], sunTex: [0, 1], sunFlow: [0, 1], sunWordTex: [0, 1], sunCouple: [0, 1], sunMist: [0, 2.5], sunWind: [0, 2], sunLife: [0, 2.5], sunLit: [0.3, 1.6],
    sunContrast: [2, 7], linger: [0, 1], ripple: [0, 1], sway: [0, 1], shimmer: [0, 1], glow: [0, 1], enterMs: [0, 900], ghost: [0, 0.4] };
  const EXPRESSIVE = ["weightAmt", "sizeAmt", "lift", "tilt", "stretch", "attack", "emphasis", "trace"];
  /* sway is out of the public page and held at zero (Behnam, 17 Dec 2026: with some of the other energies it made the words
     "illegibly glitchy"); its column stays so the five keep the studio's order */
  const ENERGY = { still: [0, 0, 0, 0, 0], echo: [0.45, 0.8, 0, 0, 0.15], tide: [1, 0.3, 0, 0, 0], ember: [0.7, 0.35, 0, 0.2, 0.85], charge: [0.5, 0.2, 0, 0.8, 0.3], chorus: [1, 0.65, 0, 0.15, 0.45] };
  const LIVE = ["linger", "ripple", "sway", "shimmer", "glow"], en = (n) => Object.fromEntries(LIVE.map((k, i) => [k, ENERGY[n][i]]));

  /* the dials: [low anchor, high anchor]; the middle is the piece as made. `exp` scales the look's own voice-to-type amounts;
     keys under fx bring an overlay in. A choice (a word, not a number) is taken once the dial is past half way to its anchor. */
  const DIALS = [
    { key: "weather", tip: "From a clear, still evening to a night of wind and mist that drags the light.",
      lo: { sunNight: 0, sunMist: 0.2, sunWind: 0, sunLife: 0.5, sunLit: 1.3, sunFlow: 0.15 },
      hi: { sunNight: 1, sunMist: 2.5, sunWind: 2, sunLife: 2.2, sunLit: 0.7, sunFlow: 1, fx: { trails: 1, stars: 1 } } },
    { key: "matter", tip: "From a fine drawn line to coarse pixels under a two-ink print screen.",
      lo: { sunTex: 0, sunWordTex: 0 },
      hi: { sunTex: 1, sunWordTex: 0.7, fx: { print: 1, ribbon: 1 } } }];
  /* the voice dial is gone (Behnam, 17 Dec 2026: "for the three sliders remove the 'voice' one"); its two overlays ride on the
     other two: the stars come out with the night, the voice's line with the print */

  /* the wheels: wedge 0 is the piece as made; the rest are whole settings of the keys in the studio's "words in the field"
     and "motion" sections */
  const WHEELS = {
    letters: { label: "letters", sun: true, tip: "letters\n\nTurn the wheel: how the letters are made and how they stand in the field. The centre shows them.", at: [
      { name: "as made" },
      { name: "drawn", set: { sunLetters: "drawn", sunDepth: "front", sunCouple: 0, sunWordTex: 0, sunLit: 1, sunContrast: 4.5, sunMist: 1, sunWind: 0.6, sunLife: 1 } },
      { name: "stamped", set: { sunLetters: "stamped", sunDepth: "among", sunCouple: 0.3, sunWordTex: 0.7, sunLit: 1, sunContrast: 4.5, sunMist: 0.6, sunWind: 1, sunLife: 1 } },
      { name: "sown", set: { sunLetters: "sown", sunDepth: "among", sunCouple: 0.6, sunWordTex: 0.9, sunLit: 0.8, sunContrast: 3.5, sunMist: 1.6, sunWind: 1.4, sunLife: 1.5 } },
      { name: "cel", set: { sunLetters: "cel", sunDepth: "front", sunCouple: 0.5, sunWordTex: 0.15, sunLit: 1.2, sunContrast: 4.5, sunMist: 0.4, sunWind: 0.8, sunLife: 1.2 } },
      { name: "ember", set: { sunLetters: "ember", sunDepth: "among", sunCouple: 1, sunWordTex: 0.35, sunLit: 0.5, sunContrast: 3, sunMist: 2, sunWind: 0.3, sunLife: 2 } }] },
    motion: { label: "motion", tip: "motion\n\nTurn the wheel: how the words arrive and what they do once typed. The centre plays it.", at: [
      { name: "as made" },
      { name: "still", set: Object.assign({ unit: "word", entrance: "instant", after: "settle", enterMs: 0, ghost: 0 }, en("still")) },
      { name: "echo", set: Object.assign({ unit: "letter", entrance: "fade", after: "live", enterMs: 220, ghost: 0 }, en("echo")) },
      { name: "tide", set: Object.assign({ unit: "syllable", entrance: "rise", after: "live", enterMs: 340, ghost: 0.15 }, en("tide")) },
      { name: "ember", set: Object.assign({ unit: "letter", entrance: "blur", after: "live", enterMs: 420, ghost: 0 }, en("ember")) },
      { name: "charge", set: Object.assign({ unit: "letter", entrance: "scale", after: "live", enterMs: 160, ghost: 0 }, en("charge")) },
      { name: "chorus", set: Object.assign({ unit: "syllable", entrance: "fade", after: "live", enterMs: 260, ghost: 0.1 }, en("chorus")) },
      { name: "breathe", set: Object.assign({ unit: "word", entrance: "blur", after: "breathe", enterMs: 520, ghost: 0.25 }, en("still")) }] } };

  /* where a wheel stands: the setting it is on, the next one, and how far between (neighbours blend all the way, with no hold) */
  function wheelAt(w, pos) { const n = w.at.length, p = ((pos % n) + n) % n, i = Math.floor(p), f = p - i; return { a: i, b: (i + 1) % n, u: f }; }
  function wheelName(w, pos) { const s = wheelAt(w, pos), A = w.at[s.a].name, B = w.at[s.b].name; return s.u < 0.02 ? A : s.u > 0.98 ? B : s.u < 0.5 ? A + " → " + B : B + " ← " + A; }

  function compose(P0, st) {
    const VC = root.VC, base = VC.params(P0), P = JSON.parse(JSON.stringify(P0)), fx = { trails: 0, print: 0, ribbon: 0, stars: 0 }, sun = +base.sun > 0;
    const val = (k) => (P[k] != null ? P[k] : base[k]);
    const put = (k, v) => { if (!sun && k.slice(0, 3) === "sun") return; P[k] = typeof v === "number" && RANGE[k] ? +clamp(v, RANGE[k][0], RANGE[k][1]).toFixed(3) : v; };
    for (const [id, w] of Object.entries(WHEELS)) {
      if (w.sun && !sun) continue;
      const s = wheelAt(w, (st.wheels || {})[id] || 0), A = w.at[s.a].set, B = w.at[s.b].set, keys = Object.keys(A || B || {});
      if (!A && !B) continue;
      for (const k of keys) { const a = A ? A[k] : base[k], b = B ? B[k] : base[k];
        put(k, typeof a === "number" && typeof b === "number" ? lerp(a, b, s.u) : s.u < 0.5 ? a : b); }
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
    P.sway = 0; for (const sp of P.spans || []) if (sp.look && sp.look.sway) sp.look.sway = 0; return { P, fx };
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
  const SKY = ["#4a3466", "#b0587a", "#f0a04a"];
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

  /* ---------- the wheel (after Realms' light wheel): a small disc that writes the setting's name as the setting draws it, inside
     a ring of marks, one a setting, that turns under a fixed mark at the top. Between two settings both names show, blended. */
  const rad = (d) => d * Math.PI / 180;
  function wheel(host, o) {
    const W = o.wheel, N = W.at.length, STEP = 360 / N, SIZE = o.size || 108, C = SIZE / 2, RO = C - 4, RI = o.wedge ? RO * 0.6 : RO - 3, RC = RI - 3, dpr = Math.min(2, root.devicePixelRatio || 1);
    const still = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = document.createElement("div"); el.className = "pwheel"; el.tabIndex = 0; el.setAttribute("role", "slider"); el.setAttribute("aria-label", W.label);
    el.setAttribute("aria-valuemin", "0"); el.setAttribute("aria-valuemax", String(N)); el.setAttribute("data-tip", W.tip); el.style.width = el.style.height = SIZE + "px";
    const cv = document.createElement("canvas"); cv.width = cv.height = SIZE * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr); g.__dpr = dpr;
    el.append(cv); host.append(el);
    const REST = 1.9;   // at rest the centre holds the word once it has arrived
    const wrap = (p) => ((p % N) + N) % N;
    let pos = 0, view = 0, raf = 0, drag = null, hot = false, anim = 0, wakeUntil = 0, goalNow = null, shown = 0, tiles = [];
    /* the outer ring (Behnam, 17 Dec 2026: "the outer wheels in the first version felt and moved better ... avoid the inner
       hexagon shape though, find a happy medium between the two"): one round band, each setting's picture riding on it, the
       band turning with the hand; no wedge has an edge of its own, so nothing reads as a polygon */
    function tilesMake() { tiles = !o.wedge ? [] : W.at.map((_, i) => { const t = document.createElement("canvas"); t.width = t.height = SIZE * dpr; const tg = t.getContext("2d"); tg.scale(dpr, dpr); tg.__dpr = dpr;
      o.wedge(tg, i, C, C - (RO + RI) / 2, (RO - RI) * 0.5); return t; }); }
    const band = (a0, a1) => { const p = new Path2D(); p.arc(C, C, RO, rad(a0 - 90), rad(a1 - 90)); p.arc(C, C, RI, rad(a1 - 90), rad(a0 - 90), true); p.closePath(); return p; };
    /* the name in the centre is one name: it changes once the turn is well past half way, and holds against small moves back */
    function nameAt() { const q = wheelAt(W, view); if (shown !== q.a && shown !== q.b) shown = q.u < 0.5 ? q.a : q.b; else if (shown === q.a && q.u > 0.62) shown = q.b; else if (shown === q.b && q.u < 0.38) shown = q.a; return shown; }
    function draw(time) {
      g.clearRect(0, 0, SIZE, SIZE);
      g.save(); g.beginPath(); g.arc(C, C, RC, 0, 2 * Math.PI); g.clip(); sky(g, C - RC, C - RC, RC * 2, RC * 2); o.centre(g, wrap(view), time || 0, C, C, RC, nameAt()); g.restore();
      g.beginPath(); g.arc(C, C, RC, 0, 2 * Math.PI); g.lineWidth = 1; g.strokeStyle = "rgba(246,239,228,.4)"; g.stroke();
      if (o.wedge) {
        g.fillStyle = "rgba(24,14,34,.5)"; g.fill(band(0, 360), "evenodd");
        const lit = g.createRadialGradient(C, C, RI, C, C, RO); lit.addColorStop(0, "rgba(255,138,60,.5)"); lit.addColorStop(1, "rgba(255,138,60,.12)"); g.fillStyle = lit; g.fill(band(-STEP / 2, STEP / 2));
        tiles.forEach((t, i) => { let a = (i - view) * STEP; a = ((a + 540) % 360) - 180; const near = clamp(1 - Math.abs(a) / STEP);
          g.save(); g.translate(C, C); g.rotate(rad(a)); g.globalAlpha = 0.5 + 0.5 * near; g.drawImage(t, -C, -C, SIZE, SIZE); g.restore(); });
        g.beginPath(); g.arc(C, C, RO, 0, 2 * Math.PI); g.lineWidth = 1; g.strokeStyle = "rgba(246,239,228,.22)"; g.stroke();
      } else for (let i = 0; i < N; i++) { let a = (i - view) * STEP; a = ((a + 540) % 360) - 180; const near = clamp(1 - Math.abs(a) / STEP), r = 1.4 + 1.2 * near;
        g.beginPath(); g.arc(C + (RO - 0.5) * Math.sin(rad(a)), C - (RO - 0.5) * Math.cos(rad(a)), r, 0, 2 * Math.PI); g.fillStyle = `rgba(246,239,228,${(0.45 + 0.55 * near).toFixed(2)})`; g.fill(); }
      g.beginPath(); g.moveTo(C - 4, 0); g.lineTo(C + 4, 0); g.lineTo(C, 5); g.closePath(); g.fillStyle = "#ff8a3c"; g.fill();
      const nm = wheelName(W, view); el.setAttribute("aria-valuenow", wrap(view).toFixed(2)); el.setAttribute("aria-valuetext", nm);
    }
    /* the centre moves only while attention is on the wheel, or just after a turn */
    function loop(ts) { anim = 0; const on = o.live && !still && (hot || drag || ts < wakeUntil); draw(on ? ts / 1000 : REST); if (on) anim = requestAnimationFrame(loop); }
    const wake = () => { wakeUntil = performance.now() + 3400; if (!anim) anim = requestAnimationFrame(loop); };
    const near = (from, to) => { let d = wrap(to) - wrap(from); if (d > N / 2) d -= N; if (d < -N / 2) d += N; return from + d; };
    function turnTo(p) { cancelAnimationFrame(raf); const goal = near(view, p); goalNow = goal;
      const step = () => { const d = goal - view; if (Math.abs(d) < 0.004) { goalNow = null; view = pos = wrap(goal); wake(); o.onInput(pos); return; } view += d * 0.22; wake(); o.onInput(wrap(view)); raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step); }
    const stepBy = (m, whole) => { const from = goalNow != null ? goalNow : view; turnTo(whole ? Math.round(from) + m : from + m * 0.125); };
    const ang = (e) => { const r = el.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
    const hitI = (e) => { if (!o.wedge) return null; const r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) * SIZE / r.width;
      if (d < RI || d > RO + 4) return null; return wrap(Math.round(view + Math.atan2(dx, -dy) * 180 / Math.PI / STEP)); };
    el.addEventListener("pointerdown", (e) => { if (e.button) return; cancelAnimationFrame(raf); goalNow = null; const r = el.getBoundingClientRect();
      drag = { a: ang(e), moved: false, side: e.clientX - (r.left + r.width / 2) >= 0 ? 1 : -1, i: hitI(e) }; el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation(); });
    el.addEventListener("pointermove", (e) => { if (!drag) return; if (e.pointerType !== "touch" && !(e.buttons & 1)) { end(); return; }
      let d = ang(e) - drag.a; d = ((d + 540) % 360) - 180; if (!drag.moved && Math.abs(d) > 2) drag.moved = true;
      if (drag.moved) { drag.a = ang(e); view += o.wedge ? -d / STEP : d / 150; pos = wrap(view); wake(); o.onInput(pos); } });   // with a ring, the ring follows the hand
    const end = () => { if (!drag) return; const d = drag; drag = null; if (d.moved) return; if (d.i != null) turnTo(d.i); else stepBy(d.side, true); };   // a press with no turn: the next setting on that side
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(ev, end);
    el.addEventListener("click", (e) => e.stopPropagation());
    el.addEventListener("wheel", (e) => { e.preventDefault(); cancelAnimationFrame(raf); goalNow = null; view += e.deltaY / (e.deltaMode ? 3 : 120) * 0.2; pos = wrap(view); wake(); o.onInput(pos); }, { passive: false });
    el.addEventListener("keydown", (e) => { const m = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key]; if (!m) return; e.preventDefault(); e.stopPropagation(); stepBy(m, e.shiftKey); });
    el.addEventListener("pointerenter", () => { hot = true; wake(); }); el.addEventListener("pointerleave", () => { hot = false; });
    el.addEventListener("focus", () => { hot = true; wake(); }); el.addEventListener("blur", () => { hot = false; });
    tilesMake(); draw(REST);
    return { node: el, get pos() { return pos; }, get shown() { return shown; }, set(p) { cancelAnimationFrame(raf); goalNow = null; view = pos = wrap(p); draw(REST); }, redraw() { tilesMake(); draw(REST); } };
  }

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
    sky.addColorStop(0, mixc([122, 95, 176], [10, 12, 40], night)); sky.addColorStop(1, mixc([255, 170, 84], [36, 30, 78], night)); a.fillStyle = sky; a.fillRect(0, 0, n, n);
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
  function ball(host, o) {
    const SIZE = o.size || 108, C = SIZE / 2, R = C - 4, dpr = Math.min(2, root.devicePixelRatio || 1);
    const el = document.createElement("div"); el.className = "pball"; el.tabIndex = 0; el.setAttribute("role", "slider"); el.setAttribute("aria-label", "weather and matter"); el.setAttribute("data-tip", o.tip || ""); el.style.width = el.style.height = SIZE + "px";
    const cv = document.createElement("canvas"); cv.width = cv.height = SIZE * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr); el.append(cv); host.append(el);
    let x = (o.value || [0.5, 0.5])[0], y = (o.value || [0.5, 0.5])[1], drag = null;
    const toDisc = (sx, sy) => { const l2 = Math.hypot(sx, sy), li = Math.max(Math.abs(sx), Math.abs(sy)), k = l2 ? li / l2 : 0; return [sx * k, sy * k]; };          // square -> disc
    const toSquare = (vx, vy) => { let l2 = Math.hypot(vx, vy); if (l2 > 1) { vx /= l2; vy /= l2; l2 = 1; } const li = Math.max(Math.abs(vx), Math.abs(vy)), k = li ? l2 / li : 0; return [vx * k, vy * k]; };
    /* the ball is turned, not a dot moved (his clarification: "when you click and drag on the magic 8 ball itll look and feel
       like you're re-orienting/pointing its face in a different direction"): the window is a patch of the sphere, 30 degrees
       wide, facing the way the two values say; it slides toward the rim and foreshortens as a face turning away does, and
       rings around it on the sphere show the turn. Where the face points is the point on the grid. */
    const VM = 0.74, AL = rad(30);
    function ring(n, u, w, al) { g.beginPath(); let pen = false;
      for (let q = 0; q <= 72; q++) { const t = q / 72 * 2 * Math.PI, ca = Math.cos(al), sa = Math.sin(al), px = n[0] * ca + (u[0] * Math.cos(t) + w[0] * Math.sin(t)) * sa, py = n[1] * ca + (u[1] * Math.cos(t) + w[1] * Math.sin(t)) * sa, pz = n[2] * ca + (u[2] * Math.cos(t) + w[2] * Math.sin(t)) * sa;
        if (pz < 0) { pen = false; continue; } g[pen ? "lineTo" : "moveTo"](C + px * R, C - py * R); pen = true; } }
    function draw() {
      g.clearRect(0, 0, SIZE, SIZE);
      const sph = g.createRadialGradient(C - R * 0.35, C - R * 0.4, R * 0.1, C, C, R); sph.addColorStop(0, "#4a4352"); sph.addColorStop(0.55, "#18141d"); sph.addColorStop(1, "#060508");
      g.fillStyle = sph; g.beginPath(); g.arc(C, C, R, 0, 2 * Math.PI); g.fill();
      const v = toDisc(x * 2 - 1, y * 2 - 1).map((q) => q * VM), nz = Math.sqrt(Math.max(0, 1 - v[0] * v[0] - v[1] * v[1])), n = [v[0], v[1], nz];
      const l = Math.hypot(v[0], v[1]), u = l > 1e-6 ? [v[0] / l * nz, v[1] / l * nz, -l] : [1, 0, 0], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      g.save(); g.beginPath(); g.arc(C, C, R, 0, 2 * Math.PI); g.clip(); g.lineWidth = 1; g.strokeStyle = "rgba(246,239,228,.16)";
      for (const al of [50, 70, 90, 110, 130]) { ring(n, u, w, rad(al)); g.stroke(); }
      for (let q = 0; q < 6; q++) { const t = q * Math.PI / 6, m = [u[0] * Math.cos(t) + w[0] * Math.sin(t), u[1] * Math.cos(t) + w[1] * Math.sin(t), u[2] * Math.cos(t) + w[2] * Math.sin(t)];   // meridians through the face
        g.beginPath(); let pen = false; for (let k = -75; k <= 75; k += 5) { const a = rad(k); if (Math.abs(k) < 34) { pen = false; continue; } const px = n[0] * Math.cos(a) + m[0] * Math.sin(a), py = n[1] * Math.cos(a) + m[1] * Math.sin(a), pz = n[2] * Math.cos(a) + m[2] * Math.sin(a); if (pz < 0) { pen = false; continue; } g[pen ? "lineTo" : "moveTo"](C + px * R, C - py * R); pen = true; } g.stroke(); }
      g.restore();
      /* the window: the small sky, seen at the angle the face is turned to */
      const wx = C + n[0] * Math.cos(AL) * R, wy = C - n[1] * Math.cos(AL) * R, rw = R * Math.sin(AL) * 1.25, phi = Math.atan2(-v[1], v[0]);
      g.save(); g.beginPath(); g.arc(C, C, R, 0, 2 * Math.PI); g.clip(); g.translate(wx, wy); g.rotate(phi); g.scale(nz, 1); g.rotate(-phi); pict(g, x, y, 0, 0, rw);
      g.beginPath(); g.arc(0, 0, rw, 0, 2 * Math.PI); g.lineWidth = 2; g.strokeStyle = "#f6efe4"; g.stroke(); g.restore();
      g.beginPath(); g.arc(C, C, R - 5, rad(200), rad(250)); g.lineWidth = 2.5; g.lineCap = "round"; g.strokeStyle = "rgba(255,255,255,.28)"; g.stroke();   // the gloss stays with the light, not the ball
      g.beginPath(); g.arc(C, C, R, 0, 2 * Math.PI); g.lineWidth = 1; g.strokeStyle = "rgba(246,239,228,.25)"; g.stroke();
      const txt = `weather ${Math.round(x * 100)}%, matter ${Math.round(y * 100)}%`; el.setAttribute("aria-valuetext", txt); el.setAttribute("aria-valuenow", String(Math.round(x * 100)));
    }
    const put = (nx, ny, tell) => { x = +clamp(nx).toFixed(3); y = +clamp(ny).toFixed(3); draw(); if (tell) o.onInput(x, y); };
    const discNow = () => toDisc(x * 2 - 1, y * 2 - 1), setDisc = (d) => { const q = toSquare(d[0], d[1]); put((q[0] + 1) / 2, (q[1] + 1) / 2, true); };
    const ptr = (e) => { const r = el.getBoundingClientRect(), k = SIZE / r.width; return [((e.clientX - r.left) * k - C) / (R * VM), -((e.clientY - r.top) * k - C) / (R * VM)]; };
    /* a press takes hold of the ball where it is; the face follows the hand by as much as the hand moves. A press with no move turns the face to that spot */
    el.addEventListener("pointerdown", (e) => { if (e.button) return; drag = { p: ptr(e), d: discNow(), moved: false }; el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation(); });
    el.addEventListener("pointermove", (e) => { if (!drag) return; if (e.pointerType !== "touch" && !(e.buttons & 1)) { drag = null; return; }
      const p = ptr(e); if (!drag.moved && Math.hypot(p[0] - drag.p[0], p[1] - drag.p[1]) < 0.04) return; drag.moved = true; setDisc([drag.d[0] + p[0] - drag.p[0], drag.d[1] + p[1] - drag.p[1]]); });
    el.addEventListener("pointerup", (e) => { const d = drag; drag = null; if (d && !d.moved) setDisc(ptr(e)); });
    for (const ev of ["pointercancel", "lostpointercapture"]) el.addEventListener(ev, () => { drag = null; });
    el.addEventListener("click", (e) => e.stopPropagation());
    el.addEventListener("keydown", (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] }[e.key], q = e.shiftKey ? 0.25 : 0.05;
      if (m) { e.preventDefault(); e.stopPropagation(); put(x + m[0] * q, y + m[1] * q, true); } else if (e.key === "Home") { e.preventDefault(); put(0.5, 0.5, true); } });
    draw();
    return { node: el, get value() { return [x, y]; }, set(nx, ny) { put(nx, ny, false); } };
  }

  /* ---------- the play mark: where the words sit, in the words' ink, drawn into the words' own pass so the field makes it
     as it makes the letters; it moves by the look's own after-motion. One mark a kind of face (Behnam, 17 Dec 2026: "a
     different one for each font", after his two sheets of play buttons): gothic (an illuminated roundel), serif (a ring with
     four cardinal serifs and a serifed triangle), pixel (8-bit steps), seal (a wax seal, the triangle cut out of it) */
  const MARKS = { "Grenze Gotisch": "gothic", "Jacquard 24": "seal", "Pixelify Sans": "pixel", "Doto": "pixel", "Handjet": "pixel", "Workbench": "pixel", "Silkscreen": "pixel", "Press Start 2P": "pixel", "VT323": "pixel" };
  function markKind(fam) { return MARKS[fam] || (/gotisch|fraktur|blackletter|unifraktur/i.test(fam || "") ? "gothic" : /pixel|mono|bit/i.test(fam || "") ? "pixel" : "serif"); }
  function diamond(g, x, y, r) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); }
  const MARK = {
    serif(g, R) {
      g.lineWidth = R * 0.15; g.beginPath(); g.arc(0, 0, R, 0, 2 * Math.PI); g.stroke();
      for (let q = 0; q < 4; q++) {                      // the four cardinal serifs: a flared stem and a bar
        g.save(); g.rotate(q * Math.PI / 2); g.beginPath();
        g.moveTo(-R * 0.1, -R * 1.04); g.quadraticCurveTo(-R * 0.055, -R * 1.14, -R * 0.055, -R * 1.2); g.lineTo(-R * 0.17, -R * 1.2); g.lineTo(-R * 0.17, -R * 1.27);
        g.lineTo(R * 0.17, -R * 1.27); g.lineTo(R * 0.17, -R * 1.2); g.lineTo(R * 0.055, -R * 1.2); g.quadraticCurveTo(R * 0.055, -R * 1.14, R * 0.1, -R * 1.04); g.closePath(); g.fill(); g.restore();
      }
      const x0 = -R * 0.3, x1 = R * 0.5, h = R * 0.47, t = R * 0.055;
      g.beginPath(); g.moveTo(x0, -h); g.quadraticCurveTo(x0 + (x1 - x0) * 0.5, -h * 0.42, x1, -t * 1.2); g.lineTo(x1, t * 1.2); g.quadraticCurveTo(x0 + (x1 - x0) * 0.5, h * 0.42, x0, h); g.closePath(); g.fill();
      g.fillRect(x0 - R * 0.13, -h - t, R * 0.3, t * 1.6); g.fillRect(x0 - R * 0.13, h - t * 0.6, R * 0.3, t * 1.6);      // the stem's serifs
      g.fillRect(x1 - t * 0.2, -R * 0.11, t * 1.3, R * 0.22);                                                              // the tip's
    },
    pixel(g, R) {
      const N = 23, c = 2 * R * 1.08 / N, at = (i) => (i - N / 2) * c;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = i - (N - 1) / 2, y = j - (N - 1) / 2, d = Math.hypot(x, y);
        const ring = d >= 9.1 && d <= 11.05, tri = x >= -3 && x <= 5 && Math.abs(y) <= Math.floor((5 - x) * 0.62 + 0.5);
        if (ring || tri) g.fillRect(at(i) - 0.5, at(j) - 0.5, c + 1, c + 1);
      }
    },
    gothic(g, R) {
      g.lineWidth = R * 0.055; g.beginPath(); g.arc(0, 0, R * 1.06, 0, 2 * Math.PI); g.stroke();
      g.lineWidth = R * 0.08; g.beginPath(); g.arc(0, 0, R * 0.78, 0, 2 * Math.PI); g.stroke();
      for (let q = 0; q < 16; q++) {                     // the border between the rings: quatrefoils and beads in turn
        const a = q * Math.PI / 8, x = Math.cos(a) * R * 0.92, y = Math.sin(a) * R * 0.92;
        if (q % 2) { g.beginPath(); g.arc(x, y, R * 0.045, 0, 2 * Math.PI); g.fill(); }
        else for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + Math.cos(a + k * Math.PI / 2) * R * 0.05, y + Math.sin(a + k * Math.PI / 2) * R * 0.05, R * 0.042, 0, 2 * Math.PI); g.fill(); }
      }
      for (let q = 0; q < 4; q++) {                      // the corners of the page: a diamond and two leaves
        g.save(); g.rotate(Math.PI / 4 + q * Math.PI / 2); diamond(g, 0, -R * 1.27, R * 0.1);
        for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * R * 0.1, -R * 1.2); g.quadraticCurveTo(sx * R * 0.34, -R * 1.34, sx * R * 0.4, -R * 1.12); g.quadraticCurveTo(sx * R * 0.26, -R * 1.2, sx * R * 0.1, -R * 1.2); g.fill(); }
        g.restore();
        g.save(); g.rotate(q * Math.PI / 2); diamond(g, 0, -R * 1.15, R * 0.06); g.restore();
      }
      const x0 = -R * 0.3, x1 = R * 0.5, h = R * 0.46;   // the letter: a broad-pen triangle, hollow, a lozenge at its heart
      g.lineJoin = "miter"; g.miterLimit = 8; g.lineWidth = R * 0.1;
      g.beginPath(); g.moveTo(x0, -h); g.lineTo(x1, 0); g.lineTo(x0, h); g.closePath(); g.stroke();
      g.lineWidth = R * 0.045; g.beginPath(); g.moveTo(x0 + R * 0.13, -h * 0.52); g.lineTo(x1 - R * 0.24, 0); g.lineTo(x0 + R * 0.13, h * 0.52); g.closePath(); g.stroke();
      diamond(g, x0 + R * 0.25, 0, R * 0.07); diamond(g, x0, -h, R * 0.09); diamond(g, x0, h, R * 0.09); diamond(g, x0 - R * 0.02, 0, R * 0.06);
    },
    seal(g, R, ink) {
      const n = Math.ceil(R * 2.7), c = sealC && sealC.width === n ? sealC : (sealC = Object.assign(document.createElement("canvas"), { width: n, height: n })), b = c.getContext("2d");
      b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = "source-over"; b.clearRect(0, 0, n, n); b.translate(n / 2, n / 2); b.fillStyle = b.strokeStyle = ink; b.lineCap = b.lineJoin = "round";
      b.beginPath();                                     // the wax: a round that ran unevenly
      for (let q = 0; q <= 96; q++) { const a = q / 96 * 2 * Math.PI, r = R * (1.1 + 0.05 * Math.sin(a * 7 + 1) + 0.03 * Math.sin(a * 11 + 2) + 0.02 * Math.sin(a * 3)); b[q ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
      b.closePath(); b.fill();
      b.globalCompositeOperation = "destination-out";    // the die: a ring, the triangle, pen flourishes
      b.lineWidth = R * 0.03; b.beginPath(); b.arc(0, 0, R * 0.86, 0, 2 * Math.PI); b.stroke();
      const x0 = -R * 0.27, x1 = R * 0.5, h = R * 0.45;
      b.lineWidth = R * 0.075; b.beginPath(); b.moveTo(x0, -h); b.quadraticCurveTo(x0 + R * 0.5, -h * 0.5, x1, 0); b.quadraticCurveTo(x0 + R * 0.5, h * 0.5, x0, h); b.quadraticCurveTo(x0 - R * 0.05, 0, x0, -h); b.stroke();
      b.lineWidth = R * 0.028;
      for (const [sx, sy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        b.beginPath(); for (let q = 0; q <= 40; q++) { const u = q / 40, a = u * 3.6 * Math.PI, r = R * (0.17 - 0.14 * u), x = sx * (R * 0.47 + Math.cos(a) * r * 0.9 - R * (sx > 0 ? 0.12 : 0)), y = sy * (R * 0.52 + Math.sin(a) * r); b[q ? "lineTo" : "moveTo"](x, y); } b.stroke();
      }
      g.drawImage(c, -n / 2, -n / 2);
    },
  };
  let sealC = null;
  function mark(g, scene, time) {
    const P = scene.P, S = scene.S || scene.H * 0.08, cx = scene.W / 2, cy = scene.H * (P.position == null ? 0.5 : +P.position), live = P.after === "live" ? 1 : 0;
    const R = S * 1.15, k = 1 + 0.04 * Math.sin(time * 2.2) + 0.06 * (+P.ripple || 0) * live * Math.max(0, Math.sin(time * 5));
    const dy = Math.sin(time * 1.6) * S * (0.05 + 0.22 * (+P.sway || 0) * live) + Math.sin(time * 31) * S * 0.03 * (+P.shimmer || 0) * live;
    const pal = scene.pal || {}, glow = (+P.glow || 0) * live * (0.5 + 0.5 * Math.sin(time * 2.6)), ink = glow > 0.5 && pal.accent ? pal.accent : pal.ink || "#f6efe4";
    g.save(); g.translate(cx, cy + dy); g.scale(k, k); g.globalAlpha = P.after === "breathe" ? 0.75 + 0.25 * Math.sin(time * 2.4) : 1;
    g.fillStyle = g.strokeStyle = ink; g.lineJoin = "round";
    MARK[markKind(P.font)](g, R, ink);
    g.restore();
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
    /* ribbon: the voice's loudness over the last seconds as a line of light, its head at now, lifted by the pitch */
    if (fx.ribbon > 0.01 && scene.env && scene.env.loud) {
      const env = scene.env, span = 5, y0 = H * 0.115, amp = H * 0.075, x1 = W * 0.86, x0 = W * 0.1, n = 120;
      const loud = (tt) => { const i = Math.floor(tt * env.hz); return i >= 0 && i < env.loud.length ? env.loud[i] / 255 : 0; };
      ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; ctx.lineJoin = "round";
      const gr = ctx.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, "rgba(255,214,150,0)"); gr.addColorStop(1, `rgba(255,226,170,${(0.85 * fx.ribbon).toFixed(3)})`);
      for (const [lw, al] of [[9 * u, 0.22], [2.4 * u, 1]]) { ctx.beginPath();
        for (let i = 0; i <= n; i++) { const f = i / n, tt = t - span * (1 - f), l = (loud(tt - 0.02) + loud(tt) + loud(tt + 0.02)) / 3, x = x0 + (x1 - x0) * f, y = y0 - l * amp * (0.35 + 0.65 * f) + Math.sin(tt * 1.3) * amp * 0.12;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.strokeStyle = gr; ctx.lineWidth = lw; ctx.globalAlpha = al; ctx.stroke(); }
      const lh = loud(t); ctx.globalAlpha = fx.ribbon; ctx.fillStyle = "#fff3d0"; ctx.beginPath(); ctx.arc(x1, y0 - lh * amp + Math.sin(t * 1.3) * amp * 0.12, (3 + 5 * lh) * u, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
    /* stars: the words just spoken joined by hairlines, a star on each, fading as they age */
    if (fx.stars > 0.01 && boxes && boxes.length) {
      const words = fx.words || [], seen = new Set();
      for (const b of boxes) { const w = words[b.i]; if (!w || w.s > t || seen.has(b.i)) continue; seen.add(b.i);
        const hit = starLog.find((s) => s.i === b.i); const p = { i: b.i, x: (b.x + b.w / 2) * k, y: (b.y + b.h * 0.08) * k, s: w.s }; if (hit) Object.assign(hit, p); else starLog.push(p); }
      starLog = starLog.filter((s) => seen.has(s.i) && t - s.s < 6 && t >= s.s).sort((a, b) => a.s - b.s).slice(-9);
      ctx.globalCompositeOperation = "lighter"; ctx.lineWidth = Math.max(1, 1.2 * u);
      for (let i = 0; i < starLog.length; i++) { const s = starLog[i], age = clamp(1 - (t - s.s) / 6) * fx.stars, grow = clamp((t - s.s) / 0.35);
        if (i) { const p = starLog[i - 1]; ctx.strokeStyle = `rgba(255,236,200,${(0.5 * age).toFixed(3)})`; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + (s.x - p.x) * grow, p.y + (s.y - p.y) * grow); ctx.stroke(); }
        const r = (4 + 7 * grow) * u * (0.6 + 0.4 * age); ctx.fillStyle = `rgba(255,244,214,${age.toFixed(3)})`; ctx.beginPath();
        for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4, rr = q % 2 ? r * 0.28 : r; ctx[q ? "lineTo" : "moveTo"](s.x + Math.sin(a) * rr, s.y - Math.cos(a) * rr); } ctx.closePath(); ctx.fill(); }
      ctx.globalCompositeOperation = "source-over";
    } else if (fx.stars <= 0.01) starLog = [];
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

  root.PieceStyle = { DIALS, WHEELS, ENERGY, compose, mark, markKind, fitPx, ball, pict, wheel, wheelAt, wheelName, letters, playWord, motionAt, mixMotion, overlay, sky };
})(window);
