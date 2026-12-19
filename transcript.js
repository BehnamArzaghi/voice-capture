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
  const PF0 = { mark: "bookend", hl: "ember", lfs: 17, mw: 66, fillers: "show", follow: true, rate: 1, pic: true, tags: null, tools: null, arrive: true, flow: "para", punct: false, markup: false, v: 2 };
  const prefs = Object.assign({}, PF0, (() => { try { return JSON.parse(localStorage.getItem("vc-tx") || "{}"); } catch (e) { return {}; } })());
  if ((+prefs.v || 1) < 2) Object.assign(prefs, { flow: "para", mw: 66, v: 2 });  // the text surface: prose by default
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
    back: sv(16, 16, `<path d="M9.8 3.5 5.3 8l4.5 4.5"/>`),
    fold: sv(10, 16, `<path d="M3.5 4 7 8l-3.5 4"/>`),
  };
  // ---------- the view
  const tx = h("div", { id: "tx", role: "dialog", "aria-label": "Transcript" });
  tx.innerHTML = `
  <div class="xtop">
    <a class="ib xi" id="txlib" href="./#library" aria-label="Back to the library" data-tip="library\n\nBack to every recording.">${ICON.back}</a>
    <h1 class="xmark">Via Voce</h1>
    <span class="xname"><span class="date" id="txdate"></span><i class="kept" id="txkept" role="status" aria-live="polite"></i></span>
    <div class="tbtns">
      <span class="xur"><button class="ib xi" id="txundo" type="button" disabled aria-label="undo" data-tip="undo · ⌘Z\n\nEvery change here is one step: words, looks, timing, cuts, slides.">${ICON.undo}</button><button class="ib xi" id="txredo" type="button" disabled aria-label="redo" data-tip="redo · ⇧⌘Z">${ICON.redo}</button></span>
      <i class="sep" aria-hidden="true"></i>
      <span class="xviews" id="txviews" role="group" aria-label="View"><button class="xswap" id="txswap" type="button" data-main="transcript" aria-label="transcript or video: switch" data-tip="transcript / video · 1 2\n\nThe larger one is open; a tap swaps them.">
        <span class="ic" data-v="transcript" aria-hidden="true">${ICON.audio}</span><i class="sl" aria-hidden="true">/</i><span class="ic" data-v="video" aria-hidden="true">${ICON.video}</span></button><button class="ib xi" id="txthumbb" type="button" data-v="thumbnail" aria-label="thumbnail" aria-pressed="false" data-tip="thumbnail · 3\n\nThe still image for the video.">${ICON.frame}</button></span>
      <i class="sep" aria-hidden="true"></i>
      <button class="tile acc" id="txrender" type="button" data-tip="render video\n\nClaude renders the video in this look, with these words, timing and cuts, on its next run.">render<span class="r2"> video</span></button>
    </div>
  </div>
  <div class="body">
    <aside class="side" id="txtags" aria-label="Looks" data-tip-side="right">
      <details open id="txspansd" hidden><summary>stretches</summary><div id="txspans"></div></details>
      <div id="txscope" hidden></div>
      <div id="txctl"></div>
    </aside>
    <div class="xgrip" id="txgl" data-p="tags"><button class="xtab" id="txtagsb" type="button" aria-controls="txtags">${ICON.fold}<span>looks</span></button></div>
    <main class="xstage">
      <div id="txvid"><div id="txvbox"></div><div id="txtl" aria-label="Timeline"></div><div id="txtinfo"></div></div>
      <div id="txlogw"><button class="xnow" id="txnow" type="button" hidden><b>↓</b><span>back to the playing word</span></button><div class="xtv" id="txtv" role="toolbar" aria-label="Transcript"></div><div id="txlog" aria-label="The transcript"><div class="logi" id="txlogi"><div id="txsv" aria-hidden="true"></div><div id="txc"></div><button class="xall" id="txall" type="button" hidden></button><div class="xed" id="txed" hidden></div><button class="xgut" id="txgut" type="button" hidden></button></div></div></div>
      <div id="txpb" role="group" aria-label="Playback">
        <button class="ib xi" id="txback5" type="button" aria-label="back 5 seconds" data-tip="back 5 s · ←">${ICON.back5}</button><button class="tile acc" id="txplay" type="button">play</button><button class="ib xi" id="txfwd5" type="button" aria-label="on 5 seconds" data-tip="on 5 s · →">${ICON.fwd5}</button>
        <div class="xscrub" id="txscrub" role="slider" tabindex="0" aria-label="Position" aria-valuemin="0" aria-valuenow="0"><i class="trk" aria-hidden="true"></i><i class="hov" id="txshov" aria-hidden="true"></i><i class="fill" id="txfill" aria-hidden="true"></i><i class="knob" id="txph" aria-hidden="true"></i></div>
        <div class="xdial" id="txrate" role="slider" tabindex="0" aria-label="Speed" aria-valuemin="0.5" aria-valuemax="2.5" data-tip="speed\n\nDrag up or down; a double-click goes back to 1×. ↑ ↓ when it is focused."><svg viewBox="0 0 32 32" aria-hidden="true"><circle class="trk" cx="16" cy="16" r="13"/><circle class="arc" cx="16" cy="16" r="13"/></svg><b id="txratev">1×</b></div>
      </div>
    </main>
    <div class="xgrip" id="txgc" data-p="col"><button class="xtab" id="txcolb" type="button" aria-controls="txcol">${ICON.fold}<span>transcript</span></button></div>
    <aside class="side" id="txcol" aria-label="Side column"></aside>
    <div class="xgrip" id="txgr" data-p="tools"><button class="xtab" id="txtoolsb" type="button" aria-controls="txtools">${ICON.fold}<span>picture</span></button></div>
    <aside class="side" id="txtools" aria-label="Tools">
      <details open id="txpicd"><summary>picture</summary><div id="txpic" data-tip="picture\n\nThe captions as they will look. Tap: play or pause · hold: compare with Plain · tap a word: its card."></div></details>
      <details><summary>keys</summary><div class="keys">
        <b>type</b><span>corrects the word at the cursor</span><b>space</b><span>play, pause; from the cursor when it has moved</span><b>⇧ space</b><span>a space</span>
        <b>select, type</b><span>the new words take the old ones' places</span><b>delete</b><span>strikes: out of the captions, the sound stays</span>
        <b>enter</b><span>a new line: a new caption from here</span><b>backspace</b><span>at the start of a word: a mark off, then join</span><b>, . ? … — -</b><span>a mark after the word</span>
        <b>tab</b><span>the next word, selected</span><b>⌥ enter</b><span>a correction to every word written the same</span><b>⌘B ⌘I</b><span>heavier, accent</span>
        <b>⌘Z ⇧⌘Z</b><span>undo, redo</span><b>esc</b><span>close, clear</span><b>1 2 3</b><span>transcript, video, thumbnail (outside the text)</span>
        <b>hold a word</b><span>its sound: drag to move it</span><b>⌘ wheel</b><span>zoom the timeline</span></div></details>
    </aside>
  </div>
  <div class="pop" id="txsel" hidden role="dialog" aria-label="Held words" data-dock="narrow"></div>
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
  let toastT = 0; const toast = (s, ms) => { const t = $("#txtoast"); t.textContent = s; t.classList.add("xon"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("xon"), ms || 1900); };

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
  /* lines: one caption phrase per line, exactly as the captions break them (the scene the studio drew); paragraph: running prose.
     A paragraph starts only where a caption starts (never inside one, so words joined into one caption stay in one paragraph,
     and never where a join was set by hand), after a long pause, once the paragraph holds a sentence or two: a short fragment
     after a pause runs on in the same paragraph. Before the first scene, passages broken at pauses. */
  function makeBlocks() {
    BLK = []; BLKOF = new Int32Array(N()).fill(-1); let cur = null, prevE = null, prevT = "";
    const para = prefs.flow === "para", st = phraseStarts(), BR = P.breaks || {};
    const PR = CAP && CAP.data && CAP.data.paras, PRs = PR && Array.isArray(PR.at) ? new Set(PR.at) : null;  // Claude's paragraph starts (captions data.paras)
    for (let i = 0; i < N(); i++) {
      if (!exists(i)) continue;
      const w = base.words[i], t = WT(i), gap = prevE == null ? 0 : t[0] - prevE, endP = /[.?!…]["”’)]*$/.test(prevT);
      const n = cur ? cur.ids.length : 0;
      const may = BR[i] !== 0 && BR[i] !== -1 && (!st || st.has(i));
      const own = para && PRs && i >= PR.from;  // past where Claude set the paragraphs, only those (and the hand joins) decide
      const brk = !cur || (para ? VC.paragraphBreak(own,PRs,i,BR,may,n,gap,endP)
        : st ? st.has(i) && n > 0 : gap > 1.2 || (endP && gap > 0.35) || (n >= 70 && endP) || n >= 120);
      if (brk) { cur = { k: BLK.length, s: t[0], ids: [], before: prevE == null ? 0 : gap }; BLK.push(cur); }
      cur.ids.push(i); BLKOF[i] = cur.k; prevE = t[1]; prevT = (i in fixes ? fixes[i] : w.w).trim() + ((P.punctAdd || {})[i] || "");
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
  /* what the text shows. Without markup: the words of the video, as plain prose (no struck, cut or hidden words, no theme
     colours, dots, chips, pauses or times). With markup: all of it, and every caption's extent drawn under its words */
  const MK = () => !!prefs.markup;
  function shows(i) { if (!exists(i)) return false; if (!MK()) return capWord(i); return !(prefs.fillers === "hide" && info(i).fl); }
  /* the word as the text shows it: a capital after a sentence end added by hand (P.punctAdd), across lines too */
  function disp(i) { const I = info(i), t = I.text || I.orig; if (I.rm) return t; const q = prevCap(i), m = q >= 0 ? (P.punctAdd || {})[q] : null; return m && /[.?!]$/.test(m) ? t.replace(/^(\P{L}*)(\p{Ll})/u, (x, a, c) => a + c.toUpperCase()) : t; }
  /* the captions' screens, from the scene: a phrase each (a page's paragraph with the page placement), with where each line in it
     starts. Drawn as LOG draws tags: an underline (phrase), a dashed one (line), bookends (page) or a wash (poster) */
  let GR = null, GRsc = null;
  function groups() {
    if (typeof scene === "undefined" || !scene) return null; if (GRsc === scene) return GR;
    const of = new Int32Array(N()).fill(-1), ln = new Uint8Array(N()), kind = [], list = [];
    const take = (g, w) => { if (w && of[w.i] < 0) { of[w.i] = list.length - 1; g.push(w.i); } };
    const add = (sc) => { if (!sc) return; const k0 = sc.placement === "page" ? "b" : sc.placement === "ticker" ? "d" : sc.placement === "editorial" ? "w" : "u";
      if (sc.placement === "page") { let g = null; (sc.lines || []).forEach((L) => { if (!L.words.length) return; if (!g || L.para) { g = []; list.push(g); kind.push(k0); } else ln[L.words[0].i] = 1; L.words.forEach((w) => take(g, w)); }); }
      else (sc.phrases || []).forEach((ph) => { const g = []; list.push(g); kind.push(k0); (ph.lines && ph.lines.length ? ph.lines : [{ words: ph.words }]).forEach((L, m) => { if (m && L.words[0]) ln[L.words[0].i] = 1; L.words.forEach((w) => take(g, w)); }); });
      (sc.spans || []).forEach((x) => add(x.scene)); };
    add(scene); GR = { of, ln, kind, list }; GRsc = scene; return GR;
  }
  function wordHTML(I, set, k, G) {
    let cls = "xw"; const mk = MK(), th = mk ? thName(I.i) : null, hid = th && thHidden(th);
    if (mk) { if (I.rm) cls += " st"; else if (I.fx) cls += " cr"; if (I.b.added) cls += " ad"; if (I.fl) cls += " xfl"; if (I.un) cls += " un"; const ts = termSt(I.i); if (ts && ts.st === "s" && !I.rm) cls += " tsug"; if (I.moved) cls += " tm"; if (I.cut) cls += " cut"; }
    if (I.ed === "emph") cls += " em"; else if (I.ed === "quiet") cls += " qt";
    if (I.mark) cls += " mk-" + I.mark;
    if (TX.arrive.has(I.i) && prefs.arrive && !reduced) cls += " arr";
    if (TX.pin === I.i) cls += " ins";
    const g = G ? G.of[I.i] : -1; if (g >= 0) { const L = G.list[g]; cls += ` gu gk-${G.kind[g]}${L[0] === I.i ? " ga" : ""}${L[L.length - 1] === I.i ? " gz" : ""}`; }
    const sk = mk && SPI[I.i] != null ? SPI[I.i] : -1, sw = sk >= 0 ? lookPal(SPANS()[sk].look).pal.bg : null;
    if (sk >= 0) cls += " insp";
    const vars = [th && !hid ? `--c:${colOf(th)}` : "", th && !hid || TX.arrive.has(I.i) ? `--i:${k}` : "", sw ? `--sw:${sw}` : ""].filter(Boolean).join(";");
    const st = (th && !hid ? ` data-th="1"` : "") + (vars ? ` style="${vars}"` : "");
    const dot = mk && I.fx && !I.rm ? `<b class="crd" data-cr="${I.i}" contenteditable="false" aria-hidden="true"></b>` : "";
    return `<span class="${cls}" data-i="${I.i}"${st}>${esc(disp(I.i))}${dot}</span>`;
  }
  function blockHTML(B, set, G) {
    const out = [], vis = (i) => (!set || set.has(i)) && shows(i), ids = B.ids, mark = prefs.mark, mk = MK();
    let prev = null, n = 0;
    const PA = P.punctAdd || {};
    for (let j = 0; j < ids.length; j++) {
      const i = ids[j];
      if (!vis(i)) continue;
      const I = info(i), th = mk ? thName(i) : null, hid = !th || thHidden(th);
      const pth = prev != null && mk ? thName(prev) : null, nx = mk ? ids.slice(j + 1).find(vis) : null, nth = nx != null ? thName(nx) : null;
      const sk = mk ? SPI[i] : -1, psk = prev != null && mk ? SPI[prev] : -1, inS = sk >= 0 && psk === sk;
      if (prev != null) { const sameTh = !hid && pth === th, gl = glued(i), gin = G && G.of[i] >= 0 && G.of[i] === G.of[prev];
        const gc = gin ? ` gu gk-${G.kind[G.of[i]]}${G.ln[i] ? " gln" : ""}` : "";
        out.push(`<span class="sp${inS ? " insp" : ""}${gl ? " gl" : ""}${gc}" data-j="${i}"${sameTh && mark !== "bookend" ? ` data-th="1"` : ""} style="${sameTh && mark !== "bookend" ? `--c:${colOf(th)};` : ""}${inS ? `--sw:${lookPal(SPANS()[sk].look).pal.bg}` : ""}">${gl ? "" : " "}</span>`); }
      if (sk >= 0 && psk !== sk) { let q = i - 1; while (q >= 0 && !exists(q)) q--; if (q < 0 || SPI[q] !== sk) out.push(spanChip(SPANS()[sk], sk)); }
      let pre = "", post = "";
      if (!hid && mark === "bookend") { if (pth !== th) pre = `<i class="bk xs" contenteditable="false" style="--c:${colOf(th)}"></i>`; if (nth !== th) post = `<i class="bk xe" contenteditable="false" style="--c:${colOf(th)}"></i>`; }
      // punctuation: an added mark in ink, or a suggestion (faint) while suggestions are on
      const pa = PA[i], sg = !pa && pa !== "" && SUG && SUG[i];
      const pm = pa ? `<b class="pa" data-pa="${i}">${esc(pa)}</b>` : sg ? `<i class="pg" data-pg="${i}" contenteditable="false" data-tip="suggested\n\nA tap adds it.">${esc(sg)}</i>` : "";
      out.push(pre + wordHTML(I, set, n, G) + pm + post); prev = i; n++;
    }
    if (!n) return "";
    return `<div class="blk" data-b="${B.k}">${mk ? `<span class="bt" contenteditable="false" data-t="${B.s}" data-at="${B.ids[0]}" role="button" data-tip="play from here">${fmt(B.s)}</span>` : ""}${out.join("")}</div>`;
  }
  /* the words drawn, by index, for the text surface's arithmetic */
  let ELW = new Map(), ELP = new Map(), ELS = new Map(), RW = [], RWI = [];
  function renderLog() {
    if (!TX.open || !data) return;
    const box = $("#txc"), set = curSet(), parts = [], keep = EDIT ? TX.selWant || selModel() : null, focus = !!TX.selWant; TX.selWant = null;
    spanIndex(); SUG = prefs.punct ? suggest() : null; tvUI();
    tx.dataset.flow = prefs.flow === "para" ? "para" : "lines"; tx.dataset.markup = MK() ? "on" : "off";
    $("#txlogi").dataset.hl = prefs.hl; box.className = "mk-" + prefs.mark + (MK() ? " gm" : ""); if (EDIT) box.contentEditable = "true";
    tx.style.setProperty("--lfs", prefs.lfs + "px"); $("#txlogi").style.setProperty("--mw", prefs.mw + "ch");
    const G = groups();
    let blocks = 0;
    for (const B of BLK) {
      if (MK() && !set && B.before >= 4) { const a = B.s - B.before, cl = cutLen(a, B.s), sq = cl <= 0.3 && +P.squeeze ? VC.squeezeKeep(B.before) : 0;
        parts.push(`<div class="gap" contenteditable="false">pause · ${Math.round(B.before)} s${cl > 0.3 ? ` · ${cl.toFixed(1)} s cut` : sq ? ` · plays as ${sq.toFixed(1)} s` : ""}<button class="lnk gapx" type="button" data-a="${a}" data-b="${B.s}">${cl > 0.3 ? "keep it" : "cut to 0.4 s"}</button></div>`); }
      const html = blockHTML(B, set, G); if (html) { parts.push(html); blocks++; }
    }
    if (!blocks) parts.push(`<p class="empty" contenteditable="false">no words yet.</p>`);
    box.innerHTML = parts.join(""); TX.arrive.clear(); TX.lastNow = -1;
    ELW = new Map(); ELP = new Map(); RW = $$("#txc .xw"); RWI = RW.map((el) => { const i = +el.dataset.i; ELW.set(i, el); return i; });
    ELS = new Map(); $$("#txc .pa").forEach((el) => ELP.set(+el.dataset.pa, el)); $$("#txc .sp[data-j]").forEach((el) => ELS.set(+el.dataset.j, el)); GH.els = [];
    if (keep) setSel(keep, focus); else restoreSel();
    selDraw(); nowMark(true); keptUI(); allUI(); grLight();
    if (HOV.i >= 0) { HOV.el = ELW.get(HOV.i) || null; if (HOV.el) HOV.el.classList.add("hov"); }
  }
  /* clicks on the things in the text that are not text: a suggestion, a correction's dot, a pause, a paragraph's time. On a phone
     a tap on a word holds it and shows its row (the text is not editable there) */
  $("#txc").addEventListener("click", (e) => {
    const bt = e.target.closest(".bt"); if (bt) { playFrom(+bt.dataset.at); return; }
    const gx = e.target.closest(".gapx"); if (gx) { const a = +gx.dataset.a, b = +gx.dataset.b; if (cutLen(a, b) > 0.3) cutDrop(a, b, "pause kept"); else cutAdd(a + 0.2, b - 0.2, `pause cut · ${(b - a - 0.4).toFixed(1)} s`); return; }
    if (TXI.noClick && performance.now() - TXI.noClick < 400) return;
    const pg = e.target.closest(".pg"); if (pg) { const q = +pg.dataset.pg; punctSet(q, pg.textContent, `${markName(pg.textContent)} after “${info(q).text}”`); return; }
    const cr = e.target.closest(".crd"); if (cr) { openHist(+cr.dataset.cr); return; }
    if (EDIT) return;
    if (!getSelection().isCollapsed) return;
    const sp = e.target.closest(".xw"); if (sp) { const i = +sp.dataset.i; TX.tapAt = performance.now(); if (!$("#txsel").hidden && TX.held.length === 1 && TX.held[0] === i) closeSel(); else openSel([i], sp.getBoundingClientRect()); return; }
    closeSel();
  });

  // ---------- added words (P.adds): words written in where Claude heard none, from the timeline or the transcript. Each is a word
  // like Claude's, with its own place, time, marks and timing, so every word after it moves one place on, and whatever is kept by a
  // word's place (corrections and their history, emphasis, themes, marks, times, joins, punctuation, stretches) moves with it
  const AK = ["edits", "thEdits", "marks", "times", "breaks", "punctAdd"];
  const idsOf = (A) => VC.order(base0 ? base0.words.length : N(), A || {});
  /* every word's identity now, read from P.adds itself (not from `base`, which is only as fresh as the last applyFixes) */
  let IDC = { A: null, n: -1, ids: [] };
  const idsNow = () => { const n = base0 ? base0.words.length : N(); if (IDC.A !== P.adds || IDC.n !== n) IDC = { A: P.adds, n, ids: idsOf(P.adds) }; return IDC.ids; };
  const isAdd = (i) => { const x = idsNow()[i]; return !!x && x[0] === "a"; };
  /* `base` holds the words in the order P.adds gives: false between a change to P.adds and the applyFixes that follows it */
  const baseFresh = () => { const ids = idsNow(); if (!base || base.words.length !== ids.length) return false; for (let i = 0; i < ids.length; i++) { const w = base.words[i]; if ((w.added ? "a" + w.added : "b") !== (ids[i][0] === "a" ? ids[i] : "b")) return false; } return true; };
  /* the corrections by the word they belong to (Claude's words only): what must not change when words only move */
  const fixesById = () => { const ids = idsNow(), o = {}; for (const k in fixes) { const x = ids[+k]; if (x && x[0] === "b") o[x] = fixes[k]; } return o; };
  /* the place each word had under A takes under B (-1: gone) */
  function reorder(A, B) { const nw = idsOf(B), at = new Map(nw.map((x, k) => [x, k])); return idsOf(A).map((x) => (at.has(x) ? at.get(x) : -1)); }
  const sameOrder = (A, B) => A === B || idsOf(A).join() === idsOf(B).join();
  function remapObj(o, m) { const out = {}; for (const [k, v] of Object.entries(o || {})) { const i = +k; if (!Number.isInteger(i)) { out[k] = v; continue; } const j = i < m.length ? m[i] : -1; if (j >= 0) out[j] = v; } return out; }
  /* the key in P.adds of the added word at place i */
  function addKey(i) { const x = idsNow()[i]; if (!x || x[0] !== "a") return null; const id = x.slice(1); for (const k in P.adds || {}) if (String(P.adds[k].id != null ? P.adds[k].id : k) === id) return k; return null; }
  /* a place in the text after the words moved: a split word's letters go to the word they became part of (spl: old place ->
     [{a, b, to}]), a word gone gives its place to the next word kept */
  function mapPos(p, m, spl) {
    if (!p) return p; const i = p.i;
    if (spl && spl.has(i) && !p.m) { const L = spl.get(i), t = L.find((x) => p.o <= x.b) || L[L.length - 1]; return { i: t.to, o: clamp(p.o - t.a, 0, t.b - t.a) }; }
    if (m[i] >= 0) return Object.assign({}, p, { i: m[i] });
    for (let q = i + 1; q < m.length; q++) if (m[q] >= 0) return { i: m[q], o: 0 };
    for (let q = i - 1; q >= 0; q--) if (m[q] >= 0) return { i: m[q], o: 0 };
    return null;
  }
  const mapSel = (S, m, spl) => { if (!S) return S; const a = mapPos(S.a, m, spl), b = S.b ? mapPos(S.b, m, spl) : a; return a ? { a, b: b || a, c: S.c } : null; };
  /* what the page holds by place (the selection, the held words, the cursor for space) follows the words */
  function remapUi(m, spl) {
    const S = TX.selWant || (EDIT && document.activeElement === $("#txc") ? selModel() : null); if (S) TX.selWant = mapSel(S, m, spl);
    TX.arrive = new Set([...TX.arrive].map((i) => m[i]).filter((i) => i >= 0));
    TX.held = TX.held.map((i) => m[i]).filter((i) => i >= 0); if (TX.selS) TX.selS = mapSel(TX.selS, m, spl);
    if (TX.cue != null && TX.cue >= 0) TX.cue = m[TX.cue] >= 0 ? m[TX.cue] : -1;
    if (TX.pin >= 0) TX.pin = m[TX.pin] >= 0 ? m[TX.pin] : -1;
    if (HOV.i >= 0) { if (HOV.el) HOV.el.classList.remove("hov"); HOV.i = -1; HOV.el = null; }
  }
  /* the words with P.adds as B: everything kept by place moves with its word; returns the patch for P (already in P) */
  function reshape(B, spl) {
    const m = reorder(P.adds, B), out = {};
    fixes = remapObj(fixes, m); if (typeof fixLog === "object" && fixLog) fixLog = remapObj(fixLog, m);
    AK.forEach((k) => (out[k] = remapObj(P[k], m)));
    const ranges = (L) => (L || []).map((sp) => { let a = sp.a, b = sp.b; while (a <= b && !(m[a] >= 0)) a++; while (b >= a && !(m[b] >= 0)) b--; return a <= b ? Object.assign({}, sp, { a: m[a], b: m[b] }) : null; }).filter(Boolean);
    out.spans = ranges(P.spans); out.styles = ranges(P.styles);
    if (Array.isArray(P.sunHolds)) out.sunHolds = P.sunHolds.map((i) => m[i]).filter((i) => i >= 0);
    remapUi(m, spl);
    out.adds = B; P = Object.assign({}, P, out);
    return out;
  }
  const newAddId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  /* P.adds with new words in (list: [{i, side: -1 before | 1 after, items: [{w, s, e, ref}]}], i a place now; i = -1 with side 1:
     before every word) and the words at the places in `gone` taken out; at: ref -> the new word's place */
  function withAdds(list, gone) {
    const ids = idsOf(P.adds), byId = new Map(), pre = new Map(), post = new Map(), refs = new Map();
    Object.values(P.adds || {}).forEach((a) => byId.set("a" + a.id, a));
    (list || []).forEach(({ i, side, items }) => { const M = side < 0 ? pre : post, L = M.get(i) || [];
      items.forEach((it) => { const a = { id: newAddId(), w: String(it.w).trim(), s: Math.round(it.s * 1000) / 1000, e: Math.round(Math.max(it.e, it.s + TMIN) * 1000) / 1000 }, x = "a" + a.id; byId.set(x, a); L.push(x); if (it.ref != null) refs.set(x, it.ref); });
      M.set(i, L); });
    const nw = [...(post.get(-1) || [])]; ids.forEach((x, k) => { if (gone && gone.has(k)) return; nw.push(...(pre.get(k) || []), x, ...(post.get(k) || [])); });
    const B = {}, at = new Map(); nw.forEach((x, k) => { if (x[0] !== "a") return; B[k] = byId.get(x); if (refs.has(x)) at.set(refs.get(x), k); });
    return { B, at };
  }
  /* a word's time set by the studio: an added word's own, else P.times (the caller puts `times` into P afterwards) */
  function setTime(i, se, times) {
    const k = addKey(i), v = [Math.round(se[0] * 1000) / 1000, Math.round(se[1] * 1000) / 1000];
    if (k == null) { times[i] = v; return; }
    P = Object.assign({}, P, { adds: Object.assign({}, P.adds, { [k]: Object.assign({}, P.adds[k], { s: v[0], e: v[1] }) }) }); delete times[i];
  }
  /* new words' times: shared out over [a, b] by their letters */
  const wlen0 = (t) => Math.max(1, String(t).replace(/[^\p{L}\p{N}]/gu, "").length) + 1;
  function spread(a, b, toks) { const w = toks.map(wlen0), sum = w.reduce((x, y) => x + y, 0) || 1; let t = a; return toks.map((_, k) => { const s0 = t; t += (b - a) * w[k] / sum; return [s0, t]; }); }
  /* where new words go beside word i: into the pause on their side when it holds 0.25 s or more (onto the sound in it, else next to
     the word), else they share the word's own time by their letters. self: the word's text; returns {self: [s, e] | null, pre, post} */
  function placeAround(i, pre, post, self) {
    const [s, e] = WT(i), out = { self: null, pre: [], post: [] }; let sPre = false, sPost = false;
    if (post.length) {
      const nx = i + 1 < N() ? WT(i + 1)[0] : Math.min(DUR() || e + 2, e + 2), g = nx - e;
      if (g >= 0.25) { const v = voiced(e + 0.02, nx - 0.02); let a = e + 0.03, b = Math.min(nx - 0.03, a + 0.32 * post.length);
        if (v.length) { a = Math.max(e + 0.01, v[0][0]); b = Math.min(nx - 0.01, Math.max(v[v.length - 1][1], a + 0.08 * post.length), a + 0.45 * post.length); }
        out.post = spread(a, b, post); } else sPost = true;
    }
    if (pre.length) {
      const pv = i > 0 ? WT(i - 1)[1] : Math.max(0, s - 2), g = s - pv;
      if (g >= 0.25) { const v = voiced(pv + 0.02, s - 0.02); let b = s - 0.03, a = Math.max(pv + 0.03, b - 0.32 * pre.length);
        if (v.length) { b = Math.min(s - 0.01, v[v.length - 1][1]); a = Math.max(pv + 0.01, Math.min(v[0][0], b - 0.08 * pre.length), b - 0.45 * pre.length); }
        out.pre = spread(a, b, pre); } else sPre = true;
    }
    if (sPre || sPost) {
      const toks = [...(sPre ? pre : []), self, ...(sPost ? post : [])], T = spread(s, e, toks), k0 = sPre ? pre.length : 0;
      if (sPre) out.pre = T.slice(0, k0); out.self = T[k0]; if (sPost) out.post = T.slice(k0 + 1);
    }
    return out;
  }
  /* after an edit: an added word struck goes (it was never said); a correction to an added word becomes its text; a word written as
     several (a space typed in it) becomes several words, the one Claude heard (else the first) keeping its place, the others added
     beside it. Returns the patch for P, or null when nothing changed */
  function tidy() {
    /* The words may just have moved (an edit that added words): `base` is brought up to date first, so every place read below is
       the word that is there now. On 17 Dec 2026 a stale `base` here put corrections into the added words after them. */
    if (!baseFresh()) applyFixes();
    const keep = { P, fixes: Object.assign({}, fixes), fixLog: typeof fixLog === "object" && fixLog ? Object.assign({}, fixLog) : fixLog }, g0 = fixesById();
    const out = tidy0();
    /* the check: tidying may fold a correction into an added word, strike an added word or split a word written as several; it never
       changes the correction of one of Claude's words otherwise. If it would, nothing it did is kept. */
    const g1 = fixesById(), bad = [...new Set([...Object.keys(g0), ...Object.keys(g1)])].filter((x) => g0[x] !== g1[x] && !(typeof g0[x] === "string" && /\s/.test(g0[x].trim())));
    if (bad.length) {
      console.error("transcript: tidy would have moved corrections off their words; kept as they were", bad.slice(0, 12));
      P = keep.P; fixes = keep.fixes; if (typeof fixLog === "object") fixLog = keep.fixLog; applyFixes();
      toast(`${plural(bad.length, "correction")} would have moved off ${bad.length === 1 ? "its word" : "their words"}: left as they were`, 6000);
      return null;
    }
    return out;
  }
  function tidy0() {
    const gone = new Set(), list = [], spl = new Map(), times = Object.assign({}, P.times || {}); let ch = false;
    for (let i = 0; i < N(); i++) {
      const ad = isAdd(i);
      if (ad && fixes[i] === "") { gone.add(i); continue; }
      if (ad && i in fixes) { fixOf(i, fixes[i]); ch = true; }
      const k = ad ? addKey(i) : null, t = ad ? (k != null ? P.adds[k].w : "") : fixes[i];
      if (!t || !/\s/.test(t.trim())) continue;
      const T = t.trim().split(/\s+/), o = ad ? null : base.words[i].w.trim(); let j = o != null ? T.indexOf(o) : -1; if (j < 0) j = 0;
      const pre = T.slice(0, j), post = T.slice(j + 1), pl = placeAround(i, pre, post, T[j]);
      fixOf(i, T[j]); if (pl.self) setTime(i, pl.self, times);
      const offs = []; let at = 0; T.forEach((x) => { offs.push([at, at + x.length]); at += x.length + 1; });
      const refs = T.map((x, q) => (q === j ? null : `${i}:${q}`));
      if (pre.length) list.push({ i, side: -1, items: pre.map((w, q) => ({ w, s: pl.pre[q][0], e: pl.pre[q][1], ref: refs[q] })) });
      if (post.length) list.push({ i, side: 1, items: post.map((w, q) => ({ w, s: pl.post[q][0], e: pl.post[q][1], ref: refs[j + 1 + q] })) });
      spl.set(i, T.map((x, q) => ({ a: offs[q][0], b: offs[q][1], q, ref: refs[q] })));
    }
    if (!gone.size && !list.length) return ch ? {} : null;
    P = Object.assign({}, P, { times });
    const r = withAdds(list, gone), m = reorder(P.adds, r.B);
    spl.forEach((L, i) => L.forEach((x) => (x.to = x.ref == null ? m[i] : r.at.get(x.ref))));
    const patch = reshape(r.B, spl); r.at.forEach((k) => TX.arrive.add(k));
    return patch;
  }
  /* new words heard between t0 and t1 (the timeline's selection): in their place by time, sharing the stretch by their letters; the
     words on either side give way down to 40 ms. Returns the new words' places */
  function addAt(t0, t1, text) {
    const toks = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean); if (!toks.length) return null;
    t0 = Math.max(0, t0); if (t1 - t0 < TMIN * toks.length) t1 = t0 + TMIN * toks.length;
    const mid = (t0 + t1) / 2; let k = 0; while (k < N() && (WT(k)[0] + WT(k)[1]) / 2 < mid) k++;
    const tm = spread(t0, t1, toks), prev = k - 1, next = k < N() ? k : -1; let got = null;
    act(`added · “${toks.join(" ")}”`, () => {
      const times = Object.assign({}, P.times || {});
      if (prev >= 0) { const [s, e] = WT(prev); if (e > t0) setTime(prev, [s, Math.max(s + TMIN, Math.min(e, t0))], times); }
      if (next >= 0) { const [s, e] = WT(next); if (s < t1) setTime(next, [Math.min(e - TMIN, Math.max(s, t1)), e], times); }
      P = Object.assign({}, P, { times });
      const r = withAdds([{ i: next >= 0 ? next : N() - 1, side: next >= 0 ? -1 : 1, items: toks.map((w, q) => ({ w, s: tm[q][0], e: tm[q][1], ref: q })) }]);
      const patch = reshape(r.B); got = toks.map((_, q) => r.at.get(q)); got.forEach((q) => TX.arrive.add(q)); return patch;
    });
    return got;
  }
  /* a letter typed after a held space (shift and space at a word's end): a new word after word i, the cursor in it; the letters
     typed after it go into it, and the whole run is one step */
  function addWord(i, s) {
    s = String(s).trim(); if (!s) return; spClear(false);
    { const id = idsOf(P.adds)[i]; tsEnd(); i = idsOf(P.adds).indexOf(id); if (i < 0) return; }
    const before = snap(), pl = placeAround(i, [], [s], txt(i)), times = Object.assign({}, P.times || {});
    if (pl.self) setTime(i, pl.self, times); P = Object.assign({}, P, { times });
    const r = withAdds([{ i, side: 1, items: [{ w: s, s: pl.post[0][0], e: pl.post[0][1], ref: 0 }] }]), k = r.at.get(0);
    TX.selWant = null; const patch = reshape(r.B); TX.arrive.add(k);
    applyFixes(); setP(patch, false); saveEdits();
    { const L0 = TX.past[TX.past.length - 1]; if (L0 && L0.key === "type:" + k) L0.key += "~"; }
    undoStep(`added · “${s}”`, before, snap(), "type:" + k);
    TX.ts = { i: k, v0: "", same: [], f0: Object.assign({}, fixes), A0: P.adds, add: { from: i, share: !!pl.self } };
    TX.selWant = { a: { i: k, o: s.length }, b: { i: k, o: s.length }, c: true }; renderAll(); allUI();
    clearTimeout(TX.tyT); TX.tyT = setTimeout(() => { if (TX.ts) { renderAll(); changed(); } }, 900);
  }
  /* the state of a history entry back in place without a step of its own (typing over a selection again, a new word typed away):
     the words added or taken out since go with it, and the history of corrections follows */
  function backTo(o) {
    const B = (o.P && o.P.adds) || {};
    if (!sameOrder(P.adds, B)) { const m = reorder(P.adds, B); if (typeof fixLog === "object" && fixLog) fixLog = remapObj(fixLog, m); remapUi(m); }
    fixes = o.fixes; GL = o.GL; if (o.TH) TH = o.TH; P = o.P; applyFixes(); setP({}, false);
  }
  /* a word just added and typed away again (backspace): as if it had never been, the cursor back at the end of the word before
     with its space held */
  function unAdd() {
    const T = TX.ts, E = TX.past[TX.past.length - 1]; if (!T || !T.add || !E || E.key !== "type:" + T.i) return false;
    TX.ts = null; clearTimeout(TX.tyT); TX.past.pop(); const f = T.add.from;
    TX.selWant = null; backTo(JSON.parse(E.before)); saveEdits(); undoUI();
    TX.selWant = { a: { i: f, o: wlen(f) }, b: { i: f, o: wlen(f) }, c: true }; renderAll(); changed(); padSpace(f);
    return true;
  }
  /* the end of a run of typing: a new word that shares the time of the word before it shares it by the letters as typed, and a
     word written as several becomes several (tidy); both go into the run's own step */
  function settle(T) {
    const before = snap(); let ch = false;
    if (T.add && T.add.share && exists(T.i) && exists(T.add.from) && T.add.from < T.i) {
      const f = T.add.from, sp = spread(WT(f)[0], WT(T.i)[1], [txt(f), txt(T.i)]), times = Object.assign({}, P.times || {});
      setTime(f, sp[0], times); setTime(T.i, sp[1], times); P = Object.assign({}, P, { times }); ch = true;
    }
    const t = tidy(); if (!t && !ch) return;
    applyFixes(); setP(t || {}, false); saveEdits();
    const E = TX.past[TX.past.length - 1]; if (E && E.key === "type:" + T.i) { E.after = snap(); E.at = Date.now(); } else undoStep("words apart", before, snap());
    renderAll(); changed();
  }

  // ---------- doing things: every edit goes through act(), so undo and redo cover corrections, emphasis, themes and marks alike
  const snap = () => { pvEnd(); return JSON.stringify({ fixes, GL, P, TH }); };
  function put(s) {
    const o = JSON.parse(s), f0 = Object.assign({}, fixes), A0 = P.adds, B = (o.P && o.P.adds) || {};
    if (!sameOrder(A0, B)) { const m = reorder(A0, B); if (typeof fixLog === "object" && fixLog) fixLog = remapObj(fixLog, m); remapUi(m); }
    P = Object.assign({}, P, { adds: B }); fixes = o.fixes; GL = o.GL; if (o.TH) { TH = o.TH; if (typeof syncThumb === "function") syncThumb(); }
    applyFixes(); logFixes(f0, A0); setP(o.P, false); saveEdits();
    renderAll(); ctlSync(); changed(); whenBuilt(() => { themeCols(); renderAll(); picSoon(); if (typeof renderWords === "function") renderWords(); });
  }
  /* a change to the look (a card, an option, a slider): undoable like any edit; a slider's drag is one step */
  function look(patch, label, key) {
    patch = boxFold(patch); if (LAND_KEYS.some((k) => k in patch)) landPing();
    tsEnd(); const before = snap(), n = scopeIds().length, pp = scoped(patch);
    setP(pp, false); undoStep(n && pp !== patch ? `${label} · ${plural(n, "word")}` : label, before, snap(), key && n ? key + ":sel" : key);
  }
  function undoStep(label, before, after, key) {
    if (after === before) return;
    const last = TX.past[TX.past.length - 1];
    if (key && last && last.key === key && Date.now() - last.at < 2500) { last.after = after; last.at = Date.now(); last.label = label; }
    else { TX.past.push({ label, before, after, key, at: Date.now() }); if (TX.past.length > 300) TX.past.shift(); if (!key) toast(label); }
    TX.fut = []; undoUI(); ctlSync(); changed(); whenBuilt(picSoon); whenBuilt(landSync);
  }
  /* the thumbnail's controls (its own panel) step through the same history */
  if (typeof setT === "function") { const setT0 = setT; setT = function (patch, lk) { const before = snap(); setT0(patch, lk, false); undoStep("thumbnail", before, snap(), "thumb:" + Object.keys(Object.assign({}, patch || {}, lk || {})).join(",")); }; }
  /* every word whose text changed (a correction, a strike, a retype, an undo) adds what it became to its history, kept with the
     edits (fixLog: {index: [[text, ms], ...]}, "" = struck); what Claude heard is the word's first version, from the captions */
  function logFixes(f0, A0) {
    if (typeof fixLog !== "object" || !fixLog) return;
    if (A0 && !sameOrder(A0, P.adds)) f0 = remapObj(f0, reorder(A0, P.adds));  // words added or taken out since: f0 follows them
    const now = Date.now(), seen = new Set([...Object.keys(f0), ...Object.keys(fixes)]);
    for (const k of seen) {
      if (!base.words[k] || isAdd(+k)) continue;  // an added word has no history of its own
      const a = k in f0 ? f0[k] : null, b = k in fixes ? fixes[k] : null; if (a === b) continue;
      const L = fixLog[k] || (fixLog[k] = []), t = b == null ? base.words[k].w.trim() : b;
      if (!L.length && a != null) L.push([a, now - 1]);  // a correction from before the history was kept
      if (!L.length || L[L.length - 1][0] !== t) L.push([t, now]); if (L.length > 12) L.splice(0, L.length - 12);
    }
  }
  function act(label, fn) {
    tsEnd(); const before = snap(), f0 = Object.assign({}, fixes), A0 = P.adds; const patch = fn() || {};
    P = Object.assign({}, P, patch); const t = tidy() || {};
    applyFixes(); if (!TX.nolog) logFixes(f0, A0); setP(t, false); saveEdits();
    const after = snap(); if (after === before) return;
    TX.past.push({ label, before, after }); if (TX.past.length > 300) TX.past.shift(); TX.fut = []; undoUI(); if (!TX.quiet) toast(label);
    renderAll(); changed(); whenBuilt(() => { themeCols(); renderAll(); if (typeof renderWords === "function") renderWords(); });
  }
  function undo() { tsEnd(); pvEnd(); const x = TX.past.pop(); if (!x) { toast("nothing to undo"); return; } put(x.before); TX.fut.push(x); undoUI(); toast("undone · " + x.label); }
  function redo() { tsEnd(); pvEnd(); const x = TX.fut.pop(); if (!x) return; put(x.after); TX.past.push(x); undoUI(); toast("redone · " + x.label); }
  function undoUI() { const u = $("#txundo"), r = $("#txredo"); u.disabled = !TX.past.length; r.disabled = !TX.fut.length; u.dataset.tip = TX.past.length ? `undo · ⌘Z\n\n${TX.past[TX.past.length - 1].label}` : "undo · ⌘Z\n\nNothing to undo yet."; r.dataset.tip = TX.fut.length ? `redo · ⇧⌘Z\n\n${TX.fut[TX.fut.length - 1].label}` : "redo · ⇧⌘Z"; }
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
    const more = /\s/.test(v) ? v.split(" ").filter((t) => t !== I.orig).join(" ") : "";
    act(more ? `added · ${more}${where}` : v ? `corrected · ${v}${where}` : `struck · ${I.orig}${where}`, () => { ids.forEach((q) => { fixOf(q, v); TX.arrive.add(q); }); });
    return true;
  }
  /* the other words written with exactly the same characters as this one (struck words left out) */
  function sameAs(i) { const t = info(i).text, out = []; if (!t) return out; for (let q = 0; q < N(); q++) { if (q === i || !exists(q)) continue; const Q = info(q); if (!Q.rm && Q.text === t) out.push(q); } return out; }
  function retype(ids, v) {  // a stretch, retyped: the words take the new ones in order; extra new words join the last, missing ones are struck
    const toks = String(v || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean), ws = ids.filter((i) => !info(i).fl || i in fixes);
    if (!ws.length) return;
    act(`retyped · ${plural(ws.length, "word")}`, () => {
      ws.forEach((i, k) => { const t = k < ws.length - 1 ? toks[k] : toks.slice(k).join(" "); fixOf(i, t || ""); TX.arrive.add(i); });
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
    if (HOV.el) HOV.el.classList.remove("hov"); HOV.el = i >= 0 ? ELW.get(i) || null : null; if (HOV.el) HOV.el.classList.add("hov");
    hoverPic(); if (TXI.timeline && TXI.timeline.hover) TXI.timeline.hover(i); grWant(i);
  }
  /* echo: the words that share the word's screen in the captions light together (after a short rest; they go a little faster) */
  const GH = { g: -1, t: 0, els: [] };
  function grWant(i) { const G = groups(), g = i >= 0 && G ? G.of[i] : -1; clearTimeout(GH.t); if (g === GH.g) return; GH.t = setTimeout(() => { GH.g = g; grLight(); }, g >= 0 ? 110 : 70); }
  function grLight() {
    GH.els.forEach((e) => e.classList.remove("gh")); GH.els = []; const G = groups(), L = G && GH.g >= 0 ? G.list[GH.g] : null; if (!L) return;
    L.forEach((i, k) => { const w = ELW.get(i); if (w) { w.classList.add("gh"); GH.els.push(w); } const sp = k ? ELS.get(i) : null; if (sp && sp.classList.contains("gu")) { sp.classList.add("gh"); GH.els.push(sp); } });
  }
  function hoverPic() {
    if (!hovBox) return; const sc = typeof compare !== "undefined" && compare && plainScene ? plainScene : scene;
    const b = HOV.i >= 0 && !thumbOn && sc ? (boxes || []).find((x) => x.i === HOV.i) : null; if (!b) { hovBox.hidden = true; return; }
    const px = 4, L = ((b.x - px) / sc.W) * 100, T = ((b.y - px) / sc.H) * 100;
    Object.assign(hovBox.style, { left: L + "%", top: T + "%", width: ((b.w + px * 2) / sc.W) * 100 + "%", height: ((b.h + px * 2) / sc.H) * 100 + "%" }); hovBox.hidden = false;
  }
  $("#txc").addEventListener("pointerover", (e) => { if (e.pointerType === "touch") return; const t = e.target.closest ? e.target : null, w = t && t.closest(".xw"); if (!w && t && t.closest(".sp,.pa,.bk")) return; hover(w ? +w.dataset.i : -1); });
  $("#txc").addEventListener("pointerleave", () => hover(-1));
  { const st = document.getElementById("stage"); if (st) {
    st.addEventListener("pointermove", (e) => { if (e.pointerType === "touch" || thumbOn || !scene || e.target===LAND.canvas) return; const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * scene.W, y = ((e.clientY - r.top) / r.height) * scene.H;
      const hit = (boxes || []).find((b) => x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y && y <= b.y + b.h); hover(hit ? hit.i : -1); st.style.cursor = hit && au.paused ? "pointer" : ""; });
    st.addEventListener("pointerleave", () => { hover(-1); st.style.cursor = ""; }); } }

  // ---------- Sunset: the evening a paragraph at a time. On the Sunset ground the hour follows playback; the arrows at the picture's
  // edges (and [ ]) go to the previous or next paragraph of the prose layout, with a turn of flames between (playback holds while
  // the flames close, and goes on as they open). The label over the picture names the hour and the paragraph. The pointer's
  // movement over the picture is wind in the grass and the mist.
  const SUNON = () => !!(window.SUN && P && +P.sun);
  let PARAS = null, PARAI = null; TXI.hooks.push(() => { PARAS = null; PARAI = null; });
  function paraStarts() {
    if (PARAS) return PARAS; if (typeof base === "undefined" || !base || !data) return []; const keep = [BLK, BLKOF], fl = prefs.flow; prefs.flow = "para";
    try { makeBlocks(); PARAS = BLK.map((b) => b.s); PARAI = BLK.map((b) => b.ids[0]); } finally { prefs.flow = fl; BLK = keep[0]; BLKOF = keep[1]; }
    return PARAS;
  }
  const paraFirst = () => { paraStarts(); return PARAI || []; };   // the word that starts each paragraph
  // ---------- holds: paragraphs that wait (P.sunHolds: "all", or the words that start them). Playback stops just before a held
  // paragraph and the picture says so; the next press of play (the button, space, a tap on the picture, the arrow) goes on, through
  // a turn of flames on the Sunset ground. A render cannot wait, so a video plays straight through.
  const HOLD = { wait: -1, passed: -1, at: 0, last: -1 };
  const holdAll = () => P.sunHolds === "all";
  function holdsOn() { if (!SUNON()) return []; const W = paraFirst(); if (holdAll()) return W.map((_, k) => k).filter((k) => k > 0); const S = new Set(Array.isArray(P.sunHolds) ? P.sunHolds : []); return W.map((i, k) => (k > 0 && S.has(i) ? k : -1)).filter((k) => k > 0); }
  const holdT = (k) => { const A = paraStarts(); return Math.max(0, A[k] - 0.3); };
  function holdWatch() {
    requestAnimationFrame(holdWatch);
    const t = au.currentTime || 0, l = HOLD.last; HOLD.last = t;
    if (au.paused || HOLD.wait >= 0 || l < 0 || t < l || t - l > 1) return;   // only playback running forward: a seek never holds
    for (const k of holdsOn()) { const ht = holdT(k); if (l < ht && t >= ht && HOLD.passed !== k) { holdAt(k, ht); return; } }
  }
  function holdAt(k, ht) { au.pause(); HOLD.wait = k; HOLD.at = ht; if (Math.abs((au.currentTime || 0) - ht) > 0.05) au.currentTime = ht; sunLabel(true); if (sunUI) sunUI.st.classList.add("xheld"); }
  function holdGo() {
    const k = HOLD.wait; if (k < 0) return; HOLD.wait = -1; HOLD.passed = k; if (sunUI) sunUI.st.classList.remove("xheld");
    if (SUNON() && SUN.ok()) { SUN.turn(); clearTimeout(sunHold); sunHold = setTimeout(() => au.play().catch(() => {}), 1250); } else au.play().catch(() => {});
  }
  // any way of pressing play while a paragraph waits goes on through the turn
  au.addEventListener("play", () => { if (HOLD.wait >= 0) { au.pause(); holdGo(); } });
  au.addEventListener("seeked", () => { if (HOLD.wait >= 0 && Math.abs((au.currentTime || 0) - HOLD.at) > 0.2) { HOLD.wait = -1; if (sunUI) sunUI.st.classList.remove("xheld"); } HOLD.last = au.currentTime || 0; if (HOLD.passed >= 0 && Math.abs((au.currentTime || 0) - holdT(HOLD.passed)) > 0.5) HOLD.passed = -1; });
  requestAnimationFrame(holdWatch);
  const paraAt = (t) => { const A = paraStarts(); let k = -1; for (let j = 0; j < A.length; j++) { if (A[j] <= t + 0.4) k = j; else break; } return k; };
  let sunHold = 0;
  function paraStep(d) {
    const A = paraStarts(); if (!A.length) return; const t = au.currentTime || 0, k = Math.max(0, paraAt(t));  // before the first word counts as the first paragraph
    let j = d > 0 ? k + 1 : k >= 0 && t - A[k] > 2.5 ? k : k - 1; j = clamp(j, 0, A.length - 1);
    if (d > 0 && j <= k) { toast("the last paragraph"); return; }
    if (d > 0 && HOLD.wait >= 0) { holdGo(); return; }   // a paragraph waiting: the arrow goes on into it
    const go = () => { seek(Math.max(0, A[j] - 0.35)); HOLD.passed = j; sunLabel(true); };
    if (SUNON() && SUN.ok()) { const was = !au.paused; SUN.turn(); if (was) au.pause(); clearTimeout(sunHold);
      sunHold = setTimeout(() => { go(); if (was) au.play().catch(() => {}); }, 1250); }   // the new paragraph comes up as the flames open
    else go();
  }
  const sunUI = (() => { const st = document.getElementById("stage"); if (!st) return null;
    const arrow = (d) => { const b = h("button", { type: "button", class: "xpara " + (d < 0 ? "pv" : "nx"), "aria-label": d < 0 ? "previous paragraph" : "next paragraph",
      "data-tip": d < 0 ? "previous paragraph\n\nBack a paragraph, with a turn of flames. [ also does this." : "next paragraph\n\nOn to the next paragraph, and further into the evening. ] also does this." });
      b.innerHTML = `<svg width="14" height="22" viewBox="0 0 14 22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="${d < 0 ? "M10 3L3 11l7 8" : "M4 3l7 8-7 8"}"/></svg>`;
      b.addEventListener("click", (e) => { e.stopPropagation(); paraStep(d); }); for (const ev of ["pointerdown", "pointerup"]) b.addEventListener(ev, (e) => e.stopPropagation()); return b; };  // a press here is not a tap on the picture (play, pause, a word)
    const pv = arrow(-1), nx = arrow(1), lab = h("span", { class: "xhour", "aria-live": "polite" }); st.append(pv, nx, lab);
    st.addEventListener("pointermove", (e) => {
      if (!SUNON() || thumbOn || !e.isPrimary || e.target===LAND.canvas) return;
      const r = st.getBoundingClientRect();
      if (r.width && r.height) SUN.stir((e.clientX-r.left)/r.width, (e.clientY-r.top)/r.height, +P.sun === 3);
    });
    for (const event of ["pointerleave", "pointercancel"]) st.addEventListener(event, () => SUN.leave?.());
    return { st, pv, nx, lab }; })();
  function sunLabel(wake) {
    if (!sunUI) return; const on = SUNON() && !thumbOn; sunUI.st.classList.toggle("xsun", on); if (!on) return;
    const A = paraStarts(), t = au.currentTime || 0, k = Math.max(0, paraAt(t)), u = scene ? SUN.pictureHour(scene, t) : 0;
    const phase = +P.sun >= 2 ? SUN.desertPhases[SUN.phaseIndex(u)] : SUN.phaseOf(u);
    const txt = HOLD.wait >= 0 ? `${phase} · ¶ ${HOLD.wait + 1} waits · tap to go on` : `${phase} · ¶ ${k + 1} of ${A.length}`; if (sunUI.lab.textContent !== txt) sunUI.lab.textContent = txt;
    sunUI.pv.disabled = k <= 0 && t - (A[0] || 0) <= 2.5; sunUI.nx.disabled = k >= A.length - 1 && HOLD.wait < 0;
    if (wake) { sunUI.st.classList.add("xwake"); clearTimeout(sunLabel.t); sunLabel.t = setTimeout(() => sunUI.st.classList.remove("xwake"), 2200); }
  }
  if (sunUI) { au.addEventListener("timeupdate", () => sunLabel(false)); au.addEventListener("seeked", () => sunLabel(false)); TXI.hooks.push(() => sunLabel(false)); setInterval(() => sunLabel(false), 600); }
  TXI.paraStarts = paraStarts; TXI.paraStep = paraStep; TXI.paraFirst = paraFirst; TXI.holdsOn = holdsOn; TXI.hold = HOLD;


  // ---------- the text surface. On a computer the transcript is one editable text (contenteditable). Every edit is read from the
  // browser's input events (beforeinput) and applied to the words, never left in the page: typing corrects the word at the
  // cursor; a selection typed over takes the new words in order (words that stay the same keep their timing, new ones share the
  // time of what they replaced); delete strikes; a mark typed at the end of a word follows it (P.punctAdd); enter starts a new
  // line (a new caption) and backspace at the start of a word joins (line → space → no space). Space plays and pauses; shift and
  // space types a space. On a phone the words stay taps: a tap holds the word and shows its row.
  const EDIT = !touch;
  const MARKS = [[",", "comma"], [".", "full stop"], ["?", "question mark"], ["…", "trailing off"], ["—", "dash"], ["-", "hyphen", "joins the next word with no space"]];
  const markName = (m) => (MARKS.find((x) => x[0] === m) || [m, m === ";" ? "semicolon" : m === ":" ? "colon" : m === "!" ? "exclamation" : "mark"])[1];
  const PUNCT = /^[,.;:?!…—–-]$/;
  const txt = (i) => { const I = info(i); return I.text || I.orig; };  // a word as written (the text shows it with a capital after an added full stop)
  const wlen = (i) => txt(i).length;
  const live = (i) => fixes[i] !== "";
  const lb = (a, x) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; };
  const nextR = (i) => { const k = lb(RWI, i + 1); return k < RWI.length ? RWI[k] : -1; };  // the next word drawn in the text
  const prevR = (i) => { const k = lb(RWI, i) - 1; return k >= 0 ? RWI[k] : -1; };
  /* a place in the text: word i, o characters into it; m: after the mark added after it */
  const cmp = (p, q) => p.i - q.i || p.o - q.o || (p.m ? 1 : 0) - (q.m ? 1 : 0);
  const keyOf = (S) => (S ? `${S.a.i}.${S.a.o}${S.a.m ? "m" : ""}-${S.b.i}.${S.b.o}${S.b.m ? "m" : ""}` : "");
  const endOf = (i) => (ELP.has(i) ? { i, o: wlen(i), m: true } : { i, o: wlen(i) });
  function posAt(node, off) {
    const box = $("#txc"); if (!node || !box.contains(node)) return null;
    const el = node.nodeType === 1 ? node : node.parentElement;
    const w = el.closest(".xw");
    if (w && box.contains(w)) { const i = +w.dataset.i, r = document.createRange(); r.setStart(w, 0); try { r.setEnd(node, off); } catch (e) { return { i, o: 0 }; } return { i, o: clamp(r.toString().length, 0, wlen(i)) }; }
    const pa = el.closest(".pa");
    if (pa) { const q = +pa.dataset.pa, at0 = node === pa ? off === 0 : off === 0; return at0 ? { i: q, o: wlen(q) } : { i: q, o: wlen(q), m: true }; }
    const sp = el.closest(".sp[data-j]");
    if (sp) { const j = +sp.dataset.j, after = sp.textContent.length > 0 && (node === sp ? off >= sp.childNodes.length : off >= node.length);
      if (after) return { i: j, o: 0 };
      for (let q = sp.previousSibling; q; q = q.previousSibling) { if (q.nodeType !== 1) continue; if (q.classList.contains("pa")) return endOf(+q.dataset.pa); if (q.classList.contains("xw")) return endOf(+q.dataset.i); if (q.classList.contains("sp")) break; }
      return { i: j, o: 0 }; }
    return nearPos(node, off);
  }
  /* a place between things that cannot hold the cursor (a paragraph's edge, a chip, a time): the end of the word before it in the
     same paragraph, else the start of the next word */
  function nearPos(node, off) {
    if (!RW.length) return null; const r = document.createRange(); try { r.setStart(node, off); } catch (e) { return null; }
    let lo = 0, hi = RW.length; while (lo < hi) { const m = (lo + hi) >> 1; if (r.comparePoint(RW[m], 0) < 0) lo = m + 1; else hi = m; }
    const nx = RW[lo], pv = RW[lo - 1], el = node.nodeType === 1 ? node : node.parentElement, blk = el && el.closest && el.closest(".blk");
    if (pv && (!nx || (blk && pv.closest(".blk") === blk))) return endOf(+pv.dataset.i);
    return nx ? { i: +nx.dataset.i, o: 0 } : null;
  }
  function domAt(p) {
    let i = p.i, w = ELW.get(i), o = p.o, m = p.m;
    if (!w) { const n = nextR(i), q = n >= 0 ? n : prevR(i); if (q < 0) return null; i = q; w = ELW.get(q); o = n >= 0 ? 0 : wlen(q); m = false; }
    if (m) { const pa = ELP.get(i); if (pa && pa.firstChild) return [pa.firstChild, pa.firstChild.length]; }
    const t = w.firstChild && w.firstChild.nodeType === 3 ? w.firstChild : null; if (!t) return [w, 0];
    return [t, clamp(o, 0, t.length)];
  }
  function selModel() {
    const s = getSelection(); if (!s.rangeCount) return null; const r = s.getRangeAt(0), box = $("#txc");
    if (!box.contains(r.startContainer) || !box.contains(r.endContainer)) return null;
    const a = posAt(r.startContainer, r.startOffset); if (!a) return null; if (r.collapsed) return { a, b: a, c: true };
    const b = posAt(r.endContainer, r.endOffset); if (!b) return null;
    return cmp(a, b) >= 0 ? { a, b: a, c: true } : { a, b, c: false };
  }
  function setSel(S, focus) {
    if (!EDIT || !S) return; const a = domAt(S.a), b = S.c ? a : domAt(S.b); if (!a || !b) return; const box = $("#txc");
    if (focus && document.activeElement !== box) box.focus({ preventScroll: true });
    TX.selKey = keyOf(S.c ? { a: S.a, b: S.a } : S);
    try { getSelection().setBaseAndExtent(a[0], a[1], b[0], b[1]); } catch (e) {}
    if (S.c && TX.selS && !$("#txsel").hidden) closeSel();  // the selection typed over or struck: its row goes with it
  }
  const caretTo = (i, o, focus = true) => setSel({ a: { i, o }, b: { i, o }, c: true }, focus);
  /* the cursor after a word (after its mark), as at the end of a correction */
  function wordCaret(i) { if (!exists(i)) return; closeHist(); if (!$("#txsel").hidden) closeSel(); if (!EDIT) return; toView(i); setSel({ a: endOf(i), b: endOf(i), c: true }, true); jumpTo(i); }
  /* a whole word selected, as a double-click does: typing replaces it, and its row shows */
  function selectWord(i, focus = true) { if (!EDIT || !ELW.get(i)) return false; toView(i); setSel({ a: { i, o: 0 }, b: { i, o: wlen(i) }, c: false }, focus); TX.cue = i; clearTimeout(selT); selT = setTimeout(selCheck, 160); return true; }
  /* the words a selection covers, each with the part of it covered, and whether the mark after it is covered */
  function cover(S) {
    const { a, b } = S, out = [];
    for (let k = lb(RWI, a.i); k < RWI.length && RWI[k] <= b.i; k++) {
      const i = RWI[k], L = wlen(i), lo = i === a.i ? (a.m ? L : a.o) : 0, hi = i === b.i ? b.o : L;
      out.push({ i, L, lo, hi: Math.max(lo, hi), mk: ELP.has(i) && !(i === a.i && a.m) && (i < b.i || !!b.m), all: lo === 0 && hi >= L });
    }
    return out;
  }
  const whole = (S) => (S && !S.c ? cover(S).filter((c) => c.all).map((c) => c.i) : []);
  function fixOf(i, v) {
    const k = v !== "" ? addKey(i) : null;
    if (k != null) { P = Object.assign({}, P, { adds: Object.assign({}, P.adds, { [k]: Object.assign({}, P.adds[k], { w: v }) }) }); delete fixes[i]; return; }  // an added word's text is its own
    const o = base.words[i].w.trim(); if (v === "") fixes[i] = ""; else if (v === o) delete fixes[i]; else fixes[i] = v;
  }
  /* an edit that goes through act() (one undo step), the cursor then where `want` says */
  function edit(label, fn, want) { TX.selWant = want || null; const n = TX.past.length; act(label, fn); if (TX.selWant) { const w = TX.selWant; TX.selWant = null; if (TX.past.length === n) setSel(w, true); } }

  // ---------- typing in a word: the page changes in place; one undo step for a run of typing in the same word; the rest of the
  // transcript is drawn again once typing rests. A run of typing also offers its correction to every word written the same way.
  function typeIn(i, v, o) {
    const lead = v.length - v.replace(/^\s+/, "").length; v = v.replace(/\s+/g, " ").trim(); o = clamp(o - lead, 0, v.length);
    if (!v) { strikeWords([i], { a: { i, o: 0 }, b: { i, o: 0 }, c: true }); return; }
    if (!TX.ts || TX.ts.i !== i) tsStart(i);
    const before = snap(); fixOf(i, v); applyFixes(); setP({}, false); saveEdits();
    undoStep(isAdd(i) ? `added · “${v}”` : `corrected · ${v}`, before, snap(), "type:" + i);
    const w = ELW.get(i);
    if (w && w.firstChild && w.firstChild.nodeType === 3) { w.firstChild.nodeValue = disp(i); w.classList.remove("st", "un", "xfl", "tsug"); if (MK()) w.classList.toggle("cr", i in fixes); }
    else { TX.selWant = { a: { i, o }, b: { i, o }, c: true }; renderAll(); }
    caretTo(i, o); allUI(); selDraw();
    clearTimeout(TX.tyT); TX.tyT = setTimeout(() => { if (TX.ts) { renderAll(); changed(); } }, 900);
  }
  function tsStart(i) { tsEnd(); const I = info(i); TX.ts = { i, v0: I.rm ? "" : I.text, same: I.rm || isAdd(i) ? [] : sameAs(i), f0: Object.assign({}, fixes), A0: P.adds }; }
  /* whole: the word stays as typed (several words in one) for an edit that follows at once ("all N") */
  function tsEnd(whole) { if (!TX.rpBusy) rpEnd(); const T = TX.ts; if (!T) return; TX.ts = null; clearTimeout(TX.tyT); if (!whole) settle(T); logFixes(T.f0, T.A0); saveEdits(); allUI(); }
  /* typing over a selection: the first letter replaces the words, and every letter after it, while the cursor stays at the end of
     what was typed, replaces them again with the whole of what was typed, so the new words are shared out over the old ones (and
     their time) as one replacement, and one undo step */
  function rpStart(S, d) {
    rpEnd();
    { const C = cover(S).filter((c) => c.hi > c.lo), i = C.length === 1 && C[0].all ? C[0].i : -1;  // one whole word typed over: a correction of it, as typing in it is
      if (i >= 0 && live(i) && !/\s/.test(d) && !PUNCT.test(d)) { typeIn(i, d, d.length); return; } }
    const f0 = Object.assign({}, fixes), A0 = P.adds, n = TX.past.length;
    TX.nolog = true; try { replaceRange(S, d); } finally { TX.nolog = false; }
    if (TX.past.length === n) { logFixes(f0, A0); return; }
    TX.rp = { S, s: d, f0, A0, entry: TX.past[TX.past.length - 1], at: keyOf(selModel()) };
    if (/ $/.test(d)) rpPad();
  }
  const rpOn = (S) => !!(TX.rp && S && S.c && keyOf(S) === TX.rp.at && TX.past[TX.past.length - 1] === TX.rp.entry);
  function rpAgain(v) {
    const R = TX.rp, E = TX.past.pop(), n = TX.past.length, o = JSON.parse(E.before);
    TX.rpBusy = TX.nolog = TX.quiet = true;
    try { backTo(o); TX.sp = null; replaceRange(R.S, v); }
    finally { TX.rpBusy = TX.nolog = TX.quiet = false; }
    if (TX.past.length === n) { TX.rp = null; logFixes(R.f0, R.A0); renderAll(); return; }  // typed back to what it was: nothing to undo
    R.s = v; R.entry = TX.past[TX.past.length - 1]; R.at = keyOf(selModel()); if (/ $/.test(v)) rpPad();
  }
  function rpPad() { const S = selModel(); if (S && S.c && padSpace(S.a.i) && TX.rp) TX.rp.at = TX.sp.at; }
  function rpEnd() { const R = TX.rp; if (!R) return; TX.rp = null; logFixes(R.f0, R.A0); }
  /* a space typed at the end of a word (shift and space): shown at once, held until the next letter, which starts a new word that
     shares the time of the word before it */
  function padSpace(i) {
    const w = ELW.get(i), tn = w && w.firstChild; if (!tn || tn.nodeType !== 3) return false;
    tn.nodeValue = disp(i) + "\u00a0"; const n = tn.nodeValue.length; getSelection().setBaseAndExtent(tn, n, tn, n);
    const k = keyOf(selModel()); TX.sp = { i, at: k }; TX.selKey = k; return true;
  }
  const spOn = (p) => !!(TX.sp && p && keyOf({ a: p, b: p, c: true }) === TX.sp.at);
  function spClear(caret) {
    const Q = TX.sp; if (!Q) return; TX.sp = null; const w = ELW.get(Q.i), tn = w && w.firstChild;
    if (tn && tn.nodeType === 3 && tn.nodeValue !== disp(Q.i)) { tn.nodeValue = disp(Q.i); if (caret) { const n = tn.nodeValue.length; getSelection().setBaseAndExtent(tn, n, tn, n); TX.selKey = keyOf(selModel()); } }
  }
  /* "all N": shown over a word just corrected while other words are written exactly as it was */
  function allUI() {
    const b = $("#txall"), T = TX.ts, w = T && ELW.get(T.i), n = T ? T.same.length : 0;
    if (!T || !n || !w || !live(T.i) || txt(T.i) === T.v0) { b.hidden = true; return; }
    b.textContent = `all ${n + 1}`; b.dataset.tip = `every “${T.v0}”\n\nThe correction goes to all ${n + 1} places written “${T.v0}”, as one step. ⌥ enter does the same.`;
    b.setAttribute("aria-label", `correct every “${T.v0}” the same way`);
    const L = $("#txlogi").getBoundingClientRect(), rs = w.getClientRects(), r = rs[rs.length - 1]; if (!r) { b.hidden = true; return; }
    b.hidden = false; b.style.left = clamp(r.left - L.left, 0, Math.max(0, L.width - b.offsetWidth)) + "px"; b.style.top = r.top - L.top - b.offsetHeight - 2 + "px";  // over the word, never over the words after it
  }
  function applyAll() { const T = TX.ts; if (!T || !T.same.length) return false; const i = T.i, v = txt(i), S = selModel(); tsEnd(true); TX.selWant = S; correct(i, v, T.same); return true; }
  $("#txall").addEventListener("pointerdown", (e) => e.preventDefault());
  $("#txall").addEventListener("click", applyAll);

  // ---------- strikes, joins and marks, from the text
  function strikeWords(ids, want, back) {
    const on = ids.filter((i) => live(i)); if (!on.length && !back) return;
    if (on.length) edit(`struck · ${on.length === 1 ? "“" + txt(on[0]) + "”" : plural(on.length, "word")}`, () => { on.forEach((i) => (fixes[i] = "")); }, want);
    else edit(`back · ${plural(ids.length, "word")}`, () => { ids.forEach((i) => { if (fixes[i] === "") delete fixes[i]; TX.arrive.add(i); }); }, want);
  }
  function joinSet(j, v, label, after) {
    const b = Object.assign({}, P.breaks || {}); if (v == null) delete b[j]; else b[j] = v;
    if (EDIT && !TX.selWant) TX.selWant = selModel();
    look({ breaks: b }, label); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); if (after) after(); });
  }
  function punctSet(q, m, label) {
    const pa = Object.assign({}, P.punctAdd || {}); if (m == null) delete pa[q]; else pa[q] = m;
    if (EDIT && !TX.selWant) { const S = selModel(); TX.selWant = S && S.a.m && S.a.i === q && !m ? { a: { i: q, o: wlen(q) }, b: { i: q, o: wlen(q) }, c: true } : S; }
    look({ punctAdd: pa }, label); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); });
  }
  /* the join before word j steps down: an added mark before it goes first (or a suggestion is refused), then a new line becomes
     a space (the two captions share a screen), and a space becomes no space */
  function joinBack(j, marksFirst = true) {
    if (j >= 0 && !capWord(j)) j = nextCap(j);
    const p = j >= 0 ? prevCap(j) : -1; if (p < 0) return;
    const m = markAfter(p);
    if (marksFirst && m) { punctSet(p, null, `${markName(m)} taken off · “${info(p).text}”`); return; }
    if (marksFirst && SUG && SUG[p] && m !== "") { punctSet(p, "", `no ${markName(SUG[p])} after “${info(p).text}”`); return; }
    const st = jState(j), wj = info(j).text, wp = info(p).text;
    if (st === "line") joinSet(j, 0, `joined · “${wp} ${wj}” share a line`, () => { const s2 = phraseStarts(); if (s2 && s2.has(j)) toast(`that caption is full · ${P.maxLines || 3} lines on screen (format)`); });
    else if (st === "space") joinSet(j, -1, `joined · “${wp}${wj}”`);
    else toast("already joined");
  }
  /* the held words as one caption: every new line inside them becomes a space (P.breaks 0), as one step. When they already share
     one, a tap gives the joins set by hand inside them back to the pauses. after: once the captions are drawn again */
  function joinNeed(ids) { const ws = ids.filter(capWord), b = P.breaks || {}; return ws.slice(1).filter((j) => jState(j) === "line" && b[j] !== 0); }
  function joinRange(ids, after) {
    const ws = ids.filter(capWord); if (ws.length < 2) { toast("one word: nothing to join"); return; }
    const inner = ws.slice(1), b = Object.assign({}, P.breaks || {}), need = joinNeed(ids);
    let label;
    if (need.length) { need.forEach((j) => (b[j] = 0)); label = `one caption · “${info(ws[0]).text} … ${info(ws[ws.length - 1]).text}”`; }
    else { const set = inner.filter((j) => b[j] === 0); if (!set.length) { toast("already one caption"); return; } set.forEach((j) => delete b[j]); label = `joins taken off · ${plural(set.length, "join")}`; }
    if (EDIT && !TX.selWant) TX.selWant = selModel();
    look({ breaks: b }, label); renderAll(); changed();
    whenBuilt(() => { renderAll(); changed(); const s2 = phraseStarts();
      if (need.length && s2 && inner.some((j) => s2.has(j))) toast(`too long for one caption · ${P.maxLines || 3} lines on screen (format)`);
      if (after) after(); });
  }
  function lineAt(j) {
    if (j >= 0 && !capWord(j)) j = nextCap(j); if (j < 0 || prevCap(j) < 0) return;
    if (jState(j) === "line") { toast("a new line already starts here"); return; }
    joinSet(j, 1, `new line · from “${info(j).text}”`);
  }
  function spaceAt(j) { if (j >= 0 && !capWord(j)) j = nextCap(j); if (j < 0 || jState(j) !== "glue") return false; joinSet(j, 0, `space · “${info(prevCap(j)).text} ${info(j).text}”`); return true; }
  /* a mark typed after word p: again takes it off ("." twice trails off); a hyphen joins the next word, so a new line or a space
     set by hand there goes with it, in the same step */
  function markAt(p, k) {
    if (p < 0 || !exists(p)) return; const cur = markAfter(p), j = nextCap(p);
    const m = k === "." && cur === "." ? "…" : cur === k ? (SUG && SUG[p] ? "" : null) : k;
    const label = m ? `${markName(m)} after “${info(p).text}”` : `${markName(k)} taken off · “${info(p).text}”`;
    if (EDIT) TX.selWant = { a: m ? { i: p, o: wlen(p), m: true } : { i: p, o: wlen(p) }, b: null, c: true };
    if (TX.selWant) TX.selWant.b = TX.selWant.a;
    if (m === "-" && j >= 0 && (P.breaks || {})[j] != null) {
      const pa = Object.assign({}, P.punctAdd || {}, { [p]: m }), b = Object.assign({}, P.breaks); delete b[j];
      look({ punctAdd: pa, breaks: b }, label); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); }); return;
    }
    punctSet(p, m, label);
  }

  // ---------- what a key or a paste does to the text
  /* text typed or pasted with nothing selected */
  function textIn(p, s) {
    s = String(s || "").replace(/[\r\n\t]+/g, " "); if (!s) return;
    const L = wlen(p.i), atEnd = p.m || p.o >= L, atStart = !p.m && p.o === 0, sp = spOn(p);
    if (PUNCT.test(s) && (atEnd || (atStart && prevCap(p.i) >= 0))) { spClear(false); markAt(atEnd ? p.i : prevCap(p.i), s === "–" ? "—" : s); return; }
    if (sp) { if (!s.trim()) return; const i = TX.sp.i; spClear(false); const t = s.trim(); if (/\s/.test(t)) { typeIn(i, txt(i) + " " + t, wlen(i) + 1 + t.length); tsEnd(); return; } addWord(i, t); return; }
    if (s === " ") { if (atEnd || atStart) {
      const j = atEnd ? nextCap(p.i) : p.i;
      if (atEnd && !p.m && live(p.i) && (j < 0 || jState(j) !== "glue")) { padSpace(p.i); return; }
      if (!spaceAt(j)) toast("a space is already there"); return; } }
    if (!live(p.i) && !MK()) return;
    const t = txt(p.i), o = p.m ? L : p.o;
    typeIn(p.i, t.slice(0, o) + s + t.slice(o), o + s.length);
  }
  /* backspace (d = -1) or delete (d = 1) with nothing selected; unit "word" for ⌥ */
  function delAt(p, d, unit) {
    const i = p.i, L = wlen(i), t = txt(i);
    if (d < 0 && spOn(p)) { spClear(true); return; }
    if (d < 0) {
      if (p.m) { const m = markAfter(i); if (m) punctSet(i, null, `${markName(m)} taken off · “${info(i).text}”`); return; }
      if (p.o > 0) { if (!live(i)) return; const k = unit === "word" ? 0 : p.o - (/[\uDC00-\uDFFF]/.test(t[p.o - 1] || "") ? 2 : 1), v = t.slice(0, Math.max(0, k)) + t.slice(p.o);
        if (!v.trim() && TX.ts && TX.ts.add && TX.ts.i === i && unAdd()) return;
        if (!v.trim()) { const q = prevR(i); strikeWords([i], q >= 0 ? { a: endOf(q), b: endOf(q), c: true } : null); } else { typeIn(i, v, Math.max(0, k)); if (p.o >= L && / $/.test(v)) padSpace(i); } return; }
      joinBack(i); return;
    }
    if (p.m || p.o >= L) { if (!p.m && markAfter(i)) { punctSet(i, null, `${markName(markAfter(i))} taken off · “${info(i).text}”`); return; } const j = nextCap(i); if (j >= 0) joinBack(j, false); return; }
    if (!live(i)) return;
    const k = unit === "word" ? L : p.o + (/[\uD800-\uDBFF]/.test(t[p.o] || "") ? 2 : 1), v = t.slice(0, p.o) + t.slice(k);
    if (!v.trim()) strikeWords([i], { a: { i, o: 0 }, b: { i, o: 0 }, c: true }); else typeIn(i, v, p.o);
  }
  /* a selection deleted: the words it covers are struck (out of the captions, the sound stays); a word it covers in part keeps the
     rest of its letters; covered marks go; two words cut in part join, as text would. A selection of struck words (shown with
     markup) puts them back */
  function delRange(S) {
    const C = cover(S), ws = C.filter((c) => c.hi > c.lo);
    if (!ws.length) { if (C.some((c) => c.mk)) { const c = C.find((x) => x.mk); punctSet(c.i, null, `${markName(markAfter(c.i))} taken off · “${info(c.i).text}”`); } else joinBack(S.b.m ? nextCap(S.b.i) : S.b.i); return; }
    if (ws.every((c) => c.all && !live(c.i))) { strikeWords(ws.map((c) => c.i), { a: S.a, b: S.b, c: false }, true); return; }
    const first = ws[0], last = ws[ws.length - 1], n = ws.filter((c) => live(c.i) && (c.all || !(txt(c.i).slice(0, c.lo) + txt(c.i).slice(c.hi)).trim())).length;
    const label = n ? `struck · ${n === 1 && ws.length === 1 ? "“" + txt(first.i) + "”" : plural(n, "word")}` : `corrected · ${(txt(first.i).slice(0, first.lo) + txt(first.i).slice(first.hi)).trim()}`;
    edit(label, () => {
      const pa = Object.assign({}, P.punctAdd || {}), br = Object.assign({}, P.breaks || {});
      C.forEach((c) => { if (c.mk) delete pa[c.i]; });
      ws.forEach((c) => { if (!live(c.i)) return; const t = txt(c.i), v = c.all ? "" : (t.slice(0, c.lo) + t.slice(c.hi)).trim(); fixOf(c.i, v); if (v) TX.arrive.add(c.i); });
      if (first !== last && first.lo > 0 && !first.all && last.hi < last.L && !last.all) br[last.i] = -1;
      return { punctAdd: pa, breaks: br };
    }, { a: S.a, b: S.a, c: true });
  }
  /* a selection typed or pasted over: the new words take the old ones' places. Words that stay the same keep their timing; where
     the counts differ, the new words share the run's time by their letters, the old words taking them in order, the old ones left
     over struck and the new ones left over added after them; new words with nothing to replace are added beside the word before
     (or, at the start, the next word kept), in the pause there or sharing its time */
  function replaceRange(S, s) {
    s = String(s || "").replace(/[\r\n\t]+/g, " ");
    const C = cover(S).filter((c) => live(c.i) || c.hi > c.lo), ws = C.filter((c) => live(c.i));
    if (!ws.length) { if (C.length && !MK()) return; delRange(S); return; }
    const f = ws[0], l = ws[ws.length - 1], pre = f.all || f.lo === 0 ? "" : txt(f.i).slice(0, f.lo), suf = l.all || l.hi >= l.L ? "" : txt(l.i).slice(l.hi);
    const full = (pre + s + suf).replace(/\s+/g, " "), lead = full.length - full.trimStart().length, body = full.trim(), cAt = clamp((pre + s).replace(/\s+/g, " ").length - lead, 0, body.length);
    const toks = []; { const re = /\S+/g; let m; while ((m = re.exec(body))) toks.push({ t: m[0], a: m.index, b: m.index + m[0].length }); }
    const old = ws.map((c) => txt(c.i)), n = old.length, mlen = toks.length;
    // the longest run of words that stay the same (LCS over whole words)
    const D = Array.from({ length: n + 1 }, () => new Int16Array(mlen + 1));
    for (let x = n - 1; x >= 0; x--) for (let y = mlen - 1; y >= 0; y--) D[x][y] = old[x] === toks[y].t ? D[x + 1][y + 1] + 1 : Math.max(D[x + 1][y], D[x][y + 1]);
    const pairs = []; for (let x = 0, y = 0; x < n && y < mlen;) { if (old[x] === toks[y].t) { pairs.push([x, y]); x++; y++; } else if (D[x + 1][y] >= D[x][y + 1]) x++; else y++; }
    // own[y]: the old word that takes new word y ([place, 0]), or ["+"] when y is added beside the old words
    const out = new Map(), own = new Array(mlen), times = {}, ins = []; let lastW = -1, pend = [];
    const give = (x, y) => {
      const i = ws[x].i;
      if (pend.length) { ins.push({ i, side: -1, ys: pend }); pend.forEach((q) => (own[q] = ["+"])); pend = []; }
      own[y] = [i, 0]; out.set(i, toks[y].t); lastW = x;
    };
    const run = (x0, x1, y0, y1) => {
      const O = x1 - x0, M = y1 - y0, ys = Array.from({ length: M }, (_, k) => y0 + k); if (!O && !M) return;
      if (O && M && O === M) { ys.forEach((y, k) => give(x0 + k, y)); return; }
      if (O && M) {  // the run's time shared by the new words' letters: the old words take them in order, the rest struck or added after
        const T = spread(WT(ws[x0].i)[0], WT(ws[x1 - 1].i)[1], ys.map((y) => toks[y].t)), c = Math.min(O, M);
        for (let k = 0; k < c; k++) { give(x0 + k, ys[k]); times[ws[x0 + k].i] = T[k]; }
        for (let x = x0 + c; x < x1; x++) out.set(ws[x].i, "");
        if (M > O) { ins.push({ i: ws[x1 - 1].i, side: 1, ys: ys.slice(c), T: T.slice(c) }); ys.slice(c).forEach((y) => (own[y] = ["+"])); }
        return;
      }
      if (O) { for (let x = x0; x < x1; x++) out.set(ws[x].i, ""); return; }
      // new words and no old ones: added after the word before, or, at the start, before the next word kept
      if (lastW < 0) { pend = pend.concat(ys); return; }
      ins.push({ i: ws[lastW].i, side: 1, ys }); ys.forEach((y) => (own[y] = ["+"]));
    };
    let x0 = 0, y0 = 0; for (const [x, y] of pairs) { run(x0, x, y0, y); give(x, y); x0 = x + 1; y0 = y + 1; } run(x0, n, y0, mlen);
    if (pend.length) { ins.push({ i: ws[n - 1].i, side: 1, ys: pend }); pend.forEach((q) => (own[q] = ["+"])); pend = []; }
    // where the cursor goes: the end of what was typed, in the word that took it
    let wy = null; for (let y = 0; y < mlen; y++) { const T = toks[y]; if (cAt >= T.a && cAt <= T.b && own[y]) { wy = { y, o: cAt - T.a }; break; } if (cAt > T.b && own[y]) wy = { y, o: T.t.length }; }
    const want0 = wy && own[wy.y][0] !== "+" ? { i: own[wy.y][0], o: own[wy.y][1] + wy.o } : S.a;
    const changedN = [...out].filter(([i, v]) => v !== txt(i) || !live(i)).length, struck = [...out.values()].filter((v) => v === "").length, nIns = ins.reduce((a, x) => a + x.ys.length, 0);
    const label = nIns && !changedN ? `added · “${ins.map((x) => x.ys.map((y) => toks[y].t).join(" ")).join(" … ")}”`
      : changedN === 1 && !struck && !nIns ? `corrected · ${[...out].find(([i, v]) => v !== txt(i))[1]}`
      : `retyped · ${plural(ws.length, "word")}${struck ? ` · ${struck} struck` : ""}${nIns ? ` · ${nIns} added` : ""}`;
    edit(label, () => {
      const pa = Object.assign({}, P.punctAdd || {}); cover(S).forEach((c) => { if (c.mk && (c.i !== l.i || S.b.m)) delete pa[c.i]; });
      out.forEach((v, i) => { fixOf(i, v); if (v) TX.arrive.add(i); });
      const tm = Object.assign({}, P.times || {}); Object.entries(times).forEach(([i, se]) => setTime(+i, se, tm));
      const list = ins.map((x) => {
        let T = x.T; const tk = x.ys.map((y) => toks[y].t);
        if (!T) { const pl = placeAround(x.i, x.side < 0 ? tk : [], x.side > 0 ? tk : [], txt(x.i)); if (pl.self) setTime(x.i, pl.self, tm); T = x.side < 0 ? pl.pre : pl.post; }
        return { i: x.i, side: x.side, items: x.ys.map((y, q) => ({ w: toks[y].t, s: T[q][0], e: T[q][1], ref: y })) };
      });
      P = Object.assign({}, P, { punctAdd: pa, times: tm });
      if (!list.length) return {};
      const r = withAdds(list), m = reorder(P.adds, r.B), patch = reshape(r.B); r.at.forEach((k) => TX.arrive.add(k));
      if (wy) { const o = own[wy.y]; TX.selWant = o[0] === "+" ? { a: { i: r.at.get(wy.y), o: wy.o }, b: { i: r.at.get(wy.y), o: wy.o }, c: true } : { a: { i: m[o[0]], o: wy.o }, b: { i: m[o[0]], o: wy.o }, c: true }; }
      return patch;
    }, { a: want0, b: want0, c: true });
  }
  if (EDIT) {
    const box = $("#txc");
    Object.assign(box, { contentEditable: "true", spellcheck: false }); box.setAttribute("role", "textbox"); box.setAttribute("aria-multiline", "true"); box.setAttribute("aria-label", "The transcript");
    box.setAttribute("autocorrect", "off"); box.setAttribute("autocapitalize", "off"); box.setAttribute("translate", "no");
    box.addEventListener("beforeinput", (e) => {
      const t = e.inputType; if (t === "insertCompositionText" || t === "insertFromComposition" || t === "deleteCompositionText") return;
      e.preventDefault(); if (!TX.open) return;
      const S = selModel(); if (!S) return;
      const data = e.data != null ? e.data : e.dataTransfer ? e.dataTransfer.getData("text/plain") : "";
      if (t === "historyUndo") { undo(); return; } if (t === "historyRedo") { redo(); return; }
      if (t === "insertParagraph" || t === "insertLineBreak") { const p = S.a, L = wlen(p.i); lineAt(p.m || p.o >= L || p.o > 0 ? nextCap(p.i) : p.i); return; }
      if (t.startsWith("insert")) { if (!data) return; if (!S.c) rpStart(S, data); else if (rpOn(S)) rpAgain(TX.rp.s + data); else textIn(S.a, data); return; }
      if (t.startsWith("delete")) { if (t === "deleteByDrag") return; if (!S.c) { delRange(S); return; } const d = /Forward$/.test(t) ? 1 : -1, unit = /Word|Line/.test(t) ? "word" : "char";
        if (d < 0 && unit === "char" && rpOn(S) && TX.rp.s.length > 1) { rpAgain(TX.rp.s.slice(0, -1)); return; } delAt(S.a, d, unit); return; }
      if (t === "formatBold" || t === "formatItalic") { styleKey(t === "formatBold" ? "b" : "i"); return; }
    });
    /* an accent composed with dead keys or an input method arrives at the end: the page goes back to the words, then the text goes in */
    let comp = null;
    box.addEventListener("compositionstart", () => { comp = selModel(); });
    box.addEventListener("compositionend", (e) => { const S = comp, d = e.data; comp = null; TX.selWant = S; renderAll(); if (S && d) { if (S.c) textIn(S.a, d); else replaceRange(S, d); } });
    box.addEventListener("paste", (e) => { e.preventDefault(); const S = selModel(), d = e.clipboardData ? e.clipboardData.getData("text/plain") : ""; if (!S || !d) return; if (S.c) textIn(S.a, d); else replaceRange(S, d); rpEnd(); });
    const plain = (S) => { const C = cover(S); return C.map((c, k) => { const t = disp(c.i).slice(c.lo, c.hi) + (c.mk ? markAfter(c.i) || "" : ""); const nx = C[k + 1]; return t + (nx && !glued(nx.i) ? " " : ""); }).join("").trim(); };
    box.addEventListener("copy", (e) => { const S = selModel(); if (!S || S.c || !e.clipboardData) return; e.preventDefault(); e.clipboardData.setData("text/plain", plain(S)); });
    box.addEventListener("cut", (e) => { const S = selModel(); if (!S || S.c) return; e.preventDefault(); if (e.clipboardData) e.clipboardData.setData("text/plain", plain(S)); delRange(S); });
    box.addEventListener("dragstart", (e) => e.preventDefault()); box.addEventListener("drop", (e) => e.preventDefault());
    box.addEventListener("blur", () => { tsEnd(); });
  }
  /* ⌘B heavier, ⌘I the accent, on the selected words (or the word at the cursor) */
  function styleKey(k) {
    const S = selModel(); if (!S) return; let ids = whole(S); if (!ids.length) { const c = cover(S).filter((x) => x.hi > x.lo || S.c); ids = c.length ? [c[0].i] : [S.a.i]; }
    ids = ids.filter((i) => live(i)); if (!ids.length) return; TX.selWant = S;
    if (k === "b") emphasis(ids, "emph"); else markAs(ids, "accent");
    if (!$("#txsel").hidden) requestAnimationFrame(() => openSel(TX.held, null, TX.selMode));
  }
  /* space plays and pauses: from the word at the cursor when the cursor has moved since, else on from where it was */
  function playToggle() {
    if (!au.paused) { au.pause(); return; }
    const i = TX.cue; TX.cue = -1;
    if (i != null && i >= 0 && exists(i)) playFrom(i); else au.play().catch(() => {});
  }
  /* keys in the text (the rest arrive as input events) */
  function textKey(e) {
    const k = e.key, mod = e.metaKey || e.ctrlKey;
    if (k === " " && !e.shiftKey && !mod && !e.altKey) { e.preventDefault(); playToggle(); return true; }
    if (k === "Enter" && e.altKey) { e.preventDefault(); if (!applyAll()) toast("no other word is written that way"); return true; }
    if (k === "Tab" && !mod) {  // the next word (shift: the one before), selected, so typing replaces it
      e.preventDefault(); const S = selModel(); if (!S) return true; const from = e.shiftKey ? S.a : S.b;
      let i = e.shiftKey ? (from.o > 0 && !from.m && S.c ? from.i : prevR(from.i)) : (S.c && !from.m && from.o < wlen(from.i) ? from.i : nextR(from.i));
      while (i >= 0 && !live(i)) i = e.shiftKey ? prevR(i) : nextR(i);
      if (i >= 0) { tsEnd(); selectWord(i); jumpTo(i); } return true;
    }
    if (mod && !e.altKey && (k === "b" || k === "i")) { e.preventDefault(); styleKey(k); return true; }
    if (k === "Escape") { e.preventDefault(); tsEnd(); const S = selModel(); if (!$("#txsel").hidden) closeSel(); else if (S && !S.c) setSel({ a: S.b, b: S.b, c: true }); else $("#txc").blur(); return true; }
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
  /* the marks suggested after the held words only (measured against the whole recording's pauses), whether or not the
     suggestions are shown */
  let SUGC = null;  // the suggestions while they are not shown, until the next change (every change makes a new P)
  function sugIn(ids) { if (!SUG && !(SUGC && SUGC.P === P)) SUGC = { P, v: suggest() }; const all = SUG || SUGC.v, set = new Set(ids), out = {}; for (const k in all) if (set.has(+k)) out[k] = all[k]; return out; }
  function acceptIn(ids) {
    const S = sugIn(ids), n = Object.keys(S).length; if (!n) { toast("no marks suggested in these words"); return false; }
    if (EDIT && !TX.selWant) TX.selWant = selModel();
    look({ punctAdd: Object.assign({}, P.punctAdd || {}, S) }, `punctuation · ${plural(n, "mark")} added in the selection`); renderAll(); changed(); whenBuilt(() => { renderAll(); changed(); });
    return true;
  }
  /* the row's "add all": while words are held, it adds the suggestions in them only */
  function tvAll() {
    const t = $("#txtv [data-tv=all]"); if (!t) return;
    const ids = !$("#txsel").hidden && TX.held.length ? TX.held : [], k = ids.length ? Object.keys(sugIn(ids)).length : 0, n = SUG ? Object.keys(SUG).length : 0;
    if (ids.length) { t.dataset.scope = "sel"; t.textContent = k ? `add ${k} in selection` : "none in selection"; t.disabled = !k; t.dataset.tip = "add in selection\n\nThe faint marks in the selected words go in, as one step; the rest stay suggested."; }
    else { delete t.dataset.scope; t.textContent = n ? `add all ${n}` : "none left"; t.disabled = !n; t.dataset.tip = "add all\n\nEvery faint mark goes in, as one step. With words selected: only the marks in them."; }
  }

  // ---------- the transcript's own row: paragraph or lines, markup, follow, punctuation suggestions, smoothed pauses
  function tvUI() {
    const r = $("#txtv"); if (!r) return; const n = SUG ? Object.keys(SUG).length : 0, fl = prefs.flow === "para" ? "para" : "lines";
    const tb = (attrs, label, tip) => `<button type="button" ${attrs} data-tip="${esc(tip)}">${label}</button>`;
    r.innerHTML = (`<span class="opts" role="group" aria-label="Layout">`
      + tb(`data-flow="para" aria-pressed="${fl === "para"}"`, "paragraph", "paragraph\n\nThe words as running prose, a new paragraph at a long pause between captions. The words sharing a screen in the captions light together under the pointer.")
      + tb(`data-flow="lines" aria-pressed="${fl === "lines"}"`, "lines", "lines\n\nOne caption per line, as it shows on screen. Enter starts a new one at the cursor; backspace at the start of a line joins it to the one before.") + `</span>`
      + tb(`class="xtg" data-tv="markup" aria-pressed="${MK()}"`, "markup", "markup\n\nWhat lies behind the words: corrections and their history, struck and cut words, themes, glossary terms, stretches, pauses, times, and every caption's extent. Off: the words of the video, as plain text.")
      + tb(`class="xtg" data-tv="follow" aria-pressed="${!!prefs.follow}"`, "follow", "follow\n\nThe transcript keeps the playing word in sight. Scrolling away holds it until the arrow brings the word back.")
      + tb(`class="xtg" data-tv="punct" aria-pressed="${!!prefs.punct}"`, "punctuation", "punctuation\n\nSuggests marks from the voice itself: the length of each pause against your own, the voice falling or lifting, a word drawn out or said again. Faint until a tap adds one.")
      + (prefs.punct ? tb(`class="lnk" data-tv="all"${n ? "" : " disabled"}`, n ? `add all ${n}` : "none left", "add all\n\nEvery faint mark goes in, as one step. With words selected: only the marks in them.") : "")
      + tb(`class="xtg" data-tv="squeeze" aria-pressed="${!!+P.squeeze}"`, "smooth pauses", "smooth pauses\n\nEvery pause over a second is shortened in proportion: 3 s plays as 1.1 s, 6 s as 1.2 s, 20 s as 1.7 s. Off: as recorded.")).replace(/\\n\\n/g, "&#10;&#10;");
    followUI(); tvAll();
  }
  /* the transcript starts under the row, however many lines the row takes (two on a phone) */
  if (window.ResizeObserver) new ResizeObserver(() => { const hh = $("#txtv").offsetHeight; $("#txlog").style.top = hh ? hh + "px" : ""; }).observe($("#txtv"));
  $("#txtv").addEventListener("click", (e) => {
    const f = e.target.closest("button[data-flow]"); if (f) { prefs.flow = f.dataset.flow; savePrefs(); const top = topWord(); renderAll(); if (top >= 0) scrollToWord(top); return; }
    const t = e.target.closest("[data-tv]"); if (!t || t.disabled) return;
    if (t.dataset.tv === "markup") { prefs.markup = !MK(); savePrefs(); const top = topWord(); renderAll(); if (top >= 0) scrollToWord(top); }
    else if (t.dataset.tv === "follow") { prefs.follow = !prefs.follow; savePrefs(); TX.userScroll = 0; followUI(); nowMark(true); }
    else if (t.dataset.tv === "punct") { prefs.punct = !prefs.punct; savePrefs(); renderAll(); }
    else if (t.dataset.tv === "all") { if (t.dataset.scope === "sel" && TX.held.length) acceptIn(TX.held); else acceptAll(); }
    else if (t.dataset.tv === "squeeze") squeezeSet(!+P.squeeze);
  });
  /* the first word in sight, and back to it (a change of layout, or the page coming back after the sign-in is renewed) */
  function topWord() { const L = $("#txlog").getBoundingClientRect(); for (const el of $$("#txc .xw")) { const r = el.getBoundingClientRect(); if (r.bottom > L.top + 30) return +el.dataset.i; } return -1; }
  function scrollToWord(i) { const el = $(`#txc [data-i="${i}"]`), log = $("#txlog"); if (!el) return; log.scrollTop += el.getBoundingClientRect().top - log.getBoundingClientRect().top - 40; }

  // ---------- play from a line (with markup): its time shows beside the line under the pointer; a click plays from its first word
  const GUT = { i: -1 };
  $("#txc").addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || !MK()) return; const w = e.target.closest && e.target.closest(".xw"); if (!w) return;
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

  // ---------- held words: the selection, drawn as LOG draws it (soft bands, one per line). On a computer it is the browser's own
  // selection in the text, to the letter; the words it covers whole are held, and a slim row of actions shows over them once the
  // selection rests (on release, after a drag). On a phone a tap holds a word, and a drag across words holds them.
  const sortIds = (ids) => [...new Set(ids)].sort((a, b) => a - b);
  function selWords() {
    if (EDIT) return whole(selModel());
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return [];
    const r = s.getRangeAt(0), box = $("#txc"); if (!box.contains(r.commonAncestorContainer)) return [];
    const out = []; for (const el of box.querySelectorAll("[data-i]")) if (r.intersectsNode(el)) out.push(+el.dataset.i);
    return out;
  }
  const heldNow = () => { const s = selWords(); return s.length ? s : !$("#txsel").hidden ? TX.held : []; };
  let selT = 0;
  /* a mouse or pen drag across the words shows the row when it lets go, not while it is still dragging */
  $("#txc").addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch" && e.button === 0) TX.ptr = true; });
  const ptrUp = () => { if (!TX.ptr) return; TX.ptr = false; clearTimeout(selT); selT = setTimeout(selCheck, 20); };
  document.addEventListener("pointerup", ptrUp, true); document.addEventListener("pointercancel", ptrUp, true);
  document.addEventListener("selectionchange", () => {
    if (!TX.open) return; selDraw();
    if (EDIT) { surfaceSel(); return; }
    clearTimeout(selT); if (TX.ptr) return;
    selT = setTimeout(selCheck, 140);
  });
  /* the cursor or the selection moved in the text: the picture goes to the word there (paused), space will play from it, and a
     run of typing in another word ends */
  function surfaceSel() {
    const S = selModel(), k = keyOf(S), pop = $("#txsel");
    if (k === TX.selKey) return; TX.selKey = k;
    if (TX.sp && k !== TX.sp.at) spClear(false); if (TX.rp && k !== TX.rp.at) rpEnd();
    if (!S) { clearTimeout(selT); if (!pop.hidden && !TX.ptr) selT = setTimeout(() => { if (!selModel() && !pop.contains(document.activeElement)) closeSel(); }, 60); return; }
    if (TX.ts && !(S.c && S.a.i === TX.ts.i)) tsEnd();
    TX.cue = S.a.i; if (au.paused) jumpTo(S.a.i); allUI();
    clearTimeout(selT); if (TX.ptr) return; selT = setTimeout(selCheck, S.c ? 0 : 160);
  }
  function selCheck() {
    const pop = $("#txsel"); if (pop.contains(document.activeElement)) return;
    if (EDIT) { const S = selModel(), ids = whole(S); if (ids.length) { TX.selS = S; if (!(!pop.hidden && sameIds(ids, TX.held))) openSel(ids, selRect()); } else if (!pop.hidden) closeSel(); return; }
    const ids = selWords();
    if (ids.length) { if (!pop.hidden && sameIds(sortIds(ids), TX.held)) return; const s = getSelection(); openSel(ids, s.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null); }
    else if (!pop.hidden && !pop.matches(":hover") && !TX.keyHold && performance.now() - (TX.tapAt || 0) > 800) closeSel();  // a selection change just after the row opened (a tap's own) keeps it
  }
  const sameIds = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);
  /* the selection's first line, where its row goes */
  function selRect() {
    const s = getSelection(); if (!s.rangeCount) return null; const R = s.getRangeAt(0), rs = [...R.getClientRects()].filter((r) => r.width > 1 && r.height > 4 && r.height < 80);
    if (!rs.length) return R.getBoundingClientRect(); const t0 = rs[0].top, h0 = rs[0].height, ln = rs.filter((r) => Math.abs(r.top - t0) < h0 / 2);
    return { left: Math.min(...ln.map((r) => r.left)), right: Math.max(...ln.map((r) => r.right)), top: Math.min(...ln.map((r) => r.top)), bottom: Math.max(...ln.map((r) => r.bottom)) };
  }
  function restoreSel() {
    if ($("#txsel").hidden || !TX.held.length || $("#txsel").contains(document.activeElement)) return;
    if (EDIT) { if (TX.selS) setSel(TX.selS, false); return; }
    const a = $(`#txc [data-i="${TX.held[0]}"]`), b = $(`#txc [data-i="${TX.held[TX.held.length - 1]}"]`); if (!a || !b) return;
    try { const r = document.createRange(); r.setStartBefore(a); r.setEndAfter(b); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {}
  }
  const SV = { pool: [], on: false, timer: 0, raf: 0 };
  /* the bands: from the selection itself in the text (to the letter), else around the held words */
  function selLines(L) {
    const s = getSelection(); if (!EDIT || !s.rangeCount || s.isCollapsed) return null; const R = s.getRangeAt(0);
    if (!$("#txc").contains(R.startContainer) || !$("#txc").contains(R.endContainer)) return null;
    const rs = [...R.getClientRects()].filter((r) => r.width >= 1 && r.height >= 4); if (!rs.length) return null;
    const hs = rs.map((r) => r.height).sort((a, b) => a - b), hm = hs[Math.floor(hs.length / 2)], lines = [];
    rs.filter((r) => r.height <= hm * 1.6).sort((a, b) => a.top - b.top || a.left - b.left).forEach((r) => {
      const cy = (r.top + r.bottom) / 2, ln = lines.find((x) => Math.abs(x.cy - cy) < r.height * 0.5);
      if (ln) { ln.l = Math.min(ln.l, r.left); ln.r = Math.max(ln.r, r.right); ln.t = Math.min(ln.t, r.top); ln.b = Math.max(ln.b, r.bottom); } else lines.push({ cy, l: r.left, r: r.right, t: r.top, b: r.bottom });
    });
    return lines;
  }
  function drawSel() {
    SV.raf = 0; const box = $("#txsv"), logi = $("#txlogi");
    $$("#txc .sl").forEach((e) => e.classList.remove("sl"));
    const L = logi.getBoundingClientRect(); let lines = selLines(L);
    const ids = sortIds(heldNow().length ? heldNow() : TX.held.length && !$("#txsel").hidden ? TX.held : []);
    ids.forEach((id, k) => { const el = ELW.get(id); if (el) { el.classList.add("sl"); el.style.setProperty("--k", k % 13); } });
    if (!lines) {
      lines = []; let pv = -9;
      ids.forEach((id) => {
        const el = ELW.get(id); if (!el) return;
        const cont = id === pv + 1 || BLKOF[id] === BLKOF[pv]; pv = id;
        for (const r of el.getClientRects()) {
          if (r.width < 1 || r.height < 4) continue; const cy = (r.top + r.bottom) / 2, ln = lines[lines.length - 1];
          if (ln && cont && Math.abs(ln.cy - cy) < r.height * 0.5) { ln.l = Math.min(ln.l, r.left); ln.r = Math.max(ln.r, r.right); ln.t = Math.min(ln.t, r.top); ln.b = Math.max(ln.b, r.bottom); }
          else lines.push({ cy, l: r.left, r: r.right, t: r.top, b: r.bottom });
        }
      });
    }
    if (!lines.length) { if (SV.on) { SV.on = false; box.classList.remove("xon", "fresh"); clearInterval(SV.timer); } SV.pool.forEach((d) => d.classList.remove("u")); return; }
    while (SV.pool.length < lines.length) { const d = h("div", { class: "band" }); box.prepend(d); SV.pool.push(d); }
    SV.pool.forEach((d, i) => { const ln = lines[i]; if (!ln) { d.classList.remove("u"); return; } d.classList.add("u"); const x = Math.floor(ln.l - L.left - 2), y = Math.floor(ln.t - L.top - 2);
      d.style.left = x + "px"; d.style.top = y + "px"; d.style.width = Math.ceil(ln.r - L.left + 2) - x + "px"; d.style.height = Math.ceil(ln.b - L.top + 2) - y + "px"; });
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
    const top0 = $("#txlog").getBoundingClientRect().top + 2;
    const up = pop.classList.contains("slim") || pop.dataset.up === "1";
    if (up && r.top - H - 8 >= Math.max(10, top0)) y = r.top - H - 8;
    else if (H <= below) y = r.bottom + 8;
    else if (H <= above) y = r.top - H - 8;
    else if (below >= above) y = Math.min(r.bottom + 8, vh - 10 - Math.min(H, 220));
    else y = Math.max(10, r.top - 8 - H);
    y = Math.max(10, y); if (pop.classList.contains("slim")) pop.dataset.up = y < r.top ? "1" : "";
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
    [["here", "here"], ["all", "everywhere"], ["gloss", "+ glossary"]].forEach(([v, l]) => { const b = h("button", { type: "button", "aria-pressed": String(TX.scope === v), "data-tip": v === "here" ? "here\n\nOnly these words, here." : v === "all" ? "everywhere\n\nEvery place these words are said in this recording." : "+ glossary\n\nEverywhere here, and in the Notion glossary on Claude's next run." }, l);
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
  /* the selection's row: slim (play, look, strike, heavier, theme, cut, timing, more), growing in place into the whole card for
     a look, a theme or the rest. One word and many open the same row; with one word the card also holds its record */
  const RI = (d) => `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SIC = {
    play: RI(`<path d="M5 3.2v9.6L12.6 8z" fill="currentColor" stroke="none"/>`),
    edit: RI(`<path d="M10.6 2.6l2.8 2.8L6 12.8H3.2V10z"/><path d="M9.2 4l2.8 2.8"/>`),
    strike: RI(`<path d="M2.5 8h11"/><path d="M11 4.6C10.4 3.6 9.3 3 8 3 6.3 3 5 3.9 5 5.2c0 .9.5 1.5 1.3 1.9"/><path d="M5 11.2c.6 1 1.7 1.8 3.1 1.8 1.8 0 3-.9 3-2.3 0-.5-.2-1-.5-1.3"/>`),
    heavier: RI(`<path d="M4.5 2.8h4.3a2.6 2.6 0 0 1 0 5.2H4.5zM4.5 8h5a2.6 2.6 0 0 1 0 5.2h-5z" stroke-width="2"/>`),
    cut: RI(`<circle cx="4.2" cy="12" r="2.1"/><circle cx="11.8" cy="12" r="2.1"/><path d="M5.6 10.4 12 2.2M10.4 10.4 4 2.2"/>`),
    keep: RI(`<path d="M3 8a5 5 0 1 0 1.6-3.7"/><path d="M2.8 2.2v2.6h2.6"/>`),
    timing: RI(`<circle cx="8" cy="8.5" r="5.5"/><path d="M8 5.6v2.9l2 1.3M6.5 1.5h3"/>`),
    join: RI(`<path d="M5.2 2.8H2.8v10.4h2.4M10.8 2.8h2.4v10.4h-2.4"/><path d="M5.8 8h4.4"/>`),
    add: RI(`<path d="M8 3.4v9.2M3.4 8h9.2"/>`),
    punct: RI(`<circle cx="4.6" cy="11.4" r="1.25" fill="currentColor" stroke="none"/><path d="M10.4 9.8a1.25 1.25 0 1 1 1.4 1.3c0 1.3-.7 2.2-1.9 2.7"/><path d="M10.4 3.2v3.4"/>`),
    more: RI(`<circle cx="3.4" cy="8" r="1.15" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.15" fill="currentColor" stroke="none"/><circle cx="12.6" cy="8" r="1.15" fill="currentColor" stroke="none"/>`),
  };
  /* new words after word i: on a computer the cursor goes to its end with a space held, so the next letters are a new word; on a
     phone the word's field opens with a space after it */
  function addAfter(i) {
    if (!exists(i)) return;
    if (EDIT) { wordCaret(i); requestAnimationFrame(() => { if (padSpace(i)) toast(`type the new words · after “${txt(i)}”`); }); return; }
    editOpen(i, null, "add"); toast(`type the new words · after “${txt(i)}”`);
  }
  function slimRow(ids, redraw) {
    const ws = words(ids), one = ids.length === 1, row = h("div", { class: "srow", role: "toolbar", "aria-label": one ? "The word" : "The selected words" });
    const E = P.edits || {}, every = (f) => ws.length > 0 && ws.every(f), anyOn = ids.some((i) => live(i)), anyCut = ids.some(isCut);
    const spk = ws.length ? SPI[ws[0]] : null, sp1 = spk != null && spk >= 0 && ws.every((i) => SPI[i] === spk) ? SPANS()[spk] : null;
    const th = ws.length ? thName(ws[0]) : null, thAll = th && ws.every((i) => thName(i) === th);
    const b = (k, label, tip, ico, fn, on) => { const x = h("button", { type: "button", class: "ib", "data-k": k, "aria-label": label, "data-tip": tip }); x.innerHTML = ico; if (on) x.setAttribute("aria-pressed", "true");
      x.addEventListener("pointerdown", (e) => e.preventDefault()); x.addEventListener("click", fn); row.append(x); return x; };
    const sep = () => row.append(h("i", { class: "sep", "aria-hidden": "true" }));
    b("play", "play", `play\n\nFrom ${one ? "the word" : "the first of these words"}. The space bar does the same.`, SIC.play, () => playFrom(ids[0]));
    if (!EDIT && one) b("correct", "correct", "correct\n\nType the word as it should read.", SIC.edit, () => editOpen(ids[0], null, "end"));
    b("add", "add words", `add words\n\nNew words after “${txt(ids[ids.length - 1])}”, where Claude heard none: they take the pause after it, or share its time.${EDIT ? " Shift and space at the end of a word does the same." : ""}`, SIC.add, () => addAfter(ids[ids.length - 1]));
    const { pal, font } = lookPal(sp1 ? sp1.look : P);
    b("look", "look", sp1 ? `look · ${sp1.name}\n\nThese words play in another look. A tap shows the looks.` : "look\n\nThese words in another look, then back to the default.", `<span class="ic-aa" style="background:${pal.bg};color:${pal.ink};font-family:'${font}'" aria-hidden="true">Aa</span>`, () => redraw("look"), !!sp1);
    if (!one) { const jn = !joinNeed(ids).length;
      b("join", "join", jn ? "join · on\n\nThese words run as one caption, turning over only where the screen is full. A tap gives the breaks back to the pauses." : "join\n\nThese words as one caption on screen, and one paragraph in the text.", SIC.join, () => joinRange(ids, () => { if (!$("#txsel").hidden && TX.held.join() === ids.join()) redraw(TX.selMode); }), jn); }
    sep();
    b(anyOn ? "strike" : "unstrike", anyOn ? "strike" : "back", anyOn ? "strike\n\nOut of the captions; the sound stays in the video. Delete does the same." : "back\n\nStruck: a tap puts the words back in the captions.", SIC.strike, () => { strike(ids); closeSel(true); }, !anyOn);
    const hv = every((i) => E[i] === "emph");
    b("heavier", "heavier", `heavier${hv ? " · on" : ""}\n\nThe voice lands harder on these words. ⌘B does the same.`, SIC.heavier, () => { emphasis(ids, "emph"); redraw(TX.selMode); }, hv);
    b("theme", "theme", th ? `theme · ${th}\n\nA tap shows the themes.` : "theme\n\nA theme for these words.", `<i class="ic-sw${th ? "" : " none"}" style="--c:${th ? colOf(th) : "transparent"}" aria-hidden="true"></i>`, () => redraw("theme"), !!thAll);
    if (anyCut) b("keep", "keep", "keep\n\nCut: a tap puts their sound back in the video.", SIC.keep, () => { cutDrop(WT(ids[0])[0], WT(ids[ids.length - 1])[1]); closeSel(true); }, true);
    else b("cut", "cut", "cut\n\nTheir sound out of the video, and the pause after them.", SIC.cut, () => { cutWords(ids); closeSel(true); });
    b("timing", "timing", "timing\n\nThe word over its sound: move it, or stretch its edges. Holding a word and dragging does the same.", SIC.timing, () => { const i = ids[0]; closeSel(true); if (TXI.timing) TXI.timing.open(i, true); });
    { const sg = sugIn(ids), ks = Object.keys(sg).map(Number).sort((x, y) => x - y);
      if (ks.length) b("punct", "punctuation", `punctuation · ${plural(ks.length, "mark")}\n\nWhat the voice suggests in ${one ? "this word" : "these words"} goes in, as one step: ${ks.slice(0, 4).map((k) => `“${txt(k)}${sg[k]}”`).join(" ")}${ks.length > 4 ? " …" : ""}`, SIC.punct, () => { if (acceptIn(ids)) redraw(TX.selMode); }); }
    sep();
    b("more", "more", "more\n\nQuieter, the video's marks, copy" + (one ? ", and the word's record: its time, what it was, its glossary term." : "."), SIC.more, () => redraw("all"));
    return row;
  }
  /* one word's record, at the head of its card: its time, moved or cut, what it was, a filler, heard with doubt, its glossary term */
  function record(i) {
    const I = info(i), kids = [], m = (...k) => kids.push(h("div", { class: "m" }, ...k)), again = () => requestAnimationFrame(() => openSel([i], null, TX.selMode || "all"));
    if (I.moved) { const back = h("button", { class: "lnk", type: "button" }, "back"); back.onclick = () => { timeSet({ [i]: null }, `timing back · ${txt(i)}`); again(); }; m("moved · Claude had it at ", h("b", {}, tc(I.b.s)), " · ", back); }
    if (I.cut) { const c = VC.cutAt(P.cuts, (I.s + I.e) / 2), keep = h("button", { class: "lnk", type: "button" }, "keep it"); keep.onclick = () => { cutDrop(c[0], c[1]); again(); }; m(`cut out of the video · ${(c[1] - c[0]).toFixed(1)} s · `, keep); }
    if (I.b.added) m("added here · Claude did not hear it");
    if (I.rm) m("struck · out of the captions");
    else if (I.fx) { const hb = h("button", { class: "lnk", type: "button" }, "history"); hb.onclick = () => openHist(i); m("was ", h("b", {}, `“${I.orig}”`), " · ", hb); }
    if (I.fl) m("a filler · hidden in the captions unless fillers are shown");
    if (I.un) m(`heard with doubt · ${Math.round((I.b.p || 0) * 100)}%`);
    const ts = termSt(i);
    if (ts) { m("glossary · ", h("b", {}, ts.t.t), ts.st === "s" ? " · suggested" : ts.st === "r" ? " · rejected" : " · in the glossary");
      if (ts.st === "s") { const ok = h("button", { class: "tile", type: "button" }, "accept"), no = h("button", { class: "tile", type: "button" }, "reject");
        ok.onclick = () => { act(`accepted · ${ts.t.t}`, () => { glOp({ op: "accept", term: ts.t.t }); }); again(); };
        no.onclick = () => { act(`rejected · ${ts.t.t}`, () => { glOp({ op: "reject", term: ts.t.t }); }); again(); };
        kids.push(h("div", { class: "acts", style: "margin-top:4px;padding-top:2px" }, ok, no)); } }
    return kids;
  }
  function openSel(ids, rect, mode) {
    ids = sortIds(ids).filter(exists); if (!ids.length) return; TX.held = ids; const pop = $("#txsel"); TX.selMode = mode || ""; if (!EDIT) TX.tapAt = performance.now();
    if (EDIT) { const S = selModel(); if (S && !S.c) TX.selS = S; }
    /* drawn again in place: the card keeps its top left where it is, and grows or shrinks from there */
    const here = () => { const y = parseFloat(pop.style.top); return pop.hidden || isNaN(y) || pop.classList.contains("dock") ? null : { left: parseFloat(pop.style.left) || 0, top: y - 8, bottom: y - 8 }; };
    if (pop.hidden) pop.dataset.up = "";
    const at = () => (pop.dataset.up === "1" ? anchorOf(TX.held) : here());
    const redraw = (md, focus) => requestAnimationFrame(() => { if (!TX.held.length) return; openSel(TX.held, at(), md == null ? TX.selMode : md); if (focus) { const i = pop.querySelector(".field input"); if (i) i.focus(); } });
    if (!mode) {
      pop.classList.add("slim"); show(pop, [slimRow(ids, (md) => redraw(md, md === "theme"))], rect || anchorOf(ids));
      heldUI(); selDraw(); jumpTo(ids[0]); return;
    }
    const I0 = info(ids[0]), I1 = info(ids[ids.length - 1]), one = ids.length === 1;
    const head = h("div", { class: "t" }, one ? h("b", { class: "w1" }, txt(ids[0])) : plural(ids.length, "word"), h("small", {}, `${tc(I0.s)} → ${tc(I1.e)}`));
    const [fld, sug] = themeField(ids, () => redraw(null, true));
    const acts = h("div", { class: "acts icons" }), cap = h("div", { class: "acap", "aria-hidden": "true" });
    const say = (n, d) => { cap.replaceChildren(...(n ? [h("b", {}, n), " ", d] : [])); cap.classList.toggle("xon", !!n); };
    const ab = (k, lab, desc, ico, fn) => { const b = h("button", { class: "ib", type: "button", "data-k": k, "aria-label": `${lab}: ${desc}` }); b.innerHTML = ico; b.append(h("span", { class: "ibl", "aria-hidden": "true" }, lab)); b.addEventListener("pointerdown", (e) => e.preventDefault()); b.addEventListener("click", fn);
      for (const ev of ["pointerenter", "focus"]) b.addEventListener(ev, () => say(lab, desc)); for (const ev of ["pointerleave", "blur"]) b.addEventListener(ev, () => say()); acts.append(b); return b; };
    /* a state the held words all have already shows as on (chosen, on a tint); a tap takes it off */
    const ws = words(ids), every = (f) => ws.length > 0 && ws.every(f), on = (b, v) => { if (v) b.setAttribute("aria-pressed", "true"); return b; };
    const anyOn = ids.some((i) => live(i));
    if (anyOn) ab("strike", "strike", "takes the words out of the captions; they stay here, struck", ICO.strike, () => { strike(ids); closeSel(true); });
    else on(ab("unstrike", "back", "struck: a tap puts the words back in the captions", ICO.unstrike, () => { strike(ids); closeSel(true); }), true);
    if (!EDIT) ab("retype", "retype", "types the stretch again; the new words take the old ones' places", ICO.retype, () => retypeField(ids, pop));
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
    ab("copy", "copy", "copies the words as plain text", ICO.copy, () => { const t = ids.filter((i) => live(i)).map((i) => info(i).text).join(" "); navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast("copied"), () => toast("copy refused")); });
    const inSp = ids.some((i) => SPI[i] >= 0), lk = h("div", { class: "lks" });
    const spk = ws.length ? SPI[ws[0]] : null, sp1 = spk != null && spk >= 0 && ws.every((i) => SPI[i] === spk) ? SPANS()[spk] : null;  // all in one stretch: its look is on
    LOOKS().forEach((L) => lk.append(lookChip(L, !!(sp1 && sp1.name === L.name), (L2) => { spanSet(ids, L2); closeSel(true); })));
    if (inSp) { const d = h("button", { type: "button", class: "lkc def", "data-look": "" }, h("span", { class: "pv" }, "×"), h("span", { class: "nm" }, "default look")); d.addEventListener("pointerdown", (e) => e.preventDefault()); d.onclick = () => { spanSet(ids, null); closeSel(true); }; lk.append(d); }
    const thd = h("details", { class: "thd" }, h("summary", {}, "theme"), fld, sug, themeChips(ids, () => redraw()), scopeRow(() => redraw()));
    if (prefs.selTheme || mode === "theme") thd.open = true; thd.addEventListener("toggle", () => { prefs.selTheme = thd.open; savePrefs(); });
    const lookPart = [h("div", { class: "lab" }, "play this stretch in"), lk];
    const kids = mode === "theme" ? [head, thd] : mode === "look" ? [head, ...lookPart] : [head, ...(one ? record(ids[0]) : []), ...lookPart, acts, cap, thd];
    pop.classList.remove("slim");
    show(pop, kids, rect || at() || anchorOf(ids)); heldUI(); selDraw(); jumpTo(ids[0]);
    if (mode === "theme") requestAnimationFrame(() => { const i = pop.querySelector(".field input"); if (i) i.focus({ preventScroll: true }); });
  }
  /* where a card for these words goes: over the selection's first line in the text, else the words themselves */
  function anchorOf(ids) { if (EDIT) { const S = selModel(); if (S && !S.c) return selRect(); } const el = ELW.get(ids[0]) || $("#txc"); return el.getBoundingClientRect(); }
  function retypeField(ids, pop) {
    const cur = words(ids).map((i) => (fixes[i] === "" ? "" : info(i).text)).filter(Boolean).join(" ");
    const inp = h("input", { value: cur, "aria-label": "Retype these words", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
    const f = h("div", { class: "field" }, h("span", { class: "lab" }, "retype"), inp);
    const head = pop.querySelector(".t"); show(pop, [head, f, h("div", { class: "m" }, "enter keeps it · esc leaves it as it was")], null); inp.focus(); inp.select();
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); retype(ids, inp.value); closeSel(true); } if (e.key === "Escape") { e.preventDefault(); closeSel(true); } });
  }
  /* the row goes; on a computer the selection collapses to its end, so the cursor stays in the text */
  function closeSel(clear) {
    shut($("#txsel")); TX.held = []; TX.selS = null; TX.selMode = ""; selDraw(); heldUI();
    if (!clear) return; if (!EDIT) { getSelection().removeAllRanges(); return; }
    const S = selModel(); if (S && !S.c) setSel({ a: S.b, b: S.b, c: true }, false);
  }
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
  // ---------- the selection's own look: with words held, the left panel changes only those words. Type, colour, size, voice and
  // motion style them in line (P.styles: [{id, a, b, set}], drawn by engine.js in their place in the caption); where the caption
  // sits and how much it holds (VC.CAPTION_KEYS) make them a caption of their own, a stretch in the look they have with that change;
  // the shape, the ground, the stage and everything kept per recording stay the whole video's. ----------
  const curFont = () => { const ids = scopeIds(); return ids.length ? viewAt(ids[0]).font : P.font; };   // the face the panel shows: the held words', or the look's
  function scopeIds() { if (TX.scopeOff || $("#txsel").hidden || !TX.held.length) return []; return words(TX.held); }
  const STRIP = (r) => { const o = Object.assign({}, r); (VC.PER_RECORDING || []).forEach((k) => delete o[k]); delete o.styles; return o; };
  /* the look word i is drawn in before its own styling: its stretch's, or the recording's (B: P, or the look kept under a preview) */
  function lookAt(i, B) {
    const sp = VC.normSpans(B.spans, N()).find((x) => i >= x.a && i <= x.b);
    if (!sp) return B; const o = VC.params(sp.look); (VC.PER_RECORDING || []).forEach((k) => { if (B[k] !== undefined) o[k] = B[k]; }); return o;
  }
  function recipeAt(i, B) { const sp = VC.normSpans(B.spans, N()).find((x) => i >= x.a && i <= x.b); return STRIP(sp ? sp.look : recipe()); }
  const styleAt = (i, B) => VC.normStyles(B.styles, N()).find((x) => i >= x.a && i <= x.b) || null;
  function viewAt(i, B = P) { const st = styleAt(i, B); return st ? Object.assign({}, lookAt(i, B), st.set) : lookAt(i, B); }
  /* styles with words a..b given the keys in add (each range keeps its own keys; a key equal to the look's is dropped) */
  function styleRange(list, a, b, add, B) {
    const L = VC.normStyles(list, N()), out = [], inside = [];
    L.forEach((st) => {
      if (st.b < a || st.a > b) { out.push(st); return; }
      if (st.a < a) out.push(Object.assign({}, st, { b: a - 1 }));
      if (st.b > b) out.push(Object.assign({}, st, { a: b + 1, id: st.id + "·" + (b + 1) }));
      inside.push({ a: Math.max(st.a, a), b: Math.min(st.b, b), set: st.set });
    });
    if (add) {
      const pcs = []; let q = a; inside.sort((x, y) => x.a - y.a).forEach((x) => { if (x.a > q) pcs.push({ a: q, b: x.a - 1, set: {} }); pcs.push(x); q = x.b + 1; }); if (q <= b) pcs.push({ a: q, b, set: {} });
      let last = null;
      pcs.forEach((x) => {
        const base = lookAt(x.a, B), set = Object.assign({}, x.set, add);
        Object.keys(set).forEach((k) => { if (JSON.stringify(set[k]) === JSON.stringify(base[k])) delete set[k]; });
        if (!Object.keys(set).length) { last = null; return; }
        if (last && last.b === x.a - 1 && JSON.stringify(last.set) === JSON.stringify(set)) { last.b = x.b; return; }
        last = { id: "W" + Date.now().toString(36) + x.a, a: x.a, b: x.b, set }; out.push(last);
      });
    }
    return out.sort((x, y) => x.a - y.a);
  }
  /* the patch to P for a change made in the panel: as it is with nothing held, else for the held words */
  function scoped(patch, B = P) {
    const ids = scopeIds(); if (!ids.length || !patch) return patch;
    const a = ids[0], b = ids[ids.length - 1], v = viewAt(a, B), isLook = "preset" in patch, whole = {}, word = {}, cap = {};
    for (const [k, x] of Object.entries(patch)) {
      if (VC.wordKey(k)) { if (JSON.stringify(x) !== JSON.stringify(v[k])) word[k] = x; }
      else if (VC.CAPTION_KEYS.includes(k)) { if (JSON.stringify(x) !== JSON.stringify(v[k])) cap[k] = x; }
      else if (!isLook || (VC.PER_RECORDING || []).includes(k)) { if (k !== "preset") whole[k] = x; }   // a whole look for the selection leaves the video's own settings
    }
    if (Object.keys(cap).length) {   // a caption of their own: a stretch in the look they have, with the change
      const st = styleAt(a, B), lk = Object.assign(recipeAt(a, B), st ? st.set : {}, isLook ? STRIP(patch) : {}, word, cap);
      const spans = cutOut(VC.normSpans(B.spans, N()), a, b); spans.push({ id: "S" + Date.now().toString(36), a, b, name: patch.preset || "selection", look: lk, tin: "cut", tout: "cut", ms: 400 });
      return Object.assign(whole, { spans: spans.sort((x, y) => x.a - y.a), styles: styleRange(B.styles, a, b, null, B) });
    }
    return Object.keys(word).length ? Object.assign(whole, { styles: styleRange(B.styles, a, b, word, B) }) : whole;
  }
  /* the banner over the panel while it styles the held words */
  function scopeUI(ids) {
    const bx = $("#txscope"); if (!bx) return; const on = ids.length > 0; $("#txtags").classList.toggle("scoped", on);
    if (!on) { if (!bx.hidden) bx.hidden = true; return; }
    const a = ids[0], b = ids[ids.length - 1], styled = VC.normStyles(P.styles, N()).some((x) => x.b >= a && x.a <= b);
    const clear = h("button", { type: "button", class: "tile", "data-a": "plain", "data-tip": "as the rest\n\nThese words go back to the look around them." }, "as the rest");
    clear.disabled = !styled; clear.onclick = () => { TX.scopeOff = true; try { look({ styles: styleRange(P.styles, a, b, null, P) }, `as the rest · ${plural(ids.length, "word")}`); } finally { TX.scopeOff = false; } ctlSync(); };
    const all = h("button", { type: "button", class: "tile", "data-a": "whole" }, "whole video"); all.onclick = () => closeSel(true);
    bx.replaceChildren(h("p", { class: "t" }, h("b", {}, "the selection"), ` · ${plural(ids.length, "word")}`),
      h("p", { class: "m" }, "Type, colour, size, voice and motion change only these words, in their place. Layout, height, width and lines make them a caption of their own."), h("div", { class: "acts" }, clear, all));
    bx.hidden = false;
  }
  function lookChip(L, on, onPick) {
    const { pal, font, acc } = lookPal(L.rec);
    const b = h("button", { type: "button", class: "lkc", "data-look": L.key, "aria-pressed": String(!!on), style: `--lbg:${pal.bg};--lin:${pal.ink};--c:${acc};font-family:'${font}'` },
      h("i", { "aria-hidden": "true" }), h("span", { class: "nm" }, L.name));
    b.addEventListener("pointerdown", (e) => e.preventDefault()); b.onclick = () => onPick(L); return b;
  }
  /* the stretch's chip in the transcript: its look, in that look's own colours */
  function spanChip(sp, k) {
    const { pal, font } = lookPal(sp.look);
    return `<span class="spc" role="button" tabindex="0" contenteditable="false" data-s="${k}" style="--sb:${pal.bg};--sf:${pal.ink};font-family:'${font}'" data-tip="${esc(sp.name)}\n\nA tap shows its look and its transitions.">${esc(sp.name)}<small>${esc((VC.TRANSITIONS[sp.tin] || "").toLowerCase())}</small></span>`;
  }
  function openSpan(k, rect) {
    const sp = SPANS()[k]; if (!sp) return; closeSel(true); const pop = $("#txspan"); TX.span = k;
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

  /* one word's card: the selection's card grown whole, its record at the head (kept for older callers) */
  function openInsp(i) { if (!exists(i)) return; if (EDIT) selectWord(i, true); openSel([i], null, "all"); }
  /* the word under the history card, marked while it is open */
  function pinSet(i) { TX.pin = i; $$("#txc .ins").forEach((x) => x.classList.remove("ins")); const el = i >= 0 && ELW.get(i); if (el) el.classList.add("ins"); }
  /* correcting on a phone: the word becomes a field in place, the same size as the text (on a computer the text itself is typed
     in). enter keeps it, tab keeps it and goes on to the next word (shift-tab, the one before), esc leaves it as it was; a tap
     elsewhere keeps what was typed. "all N" sends the correction to every word written the same way */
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
    inp.addEventListener("blur", gone);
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
  /* a word to correct: on a computer the cursor goes into it in the text (after it, or the word selected); on a phone, the field */
  function editOpen(i, seed, where) {
    if (!exists(i)) return;
    if (EDIT) { if (where === "end") wordCaret(i); else selectWord(i, true); return; }
    if (TX.editing) commitEdit(); closeHist(); if (!$("#txsel").hidden) closeSel(true);
    toView(i); const el = $(`#txc [data-i="${i}"]`); if (!el) return;
    const box = $("#txed"), f = editField(i, (how) => edEnd(i, how)), inp = f.querySelector("input"), cs = getComputedStyle(el);
    box.replaceChildren(f); box.hidden = false; inp.style.font = cs.font; inp.style.letterSpacing = cs.letterSpacing;
    MEAS.font = cs.font; const fit = () => { inp.style.width = Math.ceil(Math.max(el.getBoundingClientRect().width, MEAS.measureText(inp.value || " ").width) + 18) + "px"; };
    const L = $("#txlogi").getBoundingClientRect(), r = el.getClientRects()[0];
    box.style.left = clamp(r.left - L.left - 5, 0, Math.max(0, L.width - 160)) + "px"; box.style.top = r.top - L.top - 4 + "px"; box.style.minHeight = r.height + 8 + "px";
    if (seed != null) {  // a letter typed at the cursor: it goes in where the cursor was, before the word's closing marks when after it
      const v = inp.value, m = /^(.*?)([.,;:!?…—–"'”’)\]]*)$/su.exec(v), head = m ? m[1] : v, tail = m ? m[2] : "";
      inp.value = where === "start" ? seed + v : head + seed + tail; const at = where === "start" ? seed.length : head.length + seed.length;
      fit(); inp.focus({ preventScroll: true }); inp.setSelectionRange(at, at);
    } else if (where === "add") { inp.value = inp.value + " "; fit(); inp.focus({ preventScroll: true }); const at = inp.value.length; inp.setSelectionRange(at, at); }
    else if (where === "end" || typeof where === "number") { fit(); inp.focus({ preventScroll: true }); const at = where === "end" ? inp.value.length : clamp(where, 0, inp.value.length); inp.setSelectionRange(at, at); }
    else { fit(); inp.focus({ preventScroll: true }); inp.select(); }
    inp.addEventListener("input", fit); el.classList.add("xeding"); jumpTo(i);
  }
  function edEnd(i, how) {
    const box = $("#txed"); box.hidden = true; box.replaceChildren(); $$("#txc .xeding").forEach((x) => x.classList.remove("xeding"));
    if (how === "next" || how === "prev") { const j = step(i, how === "prev" ? -1 : 1); if (j >= 0) requestAnimationFrame(() => editOpen(j)); }
  }

  // ---------- a corrected word's history (its orange dot with markup on, or "history" in its card): what it is now, what it was before, and what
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
    if (!exists(i)) return; if (TX.editing) commitEdit(); if (!$("#txsel").hidden) closeSel(); const pop = $("#txhist"), V = histOf(i);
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
  /* ---------- versions: the dated copies of this recording's edits (Studio/history, written by studio.html's checkpoint), from the
     save dot by the title. A tap on one puts it back as one undo step; what was there is kept as a version first. */
  const verWhen = (at) => { const d = new Date(at), n = new Date(), hm = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }); return d.toDateString() === n.toDateString() ? hm : `${d.toLocaleDateString([], { month: "short", day: "numeric" })} · ${hm}`; };
  const verWhy = { opened: "as opened", editing: "while editing", "other window": "this window's, not saved", "before a version": "before going back", "before Claude's restore": "before Claude's restore" };
  const verSum = (m) => [m.fixes ? plural(m.fixes, "correction") : "", m.adds ? `${m.adds} added` : "", m.joins ? plural(m.joins, "join") : "", m.cuts ? plural(m.cuts, "cut") : ""].filter(Boolean).join(" · ") || "no edits";
  async function openVersions() {
    const H = window.__vcHist; if (!H) return; if (TX.editing) commitEdit(); if (!$("#txsel").hidden) closeSel();
    const pop = $("#txhist"), anchor = $("#txkept").getBoundingClientRect();
    const x = h("button", { class: "xclose", type: "button", "aria-label": "Close" }, "×"); x.onclick = () => closeHist();
    const head = (n) => h("div", { class: "t" }, h("span", { class: "lab" }, "versions"), h("small", {}, n == null ? "reading…" : n ? plural(n, "earlier copy", "earlier copies") : "none yet"));
    const now = h("li", { class: "now" }, h("i", { class: "dot", "aria-hidden": "true" }), h("b", {}, "now"), h("small", {}, verSum({ fixes: Object.keys(fixes).length, adds: Object.keys(P.adds || {}).length, joins: Object.keys(P.breaks || {}).length, cuts: (P.cuts || []).length })));
    show(pop, [head(null), x, h("ol", { class: "xhist xver" }, now)], anchor); pop.setAttribute("aria-label", "Earlier versions of the edits");
    let L = []; try { L = await H.list(true); } catch (e) { L = null; }
    if (pop.hidden) return;
    if (!L) { show(pop, [head(0), x, h("ol", { class: "xhist xver" }, now), h("p", { class: "xhint" }, "The copies could not be read from Drive just now.")], anchor); return; }
    const rows = L.slice(0, 40).map((v) => { const b = h("button", { type: "button", "aria-label": `back to ${verWhen(v.at)}` }, h("i", { class: "dot", "aria-hidden": "true" }), h("b", {}, verWhen(v.at)),
        h("small", {}, `${verSum(v.sum || {})}${v.sum && verWhy[v.sum.why] ? " · " + verWhy[v.sum.why] : ""}`), h("span", { class: "go" }, "back to this"));
      b.onclick = () => { closeHist(); versionBack(v); }; return h("li", {}, b); });
    show(pop, [head(L.length), x, h("ol", { class: "xhist xver" }, now, ...rows), L.length ? null : h("p", { class: "xhint" }, "A copy is kept when a recording is opened and edited, and every ten minutes while editing.")].filter(Boolean), anchor);
  }
  async function versionBack(v) {
    let doc = null; try { doc = await VCDrive.getJson(v.id); } catch (e) { toast("That version could not be read from Drive: " + (e.message || e), 5200); return; }
    doc = doc && VC.placesDoc(doc, CAP);   // one saved by identity fits these captions whatever their rev
    if (!doc || (doc.base || 1) !== rev) { toast("That version counts the words as they were before Claude re-timed them, so it cannot go back in as it is. Ask Claude to bring it across.", 8000); return; }
    if (window.__vcHist) window.__vcHist.keep("before a version");
    tsEnd(); const before = snap();
    const Pn = VC.params(doc.params || {});
    put(JSON.stringify({ fixes: doc.fixes || {}, GL, P: Pn, TH: doc.thumb && typeof doc.thumb === "object" ? Object.assign({}, TH, doc.thumb) : TH }));
    undoStep(`back to the version of ${verWhen(v.at)}`, before, snap()); undoUI(); renderAll(); changed();
    toast(`The edits are as they were at ${verWhen(v.at)} · undo gives back what was here`, 7000);
  }
  { const k = $("#txkept"); k.addEventListener("click", openVersions); k.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openVersions(); } }); }
  function closeHist() { const pop = $("#txhist"); if (pop.hidden) return; shut(pop); pinSet(-1); }
  CLOSERS.txhist = closeHist;
  function commitEdit() { const E = TX.editing; TX.editing = null; if (E && E.inp.value.trim() !== E.v0.trim()) correct(E.i, E.inp.value, E.all ? E.same : null); }
  const step = (i, d) => { let q = i + d; while (q >= 0 && q < N() && (!exists(q) || !$(`#txc [data-i="${q}"]`))) q += d; return q >= 0 && q < N() ? q : -1; };
  function toView(i) { const el = $(`#txc [data-i="${i}"]`), log = $("#txlog"); if (!el) return; const r = el.getBoundingClientRect(), L = log.getBoundingClientRect(); if (r.top < L.top + 40 || r.bottom > L.bottom - 40) log.scrollTop += r.top - (L.top + L.height * 0.4); }
  document.addEventListener("pointerdown", (e) => {
    if (!TX.open) return;
    { const p = $("#txhist"); if (!p.hidden && !p.contains(e.target) && !(e.target.closest && e.target.closest(".crd,#txsel"))) closeHist(); }
    { const p = $("#txsel"); if (!p.hidden && !p.contains(e.target) && !(e.target.closest && e.target.closest("#txc,#txtags,#txgl"))) closeSel(); }
    if (!$("#txsel").hidden && e.pointerType !== "touch" && e.target.closest && e.target.closest("#txtags") && !e.target.closest("input,textarea,[contenteditable=true]")) e.preventDefault();
    { const p = $("#txspan"); if (!p.hidden && !p.contains(e.target) && !(e.target.closest && e.target.closest(".spc,.spcard,.lkblk,.tlfloat"))) closeSpan(); }
    { const p = $("#txdeck"); if (!p.hidden && !p.contains(e.target) && !(e.target.closest && e.target.closest(".sblk,.tlbar,#txtime,.ds-tip,#txundo,#txredo,#txvbox,#txtl,#txpb")) && CLOSERS.txdeck) CLOSERS.txdeck(); }
  }, true);
  $("#txlog").addEventListener("scroll", () => { const p = $("#txsel"); if (!p.hidden && TX.held.length) place(p, anchorOf(TX.held), "scroll"); selDraw(); mmDraw(); }, { passive: true });
  for (const ev of ["wheel", "touchmove"]) $("#txlog").addEventListener(ev, () => { TX.userScroll = performance.now(); followUI(); }, { passive: true });
  { let nbT = 0; $("#txlog").addEventListener("scroll", () => { cancelAnimationFrame(nbT); nbT = requestAnimationFrame(nowBtn); }, { passive: true }); }

  // the theme cards that the held words carry light up: solid when all of them do, dashed when some do
  let scopeKey = "";
  function heldUI() {
    tvAll();
    // the panel follows what is held: its banner, and the held words' look in its controls
    requestAnimationFrame(() => { const k = scopeIds().join(); if (k !== scopeKey) { scopeKey = k; ctlSync(); } });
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
  // ---------- the look, in the left panel: preferences only (LOG 2.0, P1). Each choice is drawn as what it does (V3): looks and
  // typefaces in their own faces and colours, layouts and shapes as small pictures, entrances in their own motion. A choice the
  // pointer rests on shows on the picture (D7) and goes back when it leaves; a click keeps it. Quantities are meters with one-word
  // names, drawn as effect cards (V3, V4); a switch carries a dot, a choice among several a tint (V5). A section's note waits behind
  // its i (P5). Controls with no effect in the current look are hidden (P3). All of it is undoable here.
  const CTL = { open: Object.assign({ looks: true }, prefs.ctl || {}) };
  const NOTES = typeof PRESET_NOTES !== "undefined" ? PRESET_NOTES : {};
  const fmtV = (v, st) => (st >= 1 ? String(Math.round(v)) : (+v).toFixed(2));
  /* a meter's one-word name and its one sentence */
  const METER = { size: ["size", "How large the captions are."], weight: ["weight", "Thin to heavy, before the voice acts on it."], width: ["width", "In River mode, set the share of the channel occupied by the writing. In Screen mode, set the line width."],
    maxLines: ["lines", "How many lines a caption holds on screen."], lineHeight: ["leading", "The space between lines."], position: ["height", "Where a phrase sits, from the top of the picture to the bottom."],
    weightAmt: ["heft", "Louder sounds land heavier."], sizeAmt: ["swell", "Louder sounds grow."], lift: ["lift", "Higher notes lift the letters."], tilt: ["lean", "Rising tones tilt words up."],
    stretch: ["open", "Drawn-out words breathe wider."], attack: ["snap", "Hard consonants pop as they land."], emphasis: ["stress", "How readily stressed words turn bold."], trace: ["melody", "A thin line drawing each phrase's tune."],
    semantic: ["themes", "Key ideas take their theme's colour."], recede: ["recede", "Articles and connectors fade toward the ground."],
    linger: ["linger", "How long letters keep moving with the voice after they are spoken."], ripple: ["ripple", "Each sound travels back through the words already on screen."],
    sway: ["sway", "Letters keep riding the melody while the voice goes on."], shimmer: ["shimmer", "Letters tremble with the energy of the voice."], glow: ["glow", "Loud moments flush the letters toward the accent."],
    enterMs: ["entrance", "How long an entrance takes."], ghost: ["upcoming", "How much of a word shows before it is spoken."], pauseBreak: ["break", "The silence, in seconds, that starts a new phrase."],
    hold: ["hold", "Seconds a phrase stays after its last word."], grain: ["grain", "Fresco grain over the stage; 0.16 at most, so the video stays clean."] };

  // ---- a choice previewed on the picture while the pointer rests on it: the look as it would be, with no step in the history and
  // nothing saved; leaving puts it back, a click keeps it (D1: a short rest first, so sweeping across choices changes nothing)
  const LPV = { t: 0, keep: null, el: null, hold: null };
  function pvEnd() { clearTimeout(LPV.t); if (!LPV.keep) return; P = LPV.keep; LPV.keep = null; LPV.el = null; rebuild(); setTimeout(() => { if (!LPV.keep) window.__vcPreview = false; }, 400); }
  function hoverLook(el, patch, on, off) {
    if (touch) return;
    // armed by the pointer's own movement, so content that shifts under a still pointer (a note folding away) previews nothing
    el.addEventListener("pointerenter", (e) => { if (e.pointerType && e.pointerType !== "mouse") return; if (on) on(); });
    el.addEventListener("pointermove", (e) => { if ((e.pointerType && e.pointerType !== "mouse") || el._pv) return; el._pv = true;
      if (LPV.hold === el) return; clearTimeout(LPV.t);
      LPV.t = setTimeout(() => { if (!el.isConnected || LPV.hold === el) return; if (!LPV.keep) LPV.keep = P; LPV.el = el; window.__vcPreview = true; P = Object.assign({}, LPV.keep, scoped(patch(), LPV.keep)); rebuild(); }, LPV.keep ? 40 : 130); });
    el.addEventListener("pointerleave", () => { el._pv = false; if (off) off(); if (LPV.hold === el) LPV.hold = null; clearTimeout(LPV.t); if (LPV.keep) LPV.t = setTimeout(pvEnd, 90); });
  }
  /* a click keeps the choice: the preview ends first, so the step's "before" is the look as it was */
  const pick = (el, fn) => { el.addEventListener("click", () => { pvEnd(); window.__vcPreview = false; LPV.hold = el; fn(); }); return el; };
  window.__vcKept = () => LPV.keep;

  // ---- sections: a name and its i; the note is one hover away (its tip), or a tap on the i on a phone (UI.info)
  function sec(id, title, note, ...kids) {
    const i = h("button", { type: "button", class: "ib-i xsi", "aria-label": `about ${title}`, "data-tip": `${title}\n\n${note}` }, "i"), ni = h("p", { class: "note-i" }, note);
    i.addEventListener("click", (e) => { e.preventDefault(); if (!d.open) d.open = true; }); if (window.UI) UI.info(i, ni);
    const body = h("div", { class: "sb" }, ...kids.filter(Boolean));
    const d = h("details", { "data-sec": id }, h("summary", {}, h("span", { class: "nm" }, title), i), ni, body); if (CTL.open[id]) d.open = true;
    d.addEventListener("toggle", () => { CTL.open[id] = d.open; prefs.ctl = CTL.open; savePrefs(); }); return d;
  }
  const row = (label, ...kids) => h("div", { class: "xrow" }, h("span", { class: "k" }, label), ...kids);
  /* a choice among several, as chips (the chosen one on a tint); draw(el, v) may draw a chip in its own style */
  // the voice's dials: their value now (moved, or the preset's), and the patch that sets them all back to the preset's
  const dialNow = (k) => (P[k] != null && P[k] !== "" ? +P[k] : VC.dialOf(VC.VOICE_FX[P.voiceFx || "clean"] || VC.VOICE_FX.clean, k));
  const dialFmt = (x, d) => (d.step >= 1 ? String(Math.round(x)) : d.step >= 0.1 ? (+x).toFixed(1) : (+x).toFixed(2)) + d.unit;   // Hz whole, dB and seconds to a tenth
  const NODIAL = () => Object.fromEntries(VC.VOICE_DIALS.map((d) => [d.key, null]));
  function ctlOpts(label, key, list, onPick, draw) {
    const o = h("div", { class: "opts" });
    list.forEach(([v, l, tip]) => { const b = h("button", { type: "button", "data-k": key, "data-v": String(v), "aria-pressed": "false" }, h("span", {}, l)); if (tip) b.dataset.tip = `${l}\n\n${tip}`;
      if (draw) draw(b, v); pick(b, () => (onPick ? onPick(v) : look({ [key]: v }, `${label} · ${l}`))); if (!onPick) hoverLook(b, () => ({ [key]: v })); o.append(b); });
    return row(label, o);
  }
  /* a choice drawn as a small picture of its effect; its name in the tip */
  function ctlTiles(label, key, list) {
    const o = h("div", { class: "opts xtiles" });
    list.forEach(([v, l, svg, tip]) => { const b = h("button", { type: "button", class: "xtl", "data-k": key, "data-v": String(v), "aria-pressed": "false", "aria-label": l, "data-tip": tip ? `${l}\n\n${tip}` : l });
      b.innerHTML = svg; pick(b, () => look({ [key]: v }, `${label} · ${l}`)); hoverLook(b, () => ({ [key]: v })); o.append(b); });
    return row(label, o);
  }
  /* chips that play what they do on their own label: "types by" in its unit, "entrance" in its motion, "once typed" in what the
     letters do after; each with the look's other two choices. On a tap, and when the pointer or focus reaches it. */
  const SYL = { letter: "let·ter", syllable: "syl·la·ble", instant: "in·stant", focus: "fo·cus", settle: "set·tle" };
  const unitsOf = (label, unit) => (unit === "word" ? [label] : unit === "syllable" ? (SYL[label] || label).split("·") : [...label]);
  const ENK = { fade: [{ opacity: 0 }, { opacity: 1 }], rise: [{ opacity: 0, transform: "translateY(.55em)" }, { opacity: 1, transform: "none" }],
    scale: [{ opacity: 0, transform: "scale(.35)" }, { opacity: 1, transform: "none" }], blur: [{ opacity: 0, filter: "blur(3px)" }, { opacity: 1, filter: "blur(0px)" }] };
  const AFTER = { live: [{ transform: "none" }, { transform: "translateY(-2.5px)" }, { transform: "translateY(2px)" }, { transform: "translateY(-1.5px)" }, { transform: "translateY(1px)" }, { transform: "none" }],
    settle: [{ transform: "translateY(-3px) scale(1.06)" }, { transform: "translateY(1px)" }, { transform: "none" }],
    breathe: [{ transform: "scale(1)" }, { transform: "scale(1.1)" }, { transform: "scale(1)" }, { transform: "scale(1.1)" }, { transform: "scale(1)" }] };
  function chipPlay(b) {
    if (reduced || !b._lab || !b.isConnected) return; const kind = b._kind, v = b.dataset.v;
    const unit = kind === "unit" ? v : P.unit || "letter", en = kind === "entrance" ? v : P.entrance || "fade", sp = b.firstElementChild;
    sp.replaceChildren(...unitsOf(b._lab, unit).map((u) => h("i", { class: "u" }, u)));
    const U = [...sp.children], gap = unit === "letter" ? 70 : unit === "syllable" ? 170 : 0, dur = Math.max(200, Math.min(700, +P.enterMs || 360)), kf = ENK[en];
    U.forEach((u, k) => u.animate(kf || [{ opacity: 0 }, { opacity: 1 }], { duration: kf ? dur : 1, delay: 60 + k * gap, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" }));
    if (kind === "after" && AFTER[v]) U.forEach((u, k) => u.animate(AFTER[v], { duration: v === "breathe" ? 1700 : 950, delay: 60 + (U.length - 1) * gap + (kf ? dur : 0) + (v === "live" ? k * 55 : 0), easing: "ease-in-out" }));
  }
  const chipMotion = (kind) => (b) => { b._kind = kind; b._lab = b.textContent; b.classList.add("xmo");
    b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") chipPlay(b); });
    b.addEventListener("click", () => chipPlay(b)); b.addEventListener("focus", () => { if (b.matches(":focus-visible")) chipPlay(b); }); };
  /* a switch: on or off, its dot lit when on (a tap on the lit one turns it off) */
  function ctlTog(key, label, tip, onV, offV, apply) {
    const b = h("button", { type: "button", class: "xtg", "data-k": key, "data-v": String(onV), "aria-pressed": "false", "data-tip": `${label}\n\n${tip}` }, label);
    pick(b, () => { const on = String(key === "stage" || key === "history" || key === "cards" || key === "sun" ? +P[key] || 0 : P[key]) === String(onV), v = on ? offV : onV;
      if (apply) apply(v); else look({ [key]: v }, `${label} · ${on ? "off" : "on"}`); });
    return b;
  }
  // ---- effect cards: a quantity drawn as what it does (V3). A card writes its own name with its effect at the amount it holds, in
  // the captions' face; the amount is the band across it, left to right. A tap turns an effect full on (from full, off); a measure
  // (size, lines, a time) is set where the card is tapped. A drag across it sets it, one undo step per gesture; arrows, Home, End and
  // Enter from the keyboard. At rest a card holds a still frame; it moves while the pointer or focus is on it, while it is dragged,
  // and for a moment after a tap (never with reduced motion). The voice in the cards is a made-up one: loudness amp(), pitch pit().
  const FXA = new Set(); let fxRaf = 0, fxGid = 0;
  const amp = (k, t) => 0.5 + 0.5 * Math.sin(t * 2.3 + k * 1.1), pit = (k, t) => Math.sin(t * 1.7 + k * 0.8);
  const nz = (k, f) => { const x = Math.sin(k * 12.9898 + f * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const tf = (e, v) => { if (e.style.transform !== v) e.style.transform = v; };
  const HARD = /[pbtdkgcqxszf]/i;
  /* an entrance at progress q (0..1), as the engine draws it */
  const enStep = (e, en, q) => { q = Math.max(0, Math.min(1, q)); const o = en === "instant" || en === "none" ? (q > 0 ? 1 : 0) : q;
    e.style.opacity = o.toFixed(3); e.style.filter = en === "blur" && q < 1 ? `blur(${((1 - q) * 3).toFixed(2)}px)` : "";
    tf(e, en === "rise" ? `translateY(${((1 - q) * 0.5).toFixed(3)}em)` : en === "scale" ? `scale(${(0.4 + 0.6 * q).toFixed(3)})` : ""); };
  const tSize = (W, a) => { W.style.fontSize = (9 + a * 12).toFixed(1) + "px"; };
  /* each card's drawing: w(word, a, v, t, card, still) and d(letters, a, v, t, card, still); a = amount 0..1, v = the value itself.
     m: a measure (a tap sets it where tapped); x(): an extra mark in the card; txt: its lines when not its name; t0: the still frame */
  const FX = {
    weightAmt: { d: (L, a, v, t) => L.forEach((e, k) => { e.style.fontWeight = Math.round(Math.max(100, Math.min(900, 430 + v * 600 * (amp(k, t) - 0.5)))); }) },
    sizeAmt: { d: (L, a, v, t) => L.forEach((e, k) => tf(e, `scale(${(1 + v * 0.8 * (amp(k, t) - 0.5)).toFixed(3)})`)) },
    lift: { d: (L, a, v, t) => L.forEach((e, k) => tf(e, `translateY(${(-v * 2.6 * pit(k, t)).toFixed(2)}px)`)) },
    tilt: { w: (W, a, v, t) => tf(W, `rotate(${(-v * 7 * (0.6 + 0.4 * Math.sin(t * 1.4))).toFixed(2)}deg)`) },
    stretch: { w: (W, a, v, t) => { W.style.letterSpacing = (v * 0.085 * (0.65 + 0.35 * Math.sin(t * 1.9))).toFixed(3) + "em"; } },
    attack: { t0: 0.49, d: (L, a, v, t) => { const n = L.length, ph = ((t * 1.6) % 1) * n;
      L.forEach((e, k) => { const q = ph - k, p = q >= 0 && q < 1 ? (1 - q) * (1 - q) : 0; tf(e, `scale(${(1 + v * 0.36 * (HARD.test(e.textContent) ? 1 : 0.3) * p).toFixed(3)})`); }); } },
    emphasis: { t0: 0.65, w: (W, a, v, t) => { const on = v > 0 && Math.sin(t * 2.4) > 1 - v * 1.1; W.style.fontWeight = on ? Math.round(560 + 300 * Math.min(1, v + 0.2)) : 420;
      W.style.color = on ? `color-mix(in srgb, var(--accent) ${Math.round(25 + 45 * v)}%, var(--ink))` : ""; } },
    trace: { x: () => { const e = h("span", { class: "fxl" }); e.innerHTML = '<svg viewBox="0 0 64 10" preserveAspectRatio="none" aria-hidden="true"><path pathLength="100" d="M2 7C10 1 16 2 24 5S38 9 44 5 56 1 62 3"/></svg>'; return e; },
      d: (L, a, v, t, c, still) => { c._x.style.opacity = v.toFixed(2); c._x.querySelector("path").style.strokeDashoffset = still ? "0" : String(Math.max(0, 100 - ((t * 60) % 150))); } },
    semantic: { w: (W, a, v) => { W.style.color = `color-mix(in srgb, var(--thc, var(--accent)) ${Math.round(v * 100)}%, var(--ink))`; } },
    recede: { w: (W, a, v) => { W.style.color = `color-mix(in srgb, var(--ink) ${Math.round(100 - v * 60)}%, var(--surface))`; W.style.fontWeight = Math.round(460 - v * 140); tf(W, `scale(${(1 - v * 0.1).toFixed(3)})`); } },
    size: { m: 1, w: tSize }, tSize: { m: 1, w: tSize },
    weight: { m: 1, w: (W, a, v) => { W.style.fontWeight = Math.round(v); } },
    width: { m: 1, x: () => h("span", { class: "fxr" }), d: (L, a, v, t, c) => { c._x.style.width = (v * 100).toFixed(1) + "%"; } },
    maxLines: { m: 1, x: () => h("span", { class: "fxn" }, ...Array.from({ length: 9 }, () => h("i"))), d: (L, a, v, t, c) => [...c._x.children].forEach((e, k) => { e.hidden = k >= Math.round(v); }) },
    lineHeight: { m: 1, txt: ["lead", "ing"], w: (W, a, v) => { W.style.lineHeight = v.toFixed(2); } },
    position: { m: 1, w: (W, a) => tf(W, `translateY(${((a - 0.5) * 22).toFixed(1)}px)`) },
    subRatio: { m: 1, txt: ["title", "subtitle"], d: (L, a, v, t, c) => { c._lines[1].style.fontSize = Math.max(6.5, 13 * v).toFixed(1) + "px"; } },
    enterMs: { m: 1, d: (L, a, v, t, c, still) => { const en = P.entrance || "fade", d = Math.max(0.001, v / 1000), cyc = L.length * 0.11 + d + 0.9, p = still ? 99 : t % cyc;
      L.forEach((e, k) => enStep(e, en, (p - k * 0.11) / d)); } },
    ghost: { d: (L, a, v, t, c, still) => { const n = L.length, now = still ? n / 2 : (t * 2.4) % (n + 2); L.forEach((e, k) => { e.style.opacity = k < now ? "1" : Math.max(0.16, v).toFixed(2); }); } },  // a trace of the unspoken half keeps the name legible at 0
    pauseBreak: { m: 1, d: (L, a) => { const k = Math.ceil(L.length / 2); L.forEach((e, j) => { e.style.marginLeft = j === k ? (1 + a * 15).toFixed(1) + "px" : ""; }); } },
    hold: { m: 1, x: () => h("span", { class: "fxr" }), d: (L, a, v, t, c, still) => { const cyc = v + 1.1, p = still ? 0 : t % cyc, left = v > 0 ? Math.max(0, 1 - p / v) : 0;
      c._x.style.width = (a * left * 100).toFixed(1) + "%"; c._w.style.opacity = still || p < v ? "" : Math.max(0, 1 - (p - v) / 0.3).toFixed(2); } },
    linger: { d: (L, a, v, t, c, still) => { const p = still ? 0.5 : t % 2.8, span = v >= 0.99 ? 1e9 : 0.18 + v * 4;
      L.forEach((e, k) => { const since = p - k * 0.1, kk = since < 0 || v <= 0 ? 0 : Math.max(0, 1 - since / span); tf(e, `translateY(${(-2.6 * kk * Math.sin(t * 8 + k * 1.3)).toFixed(2)}px)`); }); } },
    ripple: { d: (L, a, v, t) => L.forEach((e, k) => tf(e, `translateY(${(-v * 3 * Math.sin(t * 5 - k * 1.1)).toFixed(2)}px)`)) },
    sway: { d: (L, a, v, t) => L.forEach((e, k) => tf(e, `translateY(${(-v * 3.2 * Math.sin(t * 1.5 + k * 0.32)).toFixed(2)}px)`)) },
    shimmer: { d: (L, a, v, t) => { const f = Math.floor(t * 24); L.forEach((e, k) => tf(e, `translate(${(v * 1.3 * nz(k, f)).toFixed(2)}px,${(v * 1.3 * nz(k + 7, f)).toFixed(2)}px)`)); } },
    glow: { d: (L, a, v, t) => L.forEach((e, k) => { e.style.color = `color-mix(in srgb, var(--accent) ${Math.round(v * 100 * (0.5 + 0.5 * Math.sin(t * 3 - k * 0.7)))}%, var(--ink))`; }) },
    grain: { x: () => h("span", { class: "fxgr" }), d: (L, a, v, t, c) => { c._x.style.opacity = (a * 0.9).toFixed(2); } },
  };
  function fxLoop(now) { fxRaf = 0; const t = now / 1000;
    FXA.forEach((c) => { if (!c.isConnected || (!c._live && now > (c._until || 0))) { FXA.delete(c); if (c.isConnected) c._draw(c._t0, true); } else c._draw(t, false); });
    if (FXA.size) fxRaf = requestAnimationFrame(fxLoop); }
  function fxWake(c, ms) { if (ms) c._until = Math.max(c._until || 0, performance.now() + ms); if (reduced) { c._draw(c._t0, true); return; } FXA.add(c); if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop); }
  /* o: label, tip, min, max, step, value, set(v, gesture), format; returns the card, with _m.set(v) for ctlSync and _ghost(v) */
  function fxCard(key, o) {
    const F = FX[key] || {}, m = o.m != null ? o.m : !!F.m, span = o.max - o.min || 1, fmt = o.format || ((x) => fmtV(x, o.step)), lines = F.txt || [o.label];
    const c = h("div", { class: "fxc" + (m ? " ms" : "") + (lines.length > 1 ? " two" : ""), "data-k": key, role: "slider", tabindex: "0", "aria-label": o.label,
      "aria-valuemin": String(o.min), "aria-valuemax": String(o.max), "data-tip": `${o.label}\n\n${o.tip || ""}` });
    const W = h("span", { class: "fxw", "aria-hidden": "true" }), val = h("b", { class: "fxv", "aria-hidden": "true" });
    c._lines = lines.map((ln) => h("span", { class: "ln" }, ...[...ln].map((ch) => h("i", {}, ch)))); W.append(...c._lines);
    const L = [...W.querySelectorAll("i")]; c._w = W; c._t0 = F.t0 || 0.9; c.append(W, val); if (F.x) { c._x = F.x(); c.append(c._x); }
    /* o.log: the dial's position runs on a log scale from min to max (min > 0), so a wide range keeps its fine end; values keep 2 significant figures */
    const pos = o.log ? (v) => Math.log(v / o.min) / Math.log(o.max / o.min) : (v) => (v - o.min) / span;
    const valAt = o.log ? (a) => o.min * Math.pow(o.max / o.min, a) : (a) => o.min + a * span;
    const snap = o.log ? (x) => Math.min(o.max, Math.max(o.min, +(+x).toPrecision(2)))
      : (x) => Math.min(o.max, Math.max(o.min, +(Math.round((x - o.min) / o.step) * o.step + o.min).toFixed(6)));
    let cur = snap(o.value == null ? o.min : o.value), ghost = null, st = null;
    c._draw = (t, still) => { const v = ghost != null ? ghost : cur, a = pos(v); if (F.w) F.w(W, a, v, t, c, still); if (F.d) F.d(L, a, v, t, c, still); };
    function paint() { const a = pos(cur); c.style.setProperty("--a", a.toFixed(4)); c.classList.toggle("z", !m && cur <= o.min); val.textContent = fmt(cur);
      c.setAttribute("aria-valuenow", String(cur)); c.setAttribute("aria-valuetext", fmt(cur)); if (!FXA.has(c)) c._draw(c._t0, true); }
    function set(x, g) { const v = snap(x); if (v === cur) return; cur = v; paint(); o.set(v, g); }
    const at = (e) => { const r = c.getBoundingClientRect(); return valAt(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))); };
    const live = (on) => { c._live = on; if (on) fxWake(c); };
    const idle = () => { if (!st && (touch || !c.matches(":hover")) && !c.matches(":focus-visible") && ghost == null) c._live = false; };
    function tap(e, g) { if (m) { if (e) set(at(e), g); } else set(cur >= o.max ? o.min : o.max, g); fxWake(c, 1800); }
    /* a press that moves sideways drags; one that never moved is a tap on release; any other end (cancel, lost capture, a mouse
       moving with no button held) ends a drag as shown and does nothing for a press */
    function end(e, up) { if (!st) return; const s = st; st = null; c.classList.remove("drag");
      try { if (c.hasPointerCapture(s.id)) c.releasePointerCapture(s.id); } catch (x) { /* gone */ }
      if (up && !s.moved && !s.off) tap(e, s.g); idle(); fxWake(c, 900); }
    c.addEventListener("pointerdown", (e) => { if (e.button) return; st = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, g: ++fxGid }; if (e.pointerType !== "mouse") live(true); });
    c.addEventListener("pointermove", (e) => {
      if (!st) return; if (e.pointerType !== "touch" && !(e.buttons & 1)) { end(e, false); return; }
      if (!st.moved) { const dx = Math.abs(e.clientX - st.x), dy = Math.abs(e.clientY - st.y); if (dy > 8 && dy > dx) st.off = true; if (st.off || dx < 4 || dx < dy) return;
        st.moved = true; try { c.setPointerCapture(st.id); } catch (x) { /* gone */ } c.classList.add("drag"); live(true); }
      e.preventDefault(); set(at(e), st.g); });
    c.addEventListener("pointerup", (e) => end(e, true));
    c.addEventListener("pointercancel", (e) => end(e, false));
    c.addEventListener("lostpointercapture", (e) => end(e, false));
    c.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") live(true); });
    c.addEventListener("pointerleave", () => idle());
    c.addEventListener("focus", () => { c._kg = ++fxGid; if (c.matches(":focus-visible")) live(true); });
    c.addEventListener("blur", () => idle());
    const ks = Math.max(o.step, snap(o.min + span / 20) - o.min);
    c.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (d) set(o.log ? valAt(Math.min(1, Math.max(0, pos(cur) + d / 20))) : cur + d * ks, c._kg); else if (e.key === "Home") set(o.min, c._kg); else if (e.key === "End") set(o.max, c._kg);
      else if (e.key === "Enter" && !m) tap(null, ++fxGid); else return; e.preventDefault(); e.stopPropagation(); fxWake(c, 1200); });
    c._m = { set: (v) => { const x = snap(v); if (x !== cur) { cur = x; paint(); } }, get value() { return cur; } };
    c._ghost = (v) => { ghost = v == null ? null : snap(v); c.classList.toggle("gh", ghost != null); if (ghost != null) { c.style.setProperty("--g", pos(ghost).toFixed(4)); live(true); } else { idle(); fxWake(c); } };
    paint(); return c;
  }
  /* a quantity of the look: its effect card (one-word name, its sentence in the tip) */
  function ctlRange([key, label0, help0, a, b, stp]) {
    const [label, help] = METER[key] || [label0.toLowerCase(), help0];
    return fxCard(key, { label, tip: help || "", min: a, max: b, step: stp, value: P[key] == null ? a : +P[key],
      set: (x, g) => look({ [key]: x }, `${label} · ${fmtV(x, stp)}`, `fx:${key}:${g}`) });
  }
  const fxGrid = (...cards) => h("div", { class: "fxg" }, ...cards.filter(Boolean));
  /* energy: named presets of the five live amounts (linger, ripple, sway, shimmer, glow), built in (DIRECTIONS) or saved here
     (energyPresets, kept in Studio/looks.json). Each preset shows its five amounts as bars in the cards' order; resting on one shows
     its amounts on the cards (a dashed edge) and on the picture. + keeps the five as they are under a name; − forgets a saved one. */
  const LIVE = ["linger", "ripple", "sway", "shimmer", "glow"];
  const myEnergy = () => (typeof energyPresets !== "undefined" && Array.isArray(energyPresets) ? energyPresets : []);
  const ENERGY = () => DIRECTIONS.map((d) => ({ name: d.name.toLowerCase(), v: d.v, note: d.note })).concat(myEnergy().map((e) => ({ id: e.id, name: e.name, v: e.v, note: "A preset saved in the studio." })));
  const enMatch = () => (P.after === "live" ? ENERGY().find((d) => LIVE.every((k) => Math.abs((+P[k] || 0) - (+d.v[k] || 0)) < 0.001)) : null);
  function energyBlock() {
    const cards = LIVE.map((k) => ctlRange(SL["live-sliders"].find((x) => x[0] === k))), chips = h("div", { class: "xenp" });
    const bars = (v) => h("span", { class: "xbars", "aria-hidden": "true" }, ...LIVE.map((k) => h("i", { style: `--h:${(+v[k] || 0).toFixed(2)}` })));
    ENERGY().forEach((d) => { const b = h("button", { type: "button", class: "xep", "data-dir": d.name, "aria-pressed": "false", "data-tip": `${d.name}\n\n${d.note}` }, bars(d.v), h("span", {}, d.name));
      const vals = () => Object.assign({ after: "live" }, d.v);
      pick(b, () => look(vals(), `energy · ${d.name}`)); hoverLook(b, vals, () => cards.forEach((c) => c._ghost(+d.v[c.dataset.k] || 0)), () => cards.forEach((c) => c._ghost(null)));
      chips.append(b); });
    const add = h("button", { type: "button", class: "xep xadd" }, "+");
    add.onclick = () => {
      const em = enMatch();
      if (em && em.id) { if (window.UI) UI.sure(add, () => forget(em), "forget?"); else forget(em); return; }
      if (em) { toast(`already a preset · ${em.name}`); return; }
      const nm = h("input", { placeholder: "name", "aria-label": "Name for these five amounts", maxlength: "30", autocomplete: "off", spellcheck: "false" }), f = h("span", { class: "xep xnew" }, nm);
      let done = false; const fin = (ok) => { if (done) return; done = true;
        if (ok) { const taken = new Set(ENERGY().map((x) => x.name)); let n = nm.value.replace(/\s+/g, " ").trim().toLowerCase() || "mine", m = n, k = 2; while (taken.has(m)) m = `${n} ${k++}`;
          const E = { id: "E" + Date.now().toString(36), name: m, v: Object.fromEntries(LIVE.map((x) => [x, +P[x] || 0])), at: Date.now() };
          energyPresets = myEnergy().concat([E]); if (P.after !== "live") look({ after: "live" }, "once typed · live"); persistLooks(); toast(`energy kept · ${m}`); }
        buildCtl(); };
      nm.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); fin(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fin(false); } });
      nm.addEventListener("blur", () => fin(!!nm.value.trim()));
      if (window.UI && UI.flip) UI.flip(chips, () => add.replaceWith(f)); else add.replaceWith(f); nm.focus();
    };
    const forget = (em) => { energyPresets = myEnergy().filter((x) => x.id !== em.id); persistLooks(); toast(`energy forgotten · ${em.name}`); buildCtl(); };
    chips.append(add);
    return h("div", { class: "xen" }, h("div", { class: "xenh" }, h("span", { class: "k" }, "energy"), h("small", {}, "presets of the five below")), chips, fxGrid(...cards));
  }
  const onlyIf = (el, f) => { el._when = f; return el; };
  /* a look: its name in its own face, on its own ground, with its accent's dot */
  function lookCard(name, pp, saved) {
    const pal = VC.PALETTES[pp.palette] || VC.PALETTES.Blush, acc = VC.themeColors(pal, 1)[0], nm = saved ? saved.name : name;
    const sky = +pp.sun === 3 ? "linear-gradient(#ffbf88,#287356 45%,#082738 65%,#67bfb4)" : +pp.sun === 2 ? "linear-gradient(180deg,#32365d,#ffac78 42%,#a84432 48%,#f1a047 70%,#371932)" : +pp.sun ? "linear-gradient(180deg,#5a3cb8,#c45a8a 38%,#f6a21c 66%,#2a2a1c 70%,#141712)" : pal.bg, lin = +pp.sun ? "#fbf3e4" : pal.ink;  // a sunset look: its sky, and the words in their light ink
    const el = h("button", { type: "button", class: "lk", "data-look": saved ? saved.id : name, style: `--lbg:${sky};--lin:${lin};--c:${acc};font-family:'${pp.font}'`,
      "data-tip": `${nm}\n\n${saved ? "A look saved in the studio." : NOTES[name] || "A look."}` }, h("i", { "aria-hidden": "true" }), nm);
    const own = saved ? "sun" in (saved.params || {}) : "sun" in (VC.PRESETS[name] || {});
    const full = () => Object.assign(VC.params(saved ? saved.params : { preset: name }), kept(), own ? {} : groundKept());
    pick(el, () => look(full(), `look · ${nm}`)); hoverLook(el, full);
    return el;
  }
  /* the ground is chosen apart from the look (under colour): a look that sets no ground of its own keeps the Sunset and its dials */
  const groundKept = () => (+P.sun ? Object.fromEntries(Object.keys(VC.DEFAULTS).filter((k) => /^sun/.test(k)).map((k) => [k, P[k]])) : {});
  /* + saves the current look under a name: the chip grows in place into the name's field (Enter keeps it, Esc lets it go) */
  function saveChip() {
    const b = h("button", { type: "button", class: "lk xadd", "aria-label": "save this look", "data-tip": "save this look\n\nUnder a name, for any recording; it joins these looks." }, "+");
    b.onclick = () => {
      const have = activeLook(); if (have) { toast(`already saved as ${have.name}`); return; }
      const nm = h("input", { placeholder: "name", "aria-label": "Name for the current look", maxlength: "40", autocomplete: "off", spellcheck: "false" }), f = h("span", { class: "lk xnew" }, nm);
      let done = false; const fin = (ok) => { if (done) return; done = true;
        if (ok) { const n = nm.value.replace(/\s+/g, " ").trim() || `${P.preset} · ${P.palette}`, L = { id: "L" + Date.now().toString(36), name: uniqueName(n), params: diff(), at: Date.now() };
          looks.push(L); if (typeof drawLooks === "function") drawLooks(); persistLooks(); toast(`saved · ${L.name}`); }
        buildCtl(); };
      nm.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); fin(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fin(false); } });
      nm.addEventListener("blur", () => fin(!!nm.value.trim()));
      if (window.UI && UI.flip) UI.flip(b.parentNode, () => b.replaceWith(f)); else b.replaceWith(f); nm.focus();
    };
    return b;
  }
  /* theme colours in the captions, on or off (words are themed in the transcript, from their cards) */
  function themeToggles() {
    if (!thList().length) return null;
    const box = h("div", { class: "thg" });
    thList().forEach((n) => { const off = thHidden(n), b = h("button", { type: "button", class: "xthc", "data-th": n, "aria-pressed": String(!off), "aria-label": n, style: `--c:${colOf(n)}`,
        "data-tip": `${n}\n\n${off ? "Hidden in the captions: a tap shows its colour." : "Shown in the captions: a tap hides its colour."}` }, h("i", { class: "xsw" }), h("span", {}, n));
      const cell = h("span", { class: "thcl" }, b);
      // the full name over its neighbours (nothing below moves), toward the side with room
      const wide = () => { const r = cell.getBoundingClientRect(), pr = box.getBoundingClientRect(); b.classList.toggle("rt", r.left + b.scrollWidth > pr.right + 1); b.classList.add("wide"); };
      const narrow = () => b.classList.remove("wide");
      b.addEventListener("pointerenter", wide); b.addEventListener("focus", wide); b.addEventListener("pointerleave", narrow); b.addEventListener("blur", narrow);
      b.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { wide(); setTimeout(narrow, 1400); } });
      pick(b, () => { const st = new Set(P.thOff || []); st.has(n) ? st.delete(n) : st.add(n); look({ thOff: [...st] }, `${n} · colour ${st.has(n) ? "hidden" : "shown"}`); renderAll(); buildCtl(); }); box.append(cell); });
    return h("div", { class: "xthm" }, h("span", { class: "k" }, "colours"), box);
  }
  // small pictures for the layouts and the picture's shapes (1.5 px lines, currentColor)
  const pic = (d, w = 24, hh = 16) => `<svg width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
  const PLACE = [["block", "phrase", pic(`<path d="M6 7h12M8 10.5h8"/>`), "One phrase at a time, in the middle of the picture."],
    ["page", "page", pic(`<path d="M4 3.5h16M4 6.5h16M4 9.5h16M4 12.5h10"/>`), "The words fill a page as they are spoken."],
    ["ticker", "line", pic(`<path d="M2 12h20"/><path d="M17 9.5l2.5 2.5-2.5 2.5" stroke-width="1.2"/>`), "One line along the foot of the picture."],
    ["editorial", "poster", pic(`<path d="M4 5h13M4 10h9" stroke-width="3.2"/>`), "Large words, set to the left."]];
  const SHAPE = [["16:9", "16:9", pic(`<rect x="2" y="3" width="20" height="11" rx="1"/>`), "Wide, as on YouTube."], ["9:16", "9:16", pic(`<rect x="8" y="1" width="8" height="14" rx="1"/>`), "Tall, for Shorts and Reels."],
    ["1:1", "1:1", pic(`<rect x="5" y="1.5" width="13" height="13" rx="1"/>`), "Square."], ["4:5", "4:5", pic(`<rect x="6" y="1" width="11.5" height="14" rx="1"/>`), "Portrait, for a feed."]];
  /* ---- where the text lands: the box on the picture (scene.land from the engine), its guide lines, and the snap -------------------
     The box and the guides show while a format control is moved; the grid switch (per device) keeps them, and then the box is moved
     by dragging it, sized by an edge (one direction) or a corner (both; Shift, or a finger, keeps its proportion). It catches on the
     guides unless Alt is held. A double-click gives the layout's own box back. One undo step per drag. */
  const SIDES = [["left", "left", pic(`<path d="M4 2v12" stroke-width="1"/><path d="M7 5.5h12M7 10.5h7"/>`), "The lines keep to the left of the box."],
    ["center", "centre", pic(`<path d="M12 2v12" stroke-width="1" opacity=".5"/><path d="M6 5.5h12M8.5 10.5h7"/>`), "The lines sit in the middle of the box."],
    ["right", "right", pic(`<path d="M20 2v12" stroke-width="1"/><path d="M5 5.5h12M10 10.5h7"/>`), "The lines keep to the right of the box."]];
  const LAND_KEYS = ["placement", "aspect", "snap", "frame", "size", "width", "maxLines", "lineHeight", "position"];
  const LAND = { el: null, bx: null, t: 0, gx: [], gy: [], drag: false };
  const landView = () => { const ids = scopeIds(); return ids.length ? Object.assign({}, P, viewAt(ids[0])) : P; };
  const landScene = () => { if (typeof scene === "undefined" || !scene) return null; const ids = scopeIds();
    if (ids.length && scene.spans) { const sp = scene.spans.find((x) => x.a <= ids[0] && ids[0] <= x.b); if (sp && sp.scene) return sp.scene; } return scene; };
  const frameNow = () => { const V = landView(), f = V.frame && V.frame[V.aspect]; return Array.isArray(f) && f.length === 4 ? f.map(Number) : null; };
  const alignNow = () => { const V = landView(); return V.snap || (V.placement === "editorial" || V.placement === "ticker" ? "left" : V.align || "center"); };
  const r4 = (x) => Math.round(x * 10000) / 10000;
  const framePatch = (f) => { const V = landView(); return { frame: Object.assign({}, V.frame || {}, { [V.aspect]: f ? f.map(r4) : undefined }) }; };
  function boxEff(k) { if(riverMode())return P[k]; const V = landView(), f = frameNow(), sc = landScene(); if (!f || !sc) return V[k];
    return k === "width" ? f[2] - f[0] : k === "position" ? (f[1] + f[3]) / 2 : sc.maxLines || V.maxLines; }
  /* with a box set by hand, the width, height and lines cards move the box */
  function boxFold(patch) {
    if(riverMode())return patch;
    const f = frameNow(), sc = landScene(); if (!f || !sc || !patch || "frame" in patch || !["width", "position", "maxLines"].some((k) => k in patch)) return patch;
    let [x0, y0, x1, y1] = f; const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    if ("width" in patch) { const w = cl(+patch.width, 0.1, 1), c = cl((x0 + x1) / 2, w / 2, 1 - w / 2); x0 = c - w / 2; x1 = c + w / 2; }
    if ("maxLines" in patch) { const hh = (Math.max(1, +patch.maxLines) * sc.pitchLH) / sc.H + 0.0005, c = (y0 + y1) / 2; y0 = c - hh / 2; y1 = c + hh / 2; }
    if ("position" in patch) { const hh = y1 - y0, c = +patch.position; y0 = c - hh / 2; y1 = c + hh / 2; }
    if (y0 < 0) { y1 -= y0; y0 = 0; } if (y1 > 1) { y0 = Math.max(0, y0 - (y1 - 1)); y1 = 1; }
    return Object.assign({}, patch, framePatch([x0, y0, x1, y1]));
  }
  function gridTog() {
    const b = h("button", { type: "button", class: "xtg", "data-k": "grid", "data-v": "1", "aria-pressed": "false", "data-tip": "grid\n\nIn River mode, show or hide the entire outline, grid and editing handles. In Screen mode, keep the box and guides on the picture. While it is on, drag the box to move it, an edge or a corner to size it." }, "grid");
    b._eff = () => (prefs.grid ? "1" : "0"); b.addEventListener("click", () => { prefs.grid = !prefs.grid; if(!prefs.grid)LAND.editRiver=false; savePrefs(); ctlSync(); landSync(); }); return b;
  }
  function landGuides(sc) {
    const tall = sc.H > sc.W, gx = [0.04, 1 / 3, 0.5, 2 / 3, 0.96], gy = [0.04, 1 / 3, 0.5, 2 / 3, 0.96];
    if (tall && sc.W === 1080 && sc.H === 1920) { gx.push(60 / 1080, 888 / 1080); gy.push(288 / 1920, 1248 / 1920); }   // what the Shorts buttons leave clear
    return [gx, gy];
  }
  const riverMode=()=>+P.sun===3 && P.sunText==="river";
  function pathEdit(path,label){
    SUN.riverDraft=null;
    look({sunRiverPath:path},label);
    dirty=true;
    landSync();
  }
  function pathToggle(){
    if(P.sunRiverPath){pathEdit(null,"Follow live banks");return}
    const frame=SUN.riverFrame;
    if(!frame){toast("Wait for the river to appear");return}
    LAND.editRiver=!!prefs.grid;
    pathEdit(SUN.freezeRiver(frame.ribbon(),frame.view),"Decouple river");
  }
  function riverOverlay(){
    const canvas=LAND.canvas,water=SUN.riverFrame;
    if(!canvas || !water || !riverMode() || thumbOn || compare || !prefs.grid){
      if(canvas && !canvas.hidden){
        canvas.hidden=true;canvas.style.display="none";canvas.style.pointerEvents="none";
        const g=canvas.getContext("2d");
        g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,canvas.width,canvas.height);
        LAND.drawn=null;
      }
      return;
    }
    const path=SUN.riverDraft||P.sunRiverPath;
    const edit=!!path && LAND.editRiver;
    canvas.hidden=false;canvas.style.display="block";
    canvas.style.pointerEvents=edit?"auto":"none";
    canvas.style.cursor=edit?"crosshair":"";
    // Only rasterize guides when the camera, path or control state changed.
    const grid=!!prefs.grid;
    const key=path||water;
    if(LAND.drawn===key && LAND.fraction===P.width && LAND.grid===grid && LAND.edit===edit && LAND.width===cv.width && LAND.height===cv.height)return;
    LAND.fraction=P.width;LAND.drawn=key;LAND.edit=edit;LAND.grid=grid;LAND.width=cv.width;LAND.height=cv.height;
    if(canvas.width!==cv.width)canvas.width=cv.width;
    if(canvas.height!==cv.height)canvas.height=cv.height;
    LAND.mesh=water.mesh?.path===path?water.mesh:SUN.riverMesh(water.ribbon(),path);
    SUN.drawRiverGrid(canvas,LAND.mesh,edit,grid,P.width);
  }
  function riverDown(e){
    if(!e.isPrimary || e.button || !P.sunRiverPath || LAND.moving)return;
    e.preventDefault();e.stopPropagation();
    const canvas=LAND.canvas,rect=canvas.getBoundingClientRect(),mesh=LAND.mesh;
    const K=P.sunRiverPath.knots.map(k=>k.slice());
    const x=e.clientX-rect.left,y=e.clientY-rect.top;
    const point=(t,j)=>{const p=mesh.edge(t);return [clamp(p[j]*rect.width/mesh.r.width,0,rect.width),p[j+1]*rect.height/540]};
    let i=-1,j=0,best=e.pointerType==="touch"?23:13;
    K.forEach(([t],n)=>{
      for(const side of [0,2]){
        const [a,b]=point(t,side),d=Math.hypot(a-x,b-y);
        if(d<best){best=d;i=n;j=side}
      }
    });
    const now=performance.now(),last=LAND.tap;
    LAND.tap=null;
    if(i>0 && i<K.length-1 && last && last.i===i && last.j===j && now-last.time<340){
      K.splice(i,1);pathEdit({...P.sunRiverPath,knots:K},"Remove river pair");return;
    }
    const add=i<0;
    if(add){
      if(K.length>=40)return;
      let t=0;best=Infinity;
      for(let n=1;n<320;n++)for(const side of [0,2]){
        const [a,b]=point(n/320,side),d=Math.hypot(x-a,y-b);
        if(d<best){best=d;t=n/320;j=side}
      }
      i=K.findIndex(k=>k[0]>t);
      if(i<1 || Math.min(t-K[i-1][0],K[i][0]-t)<.002)return;
      K.splice(i,0,mesh.offset(t));
    }
    const start=K[i],p=point(start[0],j),other=point(start[0],2-j);
    const linked=P.sunRiverPath.link;
    let changed=false;
    function move(ev){
      if(ev.pointerId!==e.pointerId)return;
      ev.stopPropagation();
      let dx=ev.clientX-e.clientX+(add?x-p[0]:0),dy=ev.clientY-e.clientY+(add?y-p[1]:0);
      if(!add && !changed && Math.hypot(dx,dy)<2)return;
      changed=true;
      const k=start.slice();
      for(const [axis,value] of [dx,dy].entries()){
        const size=axis?rect.height:rect.width;
        const lo=linked?Math.min(p[axis],other[axis]):p[axis],hi=linked?Math.max(p[axis],other[axis]):p[axis];
        // An offscreen bank has a proxy handle at the viewport edge.
        // Pulling it inward brings the true bank to the pointer. A linked
        // drag translates the whole section even when it spans the viewport.
        const rawX=mesh.edge(start[0])[j]*rect.width/mesh.r.width;
        const delta=axis ? clamp(value,-lo,size-hi)/size :
          linked ? value/size : (clamp(p[0]+value,0,size)-rawX)/size;
        k[j+axis+1]+=delta;
        if(linked)k[3-j+axis]+=delta;
      }
      K[i]=k;
      SUN.riverDraft={...P.sunRiverPath,knots:K.slice()};
      dirty=true;
      if(!LAND.raf)LAND.raf=requestAnimationFrame(()=>{LAND.raf=0;riverOverlay()});
    }
    function end(ev){
      if(ev.pointerId!==e.pointerId)return;
      if(ev.type==='pointerup')move(ev);
      canvas.removeEventListener("pointermove",move);
      for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.removeEventListener(type,end);
      LAND.moving=false;
      if(ev.type==='pointerup' && changed)pathEdit(SUN.riverDraft,add?"Add river pair":"Shape river");
      else {
        if(!changed && !add)LAND.tap={i,j,time:performance.now()};
        SUN.riverDraft=null;dirty=true;riverOverlay();
      }
    }
    LAND.moving=true;canvas.setPointerCapture(e.pointerId);
    canvas.addEventListener("pointermove",move);
    for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,end);
    if(add)move(e);
  }
  function riverControls(){
    const button=(name,label,action,tip)=>pick(h("button",{type:"button",id:"river"+name,"data-tip":tip},label),action);
    const option=(key,label,tip)=>button(key,label,()=>pathEdit({...P.sunRiverPath,[key]:!P.sunRiverPath[key]},label),tip);
    return onlyIf(row("path",h("div",{class:"opts",style:"flex-wrap:wrap"},
      button("Path","decouple",pathToggle,"Freeze the current banks. Reconnect to follow the river again. Undo restores your edits."),
      onlyIf(button("Edit","edit",()=>{if(!prefs.grid){prefs.grid=true;savePrefs()}LAND.editRiver=!LAND.editRiver;ctlSync();riverOverlay()},"Drag handles. Tap to add a pair. Double-tap an interior handle to remove its pair."),()=>!!P.sunRiverPath),
      onlyIf(option("curve","curve","Smooth the deformation between handles."),()=>!!P.sunRiverPath),
      onlyIf(option("link","link","Move both sides together."),()=>!!P.sunRiverPath),
      onlyIf(button("Reset","reset",()=>pathEdit(SUN.freezeRiver(SUN.riverMesh(SUN.riverFrame.ribbon(),P.sunRiverPath).r,P.sunRiverPath.view),"Reset river"),"Restore the original frozen banks."),()=>!!P.sunRiverPath)
    )),riverMode);
  }
  function landBuild() {
    const st = document.getElementById("stage"); if (!st || LAND.el) return;
    const bx = h("div", { class: "bx" }, ...["n", "s", "e", "w", "nw", "ne", "sw", "se"].map((d) => h("b", { "data-h": d })));
    LAND.el = h("div", { class: "xland", "aria-hidden": "true" }, h("div", { class: "gs" }), bx); LAND.bx = bx; st.append(LAND.el);
    LAND.canvas=h("canvas",{"aria-label":"River caption guides",style:"position:absolute;inset:0;width:100%;height:100%;pointer-events:none;touch-action:none;z-index:5"});
    LAND.canvas.hidden=true;LAND.canvas.style.display="none";st.append(LAND.canvas);
    LAND.canvas.addEventListener("pointerdown",riverDown);
    for(const type of ["click","dblclick","pointerup"])LAND.canvas.addEventListener(type,e=>e.stopPropagation());
    if(window.SUN)SUN.onRiver=riverOverlay;
    bx.addEventListener("pointerdown", landDown); bx.addEventListener("dblclick", () => { if (prefs.grid && frameNow()) look(framePatch(null), "text box · the layout's own"); });
  }
  function landPing() { clearTimeout(LAND.t); LAND.until = Date.now() + 1800; LAND.t = setTimeout(landSync, 1850); landSync(); }
  function landSync() {
    landBuild(); const el = LAND.el, sc = landScene(); if (!el) return;
    if(window.SUN)riverOverlay();
    if(riverMode()){el.hidden=true;el.style.display="none";return}
    el.hidden=false;el.style.display="";
    const on = !!sc && !!sc.land && !sc.vv && !(typeof thumbOn !== "undefined" && thumbOn) && (prefs.grid || LAND.drag || Date.now() < (LAND.until || 0));
    el.classList.toggle("on", on); el.classList.toggle("edit", on && !!prefs.grid); if (!sc || !sc.land) return;
    const L = sc.land, pc = (v) => (v * 100).toFixed(3) + "%";
    Object.assign(LAND.bx.style, { left: pc(L.x0 / sc.W), top: pc(L.y0 / sc.H), width: pc((L.x1 - L.x0) / sc.W), height: pc((L.y1 - L.y0) / sc.H) });
    LAND.bx.dataset.snap = alignNow(); LAND.bx.classList.toggle("own", !L.set);
    const [gx, gy] = landGuides(sc), key = gx.join() + "|" + gy.join();
    if (LAND.gk !== key) { LAND.gk = key; LAND.gx = gx; LAND.gy = gy; el.firstChild.replaceChildren(...gx.map((v) => h("i", { class: "g v", style: `left:${pc(v)}` })), ...gy.map((v) => h("i", { class: "g h", style: `top:${pc(v)}` }))); }
  }
  function landDown(e) {
    if (!prefs.grid || (e.pointerType === "mouse" && e.button)) return; const sc = landScene(); if (!sc || !sc.land) return;
    e.preventDefault(); e.stopPropagation();
    const st = document.getElementById("stage").getBoundingClientRect(), hd = e.target.dataset.h || "m", L = sc.land, f0 = [L.x0 / sc.W, L.y0 / sc.H, L.x1 / sc.W, L.y1 / sc.H];
    const w0 = f0[2] - f0[0], h0 = f0[3] - f0[1], minW = 0.1, minH = sc.placement === "ticker" ? h0 : (sc.pitchLH / sc.H) * 1.001, key = "box:" + Date.now(), [gx, gy] = [LAND.gx, LAND.gy], TH = 0.012;
    const near = (v, G) => { let b = null; G.forEach((g) => { if (Math.abs(g - v) < TH && (b == null || Math.abs(g - v) < Math.abs(b - v))) b = g; }); return b; };
    const lit = (xs, ys) => $$(".g", LAND.el).forEach((g) => { const v = parseFloat(g.style.left || g.style.top) / 100, V = g.classList.contains("v") ? xs : ys; g.classList.toggle("hit", V.some((x) => Math.abs(x - v) < 0.0006)); });
    let moved = false, raf = 0, last = null; LAND.bx.setPointerCapture(e.pointerId); LAND.bx.dataset.grab = hd;
    const apply = () => { raf = 0; const ev = last; if (!ev) return;
      let dx = (ev.clientX - e.clientX) / st.width, dy = (ev.clientY - e.clientY) / st.height, [x0, y0, x1, y1] = f0; const free = ev.altKey, hx = [], hy = [];
      if (hd === "m") {
        dx = Math.max(-x0, Math.min(1 - x1, dx)); dy = Math.max(-y0, Math.min(1 - y1, dy));
        if (!free) { const cx = [[x0 + dx, 0], [(x0 + x1) / 2 + dx, 1], [x1 + dx, 2]].map(([v]) => [v, near(v, gx)]).filter((x) => x[1] != null).sort((a, b) => Math.abs(a[0] - a[1]) - Math.abs(b[0] - b[1]))[0];
          if (cx) { dx += cx[1] - cx[0]; hx.push(cx[1]); }
          const cy = [[y0 + dy], [(y0 + y1) / 2 + dy], [y1 + dy]].map(([v]) => [v, near(v, gy)]).filter((x) => x[1] != null).sort((a, b) => Math.abs(a[0] - a[1]) - Math.abs(b[0] - b[1]))[0];
          if (cy) { dy += cy[1] - cy[0]; hy.push(cy[1]); } }
        x0 += dx; x1 += dx; y0 += dy; y1 += dy;
      } else {
        const W = hd.includes("w"), E = hd.includes("e"), N = hd.includes("n"), S = hd.includes("s");
        if (W) x0 = Math.max(0, Math.min(x1 - minW, x0 + dx)); if (E) x1 = Math.min(1, Math.max(x0 + minW, x1 + dx));
        if (N) y0 = Math.max(0, Math.min(y1 - minH, y0 + dy)); if (S) y1 = Math.min(1, Math.max(y0 + minH, y1 + dy));
        if (hd.length === 2 && (ev.shiftKey || ev.pointerType === "touch")) {   // the box keeps its proportion, from the corner across
          let k = Math.max((x1 - x0) / w0, (y1 - y0) / h0); k = Math.max(k, minW / w0, minH / h0);
          k = Math.min(k, (W ? f0[2] : 1 - f0[0]) / w0, (N ? f0[3] : 1 - f0[1]) / h0);
          if (W) x0 = f0[2] - w0 * k; else x1 = f0[0] + w0 * k; if (N) y0 = f0[3] - h0 * k; else y1 = f0[1] + h0 * k;
        } else if (!free) {
          if (W) { const g = near(x0, gx); if (g != null && g <= x1 - minW) { x0 = g; hx.push(g); } } if (E) { const g = near(x1, gx); if (g != null && g >= x0 + minW) { x1 = g; hx.push(g); } }
          if (N) { const g = near(y0, gy); if (g != null && g <= y1 - minH) { y0 = g; hy.push(g); } } if (S) { const g = near(y1, gy); if (g != null && g >= y0 + minH) { y1 = g; hy.push(g); } }
        }
      }
      lit(hx, hy); look(framePatch([x0, y0, x1, y1]), "text box", key); landSync(); };
    const move = (ev) => { if (ev.pointerType !== "touch" && !(ev.buttons & 1)) return end();
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3) return; moved = true; LAND.drag = true; last = ev; if (!raf) raf = requestAnimationFrame(apply); };
    const end = () => { LAND.bx.removeEventListener("pointermove", move); ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => LAND.bx.removeEventListener(t, end));
      if (raf) { cancelAnimationFrame(raf); apply(); } LAND.drag = false; delete LAND.bx.dataset.grab; lit([], []); landSync(); };
    LAND.bx.addEventListener("pointermove", move); ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => LAND.bx.addEventListener(t, end));
  }
  TXI.hooks.push(() => landSync());
  function buildCtl() {
    pvEnd(); const host = $("#txctl"); host.replaceChildren();
    // look
    const looksBox = h("div", { class: "xlks", id: "txlooks" });
    Object.keys(VC.PRESETS).forEach((n) => looksBox.append(lookCard(n, VC.params({ preset: n }))));
    (looks || []).forEach((L) => looksBox.append(lookCard(L.name, VC.params(L.params), L)));
    looksBox.append(saveChip());
    host.append(sec("looks", "look", "The look of the whole recording outside its stretches. For a stretch, select words in the transcript and pick a look there.", looksBox));
    // colour
    const pals = h("div", { class: "pals" });
    Object.entries(VC.PALETTES).forEach(([n, pal]) => { const b = h("button", { type: "button", class: "pal", "data-k": "palette", "data-v": n, "aria-label": n, "data-tip": n.toLowerCase(), "aria-pressed": "false", style: `--g:conic-gradient(${pal.bg} 0 50%, ${VC.themeColors(pal, 1)[0]} 50% 75%, ${pal.ink} 75%)` });
      pick(b, () => look({ palette: n }, `colour · ${n.toLowerCase()}`)); hoverLook(b, () => ({ palette: n })); pals.append(b); });
    const grounds = window.SUN ? ctlOpts("ground", "sun", [[0, "plain", "The look's own paper under the captions."], [1, "sunset", "A meadow at sunset under the captions, lit by it: gold at the first word, night at the last. Any look keeps it until plain is chosen."], [2, "Infinite Desert", "Fly over new dunes through daylight, dust and starlight. Phase markers set the hour by hand."], [3, "Amazon Mirage", "Fly the river as a crystalline city emerges from the forest."]], null,
      (b, v) => b.prepend(h("i", { class: "xgsw", "aria-hidden": "true", style: +v === 3 ? "background:linear-gradient(#ffc996,#237857 44%,#082738 66%,#75cfce)" : +v === 2 ? "background:linear-gradient(180deg,#32365d,#ffac78 42%,#a84432 48%,#f1a047 70%,#371932)" : v ? "background:linear-gradient(180deg,#5a3cb8,#c45a8a 38%,#f6a21c 66%,#2a2a1c 70%,#141712)" : "background:var(--pbg,var(--surface))" }))) : null;
    host.append(sec("colour", "colour", "The ground, the ink and the accent of the captions. On the sunset ground the lighter of the palette's two inks writes the words.", grounds, pals));
    // type: every face as Aa in itself; the name of the one under the pointer (or the chosen one) on the line under them
    const fonts = h("div", { class: "fonts" }), fname = h("p", { class: "fnm", "aria-live": "polite" });
    const showF = (n) => { const f = VC.FONTS[n] || {}; fname.replaceChildren(h("b", { style: `font-family:'${n}'` }, n), f.label ? ` · ${f.label.toLowerCase()}` : ""); };
    Object.entries(VC.FONTS).forEach(([n]) => { const b = h("button", { type: "button", class: "fo", "data-k": "font", "data-v": n, "aria-pressed": "false", "aria-label": n, style: `font-family:'${n}'` }, "Aa");
      pick(b, () => look({ font: n }, `type · ${n}`)); hoverLook(b, () => ({ font: n }), () => showF(n), () => showF(curFont())); b.addEventListener("focus", () => showF(n)); b.addEventListener("blur", () => showF(curFont())); fonts.append(b); });
    showF(curFont()); fname._sync = () => showF(curFont());
    const W = SL["look-sliders"].find((x) => x[0] === "weight");
    host.append(sec("type", "type", "The typeface of the captions. The voice moves its weight from here.", fonts, fname, W ? fxGrid(ctlRange(W)) : null));
    // format
    const sideRow = ctlTiles("snap", "snap", SIDES); $$("[data-k=snap]", sideRow).forEach((b) => { b._eff = () => alignNow(); });
    sideRow.lastChild.append(gridTog());
    // Swap only the landscape settings. Keep both versions, including any
    // hand-edited points, while leaving the transcript and audio untouched.
    const arrangementButton = pick(h("button", {type:"button", id:"riverSwap"}), () => {
      const a = P.sunArrangement;
      if (!a) return;
      const before = {};
      for (const k of Object.keys(a.before)) if (k.startsWith("sun") && k !== "sunArrangement") before[k] = P[k];
      const patch = Object.fromEntries(Object.keys(before).map(k => [k, a.before[k]]));
      patch.sunArrangement = {name:a.name,active:!a.active,before};
      look(patch, a.active ? "previous landscape" : a.name);
    });
    const fmtSec = sec("format", "format", "Where the captions sit, how much shows at once, and the picture's shape. With the grid on, the box on the picture can be dragged, and sized by its edges and corners.",
      onlyIf(row("version", h("div", {class:"opts"}, arrangementButton)), () => !!P.sunArrangement),
      onlyIf(ctlOpts("text", "sunText", [
        ["screen", "screen", "Keep captions in the usual layout."],
        ["river", "river", "Float each phrase downstream. The channel bends the type and its reflection follows the water."]]),
        () => +P.sun === 3),
      onlyIf(ctlOpts("motion","sunRiverMotion",[
        ["follow","follow","Flow from the distant bend toward the viewer."],
        ["reverse","reverse","Recede from the foreground toward the horizon."],
        ["classic","left → right","Reveal words across the river. Set text speed to add vertical drift."],
        ["original","original","Float one timed caption group downstream in the original framing."]]),riverMode),
      onlyIf(ctlOpts("reading","sunRiverRead",[
        ["ahead","read ahead","Show upcoming words before the voice reaches them."],
        ["spoken","as spoken","Keep each word hidden until its onset."]]),()=>riverMode() && P.sunRiverMotion!=="original"),
      onlyIf(row("exits",h("div",{class:"opts"},ctlTog("sunRiverExits","caption exits",
        "Clear text on caption boundaries. Original stays within its timed caption.",1,0))),riverMode),
      onlyIf(ctlOpts("clear by","sunRiverGroup",[
        ["caption","caption","Follow phrase breaks, or paragraphs in page layout."],
        ["line","line","Clear each wrapped line separately."],
        ["paragraph","paragraph","Use transcript paragraphs. Original still replaces each phrase."]]),()=>riverMode() && +P.sunRiverExits===1),
      onlyIf(ctlOpts("exit","sunRiverExit",[
        ["cut","cut","Remove at the boundary."],["fade","fade","Fade smoothly."],
        ["dissolve","dissolve","Break into pixels."],["evaporate","evaporate","Lift and disperse each letter."]]),()=>riverMode() && +P.sunRiverExits===1),
      onlyIf(h("div",{id:"riverMaterial"}),riverMode),
      riverControls(),
      ctlTiles("layout", "placement", PLACE), ctlTiles("shape", "aspect", SHAPE), sideRow,
      fxGrid(...SL["look-sliders"].filter((x) => x[0] !== "weight").map((x) => { const c = x[0] === "position" ? onlyIf(ctlRange(x), () => P.placement === "block" || !!frameNow()) : ctlRange(x);
        if (x[0] === "width" || x[0] === "position" || x[0] === "maxLines") c._eff = () => boxEff(x[0]); return c; })));
    fmtSec.addEventListener("pointerdown", (e) => { if (e.target.closest(".sb")) landPing(); }); fmtSec.addEventListener("keydown", (e) => { if (e.target.closest(".sb")) landPing(); });
    host.append(fmtSec);
    host.append(sec("voice", "voice", "How loudness, pitch and stress shape the letters. Each card draws its effect on its own name, at its amount (the band); a tap turns it full on or off, a drag sets it.",
      fxGrid(...SL["voice-sliders"].map(ctlRange))));
    host.append(sec("meaning", "meaning", "Theme colours, the little words, definition cards and fillers.", fxGrid(...SL["meaning-sliders"].map(ctlRange)),
      h("div", { class: "xrow" }, h("span", { class: "k" }, "show"), h("div", { class: "opts" },
        ctlTog("cards", "cards", "A checked glossary term's definition shows as a card beside the captions.", 1, 0, (v) => look({ cards: v }, `definition cards · ${v ? "on" : "off"}`)),
        ctlTog("fillers", "fillers", "Um, uh and the like stay in the captions.", "show", "hide", (v) => look({ fillers: v }, `fillers · ${v === "show" ? "shown" : "hidden"}`)))),
      themeToggles()));
    // motion: the chips play their own motion; energy as presets of the five live cards
    const MS = SL["motion-sliders"], ms = (k) => ctlRange(MS.find((x) => x[0] === k));
    host.append(sec("motion", "motion", "How words arrive, move with the voice, and stay. The chips play what they do; energy's presets set the five cards under them.",
      ctlOpts("types by", "unit", [["letter", "letter", "Letter by letter, as each is spoken."], ["syllable", "syllable", "A syllable at a time."], ["word", "word", "A whole word at a time."]], null, chipMotion("unit")),
      ctlOpts("entrance", "entrance", [["instant", "instant"], ["fade", "fade"], ["rise", "rise"], ["scale", "grow"], ["blur", "focus"]], null, chipMotion("entrance")),
      fxGrid(onlyIf(ms("enterMs"), () => P.entrance !== "instant" && P.entrance !== "none"), ms("ghost")),
      ctlOpts("once typed", "after", [["live", "live", "Letters keep answering the voice."], ["settle", "settle", "Letters come to rest."], ["breathe", "breathe", "Letters breathe with the loudness."]], null, chipMotion("after")),
      energyBlock(),
      ctlOpts("phrases", "phrasing", [["pause", "pauses", "A new phrase at each pause."], ["syntax", "syntax", "A new phrase at each sentence."]]),
      fxGrid(ms("pauseBreak"), ms("hold"))));
    { const sc = (key, label, tip, min, max, step) => fxCard(key, { label, tip, min, max, step, value: P[key] == null ? VC.DEFAULTS[key] : +P[key],
        set: (x, g) => look({ [key]: x }, `${label} · ${fmtV(x, step)}`, `fx:${key}:${g}`) });
      const fxs = Object.entries(VC.VOICE_FX).map(([k, f]) => [k, f.name, f.note]), sunOn = () => +P.sun > 0;
      const credit = h("p", { class: "xhint xcredit" }, "The evening's sound: field recordings by ", h("a", { href: "https://freesound.org/people/klankbeeld/", target: "_blank", rel: "noopener" }, "klankbeeld"),
        " on freesound.org (Attribution 4.0), one for each phase of the sunset.");
      host.append(sec("sound", "sound", "Noise reduction for the video (the studio plays the matching copy), the voice's processing, the evening's sound on the Sunset ground, and music for your own listening.",
        ctlOpts("noise", "denoise", [["off", "original", "The recording as it is."], ["light", "light", "A light noise reduction."], ["full", "full", "A full noise reduction."], ["deep", "deep", "A deeper noise reduction that also turns down breath and wind hitting the microphone between words. Only for recordings that have this copy."]]),
        ctlOpts("voice", "voiceFx", fxs, (v) => look(Object.assign({ voiceFx: v }, NODIAL()), `voice · ${VC.VOICE_FX[v].name}`)),
        onlyIf(h("div", { class: "xrow xback" }, (() => { const b = h("button", { type: "button", class: "tile", "data-a": "voiceback", "data-tip": "back to the preset\n\nThe dials go back to where the chosen preset puts them." }, "back to the preset");
          b.onclick = () => look(NODIAL(), `voice · back to ${VC.VOICE_FX[P.voiceFx || "clean"].name}`); return b; })()), () => VC.dialSet(P)),
        fxGrid(...VC.VOICE_DIALS.map((d) => { const c = fxCard(d.key, { label: d.label, tip: d.tip, min: d.min, max: d.max, step: d.step, format: (x) => dialFmt(x, d),
            value: dialNow(d.key), set: (x, g) => look({ [d.key]: x }, `voice · ${d.label.replace(/\u00a0/g, " ")} · ${dialFmt(x, d)}`, `fx:${d.key}:${g}`) });
          c._eff = () => dialNow(d.key); return d.key === "voiceSize" ? onlyIf(c, () => !!(VC.voiceSpec(P).rev)) : c; })),
        onlyIf(fxGrid(sc("voiceAmt", "processed", "How much of the processed voice against the voice as recorded.", 0, 1, 0.05)), () => Object.keys(VC.voiceSpec(P)).length > 0),
        h("div", { class: "xrow" }, h("span", { class: "k" }, "space"), h("div", { class: "opts" }, ctlTog("spOn", "in space", "The voice placed around you, for headphones: left and right, height and distance. On the Sunset ground it climbs into the sky and draws away as the evening darkens.", 1, 0,
          (v) => look({ spOn: v }, `voice in space · ${v ? "on" : "off"}`)))),
        onlyIf(fxGrid(...VC.SPATIAL_DIALS.map((d) => fxCard(d.key, { label: d.label, tip: d.tip, min: d.min, max: d.max, step: d.step, format: (x) => dialFmt(x, d),
          value: P[d.key] == null ? VC.DEFAULTS[d.key] : +P[d.key], set: (x, g) => look({ [d.key]: x }, `space · ${d.label} · ${dialFmt(x, d)}`, `fx:${d.key}:${g}`) }))), () => +P.spOn === 1),
        onlyIf(fxGrid(sc("sunAmb", "evening", "The level of the evening's sound: a meadow in the afternoon, birdsong before sunset, crickets at dusk, the field at night, following the hour. A little lower while the voice speaks.", 0, 1, 0.05),
          sc("sunAmbDuck", "step back", "How far the evening's sound steps back while the voice is loud: not at all at the left, almost away at the right.", 0, 1, 0.05),
          sc("sunAmbTone", "tone", "The evening's sound from dark and far (the top closed) at the left to open at the right.", 0, 1, 0.05)), sunOn),
        onlyIf(credit, sunOn),
        h("div", { class: "xrow" }, h("span", { class: "k", "data-tip": "under the voice\n\nAn audio file in the video, under the voice: music, or the sound of a place." }, "under the voice"), h("div", { class: "opts xsnd", id: "txsnd" })),
        h("div", { class: "xrow" }, h("span", { class: "k" }, "music")), window.VSND ? VSND.musicPanel() : null));
      setTimeout(() => { if (TXI.track) TXI.track.draw(); }, 0); }
    const VT = window.VVTokens;
    if (VT) { const on = () => +P.stage === 1;
      host.append(sec("stage", "stage", "Via Voce's stage around the captions: slides, ground, idiom and grain.",
        h("div", { class: "xrow" }, h("span", { class: "k" }, "stage"), h("div", { class: "opts" },
          ctlTog("stage", "stage", "Slides, cards and tetris around the captions.", 1, 0, (v) => look(v && !(P.preset || "").startsWith("Via Voce") ? Object.assign(VC.params({ preset: "Via Voce" }), kept()) : { stage: v }, `stage · ${v ? "on" : "off"}`)),
          onlyIf(ctlTog("history", "history", "Spoken phrases fade back rather than leave.", 1, 0, (v) => look({ history: v }, `history · ${v ? "fades" : "off"}`)), on))),
        onlyIf(ctlOpts("ground", "vvTheme", Object.entries(VT.themes).map(([k, t]) => [k, t.name.toLowerCase()]), (v) => look({ vvTheme: v, palette: VT.themes[v].name }, `ground · ${VT.themes[v].name.toLowerCase()}`)), on),
        onlyIf(ctlOpts("idiom", "vvIdiom", Object.entries(VT.idioms).map(([k, t]) => [k, t.name.toLowerCase()])), on),
        onlyIf(ctlOpts("voice", "vvVoice", [["body", "mono"], ["display", "broadside"]]), on),
        onlyIf(ctlOpts("upcoming", "upcoming", [["hidden", "hidden"], ["muted", "muted"]]), on),
        onlyIf(fxGrid(ctlRange(["grain", "Fresco grain", "", 0, 0.16, 0.01])), on),
        h("p", { class: "xhint", id: "txslides" }))); }
    if (window.SUN) { const on = () => +P.sun > 0;
      /* a dial with a line in the day row (P.sunAuto, the Infinite Desert): its card shows the value at the playhead, and
         moving the card moves the whole line by as much (the speed's by as many times) */
      const lineOf = (key) => { const A = +P.sun >= 2 && P.sunAuto && P.sunAuto[key]; return Array.isArray(A) && A.length && typeof scene !== "undefined" && scene && SUN.dialAt ? A : null; };
      const dialSet = (key, label, x, txt, g) => { const A = lineOf(key);
        if (!A) return look({ [key]: x }, `${label} · ${txt}`, `fx:${key}:${g}`);
        const d = SUN.linesFor(P.sun).find((q) => q[0] === key), now = SUN.dialAt(scene, key, au.currentTime || 0);
        const K = A.map(([t, v]) => [t, d[4] ? +clamp(v * x / Math.max(now, 1e-6), d[2], d[3]).toPrecision(3) : Math.round(clamp(+v + x - now, d[2], d[3]) * 1000) / 1000]);
        look({ sunAuto: Object.assign({}, P.sunAuto, { [key]: K }) }, `${label} line · ${txt} here`, `fx:${key}:${g}`); };
      const lined = (c, key) => { c._eff = () => { const A = lineOf(key); c.classList.toggle("lined", !!A); return A ? SUN.dialAt(scene, key, au.currentTime || 0) : P[key]; }; return c; };
      const card = (key, label, tip, min, max, step) => lined(fxCard(key, { label, tip, min, max, step, value: P[key] == null ? VC.DEFAULTS[key] : +P[key],
        set: (x, g) => dialSet(key, label, x, fmtV(x, step), g) }), key);
      const dialGrid = dials => fxGrid(...dials.map(([key, label, tip, min, max, log]) => log
        ? lined(fxCard(key, { label, tip, min, max, step: .01, log: true, value: P[key] == null ? VC.DEFAULTS[key] : +P[key], format: (x) => `${+x.toPrecision(2)}×`,
          set: (x, g) => dialSet(key, label, x, `${+x.toPrecision(2)}×`, g) }), key)
        : card(key, label, tip, min, max, .05)));
      const landscapeGrid = dials => {
        const grid = dialGrid(dials);
        grid.style.gridTemplateColumns = "repeat(3, minmax(0, 1fr))";
        return grid;
      };
      const textSpeed=lined(fxCard("sunRiverSpeed",{
        label:"text speed",tip:"Only the writing moves. Positive follows the selected motion, negative reverses it, zero holds the line.",
        min:-3,max:3,step:.05,value:1,format:x=>Number(x.toFixed(2))+"×",
        set:(x,g)=>dialSet("sunRiverSpeed","text speed",x,x+"×",g)
      }),"sunRiverSpeed");
      const speedNow=textSpeed._eff;
      textSpeed._eff=()=>speedNow()??(P.sunRiverMotion==="classic"?0:1);
      const riverBend=lined(fxCard("sunRiverBend",{
        label:"river grid",tip:"How strictly the writing follows the river’s grid. At 0% it lies on a flat page, at 100% it is bent fully onto the water.",
        min:0,max:1,step:.01,value:P.sunRiverBend==null?1:+P.sunRiverBend,format:x=>Math.round(x*100)+"%",
        set:(x,g)=>dialSet("sunRiverBend","river grid",x,Math.round(x*100)+"%",g)
      }),"sunRiverBend");
      onlyIf(riverBend,()=>P.sunRiverMotion!=="original");
      fmtSec.querySelector("#riverMaterial").append(fxGrid(textSpeed,card("sunRiverMaterial","water blend",
        "At zero, only perspective affects the text. Raise it to inherit the river’s light, opacity, reflections and ripples.",0,1,.01),riverBend));
      const desertGrid = landscapeGrid(SUN.desertDials);
      const amazonOn = () => +P.sun === 3;
      const materialKey = /(?:Alpha|Reflect|Crystal)$/;
      const controls = SUN.riverDials.filter(([k]) => !materialKey.test(k) && k!=="sunRiverMaterial");
      const riverGrid = landscapeGrid(controls.filter(([k]) => !k.startsWith("sunFig")));
      const figGrid = landscapeGrid(controls.filter(([k]) => k.startsWith("sunFig")));
      // The selected surface is panel state only. Each dial keeps its own
      // parameter, undo history and automation line when switching surfaces.
      const surfaces = { Leaf: "foliage", Vine: "vines", Fig: "fig roots", Water: "water", Bank: "banks", Tower: "city", Sky: "sky" };
      const choices = h("div", { class: "opts" }), surfacesUI = [];
      const selectSurface = name => {
        CTL.surface = name;
        for (const { key, chip, grid } of surfacesUI) {
          chip.setAttribute("aria-pressed", String(key === name));
          grid.hidden = key !== name;
        }
      };
      for (const [key, label] of Object.entries(surfaces)) {
        const chip = pick(h("button", { type: "button" }, h("span", {}, label)), () => selectSurface(key));
        choices.append(chip);
        const grid = landscapeGrid(SUN.riverDials.filter(([k]) => k.startsWith("sun" + key) && materialKey.test(k))
          .map(([k, title, tip, ...range]) => [k, title.split(" ").pop(), label + " · " + tip, ...range]));
        grid.setAttribute("role", "group");
        grid.setAttribute("aria-label", label);
        surfacesUI.push({ key, chip, grid });
      }
      selectSurface(CTL.surface || "Leaf");
      const saveFrame = h("button", { type: "button", "data-tip": "Save the landscape at the playhead as editable SVG, before caption and WebGL effects." }, h("span", {}, "save SVG"));
      pick(saveFrame, () => {
        if (!scene) return;
        const svg = SUN.amazonSVG(scene, au.currentTime || 0);
        const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
        h("a", { href: url, download: "Amazon-Mirage.svg" }).click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      });
      host.append(onlyIf(sec("sunset", "sunset", "The landscape under the captions, chosen as the ground under colour. The arrows at the picture's edges, or [ and ], step a paragraph with a turn of flames.",
        onlyIf(fxGrid(card("sunTex", "texture", "From clean and fine to raw, coarse and shivering.", 0, 1, 0.01),
          card("sunNight", "night", "From a warm, open evening to a deep blue one. The hour still runs under it.", 0, 1, 0.01),
          card("sunFlow", "flow", "From a still evening to a molten one in a hard wind.", 0, 1, 0.01)), on),
        onlyIf(desertGrid, () => +P.sun === 2),
        onlyIf(ctlOpts("view", "sunView", [[0, "waterline"], [1, "canopy"], [2, "aerial"]]), amazonOn),
        onlyIf(row("weather",h("div",{class:"opts"},ctlTog("sunStorm","heavy rain",
          "Storm light, windblown sheets of rain, mist and river spray. Turn off to uncover the original scene.",1,0))),amazonOn),
        onlyIf(landscapeGrid(SUN.weatherDials),()=>amazonOn() && !!+P.sunStorm),
        onlyIf(riverGrid, amazonOn),
        onlyIf(ctlOpts("palette", "sunPal", [["", "night's", "The palette the night dial chooses."]].concat(SUN.palettes.map((n) => [n, n]))), on),
        onlyIf(ctlOpts("words", "sunDepth", [["among", "among", "The nearest seed heads cross in front of the words."], ["front", "in front", "Nothing stands in front of the words."]]), on),
        onlyIf(ctlOpts("letters", "sunLetters", [["drawn", "drawn", "The browser's letters, lit by the scene."],
          ["stamped", "stamped", "Each letter cut into the scene's own pixels, dithered at its edges and inked round, like a sprite of the field."],
          ["sown", "sown", "Each letter grown out of the grain: pitted and eaten at the edges by the same pixels as the grass, reseeded as it boils."],
          ["cel", "cel", "Each letter a cel of the field: its outline from the font file, boiling with the meadow, inked and shaded on the side away from the sun. A variable font's other axes follow the field (Workbench bleeds as night comes, Handjet's elements follow the flow, Doto's dots round off when clean)."],
          ["ember", "ember", "The letters give light: lit from within, their glow falls on the ground around them, stronger as the night comes, and their edges flicker."]]), on),
        onlyIf(fxGrid(card("sunCouple", "coupling", "How far the words and the field act on each other: each spoken word sends a ring of wind through the grass, the words hold the grass and the mist a little away, and the gusts and the cursor's wind move the words. At 0 they stand apart.", 0, 1, 0.01),
          card("sunWordTex", "on words", "How far the scene's texture acts on the captions: its pixel grain, flow, boil and colour steps. At 0 the words stay crisp.", 0, 1, 0.01)), on),
        onlyIf(fxGrid(card("sunLit", "lit", "How far the scene's light acts on the words. At 0 they keep their own colours.", 0, 1, 0.05),
          card("sunContrast", "contrast", "The least contrast the words keep against what lies behind them, lighter or darker as the hour needs.", 1, 7, 0.1),
          card("sunMist", "mist", "How much mist lies in the field and over the words near the horizon.", 0, 2, 0.05),
          card("sunWind", "wind", "How fast the air moves: clouds, mist, gusts in the grass.", 0, 3, 0.05),
          card("sunLife", "life", "Birds, fireflies and stars: fewer or more.", 0, 2, 0.05)), on)), on));
      host.append(
        onlyIf(sec("amazon-fig", "strangler fig", "Roots descend from crowns and rooftops. Growth sets their starting length. Spread adds growth over the recording. Set it to zero to hold the stage.", figGrid), amazonOn),
        onlyIf(sec("amazon-materials", "materials", "Choose a surface to adjust its opacity, reflection and crystal facets. Each setting can follow its own line in the day row.",
          row("surface", choices), ...surfacesUI.map(({ grid }) => grid),
          row("frame", h("div", { class: "opts" }, saveFrame))), amazonOn));
    }
    ctlSync();
  }
  function ctlSync() {
    const ids = scopeIds(); scopeUI(ids);
    if (!ids.length) return ctlSync0();
    const keep = P; P = Object.assign({}, P, viewAt(ids[0])); try { ctlSync0(true); } finally { P = keep; } renderUI();
  }
  function ctlSync0(noUI) {
    const host = $("#txctl"); if (!host || !host.firstChild) return;
    const path=host.querySelector("#riverPath");
    if(path){
      path.textContent=P.sunRiverPath?"reconnect":"decouple";
      host.querySelector("#riverEdit").textContent=LAND.editRiver?"done":"edit";
      for(const key of ["link","curve"])host.querySelector("#river"+key).setAttribute("aria-pressed",String(!!P.sunRiverPath?.[key]));
    }
    const swap = host.querySelector("#riverSwap");
    if (swap && P.sunArrangement) {
      swap.textContent = P.sunArrangement.active ? "previous landscape" : P.sunArrangement.name;
      swap.dataset.tip = "Switch landscapes. Both sets of automation points are kept.";
    }
    const title = host.querySelector("[data-sec=sunset] summary .nm");
    if (title) title.textContent = +P.sun === 3 ? "Amazon Mirage" : +P.sun === 2 ? "Infinite Desert" : "sunset";
    $$("[data-k]", host).forEach((el) => {
      const k = el.dataset.k, v = el._eff ? el._eff() : P[k];
      if (el._m) { if (v != null && !isNaN(+v)) el._m.set(+v); }
      else if (el.dataset.v != null) el.setAttribute("aria-pressed", String(String(k === "stage" || k === "history" || k === "cards" || k === "sun" ? +v || 0 : v) === el.dataset.v));
    });
    $$("*", host).forEach((el) => { if (el._when) { const sh = !!el._when(); if (el.hidden === sh) el.hidden = !sh; } });
    host.style.setProperty("--cf", `'${P.font}'`); host.style.setProperty("--pbg", (VC.PALETTES[P.palette] || {}).bg || ""); const th0 = thList()[0]; host.style.setProperty("--thc", th0 ? colOf(th0) : "var(--accent)");
    const em = enMatch(); $$("[data-dir]", host).forEach((b) => b.setAttribute("aria-pressed", String(!!em && b.dataset.dir === em.name)));
    const ad = $(".xep.xadd", host); if (ad && !ad.classList.contains("sure")) { const mine = !!(em && em.id); ad.hidden = !!em && !mine; ad.textContent = mine ? "−" : "+";
      ad.setAttribute("aria-label", mine ? `forget the preset ${em.name}` : "keep these five as a preset");
      ad.dataset.tip = mine ? `forget ${em.name}\n\nThe amounts stay as they are; only the preset goes.` : "keep as a preset\n\nThe five amounts below, under a name, for any recording."; }
    const al = activeLook(), cur = al ? al.id : null, plain = Object.keys(diff()).length <= 1;
    $$("#txlooks .lk[data-look]", host).forEach((c) => { const on = cur ? c.dataset.look === cur : plain && c.dataset.look === P.preset; c.classList.toggle("q-on", on); c.classList.toggle("q-near", !on && !cur && c.dataset.look === P.preset); c.setAttribute("aria-pressed", String(on)); });
    const fn = $(".fnm", host); if (fn && fn._sync && (touch || !host.querySelector(".fo:hover"))) fn._sync();   // a touch leaves :hover on the tapped face
    const sl = $("#txslides"); if (sl) { const d = Array.isArray(P.deck) ? P.deck : (data && data.deck) || []; sl.textContent = d.length ? `${plural(d.length, "slide")} · on the video view's timeline` : "no slides yet · the video view's timeline adds them, or asks Claude for a draft"; }
    landSync();
    if (!noUI) renderUI();
  }
  /* the thumbnail's controls (studio.html's panel, beside or under the picture in the thumbnail view) in the looks panel's idiom:
     looks as chips in their own colours, colours as their three inks, faces as Aa, layouts and shapes as pictures, quantities as
     effect cards. The panel's own controls stay underneath (hidden), so its code and the classic page keep working. */
  const TMETER = { tSize: ["title", "The title's size; long text shrinks to fit."], subRatio: ["subtitle", "The subtitle's size, relative to the title."],
    lineHeight: ["leading", "The space between lines."], position: ["height", "Where the text sits on the image, for the phrase and page layouts."], trace: ["melody", "The divider draws the title's tune as it was spoken."] };
  function thumbDress() {
    const pt = document.getElementById("p-thumb"); if (!pt || pt._dressed || typeof drawThumbLooks !== "function") return; pt._dressed = true; pt.classList.add("xdress");
    const byId = (id) => document.getElementById(id), seg = (id) => byId(id);
    // colours: their ground, accent and ink
    $$("#tPalettes .swatch", document).forEach((b) => { const n = b.dataset.v, pal = VC.PALETTES[n]; if (!pal) return; b.className = "pal"; b.replaceChildren(); b.removeAttribute("style");
      b.style.setProperty("--g", `conic-gradient(${pal.bg} 0 50%, ${VC.themeColors(pal, 1)[0]} 50% 75%, ${pal.ink} 75%)`); b.setAttribute("aria-label", n); b.dataset.tip = n.toLowerCase(); });
    byId("tPalettes").className = "pals";
    // faces: Aa in each, the name under them
    const fnm = h("p", { class: "fnm", id: "tFnm", "aria-live": "polite" }), showF = (n) => { const f = VC.FONTS[n] || {}; fnm.replaceChildren(h("b", { style: `font-family:'${n}'` }, n), f.label ? ` · ${f.label.toLowerCase()}` : ""); };
    $$("#tFonts .font", document).forEach((b) => { const n = b.dataset.v; b.className = "fo"; b.replaceChildren("Aa"); b.style.fontFamily = `'${n}'`; b.setAttribute("aria-label", n);
      ["pointerenter", "focus"].forEach((ev) => b.addEventListener(ev, () => showF(n))); ["pointerleave", "blur"].forEach((ev) => b.addEventListener(ev, () => showF(tP().font))); });
    byId("tFonts").after(fnm); pt._fnm = () => { if (!pt.querySelector(".fo:hover")) showF(tP().font); };
    // headings as signage, the choices as rows under "format"
    $$("h2", pt).forEach((x) => { const t = x.textContent.trim(), m = { Color: "colour", Typeface: "type", "How your voice shapes the words": "voice" }; if (m[t]) x.textContent = m[t]; });
    const swap = (el, f) => { const ph = document.createComment(""); el.replaceWith(ph); ph.replaceWith(f(el)); };
    const fmtH = h("h2", {}, "format");
    [["tPlacement", "layout", PLACE], ["tAspect", "shape", SHAPE], ["tCase", "case"]].forEach(([id, label, pics], k) => {
      const el = seg(id); if (!el) return; const hd = el.previousElementSibling; if (hd && hd.tagName === "H2") { if (!k) hd.replaceWith(fmtH); else hd.remove(); }
      el.className = "opts" + (pics ? " xtiles" : "");
      $$("[data-v]", el).forEach((b) => { const l = b.textContent; b.type = "button";
        const d = pics && pics.find((x) => x[0] === b.dataset.v); if (d) { b.innerHTML = d[2]; b.classList.add("xtl"); b.setAttribute("aria-label", l); b.dataset.tip = `${l.toLowerCase()}\n\n${d[3]}`; }
        else b.replaceChildren(h("span", {}, l === "As typed" ? "as typed" : l)); });
      swap(el, (x) => row(label, x)); });
    const rule = seg("tRule"); if (rule) { const box = rule.closest(".slider"); rule.className = "opts"; $$("[data-v]", rule).forEach((b) => b.replaceChildren(h("span", {}, b.textContent.toLowerCase())));
      const r = row("divider", rule); r.dataset.tip = "divider\n\nA short rule between the title and the subtitle."; if (box) box.replaceWith(r); }
    const grd = seg("tGround"); if (grd) { const box = grd.closest(".slider"), at = document.getElementById("tAt"); grd.className = "opts"; $$("[data-v]", grd).forEach((b) => { b.type = "button"; b.replaceChildren(h("span", {}, b.textContent.toLowerCase())); });
      const r = row("ground", grd); r.hidden = box ? box.hidden : false; r.dataset.tip = "ground\n\nThe video's landscape with the title in it as the captions are, the same landscape wholly behind the title, or the plain colour.";
      if (at) { at.className = "tile"; at.dataset.tip = "the sky's moment\n\nMove the playhead to the sky wanted, then press: the thumbnail's ground is the landscape at that moment."; r.appendChild(at); }
      if (box) { box.replaceWith(r); r.id = "tGroundBox"; } }
    // quantities as effect cards, a grid per group, bound to the panel's own sliders (one gesture is one step)
    pt.dataset.tipSide = "left"; const grids = new Map();
    $$(".slider", pt).forEach((d) => {
      const inp = d.querySelector("input[type=range]"); if (!inp || d._m) return; const key = inp.id.replace(/^ts-/, ""), help = (d.querySelector(".help") || {}).textContent || "";
      const [label, tip] = TMETER[key] || METER[key] || [((d.querySelector("label") || {}).textContent || key).toLowerCase(), help], st = +inp.step || 0.01;
      let g0 = -1; const c = fxCard(key, { label, tip: tip || help, min: +inp.min, max: +inp.max, step: st, value: +inp.value,
        set: (x, g) => { if (g !== g0) { g0 = g; inp.dispatchEvent(new Event("pointerdown")); } inp.value = x; inp.dispatchEvent(new Event("input")); } });
      c.dataset.tk = key; d._m = c._m; d.classList.add("xm");
      const host = d.parentNode; let gr = grids.get(host); if (!gr) { gr = h("div", { class: "fxg" }); grids.set(host, gr); d.before(gr); } gr.append(c); });
    // looks: the video's look first, then the built-in and saved ones, each a chip in its own colours
    drawThumbLooks = function () {
      const host = byId("tPresets"); if (!host) return; host.className = "xlks"; host.replaceChildren();
      const add = (key, pp, name, note, pickIt) => { const pal = VC.PALETTES[pp.palette] || VC.PALETTES.Blush, b = h("button", { type: "button", class: "preset lk", "data-tl": key, "aria-pressed": "false",
          style: `--lbg:${pal.bg};--lin:${pal.ink};--c:${VC.themeColors(pal, 1)[0]};font-family:'${pp.font}'`, "data-tip": `${name}\n\n${note}` }, h("i", { "aria-hidden": "true" }), h("b", {}, name), h("span", { class: "sw", hidden: "" }));
        b.onclick = pickIt; host.append(b); };
      add("video", VC.params(P), "the video's", "The captions' look; it follows changes made there.", () => setT({ follow: true }));
      Object.keys(VC.PRESETS).forEach((n) => add("p:" + n, VC.params({ preset: n }), n, NOTES[n] || "A look.", () => setT({ follow: false, look: { preset: n } })));
      (looks || []).forEach((L) => add("L:" + L.id, VC.params(L.params), L.name, "A look saved in the studio.", () => setT({ follow: false, look: JSON.parse(JSON.stringify(L.params)) })));
      syncThumb();
    };
    const sync0 = syncThumb;
    syncThumb = function () {
      sync0();
      const v = byId("tPresets") && byId("tPresets").querySelector('[data-tl="video"]');
      if (v) { const pp = VC.params(P), pal = VC.PALETTES[pp.palette] || VC.PALETTES.Blush; v.style.setProperty("--lbg", pal.bg); v.style.setProperty("--lin", pal.ink); v.style.setProperty("--c", VC.themeColors(pal, 1)[0]); v.style.fontFamily = `'${pp.font}'`;
        const sw = v.querySelector(".sw"); if (sw) sw.hidden = true; }
      $$("#tPresets .preset, #tPalettes [data-v], #tFonts [data-v], #p-thumb .opts [data-v]", document).forEach((b) => b.setAttribute("aria-pressed", String(b.classList.contains("on"))));
      $$("#p-thumb .slider.xm", document).forEach((d) => { const inp = d.querySelector("input[type=range]"); if (d._m && inp) d._m.set(+inp.value); });
      pt.style.setProperty("--cf", `'${tP().font}'`);
      if (pt._fnm) pt._fnm();
    };
    drawThumbLooks();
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
    const inField = /INPUT|TEXTAREA/.test(e.target.tagName), mod = e.metaKey || e.ctrlKey, inText = EDIT && !!(e.target.closest && e.target.closest("#txc"));
    if (mod && e.key.toLowerCase() === "z" && !inField) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (inField) return;
    if (e.key === "Escape") {
      if (TXI.timing && TXI.timing.isOpen()) return;
      if (!$("#txhist").hidden) { e.preventDefault(); closeHist(); return; }
      if (inText) { textKey(e); return; }
      if (prefs.full && TX.view === "video" && $("#txsel").hidden && $("#txspan").hidden && $("#txdeck").hidden) { e.preventDefault(); fullSet(false); return; }   // the whole picture: back
      e.preventDefault(); if (!$("#txsel").hidden) closeSel(true); else if (!$("#txspan").hidden) closeSpan(); else if (!$("#txdeck").hidden && CLOSERS.txdeck) CLOSERS.txdeck(); else if (TXI.timeline) TXI.timeline.clear(); return;
    }
    if (TXI.timing && TXI.timing.isOpen()) return;
    if (inText) { textKey(e); return; }  // in the text: typing and the cursor's own keys; space plays and pauses
    if (e.key === " ") { e.preventDefault(); playToggle(); return; }
    if ((e.key === "=" || e.key === "+" || e.key === "-") && TX.view === "video" && TXI.timeline) { e.preventDefault(); TXI.timeline.zoomBy(e.key === "-" ? 1 / 1.6 : 1.6); return; }
    if (!mod && ["1", "2", "3"].includes(e.key)) { e.preventDefault(); setView(["transcript", "video", "thumbnail"][+e.key - 1]); return; }
    if (!mod && (e.key === "[" || e.key === "]")) { e.preventDefault(); paraStep(e.key === "]" ? 1 : -1); return; }
    if (!mod && (e.key === "f" || e.key === "F") && TX.view === "video") { e.preventDefault(); fullSet(!prefs.full); return; }
    const onSlider = !!(e.target.closest && e.target.closest("[role=slider],.ds-meter,#txrate")), onCtl = onSlider || !!(e.target.closest && e.target.closest("button,a,select"));
    const held = EDIT ? [] : !$("#txsel").hidden ? TX.held : [];
    if (e.key === "l" && !mod && held.length) { e.preventDefault(); openSel(held, null, "look"); setTimeout(() => { const b = $("#txsel .lkc"); if (b) b.focus(); }, 30); return; }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !mod && !onSlider) {
      e.preventDefault(); const d = e.key === "ArrowLeft" ? -1 : 1;
      if (!held.length) { jump(d * 5); return; }
      if (e.shiftKey) { const a = held[0], b = held[held.length - 1], q = step(d < 0 ? a : b, d); if (q < 0) return; TX.keyHold = true; openSel(d < 0 ? [q, ...held] : [...held, q]); TX.keyHold = false; toView(q); return; }
      const q = step(d < 0 ? held[0] : held[held.length - 1], d); if (q < 0) return; openSel([q], ELW.get(q) && ELW.get(q).getBoundingClientRect()); toView(q); return;
    }
    if (!held.length || onCtl) return;
    if (e.key === "Enter" || e.key.toLowerCase() === "e") { e.preventDefault(); if (held.length === 1) editOpen(held[0]); else retypeField(held, $("#txsel")); return; }
    if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); strike(held); closeSel(true); return; }
    if (e.key.toLowerCase() === "p") { e.preventDefault(); playFrom(held[0]); }
    if (e.key.toLowerCase() === "t" && TXI.timing) { e.preventDefault(); const i = held[0]; closeSel(true); TXI.timing.open(i, true); }
  });

  // ---------- open, close, panels
  function keptUI() {
    const n = Object.keys(fixes).length, s = ((document.getElementById("saveState") || {}).textContent || "").toLowerCase().trim(), k = $("#txkept");
    k.className = "kept" + (!s ? "" : /not saved|offline|fail/.test(s) ? " warn" : /saving|…/.test(s) ? " busy" : " ok");
    k.setAttribute("aria-label", s); k.tabIndex = s ? 0 : -1;
    k.dataset.tip = s ? `${s}\n\n${n ? `${plural(n, "correction")}, in the captions and the video as shown here. ` : ""}Every change goes to Drive as it is made. A tap shows the earlier versions.` : "";
  }
  { const ss = document.getElementById("saveState"); if (ss) new MutationObserver(keptUI).observe(ss, { childList: true, characterData: true, subtree: true }); }
  /* the side panels: the looks (left), the picture (right, in the transcript view) and the side column (the transcript or the
     thumbnail's controls, beside the picture in the video and thumbnail views). Each has an edge between it and the middle: the tab
     on it folds the panel to the edge (a rail with its name, which opens it again), and the edge drags its width, kept per device.
     On a phone the panels open over the page from a handle at the screen's edge. */
  const PANES = { tags: { el: "#txtags", grip: "#txgl", side: -1, def: 300, min: 220, name: () => "looks", what: "The default look and its stretches." },
    col: { el: "#txcol", grip: "#txgc", side: 1, def: 420, min: 260, name: () => (TX.view === "thumbnail" ? "thumbnail" : "transcript"), what: () => (TX.view === "thumbnail" ? "The thumbnail's title, look and words." : "The words, beside the picture.") },
    tools: { el: "#txtools", grip: "#txgr", side: 1, def: 280, min: 220, name: () => "picture", what: "The captions as they will look, and the keys." } };
  const paneMax = () => Math.max(260, Math.min(640, (innerWidth - 440) / 2));
  const paneW = (k) => clamp(Math.round(+(prefs.w || {})[k] || PANES[k].def), PANES[k].min, paneMax());
  const paneOn = (k) => (k === "col" ? prefs.colOn !== false : prefs[k] == null ? innerWidth >= 900 : !!prefs[k]);
  function panels() {
    const narrow = innerWidth < 900;
    tx.dataset.tags = paneOn("tags") ? "open" : "closed"; tx.dataset.tools = paneOn("tools") ? "open" : "closed"; tx.dataset.colp = paneOn("col") ? "open" : "closed";
    Object.entries(PANES).forEach(([k, Q]) => {
      const on = paneOn(k), g = $(Q.grip), t = g.querySelector(".xtab"), nm = Q.name(), what = typeof Q.what === "function" ? Q.what() : Q.what;
      tx.style.setProperty(`--w-${k}`, paneW(k) + "px"); g.classList.toggle("shut", !on);
      t.setAttribute("aria-expanded", String(on)); t.setAttribute("aria-label", `${nm}: ${on ? "fold" : "open"}`); t.querySelector("span").textContent = nm;
      t.dataset.tip = on ? `${nm} · fold\n\n${what} A tap folds it to this edge${narrow ? "" : "; drag the edge to make it wider or narrower"}.` : `${nm}\n\n${what} A tap opens it.`;
    });
  }
  /* open or fold a panel (on a phone, opening one closes the other) */
  function paneSet(k, on) {
    if (k === "col") prefs.colOn = on; else { prefs[k] = on; if (innerWidth < 900 && on) prefs[k === "tags" ? "tools" : "tags"] = false; }
    savePrefs(); panels(); reflow();
  }
  let rfl = 0;
  function reflow() { if (rfl) return; rfl = requestAnimationFrame(() => { rfl = 0; try { resize(); } catch (e) {} dirty = true; mmDraw(); drawScrub(); selDraw(); if (TXI.timeline) TXI.timeline.draw();
    const pop = $("#txsel"); if (!pop.hidden && TX.held.length && !pop.classList.contains("dock")) place(pop, anchorOf(TX.held), "scroll"); }); }
  /* the edge: a press and drag sets the width (past the narrowest by a margin, it folds); a tap on the tab folds or opens; a
     double-click on the edge gives back the usual width. Arrows on the tab widen or narrow it. Every drag ends on release, cancel,
     lost capture, or a move with no button held. */
  Object.entries(PANES).forEach(([k, Q]) => {
    const g = $(Q.grip), tab = g.querySelector(".xtab"); let D = null;
    // the click lands on the edge when the press was captured there (a folded rail), else on the tab; both come here
    g.addEventListener("click", (e) => { if (g._moved) { g._moved = false; return; } if (paneOn(k) && !e.target.closest(".xtab")) return; paneSet(k, !paneOn(k)); });
    tab.addEventListener("keydown", (e) => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!m || !paneOn(k) || innerWidth < 900) return; e.preventDefault(); e.stopPropagation();
      prefs.w = Object.assign({}, prefs.w, { [k]: clamp(paneW(k) + m * Q.side * -24, Q.min, paneMax()) }); savePrefs(); panels(); reflow(); });
    g.addEventListener("dblclick", (e) => { if (e.target.closest(".xtab") || !paneOn(k)) return; prefs.w = Object.assign({}, prefs.w, { [k]: Q.def }); savePrefs(); panels(); reflow(); });
    g.addEventListener("pointerdown", (e) => {
      if (innerWidth < 900 || e.button) return; const open0 = paneOn(k); if (open0 && e.target.closest(".xtab")) { g._moved = false; return; }
      D = { x: e.clientX, w0: open0 ? paneW(k) : 0, open0, moved: false, fold: false }; g._moved = false;
      try { g.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault();
    });
    const move = (e) => {
      if (!D) return; if (!(e.buttons & 1)) { end(); return; }
      const dx = (e.clientX - D.x) * -Q.side, raw = D.w0 + dx; if (!D.moved && Math.abs(dx) < 4) return;
      D.moved = true; g._moved = true; g.classList.add("drag"); document.documentElement.classList.add("xresize");
      if (!D.open0 && !paneOn(k)) { if (raw < 40) return; paneSet(k, true); }
      D.fold = D.open0 && raw < Q.min - 70; g.classList.toggle("folding", D.fold);
      tx.style.setProperty(`--w-${k}`, clamp(raw, Q.min, paneMax()) + "px"); reflow();
    };
    const end = () => {
      if (!D) return; const d = D; D = null; g.classList.remove("drag", "folding"); document.documentElement.classList.remove("xresize");
      if (!d.moved) { if (!d.open0) { g._moved = false; } return; }
      if (d.fold) { paneSet(k, false); return; }
      prefs.w = Object.assign({}, prefs.w, { [k]: Math.round(parseFloat(tx.style.getPropertyValue(`--w-${k}`)) || Q.def) }); savePrefs(); panels(); reflow();
    };
    g.addEventListener("pointermove", move); g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end); g.addEventListener("lostpointercapture", end);
  });
  addEventListener("resize", () => { panels(); if (!TX.open) return; layout(); mmDraw(); drawScrub(); selDraw(); });
  function renderAll() { if (!TX.open) return; makeBlocks(); renderLog(); renderTags(); }
  /* Claude's punctuation proposal (captions data.tidy: {at, from, punct: {index: mark | ""}}): merged once into P.punctAdd as one
     step, so one undo takes it back; tidyAt (saved in the edits) keeps it from coming back after that */
  function applyTidy() {
    const T = CAP && CAP.data && CAP.data.tidy; if (!T || !T.punct || (+tidyAt || 0) >= T.at) return;
    tidyAt = T.at; const n = Object.keys(T.punct).length;
    look({ punctAdd: Object.assign({}, P.punctAdd || {}, T.punct) }, `Claude's punctuation from ${fmt(info(T.from).s)} on`);
    renderAll(); toast(`Claude's punctuation and paragraphs from ${fmt(info(T.from).s)} on are in (${n} words) · undo takes the punctuation back`, 6500);
  }
  /* Claude's restore of the transcript's edits (captions `restore`: {at, base, note, fixes, fixLog, params}, written when edits
     were damaged and rebuilt from saved copies): the corrections and everything kept by a word's place (RESTORE_KEYS) are put in
     as one step, so one undo gives back what was there; restoreAt (saved in the edits) keeps it from coming back after that.
     Only for the captions' own rev, since every place in it counts words of that rev. */
  const RESTORE_KEYS = ["adds", "times", "breaks", "punctAdd", "edits", "thEdits", "marks", "styles", "spans"];
  function applyRestore() {
    const R = CAP && CAP.restore; if (!R || !R.params || !R.fixes || (+restoreAt || 0) >= R.at || (R.base || 1) !== rev) return;
    if (window.__vcHist) window.__vcHist.keep("before Claude's restore");
    tsEnd(); const before = snap(), B = R.params.adds || {}, patch = {};
    RESTORE_KEYS.forEach((k) => { if (R.params[k] !== undefined) patch[k] = JSON.parse(JSON.stringify(R.params[k])); });
    if (!sameOrder(P.adds, B)) remapUi(reorder(P.adds, B));
    restoreAt = R.at; fixes = Object.assign({}, R.fixes); if (R.fixLog && typeof R.fixLog === "object") fixLog = JSON.parse(JSON.stringify(R.fixLog));
    P = Object.assign({}, P, patch); applyFixes(); setP({}, false); saveEdits();
    undoStep(R.note || "Claude's restore of the transcript's edits", before, snap()); undoUI(); renderAll(); changed();
    toast(`${R.note || "The transcript's edits are restored"} · undo gives back what was here`, 9000);
  }
  function open() {
    if (!data || !base) { toast("the transcript is still loading"); return; }
    TX.open = true; tx.classList.add("xon"); document.body.classList.add("tx-on");
    makeAssets(); themeCols(); LOUD = null; panels(); rateSet(+prefs.rate || 1); buildCtl();
    { const t = (CAP && CAP.title) || "", el = $("#txdate"); el.textContent = t; el.dataset.tip = t; }
    setView(TX.view);
    $("#txplay").textContent = au.paused ? "play" : "pause";
    renderAll(); undoUI(); renderUI(); picDraw(true); nowMark(true);
    applyRestore(); applyTidy();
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
  if (typeof openWord === "function") openWord = function (i) { if (!TX.open || !exists(i)) return; closeSel(true); editOpen(i, null, EDIT ? null : "end"); };
  /* a message the studio would have shown on its old page (no recording, sign-in needed, not processed yet) */
  if (typeof block === "function") { const block0 = block; block = function (html) { block0(html); blocked(html); }; }
  function blocked(html) { tx.classList.add("xon"); const c = $("#txc"); c.contentEditable = "false"; c.innerHTML = `<p class="empty">${html}</p>`; }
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
    if (pt && v === "thumbnail") thumbDress();
    if (pt) { if (v === "thumbnail") { const host = narrow ? $("#txvid") : col; if (pt.parentElement !== host) host.append(pt); pt.classList.add("on"); } else if (pt.parentElement !== document.getElementById("right")) document.getElementById("right").append(pt); }
    if (ti && v === "thumbnail" && ti.parentElement !== $("#txtinfo")) $("#txtinfo").append(ti);
    $("#txtinfo").hidden = v !== "thumbnail";
    const host = v === "transcript" ? $("#txpic") : $("#txvbox"); if (STG && STG.parentElement !== host) host.append(STG);
    tx.dataset.col = !narrow && v !== "transcript" ? "on" : "off"; tx.dataset.full = v === "video" && prefs.full ? "1" : "0"; fullUI(); panels();
    requestAnimationFrame(() => { try { resize(); } catch (e) {} dirty = true; mmDraw(); drawScrub(); selDraw(); if (TXI.timeline) TXI.timeline.draw(); });
  }
  /* the whole picture: in the video view, the timeline and the transcript fold away and the picture takes their room (the play bar
     stays). The button sits in the picture's top right corner; F, or Esc to come back. Kept per device (prefs.full). */
  const fullBtn = (() => { const st = document.getElementById("stage"); if (!st) return null;
    const b = h("button", { type: "button", class: "xfull", "aria-pressed": "false" }); b.addEventListener("click", (e) => { e.stopPropagation(); fullSet(!prefs.full); });
    for (const ev of ["pointerdown", "pointerup"]) b.addEventListener(ev, (e) => e.stopPropagation()); st.append(b); return b; })();
  function fullUI() {
    if (!fullBtn) return; const on = TX.view === "video" && !!prefs.full; fullBtn.hidden = TX.view !== "video"; fullBtn.setAttribute("aria-pressed", String(on));
    fullBtn.setAttribute("aria-label", on ? "show the timeline and transcript" : "the whole picture");
    fullBtn.dataset.tip = on ? "back\n\nThe timeline and the transcript come back. F or Esc." : "the whole picture\n\nThe timeline and the transcript fold away. F.";
    fullBtn.innerHTML = on ? `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"/></svg>`;
  }
  function fullSet(on) { prefs.full = !!on; savePrefs(); layout(); }
  TXI.fullSet = fullSet;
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
  window.__tx = { applyRestore, openVersions, versionBack, open, setView, get state() { return TX; }, get prefs() { return prefs; }, openSel, openInsp, openSpan, spanSet, looks: LOOKS, undo, redo, info, blocks: () => BLK,
    topWord, scrollToWord, wordCaret, selectWord, selModel, setSel, applyAll, editOpen, openHist, histOf, suggest: () => suggest(), phraseStarts, glued, jState };
  Object.assign(TXI, { fxCard, h, esc, tc, clamp, plural, $, $$, tx, TX, prefs, savePrefs, reduced, touch, act, look, undoStep, snap, toast, info, exists, WT, N, DUR, isCut,
    seek, playFrom, nowIndex, SPANS, spanEdit, setSpans, cutOut, openSpan, closeSpan, lookPal, words, place, show, shut, closers: CLOSERS, dockQ, meter,
    renderAll, loudness, closeSel, openInsp, toView, wordCaret, cutsSet, cutAdd, cutDrop, cutWords, timeSet, changed, get INK() { return INK; },
    hover, jumpTo, wdStart, wdApply, wdLabel, snapWord, snapRow, voiced, soundOf, nbw, CUTS, squeezeSet, addAt, isAdd });
})();
