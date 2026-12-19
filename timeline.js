/* The video view's timeline. It zooms from the whole recording down to single words (pinch, ⌘ or ctrl with the wheel, + and −),
   and shows, on one time line: the voice (its loudness, or its waveform once decoded), the words when zoomed in, the cuts, the
   looks (stretches, with their transitions in and out), and the slides. Edges of looks, slides and cuts drag; a drag across the
   sound marks a stretch to cut. "pauses" finds every pause longer than a length and cuts it down in one step.
   Uses the studio's internals (window.__txi, transcript.js) and the slide card (deck.js). Each change is one undo step. */
"use strict";
(() => {
  const X = window.__txi; if (!X) return;
  const { h, esc, tc, clamp, plural, $, TX, prefs, savePrefs } = X;
  const host = $("#txtl"), TOP = 80, MAXPPS = 600, WPPS = 40, WIN = 20;
  const TL = { line: "", live: null, pps: 0, fit: false, lastT: -1, sel: null, cutK: null, userAt: -1e9, drag: null, found: null, stop: 0, wi: -1, hov: -1 };
  host.innerHTML = `
    <div class="tlbar">
      <span class="grp" role="group" aria-label="Zoom"><button class="tile" type="button" data-z="out" aria-label="Zoom out" data-tip="zoom out\n\n− key · ⌘ or ctrl with the wheel · pinch">−</button><span class="zlab" id="tlz">all</span><button class="tile" type="button" data-z="in" aria-label="Zoom in" data-tip="zoom in\n\n+ key · ⌘ or ctrl with the wheel · pinch">+</button><button class="tile" type="button" data-z="fit" data-tip="whole\n\nThe whole recording fits the timeline again.">whole</button></span>
      <span class="read" id="tllen"></span>
      <span class="tlfloat" id="tlfloat" role="group" aria-label="The marked stretch" hidden></span>
      <span class="sp"></span>
      <button class="tile" type="button" id="tlsq" aria-pressed="false" data-tip="smooth pauses\n\nEvery pause over a second is shortened in proportion: 3 s plays as 1.1 s, 6 s as 1.2 s, 20 s as 1.7 s. A tap again plays them as recorded.">smooth</button><button class="tile" type="button" id="tlpf" aria-pressed="false" data-tip="pauses\n\nFinds the long pauses and cuts them down, in one step.">pauses</button>
      <span class="grp" id="tlsnb"></span>
      <span class="grp" id="tlevb" hidden></span>
      <span class="grp" id="tlsl"></span>
    </div>
    <div class="tlpf" id="tlpfrow" hidden></div>
    <div class="tlv" id="tlv"><div class="tlin" id="tlin">
      <canvas class="tlcv" id="tlcv"></canvas>
      <div class="tlhit" id="tlhit" aria-label="The sound: tap to play from there, drag across to mark a stretch"></div>
      <div class="tlwd" id="tlwd" hidden aria-label="The words: drag one to move it, its edges to stretch it"></div>
      <div id="tlcuts"></div>
      <div class="tlsel" id="tlsel" hidden></div>
      <div class="tlrow looks" id="tllk"></div>
      <div class="tlrow slides" id="tlsd"></div>
      <div class="tlrow snd" id="tlsn" hidden aria-label="The added sound: drag its bar to move it, its edges to trim it; tap its lane for a volume point"></div>
      <div class="tlrow evening" id="tlev" hidden></div>
      <i class="tlph" id="tlph"></i>
    </div></div>
    <p class="tlfirst" id="tlfirst">drag across the sound to cut a stretch · pinch or ⌘-wheel to zoom · zoomed in, drag a word to move it, its edges to stretch it · drag the edge of a look, a slide or a cut to move it</p>`;
  host.innerHTML = host.innerHTML.replace(/\\n\\n/g, "&#10;&#10;");
  const tlv = $("#tlv"), tlin = $("#tlin"), cv = $("#tlcv"), sel = $("#tlsel"), flt = $("#tlfloat"), ph = $("#tlph"), wdBox = $("#tlwd");
  { const fi = $("#tlfirst"); if (window.Arzaghi) Arzaghi.firstTime("timeline", fi, host); }

  const vw = () => tlv.clientWidth || 0;
  const tAt = (e) => clamp((e.clientX - tlin.getBoundingClientRect().left) / TL.pps, 0, X.DUR());
  const fmtS = (s) => (s < 60 ? `${s < 10 ? s.toFixed(1) : Math.round(s)} s` : `${Math.floor(s / 60)} min${s % 60 >= 1 ? " " + Math.round(s % 60) + " s" : ""}`);
  const css = (k) => getComputedStyle(X.tx).getPropertyValue(k).trim();

  // ---------- the voice: loudness from the captions (50 Hz), or the waveform decoded from the playing copy (500 Hz)
  let PK = null, PKbusy = false;
  async function decode() {
    const dur = X.DUR(); if (PKbusy || !dur || dur > 900 || !au.src) return; if (PK && PK.src === au.src) return;
    PKbusy = true;
    try {
      const buf = await (await fetch(au.src)).arrayBuffer(); if (buf.byteLength > 60e6) throw new Error("large");
      const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext, ac = new AC(1, 8000, 8000);
      const ab = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
      const hz = 500, per = ab.sampleRate / hz, n = Math.ceil(ab.duration * hz), v = new Uint8Array(n), chs = [];
      for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
      for (let k = 0; k < n; k++) { let m = 0; const a = Math.floor(k * per), b = Math.min(chs[0].length, Math.floor((k + 1) * per));
        for (const ch of chs) for (let q = a; q < b; q++) { const x = ch[q] < 0 ? -ch[q] : ch[q]; if (x > m) m = x; }
        v[k] = Math.min(255, Math.round(255 * Math.sqrt(m))); }
      PK = { hz, v, src: au.src }; paint(); if (X.timing) X.timing.paint();
    } catch (e) { PK = { hz: 0, v: null, src: au.src }; }
    PKbusy = false;
  }
  /* the voice from t0 to t1 in cols columns, each 0..1 */
  function wave(t0, t1, cols) {
    const out = new Float32Array(Math.max(0, cols)), L = X.loudness(), fine = PK && PK.v && PK.src === au.src && cols / Math.max(1e-6, t1 - t0) > L.hz * 0.8;
    const src = fine ? PK : L, hz = src.hz, v = src.v; if (!v || !v.length) return out;
    for (let c = 0; c < cols; c++) {
      const a = Math.floor((t0 + ((t1 - t0) * c) / cols) * hz), b = Math.max(a + 1, Math.floor((t0 + ((t1 - t0) * (c + 1)) / cols) * hz)); let m = 0;
      for (let q = Math.max(0, a); q < b && q < v.length; q++) if (v[q] > m) m = v[q];
      out[c] = m / 255;
    }
    return out;
  }

  // ---------- drawing
  function draw() {
    if (!TX.open || TX.view !== "video" || typeof data === "undefined" || !data) return;
    const dur = X.DUR(), w = vw(); if (!dur || !w) return;
    /* it opens on a 20 s window (the whole recording when that is shorter), around the playhead */
    const fitP = w / dur, first = !TL.pps; if (TL.fit) TL.pps = fitP; else if (first) TL.pps = w / WIN; TL.pps = clamp(TL.pps, fitP, MAXPPS); TL.fit = TL.pps <= fitP * 1.0005;
    const pps = TL.pps; tlin.style.width = Math.ceil(dur * pps) + "px";
    if (first && !TL.fit) tlv.scrollLeft = Math.max(0, (au.currentTime || 0) * pps - w * 0.3);
    $("#tlz").textContent = TL.fit ? "all" : fmtS(w / pps); host.querySelector('[data-z="fit"]').hidden = TL.fit; host.querySelector('[data-z="out"]').disabled = TL.fit;
    const AC = X.CUTS(), cl = VC.cutLength(AC), nOwn = (P.cuts || []).length, sq = +P.squeeze ? AC.length - nOwn : 0;
    $("#tllen").innerHTML = cl > 0.05 ? `recording <b>${fmt(dur)}</b> → video <b>${fmt(dur - cl)}</b> · ${[nOwn ? plural(nOwn, "cut") : "", sq > 0 ? plural(sq, "pause") + " smoothed" : ""].filter(Boolean).join(" · ")}` : `<b>${fmt(dur)}</b> · nothing cut`;
    $("#tlsq").setAttribute("aria-pressed", String(!!+P.squeeze));
    // slides' tiles
    const S = window.__stage, draft = (data.deck || []).length, own = Array.isArray(P.deck);
    const sl = $("#tlsl"); sl.replaceChildren();
    const t = (label, tip, fn) => { const b = h("button", { class: "tile", type: "button", "data-tip": tip }, label); b.onclick = fn; sl.append(b); };
    if (S) {
      t("+ slide", "+ slide\n\nA slide from the playhead; its card opens.", () => (X.deck ? X.deck.add() : S.addSlide()));
      t("ask Claude", "ask Claude\n\nClaude drafts slides from the transcript on its next run.", () => { S.askDraft(); X.toast("slide draft asked for · Claude drafts it on its next run"); });
      if (own && draft) t("Claude's draft", "Claude's draft\n\nPuts back the slides Claude drafted; undo brings yours back.", () => X.look({ deck: null }, "slides · Claude's draft"));
    }
    // looks: the default look's name, and each stretch with its way in and way out
    const sps = X.SPANS(), lk = $("#tllk");
    lk.replaceChildren(h("span", { class: "tlname" }, `looks · ${(P.sunArrangement?.active && +P.sun === 3 ? P.sunArrangement.name : P.preset || "").toLowerCase()}`), ...sps.map((sp, k) => {
      const { pal, font } = X.lookPal(sp.look), a = X.WT(sp.a)[0], b = X.WT(sp.b)[1], wd = Math.max(6, (b - a) * pps), rm = Math.min(wd / 2, ((sp.ms == null ? 700 : +sp.ms) / 1000) * pps);
      return h("button", { type: "button", class: "lkblk" + (wd < 44 ? " narrow" : ""), "data-s": k, style: `left:${a * pps}px;width:${wd}px;background:${pal.bg};color:${pal.ink};font-family:'${font}'`,
        "data-tip": `${sp.name}\n\n${tc(a)} → ${tc(b)} · ${(VC.TRANSITIONS[sp.tin] || "").toLowerCase()} in, ${(VC.TRANSITIONS[sp.tout] || "").toLowerCase()} out. Tap for its card; drag an edge to another word.` },
        h("span", { class: "ramp", style: `left:0;width:${rm}px` }), h("span", { class: "ramp out", style: `right:0;width:${rm}px` }), h("span", { class: "nm" }, sp.name),
        h("span", { class: "edge a" }), h("span", { class: "edge b" }));
    }));
    // slides
    const d = X.deck ? X.deck.list() : S ? S.deckNow() : [], on = +P.stage === 1, sd = $("#tlsd");
    sd.replaceChildren(h("span", { class: "tlname" }, on ? "slides" : "slides · stage off"), ...d.map((s, i) => {
      const e = s.endMs || (d[i + 1] ? d[i + 1].startMs : dur * 1000), ln = X.deck ? X.deck.layName(s.layout) : s.layout;
      const sw = Math.max(6, ((e - s.startMs) / 1000) * pps);
      return h("button", { type: "button", class: "sblk" + (on ? "" : " dim") + (TX.deckId && TX.deckId === s.id ? " on" : "") + (sw < 44 ? " narrow" : ""), "data-i": i, style: `left:${(s.startMs / 1000) * pps}px;width:${Math.max(6, ((e - s.startMs) / 1000) * pps)}px`,
        "data-tip": `${ln}\n\n${tc(s.startMs / 1000)} → ${tc(e / 1000)}${s.title ? " · " + s.title : ""}. Tap for its card; drag it, or its edges.` },
        h("b", {}, ln), h("span", {}, s.title || s.kicker || (s.media && s.media.name) || ""), h("span", { class: "edge a" }), h("span", { class: "edge b" }));
    }));
    evening(); if (X.track) { try { X.track.draw(); } catch (e) { console.error(e); } }   // a fault in the added sound's row never stops the timeline
    // cuts
    // smoothed pauses: drawn faint, under the cuts; they follow the words, so they have no edges to drag
    const mine = P.cuts || [], auto = +P.squeeze ? AC.filter((c) => !mine.some((o) => o[0] < c[1] && o[1] > c[0])) : [];
    $("#tlcuts").replaceChildren(...auto.map((c) => h("div", { class: "cutb auto", style: `left:${c[0] * pps}px;width:${Math.max(2, (c[1] - c[0]) * pps)}px`, "aria-hidden": "true" })),
      ...mine.map((c, k) => { const wd = Math.max(4, (c[1] - c[0]) * pps);
      return h("div", { class: "cutb" + (TL.cutK === k ? " on" : "") + (wd < 44 ? " narrow" : ""), "data-k": k, style: `left:${c[0] * pps}px;width:${wd}px`, "data-tip": `cut · ${(c[1] - c[0]).toFixed(1)} s\n\nLeft out of the video, sound and all. Tap it to keep it or hear the join; drag an edge to trim.` },
        wd > 46 ? h("span", { class: "ck" }, `${(c[1] - c[0]).toFixed(1)} s`) : null, h("span", { class: "edge a" }), h("span", { class: "edge b" })); }));
    drawSel(); paint(); words(true); tick(true);
    if (pps > 30) decode();
  }
  // ---------- the evening (on the Sunset ground): the hour across the recording as a band of its colours, the hours set by hand
  // (P.sunKeys) as markers to drag along it or tap for their phase, and the paragraphs as marks that wait for a tap when held
  // (P.sunHolds). "+ phase" sets the hour at the playhead; "hold all" makes every paragraph wait.
  const phases = () => +P.sun >= 2 ? SUN.desertPhases : SUN.PHASES;
  const phaseColors = () => +P.sun >= 2 ? ["#ffb386","#12669d","#c95233","#171936","#ffb386"] : PHC;
  const PHC = ["#f6a21c", "#e8743a", "#c45a8a", "#5a3cb8", "#1d2346"];
  const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  function hourCol(u) { const U = SUN.PH_U; let i = 0; while (i < U.length - 2 && u > U[i + 1]) i++; const f = clamp((u - U[i]) / (U[i + 1] - U[i]), 0, 1), a = hx(phaseColors()[i]), b = hx(phaseColors()[i + 1]);
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(",")})`; }
  const keysNow = () => (Array.isArray(P.sunKeys) ? P.sunKeys : []).map((k) => [+k[0], +k[1]]).filter((k) => isFinite(k[0]) && isFinite(k[1])).sort((x, y) => x[0] - y[0]);
  const setKeys = (K, label, key) => X.look({ sunKeys: K.map(([t, u]) => [Math.round(t * 100) / 100, Math.round(u * 1000) / 1000]) }, label, key);
  let evCard = null;
  function evening() {
    const ev = $("#tlev"), bar = $("#tlevb"), on = !!(window.SUN && +P.sun && typeof scene !== "undefined" && scene);
    ev.hidden = bar.hidden = !on; if (!on) { ev.replaceChildren(); return; }
    const dur = X.DUR(), pps = TL.pps, n = 40, st = [];
    for (let k = 0; k <= n; k++) { const t = (dur * k) / n; st.push(`${hourCol(SUN.pictureHour(scene, t))} ${((100 * k) / n).toFixed(1)}%`); }
    const band = h("i", { class: "evband", style: `width:${dur * pps}px;background:linear-gradient(90deg,${st.join(",")})`, "aria-hidden": "true" });
    const K = keysNow(), A = X.paraStarts(), held = new Set(X.holdsOn());
    const marks = K.map(([t, u], k) => { const pi = SUN.phaseIndex(u), b = h("button", { type: "button", class: "skey", "data-k": k, style: `left:${t * pps}px;--c:${phaseColors()[pi]}`,
      "data-tip": `${phases()[pi]} · ${X.tc(t)}\n\nThe hour is set here. Drag it along the evening; a tap chooses its phase or takes it away.` }, h("span", {}, phases()[pi])); keyDrag(b, k); return b; });
    const holds = A.map((t, k) => { if (k < 1) return null; const on2 = held.has(k), b = h("button", { type: "button", class: "shold" + (on2 ? " on" : ""), "aria-pressed": String(on2), style: `left:${t * pps}px`,
      "aria-label": `paragraph ${k + 1} ${on2 ? "waits" : "plays on"}`, "data-tip": `paragraph ${k + 1}\n\n${on2 ? "Playback waits here for a tap. A tap here lets it play on." : "Plays straight on. A tap here makes playback wait for a tap."}` });
      b.innerHTML = `<svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><rect x="1" y="1" width="3" height="10" rx=".6" fill="currentColor"/><rect x="6" y="1" width="3" height="10" rx=".6" fill="currentColor"/></svg>`;
      b.addEventListener("pointerdown", (e) => e.stopPropagation()); b.onclick = (e) => { e.stopPropagation(); toggleHold(k); }; return b; }).filter(Boolean);
    if (P.sunArrangement?.active && +P.sun === 3 && !TL.openedArrangement) {
      TL.openedArrangement = true;
      TL.line = "sunWaterReflect";
    }
    const LK = lineKey(), lined = !!LK;
    ev.classList.toggle("lined", lined);
    const lcv = lined ? [h("canvas", { class: "evcv", id: "tlevcv" })] : [], lane = lined ? [h("div", { class: "evlane", style: `width:${dur * pps}px`, "data-tip": `${LK[1]}\n\nA tap adds a point to the line. Drag a point; a tap on a point takes it away.` }),
      ...linePts(LK).map(([t, v], k) => h("button", { type: "button", class: "evp", "data-k": k, style: `left:${t * pps}px;top:${lineY(LK, v)}px`, "aria-label": `${LK[1]} ${lineFmt(LK, v)} at ${X.tc(t)}`,
        "data-tip": `${LK[1]} ${lineFmt(LK, v)} · ${X.tc(t)}\n\nDrag to set ${LK[1]} here; a tap takes the point away.` }))] : [];
    ev.replaceChildren(...lcv, h("span", { class: "tlname" }, +P.sun >= 2 ? (lined ? `day · ${LK[1]}` : "day") : "evening"), band, ...holds, ...marks, ...lane);
    if (!bar.firstChild) {
      const add = h("button", { class: "tile", type: "button", id: "tlevadd", "data-tip": "+ phase\n\nSets the hour at the playhead to the nearest phase; tap the marker to choose another." }, "+ phase");
      add.onclick = () => { const t = au.currentTime || 0, u = SUN.PH_U[SUN.phaseIndex(SUN.pictureHour(scene, t))], K2 = keysNow().filter((k) => Math.abs(k[0] - t) > 0.3); K2.push([t, u]);
        setKeys(K2, `evening · ${phases()[SUN.phaseIndex(u)]} at ${X.tc(t)}`); requestAnimationFrame(() => { const i = keysNow().findIndex((k) => Math.abs(k[0] - t) < 0.02); const el = $(`#tlev .skey[data-k="${i}"]`); if (el) openKey(i, el); }); };
      const all = h("button", { class: "tile", type: "button", id: "tlevall", "aria-pressed": "false", "data-tip": "hold all\n\nEvery paragraph waits for a tap before it plays. A tap again lets them all play on." }, "hold all");
      all.onclick = () => X.look({ sunHolds: P.sunHolds === "all" ? [] : "all" }, P.sunHolds === "all" ? "paragraphs · play on" : "paragraphs · each waits");
      const ln = h("button", { class: "tile", type: "button", id: "tlevline", "aria-pressed": "false", "data-tip": "line\n\nA landscape dial as a line along the video: points set its value, and it glides between them." }, "line");
      ln.onclick = (e) => { e.stopPropagation(); if (evCard && evCard.classList.contains("lines")) closeKey(); else openLines(); };
      bar.append(add, all, ln);
    }
    const lnb = $("#tlevline"); lnb.hidden = +P.sun < 2; lnb.textContent = lined ? `line · ${LK[1]}` : "line"; lnb.setAttribute("aria-pressed", String(lined));
    linePaint();
    $("#tlevall").setAttribute("aria-pressed", String(P.sunHolds === "all"));
  }
  // ---------- a dial's line in the day row (P.sunAuto, the Infinite Desert; sunset.js draws by it). One dial shows at a time
  // (TL.line, chosen from "line" in the bar): its value across the video as a line under the day's band, points to drag, a tap
  // on the lane for a new point, a tap on a point to take it away, as on the added sound's volume line.
  const EVT = 38, EVH = 46;   // the lane: its top inside the row, its height
  const lineKey = () => (+P.sun >= 2 && TL.line && window.SUN && SUN.LINE_KEYS ? SUN.linesFor(P.sun).find((d) => d[0] === TL.line) : null) || null;
  const autoNow = () => (P.sunAuto && typeof P.sunAuto === "object" ? P.sunAuto : {});
  const linePts = (LK) => (TL.live && TL.live.key === LK[0] ? TL.live.pts : (Array.isArray(autoNow()[LK[0]]) ? autoNow()[LK[0]] : []).map((p) => [+p[0], +p[1]]).filter((p) => isFinite(p[0]) && isFinite(p[1])).sort((x, y) => x[0] - y[0]));
  const linePos = (LK, v) => (LK[4] ? Math.log(v / LK[2]) / Math.log(LK[3] / LK[2]) : (v - LK[2]) / (LK[3] - LK[2]));
  const lineVal = (LK, a) => { a = clamp(a, 0, 1); const v = LK[4] ? LK[2] * Math.pow(LK[3] / LK[2], a) : LK[2] + a * (LK[3] - LK[2]); return LK[4] ? +v.toPrecision(2) : Math.round(v * 100) / 100; };
  const lineY = (LK, v) => EVT + 5 + (1 - clamp(linePos(LK, v), 0, 1)) * (EVH - 10);
  const lineFmt = (LK, v) => (LK[4] ? `${+(+v).toPrecision(2)}×` : (+v).toFixed(2));
  /* the dial's value at recording time t, as sunset.js reads it: straight lines in the video's time, held at both ends */
  function lineAt(LK, pts, t) {
    if (!pts.length) return P[LK[0]] == null ? VC.DEFAULTS[LK[0]] : +P[LK[0]];
    const C = X.CUTS(), O = (q) => VC.outTime(q, C), tv = O(t); if (tv <= O(pts[0][0])) return pts[0][1];
    for (let i = 1; i < pts.length; i++) { const t1 = O(pts[i][0]); if (tv <= t1) { const t0 = O(pts[i - 1][0]); return t1 > t0 ? pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * ((tv - t0) / (t1 - t0)) : pts[i][1]; } }
    return pts[pts.length - 1][1];
  }
  function setLine(key, pts, label) { const A = Object.assign({}, autoNow()); if (pts.length) A[key] = pts.map(([t, v]) => [Math.round(t * 100) / 100, v]).sort((x, y) => x[0] - y[0]); else delete A[key]; X.look({ sunAuto: A }, label); }
  function linePaint() {
    const c = $("#tlevcv"), LK = lineKey(); if (!c || !LK) return;
    const w = vw(), pps = TL.pps, sl = tlv.scrollLeft, dpr = Math.min(2, devicePixelRatio || 1), hh = EVT + EVH; if (!w || !pps) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(hh * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr); c.style.width = w + "px"; c.style.height = hh + "px"; }
    const g = c.getContext("2d"), I = X.INK, pts = linePts(LK), x1 = Math.min(w, Math.ceil(X.DUR() * pps - sl));
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    g.strokeStyle = I.neutral; g.globalAlpha = 0.35; g.lineWidth = 1; g.beginPath(); g.moveTo(0, EVT + 0.5); g.lineTo(x1, EVT + 0.5); g.moveTo(0, hh - 0.5); g.lineTo(x1, hh - 0.5); g.stroke();
    g.globalAlpha = pts.length ? 1 : 0.55; g.strokeStyle = I.acc; g.lineWidth = 1.5; g.setLineDash(pts.length ? [] : [4, 4]); g.beginPath();
    for (let x = 0; x <= x1; x += 2) { const y = lineY(LK, lineAt(LK, pts, (x + sl) / pps)); if (!x) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  }
  function lineGesture(e) {
    const LK = lineKey(); if (!LK || e.button > 0) return; const pt = e.target.closest(".evp"), lane = e.target.closest(".evlane"); if (!pt && !lane) return;
    e.stopPropagation(); e.preventDefault(); closeKey();
    const R = $("#tlev"), top = R.getBoundingClientRect().top, tOf = (ev) => clamp((ev.clientX - tlin.getBoundingClientRect().left) / TL.pps, 0, X.DUR()), vOf = (ev) => lineVal(LK, 1 - (ev.clientY - top - EVT - 5) / (EVH - 10));
    const base = linePts(LK), G = { moved: false, k: pt ? +pt.dataset.k : -1, x: e.clientX, y: e.clientY, t0: tOf(e), v0: vOf(e) };
    try { R.setPointerCapture(e.pointerId); } catch (er) {}
    const move = (ev) => {
      if (ev.pointerType !== "touch" && !(ev.buttons & 1)) return up();
      if (!G.moved && Math.abs(ev.clientX - G.x) < 3 && Math.abs(ev.clientY - G.y) < 3) return;
      if (G.k < 0) return;   // a press on the lane that moves places nothing
      G.moved = true; const K = base.map((q) => q.slice()); K[G.k] = [tOf(ev), vOf(ev)]; TL.live = { key: LK[0], pts: K };
      const el = R.querySelector(`.evp[data-k="${G.k}"]`); if (el) { el.style.left = K[G.k][0] * TL.pps + "px"; el.style.top = lineY(LK, K[G.k][1]) + "px"; }
      linePaint();
    };
    const up = () => {
      R.removeEventListener("pointermove", move); R.removeEventListener("pointerup", up); R.removeEventListener("pointercancel", up); R.removeEventListener("lostpointercapture", up);
      const live = TL.live; TL.live = null;
      if (G.moved && live) setLine(LK[0], live.pts, `day · ${LK[1]} ${lineFmt(LK, live.pts[G.k][1])} at ${X.tc(live.pts[G.k][0])}`);
      else if (G.k >= 0) { const K = base.slice(); K.splice(G.k, 1); setLine(LK[0], K, `day · ${LK[1]} point removed`); }
      else if (!G.moved) setLine(LK[0], base.concat([[G.t0, G.v0]]), `day · ${LK[1]} ${lineFmt(LK, G.v0)} at ${X.tc(G.t0)}`);
      else evening();
    };
    R.addEventListener("pointermove", move); R.addEventListener("pointerup", up); R.addEventListener("pointercancel", up); R.addEventListener("lostpointercapture", up);
  }
  $("#tlev").addEventListener("pointerdown", lineGesture);
  /* the chooser: every dial that can have a line (a dot on those that have one), none, and clearing the line in sight */
  function openLines() {
    closeKey(); const A = autoNow(), cur = lineKey(), card = h("div", { class: "skcard lines", role: "group", "aria-label": "The dial whose line shows" });
    const item = (label, on, dot, fn, cls) => { const c = h("button", { type: "button", "aria-pressed": String(on), class: cls || "" }, dot ? h("i", {}) : null, label);
      c.addEventListener("pointerdown", (e) => e.stopPropagation()); c.onclick = (e) => { e.stopPropagation(); closeKey(); fn(); }; card.append(c); };
    item("none", !cur, false, () => { TL.line = ""; evening(); });
    const available = SUN.linesFor(P.sun);
    const marked = d => !!A[d[0]]?.length;
    for (const d of [...available.filter(marked), ...available.filter(d=>!marked(d))]) item(d[1], !!cur && cur[0] === d[0], Array.isArray(A[d[0]]) && A[d[0]].length > 0, () => { TL.line = d[0]; evening(); });
    if (cur && linePts(cur).length) item("clear this line", false, false, () => setLine(cur[0], [], `day · ${cur[1]} line cleared`), "rm");
    // Keep all surface and fig lines reachable on shorter screens.
    if (+P.sun === 3) {
      const room = $("#tlev").getBoundingClientRect().bottom - (cur ? 84 : 34) - 16;
      Object.assign(card.style, { maxHeight: Math.max(64, Math.min(room, 300)) + "px", overflowY: "auto", overscrollBehavior: "contain" });
    }
    card.style.left = tlv.scrollLeft + Math.max(4, vw() - 340) + "px"; $("#tlev").append(card); evCard = card;
    setTimeout(() => document.addEventListener("pointerdown", outKey, true), 0);
  }
  function toggleHold(k) {
    const W = X.paraFirst(), i = W[k]; if (i == null) return; let L;
    if (P.sunHolds === "all") L = W.filter((_, j) => j > 0 && j !== k);
    else { const S = new Set(Array.isArray(P.sunHolds) ? P.sunHolds : []); if (S.has(i)) S.delete(i); else S.add(i); L = [...S].sort((a, b) => a - b); }
    X.look({ sunHolds: L }, `paragraph ${k + 1} · ${L.includes(i) ? "waits" : "plays on"}`);
  }
  function keyDrag(b, k) {
    let D = null;
    b.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.stopPropagation(); e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (er) { return; } D = { x: e.clientX, moved: false, t0: keysNow()[k][0] }; });
    b.addEventListener("pointermove", (e) => { if (!D) return; if (!(e.buttons & 1) && e.pointerType !== "touch") { end(e); return; } const dx = e.clientX - D.x; if (Math.abs(dx) > 4) D.moved = true;
      if (D.moved) { D.t = clamp(D.t0 + dx / TL.pps, 0, X.DUR()); b.style.left = D.t * TL.pps + "px"; } });
    const end = (e) => { if (!D) return; const d = D; D = null;
      if (d.moved && d.t != null) { const K = keysNow(); K[k] = [d.t, K[k][1]]; setKeys(K, `evening · ${phases()[SUN.phaseIndex(K[k][1])]} to ${X.tc(d.t)}`); }
      else openKey(k, b); };
    b.addEventListener("pointerup", end); b.addEventListener("pointercancel", () => { D = null; draw(); }); b.addEventListener("lostpointercapture", (e) => { if (D) end(e); });
  }
  function openKey(k, el) {
    closeKey(); const K = keysNow(); if (!K[k]) return; const pi = SUN.phaseIndex(K[k][1]);
    const card = h("div", { class: "skcard", role: "group", "aria-label": "The hour here" });
    phases().forEach((nm, i) => { const c = h("button", { type: "button", "aria-pressed": String(i === pi), style: `--c:${phaseColors()[i]}` }, h("i", {}), nm);
      c.addEventListener("pointerdown", (e) => e.stopPropagation()); c.onclick = (e) => { e.stopPropagation(); const K2 = keysNow(); K2[k] = [K2[k][0], SUN.PH_U[i]]; setKeys(K2, `evening · ${nm} at ${X.tc(K2[k][0])}`); closeKey(); }; card.append(c); });
    const rm = h("button", { type: "button", class: "rm" }, "remove"); rm.addEventListener("pointerdown", (e) => e.stopPropagation());
    rm.onclick = (e) => { e.stopPropagation(); const K2 = keysNow(); K2.splice(k, 1); setKeys(K2, "evening · hour removed"); closeKey(); }; card.append(rm);
    card.style.left = Math.max(4, Math.min(parseFloat(el.style.left) - 20, tlin.clientWidth - 330)) + "px"; $("#tlev").append(card); evCard = card;
    setTimeout(() => document.addEventListener("pointerdown", outKey, true), 0);
  }
  function outKey(e) { if (evCard && !evCard.contains(e.target) && !(evCard.classList.contains("lines") && e.target.closest && e.target.closest("#tlevline"))) closeKey(); }
  function closeKey() { if (evCard) { evCard.remove(); evCard = null; } document.removeEventListener("pointerdown", outKey, true); }
  function paint() {
    const w = vw(); if (!w || !TL.pps || TX.view !== "video") return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(TOP * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(TOP * dpr); cv.style.width = w + "px"; cv.style.height = TOP + "px"; }
    if (X.track) { try { X.track.paint(); } catch (e) { console.error(e); } }
    linePaint();
    const g = cv.getContext("2d"), I = X.INK, pps = TL.pps, sl = tlv.scrollLeft, t0 = sl / pps, t1 = (sl + w) / pps, x = (t) => t * pps - sl;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, TOP);
    const lab = css("--font-label-role") || "sans-serif", body = css("--font-body-role") || "serif";
    // ruler: a tick step that leaves room for its label
    const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800], st = steps.find((s) => s * pps >= 64) || 3600, mi = st / (st >= 60 ? 6 : 5);
    g.fillStyle = I.neutral; g.globalAlpha = 0.9;
    for (let t = Math.floor(t0 / mi) * mi; t <= t1; t += mi) g.fillRect(Math.round(x(t)), 0, 1, Math.abs(t / st - Math.round(t / st)) < 1e-6 ? 8 : 4);
    g.globalAlpha = 1; g.fillStyle = I.ink2; g.font = `500 10px ${lab}`; g.textBaseline = "top";
    for (let t = Math.floor(t0 / st) * st; t <= t1; t += st) { const s = st < 1 ? tc(t).replace(/0$/, "") : fmt(t); g.fillText(s, Math.round(x(t)) + 3, 1); }
    // the voice
    const cols = Math.floor(w / 3), vals = wave(t0, t1, cols), cy = 36, amp = 19, now = au.currentTime || 0, AC = X.CUTS();
    for (let c = 0; c < cols; c++) {
      const tm = t0 + ((t1 - t0) * (c + 0.5)) / cols, hh = Math.max(1, vals[c] * amp * 2), cut = AC.length && VC.cutAt(AC, tm);
      g.fillStyle = cut ? I.neutral : tm <= now ? I.ink : I.ink2; g.globalAlpha = cut ? 0.35 : tm <= now ? 0.85 : 0.55;
      g.fillRect(c * 3, Math.round(cy - hh / 2), 2, Math.round(hh));
    }
    g.globalAlpha = 1;
    // pauses the finder would cut
    if (TL.found) { g.fillStyle = I.acc; TL.found.forEach(([a, b]) => { if (b < t0 || a > t1) return; g.globalAlpha = 0.16; g.fillRect(x(a), 14, (b - a) * pps, 48); g.globalAlpha = 0.9; g.fillRect(x(a), 14, Math.max(1, (b - a) * pps), 2); }); g.globalAlpha = 1; }
    // the word under the pointer elsewhere (transcript, picture), when the words are too small to be blocks
    if (TL.hov >= 0 && pps < WPPS && X.exists(TL.hov)) { const [s, e] = X.WT(TL.hov); g.fillStyle = I.acc; g.globalAlpha = 0.18; g.fillRect(x(s), 14, Math.max(3, (e - s) * pps), 64); g.globalAlpha = 0.9; g.fillRect(x(s), 76, Math.max(3, (e - s) * pps), 2); g.globalAlpha = 1; }
    // words: lines when zoomed out; blocks that drag (#tlwd) once there is room for them
    if (pps >= 14 && pps < WPPS) {
      const k0 = Math.max(0, X.nowIndex(t0) - 1), N = X.N(); g.font = `${pps >= 60 ? 11 : 10}px ${body}`; g.textBaseline = "alphabetic";
      for (let i = k0; i < N; i++) {
        if (!X.exists(i)) continue; const [s, e] = X.WT(i); if (s > t1) break; if (e < t0) continue;
        const I2 = X.info(i), xa = x(s), wd = Math.max(1, (e - s) * pps);
        g.fillStyle = I2.moved ? I.acc : I.neutral; g.globalAlpha = I2.cut ? 0.35 : 0.9; g.fillRect(xa, 66, Math.max(1, wd - 1), I2.moved ? 2 : 1);
      }
      g.globalAlpha = 1;
    }
  }
  // ---------- the words as blocks (zoomed in): drag one to move it, its edges to stretch it; the words beside it give way.
  // A tap lights a word: the picture goes to it, and snap arrows show above it. On a phone, a lit word drags; others scroll.
  const WD = { a: 0, b: -1, pps: 0, el: new Map() };
  function words(force) {
    if (TL.pps < WPPS || TX.view !== "video") { if (WD.el.size) { wdBox.replaceChildren(); WD.el.clear(); } wdBox.hidden = true; WD.b = -1; return; }
    wdBox.hidden = false; const w = vw(), sl = tlv.scrollLeft, v0 = sl / TL.pps, v1 = (sl + w) / TL.pps;
    if (!force && WD.pps === TL.pps && v0 >= WD.a && v1 <= WD.b) return;
    const span = w / TL.pps; WD.a = Math.max(0, v0 - span); WD.b = v1 + span; WD.pps = TL.pps;
    const seen = new Set(), k0 = Math.max(0, X.nowIndex(WD.a) - 1);
    for (let i = k0; i < X.N(); i++) {
      if (!X.exists(i)) continue; const [s, e] = X.WT(i); if (s > WD.b) break; if (e < WD.a) continue; seen.add(i);
      let el = WD.el.get(i); if (!el) { el = h("div", { class: "tw", "data-i": i }, h("span", { class: "tx" }), h("i", { class: "h a", "aria-hidden": "true" }), h("i", { class: "h b", "aria-hidden": "true" })); WD.el.set(i, el); wdBox.append(el); }
      const I = X.info(i); el.firstChild.textContent = I.text || I.orig; put(el, s, e);
      el.classList.toggle("moved", I.moved); el.classList.toggle("cut", I.cut); el.classList.toggle("st", I.rm); el.classList.toggle("hov", i === TL.hov); el.classList.toggle("ad", !!I.b.added);
      lit(el, i === TL.wi);
    }
    for (const [i, el] of WD.el) if (!seen.has(i)) { el.remove(); WD.el.delete(i); }
  }
  const put = (el, s, e) => { el.style.left = s * TL.pps + "px"; el.style.width = Math.max(3, (e - s) * TL.pps) + "px"; };
  function lit(el, on) {
    el.classList.toggle("on", on); const r = el.querySelector(".xsnap");
    if (on && !r) el.append(X.snapRow(() => TL.wi)); else if (!on && r) r.remove();
  }
  function pick(i) { TL.wi = i; TL.sel = null; TL.cutK = null; drawSel(); WD.el.forEach((el, k) => lit(el, k === i)); if (i >= 0 && X.jumpTo) X.jumpTo(i); }
  function hover(i) {
    const was = TL.hov; TL.hov = i; if (was === i) return;
    const a = WD.el.get(was), b = WD.el.get(i); if (a) a.classList.remove("hov"); if (b) b.classList.add("hov");
    if (TL.pps < WPPS) paint();
  }
  /* a word's drag shows as it goes: the word and the two beside it, a time tip on the word */
  function wdDraft(D, patch) {
    for (const [k, v] of Object.entries(patch)) { const el = WD.el.get(+k); if (el) put(el, v[0], v[1]); }
    const el = WD.el.get(D.i); if (el) { el.classList.add("drag"); tipAt(el, `${tc(patch[D.i][0])} → ${tc(patch[D.i][1])}`); }
  }
  wdBox.addEventListener("pointerover", (e) => { if (e.pointerType === "touch") return; const w = e.target.closest(".tw"); if (w && X.hover) X.hover(+w.dataset.i); });
  wdBox.addEventListener("pointerleave", () => { if (X.hover) X.hover(-1); });
  wdBox.addEventListener("dblclick", (e) => { const w = e.target.closest(".tw"); if (w && X.timing) { e.preventDefault(); X.timing.open(+w.dataset.i, true); } });

  function tick(force) {
    if (typeof data === "undefined" || !data || !TL.pps) return;
    const t = au.currentTime || 0, xx = t * TL.pps, now = performance.now(); ph.style.left = xx + "px";
    if (TL.stop && t >= TL.stop) { au.pause(); TL.stop = 0; }
    const moved = Math.abs(t - TL.lastT) > 1e-3; TL.lastT = t;
    if (!TL.fit && !TL.drag && (au.paused ? moved && now - TL.userAt > 300 : now - TL.userAt > 2500)) follow(xx);
    if (!au.paused && now - (TL.painted || 0) > (TL.fit ? 250 : 60)) { TL.painted = now; paint(); }
  }
  /* the window moves along with the playhead, holding it a third of the way in; not while something in it is dragged, nor
     for 2.5 s after a scroll, a zoom or a press in it. Paused, a jump elsewhere (a word picked in the transcript, the scrub)
     brings the playhead into sight */
  function follow(xx) {
    const w = vw(), sl = tlv.scrollLeft; if (!w) return;
    if (au.paused && xx >= sl + 8 && xx <= sl + w - 8) return;
    const to = clamp(xx - w * 0.3, 0, Math.max(0, tlin.offsetWidth - w)), d = to - sl; if (Math.abs(d) < 0.5) return;
    tlv.scrollLeft = au.paused || Math.abs(d) > w * 0.6 || Math.abs(d) < 2 ? to : sl + d * 0.2;
    paint(); words(false); TL.painted = performance.now();
  }

  // ---------- zoom: anchored where the pointer is, else at the playhead when it is in sight, else the middle
  function zoomTo(pps, cx) {
    const w = vw(), dur = X.DUR(); if (!w || !dur) return;
    const r = tlv.getBoundingClientRect(), phx = (au.currentTime || 0) * TL.pps - tlv.scrollLeft;
    const ax = cx != null ? cx - r.left : phx >= 0 && phx <= w ? phx : w / 2, tA = (tlv.scrollLeft + ax) / TL.pps;
    TL.pps = clamp(pps, w / dur, MAXPPS); TL.fit = TL.pps <= (w / dur) * 1.0005; TL.userAt = performance.now();
    draw(); tlv.scrollLeft = tA * TL.pps - ax; paint(); words(true);
  }
  const zoomBy = (k, cx) => zoomTo(TL.pps * k, cx);
  $$z("[data-z]").forEach((b) => (b.onclick = () => (b.dataset.z === "fit" ? (TL.fit = true, draw()) : zoomBy(b.dataset.z === "in" ? 1.8 : 1 / 1.8))));
  function $$z(s) { return [...host.querySelectorAll(s)]; }
  tlv.addEventListener("wheel", (e) => {
    TL.userAt = performance.now();
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.012), e.clientX); }
    else if (!TL.fit && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); tlv.scrollLeft += e.deltaY; }
  }, { passive: false });
  { let P2 = null; const dist = (a, b) => Math.max(1, Math.abs(a.clientX - b.clientX));
    tlv.addEventListener("touchstart", (e) => { TL.userAt = performance.now(); if (e.touches.length === 2) { P2 = { d: dist(e.touches[0], e.touches[1]), pps: TL.pps }; if (TL.drag) { clearTimeout(TL.drag.timer); TL.drag = null; } } }, { passive: true });
    tlv.addEventListener("touchmove", (e) => {
      if (P2 && e.touches.length === 2) { e.preventDefault(); const a = e.touches[0], b = e.touches[1]; zoomTo((P2.pps * dist(a, b)) / P2.d, (a.clientX + b.clientX) / 2); }
      else if (TL.drag && (TL.drag.armed || TL.drag.kind === "edge")) e.preventDefault();
    }, { passive: false });
    tlv.addEventListener("touchend", (e) => { if (e.touches.length < 2) P2 = null; }, { passive: true }); }
  tlv.addEventListener("pointerdown", () => (TL.userAt = performance.now()), { passive: true });  // its scrollbar too
  tlv.addEventListener("scroll", () => { requestAnimationFrame(() => { paint(); words(false); }); }, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(() => { if (TX.view === "video") draw(); }).observe(tlv);

  // ---------- a marked stretch: cut it, hear it, or (a cut) keep it
  function snapT(t) {  // to a word's edge when one is within 8 px
    const k = X.nowIndex(t); let best = t, bd = 8 / TL.pps;
    for (let i = Math.max(0, k - 1); i <= k + 1 && i < X.N(); i++) { if (i < 0 || !X.exists(i)) continue; for (const b of X.WT(i)) if (Math.abs(b - t) < bd) { bd = Math.abs(b - t); best = b; } }
    return best;
  }
  function drawSel() {
    const S0 = TL.sel; if (!S0 || S0[1] - S0[0] < 0.02) { sel.hidden = true; flt.hidden = true; return; }
    sel.hidden = false; sel.style.left = S0[0] * TL.pps + "px"; sel.style.width = Math.max(2, (S0[1] - S0[0]) * TL.pps) + "px";
    if (TL.drag && TL.drag.kind === "sel") { flt.hidden = true; return; }
    if (TL.adding && flt.querySelector(".tladd")) { flt.hidden = false; return; }  // words being typed in: the field stays
    const L = (S0[1] - S0[0]).toFixed(1) + " s", b = (label, fn, acc, tip) => { const x = h("button", { class: "tile" + (acc ? " acc" : ""), type: "button", "data-tip": tip || null }, label); x.onclick = fn; return x; };
    if (TL.cutK != null) flt.replaceChildren(b(`keep · ${L}`, () => { const c = (P.cuts || [])[TL.cutK]; clear(); if (c) X.cutDrop(c[0], c[1], `kept · ${(c[1] - c[0]).toFixed(1)} s`); }, true, "keep\n\nPuts this stretch back in the video."),
      b("hear the join", () => { X.seek(Math.max(0, S0[0] - 2)); au.play().catch(() => {}); TL.stop = S0[1] + 2; }), b("×", clear));
    else flt.replaceChildren(b(`cut · ${L}`, () => { const [a, c] = S0; clear(); X.cutAdd(a, c, `cut · ${L}`); }, true, "cut\n\nLeaves this stretch out of the video, sound and all."),
      b("play", () => { X.seek(S0[0]); au.play().catch(() => {}); TL.stop = S0[1]; }),
      b("+ words", () => addField(S0), false, "add words\n\nWords said in this stretch that the transcript does not have: typed here, they go into the transcript in their place, sharing the stretch."), b("×", clear));
    flt.hidden = false; placeFloat();
  }
  /* words typed in for the marked stretch: enter adds them (X.addAt), escape goes back */
  function addField(S0) {
    const inp = h("input", { class: "tladd", type: "text", "aria-label": "Words said in this stretch", placeholder: "words said here", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "done" });
    const back = () => { TL.adding = false; drawSel(); };
    const go = () => {
      const v = inp.value.trim(); if (!v) { back(); return; } const [a, c] = S0; TL.adding = false; clear();
      const at = X.addAt(a, c, v); if (at && at.length && X.jumpTo) X.jumpTo(at[0]);
    };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); back(); } });
    const ok = h("button", { class: "tile acc", type: "button" }, "add"), no = h("button", { class: "tile", type: "button", "aria-label": "back" }, "×");
    ok.onclick = go; no.onclick = back; ok.addEventListener("pointerdown", (e) => e.preventDefault());
    TL.adding = true; flt.replaceChildren(inp, ok, no); flt.hidden = false; inp.focus({ preventScroll: true });
  }
  function placeFloat() {}  // the marked stretch's buttons sit in the timeline's bar, clear of the ruler
  function clear() { TL.sel = null; TL.cutK = null; TL.adding = false; drawSel(); $$z(".cutb.on").forEach((c) => c.classList.remove("on")); if (TL.wi >= 0) { TL.wi = -1; WD.el.forEach((el) => lit(el, false)); } }

  // ---------- pointers: one handler for the sound, the blocks and their edges
  tlin.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || e.target.closest(".tlfloat,.xsnap")) return;
    TL.userAt = performance.now();
    const tw = e.target.closest(".tw");
    if (tw) {
      const i = +tw.dataset.i, hd = e.target.closest(".h"), touch = e.pointerType === "touch";
      if (touch && TL.wi !== i) { TL.drag = { id: e.pointerId, x0: e.clientX, kind: "wtap", i, touch, moved: false }; return; }
      const k = hd ? (hd.classList.contains("a") ? "a" : "b") : "move";
      TL.drag = { id: e.pointerId, x0: e.clientX, t0: tAt(e), kind: "word", i, touch, moved: false, W: X.wdStart(i, k) };
      tlin.setPointerCapture(e.pointerId); e.preventDefault(); return;
    }
    const edge = e.target.closest(".edge"), blk = e.target.closest(".lkblk,.sblk,.cutb"), touch = e.pointerType === "touch";
    const D = TL.drag = { id: e.pointerId, x0: e.clientX, t0: tAt(e), moved: false, touch, blk, kind: "", side: edge ? (edge.classList.contains("a") ? "a" : "b") : "" };
    if (edge && blk) { D.kind = "edge"; edge.classList.add("live"); tlin.setPointerCapture(e.pointerId); e.preventDefault(); begin(D); }
    else if (blk && blk.classList.contains("sblk") && !touch) { D.kind = "body"; tlin.setPointerCapture(e.pointerId); begin(D); }
    else if (blk) D.kind = "tap";
    else if (!touch) { D.kind = "sel"; D.ts = snapT(D.t0); tlin.setPointerCapture(e.pointerId); }
    else { D.kind = "press"; D.timer = setTimeout(() => { if (TL.drag !== D || D.moved) return; D.kind = "sel"; D.armed = true; D.ts = snapT(D.t0); try { tlin.setPointerCapture(D.id); } catch (er) {} if (navigator.vibrate) navigator.vibrate(8); }, 380); }
  });
  tlin.addEventListener("pointermove", (e) => {
    const D = TL.drag; if (!D || e.pointerId !== D.id) return;
    // the button was let go where the timeline did not hear it: a drag ends as shown; a press that never moved does nothing
    if (e.pointerType !== "touch" && !(e.buttons & 1)) { up(D.moved ? e : { type: "pointercancel", pointerId: D.id }); return; }
    const dx = e.clientX - D.x0; if (Math.abs(dx) > (D.touch ? 8 : 3)) D.moved = true;
    if (D.kind === "press") { if (D.moved) { clearTimeout(D.timer); TL.drag = null; } return; }
    if (D.kind === "wtap") { if (D.moved) TL.drag = null; return; }
    if (D.kind === "word") { if (D.moved) { D.patch = X.wdApply(D.W, tAt(e) - D.t0); wdDraft(D, D.patch); edgePan(e); } return; }
    if (D.kind === "sel" && D.moved) { const t = snapT(tAt(e)); TL.sel = [Math.min(D.ts, t), Math.max(D.ts, t)]; TL.cutK = null; drawSel(); edgePan(e); }
    if ((D.kind === "edge" || D.kind === "body") && D.moved) { move(D, tAt(e)); edgePan(e); }
  });
  const up = (e) => {
    const D = TL.drag; if (!D || (e && e.pointerId !== D.id)) return; TL.drag = null; clearTimeout(D.timer); cancelAnimationFrame(PAN.raf); PAN.v = 0;
    $$z(".edge.live").forEach((x) => x.classList.remove("live"));
    if (e && e.type === "pointercancel") { if (D.kind === "edge" || D.kind === "body" || D.kind === "word") draw(); return; }
    if (D.kind === "wtap") { if (!D.moved) pick(D.i); return; }
    if (D.kind === "word") { const el = WD.el.get(D.i); if (el) { el.classList.remove("drag"); const t = el.querySelector(".dtip"); if (t) t.remove(); }
      if (D.moved && D.patch) { TL.wi = D.i; X.timeSet(D.patch, X.wdLabel(D.W, D.patch)); } else if (!D.moved) pick(D.i); return; }
    if (D.kind === "tap") { if (!D.moved) tapBlock(D.blk, e); return; }
    if (D.kind === "body" && !D.moved) { tapBlock(D.blk, e); return; }
    if (D.kind === "press" || (D.kind === "sel" && !D.moved)) { clear(); X.seek(D.t0); return; }
    if (D.kind === "sel") { drawSel(); return; }
    if (D.kind === "edge" || D.kind === "body") { if (D.moved) commit(D); else draw(); }
  };
  tlin.addEventListener("pointerup", up); tlin.addEventListener("pointercancel", up);
  // capture lost mid-drag (the page hid, the browser took the pointer): the drag ends where it was, nothing is applied
  tlin.addEventListener("lostpointercapture", (e) => { const D = TL.drag; if (D && e.pointerId === D.id && D.kind !== "press" && D.kind !== "tap" && D.kind !== "wtap") up({ type: "pointercancel", pointerId: D.id }); });
  // dragging near either end of the timeline carries it along
  const PAN = { v: 0, raf: 0, e: null };
  function edgePan(e) {
    const r = tlv.getBoundingClientRect(), z = 36; PAN.e = e;
    PAN.v = e.clientX < r.left + z ? -(r.left + z - e.clientX) / z : e.clientX > r.right - z ? (e.clientX - (r.right - z)) / z : 0;
    if (PAN.v && !PAN.raf) { const step = () => { PAN.raf = 0; if (!PAN.v || !TL.drag) return; tlv.scrollLeft += PAN.v * 14; const D = TL.drag, t = tAt(PAN.e);
      if (D.kind === "sel") { const s = snapT(t); TL.sel = [Math.min(D.ts, s), Math.max(D.ts, s)]; drawSel(); } else if (D.kind === "edge" || D.kind === "body") move(D, t);
      else if (D.kind === "word") { D.moved = true; D.patch = X.wdApply(D.W, t - D.t0); wdDraft(D, D.patch); }
      PAN.raf = requestAnimationFrame(step); }; PAN.raf = requestAnimationFrame(step); }
  }
  function tapBlock(blk, e) {
    if (blk.classList.contains("lkblk")) X.openSpan(+blk.dataset.s, blk.getBoundingClientRect());
    else if (blk.classList.contains("sblk")) { if (X.deck) X.deck.open(+blk.dataset.i, blk.getBoundingClientRect()); else if (window.__stage) __stage.openSlide(+blk.dataset.i); }
    else if (blk.classList.contains("cutb")) { const k = +blk.dataset.k, c = (P.cuts || [])[k]; if (!c) return; TL.sel = [c[0], c[1]]; TL.cutK = k; $$z(".cutb").forEach((x) => x.classList.toggle("on", x === blk)); drawSel(); }
  }
  // the value a drag would give, shown on the block as it moves, kept on release
  function begin(D) {
    const b = D.blk; D.left0 = parseFloat(b.style.left); D.w0 = parseFloat(b.style.width);
    if (b.classList.contains("lkblk")) { const sp = X.SPANS()[+b.dataset.s]; D.what = "look"; D.sp = sp; D.k = +b.dataset.s; }
    else if (b.classList.contains("sblk")) { const d = X.deck.list(), i = +b.dataset.i, s = d[i]; D.what = "slide"; D.s = s; D.i = i; D.e0 = s.endMs || (d[i + 1] ? d[i + 1].startMs : X.DUR() * 1000);
      D.lo = i > 0 ? d[i - 1].endMs || d[i].startMs : 0; D.hi = d[i + 1] ? d[i + 1].startMs : X.DUR() * 1000; }
    else { const k = +b.dataset.k, c = P.cuts[k]; D.what = "cut"; D.c = c.slice(); D.k = k; D.lo = k > 0 ? P.cuts[k - 1][1] : 0; D.hi = P.cuts[k + 1] ? P.cuts[k + 1][0] : X.DUR(); }
  }
  /* a look's edge lands on a word: the first word that starts after it (its start), or the last that ends before it (its end) */
  function wordAt(t, side, lo, hi) {
    let best = -1, bd = Infinity;
    for (let i = Math.max(lo, X.nowIndex(t) - 3); i <= Math.min(hi, X.nowIndex(t) + 3); i++) { if (!X.exists(i)) continue; const v = X.WT(i)[side === "a" ? 0 : 1], d = Math.abs(v - t); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  function move(D, t) {
    const b = D.blk, pps = TL.pps;
    if (D.what === "look") {
      const list = X.SPANS(), k = D.k, prev = list[k - 1], next = list[k + 1];
      if (D.side === "a") { const i = wordAt(t, "a", prev ? prev.b + 1 : 0, D.sp.b); if (i < 0) return; D.val = i; const a = X.WT(i)[0], e = X.WT(D.sp.b)[1]; b.style.left = a * pps + "px"; b.style.width = Math.max(6, (e - a) * pps) + "px"; tipAt(b, X.info(i).text); }
      else { const i = wordAt(t, "b", D.sp.a, next ? next.a - 1 : X.N() - 1); if (i < 0) return; D.val = i; const a = X.WT(D.sp.a)[0], e = X.WT(i)[1]; b.style.width = Math.max(6, (e - a) * pps) + "px"; tipAt(b, X.info(i).text); }
    } else if (D.what === "slide") {
      let s = D.s.startMs, e = D.e0; const ms = Math.round(snapT(t) * 1000), dt = Math.round((t - D.t0) * 1000);
      if (D.kind === "body") { const len = e - s; s = clamp(D.s.startMs + dt, D.lo, D.hi - len); e = s + len; }
      else if (D.side === "a") s = clamp(ms, D.lo, e - 500); else e = clamp(ms, s + 500, D.hi);
      D.val = [s, e]; b.style.left = (s / 1000) * pps + "px"; b.style.width = Math.max(6, ((e - s) / 1000) * pps) + "px"; tipAt(b, `${tc(s / 1000)} → ${tc(e / 1000)}`);
    } else {
      let [a, c] = D.c; const v = snapT(t);
      if (D.side === "a") a = clamp(v, D.lo, c - 0.05); else c = clamp(v, a + 0.05, D.hi);
      D.val = [a, c]; b.style.left = a * pps + "px"; b.style.width = Math.max(4, (c - a) * pps) + "px"; tipAt(b, `${(c - a).toFixed(2)} s`);
    }
  }
  function tipAt(b, text) { let t = b.querySelector(".dtip"); if (!t) { t = h("span", { class: "dtip" }); b.append(t); } t.textContent = text; }
  function commit(D) {
    if (D.val == null) { draw(); return; }
    if (D.what === "look") { const w = X.info(D.val).text; X.spanEdit(D.k, { [D.side]: D.val }, `${D.sp.name} · ${D.side === "a" ? "starts at" : "ends at"} “${w}”`); }
    else if (D.what === "slide") X.deck.patch(D.s.id, { startMs: D.val[0], endMs: D.val[1] }, `slide · ${tc(D.val[0] / 1000)} → ${tc(D.val[1] / 1000)}`);
    else { const list = (P.cuts || []).map((c) => c.slice()); list[D.k] = D.val; TL.cutK = null; TL.sel = null; X.cutsSet(list, `cut trimmed · ${(D.val[1] - D.val[0]).toFixed(1)} s`); }
    draw();
  }

  // ---------- the pause finder: every pause longer than a length, cut down to a little breath, in one undo step
  function found() {
    const min = prefs.pfMin || 1.2, keep = prefs.pfKeep || 0.4, dur = X.DUR(), out = []; let pe = null;
    const add = (a, b) => { if (b - a < 0.05) return; const have = (P.cuts || []).reduce((n, c) => n + Math.max(0, Math.min(b, c[1]) - Math.max(a, c[0])), 0); if (have < (b - a) * 0.9) out.push([a, b]); };
    for (let i = 0; i < X.N(); i++) {
      if (!X.exists(i)) continue; const [s, e] = X.WT(i);
      if (pe == null) { if (s >= min) add(0, Math.max(0, s - keep / 2)); }
      else if (s - pe >= min) add(pe + keep / 2, s - keep / 2);
      pe = Math.max(pe == null ? 0 : pe, e);
    }
    if (pe != null && dur - pe >= min) add(pe + keep / 2, dur);
    return out;
  }
  function pfRow() {
    const row = $("#tlpfrow"); if (!TL.found) { row.hidden = true; $("#tlpf").setAttribute("aria-pressed", "false"); return; }
    $("#tlpf").setAttribute("aria-pressed", "true"); TL.found = found();
    const n = TL.found.length, sec = TL.found.reduce((a, c) => a + c[1] - c[0], 0);
    const m1 = h("div"), m2 = h("div");
    X.meter(m1, { label: "longer than", min: 0.5, max: 4, step: 0.1, value: prefs.pfMin || 1.2, format: (v) => v.toFixed(1) + " s", tip: "Pauses at least this long are found.", onInput: (v) => { prefs.pfMin = v; savePrefs(); upd(); } });
    X.meter(m2, { label: "leave", min: 0.1, max: 1, step: 0.05, value: prefs.pfKeep || 0.4, format: (v) => v.toFixed(2) + " s", tip: "How much of each pause stays, as a breath.", onInput: (v) => { prefs.pfKeep = v; savePrefs(); upd(); } });
    const read = h("span", { class: "read" }), go = h("button", { class: "tile acc", type: "button" }), x = h("button", { class: "tile", type: "button" }, "close");
    const upd = () => { TL.found = found(); const n2 = TL.found.length, s2 = TL.found.reduce((a, c) => a + c[1] - c[0], 0);
      read.textContent = n2 ? `${plural(n2, "pause")} · ${fmtS(s2)} in all` : "no pause that long, outside the cuts"; go.textContent = n2 ? `cut ${fmtS(s2)}` : "cut"; go.disabled = !n2; paint(); };
    go.onclick = () => { const f = TL.found || []; if (!f.length) return; const s2 = f.reduce((a, c) => a + c[1] - c[0], 0); TL.found = null; pfRow(); X.cutsSet([...(P.cuts || []), ...f], `pauses cut · ${plural(f.length, "pause")} · ${fmtS(s2)}`); };
    x.onclick = () => { TL.found = null; pfRow(); paint(); };
    row.replaceChildren(m1, m2, read, go, x); row.hidden = false; upd(); if (window.UI && n >= 0) UI.arrive(row, "above");
  }
  $("#tlsq").onclick = () => X.squeezeSet(!+P.squeeze);
  $("#tlpf").onclick = () => { TL.found = TL.found ? null : []; pfRow(); paint(); };

  // ---------- kept in step with the studio
  X.hooks.push(() => { if (TX.view === "video") draw(); if (TL.found) { TL.found = found(); paint(); } });
  { let last = ""; setInterval(() => { if (!TX.open || TX.view !== "video") return; const d = X.deck ? X.deck.list() : [];
      const k = JSON.stringify([d.map((s) => [s.id, s.startMs, s.endMs, s.layout, s.title]), P.stage, P.preset, (data && data.duration) || 0]); if (k !== last) { last = k; draw(); } }, 700); }
  X.timeline = { draw, paint, tick: () => tick(false), zoomBy, zoomTo, clear, hover, pick, stopAt: (t) => (TL.stop = t), get pps() { return TL.pps; }, get lit() { return TL.wi; }, get state() { return TL; } };
  X.wave = wave; X.decode = decode;
})();
