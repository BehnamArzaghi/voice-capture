"""Sit (sit/): browser checks and screenshots. Run: python3 tests/test_sit.py   (screenshots in tests/shots/sit-*.png)

Standalone: it serves the repo and drives Chrome (Playwright), without the voice-capture fixture.
The page's test hooks: ?unit=N makes a "minute" last N ms; ?chunk=N makes the filler's pieces N s; ?nowatch=1 switches the foreground timer off, so only the
audio chain can ring the closing bell (what a locked phone leaves). The page's trace of what played is window.__sit.trace.
"""
import functools, http.server, json, os, shutil, socketserver, sys, threading, time, urllib.request
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
OUT = os.path.join(HERE, "shots"); os.makedirs(OUT, exist_ok=True)
FONT_DIR = os.path.expanduser("~/.cache/voicecap/fonts")
FONT_SHA = "cc5661d43cd4f9aad5567033a8e15ca28dc35c86"   # as tools/vc.py
FONTS = [("Newsreader", "ofl/newsreader/Newsreader[opsz,wght].ttf", "200 800"), ("EB Garamond", "ofl/ebgaramond/EBGaramond[wght].ttf", "400 800"),
         ("Fraunces", "ofl/fraunces/Fraunces[SOFT,WONK,opsz,wght].ttf", "100 900"), ("Hanken Grotesk", "ofl/hankengrotesk/HankenGrotesk[wght].ttf", "100 900"),
         ("Inter", "ofl/inter/Inter[opsz,wght].ttf", "100 900"), ("Bricolage Grotesque", "ofl/bricolagegrotesque/BricolageGrotesque[opsz,wdth,wght].ttf", "200 800"),
         ("Silkscreen", "ofl/silkscreen/Silkscreen-Regular.ttf", "400"), ("Space Mono", "ofl/spacemono/SpaceMono-Bold.ttf", "700"),
         ("Archivo Black", "ofl/archivoblack/ArchivoBlack-Regular.ttf", "400"), ("Space Grotesk", "ofl/spacegrotesk/SpaceGrotesk[wght].ttf", "300 700")]
STYLES = ["typewriter", "manuscript", "poster", "mission", "night", "score", "ticker", "plain"]

# Arzaghi.check from the Arzaghi2.0 bundle (version 4): the mechanical floor. This repo's arzaghi.js (version 3) does not carry it yet.
CHECK = r"""(root) => { root = root || document.body; var out = [], each = function (sel, fn) { Array.prototype.forEach.call(root.querySelectorAll(sel), fn); };
 function add(rule, pull, el, note) { if (el.closest && el.closest('[data-floor="ok"]')) return; out.push(rule + ": " + (el.id || el.className || el.tagName) + " (" + note + ")"); }
 function seen(el) { return !!(el.offsetParent || (el.getClientRects && el.getClientRects().length)); }
 each('input[type="range"]', function (el) { add("native slider", "Whole", el, "use Arzaghi.meter"); });
 each("[title]", function (el) { if (el.getAttribute("title")) add("title tooltip", "Whole", el, "use data-tip"); });
 each('dialog[open],[aria-modal="true"]', function (el) { if (seen(el)) add("modal dialog", "Here, Safe", el, "confirm in place; rely on undo"); });
 each('button,[role="button"],[role="slider"]', function (el) { if (!seen(el)) return; var txt = (el.textContent || "").trim(), lab = el.getAttribute("aria-label"), tip = el.getAttribute("data-tip");
   if (!txt && !lab && !tip) add("control with no name", "Reachable", el, "give it text or an aria-label");
   else if (!txt && !tip) add("icon control with no tip", "Findable", el, "add data-tip");
   if (el.hasAttribute("aria-pressed") && /^none$/i.test(txt || lab || "")) add("an option named none", "Once", el, "clicking the lit option again clears it"); });
 var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
 while ((n = w.nextNode())) { var t = n.nodeValue.trim(), pe = n.parentElement; if (!t || !pe || /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE)$/.test(pe.tagName)) continue;
   if (/^(null|undefined|NaN)+$/.test(t)) add("stray value on screen", "Once", pe, "filter empty values before rendering"); }
 each("*", function (el) { if (el.children.length || !seen(el) || el.scrollWidth <= el.clientWidth + 1) return; var cs = getComputedStyle(el);
   if (cs.textOverflow === "ellipsis" && cs.overflowX !== "visible" && !el.closest("[data-tip]")) add("text cut with an ellipsis", "Legible", el, "shorten the form, or give it room"); });
 return out; }"""


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    s = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=REPO)); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{s.server_address[1]}"


def fonts():
    """The styles' faces from github.com/google/fonts, so the screenshots show the real type. Missing files fall back to system faces."""
    os.makedirs(FONT_DIR, exist_ok=True); css = []
    for fam, path, wght in FONTS:
        dest = os.path.join(FONT_DIR, os.path.basename(path))
        if not os.path.exists(dest):
            try: urllib.request.urlretrieve(f"https://raw.githubusercontent.com/google/fonts/{FONT_SHA}/" + path.replace("[", "%5B").replace("]", "%5D"), dest)
            except Exception as e: print("  font not fetched:", fam, e); continue
        css.append(f'@font-face{{font-family:"{fam}";src:url("https://fonts.gstatic.com/{os.path.basename(path)}");font-weight:{wght};}}')
    return "\n".join(css)


class Check:
    def __init__(self): self.fails, self.n = [], 0
    def __call__(self, ok, what, got=None):
        self.n += 1; print(("  ok   " if ok else "  FAIL ") + what + ("" if ok or got is None else f"  (got {got})"))
        if not ok: self.fails.append(what)


def chrome():
    for c in ("google-chrome", "chromium", "chromium-browser"):
        if shutil.which(c): return shutil.which(c)
    return None


def main():
    base, css, ok = serve(), fonts(), Check()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=chrome(), args=["--autoplay-policy=no-user-gesture-required"])

        def page(w=390, h=844, mobile=True, store=None):
            ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1, has_touch=mobile, is_mobile=mobile, accept_downloads=True)
            ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, content_type="text/css", body=css))
            ctx.route("https://fonts.gstatic.com/**", lambda r: r.fulfill(path=os.path.join(FONT_DIR, r.request.url.rsplit("/", 1)[-1].replace("%5B", "[").replace("%5D", "]").replace("%2C", ",")), content_type="font/ttf", headers={"Access-Control-Allow-Origin": "*"}))
            if store: ctx.add_init_script("(() => { const s = %s; if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } })();" % json.dumps(store))
            pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "ERR_" not in m.text and "404" not in m.text else None)
            return ctx, pg, errs

        def trace(pg): return pg.evaluate("window.__sit.trace")
        def first(tr, what, piece=None): return next((e for e in tr if e["what"] == what and (piece is None or e.get("piece") == piece)), None)
        def wait_close(pg, secs):
            end = time.time() + secs
            while time.time() < end:
                if first(trace(pg), "close"): return True
                time.sleep(0.1)
            return False
        tingsha = {"sit.bell": json.dumps("tingsha"), "sit.len": "1"}

        # ---- 1. the audio chain alone rings the closing bell on time (a locked phone: no foreground timer)
        print("chain only (nowatch): opening bell, filler, closing bell")
        ctx, pg, errs = page(store=tingsha); pg.goto(base + "/sit/?unit=12000&nowatch=1"); pg.wait_for_function("window.__sit")
        pg.click("#go"); t0 = first(trace(pg), "play", "open")["t"]
        ok(pg.get_attribute("html", "data-sit") == "on", "a sit is running after Begin")
        ok(pg.inner_text("#go") == "End" and pg.inner_text("#unit") == "min left", "the control reads End, the unit reads min left")
        ok(wait_close(pg, 20), "the closing bell rang")
        tr = trace(pg); late = first(tr, "close")["t"] - (t0 + 12000)
        ok([e.get("piece") for e in tr if e["what"] == "play"] == ["open", "gap", "close"], "pieces in order: open, gap, close", [e.get("piece") for e in tr if e["what"] == "play"])
        ok(abs(late) < 600, "closing bell within 0.6 s of its time, by the chain alone", f"{late} ms")
        ok(not first(tr, "blocked"), "nothing was refused")
        pg.wait_for_function("document.documentElement.getAttribute('data-sit') === 'rest'", timeout=15000)
        ev = json.loads(pg.evaluate("localStorage.getItem('sit.log.v1')"))
        ok([e["k"] for e in ev] == ["begin", "end"] and ev[1].get("done") == 1, "the record holds the sit: begin, end (done)", ev)
        ok(pg.locator("#dots i.on").count() == 1 and pg.locator("#dots i").count() == 14, "today's mark is lit among fourteen")
        ok(pg.evaluate("localStorage.getItem('sit.run')") is None, "no running sit is left behind")
        # what it was for: asked once on the timer, with one suggestion before any name exists
        ok(pg.locator("#ask.on").count() == 1 and pg.inner_text("#askT") == "for" and [c.inner_text() for c in pg.locator("#askChips button").all()] == ["meditation", "+"], "the ended session asks what it was for: one suggestion and a +", pg.inner_text("#ask"))
        pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(OUT, "sit-asked.png"))
        pg.click("#askChips button >> nth=0"); ev = json.loads(pg.evaluate("localStorage.getItem('sit.log.v1')"))
        ok(ev[-1]["k"] == "for" and ev[-1]["v"] == "meditation" and ev[-1]["id"] == ev[0]["id"] and pg.get_attribute("#askChips button >> nth=0", "aria-pressed") == "true", "a tap names it, as an event, and the chip is lit", ev[-1])
        pg.click("#askChips button >> nth=1"); pg.keyboard.type("  Reading  Aloud "); pg.keyboard.press("Enter")
        ev = json.loads(pg.evaluate("localStorage.getItem('sit.log.v1')"))
        ok(ev[-1]["v"] == "reading aloud" and pg.inner_text("#num") == "1", "the + becomes a field; a typed name is kept in lower case, and Enter there starts no timer", ev[-1])
        ok([c.inner_text() for c in pg.locator("#askChips button").all()] == ["reading aloud", "+"] and pg.locator("#askChips input").count() == 0, "names no session uses drop out of the chips", [c.inner_text() for c in pg.locator("#askChips button").all()])
        fl = pg.evaluate(CHECK); ok(not fl, "floor check, the question showing", fl)
        pg.reload(); pg.wait_for_function("window.__sit"); ok(pg.locator("#ask.on").count() == 1, "the question is still there after a reload")
        pg.click("#go"); ok(pg.locator("#ask.on").count() == 0, "it leaves at the next Begin")
        ok(not errs, "no page errors", errs); ctx.close()

        print("chain only, filler in several pieces")
        ctx, pg, errs = page(store=tingsha); pg.goto(base + "/sit/?unit=20000&nowatch=1&chunk=3"); pg.wait_for_function("window.__sit")
        pg.click("#go"); t0 = first(trace(pg), "play", "open")["t"]
        ok(wait_close(pg, 28), "the closing bell rang"); tr = trace(pg); late = first(tr, "close")["t"] - (t0 + 20000)
        ok([e.get("piece") for e in tr if e["what"] == "play"] == ["open", "gap", "gap", "gap", "close"], "two whole pieces of filler, one cut to the time left, then the bell", [e.get("piece") for e in tr if e["what"] == "play"])
        ok(abs(late) < 600, "closing bell within 0.6 s of its time", f"{late} ms"); ok(not errs, "no page errors", errs); ctx.close()

        # ---- 2. the foreground timer cuts in when the bell is due while another piece still plays
        print("foreground timer")
        ctx, pg, errs = page(store=tingsha); pg.goto(base + "/sit/?unit=2500"); pg.wait_for_function("window.__sit")
        pg.click("#go"); t0 = first(trace(pg), "play", "open")["t"]
        ok(wait_close(pg, 8), "the closing bell rang"); late = first(trace(pg), "close")["t"] - (t0 + 2500)
        ok(abs(late) < 400, "closing bell within 0.4 s of its time", f"{late} ms"); ok(not errs, "no page errors", errs); ctx.close()

        # ---- 3. ending early, and taking it back; a reload mid-sit
        print("end, undo, reload")
        ctx, pg, errs = page(store={"sit.bell": json.dumps("tingsha"), "sit.len": "3"}); pg.goto(base + "/sit/?unit=4000"); pg.wait_for_function("window.__sit")
        pg.click("#go"); t0 = first(trace(pg), "play", "open")["t"]; time.sleep(1.2)
        pg.click("#go")
        ok(pg.get_attribute("html", "data-sit") == "rest" and "ended at 0 min" in pg.inner_text("#toast"), "End stops the sit and says so, with undo", pg.inner_text("#toast"))
        ok(pg.locator("#ask.on").count() == 0, "a session ended before its first minute is not asked about")
        pg.click("#toast button")
        ok(pg.get_attribute("html", "data-sit") == "on", "undo brings the sit back")
        time.sleep(0.8); pg.reload(); pg.wait_for_function("window.__sit")
        ok(pg.get_attribute("html", "data-sit") == "on" and pg.inner_text("#go") == "Arm bell", "after a reload the sit still runs and asks for one tap to arm the bell", pg.inner_text("#go"))
        pg.click("#go"); ok(pg.inner_text("#go") == "End", "armed")
        ok(wait_close(pg, 14), "the closing bell rang after undo and reload"); late = first(trace(pg), "close")["t"] - (t0 + 12000)
        ok(abs(late) < 600, "at the time first set", f"{late} ms")
        ev = json.loads(pg.evaluate("localStorage.getItem('sit.log.v1')"))
        ok([e["k"] for e in ev] == ["begin", "end", "resume", "end"] and ev[-1].get("done") == 1, "every step is an event: begin, end, resume, end", [e["k"] for e in ev])
        ok(not errs, "no page errors", errs); ctx.close()

        print("pause")
        ctx, pg, errs = page(store={"sit.bell": json.dumps("tingsha"), "sit.len": "3"}); pg.goto(base + "/sit/?unit=4000&nowatch=1"); pg.wait_for_function("window.__sit")
        ok(not pg.locator("#pause").is_visible(), "no Pause at rest")
        pg.click("#go"); t0 = first(trace(pg), "play", "open")["t"]; time.sleep(1.5)
        ok(pg.locator("#pause").is_visible() and pg.inner_text("#pause") == "Pause", "Pause sits beside End during a session")
        pg.click("#pause"); p0 = time.time(); n0 = pg.inner_text("#num")
        ok(pg.inner_text("#pause") == "Resume" and "paused" in pg.inner_text("#unit") and pg.get_attribute("html", "data-sit") == "on", "paused: it says so, and the control reads Resume", pg.inner_text("#unit"))
        time.sleep(5.5); ok(pg.inner_text("#num") == n0 and not first(trace(pg), "close"), "while paused the minutes stand still and no bell rings")
        pg.reload(); pg.wait_for_function("window.__sit"); ok(pg.inner_text("#pause") == "Resume" and pg.inner_text("#num") == n0, "a reload keeps it paused")
        fl = pg.evaluate(CHECK); ok(not fl, "floor check, paused", fl); pg.screenshot(path=os.path.join(OUT, "sit-paused.png"))
        gone = int(pg.evaluate("Date.now() - JSON.parse(localStorage.getItem('sit.run')).pausedAt")); r0 = int(pg.evaluate("Date.now()")); pg.click("#pause")
        ok(pg.inner_text("#pause") == "Pause" and pg.inner_text("#go") == "End", "Resume goes on")
        ok(wait_close(pg, 16), "the closing bell rang after the pause"); late = first(trace(pg), "close")["t"] - (t0 + 12000 + gone)
        ok(abs(late) < 700, "later by as long as the pause was, by the chain alone", f"{late} ms")
        ev = json.loads(pg.evaluate("localStorage.getItem('sit.log.v1')"))
        ok([e["k"] for e in ev] == ["begin", "pause", "unpause", "end"] and abs(ev[-1]["sat"] - 12000) < 5, "pause and resume are events; the time done leaves the pause out", [(e["k"], e.get("sat")) for e in ev])
        ok(not errs, "no page errors", errs); ctx.close()

        # ---- 4. the length, the bells, the record, export and import, the floor check, screenshots
        print("page")
        now = int(time.time() * 1000); day = 86400000; seed = []
        for i, (d, ln, sat, done) in enumerate([(0, 20, 20, 1), (1, 30, 30, 1), (1, 20, 12, 0), (3, 45, 45, 1), (4, 20, 20, 1), (8, 25, 25, 1)]):
            at = now - d * day - i * 1000 - 3 * 3600000 * (1 if d else 0) * 0
            seed += [{"t": at, "k": "begin", "id": f"s{i}", "len": ln, "bell": "bowl-large"}, {"t": at + sat * 60000, "k": "end", "id": f"s{i}", "sat": sat * 60000, "done": done, **({"late": 14.2} if i == 3 else {})}]
        seed += [{"t": now + 1 + i, "k": "for", "id": f"s{i}", "v": v} for i, v in ((0, "meditation"), (1, "reading"), (3, "meditation"))]
        seed.sort(key=lambda e: e["t"])
        ctx, pg, errs = page(store={"sit.log.v1": json.dumps(seed)}); pg.goto(base + "/sit/"); pg.wait_for_function("window.__sit"); pg.wait_for_timeout(700)
        ok(pg.inner_text("#num") == "20" and pg.inner_text("#go") == "Begin", "at rest: 20 min, Begin")
        pg.focus("#num"); pg.keyboard.press("ArrowUp"); pg.keyboard.press("ArrowRight"); ok(pg.inner_text("#num") == "26", "arrow keys: up one, right five", pg.inner_text("#num"))
        pg.keyboard.press("ArrowLeft"); pg.keyboard.press("ArrowDown")
        box = pg.locator("#num").bounding_box(); cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx, cy - 55, steps=6); pg.mouse.up()
        ok(pg.inner_text("#num") == "25", "dragging the number up 55 px adds five minutes", pg.inner_text("#num"))
        ok(pg.evaluate("localStorage.getItem('sit.len')") == "25", "the length is remembered")
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx, cy + 55, steps=6); pg.mouse.up()
        ok(pg.locator("#lenFirst").count() == 0 or "out" in (pg.get_attribute("#lenFirst", "class") or ""), "the first-time note for the length has gone once it was used")
        pg.click('#bells [data-bell="bowl-small"]'); pg.wait_for_timeout(300)
        ok(first(trace(pg), "play", "try") is not None and pg.get_attribute('#bells [data-bell="bowl-small"]', "aria-pressed") == "true", "a tap on a bell rings it and chooses it")
        ok(pg.evaluate("document.documentElement.scrollHeight <= innerHeight + 1"), "the rest page fits a 390 by 844 screen without scrolling", pg.evaluate("[document.documentElement.scrollHeight, innerHeight]"))
        ok(pg.locator("#dots i.on").count() == 5, "five of the last fourteen days are marked", pg.locator("#dots i.on").count())
        fl = pg.evaluate(CHECK); ok(not fl, "floor check, rest page", fl)
        pg.click("#recBtn"); pg.wait_for_timeout(600)
        ok(pg.inner_text("#recTotal") == "6 sessions · 2 h 32 min", "record: six sessions, 2 h 32 min (the one ended early counts its 12 minutes)", pg.inner_text("#recTotal"))
        ok(pg.locator("#recList .row").count() == 6 and "12 of 20 min" in pg.inner_text("#recList") and "bell 14.2 s late" in pg.inner_text("#recList"), "record: each session a row; early ends and late bells say so")
        ok([c.inner_text() for c in pg.locator("#recFor button").all()] == ["all", "meditation", "reading", "unnamed"], "record: a chip per name, most time first", [c.inner_text() for c in pg.locator("#recFor button").all()])
        ok(pg.locator("#recList .row .wh").count() == 3 and pg.inner_text("#recList .row >> nth=0 >> .wh") == "meditation", "record: a named session shows its name on its row")
        pg.click('#recFor button:has-text("reading")')
        ok(pg.inner_text("#recTotal") == "1 session · 30 min" and pg.locator("#recList .row").count() == 1, "record: a name's chip shows that name's sessions and total", pg.inner_text("#recTotal"))
        pg.click('#recFor button:has-text("meditation")'); ok(pg.inner_text("#recTotal") == "2 sessions · 1 h 05 min", "record: meditation alone", pg.inner_text("#recTotal"))
        pg.click('#recFor button:has-text("all")')
        pg.locator("#recList .row").first.click()
        ok(pg.locator("#recList .rowx").count() == 1 and pg.get_attribute("#recList .row >> nth=0", "aria-expanded") == "true" and pg.get_attribute('.rowx button:has-text("meditation")', "aria-pressed") == "true", "a tap on a row opens it in place: its name lit, the other names, a +, strike")
        fl = pg.evaluate(CHECK); ok(not fl, "floor check, record open with a row opened", fl)
        pg.screenshot(path=os.path.join(OUT, "sit-record.png"))
        pg.click('.rowx button:has-text("reading")'); ok(pg.inner_text("#recList .row >> nth=0 >> .wh") == "reading" and pg.locator("#recList .rowx").count() == 1, "the name is changed on the row, which stays open")
        pg.click('.rowx button:has-text("+")'); pg.keyboard.type("walking"); pg.keyboard.press("Enter")
        ok(pg.inner_text("#recList .row >> nth=0 >> .wh") == "walking" and pg.locator(".sheet.on").count() == 1, "a new name typed there is kept, and the record stays open")
        pg.click(".rowx .strike")
        ok(pg.inner_text("#recTotal") == "5 sessions · 2 h 12 min" and pg.locator("#recList .row[data-struck]").count() == 1 and pg.inner_text(".rowx .strike") == "restore", "strike takes a session out of the totals", pg.inner_text("#recTotal"))
        pg.click(".rowx .strike"); ok(pg.inner_text("#recTotal") == "6 sessions · 2 h 32 min", "restore brings it back")
        pg.locator("#recList .row").first.click(); ok(pg.locator("#recList .rowx").count() == 0, "a second tap closes the row")
        with pg.expect_download() as dl: pg.click("#exp")
        path = dl.value.path(); data = json.load(open(path))
        ok(data.get("app") == "sit" and len(data["events"]) == len(seed) + 4, "export: one file with every event", len(data.get("events", [])))
        keep = os.path.join(OUT, "sit-export.json"); shutil.copy(path, keep)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500); ok(pg.locator(".sheet.on").count() == 0, "Esc closes the record")
        pg.click("#lookBtn"); pg.wait_for_timeout(700)
        ok(pg.locator("#picker .az-styles button").count() == 8 and pg.locator("#picker .az-idioms button").count() == 2, "look: all eight styles and both idioms, from the registry")
        fl = pg.evaluate(CHECK); ok(not fl, "floor check, look open", fl)
        pg.screenshot(path=os.path.join(OUT, "sit-look.png")); pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
        ok(not errs, "no page errors", errs); ctx.close()

        ctx, pg, errs = page(); pg.goto(base + "/sit/"); pg.wait_for_function("window.__sit"); pg.click("#recBtn"); pg.wait_for_timeout(400)
        ok(pg.inner_text("#recTotal") == "no sessions yet" and pg.locator("#recFor button").count() == 0, "an empty record says so, with no name chips")
        pg.set_input_files("#impFile", keep); pg.wait_for_timeout(400)
        ok(pg.inner_text("#recTotal") == "6 sessions · 2 h 32 min" and "6 sessions added" in pg.inner_text("#toast"), "import on another phone brings the record over", pg.inner_text("#toast"))
        ok([c.inner_text() for c in pg.locator("#recFor button").all()] == ["all", "meditation", "reading", "walking", "unnamed"], "the names come with it", [c.inner_text() for c in pg.locator("#recFor button").all()])
        pg.set_input_files("#impFile", keep); pg.wait_for_timeout(400)
        ok(pg.inner_text("#recTotal") == "6 sessions · 2 h 32 min" and "nothing new" in pg.inner_text("#toast"), "importing the same file twice adds nothing")
        ok(not errs, "no page errors", errs); ctx.close(); os.remove(keep)

        # ---- screenshots: each style at rest and mid-sit (phone), the game idiom, a desktop
        print("screenshots")
        for st in STYLES:
            ctx, pg, errs = page(store={"arzaghi-style": st, "sit.log.v1": json.dumps(seed), "arzaghi-learned-sit-length": "1", "arzaghi-learned-sit-bell": "1"})
            pg.goto(base + "/sit/?unit=60000"); pg.wait_for_function("window.__sit"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(900)
            pg.screenshot(path=os.path.join(OUT, f"sit-rest-{st}.png"))
            ok(pg.evaluate("document.documentElement.scrollHeight <= innerHeight + 1"), f"{st}: fits the screen")
            pg.click("#go"); pg.wait_for_timeout(1200); pg.screenshot(path=os.path.join(OUT, f"sit-on-{st}.png"))
            ok(not errs, f"{st}: no page errors", errs); ctx.close()
        ctx, pg, errs = page(store={"arzaghi-style": "night", "arzaghi-idiom": "game", "sit.log.v1": json.dumps(seed)})
        pg.goto(base + "/sit/"); pg.wait_for_function("window.__sit"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, "sit-rest-night-game.png")); fl = pg.evaluate(CHECK); ok(not fl, "floor check, game idiom", fl); ctx.close()
        ctx, pg, errs = page(1440, 900, False, store={"sit.log.v1": json.dumps(seed)})
        pg.goto(base + "/sit/"); pg.wait_for_function("window.__sit"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(900)
        pg.hover("#recBtn"); pg.wait_for_timeout(500); ok(pg.locator(".ds-tip.on").count() == 1, "desktop: a tip on hover")
        pg.screenshot(path=os.path.join(OUT, "sit-rest-desktop.png")); ok(not errs, "desktop: no page errors", errs); ctx.close()
        b.close()
    print(f"\n{ok.n - len(ok.fails)}/{ok.n} passed"); return 1 if ok.fails else 0


if __name__ == "__main__":
    sys.exit(main())
