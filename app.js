/* Voice capture: record on the phone, keep every chunk on the device, upload to a Google Drive folder. */
"use strict";
(() => {
  const CFG = Object.assign({ clientId: "", folderName: "Voice Notes Inbox" }, window.VC_CONFIG || {});
  // drive.file: write recordings and the studio's own files; drive.readonly: read the captions Claude writes into Drive
  const SCOPE = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly";
  const APP_URL = location.origin + location.pathname.replace(/index\.html$/, "");
  const CHUNK_MS = 4000;                 // each 4 s of audio is written to the phone as it is recorded
  const UPLOAD_CHUNK = CFG.uploadChunk || 5 * 1024 * 1024;  // resumable upload piece (multiple of 256 KiB)
  const PART_LIMIT = CFG.partLimit || 9000000;  // long recordings are also saved as pieces under this size (see "parts")
  const NOSLEEP_MP4 = "data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAANxbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAApt0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAAAAABAAAAAAITbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAUABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABvm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAX5zdGJsAAAAtnN0c2QAAAAAAAAAAQAAAKZhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAALGF2Y0MBQsAK/+EAFWdCwAraewEQAAADABAAAAMBQPEiagEABGjOD8gAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAANFAAADRQAAAAYc3R0cwAAAAAAAAABAAAAFAAABAAAAAAUc3RzcwAAAAAAAAABAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAAAFAAAAAEAAABkc3RzegAAAAAAAAAAAAAAFAAAAocAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAAFHN0Y28AAAAAAAAAAQAAA6EAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAADTW1kYXQAAAJwBgX//2zcRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MCByZWY9MSBkZWJsb2NrPTE6LTM6LTMgYW5hbHlzZT0weDE6MHgxIG1lPWhleCBzdWJtZT0yIHBzeT0xIHBzeV9yZD0yLjAwOjAuNzAgbWl4ZWRfcmVmPTAgbWVfcmFuZ2U9MTYgY2hyb21hX21lPTEgdHJlbGxpcz0wIDh4OGRjdD0wIGNxbT0wIGRlYWR6b25lPTIxLDExIGZhc3RfcHNraXA9MSBjaHJvbWFfcXBfb2Zmc2V0PTAgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MCB3ZWlnaHRwPTAga2V5aW50PTI1MCBrZXlpbnRfbWluPTEwIHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9MTAgcmM9Y3JmIG1idHJlZT0xIGNyZj0yMy4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4yMACAAAAAD2WIhASzn///D0UAAS+/gAAAAAZBmiASznUAAAAGQZpAEs51AAAABkGaYBLOdQAAAAZBmoASznUAAAAGQZqgEs51AAAABkGawBLOdQAAAAZBmuASznUAAAAGQZsAEs51AAAABkGbIBLOdQAAAAZBm0ASznUAAAAGQZtgEs51AAAABkGbgBLOdQAAAAZBm6ASznUAAAAGQZvAEs51AAAABkGb4BLOdQAAAAZBmgASznUAAAAGQZogEs51AAAABkGaQBHOdQAAAAZBmmAQznU=";
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- settings
  const S = {
    get(k, d) { try { const v = localStorage.getItem("vc." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("vc." + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem("vc." + k); } catch (e) {} },
  };
  const conf = () => ({
    clientId: (/\.apps\.googleusercontent\.com$/.test((S.get("clientId", "") || "").trim()) ? S.get("clientId", "").trim() : (CFG.clientId || "").trim()),
    folderName: S.get("folderName", CFG.folderName) || CFG.folderName,
    autoStart: S.get("autoStart", false),
    keepAwake: S.get("keepAwake", true),
    processing: S.get("processing", "raw"),
    quality: S.get("quality", "standard"),
    keepDays: S.get("keepDays", 7),
  });

  // ---------------------------------------------------------------- storage (IndexedDB; audio kept as ArrayBuffers for Safari safety)
  const DB = (() => {
    let p = null;
    const open = () => p || (p = new Promise((res, rej) => {
      const r = indexedDB.open("voice-capture", 1);
      r.onupgradeneeded = () => { const db = r.result; db.createObjectStore("recs", { keyPath: "id" }); db.createObjectStore("chunks", { keyPath: ["rec", "seq"] }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const done = (t) => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("aborted")); });
    const val = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const range = (id) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
    return {
      async putRec(m) { const t = (await open()).transaction("recs", "readwrite"); t.objectStore("recs").put(m); await done(t); },
      async getRec(id) { return val((await open()).transaction("recs").objectStore("recs").get(id)); },
      async allRecs() { return val((await open()).transaction("recs").objectStore("recs").getAll()); },
      async putChunk(rec, seq, data) { const t = (await open()).transaction("chunks", "readwrite"); t.objectStore("chunks").put({ rec, seq, data }); await done(t); },
      async chunks(id) { return val((await open()).transaction("chunks").objectStore("chunks").getAll(range(id))); },
      async remove(id) {
        const t = (await open()).transaction(["recs", "chunks"], "readwrite");
        t.objectStore("chunks").delete(range(id)); t.objectStore("recs").delete(id); await done(t);
      },
      async dropAudio(id) { const t = (await open()).transaction("chunks", "readwrite"); t.objectStore("chunks").delete(range(id)); await done(t); },
    };
  })();
  async function assemble(m) {
    const ch = (await DB.chunks(m.id)).sort((a, b) => a.seq - b.seq);
    return new Blob(ch.map((c) => c.data), { type: baseMime(m.mime) });
  }

  // ---------------------------------------------------------------- helpers
  const pad = (n) => String(n).padStart(2, "0");
  const fmtDur = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ":" + pad(m) : m) + ":" + pad(s % 60); };
  const fmtSize = (b) => (b > 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB");
  const stamp = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}`; };
  const when = (t) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const clock = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  /* a day, shortened but never cut: "today", "yesterday", "fri 4 dec", "fri 4 dec 2025" */
  const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  function dayName(t) {
    const d = new Date(t), n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
    if (dayKey(d) === dayKey(n)) return "today"; if (dayKey(d) === dayKey(y)) return "yesterday";
    const s = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "").toLowerCase();
    return d.getFullYear() === n.getFullYear() ? s : `${s} ${d.getFullYear()}`;
  }
  /* rows grouped by day, newest first: [{t, html}] -> the time line's markup */
  const byDay = (rows) => { const out = []; let cur = null;
    rows.forEach((r) => { const k = dayKey(r.t); if (!cur || cur.k !== k) { cur = { k, t: r.t, rows: [] }; out.push(cur); } cur.rows.push(r.html); });
    return `<div class="days">${out.map((d) => `<div class="day"><div class="dayhd">${esc(dayName(d.t))}</div><div class="rows">${d.rows.join("")}</div></div>`).join("")}</div>`; };
  const badge = (cls, word, tip) => `<span class="badge ${cls}" data-tip="${esc(tip)}"><i></i>${esc(word)}</span>`;
  const shortDay = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" }).toLowerCase();
  const CHECK = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8.5 3.2 3L13 4.5"/></svg>`;
  const PEN = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m10.5 2.5 3 3L6 13H3v-3z"/><path d="m9 4 3 3"/></svg>`;
  /* Notion's colour names, as text colours that read on the app's grounds */
  const NCOL = { default: "#8a8780", gray: "#8a8780", grey: "#8a8780", brown: "#9F6B53", orange: "#D9730D", yellow: "#C29343", green: "#448361", blue: "#337EA9", purple: "#9065B0", pink: "#C14C8A", red: "#D44C47" };
  const notionCol = (c) => NCOL[String(c || "default").toLowerCase().replace(/_background$/, "")] || NCOL.default;
  /* how much a recording was changed in the studio, from its edits file's summary: corrections, moved words, cuts, stretches,
     marks, emphasis, themes, glossary requests, slides. Five cells: none, a touch, some, a lot, heavily, reworked. */
  function editScore(em) {
    if (!em || !Object.keys(em).length) return { n: 0, lv: 0, parts: [] };
    const parts = [[em.fixes, "correction"], [em.times, "word moved", "words moved"], [em.cuts, "cut"], [em.squeeze, "~long pauses smoothed"], [em.spans, "stretch", "stretches"], [em.joins, "join"], [em.punct, "punctuation mark"], [em.marks, "mark"], [em.emph, "emphasis", "emphases"], [em.th, "theme change"], [em.glossary, "glossary request"], [em.deck, "slide"]].filter((x) => +x[0] > 0);
    const n = (+em.fixes || 0) + (+em.times || 0) + 2 * (+em.cuts || 0) + 4 * (+em.squeeze || 0) + 3 * (+em.spans || 0) + (+em.joins || 0) + (+em.punct || 0) + (+em.marks || 0) + (+em.emph || 0) + (+em.th || 0) + (+em.glossary || 0) + 2 * (+em.deck || 0);
    const lv = n <= 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 40 ? 3 : n < 100 ? 4 : 5;
    return { n, lv, parts: parts.map(([v, a, b]) => (a[0] === "~" ? a.slice(1) : `${v} ${+v === 1 ? a : b || a + "s"}`)), cutSec: em.cutSec };
  }
  const edMeter = (ed) => `<span class="edm" data-tip="${esc(ed.lv ? `edited\n\n${ed.parts.join(", ")}${ed.cutSec ? ` · ${ed.cutSec} s cut` : ""}.` : "not edited\n\nNothing changed in the studio yet.")}" aria-label="${ed.lv ? "edited: " + esc(ed.parts.join(", ")) : "not edited"}">${[1, 2, 3, 4, 5].map((k) => `<i${k <= ed.lv ? ' class="on"' : ""}></i>`).join("")}</span>`;
  const baseMime = (m) => (m || "audio/mp4").split(";")[0];
  const extFor = (m) => ({ "audio/mp4": ".m4a", "audio/webm": ".webm", "audio/ogg": ".ogg", "audio/wav": ".wav", "audio/mpeg": ".mp3" }[baseMime(m)] || ".m4a");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function pickMime() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return "";
    for (const t of ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"]) if (MediaRecorder.isTypeSupported(t)) return t;
    return "";
  }
  let noticeAction = null;
  function notice(text, btn, action) {
    $("noticeText").textContent = text; $("notice").classList.add("on");
    noticeAction = action || null; $("noticeBtn").hidden = !btn; $("noticeBtn").textContent = btn || "";
  }
  $("noticeX").onclick = () => $("notice").classList.remove("on");
  $("noticeBtn").onclick = () => { const a = noticeAction; $("notice").classList.remove("on"); if (a) a(); };

  // ---------------------------------------------------------------- keep the screen awake while recording
  const Awake = {
    lock: null, video: null,
    async on() {
      if (!conf().keepAwake) return;
      try { if ("wakeLock" in navigator) { this.lock = await navigator.wakeLock.request("screen"); this.lock.addEventListener("release", () => { this.lock = null; }); return; } } catch (e) {}
      try { // older iOS: a muted, looping, invisible video keeps the screen on
        if (!this.video) { const v = document.createElement("video"); v.muted = true; v.loop = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.src = NOSLEEP_MP4; v.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none"; document.body.appendChild(v); this.video = v; }
        await this.video.play();
      } catch (e) {}
    },
    off() { try { this.lock && this.lock.release(); } catch (e) {} this.lock = null; try { this.video && this.video.pause(); } catch (e) {} },
  };

  // ---------------------------------------------------------------- level meter (optional; recording never depends on it)
  const Meter = {
    ctx: null, raf: 0,
    start(stream) {
      try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        this.ctx = new C(); if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
        const an = this.ctx.createAnalyser(); an.fftSize = 1024; this.ctx.createMediaStreamSource(stream).connect(an);
        const buf = new Float32Array(an.fftSize); let lvl = 0;
        const tick = () => {
          an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
          const db = 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-6), v = Math.min(1, Math.max(0, (db + 60) / 50));
          lvl = v > lvl ? v : lvl * 0.9 + v * 0.1; $("ring").style.transform = `scale(${1 + lvl * 0.16})`;
          this.raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) { this.stop(); }
    },
    stop() { cancelAnimationFrame(this.raf); this.raf = 0; $("ring").style.transform = ""; try { this.ctx && this.ctx.close(); } catch (e) {} this.ctx = null; },
  };

  // ---------------------------------------------------------------- recording
  let cur = null, tickTimer = 0;
  async function startRecording() {
    if (cur) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) { notice("This browser can't record audio. On iPhone, open the app from the Home Screen or in Safari."); return; }
    const c = conf(), voice = c.processing === "voice";
    $("rec").disabled = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: voice, noiseSuppression: voice, autoGainControl: voice, channelCount: 1 } });
    } catch (e) {
      $("rec").disabled = false;
      notice(e && e.name === "NotAllowedError" ? "Microphone access is off. Allow it when asked, or in Settings › Safari › Microphone." : "The microphone couldn't start: " + (e && e.message || e));
      return;
    }
    try { await begin(stream, c); } catch (e) {
      stream.getTracks().forEach((t) => t.stop()); cur = null; $("rec").disabled = false; Awake.off(); Meter.stop();
      notice("Recording couldn't start: " + (e && e.message || e)); render();
    }
  }
  async function begin(stream, c) {
    const mime = pickMime();
    let mr;
    try { mr = new MediaRecorder(stream, Object.assign(mime ? { mimeType: mime } : {}, { audioBitsPerSecond: c.quality === "compact" ? 64000 : 128000 })); }
    catch (e) { mr = new MediaRecorder(stream); }
    const startedAt = Date.now(), id = "r" + startedAt.toString(36) + Math.random().toString(36).slice(2, 6);
    const m = { id, startedAt, mime: mr.mimeType || mime || "audio/mp4", status: "recording", duration: 0, size: 0, chunks: 0, name: stamp(startedAt) + " Voice note", processing: c.processing };
    await DB.putRec(m);
    const r = { id, m, mr, stream, startedAt, seq: 0, chain: Promise.resolve(), reason: "stopped", failed: false };
    cur = r;
    mr.ondataavailable = (ev) => {
      if (!ev.data || !ev.data.size) return;
      const seq = r.seq++, blob = ev.data;
      r.chain = r.chain.then(async () => {
        const buf = await blob.arrayBuffer();
        await DB.putChunk(id, seq, buf);
        m.size += buf.byteLength; m.chunks = seq + 1; m.duration = (Date.now() - startedAt) / 1000;
        await DB.putRec(m);
      }).catch((e) => { r.failed = true; notice("Couldn't write audio to the phone's storage: " + (e && e.message || e)); });
    };
    mr.onstop = () => finish(r);
    mr.onerror = (e) => { r.reason = "error"; try { mr.state !== "inactive" && mr.stop(); } catch (x) { finish(r); } };
    const track = stream.getAudioTracks()[0];
    if (track) track.addEventListener("ended", () => stopRecording("interrupted"));
    mr.start(CHUNK_MS);
    Awake.on(); Meter.start(stream);
    $("rec").disabled = false;
    render(); tickTimer = setInterval(tickUI, 250); tickUI();
  }
  function stopRecording(reason) {
    const r = cur; if (!r || r.stopping) return;
    r.stopping = true; r.reason = reason || "stopped";
    try { if (r.mr.state !== "inactive") r.mr.stop(); else finish(r); } catch (e) { finish(r); }
  }
  async function finish(r) {
    if (r.finished) return; r.finished = true;
    await r.chain;
    r.stream.getTracks().forEach((t) => t.stop());
    clearInterval(tickTimer); Meter.stop(); Awake.off();
    const m = r.m;
    m.duration = (Date.now() - r.startedAt) / 1000; m.endedAt = Date.now(); m.stopReason = r.reason;
    if (!m.chunks) { await DB.remove(m.id); cur = null; render(); notice("Nothing was recorded."); return; }
    m.status = "saved"; await DB.putRec(m);
    cur = null; render();
    if (r.reason === "interrupted") notice(`iOS stopped the microphone (a call, Siri or another app). ${fmtDur(m.duration)} was saved.`, "Record again", startRecording);
    else if (r.reason === "error") notice(`The recorder hit an error; ${fmtDur(m.duration)} was saved.`);
    Queue.kick();
  }
  function tickUI() {
    if (!cur) return;
    $("timer").textContent = fmtDur((Date.now() - cur.startedAt) / 1000);
    $("sub").textContent = cur.m.chunks ? `Recording · ${fmtSize(cur.m.size)} saved on this phone so far` : "Recording…";
  }
  // a recording left unfinished (app closed, phone restarted) is finished from the chunks already on the phone
  async function recover() {
    for (const m of await DB.allRecs()) {
      if (m.status !== "recording" || (cur && cur.id === m.id)) continue;
      const ch = await DB.chunks(m.id);
      if (!ch.length) { await DB.remove(m.id); continue; }
      m.size = ch.reduce((a, c) => a + c.data.byteLength, 0); m.chunks = ch.length;
      m.duration = Math.max(m.duration || 0, ch.length * CHUNK_MS / 1000 - CHUNK_MS / 2000);
      m.status = "saved"; m.recovered = true; await DB.putRec(m);
      notice(`Recovered an unfinished recording (${fmtDur(m.duration)}) from when the app closed.`);
    }
  }

  // ---------------------------------------------------------------- Google sign-in (OAuth 2.0 for client-side web apps, redirect flow)
  class AuthError extends Error {}
  const Auth = {
    token() { const t = S.get("token", null); return t && t.exp > Date.now() + 90000 ? t.value : null; },
    signIn(silent, back) {
      const cid = conf().clientId;
      if (!cid) { openSettings(); notice("Paste your Google client ID in Settings first."); return; }
      if (cur) return; // never leave the page while recording
      const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
      S.set("oauth", { state, silent: !!silent, at: Date.now(), back: back || "" });
      // quiet renewals ask only for what was already granted, so a declined extra permission never blocks uploads
      const scope = silent ? (S.get("scopes", "") || "https://www.googleapis.com/auth/drive.file") : SCOPE;
      const p = new URLSearchParams({ client_id: cid, redirect_uri: APP_URL, response_type: "token", scope, include_granted_scopes: "true", state });
      if (silent) p.set("prompt", "none");
      const em = S.get("email", ""); if (em) p.set("login_hint", em);
      location.assign("https://accounts.google.com/o/oauth2/v2/auth?" + p.toString());
    },
    fromRedirect() {
      if (!location.hash || location.hash.length < 2) return null;
      const h = new URLSearchParams(location.hash.slice(1));
      if (!h.has("access_token") && !h.has("error")) return null;
      history.replaceState(null, "", APP_URL + location.search);
      const saved = S.get("oauth", null); S.del("oauth");
      if (!saved || saved.state !== h.get("state")) return { error: "state_mismatch" };
      const back = saved.back || "";
      if (h.get("error")) return { error: h.get("error"), silent: saved.silent, back };
      if (!(h.get("scope") || SCOPE).includes("drive.file")) return { error: "scope_denied", back };
      S.set("token", { value: h.get("access_token"), exp: Date.now() + (+h.get("expires_in") || 3600) * 1000 });
      S.set("scopes", h.get("scope") || SCOPE);
      return { ok: true, back };
    },
    signOut() {
      const t = S.get("token", null);
      if (t) fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(t.value), { method: "POST", mode: "no-cors" }).catch(() => {});
      ["token", "email", "folderId", "folderFor", "scopes"].forEach(S.del); render(); if (curTab === "library") Lib.load();
    },
  };
  async function api(method, url, opts = {}) {
    const tok = Auth.token(); if (!tok) throw new AuthError("signed out");
    const r = await fetch(url, { method, headers: Object.assign({ Authorization: "Bearer " + tok }, opts.headers || {}), body: opts.body });
    if (r.status === 401) { S.del("token"); throw new AuthError("expired"); }
    return r;
  }
  async function why(r, what) {
    let msg = "", reason = "";
    try { const j = await r.clone().json(); msg = (j.error && j.error.message) || ""; reason = (j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason) || (j.error && j.error.status) || ""; } catch (e) {}
    if (/accessNotConfigured|SERVICE_DISABLED|has not been used|is disabled/i.test(reason + " " + msg)) return "Google Drive API is off in your Google Cloud project; turn it on there";
    if (/insufficient|PERMISSION_DENIED.*scope|ACCESS_TOKEN_SCOPE/i.test(reason + " " + msg)) return "Drive permission wasn't granted; disconnect and reconnect, ticking the Drive box";
    if (/domain|admin|policy/i.test(reason + " " + msg)) return "this Google account's administrator blocks the app; try a personal account";
    return `${what} ${r.status}${msg ? ": " + msg.slice(0, 120) : ""}`;
  }
  async function fetchEmail() {
    try { const r = await api("GET", "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)"); if (r.ok) { const j = await r.json(); S.set("email", j.user && j.user.emailAddress || ""); } } catch (e) {}
  }
  async function ensureFolder() {
    const name = conf().folderName;
    const id = S.get("folderId", null);
    if (id && S.get("folderFor", "") === name) {
      const r = await api("GET", `https://www.googleapis.com/drive/v3/files/${id}?fields=id,trashed`);
      if (r.ok && !(await r.json()).trashed) return id;
    }
    const q = `name = '${name.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const r = await api("GET", "https://www.googleapis.com/drive/v3/files?spaces=drive&pageSize=10&fields=files(id,name)&q=" + encodeURIComponent(q));
    if (!r.ok) throw new Error(await why(r, "folder lookup"));
    let fid = ((await r.json()).files || [])[0];
    fid = fid && fid.id;
    if (!fid) {
      const c = await api("POST", "https://www.googleapis.com/drive/v3/files?fields=id", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder" }) });
      if (!c.ok) throw new Error(await why(c, "folder create"));
      fid = (await c.json()).id;
    }
    S.set("folderId", fid); S.set("folderFor", name);
    return fid;
  }

  // ---------------------------------------------------------------- uploads (Drive resumable protocol; survives drops and restarts)
  const progress = {};
  function xhr(method, url, headers, body, onProgress) {
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest(); x.open(method, url);
      for (const k in headers) x.setRequestHeader(k, headers[k]);
      if (onProgress && x.upload) x.upload.onprogress = (e) => onProgress(e.loaded);
      x.onload = () => res(x); x.onerror = () => rej(new Error("network")); x.ontimeout = () => rej(new Error("timeout"));
      x.timeout = 120000; x.send(body == null ? null : body);
    });
  }
  const rangeEnd = (h) => { const m = /bytes=0-(\d+)/.exec(h || ""); return m ? +m[1] + 1 : 0; };
  const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
  // One Drive resumable upload. `st` is kept inside the recording's record, so a dropped connection or a
  // closed app carries on from where Drive says it stopped. `meta` is only called when a new session is needed.
  async function resumable(m, st, blob, meta, onProgress) {
    const total = blob.size;
    const auth = () => { const t = Auth.token(); return t ? { Authorization: "Bearer " + t } : {}; };
    const result = (x) => { let j = {}; try { j = JSON.parse(x.responseText || "{}"); } catch (e) {} return j; };
    const expired = async () => { delete st.session; await DB.putRec(m); return new Error("upload expired; starting over"); };
    if (!st.session || st.total !== total) {
      const r = await api("POST", "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name", {
        headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": blob.type || "application/octet-stream", "X-Upload-Content-Length": String(total) }, body: JSON.stringify(await meta()),
      });
      if (!r.ok) throw new Error(await why(r, "couldn't start upload"));
      const loc = r.headers.get("Location"); if (!loc) throw new Error("no upload address returned");
      st.session = loc; st.total = total; await DB.putRec(m);
    }
    // ask Drive how much it already has (resumes after a drop or app restart)
    let off = 0;
    const q = await xhr("PUT", st.session, Object.assign({ "Content-Range": `bytes */${total}` }, auth()), null);
    if (q.status === 200 || q.status === 201) return result(q);
    if (q.status === 308) off = rangeEnd(q.getResponseHeader("Range"));
    else if (q.status === 404 || q.status === 410) throw await expired();
    else if (q.status === 401) { S.del("token"); throw new AuthError("expired"); }
    while (off < total) {
      const end = Math.min(off + UPLOAD_CHUNK, total), from = off;
      const r = await xhr("PUT", st.session, Object.assign({ "Content-Range": `bytes ${off}-${end - 1}/${total}` }, auth()), blob.slice(off, end), (n) => onProgress(from + n));
      if (r.status === 308) { off = rangeEnd(r.getResponseHeader("Range")); onProgress(off); continue; }
      if (r.status === 200 || r.status === 201) return result(r);
      if (r.status === 404 || r.status === 410) throw await expired();
      if (r.status === 401) { S.del("token"); throw new AuthError("expired"); }
      throw new Error("upload failed (" + r.status + ")");
    }
    throw new Error("upload ended early; will check with Drive and continue");
  }
  async function uploadOne(m) {
    if (m.session) { m.up = { session: m.session, total: m.sessionTotal }; delete m.session; delete m.sessionTotal; } // begun by an earlier version
    const blob = await assemble(m), total = blob.size;
    if (!total) throw new Error("empty recording");
    const show = (f) => { progress[m.id] = f; paintProgress(m.id); };
    if (m.status === "saved") {
      m.up = m.up || {};
      const j = await resumable(m, m.up, blob, async () => ({
        name: m.name + extFor(m.mime), parents: [await ensureFolder()], mimeType: baseMime(m.mime),
        description: `Recorded ${new Date(m.startedAt).toString()} · ${fmtDur(m.duration)} · Voice capture`,
        appProperties: { app: "voice-capture", recId: m.id, recordedAt: new Date(m.startedAt).toISOString(), durationSec: String(Math.round(m.duration)), processing: m.processing || "raw" },
      }), (n) => show(n / total));
      m.driveId = j.id || m.driveId; delete m.up;
      if (total <= PART_LIMIT) return uploaded(m);
      m.status = "parts"; await DB.putRec(m); show(0); render();
    }
    if (m.status === "parts") return uploadParts(m, blob, show);
  }

  // ---------------------------------------------------------------- parts: a long recording is also saved as pieces under 9 MB,
  // because Claude's Google Drive connector downloads at most 10 MB per file.
  // iPhone recordings are fragmented MP4: a header (ftyp + moov), then one fragment (moof + mdat) per ~4 s.
  // Each piece is the header plus a run of whole fragments, so every piece plays on its own, and the original
  // is piece 1 followed by every later piece without its header, byte for byte (SHA-256 recorded to check).
  function splitPlan(buf, limit) {
    const v = new DataView(buf), n = buf.byteLength, boxes = [];
    for (let off = 0; off < n; ) {
      if (off + 8 > n) return null;
      let size = v.getUint32(off);
      const type = String.fromCharCode(v.getUint8(off + 4), v.getUint8(off + 5), v.getUint8(off + 6), v.getUint8(off + 7));
      if (size === 1) { if (off + 16 > n) return null; size = Number(v.getBigUint64(off + 8)); } else if (size === 0) size = n - off;
      if (size < 8 || off + size > n) return null;
      boxes.push({ type, a: off, b: off + size }); off += size;
    }
    const first = boxes.findIndex((x) => x.type === "moof");
    if (first < 1) return null;
    const header = boxes[first].a, room = limit - header, frags = [];
    for (const x of boxes.slice(first)) { if (x.type === "moof") frags.push([x.a, x.b]); else frags[frags.length - 1][1] = x.b; }
    if (room <= 0 || frags.some(([a, b]) => b - a > room)) return null;
    const ranges = []; let s = frags[0][0], e = s;
    for (const [a, b] of frags) { if (b - s > room) { ranges.push([s, e]); s = a; } e = b; }
    ranges.push([s, e]);
    return { header, ranges };
  }
  async function ensurePartsFolder() {
    const parent = await ensureFolder(), id = S.get("partsFolderId", null);
    if (id && S.get("partsFor", "") === parent) {
      const r = await api("GET", `https://www.googleapis.com/drive/v3/files/${id}?fields=id,trashed`);
      if (r.ok && !(await r.json()).trashed) return id;
    }
    const q = `name = 'Parts' and '${parent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const r = await api("GET", "https://www.googleapis.com/drive/v3/files?spaces=drive&pageSize=10&fields=files(id,name)&q=" + encodeURIComponent(q));
    if (!r.ok) throw new Error(await why(r, "parts folder lookup"));
    let fid = ((await r.json()).files || [])[0]; fid = fid && fid.id;
    if (!fid) {
      const c = await api("POST", "https://www.googleapis.com/drive/v3/files?fields=id", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        name: "Parts", mimeType: "application/vnd.google-apps.folder", parents: [parent],
        description: "Long recordings cut into pieces under 9 MB for processing. The full recordings are in the folder above." }) });
      if (!c.ok) throw new Error(await why(c, "parts folder create"));
      fid = (await c.json()).id;
    }
    S.set("partsFolderId", fid); S.set("partsFor", parent);
    return fid;
  }
  const partName = (m, i, n) => `${m.name} · part ${i + 1} of ${n}${extFor(m.mime)}`;
  async function uploadParts(m, blob, show) {
    if (!m.parts) {
      const buf = await blob.arrayBuffer(), plan = splitPlan(buf, PART_LIMIT);
      if (!plan) { m.partsSkipped = "not a fragmented MP4"; return uploaded(m); }
      m.parts = { n: plan.ranges.length, header: plan.header, ranges: plan.ranges, sha256: hex(await crypto.subtle.digest("SHA-256", buf)), ids: [], up: {} };
      await DB.putRec(m);
    }
    const P = m.parts, mime = baseMime(m.mime);
    const sizes = P.ranges.map(([a, b]) => P.header + b - a), all = sizes.reduce((x, y) => x + y, 0);
    for (let i = P.ids.length; i < P.n; i++) {
      const [a, b] = P.ranges[i], before = sizes.slice(0, i).reduce((x, y) => x + y, 0);
      const piece = new Blob([blob.slice(0, P.header), blob.slice(a, b)], { type: mime });
      const j = await resumable(m, P.up, piece, async () => ({
        name: partName(m, i, P.n), parents: [await ensurePartsFolder()], mimeType: mime,
        description: `Part ${i + 1} of ${P.n} of “${m.name}”${m.driveId ? ` (Drive file ${m.driveId})` : ""}. Each part plays on its own. The original is part 1 followed by each later part without its first ${P.header} bytes. SHA-256 of the original: ${P.sha256}`,
        appProperties: { app: "voice-capture", recId: m.id, partOf: m.driveId || "", part: String(i + 1), parts: String(P.n), headerBytes: String(P.header), sha256: P.sha256 },
      }), (k) => show((before + k) / all));
      P.ids.push(j.id || ""); P.up = {}; await DB.putRec(m);
    }
    return uploaded(m);
  }
  async function uploaded(m) {
    m.status = "uploaded"; m.uploadedAt = Date.now();
    ["up", "lastError", "tries", "retryAt"].forEach((k) => delete m[k]);
    if (m.parts) delete m.parts.up;
    await DB.putRec(m); delete progress[m.id];
  }
  const Queue = {
    running: false, needAuth: false, timer: 0,
    async kick() {
      if (this.running || cur) return;
      this.running = true;
      try {
        const waiting = (await DB.allRecs()).filter((m) => m.status === "saved" || m.status === "parts").sort((a, b) => a.startedAt - b.startedAt);
        if (!waiting.length) { this.needAuth = false; return; }
        if (!navigator.onLine) return;
        if (!Auth.token()) { this.needAuth = true; maybeSilentSignIn(); return; }
        this.needAuth = false;
        if (!S.get("email", "")) await fetchEmail();
        for (const m of waiting) {
          if (cur) break;
          if (m.retryAt && m.retryAt > Date.now()) continue;
          progress[m.id] = progress[m.id] || 0; render();
          try { await uploadOne(m); }
          catch (e) {
            delete progress[m.id];
            if (e instanceof AuthError) { this.needAuth = true; maybeSilentSignIn(); break; }
            m.tries = (m.tries || 0) + 1; m.lastError = String(e && e.message || e); m.retryAt = Date.now() + Math.min(300000, 15000 * m.tries);
            await DB.putRec(m);
          }
          render();
        }
      } finally { this.running = false; render(); }
    },
  };
  function maybeSilentSignIn() {
    // one quiet round-trip to Google to renew the 1-hour access token; never while recording; at most every 10 minutes
    if (cur || logBusy() || document.visibilityState !== "visible" || !conf().clientId || !S.get("email", "")) return;
    const last = S.get("silentAt", 0); if (Date.now() - last < 600000) return;
    S.set("silentAt", Date.now()); Auth.signIn(true);
  }
  setInterval(() => { if (document.visibilityState === "visible") Queue.kick(); }, 20000);
  window.addEventListener("online", () => Queue.kick());

  // ---------------------------------------------------------------- housekeeping: free phone space for recordings already in Drive
  async function cleanup() {
    const days = conf().keepDays; if (days < 0) return;
    for (const m of await DB.allRecs()) if (m.status === "uploaded" && !m.audioGone && Date.now() - (m.uploadedAt || 0) > days * 864e5) { await DB.dropAudio(m.id); m.audioGone = true; await DB.putRec(m); }
  }

  // ---------------------------------------------------------------- UI
  async function render() {
    const recording = !!cur;
    document.body.classList.toggle("recording", recording);
    $("rec").setAttribute("aria-label", recording ? "Stop and save" : "Start recording");
    const t = $("timer");
    if (!recording) { t.className = "timer idle"; t.textContent = "tap to record"; }
    else t.className = "timer";
    const signed = !!Auth.token(), email = S.get("email", "");
    const acctSay = signed ? `Connected${email ? " as " + email : ""}.` : email ? "Sign-in needed; tap to sign in again." : "Not connected; tap to connect.";
    $("acct").className = "tile acct " + (signed ? "ok" : email ? "warn" : "off"); $("acct").setAttribute("data-tip", "Google Drive\n\n" + acctSay); $("acct").setAttribute("aria-label", "Google Drive: " + acctSay);
    const recs = (await DB.allRecs()).filter((m) => m.status !== "recording").sort((a, b) => b.startedAt - a.startedAt);
    const waiting = recs.filter((m) => m.status === "saved" || m.status === "parts").length, onlyParts = waiting && !recs.some((m) => m.status === "saved");
    if (!recording) {
      $("sub").textContent = onlyParts && !Queue.needAuth && navigator.onLine ? `In “${conf().folderName}” · sending pieces for processing` : waiting ? (Queue.needAuth ? `${waiting} waiting · sign in to Google to upload` : !navigator.onLine ? `${waiting} waiting · will upload when back online` : `${waiting} uploading to “${conf().folderName}”`)
        : recs.length ? `Everything is in “${conf().folderName}”.` : "Recordings are kept on this phone until they reach Google Drive.";
    }
    $("syncBtn").hidden = !waiting || recording;
    $("syncBtn").textContent = Queue.needAuth ? "sign in to upload" : "upload now";
    const list = $("list");
    if (list.querySelector(".item.editing")) return;  // a name being typed is never redrawn away
    if (!recs.length) { list.innerHTML = `<div class="empty">no recordings yet.</div>`; return; }
    list.innerHTML = byDay(recs.slice(0, 60).map((m) => {
      const up = m.status === "uploaded", parts = m.status === "parts", busy = progress[m.id] != null, P = m.parts;
      const st = up ? badge("b-up", "in drive", `In Drive\n\nIn “${conf().folderName}”. The phone keeps a copy for ${conf().keepDays < 0 ? "good" : conf().keepDays + " day" + (conf().keepDays === 1 ? "" : "s")}.`)
        : busy ? badge("b-go", parts ? "sending parts" : "uploading", "Uploading\n\nOn its way to Google Drive.")
        : m.lastError ? badge("b-err", "will retry", "Will retry\n\n" + m.lastError)
        : badge("b-wait", parts ? "parts waiting" : "on phone", parts ? "Parts waiting\n\nThe recording is in Drive; its pieces for Claude follow." : "On the phone\n\nUploads when Drive is reachable.");
      const partsNote = parts && P ? `part ${Math.min(P.ids.length + 1, P.n)} of ${P.n}` : parts ? "splitting into parts" : up && P ? `${P.n} parts` : "";
      const notes = [fmtSize(m.size), m.recovered ? "recovered" : "", partsNote].filter(Boolean).map(esc).join(" · ");
      const html = `<div class="item${busy ? " busy" : ""}" data-id="${m.id}"><span class="tm">${clock(m.startedAt)}</span><div class="mid">
        <div class="top"><div class="name">${esc(m.name)}</div><span class="dur">${fmtDur(m.duration)}</span></div>
        <div class="meta">${st}<span>${notes}</span></div>
        <div class="bar ds-bar${busy ? " on" : ""}"><i style="width:${Math.round((progress[m.id] || 0) * 100)}%"></i></div>
        <div class="acts">${m.audioGone ? "" : `<button class="tile" type="button" data-a="play">play</button>`}<button class="tile" type="button" data-a="rename">rename</button>${(up || parts) && m.driveId ? `<a class="tile" href="https://drive.google.com/file/d/${m.driveId}/view" target="_blank" rel="noopener">drive</a>` : ""}<button class="tile" type="button" data-a="delete" data-tip="${up || parts ? "Remove from the phone\n\nThe copy in Drive stays." : "Delete\n\nThis recording has not reached Drive; it is lost for good."}">${up || parts ? "remove" : "delete"}</button></div></div></div>`;
      return { t: m.startedAt, html };
    }));
  }
  function paintProgress(id) { const el = document.querySelector(`.item[data-id="${id}"] .bar i`); if (el) el.style.width = Math.round((progress[id] || 0) * 100) + "%"; }
  $("list").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const id = b.closest(".item").dataset.id, m = await DB.getRec(id); if (!m) return;
    if (b.dataset.a === "play") {
      const item = b.closest(".item"); let a = item.querySelector("audio");
      if (!a) { a = document.createElement("audio"); a.controls = true; a.src = URL.createObjectURL(await assemble(m)); item.appendChild(a); }
      a.play().catch(() => {});
    } else if (b.dataset.a === "rename") {
      const name = await renameInPlace(b.closest(".item"), m.name); if (!name || name === m.name) { render(); return; }
      m.name = name; await DB.putRec(m);
      if (m.driveId) {
        const named = [[m.driveId, m.name + extFor(m.mime)]].concat(((m.parts && m.parts.ids) || []).map((pid, i) => [pid, partName(m, i, m.parts.n)]));
        try { for (const [fid, nm] of named) if (fid) await api("PATCH", `https://www.googleapis.com/drive/v3/files/${fid}?fields=id`, { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nm }) }); }
        catch (x) { notice("Renamed on the phone; the Drive name didn't update (sign in and rename again)."); }
      }
      render();
    } else if (b.dataset.a === "delete") {
      // confirmed in place: the first tap asks, the second removes (no dialog)
      UI.sure(b, async () => {
        if (m.status === "uploaded") { await DB.dropAudio(m.id); await DB.remove(m.id); } else await DB.remove(m.id);
        render();
      }, m.status === "saved" ? "not in drive · tap again" : m.status === "parts" ? "pieces pending · tap again" : "sure? tap again");
    }
  });
  /* a name typed where it stands: enter keeps it, esc or a tap elsewhere leaves it as it was */
  function renameInPlace(item, name) {
    return new Promise((res) => {
      const el = item.querySelector(".name"), inp = document.createElement("input"); inp.className = "name"; inp.value = name; inp.setAttribute("aria-label", "Name this recording");
      inp.setAttribute("autocapitalize", "sentences"); item.classList.add("editing"); el.replaceWith(inp); inp.focus(); inp.select();
      let done = false; const end = (v) => { if (done) return; done = true; item.classList.remove("editing"); res(v); };
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); end(inp.value.replace(/\s+/g, " ").trim()); } else if (e.key === "Escape") { e.preventDefault(); end(null); } });
      inp.addEventListener("blur", () => end(null));
    });
  }
  $("rec").addEventListener("click", () => (cur ? stopRecording("stopped") : startRecording()));
  $("syncBtn").addEventListener("click", () => { if (Queue.needAuth) Auth.signIn(false); else { recsClearRetry().then(() => Queue.kick()); } });
  async function recsClearRetry() { for (const m of await DB.allRecs()) if ((m.status === "saved" || m.status === "parts") && m.retryAt) { m.retryAt = 0; await DB.putRec(m); } }
  $("acct").addEventListener("click", () => openSettings());
  $("gear").addEventListener("click", () => openSettings());
  UI.sheet($("sheet"), { bg: $("sheetBg"), close: closeSheet });
  if (window.Arzaghi) Arzaghi.tips(document);
  window.addEventListener("beforeunload", (e) => { if (cur) { e.preventDefault(); e.returnValue = ""; } });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (cur) {
      Awake.on();
      const tr = cur.stream.getAudioTracks()[0];
      if (cur.mr.state === "inactive" || (tr && tr.readyState === "ended")) stopRecording("interrupted");
    } else Queue.kick();
  });

  // ---------------------------------------------------------------- settings sheet
  function closeSheet() { $("sheet").classList.remove("on"); $("sheetBg").classList.remove("on"); }
  function seg(key, opts, value) { return `<div class="seg" data-k="${key}">${opts.map(([v, l]) => `<button data-v="${esc(JSON.stringify(v))}" class="${JSON.stringify(v) === JSON.stringify(value) ? "on" : ""}">${l}</button>`).join("")}</div>`; }
  async function openSettings() {
    const c = conf(), signed = !!Auth.token(), email = S.get("email", "");
    let storage = "";
    try { const e = await navigator.storage.estimate(); storage = `Using ${fmtSize(e.usage || 0)} of this phone's storage for recordings.`; } catch (e) {}
    $("sheetBody").innerHTML = `<h3>Settings</h3>
      <h2>style</h2><div id="sStyle"></div>
        <div class="field"><div class="help">For this device. Captions keep their own look.</div></div>
      <h2>drive</h2>
      <div class="field"><div class="help" style="margin:0 0 4px">${signed ? `Connected${email ? " as " + esc(email) : ""}.` : email ? `Signed out of ${esc(email)} (sign-ins last an hour; the app renews them quietly).` : "Not connected."}</div>
        <button class="btn ${signed ? "" : "primary"}" id="sAuth" type="button">${signed ? "disconnect" : "connect Google Drive"}</button></div>
      <div class="field"><label for="sFolder">folder</label><input type="text" id="sFolder" value="${esc(c.folderName)}" autocapitalize="words">
        <div class="help">Created in Drive the first time something uploads.</div></div>
      <h2>recording</h2>
      <div class="field"><label>start when the app opens</label>${seg("autoStart", [[false, "off"], [true, "on"]], c.autoStart)}
        <div class="help">One tap on the Home Screen icon starts a recording.</div></div>
      <div class="field"><label>screen on while recording</label>${seg("keepAwake", [[true, "on"], [false, "off"]], c.keepAwake)}
        <div class="help">iPhone pauses web apps when the screen locks, which would stop the recording.</div></div>
      <div class="field"><label>microphone</label>${seg("processing", [["raw", "raw"], ["voice", "voice processing"]], c.processing)}
        <div class="help">Raw keeps the full sound for later clean-up; voice processing applies the phone's call-style noise and echo reduction.</div></div>
      <div class="field"><label>quality</label>${seg("quality", [["standard", "standard"], ["compact", "smaller files"]], c.quality)}</div>
      <div class="field"><label>keep on the phone after upload</label>${seg("keepDays", [[1, "1 day"], [7, "7 days"], [30, "30 days"], [-1, "always"]], c.keepDays)}</div>
      <div class="field"><label for="sCid">Google client ID</label><input type="text" id="sCid" value="${esc(c.clientId)}" placeholder="….apps.googleusercontent.com" autocapitalize="off" autocorrect="off" spellcheck="false"></div>
      <button class="btn primary" id="sDone" type="button">done</button>
      <div class="small">${esc(storage)} Recordings are written to the phone every few seconds while recording, so a crash or a closed app loses at most the last few seconds.</div>`;
    if (window.Arzaghi) Arzaghi.picker($("sStyle"));
    $("sheet").classList.add("on"); $("sheetBg").classList.add("on");
    $("sheetBody").querySelectorAll(".seg").forEach((g) => g.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      S.set(g.dataset.k, JSON.parse(b.dataset.v)); g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    }));
    const save = () => {
      const f = $("sFolder").value.trim(); if (f && f !== c.folderName) { S.set("folderName", f); S.del("folderId"); }
      const id = $("sCid").value.trim(); if (id !== c.clientId) S.set("clientId", id);
    };
    $("sAuth").onclick = () => { save(); if (signed) { Auth.signOut(); openSettings(); } else Auth.signIn(false); };
    $("sDone").onclick = () => { save(); closeSheet(); render(); Queue.kick(); };
  }


  // ---------------------------------------------------------------- Library: recordings in Drive, with the captions and notes Claude prepares
  // Claude writes "Captions/<audio id>.captions.json" (+ .mp4/.srt when rendered) and a summary of each one in "Captions/library.json"
  // (older runs put the summary in each file's Drive description instead; the newer of the two wins);
  // the studio writes "Studio/<audio id>.edits.json" (look, word corrections, render request).
  const D = window.VCDrive;
  let curTab = "record";
  function showTab(t) {
    curTab = t; S.set("tab", t);
    document.querySelectorAll("#tabs button").forEach((b) => { b.classList.toggle("on", b.dataset.t === t); b.setAttribute("aria-pressed", String(b.dataset.t === t)); });
    ["record", "library", "log"].forEach((x) => $("tab-" + x).classList.toggle("on", x === t));
    history.replaceState(null, "", APP_URL + location.search + (t === "library" ? "#library" : t === "log" ? "#log" : ""));
    document.body.classList.toggle("logon", t === "log");
    if (t === "library") Lib.load();
    if (t === "log") logOpen();
  }
  // LOG lives in its own page (log/), loaded the first time its tab opens and kept as tall as the window below the tabs
  function logOpen() {
    const f = $("logf"); if (!f.src) f.src = f.dataset.src;
    logFit(); f.focus();
  }
  function logFit() { const f = $("logf"); if (curTab !== "log") return; const top = f.getBoundingClientRect().top + scrollY; document.body.style.setProperty("--logh", Math.max(320, innerHeight - top) + "px"); }
  addEventListener("resize", logFit);
  // while LOG is being typed into, a sign-in round trip waits for a pause of 30 s, and the words not yet saved are kept first
  function logBusy() { if (curTab !== "log") return false; try { const w = $("logf").contentWindow; if (!w || !w.__log) return false; if (w.__log.idle() < 30000) return true; w.__log.flush(); } catch (e) {} return false; };
  $("tabs").addEventListener("click", (e) => { const b = e.target.closest("button[data-t]"); if (b) showTab(b.dataset.t); });
  // ---------------------------------------------------------------- large recordings for Claude: a recording over 9 MB that
  // didn't come from the recorder (a Voice Memos import, say) is copied into byte pieces in "Parts". Joined in order they are the
  // original, checked by SHA-256 (tools/join_parts.py). Parts already in Drive are kept, so an interrupted run carries on.
  async function uploadPiece(meta, blob) {
    const bound = "vc" + Math.random().toString(36).slice(2);
    const body = new Blob([`--${bound}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bound}\r\nContent-Type: ${blob.type || "application/octet-stream"}\r\n\r\n`, blob, `\r\n--${bound}--`]);
    const r = await api("POST", "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { headers: { "Content-Type": `multipart/related; boundary=${bound}` }, body });
    if (!r.ok) throw new Error(await why(r, "part upload"));
    return r.json();
  }
  // A WAV (a field recorder, say) is uncompressed: often hundreds of MB, too much for a phone to hold and dozens of pieces for
  // Claude. It is read from Drive in ranges and turned into a 16 kHz mono WAV, which is all transcription needs and about a
  // sixth of the size; the pieces are of that copy. The original stays in Drive untouched.
  const WAV_RATE = 16000, WAV_READ = CFG.wavRead || 8 * 1024 * 1024;
  const isWav = (f) => /\.wav$/i.test(f.name || "") || /audio\/(x-)?wav|audio\/wave/i.test(f.mimeType || "");
  async function getRange(id, a, b) {  // bytes a..b-1 of a Drive file
    const r = await api("GET", `https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Range: `bytes=${a}-${b - 1}` } });
    if (!r.ok) throw new Error(await why(r, "download"));
    const buf = await r.arrayBuffer();
    if (r.status === 200 && buf.byteLength > b - a) return buf.slice(a, b);  // a server that ignores Range sends the whole file
    return buf;
  }
  async function wavLayout(f) {  // the fmt chunk and where the samples are; other chunks (bext, iXML, ...) are skipped
    const size = +f.size; let off = 12, fmt = null;
    const head = new DataView(await getRange(f.id, 0, 12));
    const tag = (dv, o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
    if (tag(head, 0) !== "RIFF" || tag(head, 8) !== "WAVE") throw new Error("not a RIFF WAVE file");
    while (off + 8 <= size) {
      const ch = new DataView(await getRange(f.id, off, Math.min(size, off + 48)));
      const id = tag(ch, 0), len = ch.getUint32(4, true);
      if (id === "fmt ") {
        let code = ch.getUint16(8, true);
        const bits = ch.getUint16(22, true);
        if (code === 0xfffe && len >= 40) code = ch.getUint16(32, true);  // WAVE_FORMAT_EXTENSIBLE: the subformat's first two bytes
        fmt = { code, channels: ch.getUint16(10, true), rate: ch.getUint32(12, true), align: ch.getUint16(20, true), bits };
      } else if (id === "data") {
        if (!fmt) throw new Error("WAV data before its format");
        if (!(fmt.code === 1 && [8, 16, 24, 32].includes(fmt.bits)) && !(fmt.code === 3 && [32, 64].includes(fmt.bits)))
          throw new Error(`WAV sample format ${fmt.code}/${fmt.bits}-bit isn't supported`);
        const bytes = Math.min(len, size - off - 8);  // some recorders leave the length unset (0 or 0xFFFFFFFF) while recording
        return Object.assign(fmt, { start: off + 8, frames: Math.floor((len && len !== 0xffffffff ? bytes : size - off - 8) / fmt.align) });
      }
      off += 8 + len + (len & 1);
    }
    throw new Error("no audio data in the WAV");
  }
  function toMono(buf, L) {  // interleaved samples -> one float channel, the channels averaged
    const dv = new DataView(buf), n = Math.floor(buf.byteLength / L.align), out = new Float32Array(n);
    const C = L.channels, B = L.bits / 8, g = 1 / C;
    for (let i = 0, o = 0; i < n; i++) {
      let s = 0;
      for (let c = 0; c < C; c++, o += B) {
        if (L.code === 3) s += B === 4 ? dv.getFloat32(o, true) : dv.getFloat64(o, true);
        else if (B === 2) s += dv.getInt16(o, true) / 32768;
        else if (B === 3) s += ((dv.getUint8(o) | (dv.getUint8(o + 1) << 8) | (dv.getUint8(o + 2) << 16)) << 8 >> 8) / 8388608;
        else if (B === 4) s += dv.getInt32(o, true) / 2147483648;
        else s += (dv.getUint8(o) - 128) / 128;
      }
      out[i] = s * g;
    }
    return out;
  }
  async function wavTo16k(f, say) {  // the whole recording as a 16 kHz mono 16-bit WAV (bytes)
    const L = await wavLayout(f), r = L.rate / WAV_RATE;
    const N = Math.max(0, Math.floor((L.frames - 1) / r) + 1);
    // windowed-sinc low-pass at 7.2 kHz (below the new Nyquist), tabulated at 1/RES of an input sample
    const fc = Math.min(0.5, 0.45 / r), W = Math.ceil(8 / (2 * fc)), RES = 64, tab = new Float32Array(W * RES + 2);
    for (let j = 0; j < tab.length; j++) {
      const d = j / RES, x = 2 * fc * d;
      tab[j] = d > W ? 0 : 2 * fc * (x ? Math.sin(Math.PI * x) / (Math.PI * x) : 1) * 0.5 * (1 + Math.cos(Math.PI * d / W));
    }
    const out = new Uint8Array(44 + N * 2), dv = new DataView(out.buffer);
    const put = (o, t) => { for (let i = 0; i < 4; i++) dv.setUint8(o + i, t.charCodeAt(i)); };
    put(0, "RIFF"); dv.setUint32(4, 36 + N * 2, true); put(8, "WAVE"); put(12, "fmt "); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, WAV_RATE, true); dv.setUint32(28, WAV_RATE * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); put(36, "data"); dv.setUint32(40, N * 2, true);
    const pcm = new Int16Array(out.buffer, 44, N);
    const step = Math.max(L.align, Math.floor(WAV_READ / L.align) * L.align), total = L.frames * L.align;
    let buf = new Float32Array(0), base = 0, n = 0;
    for (let got = 0; n < N;) {
      const last = got >= total;
      if (!last) {
        const chunk = toMono(await getRange(f.id, L.start + got, L.start + Math.min(total, got + step)), L);
        got = Math.min(total, got + step);
        const nb = new Float32Array(buf.length + chunk.length); nb.set(buf); nb.set(chunk, buf.length); buf = nb;
        say(`converting ${Math.round(100 * got / total)}%`);
      }
      const have = base + buf.length, done = got >= total;
      for (; n < N; n++) {
        const x = n * r, hi = Math.floor(x + W);
        if (hi >= have && !done) break;
        let s = 0, ws = 0;
        for (let k = Math.max(0, Math.ceil(x - W)), e = Math.min(hi, L.frames - 1); k <= e; k++) {
          const w = tab[Math.round(Math.abs(k - x) * RES)]; s += w * buf[k - base]; ws += w;
        }
        const v = ws ? s / ws : 0;
        pcm[n] = v >= 1 ? 32767 : v <= -1 ? -32768 : Math.round(v * 32767);
      }
      const drop = Math.max(0, Math.floor(n * r - W) - 1 - base);
      if (drop) { buf = buf.slice(drop); base += drop; }
      if (last && n < N) throw new Error("WAV conversion stopped short");
    }
    return out;
  }
  async function splitForClaude(f, show) {
    let bytes, wav = isWav(f) && +f.size > PART_LIMIT;
    if (wav) bytes = await wavTo16k(f, (t) => show(-1, 0, t));
    else {
      const r = await api("GET", `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`);
      if (!r.ok) throw new Error(await why(r, "download"));
      bytes = new Uint8Array(await r.arrayBuffer());
    }
    const sha = hex(await crypto.subtle.digest("SHA-256", bytes));
    const n = Math.ceil(bytes.length / PART_LIMIT), size = Math.ceil(bytes.length / n), folder = await ensurePartsFolder();
    const have = new Set((await D.list(`'${folder}' in parents and appProperties has { key='partOf' and value='${f.id}' } and trashed = false`, "id,appProperties"))
      .filter((x) => x.appProperties && x.appProperties.sha256 === sha && +x.appProperties.parts === n).map((x) => x.appProperties.part));
    const base = f.name.replace(/\.[^.]+$/, "");
    for (let i = 0; i < n; i++) {
      show(i, n);
      if (have.has(String(i + 1))) continue;
      await uploadPiece({
        name: `${base} · part ${i + 1} of ${n}.bin`, parents: [folder], mimeType: "application/octet-stream",
        description: (wav
          ? `Byte part ${i + 1} of ${n} of a 16 kHz mono WAV copy of “${f.name}” (Drive file ${f.id}), made for transcription. The copy is the parts joined in order, byte for byte. SHA-256 of the copy: `
          : `Byte part ${i + 1} of ${n} of “${f.name}” (Drive file ${f.id}). The original is the parts joined in order, byte for byte. SHA-256 of the original: `) + sha,
        appProperties: Object.assign({ app: "voice-capture", partOf: f.id, part: String(i + 1), parts: String(n), headerBytes: "0", bytes: "1", sha256: sha }, wav ? { copy: "wav16k" } : {}),
      }, new Blob([bytes.subarray(i * size, (i + 1) * size)], { type: "application/octet-stream" }));
    }
  }
  const Lib = {
    splitting: false,
    async split(only) {  // every recording that is too large, or just the one with Drive id `only`
      if (this.splitting) return; this.splitting = true;
      const list = (this.big || []).filter((f) => !only || f.id === only), el = () => $("bigProgress");
      document.querySelectorAll("[data-lib=split], [data-lib=prep]").forEach((b) => b.remove());
      try {
        for (let k = 0; k < list.length; k++) {
          const f = list[k], name = f.name.replace(/\.[^.]+$/, "");
          await splitForClaude(f, (i, n, t) => { if (el()) el().textContent = `${k + 1} of ${list.length} · “${name}” · ${t || `piece ${i + 1} of ${n}`}`; });
        }
        this.splitting = false; await this.load();
        notice(`Ready. Say “process my voice notes” in Claude to transcribe ${list.length > 1 ? "them" : "it"}.`);
      } catch (e) {
        this.splitting = false;
        if (el()) el().textContent = "Stopped: " + (e.message || e) + ". Tap again to carry on; finished pieces are kept.";
        const card = $("bigCard"); if (card && !card.querySelector("[data-lib=split]")) card.insertAdjacentHTML("beforeend", `<button class="btn primary" data-lib="split"${only ? ` data-only="${esc(only)}"` : ""}>carry on</button>`);
      }
    },
    loading: false,
    card(html, btn, act) { return `<div class="lib-card">${html}${btn ? `<button class="btn primary" type="button" data-lib="${act}">${btn}</button>` : ""}</div>`; },
    async load() {
      const host = $("libBody");
      if (!Auth.token()) { host.innerHTML = this.card(S.get("email", "") ? "<b>Signed out</b>Google sign-in has expired." : "<b>Not connected</b>Connect Google Drive to see the recordings and their captions.", "connect Google Drive", "connect"); return; }
      if (!D.canRead()) {
        host.innerHTML = this.card(`<b>One more permission</b>To show the captions Claude prepares, the app needs to read Drive files it did not create itself. Google will ask to let Voice capture “see and download all your Google Drive files”. The app only reads the “${esc(conf().folderName)}” folder.`, "allow read access", "connect");
        return;
      }
      if (this.loading) return; this.loading = true;
      if (!host.querySelector(".item")) host.innerHTML = `<div class="empty">loading…</div>`;
      try {
        const inbox = await ensureFolder();
        // recordings can sit in the inbox or in a folder of his inside it (not the app's and Claude's own folders)
        const subs = (await D.list(`'${inbox}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`, "id,name"))
          .filter((f) => !Lib.OWN.includes(f.name));
        const where = [inbox, ...subs.map((f) => f.id)].map((id) => `'${id}' in parents`).join(" or ");
        const [audio, cap, studio, parts] = await Promise.all([
          D.list(`(${where}) and mimeType contains 'audio/' and trashed = false`, "id,name,createdTime,size,appProperties", "createdTime desc"),
          D.findFolder("Captions", inbox), D.findFolder("Studio", inbox), D.findFolder("Parts", inbox)]);
        this.parted = {};  // Drive id -> number of parts already in Parts, when the set is complete
        if (parts) {
          const got = {};
          for (const f of await D.list(`'${parts}' in parents and trashed = false`, "id,name,appProperties")) {
            const ap = f.appProperties || {}; if (!ap.partOf) continue;
            (got[ap.partOf] = got[ap.partOf] || { n: +ap.parts, have: new Set() }).have.add(ap.part);
          }
          for (const [id, g] of Object.entries(got)) if (g.have.size >= g.n) this.parted[id] = g.n;
        }
        const [capFiles, edFiles] = await Promise.all([
          cap ? D.list(`'${cap}' in parents and trashed = false`, "id,name,modifiedTime,description") : [],
          studio ? D.list(`'${studio}' in parents and trashed = false`, "id,name,modifiedTime,description") : []]);
        const byId = (files, ext) => { const m = {}; for (const f of files) { const k = f.name.endsWith(ext) ? f.name.slice(0, -ext.length) : null; if (k && !m[k]) m[k] = f; } return m; };
        const caps = byId(capFiles, ".captions.json"), eds = byId(edFiles, ".edits.json");
        // his own names for recordings (Studio/names.json, written here); they win over Claude's titles in the app
        this.studio = studio; const nf = edFiles.find((f) => f.name === "names.json"); this.namesId = nf ? nf.id : null;
        if (nf) { try { this.names = (await D.getJson(nf.id)).items || {}; } catch (e) {} }
        // the recordings he has marked posted (Studio/posted.json, written here): out of the list unless asked for
        const pf = edFiles.find((f) => f.name === "posted.json"); this.postedId = pf ? pf.id : null;
        if (pf) { try { this.posted = (await D.getJson(pf.id)).items || {}; } catch (e) {} }
        const lf = capFiles.find((f) => f.name === "library.json");
        let lib = {};
        if (lf) { try { lib = (await D.getJson(lf.id)).items || {}; } catch (e) {} }
        this.lib = lib;
        this.last = [audio, caps, eds]; this.render(audio, caps, eds);
      } catch (e) {
        host.innerHTML = this.card("<b>Drive did not answer</b>" + esc(e.message || String(e)), e instanceof D.AuthError || e instanceof AuthError ? "sign in again" : "try again", e instanceof D.AuthError || e instanceof AuthError ? "connect" : "retry");
      } finally { this.loading = false; }
    },
    lib: {},
    names: {},
    namesId: null,
    posted: {},
    postedId: null,
    last: null,
    /* show: what is still to post (the default), only what is marked posted, or everything */
    SHOWS: [["open", "to post", "Everything not marked posted."], ["posted", "posted", "Only the recordings marked posted."], ["all", "all", "Every recording, posted or not."]],
    showBy() { const v = S.get("libShow", "open"); return this.SHOWS.some((x) => x[0] === v) ? v : "open"; },
    showBar(n) { const v = this.showBy(); return `<div class="lsort" role="group" aria-label="Show"><span class="k">show</span>${this.SHOWS.map(([k, l, tip]) => `<button class="tile" type="button" data-show="${k}" aria-pressed="${k === v}" data-tip="${esc(l)}&#10;&#10;${esc(tip)}">${l}${k === "posted" && n ? ` <span class="n">${n}</span>` : ""}</button>`).join("")}</div>`; },
    /* mark or unmark a recording posted; the row leaves the list it no longer belongs to, and the notice can take it back */
    async setPosted(id, on, quiet) {
      if (on) this.posted[id] = { at: Date.now() }; else delete this.posted[id];
      const it = document.querySelector(`#libBody .item[data-aid="${CSS.escape(id)}"]`), show = this.showBy(), leaves = it && show !== "all" && (show === "posted") !== on;
      const redraw = () => { if (this.last) this.render(...this.last); };
      if (leaves && window.UI && UI.leave) UI.leave(it, redraw); else redraw();
      if (!quiet) { const name = it ? (it.querySelector(".name") || {}).textContent || "" : "";
        notice(on ? `Marked “${name}” posted.${show === "open" ? " It is under show › posted." : ""}` : `“${name}” is back among the recordings to post.`, "undo", () => this.setPosted(id, !on, true)); }
      try {
        const inbox = await ensureFolder(); this.studio = this.studio || (await D.ensureSub(inbox, "Studio", "The caption studio's saved looks, word corrections and render requests. Claude reads these."));
        const r = await D.saveJson(this.studio, "posted.json", { v: 1, items: this.posted }, this.postedId, JSON.stringify({ n: Object.keys(this.posted).length })); this.postedId = r.id;
      } catch (e) { notice("Couldn't save the posted mark to Drive: " + (e.message || e)); }
    },
    studio: null,
    parted: {},
    /* sort: by date (grouped by day), by when it was last worked on in the studio, by how much was edited, by length, or by theme
       (grouped by each recording's main theme). A tap on the chosen sort turns its order round; the arrow on it says which way (kept per sort). */
    SORTS: [["date", "date", "Newest first, by day."], ["recent", "recent", "Last worked on first: the latest saved edit in the studio, or the day it was recorded."], ["edits", "edits", "Most edited first: corrections, moved words, cuts, stretches, marks and themes."], ["length", "length", "Longest first."], ["theme", "theme", "Grouped by each recording's main theme."]],
    sortBy() { const v = S.get("libSort", "date"); return this.SORTS.some((x) => x[0] === v) ? v : "date"; },
    sortBar() { const v = this.sortBy(), up = this.asc(v); return `<div class="lsort" role="group" aria-label="Sort by"><span class="k">sort</span>${this.SORTS.map(([k, l, tip]) => `<button class="tile" type="button" data-sort="${k}" aria-pressed="${k === v}"${k === v ? ` data-dir="${up ? "asc" : "desc"}" aria-label="${esc(l)}, ${up ? "order turned round" : "usual order"}"` : ""} data-tip="${esc(l)}&#10;&#10;${esc(tip)}${k === v ? ` A tap turns the order round${up ? " (turned round now)" : ""}.` : ""}">${l}${k === v ? `<span class="ar" aria-hidden="true">${up ? "↑" : "↓"}</span>` : ""}</button>`).join("")}</div>`; },
    /* each sort's direction: "desc" is its usual order (newest, most, longest first), "asc" the other way round */
    dirs() { const d = S.get("libDir", {}); return d && typeof d === "object" ? d : {}; },
    asc(k) { return this.dirs()[k || this.sortBy()] === "asc"; },
    turn(k) { const d = this.dirs(); if (d[k] === "asc") delete d[k]; else d[k] = "asc"; S.set("libDir", d); },
    group(rows) {
      const v = this.sortBy(), up = this.asc(v), sg = up ? -1 : 1;
      if (v === "date") return byDay(rows.slice().sort((a, b) => sg * (b.t - a.t)));
      if (v === "theme") {
        const g = new Map(); rows.slice().sort((a, b) => b.t - a.t).forEach((r) => { const k = r.th ? r.th[0] : ""; if (!g.has(k)) g.set(k, { th: r.th, rows: [] }); g.get(k).rows.push(r.html); });
        const ks = [...g.keys()].sort((a, b) => (!a) - (!b) || sg * (g.get(b).rows.length - g.get(a).rows.length) || a.localeCompare(b));
        return `<div class="days">${ks.map((k) => `<div class="day"><div class="dayhd"${k ? ` style="--c:${notionCol(g.get(k).th[1])}"` : ""}>${k ? esc(k) : "no theme yet"}</div><div class="rows">${g.get(k).rows.join("")}</div></div>`).join("")}</div>`;
      }
      const key = v === "edits" ? (r) => r.ed : v === "recent" ? (r) => r.at : (r) => r.dur;
      const ls = rows.slice().sort((a, b) => sg * (key(b) - key(a)) || b.t - a.t);
      const hd = { edits: ["most edited first", "least edited first"], recent: ["last worked on first", "longest untouched first"], length: ["longest first", "shortest first"] }[v][up ? 1 : 0];
      return `<div class="days"><div class="day"><div class="dayhd">${hd}</div><div class="rows">${ls.map((r) => r.html).join("")}</div></div></div>`;
    },
    /* rename: the name turns into a field in place; enter keeps it, esc leaves it */
    rename(it) {
      if (!it || it.classList.contains("editing")) return; const nm = it.querySelector(".name"), id = it.dataset.aid, old = nm.textContent;
      it.classList.add("editing"); const inp = document.createElement("input"); inp.className = "name"; inp.value = old; inp.setAttribute("aria-label", "Name"); inp.maxLength = 140;
      nm.replaceWith(inp); inp.focus(); inp.select();
      let done = false; const end = async (keep) => { if (done) return; done = true; const v = inp.value.replace(/\s+/g, " ").trim(); const d = document.createElement("div"); d.className = "name";
        d.textContent = keep && v ? v : old; inp.replaceWith(d); it.classList.remove("editing"); if (keep && v && v !== old) await this.saveName(id, v); };
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); end(true); } else if (e.key === "Escape") { e.preventDefault(); end(false); } });
      inp.addEventListener("blur", () => end(true));
    },
    async saveName(id, title) {
      this.names[id] = { title, at: Date.now() };
      try {
        const inbox = await ensureFolder(); this.studio = this.studio || (await D.ensureSub(inbox, "Studio", "The caption studio's saved looks, word corrections and render requests. Claude reads these."));
        const r = await D.saveJson(this.studio, "names.json", { v: 1, items: this.names }, this.namesId, JSON.stringify({ n: Object.keys(this.names).length })); this.namesId = r.id;
        notice(`Renamed “${title}”.`);
      } catch (e) { notice("Couldn't save the name to Drive: " + (e.message || e)); }
    },
    OWN: ["Captions", "Studio", "Parts", "Listening copies"],
    tooBig(f, caps) { return !caps[f.id] && +f.size > PART_LIMIT && !this.parted[f.id]; },
    summary(a, b) {  // library.json entry vs file description: the higher rev, then the later video, wins
      if (!a) return b; if (!b || !Object.keys(b).length) return a;
      if ((a.rev || 1) !== (b.rev || 1)) return (a.rev || 1) > (b.rev || 1) ? a : b;
      return (a.videoAt || 0) >= (b.videoAt || 0) ? a : b;
    },
    render(audio, caps, eds) {
      const host = $("libBody");
      if (!audio.length) { host.innerHTML = `<div class="empty">nothing in “${esc(conf().folderName)}” yet.</div>`; return; }
      const waiting = audio.filter((f) => !caps[f.id]).length, big = audio.filter((f) => this.tooBig(f, caps));
      this.big = big;
      const mb = Math.round(big.reduce((t, f) => t + +f.size, 0) / 1e6), up = Math.round(big.reduce((t, f) => t + (isWav(f) ? 0 : +f.size), 0) / 1e6);
      const nwav = big.filter(isWav).length;
      const bigCard = big.length ? `<div class="lib-card" id="bigCard"><b>${big.length} too large for Claude</b>Claude's Drive connection takes files up to 10 MB. The app can copy ${big.length > 1 ? "them" : "it"} into pieces under 9 MB in “Parts”, which Claude joins back together. ${nwav ? `A WAV is copied as 16 kHz mono, which is all transcription needs and much smaller. ` : ""}This downloads about ${mb} MB and uploads ${up ? `about ${up} MB` : ""}${up && nwav ? " plus " : ""}${nwav ? "about 2 MB per minute of WAV" : ""}; Wi-Fi is better. The originals stay as they are.<div class="meta" id="bigProgress"></div>${this.splitting ? "" : `<button class="btn primary" type="button" data-lib="split">${big.length > 1 ? `prepare all ${big.length}` : "prepare for Claude"}</button>`}${big.length > 1 && !this.splitting ? `<div class="meta">Or one at a time, from each recording below.</div>` : ""}</div>` : "";
      // waiting for Claude: a sign, with the instruction once (then behind its i)
      const how = `Say “process my voice notes” in Claude: it transcribes ${waiting > 1 ? "them" : "it"}, makes captions and files ${waiting > 1 ? "them" : "it"} in Notion.`;
      const sign = waiting ? `<div class="sign-wrap"><div class="sign"><span class="ds-dots" aria-hidden="true">${"<i class=\"on\"></i>".repeat(Math.min(waiting, 12))}</span><span class="lib-note">${waiting} waiting for Claude</span><button class="ib-i" type="button" aria-label="How" data-tip="Waiting for Claude\n\n${esc(how)}">i</button></div><div class="note-i">${esc(how)}</div><p class="first" id="libFirst">${esc(how)}</p></div>` : "";
      const rows = audio.map((f) => {
        const c = caps[f.id], cm = c ? this.summary(this.lib[f.id], D.meta(c.description)) : {}, em = eds[f.id] ? D.meta(eds[f.id].description) : {};
        const ed = c ? editScore(em) : null, ths = (Array.isArray(cm.themes) && cm.themes.length ? cm.themes : Array.isArray(em.themes) ? em.themes : []).filter((x) => x && x[0]);
        const asked = em.renderAt && em.renderAt > (cm.videoAt || 0), posted = this.posted[f.id];
        const tb = this.tooBig(f, caps);
        const st = tb ? badge("b-err", "too large", "Too large for Claude\n\nOver 10 MB; prepare it in pieces first.")
          : !c ? badge("b-wait", "waiting", "Waiting for Claude\n\nNot transcribed yet.")
          : posted ? badge("b-posted", "posted", `Posted\n\nMarked posted on ${shortDay(posted.at)}.`)
          : asked ? badge("b-go", "render asked", "Render requested\n\nClaude renders the video on its next run.")
          : cm.videoId ? badge("b-video", "video", "Video ready\n\nThe rendered video is in Drive.")
          : badge("b-ready", "ready", "Ready to tune\n\nCaptions are ready; open the studio.");
        const dur = (f.appProperties && +f.appProperties.durationSec) || cm.duration || 0;
        const own = (this.names[f.id] || {}).title, name = own || cm.title || f.name.replace(/\.[^.]+$/, "");
        const notes = tb ? `${Math.round(+f.size / 1e6)} MB` : "";
        const t = Date.parse(f.createdTime);
        const sortBy = this.sortBy(), when = sortBy === "date" ? clock(t) : shortDay(t);
        const thTags = ths.slice(0, 3).map(([n, col]) => `<span class="thtag" style="--c:${notionCol(col)}"><i></i>${esc(n)}</span>`).join("") + (ths.length > 3 ? `<span class="thmore">+${ths.length - 3}</span>` : "");
        const html = `<div class="item${c ? " tap" : ""}" data-aid="${f.id}" data-ready="${c ? 1 : 0}" data-days="${c ? 0 : Math.floor((Date.now() - t) / 864e5)}"${c ? ` tabindex="0" role="link" aria-label="${esc(name)}: open the studio"` : ""}><span class="tm">${when}${dur ? `<span class="dur">${fmtDur(dur)}</span>` : ""}</span><div class="mid">
            <div class="top"><div class="name">${esc(name)}</div><button class="ren" type="button" data-lib="rename" aria-label="Rename ${esc(name)}" data-tip="rename\n\nYour name for this recording, in the app. Enter keeps it; esc leaves it as it was.">${PEN}</button></div>
            <div class="meta">${st}${ed ? edMeter(ed) : ""}${thTags}${notes ? `<span>${esc(notes)}</span>` : ""}</div>
            </div><div class="acts">${tb && !this.splitting ? `<button class="tile acc" type="button" data-lib="prep">prepare for Claude</button>` : ""}${c ? `<button class="tile" type="button" data-lib="open">studio</button><button class="tile post" type="button" data-lib="post" aria-pressed="${!!posted}" aria-label="${posted ? "Posted; tap to take the mark off" : "Mark posted"}: ${esc(name)}" data-tip="${posted ? "posted\n\nMarked posted. A tap takes the mark off." : "mark posted\n\nChecks it off as posted: it leaves the list and waits under show › posted."}">${CHECK}${posted ? "posted" : "post"}</button>` : ""}${cm.notion ? `<a class="tile" href="${esc(cm.notion)}" target="_blank" rel="noopener">notion</a>` : ""}${cm.videoId ? `<a class="tile" href="https://drive.google.com/file/d/${esc(cm.videoId)}/view" target="_blank" rel="noopener">video</a>` : ""}<a class="tile" href="https://drive.google.com/file/d/${f.id}/view" target="_blank" rel="noopener">audio</a></div></div>`;
        /* last worked on: the latest save of its edits in the studio, else the day it was recorded */
        const at = Math.max(t || 0, +em.updatedAt || 0, eds[f.id] ? Date.parse(eds[f.id].modifiedTime) || 0 : 0);
        return { t, at, html, ed: ed ? ed.n : -1, dur, th: ths[0] || null, posted: !!posted };
      });
      const show = this.showBy(), nPosted = rows.filter((r) => r.posted).length, shown = rows.filter((r) => show === "all" || (show === "posted") === r.posted);
      const bars = (nPosted || caps && Object.keys(caps).length ? this.showBar(nPosted) : "") + (shown.length > 1 ? this.sortBar() : "");
      const none = `<div class="empty">${show === "posted" ? "nothing marked posted yet. “post” on a recording checks it off." : "everything here is marked posted."}</div>`;
      host.innerHTML = bigCard + sign + (bars ? `<div class="lbars">${bars}</div>` : "") + (shown.length ? this.group(shown) : none);
      const fi = $("libFirst"); if (fi && window.Arzaghi) Arzaghi.firstTime("library-waiting", fi, host);
      const ib = host.querySelector(".sign .ib-i"); if (ib) UI.info(ib, host.querySelector(".sign-wrap .note-i"));
      // neglect shows as change over days (2.0 idioms): a recording left waiting fades, or gathers dust in the game idiom
      if (window.Arzaghi) host.querySelectorAll(".item[data-ready='0']").forEach((it) => { const d = +it.dataset.days || 0; if (d > 0) Arzaghi.decay(it, Math.min(d, 8)); });
    },
  };
  $("libBody").addEventListener("click", (e) => {
    const b = e.target.closest("[data-lib]"), it = e.target.closest(".item");
    if (e.target.closest("a") || e.target.closest("input")) return;
    const so = e.target.closest("[data-sort]"); if (so) { if (so.dataset.sort === Lib.sortBy()) Lib.turn(so.dataset.sort); else S.set("libSort", so.dataset.sort); if (Lib.last) Lib.render(...Lib.last); else Lib.load(); return; }
    const sh = e.target.closest("[data-show]"); if (sh) { S.set("libShow", sh.dataset.show); if (Lib.last) Lib.render(...Lib.last); else Lib.load(); return; }
    if (b && b.dataset.lib === "post" && it) { Lib.setPosted(it.dataset.aid, !Lib.posted[it.dataset.aid]); return; }
    if (b && b.dataset.lib === "rename") { Lib.rename(it); return; }
    if (b && b.dataset.lib === "connect") { S.set("tab", "library"); Auth.signIn(false); return; }
    if (b && b.dataset.lib === "retry") { Lib.load(); return; }
    if (b && b.dataset.lib === "split") { Lib.split(b.dataset.only); return; }
    if (b && b.dataset.lib === "prep" && it) { Lib.split(it.dataset.aid); return; }
    if (it && it.dataset.ready === "1") location.href = "studio.html?id=" + encodeURIComponent(it.dataset.aid);
  });
  $("libBody").addEventListener("keydown", (e) => { const it = e.target.closest && e.target.closest(".item[data-ready='1']"); if (it && e.target === it && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); it.click(); } });
  $("libRefresh").onclick = () => Lib.load();

  // ---------------------------------------------------------------- start
  (async () => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
    const back = Auth.fromRedirect();
    // the studio renews Google's one-hour sign-in through this page (?renew=<studio address>) and is sent straight back to it,
    // whether the renewal worked or not (the studio then offers to sign in again)
    const safeBack = (u) => (/^studio\.html(\?[^#]*)?$/.test(u || "") ? u : "");
    if (back && safeBack(back.back)) { if (back.ok) S.del("silentAt"); location.replace(safeBack(back.back)); return; }
    const renew = safeBack(new URLSearchParams(location.search).get("renew"));
    if (renew && !back) {
      const ask = new URLSearchParams(location.search).has("ask");
      if (conf().clientId && (ask || S.get("email", ""))) { Auth.signIn(!ask, renew); return; }
      location.replace(renew); return;
    }
    if (back && back.ok) { await fetchEmail(); S.del("silentAt"); }
    else if (back && back.error && !back.silent) notice(back.error === "access_denied" ? "Google access wasn't granted." : back.error === "admin_policy_enforced" ? "This Google account's administrator doesn't allow that permission for this app." : "Google sign-in didn't finish (" + back.error + ").");
    showTab(location.hash === "#library" ? "library" : location.hash === "#log" ? "log" : back ? S.get("tab", "record") : "record");
    await recover();
    await cleanup();
    await render();
    const wantRecord = !back && curTab === "record" && (new URLSearchParams(location.search).has("record") || conf().autoStart);
    if (wantRecord) startRecording();
    else Queue.kick();
  })();
  window.__vc = { DB, Queue, Auth, conf, S, startRecording, stopRecording, cur: () => cur, Lib, showTab };
})();
