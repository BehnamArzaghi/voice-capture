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
  const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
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
    <a class="ghost" id="txlib" href="./#library" aria-label="Back to the library">‹ library</a>
    <div class="brand"><canvas id="txtitle" aria-label="Via Voce"></canvas></div>
    <span class="date" id="txdate"></span><span class="kept" id="txkept" aria-live="polite"></span>
    <div class="qwrap"><label class="qf" id="txqf"><span class="lab">filter</span><input id="txq" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="themes · changed · removed · unsure · /and /or /not · &quot;words&quot;" aria-label="Filter the transcript"></label><span class="qn" id="txqn"></span>
      <div class="pop xsug" id="txqs" hidden role="listbox" style="position:absolute;left:0;top:calc(100% + 6px)"></div></div>
    <div class="tbtns">
      <button class="ghost" id="txundo" type="button" disabled>undo</button><button class="ghost" id="txredo" type="button" disabled>redo</button>
      <button class="ghost" id="txtagsb" type="button" aria-pressed="true">themes</button><button class="ghost" id="txtoolsb" type="button" aria-pressed="true">tools</button>
      <span class="opts xviews" id="txviews" role="group" aria-label="View"><button type="button" data-v="transcript">transcript</button><button type="button" data-v="video">video</button><button type="button" data-v="thumbnail">thumbnail</button></span>
    </div>
  </div>
  <div class="body">
    <aside class="side" id="txtags" aria-label="Themes">
      <details open><summary>themes</summary><div class="tl" id="txth"></div><p class="xlegend">tap ∩ · shift ∪ · alt or hold ¬ · select words to theme them</p></details>
      <details open><summary>sets</summary><div class="tl" id="txsets"></div></details>
      <div id="txctl"></div>
    </aside>
    <main class="xstage">
      <div id="txvid"><div id="txvbox"></div><div id="txstrip" aria-label="Slides"></div><div id="txtinfo"></div></div>
      <div id="txlogw"><div id="txlog" aria-label="The transcript"><div class="logi" id="txlogi"><div id="txsv" aria-hidden="true"></div><div id="txc"></div></div></div>
        <canvas id="txmini" role="img" aria-label="Map of the recording: tap or drag to move through it"></canvas><div id="txmtip"><b></b><small></small></div></div>
      <div id="txpb" role="group" aria-label="Playback">
        <button class="xbtn sm" id="txplay" type="button">play</button>
        <div class="opts" id="txrate" role="group" aria-label="Speed"></div>
        <button class="ghost" id="txfollow" type="button">follow</button>
        <div class="xscrub" id="txscrub"><canvas id="txscv"></canvas><i id="txph"></i></div>
        <span class="pbt" id="txpbt"></span>
      </div>
    </main>
    <aside class="side" id="txcol" aria-label="Side column"></aside>
    <aside class="side" id="txtools" aria-label="Tools">
      <details open id="txpicd"><summary>picture</summary><div id="txpic" title="The captions as they will look. Tap: play or pause · hold: compare with Plain · tap a word: its card"></div></details>
      <details open><summary>page</summary><div id="txt-page"></div></details>
      <details open><summary>mark</summary><div id="txt-mark"></div></details>
      <details open><summary>select</summary><div id="txt-sel"></div></details>
      <details><summary>keys</summary><div class="keys">
        <b>← →</b><span>the word before, after</span><b>shift ← →</b><span>widen the held words</span><b>enter</b><span>correct the word</span>
        <b>tab</b><span>while correcting: keep it, on to the next</span><b>delete</b><span>strike: out of the captions, or back</span>
        <b>space</b><span>play, pause</span><b>p</b><span>play from the held word</span><b>⌘Z ⇧⌘Z</b><span>undo, redo</span><b>/</b><span>the filter</span><b>esc</b><span>close, clear</span><b>1 2 3</b><span>transcript, video, thumbnail</span></div></details>
    </aside>
  </div>
  <div class="pop" id="txsel" hidden role="dialog" aria-label="Held words"></div>
  <div class="pop" id="txinsp" hidden role="dialog" aria-label="Word"></div>
  <div id="txtoast" role="status"></div>`;
  document.body.append(tx);
  const $ = (s) => tx.querySelector(s), $$ = (s, r = tx) => [...r.querySelectorAll(s)];
  let toastT = 0; const toast = (s) => { const t = $("#txtoast"); t.textContent = s; t.classList.add("xon"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("xon"), 1900); };

  // pixel frames, drawn in the view's own ink (LOG's pxFrame)
  const cssv = (k) => getComputedStyle(tx).getPropertyValue(k).trim();
  function pxFrame(line, fill) {
    const r = (x, y, w, hh, c) => `<rect x='${x}' y='${y}' width='${w}' height='${hh}' fill='${c}'/>`; let s = "";
    if (fill !== "none") s += r(1, 2, 10, 8, fill) + r(2, 1, 8, 10, fill);
    s += r(2, 0, 8, 1, line) + r(2, 11, 8, 1, line) + r(0, 2, 1, 8, line) + r(11, 2, 1, 8, line) + r(1, 1, 1, 1, line) + r(10, 1, 1, 1, line) + r(1, 10, 1, 1, line) + r(10, 10, 1, 1, line);
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' shape-rendering='crispEdges'>${s}</svg>`)}")`;
  }
  const PXE = new Map(); const pxEdge = (c) => { if (!PXE.has(c)) PXE.set(c, pxFrame(c, "none")); return PXE.get(c); };
  let INK = {};
  function makeAssets() {
    INK = { ink: cssv("--ink"), ink2: cssv("--ink2"), ink3: cssv("--ink3"), acc: cssv("--acc"), paper: cssv("--paper") };
    tx.style.setProperty("--px-btn", pxFrame(INK.ink, "none")); tx.style.setProperty("--px-pop", pxFrame(INK.ink, INK.paper)); tx.style.setProperty("--px-accb", pxFrame(INK.acc, INK.acc));
    drawTitle();
  }
  function drawTitle() {  // the name drawn in cells, as LOG's is
    const c = $("#txtitle"), g = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), rows = 8, cell = 2, text = "VIA VOCE";
    g.font = "700 40px Inter, system-ui, sans-serif"; const capH = g.measureText("H").actualBoundingBoxAscent || 28, fs = (40 * rows) / capH;
    g.font = `700 ${fs}px Inter, system-ui, sans-serif`; const W = Math.ceil(g.measureText(text).width + text.length) + 4, H = rows + 3;
    g.canvas.width = W; g.canvas.height = H; g.font = `700 ${fs}px Inter, system-ui, sans-serif`; try { g.letterSpacing = "1px"; } catch (e) {}
    g.fillText(text, 1, rows + 1); const d = g.getImageData(0, 0, W, H).data;
    c.width = W * cell; c.height = H * cell; c.style.width = W * cell + "px"; c.style.height = H * cell + "px";
    const o = c.getContext("2d"); o.fillStyle = INK.ink || "#1B1916";
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 96) o.fillRect(x * cell, y * cell, cell, cell);
  }
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { makeAssets(); if (TX.open) renderAll(); });

  // ---------- state
  const TX = { open: false, q: "", node: null, bad: false, held: [], pin: -1, past: [], fut: [], scope: "here", lastNow: -1, userScroll: 0, arrive: new Set(), hover: null };

  // a word as the editor sees it
  const N = () => (base ? base.words.length : 0);
  function info(i) {
    const b = base.words[i], w = data.words[i], fx = i in fixes, rm = fx && fixes[i] === "";
    const raw = rm ? b.w.trim() : fx ? fixes[i] : w.w.trim(), mk = VC.markOf(raw);
    const mark = (P.marks || {})[i] || mk.mark;
    return { i, b, w, fx, rm, text: mk.text.trim(), orig: b.w.trim(), fl: !!b.fl && !fx, un: !fx && b.p != null && b.p < 0.5 && !b.fl,
      ed: (P.edits || {})[i] || null, mark: mark === "none" ? null : mark, s: b.s, e: b.e };
  }
  const exists = (i) => i >= 0 && i < N() && (i in fixes || base.words[i].w.trim());
  const thName = (i) => { const k = effTh(i); return k == null ? null : thList()[k] || null; };
  const thHidden = (n) => (P.thOff || []).includes(n);
  let TCOL = [];
  function themeCols() {  // the Notion theme colours, made to read on LOG's paper
    const pal = { bg: INK.paper || "#F7F3EB", ink: INK.ink || "#1B1916", neutral: INK.ink3 || "#6F6C67", accent: INK.acc || "#E0452A" };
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
      const w = base.words[i], gap = prevE == null ? 0 : w.s - prevE, endP = /[.?!…]["”’)]*$/.test(prevT);
      if (!cur || gap > 1.2 || (endP && gap > 0.35) || (cur.ids.length >= 70 && endP) || cur.ids.length >= 120) { cur = { k: BLK.length, s: w.s, ids: [], before: prevE == null ? 0 : gap }; BLK.push(cur); }
      cur.ids.push(i); BLKOF[i] = cur.k; prevE = w.e; prevT = w.w.trim();
    }
    BLK.forEach((B) => (B.e = base.words[B.ids[B.ids.length - 1]].e));
  }

  // ---------- the filter: LOG's set algebra over words
  const OPS = { and: "∩", or: "∪", not: "¬" };
  const normQ = (s) => s.replace(/\/(and|or|not)\b/gi, (m, w) => OPS[w.toLowerCase()]);
  function lex(s) {
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if ("∩∪¬()".includes(c)) { out.push({ t: c, at: i }); i++; continue; }
      if (c === "&") { out.push({ t: "∩", at: i }); i++; continue; } if (c === "|") { out.push({ t: "∪", at: i }); i++; continue; }
      if (c === '"' || c === "“" || c === "”") { const r = s.slice(i + 1).search(/["“”]/), j = r < 0 ? s.length : i + 1 + r; out.push({ t: "txt", v: s.slice(i + 1, j), at: i }); i = j + 1; continue; }
      const m = s.slice(i).match(/^#?[\p{L}\p{N}_\-.']+/u); if (m) { out.push({ t: "name", v: m[0].replace(/^#/, ""), at: i }); i += m[0].length; continue; }
      i++;
    }
    return out;
  }
  function parse(toks) {
    let p = 0; const peek = () => toks[p], eat = () => toks[p++], starts = (t) => t && ["name", "txt", "(", "¬"].includes(t.t);
    function expr() { let l = term(); while (peek() && peek().t === "∪") { eat(); l = { op: "∪", a: l, b: term() }; } return l; }
    function term() { let l = fac(); while (peek() && (peek().t === "∩" || starts(peek()))) { if (peek().t === "∩") eat(); l = { op: "∩", a: l, b: fac() }; } return l; }
    function fac() { const t = eat(); if (!t) throw new Error("end"); if (t.t === "¬") return { op: "¬", a: fac() }; if (t.t === "(") { const e = expr(); if (!peek() || peek().t !== ")") throw new Error("paren"); eat(); return e; } if (t.t === "name" || t.t === "txt") return t; throw new Error("tok"); }
    if (!toks.length) return null; const e = expr(); if (p < toks.length) throw new Error("extra"); return e;
  }
  const keyN = (s) => String(s || "").toLowerCase().replace(/[-_\s]+/g, " ").trim();
  const tagName = (n) => String(n).replace(/\s+/g, "-");
  const SETS = { changed: "corrected words", removed: "out of the captions", fillers: "um, uh and the like", unsure: "heard with doubt", terms: "glossary terms", suggested: "terms waiting for a yes", marked: "struck, accented or tagged", emphasized: "heavier or quieter" };
  const ICONS = { changed: "·", removed: "—", fillers: "~", unsure: "?", terms: "◇", suggested: "◌", marked: "✕", emphasized: "↕" };
  const ALL = () => { const o = []; for (let i = 0; i < N(); i++) if (exists(i)) o.push(i); return o; };
  function sysSet(n) {
    const U = ALL(), f = (p) => new Set(U.filter(p));
    switch (n) {
      case "changed": return f((i) => i in fixes && fixes[i] !== "");
      case "removed": return f((i) => fixes[i] === "");
      case "fillers": return f((i) => info(i).fl);
      case "unsure": return f((i) => info(i).un);
      case "terms": return f((i) => !!termOf[i]);
      case "suggested": return f((i) => { const s = termSt(i); return !!s && s.st === "s"; });
      case "marked": return f((i) => !!info(i).mark);
      case "emphasized": return f((i) => !!(P.edits || {})[i]);
    }
    return null;
  }
  function themeSet(name) { const U = ALL(); return new Set(U.filter((i) => thName(i) === name)); }
  const wtxt = (i) => keyN(info(i).text);
  function includes(phrase) {
    const q = keyN(phrase).split(/\s+/).filter(Boolean), out = new Set(); if (!q.length) return out; const U = ALL();
    if (q.length === 1) { U.forEach((i) => { if (wtxt(i).includes(q[0])) out.add(i); }); return out; }
    for (let j = 0; j + q.length <= U.length; j++) { const sl = U.slice(j, j + q.length); if (sl.map(wtxt).join(" ").includes(q.join(" "))) sl.forEach((i) => out.add(i)); }
    return out;
  }
  function evalN(n) {
    if (!n) return null;
    if (n.op === "¬") { const a = evalN(n.a); return new Set(ALL().filter((i) => !a.has(i))); }
    if (n.op === "∩") { const a = evalN(n.a), b = evalN(n.b); return new Set([...a].filter((x) => b.has(x))); }
    if (n.op === "∪") return new Set([...evalN(n.a), ...evalN(n.b)]);
    if (n.t === "txt") return includes(n.v);
    if (n.t === "name") { const lo = n.v.toLowerCase(), sy = SETS[lo] ? sysSet(lo) : null; if (sy) return sy; const th = thList().find((x) => keyN(x) === keyN(n.v)); if (th) return themeSet(th); return includes(n.v); }
    return new Set();
  }
  function recomputeQ() { try { TX.node = parse(lex(TX.q)); TX.bad = false; } catch (e) { TX.node = null; TX.bad = !!TX.q.trim(); } $("#txqf").classList.toggle("bad", TX.bad); }
  function curSet() { if (!TX.node) return null; try { return evalN(TX.node); } catch (e) { return null; } }
  function setQ(q, fromField) { TX.q = normQ(q); if (!fromField) $("#txq").value = TX.q; recomputeQ(); renderLog(); renderTags(); }
  function queryNames(q) {
    const toks = lex(normQ(q)), pos = new Set(), neg = new Set(), or = new Set();
    toks.forEach((t, i) => { if (t.t !== "name") return; const n = keyN(t.v), pv = toks[i - 1]; if (pv && pv.t === "¬") neg.add(n); else { pos.add(n); if ((pv && pv.t === "∪") || (toks[i + 1] && toks[i + 1].t === "∪")) or.add(n); } });
    return { pos, neg, or };
  }
  function qToggle(name0, mode) {
    const name = tagName(name0), toks = lex(TX.q), lo = keyN(name), idx = toks.findIndex((t) => t.t === "name" && keyN(t.v) === lo); let q = TX.q;
    if (idx >= 0) {
      let a = toks[idx].at, b = a + toks[idx].v.length + (q[a] === "#" ? 1 : 0); if (idx > 0 && toks[idx - 1].t === "¬") a = toks[idx - 1].at;
      const before = q.slice(0, a).replace(/\s*[∩∪]?\s*$/, ""), after = q.slice(b).replace(/^\s*/, "");
      q = (before && after && !/^[∩∪)]/.test(after) ? before + " ∩ " + after : before + " " + after).trim().replace(/^[∩∪]\s*/, "").replace(/\s*[∩∪]$/, "");
    } else {
      const tok = (mode === "not" ? "¬" : "") + name, t = q.trim(), op = mode === "or" ? "∪" : "∩", other = op === "∪" ? "∩" : "∪";
      const wrap = t.includes(other) && !(t.startsWith("(") && t.endsWith(")")) ? `(${t})` : t; q = t ? `${wrap} ${op} ${tok}` : tok;
    }
    setQ(q.replace(/\s{2,}/g, " ").trim());
  }

  // ---------- the log
  function wordHTML(I, set, k) {
    let cls = "xw"; const th = thName(I.i), hid = th && thHidden(th);
    if (I.rm) cls += " st"; else if (I.fx) cls += " cr";
    if (I.fl) cls += " xfl"; if (I.un) cls += " un";
    const ts = termSt(I.i); if (ts && ts.st === "s" && !I.rm) cls += " tsug";
    if (I.ed === "emph") cls += " em"; else if (I.ed === "quiet") cls += " qt";
    if (I.mark) cls += " mk-" + I.mark;
    if (TX.arrive.has(I.i) && prefs.arrive && !reduced) cls += " arr";
    if (TX.pin === I.i) cls += " ins";
    const st = th && !hid ? ` data-th="1" style="--c:${colOf(th)};--i:${k}"` : TX.arrive.has(I.i) ? ` style="--i:${k}"` : "";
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
      if (prev != null) { const sameTh = !hid && pth === th; out.push(`<span class="sp"${sameTh && mark !== "bookend" ? ` data-th="1" style="--c:${colOf(th)}"` : ""}> </span>`); }
      let pre = "", post = "";
      if (!hid && mark === "bookend") { if (pth !== th) pre = `<i class="bk xs" style="--c:${colOf(th)}"></i>`; if (nth !== th) post = `<i class="bk xe" style="--c:${colOf(th)}"></i>`; }
      out.push(pre + wordHTML(I, set, n) + post); prev = i; n++;
    }
    return `<div class="blk" data-b="${B.k}"><span class="bt" data-t="${B.s}">${fmt(B.s)}</span>${out.join("")}</div>`;
  }
  function renderLog() {
    if (!TX.open || !data) return;
    const box = $("#txc"), set = curSet(), parts = [];
    $("#txlogi").dataset.hl = prefs.hl; box.className = "mk-" + prefs.mark;
    tx.style.setProperty("--lfs", prefs.lfs + "px"); $("#txlogi").style.setProperty("--mw", prefs.mw + "ch");
    parts.push(`<div class="day">${esc((CAP && CAP.title) || "Untitled")}<small>· ${fmt(data.duration || 0)}</small></div>`);
    let om = [], omB = 0, shown = 0, blocks = 0;
    const flushOm = () => { if (!om.length) return; const L = clamp(Math.ceil(om.length / 60), 1, 4); parts.push(`<div class="el" style="--l:${L}" role="button" tabindex="0"><div class="el-t">${esc(om.slice(0, 420).join(" "))}${om.length > 420 ? " …" : ""}</div><span class="el-n">${plural(om.length, "word")} folded${omB > 1 ? " · " + omB + " passages" : ""}</span></div>`); om = []; omB = 0; };
    for (const B of BLK) {
      const vis = set ? B.ids.filter((i) => set.has(i)) : B.ids;
      if (!vis.length) { B.ids.forEach((i) => om.push(info(i).text)); omB++; continue; }
      flushOm();
      if (!set && B.before >= 4) parts.push(`<div class="gap">pause · ${Math.round(B.before)} s</div>`);
      parts.push(blockHTML(B, set)); shown += vis.length; blocks++;
    }
    flushOm();
    if (!blocks) parts.push(`<p class="empty">${set ? "nothing in the transcript answers this filter." : "no words yet."}</p>`);
    box.innerHTML = parts.join(""); TX.arrive.clear(); TX.lastNow = -1;
    $("#txqn").textContent = set ? `${plural(shown, "word")} · ${plural(blocks, "passage")}` : plural(ALL().length, "word");
    restoreSel(); selDraw(); nowMark(true); mmDraw(); keptUI();
  }
  $("#txc").addEventListener("click", (e) => {
    const el = e.target.closest(".el"); if (el) { el.classList.toggle("open"); return; }
    const bt = e.target.closest(".bt"); if (bt) { seek(+bt.dataset.t - 0.2); return; }
    const sp = e.target.closest(".xw"); if (sp && getSelection().isCollapsed) { closeSel(); openInsp(+sp.dataset.i); }
  });

  // ---------- doing things: every edit goes through act(), so undo and redo cover corrections, emphasis, themes and marks alike
  const snap = () => JSON.stringify({ fixes, GL, P, TH });
  function put(s) {
    const o = JSON.parse(s); fixes = o.fixes; GL = o.GL; if (o.TH) { TH = o.TH; if (typeof syncThumb === "function") syncThumb(); }
    applyFixes(); setP(o.P, false); saveEdits();
    renderAll(); ctlSync(); whenBuilt(() => { themeCols(); renderAll(); picSoon(); if (typeof renderWords === "function") renderWords(); });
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
    TX.fut = []; undoUI(); ctlSync(); whenBuilt(picSoon);
  }
  /* the thumbnail's controls (its own panel) step through the same history */
  if (typeof setT === "function") { const setT0 = setT; setT = function (patch, lk) { const before = snap(); setT0(patch, lk, false); undoStep("thumbnail", before, snap(), "thumb:" + Object.keys(Object.assign({}, patch || {}, lk || {})).join(",")); }; }
  function act(label, fn) {
    const before = snap(); const patch = fn() || {};
    applyFixes(); setP(patch, false); saveEdits();
    const after = snap(); if (after === before) return;
    TX.past.push({ label, before, after }); if (TX.past.length > 300) TX.past.shift(); TX.fut = []; undoUI(); toast(label);
    renderAll(); whenBuilt(() => { themeCols(); renderAll(); if (typeof renderWords === "function") renderWords(); });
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
  function playFrom(i) { seek(base.words[i].s - 0.3); au.play().catch(() => {}); }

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
  function place(pop, r, below = true) {
    pop.hidden = false; const W = pop.offsetWidth, H = pop.offsetHeight, vw = innerWidth, vh = visualViewport ? visualViewport.height : innerHeight;
    let x = clamp(r.left, 10, vw - W - 10), y = below ? r.bottom + 8 : r.top - H - 8; if (y + H > vh - 10) y = r.top - H - 8; if (y < 10) y = Math.min(vh - H - 10, r.bottom + 8);
    pop.style.left = x + "px"; pop.style.top = Math.max(10, y) + "px";
  }
  const ICO = {
    strike: `<span class="ic-t st">abc</span>`, unstrike: `<span class="ic-t ust">abc</span>`, retype: `<span class="ic-t">a→b</span>`,
    heavier: `<span class="ic-t hv">A</span>`, quieter: `<span class="ic-t qt">a</span>`, mstrike: `<span class="ic-t mks">S</span>`, accent: `<span class="ic-t ac">a</span>`,
    tag: `<span class="ic-t tg"><span>TAG</span></span>`, play: `<svg width="14" height="16" viewBox="0 0 14 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M3 2h2v1h2v1h2v1h2v1h1v2h-1v1h-2v1H9v1H7v1H5v1H3z" fill="currentColor"/></svg>`,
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
    const redraw = (focus) => { const r = { left: parseFloat(pop.style.left) || 0, top: parseFloat(pop.style.top) - 8, bottom: parseFloat(pop.style.top) - 8 }; requestAnimationFrame(() => { openSel(TX.held, r); if (focus) { const i = pop.querySelector(".field input"); if (i) i.focus(); } }); };
    const [fld, sug] = themeField(ids, redraw);
    const acts = h("div", { class: "acts icons" }), cap = h("div", { class: "acap", "aria-hidden": "true" });
    const say = (n, d) => { cap.replaceChildren(...(n ? [h("b", {}, n), " ", d] : [])); cap.classList.toggle("xon", !!n); };
    const ab = (k, lab, desc, ico, fn) => { const b = h("button", { class: "ib", type: "button", "data-k": k, "aria-label": `${lab}: ${desc}` }); b.innerHTML = ico; b.addEventListener("pointerdown", (e) => e.preventDefault()); b.addEventListener("click", fn);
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
    ab("play", "play", "plays from the first of these words", ICO.play, () => { playFrom(ids[0]); });
    ab("copy", "copy", "copies the words as plain text", ICO.copy, () => { const t = ids.filter((i) => fixes[i] !== "").map((i) => info(i).text).join(" "); navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast("copied"), () => toast("copy refused")); });
    pop.replaceChildren(head, fld, sug, themeChips(ids, redraw), scopeRow(redraw), acts, cap);
    const r = rect || ($(`#txc [data-i="${ids[ids.length - 1]}"]`) || $("#txc")).getBoundingClientRect(); place(pop, r); heldUI(); selDraw();
  }
  function retypeField(ids, pop) {
    const cur = words(ids).map((i) => (fixes[i] === "" ? "" : info(i).text)).filter(Boolean).join(" ");
    const inp = h("input", { value: cur, "aria-label": "Retype these words", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
    const f = h("div", { class: "field" }, h("span", { class: "lab" }, "retype"), inp);
    pop.replaceChildren(pop.firstChild, f, h("div", { class: "m" }, "enter keeps it · esc leaves it as it was")); inp.focus(); inp.select();
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); retype(ids, inp.value); closeSel(true); } if (e.key === "Escape") { e.preventDefault(); closeSel(true); } });
  }
  function closeSel(clear) { $("#txsel").hidden = true; TX.held = []; selDraw(); heldUI(); if (clear) getSelection().removeAllRanges(); }

  // ---------- one word's own card (a tap): its time, what it was, its theme, and the quick edits
  function openInsp(i, editing) {
    if (!exists(i)) return; const I = info(i), pop = $("#txinsp");
    TX.pin = i; $$("#txc .ins").forEach((x) => x.classList.remove("ins")); const el = $(`#txc [data-i="${i}"]`); if (el) el.classList.add("ins");
    const kids = [h("div", { class: "t" }, tc(I.s), h("small", {}, `→ ${tc(I.e)}`))];
    if (I.rm) kids.push(h("div", { class: "m" }, "struck · out of the captions"));
    else if (I.fx) kids.push(h("div", { class: "m" }, "was ", h("b", {}, `“${I.orig}”`), " · Claude re-times it on its next run"));
    if (I.fl) kids.push(h("div", { class: "m" }, "a filler · hidden in the captions unless fillers are shown"));
    if (I.un) kids.push(h("div", { class: "m" }, `heard with doubt · ${Math.round((I.b.p || 0) * 100)}%`));
    if (I.ed) kids.push(h("div", { class: "m" }, I.ed === "emph" ? "heavier" : I.ed === "quiet" ? "quieter" : "normal weight"));
    if (I.mark) kids.push(h("div", { class: "m" }, `marked · ${I.mark}`));
    const ts = termSt(i);
    if (ts) { const g = h("div", { class: "m" }, "glossary · ", h("b", {}, ts.t.t), ts.st === "s" ? " · suggested" : ts.st === "r" ? " · rejected" : " · in the glossary");
      kids.push(g);
      if (ts.st === "s") { const ok = h("button", { class: "ghost", type: "button" }, "accept"), no = h("button", { class: "ghost", type: "button" }, "reject");
        ok.onclick = () => { act(`accepted · ${ts.t.t}`, () => { glOp({ op: "accept", term: ts.t.t }); }); requestAnimationFrame(() => openInsp(i)); };
        no.onclick = () => { act(`rejected · ${ts.t.t}`, () => { glOp({ op: "reject", term: ts.t.t }); }); requestAnimationFrame(() => openInsp(i)); };
        kids.push(h("div", { class: "acts", style: "margin-top:4px;padding-top:2px" }, ok, no)); }
    }
    const th = thName(i);
    if (th) { const b = h("button", { class: "xchip", type: "button", style: `--c:${colOf(th)}`, "aria-label": `take ${th} off` }, h("i", { class: "xsw", style: `--c:${colOf(th)}` }), th, h("span", { class: "x" }, "×"));
      b.onclick = () => { theme([i], ""); openInsp(i); }; kids.push(h("div", { class: "tgs" }, b)); }
    else kids.push(h("div", { class: "m" }, "no theme"));
    const acts = h("div", { class: "acts" });
    const cb = h("button", { class: "ghost", type: "button", "data-a": "correct" }, "correct"); cb.onclick = () => editWord(i, acts);
    const sb = h("button", { class: "ghost", type: "button" }, I.rm ? "back" : "strike"); sb.onclick = () => { strike([i]); openInsp(i); };
    const tb = h("button", { class: "ghost", type: "button" }, "theme"); tb.onclick = () => { closeInsp(); openSel([i], el && el.getBoundingClientRect()); setTimeout(() => { const x = $("#txsel .field input"); if (x) x.focus(); }, 30); };
    const pb = h("button", { class: "ghost", type: "button" }, "play"); pb.onclick = () => playFrom(i);
    acts.append(cb, sb, tb, pb); kids.push(acts);
    pop.replaceChildren(...kids); if (el) place(pop, el.getBoundingClientRect()); heldUI();
    if (editing) editWord(i, acts);
  }
  /* correcting in the card: enter keeps it, tab keeps it and goes on to the next word (shift-tab, the one before), esc leaves it */
  function editWord(i, acts) {
    const I = info(i), inp = h("input", { value: I.rm ? "" : I.text, "aria-label": "Corrected word", maxlength: "80", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "done" });
    acts.replaceWith(h("div", { class: "field" }, h("span", { class: "lab" }, "correct"), inp)); inp.focus(); inp.select();
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); correct(i, inp.value); requestAnimationFrame(() => openInsp(i)); }
      else if (e.key === "Tab") { e.preventDefault(); correct(i, inp.value); const j = step(i, e.shiftKey ? -1 : 1); requestAnimationFrame(() => { if (j >= 0) { toView(j); openInsp(j, true); } else openInsp(i); }); }
      else if (e.key === "Escape") { e.preventDefault(); openInsp(i); }
    });
  }
  function closeInsp() { $("#txinsp").hidden = true; TX.pin = -1; $$("#txc .ins").forEach((x) => x.classList.remove("ins")); heldUI(); }
  const step = (i, d) => { let q = i + d; while (q >= 0 && q < N() && (!exists(q) || !$(`#txc [data-i="${q}"]`))) q += d; return q >= 0 && q < N() ? q : -1; };
  function toView(i) { const el = $(`#txc [data-i="${i}"]`), log = $("#txlog"); if (!el) return; const r = el.getBoundingClientRect(), L = log.getBoundingClientRect(); if (r.top < L.top + 40 || r.bottom > L.bottom - 40) log.scrollTop += r.top - (L.top + L.height * 0.4); }
  document.addEventListener("pointerdown", (e) => {
    if (!TX.open) return;
    for (const id of ["#txsel", "#txinsp"]) { const p = $(id); if (!p.hidden && !p.contains(e.target)) { if (id === "#txinsp" && e.target.closest && e.target.closest("#txc .xw")) continue; if (id === "#txsel" && e.target.closest && e.target.closest("#txc")) continue; id === "#txinsp" ? closeInsp() : closeSel(); } }
    if (!$("#txqs").hidden && !(e.target.closest && e.target.closest(".qwrap"))) $("#txqs").hidden = true;
  }, true);
  $("#txlog").addEventListener("scroll", () => { if (!$("#txinsp").hidden) { const el = $(`#txc [data-i="${TX.pin}"]`); if (el) place($("#txinsp"), el.getBoundingClientRect()); } if (!$("#txsel").hidden && TX.held.length) { const el = $(`#txc [data-i="${TX.held[TX.held.length - 1]}"]`); if (el) place($("#txsel"), el.getBoundingClientRect()); } selDraw(); mmDraw(); }, { passive: true });
  for (const ev of ["wheel", "touchmove"]) $("#txlog").addEventListener(ev, () => { TX.userScroll = performance.now(); followUI(); }, { passive: true });

  // the theme cards that the held words carry light up: solid when all of them do, dashed when some do
  function heldUI() {
    const ids = !$("#txsel").hidden && TX.held.length ? TX.held : TX.pin >= 0 ? [TX.pin] : [], ws = words(ids), cnt = new Map();
    ws.forEach((i) => { const n = thName(i); if (n) cnt.set(n, (cnt.get(n) || 0) + 1); });
    $$("#txth .xtc").forEach((c) => { const k = cnt.get(c.dataset.n) || 0; c.classList.toggle("as-all", !!ws.length && k === ws.length); c.classList.toggle("as-some", k > 0 && k < ws.length); });
  }

  // ---------- the left panel: themes and sets as cards
  function card(name, count, color, sys, qn) {
    const lo = keyN(name), q = qn.neg.has(lo) ? "neg" : qn.or.has(lo) ? "or" : qn.pos.has(lo) ? "on" : "";
    const el = h("div", { class: "xtc" + (q ? " q-" + q : "") + (!sys && thHidden(name) ? " off" : "") + (name.length > 15 ? " wide" : ""), "data-n": name, "data-sys": sys ? "" : null, style: `--c:${color};--pxb:${pxEdge(color)}`, role: "button", tabindex: "0", "aria-label": `${name}, ${plural(count, "word")}`, title: sys ? SETS[name] : "" },
      h("span", { class: "bn" }, sys ? `${ICONS[name]} ${name}` : name), h("span", {}, q ? h("b", { class: "qb" }, q === "neg" ? "¬" : q === "or" ? "∪" : "∩") : null), h("span", { class: "bct" }, String(count)));
    let holdT = 0, held = false;
    el.addEventListener("pointerdown", () => { held = false; holdT = setTimeout(() => { held = true; qToggle(name, "not"); }, 520); });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, () => clearTimeout(holdT));
    el.addEventListener("click", (e) => { if (held) return; qToggle(name, e.altKey ? "not" : e.shiftKey ? "or" : "and"); });
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); qToggle(name, "and"); } });
    el.addEventListener("contextmenu", (e) => { e.preventDefault(); qToggle(name, "not"); });
    if (!sys) { el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") light(name); }); el.addEventListener("pointerleave", () => light(null));
      // the theme's colour in the captions, on or off (the studio's old theme switch)
      const off = thHidden(name), hb = h("button", { class: "thh", type: "button", "aria-pressed": String(off), "aria-label": `${off ? "show" : "hide"} ${name}'s colour in the captions`, title: off ? "colour hidden in the captions · tap to show" : "tap to hide this colour in the captions" }, off ? "○" : "●");
      hb.addEventListener("pointerdown", (e) => e.stopPropagation());
      hb.onclick = (e) => { e.stopPropagation(); const s = new Set(P.thOff || []); s.has(name) ? s.delete(name) : s.add(name); look({ thOff: [...s] }, `${name} · colour ${s.has(name) ? "hidden" : "shown"}`); renderAll(); };
      el.append(hb); }
    return el;
  }
  function light(name) {  // hovering a theme card washes its words in its colour, and marks them on the map
    TX.hover = name; $$("#txc .xw.lit").forEach((x) => x.classList.remove("lit"));
    if (name) { const c = colOf(name); $$("#txc .xw").forEach((x) => { if (thName(+x.dataset.i) === name) { x.classList.add("lit"); x.style.setProperty("--lc", c); } }); }
    mmDraw();
  }
  function renderTags() {
    if (!TX.open) return; const qn = queryNames(TX.q), U = ALL(), cnt = new Map();
    U.forEach((i) => { const n = thName(i); if (n) cnt.set(n, (cnt.get(n) || 0) + 1); });
    const th = thList().filter((n) => cnt.has(n) || TX.q.toLowerCase().includes(keyN(n)));
    $("#txth").replaceChildren(...(th.length ? th.map((n) => card(n, cnt.get(n) || 0, colOf(n), false, qn)) : [h("p", { class: "xhint" }, "no themes in this recording yet. select words and name a theme.")]));
    $("#txsets").replaceChildren(...Object.keys(SETS).map((n) => card(n, (sysSet(n) || new Set()).size, INK.ink2, true, qn)));
    heldUI();
  }

  // ---------- the filter line
  const qi = $("#txq"); let qT = 0, qsi = 0;
  function qTok() { const v = qi.value, p = qi.selectionStart ?? v.length, m = v.slice(0, p).match(/#?[\p{L}\p{N}_\-.']*$/u); return { tok: m ? m[0].replace(/^#/, "") : "", a: m ? p - m[0].length : p, p }; }
  function qSug() {
    const { tok } = qTok(), lo = keyN(tok), box = $("#txqs"); if (!lo || document.activeElement !== qi) { box.hidden = true; return []; }
    const all = [...thList().map((n) => ({ n: tagName(n), c: colOf(n) })), ...Object.keys(SETS).map((n) => ({ n, sys: ICONS[n] }))];
    const os = all.filter((o) => keyN(o.n).includes(lo) && keyN(o.n) !== lo).sort((a, b) => keyN(b.n).startsWith(lo) - keyN(a.n).startsWith(lo) || a.n.localeCompare(b.n)).slice(0, 7);
    if (!os.length) { box.hidden = true; return []; } qsi = clamp(qsi, 0, os.length - 1);
    box.replaceChildren(...os.map((o, i) => { const b = h("button", { type: "button", class: i === qsi ? "xon" : "", role: "option" }, o.sys ? h("span", { style: "width:8px;color:var(--ink2)" }, o.sys) : h("i", { class: "xsw", style: `--c:${o.c}` }), o.n); b.addEventListener("pointerdown", (e) => e.preventDefault()); b.onclick = () => qPick(o.n); return b; }));
    box.hidden = false; return os;
  }
  function qPick(n) { const { a, p } = qTok(), v = qi.value; qi.value = v.slice(0, a) + n + " " + v.slice(p).replace(/^\s*/, ""); const c = a + n.length + 1; qi.setSelectionRange(c, c); $("#txqs").hidden = true; setQ(qi.value, true); }
  qi.addEventListener("input", () => { const v = normQ(qi.value); if (v !== qi.value) { const p = qi.selectionStart - (qi.value.length - v.length); qi.value = v; qi.setSelectionRange(p, p); } qsi = 0; qSug(); clearTimeout(qT); qT = setTimeout(() => setQ(qi.value, true), 110); });
  qi.addEventListener("keydown", (e) => {
    const box = $("#txqs");
    if (!box.hidden) { const os = qSug(); if (e.key === "ArrowDown") { qsi++; qSug(); e.preventDefault(); return; } if (e.key === "ArrowUp") { qsi--; qSug(); e.preventDefault(); return; } if ((e.key === "Enter" || e.key === "Tab") && os[qsi]) { e.preventDefault(); qPick(os[qsi].n); return; } if (e.key === "Escape") { box.hidden = true; e.preventDefault(); return; } }
    if (e.key === "Escape") { qi.value = ""; setQ("", true); qi.blur(); } if (e.key === "Enter") { clearTimeout(qT); setQ(qi.value, true); box.hidden = true; }
  });

  // ---------- tools
  function opts(host, label, key, list, after) {
    const row = h("div", { class: "xrow" }, h("span", { class: "k" }, label)), o = h("div", { class: "opts" });
    list.forEach(([v, l]) => { const b = h("button", { type: "button", "aria-pressed": String(prefs[key] === v) }, l); b.onclick = () => { prefs[key] = v; savePrefs(); $$("button", o).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); (after || renderLog)(); }; o.append(b); });
    row.append(o); host.append(row);
  }
  function rng(host, label, key, a, b, stp, unit) {
    const v = h("b", {}, prefs[key] + unit), inp = h("input", { type: "range", min: a, max: b, step: stp, value: prefs[key], "aria-label": label });
    inp.oninput = () => { prefs[key] = +inp.value; v.textContent = prefs[key] + unit; savePrefs(); renderLog(); };
    host.append(h("div", { class: "xrow" }, h("span", { class: "k" }, label), h("div", { class: "rng" }, inp, v)));
  }
  function buildTools() {
    const pg = $("#txt-page"), mk = $("#txt-mark"), sl = $("#txt-sel");
    rng(pg, "size", "lfs", 14, 24, 1, "px"); rng(pg, "width", "mw", 40, 90, 2, "ch");
    opts(pg, "fillers", "fillers", [["show", "shown"], ["hide", "hidden"]]);
    opts(pg, "arrive", "arrive", [[true, "on"], [false, "off"]], () => {});
    opts(mk, "themes", "mark", [["bookend", "bookend"], ["underline", "underline"], ["wash", "wash"], ["ink", "ink"]]);
    mk.append(h("p", { class: "xhint" }, "dotted: heard with doubt · dashed: a glossary term waiting for a yes · a red point: corrected · struck: out of the captions"));
    opts(sl, "band", "hl", [["ember", "ember"], ["tide", "tide"], ["stone", "stone"], ["scan", "scan"], ["circuit", "circuit"]], () => { $("#txlogi").dataset.hl = prefs.hl; selDraw(); });
    sl.append(h("p", { class: "xhint" }, "drag across words, or tap one. on a phone, hold a word, then pull the handles."));
  }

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
    g.globalAlpha = 1;
    $("#txph").style.left = (t / dur) * r.width + "px";
    $("#txpbt").textContent = `${fmt(t)} / ${fmt(dur)}`;
  }
  (() => { const s = $("#txscrub"); let down = false; const go = (e) => { const r = s.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * (data.duration || au.duration || 0)); drawScrub(); };
    s.addEventListener("pointerdown", (e) => { down = true; s.setPointerCapture(e.pointerId); go(e); }); s.addEventListener("pointermove", (e) => { if (down) go(e); }); s.addEventListener("pointerup", () => (down = false)); })();
  function nowIndex(t) { let lo = 0, hi = N() - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (base.words[m].s <= t) { k = m; lo = m + 1; } else hi = m - 1; } return k; }
  function nowMark(force) {
    if (!TX.open || !base) return; const k = nowIndex(au.currentTime || 0);
    if (k === TX.lastNow && !force) return;
    $$("#txc .xw.now").forEach((x) => x.classList.remove("now")); $$("#txc .blk.playing").forEach((x) => x.classList.remove("playing"));
    TX.lastNow = k; if (k < 0) return;
    const el = $(`#txc [data-i="${k}"]`); if (el) { el.classList.add("now"); const b = el.closest(".blk"); if (b) b.classList.add("playing"); }
    const following = prefs.follow && !(TX.userScroll && performance.now() - TX.userScroll < 4000);
    if (el && following && (!au.paused || force)) { const log = $("#txlog"), r = el.getBoundingClientRect(), L = log.getBoundingClientRect(); const dy = r.top - (L.top + L.height * 0.4); if (Math.abs(dy) > L.height * 0.22 || force) log.scrollTo({ top: log.scrollTop + dy, behavior: force || reduced ? "auto" : "smooth" }); }
    followUI();
  }
  au.addEventListener("play", () => { if (TX.open) $("#txplay").textContent = "pause"; });
  au.addEventListener("pause", () => { if (TX.open) $("#txplay").textContent = "play"; });

  // ---------- the map: the recording in miniature, top to bottom in time; themes in their colours, corrections in vermilion
  const MM = { drag: false };
  function mmDraw() {
    if (!TX.open || !base) return; const c = $("#txmini"), r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); if (!r.height) return;
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); const g = c.getContext("2d"), H = c.height, W = c.width, dur = data.duration || 1;
    const narrow = r.width < 30, cols = narrow ? 4 : 10, cw = W / cols;
    BLK.forEach((B) => B.ids.forEach((i, k) => {
      const I = info(i), th = thName(i), y = Math.round(((I.s) / dur) * H), x = Math.round((k % cols) * cw);
      let col = INK.ink, a = 0.35;
      if (I.rm) { col = INK.ink3; a = 0.25; } else if (I.fx) { col = INK.acc; a = 1; } else if (th && !thHidden(th)) { col = colOf(th); a = TX.hover && TX.hover !== th ? 0.25 : 0.95; }
      if (TX.hover && th !== TX.hover && !I.fx) a = Math.min(a, 0.18);
      g.globalAlpha = a; g.fillStyle = col; g.fillRect(x, y, Math.max(1, cw - dpr), Math.max(1, Math.round(1.5 * dpr)));
    }));
    g.globalAlpha = 1;
    // what the log shows now, as an outline; the playing moment, as a line
    const log = $("#txlog"), L = log.getBoundingClientRect(), bl = $$("#txc .blk"); let t0 = null, t1 = null;
    for (const b of bl) { const rr = b.getBoundingClientRect(); if (rr.bottom < L.top || rr.top > L.bottom) continue; const B = BLK[+b.dataset.b]; if (t0 == null) t0 = B.s; t1 = B.e; }
    if (t0 != null) { g.strokeStyle = INK.ink3; g.lineWidth = dpr; g.strokeRect(dpr / 2, Math.round((t0 / dur) * H), W - dpr, Math.max(3, Math.round(((t1 - t0) / dur) * H))); }
    g.fillStyle = INK.acc; g.fillRect(0, Math.round(((au.currentTime || 0) / dur) * H) - dpr, W, 2 * dpr);
  }
  (() => {
    const c = $("#txmini"), tip = $("#txmtip");
    const at = (e) => { const r = c.getBoundingClientRect(); return clamp((e.clientY - r.top) / r.height, 0, 1) * (data.duration || 1); };
    const blkAt = (t) => { let k = 0; for (const B of BLK) { if (B.s <= t) k = B.k; else break; } return BLK[k]; };
    const show = (e) => { const t = at(e), B = blkAt(t), r = c.getBoundingClientRect(), br = $("#txlogw").getBoundingClientRect();
      tip.querySelector("b").textContent = fmt(t); tip.querySelector("small").textContent = B ? B.ids.slice(0, 6).map((i) => info(i).text).join(" ") : "";
      tip.style.top = e.clientY - br.top + "px"; if (r.left - br.left < 120) { tip.style.left = r.right - br.left + 8 + "px"; tip.style.right = "auto"; } else { tip.style.right = br.right - r.left + 8 + "px"; tip.style.left = "auto"; } tip.classList.add("xon"); return B; };
    const go = (e) => { const B = show(e); if (!B) return; const el = $(`#txc .blk[data-b="${B.k}"]`), log = $("#txlog"); if (el) { log.scrollTop += el.getBoundingClientRect().top - log.getBoundingClientRect().top - log.clientHeight * 0.35; TX.userScroll = performance.now(); followUI(); } mmDraw(); };
    c.addEventListener("pointerdown", (e) => { MM.drag = true; c.setPointerCapture(e.pointerId); go(e); });
    c.addEventListener("pointermove", (e) => { if (MM.drag) go(e); else if (e.pointerType === "mouse") show(e); });
    c.addEventListener("pointerup", () => { MM.drag = false; tip.classList.remove("xon"); }); c.addEventListener("pointerleave", () => { if (!MM.drag) tip.classList.remove("xon"); });
    c.addEventListener("dblclick", (e) => { seek(at(e)); });
  })();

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
  function ctlRange([key, label, help, a, b, stp]) {
    const v = h("b", {}), inp = h("input", { type: "range", min: a, max: b, step: stp, "data-k": key, "aria-label": label });
    inp.oninput = () => { look({ [key]: +inp.value }, `${label.toLowerCase()} · ${fmtV(+inp.value, stp)}`, "rng:" + key); v.textContent = fmtV(+inp.value, stp); };
    inp.onchange = () => toast(`${label.toLowerCase()} · ${fmtV(+inp.value, stp)}`);
    return h("div", { class: "sl", title: help || "" }, h("div", { class: "slh" }, h("span", {}, label.toLowerCase()), v), inp, help ? h("div", { class: "slx" }, help) : null);
  }
  function lookCard(name, pp, saved) {
    const pal = VC.PALETTES[pp.palette] || VC.PALETTES.Blush, acc = VC.themeColors(pal, 1)[0];
    const el = h("button", { type: "button", class: "xtc lk", "data-look": saved ? saved.id : name, style: `--c:${acc};--pxb:${pxEdge(acc)}`, title: saved ? "a saved look" : NOTES[name] || "" },
      h("span", { class: "pv", style: `background:${pal.bg};color:${pal.ink};font-family:'${pp.font}'` }, "Aa", h("i", { style: `background:${acc}` })), h("span", { class: "bn" }, saved ? saved.name : name));
    el.onclick = () => look(Object.assign(VC.params(saved ? saved.params : { preset: name }), kept()), `look · ${saved ? saved.name : name}`);
    return el;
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
    host.append(sec("looks", "looks", looksBox, h("div", { class: "field", style: "margin-top:6px" }, nm),
      h("p", { class: "xlegend" }, "tap: the whole recording · next: hold words, then a look, for that stretch alone")));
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
      ctlOpts("Fillers", "fillers", [["hide", "hidden"], ["show", "shown"]])));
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
    const rb = h("button", { class: "xbtn acc", type: "button", id: "txrender" }, "render video");
    rb.onclick = async () => { renderReq = { at: Date.now(), params: recipe() }; await saveEdits(true); if (typeof renderLabel === "function") renderLabel(); ctlSync(); toast("render requested · say “process my voice notes” in Claude"); };
    host.append(sec("video", "video", h("p", { class: "xhint", id: "txrlab" }), rb));
    ctlSync();
  }
  function ctlSync() {
    const host = $("#txctl"); if (!host || !host.firstChild) return;
    $$("[data-k]", host).forEach((el) => {
      const k = el.dataset.k, v = P[k];
      if (el.tagName === "INPUT" && el.type === "range") { if (document.activeElement !== el) el.value = v; const b = el.parentElement.querySelector(".slh b"); if (b) b.textContent = fmtV(v, +el.step); }
      else if (el.dataset.v != null) el.setAttribute("aria-pressed", String(String(k === "stage" || k === "history" || k === "cards" ? +v || 0 : v) === el.dataset.v));
    });
    const dir = DIRECTIONS.find((d) => P.after === "live" && Object.entries(d.v).every(([k, v]) => Math.abs((+P[k] || 0) - v) < 0.001));
    $$("[data-dir]", host).forEach((b) => b.setAttribute("aria-pressed", String(!!dir && b.dataset.dir === dir.name)));
    const al = activeLook(), cur = al ? al.id : null, plain = Object.keys(diff()).length <= 1;
    $$("#txlooks .lk", host).forEach((c) => { const on = cur ? c.dataset.look === cur : plain && c.dataset.look === P.preset; c.classList.toggle("q-on", on); c.classList.toggle("q-near", !on && !cur && c.dataset.look === P.preset); });
    const sl = $("#txslides"); if (sl) { const d = Array.isArray(P.deck) ? P.deck : (data && data.deck) || []; sl.textContent = d.length ? `${plural(d.length, "slide")} · slides are edited in the studio's stage tab` : "no slides · the studio's stage tab adds them, or asks Claude for a draft"; }
    const rl = $("#txrlab"); if (rl) rl.textContent = renderReq ? `requested ${new Date(renderReq.at).toLocaleString().toLowerCase()} · Claude renders it on its next run` : "the video renders in this look, with these words";
  }

  // ---------- the loop while open
  let raf = 0;
  function tick() { raf = 0; if (!TX.open) return; nowMark(false); drawScrub(); picDraw(false); if (!au.paused) mmDraw(); raf = requestAnimationFrame(tick); }

  // ---------- keys
  document.addEventListener("keydown", (e) => {
    if (!TX.open || e.isComposing) return;
    const inField = /INPUT|TEXTAREA/.test(e.target.tagName), mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z" && !inField) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (inField) return;
    if (e.key === "Escape") { e.preventDefault(); if (!$("#txsel").hidden) closeSel(true); else if (!$("#txinsp").hidden) closeInsp(); else if (TX.q) { qi.value = ""; setQ("", true); } return; }
    if (e.key === "/") { e.preventDefault(); qi.focus(); return; }
    if (e.key === " ") { e.preventDefault(); au.paused ? au.play().catch(() => {}) : au.pause(); return; }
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
  if (typeof openWord === "function") openWord = function (i) { if (!TX.open || !exists(i)) return; closeSel(true); toView(i); requestAnimationFrame(() => openInsp(i)); };
  /* a message the studio would have shown on its old page (no recording, sign-in needed, not processed yet) */
  if (typeof block === "function") { const block0 = block; block = function (html) { block0(html); blocked(html); }; }
  function blocked(html) { tx.classList.add("xon"); $("#txc").innerHTML = `<p class="empty">${html}</p>`; }
  function setView(v) {
    if (!["transcript", "video", "thumbnail"].includes(v)) v = "transcript";
    TX.view = v; prefs.view = v; savePrefs(); tx.dataset.view = v;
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
    requestAnimationFrame(() => { try { resize(); } catch (e) {} dirty = true; mmDraw(); drawScrub(); selDraw(); stripDraw(); });
  }
  $$("#txviews button").forEach((b) => (b.onclick = () => setView(b.dataset.v)));
  narrowQ.addEventListener("change", () => { if (TX.open) layout(); });
  // thumbnail actions, next to the thumbnail (the studio's own buttons sat in its retired footer)
  (() => { const box = $("#txtinfo"), mk = (id, label, acc) => { const b = h("button", { class: "xbtn sm" + (acc ? " acc" : ""), type: "button" }, label); b.onclick = () => { const x = document.getElementById(id); if (x) x.click(); }; return b; };
    box.append(h("div", { class: "xrow", style: "justify-content:center;margin:8px 0 0" }, mk("thumbDrive", "save to Drive"), mk("thumbSave", "save image", true))); })();

  // ---------- slides: a timeline under the video, one block per slide; a tap opens the slide's sheet
  function stripDraw() {
    const el = $("#txstrip"); if (!el || TX.view !== "video" || !data) return;
    const S = window.__stage, d = S ? S.deckNow() : [], dur = data.duration || 1, own = Array.isArray(P.deck), draft = (data.deck || []).length;
    const on = +P.stage === 1, LN = (k) => ((window.VVTokens && VVTokens.layouts[k]) || {}).name || k;
    el.innerHTML = `<div class="sthd"><span class="lab">slides</span><span class="xhint" style="margin:0">${on ? (d.length ? `${plural(d.length, "slide")}${own ? "" : " · Claude's draft"}` : "none yet") : "slides show with the stage on (left panel · stage)"}</span>
      <span class="sacts"><button class="ghost" type="button" data-a="add">+ slide here</button><button class="ghost" type="button" data-a="ask">ask Claude for a draft</button>${own && draft ? `<button class="ghost" type="button" data-a="draft">back to the draft</button>` : ""}</span></div>
      <div class="strk">${d.map((s, i) => `<button type="button" class="sblk${on ? "" : " dim"}" data-i="${i}" style="left:${(100 * s.startMs) / 1000 / dur}%;width:${Math.max(0.6, (100 * ((s.endMs || 0) - s.startMs)) / 1000 / dur)}%" title="${esc(fmt(s.startMs / 1000))} · ${esc(LN(s.layout))}${s.title ? " · " + esc(s.title) : ""}"><b>${esc(LN(s.layout))}</b><span>${esc(s.title || s.kicker || (s.media && s.media.name) || "")}</span></button>`).join("")}<i class="sph"></i></div>`;
    $$(".sblk", el).forEach((b) => (b.onclick = () => S && S.openSlide(+b.dataset.i)));
    $$("[data-a]", el).forEach((b) => (b.onclick = () => { if (!S) return; const a = b.dataset.a; if (a === "add") S.addSlide(); else if (a === "ask") S.askDraft(); else S.useDraft(); setTimeout(stripDraw, 300); }));
    stripHead();
  }
  function stripHead() { const ph = $("#txstrip .sph"); if (ph && data) ph.style.left = (100 * (au.currentTime || 0)) / (data.duration || 1) + "%"; }
  { let last = ""; setInterval(() => { if (!TX.open || TX.view !== "video") return; const k = JSON.stringify([P.deck, P.stage, data && (data.deck || []).length]); if (k !== last) { last = k; stripDraw(); } stripHead(); }, 300); }

  // ---------- the studio opens here: at once, with a loading line until the recording arrives
  tx.classList.add("xon"); document.body.classList.add("tx-on"); makeAssets(); panels();
  $("#txc").innerHTML = `<p class="empty">loading the recording…</p>`;
  { const t0 = Date.now(), wait = () => {
      const bl = document.getElementById("blocker"); if (bl && bl.style.display === "block" && bl.innerHTML) { blocked(bl.innerHTML); return; }
      if (typeof data !== "undefined" && data && base && ready) open(); else if (Date.now() - t0 < 60000) setTimeout(wait, 200); else blocked("the recording did not load. go back to the library and open it again.");
    }; wait(); }
  window.__tx = { open, setView, get state() { return TX; }, get prefs() { return prefs; }, openSel, openInsp, setQ, undo, redo, info, blocks: () => BLK };
})();
