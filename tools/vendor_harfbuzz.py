#!/usr/bin/env python3
"""Vendor harfbuzzjs (MIT, github.com/harfbuzz/harfbuzzjs) into vendor/harfbuzz/ as a plain script.

The npm package is an ES module whose loader finds its wasm through import.meta.url and initialises itself with a
top-level await. The studio loads it lazily and the renderer inlines it into a file:// page, so both want a classic
script instead: vendor/harfbuzz/hb.js defines window.HBLoad(opts) -> Promise of the module's exports (Blob, Face, Font,
Buffer, shape, Variation, ...). opts.locateFile or opts.wasmBinary say where the wasm is.

  python3 tools/vendor_harfbuzz.py            fetch the pinned version from npm, check its integrity, write the files
"""
import base64, hashlib, io, json, os, sys, tarfile, urllib.request

VERSION = "1.6.4"
INTEGRITY = "sha512-T/PyfhVt1gGR2Tkf5KJUj1DQFkVBXHw552lS1iLEEDhV1Lukb3eq1pk2ov85kgbT2YUiZtJBTak9w+M7YgzUEQ=="
URL = f"https://registry.npmjs.org/harfbuzzjs/-/harfbuzzjs-{VERSION}.tgz"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "vendor", "harfbuzz")


def main():
    raw = urllib.request.urlopen(URL, timeout=60).read()
    got = "sha512-" + base64.b64encode(hashlib.sha512(raw).digest()).decode()
    if got != INTEGRITY:
        sys.exit(f"integrity mismatch: {got}")
    tf = tarfile.open(fileobj=io.BytesIO(raw))
    rd = lambda n: tf.extractfile(f"package/{n}").read()
    loader = rd("dist/harfbuzz.js").decode()
    index = rd("dist/index.mjs").decode()
    assert loader.rstrip().endswith("export default createHarfBuzz;"), "loader tail changed"
    loader = loader.rstrip()[: -len("export default createHarfBuzz;")].replace("import.meta.url", "__hbBase")
    lines = index.split("\n")
    assert lines[0].startswith("import createHarfBuzz"), "index head changed"
    body = [l for l in lines[1:] if not l.startswith("export {")]
    exports = [l for l in lines if l.startswith("export {")][0]
    names = exports[len("export {"): exports.rindex("}")].strip()
    body = "\n".join(body)
    assert "init(await createHarfBuzz());" in body, "index init changed"
    body = body.replace("init(await createHarfBuzz());", "init(await createHarfBuzz(opts || {}));")
    out = (f"/* harfbuzzjs {VERSION} (MIT, Copyright (c) 2019-2026 The harfbuzzjs project authors; see LICENSE), wrapped as a plain script\n"
           f"   by tools/vendor_harfbuzz.py: window.HBLoad(opts) resolves to the module's exports. Do not edit by hand. */\n"
           "(function (root) {\n\"use strict\";\n"
           "const __hbBase = (root.document && root.document.currentScript && root.document.currentScript.src) || (root.location && root.location.href) || \"\";\n"
           + loader + "\n"
           "let __hb = null;\n"
           "root.HBLoad = function (opts) { return __hb || (__hb = (async () => {\n"
           + body + "\n"
           f"return {{ {names} }};\n"
           "})()); };\n"
           "})(typeof window !== \"undefined\" ? window : globalThis);\n")
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, "hb.js"), "w").write(out)
    open(os.path.join(OUT, "harfbuzz.wasm"), "wb").write(rd("dist/harfbuzz.wasm"))
    open(os.path.join(OUT, "LICENSE"), "wb").write(rd("LICENSE"))
    json.dump({"package": "harfbuzzjs", "version": VERSION, "integrity": INTEGRITY, "source": URL}, open(os.path.join(OUT, "VERSION.json"), "w"), indent=1)
    print(f"vendor/harfbuzz: hb.js {len(out) // 1024} KB, harfbuzz.wasm {len(rd('dist/harfbuzz.wasm')) // 1024} KB")


if __name__ == "__main__":
    main()
