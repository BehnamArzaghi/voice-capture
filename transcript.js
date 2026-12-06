/* The caption studio, as a LOG. Loaded after studio.html's script and studio-stage.js; it is the studio's whole interface.
   The studio's original tabs and sheets are retired from view (?classic=1 shows them, for tests and repair); their code still runs
   underneath and keeps every saved edit and render working. This file uses the studio's globals (data, base, fixes, GL, P, setP,
   au, cv, CAP, TH, setT, applyFixes, rebuild, whenBuilt, saveEdits, effTh, thList, termOf, statusOf, glOp, findSeq, selTerm,
   textOf, fmt, scene, thumbOn, resize, stageBox).

   Centre views: transcript, video, thumbnail. One canvas (the studio's stage) moves to where it is needed: the picture section of
   the tools in the transcript view, the middle of the screen in the video and thumbnail views (with the transcript, or the
   thumbnail's own controls, in a side column on desktop).
   Edits are the word sheet's: fixes[i] ("" = out of the captions, shown struck), P.edits, P.thEdits, P.marks, glossary
   requests in GL; looks and the thumbnail too. One undo history covers them all. */
"use strict";
(() => {
  if (new URLSearchParams(location.search).get("classic") === "1" || !window.VC) return;
  document.documentElement.classList.add("logui");

  // ---------- small tools (as in LOG)
  const h = (tag, props, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v); } for (const c of kids.flat()) { if (c == null || c === false) continue; e.append(c instanceof Node ? c : document.createTextNode(String(c))); } return e; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const plural = (n, w, pl) => n + " " + (n === 1 ? w : pl || w + "s");
  const tc = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), x = s - m * 60; return `${m}:${x.toFixed(2).padStart(5, "0")}`; };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches, touch = matchMedia("(hover:none)").matches;
  if (touch) document.documentElement.classList.add("touch");
  const PF0 = { mark: "bookend", hl: "ember", lfs: 17, mw: 64, fillers: "show", follow: true, rate: 1, pic: true, tags: null, tools: null, arrive: true, flow: "lines", punct: false };
  const prefs = Object.assign({}, PF0, (() => { try { return JSON.parse(localStorage.getItem("vc-tx") || "{}"); } catch (e) { return {}; } })());
  const savePrefs = () => { try { localStorage.setItem("vc-tx", JSON.stringify(prefs)); } catch (e) {} };

  // ---------- icons for the header and the play bar (1.5 px strokes, currentColor)
  const sv = (w, hh, d) => `<svg width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    undo: sv(16, 16, `<path d="M5.5 3.5 2.5 6.5l3 3"/><path d="M2.5 6.5h7a4 4 0 0 1 0 8h-3"/>`),
    redo: sv(16, 16, `<path d="m10.5 3.5 3 3-3 3"/><path d="M13.5 6.5h-7a4 4 0 0 0 0 8h3"/>`),
    audio: sv(20, 16, `<path d="M2 8v0M5 5.5v5M8 2.5v11M11 5v6M14 3.5v9M17 6.5v3"/>`),
    video: sv(20, 16, `<rect x="1.5" y="3" width="12.5" height="10" rx="1.5"/><path d="m14 6.5 4.5-2.5v8L14 9.5"/>`),
    frame: sv(16, 16, `<rect x="2" y="2.5" width="12" height="11" rx="1.2"/><path d="m2.5 11.5 3.5-3.5 2.5 2.5 2-2 3 3"/><circle cx="10.5" cy="5.8" r="1"/>`),
    back5: sv(20, 16, `<path d="M4 4.5A6 6 0 1 1 3 9"/><path d="M4 1.5v3h3"/><text x="10" y="11" font-size="6.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="inherit">5</text>`),
    fwd5: sv(20, 16, `<path d="M16 4.5A6 6 0 1 0 17 9"/><path d="M16 1.5v3h-3"/><text x="10" y="11" font-size="6.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="inherit">5</text>`),
  };
  // ---------- the view
  const tx = h("div", { id: "tx", role: "dialog", "aria-label": "Transcript" });
  tx.innerHTML = `
  <div class="xtop">
    <a class="tile" id="txlib" href="./#library" aria-label="Back to the library" data-tip="library\n\nBack to every recording.">‹ library</a>
    <h1 class="xmark">Via Voce</h1>
    <span class="date" id="txdate"></span><span class="kept" id="txkept" aria-live="polite"></span>
    <div class="tbtns">
      <span class="xur"><button class="ib xi" id="txundo" type="button" disabled aria-label="undo" data-tip="undo · ⌘Z\n\nEvery change here is one step: words, looks, timing, cuts, slides.">${ICON.undo}</button><button class="ib xi" id="txredo" type="button" disabled aria-label="redo" data-tip="redo · ⇧⌘Z">${ICON.redo}</button></span>
      <i class="sep" aria-hidden="true"></i>
      <button class="tile" id="txtagsb" type="button" aria-pressed="true" data-tip="looks\n\nThe default look and its stretches, on the left.">looks</button><button class="tile" id="txtoolsb" type="button" aria-pressed="true" data-tip="picture\n\nThe captions as they will look, on the right.">picture</button>
      <i class="sep" aria-hidden="true"></i>
      <span class="xviews" id="txviews" role="group" aria-label="View"><button class="xswap" id="txswap" type="button" data-main="transcript" aria-label="transcript or video: switch" data-tip="transcript / video · 1 2\n\nThe larger one is open; a tap swaps them.">
        <span class="ic" data-v="transcript" aria-hidden="true">${ICON.audio}</span><i class="sl" aria-hidden="true">/</i><span class="ic" data-v="video" aria-hidden="true">${ICON.video}</span></button><button class="ib xi" id="txthumbb" type="button" data-v="thumbnail" aria-label="thumbnail" aria-pressed="false" data-tip="thumbnail · 3\n\nThe still image for the video.">${ICON.frame}</button></span>
      <button class="tile acc" id="txrender" type="button" data-tip="render video\n\nClaude renders the video in this look, with these words, timing and cuts, on its next run.">render<span class="r2"> video</span></button>
    </div>
  </div>
  <div class="body">
    <aside class="side" id="txtags" aria-label="Looks">
      <details open id="txspansd" hidden><summary>stretches</summary><div id="txspans"></div></details>
      <div id="txctl"></div>
    </aside>
    <main class="xstage">
      <div id="txvid"><div id="txvbox"></div><div id="txtl" aria-label="Timeline"></div><div id="txtinfo"></div></div>
      <div id="txlogw"><button class="xnow" id="txnow" type="button" hidden><b>↓</b><span>back to the playing word</span></button><div class="xtv" id="txtv" role="toolbar" aria-label="Transcript"></div><div id="txlog" aria-label="The transcript"><div class="logi" id="txlogi"><div id="txsv" aria-hidden="true"></div><div id="txc"></div><i class="xcaret" id="txcaret" hidden aria-hidden="true"></i><div class="xjr" id="txjr" role="toolbar" aria-label="The word and the space after it" hidden></div><div class="xed" id="txed" hidden></div><button class="xgut" id="txgut" type="button" hidden></button></div></div></div>
      <div id="txpb" role="group" aria-label="Playback">
        <button class="ib xi" id="txback5" type="button" aria-label="back 5 seconds" data-tip="back 5 s · ←">${ICON.back5}</button><button class="tile acc" id="txplay" type="button">play</button><button class="ib xi" id="txfwd5" type="button" aria-label="on 5 seconds" data-tip="on 5 s · →">${ICON.fwd5}</button>
        <div class="xscrub" id="txscrub" role="slider" tabindex="0" aria-label="Position" aria-valuemin="0" aria-valuenow="0"><i class="trk" aria-hidden="true"></i><i class="hov" id="txshov" aria-hidden="true"></i><i class="fill" id="txfill" aria-hidden="true"></i><i class="knob" id="txph" aria-hidden="true"></i></div>
        <div class="xdial" id="txrate" role="slider" tabindex="0" aria-label="Speed" aria-valuemin="0.5" aria-valuemax="2.5" data-tip="speed\n\nDrag up or down; a double-click goes back to 1×. ↑ ↓ when it is focused."><svg viewBox="0 0 32 32" aria-hidden="true"><circle class="trk" cx="16" cy="16" r="13"/><circle class="arc" cx="16" cy="16" r="13"/></svg><b id="txratev">1×</b></div>
      </div>
    </main>
    <aside class="side" id="txcol" aria-label="Side column"></aside>
    <aside class="side" id="txtools" aria-label="Tools">
      <details open id="txpicd"><summary>picture</summary><div id="txpic" data-tip="picture\n\nThe captions as they will look. Tap: play or pause · hold: compare with Plain · tap a word: its card."></div></details>
      <details><summary>keys</summary><div class="keys">
        <b>click a word</b><span>the cursor after it, as in text</span><b>space</b><span>play from the word at the cursor; then play, pause</span><b>type</b><span>correct the word at the cursor</span>
        <b>enter</b><span>a new line at the cursor (while correcting: keep it)</span><b>backspace</b><span>a mark off, then join</span><b>, . ? … — -</b><span>a mark after the word</span>
        <b>← →</b><span>the word before, after</span><b>tab</b><span>while correcting: keep it, on to the next</span><b>orange dot</b><span>what a corrected word was before</span>
        <b>drag across words</b><span>hold them: looks, themes, cut</span><b>shift ← →</b><span>widen the held words</span><b>delete</b><span>strike the held words, or back</span><b>l</b><span>a look for the held words</span><b>t</b><span>the held word's timing</span>
        <b>⌘Z ⇧⌘Z</b><span>undo, redo</span><b>esc</b><span>close, clear</span><b>1 2 3</b><span>transcript, video, thumbnail</span>
        <b>hold a word</b><span>its sound: drag to move it</span><b>double-click</b><span>timing, kept open</span><b>⌘ wheel</b><span>zoom the timeline</span></div></details>
    </aside>
  </div>
  <div class="pop" id="txsel" hidden role="dialog" aria-label="Held words" data-dock="narrow"></div>
  <div class="pop" id="txinsp" hidden role="dialog" aria-label="Word"></div>
  <div class="pop" id="txspan" hidden role="dialog" aria-label="Stretch" data-dock="narrow"></div>
  <div class="pop" id="txdeck" hidden role="dialog" aria-label="Slide" data-dock="narrow"></div>
  <div class="pop xhistc" id="txhist" hidden role="dialog" aria-label="The word's history"></div>
  <div class="xprev" id="txprev" hidden aria-hidden="true"><canvas id="txprevc"></canvas><b id="txprevt"></b></div>
  <div id="txtoast" role="status"></div>`;
  tx.innerHTML = tx.innerHTML.replace(/\\n\\n/g, "&#10;&#10;");
  document.body.append(tx);
  const $ = (s) => tx.querySelector(s), $$ = (s, r = tx) => [...r.querySelectorAll(s)];
  /* the studio's internals, shared with the timeline (timeline.js), the slide card (deck.js) and word timing (timing.js) */
  const TXI = { hooks: [] }; window.__txi = TXI;
  const changed = () => TXI.hooks.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  let toastT = 0; const toast = (s) => { const t = $("#txtoast"); t.textContent = s; t.classList.add("xon"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("xon"), 1900); };

  // colours from the 2.0 roles of the chosen style (arzaghi.css), read again when the style changes
  const cssv = (k) => getComputedStyle(tx).getPropertyValue(k).trim();
  let INK = {};
  function makeAssets() { INK = { ink: cssv("--ink"), ink2: cssv("--muted"), ink3: cssv("--muted"), neutral: cssv("--neutral"), acc: cssv("--accent"), paper: cssv("--ground"), surface: cssv("--surface"), field: cssv("--field") }; }
  const restyle = () => { setTimeout(() => { makeAssets(); themeCols(); if (TX.open) { renderAll(); buildCtl(); drawScrub(); if (TXI.timeline) TXI.timeline.draw(); } }, 30); };
  document.addEventListener("arz:style", restyle); document.addEventListener("arz:idiom", restyle);
  if (window.Arzaghi) Arzaghi.tips(tx);
  if (window.UI) { const sh = document.getElementById("sheet"); if (sh && typeof sheetClose === "function") UI.sheet(sh, { close: sheetClose }); }

  // ---------- state
  const TX = { open: false, q: "", node: null, bad: false, held: [], pin: -1, past: [], fut: [], scope: "here", lastNow: -1, userScroll: 0, arrive: new Set(), hover: null };

  // a word as the editor sees it
  const N = () => (base ? base.words.length : 0);
  function info(i) {
    const b = base.words[i], w = data.words[i], fx = i in fixes, rm = fx && fixes[i] === "";
    const raw = rm ? b.w.trim() : fx ? fixes[i] : w.w.trim(), mk = VC.markOf(raw);
    const mark = (P.marks || {})[i] || mk.mark;
    const t = WT(i);
    return { i, b, w, fx, rm, text: mk.text.trim(), orig: b.w.trim(), fl: !!b.fl && !fx, un: !fx && b.p != null && b.p < 0.5 && !b.fl,
      ed: (P.edits || {})[i] || null, mark: mark === "none" ? null : mark, s: t[0], e: t[1], moved: moved(i), cut: isCut(i) };
  }
  const exists = (i) => i >= 0 && i < N() && (i in fixes || base.words[i].w.trim());
  /* a word's time: moved in the studio (P.times) or as Claude aligned it */
  const WT = (i) => { const t = (P.times || {})[i]; return t ? t : [base.words[i].s, base.words[i].e]; };
  const moved = (i) => !!(P.times || {})[i];
  const isCut = (i) => { const c = P.cuts || []; if (!c.length) return false; const t = WT(i); return !!VC.cutAt(c, (t[0] + t[1]) / 2); };
  const thName = (i) => { const k = effTh(i); return k == null ? null : thList()[k] || null; };
  const thHidden = (n) => (P.thOff || []).includes(n);
  let TCOL = [];
  function themeCols() {  // the Notion theme colours, made to read on LOG's paper
    const pal = { bg: INK.paper || "#F4D8CD", ink: INK.ink || "#2B1712", neutral: INK.neutral || "#A1857C", accent: INK.acc || "#D9381E" };
    const names = thList(), cols = (data && data.themeColors) || [];
    TCOL = VC.themePalette(pal, names, cols);
  }
  const colOf = (name) => { const k = thList().indexOf(name); return k >= 0 ? TCOL[k % Math.max(1, TCOL.length)] : INK.ink3; };
  const termSt = (i) => { const T = termOf[i]; if (!T) return null; const t = data.terms[T[0]]; return { t, a: T[1], n: T[2], st: statusOf(t.t, t.st).st }; };

  // ---------- blocks: the transcript broken where the speaker pauses or a sentence ends on a breath
  let BLK = [], BLKOF = new Int32Array(0);
  /* lines: one caption phrase per line, exactly as the captions break them (the scene the studio drew); paragraph: running prose,
     a new paragraph after a long pause. Before the first scene, passages broken at pauses. */
  function makeBlocks() {
    BLK = []; BLKOF = new Int32Array(N()).fill(-1); let cur = null, prevE = null, prevT = "";
    const para = prefs.flow === "para", st = phraseStarts();
    for (let i = 0; i < N(); i++) {
      if (!exists(i)) continue;
      const w = base.words[i], t = WT(i), gap = prevE == null ? 0 : t[0] - prevE, endP = /[.?!…]["”’)]*$/.test(prevT);
      const n = cur ? cur.ids.length : 0;
      const brk = !cur || (para ? gap >= 3 || (gap >= 1.5 && n >= 40) || (n >= 150 && gap >= 0.5) || n >= 260
        : st ? st.has(i) && n > 0 : gap > 1.2 || (endP && gap > 0.35) || (n >= 70 && endP) || n >= 120);
      if (brk) { cur = { k: BLK.length, s: t[0], ids: [], before: prevE == null ? 0 : gap }; BLK.push(cur); }
      cur.ids.push(i); BLKOF[i] = cur.k; prevE = t[1]; prevT = w.w.trim();
    }
    BLK.forEach((B) => (B.e = WT(B.ids[B.ids.length - 1])[1]));
  }
  /* where the captions start a phrase (a new screen): the first word of each phrase of the default look and of each stretch */
  let PST = null, PSTsc = null;
  function phraseStarts() {
    if (typeof scene === "undefined" || !scene) return null; if (PSTsc === scene) return PST;
    const st = new Set(), add = (sc) => { if (!sc) return;
      if (sc.placement === "page") (sc.lines || []).forEach((L, k) => { if ((!k || L.para) && L.words[0]) st.add(L.words[0].i); });
      else (sc.phrases || []).forEach((ph) => { if (ph.words[0]) st.add(ph.words[0].i); });
      (sc.spans || []).forEach((x) => add(x.scene)); };
    add(scene); PST = st; PSTsc = scene; return st;
  }
  // ---------- the joins between words (P.breaks: 1 new line, 0 same line, -1 joined with no space) and added punctuation (P.punctAdd)
  const HY_END = /\p{L}[-‐‑]$/u, HY_START = /^[-‐‑]\p{L}/u;
  /* a word the captions show: not struck, not a hidden filler, not cut */
  function capWord(q) { if (!exists(q)) return false; const d = data.words[q]; if (!d || !String(d.w || "").trim()) return false; if (d.fl && P.fillers !== "show") return false; const t = WT(q); return !VC.cutAt(CUTS(), (t[0] + t[1]) / 2); }
  function prevCap(i) { let q = i - 1; while (q >= 0 && !capWord(q)) q--; return q; }
  function nextCap(i) { let q = i + 1; while (q < N() && !capWord(q)) q++; return q < N() ? q : -1; }
  const markAfter = (q) => { const m = (P.punctAdd || {})[q]; return m == null ? null : m; };
  function glued(i) {
    const b = (P.breaks || {})[i]; if (b === -1) return true; if (b != null) return false;
    const p = prevCap(i); if (p < 0) return false;
    return HY_END.test(info(p).text + (markAfter(p) || "")) || HY_START.test(info(i).text);
  }
  /* the join before word j: "line" (a new phrase starts at j), "space" or "glue" (no space) */
  function jState(j) { if (glued(j)) return "glue"; const st = phraseStarts(); return st && st.has(j) ? "line" : "space"; }

  const keyN = (s) => String(s || "").toLowerCase().replace(/[-_\s]+/g, " ").trim();
  /* everything left out of the video: the studio's own cuts and, when "smooth pauses" is on, the shortened pauses (engine.js cutsOf) */
  let CU = { P: null, v: [] };
  const CUTS = () => { if (CU.P !== P) CU = { P, v: VC.cutsOf(P, data) }; return CU.v; };
  function squeezeSet(on) { look({ squeeze: on ? 1 : 0 }, on ? "long pauses smoothed" : "pauses as recorded"); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); }); }
  /* seconds of a..b that are cut out of the video */
  const cutLen = (a, b) => (P.cuts || []).reduce((n, c) => n + Math.max(0, Math.min(b, c[1]) - Math.max(a, c[0])), 0);
  const meter = (el, o) => (window.Arzaghi ? Arzaghi.meter(el, o) : null);
  /* cuts: stretches of the recording left out of the video, sound and all (P.cuts, seconds, merged and sorted by the engine) */
  const DUR = () => (data && data.duration) || au.duration || 0;
  function cutsSet(list, label, key) { look({ cuts: VC.normCuts(list, DUR()) }, label, key); renderAll(); changed(); }
  function cutAdd(a, b, label) { if (b - a < 0.05) return; cutsSet([...(P.cuts || []), [a, b]], label || `cut · ${(b - a).toFixed(1)} s`); }
  /* every cut touching a..b goes back into the video */
  function cutDrop(a, b, label) { const keep = (P.cuts || []).filter((c) => c[1] <= a || c[0] >= b), n = (P.cuts || []).length - keep.length; if (!n) return; cutsSet(keep, label || `kept · ${plural(n, "cut")}`); }
  /* held words cut out: from where they start to just before the next word, so the pause before them stays and the rhythm holds */
  function cutWords(ids) {
    const ws = ids.filter(exists); if (!ws.length) return; const a0 = WT(ws[0])[0], b0 = WT(ws[ws.length - 1])[1];
    let pv = ws[0] - 1; while (pv >= 0 && !exists(pv)) pv--; let nx = ws[ws.length - 1] + 1; while (nx < N() && !exists(nx)) nx++;
    const a = Math.max(pv >= 0 ? WT(pv)[1] + 0.01 : 0, a0 - 0.02), b = nx < N() ? Math.max(b0, WT(nx)[0] - 0.04) : Math.min(DUR() || b0 + 0.05, b0 + 0.05);
    cutAdd(a, b, `cut · ${plural(ws.length, "word")} · ${(b - a).toFixed(1)} s`);
  }
  /* moved words: {index: [s, e]} or {index: null} to give a word back Claude's timing; one undo step (a drag passes a key) */
  function timeSet(patch, label, key) {
    const t = Object.assign({}, P.times || {});
    for (const [k, v] of Object.entries(patch)) { const b = base.words[k]; if (!v || (b && Math.abs(v[0] - b.s) < 0.0005 && Math.abs(v[1] - b.e) < 0.0005)) delete t[k]; else t[k] = [Math.max(0, +v[0].toFixed(3)), +v[1].toFixed(3)]; }
    look({ times: t }, label, key); renderAll(); changed();
  }
  const ALL = () => { const o = []; for (let i = 0; i < N(); i++) if (exists(i)) o.push(i); return o; };
  const curSet = () => null;

  // ---------- the log
  function wordHTML(I, set, k, cap) {
    let cls = "xw"; const th = thName(I.i), hid = th && thHidden(th);
    if (I.rm) cls += " st"; else if (I.fx) cls += " cr";
    if (I.fl) cls += " xfl"; if (I.un) cls += " un";
    const ts = termSt(I.i); if (ts && ts.st === "s" && !I.rm) cls += " tsug";
    if (I.ed === "emph") cls += " em"; else if (I.ed === "quiet") cls += " qt";
    if (I.mark) cls += " mk-" + I.mark;
    if (I.moved) cls += " tm"; if (I.cut) cls += " cut";
    if (TX.arrive.has(I.i) && prefs.arrive && !reduced) cls += " arr";
    if (TX.pin === I.i) cls += " ins";
    const sk = SPI[I.i] != null ? SPI[I.i] : -1, sw = sk >= 0 ? lookPal(SPANS()[sk].look).pal.bg : null;
    if (sk >= 0) cls += " insp";
    const vars = [th && !hid ? `--c:${colOf(th)}` : "", th && !hid || TX.arrive.has(I.i) ? `--i:${k}` : "", sw ? `--sw:${sw}` : ""].filter(Boolean).join(";");
    const st = (th && !hid ? ` data-th="1"` : "") + (vars ? ` style="${vars}"` : "");
    const t = I.text || I.orig;
    const dot = I.fx && !I.rm ? `<b class="crd" data-cr="${I.i}" aria-hidden="true"></b>` : "";
    return `<span class="${cls}" data-i="${I.i}"${st}>${esc(cap ? t.replace(/^(\P{L}*)(\p{Ll})/u, (m, a, c) => a + c.toUpperCase()) : t)}${dot}</span>`;
  }
  function blockHTML(B, set) {
    const out = [], vis = (i) => (!set || set.has(i)) && !(prefs.fillers === "hide" && info(i).fl), ids = B.ids, mark = prefs.mark;
    let prev = null, n = 0;
    const capAfter = (i) => { const q = prevCap(i); return q >= 0 && /[.?!]$/.test(PA[q] || ""); };  // a capital after an added sentence end, across lines too
    const para = prefs.flow === "para", st = para ? phraseStarts() : null, PA = P.punctAdd || {};
    for (let j = 0; j < ids.length; j++) {
      const i = ids[j];
      if (!vis(i)) {
        let r = j; while (r < ids.length && !vis(ids[r])) r++;
        if (set) { if (r < ids.length) { const lead = ids.slice(Math.max(j, r - 3), r).map((x) => esc(info(x).text)); out.push(`<span class="ell">${n ? " … " : "… "}</span><span class="lead">${lead.join(" ")}</span> `); } else out.push(`<span class="ell"> …</span>`); prev = null; }
        j = r - 1; continue;
      }
      const I = info(i), th = thName(i), hid = !th || thHidden(th);
      const pth = prev != null ? thName(prev) : null, nx = ids.slice(j + 1).find(vis), nth = nx != null ? thName(nx) : null;
      const sk = SPI[i], psk = prev != null ? SPI[prev] : -1, inS = sk >= 0 && psk === sk;
      if (prev != null) { const sameTh = !hid && pth === th, gl = glued(i), pb = st && st.has(i);
        out.push(`<span class="sp${inS ? " insp" : ""}${gl ? " gl" : ""}${pb ? " pb" : ""}" data-j="${i}"${sameTh && mark !== "bookend" ? ` data-th="1"` : ""} style="${sameTh && mark !== "bookend" ? `--c:${colOf(th)};` : ""}${inS ? `--sw:${lookPal(SPANS()[sk].look).pal.bg}` : ""}">${gl ? "" : " "}</span>`); }
      if (sk >= 0 && psk !== sk) { let q = i - 1; while (q >= 0 && !exists(q)) q--; if (q < 0 || SPI[q] !== sk) out.push(spanChip(SPANS()[sk], sk)); }
      let pre = "", post = "";
      if (!hid && mark === "bookend") { if (pth !== th) pre = `<i class="bk xs" style="--c:${colOf(th)}"></i>`; if (nth !== th) post = `<i class="bk xe" style="--c:${colOf(th)}"></i>`; }
      // punctuation: an added mark in ink, or a suggestion (faint) while suggestions are on
      const pa = PA[i], sg = !pa && pa !== "" && SUG && SUG[i];
      const pm = pa ? `<b class="pa" data-pa="${i}">${esc(pa)}</b>` : sg ? `<i class="pg" data-pg="${i}" title="suggested: a tap adds it">${esc(sg)}</i>` : "";
      out.push(pre + wordHTML(I, set, n, !I.rm && capAfter(i)) + pm + post); prev = i; n++;
    }
    return `<div class="blk" data-b="${B.k}"><span class="bt" data-t="${B.s}" data-at="${B.ids[0]}" role="button" title="play from here">${fmt(B.s)}</span>${out.join("")}</div>`;
  }
  function renderLog() {
    if (!TX.open || !data) return;
    const box = $("#txc"), set = curSet(), parts = []; spanIndex(); SUG = prefs.punct ? suggest() : null; tvUI();
    tx.dataset.flow = prefs.flow === "para" ? "para" : "lines";
    $("#txlogi").dataset.hl = prefs.hl; box.className = "mk-" + prefs.mark;
    tx.style.setProperty("--lfs", prefs.lfs + "px"); $("#txlogi").style.setProperty("--mw", prefs.mw + "ch");
    parts.push(`<div class="day">${esc((CAP && CAP.title) || "Untitled")}<small>· ${fmt(data.duration || 0)}</small></div>`);
    let om = [], omB = 0, shown = 0, blocks = 0;
    const flushOm = () => { if (!om.length) return; const L = clamp(Math.ceil(om.length / 60), 1, 4); parts.push(`<div class="el" style="--l:${L}" role="button" tabindex="0"><div class="el-t">${esc(om.slice(0, 420).join(" "))}${om.length > 420 ? " …" : ""}</div><span class="el-n">${plural(om.length, "word")} folded${omB > 1 ? " · " + omB + " passages" : ""}</span></div>`); om = []; omB = 0; };
    for (const B of BLK) {
      const vis = set ? B.ids.filter((i) => set.has(i)) : B.ids;
      if (!vis.length) { B.ids.forEach((i) => om.push(info(i).text)); omB++; continue; }
      flushOm();
      if (!set && B.before >= 4) { const a = B.s - B.before, cl = cutLen(a, B.s), sq = cl <= 0.3 && +P.squeeze ? VC.squeezeKeep(B.before) : 0;
        parts.push(`<div class="gap">pause · ${Math.round(B.before)} s${cl > 0.3 ? ` · ${cl.toFixed(1)} s cut` : sq ? ` · plays as ${sq.toFixed(1)} s` : ""}<button class="lnk gapx" type="button" data-a="${a}" data-b="${B.s}">${cl > 0.3 ? "keep it" : "cut to 0.4 s"}</button></div>`); }
      parts.push(blockHTML(B, set)); shown += vis.length; blocks++;
    }
    flushOm();
    if (!blocks) parts.push(`<p class="empty">${set ? "nothing in the transcript answers this filter." : "no words yet."}</p>`);
    box.innerHTML = parts.join(""); TX.arrive.clear(); TX.lastNow = -1;
    restoreSel(); selDraw(); nowMark(true); mmDraw(); keptUI(); caretDraw();
    if (HOV.i >= 0) { HOV.el = $(`#txc [data-i="${HOV.i}"]`); if (HOV.el) HOV.el.classList.add("hov"); }
  }
  $("#txc").addEventListener("click", (e) => {
    const el = e.target.closest(".el"); if (el) { el.classList.toggle("open"); return; }
    const bt = e.target.closest(".bt"); if (bt) { playFrom(+bt.dataset.at); return; }
    const gx = e.target.closest(".gapx"); if (gx) { const a = +gx.dataset.a, b = +gx.dataset.b; if (cutLen(a, b) > 0.3) cutDrop(a, b, "pause kept"); else cutAdd(a + 0.2, b - 0.2, `pause cut · ${(b - a - 0.4).toFixed(1)} s`); return; }
    if (TXI.noClick && performance.now() - TXI.noClick < 400) return;
    if (!getSelection().isCollapsed) return;
    const pg = e.target.closest(".pg"); if (pg) { const q = +pg.dataset.pg; caretClear(); punctSet(q, pg.textContent, `${markName(pg.textContent)} after “${info(q).text}”`); return; }  // added; a tap on it now puts the cursor after it
    const cr = e.target.closest(".crd"); if (cr) { openHist(+cr.dataset.cr); return; }
    // the cursor between words: put where the pointer is, so its row shows (on a phone, the tap)
    const put = (j, at, p) => { closeInsp(); caretAt(j, at, p); if (!TX.caret) return; clearTimeout(ROW.t); clearTimeout(ROW.out); ROW.want = -2; ROW.cv = true; rowDraw(); };
    const pa = e.target.closest(".pa"); if (pa) { const q = +pa.dataset.pa; put(nextCap(q), "after", q); return; }
    const jn = e.target.closest(".sp[data-j]"); if (jn) { put(+jn.dataset.j, "before"); return; }
    const sp = e.target.closest(".xw");
    if (sp) {  // the edge of a word puts the cursor there; the rest of it opens the word for correcting, its cursor where the click was
      const r = sp.getBoundingClientRect(), z = e.pointerType === "touch" || touch ? Math.min(12, r.width * 0.22) : Math.min(5, r.width * 0.2), i = +sp.dataset.i;
      if (e.clientX - r.left < z && prevCap(i) >= 0) { put(i, "before"); return; }
      if (r.right - e.clientX < z && nextCap(i) >= 0) { put(nextCap(i), "after", i); return; }
      editOpen(i, null, clickAt(sp, e.clientX, e.clientY)); return;
    }
    const blk = e.target.closest(".blk"); if (blk) { const hit = lineEnd(blk, e.clientX, e.clientY); if (hit) { put(hit.j, hit.at, hit.p); return; } }
    caretClear();
  });

  // ---------- doing things: every edit goes through act(), so undo and redo cover corrections, emphasis, themes and marks alike
  const snap = () => JSON.stringify({ fixes, GL, P, TH });
  function put(s) {
    const o = JSON.parse(s), f0 = Object.assign({}, fixes); fixes = o.fixes; logFixes(f0); GL = o.GL; if (o.TH) { TH = o.TH; if (typeof syncThumb === "function") syncThumb(); }
    applyFixes(); setP(o.P, false); saveEdits();
    renderAll(); ctlSync(); changed(); whenBuilt(() => { themeCols(); renderAll(); picSoon(); if (typeof renderWords === "function") renderWords(); });
  }
  /* a change to the look (a card, an option, a slider): undoable like any edit; a slider's drag is one step */
  function look(patch, label, key) {
    const before = snap(); setP(patch, false); undoStep(label, before, snap(), key);
  }
  function undoStep(label, before, after, key) {
    if (after === before) return;
    const last = TX.past[TX.past.length - 1];
    if (key && last && last.key === key && Date.now() - last.at < 2500) { last.after = after; last.at = Date.now(); }
    else { TX.past.push({ label, before, after, key, at: Date.now() }); if (TX.past.length > 300) TX.past.shift(); if (!key) toast(label); }
    TX.fut = []; undoUI(); ctlSync(); changed(); whenBuilt(picSoon);
  }
  /* the thumbnail's controls (its own panel) step through the same history */
  if (typeof setT === "function") { const setT0 = setT; setT = function (patch, lk) { const before = snap(); setT0(patch, lk, false); undoStep("thumbnail", before, snap(), "thumb:" + Object.keys(Object.assign({}, patch || {}, lk || {})).join(",")); }; }
  /* every word whose text changed (a correction, a strike, a retype, an undo) adds what it became to its history, kept with the
     edits (fixLog: {index: [[text, ms], ...]}, "" = struck); what Claude heard is the word's first version, from the captions */
  function logFixes(f0) {
    if (typeof fixLog !== "object" || !fixLog) return; const now = Date.now(), seen = new Set([...Object.keys(f0), ...Object.keys(fixes)]);
    for (const k of seen) {
      const a = k in f0 ? f0[k] : null, b = k in fixes ? fixes[k] : null; if (a === b) continue;
      const L = fixLog[k] || (fixLog[k] = []), t = b == null ? base.words[k].w.trim() : b;
      if (!L.length && a != null) L.push([a, now - 1]);  // a correction from before the history was kept
      if (!L.length || L[L.length - 1][0] !== t) L.push([t, now]); if (L.length > 12) L.splice(0, L.length - 12);
    }
  }
  function act(label, fn) {
    const before = snap(), f0 = Object.assign({}, fixes); const patch = fn() || {};
    applyFixes(); logFixes(f0); setP(patch, false); saveEdits();
    const after = snap(); if (after === before) return;
    TX.past.push({ label, before, after }); if (TX.past.length > 300) TX.past.shift(); TX.fut = []; undoUI(); toast(label);
    renderAll(); changed(); whenBuilt(() => { themeCols(); renderAll(); if (typeof renderWords === "function") renderWords(); });
  }
  function undo() { const x = TX.past.pop(); if (!x) { toast("nothing to undo"); return; } put(x.before); TX.fut.push(x); undoUI(); toast("undone · " + x.label); }
  function redo() { const x = TX.fut.pop(); if (!x) return; put(x.after); TX.past.push(x); undoUI(); toast("redone · " + x.label); }
  function undoUI() { const u = $("#txundo"), r = $("#txredo"); u.disabled = !TX.past.length; r.disabled = !TX.fut.length; u.title = TX.past.length ? "undo " + TX.past[TX.past.length - 1].label : ""; r.title = TX.fut.length ? "redo " + TX.fut[TX.fut.length - 1].label : ""; }
  $("#txundo").onclick = undo; $("#txredo").onclick = redo;

  const words = (ids) => ids.filter((i) => !info(i).fl || i in fixes);
  function strike(ids) {
    const on = ids.filter((i) => fixes[i] !== ""); TX.arrive = new Set();
    if (on.length) act(`struck · ${plural(on.length, "word")}`, () => { on.forEach((i) => (fixes[i] = "")); });
    else act(`back · ${plural(ids.length, "word")}`, () => { ids.forEach((i) => { if (fixes[i] === "") delete fixes[i]; }); ids.forEach((i) => TX.arrive.add(i)); });
  }
  function correct(i, v, also) {
    v = String(v || "").replace(/\s+/g, " ").trim(); const I = info(i);
    const now = (q) => { const Q = q === i ? I : info(q); return Q.rm ? "" : (q in fixes ? fixes[q] : Q.orig); };
    const ids = [i, ...(also || [])].filter((q) => now(q) !== v); if (!ids.length) return false;
    const where = ids.length > 1 ? ` · ${ids.length} places` : "";
    act(v ? `corrected · ${v}${where}` : `struck · ${I.orig}${where}`, () => { ids.forEach((q) => { const o = base.words[q].w.trim(); if (!v) fixes[q] = ""; else if (v === o) delete fixes[q]; else fixes[q] = v; TX.arrive.add(q); }); });
    return true;
  }
  /* the other words written with exactly the same characters as this one (struck words left out) */
  function sameAs(i) { const t = info(i).text, out = []; if (!t) return out; for (let q = 0; q < N(); q++) { if (q === i || !exists(q)) continue; const Q = info(q); if (!Q.rm && Q.text === t) out.push(q); } return out; }
  function retype(ids, v) {  // a stretch, retyped: the words take the new ones in order; extra new words join the last, missing ones are struck
    const toks = String(v || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean), ws = ids.filter((i) => !info(i).fl || i in fixes);
    if (!ws.length) return;
    act(`retyped · ${plural(ws.length, "word")}`, () => {
      ws.forEach((i, k) => { const t = k < ws.length - 1 ? toks[k] : toks.slice(k).join(" "); const o = base.words[i].w.trim();
        if (!t) fixes[i] = ""; else if (t === o) delete fixes[i]; else fixes[i] = t; TX.arrive.add(i); });
    });
  }
  function emphasis(ids, v) {
    const e = Object.assign({}, P.edits), ws = words(ids), all = ws.every((i) => e[i] === v);
    act(all || v == null ? `emphasis back to auto · ${plural(ws.length, "word")}` : `${v === "emph" ? "heavier" : v === "quiet" ? "quieter" : "normal"} · ${plural(ws.length, "word")}`, () => {
      ws.forEach((i) => { if (all || v == null) delete e[i]; else e[i] = v; }); return { edits: e };
    });
  }
  function markAs(ids, m) {
    const mk = Object.assign({}, P.marks), ws = words(ids), all = ws.every((i) => info(i).mark === m);
    act(all ? `unmarked · ${plural(ws.length, "word")}` : `${m} · ${plural(ws.length, "word")}`, () => { ws.forEach((i) => { if (all) { if (VC.markOf(info(i).orig).mark) mk[i] = "none"; else delete mk[i]; } else mk[i] = m; }); return { marks: mk }; });
  }
  /* a theme on held words: here only, every place the same words are said, or also in the Notion glossary (as the word sheet does) */
  function theme(ids, name) {
    const ws = words(ids); if (!ws.length) return;
    const a = ws[0], b = ws[ws.length - 1], txt = textOf(a, b), scope = TX.scope;
    const spans = scope === "here" ? [[a, b]] : findSeq(a, b);
    act(`${name ? name : "no theme"} · ${scope === "here" ? plural(ws.length, "word") : plural(spans.length, "place")}${scope === "gloss" ? " · glossary next run" : ""}`, () => {
      if (scope === "gloss") {
        const g = selTerm(a, b, txt);
        if (g) glOp(name ? { op: "theme", term: g.t, theme: name } : { op: "reject", term: g.t });
        else if (name) glOp({ op: "add", term: txt, theme: name, ex: `${fmt(base.words[a].s)} “${txt}”` });
      }
      if (name && !thList().includes(name)) glOp({ op: "newTheme", name });
      const e = Object.assign({}, P.thEdits);
      spans.forEach(([x, y]) => { for (let q = x; q <= y; q++) {
        if (scope === "here" && !ws.includes(q)) continue; if (info(q).fl) continue;
        const auto = data.words[q].th != null ? data.themes[data.words[q].th] : "";
        if (name === auto) delete e[q]; else e[q] = name;
      } });
      return { thEdits: e };
    });
  }
  function seek(t) { au.currentTime = clamp(t, 0, au.duration || data.duration || 0); dirty = true; TX.userScroll = 0; nowMark(true); }
  function playFrom(i) { seek(WT(i)[0] - 0.3); au.play().catch(() => {}); }
  function jumpTo(i) {
    if (!au.paused || !exists(i) || thumbOn) return; const [s0, e0] = WT(i), t = s0 + Math.min(0.12, Math.max(0, e0 - s0) / 2);
    if (Math.abs((au.currentTime || 0) - t) < 0.005) return; au.currentTime = clamp(t, 0, au.duration || data.duration || 0); dirty = true; nowMark(false);
  }
  function jump(d) { seek((au.currentTime || 0) + d); drawScrub(); pbWake(); }

  // ---------- one word under the pointer, lit the same way in the transcript, the timeline and the picture
  const HOV = { i: -1, el: null };
  const hovBox = (() => { const st = document.getElementById("stage"); if (!st) return null; const b = h("i", { class: "xhov", hidden: true, "aria-hidden": "true" }); st.append(b); return b; })();
  function hover(i) {
    if (i === HOV.i) return; HOV.i = i; TX.hover = i;
    if (HOV.el) HOV.el.classList.remove("hov"); HOV.el = i >= 0 ? $(`#txc [data-i="${i}"]`) : null; if (HOV.el) HOV.el.classList.add("hov");
    hoverPic(); if (TXI.timeline && TXI.timeline.hover) TXI.timeline.hover(i);
  }
  function hoverPic() {
    if (!hovBox) return; const sc = typeof compare !== "undefined" && compare && plainScene ? plainScene : scene;
    const b = HOV.i >= 0 && !thumbOn && sc ? (boxes || []).find((x) => x.i === HOV.i) : null; if (!b) { hovBox.hidden = true; return; }
    const px = 4, L = ((b.x - px) / sc.W) * 100, T = ((b.y - px) / sc.H) * 100;
    Object.assign(hovBox.style, { left: L + "%", top: T + "%", width: ((b.w + px * 2) / sc.W) * 100 + "%", height: ((b.h + px * 2) / sc.H) * 100 + "%" }); hovBox.hidden = false;
  }
  $("#txc").addEventListener("pointerover", (e) => { if (e.pointerType === "touch") return; const w = e.target.closest && e.target.closest(".xw"); hover(w ? +w.dataset.i : -1); });
  $("#txc").addEventListener("pointerleave", () => hover(-1));
  { const st = document.getElementById("stage"); if (st) {
    st.addEventListener("pointermove", (e) => { if (e.pointerType === "touch" || thumbOn || !scene) return; const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * scene.W, y = ((e.clientY - r.top) / r.height) * scene.H;
      const hit = (boxes || []).find((b) => x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y && y <= b.y + b.h); hover(hit ? hit.i : -1); st.style.cursor = hit && au.paused ? "pointer" : ""; });
    st.addEventListener("pointerleave", () => { hover(-1); st.style.cursor = ""; }); } }


  // ---------- the cursor between words. A click (or tap) between two words, at a word's edge, or at the start or end of a line puts
  // it there. Backspace joins: a new line becomes a space (the two phrases share the screen), a space becomes no space (well-trained),
  // and an added mark before the cursor goes first. Enter starts a new line there, once. A mark typed (, . ; : ? ! … — -) follows the
  // word before the cursor. ← → move it; esc lets it go. On a phone its row above the cursor does the same.
  const MARKS = [[",", "comma"], [".", "full stop"], ["?", "question mark"], ["…", "trailing off"], ["—", "dash"], ["-", "hyphen", "joins the next word with no space"]];
  const markName = (m) => (MARKS.find((x) => x[0] === m) || [m, m === ";" ? "semicolon" : m === ":" ? "colon" : m === "!" ? "exclamation" : "mark"])[1];
  function caretAt(j, at, p, lit) {
    if (at === "after" ? !(p >= 0 && exists(p)) : j == null || j < 0 || !exists(j)) { caretClear(); return; }
    TX.caret = { j: j == null ? -1 : j, at: at || "before", p: p != null ? p : prevCap(j), used: false }; getSelection().removeAllRanges(); hover(-1);
    if ($("#txinsp").hidden) pinSet(lit != null ? lit : -1); ROW.hov = -1; ROW.cv = false; caretDraw();
  }
  function caretClear() { if (!TX.caret) return; TX.caret = null; if ($("#txinsp").hidden) pinSet(-1); caretDraw(); }
  function pinSet(i) { TX.pin = i; $$("#txc .ins").forEach((x) => x.classList.remove("ins")); const el = i >= 0 && $(`#txc [data-i="${i}"]`); if (el) el.classList.add("ins"); }
  /* the cursor after a word (after its mark), as after a correction or with ← →: nothing else opens. Space plays from the word;
     typing corrects it; enter, backspace and the marks work on the space after it; its row shows while the pointer is on it */
  function wordCaret(i) {
    if (!exists(i)) return; if (TX.editing) commitEdit(); closeInsp(); closeHist(); if (!$("#txsel").hidden) closeSel(true);
    caretAt(nextCap(i), "after", i); jumpTo(i);
  }
  /* where in a word a click landed, in characters, so the correction's cursor goes there */
  function clickAt(el, x, y) {
    let node = null, off = 0;
    if (document.caretPositionFromPoint) { const q = document.caretPositionFromPoint(x, y); if (q) { node = q.offsetNode; off = q.offset; } }
    else if (document.caretRangeFromPoint) { const q = document.caretRangeFromPoint(x, y); if (q) { node = q.startContainer; off = q.startOffset; } }
    if (!node || !el.contains(node)) return "end";
    const rg = document.createRange(); rg.setStart(el, 0); try { rg.setEnd(node, off); } catch (err) { return "end"; } return rg.toString().length;
  }
  /* where a click in a line's empty space lands: before the first word of the line it is level with, or after its last word */
  function lineEnd(blk, x, y) {
    const ws = $$(".xw", blk).filter((el) => { const r = el.getClientRects()[0]; return r && y >= r.top - 4 && y <= r.bottom + 4; }); if (!ws.length) return null;
    const a = ws[0], b = ws[ws.length - 1], ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    if (x <= ra.left) { const j = +a.dataset.i; return prevCap(j) >= 0 ? { j, at: "before" } : null; }
    if (x >= rb.right) { const p = +b.dataset.i, j = nextCap(p); return j >= 0 ? { j, at: "after", p } : null; }
    return null;
  }
  function caretDraw() {
    const ca = $("#txcaret"), row = $("#txjr"), C = TX.caret;
    if (!C || !TX.open) { ca.hidden = true; ROW.at = null; rowDraw(); return; }
    const L = $("#txlogi").getBoundingClientRect(); let x, top, hh;
    if (C.at === "after") {
      const w = $(`#txc [data-i="${C.p}"]`); if (!w) { ca.hidden = true; ROW.at = null; rowDraw(); return; }
      const m = $(`#txc [data-pa="${C.p}"], #txc [data-pg="${C.p}"]`), rs = (m || w).getClientRects(), r = rs[rs.length - 1]; x = r.right + 1.5; top = r.top; hh = r.height;
    } else {
      const w = $(`#txc [data-i="${C.j}"]`), sp = $(`#txc .sp[data-j="${C.j}"]`); if (!w) { ca.hidden = true; ROW.at = null; rowDraw(); return; }
      const r = w.getClientRects()[0], rs = sp && sp.getClientRects()[0]; top = r.top; hh = r.height;
      x = rs && Math.abs(rs.top - r.top) < r.height / 2 && rs.width > 1 ? rs.left + rs.width / 2 : r.left - 1.5;
    }
    Object.assign(ca.style, { left: x - L.left - 1 + "px", top: top - L.top + 2 + "px", height: hh - 4 + "px" }); ca.hidden = false;
    ca.classList.remove("blink"); void ca.offsetWidth; ca.classList.add("blink");
    ROW.at = { x, top, hh }; rowDraw();
  }
  // ---------- one small row of icons over a word: shown while the pointer rests on a word (mouse, pen), and over the cursor (with
  // the joins and the marks for the space after the word); on a phone a tap on a word shows it
  const ROW = { hov: -1, want: -1, t: 0, out: 0, at: null, key: "", cv: false, press: 0 };
  const RI = (d) => `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const RICON = {
    play: RI(`<path d="M5 3.2v9.6L12.6 8z" fill="currentColor" stroke="none"/>`),
    edit: RI(`<path d="M10.6 2.6l2.8 2.8L6 12.8H3.2V10z"/><path d="M9.2 4l2.8 2.8"/>`),
    strike: RI(`<path d="M2.5 8h11"/><path d="M11 4.6C10.4 3.6 9.3 3 8 3 6.3 3 5 3.9 5 5.2c0 .9.5 1.5 1.3 1.9"/><path d="M5 11.2c.6 1 1.7 1.8 3.1 1.8 1.8 0 3-.9 3-2.3 0-.5-.2-1-.5-1.3"/>`),
    timing: RI(`<circle cx="8" cy="8.5" r="5.5"/><path d="M8 5.6v2.9l2 1.3M6.5 1.5h3"/>`),
    hist: RI(`<path d="M2.8 8.5a5.3 5.3 0 1 0 1.6-3.8"/><path d="M2.6 2.4v2.8h2.8"/><path d="M8 5.6v2.9l1.9 1.2"/>`),
    more: RI(`<circle cx="3.4" cy="8" r="1.15" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.15" fill="currentColor" stroke="none"/><circle cx="12.6" cy="8" r="1.15" fill="currentColor" stroke="none"/>`),
  };
  const rowFree = () => TX.open && !TX.editing && $("#txsel").hidden && $("#txinsp").hidden && $("#txhist").hidden && !(TXI.timing && TXI.timing.isOpen()) && getSelection().isCollapsed;
  function rowDraw() {
    const row = $("#txjr"), C = TX.caret, hv = ROW.hov >= 0 && rowFree() && $(`#txc [data-i="${ROW.hov}"]`) ? ROW.hov : -1;
    const ed = touch && TX.editing && !$("#txed").hidden ? TX.editing.i : -1;
    const mode = ed >= 0 ? "edit" : hv >= 0 ? "hover" : C && ROW.at && ROW.cv && !TX.editing ? "caret" : "";
    if (!mode) { if (ROW.press && performance.now() - ROW.press < 700) return; row.hidden = true; ROW.key = ""; return; }
    const w = mode === "edit" ? ed : mode === "hover" ? hv : -1;
    jrUI(mode, w); row.hidden = false; row.dataset.mode = mode;
    const L = $("#txlogi").getBoundingClientRect(); let x, top, hh;
    if (mode === "hover") { const el = $(`#txc [data-i="${w}"]`), r = el.getClientRects()[0]; x = r.left + r.width / 2; top = r.top; hh = r.height; }
    else if (mode === "edit") { const r = $("#txed").getBoundingClientRect(); x = r.left + Math.min(r.width, 160) / 2; top = r.top; hh = r.height; }
    else ({ x, top, hh } = ROW.at);
    const rw = row.offsetWidth || 200, rh = row.offsetHeight || 30, lx = clamp(x - L.left - rw / 2, 0, Math.max(0, L.width - rw));
    // over the line, or under it when the top of the transcript would hide it
    const above = top - L.top - rh - 6, seen = $("#txlog").getBoundingClientRect().top - L.top + 20;
    row.style.left = lx + "px"; row.style.top = (above >= seen ? above : top - L.top + hh + 6) + "px";
  }
  /* the row: the word's own icons (play from here, correct, strike, timing, its history when corrected, more); with the cursor
     also join, new line, a space back and the marks */
  function jrUI(mode, w) {
    const C = TX.caret, row = $("#txjr");
    const b = (k, label, tip, on, dis, ico) => `<button type="button" data-jr="${k}"${on ? ' aria-pressed="true"' : ""}${dis ? " disabled" : ""} data-tip="${esc(tip)}" aria-label="${esc(label)}"${ico ? ' class="ico"' : ""}>${ico || label}</button>`;
    const parts = [];
    if (w >= 0) {
      const I = info(w);
      parts.push(b("play", "play from here", "play from here\n\nFrom this word. In its correction, before anything is typed, the space bar does the same.", false, false, RICON.play),
        mode === "edit" ? "" : b("edit", "correct", "correct\n\nType the word as it should read. A click on the word does the same.", false, false, RICON.edit),
        b("strike", I.rm ? "back" : "strike", I.rm ? "back\n\nThe word returns to the captions." : "strike\n\nOut of the captions; the sound stays in the video.", I.rm, false, RICON.strike),
        b("timing", "timing", "timing\n\nThe word over its sound: move it, or stretch its edges. With a mouse, hold the word and drag.", I.moved, false, RICON.timing),
        I.fx && !I.rm ? b("hist", "history", "history\n\nWhat the word was before, and a tap to go back to it. The orange dot does the same.", false, false, RICON.hist) : "",
        b("more", "more", "more\n\nIts time, theme, glossary term and weight.", false, false, RICON.more));
    }
    if (mode === "caret" && C) {
      const st = C.j >= 0 ? jState(C.j) : "end", m = C.p >= 0 ? markAfter(C.p) : null, wj = C.j >= 0 ? info(C.j).text : "";
      if (parts.length) parts.push(`<i class="sep br" aria-hidden="true"></i>`);
      parts.push(
        b("join", "⌫ join", st === "line" ? "join\n\nThe line after the cursor joins the one before it: they share the screen. Backspace does the same." : st === "space" ? "join\n\nThe two words join with no space between them. Backspace does the same." : "join\n\nAlready joined.", false, st === "glue" || st === "end"),
        b("line", "↵ new line", st === "line" ? "new line\n\nA new line already starts here." : `new line\n\nA new phrase starts at “${wj}”: the words after the cursor go to the next screen. Enter does the same.`, st === "line", st === "line" || st === "end"),
        st === "glue" ? b("space", "␣ space", "space\n\nThe space between the two words comes back. Shift and the space bar do the same.") : "",
        `<i class="sep br2" aria-hidden="true"></i>`,
        ...MARKS.map(([k, n, d]) => b("m" + k, k, `${n}\n\n${d ? d[0].toUpperCase() + d.slice(1) + "." : "After the word before the cursor."} Typing ${k} does the same; again takes it off.`, m === k, C.p < 0)));
      if (w < 0) parts.push(`<i class="sep" aria-hidden="true"></i>`, b("play", "play from here", C.at === "after" ? "play from here\n\nFrom the word before the cursor. The space bar does the same." : "play from here\n\nFrom the word after the cursor. The space bar does the same.", false, false, RICON.play));
    }
    const html = parts.join(""); row.dataset.w = String(w);
    if (html === ROW.key) return; ROW.key = html; row.innerHTML = html;
  }
  function rowHover(i) { ROW.hov = i; rowDraw(); }
  function rowHide() { clearTimeout(ROW.t); clearTimeout(ROW.out); ROW.want = -1; ROW.cv = false; if (ROW.hov >= 0) rowHover(-1); else rowDraw(); }
  /* nothing stays open: the row shows while the pointer rests on a word (about a third of a second; a moment when a row is already
     up) or on the cursor between words, and goes a moment after the pointer leaves both it and the row */
  const nearCaret = (x, y) => { const A = ROW.at; return !!(A && TX.caret && Math.abs(x - A.x) <= 8 && y >= A.top - 3 && y <= A.top + A.hh + 3); };
  function rowLeave() { if (ROW.want !== -1 || $("#txjr").matches(":hover")) return; ROW.cv = false; rowHover(-1); }
  function rowWant(i) {  // i: a word, -2 the cursor, -1 neither
    if (i === ROW.want) return; ROW.want = i; clearTimeout(ROW.t); clearTimeout(ROW.out);
    const up = ROW.cv ? -2 : ROW.hov; if (i === up) return;
    if (i === -1) { ROW.out = setTimeout(rowLeave, 320); return; }
    ROW.t = setTimeout(() => { if (ROW.want !== i || !rowFree()) return; if (i === -2) { ROW.hov = -1; ROW.cv = true; rowDraw(); } else { ROW.cv = false; rowHover(i); } }, i === -2 ? 90 : up !== -1 ? 150 : 340);
  }
  $("#txlogi").addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || touch || (e.buttons & 1) || TX.ptr) return;
    if (e.target.closest && e.target.closest("#txjr")) { clearTimeout(ROW.out); clearTimeout(ROW.t); ROW.want = ROW.cv ? -2 : ROW.hov; return; }
    const w = e.target.closest && e.target.closest("#txc .xw"); rowWant(nearCaret(e.clientX, e.clientY) ? -2 : w ? +w.dataset.i : -1);
  });
  $("#txlogi").addEventListener("pointerleave", () => { ROW.want = -1; clearTimeout(ROW.t); clearTimeout(ROW.out); ROW.out = setTimeout(rowLeave, 320); });
  $("#txjr").addEventListener("pointerenter", () => { clearTimeout(ROW.out); clearTimeout(ROW.t); });
  for (const ev of ["pointerdown", "mousedown"]) $("#txjr").addEventListener(ev, (e) => { e.preventDefault(); ROW.press = performance.now(); });
  $("#txjr").addEventListener("click", (e) => { const b = e.target.closest("[data-jr]"); if (!b || b.disabled) return; const k = b.dataset.jr, w = +($("#txjr").dataset.w || -1); ROW.press = 0;
    const E = TX.editing; if (E && k !== "play") { commitEdit(); edEnd(E.i, "quiet"); }
    if (k === "play") { const C = TX.caret, i = w >= 0 ? w : C ? (C.at === "after" ? C.p : C.j) : -1; if (i >= 0) { playFrom(i); if (C) C.used = true; if (E) { E.played = true; E.inp.focus({ preventScroll: true }); } } }
    else if (k === "edit") editOpen(w, null, "end");
    else if (k === "strike") strike([w]);
    else if (k === "timing") { if (TXI.timing) { rowHide(); caretClear(); TXI.timing.open(w, true); } }
    else if (k === "hist") openHist(w);
    else if (k === "more") { rowHide(); openInsp(w); }
    else if (k === "join") caretBack(); else if (k === "line") caretEnter(); else if (k === "space") caretSpace();
    else if (k[0] === "m") caretMark(k.slice(1)); });
  function joinSet(j, v, label, after) {
    const b = Object.assign({}, P.breaks || {}); if (v == null) delete b[j]; else b[j] = v;
    look({ breaks: b }, label); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); if (after) after(); });
  }
  function punctSet(q, m, label) {
    const pa = Object.assign({}, P.punctAdd || {}); if (m == null) delete pa[q]; else pa[q] = m;
    look({ punctAdd: pa }, label); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); });
  }
  /* backspace: the mark before the cursor goes first (an added one, a suggestion, or one the transcript had); then the join steps down */
  function caretBack() {
    const C = TX.caret; if (!C) return; const j = C.j, p = C.p, m = p >= 0 ? markAfter(p) : null;
    if (m) { punctSet(p, SUG && SUG[p] ? "" : null, `${markName(m)} taken off · “${info(p).text}”`); return; }
    if (p >= 0 && SUG && SUG[p] && m !== "") { punctSet(p, "", `no ${markName(SUG[p])} after “${info(p).text}”`); return; }
    if (p >= 0 && C.at === "after" && /[,.;:!?…—]$/.test(info(p).text)) { correct(p, info(p).text.slice(0, -1)); return; }
    if (j < 0) return;
    const st = jState(j), wj = info(j).text, wp = p >= 0 ? info(p).text : "";
    if (st === "line") joinSet(j, 0, `joined · “${wp} ${wj}” share a line`, () => { const s2 = phraseStarts(); if (s2 && s2.has(j)) toast(`that phrase is full · ${P.maxLines || 3} lines on screen (format)`); });
    else if (st === "space") joinSet(j, -1, `joined · “${wp}${wj}”`);
    else toast("already joined");
  }
  function caretEnter() {
    const C = TX.caret; if (!C || C.j < 0) return; const st = jState(C.j);
    if (st === "line") { toast("a new line already starts here"); return; }
    joinSet(C.j, 1, `new line · from “${info(C.j).text}”`);
  }
  function caretSpace() { const C = TX.caret; if (!C || C.j < 0 || jState(C.j) !== "glue") return false; joinSet(C.j, 0, `space · “${info(C.p).text} ${info(C.j).text}”`); return true; }
  function caretMark(k) {
    const C = TX.caret; if (!C || C.p < 0) return; const cur = markAfter(C.p);
    const m = k === "." && cur === "." ? "…" : cur === k ? (SUG && SUG[C.p] ? "" : null) : k;
    const label = m ? `${markName(m)} after “${info(C.p).text}”` : `${markName(k)} taken off · “${info(C.p).text}”`;
    // a hyphen joins the next word, so a new line or a space set by hand at the cursor goes with it, in the same step
    if (m === "-" && C.j >= 0 && (P.breaks || {})[C.j] != null) {
      const pa = Object.assign({}, P.punctAdd || {}, { [C.p]: m }), b = Object.assign({}, P.breaks); delete b[C.j];
      look({ punctAdd: pa, breaks: b }, label); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); }); return;
    }
    punctSet(C.p, m, label);
  }
  function caretMove(d) {
    const C = TX.caret; if (!C) return; const p = C.p, q = d < 0 ? (p >= 0 ? prevCap(p) : -1) : p >= 0 ? nextCap(p) : C.j;
    if (q == null || q < 0) return; wordCaret(q); toView(q);
  }
  /* keys while the cursor is between words; true when the key was the cursor's */
  function caretKey(e) {
    const k = e.key;
    if (k === "Backspace" || k === "Delete") { e.preventDefault(); caretBack(); return true; }
    if (k === "Enter") { e.preventDefault(); caretEnter(); return true; }
    if (k === " ") {  // the first press plays from the word at the cursor; then play and pause as usual
      e.preventDefault(); const C = TX.caret; if (e.shiftKey) { caretSpace(); return true; }
      if (!au.paused) au.pause(); else if (!C.used) { const i = C.at === "after" ? C.p : C.j; if (i >= 0) playFrom(i); C.used = true; } else au.play().catch(() => {});
      return true;
    }
    if (k.length === 1 && /[\p{L}'’]/u.test(k)) { e.preventDefault(); const C = TX.caret, i = C.at === "after" ? C.p : C.j; if (i >= 0) editOpen(i, k, C.at === "after" ? "end" : "start"); return true; }
    if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); caretMove(k === "ArrowLeft" ? -1 : 1); return true; }
    if ([",", ".", ";", ":", "?", "!", "…", "—", "–", "-"].includes(k)) { e.preventDefault(); caretMark(k === "–" ? "—" : k); return true; }
    return false;
  }

  // ---------- punctuation suggested from the voice, not from grammar: how long the pause after a word is, against this speaker's own
  // pauses; whether the voice falls into it (an end) or lifts (a list, a thought going on); whether the word is drawn out; a word said
  // again (a restart). Nothing is added until it is accepted; a mark taken off stays off.
  let SUG = null;
  function suggest() {
    const ids = []; for (let i = 0; i < N(); i++) if (capWord(i)) ids.push(i);
    if (ids.length < 2) return {};
    const gaps = ids.map((i, k) => (k + 1 < ids.length ? Math.max(0, WT(ids[k + 1])[0] - WT(i)[1]) : 9));
    const sorted = gaps.slice(0, -1).sort((a, b) => a - b), q = (f) => sorted[Math.floor(f * (sorted.length - 1))] || 0;
    const g70 = Math.max(0.22, q(0.7)), g90 = Math.max(0.55, q(0.9));
    const ps = ids.map((i) => base.words[i].pitch).filter((v) => v != null), pm = ps.reduce((a, b) => a + b, 0) / Math.max(1, ps.length);
    const psd = Math.sqrt(ps.reduce((a, b) => a + (b - pm) * (b - pm), 0) / Math.max(1, ps.length)) || 1;
    const pz = (b) => (b.pz != null ? b.pz : b.pitch != null ? (b.pitch - pm) / psd : 0);
    const bare = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ""), out = {}, PA = P.punctAdd || {};
    ids.forEach((i, k) => {
      if (PA[i] != null) return;  // set by hand, or taken off
      const t = info(i).text; if (/[.,;:!?…—–-]["'”’)\]]*$/.test(t)) return;  // the transcript has its own mark
      if (k + 1 >= ids.length) { out[i] = "."; return; }
      const j = ids[k + 1]; if (glued(j)) return;
      const g = gaps[k], b = base.words[i], nb = base.words[j];
      const fall = (b.slope || 0) <= -4 || pz(b) <= -0.6, rise = (b.slope || 0) >= 5 && pz(b) >= 0.3, reset = pz(nb) - pz(b) >= 1, drawn = (b.stretch || 0) >= 0.9;
      const again = bare(t) && bare(t) === bare(info(j).text);
      let m = null;
      if (again && g < 0.6) m = "—";
      else if (g >= 2 && !fall) m = "…";
      else if (g >= g90 && (fall || reset || g >= 1.5)) m = ".";
      else if (g >= g70 || (g >= 0.12 && drawn) || (rise && g >= 0.15)) m = ",";
      if (m) out[i] = m;
    });
    return out;
  }
  function acceptAll() {
    if (!SUG) return; const n = Object.keys(SUG).length; if (!n) return;
    const pa = Object.assign({}, P.punctAdd || {}, SUG);
    look({ punctAdd: pa }, `punctuation · ${plural(n, "mark")} added`); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); });
  }

  // ---------- the transcript's own row: lines or paragraph, punctuation suggestions, smoothed pauses
  function tvUI() {
    const r = $("#txtv"); if (!r) return; const n = SUG ? Object.keys(SUG).length : 0, fl = prefs.flow === "para" ? "para" : "lines";
    const tb = (attrs, label, tip) => `<button type="button" ${attrs} data-tip="${esc(tip)}">${label}</button>`;
    r.innerHTML = (`<span class="opts" role="group" aria-label="Layout">`
      + tb(`data-flow="lines" aria-pressed="${fl === "lines"}"`, "lines", "lines\n\nOne caption phrase per line, as it shows on screen. Click between two words: enter starts a new line, backspace joins.")
      + tb(`data-flow="para" aria-pressed="${fl === "para"}"`, "paragraph", "paragraph\n\nThe words as running prose; a thin mark shows where a phrase ends.") + `</span>`
      + tb(`class="xtg" data-tv="follow" aria-pressed="${!!prefs.follow}"`, "follow", "follow\n\nThe transcript keeps the playing word in sight. Scrolling away holds it until the arrow brings the word back.")
      + tb(`class="xtg" data-tv="punct" aria-pressed="${!!prefs.punct}"`, "punctuation", "punctuation\n\nSuggests marks from the voice itself: the length of each pause against your own, the voice falling or lifting, a word drawn out or said again. Faint until a tap adds one.")
      + (prefs.punct ? tb(`class="lnk" data-tv="all"${n ? "" : " disabled"}`, n ? `add all ${n}` : "none left", "add all\n\nEvery faint mark goes in, as one step.") : "")
      + tb(`class="xtg" data-tv="squeeze" aria-pressed="${!!+P.squeeze}"`, "smooth pauses", "smooth pauses\n\nEvery pause over a second is shortened in proportion: 3 s plays as 1.1 s, 6 s as 1.2 s, 20 s as 1.7 s. Off: as recorded.")).replace(/\\n\\n/g, "&#10;&#10;");
    followUI();
  }
  /* the transcript starts under the row, however many lines the row takes (two on a phone) */
  if (window.ResizeObserver) new ResizeObserver(() => { const hh = $("#txtv").offsetHeight; $("#txlog").style.top = hh ? hh + "px" : ""; }).observe($("#txtv"));
  $("#txtv").addEventListener("click", (e) => {
    const f = e.target.closest("button[data-flow]"); if (f) { prefs.flow = f.dataset.flow; savePrefs(); const top = topWord(); renderAll(); if (top >= 0) scrollToWord(top); return; }
    const t = e.target.closest("[data-tv]"); if (!t || t.disabled) return;
    if (t.dataset.tv === "follow") { prefs.follow = !prefs.follow; savePrefs(); TX.userScroll = 0; followUI(); nowMark(true); }
    else if (t.dataset.tv === "punct") { prefs.punct = !prefs.punct; savePrefs(); renderAll(); }
    else if (t.dataset.tv === "all") acceptAll();
    else if (t.dataset.tv === "squeeze") squeezeSet(!+P.squeeze);
  });
  /* the first word in sight, and back to it (a change of layout, or the page coming back after the sign-in is renewed) */
  function topWord() { const L = $("#txlog").getBoundingClientRect(); for (const el of $$("#txc .xw")) { const r = el.getBoundingClientRect(); if (r.bottom > L.top + 30) return +el.dataset.i; } return -1; }
  function scrollToWord(i) { const el = $(`#txc [data-i="${i}"]`), log = $("#txlog"); if (!el) return; log.scrollTop += el.getBoundingClientRect().top - log.getBoundingClientRect().top - 40; }

  // ---------- play from a line: its time shows beside the line under the pointer; a click plays from its first word
  const GUT = { i: -1 };
  $("#txc").addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return; const w = e.target.closest && e.target.closest(".xw"); if (!w) return;
    const blk = w.closest(".blk"), r0 = w.getClientRects()[0]; if (!blk || !r0) return;
    let first = w; for (let q = w.previousElementSibling; q; q = q.previousElementSibling) { if (!q.classList.contains("xw")) continue; const r = q.getClientRects()[0]; if (!r || Math.abs(r.top - r0.top) > 3) break; first = q; }
    const i = +first.dataset.i, g = $("#txgut"); if (i === GUT.i && !g.hidden) return; GUT.i = i;
    const L = $("#txlogi").getBoundingClientRect(), B = blk.getBoundingClientRect();
    g.innerHTML = `<b aria-hidden="true">▶</b>${fmt(WT(i)[0])}`; g.setAttribute("aria-label", "play from " + fmt(WT(i)[0]));
    g.style.top = r0.top - L.top + r0.height / 2 + "px"; g.style.right = L.right - B.left + 8 + "px"; g.hidden = false;
  });
  $("#txlogi").addEventListener("pointerleave", () => { $("#txgut").hidden = true; GUT.i = -1; });
  $("#txgut").onclick = () => { if (GUT.i >= 0) playFrom(GUT.i); };

  // ---------- word timing, shared by the timeline and the timing overlay: a word moves (or one of its edges does) and the words
  // beside it give way, down to 40 ms, never further. Snapping moves a word onto its sound: its start to where the sound starts,
  // its middle to the sound's middle, or its end to where the sound ends (its length kept).
  const TMIN = 0.04;
  const nbw = (i, d) => { let k = i + d; while (k >= 0 && k < N() && !exists(k)) k += d; return k >= 0 && k < N() ? k : -1; };
  function wdStart(i, kind) { const p = nbw(i, -1), n = nbw(i, 1); return { i, kind, se: WT(i).slice(), p, n, P0: p >= 0 ? WT(p).slice() : null, N0: n >= 0 ? WT(n).slice() : null }; }
  function wdApply(D, dt) {
    const [s0, e0] = D.se, len = e0 - s0, lo = D.P0 ? D.P0[0] + TMIN : 0, hi = D.N0 ? D.N0[1] - TMIN : DUR() || e0 + 10;
    let s = s0, e = e0;
    if (D.kind === "move") { s = clamp(s0 + dt, lo, Math.max(lo, hi - len)); e = s + len; }
    else if (D.kind === "a") s = clamp(s0 + dt, lo, e0 - TMIN);
    else e = clamp(e0 + dt, s0 + TMIN, hi);
    const d = { [D.i]: [s, e] };
    if (D.p >= 0) d[D.p] = s < D.P0[1] ? [D.P0[0], s] : D.P0.slice();
    if (D.n >= 0) d[D.n] = e > D.N0[0] ? [e, D.N0[1]] : D.N0.slice();
    return d;
  }
  const wdWord = (i) => { const I = info(i); return I.text || I.orig; };
  function wdLabel(D, patch) { const [s, e] = patch[D.i], w = wdWord(D.i); return D.kind === "move" ? `moved · “${w}” · ${s >= D.se[0] ? "+" : "−"}${Math.abs(s - D.se[0]).toFixed(2)} s` : `stretched · “${w}” · ${(e - s).toFixed(2)} s`; }
  /* voiced stretches between t0 and t1, from the waveform once decoded (else the loudness): [[a, b], ...] in seconds */
  function voiced(t0, t1) {
    t0 = Math.max(0, t0); const step = 0.01, n = Math.max(8, Math.round((t1 - t0) / step)); if (!TXI.wave) return [];
    const v = TXI.wave(t0, t1, n), srt = Array.from(v).sort((a, b) => a - b), lo = srt[Math.floor(n * 0.12)], hi = srt[Math.floor(n * 0.97)];
    if (!(hi - lo > 0.04)) return [];
    const thr = lo + 0.3 * (hi - lo), runs = []; let a = -1;
    for (let k = 0; k <= n; k++) { const on = k < n && v[k] > thr; if (on && a < 0) a = k; else if (!on && a >= 0) { runs.push([a, k]); a = -1; } }
    const out = []; runs.forEach((r) => { const L = out[out.length - 1]; if (L && r[0] - L[1] < 4) L[1] = r[1]; else out.push(r.slice()); });
    return out.filter((r) => r[1] - r[0] >= 3).map(([x, y]) => [t0 + x * step, t0 + y * step]);
  }
  /* the sound a word belongs to: the stretch it overlaps most; a word sitting in a pause takes the sound after it, as the
     aligner tends to leave the first word after a pause early */
  function soundOf(i) {
    const [s, e] = WT(i), R = voiced(s - 0.8, e + 1.2); if (!R.length) return null;
    const ov = (r) => Math.max(0, Math.min(e, r[1]) - Math.max(s, r[0])), inW = R.reduce((a, r) => a + ov(r), 0);
    if (inW < (e - s) * 0.3) { const nx = R.find((r) => r[0] >= s - 0.02 && r[0] - e < 0.8); if (nx) return nx; }
    let best = null, bv = -1; R.forEach((r) => { const v = ov(r) || -Math.min(Math.abs(r[0] - e), Math.abs(r[1] - s)) - 1; if (v > bv) { bv = v; best = r; } });
    return best;
  }
  function snapWord(i, how) {
    if (!exists(i)) return false; const [s, e] = WT(i), len = e - s, r = soundOf(i);
    if (!r) { toast("no clear sound near this word"); return false; }
    // in running speech one stretch can hold several words: snap to its edge only when that edge is near the word
    const near = (t, x) => Math.abs(t - x) <= Math.max(0.35, len);
    let ns = s;
    if (how === "a") { if (!near(r[0], s) && r[1] - r[0] > len * 2.5) { toast("the sound starts too far from this word"); return false; } ns = r[0]; }
    else if (how === "b") { if (!near(r[1], e) && r[1] - r[0] > len * 2.5) { toast("the sound ends too far from this word"); return false; } ns = r[1] - len; }
    else { const a = r[1] - r[0] > len * 2.5 ? Math.max(r[0], s - len) : r[0], b = r[1] - r[0] > len * 2.5 ? Math.min(r[1], e + len) : r[1]; ns = (a + b) / 2 - len / 2; }
    if (Math.abs(ns - s) < 0.005) { toast(`“${wdWord(i)}” already sits on its sound`); return false; }
    const D = wdStart(i, "move"), patch = wdApply(D, ns - s);
    timeSet(patch, `snapped ${how === "a" ? "left" : how === "b" ? "right" : "to the middle"} · “${wdWord(i)}”`); return true;
  }
  const SNAPS = [["a", "snap left", "The word starts where its sound starts.", `<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v10M13 7H5.5M8 4.5 5.5 7 8 9.5"/></svg>`],
    ["m", "snap to the middle", "The word is centred on its sound.", `<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v10M1.5 7h4M3.5 5 5.5 7 3.5 9M14.5 7h-4M12.5 5 10.5 7l2 2"/></svg>`],
    ["b", "snap right", "The word ends where its sound ends.", `<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2v10M3 7h7.5M8 4.5 10.5 7 8 9.5"/></svg>`]];
  /* the snap buttons, for a lit word (the timeline's or the timing overlay's): small arrows with their description on hover */
  function snapRow(getI, after) {
    const row = h("span", { class: "xsnap", role: "group", "aria-label": "Snap the word to its sound" });
    SNAPS.forEach(([k, name, desc, svg]) => { const b = h("button", { type: "button", "data-snap": k, "aria-label": `${name}: ${desc}`, "data-tip": `${name}\n\n${desc}` }); b.innerHTML = svg;
      b.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); }); b.addEventListener("click", (e) => { e.stopPropagation(); const i = getI(); if (i >= 0 && snapWord(i, k) && after) after(i); }); row.append(b); });
    return row;
  }

  // ---------- held words: the browser's selection, drawn as LOG draws it (one band per line, whole words)
  const sortIds = (ids) => [...new Set(ids)].sort((a, b) => a - b);
  function selWords() {
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return [];
    const r = s.getRangeAt(0), box = $("#txc"); if (!box.contains(r.commonAncestorContainer)) return [];
    const out = []; for (const el of box.querySelectorAll("[data-i]")) if (r.intersectsNode(el)) out.push(+el.dataset.i);
    return out;
  }
  const heldNow = () => { const s = selWords(); return s.length ? s : !$("#txsel").hidden ? TX.held : []; };
  let selT = 0;
  /* a mouse or pen drag across the words opens the card when it lets go, not while it is still dragging */
  $("#txc").addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch" && e.button === 0) TX.ptr = true; });
  const ptrUp = () => { if (!TX.ptr) return; TX.ptr = false; clearTimeout(selT); selT = setTimeout(selCheck, 20); };
  document.addEventListener("pointerup", ptrUp, true); document.addEventListener("pointercancel", ptrUp, true);
  document.addEventListener("selectionchange", () => {
    if (!TX.open) return; selDraw(); clearTimeout(selT); if (TX.ptr) return;
    selT = setTimeout(selCheck, 140);
  });
  function selCheck() {
    {
      const pop = $("#txsel"); if (pop.contains(document.activeElement)) return;
      const ids = selWords();
      if (ids.length) { closeInsp(); const s = getSelection(); openSel(ids, s.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null); }
      else if (!pop.hidden && !pop.matches(":hover") && !TX.keyHold) closeSel();
    }
  }
  function restoreSel() {
    if ($("#txsel").hidden || !TX.held.length || $("#txsel").contains(document.activeElement)) return;
    const a = $(`#txc [data-i="${TX.held[0]}"]`), b = $(`#txc [data-i="${TX.held[TX.held.length - 1]}"]`); if (!a || !b) return;
    try { const r = document.createRange(); r.setStartBefore(a); r.setEndAfter(b); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {}
  }
  const SV = { pool: [], on: false, timer: 0, raf: 0 };
  function drawSel() {
    SV.raf = 0; const box = $("#txsv"), logi = $("#txlogi");
    $$("#txc .sl").forEach((e) => e.classList.remove("sl"));
    const ids = sortIds(heldNow().length ? heldNow() : TX.held.length && !$("#txsel").hidden ? TX.held : []);
    if (!ids.length) { if (SV.on) { SV.on = false; box.classList.remove("xon", "fresh"); clearInterval(SV.timer); } return; }
    const L = logi.getBoundingClientRect(), lines = []; let pv = -9;
    ids.forEach((id, k) => {
      const el = $(`#txc [data-i="${id}"]`); if (!el) return; el.classList.add("sl"); el.style.setProperty("--k", k % 13);
      const cont = id === pv + 1 || BLKOF[id] === BLKOF[pv]; pv = id;
      for (const r of el.getClientRects()) {
        if (r.width < 1 || r.height < 4) continue; const cy = (r.top + r.bottom) / 2, ln = lines[lines.length - 1];
        if (ln && cont && Math.abs(ln.cy - cy) < r.height * 0.5) { ln.l = Math.min(ln.l, r.left); ln.r = Math.max(ln.r, r.right); ln.t = Math.min(ln.t, r.top); ln.b = Math.max(ln.b, r.bottom); }
        else lines.push({ cy, l: r.left, r: r.right, t: r.top, b: r.bottom });
      }
    });
    while (SV.pool.length < lines.length) { const d = h("div", { class: "band" }); box.prepend(d); SV.pool.push(d); }
    SV.pool.forEach((d, i) => { const ln = lines[i]; if (!ln) { d.classList.remove("u"); return; } d.classList.add("u"); const x = Math.floor(ln.l - L.left - 3), y = Math.floor(ln.t - L.top - 2);
      d.style.left = x + "px"; d.style.top = y + "px"; d.style.width = Math.ceil(ln.r - L.left + 3) - x + "px"; d.style.height = Math.ceil(ln.b - L.top + 2) - y + "px"; });
    if (!SV.on) { SV.on = true; box.classList.add("xon", "fresh"); setTimeout(() => box.classList.remove("fresh"), 320); clearInterval(SV.timer); SV.timer = setInterval(spark, 240); }
  }
  function selDraw() { if (!SV.raf) SV.raf = requestAnimationFrame(drawSel); }
  function spark() {
    const hl = prefs.hl; if (reduced || !SV.on || hl !== "ember") return; if (Math.random() > 0.55 || $$("#txsv .spk").length > 14) return;
    const bs = SV.pool.filter((d) => d.classList.contains("u")); if (!bs.length) return; const d = bs[Math.floor(Math.random() * bs.length)];
    const s = h("i", { class: "spk", style: `left:${Math.round(d.offsetLeft + Math.random() * d.offsetWidth)}px;top:${Math.round(d.offsetTop + 1 + Math.random() * 4)}px` });
    s.addEventListener("animationend", () => s.remove()); $("#txsv").append(s);
  }
  /* cards arrive where they act. On a narrow screen the larger ones (held words, stretch, slide: data-dock="narrow") dock as a
     sheet at the bottom; a drag down on its grab, or a tap on it, closes it. A card that is already open changes size and place
     from where it was (UI.flip); scrolling carries it with its word, but never moves one under the pointer. */
  const dockQ = matchMedia("(max-width:640px)");
  const CLOSERS = {};
  const vvH = () => (window.visualViewport ? visualViewport.height : innerHeight);
  function place(pop, r, how) {
    const was = !pop.hidden, dock = pop.dataset.dock === "narrow" && dockQ.matches;
    pop.hidden = false; pop.classList.toggle("dock", dock);
    if (dock) {
      if (!pop.querySelector(":scope > .xgrab")) pop.prepend(h("button", { class: "xgrab", type: "button", "aria-label": "Close" }));
      const vv = window.visualViewport, kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
      pop.style.left = ""; pop.style.top = ""; pop.style.bottom = kb + "px";
      if (!was && r && how !== "scroll") { const H = pop.offsetHeight, log = $("#txlog"); if (r.bottom > vvH() - H - 12 && r.top > 0 && log.offsetParent) log.scrollTop += r.bottom - (vvH() - H - 28); }
      if (!was && how !== "flip" && window.UI) UI.arrive(pop, "below");
      return;
    }
    pop.style.bottom = "";
    if (!r) return;
    if (was && how === "scroll" && pop.matches(":hover")) return;
    pop.style.maxHeight = "";
    const W = pop.offsetWidth, H = pop.offsetHeight, vw = innerWidth, vh = vvH(), below = vh - r.bottom - 18, above = r.top - 18;
    let x = clamp(r.left, 10, vw - W - 10), y;
    if (H <= below) y = r.bottom + 8;
    else if (H <= above) y = r.top - H - 8;
    else if (below >= above) y = Math.min(r.bottom + 8, vh - 10 - Math.min(H, 220));
    else y = Math.max(10, r.top - 8 - H);
    y = Math.max(10, y);
    pop.classList.toggle("glide", was && how === "move" && !reduced);
    pop.style.left = x + "px"; pop.style.top = y + "px"; pop.style.maxHeight = Math.max(120, vh - y - 10) + "px";
    if (!was && how !== "flip" && window.UI) UI.arrive(pop, y < r.top ? "below" : "above");
  }
  /* fill a card and put it in place: a card already open grows or shrinks from where it was */
  function show(pop, kids, r) {
    const was = !pop.hidden, go = () => { pop.replaceChildren(...kids); place(pop, r, was ? "flip" : ""); };
    if (was && window.UI) UI.flip(pop, go); else go();
  }
  /* close a card: it is hidden at once (so the page's logic stays simple) while a copy of it fades out where it was */
  function shut(pop) {
    if (pop.hidden) return;
    if (window.UI && !reduced && pop.offsetWidth) {
      const r = pop.getBoundingClientRect(), g = pop.cloneNode(true), a = pop.querySelectorAll("input,textarea"), b = g.querySelectorAll("input,textarea");
      a.forEach((x, k) => { if (b[k]) b[k].value = x.value; });
      g.removeAttribute("id"); g.setAttribute("aria-hidden", "true"); g.classList.remove("glide"); g.classList.add("xgone");
      g.style.height = r.height + "px"; if (!pop.classList.contains("dock")) { g.style.left = r.left + "px"; g.style.top = r.top + "px"; g.style.width = r.width + "px"; }
      tx.append(g); UI.leave(g, () => g.remove());
    }
    pop.hidden = true; pop.classList.remove("glide"); pop.style.removeProperty("--drag");
  }
  tx.addEventListener("toggle", (e) => { const d = e.target, pop = d.closest && d.closest(".pop"); if (pop && d.open) requestAnimationFrame(() => { const r = d.getBoundingClientRect(), R0 = pop.getBoundingClientRect(); if (r.bottom > R0.bottom) pop.scrollTop += Math.min(r.bottom - R0.bottom + 8, r.top - R0.top - 8); }); }, true);
  { let G = null;  // a docked card's grab: drag it down to close, or tap it
    const up = () => { if (!G) return; const { pop, dy, t } = G; G = null; pop.classList.remove("dragging"); const v = dy / Math.max(1, performance.now() - t);
      if (dy < 4 || dy > pop.offsetHeight / 3 || (v > 0.6 && dy > 24)) { const f = CLOSERS[pop.id]; if (f) f(); } pop.style.removeProperty("--drag"); };
    tx.addEventListener("pointerdown", (e) => { const g = e.target.closest && e.target.closest(".pop.dock > .xgrab"); if (!g) return; e.preventDefault(); G = { pop: g.parentElement, y: e.clientY, t: performance.now(), dy: 0 }; g.setPointerCapture(e.pointerId); G.pop.classList.add("dragging"); });
    tx.addEventListener("pointermove", (e) => { if (!G) return; G.dy = Math.max(0, e.clientY - G.y); G.pop.style.setProperty("--drag", G.dy + "px"); });
    tx.addEventListener("pointerup", up); tx.addEventListener("pointercancel", up);
    tx.addEventListener("click", (e) => { const g = e.target.closest && e.target.closest(".pop.dock > .xgrab"); if (g && e.detail === 0) { const f = CLOSERS[g.parentElement.id]; if (f) f(); } });
    if (window.visualViewport) visualViewport.addEventListener("resize", () => $$(".pop.dock:not([hidden])").forEach((p) => place(p, null, "scroll")));
    dockQ.addEventListener("change", () => $$(".pop:not([hidden])").forEach((p) => { const f = CLOSERS[p.id]; if (f) f(); }));
  }
  const ICO = {
    strike: `<span class="ic-t st">abc</span>`, unstrike: `<span class="ic-t ust">abc</span>`, retype: `<span class="ic-t">a→b</span>`,
    heavier: `<span class="ic-t hv">A</span>`, quieter: `<span class="ic-t qt">a</span>`, mstrike: `<span class="ic-t mks">S</span>`, accent: `<span class="ic-t ac">a</span>`,
    tag: `<span class="ic-t tg"><span>TAG</span></span>`,
    cut: `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="4" cy="12" r="2.3" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="12" cy="12" r="2.3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.6 10.4 12 2M10.4 10.4 4 2" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>`,
    keep: `<span class="ic-t">↺</span>`, timing: `<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><path d="M1 8h2M15 8h2M5 4v8M13 4v8" stroke="currentColor" stroke-width="1.4"/><path d="M6.5 3h5v10h-5z" fill="currentColor" opacity=".35"/></svg>`, play: `<svg width="14" height="16" viewBox="0 0 14 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M3 2h2v1h2v1h2v1h2v1h1v2h-1v1h-2v1H9v1H7v1H5v1H3z" fill="currentColor"/></svg>`,
    copy: `<svg width="18" height="16" viewBox="0 0 18 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="2" width="9" height="1.5" fill="currentColor"/><rect x="2" y="2" width="1.5" height="9" fill="currentColor"/><rect x="2" y="9.5" width="3" height="1.5" fill="currentColor"/><rect x="9.5" y="2" width="1.5" height="3" fill="currentColor"/><rect x="6" y="6" width="10" height="1.5" fill="currentColor"/><rect x="6" y="6" width="1.5" height="9" fill="currentColor"/><rect x="6" y="13.5" width="10" height="1.5" fill="currentColor"/><rect x="14.5" y="6" width="1.5" height="9" fill="currentColor"/></svg>` };
  function scopeRow(redraw) {
    const row = h("div", { class: "sc", role: "group", "aria-label": "Where the theme goes" });
    [["here", "here"], ["all", "everywhere"], ["gloss", "+ glossary"]].forEach(([v, l]) => { const b = h("button", { type: "button", "aria-pressed": String(TX.scope === v), title: v === "here" ? "only these words, here" : v === "all" ? "every place these words are said in this recording" : "everywhere here, and in the Notion glossary on Claude's next run" }, l);
      b.addEventListener("pointerdown", (e) => e.preventDefault()); b.onclick = () => { TX.scope = v; redraw(); }; row.append(b); });
    return row;
  }
  function themeChips(ids, redraw) {
    const ws = words(ids), have = new Map(); ws.forEach((i) => { const n = thName(i); if (n) have.set(n, (have.get(n) || 0) + 1); });
    const box = h("div", { class: "tgs" });
    thList().forEach((n) => { const k = have.get(n) || 0, c = colOf(n), b = h("button", { class: "xchip", type: "button", style: `--c:${c}`, "aria-pressed": k === ws.length && k ? "true" : k ? "mixed" : "false" }, h("i", { class: "xsw", style: `--c:${c}` }), n);
      b.addEventListener("pointerdown", (e) => e.preventDefault()); b.onclick = () => { theme(ids, k === ws.length ? "" : n); redraw(); }; box.append(b); });
    if (have.size) { const ut = h("button", { class: "xchip untag", type: "button", "aria-label": "no theme: takes the theme off these words" }, h("i", { class: "xsw" }), h("span", { class: "x" }, "×"));
      ut.addEventListener("pointerenter", () => box.classList.add("rmall")); ut.addEventListener("pointerleave", () => box.classList.remove("rmall"));
      ut.addEventListener("pointerdown", (e) => e.preventDefault()); ut.onclick = () => { theme(ids, ""); redraw(); }; box.append(ut); }
    return box;
  }
  function themeField(ids, redraw) {  // "theme these…": pick a theme, or name a new one
    const inp = h("input", { placeholder: "theme these…", "aria-label": "Theme name", autocomplete: "off", autocapitalize: "off", spellcheck: "false", maxlength: "40" }), sug = h("div", { class: "xsug", role: "listbox" });
    let si = 0; const opts = () => { const v = inp.value.trim(), lo = keyN(v), ls = thList().filter((n) => !lo || keyN(n).includes(lo)).slice(0, 5).map((n) => ({ n }));
      if (v && !thList().some((n) => keyN(n) === lo)) ls.push({ n: v.replace(/\s+/g, " "), nw: true }); return ls; };
    const draw = () => { const os = opts(); si = clamp(si, 0, Math.max(0, os.length - 1)); sug.replaceChildren(...(inp.value.trim() ? os : []).map((o, i) => { const b = h("button", { type: "button", class: i === si ? "xon" : "" }, h("i", { class: "xsw", style: `--c:${o.nw ? INK.ink3 : colOf(o.n)}` }), o.n, h("small", {}, o.nw ? "new" : "")); b.addEventListener("pointerdown", (e) => e.preventDefault()); b.onclick = () => pick(o); return b; })); };
    const pick = (o) => { if (!o) return; theme(ids, o.n); inp.value = ""; redraw(true); };
    inp.addEventListener("input", () => { si = 0; draw(); });
    inp.addEventListener("keydown", (e) => { const os = opts(); if (e.key === "ArrowDown") { si++; draw(); e.preventDefault(); } else if (e.key === "ArrowUp") { si--; draw(); e.preventDefault(); } else if (e.key === "Enter") { e.preventDefault(); pick(os[si] || os[0]); } else if (e.key === "Escape") { closeSel(true); } });
    return [h("div", { class: "field", style: "margin-top:6px" }, inp), sug, inp];
  }
  function openSel(ids, rect) {
    ids = sortIds(ids).filter(exists); if (!ids.length) return; TX.held = ids; const pop = $("#txsel");
    const I0 = info(ids[0]), I1 = info(ids[ids.length - 1]);
    const head = h("div", { class: "t" }, plural(ids.length, "word"), h("small", {}, `${tc(I0.s)} → ${tc(I1.e)}`));
    const redraw = (focus) => { const y = parseFloat(pop.style.top), r = isNaN(y) ? null : { left: parseFloat(pop.style.left) || 0, top: y - 8, bottom: y - 8 }; requestAnimationFrame(() => { openSel(TX.held, r); if (focus) { const i = pop.querySelector(".field input"); if (i) i.focus(); } }); };
    const [fld, sug] = themeField(ids, redraw);
    const acts = h("div", { class: "acts icons" }), cap = h("div", { class: "acap", "aria-hidden": "true" });
    const say = (n, d) => { cap.replaceChildren(...(n ? [h("b", {}, n), " ", d] : [])); cap.classList.toggle("xon", !!n); };
    const ab = (k, lab, desc, ico, fn) => { const b = h("button", { class: "ib", type: "button", "data-k": k, "aria-label": `${lab}: ${desc}` }); b.innerHTML = ico; b.append(h("span", { class: "ibl", "aria-hidden": "true" }, lab)); b.addEventListener("pointerdown", (e) => e.preventDefault()); b.addEventListener("click", fn);
      for (const ev of ["pointerenter", "focus"]) b.addEventListener(ev, () => say(lab, desc)); for (const ev of ["pointerleave", "blur"]) b.addEventListener(ev, () => say()); acts.append(b); return b; };
    /* a state the held words all have already shows as on (chosen, on a tint); a tap takes it off */
    const ws = words(ids), every = (f) => ws.length > 0 && ws.every(f), on = (b, v) => { if (v) b.setAttribute("aria-pressed", "true"); return b; };
    const anyOn = ids.some((i) => fixes[i] !== "");
    if (anyOn) ab("strike", "strike", "takes the words out of the captions; they stay here, struck", ICO.strike, () => { strike(ids); closeSel(true); });
    else on(ab("unstrike", "back", "struck: a tap puts the words back in the captions", ICO.unstrike, () => { strike(ids); closeSel(true); }), true);
    ab("retype", "retype", "types the stretch again; the new words take the old ones' places", ICO.retype, () => retypeField(ids, pop));
    const E = P.edits || {}, mk = (m) => every((i) => info(i).mark === m), offd = " (on: a tap takes it off)";
    const hv = every((i) => E[i] === "emph"), qt = every((i) => E[i] === "quiet"), ms = mk("strike"), ac = mk("accent"), tg = mk("tag");
    on(ab("heavier", "heavier", "the voice lands harder on these words" + (hv ? offd : ""), ICO.heavier, () => { emphasis(ids, "emph"); redraw(); }), hv);
    on(ab("quieter", "quieter", "these words recede" + (qt ? offd : ""), ICO.quieter, () => { emphasis(ids, "quiet"); redraw(); }), qt);
    on(ab("mstrike", "strike mark", "a crisp rule through the words in the video; they are still said" + (ms ? offd : ""), ICO.mstrike, () => { markAs(ids, "strike"); redraw(); }), ms);
    on(ab("accent", "accent", "the gold broadside italic in the video" + (ac ? offd : ""), ICO.accent, () => { markAs(ids, "accent"); redraw(); }), ac);
    on(ab("tag", "tag", "a pixel stamp on a chip in the video" + (tg ? offd : ""), ICO.tag, () => { markAs(ids, "tag"); redraw(); }), tg);
    const anyCut = ids.some(isCut);
    if (anyCut) on(ab("keep", "keep", "cut: a tap puts their sound back in the video", ICO.keep, () => { cutDrop(WT(ids[0])[0], WT(ids[ids.length - 1])[1]); closeSel(true); }), true);
    else ab("cut", "cut", "cuts their sound out of the video, and the pause after them", ICO.cut, () => { cutWords(ids); closeSel(true); });
    ab("timing", "timing", "their sound, to move or stretch them", ICO.timing, () => { const i = ids[0]; closeSel(true); if (TXI.timing) TXI.timing.open(i, true); });
    ab("play", "play", "plays from the first of these words", ICO.play, () => { playFrom(ids[0]); });
    ab("copy", "copy", "copies the words as plain text", ICO.copy, () => { const t = ids.filter((i) => fixes[i] !== "").map((i) => info(i).text).join(" "); navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast("copied"), () => toast("copy refused")); });
    const inSp = ids.some((i) => SPI[i] >= 0), lk = h("div", { class: "lks" });
    const spk = ws.length ? SPI[ws[0]] : null, sp1 = spk != null && spk >= 0 && ws.every((i) => SPI[i] === spk) ? SPANS()[spk] : null;  // all in one stretch: its look is on
    LOOKS().forEach((L) => lk.append(lookChip(L, !!(sp1 && sp1.name === L.name), (L2) => { spanSet(ids, L2); closeSel(true); })));
    if (inSp) { const d = h("button", { type: "button", class: "lkc def", "data-look": "" }, h("span", { class: "pv" }, "×"), h("span", { class: "nm" }, "default look")); d.addEventListener("pointerdown", (e) => e.preventDefault()); d.onclick = () => { spanSet(ids, null); closeSel(true); }; lk.append(d); }
    const thd = h("details", { class: "thd" }, h("summary", {}, "theme"), fld, sug, themeChips(ids, redraw), scopeRow(redraw));
    if (prefs.selTheme) thd.open = true; thd.addEventListener("toggle", () => { prefs.selTheme = thd.open; savePrefs(); });
    const r = rect || ($(`#txc [data-i="${ids[ids.length - 1]}"]`) || $("#txc")).getBoundingClientRect();
    show(pop, [head, h("div", { class: "lab" }, "play this stretch in"), lk, acts, cap, thd], r); heldUI(); selDraw(); jumpTo(ids[0]);
  }
  function retypeField(ids, pop) {
    const cur = words(ids).map((i) => (fixes[i] === "" ? "" : info(i).text)).filter(Boolean).join(" ");
    const inp = h("input", { value: cur, "aria-label": "Retype these words", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
    const f = h("div", { class: "field" }, h("span", { class: "lab" }, "retype"), inp);
    const head = pop.querySelector(".t"); show(pop, [head, f, h("div", { class: "m" }, "enter keeps it · esc leaves it as it was")], null); inp.focus(); inp.select();
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); retype(ids, inp.value); closeSel(true); } if (e.key === "Escape") { e.preventDefault(); closeSel(true); } });
  }
  function closeSel(clear) { shut($("#txsel")); TX.held = []; selDraw(); heldUI(); if (clear) getSelection().removeAllRanges(); }
  CLOSERS.txsel = () => closeSel(true);

  // ---------- stretches: held words played in another look, then back to the default look. The engine draws them (P.spans),
  // so the picture here and the rendered video agree. Each stretch has a transition in and a transition out.
  const SPANS = () => VC.normSpans(P.spans, N());
  let SPI = new Int16Array(0);  // word index → stretch index, or -1
  function spanIndex() { SPI = new Int16Array(N()).fill(-1); SPANS().forEach((sp, k) => { for (let q = sp.a; q <= sp.b; q++) SPI[q] = k; }); }
  const LOOKS = () => [...Object.keys(VC.PRESETS).map((n) => ({ key: n, name: n, rec: { preset: n } })), ...(looks || []).map((L) => ({ key: L.id, name: L.name, rec: L.params }))];
  function lookPal(rec) { const pp = VC.params(rec), pal = VC.PALETTES[pp.palette] || VC.PALETTES.Blush; return { pal, font: pp.font, acc: VC.themeColors(pal, 1)[0] }; }
  const lookKeyOf = (rec) => JSON.stringify(Object.keys(rec || {}).sort().map((k) => [k, rec[k]]));
  function spanWords(sp) { let n = 0; for (let q = sp.a; q <= sp.b; q++) if (exists(q) && fixes[q] !== "") n++; return n; }
  const spanText = (sp, n = 7) => { const o = []; for (let q = sp.a; q <= sp.b && o.length < n; q++) if (exists(q) && fixes[q] !== "") o.push(info(q).text); return o.join(" ") + (spanWords(sp) > n ? " …" : ""); };
  /* words a..b leave whatever stretch they were in (a stretch they cut through is trimmed or split in two) */
  function cutOut(list, a, b) {
    const out = [];
    list.forEach((sp) => {
      if (sp.b < a || sp.a > b) { out.push(sp); return; }
      if (sp.a < a) out.push(Object.assign({}, sp, { b: a - 1 }));
      if (sp.b > b) out.push(Object.assign({}, sp, { a: b + 1, id: sp.id + "·" + (b + 1) }));
    });
    return out;
  }
  function setSpans(list, label) { look({ spans: list.sort((x, y) => x.a - y.a) }, label); renderAll(); }
  function spanSet(ids, L) {  // L: a look from LOOKS(), or null for the default look
    ids = words(ids); if (!ids.length) return; const a = ids[0], b = ids[ids.length - 1]; let list = cutOut(SPANS(), a, b);
    if (L) list.push({ id: "S" + Date.now().toString(36), a, b, name: L.name, look: L.rec, tin: prefs.tin || "pixel", tout: prefs.tout || "pixel", ms: prefs.tms || 700 });
    setSpans(list, L ? `${L.name} · ${plural(ids.length, "word")}` : `default look · ${plural(ids.length, "word")}`);
  }
  function spanEdit(k, patch, label, key) {
    const list = SPANS().map((sp, j) => (j === k ? Object.assign({}, sp, patch) : sp));
    look({ spans: list }, label, key); renderAll();
  }
  function lookChip(L, on, onPick) {
    const { pal, font, acc } = lookPal(L.rec);
    const b = h("button", { type: "button", class: "lkc", "data-look": L.key, "aria-pressed": String(!!on), title: L.name },
      h("span", { class: "pv", style: `background:${pal.bg};color:${pal.ink};font-family:'${font}'` }, "Aa", h("i", { style: `background:${acc}` })), h("span", { class: "nm" }, L.name));
    b.addEventListener("pointerdown", (e) => e.preventDefault()); b.onclick = () => onPick(L); return b;
  }
  /* the stretch's chip in the transcript: its look, in that look's own colours */
  function spanChip(sp, k) {
    const { pal, font } = lookPal(sp.look);
    return `<span class="spc" role="button" tabindex="0" contenteditable="false" data-s="${k}" style="--sb:${pal.bg};--sf:${pal.ink};font-family:'${font}'" title="${esc(sp.name)} · tap for its transitions">${esc(sp.name)}<small>${esc((VC.TRANSITIONS[sp.tin] || "").toLowerCase())}</small></span>`;
  }
  function openSpan(k, rect) {
    const sp = SPANS()[k]; if (!sp) return; closeSel(true); closeInsp(); const pop = $("#txspan"); TX.span = k;
    const cur = lookKeyOf(sp.look), T = Object.entries(VC.TRANSITIONS);
    const head = h("div", { class: "t" }, sp.name, h("small", {}, `${tc(info(sp.a).s)} → ${tc(info(sp.b).e)} · ${plural(spanWords(sp), "word")}`));
    const lk = h("div", { class: "lks" }); LOOKS().forEach((L) => lk.append(lookChip(L, lookKeyOf(L.rec) === cur, (L2) => { spanEdit(k, { look: L2.rec, name: L2.name }, `stretch · ${L2.name}`); openSpan(k, null); })));
    const tr = (label, key) => { const o = h("div", { class: "opts" });
      T.forEach(([v, l]) => { const b = h("button", { type: "button", "data-t": key + ":" + v, "aria-pressed": String((sp[key] || "pixel") === v) }, l.toLowerCase());
        b.addEventListener("pointerdown", (e) => e.preventDefault());
        b.onclick = () => { prefs[key] = v; savePrefs(); spanEdit(k, { [key]: v }, `${label} · ${l.toLowerCase()}`); openSpan(k); preview(k, key); }; o.append(b); });
      return h("div", { class: "xrow" }, h("span", { class: "k" }, label), o); };
    const ms = sp.ms == null ? 700 : +sp.ms, len = h("div", { "data-k": "ms" });
    meter(len, { label: "length", min: 200, max: 2000, step: 100, value: ms, format: (x) => (x / 1000).toFixed(1) + " s", tip: "How long the way in and the way out take.",
      onInput: (x) => { prefs.tms = x; savePrefs(); spanEdit(k, { ms: x }, `transition · ${(x / 1000).toFixed(1)} s`, "span-ms:" + sp.id); } });
    const acts = h("div", { class: "acts" });
    const pin = h("button", { class: "tile", type: "button", "data-a": "in" }, "play the way in"); pin.onclick = () => preview(k, "tin");
    const pout = h("button", { class: "tile", type: "button", "data-a": "out" }, "the way out"); pout.onclick = () => preview(k, "tout");
    const rm = h("button", { class: "tile", type: "button", "data-a": "remove" }, "back to the default look"); rm.onclick = () => { closeSpan(); setSpans(cutOut(SPANS(), sp.a, sp.b), `${sp.name} · removed`); };
    acts.append(pin, pout, rm);
    const el = $(`#txc .spc[data-s="${k}"]`), r = rect || (!pop.hidden ? null : el && el.offsetParent ? el.getBoundingClientRect() : $("#txc").getBoundingClientRect());
    show(pop, [h("button", { class: "xclose", type: "button", "aria-label": "Close" }, "×"), head, h("div", { class: "lab" }, "look"), lk, tr("in", "tin"), tr("out", "tout"), len, acts], r);
    pop.querySelector(".xclose").onclick = closeSpan;
    $$("#txspans .spcard").forEach((c) => c.classList.toggle("on", +c.dataset.s === k));
  }
  function closeSpan() { shut($("#txspan")); TX.span = -1; $$("#txspans .spcard.on").forEach((c) => c.classList.remove("on")); changed(); }
  CLOSERS.txspan = closeSpan;
  /* hear and see a transition: from a little before the edge, through it */
  function preview(k, which) {
    const sp = SPANS()[k]; if (!sp) return; const T = which === "tout" ? info(sp.b).e + 0.1 : info(sp.a).s, d = (sp.ms == null ? 700 : +sp.ms) / 1000;
    seek(Math.max(0, T - d - 1.2)); au.play().catch(() => {});
  }
  function renderSpans() {
    const box = $("#txspans"); if (!box || !TX.open) return; const list = SPANS(); $("#txspansd").hidden = !list.length;
    if (!list.length) { box.replaceChildren(); return; }
    box.replaceChildren(...list.map((sp, k) => {
      const { pal, font } = lookPal(sp.look), c = h("button", { type: "button", class: "spcard", "data-s": k },
        h("span", { class: "pv", style: `background:${pal.bg};color:${pal.ink};font-family:'${font}'` }, sp.name),
        h("span", { class: "tm" }, `${tc(info(sp.a).s)} · ${(VC.TRANSITIONS[sp.tin] || "").toLowerCase()} in, ${(VC.TRANSITIONS[sp.tout] || "").toLowerCase()} out`),
        h("span", { class: "q" }, spanText(sp)));
      c.onclick = () => { toView(sp.a); requestAnimationFrame(() => openSpan(k)); };
      return c;
    }));
  }
  $("#txc").addEventListener("click", (e) => { const c = e.target.closest(".spc"); if (c) { e.stopPropagation(); openSpan(+c.dataset.s, c.getBoundingClientRect()); } }, true);
  $("#txc").addEventListener("keydown", (e) => { const c = e.target.closest && e.target.closest(".spc"); if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openSpan(+c.dataset.s); } });

  // ---------- one word's own card (a tap): its time, what it was, its theme, and the quick edits
  function openInsp(i, editing) {
    if (editing) { editOpen(i); return; }
    if (TX.editing) commitEdit(); caretClear(); rowHide(); closeHist();
    if (!exists(i)) return; const I = info(i), pop = $("#txinsp");
    TX.pin = i; $$("#txc .ins").forEach((x) => x.classList.remove("ins")); const el = $(`#txc [data-i="${i}"]`); if (el) el.classList.add("ins");
    const kids = [h("div", { class: "t" }, tc(I.s), h("small", {}, `→ ${tc(I.e)}`))];
    if (I.moved) { const back = h("button", { class: "lnk", type: "button" }, "back"); back.onclick = () => { timeSet({ [i]: null }, `timing back · ${I.text || I.orig}`); requestAnimationFrame(() => openInsp(i)); };
      kids.push(h("div", { class: "m" }, "moved · Claude had it at ", h("b", {}, tc(I.b.s)), " · ", back)); }
    if (I.cut) { const c = VC.cutAt(P.cuts, (I.s + I.e) / 2), keep = h("button", { class: "lnk", type: "button" }, "keep it"); keep.onclick = () => { cutDrop(c[0], c[1]); requestAnimationFrame(() => openInsp(i)); };
      kids.push(h("div", { class: "m" }, `cut out of the video · ${(c[1] - c[0]).toFixed(1)} s · `, keep)); }
    if (I.rm) kids.push(h("div", { class: "m" }, "struck · out of the captions"));
    else if (I.fx) kids.push(h("div", { class: "m" }, "was ", h("b", {}, `“${I.orig}”`)));
    if (I.fl) kids.push(h("div", { class: "m" }, "a filler · hidden in the captions unless fillers are shown"));
    if (I.un) kids.push(h("div", { class: "m" }, `heard with doubt · ${Math.round((I.b.p || 0) * 100)}%`));
    if (I.ed) kids.push(h("div", { class: "m" }, I.ed === "emph" ? "heavier" : I.ed === "quiet" ? "quieter" : "normal weight"));
    if (I.mark) kids.push(h("div", { class: "m" }, `marked · ${I.mark}`));
    const ts = termSt(i);
    if (ts) { const g = h("div", { class: "m" }, "glossary · ", h("b", {}, ts.t.t), ts.st === "s" ? " · suggested" : ts.st === "r" ? " · rejected" : " · in the glossary");
      kids.push(g);
      if (ts.st === "s") { const ok = h("button", { class: "tile", type: "button" }, "accept"), no = h("button", { class: "tile", type: "button" }, "reject");
        ok.onclick = () => { act(`accepted · ${ts.t.t}`, () => { glOp({ op: "accept", term: ts.t.t }); }); requestAnimationFrame(() => openInsp(i)); };
        no.onclick = () => { act(`rejected · ${ts.t.t}`, () => { glOp({ op: "reject", term: ts.t.t }); }); requestAnimationFrame(() => openInsp(i)); };
        kids.push(h("div", { class: "acts", style: "margin-top:4px;padding-top:2px" }, ok, no)); }
    }
    const th = thName(i);
    if (th) { const b = h("button", { class: "xchip", type: "button", style: `--c:${colOf(th)}`, "aria-label": `take ${th} off` }, h("i", { class: "xsw", style: `--c:${colOf(th)}` }), th, h("span", { class: "x" }, "×"));
      b.onclick = () => { theme([i], ""); openInsp(i); }; kids.push(h("div", { class: "tgs" }, b)); }
    else kids.push(h("div", { class: "m" }, "no theme"));
    const acts = h("div", { class: "acts" });
    const cb = h("button", { class: "tile", type: "button", "data-a": "correct" }, "correct"); cb.onclick = () => editOpen(i);
    const sb = h("button", { class: "tile", type: "button", "data-a": "strike", "data-tip": "strike\n\nOut of the captions; the sound stays in the video." }, I.rm ? "back" : "strike"); sb.onclick = () => { TX.editing = null; strike([i]); closeInsp(); };
    const tb = h("button", { class: "tile", type: "button" }, "theme"); tb.onclick = () => { closeInsp(); openSel([i], el && el.getBoundingClientRect()); setTimeout(() => { const x = $("#txsel .field input"); if (x) x.focus(); }, 30); };
    const mb = h("button", { class: "tile", type: "button", "data-a": "timing", "data-tip": "timing\n\nThe word over its sound: move it, or stretch its edges. On a computer, hold the word and drag." }, "timing"); mb.onclick = () => { closeInsp(); if (TXI.timing) TXI.timing.open(i, true); };
    const pb = h("button", { class: "tile", type: "button" }, "play"); pb.onclick = () => playFrom(i);
    acts.append(cb, sb, tb, mb, pb); kids.push(acts);
    show(pop, kids, el ? el.getBoundingClientRect() : null); heldUI(); jumpTo(i);
  }
  /* correcting: the word becomes a field in place, the same size as the text. Typing with the cursor after a word starts it (the
     letter goes where the cursor is); the pencil opens it with the word selected. enter keeps it and puts the cursor back after
     the word, tab keeps it and goes on to the next word (shift-tab, the one before), esc leaves it as it was; a click elsewhere
     keeps what was typed. "all N" sends the correction to every word written the same way */
  function editField(i, end) {
    const I = info(i), v0 = I.rm ? "" : I.text, inp = h("input", { value: v0, "data-edit": "", "aria-label": "Corrected word", maxlength: "80", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "done" });
    const same = I.rm ? [] : sameAs(i), E = (TX.editing = { i, inp, v0, same, all: false, typed: false, played: false, t0: performance.now() });
    inp.addEventListener("input", () => { E.typed = true; });
    inp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === " " && !e.shiftKey && !E.typed) {  // nothing typed yet: the space bar plays from the word, and pauses; shift and space type one
        e.preventDefault(); if (!au.paused) au.pause(); else if (!E.played) { playFrom(i); E.played = true; } else au.play().catch(() => {}); return;
      }
      if (e.key === "Enter") { e.preventDefault(); commitEdit(); end("enter"); }
      else if (e.key === "Tab") { e.preventDefault(); commitEdit(); end(e.shiftKey ? "prev" : "next"); }
      else if (e.key === "Escape") { e.preventDefault(); TX.editing = null; end("esc"); }
    });
    const gone = () => { if (TX.editing && TX.editing.inp === inp) { commitEdit(); end("blur"); } };
    inp.addEventListener("blur", () => {  // a press on the row's icons decides for itself what happens to the field
      if (ROW.press && performance.now() - ROW.press < 700) { setTimeout(() => { if (document.activeElement !== inp) gone(); }, 800); return; } gone(); });
    inp.addEventListener("mousedown", (e) => {  // the second click of a double-click on the word: its timing, as before
      if (e.detail < 2 || E.typed || performance.now() - E.t0 > 700 || !TXI.timing) return;
      e.preventDefault(); TX.editing = null; end("quiet"); TXI.noClick = performance.now(); TXI.timing.open(i, true);
    });
    if (!same.length) return h("div", { class: "field" }, inp);
    const ab = h("button", { class: "xall", type: "button", "aria-pressed": "false", "data-tip": `every “${v0}”\n\nThe correction goes to all ${same.length + 1} places with exactly these characters, as one step.` }, h("i", { "aria-hidden": "true" }), `all ${same.length + 1}`);
    ab.addEventListener("pointerdown", (e) => e.preventDefault());
    ab.onclick = () => { const E = TX.editing; if (!E) return; E.all = !E.all; ab.setAttribute("aria-pressed", String(E.all)); inp.focus({ preventScroll: true }); };
    return h("div", { class: "field xfa" }, inp, ab);
  }
  const MEAS = document.createElement("canvas").getContext("2d");
  function editOpen(i, seed, where) {
    if (!exists(i)) return; if (TX.editing) commitEdit(); closeInsp(); closeHist(); if (!$("#txsel").hidden) closeSel(true);
    toView(i); const el = $(`#txc [data-i="${i}"]`); if (!el) return;
    caretClear(); rowHide();
    const box = $("#txed"), f = editField(i, (how) => edEnd(i, how)), inp = f.querySelector("input"), cs = getComputedStyle(el);
    box.replaceChildren(f); box.hidden = false; inp.style.font = cs.font; inp.style.letterSpacing = cs.letterSpacing;
    MEAS.font = cs.font; const fit = () => { inp.style.width = Math.ceil(Math.max(el.getBoundingClientRect().width, MEAS.measureText(inp.value || " ").width) + 18) + "px"; };
    const L = $("#txlogi").getBoundingClientRect(), r = el.getClientRects()[0];
    box.style.left = clamp(r.left - L.left - 5, 0, Math.max(0, L.width - 160)) + "px"; box.style.top = r.top - L.top - 4 + "px"; box.style.minHeight = r.height + 8 + "px";
    if (seed != null) {  // a letter typed at the cursor: it goes in where the cursor was, before the word's closing marks when after it
      const v = inp.value, m = /^(.*?)([.,;:!?…—–"'”’)\]]*)$/su.exec(v), head = m ? m[1] : v, tail = m ? m[2] : "";
      inp.value = where === "start" ? seed + v : head + seed + tail; const at = where === "start" ? seed.length : head.length + seed.length;
      fit(); inp.focus({ preventScroll: true }); inp.setSelectionRange(at, at);
    } else if (where === "end" || typeof where === "number") { fit(); inp.focus({ preventScroll: true }); const at = where === "end" ? inp.value.length : clamp(where, 0, inp.value.length); inp.setSelectionRange(at, at); }
    else { fit(); inp.focus({ preventScroll: true }); inp.select(); }
    inp.addEventListener("input", fit); el.classList.add("xeding"); jumpTo(i); rowDraw();
  }
  function edEnd(i, how) {
    const box = $("#txed"); box.hidden = true; box.replaceChildren(); $$("#txc .xeding").forEach((x) => x.classList.remove("xeding")); rowDraw();
    if (how === "next" || how === "prev") { const j = step(i, how === "prev" ? -1 : 1); requestAnimationFrame(() => (j >= 0 ? editOpen(j) : wordCaret(i))); return; }
    if (how === "enter" || how === "esc") requestAnimationFrame(() => { wordCaret(i); });
  }

  // ---------- a corrected word's history (its orange dot, or the row's history icon): what it is now, what it was before, and what
  // Claude heard. A tap on an earlier version brings it back, as one step
  const ago = (ms) => { const d = (Date.now() - ms) / 1000; if (d < 50) return "just now"; if (d < 3600) return Math.round(d / 60) + " min ago"; if (d < 86400) return Math.round(d / 3600) + " h ago"; return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
  function histOf(i) {
    const heard = base.words[i].w.trim(), now = i in fixes ? fixes[i] : heard, L = ((typeof fixLog === "object" && fixLog && fixLog[i]) || []).slice().reverse(), out = [], seen = new Set();
    out.push({ t: now, at: L.length && L[0][0] === now ? L[0][1] : 0, kind: "now" }); seen.add(now);
    L.forEach(([t, at]) => { if (seen.has(t) || t === heard) return; seen.add(t); out.push({ t, at, kind: "was" }); });
    if (!seen.has(heard)) out.push({ t: heard, at: 0, kind: "heard" });
    return out;
  }
  function openHist(i) {
    if (!exists(i)) return; if (TX.editing) commitEdit(); closeInsp(); rowHide(); const pop = $("#txhist"), V = histOf(i);
    const anchor = $(`#txc [data-cr="${i}"]`) || $(`#txc [data-i="${i}"]`);
    const word = (t) => (t === "" ? h("i", { class: "gone" }, "struck") : h("b", {}, t));
    const rows = V.map((v, k) => {
      const when = v.kind === "heard" ? "heard" : v.kind === "now" ? (v.at ? "now · " + ago(v.at) : "now") : ago(v.at);
      if (v.kind === "now") return h("li", { class: "now" }, h("i", { class: "dot", "aria-hidden": "true" }), word(v.t), h("small", {}, when));
      const b = h("button", { type: "button", "data-v": String(k), "aria-label": `back to ${v.t || "struck"}` }, h("i", { class: "dot", "aria-hidden": "true" }), word(v.t), h("small", {}, when), h("span", { class: "go" }, "back to this"));
      b.onclick = () => { const back = v.t === "" ? (strike([i]), true) : correct(i, v.t); if (!back) return; requestAnimationFrame(() => { if (i in fixes && fixes[i] !== "") openHist(i); else closeHist(); }); };
      return h("li", {}, b);
    });
    const x = h("button", { class: "xclose", type: "button", "aria-label": "Close" }, "×"); x.onclick = () => closeHist();
    show(pop, [h("div", { class: "t" }, h("span", { class: "lab" }, "history"), h("small", {}, plural(V.length, "version"))), x, h("ol", { class: "xhist" }, ...rows)], anchor ? anchor.getBoundingClientRect() : null);
    pinSet(i);
  }
  function closeHist() { const pop = $("#txhist"); if (pop.hidden) return; shut(pop); if (!TX.caret && $("#txinsp").hidden) pinSet(-1); }
  CLOSERS.txhist = closeHist;
  function commitEdit() { const E = TX.editing; TX.editing = null; if (E && E.inp.value.trim() !== E.v0.trim()) correct(E.i, E.inp.value, E.all ? E.same : null); }
  function closeInsp() { if ($("#txinsp").hidden) return; shut($("#txinsp")); if (!TX.caret) pinSet(-1); heldUI(); }
  CLOSERS.txinsp = closeInsp;
  const step = (i, d) => { let q = i + d; while (q >= 0 && q < N() && (!exists(q) || !$(`#txc [data-i="${q}"]`))) q += d; return q >= 0 && q < N() ? q : -1; };
  function toView(i) { const el = $(`#txc [data-i="${i}"]`), log = $("#txlog"); if (!el) return; const r = el.getBoundingClientRect(), L = log.getBoundingClientRect(); if (r.top < L.top + 40 || r.bottom > L.bottom - 40) log.scrollTop += r.top - (L.top + L.height * 0.4); }
  document.addEventListener("pointerdown", (e) => {
    if (!TX.open) return;
    if (TX.caret && !(e.target.closest && e.target.closest("#txc, #txjr, #txpb, #txundo, #txredo"))) caretClear();
    { const p = $("#txhist"); if (!p.hidden && !p.contains(e.target) && !(e.target.closest && e.target.closest(".crd,#txjr"))) closeHist(); }
    for (const id of ["#txsel", "#txinsp"]) { const p = $(id); if (!p.hidden && !p.contains(e.target)) { if (id === "#txinsp" && e.target.closest && e.target.closest("#txc .xw")) continue; if (id === "#txsel" && e.target.closest && e.target.closest("#txc")) continue; id === "#txinsp" ? closeInsp() : closeSel(); } }
    { const p = $("#txspan"); if (!p.hidden && !p.contains(e.target) && !(e.target.closest && e.target.closest(".spc,.spcard,.lkblk,.tlfloat"))) closeSpan(); }
    { const p = $("#txdeck"); if (!p.hidden && !p.contains(e.target) && !(e.target.closest && e.target.closest(".sblk,.tlbar,#txtime,.ds-tip,#txundo,#txredo,#txvbox,#txtl,#txpb")) && CLOSERS.txdeck) CLOSERS.txdeck(); }
  }, true);
  $("#txlog").addEventListener("scroll", () => { if (!$("#txinsp").hidden) { const el = $(`#txc [data-i="${TX.pin}"]`); if (el) place($("#txinsp"), el.getBoundingClientRect(), "scroll"); } if (!$("#txsel").hidden && TX.held.length) { const el = $(`#txc [data-i="${TX.held[TX.held.length - 1]}"]`); if (el) place($("#txsel"), el.getBoundingClientRect(), "scroll"); } selDraw(); mmDraw(); }, { passive: true });
  for (const ev of ["wheel", "touchmove"]) $("#txlog").addEventListener(ev, () => { TX.userScroll = performance.now(); followUI(); }, { passive: true });
  { let nbT = 0; $("#txlog").addEventListener("scroll", () => { cancelAnimationFrame(nbT); nbT = requestAnimationFrame(nowBtn); }, { passive: true }); }

  // the theme cards that the held words carry light up: solid when all of them do, dashed when some do
  function heldUI() {
    const ids = !$("#txsel").hidden && TX.held.length ? TX.held : TX.pin >= 0 ? [TX.pin] : [], ws = words(ids), cnt = new Map();
    ws.forEach((i) => { const n = thName(i); if (n) cnt.set(n, (cnt.get(n) || 0) + 1); });
    $$("#txth .xtc").forEach((c) => { const k = cnt.get(c.dataset.n) || 0; c.classList.toggle("as-all", !!ws.length && k === ws.length); c.classList.toggle("as-some", k > 0 && k < ws.length); });
  }

  function light() {}
  function renderTags() { renderSpans(); }

  function buildTools() {}

  // ---------- playback: the scrub as the loudness of the voice, the playing word lit in the log
  /* speed: a dial. Drag up or down (100 px = 1×), the wheel, or ↑ ↓; a tap steps 1, 1.25, 1.5, 2; a double-click goes back to 1× */
  const RMIN = 0.5, RMAX = 2.5, RSTEPS = [1, 1.25, 1.5, 2];
  function rateSet(r, save) { r = Math.round(clamp(r, RMIN, RMAX) * 20) / 20; prefs.rate = r; au.playbackRate = r; rateUI(); if (save) savePrefs(); }
  function rateUI() {
    const r = +prefs.rate || 1, d = $("#txrate"), f = (r - RMIN) / (RMAX - RMIN);
    d.setAttribute("aria-valuenow", String(r)); d.setAttribute("aria-valuetext", r + "×"); d.classList.toggle("off1", Math.abs(r - 1) > 0.001);
    const n = String(+r.toFixed(2)).replace(/^0\./, "."), v = $("#txratev"); v.innerHTML = `${n}<small>×</small>`; v.classList.toggle("long", n.length > 3); d.querySelector(".arc").style.strokeDasharray = `${(f * 75).toFixed(2)} 100`;
  }
  (() => { const d = $("#txrate"); let D = null;
    d.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); try { d.setPointerCapture(e.pointerId); } catch (er) { return; } D = { id: e.pointerId, y: e.clientY, x: e.clientX, r: +prefs.rate || 1, moved: false }; d.classList.add("live"); });
    // a press that ended unheard (no button any more) or was cancelled changes nothing more: hovering never turns the dial
    const drop = () => { if (!D) return; const was = D; D = null; d.classList.remove("live"); if (was.moved) savePrefs(); };
    d.addEventListener("pointermove", (e) => { if (!D || e.pointerId !== D.id) return; if (e.pointerType !== "touch" && !(e.buttons & 1)) { drop(); return; }
      const m = (D.y - e.clientY) + (e.clientX - D.x) * 0.5; if (Math.abs(m) > 3) D.moved = true; if (D.moved) rateSet(D.r + m / 100); });
    const up = () => { if (!D) return; const was = D; D = null; d.classList.remove("live"); if (!was.moved) { const r = +prefs.rate || 1, nx = RSTEPS.find((x) => x > r + 0.001); rateSet(nx || RSTEPS[0]); } savePrefs(); };
    d.addEventListener("pointerup", up); d.addEventListener("pointercancel", drop); d.addEventListener("lostpointercapture", drop);
    d.addEventListener("dblclick", () => rateSet(1, true));
    d.addEventListener("wheel", (e) => { e.preventDefault(); rateSet((+prefs.rate || 1) + (e.deltaY < 0 ? 0.05 : -0.05), true); }, { passive: false });
    d.addEventListener("keydown", (e) => { const k = e.key; if (k === "ArrowUp" || k === "ArrowRight") rateSet((+prefs.rate || 1) + 0.05, true); else if (k === "ArrowDown" || k === "ArrowLeft") rateSet((+prefs.rate || 1) - 0.05, true); else if (k === "Home" || k === "Enter" || k === " ") rateSet(1, true); else return; e.preventDefault(); e.stopPropagation(); });
  })();
  $("#txplay").onclick = () => (au.paused ? au.play().catch(() => {}) : au.pause());
  $("#txback5").onclick = () => jump(-5); $("#txfwd5").onclick = () => jump(5);
  /* over the picture the play bar shows while the pointer is there, and for a moment after a jump from the keys */
  let pbT = 0; function pbWake() { const pb = $("#txpb"); pb.classList.add("wake"); clearTimeout(pbT); pbT = setTimeout(() => pb.classList.remove("wake"), 1800); }
  /* follow is a setting of the transcript (its row); scrolling away holds it for a moment, and the arrow brings it back */
  function followUI() { const b = $('#txtv [data-tv="follow"]'); if (!b) return; const away = !!(TX.userScroll && performance.now() - TX.userScroll < 4000 && !au.paused); b.setAttribute("aria-pressed", String(!!prefs.follow)); b.classList.toggle("held", !!prefs.follow && away); }
  let LOUD = null;
  function loudness() {
    if (LOUD) return LOUD; const e = data.env || {}; LOUD = { hz: e.hz || 50, v: new Uint8Array(0) };
    try { const bin = atob(e.loud || ""); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); LOUD.v = u; } catch (x) {}
    return LOUD;
  }
  /* the scrub: one thin line. The played part and the knob move every frame (a CSS variable); the cuts are gaps in the line,
     a mask made again only when the cuts or the width change */
  let SCK = "", SCS = -1;
  function drawScrub() {
    const s = $("#txscrub"); if (!s) return; const w = s.clientWidth; if (!w) return;
    const dur = data.duration || au.duration || 1, t = au.currentTime || 0;
    s.style.setProperty("--p", (clamp(t / dur, 0, 1) * 100).toFixed(3) + "%");
    const sec = Math.floor(t); if (sec !== SCS) { SCS = sec; s.setAttribute("aria-valuemax", String(Math.round(dur))); s.setAttribute("aria-valuenow", String(sec)); s.setAttribute("aria-valuetext", `${fmt(t)} of ${fmt(dur)}`); }
    const AC = CUTS(); let sum = 0; for (const c of AC) sum += c[0] * 3 + c[1];
    const key = `${w}|${dur}|${AC.length}|${sum.toFixed(3)}`; if (key === SCK) return; SCK = key;
    if (!AC.length) { s.style.removeProperty("--cutmask"); s.classList.remove("cuts"); return; }
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = 1; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, c.width, 1);
    for (const cu of AC) { const x0 = (cu[0] / dur) * c.width, x1 = (cu[1] / dur) * c.width; if (x1 - x0 < 0.5) continue; const m = (x0 + x1) / 2, hw = Math.max(1, (x1 - x0) / 2); g.clearRect(Math.floor(m - hw), 0, Math.max(2, Math.ceil(2 * hw)), 1); }
    s.style.setProperty("--cutmask", `url(${c.toDataURL()})`); s.classList.add("cuts");
  }
  /* the picture at the moment under the pointer, over the scrub (while hovering with a mouse, and while dragging) */
  const PV = { t: 0, raf: 0, on: false };
  function prevShow(x) {
    const s = $("#txscrub"), pv = $("#txprev"), r = s.getBoundingClientRect(), sc = scene; if (!r.width || !sc || thumbOn) return;
    const dur = data.duration || au.duration || 0, f = clamp((x - r.left) / r.width, 0, 1); PV.t = f * dur;
    s.style.setProperty("--h", (f * 100).toFixed(3) + "%");
    const narrow = innerWidth < 640, maxW = narrow ? 144 : 216, maxH = narrow ? 128 : 168;
    let pw = maxW, ph = (pw * sc.H) / sc.W; if (ph > maxH) { ph = maxH; pw = (ph * sc.W) / sc.H; }
    pw = Math.round(pw); ph = Math.round(ph);
    const c = $("#txprevc"); c.style.width = pw + "px"; c.style.height = ph + "px";
    const cut = VC.cutAt ? VC.cutAt(CUTS(), PV.t) : null;
    $("#txprevt").textContent = fmt(PV.t) + (cut ? " · cut" : ""); pv.classList.toggle("cut", !!cut);
    const left = clamp(x - pw / 2 - 4, 8, innerWidth - pw - 16), top = Math.max(8, r.top - ph - 34);
    pv.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    if (!PV.on) { PV.on = true; pv.hidden = false; requestAnimationFrame(() => pv.classList.add("xon")); }
    if (!PV.raf) PV.raf = requestAnimationFrame(prevDraw);
  }
  function prevDraw() {
    PV.raf = 0; const sc = scene, c = $("#txprevc"); if (!PV.on || !sc) return;
    const dpr = Math.min(2, devicePixelRatio || 1), cw = Math.round(parseFloat(c.style.width) * dpr), ch = Math.round(parseFloat(c.style.height) * dpr);
    if (!cw || !ch) return; if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch); const k = cw / sc.W; g.setTransform(k, 0, 0, k, 0, 0);
    try { VC.draw(g, sc, PV.t); } catch (e) {}
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  function prevHide() { const pv = $("#txprev"); if (!PV.on) return; PV.on = false; pv.classList.remove("xon"); $("#txscrub").style.removeProperty("--h"); setTimeout(() => { if (!PV.on) pv.hidden = true; }, 200); }
  /* the scrub seeks only while it is pressed: a press it never hears end (a cancelled pointer, lost capture, a button let go
     elsewhere) is over at the next move without a button, so a pointer passing over the play bar never moves the playback;
     hovering only shows the picture at that moment */
  (() => {
    const s = $("#txscrub"); let down = -1;
    const tAt = (x) => { const r = s.getBoundingClientRect(); return clamp((x - r.left) / r.width, 0, 1) * (data.duration || au.duration || 0); };
    const over = (e) => { const r = s.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6; };
    const end = (e) => { if (down < 0) return; down = -1; s.classList.remove("drag"); if (!e || e.pointerType === "touch" || !over(e)) prevHide(); };
    s.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); try { s.setPointerCapture(e.pointerId); } catch (er) { return; } down = e.pointerId; s.classList.add("drag"); seek(tAt(e.clientX)); drawScrub(); prevShow(e.clientX); });
    s.addEventListener("pointermove", (e) => {
      if (down === e.pointerId) { if (e.pointerType !== "touch" && !(e.buttons & 1)) { end(e); if (over(e)) prevShow(e.clientX); return; } seek(tAt(e.clientX)); drawScrub(); prevShow(e.clientX); return; }
      if (down < 0 && e.pointerType !== "touch") prevShow(e.clientX);
    });
    s.addEventListener("pointerleave", () => { if (down < 0) prevHide(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((k) => s.addEventListener(k, (e) => { if (e.type !== "lostpointercapture" || down === e.pointerId) end(e); }));
    s.addEventListener("keydown", (e) => { const k = e.key, dur = data.duration || au.duration || 0;
      if (k === "ArrowLeft" || k === "ArrowDown") jump(-5); else if (k === "ArrowRight" || k === "ArrowUp") jump(5); else if (k === "Home") seek(0); else if (k === "End") seek(dur); else return;
      e.preventDefault(); e.stopPropagation(); drawScrub(); });
  })();
  function nowIndex(t) { let lo = 0, hi = N() - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (WT(m)[0] <= t) { k = m; lo = m + 1; } else hi = m - 1; } return k; }
  function nowMark(force) {
    if (!TX.open || !base) return; const k = nowIndex(au.currentTime || 0);
    if (k === TX.lastNow && !force) return;
    $$("#txc .xw.now").forEach((x) => x.classList.remove("now")); $$("#txc .blk.playing").forEach((x) => x.classList.remove("playing"));
    TX.lastNow = k; if (k < 0) return;
    const el = $(`#txc [data-i="${k}"]`); if (el) { el.classList.add("now"); const b = el.closest(".blk"); if (b) b.classList.add("playing"); }
    const following = prefs.follow && !(TX.userScroll && performance.now() - TX.userScroll < 4000);
    if (el && following && (!au.paused || force)) { const log = $("#txlog"), r = el.getBoundingClientRect(), L = log.getBoundingClientRect(); const dy = r.top - (L.top + L.height * 0.4); if (Math.abs(dy) > L.height * 0.22 || force) log.scrollTo({ top: log.scrollTop + dy, behavior: force || reduced ? "auto" : "smooth" }); }
    followUI(); nowBtn();
  }
  /* shown when the playing word is out of sight because the transcript was scrolled away from it; a tap goes back and follows again */
  function nowBtn() {
    const b = $("#txnow"); if (!b || !TX.open) return; const el = TX.lastNow >= 0 ? $(`#txc [data-i="${TX.lastNow}"]`) : null;
    if (!el) { b.hidden = true; return; }
    const r = el.getBoundingClientRect(), L = $("#txlog").getBoundingClientRect(), away = r.bottom < L.top + 8 || r.top > L.bottom - 8;
    b.hidden = !away || (L.height < 40); if (!b.hidden) b.querySelector("b").textContent = r.bottom < L.top ? "↑" : "↓";
  }
  $("#txnow").onclick = () => { prefs.follow = true; savePrefs(); TX.userScroll = 0; followUI(); nowMark(true); requestAnimationFrame(nowBtn); };
  au.addEventListener("play", () => { if (TX.open) $("#txplay").textContent = "pause"; });
  au.addEventListener("pause", () => { if (TX.open) $("#txplay").textContent = "play"; });

  function mmDraw() {}

  // ---------- the picture: the captions as they will look, playing along (a copy of the studio's stage)
  function picDraw() {}  // the stage canvas itself sits in the picture section now; nothing to copy
  function picSoon() {}
  // ---------- the look, in the left panel: every studio control, drawn as LOG draws its tools.
  // Looks, colours and typefaces are cards; choices are underlined options; sliders are LOG's ranges. All of it is undoable here.
  const CTL = { open: Object.assign({ looks: true }, prefs.ctl || {}) };
  const NOTES = typeof PRESET_NOTES !== "undefined" ? PRESET_NOTES : {};
  const fmtV = (v, st) => (st >= 1 ? String(Math.round(v)) : (+v).toFixed(2));
  function sec(id, title, ...kids) {
    const d = h("details", { "data-sec": id }, h("summary", {}, title), ...kids); if (CTL.open[id]) d.open = true;
    d.addEventListener("toggle", () => { CTL.open[id] = d.open; prefs.ctl = CTL.open; savePrefs(); }); return d;
  }
  function ctlOpts(label, key, list, onPick) {
    const o = h("div", { class: "opts" });
    list.forEach(([v, l]) => { const b = h("button", { type: "button", "data-k": key, "data-v": String(v), "aria-pressed": "false" }, l); b.onclick = () => (onPick ? onPick(v) : look({ [key]: v }, `${label.toLowerCase()} · ${l.toLowerCase()}`)); o.append(b); });
    return h("div", { class: "xrow" }, h("span", { class: "k" }, label.toLowerCase()), o);
  }
  /* a slider is a meter (Arzaghi.meter): drag across its cells, or arrows, Home, End. A drag is one undo step. Its help is the tip on a
     computer and a line under it on a phone. */
  function ctlRange([key, label, help, a, b, stp]) {
    const el = h("div", { "data-k": key }), v0 = P[key] == null ? a : +P[key];
    el._m = meter(el, { label: label.toLowerCase(), min: a, max: b, step: stp, value: v0, format: (x) => fmtV(x, stp), tip: help || "",
      onInput: (x) => look({ [key]: x }, `${label.toLowerCase()} · ${fmtV(x, stp)}`, "rng:" + key),
      onChange: (x) => toast(`${label.toLowerCase()} · ${fmtV(x, stp)}`) });
    return h("div", { class: "sl" }, el, help ? h("div", { class: "slx" }, help) : null);
  }
  function lookCard(name, pp, saved) {
    const pal = VC.PALETTES[pp.palette] || VC.PALETTES.Blush, acc = VC.themeColors(pal, 1)[0];
    const el = h("button", { type: "button", class: "xtc lk", "data-look": saved ? saved.id : name, style: `--c:${acc}`, title: saved ? "a saved look" : NOTES[name] || "" },
      h("span", { class: "pv", style: `background:${pal.bg};color:${pal.ink};font-family:'${pp.font}'` }, "Aa", h("i", { style: `background:${acc}` })), h("span", { class: "bn" }, saved ? saved.name : name));
    el.onclick = () => look(Object.assign(VC.params(saved ? saved.params : { preset: name }), kept()), `look · ${saved ? saved.name : name}`);
    return el;
  }
  /* theme colours in the captions, on or off (words are themed in the transcript, from their cards) */
  function themeToggles() {
    const box = h("div", { class: "thtg" }, h("span", { class: "k" }, "theme colours"));
    thList().forEach((n) => { const off = thHidden(n), b = h("button", { type: "button", class: "xchip", "data-th": n, "aria-pressed": String(!off), style: `--c:${colOf(n)}`, title: off ? "hidden in the captions · tap to show" : "shown in the captions · tap to hide" }, h("i", { class: "xsw", style: `--c:${colOf(n)}` }), n);
      b.onclick = () => { const st = new Set(P.thOff || []); st.has(n) ? st.delete(n) : st.add(n); look({ thOff: [...st] }, `${n} · colour ${st.has(n) ? "hidden" : "shown"}`); renderAll(); buildCtl(); }; box.append(b); });
    return thList().length ? box : null;
  }
  function buildCtl() {
    const host = $("#txctl"); host.replaceChildren();
    const looksBox = h("div", { class: "tl", id: "txlooks" });
    Object.keys(VC.PRESETS).forEach((n) => looksBox.append(lookCard(n, VC.params({ preset: n }))));
    (looks || []).forEach((L) => looksBox.append(lookCard(L.name, VC.params(L.params), L)));
    const nm = h("input", { placeholder: "save this look as…", "aria-label": "Name for the current look", maxlength: "40", autocomplete: "off", spellcheck: "false" });
    nm.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return; e.preventDefault(); const have = activeLook(); if (have) { toast(`already saved as ${have.name}`); return; }
      const n = nm.value.replace(/\s+/g, " ").trim() || `${P.preset} · ${P.palette}`, L = { id: "L" + Date.now().toString(36), name: uniqueName(n), params: diff(), at: Date.now() };
      looks.push(L); if (typeof drawLooks === "function") drawLooks(); persistLooks(); nm.value = ""; toast(`saved · ${L.name}`); buildCtl();
    });
    host.append(sec("looks", "default look", looksBox, h("div", { class: "field", style: "margin-top:6px" }, nm),
      h("p", { class: "xlegend" }, "the default look: the whole recording outside the stretches. for a stretch, hold words in the transcript, then pick a look.")));
    const pals = h("div", { class: "pals" });
    Object.entries(VC.PALETTES).forEach(([n, pal]) => { const b = h("button", { type: "button", class: "pal", "data-k": "palette", "data-v": n, title: n, "aria-label": n, "aria-pressed": "false", style: `--g:conic-gradient(${pal.bg} 0 50%, ${VC.themeColors(pal, 1)[0]} 50% 75%, ${pal.ink} 75%)` }); b.onclick = () => look({ palette: n }, `colour · ${n.toLowerCase()}`); pals.append(b); });
    const fonts = h("div", { class: "fonts" });
    Object.entries(VC.FONTS).forEach(([n, f]) => { const b = h("button", { type: "button", class: "fo", "data-k": "font", "data-v": n, "aria-pressed": "false", title: f.label, style: `font-family:'${n}'` }, n); b.onclick = () => look({ font: n }, `type · ${n}`); fonts.append(b); });
    host.append(sec("colour", "colour", pals), sec("type", "typeface", fonts));
    host.append(sec("format", "format",
      ctlOpts("Placement", "placement", [["block", "phrase"], ["page", "page"], ["ticker", "line"], ["editorial", "poster"]]),
      ctlOpts("Format", "aspect", [["16:9", "16:9"], ["9:16", "9:16"], ["1:1", "1:1"], ["4:5", "4:5"]]),
      ...SL["look-sliders"].map(ctlRange)));
    host.append(sec("voice", "voice", ...SL["voice-sliders"].map(ctlRange)));
    host.append(sec("meaning", "meaning", ...SL["meaning-sliders"].map(ctlRange),
      ctlOpts("Cards", "cards", [[0, "off"], [1, "checked terms"]], (v) => look({ cards: v }, `definition cards · ${v ? "on" : "off"}`)),
      ctlOpts("Fillers", "fillers", [["hide", "hidden"], ["show", "shown"]]), themeToggles()));
    const dirs = h("div", { class: "opts" });
    DIRECTIONS.forEach((d) => { const b = h("button", { type: "button", "data-dir": d.name, "aria-pressed": "false", title: d.note }, d.name.toLowerCase()); b.onclick = () => look(Object.assign({ after: "live" }, d.v), `live energy · ${d.name.toLowerCase()}`); dirs.append(b); });
    host.append(sec("motion", "motion",
      ctlOpts("Types by", "unit", [["letter", "letter"], ["syllable", "syllable"], ["word", "word"]]),
      ctlOpts("Entrance", "entrance", [["instant", "instant"], ["fade", "fade"], ["rise", "rise"], ["scale", "grow"], ["blur", "focus"]]),
      ctlOpts("Once typed", "after", [["live", "live"], ["settle", "settle"], ["breathe", "breathe"]]),
      h("div", { class: "xrow" }, h("span", { class: "k" }, "energy"), dirs),
      ...SL["live-sliders"].map(ctlRange),
      ctlOpts("Phrases", "phrasing", [["pause", "pauses"], ["syntax", "syntax"]]),
      ...SL["motion-sliders"].map(ctlRange)));
    host.append(sec("sound", "sound", ctlOpts("Voice", "denoise", [["off", "original"], ["light", "light"], ["full", "full"]]),
      h("p", { class: "xhint" }, "noise reduction for the video; the studio plays the matching copy")));
    const VT = window.VVTokens;
    if (VT) host.append(sec("stage", "stage",
      ctlOpts("Stage", "stage", [[0, "off"], [1, "on"]], (v) => look(v && !(P.preset || "").startsWith("Via Voce") ? Object.assign(VC.params({ preset: "Via Voce" }), kept()) : { stage: v }, `stage · ${v ? "on" : "off"}`)),
      ctlOpts("Ground", "vvTheme", Object.entries(VT.themes).map(([k, t]) => [k, t.name.toLowerCase()]), (v) => look({ vvTheme: v, palette: VT.themes[v].name }, `ground · ${VT.themes[v].name.toLowerCase()}`)),
      ctlOpts("Idiom", "vvIdiom", Object.entries(VT.idioms).map(([k, t]) => [k, t.name.toLowerCase()])),
      ctlOpts("Voice", "vvVoice", [["body", "mono"], ["display", "broadside"]]),
      ctlOpts("Upcoming", "upcoming", [["hidden", "hidden"], ["muted", "muted"]]),
      ctlOpts("History", "history", [[0, "off"], [1, "fades"]], (v) => look({ history: v }, `history · ${v ? "fades" : "off"}`)),
      ctlRange(["grain", "Fresco grain", "0.16 at most, so video stays clean", 0, 0.16, 0.01]),
      h("p", { class: "xhint", id: "txslides" })));
    ctlSync();
  }
  function ctlSync() {
    const host = $("#txctl"); if (!host || !host.firstChild) return;
    $$("[data-k]", host).forEach((el) => {
      const k = el.dataset.k, v = P[k];
      if (el._m) { if (v != null && !isNaN(+v)) el._m.set(+v); }
      else if (el.dataset.v != null) el.setAttribute("aria-pressed", String(String(k === "stage" || k === "history" || k === "cards" ? +v || 0 : v) === el.dataset.v));
    });
    const dir = DIRECTIONS.find((d) => P.after === "live" && Object.entries(d.v).every(([k, v]) => Math.abs((+P[k] || 0) - v) < 0.001));
    $$("[data-dir]", host).forEach((b) => b.setAttribute("aria-pressed", String(!!dir && b.dataset.dir === dir.name)));
    const al = activeLook(), cur = al ? al.id : null, plain = Object.keys(diff()).length <= 1;
    $$("#txlooks .lk", host).forEach((c) => { const on = cur ? c.dataset.look === cur : plain && c.dataset.look === P.preset; c.classList.toggle("q-on", on); c.classList.toggle("q-near", !on && !cur && c.dataset.look === P.preset); });
    const sl = $("#txslides"); if (sl) { const d = Array.isArray(P.deck) ? P.deck : (data && data.deck) || []; sl.textContent = d.length ? `${plural(d.length, "slide")} · on the video view's timeline` : "no slides · the video view's timeline adds them, or asks Claude for a draft"; }
    renderUI();
  }
  /* render video, in the header: asked (and when), rendered, or not yet */
  const when = (t) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase();
  function renderUI() {
    const b = $("#txrender"); if (!b) return; const done = CAP && CAP.video && CAP.video.at, asked = !!(renderReq && renderReq.at > (done || 0));
    b.replaceChildren("render", h("span", { class: "r2" }, asked ? " asked" : done ? " again" : " video")); b.classList.toggle("acc", !asked); b.classList.toggle("asked", asked);
    b.dataset.tip = asked ? `render video\n\nAsked ${when(renderReq.at)}. Claude renders it on its next run; a tap asks again with the changes since.`
      : done ? `render video\n\nThe video was rendered ${when(done)}. A tap asks Claude to render it again, with the changes since.`
      : "render video\n\nClaude renders the video in this look, with these words, timing and cuts, on its next run.";
  }
  $("#txrender").onclick = async () => { renderReq = { at: Date.now(), params: recipe() }; renderUI(); await saveEdits(true); if (typeof renderLabel === "function") renderLabel(); renderUI(); toast("render asked · say “process my voice notes” in Claude"); };

  // ---------- the loop while open
  let raf = 0;
  function tick() { raf = 0; if (!TX.open) return; nowMark(false); drawScrub(); picDraw(false); if (HOV.i >= 0) hoverPic(); if (TXI.timeline && TX.view === "video") TXI.timeline.tick(); raf = requestAnimationFrame(tick); }

  // ---------- keys
  document.addEventListener("keydown", (e) => {
    if (!TX.open || e.isComposing) return;
    const inField = /INPUT|TEXTAREA/.test(e.target.tagName), mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z" && !inField) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (inField) return;
    if (e.key === "Escape") { if (TXI.timing && TXI.timing.isOpen()) return; e.preventDefault(); if (!$("#txhist").hidden) closeHist(); else if (TX.caret) caretClear(); else if (!$("#txsel").hidden) closeSel(true); else if (!$("#txinsp").hidden) closeInsp(); else if (!$("#txspan").hidden) closeSpan(); else if (!$("#txdeck").hidden && CLOSERS.txdeck) CLOSERS.txdeck(); else if (TXI.timeline) TXI.timeline.clear(); return; }
    if (TXI.timing && TXI.timing.isOpen()) return;
    if (TX.caret && !mod && !e.altKey && $("#txinsp").hidden && $("#txsel").hidden && caretKey(e)) return;
    if (e.key === "l" && !mod && heldNow().length) { e.preventDefault(); const ids = heldNow(); openSel(ids); setTimeout(() => { const b = $("#txsel .lkc"); if (b) b.focus(); }, 30); return; }
    if (e.key === " ") { e.preventDefault(); au.paused ? au.play().catch(() => {}) : au.pause(); return; }
    if ((e.key === "=" || e.key === "+" || e.key === "-") && TX.view === "video" && TXI.timeline) { e.preventDefault(); TXI.timeline.zoomBy(e.key === "-" ? 1 / 1.6 : 1.6); return; }
    if (!mod && ["1", "2", "3"].includes(e.key)) { e.preventDefault(); setView(["transcript", "video", "thumbnail"][+e.key - 1]); return; }
    const held = !$("#txsel").hidden ? TX.held : TX.pin >= 0 ? [TX.pin] : [];
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && held.length) {
      e.preventDefault(); const d = e.key === "ArrowLeft" ? -1 : 1;
      if (e.shiftKey) { const a = held[0], b = held[held.length - 1], q = step(d < 0 ? a : b, d); if (q < 0) return; const ids = d < 0 ? [q, ...held] : [...held, q]; closeInsp(); TX.keyHold = true; getSelection().removeAllRanges(); openSel(ids); TX.keyHold = false; toView(q); return; }
      const q = step(d < 0 ? held[0] : held[held.length - 1], d); if (q < 0) return; closeSel(true); toView(q); wordCaret(q); return;
    }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !held.length && !mod) { if (e.target.closest && e.target.closest("#txrate,.ds-meter,[role=slider]")) return; e.preventDefault(); jump(e.key === "ArrowLeft" ? -5 : 5); return; }
    if (!held.length) return;
    if (e.key === "Enter" || e.key.toLowerCase() === "e") { e.preventDefault(); if (held.length === 1) editOpen(held[0]); else retypeField(held, $("#txsel")); return; }
    if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); strike(held); closeSel(true); return; }
    if (e.key.toLowerCase() === "p") { e.preventDefault(); playFrom(held[0]); }
    if (e.key.toLowerCase() === "t" && TXI.timing) { e.preventDefault(); const i = held[0]; closeSel(true); closeInsp(); TXI.timing.open(i, true); }
  });

  // ---------- open, close, panels
  function keptUI() {
    const n = Object.keys(fixes).length, s = (document.getElementById("saveState") || {}).textContent || "";
    const k = $("#txkept"); k.textContent = s ? s.toLowerCase() : ""; k.classList.toggle("warn", /not saved/i.test(s));
    k.title = n ? `${plural(n, "correction")} · in the captions and the video as shown here` : "";
  }
  { const ss = document.getElementById("saveState"); if (ss) new MutationObserver(keptUI).observe(ss, { childList: true, characterData: true, subtree: true }); }
  function panels() {
    const narrow = innerWidth < 900;
    const tg = prefs.tags == null ? !narrow : prefs.tags, tl = prefs.tools == null ? !narrow : prefs.tools;
    tx.dataset.tags = tg ? "open" : "closed"; tx.dataset.tools = tl ? "open" : "closed";
    $("#txtagsb").setAttribute("aria-pressed", String(tg)); $("#txtoolsb").setAttribute("aria-pressed", String(tl));
  }
  $("#txtagsb").onclick = () => { const narrow = innerWidth < 900; prefs.tags = tx.dataset.tags !== "open"; if (narrow && prefs.tags) prefs.tools = false; savePrefs(); panels(); requestAnimationFrame(() => { mmDraw(); selDraw(); }); };
  $("#txtoolsb").onclick = () => { const narrow = innerWidth < 900; prefs.tools = tx.dataset.tools !== "open"; if (narrow && prefs.tools) prefs.tags = false; savePrefs(); panels(); requestAnimationFrame(() => { mmDraw(); selDraw(); }); };
  addEventListener("resize", () => { if (!TX.open) return; panels(); layout(); mmDraw(); drawScrub(); selDraw(); });
  function renderAll() { if (!TX.open) return; makeBlocks(); renderLog(); renderTags(); }
  function open() {
    if (!data || !base) { toast("the transcript is still loading"); return; }
    TX.open = true; tx.classList.add("xon"); document.body.classList.add("tx-on");
    makeAssets(); themeCols(); LOUD = null; panels(); rateSet(+prefs.rate || 1); buildCtl();
    $("#txdate").textContent = (CAP && CAP.title) || ""; $("#txdate").title = $("#txdate").textContent;
    setView(TX.view);
    $("#txplay").textContent = au.paused ? "play" : "pause";
    renderAll(); undoUI(); renderUI(); picDraw(true); nowMark(true);
    if (!raf) raf = requestAnimationFrame(tick);
    try { const u = new URL(location.href); u.searchParams.set("view", "transcript"); history.replaceState(null, "", u); } catch (e) {}
  }
  // ---------- views: transcript, video, thumbnail. The studio's one stage canvas moves to where it is needed.
  const STG = document.getElementById("stage");
  const narrowQ = matchMedia("(max-width:899px)");
  TX.view = ["transcript", "video", "thumbnail"].includes(prefs.view) ? prefs.view : "transcript";
  try { stageScale = 1; } catch (e) {}
  /* the stage's size: the picture section's width in the transcript view, the middle of the screen otherwise */
  if (typeof stageBox === "function") stageBox = function (scale) {
    const sc = thumbOn && tscene ? tscene : scene, r = sc.W / sc.H; let w, maxH;
    if (TX.view === "transcript") { w = ($("#txpic").clientWidth || 240) - 8; maxH = w * 1.6; }
    else { const b = $("#txvbox"); w = (b.clientWidth || 640) - (narrowQ.matches ? 16 : 32) - 8; maxH = (b.clientHeight || w / r) - (narrowQ.matches ? 8 : 24); }
    let cw = w, ch = w / r; if (ch > maxH) { ch = maxH; cw = ch * r; }
    return [Math.max(40, cw), Math.max(24, ch), ch];
  };
  /* a word tapped on the picture opens its card in the transcript (the thumbnail keeps its own word sheet) */
  if (typeof openWord === "function") openWord = function (i) { if (!TX.open || !exists(i)) return; closeSel(true); editOpen(i, null, "end"); };
  /* a message the studio would have shown on its old page (no recording, sign-in needed, not processed yet) */
  if (typeof block === "function") { const block0 = block; block = function (html) { block0(html); blocked(html); }; }
  function blocked(html) { tx.classList.add("xon"); $("#txc").innerHTML = `<p class="empty">${html}</p>`; }
  function setView(v) {
    if (!["transcript", "video", "thumbnail"].includes(v)) v = "transcript";
    TX.view = v; prefs.view = v; savePrefs(); tx.dataset.view = v;
    if (v !== "video" && CLOSERS.txdeck && !$("#txdeck").hidden) CLOSERS.txdeck();
    viewsUI(v);
    const want = v === "thumbnail";  // the studio's own thumbnail mode follows the view
    if (want !== thumbOn) { const b = document.querySelector(`#tabs [data-t="${want ? "thumb" : "look"}"]`); if (b) b.click(); }
    layout();
  }
  function layout() {
    const v = TX.view, narrow = narrowQ.matches, col = $("#txcol"), stage = $(".xstage"), logw = $("#txlogw"), pt = document.getElementById("p-thumb"), ti = document.getElementById("thumbInfo");
    // the transcript: in the middle, except in the video view on desktop, where it takes the side column and the picture the middle
    if (v === "video" && !narrow) { if (logw.parentElement !== col) col.append(logw); }
    else if (logw.parentElement !== stage) stage.insertBefore(logw, $("#txvid").nextSibling);
    // the play bar: over the bottom of the picture in the video view (under it on a phone), at the foot otherwise
    const pb = $("#txpb");
    if (v === "video") { if (narrow) { if (pb.parentElement !== $("#txvid") || pb.nextElementSibling !== $("#txtl")) $("#txvid").insertBefore(pb, $("#txtl")); } else if (pb.parentElement !== $("#txvbox")) $("#txvbox").append(pb); }
    else if (pb.parentElement !== stage) stage.append(pb);
    tx.dataset.pb = v === "video" && !narrow ? "float" : v === "video" ? "under" : "foot";
    // the thumbnail's own controls: the side column on desktop, under the picture on a phone
    if (pt) { if (v === "thumbnail") { const host = narrow ? $("#txvid") : col; if (pt.parentElement !== host) host.append(pt); pt.classList.add("on"); } else if (pt.parentElement !== document.getElementById("right")) document.getElementById("right").append(pt); }
    if (ti && v === "thumbnail" && ti.parentElement !== $("#txtinfo")) $("#txtinfo").append(ti);
    $("#txtinfo").hidden = v !== "thumbnail";
    const host = v === "transcript" ? $("#txpic") : $("#txvbox"); if (STG && STG.parentElement !== host) host.append(STG);
    tx.dataset.col = !narrow && v !== "transcript" ? "on" : "off";
    requestAnimationFrame(() => { try { resize(); } catch (e) {} dirty = true; mmDraw(); drawScrub(); selDraw(); if (TXI.timeline) TXI.timeline.draw(); });
  }
  /* transcript / video: one button; the open one is larger, lit and on the left. A tap on the small one opens it, a tap on the
     large one swaps; from the thumbnail, the one tapped opens. The icons trade places from where they were (FLIP). */
  TX.main = TX.view === "video" ? "video" : "transcript";
  function viewsUI(v) {
    const sw = $("#txswap"); if (v !== "thumbnail") TX.main = v;
    const ics = $$(".ic", sw), r0 = ics.map((x) => x.getBoundingClientRect()), was = sw.dataset.main;
    sw.dataset.main = TX.main; sw.classList.toggle("lit", v !== "thumbnail"); sw.setAttribute("aria-pressed", String(v !== "thumbnail"));
    sw.setAttribute("aria-label", `${TX.main} open; switch to ${TX.main === "video" ? "transcript" : "video"}`);
    $("#txthumbb").setAttribute("aria-pressed", String(v === "thumbnail"));
    if (was && was !== TX.main && !reduced && r0[0].width) ics.forEach((x, k) => { const r1 = x.getBoundingClientRect(), dx = r0[k].left - r1.left, s = r0[k].width / (r1.width || 1);
      if (x.animate) x.animate([{ transform: `translateX(${dx}px) scale(${s})` }, { transform: "none" }], { duration: 260, easing: cssv("--i-ease-move") || "ease" }); });
  }
  $("#txswap").onclick = (e) => { const ic = e.target.closest && e.target.closest(".ic"), want = ic ? ic.dataset.v : null;
    if (TX.view === "thumbnail") setView(want || TX.main); else if (want && want !== TX.view) setView(want); else setView(TX.view === "video" ? "transcript" : "video"); };
  $("#txthumbb").onclick = () => setView(TX.view === "thumbnail" ? TX.main : "thumbnail");
  narrowQ.addEventListener("change", () => { if (TX.open) layout(); });
  // thumbnail actions, next to the thumbnail (the studio's own buttons sat in its retired footer)
  (() => { const box = $("#txtinfo"), mk = (id, label, acc) => { const b = h("button", { class: "tile" + (acc ? " acc" : ""), type: "button" }, label); b.onclick = () => { const x = document.getElementById(id); if (x) x.click(); }; return b; };
    box.append(h("div", { class: "xrow", style: "justify-content:center;margin:8px 0 0" }, mk("thumbDrive", "save to Drive"), mk("thumbSave", "save image", true))); })();

  // ---------- the studio opens here: at once, with a loading line until the recording arrives
  tx.classList.add("xon"); document.body.classList.add("tx-on"); makeAssets(); panels();
  $("#txc").innerHTML = `<p class="empty">loading the recording…</p>`;
  { const t0 = Date.now(), wait = () => {
      const bl = document.getElementById("blocker"); if (bl && bl.style.display === "block" && bl.innerHTML) { blocked(bl.innerHTML); return; }
      if (typeof data !== "undefined" && data && base && ready) open(); else if (Date.now() - t0 < 60000) setTimeout(wait, 200); else blocked("the recording did not load. go back to the library and open it again.");
    }; wait(); }
  window.__tx = { open, setView, get state() { return TX; }, get prefs() { return prefs; }, openSel, openInsp, openSpan, spanSet, looks: LOOKS, undo, redo, info, blocks: () => BLK,
    topWord, scrollToWord, caretAt, wordCaret, editOpen, openHist, rowHover, histOf, suggest: () => suggest(), phraseStarts, glued, jState };
  Object.assign(TXI, { h, esc, tc, clamp, plural, $, $$, tx, TX, prefs, savePrefs, reduced, touch, act, look, undoStep, snap, toast, info, exists, WT, N, DUR, isCut,
    seek, playFrom, nowIndex, SPANS, spanEdit, setSpans, cutOut, openSpan, closeSpan, lookPal, words, place, show, shut, closers: CLOSERS, dockQ, meter,
    renderAll, loudness, closeSel, closeInsp, openInsp, toView, cutsSet, cutAdd, cutDrop, cutWords, timeSet, changed, get INK() { return INK; },
    hover, jumpTo, wdStart, wdApply, wdLabel, snapWord, snapRow, voiced, soundOf, nbw, CUTS, squeezeSet });
})();
