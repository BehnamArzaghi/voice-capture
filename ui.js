/* Small interaction helpers both pages share, following the Arzaghi2.0 principles (design/README copies; principles.md, motion.md):
   sheets that can be dragged away, confirmation in place ("sure? tap again"), size changes animated from where things were (FLIP),
   and the i behind a section. Window.UI. */
(function () {
  "use strict";
  var root = document.documentElement;
  /* focus rings only for the keyboard: a pointer press hides them (html.ptr) until Tab moves the focus again. Chrome otherwise
     shows them on clicked controls after any shortcut key. */
  document.addEventListener("pointerdown", function () { root.classList.add("ptr"); }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Tab") root.classList.remove("ptr"); }, true);
  function ms(name, fb) { var v = getComputedStyle(root).getPropertyValue(name).trim(); var n = parseFloat(v); return isNaN(n) ? fb : /ms$/.test(v) ? n : /s$/.test(v) ? n * 1000 : n; }
  function reduced() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function game() { return root.getAttribute("data-idiom") === "game"; }
  function ease(kind) { var v = getComputedStyle(root).getPropertyValue(kind === "in" ? "--i-ease" : kind === "out" ? "--i-ease-leave" : "--i-ease-move").trim(); return v || "ease"; }

  /* sheet(el, opts): a bottom sheet's grab drags it; past a third of its height (or a quick flick) it closes. Esc closes too.
     opts.close() is the page's own close; opts.bg the scrim, which closes on a tap. */
  function sheet(el, opts) {
    opts = opts || {}; var grab = el.querySelector(".grab"), y0 = 0, t0 = 0, dy = 0, on = false;
    if (grab) {
      grab.addEventListener("pointerdown", function (e) { on = true; y0 = e.clientY; t0 = performance.now(); dy = 0; grab.setPointerCapture(e.pointerId); el.classList.add("dragging"); e.preventDefault(); });
      grab.addEventListener("pointermove", function (e) { if (!on) return; dy = Math.max(0, e.clientY - y0); el.style.setProperty("--drag", dy + "px"); });
      var end = function () { if (!on) return; on = false; el.classList.remove("dragging"); var v = dy / Math.max(1, performance.now() - t0);
        if (dy > el.offsetHeight / 3 || (v > 0.6 && dy > 24)) { if (opts.close) opts.close(); requestAnimationFrame(function () { el.style.removeProperty("--drag"); }); }
        else el.style.removeProperty("--drag"); };
      grab.addEventListener("pointerup", end); grab.addEventListener("pointercancel", end);
    }
    if (opts.bg) opts.bg.addEventListener("click", function () { if (opts.close) opts.close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && el.classList.contains("on") && !e.defaultPrevented && opts.close) { e.preventDefault(); opts.close(); } });
  }

  /* sure(btn, fn): a destructive control asks once, in its own place: the first tap turns it into "sure? tap again" for a few seconds */
  function sure(btn, fn, word) {
    if (btn.classList.contains("sure")) { clearTimeout(btn._sure); btn.classList.remove("sure"); btn.textContent = btn._was; fn(); return; }
    btn._was = btn.textContent; btn.textContent = word || "sure? tap again"; btn.classList.add("sure");
    clearTimeout(btn._sure); btn._sure = setTimeout(function () { btn.classList.remove("sure"); btn.textContent = btn._was; }, 3200);
  }

  /* flip(el, change): change the content, then animate the box from its old size and place to the new one (motion.md: size changes
     animate from where things were). Returns the animation, if any. */
  function flip(el, change) {
    if (!el || el.hidden || reduced()) { change(); return null; }
    var a = el.getBoundingClientRect(); change(); var b = el.getBoundingClientRect();
    if (!a.width || !b.width || (Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1 && Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1)) return null;
    var g = game(), dur = ms("--duration-settle", 380) * (g ? 0.6 : 0.8);
    try {
      return el.animate([{ clipPath: "inset(0 " + Math.max(0, b.width - a.width) + "px " + Math.max(0, b.height - a.height) + "px 0)", transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px)" },
                         { clipPath: "inset(0 0 0 0)", transform: "none" }], { duration: dur, easing: g ? "steps(6)" : ease("move") });
    } catch (e) { return null; }
  }

  /* arrive / leave: a card or note comes in (opacity, a short rise toward the reader) and goes out at two-thirds of the time */
  function arrive(el, from) {
    el.hidden = false; if (reduced()) return;
    var g = game(), dy = from === "below" ? 8 : from === "above" ? -8 : 0;
    try { el.animate([{ opacity: 0, transform: "translateY(" + dy + "px) scale(" + (g ? 1 : 0.985) + ")" }, { opacity: 1, transform: "none" }],
      { duration: ms("--duration-word", 220) * (g ? 1.2 : 1), easing: g ? "steps(4)" : ease("in") }); } catch (e) {}
  }
  function leave(el, done) {
    if (el.hidden) { if (done) done(); return; }
    if (reduced()) { el.hidden = true; if (done) done(); return; }
    var g = game(), an;
    try { an = el.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(4px)" }], { duration: ms("--duration-word", 220) * 0.67, easing: g ? "steps(3)" : ease("out") }); } catch (e) {}
    var fin = function () { el.hidden = true; if (done) done(); };
    if (an) an.onfinish = fin; else fin();
  }

  /* info(btn, note): the section's i. On desktop it is also a tip; on a phone a tap opens the line in place. */
  function info(btn, note) {
    btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", function () { var o = !note.classList.contains("on"); note.classList.toggle("on", o); btn.setAttribute("aria-expanded", String(o)); });
  }

  window.UI = { ms: ms, reduced: reduced, game: game, sheet: sheet, sure: sure, flip: flip, arrive: arrive, leave: leave, info: info };
})();
