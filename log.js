/* LOG's look for the whole app (recorder, library, studio): the house look, LOG's eight style options and its two idioms
   (game: pixel frames; studio: rounded lines), as in Behnam's LOG app (https://claude.ai/artifact/TVxQGdFmDkQpJhpLA4HoLP).
   Load in <head> before the page's styles: it sets the colours before first paint. log.css maps them onto every variable the pages use.
   Keeps the old style API (window.ArzStyle: current, set, picker) so pages need no other change. */
(function () {
  var THEMES = [
    { id: "house", n: "LOG", bg: null },
    { id: "typewriter", n: "Typewriter", bg: "#F4D8CD", ink: "#2B1712", neutral: "#A1857C", accent: "#D9381E", font: "Newsreader", radius: "12px" },
    { id: "manuscript", n: "Manuscript", bg: "#F1ECE2", ink: "#1F1C18", neutral: "#A69F93", accent: "#B4532A", font: "EB Garamond", radius: "2px" },
    { id: "poster", n: "Poster", bg: "#2846C4", ink: "#FBF6EC", neutral: "#8D9EE3", accent: "#FFD23F", font: "Bricolage Grotesque", radius: "0px" },
    { id: "mission", n: "Mission", bg: "#FFFFFF", ink: "#1A1A1A", neutral: "#B9B4AC", accent: "#D92906", font: "Inter", radius: "0px" },
    { id: "night", n: "Night", bg: "#151413", ink: "#EEE7DA", neutral: "#6F6A62", accent: "#F2A541", font: "Fraunces", radius: "20px" },
    { id: "score", n: "Score", bg: "#D5E5C1", ink: "#1E2A17", neutral: "#83956F", accent: "#C2410C", font: "Fraunces", radius: "12px" },
    { id: "ticker", n: "Ticker", bg: "#F2B33D", ink: "#24180B", neutral: "#94723A", accent: "#6D1F59", font: "Hanken Grotesk", radius: "0px" },
    { id: "plain", n: "Plain", bg: "#151413", ink: "#EEE7DA", neutral: "#6F6A62", accent: "#F2A541", font: "Inter", radius: "2px" }
  ];
  var KEY = "log.style", IKEY = "log.idiom", ROOT = document.documentElement;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function find(id) { for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i]; return THEMES[0]; }
  function current() { return find(get(KEY) || "house").id; }
  function idiom() { return get(IKEY) === "studio" ? "studio" : "game"; }

  // colour arithmetic (LOG's)
  function rgb(x) { x = String(x).replace("#", ""); if (x.length === 3) x = x.replace(/./g, "$&$&"); return [0, 2, 4].map(function (i) { return parseInt(x.substr(i, 2), 16) || 0; }); }
  function hex(c) { return "#" + c.map(function (v) { return Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0"); }).join(""); }
  function mix(a, b, k) { var A = rgb(a), B = rgb(b); return hex(A.map(function (v, i) { return v + (B[i] - v) * k; })); }
  function rgba(x, a) { var c = rgb(x); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function lum(x) { var c = rgb(x).map(lin); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function muted(t) { var k = 0; while (k < 0.9 && contrast(mix(t.ink, t.bg, k + 0.02), t.bg) >= 4.7) k += 0.02; return mix(t.ink, t.bg, k); }

  var VARS = ["--paper", "--card", "--ink", "--ink2", "--ink3", "--line", "--acc", "--accsoft", "--acclit", "--on-acc", "--sans", "--serif", "--radius-arz", "color-scheme"];
  function fonts(name) {
    if (!name || name === "Inter" || document.querySelector('link[data-font="' + name + '"]')) return;
    var heavy = ["Newsreader", "EB Garamond", "Fraunces", "Bricolage Grotesque", "Hanken Grotesk"].indexOf(name) >= 0;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.setAttribute("data-font", name);
    l.href = "https://fonts.googleapis.com/css2?family=" + (heavy ? name.replace(/ /g, "+") + ":ital,wght@0,400;0,500;0,600;0,700;1,400" : name.replace(/ /g, "+")) + "&display=swap";
    document.head.appendChild(l);
  }
  /* LOG's pixel frame: a 12-px square drawn as an SVG, used with border-image */
  function frame(line, fill) {
    var r = function (x, y, w, h, c) { return "<rect x='" + x + "' y='" + y + "' width='" + w + "' height='" + h + "' fill='" + c + "'/>"; }, s = "";
    if (fill !== "none") s += r(1, 2, 10, 8, fill) + r(2, 1, 8, 10, fill);
    s += r(2, 0, 8, 1, line) + r(2, 11, 8, 1, line) + r(0, 2, 1, 8, line) + r(11, 2, 1, 8, line) + r(1, 1, 1, 1, line) + r(10, 1, 1, 1, line) + r(1, 10, 1, 1, line) + r(10, 10, 1, 1, line);
    return 'url("data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' shape-rendering='crispEdges'>" + s + "</svg>") + '")';
  }
  function cssv(k) { return getComputedStyle(ROOT).getPropertyValue(k).trim(); }
  function assets() {
    var ink = cssv("--ink") || "#1B1916", acc = cssv("--acc") || "#E0452A", paper = cssv("--paper") || "#F7F3EB";
    ROOT.style.setProperty("--px-btn", frame(ink, "none")); ROOT.style.setProperty("--px-pop", frame(ink, paper));
    ROOT.style.setProperty("--px-accb", frame(acc, acc)); ROOT.style.setProperty("--px-inv", frame(paper, paper));
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", paper);
  }
  function apply(id) {
    var t = find(id), st = ROOT.style; VARS.forEach(function (k) { st.removeProperty(k); });
    ROOT.setAttribute("data-log", t.id); ROOT.setAttribute("data-idiom", idiom());
    if (t.bg) {
      fonts(t.font); var dark = lum(t.bg) < 0.25;
      st.setProperty("--paper", t.bg); st.setProperty("--card", t.bg); st.setProperty("--ink", t.ink); st.setProperty("--ink2", mix(t.ink, t.bg, 0.2)); st.setProperty("--ink3", muted(t));
      st.setProperty("--line", rgba(t.ink, 0.18)); st.setProperty("--acc", t.accent); st.setProperty("--accsoft", rgba(t.accent, 0.14)); st.setProperty("--acclit", rgba(t.accent, 0.26));
      st.setProperty("--on-acc", contrast(t.accent, "#FFFFFF") >= contrast(t.accent, t.ink) ? "#FFFFFF" : t.ink);
      var f = '"' + t.font + '", system-ui, -apple-system, sans-serif'; st.setProperty("--sans", f); st.setProperty("--serif", f); st.setProperty("--radius-arz", t.radius); st.setProperty("color-scheme", dark ? "dark" : "light");
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", assets, { once: true }); else assets();
    document.dispatchEvent(new CustomEvent("log:style", { detail: t.id }));
    document.dispatchEvent(new CustomEvent("arz:style", { detail: t.id }));
  }
  function set(id) { put(KEY, id); apply(id); }
  function setIdiom(v) { put(IKEY, v); apply(current()); }
  /* picker(el): LOG's style options, each drawn in its own colours, and the two idioms */
  function picker(el) {
    el.innerHTML = ""; el.classList.add("log-pick"); el.setAttribute("role", "group"); el.setAttribute("aria-label", "Style");
    var row = document.createElement("div"); row.className = "log-ths";
    THEMES.forEach(function (t) {
      var b = document.createElement("button"); b.type = "button"; b.className = "log-th"; b.dataset.log = t.id; b.title = t.n; b.setAttribute("aria-label", t.n);
      var bg = t.bg || "#F7F3EB", ac = t.accent || "#E0452A"; b.style.setProperty("--c", bg); b.style.setProperty("--c2", ac);
      b.setAttribute("aria-pressed", String(t.id === current()));
      b.onclick = function () { set(t.id); [].forEach.call(row.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); name.textContent = t.n; };
      row.appendChild(b);
    });
    var name = document.createElement("div"); name.className = "log-thn"; name.textContent = find(current()).n;
    var opts = document.createElement("div"); opts.className = "log-opts";
    [["game", "pixel"], ["studio", "rounded"]].forEach(function (o) {
      var b = document.createElement("button"); b.type = "button"; b.dataset.idiom = o[0]; b.textContent = o[1]; b.setAttribute("aria-pressed", String(idiom() === o[0]));
      b.onclick = function () { setIdiom(o[0]); [].forEach.call(opts.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); };
      opts.appendChild(b);
    });
    el.appendChild(row); el.appendChild(name); el.appendChild(opts);
    return el;
  }
  /* a name drawn in cells, as LOG's title is */
  function pixelTitle(c, text, cell) {
    cell = cell || 2; var rows = 8, g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    g.font = "700 40px Inter, system-ui, sans-serif"; var capH = g.measureText("H").actualBoundingBoxAscent || 28, fs = (40 * rows) / capH;
    g.font = "700 " + fs + "px Inter, system-ui, sans-serif"; var W = Math.ceil(g.measureText(text).width + text.length) + 4, H = rows + 3;
    g.canvas.width = W; g.canvas.height = H; g.font = "700 " + fs + "px Inter, system-ui, sans-serif"; try { g.letterSpacing = "1px"; } catch (e) {}
    g.fillText(text, 1, rows + 1); var d = g.getImageData(0, 0, W, H).data;
    c.width = W * cell; c.height = H * cell; c.style.width = W * cell + "px"; c.style.height = H * cell + "px";
    var o = c.getContext("2d"); o.clearRect(0, 0, c.width, c.height); o.fillStyle = cssv("--ink") || "#1B1916";
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 96) o.fillRect(x * cell, y * cell, cell, cell);
  }
  apply(current());
  window.addEventListener("storage", function (e) { if (e.key === KEY || e.key === IKEY) apply(current()); });
  if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { apply(current()); });
  window.LOG = { themes: THEMES, current: current, set: set, idiom: idiom, setIdiom: setIdiom, picker: picker, frame: frame, pixelTitle: pixelTitle, refresh: assets };
  window.ArzStyle = { registry: { styles: THEMES }, current: current, set: set, picker: picker };
})();
