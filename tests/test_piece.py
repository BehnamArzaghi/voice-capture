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
    ok(P["fonts"][0] == "Fraunces" and len(P["fonts"]) == len(vc.FONT_FILES) and len(set(P["fonts"])) == len(P["fonts"]) and {f["family"] for f in P["faces"]} >= set(P["fonts"]), "the look's face and every other are offered, with their files", P["fonts"])
    ok("style.js" in names, "the style script is in the folder")
    ok(P.get("music") is None and "music.m4a" not in names, "no added sound, no music file")
    E2 = dict(edits, render={"at": 1, "params": dict(edits["params"], sunNight=0.9, cuts=[])})
    json.dump(E2, open(f"{WORK}/edits2.json", "w"))
    r2 = json.load(open(piece.build(WORK, f"{WORK}/edits2.json", "test-walk-r", BUILT, look="render")["folder"] + "/piece.json"))
    E4 = dict(edits, params=dict(edits["params"], sway=0.6, glow=0.3)); json.dump(E4, open(f"{WORK}/edits4.json", "w"))
    r5 = json.load(open(piece.build(WORK, f"{WORK}/edits.json", "test-walk-say", BUILT, music_db=-3, says=[W0 + "=" + W0.upper()])["folder"] + "/piece.json")) if (W0 := next((str(w.get("w") or "").strip() for w in json.load(open(rep["folder"] + "/piece.json"))["data"]["words"] if [str(x.get("w") or "").strip() for x in json.load(open(rep["folder"] + "/piece.json"))["data"]["words"]].count(str(w.get("w") or "").strip()) == 1 and str(w.get("w") or "").strip().isalpha()), "")) else None
    ok(r5 is not None and r5["musicDb"] == -3 and any(str(w.get("w") or "").strip() == W0.upper() and w.get("fixed") for w in r5["data"]["words"]), "--say puts one caption right on the page, --music-db sets the level the music starts at")
    r4 = json.load(open(piece.build(WORK, f"{WORK}/edits4.json", "test-walk-g", BUILT, sets={"glow": 1})["folder"] + "/piece.json"))
    ok(r4["look"]["sway"] == 0 and r4["look"]["glow"] == 1, "sway is held at zero in a piece; --set gives the piece's default its own glow", [r4["look"].get("sway"), r4["look"].get("glow")])
    r3 = json.load(open(piece.build(WORK, f"{WORK}/edits2.json", "test-walk-s", BUILT)["folder"] + "/piece.json"))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{WORK}/master.flac", "-ar", "24000", f"{WORK}/low.m4a"], check=True)
    try: piece.build(WORK, f"{WORK}/edits.json", "test-walk-low", BUILT, audio=f"{WORK}/low.m4a"); refused = False
    except SystemExit as e: refused = "listening copy" in str(e)
    ok(refused and not os.path.exists(f"{BUILT}/test-walk-low/piece.json"), "a 24 kHz voice file is refused: a piece is built from the master")
    ok(piece.build(WORK, f"{WORK}/edits.json", "test-walk-low", BUILT, audio=f"{WORK}/low.m4a", low_ok=True)["folder"], "unless the low rate is allowed by name")
    ok(r3["look"].get("sunNight") == edits["params"].get("sunNight"), "by default the look is the studio's current one, whatever a render request holds", [r3["look"].get("sunNight")])
    ok(r2["look"]["sunNight"] == 0.9 and r2["look"]["cuts"] == edits["params"]["cuts"], "--look render: the look is the render request's; the cuts stay the studio's", [r2["look"].get("sunNight"), r2["look"].get("cuts")])
    cut = sum(b - a for a, b in edits["params"]["cuts"])
    ok(abs(P["duration"] - (fx["duration"] - cut)) < 0.05, "the length leaves the cut out", P["duration"])
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f"{dest}/voice.m4a"], capture_output=True, text=True).stdout.strip()
    ok(abs(float(probe) - P["duration"]) < 0.15, "the sound is as long as the piece", probe)
    html = open(f"{dest}/index.html").read()
    ok("__TITLE__" not in html and "/*FACES*/" not in html and 'property="og:image" content="cover.jpg"' in html, "the page carries its title and share card")
    ok(not any(x in html for x in ("googleapis", "gstatic", "drive.google", "config.js", "shared.js")), "the page names no outside service and no sign-in")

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
            # the subtitle and the knob's line of words each lie on a plate like a knob's note; no sliders are on the page
            pg.wait_for_function("window.__piece.plates().length === 2", timeout=6000)
            pl = pg.evaluate("window.__piece.plates()"); ok(len(pl) == 2 and all(p[2] > 40 and p[3] > 8 for p in pl) and pg.evaluate("typeof window.__piece.style.frame") == "function" and pg.evaluate("!document.querySelector('[data-tune]')") and pg.evaluate("window.__piece.tune.fill") > 0, f"{name}: the subtitle and the hint each have a plate, and no sliders show", pl)
            ok(all(u.startswith(base) or u.startswith("data:") or u.startswith("blob:") for u in reqs), f"{name}: every request stays in the piece's folder", [u for u in reqs if not u.startswith(base)][:3])
            box = pg.evaluate("(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; })()")
            ok(((box[0] >= box[2] - 1 and box[1] >= box[3] - 1 and (abs(box[0] - box[2]) < 2 or abs(box[1] - box[3]) < 2)) if mobile else (box[0] <= box[2] + 1 and box[1] <= box[3] + 1)) and abs(box[0] / box[1] - (9 / 16 if mobile else 16 / 9)) < 0.02, f"{name}: the picture fits the window at its shape (tall on a phone held upright)", box)
            ok(pg.locator("#trk, #play, .pb").count() == 0, f"{name}: no play bar and no play button")
            # the knob that begins: a press elsewhere begins nothing; a tap on the knob shakes it, and three taps bring "(drag and release)"; the title can be tugged while the knob stays; a drag of the knob tugs the title; let go, the talk begins and the title goes to seed, thrown back against the pull
            ok(pg.locator("#gob").count() == 1 and pg.get_attribute("#gob", "aria-label") == "drag and release to begin", f"{name}: a knob to pull stands where the play mark was")
            pg.mouse.click(w * 0.7, h * 0.3); pg.wait_for_timeout(500)
            gb = pg.evaluate("(() => { const r = document.getElementById('gob').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
            for _ in range(3): pg.mouse.click(gb[0], gb[1]); pg.wait_for_timeout(250)
            ok(pg.evaluate("document.getElementById('au').paused") and "out" not in (pg.get_attribute("#open", "class") or "") and pg.evaluate("__piece.hint.txt") == "(drag and release)", f"{name}: presses, on the picture or on the knob, do not begin; after three taps the words ask for a drag", pg.evaluate("[__piece.hint.taps, __piece.hint.txt]"))
            if not mobile:
                tbx = pg.evaluate("(() => { const s = __piece.scene, c = document.getElementById('cv').getBoundingClientRect(), b = __piece.titleBoxes()[0]; return [c.left + (b.x + b.w / 2) * c.width / s.W, c.top + (b.y + b.h / 2) * c.height / s.H]; })()")
                pg.mouse.move(tbx[0], tbx[1]); pg.mouse.down(); pg.mouse.move(tbx[0] + 40, tbx[1] + 30, steps=4); pg.wait_for_timeout(200)
                tg = [pg.evaluate("__piece.mesh.live"), pg.evaluate("__piece.go.goo")]; pg.mouse.up(); pg.wait_for_timeout(200)
                ok(tg[0] and abs(tg[1]["x"]) < 0.5 and abs(tg[1]["y"]) < 0.5, f"{name}: the title can be tugged and the knob stays as it is", tg)
                pg.wait_for_timeout(1500)
                # a release the knob never hears (19 Dec 2026, a trackpad: "a click/drag that is too quick becomes sticky and the mouse won't release"): the browser reports a move with no button and no pointerup reaches the knob
                cdp = ctx.new_cdp_session(pg); mv = lambda kind, x, y, held: cdp.send("Input.dispatchMouseEvent", {"type": kind, "x": x, "y": y, "button": "left" if held or kind != "mouseMoved" else "none", "buttons": held, "clickCount": 0 if kind == "mouseMoved" else 1})
                mv("mouseMoved", gb[0], gb[1], 0); mv("mousePressed", gb[0], gb[1], 1); mv("mouseMoved", gb[0] + 5, gb[1], 1); mv("mouseMoved", gb[0] + 10, gb[1], 1)
                sh = [pg.evaluate("__piece.mesh.held"), pg.evaluate("__piece.go.goo.held")]; mv("mouseMoved", gb[0] + 11, gb[1] + 1, 0)
                for k in range(5): mv("mouseMoved", gb[0] + 11 - 4 * k, gb[1] + 60 - 12 * k, 0); pg.wait_for_timeout(30)      # the pointer comes back over the knob with nothing held
                sl = [pg.evaluate("__piece.mesh.held"), pg.evaluate("__piece.go.goo.held"), pg.evaluate("__piece.exit.t0 == null && document.getElementById('stage').classList.contains('closed')")]
                ok(sh[0] and sh[1] and not sl[0] and not sl[1] and sl[2], f"{name}: a short pull of the knob whose release is never heard lets go at the first move with no button, and begins nothing", [sh, sl])
                pg.wait_for_function("!__piece.mesh.live", timeout=60000)
            else:      # a finger: the browser must leave the drag to the piece (19 Dec 2026: "multiple drags that don't register"; a mouse never meets the page's touch-action)
                tbx = pg.evaluate("(() => { const s = __piece.scene, c = document.getElementById('cv').getBoundingClientRect(), b = __piece.titleBoxes()[0]; return [c.left + (b.x + b.w / 2) * c.width / s.W, c.top + (b.y + b.h / 2) * c.height / s.H]; })()")
                cdp = ctx.new_cdp_session(pg); tp = lambda kind, x=None, y=None: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if x is None else [{"x": x, "y": y, "id": 1}]})
                tp("touchStart", tbx[0], tbx[1])
                for k in range(1, 11): tp("touchMove", tbx[0] + 1 * k, tbx[1] + 4 * k); pg.wait_for_timeout(16)      # 41 px: a small tug, under the far pull that begins
                fh = pg.evaluate("__piece.mesh.held"); tp("touchEnd"); pg.wait_for_timeout(200)
                ok(fh and not pg.evaluate("__piece.mesh.held") and pg.evaluate("__piece.exit.t0 == null && document.getElementById('stage').classList.contains('closed')"), f"{name}: a finger's small downward drag on the title tugs it and begins nothing (the browser does not take it for a scroll)", fh)
                pg.wait_for_function("!__piece.mesh.live", timeout=60000)
            pg.mouse.move(gb[0], gb[1]); pg.mouse.down(); pg.mouse.move(gb[0] - 25, gb[1] + 5, steps=2); pg.mouse.move(gb[0] - 80, gb[1] + 15, steps=2); pg.wait_for_timeout(150)
            kd = [pg.evaluate("__piece.mesh.held"), pg.evaluate("__piece.go.goo")]
            ok(kd[0] and kd[1]["held"], f"{name}: a drag of the knob stretches it and takes hold of the title", kd)
            pg.mouse.up()
            sd = pg.evaluate("(() => { const P = __piece.puff(); let bx = 0; for (const s of P) bx += s.bx; return [P.length, bx / Math.max(1, P.length)]; })()")
            pg.wait_for_function("!document.getElementById('au').paused && document.getElementById('au').currentTime > 1.2", timeout=20000)
            ok("out" in pg.get_attribute("#open", "class") and sd[0] > 50 and sd[1] > 0, f"{name}: let go, the talk begins and the title goes to seed, thrown back against the pull", sd)
            ok(pg.evaluate("window.__piece.frameErr()") == "", f"{name}: frames draw without an error", pg.evaluate("window.__piece.frameErr()"))
            lit = pg.evaluate("(() => { const c = document.getElementById('cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 997 * 4) { s += d[i] + d[i + 1] + d[i + 2]; n++; } return s / n; })()")
            ok(lit > 12, f"{name}: the ground is drawn", lit)
            # the cut: past it, the picture's time runs ahead of the sound's by the cut's length
            pg.evaluate(f"document.getElementById('au').currentTime = {edits['params']['cuts'][0][0] + 3}"); pg.wait_for_timeout(300)
            d = pg.evaluate("window.__piece.recT() - document.getElementById('au').currentTime")
            ok(abs(d - cut) < 0.02, f"{name}: past a cut the words follow the recording's time", d)
            pg.mouse.click(w * 0.7, h * 0.5); pg.wait_for_timeout(200)
            ok(pg.evaluate("document.getElementById('au').paused"), f"{name}: a press on the picture pauses")
            pg.wait_for_timeout(400)
            # paused, the play knob stands where the words would: its glass made in the words' pass, its window over it; one play knob, the marks per face retired
            pk = pg.evaluate("""(() => { const p = window.__piece, a = p.pk.at, n = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) k++; return k / (c.width * c.height); };
                return [a ? [a.x, a.y, a.s] : null, p.pk.inWords, n(p.play.glass), n(p.play.win), typeof p.style.mark, typeof p.style.markKind, typeof p.style.playMark]; })()""")
            ok(pk[0] and pk[1] and pk[0][2] > 20 and pk[2] > 0.08 and pk[3] > 0.02 and pg.evaluate("window.__piece.waiting()") and pg.evaluate("window.__piece.frameErr()") == "", f"{name}: paused, the play knob stands where the words would", pk)
            ok(pk[4] == "undefined" and pk[6] == "function", f"{name}: one play knob everywhere, the marks per face retired", pk[4:])   # markKind is back, for the frame of the opening's plates only
            # the knob that opens the rest is an eye in the place of "style": it looks toward the hand near it, and over it blinks to the word and back
            ok(pg.evaluate("(() => { const e = window.__piece.eye; return !!e && document.getElementById('styleb').contains(e.node) && getComputedStyle(e.node).pointerEvents === 'none'; })()"), f"{name}: an eye knob lies in the style button")
            if not mobile:
                er = pg.evaluate("(() => { const r = window.__piece.eye.node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; })()")
                pg.mouse.move(er[0] + 150, er[1] + 90, steps=3); pg.wait_for_timeout(700); g1 = pg.evaluate("[window.__piece.eyeState.gx, window.__piece.eyeState.gy]")
                pg.mouse.move(er[0] + 900, er[1] + 600, steps=3); pg.wait_for_timeout(900); g2 = pg.evaluate("[window.__piece.eyeState.gx, window.__piece.eyeState.gy]")
                ok(g1[0] > 0.2 and g1[1] < -0.1 and abs(g2[0]) < 0.05 and abs(g2[1]) < 0.05, f"{name}: the eye looks toward the hand near it and lets it go far off", [g1, g2])
                pg.mouse.move(er[0], er[1], steps=2)
                try: pg.wait_for_function("window.__piece.eyeState.show === 'word'", timeout=3000); w1 = True
                except Exception: w1 = False
                pg.mouse.move(er[0] + 900, er[1] + 600, steps=2)
                try: pg.wait_for_function("window.__piece.eyeState.show === 'eye' && !window.__piece.eyeState.bl", timeout=5000); w2 = True
                except Exception: w2 = False
                ok(w1 and w2 and pg.evaluate("window.__piece.eyeState.n") >= 2, f"{name}: over the eye it blinks to the word 'style', then blinks back", [w1, w2])
            # the words are tugged through a sprung mesh (paused: the play mark stands in for them): they go with the hand, never leave the picture, ring back and creep home
            if pg.evaluate("!!(window.SUN && +window.__piece.scene.P.sun)") and not mobile:
                box = pg.evaluate("(() => { const r = document.getElementById('cv').getBoundingClientRect(), s = window.__piece.scene, y = s.P.position == null ? 0.5 : +s.P.position; return [r.left + r.width / 2, r.top + r.height * y, r.width, r.height, s.W / r.width]; })()")
                ok(not pg.evaluate("window.__piece.mesh.live") and pg.locator("#tug").count() == 0, f"{name}: at rest the mesh is idle, and a build without --tune has no sliders")
                pg.mouse.move(box[0], box[1]); pg.mouse.down(); pg.mouse.move(box[0] + 40, box[1] + 30, steps=4); pg.mouse.move(box[0] + 80, box[1] + 60, steps=4); pg.wait_for_timeout(900)
                at = pg.evaluate("(() => { const s = window.__piece.scene, y = s.P.position == null ? 0.5 : +s.P.position; return [window.__piece.mesh.at(s.W / 2, s.H * y), window.__piece.mesh.at(s.W * 0.03, s.H * 0.03)]; })()")
                ok(pg.evaluate("window.__piece.mesh.held") and 0.4 * 80 * box[4] < at[0][0] < 1.2 * 80 * box[4] and at[0][1] > 0 and abs(at[1][0]) < 0.25 * at[0][0] and pg.evaluate("document.getElementById('au').paused"), f"{name}: the words under the hand go with it, the far corner barely, and the drag does not play", at)
                pg.mouse.up(); pg.wait_for_function("!window.__piece.mesh.live", timeout=60000)
                ok(pg.evaluate("window.__piece.mesh.far") == 0, f"{name}: let go, the mesh comes to rest where it was")
                pg.mouse.move(box[0], box[1]); pg.mouse.down(); pg.mouse.move(box[0] + box[2] * 0.3, box[1] + box[3] * 0.4, steps=5); pg.mouse.move(box[0] + box[2] * 2, box[1] + box[3] * 3, steps=5); pg.wait_for_timeout(900)
                pg.screenshot(path=f"{OUT}/piece-{name}-pulled.png")
                far0 = pg.evaluate("window.__piece.mesh.far")
                ok(pg.evaluate("window.__piece.mesh.inside") and far0 > 100, f"{name}: pulled far past the corner, no point of the mesh leaves the picture", far0)
                pg.mouse.up(); pg.wait_for_timeout(1200); far1 = pg.evaluate("window.__piece.mesh.far")
                ok(0.05 * far0 < far1 < 0.9 * far0 and pg.evaluate("window.__piece.frameErr()") == "", f"{name}: a second after a long pull part of it is still being given back", [far0, far1])
                pg.wait_for_function("!window.__piece.mesh.live", timeout=90000)
            # style: the ball (weather and matter), the faces, two wheels
            nb = pg.evaluate("window.__piece.eyeState.n || 0"); pg.click("#styleb"); pg.wait_for_timeout(350)
            ok(pg.evaluate("window.__piece.eyeState.n || 0") > nb, f"{name}: a click on the eye blinks it, and the knobs come down")
            # the knobs going by spin the eye; it slows to rest, blinks a few times, looks to one side and the other, and is the hand's again
            dz = pg.evaluate("!!window.__piece.eyeState.dz"); mb = pg.evaluate("window.__piece.eyeState.ball || 0"); m1 = pg.evaluate("window.__piece.eyeState.turn || 0")   # the roll: already past looking backwards, on its way to three whole turns
            xs = []
            for _ in range(40):
                pg.wait_for_timeout(100); xs.append(pg.evaluate("window.__piece.eyeState.dz ? window.__piece.eyeState.gx : null"))
                if xs[-1] is None: break
            tail = [x for x in xs[-12:] if x is not None]
            ok(dz and m1 > 3.14 and mb > 1.57 and pg.evaluate("window.__piece.eyeState.ball") is None and pg.evaluate("window.__piece.eyeState.turn") is None and xs[-1] is None and pg.evaluate("window.__piece.eyeState.n || 0") >= nb + 4 and tail and min(tail) < -0.3 and max(tail) > 0.3, f"{name}: the knobs roll the eye right round, which comes to rest, blinks three times and looks to both sides", [dz, round(m1, 2), len(xs)])
            ok(pg.locator("#style .pinfo").count() >= 3 and pg.evaluate("[...document.querySelectorAll('#style .pinfo span')].every((n) => getComputedStyle(n).opacity === '0')") and pg.evaluate("document.querySelectorAll('#style [data-tip].pball').length") == 0, f"{name}: what a control is stands beside it in the clear, unseen until the pointer is on it; no dark tip box")
            ok("Fraunces" in pg.evaluate("getComputedStyle(document.getElementById('styleb')).fontFamily"), f"{name}: the word style is set in the face chosen", pg.evaluate("getComputedStyle(document.getElementById('styleb')).fontFamily"))
            ok(pg.evaluate("document.getElementById('stage').classList.contains('styled')") and pg.locator("#style .pball:not(.pdie):not(.pgoo)").count() == 3 and pg.locator("#style .ds-meter").count() == 0, f"{name}: style opens with three balls and no dials")
            ok(pg.locator("#style .pdie").count() == 1 and pg.evaluate("window.__piece.piece.fonts.length") > 4 and pg.evaluate("document.getElementById('fname').textContent") == "fraunces", f"{name}: the faces are on one die of twenty sides, the face as made toward the eye") ; ok(pg.evaluate("window.__piece.faces.held === false && getComputedStyle(document.querySelector('#fname')).opacity === '0'"), f"{name}: the face's name does not float beside the die at rest"); ok(pg.evaluate("window.__piece.faces.sides") == 20, f"{name}: twenty sides")
            # the pull: a fourth ball, of goo, on the Sunset ground. Its direction sets the tug's values; drawn out, its shape goes with the hand and comes back, the direction stays
            if pg.evaluate("!!window.__piece.pull"):
                gb = pg.locator("#style .pgoo").bounding_box(); gx, gy = gb["x"] + gb["width"] / 2, gb["y"] + gb["height"] / 2
                pg.mouse.move(gx, gy); pg.mouse.down(); pg.mouse.move(gx + 12, gy - 6, steps=3); pg.mouse.move(gx + 60, gy - 30, steps=4); pg.wait_for_timeout(900)
                held = pg.evaluate("[window.__piece.pull.goo, window.__piece.tug.stiffness, window.__piece.state.tug, window.__piece.things()]")
                ok(held[0]["held"] and held[0]["x"] > 6 and held[0]["y"] < 0 and held[2][0] > 0.2 and held[1] != 0.065 and held[3] >= 5, f"{name}: the pull ball is drawn out after the hand and sets the tug's values", held)
                pg.mouse.up(); pg.wait_for_function("!window.__piece.pull.goo.live", timeout=60000)
                after = pg.evaluate("[window.__piece.pull.goo, window.__piece.state.tug]")
                ok(abs(after[0]["x"]) < 0.5 and abs(after[0]["y"]) < 0.5 and after[1][0] > 0.2, f"{name}: let go, the ball is round again and still points where it was turned", after)
                pg.mouse.click(gx, gy); pg.wait_for_timeout(700)
                ok(pg.evaluate("window.__piece.state.tug") == [0, 0] and pg.evaluate("window.__piece.tug.stiffness") == 0.065, f"{name}: a click gives the pull back as made")
            ok(pg.locator("input[type=range]").count() == 0, f"{name}: no native slider")
            ok(pg.evaluate("document.getElementById('au').paused"), f"{name}: a press on the controls does not play")
            fit = pg.evaluate("(() => { const a = document.getElementById('style').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return [a.left - s.left, s.right - a.right, a.top - s.top, s.bottom - a.bottom]; })()")
            ok(min(fit) >= 0, f"{name}: the controls sit inside the picture", fit)
            pg.screenshot(path=f"{OUT}/piece-{name}-style.png")
            S = "window.__piece.scene.P"
            pg.evaluate("window.__piece.reset()"); pg.wait_for_timeout(200)
            before = pg.evaluate(f"[{S}.sunNight, {S}.sunMist, {S}.weightAmt, {S}.font, {S}.sunLetters, {S}.unit]")
            m = pg.locator("#style .pball").nth(0); m.focus(); pg.keyboard.press("Shift+ArrowRight"); pg.keyboard.press("Shift+ArrowRight"); pg.wait_for_timeout(250)
            ok(pg.evaluate(f"{S}.sunNight") == 1 and pg.evaluate(f"{S}.sunMist") == 2.5 and pg.evaluate("window.__piece.fx.trails") == 1, f"{name}: the ball turned right moves night, mist and the trails together, at once")
            ok(pg.locator("#made, #capb, #style button").count() == 0, f"{name}: no 'captions' or 'as made' buttons")
            pg.keyboard.press("Shift+ArrowUp"); pg.keyboard.press("Shift+ArrowUp"); pg.wait_for_timeout(600)
            ok(pg.evaluate(f"{S}.sunNight") == 1 and pg.evaluate(f"{S}.sunTex") == 1, f"{name}: turned up as well, both ends are reached together")
            ok(pg.evaluate("(() => { const f = window.__piece.fx; return f.print === 1 && f.ribbon === undefined && f.stars === undefined; })()") and pg.evaluate(f"{S}.trace") == 0 and pg.evaluate("window.__piece.frameErr()") == "", f"{name}: every overlay draws without an error")
            pg.screenshot(path=f"{OUT}/piece-{name}-far.png")
            bb = m.bounding_box(); pg.evaluate("window.__piece.pad.set(0.5, 0.5)")
            pg.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2); pg.mouse.down(); pg.mouse.move(bb["x"] + bb["width"] * 0.3, bb["y"] + bb["height"] * 0.3, steps=5); pg.wait_for_timeout(260); pg.mouse.up(); pg.wait_for_timeout(200)
            dv = pg.evaluate("window.__piece.state.dials")
            ok(dv["weather"] < 0.4 and dv["matter"] > 0.6 and pg.evaluate("document.getElementById('au').paused"), f"{name}: the ball is turned by the hand: up and to the left is less weather, more matter", dv)
            ok(not pg.evaluate("window.__piece.pad.rolling"), f"{name}: let go while the hand rests, the ball stays where it was put")
            # a press that does not move sends a ball back to where it was made; let go with speed (here given directly) it rolls on and slows
            pg.mouse.click(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2); pg.wait_for_timeout(900)
            dv = pg.evaluate("window.__piece.state.dials")
            ok(abs(dv["weather"] - 0.5) < 0.01 and abs(dv["matter"] - 0.5) < 0.01 and pg.evaluate("document.getElementById('au').paused"), f"{name}: a click on the ball puts it back as made, and does not play", dv)
            pg.evaluate("window.__piece.pad.roll(5, 1)"); pg.wait_for_timeout(500); mid = pg.evaluate("[window.__piece.pad.rolling, window.__piece.state.dials]"); pg.wait_for_timeout(600)
            dv = pg.evaluate("window.__piece.state.dials")
            ok(mid[0] and 0 <= dv["weather"] <= 1 and 0 <= dv["matter"] <= 1 and dv != mid[1], f"{name}: the weather ball rolls on, and keeps inside its square", [mid, dv])
            pg.evaluate("window.__piece.pad.set(0.5, 0.5)")
            if pg.evaluate("!!window.__piece.wheels.letters"):
                pg.evaluate("window.__piece.wheels.letters.set(0.9, 0); window.__piece.wheels.letters.roll(3, 0)"); vals = []; zs = []
                for _ in range(14):
                    pg.wait_for_timeout(120); vals.append(pg.evaluate("window.__piece.wheels.letters.value")); zs.append(pg.evaluate("window.__piece.wheels.letters.facing"))
                ok(any(len(v) == 5 for v in vals) and any(v[0] < -0.2 for v in vals), f"{name}: a wheel rolled past its rim comes up on the far side, the two settings blended on the way", vals[:6])
                ok(min(zs) < 0 and zs[-1] > 0.7, f"{name}: going over, the face passes round the back of the ball, out of sight, and comes to the front again", [round(z, 2) for z in zs])
                try: pg.wait_for_function("!window.__piece.wheels.letters.rolling", timeout=40000)   # the roll counts at most 50 ms a frame, so a slow headless browser takes longer
                except Exception: pass
                ok(not pg.evaluate("window.__piece.wheels.letters.rolling") and len(pg.evaluate("window.__piece.state.wheels.letters")) == 2, f"{name}: the roll slows to rest", pg.evaluate("window.__piece.state.wheels.letters"))
                pg.locator("#style .pball").nth(1).focus(); pg.keyboard.press("Home"); pg.wait_for_timeout(100)
                ok(pg.evaluate("window.__piece.state.wheels.letters") == [0, 0], f"{name}: Home puts a wheel back as made")
            ok(pg.evaluate("!(window.SUN && +window.__piece.scene.P.sun) || typeof window.SUN.things === 'function'"), f"{name}: on the Sunset ground the balls are handed to the ground to light")
            m.focus(); pg.keyboard.press("Home")
            if pg.evaluate("!!window.__piece.wheels.letters"):
                L = "window.__piece.wheels.letters"; d2 = pg.evaluate("window.__piece.style.wheelDir(window.__piece.style.WHEELS.letters, 2)"); d3 = pg.evaluate("window.__piece.style.wheelDir(window.__piece.style.WHEELS.letters, 3)")
                seen = []
                for k, u in ((0.05, 0), (1, 0), (1, 0.5), (1, 0.7), (1, 0.5), (0.05, 0.5)):
                    v = [d2[0] * (1 - u) + d3[0] * u, d2[1] * (1 - u) + d3[1] * u]; n = (v[0] ** 2 + v[1] ** 2) ** 0.5
                    pg.evaluate(f"{L}.set({v[0] / n * k}, {v[1] / n * k})"); seen.append(pg.evaluate(f"{L}.shown"))
                ok(seen[0] == 0 and seen[1] == 2 and seen[3] == 3 and seen[4] == 3 and seen[5] == 0, f"{name}: a wheel's window holds one name: 'as made' in the middle, the next past a tipping point, held on the way back", seen)
                pg.evaluate(f"{L}.set(0, 0)")
                pg.locator("#style .pball").nth(1).focus(); pg.keyboard.press("ArrowRight"); pg.keyboard.press("Shift+ArrowRight"); pg.wait_for_timeout(200)
                st = pg.evaluate("window.__piece.state.wheels.letters")
                ok(abs(st[0] - d2[0]) < 0.02 and abs(st[1] - d2[1]) < 0.02 and pg.evaluate(f"{S}.sunLetters") == "stamped", f"{name}: turned fully toward a setting, the letters are that setting's", [st, pg.evaluate(f"{S}.sunLetters")])
                for _ in range(8): pg.keyboard.press("ArrowDown")
                pg.wait_for_timeout(900); half = pg.evaluate(f"[{S}.sunLetters, {S}.sunCouple]"); full = pg.evaluate("window.__piece.style.WHEELS.letters.at[2].set.sunCouple")
                ok(half[0] == before[4] and abs(half[1] - (0.8 * pg.evaluate("window.__piece.piece.look.sunCouple ?? 0") + 0.2 * full)) < 0.02, f"{name}: pulled only a little that way, the piece takes a fifth of the setting and keeps its own kind of letters", [half, pg.evaluate('window.__piece.state'), pg.evaluate('window.__piece.piece.look.sunCouple'), full, before[4]])
                for _ in range(8): pg.keyboard.press("ArrowUp")
            mi = pg.locator("#style .pball:not(.pdie):not(.pgoo)").count() - 1
            pg.locator("#style .pball").nth(mi).focus(); pg.keyboard.press("ArrowRight"); pg.keyboard.press("Shift+ArrowRight")
            pg.wait_for_timeout(500)
            ok(pg.evaluate(f"{S}.sway") == 0, f"{name}: no dial or wheel brings sway in")
            ok(pg.evaluate(f"{S}.unit") == "letter" and pg.evaluate(f"{S}.entrance") == "fade", f"{name}: the motion wheel turned fully toward a setting lays the words out its way", pg.evaluate(f"[{S}.unit, {S}.entrance]"))
            dr = pg.locator("#style .pdie"); dr.focus(); pg.keyboard.press("ArrowDown")
            pg.wait_for_function("!window.__piece.faces.turning", timeout=20000); pg.wait_for_timeout(500)
            ok(pg.evaluate(f"{S}.font") == "Newsreader" and pg.evaluate("document.getElementById('au').paused"), f"{name}: a face is chosen")
            pg.evaluate("window.__piece.faces.spin(2, 9)"); pg.wait_for_timeout(300); mid = pg.evaluate("window.__piece.faces.turning")
            pg.wait_for_function("!window.__piece.faces.turning", timeout=40000); pg.wait_for_timeout(500); far = pg.evaluate("window.__piece.faces.index")
            ok(mid and far != 1 and pg.evaluate(f"{S}.font") == pg.evaluate("window.__piece.piece.fonts")[far], f"{name}: spun, the die tumbles and settles on a side, which the words take", [far, pg.evaluate(f"{S}.font")])
            bd = dr.bounding_box(); pg.mouse.click(bd["x"] + bd["width"] / 2, bd["y"] + bd["height"] / 2)
            pg.wait_for_function("!window.__piece.faces.turning", timeout=20000); pg.wait_for_timeout(500)
            ok(pg.evaluate(f"{S}.font") == "Fraunces" and pg.evaluate("document.getElementById('au').paused"), f"{name}: a click on the die gives the face as made")
            pg.keyboard.press("ArrowDown"); pg.wait_for_function("!window.__piece.faces.turning", timeout=20000); pg.wait_for_timeout(500)
            pg.screenshot(path=f"{OUT}/piece-{name}-wheels.png")
            pg.evaluate("window.__piece.reset()"); pg.wait_for_timeout(400)
            ok(pg.evaluate(f"[{S}.sunNight, {S}.sunMist, {S}.weightAmt, {S}.font, {S}.sunLetters, {S}.unit]") == before, f"{name}: reset puts everything back exactly", pg.evaluate(f"[{S}.sunNight, {S}.sunMist, {S}.weightAmt, {S}.font, {S}.sunLetters, {S}.unit]"))
            # all the controls stand in the picture, none cut off, at one size; the music is a ball of two directions
            fit = pg.evaluate("(() => { const s = document.getElementById('stage').getBoundingClientRect(), r = [...document.querySelectorAll('#style .pball')].map((n) => n.getBoundingClientRect()); return [r.every((q) => q.top >= s.top - 0.5 && q.bottom <= s.bottom + 0.5 && q.width > 30), new Set(r.map((q) => Math.round(q.width))).size, getComputedStyle(document.getElementById('style')).overflowY, window.localStorage === undefined && window.sessionStorage === undefined, (window.__piece.piece.data.terms || []).every((t) => !t.url)]; })()")
            ok(fit[0] and fit[1] == 1 and fit[2] == "visible", f"{name}: every control fits in the picture at one size, with nothing to scroll", fit)
            ok(fit[3] and fit[4], f"{name}: the page cannot reach the browser's storage, and no term carries a link", fit)
            if pg.evaluate("!!window.__piece.wave"):
                pg.evaluate("window.__piece.wave.set(0.1, 0.25)")
                mv = pg.evaluate("[window.__piece.wave.level, window.__piece.wave.filter, window.__piece.music]")
                pg.evaluate("window.__piece.wave.set(0.5, 0)"); off = pg.evaluate("window.__piece.music"); pg.evaluate("window.__piece.wave.set(0.5, 0.5)")
                ok(abs(mv[0] - 0.5) < 0.01 and mv[1] < -0.7 and mv[2] and off is False and pg.evaluate("window.__piece.wave.level") == 1 and pg.locator("#mball").count() == 1, f"{name}: the music ball sets level and filter, right down is off, the middle is as made", mv)
            # a wait: playing reaches it and stops with the words up; a click goes on
            if not mobile:
                pg.evaluate("(() => { const p = window.__piece; p.piece.waits = [p.recT() + 0.6]; document.getElementById('au').play(); })()")
                pg.wait_for_function("window.__piece.held != null", timeout=20000)
                ok(pg.evaluate("document.getElementById('au').paused") and not pg.evaluate("window.__piece.waiting()"), f"{name}: at a wait the talk stops and its words stay up")
                pg.wait_for_timeout(700); mw = pg.evaluate("(() => { const m = document.getElementById('mu'), a = document.getElementById('au'); return [!!window.__piece.piece.music, m.paused, m.currentTime - a.currentTime]; })()")
                ok((not mw[0]) or (not mw[1] and mw[2] > 0.2), f"{name}: the added sound plays on through the wait", mw)
                pg.evaluate("document.getElementById('au').play()"); pg.wait_for_timeout(400)
                ok(pg.evaluate("window.__piece.held") is None and not pg.evaluate("document.getElementById('au').paused"), f"{name}: playing again goes on past the wait")
                mo = pg.evaluate("(() => { const m = document.getElementById('mu'), a = document.getElementById('au'); return [!!window.__piece.piece.music, window.__piece.moff, m.paused, m.currentTime - a.currentTime]; })()")
                ok((not mo[0]) or (mo[1] > 0.2 and not mo[2] and abs(mo[3] - mo[1]) < 0.4), f"{name}: and is not pulled back when the talk goes on", mo)
                pg.evaluate("window.__piece.piece.waits = []; document.getElementById('au').pause()")
            # the controls leave upward, the last first, and come down again one after another
            pg.keyboard.press("Escape"); pg.wait_for_timeout(60)
            lv = pg.evaluate("[window.__piece.knobs.dir, window.__piece.styleOn(), document.getElementById('stage').classList.contains('styled')]")
            pg.wait_for_function("!document.getElementById('stage').classList.contains('styled') && !window.__piece.knobs.dir", timeout=8000)
            ok(lv == [-1, False, True], f"{name}: Esc closes style, the controls leaving before the panel goes", lv)
            pg.evaluate("document.getElementById('styleb').click()"); pg.wait_for_timeout(40)
            dn = pg.evaluate("[window.__piece.knobs.dir, Array.from(document.querySelectorAll('#style .pballs, #style .prow, #style .pfonts')).map((r) => parseFloat((r.style.transform.match(/-?[\\d.]+/) || [0])[0]))]")
            ok(dn[0] == 1 and len(dn[1]) >= 2 and dn[1][-1] < -40 and dn[1][-1] <= dn[1][0], f"{name}: opening style, the controls start above their places, the lower ones further", dn)
            pg.wait_for_function("!window.__piece.knobs.dir", timeout=8000)
            ok(pg.evaluate("Array.from(document.querySelectorAll('#style .pballs, #style .prow, #style .pfonts')).every((r) => !r.style.transform)"), f"{name}: and come to rest where they belong")
            pg.keyboard.press("Escape"); pg.wait_for_function("!document.getElementById('stage').classList.contains('styled')", timeout=8000)
            # the page is shown whole, the title is in the picture, the grass counts the talk
            ok(pg.evaluate("document.body.classList.contains('ready') && getComputedStyle(document.getElementById('go')).color === 'rgba(0, 0, 0, 0)'") and pg.evaluate("window.__piece.title().lines.join(' ')") == "Test walk", f"{name}: the page is shown once ready, with the title drawn in the picture")
            gr = pg.evaluate("(() => { const p = window.__piece, a = document.getElementById('au'); return [p.grass.h ? p.grass.h.length : 0, p.grass.marks.length, a.currentTime / a.duration, p.grass.h ? Array.from(p.grass.h) : []]; })()")
            ok(gr[0] == 11 and all(0.1 <= v <= 1.001 for v in gr[3]) and gr[3][0] >= gr[3][-1], f"{name}: grass at the foot, the stalks behind the talk grown", gr)
            if pg.evaluate("document.getElementById('stage').classList.contains('infield')"):
                lf = pg.evaluate("(() => { const p = window.__piece, a = document.getElementById('au'), x = p.grass.x0 + p.grass.xw * a.currentTime / a.duration, v = (q) => { const r = window.SUN.lift(q); return typeof r === 'number' ? r : r ? r.a : 0; }; const rp = p.wave2.ripple; p.wave2.ripple = 0; const o = [v(x), v(x + 0.2), v(x - 0.2), typeof window.SUN.lift, p.grass.live !== undefined]; p.wave2.ripple = rp; return o; })()")
                ok(lf[0] > 0.4 and lf[1] < 0.02 and lf[2] < 0.02 and lf[3] == "function", f"{name}: on the Sunset ground the field's own grass stands out where the talk is, and only there", lf)
                wv = pg.evaluate("(() => { const p = window.__piece, a = document.getElementById('au'), x = p.grass.x0 + p.grass.xw * a.currentTime / a.duration, W = p.wave2, k = Object.assign({}, W), v = (q) => { const r = window.SUN.lift(q); return r ? r : { a: 0 }; }; W.ripple = 0; W.width = 0.1; W.height = 0.3; const wide = v(x + 0.1); W.width = 0.005; W.tail = 1; const back = v(x - 0.02).a, fore = v(x + 0.1).a; Object.assign(W, k); return [wide.a, wide.h, back, fore, !!document.getElementById('tune'), Array.isArray(wide.c) && wide.w >= 0 && wide.w <= 1]; })()")
                ok(wv[0] > 0.15 and wv[1] == 0.3 and wv[2] > 0.2 and wv[3] < 0.02 and not wv[4] and wv[5], f"{name}: the wave's width, height and tail are settings; an ordinary build shows no sliders for them", wv)
            rc = pg.evaluate("(() => { const r = document.getElementById('cv').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
            if mobile:
                pg.evaluate("document.getElementById('styleb').click()"); pg.wait_for_function("document.getElementById('stage').classList.contains('styled') && !window.__piece.knobs.dir", timeout=20000)
                rowp = pg.evaluate("Array.from(document.querySelectorAll('#style .pball')).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.width]; })")
                vp = pg.evaluate("[window.innerWidth, window.innerHeight]")
                sb, sbr, sbw = pg.evaluate("(() => { const r = document.getElementById('styleb').getBoundingClientRect(); return [r.bottom, r.right, r.width]; })()")
                ok(len(rowp) >= 5 and max(q[1] for q in rowp) - min(q[1] for q in rowp) < 2 and all(rowp[i][0] > rowp[i - 1][2] for i in range(1, len(rowp))) and rowp[0][0] >= 0 and rowp[-1][2] <= vp[0] + 0.5 and rowp[0][1] >= sb and rowp[0][1] < vp[1] * 0.08 and sbw <= 15 and 0 < sbr < vp[0] * 0.08 and rowp[0][3] >= 30, "phone: the controls stand in one row along the top, 'style' a small minus mark in the corner, inside the window", rowp)
                bx = rowp[2]; tx, ty = bx[0] + bx[3] / 2, bx[1] + bx[3] / 2
                pg.touchscreen.tap(tx, ty); pg.wait_for_timeout(250); t1 = pg.evaluate("[document.querySelectorAll('#style .pball.tipped').length, window.__piece.things()]")
                pg.touchscreen.tap(tx, ty); pg.wait_for_timeout(250); t2 = pg.evaluate("[document.querySelectorAll('#style .pball.tipped').length, window.__piece.things()]")
                ok(t1[0] == 1 and t2[0] == 0 and t1[1] == t2[1] + 1, "phone: a tap on a control shows its words, a second tap on it puts them away", [t1, t2])
                pg.evaluate("document.getElementById('styleb').click()"); pg.wait_for_timeout(120)
                mid = pg.evaluate("Array.from(document.querySelectorAll('#style .pballs, #style .prow, #style .pfonts')).map((r) => r.style.transform)")
                fl = pg.evaluate("[window.__piece.flip.on, window.__piece.flip.was, window.__piece.flip.r && window.__piece.flip.r.width]")
                ok(fl[0] and fl[1] is True and fl[2] <= 15, "phone: the mark turns over on its way back to 'style'", fl)
                ok(any("translateX" in m for m in mid) and not any("translateY" in m for m in mid), "phone: they roll out and back sideways", mid)
                pg.wait_for_function("!document.getElementById('stage').classList.contains('styled')", timeout=20000)
                cb = pg.evaluate("(() => { const s = window.__piece.scene, c = []; const each = (sc) => { for (const ph of sc.phrases || []) for (const l of ph.lines || []) if (l.x != null && l.w != null) c.push([l.x, l.x + l.w]); }; each(s); (s.spans || []).forEach((q) => q.scene && each(q.scene)); return [s.W, s.P.safe + '|' + s.P.sunZoom, window.__piece.wave2.strength, window.__piece.wave2.glow, c.length, c.length ? Math.min(...c.map((q) => q[0])) : null, c.length ? Math.max(...c.map((q) => q[1])) : null]; })()")
                ok(cb[1] == "centre|1.35" and abs(cb[2] - 0.81) < 1e-6 and abs(cb[3] - 0.99) < 1e-6, "phone: the tall caption box is centred, the field is seen from 1.35 times further back, and the grass wave is brighter than on a computer", cb)
            if not mobile:
                yz = rc[1] + rc[3] * 0.94; pg.mouse.move(rc[0] + rc[2] * 0.3, rc[1] + rc[3] * 0.5); pg.mouse.move(rc[0] + rc[2] * 0.3, yz, steps=2); pg.wait_for_timeout(120)
                ok(pg.evaluate("window.__piece.seek.near"), "desktop: the pointer near the foot brings up the stalk to drag")
                pg.mouse.down(); pg.mouse.move(rc[0] + rc[2] * 0.6, yz, steps=4); pg.wait_for_timeout(250)
                pg.mouse.move(rc[0] + rc[2] * 0.6, rc[1] + rc[3] * 0.5, steps=3); pg.wait_for_timeout(1200); hi = pg.evaluate("Object.assign({}, window.__piece.waveNow())")
                pg.mouse.move(rc[0] + rc[2] * 0.6, rc[1] + rc[3] * 0.995, steps=3); pg.wait_for_timeout(1200); lo = pg.evaluate("Object.assign({}, window.__piece.waveNow())")
                ok(hi["width"] > 0.027 and hi["width"] <= 0.0301 and hi["speed"] <= 0.501 and hi["glow"] > 1.3 and 0.89 < lo["strength"] < 0.93 and 0.49 < lo["height"] < 0.53 and 0.54 < lo["glow"] < 0.65 and lo["width"] < 0.008, "desktop: dragged, the hand's height sets the wave's intensity, each figure inside its bounds", [hi, lo])
                pg.mouse.move(rc[0] + rc[2] * 0.6, yz, steps=2); pg.mouse.up(); pg.wait_for_timeout(4200); bk = pg.evaluate("Object.assign({}, window.__piece.waveNow())")
                ok(abs(bk["strength"] - 0.51) < 0.02 and abs(bk["tint"] - 0.81) < 0.03, "desktop: let go, the wave is the preset again", bk)
                sk = pg.evaluate("(() => { const a = document.getElementById('au'); return a.currentTime / a.duration; })()")
                ok(abs(sk - (0.6 - 0.07) / 0.86) < 0.03, "desktop: dragging it along the foot moves the talk there", sk)
                # higher up, the blades lit for the talk's place can be taken hold of; a hover there brings the highlight up
                if pg.evaluate("document.getElementById('stage').classList.contains('infield')"):
                    px = pg.evaluate("(() => { const p = window.__piece, a = document.getElementById('au'); return p.grass.x0 + p.grass.xw * a.currentTime / a.duration; })()"); yh = rc[1] + rc[3] * 0.72
                    pg.mouse.move(rc[0] + rc[2] * (px + 0.2), yh, steps=2); pg.wait_for_timeout(150); off = pg.evaluate("window.__piece.seek.near")
                    pg.mouse.move(rc[0] + rc[2] * px + 3, yh, steps=2); pg.wait_for_timeout(700); on = pg.evaluate("[window.__piece.seek.near, window.__piece.seek.a, window.__piece.dnd.hot]")
                    ok(not off and on[0] and on[1] > 0.5, "desktop: over the lit blades above the foot the highlight comes up, and beside them it does not", [off, on])
                    t0 = pg.evaluate("document.getElementById('au').currentTime"); pg.mouse.down(); pg.mouse.move(rc[0] + rc[2] * (px - 0.2), yh, steps=4); pg.wait_for_timeout(300); pg.mouse.up(); pg.wait_for_timeout(300)
                    t1 = pg.evaluate("document.getElementById('au').currentTime"); ok(t1 < t0 - 1, "desktop: and a drag from there moves the talk", [t0, t1])
                    pg.mouse.move(rc[0] + rc[2] * 0.5, rc[1] + rc[3] * 0.3)
                if pg.evaluate("document.getElementById('stage').classList.contains('dnd')"):
                    pg.mouse.move(rc[0] + rc[2] * 0.85, rc[1] + rc[3] * 0.2); pg.wait_for_timeout(700); o0 = pg.evaluate("window.__piece.dnd.open")
                    pg.mouse.down(); pg.wait_for_timeout(700); o1 = pg.evaluate("window.__piece.dnd.open"); pg.mouse.up()
                    pg.evaluate("(() => { const c = document.getElementById('cv'), r = c.getBoundingClientRect(), d = window.__piece.dnd; d.pt = performance.now() / 1000 - 0.02; window.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + d.x + 90, clientY: r.top + d.y, pointerType: 'mouse' })); })()")
                    pg.evaluate("(() => { const c = document.getElementById('cv'), r = c.getBoundingClientRect(), d = window.__piece.dnd; d.pt = performance.now() / 1000 - 0.02; window.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + d.x + 40, clientY: r.top + d.y, pointerType: 'mouse' })); })()"); pg.wait_for_timeout(250)
                    bd = pg.evaluate("[window.__piece.dnd.wx, Math.hypot(window.__piece.dnd.bx, window.__piece.dnd.by)]")
                    ok(bd[0] > 0.02 and bd[1] > 0.2, "desktop: a move of the hand leans the dandelion's hairs the way it went, as it leans the grass", bd)
                    pg.evaluate("document.getElementById('styleb').click()"); pg.wait_for_function("!window.__piece.knobs.dir", timeout=8000)
                    pr = pg.evaluate("(() => { const r = window.__piece.pad.node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()"); pg.mouse.move(pr[0] - 4, pr[1]); pg.mouse.move(pr[0], pr[1]); pg.wait_for_timeout(400)
                    ok(pg.evaluate("window.__piece.dnd.touch") >= 1, "desktop: over a ball the dandelion's hairs give way round it")
                    pg.keyboard.press("Escape"); pg.wait_for_function("!document.getElementById('stage').classList.contains('styled')", timeout=8000)
                    pg.evaluate("window.__piece.dial(0.5, 1)"); pg.mouse.move(rc[0] + rc[2] * 0.84, rc[1] + rc[3] * 0.2); pg.wait_for_timeout(400)
                    cl = pg.evaluate("window.__piece.dnc.cell"); pg.evaluate("window.__piece.dial(0.5, 0.5)")
                    ok(cl >= 4, "desktop: the dandelion is cut coarser as the matter dial is", cl)
                    ok(pg.evaluate("window.__piece.dnd.on") and 0.6 < o0 < 1.0 and o1 < 0.5 and pg.evaluate("window.__piece.dnd.seeds.length") >= 1 and pg.evaluate("getComputedStyle(document.getElementById('cv')).cursor") == "none",
                       "desktop: the pointer is a dandelion in the field; a press closes it, a quick move lets a hair go", [o0, o1])
                    pg.mouse.click(rc[0] + rc[2] * 0.7, rc[1] + rc[3] * 0.5); pg.wait_for_timeout(100)
                    if not pg.evaluate("document.getElementById('au').paused"): pg.evaluate("document.getElementById('au').pause()")
            else:
                ok(not pg.evaluate("document.getElementById('stage').classList.contains('dnd') || window.__piece.dnd.on"), "phone: no dandelion")
            if not mobile:
                t0 = pg.evaluate("document.getElementById('au').currentTime"); pg.locator("body").press("ArrowRight"); pg.wait_for_timeout(150)
                ok(abs(pg.evaluate("document.getElementById('au').currentTime") - t0 - 5) < 0.2, "desktop: the right arrow steps 5 s")
                pg.evaluate("document.activeElement.blur()"); pg.locator("body").press(" "); pg.wait_for_timeout(300)
                ok(not pg.evaluate("document.getElementById('au').paused"), "desktop: Space plays")
                pg.locator("body").press(" ")
            # the knobs in the field: the glass is made by the words' own pass and the window's picture laid over it; both go with the
            # words in the wind; the windows hold the hour's sky, which is another by the end
            if pg.evaluate("document.getElementById('stage').classList.contains('infield')"):
                kn = pg.evaluate("""(() => { const p = window.__piece, n = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) k++; return k / (c.width * c.height); };
                    const all = [p.pad, ...Object.values(p.wheels), p.faces, p.go].filter(Boolean);
                    return [all.length, all.every((b) => b.glass && b.win && b.glass !== b.canvas), all.map((b) => +n(b.glass).toFixed(3)), all.map((b) => +n(b.win).toFixed(3)), window.SUN.thingsSway, window.SUN.swayAt(0.5, 0.5).length, p.style.skyGet()]; })()""")
                ok(kn[0] >= 5 and kn[1] and all(g > 0.08 for g in kn[2]) and all(0.02 < w < g for w, g in zip(kn[3], kn[2])), f"{name}: every knob has its glass and its window apart, the begin knob too", kn[:4])
                ok(kn[4] == 1 and kn[5] == 2, f"{name}: the layer of things goes with the words in the wind", kn[4:6])
                pg.evaluate("(() => { const a = document.getElementById('au'); a.pause(); a.currentTime = a.duration * 0.93; })()"); pg.wait_for_timeout(2600)
                sk = pg.evaluate("window.__piece.style.skyGet()"); lum = lambda c: sum(int(c[i:i + 2], 16) for i in (1, 3, 5))
                ok(sk != kn[6] and sum(map(lum, sk)) < sum(map(lum, kn[6])), f"{name}: the windows take the sky's colours, darker toward night", [kn[6], sk])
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
