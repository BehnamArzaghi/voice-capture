"""Browser test harness: serves the repo locally, fakes the Google Drive API with local files, and drives Chrome (Playwright).

By default it uses the synthetic recording from fixture.py. To try a real recording instead, set CAPS (captions JSON),
AUDIO (its audio) and AID (its Drive id); real data stays outside the repo.
"""
import functools, http.server, json, os, socketserver, sys, threading
from urllib.parse import parse_qs, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(REPO, "tools")); sys.path.insert(0, HERE)
import fixture, vc  # noqa: E402

FX = fixture.make()
CAPS = os.environ.get("CAPS", FX["captions"])
AUDIO = os.environ.get("AUDIO", FX["audio"])
AID = os.environ.get("AID", FX["aid"])
GLOSSF = os.environ.get("GLOSS", FX["glossary"])
EDITS = os.environ.get("EDITS", "")
LIBJSON = os.environ.get("LIBJSON", "")  # optional Captions/library.json for the Library tests
OUT = os.path.join(HERE, "shots"); os.makedirs(OUT, exist_ok=True)
SAVES = []  # bodies of every write the page sends to "Drive"
GETS = []   # paths of every file the page downloads from "Drive"
CLEANCOPIES = True  # whether Drive has noise-reduced copies of the recording
DEEPCOPY = False    # whether there is also a deep copy (<id>.deep.m4a: recordings processed since Dec 2026)
CLEANDESC = True    # whether those copies carry the noise reading in their descriptions (else it comes from library.json)
BIG = None          # bytes of a large imported recording in a folder inside the inbox (the Library splits it into Parts)
PARTUPS = []        # metadata of every part the Library uploads
BIGNAME = "Imported memo.m4a"  # name of the large imported recording (BIG)
RANGES = []         # Range headers the Library sent for it
BIGEXTRA = False    # a second recording over the limit beside BIG (never downloaded)
CLEANPARTS = False  # whether the full copy is stored as byte parts (as a long recording's is), with an older incomplete set beside it
LISTENPARTS = False  # the plain listening copy stored as byte parts (<id>.m4a.p1of3 ...), as for a long recording
EXTRA = {}          # Drive id -> (local file, content type): more files to serve (Via Voce slide media)
ASSETS = []         # files listed in the "Via Voce assets" folder: [{"id", "name", "mimeType"}]
UPLOADS = []        # names of files the studio uploaded with Drive's resumable protocol
HISTFILES = {}      # Studio/history: the dated copies of the edits the studio writes (id -> {name, description, body})
REMOTE_AT = 0       # the `updatedAt` Drive reports for the edits file (another window's save, when later than this window's)
STUDIOLIST = []     # files the Library lists in the Studio folder, with their descriptions (edits summaries)
NAMES = ""          # path of a names.json (his own names for recordings) in the Studio folder
LOGFILES = {}       # LOG's files in Drive: id -> {"name", "folder": "LOGF" | "LOGIMP", "body": dict}; the page's own writes land here too
# the Library's recordings: (id, captions title or None = not processed yet, duration, put the summary in the description?)
LIB = [(AID, json.load(open(CAPS)).get("title"), round(json.load(open(CAPS))["duration"]), True),
       ("LIBONLY000000000000000000000000", "Summary only in library.json", 300, False),
       ("NEWREC", None, 95, False)]


def serve(port=0):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=REPO)
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    s = socketserver.ThreadingTCPServer(("127.0.0.1", port), h); s.daemon_threads = True  # port 0 = any free port
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{s.server_address[1]}"


async def drive(route):
    u, m = route.request.url, route.request.method
    if "fonts.g" in u: return await route.abort()
    if m != "GET":
        raw = route.request.post_data_buffer or b""
        if "uploadType=resumable" in u and m == "POST":  # a resumable upload starts: hand back an address for the bytes
            UPLOADS.append(json.loads(raw.decode() or "{}").get("name"))
            return await route.fulfill(status=200, headers={"Location": "https://www.googleapis.com/upload/drive/v3/files?upload_id=U%d" % len(UPLOADS), "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Location"}, body="")
        if "upload_id=" in u and m == "PUT":
            return await route.fulfill(json={"id": "UP" + u.split("upload_id=U")[1], "name": UPLOADS[-1]})
        if b"uploadType=multipart" in u.encode() and b'"partOf"' in raw[:4000]:  # a byte part from the Library
            head = raw[:4000].decode("utf-8", "replace"); meta = json.loads(head[head.index("{"):head.index("\r\n--")])
            body = raw[raw.index(b"\r\n\r\n", raw.index(b"Content-Type", head.index("\r\n--"))) + 4:raw.rindex(b"\r\n--")]
            PARTUPS.append(dict(meta, size=len(body), body=body))
            return await route.fulfill(json={"id": f"P{len(PARTUPS)}"})
        txt = raw.decode("utf-8", "replace")
        if '"ev"' in txt and '"log.' in txt or "/files/LOG" in u:  # one of LOG's own files: kept, so a reload reads it back
            parts = [x for x in txt.split("\r\n\r\n")[1:]]
            meta = json.loads(parts[0].split("\r\n--")[0]) if parts else {}
            body = json.loads(parts[1].split("\r\n--")[0]) if len(parts) > 1 else {}
            fid = u.split("/files/")[1].split("?")[0] if "/files/LOG" in u else "LOG%d" % (len(LOGFILES) + 1)
            f = LOGFILES.setdefault(fid, {"name": meta.get("name", ""), "folder": "LOGF"}); f["body"] = body; f["mt"] = "2026-01-01T00:00:%02dZ" % (len(SAVES) % 60)
            SAVES.append(txt)
            return await route.fulfill(json={"id": fid, "modifiedTime": f["mt"]})
        if m == "DELETE":
            HISTFILES.pop(u.split("/files/")[1].split("?")[0], None); return await route.fulfill(status=204, body="")
        if '"HIST"' in txt[:3000] and "uploadType=multipart" in u:  # a dated copy of the edits
            parts = txt.split("\r\n\r\n")[1:]; meta = json.loads(parts[0].split("\r\n--")[0]); body = json.loads(parts[1].rsplit("\r\n--", 1)[0])
            fid = "H%d" % (len(HISTFILES) + 1); HISTFILES[fid] = {"name": meta.get("name", ""), "description": meta.get("description", ""), "body": body}
            return await route.fulfill(json={"id": fid, "modifiedTime": "2026-01-01T00:00:00Z"})
        SAVES.append(txt)  # uploads may be binary (thumbnail PNG)
        return await route.fulfill(json={"id": "SAVED", "modifiedTime": "2026-01-01T00:00:00Z"})
    p = urlparse(u); q = parse_qs(p.query).get("q", [""])[0]
    files = lambda fs: route.fulfill(json={"files": fs})
    if p.path.endswith("/files"):
        if "name = 'LOG'" in q: return await files([{"id": "LOGF", "name": "LOG"}])
        if "name = 'LOG import'" in q: return await files([{"id": "LOGIMP", "name": "LOG import"}] if any(f["folder"] == "LOGIMP" for f in LOGFILES.values()) else [])
        for fold in ("LOGF", "LOGIMP"):
            if f"'{fold}' in parents" in q:
                return await files([{"id": i, "name": f["name"], "modifiedTime": f.get("mt", "2026-01-01T00:00:00Z")} for i, f in LOGFILES.items() if f["folder"] == fold])
        if "mimeType = 'application/vnd.google-apps.folder'" in q and q.startswith("'") and "name =" not in q:
            return await files([{"id": "CAPS", "name": "Captions"}, {"id": "BIGFOLDER", "name": "Over 10 MB"}])
        if "name = 'Parts'" in q: return await files([{"id": "PARTS", "name": "Parts"}] if BIG else [])
        if "'PARTS' in parents" in q:
            return await files([{"id": f"P{i}", "name": x["name"], "appProperties": x["appProperties"]} for i, x in enumerate(PARTUPS)])
        if "name = 'Captions'" in q: return await files([{"id": "CAPS", "name": "Captions"}])
        if "name = 'Studio'" in q: return await files([{"id": "STUDIO", "name": "Studio"}])
        if "name = 'history'" in q: return await files([{"id": "HIST", "name": "history"}])
        if "'HIST' in parents" in q: return await files([{"id": i, "name": f["name"], "description": f["description"]} for i, f in HISTFILES.items()])
        if "name = 'media'" in q: return await files([{"id": "VVMEDIA", "name": "media"}])
        if "name = 'Via Voce assets'" in q: return await files([{"id": "VVASSETS", "name": "Via Voce assets"}])
        if "'VVASSETS' in parents" in q: return await files(ASSETS)
        if "'VVMEDIA' in parents" in q: return await files([])
        if ".captions.json" in q: return await files([{"id": "CAPFILE", "name": AID + ".captions.json"}])
        if "name = 'library.json'" in q: return await files([{"id": "LIBJSON", "name": "library.json"}] if LIBJSON else [])
        if "glossary.json" in q: return await files([{"id": "GLOSS", "name": "glossary.json"}] if os.path.exists(GLOSSF) else [])
        if "'STUDIO' in parents" in q and "name =" not in q: return await files(STUDIOLIST + ([{"id": "NAMES", "name": "names.json"}] if NAMES else []))
        if "name = 'names.json'" in q: return await files([{"id": "NAMES", "name": "names.json"}] if NAMES else [])
        if ".edits.json" in q: return await files([{"id": "EDITS", "name": AID + ".edits.json"}] if EDITS else [])
        if ".full.m4a" in q:  # noise-reduced copies (the fixture's tone stands in for them)
            desc = lambda lv: json.dumps({"snr": 3.2, "rec": "full", "level": lv}) if CLEANDESC else ""
            full = ([{"id": f"PART{i}", "name": f"{AID}.full.m4a.p{i}of3", "description": desc("full")} for i in (2, 1, 3)]
                    + [{"id": "OLDPART", "name": f"{AID}.full.m4a.p1of2", "description": desc("full")}]) if CLEANPARTS \
                else [{"id": "CLEANFULL", "name": AID + ".full.m4a", "description": desc("full")}]
            lp = [{"id": f"LPART{i}", "name": f"{AID}.m4a.p{i}of3"} for i in (3, 1, 2)] if LISTENPARTS else []
            return await files((full + [{"id": "CLEANLIGHT", "name": AID + ".light.m4a", "description": desc("light")}] if CLEANCOPIES else [])
                               + ([{"id": "CLEANDEEP", "name": AID + ".deep.m4a", "description": desc("deep")}] if CLEANCOPIES and DEEPCOPY else []) + lp)
        if "mimeType contains 'audio/'" in q:
            big = [{"id": "BIGREC", "name": BIGNAME, "createdTime": "2026-01-02T16:07:00Z", "size": str(len(BIG))}] \
                if BIG and "'BIGFOLDER' in parents" in q else []
            if big and BIGEXTRA: big.append({"id": "BIGREC2", "name": "Another long one.m4a", "createdTime": "2026-01-03T10:00:00Z", "size": str(len(BIG))})
            return await files(big + [{"id": i, "name": (t or "2026-01-01 Walk") + ".m4a", "createdTime": f"2026-01-01T{16 - n}:07:00Z",
                                       "appProperties": {"durationSec": str(d)}} for n, (i, t, d, _) in enumerate(LIB)])
        if "'CAPS' in parents" in q:
            fs = [{"id": "c" + i, "name": i + ".captions.json", "description": json.dumps({"rev": 1, "title": t, "duration": d}) if desc else ""}
                  for i, t, d, desc in LIB if t]
            if LIBJSON: fs.append({"id": "LIBJSON", "name": "library.json"})
            return await files(fs)
        return await files([])
    GETS.append(p.path)
    if "fields=description" in p.query and (p.path.endswith("/SAVED") or p.path.endswith("/EDITS")):
        return await route.fulfill(json={"description": json.dumps({"updatedAt": REMOTE_AT})})
    for fid, f in list(HISTFILES.items()):
        if p.path.endswith("/" + fid): return await route.fulfill(json=f["body"])
    if BIG and p.path.endswith("/BIGREC"):
        rg = route.request.headers.get("range")
        if rg:  # bytes=a-b, inclusive
            RANGES.append(rg); a, b = (int(x) for x in rg.split("=")[1].split("-"))
            return await route.fulfill(status=206, body=BIG[a:b + 1], content_type="application/octet-stream",
                                       headers={"Content-Range": f"bytes {a}-{min(b, len(BIG) - 1)}/{len(BIG)}"})
        return await route.fulfill(body=BIG, content_type="audio/x-m4a")
    if "/PART" in p.path or "/LPART" in p.path:  # byte thirds of the fixture audio
        data = open(AUDIO, "rb").read(); n = -(-len(data) // 3); i = int(p.path[-1]) - 1
        return await route.fulfill(body=data[i * n:(i + 1) * n], content_type="application/octet-stream")
    for fid, f in LOGFILES.items():
        if p.path.endswith("/" + fid): return await route.fulfill(json=f["body"])
    for fid, (path, typ) in EXTRA.items():
        if p.path.endswith("/" + fid): return await route.fulfill(path=path, content_type=typ)
    for key, path, typ in (("/CAPFILE", CAPS, "application/json"), ("/GLOSS", GLOSSF, "application/json"), ("/EDITS", EDITS, "application/json"),
                           ("/LIBJSON", LIBJSON, "application/json"), ("/NAMES", NAMES, "application/json"), ("/" + AID, AUDIO, "audio/mp4"),
                           ("/CLEANFULL", AUDIO, "audio/mp4"), ("/CLEANLIGHT", AUDIO, "audio/mp4"), ("/CLEANDEEP", AUDIO, "audio/mp4")):
        if path and p.path.endswith(key): return await route.fulfill(path=path, content_type=typ)
    return await route.fulfill(status=404, json={"error": {"message": "not found"}})


async def font_file(route):
    """glyphs.js reads font files from github.com/google/fonts; the tests serve the renderer's local copies (vc.py setup)."""
    from urllib.parse import unquote
    f = os.path.join(vc.FONT_DIR, unquote(route.request.url.split("?")[0].rsplit("/", 1)[-1]))
    if os.path.exists(f): return await route.fulfill(path=f, content_type="font/ttf", headers={"Access-Control-Allow-Origin": "*"})
    return await route.fulfill(status=404, body="")


INIT = """(() => { const S=(k,v)=>localStorage.setItem('vc.'+k, JSON.stringify(v));
S('token',{value:'x',exp:Date.now()+3.6e6}); S('scopes','https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly');
S('folderId','INBOX'); S('folderFor','Voice Notes Inbox'); S('folderName','Voice Notes Inbox'); S('email','test@example.com');
S('sub.Studio','STUDIO'); S('sub.Studio.parent','INBOX'); })();"""


async def page(p, w, h, mobile=False):
    b = await p.chromium.launch(executable_path=vc.chrome_path(), args=["--autoplay-policy=no-user-gesture-required"])
    ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1, has_touch=mobile, is_mobile=mobile)
    await ctx.add_init_script(INIT)
    for pat in ("https://www.googleapis.com/**", "https://fonts.googleapis.com/**", "https://fonts.gstatic.com/**"):
        await ctx.route(pat, drive)
    await ctx.route("https://raw.githubusercontent.com/google/fonts/**", font_file)
    # outside services the studio reaches for (Freesound's previews, YouTube's player): empty answers, so nothing waits on the network
    for pat in ("https://cdn.freesound.org/**", "https://www.youtube-nocookie.com/**"):
        await ctx.route(pat, lambda route: route.fulfill(status=404, body="", headers={"Access-Control-Allow-Origin": "*"}) if "freesound" in route.request.url else route.fulfill(status=200, content_type="text/html", body="<!doctype html><title>player</title>"))
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "404" not in m.text else None)
    return b, pg, errs


class Check:
    """Collects pass/fail lines; the runner exits non-zero if anything failed."""
    def __init__(self): self.fails, self.n = [], 0
    def __call__(self, ok, what, got=None):
        self.n += 1
        print(("  ok   " if ok else "  FAIL ") + what + ("" if ok or got is None else f"  (got {got!r})"))
        if not ok: self.fails.append(what)
