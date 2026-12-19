"""River captions on the Amazon ground: what one picture costs, and how even the scroll is.

    python3 tests/bench_river.py            # follow, reverse, classic, and screen text for comparison
    python3 tests/bench_river.py follow     # one mode
    DSF=2 python3 tests/bench_river.py      # at a retina screen's size

Runs the studio in headless Chrome (software graphics there, so only the proportions carry over to a
Mac), draws 90 pictures a sixtieth of a second apart, and prints per mode: milliseconds per picture
(ms, the ground included; riverMs, only typesetting and bending the river's lines), letter draws and
image copies per picture, lines typeset per picture, and whether the bending ran on the graphics layer. Then the scroll: the largest change of speed between two moments
a tenth of a second apart, and how far the spoken line sits from the reading position.
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness as H
from playwright.async_api import async_playwright

COUNT = """(() => {
  const C = window.__count = { text: 0, image: 0 }, p = CanvasRenderingContext2D.prototype;
  for (const [k, n] of [['fillText', 'text'], ['drawImage', 'image']]) { const f = p[k]; p[k] = function () { C[n]++; return f.apply(this, arguments); }; }
})()"""

RUN = """async (mode) => {
  setP(mode === 'screen' ? { sun: 3, sunText: 'screen' } : { sun: 3, sunText: 'river', sunRiverMotion: mode });
  await new Promise(r => setTimeout(r, 1200));
  const S = window.__studio, sc = S.scene, cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  const k = cv.width / sc.W, t0 = sc.words[Math.floor(sc.words.length / 3)].s, N = 90;
  SUN.studio = true; SUN.seeking = false;
  const draw = t => { ctx.setTransform(k, 0, 0, k, 0, 0); VC.draw(ctx, sc, t); };
  for (let i = 0; i < 12; i++) draw(t0 - .2 + i / 60);                // warm up: fonts, shaders, kept lines
  ctx.getImageData(0, 0, 1, 1);
  const C = window.__count; C.text = C.image = 0;
  const a = performance.now(); let own = 0, set = 0;
  for (let i = 0; i < N; i++) { draw(t0 + i / 60); if (SUN.river && mode !== 'screen') { const r = SUN.river(); own += r.ms; set += r.typeset; } }
  ctx.getImageData(0, 0, 1, 1);                                       // let the drawing finish before the clock is read
  const ms = (performance.now() - a) / N;
  return { mode, canvas: cv.width + ' x ' + cv.height, ms: +ms.toFixed(1), text: Math.round(C.text / N), image: Math.round(C.image / N),
    riverMs: +(own / N).toFixed(1), typeset: +(set / N).toFixed(1), gpu: !!(SUN.river && SUN.river().gpu), scroll: SUN.riverScroll && mode !== 'screen' ? SUN.riverScroll(sc) : null };
}"""


async def main(modes):
    base = H.serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=H.vc.chrome_path(), args=["--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader"])
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=float(os.environ.get("DSF", 1)))
        await ctx.add_init_script(H.INIT); await ctx.add_init_script(COUNT)
        for pat in ("https://www.googleapis.com/**", "https://fonts.googleapis.com/**", "https://fonts.gstatic.com/**"): await ctx.route(pat, H.drive)
        await ctx.route("https://raw.githubusercontent.com/google/fonts/**", H.font_file)
        pg = await ctx.new_page()
        await pg.goto(f"{base}/studio.html?id={H.AID}")
        await pg.wait_for_function("window.__tx && window.__tx.state.open && document.querySelectorAll('#txc .xw').length > 20", timeout=30000)
        await pg.keyboard.press("2"); await pg.wait_for_timeout(600)
        for m in modes:
            print(json.dumps(await pg.evaluate(RUN, m)))
        await b.close()


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1:] or ["screen", "follow", "reverse", "classic"]))
