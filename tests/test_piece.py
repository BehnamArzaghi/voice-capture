"""A piece (tools/piece.py, piece/viewer.html): build one from the synthetic recording and check the page in a browser.

Run: python3 tests/test_piece.py   (screenshots in tests/shots/piece-*.png)

Standalone, like test_sit.py: it builds into tests/.fixture/piece_out, serves that folder alone (so the page is shown to read
nothing outside it) and drives Chrome (Playwright).
"""
import functools, http.server, json, os, shutil, socketserver, subprocess, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(REPO, "tools")); sys.path.insert(0, HERE)
import fixture, piece, vc  # noqa: E402

OUT = os.path.join(HERE, "shots"); os.makedirs(OUT, exist_ok=True)
WORK = os.path.join(fixture.OUT, "piece_work"); BUILT = os.path.join(fixture.OUT, "piece_out")


class Check:
    def __init__(self): self.fails, self.n = [], 0
    def __call__(self, ok, what, got=None):
        self.n += 1; print(("  ok   " if ok else "  FAIL ") + what + ("" if ok or got is None else f"  (got {got})"))
        if not ok: self.fails.append(what)


def serve(root):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_GET(self):   # byte ranges, as GitHub Pages serves them: without them a browser cannot seek in the sound
            rng = self.headers.get("Range"); path = self.translate_path(self.path)
            if not rng or not os.path.isfile(path): return super().do_GET()
            size = os.path.getsize(path); a, _, z = rng.split("=")[1].partition("-")
            a = int(a or 0); z = min(int(z) if z else size - 1, size - 1)
            self.send_response(206); self.send_header("Content-Type", self.guess_type(path)); self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {a}-{z}/{size}"); self.send_header("Content-Length", str(z - a + 1)); self.end_headers()
            with open(path, "rb") as f:
                f.seek(a)
                try: self.wfile.write(f.read(z - a + 1))
                except (BrokenPipeError, ConnectionResetError): pass
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    s = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=root)); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{s.server_address[1]}"


def work(look):
    """A recording's work folder as `notes.py render` has it, and a studio edits file: a look, one correction, one cut."""
    fx = fixture.make(); os.makedirs(WORK, exist_ok=True)
    shutil.copy(fx["captions"], f"{WORK}/captions.json")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", fx["audio"], "-ar", "48000", "-ac", "1", "-c:a", "flac", f"{WORK}/master.flac"], check=True)
    cap = json.load(open(fx["captions"])); W = cap["data"]["words"]
    k = next(i for i, w in enumerate(W) if w["w"].strip() == "concrescence,")
    edits = {"v": 1, "base": 1, "fixes": {str(k): "togetherness,"},
             "params": dict(look, denoise="off", cuts=[[W[40]["s"] - 0.02, W[44]["e"] + 0.02]])}
    json.dump(edits, open(f"{WORK}/edits.json", "w"))
    return fx, k, edits


def main():
    ok = Check()
    fx, k, edits = work({"preset": "Sunset", "sunAmb": 0})
    rep = piece.build(WORK, f"{WORK}/edits.json", "test-walk", BUILT)
    dest = rep["folder"]; P = json.load(open(f"{dest}/piece.json"))
    names = {f["path"] for f in rep["files"]}
    ok({"index.html", "piece.json", "voice.m4a", "cover.jpg", "engine.js", "sunset.js", "glyphs.js", "arzaghi.js", "arzaghi.css"} <= names, "the folder holds the page, the words, the sound, the cover and the engine", sorted(names))
    ok(any(n.startswith("fonts/") for n in names), "the look's font files are in the folder")
    ok(P["title"] == "Test walk" and P["subtitle"].startswith("creativity"), "the title splits at its colon", [P["title"], P["subtitle"]])
    ok(P["data"]["words"][k]["w"].strip() == "togetherness," and P["data"]["words"][k].get("fixed"), "a studio correction is in the words")
    ok("fixes" not in P["look"] and P["look"]["preset"] == "Sunset", "the look is the studio's, without the corrections list")
    ok([d["label"] for d in P["dials"]] == ["night", "texture", "flow", "wind", "voice"], "five dials on a ground", [d["label"] for d in P["dials"]])
    cut = sum(b - a for a, b in edits["params"]["cuts"])
    ok(abs(P["duration"] - (fx["duration"] - cut)) < 0.05, "the length leaves the cut out", P["duration"])
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f"{dest}/voice.m4a"], capture_output=True, text=True).stdout.strip()
    ok(abs(float(probe) - P["duration"]) < 0.15, "the sound is as long as the piece", probe)
    html = open(f"{dest}/index.html").read()
    ok("__TITLE__" not in html and "/*FACES*/" not in html and 'property="og:image" content="cover.jpg"' in html, "the page carries its title and share card")
    ok(not any(x in html for x in ("googleapis", "gstatic", "drive.google", "config.js", "shared.js")), "the page names no outside service and no sign-in")
    plain = piece.dials_for({"preset": "Plain"})
    ok(plain == [], "a plain look on a plain ground offers no dials", plain)
    ok([d["label"] for d in piece.dials_for({"preset": "Typewriter"})] == ["voice"], "an expressive look on a plain ground offers the voice dial alone")

    base = serve(dest)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=vc.chrome_path(), args=["--autoplay-policy=no-user-gesture-required", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        for name, w, h, mobile in (("phone", 390, 844, True), ("desktop", 1440, 900, False)):
            ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1, has_touch=mobile, is_mobile=mobile)
            pg = ctx.new_page(); errs, reqs = [], []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.on("request", lambda r: reqs.append(r.url))
            pg.on("response", lambda r: errs.append(f"{r.status} {r.url}") if r.status >= 400 else None)
            pg.goto(base + "/index.html"); pg.wait_for_function("window.__piece && !document.getElementById('go').disabled", timeout=30000)
            ok(pg.inner_text("#oh") == "Test walk" and "min" in pg.inner_text("#oby").lower(), f"{name}: the opening shows the title and the length")
            pg.wait_for_timeout(500); pg.screenshot(path=f"{OUT}/piece-{name}-open.png")
            ok(all(u.startswith(base) or u.startswith("data:") or u.startswith("blob:") for u in reqs), f"{name}: every request stays in the piece's folder", [u for u in reqs if not u.startswith(base)][:3])
            box = pg.evaluate("(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; })()")
            ok(box[0] <= box[2] + 1 and box[1] <= box[3] + 1 and abs(box[0] / box[1] - 16 / 9) < 0.02, f"{name}: the picture fits the window at its shape", box)
            pg.click("#go"); pg.wait_for_function("!document.getElementById('au').paused && document.getElementById('au').currentTime > 1.2", timeout=20000)
            ok("out" in pg.get_attribute("#open", "class"), f"{name}: play leaves the opening")
            ok(pg.evaluate("window.__piece.frameErr()") == "", f"{name}: frames draw without an error", pg.evaluate("window.__piece.frameErr()"))
            lit = pg.evaluate("(() => { const c = document.getElementById('cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 997 * 4) { s += d[i] + d[i + 1] + d[i + 2]; n++; } return s / n; })()")
            ok(lit > 12, f"{name}: the ground is drawn", lit)
            # the cut: past it, the picture's time runs ahead of the sound's by the cut's length
            pg.evaluate(f"document.getElementById('au').currentTime = {edits['params']['cuts'][0][0] + 3}"); pg.wait_for_timeout(300)
            d = pg.evaluate("window.__piece.recT() - document.getElementById('au').currentTime")
            ok(abs(d - cut) < 0.02, f"{name}: past a cut the words follow the recording's time", d)
            pg.evaluate("document.getElementById('au').pause()")
            # style: opens over the picture, dials act
            pg.click("#styleb"); pg.wait_for_timeout(350)
            ok(pg.evaluate("document.getElementById('stage').classList.contains('styled')") and pg.locator("#style .ds-meter").count() == 5, f"{name}: style opens with its five dials")
            ok(pg.locator("input[type=range]").count() == 0, f"{name}: no native slider")
            fit = pg.evaluate("(() => { const a = document.getElementById('style').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return [a.left - s.left, s.right - a.right, a.top - s.top]; })()")
            ok(fit[0] >= 0 and fit[1] >= 0 and fit[2] >= 0, f"{name}: the dials sit inside the picture's width", fit)
            if mobile:
                under = pg.evaluate("(() => { const a = document.getElementById('style').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return [a.top - s.bottom, innerHeight - a.bottom]; })()")
                ok(under[0] >= 0 and under[1] >= 0, "phone: upright, the dials sit under the picture and inside the window", under)
            pg.screenshot(path=f"{OUT}/piece-{name}-style.png")
            before = pg.evaluate("window.__piece.scene.P.sunNight")
            m = pg.locator("#style .ds-meter").nth(0); m.focus(); pg.keyboard.press("End"); pg.wait_for_timeout(250)
            ok(pg.evaluate("window.__piece.scene.P.sunNight") == 1 and before != 1, f"{name}: the night dial reaches the ground at once", [before, pg.evaluate("window.__piece.scene.P.sunNight")])
            ok(not pg.is_disabled("#made"), f"{name}: 'as made' wakes once a dial has moved")
            pg.screenshot(path=f"{OUT}/piece-{name}-night.png")
            w0 = pg.evaluate("window.__piece.scene.P.weightAmt")
            v = pg.locator("#style .ds-meter").nth(4); v.focus(); pg.keyboard.press("Home"); pg.wait_for_timeout(400)
            ok(pg.evaluate("window.__piece.scene.P.weightAmt") == 0 and w0 > 0, f"{name}: the voice dial at its plain end lays the words out again", [w0, pg.evaluate("window.__piece.scene.P.weightAmt")])
            ok(pg.evaluate("window.__piece.scene.P.sunNight") == 1, f"{name}: the ground's dial keeps its place through that")
            pg.click("#made"); pg.wait_for_timeout(300)
            ok(pg.evaluate("window.__piece.scene.P.sunNight") == before and pg.evaluate("window.__piece.scene.P.weightAmt") == w0 and pg.is_disabled("#made"), f"{name}: 'as made' puts every dial back")
            pg.click("#capb"); pg.wait_for_timeout(250)
            ok(pg.evaluate("window.__piece.captions") is False and pg.get_attribute("#capb", "aria-pressed") == "false" and pg.evaluate("window.__piece.frameErr()") == "", f"{name}: captions off leaves the ground drawing")
            pg.screenshot(path=f"{OUT}/piece-{name}-nocaptions.png")
            pg.click("#capb")
            # the line: a press moves through the recording; the arrows step
            pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
            ok(not pg.evaluate("document.getElementById('stage').classList.contains('styled')"), f"{name}: Esc closes style")
            r = pg.evaluate("(() => { const r = document.getElementById('trk').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
            pg.mouse.click(r[0] + r[2] * 0.5, r[1] + r[3] / 2); pg.wait_for_timeout(250)
            frac = pg.evaluate("document.getElementById('au').currentTime / document.getElementById('au').duration")
            ok(abs(frac - 0.5) < 0.03, f"{name}: a press on the line goes there", frac)
            if not mobile:
                t0 = pg.evaluate("document.getElementById('au').currentTime"); pg.locator("body").press("ArrowRight"); pg.wait_for_timeout(150)
                ok(abs(pg.evaluate("document.getElementById('au').currentTime") - t0 - 5) < 0.2, "desktop: the right arrow steps 5 s")
                pg.locator("body").press(" "); pg.wait_for_timeout(300)
                ok(not pg.evaluate("document.getElementById('au').paused"), "desktop: Space plays", pg.evaluate("[document.activeElement.tagName, document.activeElement.id, document.getElementById('stage').className]"))
                pg.locator("body").press(" ")
            # the end: the opening comes back
            pg.evaluate("(() => { const a = document.getElementById('au'); a.currentTime = a.duration - 0.4; a.play(); })()")
            pg.wait_for_function("document.getElementById('au').ended", timeout=15000); pg.wait_for_timeout(300)
            ok("out" not in (pg.get_attribute("#open", "class") or "") and pg.inner_text("#gol").lower() == "again", f"{name}: at the end the opening returns with 'again'")
            ok(not errs, f"{name}: no page errors", errs[:3])
            ctx.close()
        b.close()
    print(f"\n{ok.n - len(ok.fails)} of {ok.n} passed")
    sys.exit(1 if ok.fails else 0)


if __name__ == "__main__":
    main()
