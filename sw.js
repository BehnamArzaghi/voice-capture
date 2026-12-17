// App shell cache so the recorder opens without signal. Google requests are never touched.
const CACHE = "vc-shell-v72";
const SHELL = ["./", "index.html", "arzaghi.css", "arzaghi.js", "app.css", "ui.js", "app.js", "shared.js", "config.js", "studio.html", "engine.js", "viavoce.tokens.js", "viavoce.js", "glyphs.js", "sunset.js", "studio-stage.js", "transcript.js", "deck.js", "timeline.js", "timing.js", "sound.js", "track.js", "transcript.css", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.includes("/technically-speaking/")) return;   // the animated piece in its own folder: straight to the network (its audio needs range requests)
  // network first (so updates arrive), cached copy when offline
  e.respondWith(fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("./"))));
});
