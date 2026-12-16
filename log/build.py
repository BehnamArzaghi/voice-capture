"""Builds log/index.html, LOG's page inside the app's third tab, from log/src. Run after any change there:
    python3 log/build.py && python3 tools/bump.py"""
import pathlib
D = pathlib.Path(__file__).resolve().parent
S = D / "src"
head = (S / "a_head.html").read_text()
js = "\n".join((S / f).read_text() for f in ["b_core.js", "c_view.js", "d_px.js", "f_build.js", "h_lens.js", "g_mini.js", "e_play.js"])
# the app's sign-in and Drive helpers, one copy, from the folder above
out = (head + '<script src="../config.js"></script>\n<script src="../shared.js"></script>\n'
       + '<script>\n{\n"use strict";\n' + js + "\n}\n</script>\n</body>\n</html>\n")
(D / "index.html").write_text(out)
print(len(out), "bytes")
