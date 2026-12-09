/* Via Voce — the caption engine's Gen 2 stage. Loaded after engine.js and viavoce.tokens.js.

   A look with stage = 1 draws a programmable stage around the captions, in this order (bottom to top):
     z 0    ground, celestial hairlines and orbits
     z 10   peripheral apertures (optional, never behind slide text)
     z 20   the active slide: text card, image, embedded video, archival cards, speaker picture-in-picture
     z 30   chaotic-tetris shards pinning the slide's corners
     z 40   the caption plate: hard-edged, opaque, two lines, words in upcoming / active / spoken states
     z 999  fresco grain
   Every colour, idiom behaviour, layout box and polyomino comes from VVTokens (design/viavoce.json). Nothing here
   branches on a theme or idiom name. Geometry is seeded from (seed + slide id), so a re-render draws the same picture.

   The slide timeline ("deck") is P.deck (authored in the studio) or else data.deck (Claude's draft). A slide:
     { id, startMs, endMs, layout, kicker, title, body, note, part, captions: "on"|"quiet"|"off",
       cards: [{text, voice: display|body|label|pixel|interjection, tone: cream|vermilion|cobalt|soot}],
       media: {src, type: image|video, name, clip: none|poly-z|poly-l|poly-step|poly-cross, fit: cover|contain, loop, start},
       speaker: {same as media} }
   Media sources are resolved by the host: the studio (VV.media.resolve) and the renderer (VV.media.frames) each say
   how a src becomes pixels. A source that has not loaded draws as a labelled placeholder plate. */
(function (root) {
  const VC = root.VC, T = root.VVTokens;
  if (!VC || !T) return;
  const { clamp, mix, contrast, ease } = VC;
  const REF_W = 1920, REF_H = 1080;
  const LAYOUTS = Object.keys(T.layouts);

  // ---------- registry: caption palettes and the two looks
  const themeOf = (P) => T.themes[P.vvTheme] || T.themes[Object.keys(T.themes)[0]];
  const idiomOf = (P) => T.idioms[P.vvIdiom] || T.idioms[Object.keys(T.idioms)[0]];
  Object.entries(T.themes).forEach(([id, th]) => {
    VC.PALETTES[th.name] = { bg: th.ground, ink: th.ink, neutral: th.muted, accent: th.accentText, vv: id };
  });
  const LOOK = { stage: 1, font: T.fonts.body, size: T.type.stage[0], weight: 400, lineHeight: T.type.stage[1], maxLines: 2,
    unit: "word", entrance: "fade", enterMs: 180, after: "settle", ghost: 0, weightAmt: 0.35, sizeAmt: 0, lift: 0, tilt: 0,
    stretch: 0, attack: 0, trace: 0, emphasis: 0.35, semantic: 0, recede: 0.3, phrasing: "syntax", pauseBreak: 0.7, hold: 0.6, cards: 0 };
  VC.PRESETS["Via Voce"] = Object.assign({}, LOOK, { palette: "Nocturnal", vvTheme: "nocturnal-heresy", vvIdiom: "studio" });
  VC.PRESETS["Via Voce Riso"] = Object.assign({}, LOOK, { palette: "Parchment", vvTheme: "parchment-riso", vvIdiom: "studio" });

  // ---------- seeded randomness (Mulberry32 over an FNV-1a hash): the same seed always draws the same geometry
  function hash(s) { let h = 2166136261 >>> 0; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function rng(seed) {
    let a = hash(seed);
    const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.range = (a0, b0) => a0 + (b0 - a0) * f(); f.int = (a0, b0) => Math.floor(a0 + (b0 - a0 + 1) * f()); f.pick = (arr) => arr[Math.floor(f() * arr.length) % arr.length];
    f.sign = () => (f() < 0.5 ? -1 : 1);
    return f;
  }

  // ---------- contrast: lift (or deepen) a tone until it reads on its ground at the floor
  function floorTone(c, bg, floor) {
    if (!floor || contrast(c, bg) >= floor) return c;
    const toward = VC.lum(bg) < 0.3 ? "#FFFFFF" : "#000000";
    for (let k = 0.01; k <= 1; k += 0.01) { const x = mix(c, toward, k); if (contrast(x, bg) >= floor) return x; }
    return toward;
  }
  /* the decay steps on the plate, lifted to the floor; an older line never reads louder than a newer one */
  function decayTones(th, floor) {
    const d = th.decay.map((c) => floorTone(c, th.plate, floor));
    for (let k = 1; k < d.length; k++) if (contrast(d[k], th.plate) > contrast(d[k - 1], th.plate)) d[k] = d[k - 1];
    return d;
  }
  const upcomingTone = (th) => floorTone(mix(th.plate, th.muted, 0.55), th.plate, T.contrastFloor);  // the card's "muted at 55%", floored
  /* every reading pair the stage draws, with its ratio (the card's 4.5:1 contract) */
  function audit(P) {
    const th = themeOf(Object.assign({}, VC.DEFAULTS, P)), fl = +((P && P.decayFloor) != null ? P.decayFloor : T.contrastFloor);
    const rows = [["caption ink on plate", th.plateInk, th.plate], ["muted on ground", th.muted, th.ground], ["accent text on ground", th.accentText, th.ground],
      ["text on field", th.onField, th.field], ["ink on surface", th.ink, th.surface], ["active pill", th.onPill, th.pill], ["tag chip", th.onField, th.field], ["accent italic on plate", th.accentText, th.plate],
      ["upcoming (muted 55%) on plate", upcomingTone(th), th.plate]];
    decayTones(th, fl).forEach((d, i) => rows.push([`decay ${i + 1} on plate${fl ? " (floored)" : ""}`, d, th.plate]));
    return rows.map(([what, a, b]) => ({ what, fg: a, bg: b, ratio: Math.round(contrast(a, b) * 100) / 100, ok: contrast(a, b) >= T.contrastFloor }));
  }

  // ---------- geometry: layout boxes are drawn on a 1920x1080 reference; other formats place that stage and give captions room
  function geometry(W, H, S) {
    if (Math.abs(W / H - REF_W / REF_H) < 0.01) { const u = W / REF_W; return { u, ox: 0, oy: 0, sh: H, vertical: false, R: (r) => r && ({ x0: r.x0 * u, x1: r.x1 * u, y0: r.y0 * u, y1: r.y1 * u }) }; }
    const u = W / REF_W, sh = REF_H * u, capH = S * 1.28 * 2 + 64 * (Math.min(W, H) / 1080);
    const oy = Math.max(0, (H - sh - capH - 0.05 * H) / 2);
    const R = (r) => r && ({ x0: r.x0 * u, x1: r.x1 * u, y0: r.y0 * u + oy, y1: r.y1 * u + oy });
    const cap = { x0: W * 0.05, x1: W * 0.95, y0: oy + sh + 0.03 * H, y1: oy + sh + 0.03 * H + capH };
    return { u, ox: 0, oy, sh, vertical: true, R, cap };
  }

  // ---------- slides
  const msOr = (v, s) => (v != null && isFinite(+v) ? +v / 1000 : s);
  function normDeck(deck, duration) {
    const out = (Array.isArray(deck) ? deck : []).filter((x) => x && typeof x === "object").map((x, i) => ({
      id: String(x.id || "s" + String(i + 1).padStart(2, "0")), s: msOr(x.startMs, +x.s || 0), e: msOr(x.endMs, x.e != null ? +x.e : null),
      layout: LAYOUTS.includes(x.layout) ? x.layout : "split-aperture", kicker: x.kicker || (x.left && x.left.kicker) || "",
      title: x.title || (x.left && x.left.title) || "", body: x.body || (x.left && x.left.body) || "", note: x.note || x.etymologyNote || (x.left && x.left.etymologyNote) || "",
      part: x.part || "", captions: x.captions || "on", cards: Array.isArray(x.cards) ? x.cards.filter((c) => c && c.text) : [],
      media: x.media && x.media.src ? x.media : null, speaker: x.speaker && x.speaker.src ? x.speaker : null, peripheral: Array.isArray(x.peripheral) ? x.peripheral : [] }))
      .sort((a, b) => a.s - b.s);
    out.forEach((sl, i) => { const nx = out[i + 1]; const lim = nx ? nx.s : duration || sl.s + 10; if (sl.e == null || sl.e > lim || sl.e <= sl.s) sl.e = lim; });
    return out.filter((sl) => sl.e > sl.s);
  }

  // text: wrap words to a width with the host's measure; shrink a block until it fits its height
  function wrapM(measure, text, fam, style, size, maxW, spacing) {
    const lines = []; let line = "";
    const wd = (s) => measure(s, fam, style, size) + (spacing || 0) * s.length;
    for (const para of String(text || "").split(/\n/)) {
      line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) { const tryL = line ? line + " " + word : word; if (line && wd(tryL) > maxW) { lines.push(line); line = word; } else line = tryL; }
      if (line) lines.push(line);
    }
    return lines;
  }
  function textCard(sl, rect, u, measure, th, opt) {
    // kicker (pixel stamp), title (display), body (mono), note (typewriter); the title shrinks to fit (84 -> 52), then the body
    const F = T.fonts, pad = 40 * u, w = rect.x1 - rect.x0 - 2 * pad, h = rect.y1 - rect.y0 - 2 * pad;
    const big = opt && opt.slate;
    let ts = (big ? T.type.slate[0] : 76) * u, bs = T.type.body[0] * u;
    for (let it = 0; it < 24; it++) {
      const blocks = [];
      const ks = (big ? 30 : T.type.label[0]) * u;  // a chapter's [PART 02] is a stamp; a slide's kicker is a label
      if (sl.kicker || (big && sl.part)) blocks.push({ fam: F.pixel, style: "400", size: ks, lh: 1.3, color: th.accentText, sp: 0.08 * ks, upper: true,
        lines: wrapM(measure, String(big && sl.part ? `[${sl.part}]` : sl.kicker).toUpperCase(), F.pixel, "400", ks, w, 0.08 * ks), gap: 18 * u });
      if (sl.title) blocks.push({ fam: F.display, style: "400", size: ts, lh: T.type.display[1], color: th.ink, lines: wrapM(measure, sl.title, F.display, "400", ts, w), gap: 22 * u, rule: big });
      if (sl.body) blocks.push({ fam: F.body, style: "400", size: bs, lh: T.type.body[1], color: th.ink, lines: wrapM(measure, sl.body, F.body, "400", bs, Math.min(w, 52 * bs * 0.6)), gap: 18 * u });
      if (sl.note) blocks.push({ fam: F.label, style: "400", size: T.type.label[0] * 1.15 * u, lh: 1.35, color: th.muted, lines: wrapM(measure, sl.note, F.label, "400", T.type.label[0] * 1.15 * u, w), gap: 0 });
      const tot = blocks.reduce((a, b) => a + b.lines.length * b.size * b.lh + b.gap, 0);
      if (tot <= h || it === 23) { return { blocks, h: tot, pad }; }
      if (ts > 52 * u) ts *= 0.93; else bs = Math.max(18 * u, bs * 0.94);
    }
  }
  function cardsFor(sl) {
    if (sl.cards.length) return sl.cards.slice(0, 4);
    const c = [];
    if (sl.title) c.push({ text: sl.title, voice: "display", tone: "cream" });
    if (sl.body) c.push({ text: sl.body, voice: "body", tone: "soot" });
    if (sl.note) c.push({ text: sl.note, voice: "label", tone: "cobalt" });
    if (sl.kicker) c.push({ text: sl.kicker, voice: "pixel", tone: "vermilion" });
    return c.slice(0, 4);
  }
  const VOICE = { display: ["display", 46, 1.08], body: ["body", 25, 1.4], label: ["label", 26, 1.32], pixel: ["pixel", 22, 1.3], interjection: ["interjection", 40, 1.15] };
  function deckCards(sl, rect, u, measure, th, R) {
    const cards = cardsFor(sl), n = cards.length; if (!n) return [];
    const cols = n, cw = Math.min(620 * u, ((rect.x1 - rect.x0) / cols) * 0.9), out = [];
    const tones = Object.keys(th.cardTones), lifts = [th.lift, th.field, th.accent];
    const [tmin, tmax] = idiomTilt(R.idiom);
    cards.forEach((c, i) => {
      const [role, size0, lh] = VOICE[c.voice] || VOICE.body, fam = T.fonts[role] || T.fonts.body, size = size0 * u;
      const pad = 26 * u, txt = role === "pixel" ? String(c.text).toUpperCase() : String(c.text);
      const lines = wrapM(measure, txt, fam, "400", size, cw - 2 * pad).slice(0, 9);
      const ch = lines.length * size * lh + 2 * pad;
      const slot = (rect.x1 - rect.x0) / cols, cx = rect.x0 + slot * (i + 0.5) + R.range(-0.08, 0.08) * slot;
      const top = rect.y0 + R.range(0.02, 0.4) * Math.max(0, rect.y1 - rect.y0 - ch);
      const tone = th.cardTones[c.tone] ? c.tone : tones[i % tones.length];
      out.push({ x: clamp(cx - cw / 2, rect.x0, rect.x1 - cw), y: top, w: cw, h: ch, pad, fam, size, lh, lines, sp: role === "pixel" ? 0.06 * size : 0,
        bg: th.cardTones[tone][0], fg: th.cardTones[tone][1], lift: lifts[i % lifts.length], rot: R.sign() * R.range(tmin, tmax), k: i });
    });
    return out;
  }
  const idiomTilt = (id) => id.deckTiltDeg || [1.5, 2.5];

  // chaotic-tetris: 3-6 interlocking blocks grown outward from a frame corner; every block shares an edge with one before it
  function tetris(R, corner, cell, nMin, nMax, colors, W, H) {
    const n = R.int(nMin, nMax), occ = new Set(), blocks = [], key = (x, y) => x + "," + y;
    const fits = (b) => { for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) if (occ.has(key(b.x + i, b.y + j))) return false; return true; };
    const put = (b) => { for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) occ.add(key(b.x + i, b.y + j)); blocks.push(b); };
    put({ x: -1, y: -1, w: R.int(2, 3), h: R.int(1, 2) });  // the first block straddles the corner
    for (let tries = 0; blocks.length < n && tries < 80; tries++) {
      const p = R.pick(blocks), side = R.int(0, 3), w = R.int(1, 3), h = R.int(1, 2);
      const b = side === 0 ? { x: p.x + p.w, y: p.y + R.int(-h + 1, p.h - 1), w, h } : side === 1 ? { x: p.x - w, y: p.y + R.int(-h + 1, p.h - 1), w, h }
        : side === 2 ? { x: p.x + R.int(-w + 1, p.w - 1), y: p.y + p.h, w, h } : { x: p.x + R.int(-w + 1, p.w - 1), y: p.y - h, w, h };
      // keep the cluster on the outside of the frame: it pins the corner rather than covering the content
      if (b.x >= 1 && b.y >= 1) continue;
      if (fits(b)) put(b);
    }
    let last = null;
    return blocks.map((b, k) => {
      let color = R.pick(colors); if (color === last) color = colors[(colors.indexOf(color) + 1) % colors.length]; last = color;
      // cluster cells grow away from the frame (corner.dx/dy = -1 left/up, +1 right/down)
      let x0 = corner.x + (corner.dx > 0 ? b.x * cell : -(b.x + b.w) * cell), y0 = corner.y + (corner.dy > 0 ? b.y * cell : -(b.y + b.h) * cell);
      let x1 = x0 + b.w * cell, y1 = y0 + b.h * cell;
      // snap: a block within half a cell of the canvas edge sits flush on it (no sliver, no sub-pixel gap)
      if (x0 < cell / 2) x0 = 0; if (y0 < cell / 2) y0 = 0; if (W - x1 < cell / 2) x1 = W; if (H - y1 < cell / 2) y1 = H;
      return { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0), color, k };
    }).filter((b) => b.w > 2 && b.h > 2 && b.x < W && b.y < H && b.x + b.w > 0 && b.y + b.h > 0);
  }

  // ---------- build: everything that does not change from frame to frame
  function build(scene, data, P, measure) {
    const th = themeOf(P), id = idiomOf(P), W = scene.W, H = scene.H;
    const G = geometry(W, H, scene.S), u = G.u;
    const seed = String(P.vvSeed || data.audioId || data.title || "via-voce");
    const slides = normDeck(+P.deckOn ? (Array.isArray(P.deck) ? P.deck : data.deck) : null, data.duration);
    const cell = Math.round(id.cellPx * u);
    const spots = th.spots.filter((c) => c !== th.ground);
    const subs = {};
    // caption scenes: one per plate box (layouts share them when the box is the same)
    const capBox = (layout, quiet) => {
      const L = T.layouts[layout] || T.layouts.voice;
      let r = G.vertical ? G.cap : G.R(L.captions);
      if (G.vertical && layout === "voice") { const h = G.cap.y1 - G.cap.y0; r = { x0: G.cap.x0, x1: G.cap.x1, y0: H / 2 - h / 2, y1: H / 2 + h / 2 }; }
      const big = !G.vertical && L.stage ? L.stage / T.type.stage[0] : 1, k = quiet ? 0.72 : big;
      const pv = 18 * u * Math.max(1, k), ph = 32 * u, size = P.size * k;
      const key = [r.x0, r.x1, r.y0, r.y1, size, quiet ? 1 : 0].map((v) => Math.round(+v)).join(":");
      if (!subs[key]) {
        const Q = Object.assign({}, P, { stage: 0, region: { x0: r.x0 + ph, x1: r.x1 - ph, y0: r.y0 + pv, y1: r.y1 - pv }, anchor: "bottom", placement: "block",
          maxLines: quiet ? 1 : Math.max(1, Math.min(4, +P.maxLines || 2)), size, align: layout === "full-stage-media" || layout === "voice" || layout === "chapter-slate" ? "center" : "left",
          palObj: { bg: th.plate, ink: th.plateInk, neutral: th.muted, accent: th.accentText }, accentFont: T.fonts.display, accentColor: th.accentText, tagFont: T.fonts.pixel,
          font: P.vvVoice === "display" ? T.fonts.display : P.font, ghost: P.upcoming === "muted" ? 1 : 0,
          entrance: P.entrance === "fade" || P.entrance === "instant" ? (id.entrance === "instant" ? "instant" : P.entrance) : P.entrance, enterMs: P.enterMs });
        const sub = VC.buildScene(data, Q, measure);
        sub.plate = r; sub.strike = th.strike; sub.th = th; sub.id = id; sub.quiet = !!quiet;
        sub.muted = upcomingTone(th);
        sub.decay = decayTones(th, +P.decayFloor || 0);
        sub.fx = wordFx(sub, P);
        subs[key] = sub;
      }
      return subs[key];
    };
    const built = slides.map((sl) => {
      const R = rng(seed + "|" + sl.id), L = T.layouts[sl.layout];
      const b = { sl, R, L, tilt: R.sign() * R.range(0, id.plateTiltMaxDeg), tetris: [], hair: [], orbits: [] };
      const fr = G.R(L.media || L.text || L.deck);
      b.media = G.R(L.media); b.text = G.R(L.text); b.deck = G.R(L.deck); b.speaker = G.R(L.speaker);
      if (sl.layout === "speaker-plus-deck" && sl.media && (sl.title || sl.kicker)) b.tab = true;
      if (sl.layout === "split-aperture" || sl.layout === "speaker-plus-deck" || sl.layout === "chapter-slate") {
        // speaker + deck with media: the text becomes a tab over the media's top-left corner
        if (b.tab) b.tabBox = { x0: b.media.x0 - 24 * u, x1: b.media.x0 + Math.min(720 * u, (b.media.x1 - b.media.x0) * 0.62), y0: b.media.y0 - 24 * u, y1: b.media.y0 + (b.media.y1 - b.media.y0) * 0.6 };
        const box = b.tab ? b.tabBox : b.text;
        if (box && (sl.title || sl.body || sl.kicker || sl.note || sl.part)) b.card = textCard(sl, box, u, measure, th, { slate: sl.layout === "chapter-slate" });
      }
      if (sl.layout === "contra-vocal-deck") b.cards = deckCards(sl, b.deck, u, measure, th, Object.assign(R, { idiom: id }));
      // tetris: 3-5 shards at two opposite corners of the main frame (full stage: of the canvas)
      const frame = sl.layout === "full-stage-media" ? { x0: 0, x1: W, y0: G.oy, y1: G.oy + G.sh } : sl.layout === "speaker-plus-deck" ? b.speaker : sl.layout === "contra-vocal-deck" ? b.deck : (b.media || fr);
      const diag = R() < 0.5;
      const corners = diag ? [{ x: frame.x0, y: frame.y0, dx: -1, dy: -1 }, { x: frame.x1, y: frame.y1, dx: 1, dy: 1 }] : [{ x: frame.x1, y: frame.y0, dx: 1, dy: -1 }, { x: frame.x0, y: frame.y1, dx: -1, dy: 1 }];
      if (sl.layout === "full-stage-media") corners.forEach((c) => { c.dx = -c.dx; c.dy = -c.dy; });  // inward from the canvas corners
      corners.forEach((c, j) => tetris(R, c, cell, 3, j ? 4 : 5, spots, W, H).forEach((bl) => b.tetris.push(Object.assign(bl, { k: b.tetris.length, alpha: R.range(th.spotOpacity[0], th.spotOpacity[1]) }))));
      if (sl.layout === "speaker-plus-deck" && b.media && sl.media) tetris(R, { x: b.media.x1, y: b.media.y0, dx: 1, dy: -1 }, cell, 2, 3, spots, W, H).forEach((bl) => b.tetris.push(Object.assign(bl, { k: b.tetris.length, alpha: th.spotOpacity[1] })));
      if (+P.hairlines) {
        const ys = [frame.y0 + R.range(0.12, 0.3) * (frame.y1 - frame.y0), frame.y1 - R.range(0.1, 0.24) * (frame.y1 - frame.y0)];
        b.hair = ys.slice(0, R() < 0.5 ? 1 : 2).map((y, k) => ({ y: Math.round(y), color: th.hairlines[k % th.hairlines.length], w: Math.max(1.5, 2 * u) }));
        for (let k = 0; k < id.orbits; k++) b.orbits.push({ cx: W * R.range(0.74, 0.9), cy: G.oy + G.sh * R.range(0.1, 0.26), rx: R.range(110, 260) * u, ry: R.range(80, 220) * u, rot: R.range(-0.5, 0.5),
          color: th.hairlines[(k + 1) % th.hairlines.length], alpha: R.range(0.45, 0.7), dash: k % 2 ? [6 * u, 6 * u] : [] });
      }
      b.cap = sl.captions === "off" ? null : capBox(sl.layout, sl.captions === "quiet" || sl.layout === "chapter-slate");
      return b;
    });
    // between slides (and with no deck): the voice layout — a centred plate, hairlines and a tetris signature
    const R0 = rng(seed + "|voice"), vf = G.R(T.layouts.voice.captions);
    const voice = { sl: null, R: R0, tetris: [], hair: [], orbits: [], cap: capBox("voice", false) };
    const vb = voice.cap.plate;
    [{ x: vb.x1, y: vb.y0, dx: 1, dy: -1 }, { x: vb.x0, y: vb.y1, dx: -1, dy: 1 }].forEach((c, j) => tetris(R0, c, cell, 3, 4 - j, spots, W, H).forEach((bl) => voice.tetris.push(Object.assign(bl, { k: voice.tetris.length, alpha: th.spotOpacity[1] }))));
    if (+P.hairlines) {
      voice.hair = [{ y: Math.round(vb.y0 - 44 * u), color: th.hairlines[0], w: Math.max(1.5, 2 * u) }, { y: Math.round(vb.y1 + 44 * u), color: th.hairlines[1], w: Math.max(1.5, 2 * u) }];
      for (let k = 0; k < id.orbits; k++) voice.orbits.push({ cx: W * R0.range(0.76, 0.88), cy: G.oy + G.sh * R0.range(0.14, 0.24), rx: R0.range(120, 240) * u, ry: R0.range(90, 200) * u, rot: R0.range(-0.4, 0.4),
        color: th.hairlines[(k + 1) % th.hairlines.length], alpha: R0.range(0.45, 0.7), dash: k % 2 ? [6 * u, 6 * u] : [] });
    }
    void vf;
    return { th, id, G, u, W, H, seed, slides: built, voice, subs, grain: +P.grain, P, cell };
  }

  // ---------- caption words: upcoming / active / spoken, plus tags (idiom says how the active word shows)
  function wordFx(sub, P) {
    const th = sub.th, id = sub.id, words = sub.words;
    let lastT = -1, lastW = null;
    const activeAt = (t) => {
      if (t === lastT) return lastW;
      const k = VC.findLast(words, t, "s"), w = words[k];
      lastT = t; lastW = w && t < Math.max(w.e + 0.15, w.s + 0.25) ? w : null; return lastW;
    };
    return (ctx, w, t, y0, fade) => {
      const S = sub.S, x = w.x, base = y0 + w.base;
      if (t < w.s) return P.upcoming === "muted" ? { color: sub.muted } : null;
      if (w.mark === "tag") {  // a tag stamps in the pixel face on a field chip
        ctx.save(); ctx.globalAlpha = fade; ctx.fillStyle = th.field; ctx.fillRect(x - 0.22 * S, base - 0.86 * S, w.width + 0.44 * S, 1.12 * S); ctx.restore();
        return { color: th.onField };
      }
      if (activeAt(t) !== w) return null;
      if (id.active === "pill") {
        ctx.save(); ctx.globalAlpha = fade; ctx.fillStyle = th.pill; ctx.fillRect(Math.round(x - 0.2 * S), Math.round(base - 0.86 * S), Math.round(w.width + 0.4 * S), Math.round(1.14 * S)); ctx.restore();
        return { color: th.onPill };
      }
      ctx.save(); ctx.globalAlpha = fade; ctx.fillStyle = th.accent; ctx.fillRect(Math.round(x), Math.round(base + 0.16 * S), Math.round(w.width), Math.max(2, Math.round(0.07 * S))); ctx.restore();
      return { color: th.plateInk };
    };
  }

  // ---------- media: hosts say how a source becomes pixels
  const media = {
    resolve: null,      // studio: async (m) => object URL (Drive), set by the page
    frames: null,       // renderer: { src: {kind: "image", url} | {kind: "frames", url: "…/%05d.jpg", fps, n} }
    els: {}, bitmaps: {}, onReady: null,
    key: (m) => String(m.src),
    get(m, tl) {
      const k = media.key(m);
      if (media.bitmaps[k]) return media.bitmaps[k];
      const el = media.els[k];
      if (!el) { media.load(m); return null; }
      if (el.tagName === "VIDEO") return el.readyState >= 2 ? el : null;
      return el.complete && el.naturalWidth ? el : null;
    },
    load(m) {
      const k = media.key(m);
      if (media.els[k] || typeof document === "undefined" || !media.resolve) return;
      const isV = (m.type || "").startsWith("video");
      const el = document.createElement(isV ? "video" : "img"); media.els[k] = el;
      if (isV) { el.muted = true; el.playsInline = true; el.loop = m.loop !== false; el.preload = "auto"; el.setAttribute("playsinline", ""); el.addEventListener("seeked", () => media.onReady && media.onReady()); el.addEventListener("loadeddata", () => media.onReady && media.onReady()); }
      else el.onload = () => media.onReady && media.onReady();
      Promise.resolve(media.resolve(m)).then((url) => { if (url) el.src = url; }).catch(() => {});
    },
    /* studio: keep the active slide's videos at the stage time (seek while paused, play along while playing) */
    tick(scene, t, playing) {
      const vv = scene && scene.vv; if (!vv) return;
      const b = activeSlide(vv, t), live = new Set();
      if (b) for (const m of [b.sl.media, b.sl.speaker]) {
        if (!m || !(m.type || "").startsWith("video")) continue;
        const el = media.els[media.key(m)]; if (!el) { media.load(m); continue; }
        live.add(el); if (!(el.duration > 0)) continue;
        let target = t - b.sl.s + (+m.start || 0); target = m.loop === false ? clamp(target, 0, el.duration - 0.05) : target % el.duration;
        if (!playing) { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - target) > 0.04) el.currentTime = target; }
        else { if (Math.abs(el.currentTime - target) > 0.25) el.currentTime = target; if (el.paused) el.play().catch(() => {}); }
      }
      Object.values(media.els).forEach((el) => { if (el.tagName === "VIDEO" && !live.has(el) && !el.paused) el.pause(); });
    },
  };
  /* renderer: load the pixels this frame needs before drawing it (images once, a video's frame for this time) */
  async function prepare(scene, t) {
    const vv = scene && scene.vv; if (!vv || !media.frames) return;
    const b = activeSlide(vv, t); if (!b) return;
    const need = [b.sl.media, b.sl.speaker].concat(b.sl.peripheral || []).filter(Boolean);
    for (const m of need) {
      const k = media.key(m), f = media.frames[k]; if (!f) continue;
      let url = f.url;
      if (f.kind === "frames") {
        let i = Math.floor((t - b.sl.s + (+m.start || 0)) * f.fps);
        i = m.loop === false ? clamp(i, 0, f.n - 1) : ((i % f.n) + f.n) % f.n;
        url = f.url.replace("%05d", String(i + 1).padStart(5, "0"));
        if (f.cur === url) continue;
      } else if (media.bitmaps[k]) continue;
      const img = new Image(); img.src = url;
      try { await img.decode(); } catch (e) { continue; }
      const prev = media.bitmaps[k]; media.bitmaps[k] = await createImageBitmap(img); f.cur = url;
      if (prev && prev.close && f.kind === "frames") prev.close();
    }
  }

  // ---------- drawing
  function activeSlide(vv, t) {
    const s = vv.slides; let lo = 0, hi = s.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m].sl.s <= t) { k = m; lo = m + 1; } else hi = m - 1; }
    return k >= 0 && t < s[k].sl.e ? s[k] : null;
  }
  function poly(ctx, name, r) {
    const pts = T.polyominoes[name]; if (!pts) { ctx.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); return; }
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    pts.forEach(([x, y], i) => { const px = Math.round(r.x0 + (x / 100) * w), py = Math.round(r.y0 + (y / 100) * h); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.closePath();
  }
  function rotAbout(ctx, r, deg) { if (!deg) return; const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2; ctx.translate(cx, cy); ctx.rotate((deg * Math.PI) / 180); ctx.translate(-cx, -cy); }
  function drawImageFit(ctx, img, r, fit) {
    const iw = img.videoWidth || img.naturalWidth || img.width, ih = img.videoHeight || img.naturalHeight || img.height; if (!iw || !ih) return;
    const w = r.x1 - r.x0, h = r.y1 - r.y0, k = fit === "contain" ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
    const dw = iw * k, dh = ih * k; ctx.drawImage(img, r.x0 + (w - dw) / 2, r.y0 + (h - dh) / 2, dw, dh);
  }
  function placeholder(ctx, vv, r, m) {
    const { th, u } = vv;
    ctx.fillStyle = th.surface; ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    ctx.save(); ctx.beginPath(); ctx.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); ctx.clip();
    ctx.strokeStyle = th.neutral; ctx.lineWidth = Math.max(1, 2 * u); ctx.beginPath();
    for (let x = r.x0 - (r.y1 - r.y0); x < r.x1; x += 28 * u) { ctx.moveTo(x, r.y1); ctx.lineTo(x + (r.y1 - r.y0), r.y0); }
    ctx.stroke(); ctx.restore();
    const label = `[ ${String((m && (m.name || m.src)) || "MEDIA").replace(/^drive:/, "").slice(0, 34)} ]`.toUpperCase();
    ctx.font = `400 ${Math.round(18 * u)}px "${T.fonts.pixel}"`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(label).width + 28 * u;
    ctx.fillStyle = th.ground; ctx.fillRect((r.x0 + r.x1) / 2 - tw / 2, (r.y0 + r.y1) / 2 - 20 * u, tw, 40 * u);
    ctx.fillStyle = th.muted; ctx.fillText(label, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2 + 1);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }
  /* a media plate: clipped to a polyomino or framed with a hard border; a hard 0-blur offset in a spot colour lifts it */
  function mediaPlate(ctx, vv, m, r, t, opt) {
    const { th, u } = vv, clip = m && T.polyominoes[m.clip] ? m.clip : null, off = Math.round((opt.off != null ? opt.off : 10) * u);
    ctx.save(); rotAbout(ctx, r, opt.tilt || 0);
    if (off) { ctx.fillStyle = opt.lift || th.field; ctx.beginPath(); poly(ctx, clip, { x0: r.x0 + off, x1: r.x1 + off, y0: r.y0 + off, y1: r.y1 + off }); ctx.fill(); }
    ctx.save(); ctx.beginPath(); poly(ctx, clip, r); ctx.clip();
    const img = m ? media.get(m, t) : null;
    if (img) { ctx.fillStyle = th.ground; ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); drawImageFit(ctx, img, r, m.fit); } else placeholder(ctx, vv, r, m);
    ctx.restore();
    if (!clip && opt.border !== 0) { const bw = Math.max(2, Math.round((opt.border || 2) * u)); ctx.strokeStyle = opt.borderColor || th.ink; ctx.lineWidth = bw; ctx.strokeRect(r.x0 + bw / 2, r.y0 + bw / 2, r.x1 - r.x0 - bw, r.y1 - r.y0 - bw); }
    ctx.restore();
  }
  function drawCard(ctx, vv, card, r, opt) {
    const { th, u } = vv, lift = Math.round(vv.id.shadowOffset * u);
    const h = Math.min(r.y1 - r.y0, card.h + 2 * card.pad), y0 = opt && opt.top ? r.y0 : r.y0 + ((r.y1 - r.y0) - h) * 0.42;
    if (!(opt && opt.bare)) {
      ctx.fillStyle = th.lift; ctx.fillRect(r.x0 + lift, y0 + lift, r.x1 - r.x0, h);
      ctx.fillStyle = th.surface; ctx.fillRect(r.x0, y0, r.x1 - r.x0, h);
      ctx.fillStyle = th.accent; ctx.fillRect(r.x0, y0, r.x1 - r.x0, Math.max(3, Math.round(6 * u)));
    }
    let y = y0 + card.pad;
    for (const b of card.blocks) {
      ctx.font = `${b.style} ${b.size.toFixed(1)}px "${b.fam}"`; ctx.fillStyle = b.color; ctx.textBaseline = "alphabetic";
      if ("letterSpacing" in ctx) ctx.letterSpacing = (b.sp || 0) + "px";
      for (const line of b.lines) { y += b.size * b.lh; ctx.fillText(line, r.x0 + card.pad, y - b.size * (b.lh - 1) * 0.5 - b.size * 0.18); }
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      if (b.rule) { ctx.fillStyle = th.accent; ctx.fillRect(r.x0 + card.pad, y + 10 * u, Math.min(360 * u, r.x1 - r.x0 - 2 * card.pad), Math.max(2, Math.round(3 * u))); y += 14 * u; }
      y += b.gap;
    }
  }
  function drawDeckCards(ctx, vv, b, t) {
    const { th, u } = vv, cards = b.cards || []; if (!cards.length) return;
    // dashed rhizome wiring between consecutive cards, behind them
    ctx.save(); ctx.lineWidth = Math.max(1.5, 2 * u); ctx.setLineDash([8 * u, 8 * u]);
    for (let i = 0; i + 1 < cards.length; i++) {
      const a = cards[i], c = cards[i + 1]; ctx.strokeStyle = th.hairlines[i % th.hairlines.length];
      ctx.beginPath(); ctx.moveTo(a.x + a.w / 2, a.y + a.h / 2); ctx.lineTo((a.x + a.w / 2 + c.x + c.w / 2) / 2, a.y + a.h / 2); ctx.lineTo((a.x + a.w / 2 + c.x + c.w / 2) / 2, c.y + c.h / 2); ctx.lineTo(c.x + c.w / 2, c.y + c.h / 2); ctx.stroke();
    }
    ctx.restore();
    const lift = Math.round(vv.id.shadowOffset * 1.4 * u);
    cards.forEach((c) => {
      if (stepped(vv, b, t, c.k) < 1) return;
      const r = { x0: c.x, x1: c.x + c.w, y0: c.y, y1: c.y + c.h };
      ctx.save(); rotAbout(ctx, r, c.rot);
      ctx.fillStyle = c.lift === c.bg ? th.ink : c.lift; ctx.fillRect(c.x + lift, c.y + lift, c.w, c.h);
      ctx.fillStyle = c.bg; ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = c.fg; ctx.font = `400 ${c.size.toFixed(1)}px "${c.fam}"`; if ("letterSpacing" in ctx) ctx.letterSpacing = (c.sp || 0) + "px";
      c.lines.forEach((L, i) => ctx.fillText(L, c.x + c.pad, c.y + c.pad + (i + 1) * c.size * c.lh - c.size * (c.lh - 1) * 0.5 - c.size * 0.18));
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      ctx.restore();
    });
    // a poly-cross image stamp, when the slide has media
    if (b.sl.media) {
      const R = rng(vv.seed + "|stamp|" + b.sl.id), sz = 210 * u, d = b.deck;
      const x = d.x0 + R.range(0.55, 0.85) * (d.x1 - d.x0 - sz), y = d.y0 + R.range(0.45, 0.8) * (d.y1 - d.y0 - sz);
      mediaPlate(ctx, vv, Object.assign({}, b.sl.media, { clip: "poly-cross" }), { x0: x, x1: x + sz, y0: y, y1: y + sz }, t, { off: 6, lift: th.lift, tilt: 0 });
    }
  }
  /* Game idiom: things arrive in discrete steps (block k at k x stepMs); Studio: all at once */
  function stepped(vv, b, t, k) { const ms = vv.id.tetrisStepMs; if (!ms || !b.sl) return 1; return t - b.sl.s >= (k * ms) / 1000 ? 1 : 0; }
  function drawTetris(ctx, vv, b, t) {
    const { th } = vv, ms = vv.id.tetrisStepMs, drop = vv.id.tetrisDrop, cell = vv.cell;
    ctx.save(); ctx.globalCompositeOperation = th.spotBlend;
    for (const bl of b.tetris) {
      let dy = 0;
      if (ms && b.sl) {  // stepped grid increments: each block drops in `drop` whole cells, one cell per step
        const since = (t - b.sl.s) * 1000 - bl.k * ms; if (since < 0) continue;
        dy = -Math.max(0, drop - Math.floor(since / ms)) * cell;
      }
      ctx.globalAlpha = bl.alpha; ctx.fillStyle = bl.color; ctx.fillRect(bl.x, bl.y + dy, bl.w, bl.h);
    }
    ctx.restore();
  }
  function drawCelestial(ctx, vv, b) {
    const { W } = vv, dash = vv.id.hairlineDash || [];
    ctx.save();
    b.hair.forEach((h, k) => { ctx.strokeStyle = h.color; ctx.lineWidth = h.w; ctx.setLineDash(k % 2 && dash[0] ? dash.map((d) => d * vv.u) : []);
      ctx.beginPath(); ctx.moveTo(0, h.y + 0.5); ctx.lineTo(W, h.y + 0.5); ctx.stroke(); });
    b.orbits.forEach((o) => { ctx.globalAlpha = o.alpha; ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(1.5, 2 * vv.u); ctx.setLineDash(o.dash);
      ctx.beginPath(); ctx.ellipse(o.cx, o.cy, o.rx, o.ry, o.rot, 0, Math.PI * 2); ctx.stroke(); });
    ctx.restore();
  }
  function drawSlide(ctx, vv, b, t) {
    const sl = b.sl, { th, u } = vv;
    if (sl.peripheral && sl.peripheral.length) sl.peripheral.slice(0, 2).forEach((m, i) => {  // z 10: low corners, away from text
      const s = 220 * u, r = i ? { x0: vv.W - s, x1: vv.W, y0: vv.G.oy + vv.G.sh - s, y1: vv.G.oy + vv.G.sh } : { x0: 0, x1: s, y0: vv.G.oy, y1: vv.G.oy + s };
      ctx.save(); ctx.globalAlpha = 0.55; mediaPlate(ctx, vv, Object.assign({ clip: "poly-step" }, m), r, t, { off: 0 }); ctx.restore();
    });
    switch (sl.layout) {
      case "full-stage-media":
        if (sl.media) mediaPlate(ctx, vv, Object.assign({}, sl.media, { clip: "none" }), { x0: 0, x1: vv.W, y0: vv.G.oy, y1: vv.G.oy + vv.G.sh }, t, { off: 0, border: 0 });
        else placeholder(ctx, vv, { x0: 0, x1: vv.W, y0: vv.G.oy, y1: vv.G.oy + vv.G.sh }, null);
        break;
      case "contra-vocal-deck": drawDeckCards(ctx, vv, b, t); break;
      case "speaker-plus-deck":
        if (sl.speaker) mediaPlate(ctx, vv, Object.assign({}, sl.speaker, { clip: "none" }), b.speaker, t, { off: 0, border: 2, borderColor: th.accent });
        if (sl.media) mediaPlate(ctx, vv, sl.media, b.media, t, { off: 10, lift: th.field, tilt: b.tilt });
        if (b.card) {
          if (sl.media) drawCard(ctx, vv, b.card, b.tabBox, { top: true });
          else drawCard(ctx, vv, b.card, b.text);
        }
        break;
      case "chapter-slate":
        if (sl.media) mediaPlate(ctx, vv, Object.assign({ clip: "poly-step" }, sl.media, { clip: sl.media.clip && sl.media.clip !== "none" ? sl.media.clip : "poly-step" }), b.media, t, { off: 12, lift: th.lift, tilt: b.tilt });
        if (b.card) drawCard(ctx, vv, b.card, b.text, { bare: true });
        break;
      default:  // split-aperture
        if (b.media) mediaPlate(ctx, vv, sl.media, b.media, t, { off: 10, lift: th.field, tilt: b.tilt });
        if (b.card) drawCard(ctx, vv, b.card, b.text);
    }
  }
  function drawPlate(ctx, vv, sub) {
    const { th, id, u } = vv, r = sub.plate;
    const top = Math.max(2, Math.round(id.plateTopRule * u)), off = Math.round(id.shadowOffset * u);
    if (id.plateBottom === "shadow") { ctx.fillStyle = th.plateBottom; ctx.fillRect(r.x0 + off, r.y0 + off, r.x1 - r.x0, r.y1 - r.y0); }
    ctx.fillStyle = th.plate; ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    ctx.fillStyle = th.plateTop; ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, top);
    if (id.plateBottom === "rule") { const bw = Math.max(2, Math.round(id.plateRule * u)); ctx.fillStyle = th.plateBottom; ctx.fillRect(r.x0, r.y1 - bw, r.x1 - r.x0, bw); }
  }
  function drawCaptions(ctx, vv, sub, t, boxes) {
    const P = vv.P;
    { const o = sub.onsets; let lo = 0, hi = o.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (o[m] <= t) { k = m; lo = m + 1; } else hi = m - 1; } sub.cur = k; }
    drawPlate(ctx, vv, sub);
    ctx.save(); ctx.beginPath(); ctx.rect(sub.plate.x0, sub.plate.y0, sub.plate.x1 - sub.plate.x0, sub.plate.y1 - sub.plate.y0); ctx.clip();
    const k = VC.findLast(sub.phrases, t, "on"), ph = sub.phrases[k];
    if (ph && t <= ph.off && t >= ph.on) {
      const fade = 1;  // the plate stays; phrases cut cleanly (no mushy fades)
      // history: free rows above the current phrase hold earlier lines, stepping down through the decay tones
      if (+P.history && !sub.quiet) {
        let free = (sub.P.maxLines || 2) - ph.lines.length, row = 1, back = 1;
        const firstBase = ph.lines[0].words[0].base;
        while (free > 0 && k - back >= 0) {
          const prev = sub.phrases[k - back], color = sub.decay[Math.min(back - 1, sub.decay.length - 1)];
          for (let li = prev.lines.length - 1; li >= 0 && free > 0; li--, free--, row++) {
            const L = prev.lines[li], y0 = firstBase - row * sub.pitchLH - L.words[0].base;
            for (const w of L.words) VC.drawWord(ctx, w, t, sub, y0, fade, boxes, { color });
          }
          back++;
        }
      }
      for (const L of ph.lines) for (const w of L.words) VC.drawWord(ctx, w, t, sub, 0, fade, boxes);
    }
    ctx.restore();
  }
  let grainTile = null, grainKey = "";
  function grainFor(vv) {
    const key = vv.th.grainLight + "|" + vv.seed;
    if (grainTile && grainKey === key) return grainTile;
    const N = 256, mk = typeof OffscreenCanvas !== "undefined" ? (w, h) => new OffscreenCanvas(w, h) : (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
    const c = mk(N, N), g = c.getContext("2d"), img = g.createImageData(N, N), R = rng("grain|" + vv.seed);
    // fractal value noise (three octaves, tileable): paper fibre rather than per-pixel static, which video compression smears
    const oct = [[8, 0.5], [32, 0.3], [128, 0.2]].map(([f, a]) => { const L = []; for (let i = 0; i < f * f; i++) L.push(R()); return { f, a, L }; });
    const at = (o, x, y) => { const fx = (x / N) * o.f, fy = (y / N) * o.f, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, f = o.f;
      const v = (i, j) => o.L[(((j % f) + f) % f) * f + (((i % f) + f) % f)]; const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      return (v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx) * (1 - sy) + (v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx) * sy; };
    const mean = vv.th.grainLight;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let n = 0; for (const o of oct) n += o.a * at(o, x, y);
      const v = clamp(Math.round(255 * clamp(mean + (n - 0.5) * 0.9, 0, 1)), 0, 255), i = (y * N + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); grainTile = c; grainKey = key; return c;
  }
  function drawGrain(ctx, vv) {
    const a = clamp(vv.grain, 0, 0.16); if (a <= 0) return;  // <= 0.16: heavier grain shimmers after H.264
    const tile = grainFor(vv), pat = ctx.createPattern(tile, "repeat"); if (!pat) return;
    ctx.save(); ctx.globalCompositeOperation = vv.th.grainBlend; ctx.globalAlpha = a; ctx.fillStyle = pat; ctx.fillRect(0, 0, vv.W, vv.H); ctx.restore();
  }
  function draw(ctx, scene, t) {
    const vv = scene.vv, boxes = [];
    ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    if (!root.__vcClear) { ctx.fillStyle = vv.th.ground; ctx.fillRect(0, 0, vv.W, vv.H); }  // on the Sunset ground (engine.js clearDraw) there is none
    const b = activeSlide(vv, t) || vv.voice;
    drawCelestial(ctx, vv, b);                     // z 0
    if (b.sl) drawSlide(ctx, vv, b, t);            // z 10 / 20
    drawTetris(ctx, vv, b, t);                     // z 30
    if (b.cap) drawCaptions(ctx, vv, b.cap, t, boxes);  // z 40
    drawGrain(ctx, vv);                            // z 999
    ctx.restore();
    return boxes;
  }
  /* which slide is on screen at t (for the studio's slide list) */
  const slideAt = (scene, t) => { const b = scene && scene.vv && activeSlide(scene.vv, t); return b ? b.sl : null; };
  const api = { build, draw, prepare, media, audit, normDeck, slideAt, rng, hash, floorTone, LAYOUTS, T };
  root.VV = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
