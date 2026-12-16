"""Bump the app's version: the service worker's cache name and the ?v= on every local script and stylesheet in the pages,
so a phone that kept an older file (GitHub Pages lets browsers keep files for 10 minutes) fetches the new one at once.
Run after any change to a shipped file:  python3 tools/bump.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sw = open(os.path.join(ROOT, "sw.js")).read()
n = int(re.search(r'vc-shell-v(\d+)', sw).group(1)) + 1
open(os.path.join(ROOT, "sw.js"), "w").write(re.sub(r'vc-shell-v\d+', f"vc-shell-v{n}", sw))
for page in ("index.html", "studio.html", "log/index.html"):
    p = os.path.join(ROOT, page); s = open(p).read()
    s = re.sub(r'((?:src|href)="(?!https?:|//|#|data:)[^"?]+\.(?:js|css))(?:\?v=\d+)?"', rf'\1?v={n}"', s)
    s = re.sub(r'(log/index\.html)\?v=\d+', rf'\1?v={n}', s)
    open(p, "w").write(s)
print("version", n)
