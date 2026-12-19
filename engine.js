/* voicecap engine v2 — one drawing function shared by the live player and the video renderer. */
(function (root) {
  const ASPECTS = { "16:9": [1920, 1080], "9:16": [1080, 1920], "1:1": [1080, 1080], "4:5": [1080, 1350] };
  const FONTS = {
    "EB Garamond": { w: [400, 800], gf: "EB+Garamond:wght@400..800", file: "EBGaramond[wght].ttf", label: "Classic serif", gh: "ofl/ebgaramond/EBGaramond[wght].ttf" },
    "Newsreader": { w: [200, 800], gf: "Newsreader:opsz,wght@6..72,200..800", file: "Newsreader[opsz,wght].ttf", label: "Editorial serif", gh: "ofl/newsreader/Newsreader[opsz,wght].ttf" },
    "Fraunces": { w: [100, 900], gf: "Fraunces:opsz,wght@9..144,100..900", file: "Fraunces[SOFT,WONK,opsz,wght].ttf", label: "Soft serif", gh: "ofl/fraunces/Fraunces[SOFT,WONK,opsz,wght].ttf" },
    "Source Serif 4": { w: [200, 900], gf: "Source+Serif+4:opsz,wght@8..60,200..900", file: "SourceSerif4[opsz,wght].ttf", label: "Modern serif", gh: "ofl/sourceserif4/SourceSerif4[opsz,wght].ttf" },
    "Hanken Grotesk": { w: [100, 900], gf: "Hanken+Grotesk:wght@100..900", file: "HankenGrotesk[wght].ttf", label: "Humanist sans", gh: "ofl/hankengrotesk/HankenGrotesk[wght].ttf" },
    "Inter": { w: [100, 900], gf: "Inter:opsz,wght@14..32,100..900", file: "Inter[opsz,wght].ttf", label: "Neutral sans", gh: "ofl/inter/Inter[opsz,wght].ttf" },
    "DM Sans": { w: [100, 1000], gf: "DM+Sans:opsz,wght@9..40,100..1000", file: "DMSans[opsz,wght].ttf", label: "Geometric sans", gh: "ofl/dmsans/DMSans[opsz,wght].ttf" },
    "Bricolage Grotesque": { w: [200, 800], gf: "Bricolage+Grotesque:opsz,wght@12..96,200..800", file: "BricolageGrotesque[opsz,wdth,wght].ttf", label: "Expressive sans", gh: "ofl/bricolagegrotesque/BricolageGrotesque[opsz,wdth,wght].ttf" },
    // Via Voce voices (static families: weights outside the list are clamped, never synthesized)
    "IM Fell English": { w: [400, 400], gf: "IM+Fell+English:ital@0;1", file: "IMFeENrm28P.ttf", label: "Broadside serif", italic: true, gh: [["ofl/imfellenglish/IMFeENrm28P.ttf", 400, "normal"], ["ofl/imfellenglish/IMFeENit28P.ttf", 400, "italic"]] },
    "IBM Plex Mono": { w: [400, 600], gf: "IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;1,400", file: "IBMPlexMono-Regular.ttf", label: "Technical mono", italic: true, gh: [["ofl/ibmplexmono/IBMPlexMono-Regular.ttf", 400, "normal"], ["ofl/ibmplexmono/IBMPlexMono-Medium.ttf", 500, "normal"], ["ofl/ibmplexmono/IBMPlexMono-SemiBold.ttf", 600, "normal"], ["ofl/ibmplexmono/IBMPlexMono-Italic.ttf", 400, "italic"]] },
    "Special Elite": { w: [400, 400], gf: "Special+Elite", file: "SpecialElite-Regular.ttf", label: "Inked typewriter", gh: [["apache/specialelite/SpecialElite-Regular.ttf", 400, "normal"]] },
    "Silkscreen": { w: [400, 700], gf: "Silkscreen:wght@400;700", file: "Silkscreen-Regular.ttf", label: "1-bit pixel stamp", gh: [["ofl/silkscreen/Silkscreen-Regular.ttf", 400, "normal"], ["ofl/silkscreen/Silkscreen-Bold.ttf", 700, "normal"]] },
    "Syne Tactile": { w: [400, 400], gf: "Syne+Tactile", file: "SyneTactile-Regular.ttf", label: "Calligraphic marginalia", gh: [["ofl/synetactile/SyneTactile-Regular.ttf", 400, "normal"]] },
    // Technically Speaking's worlds (outlines with every axis in the sunset's "cel" letters; the browser draws default axes)
    "Jacquard 24": { w: [400, 400], gf: "Jacquard+24", file: "Jacquard24-Regular.ttf", label: "Needlework pixels", gh: [["ofl/jacquard24/Jacquard24-Regular.ttf", 400, "normal"]] },
    "Handjet": { w: [100, 900], gf: "Handjet:wght@100..900", file: "Handjet[ELGR,ELSH,wght].ttf", label: "Modular elements", gh: "ofl/handjet/Handjet[ELGR,ELSH,wght].ttf" },
    "Doto": { w: [100, 900], gf: "Doto:wght@100..900", file: "Doto[ROND,wght].ttf", label: "Dot matrix", gh: "ofl/doto/Doto[ROND,wght].ttf" },
    "Workbench": { w: [400, 400], gf: "Workbench", file: "Workbench[BLED,SCAN].ttf", label: "CRT phosphor", gh: "ofl/workbench/Workbench[BLED,SCAN].ttf" },
    "Grenze Gotisch": { w: [100, 900], gf: "Grenze+Gotisch:wght@100..900", file: "GrenzeGotisch[wght].ttf", label: "Blackletter", gh: "ofl/grenzegotisch/GrenzeGotisch[wght].ttf" },
    "Pixelify Sans": { w: [400, 700], gf: "Pixelify+Sans:wght@400..700", file: "PixelifySans[wght].ttf", label: "1980s pixel sans", gh: "ofl/pixelifysans/PixelifySans[wght].ttf" },
  };
  const PALETTES = {
    Blush: { bg: "#F4D8CD", ink: "#2B1712", neutral: "#A1857C", accent: "#D9381E" },
    Cobalt: { bg: "#2846C4", ink: "#FBF6EC", neutral: "#8D9EE3", accent: "#FFD23F" },
    Pistachio: { bg: "#D5E5C1", ink: "#1E2A17", neutral: "#83956F", accent: "#C2410C" },
    Marigold: { bg: "#F2B33D", ink: "#24180B", neutral: "#94723A", accent: "#6D1F59" },
    Tomato: { bg: "#DF4A2F", ink: "#FFF4E8", neutral: "#F1A792", accent: "#1C2766" },
    Plum: { bg: "#3B1E3F", ink: "#F7EAF1", neutral: "#987C9C", accent: "#F7B267" },
    Paper: { bg: "#F1ECE2", ink: "#1F1C18", neutral: "#A69F93", accent: "#B4532A" },
    Ink: { bg: "#151413", ink: "#EEE7DA", neutral: "#6F6A62", accent: "#F2A541" },
  };
  const DEFAULTS = {
    preset: "Typewriter", aspect: "16:9", palette: "Blush", font: "Newsreader", size: 84, weight: 380, textCase: "as-is", punct: true,
    placement: "block", align: "center", width: 0.76, lineHeight: 1.32, position: 0.5, maxLines: 3,
    semantic: 1, recede: 0.85, emphasis: 0.45,
    weightAmt: 0.8, sizeAmt: 0.25, lift: 0.5, tilt: 0.25, stretch: 0.4, attack: 0.5, trace: 0,
    unit: "letter", entrance: "instant", enterMs: 220, after: "live", ghost: 0, pauseBreak: 0.7, hold: 1.0,
    phrasing: "pause",  // what starts a new phrase: "pause" (a silence of pauseBreak, or a sentence end) or "syntax" (sentence ends only)
    // live energy (0 = off): how typed letters keep answering the voice after they land
    linger: 0, ripple: 0, sway: 0, shimmer: 0, glow: 0,
    fillers: "hide", edits: {}, thEdits: {}, thOff: [],
    adds: {},  // words added in the studio: {place: {id, w, s, e}}, place = the word's index once they are in (expand)
    denoise: "auto",  // the recording's sound: "auto" (the recommended level), "off", "light", "full" or "deep" (noise-reduced copies)
    cards: 0,  // 1 = a small card with a glossary term's definition at its first appearance (verified terms)
    marks: {},  // per word: "strike" | "accent" | "tag" (also typed inline: ~~just~~, ^myth^, [DIG HERE])
    // Via Voce stage (viavoce.js): 1 = slides, images, video, tetris and a caption plate around the captions
    stage: 0, vvTheme: "nocturnal-heresy", vvIdiom: "studio", vvVoice: "body", upcoming: "hidden", history: 1, grain: 0.14,
    decayFloor: 4.5, hairlines: 1, deck: null, deckOn: 1, vvSeed: "",
    // Sunset (sunset.js): 2 = Infinite Desert, 1 = the captions stand in a meadow at sunset, gold at the first word and night at the last, lit by it.
    // The three dials (texture, night, flow) and the words' light; sunPal "" = the night dial's palette; sunDepth "among" = the
    // nearest seed heads cross in front of the words, "front" = nothing does
    sun: 0, sunTex: 0.55, sunNight: 0.7, sunFlow: 0.6, sunPal: "", sunLit: 1, sunContrast: 4.5, sunMist: 1, sunWind: 1, sunLife: 1, sunSeed: 492, sunDepth: "among",
    sunDust: .35, sunClouds: .5, sunGlow: 1, sunRelief: 1, sunVariety: .7, sunSpan: 1,
    sunRipples: 1, sunHeight: 1, sunSpeed: 1,
    sunStorm: 0, sunRain: .92, sunRainWind: .58, sunRainMist: .72, sunRiverSpeed: null, sunRiverExits: 0, sunRiverGroup: "caption", sunRiverExit: "fade",
    sunText: "screen", sunRiverMotion: "follow", sunRiverRead: "ahead", sunRiverMaterial: .68, sunRiverBend: 1, sunRiverPath: null, sunView: 1, sunCity: .82, sunSetback: 1, sunGardens: .8, sunQuays: .85, sunVines: 1, sunCanopy: 1, sunLayers: 1, sunWild: 1, sunGrowth: 0, sunRise: 1, sunGlass: .85, sunGlint: 1, sunTowers: 1, sunDensity: .62, sunChannel: 1,
    sunFigCover: 0.52, sunFigAge: 0.47, sunFigRate: 0.52,
    sunFigRoots: 0.52, sunFigGirth: 1, sunFigWrap: 1.65,
    sunFigReach: 1.7, sunSkyAlpha: 1, sunSkyReflect: 0.04,
    sunSkyCrystal: 0, sunBankAlpha: 1, sunBankReflect: 0.09,
    sunBankCrystal: 0.07, sunWaterAlpha: 1, sunWaterReflect: 0.6,
    sunWaterCrystal: 0.15, sunLeafAlpha: 1, sunLeafReflect: 0.12,
    sunLeafCrystal: 0.09, sunVineAlpha: 1, sunVineReflect: 0.17,
    sunVineCrystal: 0.08, sunTowerAlpha: 1, sunTowerReflect: 0.63,
    sunTowerCrystal: 0.56, sunFigAlpha: 1, sunFigReflect: 0.17,
    sunFigCrystal: 0.12,
    sunWordTex: 0,  // how far the scene's grain, flow, boil and colour steps act on the captions (0 = crisp words)
    sunAmb: 0.45,  // the evening's sound (klankbeeld's field recordings, one bed per phase, following the hour): its level, 0 = none
    voiceFx: "clean",  // the voice's processing: a key of VOICE_FX
    voiceAmt: 1,  // how much of the processed voice against the voice as recorded (0..1)
    voiceHp: null, voiceBody: null, voicePres: null, voiceAir: null, voiceLp: null, voiceGrit: null, voiceLevel: null, voiceSpace: null, voiceSize: null, voiceGain: null,  // the dials over the preset (null = the preset's)
    spOn: 0,  // the voice placed in space (binaural, for headphones): 0 = as recorded
    spAz: 0, spEl: 0, spDist: 1.2,  // where the voice starts: degrees right of centre, degrees above the ear, metres away
    spRise: 0.6,  // how far it climbs and draws away as the evening darkens (0 = it stays)
    spDrift: 0,  // a slow wander left and right (0..1)
    spRoom: 0.5,  // how much the space around it grows with distance (0..1)
    sunAmbDuck: 0.4,  // how far the evening's sound steps back while the voice is loud (0..1)
    sunAmbTone: 1,  // the evening's sound from dark (0, closed above 1.5 kHz) to open (1)
    sunLetters: "drawn",  // how the letters are made in the field: drawn (the browser's text), stamped, sown, cel, ember
    sunCouple: 0,  // the words in the field: they stir the grass and mist as the cursor does, and the gusts and the cursor move them (0 = apart)
    snap: "",  // the side the lines keep to in the box, in every layout: "left", "center", "right"; "" = the layout's own
    frame: null,  // the box the text lands in, set by hand on the picture: {"16:9": [x0, y0, x1, y1], ...} as shares of the picture, one per shape; none = the layout's own box
    anchor: "center",  // where a phrase sits in its box: "center" or "bottom" (the last line on the bottom row)
    // stretches drawn in another look: [{id, a, b (word indices, inclusive), name, look: a look recipe ({preset, ...changes}),
    // tin, tout (transition into and out of the stretch), ms}]. Per recording.
    spans: [],
    snd: null,  // the added sound under the voice: {src, name, len, at, in, end, loop, vol, pts} (sndNorm; per recording)
    sunKeys: [],  // the evening set by hand: [[seconds of the recording, hour 0 gold .. 1 night], ...]; between them the hour runs straight (per recording)
    sunAuto: {},  // the Infinite Desert's dials along the video: {dial key: [[seconds of the recording, value], ...]}, straight lines between points (per recording)
    sunHolds: [],  // paragraphs where playback waits for a tap before going on: "all", or the word indices that start them (per recording)
    styles: [],  // styled words: [{id, a, b, set}], words a..b drawn in line with the look keys in set (per recording)
    // word timing moved in the studio: {word index: [start, end]} in seconds. Per recording.
    times: {},
    // cuts: stretches of the recording left out of the video, [[from, to], ...] in seconds of the recording. Per recording.
    cuts: [],
    // long pauses smoothed: 1 = every pause between words longer than about a second is shortened in proportion (squeezeCuts). Per recording.
    squeeze: 0,
    // the joins between words, set in the studio: {word index: 1 (a new phrase starts at the word), 0 (it stays in the phrase before,
    // after a space), -1 (it is joined to the word before, with no space)}. Missing = as the pauses and a hyphen decide. Per recording.
    breaks: {},
    // punctuation added in the studio: {word index: the mark after the word}: , . … — ? ! ; : or "-" (a hyphen, joined to the next word). Per recording.
    punctAdd: {},
  };
  /* transitions between looks, at the edges of a stretch */
  const TRANSITIONS = {
    cut: "Cut",
    fade: "Fade",
    wipe: "Wipe",
    push: "Push",
    pixel: "Pixel dissolve",
    mosaic: "Mosaic",
    blocks: "Tetris blocks",
    rhizome: "Rhizome",
  };
  const PIGMENTS = ["#1A3CE6", "#D62E20", "#E6A817"];  // the style card's spot pigments: Klein cobalt, vermilion, marigold ochre
  const PRESETS = {
    Typewriter: {},
    Manuscript: { palette: "Paper", font: "EB Garamond", placement: "page", size: 62, weight: 420, align: "left", maxLines: 7, lineHeight: 1.42,
      unit: "word", entrance: "fade", enterMs: 260, after: "settle", weightAmt: 0.6, sizeAmt: 0.1, lift: 0.2, tilt: 0, stretch: 0.2, attack: 0.15 },
    Poster: { palette: "Cobalt", font: "Bricolage Grotesque", placement: "editorial", size: 118, weight: 520, maxLines: 4, lineHeight: 1.08,
      unit: "syllable", entrance: "scale", enterMs: 180, after: "live", weightAmt: 1, sizeAmt: 0.45, lift: 0.35, tilt: 0.15, stretch: 0.2, attack: 0.8 },
    Score: { palette: "Pistachio", font: "Fraunces", size: 84, weight: 300, textCase: "lower", unit: "letter", after: "breathe",
      weightAmt: 0.9, sizeAmt: 0.2, lift: 1.2, tilt: 0.6, stretch: 0.8, attack: 0.4, trace: 0.6 },
    Ticker: { palette: "Marigold", font: "Hanken Grotesk", placement: "ticker", size: 76, weight: 500, unit: "word", entrance: "rise", enterMs: 160,
      after: "settle", weightAmt: 0.7, sizeAmt: 0.15, lift: 0.3, tilt: 0, stretch: 0.2, attack: 0.3 },
    Sunset: { palette: "Paper", font: "Fraunces", size: 92, weight: 360, maxLines: 3, lineHeight: 1.18, position: 0.4, width: 0.72, unit: "word", entrance: "fade", enterMs: 340,
      after: "live", ghost: 0, weightAmt: 0.5, sizeAmt: 0.12, lift: 0.25, tilt: 0.1, stretch: 0.3, attack: 0.2, emphasis: 0.3, recede: 0.6, linger: 0.45, sway: 0.35, sun: 1 },
    "Infinite Desert": { palette: "Paper", font: "Fraunces", size: 92, weight: 360, maxLines: 3, lineHeight: 1.18, position: 0.4, width: 0.72, unit: "word", entrance: "fade", enterMs: 340,
      after: "live", ghost: 0, weightAmt: 0.5, sizeAmt: 0.12, lift: 0.25, tilt: 0.1, stretch: 0.3, attack: 0.2, emphasis: 0.3, recede: 0.6, linger: 0.45, sway: 0.35, sun: 2, sunAmb: 0 },
    "Amazon Mirage": { palette: "Paper", font: "Fraunces", size: 92, weight: 360, maxLines: 3, lineHeight: 1.18, position: 0.4, width: 0.72, unit: "word", entrance: "fade", enterMs: 340,
      after: "live", ghost: 0, weightAmt: 0.5, sizeAmt: 0.12, lift: 0.25, tilt: 0.1, stretch: 0.3, attack: 0.2, emphasis: 0.3, recede: 0.6, linger: 0.45, sway: 0.35, sun: 3, sunAmb: 0 },
    Plain: { palette: "Ink", font: "Inter", size: 72, weight: 450, maxLines: 2, unit: "word", entrance: "fade", enterMs: 120, after: "settle",
      ghost: 0.35, weightAmt: 0, sizeAmt: 0, lift: 0, tilt: 0, stretch: 0, attack: 0, emphasis: 0, semantic: 0, recede: 0, trace: 0 },
  };
  function params(p) {
    p = p || {};
    const base = Object.assign({}, DEFAULTS, PRESETS[p.preset] || {});
    const out = Object.assign(base, p);
    out.edits = Object.assign({}, p.edits || {}); out.thEdits = Object.assign({}, p.thEdits || {});
    out.thOff = Array.isArray(p.thOff) ? p.thOff.slice() : [];
    out.marks = Object.assign({}, p.marks || {});
    out.adds = normAdds(p.adds);
    if (Array.isArray(p.deck)) out.deck = JSON.parse(JSON.stringify(p.deck));
    out.spans = Array.isArray(p.spans) ? p.spans.map((x) => Object.assign({}, x)) : [];
    out.times = normTimes(p.times);
    out.cuts = normCuts(p.cuts);
    out.breaks = {}; for (const [k, v] of Object.entries(p.breaks || {})) if (+k >= 0 && (v === 0 || v === 1 || v === -1)) out.breaks[k] = v;
    out.punctAdd = {}; for (const [k, v] of Object.entries(p.punctAdd || {})) if (+k >= 0 && typeof v === "string" && v.length <= 2) out.punctAdd[k] = v;
    return out;
  }
  // ---------- time: moved words and cuts
  const r3 = (x) => Math.round(x * 1000) / 1000;
  /* {index: [s, e]}: only well-formed entries, rounded to the millisecond */
  function normTimes(t) {
    const out = {};
    if (t && typeof t === "object") for (const [k, v] of Object.entries(t)) {
      if (!Array.isArray(v) || !(+v[1] > +v[0]) || !(+k >= 0)) continue;
      out[k] = [r3(Math.max(0, +v[0])), r3(+v[1])];
    }
    return out;
  }
  /* cuts sorted, merged where they touch, at least 10 ms long, inside the recording when its length is known */
  function normCuts(list, dur) {
    const xs = (Array.isArray(list) ? list : []).map((c) => [Math.max(0, +(c && c[0]) || 0), Math.min(dur == null ? Infinity : dur, +(c && c[1]) || 0)])
      .filter((c) => c[1] - c[0] >= 0.01).sort((x, y) => x[0] - y[0]);
    const out = [];
    xs.forEach((c) => { const L = out[out.length - 1]; if (L && c[0] <= L[1] + 0.001) L[1] = Math.max(L[1], c[1]); else out.push(c.slice()); });
    return out.map((c) => [r3(c[0]), r3(c[1])]);
  }
  /* long pauses smoothed (P.squeeze): a pause between words longer than about a second keeps 1 s plus 3.5% of its length
     (3 s -> 1.1 s, 6 s -> 1.2 s, 20 s -> 1.7 s, 60 s -> 3.1 s), so a long silence still reads as longer than a short one. The middle
     of the pause is left out (45% of what stays before the cut, 55% after it). A pause that one of the studio's own cuts touches
     stays as it is, and so does one that would lose less than a quarter second. Every word counts as sound, struck or not.
     tools/vc.py squeeze_cuts does the same sums in the same order, so the render cuts the sound where the studio does. */
  const SQZ = { base: 1, k: 0.035, min: 0.25 };
  const squeezeKeep = (g) => Math.min(g, SQZ.base + SQZ.k * g);
  function squeezeCuts(words, P) {
    const times = (P && P.times) || {}, manual = (P && P.cuts) || [], out = [];
    const ts = (words || []).map((d, i) => times[i] || [d.s, d.e]).filter((t) => t[1] > t[0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let end = -1;
    for (const t of ts) {
      if (end >= 0 && t[0] > end) {
        const g = t[0] - end, keep = squeezeKeep(g);
        if (g - keep >= SQZ.min && !manual.some((c) => c[1] > end && c[0] < t[0])) out.push([r3(end + keep * 0.45), r3(t[0] - keep * 0.55)]);
      }
      end = Math.max(end, t[1]);
    }
    return out;
  }
  /* everything left out of the video: the studio's cuts and, with P.squeeze, the smoothed pauses */
  function cutsOf(P, data) {
    const dur = data && data.duration, own = (P && P.cuts) || [];
    return P && +P.squeeze && data && data.words ? normCuts(own.concat(squeezeCuts(data.words, P)), dur) : normCuts(own, dur);
  }
  function cutAt(cuts, t) { for (const c of cuts || []) { if (t < c[0]) return null; if (t < c[1]) return c; } return null; }
  const cutLength = (cuts) => (cuts || []).reduce((a, c) => a + c[1] - c[0], 0);
  /* recording time -> video time (a moment inside a cut lands where the cut is joined) */
  function outTime(t, cuts) { let o = t; for (const c of cuts || []) { if (t >= c[1]) o -= c[1] - c[0]; else { if (t > c[0]) o -= t - c[0]; break; } } return o; }
  /* The added sound (P.snd): one audio file under the voice. {src, name, len, at, in, end, loop, vol, pts}: `len` the file's
     length; `at` where it starts and `end` where it stops (null = its own end, or the video's when it loops), in seconds of the
     recording; `in` how far into the file it starts; `pts` its volume line [[t, level], ...] in seconds of the recording, level
     0..1 (`vol` when there are no points). It plays unbroken through the cuts: from `at` on it advances with video time, and
     the line is straight between its points in video time. Gain = level squared. vc.py holds the same rule (snd_norm,
     snd_video, snd_at), tested through Node. */
  function sndNorm(S) {
    if (!S || typeof S !== "object" || !S.src) return null;
    const n = (v, d) => (v != null && isFinite(+v) ? +v : d), c01 = (v) => Math.max(0, Math.min(1, v));
    const at = Math.max(0, n(S.at, 0)), pts = (Array.isArray(S.pts) ? S.pts : []).filter((p) => Array.isArray(p) && isFinite(+p[0]) && isFinite(+p[1]))
      .map((p) => [Math.max(0, +p[0]), c01(+p[1])]).sort((x, y) => x[0] - y[0]);
    return { src: String(S.src), name: String(S.name || ""), parts: n(S.parts, 0), len: Math.max(0, n(S.len, 0)), at, in: Math.max(0, n(S.in, 0)),
      end: S.end == null || !isFinite(+S.end) ? null : Math.max(at, +S.end), loop: +S.loop ? 1 : 0, vol: c01(n(S.vol, 0.5)), pts };
  }
  /* the same in video time: where it starts and stops, and the line's points */
  function sndVideo(S, cuts) {
    return { a: outTime(S.at, cuts), b: S.end == null ? Infinity : outTime(S.end, cuts), pts: S.pts.map((p) => [outTime(p[0], cuts), p[1]]) };
  }
  /* at video time v: is it sounding, where in the file, at what level and gain */
  function sndAtVideo(S, V, v) {
    const span = S.len - S.in; let on = span > 0.01 && v >= V.a && v < V.b, pos = S.in + (v - V.a);
    if (on && pos >= S.len) { if (S.loop) pos = S.in + ((pos - S.in) % span); else on = false; }
    let level = S.vol; const K = V.pts;
    if (K.length) {
      if (v <= K[0][0]) level = K[0][1]; else if (v >= K[K.length - 1][0]) level = K[K.length - 1][1];
      else for (let i = 1; i < K.length; i++) if (v <= K[i][0]) { const w = K[i][0] - K[i - 1][0]; level = w > 1e-9 ? K[i - 1][1] + ((K[i][1] - K[i - 1][1]) * (v - K[i - 1][0])) / w : K[i][1]; break; }
    }
    return { on, pos: on ? pos : 0, level, gain: on ? level * level : 0 };
  }
  /* at recording time t (S from sndNorm) */
  const sndAt = (S, t, cuts) => sndAtVideo(S, sndVideo(S, cuts), outTime(t, cuts));
  /* where it stops on the recording's time line */
  function sndEnd(S, cuts, dur) {
    if (S.end != null) return Math.min(dur, S.end);
    return S.loop ? dur : Math.min(dur, srcTime(outTime(S.at, cuts) + Math.max(0, S.len - S.in), cuts));
  }
  /* words added in the studio (P.adds): {place: {id, w, s, e}}, keyed by the place each takes among all the words once they are in */
  function normAdds(a) {
    const out = {};
    for (const [k, v] of Object.entries(a || {})) {
      const i = +k, w = v && String(v.w || "").replace(/\s+/g, " ").trim();
      if (!Number.isInteger(i) || i < 0 || !w) continue;
      const s = Math.max(0, +v.s || 0), e = Math.max(s + 0.04, +v.e || 0);
      out[i] = { id: String(v.id || "a" + i), w, s: r3(s), e: r3(e) };
    }
    return out;
  }
  /* every word's identity in order once the added words are in: "b<n>" for Claude's n-th word, "a<id>" for an added one. An added
     word's key is its place; past the end they follow in order */
  function order(n0, adds) {
    const keys = Object.keys(adds || {}).map(Number).filter((k) => Number.isInteger(k) && k >= 0).sort((a, b) => a - b), out = [];
    let b = 0, q = 0; const n = n0 + keys.length;
    for (let k = 0; k < n; k++) {
      if ((q < keys.length && keys[q] === k) || b >= n0) { const a = adds[keys[q++]]; out.push("a" + (a && a.id != null ? a.id : keys[q - 1])); }
      else out.push("b" + b++);
    }
    return out;
  }
  /* ---------- edits kept by the word they belong to (17 Dec 2026). In memory the studio and the engine count places; in the saved
     edits (v 2, `ids: 1`) everything kept by a word's place is keyed by the word's permanent identity, so nothing can land on
     another word when words are added, the file is read again, or Claude re-times the captions.
     A word of Claude's is `w.id`, or "<rev>.<index>" until the pipeline has written ids (notes.py apply writes them and carries
     them on); a word added in the studio is "a<its id>", and keeps that identity when Claude puts it into the captions.
     tools/vc.py word_ids / edits_places must agree (tested through Node). */
  const ID_MAPS = ["edits", "thEdits", "marks", "times", "breaks", "punctAdd"], ID_RANGES = ["spans", "styles"];
  function wordIds(cap) { const r = (cap && cap.rev) || 1; return (((cap && cap.data && cap.data.words) || [])).map((w, k) => (w && w.id != null ? String(w.id) : r + "." + k)); }
  /* a look with its recording's edits (places) -> the same by identity; F: every word's identity in its order */
  function paramsIds(P, W) {
    const adds = (P && P.adds) || {}, F = order(W.length, adds).map((x) => (x[0] === "b" ? W[+x.slice(1)] : x)), base = new Set(W);
    const by = (o) => { const out = {}; for (const [k, v] of Object.entries(o || {})) { const x = F[+k]; if (Number.isInteger(+k) && x != null) out[x] = v; } return out; };
    const byId = {}; for (const [q, a] of Object.entries(adds)) byId["a" + (a && a.id != null ? a.id : q)] = a;
    const list = []; F.forEach((x, k) => { const a = byId[x]; if (x[0] !== "a" || base.has(x) || !a) return; list.push({ id: x.slice(1), w: a.w, s: a.s, e: a.e, after: k ? F[k - 1] : "" }); });
    const p2 = Object.assign({}, P, { adds: list });
    ID_MAPS.forEach((k) => { if (P[k] && typeof P[k] === "object") p2[k] = by(P[k]); });
    ID_RANGES.forEach((k) => { if (Array.isArray(P[k])) p2[k] = P[k].map((r) => (F[r.a] != null && F[r.b] != null ? Object.assign({}, r, { a: F[r.a], b: F[r.b] }) : null)).filter(Boolean); });
    if (Array.isArray(P.sunHolds)) p2.sunHolds = P.sunHolds.map((i) => F[i]).filter((x) => x != null);
    return { P: p2, by };
  }
  /* the edits as the studio holds them (places, at the captions' rev) -> as they are saved (identities) */
  function idsDoc(doc, cap) {
    const W = wordIds(cap), r = paramsIds(doc.params || {}, W), out = Object.assign({}, doc, { v: 2, ids: 1, params: r.P, fixes: r.by(doc.fixes), fixLog: r.by(doc.fixLog) });
    if (doc.render && doc.render.params) out.render = Object.assign({}, doc.render, { params: paramsIds(doc.render.params, W).P });
    return out;
  }
  /* the same by identity -> places in these captions. An added word Claude has since put into the captions is one of its words
     now; whatever belongs to a word that is gone goes with it; an added word whose neighbour is gone is placed by its time. */
  function paramsPlaces(P, cap, W, words) {
    const have = new Set(W), seq = W.map((x, k) => ({ x, s: +words[k].s || 0 })), adds = {};
    (Array.isArray(P.adds) ? P.adds : []).forEach((a) => {
      if (!a || a.id == null || !String(a.w || "").trim()) return; const x = "a" + a.id; if (have.has(x) || seq.some((q) => q.x === x)) return;
      let at = a.after === "" ? -1 : seq.findIndex((q) => q.x === a.after);
      if (a.after !== "" && at < 0) { at = -1; for (let k = 0; k < seq.length; k++) if (seq[k].s <= (+a.s || 0)) at = k; }
      seq.splice(at + 1, 0, { x, s: +a.s || 0, a });
    });
    const at = new Map(seq.map((q, k) => [q.x, k]));
    seq.forEach((q, k) => { if (q.a) adds[k] = { id: String(q.a.id), w: q.a.w, s: q.a.s, e: q.a.e }; });
    const by = (o) => { const out = {}; for (const [x, v] of Object.entries(o || {})) if (at.has(x)) out[at.get(x)] = v; return out; };
    const p1 = Object.assign({}, P, { adds });
    ID_MAPS.forEach((k) => { if (P[k] && typeof P[k] === "object") p1[k] = by(P[k]); });
    ID_RANGES.forEach((k) => { if (Array.isArray(P[k])) p1[k] = P[k].map((r) => (at.has(r.a) && at.has(r.b) && at.get(r.a) <= at.get(r.b) ? Object.assign({}, r, { a: at.get(r.a), b: at.get(r.b) }) : null)).filter(Boolean); });
    if (Array.isArray(P.sunHolds)) p1.sunHolds = P.sunHolds.map((x) => at.get(x)).filter((i) => i != null);
    return { P: p1, at, seq, by };
  }
  /* the saved edits (identities) -> places in these captions. A correction Claude has applied (cap.applied.fixes, or the word now
     reads as corrected) is done. Edits saved by place (v 1) come back as they are. */
  function placesDoc(doc, cap) {
    if (!doc || doc.v !== 2 || !doc.ids) return doc;
    const words = (cap && cap.data && cap.data.words) || [], W = wordIds(cap), done = (cap && cap.applied && cap.applied.fixes) || {};
    const r = paramsPlaces(doc.params || {}, cap, W, words), fixes = {};
    for (const [x, v] of Object.entries(doc.fixes || {})) {
      if (!r.at.has(x) || typeof v !== "string") continue; const k = r.at.get(x);
      if (x in done && done[x] === v) continue;                                                   // Claude has applied it
      if (!r.seq[k].a && v !== "" && v === String(words[W.indexOf(x)].w || "").trim()) continue;   // the word reads so already
      fixes[k] = v;
    }
    const out = Object.assign({}, doc, { v: 1, base: (cap && cap.rev) || 1, params: r.P, fixes, fixLog: r.by(doc.fixLog) }); delete out.ids;
    if (doc.render && doc.render.params) out.render = Object.assign({}, doc.render, { params: paramsPlaces(doc.render.params, cap, W, words).P });
    return out;
  }
  /* Claude's words with the added ones in their places: an added word is a word like any other (no letter timing, so its letters
     share its time by the sound), each pause around it measured again, and the glossary terms' places moved along */
  function expand(data, adds) {
    const keys = Object.keys(adds || {}).filter((k) => Number.isInteger(+k) && +k >= 0);
    if (!data || !Array.isArray(data.words) || !keys.length) return data;
    const W = data.words, ids = order(W.length, adds), byId = {}, pos = new Array(W.length), words = [];
    for (const k of keys) { const a = adds[k]; byId["a" + (a && a.id != null ? a.id : k)] = a; }
    ids.forEach((x, k) => {
      if (x[0] === "b") { const b = +x.slice(1); pos[b] = k; words.push(W[b]); return; }
      const a = byId[x] || {}, s = Math.max(0, +a.s || 0), e = Math.max(s + 0.04, +a.e || 0);
      words.push({ w: " " + String(a.w || "").replace(/\s+/g, " ").trim(), s: r3(s), e: r3(e), p: 1, added: String(a.id != null ? a.id : k) });
    });
    for (let k = 0; k < words.length; k++) {
      const prev = words[k - 1], d = words[k];
      if (!(d.added || (prev && prev.added))) continue;
      const g = prev ? r3(Math.max(0, d.s - prev.e)) : r3(d.s);
      if (g !== d.gap) words[k] = Object.assign({}, d, { gap: g });
    }
    const terms = (data.terms || []).map((t) => Object.assign({}, t, { occ: (t.occ || []).map(([a, n]) => {
      const x = pos[a], y = pos[a + n - 1]; return x == null || y == null ? null : [x, y - x + 1]; }).filter(Boolean) }));
    return Object.assign({}, data, { words, terms });
  }
  /* video time -> recording time */
  function srcTime(T, cuts) { let t = T; for (const c of cuts || []) { if (t >= c[0]) t += c[1] - c[0]; else break; } return t; }
  /* the words where they now sit: moved words take their new start and end (their letters keep their places in proportion), and
     each word's gap (the pause before it) is measured as the video plays it, without the cuts. Applying it twice changes nothing. */
  function timed(data, P) {
    const times = (P && P.times) || {}, cuts = (P && P.cuts) || [];
    if (!Object.keys(times).length && !cuts.length) return data;
    envelope(data);
    const words = data.words.map((d, i) => {
      const t = times[i]; if (!t) return d;
      const k = (t[1] - t[0]) / Math.max(0.001, d.e - d.s), c = Object.assign({}, d, { s: t[0], e: t[1] });
      if (Array.isArray(d.lo) && Math.abs(k - 1) > 1e-6) c.lo = d.lo.map((v) => Math.round(v * k));
      return c;
    });
    for (let i = 1; i < words.length; i++) {
      if (!cuts.length && !times[i] && !times[i - 1]) continue;
      const g = r3(Math.max(0, outTime(words[i].s, cuts) - outTime(words[i - 1].e, cuts)));
      if (g !== words[i].gap) { if (words[i] === data.words[i]) words[i] = Object.assign({}, words[i]); words[i].gap = g; }
    }
    return Object.assign({}, data, { words });
  }
  // ---------- color
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hex = (h) => { h = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); };
  const toHex = (c) => "#" + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * k)); };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = (h) => { const [r, g, b] = hex(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function oklch(L, C, Hdeg) {
    const h = (Hdeg * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
    const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      bb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
    const enc = (x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(x, 0), 1 / 2.4) - 0.055);
    const out = [r, g, bb]; return { rgb: out.map(enc), ok: out.every((x) => x >= -0.001 && x <= 1.001) };
  }
  function hueOf(h) {
    const [r, g, b] = hex(h).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 1e-6) return -1;
    let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (H * 60 + 360) % 360;
  }
  /* n distinct theme colors that read against the palette background (>= 3:1), hues spread by the golden angle */
  function themeColors(pal, n) {
    const dark = lum(pal.bg) < 0.25, bgH = hueOf(pal.bg), out = [];
    let h = (hueOf(pal.accent) + 360) % 360, tries = 0;
    while (out.length < n && tries < n * 12) {
      tries++; const hh = h; h = (h + 137.508) % 360;
      if (bgH >= 0 && Math.min(Math.abs(hh - bgH), 360 - Math.abs(hh - bgH)) < 28 && lum(pal.bg) > 0.03 && lum(pal.bg) < 0.6) continue;
      let L = dark ? 0.84 : 0.47, C = 0.15, col = null;
      for (let k = 0; k < 40; k++) {
        let o = oklch(L, C, hh); let c2 = C; while (!o.ok && c2 > 0.02) { c2 -= 0.01; o = oklch(L, c2, hh); }
        const hx = toHex(o.rgb);
        if (contrast(hx, pal.bg) >= 3.2) { col = hx; break; }
        L += dark ? 0.015 : -0.015; if (L < 0.12 || L > 0.97) break;
      }
      if (col && !out.some((c) => contrast(c, col) < 1.12 && Math.abs(hueOf(c) - hueOf(col)) < 20)) out.push(col);
    }
    while (out.length < n) out.push(pal.accent);
    return out;
  }
  /* a theme's own color, from its Notion color name: same hue in every recording, lightness chosen to read on the palette.
     [hue, most chroma]: brown is a muted orange and gray nearly neutral, so they stay apart from orange and blue;
     Notion's "default" (no color) gets teal, a hue no other Notion color uses */
  const NOTION_COL = { red: [27, 0.17], orange: [62, 0.17], yellow: [95, 0.16], green: [145, 0.16], blue: [255, 0.16], purple: [305, 0.16],
    pink: [350, 0.16], brown: [38, 0.07], gray: [250, 0.025], default: [195, 0.13] };
  function hueColor(pal, hh, cmax) {
    // search lighter and darker from the usual starting lightness; keep whichever passes contrast with more color left in it
    const dark = lum(pal.bg) < 0.25, best = [];
    for (const dir of dark ? [1, -1] : [-1, 1]) {
      let L = dir > 0 ? 0.84 : 0.47;
      if (dir > 0 && !dark) L = 0.9; if (dir < 0 && dark) L = 0.42;
      for (let k = 0; k < 60; k++) {
        let C = cmax, o = oklch(L, C, hh); while (!o.ok && C > 0.02) { C -= 0.01; o = oklch(L, C, hh); }
        const hx = toHex(o.rgb);
        if (contrast(hx, pal.bg) >= 3.2) { best.push({ hx, C }); break; }
        L += dir * 0.015; if (L < 0.08 || L > 0.98) break;
      }
    }
    if (!best.length) return null;
    return (best.length > 1 && best[1].C > best[0].C + 0.03 ? best[1] : best[0]).hx;
  }
  /* on the Sunset ground the words stand in the picture, which runs from gold to night: the lighter of the palette's two inks
     becomes the ink, measured against a dark ground (the scene lights them, and keeps their contrast, in sunset.js) */
  function onPicture(pal) {
    const ink = lum(pal.bg) > lum(pal.ink) ? pal.bg : pal.ink;
    return { bg: "#14100f", ink, neutral: mix(ink, "#14100f", 0.45), accent: pal.accent };
  }
  function themePalette(pal, names, colors) {
    const gold = themeColors(pal, Math.max(8, names.length));
    return names.map((n, i) => { const c = NOTION_COL[(colors || [])[i]]; return (c && hueColor(pal, c[0], c[1])) || gold[i % gold.length]; });
  }
  /* a studio theme edit: a theme name (new), "" = no theme, or an index into data.themes (older edits) */
  function themeIndex(te, themes) {
    if (te == null) return undefined;
    if (typeof te === "number") return te < 0 ? null : te;
    if (te === "") return null;
    const k = themes.indexOf(te); return k >= 0 ? k : undefined;
  }
  // ---------- data helpers
  const b64 = (s) => { const bin = (typeof atob !== "undefined" ? atob : (x) => Buffer.from(x, "base64").toString("binary"))(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  function envelope(data) {
    if (data._env) return data._env;
    const e = data.env || { hz: 50, loud: "", pitch: "" };
    data._env = { hz: e.hz, loud: b64(e.loud), pitch: b64(e.pitch) };
    return data._env;
  }
  const loudAt = (env, t) => { const i = Math.floor(t * env.hz); return i >= 0 && i < env.loud.length ? env.loud[i] / 255 : 0; };
  const pitchAt = (env, t) => { const i = Math.floor(t * env.hz); const v = i >= 0 && i < env.pitch.length ? env.pitch[i] : 0; return v ? (v - 128) / 8 : null; };
  /* letters for a word that has no letter timing of its own (a correction made in the studio, or older captions): its time is
     shared evenly among its letters, and each letter takes the loudest moment and the middle pitch of its share of the sound.
     Punctuation goes with the letter beside it. So a corrected word of any length is measured at the weight and size it is
     drawn at while spoken, and its width follows its letters. Returns per character [onset offset (s), loudness 0-1, pitch]. */
  function guessLetters(d, chars, env) {
    if (!env || !env.loud || !env.loud.length || !chars.length) return null;
    const isL = chars.map((c) => /[\p{L}\p{N}]/u.test(c)), n = isL.filter(Boolean).length, all = !n;
    const dur = Math.max(0.02, d.e - d.s), N = all ? chars.length : n;
    const at = (j) => {
      const t0 = d.s + (dur * j) / N, t1 = d.s + (dur * (j + 1)) / N;
      const f0 = Math.max(0, Math.floor(t0 * env.hz)), f1 = Math.min(env.loud.length, Math.max(f0 + 1, Math.ceil(t1 * env.hz)));
      let pk = 0; const ps = [];
      for (let f = f0; f < f1; f++) { if (env.loud[f] > pk) pk = env.loud[f]; const v = env.pitch[f]; if (v) ps.push(v); }
      ps.sort((x, y) => x - y);
      return [t0 - d.s, pk / 255, ps.length ? (ps[ps.length >> 1] - 128) / 8 : null];
    };
    let j = -1, cur = null;
    return chars.map((c, k) => {
      if (all || isL[k]) { j++; cur = at(j); }
      else if (!cur) cur = at(0);  // punctuation before the first letter goes with it
      return cur;
    });
  }
  function displayText(s, P) {
    let t = s.trim();
    if (!P.punct) t = t.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "") || t;
    if (P.textCase === "lower") t = t.toLowerCase(); else if (P.textCase === "upper") t = t.toUpperCase();
    return t;
  }
  // ---------- syntax (read from the transcript's own text, before a look lowercases it or hides punctuation)
  const ABBR = /^(mr|mrs|ms|dr|prof|st|vs|etc|cf|no|vol|approx|e\.g|i\.e)\.$/i;
  const bare = (w) => String((w && (w.raw != null ? w.raw : w.text)) || "").trim().replace(/["'”’)\]]+$/u, "");
  function sentenceEnd(w, nx) {  // does a sentence end after w (nx: the word that follows)?
    const t = bare(w);
    if (/[?!]$/.test(t)) return true;
    if (!/[.…]$/.test(t) || ABBR.test(t)) return false;
    // a period or ellipsis ends it when the next word opens a sentence (capital letter or digit); "the... the" carries on
    return !nx || /^["'“‘(\[]*[\p{Lu}\p{N}]/u.test(String(nx.raw != null ? nx.raw : nx.text).trim());
  }
  const clauseEnd = (w) => { const t = bare(w); return /[,;:—–…]$/.test(t) || /\.\.$/.test(t) || /^[-—–]+$/.test(t); };
  const ease = (p) => 1 - Math.pow(1 - clamp(p, 0, 1), 3); // decelerate, no overshoot

  // ---------- scene
  /* stretches: sorted, inside the recording, not overlapping (a later one that overlaps an earlier one is dropped) */
  function normSpans(list, n) {
    const out = []; let end = -1;
    (Array.isArray(list) ? list : []).map((x) => Object.assign({}, x, { a: Math.max(0, Math.floor(+x.a)), b: Math.min(n - 1, Math.floor(+x.b)) }))
      .filter((x) => x.a <= x.b && x.look).sort((x, y) => x.a - y.a)
      .forEach((x) => { if (x.a > end) { out.push(x); end = x.b; } });
    return out;
  }
  /* the voice's processing, shared by the studio (sound.js, Web Audio) and the render (vc.py voice_chain, ffmpeg): high and low
     pass (Hz), low and high shelves [Hz, dB], a peak [Hz, dB, octaves], soft drive (0..1), compression [threshold dB, ratio],
     a reverb [seconds, wet 0..1] from a seeded impulse (the same noise in both), and a gain in dB */
  const VOICE_FX = {
    clean: { name: "clean", note: "The voice as recorded." },
    warm: { name: "warm", note: "Fuller low end, softer top, gently levelled.", hp: 70, low: [200, 3], high: [6000, -2.5], comp: [-22, 3] },
    close: { name: "close", note: "Near the ear: presence, body and firm levelling.", hp: 80, low: [150, 2.5], peak: [4000, 3, 0.8], comp: [-26, 5] },
    radio: { name: "radio", note: "A narrow band with a little grit, like a small speaker.", hp: 320, lp: 3400, peak: [1500, 5, 1], drive: 0.35, comp: [-24, 4] },
    room: { name: "room", note: "A small room around the voice.", hp: 60, rev: [0.7, 0.2] },
    hall: { name: "hall", note: "A long, high space.", hp: 60, rev: [2.8, 0.32] },
    field: { name: "field", note: "Across the meadow: duller, further, with the evening's air around it.", hp: 120, lp: 5500, high: [4000, -4], rev: [1.6, 0.38], gain: -3 },
  };
  /* the dials under the presets: each one, left alone (null), keeps the preset's value; moved, it sets that part of the voice. A
     preset chosen again sets them all back. f: the part of the processing it sets; off: the value at which that part is left out. */
  const VOICE_DIALS = [
    { key: "voiceHp", label: "low\u00a0cut", min: 20, max: 400, step: 5, off: 20, unit: " Hz", tip: "Takes away the rumble and boom under the voice. Off at the left." },
    { key: "voiceBody", label: "body", min: -12, max: 12, step: 0.5, off: 0, unit: " dB", tip: "The chest of the voice, around 180 Hz: fuller to the right, thinner to the left." },
    { key: "voicePres", label: "presence", min: -12, max: 12, step: 0.5, off: 0, unit: " dB", tip: "The middle where words become clear, around 3.5 kHz: nearer to the right, further to the left." },
    { key: "voiceAir", label: "air", min: -12, max: 12, step: 0.5, off: 0, unit: " dB", tip: "The breath and sparkle on top, from 6 kHz: brighter to the right, darker to the left." },
    { key: "voiceLp", label: "high\u00a0cut", min: 2000, max: 20000, step: 100, off: 20000, unit: " Hz", tip: "Closes the top: a telephone toward the left. Off at the right." },
    { key: "voiceGrit", label: "grit", min: 0, max: 1, step: 0.05, off: 0, unit: "", tip: "A soft saturation, like a small speaker pushed a little." },
    { key: "voiceLevel", label: "level", min: 0, max: 1, step: 0.05, off: 0, unit: "", tip: "Compression: quiet words lifted toward loud ones, so the voice sits steady. Off at the left." },
    { key: "voiceSpace", label: "space", min: 0, max: 0.6, step: 0.02, off: 0, unit: "", tip: "How much of the room around the voice is heard. Off at the left." },
    { key: "voiceSize", label: "size", min: 0.2, max: 4, step: 0.1, off: null, unit: " s", tip: "How long the room rings: a booth at the left, a cathedral at the right." },
    { key: "voiceGain", label: "gain", min: -12, max: 6, step: 0.5, off: 0, unit: " dB", tip: "The processed voice's level." },
  ];
  /* a dial's value as the preset has it */
  function dialOf(F, key) {
    switch (key) {
      case "voiceHp": return F.hp || 20; case "voiceLp": return F.lp || 20000;
      case "voiceBody": return F.low ? F.low[1] : 0; case "voicePres": return F.peak ? F.peak[1] : 0; case "voiceAir": return F.high ? F.high[1] : 0;
      case "voiceGrit": return F.drive || 0; case "voiceLevel": return F.comp ? clamp((F.comp[1] - 1) / 5, 0, 1) : 0;
      case "voiceSpace": return F.rev ? F.rev[1] : 0; case "voiceSize": return F.rev ? F.rev[0] : 1.2; case "voiceGain": return F.gain || 0;
    }
    return 0;
  }
  const dialSet = (P) => VOICE_DIALS.some((d) => P && P[d.key] != null && P[d.key] !== "");
  /* the voice's processing: the preset (P.voiceFx) with every dial that was moved over it; {} = the voice as recorded */
  function voiceSpec(P) {
    const F0 = VOICE_FX[(P && P.voiceFx) || "clean"] || VOICE_FX.clean, F = {};
    for (const k of ["hp", "lp", "low", "high", "peak", "drive", "comp", "rev", "gain"]) if (F0[k] != null) F[k] = Array.isArray(F0[k]) ? F0[k].slice() : F0[k];
    const v = (k) => (P && P[k] != null && P[k] !== "" ? +P[k] : null);
    let x;
    if ((x = v("voiceHp")) != null) { if (x <= 20) delete F.hp; else F.hp = x; }
    if ((x = v("voiceLp")) != null) { if (x >= 20000) delete F.lp; else F.lp = x; }
    if ((x = v("voiceBody")) != null) { if (!x) delete F.low; else F.low = [F0.low ? F0.low[0] : 180, x]; }
    if ((x = v("voicePres")) != null) { if (!x) delete F.peak; else F.peak = [F0.peak ? F0.peak[0] : 3500, x, F0.peak ? F0.peak[2] : 1]; }
    if ((x = v("voiceAir")) != null) { if (!x) delete F.high; else F.high = [F0.high ? F0.high[0] : 6000, x]; }
    if ((x = v("voiceGrit")) != null) { if (!x) delete F.drive; else F.drive = x; }
    if ((x = v("voiceLevel")) != null) { if (!x) delete F.comp; else F.comp = [Math.round((-10 - 20 * x) * 10) / 10, Math.round((1 + 5 * x) * 100) / 100]; }
    const wet = v("voiceSpace"), size = v("voiceSize");
    if (wet != null || size != null) { const w = wet != null ? wet : F0.rev ? F0.rev[1] : 0, sz = size != null ? size : F0.rev ? F0.rev[0] : 1.2; if (!w) delete F.rev; else F.rev = [sz, w]; }
    if ((x = v("voiceGain")) != null) { if (!x) delete F.gain; else F.gain = x; }
    return F;
  }
  /* the voice in space: a small binaural model shared by the studio (sound.js, Web Audio) and the render (vc.py spatialize), so both
     place it alike. It is a model built from textbook cues, not a measured head: the delay between the ears (Woodworth's formula,
     head radius 8.75 cm), the far ear's high frequencies shaded by the head, an outer-ear notch that climbs in frequency as the source
     rises and a lift near 8 kHz that reads as above, and for distance a quieter, duller voice with more of the room around it. As the
     evening darkens (the hour u, 0..1) the voice climbs spRise × 55° and draws away to (1 + 5 spRise) times its distance. */
  const SPATIAL_DIALS = [
    { key: "spAz", label: "left·right", min: -90, max: 90, step: 1, unit: "°", tip: "Where the voice starts: left of you at the left, right of you at the right." },
    { key: "spEl", label: "height", min: -30, max: 60, step: 1, unit: "°", tip: "Where the voice starts: below the ear at the left, above at the right." },
    { key: "spDist", label: "distance", min: 0.5, max: 10, step: 0.1, unit: " m", tip: "How far away the voice starts." },
    { key: "spRise", label: "rise", min: 0, max: 1, step: 0.05, unit: "", tip: "How far the voice climbs into the sky and draws away as the evening darkens. Nothing at the left." },
    { key: "spDrift", label: "drift", min: 0, max: 1, step: 0.05, unit: "", tip: "A slow wander left and right, about once every 45 seconds." },
    { key: "spRoom", label: "room", min: 0, max: 1, step: 0.05, unit: "", tip: "How much of the space around the voice grows as it draws away." },
  ];
  const num = (v, d) => (v == null || v === "" || isNaN(+v) ? d : +v);
  /* where the voice is at hour u and time t (seconds of the recording) */
  function spatialAt(P, u, t) {
    const rise = clamp(num(P.spRise, 0.6), 0, 1), dr = clamp(num(P.spDrift, 0), 0, 1);
    return { az: clamp(num(P.spAz, 0) + dr * 35 * Math.sin((2 * Math.PI * t) / 45), -90, 90), el: clamp(num(P.spEl, 0) + rise * clamp(u, 0, 1) * 55, -30, 90),
      dist: Math.max(0.3, num(P.spDist, 1.2) * (1 + rise * clamp(u, 0, 1) * 5)) };
  }
  /* what the model does to each ear for a place: delays (s), the far ear's shading (dB at 1.5 kHz), the outer-ear notch (Hz, dB),
     the lift above (dB at 8 kHz), the level, the air (lowpass Hz) and the room's share */
  function spatialParams(pos, room) {
    const th = (Math.abs(pos.az) * Math.PI) / 180, itd = (0.0875 / 343) * (th + Math.sin(th)), sh = -12 * Math.sin(th), right = pos.az >= 0;
    const e = clamp(pos.el, -30, 90), up = clamp(e / 60, 0, 1);
    const q = { dL: right ? itd : 0, dR: right ? 0 : itd, shL: right ? sh : 0, shR: right ? 0 : sh,
      notchF: 6000 + 5000 * clamp((e + 30) / 120, 0, 1), notchG: -9 * (1 - 0.6 * up), lift: 6 * up,
      gain: Math.min(1, 1.2 / pos.dist), air: Math.max(2500, Math.min(20000, 20000 * Math.sqrt(1.2 / pos.dist))),
      wet: clamp(num(room, 0.5), 0, 1) * 0.8 * clamp((pos.dist - 1) / (pos.dist + 3), 0, 1) };
    q.gL = q.gain * Math.pow(10, (0.3 * q.shL) / 20); q.gR = q.gain * Math.pow(10, (0.3 * q.shR) / 20);   // the head's shade at every pitch, a little (about 3.6 dB at the side)
    return q;
  }
  /* the evening's sound: field recordings by klankbeeld (freesound.org/people/klankbeeld, Attribution 4.0), one bed per phase of the
     sunset (u: the hour it belongs to; afterglow has none of its own since 189324, which has a fly buzzing close, was taken out, so
     low sun and dusk meet across it), crossfaded as the hour moves; files in sounds/klankbeeld/<id>.mp3, or the Freesound preview */
  const BEDS = [
    { id: 240108, u: 0, gain: 0.9, title: "meadow-land summer ambience NL 140603_0262", note: "afternoon meadow, birds in the trees, buzzing insects" },
    { id: 238734, u: 0.28, gain: 1, title: "meadow near city NL Moerputten 140525_0254", note: "a reserve just before sunset, birdsong everywhere" },
    { id: 639744, u: 0.74, gain: 1.1, title: null, note: "a quiet polder on a summer evening, insects and crickets, Hedikhuizen" },
    { id: 690282, u: 1, gain: 1.2, title: "village field night 1051PM 220811_0495", note: "far crickets, light wind in the corn" },
  ];
  const bedUrl = (b, q = "hq") => `https://cdn.freesound.org/previews/${Math.floor(b.id / 1000)}/${b.id}_1648170-${q}.mp3`;
  /* each bed's weight at hour u: a tent between its neighbours' hours (the weights sum to 1) */
  function bedWeights(u) { u = clamp(u, 0, 1); return BEDS.map((b, i) => { const a = i ? BEDS[i - 1].u : -1, c = i < BEDS.length - 1 ? BEDS[i + 1].u : 2;
    return u <= b.u ? (u <= a ? 0 : (u - a) / (b.u - a)) : u >= c ? 0 : (c - u) / (c - b.u); }); }
  /* styled words (P.styles: [{id, a, b, set}]): words a..b keep their place in the captions but are drawn with the keys in set
     (type, colour, size, voice, motion); the caption's own keys (where it sits, how much shows, the ground) stay the look's.
     Ranges never overlap; the first one wins. */
  const CAPTION_KEYS = ["placement", "align", "snap", "frame", "width", "lineHeight", "position", "maxLines", "pauseBreak", "hold", "phrasing", "trace", "cards", "fillers"];
  const WHOLE_KEYS = ["preset", "aspect", "stage", "vvTheme", "vvIdiom", "vvVoice", "voiceFx", "voiceAmt", "voiceHp", "voiceBody", "voicePres", "voiceAir", "voiceLp", "voiceGrit", "voiceLevel", "voiceSpace", "voiceSize", "voiceGain", "spOn", "spAz", "spEl", "spDist", "spRise", "spDrift", "spRoom", "upcoming", "history", "grain", "decayFloor", "hairlines", "deckOn", "denoise", "anchor", "region", "palObj"];
  const wordKey = (k) => !CAPTION_KEYS.includes(k) && !WHOLE_KEYS.includes(k) && !k.startsWith("sun") && !PER_RECORDING.includes(k) && k[0] !== "_";
  function normStyles(list, n) {
    const out = []; let end = -1;
    (Array.isArray(list) ? list : []).map((x) => Object.assign({}, x, { a: Math.max(0, Math.floor(+x.a)), b: Math.min(n - 1, Math.floor(+x.b)) }))
      .filter((x) => x.a <= x.b && x.set && typeof x.set === "object").sort((x, y) => x.a - y.a)
      .forEach((x) => { if (x.a > end) { out.push(x); end = x.b; } });
    return out;
  }
  /* a stretch's look: its own recipe, with what belongs to the recording (word edits, themes, marks, format, slides) kept */
  const PER_RECORDING = ["edits", "thEdits", "thOff", "marks", "aspect", "deck", "deckOn", "vvSeed", "spans", "styles", "sunKeys", "sunAuto", "sunArrangement", "sunRiverPath", "sunHolds", "times", "cuts", "squeeze", "breaks", "punctAdd", "adds", "snd"];
  function spanParams(P, sp, k) {
    const out = params(sp.look);
    PER_RECORDING.forEach((key) => { if (P[key] !== undefined) out[key] = P[key]; });
    out._seg = k;
    return out;
  }
  function buildScene(data, Pin, measure) {
    const P = params(Pin);
    if (+P.squeeze) P.cuts = cutsOf(P, data);
    const cuts = P.cuts, B = P.breaks, PA = P.punctAdd;
    data = timed(data, P);
    const [W, H] = ASPECTS[P.aspect] || ASPECTS["16:9"];
    const S = P.size * (Math.min(W, H) / 1080);
    const F = FONTS[P.font] || FONTS.Inter, [wmin, wmax] = F.w;
    const pal = P.palObj || (+P.sun ? onPicture(PALETTES[P.palette] || PALETTES.Blush) : PALETTES[P.palette] || PALETTES.Blush);
    // themes: the recording's list (glossary order) plus any theme a studio edit names that the list lacks
    const themes = (data.themes || []).slice(), tcolors = (data.themeColors || []).slice();
    Object.values(P.thEdits || {}).forEach((v) => { if (typeof v === "string" && v && !themes.includes(v)) { themes.push(v); tcolors.push(null); } });
    const tcol = themePalette(pal, themes, tcolors);
    const thOff = new Set(P.thOff || []);
    // styled words: each range's look (the scene's with the range's own keys over it), its palette and theme colours
    const QOf = new Array(data.words.length).fill(null);
    normStyles(P.styles, data.words.length).forEach((st) => {
      const set = {}; for (const [k, v] of Object.entries(st.set)) if (wordKey(k) && v !== undefined && v !== null) set[k] = v;
      if (!Object.keys(set).length) return;
      const Q = Object.assign({}, P, set); Q._k = clamp((+Q.size || P.size) / P.size, 0.2, 5);
      Q._F = FONTS[Q.font] || F; Q._pal = set.palette ? (+P.sun ? onPicture(PALETTES[Q.palette] || pal) : PALETTES[Q.palette] || pal) : pal;
      Q._tcol = set.palette ? themePalette(Q._pal, themes, tcolors) : null; Q._thr = Q.emphasis > 0 ? 2.4 - 1.7 * Q.emphasis : Infinity;
      for (let q = st.a; q <= st.b; q++) QOf[q] = Q;
    });
    // receding words: as close to the background as possible while keeping >= 3.4:1 contrast
    let neutral = pal.ink;
    for (let k = 0.05; k <= 0.75; k += 0.05) { const c = mix(pal.ink, pal.bg, k); if (contrast(c, pal.bg) >= 3.4) neutral = c; else break; }
    const env = envelope(data);
    const thr = P.emphasis > 0 ? 2.4 - 1.7 * P.emphasis : Infinity;
    const vertical = H > W;
    // safe box: YouTube Shorts UI keeps clear of right rail and bottom band on 9:16
    const box = vertical ? { x0: 60, x1: 888, y0: 288, y1: 1248 } : { x0: W * (1 - P.width) / 2, x1: W * (1 + P.width) / 2, y0: H * 0.08, y1: H * 0.9 };
    if (vertical) { const cx = (box.x0 + box.x1) / 2, hw = ((box.x1 - box.x0) / 2) * clamp(P.width / 0.76, 0.6, 1); box.x0 = cx - hw; box.x1 = cx + hw; }
    if (P.region) Object.assign(box, P.region);  // a stage hands the captions its own box (a caption plate)
    // a box set by hand on the picture: the lines keep inside it, and its height says how many lines it holds
    const fr = !(+P.sun === 3 && P.sunText === "river" && P.sunRiverMotion!=="original") && !P.region && P.frame && Array.isArray(P.frame[P.aspect]) && P.frame[P.aspect].length === 4 ? P.frame[P.aspect].map(Number) : null;
    if (fr) { box.x0 = fr[0] * W; box.y0 = fr[1] * H; box.x1 = fr[2] * W; box.y1 = fr[3] * H; }
    // Break phrases before projection so narrow reaches get shorter lines
    // instead of shrinking a full screen of type into the aerial channel.
    const riverText = +P.sun === 3 && P.sunText === "river" && !P.region;
    // The river page has a fixed typesetting measure. Width moves the
    // projected margins without rebreaking the transcript on each bend.
    const originalRiver=riverText && P.sunRiverMotion==="original";
    const channelWidth=H*[1.16,.63,.48][Math.round(clamp(+P.sunView||0,0,2))]*clamp(+P.sunChannel||1,.65,1.65);
    const maxW = originalRiver ? Math.min(box.x1-box.x0,Math.max(S*5,channelWidth))
      : riverText ? Math.min(W,H)*1.05 : box.x1-box.x0;
    const placement = P.placement;
    const align = P.snap === "left" || P.snap === "right" || P.snap === "center" ? P.snap : placement === "editorial" || placement === "ticker" ? "left" : P.align;
    const maxLines = placement === "ticker" ? 1 : fr ? clamp(Math.floor((box.y1 - box.y0) / (P.lineHeight * S) + 0.02), 1, 12) : P.maxLines;
    const wOf = (a, w, Q = P) => {
      const [w0, w1] = Q === P ? [wmin, wmax] : Q._F.w;
      let x = Q.weight + Q.weightAmt * (a - 0.55) * (w1 - w0) * 1.1;
      if (w.emph) x += 140; if (w.quiet) x -= 120; if (w.fn) x -= Q.recede * 90;
      return Math.round(clamp(x, w0, w1) / 10) * 10;
    };
    const sOf = (a, w, Q = P) => 1 + Q.sizeAmt * (a - 0.55) * 0.6 + (w.emph ? 0.05 : 0) - (w.fn ? Q.recede * 0.06 : 0);
    const neutralOf = (Q) => { if (Q === P || !Q._pal || Q._pal === pal) return neutral; if (Q._neu) return Q._neu; let c = Q._pal.ink;
      for (let k = 0.05; k <= 0.75; k += 0.05) { const m = mix(Q._pal.ink, pal.bg, k); if (contrast(m, pal.bg) >= 3.4) c = m; else break; } return (Q._neu = c); };
    const words = [], onsets = [];  // onsets: every letter's onset in order (running max), to find the letter being spoken
    // fillers (um, uh...) flagged in the data: hidden ones leave the layout entirely and neighbours take their cleaned text (wh)
    const hideF = P.fillers !== "show";
    // stretches: each stretch is a run of its own, and the words between stretches are runs of the base look. A scene holds only
    // its own runs (P._seg: the stretch it draws; none = the base look), and a phrase never crosses from one run to the next.
    const spans = normSpans(P.spans, data.words.length), seg = P._seg == null ? -1 : P._seg;
    const runOf = new Int32Array(data.words.length), runT = [], runK = [];
    { let r = -1, prev = null; const sOf = new Int16Array(data.words.length).fill(-1);
      spans.forEach((sp, k) => { for (let q = sp.a; q <= sp.b; q++) sOf[q] = k; });
      data.words.forEach((d, i) => { if (sOf[i] !== prev) { r++; prev = sOf[i]; runT.push(d.s); runK.push(sOf[i]); } runOf[i] = r; }); }
    let lastE = 0, capNext = false;
    data.words.forEach((d, i) => {
      if (d.fl && hideF) return;
      if (spans.length && runK[runOf[i]] !== seg) return;
      if (cuts.length && cutAt(cuts, (d.s + d.e) / 2)) return;  // cut out of the video, with its sound
      const Q = QOf[i] || P, qp = Q === P ? pal : Q._pal, qt = (Q !== P && Q._tcol) || tcol;
      let src = hideF && d.wh != null ? d.wh : d.w;
      const mk = markOf(src); let mark = P.marks[i] || mk.mark; src = mk.text;
      if (mark === "none") mark = null;
      // punctuation added in the studio follows the word; after an added sentence end the next word starts with a capital
      const pa = PA[i];
      if (capNext && P.textCase === "as-is") src = src.replace(/^(\s*)(\p{Ll})/u, (m, a, c) => a + c.toUpperCase());
      if (pa && src.trim()) src = src.replace(/\s+$/, "") + pa;
      const hy = /\p{L}[-‐‑]$/u.test(src.trim());  // a hyphen at the end joins the next word, with no space between
      let text = displayText(mark === "tag" ? src.toUpperCase() : src, Q); if (!text) return;
      if (hy && !/[-‐‑]$/.test(text)) text += "-";
      capNext = !!pa && /[.?!]$/.test(pa);
      const raw = src.trim(), off = Q.punct ? 0 : raw.length - raw.replace(/^[^\p{L}\p{N}']+/u, "").length;
      const ed = P.edits[i];
      // pauses count a hidden filler as speech (phrasing matches the shown version); sentence breaks use the visible gap
      const vgap = Math.max(0, d.s - lastE); lastE = d.e;
      const pw = words[words.length - 1], bj = B[i];
      const glue = !!(pw && pw.run === runOf[i] && (bj === -1 || (bj == null && (pw.hy || /^[-‐‑]\p{L}/u.test(text)))));
      const w = { i, text, raw, s: d.s, e: d.e, gap: d.gap || 0, vgap, hy, glue, fn: (!!d.fn || !!d.fl) && ed !== "emph" && ed !== "normal", th: d.th, fl: !!d.fl,
        emph: ed === "emph" || (ed !== "normal" && ed !== "quiet" && !d.fn && (d.emph || 0) >= (Q === P ? thr : Q._thr)), quiet: ed === "quiet",
        pitch: d.pitch, slope: d.slope || 0, stretch: d.stretch || 0, p: d.p, mark, run: runOf[i] };
      // a marked word may speak in another voice: accent = the italic of P.accentFont, tag = P.tagFont
      if (mark === "accent") { w.fam = Q.accentFont || Q.font; w.style = (FONTS[w.fam] || {}).italic !== false ? "italic " : ""; w.fixW = (FONTS[w.fam] || F).w[0]; }
      else if (mark === "tag") { w.fam = Q.tagFont || Q.font; w.style = ""; w.fixW = (FONTS[w.fam] || F).w[0]; }
      if (Q !== P) { w.Q = Q; w.k = Q._k; if (!w.fam) w.fam = Q.font; }
      const te = themeIndex((P.thEdits || {})[i], themes);
      if (te !== undefined) { w.th = te; if (te != null) w.fn = false; }
      let color = qp.ink;
      if (w.th != null && thOff.has(themes[w.th])) w.th = null;
      if (w.th != null && Q.semantic > 0) color = mix(qp.ink, qt[w.th % qt.length], Q.semantic);
      else if (w.emph && Q.semantic <= 0) color = mix(qp.ink, qp.accent, 0.75);
      if (w.fn || w.quiet) color = mix(color, neutralOf(Q), Q.recede || (w.quiet ? 0.8 : 0));
      if (mark === "accent") { color = Q.accentColor || qp.accent; w.fn = false; }
      w.color = color;
      const em = S * (w.k || 1), sp = Q.stretch * Math.max(0, clamp(w.stretch, -1, 2.5)) * 0.045 * em;
      const chars = [...text];
      const lo = d.lo || [], lc = d.lc || "", la = d.la || [], lp = d.lp || [], sy = d.sy || [0];
      const shift = off, gl = lo.length ? null : guessLetters(d, chars, env);  // no letter timing (a studio correction): from the sound
      let x = 0, sIdx = 0;
      w.chars = chars.map((c, k) => {
        const kk = clamp(k + shift, 0, Math.max(0, lo.length - 1)), g = gl && gl[k];
        const a = g ? g[1] : la.length ? la[kk] / 255 : 0.55;
        while (sIdx + 1 < sy.length && sy[sIdx + 1] <= kk) sIdx++;
        const onset = d.s + (g ? g[0] : lo.length ? lo[kk] / 1000 : 0);
        const sOn = d.s + (lo.length ? lo[clamp(sy[sIdx], 0, lo.length - 1)] / 1000 : 0);
        const wt = w.fixW || wOf(a, w, Q), sc = w.fixW ? 1 : sOf(a, w, Q), size = em * sc;
        const cw = measure(c, w.fam || P.font, (w.style || "") + wt, size);
        const ch = { c, x, cw, a, wt, size, onset, sOn, cls: lc[kk] || "V", pit: g ? g[2] : lp.length && lp[kk] ? (lp[kk] - 128) / 8 : null };
        x += cw + sp;
        return ch;
      });
      w.chars.forEach((c, k) => { c.end = k + 1 < w.chars.length ? Math.max(c.onset + 0.04, w.chars[k + 1].onset) : w.e; });
      w.chars.forEach((c) => { c.gi = onsets.length; onsets.push(Math.max(c.onset, onsets.length ? onsets[onsets.length - 1] : 0)); });
      w.width = Math.max(0, x - sp);
      words.push(w);
    });
    const space = measure(" ", P.font, (FONTS[P.font] || F).w[1] < P.weight ? (FONTS[P.font] || F).w[1] : P.weight, S);
    const gapOf = (w) => (w.glue ? 0 : space);  // a joined word (after a hyphen, or joined in the studio) sits against the one before it
    /* add w to line L, or say it doesn't fit; a joined word that doesn't fit takes the word before it along to the next line */
    const fit = (L, w) => { if (L.width + gapOf(w) + w.width <= maxW) { L.words.push(w); L.width += gapOf(w) + w.width; return true; } return false; };
    const carry = (L, w) => {  // the words that start the next line: w, and the word it is joined to when that can move
      if (!w.glue || L.words.length < 2) return [w];
      const pw = L.words.pop(); L.width -= gapOf(pw) + pw.width; return [pw, w];
    };
    const lineOf = (ws) => ({ words: ws, width: ws.reduce((x, w, k) => x + w.width + (k ? gapOf(w) : 0), 0) });
    const brOf = (w) => (w.glue ? 0 : B[w.i] === -1 ? 0 : B[w.i]);  // 1 = the studio starts a phrase here, 0 = it keeps the word with the one before
    // ---- lines
    const lines = [];
    const newLine = (w, para) => { const L = { words: [w], width: w.width, para: !!para }; lines.push(L); return L; };
    let phrases = [], cur = null;
    const syntax = P.phrasing === "syntax";
    if (placement === "page") {
      let L = null;
      for (const w of words) {
        // a long silence starts a paragraph; with syntax phrasing, only where a sentence has ended
        const bk = brOf(w);
        const para = L && (bk === 1 || (bk !== 0 && w.gap >= Math.max(1.6, P.pauseBreak * 2.5) && (!syntax || sentenceEnd(L.words[L.words.length - 1], w))) || L.words[L.words.length - 1].run !== w.run);
        if (!L || para) { L = newLine(w, para); continue; }
        if (fit(L, w)) continue;
        L = Object.assign(lineOf(carry(L, w)), { para: false }); lines.push(L);
      }
      lines.forEach((L) => { L.start = L.words[0].s; L.end = L.words[L.words.length - 1].e; });
    } else if (syntax) {
      // syntax phrasing: each sentence is one phrase, whatever pauses fall inside it. A sentence too long for the lines on
      // screen splits at its last clause boundary (comma, colon, semicolon, dash, ellipsis) after at least three words,
      // else at the word that no longer fits.
      const flow = (ws) => {  // lay words into lines; null when they need more than maxLines
        const ls = []; let L = null;
        for (const w of ws) {
          if (L && fit(L, w)) continue;
          if (ls.length >= maxLines) return null;
          L = lineOf(L ? carry(L, w) : [w]); ls.push(L);
        }
        return ls;
      };
      let group = [];
      const close = () => { if (group.length) phrases.push({ words: group, lines: flow(group) || [{ words: group, width: group.reduce((x, w) => x + w.width, 0) }] }); group = []; };
      for (const w of words) {
        const bk = brOf(w);
        if (group.length && (bk === 1 || (bk !== 0 && sentenceEnd(group[group.length - 1], w)) || group[group.length - 1].run !== w.run)) close();
        if (!group.length || flow(group.concat(w))) { group.push(w); continue; }
        let cut = -1;
        for (let q = group.length - 1; q >= 2; q--) if (clauseEnd(group[q])) { cut = q; break; }
        if (cut < 0) { close(); group = [w]; continue; }
        const rest = group.slice(cut + 1); group = group.slice(0, cut + 1); close(); group = rest;
        if (!flow(group.concat(w))) close();
        group.push(w);
      }
      close();
    } else {
      for (const w of words) {
        const last = cur && cur.words[cur.words.length - 1];
        // a phrase starts at a pause or a sentence end, unless the studio set the join (P.breaks); a joined word never starts one
        const bk = brOf(w);
        const auto = w.gap >= P.pauseBreak || (cur && cur.words.length >= 3 && /[.?!…]["')\]]?$/.test(last.text) && w.vgap >= 0.12);
        const brk = !cur || last.run !== w.run || bk === 1 || (bk !== 0 && auto);
        if (!brk) {
          const L = cur.lines[cur.lines.length - 1];
          if (fit(L, w)) { cur.words.push(w); continue; }
          if (cur.lines.length < maxLines) { cur.lines.push(lineOf(carry(L, w))); cur.words.push(w); continue; }
          if (w.glue && L.words.length > 1) {  // full: the joined pair starts the next phrase together
            const ws = carry(L, w); cur.words.pop(); cur = { words: ws, lines: [lineOf(ws)] }; phrases.push(cur); continue;
          }
        }
        cur = { words: [w], lines: [{ words: [w], width: w.width }] }; phrases.push(cur);
      }
    }
    const pitchPx = P.lift * S * 0.07;
    const placeLine = (L, base, ref) => {
      let x = align === "left" ? box.x0 : align === "right" ? box.x1 - L.width : (box.x0 + box.x1 - L.width) / 2;
      L.words.forEach((w, k) => {
        if (k) x += gapOf(w);
        w.x = x; w.base = base; x += w.width;
        // pitch per letter: fill unvoiced letters from neighbours, smooth, then lift = word level + damped contour
        const pv = w.chars.map((c) => c.pit), n = pv.length, known = pv.map((v, k) => (v == null ? -1 : k)).filter((k) => k >= 0);
        if (ref == null || !known.length) { w.chars.forEach((c) => (c.dy = 0)); }
        else {
          const filled = pv.map((v, k) => {
            if (v != null) return v;
            let a = -1, b = -1; for (const q of known) { if (q < k) a = q; if (q > k && b < 0) b = q; }
            if (a < 0) return pv[b]; if (b < 0) return pv[a]; return pv[a] + ((pv[b] - pv[a]) * (k - a)) / (b - a);
          });
          const sm = filled.map((v, k) => (filled[Math.max(0, k - 1)] + 2 * v + filled[Math.min(n - 1, k + 1)]) / 4);
          const mean = sm.reduce((x, y) => x + y, 0) / n;
          const pp = w.Q ? w.Q.lift * S * w.k * 0.07 : pitchPx, sk = S * (w.k || 1);
          w.chars.forEach((c, k) => { c.dy = -clamp(((mean - ref) + 0.6 * clamp(sm[k] - mean, -3, 3)) * pp, -0.55 * sk, 0.55 * sk); });
        }
        w.rot = clamp((w.Q || P).tilt * w.slope * 0.5, -9, 9); w.ref = ref;
      });
    };
    const median = (arr) => { const a = arr.filter((v) => v != null).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
    const pitchLH = P.lineHeight * S, pitchLH0 = pitchLH;
    if (placement === "page") {
      lines.forEach((L) => { L.ref = median(L.words.flatMap((w) => w.chars.map((c) => c.pit))); placeLine(L, 0, L.ref); });
    } else {
      phrases.forEach((ph, k) => {
        ph.start = ph.words[0].s; ph.end = ph.words[ph.words.length - 1].e;
        ph.ref = median(ph.words.flatMap((w) => w.chars.map((c) => c.pit)));
        const n = ph.lines.length, pitchLH = pitchLH0 * Math.max(1, ...ph.words.map((w) => w.k || 1));   // larger styled words take more room
        let top;
        if (fr) top = placement === "ticker" ? box.y1 - pitchLH : placement === "editorial" ? box.y0 : (box.y0 + box.y1) / 2 - (n * pitchLH) / 2;
        else if (placement === "ticker") top = vertical ? box.y1 - pitchLH : H * 0.74;
        else if (placement === "editorial") top = vertical ? box.y0 + (box.y1 - box.y0) * 0.18 : H * clamp(P.position - 0.14, 0.1, 0.6);
        else if (P.region) top = P.anchor === "bottom" ? box.y1 - n * pitchLH : (box.y0 + box.y1) / 2 - (n * pitchLH) / 2;
        else top = (vertical ? box.y0 + (box.y1 - box.y0) * P.position : H * P.position) - (n * pitchLH) / 2;
        ph.lines.forEach((L, li) => placeLine(L, top + (li + 0.75) * pitchLH, ph.ref));
        ph.top = top; ph.bottom = top + n * pitchLH;
        ph.x0 = Math.min(...ph.lines.map((L) => L.words[0].x)); ph.x1 = Math.max(...ph.lines.map((L) => L.words[0].x + L.width));
      });
      // a phrase's hold is measured in video time, so a cut pause doesn't leave a blank between two phrases
      const O = (t) => (cuts.length ? outTime(t, cuts) : t), Sx = (T) => (cuts.length ? srcTime(T, cuts) : T);
      phrases.forEach((ph, k) => {
        const nx = phrases[k + 1], oe = O(ph.end);
        ph.on = ph.start - 0.05;
        ph.off = Sx(nx ? Math.min(oe + P.hold, Math.max(oe + 0.05, O(nx.start) - 0.06)) : oe + P.hold + 1.5);
        const nr = runT[ph.words[ph.words.length - 1].run + 1];  // the next run, in whatever look, takes over where it starts
        if (spans.length && nr != null) ph.off = Math.min(ph.off, Math.max(ph.end + 0.05, nr - 0.02));
      });
    }
    // definition cards: a checked glossary term's definition, shown for a few seconds where the term is first heard (one at a time)
    const cards = [];
    if (+P.cards > 0 && data.terms) {
      const byI = {}; words.forEach((w) => (byI[w.i] = w));
      const first = [];
      data.terms.forEach((t) => {
        if (!t.v || !t.def || t.st === "r") return;
        const o = (t.occ || []).find(([a, n]) => { for (let q = a; q < a + n; q++) if (byI[q] && byI[q].th != null) return true; return false; });
        if (!o) return;
        const w = byI[o[0]] || words.find((x) => x.i >= o[0]); if (!w) return;
        first.push({ s0: w.s, term: t.t, def: t.def, src: t.src || "", color: w.th != null ? tcol[w.th % tcol.length] : pal.accent });
      });
      first.sort((a, b) => a.s0 - b.s0);
      let free = -1;
      for (const c of first) {
        const s = Math.max(c.s0, free + 0.3); if (s - c.s0 > 12) continue;
        c.s = s; c.e = s + clamp(1.8 + c.def.split(/\s+/).length * 0.33, 4, 8); free = c.e; cards.push(c);
      }
    }
    // where the text lands (scene.land, in picture pixels): the box set by hand, or the layout's own box at its full count of lines
    const land = (() => { if (fr) return { x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, set: true };
      const hh = maxLines * pitchLH; let top;
      if (placement === "page") top = (H - hh) / 2;
      else if (placement === "ticker") top = vertical ? box.y1 - pitchLH : H * 0.74;
      else if (placement === "editorial") top = vertical ? box.y0 + (box.y1 - box.y0) * 0.18 : H * clamp(P.position - 0.14, 0.1, 0.6);
      else top = (vertical ? box.y0 + (box.y1 - box.y0) * P.position : H * P.position) - hh / 2;
      return { x0: box.x0, y0: top, x1: box.x1, y1: top + hh, set: false }; })();
    const scene = { W, H, S, P, pal, tcol, neutral, themes, words, phrases, lines, env, box, land, maxLines, pitchLH, placement, duration: data.duration, onsets, cur: 0, cards, cuts };
    // Via Voce: the stage builds its own caption scenes (one per caption plate) around this one
    if (+P.stage && root.VV && !P.region) scene.vv = root.VV.build(scene, data, P, measure);
    // the stretches' own scenes, and the order the runs play in (each run: its first word's time and its look, -1 = base)
    if (spans.length && P._seg == null && !P.region) {
      scene.spans = spans.map((sp, k) => Object.assign({}, sp, { scene: buildScene(data, spanParams(P, sp, k), measure) }));
      scene.runs = runT.map((t0, r) => ({ t0, k: runK[r] }));
    }
    if(riverText && +P.sunRiverExits && !scene.vv) timeRiverExits(scene,data);
    if(riverText && !originalRiver && !scene.vv){
      const sections=scene.runs ? scene.runs.map(r=>r.k<0?scene:scene.spans[r.k].scene) : [scene];
      const page=[];
      for(const part of new Set(sections)){
        const groups=part.placement==="page" ? part.lines.map(L=>[L]) : part.phrases.map(p=>p.lines);
        for(const group of groups)for(const [index,line] of group.entries()){
          const first=line.words[0],last=line.words[line.words.length-1];
          page.push({line,index,count:group.length,start:first.s,end:last.e,part:part===scene?null:part});
        }
      }
      page.sort((a,b)=>a.start-b.start);
      scene.riverPage={lines:page,measure:maxW};
    }
    return scene;
  }
  /* inline marks typed into a word: ~~just~~ strikes it, ^myth^ sets it in the accent italic, [DIG HERE] stamps it as a tag */
  function markOf(src) {
    const s = String(src || ""), lead = (s.match(/^\s*/) || [""])[0], t = s.trim();
    let m = t.match(/^~~(.+?)~~(\W*)$/u); if (m) return { text: lead + m[1] + m[2], mark: "strike" };
    m = t.match(/^\^(.+?)\^(\W*)$/u); if (m) return { text: lead + m[1] + m[2], mark: "accent" };
    m = t.match(/^\[(.+?)\](\W*)$/u); if (m) return { text: lead + m[1] + m[2], mark: "tag" };
    return { text: s, mark: null };
  }

  // ---------- drawing
  function charState(c, w, t, scene, preview) {
    const P = w.Q || scene.P, SS = scene.S * (w.k || 1);   // a styled word moves by its own look, at its own size
    const ta = P.unit === "letter" ? c.onset : P.unit === "syllable" ? c.sOn : w.s;
    let alpha = 1, dy = 0, sc = 1, blur = 0;
    if (preview!=null && t<ta) {
      if(!preview)return null;
      alpha=preview;
    } else if (t < ta) { if (P.ghost <= 0) return null; alpha = P.ghost; }
    else if (P.entrance !== "instant" && P.entrance !== "none") {
      const p = (t - ta) / Math.max(0.02, P.enterMs / 1000), e = ease(p);
      if (P.entrance === "fade") alpha = P.ghost + (1 - P.ghost) * e;
      else if (P.entrance === "rise") { alpha = P.ghost + (1 - P.ghost) * e; dy = (1 - e) * 0.22 * SS; }
      else if (P.entrance === "scale") { alpha = P.ghost + (1 - P.ghost) * Math.min(1, e * 1.6); sc = 0.55 + 0.45 * e; }
      else if (P.entrance === "blur") { alpha = P.ghost + (1 - P.ghost) * e; blur = (1 - e) * 0.12 * SS; }
      if(preview)alpha=Math.max(alpha,preview);
    }
    // loudness driving weight/size
    let a = c.a;
    if (t >= ta) {
      if (P.after === "live") {
        const live = loudAt(scene.env, t), end = c.end + 0.1;
        if (t <= end) a = Math.max(live, c.a * 0.35);
        else if (P.linger > 0) {  // linger: keep following the voice after the letter is spoken, fading out (or, at full, until the phrase leaves)
          const span = P.linger >= 0.99 ? Infinity : 0.18 + P.linger * 4, k = span === Infinity ? 1 : 1 - ease((t - end) / span);
          a = c.a + (Math.max(live, c.a * 0.35) - c.a) * k;
        } else a = c.a + (Math.max(loudAt(scene.env, end), c.a * 0.35) - c.a) * (1 - ease((t - end) / 0.18));
      } else if (P.after === "breathe") a = c.a * 0.72 + loudAt(scene.env, t) * 0.4;
    }
    if (P.attack > 0 && (c.cls === "P" || c.cls === "F") && t >= ta) {
      const q = (t - ta) / 0.14; if (q < 1) sc *= 1 + P.attack * 0.22 * (1 - q) * (1 - q);
    }
    // live energy: the voice travels back through letters already on screen as a wave (~22 letters a second, fading with distance)
    let dx = 0, rot = 0, heat = 0;
    if (t >= ta && (P.ripple > 0 || P.sway > 0 || P.shimmer > 0 || P.glow > 0)) {
      const dist = Math.max(0, scene.cur - c.gi), delay = dist * 0.045, reach = Math.exp(-dist / 45), tw = t - delay;
      const wave = loudAt(scene.env, tw);
      if (P.ripple > 0) a += P.ripple * 1.2 * (wave - 0.35) * reach;
      if (P.sway > 0 && w.ref != null) {  // sway: typed letters keep riding the current melody (last voiced pitch within 0.25 s)
        let v = null; for (let q = 0; q < 6 && v == null; q++) v = pitchAt(scene.env, tw - q * 0.05);
        if (v != null) dy -= P.sway * clamp(v - w.ref, -5, 5) * SS * 0.11 * (0.4 + 0.6 * reach);
      }
      if (P.shimmer > 0) {  // shimmer: a tremor whose size follows the energy of the voice
        const e = P.shimmer * clamp(wave * 1.3 - 0.15, 0, 1) * (0.35 + 0.65 * reach), g = c.gi;
        dx = e * SS * 0.055 * (Math.sin(t * 11.3 + g * 1.7) * 0.6 + Math.sin(t * 23.1 + g * 2.9) * 0.4);
        dy += e * SS * 0.055 * (Math.sin(t * 13.7 + g * 2.3) * 0.6 + Math.sin(t * 19.9 + g * 0.7) * 0.4);
        rot = e * 9 * Math.sin(t * 9.1 + g * 3.1);
      }
      if (P.glow > 0) heat = P.glow * clamp((wave - 0.45) / 0.35, 0, 1) * (0.25 + 0.75 * reach);
    }
    return { alpha, dy, dx, rot, sc, blur, a: clamp(a, 0, 1.3), heat };
  }
  function weightFor(a, w, scene) {
    const P = w.Q || scene.P, [wmin, wmax] = (FONTS[P.font] || FONTS.Inter).w;
    let x = P.weight + P.weightAmt * (a - 0.55) * (wmax - wmin) * 1.1;
    if (w.emph) x += 140; if (w.quiet) x -= 120; if (w.fn) x -= P.recede * 90;
    return Math.round(clamp(x, wmin, wmax) / 10) * 10;
  }
  function drawWord(ctx, w, t, scene, y0, fade, boxes, over, preview) {
    const P = w.Q || scene.P, S = scene.S * (w.k || 1);
    const remaining=w.riverOff==null?Infinity:w.riverOff-outTime(t,scene.cuts);
    if(remaining<=0)return;
    const exit=scene.P.sunRiverExit;
    const progress=remaining<.48 && exit!=="cut" ? 1-remaining/.48 : 0;
    if(progress && exit==="fade")fade*=1-ease(progress);
    const cx = w.x + w.width / 2, cy = y0 + w.base - S * 0.3;
    let drew = false;
    // over: a stage's say on this word right now ({color, hide}); scene.fx draws behind it (pill) and returns that say
    const fx = over || (scene.fx ? scene.fx(ctx, w, t, y0, fade) : null);
    if (fx && fx.hide) return;
    const color = (fx && fx.color) || w.color;
    ctx.save();
    // Clip fill and ink to the same seeded tiles before bending into the river.
    let unmask;
    if(progress && exit==="dissolve"){
      const path=new Path2D(),cell=S/8;
      for(let j=-7;j<=7;j++)for(let i=-3;i<Math.ceil(w.width/cell)+3;i++){
        const v=Math.imul((i+17)*7919+(j+8)*37+w.i*104729,0x45d9f3b);
        if(((Math.imul(v^(v>>>16),0x45d9f3b)>>>0)/4294967296)<progress)
          path.rect(w.x+i*cell,cy+j*cell,cell+.18,cell+.18);
      }
      path.rect(w.x-S,cy-S*1.5,w.width+2*S,S*3);
      ctx.clip(path,"evenodd");
      if(ctx.riverInkMask)unmask=ctx.riverInkMask(path);
    }
    if (w.rot) { ctx.translate(cx, cy); ctx.rotate((-w.rot * Math.PI) / 180); ctx.translate(-cx, -cy); }
    ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    let lastFont = "";
    const fam = w.fam || P.font, sty = w.style || "";
    for (const c of w.chars) {
      const st = charState(c, w, t, scene, preview); if (!st) continue;
      if(progress && exit==="evaporate"){
        const seed=Math.sin(c.x*12.97+w.i*37)*.5+.5;
        const p=clamp((progress-.32*seed)/.68,0,1);
        st.alpha*=1-p*p; st.dy-=S*p*(.29+.24*seed);
        st.dx+=S*.15*p*Math.sin(seed*23+p*4); st.sc*=1-.45*p;
      }
      const wt = w.fixW || weightFor(st.a, w, scene);
      const size = w.fixW ? S * st.sc : S * (1 + P.sizeAmt * (st.a - 0.55) * 0.6 + (w.emph ? 0.05 : 0) - (w.fn ? P.recede * 0.06 : 0)) * st.sc;
      const f = `${sty}${wt} ${size.toFixed(1)}px "${fam}"`; if (f !== lastFont) { ctx.font = f; lastFont = f; }
      ctx.globalAlpha = st.alpha * fade;
      if (st.blur > 0.4 && typeof ctx.filter === "string") ctx.filter = `blur(${st.blur.toFixed(1)}px)`; else if (ctx.filter && ctx.filter !== "none") ctx.filter = "none";
      if (P.glow > 0) ctx.fillStyle = st.heat > 0.01 ? mix(color, (w.Q ? w.Q._pal : scene.pal).accent, st.heat) : color;
      const px = w.x + c.x + c.cw / 2 + st.dx, py = y0 + w.base + c.dy + st.dy;
      if (Math.abs(st.rot) > 0.05) { ctx.save(); ctx.translate(px, py); ctx.rotate((st.rot * Math.PI) / 180); ctx.fillText(c.c, 0, 0); ctx.restore(); }
      else ctx.fillText(c.c, px, py);
      drew = true;
    }
    if (drew && w.mark === "strike") {  // a crisp rule through the word's x-height, in the stage's strike colour (else the accent)
      ctx.globalAlpha = fade; ctx.fillStyle = scene.strike || scene.pal.accent;
      const th = Math.max(2, S * 0.07); ctx.fillRect(w.x - S * 0.06, y0 + w.base - S * 0.3 - th / 2, w.width + S * 0.12, th);
    }
    ctx.restore();
    if(unmask)unmask();
    if (drew && boxes) boxes.push({ i: w.i, x: w.x, y: y0 + w.base - S * 0.85, w: w.width, h: S * 1.15 });
  }
  function drawTrace(ctx, ph, t, scene, fade) {
    const env = scene.env, S = scene.S, x0 = ph.x0, x1 = ph.x1, yb = ph.bottom + 0.25 * S, tEnd = Math.min(t, ph.end);
    if (tEnd <= ph.start || ph.ref == null) return;
    ctx.save(); ctx.globalAlpha = scene.P.trace * fade; ctx.strokeStyle = scene.neutral; ctx.lineWidth = Math.max(1.5, S * 0.02);
    ctx.lineJoin = ctx.lineCap = "round"; ctx.beginPath(); let pen = false;
    for (let tt = ph.start; tt <= tEnd; tt += 0.04) {
      const v = pitchAt(env, tt); if (v == null) { pen = false; continue; }
      const x = x0 + ((tt - ph.start) / (ph.end - ph.start)) * (x1 - x0), y = yb - clamp(v - ph.ref, -6, 6) * S * 0.05;
      if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
    }
    ctx.stroke(); ctx.restore();
  }
  function findLast(arr, t, key) { let lo = 0, hi = arr.length - 1, best = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m][key] <= t) { best = m; lo = m + 1; } else hi = m - 1; } return best; }
  /* draw(ctx, scene, t): ctx already scaled so 1 unit = 1 output pixel. Returns hit boxes of visible words. */
  function wrapText(ctx, text, maxW) {
    const out = []; let line = "";
    for (const word of String(text).split(/\s+/)) { const tryL = line ? line + " " + word : word; if (line && ctx.measureText(tryL).width > maxW) { out.push(line); line = word; } else line = tryL; }
    if (line) out.push(line); return out;
  }
  function drawCards(ctx, scene, t) {
    const { W, H, pal, box } = scene, c = scene.cards.find((x) => t >= x.s && t < x.e); if (!c) return;
    const u = Math.min(W, H) / 1080, vertical = H > W;
    const a = Math.min(ease((t - c.s) / 0.35), ease((c.e - t) / 0.35));
    const cw = vertical ? W - 2 * 80 * u : Math.min(W * 0.4, 700 * u), pad = 24 * u, bar = 6 * u;
    const x = vertical ? 80 * u : Math.max(48 * u, box.x0 - 40 * u), y = (vertical ? 110 * u : 44 * u) + (1 - a) * 10 * u;
    const fam = '"Inter", system-ui, sans-serif', tw = cw - 2 * pad - bar;
    if (!c.lay || c.lay.W !== W) {
      ctx.font = `400 ${25 * u}px ${fam}`; const lines = wrapText(ctx, c.def, tw).slice(0, 5);
      ctx.font = `400 ${18 * u}px ${fam}`; let src = c.src; while (src && ctx.measureText(src).width > tw) src = src.slice(0, -2).trimEnd() + "…";
      if (src.length > 1 && src.endsWith("……")) src = src.slice(0, -1);
      c.lay = { W, lines, src, h: pad * 2 + 34 * u + lines.length * 34 * u + (src ? 30 * u : 0) };
    }
    const h = c.lay.h, r = 14 * u;
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = mix(pal.bg, pal.ink, 0.07); ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, cw, h, r); else ctx.rect(x, y, cw, h);
    ctx.fill(); ctx.fillStyle = c.color; ctx.fillRect(x, y + r, bar, h - 2 * r);
    let yy = y + pad + 26 * u; const xx = x + bar + pad; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = c.color; ctx.font = `600 ${29 * u}px ${fam}`; ctx.fillText(c.term, xx, yy); yy += 40 * u;
    ctx.fillStyle = pal.ink; ctx.font = `400 ${25 * u}px ${fam}`; for (const L of c.lay.lines) { ctx.fillText(L, xx, yy); yy += 34 * u; }
    if (c.lay.src) { ctx.fillStyle = scene.neutral; ctx.font = `400 ${18 * u}px ${fam}`; ctx.fillText(c.lay.src, xx, yy + 2 * u); }
    ctx.restore();
  }
  function draw(ctx, scene, t) {
    if (root.SUN && scene.P && +scene.P.sun && !CLEAR) return root.SUN.draw(ctx, scene, t, clearDraw);
    if (scene.runs) return drawRuns(ctx, scene, t);
    return drawScene(ctx, scene, t);
  }
  /* the captions with no ground of their own (the Sunset ground lies under them); VV.draw reads the same flag */
  let CLEAR = false;
  function clearDraw(ctx, scene, t) {
    CLEAR = true; root.__vcClear = true;
    try { return scene.runs ? drawRuns(ctx, scene, t) : drawScene(ctx, scene, t); } finally { CLEAR = false; root.__vcClear = false; }
  }
  /* which look is on screen: the run being spoken; across an edge, both, through the stretch's transition
     (it starts a little before the new run's first word, so the new look is in place when the word is heard) */
  function drawRuns(ctx, scene, t) {
    const R = scene.runs, sc = (k) => (k < 0 ? scene : scene.spans[k].scene);
    let r = Math.max(0, findLast(R, t, "t0"));
    const edge = (j) => {  // the edge where run j begins
      const a = R[j - 1], b = R[j], sp = scene.spans[b.k >= 0 ? b.k : a.k];
      const d = clamp((sp.ms == null ? 700 : +sp.ms) / 1000, 0.05, 3);
      return { T: b.t0, d, type: (b.k >= 0 ? sp.tin : sp.tout) || "pixel", seed: hashStr(String(sp.id || sp.a) + (b.k >= 0 ? "in" : "out")) };
    };
    const within = (j) => { if (j < 1 || j >= R.length) return null; const e = edge(j), t0 = e.T - 0.8 * e.d; return t >= t0 && t < t0 + e.d ? Object.assign(e, { p: (t - t0) / e.d }) : null; };
    let e = within(r + 1), A, B;
    if (e) { A = sc(R[r].k); B = sc(R[r + 1].k); }
    else if ((e = within(r))) { A = sc(R[r - 1].k); B = sc(R[r].k); }
    else return drawScene(ctx, sc(R[r].k), t);
    return transition(ctx, A, B, t, e);
  }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
  const BUF = {};
  function buffer(name, w, h, like) {
    let b = BUF[name];
    if (!b || b.canvas.width !== w || b.canvas.height !== h) {
      const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign((like && like.ownerDocument ? like.ownerDocument : document).createElement("canvas"), { width: w, height: h });
      b = BUF[name] = c.getContext("2d");
    }
    return b;
  }
  /* grids for the cell-based transitions, made once per size and seed */
  const GRID = {};
  function grid(kind, cols, rows, seed) {
    const key = kind + cols + "x" + rows + ":" + seed; if (GRID[key]) return GRID[key];
    const R = rng(seed), n = cols * rows, th = new Float32Array(n), par = new Int32Array(n).fill(-1), col = new Uint8Array(n);
    if (kind === "pixel") for (let i = 0; i < n; i++) th[i] = R();
    else if (kind === "blocks") {  // polyominoes: cells grouped four by four along random neighbours, each group one pigment and one moment
      const own = new Int32Array(n).fill(-1), order = [...Array(n).keys()].sort(() => R() - 0.5); let g = 0;
      for (const c0 of order) {
        if (own[c0] >= 0) continue; const cells = [c0]; own[c0] = g;
        while (cells.length < 4) {
          const nb = []; cells.forEach((c) => { const x = c % cols, y = (c / cols) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < cols && Y < rows && own[Y * cols + X] < 0) nb.push(Y * cols + X); }); });
          if (!nb.length) break; const c = nb[(R() * nb.length) | 0]; own[c] = g; cells.push(c);
        }
        const t = R() * 0.85 + ((c0 / cols) | 0) / rows * 0.15, pc = (R() * 3) | 0; cells.forEach((c) => { th[c] = t; col[c] = pc; }); g++;
      }
    } else if (kind === "rhizome") {  // a root system: cells joined by a random growing tree from three seeds; a cell opens at its depth
      const depth = new Float32Array(n).fill(-1), front = [];
      for (let s = 0; s < 3; s++) { const c = (R() * n) | 0; if (depth[c] < 0) { depth[c] = 0; front.push(c); } }
      while (front.length) {
        const fi = (R() * front.length) | 0, c = front[fi], x = c % cols, y = (c / cols) | 0, nb = [];
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < cols && Y < rows && depth[Y * cols + X] < 0) nb.push(Y * cols + X); });
        if (!nb.length) { front.splice(fi, 1); continue; }
        const d = nb[(R() * nb.length) | 0]; depth[d] = depth[c] + 1; par[d] = c; front.push(d);
      }
      let mx = 1; for (let i = 0; i < n; i++) mx = Math.max(mx, depth[i]); for (let i = 0; i < n; i++) th[i] = depth[i] / mx;
    }
    return (GRID[key] = { cols, rows, th, par, col });
  }
  function transition(ctx, A, B, t, e) {
    const type = TRANSITIONS[e.type] ? e.type : "fade", p = clamp(e.p, 0, 1);
    if (type === "cut") return drawScene(ctx, p < 0.8 ? A : B, t);
    const cv = ctx.canvas, w = cv.width, h = cv.height, T = ctx.getTransform();
    const a = buffer("a", w, h, cv), b = buffer("b", w, h, cv);
    a.setTransform(T); b.setTransform(T);
    const boxA = drawScene(a, A, t), boxB = drawScene(b, B, t);
    const k = ease(p), k2 = p < 0.5 ? p * 2 : (p - 0.5) * 2;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
    const cells = (g, open, paint) => {  // B where a cell is open, A elsewhere; paint(i, x, y, cw, ch) draws over a cell
      const cw = w / g.cols, ch = h / g.rows;
      ctx.drawImage(a.canvas, 0, 0); ctx.save(); ctx.beginPath();
      for (let i = 0; i < g.th.length; i++) if (open(g.th[i])) ctx.rect(Math.floor((i % g.cols) * cw), Math.floor(((i / g.cols) | 0) * ch), Math.ceil(cw) + 1, Math.ceil(ch) + 1);
      ctx.clip(); ctx.drawImage(b.canvas, 0, 0); ctx.restore();
      if (paint) for (let i = 0; i < g.th.length; i++) paint(i, (i % g.cols) * cw, ((i / g.cols) | 0) * ch, cw, ch);
    };
    const cols = (n) => [n, Math.max(1, Math.round((n * h) / w))];
    if (type === "fade") { ctx.drawImage(a.canvas, 0, 0); ctx.globalAlpha = k; ctx.drawImage(b.canvas, 0, 0); }
    else if (type === "wipe") {
      const x = Math.round(k * w); ctx.drawImage(a.canvas, 0, 0);
      if (x > 0) ctx.drawImage(b.canvas, 0, 0, x, h, 0, 0, x, h);
      ctx.fillStyle = B.pal.accent; ctx.fillRect(x - Math.max(1, w / 960), 0, Math.max(2, w / 480), h);
    } else if (type === "push") {
      const y = Math.round(k * h); ctx.drawImage(a.canvas, 0, -y); ctx.drawImage(b.canvas, 0, h - y);
    } else if (type === "mosaic") {  // the outgoing look breaks into ever larger cells, the incoming one resolves out of them
      const src = p < 0.5 ? a : b, big = Math.max(8, w / 18), size = Math.max(1, Math.round(p < 0.5 ? 1 + (big - 1) * ease(k2) : big - (big - 1) * ease(k2)));
      const sw = Math.max(1, Math.round(w / size)), sh = Math.max(1, Math.round(h / size)), m = buffer("m", sw, sh, cv);
      m.setTransform(1, 0, 0, 1, 0, 0); m.imageSmoothingEnabled = true; m.clearRect(0, 0, sw, sh); m.drawImage(src.canvas, 0, 0, sw, sh);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(m.canvas, 0, 0, sw, sh, 0, 0, w, h);
    } else if (type === "pixel") { const [c, r] = cols(40); cells(grid("pixel", c, r, e.seed), (v) => v < p); }
    else if (type === "blocks") {  // pigment blocks drop over the old look, then lift off the new one
      const [c, r] = cols(16), g = grid("blocks", c, r, e.seed);
      cells(g, () => p >= 0.5, (i, x, y, cw, ch) => {
        const on = p < 0.5 ? g.th[i] < k2 : g.th[i] >= k2; if (!on) return;
        ctx.fillStyle = PIGMENTS[g.col[i]]; ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(cw) + 1, Math.ceil(ch) + 1);
      });
    } else if (type === "rhizome") {  // the new look grows in along the roots; the growing tips are drawn as hairlines
      const [c, r] = cols(48), g = grid("rhizome", c, r, e.seed);
      cells(g, (v) => v < p, null);
      const cw = w / g.cols, ch = h / g.rows; ctx.strokeStyle = B.pal.accent; ctx.lineWidth = Math.max(1, w / 900); ctx.beginPath();
      for (let i = 0; i < g.th.length; i++) {
        if (g.par[i] < 0 || g.th[i] > p || g.th[i] < p - 0.12) continue;
        const q = g.par[i]; ctx.moveTo((q % g.cols + 0.5) * cw, (((q / g.cols) | 0) + 0.5) * ch); ctx.lineTo((i % g.cols + 0.5) * cw, (((i / g.cols) | 0) + 0.5) * ch);
      }
      ctx.stroke();
    }
    ctx.restore();
    return p < 0.5 ? boxA : boxB;
  }
  function drawScene(ctx, scene, t) {
    if (scene.vv && root.VV) return root.VV.draw(ctx, scene, t);
    const { W, H, P, pal, S } = scene, boxes = [];
    { const o = scene.onsets; let lo = 0, hi = o.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (o[m] <= t) { k = m; lo = m + 1; } else hi = m - 1; } scene.cur = k; }
    ctx.save(); ctx.globalAlpha = 1; if (!CLEAR) { ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H); }
    if (scene.placement === "page") {
      const L = scene.lines, k = findLast(L, t, "start");
      const lh = scene.pitchLH, n = scene.maxLines || P.maxLines;
      // scroll so the current line sits on the last row; ease between rows
      const target = (i) => Math.max(0, i - n + 1);
      let scroll = target(Math.max(k, 0));
      if (k >= 0) { const prev = target(k - 1), p = ease((t - L[k].start) / 0.45); scroll = prev + (scroll - prev) * p; }
      const top = (scene.land && scene.land.set ? scene.land.y0 : (H - n * lh) / 2) + 0.75 * lh;
      for (let i = Math.max(0, Math.floor(scroll) - 1); i <= Math.min(L.length - 1, Math.ceil(scroll) + n); i++) {
        const row = i - scroll, y0 = top + row * lh - L[i].words[0].base;
        if (row < -1 || row > n) continue;
        const fade = row < 0 ? clamp(1 + row, 0, 1) : 1;
        for (const w of L[i].words) if (w.s - 0.3 <= t || P.ghost > 0) drawWord(ctx, w, t, scene, y0, fade, boxes);
      }
    } else {
      const k = findLast(scene.phrases, t, "on");
      for (const j of [k - 1, k]) {
        const ph = scene.phrases[j]; if (!ph || t > ph.off || t < ph.on) continue;
        const fade = ph.words[0].riverOff!=null ? 1 : clamp((ph.off - t) / 0.25, 0, 1);
        if (P.trace > 0) drawTrace(ctx, ph, t, scene, fade);
        for (const L of ph.lines) for (const w of L.words) drawWord(ctx, w, t, scene, 0, fade, boxes);
      }
    }
    if (scene.cards && scene.cards.length) drawCards(ctx, scene, t);
    ctx.restore();
    return boxes;
  }
  // ---------- thumbnail: a still title card drawn with the captions' palettes, typefaces, looks, voice mapping and theme colors.
  // Words of the title that are heard in the recording borrow their letters' loudness and pitch from where they are spoken.
  const FN_WORDS = new Set(`a an the and or but nor so yet for of in on at to from by with without within about into onto over under
than then as if that this these those there here it its it's is are was were be been being am do does did done have has had having
will would shall should can could may might must not no i me my mine myself you your yours yourself he him his she her hers we us our
ours they them their theirs what which who whom whose when where why how all any some such very just also too really like um uh oh
well kind sort lot gonna wanna i'm you're that's there's i've i'll i'd don't doesn't didn't isn't aren't wasn't weren't can't
won't wouldn't couldn't shouldn't let's maybe actually even more most much many each every one own other another same okay yeah right
you've you'd we're they're he's she's what's here's who's thing things something anything stuff get got go going know mean say said
up out off down quite rather sometimes always never often because while though although whether either neither both`.split(/\s+/));
  const SMALL = new Set("a an the and or but nor for of in on at to by as vs via with from into onto over".split(" "));
  const THUMB_DEFAULTS = { title: "", subtitle: "", follow: true, look: {}, tSize: 200, subRatio: 0.42, rule: 1, edits: {}, thEdits: {}, ground: "", at: null };
  /* starting text from a recording title: the part before the first colon is the title, the rest the subtitle */
  function thumbDefaults(title) {
    const t = String(title || "").trim(), k = t.indexOf(":");
    return Object.assign(JSON.parse(JSON.stringify(THUMB_DEFAULTS)), k > 0 ? { title: t.slice(0, k).trim(), subtitle: t.slice(k + 1).trim() } : { title: t });
  }
  /* the look a thumbnail uses: the video's (follow) or its own; edits and theme tags are the thumbnail's own, hidden themes the recording's */
  function thumbParams(TH, videoP) {
    const T = Object.assign({}, THUMB_DEFAULTS, TH || {});
    const src = Object.assign({}, T.follow ? videoP || {} : T.look || {});
    ["edits", "thEdits", "thOff", "cards"].forEach((k) => delete src[k]);
    // the ground (T.ground: "" = the video's, "back" = the video's with the title in front of all of it, "plain" = the palette's): a look of the thumbnail's own that sets no ground keeps the
    // video's meadow or desert and its dials, as a look picked for the video does; the evening's hand-set keys are the recording's
    const V = videoP || {};
    if (T.ground === "plain") src.sun = 0;
    else if (!T.follow && !("sun" in (T.look || {})) && +V.sun) for (const k of Object.keys(V)) if (k === "sun" || (/^sun[A-Z]/.test(k) && !PER_RECORDING.includes(k))) src[k] = V[k];
    if (T.ground === "back") src.sunDepth = "front";   // the whole landscape behind the title: no seed heads across it
    const P = params(src);
    P.sunKeys = Array.isArray(V.sunKeys) ? V.sunKeys : []; P.sunAuto = V.sunAuto || {}; P.sunHolds = [];
    P.thOff = ((videoP && videoP.thOff) || []).slice(); P.edits = Object.assign({}, T.edits || {}); P.thEdits = Object.assign({}, T.thEdits || {});
    return { P, T };
  }
  const tnorm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}']/gu, "").replace(/^'+|'+$/g, "");
  const tsame = (a, b) => a === b || a + "s" === b || b + "s" === a || a + "es" === b || b + "es" === a;
  function caseOf(text, mode, first) {
    if (mode === "lower") return text.toLowerCase();
    if (mode === "upper") return text.toUpperCase();
    if (mode === "title") {
      const k = tnorm(text);
      if (!first && SMALL.has(k)) return text.toLowerCase();
      return text.replace(/\p{L}/u, (c) => c.toUpperCase());
    }
    return text;
  }
  /* where each thumbnail word is heard: longest runs of consecutive spoken words first, then single content words near them */
  function voiceSource(data, toks) {
    const idx = [], spoken = [];
    (data.words || []).forEach((w, i) => { if (!w.fl && w.w && w.w.trim()) { idx.push(i); spoken.push(tnorm(w.w)); } });
    const keys = toks.map((t) => tnorm(t.raw)), src = toks.map(() => null);
    let near = -1;
    for (const part of ["t", "s"]) {
      const ks = toks.map((t, k) => k).filter((k) => toks[k].part === part);
      let j = 0;
      while (j < ks.length) {
        let best = 0, at = -1;
        for (let q = 0; q < spoken.length; q++) {
          let n = 0; while (j + n < ks.length && q + n < spoken.length && keys[ks[j + n]] && tsame(keys[ks[j + n]], spoken[q + n])) n++;
          if (n > best || (n === best && n > 0 && near >= 0 && Math.abs(q - near) < Math.abs(at - near))) { best = n; at = q; }
        }
        if (best >= 2) { for (let n = 0; n < best; n++) src[ks[j + n]] = idx[at + n]; near = at + best; j += best; continue; }
        const k = ks[j];
        if (best === 1 && !FN_WORDS.has(keys[k])) {  // a single content word: its mention closest to the words already matched
          let pick = -1; spoken.forEach((s, q) => { if (tsame(keys[k], s) && (pick < 0 || (near >= 0 && Math.abs(q - near) < Math.abs(pick - near)))) pick = q; });
          if (pick >= 0) { src[k] = idx[pick]; if (near < 0) near = pick; }
        }
        j++;
      }
    }
    return src;
  }
  function buildThumb(data, TH, videoP, measure) {
    const { P, T } = thumbParams(TH, videoP);
    const [W, H] = ASPECTS[P.aspect] || ASPECTS["16:9"], u = Math.min(W, H) / 1080;
    const F = FONTS[P.font] || FONTS.Inter, [wmin, wmax] = F.w;
    const pal = +P.sun ? onPicture(PALETTES[P.palette] || PALETTES.Blush) : PALETTES[P.palette] || PALETTES.Blush;   // on a ground the words are measured against the dark, as the video's are
    const themes = (data.themes || []).slice(), tcolors = (data.themeColors || []).slice();
    Object.values(P.thEdits || {}).forEach((v) => { if (typeof v === "string" && v && !themes.includes(v)) { themes.push(v); tcolors.push(null); } });
    const tcol = themePalette(pal, themes, tcolors), thOff = new Set(P.thOff || []);
    let neutral = pal.ink;
    for (let k = 0.05; k <= 0.75; k += 0.05) { const c = mix(pal.ink, pal.bg, k); if (contrast(c, pal.bg) >= 3.4) neutral = c; else break; }
    const env = envelope(data);
    const gOn = (data.words || []).filter((w) => !w.fl && isFinite(+w.s)).map((w) => +w.s);
    const thr = P.emphasis > 0 ? 2.4 - 1.7 * P.emphasis : Infinity;
    const vertical = H > W;
    const box = vertical ? { x0: 60, x1: 888, y0: 288, y1: 1248 } : { x0: W * (1 - P.width) / 2, x1: W * (1 + P.width) / 2, y0: H * 0.08, y1: H * 0.92 };
    if (vertical) { const cx = (box.x0 + box.x1) / 2, hw = ((box.x1 - box.x0) / 2) * clamp(P.width / 0.76, 0.6, 1); box.x0 = cx - hw; box.x1 = cx + hw; }
    const maxW = box.x1 - box.x0, maxH = box.y1 - box.y0;
    const align = P.placement === "block" ? P.align : "left";
    // words of the title and subtitle; a new line in the text forces a line break
    const toks = [];
    for (const [part, txt] of [["t", T.title], ["s", T.subtitle]]) {
      let first = true;
      String(txt || "").split(/\n/).forEach((line, li) => line.split(/\s+/).filter(Boolean).forEach((raw, j) => { toks.push({ part, raw, br: li > 0 && j === 0, first }); first = false; }));
    }
    // a word's edits are kept under its text and occurrence ("myth#0"), so they stay with it when other words change
    const seen = {};
    toks.forEach((t) => { const n = tnorm(t.raw) || t.raw; t.key = n + "#" + (seen[n] = (seen[n] == null ? -1 : seen[n]) + 1); });
    const src = voiceSource(data, toks);
    // glossary terms (one or more words) give a theme to words not heard in the recording
    const termTh = toks.map(() => undefined), keys = toks.map((t) => tnorm(t.raw));
    (data.terms || []).filter((t) => t.st !== "r" && t.th != null).map((t) => ({ seq: String(t.t).split(/\s+/).map(tnorm).filter(Boolean), th: t.th }))
      .sort((a, b) => b.seq.length - a.seq.length).forEach(({ seq, th }) => {
        for (let k = 0; k + seq.length <= toks.length; k++) {
          if (seq.every((s, q) => keys[k + q] && tsame(s, keys[k + q]) && toks[k + q].part === toks[k].part) && termTh.slice(k, k + seq.length).every((x) => x === undefined))
            for (let q = 0; q < seq.length; q++) termTh[k + q] = th;
        }
      });
    const wOf = (a, w) => {
      let x = P.weight + P.weightAmt * (a - 0.55) * (wmax - wmin) * 1.1;
      if (w.emph) x += 140; if (w.quiet) x -= 120; if (w.fn) x -= P.recede * 90;
      return Math.round(clamp(x, wmin, wmax) / 10) * 10;
    };
    const sOf = (a, w) => 1 + P.sizeAmt * (a - 0.55) * 0.6 + (w.emph ? 0.05 : 0) - (w.fn ? P.recede * 0.06 : 0);
    const words = toks.map((t, k) => {
      const d = src[k] != null ? data.words[src[k]] : null, key = keys[k], ed = P.edits[t.key];
      const isFn = d ? !!d.fn : FN_WORDS.has(key);
      const w = { i: k, key: t.key, part: t.part, br: t.br, text: caseOf(t.raw, P.textCase, t.first), src: src[k], at: d ? d.s : null,
        fn: isFn && ed !== "emph" && ed !== "normal", quiet: ed === "quiet",
        emph: ed === "emph" || (ed !== "normal" && ed !== "quiet" && !isFn && !!d && (d.emph || 0) >= thr),
        slope: d ? d.slope || 0 : 0, stretch: d ? d.stretch || 0 : 0, la: (d && d.la) || [], lp: (d && d.lp) || [] };
      w.autoTh = d && d.th != null ? d.th : termTh[k] != null ? termTh[k] : null;
      const te = themeIndex(P.thEdits[t.key], themes);
      w.th = te !== undefined ? te : w.autoTh;
      if (w.th != null) w.fn = false;
      if (w.th != null && thOff.has(themes[w.th])) w.th = null;
      let color = pal.ink;
      if (w.th != null && P.semantic > 0) color = mix(pal.ink, tcol[w.th % tcol.length], P.semantic);
      else if (w.emph && P.semantic <= 0) color = mix(pal.ink, pal.accent, 0.75);
      if (w.fn || w.quiet) color = mix(color, neutral, P.recede || (w.quiet ? 0.8 : 0));
      w.color = color;
      return w;
    });
    // letters at a given title size (S) and subtitle size; the text shrinks until it fits the safe box
    const shape = (St, Ss) => {
      for (const w of words) {
        const S = w.part === "t" ? St : Ss, chars = [...w.text], n = chars.length, m = w.la.length;
        const sp = P.stretch * Math.max(0, clamp(w.stretch, -1, 2.5)) * 0.045 * S;
        let x = 0;
        w.S = S;
        w.chars = chars.map((c, k) => {
          const kk = m ? Math.round((k * (m - 1)) / Math.max(1, n - 1)) : 0;
          const a = m ? w.la[kk] / 255 : 0.55, wt = wOf(a, w), size = S * sOf(a, w), cw = measure(c, P.font, wt, size);
          const ch = { c, x, cw, wt, size, pit: w.lp.length && w.lp[kk] ? (w.lp[kk] - 128) / 8 : null };
          x += cw + sp; return ch;
        });
        w.width = Math.max(0, x - sp);
      }
    };
    const wrap = (ws, space) => {  // balanced lines: the fewest lines that fit, then the narrowest width that keeps that count
      const segs = []; ws.forEach((w) => { if (!segs.length || w.br) segs.push([]); segs[segs.length - 1].push(w); });
      const greedy = (seg, lim) => { const out = []; let L = null;
        for (const w of seg) { if (L && L.width + space + w.width <= lim) { L.words.push(w); L.width += space + w.width; } else { L = { words: [w], width: w.width }; out.push(L); } }
        return out; };
      const lines = [];
      for (const seg of segs) {
        const n = greedy(seg, maxW).length;
        let lo = Math.max(...seg.map((w) => w.width)), hi = maxW;
        for (let it = 0; it < 18 && hi - lo > 1; it++) { const mid = (lo + hi) / 2; if (greedy(seg, mid).length <= n) hi = mid; else lo = mid; }
        lines.push(...greedy(seg, Math.max(hi, lo)));
      }
      return lines;
    };
    const tw = words.filter((w) => w.part === "t"), sw = words.filter((w) => w.part === "s");
    let St = T.tSize * u, Ss = St * T.subRatio, tl = [], sl = [], dims = null;
    for (let it = 0; it < 30; it++) {
      shape(St, Ss);
      const spT = measure(" ", P.font, P.weight, St), spS = measure(" ", P.font, P.weight, Ss);
      tl = tw.length ? wrap(tw, spT) : []; sl = sw.length ? wrap(sw, spS) : [];
      const lhT = St * P.lineHeight, lhS = Ss * Math.max(1.18, P.lineHeight);
      const hT = tl.length ? (tl.length - 1) * lhT + St * 1.04 : 0, hS = sl.length ? (sl.length - 1) * lhS + Ss * 1.04 : 0;
      const gap = tl.length && sl.length ? (T.rule || P.trace > 0 ? St * 0.5 : St * 0.32) : 0;
      dims = { lhT, lhS, hT, hS, gap, spT, spS, h: hT + gap + hS };
      const widest = Math.max(0, ...tl.map((L) => L.width), ...sl.map((L) => L.width));
      if ((widest <= maxW + 0.5 && dims.h <= maxH) || St < 24 * u) break;
      const k = Math.min(maxW / Math.max(widest, 1), maxH / Math.max(dims.h, 1), 0.97);
      St *= Math.max(0.6, k * 0.995); Ss = St * T.subRatio;
    }
    // where the block sits: the same placements as the captions
    let top;
    if (P.placement === "editorial") top = vertical ? box.y0 + maxH * 0.1 : H * clamp(P.position - 0.14, 0.08, 0.6);
    else if (P.placement === "ticker") top = (vertical ? box.y1 : H * 0.88) - dims.h;
    else top = (vertical ? box.y0 + maxH * P.position : H * P.position) - dims.h / 2;
    top = clamp(top, box.y0, Math.max(box.y0, box.y1 - dims.h));
    const lineX = (wd) => (align === "left" ? box.x0 : (box.x0 + box.x1 - wd) / 2);
    const median = (arr) => { const a = arr.filter((v) => v != null).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
    const ref = median(words.flatMap((w) => w.chars.map((c) => c.pit)));
    const place = (lines, y0, lh, S, space) => lines.forEach((L, li) => {
      let x = lineX(L.width); const base = y0 + S * 0.8 + li * lh; L.base = base;
      L.words.forEach((w) => {
        w.x = x; w.base = base; x += w.width + space;
        const pitchPx = P.lift * w.S * 0.07, pv = w.chars.map((c) => c.pit), n = pv.length, known = pv.map((v, k) => (v == null ? -1 : k)).filter((k) => k >= 0);
        if (ref == null || !known.length) w.chars.forEach((c) => (c.dy = 0));
        else {
          const filled = pv.map((v, k) => { if (v != null) return v; let a = -1, b = -1; for (const q of known) { if (q < k) a = q; if (q > k && b < 0) b = q; }
            if (a < 0) return pv[b]; if (b < 0) return pv[a]; return pv[a] + ((pv[b] - pv[a]) * (k - a)) / (b - a); });
          const sm = filled.map((v, k) => (filled[Math.max(0, k - 1)] + 2 * v + filled[Math.min(n - 1, k + 1)]) / 4);
          const mean = sm.reduce((a, b) => a + b, 0) / n;
          w.chars.forEach((c, k) => { c.dy = -clamp(((mean - ref) + 0.6 * clamp(sm[k] - mean, -3, 3)) * pitchPx, -0.55 * w.S, 0.55 * w.S); });
        }
        w.rot = clamp(P.tilt * w.slope * 0.5, -9, 9);
      });
    });
    place(tl, top, dims.lhT, St, dims.spT);
    const subTop = top + dims.hT + dims.gap;
    place(sl, subTop, dims.lhS, Ss, dims.spS);
    // the divider between title and subtitle; with Melody line it draws the tune of the title where it is spoken
    let rule = null, trace = null;
    if (tl.length && sl.length) {
      const y = top + dims.hT + dims.gap * 0.5, rw = Math.max(60 * u, Math.min(W * 0.065, maxW)), th = Math.max(2, 3 * u);
      const heard = tw.filter((w) => w.src != null).map((w) => data.words[w.src]);
      if (P.trace > 0 && heard.length >= 2) {
        const s0 = Math.min(...heard.map((d) => d.s)), e0 = Math.max(...heard.map((d) => d.e));
        if (e0 - s0 > 0.3 && e0 - s0 < 15) {
          const tw2 = Math.min(maxW, Math.max(...tl.map((L) => L.width)));
          trace = { x: lineX(tw2), w: tw2, y, s0, e0, amp: St * 0.14, th: Math.max(1.5, St * 0.018) };
        }
      }
      if (!trace && T.rule) rule = { x: lineX(rw), y: y - th / 2, w: rw, h: th };
    }
    return { thumb: true, W, H, S: St, Ss, P, T, pal, tcol, neutral, themes, words, lines: tl.concat(sl), box, env, rule, trace, ref,
      heard: words.filter((w) => w.src != null).length, total: words.length,
      // for a ground under it (drawThumb): the recording's span, which sets the evening's hour, and the moment the still is of
      onsets: gOn, duration: +data.duration || 0, at: T.at != null && isFinite(+T.at) ? clamp(+T.at, 0, +data.duration || 0) : gOn.length ? gOn[0] : 0 };
  }
  /* drawThumb(ctx, scene): ctx scaled so 1 unit = 1 output pixel (multiply for a sharper export). Returns hit boxes of the words. */
  /* On a ground (the look's `sun`: the meadow, the desert) the thumbnail is a still of it at the moment T.at of the recording
     (null = the first word, the evening's gold), with the title in it as the captions are in a frame: SUN.still draws the ground
     and lights these words, drawn here with no ground of their own. */
  function drawThumb(ctx, sc) {
    if (root.SUN && root.SUN.still && +sc.P.sun && !CLEAR) {
      try { return root.SUN.still(ctx, sc, sc.at, (c) => { CLEAR = true; try { return drawThumb(c, sc); } finally { CLEAR = false; } }); }
      catch (err) { if (root.console) console.error(err); }
    }
    const { W, H, P, pal } = sc, boxes = [];
    ctx.save(); ctx.globalAlpha = 1; if (!CLEAR) { ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H); }
    if (sc.rule) { ctx.fillStyle = sc.neutral; ctx.globalAlpha = 0.9; ctx.fillRect(sc.rule.x, sc.rule.y, sc.rule.w, sc.rule.h); ctx.globalAlpha = 1; }
    if (sc.trace) {
      const t = sc.trace; let pen = false;
      ctx.save(); ctx.globalAlpha = clamp(P.trace, 0, 1); ctx.strokeStyle = sc.neutral; ctx.lineWidth = t.th; ctx.lineJoin = ctx.lineCap = "round"; ctx.beginPath();
      for (let tt = t.s0; tt <= t.e0; tt += 0.02) {
        const v = pitchAt(sc.env, tt); if (v == null || sc.ref == null) { pen = false; continue; }
        const x = t.x + ((tt - t.s0) / (t.e0 - t.s0)) * t.w, y = t.y - clamp(v - sc.ref, -6, 6) * t.amp / 6;
        if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
      }
      ctx.stroke(); ctx.restore();
    }
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    for (const w of sc.words) {
      if (w.x == null) continue;
      ctx.save();
      if (w.rot) { const cx = w.x + w.width / 2, cy = w.base - w.S * 0.3; ctx.translate(cx, cy); ctx.rotate((-w.rot * Math.PI) / 180); ctx.translate(-cx, -cy); }
      ctx.fillStyle = w.color; let last = "";
      for (const c of w.chars) {
        const f = `${c.wt} ${c.size.toFixed(1)}px "${P.font}"`; if (f !== last) { ctx.font = f; last = f; }
        ctx.fillText(c.c, w.x + c.x + c.cw / 2, w.base + c.dy);
      }
      ctx.restore();
      boxes.push({ i: w.i, x: w.x, y: w.base - w.S * 0.85, w: w.width, h: w.S * 1.15 });
    }
    ctx.restore();
    return boxes;
  }
  // Shared with the transcript so an edited paragraph clears at the same break in a render.
  function paragraphBreak(own,starts,i,br,may,n,gap,endP){
    if(own)return (starts.has(i) && br[i]!==0 && br[i]!==-1) || n>=400;
    return may && (n>=260 || (gap>=6 && n>=6) || (gap>=3 && (n>=30 || (endP && n>=12))) ||
      (gap>=1.5 && endP && n>=45) || (gap>=.5 && n>=150));
  }
  function timeRiverExits(scene,data){
    const {P,phrases,lines,cuts}=scene, page=scene.placement==="page";
    const starts=new Set((page?lines.filter(l=>l.para):phrases).map(p=>p.words[0].i));
    const br=P.breaks||{},para=data.paras,marks=Array.isArray(para?.at)?new Set(para.at):null;
    const video=t=>outTime(t,cuts);
    let group=[],prev;
    function finish(next){
      if(!group.length)return;
      const end=video(prev.e);
      const off=next?Math.min(end+P.hold,Math.max(end+.05,video(next.s)-.06)):end+P.hold+1.5;
      for(const w of group)w.riverOff=off;
      group=[];
    }
    for(const row of (page?lines:phrases.flatMap(ph=>ph.lines))){
      for(const w of row.words){
        const i=w.i,may=br[i]!==0 && br[i]!==-1 && starts.has(i);
        if(prev && (prev.run!==w.run || (P.sunRiverGroup==="line" ? w===row.words[0] :
          P.sunRiverGroup==="paragraph" ? paragraphBreak(marks && i>=para.from,marks,i,br,may,group.length,
            w.s-prev.e,/[.?!…]["”’)]*$/.test(prev.text)) : starts.has(i))))finish(w);
        group.push(w);prev=w;
      }
    }
    finish(null);
    if(!page)for(const ph of phrases)for(const w of ph.words)
      if(P.sunRiverGroup==="caption" || P.sunRiverMotion==="original")w.riverOff=Math.min(w.riverOff,video(ph.off));
  }
  // When a river line's drawing stops depending on the time, so it can be typeset once and kept: before its first letter
  // (t < pre), and once every letter has landed and settled (t >= post) until its exit begins (exit and gone are in the
  // video's time). Keep in step with charState and drawWord: whatever moves a letter there must hold the line open here.
  function riverRest(scene,row){
    if(row.rest)return row.rest;
    const part=row.part||scene;
    let pre=Infinity,post=-Infinity,exit=Infinity,gone=-Infinity;
    for(const w of row.line.words){
      const P=w.Q||part.P,live=P.ripple>0||P.sway>0||P.shimmer>0||P.glow>0;
      if(w.riverOff==null)gone=Infinity;
      else{exit=Math.min(exit,w.riverOff-.48);gone=Math.max(gone,w.riverOff)}
      for(const c of w.chars){
        const ta=P.unit==="letter"?c.onset:P.unit==="syllable"?c.sOn:w.s;
        let s=ta;
        if(P.entrance!=="instant" && P.entrance!=="none")s=Math.max(s,ta+Math.max(.02,P.enterMs/1000));
        if(P.after==="live")s=Math.max(s,c.end+.1+(P.linger>0?(P.linger>=.99?Infinity:.18+P.linger*4):.18));
        else if(P.after==="breathe")s=Infinity;
        if(P.attack>0)s=Math.max(s,ta+.14);
        if(live)s=Infinity;
        pre=Math.min(pre,ta);post=Math.max(post,s);
      }
    }
    return row.rest={pre,post,exit,gone,cuts:part.cuts};
  }
  function riverLine(ctx,scene,row,t,preview,boxes){
    const part=row.part||scene;
    let lo=0,hi=part.onsets.length;
    while(lo<hi){const m=(lo+hi)>>1;if(part.onsets[m]<=t)lo=m+1;else hi=m}
    part.cur=lo-1;
    for(const w of row.line.words)drawWord(ctx,w,t,part,-w.base,1,boxes,null,preview);
  }
  const api = { paragraphBreak, riverLine, riverRest, sndNorm, sndVideo, sndAtVideo, sndAt, sndEnd, SPATIAL_DIALS, spatialAt, spatialParams, VOICE_FX, VOICE_DIALS, dialOf, dialSet, voiceSpec, BEDS, bedUrl, bedWeights, ASPECTS, FONTS, PALETTES, DEFAULTS, PRESETS, TRANSITIONS, normSpans, normStyles, CAPTION_KEYS, WHOLE_KEYS, wordKey, PER_RECORDING, normCuts, normTimes, normAdds, order, expand, wordIds, idsDoc, placesDoc, cutAt, cutLength, squeezeCuts, squeezeKeep, cutsOf, outTime, srcTime, timed, params, buildScene, draw, spanAt: (scene, i) => (scene.spans || []).findIndex((sp) => i >= sp.a && i <= sp.b), themeColors, themePalette, themeIndex, mix, contrast, clamp,
    buildThumb, drawThumb, thumbParams, thumbDefaults, THUMB_DEFAULTS, markOf, drawWord, drawTrace, drawCards, findLast, ease, wrapText, lum, hex, toHex };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.VC = api;
})(typeof window !== "undefined" ? window : globalThis);
