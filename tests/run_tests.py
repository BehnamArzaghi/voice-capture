#!/usr/bin/env python3
"""Browser tests for the Library (index.html) and the caption studio (studio.html).

  python3 tests/run_tests.py            all tests; screenshots go to tests/shots/
  python3 tests/run_tests.py themes     only the named groups (library, looks, follow, themes, words, phrasing, cards, requests, thumb, sound, styles, stage, transcript, timeline, edit, lines, panels, adds)

Needs Playwright for Python and the Chrome that `tools/vc.py setup` installs. Exits non-zero when a check fails.
"""
import asyncio, json, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness as H  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

C = H.Check()
STUDIO = "window.__studio && window.__studio.scene && document.querySelectorAll('#words span').length > 50"


def saved_doc():
    """The edits the studio saved last, as places in the fixture's captions (it saves them by each word's identity)."""
    body = next((s for s in reversed(H.SAVES) if '"audioId"' in s), "")
    if not body: return {}
    return H.vc.edits_places(json.loads(body[body.index('{"v":'):body.rindex("}") + 1]), json.load(open(H.CAPS)))


async def open_studio(p, base, w=1440, h=900, mobile=False):
    b, pg, errs = await H.page(p, w, h, mobile)
    await pg.goto(f"{base}/studio.html?id={H.AID}&classic=1")
    await pg.wait_for_function(STUDIO, timeout=30000)
    return b, pg, errs


async def t_library(p, base):
    lib = os.path.join(tempfile.mkdtemp(), "library.json")
    json.dump({"v": 1, "items": {"LIBONLY000000000000000000000000": {"rev": 1, "title": "Summary only in library.json", "duration": 300, "themes": [["axiom", "purple", 9]]}}}, open(lib, "w"))
    H.LIBJSON = lib
    H.STUDIOLIST = [{"id": "E1", "name": H.AID + ".edits.json", "description": json.dumps({"base": 1, "fixes": 3, "times": 5, "cuts": 2, "cutSec": 4.5, "spans": 1, "th": 2,
                     "themes": [["process", "blue", 40], ["rhizome", "green", 12], ["becoming", "orange", 5], ["axiom", "purple", 3]], "updatedAt": 1767600000000})},
                    {"id": "E2", "name": H.LIB[1][0] + ".edits.json", "description": json.dumps({"base": 1, "updatedAt": 1767950000000})}]
    for name, w, h, mob in (("desk", 1470, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, h, mob)
        await pg.goto(f"{base}/index.html#library")
        await pg.wait_for_timeout(600)
        if not await pg.evaluate("document.getElementById('tab-library').classList.contains('on')"):
            await pg.click("#tabs button[data-t=library]")
        await pg.wait_for_selector("#libBody .item", timeout=15000); await pg.wait_for_timeout(300)
        names = await pg.eval_on_selector_all("#libBody .item .name", "e => e.map(x => x.textContent)")
        C("Summary only in library.json" in names, f"library {name}: title read from library.json", names)
        C(any("Test walk" in n for n in names), f"library {name}: title read from the file description", names)
        C(await pg.eval_on_selector_all("#libBody .badge.b-wait", "e => e.length") == 1, f"library {name}: unprocessed recording marked waiting")
        row = f"#libBody .item[data-aid='{H.AID}']"
        ed = await pg.evaluate(f"[document.querySelectorAll(\"{row} .edm i.on\").length, document.querySelector(\"{row} .edm\").dataset.tip]")
        C(ed[0] == 3 and "5 words moved" in ed[1] and "2 cuts" in ed[1], f"library {name}: a meter shows how much a recording was edited", ed)
        th = await pg.eval_on_selector_all(f"{row} .thtag", "e => e.map(x => [x.textContent, getComputedStyle(x.querySelector('i')).backgroundColor])")
        C([x[0] for x in th] == ["process", "rhizome", "becoming"] and th[0][1] != th[1][1] and await pg.evaluate(f"document.querySelector(\"{row} .thmore\").textContent") == "+1",
          f"library {name}: the themes it explores, in their Notion colours", th)
        if not mob:
            await pg.hover(row); await pg.wait_for_timeout(700)
            ov = await pg.evaluate(f"""(() => {{ const r = (s) => document.querySelector("{row} " + s).getBoundingClientRect(), a = r('.acts'), hit = (b) => !(b.right <= a.left || b.left >= a.right || b.bottom <= a.top || b.top >= a.bottom);
                return [getComputedStyle(document.querySelector("{row} .acts")).opacity, hit(r('.dur')), hit(r('.name')), hit(r('.meta'))]; }})()""")
            C(float(ov[0]) > 0.9 and ov[1:] == [False, False, False], f"library {name}: the row's buttons show beside the name, the length and the tags, not over them", ov)
            await pg.screenshot(path=f"{H.OUT}/library_hover_{name}.png")
        # sort: by length (longest first), then by theme (grouped), and back to date
        await pg.click("#libBody [data-sort=length]"); await pg.wait_for_timeout(700)
        first = await pg.evaluate("document.querySelector('#libBody .item .name').textContent")
        C(first == "Summary only in library.json", f"library {name}: sort by length puts the longest first", first)
        await pg.click("#libBody [data-sort=edits]"); await pg.wait_for_timeout(700)
        C("Test walk" in await pg.evaluate("document.querySelector('#libBody .item .name').textContent"), f"library {name}: sort by edits puts the most edited first")
        await pg.click("#libBody [data-sort=theme]"); await pg.wait_for_timeout(700)
        hds = await pg.eval_on_selector_all("#libBody .dayhd", "e => e.map(x => x.textContent)")
        C(hds == ["process", "axiom", "no theme yet"] or hds == ["axiom", "process", "no theme yet"], f"library {name}: sort by theme groups recordings under their main theme", hds)
        await pg.screenshot(path=f"{H.OUT}/library_theme_{name}.png")
        # a second tap on the chosen sort turns its order round; a small arrow on it says which way; each sort keeps its own direction
        names = "[...document.querySelectorAll('#libBody .item .name')].map(x => x.textContent)"
        st = "(() => { const b = document.querySelector('#libBody [data-sort][aria-pressed=true]'); return [b.dataset.sort, b.dataset.dir, b.querySelector('.ar').textContent, document.querySelectorAll('#libBody .lsort .ar').length]; })()"
        await pg.click("#libBody [data-sort=length]"); await pg.wait_for_timeout(400)
        d0, s0 = await pg.evaluate(names), await pg.evaluate(st)
        await pg.click("#libBody [data-sort=length]"); await pg.wait_for_timeout(400)
        d1, s1, hd = await pg.evaluate(names), await pg.evaluate(st), await pg.evaluate("document.querySelector('#libBody .dayhd').textContent")
        C(len(d0) > 1 and d1 == d0[::-1] and s0 == ["length", "desc", "↓", 1] and s1 == ["length", "asc", "↑", 1] and hd == "shortest first",
          f"library {name}: a second tap on a sort turns its order round, and its arrow says which way", [d0, d1, s0, s1, hd])
        await pg.click("#libBody [data-sort=recent]"); await pg.wait_for_timeout(400)
        r0, s2 = await pg.evaluate(names), await pg.evaluate(st)
        C(r0[0] == "Summary only in library.json" and "Test walk" in r0[1] and s2 == ["recent", "desc", "↓", 1], f"library {name}: sort by recent puts the recording last worked on in the studio first", [r0, s2])
        await pg.click("#libBody [data-sort=recent]"); await pg.wait_for_timeout(400)
        r1 = await pg.evaluate(names)
        await pg.click("#libBody [data-sort=length]"); await pg.wait_for_timeout(400)
        C(r1 == r0[::-1] and await pg.evaluate(st) == ["length", "asc", "↑", 1], f"library {name}: each sort remembers its own direction", r1)
        await pg.screenshot(path=f"{H.OUT}/library_sortdir_{name}.png")
        await pg.click("#libBody [data-sort=length]"); await pg.click("#libBody [data-sort=recent]"); await pg.click("#libBody [data-sort=recent]"); await pg.wait_for_timeout(300)
        await pg.click("#libBody [data-sort=date]"); await pg.wait_for_timeout(400)
        dd0 = await pg.evaluate(names); await pg.click("#libBody [data-sort=date]"); await pg.wait_for_timeout(400)
        dd1 = await pg.evaluate(names); await pg.click("#libBody [data-sort=date]"); await pg.wait_for_timeout(700)
        C(dd1 == dd0[::-1] and await pg.evaluate(st) == ["date", "desc", "↓", 1], f"library {name}: date turns round to oldest first and back", [dd0, dd1])
        # posted: a check on the row marks it posted; it leaves "to post", waits under "posted", and the notice takes it back
        H.SAVES.clear()
        if not mob: await pg.hover(row)
        await pg.click(f"{row} [data-lib=post]"); await pg.wait_for_timeout(900)
        gone = await pg.evaluate(f"!document.querySelector(\"{row}\") && document.querySelector('#libBody [data-show=posted] .n').textContent")
        C(gone == "1" and any("posted.json" in x and H.AID in x for x in H.SAVES), f"library {name}: \"post\" checks a recording off; it leaves the list and is saved to Studio/posted.json", [gone, [x[:100] for x in H.SAVES]])
        await pg.click("#libBody [data-show=posted]"); await pg.wait_for_timeout(500)
        pv = await pg.evaluate(f"[[...document.querySelectorAll('#libBody .item')].length, document.querySelector(\"{row} .badge\").textContent, document.querySelector(\"{row} [data-lib=post]\").getAttribute('aria-pressed')]")
        C(pv == [1, "posted", "true"], f"library {name}: show › posted lists only it, marked posted", pv)
        await pg.screenshot(path=f"{H.OUT}/library_posted_{name}.png")
        await pg.click("#libBody [data-show=all]"); await pg.wait_for_timeout(500)
        C(await pg.evaluate("document.querySelectorAll('#libBody .item').length") == 3, f"library {name}: show › all lists posted and not")
        await pg.click("#libBody [data-show=open]"); await pg.wait_for_timeout(300)
        await pg.click("#noticeBtn"); await pg.wait_for_timeout(700)
        C(await pg.evaluate(f"!!document.querySelector(\"{row}\") && !document.querySelector('#libBody [data-show=posted] .n') && document.querySelector(\"{row} [data-lib=post]\").getAttribute('aria-pressed') === 'false'"),
          f"library {name}: undo in the notice takes the mark off and the recording is back")
        # rename in place: enter keeps it, saved to Studio/names.json
        H.SAVES.clear()
        if not mob: await pg.hover(row)
        await pg.click(f"{row} .ren"); await pg.wait_for_timeout(200)
        await pg.fill(f"{row} input.name", "My walk, renamed"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(500)
        nm = await pg.evaluate(f"document.querySelector(\"{row} .name\").textContent")
        C(nm == "My walk, renamed" and any("names.json" in x and "My walk, renamed" in x for x in H.SAVES), f"library {name}: a recording renames in place, saved to Studio/names.json", [nm, [x[:120] for x in H.SAVES]])
        C(await pg.evaluate("location.pathname.endsWith('index.html') || location.pathname.endsWith('/')"), f"library {name}: renaming does not open the studio")
        await pg.screenshot(path=f"{H.OUT}/library_{name}.png")
        C(not errs, f"library {name}: no page errors", errs); await b.close()
    H.LIBJSON = ""; H.STUDIOLIST = []
    # the studio shows his name for the recording
    nf = os.path.join(tempfile.mkdtemp(), "names.json"); json.dump({"v": 1, "items": {H.AID: {"title": "My walk, renamed", "at": 1}}}, open(nf, "w")); H.NAMES = nf
    b, pg, errs = await H.page(p, 1440, 900, False)
    await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function("window.__tx && window.__tx.state.open", timeout=30000)
    C(await pg.evaluate("document.getElementById('txdate').textContent") == "My walk, renamed", "library: the studio shows the recording's new name")
    C(not errs, "library: no page errors in the studio with a renamed recording", errs); await b.close(); H.NAMES = ""
    # a large imported recording: the Library offers to split it into byte parts for Claude, and they join back exactly
    H.BIG = os.urandom(2_500_123); H.PARTUPS.clear()
    b, pg, errs = await H.page(p, 390, 844, True)
    await pg.add_init_script("window.VC_CONFIG = {partLimit: 1000000}")
    await pg.goto(f"{base}/index.html#library"); await pg.wait_for_selector("#bigCard", timeout=15000); await pg.wait_for_timeout(300)
    C(await pg.eval_on_selector_all("#libBody .badge.b-err", "e => e.map(x => x.textContent)") == ["too large"], "library: a recording over the limit in a folder inside the inbox is marked too large")
    await pg.screenshot(path=f"{H.OUT}/library_big.png")
    await pg.click("[data-lib=split]"); await pg.wait_for_function("!document.getElementById('bigCard')", timeout=20000)
    ups = sorted(H.PARTUPS, key=lambda x: int(x["appProperties"]["part"]))
    import hashlib
    C(len(ups) == 3 and all(x["appProperties"]["partOf"] == "BIGREC" and x["parents"] == ["PARTS"] for x in ups)
      and b"".join(x["body"] for x in ups) == H.BIG and ups[0]["appProperties"]["sha256"] == hashlib.sha256(H.BIG).hexdigest(),
      "library: the recording is uploaded as byte parts that join back exactly", [(x["name"], x["size"]) for x in ups])
    C(not await pg.query_selector("#libBody .badge.b-err"), "library: once its parts are in Drive it waits for Claude like any recording")
    d = tempfile.mkdtemp(); paths = []
    for x in reversed(ups): pth = os.path.join(d, x["name"]); open(pth, "wb").write(x["body"]); paths.append(pth)
    r = subprocess.run([sys.executable, os.path.join(H.REPO, "tools", "join_parts.py"), os.path.join(d, "out.m4a"), *paths, "--sha256", ups[0]["appProperties"]["sha256"]], capture_output=True, text=True)
    C(r.returncode == 0 and open(os.path.join(d, "out.m4a"), "rb").read() == H.BIG, "library: join_parts.py rebuilds the original from byte parts", r.stdout + r.stderr)
    n = len(H.PARTUPS); await pg.evaluate("window.__vc.Lib.load()"); await pg.wait_for_timeout(600)
    C(len(H.PARTUPS) == n, "library: parts already in Drive are not uploaded again")
    C(not errs, "library: no page errors while splitting", errs); await b.close()
    H.BIG = None; H.PARTUPS.clear()
    # a large WAV (field recorder): read in ranges and uploaded as a 16 kHz mono copy, which joins back exactly
    import numpy as np, struct, wave, io
    sr, dur = 48000, 6.0; t = np.arange(int(sr * dur)) / sr
    left = .5 * np.sin(2 * np.pi * 440 * t) + .3 * np.sin(2 * np.pi * 12000 * t); right = .5 * np.sin(2 * np.pi * 440 * t)
    pcm = (np.stack([left, right], 1) * 8388607).astype("<i4")
    b24 = np.frombuffer(pcm.tobytes(), np.uint8).reshape(-1, 4)[:, :3].tobytes()
    fmt = struct.pack("<HHIIHH", 1, 2, sr, sr * 6, 6, 24); bext = b"x" * 603  # an odd-length chunk before the data, padded
    body = b"WAVE" + b"fmt " + struct.pack("<I", 16) + fmt + b"bext" + struct.pack("<I", len(bext)) + bext + b"\0" + b"data" + struct.pack("<I", len(b24)) + b24
    H.BIG = b"RIFF" + struct.pack("<I", len(body)) + body; H.BIGNAME = "Field recorder.WAV"; H.PARTUPS.clear(); H.RANGES.clear(); H.BIGEXTRA = True
    b, pg, errs = await H.page(p, 390, 844, True)
    await pg.add_init_script("window.VC_CONFIG = {partLimit: 80000, wavRead: 300000}")
    await pg.goto(f"{base}/index.html#library"); await pg.wait_for_selector("#bigCard", timeout=15000); await pg.wait_for_timeout(300)
    C("16 kHz" in await pg.inner_text("#bigCard"), "library wav: the card says a WAV is copied as 16 kHz mono")
    C("prepare all 2" in await pg.inner_text("#bigCard") and await pg.eval_on_selector_all("[data-lib=prep]", "e => e.length") == 2,
      "library: with two recordings too large, the card prepares all and each has its own button")
    await pg.screenshot(path=f"{H.OUT}/library_big_two.png")
    await pg.click("[data-aid=BIGREC] [data-lib=prep]")
    await pg.wait_for_function("document.querySelector('[data-aid=BIGREC]') && !document.querySelector('[data-aid=BIGREC] .badge.b-err')", timeout=30000)
    C(all(x["appProperties"]["partOf"] == "BIGREC" for x in H.PARTUPS) and await pg.query_selector("[data-aid=BIGREC2] [data-lib=prep]"),
      "library: one recording's button prepares only that one; the other stays too large, with its button")
    ups = sorted(H.PARTUPS, key=lambda x: int(x["appProperties"]["part"])); out = b"".join(x["body"] for x in ups)
    C(len(H.RANGES) > 3, "library wav: read in ranges, not as one download", len(H.RANGES))
    C(ups and all(x["appProperties"].get("copy") == "wav16k" for x in ups) and hashlib.sha256(out).hexdigest() == ups[0]["appProperties"]["sha256"],
      "library wav: parts of the copy carry its SHA-256", [(x["name"], x["size"]) for x in ups])
    w = wave.open(io.BytesIO(out)); n = w.getnframes(); y = np.frombuffer(w.readframes(n), "<i2") / 32768
    C(w.getframerate() == 16000 and w.getnchannels() == 1 and w.getsampwidth() == 2 and n == 96000, "library wav: the copy is 16 kHz mono 16-bit, same length", (w.getframerate(), w.getnchannels(), n))
    mid = y[2000:-2000]; sp = np.abs(np.fft.rfft(mid * np.hanning(len(mid)))); f = np.fft.rfftfreq(len(mid), 1 / 16000)
    ref = .5 * np.sin(2 * np.pi * 440 * np.arange(n) / 16000)[2000:-2000]
    C(np.max(np.abs(mid - ref)) < .01, "library wav: the voice band comes through intact (channels averaged)", float(np.max(np.abs(mid - ref))))
    C(sp[(f > 3000)].max() < sp[np.argmin(np.abs(f - 440))] * 1e-3, "library wav: the 12 kHz tone is filtered out, not folded down to 4 kHz")
    C(not errs, "library wav: no page errors", errs); await b.close()
    H.BIG = None; H.BIGNAME = "Imported memo.m4a"; H.PARTUPS.clear(); H.BIGEXTRA = False


async def t_looks(p, base):
    b, pg, errs = await open_studio(p, base)
    await pg.click("#palettes [data-v=Cobalt]"); await pg.click("#fonts [data-v='Fraunces']"); await pg.wait_for_timeout(200)
    await pg.click("#saveBtn"); await pg.wait_for_timeout(400)
    await pg.fill("#lookName", "Walk notes"); await pg.click("#lookSave"); await pg.wait_for_timeout(600)
    saved = lambda: pg.eval_on_selector_all("#presets .preset.saved", "e => e.map(x => x.querySelector('b').textContent + (x.classList.contains('on') ? ' [on]' : ''))")
    C(await saved() == ["Walk notes [on]"], "looks: saved look appears and is marked in use", await saved())
    C(await pg.inner_text("#saveBtn") == "Saved ✓", "looks: Save button shows the look is saved")
    await pg.click("#palettes [data-v=Pistachio]"); await pg.wait_for_timeout(200)
    C(await saved() == ["Walk notes"], "looks: changing a setting leaves the saved look")
    await pg.click("#presets .preset.saved"); await pg.wait_for_timeout(200)
    C(await pg.evaluate("window.__studio.P.palette") == "Cobalt", "looks: tapping the saved look applies it")
    await pg.click("#presets .preset.saved .more"); await pg.wait_for_timeout(300); await pg.click("#lookDel"); await pg.wait_for_timeout(300)
    C(await saved() == [], "looks: delete removes it")
    await pg.click("#toast .toast-act"); await pg.wait_for_timeout(300)
    C(len(await saved()) == 1, "looks: Undo brings it back")
    C(any('"looks"' in s for s in H.SAVES), "looks: looks.json written to Drive")
    C(not errs, "looks: no page errors", errs); await b.close()


async def t_follow(p, base):
    for name, w, h, mob in (("desk", 1470, 860, False), ("phone", 390, 844, True)):
        b, pg, errs = await open_studio(p, base, w, h, mob)
        await pg.wait_for_function("document.getElementById('au').duration > 0", timeout=30000)
        await pg.click("#tabs button[data-t=words]")
        await pg.evaluate("() => { const a = document.getElementById('au'); a.currentTime = 40; a.play(); }")
        await pg.wait_for_timeout(2500)
        st = await pg.evaluate("() => { const el = document.querySelector('#words span.cur'); return {cur: !!el, follow: __studio.follow} }")
        C(st["cur"] and st["follow"], f"follow {name}: the playing word is marked and followed", st)
        if mob: await pg.evaluate("() => { window.dispatchEvent(new Event('touchmove')); window.scrollBy(0, -400); }")
        else: await pg.mouse.move(w * 0.8, h * 0.6); await pg.mouse.wheel(0, -500)
        await pg.wait_for_timeout(1500)
        C(not await pg.evaluate("__studio.follow") and "on" in await pg.get_attribute("#follow", "class"), f"follow {name}: scrolling stops following and shows the button")
        await pg.click("#follow"); await pg.wait_for_timeout(800)
        C(await pg.evaluate("__studio.follow"), f"follow {name}: the button resumes following")
        C(not errs, f"follow {name}: no page errors", errs); await b.close()


async def t_themes(p, base):
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        H.SAVES.clear()
        b, pg, errs = await open_studio(p, base, w, h, mob)
        await pg.click("#tabs [data-t=voice]"); await pg.wait_for_timeout(300)
        rows = await pg.eval_on_selector_all("#themes .th .go span:first-of-type", "e => e.map(x => x.textContent)")
        C(rows[:1] == ["Re-enchantment"], f"themes {name}: most-heard theme listed first", rows)
        chips = await pg.eval_on_selector_all("#themes .term", "e => e.map(x => x.firstChild.textContent)")
        C({"creativity", "concrescence", "axiom"} <= set(chips), f"themes {name}: terms listed under their themes", chips)
        await (await pg.query_selector("#themes .th")).scroll_into_view_if_needed(); await pg.screenshot(path=f"{H.OUT}/themes_{name}.png")
        await pg.click("#themes [data-go]"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("document.getElementById('au').currentTime") > 1 and "Re-enchantment" in await pg.inner_text("#toast"), f"themes {name}: tapping a theme jumps to a mention")
        await pg.click("#themes .term >> text=concrescence"); await pg.wait_for_timeout(300)
        body = await pg.inner_text("#sheetBody")
        C("Many data growing together" in body and "UNVERIFIED" in body.upper(), f"themes {name}: term sheet shows the definition and the unverified label")
        await pg.screenshot(path=f"{H.OUT}/term_{name}.png")
        await pg.click("#sheetBody [data-tc=accept]"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("window.__studio.GL.some(g => g.op === 'accept' && g.term === 'concrescence')"), f"themes {name}: Accept makes a glossary request")
        await pg.click("#tNext"); await pg.wait_for_timeout(200)
        C((await pg.inner_text("#sheetBody .row .muted")).startswith("2 of 2"), f"themes {name}: term sheet steps through mentions")
        await pg.click("#tDone")
        await pg.click("#tabs [data-t=words]"); await pg.wait_for_timeout(300)
        C(await pg.eval_on_selector_all("#words span.sug", "e => e.length") > 0, f"themes {name}: suggested terms are underlined in Words")
        i = await pg.evaluate("window.__studio.data.words.findIndex(w => /^rhizome/i.test(w.w.trim()))")
        await pg.evaluate(f"window.__studio.openWord({i})"); await pg.wait_for_timeout(300)
        await pg.click("#foldTheme summary"); await pg.wait_for_timeout(150)
        await pg.click("#scopeSeg [data-v=gloss]"); await pg.wait_for_timeout(150)
        await pg.click('#thRow [data-v="Re-enchantment"]'); await pg.wait_for_timeout(500)
        n = await pg.evaluate("Object.values(window.__studio.P.thEdits).filter(v => v === 'Re-enchantment').length")
        C(n == 2, f"themes {name}: + Glossary tags every mention of the word", n)
        C(await pg.evaluate("window.__studio.GL.some(g => g.op === 'add' && g.term === 'rhizome')"), f"themes {name}: + Glossary makes an add request")
        await pg.screenshot(path=f"{H.OUT}/word_{name}.png")
        await pg.click("#scopeSeg [data-v=here]"); await pg.click("#selR"); await pg.wait_for_timeout(200)
        C(len((await pg.inner_text("#sheetBody .sel-row .w")).split()) == 2, f"themes {name}: + Next word widens the selection to a phrase")
        C(await pg.evaluate("document.getElementById('foldTheme').open"), f"themes {name}: the Theme section stays open while tagging")
        await pg.click("#newTh"); await pg.fill("#newThIn", "Process philosophy"); await pg.click("#newThSave"); await pg.wait_for_timeout(500)
        C(await pg.inner_text("#thRow .chip.on") == "Process philosophy", f"themes {name}: a new theme can be created and applied")
        await pg.click("#closeS"); await pg.click("#tabs [data-t=voice]"); await pg.wait_for_timeout(200)
        await pg.click("#themes [data-eye]"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("window.__studio.P.thOff[0]") == "Re-enchantment", f"themes {name}: Hide turns a theme's color off")
        await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(400)
        doc = saved_doc()
        C({g["op"] for g in doc.get("glossary", [])} == {"accept", "add", "newTheme"}, f"themes {name}: glossary requests saved in edits.json", doc.get("glossary"))
        C(not errs, f"themes {name}: no page errors", errs); await b.close()


async def t_words(p, base):
    """The word sheet: ‹ › step between words, Enter saves a correction and closes, Emphasis and Theme start folded."""
    pick = """() => { const S = __studio, W = S.data.words, inT = new Set();
      (S.data.terms || []).forEach(t => t.occ.forEach(([a, n]) => { for (let q = a; q < a + n; q++) inT.add(q); }));
      const ok = (q) => q >= 0 && q < W.length && !W[q].fl && W[q].w.trim();
      const step = (q, d) => { q += d; while (q >= 0 && q < W.length && !ok(q)) q += d; return q; };
      for (let i = 10; i < W.length - 10; i++) { const a = step(i, -1), b = step(i, 1); if (ok(i) && ![a, i, b].some(q => inT.has(q))) return [a, i, b]; } }"""
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await open_studio(p, base, w, h, mob)
        await pg.click("#tabs [data-t=words]"); await pg.wait_for_timeout(300)
        a, i, n = await pg.evaluate(pick)
        word = lambda q: pg.evaluate(f"__studio.data.words[{q}].w.trim()")
        shown = lambda: pg.inner_text("#sheetBody .sel-row .w")
        is_open = lambda: pg.evaluate("document.getElementById('sheet').classList.contains('on')")
        folded = lambda: pg.evaluate("!document.getElementById('foldEmph').open && !document.getElementById('foldTheme').open")
        await pg.evaluate(f"__studio.openWord({i})"); await pg.wait_for_timeout(350)
        C(await folded(), f"words {name}: Emphasis and Theme start folded")
        C(await pg.inner_text("#foldEmph .val") == "Auto", f"words {name}: the folded Emphasis row shows its setting")
        await pg.screenshot(path=f"{H.OUT}/wordsheet_{name}.png")
        await pg.click("#wNext"); await pg.wait_for_timeout(250)
        C(await shown() == await word(n), f"words {name}: › moves to the next word", [await shown(), await word(n)])
        C(await pg.evaluate(f"document.getElementById('w{n}').classList.contains('insel') && !document.getElementById('w{i}').classList.contains('insel')"), f"words {name}: only the new word is marked")
        await pg.click("#wPrev"); await pg.click("#wPrev"); await pg.wait_for_timeout(250)
        C(await shown() == await word(a), f"words {name}: ‹ moves to the previous word", [await shown(), await word(a)])
        await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(250)
        C(await shown() == await word(i), f"words {name}: the → key moves to the next word", [await shown(), await word(i)])
        await pg.click("#foldTheme summary"); await pg.click('#thRow [data-v="Re-enchantment"]'); await pg.wait_for_timeout(500)
        C(await pg.evaluate("document.getElementById('foldTheme').open"), f"words {name}: an opened section stays open after a change")
        C("Re-enchantment" in await pg.inner_text("#foldTheme .val"), f"words {name}: the Theme row shows the new theme")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(250)
        C(not await is_open(), f"words {name}: Esc closes the sheet")
        await pg.evaluate(f"__studio.openWord({i})"); await pg.wait_for_timeout(300)
        C(await folded(), f"words {name}: sections are folded again when the sheet reopens")
        orig = await word(i)
        await pg.fill("#fixIn", "Testword"); await pg.press("#fixIn", "Enter"); await pg.wait_for_timeout(500)
        st = await pg.evaluate(f"() => ({{fix: __studio.fixes[{i}], span: document.getElementById('w{i}').textContent, focus: document.activeElement.id}})")
        C(not await is_open() and st["fix"] == "Testword" and st["span"] == "Testword", f"words {name}: Enter saves the correction and closes the sheet", st)
        C(st["focus"] != "fixIn", f"words {name}: closing drops focus from the field (the phone keyboard goes away)")
        await pg.screenshot(path=f"{H.OUT}/wordsheet_saved_{name}.png")
        await pg.click("#toast .toast-act"); await pg.wait_for_timeout(500)
        st = await pg.evaluate(f"() => ({{has: {i} in __studio.fixes, span: document.getElementById('w{i}').textContent}})")
        C(not st["has"] and st["span"] == orig, f"words {name}: Undo in the message brings the word back", st)
        await pg.evaluate(f"__studio.openWord({i})"); await pg.wait_for_timeout(300)
        await pg.press("#fixIn", "Enter"); await pg.wait_for_timeout(300)
        C(not await is_open() and not await pg.evaluate(f"{i} in __studio.fixes"), f"words {name}: Enter on an unchanged word just closes")
        await pg.evaluate(f"__studio.openWord({i})"); await pg.wait_for_timeout(300)
        await pg.click("#fixDel"); await pg.wait_for_timeout(500)
        C(not await is_open() and await pg.evaluate(f"__studio.fixes[{i}]") == "", f"words {name}: Remove word saves and closes too")
        await pg.click("#toast .toast-act"); await pg.wait_for_timeout(400)
        C(not await pg.evaluate(f"{i} in __studio.fixes"), f"words {name}: Undo restores a removed word")
        await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(400)
        C(not errs, f"words {name}: no page errors", errs); await b.close()


async def t_phrasing(p, base):
    """Phrases follow pauses (default) or syntax: a long pause mid-sentence splits a phrase only in the first."""
    b, pg, errs = await open_studio(p, base)
    run = """(args) => {
      const [texts, P] = args; let t = 0;
      const words = texts.map(([w, gap]) => { t += gap; const o = { w: ' ' + w, s: t, e: t + 0.3, gap, p: 1 }; t += 0.3; return o; });
      const sc = VC.buildScene({ words, duration: t + 1 }, P, (c, f, wt, s) => s * 0.5 * [...c].length);
      return sc.placement === 'page' ? sc.lines.map(L => (L.para ? '¶' : '') + L.words.map(w => w.text).join(' '))
                                     : sc.phrases.map(ph => ph.words.map(w => w.text).join(' '));
    }"""
    talk = [["So", 0], ["the", .1], ["thing", .1], ["is...", .1], ["that", 3.0], ["creativity", .1], ["begins.", .1],
            ["Whitehead", .5], ["calls", .1], ["it", .1], ["concrescence.", .1]]
    pause = await pg.evaluate(run, [talk, {}])
    C(pause == ["So the thing is...", "that creativity begins.", "Whitehead calls it concrescence."], "phrasing: Pauses splits at a long pause mid-sentence", pause)
    syn = await pg.evaluate(run, [talk, {"phrasing": "syntax"}])
    C(syn == ["So the thing is... that creativity begins.", "Whitehead calls it concrescence."], "phrasing: Syntax keeps a sentence whole across its pauses", syn)
    low = await pg.evaluate(run, [talk, {"phrasing": "syntax", "preset": "Score", "punct": False}])
    C(len(low) == 2 and low[1].startswith("whitehead"), "phrasing: Syntax reads the transcript even when a look lowercases it and hides punctuation", low)
    long = [[x, .1] for x in "When the many become one, the novel entity arises from them all.".split()]
    cut = await pg.evaluate(run, [long, {"phrasing": "syntax", "maxLines": 1}])
    C(cut[0] == "When the many become one," and " ".join(cut) == " ".join(x for x, _ in long), "phrasing: a sentence too long for the screen splits at its comma", cut)
    page = await pg.evaluate(run, [talk, {"phrasing": "syntax", "preset": "Manuscript"}])
    C(not any(L.startswith("¶") for L in page), "phrasing: on a Page, Syntax starts no paragraph mid-sentence", page)
    page = await pg.evaluate(run, [talk, {"preset": "Manuscript"}])
    C(any(L.startswith("¶that") for L in page), "phrasing: on a Page, Pauses starts a paragraph at the long pause", page)
    # the control
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        if mob: await b.close(); b, pg, errs = await open_studio(p, base, w, h, mob)
        await pg.click("#tabs [data-t=motion]"); await pg.wait_for_timeout(200)
        n0 = await pg.evaluate("__studio.scene.phrases.length")
        C(await pg.is_visible("#s-pauseBreak"), f"phrasing {name}: the pause slider shows with Pauses")
        await pg.click("#phrasing [data-v=syntax]"); await pg.wait_for_timeout(500)
        st = await pg.evaluate("() => ({p: __studio.P.phrasing, n: __studio.scene.phrases.length})")
        C(st["p"] == "syntax" and st["n"] > 0, f"phrasing {name}: Syntax applies to the captions", [n0, st])
        C(not await pg.is_visible("#s-pauseBreak") and "Each sentence" in await pg.inner_text("#phrasingNote"), f"phrasing {name}: the pause slider gives way to a note")
        await (await pg.query_selector("#phrasing")).scroll_into_view_if_needed(); await pg.screenshot(path=f"{H.OUT}/phrasing_{name}.png")
        await pg.click("#undo"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("__studio.P.phrasing") == "pause", f"phrasing {name}: Undo goes back to Pauses")
    await pg.click("#phrasing [data-v=syntax]"); await pg.wait_for_timeout(300)
    await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(400)
    doc = saved_doc()
    C((doc.get("params") or {}).get("phrasing") == "syntax", "phrasing: the choice is saved with the look in edits.json", doc.get("params"))
    C(not errs, "phrasing: no page errors", errs); await b.close()


async def t_cards(p, base):
    b, pg, errs = await open_studio(p, base)
    await pg.click("#tabs [data-t=voice]"); await pg.click('#cards [data-v="1"]'); await pg.wait_for_timeout(400)
    cards = await pg.evaluate("window.__studio.scene.cards.map(c => c.term)")
    C(cards == ["creativity"], "cards: only verified definitions become cards", cards)
    t = await pg.evaluate("window.__studio.scene.cards[0].s") + 1.2
    await pg.evaluate(f"document.getElementById('au').currentTime = {t}"); await pg.wait_for_timeout(600)
    await (await pg.query_selector("#stage")).screenshot(path=f"{H.OUT}/card.png")
    C(not errs, "cards: no page errors", errs); await b.close()


async def t_requests(p, base):
    ed = os.path.join(tempfile.mkdtemp(), "edits.json")
    json.dump({"v": 1, "audioId": H.AID, "base": 1, "params": {"preset": "Typewriter", "thEdits": {"3": "Soul-making"}}, "fixes": {}, "render": None,
               "glossary": [{"op": "accept", "term": "Whitehead", "at": 1000}, {"op": "reject", "term": "axiom", "at": 9e15}]}, open(ed, "w"))
    H.EDITS = ed
    b, pg, errs = await open_studio(p, base)
    C(await pg.evaluate("JSON.stringify(window.__studio.GL.map(g => g.term))") == '["axiom"]', "requests: ones older than glossary.json are treated as done")
    C(await pg.evaluate("window.__studio.data.words.filter(w => w.th != null && /axiom/i.test(w.w)).length") == 0, "requests: a pending Reject untags the term")
    C(await pg.evaluate("window.__studio.scene.themes[window.__studio.scene.words.find(w => w.i === 3).th]") == "Soul-making", "requests: theme edits by name apply")
    C(not errs, "requests: no page errors", errs); await b.close()
    H.EDITS = ""


async def t_thumb(p, base):
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        H.SAVES.clear()
        b, pg, errs = await open_studio(p, base, w, h, mob)
        await pg.click("#tabs [data-t=thumb]"); await pg.wait_for_timeout(500)
        st = await pg.evaluate("() => ({on: document.body.classList.contains('thumb'), t: __studio.TH.title, s: __studio.TH.subtitle, n: __studio.tscene.words.length, W: __studio.tscene.W, H: __studio.tscene.H})")
        C(st["on"] and st["t"] == "Test walk" and st["s"].startswith("creativity"), f"thumb {name}: starts from the recording title, split at the colon", st)
        C("3840 × 2160" in await pg.inner_text("#thumbInfo"), f"thumb {name}: exports at 3840 × 2160")
        await pg.fill("#tTitle", "Creativity and the rhizome"); await pg.wait_for_timeout(400)
        heard = await pg.evaluate("__studio.tscene.words.filter(w => w.part === 't' && w.src != null).map(w => w.text)")
        C(heard == ["Creativity", "and", "the", "rhizome"], f"thumb {name}: title words found where they are spoken", heard)
        await pg.screenshot(path=f"{H.OUT}/thumb_{name}.png")
        await pg.click("#tPalettes [data-v=Ink]"); await pg.wait_for_timeout(300)
        st = await pg.evaluate("() => ({f: __studio.TH.follow, tp: __studio.TH.look.palette, vp: __studio.P.palette})")
        C(st["f"] is False and st["tp"] == "Ink" and st["vp"] != "Ink", f"thumb {name}: its own look leaves the video's look alone", st)
        await pg.click('#tPresets [data-tl="video"]'); await pg.wait_for_timeout(300)
        C(await pg.evaluate("__studio.TH.follow && __studio.tscene.P.palette === __studio.P.palette"), f"thumb {name}: Video's look follows the captions again")
        await pg.click("#tPresets [data-tl='p:Poster']"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("__studio.tscene.P.font") == "Bricolage Grotesque", f"thumb {name}: a built-in look applies")
        k = await pg.evaluate("__studio.tscene.words.findIndex(w => w.text === 'rhizome')")
        wt0 = await pg.evaluate(f"__studio.tscene.words[{k}].chars[0].wt")
        await pg.click(f"#tWords span[data-k='{k}']"); await pg.wait_for_timeout(300)
        await pg.click("#tedSeg [data-v=emph]"); await pg.wait_for_timeout(500)
        st = await pg.evaluate(f"() => ({{e: __studio.TH.edits['rhizome#0'], wt: __studio.tscene.words[{k}].chars[0].wt}})")
        C(st["e"] == "emph" and st["wt"] > wt0, f"thumb {name}: Emphasize makes the word heavier", st)
        await pg.click('#tthRow [data-v="Re-enchantment"]'); await pg.wait_for_timeout(500)
        C(await pg.evaluate("__studio.TH.thEdits['rhizome#0']") == "Re-enchantment", f"thumb {name}: a word can take a theme")
        await pg.screenshot(path=f"{H.OUT}/thumb_word_{name}.png")
        await pg.click("#tDone"); await pg.wait_for_timeout(200)
        await pg.fill("#tTitle", "The rhizome, again"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("__studio.tscene.words.find(w => w.key === 'rhizome#0').emph"), f"thumb {name}: an edit stays with its word when the text changes")
        await pg.click("#undo"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("__studio.TH.title") == "Creativity and the rhizome", f"thumb {name}: Undo restores the earlier text")
        box = await pg.evaluate(f"() => {{ const s = __studio.tscene, w = s.words.find(x => x.text === 'Creativity'), r = document.getElementById('cv').getBoundingClientRect(); return {{x: r.left + (w.x + w.width / 2) / s.W * r.width, y: r.top + (w.base - w.S * 0.3) / s.H * r.height}}; }}")
        await pg.mouse.click(box["x"], box["y"]); await pg.wait_for_timeout(300)
        C("Creativity" in await pg.inner_text("#sheetBody .w"), f"thumb {name}: tapping a word on the image opens it")
        await pg.click("#tDone")
        await pg.click("#tAspect [data-v='9:16']"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("[__studio.tscene.W, __studio.tscene.H]") == [1080, 1920], f"thumb {name}: 9:16 format")
        if not mob:
            async with pg.expect_download() as dl:
                await pg.click("#thumbSave")
            d = await dl.value; path = os.path.join(tempfile.mkdtemp(), d.suggested_filename); await d.save_as(path)
            from PIL import Image
            C(d.suggested_filename == "creativity-and-the-rhizome-thumbnail.png" and Image.open(path).size == (2160, 3840), "thumb: Save image downloads the PNG at full size", (d.suggested_filename, Image.open(path).size))
        await pg.click("#thumbDrive"); await pg.wait_for_timeout(800)
        C(any(H.AID + ".thumbnail.png" in s and "PNG" in s for s in H.SAVES), f"thumb {name}: Save to Drive uploads the image to Studio")
        await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(400)
        doc = saved_doc()
        C((doc.get("thumb") or {}).get("title") == "Creativity and the rhizome", f"thumb {name}: text, look and edits saved in edits.json", doc.get("thumb"))
        await pg.click("#tabs [data-t=look]"); await pg.wait_for_timeout(300)
        C(not await pg.evaluate("document.body.classList.contains('thumb')") and await pg.is_visible("#renderBtn"), f"thumb {name}: leaving the tab brings the video back")
        C(not errs, f"thumb {name}: no page errors", errs); await b.close()
    # a saved thumbnail comes back when the studio opens
    ed = os.path.join(tempfile.mkdtemp(), "edits.json")
    json.dump({"v": 1, "audioId": H.AID, "base": 1, "params": {"preset": "Typewriter"}, "fixes": {}, "render": None, "glossary": [],
               "thumb": {"title": "Saved title", "subtitle": "", "follow": False, "look": {"preset": "Score"}, "edits": {"title#0": "quiet"}}}, open(ed, "w"))
    H.EDITS = ed
    # the pipeline draws the same thumbnail from edits.json (notes.py thumb)
    d = tempfile.mkdtemp(); os.makedirs(os.path.join(d, "REC")); shutil.copy(H.CAPS, os.path.join(d, "REC", "captions.json"))
    r = subprocess.run([sys.executable, os.path.join(H.REPO, "tools", "notes.py"), "thumb", os.path.join(d, "REC"), ed, "--glossary", H.GLOSSF], capture_output=True, text=True)
    from PIL import Image
    png = os.path.join(d, "REC", "thumbnail.png")
    C(r.returncode == 0 and os.path.exists(png) and Image.open(png).size == (3840, 2160), "thumb: notes.py thumb renders the saved thumbnail at 3840 × 2160", (r.stdout + r.stderr)[-300:])
    b, pg, errs = await open_studio(p, base)
    await pg.click("#tabs [data-t=thumb]"); await pg.wait_for_timeout(500)
    st = await pg.evaluate("() => ({v: document.getElementById('tTitle').value, f: __studio.tscene.P.font, q: __studio.tscene.words[1].quiet})")
    C(st == {"v": "Saved title", "f": "Fraunces", "q": True}, "thumb: a saved thumbnail is restored", st)
    C(not errs, "thumb: no page errors on restore", errs); await b.close()
    H.EDITS = ""


async def t_sound(p, base):
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        H.GETS.clear(); H.SAVES.clear()
        b, pg, errs = await open_studio(p, base, w, h, mob)
        await pg.wait_for_timeout(800)
        C(await pg.evaluate("__studio.REC") == "full" and await pg.evaluate("__studio.soundLevel") == "full", f"sound {name}: the recommended level plays by default")
        C(any(x.endswith("/CLEANFULL") for x in H.GETS) and not any(x.endswith("/" + H.AID) for x in H.GETS), f"sound {name}: only the cleaned copy is downloaded", H.GETS)
        await pg.click("#tabs [data-t=voice]"); await pg.wait_for_timeout(200)
        C(await pg.eval_on_selector_all("#denoise .rec", "e => e.map(x => x.dataset.v)") == ["full"], f"sound {name}: the recommended level is marked")
        await (await pg.query_selector("#denoise")).scroll_into_view_if_needed(); await pg.screenshot(path=f"{H.OUT}/sound_{name}.png")
        await pg.evaluate("() => { const a = document.getElementById('au'); a.currentTime = 20; }"); await pg.wait_for_timeout(200)
        await pg.click("#denoise [data-v=off]"); await pg.wait_for_timeout(900)
        st = await pg.evaluate("() => ({l: __studio.soundLevel, t: document.getElementById('au').currentTime, d: __studio.P.denoise})")
        C(st["l"] == "off" and abs(st["t"] - 20) < 0.6 and st["d"] == "off", f"sound {name}: Original switches the sound and keeps the place", st)
        await pg.click("#denoise [data-v=light]"); await pg.wait_for_timeout(700)
        C(await pg.evaluate("__studio.soundLevel") == "light", f"sound {name}: Light plays the light copy")
        await pg.click("#tabs [data-t=look]"); await pg.click("#presets .preset[data-p=Poster]"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("__studio.P.denoise") == "light", f"sound {name}: changing the look keeps the sound choice")
        await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(400)
        doc = saved_doc()
        C((doc.get("params") or {}).get("denoise") == "light", f"sound {name}: the choice is saved with the recording", doc.get("params"))
        C(not errs, f"sound {name}: no page errors", errs); await b.close()
    lib = os.path.join(tempfile.mkdtemp(), "library.json")
    json.dump({"v": 1, "items": {H.AID: {"rev": 1, "title": "x", "noise": {"snr": 12.0, "rec": "light"}}}}, open(lib, "w"))
    H.CLEANDESC = False; H.LIBJSON = lib
    b, pg, errs = await open_studio(p, base); await pg.wait_for_timeout(600)
    C(await pg.evaluate("[__studio.REC, __studio.soundLevel]") == ["light", "light"], "sound: the noise reading can come from library.json")
    await b.close(); H.CLEANDESC = True; H.LIBJSON = ""
    H.CLEANPARTS = True; H.GETS.clear()
    b, pg, errs = await open_studio(p, base); await pg.wait_for_timeout(900)
    st = await pg.evaluate("() => ({l: __studio.soundLevel, d: document.getElementById('au').duration})")
    ref = json.load(open(H.CAPS))["duration"]
    C(st["l"] == "full" and abs((st["d"] or 0) - ref) < 1.5, "sound: a copy stored in parts is joined and plays whole", [st, ref])
    C(sorted(x[-5:] for x in H.GETS if "/PART" in x) == ["PART1", "PART2", "PART3"] and not any("OLDPART" in x for x in H.GETS),
      "sound: only the complete set of parts is downloaded", H.GETS)
    C(not errs, "sound: no page errors with parts", errs); await b.close()
    H.CLEANPARTS = False
    H.LISTENPARTS = True; H.GETS.clear()  # a long recording's plain listening copy, in parts, stands in for the original
    b, pg, errs = await open_studio(p, base); await pg.wait_for_timeout(600)
    await pg.click("#tabs [data-t=voice]"); await pg.click("#denoise [data-v=off]"); await pg.wait_for_timeout(900)
    st = await pg.evaluate("() => ({l: __studio.soundLevel, d: document.getElementById('au').duration})")
    C(st["l"] == "off" and abs((st["d"] or 0) - ref) < 1.5 and sorted(x[-6:] for x in H.GETS if "/LPART" in x) == ["LPART1", "LPART2", "LPART3"]
      and not any(x.endswith("/" + H.AID) for x in H.GETS), "sound: Original plays the listening copy joined from parts, not the original file", [st, H.GETS])
    C(await pg.eval_on_selector_all("#denoise .rec", "e => e.map(x => x.dataset.v)") == ["full"], "sound: listening-copy parts don't change the recommended level")
    C(not errs, "sound: no page errors with listening-copy parts", errs); await b.close()
    H.LISTENPARTS = False
    H.CLEANCOPIES = False
    b, pg, errs = await open_studio(p, base)
    await pg.click("#tabs [data-t=voice]"); await pg.wait_for_timeout(300)
    st = await pg.evaluate("() => ({l: __studio.soundLevel, dis: [...document.querySelectorAll('#denoise button')].map(b => b.disabled)})")
    C(st == {"l": "off", "dis": [False, True, True, True]}, "sound: without cleaned copies the original plays and Light, Full and Deep wait", st)
    C(not errs, "sound: no page errors without copies", errs); await b.close()
    H.CLEANCOPIES = True
    # the deep copy (DeepFilterNet3 and blast ducking): waits on a recording that has none; plays when chosen, never by default
    b, pg, errs = await open_studio(p, base)
    await pg.click("#tabs [data-t=voice]"); await pg.wait_for_timeout(300)
    st = await pg.evaluate("() => ({l: __studio.soundLevel, dis: [...document.querySelectorAll('#denoise button')].map(b => b.disabled)})")
    C(st == {"l": "full", "dis": [False, False, False, True]}, "sound: a recording without a deep copy keeps Deep waiting", st)
    await b.close()
    H.DEEPCOPY = True; H.GETS.clear()
    b, pg, errs = await open_studio(p, base)
    await pg.click("#tabs [data-t=voice]"); await pg.wait_for_timeout(600)
    st = await pg.evaluate("() => ({l: __studio.soundLevel, rec: __studio.REC, dis: document.querySelector('#denoise [data-v=deep]').disabled})")
    C(st == {"l": "full", "rec": "full", "dis": False} and not any(x.endswith("/CLEANDEEP") for x in H.GETS), "sound: with a deep copy the recommended level still plays, and the deep copy is not downloaded", [st, H.GETS])
    await pg.click("#denoise [data-v=deep]"); await pg.wait_for_timeout(900)
    st = await pg.evaluate("() => ({l: __studio.soundLevel, d: __studio.P.denoise, on: [...document.querySelectorAll('#denoise .on')].map(x => x.dataset.v)})")
    C(st == {"l": "deep", "d": "deep", "on": ["deep"]} and any(x.endswith("/CLEANDEEP") for x in H.GETS), "sound: Deep plays its copy when chosen", [st, H.GETS])
    await pg.screenshot(path=f"{H.OUT}/sound_deep.png")
    C(not errs, "sound: no page errors with a deep copy", errs); await b.close()
    H.DEEPCOPY = False


async def t_styles(p, base):
    """Arzaghi2.0, app-wide: Settings lists the registry's eight styles, each drawn in itself, and its two idioms; a choice applies
    at once (with the status bar colour), survives a reload and carries to the studio; an unknown stored id falls back to the
    default (Typewriter, studio idiom); a style chosen under LOG's look carries over once."""
    ids = ["typewriter", "manuscript", "poster", "mission", "night", "score", "ticker", "plain"]
    b, pg, errs = await H.page(p, 390, 844, True)
    await pg.goto(f"{base}/index.html"); await pg.wait_for_timeout(400)
    st0 = await pg.evaluate("[document.documentElement.dataset.theme, document.documentElement.dataset.idiom]")
    C(st0 == ["typewriter", "studio"], "styles: opens in the default style and idiom", st0)
    await pg.screenshot(path=f"{H.OUT}/record_phone.png")
    await pg.click("#gear"); await pg.wait_for_selector("#sStyle button"); await pg.wait_for_timeout(450)
    got = await pg.eval_on_selector_all("#sStyle .az-styles button", "e => e.map(x => x.dataset.style)")
    C(got == ids, "styles: Settings lists the registry's styles in order", got)
    own = await pg.eval_on_selector_all("#sStyle .az-styles button", "e => e.map(x => getComputedStyle(x).backgroundColor)")
    C(len(set(own)) >= 6, "styles: each style's chip is drawn in its own ground", own)
    await pg.screenshot(path=f"{H.OUT}/styles_picker_phone.png")
    for sid in ids:
        await pg.click(f"#sStyle .az-styles button[data-style={sid}]"); await pg.wait_for_timeout(60)
        st = await pg.evaluate("() => ({t: document.documentElement.dataset.theme, g: getComputedStyle(document.documentElement).getPropertyValue('--ground').trim(), m: document.querySelector('meta[name=theme-color]').content})")
        C(st["t"] == sid and st["g"] and st["m"].lower() == st["g"].lower(), f"styles: {sid} applies at once, with the status bar colour", st)
        if sid in ("typewriter", "poster", "night"):
            await pg.click("#sDone"); await pg.wait_for_timeout(500)
            await pg.click("#tabs button[data-t=library]"); await pg.wait_for_selector("#libBody .item", timeout=15000); await pg.wait_for_timeout(600)
            await pg.screenshot(path=f"{H.OUT}/styles_{sid}_library_phone.png")
            await pg.click("#tabs button[data-t=record]"); await pg.click("#gear"); await pg.wait_for_selector("#sStyle button"); await pg.wait_for_timeout(450)
    await pg.click("#sStyle .az-idioms [data-idiom=game]"); await pg.wait_for_timeout(60)
    C(await pg.evaluate("document.documentElement.dataset.idiom") == "game", "styles: the game idiom applies")
    await pg.click("#sDone"); await pg.wait_for_timeout(400); await pg.click("#tabs button[data-t=library]"); await pg.wait_for_selector("#libBody .item", timeout=15000); await pg.wait_for_timeout(700)
    await pg.screenshot(path=f"{H.OUT}/styles_game_library_phone.png")
    await pg.click("#tabs button[data-t=record]"); await pg.click("#gear"); await pg.wait_for_selector("#sStyle button"); await pg.wait_for_timeout(450)
    await pg.click("#sStyle .az-idioms [data-idiom=studio]")
    await pg.click("#sStyle .az-styles button[data-style=mission]"); await pg.reload(); await pg.wait_for_timeout(300)
    C(await pg.evaluate("document.documentElement.dataset.theme") == "mission", "styles: the choice survives a reload")
    await pg.evaluate("localStorage.setItem('arzaghi-style', 'gone')"); await pg.reload(); await pg.wait_for_timeout(300)
    C(await pg.evaluate("document.documentElement.dataset.theme") == "typewriter", "styles: an unknown stored style falls back to the default")
    await pg.evaluate("localStorage.removeItem('arzaghi-style'); localStorage.setItem('log.style', 'score')"); await pg.reload(); await pg.wait_for_timeout(300)
    C(await pg.evaluate("document.documentElement.dataset.theme") == "score", "styles: a style chosen under LOG's look carries over")
    C(not errs, "styles: no page errors in the recorder", errs); await b.close()
    for sid in ("typewriter", "night", "poster"):
        for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
            b, pg, errs = await H.page(p, w, h, mob)
            await pg.add_init_script(f"localStorage.setItem('arzaghi-style', '{sid}')")
            await pg.goto(f"{base}/studio.html?id={H.AID}")
            await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000); await pg.wait_for_timeout(600)
            C(await pg.evaluate("document.documentElement.dataset.theme") == sid, f"styles: the studio follows the style ({sid}, {name})")
            await pg.screenshot(path=f"{H.OUT}/styles_{sid}_studio_{name}.png")
            C(not errs, f"styles: no page errors in the studio ({sid}, {name})", errs); await b.close()

async def t_stage(p, base):
    """Via Voce: the stage look, slides from Claude's draft and from the studio, media, word marks, a draft request."""
    import subprocess as sp
    d = tempfile.mkdtemp()
    img, vid = os.path.join(d, "plate.jpg"), os.path.join(d, "clip.mp4")
    sp.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "mandelbrot=size=960x640", "-frames:v", "1", img], check=True)
    sp.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=3", "-pix_fmt", "yuv420p", vid], check=True)
    H.EXTRA = {"VVIMG": (img, "image/jpeg"), "VVVID": (vid, "video/mp4")}
    H.ASSETS = [{"id": "VVIMG", "name": "Bauer forest.jpg", "mimeType": "image/jpeg", "size": "90000"}, {"id": "VVVID", "name": "orbit.mp4", "mimeType": "video/mp4", "size": "400000"}]
    cap = json.load(open(H.CAPS)); words = cap["data"]["words"]
    # Claude's draft lives in the captions; the studio shows it until the deck is edited
    cap["data"]["deck"] = [
        {"id": "s01", "startMs": 0, "endMs": 6000, "layout": "chapter-slate", "part": "PART 01", "title": "Creativity comes first", "media": {"src": "drive:VVIMG", "type": "image", "name": "Bauer forest.jpg"}},
        {"id": "s02", "startMs": 6000, "endMs": 16000, "layout": "split-aperture", "kicker": "TALK 04 // LEGIBILITY", "title": "To literalize is to forget the game.",
         "body": "Depth is lost when every category demands obedience.", "note": "[PLEGAN -> PLAY / PLIGHT]", "media": {"src": "drive:VVIMG", "type": "image", "clip": "poly-z", "name": "Bauer forest.jpg"}},
        {"id": "s03", "startMs": 16000, "endMs": 24000, "layout": "full-stage-media", "media": {"src": "drive:VVVID", "type": "video", "name": "orbit.mp4", "loop": True}},
        {"id": "s04", "startMs": 24000, "endMs": 32000, "layout": "contra-vocal-deck", "cards": [{"text": "Enter The Cyclence, Exit The sentence.", "voice": "display", "tone": "cream"},
         {"text": "talk to your toaster", "voice": "label", "tone": "cobalt"}, {"text": "dig here!", "voice": "pixel", "tone": "vermilion"}]}]
    capf = os.path.join(d, "caps.json"); json.dump(cap, open(capf, "w"))
    ed = os.path.join(d, "edits.json"); json.dump({"v": 1, "base": 1, "params": {"preset": "Via Voce"}}, open(ed, "w"))
    old = (H.CAPS, H.EDITS); H.CAPS, H.EDITS = capf, ed
    try:
        for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
            b, pg, errs = await open_studio(p, base, w, h, mob)
            info = await pg.evaluate("(() => { const s = window.__studio.scene; return { vv: !!s.vv, slides: s.vv ? s.vv.slides.length : 0, subs: s.vv ? Object.keys(s.vv.subs).length : 0 }; })()")
            C(info["vv"] and info["slides"] == 4, f"stage: Via Voce look builds a stage with Claude's 4 draft slides ({name})", info)
            for t, tag in ((2.5, "slate"), (9.0, "split"), (19.0, "full"), (27.0, "deck"), (40.0, "voice")):
                await pg.evaluate(f"document.getElementById('au').currentTime = {t}")
                await pg.wait_for_timeout(700)
                await pg.screenshot(path=f"{H.OUT}/stage_{tag}_{name}.png")
            got = await pg.evaluate("(() => Object.keys(VV.media.els))()")
            C("drive:VVIMG" in got and "drive:VVVID" in got, f"stage: slide media load from Drive ({name})", got)
            # the Stage tab: the draft is listed; adding a slide makes the deck the recording's own
            await pg.click("#tabs [data-t=stage]"); await pg.wait_for_timeout(200)
            n = await pg.evaluate("document.querySelectorAll('#slides .slide').length")
            C(n == 4, f"stage: the tab lists the draft's slides ({name})", n)
            await pg.evaluate("document.getElementById('au').currentTime = 50"); await pg.click("#addSlide"); await pg.wait_for_timeout(500)
            deck = await pg.evaluate("window.__studio.P.deck && window.__studio.P.deck.map((s) => [s.layout, s.startMs])")
            C(deck and len(deck) == 5 and deck[-1][1] == 50000, f"stage: + Slide at playhead adds the fifth slide at 0:50 ({name})", deck)
            await pg.screenshot(path=f"{H.OUT}/stage_sheet_{name}.png")
            # choose media from the assets folder for the new slide
            await pg.click("#sheetBody [data-pick=media]"); await pg.wait_for_selector("#mList [data-k]", timeout=5000)
            await pg.click("#mList [data-k='0']"); await pg.wait_for_timeout(500)
            m = await pg.evaluate("window.__studio.P.deck[4].media")
            C(m and m["src"] == "drive:VVIMG", f"stage: media picked from Via Voce assets ({name})", m)
            await pg.click("#slLay [data-v=contra-vocal-deck]"); await pg.wait_for_timeout(400)
            C(await pg.evaluate("window.__studio.P.deck[4].layout") == "contra-vocal-deck", f"stage: layout changes ({name})")
            await pg.click("#slDone")
            # idiom, ground and the draft request
            await pg.click("#vvIdiom [data-v=game]"); await pg.click("#vvTheme [data-v=parchment-riso]"); await pg.wait_for_timeout(400)
            P = await pg.evaluate("(() => { const P = window.__studio.P; return [P.vvIdiom, P.vvTheme, P.palette]; })()")
            C(P == ["game", "parchment-riso", "Parchment"], f"stage: Game idiom on parchment ({name})", P)
            await pg.evaluate("document.getElementById('au').currentTime = 9"); await pg.wait_for_timeout(600)
            await pg.screenshot(path=f"{H.OUT}/stage_riso_game_{name}.png")
            H.SAVES.clear(); await pg.click("#askDraft"); await pg.wait_for_timeout(600)
            C(any('"deckReq":{"at"' in x for x in H.SAVES), f"stage: Ask Claude for a draft saves a request ({name})")
            C(any('"deck":[' in x for x in H.SAVES), f"stage: the edited deck saves with the recording ({name})")
            C(not errs, f"stage: no page errors ({name})", errs); await b.close()
        # word marks and an upload from the device (desktop)
        b, pg, errs = await open_studio(p, base)
        await pg.click("#tabs [data-t=words]"); await pg.wait_for_timeout(200)
        await pg.evaluate("window.__studio.openWord(4)"); await pg.wait_for_timeout(200)
        await pg.evaluate("document.getElementById('foldMark').open = true"); await pg.click("#mkSeg [data-v=strike]"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("window.__studio.P.marks[4]") == "strike", "stage: a word can be struck through")
        await pg.click("#tabs [data-t=stage]"); await pg.click("#addSlide"); await pg.wait_for_timeout(400)
        await pg.click("#sheetBody [data-pick=media]"); await pg.wait_for_timeout(300)
        await pg.set_input_files("#mFile", img); await pg.wait_for_timeout(1500)
        m = await pg.evaluate("(window.__studio.P.deck.find((s) => s.media && s.media.src.startsWith('drive:UP')) || {}).media")
        C(m and m["src"].startswith("drive:UP") and m["name"].endswith(".jpg") and "plate.jpg" in H.UPLOADS, "stage: a picture from the device uploads to Drive as JPEG",
          [m, H.UPLOADS, await pg.evaluate("document.getElementById('toast').textContent")])
        await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(300)
        # other formats keep the stage
        await pg.click("#tabs [data-t=look]"); await pg.click("#aspect [data-v='9:16']"); await pg.wait_for_timeout(700)
        await pg.evaluate("document.getElementById('au').currentTime = 9"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{H.OUT}/stage_vertical_desk.png")
        C(await pg.evaluate("!!window.__studio.scene.vv && window.__studio.scene.H === 1920"), "stage: 9:16 keeps the stage")
        audit = await pg.evaluate("Object.keys(VVTokens.themes).flatMap((t) => VV.audit({ vvTheme: t })).filter((r) => !r.ok).map((r) => r.what)")
        C(not audit, "stage: every reading pair meets 4.5:1 (decay floored)", audit)
        C(not errs, "stage: no page errors (marks, upload, 9:16)", errs); await b.close()
    finally:
        H.CAPS, H.EDITS = old; H.EXTRA = {}; H.ASSETS = []


async def t_transcript(p, base):
    """The transcript as one text (LOG's look and editing) over the studio's corrections, strikes, emphasis, themes and marks."""
    b, pg, errs = await open_studio(p, base)
    C(await pg.evaluate("!window.__tx && getComputedStyle(document.querySelector('.wrap')).display !== 'none'"), "transcript: ?classic=1 still shows the retired studio (tests, repair)")
    await b.close()
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, h, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
        n = await pg.evaluate("[document.querySelectorAll('#txc .blk').length, document.querySelectorAll('#txc .xw').length, window.__studio.data.words.filter(w => w.w.trim()).length, window.__studio.data.words.filter(w => w.w.trim() && !w.fl).length]")
        C(n[0] >= 2 and n[1] in (n[2], n[3]), f"transcript: every word of the captions in passages ({name})", n)
        await pg.wait_for_timeout(300); await pg.screenshot(path=f"{H.OUT}/tx_open_{name}.png")
        SELM = "JSON.stringify(window.__tx.selModel())"
        i = await pg.evaluate("[...document.querySelectorAll('#txc .xw')].find(e => e.textContent.trim() === 'Whitehead').dataset.i")
        wb = await pg.locator(f"#txc [data-i='{i}']").bounding_box()
        C(await pg.evaluate("document.getElementById('tx').dataset.flow === 'para' && document.getElementById('tx').dataset.markup === 'off' && !document.querySelector('#txc .crd, #txc .bt, #txc .gap')"),
          f"transcript: paragraphs by default, the words as plain text, markup off ({name})")
        if not mob:
            C(await pg.evaluate("document.getElementById('txc').isContentEditable"), f"text: on a computer the transcript is one editable text ({name})")
            # resting on a word lights the words that share its screen in the captions
            await pg.mouse.move(wb["x"] + wb["width"] / 2, wb["y"] + wb["height"] / 2, steps=3); await pg.wait_for_timeout(350)
            gh = await pg.evaluate(f"[document.querySelectorAll('#txc .xw.gh').length, document.querySelector('#txc [data-i=\"{i}\"]').classList.contains('gh')]")
            C(gh[0] >= 3 and gh[1], f"text: resting on a word lights its caption's words ({name})", gh)
            await pg.screenshot(path=f"{H.OUT}/tx_hover_{name}.png")
            # a click puts the cursor in the text where it landed; nothing opens
            await pg.mouse.click(wb["x"] + wb["width"] - 1, wb["y"] + wb["height"] / 2); await pg.wait_for_timeout(300)
            cw = await pg.evaluate(f"[{SELM}, document.activeElement.id, document.getElementById('txsel').hidden, document.getElementById('txed').hidden]")
            C(json.loads(cw[0]) == {"a": {"i": int(i), "o": 9}, "b": {"i": int(i), "o": 9}, "c": True} and cw[1] == "txc" and cw[2] and cw[3], f"text: a click puts the cursor where it landed, and nothing opens ({name})", cw)
            # space plays from the word at the cursor, and types nothing; again, it pauses
            await pg.keyboard.press(" "); await pg.wait_for_timeout(450)
            sp = await pg.evaluate(f"[document.getElementById('au').paused, document.getElementById('au').currentTime, window.__tx.info({i}).s, window.__tx.info({i}).text]")
            C(not sp[0] and sp[2] - 0.35 <= sp[1] <= sp[2] + 0.8 and sp[3] == "Whitehead", f"text: space plays from the word at the cursor, and types nothing ({name})", sp)
            await pg.keyboard.press(" "); await pg.wait_for_timeout(150)
            C(await pg.evaluate("document.getElementById('au').paused"), f"text: space again pauses ({name})")
            # typing corrects the word in place
            await pg.keyboard.type("s"); await pg.wait_for_timeout(150)
            ty = await pg.evaluate(f"[window.__studio.fixes['{i}'], document.querySelector('#txc [data-i=\"{i}\"]').textContent, {SELM}]")
            C(ty[0] == "Whiteheads" and ty[1].startswith("Whiteheads") and json.loads(ty[2])["a"] == {"i": int(i), "o": 10}, f"text: typing corrects the word in place, the cursor after the letter ({name})", ty)
            await pg.screenshot(path=f"{H.OUT}/tx_edit_{name}.png")
            # shift and space, then a letter: a new word of its own after it, in the same time; backspace types it away again
            await pg.keyboard.press("Shift+Space"); await pg.keyboard.type("x"); await pg.wait_for_timeout(200)
            nx = await pg.evaluate(f"[window.__studio.fixes['{i}'], window.__txi.info({int(i) + 1}).text, window.__txi.isAdd({int(i) + 1}), Object.keys(window.__studio.P.adds).length]")
            C(nx == ["Whiteheads", "x", True, 1], f"text: a word typed after a space is a new word after it ({name})", nx)
            await pg.keyboard.press("Backspace"); await pg.keyboard.press("Backspace"); await pg.wait_for_timeout(200)
            nx = await pg.evaluate(f"[window.__studio.fixes['{i}'], Object.keys(window.__studio.P.adds).length]")
            C(nx == ["Whiteheads", 0], f"text: backspace types the new word away, then the space ({name})", nx)
            # a click elsewhere ends the correction: one undo step, kept in the word's history
            await pg.mouse.click(5, h - 5); await pg.wait_for_timeout(300)
            hl = await pg.evaluate(f"[window.__tx.state.past.slice(-1)[0].label, (window.__studio.fixLog['{i}'] || []).map((x) => x[0])]")
            C(hl[0] == "corrected · Whiteheads" and hl[1][-1:] == ["Whiteheads"], f"text: a run of typing is one undo step, kept in the history ({name})", hl)
        else:
            C(await pg.evaluate("!document.getElementById('txc').isContentEditable"), f"text: on a phone the transcript is read, and a tap holds a word ({name})")
            # a tap on a word holds it and shows the slim row over it; its pencil opens the word for correcting
            await pg.touchscreen.tap(wb["x"] + wb["width"] * 0.4, wb["y"] + wb["height"] / 2); await pg.wait_for_timeout(400)
            rw = await pg.evaluate("[document.getElementById('txsel').className, window.__tx.state.held, [...document.querySelectorAll('#txsel .srow [data-k]')].map((b) => b.dataset.k)]")
            C("slim" in rw[0] and rw[1] == [int(i)] and {"play", "correct", "strike", "timing", "more"} <= set(rw[2]), f"text: a tap holds the word, with the slim row ({name})", rw)
            await pg.screenshot(path=f"{H.OUT}/tx_word_{name}.png")
            await pg.tap("#txsel [data-k=correct]"); await pg.wait_for_timeout(300)
            cw = await pg.evaluate("(() => { const x = document.querySelector('#txed input'); return [!document.getElementById('txed').hidden, x && x.value, document.activeElement.getAttribute('aria-label')]; })()")
            C(cw == [True, "Whitehead", "Corrected word"], f"text: the pencil opens the word for correcting ({name})", cw)
            await pg.keyboard.press("End"); await pg.keyboard.type("s"); await pg.wait_for_timeout(150)
            await pg.screenshot(path=f"{H.OUT}/tx_edit_{name}.png")
            await pg.keyboard.press("Enter"); await pg.wait_for_timeout(450)
            fx = await pg.evaluate(f"[window.__studio.fixes['{i}'], document.getElementById('txed').hidden]")
            C(fx == ["Whiteheads", True], f"text: enter keeps the correction ({name})", fx)
        # with markup on, a corrected word carries its orange dot; the dot shows the word's history, and a tap on a version brings it back
        await pg.click("#txtv [data-tv=markup]"); await pg.wait_for_timeout(400)
        C(await pg.evaluate(f"document.getElementById('tx').dataset.markup === 'on' && !!document.querySelector('#txc [data-i=\"{i}\"] .crd') && document.querySelectorAll('#txc .xw.ga').length > 3"),
          f"markup: a corrected word carries its orange dot, and every caption its mark ({name})")
        await pg.screenshot(path=f"{H.OUT}/tx_markup_{name}.png")
        db = await pg.locator(f"#txc [data-cr='{i}']").bounding_box()
        if mob: await pg.touchscreen.tap(db["x"] + 2, db["y"] + 2)
        else: await pg.mouse.click(db["x"] + 2, db["y"] + 2)
        await pg.wait_for_timeout(400)
        hs = await pg.evaluate("""() => { const p = document.getElementById('txhist'), r = p.getBoundingClientRect(); return { open: !p.hidden, now: (p.querySelector('.xhist li.now b') || {}).textContent,
          was: [...p.querySelectorAll('.xhist button b')].map((b) => b.textContent), when: [...p.querySelectorAll('.xhist button small')].map((x) => x.textContent), inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, log: window.__studio.fixLog }; }""")
        C(hs["open"] and hs["now"] == "Whiteheads" and hs["was"] == ["Whitehead"] and hs["when"] == ["heard"] and hs["inside"] and hs["log"].get(i), f"history: the orange dot shows what the word is now and what Claude heard ({name})", hs)
        await pg.screenshot(path=f"{H.OUT}/tx_hist_{name}.png")
        await pg.click("#txhist .xhist button"); await pg.wait_for_timeout(450)
        rv = await pg.evaluate(f"[window.__studio.fixes, document.getElementById('txhist').hidden, !!document.querySelector('#txc [data-cr=\"{i}\"]')]")
        C(i not in rv[0] and rv[1] and not rv[2], f"history: a tap on the heard version takes the correction back, as one step ({name})", rv)
        if not mob:
            # tab selects the next word whole; typing replaces it; esc, then delete strikes a selected word
            await pg.evaluate(f"window.__tx.wordCaret({i})"); await pg.wait_for_timeout(150)
            await pg.keyboard.press("Tab"); await pg.wait_for_timeout(350)
            tb = await pg.evaluate(f"[{SELM}, document.getElementById('txsel').className, document.getElementById('txsel').hidden]")
            nx = json.loads(tb[0]); nw = nx["a"]["i"]
            C(nw > int(i) and nx["a"]["o"] == 0 and nx["b"]["i"] == nw and not nx["c"] and not tb[2] and "slim" in tb[1], f"text: tab selects the next word, with the slim row over it ({name})", tb)
            await pg.screenshot(path=f"{H.OUT}/tx_tab_{name}.png")
            await pg.keyboard.type("Thing"); await pg.wait_for_timeout(250)
            C(await pg.evaluate(f"window.__studio.fixes['{nw}']") == "Thing", f"text: typing over a selected word corrects it ({name})")
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
            C(str(nw) not in await pg.evaluate("window.__studio.fixes"), f"text: undo takes it back in one step ({name})")
            await pg.evaluate(f"window.__tx.selectWord({nw})"); await pg.wait_for_timeout(250); await pg.keyboard.press("Delete"); await pg.wait_for_timeout(300)
            dl = await pg.evaluate(f"[window.__studio.fixes['{nw}'], document.querySelector('#txc [data-i=\"{nw}\"]').classList.contains('st'), {SELM}]")
            C(dl[0] == "" and dl[1] and json.loads(dl[2])["c"], f"text: delete strikes a selected word: out of the captions, still in the text with markup ({name})", dl)
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
            # a drag across words, then typing: the new words take the old ones' places and their time, one undo step
            a0, a1 = int(i) + 5, int(i) + 9
            ra = await pg.locator(f"#txc [data-i='{a0}']").bounding_box(); rb = await pg.locator(f"#txc [data-i='{a1}']").bounding_box()
            await pg.mouse.move(ra["x"] + 1, ra["y"] + ra["height"] / 2); await pg.mouse.down(); await pg.mouse.move(rb["x"] + rb["width"] - 1, rb["y"] + rb["height"] / 2, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(450)
            dr = await pg.evaluate("[window.__tx.state.held, document.getElementById('txsel').className, document.querySelectorAll('#txsv .band.u').length]")
            C(dr[0] == list(range(a0, a1 + 1)) and "slim" in dr[1] and dr[2] >= 1, f"text: a drag across words selects them, drawn as bands, the slim row over them ({name})", dr)
            await pg.screenshot(path=f"{H.OUT}/tx_sel_{name}.png")
            n0 = await pg.evaluate("window.__tx.state.past.length")
            await pg.keyboard.type("hello"); await pg.keyboard.press("Shift+Space"); await pg.keyboard.type("there"); await pg.wait_for_timeout(300)
            rp = await pg.evaluate(f"[[...Array(5)].map((_, k) => window.__studio.fixes[{a0} + k]), (window.__studio.P.times || {{}})['{a0}'], (window.__studio.P.times || {{}})['{a0 + 1}'], window.__tx.state.past.length, window.__studio.data.words[{a0}].s, window.__studio.data.words[{a1}].e]")
            C(rp[0] == ["hello", "there", "", "", ""] and rp[1] and rp[2] and abs(rp[1][0] - rp[4]) < 1e-6 and abs(rp[2][1] - rp[5]) < 1e-6 and abs(rp[1][1] - rp[2][0]) < 1e-6 and rp[3] == n0 + 1,
              f"text: words typed over a selection take its place in order and share its time, one step ({name})", rp)
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
            C(await pg.evaluate(f"[...Array(5)].every((_, k) => !(({a0} + k) in window.__studio.fixes))"), f"text: undo puts the selection back ({name})")
            # copy gives plain text
            await pg.evaluate(f"window.__tx.setSel({{a: {{i: {a0}, o: 0}}, b: {{i: {a0 + 2}, o: window.__tx.info({a0 + 2}).text.length}}, c: false}}, true)")
            cp = await pg.evaluate("(() => { const d = new DataTransfer(), e = new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true }); document.getElementById('txc').dispatchEvent(e); return d.getData('text/plain'); })()")
            want = await pg.evaluate(f"[0, 1, 2].map((k) => window.__tx.info({a0} + k).text).join(' ')")
            C(cp == want, f"text: copy gives the words as plain text ({name})", [cp, want])
            await pg.keyboard.press("Escape"); await pg.mouse.click(5, h - 5); await pg.wait_for_timeout(200)
        else:
            # tab keeps the word and opens the next for correcting
            await pg.tap(f"#txc [data-i='{i}']"); await pg.wait_for_timeout(300); await pg.tap("#txsel [data-k=correct]"); await pg.wait_for_timeout(250)
            await pg.fill("#txed input", "Whiteheads"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(400)
            st = await pg.evaluate("[window.__tx.state.editing && window.__tx.state.editing.i, document.activeElement && document.activeElement.getAttribute('aria-label'), window.__studio.fixes]")
            C(st[0] and st[0] > int(i) and st[1] == "Corrected word" and st[2].get(i) == "Whiteheads", f"text: tab keeps the word and opens the next for correcting ({name})", st)
            hs2 = await pg.evaluate(f"window.__tx.histOf({i}).map((v) => v.t)")
            C(hs2 == ["Whiteheads", "Whitehead"], f"history: versions are listed once each, newest first ({name})", hs2)
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
        # scrolled away from the playing word: a prompt to go back to it
        await pg.evaluate("au.currentTime = 2; window.__tx.state.userScroll = performance.now(); document.getElementById('txlog').scrollTop = 99999; document.getElementById('txlog').dispatchEvent(new Event('scroll'))"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("!document.getElementById('txnow').hidden"), f"transcript: scrolled away, the prompt to go back to the playing word shows ({name})")
        await pg.click("#txnow"); await pg.wait_for_timeout(500)
        C(await pg.evaluate("document.getElementById('txnow').hidden"), f"transcript: the prompt brings the playing word back into view ({name})")
        # select three words (markup on): the band and the slim row; strike, undo, redo
        await pg.evaluate("""(() => { const ws = [...document.querySelectorAll('#txc .xw')].slice(6, 9), r = document.createRange();
            r.setStart(ws[0].firstChild, 0); r.setEnd(ws[2].firstChild, ws[2].firstChild.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); })()""")
        await pg.wait_for_selector("#txsel:not([hidden])", timeout=3000); await pg.wait_for_timeout(300)
        C(await pg.evaluate("document.querySelectorAll('#txsv .band.u').length >= 1 && window.__tx.state.held.length === 3"), f"transcript: held words drawn as a band, with their row ({name})")
        await pg.screenshot(path=f"{H.OUT}/tx_sel3_{name}.png")
        held = await pg.evaluate("window.__tx.state.held")
        await pg.click("#txsel [data-k=strike]"); await pg.wait_for_timeout(300)
        fx = await pg.evaluate("window.__studio.fixes")
        C(all(fx.get(str(k)) == "" for k in held), f"transcript: strike takes the held words out of the captions ({name})", fx)
        C(await pg.evaluate(f"document.querySelector('#txc [data-i=\"{held[0]}\"]').classList.contains('st')"), f"transcript: struck words stay readable, crossed out ({name})")
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        fx = await pg.evaluate("window.__studio.fixes"); C(all(str(k) not in fx for k in held), f"transcript: undo brings them back ({name})", fx)
        await pg.click("#txredo"); await pg.wait_for_timeout(300)
        fx = await pg.evaluate("window.__studio.fixes"); C(all(fx.get(str(k)) == "" for k in held), f"transcript: redo strikes them again ({name})", fx)
        # theme and emphasis on held words
        await pg.evaluate(f"window.__tx.openSel([{held[0]}, {held[0] + 1}], null, 'all')"); await pg.wait_for_timeout(200)
        th = await pg.evaluate("window.__studio.data.themes[0]")
        await pg.evaluate("document.querySelector('#txsel .thd').open = true")
        await pg.click("#txsel .tgs .xchip:first-child"); await pg.wait_for_timeout(400)
        te = await pg.evaluate("window.__studio.P.thEdits")
        C(te.get(str(held[0])) == th or te.get(str(held[0]+1)) == th, f"transcript: a theme chip themes the held words ({name})", [th, te])
        await pg.click("#txsel [data-k=heavier]"); await pg.wait_for_timeout(300)
        C((await pg.evaluate("window.__studio.P.edits")).get(str(held[0])) == "emph", f"transcript: heavier sets emphasis ({name})")
        await pg.click("#txsel [data-k=accent]"); await pg.wait_for_timeout(300)
        C((await pg.evaluate("window.__studio.P.marks")).get(str(held[0])) == "accent", f"transcript: accent marks the words for the video ({name})")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        # opened again, the card shows what the words already have as on
        await pg.evaluate(f"window.__tx.openSel([{held[0]}, {held[0] + 1}], null, 'all')"); await pg.wait_for_timeout(300)
        on = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('#txsel [data-k]')].map((b) => [b.dataset.k, b.getAttribute('aria-pressed')]))")
        C(on.get("heavier") == "true" and on.get("accent") == "true" and on.get("quieter") != "true" and on.get("tag") != "true", f"transcript: the held-words card shows emphasis and accent as on ({name})", on)
        await pg.screenshot(path=f"{H.OUT}/tx_selon_{name}.png")
        await pg.click("#txsel [data-k=accent]"); await pg.wait_for_timeout(300)
        C((await pg.evaluate("window.__studio.P.marks")).get(str(held[0])) in (None, "none", "") and await pg.evaluate("document.querySelector('#txsel [data-k=accent]').getAttribute('aria-pressed')") != "true",
          f"transcript: a tap on an accent that is on takes it off ({name})")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # the slim row grows in place into the card: the look, the theme or the rest
        await pg.evaluate(f"window.__tx.openSel([{held[0]}, {held[0] + 1}])"); await pg.wait_for_timeout(300)
        r0 = await pg.evaluate("[document.getElementById('txsel').className, document.getElementById('txsel').getBoundingClientRect().toJSON()]")
        await pg.click("#txsel [data-k=more]"); await pg.wait_for_timeout(450)
        r1 = await pg.evaluate("[document.getElementById('txsel').className, document.getElementById('txsel').getBoundingClientRect().toJSON(), !!document.querySelector('#txsel .lks'), !!document.querySelector('#txsel .thd')]")
        C("slim" in r0[0] and "slim" not in r1[0] and r1[2] and r1[3] and r1[1]["height"] > r0[1]["height"] * 3, f"selection: more grows the slim row into the whole card ({name})", [r0, r1])
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        # a stretch in another look: held words, a look; its chip, its card, its transitions; the engine draws it; undo
        await pg.evaluate("""(() => { const ws = [...document.querySelectorAll('#txc .xw')].slice(24, 38), r = document.createRange();
            r.setStartBefore(ws[0]); r.setEndAfter(ws[ws.length - 1]); const s = getSelection(); s.removeAllRanges(); s.addRange(r); })()""")
        await pg.wait_for_selector("#txsel:not([hidden])", timeout=3000); await pg.wait_for_timeout(250)
        await pg.click("#txsel [data-k=look]"); await pg.wait_for_timeout(350)
        await pg.click("#txsel .lkc[data-look=Poster]"); await pg.wait_for_timeout(500)
        sp = await pg.evaluate("window.__studio.P.spans")
        C(len(sp) == 1 and sp[0]["name"] == "Poster" and sp[0]["look"] == {"preset": "Poster"} and sp[0]["b"] > sp[0]["a"], f"stretch: held words take a look of their own ({name})", sp)
        sc = await pg.evaluate("(() => { const s = window.__studio.scene; return [s.runs && s.runs.map(r => r.k), s.spans && s.spans[0].scene.P.palette, s.P.preset]; })()")
        C(sc[0] == [-1, 0, -1] and sc[1] == "Cobalt" and sc[2] != "Poster", f"stretch: the engine plays it in its look, the rest in the default ({name})", sc)
        C(await pg.evaluate("document.querySelectorAll('#txc .spc').length === 1 && document.querySelectorAll('#txc .xw.insp').length >= 10 && document.querySelectorAll('#txspans .spcard').length === 1"), f"stretch: marked in the transcript and listed in the left panel ({name})")
        await pg.click("#txc .spc"); await pg.wait_for_selector("#txspan:not([hidden])")
        await pg.click("#txspan [data-t='tin:rhizome']"); await pg.wait_for_timeout(300); await pg.evaluate("au.pause()")
        await pg.click("#txspan [data-t='tout:blocks']"); await pg.wait_for_timeout(300); await pg.evaluate("au.pause()")
        await pg.click("#txspan .lkc[data-look=Score]"); await pg.wait_for_timeout(300)
        sp = await pg.evaluate("window.__studio.P.spans")
        C(sp[0]["tin"] == "rhizome" and sp[0]["tout"] == "blocks" and sp[0]["name"] == "Score", f"stretch: its card sets the way in, the way out and the look ({name})", sp)
        await pg.screenshot(path=f"{H.OUT}/tx_stretch_{name}.png")
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        C((await pg.evaluate("window.__studio.P.spans"))[0]["name"] == "Poster", f"stretch: undo takes a change back ({name})")
        await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(400)
        C(any('"spans":[{' in x for x in H.SAVES), f"stretch: saved with the recording's edits, for the render ({name})")
        # part of the stretch back to the default look: it is trimmed, and the engine follows
        a0 = sp[0]["a"]
        await pg.evaluate(f"window.__tx.openSel([{a0}, {a0 + 1}, {a0 + 2}], null, 'look')"); await pg.wait_for_timeout(200)
        await pg.click("#txsel .lkc.def"); await pg.wait_for_timeout(400)
        sp2 = await pg.evaluate("window.__studio.P.spans")
        C(len(sp2) == 1 and sp2[0]["a"] == a0 + 3, f"stretch: words given back to the default look leave the stretch ({name})", sp2)
        await pg.keyboard.press("Escape")
        # the slim row's strike (a double-click selects a word on a computer; a tap holds it on a phone); the map and scrub exist
        q = int(i) + 3; qb = await pg.locator(f"#txc [data-i='{q}']").bounding_box()
        if mob: await pg.touchscreen.tap(qb["x"] + qb["width"] / 2, qb["y"] + qb["height"] / 2)
        else: await pg.mouse.dblclick(qb["x"] + qb["width"] / 2, qb["y"] + qb["height"] / 2)
        await pg.wait_for_timeout(500); await pg.click("#txsel [data-k=strike]"); await pg.wait_for_timeout(300)
        C((await pg.evaluate("window.__studio.fixes")).get(str(q)) == "", f"transcript: the selected word's row strikes it ({name})", q)
        await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(400)
        C(any('"fixes":{' in x and '""' in x for x in H.SAVES), f"transcript: edits save to Drive like the word sheet's ({name})")
        sc = await pg.evaluate("""() => { const s = document.getElementById('txscrub'), r = s.querySelector('.trk').getBoundingClientRect(), pb = document.getElementById('txpb');
          return { p: s.style.getPropertyValue('--p'), lh: r.height, mini: !!document.getElementById('txmini'), q: !!document.getElementById('txq'),
            gone: ['txpbt', 'txsnapb', 'txfollow', 'txscv'].filter((id) => document.getElementById(id)), digits: /\\d:\\d\\d/.test(pb.textContent),
            follow: !!document.querySelector('#txtv [data-tv=follow][aria-pressed=true]'), top: parseFloat(getComputedStyle(document.getElementById('txlog')).top), row: document.getElementById('txtv').offsetHeight }; }""")
        C(sc["p"].endswith("%") and 0 < sc["lh"] <= 3 and not sc["mini"] and not sc["q"], f"transcript: the scrub is a thin line that tracks the time; no map, no filter ({name})", sc)
        C(not sc["gone"] and not sc["digits"], f"play bar: no time numbers, no jump-to-word or follow buttons ({name})", sc)
        C(sc["follow"] and abs(sc["top"] - sc["row"]) < 1.5, f"transcript: follow is a setting in the transcript's row; the transcript starts under the row ({name})", sc)
        # the look, from the left panel: a look card, a colour, a slider, the stage; each undoable
        if mob: await pg.click("#txtagsb"); await pg.wait_for_timeout(200)
        p0 = await pg.evaluate("window.__studio.P.preset")
        await pg.click("#txlooks .lk[data-look=Manuscript]"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("window.__studio.P.preset") == "Manuscript" and await pg.evaluate("document.querySelector('#txlooks .lk[data-look=Manuscript]').classList.contains('q-on')"), f"transcript: a look card sets the look ({name})")
        C(await pg.evaluate(f"Object.keys(window.__studio.fixes).length > 0"), f"transcript: a look keeps the recording's corrections ({name})")
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("window.__studio.P.preset") == p0, f"transcript: undo takes the look back ({name})")
        await pg.evaluate("document.querySelector('#txctl [data-sec=colour]').open = true; document.querySelector('#txctl [data-sec=voice]').open = true")
        await pg.click("#txctl .pal[data-v=Cobalt]"); await pg.wait_for_timeout(200)
        # quantities are effect cards: a drag across one is one change, and one undo step
        cells = pg.locator("#txctl [data-k=lift]"); await cells.scroll_into_view_if_needed(); bb = await cells.bounding_box()
        await pg.mouse.move(bb["x"] + bb["width"] * 0.7, bb["y"] + bb["height"] / 2); await pg.mouse.down()
        await pg.mouse.move(bb["x"] + bb["width"] * 0.75, bb["y"] + bb["height"] / 2); await pg.mouse.move(bb["x"] + bb["width"] * 0.8, bb["y"] + bb["height"] / 2); await pg.mouse.up(); await pg.wait_for_timeout(300)
        st = await pg.evaluate("[window.__studio.P.palette, window.__studio.P.lift, window.__tx.state.past.length]")
        C(st[0] == "Cobalt" and abs(st[1] - 1.6) < 1e-6, f"transcript: colour and a voice slider ({name})", st)
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("window.__studio.P.palette") == "Cobalt" and await pg.evaluate("window.__studio.P.lift") != 1.6, f"transcript: one slider drag is one undo step ({name})")
        await pg.screenshot(path=f"{H.OUT}/tx_ctl_{name}.png")
        await pg.evaluate("document.querySelector('#txctl [data-sec=stage]').open = true")
        await pg.click("#txctl [data-k=stage][data-v='1']"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("window.__studio.P.preset === 'Via Voce' && +window.__studio.P.stage === 1"), f"transcript: the stage turns on from the panel ({name})")
        H.SAVES.clear(); await pg.click("#txrender"); await pg.wait_for_timeout(500)
        C(any('"render":{"at"' in x for x in H.SAVES), f"transcript: render video saves a request ({name})")
        if mob: await pg.click("#txtagsb"); await pg.wait_for_timeout(200)
        C(await pg.evaluate("getComputedStyle(document.querySelector('.wrap')).display === 'none'"), f"studio: the LOG view is the studio; the old tabs are retired ({name})")
        # centre views: the video in the middle (the transcript beside it on desktop, under it on a phone), then the thumbnail
        await pg.evaluate("window.__studio.P.stage || 0"); await pg.click("#txviews [data-v=video]"); await pg.wait_for_timeout(600)
        v = await pg.evaluate("[document.getElementById('stage').parentElement.id, document.getElementById('txlogw').parentElement.id, document.getElementById('cv').width, document.querySelectorAll('#txtl .lkblk').length]")
        C(v[3] == 1, f"studio: the video view's timeline shows the stretch ({name})", v)
        C(v[0] == "txvbox" and v[1] == ("txcol" if not mob else "") or (mob and v[0] == "txvbox"), f"studio: video view puts the picture in the middle ({name})", v)
        C(v[2] > (600 if not mob else 200), f"studio: the picture is drawn large ({name})", v)
        await pg.screenshot(path=f"{H.OUT}/tx_video_{name}.png")
        await pg.click("#txviews [data-v=thumbnail]"); await pg.wait_for_timeout(700)
        t = await pg.evaluate("[window.__studio.thumbOn, document.getElementById('p-thumb').parentElement.id, getComputedStyle(document.getElementById('p-thumb')).display]")
        C(t[0] and t[1] in ("txcol", "txvid") and t[2] != "none", f"studio: thumbnail view, with its controls ({name})", t)
        await pg.fill("#tTitle", "A new title"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("window.__studio.TH.title") == "A new title", f"studio: the thumbnail's title edits ({name})")
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("window.__studio.TH.title") != "A new title", f"studio: undo covers the thumbnail too ({name})")
        await pg.screenshot(path=f"{H.OUT}/tx_thumb_{name}.png")
        await pg.click("#txviews [data-v=transcript]"); await pg.wait_for_timeout(500)
        C(await pg.evaluate("!window.__studio.thumbOn && document.getElementById('stage').parentElement.id === 'txpic'"), f"studio: back to the transcript; the picture returns to the tools ({name})")
        C(not errs, f"transcript: no page errors ({name})", errs); await b.close()



async def t_timeline(p, base):
    """The video view's timeline (zoom, cuts, the pause finder, looks and slides on it), the slide card, the cards' motion, and word timing."""
    OPEN = "window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20"
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, h, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function(OPEN, timeout=30000)
        S = "window.__studio"
        await pg.click("#txtv [data-tv=markup]"); await pg.wait_for_timeout(400)  # markup: cut and moved words marked, every word shown
        # held words on a phone dock as a sheet; a drag down on its grab closes it
        await pg.evaluate("""(() => { const ws = [...document.querySelectorAll('#txc .xw')].slice(6, 9), r = document.createRange();
            r.setStartBefore(ws[0]); r.setEndAfter(ws[2]); const s = getSelection(); s.removeAllRanges(); s.addRange(r); })()""")
        await pg.wait_for_selector("#txsel:not([hidden])", timeout=3000); await pg.wait_for_timeout(350)
        dock = await pg.evaluate("document.getElementById('txsel').classList.contains('dock')")
        C(dock == mob, f"cards: the held words' card docks as a sheet on a phone, sits by the words on a computer ({name})", dock)
        if mob:
            await pg.screenshot(path=f"{H.OUT}/tl_seldock_{name}.png")
            g = await pg.locator("#txsel .xgrab").bounding_box()
            await pg.mouse.move(g["x"] + g["width"] / 2, g["y"] + 6); await pg.mouse.down(); await pg.mouse.move(g["x"] + g["width"] / 2, g["y"] + 120, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(400)
            C(await pg.evaluate("document.getElementById('txsel').hidden && !document.querySelector('#tx .pop.xgone')"), f"cards: dragged down, the sheet closes and its copy fades away ({name})")
        else:
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # cutting from the held words: their sound leaves the video, and undo brings it back
        await pg.evaluate("window.__tx.openSel([10, 11, 12])"); await pg.wait_for_timeout(250)
        await pg.click("#txsel [data-k=cut]"); await pg.wait_for_timeout(300)
        cu = await pg.evaluate(f"[{S}.P.cuts, {S}.data.words[10].s, {S}.data.words[13].s]")
        C(len(cu[0]) == 1 and cu[0][0][0] <= cu[1] and cu[0][0][1] < cu[2], f"cuts: held words cut from where they start to just before the next word ({name})", cu)
        C(await pg.evaluate("document.querySelector('#txc [data-i=\"11\"]').classList.contains('cut')"), f"cuts: cut words are marked in the transcript ({name})")
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        C(await pg.evaluate(f"{S}.P.cuts.length") == 0, f"cuts: undo keeps them again ({name})")

        await pg.click("#txviews [data-v=video]"); await pg.wait_for_timeout(700)
        z0 = await pg.evaluate("window.__txi.timeline.pps")
        zw = await pg.evaluate(f"[document.getElementById('tlv').clientWidth, {S}.data.duration, document.getElementById('tlz').textContent]")
        C(abs(z0 - max(zw[0] / 20, zw[0] / zw[1])) < 1e-3 and zw[2] == "20 s", f"timeline: opens on a 20 s window ({name})", [z0, zw])
        # it moves along with the playhead while playing; paused, a jump elsewhere brings the playhead into sight
        fo = await pg.evaluate("""async () => { const v = document.getElementById('tlv'), au = document.getElementById('au'), ph = document.getElementById('tlph'), w = v.clientWidth;
          const rel = () => parseFloat(ph.style.left) - v.scrollLeft, wait = (ms) => new Promise((r) => setTimeout(r, ms));
          au.pause(); au.currentTime = 60; await wait(400); const far = rel();
          au.currentTime = 30; await au.play().catch(() => {}); await wait(500); const s0 = v.scrollLeft, r0 = rel(); await wait(1500); const s1 = v.scrollLeft, r1 = rel(), played = !au.paused;
          au.pause(); au.currentTime = 0; await wait(300); return { w, far, s0, s1, r0, r1, played }; }""")
        C(0 <= fo["far"] <= fo["w"], f"timeline: paused, a jump elsewhere brings the playhead into sight ({name})", fo)
        C(fo["played"] and fo["s1"] > fo["s0"] + 20 and 0.15 * fo["w"] < fo["r1"] < 0.45 * fo["w"], f"timeline: moves along with the playhead while playing, holding it a third of the way in ({name})", fo)
        await pg.click("#txtl [data-z=in]"); await pg.wait_for_timeout(150); await pg.click("#txtl [data-z=in]"); await pg.wait_for_timeout(250)
        z1 = await pg.evaluate("[window.__txi.timeline.pps, document.getElementById('tlin').offsetWidth, document.getElementById('tlv').clientWidth, document.getElementById('tlz').textContent]")
        C(z1[0] > z0 * 3 and z1[1] > z1[2] * 3 and z1[3] != "all", f"timeline: zooms in ({name})", [z0, z1])
        await pg.evaluate("document.getElementById('tlv').scrollLeft = 0")
        await pg.screenshot(path=f"{H.OUT}/tl_zoom_{name}.png")
        await pg.click("#txtl [data-z=fit]"); await pg.wait_for_timeout(250)
        C(abs(await pg.evaluate("window.__txi.timeline.pps") - zw[0] / zw[1]) < 1e-6, f"timeline: 'whole' fits the recording ({name})")
        # a drag across the sound marks a stretch; its tile cuts it; the length readout follows; one undo step
        hb = await pg.locator("#tlhit").bounding_box(); y = hb["y"] + 40
        await pg.mouse.move(hb["x"] + hb["width"] * 0.3, y); await pg.mouse.down(); await pg.mouse.move(hb["x"] + hb["width"] * 0.38, y, steps=4); await pg.mouse.move(hb["x"] + hb["width"] * 0.45, y, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(250)
        C(await pg.evaluate("!document.getElementById('tlfloat').hidden && /cut/.test(document.querySelector('#tlfloat .acc').textContent)"), f"timeline: a drag across the sound offers to cut it ({name})")
        await pg.click("#tlfloat .acc"); await pg.wait_for_timeout(350)
        cu = await pg.evaluate(f"[{S}.P.cuts, document.getElementById('tllen').textContent, document.querySelectorAll('#tlcuts .cutb').length, {S}.data.duration]")
        C(len(cu[0]) == 1 and 0.1 * cu[3] < cu[0][0][1] - cu[0][0][0] < 0.2 * cu[3] and "video" in cu[1] and cu[2] == 1, f"timeline: the stretch is cut; the video's length shows ({name})", cu)
        await pg.screenshot(path=f"{H.OUT}/tl_cut_{name}.png")
        # playback steps over a cut
        await pg.evaluate(f"(() => {{ const c = {S}.P.cuts[0]; au.currentTime = c[0] - 0.05; au.muted = true; return au.play(); }})()"); await pg.wait_for_timeout(500)
        t = await pg.evaluate(f"[au.currentTime, {S}.P.cuts[0]]"); await pg.evaluate("au.pause()")
        C(t[0] >= t[1][1], f"cuts: playback steps over a cut ({name})", t)
        # a cut's edge drags (a trim), and the cut itself can be kept again
        cb = await pg.locator("#tlcuts .cutb .edge.b").bounding_box(); c0 = await pg.evaluate(f"{S}.P.cuts[0].slice()")
        await pg.mouse.move(cb["x"] + cb["width"] / 2, cb["y"] + 30); await pg.mouse.down(); await pg.mouse.move(cb["x"] - 25, cb["y"] + 30, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(300)
        c1 = await pg.evaluate(f"{S}.P.cuts[0]")
        C(abs(c1[0] - c0[0]) < 1e-6 and c1[1] < c0[1] - 0.5, f"timeline: a cut's edge drags shorter ({name})", [c0, c1])
        await pg.click("#tlcuts .cutb"); await pg.wait_for_timeout(250)
        await pg.click("#tlfloat .acc"); await pg.wait_for_timeout(300)
        C(await pg.evaluate(f"{S}.P.cuts.length") == 0, f"timeline: a cut, tapped, can be kept again ({name})")
        # the pause finder: every pause over a length, cut down in one step
        await pg.evaluate("window.__txi.prefs.pfMin = 0.5; window.__txi.prefs.pfKeep = 0.3")
        await pg.click("#tlpf"); await pg.wait_for_timeout(300)
        n = await pg.evaluate("[!document.getElementById('tlpfrow').hidden, document.querySelector('#tlpfrow .read').textContent, document.querySelector('#tlpfrow .acc').disabled]")
        await pg.screenshot(path=f"{H.OUT}/tl_pauses_{name}.png")
        C(n[0] and "pause" in n[1] and not n[2], f"timeline: the pause finder finds pauses ({name})", n)
        past = await pg.evaluate("window.__tx.state.past.length")
        await pg.click("#tlpfrow .acc"); await pg.wait_for_timeout(350)
        k = await pg.evaluate(f"[{S}.P.cuts.length, window.__tx.state.past.length, document.getElementById('tlpfrow').hidden]")
        C(k[0] >= 1 and k[1] == past + 1 and k[2], f"timeline: they are cut in one undo step ({name})", k)
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        C(await pg.evaluate(f"{S}.P.cuts.length") == 0, f"timeline: one undo keeps them all ({name})")
        # a stretch's edge on the looks track moves to another word
        await pg.evaluate("window.__tx.spanSet([20, 21, 22, 23, 24, 25], window.__tx.looks().find(L => L.name === 'Poster'))"); await pg.wait_for_timeout(300)
        await pg.evaluate("window.__txi.timeline.zoomTo(80)"); await pg.wait_for_timeout(200)
        await pg.evaluate("(() => { const b = document.querySelector('#tllk .lkblk'), v = document.getElementById('tlv'); v.scrollLeft = b.offsetLeft - 40; })()"); await pg.wait_for_timeout(200)
        eb = await pg.locator("#tllk .lkblk .edge.b").bounding_box(); sp0 = await pg.evaluate(f"{S}.P.spans[0].b")
        await pg.mouse.move(eb["x"] + eb["width"] / 2, eb["y"] + eb["height"] / 2); await pg.mouse.down(); await pg.mouse.move(eb["x"] + 140, eb["y"] + eb["height"] / 2, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
        sp1 = await pg.evaluate(f"{S}.P.spans[0].b")
        C(sp1 > sp0, f"timeline: a look's edge drags to a later word ({name})", [sp0, sp1])
        await pg.click("#txtl [data-z=fit]"); await pg.wait_for_timeout(200)
        # slides: + slide opens the slide card; layout, title and deletion go through undo
        await pg.evaluate("au.currentTime = 20"); await pg.wait_for_timeout(100)
        n0 = await pg.evaluate("window.__txi.deck.list().length")
        await pg.click("#tlsl .tile >> nth=0"); await pg.wait_for_timeout(500)
        d = await pg.evaluate("[window.__txi.deck.list().length, !document.getElementById('txdeck').hidden, document.getElementById('txdeck').className]")
        C(d[0] == n0 + 1 and d[1], f"slides: + slide adds one at the playhead and opens its card ({name})", d)
        C(("dock" in d[2]) if mob else ("aside" in d[2]), f"slides: the card sits over the side column on a computer, docks on a phone ({name})", d)
        await pg.click("#txdeck .lay[data-v=full-stage-media]"); await pg.wait_for_timeout(300)
        sid = await pg.evaluate("window.__txi.deck.id")
        lay = await pg.evaluate(f"window.__txi.deck.list().find(s => s.id === '{sid}').layout")
        C(lay == "full-stage-media", f"slides: a layout tile sets the layout ({name})", lay)
        await pg.fill("#txdeck [data-f=title]", "Concrescence"); await pg.wait_for_timeout(600)
        tt = await pg.evaluate(f"window.__txi.deck.list().find(s => s.id === '{sid}').title")
        C(tt == "Concrescence", f"slides: the title is saved as it is typed ({name})", tt)
        await pg.screenshot(path=f"{H.OUT}/deck_{name}.png")
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        tt = await pg.evaluate(f"(window.__txi.deck.list().find(s => s.id === '{sid}') || {{}}).title")
        C(tt == "", f"slides: undo takes the title back ({name})", tt)
        dl = pg.locator("#txdeck [data-a=delete]")
        await dl.click(); await pg.wait_for_timeout(150)
        C(await pg.evaluate("window.__txi.deck.list().length") == n0 + 1 and "sure" in await dl.text_content(), f"slides: delete asks in place first ({name})")
        await dl.click(); await pg.wait_for_timeout(400)
        C(await pg.evaluate("window.__txi.deck.list().length") == n0 and await pg.evaluate("document.getElementById('txdeck').hidden"), f"slides: the second tap deletes it and the card closes ({name})")
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        # a slide's edge on the timeline
        e0 = await pg.evaluate(f"window.__txi.deck.list().find(s => s.id === '{sid}').endMs")
        await pg.evaluate("window.__txi.timeline.zoomTo(30)"); await pg.wait_for_timeout(200)
        await pg.evaluate("(() => { const b = document.querySelector('#tlsd .sblk'), v = document.getElementById('tlv'); v.scrollLeft = b.offsetLeft - 40; })()"); await pg.wait_for_timeout(200)
        sb = await pg.locator("#tlsd .sblk .edge.b").bounding_box()
        await pg.mouse.move(sb["x"] + sb["width"] / 2, sb["y"] + sb["height"] / 2); await pg.mouse.down(); await pg.mouse.move(sb["x"] + 60, sb["y"] + sb["height"] / 2, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(300)
        e1 = await pg.evaluate(f"window.__txi.deck.list().find(s => s.id === '{sid}').endMs")
        C(e1 > e0, f"timeline: a slide's end drags later ({name})", [e0, e1])
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)

        # word timing
        await pg.click("#txviews [data-v=transcript]"); await pg.wait_for_timeout(500)
        if await pg.evaluate("document.getElementById('tx').dataset.markup !== 'on'"): await pg.click("#txtv [data-tv=markup]"); await pg.wait_for_timeout(400)
        i = await pg.evaluate("+[...document.querySelectorAll('#txc .xw')].find(e => e.textContent.trim().startsWith('Whitehead')).dataset.i")
        s0 = await pg.evaluate(f"{S}.data.words[{i}].s")
        if not mob:
            # held: press and hold, drag, let go
            wb = await pg.locator(f"#txc [data-i='{i}']").bounding_box()
            await pg.mouse.move(wb["x"] + wb["width"] / 2, wb["y"] + wb["height"] / 2); await pg.mouse.down(); await pg.wait_for_timeout(520)
            hd = await pg.evaluate("[!document.getElementById('txtime').hidden, document.getElementById('txtime').classList.contains('held')]")
            C(hd[0] and hd[1], f"timing: holding a word lays it over its sound ({name})", hd)
            await pg.mouse.move(wb["x"] + wb["width"] / 2 + 30, wb["y"] + 5, steps=4); await pg.mouse.move(wb["x"] + wb["width"] / 2 + 60, wb["y"] + 5, steps=4)
            await pg.screenshot(path=f"{H.OUT}/timing_held_{name}.png")
            await pg.mouse.up(); await pg.wait_for_timeout(450)
            tm = await pg.evaluate(f"[{S}.P.times, document.getElementById('txtime').hidden, document.getElementById('txsel').hidden]")
            C(str(i) in tm[0] and tm[0][str(i)][0] > s0 + 0.05 and tm[1] and tm[2], f"timing: dragged and let go, the word keeps its new time and the overlay closes ({name})", tm)
            C(await pg.evaluate(f"document.querySelector('#txc [data-i=\"{i}\"]').classList.contains('tm')"), f"timing: a moved word is marked in the transcript ({name})")
            sc = await pg.evaluate(f"(() => {{ const d = VC.timed({S}.data, {S}.P); return d.words[{i}].s; }})()")
            C(abs(sc - tm[0][str(i)][0]) < 1e-6, f"timing: the engine plays the word at its new time ({name})", sc)
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
            C(await pg.evaluate(f"Object.keys({S}.P.times).length") == 0, f"timing: undo gives it back its time ({name})")
            # a long drag: the next word gives way
            await pg.mouse.move(wb["x"] + wb["width"] / 2, wb["y"] + wb["height"] / 2); await pg.mouse.down(); await pg.wait_for_timeout(520)
            await pg.mouse.move(wb["x"] + 300, wb["y"] + 5, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(450)
            tm = await pg.evaluate(f"{S}.P.times")
            C(str(i) in tm and str(i + 1) in tm and abs(tm[str(i + 1)][0] - tm[str(i)][1]) < 0.002, f"timing: the word beside it gives way ({name})", tm)
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
            # the selected word's timing icon keeps it open: arrows nudge, esc closes
            await pg.dblclick(f"#txc [data-i='{i}']"); await pg.wait_for_timeout(450)
            await pg.click("#txsel [data-k=timing]"); await pg.wait_for_timeout(400)
            C(await pg.evaluate("!document.getElementById('txtime').hidden && !document.getElementById('txtime').classList.contains('held')"), f"timing: the selected word's timing icon keeps it open ({name})")
            await pg.keyboard.press("ArrowRight"); await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(200)
            tm = await pg.evaluate(f"[{S}.P.times['{i}'], window.__tx.state.past.length]")
            C(tm[0] and abs(tm[0][0] - (s0 + 0.02)) < 0.002, f"timing: the arrows nudge it by 10 ms ({name})", tm)
        else:
            # on a phone: the timing icon in the held word's row
            await pg.tap(f"#txc [data-i='{i}']"); await pg.wait_for_timeout(350)
            await pg.tap("#txsel [data-k=timing]"); await pg.wait_for_timeout(400)
            C(await pg.evaluate("!document.getElementById('txtime').hidden"), f"timing: the word's timing icon opens it ({name})")
        # kept open: the lit word drags over its sound, its edge stretches it
        wb = await pg.locator("#txtime .tmw.on").bounding_box()
        await pg.mouse.move(wb["x"] + wb["width"] / 2, wb["y"] + wb["height"] / 2); await pg.mouse.down(); await pg.mouse.move(wb["x"] + wb["width"] / 2 + 40, wb["y"] + wb["height"] / 2, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(300)
        t1 = await pg.evaluate(f"{S}.P.times['{i}']")
        C(t1 and t1[0] > s0 + 0.05, f"timing: kept open, the word drags to a new time ({name})", t1)
        hb = await pg.locator("#txtime .tmw.on .h.b").bounding_box()
        await pg.mouse.move(hb["x"] + hb["width"] / 2, hb["y"] + hb["height"] / 2); await pg.mouse.down(); await pg.mouse.move(hb["x"] + hb["width"] / 2 + 30, hb["y"] + hb["height"] / 2, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(300)
        t2 = await pg.evaluate(f"{S}.P.times['{i}']")
        C(t2 and abs(t2[0] - t1[0]) < 1e-6 and t2[1] > t1[1] + 0.02, f"timing: its edge stretches it ({name})", [t1, t2])
        await pg.screenshot(path=f"{H.OUT}/timing_{name}.png")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        C(await pg.evaluate("document.getElementById('txtime').hidden"), f"timing: esc closes it ({name})")
        H.SAVES.clear(); await pg.evaluate(f"{S}.flush()"); await pg.wait_for_timeout(400)
        C(any('"times":{"1.' + str(i) + '"' in x for x in H.SAVES), f"timing: moved words are saved with the recording's edits ({name})")
        C(not errs, f"timeline: no page errors ({name})", errs); await b.close()

async def t_edit(p, base):
    """The studio's second round: header (icons, the transcript / video swap, render up front), cards that stay in the window,
    the held-words card after release, the play bar (±5 s, arrows, speed dial, over the picture), the picture jumping to a
    selected word, one hover across transcript, timeline and picture, words dragged and snapped in the timeline, correct-all."""
    OPEN = "window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20"
    S = "window.__studio"
    for name, w, h, mob in (("desk", 1440, 900, False), ("short", 1280, 560, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, h, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function(OPEN, timeout=30000)
        await pg.evaluate("localStorage.removeItem('vc-tx')")
        if name == "short":
            # a card with its theme section open stays inside the window and scrolls inside
            await pg.evaluate("window.__tx.state.held = []; window.__tx.prefs.selTheme = true")
            el = pg.locator("#txc .xw").nth(40); await el.scroll_into_view_if_needed()
            await pg.evaluate("(() => { const ws = [...document.querySelectorAll('#txc .xw')].slice(40, 43); window.__tx.openSel(ws.map(x => +x.dataset.i), ws[2].getBoundingClientRect(), 'all'); })()")
            await pg.wait_for_timeout(400)
            r = await pg.evaluate("(() => { const p = document.getElementById('txsel'), r = p.getBoundingClientRect(); return [r.top, r.bottom, innerHeight, p.scrollHeight > p.clientHeight, getComputedStyle(p).overflowY]; })()")
            C(r[0] >= 0 and r[1] <= r[2] + 1 and r[4] == "auto", f"cards: a tall card stays in the window and scrolls ({name})", r)
            await pg.screenshot(path=f"{H.OUT}/ed_card_{name}.png")
            await pg.keyboard.press("Escape")
            # a mouse drag across words opens the card only when the button is let go
            a = await pg.locator("#txc .xw").nth(12).bounding_box(); z = await pg.locator("#txc .xw").nth(15).bounding_box()
            await pg.mouse.move(a["x"] + 2, a["y"] + a["height"] / 2); await pg.mouse.down()
            await pg.mouse.move(z["x"] + z["width"] - 2, z["y"] + z["height"] / 2, steps=8); await pg.wait_for_timeout(500)
            mid = await pg.evaluate("document.getElementById('txsel').hidden")
            await pg.mouse.up(); await pg.wait_for_timeout(400)
            after = await pg.evaluate("!document.getElementById('txsel').hidden")
            C(mid and after, f"cards: the held words' card waits until the mouse lets go ({name})", [mid, after])
            C(not errs, f"edit: no page errors ({name})", errs); await b.close(); continue

        # the header: icon undo / redo, one swap button, render up front
        hd = await pg.evaluate("[!!document.querySelector('#txundo svg'), document.getElementById('txswap').dataset.main, !!document.querySelector('.xtop #txrender'), !document.querySelector('#txctl [data-sec=video]')]")
        C(hd == [True, "transcript", True, True], f"header: undo is an icon; transcript / video is one button; render sits in the header ({name})", hd)
        await pg.click("#txswap"); await pg.wait_for_timeout(600)
        v = await pg.evaluate("[window.__tx.state.view, document.getElementById('txswap').dataset.main]")
        C(v == ["video", "video"], f"header: the swap button opens the video, which takes the large side ({name})", v)
        await pg.screenshot(path=f"{H.OUT}/ed_video_{name}.png")
        # the play bar: over the picture on a computer, under it on a phone; ±5 s and the arrows
        pb = await pg.evaluate("[document.getElementById('txpb').parentElement.id, window.__tx.state.view]")
        C(pb[0] == ("txvid" if mob else "txvbox"), f"play bar: {'under' if mob else 'over'} the picture in the video view ({name})", pb)
        await pg.evaluate("document.getElementById('au').currentTime = 20"); await pg.wait_for_timeout(100)
        await pg.click("#txback5"); await pg.wait_for_timeout(150)
        t1 = await pg.evaluate("document.getElementById('au').currentTime")
        await pg.keyboard.press("ArrowRight"); await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(150)
        t2 = await pg.evaluate("document.getElementById('au').currentTime")
        C(abs(t1 - 15) < 0.05 and abs(t2 - 25) < 0.05, f"play bar: back 5 s, and → twice goes on 10 s ({name})", [t1, t2])
        if not mob:
            await pg.mouse.move(700, 300); await pg.wait_for_timeout(500)
            op = await pg.evaluate("getComputedStyle(document.getElementById('txpb')).opacity")
            C(float(op) > 0.9, f"play bar: shows over the picture when the pointer is there ({name})", op)
            await pg.screenshot(path=f"{H.OUT}/ed_playbar_{name}.png")
            # a pointer passing over the play bar never moves the playback, even after a press the scrub never heard end
            # (here: a press whose pointer capture fails, as a cancelled or vanished pointer would leave it)
            sb = await pg.locator("#txscrub").bounding_box(); y = sb["y"] + sb["height"] / 2
            await pg.evaluate(f"(() => {{ const s = document.getElementById('txscrub'); s.dispatchEvent(new PointerEvent('pointerdown', {{pointerId: 77, button: 0, buttons: 1, clientX: {sb['x'] + 5}, clientY: {y}, bubbles: true}})); }})()")
            await pg.evaluate("document.getElementById('au').currentTime = 20"); await pg.wait_for_timeout(100)
            await pg.mouse.move(sb["x"] + sb["width"] * 0.2, y); await pg.mouse.move(sb["x"] + sb["width"] * 0.8, y, steps=6); await pg.wait_for_timeout(150)
            t3 = await pg.evaluate("document.getElementById('au').currentTime")
            C(abs(t3 - 20) < 0.05, f"play bar: hovering over the scrub never moves the playback ({name})", t3)
            # hovering shows the picture at that moment above the line, with its time; the line thickens
            pv = await pg.evaluate("""() => { const p = document.getElementById('txprev'), c = document.getElementById('txprevc'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 0) ink++;
              const r = p.getBoundingClientRect(), s = document.getElementById('txscrub').getBoundingClientRect(), m = /^(\\d+):(\\d\\d)/.exec(document.getElementById('txprevt').textContent);
              return { shown: !p.hidden && p.classList.contains('xon'), sec: m ? +m[1] * 60 + +m[2] : -1, w: c.width, ink: ink / Math.max(1, c.width * c.height), above: r.bottom <= s.top + 2, inside: r.left >= 0 && r.right <= innerWidth,
                lh: document.querySelector('#txscrub .trk').getBoundingClientRect().height, dur: window.__studio.data.duration }; }""")
            C(pv["shown"] and abs(pv["sec"] - 0.8 * pv["dur"]) < 2 and pv["w"] > 100 and pv["ink"] > 0.5 and pv["above"] and pv["inside"], f"play bar: hovering the scrub shows the picture at that moment, with its time, above the line ({name})", pv)
            C(pv["lh"] >= 3.5, f"play bar: the line thickens under the pointer ({name})", pv["lh"])
            await pg.screenshot(path=f"{H.OUT}/ed_scrub_preview_{name}.png")
            await pg.mouse.move(700, 300); await pg.wait_for_timeout(350)
            C(await pg.evaluate("document.getElementById('txprev').hidden"), f"play bar: the picture goes when the pointer leaves the line ({name})")
            # a press and drag on the scrub still seeks, and stops with the button
            await pg.mouse.move(sb["x"] + sb["width"] * 0.25, y); await pg.mouse.down(); await pg.mouse.move(sb["x"] + sb["width"] * 0.5, y, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(100)
            dur = await pg.evaluate("window.__studio.data.duration || document.getElementById('au').duration")
            t4 = await pg.evaluate("document.getElementById('au').currentTime")
            await pg.mouse.move(sb["x"] + sb["width"] * 0.9, y, steps=4); await pg.wait_for_timeout(100)
            t5 = await pg.evaluate("document.getElementById('au').currentTime")
            C(abs(t4 - dur * 0.5) < dur * 0.03 and abs(t5 - t4) < 0.3, f"play bar: dragging the scrub seeks, and stops when let go ({name})", [t4, t5, dur])
            # the speed dial ignores a pointer passing over it after a press it never heard end
            r0 = await pg.evaluate("document.getElementById('au').playbackRate")
            await pg.evaluate("(() => { const d = document.getElementById('txrate'), r = d.getBoundingClientRect(); d.dispatchEvent(new PointerEvent('pointerdown', {pointerId: 78, button: 0, buttons: 1, clientX: r.x + 10, clientY: r.y + 10, bubbles: true})); })()")
            db0 = await pg.locator("#txrate").bounding_box()
            await pg.mouse.move(db0["x"] + 10, db0["y"] + 10); await pg.mouse.move(db0["x"] + 10, db0["y"] - 60, steps=5); await pg.wait_for_timeout(100)
            C(await pg.evaluate("document.getElementById('au').playbackRate") == r0, f"speed dial: hovering never turns it ({name})")
        # the speed dial: drag up for faster; a double-click goes back to 1×
        db = await pg.locator("#txrate").bounding_box()
        await pg.mouse.move(db["x"] + 16, db["y"] + 16); await pg.mouse.down(); await pg.mouse.move(db["x"] + 16, db["y"] - 34, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(150)
        r1 = await pg.evaluate("[document.getElementById('au').playbackRate, document.getElementById('txratev').textContent]")
        await pg.dblclick("#txrate"); await pg.wait_for_timeout(150)
        r2 = await pg.evaluate("document.getElementById('au').playbackRate")
        C(abs(r1[0] - 1.5) < 0.06 and r1[1].endswith("×") and r2 == 1, f"play bar: the dial drags to 1.5×, a double-click goes back to 1× ({name})", [r1, r2])
        # a long rate (1.25×) still fits inside the dial's circle
        await pg.focus("#txrate")
        for _ in range(5): await pg.keyboard.press("ArrowUp")
        lf = await pg.evaluate("""() => { const d = document.getElementById('txrate').getBoundingClientRect(), b = document.getElementById('txratev').getBoundingClientRect();
          return [document.getElementById('txratev').textContent, b.left >= d.left + 2 && b.right <= d.right - 2, Math.round(b.width), Math.round(d.width)]; }""")
        C(lf[0] == "1.25×" and lf[1], f"play bar: 1.25× fits inside the dial ({name})", lf)
        await pg.screenshot(path=f"{H.OUT}/tl_dial_{name}.png", clip={"x": db["x"] - 40, "y": db["y"] - 20, "width": 120, "height": 72})
        await pg.dblclick("#txrate"); await pg.wait_for_timeout(100)
        # zoomed in, words are blocks: a tap lights one and the picture goes to it; a drag moves it
        await pg.evaluate("window.__txi.timeline.zoomTo(160)"); await pg.wait_for_timeout(300)
        i = await pg.evaluate("(() => { const ws = [...document.querySelectorAll('#tlwd .tw')]; const v = document.getElementById('tlv').getBoundingClientRect(); const w = ws.find(x => { const r = x.getBoundingClientRect(); return r.left > v.left + 60 && r.right < v.right - 60 && r.width > 24; }); if (w) w.scrollIntoView({inline: 'center'}); return w ? +w.dataset.i : -1; })()")
        C(i >= 0, f"timeline: zoomed in, the words are blocks ({name})", i)
        await pg.wait_for_timeout(200)
        if i >= 0:
            s0 = await pg.evaluate(f"{S}.data.words[{i}].s")
            await pg.evaluate("document.getElementById('au').pause()")
            await pg.click(f"#tlwd .tw[data-i='{i}']"); await pg.wait_for_timeout(250)
            lit = await pg.evaluate(f"[window.__txi.timeline.lit, document.getElementById('au').currentTime, !!document.querySelector('#tlwd .tw.on .xsnap')]")
            C(lit[0] == i and abs(lit[1] - s0) < 0.2 and lit[2], f"timeline: a tap lights the word, with its snap arrows, and the picture goes to it ({name})", [lit, s0])
            wb = await pg.locator(f"#tlwd .tw[data-i='{i}']").bounding_box()
            await pg.mouse.move(wb["x"] + wb["width"] / 2, wb["y"] + wb["height"] / 2); await pg.mouse.down()
            await pg.mouse.move(wb["x"] + wb["width"] / 2 + 32, wb["y"] + wb["height"] / 2, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
            t = await pg.evaluate(f"{S}.P.times['{i}']")
            C(t and abs(t[0] - (s0 + 32 / 160)) < 0.03, f"timeline: a word drags to a new time ({name})", [t, s0])
            await pg.click("#txundo"); await pg.wait_for_timeout(250)
            C(await pg.evaluate(f"!({S}.P.times || {{}})['{i}']"), f"timeline: undo takes the move back ({name})")
            # snap: the word moved half a second early, then snapped left to where its sound starts
            await pg.evaluate(f"window.__txi.timeSet({{ {i}: [{S}.data.words[{i}].s - 0.25, {S}.data.words[{i}].e - 0.25] }}, 'test')"); await pg.wait_for_timeout(250)
            await pg.click(f"#tlwd .tw[data-i='{i}']"); await pg.wait_for_timeout(200)
            if not mob: await pg.hover(f"#tlwd .tw[data-i='{i}']"); await pg.wait_for_timeout(250)
            await pg.screenshot(path=f"{H.OUT}/ed_snap_{name}.png")
            await pg.click(f"#tlwd .tw[data-i='{i}'] [data-snap=a]"); await pg.wait_for_timeout(300)
            t3 = await pg.evaluate(f"[({S}.P.times || {{}})['{i}'], window.__tx.state.past.slice(-1)[0].label]")
            C(t3[1].startswith("snapped left"), f"timeline: snap left moves the word onto its sound, one undo step ({name})", t3)
        # one hover: a word in the transcript lights in the timeline (and on the picture when it is drawn)
        if not mob:
            k = await pg.evaluate("+document.querySelector('#tlwd .tw:not(.on)').dataset.i")
            await pg.hover(f"#txc [data-i='{k}']"); await pg.wait_for_timeout(200)
            hv = await pg.evaluate(f"[document.querySelector('#tlwd .tw[data-i=\"{k}\"]').classList.contains('hov'), document.querySelector('#txc [data-i=\"{k}\"]').classList.contains('hov')]")
            C(hv == [True, True], f"hover: a word under the pointer in the transcript lights in the timeline ({name})", hv)
            bx = await pg.evaluate("(() => { const b = (typeof boxes !== 'undefined' && boxes) ? boxes[0] : null; return b ? b.i : -1; })()")
            if bx >= 0:
                await pg.hover(f"#txc [data-i='{bx}']"); await pg.wait_for_timeout(200)
                C(await pg.evaluate("!document.querySelector('#stage .xhov').hidden"), f"hover: and on the picture, where it is drawn ({name})")
                await pg.screenshot(path=f"{H.OUT}/ed_hover_{name}.png")
        # correct-all: one correction to every word with the same characters, one step
        await pg.click("#txswap"); await pg.wait_for_timeout(500)
        j = await pg.evaluate("(() => { const ws = [...document.querySelectorAll('#txc .xw')]; const by = {}; ws.forEach(x => { const t = x.textContent.trim(); (by[t] = by[t] || []).push(+x.dataset.i); }); const k = Object.keys(by).find(t => by[t].length >= 3 && /^[a-z]{3,}$/.test(t)); return k ? [k, by[k]] : null; })()")
        if j and not mob:
            await pg.evaluate(f"window.__tx.selectWord({j[1][0]})"); await pg.wait_for_timeout(300)
            await pg.keyboard.type(j[0].upper()); await pg.wait_for_timeout(250)
            al = await pg.evaluate("[!document.getElementById('txall').hidden, document.getElementById('txall').textContent]")
            al = al + [await pg.evaluate("document.getElementById('txsel').hidden")]
            C(al[0] and al[1] == f"all {len(j[1])}" and al[2], f"correct-all: typing over a word offers every “{j[0]}”; the selection's row goes ({name})", al)
            await pg.screenshot(path=f"{H.OUT}/ed_all_{name}.png")
            await pg.keyboard.press("Alt+Enter"); await pg.wait_for_timeout(300)
            fx = await pg.evaluate(f"[{j[1]}.map(i => {S}.fixes[i]), window.__tx.state.past.slice(-1)[0].label]")
            C(all(x == j[0].upper() for x in fx[0]) and "places" in fx[1], f"correct-all: every “{j[0]}” is corrected in one step ({name})", fx)
            await pg.click("#txundo"); await pg.wait_for_timeout(250); await pg.click("#txundo"); await pg.wait_for_timeout(250)
            C(await pg.evaluate(f"{j[1]}.every(i => !(i in {S}.fixes))"), f"correct-all: undo takes them all back ({name})")
        elif j:
            await pg.evaluate(f"window.__tx.editOpen({j[1][0]})"); await pg.wait_for_timeout(300)
            C(await pg.evaluate("!!document.querySelector('#txed .xall')"), f"correct-all: the field offers every “{j[0]}” ({name})")
            await pg.click("#txed .xall"); await pg.fill("#txed input[data-edit]", j[0].upper()); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(300)
            fx = await pg.evaluate(f"[{j[1]}.map(i => {S}.fixes[i]), window.__tx.state.past.slice(-1)[0].label]")
            C(all(x == j[0].upper() for x in fx[0]) and "places" in fx[1], f"correct-all: every “{j[0]}” is corrected in one step ({name})", fx)
            await pg.click("#txundo"); await pg.wait_for_timeout(250)
            C(await pg.evaluate(f"{j[1]}.every(i => !(i in {S}.fixes))"), f"correct-all: undo takes them all back ({name})")
        await pg.screenshot(path=f"{H.OUT}/ed_transcript_{name}.png")
        # render, from the header
        H.SAVES.clear(); await pg.click("#txrender"); await pg.wait_for_timeout(500)
        C(any('"render":{"at"' in x for x in H.SAVES) and await pg.evaluate("document.getElementById('txrender').classList.contains('asked')"), f"render: the header button asks for it and says so ({name})")
        C(not errs, f"edit: no page errors ({name})", errs); await b.close()


async def t_lines(p, base):
    """The transcript as a paragraph or lines; keys at the cursor in the text (join, new line, marks; on a computer); punctuation
    from the voice; hyphen joins; long pauses smoothed; play from a line; edits kept through an expired sign-in."""
    S, T = "window.__studio", "window.__tx"
    SW = "((i) => { for (const ph of window.__studio.scene.phrases) for (const L of ph.lines) for (const w of L.words) if (w.i === i) return w; return null; })"
    # a copy of the recording with a 6.5 s pause in it (words from 100 on start 6 s later), for smoothing, and a short pause after
    # every seventh word, for punctuation from the voice
    caps0 = H.CAPS; cj = json.load(open(caps0)); ws = cj["data"]["words"]; sh = 0
    for k, w in enumerate(ws):
        if k == 100: sh += 6
        w["s"] = round(w["s"] + sh, 3); w["e"] = round(w["e"] + sh, 3)
        if k % 7 == 3 and w["w"].strip()[-1:].isalpha(): sh += 0.35
    cj["duration"] = cj["data"]["duration"] = round((cj.get("duration") or cj["data"].get("duration") or ws[-1]["e"]) + sh, 3)
    H.CAPS = os.path.join(tempfile.mkdtemp(), "caps.json"); json.dump(cj, open(H.CAPS, "w"))
    try:
        for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
            b, pg, errs = await H.page(p, w, h, mob)
            await pg.goto(f"{base}/studio.html?id={H.AID}")
            await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20 && window.__studio.scene", timeout=30000)
            await pg.wait_for_timeout(400)
            C(await pg.evaluate("document.getElementById('tx').dataset.flow") == "para", f"lines: the transcript opens as paragraphs ({name})")
            await pg.click("#txtv [data-flow=lines]"); await pg.wait_for_timeout(500)
            # lines: each line of the transcript is one caption phrase
            ln = await pg.evaluate(f"(() => {{ const st = {T}.phraseStarts(); const bl = [...document.querySelectorAll('#txc .blk')]; return [document.getElementById('tx').dataset.flow, bl.length, bl.every(b => st.has(+b.querySelector('.xw').dataset.i))]; }})()")
            C(ln[0] == "lines" and ln[1] >= 5 and ln[2], f"lines: one caption phrase per line ({name})", ln)
            # a word in the middle of a line, lower case, no marks of its own
            jp = await pg.evaluate(f"""(() => {{ const d = {S}.data.words, T = {T}, bare = (t) => /^[\\p{{L}}']+$/u.test(t);
              for (const b of document.querySelectorAll('#txc .blk')) {{ const ws = [...b.querySelectorAll('.xw')]; if (ws.length < 5) continue;
                for (let k = 2; k < ws.length - 1; k++) {{ const j = +ws[k].dataset.i, p = +ws[k - 1].dataset.i;
                  if (T.jState(j) === 'space' && bare(d[p].w.trim()) && bare(d[j].w.trim()) && /^\\p{{Ll}}/u.test(d[j].w.trim()) && !d[p].fl && !d[j].fl) return [j, p]; }} }} return null; }})()""")
            C(jp is not None, f"lines: a word to work between ({name})", jp)
            if not jp: await b.close(); continue
            j, pv = jp

            async def at_edge(i):
                """the cursor before word i, by a click at its left edge"""
                await pg.evaluate(f"{T}.scrollToWord({i})"); await pg.wait_for_timeout(150)
                r = await pg.evaluate(f"document.querySelector('#txc .xw[data-i=\"{i}\"]').getBoundingClientRect().toJSON()")
                await pg.mouse.click(r["left"] + 1, r["top"] + r["height"] / 2); await pg.wait_for_timeout(250)

            async def press(k):
                await pg.keyboard.press("Shift+Space" if k == " " else k); await pg.wait_for_timeout(700)

            if not mob:
                # a click at the edge of a word puts the cursor before it; nothing opens
                await at_edge(j)
                cs = await pg.evaluate(f"[JSON.stringify({T}.selModel()), document.getElementById('txsel').hidden]")
                C(json.loads(cs[0]) == {"a": {"i": j, "o": 0}, "b": {"i": j, "o": 0}, "c": True} and cs[1], f"cursor: the edge of a word puts the cursor before it, no card ({name})", cs)
                await pg.screenshot(path=f"{H.OUT}/ln_caret_{name}.png")
                # enter: a new line (a new phrase) starts at the word; again: nothing more
                await press("Enter")
                br = await pg.evaluate(f"[({S}.P.breaks || {{}})[{j}], {T}.phraseStarts().has({j}), !![...document.querySelectorAll('#txc .blk')].find(b => +b.querySelector('.xw').dataset.i === {j})]")
                C(br == [1, True, True], f"cursor: enter starts a new phrase at the word, in the captions and the transcript ({name})", br)
                n0 = await pg.evaluate(f"{T}.state.past.length")
                await at_edge(j); await press("Enter")
                n1 = await pg.evaluate(f"[{T}.state.past.length, ({S}.P.breaks || {{}})[{j}]]")
                C(n1 == [n0, 1], f"cursor: a second enter adds nothing (one new line is enough) ({name})", [n0, n1])
                # backspace: the new line goes (same phrase, a space), then the space goes (joined)
                await at_edge(j); await press("Backspace")
                bk = await pg.evaluate(f"[({S}.P.breaks || {{}})[{j}], {T}.phraseStarts().has({j}), {T}.jState({j})]")
                C(bk == [0, False, "space"], f"cursor: backspace joins the two lines into one phrase ({name})", bk)
                await at_edge(j); await press("Backspace")
                gl = await pg.evaluate(f"(() => {{ const a = {SW}({pv}), c = {SW}({j}); return [({S}.P.breaks || {{}})[{j}], !!document.querySelector('#txc .sp.gl[data-j=\"{j}\"]'), a && c ? Math.abs(c.x - (a.x + a.width)) : -1, c && c.glue]; }})()")
                C(gl[0] == -1 and gl[1] and 0 <= gl[2] < 0.6 and gl[3], f"cursor: backspace again joins the words with no space, on screen too ({name})", gl)
                await pg.screenshot(path=f"{H.OUT}/ln_joined_{name}.png")
                # shift and space give the space back
                await at_edge(j); await press(" ")
                C(await pg.evaluate(f"({S}.P.breaks || {{}})[{j}]") == 0, f"cursor: shift-space gives the space back ({name})")
                for _ in range(4): await pg.click("#txundo"); await pg.wait_for_timeout(250)
                C(await pg.evaluate(f"Object.keys({S}.P.breaks || {{}}).length") == 0, f"cursor: undo takes the joins back ({name})")
                # a mark typed at the cursor follows the word before it; a full stop gives the next word a capital
                await at_edge(j); await press(",")
                pa = await pg.evaluate(f"[({S}.P.punctAdd || {{}})[{pv}], (document.querySelector('#txc .pa[data-pa=\"{pv}\"]') || {{}}).textContent, {SW}({pv}).text, {S}.P.punct]")
                C(pa[0] == "," and pa[1] == "," and (pa[2].endswith(",") or not pa[3]), f"marks: a comma typed at the cursor follows the word, in the captions too ({name})", pa)
                await at_edge(j); await press(".")
                cap = await pg.evaluate(f"[({S}.P.punctAdd || {{}})[{pv}], document.querySelector('#txc .xw[data-i=\"{j}\"]').textContent, {SW}({j}).text]")
                C(cap[0] == "." and cap[1][:1].isupper() and (cap[2][:1].isupper() or cap[2][:1] == cap[2][:1].lower() == cap[2][:1].upper()), f"marks: a full stop gives the next word a capital, in the transcript and the captions ({name})", cap)
                await at_edge(j); await press(".")
                C(await pg.evaluate(f"({S}.P.punctAdd || {{}})[{pv}]") == "…", f"marks: a second full stop trails off (…) ({name})")
                await at_edge(j); await press("Backspace")
                C(await pg.evaluate(f"({S}.P.punctAdd || {{}})[{pv}] == null"), f"marks: backspace takes the mark off first ({name})")
                # a hyphen joins the next word with no space
                await at_edge(j); await press("-")
                hy = await pg.evaluate(f"(() => {{ const a = {SW}({pv}), c = {SW}({j}); return [({S}.P.punctAdd || {{}})[{pv}], {T}.glued({j}), a.text.endsWith('-'), Math.abs(c.x - (a.x + a.width)) < 0.6 || c.base !== a.base]; }})()")
                C(hy == ["-", True, True, True], f"hyphen: a hyphen joins the next word with no gap ({name})", hy)
                await pg.screenshot(path=f"{H.OUT}/ln_hyphen_{name}.png")
                await pg.click("#txundo"); await pg.wait_for_timeout(300)
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(100)
            # punctuation suggested from the voice: faint marks, a tap adds one, "add all" the rest as one step
            await pg.click("#txtv [data-tv=punct]"); await pg.wait_for_timeout(500)
            sg = await pg.evaluate(f"[document.querySelectorAll('#txc .pg').length, Object.keys({T}.suggest()).length]")
            C(sg[0] > 3 and sg[0] == sg[1], f"punctuation: suggestions show faintly ({name})", sg)
            await pg.screenshot(path=f"{H.OUT}/ln_suggest_{name}.png")
            q = await pg.evaluate("(() => { const e = document.querySelector('#txc .pg'); e.scrollIntoView({block: 'center'}); return [+e.dataset.pg, e.textContent]; })()")
            await pg.click(f"#txc .pg[data-pg='{q[0]}']"); await pg.wait_for_timeout(700)
            C(await pg.evaluate(f"({S}.P.punctAdd || {{}})[{q[0]}]") == q[1], f"punctuation: a tap on a suggestion adds it ({name})", q)
            n2 = await pg.evaluate("document.querySelectorAll('#txc .pg').length")
            await pg.click("#txtv [data-tv=all]"); await pg.wait_for_timeout(800)
            al = await pg.evaluate(f"[document.querySelectorAll('#txc .pg').length, Object.keys({S}.P.punctAdd || {{}}).length, {T}.state.past.slice(-1)[0].label]")
            C(al[0] == 0 and al[1] == n2 + 1 and "added" in al[2], f"punctuation: add all puts every suggestion in, one step ({name})", al)
            await pg.click("#txundo"); await pg.wait_for_timeout(300); await pg.click("#txundo"); await pg.wait_for_timeout(300)
            # with words selected, the suggestions in them only: from the selection's row, or the row over the transcript
            sq = await pg.evaluate(f"Object.keys({T}.suggest()).map(Number).sort((a, b) => a - b)")
            ids = list(range(sq[1] - 1, sq[2] + 1)); k_in = [q for q in sq if ids[0] <= q <= ids[-1]]
            await pg.evaluate(f"{T}.openSel({ids}, null)"); await pg.wait_for_timeout(400)
            sr = await pg.evaluate("[!!document.querySelector('#txsel [data-k=punct]'), document.querySelector('#txtv [data-tv=all]').textContent]")
            C(sr == [True, f"add {len(k_in)} in selection"], f"punctuation: with words selected, their suggestions are offered on their own ({name})", sr)
            await pg.screenshot(path=f"{H.OUT}/ln_suggest_sel_{name}.png")
            if mob: await pg.tap("#txsel [data-k=punct]")
            else: await pg.click("#txsel [data-k=punct]")
            await pg.wait_for_timeout(500)
            si = await pg.evaluate(f"[Object.keys({S}.P.punctAdd || {{}}).map(Number).sort((a, b) => a - b), {T}.state.past.slice(-1)[0].label, document.querySelectorAll('#txc .pg').length]")
            C(si[0] == k_in and "in the selection" in si[1] and si[2] == len(sq) - len(k_in), f"punctuation: only the selected words' marks go in, one step; the rest stay suggested ({name})", si)
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
            await pg.evaluate("window.__txi.closeSel(true)"); await pg.wait_for_timeout(200)
            await pg.click("#txtv [data-tv=punct]"); await pg.wait_for_timeout(300)
            # paragraph: running prose; each caption's words carry its group, and light together under the pointer
            await pg.click("#txtv [data-flow=para]"); await pg.wait_for_timeout(500)
            pr = await pg.evaluate("[document.getElementById('tx').dataset.flow, document.querySelectorAll('#txc .blk').length, document.querySelectorAll('#txc .xw.ga').length, document.querySelectorAll('#txc .xw.gk-u').length]")
            C(pr[0] == "para" and pr[1] < ln[1] and pr[2] > 3 and pr[3] > 20, f"paragraph: running prose, each caption's words grouped ({name})", pr)
            await pg.evaluate("document.getElementById('txlog').scrollTop = 0"); await pg.wait_for_timeout(150)
            await pg.screenshot(path=f"{H.OUT}/ln_paragraph_{name}.png")
            # join: words across a paragraph break, joined from the selection's row, share one caption and one paragraph; again, the join goes
            pb = await pg.evaluate(f"{T}.blocks().map(B => B.ids[0])")
            C(len(pb) > 1, f"paragraph: a long recording breaks into paragraphs ({name})", pb)
            if len(pb) > 1:
                j = pb[1]
                ids = await pg.evaluate(f"[...document.querySelectorAll('#txc .xw')].map(e => +e.dataset.i).filter(i => i >= {j} - 3 && i <= {j} + 2)")
                await pg.evaluate(f"{T}.openSel({ids})"); await pg.wait_for_timeout(350)
                j0 = await pg.evaluate("(() => { const b = document.querySelector('#txsel [data-k=join]'); return b && [b.getAttribute('aria-pressed'), b.dataset.tip]; })()")
                C(j0 and j0[0] is None and j0[1].startswith("join"), f"join: the selection's row offers join for words across two captions ({name})", j0)
                await pg.click("#txsel [data-k=join]"); await pg.wait_for_timeout(900)
                jn = await pg.evaluate(f"[({S}.P.breaks || {{}})[{j}], {T}.phraseStarts().has({j}), {T}.blocks().some(B => B.ids.includes({j}) && B.ids.includes({ids[0]})), {T}.state.past.slice(-1)[0].label, document.getElementById('txtoast').textContent]")
                C(jn[0] == 0 and (not jn[1] or jn[4].startswith("too long for one caption")) and jn[2] and jn[3].startswith("one caption"),
                  f"join: the words share one caption (or a full caption says so), and one paragraph in the text ({name})", jn)
                C(await pg.evaluate("(() => { const b = document.querySelector('#txsel:not([hidden]) [data-k=join]'); return !!b && b.getAttribute('aria-pressed') === 'true'; })()"), f"join: the button shows as on once they share one ({name})")
                await pg.screenshot(path=f"{H.OUT}/ln_join_{name}.png")
                await pg.click("#txsel [data-k=join]"); await pg.wait_for_timeout(900)
                C(await pg.evaluate(f"({S}.P.breaks || {{}})[{j}] === undefined && {T}.phraseStarts().has({j})"), f"join: a tap again gives the break back to the pause ({name})")
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
                if await pg.evaluate("!document.getElementById('txsel').hidden"): await pg.evaluate("(window.__tx.closeSel || window.__txi.closeSel)()")
            await pg.click("#txtv [data-flow=lines]"); await pg.wait_for_timeout(400)
            # smooth pauses: the 6 s pause plays as about 1.2 s
            await pg.click("#txtv [data-tv=squeeze]"); await pg.wait_for_timeout(800)
            sq = await pg.evaluate(f"(() => {{ const c = window.__txi.CUTS(), g = {S}.data.words[100].s - {S}.data.words[99].e, cut = c.reduce((a, x) => a + x[1] - x[0], 0); return [{S}.P.squeeze, c.length, +(g - cut).toFixed(2)]; }})()")
            C(sq[0] == 1 and sq[1] >= 1 and 1.1 <= sq[2] <= 1.3, f"smooth pauses: a 6 s pause plays as about 1.2 s ({name})", sq)
            await pg.click("#txtv [data-tv=squeeze]"); await pg.wait_for_timeout(500)
            C(await pg.evaluate(f"[+{S}.P.squeeze, window.__txi.CUTS().length]") == [0, 0], f"smooth pauses: off, the pauses are as recorded ({name})")
            # play from a line (with markup): its time shows beside the line under the pointer; a click plays from its first word
            if not mob:
                await pg.click("#txtv [data-tv=markup]"); await pg.wait_for_timeout(400)
                k = await pg.evaluate("(() => { const b = [...document.querySelectorAll('#txc .blk')][3]; b.scrollIntoView({block: 'center'}); const ws = b.querySelectorAll('.xw'); return [+ws[0].dataset.i, +ws[ws.length - 1].dataset.i]; })()")
                await pg.wait_for_timeout(150); await pg.hover(f"#txc .xw[data-i='{k[1]}']"); await pg.wait_for_timeout(200)
                C(await pg.evaluate("!document.getElementById('txgut').hidden"), f"play from a line: its time shows beside it ({name})")
                await pg.screenshot(path=f"{H.OUT}/ln_gutter_{name}.png")
                await pg.click("#txgut"); await pg.wait_for_timeout(400)
                t0 = await pg.evaluate(f"[au.currentTime, {S}.data.words[{k[0]}].s, au.paused]")
                C(abs(t0[0] - t0[1]) < 0.6 and not t0[2], f"play from a line: plays from its first word ({name})", t0)
                await pg.evaluate("au.pause()")
            C(not errs, f"lines: no page errors ({name})", errs); await b.close()
    finally:
        H.CAPS = caps0
    # edits made while signed out wait on the device and come back, saved
    b, pg, errs = await H.page(p, 1440, 900)
    await pg.context.add_init_script(f"localStorage.setItem('vc2-pending:{H.AID}', JSON.stringify({{v: 1, audioId: '{H.AID}', base: 1, updatedAt: Date.now(), params: {{breaks: {{'7': 1}}}}, fixes: {{'3': 'kept'}}}}))")
    H.SAVES.clear(); await pg.goto(f"{base}/studio.html?id={H.AID}")
    await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
    await pg.wait_for_timeout(1500)
    kp = await pg.evaluate("[window.__studio.fixes['3'], (window.__studio.P.breaks || {})['7']]")
    C(kp == ["kept", 1] and any('"kept"' in x for x in H.SAVES), "sign-in: edits kept on the device come back and are saved", [kp, len(H.SAVES)])
    await b.close()
    # a recording opened for the first time takes the last look, and nothing that belonged to the recording before it
    b, pg, errs = await H.page(p, 1440, 900)
    await pg.context.add_init_script("localStorage.setItem('vc2-params', JSON.stringify({preset: 'Typewriter', times: {'4': [5.2, 5.6]}, cuts: [[1, 2]], breaks: {'3': 1}, punctAdd: {'2': ','}, edits: {'1': 'strong'}, thEdits: {'1': 'x'}, marks: {'1': 'accent'}}))")
    await pg.goto(f"{base}/studio.html?id={H.AID}")
    await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
    await pg.wait_for_timeout(600)
    fl = await pg.evaluate("(() => { const P = window.__studio.P, n = (k) => Array.isArray(P[k]) ? P[k].length : Object.keys(P[k] || {}).length; return [P.preset, ['times', 'cuts', 'breaks', 'punctAdd', 'edits', 'thEdits', 'marks'].map(n)]; })()")
    C(fl == ["Typewriter", [0] * 7], "first open: the last look carries over, another recording's edits do not", fl)
    await b.close()
    # edits that point past the recording's last word are another recording's: cleared on open, and saved so
    b, pg, errs = await H.page(p, 1440, 900)
    await pg.context.add_init_script(f"localStorage.setItem('vc2-pending:{H.AID}', JSON.stringify({{v: 1, audioId: '{H.AID}', base: 1, updatedAt: Date.now(), params: {{preset: 'Typewriter', denoise: 'off', times: {{'4': [5.2, 5.6]}}, breaks: {{'7': 1}}, punctAdd: {{'99999': '.'}}}}, fixes: {{}}}}))")
    H.SAVES.clear(); await pg.goto(f"{base}/studio.html?id={H.AID}")
    await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
    await pg.wait_for_timeout(1500)
    fr = await pg.evaluate("(() => { const P = window.__studio.P, n = (k) => Object.keys(P[k] || {}).length; return [P.preset, P.denoise, n('times'), n('breaks'), n('punctAdd')]; })()")
    C(fr == ["Typewriter", "off", 0, 0, 0] and H.SAVES and '99999' not in H.SAVES[-1], "foreign edits: cleared on open, the look and sound level kept, saved", [fr, len(H.SAVES)])
    await b.close()
    # near the end of Google's hour the studio renews the sign-in through the Library and comes back to the same recording
    b, pg, errs = await H.page(p, 1440, 900)
    ctx = pg.context
    await ctx.add_init_script("if (!sessionStorage.getItem('t-short')) { sessionStorage.setItem('t-short', '1'); localStorage.setItem('vc.token', JSON.stringify({value: 'x', exp: Date.now() + 600000})); } localStorage.setItem('vc.clientId', JSON.stringify('t.apps.googleusercontent.com'));")
    seen = []

    async def google(route):
        from urllib.parse import urlparse, parse_qs, quote
        q = parse_qs(urlparse(route.request.url).query); seen.append(q.get("prompt", [""])[0])
        back = q["redirect_uri"][0] + "#access_token=NEW&expires_in=3600&scope=" + quote(q["scope"][0]) + "&state=" + q["state"][0]
        await route.fulfill(content_type="text/html", body=f"<script>location.replace({json.dumps(back)})</script>")
    await ctx.route("https://accounts.google.com/**", google)
    nav = []; pg.on("framenavigated", lambda f: nav.append(f.url) if f == pg.main_frame else None)
    await pg.goto(f"{base}/studio.html?id={H.AID}")
    await pg.wait_for_function("location.pathname.endsWith('studio.html') && window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
    C(seen == ["none"] and any("renew=studio.html" in u for u in nav) and f"studio.html?id={H.AID}" in pg.url, "sign-in: renewed quietly through the Library, back in the studio", [seen, nav])
    C(not errs, "sign-in: no page errors", errs); await b.close()


async def t_panels(p, base):
    """The top line, the side panels' edges (width, fold, rail) and the looks panel (LOG 2.0), on a computer and a phone."""
    T = "window.__tx"
    for name, w, hh, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, hh, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
        await pg.wait_for_timeout(900)
        # the top line: back, the mark, the name, a status dot (its words in the tip), undo, the views, render; no panel buttons, no title=
        top = await pg.evaluate("""() => { const t = document.querySelector('#tx .xtop'), k = document.getElementById('txkept');
          return { h: t.getBoundingClientRect().height, lib: !!t.querySelector('#txlib svg'), panels: !!t.querySelector('#txtagsb, #txtoolsb'),
            dot: k.getBoundingClientRect().width, kt: k.dataset.tip || '', kc: k.className, text: k.textContent,
            titles: [...document.querySelectorAll('#tx [title]')].map((e) => e.id || e.className).slice(0, 5),
            name: document.getElementById('txdate').dataset.tip }; }""")
        C(top["lib"] and not top["panels"] and (top["h"] <= 52 if not mob else top["h"] <= 110), f"top line: back, the recording, undo, views and render; the panels' buttons sit at their edges ({name})", top)
        C(top["dot"] <= 8 and not top["text"] and top["kt"] and ("ok" in top["kc"] or "busy" in top["kc"]), f"top line: saving shows as a dot, its words in the tip ({name})", top)
        C(not top["titles"] and top["name"], f"top line: one tip component, no title attributes ({name})", top)
        if not mob:
            # the right edge drags the picture panel's width, kept on the device; a double-click gives the usual width back
            g = await pg.evaluate("(() => { const r = document.getElementById('txgr').getBoundingClientRect(); return [r.left, r.top + 400, document.getElementById('txtools').getBoundingClientRect().width]; })()")
            await pg.mouse.move(g[0], g[1]); await pg.mouse.down(); await pg.mouse.move(g[0] - 50, g[1], steps=5); await pg.mouse.move(g[0] - 100, g[1], steps=5); await pg.mouse.up(); await pg.wait_for_timeout(300)
            wd = await pg.evaluate(f"[document.getElementById('txtools').getBoundingClientRect().width, ({T}.prefs.w || {{}}).tools, JSON.parse(localStorage.getItem('vc-tx') || '{{}}').w]")
            C(abs(wd[0] - (g[2] + 100)) < 3 and wd[1] == round(wd[0]), f"panels: dragging the edge widens the panel, and the width is kept ({name})", [g, wd])
            await pg.mouse.dblclick(g[0] - 100, g[1]); await pg.wait_for_timeout(300)
            C(abs(await pg.evaluate("document.getElementById('txtools').getBoundingClientRect().width") - 280) < 2, f"panels: a double-click on the edge gives the usual width back ({name})")
            # the tab on the left edge folds the looks to a rail with its name; a tap on the rail opens them again
            mid0 = await pg.evaluate("document.querySelector('.xstage').getBoundingClientRect().width")
            await pg.click("#txtagsb"); await pg.wait_for_timeout(400)
            f = await pg.evaluate("""() => { const g = document.getElementById('txgl'), t = document.getElementById('txtagsb');
              return [document.getElementById('tx').dataset.tags, g.classList.contains('shut'), Math.round(g.getBoundingClientRect().width), getComputedStyle(t.querySelector('span')).display, t.getAttribute('aria-expanded'), document.querySelector('.xstage').getBoundingClientRect().width]; }""")
            C(f[0] == "closed" and f[1] and 28 <= f[2] <= 36 and f[3] != "none" and f[4] == "false" and f[5] > mid0 + 200, f"panels: the tab folds the looks into a named rail; the middle takes the room ({name})", f)
            await pg.screenshot(path=f"{H.OUT}/pn_folded_{name}.png")
            await pg.mouse.click(f[2] / 2, 500); await pg.wait_for_timeout(400)
            C(await pg.evaluate("document.getElementById('tx').dataset.tags === 'open' && !document.getElementById('txgl').classList.contains('shut')"), f"panels: a tap anywhere on the rail opens the looks ({name})")
            # the looks panel: compact faces, chips in their own colours, the i behind each section
            await pg.evaluate("['type', 'format', 'motion'].forEach((s) => document.querySelector(`#txctl [data-sec=${s}]`).open = true)")
            fz = await pg.evaluate("""() => { const f = document.querySelector('#txctl .fonts'), c = document.querySelector('#txlooks .lk[data-look=Poster]');
              return { h: f.getBoundingClientRect().height, n: f.children.length, aa: [...f.children].every((b) => b.textContent === 'Aa' && b.style.fontFamily),
                bg: getComputedStyle(c).backgroundColor, tiles: document.querySelectorAll('#txctl .xtl svg').length, i: document.querySelectorAll('#txctl summary .xsi').length,
                mo: document.querySelectorAll('#txctl .xmo').length }; }""")
            C(fz["aa"] and fz["h"] < 200 and fz["n"] > 8, f"looks: every face as Aa in itself, in a compact grid ({name})", fz)
            C(fz["bg"] not in ("rgba(0, 0, 0, 0)", "") and fz["tiles"] >= 8 and fz["i"] >= 6 and fz["mo"] == 11, f"looks: chips in their own colours, layouts as pictures, chips that play their motion, an i per section ({name})", fz)
            # a choice under a resting pointer shows on the picture, saves nothing and leaves no step; leaving puts the look back; a click keeps it
            f0, n0 = await pg.evaluate(f"[window.__studio.P.font, {T}.state.past.length]")
            other = await pg.evaluate(f"[...document.querySelectorAll('#txctl .fo')].map((b) => b.dataset.v).find((v) => v !== '{f0}')")
            await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(400); H.SAVES.clear()
            await pg.hover(f"#txctl .fo[data-v='{other}']"); await pg.wait_for_timeout(1700)
            pv = await pg.evaluate(f"[window.__studio.P.font, window.__vcPreview, {T}.state.past.length, document.querySelector('#txctl .fnm').textContent]")
            C(pv[0] == other and pv[1] and pv[2] == n0 and other in pv[3] and not H.SAVES, f"looks: a face under the pointer shows on the picture, with its name; nothing saved, no step ({name})", [pv, len(H.SAVES)])
            await pg.mouse.move(700, 600); await pg.wait_for_timeout(700)
            C(await pg.evaluate("window.__studio.P.font") == f0 and not H.SAVES, f"looks: leaving puts the face back ({name})", len(H.SAVES))
            await pg.click(f"#txctl .fo[data-v='{other}']"); await pg.wait_for_timeout(1800)
            k = await pg.evaluate(f"[window.__studio.P.font, {T}.state.past.length, {T}.state.past.slice(-1)[0].label, document.querySelector(`#txctl .fo[data-v='{other}']`).getAttribute('aria-pressed')]")
            C(k[0] == other and k[1] == n0 + 1 and k[2].startswith("type") and k[3] == "true" and any(other in x for x in H.SAVES), f"looks: a click keeps the face, one step, saved ({name})", [k, len(H.SAVES)])
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
            # the quantities are effect cards: compact, the amount as a band, no meters, the section's note only behind its i
            await pg.evaluate("document.querySelectorAll('#txctl details').forEach((d) => d.open = ['voice', 'meaning', 'motion', 'format'].includes(d.dataset.sec))"); await pg.wait_for_timeout(300)
            fc = await pg.evaluate("""() => { const v = document.querySelector('#txctl [data-sec=voice]'), g = v.querySelector('.fxg'), c = v.querySelector('[data-k=lift]');
              return { n: v.querySelectorAll('.fxc').length, gh: g.getBoundingClientRect().height, meters: document.querySelectorAll('#txctl .ds-meter').length, notes: document.querySelectorAll('#txctl .xfirst').length,
                tip: v.querySelector('summary .xsi').dataset.tip, role: c.getAttribute('role'), a: c.style.getPropertyValue('--a'), name: c.textContent.replace(/[0-9.]/g, ''),
                face: getComputedStyle(c.querySelector('.fxw')).fontFamily, cols: getComputedStyle(g).gridTemplateColumns.split(' ').length }; }""")
            C(fc["n"] == 8 and fc["gh"] < 140 and fc["cols"] >= 3 and not fc["meters"] and fc["role"] == "slider" and fc["a"] and fc["name"] == "lift" and fc["face"].strip("'\"") == await pg.evaluate("window.__studio.P.font"),
              f"cards: the voice's eight quantities as small cards in the captions' face, three to a line, no meters ({name})", fc)
            C(not fc["notes"] and "shape the letters" in fc["tip"], f"cards: a section's note only behind its i, no note under its name ({name})", fc)
            # a tap turns an effect full on, a tap at full turns it off, each one step; a measure is set where it is tapped
            n0 = await pg.evaluate(f"{T}.state.past.length"); tr0 = await pg.evaluate("window.__studio.P.trace")
            await pg.click("#txctl [data-k=trace]"); await pg.wait_for_timeout(300)
            t1 = await pg.evaluate(f"[window.__studio.P.trace, {T}.state.past.length, document.querySelector('#txctl [data-k=trace]').getAttribute('aria-valuenow')]")
            await pg.click("#txctl [data-k=trace]"); await pg.wait_for_timeout(300)
            t2 = await pg.evaluate(f"[window.__studio.P.trace, {T}.state.past.length, document.querySelector('#txctl [data-k=trace]').classList.contains('z')]")
            C(tr0 < 1 and t1[0] == 1 and t1[1] == n0 + 1 and t1[2] == "1" and t2[0] == 0 and t2[1] == n0 + 2 and t2[2], f"cards: a tap turns an effect full on, a tap at full turns it off, one step each ({name})", [tr0, t1, t2])
            sz = await pg.locator("#txctl [data-k=size]").bounding_box()
            await pg.mouse.click(sz["x"] + sz["width"] * 0.25, sz["y"] + sz["height"] / 2); await pg.wait_for_timeout(300)
            C(abs(await pg.evaluate("window.__studio.P.size") - 75) <= 2, f"cards: a tap on a measure sets it where it was tapped ({name})", await pg.evaluate("window.__studio.P.size"))
            await pg.focus("#txctl [data-k=lift]"); l0 = await pg.evaluate("window.__studio.P.lift"); await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(200)
            C(abs(await pg.evaluate("window.__studio.P.lift") - (l0 + 0.1)) < 1e-6, f"cards: the arrow keys step a focused card ({name})", [l0, await pg.evaluate("window.__studio.P.lift")])
            # the card moves while the pointer rests on it, and holds still at rest
            await pg.mouse.move(700, 500); await pg.evaluate("document.activeElement.blur()"); await pg.wait_for_timeout(2200)
            fr = await pg.evaluate("""() => new Promise((ok) => { const i = document.querySelector('#txctl [data-k=lift] .fxw i'); const a = i.style.transform; setTimeout(() => ok([a, i.style.transform]), 300); })""")
            C(fr[0] == fr[1] and fr[0] != "translateY(0.00px)", f"cards: a card at rest holds a still frame of its effect ({name})", fr)
            await pg.hover("#txctl [data-k=lift]"); await pg.wait_for_timeout(200)
            fr = await pg.evaluate("""() => new Promise((ok) => { const i = document.querySelector('#txctl [data-k=lift] .fxw i'); const a = i.style.transform; setTimeout(() => ok([a, i.style.transform]), 300); })""")
            C(fr[0] != fr[1], f"cards: under the pointer a card plays its effect ({name})", fr)
            # the chips play their motion on their own label when tapped
            await pg.click("#txctl [data-k=unit][data-v=syllable]"); await pg.wait_for_timeout(40)
            an = await pg.evaluate("[...document.querySelectorAll('#txctl [data-k=unit][data-v=syllable] .u')].map((u) => u.textContent + ':' + u.getAnimations().length)")
            C(len(an) == 3 and an[0].startswith("syl") and all(x.endswith(":1") for x in an), f"chips: types by syllable plays its own label a syllable at a time ({name})", an)
            await pg.click("#txundo"); await pg.wait_for_timeout(300)
            # theme colours: small chips, two or more to a line; the full name over the neighbours when the pointer reaches one, nothing moves
            tg = await pg.evaluate("""() => { const g = document.querySelector('#txctl .thg'), c = g.querySelector('.xthc'); return { cols: getComputedStyle(g).gridTemplateColumns.split(' ').length, h: c.getBoundingClientRect().height, gh: g.getBoundingClientRect().height,
              cut: [...g.querySelectorAll('.xthc')].some((b) => b.scrollWidth > b.clientWidth + 1) }; }""")
            longest = await pg.evaluate("(() => { const b = [...document.querySelectorAll('#txctl .xthc')].sort((x, y) => (y.scrollWidth - y.clientWidth) - (x.scrollWidth - x.clientWidth))[0]; b.scrollIntoView({block: 'center'}); return b.dataset.th; })()")
            w0 = await pg.evaluate(f"document.querySelector(`#txctl .xthc[data-th=\"{longest}\"]`).getBoundingClientRect().width")
            await pg.hover(f"#txctl .xthc[data-th=\"{longest}\"]"); await pg.wait_for_timeout(500)
            wide = await pg.evaluate(f"(() => {{ const b = document.querySelector(`#txctl .xthc[data-th=\"{longest}\"]`); return [b.getBoundingClientRect().width, b.scrollWidth <= b.clientWidth + 1, document.querySelector('#txctl .thg').getBoundingClientRect().height]; }})()")
            C(tg["cols"] >= 2 and tg["h"] <= 24 and tg["cut"], f"themes: the colour chips are small, two or more to a line ({name})", tg)
            C(wide[0] > w0 + 10 and wide[1] and abs(wide[2] - tg["gh"]) < 1, f"themes: a chip shows its full name over its neighbours, and nothing moves ({name})", [w0, wide, tg["gh"]])
            # energy: presets of the five cards under them; resting on one shows its amounts on the cards and the picture, a click keeps it,
            # and a custom setting of the five is kept as a preset of his own (Studio/looks.json), forgotten with a confirm in place
            await pg.mouse.move(700, 500); await pg.wait_for_timeout(300)
            en = await pg.evaluate("""() => { const x = document.querySelector('#txctl .xen'); return { chips: [...x.querySelectorAll('.xep[data-dir]')].map((b) => b.querySelectorAll('.xbars i').length), cards: [...x.querySelectorAll('.fxc')].map((c) => c.dataset.k), sub: x.querySelector('.xenh small').textContent }; }""")
            C(len(en["chips"]) >= 6 and all(n == 5 for n in en["chips"]) and en["cards"] == ["linger", "ripple", "sway", "shimmer", "glow"] and "five" in en["sub"], f"energy: presets framed with the five cards they set, each preset's five amounts as bars ({name})", en)
            n0 = await pg.evaluate(f"{T}.state.past.length"); await pg.evaluate("document.querySelector('#txctl .xep[data-dir=charge]').scrollIntoView({block: 'center'})")
            await pg.hover("#txctl .xep[data-dir=charge]"); await pg.wait_for_timeout(700)
            gh = await pg.evaluate(f"[[...document.querySelectorAll('#txctl .xen .fxc.gh')].map((c) => +c.style.getPropertyValue('--g')), window.__studio.P.shimmer, {T}.state.past.length]")
            C(len(gh[0]) == 5 and abs(gh[0][3] - 0.8) < 1e-3 and gh[1] == 0.8 and gh[2] == n0, f"energy: resting on a preset shows its amounts on the five cards and on the picture, no step ({name})", gh)
            await pg.click("#txctl .xep[data-dir=charge]"); await pg.mouse.move(700, 500); await pg.wait_for_timeout(500)
            ck = await pg.evaluate(f"[window.__studio.P.shimmer, window.__studio.P.after, {T}.state.past.length, document.querySelector('#txctl .xep[data-dir=charge]').getAttribute('aria-pressed'), document.querySelector('#txctl .xep.xadd').hidden, document.querySelectorAll('#txctl .xen .fxc.gh').length]")
            C(ck[0] == 0.8 and ck[1] == "live" and ck[2] == n0 + 1 and ck[3] == "true" and ck[4] and not ck[5], f"energy: a click keeps the preset, one step; + hides while a built-in one matches ({name})", ck)
            await pg.click("#txctl [data-k=glow]"); await pg.wait_for_timeout(300)
            C(await pg.evaluate("!document.querySelector('#txctl .xep.xadd').hidden && document.querySelector('#txctl .xep[aria-pressed=true]') === null"), f"energy: changing one of the five leaves the preset and offers + ({name})")
            H.SAVES.clear(); await pg.click("#txctl .xep.xadd"); await pg.wait_for_timeout(250); await pg.keyboard.type("bright"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(800)
            sv = await pg.evaluate("[energyPresets.map((e) => [e.name, e.v.glow, e.v.shimmer]), document.querySelector('#txctl .xep[data-dir=bright]') && document.querySelector('#txctl .xep[data-dir=bright]').getAttribute('aria-pressed'), document.querySelector('#txctl .xep.xadd').textContent, JSON.parse(localStorage.getItem('vc2-energy') || '[]').length]")
            C(sv[0] == [["bright", 1, 0.8]] and sv[1] == "true" and sv[2] == "−" and sv[3] == 1 and any('"energy":[{' in x.replace('\\"', '"') or '"energy": [' in x for x in H.SAVES), f"energy: + keeps the five as a preset of his own, saved with the looks ({name})", [sv, [x[-300:] for x in H.SAVES]])
            await pg.screenshot(path=f"{H.OUT}/pn_energy_{name}.png")
            await pg.click("#txctl .xep.xadd"); await pg.wait_for_timeout(200)
            sure = await pg.evaluate("document.querySelector('#txctl .xep.xadd').textContent")
            await pg.click("#txctl .xep.xadd"); await pg.wait_for_timeout(500)
            C(sure == "forget?" and await pg.evaluate("energyPresets.length === 0 && !document.querySelector('#txctl .xep[data-dir=bright]')"), f"energy: − forgets his preset after a confirm in place ({name})", sure)
            # video view: the transcript beside the picture folds into a rail, and the picture grows
            await pg.click("#txviews [data-v=video]"); await pg.wait_for_timeout(800)
            cw0 = await pg.evaluate("document.getElementById('cv').getBoundingClientRect().width")
            C(await pg.evaluate("getComputedStyle(document.getElementById('txgr')).display === 'none' && getComputedStyle(document.getElementById('txgc')).display !== 'none'"), f"panels: in the video view the transcript column has the edge, the picture panel has none ({name})")
            await pg.click("#txcolb"); await pg.wait_for_timeout(800)
            cv = await pg.evaluate("[document.getElementById('tx').dataset.colp, getComputedStyle(document.getElementById('txcol')).display, document.getElementById('cv').getBoundingClientRect().width, document.querySelector('#txcolb span').textContent]")
            C(cv[0] == "closed" and cv[1] == "none" and cv[2] > cw0 + 40 and cv[3] == "transcript", f"panels: the transcript folds to a tab, and the picture takes the room ({name})", [cw0, cv])
            await pg.screenshot(path=f"{H.OUT}/pn_video_folded_{name}.png")
            await pg.click("#txcolb"); await pg.wait_for_timeout(500)
            C(await pg.evaluate("getComputedStyle(document.getElementById('txcol')).display !== 'none'"), f"panels: the tab brings the transcript back ({name})")
            # the thumbnail's controls in the same idiom: look chips, colours as inks, Aa faces, pictured layouts, meters (one drag, one step)
            await pg.click("#txthumbb"); await pg.wait_for_timeout(900)
            th = await pg.evaluate("""() => ({ lk: document.querySelectorAll('#tPresets .lk').length, first: (document.querySelector('#tPresets .lk') || {}).dataset.tl,
              pal: document.querySelectorAll('#tPalettes .pal').length, aa: [...document.querySelectorAll('#tFonts .fo')].every((b) => b.textContent === 'Aa'),
              tiles: document.querySelectorAll('#p-thumb .xtl svg').length, meters: document.querySelectorAll('#p-thumb .fxc').length,
              ranges: [...document.querySelectorAll('#p-thumb input[type=range]')].filter((x) => x.offsetParent).length, pressed: document.querySelector('#tPresets [data-tl=video]').getAttribute('aria-pressed') })""")
            C(th["lk"] >= 9 and th["first"] == "video" and th["pal"] >= 8 and th["aa"] and th["tiles"] == 8 and th["meters"] >= 10 and not th["ranges"] and th["pressed"] == "true",
              f"thumbnail: its controls are chips, inks, Aa, pictures and effect cards, like the looks panel ({name})", th)
            await pg.click("#tPresets [data-tl='p:Poster']"); await pg.wait_for_timeout(500)
            C(await pg.evaluate("window.__studio.tscene.P.font === 'Bricolage Grotesque' && document.querySelector(\"#tPresets [data-tl='p:Poster']\").getAttribute('aria-pressed') === 'true'"), f"thumbnail: a look chip applies to the thumbnail ({name})")
            m = pg.locator("#p-thumb [data-tk=tSize]"); await m.scroll_into_view_if_needed(); bb = await m.bounding_box(); n0 = await pg.evaluate(f"{T}.state.past.length"); s0 = await pg.evaluate("window.__studio.TH.tSize")
            await pg.mouse.move(bb["x"] + bb["width"] * 0.2, bb["y"] + 4); await pg.mouse.down(); await pg.mouse.move(bb["x"] + bb["width"] * 0.5, bb["y"] + 4, steps=3); await pg.mouse.move(bb["x"] + bb["width"] * 0.7, bb["y"] + 4, steps=3); await pg.mouse.up(); await pg.wait_for_timeout(400)
            ms = await pg.evaluate(f"[window.__studio.TH.tSize, {T}.state.past.length]")
            C(ms[0] != s0 and ms[1] == n0 + 1, f"thumbnail: a drag across a card sets the size as one step ({name})", [s0, n0, ms])
            await pg.click("#txundo"); await pg.wait_for_timeout(400)
            C(await pg.evaluate(f"window.__studio.TH.tSize === {s0} && +document.querySelector('#p-thumb [data-tk=tSize]').getAttribute('aria-valuenow') === {s0}"), f"thumbnail: undo takes it back, and the card follows ({name})")
            await pg.screenshot(path=f"{H.OUT}/pn_thumb_{name}.png")
        else:
            # a phone: the handles sit at the screen's edges, named; a panel opens over the lower part, so the picture stays in sight
            hd = await pg.evaluate("[...['txtagsb', 'txtoolsb']].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width), getComputedStyle(document.querySelector('#' + id + ' span')).display]; })")
            C(hd[0][0] == 0 and hd[1][1] == w and hd[0][2] <= 26 and hd[0][3] != "none", f"panels: named handles at the screen's edges ({name})", hd)
            await pg.click("#txviews [data-v=video]"); await pg.wait_for_timeout(800)
            await pg.tap("#txtagsb"); await pg.wait_for_timeout(600)
            ov = await pg.evaluate("[document.getElementById('tx').dataset.tags, document.getElementById('txtags').getBoundingClientRect().top, document.getElementById('cv').getBoundingClientRect().bottom, document.getElementById('txtagsb').getAttribute('aria-expanded')]")
            C(ov[0] == "open" and ov[1] >= ov[2] - 2 and ov[3] == "true", f"panels: the looks open under the picture, which stays in sight ({name})", ov)
            await pg.screenshot(path=f"{H.OUT}/pn_looks_{name}.png")
            await pg.evaluate("document.querySelector('#txctl [data-sec=voice]').open = true"); await pg.wait_for_timeout(200)
            await pg.locator("#txctl [data-k=trace]").scroll_into_view_if_needed(); t0 = await pg.evaluate("window.__studio.P.trace")
            await pg.tap("#txctl [data-k=trace]"); await pg.wait_for_timeout(300)
            C(await pg.evaluate("window.__studio.P.trace") == (0 if t0 == 1 else 1), f"cards: a tap on a phone turns an effect full on ({name})", [t0, await pg.evaluate("window.__studio.P.trace")])
            await pg.screenshot(path=f"{H.OUT}/pn_cards_{name}.png")
            await pg.tap("#txtagsb"); await pg.wait_for_timeout(400)
            C(await pg.evaluate("document.getElementById('tx').dataset.tags === 'closed'"), f"panels: the handle closes them again ({name})")
        C(not errs, f"panels: no page errors ({name})", errs)
        await b.close()


async def t_adds(p, base):
    """Words added where Claude heard none: typed in for a stretch marked in the timeline, typed in the transcript after a held space,
    from the selection's row (on a phone, its field), over a selection; whatever is kept by a word's place moves with it; undo, a
    strike and the markup follow."""
    S, T, X = "window.__studio", "window.__tx", "window.__txi"
    OPEN = "window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20 && window.__studio.scene"
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, h, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function(OPEN, timeout=30000); await pg.wait_for_timeout(400)
        n0 = await pg.evaluate(f"{X}.N()")
        # 17 Dec 2026: a correction on a word that has an added word after it stays on its word when words are added before them
        await pg.evaluate(f"{X}.act('setup', () => {{ {S}.fixes[60] = 'Fixd'; {S}.fixes[70] = ''; return {{}}; }})"); await pg.wait_for_timeout(150)
        tq = await pg.evaluate(f"[{X}.WT(60), {X}.WT(61), {X}.WT(70), {X}.WT(71), {X}.WT(20), {X}.WT(21)]")
        await pg.evaluate(f"{X}.addAt({tq[0][1]}, {tq[1][0]}, 'plus')"); await pg.evaluate(f"{X}.addAt({tq[2][1]}, {tq[3][0]}, 'after')"); await pg.evaluate(f"{X}.addAt({tq[4][1]}, {tq[5][0]}, 'up')"); await pg.wait_for_timeout(250)
        stq = await pg.evaluate(f"(() => {{ const A = {S}.P.adds, f = {S}.fixes; return [f[61], A[62] && A[62].w, f[72], A[73] && A[73].w, A[21] && A[21].w, Object.keys(f).length]; }})()")
        C(stq == ["Fixd", "plus", "", "after", "up", 2], f"added words: a word added earlier leaves later corrections on their words and added words as typed ({name})", stq)
        # Claude's restore (captions `restore`): put in once as one step, undo gives back what was there
        snapq = await pg.evaluate(f"JSON.stringify([{S}.fixes, {S}.P.adds])")
        await pg.evaluate(f"(() => {{ CAP.restore = {{ at: Date.now(), base: rev, note: 'restore test', fixes: {{ 5: 'Five' }}, fixLog: {{}}, params: {{ adds: {{}}, punctAdd: {{ 5: '.' }} }} }}; window.__tx.applyRestore(); }})()"); await pg.wait_for_timeout(300)
        rq = await pg.evaluate(f"[JSON.stringify({S}.fixes), Object.keys({S}.P.adds).length, {S}.P.punctAdd[5], {X}.N(), restoreAt > 0]")
        C(rq == ['{"5":"Five"}', 0, ".", n0, True], f"restore: Claude's restore replaces the corrections and added words in one step ({name})", rq)
        await pg.evaluate("window.__tx.applyRestore()"); await pg.evaluate("window.__tx.undo()"); await pg.wait_for_timeout(300)
        C(await pg.evaluate(f"JSON.stringify([{S}.fixes, {S}.P.adds])") == snapq, f"restore: it goes in once, and one undo gives back what was there ({name})")
        await pg.evaluate(f"{X}.act('clear', () => {{ for (const k in {S}.fixes) delete {S}.fixes[k]; return {{ adds: {{}}, punctAdd: {{}}, times: {{}} }}; }})"); await pg.wait_for_timeout(200)
        # something kept by place after where the words go: emphasis on word 40, a correction on word 41
        await pg.evaluate(f"{X}.act('setup', () => {{ {S}.fixes[41] = 'Fixd'; return {{ edits: Object.assign({{}}, {S}.P.edits, {{ 40: 'emph' }}) }}; }})"); await pg.wait_for_timeout(200)
        # the timeline: a stretch marked between two words, "+ words", typed, enter
        await pg.evaluate(f"{T}.setView('video')"); await pg.wait_for_timeout(700)
        w10, w11 = await pg.evaluate(f"[{X}.WT(10), {X}.WT(11)]")
        await pg.evaluate(f"(() => {{ const L = {X}.timeline; L.state.sel = [{w10[1] - 0.03}, {w11[0] + 0.05}]; L.draw(); }})()"); await pg.wait_for_timeout(300)
        bar = await pg.evaluate("[...document.querySelectorAll('#tx .tlfloat button')].map((b) => b.textContent)")
        C("+ words" in bar, f"added words: a stretch marked in the timeline offers + words ({name})", bar)
        btn = pg.locator("#tx .tlfloat button", has_text="+ words")
        if mob: await btn.tap()
        else: await btn.click()
        await pg.wait_for_timeout(250)
        fo = await pg.evaluate("[document.activeElement.classList.contains('tladd'), !!document.querySelector('#tx .tlfloat .tladd')]")
        C(fo == [True, True], f"added words: + words opens a field in the timeline's bar ({name})", fo)
        await pg.keyboard.type("so very"); await pg.screenshot(path=f"{H.OUT}/add_field_{name}.png")
        await pg.keyboard.press("Enter"); await pg.wait_for_timeout(600)
        ad = await pg.evaluate(f"""[{X}.N(), [11, 12].map((k) => {X}.info(k).text), [11, 12].map((k) => {X}.isAdd(k)), ({S}.P.edits || {{}})[42], ({S}.P.edits || {{}})[40], {S}.fixes[43], {S}.fixes[41],
          {T}.state.past.slice(-1)[0].label, {X}.WT(11)[0] >= {w10[1] - 0.031}, {X}.WT(12)[1] <= {w11[0] + 0.051}, {X}.WT(10)[1] <= {X}.WT(11)[0] + 1e-6, {X}.WT(12)[1] <= {X}.WT(13)[0] + 1e-6]""")
        C(ad[0] == n0 + 2 and ad[1] == ["so", "very"] and ad[2] == [True, True] and ad[3] == "emph" and ad[4] is None and ad[5] == "Fixd" and ad[6] is None and ad[7] == "added · “so very”" and all(ad[8:]),
          f"added words: they go in at their time, sharing the stretch; the words after move on, with what is kept by their place ({name})", ad)
        nb = await pg.evaluate("(() => { const a = document.querySelector('#txc .xw[data-i=\"11\"]'), n = a && a.nextElementSibling && a.nextElementSibling.nextElementSibling; return [a && a.textContent, n && n.dataset.i, n && n.textContent]; })()")
        C(nb == ["so", "12", "very"], f"added words: the transcript shows them between the words they were put between ({name})", nb)
        await pg.evaluate(f"{X}.timeline.zoomTo(400, 0)"); await pg.wait_for_timeout(200)
        await pg.evaluate(f"{X}.timeline.state.userAt = 0; document.getElementById('au').currentTime = 30"); await pg.wait_for_timeout(200)
        await pg.evaluate(f"{X}.jumpTo(11)"); await pg.wait_for_timeout(600)
        C(await pg.evaluate("document.querySelectorAll('#tx .tw.ad').length") >= 1, f"added words: the timeline's word blocks show them as added ({name})")
        await pg.screenshot(path=f"{H.OUT}/add_timeline_{name}.png")
        await pg.click("#txundo"); await pg.wait_for_timeout(400)
        un = await pg.evaluate(f"[{X}.N(), Object.keys({S}.P.adds).length, ({S}.P.edits || {{}})[40], {S}.fixes[41]]")
        C(un == [n0, 0, "emph", "Fixd"], f"added words: undo takes them out, and everything moves back ({name})", un)
        await pg.click("#txredo"); await pg.wait_for_timeout(400)
        C(await pg.evaluate(f"[{X}.N(), ({S}.P.edits || {{}})[42]]") == [n0 + 2, "emph"], f"added words: redo puts them back ({name})")
        await pg.evaluate(f"{T}.setView('transcript')"); await pg.wait_for_timeout(500)
        # with markup on, an added word is underlined as added, and its card says so
        await pg.click("#txtv [data-tv=markup]"); await pg.wait_for_timeout(400)
        mk = await pg.evaluate("document.querySelectorAll('#txc .xw.ad').length")
        C(mk == 2, f"added words: the markup shows them as added ({name})", mk)
        if not mob: await pg.mouse.move(w / 2, h - 120)
        await pg.evaluate(f"{T}.scrollToWord(8)"); await pg.wait_for_timeout(200); await pg.screenshot(path=f"{H.OUT}/add_markup_{name}.png")
        await pg.click("#txtv [data-tv=markup]"); await pg.wait_for_timeout(300)
        if not mob:
            # typed in the transcript: shift and space at a word's end, then letters
            i = 30
            await pg.evaluate(f"{T}.wordCaret({i})"); await pg.wait_for_timeout(150)
            await pg.keyboard.press("Shift+Space"); await pg.keyboard.type("zed"); await pg.wait_for_timeout(250)
            ty = await pg.evaluate(f"[{X}.info({i + 1}).text, {X}.isAdd({i + 1}), JSON.stringify({T}.selModel()), {T}.state.past.slice(-1)[0].label, {X}.N()]")
            C(ty[0:4] == ["zed", True, json.dumps({"a": {"i": i + 1, "o": 3}, "b": {"i": i + 1, "o": 3}, "c": True}, separators=(",", ":")), "added · “zed”"] and ty[4] == n0 + 3,
              f"added words: typed after a held space, a word of its own, the cursor in it ({name})", ty)
            await pg.mouse.click(5, h - 5); await pg.wait_for_timeout(300)
            tm = await pg.evaluate(f"[{X}.WT({i}), {X}.WT({i + 1})]")
            C(tm[0][1] <= tm[1][0] + 1e-6 and tm[1][1] > tm[1][0], f"added words: a word typed in takes its own time beside the word before ({name})", tm)
            # the selection's row: add words after the held word
            await pg.evaluate(f"{T}.selectWord(50)"); await pg.wait_for_timeout(400)
            await pg.click("#txsel [data-k=add]"); await pg.wait_for_timeout(300); await pg.keyboard.type("yes"); await pg.wait_for_timeout(250)
            C(await pg.evaluate(f"[{X}.info(51).text, {X}.isAdd(51)]") == ["yes", True], f"added words: the selection's row adds words after the held word ({name})")
            await pg.mouse.click(5, h - 5); await pg.wait_for_timeout(300)
            # struck, an added word goes
            await pg.evaluate(f"{T}.selectWord(51)"); await pg.wait_for_timeout(300); await pg.keyboard.press("Delete"); await pg.wait_for_timeout(400)
            sk = await pg.evaluate(f"[{X}.N(), [50, 51].map((k) => {X}.isAdd(k))]")
            C(sk == [n0 + 3, [False, False]], f"added words: struck, an added word goes, since it was never said ({name})", sk)
        else:
            # a phone: the row's + opens the word's field with a space after it; enter adds what was typed
            el = pg.locator("#txc [data-i='30']"); await el.scroll_into_view_if_needed(); bb = await el.bounding_box()
            await pg.touchscreen.tap(bb["x"] + 3, bb["y"] + bb["height"] / 2); await pg.wait_for_timeout(400)
            await pg.screenshot(path=f"{H.OUT}/add_row_{name}.png")
            await pg.tap("#txsel [data-k=add]"); await pg.wait_for_timeout(300)
            fv = await pg.evaluate("document.querySelector('#txed input').value")
            await pg.keyboard.type("more words"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(500)
            ph = await pg.evaluate(f"[[30, 31, 32].map((k) => {X}.info(k).text), [31, 32].map((k) => {X}.isAdd(k)), {T}.state.past.slice(-1)[0].label]")
            C(fv.endswith(" ") and ph[0][1:] == ["more", "words"] and ph[1] == [True, True] and ph[2] == "added · more words", f"added words: on a phone, + opens the word's field to type the new words after it ({name})", [fv, ph])
        # saved with the edits: the place of each, its words and time
        sv = await pg.evaluate(f"(() => {{ const A = {S}.P.adds; return Object.entries(A).every(([k, a]) => {X}.isAdd(+k) && a.w && a.e > a.s && a.id); }})()")
        C(sv, f"added words: kept in the look's recording settings by their place ({name})")
        C(not errs, f"added words: no page errors ({name})", errs)
        await b.close()


async def t_tidy(p, base):
    """Claude's punctuation proposal (captions data.tidy) is merged into the hand marks once, as one step that undo takes back;
    the saved tidyAt keeps it from coming back; data.paras sets the paragraphs past its start"""
    d = tempfile.mkdtemp(); cap = json.load(open(H.FX["captions"])); n = len(cap["data"]["words"])
    a = 20; punct = {str(i): "" for i in range(a, n)}; punct[str(a + 5)] = "."; punct[str(a + 9)] = ","
    cap["data"]["tidy"] = {"at": 1000, "from": a, "punct": punct}; cap["data"]["paras"] = {"from": a, "at": [a + 6, a + 30]}
    capf = os.path.join(d, "caps.json"); json.dump(cap, open(capf, "w"))
    ed = os.path.join(d, "edits.json"); json.dump({"v": 1, "base": 1, "params": {"preset": "Typewriter", "punctAdd": {"3": ",", str(a + 2): ".", str(a + 3): ","}}}, open(ed, "w"))
    old = (H.CAPS, H.EDITS); H.CAPS, H.EDITS = capf, ed
    try:
        b, pg, errs = await H.page(p, 1440, 900, False)
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000); await pg.wait_for_timeout(500)
        pa = await pg.evaluate("window.__studio.P.punctAdd")
        C(pa.get("3") == "," and pa.get(str(a + 2)) == "" and pa.get(str(a + 5)) == "." and pa.get(str(a + 9)) == ",", "tidy: Claude's marks replace the hand marks past its start, and leave the ones before", pa)
        bl = await pg.evaluate("window.__tx.blocks().map(B => B.ids[0])")
        C((a + 6) in bl and (a + 30) in bl and not any(a < x < a + 6 or a + 6 < x < a + 30 for x in bl), "tidy: Claude's paragraph starts are the transcript's paragraphs past its start", bl)
        await pg.screenshot(path=f"{H.OUT}/tidy_desk.png")
        await pg.click("#txundo"); await pg.wait_for_timeout(300)
        pa2 = await pg.evaluate("window.__studio.P.punctAdd")
        C(pa2.get(str(a + 2)) == "." and pa2.get(str(a + 5)) is None, "tidy: one undo takes the whole proposal back", pa2)
        H.SAVES.clear(); await pg.evaluate("window.__studio.flush()"); await pg.wait_for_timeout(500)
        saved = [x for x in H.SAVES if '"tidyAt":1000' in x]
        C(bool(saved), "tidy: the edits keep a note that the proposal was merged")
        body = saved[-1]; body = body[body.index("{"): body.rindex("}") + 1] if not body.lstrip().startswith("{") else body
        try: doc = json.loads(body)
        except Exception: doc = json.loads(body[body.index('{"v"'):body.rindex("}") + 1])
        json.dump(doc, open(ed, "w")); await b.close()
        b, pg, errs2 = await H.page(p, 1440, 900, False)
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000); await pg.wait_for_timeout(500)
        pa3 = await pg.evaluate("window.__studio.P.punctAdd")
        C(pa3.get(str(a + 2)) == "." and pa3.get(str(a + 5)) is None, "tidy: after an undo and a reload, the proposal stays out", pa3)
        C(not errs and not errs2, "tidy: no page errors", errs + errs2); await b.close()
    finally:
        H.CAPS, H.EDITS = old


async def t_sunset(p, base):
    """The Sunset ground: switched on from its control as one undo step and saved with the look; the picture keeps moving while
    paused; ] steps a paragraph with a turn and the label follows; the Sunset look carries it; the scrub's preview gets a flat sky"""
    d = tempfile.mkdtemp(); cap = json.load(open(H.FX["captions"])); n = len(cap["data"]["words"])
    cap["data"]["paras"] = {"from": 0, "at": [0, n // 3, (2 * n) // 3]}
    capf = os.path.join(d, "caps.json"); json.dump(cap, open(capf, "w"))
    old = H.CAPS; H.CAPS = capf
    try:
        for name, w, hh, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
            b, pg, errs = await H.page(p, w, hh, mob)
            await pg.goto(f"{base}/studio.html?id={H.AID}")
            await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000); await pg.wait_for_timeout(400)
            if mob: await pg.tap("#txswap")
            else: await pg.keyboard.press("2")
            await pg.wait_for_timeout(500)
            if mob: await pg.evaluate("setP({sun: 1})")
            else:
                await pg.evaluate("document.querySelector('#txctl details[data-sec=colour]').open = true; document.querySelector('#txctl details[data-sec=sunset]').open = true")
                await pg.click("#txctl [data-k=sun][data-v='1']")
            await pg.wait_for_timeout(900)
            C(await pg.evaluate("+window.__studio.P.sun") == 1, f"sunset {name}: the sunset ground under colour puts the captions in the meadow")
            gl = await pg.evaluate("SUN.ok()")
            if not mob:
                C(await pg.evaluate("[...document.querySelectorAll('#txctl [data-sec=sunset] .fxc')].filter(e => e.offsetParent).length") == 10, "sunset desk: its dials show once it is on")
                C(await pg.evaluate("recipe().sun") == 1, "sunset desk: the look's recipe keeps it")
                jt = await pg.evaluate("(() => { const sc = { P: { sun: 2 }, cuts: [[10, 30]], onsets: [0], duration: 100 }, h = (t) => SUN.pictureHour(sc, t); return [h(9.999), h(30), h(31), h(20)]; })()")
                C(abs(jt[0] - jt[1]) < 1e-3 and jt[2] > jt[1] and abs(jt[3] - jt[1]) < 1e-3, "sunset desk: the desert's day runs on the video's time, so a cut joins without a jump", jt)
                # a dial's line in the day row (P.sunAuto): chosen from "line", points by a tap on the lane, straight lines between them
                await pg.evaluate("window.__txi.look({sun: 2}, 'desert')"); await pg.wait_for_timeout(500)
                await pg.click("#tlevline"); await pg.wait_for_timeout(200)
                C(await pg.evaluate("document.querySelectorAll('#tlev .skcard.lines button').length") == 13, "lines desk: the chooser lists none and the twelve dials")
                await pg.click("#tlev .skcard.lines button:text-is('dust')"); await pg.wait_for_timeout(300)
                lb = await pg.evaluate("(() => { const r = document.querySelector('#tlev .evlane').getBoundingClientRect(), v = document.querySelector('#tlv').getBoundingClientRect(); return [v.left, r.top, v.width, r.height]; })()")
                await pg.mouse.click(lb[0] + 60, lb[1] + lb[3] - 6); await pg.wait_for_timeout(250)
                await pg.mouse.click(lb[0] + lb[2] - 80, lb[1] + 6); await pg.wait_for_timeout(250)
                la = await pg.evaluate("(() => { const A = window.__studio.P.sunAuto.sunDust || [], a = A[0], b = A[1]; return a && b ? [A.length, a[1], b[1], SUN.dialAt(scene, 'sunDust', (a[0] + b[0]) / 2), document.querySelectorAll('#tlev .evp').length, document.querySelector('#txctl .fxc[data-k=sunDust]').classList.contains('lined')] : [A.length]; })()")
                C(la[0] == 2 and la[1] < 0.1 and la[2] > 0.85 and abs(la[3] - (la[1] + la[2]) / 2) < 0.02 and la[4] == 2 and la[5], "lines desk: two taps on the lane make a line; the dial glides between its points and its card is marked", la)
                await pg.evaluate("window.__txi.look({sunAuto: Object.assign({}, window.__studio.P.sunAuto, {sunSpeed: [[5, .2], [40, 3]]})}, 'speed line')"); await pg.wait_for_timeout(300)
                hs = await pg.evaluate("(() => { const o = []; for (let t = 0; t < 80; t += .25) o.push(SUN.pictureHour(scene, t)); let m = 0; for (let i = 1; i < o.length; i++) { let d = o[i] - o[i - 1]; if (d < -.5) d += 1; m = Math.max(m, Math.abs(d)); } return m; })()")
                C(0 < hs < 0.02, "lines desk: with a speed line the sun's hour never steps", hs)
                await pg.click("#tlev .evp"); await pg.wait_for_timeout(250)
                C(await pg.evaluate("window.__studio.P.sunAuto.sunDust.length") == 1, "lines desk: a tap on a point takes it away")
                await pg.evaluate("window.__txi.look({sun: 1, sunAuto: {}}, 'meadow')"); await pg.wait_for_timeout(400)
            px = await pg.evaluate("(() => { const g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data, S = new Set(); for (let i = 0; i < d.length; i += 4 * 97) S.add(d[i] >> 4 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4) << 8); return S.size; })()")
            C(px > 40, f"sunset {name}: the picture is a scene, not a flat ground" + ("" if gl else " (no WebGL2 here: the flat sky)"), px)
            if gl:
                f0 = await pg.evaluate("(() => { const g = cv.getContext('2d'); return Array.from(g.getImageData(0, 0, cv.width, cv.height / 2).data.filter((_, i) => i % 389 === 0)).join(); })()")
                await pg.wait_for_timeout(1200)
                f1 = await pg.evaluate("(() => { const g = cv.getContext('2d'); return Array.from(g.getImageData(0, 0, cv.width, cv.height / 2).data.filter((_, i) => i % 389 === 0)).join(); })()")
                C(f0 != f1 and await pg.evaluate("au.paused"), f"sunset {name}: the meadow moves while playback is paused")
            lab0 = await pg.evaluate("document.querySelector('#stage .xhour').textContent")
            C(lab0.startswith("gold") and "of 3" in lab0, f"sunset {name}: the label names the hour and the paragraph", lab0)
            t0 = await pg.evaluate("au.currentTime")
            if mob: await pg.tap("#stage .xpara.nx")
            else: await pg.hover("#stage"); await pg.wait_for_timeout(450); await pg.click("#stage .xpara.nx")
            await pg.wait_for_timeout(300); C(await pg.evaluate("SUN.turning()") or not gl, f"sunset {name}: a step turns the picture")
            await pg.wait_for_timeout(1500)
            t1 = await pg.evaluate("au.currentTime"); want = cap["data"]["words"][n // 3]["s"]
            lab1 = await pg.evaluate("document.querySelector('#stage .xhour').textContent")
            C(abs(t1 - (want - 0.35)) < 0.4 and "2 of 3" in lab1, f"sunset {name}: next goes to the next paragraph", [t0, t1, want, lab1])
            C(await pg.evaluate("au.paused"), f"sunset {name}: the arrow is not a tap on the picture (playback stays paused)")
            await pg.screenshot(path=f"{H.OUT}/sunset_{name}.png")
            if not mob:
                await pg.keyboard.press("["); await pg.wait_for_timeout(1700)
                C("1 of 3" in await pg.evaluate("document.querySelector('#stage .xhour').textContent"), "sunset desk: [ goes back a paragraph")
                await pg.click("#txctl [data-k=sun][data-v='0']"); await pg.wait_for_timeout(300)
                C(await pg.evaluate("+window.__studio.P.sun") == 0 and not await pg.evaluate("document.getElementById('stage').classList.contains('xsun')"), "sunset desk: off again, the arrows and label go")
                await pg.click("#txundo"); await pg.wait_for_timeout(300)
                C(await pg.evaluate("+window.__studio.P.sun") == 1, "sunset desk: one undo brings it back")
                await pg.evaluate("document.querySelector('#txctl details[data-sec=looks]').open = true")
                await pg.click("#txctl .lk[data-look=Manuscript]"); await pg.wait_for_timeout(400)
                st = await pg.evaluate("[window.__studio.P.preset, window.__studio.P.font, +window.__studio.P.sun]")
                C(st == ["Manuscript", "EB Garamond", 1], "sunset desk: another look keeps the sunset ground (its type, the meadow under it)", st)
                await pg.click("#txctl [data-k=sun][data-v='0']"); await pg.wait_for_timeout(300)
                await pg.click("#txctl .lk[data-look=Poster]"); await pg.wait_for_timeout(300)
                C(await pg.evaluate("+window.__studio.P.sun") == 0, "sunset desk: on the plain ground a look stays plain")
                await pg.click("#txctl .lk[data-look=Sunset]"); await pg.wait_for_timeout(400)
                C(await pg.evaluate("window.__studio.P.preset") == "Sunset" and await pg.evaluate("+window.__studio.P.sun") == 1, "sunset desk: the Sunset look carries the ground")
                await pg.evaluate("setP({sunCouple: 1}); (() => { const w = data.words[20]; au.currentTime = w.s - .2; au.play(); })()"); await pg.wait_for_timeout(1300)
                wd = await pg.evaluate("SUN.words()"); await pg.evaluate("au.pause()")
                C(wd["on"] > 0 and wd["rings"] > 0, "sunset desk: coupled, the field feels the words on screen and a ring from each one spoken", wd)
                await pg.evaluate("setP({sunCouple: 0})"); await pg.wait_for_timeout(300)
                C(await pg.evaluate("SUN.words().on") == 0, "sunset desk: at 0 the words and the field stand apart")
                ok = await pg.evaluate("(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'); g.setTransform(320 / scene.W, 0, 0, 320 / scene.W, 0, 0); VC.draw(g, scene, 3); const d = g.getImageData(0, 0, 4, 4).data; return d[3] === 255; })()")
                C(ok, "sunset desk: another canvas (the scrub's preview) gets the hour's sky")
                # the evening row: an hour set by hand, a paragraph that waits for a tap
                await pg.evaluate("setP({sun: 1}); __txi.changed()"); await pg.wait_for_timeout(500)
                C(await pg.evaluate("[!document.getElementById('tlev').hidden, document.querySelectorAll('#tlev .shold').length]") == [True, 2], "sunset desk: the timeline shows the evening, with a mark at each paragraph")
                await pg.evaluate("au.currentTime = data.words[10].s"); await pg.wait_for_timeout(200); await pg.click("#tlevadd"); await pg.wait_for_timeout(400)
                await pg.locator("#tlev .skcard button", has_text="night").first.click(); await pg.wait_for_timeout(400)
                C(await pg.evaluate("[window.__studio.P.sunKeys.length, window.__studio.P.sunKeys[0][1], SUN.phaseOf(SUN.hourAt(scene, data.words[10].s))]") == [1, 1, "night"], "sunset desk: + phase sets the hour at the playhead, and its card chooses the phase")
                await pg.click("#tlev .shold >> nth=0"); await pg.wait_for_timeout(300)
                A = await pg.evaluate("__txi.paraStarts()")
                await pg.evaluate(f"au.currentTime = {A[1]} - 1.2; au.play()"); await pg.wait_for_timeout(1800)
                hd = await pg.evaluate("[au.paused, __txi.hold.wait, +au.currentTime.toFixed(2), document.querySelector('#stage .xhour').textContent.includes('waits')]")
                C(hd[0] and hd[1] == 1 and abs(hd[2] - (A[1] - 0.3)) < 0.1 and hd[3], "sunset desk: playback waits before a held paragraph, and the picture says so", hd)
                await pg.evaluate("au.play()"); await pg.wait_for_timeout(1700)
                C(await pg.evaluate("!au.paused && __txi.hold.wait < 0"), "sunset desk: a press of play goes on, through the turn"); await pg.evaluate("au.pause()")
                # the letters: five ways of making them in the field; cel draws outlines from the font file (glyphs.js, HarfBuzz)
                C(await pg.evaluate("[...document.querySelectorAll('#txctl [data-sec=sunset] [data-k=sunLetters]')].filter(e => e.offsetParent).map(e => e.dataset.v).join()") == "drawn,stamped,sown,cel,ember",
                  "sunset desk: letters offer drawn, stamped, sown, cel and ember")
                fo = await pg.evaluate("[SUN.fontOf('92px \"Grenze Gotisch\"'), SUN.fontOf('italic bold 40.5px Fraunces, serif'), SUN.fontOf('300 12px Inter')]")
                C([[f["weight"], f["size"], f["style"], f["fam"]] for f in fo] == [[400, 92, "normal", "Grenze Gotisch"], [700, 40.5, "italic", "Fraunces"], [300, 12, "normal", "Inter"]],
                  "sunset desk: a context's font is read back as the browser writes it (400 and normal left out)", fo)
                await pg.evaluate("(() => { const w = data.words[30]; au.currentTime = w.s + .3; dirty = true; })()"); await pg.wait_for_timeout(500)
                grab = "(() => { const c = new OffscreenCanvas(scene.W, scene.H), x = c.getContext('2d'); VC.draw(x, scene, au.currentTime); const d = x.getImageData(0, 0, c.width, c.height).data; let h = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 53) { h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; n++; } return [h, n]; })()"
                if gl:
                    seen = {}
                    for m in ("drawn", "stamped", "sown", "cel", "ember"):
                        await pg.evaluate(f"setP({{sunLetters: '{m}'}})"); await pg.wait_for_timeout(2500 if m == "cel" else 400)
                        seen[m] = (await pg.evaluate(grab))[0]
                    C(len(set(seen.values())) == 5, "sunset desk: each way of making the letters draws a different picture", seen)
                    C(await pg.evaluate("GLYPHS.status(window.__studio.P.font)") == "ok", "sunset desk: cel letters load the look's font as outlines", await pg.evaluate("GLYPHS.status(window.__studio.P.font)"))
                    g = await pg.evaluate("(() => { const g = GLYPHS.glyph(window.__studio.P.font, 400, 'normal', 'm', null, 92); return g && [g.cmds.length > 4, g.adv > 0]; })()")
                    C(g == [True, True], "sunset desk: an outline has points and an advance", g)
                    a0 = await pg.evaluate("(async () => { await GLYPHS.want('Workbench'); const g = GLYPHS.glyph('Workbench', 400, 'normal', 'm', {BLED: 0}); const h = GLYPHS.glyph('Workbench', 400, 'normal', 'm', {BLED: 70}); return g && h ? [JSON.stringify(g.cmds) !== JSON.stringify(h.cmds), SUN.axes.includes('Workbench')] : null; })()")
                    C(a0 == [True, True], "sunset desk: a variable font's other axes reach the outlines (Workbench's bleed), which a canvas cannot set", a0)
                    await pg.evaluate("setP({sunLetters: 'drawn', font: 'Fraunces'})")
            C(not errs, f"sunset {name}: no page errors", errs[:3])
            await b.close()
    finally:
        H.CAPS = old


async def t_selstyle(p, base):
    """Words held in the transcript: the left panel changes only them. Type, colour and size style them in their place in the
    caption (P.styles); layout makes them a caption of their own (a stretch); "as the rest" and undo take it back"""
    for name, w, hh, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, hh, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000); await pg.wait_for_timeout(400)
        if mob: await pg.tap("#txswap")
        else: await pg.keyboard.press("2")
        await pg.wait_for_timeout(500)
        await pg.evaluate("document.querySelectorAll('#txctl details').forEach(d => d.open = ['type','format','colour'].includes(d.dataset.sec))")
        C(await pg.evaluate("document.getElementById('txscope').hidden"), f"selstyle {name}: with nothing held the panel is the whole video's")
        await pg.evaluate("(() => { au.currentTime = data.words[12].s + .2; __tx.openSel([12, 13], document.querySelector('#txc [data-i=\"12\"]').getBoundingClientRect()); })()")
        await pg.wait_for_timeout(500)
        C(not await pg.evaluate("document.getElementById('txscope').hidden"), f"selstyle {name}: held words put a banner over the panel")
        if mob: await pg.tap("#txtagsb"); await pg.wait_for_timeout(500)
        font0 = await pg.evaluate("window.__studio.P.font")
        fo = pg.locator("#txctl .fo[data-v='Grenze Gotisch']"); await fo.scroll_into_view_if_needed(); await fo.click(); await pg.wait_for_timeout(500)
        st = await pg.evaluate("[window.__studio.P.font, window.__studio.P.styles.map(x => [x.a, x.b, x.set.font]), !document.getElementById('txsel').hidden]")
        C(st == [font0, [[12, 13, "Grenze Gotisch"]], True], f"selstyle {name}: a face picked while words are held styles only them, and they stay held", st)
        ph = await pg.evaluate("(() => { const ph = scene.phrases.find(p => p.words.some(w => w.i === 12)); const f = (i) => (ph.words.find(w => w.i === i) || {}).fam || null; return [f(11), f(12), f(13), ph.words.some(w => w.i === 14)]; })()")
        C(ph == [None, "Grenze Gotisch", "Grenze Gotisch", True], f"selstyle {name}: the styled words keep their place in the caption, in their own face", ph)
        C(await pg.evaluate("[document.querySelector('#txctl .fo[aria-pressed=true]').dataset.v, document.querySelector('#txctl .fnm').textContent.split(' ·')[0]]") == ["Grenze Gotisch", "Grenze Gotisch"],
          f"selstyle {name}: the panel shows the held words' look")
        pal = pg.locator("#txctl .pal[data-v='Cobalt']"); await pal.scroll_into_view_if_needed(); await pal.click(); await pg.wait_for_timeout(400)
        cl = await pg.evaluate("(() => { const ws = scene.words; const c = (i) => ws.find(w => w.i === i).color; return [c(12) === c(11), window.__studio.P.palette, window.__studio.P.styles[0].set.palette]; })()")
        C(cl[0] is False and cl[2] == "Cobalt" and cl[1] != "Cobalt", f"selstyle {name}: a colour for the held words changes their ink only", cl)
        await pg.evaluate("document.getElementById('txundo').click()"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("JSON.stringify(window.__studio.P.styles.map(x => x.set))") == '[{"font":"Grenze Gotisch"}]', f"selstyle {name}: one undo takes back one change")
        if not mob:
            lay = pg.locator("#txctl [data-k=placement][data-v=editorial]"); await lay.scroll_into_view_if_needed(); await lay.click(); await pg.wait_for_timeout(500)
            sp = await pg.evaluate("[window.__studio.P.placement, (window.__studio.P.spans || []).map(x => [x.a, x.b, VC.params(x.look).placement, VC.params(x.look).font]), window.__studio.P.styles.length]")
            C(sp[0] != "editorial" and sp[1] == [[12, 13, "editorial", "Grenze Gotisch"]] and sp[2] == 0, f"selstyle desk: a layout for the held words makes them a caption of their own, in their style", sp)
            await pg.evaluate("document.getElementById('txundo').click()"); await pg.wait_for_timeout(300)
            await pg.click("#txscope [data-a=plain]"); await pg.wait_for_timeout(300)
            C(await pg.evaluate("window.__studio.P.styles.length") == 0, "selstyle desk: as the rest takes the held words' style away")
            await pg.click("#txscope [data-a=whole]"); await pg.wait_for_timeout(400)
            C(await pg.evaluate("document.getElementById('txscope').hidden"), "selstyle desk: whole video lets the words go and gives the panel back")
            fo = pg.locator("#txctl .fo[data-v='Doto']"); await fo.click(); await pg.wait_for_timeout(300)
            C(await pg.evaluate("window.__studio.P.font") == "Doto", "selstyle desk: with nothing held a face is the whole video's again")
        await pg.screenshot(path=f"{H.OUT}/selstyle_{name}.png")
        C(not errs, f"selstyle {name}: no page errors", errs[:3])
        await b.close()


async def t_full(p, base):
    """The whole picture: in the video view the timeline and the transcript fold away and the picture grows; F, Esc or the button bring them back"""
    for name, w, hh, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, hh, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open", timeout=30000); await pg.wait_for_timeout(400)
        if mob: await pg.tap("#txswap")
        else: await pg.keyboard.press("2")
        await pg.wait_for_timeout(600)
        cvw = "document.getElementById('cv').getBoundingClientRect().width"; vis = "[document.getElementById('txtl').offsetParent !== null, !!document.getElementById('txc').offsetParent, document.getElementById('txpb').offsetParent !== null]"
        w0 = await pg.evaluate(cvw)
        if mob: await pg.tap("#stage .xfull")
        else: await pg.keyboard.press("f")
        await pg.wait_for_timeout(600)
        C(await pg.evaluate(vis) == [False, False, True] and await pg.evaluate(cvw) >= w0, f"full {name}: the timeline and the transcript fold away, the play bar stays, the picture keeps or gains room")
        if not mob: C(await pg.evaluate(cvw) > w0 * 1.3, "full desk: the picture grows into the room")
        if mob: await pg.tap("#stage .xfull")
        else: await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(500)
        C(await pg.evaluate(vis) == [True, True, True], f"full {name}: they come back")
        C(not errs, f"full {name}: no page errors", errs[:3])
        await b.close()


async def t_audio(p, base):
    """The sound section: the voice's presets (processed through Web Audio, mixed by "processed"), the evening's level on the Sunset
    ground, and a YouTube player for his own listening kept on this device"""
    for name, w, hh, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, hh, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open", timeout=30000); await pg.wait_for_timeout(400)
        if mob: await pg.tap("#txswap"); await pg.wait_for_timeout(300); await pg.tap("#txtagsb"); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelectorAll('#txctl details').forEach(d => d.open = d.dataset.sec === 'sound')"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("[...document.querySelectorAll('#txctl [data-k=voiceFx]')].map(e => e.dataset.v).join()") == "clean,warm,close,radio,room,hall,field", f"audio {name}: the voice's presets")
        C(await pg.evaluate("!window.VSND.ctx && document.querySelector('#txctl [data-k=voiceAmt]').offsetParent === null"), f"audio {name}: the voice stays as recorded, and processed is hidden, until a preset is chosen")
        c = pg.locator("#txctl [data-k=voiceFx][data-v=hall]"); await c.scroll_into_view_if_needed(); await c.click(); await pg.wait_for_timeout(500)
        C(await pg.evaluate("[window.__studio.P.voiceFx, !!VSND.ctx, document.querySelector('#txctl [data-k=voiceAmt]').offsetParent !== null]") == ["hall", True, True], f"audio {name}: a preset routes the voice through its processing, and processed shows")
        await pg.evaluate("au.currentTime = 2; au.play()"); await pg.wait_for_timeout(700)
        C(await pg.evaluate("!au.paused && VSND.ctx.state === 'running'"), f"audio {name}: the voice plays through the processing"); await pg.evaluate("au.pause()")
        await pg.evaluate("document.getElementById('txundo').click()"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("window.__studio.P.voiceFx") == "clean", f"audio {name}: one undo gives the voice back as recorded")
        # the dials under the presets: each shows the preset's value until moved; a moved dial over clean processes the voice
        C(await pg.evaluate("[...document.querySelectorAll('#txctl .fxc[data-k^=voice]')].filter(e => e.offsetParent).map(e => e.dataset.k).join()") == "voiceHp,voiceBody,voicePres,voiceAir,voiceLp,voiceGrit,voiceLevel,voiceSpace,voiceGain",
          f"audio {name}: the voice's dials under the presets (size waits for a space)")
        c = pg.locator("#txctl [data-k=voiceFx][data-v=warm]"); await c.click(); await pg.wait_for_timeout(300)
        C(await pg.evaluate("[+document.querySelector('#txctl .fxc[data-k=voiceHp]').getAttribute('aria-valuenow'), +document.querySelector('#txctl .fxc[data-k=voiceBody]').getAttribute('aria-valuenow')]") == [70, 3], f"audio {name}: the dials show the preset's values")
        await pg.evaluate("(() => { const c = document.querySelector('#txctl .fxc[data-k=voiceSpace]'); c.focus(); })()")
        for _ in range(5): await pg.keyboard.press("ArrowRight")
        await pg.wait_for_timeout(300)
        sp = await pg.evaluate("[window.__studio.P.voiceSpace, JSON.stringify(VC.voiceSpec(window.__studio.P).rev), document.querySelector('#txctl .fxc[data-k=voiceSize]').offsetParent !== null, !document.querySelector('#txctl .xback').hidden]")
        C(sp[0] is not None and sp[0] > 0 and sp[1] is not None and sp[2] and sp[3], f"audio {name}: a dial moved sets that part of the voice, shows size, and offers the way back", sp)
        await pg.click("#txctl [data-a=voiceback]"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("[window.__studio.P.voiceSpace, JSON.stringify(VC.voiceSpec(window.__studio.P))]") == [None, json.dumps({"hp": 70, "low": [200, 3], "high": [6000, -2.5], "comp": [-22, 3]}, separators=(",", ":"))], f"audio {name}: back to the preset sets the dials back")
        c = pg.locator("#txctl [data-k=voiceFx][data-v=clean]"); await c.click(); await pg.wait_for_timeout(300)
        # the voice in space: off, no dials; on, six dials and the voice routed through the ears; set to the right, the right ear louder
        C(await pg.evaluate("[...document.querySelectorAll('#txctl .fxc[data-k^=sp]')].filter(e => e.offsetParent).length") == 0, f"audio {name}: the space dials wait for the voice in space")
        c = pg.locator("#txctl .xtg[data-k=spOn]"); await c.scroll_into_view_if_needed(); await c.click(); await pg.wait_for_timeout(400)
        C(await pg.evaluate("[+window.__studio.P.spOn, [...document.querySelectorAll('#txctl .fxc[data-k^=sp]')].filter(e => e.offsetParent).map(e => e.dataset.k).join(), document.querySelector('#txctl .xtg[data-k=spOn]').getAttribute('aria-pressed')]") == [1, "spAz,spEl,spDist,spRise,spDrift,spRoom", "true"],
          f"audio {name}: in space shows its six dials")
        await pg.evaluate("(() => { const c = document.querySelector('#txctl .fxc[data-k=spAz]'); c.focus(); })()")
        await pg.keyboard.press("End"); await pg.wait_for_timeout(200)
        await pg.evaluate("au.currentTime = 2; au.play()"); await pg.wait_for_timeout(900)
        sq = await pg.evaluate("[window.__studio.P.spAz, VSND.space()]"); await pg.evaluate("au.pause()")
        C(sq[0] == 90 and sq[1] and sq[1]["R"] > sq[1]["L"] * 1.3 and sq[1]["dL"] > sq[1]["dR"], f"audio {name}: set to the right, the voice reaches the right ear first and louder", sq)
        await pg.evaluate("document.getElementById('txundo').click()"); await pg.wait_for_timeout(200); await pg.evaluate("document.getElementById('txundo').click()"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("[+window.__studio.P.spOn || 0, window.__studio.P.spAz ?? 0]") == [0, 0], f"audio {name}: undo takes it back out of space")
        inp = pg.locator("#txctl .xmusic input"); await inp.scroll_into_view_if_needed(); await inp.fill("https://www.youtube.com/watch?v=EUer-Tto1ZA")
        await pg.evaluate("document.querySelector('#txctl .xmusic input').dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(400)
        src = await pg.evaluate("(document.querySelector('#txctl .xmusic iframe') || {}).src || ''")
        C("youtube-nocookie.com/embed/EUer-Tto1ZA" in src and "enablejsapi=1" in src, f"audio {name}: a YouTube link plays in its own embedded player", src[:80])
        C(await pg.evaluate("JSON.parse(localStorage.getItem('vc-tx') || '{}').music.url") == "https://www.youtube.com/watch?v=EUer-Tto1ZA", f"audio {name}: the music is kept on this device")
        C(await pg.evaluate("!('music' in window.__studio.P) && !JSON.stringify(recipe()).includes('EUer')"), f"audio {name}: the music never goes into the look or the recording")
        if not mob:
            await pg.evaluate("document.querySelector('#txctl [data-k=sun][data-v=\"1\"]').click()"); await pg.wait_for_timeout(400)
            C(await pg.evaluate("document.querySelector('#txctl [data-k=sunAmb]').offsetParent !== null && !!document.querySelector('#txctl .xcredit a[href*=klankbeeld]')"), "audio desk: on the Sunset ground the evening's level shows, with its credit")
            await pg.evaluate("au.currentTime = 1; au.play()"); await pg.wait_for_timeout(900)
            bd = await pg.evaluate("VSND.beds().filter(Boolean).map(b => b.id)"); await pg.evaluate("au.pause()")
            C(238734 in bd or 240108 in bd, "audio desk: playing at gold starts the beds of the hour", bd)
        C(not errs, f"audio {name}: no page errors", errs[:3])
        await b.close()



async def t_ground(p, base):
    """The thumbnail on a ground (the look's sun): a still of the video's landscape at one moment, the title lit in it."""
    OPEN = "window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20"
    STAT = """(() => { const c = document.querySelector('#cv'), g = c.getContext('2d'), w = c.width, h = c.height;
        const px = (x, y) => [...g.getImageData(Math.round(x * w), Math.round(y * h), 1, 1).data].slice(0, 3);
        const top = px(.05, .06), low = px(.05, .97), cols = new Set(); for (let i = 0; i < 40; i++) cols.add(px(.02 + i * .024, .5 + (i % 5) * .08).join());
        let ink = 0; const d = g.getImageData(Math.round(w * .2), Math.round(h * .3), Math.round(w * .6), Math.round(h * .3)).data, bg = px(.05, .4);
        for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 150) ink++;
        return { top, low, cols: cols.size, ink }; })()"""
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, h, mob)
        await pg.context.add_init_script(f"localStorage.setItem('vc2-pending:{H.AID}', JSON.stringify({{v: 1, audioId: '{H.AID}', base: 1, updatedAt: Date.now(), params: {{preset: 'Sunset', sun: 1, font: 'Grenze Gotisch'}}, fixes: {{}}, thumb: {{title: 'Miracles & Mere-ologies', subtitle: '', follow: true, look: {{}}, tSize: 200, subRatio: 0.42, rule: 0, edits: {{}}, thEdits: {{}}}}}}))")
        await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function(OPEN, timeout=30000)
        await pg.evaluate("document.querySelector('#txthumbb').click()"); await pg.wait_for_timeout(2600)
        a = await pg.evaluate(STAT)
        C(a["cols"] > 12 and a["top"] != a["low"] and a["ink"] > 30, f"ground {name}: on the Sunset look the thumbnail is the landscape (sky over grass) with the title in it", a)
        await pg.screenshot(path=os.path.join(H.OUT, f"ground-{name}.png"))
        vis = await pg.evaluate("(() => { const g = document.querySelector('#tGroundBox'), at = document.querySelector('#tAt'); return [!!g && !g.hidden, !!at && !at.hidden, at.textContent]; })()")
        C(vis[0] and vis[1] and "playhead" in vis[2], f"ground {name}: the ground row and its moment show while the video has a ground", vis)
        dur = await pg.evaluate("au.duration"); await pg.evaluate("au.currentTime = au.duration * 0.92"); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('#tAt').click()"); await pg.wait_for_timeout(1800)
        b2 = await pg.evaluate(STAT); at = await pg.evaluate("window.__studio.TH.at")
        C(abs(at - dur * 0.92) < 0.3 and b2["top"] != a["top"], f"ground {name}: the moment is taken from the playhead, and the sky is that hour's", [at, a["top"], b2["top"]])
        await pg.screenshot(path=os.path.join(H.OUT, f"ground-{name}-late.png"))
        await pg.evaluate("document.querySelector('#tGround [data-v=back]').click()"); await pg.wait_for_timeout(1500)
        bk = await pg.evaluate("[window.__studio.TH.ground, VC.thumbParams(window.__studio.TH, window.__studio.P).P.sunDepth]")
        C(bk == ["back", "front"] and (await pg.evaluate(STAT))["cols"] > 12, f"ground {name}: behind the title keeps the landscape and puts all of it behind the words", bk)
        await pg.evaluate("document.querySelector('#tGround [data-v=plain]').click()"); await pg.wait_for_timeout(1500)
        c2 = await pg.evaluate(STAT)
        C(c2["cols"] <= 6 and c2["top"] == c2["low"], f"ground {name}: plain gives the palette's flat ground back", c2)
        await pg.evaluate("document.querySelector('#txundo').click()"); await pg.wait_for_timeout(1500)
        C((await pg.evaluate(STAT))["cols"] > 12, f"ground {name}: undo brings the landscape back")
        blob = await pg.evaluate("""(async () => { const bl = await renderThumbBlob(), im = await createImageBitmap(bl), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0);
            const p = (x, y) => [...g.getImageData(Math.round(x * im.width), Math.round(y * im.height), 1, 1).data].slice(0, 3).join(); return [im.width, p(.05, .06) !== p(.05, .97)]; })()""")
        C(blob[0] >= 1280 and blob[1], f"ground {name}: the saved image has the landscape too", blob)
        await pg.evaluate("document.querySelector('#txswap').click()"); await pg.wait_for_timeout(1200)
        C(not errs, f"ground {name}: no page errors, and the video's picture draws again after", errs[:3]); await b.close()


async def t_track(p, base):
    """The added sound (track.js): a file under the voice, as a row of the timeline: uploaded, moved, trimmed, its volume line
    drawn; played by the rule the render uses (VC.sndAt); read back from Drive at the next open."""
    OPEN = "window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20"
    wav = os.path.join(tempfile.mkdtemp(), "evening rain.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=330:duration=12", "-ac", "1", "-ar", "22050", wav], check=True)
    TR = "window.__txi.track"
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, h, mob)
        H.UPLOADS.clear(); H.SAVES.clear()
        await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function(OPEN, timeout=30000)
        await pg.evaluate("document.querySelector('#txswap').click()"); await pg.wait_for_timeout(500)
        C(await pg.evaluate("document.querySelector('#tlsn').hidden && !!document.querySelector('#tlsnb .tile') && getComputedStyle(document.querySelector('#tllk')).top") == "84px",
          f"track {name}: with no added sound there is no row, only the + sound tile; the other rows keep their places")
        await pg.evaluate("au.currentTime = 3"); await pg.wait_for_timeout(200)
        await pg.set_input_files("#tlsnf", wav); await pg.wait_for_function("window.__studio.P.snd && window.__studio.P.snd.src", timeout=15000); await pg.wait_for_timeout(500)
        sn = await pg.evaluate("window.__studio.P.snd")
        C(H.UPLOADS == ["evening rain.wav"] and sn["src"].startswith("drive:UP") and abs(sn["len"] - 12) < 0.1 and sn["at"] == 3 and sn["pts"] == [] and sn["vol"] == 0.5,
          f"track {name}: a chosen file goes to Drive and starts at the playhead, at half level", [H.UPLOADS, sn])
        lay = await pg.evaluate("""(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), row = r('#tlsn'), blk = r('.sndb'), pps = window.__txi.timeline.pps, lk = getComputedStyle(document.querySelector('#tllk')).top;
            return [document.querySelector('#tlsn').hidden, Math.round(row.height), Math.abs(blk.width - 12 * pps) < 2, lk, !!document.querySelector('#tlsncv').width]; })()""")
        C(lay == [False, 58, True, "146px", True], f"track {name}: the row sits under the voice, as long as the file; looks and slides move down", lay)
        # with cuts in the recording (16 Dec 2026: the row's drawing threw on any cut and took the voice's timeline with it): the voice
        # is still drawn, the zoom label follows the zoom, the sound's waveform leaves the cut out, and nothing is logged
        logs = []; pg.on("console", lambda m: logs.append(m.text) if m.type == "error" else None)
        ct = await pg.evaluate("""(async () => { const X = window.__txi, T = X.timeline, wait = (ms) => new Promise((r) => setTimeout(r, ms));
            X.look({ cuts: [[4, 5.5], [8, 9]] }, "test cuts"); await wait(150);
            const lab0 = document.querySelector('#tlz').textContent; T.zoomBy(2); await wait(150); const lab1 = document.querySelector('#tlz').textContent; T.zoomBy(0.5); await wait(150);
            const cv = document.querySelector('#tlcv'), g = cv.getContext('2d'), d = g.getImageData(0, Math.round(cv.height * 0.3), cv.width, Math.round(cv.height * 0.3)).data; let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) ink++;
            const sc = document.querySelector('#tlsncv'), sg = sc.getContext('2d'), dpr = sc.width / sc.clientWidth, sl = document.querySelector('#tlv').scrollLeft, col = (t) => { const x = Math.round((t * T.pps - sl) * dpr), q = sg.getImageData(x, Math.round(40 * dpr), 3, Math.round(16 * dpr)).data; let n = 0; for (let i = 3; i < q.length; i += 4) if (q[i] > 20) n++; return n; };
            const S = X.track.now(), a = VC.sndAt(S, 6, X.CUTS()), b = VC.sndAt(S, 3.5, X.CUTS());
            const out = [lab0 !== lab1, ink > 200, document.querySelector('#tllen').textContent.includes('2 cuts'), Math.abs((a.pos - b.pos) - 1), !!VC.cutAt(X.CUTS(), 4.7)];
            document.querySelector('#txundo').click(); await wait(150); return out; })()""")
        C(ct[0] and ct[1] and ct[2] and ct[3] < 1e-6 and ct[4] and not logs and not errs, f"track {name}: with cuts in the recording the voice's timeline still draws and zooms, and the sound runs on through a cut", [ct, logs[:2], errs[:2]])
        # zoomed in and scrolled to the end, the row never makes the timeline longer than the recording (the scroll once ran away past it)
        sw = await pg.evaluate("""(async () => { const T = window.__txi.timeline, v = document.querySelector('#tlv'), tin = document.querySelector('#tlin'), z = T.pps; T.zoomTo ? 0 : 0;
            for (let k = 0; k < 6; k++) { v.scrollLeft = 1e7; await new Promise((r) => setTimeout(r, 60)); T.paint(); }
            const out = [v.scrollWidth <= tin.offsetWidth + 1, Math.abs(v.scrollLeft - (tin.offsetWidth - v.clientWidth)) < 2, document.querySelector('#tlsncv').getBoundingClientRect().left - v.getBoundingClientRect().left];
            v.scrollLeft = 0; await new Promise((r) => setTimeout(r, 60)); T.paint(); return out; })()""")
        C(sw[0] and sw[1] and abs(sw[2]) < 2, f"track {name}: scrolled to the end, the timeline is as long as the recording and the row's drawing stays in sight", sw)
        if not mob:
            # a tap in the lane adds a point; a second; the line between them; a point drags; a tap on a point takes it away; undo
            box = await pg.evaluate("(() => { const r = document.querySelector('.sndl').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
            await pg.mouse.click(box[0] + 40, box[1] + 4); await pg.wait_for_timeout(200)
            await pg.mouse.click(box[0] + 120, box[1] + box[3] - 4); await pg.wait_for_timeout(200)
            pts = await pg.evaluate("window.__studio.P.snd.pts")
            C(len(pts) == 2 and pts[0][0] < pts[1][0] and pts[0][1] > 0.9 and pts[1][1] < 0.1, f"track {name}: taps in the lane put points on the volume line, high and low", pts)
            mid = await pg.evaluate("(() => { const S = window.__txi.track.now(), t = (S.pts[0][0] + S.pts[1][0]) / 2, a = VC.sndAt(S, t, []); return [a.level, a.gain, (S.pts[0][1] + S.pts[1][1]) / 2]; })()")
            C(abs(mid[0] - mid[2]) < 1e-6 and abs(mid[1] - mid[0] ** 2) < 1e-9, f"track {name}: the line is straight between its points; gain is the level squared", mid)
            pr = await pg.evaluate("(() => { const r = document.querySelectorAll('.sndp')[1].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
            await pg.mouse.move(pr[0], pr[1]); await pg.mouse.down(); await pg.mouse.move(pr[0] + 30, pr[1] - 15, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(200)
            p2 = await pg.evaluate("window.__studio.P.snd.pts")
            C(len(p2) == 2 and p2[1][0] > pts[1][0] and p2[1][1] > pts[1][1], f"track {name}: a point drags to another moment and level", [pts, p2])
            hb = await pg.evaluate("(() => { const r = document.querySelector('.sndh').getBoundingClientRect(); return [r.left + 200, r.top + 6]; })()")
            await pg.mouse.move(hb[0], hb[1]); await pg.mouse.down(); await pg.mouse.move(hb[0] + 50, hb[1], steps=4); await pg.mouse.up(); await pg.wait_for_timeout(200)
            mv = await pg.evaluate("window.__studio.P.snd")
            C(mv["at"] > 3.3 and abs((mv["pts"][0][0] - p2[0][0]) - (mv["at"] - 3)) < 0.02, f"track {name}: the bar moves the sound, its volume points with it", mv)
            eb = await pg.evaluate("(() => { const r = document.querySelector('.sndb .edge.a').getBoundingClientRect(); return [r.left + 5, r.top + 30]; })()")
            await pg.mouse.move(eb[0], eb[1]); await pg.mouse.down(); await pg.mouse.move(eb[0] + 40, eb[1], steps=4); await pg.mouse.up(); await pg.wait_for_timeout(200)
            tr = await pg.evaluate("window.__studio.P.snd")
            C(tr["at"] > mv["at"] and abs(tr["in"] - (tr["at"] - mv["at"])) < 0.02, f"track {name}: the left edge trims: it starts later and as far into the file", tr)
            await pg.evaluate("document.querySelectorAll('.sndp')[0].dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, button: 0, clientX: 5, clientY: 5, pointerId: 1})); document.querySelector('#tlsn').dispatchEvent(new PointerEvent('pointerup', {bubbles: true, pointerId: 1}))")
            await pg.wait_for_timeout(200)
            C(len(await pg.evaluate("window.__studio.P.snd.pts")) == 1, f"track {name}: a tap on a point takes it away")
            await pg.evaluate("document.querySelector('#txundo').click()"); await pg.wait_for_timeout(200)
            C(len(await pg.evaluate("window.__studio.P.snd.pts")) == 2, f"track {name}: undo brings it back (the one history)")
        # it plays with the voice, where and as loud as the rule says, and stops with it
        await pg.evaluate("au.currentTime = 5; au.play()"); await pg.wait_for_timeout(1200)
        st = await pg.evaluate(f"(() => {{ const T = {TR}, S = T.now(), a = VC.sndAt(S, au.currentTime, window.__txi.CUTS()); return [T.el.paused, Math.abs(T.el.currentTime - a.pos), Math.abs(T.el.volume - a.gain), a.on]; }})()")
        C(st[0] is False and st[1] < 0.3 and st[2] < 0.05 and st[3], f"track {name}: it plays with the voice, at the file position and gain the rule gives", st)
        await pg.evaluate("au.pause()"); await pg.wait_for_timeout(200)
        C(await pg.evaluate(f"{TR}.el.paused"), f"track {name}: it stops with the voice")
        await pg.evaluate("au.currentTime = 0.5"); await pg.wait_for_timeout(200); await pg.evaluate("au.play()"); await pg.wait_for_timeout(400)
        C(await pg.evaluate(f"{TR}.el.paused && !au.paused"), f"track {name}: before its start it is silent while the voice plays"); await pg.evaluate("au.pause()")
        await pg.wait_for_timeout(3200)
        C(any('"snd"' in x and "evening rain.wav" in x for x in H.SAVES), f"track {name}: saved with the recording's edits")
        await pg.screenshot(path=os.path.join(H.OUT, f"track-{name}.png"))
        await pg.evaluate("[...document.querySelectorAll('#tlsnb .tile')].find(b => b.textContent === 'loop').click()"); await pg.wait_for_timeout(200)
        C(await pg.evaluate("window.__studio.P.snd.loop === 1 && document.querySelector('.sndb').getBoundingClientRect().width > 13 * window.__txi.timeline.pps"), f"track {name}: loop carries it to the end of the video")
        await pg.evaluate("[...document.querySelectorAll('#tlsnb .tile')].find(b => b.textContent === 'remove sound').click()"); await pg.wait_for_timeout(300)
        C(await pg.evaluate(f"!window.__studio.P.snd && document.querySelector('#tlsn').hidden && {TR}.el.paused"), f"track {name}: remove takes the row away")
        C(not errs, f"track {name}: no page errors", errs[:3]); await b.close()
    # the left panel's sound section holds the same button; a file far longer than the recording is taken from its header alone
    # (nothing decoded, no waveform), and an empty file is refused
    d = os.path.dirname(wav); long = os.path.join(d, "three hours.mp3"); empty = os.path.join(d, "empty.mp3"); open(empty, "wb").close()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anoisesrc=d=10800:c=pink:a=0.2", "-ac", "1", "-ar", "8000", "-c:a", "libmp3lame", "-b:a", "8k", long], check=True)
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, h, mob); H.UPLOADS.clear()
        await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function(OPEN, timeout=30000)
        await pg.evaluate("(() => { const X = window.__txi, t = X.toast; window.__T = []; X.toast = (...a) => { window.__T.push(String(a[0])); return t(...a); }; window.__D = 0; const d = BaseAudioContext.prototype.decodeAudioData; BaseAudioContext.prototype.decodeAudioData = function (...a) { window.__D++; return d.apply(this, a); }; })()")
        C(await pg.evaluate("(() => { const s = document.querySelector('#txctl details[data-sec=sound] #txsnd'); return !!s && [...s.querySelectorAll('.tile')].map(b => b.textContent).join() === '+ sound' && !!s.querySelector('#txsndf'); })()"),
          f"track {name}: the left panel's sound section holds + sound, over the music link")
        await pg.set_input_files("#txsndf", empty); await pg.wait_for_timeout(400)
        C(await pg.evaluate("!window.__studio.P.snd && window.__T.some(t => /empty/.test(t))") and H.UPLOADS == [], f"track {name}: an empty file is refused, and nothing is uploaded")
        await pg.evaluate("au.currentTime = 2"); await pg.set_input_files("#txsndf", long)
        await pg.wait_for_function("window.__studio.P.snd && window.__studio.P.snd.src", timeout=60000); await pg.wait_for_timeout(500)
        sn = await pg.evaluate("window.__studio.P.snd"); st = await pg.evaluate(f"[window.__D, !!{TR}.state.pk, {TR}.state.len]")
        C(abs(sn["len"] - 10800) < 30 and sn["parts"] == 2 and H.UPLOADS[0] == "three hours.mp3" and st[0] == 0 and st[1] is False and abs(st[2] - sn["len"]) < 0.01,
          f"track {name}: three hours of sound is added by its header's length, nothing decoded", [sn, st, H.UPLOADS])
        pn = await pg.evaluate("(() => { const s = document.querySelector('#txsnd'); return [s.querySelector('.sndn').textContent, [...s.querySelectorAll('.tile')].map(b => b.textContent).join()]; })()")
        C(pn == ["three hours.mp3", "loop,remove sound"], f"track {name}: the panel names the sound and offers loop and remove", pn)
        await pg.evaluate("document.querySelector('#txswap').click()"); await pg.wait_for_timeout(500)
        en = await pg.evaluate("(() => { const X = window.__txi, S = X.track.now(), b = document.querySelector('.sndb').getBoundingClientRect(); return [VC.sndEnd(S, X.CUTS(), X.DUR()), X.DUR(), Math.abs(b.width - (X.DUR() - 2) * X.timeline.pps) < 2]; })()")
        C(abs(en[0] - en[1]) < 1e-6 and en[2], f"track {name}: longer than the recording, it ends where the recording ends", en)
        await pg.evaluate("au.currentTime = 5; au.play()"); await pg.wait_for_timeout(1500)
        pl = await pg.evaluate(f"[{TR}.el.paused, {TR}.el.currentTime, {TR}.el.error && {TR}.el.error.message]"); await pg.evaluate("au.pause()")
        C(pl[0] is False and 2.5 < pl[1] < 6 and not pl[2], f"track {name}: it plays under the voice", pl)
        await pg.screenshot(path=os.path.join(H.OUT, f"track-long-{name}.png"))
        await pg.evaluate("document.querySelector('#txswap').click()"); await pg.wait_for_timeout(400)
        await pg.evaluate("[...document.querySelectorAll('#txsnd .tile')].find(b => b.textContent === 'remove sound').click()"); await pg.wait_for_timeout(300)
        C(await pg.evaluate("!window.__studio.P.snd && [...document.querySelectorAll('#txsnd .tile')].map(b => b.textContent).join() === '+ sound'"), f"track {name}: remove in the panel takes it out, and + sound is back")
        C(not errs, f"track {name}: no page errors with a long file", errs[:3]); await b.close()
    # at the next open it is read back from Drive
    b, pg, errs = await H.page(p, 1440, 900); H.EXTRA["SNDX"] = (wav, "audio/wav")
    await pg.context.add_init_script(f"localStorage.setItem('vc2-pending:{H.AID}', JSON.stringify({{v: 1, audioId: '{H.AID}', base: 1, updatedAt: Date.now(), params: {{preset: 'Typewriter', snd: {{src: 'drive:SNDX', name: 'evening rain.wav', len: 12, at: 2, in: 1, end: 9, loop: 0, vol: 0.4, pts: []}}}}, fixes: {{}}}}))")
    await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function(OPEN, timeout=30000)
    await pg.wait_for_function(f"{TR}.state.pk && {TR}.state.src === 'drive:SNDX'", timeout=15000)
    await pg.evaluate("document.querySelector('#txswap').click()"); await pg.wait_for_timeout(500)
    rb = await pg.evaluate("(() => { const b = document.querySelector('.sndb').getBoundingClientRect(), pps = window.__txi.timeline.pps; return [Math.abs(b.width - 7 * pps) < 2, !document.querySelector('#tlsn').hidden]; })()")
    C(rb == [True, True], "track: at the next open it is read from Drive and drawn from its start to its trimmed end", rb)
    H.EXTRA.pop("SNDX", None); C(not errs, "track: no page errors on reopen", errs[:3]); await b.close()


async def t_log(p, base):
    """LOG in the app's third tab: reads every device's files and the one-time import from Drive, writes only its own file,
    keeps unsaved words through a sign-out, and is capture-only on a phone."""
    now = 1797000000000
    w = lambda i, b, t, a, g=None: dict({"k": "w", "i": i, "b": b, "t": t, "a": a, "d": "imp"}, **({"g": g} if g else {}))
    H.LOGFILES = {
        "IMP1": {"name": "log.import.0000.json", "folder": "LOGIMP", "body": {"v": 1, "d": "imp", "n": 0, "ev": [
            {"k": "tg", "i": "eg1", "a": now, "d": "imp", "g": "gj", "set": {"n": "journal", "del": 0}},
            w("wi1", "bi", "Imported", now + 1000, ["gj"]), w("wi2", "bi", "words", now + 1500, ["gj"]), w("wi3", "bi", "here.", now + 2000)]}},
        "OTHER": {"name": "log.zzzzz.0000.json", "folder": "LOGF", "body": {"v": 1, "d": "zzzzz", "n": 0, "ev": [
            dict(w("wo1", "bo", "From", now + 9000), d="zzzzz"), dict(w("wo2", "bo", "phone.", now + 9500), d="zzzzz")]}}}
    LOGW = "(() => { const d = document.querySelector('#logf').contentDocument; return d ? d.querySelectorAll('#logc .w').length : 0 })()"
    KEPT = "document.querySelector('#logf').contentDocument.querySelector('#kept').dataset.s"
    b, pg, errs = await H.page(p, 1440, 900)
    await pg.goto(f"{base}/index.html")
    C(await pg.locator("#tabs button").count() == 3, "three tabs: record, library, log")
    await pg.click("#tabs button[data-t=log]")
    await pg.wait_for_function(f"{LOGW} >= 5", timeout=30000)
    await pg.wait_for_function(f"{KEPT} === 'synced'", timeout=15000)
    C(await pg.evaluate(LOGW) == 5, "the import and another device's file are both read", await pg.evaluate(LOGW))
    C(await pg.evaluate("location.hash") == "#log", "the address remembers the log tab")
    fr = pg.frame_locator("#logf")
    C(await fr.locator(".side .tc").filter(has_text="journal").count() >= 1, "the imported tag is listed")
    h = await pg.evaluate("document.querySelector('#logf').getBoundingClientRect().bottom")
    C(abs(h - 900) < 4, "the log fills the window below the tabs", h)
    await pg.screenshot(path=os.path.join(H.OUT, "log-desktop.png"))
    # typing: saved into this device's own file, never into the import or the other device's
    f = pg.frame(url=lambda u: "/log/" in u)
    await f.focus('#in')
    await pg.keyboard.type("Typed in the app ", delay=30)
    await pg.wait_for_timeout(5500)
    await f.evaluate("window.__log.flush()"); await pg.wait_for_timeout(2500)
    mine = [x for x in H.LOGFILES.values() if x["folder"] == "LOGF" and not x["name"].startswith("log.zzzzz")]
    C(len(mine) == 1 and mine[0]["name"].startswith("log.") and any(e.get("t") == "Typed" for e in mine[0]["body"].get("ev", [])), "typed words go into this device's own file", [x["name"] for x in mine])
    C(all(e["d"] == mine[0]["body"]["d"] for e in mine[0]["body"]["ev"]) if mine else False, "its own file holds only its own events")
    C(H.LOGFILES["IMP1"]["body"]["ev"][2]["t"] == "words" and len(H.LOGFILES["OTHER"]["body"]["ev"]) == 2, "the import and the other device's file are left as they were")
    # a reload reads its own file back: the words are still there, none counted twice
    await pg.reload(); await pg.wait_for_function(f"{LOGW} >= 9", timeout=30000); await pg.wait_for_timeout(1500)
    C(await pg.evaluate(LOGW) == 9, "after a reload: 5 read + 4 typed, none doubled", await pg.evaluate(LOGW))
    # signed out: kept on the device, said so, and back after a reload
    await pg.evaluate("localStorage.removeItem('vc.token')")
    f = pg.frame(url=lambda u: "/log/" in u)
    await f.focus('#in')
    await pg.keyboard.type("offline words ", delay=30)
    await f.evaluate("window.__log.flush()"); await pg.wait_for_timeout(1500)
    C(await pg.evaluate(KEPT) in ("signin", "saving"), "signed out: the log says it is kept on this device", await pg.evaluate(KEPT))
    await pg.reload(); await pg.wait_for_function(f"{LOGW} >= 11", timeout=30000)
    C(await pg.evaluate(LOGW) == 11, "signed out: words typed survive a reload", await pg.evaluate(LOGW))
    # the move from the LOG artifact: events copied there are merged here and saved as this device's own
    await pg.evaluate("localStorage.setItem('vc.token', JSON.stringify({value:'x',exp:Date.now()+3.6e6}))")
    f = pg.frame(url=lambda u: "/log/" in u)
    copied = json.dumps([{"k": "w", "i": "wart1", "b": "bart", "t": "From", "a": now - 5e6, "d": "d8nbg"}, {"k": "w", "i": "wart2", "b": "bart", "t": "artifact.", "a": now - 4e6, "d": "d8nbg"}, {"k": "w", "i": "wi1", "b": "bi", "t": "Imported", "a": now + 1000, "d": "imp"}])
    await f.evaluate("(() => { document.querySelector('button.tile.do[aria-label=merge]').click() })()")
    await f.fill("#modal textarea.io", copied); await f.click("#modal button:text-is('merge')")
    await pg.wait_for_timeout(800); await f.evaluate("window.__log.flush()"); await pg.wait_for_timeout(2500)
    C(await pg.evaluate(LOGW) == 13, "merging a copy adds only what is new", await pg.evaluate(LOGW))
    mine = [x for x in H.LOGFILES.values() if x["folder"] == "LOGF" and not x["name"].startswith("log.zzzzz")]
    ids = {e["i"] for x in mine for e in x["body"].get("ev", [])}
    C({"wart1", "wart2"} <= ids, "merged words are written to Drive as this device's own")
    C(not errs, "no page errors on desktop", errs[:3]); await b.close()
    # phone: capture only
    b, pg, errs = await H.page(p, 390, 844, mobile=True)
    await pg.goto(f"{base}/index.html#log")
    await pg.wait_for_function(f"{LOGW} >= 5", timeout=30000); await pg.wait_for_timeout(800)
    f = pg.frame(url=lambda u: "/log/" in u)
    C(await f.evaluate("document.querySelector('#app').dataset.capture") == "1", "phone: capture mode on")
    C(await f.evaluate("document.querySelector('#capb').hidden"), "phone: no way out of capture mode")
    C(await f.evaluate("[...document.querySelectorAll('.side,.qwrap')].every(e => !e.offsetParent)"), "phone: filter and side panels are not shown")
    shown = await f.evaluate("[...document.querySelectorAll('#logc .w')].map(e => e.textContent).join(' ')")
    C("Imported" not in shown and "Typed" in shown, "phone: only the last three days are drawn", shown[:80])
    await f.focus("#in"); await pg.keyboard.type("phone words ", delay=40); await pg.wait_for_timeout(6000); await f.evaluate("window.__log.flush()"); await pg.wait_for_timeout(2500)
    C(any(e.get("t") == "phone" for x in H.LOGFILES.values() if x["folder"] == "LOGF" for e in x["body"].get("ev", [])), "phone: words typed there reach Drive")
    await pg.screenshot(path=os.path.join(H.OUT, "log-phone.png"))
    C(not errs, "no page errors on the phone", errs[:3]); await b.close()

async def t_keep(p, base):
    """Dated copies of the edits (Studio/history), the versions list on the save dot, and no saving over another window's newer edits."""
    S, T, X = "window.__studio", "window.__tx", "window.__txi"
    OPEN = "window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20 && window.__studio.scene"
    for name, w, h, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        H.HISTFILES.clear(); H.REMOTE_AT = 0; H.SAVES.clear()
        b, pg, errs = await H.page(p, w, h, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}"); await pg.wait_for_function(OPEN, timeout=30000); await pg.wait_for_timeout(400)
        await pg.evaluate(f"{X}.act('one', () => {{ {S}.fixes[12] = 'First'; return {{}}; }})"); await pg.wait_for_timeout(2200)
        hs = [(f["name"], json.loads(f["description"])) for f in H.HISTFILES.values()]
        C(len(hs) == 1 and hs[0][0].startswith(H.AID + ".2") and hs[0][0].endswith("Z.edits.json") and hs[0][1]["fixes"] == 1 and hs[0][1]["why"] == "editing", f"keep {name}: the first save writes a dated copy of the edits", hs)
        await pg.evaluate(f"{X}.act('two', () => {{ {S}.fixes[13] = 'Second'; return {{}}; }})"); await pg.wait_for_timeout(2200)
        C(len(H.HISTFILES) == 1, f"keep {name}: no second copy within ten minutes", len(H.HISTFILES))
        # saved by identity: the file names each word, not its place; read again (another open), the edits are on the same words
        sv = [x for x in H.SAVES if '"audioId"' in x and '"ids":1' in x]
        body = json.loads(sv[-1].split("\r\n\r\n")[2].rsplit("\r\n--", 1)[0]) if sv else {}
        C(body.get("v") == 2 and body.get("fixes") == {"1.12": "First", "1.13": "Second"}, f"keep {name}: the edits are saved by each word's identity", body.get("fixes"))
        if not mob and body:
            tf = os.path.join(tempfile.mkdtemp(), "e.json"); json.dump(body, open(tf, "w")); old_e = H.EDITS; H.EDITS = tf
            b2, pg2, errs2 = await H.page(p, w, h, mob)
            await pg2.goto(f"{base}/studio.html?id={H.AID}"); await pg2.wait_for_function(OPEN, timeout=30000); await pg2.wait_for_timeout(400)
            C(await pg2.evaluate(f"JSON.stringify({S}.fixes)") == '{"12":"First","13":"Second"}' and not errs2, f"keep {name}: opened again, they are on the same words", errs2[:2])
            await b2.close(); H.EDITS = old_e
        # the versions list on the save dot; going back is one step, and what was there is kept first
        if mob: await pg.tap("#txkept")
        else: await pg.click("#txkept")
        await pg.wait_for_timeout(700)
        rows = await pg.evaluate("[...document.querySelectorAll('#txhist .xver li')].map((l) => l.textContent)")
        C(len(rows) == 2 and rows[0].startswith("now") and "1 correction" in rows[1], f"keep {name}: the dot lists now and the earlier copy", rows)
        await pg.screenshot(path=f"/home/claude/rec/versions_{name}.png") if os.path.isdir("/home/claude/rec") else None
        if mob: await pg.tap("#txhist .xver button")
        else: await pg.click("#txhist .xver button")
        await pg.wait_for_timeout(2600)
        st = await pg.evaluate(f"[JSON.stringify({S}.fixes), {T}.state.past.length]")
        C(st[0] == '{{"12":"First"}}'.replace("{{", "{").replace("}}", "}") and len(H.HISTFILES) == 2, f"keep {name}: a version goes back in, and what was there is kept as a copy first", [st, len(H.HISTFILES)])
        await pg.evaluate(f"{T}.undo()"); await pg.wait_for_timeout(300)
        C(await pg.evaluate(f"Object.keys({S}.fixes).length") == 2, f"keep {name}: one undo gives back what was there")
        await pg.wait_for_timeout(1800)
        # another window saved newer edits: this one does not write over them, and keeps its own as a version
        n0 = len(H.SAVES); H.REMOTE_AT = 9999999999999
        await pg.evaluate(f"{X}.act('three', () => {{ {S}.fixes[14] = 'Third'; return {{}}; }})"); await pg.wait_for_timeout(2400)
        ow = [json.loads(f["description"]).get("why") for f in H.HISTFILES.values()]
        C(len(H.SAVES) == n0 and "other window" in ow and "newer edits from another window" in await pg.evaluate("document.getElementById('saveState').textContent") and await pg.evaluate("window.__vcHist.other"),
          f"keep {name}: newer edits from another window are not written over; this window's are kept as a version", [len(H.SAVES) - n0, ow])
        C(await pg.evaluate("localStorage.getItem('vc2-pending:' + AID)") is None, f"keep {name}: nothing waits on the device to overwrite them at the next open")
        C(not errs, f"keep {name}: no page errors", errs[:3])
        await b.close()
    H.HISTFILES.clear(); H.REMOTE_AT = 0


async def t_box(p, base):
    """The box the text lands in: shown on the picture with guide lines, moved and sized by hand with the grid on (one undo step a
    drag, catching on the guides, Shift keeping its proportion), the snap to a side in every layout, and nothing changed until it is touched."""
    b, pg, errs = await H.page(p, 1440, 900)
    await pg.add_init_script("try{const o=JSON.parse(localStorage.getItem('vc-tx')||'{}');if(!o._t){o._t=1;o.ctl={format:true};localStorage.setItem('vc-tx',JSON.stringify(o));}}catch(e){}")
    await pg.goto(f"{base}/studio.html?id={H.AID}")
    await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
    await pg.wait_for_timeout(700)
    await pg.evaluate("document.activeElement && document.activeElement.blur(); document.getElementById('txswap').click()")
    await pg.wait_for_timeout(600)
    ST = """() => { const s = scene, L = s.land, q = document.querySelector('#tx .xland'), r = q.querySelector('.bx').getBoundingClientRect(), st = document.getElementById('stage').getBoundingClientRect();
      const sc = VC.buildScene(data, P, measure), ws = sc.phrases.flatMap((p) => p.words);
      return { land: [L.x0 / s.W, L.y0 / s.H, L.x1 / s.W, L.y1 / s.H], set: L.set, lines: s.maxLines, frame: P.frame && P.frame[P.aspect], cls: q.className, px: [r.left, r.top, r.width, r.height],
        dom: [(r.left - st.left) / st.width, (r.top - st.top) / st.height, (r.right - st.left) / st.width, (r.bottom - st.top) / st.height],
        wx: [Math.min(...ws.map((w) => w.x)) / s.W, Math.max(...ws.map((w) => w.x + w.width)) / s.W], top: Math.min(...sc.phrases.map((p) => p.top)) / s.H, bot: Math.max(...sc.phrases.map((p) => p.bottom)) / s.H,
        past: window.__tx.state.past.length, snapOn: [...document.querySelectorAll('#txctl [data-k=snap][aria-pressed=true]')].map((e) => e.dataset.v), words: JSON.stringify(sc.phrases.map((p) => [p.top, p.words.map((w) => [w.x, w.base])])) }; }"""
    near = lambda a, c, e=0.004: all(abs(x - y) < e for x, y in zip(a, c))
    s0 = await pg.evaluate(ST)
    C("on" not in s0["cls"].split() and s0["set"] is False and not s0["frame"], "box: at rest nothing shows on the picture, and the recording has no box of its own", s0["cls"])
    await pg.evaluate("document.querySelector('#txctl [data-k=grid]').click()"); await pg.wait_for_timeout(300)
    s1 = await pg.evaluate(ST)
    C("edit" in s1["cls"] and near(s1["dom"], s1["land"]) and s1["words"] == s0["words"], "box: the grid switch shows the layout's own box where the engine lands the text, and moves no word", [s1["dom"], s1["land"]])
    C(s1["snapOn"] == ["center"], "box: the snap shows the side the layout keeps to", s1["snapOn"])
    x, y, w, hh = s1["px"]
    await pg.mouse.move(x + w / 2, y + hh / 2); await pg.mouse.down(); await pg.mouse.move(x + w / 2 - 60, y + hh / 2 + 90, steps=6); await pg.wait_for_timeout(150); await pg.mouse.up(); await pg.wait_for_timeout(400)
    s2 = await pg.evaluate(ST)
    C(s2["set"] and s2["past"] == s1["past"] + 1 and near(s2["dom"], s2["land"]) and near(s2["frame"], s2["land"]) and s2["lines"] == s1["lines"], "box: a drag moves it, as one undo step, and it keeps its lines", s2["land"])
    C(abs(s2["land"][0] - 0.04) < 1e-6 and abs(s2["land"][2] - s2["land"][0] - (s1["land"][2] - s1["land"][0])) < 1e-3, "box: it catches on a guide line and keeps its size while moved", s2["land"])
    C(s2["wx"][0] >= s2["land"][0] - 0.002 and s2["wx"][1] <= s2["land"][2] + 0.002 and s2["top"] >= s2["land"][1] - 0.002 and s2["bot"] <= s2["land"][3] + 0.002, "box: every phrase lands inside the box", [s2["wx"], s2["top"], s2["bot"]])
    x, y, w, hh = s2["px"]
    await pg.mouse.move(x + w, y + hh / 2); await pg.mouse.down(); await pg.mouse.move(x + w - 130, y + hh / 2 + 40, steps=6); await pg.wait_for_timeout(150); await pg.mouse.up(); await pg.wait_for_timeout(400)
    s3 = await pg.evaluate(ST)
    C(s3["land"][2] < s2["land"][2] - 0.05 and near(s3["land"][:2] + [s3["land"][3]], s2["land"][:2] + [s2["land"][3]]), "box: a side edge changes the width alone", s3["land"])
    x, y, w, hh = s3["px"]
    await pg.keyboard.down("Shift"); await pg.mouse.move(x + w, y + hh); await pg.mouse.down(); await pg.mouse.move(x + w + 50, y + hh + 6, steps=6); await pg.wait_for_timeout(150); await pg.mouse.up(); await pg.keyboard.up("Shift"); await pg.wait_for_timeout(400)
    s4 = await pg.evaluate(ST); r3 = s3["px"][2] / s3["px"][3]; r4 = s4["px"][2] / s4["px"][3]
    C(abs(r3 - r4) < 0.03 and s4["px"][2] > s3["px"][2] + 20 and near(s4["land"][:2], s3["land"][:2]), "box: a corner with Shift keeps the box's proportion, from the corner across", [r3, r4])
    size = await pg.evaluate("P.size")
    for side in ("left", "right"):
        await pg.evaluate(f"document.querySelector('#txctl [data-k=snap][data-v={side}]').click()"); await pg.wait_for_timeout(350)
        for lay in ("block", "page", "ticker", "editorial"):
            r = await pg.evaluate("""([lay, side]) => { const sc = VC.buildScene(data, Object.assign({}, P, { placement: lay }), measure), L = sc.land;
              const rows = (lay === 'page' ? sc.lines : sc.phrases.flatMap((p) => p.lines)).filter((l) => l.words.length);
              return rows.every((l) => Math.abs(side === 'left' ? l.words[0].x - L.x0 : l.words[0].x + l.width - L.x1) < 1.5); }""", [lay, side])
            C(r, f"box: snap {side} holds in the {lay} layout")
    C(await pg.evaluate("P.size") == size, "box: sizing the box never scales the letters")
    await pg.screenshot(path=f"{H.OUT}/box-desk.png")
    await pg.dblclick("#tx .xland .bx", position={"x": 30, "y": 30}); await pg.wait_for_timeout(400)
    s5 = await pg.evaluate(ST)
    C(not s5["frame"] and s5["set"] is False and near(s5["land"], s1["land"]), "box: a double-click gives the layout's own box back", s5["land"])
    C(not errs, "box: no page errors", errs[:3]); await b.close()
    b, pg, errs = await H.page(p, 390, 844, True)
    await pg.add_init_script("try{const o=JSON.parse(localStorage.getItem('vc-tx')||'{}');if(!o._t){o._t=1;o.grid=true;localStorage.setItem('vc-tx',JSON.stringify(o));}}catch(e){}")
    await pg.goto(f"{base}/studio.html?id={H.AID}")
    await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
    await pg.wait_for_timeout(700); await pg.evaluate("document.getElementById('txswap').click()"); await pg.wait_for_timeout(600)
    s = await pg.evaluate(ST)
    C("edit" in s["cls"] and near(s["dom"], s["land"]), "box: on a phone the box sits where the text lands", [s["dom"], s["land"]])
    await pg.screenshot(path=f"{H.OUT}/box-phone.png")
    C(not errs, "box: no page errors on a phone", errs[:3]); await b.close()


async def t_river(p, base):
    """River captions on the Amazon ground (follow, reverse, left to right): the scroll's speed is even and depends on the time
    alone; lines at rest are typeset once and a kept line is exactly what drawing it again gives; the bending runs in the WebGL
    layer, and on canvas where there is none; cel letters, exits and live energy draw without errors"""
    DRAW = """(a) => { const sc = window.__studio.scene, cv = document.getElementById('cv'), ctx = cv.getContext('2d'), k = cv.width / sc.W;
      SUN.studio = true; SUN.seeking = false; let boxes = [], set = 0, lines = 0;
      const t0 = sc.words[Math.floor(sc.words.length * a.at)].s;
      for (let i = 0; i < a.n; i++) { ctx.setTransform(k, 0, 0, k, 0, 0); boxes = VC.draw(ctx, sc, t0 + i / 60); if (i) { set += SUN.river().typeset; lines += SUN.river().lines; } }
      const r = SUN.river(), ck = SUN.riverCheck(sc, t0 + (a.n - 1) / 60);
      return { gpu: r.gpu, lines: r.lines, held: r.held, set: set / Math.max(1, a.n - 1), mean: lines / Math.max(1, a.n - 1), check: ck,
        boxes: boxes.length, inside: boxes.filter(b => b.x + b.w > 0 && b.x < sc.W && b.y + b.h > 0 && b.y < sc.H && b.w > 0 && b.h > 0).length }; }"""
    for name, w, hh, mob in (("desk", 1440, 900, False), ("phone", 390, 844, True)):
        b, pg, errs = await H.page(p, w, hh, mob)
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000); await pg.wait_for_timeout(400)
        if mob: await pg.tap("#txswap")
        else: await pg.keyboard.press("2")
        await pg.wait_for_timeout(500)
        await pg.evaluate("setP({sun: 3, sunText: 'river', sunRiverMotion: 'follow'})"); await pg.wait_for_timeout(1200)
        if not await pg.evaluate("SUN.ok()"):
            C(True, f"river {name}: no WebGL here, the canvas bending is checked below"); gl = False
        else: gl = True
        # the scroll
        sc = await pg.evaluate("SUN.riverScroll(window.__studio.scene)")
        C(sc and sc["now"]["jump"] < 1.6 and sc["now"]["jump"] < sc["before"]["jump"] / 2, f"river {name}: the scroll's speed changes far less from one moment to the next than line-by-line travel did", sc)
        C(sc and sc["now"]["back"] == 0 and sc["off"] < 1, f"river {name}: the page never runs backwards and stays within a line of the spoken one", sc)
        same = await pg.evaluate("(() => { const s = window.__studio.scene, t = s.words[30].s; const a = SUN.riverScrollAt(s, t); SUN.riverScrollAt(s, t + 40); SUN.riverScrollAt(s, 0); return a === SUN.riverScrollAt(s, t); })()")
        C(same, f"river {name}: the page's place depends on the time alone (a seek lands where playback would)")
        # kept lines and the bending
        r = await pg.evaluate(DRAW, {"at": 1 / 3, "n": 30})
        C(r["lines"] >= 4 and r["boxes"] >= 1 and r["inside"] >= 1, f"river {name}: follow shows several lines on the water and reports the words' places", r)
        C(r["set"] <= 3 and r["set"] < r["mean"] / 2, f"river {name}: lines at rest are kept, only moving ones are typeset again ({r['set']:.1f} of {r['mean']:.1f} per picture)", r)
        C(r["check"][0] >= 2 and r["check"][1] == 0, f"river {name}: every kept line is exactly what typesetting it again gives", r["check"])
        if gl: C(r["gpu"], f"river {name}: the lines are bent in the WebGL layer", r)
        await pg.wait_for_timeout(300); await pg.screenshot(path=f"{H.OUT}/river_{name}.png")
        # where there is no WebGL (the scrub's preview is such a canvas): the same lines, bent on canvas
        f = await pg.evaluate("""(() => { const sc = window.__studio.scene, c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * sc.H / sc.W);
          const g = c.getContext('2d'), k = c.width / sc.W, t = sc.words[Math.floor(sc.words.length / 3)].s; let boxes;
          for (let i = 0; i < 3; i++) { g.setTransform(k, 0, 0, k, 0, 0); boxes = VC.draw(g, sc, t + i / 30); }
          const r = SUN.river(), d = g.getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) lit++;
          return { gpu: r.gpu, lines: r.lines, set: r.typeset, boxes: boxes.length, lit }; })()""")
        C(not f["gpu"] and f["lines"] >= 4 and f["boxes"] >= 1 and f["lit"] > 1000 and f["set"] <= 3, f"river {name}: without WebGL the kept lines are bent on canvas", f)
        # the other motions and looks
        for label, patch in (("reverse", {"sunRiverMotion": "reverse"}), ("left to right", {"sunRiverMotion": "classic"}), ("as spoken", {"sunRiverMotion": "follow", "sunRiverRead": "spoken"}),
                             ("exits", {"sunRiverRead": "ahead", "sunRiverExits": 1, "sunRiverExit": "dissolve"}), ("live energy", {"sunRiverExits": 0, "ripple": .6, "shimmer": .5, "glow": .5, "entrance": "fade"}),
                             ("cel letters", {"ripple": 0, "shimmer": 0, "glow": 0, "sunLetters": "cel"})):
            await pg.evaluate("(p) => setP(p)", patch); await pg.wait_for_timeout(700)
            for at in (.2, .6):
                r = await pg.evaluate(DRAW, {"at": at, "n": 8})
                C(r["lines"] >= 1 and r["boxes"] >= 1 and r["check"][1] == 0 and (r["gpu"] or not gl), f"river {name}: {label} at {int(at * 100)}% draws its lines" + ("" if "cel" in label else ", kept ones true to a fresh typesetting"), r)
        # the river grid dial: 1 the full mapping, 0 a flat page (every line the same size), between them part of the way
        await pg.evaluate("setP({sunLetters: 'drawn', sunRiverMotion: 'follow', sunRiverRead: 'ahead'})"); await pg.wait_for_timeout(500)
        SPREAD = """() => { const sc = window.__studio.scene, cv = document.getElementById('cv'), ctx = cv.getContext('2d'), k = cv.width / sc.W;
          let boxes; for (let i = 0; i < 2; i++) { ctx.setTransform(k, 0, 0, k, 0, 0); boxes = VC.draw(ctx, sc, sc.words[Math.floor(sc.words.length / 3)].s + i / 60); }
          const h = boxes.filter(b => b.y > 0 && b.y + b.h < sc.H).map(b => b.h); return { n: h.length, spread: Math.max(...h) / Math.min(...h), gpu: SUN.river().gpu, check: SUN.riverCheck(sc, sc.words[Math.floor(sc.words.length / 3)].s + 1 / 60) }; }"""
        sp = {}
        for v in (1, .5, 0):
            await pg.evaluate("(v) => setP({sunRiverBend: v})", v); await pg.wait_for_timeout(500)
            sp[v] = await pg.evaluate(SPREAD); await pg.wait_for_timeout(250)
            if v != 1: await pg.screenshot(path=f"{H.OUT}/river_grid{int(v * 100)}_{name}.png")
        C(sp[0]["n"] >= 4 and sp[0]["spread"] < 1.25 and sp[1]["spread"] > 2 and sp[0]["spread"] < sp[.5]["spread"] < sp[1]["spread"], f"river {name}: the river grid dial runs from a flat page (lines of one size) to the full mapping", {k: round(x["spread"], 2) for k, x in sp.items()})
        C(all(x["check"][1] == 0 and (x["gpu"] or not gl) for x in sp.values()), f"river {name}: at every setting of the dial the kept lines stay true", sp)
        if not mob:
            await pg.evaluate("document.querySelectorAll('#txctl details').forEach(d => d.open = true)"); await pg.wait_for_timeout(300)
            m = await pg.evaluate("(() => { const m = document.querySelector('#riverMaterial'); return m ? [m.hidden, m.textContent.slice(0, 200), [...m.querySelectorAll('.fxc')].map(c => [c.hidden, c.getAttribute('aria-label') || c.dataset.k || c.className])] : null; })()")
            C(m and "river grid100%" in m[1] and len(m[2]) == 3 and not any(c[0] for c in m[2]), f"river {name}: the river grid dial sits with text speed and water blend", m)
        await pg.evaluate("setP({sunRiverBend: 1})")
        await pg.evaluate("setP({sunLetters: 'drawn', sunRiverMotion: 'original'})"); await pg.wait_for_timeout(700)
        o = await pg.evaluate("(() => { const sc = window.__studio.scene, cv = document.getElementById('cv'), ctx = cv.getContext('2d'), k = cv.width / sc.W; ctx.setTransform(k, 0, 0, k, 0, 0); return { page: !!sc.riverPage, boxes: VC.draw(ctx, sc, sc.words[40].s + .1).length }; })()")
        C(not o["page"] and o["boxes"] >= 1, f"river {name}: original keeps its own drawing", o)
        C(await pg.evaluate("window.__studio.riverSmooth") is False, f"river {name}: paused, the picture is not redrawn at the screen's rate")
        C(not errs, f"river {name}: no page errors", errs[:3])
        await b.close()


GROUPS = {"box": t_box, "keep": t_keep, "ground": t_ground, "track": t_track, "log": t_log, "selstyle": t_selstyle, "full": t_full, "audio": t_audio, "library": t_library, "looks": t_looks, "follow": t_follow, "themes": t_themes, "words": t_words, "phrasing": t_phrasing, "cards": t_cards, "requests": t_requests, "thumb": t_thumb, "sound": t_sound, "styles": t_styles, "stage": t_stage, "transcript": t_transcript, "timeline": t_timeline, "edit": t_edit, "lines": t_lines, "panels": t_panels, "adds": t_adds, "sunset": t_sunset, "river": t_river, "tidy": t_tidy}


async def main(names):
    base = H.serve()
    async with async_playwright() as p:
        for n in names:
            print(n); await GROUPS[n](p, base)
    print(f"\n{C.n - len(C.fails)} of {C.n} checks passed" + ("" if not C.fails else ":\n  " + "\n  ".join(C.fails)))
    sys.exit(1 if C.fails else 0)


if __name__ == "__main__":
    asyncio.run(main([a for a in sys.argv[1:] if a in GROUPS] or list(GROUPS)))
