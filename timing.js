/* Word timing: a word laid over its own sound, the rest of the screen dimmed. On a computer, hold a word in the transcript (about a
   third of a second, without moving) and drag: the word slides over the sound, the words beside it give way, and dragging past
   either end carries the view along. Letting go keeps the new time and closes. A double-click on a word keeps the overlay open:
   words can then be moved, their edges stretched, the sound dragged along or zoomed (pinch, ⌘ or ctrl with the wheel), the arrows
   nudge, tab steps to the next word. On a phone the word card's "timing" opens it kept open. Moved words are P.times
   ({index: [s, e]}, seconds), one undo step each (transcript.js timeSet); engine.js plays them there and renders use them. */
"use strict";
(() => {
  const X = window.__txi; if (!X) return;
  const { h, tc, clamp } = X;
  const MIN = 0.04, HOLD = 340;
  const ov = h("div", { id: "txtime", hidden: true, role: "dialog", "aria-label": "Word timing" });
  ov.innerHTML = `<div class="tmscrim"></div><div class="tmband" tabindex="-1">
    <div class="tmhead"><span class="w" id="tmw"></span><span class="read" id="tmread"></span><span class="sp"></span>
      <button class="tile" type="button" data-a="prev" aria-label="The word before" data-tip="the word before\n\nshift-tab">‹</button><button class="tile" type="button" data-a="next" aria-label="The word after" data-tip="the word after\n\ntab">›</button>
      <button class="tile" type="button" data-a="play" data-tip="play\n\nThe word with a little sound around it. Space plays and pauses.">play</button>
      <button class="tile" type="button" data-a="out" aria-label="Zoom out" data-tip="zoom out\n\n− · ⌘ or ctrl with the wheel · pinch">−</button><button class="tile" type="button" data-a="in" aria-label="Zoom in" data-tip="zoom in\n\n+ · ⌘ or ctrl with the wheel · pinch">+</button>
      <button class="tile" type="button" data-a="back" data-tip="back\n\nThe word goes back to Claude's timing.">back</button>
      <button class="tile acc" type="button" data-a="done" data-tip="done\n\nesc or enter">done</button></div>
    <div class="tmview" id="tmview"><canvas id="tmcv"></canvas><div id="tmorig"></div><div id="tmwords"></div><i class="tmph" id="tmph"></i><i class="tmedge l"></i><i class="tmedge r"></i></div>
    <div class="tmfoot"><span id="tmhint"></span></div></div>`;
  ov.innerHTML = ov.innerHTML.replace(/\\n\\n/g, "&#10;&#10;");
  X.tx.append(ov);
  const q = (s) => ov.querySelector(s), view = q("#tmview"), band = q(".tmband"), cv = q("#tmcv"), wordsBox = q("#tmwords"), origBox = q("#tmorig");
  const M = { open: false, pinned: false, i: -1, v0: 0, v1: 4, draft: {}, drag: null, press: null, playTo: 0, raf: 0 };
  const EL = new Map();

  // ---------- time and place
  const T = (i) => M.draft[i] || X.WT(i);
  const W = () => view.clientWidth || 1;
  const pps = () => W() / Math.max(0.05, M.v1 - M.v0);
  const xOf = (t) => (t - M.v0) * pps();
  const tOf = (cx) => M.v0 + (cx - view.getBoundingClientRect().left) / pps();
  const nb = (i, d) => { let k = i + d; while (k >= 0 && k < X.N() && !X.exists(k)) k += d; return k >= 0 && k < X.N() ? k : -1; };
  const word = (i) => { const I = X.info(i); return I.text || I.orig; };
  function setView(v0, v1) {
    const dur = X.DUR() || 1, len = clamp(v1 - v0, 0.6, 30); let a = v0 + (v1 - v0 - len) / 2;
    a = clamp(a, -0.5, Math.max(-0.5, dur + 0.5 - len)); M.v0 = a; M.v1 = a + len;
  }
  function zoomAt(k, cx) { const t = cx == null ? (M.v0 + M.v1) / 2 : tOf(cx), len = clamp((M.v1 - M.v0) * k, 0.6, 30), f = (t - M.v0) / (M.v1 - M.v0); setView(t - f * len, t - f * len + len); draw(); }
  function shift(dt) { setView(M.v0 + dt, M.v1 + dt); draw(); }
  function keepInView(i) { const [s, e] = T(i), m = (M.v1 - M.v0) * 0.12; if (s < M.v0 + m || e > M.v1 - m) { const c = (s + e) / 2, half = (M.v1 - M.v0) / 2; setView(c - half, c + half); } }

  // ---------- drawing: the sound on a canvas, the words as boxes over it
  function draw() { render(); paint(); }
  function render() {
    if (!M.open) return; const k0 = Math.max(0, X.nowIndex(M.v0) - 1), seen = new Set(), pp = pps();
    for (let i = k0; i < X.N(); i++) {
      if (!X.exists(i)) continue; const [s, e] = T(i); if (s > M.v1) break; if (e < M.v0) continue; seen.add(i);
      let el = EL.get(i);
      if (!el) { el = h("div", { class: "tmw", "data-i": i }, h("span", {}), h("i", { class: "h a", "aria-hidden": "true" }), h("i", { class: "h b", "aria-hidden": "true" })); EL.set(i, el); wordsBox.append(el); }
      const I = X.info(i); el.firstChild.textContent = I.text || I.orig;
      el.style.left = xOf(s) + "px"; el.style.width = Math.max(3, (e - s) * pp) + "px";
      { const sr = el.querySelector(".xsnap"); if (i === M.i && !sr && X.snapRow) el.append(X.snapRow(() => M.i)); else if (i !== M.i && sr) sr.remove(); }
      el.classList.toggle("on", i === M.i); el.classList.toggle("moved", !!(M.draft[i] ? !same(M.draft[i], X.info(i).b) : I.moved)); el.classList.toggle("cut", I.cut); el.classList.toggle("st", I.rm);
    }
    for (const [i, el] of EL) if (!seen.has(i)) { el.remove(); EL.delete(i); }
    // where Claude had the moved words
    origBox.replaceChildren(...[...seen].filter((i) => M.draft[i] ? !same(M.draft[i], X.info(i).b) : X.info(i).moved).map((i) => { const b = X.info(i).b; return h("i", { class: "tmorig", style: `left:${xOf(b.s)}px;width:${Math.max(2, (b.e - b.s) * pp)}px` }); }));
    // the head: the word, its time, and whether it was moved
    if (M.i >= 0) {
      const [s, e] = T(M.i), b = X.info(M.i).b, mv = Math.abs(s - b.s) > 0.0005 || Math.abs(e - b.e) > 0.0005;
      q("#tmw").textContent = word(M.i);
      q("#tmread").textContent = `${tc(s)} → ${tc(e)} · ${(e - s).toFixed(2)} s${mv ? ` · Claude: ${tc(b.s)}, ${(b.e - b.s).toFixed(2)} s` : ""}`;
      q('[data-a="back"]').disabled = !mv; q('[data-a="prev"]').disabled = nb(M.i, -1) < 0; q('[data-a="next"]').disabled = nb(M.i, 1) < 0;
    }
  }
  const same = (a, b) => Math.abs(a[0] - b.s) < 0.0005 && Math.abs(a[1] - b.e) < 0.0005;
  function paint() {
    if (!M.open) return; const w = W(), hh = view.clientHeight || 190, dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
    const g = cv.getContext("2d"), I = X.INK, pp = pps(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const cy = Math.round(hh * 0.66), amp = hh * 0.26, cols = Math.floor(w / 3), vals = X.wave ? X.wave(M.v0, M.v1, cols) : new Float32Array(cols), now = au.currentTime || 0;
    const sel = M.i >= 0 ? T(M.i) : null;
    if (sel) { g.fillStyle = I.acc; g.globalAlpha = 0.1; g.fillRect(xOf(sel[0]), 78, (sel[1] - sel[0]) * pp, hh - 78); g.globalAlpha = 0.9; g.fillRect(Math.round(xOf(sel[0])), 74, 1, hh - 74); g.fillRect(Math.round(xOf(sel[1])), 74, 1, hh - 74); }
    for (let c = 0; c < cols; c++) {
      const tm = M.v0 + ((M.v1 - M.v0) * (c + 0.5)) / cols, v = Math.max(1, vals[c] * amp * 2), inSel = sel && tm >= sel[0] && tm <= sel[1], cut = X.CUTS().length && VC.cutAt(X.CUTS(), tm);
      g.fillStyle = cut ? I.neutral : inSel ? I.ink : tm <= now ? I.ink : I.ink2; g.globalAlpha = cut ? 0.3 : inSel ? 0.95 : tm <= now ? 0.75 : 0.5;
      g.fillRect(c * 3, Math.round(cy - v / 2), 2, Math.round(v));
    }
    g.globalAlpha = 1;
    // a ruler along the foot: ticks every tenth of a second (or more), labels where they fit
    const steps = [0.05, 0.1, 0.25, 0.5, 1, 2, 5], st = steps.find((s) => s * pp >= 70) || 10, mi = st / 5, lab = getComputedStyle(X.tx).getPropertyValue("--font-label-role").trim() || "sans-serif";
    g.fillStyle = I.neutral; for (let t = Math.ceil(M.v0 / mi) * mi; t <= M.v1; t += mi) { const on = Math.abs(t / st - Math.round(t / st)) < 1e-6; g.fillRect(Math.round(xOf(t)), hh - (on ? 9 : 5), 1, on ? 9 : 5); }
    g.fillStyle = I.ink2; g.font = `500 10px ${lab}`; g.textBaseline = "bottom";
    for (let t = Math.ceil(M.v0 / st) * st; t <= M.v1; t += st) if (t >= 0) g.fillText(tc(t), Math.round(xOf(t)) + 3, hh - 10);
    q("#tmph").style.left = xOf(now) + "px";
  }
  const loop = () => { M.raf = 0; if (!M.open) return;
    const t = au.currentTime || 0; if (M.playTo && t >= M.playTo) { au.pause(); M.playTo = 0; }
    if (!au.paused) { if (M.pinned && !M.drag && (t > M.v1 - 0.1 || t < M.v0)) { const len = M.v1 - M.v0; setView(t - len * 0.15, t + len * 0.85); render(); } paint(); }
    else q("#tmph").style.left = xOf(t) + "px";
    M.raf = requestAnimationFrame(loop); };

  // ---------- open, close
  function hint() {
    q("#tmhint").textContent = X.touch ? "drag a word to move it · drag the edges of the lit word to stretch it · the arrows above it snap it to its sound · pinch to zoom"
      : "drag a word to move it · drag the edges of the lit word to stretch it · the arrows above it snap it to its sound · drag the sound to look along · ← → 10 ms (shift 50 ms; alt the end) · tab the next word · esc closes";
  }
  function open(i, pinned) {
    if (!X.exists(i)) return;
    const was = M.open; M.i = i; M.pinned = !!pinned; M.draft = {}; M.drag = null;
    if (!was) { const [s, e] = T(i), c = (s + e) / 2, half = innerWidth < 640 ? 1.4 : 2.2; ov.getAnimations().forEach((a) => a.cancel()); ov.style.pointerEvents = ""; ov.hidden = false; M.open = true; setView(c - half, c + half); }
    else keepInView(i);
    ov.classList.toggle("held", !M.pinned); hint();
    X.closeSel(true); X.closeInsp(); getSelection().removeAllRanges();
    if (X.decode) X.decode();
    draw();
    if (!was && window.UI && !X.reduced) {
      try { q(".tmscrim").animate([{ opacity: 0 }, { opacity: 1 }], { duration: UI.ms("--duration-word", 220), easing: "linear" }); } catch (e) {}
      UI.arrive(band, "below");
    }
    if (M.pinned) band.focus({ preventScroll: true });
    if (!M.raf) M.raf = requestAnimationFrame(loop);
  }
  function close() {
    if (!M.open) return; M.open = false; M.drag = null; M.press = null; M.playTo = 0; ov.classList.remove("held");
    document.documentElement.classList.remove("tmhold");
    const done = () => { ov.hidden = true; ov.style.pointerEvents = ""; EL.forEach((el) => el.remove()); EL.clear(); };
    if (window.UI && !X.reduced) { ov.style.pointerEvents = "none"; UI.leave(ov, done); } else done();
    const el = X.$(`#txc [data-i="${M.i}"]`); if (el) { X.toView(M.i); el.classList.add("arr"); setTimeout(() => el.classList.remove("arr"), 900); }
  }
  /* the draft goes into P.times as one undo step */
  function commit(D) {
    const patch = Object.assign({}, M.draft); M.draft = {};
    if (!Object.keys(patch).length) { draw(); return; }
    const i = D ? D.i : M.i, [s, e] = patch[i] || T(i), w = word(i);
    const label = !D ? `timing · “${w}”` : D.kind === "move" ? `moved · “${w}” · ${s >= D.se[0] ? "+" : "−"}${Math.abs(s - D.se[0]).toFixed(2)} s` : `stretched · “${w}” · ${(e - s).toFixed(2)} s`;
    X.timeSet(patch, label);
  }

  // ---------- a drag: the word moves (or one edge does), the words beside it give way down to 40 ms, never further
  function start(i, kind, cx) {
    const p = nb(i, -1), n = nb(i, 1);
    return { i, kind, x0: cx, v0s: M.v0, se: T(i).slice(), p, n, P0: p >= 0 ? T(p).slice() : null, N0: n >= 0 ? T(n).slice() : null, moved: false };
  }
  function apply(D, cx) {
    const dt = (cx - D.x0) / pps() + (M.v0 - D.v0s), [s0, e0] = D.se, len = e0 - s0, lo = D.P0 ? D.P0[0] + MIN : 0, hi = D.N0 ? D.N0[1] - MIN : X.DUR() || e0 + 10;
    let s = s0, e = e0;
    if (D.kind === "move") { s = clamp(s0 + dt, lo, hi - len); e = s + len; }
    else if (D.kind === "a") s = clamp(s0 + dt, lo, e0 - MIN);
    else e = clamp(e0 + dt, s0 + MIN, hi);
    const d = { [D.i]: [s, e] };
    if (D.p >= 0) d[D.p] = s < D.P0[1] ? [D.P0[0], s] : D.P0.slice();
    if (D.n >= 0) d[D.n] = e > D.N0[0] ? [e, D.N0[1]] : D.N0.slice();
    M.draft = d; draw();
  }
  // near either end of the view, the view travels and the dragged word with it
  const PAN = { v: 0, raf: 0, cx: 0 };
  function edgePan(cx) {
    const r = view.getBoundingClientRect(), z = 44; PAN.cx = cx;
    PAN.v = cx < r.left + z ? -(r.left + z - cx) / z : cx > r.right - z ? (cx - (r.right - z)) / z : 0;
    q(".tmedge.l").classList.toggle("on", PAN.v < 0); q(".tmedge.r").classList.toggle("on", PAN.v > 0);
    if (PAN.v && !PAN.raf) { const step = () => { PAN.raf = 0; if (!PAN.v || !M.drag || !M.open) return; setView(M.v0 + PAN.v * (M.v1 - M.v0) * 0.014, M.v1 + PAN.v * (M.v1 - M.v0) * 0.014);
      if (M.drag.kind !== "pan") apply(M.drag, PAN.cx); else draw(); PAN.raf = requestAnimationFrame(step); }; PAN.raf = requestAnimationFrame(step); }
  }
  const stopPan = () => { PAN.v = 0; cancelAnimationFrame(PAN.raf); PAN.raf = 0; q(".tmedge.l").classList.remove("on"); q(".tmedge.r").classList.remove("on"); };

  // ---------- held: press and hold a word in the transcript (mouse or pen), then drag
  const txc = X.$("#txc");
  txc.addEventListener("pointerdown", (e) => {
    if ((e.pointerType !== "mouse" && e.pointerType !== "pen") || e.button !== 0 || M.open || e.shiftKey || e.metaKey || e.ctrlKey) return;
    const w = e.target.closest(".xw"); if (!w) return;
    const H = { i: +w.dataset.i, w, x0: e.clientX, y0: e.clientY, id: e.pointerId, on: false };
    w.classList.add("hold"); H.timer = setTimeout(() => arm(H), HOLD); M.press = H;
  });
  function arm(H) {
    if (M.press !== H) return; H.on = true; H.w.classList.remove("hold");
    document.documentElement.classList.add("tmhold"); getSelection().removeAllRanges();
    open(H.i, false); M.drag = start(H.i, "move", H.x0); M.drag.held = true;
  }
  addEventListener("pointermove", (e) => {
    const H = M.press;
    // the button was let go unheard: a drag ends as shown; a hold not yet armed, or a press that never moved (on the sound:
    // a seek), does nothing
    if ((H || M.drag) && e.pointerType !== "touch" && !(e.buttons & 1)) { const D = M.drag; up((H && H.on) || (D && D.moved) ? e : { type: "pointercancel", pointerId: e.pointerId, clientX: e.clientX }); return; }
    if (H && !H.on && e.pointerId === H.id) { if (Math.hypot(e.clientX - H.x0, e.clientY - H.y0) > 5) { clearTimeout(H.timer); H.w.classList.remove("hold"); M.press = null; } return; }
    const D = M.drag; if (!D || !M.open) return;
    if (Math.abs(e.clientX - D.x0) > 2) D.moved = true;
    if (D.kind === "pan") { const dt = (e.clientX - D.x0) / pps(); setView(D.v0s - dt, D.v0s - dt + (M.v1 - M.v0)); draw(); return; }
    if (getSelection().rangeCount) getSelection().removeAllRanges();
    apply(D, e.clientX); edgePan(e.clientX);
  });
  const up = (e) => {
    const H = M.press;
    if (H && e.pointerId === H.id) { clearTimeout(H.timer); H.w.classList.remove("hold"); M.press = null; if (H.on) { X.noClick = performance.now(); const D = M.drag; M.drag = null; stopPan(); if (D && D.moved) commit(D); else M.draft = {}; close(); } return; }
    const D = M.drag; if (!D || !M.open || D.held) return; M.drag = null; stopPan();
    if (e.type === "pointercancel") { M.draft = {}; draw(); return; }
    if (D.kind === "pan") { if (!D.moved) { X.seek(tOf(e.clientX)); paint(); } return; }
    if (D.moved) commit(D); else draw();
  };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
  // a double-click keeps it open
  txc.addEventListener("dblclick", (e) => { const w = e.target.closest(".xw"); if (!w || M.open) return; e.preventDefault(); getSelection().removeAllRanges(); open(+w.dataset.i, true); });

  // ---------- kept open: words, edges and the sound respond to the pointer
  view.addEventListener("pointerdown", (e) => {
    if (!M.open || !M.pinned || e.button > 0 || M.touches > 1) return;
    e.preventDefault(); view.setPointerCapture(e.pointerId);
    const el = e.target.closest(".tmw"), hd = e.target.closest(".h");
    if (el) { const i = +el.dataset.i; if (i !== M.i) { M.i = i; draw(); } M.drag = start(i, hd && el.classList.contains("on") ? (hd.classList.contains("a") ? "a" : "b") : "move", e.clientX); }
    else M.drag = { kind: "pan", x0: e.clientX, v0s: M.v0, moved: false };
  });
  view.addEventListener("wheel", (e) => { if (!M.open) return; e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(e.deltaY * 0.01), e.clientX);
    else shift((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / pps()); }, { passive: false });
  { let P2 = null; const dist = (a, b) => Math.max(1, Math.abs(a.clientX - b.clientX));
    view.addEventListener("touchstart", (e) => { M.touches = e.touches.length; if (e.touches.length === 2) { if (M.drag) { M.drag = null; M.draft = {}; stopPan(); } P2 = { d: dist(e.touches[0], e.touches[1]), len: M.v1 - M.v0, c: tOf((e.touches[0].clientX + e.touches[1].clientX) / 2) }; } }, { passive: true });
    view.addEventListener("touchmove", (e) => { if (!P2 || e.touches.length !== 2) return; e.preventDefault(); const a = e.touches[0], b = e.touches[1], len = clamp((P2.len * P2.d) / dist(a, b), 0.6, 30), cx = (a.clientX + b.clientX) / 2, f = (cx - view.getBoundingClientRect().left) / W();
      setView(P2.c - f * len, P2.c - f * len + len); draw(); }, { passive: false });
    view.addEventListener("touchend", (e) => { M.touches = e.touches.length; if (e.touches.length < 2) P2 = null; }, { passive: true }); }
  q(".tmscrim").addEventListener("click", () => { if (M.pinned) close(); });
  const playWord = () => { const [s, e] = T(M.i); X.seek(Math.max(0, s - 0.5)); M.playTo = e + 0.5; au.play().catch(() => {}); };
  ov.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => {
    const a = b.dataset.a;
    if (a === "done") close();
    else if (a === "play") { if (!au.paused) au.pause(); else playWord(); }
    else if (a === "in" || a === "out") zoomAt(a === "in" ? 1 / 1.6 : 1.6);
    else if (a === "back") X.timeSet({ [M.i]: null }, `timing back · “${word(M.i)}”`);
    else { const k = nb(M.i, a === "prev" ? -1 : 1); if (k >= 0) { M.i = k; keepInView(k); draw(); } }
  }));
  // keys while it is open (the transcript's own keys stand aside)
  document.addEventListener("keydown", (e) => {
    if (!M.open || e.isComposing) return; const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z") return;
    if (e.key === "Escape" || (e.key === "Enter" && M.pinned)) { e.preventDefault(); if (M.drag && M.drag.held) { M.press = null; M.drag = null; M.draft = {}; stopPan(); X.noClick = performance.now(); } close(); return; }
    if (!M.pinned) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault(); const d = (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 0.05 : 0.01), D = start(M.i, e.altKey ? "b" : "move", 0);
      D.v0s = M.v0; apply(D, d * pps()); const p = M.draft; M.draft = {};
      X.timeSet(p, e.altKey ? `stretched · “${word(M.i)}”` : `nudged · “${word(M.i)}”`, "tmn:" + M.i + (e.altKey ? "b" : "")); keepInView(M.i); draw(); return;
    }
    if (e.key === "Tab") { e.preventDefault(); const k = nb(M.i, e.shiftKey ? -1 : 1); if (k >= 0) { M.i = k; keepInView(k); draw(); } return; }
    if (e.key === " ") { e.preventDefault(); au.paused ? au.play().catch(() => {}) : au.pause(); return; }
    if (e.key.toLowerCase() === "p") { e.preventDefault(); playWord(); return; }
    if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomAt(1 / 1.6); return; }
    if (e.key === "-") { e.preventDefault(); zoomAt(1.6); }
  });
  addEventListener("resize", () => { if (M.open) draw(); });
  // an undo, or any change elsewhere, shows here as it now is
  X.hooks.push(() => { if (M.open && !M.drag) { M.draft = {}; if (!X.exists(M.i)) { close(); return; } draw(); } });
  X.timing = { open, close, paint, isOpen: () => M.open, get state() { return M; } };
})();
