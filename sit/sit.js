/* Sit: a sitting timer on Arzaghi2.0.

   Brief (the three lines design/README asks for before building)
   1. Material: the sit (its length, its elapsing, its two bells) and the record of sits.
   2. Attention: a finger on the phone. On a computer the pointer, and the arrow keys (up and down one minute, left and right five).
   3. Never lost: the record. Every begin, end, name, strike and import is an event with a time; what shows is a replay of the events.

   What a session was for (16 Dec 2026): when a timer ends, the page asks once, beside the number, with the names already in use
   as chips and a + that becomes a field. The same chips sit under a session's row in the record. A name is an event ("for").

   The one property that must hold: the closing bell rings on time, with the screen dimmed or locked.
   How: every sound of a sit goes through one <audio> element that never stops playing between the two bells
   (opening bell, near-silent filler, closing bell). A page that is playing audio keeps running when the screen
   locks, so the hand-over from filler to bell does not depend on timers. A foreground timer backs it up, and on
   coming back to the page a bell that is due rings at once. The record notes how late a bell was.

   Test hooks (tests/test_sit.py): ?unit=2000 makes a "minute" last 2 s; ?nowatch=1 switches the foreground timer
   off so only the audio chain can ring the closing bell, as on a locked phone; ?chunk=3 makes the filler's pieces 3 s long. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var Q = new URLSearchParams(location.search);
  var UNIT = Math.max(200, +Q.get("unit") || 60000);
  var WATCH = Q.get("nowatch") !== "1";
  var MIN = 1, MAX = 180, CHUNK = Math.max(1, +Q.get("chunk") || 300), GRACE = 8000;
  var BELLS = [
    { id: "bowl-large", name: "large bowl" },
    { id: "bowl-small", name: "small bowl" },
    { id: "temple-bell", name: "temple bell" },
    { id: "tingsha", name: "tingsha" }
  ];
  var noop = function () {};

  /* ---------------------------------------------------------------- what is kept on this device */
  function get(k, fb) { try { var v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v); } catch (e) { return fb; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) {} }
  var len = Math.min(MAX, Math.max(MIN, Math.round(+get("sit.len", 20)) || 20));
  var bell = get("sit.bell", BELLS[0].id); if (!BELLS.some(function (b) { return b.id === bell; })) bell = BELLS[0].id;
  var events = get("sit.log.v1", []); if (!Array.isArray(events)) events = [];
  function log(e) { e.t = e.t || Date.now(); events.push(e); if (!put("sit.log.v1", events)) toast("could not save on this device"); return e; }

  /* the record: a replay of the events */
  function sits() {
    var by = {}, out = [];
    events.forEach(function (e) {
      if (!e || !e.id) return; var s = by[e.id];
      if (e.k === "begin") { if (!s) { s = by[e.id] = { id: e.id, at: e.t, len: e.len, unit: e.unit || 60000, bell: e.bell, open: true }; out.push(s); } }
      else if (!s) return;
      else if (e.k === "end") { s.open = false; s.sat = e.sat; s.done = !!e.done; s.late = e.late || 0; s.unheard = !!e.unheard; }
      else if (e.k === "resume") { s.open = true; delete s.sat; }
      else if (e.k === "for") s.what = e.v || "";
      else if (e.k === "strike") s.struck = true;
      else if (e.k === "restore") s.struck = false;
    });
    return out;
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------------------------------------------------------------- sound: one element, never idle during a sit */
  var player = new Audio(); player.preload = "auto"; player.setAttribute("playsinline", "");
  var ready = {}, longUrl = null, lastUrl = null, piece = "";
  var T = window.__sit = { trace: [] };                      // what played and when; the tests read it
  function trace(what, more) { var o = { what: what, t: Date.now() }; if (more) for (var k in more) o[k] = more[k]; T.trace.push(o); if (T.trace.length > 200) T.trace.shift(); }
  function bellSrc(id) { return ready[id] || "bells/" + id + ".mp3"; }
  function preload(id) {
    if (ready[id]) return;
    fetch("bells/" + id + ".mp3").then(function (r) { if (!r.ok) throw 0; return r.blob(); })
      .then(function (b) { ready[id] = URL.createObjectURL(b); }).catch(noop);
  }
  /* filler between the bells: 16-bit mono at 8 kHz, one step of noise (about -90 dB, below hearing) so it is audio and not a gap */
  function filler(seconds) {
    var sr = 8000, n = Math.max(1, Math.round(seconds * sr)), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), s = new Int16Array(buf, 44, n), i;
    function str(o, x) { for (var j = 0; j < x.length; j++) v.setUint8(o + j, x.charCodeAt(j)); }
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
    for (i = 0; i < n; i++) s[i] = (i * 7919) % 3 - 1;
    return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  }
  var seq = 0;
  function play(src, what) {
    var mine = ++seq; piece = what; trace("play", { piece: what });
    player.src = src; var p;
    try { p = player.play(); } catch (e) { blocked(what); return; }
    if (p && p.catch) p.catch(function () { if (seq === mine) blocked(what); });   // a piece replaced before it started is not a refusal
  }
  function blocked(what) { trace("blocked", { piece: what }); if (run) { run.need = true; paint(); } }
  function quiet() { piece = ""; try { player.pause(); } catch (e) {} }

  /* the next piece of a running sit, chosen by the clock each time so nothing drifts */
  function next() {
    if (!run || run.rung || run.pausedAt) return;
    var rem = (run.endAt - Date.now()) / 1000;
    if (rem <= 0.06) return ringClose();
    if (lastUrl) { URL.revokeObjectURL(lastUrl); lastUrl = null; }
    if (rem > CHUNK + 5) play(longUrl || (longUrl = filler(CHUNK)), "gap");
    else play(lastUrl = filler(rem), "gap");
  }
  player.addEventListener("ended", function () {
    trace("ended", { piece: piece });
    if (run && !run.rung) next();
    else if (run && run.rung) finish();
    else piece = "";
  });
  /* a call, an alarm or the lock screen's pause button can stop the element mid-sit: start it again where it can */
  player.addEventListener("pause", function () {
    if (!run || run.rung || run.pausedAt || player.ended || !piece) return; var mine = seq;
    setTimeout(function () { if (run && !run.rung && !run.pausedAt && seq === mine && player.paused && !player.ended) { var p = player.play(); if (p && p.catch) p.catch(function () { if (seq === mine) blocked(piece); }); } }, 400);
  });
  function session() {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: "Sit", artist: run ? run.len + " min" : "" });
      ["play", "pause", "stop", "seekbackward", "seekforward", "previoustrack", "nexttrack"].forEach(function (a) {
        try { navigator.mediaSession.setActionHandler(a, a === "play" ? function () { player.play().catch(noop); } : noop); } catch (e) {}
      });
    } catch (e) {}
  }

  /* the screen is kept awake through a sit; locked by hand, the audio chain still carries the bell */
  var lock = null;
  function awake(on) {
    if (on) { if (lock || !("wakeLock" in navigator)) return;
      navigator.wakeLock.request("screen").then(function (l) { lock = l; l.addEventListener("release", function () { if (lock === l) lock = null; }); if (!run) awake(false); }).catch(noop); }
    else if (lock) { var l = lock; lock = null; l.release().catch(noop); }
  }

  /* ---------------------------------------------------------------- a sit */
  var run = get("sit.run", null), wd = 0, tick = 0, undo = null, beganAt = 0;
  var asked = get("sit.ask", null);                        // the session last ended, still to be named: {id, t}
  function ask(id) { asked = id ? { id: id, t: Date.now() } : null; if (asked) put("sit.ask", asked); else drop("sit.ask"); }
  function keep() { if (run) put("sit.run", { id: run.id, at: run.at, endAt: run.endAt, len: run.len, bell: run.bell, paused: run.paused || 0, pausedAt: run.pausedAt || 0 }); else drop("sit.run"); }
  function watch() {
    clearTimeout(wd); clearInterval(tick);
    if (!run) return;
    tick = setInterval(paintTime, Math.min(1000, UNIT / 4));
    if (WATCH && !run.rung && !run.pausedAt) wd = setTimeout(due, Math.max(0, run.endAt - Date.now()));
  }
  function due() { if (!run || run.rung || run.pausedAt) return; if (Date.now() >= run.endAt - 60) ringClose(); else watch(); }

  function begin() {
    if (run) return;
    var now = Date.now();
    run = { id: uid(), at: now, endAt: now + len * UNIT, len: len, bell: bell };
    play(bellSrc(bell), "open");                           // first, inside the tap
    beganAt = now; log({ t: now, k: "begin", id: run.id, len: len, bell: bell, unit: UNIT === 60000 ? undefined : UNIT });
    ask(null); keep(); session(); awake(true); hideToast(); watch(); paint();
  }
  function arm() { if (!run || run.rung) return; run.need = false; next(); session(); awake(true); paint(); }
  function ringClose() {
    if (!run || run.rung) return;
    var now = Date.now(), late = Math.max(0, Math.round((now - run.endAt) / 100) / 10);
    run.rung = true; clearTimeout(wd);
    log({ t: now, k: "end", id: run.id, sat: run.endAt - run.at - (run.paused || 0), done: 1, late: late >= 1 ? late : undefined });
    drop("sit.run"); trace("close", { late: late }); ask(run.id);
    play(bellSrc(run.bell), "close"); paint();
    setTimeout(function () { if (run && run.rung) finish(); }, 40000);   // if the bell never reports its end
  }
  function finish() { if (!run || !run.rung) return; if (run.need) return; run = null; piece = ""; awake(false); watch(); paint(); }
  function endEarly() {
    if (!run || run.rung) return;
    if (Date.now() - beganAt < 700) return;                 // a second tap of the same press is not an end
    var now = Date.now(), was = run, sat = (was.pausedAt || now) - was.at - (was.paused || 0);   // time paused is not time done
    quiet(); log({ t: now, k: "end", id: was.id, sat: sat, done: 0 });
    run = null; keep(); awake(false); watch(); ask(sat >= UNIT ? was.id : null); paint();
    undo = was;
    toast("ended at " + Math.floor(sat / UNIT) + " min", "undo", function () {
      if (!undo) return; var u = undo; undo = null;
      log({ k: "resume", id: u.id }); run = u; run.need = false; ask(null); keep(); watch(); paint();
      if (run.pausedAt) return;                             // ended while paused: back to paused
      if (Date.now() >= run.endAt) ringClose(); else { next(); session(); awake(true); }
    }, GRACE, function () { undo = null; });
  }
  /* pause: the sound stops and the time left stands still; on resume the end moves later by as long as the pause was */
  function pauseToggle() {
    if (!run || run.rung) return; var now = Date.now(); if (now - beganAt < 700) return;
    if (!run.pausedAt) { run.pausedAt = now; quiet(); clearTimeout(wd); awake(false); log({ t: now, k: "pause", id: run.id }); keep(); watch(); paint(); return; }
    var d = now - run.pausedAt; run.endAt += d; run.paused = (run.paused || 0) + d; run.pausedAt = 0; run.need = false;
    log({ t: now, k: "unpause", id: run.id }); keep(); next(); session(); awake(true); watch(); paint();
  }
  /* coming back to the page: a bell that is due rings now; a sit whose page was closed is closed in the record */
  function back() {
    if (!run || run.pausedAt) return;
    if (!run.rung && Date.now() >= run.endAt) { if (WATCH) ringClose(); return; }
    awake(true);
    watch();
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") back(); });
  window.addEventListener("pageshow", back);
  /* a bell the page was not allowed to start rings at the next touch */
  document.addEventListener("pointerdown", function () {
    if (run && run.rung && run.need) { run.need = false; play(bellSrc(run.bell), "close"); }
  }, true);

  /* ---------------------------------------------------------------- the page */
  var num = $("num"), unit = $("unit"), go = $("go"), pauseB = $("pause");
  function setLen(v) { v = Math.min(MAX, Math.max(MIN, Math.round(v))); if (v === len) return; len = v; put("sit.len", len); paint(); }
  function left() { return Math.max(1, Math.ceil((run.endAt - (run.pausedAt || Date.now())) / UNIT)); }
  function paintTime() { if (!run) return; if (!run.rung) { var m = String(left()); if (num.textContent !== m) num.textContent = m; num.setAttribute("aria-valuetext", m + " minutes left"); } }
  function paint() {
    var st = !run ? "rest" : run.rung ? "closing" : "on";
    root.setAttribute("data-sit", st);
    if (st === "rest") { num.textContent = String(len); unit.textContent = "min"; go.textContent = "Begin"; }
    else if (st === "on") { num.textContent = String(left()); unit.textContent = run.pausedAt ? "min left · paused" : "min left"; go.textContent = run.need && !run.pausedAt ? "Arm bell" : "End"; }
    else { num.textContent = String(run.len); unit.textContent = run.need ? "min done · tap for the bell" : "min done"; go.textContent = "End"; }
    go.classList.toggle("primary", st === "rest" || (st === "on" && !!run.need && !run.pausedAt));
    pauseB.textContent = run && run.pausedAt ? "Resume" : "Pause"; pauseB.classList.toggle("primary", !!(run && run.pausedAt));
    num.setAttribute("aria-valuenow", st === "rest" ? len : run.len); num.setAttribute("aria-valuetext", num.textContent + " minutes");
    num.setAttribute("aria-readonly", String(st !== "rest"));
    [].forEach.call($("bells").children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.bell === bell)); });
    dots(); paintAsk();
  }
  go.addEventListener("click", function () { if (!run) begin(); else if (run.need && !run.rung && !run.pausedAt) arm(); else endEarly(); });
  pauseB.addEventListener("click", pauseToggle);

  /* the length is set on the number itself: drag up or down, the wheel, the arrow keys */
  var dr = null;
  num.addEventListener("pointerdown", function (e) { if (run) return; dr = { y: e.clientY, v: len }; try { num.setPointerCapture(e.pointerId); } catch (x) {} num.classList.add("held"); });
  num.addEventListener("pointermove", function (e) {
    if (!dr) return; if (e.pointerType === "mouse" && !(e.buttons & 1)) return dragEnd();
    setLen(dr.v + Math.round((dr.y - e.clientY) / 11));
  });
  function dragEnd() { dr = null; num.classList.remove("held"); }
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) { num.addEventListener(n, dragEnd); });
  num.addEventListener("wheel", function (e) { if (run) return; e.preventDefault(); setLen(len + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  document.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    var open = document.querySelector(".sheet.on"), t = e.target, inCtl = t && t.closest && t.closest("button, input, .sheet");
    if (open) return;
    var step = { ArrowUp: 1, ArrowDown: -1, ArrowRight: 5, ArrowLeft: -5, PageUp: 10, PageDown: -10 }[e.key];
    if (step && !run && (!inCtl || t === num)) { e.preventDefault(); setLen(len + step); learned("sit-length"); }
    else if (e.key === "Home" && !run && t === num) { e.preventDefault(); setLen(MIN); }
    else if (e.key === "End" && !run && t === num) { e.preventDefault(); setLen(MAX); }
    else if ((e.key === "Enter" || e.key === " ") && !inCtl) { e.preventDefault(); if (!run) begin(); else if (run.need && !run.rung && !run.pausedAt) arm(); else if (e.key === " ") pauseToggle(); }
    else if (e.key === "Escape" && run && !run.rung) { e.preventDefault(); endEarly(); }
  });
  function learned(key) { var n = document.querySelector('[data-first="' + key + '"]'); if (n && !n.classList.contains("out")) { try { localStorage.setItem("arzaghi-learned-" + key, "1"); } catch (e) {} n.classList.add("out"); } }

  /* bells: a chip is its name; a tap rings it and chooses it */
  BELLS.forEach(function (b) {
    var c = document.createElement("button"); c.type = "button"; c.className = "ds-tile chip"; c.dataset.bell = b.id;
    c.innerHTML = "<span></span>"; c.firstChild.textContent = b.name;
    c.addEventListener("click", function () { if (run) return; bell = b.id; put("sit.bell", bell); play(bellSrc(bell), "try"); preload(bell); paint(); });
    $("bells").appendChild(c);
  });

  /* ---------------------------------------------------------------- what a session was for */
  function names() {                                      // the names in use, newest first; one suggestion before there are any
    var seen = {}, out = [];
    sits().filter(function (s) { return !s.open && s.what; }).sort(function (a, b) { return b.at - a.at; }).forEach(function (s) { if (!seen[s.what]) { seen[s.what] = 1; out.push(s.what); } });
    return out.length ? out : ["meditation"];
  }
  function sitOf(id) { return sits().filter(function (s) { return s.id === id; })[0]; }
  function chipOf(text) { var c = document.createElement("button"); c.type = "button"; c.className = "ds-tile chip"; c.innerHTML = "<span></span>"; c.firstChild.textContent = text; return c; }
  /* chips for one session: a tap names it, a tap on the lit one takes the name off, + becomes a field */
  function namer(host, id, after) {
    var s = sitOf(id); host.innerHTML = ""; if (!s) return;
    var list = names().slice(0, 6); if (s.what && list.indexOf(s.what) < 0) list.unshift(s.what);
    function set(v) { log({ k: "for", id: id, v: v }); after(); }
    list.forEach(function (n) {
      var c = chipOf(n); c.setAttribute("aria-pressed", String(n === s.what));
      c.addEventListener("click", function () { set(n === s.what ? "" : n); }); host.appendChild(c);
    });
    var plus = chipOf("+"); plus.setAttribute("aria-label", "Another name"); plus.setAttribute("data-tip", "another\n\ntype what it was for");
    plus.addEventListener("click", function () {
      var f = document.createElement("input"), done = false; f.type = "text"; f.className = "name-in"; f.maxLength = 24; f.placeholder = "what for";
      f.setAttribute("aria-label", "What it was for"); f.setAttribute("autocapitalize", "none"); f.setAttribute("autocomplete", "off"); f.setAttribute("enterkeyhint", "done");
      function end(keepIt) {
        if (done) return; done = true; var v = f.value.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 24);
        if (f.parentNode) f.parentNode.removeChild(f);    // out first, so the chips can be drawn again
        if (keepIt && v) set(v); else after();
      }
      f.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); end(true); } else if (e.key === "Escape") { e.preventDefault(); end(false); } });
      f.addEventListener("blur", function () { end(true); });
      host.replaceChild(f, plus); f.focus();
    });
    host.appendChild(plus);
  }
  /* the question on the timer: once, for the session that just ended; gone at the next Begin or after three hours */
  var askKey = "";
  function paintAsk() {
    var box = $("ask"), s = asked && Date.now() - asked.t < 3 * 3600000 ? sitOf(asked.id) : null;
    if (!s || s.open || s.struck) { box.classList.remove("on"); askKey = ""; if (asked && !s) ask(null); return; }
    var key = s.id + "|" + (s.what || "") + "|" + names().join(",");
    if (key === askKey || $("askChips").querySelector("input")) return;
    askKey = key; $("askT").textContent = s.done ? "for" : mins(s) + " min for";
    namer($("askChips"), s.id, function () { askKey = ""; paintAsk(); });
    box.classList.add("on");
  }

  /* ---------------------------------------------------------------- the record */
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function counted(s) { return !s.open && !s.struck && s.sat >= s.unit; }
  function mins(s) { return s.done ? s.len : Math.floor(s.sat / s.unit); }
  function span(m) { var h = Math.floor(m / 60), r = m % 60; return h ? h + " h " + (r < 10 ? "0" : "") + r + " min" : r + " min"; }
  function dots() {
    var host = $("dots"), on = {}, i, d = new Date(); sits().forEach(function (s) { if (counted(s)) on[dayKey(s.at)] = 1; });
    host.innerHTML = ""; d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 13);
    for (i = 0; i < 14; i++) { var el = document.createElement("i"); if (on[dayKey(d.getTime())]) el.className = "on"; host.appendChild(el); d.setDate(d.getDate() + 1); }
  }
  function dayName(t) { return new Date(t).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }).replace(/[.,]/g, "").toLowerCase(); }
  function clock(t) { return new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).toLowerCase(); }
  var recFor = null, openRow = null;                       // the record's filter (null all, "" unnamed, or a name) and the row opened
  function drawRecord() {
    var all = sits().filter(function (s) { return !s.open; }).sort(function (a, b) { return b.at - a.at; });
    var per = {}, bare = 0; all.filter(counted).forEach(function (s) { if (s.what) per[s.what] = (per[s.what] || 0) + mins(s); else bare++; });
    var named = Object.keys(per).sort(function (a, b) { return per[b] - per[a]; });
    if (recFor !== null && (recFor === "" ? !(bare && named.length) : !(recFor in per))) recFor = null;
    var fh = $("recFor"); fh.innerHTML = ""; fh.hidden = !named.length;
    if (named.length) [[null, "all"]].concat(named.map(function (n) { return [n, n]; }), bare ? [["", "unnamed"]] : []).forEach(function (o) {
      var c = chipOf(o[1]); c.setAttribute("aria-pressed", String(recFor === o[0]));
      c.addEventListener("click", function () { recFor = o[0]; drawRecord(); }); fh.appendChild(c);
    });
    var shown = all.filter(function (s) { return recFor === null || (s.what || "") === recFor; });
    var good = shown.filter(counted), total = good.reduce(function (n, s) { return n + mins(s); }, 0);
    $("recTotal").textContent = good.length ? good.length + (good.length === 1 ? " session · " : " sessions · ") + span(total) : "no sessions yet";
    var host = $("recList"), day = ""; host.innerHTML = "";
    shown.forEach(function (s) {
      var k = dayKey(s.at);
      if (k !== day) { day = k; var h = document.createElement("p"); h.className = "day ds-label"; h.textContent = dayName(s.at); host.appendChild(h); }
      var r = document.createElement("button"); r.type = "button"; r.className = "row"; r.dataset.id = s.id; r.setAttribute("aria-expanded", String(openRow === s.id));
      if (s.struck) r.setAttribute("data-struck", "");
      [["tm", clock(s.at)], ["ln", s.done ? s.len + " min" : mins(s) + " of " + s.len + " min"], ["wh", s.what || ""],
        ["nt", s.unheard ? "bell unconfirmed" : s.late ? "bell " + s.late + " s late" : ""]].forEach(function (c) {
        if (!c[1]) return; var x = document.createElement("span"); x.className = c[0]; x.textContent = c[1]; r.appendChild(x);
      });
      r.addEventListener("click", function () { openRow = openRow === s.id ? null : s.id; drawRecord(); });
      host.appendChild(r);
      if (openRow !== s.id) return;
      var x = document.createElement("div"), l = document.createElement("span"), ch = document.createElement("div"), st = chipOf(s.struck ? "restore" : "strike");
      x.className = "rowx"; l.className = "ds-label"; l.textContent = "for"; ch.className = "ds-tiles chips"; ch.setAttribute("role", "group"); ch.setAttribute("aria-label", "What it was for");
      namer(ch, s.id, function () { drawRecord(); askKey = ""; paintAsk(); });
      st.classList.add("strike"); st.addEventListener("click", function () { log({ k: s.struck ? "restore" : "strike", id: s.id }); drawRecord(); dots(); paintAsk(); });
      x.appendChild(l); x.appendChild(ch); x.appendChild(st); host.appendChild(x);
    });
  }
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  $("exp").addEventListener("click", function () {
    var text = JSON.stringify({ app: "sit", v: 1, at: new Date().toISOString(), events: events }, null, 1), name = "sit-record-" + stamp() + ".json", file = null;
    try { file = new File([text], name, { type: "application/json" }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(noop); return; }
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast("record exported");
  });
  $("imp").addEventListener("click", function () { $("impFile").click(); });
  $("impFile").addEventListener("change", function () {
    var f = this.files && this.files[0]; this.value = ""; if (!f) return;
    f.text().then(function (text) {
      var d = JSON.parse(text); if (!d || d.app !== "sit" || !Array.isArray(d.events)) throw 0;
      var have = {}, n = 0; events.forEach(function (e) { have[e.k + "|" + e.id + "|" + e.t] = 1; });
      d.events.forEach(function (e) { if (!e || !e.k || !e.id || !e.t || have[e.k + "|" + e.id + "|" + e.t]) return; events.push(e); if (e.k === "begin") n++; });
      events.sort(function (a, b) { return a.t - b.t; }); put("sit.log.v1", events); drawRecord(); dots(); askKey = ""; paintAsk();
      toast(n ? n + (n === 1 ? " session added" : " sessions added") : "nothing new in that file");
    }).catch(function () { toast("not a Sit record"); });
  });

  /* ---------------------------------------------------------------- sheets, notes, the toast */
  function sheetOf(id, before) {
    var el = $(id), bg = $("bg");
    function close() { el.classList.remove("on"); if (!document.querySelector(".sheet.on")) bg.classList.remove("on"); }
    UI.sheet(el, { close: close });
    return { open: function () { if (run) return; if (before) before(); el.classList.add("on"); bg.classList.add("on"); }, close: close };
  }
  var recSheet = sheetOf("recSheet", drawRecord), lookSheet = sheetOf("lookSheet", function () { if (!$("picker").firstChild) Arzaghi.picker($("picker")); });
  $("bg").addEventListener("click", function () { recSheet.close(); lookSheet.close(); });
  $("recBtn").addEventListener("click", recSheet.open);
  $("lookBtn").addEventListener("click", lookSheet.open);
  $("info").addEventListener("click", function () {
    var on = this.getAttribute("aria-expanded") !== "true"; this.setAttribute("aria-expanded", String(on));
    [].forEach.call(document.querySelectorAll(".wrap .note-i"), function (n) { n.classList.toggle("on", on); });
  });
  Arzaghi.firstTime("sit-length", $("lenFirst"), num);
  Arzaghi.firstTime("sit-bell", $("bellFirst"), $("bells"));
  Arzaghi.firstTime("sit-record", $("recFirst"), $("recList"));
  Arzaghi.tips(document);

  var tEl = $("toast"), tT = 0, tGone = null;
  function hideToast() { clearTimeout(tT); tEl.classList.remove("on"); if (tGone) { var g = tGone; tGone = null; g(); } }
  function toast(msg, act, fn, ms, gone) {
    hideToast(); tEl.firstElementChild.textContent = msg; var b = tEl.lastElementChild;
    b.hidden = !act; b.textContent = act || ""; b.onclick = act ? function () { tGone = null; hideToast(); fn(); } : null;
    tGone = gone || null; tEl.classList.add("on"); tT = setTimeout(hideToast, ms || 2600);
  }

  /* ---------------------------------------------------------------- start */
  if (run && run.id && run.endAt) {
    if (!run.pausedAt && Date.now() >= run.endAt) {       // the page was closed before the bell: close the sit in the record, bell unconfirmed
      log({ k: "end", id: run.id, sat: run.endAt - run.at - (run.paused || 0), done: 1, unheard: 1 }); run = null; drop("sit.run");
    } else { run.need = !run.pausedAt; watch(); }          // paused stays paused; Resume is the tap that lets the bell sound                   // still running: the bell needs one tap to be allowed to sound
  } else run = null;
  sits().forEach(function (s) { if (s.open && (!run || run.id !== s.id)) log({ k: "end", id: s.id, sat: Math.min(Date.now() - s.at, s.len * s.unit), done: Date.now() - s.at >= s.len * s.unit ? 1 : 0, unheard: 1 }); });
  preload(bell); paint();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(noop);
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(noop);
})();
