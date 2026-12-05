/* The slide card of the studio's LOG view: one card holds every edit to a slide (layout, time, text, media, captions). On a
   computer it sits over the side column, so the picture stays in sight while it changes; on a phone it docks as a sheet.
   Every change is a step in the studio's one undo history (transcript.js: window.__txi). Drive work (uploads, the assets list)
   is studio-stage.js's (window.__stage). Loaded after transcript.js, before timeline.js. */
"use strict";
(() => {
  const X = window.__txi, S = window.__stage, T = window.VVTokens;
  if (!X || !S || !T) return;
  const { h, esc, tc, plural, $, TX } = X;
  const pop = $("#txdeck");
  const LAY = Object.entries(T.layouts).filter(([k]) => k !== "voice");
  const CLIPS = [["none", "frame"], ["poly-z", "z"], ["poly-l", "l"], ["poly-step", "step"], ["poly-cross", "cross"]];
  const VOICES = S.VOICES || ["display", "body", "label", "pixel", "interjection"];
  const D = { id: null, media: null, assets: null, assetsErr: "" };

  // ---------- the deck: Claude's draft until the first edit, then the recording's own (P.deck)
  const own = () => Array.isArray(P.deck);
  const withIds = (d) => d.map((s, i) => Object.assign({}, s, { id: s.id || "s" + String(i + 1).padStart(2, "0") })).sort((a, b) => a.startMs - b.startMs);
  const list = () => withIds(S.deckNow());
  const endOf = (s, d, k) => s.endMs || (d[k + 1] ? d[k + 1].startMs : Math.round(X.DUR() * 1000));
  function setDeck(d, label, key) { X.look({ deck: withIds(d) }, label, key); }
  function patch(id, ch, label, key) {
    const d = list(), k = d.findIndex((s) => s.id === id); if (k < 0) return;
    d[k] = Object.assign({}, d[k], ch); setDeck(d, label, key);
  }
  const patchAt = (i, ch, label, key) => { const s = list()[i]; if (s) patch(s.id, ch, label, key); };
  const layName = (k) => ((T.layouts[k] || {}).name || k || "").toLowerCase();

  // ---------- small drawings of each layout: where its text, media, cards, speaker and captions sit (from viavoce.json)
  function preview(L) {
    const R = (r) => [r.x0 / 10, r.y0 / 10, (r.x1 - r.x0) / 10, (r.y1 - r.y0) / 10];
    let o = `<svg viewBox="0 0 192 108" aria-hidden="true"><rect x=".5" y=".5" width="191" height="107" rx="3" style="fill:var(--ground);stroke:var(--neutral)"/>`;
    if (L.media) { const [x, y, w, hh] = R(L.media); o += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" style="fill:color-mix(in srgb,var(--accent) ${L.text && L.text.x0 === L.media.x0 ? 14 : 32}%,var(--surface))"/>`; }
    if (L.deck) { const [x, y, w, hh] = R(L.deck), cw = (w - 8) / 3; for (let k = 0; k < 3; k++) o += `<rect x="${x + k * (cw + 4)}" y="${y + (k % 2) * 8}" width="${cw}" height="${hh - 8}" rx="1.5" style="fill:color-mix(in srgb,var(--ink) ${10 + k * 8}%,var(--surface))"/>`; }
    if (L.speaker) { const [x, y, w, hh] = R(L.speaker); o += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" style="fill:color-mix(in srgb,var(--ink) 16%,var(--surface))"/><circle cx="${x + w / 2}" cy="${y + hh * 0.38}" r="${Math.min(w, hh) * 0.18}" style="fill:color-mix(in srgb,var(--ink) 40%,var(--surface))"/>`; }
    if (L.text) { const [x, y, w, hh] = R(L.text), top = y + hh * 0.22;
      o += `<rect x="${x}" y="${top}" width="${w * 0.7}" height="7" style="fill:var(--ink)"/><rect x="${x}" y="${top + 11}" width="${w * 0.5}" height="7" style="fill:var(--ink)"/>`;
      o += `<rect x="${x}" y="${top + 26}" width="${w * 0.8}" height="2.5" style="fill:var(--muted)"/><rect x="${x}" y="${top + 32}" width="${w * 0.6}" height="2.5" style="fill:var(--muted)"/>`; }
    if (L.captions) { const [x, y, w, hh] = R(L.captions); o += `<rect x="${x}" y="${y + hh / 2 - 2.5}" width="${w * 0.72}" height="5" rx="1" style="fill:var(--accent)"/>`; }
    return o + "</svg>";
  }

  // ---------- the card
  const tile = (label, fn, o = {}) => { const b = h("button", Object.assign({ class: "tile" + (o.acc ? " acc" : ""), type: "button" }, o.attrs || {}), label); b.onclick = fn; return b; };
  function opts(label, cur, items, fn) {
    const o = h("div", { class: "opts", role: "group", "aria-label": label });
    items.forEach(([v, l]) => { const b = h("button", { type: "button", "data-v": v, "aria-pressed": String(cur === v) }, l); b.onclick = () => fn(v, l); o.append(b); });
    return h("div", { class: "xrow" }, h("span", { class: "k" }, label), o);
  }
  /* a text field: typing is saved as it goes (one undo step per field while typing) */
  function field(s, key, label, ph, rows) {
    const inp = rows ? h("textarea", { rows, placeholder: ph, "aria-label": label, "data-f": key }) : h("input", { placeholder: ph, "aria-label": label, autocomplete: "off", "data-f": key });
    inp.value = s[key] || ""; let t = 0;
    const save = () => { clearTimeout(t); if ((s[key] || "") !== inp.value.trim()) patch(s.id, { [key]: inp.value.trim() }, `slide ${label}`, `slide:${s.id}:${key}`); };
    inp.addEventListener("input", () => { clearTimeout(t); t = setTimeout(save, 280); });
    inp.addEventListener("change", save);
    return h("div", { class: "fl" }, h("div", { class: "lab" }, label), h("div", { class: "field" }, inp));
  }
  function cardsField(s) {
    const txt = (s.cards || []).map((c) => (c.voice && c.voice !== "body" ? c.voice + ": " : "") + c.text).join("\n");
    const inp = h("textarea", { rows: 4, "aria-label": "Cards", "data-f": "cards", placeholder: "one card per line" }); inp.value = txt; let t = 0;
    const save = () => { clearTimeout(t); if (inp.value === txt) return;
      const cards = inp.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l, k) => { const m = l.match(/^(\w+):\s*(.+)$/), v = m && VOICES.includes(m[1]) ? m[1] : null;
        return { text: v ? m[2] : l, voice: v || (k === 0 ? "display" : "body"), tone: ["cream", "soot", "cobalt", "vermilion"][k % 4] }; });
      patch(s.id, { cards }, "slide cards", `slide:${s.id}:cards`); };
    inp.addEventListener("input", () => { clearTimeout(t); t = setTimeout(save, 400); }); inp.addEventListener("change", save);
    return h("div", { class: "fl" }, h("div", { class: "lab" }, "cards · one per line; start a line with display:, label:, pixel: or interjection: for another voice"), h("div", { class: "field" }, inp));
  }
  function mediaBlock(s, key, label) {
    const m = s[key] || null, open = D.media === key;
    const row = h("div", { class: "media" }, h("span", { class: "mn" }, m ? (m.type === "video" ? "▶ " : "") + (m.name || m.src) : "none"),
      tile(open ? "close" : "choose", () => { D.media = open ? null : key; render(); if (D.media) assets(); }, { attrs: { "aria-expanded": String(open) } }),
      m ? tile("remove", () => patch(s.id, { [key]: null }, `slide ${label} removed`)) : null);
    const kids = [h("div", { class: "lab" }, label), row];
    if (open) {
      const file = h("input", { type: "file", accept: "image/*,video/*", style: "display:none" });
      file.onchange = async () => { const f = file.files && file.files[0]; if (!f) return; try { const mm = await S.upload(f); apply(s.id, key, mm); } catch (er) { X.toast("could not upload · " + er.message); } };
      const dev = h("label", { class: "tile" }, "from this device", file);
      const box = h("div", { class: "mlist" });
      if (!D.assets) box.append(h("p", { class: "xhint" }, D.assetsErr || "looking in “Via Voce assets” and Studio/media…"));
      else if (!D.assets.length) box.append(h("p", { class: "xhint" }, "nothing in Drive yet. Public-domain images or clips go in a folder named “Via Voce assets” inside Voice Notes Inbox."));
      else D.assets.forEach((x) => { const v = (x.mimeType || "").startsWith("video"); box.append(tile((v ? "▶ " : "") + x.name, () => apply(s.id, key, { src: "drive:" + x.id, name: x.name, type: v ? "video" : "image", bytes: +x.size || 0 }))); });
      kids.push(h("div", { class: "grow" }, h("div", { class: "xrow" }, dev), h("p", { class: "xhint" }, "pictures are saved to Drive (Studio/media) as JPEG; clips over 9 MB also go up in parts for Claude."), box));
    }
    if (m && key === "media") kids.push(opts("aperture", m.clip || "none", CLIPS, (v, l) => patch(s.id, { media: Object.assign({}, m, { clip: v }) }, `slide aperture · ${l}`)),
      opts("fit", m.fit || "cover", [["cover", "fill"], ["contain", "whole picture"]], (v, l) => patch(s.id, { media: Object.assign({}, m, { fit: v }) }, `slide media · ${l}`)));
    return h("div", { class: "fl" }, ...kids);
  }
  function apply(id, key, m) {
    const s = list().find((x) => x.id === id); if (!s) return; const prev = s[key] || {};
    D.media = null; patch(id, { [key]: Object.assign({ clip: key === "speaker" ? "none" : prev.clip || "none", fit: prev.fit || "cover", loop: true }, m) }, `slide ${key === "speaker" ? "speaker" : "media"} · ${m.name || "chosen"}`);
  }
  async function assets() {
    if (D.assets) return; D.assetsErr = "";
    try { D.assets = await S.listAssets(); } catch (er) { D.assetsErr = "Drive did not answer · " + er.message; }
    if (!pop.hidden) render();
  }
  /* where the card sits: over the side column on a computer (the picture stays in sight), docked on a phone, else by its block */
  function aside() {
    const col = document.getElementById("txcol"); if (!col || X.tx.dataset.col !== "on" || X.dockQ.matches) return null;
    const r = col.getBoundingClientRect(); return r.width > 220 && r.height > 200 ? r : null;
  }
  function render(rect) {
    const d = list(), k = d.findIndex((x) => x.id === D.id), s = d[k]; if (!s) { close(); return; }
    const lay = s.layout || "split-aperture", L = T.layouts[lay] || {}, end = endOf(s, d, k), on = +P.stage === 1;
    const x = h("button", { class: "xclose", type: "button", "aria-label": "Close" }, "×"); x.onclick = close;
    const kids = [x, h("div", { class: "t" }, h("big", {}, layName(lay)), h("small", {}, `slide ${k + 1} of ${d.length} · ${tc(s.startMs / 1000)} → ${tc(end / 1000)}`))];
    if (!own()) kids.push(h("div", { class: "m" }, "Claude's draft · an edit makes the deck yours"));
    if (!on) { const b = h("button", { class: "lnk", type: "button" }, "turn the stage on");
      b.onclick = () => X.look(!(P.preset || "").startsWith("Via Voce") ? Object.assign(VC.params({ preset: "Via Voce" }), kept()) : { stage: 1 }, "stage · on");
      kids.push(h("div", { class: "m" }, "slides show with the stage on · ", b)); }
    const lays = h("div", { class: "lays", role: "group", "aria-label": "Layout" });
    LAY.forEach(([key, Ld]) => { const b = h("button", { type: "button", class: "lay", "data-v": key, "aria-pressed": String(key === lay) }); b.innerHTML = preview(Ld) + `<span>${esc(Ld.name.toLowerCase())}</span>`;
      b.onclick = () => patch(s.id, { layout: key }, `slide · ${Ld.name.toLowerCase()}`); lays.append(b); });
    kids.push(h("div", { class: "lab" }, "layout"), lays);
    const now = () => Math.round((au.currentTime || 0) * 1000);
    kids.push(h("div", { class: "lab" }, "time"), h("div", { class: "when" },
      h("span", { class: "read" }, `${tc(s.startMs / 1000)} → ${tc(end / 1000)}`),
      tile("starts here", () => { const t = Math.min(now(), end - 500); patch(s.id, { startMs: Math.max(0, t) }, `slide starts · ${tc(t / 1000)}`); }, { attrs: { "data-tip": "starts here\n\nThe slide starts at the playhead." } }),
      tile("ends here", () => { const t = Math.max(now(), s.startMs + 500); patch(s.id, { endMs: t }, `slide ends · ${tc(t / 1000)}`); }, { attrs: { "data-tip": "ends here\n\nThe slide ends at the playhead." } }),
      tile("play it", () => { X.seek(s.startMs / 1000); au.play().catch(() => {}); if (X.timeline) X.timeline.stopAt(end / 1000); })));
    kids.push(h("div", { class: "lab" }, "text"));
    kids.push(lay === "chapter-slate" ? field(s, "part", "part stamp", "PART 02") : field(s, "kicker", "kicker", "TALK 04 // LEGIBILITY"));
    kids.push(field(s, "title", "title", "To literalize is to forget the game.", 2), field(s, "body", "body", "One or two lines of orientation", 2), field(s, "note", "note", "[PLEGAN -> PLAY / PLIGHT]"));
    if (lay === "contra-vocal-deck") kids.push(cardsField(s));
    kids.push(mediaBlock(s, "media", lay === "speaker-plus-deck" ? "deck media" : "media"));
    if (lay === "speaker-plus-deck") kids.push(mediaBlock(s, "speaker", "speaker"));
    kids.push(opts("captions", s.captions || "on", [["on", "on"], ["quiet", "one quiet line"], ["off", "off"]], (v, l) => patch(s.id, { captions: v }, `slide captions · ${l}`)));
    const del = h("button", { class: "tile", type: "button", "data-a": "delete" }, "delete slide");
    del.onclick = () => UI.sure(del, () => { setDeck(list().filter((z) => z.id !== s.id), "slide deleted"); close(); });
    kids.push(h("div", { class: "nav" }, tile("‹", () => go(k - 1), { attrs: { "aria-label": "Previous slide", disabled: k ? null : true } }), tile("›", () => go(k + 1), { attrs: { "aria-label": "Next slide", disabled: k < d.length - 1 ? null : true } }),
      h("span", { class: "sp" }), del, tile("done", close, { acc: true })));
    const was = !pop.hidden, side = aside();
    pop.classList.toggle("aside", !!side);
    if (side) { pop.style.width = side.width + "px"; pop.style.maxHeight = side.height + "px"; pop.style.height = side.height + "px"; }
    else { pop.style.width = ""; pop.style.maxHeight = ""; pop.style.height = ""; }
    X.show(pop, kids, side ? null : rect || (was ? null : blockRect(s.id)));
    if (side) { pop.style.left = side.left + "px"; pop.style.top = side.top + "px"; if (!was && window.UI) UI.arrive(pop, "below"); }
  }
  const blockRect = (id) => { const i = list().findIndex((s) => s.id === id), b = document.querySelector(`#txtl .sblk[data-i="${i}"]`); return b ? b.getBoundingClientRect() : ($("#txtl") || $("#txvbox")).getBoundingClientRect(); };
  const tl = () => { if (X.timeline) X.timeline.draw(); };
  function go(k) { const s = list()[k]; if (!s) return; D.id = s.id; TX.deckId = s.id; D.media = null; X.seek(s.startMs / 1000 + 0.05); render(); tl(); }
  function open(i, rect, keep) {
    const d = list(), s = typeof i === "number" ? d[i] : d.find((z) => z.id === i); if (!s) return;
    X.closeSel(true); X.closeInsp(); if (!$("#txspan").hidden) X.closeSpan();
    const fresh = D.id !== s.id; D.id = s.id; TX.deckId = s.id; if (fresh) D.media = null;
    if (!keep) X.seek(s.startMs / 1000 + 0.05);
    render(rect); tl();
  }
  function close() { if (pop.hidden && !D.id) return; X.shut(pop); D.id = null; D.media = null; TX.deckId = null; tl(); }
  /* a new slide at the playhead: it ends the one it starts inside, and runs to the next one (ten seconds at most) */
  function add() {
    const t = Math.round((au.currentTime || 0) * 1000), d = list(), dur = Math.round(X.DUR() * 1000);
    const nx = d.find((s) => s.startMs > t), end = Math.min(nx ? nx.startMs : Infinity, t + 10000, dur || Infinity);
    d.forEach((s, k) => { if (s.startMs < t && endOf(s, d, k) > t) d[k] = Object.assign({}, s, { endMs: t }); });
    const id = "s" + Date.now().toString(36);
    d.push({ id, startMs: t, endMs: Math.max(t + 1500, end), layout: "split-aperture", kicker: "", title: "", body: "", note: "", captions: "on" });
    setDeck(d, `slide added · ${tc(t / 1000)}`);
    requestAnimationFrame(() => open(id, null, true));
  }
  X.closers.txdeck = close;
  // after an undo, or any change, the open card shows the slide as it now is (left alone while a field is being typed in)
  X.hooks.push(() => {
    if (pop.hidden || !D.id) return;
    if (!list().some((s) => s.id === D.id)) { close(); return; }
    const a = document.activeElement; if (a && pop.contains(a) && /INPUT|TEXTAREA/.test(a.tagName)) return;
    render();
  });
  addEventListener("resize", () => { if (!pop.hidden) render(); });
  X.deck = { open, close, add, list, patch, patchAt, setDeck, own, layName, preview, get id() { return D.id; } };
  S.card = { open: (i, r, keep) => open(i, r, keep), add };
})();
