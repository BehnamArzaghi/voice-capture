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
  const PF0 = { mark: "bookend", hl: "ember", lfs: 17, mw: 64, fillers: "show", follow: true, rate: 1, pic: true, tags: null, tools: null, arrive: true };
  const prefs = Object.assign({}, PF0, (() => { try { return JSON.parse(localStorage.getItem("vc-tx") || "{}"); } catch (e) { return {}; } })());
  const savePrefs = () => { try { localStorage.setItem("vc-tx", JSON.stringify(prefs)); } catch (e) {} };

  // ---------- the view
  const tx = h("div", { id: "tx", role: "dialog", "aria-label": "Transcript" });
  tx.innerHTML = `
  <div class="xtop">
    <a class="tile" id="txlib" href="./#library" aria-label="Back to the library" data-tip="library\n\nBack to every recording.">‹ library</a>
    <h1 class="xmark">Via Voce</h1>
    <span class="date" id="txdate"></span><span class="kept" id="txkept" aria-live="polite"></span>
    <div class="tbtns">
      <button class="tile" id="txundo" type="button" disabled data-tip="undo\n\nEvery change here is one step: words, looks, timing, cuts, slides.">undo</button><button class="tile" id="txredo" type="button" disabled>redo</button>
      <i class="sep" aria-hidden="true"></i>
      <button class="tile" id="txtagsb" type="button" aria-pressed="true" data-tip="looks\n\nThe default look and its stretches, on the left.">looks</button><button class="tile" id="txtoolsb" type="button" aria-pressed="true" data-tip="picture\n\nThe captions as they will look, on the right.">picture</button>
      <i class="sep" aria-hidden="true"></i>
      <span class="xviews" id="txviews" role="group" aria-label="View"><button class="tile" type="button" data-v="transcript" data-tip="transcript · 1\n\nRead and correct the words.">transcript</button><button class="tile" type="button" data-v="video" data-tip="video · 2\n\nThe picture with its timeline: looks, slides, cuts.">video</button><button class="tile" type="button" data-v="thumbnail" data-tip="thumbnail · 3\n\nThe still image for the video.">thumbnail</button></span>
    </div>
  </div>
  <div class="body">
    <aside class="side" id="txtags" aria-label="Looks">
      <details open id="txspansd"><summary>stretches</summary><div id="txspans"></div></details>
      <div id="txctl"></div>
    </aside>
    <main class="xstage">
      <div id="txvid"><div id="txvbox"></div><div id="txtl" aria-label="Timeline"></div><div id="txtinfo"></div></div>
      <div id="txlogw"><button class="xnow" id="txnow" type="button" hidden><b>↓</b><span>back to the playing word</span></button><div id="txlog" aria-label="The transcript"><div class="logi" id="txlogi"><div id="txsv" aria-hidden="true"></div><div id="txc"></div></div></div></div>
      <div id="txpb" role="group" aria-label="Playback">
        <button class="tile acc" id="txplay" type="button">play</button>
        <div class="opts" id="txrate" role="group" aria-label="Speed"></div>
        <button class="tile" id="txfollow" type="button" data-tip="follow\n\nThe transcript keeps the playing word in sight.">follow</button>
        <div class="xscrub" id="txscrub"><canvas id="txscv"></canvas><i id="txph"></i></div>
        <span class="pbt" id="txpbt"></span>
      </div>
    </main>
    <aside class="side" id="txcol" aria-label="Side column"></aside>
    <aside class="side" id="txtools" aria-label="Tools">
      <details open id="txpicd"><summary>picture</summary><div id="txpic" data-tip="picture\n\nThe captions as they will look. Tap: play or pause · hold: compare with Plain · tap a word: its card."></div></details>
      <details><summary>keys</summary><div class="keys">
        <b>← →</b><span>the word before, after</span><b>shift ← →</b><span>widen the held words</span><b>enter</b><span>correct the word</span>
        <b>tab</b><span>while correcting: keep it, on to the next</span><b>delete</b><span>strike: out of the captions, or back</span>
        <b>space</b><span>play, pause</span><b>p</b><span>play from the held word</span><b>⌘Z ⇧⌘Z</b><span>undo, redo</span><b>l</b><span>a look for the held words</span><b>t</b><span>the held word's timing</span><b>esc</b><span>close, clear</span><b>1 2 3</b><span>transcript, video, thumbnail</span>
        <b>hold a word</b><span>its sound: drag to move it</span><b>double-click</b><span>timing, kept open</span><b>⌘ wheel</b><span>zoom the timeline</span></div></details>
    </aside>
  </div>
  <div class="pop" id="txsel" hidden role="dialog" aria-label="Held words" data-dock="narrow"></div>
  <div class="pop" id="txinsp" hidden role="dialog" aria-label="Word"></div>
  <div class="pop" id="txspan" hidden role="dialog" aria-label="Stretch" data-dock="narrow"></div>
  <div class="pop" id="txdeck" hidden role="dialog" aria-label="Slide" data-dock="narrow"></div>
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
  function makeBlocks() {
    BLK = []; BLKOF = new Int32Array(N()).fill(-1); let cur = null, prevE = null, prevT = "";
    for (let i = 0; i < N(); i++) {
      if (!exists(i)) continue;
      const w = base.words[i], t = WT(i), gap = prevE == null ? 0 : t[0] - prevE, endP = /[.?!…]["”’)]*$/.test(prevT);
      if (!cur || gap > 1.2 || (endP && gap > 0.35) || (cur.ids.length >= 70 && endP) || cur.ids.length >= 120) { cur = { k: BLK.length, s: t[0], ids: [], before: prevE == null ? 0 : gap }; BLK.push(cur); }
      cur.ids.push(i); BLKOF[i] = cur.k; prevE = t[1]; prevT = w.w.trim();
    }
    BLK.forEach((B) => (B.e = WT(B.ids[B.ids.length - 1])[1]));
  }

  const keyN = (s) => String(s || "").toLowerCase().replace(/[-_\s]+/g, " ").trim();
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
  function wordHTML(I, set, k) {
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
    return `<span class="${cls}" data-i="${I.i}"${st}>${esc(I.text || I.orig)}</span>`;
  }
  function blockHTML(B, set) {
    const out = [], vis = (i) => (!set || set.has(i)) && !(prefs.fillers === "hide" && info(i).fl), ids = B.ids, mark = prefs.mark;
    let prev = null, n = 0;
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
      if (prev != null) { const sameTh = !hid && pth === th; out.push(`<span class="sp${inS ? " insp" : ""}"${sameTh && mark !== "bookend" ? ` data-th="1"` : ""} style="${sameTh && mark !== "bookend" ? `--c:${colOf(th)};` : ""}${inS ? `--sw:${lookPal(SPANS()[sk].look).pal.bg}` : ""}"> </span>`); }
      if (sk >= 0 && psk !== sk) { let q = i - 1; while (q >= 0 && !exists(q)) q--; if (q < 0 || SPI[q] !== sk) out.push(spanChip(SPANS()[sk], sk)); }
      let pre = "", post = "";
      if (!hid && mark === "bookend") { if (pth !== th) pre = `<i class="bk xs" style="--c:${colOf(th)}"></i>`; if (nth !== th) post = `<i class="bk xe" style="--c:${colOf(th)}"></i>`; }
      out.push(pre + wordHTML(I, set, n) + post); prev = i; n++;
    }
    return `<div class="blk" data-b="${B.k}"><span class="bt" data-t="${B.s}">${fmt(B.s)}</span>${out.join("")}</div>`;
  }
  function renderLog() {
    if (!TX.open || !data) return;
    const box = $("#txc"), set = curSet(), parts = []; spanIndex();
    $("#txlogi").dataset.hl = prefs.hl; box.className = "mk-" + prefs.mark;
    tx.style.setProperty("--lfs", prefs.lfs + "px"); $("#txlogi").style.setProperty("--mw", prefs.mw + "ch");
    parts.push(`<div class="day">${esc((CAP && CAP.title) || "Untitled")}<small>· ${fmt(data.duration || 0)}</small></div>`);
    let om = [], omB = 0, shown = 0, blocks = 0;
    const flushOm = () => { if (!om.length) return; const L = clamp(Math.ceil(om.length / 60), 1, 4); parts.push(`<div class="el" style="--l:${L}" role="button" tabindex="0"><div class="el-t">${esc(om.slice(0, 420).join(" "))}${om.length > 420 ? " …" : ""}</div><span class="el-n">${plural(om.length, "word")} folded${omB > 1 ? " · " + omB + " passages" : ""}</span></div>`); om = []; omB = 0; };
    for (const B of BLK) {
      const vis = set ? B.ids.filter((i) => set.has(i)) : B.ids;
      if (!vis.length) { B.ids.forEach((i) => om.push(info(i).text)); omB++; continue; }
      flushOm();
      if (!set && B.before >= 4) { const a = B.s - B.before, cl = cutLen(a, B.s);
        parts.push(`<div class="gap">pause · ${Math.round(B.before)} s${cl > 0.3 ? ` · ${cl.toFixed(1)} s cut` : ""}<button class="lnk gapx" type="button" data-a="${a}" data-b="${B.s}">${cl > 0.3 ? "keep it" : "cut to 0.4 s"}</button></div>`); }
      parts.push(blockHTML(B, set)); shown += vis.length; blocks++;
    }
    flushOm();
    if (!blocks) parts.push(`<p class="empty">${set ? "nothing in the transcript answers this filter." : "no words yet."}</p>`);
    box.innerHTML = parts.join(""); TX.arrive.clear(); TX.lastNow = -1;
    restoreSel(); selDraw(); nowMark(true); mmDraw(); keptUI();
  }
  $("#txc").addEventListener("click", (e) => {
    const el = e.target.closest(".el"); if (el) { el.classList.toggle("open"); return; }
    const bt = e.target.closest(".bt"); if (bt) { seek(+bt.dataset.t - 0.2); return; }
    const gx = e.target.closest(".gapx"); if (gx) { const a = +gx.dataset.a, b = +gx.dataset.b; if (cutLen(a, b) > 0.3) cutDrop(a, b, "pause kept"); else cutAdd(a + 0.2, b - 0.2, `pause cut · ${(b - a - 0.4).toFixed(1)} s`); return; }
    if (TXI.noClick && performance.now() - TXI.noClick < 400) return;
    const sp = e.target.closest(".xw"); if (sp && getSelection().isCollapsed) { closeSel(); openInsp(+sp.dataset.i, true); }
  });

  // ---------- doing things: every edit goes through act(), so undo and redo cover corrections, emphasis, themes and marks alike
  const snap = () => JSON.stringify({ fixes, GL, P, TH });
  function put(s) {
    const o = JSON.parse(s); fixes = o.fixes; GL = o.GL; if (o.TH) { TH = o.TH; if (typeof syncThumb === "function") syncThumb(); }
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
  function act(label, fn) {
    const before = snap(); const patch = fn() || {};
    applyFixes(); setP(patch, false); saveEdits();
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
  function correct(i, v) {
    v = String(v || "").replace(/\s+/g, " ").trim(); const I = info(i), cur = I.rm ? "" : (i in fixes ? fixes[i] : I.orig);
    if (v === cur) return false;
    act(v ? `corrected · ${v}` : `struck · ${I.orig}`, () => { if (!v) fixes[i] = ""; else if (v === I.orig) delete fixes[i]; else fixes[i] = v; TX.arrive.add(i); });
    return true;
  }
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
  document.addEventListener("selectionchange", () => {
    if (!TX.open) return; selDraw(); clearTimeout(selT);
    selT = setTimeout(() => {
      const pop = $("#txsel"); if (pop.contains(document.activeElement)) return;
      const ids = selWords();
      if (ids.length) { closeInsp(); const s = getSelection(); openSel(ids, s.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null); }
      else if (!pop.hidden && !pop.matches(":hover") && !TX.keyHold) closeSel();
    }, 140);
  });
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
    const W = pop.offsetWidth, H = pop.offsetHeight, vw = innerWidth, vh = vvH();
    let x = clamp(r.left, 10, vw - W - 10), y = r.bottom + 8; if (y + H > vh - 10) y = r.top - H - 8; if (y < 10) y = Math.min(vh - H - 10, r.bottom + 8);
    pop.classList.toggle("glide", was && how === "move" && !reduced);
    pop.style.left = x + "px"; pop.style.top = Math.max(10, y) + "px";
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
    const anyOn = ids.some((i) => fixes[i] !== "");
    if (anyOn) ab("strike", "strike", "takes the words out of the captions; they stay here, struck", ICO.strike, () => { strike(ids); closeSel(true); });
    else ab("unstrike", "back", "puts the words back in the captions", ICO.unstrike, () => { strike(ids); closeSel(true); });
    ab("retype", "retype", "types the stretch again; the new words take the old ones' places", ICO.retype, () => retypeField(ids, pop));
    ab("heavier", "heavier", "the voice lands harder on these words", ICO.heavier, () => { emphasis(ids, "emph"); redraw(); });
    ab("quieter", "quieter", "these words recede", ICO.quieter, () => { emphasis(ids, "quiet"); redraw(); });
    ab("mstrike", "strike mark", "a crisp rule through the words in the video; they are still said", ICO.mstrike, () => { markAs(ids, "strike"); redraw(); });
    ab("accent", "accent", "the gold broadside italic in the video", ICO.accent, () => { markAs(ids, "accent"); redraw(); });
    ab("tag", "tag", "a pixel stamp on a chip in the video", ICO.tag, () => { markAs(ids, "tag"); redraw(); });
    const anyCut = ids.some(isCut);
    if (anyCut) ab("keep", "keep", "puts their sound back in the video", ICO.keep, () => { cutDrop(WT(ids[0])[0], WT(ids[ids.length - 1])[1]); closeSel(true); });
    else ab("cut", "cut", "cuts their sound out of the video, and the pause after them", ICO.cut, () => { cutWords(ids); closeSel(true); });
    ab("timing", "timing", "their sound, to move or stretch them", ICO.timing, () => { const i = ids[0]; closeSel(true); if (TXI.timing) TXI.timing.open(i, true); });
    ab("play", "play", "plays from the first of these words", ICO.play, () => { playFrom(ids[0]); });
    ab("copy", "copy", "copies the words as plain text", ICO.copy, () => { const t = ids.filter((i) => fixes[i] !== "").map((i) => info(i).text).join(" "); navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast("copied"), () => toast("copy refused")); });
    const inSp = ids.some((i) => SPI[i] >= 0), lk = h("div", { class: "lks" });
    LOOKS().forEach((L) => lk.append(lookChip(L, false, (L2) => { spanSet(ids, L2); closeSel(true); })));
    if (inSp) { const d = h("button", { type: "button", class: "lkc def", "data-look": "" }, h("span", { class: "pv" }, "×"), h("span", { class: "nm" }, "default look")); d.addEventListener("pointerdown", (e) => e.preventDefault()); d.onclick = () => { spanSet(ids, null); closeSel(true); }; lk.append(d); }
    const thd = h("details", { class: "thd" }, h("summary", {}, "theme"), fld, sug, themeChips(ids, redraw), scopeRow(redraw));
    if (prefs.selTheme) thd.open = true; thd.addEventListener("toggle", () => { prefs.selTheme = thd.open; savePrefs(); });
    const r = rect || ($(`#txc [data-i="${ids[ids.length - 1]}"]`) || $("#txc")).getBoundingClientRect();
    show(pop, [head, h("div", { class: "lab" }, "play this stretch in"), lk, acts, cap, thd], r); heldUI(); selDraw();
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
    const box = $("#txspans"); if (!box || !TX.open) return; const list = SPANS();
    if (!list.length) { box.replaceChildren(h("p", { class: "xhint" }, "hold words in the transcript, then pick a look: that stretch plays in it, then the captions go back to the default look below.")); return; }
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
    if (TX.editing) commitEdit();
    if (!exists(i)) return; const I = info(i), pop = $("#txinsp");
    TX.pin = i; $$("#txc .ins").forEach((x) => x.classList.remove("ins")); const el = $(`#txc [data-i="${i}"]`); if (el) el.classList.add("ins");
    const kids = [h("div", { class: "t" }, tc(I.s), h("small", {}, `→ ${tc(I.e)}`))];
    if (I.moved) { const back = h("button", { class: "lnk", type: "button" }, "back"); back.onclick = () => { timeSet({ [i]: null }, `timing back · ${I.text || I.orig}`); requestAnimationFrame(() => openInsp(i)); };
      kids.push(h("div", { class: "m" }, "moved · Claude had it at ", h("b", {}, tc(I.b.s)), " · ", back)); }
    if (I.cut) { const c = VC.cutAt(P.cuts, (I.s + I.e) / 2), keep = h("button", { class: "lnk", type: "button" }, "keep it"); keep.onclick = () => { cutDrop(c[0], c[1]); requestAnimationFrame(() => openInsp(i)); };
      kids.push(h("div", { class: "m" }, `cut out of the video · ${(c[1] - c[0]).toFixed(1)} s · `, keep)); }
    if (I.rm) kids.push(h("div", { class: "m" }, "struck · out of the captions"));
    else if (I.fx) kids.push(h("div", { class: "m" }, "was ", h("b", {}, `“${I.orig}”`), " · Claude re-times it on its next run"));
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
    const cb = h("button", { class: "tile", type: "button", "data-a": "correct" }, "correct"); cb.onclick = () => openInsp(i, true);
    const sb = h("button", { class: "tile", type: "button", "data-a": "strike", "data-tip": "strike\n\nOut of the captions; the sound stays in the video." }, I.rm ? "back" : "strike"); sb.onclick = () => { TX.editing = null; strike([i]); closeInsp(); };
    const tb = h("button", { class: "tile", type: "button" }, "theme"); tb.onclick = () => { closeInsp(); openSel([i], el && el.getBoundingClientRect()); setTimeout(() => { const x = $("#txsel .field input"); if (x) x.focus(); }, 30); };
    const mb = h("button", { class: "tile", type: "button", "data-a": "timing", "data-tip": "timing\n\nThe word over its sound: move it, or stretch its edges. On a computer, hold the word and drag." }, "timing"); mb.onclick = () => { closeInsp(); if (TXI.timing) TXI.timing.open(i, true); };
    const pb = h("button", { class: "tile", type: "button" }, "play"); pb.onclick = () => playFrom(i);
    TX.editing = null;
    if (editing) { acts.append(sb, tb, mb, pb); kids.splice(1, 0, editField(i)); } else acts.append(cb, sb, tb, mb, pb);
    kids.push(acts);
    show(pop, kids, el ? el.getBoundingClientRect() : null); heldUI();
    if (editing) { const inp = pop.querySelector("input[data-edit]"); inp.focus({ preventScroll: true }); inp.select(); }
  }
  /* correcting in the card: a tap opens the word ready to type. enter keeps it and closes the card, tab keeps it and goes on to
     the next word (shift-tab, the one before), esc leaves it as it was; tapping elsewhere keeps what was typed */
  function editField(i) {
    const I = info(i), v0 = I.rm ? "" : I.text, inp = h("input", { value: v0, "data-edit": "", "aria-label": "Corrected word", maxlength: "80", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "done" });
    TX.editing = { i, inp, v0 };
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); commitEdit(); closeInsp(); }
      else if (e.key === "Tab") { e.preventDefault(); commitEdit(); const j = step(i, e.shiftKey ? -1 : 1); requestAnimationFrame(() => { if (j >= 0) { toView(j); openInsp(j, true); } else closeInsp(); }); }
      else if (e.key === "Escape") { e.preventDefault(); TX.editing = null; closeInsp(); }
    });
    return h("div", { class: "field" }, inp);
  }
  function commitEdit() { const E = TX.editing; TX.editing = null; if (E && E.inp.value.trim() !== E.v0.trim()) correct(E.i, E.inp.value); }
  function closeInsp() { if (TX.editing) commitEdit(); shut($("#txinsp")); TX.pin = -1; $$("#txc .ins").forEach((x) => x.classList.remove("ins")); heldUI(); }
  CLOSERS.txinsp = closeInsp;
  const step = (i, d) => { let q = i + d; while (q >= 0 && q < N() && (!exists(q) || !$(`#txc [data-i="${q}"]`))) q += d; return q >= 0 && q < N() ? q : -1; };
  function toView(i) { const el = $(`#txc [data-i="${i}"]`), log = $("#txlog"); if (!el) return; const r = el.getBoundingClientRect(), L = log.getBoundingClientRect(); if (r.top < L.top + 40 || r.bottom > L.bottom - 40) log.scrollTop += r.top - (L.top + L.height * 0.4); }
  document.addEventListener("pointerdown", (e) => {
    if (!TX.open) return;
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
  const RATES = [1, 1.25, 1.5, 2];
  RATES.forEach((r) => { const b = h("button", { type: "button", "aria-pressed": String(prefs.rate === r) }, r + "×"); b.onclick = () => { prefs.rate = r; savePrefs(); au.playbackRate = r; $$("#txrate button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }; $("#txrate").append(b); });
  $("#txplay").onclick = () => (au.paused ? au.play().catch(() => {}) : au.pause());
  $("#txfollow").onclick = () => { prefs.follow = !prefs.follow; savePrefs(); TX.userScroll = 0; followUI(); nowMark(true); };
  function followUI() { const off = !prefs.follow || (TX.userScroll && performance.now() - TX.userScroll < 4000 && !au.paused); $("#txfollow").setAttribute("aria-pressed", String(prefs.follow && !off)); }
  let LOUD = null;
  function loudness() {
    if (LOUD) return LOUD; const e = data.env || {}; LOUD = { hz: e.hz || 50, v: new Uint8Array(0) };
    try { const bin = atob(e.loud || ""); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); LOUD.v = u; } catch (x) {}
    return LOUD;
  }
  function drawScrub() {
    const c = $("#txscv"), r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); if (!r.width) return;
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    const g = c.getContext("2d"), L = loudness(), dur = data.duration || au.duration || 1, cols = Math.floor(r.width / 3), t = au.currentTime || 0;
    for (let k = 0; k < cols; k++) {
      const a = Math.floor(((k / cols) * dur) * L.hz), b = Math.max(a + 1, Math.floor((((k + 1) / cols) * dur) * L.hz)); let m = 0;
      for (let q = a; q < b && q < L.v.length; q++) m = Math.max(m, L.v[q]);
      const hh = Math.max(1, Math.round((m / 255) * 7)) * 2 * dpr * 2, x = k * 3 * dpr;
      g.fillStyle = (k / cols) * dur <= t ? INK.ink : INK.ink3; g.globalAlpha = (k / cols) * dur <= t ? 0.9 : 0.45;
      g.fillRect(Math.round(x), Math.round((c.height - hh) / 2), Math.max(1, Math.round(2 * dpr)), Math.round(hh));
    }
    g.globalAlpha = 0.5; g.fillStyle = INK.paper;
    (P.cuts || []).forEach((cu) => { const x0 = (cu[0] / dur) * c.width, x1 = (cu[1] / dur) * c.width; g.fillRect(x0, 0, Math.max(1, x1 - x0), c.height); });
    g.globalAlpha = 1; g.fillStyle = INK.neutral;
    (P.cuts || []).forEach((cu) => { const x0 = (cu[0] / dur) * c.width, x1 = (cu[1] / dur) * c.width; g.fillRect(x0, c.height / 2 - dpr / 2, Math.max(1, x1 - x0), dpr); });
    $("#txph").style.left = (t / dur) * r.width + "px";
    $("#txpbt").textContent = `${fmt(t)} / ${fmt(dur)}`;
  }
  (() => { const s = $("#txscrub"); let down = false; const go = (e) => { const r = s.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * (data.duration || au.duration || 0)); drawScrub(); };
    s.addEventListener("pointerdown", (e) => { down = true; s.setPointerCapture(e.pointerId); go(e); }); s.addEventListener("pointermove", (e) => { if (down) go(e); }); s.addEventListener("pointerup", () => (down = false)); })();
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
    const rb = h("button", { class: "tile acc", type: "button", id: "txrender", "data-tip": "render video\n\nClaude renders it in this look, with these words, timing and cuts, on its next run." }, "render video");
    rb.onclick = async () => { renderReq = { at: Date.now(), params: recipe() }; await saveEdits(true); if (typeof renderLabel === "function") renderLabel(); ctlSync(); toast("render requested · say “process my voice notes” in Claude"); };
    host.append(sec("video", "video", h("p", { class: "xhint", id: "txrlab" }), rb));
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
    const rl = $("#txrlab"); if (rl) rl.textContent = renderReq ? `requested ${new Date(renderReq.at).toLocaleString().toLowerCase()} · Claude renders it on its next run` : "the video renders in this look, with these words";
  }

  // ---------- the loop while open
  let raf = 0;
  function tick() { raf = 0; if (!TX.open) return; nowMark(false); drawScrub(); picDraw(false); if (TXI.timeline && TX.view === "video") TXI.timeline.tick(); raf = requestAnimationFrame(tick); }

  // ---------- keys
  document.addEventListener("keydown", (e) => {
    if (!TX.open || e.isComposing) return;
    const inField = /INPUT|TEXTAREA/.test(e.target.tagName), mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z" && !inField) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (inField) return;
    if (e.key === "Escape") { if (TXI.timing && TXI.timing.isOpen()) return; e.preventDefault(); if (!$("#txsel").hidden) closeSel(true); else if (!$("#txinsp").hidden) closeInsp(); else if (!$("#txspan").hidden) closeSpan(); else if (!$("#txdeck").hidden && CLOSERS.txdeck) CLOSERS.txdeck(); else if (TXI.timeline) TXI.timeline.clear(); return; }
    if (TXI.timing && TXI.timing.isOpen()) return;
    if (e.key === "l" && !mod && heldNow().length) { e.preventDefault(); const ids = heldNow(); openSel(ids); setTimeout(() => { const b = $("#txsel .lkc"); if (b) b.focus(); }, 30); return; }
    if (e.key === " ") { e.preventDefault(); au.paused ? au.play().catch(() => {}) : au.pause(); return; }
    if ((e.key === "=" || e.key === "+" || e.key === "-") && TX.view === "video" && TXI.timeline) { e.preventDefault(); TXI.timeline.zoomBy(e.key === "-" ? 1 / 1.6 : 1.6); return; }
    if (!mod && ["1", "2", "3"].includes(e.key)) { e.preventDefault(); setView(["transcript", "video", "thumbnail"][+e.key - 1]); return; }
    const held = !$("#txsel").hidden ? TX.held : TX.pin >= 0 ? [TX.pin] : [];
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && held.length) {
      e.preventDefault(); const d = e.key === "ArrowLeft" ? -1 : 1;
      if (e.shiftKey) { const a = held[0], b = held[held.length - 1], q = step(d < 0 ? a : b, d); if (q < 0) return; const ids = d < 0 ? [q, ...held] : [...held, q]; closeInsp(); TX.keyHold = true; getSelection().removeAllRanges(); openSel(ids); TX.keyHold = false; toView(q); return; }
      const q = step(d < 0 ? held[0] : held[held.length - 1], d); if (q < 0) return; closeSel(true); toView(q); openInsp(q); return;
    }
    if (!held.length) return;
    if (e.key === "Enter" || e.key.toLowerCase() === "e") { e.preventDefault(); if (held.length === 1) openInsp(held[0], true); else retypeField(held, $("#txsel")); return; }
    if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); strike(held); if (held.length === 1) requestAnimationFrame(() => openInsp(held[0])); else closeSel(true); return; }
    if (e.key.toLowerCase() === "p") { e.preventDefault(); playFrom(held[0]); }
    if (e.key.toLowerCase() === "t" && TXI.timing) { e.preventDefault(); const i = held[0]; closeSel(true); closeInsp(); TXI.timing.open(i, true); }
  });

  // ---------- open, close, panels
  function keptUI() {
    const n = Object.keys(fixes).length, s = (document.getElementById("saveState") || {}).textContent || "";
    const k = $("#txkept"); k.textContent = [s ? s.toLowerCase() : "", n ? `${plural(n, "correction")} wait for Claude` : ""].filter(Boolean).join(" · "); k.classList.toggle("warn", /not saved/i.test(s));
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
    makeAssets(); themeCols(); LOUD = null; panels(); au.playbackRate = prefs.rate; buildCtl();
    $("#txdate").textContent = (CAP && CAP.title) || ""; $("#txdate").title = $("#txdate").textContent;
    setView(TX.view);
    $("#txplay").textContent = au.paused ? "play" : "pause";
    renderAll(); undoUI(); picDraw(true); nowMark(true);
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
  if (typeof openWord === "function") openWord = function (i) { if (!TX.open || !exists(i)) return; closeSel(true); toView(i); requestAnimationFrame(() => openInsp(i, true)); };
  /* a message the studio would have shown on its old page (no recording, sign-in needed, not processed yet) */
  if (typeof block === "function") { const block0 = block; block = function (html) { block0(html); blocked(html); }; }
  function blocked(html) { tx.classList.add("xon"); $("#txc").innerHTML = `<p class="empty">${html}</p>`; }
  function setView(v) {
    if (!["transcript", "video", "thumbnail"].includes(v)) v = "transcript";
    TX.view = v; prefs.view = v; savePrefs(); tx.dataset.view = v;
    if (v !== "video" && CLOSERS.txdeck && !$("#txdeck").hidden) CLOSERS.txdeck();
    $$("#txviews button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    const want = v === "thumbnail";  // the studio's own thumbnail mode follows the view
    if (want !== thumbOn) { const b = document.querySelector(`#tabs [data-t="${want ? "thumb" : "look"}"]`); if (b) b.click(); }
    layout();
  }
  function layout() {
    const v = TX.view, narrow = narrowQ.matches, col = $("#txcol"), stage = $(".xstage"), logw = $("#txlogw"), pt = document.getElementById("p-thumb"), ti = document.getElementById("thumbInfo");
    // the transcript: in the middle, except in the video view on desktop, where it takes the side column and the picture the middle
    if (v === "video" && !narrow) { if (logw.parentElement !== col) col.append(logw); }
    else if (logw.parentElement !== stage) stage.insertBefore(logw, $("#txpb"));
    // the thumbnail's own controls: the side column on desktop, under the picture on a phone
    if (pt) { if (v === "thumbnail") { const host = narrow ? $("#txvid") : col; if (pt.parentElement !== host) host.append(pt); pt.classList.add("on"); } else if (pt.parentElement !== document.getElementById("right")) document.getElementById("right").append(pt); }
    if (ti && v === "thumbnail" && ti.parentElement !== $("#txtinfo")) $("#txtinfo").append(ti);
    $("#txtinfo").hidden = v !== "thumbnail";
    const host = v === "transcript" ? $("#txpic") : $("#txvbox"); if (STG && STG.parentElement !== host) host.append(STG);
    tx.dataset.col = !narrow && v !== "transcript" ? "on" : "off";
    requestAnimationFrame(() => { try { resize(); } catch (e) {} dirty = true; mmDraw(); drawScrub(); selDraw(); if (TXI.timeline) TXI.timeline.draw(); });
  }
  $$("#txviews button").forEach((b) => (b.onclick = () => setView(b.dataset.v)));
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
  window.__tx = { open, setView, get state() { return TX; }, get prefs() { return prefs; }, openSel, openInsp, openSpan, spanSet, looks: LOOKS, undo, redo, info, blocks: () => BLK };
  Object.assign(TXI, { h, esc, tc, clamp, plural, $, $$, tx, TX, prefs, savePrefs, reduced, touch, act, look, undoStep, snap, toast, info, exists, WT, N, DUR, isCut,
    seek, playFrom, nowIndex, SPANS, spanEdit, setSpans, cutOut, openSpan, closeSpan, lookPal, words, place, show, shut, closers: CLOSERS, dockQ, meter,
    renderAll, loudness, closeSel, closeInsp, openInsp, toView, cutsSet, cutAdd, cutDrop, cutWords, timeSet, changed, get INK() { return INK; } });
})();
