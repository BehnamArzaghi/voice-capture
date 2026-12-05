/* Arzaghi2.0: generated from design/tokens.json, styles.json and idioms.json by tools/build_styles.py. Do not edit.
   Load in <head> before the page's own styles: it sets data-theme and data-idiom on <html> before first paint. */
(function () {
  var REG = {"defaultStyle":"typewriter","defaultIdiom":"studio","styles":[{"id":"typewriter","name":"Typewriter","google":["Newsreader:opsz,wght@6..72,200..800","Inter:wght@100..900","Space+Mono:wght@700"],"ground":"#F4D8CD"},{"id":"manuscript","name":"Manuscript","google":["EB+Garamond:ital,wght@0,400..800;1,400..800","Inter:wght@100..900"],"ground":"#F1ECE2"},{"id":"poster","name":"Poster","google":["Bricolage+Grotesque:opsz,wght@12..96,200..800","Archivo+Black"],"ground":"#2846C4"},{"id":"mission","name":"Mission","google":["Inter:wght@100..900"],"ground":"#FFFFFF"},{"id":"night","name":"Night","google":["Fraunces:opsz,wght@9..144,100..900","Inter:wght@100..900","Space+Mono:wght@700"],"ground":"#151413"},{"id":"score","name":"Score","google":["Fraunces:opsz,wght@9..144,100..900","Inter:wght@100..900","Space+Grotesk:wght@700"],"ground":"#D5E5C1"},{"id":"ticker","name":"Ticker","google":["Hanken+Grotesk:wght@100..900","Silkscreen"],"ground":"#F2B33D"},{"id":"plain","name":"Plain","google":["Inter:wght@100..900"],"ground":"#151413"}],"idioms":[{"id":"studio","name":"Studio","summary":"Smooth, voice-driven motion; soft or ruled panels per style; type set as type."},{"id":"game","name":"Game","summary":"Pixel frames, stepped motion, pixel titles, neglect shown as dust, rust and moss."}]};
  function el(x) { return x || document.documentElement; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function has(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return true; return false; }
  function find(id) { for (var i = 0; i < REG.styles.length; i++) if (REG.styles[i].id === id) return REG.styles[i]; return null; }
  /* the page's fonts: the chosen style's families only (the picker asks for all of them) */
  function fonts(ids) {
    var href = fontsHref(ids), l = document.querySelector("link[data-arz-fonts]");
    if (!l) { l = document.createElement("link"); l.rel = "stylesheet"; l.setAttribute("data-arz-fonts", ""); document.head.appendChild(l); }
    if (l.getAttribute("data-ids") === String(ids)) return; l.setAttribute("data-ids", String(ids)); l.href = href;
  }
  function chrome(id) {
    var s = find(id), m = document.querySelector('meta[name="theme-color"]'); if (s && m) m.setAttribute("content", s.ground);
    if (!document.querySelector("link[data-arz-fonts][data-ids=all]")) fonts([id]);
  }
  function setStyle(id, root) { if (!has(REG.styles, id)) id = REG.defaultStyle; el(root).setAttribute("data-theme", id); store("arzaghi-style", id);
    if (!root) { chrome(id); document.dispatchEvent(new CustomEvent("arz:style", { detail: id })); } refresh(root); return id; }
  function setIdiom(id, root) { if (!has(REG.idioms, id)) id = REG.defaultIdiom; el(root).setAttribute("data-idiom", id); store("arzaghi-idiom", id);
    if (!root) document.dispatchEvent(new CustomEvent("arz:idiom", { detail: id })); refresh(root); return id; }
  function restore(root) { setStyle(store("arzaghi-style") || REG.defaultStyle, root); setIdiom(store("arzaghi-idiom") || REG.defaultIdiom, root); }
  function current() { return el().getAttribute("data-theme") || REG.defaultStyle; }
  function idiom() { return el().getAttribute("data-idiom") || REG.defaultIdiom; }
  /* Google Fonts stylesheet URL for some styles (default: all). */
  function fontsHref(ids) {
    var seen = {}, fam = [];
    REG.styles.forEach(function (s) { if (ids && ids.indexOf(s.id) < 0) return; s.google.forEach(function (g) { if (!seen[g]) { seen[g] = 1; fam.push("family=" + g); } }); });
    return "https://fonts.googleapis.com/css2?" + fam.join("&") + "&display=swap";
  }
  /* Neglect: decay(node, days). Studio idiom fades the node; game idiom grows dust (1+ days), rust (2+) and moss (4+) over it. */
  function hash(s) { var x = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
  function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function draw(node) {
    var d = Math.max(0, +node.getAttribute("data-age") || 0);
    node.style.setProperty("--age", d);
    var cv = node.querySelector(":scope > canvas.ds-decay");
    if (!d) { if (cv) cv.remove(); return; }
    if (!cv) { cv = document.createElement("canvas"); cv.className = "ds-decay"; cv.setAttribute("aria-hidden", "true"); node.appendChild(cv); }
    var W = Math.ceil(node.clientWidth / 2), H = Math.ceil(node.clientHeight / 2);
    cv.width = W; cv.height = H;
    var g = cv.getContext("2d"), cs = getComputedStyle(node), R = rng(hash((node.id || node.className) + ":" + d));
    var dust = cs.getPropertyValue("--decay-dust").trim(), rust = cs.getPropertyValue("--decay-rust").trim(), moss = cs.getPropertyValue("--decay-moss").trim();
    function sq(x, y, c, a) { g.globalAlpha = a; g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
    var n = Math.floor(W * H / 380 * Math.min(d, 4)), i, k;
    for (i = 0; i < n; i++) sq(R() * W, R() * H, dust, .2 + R() * .35);
    if (d >= 2) for (i = 0; i < Math.min(d, 8) * 18; i++) { var e = R(), x, y; if (e < .25) { x = R() * W; y = R() * 6; } else if (e < .5) { x = R() * W; y = H - R() * 6; } else if (e < .75) { x = R() * 7; y = R() * H; } else { x = W - R() * 7; y = R() * H; } for (k = 0; k < 3; k++) sq(x + (R() - .5) * 3, y + (R() - .5) * 3, rust, .3 + R() * .4); }
    if (d >= 4) { var hm = Math.min(15, 4 + (d - 4) * 2); for (x = 3; x < W; x += 5 + R() * 15) { var hh = hm * (.3 + R() * .7), xx = x; for (k = 0; k < hh; k++) { xx += (R() - .5); sq(xx, H - 1 - k, moss, .25 + R() * .35); } } }
  }
  function decay(node, days) { node.classList.add("ds-aged"); node.setAttribute("data-age", Math.max(0, Math.round(days || 0))); draw(node); }
  var pending = null;
  function refresh(root) { clearTimeout(pending); pending = setTimeout(function () { var ns = el(root).querySelectorAll(".ds-aged[data-age]"); for (var i = 0; i < ns.length; i++) draw(ns[i]); }, 640); }

  /* ---------- 2.0: controls that follow the interaction principles (principles.md) ---------- */
  function cssNum(name, fb) { var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)); return isNaN(v) ? fb : v; }
  /* meter(node, o): a pixel meter in place of a slider. o: label, min, max, step, value, format(v), tip, onInput(v), onChange(v).
     Drag across the cells, or use the arrow keys, Home and End. */
  function meter(node, o) {
    o = o || {}; var min = o.min || 0, max = o.max == null ? 100 : o.max, step = o.step || 1, span = (max - min) || 1, fmt = o.format || String;
    var n = Math.max(2, Math.min(12, Math.round(span / step) + 1)), cur, drag = false;
    function snap(x) { return Math.min(max, Math.max(min, +(Math.round((x - min) / step) * step + min).toFixed(6))); }
    node.classList.add("ds-meter"); node.setAttribute("role", "slider"); node.tabIndex = 0;
    node.setAttribute("aria-label", o.label || ""); node.setAttribute("aria-valuemin", min); node.setAttribute("aria-valuemax", max);
    if (o.tip) node.setAttribute("data-tip", (o.label ? o.label + "\n\n" : "") + o.tip);
    node.innerHTML = ""; var lab = document.createElement("span"), cells = document.createElement("span"), val = document.createElement("b");
    lab.textContent = o.label || ""; cells.className = "cells"; cells.style.setProperty("--n", n); val.className = "v";
    for (var i = 0; i < n; i++) cells.appendChild(document.createElement("i"));
    node.appendChild(lab); node.appendChild(cells); node.appendChild(val);
    function paint() { var k = Math.round((cur - min) / span * (n - 1)); for (var i = 0; i < n; i++) cells.children[i].className = i < k ? "f" : i === k ? "f hd" : ""; val.textContent = fmt(cur); node.setAttribute("aria-valuenow", cur); node.setAttribute("aria-valuetext", fmt(cur)); }
    function set(x, commit) { var v = snap(x); if (v !== cur) { cur = v; paint(); if (o.onInput) o.onInput(cur); } if (commit && o.onChange) o.onChange(cur); }
    function at(e) { var r = cells.getBoundingClientRect(); return min + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * span; }
    cells.addEventListener("pointerdown", function (e) { drag = true; cells.setPointerCapture(e.pointerId); set(at(e)); e.preventDefault(); });
    cells.addEventListener("pointermove", function (e) { if (drag) set(at(e)); });
    function end() { if (drag) { drag = false; set(cur, true); } }
    cells.addEventListener("pointerup", end); cells.addEventListener("pointercancel", end);
    var ks = Math.max(step, snap(min + span / (n - 1)) - min);
    node.addEventListener("keydown", function (e) { var m = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (m) { e.preventDefault(); set(cur + m * ks, true); } else if (e.key === "Home") { e.preventDefault(); set(min, true); } else if (e.key === "End") { e.preventDefault(); set(max, true); } });
    cur = snap(o.value == null ? min : o.value); paint();
    return { get value() { return cur; }, set: function (v) { cur = snap(v); paint(); } };
  }
  /* tips(root): the one form of help on hover. Any [data-tip] ("name\n\none line"; a title is turned into one) shows in a shared .ds-tip
     after --duration-tip. Inside an element marked data-tip-side="left" or "right" the tip sits beside it, never over the next control. */
  var TIP = { el: null, t: 0, box: null };
  function tipBox() { if (!TIP.box) { TIP.box = document.createElement("div"); TIP.box.className = "ds-tip"; TIP.box.setAttribute("role", "tooltip"); document.body.appendChild(TIP.box); } return TIP.box; }
  function tipShow(el) { var b = tipBox(), parts = String(el.getAttribute("data-tip")).split("\n\n"), h = document.createElement("b"); b.innerHTML = ""; h.textContent = parts[0]; b.appendChild(h);
    if (parts.length > 1) b.appendChild(document.createTextNode(parts.slice(1).join(" "))); b.classList.add("on");
    var r = el.getBoundingClientRect(), w = b.offsetWidth, hh = b.offsetHeight, side = el.closest("[data-tip-side]"), x, y;
    if (side && innerWidth >= 900) { var s = side.getBoundingClientRect(); x = side.getAttribute("data-tip-side") === "left" ? s.left - w - 10 : s.right + 10; y = Math.min(innerHeight - hh - 8, Math.max(8, r.top + r.height / 2 - hh / 2)); }
    else { x = Math.min(innerWidth - w - 8, Math.max(8, r.left)); y = r.bottom + 8; if (y + hh > innerHeight - 8) y = Math.max(8, r.top - hh - 8); }
    b.style.left = Math.round(x) + "px"; b.style.top = Math.round(y) + "px"; }
  function tipHide() { clearTimeout(TIP.t); if (TIP.box) TIP.box.classList.remove("on"); }
  function tips(root) { root = root || document;
    root.addEventListener("pointerover", function (e) { if (e.pointerType && e.pointerType !== "mouse") return; var t = e.target.closest && e.target.closest("[data-tip],[title]");
      if (t && t.hasAttribute("title")) { var s = t.getAttribute("title"); t.removeAttribute("title"); if (s) t.setAttribute("data-tip", s); }
      if (t === TIP.el) return; clearTimeout(TIP.t); TIP.el = t; if (!t) { tipHide(); return; }
      TIP.t = setTimeout(function () { if (TIP.el === t && t.isConnected) tipShow(t); }, TIP.box && TIP.box.classList.contains("on") ? 0 : cssNum("--duration-tip", 260)); }, true);
    root.addEventListener("pointerout", function (e) { if (!TIP.el) return; var to = e.relatedTarget; if (to && TIP.el.contains(to)) return; TIP.el = null; tipHide(); }, true);
    root.addEventListener("pointerdown", function () { tipHide(); }, true); }
  /* firstTime(key, note, area): show a first-time note until something in area is used, then fade it out; remembered per device.
     Keep the same words behind the section's i. */
  function firstTime(key, note, area) { var k = "arzaghi-learned-" + key, a = area || note.parentNode; if (store(k)) { note.remove(); return; } note.classList.add("ds-first");
    function once() { store(k, "1"); note.classList.add("out"); setTimeout(function () { note.remove(); }, 400); a.removeEventListener("pointerdown", once, true); }
    a.addEventListener("pointerdown", once, true); }
  /* echo(container, ids, colour): light the [data-item] elements whose ids are given and quiet the rest; echo(container) clears.
     Call it from both ends of a relation, so pointing at either side shows the other. */
  function echo(container, ids, colour) { var items = container.querySelectorAll("[data-item]"), i, set = {};
    if (!ids) { container.classList.remove("ds-echo"); for (i = 0; i < items.length; i++) items[i].classList.remove("lit"); return; }
    ids.forEach(function (x) { set[x] = 1; }); if (colour) container.style.setProperty("--c", colour);
    for (i = 0; i < items.length; i++) items[i].classList.toggle("lit", !!set[items[i].getAttribute("data-item")]); container.classList.add("ds-echo"); }
  /* picker(el): the Settings picker. One chip per style, each drawn in its own style (its ground, ink, accent and display face),
     and the idioms as tiles. Choosing applies at once and is remembered on this device. */
  function picker(node) {
    node.innerHTML = ""; fonts("all"); var lk = document.querySelector("link[data-arz-fonts]"); if (lk) lk.setAttribute("data-ids", "all");
    var st = document.createElement("div"), id = document.createElement("div");
    st.className = "az-styles"; st.setAttribute("role", "group"); st.setAttribute("aria-label", "Style");
    id.className = "az-idioms ds-tiles"; id.setAttribute("role", "group"); id.setAttribute("aria-label", "Idiom");
    function sync() { [].forEach.call(st.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.style === current())); });
      [].forEach.call(id.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.idiom === idiom())); }); }
    REG.styles.forEach(function (s) {
      var b = document.createElement("button"); b.type = "button"; b.dataset.style = s.id; b.setAttribute("data-theme", s.id);
      b.innerHTML = "<b></b><i></i>"; b.firstChild.textContent = s.name;
      b.onclick = function () { setStyle(s.id); sync(); }; st.appendChild(b);
    });
    REG.idioms.forEach(function (d) {
      var b = document.createElement("button"); b.type = "button"; b.className = "ds-tile"; b.dataset.idiom = d.id;
      b.setAttribute("data-tip", d.name + "\n\n" + d.summary); b.innerHTML = "<span></span>"; b.firstChild.textContent = d.name.toLowerCase();
      b.onclick = function () { setIdiom(d.id); sync(); }; id.appendChild(b);
    });
    node.appendChild(st); node.appendChild(id); sync(); return node;
  }
  /* first visit after the LOG look or the first Arzaghi layer: carry the choice over once */
  if (!store("arzaghi-style")) { var old = store("log.style") || store("arz.style"); if (old && has(REG.styles, old)) store("arzaghi-style", old); }
  if (!store("arzaghi-idiom")) { var oi = store("log.idiom"); if (oi && has(REG.idioms, oi)) store("arzaghi-idiom", oi); }
  restore();
  /* another tab or page changed the style */
  window.addEventListener("storage", function (e) { if (e.key === "arzaghi-style" || e.key === "arzaghi-idiom") restore(); });
  window.Arzaghi = { version: 3, release: "Arzaghi2.0", styles: REG.styles, idioms: REG.idioms, defaults: { style: REG.defaultStyle, idiom: REG.defaultIdiom },
    setStyle: setStyle, setIdiom: setIdiom, restore: restore, current: current, idiom: idiom, fontsHref: fontsHref, decay: decay, refresh: refresh,
    meter: meter, tips: tips, tipShow: tipShow, tipHide: tipHide, firstTime: firstTime, echo: echo, picker: picker };
})();
