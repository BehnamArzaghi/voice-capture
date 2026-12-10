/* sound.js: the studio's sound around the voice (window.VSND).
   - The voice's processing (P.voiceFx, P.voiceAmt; presets in VC.VOICE_FX, the same ones vc.py's render uses): once a preset other
     than "clean" is chosen, the voice element plays through Web Audio: dry and processed side by side, mixed by voiceAmt.
   - The evening's sound (P.sunAmb, on the Sunset ground): klankbeeld's field recordings, one bed per phase (VC.BEDS), each a
     looping element through its own gain, weighted by the hour (VC.bedWeights) and lowered a little while the voice is loud.
     Files come from sounds/klankbeeld/<id>.mp3 when they are in the repo, else from Freesound's preview.
   - Music for his own listening (prefs.music, this device only, never in a render): a YouTube video's own embedded player in the
     sound section, played and paused with the studio's playback through the player's postMessage commands.
   Uses the studio's globals (P, au, scene, data) and its internals (window.__txi). */
"use strict";
(() => {
  const X = window.__txi; if (!X || typeof au === "undefined") return;
  const { h, prefs, savePrefs, clamp } = X;
  let ac = null, vsrc = null, dry = null, wetIn = null, wetOut = null, chainKey = "", master = null, ambBus = null, ambTone = null, rebuildT = 0;
  const AC = window.AudioContext || window.webkitAudioContext;
  function ctx() { if (!ac && AC) { ac = new AC(); master = ac.createGain(); master.connect(ac.destination);
    ambTone = ac.createBiquadFilter(); ambTone.type = "lowpass"; ambTone.frequency.value = 20000; ambTone.Q.value = 0.5; ambBus = ac.createGain(); ambBus.connect(ambTone); ambTone.connect(master); } return ac; }
  // a context can only start inside a gesture on a phone: every press resumes it
  for (const ev of ["pointerdown", "keydown", "touchend"]) document.addEventListener(ev, () => { if (ac && ac.state !== "running") ac.resume().catch(() => {}); }, true);
  au.addEventListener("play", () => { if (ac && ac.state !== "running") ac.resume().catch(() => {}); });

  /* ---------- the voice */
  function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  /* a reverb's impulse: noise falling 60 dB over its length, a little brighter at the start; left and right from their own seeds */
  const IRS = new Map();
  function impulse(sec) {
    sec = Math.round(sec * 10) / 10; if (IRS.has(sec)) return IRS.get(sec);
    const sr = ac.sampleRate, n = Math.max(1, Math.round(sr * sec)), b = ac.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { const r = rng(7 + c), d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) { const x = r() * 2 - 1, k = i / n; lp += (x - lp) * (0.9 - 0.6 * k); d[i] = lp * Math.exp(-6.9 * k); } }
    IRS.set(sec, b); return b;
  }
  function chain(F) {   // input and output nodes of a preset's processing
    const A = ac, nodes = [], add = (n) => { if (nodes.length) nodes[nodes.length - 1].connect(n); nodes.push(n); return n; };
    const bq = (type, f, g, q) => { const n = A.createBiquadFilter(); n.type = type; n.frequency.value = f; if (g != null) n.gain.value = g; if (q != null) n.Q.value = q; return n; };
    add(A.createGain());
    if (F.hp) add(bq("highpass", F.hp, null, 0.7)); if (F.lp) add(bq("lowpass", F.lp, null, 0.7));
    if (F.low) add(bq("lowshelf", F.low[0], F.low[1])); if (F.high) add(bq("highshelf", F.high[0], F.high[1]));
    if (F.peak) add(bq("peaking", F.peak[0], F.peak[1], 1.41 / (F.peak[2] || 1)));
    if (F.drive) { const ws = A.createWaveShaper(), k = 1 + F.drive * 6, c = new Float32Array(1024); for (let i = 0; i < c.length; i++) { const x = (i / 511.5) - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } ws.curve = c; add(ws); }
    if (F.comp) { const cp = A.createDynamicsCompressor(); cp.threshold.value = F.comp[0]; cp.ratio.value = F.comp[1]; cp.attack.value = 0.01; cp.release.value = 0.15; cp.knee.value = 6; add(cp); }
    const out = A.createGain(); out.gain.value = Math.pow(10, (F.gain || 0) / 20);
    if (F.rev) { const pre = nodes[nodes.length - 1], cv = A.createConvolver(), wg = A.createGain(), dg = A.createGain(); cv.normalize = true; cv.buffer = impulse(F.rev[0]); wg.gain.value = F.rev[1]; dg.gain.value = 1 - F.rev[1] * 0.5;
      pre.connect(dg); dg.connect(out); pre.connect(cv); cv.connect(wg); wg.connect(out); }
    else nodes[nodes.length - 1].connect(out);
    return [nodes[0], out];
  }
  /* the voice: the preset with the dials over it (VC.voiceSpec, as the render builds it). A dial being dragged rebuilds the processing
     at most every 120 ms; the level of dry and processed follows at once. */
  function voiceSync() {
    const F = VC.voiceSpec(P), on = Object.keys(F).length > 0, amt = clamp(P.voiceAmt == null ? 1 : +P.voiceAmt, 0, 1);
    if (!on && !vsrc && !+P.spOn) return;   // the voice stays a plain element until processing or space is first asked for
    if (!ctx()) return;
    if (!vsrc) { try { vsrc = ac.createMediaElementSource(au); } catch (e) { return; } dry = ac.createGain(); vbus = ac.createGain(); vsrc.connect(dry); dry.connect(vbus); vbus.connect(master); vbusTo = "out"; }
    spRoute();
    const key = JSON.stringify(F), build = () => { rebuildT = 0; if (key === chainKey) return;
      if (wetIn) { try { vsrc.disconnect(wetIn); } catch (e) {} wetOut.disconnect(); } wetIn = wetOut = null; chainKey = key;
      if (on) { [wetIn, wetOut] = chain(F); wetOut.gain.value = amt * Math.pow(10, (F.gain || 0) / 20); vsrc.connect(wetIn); wetOut.connect(vbus); } };
    if (key !== chainKey) { if (!wetIn) build(); else if (!rebuildT) rebuildT = setTimeout(() => { build(); levels(); }, 120); }
    levels();
    function levels() { const G = VC.voiceSpec(P), o2 = Object.keys(G).length > 0, a2 = clamp(P.voiceAmt == null ? 1 : +P.voiceAmt, 0, 1), t = ac.currentTime;
      dry.gain.setTargetAtTime(o2 ? 1 - a2 : 1, t, 0.03); if (wetOut) wetOut.gain.setTargetAtTime(o2 ? a2 * Math.pow(10, (G.gain || 0) / 20) : 0, t, 0.03); }
  }

  /* ---------- the voice in space (P.spOn): the model in VC.spatialParams, the same one the render uses. The voice, processed or not,
     goes to one bus; with space on, the bus feeds two ears (a delay, the head's shade, the outer ear's notch, the lift above, the air,
     the level) and a room whose share grows with distance. The place follows the hour and the time, updated twenty times a second. */
  let vbus = null, vbusTo = "", SP = null;
  function spBuild() {
    const A = ac, mono = A.createGain(); mono.channelCount = 1; mono.channelCountMode = "explicit"; mono.channelInterpretation = "speakers";
    const merge = A.createChannelMerger(2), bq = (type, f, g, q) => { const n = A.createBiquadFilter(); n.type = type; n.frequency.value = f; if (g != null) n.gain.value = g; if (q != null) n.Q.value = q; return n; };
    const ear = (ch) => { const d = A.createDelay(0.01), shade = bq("highshelf", 1500, 0), notch = bq("peaking", 7000, 0, 4), lift = bq("peaking", 8000, 0, 1.4), air = bq("lowpass", 20000, null, -3.01), g = A.createGain();
      mono.connect(d); d.connect(shade); shade.connect(notch); notch.connect(lift); lift.connect(air); air.connect(g); g.connect(merge, 0, ch); return { d, shade, notch, lift, air, g }; };
    const L = ear(0), R = ear(1), conv = A.createConvolver(), wg = A.createGain(); conv.normalize = true; conv.buffer = impulse(1.6); wg.gain.value = 0;
    mono.connect(conv); conv.connect(wg); wg.connect(master); merge.connect(master);
    return { mono, L, R, wg };
  }
  function spRoute() {
    if (!vbus) return; const want = +P.spOn ? "space" : "out"; if (want === vbusTo) return;
    if (want === "space" && !SP) SP = spBuild();
    vbus.disconnect(); vbus.connect(want === "space" ? SP.mono : master); vbusTo = want; spUpdate(true);
  }
  function spUpdate(now) {
    if (!SP || vbusTo !== "space") return;
    const t = au.currentTime || 0, u = +P.sun && window.SUN && typeof scene !== "undefined" && scene ? SUN.hourAt(scene, t) : 0;
    const q = VC.spatialParams(VC.spatialAt(P, u, t), P.spRoom), T = ac.currentTime, k = now ? 0.005 : 0.05;
    for (const [E, d, sh, g] of [[SP.L, q.dL, q.shL, q.gL], [SP.R, q.dR, q.shR, q.gR]]) {
      E.d.delayTime.setTargetAtTime(d, T, k); E.shade.gain.setTargetAtTime(sh, T, k); E.notch.frequency.setTargetAtTime(q.notchF, T, k); E.notch.gain.setTargetAtTime(q.notchG, T, k);
      E.lift.gain.setTargetAtTime(q.lift, T, k); E.air.frequency.setTargetAtTime(q.air, T, k); E.g.gain.setTargetAtTime(g, T, k); }
    SP.wg.gain.setTargetAtTime(q.wet, T, k);
  }
  setInterval(() => { try { spUpdate(false); } catch (e) {} }, 50);

  /* ---------- the evening's sound */
  const BEDS = [];
  function bed(i) {
    if (BEDS[i]) return BEDS[i]; const b = VC.BEDS[i], el = new Audio(); el.crossOrigin = "anonymous"; el.loop = true; el.preload = "auto";
    let tried = 0; el.addEventListener("error", () => { if (!tried++) { el.src = VC.bedUrl(b); el.load(); } else B.failed = true; });
    el.src = `sounds/klankbeeld/${b.id}.mp3`;
    const B = { el, g: null, src: null, failed: false, started: false };
    if (ctx()) { try { B.src = ac.createMediaElementSource(el); B.g = ac.createGain(); B.g.gain.value = 0; B.src.connect(B.g); B.g.connect(ambBus); } catch (e) {} }
    return (BEDS[i] = B);
  }
  let duck = 1;
  function voiceNow() { try { const L = X.loudness(), k = Math.floor((au.currentTime || 0) * L.hz); return L.v.length ? (L.v[clamp(k, 0, L.v.length - 1)] || 0) / 255 : 0; } catch (e) { return 0; } }
  function ambSync() {
    const on = !!(P && +P.sun && window.SUN && typeof scene !== "undefined" && scene) && +P.sunAmb > 0 && !au.paused;
    if (!on) { BEDS.forEach((B) => { if (B && B.g && ac) B.g.gain.setTargetAtTime(0, ac.currentTime, 0.25); if (B && !B.el.paused) setTimeout(() => { if (au.paused || !+P.sun) B.el.pause(); }, 900); }); return; }
    if (!ctx()) return;
    const u = SUN.hourAt(scene, au.currentTime || 0), W = VC.bedWeights(u), lv = clamp(+P.sunAmb, 0, 1);
    const dk = clamp(P.sunAmbDuck == null ? 0.4 : +P.sunAmbDuck, 0, 1), tone = clamp(P.sunAmbTone == null ? 1 : +P.sunAmbTone, 0, 1);
    duck += ((1 - dk * clamp(voiceNow() * 1.6, 0, 1)) - duck) * 0.25;   // under the voice, lower by the "under the voice" dial
    ambTone.frequency.setTargetAtTime(1500 * Math.pow(20000 / 1500, tone), ac.currentTime, 0.1);   // dark .. open
    W.forEach((w, i) => {
      if (w < 0.005 && !BEDS[i]) return; const B = bed(i); if (!B.g) return;
      if (w > 0.005 && B.el.paused && !B.failed) { if (!B.started && B.el.duration) { B.el.currentTime = (VC.BEDS[i].id % 97) / 97 * Math.max(0, B.el.duration - 30); } B.started = true; B.el.play().catch(() => {}); }
      B.g.gain.setTargetAtTime(w * lv * VC.BEDS[i].gain * duck * 1.6, ac.currentTime, 0.3);
      if (w < 0.005 && !B.el.paused) B.el.pause();
    });
  }
  setInterval(() => { try { ambSync(); } catch (e) {} }, 200);
  au.addEventListener("pause", () => ambSync()); au.addEventListener("play", () => ambSync());
  X.hooks.push(() => { try { voiceSync(); } catch (e) {} });

  /* ---------- music for his own listening: a YouTube video's own player, kept on this device */
  const ytId = (s) => { const m = String(s || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/) || String(s || "").match(/^([\w-]{11})$/); return m ? m[1] : ""; };
  let yt = null;
  const ytCmd = (func, args = []) => { if (yt && yt.contentWindow) yt.contentWindow.postMessage(JSON.stringify({ event: "command", func, args }), "*"); };
  function music() { return Object.assign({ url: "", vol: 40, follow: true }, prefs.music || {}); }
  function musicSave(m) { prefs.music = m; savePrefs(); }
  au.addEventListener("play", () => { const m = music(); if (yt && m.follow) ytCmd("playVideo"); });
  au.addEventListener("pause", () => { const m = music(); if (yt && m.follow && !(X.hold && X.hold.wait >= 0)) ytCmd("pauseVideo"); });
  function musicPanel() {
    const m = music(), box = h("div", { class: "xmusic" });
    const inp = h("input", { type: "url", placeholder: "a YouTube link", value: m.url, "aria-label": "a YouTube link for music while you work" });
    const frame = h("div", { class: "xyt" });
    const draw = () => { const id = ytId(music().url); frame.replaceChildren(); yt = null; if (!id) return;
      yt = h("iframe", { src: `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1&loop=1&playlist=${id}&origin=${encodeURIComponent(location.origin)}`, title: "music", allow: "autoplay; encrypted-media", allowfullscreen: "" });
      yt.addEventListener("load", () => { ytCmd("setVolume", [music().vol]); }); frame.append(yt); };
    inp.addEventListener("change", () => { musicSave(Object.assign(music(), { url: inp.value.trim() })); draw(); });
    const fol = h("button", { type: "button", "aria-pressed": String(m.follow), "data-tip": "with playback\n\nThe music plays and pauses with the recording. Off, it plays on its own." }, h("span", {}, "with playback"));
    fol.onclick = () => { const n = Object.assign(music(), { follow: !music().follow }); musicSave(n); fol.setAttribute("aria-pressed", String(n.follow)); };
    const vol = X.fxCard ? X.fxCard("musicVol", { label: "music", tip: "The music's level, in its own player.", min: 0, max: 100, step: 1, value: m.vol,
      set: (x) => { musicSave(Object.assign(music(), { vol: Math.round(x) })); ytCmd("setVolume", [Math.round(x)]); } }) : null;
    box.append(inp, frame, h("div", { class: "opts" }, fol), vol ? h("div", { class: "fxg" }, vol) : null,
      h("p", { class: "xhint" }, "For your own listening on this device; never in a render. On a phone, tap the player once to let it start."));
    draw(); return box;
  }

  window.VSND = { voiceSync, ambSync, musicPanel, ytId, space: () => (SP && vbusTo === "space" ? { L: SP.L.g.gain.value, R: SP.R.g.gain.value, dL: SP.L.d.delayTime.value, dR: SP.R.d.delayTime.value } : null), get ctx() { return ac; }, beds: () => BEDS.map((B, i) => B ? { id: VC.BEDS[i].id, playing: !B.el.paused, gain: B.g ? B.g.gain.value : 0, failed: B.failed } : null) };
  voiceSync();
  // the panel may have been built before this file loaded: the music goes into the sound section then
  { const sb = document.querySelector('#txctl details[data-sec="sound"] .sb'); if (sb && !sb.querySelector(".xmusic")) sb.append(musicPanel()); }
})();
