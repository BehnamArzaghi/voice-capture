/* Caption studio: the Via Voce stage tab (Gen 2). Loaded after studio.html's own script, whose globals it uses
   (P, setP, data, scene, au, D, studioId, sheetOpen, sheetClose, toast, escH, fmt, whenBuilt, saveEdits).

   The deck (slides) belongs to the recording: P.deck, kept out of saved looks like word edits. Until it is edited here,
   the stage shows Claude's draft (data.deck). Media live in Drive: Studio/media (uploads from this screen) and the
   "Via Voce assets" folder in the inbox (a library of public-domain images and clips to reuse). */
"use strict";
(() => {
  const $ = (id) => document.getElementById(id), T = window.VVTokens, V = window.VV;
  if (!T || !V) return;
  const LAY = Object.entries(T.layouts).filter(([k]) => k !== "voice");
  const CLIPS = [["none", "Frame"], ["poly-z", "Z"], ["poly-l", "L"], ["poly-step", "Step"], ["poly-cross", "Cross"]];
  const VOICES = ["display", "body", "label", "pixel", "interjection"];
  let selSlide = -1, assets = null, mediaFolder = null, assetFolder = null;

  // ---------- media: Drive files -> object URLs for the stage (images and videos)
  V.media.resolve = async (m) => {
    const id = String(m.src || "").replace(/^drive:/, ""); if (!id || id === m.src) return null;
    const b = await D.getBlob(id, (m.type || "").startsWith("video") ? "video/mp4" : "image/jpeg");
    return URL.createObjectURL(b);
  };
  V.media.onReady = () => { dirty = true; };

  const deckNow = () => (Array.isArray(P.deck) ? P.deck : (data && data.deck) || []);
  const own = () => Array.isArray(P.deck);
  function setDeck(d) { setP({ deck: d.map((s, i) => Object.assign({}, s, { id: s.id || "s" + String(i + 1).padStart(2, "0") })).sort((a, b) => a.startMs - b.startMs) }); }
  const ms = (t) => Math.max(0, Math.round(t * 1000));
  const layName = (k) => (T.layouts[k] || {}).name || k;

  function syncStage() {
    const on = +P.stage === 1;
    document.querySelectorAll("#stageOn [data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === String(on ? 1 : 0)));
    const set = (host, v) => document.querySelectorAll(`#${host} [data-v]`).forEach((b) => b.classList.toggle("on", b.dataset.v === String(v)));
    set("vvTheme", P.vvTheme); set("vvIdiom", P.vvIdiom); set("vvVoice", P.vvVoice); set("vvUpcoming", P.upcoming); set("vvHistory", +P.history ? 1 : 0);
    $("stageOpts").style.display = on ? "" : "none";
    const g = $("s-grain"); if (g) { g.value = P.grain; $("v-grain").textContent = (+P.grain).toFixed(2); }
    drawSlides();
  }
  window.syncStage = syncStage;

  function drawSlides() {
    const host = $("slides"); if (!host) return;
    const d = deckNow(), draft = (data && data.deck) || [], t = au.currentTime || 0;
    $("deckNote").textContent = !d.length ? "No slides yet. Between slides, and with none, the captions sit on their own plate."
      : own() ? `${d.length} slide${d.length > 1 ? "s" : ""}, yours.` : `${d.length} slide${d.length > 1 ? "s" : ""} from Claude's draft. Editing one makes the deck yours.`;
    $("useDraft").style.display = own() && draft.length ? "" : "none";
    $("useDraft").textContent = `Back to Claude's draft (${draft.length})`;
    host.innerHTML = d.map((s, i) => {
      const cur = t * 1000 >= s.startMs && t * 1000 < (s.endMs || Infinity);
      const label = s.title || s.kicker || (s.cards && s.cards[0] && s.cards[0].text) || (s.media && s.media.name) || "Untitled";
      return `<button class="slide${cur ? " cur" : ""}${i === selSlide ? " sel" : ""}" data-i="${i}"><span class="tc">${fmt(s.startMs / 1000)}–${fmt((s.endMs || 0) / 1000)}</span><b>${escH(layName(s.layout))}</b><span class="lb">${escH(label)}</span></button>`;
    }).join("");
    host.querySelectorAll(".slide").forEach((b) => (b.onclick = () => openSlide(+b.dataset.i)));
  }

  // ---------- slide sheet
  function editable() { if (!own()) setDeck(deckNow().map((s) => JSON.parse(JSON.stringify(s)))); return P.deck; }
  function patch(i, ch) {
    const d = editable().map((s) => Object.assign({}, s)), id = d[i].id;
    d[i] = Object.assign({}, d[i], ch); setDeck(d);
    whenBuilt(() => openSlide(Math.max(0, P.deck.findIndex((s) => s.id === id)), true));
  }
  function openSlide(i, keep) {
    if (window.__stage.card) return window.__stage.card.open(i, null, keep);  // the studio's LOG view has its own slide card (deck.js)
    const d = deckNow(), s = d[i]; if (!s) return;
    selSlide = i; drawSlides();
    if (!keep) { au.currentTime = s.startMs / 1000 + 0.05; dirty = true; }
    const lay = s.layout || "split-aperture", m = s.media || null, sp = s.speaker || null;
    const field = (k, label, ph, rows) => `<label class="tlabel" for="sl-${k}">${label}</label>` + (rows ? `<textarea class="ttext" id="sl-${k}" rows="${rows}" placeholder="${ph}">${escH(s[k] || "")}</textarea>` : `<input class="name" id="sl-${k}" value="${escH(s[k] || "")}" placeholder="${ph}" autocomplete="off">`);
    const cardsTxt = (s.cards || []).map((c) => (c.voice && c.voice !== "body" ? c.voice + ": " : "") + c.text).join("\n");
    const mediaRow = (key, x) => `<div class="fixrow"><span class="mname">${x ? escH(x.name || x.src) : "None"}</span><button class="chip" data-pick="${key}">Choose</button>${x ? `<button class="chip" data-clear="${key}">Remove</button>` : ""}</div>`;
    sheetOpen(`<div class="w">${escH(layName(lay))} · ${fmt(s.startMs / 1000)}–${fmt((s.endMs || 0) / 1000)}</div>
      <h2>Layout</h2><div class="row" id="slLay">${LAY.map(([k, L]) => `<button class="chip${k === lay ? " on" : ""}" data-v="${k}">${escH(L.name)}</button>`).join("")}</div>
      <h2>Time</h2><div class="row"><button class="chip" id="slStart">Starts at playhead</button><button class="chip" id="slEnd">Ends at playhead</button>
        <button class="chip" id="slPrev">‹ Previous</button><button class="chip" id="slNext">Next ›</button></div>
      <h2>Text</h2>
      ${lay === "chapter-slate" ? field("part", "Part stamp", "PART 02") : field("kicker", "Kicker", "TALK 04 // LEGIBILITY")}
      ${field("title", "Title", "To literalize is to forget the game.", 2)}
      ${field("body", "Body", "One or two lines of orientation", 2)}
      ${field("note", "Note", "[PLEGAN -> PLAY / PLIGHT]")}
      ${lay === "contra-vocal-deck" ? `<label class="tlabel" for="sl-cards">Cards, one per line (start a line with display:, label:, pixel: or interjection: to change its voice)</label><textarea class="ttext" id="sl-cards" rows="4">${escH(cardsTxt)}</textarea>` : ""}
      <h2>${lay === "speaker-plus-deck" ? "Deck media" : "Media"}</h2>${mediaRow("media", m)}
      ${m ? `<div class="seg" id="slClip" style="margin-top:8px">${CLIPS.map(([v, l]) => `<button data-v="${v}" class="${(m.clip || "none") === v ? "on" : ""}">${l}</button>`).join("")}</div>
        <div class="seg" id="slFit" style="margin-top:8px">${[["cover", "Fill"], ["contain", "Whole picture"]].map(([v, l]) => `<button data-v="${v}" class="${(m.fit || "cover") === v ? "on" : ""}">${l}</button>`).join("")}</div>` : ""}
      ${lay === "speaker-plus-deck" ? `<h2>Speaker</h2>${mediaRow("speaker", sp)}` : ""}
      <h2>Captions on this slide</h2><div class="seg" id="slCap">${[["on", "On"], ["quiet", "One quiet line"], ["off", "Off"]].map(([v, l]) => `<button data-v="${v}" class="${(s.captions || "on") === v ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="row" style="margin-top:16px"><button class="btn" id="slDel">Delete slide</button><button class="btn" id="slDone" style="flex:1">Done</button></div>`);
    const S = (id) => document.getElementById(id);
    S("slLay").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => patch(i, { layout: b.dataset.v })));
    S("slStart").onclick = () => patch(i, { startMs: ms(au.currentTime) });
    S("slEnd").onclick = () => patch(i, { endMs: Math.max(s.startMs + 500, ms(au.currentTime)) });
    S("slPrev").onclick = () => openSlide(Math.max(0, i - 1)); S("slNext").onclick = () => openSlide(Math.min(d.length - 1, i + 1));
    ["kicker", "part", "title", "body", "note"].forEach((k) => { const el = S("sl-" + k); if (el) el.onchange = () => patch(i, { [k]: el.value.trim() }); });
    const ce = S("sl-cards"); if (ce) ce.onchange = () => patch(i, { cards: ce.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l, k) => {
      const mm = l.match(/^(\w+):\s*(.+)$/); const v = mm && VOICES.includes(mm[1]) ? mm[1] : null;
      return { text: v ? mm[2] : l, voice: v || (k === 0 ? "display" : "body"), tone: ["cream", "soot", "cobalt", "vermilion"][k % 4] }; }) });
    document.querySelectorAll("#sheetBody [data-pick]").forEach((b) => (b.onclick = () => pickMedia(i, b.dataset.pick)));
    document.querySelectorAll("#sheetBody [data-clear]").forEach((b) => (b.onclick = () => patch(i, { [b.dataset.clear]: null })));
    const sg = (id, f) => { const el = S(id); if (el) el.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => f(b.dataset.v))); };
    sg("slClip", (v) => patch(i, { media: Object.assign({}, s.media, { clip: v }) }));
    sg("slFit", (v) => patch(i, { media: Object.assign({}, s.media, { fit: v }) }));
    sg("slCap", (v) => patch(i, { captions: v }));
    S("slDel").onclick = () => { const dd = editable().slice(); dd.splice(i, 1); selSlide = -1; setDeck(dd); sheetClose(); };
    S("slDone").onclick = () => { selSlide = -1; sheetClose(); drawSlides(); };
  }
  function addSlide() {
    if (window.__stage.card) return window.__stage.card.add();
    const t = ms(au.currentTime || 0), d = editable().slice();
    const nx = d.find((s) => s.startMs > t), end = Math.min(nx ? nx.startMs : Infinity, t + 10000, ms(data.duration));
    // a slide that starts inside another ends that one here
    d.forEach((s, k) => { if (s.startMs < t && (s.endMs || Infinity) > t) d[k] = Object.assign({}, s, { endMs: t }); });
    const id = "s" + Date.now().toString(36);
    d.push({ id, startMs: t, endMs: Math.max(t + 1500, end), layout: "split-aperture", kicker: "", title: "", body: "", note: "", captions: "on" });
    setDeck(d);
    whenBuilt(() => openSlide(P.deck.findIndex((s) => s.id === id), true));
  }

  // ---------- picking media: this device (uploaded to Studio/media) or the Via Voce assets folder
  async function folders() {
    const inbox = await D.inbox();
    if (!mediaFolder) mediaFolder = await D.ensureSub(studioId || (await D.ensureSub(inbox, "Studio", "")), "media", "Images and clips placed on Via Voce slides from the studio.");
    if (!assetFolder) assetFolder = await D.findFolder("Via Voce assets", inbox);
    return { mediaFolder, assetFolder };
  }
  async function listAssets() {
    const f = await folders(), q = (id) => `'${id}' in parents and trashed = false and (mimeType contains 'image/' or mimeType contains 'video/')`;
    const [a, b] = await Promise.all([f.assetFolder ? D.list(q(f.assetFolder), "id,name,mimeType,size") : [], D.list(q(f.mediaFolder), "id,name,mimeType,size")]);
    return a.concat(b).filter((x) => !/\.p\d+of\d+$/.test(x.name));
  }
  function pickMedia(i, key) {
    sheetOpen(`<div class="w">Choose ${key === "speaker" ? "the speaker clip" : "media"}</div>
      <div class="row"><label class="btn" style="display:flex;align-items:center;flex:1;justify-content:center">From this device<input type="file" id="mFile" accept="image/*,video/*" style="display:none"></label></div>
      <p class="muted">Pictures are saved to Drive (Studio/media) as JPEG. Clips over 9 MB also go up in parts so Claude can fetch them for the video.</p>
      <h2>In Drive</h2><p class="muted" id="mNote">Looking in “Via Voce assets” and Studio/media…</p><div class="assets" id="mList"></div>
      <div class="row" style="margin-top:14px"><button class="btn" id="mBack" style="flex:1">Back</button></div>`);
    $("mBack").onclick = () => openSlide(i, true);
    $("mFile").onchange = async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; try { const m = await upload(f); applyMedia(i, key, m); } catch (er) { toast("Couldn't upload: " + er.message, 5000); } };
    listAssets().then((fs) => {
      assets = fs;
      $("mNote").textContent = fs.length ? "" : "Nothing yet. Put public-domain images or clips in a Drive folder named “Via Voce assets” inside Voice Notes Inbox, or upload from this device.";
      $("mList").innerHTML = fs.map((x, k) => `<button class="chip" data-k="${k}">${(x.mimeType || "").startsWith("video") ? "▶ " : ""}${escH(x.name)}</button>`).join("");
      $("mList").querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { const x = fs[+b.dataset.k];
        applyMedia(i, key, { src: "drive:" + x.id, name: x.name, type: (x.mimeType || "").startsWith("video") ? "video" : "image", bytes: +x.size || 0 }); }));
    }).catch((er) => { $("mNote").textContent = "Couldn't list Drive: " + er.message; });
  }
  function applyMedia(i, key, m) {
    const s = deckNow()[i], prev = s[key] || {};
    patch(i, { [key]: Object.assign({ clip: key === "speaker" ? "none" : prev.clip || "none", fit: prev.fit || "cover", loop: true }, m) });
  }
  async function toJpeg(file) {  // HEIC and huge photos become a JPEG up to 2400 px, which every renderer can read
    const url = URL.createObjectURL(file), img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return new Promise((res) => c.toBlob(res, "image/jpeg", 0.9));
  }
  async function upload(file) {
    const f = await folders(), isV = (file.type || "").startsWith("video");
    toast(isV ? "Uploading the clip…" : "Saving the picture…", 60000);
    const blob = isV ? file : await toJpeg(file), name = isV ? file.name : file.name.replace(/\.\w+$/, "") + ".jpg";
    const r = await D.uploadFile(f.mediaFolder, name, blob, "Via Voce slide media, placed from the studio.");
    let parts = 0;
    if (blob.size > 9e6) {  // Claude's Drive connector downloads at most 10 MB per file: byte parts it joins back
      const n = Math.ceil(blob.size / 8e6);
      for (let k = 0; k < n; k++) await D.uploadFile(f.mediaFolder, `${name}.p${k + 1}of${n}`, blob.slice(k * 8e6, (k + 1) * 8e6), `Part ${k + 1} of ${n} of “${name}” (Drive file ${r.id}).`, { partOf: r.id, part: String(k + 1), parts: String(n), bytes: "1" });
      parts = n;
    }
    toast("Saved to Drive.");
    return { src: "drive:" + r.id, name, type: isV ? "video" : "image", bytes: blob.size, parts };
  }

  // ---------- controls (built once)
  function seg(host, key, opts, f) {
    const el = $(host); el.innerHTML = "";
    opts.forEach(([v, l]) => { const b = document.createElement("button"); b.textContent = l; b.dataset.v = v; b.onclick = () => (f ? f(v) : setP({ [key]: v })); el.appendChild(b); });
  }
  seg("stageOn", "stage", [["0", "Off"], ["1", "On"]], (v) => {
    if (v === "1" && !(P.preset || "").startsWith("Via Voce")) setP(Object.assign(VC.params({ preset: "Via Voce" }), kept()));
    else setP({ stage: +v });
  });
  seg("vvTheme", "vvTheme", Object.entries(T.themes).map(([k, t]) => [k, t.name]), (v) => setP({ vvTheme: v, palette: T.themes[v].name }));
  seg("vvIdiom", "vvIdiom", Object.entries(T.idioms).map(([k, t]) => [k, t.name]));
  seg("vvVoice", "vvVoice", [["body", "Mono"], ["display", "Broadside"]]);
  seg("vvUpcoming", "upcoming", [["hidden", "Hidden until spoken"], ["muted", "Muted"]]);
  seg("vvHistory", "history", [["0", "Off"], ["1", "Earlier lines fade"]], (v) => setP({ history: +v }));
  slider($("vvSliders"), ["grain", "Fresco grain", "Paper and stone texture over everything (0.16 at most, so video stays clean)", 0, 0.16, 0.01]);
  const useDraft = () => { setP({ deck: null }); toast("Showing Claude's draft again."); };
  const askDraft = async () => {
    deckReq = { at: Date.now() }; await saveEdits(true);
    toast("Draft requested. The next time Claude processes your voice notes it drafts slides from the transcript; they show here.", 6000);
  };
  $("addSlide").onclick = addSlide; $("useDraft").onclick = useDraft; $("askDraft").onclick = askDraft;
  // the studio's video view draws its slide timeline from these; its slide card (deck.js) uses the Drive helpers and sets .card
  window.__stage = { deckNow, openSlide, addSlide, useDraft, askDraft, upload, listAssets, layName, CLIPS, VOICES, card: null };
  // keep the slide list in step with playback and with the recording (Claude's draft arrives after boot)
  let lastCur = -2, lastN = -1;
  document.querySelector('#tabs [data-t="stage"]').addEventListener("click", () => drawSlides());
  setInterval(() => {
    if (!$("p-stage").classList.contains("on")) return;
    const d = deckNow(), t = (au.currentTime || 0) * 1000, k = d.findIndex((s) => t >= s.startMs && t < (s.endMs || Infinity));
    if (k !== lastCur || d.length !== lastN) { lastCur = k; lastN = d.length; drawSlides(); }
  }, 400);
  syncStage();
})();
