/* track.js: the added sound (P.snd), one audio file under the voice: music, or a recording of a place.
   - It is a row of the video view's timeline, under the voice (window.__txi.track.draw / paint, called by timeline.js): the
     file's sound as a waveform, its bar to drag it along the recording, its two edges to trim it, and its volume line: a tap
     on the line's lane adds a point, a point drags, a tap on a point takes it away.
   - It plays with the voice from one <audio> element, placed and levelled by VC.sndAt at every moment; the render mixes it by
     the same rule (vc.py snd_track), so the video has it where and as loud as it plays here. It runs unbroken through the cuts.
   - The file is uploaded to Drive's Studio/media (over 9 MB also as byte parts, for Claude's download limit).
   Uses the studio's globals (P, au, data) and its internals (window.__txi). Every change is one step of the one undo history. */
"use strict";
(() => {
  const X = window.__txi; if (!X || typeof au === "undefined") return;
  const { h, tc, clamp, $ } = X, D = window.VCDrive;
  const el = new Audio(); el.preload = "auto";
  const T = { src: "", url: "", len: 0, pk: null, busy: false, failed: "", live: null, folder: null, adding: false };
  const ROW = 58, BAR = 14, PAD = 5;   // the row's height, its name bar, and the room above and below the line

  /* the sound as it is now: the saved one, with a drag's unfinished change over it, and the length the file really has */
  function now() {
    const raw = P.snd && typeof P.snd === "object" ? (T.live ? Object.assign({}, P.snd, T.live) : P.snd) : null, s = VC.sndNorm(raw);
    if (s && T.len && T.src === s.src) s.len = T.len;
    return s;
  }
  const set = (patch, label, key) => X.look({ snd: Object.assign({}, P.snd, patch) }, label, key);
  const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
  const redraw = () => { if (X.timeline) X.timeline.draw(); };

  // ---------- the file: from Drive (or straight from the device, just after it is chosen), and its loudness for the row
  async function peaks(blob) {
    try {
      const buf = await blob.arrayBuffer(), AC = window.OfflineAudioContext || window.webkitOfflineAudioContext, ac = new AC(1, 8000, 8000);
      const ab = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
      const hz = 100, per = ab.sampleRate / hz, n = Math.ceil(ab.duration * hz), v = new Uint8Array(n), chs = [];
      for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
      for (let k = 0; k < n; k++) { let m = 0; const a = Math.floor(k * per), b = Math.min(chs[0].length, Math.floor((k + 1) * per));
        for (const ch of chs) for (let q = a; q < b; q += 4) { const x = ch[q] < 0 ? -ch[q] : ch[q]; if (x > m) m = x; }
        v[k] = Math.min(255, Math.round(255 * Math.sqrt(m))); }
      return { hz, v, len: ab.duration };
    } catch (e) { return null; }
  }
  function take(src, blob, pk, len) {
    if (T.url) URL.revokeObjectURL(T.url);
    T.url = URL.createObjectURL(blob); el.src = T.url; T.src = src; T.pk = pk; T.len = pk ? pk.len : len || 0; T.failed = "";
  }
  /* how long a file is, from its own header: nothing is decoded, so three hours of sound cost no more than three minutes */
  function lengthOf(blob) {
    return new Promise((res) => {
      const a = new Audio(), url = URL.createObjectURL(blob); let done = false;
      const end = (v) => { if (done) return; done = true; clearTimeout(tm); a.removeAttribute("src"); try { a.load(); } catch (e) {} URL.revokeObjectURL(url); res(v > 0 && isFinite(v) ? v : 0); };
      const tm = setTimeout(() => end(0), 20000);
      a.preload = "metadata"; a.onloadedmetadata = () => end(a.duration); a.ondurationchange = () => { if (isFinite(a.duration) && a.duration > 0) end(a.duration); }; a.onerror = () => end(0); a.src = url;
    });
  }
  /* the waveform needs the whole file decoded in memory (about 4 MB a minute): past LONG it is left out, and the row draws a plain band */
  const LONG = (matchMedia("(hover:none)").matches ? 40 : 80) * 60, BIG = 160e6;
  const drawable = (blob, len) => blob.size <= BIG && !(len > LONG);
  async function load() {
    const s = VC.sndNorm(P.snd);
    if (!s) { if (T.src) { el.pause(); el.removeAttribute("src"); el.load(); T.src = ""; T.pk = null; T.len = 0; } return; }
    if (T.src === s.src || T.busy || T.failed === s.src) return;
    T.busy = true;
    try { const b = await D.getBlob(s.src.replace(/^drive:/, ""), "audio/mpeg"); if (!b.size) throw new Error("the file in Drive is empty; remove the sound and add it again");
      const len = s.len > 0 ? s.len : await lengthOf(b); take(s.src, b, drawable(b, len) ? await peaks(b) : null, len); }
    catch (e) { T.failed = s.src; X.toast("the added sound could not be read from Drive · " + e.message); }
    T.busy = false; redraw(); sync();
  }
  async function folder() {
    if (T.folder) return T.folder;
    const inbox = await D.inbox(), st = (typeof studioId !== "undefined" && studioId) || (await D.ensureSub(inbox, "Studio", ""));
    return (T.folder = await D.ensureSub(st, "media", "Images and clips placed on Via Voce slides from the studio."));
  }
  async function add(file) {
    if (!file || T.adding) return;
    if (!file.size) { X.toast("this file came through empty · choose it again"); return; }
    T.adding = true; draw(); X.toast("reading the sound…");
    let len = await lengthOf(file); const pk = drawable(file, len) ? await peaks(file) : null; if (pk && pk.len > 0) len = pk.len;
    if (!(len > 0.2)) { T.adding = false; draw(); X.toast("this file could not be read as sound"); return; }
    try {
      if (!file.size) throw new Error("the file is no longer on this device; choose it again");
      X.toast("saving the sound to Drive…");
      const f = await folder(), r = await D.uploadFile(f, file.name, file, "Sound added under the voice, from the studio."); let parts = 0;
      if (file.size > 9e6) {   // Claude's Drive connector downloads at most 10 MB per file: byte parts it joins back
        const n = Math.ceil(file.size / 8e6);
        for (let k = 0; k < n; k++) await D.uploadFile(f, `${file.name}.p${k + 1}of${n}`, file.slice(k * 8e6, (k + 1) * 8e6), `Part ${k + 1} of ${n} of “${file.name}” (Drive file ${r.id}).`, { partOf: r.id, part: String(k + 1), parts: String(n), bytes: "1" });
        parts = n;
      }
      const src = "drive:" + r.id, t = au.currentTime || 0; take(src, file, pk, len);
      X.look({ snd: { src, name: file.name, parts, len: r3(len), at: t > 1 ? r2(t) : 0, in: 0, end: null, loop: 0, vol: 0.5, pts: [] } }, "sound added · " + file.name);
      sync();
    } catch (e) { X.toast("could not save the sound · " + e.message); }
    T.adding = false; draw();
  }

  // ---------- playing: the element follows the voice, placed and levelled by the one rule the render uses
  function sync() {
    const s = now();
    if (!s || T.src !== s.src || !el.src || !(s.len > 0)) { if (!el.paused) el.pause(); return; }
    const st = VC.sndAt(s, au.currentTime || 0, X.CUTS());
    el.volume = clamp(st.gain, 0, 1);
    if (au.paused || au.ended || !st.on) { if (!el.paused) el.pause(); return; }
    if (el.playbackRate !== au.playbackRate) el.playbackRate = au.playbackRate;
    if (Math.abs(el.currentTime - st.pos) > 0.15) { try { el.currentTime = st.pos; } catch (e) {} }
    if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
  }
  for (const ev of ["play", "pause", "seeked", "ratechange", "ended"]) au.addEventListener(ev, sync);
  setInterval(() => { if (!au.paused && P.snd) sync(); }, 50);
  setInterval(load, 700);   // the edits arrive after this script: the file is fetched once they name one
  X.hooks.push(() => { load(); sync(); if ($("#txsnd") && !T.live) draw(); });

  // ---------- the row
  const lvY = (lv) => BAR + PAD + (1 - lv) * (ROW - BAR - 2 * PAD), yLv = (y) => clamp(1 - (y - BAR - PAD) / (ROW - BAR - 2 * PAD), 0, 1);
  const pct = (lv) => Math.round(lv * 100) + " %";
  function draw() {
    const row = $("#tlsn"), bar = $("#tlsnb");
    const s = now(), pps = X.timeline ? X.timeline.pps : 0, dur = X.DUR();
    const tile = (label, tip, fn, on) => { const b = h("button", { class: "tile", type: "button", "data-tip": tip, "aria-pressed": on == null ? null : String(!!on) }, label); b.onclick = fn; return b; };
    /* the same tiles in the timeline's bar and in the left panel's sound section (#txsnd). The chosen file is let go of only
       once it is saved: a phone hands over a copy that is gone as soon as the field is cleared */
    const tiles = (id) => {
      if (T.adding) return [h("span", { class: "sndw" }, "adding the sound…")];
      if (!s) { const file = h("input", { type: "file", accept: "audio/*,.mp3,.m4a,.wav,.ogg,.webm,.flac", hidden: "", id });
        file.onchange = () => { const f = file.files && file.files[0]; if (f) add(f).then(() => { file.value = ""; }); };
        return [tile("+ sound", "+ sound\n\nAn audio file under the voice: music, or the sound of a place. It starts at the playhead; past the end of the video it is left out.", () => file.click()), file]; }
      return [id === "txsndf" ? h("span", { class: "sndn", "data-tip": `${s.name || "sound"}\n\nFrom ${tc(s.at)}. The video view's timeline moves it, trims it and holds its volume line.` }, s.name || "sound") : null,
        tile("loop", "loop\n\nThe sound starts again when it ends, to its right edge or the end of the video.", () => set({ loop: s.loop ? 0 : 1 }, s.loop ? "sound · plays once" : "sound · loops"), s.loop),
        tile("remove sound", "remove sound\n\nTakes the added sound out of this recording; undo brings it back.", () => X.look({ snd: null }, "sound removed"))].filter(Boolean);
    };
    const side = $("#txsnd"); if (side) side.replaceChildren(...tiles("txsndf"));
    if (!row || !bar) return;
    bar.replaceChildren(...tiles("tlsnf"));
    if (!s) { row.hidden = true; row.replaceChildren(); return; }
    row.hidden = false;
    const a = s.at, b = Math.max(a + 0.05, VC.sndEnd(s, X.CUTS(), dur)), wd = Math.max(8, (b - a) * pps);
    const blk = h("div", { class: "sndb" + (wd < 44 ? " narrow" : ""), style: `left:${a * pps}px;width:${wd}px` },
      h("span", { class: "sndh", "data-tip": `${s.name || "sound"}\n\n${tc(a)} → ${tc(b)}${s.loop ? " · loops" : ""}. Drag this bar to move it; drag an edge to trim it.` }, s.name || "sound"),
      h("span", { class: "sndl", "data-tip": "volume\n\nA tap adds a point to the line. Drag a point; a tap on a point takes it away." }),
      h("span", { class: "edge a" }), h("span", { class: "edge b" }));
    const pts = s.pts.map(([t, lv], k) => h("button", { type: "button", class: "sndp", "data-k": k, style: `left:${t * pps}px;top:${lvY(lv)}px`, "aria-label": `Volume point, ${pct(lv)} at ${tc(t)}`,
      "data-tip": `${pct(lv)} · ${tc(t)}\n\nDrag to set the volume here; a tap takes the point away.` }));
    row.replaceChildren(h("canvas", { class: "sndcv", id: "tlsncv" }), blk, ...pts, h("span", { class: "tlname" }, T.busy ? "sound · loading" : T.failed === s.src ? "sound · not read" : "sound"));
    paint();
  }
  /* the waveform and the volume line, for the part of the row in sight */
  function paint() {
    const cv = $("#tlsncv"), tlv = $("#tlv"), s = now(); if (!cv || !tlv || !s || !X.timeline) return;
    const w = tlv.clientWidth, pps = X.timeline.pps, sl = tlv.scrollLeft, dpr = Math.min(2, devicePixelRatio || 1); if (!w || !pps) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(ROW * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(ROW * dpr); cv.style.width = w + "px"; cv.style.height = ROW + "px"; }
    const g = cv.getContext("2d"), I = X.INK, cuts = X.CUTS(), V = VC.sndVideo(s, cuts), dur = X.DUR(), end = VC.sndEnd(s, cuts, dur);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, ROW);
    const x0 = Math.max(0, Math.floor(s.at * pps - sl)), x1 = Math.min(w, Math.ceil(end * pps - sl)), cy = BAR + (ROW - BAR) / 2, amp = (ROW - BAR) / 2 - 3, pk = T.pk && T.src === s.src ? T.pk : null;
    const at = (x) => VC.sndAtVideo(s, V, VC.outTime((x + sl) / pps, cuts));
    g.fillStyle = I.ink2; g.globalAlpha = 0.55;
    if (pk) for (let x = x0; x < x1; x += 2) {
      if (VC.cutAt(cuts, (x + sl) / pps)) continue;   // nothing of the video is there
      const st = at(x); if (!st.on) continue;
      const q0 = Math.floor(st.pos * pk.hz), q1 = Math.max(q0 + 1, Math.floor((st.pos + 2 / pps) * pk.hz)); let m = 0;
      for (let q = q0; q < q1 && q < pk.v.length; q++) if (pk.v[q] > m) m = pk.v[q];
      const hh = Math.max(0.5, (m / 255) * amp * (0.25 + 0.75 * st.level)); g.fillRect(x, cy - hh, 1.2, hh * 2);
    }
    else if (x1 > x0) { g.globalAlpha = 0.16; g.fillRect(x0, cy - amp * 0.3, x1 - x0, amp * 0.6); }   // too long to draw: where it sounds
    g.globalAlpha = 1; g.strokeStyle = I.acc; g.lineWidth = 1.5; g.beginPath();
    for (let x = x0; x <= x1; x += 2) { const y = lvY(at(Math.min(x, x1 - 0.01)).level); if (x === x0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  }

  // ---------- its gestures: the bar moves it, the edges trim it, the lane holds the volume line
  const row = () => $("#tlsn");
  const tOf = (e) => clamp((e.clientX - $("#tlin").getBoundingClientRect().left) / X.timeline.pps, 0, X.DUR());
  function gesture(e) {
    const s = now(); if (!s || e.button > 0) return;
    const pt = e.target.closest(".sndp"), edge = e.target.closest(".edge"), bar = e.target.closest(".sndh"), lane = e.target.closest(".sndl"); if (!pt && !edge && !bar && !lane) return;
    e.stopPropagation(); e.preventDefault();
    const R = row(), cuts = X.CUTS(), dur = X.DUR(), t0 = tOf(e), y0 = e.clientY, top = R.getBoundingClientRect().top, O = (t) => VC.outTime(t, cuts);
    const G = { moved: false, kind: pt ? "pt" : edge ? (edge.classList.contains("a") ? "a" : "b") : bar ? "move" : "lane", k: pt ? +pt.dataset.k : -1, x: e.clientX };
    try { R.setPointerCapture(e.pointerId); } catch (er) {}
    const move = (ev) => {
      if (ev.pointerType !== "touch" && !(ev.buttons & 1)) return up(ev);
      if (!G.moved && Math.abs(ev.clientX - G.x) < 3 && Math.abs(ev.clientY - y0) < 3) return;
      G.moved = true; const t = tOf(ev), dt = t - t0;
      if (G.kind === "pt") { const K = s.pts.map((p) => p.slice()); K[G.k] = [r2(t), r3(yLv(ev.clientY - top))]; T.live = { pts: K }; }
      else if (G.kind === "move") { const d = Math.max(-s.at, dt); T.live = { at: r2(s.at + d), end: s.end == null ? null : r2(s.end + d), pts: s.pts.map(([q, lv]) => [r2(Math.max(0, q + d)), lv]) }; }
      else if (G.kind === "a") {   // the left edge: it starts later, and further into the file by the video time between
        const lim = (s.end == null ? VC.sndEnd(s, cuts, dur) : s.end) - 0.2, a2 = clamp(t, 0, Math.max(0, lim)), in2 = s.in + (O(a2) - O(s.at)), v0 = O(s.at) - s.in;
        T.live = in2 >= 0 ? { at: r2(a2), in: r3(in2) } : v0 >= 0 ? { at: r2(cutsBack(v0, cuts)), in: 0 } : { at: 0, in: r3(-v0) };
      }
      else if (G.kind === "b") T.live = { end: r2(clamp(t, s.at + 0.2, dur)) };
      draw(); sync();
    };
    const up = () => {
      R.removeEventListener("pointermove", move); R.removeEventListener("pointerup", up); R.removeEventListener("pointercancel", up); R.removeEventListener("lostpointercapture", up);
      const live = T.live; T.live = null;
      if (G.moved && live) set(live, G.kind === "pt" ? `sound · volume ${pct(live.pts[G.k][1])} at ${tc(live.pts[G.k][0])}` : G.kind === "move" ? `sound · moved to ${tc(live.at)}` : "sound · trimmed");
      else if (!G.moved && G.kind === "pt") { const K = s.pts.slice(); K.splice(G.k, 1); set({ pts: K }, "sound · volume point removed"); }
      else if (!G.moved && G.kind === "lane") { const lv = r3(yLv(y0 - top)); set({ pts: s.pts.concat([[r2(t0), lv]]).sort((p, q) => p[0] - q[0]) }, `sound · volume ${pct(lv)} at ${tc(t0)}`); }
      else draw();
      sync();
    };
    R.addEventListener("pointermove", move); R.addEventListener("pointerup", up); R.addEventListener("pointercancel", up); R.addEventListener("lostpointercapture", up);
  }
  /* video time back to recording time (the recording moment a video moment plays) */
  function cutsBack(v, cuts) { let t = Math.max(0, v); for (const c of cuts || []) { if (t >= c[0]) t += c[1] - c[0]; else break; } return t; }
  { const R = row(); if (R) { R.addEventListener("pointerdown", gesture); R.addEventListener("click", (e) => e.stopPropagation()); } }

  X.track = { draw, paint, sync, add, get state() { return T; }, get el() { return el; }, now };
  load(); redraw();
})();
