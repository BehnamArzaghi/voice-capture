/* Sunset: a ground for the captions (look key `sun`). A meadow at sunset seen low through tall grass toward a far line of trees,
   drawn the way Technically Speaking is drawn: two 2D layers (A colour, D light response: r key, g fill, b own light) lit in one
   WebGL2 pass, with grain, boil, colour steps, a palette and flame turns. The hour follows the recording: gold at its first word,
   night at its end. The captions are drawn by engine.js onto a clear layer and lit by the scene in a second pass: the sky fills
   them, the sun spills on their faces and rims the edges that face it, mist lies over them near the horizon, the nearest seed heads
   cross in front, and a contrast floor keeps them readable at every hour. With coupling on, the words stir the grass and the
   mist as the cursor does, and the gusts and the cursor's wind move the words. engine.js hands a frame here when P.sun is on
   (VC.draw -> SUN.draw); any other canvas (the scrub's preview) gets the hour's sky, flat. window.SUN. */
(function (root) {
  "use strict";
  const doc = root.document; if (!doc) return;
  const H = 900, TAU = Math.PI * 2; let W = 1600;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- style: built from the look's sun keys (the three dials first, then what is set by hand) ---------- */
  const DEF = { pix: 2.5, line: .4, boil: 2.3, palette: 'wake', warmth: .85, shadow: 2.9, key: 1, levels: 12, liquid: 2.4, hold: 2,
    swirlKind: 'marble', swirlHue: 'ultraviolet', swirlAmt: 3.85, seed: 492, react: 1.1, wind: 1, life: 1, mist: 1, blow: .6,
    inkAlpha: 0, inkGrow: 0, inkCol: '#2e0a2a', formLight: .8, mats: {}, lit: 1, contrast: 3, depth: 'among' };
  /* The three dials of Technically Speaking. Each runs through a few anchor looks; the built-in settings sit on an anchor of each. */
  const MACROS = {
    sunTex: [[0, { pix: 1.5, line: 1.2, boil: .3, levels: 32, hold: 1, inkAlpha: 1, formLight: .5 }],
      [.55, { pix: 2.5, line: .4, boil: 2.3, levels: 12, hold: 2, inkAlpha: 0, formLight: .8 }],
      [1, { pix: 6, line: 2.2, boil: 3, levels: 5, hold: 3, inkAlpha: 1, formLight: 1 }]],
    sunNight: [[0, { palette: 'umber', warmth: 1.4, key: .3, shadow: .8, swirlHue: 'fire', inkCol: '' }],
      [.25, { palette: 'oxblood', warmth: 1.15, key: .7, shadow: 1.6, swirlHue: 'rose', inkCol: '#1c0609' }],
      [.45, { palette: 'sodium', warmth: .9, key: .9, shadow: 2.1, swirlHue: 'peacock', inkCol: '#0b1519' }],
      [.7, { palette: 'wake', warmth: .85, key: 1, shadow: 2.9, swirlHue: 'ultraviolet', inkCol: '#2e0a2a' }],
      [1, { palette: 'nocturne', warmth: .6, key: 1.5, shadow: 4, swirlHue: 'absinthe', inkCol: '#06101c' }]],
    sunFlow: [[0, { liquid: 0, react: 0, swirlAmt: .6, swirlKind: 'ribbons', wind: .3 }],
      [.6, { liquid: 2.4, react: 1.1, swirlAmt: 3.85, swirlKind: 'marble', wind: 1 }],
      [1, { liquid: 3, react: 2, swirlAmt: 5, swirlKind: 'vortex', wind: 2.6 }]] };
  const KEYS = { sunTex: .55, sunNight: .7, sunFlow: .6, sunPal: '', sunLit: 1, sunContrast: 3, sunMist: 1, sunWind: 1, sunLife: 1, sunSeed: 492, sunDepth: 'among', sunWordTex: 0, sunCouple: 0, sunLetters: 'drawn' };
  const LETTERS = ['drawn', 'stamped', 'sown', 'cel', 'ember'];
  function macro(at, t) {
    let i = 0; while (i < at.length - 2 && t > at[i + 1][0]) i++;
    const [t0, a] = at[i], [t1, b] = at[i + 1], u = clamp((t - t0) / (t1 - t0)), out = {};
    for (const k of Object.keys(a)) out[k] = typeof a[k] === 'number' ? (k === 'hold' || k === 'levels' ? Math.round(lerp(a[k], b[k], u)) : lerp(a[k], b[k], u)) : (u < .5 ? a : b)[k];
    if (out.pix) out.pix = Math.round(out.pix * 4) / 4;
    return out;
  }
  let S = Object.assign({}, DEF), SKEY = '';
  const num = (v, d) => (v === undefined || v === null || v === '' || isNaN(+v) ? d : +v);
  const desertDials = [
    ['sunDust', 'dust', 'From clear air to blowing sand. Wind carries the grains across the picture.', 0, 1],
    ['sunClouds', 'clouds', 'From an open sky to banks of storm clouds.', 0, 1],
    ['sunGlow', 'glow', 'The intensity of the rose and amber bands at dawn and dusk.', 0, 1.5],
    ['sunRelief', 'relief', 'From flat sand to steep dunes and high ridges.', 0, 1.6],
    ['sunVariety', 'variety', 'From even dunes to broken crests, broad valleys and mountain ranges.', 0, 1],
    ['sunSpan', 'span', 'The width of each dune, from narrow folds to broad sweeps.', .5, 2],
    ['sunRipples', 'ripples', 'How strongly the wind-carved lines show on the sand.', 0, 2],
    ['sunHeight', 'height', 'How high the camera flies above the terrain.', .5, 2],
    ['sunSpeed', 'speed', 'The pace of the whole desert: the forward flight, the sun\'s day and the drifting weather. At 1× a day lasts three minutes (or the recording, if shorter); at the slow end, a hundred times longer.', .01, 3, true]
  ];
  const riverDials = [
    ["sunFigCover", "hosts", "Fraction of trees and roof gardens that receive a seed.", 0, 1],
    ["sunFigAge", "growth", "Initial length of the aerial roots.", 0, 1],
    ["sunFigRate", "spread", "Growth added over the recording. Zero holds the initial stage.", 0, 1],
    ["sunFigRoots", "roots", "Density of the curtain of aerial roots.", 0, 1],
    ["sunFigGirth", "girth", "Thickness of the binding roots.", 0.2, 2],
    ["sunFigWrap", "wrap", "Number of turns around each host.", 0, 4],
    ["sunFigReach", "reach", "Distance the mature roots extend over the water.", 0, 3],
    ["sunSkyAlpha", "sky opacity", "From invisible to opaque.", 0, 1],
    ["sunSkyReflect", "sky mirror", "Strength of reflected sky and sunlight.", 0, 1],
    ["sunSkyCrystal", "sky crystal", "From organic curves to faceted glass.", 0, 1],
    ["sunBankAlpha", "banks opacity", "From invisible to opaque.", 0, 1],
    ["sunBankReflect", "banks mirror", "Strength of reflected sky and sunlight.", 0, 1],
    ["sunBankCrystal", "banks crystal", "From organic curves to faceted glass.", 0, 1],
    ["sunWaterAlpha", "water opacity", "From invisible to opaque.", 0, 1],
    ["sunWaterReflect", "water mirror", "Strength of reflected sky and sunlight.", 0, 1],
    ["sunWaterCrystal", "water crystal", "From organic curves to faceted glass.", 0, 1],
    ["sunLeafAlpha", "foliage opacity", "From invisible to opaque.", 0, 1],
    ["sunLeafReflect", "foliage mirror", "Strength of reflected sky and sunlight.", 0, 1],
    ["sunLeafCrystal", "foliage crystal", "From organic curves to faceted glass.", 0, 1],
    ["sunVineAlpha", "vines opacity", "From invisible to opaque.", 0, 1],
    ["sunVineReflect", "vines mirror", "Strength of reflected sky and sunlight.", 0, 1],
    ["sunVineCrystal", "vines crystal", "From organic curves to faceted glass.", 0, 1],
    ["sunTowerAlpha", "city opacity", "From invisible to opaque.", 0, 1],
    ["sunTowerReflect", "city mirror", "Strength of reflected sky and sunlight.", 0, 1],
    ["sunTowerCrystal", "city crystal", "From organic curves to faceted glass.", 0, 1],
    ["sunFigAlpha", "fig roots opacity", "From invisible to opaque.", 0, 1],
    ["sunFigReflect", "fig roots mirror", "Strength of reflected sky and sunlight.", 0, 1],
    ["sunFigCrystal", "fig roots crystal", "From organic curves to faceted glass.", 0, 1],
    ['sunCity','city position','Where the first terraces stand along the flight. At 1 the camera reaches them at the end.',0,1.5],
    ['sunVines','vines','Length and abundance of trailing vines on the banks.',0,2],
    ['sunCanopy','canopy','Height of the trees beside the river.',.45,1.8],
    ['sunLayers','layers','Relief of the forested slopes behind the banks.',0,2],
    ['sunWild','variety','Variation in crown shapes, colour and palm clusters.',0,1.5],
    ['sunGrowth','shimmer','Initial crystalline sheen on leaves and water.',0,1],
    ['sunRise','change','Additional sheen over the edited recording. Zero holds the starting sheen.',0,2],
    ['sunGlass','glass','Translucent facets in the foliage, water and towers.',0,1],
    ['sunGlint','glints','Strength of glints on the current and at the tips of crystals.',0,2],
    ['sunTowers','height','Height of the skyline above the canopy.',0,1.6],
    ['sunSetback','setback','Offset terraces, stagger structural tubes and taper crowns.',0,1.5],
    ['sunGardens','gardens','Planted edges on residential roofs and sky terraces.',0,1.5],
    ['sunQuays','quays','Visibility of piers and covered riverside markets.',0,1],
    ['sunDensity','density','Number of towers beyond the first terraces.',0,1],
    ['sunChannel','width','Width of the river between the banks.',.65,1.65],
    ['sunSpeed','speed','Camera speed and day length. Shimmer follows the recording.',.01,3,true]
  ];
  KEYS.sunView = 1;
  KEYS.sunStorm=0;
  const weatherDials=[
    ["sunRain","intensity","From clear skies to a tropical downpour.",0,1],
    ["sunRainWind","squall","Direction and force of wind in the rain, crowns and vines.",-1,1],
    ["sunRainMist","rain mist","The depth of rain curtains and spray over the water.",0,1]
  ];
  for(const [key] of weatherDials)KEYS[key]=root.VC.DEFAULTS[key];
  for (const [key] of desertDials.concat(riverDials)) KEYS[key] = root.VC.DEFAULTS[key];
  /* A: the dials' values at this moment where a line sets them (autoAt). A change that comes only from the lines leaves the
     scene's own cadence alone: the next drawing picks the new values up. */
  let SBASE = '';
  function styleFrom(P, A) {
    const v = {}; for (const [k, d] of Object.entries(KEYS)) v[k] = P[k] === undefined ? d : P[k];
    const base = P.sun + ":" + P.sunText + ":" + P.sunRiverMotion + JSON.stringify(v), soft = !!A && base === SBASE;
    if (A) Object.assign(v, A);
    const key = A ? base + JSON.stringify(A) : base; if (key === SKEY) return S; SKEY = key; SBASE = base;
    const s = Object.assign({}, DEF, macro(MACROS.sunTex, num(v.sunTex, .55)), macro(MACROS.sunNight, num(v.sunNight, .7)), macro(MACROS.sunFlow, num(v.sunFlow, .6)));
    if (+P.sun === 2 && !v.sunPal) s.palette = 'umber';
    if (v.sunPal && PAL[v.sunPal]) s.palette = v.sunPal;
    s.wind *= num(v.sunWind, 1); s.mist = num(v.sunMist, 1); s.life = num(v.sunLife, 1); s.seed = num(v.sunSeed, 492) | 0;
    s.wordTex = num(v.sunWordTex, 0); s.couple = clamp(num(v.sunCouple, 0), 0, 1); s.lit = num(v.sunLit, 1); s.contrast = num(v.sunContrast, 3); s.depth = v.sunDepth === 'front' ? 'front' : 'among';
    s.letters = LETTERS.includes(v.sunLetters) ? v.sunLetters : 'drawn'; s.texDial = clamp(num(v.sunTex, .55)); s.flowDial = clamp(num(v.sunFlow, .6)); s.nightDial = clamp(num(v.sunNight, .7));
    // Interpolate both the vector colours and shader tints through Night's
    // palette stops so a slow automation curve never swaps the whole sky.
    if (+P.sun === 3 && !v.sunPal && A && A.sunNight != null) {
      const stops = MACROS.sunNight;
      let i = 0;
      while (i < stops.length-2 && s.nightDial > stops[i+1][0]) i++;
      const [a, x] = stops[i], [b, y] = stops[i+1], f = (s.nightDial-a)/(b-a);
      const left = PAL[x.palette], right = PAL[y.palette];
      s.riverPalette = {sat:lerp(left.sat,right.sat,f)};
      for (const k of ["amb","ts","tl"]) s.riverPalette[k] = left[k].map((v,j)=>lerp(v,right[k][j],f));
    }
    if (s.pix !== S.pix) want.resize = true;
    for (const [key,,, min, max] of desertDials.concat(riverDials)) s[key] = clamp(num(v[key], KEYS[key]), min, max);   // speed 0 (the old resting camera) reads as the slowest pace
    s.sunStorm=+v.sunStorm===1;
    s.originalRiver=P.sunRiverMotion==="original";
    for(const [key,,,lo,hi] of weatherDials)s[key]=clamp(num(v[key],KEYS[key]),lo,hi);
    s.amazon = +P.sun === 3; s.riverMix=s.amazon && P.sunText==="river" ? clamp(num(v.sunRiverMaterial,.68)):1; s.riverBend=clamp(num(v.sunRiverBend,1)); s.sunView = Math.round(clamp(num(v.sunView,1),0,2)); s.desert = +P.sun >= 2; S = s; if (!soft) { want.scene = true; LAYKEY = ''; } return S;
  }
  const M = {}; const mv = (k) => (M[k] !== undefined ? M[k] : S[k]);
  function hash(i, j) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul((j | 0) + (S.seed | 0) * 131, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 2147483648 - 1;
  }
  const PAL = {
    umber: { amb: [.20, .145, .14], sat: 1, ts: [1, .96, .94], tl: [1, 1, 1] },
    wake: { amb: [.21, .2, .38], sat: 1.5, ts: [.85, .95, 1.3], tl: [1.12, 1, .86] },
    nocturne: { amb: [.10, .15, .25], sat: 1.1, ts: [.8, .95, 1.2], tl: [1.05, 1, .95] },
    absinthe: { amb: [.10, .21, .13], sat: 1.2, ts: [.85, 1.1, .9], tl: [1.05, 1.05, .8] },
    ink: { amb: [.18, .17, .16], sat: .12, ts: [1, .97, .92], tl: [1, .98, .94] },
    sodium: { amb: [.07, .14, .16], sat: 1.25, ts: [.68, 1.02, 1.14], tl: [1.2, 1, .68] },
    oxblood: { amb: [.21, .07, .09], sat: 1.15, ts: [1.18, .76, .82], tl: [1.07, 1, .88] },
    riso: { amb: [.27, .08, .2], sat: 1.5, ts: [1.36, .58, 1.02], tl: [.7, 1.18, 1.1] } };
  const HUES = {
    fire: [[.36, .05, .03], [1, .42, .1], [1, .92, .66]], absinthe: [[.02, .2, .12], [.22, .84, .48], [.92, 1, .7]],
    ultraviolet: [[.11, .03, .28], [.54, .24, 1], [1, .62, .92]], peacock: [[.02, .15, .25], [.07, .71, .79], [.96, .89, .48]],
    rose: [[.25, .02, .13], [1, .24, .5], [1, .82, .7]] };
  const KINDS = ['tongues', 'vortex', 'marble', 'ribbons', 'embers'];

  /* ---------- layers: A colour, D light response, F what stands in front of the words (the nearest seed heads) ---------- */
  const mkc = () => doc.createElement('canvas');
  const cA = mkc(), cD = mkc(), cF = mkc(), cT = mkc(), cI = mkc(), view = mkc();
  let gA = cA.getContext('2d'), gD = cD.getContext('2d');
  const gF = cF.getContext('2d'), gT = cT.getContext('2d'), gI = cI.getContext('2d'), gNull = mkc().getContext('2d');
  let gl = null, RW = 640, RH = 360, OW = 0, OH = 0;
  const want = { resize: true };
  function resize() {
    staticRiverLayers=false;
    RW = Math.max(96, Math.round(W / S.pix)); RH = Math.max(96, Math.round(H / S.pix));
    for (const c of [cA, cD, cF]) { c.width = RW; c.height = RH; }
    if (gl) { gl.bindTexture(gl.TEXTURE_2D, TX.scene); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, RW, RH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
    want.resize = false; want.scene = true;
  }

  /* ---------- drawing primitives (Technically Speaking's) ---------- */
  let pid = 0, BOIL = 0, bseed = 0, SCL = 1, FR = 0;
  function mk(a, close) {
    const n = a.length >> 1, q = new Array(n);
    for (let i = 0; i < n; i++) { let x = a[2 * i], y = a[2 * i + 1];
      if (BOIL) { pid++; const b = BOIL / SCL; x += hash(pid, bseed) * b; y += hash(pid + 5003, bseed) * b; } q[i] = [x, y]; }
    const p = new Path2D();
    if (close) { const l = q[n - 1]; p.moveTo((l[0] + q[0][0]) / 2, (l[1] + q[0][1]) / 2);
      for (let i = 0; i < n; i++) { const c = q[i], d = q[(i + 1) % n]; p.quadraticCurveTo(c[0], c[1], (c[0] + d[0]) / 2, (c[1] + d[1]) / 2); } p.closePath(); }
    else { p.moveTo(q[0][0], q[0][1]); for (let i = 1; i < n - 1; i++) { const c = q[i], d = q[i + 1]; p.quadraticCurveTo(c[0], c[1], (c[0] + d[0]) / 2, (c[1] + d[1]) / 2); } p.lineTo(q[n - 1][0], q[n - 1][1]); }
    return p;
  }
  const dcol = (r, g, b) => `rgb(${clamp(r) * 255 | 0},${clamp(g) * 255 | 0},${clamp(b) * 255 | 0})`;
  function emis(a, col, al = 1) { const p = mk(a, 1); gA.fillStyle = col; gA.fill(p); gD.globalCompositeOperation = 'source-over'; gD.fillStyle = dcol(0, 0, al); gD.fill(p); return p; }
  function ink(a, w = 1.5, col = '#1c0e0a', close = 0) { const p = mk(a, close); gA.strokeStyle = col; gA.lineWidth = w * 1.5 * mv('line') / SCL; gA.lineCap = gA.lineJoin = 'round'; gA.stroke(p); return p; }
  function X(tx, ty, r, sx, sy, fn) {
    for (const g of [gA, gD]) { g.save(); g.translate(tx, ty); g.rotate(r); g.scale(sx, sy); }
    const o = SCL; SCL *= Math.abs(sy); fn(); SCL = o; gA.restore(); gD.restore();
  }
  function ell(x, y, rx, ry, n = 10) { const a = []; for (let i = 0; i < n; i++) { const t = i / n * TAU; a.push(x + Math.cos(t) * rx, y + Math.sin(t) * ry); } return a; }

  /* ---------- pass 1: the scene, at the grain's size (Technically Speaking's shader, without its smoke and peeks) ---------- */
  const VS = `#version 300 es
in vec2 a; out vec2 v;
void main(){ v=vec2(a.x*.5+.5, .5-a.y*.5); gl_Position=vec4(a,0.,1.); }`;
  const FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uA,uD;
uniform float uT,uSeed,uTrans,uSwAmt,uLiquid,uLevels,uVeil,uSat,uHalo,uKey,uBlow,AR;
uniform int uKind;
uniform vec3 uL1,uL2,uAmb,uC1,uC2,uC3,uTintS,uTintL;
uniform vec4 uL1c,uL2c,uWind;
uniform vec2 uSwC;
float h1(vec2 p){ p+=uSeed*7.31; vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int b[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(b[i.y*4+i.x])/16.; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float swirl(vec2 p,float t,int kind,vec2 c){
  vec2 q=p-c;
  if(kind==0){ vec2 w=vec2(fbm(q*2.+vec2(0.,t*.9)),fbm(q*2.+vec2(5.2,t*.7)))-.5; float f=fbm(vec2(q.x*3.+w.x*2.4,q.y*1.5+t*1.5+w.y*1.2)); return pow(f,1.25)*1.75; }
  if(kind==1){ float r=length(q)+1e-3,a=atan(q.y,q.x); a+=1.3/(r+.22)+t*.6; vec2 s=vec2(cos(a),sin(a))*r;
    float f=fbm(s*3.2+fbm(s*2.-t*.3)*1.6); float arms=.5+.5*sin(a*3.+log(r)*6.-t*2.); return f*(.55+1.1*arms)*1.25; }
  if(kind==2){ vec2 w1=vec2(fbm(q*1.5+t*.16),fbm(q*1.5+3.1-t*.12)); vec2 w2=vec2(fbm(q*1.5+w1*3.+1.7),fbm(q*1.5+w1*3.+9.2));
    float f=fbm(q*1.5+w2*3.2); return smoothstep(.22,.75,f)*1.15+.16*sin(f*24.+t); }
  if(kind==3){ float y=q.y+(fbm(q*1.3+vec2(t*.2,0.))-.5)*1.3,f=0.;
    for(int i=0;i<3;i++){ float k=float(i); float b=abs(sin(y*(5.+k*3.)+t*(.7+k*.4)+fbm(q*2.+k*4.)*4.)); f+=pow(1.-b,5.)*(1.-k*.22); } return f*.95; }
  vec2 g=q*vec2(16.,5.); g.y+=t*2.2; g.x+=sin(g.y*.5+t)*.5; vec2 id=floor(g),f=fract(g)-.5; vec2 off=vec2(h1(id),h1(id+19.7))-.5;
  float on=step(.62,h1(id+7.3)); float d=length((f-off*.5)*vec2(1.,.28)); float sp=on*smoothstep(.1,0.,d)*(.5+.5*sin(t*5.+h1(id+3.)*40.));
  vec2 w=vec2(fbm(q*2.+vec2(0.,t*.9)),fbm(q*2.+vec2(5.2,t*.7)))-.5; return sp*1.5+pow(fbm(vec2(q.x*2.6+w.x*2.,q.y*1.4+t*1.3+w.y)),1.3)*1.35; }
vec3 ramp(float f){ f=clamp(f,0.,1.5); vec3 c=mix(vec3(0.),uC1,smoothstep(0.,.34,f)); c=mix(c,uC2,smoothstep(.3,.68,f)); return mix(c,uC3,smoothstep(.66,1.1,f)); }
vec2 blow(vec2 p){ vec2 r=p-uWind.xy; return uWind.zw*2.4*exp(-dot(r,r)/.11); }
vec3 scene(vec2 uv,vec2 p){
  uv=clamp(uv,vec2(.001),vec2(.999));
  vec3 alb=texture(uA,uv).rgb,dat=texture(uD,uv).rgb;
  float d1=length(p-uL1.xy)/uL1.z*(1.+.7*uKey),l1=uL1c.a*(1.+.25*uKey)/(1.+d1*d1+.6*uKey*d1*d1*d1*d1);
  float d2=length(p-uL2.xy)/uL2.z*(1.+.5*uKey),l2=uL2c.a*(1.-.2*uKey)/(1.+d2*d2+.4*uKey*d2*d2*d2*d2);
  float dn=(bayer(gl_FragCoord.xy)-.5)*.3;
  float q1=floor(clamp(l1,0.,1.6)*5.+.5+dn)/5., q2=floor(clamp(l2,0.,1.6)*4.+.5+dn)/4.;
  vec3 col=alb*uAmb*(1.-.72*clamp(uKey,0.,1.2));
  col+=alb*uL1c.rgb*q1*dat.r; col+=alb*uL2c.rgb*q2*dat.g;
  col=pow(col,vec3(1.+.32*uKey))*(1.+.22*uKey);
  col+=alb*dat.b*1.7;
  col+=uL1c.rgb*uHalo*exp(-pow(length(p-uL1.xy)/(uL1.z*.3),2.))*.5;
  return col;
}
void main(){
  vec2 p=vec2(v.x*AR,v.y); float k=uTrans;
  vec2 sp=p;
  if(k>0.){
  vec2 q=p-uSwC; float r=length(q); q=rot(k*k*6.5*uSwAmt*exp(-r*1.3))*q;
  vec2 fl=vec2(fbm(p*2.5+uT*.3),fbm(p*2.5+7.+uT*.3))-.5; q+=fl*k*.6*uSwAmt;
  sp=uSwC+q;
  }
  if(uLiquid>0.)sp+=(vec2(fbm(p*1.6+uT*.25),fbm(p*1.6+4.+uT*.25))-.5)*.008*uLiquid;
  vec3 col=scene(vec2(sp.x/AR,sp.y),sp);
  float f=swirl(p-blow(p)*uBlow,uT,uKind,uSwC); vec3 sw=ramp(f*(.42+.6*k));
  if(k>0.){
  float n=fbm(p*5.+uSeed), m=smoothstep(0.,.4,k*1.5-n*1.4-.05);
  col=mix(col,sw,m); col+=sw*k*.4*(1.-m);
  }
  float edge=smoothstep(.3,1.,length((v-.5)*vec2(1.5,1.75))); col+=ramp(f*.8)*uVeil*edge*.75;
  col*=1.-(.35+.3*uKey)*smoothstep(.45,1.1,length((v-.5)*vec2(1.2,1.5)));
  float lum=dot(col,vec3(.299,.587,.114)); col=mix(vec3(lum),col,uSat); col*=mix(uTintS,uTintL,smoothstep(0.,.6,lum));
  col=sqrt(max(col,0.)); col=floor(col*uLevels+.5+(bayer(gl_FragCoord.xy)-.5)*.4)/uLevels; col*=col;
  o=vec4(col,1.);
}`;
  /* ---------- pass 2: the words, at the picture's own size, lit by the scene ----------
     face: the sky's fill and the ambient, with a little of the sun spilled on it; rim: the sun on the edges that face it;
     mist laid over them near the horizon; a contrast floor against what lies behind (lighter or darker, whichever keeps them
     readable); the rim added after the floor; the nearest seed heads in front (depth "among"); the whole layer gone while a
     turn's flames pass. */
  const CS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uScene,uText,uFore;
uniform float uDesert;
uniform vec3 uL1,uL2,uAmb; uniform vec4 uL1c,uL2c,uMist;
uniform vec2 uTexel,uMistY,uScTexel;
uniform float AR,uLit,uContrast,uDepth,uTrans,uRim;
uniform float uCouple,uGust; uniform vec4 uWind;                     // the field on the words: gusts, and the cursor's wind (where, which way)
uniform float uTex,uT,uLiquid,uBoil,uStep,uLevels,uSat; uniform vec2 uRes; uniform vec3 uTintS,uTintL;
uniform sampler2D uInk; uniform int uMode; uniform vec3 uInkC; uniform float uSeed,uHot,uGrainAmt,uStampN;   // how the letters are made (uMode: 0 drawn, 1 stamped, 2 sown, 3 cel, 4 ember)   // the scene's texture on the words (uTex 0..1)
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int b[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(b[i.y*4+i.x])/16.; }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
void main(){
  vec2 sv=vec2(v.x,1.-v.y);                                          // the scene was drawn into a framebuffer: its rows run bottom up
  vec3 bg=texture(uScene,sv).rgb;
  // with texture on the words, they are read through the scene's own making: its flow and boil move them, its grain cuts them
  // into its pixels (toward the scene's pixel size as uTex rises), and at the end its colour steps and tint fall on them too
  vec2 tv=v, p0=vec2(v.x*AR,v.y);
  if(uCouple>0.){                                                     // the gusts sway the words; the cursor's wind pushes them
    vec2 w=vec2(vn(p0*2.3+vec2(uT*.55,0.)),vn(p0*2.3+vec2(9.,uT*.4)))-.5, r=p0-uWind.xy;
    tv-=(vec2(uGust*.007+w.x*.007,w.y*.005)+uWind.zw*1.4*exp(-dot(r,r)/.05))*uCouple/vec2(AR,1.);
  }
  if(uTex>0.){
    tv+=(vec2(fbm(p0*1.6+uT*.25),fbm(p0*1.6+4.+uT*.25))-.5)*.008*uLiquid*uTex/vec2(AR,1.);
    tv+=(vec2(vn(p0*7.+uStep*3.17),vn(p0*7.+uStep*3.17+9.3))-.5)*uBoil*1.5*uTex/vec2(uRes.y*AR,uRes.y);
    vec2 R=mix(1./uTexel,uRes,uTex); tv=(floor(tv*R)+.5)/R;
  }
  vec4 tx=texture(uText,tv); float ia=0.,edge=0.,tone=1.;
  vec2 scell=floor(tv*uRes), lodR=vec2(log2(max(1.,1./(uTexel.x*uRes.x))));
  if(uMode==1){
    // stamped: every pixel of the scene is letter or not, by how much of it the letter covers, dithered like the grass's
    // colour steps; a scene pixel of letter with no letter beside it is inked, so each word reads as a sprite of the field
    vec2 SR=uRes/uStampN; scell=floor(tv*SR); vec2 cc=(scell+.5)/SR, dx=vec2(1./SR.x,0.), dy=vec2(0.,1./SR.y); float L=lodR.x+log2(uStampN);
    vec4 m=textureLod(uText,cc,L); float th=.2+.6*bayer(scell), on=step(th,m.a);
    float nb=min(min(textureLod(uText,cc+dx,L).a,textureLod(uText,cc-dx,L).a),min(textureLod(uText,cc+dy,L).a,textureLod(uText,cc-dy,L).a));
    tx=vec4(m.rgb/max(m.a,.001)*on,on); edge=on*step(nb,.35)*.85;
  } else if(uMode==2){
    // sown: the letter is grown out of the grain: an erosion field fixed to the scene's pixels (clumps and single grains,
    // the grains reseeded at each drawing as the boil runs) eats the edges and pits the body, and the grains vary its tone
    float st=floor(uStep)*step(.05,uBoil), e=smoothstep(.22,.82,.55*fbm(scell*.11+uSeed)+.45*h1(scell+st*vec2(13.1,7.3)));
    float k=tx.a*.96-(1.-tx.a)*.4, th=mix(.25,.6,uGrainAmt)+.55*e; tx.a=smoothstep(th,th+.06,k); tone=mix(.78,1.18,h1(scell*1.37+3.1));
  } else if(uMode==3){ ia=texture(uInk,tv).a; }                        // cel: the outline's ink line, drawn apart
  else if(uMode==4){
    // ember: the letters give light: their glow (the letters blurred, from the texture's smaller copies) falls on the ground
    float L=lodR.x+1.; vec4 g1=textureLod(uText,tv,L+1.),g2=textureLod(uText,tv,L+3.);
    vec3 gc=mix(g2.rgb/max(g2.a,.001),vec3(1.,.5,.18),.55); float fl=.85+.3*vn(vec2(uT*5.,tv.x*9.));
    bg*=1.-.45*g1.a*smoothstep(.25,.7,lum(bg))*(1.-uTrans);             // smoke: a bright ground darkens round the letters first
    bg=min(bg+gc*(g1.a*.45+g2.a*.9)*uHot*fl*(1.-uTrans),vec3(1.));
    float ed=1.-smoothstep(.55,.95,tx.a); tx.a*=step(h1(scell+floor(uT*9.))*ed*.9,tx.a*.9);   // the edges burn away and back
  }
  // On bright, moving sand a dark keyline keeps a whole letter in one ink.
  if(uDesert>0. && uContrast>1.){
    vec2 dx=vec2(uTexel.x,0.)*uRim, dy=vec2(0.,uTexel.y)*uRim;
    float stroke=max(max(texture(uText,tv+dx).a,texture(uText,tv-dx).a),
                     max(texture(uText,tv+dy).a,texture(uText,tv-dy).a));
    bg=mix(bg,vec3(.048,.025,.073),stroke*min(.88,(uContrast-1.)*.28));
  }
  if(tx.a<.004&&ia<.004){ o=vec4(bg,1.); return; }
  vec2 p=vec2(tv.x*AR,tv.y);
  vec3 alb=tx.rgb/max(tx.a,.001);
  float d1=length(p-uL1.xy)/uL1.z,l1=uL1c.a/(1.+d1*d1), d2=length(p-uL2.xy)/uL2.z,l2=uL2c.a/(1.+d2*d2);
  vec3 face=alb*(uAmb*1.6+uL2c.rgb*l2*.9+uL1c.rgb*l1*.28);
  vec2 dir=uL1.xy-p; dir=normalize(vec2(dir.x/AR,dir.y)+1e-5)*uTexel*uRim;
  if(uMode==3){ float sh=tx.a*(1.-texture(uText,tv-dir*3.5).a); face*=1.-.38*step(.5,sh); }   // cel: two tones, the side away from the sun in shade
  if(uMode==4){ face=mix(mix(vec3(1.,.55,.2),vec3(1.,.95,.82),smoothstep(.4,1.,tx.a)),alb,.18)*(.88+.24*vn(vec2(uT*3.,p.x*4.))); }   // ember: lit from within, hot at the core
  float a1=texture(uText,tv+dir).a,a2=texture(uText,tv+dir*2.).a;
  float rim=clamp(tx.a-.55*a1-.45*a2,0.,1.)*clamp(l1,0.,1.4);
  vec3 wc=uMode==4?face:mix(alb,face,uLit); wc*=tone;
  float mb=clamp(1.-abs(v.y-uMistY.x)/uMistY.y,0.,1.); wc=mix(wc,uMist.rgb,mb*mb*uMist.a*uLit);
  // the ground behind the word, a little blurred so a letter keeps one tone
  vec3 b=bg*.4; b+=texture(uScene,sv+vec2(uScTexel.x*3.,0.)).rgb*.15; b+=texture(uScene,sv-vec2(uScTexel.x*3.,0.)).rgb*.15;
  b+=texture(uScene,sv+vec2(0.,uScTexel.y*3.)).rgb*.15; b+=texture(uScene,sv-vec2(0.,uScTexel.y*3.)).rgb*.15;
  float lb=uDesert>0.?min(.085,lum(b)):lum(b),lt=lum(wc),want=uContrast;
  if(want>1.){
    float up=want*(lb+.05)-.05, dn=(lb+.05)/want-.05, cr=(max(lt,lb)+.05)/(min(lt,lb)+.05);
    if(cr<want){
      bool light=uMode==4 || (lum(alb)>lb ? up<=1. : dn<0.);
      if(light){ float g=clamp(up,0.,1.)/max(lt,.02); wc=min(wc*g+vec3(max(0.,up-lt*g)),vec3(1.)); }
      else { wc*=clamp(max(dn,0.)/max(lt,.001),0.,1.); }
    }
  }
  wc=min(wc+uL1c.rgb*rim*1.6*uLit,vec3(1.));                        // the rim after the floor: the sun's edge stays bright on a dark letter
  if(edge+ia>0.){ vec3 ik=uInkC*(.75+uAmb*1.2+uL2c.rgb*l2*.35); wc=mix(wc,ik,clamp(edge+ia,0.,1.)); tx.a=max(tx.a,ia); }   // ink: the cel's line, the stamp's edge
  if(uTex>0.){                                                       // the scene's colour steps, saturation and tint
    float lm=dot(wc,vec3(.299,.587,.114)); vec3 c=mix(vec3(lm),wc,uSat); c*=mix(uTintS,uTintL,smoothstep(0.,.6,lm));
    c=sqrt(max(c,0.)); c=floor(c*uLevels+.5+(bayer(gl_FragCoord.xy*uRes.x*uTexel.x)-.5)*.4)/uLevels; c*=c;
    wc=mix(wc,c,uTex); tx.a=mix(tx.a,step(.5,tx.a),uTex*uTex);       // and, fully on, the edge of each letter as hard as the grass's
  }
  float fa=texture(uFore,v).a*uDepth;
  float a=tx.a*(1.-uTrans)*(1.-fa);
  o=vec4(mix(bg,wc,a),1.);
}`;
  const TX = {}, UL = {}, UC = {};
  let prog = null, comp = null, fb = null;
  function glInit() {
    gl = view.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false });
    if (!gl) return false;
    const sh_ = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    const link = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh_(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh_(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); return null; } return p; };
    prog = link(FS); comp = link(CS); if (!prog || !comp) { gl = null; return false; }
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const p of [prog, comp]) { const loc = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); }
    const tex = (f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 4, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return t; };
    TX.A = tex(gl.NEAREST); TX.D = tex(gl.NEAREST); TX.scene = tex(gl.NEAREST); TX.F = tex(gl.NEAREST); TX.T = tex(gl.LINEAR); TX.I = tex(gl.LINEAR);
    fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, TX.scene, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(prog); gl.uniform1i(gl.getUniformLocation(prog, 'uA'), 0); gl.uniform1i(gl.getUniformLocation(prog, 'uD'), 1);
    gl.useProgram(comp); gl.uniform1i(gl.getUniformLocation(comp, 'uScene'), 2); gl.uniform1i(gl.getUniformLocation(comp, 'uText'), 3); gl.uniform1i(gl.getUniformLocation(comp, 'uFore'), 4); gl.uniform1i(gl.getUniformLocation(comp, 'uInk'), 5);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    return true;
  }
  const U = (n) => UL[n] || (UL[n] = gl.getUniformLocation(prog, n));
  const UCo = (n) => UC[n] || (UC[n] = gl.getUniformLocation(comp, n));
  function up(unit, t, src) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }

  /* ---------- the parts: every thing in the field is a cel in Technically Speaking's schema (one SVG per part: data-part,
     data-origin, data-unit, shapes named by material in data-mat, an "ink" group and a "light-key" group), drawn here once from a
     fixed seed and read back through the same loader as a restyled part would be ---------- */
  const Y0 = 598;                                                        // the foot of the far trees
  function prng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const f2 = v => +v.toFixed(2);
  // a smooth line through points, written with M, C and Z only (what the tracer writes)
  function crPath(P, closed = true) {
  const n = P.length, g = i => closed ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f2(P[0][0])},${f2(P[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    d += `C${f2(p1[0] + (p2[0] - p0[0]) / 6)},${f2(p1[1] + (p2[1] - p0[1]) / 6)} ${f2(p2[0] - (p3[0] - p1[0]) / 6)},${f2(p2[1] - (p3[1] - p1[1]) / 6)} ${f2(p2[0])},${f2(p2[1])}`; }
  return d + (closed ? 'Z' : '');
  }
  // the outline of a strip of varying width along a centre line
  function ribbon(C, wf) {
  const n = C.length, L = [], R = [];
  for (let i = 0; i < n; i++) { const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = wf(i / (n - 1));
    L.push([C[i][0] - dy / l * w, C[i][1] + dx / l * w]); R.push([C[i][0] + dy / l * w, C[i][1] - dx / l * w]); }
  return L.concat(R.reverse());
  }
  function ellP(cx, cy, rx, ry, rot = 0, n = 8, jit = 0, r = null) {
  const a = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) { const t = i / n * TAU, k = 1 + (r ? (r() - .5) * 2 * jit : 0), x = Math.cos(t) * rx * k, y = Math.sin(t) * ry * k; a.push([cx + x * c - y * s, cy + x * s + y * c]); }
  return a;
  }
  function svgPart(name, shapes, origin, points) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of shapes) for (const p of s.subs) for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const pad = 4, dx = pad - x0, dy = pad - y0, w = Math.ceil(x1 - x0 + pad * 2), h = Math.ceil(y1 - y0 + pad * 2);
  const grp = id => { const it = shapes.filter(s => s.g === id); if (!it.length) return '';
    return ` <g id="${id}">\n` + it.map(s => `  <path${s.mat ? ` data-mat="${s.mat}"` : ''} fill="${s.fill}" d="${s.subs.map(p => crPath(p.map(([x, y]) => [x + dx, y + dy]))).join('')}"/>`).join('\n') + '\n </g>\n'; };
  const pts = Object.entries(points || {}).map(([k, v]) => `${k}:${f2(v[0] + dx)},${f2(v[1] + dy)}`).join(';');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" data-part="${name}" data-origin="${f2(origin[0] + dx)} ${f2(origin[1] + dy)}" data-unit="1"${pts ? ` data-points="${pts}"` : ''}>\n` + grp('ink') + grp('fills') + grp('light-key') + '</svg>\n';
  }
  const INKC = '#1c0e0a';
  // a blade of grass, 200 tall, standing on its origin
  function bladePart(name, bend, droop, w0, r) {
  const N = 9, h = 200, C = [];
  for (let i = 0; i <= N; i++) { const s = i / N; C.push([bend * h * s * s + (r() - .5) * 2.4, -h * (s - droop * s * s * s)]); }
  const wf = k => s => s >= 1 ? 0 : (w0 * .5 * Math.pow(1 - s, .62) * (1 + .3 * Math.sin(s * 3.3)) + .35) * k;
  return svgPart(name, [
    { g: 'ink', mat: 'ink', fill: INKC, subs: [ribbon(C, s => s >= 1 ? .6 : wf(1)(s) + 1.3)] },
    { g: 'fills', mat: 'grass', fill: '#3f7d2c', subs: [ribbon(C, wf(1))] },
    { g: 'light-key', fill: '#ffffff', subs: [ribbon(C.slice(1), wf(.42))] }], [0, 0], { tip: C[N] });
  }
  // a seed head on its stem, 300 tall: a loose, drooping panicle
  function stalkPart(name, bend, nb, r) {
  const h = 300, P = s => [bend * h * s * s, -h * s], stem = []; for (let i = 0; i <= 10; i++) stem.push(P(i / 10));
  const br = [], seeds = [], lits = [], leaf = [];
  for (let i = 0; i < nb; i++) {
    const s = .46 + .52 * (i + r() * .6) / nb, side = (i % 2 ? 1 : -1) * (r() < .15 ? -1 : 1), [bx, by] = P(s), L = (20 + (1 - s) * 190) * (.65 + .5 * r()), up = .5 + .3 * r(), C = [];
    for (let q = 0; q <= 5; q++) { const u = q / 5; C.push([bx + side * L * (.8 * u - .12 * u * u), by - L * (up * u - (up + .25) * u * u)]); }   // out and up, then over and down
    br.push(ribbon(C, u => u >= 1 ? 0 : .95 * (1 - .6 * u) + .25));
    const ns = 2 + Math.floor(r() * 3 + (1 - s) * 3);
    for (let k = 0; k < ns; k++) { const u = .42 + .58 * (k + r() * .5) / ns, q = Math.min(4, Math.floor(u * 5)), f = u * 5 - q, x = lerp(C[q][0], C[q + 1][0], f), y = lerp(C[q][1], C[q + 1][1], f), rot = side * (.5 + .5 * u) + (r() - .5) * .5, rx = 1.5 + r() * .8, ry = 3 + r() * 1.5;
      seeds.push(ellP(x + side * 1, y + ry * .7, rx, ry, rot, 6)); if (k % 2) lits.push(ellP(x + side * 1, y + ry * .55, rx * .5, ry * .55, rot, 5)); }
  }
  for (let k = 0; k < 3; k++) seeds.push(ellP(P(1)[0] + (k - 1) * 2.2, -h - 2 - k % 2 * 3, 1.7, 3.6, (k - 1) * .3, 6));
  { const s = .22 + r() * .12, side = r() < .5 ? -1 : 1, [bx, by] = P(s), C = []; for (let q = 0; q <= 6; q++) { const u = q / 6; C.push([bx + side * 86 * u * (1 - .15 * u), by - 70 * u + 96 * u * u]); }
    leaf.push(ribbon(C, u => u >= 1 ? 0 : 3.4 * Math.pow(1 - u, .7) + .3)); }
  const stemW = s => s >= 1 ? .4 : 2.3 - 1.6 * s;
  return svgPart(name, [
    { g: 'ink', mat: 'ink', fill: INKC, subs: [ribbon(stem, s => stemW(s) + 1.2)] },
    { g: 'fills', mat: 'grass-dry', fill: '#7c4b2c', subs: leaf },
    { g: 'fills', mat: 'stalk', fill: '#5c3b29', subs: [ribbon(stem, stemW)].concat(br) },
    { g: 'fills', mat: 'seed', fill: '#6f4a31', subs: seeds },
    { g: 'light-key', fill: '#ffffff', subs: lits }], [0, 0], { tip: P(1) });
  }
  // a streak of cloud, about 400 by 70: flat-bottomed lobes along a slow wave, thinning to wisps
  function cloudPart(name, nl, thick, r) {
  const body = [], lit = [], wide = [], ph = r() * TAU;
  for (let i = 0; i < nl; i++) { const u = i / (nl - 1), e = Math.sin(Math.PI * (.08 + .84 * u)), cx = 30 + 340 * u + (r() - .5) * 26, cy = 36 + Math.sin(ph + u * 5) * 9 + (r() - .5) * 8, rx = (34 + 44 * r()) * (.5 + .6 * e), ry = thick * (.45 + .75 * e) * (.7 + .6 * r());
    const o = ellP(cx, cy, rx, ry, (r() - .5) * .12, 11, .2, r).map(([x, y]) => [x, y > cy ? cy + (y - cy) * .55 : y]);
    body.push(o); wide.push(o.map(([x, y]) => [cx + (x - cx) * 1.03 + Math.sign(x - cx) * 1.6, cy + (y - cy) * 1.1 + Math.sign(y - cy) * 1.4]));
    if (rx > 26) lit.push(o.map(([x, y]) => [cx + (x - cx) * .82, cy + ry * .2 + (y - cy) * .46])); }
  for (let k = 0; k < 3; k++) { const cx = r() < .5 ? r() * 70 : 330 + r() * 70, cy = 22 + r() * 30; body.push(ellP(cx, cy, 16 + r() * 26, 1.6 + r() * 2.6, 0, 8, .15, r)); }
  return svgPart(name, [
    { g: 'ink', mat: 'ink', fill: INKC, subs: wide },
    { g: 'fills', mat: 'cloud', fill: '#2a2070', subs: body },
    { g: 'fills', mat: 'cloud-lit', fill: '#c45a18', subs: lit },
    { g: 'light-key', fill: '#ffffff', subs: lit }], [200, 36]);
  }
  // the far trees: a strip 400 wide that repeats, low rounded crowns with a nearer hedge under them
  function treesPart(name, r) {
  const top = (f, a) => { const P = []; for (let x = -10; x <= 410; x += 5) { const u = x / 400 * TAU; P.push([x, f(u) + a]); } return P.concat([[412, 40], [-12, 40]]); };
  const p1 = r() * TAU, p2 = r() * TAU, p3 = r() * TAU;
  const far = top(u => 15 - 4.6 * Math.abs(Math.sin(u * 5.5 + p1)) - 3 * Math.abs(Math.sin(u * 13 + p2)) - 1.6 * Math.sin(u * 3 + p3) - 3.4 * Math.pow(Math.max(0, Math.sin(u * 2 + p2)), 6), 0);
  const near = top(u => 24 - 2.6 * Math.abs(Math.sin(u * 9 + p3)) - 1.8 * Math.abs(Math.sin(u * 21 + p1)) - 1.2 * Math.sin(u * 4 + p2), 0);
  return svgPart(name, [
    { g: 'ink', mat: 'ink', fill: INKC, subs: [far.map(([x, y]) => [x, y - 1.1])] },
    { g: 'fills', mat: 'trees', fill: '#586048', subs: [far] },
    { g: 'fills', mat: 'trees-near', fill: '#3f4534', subs: [near] }], [0, 34]);
  }
  const PHASES = ['gold', 'low sun', 'afterglow', 'dusk', 'night'], PH_U = [0, .28, .5, .74, 1];
  // The air at each hour, top to bottom: a zenith, b high, c middle, d low, e horizon, f glow; g high cloud, h low cloud, i cloud lit from under;
  // j mist, k far trees. Hour 3 is the hour of the picture this piece was framed from. Each is a swatch under "sky colours".
  const SKY = [
  { a: '#5578c4', b: '#8a9bd6', c: '#c8b4cc', d: '#f3c48a', e: '#ffd874', f: '#fff0ae', g: '#8880b8', h: '#b48a98', i: '#ffc37c', j: '#c6c49c', k: '#4f5e3c' },
  { a: '#4654ac', b: '#7862b4', c: '#c07a92', d: '#f09850', e: '#ffbe46', f: '#ffe88c', g: '#54468c', h: '#8a4858', i: '#ff9848', j: '#b2aa86', k: '#454f36' },
  { a: '#5a3cb8', b: '#7654c8', c: '#8c4a7a', d: '#d8701e', e: '#f6a21c', f: '#ffd640', g: '#2a2070', h: '#7a3a2a', i: '#c45a18', j: '#90937a', k: '#586048' },
  { a: '#1c1a56', b: '#2e2472', c: '#5a2a6c', d: '#9c3a3c', e: '#d65e2a', f: '#f0983a', g: '#13113a', h: '#2a1838', i: '#70283c', j: '#566070', k: '#2a3038' },
  { a: '#05081a', b: '#081026', c: '#0b1630', d: '#0f2038', e: '#11243a', f: '#162c3e', g: '#040616', h: '#070a1c', i: '#0d1428', j: '#1e2c3e', k: '#0a111a' } ];
  const SKY_STOPS = [['a', 0], ['b', .3], ['c', .52], ['d', .74], ['e', .9], ['f', 1]];
  const SKY_NAME = { a: 'zenith', b: 'high', c: 'middle', d: 'low', e: 'horizon', f: 'glow', g: 'cloud high', h: 'cloud low', i: 'cloud lit', j: 'mist', k: 'trees' };
  // what the field is made of: colour, response to the sun, response to the sky
  const THINGS = { 'grass-deep': ['#22401f', .26, .5], grass: ['#3f7d2c', .3, .55], 'grass-light': ['#86b23c', .34, .6], 'grass-gold': ['#c7a23a', .38, .6], 'grass-dry': ['#7c4b2c', .34, .5],
  stalk: ['#5c3b29', .3, .5], seed: ['#6f4a31', .3, .5], field: ['#3f4a2b', .22, .6], 'field-deep': ['#141712', .1, .3] };
  let BAKED = {}; const MATS = {};
  { const r = prng(20261209), C = {}, Mt = {};
  [[.04, .0, 7], [.16, .06, 6], [.3, .12, 7], [-.22, .1, 6], [.52, .3, 6.5], [.7, .46, 5.5]].forEach(([b, d, w], i) => { const n = 'prop_blade_' + 'abcdef'[i]; C[n + '.svg'] = bladePart(n, b, d, w, r); });
  [[.1, 11], [-.16, 13], [.22, 9], [-.06, 15]].forEach(([b, nb], i) => { const n = 'prop_stalk_' + 'abcd'[i]; C[n + '.svg'] = stalkPart(n, b, nb, r); });
  [[6, 13], [8, 10], [7, 16], [9, 8], [5, 12], [8, 14]].forEach(([nl, th], i) => { const n = 'prop_cloud_' + 'abcdef'[i]; C[n + '.svg'] = cloudPart(n, nl, th, r); });
  C['scene_trees.svg'] = treesPart('scene_trees', r);
  for (const [m, [colour, key, fill]] of Object.entries(THINGS)) Mt[m] = { colour, key, fill, group: 'meadow' };
  SKY.forEach((row, i) => { for (const [l, colour] of Object.entries(row)) Mt['sky' + (i + 1) + '-' + l] = { colour, group: 'sky' + (i + 1) }; });
  BAKED = C; Object.assign(MATS, Mt); }


  /* ---------- the cel loader (Technically Speaking's): each filled path goes to layer A as flat colour and to layer D as light
     response; groups named light-key, light-fill, shade and emit steer the light ---------- */
  const CELS = {};
  const ROLE = [[/light[-_ ]?key|lit[-_ ]?key|key[-_ ]?light/i, 'key'], [/light[-_ ]?fill|lit[-_ ]?fill|fill[-_ ]?light|rim/i, 'fill'], [/shade|shadow/i, 'shade'], [/emit|emiss|glow/i, 'emit']];
  function svgMatrix(str) {
  let m = new DOMMatrix();
  if (!str) return m;
  for (const [, fn, args] of str.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = args.trim().split(/[\s,]+/).map(Number);
    if (fn === 'matrix') m = m.multiply(new DOMMatrix([a[0], a[1], a[2], a[3], a[4], a[5]]));
    else if (fn === 'translate') m = m.translate(a[0] || 0, a[1] || 0);
    else if (fn === 'scale') m = m.scale(a[0], a.length > 1 ? a[1] : a[0]);
    else if (fn === 'rotate') m = a.length > 2 ? m.translate(a[1], a[2]).rotate(a[0]).translate(-a[1], -a[2]) : m.rotate(a[0]);
    else if (fn === 'skewX') m = m.skewX(a[0]);
    else if (fn === 'skewY') m = m.skewY(a[0]);
  }
  return m;
  }
  function parseSVG(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), svg = doc.documentElement;
  if (!svg || svg.localName !== 'svg') throw new Error('not an SVG file');
  const num = (el, n, d = 0) => { const v = parseFloat(el.getAttribute(n)); return isNaN(v) ? d : v; };
  let vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some(isNaN)) vb = [0, 0, num(svg, 'width', 100), num(svg, 'height', 100)];
  const items = [], warn = new Set(); let hasLight = false;
  const style = (el, st) => {
    const s = Object.assign({}, st), get = n => { const m = (el.getAttribute('style') || '').match(new RegExp('(?:^|;)\\s*' + n + '\\s*:\\s*([^;]+)')); return m ? m[1].trim() : el.getAttribute(n); };
    for (const [n, k] of [['fill', 'fill'], ['stroke', 'stroke'], ['fill-rule', 'rule']]) { const v = get(n); if (v) s[k] = v; }
    const sw = get('stroke-width'); if (sw) s.sw = parseFloat(sw);
    for (const n of ['opacity', 'fill-opacity']) { const v = get(n); if (v) s.al = (s.al === undefined ? 1 : s.al) * parseFloat(v); }
    for (const [n, k] of [['data-key', 'key'], ['data-fill', 'fillr'], ['data-emit', 'emit']]) { const v = el.getAttribute(n); if (v !== null && v !== '') s[k] = parseFloat(v); }
    const dm = el.getAttribute('data-mat'); if (dm) s.mat = dm;
    const id = (el.getAttribute('id') || '') + ' ' + (el.getAttribute('class') || '');
    for (const [re, r] of ROLE) if (re.test(id)) { s.role = r; break; }
    return s;
  };
  const walk = (el, M, st) => {
    for (const c of el.children) {
      const t = c.localName;
      if (['defs', 'title', 'desc', 'metadata', 'clipPath', 'mask', 'linearGradient', 'radialGradient', 'pattern', 'filter'].includes(t)) { if (t !== 'defs' && t !== 'title' && t !== 'desc' && t !== 'metadata') warn.add(t + ' ignored'); continue; }
      if (t === 'style') { warn.add('style sheet ignored: put fill on each shape'); continue; }
      if (c.getAttribute('display') === 'none') continue;
      const s = style(c, st), m = M.multiply(svgMatrix(c.getAttribute('transform')));
      if (t === 'g' || t === 'svg' || t === 'a') { walk(c, m, s); continue; }
      let src = null;
      if (t === 'path') src = new Path2D(c.getAttribute('d') || '');
      else if (t === 'rect') { src = new Path2D(); const rx = num(c, 'rx', num(c, 'ry', 0)); rx && src.roundRect ? src.roundRect(num(c, 'x'), num(c, 'y'), num(c, 'width'), num(c, 'height'), rx) : src.rect(num(c, 'x'), num(c, 'y'), num(c, 'width'), num(c, 'height')); }
      else if (t === 'circle') { src = new Path2D(); src.arc(num(c, 'cx'), num(c, 'cy'), num(c, 'r'), 0, TAU); }
      else if (t === 'ellipse') { src = new Path2D(); src.ellipse(num(c, 'cx'), num(c, 'cy'), num(c, 'rx'), num(c, 'ry'), 0, 0, TAU); }
      else if (t === 'polygon' || t === 'polyline') { src = new Path2D(); const p = (c.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); for (let i = 0; i + 1 < p.length; i += 2) i ? src.lineTo(p[i], p[i + 1]) : src.moveTo(p[i], p[i + 1]); if (t === 'polygon') src.closePath(); }
      else if (t === 'line') { src = new Path2D(); src.moveTo(num(c, 'x1'), num(c, 'y1')); src.lineTo(num(c, 'x2'), num(c, 'y2')); if (!s.stroke) s.stroke = '#000'; s.fill = 'none'; }
      else { warn.add(t + ' ignored'); continue; }
      const path = new Path2D(); path.addPath(src, m);
      const dsrc = t === 'path' ? c.getAttribute('d') || '' : null;
      let fill = s.fill === undefined ? '#000' : s.fill, stroke = s.stroke;
      if (/^url\(/.test(fill)) { warn.add('gradient or pattern fill replaced by grey'); fill = '#888'; }
      if (fill === 'none' || fill === 'transparent') fill = null;
      if (!stroke || stroke === 'none' || /^url\(/.test(stroke)) stroke = null;
      if (!fill && !stroke) continue;
      const role = s.role || (s.emit > 0 ? 'emit' : 'draw'); if (role === 'key' || role === 'fill') hasLight = true;
      items.push({ path, fill, stroke, sw: (s.sw === undefined ? 1 : s.sw) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)), rule: s.rule === 'evenodd' ? 'evenodd' : 'nonzero', al: s.al === undefined ? 1 : s.al, role, key: s.key, fillr: s.fillr, emit: s.emit, mat: s.mat, d: dsrc, m: { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f } });
    }
  };
  walk(svg, new DOMMatrix().translate(-vb[0], -vb[1]), {});
  if (!items.length) throw new Error('no drawable shapes found');
  const og = (svg.getAttribute('data-origin') || '').trim().split(/[\s,]+/).map(Number), un = parseFloat(svg.getAttribute('data-unit'));
  const meta = og.length === 2 && !og.some(isNaN) && un > 0 ? { ox: og[0], oy: og[1], s: un, flip: svg.getAttribute('data-flip') === '1' } : null;
  const jt = (svg.getAttribute('data-joints') || '').trim().split(/[\s,]+/).map(Number);
  const pts = {}; for (const q of (svg.getAttribute('data-points') || '').split(';')) { const m = q.match(/^\s*([\w-]+)\s*:\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*$/); if (m) pts[m[1]] = [+m[2], +m[3]]; }
  return { w: vb[2], h: vb[3], items, hasLight, meta, unit: un > 0 ? un : null, joints: jt.length === 4 && !jt.some(isNaN) ? jt : null, pts, mats: [...new Set(items.map(i => i.mat).filter(Boolean))], warn: [...warn] };
  }
  // Draw a parsed cel inside whatever transform is current. o: {kc, fc, auto, dir, k, room}
  function celItems(c, o) {
  const k = o.k || 1, shift = c.w * .26 * (o.dir === undefined ? -1 : o.dir), j = BOIL && !o.room ? BOIL / (SCL * k) * .7 : 0;
  const ch = { r: 'rgba(255,0,0,', g: 'rgba(0,255,0,', b: 'rgba(0,0,255,' };
  c.items.forEach((it, i) => {
    if (o.only && !o.only(it)) return;
    const pth = it.path;
    gA.save(); gD.save();
    if (j) { const dx = hash(i * 7 + 1, bseed) * j, dy = hash(i * 7 + 2, bseed) * j; gA.translate(dx, dy); gD.translate(dx, dy); }
    if (it.role === 'draw' || it.role === 'emit') {
      const md = MATS[it.mat] || {}, isInk = it.mat === 'ink';
      const em = it.role === 'emit' ? (it.emit === undefined ? .6 : it.emit) : (md.emit || 0);
      if (isInk) {                                                       // the line layer: strength, weight and colour are dials
        if (S.inkAlpha > 0) { gA.globalAlpha = Math.min(1, S.inkAlpha); gA.fillStyle = gA.strokeStyle = S.inkCol || it.fill; gA.fill(pth, it.rule);
          if (mv('inkGrow') > 0) { gA.lineWidth = mv('inkGrow') * 2 / (k * SCL); gA.lineJoin = 'round'; gA.stroke(pth); } gA.globalAlpha = 1; }
      } else if (it.fill) {
        gA.globalAlpha = it.al; gA.fillStyle = (o.swap && o.swap[it.mat]) || (it.mat && S.mats && S.mats[it.mat]) || it.fill; gA.fill(pth, it.rule);       // swap: a material painted as another colour for this drawing gA.globalAlpha = 1;
        gD.globalCompositeOperation = 'source-over';
        const kk = it.key !== undefined ? it.key : md.key !== undefined ? md.key : o.room ? .85 : .25, ff = it.fillr !== undefined ? it.fillr : md.fill !== undefined ? md.fill : o.room ? .6 : .5;
        const lk = mv('key') === undefined ? .85 : mv('key'), rk = o.room ? 1 - .42 * Math.min(1, lk) : 1 + .8 * lk;      // low key: the walls take less of the lamps, the figure more
        gD.fillStyle = o.glow !== undefined ? dcol((c.hasLight ? kk * .45 : kk) * rk * (o.kq === undefined ? 1 : o.kq), (c.hasLight ? ff * .7 : ff) * rk * (o.fq === undefined ? 1 : o.fq), Math.max(em, o.glow))       // sunset: a drawing that is lit and also carries some of the sky's light
          : em ? dcol(o.room ? kk * .5 * rk : 0, o.room ? ff * .5 * rk : 0, em) : dcol((c.hasLight && !o.room ? kk * .45 : kk) * rk, (c.hasLight && !o.room ? ff * .7 : ff) * rk, 0);
        gD.fill(pth, it.rule);
        if (!c.hasLight && !o.room && !em && it.key === undefined) {      // automatic lit side
          gD.save(); gD.clip(pth, it.rule); gD.translate(shift, 0); gD.globalCompositeOperation = 'lighter';
          gD.fillStyle = ch[o.auto || 'r'] + '.7)'; gD.fill(pth, it.rule); gD.restore();
        }
      }
      if (it.stroke && !isInk) { gA.strokeStyle = it.stroke; gA.lineWidth = it.sw * mv('line'); gA.lineCap = gA.lineJoin = 'round'; gA.stroke(pth); }
    } else if (it.role === 'shade') { gD.globalCompositeOperation = 'source-over'; gD.fillStyle = dcol(.08, .5, 0); gD.fill(pth, it.rule); }
    else { gD.globalCompositeOperation = 'lighter'; gD.fillStyle = ch[it.role === 'key' ? (o.kc || 'r') : (o.fc || 'g')] + (it.al * (mv('formLight') === undefined ? .55 : mv('formLight'))) + ')'; gD.fill(pth, it.rule); }
    gA.restore(); gD.restore();
  });
  }
  // A registered part: placed by the anchor and scale recorded for its source image.
  function drawCel(name, o = {}) {
  const c = CELS[name], m = c && (c.meta || { ox: c.w / 2, oy: c.h, s: 1, w: c.w }); if (!c) return false;      // a loaded part with no anchor stands on the middle of its foot
  const u = c.meta ? 1 : c.w / m.w, k = 1 / (m.s * u);       // viewBox units to local units
  if (m.flip) o = Object.assign({}, o, { flip: !o.flip, kc: o.fc || 'g', fc: o.kc || 'r' });
  for (const g of [gA, gD]) { g.save(); g.scale(o.flip ? -k : k, k); g.translate(-m.ox * u, -m.oy * u);
    if (o.cut) { g.beginPath(); g.rect(-1e4, -1e4, 2e4, 2e4); for (const q of (Array.isArray(o.cut[0]) ? o.cut : [o.cut])) g.rect(q[0], q[1], q[2] - q[0], q[3] - q[1]); g.clip('evenodd'); } }      // cut: boxes of the drawing left out (they must not overlap)
  celItems(c, Object.assign({}, o, { k, dir: (o.dir === undefined ? -1 : o.dir) * (o.flip ? -1 : 1) }));
  gA.restore(); gD.restore(); return true;
  }

  function bootCels() { for (const [f, t] of Object.entries(BAKED)) { try { CELS[f.replace(/\.svg$/, '')] = parseSVG(t); } catch (e) { console.error('sunset part', f, e); } } }

  /* ---------- the hour: TIME.u runs 0 (gold) to 1 (night); everything that changes with it is read off five keyframes ---------- */
  const matCol = (m, d) => (MATS[m] && MATS[m].colour) || d;
  let clock = 0, wc = 0, LAY = null, LAYKEY = '', turn = null, lastNow = 0, lastT = null, lastScene = -1e9, R = null;
  const TRANS_DUR = 2.8, AUTO_KIND = [2, 0, 1, 3, 4], AUTO_HUE = ['fire', 'rose', 'ultraviolet', 'peacock', 'absinthe'];
  const SUN_Y = [Y0 - 122, Y0 - 10, Y0 + 60, Y0 + 190, Y0 + 380];
  const L1C = [[1, .86, .56], [1, .66, .34], [1, .52, .24], [.92, .32, .26], [.2, .32, .55]], L1I = [1.12, 1.3, 1.1, .52, .08], L1R = [660, 600, 540, 440, 380], HALO = [.5, .8, .7, .3, .05];
  const L2C = [[.8, .84, 1], [.74, .7, 1], [.64, .55, 1], [.38, .38, .84], [.28, .38, .74]], L2I = [1.2, 1, .8, .45, .24];
  const SELF = [.36, .32, .26, .12, .045], STAR = [0, 0, 0, .4, 1], FLY = [0, 0, .12, 1, .7], MIST = [.3, .45, .65, 1, .85], BIRD = [1, .85, .35, 0, 0];
  const hex3 = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const css = (c) => `rgb(${clamp(c[0]) * 255 | 0},${clamp(c[1]) * 255 | 0},${clamp(c[2]) * 255 | 0})`;
  const rgba = (c, a) => `rgba(${clamp(c[0]) * 255 | 0},${clamp(c[1]) * 255 | 0},${clamp(c[2]) * 255 | 0},${clamp(a).toFixed(3)})`;
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const matRGB = (m, d) => { const c = matCol(m, d || '#888888'); return /^#[0-9a-f]{6}$/i.test(c) ? hex3(c) : [.5, .5, .5]; };
  const nearPhase = (u) => PH_U.reduce((b, v, i) => (Math.abs(v - u) < Math.abs(PH_U[b] - u) ? i : b), 0);
  function phaseAt(u) { let i = 0; while (i < PH_U.length - 2 && u > PH_U[i + 1]) i++; return [i, clamp((u - PH_U[i]) / (PH_U[i + 1] - PH_U[i]))]; }
  function skyNow(u) {
    const [i, f] = phaseAt(u), K = {}, w = mv('warmth');
    for (const l of Object.keys(SKY[0])) { const c = mix(matRGB('sky' + (i + 1) + '-' + l), matRGB('sky' + (i + 2) + '-' + l), f), k = 'defi'.includes(l) ? .55 : .22;
      K[l] = [c[0], c[1] * (1 - (w - 1) * .28 * k), c[2] * (1 - (w - 1) * .6 * k)]; }
    return K;
  }
  function skyAt(K, p) { let i = 0; while (i < SKY_STOPS.length - 2 && p > SKY_STOPS[i + 1][1]) i++; const a = SKY_STOPS[i], b = SKY_STOPS[i + 1]; return mix(K[a[0]], K[b[0]], clamp((p - a[1]) / (b[1] - a[1]))); }
  /* the hour of a moment of the recording: gold at its first word, night at its end */
  /* the hour at a time of the recording: gold at the first word, night at the end, through the hours set by hand (P.sunKeys,
     [[t, u], ...]) in between; a key within half a second of either end takes that end's place. Straight lines between points,
     held past the last. */
  function hourPoints(scene) {
    if (scene._sunP) return scene._sunP;
    const o = scene.onsets || [], a = o.length ? o[0] : 0, b = Math.max(a + 1, +scene.duration || (o.length ? o[o.length - 1] : 1));
    const K = (Array.isArray(scene.P && scene.P.sunKeys) ? scene.P.sunKeys : []).filter((k) => Array.isArray(k) && isFinite(+k[0]) && isFinite(+k[1]))
      .map((k) => [+k[0], clamp(+k[1])]).sort((x, y) => x[0] - y[0]);
    const pts = []; if (!K.some((k) => k[0] <= a + .5)) pts.push([a, 0]); pts.push(...K); if (!K.some((k) => k[0] >= b - .5)) pts.push([b, 1]);
    return (scene._sunP = pts);
  }
  function hourAt(scene, t) {
    if (+scene.P.sun === 3 && scene.cuts?.length) {
      const points=scene._riverHours || (scene._riverHours=hourPoints(scene).map(([x,y])=>[videoTime(scene,x),y]));
      return lineAt(points,videoTime(scene,t));
    }
    const p = hourPoints(scene); if (t <= p[0][0]) return p[0][1];
    for (let i = 1; i < p.length; i++) if (t <= p[i][0]) { const [t0, u0] = p[i - 1], [t1, u1] = p[i]; return t1 > t0 ? lerp(u0, u1, (t - t0) / (t1 - t0)) : u1; }
    return p[p.length - 1][1];
  }

  // Where everything stands: drawn from the seed, so a new seed is a new meadow under a new sky.
  function layout() {
    LAYKEY = S.seed + ':' + W; const r = prng((S.seed | 0) * 7919 + 13), A = W / 900, L = LAY = { veils: [], clouds: [], grass: [[], [], []], wisps: [], stars: [], flies: [] };
    const pick = (a) => a[Math.floor(r() * a.length)];
    for (let i = 0; i < Math.round(3 * A) + 1; i++) L.veils.push({ name: 'prop_cloud_' + pick('abcdef'), x: r(), y: lerp(60, 430, r()), s: lerp(1.3, 2.2, r()), sy: lerp(.5, .9, r()), sp: 3 + 3 * r(), flip: r() < .5 });
    for (const [ly, n, y0, y1, s0, s1, v0, v1, sp] of [[0, 10, 16, 290, 1.5, 2.7, 1, 1.7, 5], [1, 9, 280, 465, 1, 1.9, .7, 1.1, 8], [2, 8, 452, 566, .55, 1.15, .42, .7, 11]])
      for (let i = 0; i < Math.round(n * (.55 + .45 * A)); i++) { const y = lerp(y0, y1, r()); L.clouds.push({ ly, name: 'prop_cloud_' + pick('abcdef'), x: r(), y, s: lerp(s0, s1, r()), sy: lerp(v0, v1, r()), sp: sp * (.7 + .6 * r()), flip: r() < .5, yf: clamp((y - 200) / 330) }); }
    L.clouds.sort((a, b) => a.ly - b.ly || a.y - b.y);
    const MATW = [['grass-deep', .3], ['grass', .3], ['grass-light', .18], ['grass-gold', .12], ['grass-dry', .1]];
    const mat = () => { let q = r(); for (const [m, w] of MATW) { if ((q -= w) < 0) return m; } return 'grass'; };
    [[110, Y0 + 30, Y0 + 92, 24, 76, 0], [150, Y0 + 92, Y0 + 204, 70, 205, 5], [125, H - 76, H + 54, 190, 440, 8]].forEach(([n, y0, y1, h0, h1, ns], ly) => { const a = [];
      for (let i = 0; i < Math.round(n * A); i++) a.push({ k: 'b', name: 'prop_blade_' + pick('abcdef'), x: r() * (W + 80) - 40, y: lerp(y0, y1, r()), h: lerp(h0, h1, Math.pow(r(), 1.5)), wk: .8 + r() * .7, lean: (r() - .5) * .46, flip: r() < .5, mat: mat(), ph: r() * TAU, fl: .6 + r() * .9 });
      for (let i = 0; i < Math.round(ns * A); i++) a.push({ k: 's', name: 'prop_stalk_' + pick('abcd'), x: (i + .15 + .7 * r()) / Math.round(ns * A) * (W + 40) - 20, y: lerp(y0, y1, r()), h: ly === 1 ? lerp(120, 235, r()) : lerp(330, 545, r()), wk: 1, lean: (r() - .5) * .2, flip: r() < .5, ph: r() * TAU, fl: .5 + r() * .6 });
      a.sort((p, q) => p.y - q.y); L.grass[ly] = a; });
    for (let i = 0; i < Math.round(6 * A) + 2; i++) L.wisps.push({ x: r(), y: Y0 - 6 + 84 * r(), rx: 150 + 280 * r(), ry: 8 + 15 * r(), sp: 3 + 7 * r(), al: .1 + .16 * r(), p: r() * TAU });
    for (let i = 0; i < Math.round(170 * A); i++) L.stars.push({ x: r(), y: Math.pow(r(), 1.25), m: Math.pow(r(), .7), f: .6 + 2.2 * r(), p: r() * TAU, z: r() < .12 ? 1.6 : 1, b: .55 + .45 * r(), c: pick(['#dfe6ff', '#fff4d8', '#cfd8ff', '#ffffff']) });
    for (let i = 0; i < Math.round(22 * A); i++) L.flies.push({ x: r(), y: r(), m: r(), fx: .12 + .2 * r(), fy: .2 + .3 * r(), bf: .7 + .8 * r(), p: r() * TAU });
  }
  // The wind takes the part the voice has in Technically Speaking: its gusts push line, boil and colour a little, by "sway".
  const gustAt = (x, t) => .5 + .32 * Math.sin(t * .23 + x * .0021) + .18 * Math.sin(t * .61 - x * .0047 + 1.7);
  const gustNow = () => Math.pow(clamp(.5 + .35 * Math.sin(wc * .19) + .25 * Math.sin(wc * .07 + 2)), 1.5);
  function windFeel() { const L = gustNow(), Rr = S.react; M.boil = S.boil * (1 + .35 * L * Rr); M.line = S.line * (1 + .25 * L * Rr); M.sat = 1 + .07 * L * Rr; }
  function birds(amt, col) {
    const b0 = BOIL; BOIL *= .3;
    for (const k of [Math.floor(clock / 55), Math.floor(clock / 55) - 1]) { if (k < 0 || hash(k, 77) * .5 + .5 > amt * .62) continue;
      const p = (clock - k * 55) / 62; if (p >= 1) continue;
      const dir = hash(k, 5) > 0 ? 1 : -1, n = 3 + Math.floor((hash(k, 9) * .5 + .5) * 5), y0 = 120 + (hash(k, 11) * .5 + .5) * 270, lead = (dir > 0 ? -160 : W + 160) + dir * p * (W + 560);
      for (let j = 0; j < n; j++) { const a = Math.ceil(j / 2) * (j % 2 ? 1 : -1), s = 8 + 4 * (hash(k * 13 + j, 3) * .5 + .5), bx = lead - dir * Math.abs(a) * 30 + 6 * Math.sin(clock * .4 + j), by = y0 + a * 13 + 7 * Math.sin(clock * .6 + j * 2) - p * 40, fl = Math.sin(clock * 7.5 + j * 1.9);
        ink([bx - s, by - fl * s * .55, bx - s * .45, by - s * .12 - fl * s * .2, bx, by, bx + s * .45, by - s * .12 - fl * s * .2, bx + s, by - fl * s * .55], 1.4, col); } }
    BOIL = b0;
  }
  /* the cursor as moving air: it leans the grass, pushes the mist and, in a turn, the flames */
  const STIR = { inside: false, last: null, t: 0, v: [0, 0] }, WIND = { p: [.9, .5], v: [0, 0], c: 0 };
  // Sample a short trail in picture heights. Rate-limit by time and distance
  // so a high-polling mouse cannot accumulate hundreds of overlapping wakes.
  const trail = [];
  let anchor = null;
  function leave() { anchor = null; STIR.last = null; STIR.inside = false; }
  function traceRiver(x, y, now) {
    if (!anchor || now - anchor.t > .24) { anchor = {x,y,t:now}; return; }
    const dx = x-anchor.x, dy = y-anchor.y, distance = Math.hypot(dx,dy);
    const elapsed = now-anchor.t;
    if (distance < .001 || (elapsed < .04 && distance < .053)) return;
    const strength = Math.min(1, distance / Math.max(.008, elapsed) / 1.65);
    const steps = Math.min(8, Math.ceil(distance / .06));
    for (let i=1; i<=steps; i++) {
      const f = i/steps;
      trail.push({x:anchor.x+dx*f, y:anchor.y+dy*f, t:now-elapsed*(1-f),
        vx:dx/distance, vy:dy/distance, strength});
    }
    if (trail.length > 28) trail.splice(0,trail.length-28);
    anchor = {x,y,t:now};
  }
  function riverTrail() {
    const now = performance.now()/1000;
    while (trail.length && now-trail[0].t >= 1.32) trail.shift();
    return trail.map(p=>({x:p.x*540,y:p.y*540,age:now-p.t,
      vx:p.vx,vy:p.vy,strength:p.strength}));
  }
  function stir(fx, fy, river = false) {
    const p = [fx * W / H, fy], n = performance.now() / 1000; STIR.inside = true;
    if (STIR.last && n - STIR.t < .25) { const dt = Math.max(.008, n - STIR.t); for (let i = 0; i < 2; i++) STIR.v[i] += ((p[i] - STIR.last[i]) / dt - STIR.v[i]) * .35; }
    else STIR.v[0] = STIR.v[1] = 0;
    if (river) traceRiver(p[0],p[1],n);
    else { anchor = null; trail.length = 0; }
    STIR.last = p; STIR.t = n;
  }
  function windTick() {
    const n = performance.now() / 1000, dt = Math.min(.2, n - (WIND.c || n)); WIND.c = n;
    const sp = Math.hypot(STIR.v[0], STIR.v[1]), k = n - STIR.t < .12 && sp > .12 ? Math.min(1, sp / 1.4) * .07 / sp : 0;
    const a = 1 - Math.exp(-dt / (k ? .3 : .9)), b = 1 - Math.exp(-dt / .2);
    for (let i = 0; i < 2; i++) { WIND.v[i] += (STIR.v[i] * k - WIND.v[i]) * a; if (STIR.last) WIND.p[i] += (STIR.last[i] - WIND.p[i]) * b; }
  }

  /* the words in the field (sunCouple): the captions reach the meadow as the cursor does, and the meadow reaches them. Each word,
     as it is spoken, sends a ring of wind out through the grass; the words on screen hold the grass and the mist a little away;
     in the words pass the gusts sway them and the cursor's wind pushes them. */
  const WORDS = { boxes: [], seen: new Set(), rings: [] };
  function couple(boxes, scene, jump) {
    if (!S.couple) { WORDS.boxes = []; WORDS.rings.length = 0; WORDS.seen = new Set(); return; }
    const kx = W / scene.W, ky = H / scene.H, seen = new Set(), B = boxes || [];
    WORDS.boxes = B.map((b) => ({ x: (b.x + b.w / 2) * kx, y: (b.y + b.h / 2) * ky, w: b.w * kx / 2 }));
    B.forEach((b, j) => { seen.add(b.i); if (!jump && !WORDS.seen.has(b.i)) WORDS.rings.push({ x: WORDS.boxes[j].x, y: WORDS.boxes[j].y, t0: clock }); });
    WORDS.seen = seen; WORDS.rings = WORDS.rings.filter((r) => clock - r.t0 < 3).slice(-24);
  }
  // the lean the words give a point of the field (radians, positive to the right): held away from where they stand, and the rings
  function wordLean(x, y) {
    if (!S.couple) return 0; let L = 0;
    for (const b of WORDS.boxes) { const dx = x - b.x, dy = (y - b.y) / 1.6, rx = b.w + 120; L += Math.sign(dx) * .16 * Math.exp(-(dx * dx) / (rx * rx) - (dy * dy) / 25600); }
    for (const r of WORDS.rings) { const age = clock - r.t0, rad = 40 + 340 * age, d = Math.hypot(x - r.x, (y - r.y) * 1.3); L += Math.sign(x - r.x || 1) * .22 * Math.exp(-((d - rad) ** 2) / 4200) * Math.exp(-age / .9); }
    return L * S.couple;
  }

  // One frame of the meadow into layers A, D and F. Returns what the shaders need: the two lights, the turn's centre, the halo, the mist.
  function meadow(u) {
    const [pi, pf] = phaseAt(u), at = (a) => lerp(a[pi], a[pi + 1], pf), at3 = (a) => a[pi].map((v, i) => lerp(v, a[pi + 1][i], pf));
    const K = skyNow(u), t = wc, b0 = BOIL, life = S.life, mist = S.mist * at(MIST), R_ = S.react;
    const sx = W * .43, sy = at(SUN_Y), sl = at(SELF);
    const src = () => { gD.globalCompositeOperation = 'source-over'; };
    BOIL = 0;
    const g = gA.createLinearGradient(0, 0, 0, Y0 + 24); for (const [l, p] of SKY_STOPS) g.addColorStop(p, css(K[l]));
    gA.fillStyle = g; gA.fillRect(0, 0, W, Y0 + 32); src(); gD.fillStyle = dcol(.34, 0, .5); gD.fillRect(0, 0, W, Y0 + 32);
    const sa = at(STAR) * Math.min(1.4, .3 + .7 * life);
    if (sa > .01) for (const s of LAY.stars) { if (s.m > sa) continue; const z = Math.max(S.pix, 2.2) * s.z, x = Math.round(s.x * W / z) * z, y = Math.round(s.y * (Y0 - 70) / z) * z;
      gA.fillStyle = s.c; gA.fillRect(x, y, z, z); gD.fillStyle = dcol(0, 0, clamp((sa - s.m) * 5) * (.6 + .4 * Math.sin(clock * s.f + s.p)) * s.b); gD.fillRect(x, y, z, z); }
    const cloud = (c, body, litc, o) => { const cw = 400 * c.s, span = W + cw * 1.1, x = ((c.x * span + c.sp * t) % span) - cw * .55;
      X(x, c.y + 4 * Math.sin(t * .05 + c.x * 9), 0, c.flip ? -c.s : c.s, c.s * c.sy, () => drawCel(c.name, Object.assign({ room: 1, kc: 'r', swap: { cloud: css(body), 'cloud-lit': css(litc) } }, o))); };
    for (const c of LAY.veils) { const v = mix(skyAt(K, c.y / Y0), [1, 1, 1], .16); cloud(c, v, mix(v, K.f, .12), { glow: .5, kq: .2, fq: 0 }); }
    if (sy < Y0 + 46) { BOIL = b0 * .35; emis(ell(sx, sy, 27, 27, 14), css(mix(K.f, [1, 1, 1], .6)), 1); BOIL = 0; src(); }
    for (const c of LAY.clouds) cloud(c, mix(K.g, K.h, c.yf), mix(mix(K.g, K.b, .6), K.i, c.yf), { glow: .5, kq: .35, fq: 0 });
    BOIL = b0; const ba = at(BIRD) * life; if (ba > .02) birds(ba, css(mix(K.g, [0, 0, 0], .55)));
    BOIL = 0; src();
    const fc = matRGB('field'), fd = matRGB('field-deep'), fg = gA.createLinearGradient(0, Y0, 0, H);
    fg.addColorStop(0, css(K.j)); fg.addColorStop(.16, css(mix(K.j, fc, .5))); fg.addColorStop(.44, css(fc)); fg.addColorStop(1, css(fd));
    gA.fillStyle = fg; gA.fillRect(0, Y0, W, H - Y0);
    const dg = gD.createLinearGradient(0, Y0, 0, H); dg.addColorStop(0, dcol(.2, .35, .46)); dg.addColorStop(.42, dcol(.22, .6, sl)); dg.addColorStop(1, dcol(.1, .3, sl * .4));
    gD.fillStyle = dg; gD.fillRect(0, Y0, W, H - Y0);
    if (CELS.scene_trees) { const sc = 2.4, tw = 400 * sc; for (let x = -(((S.seed | 0) * 37) % tw); x < W; x += tw) X(x, Y0 + 10, 0, sc, sc, () => drawCel('scene_trees', { room: 1, glow: .44, kq: .3, fq: .3, swap: { trees: css(K.k), 'trees-near': css(mix(K.k, [0, 0, 0], .3)) } })); }
    src();
    const band = (y0, y1, a, pk = .45) => { for (const [g_, c] of [[gA, K.j], [gD, [.16, .3, .46]]]) { const q = g_.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, rgba(c, 0)); q.addColorStop(pk, rgba(c, a)); q.addColorStop(1, rgba(c, 0)); g_.fillStyle = q; g_.fillRect(0, y0, W, y1 - y0); } };
    band(Y0 - 30, Y0 + 96, .62 * mist, .4);
    const wpx = WIND.p[0] * H, wpy = WIND.p[1] * H;
    for (const w of LAY.wisps) { const span = W + w.rx * 2.4, wy = w.y + 5 * Math.sin(t * .07 + w.p), x0 = ((w.x * span + w.sp * t) % span) - w.rx * 1.2, x = x0 + WIND.v[0] * H * 2.4 * Math.exp(-((x0 - wpx) ** 2 + (wy - wpy) ** 2) / 67600) + wordLean(x0, wy) * 160;
      const p = mk(ell(x, wy, w.rx, w.ry, 10).map((v, i) => v + (i % 2 ? w.ry * .5 : w.rx * .12) * Math.sin(t * .11 + i * 1.3 + w.p)), 1), a = clamp(w.al * mist * 1.5);
      gA.fillStyle = rgba(K.j, a); gA.fill(p); gD.fillStyle = rgba([.16, .3, .46], a); gD.fill(p); }
    BOIL = b0;
    const grass = (ly) => { const hz = [.52, .26, 0][ly], amp = [.5, .8, 1][ly], glow = sl * (1 - hz * .3) + hz * .2;
      for (const b of LAY.grass[ly]) {
        const sw = (b.k === 's' ? .05 : .075) * R_ * amp * ((gustAt(b.x, t) - .35) * 1.6 + .35 * Math.sin(t * b.fl * 2.1 + b.ph));
        const dx = b.x - wpx, dy = b.y - b.h * .6 - wpy, push = WIND.v[0] * 5 * Math.exp(-(dx * dx + dy * dy) / (230 * 230)) + wordLean(b.x, b.y - b.h * .6);
        const hzc = (c) => css(mix(c, K.j, hz)), k = b.h / (b.k === 's' ? 300 : 200);
        const swap = b.k === 's' ? { stalk: hzc(matRGB('stalk')), seed: hzc(matRGB('seed')), 'grass-dry': hzc(matRGB('grass-dry')) } : { grass: hzc(matRGB(b.mat)) };
        const put = () => X(b.x, b.y, b.lean + sw + push, (b.k === 's' ? k : b.wk * (.6 + .22 * k)) * (b.flip ? -1 : 1), k, () => drawCel(b.name, { glow, swap, kc: 'r' }));
        put();
        if (ly === 2 && b.k === 's') { const a = gA, d = gD; gA = gF; gD = gNull; try { put(); } finally { gA = a; gD = d; } }   // the nearest seed heads also mark where they stand in front of the words
      } src(); };
    grass(0); { const b = BOIL; BOIL = 0; band(Y0 + 10, Y0 + 150, .3 * mist, .35); BOIL = b; }
    grass(1); { const b = BOIL; BOIL = 0; band(Y0 + 70, Y0 + 250, .13 * mist, .4); BOIL = b; }
    grass(2);
    BOIL = 0; src();
    for (const [g_, c] of [[gA, [.035, .02, .05]], [gD, [0, 0, 0]]]) { const q = g_.createLinearGradient(0, H - 230, 0, H); q.addColorStop(0, rgba(c, 0)); q.addColorStop(1, rgba(c, .92)); g_.fillStyle = q; g_.fillRect(0, H - 230, W, 230); }
    const fa = at(FLY) * life;
    if (fa > .02) for (const f of LAY.flies) { if (f.m > fa) continue; const bl = Math.pow(Math.max(0, Math.sin(clock * f.bf + f.p * 3)), 3); if (bl < .06) continue;
      const z = Math.max(S.pix, 2.2) * 1.3, x = (f.x + .05 * Math.sin(clock * f.fx + f.p) + .02 * Math.sin(clock * f.fx * 2.3)) * W, y = lerp(Y0 + 44, H - 46, f.y) + 24 * Math.sin(clock * f.fy + f.p * 2);
      gA.fillStyle = '#e9ff8e'; gA.fillRect(x, y, z, z); gD.fillStyle = dcol(0, 0, bl); gD.fillRect(x, y, z, z); }
    BOIL = b0;
    const c1 = at3(L1C), c2 = at3(L2C);
    return { L1: [sx, Math.min(sy, Y0 + 26), at(L1R), c1[0], c1[1], c1[2], at(L1I)], L2: [W * .52, -340, 1500, c2[0], c2[1], c2[2], at(L2I)], swc: [sx, Y0 - 30], halo: at(HALO), mist: K.j, mistA: clamp(.55 * mist) };
  }

  /* ---------- passes ---------- */
  const warmOf = (c) => { const w = mv('warmth'); return [c[0], c[1] * (1 - (w - 1) * .28), c[2] * (1 - (w - 1) * .6)]; };
  // Infinite Desert. Dawn to dawn, at most three minutes per day at speed 1; the speed dial scales the day with the flight
  // and the weather. Manual phase marks take over the whole recording, just as they do in the meadow.
  const desertPhases = ['dawn', 'noon', 'sunset', 'midnight', 'first light'];
  /* recording time -> the video's time, with the cuts and smoothed pauses (scene.cuts) left out */
  const videoTime = (scene, t) => (scene.cuts && scene.cuts.length && root.VC.outTime ? root.VC.outTime(t, scene.cuts) : t);
  /* ---------- the dials' lines (P.sunAuto, per recording, the Infinite Desert): {key: [[seconds of the recording, value], ...]}.
     A dial with points follows straight lines between them, measured in the video's time so a cut never makes a step, and
     holds the first value before the first point and the last after the last. LINE_KEYS lists the dials that can have one. */
  const LINE_KEYS = [['sunTex', 'texture', 0, 1], ['sunNight', 'night', 0, 1], ['sunFlow', 'flow', 0, 1]].concat(desertDials.map(([k, l,, a, b, log]) => [k, l, a, b, !!log]));
  const riverLines = LINE_KEYS.slice(0,3).concat([
    ["sunRiverMaterial","water blend",0,1],["sunRiverBend","river grid",0,1],["sunRiverSpeed","text speed",-3,3],
    ["sunMist","mist",0,2],["sunWordTex","on words",0,1],
    ["sunLit","lit",0,1],["sunContrast","contrast",1,7]
  ],riverDials.concat(weatherDials).map(([k,l,,a,b,log])=>[k,l,a,b,!!log]));
  KEYS.sunRiverMaterial=.68; KEYS.sunRiverBend=1;
  const linesFor = ground => +ground === 3 ? riverLines : LINE_KEYS;
  function linesOf(scene) {
    if (scene._sunA !== undefined) return scene._sunA;
    const A = scene.P && scene.P.sunAuto, out = {}; let n = 0;
    if (A && typeof A === 'object' && +scene.P.sun >= 2) for (const [key,, min, max] of linesFor(scene.P.sun)) {
      const pts = (Array.isArray(A[key]) ? A[key] : []).filter((p) => Array.isArray(p) && isFinite(+p[0]) && isFinite(+p[1]))
        .map((p) => [videoTime(scene, +p[0]), clamp(+p[1], min, max)]).sort((x, y) => x[0] - y[0]);
      if (pts.length) { out[key] = pts; n++; }
    }
    return (scene._sunA = n ? out : null);
  }
  function lineAt(pts, tv) {
    if (tv <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (tv <= pts[i][0]) { const [t0, v0] = pts[i - 1], [t1, v1] = pts[i]; return t1 > t0 ? lerp(v0, v1, (tv - t0) / (t1 - t0)) : v1; }
    return pts[pts.length - 1][1];
  }
  /* every lined dial's value at recording time t, or null when no dial has a line */
  function autoAt(scene, t) {
    const L = linesOf(scene); if (!L) return null;
    const tv = videoTime(scene, t), out = {}; for (const k in L) out[k] = +lineAt(L[k], tv).toFixed(4); return out;
  }
  /* one dial's value at recording time t: its line's, or the look's */
  function dialAt(scene, key, t) {
    if(key==="sunRiverSpeed" && scene.P.sunRiverSpeed==null && !linesOf(scene)?.[key])
      return scene.P.sunRiverMotion==="classic"?0:1;
    const L = linesOf(scene); return L && L[key] ? lineAt(L[key], videoTime(scene, t)) : num(scene.P[key], KEYS[key]); }
  /* how far the desert has come by video time tv: the speed added up from the start, so a speed that changes along its line
     never moves the flight or the sun by a step. With no speed line this is speed x time. */
  function paceSum(scene, tv) {
    const L = linesOf(scene), pts = L && L.sunSpeed;
    if (!pts) return clamp(num(scene.P.sunSpeed, 1), .01, 3) * tv;
    let sum = pts[0][1] * Math.min(tv, pts[0][0]);
    for (let i = 1; i < pts.length && tv > pts[i - 1][0]; i++) { const [t0, v0] = pts[i - 1], [t1, v1] = pts[i], b = Math.min(tv, t1); if (t1 > t0) sum += (b - t0) * (v0 + lerp(v0, v1, (b - t0) / (t1 - t0))) / 2; }
    const last = pts[pts.length - 1]; if (tv > last[0]) sum += (tv - last[0]) * last[1];
    return sum;
  }
  function pictureHour(scene, t) {
    if (+scene.P.sun < 2 || scene.P.sunKeys?.length) return hourAt(scene, t);
    const start = videoTime(scene, scene.onsets?.[0] || 0), end = videoTime(scene, scene.duration || 180);
    return Math.max(0, paceSum(scene, videoTime(scene, t)) - paceSum(scene, start)) / Math.min(180, Math.max(1, end - start)) % 1;
  }
  // Zenith, horizon, slip face, sunlit sand, crest, light.
  const dawn = ['#392882','#ffbd65','#552350','#ea6952','#ffdf88','#fff3bf'];
  const desertColors = [dawn,
    ['#12669d','#fae6c1','#873632','#df7532','#ffe09d','#fffceb'],
    ['#23185c','#ff8c29','#401536','#e94b26','#ffb342','#ffeaab'],
    ['#070d24','#38406a','#090a1b','#252c50','#68729a','#c2dcff'], dawn
  ].map(row => row.map(hex3));
  function desert(g, u, travel, air, foreground) {
    const [i, f] = phaseAt(u), blend = x => x*x*(3-2*x);
    const [blue, sky, dark, sand, rim, light] = desertColors[i].map((c,j) => mix(c, desertColors[i+1][j], blend(f)));
    // Mix the high bits of the world index too. Only the visible ridges exist.
    const rand = (n,j) => .5 + .5*hash(n, j + Math.imul(Math.floor(n/4294967296), 7919));
    const noise = (x,j) => { const n = Math.floor(x); return lerp(rand(n,j), rand(n+1,j), blend(x-n)); };
    const z = travel*16;
    const eye = 60*Math.sin(travel*.051) + 24*Math.sin(travel*.109);
    const h = 406 + 8*Math.sin(travel*.083), focal = 680;
    const cloud = clamp(S.sunClouds + .85*(noise(air/23,90)-.5)*Math.sin(Math.PI*S.sunClouds));
    const dust = clamp(S.sunDust*(.24 + 1.1*noise(air/34,81)) + .5*S.sunDust**3);
    const twilight = (1-blend(clamp(Math.abs(Math.sin(TAU*u))/.83)))*S.sunGlow;
    const storm = blend(clamp((cloud-.62)*3)), night = clamp(1-Math.abs(u-.74)*4.25);
    const haze = mix(sky, sand, clamp(.66*dust)), cloudColor = mix(light, dark, .22+.57*storm);
    const gradient = (y,b,a,c) => { const grad = g.createLinearGradient(0,y,0,b);
      grad.addColorStop(0,css(a)); grad.addColorStop(1,css(c)); return grad; };
    g.save();
    const dome = gradient(0,h,mix(blue,dark,storm*.55),haze);
    const flare = clamp(twilight*.84)*(1-.48*storm);
    const rose = hex3(u>.25 && u<.75 ? '#fc3354' : '#f5649b');
    dome.addColorStop(.48,css(mix(mix(blue,haze,.48),rose,flare*.72)));
    dome.addColorStop(.78,css(mix(mix(blue,haze,.78),sand,flare)));
    g.fillStyle = dome; g.fillRect(0,0,W,H);
    const sunX = W*(.21+.58*Math.sin(Math.PI*u)**2), sunY = h-100-203*Math.sin(TAU*u);
    const disc = (x,y,r,c,a) => {
      const glow = g.createRadialGradient(x,y,0,x,y,r);
      glow.addColorStop(0,rgba(c,a)); glow.addColorStop(1,rgba(c,0));
      g.fillStyle = glow; g.fillRect(x-r,y-r,r*2,r*2);
    };
    if (night) for (let j=0; j<W*S.life; j++) {
      const x = W*rand(j,11), y = h*rand(j,12), size = .9+2.4*rand(j,13)**6;
      g.fillStyle = rgba(light,night*(1-y/h)*(.74+.23*Math.sin(clock+j)));
      g.fillRect(x,y,size,size);
    }
    const sx = lerp(sunX,W*(.2+.5*(u-.5)),night), sy = lerp(sunY,h-232*night,night);
    for (const [x,y,r,a] of [[sunX,sunY,26,1-night], [W*(.2+.5*(u-.5)), h-232*night,17,night]]) {
      if (a <= 0) continue;
      disc(x,y,410,light,a*(.64-.36*night));
      g.fillStyle = rgba(light,a); g.beginPath(); g.arc(x,y,r,0,TAU); g.fill();
    }
    // Wind carries tapered banks across the sky in three depth planes.
    for (let layer=0; layer<3; layer++) {
      const shift = air*(4+layer*4), first = Math.floor(shift/300);
      for (let n=first-2; n<first+W/300+2; n++) {
        const id = n*3+layer, x = n*300-shift, y = 25+rand(id,24)*285;
        const a = clamp((cloud+.23-rand(id,25))*2)*clamp(cloud*5);
        if (!a) continue;
        g.save(); g.translate(x,y); g.scale(.5+rand(id,27),(.3+storm)*(1-y/410));
        let d = 'M-270 0', prev = 0;
        for (let j=1; j<=18; j++) {
          const top = -Math.sin(j*Math.PI/18)*(20+rand(id,j+30)*58);
          d += ' q15 -12 30 '+(top-prev)+' ';
          prev = top;
        }
        g.fillStyle = rgba(cloudColor,a*(.28+.4*storm)); g.fill(new Path2D(d+' Q60 14 -270 0Z')); g.restore();
      }
    }
    // One world-space sequence for the whole view. Each group of ten rows has
    // a high ridge. A row's summit and smaller folds keep their coordinates
    // from the horizon until they leave the bottom edge.
    const relief=S.sunRelief, variety=S.sunVariety, rows=[];
    const first=Math.floor(z/82), far=2220;
    let altitude=44+42*S.sunHeight;
    for (let n=first-6; n<=first+28; n++) {
      const block=Math.floor(n/10);
      const mountain=n===block*10+1+Math.floor(rand(block,92)*8);
      const depth=n*82+rand(n,1)*28-z;
      if (depth>far) continue;
      const rise=mountain ? variety*(175+rand(n,9)*155) : 0;
      const amp=relief*(lerp(29,12+rand(n,4)*31,variety)+rise);
      // The camera clears the highest possible contour. Include rows behind
      // the eye so the descent is as gradual as the approach.
      const clearance=26+29*S.sunHeight;
      const ramp=blend(clamp((Math.abs(depth)-60)/(160+rise*.9)));
      altitude=Math.max(altitude,(amp+clearance)*(1-ramp));
      if (depth>24) rows.push({n,depth,amp,rise});
    }
    for (const {n,depth,amp,rise} of rows.reverse()) {
      const scale=focal/depth, base=h+scale*altitude;
      if (base-scale*amp>H+8) continue;
      const span=S.sunSpan*(lerp(230,122+rand(n,2)*271,variety)+rise*1.4);
      const offset=span*rand(n,3)*TAU;
      // Fractal value noise in world space. Smoothly suppress frequencies
      // finer than the projected sampling interval instead of changing seeds.
      const rock=clamp(rise/150)*clamp(amp/45), rough=variety*(.14+.68*rock);
      const step=lerp(15,4,rock);
      const crest=x=>{
        const world=x/scale+eye+offset, a=world/span*3.3;
        let folds=0;
        for(let j=0,w=span*.39,gain=.52;j<6;j++,w*=.48,gain*=.52){
          const visible=clamp(w*scale/step-1);
          if(!visible) break;
          folds+=gain*(noise(world/w,n*11+j+123)-.5)*visible;
        }
        const arch=.5+.5*Math.cos(a+.36*Math.sin(a));
        const profile=lerp(.04,.34,rock) + arch*(.81-.36*rock);
        return base-scale*amp*clamp(profile+rough*folds+.075*variety*Math.sin(1.41*a+offset));
      };
      const fog=clamp(.62*(depth/far)**.82+.38*blend(clamp((depth-1660)/560))+.42*dust);
      const shade=mix(dark,haze,fog), lit=mix(mix(sand,dark,.42*rock),haze,fog);
      const edge=mix(mix(rim,sand,.55*rock),haze,fog);
      let d='M-5 '+crest(-5);
      for(let x=-5+step;x<W+step;x+=step) d+=' L'+x+' '+crest(x);
      const ridge=new Path2D(d+' V1500 H-5Z');
      g.save(); g.clip(ridge);
      const opacity=blend(clamp((far-depth)/360));
      g.globalAlpha=opacity;
      const strength=clamp(amp/14);
      g.fillStyle=gradient(base-amp*scale,base+scale*24,mix(edge,lit,1-.8*strength),mix(lit,shade,.36*strength));
      g.fillRect(0,0,W,H);
      const pitch=span*scale*TAU/3.3;
      for(let k=Math.floor((eye+offset)*scale/pitch)-2;k<(W+(eye+offset)*scale)/pitch+2;k++) {
        const x=k*pitch-(eye+offset)*scale, y=crest(x), w=pitch*(.21+.13*rand(n,k+100));
        g.save(); g.translate(x,y); g.scale(w*(rand(n,5)<.24 ? -1 : 1),scale*amp);
        g.globalAlpha=opacity*strength*(1-.48*rock);
        g.fillStyle=gradient(0,1.6,shade,mix(shade,lit,.58));
        g.fill(new Path2D('M0 0 C.16 .38 -.12 .78 -.76 1.35 Q.62 1.54 1.5 .48 L1.5 -2 H0Z'));
        g.restore();
      }
      // Smaller spurs divide each high ridge. Their roots are anchored to
      // the same world-space crest as the broad slip face.
      if(rock) {
        const spacing=span*.071, drift=eye+offset;
        for(let j=Math.floor(drift/spacing)-6;j<(W/scale+drift)/spacing+6;j++){
          const x=(spacing*(j+.9*rand(n,500+j))-drift)*scale, y=crest(x);
          const slope=(crest(x+spacing*scale*.4)-crest(x-spacing*scale*.4))/(scale*spacing);
          const weight=clamp(.45+slope*.65)*(.3+.7*rand(n,922+j));
          const w=spacing*scale*(.45+.8*rand(n,620+j)), drop=amp*scale*(.14+.45*rand(n,800+j));
          g.save(); g.translate(x,y); g.scale(w,drop);
          g.transform(1,0,rand(n,360+j)*2-1,1,0,0);
          g.fillStyle=rgba(shade,.66*rock*weight);
          g.fill(new Path2D('M0 0 Q.25 .17 .18 .26 L1.2 .51 .91 .5 Q1.5 .83 3 1 Q-.04 .65 0 .38 L-.25 .32Z'));
          g.fillStyle=rgba(edge,.18*rock*weight);
          g.fill(new Path2D('M0 0 L-.25 .32 0 .38 Q-.52 .44 -1.2 .57 L-.65 .31Z'));
          g.restore();
        }
      }
      if(scale>1.6 && S.sunRipples) {
        g.lineWidth=Math.min(4,scale*.48);
        g.strokeStyle=rgba(shade,.43*S.sunRipples*clamp((scale-1.6)/3));
        const samples=[];
        for(let x=-4;x<W+24;x+=22) samples.push([x,crest(x)]);
        for(let j=1;j<36;j++){
          let line='';
          for(const [x,y] of samples){
            const wave=Math.sin((x/scale+eye)*.15+j*.37+offset);
            line+=(x===-4?'M':' L')+x+' '+(y+scale*(j*1.3+.64*wave+.04*j*j));
          }
          g.stroke(new Path2D(line));
        }
      }
      g.strokeStyle=rgba(edge,.77*strength); g.lineWidth=Math.min(5,scale*.68); g.stroke(new Path2D(d)); g.restore();
    }
    g.fillStyle=rgba(haze,dust**2*.42); g.fillRect(0,0,W,H);
    g.fillStyle=rgba(dark,storm*.25); g.fillRect(0,0,W,H);
    for(let j=0;j<12;j++) {
      const y=h+18+j*19, x=W*(.5+.58*Math.sin(air*.073+j*7));
      g.save(); g.translate(x,y+wordLean(x,y)*80); g.scale(1,.09);
      disc(0,0,W*.65,haze,.05*S.mist+.35*dust); g.restore();
    }
    const grains=foreground||g;
    grains.fillStyle=rgba(rim,clamp(dust*3)*(.29+.23*dust));
    for(let j=0;j<(65+530*dust*dust)*S.life;j++){
      const x=((rand(j,76)*W+air*(48+rand(j,77)*140))%(W+30))-15;
      const y=h+rand(j,78)*550+13*Math.sin(air+j)+70*wordLean(x,h+rand(j,78)*550);
      grains.fillRect(x,y,2+12*dust,1.6);
    }
    g.restore();
    return { L1:[sx,sy,630,...light,1.2-.8*night], L2:[W*.5,-240,1600,...sky,.95],
      swc:[sx,h],mist:haze,mistA:.24*S.mist,horizon:h,halo:.12 };
  }

// Amazon · distances belong to the landscape, so a pause, seek or export needs no simulation history.
 // Serialize the same vector commands used by the Canvas preview. Repeated
 // crowns are stored once. The caption and WebGL finishing pass stay separate.
 function riverSVG(width,height,draw){
   const defs=[],out=[],stack=[],paths=new Map(),n=x=>+x.toFixed(4);
   let d='',tr='',layer='';
   function gradient(tag,attrs){
     const id='g'+defs.length, slot=defs.length,stops=[];defs.push('');
     return {addColorStop(f,c){
       stops.push(`<stop offset="${f}" stop-color="${c==='transparent'?'black':c}" stop-opacity="${c==='transparent'?0:1}"/>`);
       defs[slot]=`<${tag} id="${id}" gradientUnits="userSpaceOnUse" ${attrs}>${stops.join('')}</${tag}>`;
     },toString:()=>`url(#${id})`};
   }
   function emit(tag,stroke=false){
     if(!ctx.globalAlpha)return;
     const style=stroke?`fill="none" stroke="${ctx.strokeStyle}" stroke-width="${n(ctx.lineWidth)}" stroke-linejoin="${ctx.lineJoin}" stroke-linecap="${ctx.lineCap}"`:`fill="${ctx.fillStyle}"`;
     out.push(`<${tag} data-material="${layer}" ${style} opacity="${n(ctx.globalAlpha)}" transform="${tr}"/>`);
   }
   const ctx={
     globalAlpha:1,lineWidth:1,lineJoin:'miter',lineCap:'butt',
     material:name=>layer=name,
     transform(...m){tr+=' matrix('+m.map(n).join(' ')+')'},
     save(){stack.push([tr,this.globalAlpha,this.fillStyle,this.strokeStyle,this.lineWidth,this.lineJoin,this.lineCap])},
     restore(){[tr,this.globalAlpha,this.fillStyle,this.strokeStyle,this.lineWidth,this.lineJoin,this.lineCap]=stack.pop()},
     scale(x,y){tr+=` scale(${n(x)} ${n(y)})`},translate(x,y){tr+=` translate(${n(x)} ${n(y)})`},
     createLinearGradient:(x,y,X,Y)=>gradient('linearGradient',`x1="${x}" y1="${y}" x2="${X}" y2="${Y}"`),
     createRadialGradient:(x,y,r,X,Y,R)=>gradient('radialGradient',`cx="${X}" cy="${Y}" r="${R}" fr="${r}"`),
     fillRect(x,y,w,h){emit(`rect x="${n(Math.min(x,x+w))}" y="${n(Math.min(y,y+h))}" width="${n(Math.abs(w))}" height="${n(Math.abs(h))}"`)},
     beginPath(){d=''},moveTo(x,y){d+='M'+n(x)+' '+n(y)},lineTo(x,y){d+='L'+n(x)+' '+n(y)},
     quadraticCurveTo(...a){d+='Q'+a.map(n).join(' ')},closePath(){d+='Z'},
     ellipse(x,y,a,b){d=`M${x-a} ${y}a${a} ${b} 0 1 0 ${2*a} 0a${a} ${b} 0 1 0 ${-2*a} 0`},
     arc(x,y,r){this.ellipse(x,y,r,r)},stroke(){emit(`path d="${d}"`,true)},
     fill(path){
       if(!path)return emit(`path d="${d}"`);
       if(!paths.has(path)){
         const id='c'+paths.size;paths.set(path,id);
         defs.push(`<path id="${id}" d="${path.svg}"/>`);
       }
       emit(`use href="#${paths.get(path)}"`);
     }
   };
   draw(ctx);
   return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${defs.join('')}</defs>${out.join('')}</svg>`;
 }
 // Sample from an unchanged copy, in backing pixels. Never tint or composite
 // another shape. The margin keeps bilinear samples inside the read region.
 function refractWater(ctx,wake,amount=1){
   const {left,right,top,bottom,span,cols,field}=wake;
   const {a:sx,d:sy,e:ox,f:oy}=ctx.getTransform();
   if(sx<=0||sy<=0)return;
   const x0=Math.max(0,Math.floor((left-2)*sx+ox)-1),y0=Math.max(0,Math.floor((top-2)*sy+oy)-1);
   const width=Math.min(ctx.canvas.width,Math.ceil((right+2)*sx+ox)+1)-x0;
   const height=Math.min(ctx.canvas.height,Math.ceil((bottom+2)*sy+oy)+1)-y0;
   if(width<=0||height<=0)return;
   const image=ctx.getImageData(x0,y0,width,height),dst=image.data,src=dst.slice();
   const row=width*4;
   for(let y=0;y<height;y++){
     const gy=((y+y0+.5-oy)/sy-top)/span;
     if(gy<0||gy*span>bottom-top)continue;
     const j=Math.floor(gy),v=gy-j;
     for(let x=0;x<width;x++){
       const gx=((x+x0+.5-ox)/sx-left)/span;
       if(gx<0||gx*span>right-left)continue;
       const i=Math.floor(gx),u=gx-i,k=2*(j*cols+i),m=k+2*cols;
       const dx=amount*sx*((1-v)*((1-u)*field[k]+u*field[k+2])+v*((1-u)*field[m]+u*field[m+2]));
       const dy=amount*sy*((1-v)*((1-u)*field[k+1]+u*field[k+3])+v*((1-u)*field[m+1]+u*field[m+3]));
       if(Math.abs(dx)+Math.abs(dy)<.002)continue;
       const X=x-dx,Y=y-dy,l=Math.floor(X),t=Math.floor(Y);
       if(l<0||t<0||l>=width-1||t>=height-1)continue;
       const fx=X-l,fy=Y-t,base=t*row+4*l,out=y*row+4*x;
       // Weight by alpha so transparent glyph edges don't acquire dark fringes.
       const a=(1-fx)*(1-fy)*src[base+3],b=fx*(1-fy)*src[base+7];
       const c=(1-fx)*fy*src[base+row+3],d=fx*fy*src[base+row+7],sum=a+b+c+d;
       dst[out+3]=sum;
       if(sum>0)for(let q=0;q<3;q++){
         const n=base+q;
         dst[out+q]=(a*src[n]+b*src[n+4]+c*src[n+row]+d*src[n+row+4])/sum;
       }
     }
   }
   ctx.save();ctx.setTransform(1,0,0,1,0,0);
   ctx.putImageData(image,x0,y0);ctx.restore();
 }
function amazon(g,W,H,t,u,S,{progress,route,flowTime,weatherTime=t,preview=false},touches=[]){
 const {sin,cos,pow,floor,abs,max,min,PI}=Math, tau=2*PI;
 const sat=x=>min(1,max(0,x)), ease=x=>sat(x)**2*(3-2*sat(x)), blend=(x,y,f)=>x+(y-x)*f;
 // One gentle lift and release per pass. Blend nearby samples so a change
 // in direction cancels smoothly instead of switching between impulses.
 const brush=touches.filter(p=>p.age<.77).map(p=>({...p,
   lift:p.strength*ease(p.age/.12)*(1-ease((p.age-.12)/.59)),
   trail:p.strength*ease((p.age-.046)/.14)*(1-ease((p.age-.186)/.58))
 }));
 function rustle(points,x,y,radius,delay){
   let dx=0,dy=0,total=0;
   for(const p of points){
     const d2=(p.x-x)**2+(p.y-y)**2;
     if(d2>=radius*radius)continue;
     const w=(p.lift+(p.trail-p.lift)*delay)*(1-d2/(radius*radius))**2;
     dx+=p.vx*w;dy+=p.vy*w;total+=w;
   }
   const scale=1/Math.sqrt(1+total*total);
   return [dx*scale,dy*scale];
 }
 function rand(i,j=0){let k=Math.imul(i,374761393)+Math.imul(j+S.seed,668265263)|0;k=Math.imul(k^k>>>13,1274126177);return ((k^k>>>16)>>>0)/4294967296}
 const mix=(a,b,f)=>a.map((c,i)=>blend(c,b[i],f)), css=c=>'rgb('+c.map(Math.round).join(',')+')', unit=c=>c.map(x=>x/255);
 const colors=amazon.colors??=['524279 ffa580 072837 15605a a6bf65 134253 fff2ab','197994 ffe7af 062932 117357 b7d457 086872 fff9cd','453169 ff8153 141836 185456 c69849 253659 ffdb80','060d29 536296 040e23 10314a 448388 101b40 bbeaff'].map(s=>s.split(' ').map(h=>h.match(/../g).map(x=>parseInt(x,16))));
 const palette=S.riverPalette||PAL[S.palette]||PAL.wake, flow=flowTime ?? t*(.12+1.47*S.flowDial);
 function tint(c){
   const l=.21*c[0]+.72*c[1]+.07*c[2];
   return c.map((v,i)=>min(255,max(0,(l+(v-l)*palette.sat)*blend(palette.ts[i],palette.tl[i],l/255))));
 }
 const p=u*4%4,i=floor(p),[zen,haze,ink,jade,lime,deep,gold]=colors[i].map((c,j)=>tint(mix(c,colors[(i+1)%4][j],ease(p-i))));
 const mat={};
 for(const key of ['Sky','Bank','Water','Leaf','Vine','Tower','Fig']){
   mat[key]={opacity:S['sun'+key+'Alpha'],reflect:S['sun'+key+'Reflect'],crystal:S['sun'+key+'Crystal']};
 }
 let alpha=1;
 function use(key){alpha=key?mat[key].opacity:1;if(g.material)g.material(key||'Atmosphere')}
 const night=ease(1-abs(p-3)),v=S.sunView, high=v===2, low=v===0;
 // Weather uses edited video seconds, independent of the camera and river speed.
 // A drop has the same position after a seek, in the editor and in an export.
 const rain=S.sunStorm?sat(S.sunRain):0,rt=weatherTime;
 const wind=rain?S.sunRainWind:0,bankMist=rain?rain*S.sunRainMist:0;
 const gust=rain?(.74+.17*sin(rt*1.52)+.09*sin(rt*3.17+2)):0;
 const slant=-wind*(.22+.24*gust);
 const drift=-wind*(rt*.32-.027*cos(rt*1.52)-.008*cos(rt*3.17+2));
 if(rain){
   const wet=[[14,23,44],[129,160,172],[6,14,28],[8,47,55],[85,150,130],[12,40,59],[183,221,220]];
   [zen,haze,ink,jade,lime,deep,gold].forEach((c,j)=>{
     for(let a=0;a<3;a++)c[a]=blend(c[a],wet[j][a]*(1-.37*night)+.075*c[a],ease(rain));
   });
 }
 const growth=sat(S.sunGrowth+S.sunRise*progress), prism=S.sunGlass*ease(growth*1.25);
 const w=W*540/H, mid=w/2, h=low?274:high?-334:158, alt=low?12:high?404:69, focal=570;
 // All views follow the same station. Pull the aerial camera back to look at it.
 const cityStart=route*12*S.sunCity, Z=t*12-(high?310:low?0:64);
 const bend=z=>74*sin(z*.0063+.2)+37*sin(z*.0107+2)+9*sin(z*.019+1);
 const eye=bend(Z), width=z=>(56+11*sin(z*.015)+5*sin(z*.049))*S.sunChannel;
 const look=high?370:low?105:205, aim=(bend(Z+look)-eye)/look*.82;
 const center=d=>mid+focal*((bend(Z+d)-eye)/d-aim), Y=d=>h+alt*focal/d;
 const sx=mid+w*(.17*cos(PI*p/2)-.045),sy=h-56-108*abs(sin(p*PI/2));
 g.save();g.scale(H/540,H/540);
 function poly(c,a,...q){if(!alpha||a<=0)return;g.globalAlpha=sat(a)*alpha;g.fillStyle=c;g.beginPath();g.moveTo(q[0],q[1]);for(let j=2;j<q.length;j+=2)g.lineTo(q[j],q[j+1]);g.closePath();g.fill()}
 function rect(c,a,x,y,b,l){if(!alpha||a<=0)return;g.globalAlpha=sat(a)*alpha;g.fillStyle=c;g.fillRect(x,y,b,l)}
 function grad(y,b,...stops){let f=g.createLinearGradient(0,y,0,b);stops.forEach((c,j)=>f.addColorStop(j/(stops.length-1),css(c)));return f}
 function glow(x,y,r,c,a){if(!alpha||a<=0||x+r<0||x-r>w||y+r<0||y-r>540)return;let f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,css(c));f.addColorStop(1,'transparent');rect(f,a,x-r,y-r,2*r,2*r)}
 function flash(x,y,r,a){if(r<(preview?1.25:.45))return;glow(x,y,r*2,gold,a*.36);poly('#ffffeb',a,x-r,y,x-.12*r,y-.12*r,x,y-1.55*r,x+.12*r,y-.12*r,x+r,y,x+.12*r,y+.12*r,x,y+1.55*r,x-.12*r,y+.12*r)}
 // Distant strata catch light along a single opening in the storm front.
 function cloudDeck(){
   if(high)return;
   const gap=mid+w*.13*sin(.17*rt+1);
   glow(gap,h*.98,h*1.35,[187,222,212],rain*.55);
   for(let j=0;j<7;j++){
     const front=h*(.88-.104*j),z=drift*(13+6*j);
     const c=mix([80,110,130],[7,15,33],j/6);
     const field=grad(0,front+h*.12,[6,13,26],c);
     g.beginPath();g.moveTo(-5,-4);
     for(let x=-5;x<=w+6;x+=4){
       const X=x-z+j*191;
       let ridge=.074*sin(X*.012+j)+.038*sin(X*.026-j)+.017*cos(X*.056)+.009*sin(X*.14+j);
       ridge+=.049*cos(X*.0062+rt*.13)-.1*Math.exp(-((x-gap)**2)/(w*w*.031));
       g.lineTo(x,front+h*ridge);
     }
     g.lineTo(w+6,-4);g.closePath();
     g.fillStyle=field;g.globalAlpha=rain*alpha*(.44+.045*j);g.fill();
   }
 }
 // Soft curtains at different depths, swept by the same air as the rain.
 function curtain(y,r,amount,count){
   if(!amount)return;
   g.save();
   for(let j=0;j<count;j++){
     const phase=rand(j,962)*tau,xx=(j+.5)*w/count+r*.38*sin(rt*.24+phase)+r*.22*sin(rt*.49+phase*3);
     g.save();g.translate(xx,y+.22*r*cos(phase+rt*.46));g.scale(1.62,.66);
     glow(0,0,r*(.82+.3*rand(j,971)),[151,190,200],amount*(.55+.43*cos(phase+rt*.52)**2));
     g.restore();
   }
   g.restore();
 }
 // One stroked path per depth band. Subdivide density using a stable prefix
 // so automating the rain never changes the trajectories of existing drops.
 function downpour(layer){
   const speed=[355,575,865,1240][layer],reach=[12,22,39,75][layer];
   const count=floor(w*[1.76,1.07,.56,.18][layer]*(.25+.75*rain));
   const period=540+2*reach,span=w+2*reach;
   const tilt=slant*(high?.64:1),distance=speed*rt;
   g.beginPath();
   for(let j=0;j<count;j++){
     const id=j+layer*6000;
     const v=.76+rand(id,901)*.49;
     const cycle=(distance*v+rand(id,902)*period)/period;
     const y=(cycle-floor(cycle))*period-reach;
     const lane=rand(id,903)+floor(cycle)*.618033989;
     const u=lane+(drift*speed*.18+tilt*y)/span;
     const x=(u-floor(u))*span-reach;
     const len=reach*(.34+.66*rand(id,904))*(high?.55:1);
     const slope=tilt+.036*(rand(id,905)-.5);
     g.moveTo(x,y);g.lineTo(x+len*slope,y+len);
   }
   g.strokeStyle=layer===3?'#dfede9':'#b8d7e1';
   g.lineWidth=[.48,.63,.86,1.3][layer];
   g.globalAlpha=rain*[.21,.24,.245,.215][layer]*(.8+.2*gust);
   g.stroke();
 }
 function rainSurface(){
   const top=max(rows[0].y,0);
   // Tiny broken crests and bounced droplets, dispersed along the water.
   // Draw before the banks, so roots and overhangs naturally obscure them.
   g.beginPath();
   for(let j=0;j<floor(1.8*w*rain);j++){
     const time=rt*(2.8+1.25*rand(j,925))+rand(j,926);
     const age=time-floor(time),id=j+floor(time)*3613;
     const q=rand(id,927),y=top+q*(540-top),bank=channel(y);
     if(bank.width<4)continue;
     const x=bank.x+(rand(id,928)-.5)*bank.width;
     const R=(.38+q*2.2)*(.38+rand(id,929));
     const z=R*(.15+age*1.9)*(1-age);
     g.moveTo(x-z,y);g.lineTo(x+z,y-.12*z);
     if(age<.35 && q>.25){
       const b=R*age*3;
       g.moveTo(x-b,y-b*1.6);g.lineTo(x-b*.52,y-b*.47);
       g.moveTo(x+b,y-b*1.2);g.lineTo(x+b*.72,y-b*.78);
     }
   }
   g.globalAlpha=.48*alpha*rain;g.lineWidth=.77;g.strokeStyle='#c6ebef';g.stroke();
 }
 const sun=css(gold),mist=css(haze),shadow=css(ink);
 use('Sky');
 rect(grad(0,h,mix(zen,deep,mat.Sky.reflect),haze),1,0,0,w,540);
 for(let j=0;j<24;j++){
   const x=rand(j,791)*w,y=rand(j,812)*h;
   poly(sun,mat.Sky.crystal*.21,x,y,x+130,y-3,x+56,y-23);
 }
 if(!high){
 for(let j=0;j<130;j++)rect(sun,(1-rain)*night*rand(j,13),rand(j)*w,rand(j,1)*h,1.2,1.2);
 glow(sx,sy,185,gold,.64*(1-rain));g.globalAlpha=.96*alpha*(1-ease(rain*1.25));g.fillStyle=sun;g.beginPath();g.arc(sx,sy,24-11*night,0,tau);g.fill();
 for(let j=0;j<44;j++){let x=(rand(j,2)*(w+450)+t*(.6+rand(j,8)))%(w+450)-290,y=h*rand(j,4),b=30+240*rand(j,9);poly(mist,.18*(1-rain),x,y,x+.3*b,y-1,x+.5*b,y-6*rand(j,6),x+b,y-2,x+b*.53,y+2)}
 }
 if(rain)cloudDeck();
 use('Water');
 const mirror=mat.Water.reflect*(1-.48*rain);
 rect(grad(h,540,haze,mix(deep,haze,.68*mirror),mix(deep,zen,mirror)),1,0,h,w,540-h);
 // Ground samples, ordered back to front. Draw the reflected grove first.
 const rows=[], far=high?765:870, step=12;
 for(let n=floor((Z+far)/step);n*step-Z>(high?146:low?3:19);n--){
 let z=n*step,d=z-Z,k=focal/d,x=center(d),y=Y(d),b=width(z)*k;
 let fog=sat(.98*ease((d/far-.08)/.84)*(.7+.3*S.mist)+bankMist*.54*ease(d/far)), trees=[];
 for(let side of [-1,1]){
 let edge=x+side*b;
 for(let j=0;j<min(100,5+max(0,side*((side>0?w:0)-edge))/(13*k));j++){
 if(j>=5 && (j%2===0 || n%2!==0))continue;
 // Skip hidden rows in the deep forest during live playback. Keep every
 // waterfront lot and every possible tower, independent of the camera.
 if(preview && j>=11 && (j%4!==3 || n%4!==0))continue;
 let id=n*211+side*(j+1),r=a=>rand(id,a),X=edge+side*(j*13+5+r(1)*9)*k;
 if(X< -36*k||X>w+36*k)continue;
 // A bank rises into wooded foothills. Each ridge travels with its trees.
 const rise=S.sunLayers*ease(j/19)*(44+30*sin(z*.019+j*.16+side)+26*cos(z*.034+side*4)+12*sin(j*.54+z*.07));
 const size=(j>=5?1.45:1)*(11.5+(r(2)-.5)*6*S.sunWild)*k;
 const crown=17+S.sunWild*((r(3)-.5)*11+4*cos(z*.082+j*.3));
 const top=y-(crown*S.sunCanopy+rise)*k;
 const cluster=.58+.4*sin(z*.027+side*2+j*.21);
 // No growth clock here. A tower is either present at its full world height or absent.
 const built=z>=cityStart && j<11 && j%3===1 && n%2===0 && r(6)<S.sunDensity;
 const district=floor(n/12), family=floor(rand(district,side+476)*6);
 const kind=r(470)<.52?family:floor(r(471)*6);
 const ht=built?(26+99*cluster*pow(r(7),2))*k*S.sunTowers*[1,1.28,.73,.89,.47,1.22][kind]:0;
 if(top-ht-2*size>545)continue; trees.push({X,top,size,id,ht,j,side,kind});
 }}
 rows.push({x,y,b,k,fog,trees,n,d});
 }
 const iceRGB=[[152,255,235],[255,217,152],[148,191,250],[255,226,250],[239,255,238]].map(tint),ice=iceRGB.map(css);
 // A neighbourhood shares a construction system, but individual lots
 // vary their proportions. The lot is stable as the camera passes it.
 function building(kind,X,top,B,id,ht,side,fade,fog){
   const r=n=>rand(id,n),tower=mat.Tower, roof=top-ht;
   const radius=B*(.61+.36*r(23)), A=fade*(1-fog), cut=S.sunSetback;
   const ground=css(mix(ink,haze,fog)),plant=css(mix(jade,lime,.22+.51*r(56)));
   const glass=css(mix(jade,mix(haze,zen,.32),tower.reflect));
   const stone=css(mix(mix(gold,ink,.26+.24*r(19)),haze,fog));
   const wall=css(mix(mix(jade,gold,.49),iceRGB[id&3],tower.crystal*.78));
   const depth=high?.55:low?.115:.24;
   const cap=(x,y,R,D,c)=>{
     g.globalAlpha=A*alpha;g.fillStyle=c;g.beginPath();g.ellipse(x,y,R,D,0,0,tau);g.fill();
   };
   const garden=(x,y,width)=>{
     const size=S.sunGardens*width;
     if(size<=0)return;
     rect(plant,A,x,y-size*.065,width,size*.11);
     for(let l=0;l<4;l++){
       const h=size*(.07+.18*r(151+l));
       rect(l%2?plant:ground,A,x+l*width/4,y-h,width*.19,h+size*r(51+l)*.15);
     }
   };
   // Projected slab with a recessed glazed face, return wall and roof plane.
   function block(x,y,w,h,c){
     const dx=w*.23,dy=dx*depth;
     rect(ground,fade,x,y,w,h);
     rect(c,A,x,y,w*.75,h);
     poly(glass,A,x+w*.75,y,x+w,y-dy,x+w,y+h-dy,x+w*.75,y+h);
     poly(stone,A,x,y,x+dx,y-dy,x+w,y-dy,x+w*.75,y);
     poly(ice[id&3],A*tower.crystal*.68,x,y,x+w*.74,y,x,y+h*.81);
     rect(sun,A*tower.reflect,x+w*.08,y,w*.075,h);
   }
   if(kind===0){
     // WOHA: inhabited horizontal gardens around a compact core.
     const tiers=max(3,min(12,Math.round(ht/B*1.9)));
     rect(ground,fade,X-radius*.42,roof,radius*.84,ht);
     for(let q=0;q<tiers;q++){
       const f=q/tiers,Y=top-ht*f,D=ht/tiers,R=radius*(1-.39*f*f+.12*cos(7*f+id));
       const cx=X+radius*.31*cut*sin(3*f+id);
       rect(ground,fade,cx-R,Y-D,2*R,D+.5);
       rect(glass,A,cx-R,Y-D,1.72*R,D+.5);
       rect(ice[id&3],A*tower.crystal,cx-.6*R,Y-D,.53*R,D);
       rect(sun,A*tower.reflect,cx-.7*R,Y-D,.12*R,D);
       cap(cx,Y-D,R*1.19,R*depth,q%2?stone:sun);
       if(q%2)garden(cx-R,Y-D,1.64*R);
     }
   }else if(kind===1){
     // Fazlur Khan: staggered bundles, with each tube ending independently.
     for(const l of [2,1,0]){
       const H=ht*(l===1?1:1-cut*(.14+.29*r(310+l)));
       const x=X+radius*(l*.63-1);
       block(x,top-H,radius*.81,H,l===1?glass:wall);
       for(let f=0;f<4;f++)rect(shadow,A*.64,x+radius*(f*.14+.03),top-H,radius*.052,H);
       for(let f=1;f<8;f++)rect(sun,A*.34,x,top-H*f/8,radius*.6,B*.022);
       if(l===1)rect(sun,A,X,roof-B*.54,B*.036,B*.59);
     }
   }else if(kind===2){
     // Moshe Safdie: staggered prefabricated homes, planted on exposed roofs.
     const levels=max(3,min(8,Math.round(ht/B*1.25))),D=ht/levels;
     block(X-radius*.35,roof,.7*radius,ht,stone);
     for(let q=0;q<levels;q++){
       const x=X+radius*cut*(r(204+q)-.5)*.95,Y=top-(q+1)*D;
       for(const side of [-1,1]){
         if(side===1&&q%3===1)continue;
         const xx=x+(side===1?0:-1)*radius;
         block(xx,Y,radius,D,wall);
         rect(ground,A,xx+radius*.17,Y+D*.23,radius*.54,D*.52);
         rect(ice[id&3],A*tower.reflect,xx+radius*.21,Y+D*.25,radius*.27,D*.46);
         if(q%2===0)garden(xx,Y,radius*.7);
       }
     }
   }else if(kind===3){
     // Lina Bo Bardi: two solid service and assembly volumes, joined in air.
     const L=X-radius*1.26,R=X+radius*.45, rise=ht*(1-.22*cut);
     block(L,roof,1.05*radius,ht,stone);
     block(R,top-rise,.73*radius,rise,wall);
     for(let q=1;q<=6;q++){
       const y=top-q*ht/7;
       rect(ground,A,L+.16*radius,y,.5*radius,B*.092);
       if(q%2===0)continue;
       const Y=top-q*rise/7;
       poly(stone,A,L+.8*radius,y,R+.1*radius,Y,R+.1*radius,Y+B*.14,L+.8*radius,y+B*.14);
       poly(sun,A,L+.8*radius,y,R+.1*radius,Y,R+.1*radius,Y-B*.045,L+.8*radius,y-B*.045);
     }
   }else if(kind===4){
     // Oscar Niemeyer: a floating public bowl carried on a flared pedestal.
     const R=radius*(1.35+.46*cut),Y=roof+ht*.22;
     poly(ground,fade,X-R*.53,top,X-R*.14,Y,X+R*.14,Y,X+R*.53,top);
     poly(stone,A,X-R*.53,top,X-R*.14,Y,X,Y,X-R*.15,top);
     poly(wall,A,X-R,Y,X+R,Y,X+R*.26,Y+ht*.31,X-R*.26,Y+ht*.31);
     poly(glass,A,X-R,Y,X+R,Y,X+R*.72,Y+ht*.11,X-R*.72,Y+ht*.11);
     cap(X,Y,R,min(ht*.21,R*depth),stone);
     cap(X,Y,R*.72,min(ht*.16,R*depth*.74),glass);
     cap(X,roof+ht*.16,R*.51,ht*.16,sun);
     poly(stone,A,X-R*.2,Y+ht*.33,X+R*1.3,top,X+R*1.07,top,X-R*.32,Y+ht*.35);
   }else{
     // Diagonal bracing spanning a faceted, tapering envelope.
     const steps=8;
     function ring(q){
       const f=q/steps, b=radius*(.7+.35*sin(PI*f)-cut*.52*f**4);
       const cx=X+radius*.29*cut*sin(f*PI);
       return [cx-b,cx+b,top-ht*f,cx];
     }
     for(let q=0;q<steps;q++){
       const [l,h,y,c]=ring(q),[L,H,Y,C]=ring(q+1);
       poly(ground,fade,l,y,h,y,H,Y,L,Y);
       poly(glass,A,l,y,c,y,C,Y,L,Y);
       poly(wall,A,c,y,h,y,H,Y,C,Y);
       poly(ice[id&3],A*tower.crystal*.57,l,y,C,Y,L,Y);
       // Floor plates can be seen through the exterior diagonal grid.
       for(let floor=1;floor<4;floor++){
         const f=floor/4;
         const left=blend(l,L,f),right=blend(h,H,f),yy=blend(y,Y,f);
         rect(ground,A*.46,left,yy,right-left,B*.018);
         rect(sun,A*tower.reflect*.64,left+(right-left)*r(340+floor+q)*.66,yy,(right-left)*.22,B*.014);
       }
       for(const [a,b] of [[l,C],[c,L],[c,H],[h,C]])
         poly(sun,A*(.48+.52*tower.reflect),a,y,b,Y,b+B*.036,Y,a+B*.036,y);
     }
   }
   flash(X,roof,tower.reflect*S.sunGlint*A*(1+5*pow(.5+.5*cos(t*1.9+id),9)),A);
 }
 // River infrastructure sits below the crowns. A pier, a colonnade and
 // folded market roofs use a fraction of the bank width, clear of the channel.
 function quay(x,y,k,side,id,fade){
   const length=(8+6*rand(id,301))*k, H=length*.58;
   const a=fade*S.sunQuays, surf=css(mix(jade,gold,.48)),dx=length/4;
   const end=x-side*length*.22, start=end+side*length;
   // Severiano Porto's climatic approach: a ventilated timber hall
   // on piles under one oversailing roof, open at both ends.
   const hall=rand(id,445)<.52;
   if(hall){
     for(let i=0;i<8;i++){
       const u=i/8, v=(i+1)/8;
       const X=end+side*length*u, X1=end+side*length*v;
       const eave=f=>y-H*(.92+.33*sin(f*PI*1.5+.4)+.29*f);
       const Y=eave(u),Y1=eave(v);
       rect(shadow,a,X,Y,k*.57,y-Y+k*2);
       rect(surf,a,X,Y,k*.21,y-Y);
       poly(surf,a,X,Y,X1,Y1,X1+side*dx*.68,Y1-H*.42,X+side*dx*.68,Y-H*.42);
       poly(sun,a*.85,X,Y,X1,Y1,X1,Y1+k*.33,X,Y+k*.33);
       if(i%2===0)poly(shadow,a,X,Y,X1,Y1,X1+side*dx*.68,Y1-H*.42);
     }
     rect(surf,a,min(end,start),y-H*.28,length,k*.33);
   }else for(let i=0;i<=4;i++){
     const X=end+side*i*dx;
     rect(shadow,a,X,y-H,k*.45,H+k*1.45);
     if(i<4){
       const c=rand(id,310+i)>.55?surf:ice[id&3];
       rect(surf,a,min(X,X+side*dx),y-H*.41,dx,k*.52);
       poly(c,a,X,y-H,X+side*dx*.52,y-H*1.46,X+side*dx,y-H);
       poly(shadow,a,X,y-H,X+side*dx*.52,y-H*1.46,X+side*dx*.28,y-H);
     }
   }
   rect(surf,a,min(end,start),y-k*.7,length,k);
   rect(sun,a,min(end,start),y-k,length,k*.29);
   rect(shadow,a*.32*mirror*mat.Water.opacity,min(end,start),y+k,length,H*.58);
 }
 // A seed germinates in a fork or a roof garden. Separate roots descend,
 // bind around the host, then spread buttresses towards the river.
 function strangler(X,top,y,B,id,side,ht,j,fade,back){
   if(preview && (B<15 || (B<30 && j>1)))return;
   if(!S.sunFigCover || !mat.Fig.opacity || j>3 || B<=10)return;
   const r=n=>rand(id,600+n), age=sat(S.sunFigAge+progress*S.sunFigRate);
   if(r(0)>S.sunFigCover || age<=0)return;
   const stone=mat.Fig.crystal, start=top-(ht>0?ht:(.35+.52*r(31))*B);
   const height=y-start, R=B*(ht?.75:.49), phase=r(1)*tau;
   const visibility=fade*ease((B-10)/14)*mat.Fig.opacity;
   // Loose roots follow the foliage a few frames later.
   const gusts=!brush.length?brush:brush.filter(p=>p.y>start-75 && p.y<y+75 &&
     abs(p.x-X)<75+B*(2+S.sunFigReach));
   function sway(x,y,f,looseness,strand){
     if(!gusts.length||f<=0||looseness<=0)return [x,y];
     const [dx,dy]=rustle(gusts,x,y,31+min(37,B*.48),sat(f));
     const amp=min(3.2,B*.065)*looseness*(1-.47*stone)*(.85+.15*r(470+strand));
     return [x+amp*dx,y+amp*.38*dy];
   }
   const bark=mix(mix(ink,gold,.32),iceRGB[id&3],stone);
   const edge=css(mix(bark,gold,.56+.4*mat.Fig.reflect));
   const body=css(mix(bark,haze,.5*mat.Fig.reflect));
   const fine=preview && (B<36 || j>1);
   const threads=fine?[new Path2D(),new Path2D()]:null;
   function cord(points,width,lit){
     if(points.length<2)return;
     const pen=fine?threads[lit?1:0]:g;
     if(!fine)g.beginPath();
     pen.moveTo(...points[0]);
     for(let i=1;i<points.length-1;i++){
       const [x,y]=points[i],[a,b]=points[i+1];
       pen.quadraticCurveTo(x,y,blend((x+a)/2,x,stone),blend((y+b)/2,y,stone));
     }
     pen.lineTo(...points[points.length-1]);
     if(fine)return;
     g.lineJoin=stone>.66?'bevel':'round';g.lineCap='round';
     g.globalAlpha=visibility;g.strokeStyle=shadow;g.lineWidth=width*1.36;g.stroke();
     g.strokeStyle=lit?edge:body;g.lineWidth=width;g.stroke();
     if(width>1.8){g.strokeStyle=lit?sun:edge;g.lineWidth=width*.22;g.stroke()}
   }
   g.save();
   const count=3+Math.floor(S.sunFigRoots*12);
   for(let l=0;l<count;l++){
     if(back && l%3!==0)continue;
     if(fine && l%3!==0 && l>2)continue;
     const end=sat((age-.29*r(4+l))*1.47);
     if(!end)continue;
     const turn=phase+l*2.4, spiral=l%3===0;
     const width=max(.55,B*(.019+.061*r(90+l))*S.sunFigGirth);
     let points=[];
     const segments=preview&&B<26?10:18;
     for(let m=0;m<=segments;m++){
       const f=min(end,m/segments),a=turn+f*tau*S.sunFigWrap;
       const behind=spiral&&cos(a)<0;
       const spread=ht?(.6+.45*f):(.42+.78*ease((f-.65)*3));
       const dx=spiral?sin(a)*1.14:sin(turn)*.87+.14*sin(a*1.6);
       const foot=ease((f-.77)/.23);
       const restX=X+R*spread*dx+R*.1*sin(phase+f*7)+B*foot*(r(44+l)-.65)*side*1.6;
       const restY=start+height*f+foot*B*.13;
       const flex=ease(f*4)*(1-foot)*(spiral?.29:ht?.48:.86);
       const [x,Y]=sway(restX,restY,f,flex,l);
       if(behind===back)points.push([x,Y]);
       else if(points.length){points.push([x,Y]);cord(points,width,l%4===0);points=[]}
       if(f===end){
         cord(points,width,l%4===0);
         if(!back&&!behind&&stone>.01&&B>15&&(!fine||l%3===0)){
           const b=width*(1+stone);
           poly(ice[l%5],visibility*stone,x-b,Y-b,x,Y+3*b,x+b,Y-b,x,Y-3*b);
           poly(sun,visibility*stone,x-b,Y-b,x,Y+3*b,x,Y-3*b);
         }
         break;
       }
     }
   }
   // A mature root projects beyond the bank and drops feeders over the water.
   if(!back&&j===0&&age>.48){
     const length=B*S.sunFigReach*(.35+.8*r(35))*ease((age-.48)/.52);
     const arc=f=>sway(X-side*f*length,top+B*(.12+(.13+.48*r(36))*sin(PI*f)+.12*f),f,.5*f,18);
     const points=Array.from({length:13},(_,q)=>arc(q/12));
     cord(points,max(.6,B*.063),false);
     for(let q=1;q<12;q+=fine?3:1){
       const [x,Y]=points[q], D=min(max(0,y-Y),length*(.14+r(70+q)*.7));
       cord([[x,Y],sway(x-side*B*.1,Y+D*.4,.4,.57,20+q),sway(x+B*.07,Y+D,1,1,20+q)],max(.45,B*.019),q%4===0);
     }
   }
   if(fine){
     g.globalAlpha=visibility;g.lineCap='round';g.lineJoin=stone>.66?'bevel':'round';
     g.lineWidth=max(.55,B*.045*S.sunFigGirth);
     g.strokeStyle=body;g.stroke(threads[0]);
     g.strokeStyle=edge;g.stroke(threads[1]);
   }
   g.restore();
 }

 for(const {y,k,trees} of rows)for(const {X,size,top,ht,j,id,kind} of trees){
 if(!mirror||!alpha||j>4||y>540)continue;
 rect(shadow,.44*mirror*mat.Leaf.opacity,X-size,y,size*2,(y-top+size)*.87);
 if(preview && ht>0 && mirror && size<18){
   rect(ice[id&3],.3*mirror*mat.Tower.opacity,X-size*.65,y,size*1.3,ht*.67);
 }else if(ht>0 && mirror){
   for(let q=0;q<9;q++){
     const dx=sin(q*2+id+flow)*size*.16;
     const f=q/9, a=.48*mirror*mat.Tower.opacity*(1-f*.55);
     const half=size*[.78-.29*f,.76-.38*floor(f*3)/2,.73,.95,f<.55?.26:1.08,.72+.19*sin(f*PI)-.48*f**4][kind];
     const Y=y+q*ht*.085;
     if(kind===3){
       rect(ice[id&3],a,X-half+dx,Y,half*.68,ht*.08);
       rect(mist,a,X+half*.32+dx,Y,half*.57,ht*.08);
     }else{
       rect(ice[id&3],a,X-half+dx,Y,half*2,ht*.082);
       rect(sun,a*mat.Tower.reflect,X-half*.55+dx,Y,half*.24,ht*.077);
     }
   }
 }
 }
 // Broken ripples stay on their stretch of river as the camera passes.
 for(const {n,d} of rows)for(let j=0;j<19;j++){
 const id=n*31+j,D=d+step*rand(id,18),y=Y(D);
 if(y>540)continue;
 const x=center(D)+width(Z+D)*focal/D*(2*rand(id,21)-1);
 const f=sat((y-max(0,h))/(540-max(0,h))),b=(3+rand(id,23)*42)*(.18+f);
 const spec=high?.15:pow(max(0,1-abs(x-sx)/(14+f*130)),3),wave=.5+.5*sin(flow*1.4+id);
 rect(j%4?sun:shadow,(.08+mirror*(.16+spec*.83))*wave,x,y,b,.3+f*1.3);
 }
 for(const {x,y,b,k,n} of rows){
 const waterGlass=sat(mat.Water.crystal+prism*.55);
 if(!waterGlass||y>550)continue;
 for(let j=0;j<8;j++){let X=x+b*(rand(n,j+32)*2-1),l=min(85,k*(4+rand(n,j+48)*14)),r=pow(.5+.5*cos(n*71+j*13+t*1.45),8);
 poly(ice[j%5],waterGlass*(.07+.42*r),X-l,y,X+l,y-1,X+.33*l,y-l*(high?.6:.18));
 flash(X,y,waterGlass*r*S.sunGlint*min(7,l*.52),.95)}
 }
 if(rain && alpha)rainSurface();
 // Refract only pixels already in the channel. A constant-colour patch stays
 // constant. Reuse the same displacement for the floating type and its echo.
 const wakes=[];
 for(const p of touches){
   if(!alpha || p.age>=1.18 || p.y<=rows[0].y)continue;
   const bank=channel(p.y);
   if(abs(p.x-bank.x)>=bank.width/2)continue;
   const strength=p.strength, age=p.age;
   wakes.push({x:p.x+p.vx*strength*age*9,y:p.y+age*(4+p.vy*strength*5),
     radius:3+(40+37*strength)*age, power:strength*ease(age/.08)*(1-age/1.18)**2});
 }
 const squash=high?.82:low?.26:.46;
 // Accumulate a soft travelling wave on a sparse grid in picture coordinates.
 // Saturation bounds the refraction even after a long, fast scrub.
 function wakeField(){
   if(!wakes.length)return null;
   const span=3;
   let left=w,right=0,top=540,bottom=0;
   for(const p of wakes){
     const reach=p.radius+27;
     left=min(left,p.x-reach);right=max(right,p.x+reach);
     top=min(top,p.y-reach*squash);bottom=max(bottom,p.y+reach*squash);
   }
   left=max(0,floor(left/span)*span);top=max(0,floor(top/span)*span);
   right=min(w,right);bottom=min(540,bottom);
   const cols=Math.ceil((right-left)/span)+2,rowsN=Math.ceil((bottom-top)/span)+2;
   const field=new Float32Array(cols*rowsN*2);
   for(const p of wakes){
     const reach=p.radius+27;
     const first=max(0,floor((p.x-reach-left)/span)),last=min(cols-1,Math.ceil((p.x+reach-left)/span));
     for(let j=0;j<rowsN;j++){
       const dy=(top+j*span-p.y)/squash;
       if(abs(dy)>reach)continue;
       for(let i=first;i<=last;i++){
         const dx=left+i*span-p.x,d=Math.sqrt(dx*dx+dy*dy),offset=d-p.radius;
         if(abs(offset)>=27)continue;
         const a=p.power*sin(offset*.23)*ease(1-abs(offset)/27)/max(6,d);
         const k=2*(j*cols+i);
         field[k]+=a*dx;field[k+1]+=a*dy;
       }
     }
   }
   for(let j=0;j<rowsN;j++){
     const y=top+j*span,bank=channel(y);
     for(let i=0;i<cols;i++){
       const k=2*(j*cols+i),edge=bank.width/2-abs(left+i*span-bank.x);
       const f=ease(edge/14)*ease((y-rows[0].y)/14);
       field[k]=f*1.35*Math.tanh(field[k]);
       field[k+1]=f*.88*Math.tanh(field[k+1]);
     }
   }
   return {left,right,top,bottom,span,cols,field};
 }
 const wake=wakeField();
 if(wake)refractWater(g,wake);
 // Reuse detailed crown silhouettes. The lighter upper lobes catch the same sun as the glass.
 if(amazon.seed!==S.seed){
 amazon.seed=S.seed;
 amazon.small=Array.from({length:16},(_,m)=>{
   const path=new Path2D();
   for(let j=0;j<16;j++){
     const a=tau*j/16,r=.78+.28*rand(m*96+j,74)+.1*sin(5*a+m);
     if(j)path.lineTo(cos(a)*r,sin(a)*r*.84);
     else path.moveTo(r,0);
   }
   path.closePath();return path;
 });amazon.leaves=Array.from({length:16},(_,m)=>[0,1,2].map(a=>{
 let path=new Path2D();path.svg="";
 for(let j=0;j<84;j++){
 const angle=tau*j/84, R=.81+.2*rand(m*96+j,74)+.1*sin(5*angle+m)+.056*sin(13*angle+m);
 const x=cos(angle)*R-a*.06,y=sin(angle)*R*(.82-.13*a)-a*.2;
 path.svg+=(j?"L":"M")+x.toFixed(4)+" "+y.toFixed(4);
 if(!j)path.moveTo(x,y);else path.lineTo(x,y)}
 path.closePath();path.svg+="Z";return path}));}
 use("Bank");
 let prev={x:rows[0].x,b:rows[0].b,y:rows[0].y,k:0};

 for(const row of rows){
 const {x,y,k,b,fog,trees,d,n}=row;
 const ground=css(mix(ink,haze,fog)),fringe=css(mix(jade,haze,fog));
 if(prev){for(let s of [-1,1]){
 let e=x+s*b,E=prev.x+s*prev.b,L=s<0?-5000:w+5000;
 poly(css(mix(mix(ink,haze,fog),zen,mat.Bank.reflect)),1,L,prev.y-1,E,prev.y-1,e,y+1,L,y+1);
 poly(sun,mat.Bank.reflect,E,prev.y,e,y,e+s*k*3,y,E+s*prev.k*3,prev.y);
 poly(ice[n&3],mat.Bank.crystal*.64,E,prev.y,e,y,e+s*k*15,y);
 }}prev=row;
 }
 if(rain){use(null);if(g.material)g.material("HeavyRain");downpour(0)}
 for(const {x,y,k,b,fog,trees,d,n} of rows){
 const ground=css(mix(ink,haze,fog)),fringe=css(mix(jade,haze,fog));
 for(const {X,top,size:B,id,ht,j,side,kind} of trees){
 let r=q=>rand(id,q),fade=ease((far-d)/80),L=css(mix(mix(jade,lime,sat(.29+(r(12)-.5)*.69*S.sunWild)),haze,fog));
 use('Fig');
 strangler(X,top,y,B,id,side,ht,j,fade,true);
 use('Tower');
 if(ht>.05 && alpha){
   if(preview && B<21){
     // A distant facade uses its massing and illuminated face only.
     const a=fade*(1-fog),half=B*(kind===4?1.05:.73),roof=top-ht;
     rect(ground,a,X-half,roof,2*half,ht);
     rect(ice[id&3],a*(.23+.49*mat.Tower.reflect),X-half,roof,half,ht);
     poly(sun,a*.52,X-half,roof,X+(kind===5?half:0),roof-B*.4,X+half,roof);
   }else building(kind,X,top,B,id,ht,side,fade,fog);
 }
 use('Leaf');
 // Keep the trunk almost still. The lighter outer leaves take most of
 // the motion, independently of the broader storm wind.
 let bendX=0,bendY=0,lag=0,leafX=0,leafY=0;
 if(brush.length && B>6){
   const [dx,dy]=rustle(brush,X,top-.22*B,32+min(B*.63,46),.22*r(405));
   const amount=min(2.2,B*.052);
   leafX=amount*dx;leafY=amount*.44*dy;
   bendX=leafX*.16;bendY=leafY*.12;
   lag=leafX*.64;
 }
 if(rain && wind){
   const push=slant*rain*min(68,B)*(.35+.22*sin(rt*3.4+X*.011+n*.18));
   bendX+=push;lag+=push*.83;
 }
 if(bendX||bendY){
   g.save();g.translate(X,y);
   g.transform(1,0,-bendX/max(1,y-top),1-bendY/max(1,y-top),0,0);
   g.translate(-X,-y);
 }
 const leaf=mat.Leaf;
 if(preview && (B<19 || (j>=5 && B<32))){
   // The canopy silhouette survives at this scale. Avoid tracing hundreds
   // of subpixel lobes and uploading separate glint paths per crown.
   const a=fade*alpha;
   if(a){
     rect(ground,fade,X-B*.135,top,B*.27,y-top);
     const crown=amazon.small[id&15];
     g.save();g.translate(X,top);g.scale(B,B);
     g.globalAlpha=a;g.fillStyle=ground;g.fill(crown);
     g.translate(-.1+leafX/B,-.26+leafY/B);g.scale(.82,.81);
     g.fillStyle=L;g.fill(crown);
     if(leaf.reflect){g.globalAlpha=a*leaf.reflect;g.fillStyle=mist;g.fill(crown)}
     g.restore();
     if(prism||leaf.crystal)poly(ice[id&3],fade*.45*sat(prism+leaf.crystal),X-B,top,X,top-B,X+B*.4,top+B*.3);
   }
   if(bendX||bendY)g.restore();
   use('Fig');strangler(X,top,y,B,id,side,ht,j,fade,false);
   continue;
 }
 if(alpha){
 rect(ground,fade,X-B*.135,top,B*.27,y-top);
 g.save();g.translate(X,top);g.scale(B,B*(high?1:.86)*(1+S.sunWild*(r(88)-.5)*.55));g.globalAlpha=fade*alpha;
 const paths=amazon.leaves[id&15];
 g.fillStyle=ground;g.fill(paths[0]);
 if(leafX||leafY)g.translate(.42*leafX/B,.42*leafY/B);
 g.fillStyle=fringe;g.fill(paths[1]);
 if(leafX||leafY)g.translate(.58*leafX/B,.58*leafY/B);
 g.fillStyle=L;g.fill(paths[2]);
 if(leaf.reflect){g.globalAlpha=fade*alpha*leaf.reflect;g.fillStyle=mist;g.fill(paths[2])}
 if(B>16 && (!preview||B>30)){
 g.globalAlpha=alpha*(.26+.68*leaf.reflect)*fade*ease((B-16)/12);g.fillStyle=r(20)<.5?fringe:sun;g.beginPath();
 for(let l=0;l<8+32*S.texDial;l++){
 const xx=r(140+l)*1.4-.75,yy=r(170+l)*.61-.8,dx=(xx+.13)*.29;
 g.moveTo(xx,yy);g.quadraticCurveTo(xx+dx*.65,yy-.09,xx+dx,yy+.05);g.lineTo(xx,yy+.028)
 }
 g.fill()
 }g.restore();
 if(B>6&&r(17)<.145*S.sunWild&&!high){
 let T=top-1.46*B;
 poly(ground,fade,X,top,X+B*.09,top,X+B*.07,T);
 for(let q=-4;q<=4;q++){let dx=q*B*.28,D=B*(.4*r(90+q)+abs(q)*.15-.54);poly(q%2?fringe:ground,fade,X,T,X+dx*.47,T-.33*B,X+dx,T+D,X+dx*.46,T-.14*B)}
 }
 }
 use('Vine');
 const vine=mat.Vine;
 if(alpha && B>(preview?20:14) && j<3 && S.sunVines>0){
 // Lianas sag under their own weight. Paired leaves follow the curve.
 const reach=B*1.32*S.sunVines, count=2+floor((preview && B<36?2:4)*r(98));
 for(let l=0;l<count;l++){
 const xx=X-side*B*(.34+.12*l), yy=top-B*.29;
 const length=reach*(.46+1.26*r(220+l)),swing=.09*B*sin(flow*.74+id+l)+lag*(.7+.4*r(410+l));
 const dx=-side*B*.22;
 g.globalAlpha=alpha*fade*min(1,S.sunVines)*ease((B-14)/12);
 g.strokeStyle=css(mix(l%2?ink:jade,haze,vine.reflect));g.lineWidth=max(.7,B*.021);
 g.beginPath();g.moveTo(xx,yy);
 const kink=vine.crystal;
 g.quadraticCurveTo(xx+dx*.5,yy+length*.25,xx+dx*(.5+kink*.5)+swing*.25,yy+length*.5);
 g.quadraticCurveTo(xx+dx*.5+swing*.5,yy+length*.75,xx+swing,yy+length);g.stroke();
 g.fillStyle=css(mix(mix(jade,lime,l%2?.48:.22),iceRGB[id&3],kink));g.beginPath();
 for(let m=1;m<12;m+=preview && B<36?2:1){
 const f=m/12,x=xx+2*f*(1-f)*dx+f*f*swing,y=yy+length*f;
 const b=B*(.035+.055*r(310+m+l))*(m%2?1:-1);
 g.moveTo(x,y);g.quadraticCurveTo(x+b*(1+kink*.6),y,x+b*1.32,y+abs(b)*1.32);
 g.quadraticCurveTo(x,y+abs(b),x,y);
 }
 g.fill();
 }
 }
 use('Leaf');
 if(alpha && (prism>0||leaf.crystal)){
 let A=fade*sat(.48*prism+leaf.crystal)*(.3+.7*r(62)),Q=top-B*.98,f=pow(.5+.5*sin(id+t*1.32),8);
 poly(ice[id&3],A*(.25+f*.5),X-B,top,X,Q,X+B*.3,top+B*.42);
 poly(sun,A*.36,X,Q,X+B*.88,top-B*.48,X+B*.3,top+B*.42);
 poly('#edfffd',A,X-B,top,X,Q,X-B+.8,top);
 flash(X,Q,A*S.sunGlint*f*min(8,B),A);
 }
 if(bendX||bendY)g.restore();
 use('Fig');
 strangler(X,top,y,B,id,side,ht,j,fade,false);
 }
 if(mat.Tower.opacity && n*step>=cityStart && n%3===0 && y<580 && S.sunQuays){
   use('Tower');
   for(const side of [-1,1]){
     const id=n*211+side,edge=x+side*b;
     if(rand(id,499)<S.sunDensity && edge>-18*k && edge<w+18*k)
       quay(edge,y,k,side,id,(1-fog)*ease((far-d)/80));
   }
 }
 }
 use('Sky');
 if(!high)glow(sx,sy,240,gold,.24*(1-rain));
 use(null);
 const vign=g.createRadialGradient(mid,240,w*.14,mid,240,max(w*.64,330));vign.addColorStop(0,'transparent');vign.addColorStop(1,shadow);rect(vign,.43*mat.Sky.opacity,0,0,w,540);
 if(rain){
   if(g.material)g.material('HeavyRain');
   rect(grad(0,540,[5,10,26],[17,33,52],[3,14,27]),rain*.41,0,0,w,540);
   curtain(high?185:h+7,high?195:129,bankMist*.59,6);
   downpour(1);
   curtain(high?320:h+76,104,bankMist*.26,5);
   downpour(2);downpour(3);
 }
 g.restore();
 // Both the caption layer and its reflection use this frame's camera.
 function channel(y){
   const d=alt*focal/max(.1,y-h),cx=center(d),half=width(Z+d)*focal/d;
   const left=max(0,cx-half),right=min(w,cx+half);
   return {x:(left+right)/2,width:max(0,right-left)};
 }
 const ribbon=riverRibbon(rows,w,mat.Leaf.opacity,S.originalRiver);
 const water={rain,weatherTime,active:!!touches.length,ribbon:()=>ribbon,wake,flow,mirror,view:v,opacity:mat.Water.opacity,glass:mat.Water.crystal};
 return {water,L1:[sx*H/540,sy*H/540,630,...unit(gold),1-.65*night],L2:[W*.5,-240,1600,...unit(haze),.95],swc:[W*.5,max(0,h)*H/540],mist:unit(haze),mistA:.18*S.mist,horizon:max(0,h)*H/540,halo:.1}
}

  function riverProgress(scene,t) {
    const end=Math.max(.001,videoTime(scene,scene.duration || 180));
    const tv=videoTime(scene,t), result={progress:clamp(tv/end),route:paceSum(scene,end),weatherTime:tv};
    // Integrate flow against distance. Multiplying elapsed time by the
    // instantaneous flow reverses the current whenever the dial falls.
    const lines=S.amazon && linesOf(scene);
    if (lines && lines.sunFlow) {
      const knots=[0,...new Set([...lines.sunFlow,...(lines.sunSpeed||[])].map(p=>p[0]).filter(x=>x>0&&x<tv)),tv].sort((a,b)=>a-b);
      const velocity=x=>(.12+1.47*lineAt(lines.sunFlow,x))*(lines.sunSpeed?lineAt(lines.sunSpeed,x):S.sunSpeed);
      result.flowTime=0;
      for(let i=1;i<knots.length;i++){
        const a=knots[i-1],b=knots[i];
        result.flowTime+=(b-a)*(velocity(a)+4*velocity((a+b)/2)+velocity(b))/6;
      }
    }
    return result;
  }
  let staticRiverLayers=false;
  function sceneFrame(u, k, flight, progress, liveRiver=false) {
    if (want.resize) resize();
    if (!S.desert && LAYKEY !== S.seed + ':' + W) layout();
    FR++; pid = 0; bseed = Math.floor(FR / (S.hold === 1 ? 2 : 1)); SCL = 1;
    // Amazon composites onto A. Its empty foreground and solid backing
    // need uploading only after a mode or resolution change.
    const reuse=S.amazon && staticRiverLayers;
    if(!reuse){ gF.setTransform(1, 0, 0, 1, 0, 0); gF.clearRect(0, 0, RW, RH); }
    for (const g of [gA, gD, gF]) g.setTransform(RW / W, 0, 0, RH / H, 0, 0);
    windFeel(); BOIL = mv('boil') * 1.5;
    if (S.desert) {
      if(progress)progress.preview=liveRiver && SUN.studio;
      if(!reuse){gD.fillStyle = 'rgb(26,20,134)'; gD.fillRect(0,0,W,H);}
      if(S.amazon)gA.clearRect(0,0,W,H);
      R = S.amazon ? amazon(gA,W,H,flight,u,S,progress,liveRiver ? riverTrail() : []) : desert(gA, u, flight, flight*S.wind, gF);
    } else R = meadow(u);
    up(0, TX.A, cA);
    if(!reuse){up(1, TX.D, cD); up(4, TX.F, cF);}
    staticRiverLayers=S.amazon;
    const pal = S.riverPalette || PAL[S.palette] || PAL.umber, pi = nearPhase(u), kind = S.swirlKind === 'auto' ? AUTO_KIND[pi % 5] : Math.max(0, KINDS.indexOf(S.swirlKind));
    const hue = HUES[S.swirlHue === 'auto' ? AUTO_HUE[pi % 5] : S.swirlHue] || HUES.fire, l1 = warmOf(R.L1.slice(3, 6)), l2 = R.L2.slice(3, 6);
    gl.useProgram(prog); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, RW, RH);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);                       // the scene cannot be read while it is drawn into
    const f1 = (n, x) => gl.uniform1f(U(n), x), f3 = (n, a) => gl.uniform3f(U(n), a[0], a[1], a[2]);
    f1('AR', W / H); f1('uT', clock); f1('uSeed', S.seed % 97);
    gl.uniform3f(U('uL1'), R.L1[0] / H, R.L1[1] / H, R.L1[2] / H); gl.uniform4f(U('uL1c'), l1[0], l1[1], l1[2], R.L1[6]);
    gl.uniform3f(U('uL2'), R.L2[0] / H, R.L2[1] / H, R.L2[2] / H); gl.uniform4f(U('uL2c'), l2[0], l2[1], l2[2], R.L2[6]);
    f3('uAmb', pal.amb.map((x) => x / mv('shadow'))); f3('uTintS', pal.ts); f3('uTintL', pal.tl); f1('uSat', pal.sat * (M.sat || 1));
    f1('uHalo', R.halo || 0); f1('uTrans', k); gl.uniform1i(U('uKind'), kind); f3('uC1', hue[0]); f3('uC2', hue[1]); f3('uC3', hue[2]);
    gl.uniform2f(U('uSwC'), R.swc[0] / H, R.swc[1] / H); f1('uSwAmt', S.swirlAmt); f1('uLiquid', mv('liquid')); f1('uLevels', mv('levels')); f1('uKey', mv('key'));
    f1('uVeil', .02 * (Math.min(S.swirlAmt, 2) + Math.max(0, S.swirlAmt - 2) * .35)); f1('uBlow', S.blow);
    windTick(); gl.uniform4f(U('uWind'), WIND.p[0], WIND.p[1], WIND.v[0], WIND.v[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function wordsPass(tw, th, k, bent = false) {   // bent: the river page, already drawn into the words' texture by riverGPU
    if (view.width !== tw || view.height !== th) { view.width = tw; view.height = th; }
    if (bent) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, TX.RT); } else up(3, TX.T, cT);
    const mode = LETTERS.indexOf(S.letters), mip = mode === 1 || mode === 4;   // stamped and ember read the letters' smaller copies
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    if (mode === 3) { if (bent) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, TX.RI); } else up(5, TX.I, cI); }
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, TX.scene);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, TX.F);
    gl.useProgram(comp); gl.viewport(0, 0, tw, th);
    const pal = S.riverPalette || PAL[S.palette] || PAL.umber, l1 = warmOf(R.L1.slice(3, 6)), l2 = R.L2.slice(3, 6), a = pal.amb.map((x) => x / mv('shadow'));
    gl.uniform1f(UCo('AR'), W / H); gl.uniform1f(UCo('uDesert'), S.desert ? 1 : 0);
    gl.uniform3f(UCo('uL1'), R.L1[0] / H, R.L1[1] / H, R.L1[2] / H); gl.uniform4f(UCo('uL1c'), l1[0], l1[1], l1[2], R.L1[6]);
    gl.uniform3f(UCo('uL2'), R.L2[0] / H, R.L2[1] / H, R.L2[2] / H); gl.uniform4f(UCo('uL2c'), l2[0], l2[1], l2[2], R.L2[6]);
    gl.uniform3f(UCo('uAmb'), a[0], a[1], a[2]); gl.uniform4f(UCo('uMist'), R.mist[0], R.mist[1], R.mist[2], R.mistA);
    gl.uniform2f(UCo('uMistY'), ((R.horizon || Y0) + 18) / H, .11); gl.uniform2f(UCo('uTexel'), 1 / tw, 1 / th); gl.uniform2f(UCo('uScTexel'), 1 / RW, 1 / RH);
    gl.uniform1f(UCo('uLit'), clamp(S.lit, 0, 1)*(S.riverMix??1)); gl.uniform1f(UCo('uContrast'), S.contrast); gl.uniform1f(UCo('uDepth'), S.depth === 'among' ? 1 : 0);
    gl.uniform1f(UCo('uTrans'), k); gl.uniform1f(UCo('uRim'), Math.max(1.5, tw / 760));
    gl.uniform1f(UCo('uCouple'), S.couple); gl.uniform1f(UCo('uGust'), (gustNow() - .4) * S.react); gl.uniform4f(UCo('uWind'), WIND.p[0], WIND.p[1], WIND.v[0], WIND.v[1]);
    gl.uniform1f(UCo('uTex'), clamp(S.wordTex, 0, 1)); gl.uniform1f(UCo('uT'), clock); gl.uniform1f(UCo('uLiquid'), mv('liquid')); gl.uniform1f(UCo('uBoil'), mv('boil'));
    gl.uniform1f(UCo('uStep'), bseed % 997); gl.uniform1f(UCo('uLevels'), mv('levels')); gl.uniform1f(UCo('uSat'), pal.sat * (M.sat || 1));
    gl.uniform2f(UCo('uRes'), RW, RH); gl.uniform3f(UCo('uTintS'), pal.ts[0], pal.ts[1], pal.ts[2]); gl.uniform3f(UCo('uTintL'), pal.tl[0], pal.tl[1], pal.tl[2]);
    const ik = hex3(S.inkCol || '#1c0e0a');
    gl.uniform1i(UCo('uMode'), Math.max(0, mode)); gl.uniform3f(UCo('uInkC'), ik[0], ik[1], ik[2]); gl.uniform1f(UCo('uSeed'), (S.seed % 97) * 1.37); gl.uniform1f(UCo('uGrainAmt'), S.texDial); gl.uniform1f(UCo('uStampN'), Math.max(1, Math.round(5 / mv('pix'))));
    gl.uniform1f(UCo('uHot'), .55 + .9 * clamp(SUN.u * 1.2));             // ember: the later the hour, the more the words light the field
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ---------- cel letters: each letter the engine draws becomes a cel of the field. Its outline comes from the font file
     (glyphs.js, HarfBuzz), boils with the meadow (every point moved by a smooth noise that is drawn again at each of the scene's
     drawings), is filled with the letter's colour and inked with the scene's ink colour on a layer of its own, so the words
     pass can keep the line dark while it lifts the fill to its contrast floor. A variable font's other axes follow the field
     (AXES). Until a family's outlines have loaded, its letters are the browser's. ---------- */
  const AXES = {
    Workbench: (c) => ({ BLED: 70 * clamp(c.u * 1.15), SCAN: lerp(-53, 100, c.tex) * .6 }),     // the phosphor bleeds as night comes
    // the element's shape follows the flow, through the filled shapes only (2-3 squares, 6-8 rounder), not the hollow ones
    Handjet: (c) => ({ ELSH: c.flow < .5 ? lerp(2, 3, c.flow * 2) : lerp(6, 8, (c.flow - .5) * 2), ELGR: 1 + c.tex }),
    Doto: (c) => ({ ROND: 100 * (1 - c.tex) }),                                                  // round dots when clean, square when raw
  };
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const hh = (i, j) => hash(i * 7919 + j, 77);
    return lerp(lerp(hh(xi, yi), hh(xi + 1, yi), sx), lerp(hh(xi, yi + 1), hh(xi + 1, yi + 1), sx), sy);   // -1..1
  }
  /* a context's font as the browser writes it back ("italic bold 92px Fraunces", "92px \"Grenze Gotisch\"": 400 and normal are left out) */
  function fontOf(str) {
    const m = /^(.*?)([\d.]+)px(?:\s*\/\s*\S+)?\s+(.+)$/.exec(str || ''); if (!m) return null;
    let style = 'normal', weight = 400;
    for (const t of m[1].trim().split(/\s+/)) { if (t === 'italic' || t === 'oblique') style = 'italic'; else if (t === 'bold') weight = 700; else if (/^\d+$/.test(t)) weight = +t; }
    return { style, weight, size: +m[2], fam: m[3].split(',')[0].trim().replace(/^["']|["']$/g, '') };
  }
  function celText(text, x, y, target=gT, ink=gI) {
    const G = root.GLYPHS, f = fontOf(target.font);
    if (!G || !f || !text) return target.fillText(text, x, y);
    const { style, weight, size, fam } = f;
    const c = { u: SUN.u, tex: S.texDial, flow: S.flowDial, night: S.nightDial };
    const g = G.glyph(fam, weight, style, text, AXES[fam] ? AXES[fam](c) : null, size);
    if (!g) return target.fillText(text, x, y);
    const k = size / g.upem, w = target.measureText(text).width, al = target.textAlign;
    const x0 = x - (al === 'center' ? w / 2 : al === 'right' || al === 'end' ? w : 0) + (w - g.adv * k) / 2;
    const A = mv('boil') * size * .009, sc = 1 / (size * .3), z = bseed * 1.7, pth = new Path2D();
    const pt = (X, Y) => { const px = x0 + X * k, py = y - Y * k; return [px + A * vnoise(px * sc, py * sc + z), py + A * vnoise(px * sc + 31.7, py * sc - z)]; };
    for (const cm of g.cmds) {
      const op = cm[0];
      if (op === 'Z') { pth.closePath(); continue; }
      const q = []; for (let j = 1; j < cm.length; j += 2) q.push(...pt(cm[j], cm[j + 1]));
      if (op === 'M') pth.moveTo(q[0], q[1]); else if (op === 'L') pth.lineTo(q[0], q[1]);
      else if (op === 'Q') pth.quadraticCurveTo(q[0], q[1], q[2], q[3]); else if (op === 'C') pth.bezierCurveTo(q[0], q[1], q[2], q[3], q[4], q[5]);
    }
    target.fill(pth, 'nonzero');
    ink.setTransform(target.getTransform()); ink.globalAlpha = target.globalAlpha;
    ink.lineWidth = size * (.008 + .01 * mv('line')); ink.lineJoin = 'round'; ink.strokeStyle = '#fff'; ink.stroke(pth);
  }
  /* the context the engine draws the cel letters through: gT in every respect but fillText */
  function maskInk(fill,ink,path){
    ink.save();ink.setTransform(fill.getTransform());ink.clip(path,'evenodd');
    return ()=>ink.restore();
  }
  const CELX = new Proxy(gT, {
    get(o, k) { if(k==='riverInkMask')return path=>maskInk(gT,gI,path); if (k === 'fillText') return celText; const v = o[k]; return typeof v === 'function' ? v.bind(o) : v; },
    set(o, k, v) { o[k] = v; return true; } });

  /* any other canvas (the scrub's preview): the sky of that hour, flat, under the words */
  // Project the existing timed letter layer, preserving its type, animation
  // and colours. Screen coordinates in the water model use 540 units of height.
  // Temple's tmRib / tmWarp, using the same straight segments as the bank
  // polygons. Share one distance per pair of vertices. Walking each bank
  // independently would join different depths on the inside of a bend.
  function riverRibbon(rows,width,canopy=0,bounded=false) {
    const rail=[];
    // Original follows a single phrase inside the visible channel.
    if(bounded){
      // Split at viewport crossings before measuring. At water level both
      // banks can be far offscreen, which would flatten the visible letters.
      function add(l,r,y){
        const left=clamp(l,0,width),right=clamp(r,0,width);
        const prev=rail[rail.length-1];
        if(prev && y-prev.y<1e-7)return;
        // Limit foreshortening as a bank sweeps sideways across a shallow view.
        const arc=prev ? prev.arc+Math.min(1.3*(y-prev.y),.5*(Math.hypot(left-prev.left,y-prev.y)+
          Math.hypot(right-prev.right,y-prev.y))) : 0;
        rail.push({left,right,y,arc});
      }
      let prev;
      for(const {x,b,y} of rows){
        const left=x-b,right=x+b;
        if(prev){
          const cuts=[];
          for(const [a,z] of [[prev.left,left],[prev.right,right]]){
            for(const edge of [0,width]){
              const f=(edge-a)/(z-a);
              if(f>0 && f<1)cuts.push(f);
            }
          }
          for(const f of cuts.sort((a,b)=>a-b)){
            add(prev.left+(left-prev.left)*f,prev.right+(right-prev.right)*f,prev.y+(y-prev.y)*f);
          }
        }
        add(left,right,y);
        if(y>=540)break;
        prev={left,right,y};
      }
    }else{
      // Project in unbounded picture space. Canvas clipping is the last
      // operation. A bank leaving the viewport must not flatten the grid.
      for(const {x,b,y} of rows){
        const prev=rail[rail.length-1],left=x-b,right=x+b;
        if(prev && y-prev.y<1e-7)continue;
        const arc=prev?prev.arc+Math.hypot(x-(prev.left+prev.right)/2,y-prev.y):0;
        rail.push({left,right,y,arc});
        if(y>=540)break;
      }
    }
    // Forward projection for word bounds, inverse projection for scanlines.
    function at(key,value){
      let lo=1,hi=rail.length-1;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(rail[mid][key]<value)lo=mid+1;else hi=mid;
      }
      const a=rail[lo-1],b=rail[lo],f=(value-a[key])/(b[key]-a[key]);
      const lerp=k=>a[k]+f*(b[k]-a[k]);
      const left=lerp('left'),right=lerp('right');
      return {y:lerp('y'),arc:lerp('arc'),x:(left+right)/2,width:right-left};
    }
    // Clip distant, occluded bends against the projected tree line.
    // Preserve the original depth origin so the words do not jump when a
    // bend passes behind a crown. The ground polygon remains the outer limit.
    const origin=Math.max(0,rail[0].y);
    let start=origin;
    if(canopy>0){
      for(const {y,trees} of rows){
        if(y<=start)continue;
        for(const {X,top,size,side,j} of trees){
          if(j>2 || top>=y || top>=540)continue;
          for(let i=rail.length-1;i>=0;i--){
            const p=rail[i];
            if(p.y<origin || p.y<top-size*.6)break;
            if(p.y>=y || p.y>540 || p.y>=origin+(540-origin)*.32)continue;
            const extent=size*Math.max(.135,.9-Math.abs(top-p.y)/size);
            const edge=side<0?'left':'right',limit=X-side*extent;
            if(side*(p[edge]-limit)>0){
              const depth=(p.y-origin)/(540-origin);
              const taper=clamp((.32-depth)/.16);
              const delta=(limit-p[edge])*Math.min(1,canopy*2)*taper;
              const room=(p.right-p.left)*(depth<.16?1:.26);
              p[edge]+=clamp(delta,-room,room);
            }
            if(p.right-p.left<1)start=Math.max(start,p.y);
          }
        }
      }
      // A foreground occluder can close the distant reach. Never let it
      // erase the part used for reading, even on a very narrow canvas.
      const cap=origin+(540-origin)*.16;
      const visible=rail.find(p=>p.y>start && p.right-p.left>=1 && p.y<=cap);
      start=start>origin ? (visible?.y??cap) : origin;
    }
    const ys=[start,...rail.filter(p=>p.y>start&&p.y<540).map(p=>p.y),540];
    if(canopy>0){
      // Rewalk the clipped pairs so a frozen path retains the same metric.
      const clipped=ys.map(y=>{
        const b=at('y',y);
        return {x:b.x,y,b:b.width/2};
      });
      const visible=riverRibbon(clipped,width,0,bounded);
      visible.origin=origin;
      return visible;
    }
    return {width,ys,origin,bounded,row:y=>at('y',y),along:arc=>at('arc',arc)};
  }
  // Snapshot the clipped cross sections in normalized picture coordinates.
  // t stays attached to the original section, even after a fold in screen y.
  function freezeRiver(r,view){
    const base=r.ys.map(y=>{
      const b=r.row(y);
      return [y/540,(b.x-b.width/2)/r.width,(b.x+b.width/2)/r.width];
    });
    return {view,base,origin:r.origin,curve:true,link:false,knots:Array.from({length:7},(_,i)=>[i/6,0,0,0,0])};
  }
  function riverMesh(r,path){
    if(path){
      const w=r.width;
      r=riverRibbon(path.base.map(([y,l,h])=>({y:y*540,x:(l+h)*w/2,b:(h-l)*w/2})),w,0,r.bounded);
    }
    const start=r.ys[0],span=540-start,K=path?.knots;
    const edited=K?.some(k=>k.slice(1).some(Boolean));
    // Nonuniform Catmull-Rom interpolation of handle offsets, retaining
    // every original bank corner, including those between handles.
    function offset(t){
      let i=1;
      while(i<K.length-1 && K[i][0]<t)i++;
      const a=K[i-1],b=K[i],p=K[i-2]||a,q=K[i+1]||b,d=b[0]-a[0],f=clamp((t-a[0])/d);
      function component(j){
        if(!path.curve)return a[j]+f*(b[j]-a[j]);
        const m=d*(b[j]-p[j])/(b[0]-p[0]),n=d*(q[j]-a[j])/(q[0]-a[0]);
        return a[j]+f*(m+f*(3*(b[j]-a[j])-2*m-n+f*(2*(a[j]-b[j])+m+n)));
      }
      return [t,component(1),component(2),component(3),component(4)];
    }
    function edge(t){
      const y=start+span*t;
      // Cross sections turn with the course of the river. Sample both
      // rails at the resulting depths to keep their ends on the banks.
      const slope=(r.row(y+24).x-r.row(y-24).x)/48;
      const tilt=r.bounded?0:span*.036*Math.sin(Math.PI*t)*Math.atan(slope);
      const a=r.row(y+tilt),b=r.row(y-tilt);
      const l=a.x-a.width/2,h=b.x+b.width/2;
      if(!edited)return [l,y+tilt,h,y-tilt];
      const [,dx,dy,ex,ey]=offset(t);
      return [l+dx*r.width,y+tilt+dy*540,h+ex*r.width,y-tilt+ey*540];
    }
    const levels=r.ys.map(y=>(y-start)/span);
    for(let i=1;i<80;i++)levels.push(i/80);
    levels.sort((a,b)=>a-b);
    if(edited){
      for(let i=1;i<K.length;i++)for(let k=0;k<12;k++)levels.push(K[i-1][0]+(K[i][0]-K[i-1][0])*k/12);
      levels.sort((a,b)=>a-b);
    }
    return {r,path,edge,offset,levels,edited,start,span};
  }
  function bindRiver(water,P,live){
    const path=live && SUN.riverDraft || P.sunRiverPath;
    if(!water.mesh || water.mesh.path!==path)water.mesh=riverMesh(water.ribbon(),path);
    if(live && SUN.riverFrame!==water){
      SUN.riverFrame=water;
      SUN.onRiver?.();
    }
    return water.mesh;
  }

  // Independent guide canvas in Studio. The encoder never sees these strokes.
  function drawRiverGrid(canvas,mesh,edit,grid,fraction=.76){
    const {edge,levels,r,path}=mesh,c=canvas.getContext('2d'),k=canvas.width/r.width;
    const unit=Math.min(2,canvas.width/(canvas.clientWidth||canvas.width))/k;
    c.setTransform(k,0,0,canvas.height/540,0,0);
    c.clearRect(0,0,r.width,540);
    if(!grid)return;
    const pairs=levels.map(edge);
    function thread(u,reverse=false){
      for(let i=0;i<pairs.length;i++){
        const [x,y,X,Y]=pairs[reverse?pairs.length-1-i:i];
        c.lineTo(x+(X-x)*u,y+(Y-y)*u);
      }
    }
    c.beginPath();thread(0);thread(1,true);c.closePath();
    c.fillStyle='rgba(255,182,74,.035)';c.fill();
    c.lineWidth=2.3*unit;c.strokeStyle='rgba(20,16,10,.48)';c.stroke();
    c.lineWidth=1.25*unit;c.strokeStyle='#ffb34b';c.stroke();
    if(grid){
      c.lineWidth=1*unit;c.strokeStyle='rgba(255,245,223,.52)';
      const margin=(1-fraction)/2;
      c.strokeStyle='#ffd180';
      for(const u of [margin,1-margin]){c.beginPath();thread(u);c.stroke()}
      c.strokeStyle='rgba(255,245,223,.52)';
      for(const u of [.5-fraction/4,.5,.5+fraction/4]){c.beginPath();thread(u);c.stroke()}
      c.beginPath();
      for(let i=1;i<18;i++){const [x,y,X,Y]=edge(i/(54-2*i));c.moveTo(x,y);c.lineTo(X,Y)}
      c.stroke();
    }
    if(edit && path){
      for(const [t] of path.knots){
        const p=edge(t);
        c.beginPath();c.moveTo(...p.slice(0,2));c.lineTo(...p.slice(2));c.strokeStyle='#ffc674aa';c.stroke();
        for(const j of [0,2]){
          const size=10*unit,px=clamp(p[j],0,r.width);
          c.fillStyle='#191817';c.strokeStyle='#ffbe5e';c.lineWidth=2*unit;
          c.fillRect(px-size/2,p[j+1]-size/2,size,size);
          c.strokeRect(px-size/2,p[j+1]-size/2,size,size);
        }
      }
    }
  }
  /* ---------- the river page (follow, reverse, left to right) ----------
     Four parts. riverScrollAt: where the page stands, from the voice. pageFrame: which lines are in sight and where each lies on
     the water. lineStore: every line typeset once and kept while it rests (engine.js riverRest), drawn again only while its
     letters move. Then the bending: riverGPU draws each kept line as a mesh between the banks in the WebGL layer, and
     projectPage does the same with canvas strips where there is no WebGL (the scrub's preview, a browser without it). */
  // The page moves one line per spoken line. Straight segments between the lines' starts change speed at every line, by the
  // ratio of two lines' lengths. The scroll is that same function averaged over RIVER_EASE seconds each side of now, so the
  // speed is continuous and a short line among long ones no longer rushes. It stays a function of the time alone: a seek, a
  // cut or a render lands on the same picture, and nothing accumulates.
  const RIVER_EASE=1.2;
  function riverKnots(scene){
    const page=scene.riverPage;
    if(page.knots)return page.knots;
    const L=page.lines,n=L.length,T=L.map(l=>videoTime(scene,l.start));
    for(let i=1;i<n;i++)if(T[i]<T[i-1])T[i]=T[i-1];
    const tail=Math.max(.1,videoTime(scene,L[n-1].end)-T[n-1]),head=n>1?Math.max(.1,T[1]-T[0]):tail;
    const area=[0];
    for(let i=1;i<n;i++)area[i]=area[i-1]+(T[i]-T[i-1])*(i-.5);
    return page.knots={T,area,head,tail,n};
  }
  // The straight-segment scroll (lines, as a fraction) and its integral from the first line's start.
  function riverSeg(K,t){
    const {T,n}=K;
    if(t<T[0])return [-1,(t-T[0])/K.head];
    if(t>=T[n-1])return [n-1,(t-T[n-1])/K.tail];
    let lo=0,hi=n-1;
    while(hi-lo>1){const m=(lo+hi)>>1;if(T[m]<=t)lo=m;else hi=m}
    return [lo,(t-T[lo])/(T[hi]-T[lo])];
  }
  function riverLinear(K,t){const [i,f]=riverSeg(K,t);return Math.max(0,i)+f}
  function riverArea(K,t){
    const {T,area,n}=K,[i,f]=riverSeg(K,t);
    if(i<0)return (t-T[0])*f/2;
    if(i===n-1)return area[i]+(t-T[i])*(i+f/2);
    return area[i]+(t-T[i])*(i+f/2);
  }
  function riverScrollAt(scene,now){
    const K=riverKnots(scene),w=RIVER_EASE;
    return (riverArea(K,now+w)-riverArea(K,now-w))/(2*w);
  }
  // For the tests and tests/bench_river.py: how even the scroll is over the whole recording, before (straight segments) and
  // now. jump: the largest ratio between the speeds at two moments a tenth of a second apart. off: the furthest the page
  // stands from the straight-segment position, in lines.
  function riverScroll(scene){
    if(!scene.riverPage || !scene.riverPage.lines.length)return null;
    const K=riverKnots(scene),h=1/60,a=K.T[0],b=K.T[K.n-1],out={lines:K.n,ease:RIVER_EASE,off:0};
    for(const [name,at] of [['before',t=>riverLinear(K,t)],['now',t=>riverScrollAt(scene,t)]]){
      let jump=1,back=0;const ratios=[];
      for(let t=a;t<b-.1;t+=h){
        const v=(at(t+h)-at(t))/h,u=(at(t+.1+h)-at(t+.1))/h;
        if(v<-1e-9)back++;
        if(v>1e-6 && u>1e-6){const r=Math.max(v/u,u/v);ratios.push(r);jump=Math.max(jump,r)}
      }
      ratios.sort((x,y)=>x-y);
      out[name]={jump:+jump.toFixed(2),p90:+(ratios[Math.floor(ratios.length*.9)]||1).toFixed(3),back};
    }
    for(let t=a;t<b;t+=h)out.off=Math.max(out.off,Math.abs(riverScrollAt(scene,t)-riverLinear(K,t)));
    out.off=+out.off.toFixed(2);
    return out;
  }

  const riverCopy = mkc(), riverType = mkc();
  const plainCache={canvas:mkc()};
  // The cel letters' context for one kept line: its fill context in every respect but fillText.
  function celContext(fill,ink){
    const bound=new Map();
    return new Proxy(fill,{
      get(o,k){
        if(k==='riverInkMask')return path=>maskInk(fill,ink,path);
        if(k==='fillText')return (text,x,y)=>celText(text,x,y,fill,ink);
        const v=o[k];
        if(typeof v!=='function')return v;
        let f=bound.get(k);
        if(!f)bound.set(k,f=v.bind(o));
        return f;
      },
      set(o,k,v){o[k]=v;return true}
    });
  }
  // Typeset lines, one small canvas each (and one for the cel ink), kept while the line is in sight. A line at rest is drawn
  // once; its key names everything its picture depends on. A line whose letters are moving has no key and is drawn again
  // for every picture. The cel letters boil with the ground, so their key carries the ground's drawing count. Because a
  // kept line is exactly what drawing it again would give, a render repeats with or without the store.
  const RIVER={gpu:false,ground:false,lines:0,typeset:0,kept:0,pictures:0,ms:0};   // ms: typesetting and bending in the last picture
  function lineStore(withGL){
    const held=new Map(),spare=[];let stamp=0;
    function make(){
      const fill=mkc(),e={fill,gf:fill.getContext('2d'),ink:null,gi:null,cel:null,key:'',local:[],stamp:0,tf:null,ti:null,fresh:false};
      return e;
    }
    function drop(e){
      if(withGL && gl){if(e.tf)gl.deleteTexture(e.tf);if(e.ti)gl.deleteTexture(e.ti)}
      e.fill.width=e.fill.height=0;if(e.ink)e.ink.width=e.ink.height=0;
    }
    return {
      begin(){stamp++},
      // The line's entry, typeset now if it is new, moving, or no longer what was kept. null: nothing of it shows.
      line(F,item,scene,t,cel){
        const rest=root.VC.riverRest(scene,item.L),tv=root.VC.outTime?root.VC.outTime(t,rest.cuts):t;
        const state=t<rest.pre?'pre':tv>=rest.gone?'gone':t>=rest.post && tv<rest.exit?'post':'';
        if(state==='gone' || (state==='pre' && !F.preview))return null;
        let e=held.get(item.L);
        if(!e){e=spare.pop()||make();e.key='';held.set(item.L,e)}
        e.stamp=stamp;
        const key=state && [state,F.tw,F.th,item.fit,item.offset,F.preview,cel?'c'+bseed:''].join('|');
        if(key && key===e.key){RIVER.kept++;return e.local.length?e:null}
        const {tw,th,ratio,baseline}=F;
        if(cel && !e.ink){e.ink=mkc();e.gi=e.ink.getContext('2d');e.cel=celContext(e.gf,e.gi)}
        for(const c of cel?[e.fill,e.ink]:[e.fill])if(c.width!==tw||c.height!==th){c.width=tw;c.height=th}
        for(const g of cel?[e.gf,e.gi]:[e.gf]){
          g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,tw,th);
          g.setTransform(ratio*item.fit,0,0,ratio,(item.offset-item.origin*item.fit)*ratio,baseline);
        }
        e.local=[];e.key=key||'';e.fresh=true;e.hasInk=cel;RIVER.typeset++;
        root.VC.riverLine(cel?e.cel:e.gf,scene,item.L,t,F.preview,e.local);
        return e.local.length?e:null;
      },
      end(){
        for(const [row,e] of held)if(e.stamp!==stamp){
          held.delete(row);
          if(spare.length<6)spare.push(e);else drop(e);
        }
      },
      size:()=>held.size,
      // For the tests: every kept line in sight typeset afresh and compared with what was kept. [lines compared, lines that differ]
      check(F,scene,t,cel){
        const probe=make(),{tw,th,ratio,baseline}=F;let seen=0,wrong=0;
        probe.fill.width=tw;probe.fill.height=th;
        for(const item of F.rows){
          const e=held.get(item.L);
          if(!e || !e.key || e.hasInk)continue;
          probe.gf.setTransform(1,0,0,1,0,0);probe.gf.clearRect(0,0,tw,th);
          probe.gf.setTransform(ratio*item.fit,0,0,ratio,(item.offset-item.origin*item.fit)*ratio,baseline);
          root.VC.riverLine(probe.gf,scene,item.L,t,F.preview,[]);
          const a=e.gf.getImageData(0,0,tw,th).data,b=probe.gf.getImageData(0,0,tw,th).data;
          let same=a.length===b.length;
          for(let i=0;same && i<a.length;i++)same=a[i]===b[i];
          seen++;if(!same)wrong++;
        }
        return [seen,wrong];
      },
    };
  }
  const lines2D=lineStore(false),linesGL=lineStore(true);
  // Which lines are in sight at t and where each lies: a line's depth d runs along the water, the perspective divide turns
  // it into a position v between the far end of the reach (0) and the near edge (1). cw, ch: the size of the target.
  function pageFrame(scene,t,water,cw,ch){
    const {P,riverPage:{lines,measure}}=scene;
    const mesh=water.mesh,scale=ch/540;
    const mode=P.sunRiverMotion||'follow',speed=clamp(dialAt(scene,'sunRiverSpeed',t),-3,3);
    const classic=mode==='classic'||speed===0,reverse=(mode==='reverse')!==(speed<0);
    const ahead=P.sunRiverRead!=='spoken',mix=clamp(S.riverMix??P.sunRiverMaterial??.68);
    const alpha=1-mix*(1-water.opacity);
    if(!lines.length || !alpha)return null;
    const k=root.VC.findLast(lines,t,'start'),current=Math.max(0,k),row=lines[current];
    const at=i=>videoTime(scene,lines[i].start);
    const now=videoTime(scene,t);
    // The voice stays the reference, including at cuts. No accumulated offsets after seeking.
    const scroll=classic?current:riverScrollAt(scene,now);
    // Scale travel in page depths per spoken line.
    const natural=scene.pitchLH/measure*3.35;
    const pitch=natural*(classic?1:Math.abs(speed));
    const fraction=clamp(P.width??.76,.01,1);
    const align=P.snap||((P.placement==='editorial'||P.placement==='ticker')?'left':P.align);
    // A point moves linearly in water depth. The perspective divide applies
    // to each slice of each letter, including the portion outside the frame.
    const focus=reverse?(ahead?.6:.85):(ahead?.61:.32);
    const depth=y=>1/(.09+.91*y);
    const surface=d=>(1/d-.09)/.91;
    const dir=reverse?-1:1;
    const center=depth(focus)+(reverse?-1:1)*(pitch-natural)*.5;
    const group=P.placement==='page'?Math.max(1,scene.maxLines):row.count;
    const lineStep=classic?Math.min(pitch,1.85/group):Math.min(natural,pitch);
    // The river grid dial (sunRiverBend): 1 is the full mapping onto the water, 0 a flat page, and between them every
    // point lies that share of the way from the one to the other. The flat page is the water's mapping made straight
    // about the reading position: as wide as the text's ribbon there, upright, its lines evenly spaced and in their true
    // proportions. A flat page reaches below the near edge of the water (depth under 1), so the lines in sight do too.
    const bend=clamp(S.riverBend??1);
    const anchor=classic?Math.max(1+group*lineStep/2,depth(P.position??.57)):depth(focus);
    const [fa,fb,fc,fe]=mesh.edge(clamp(surface(anchor)));
    const flatW=Math.max(1,Math.hypot(fc-fa,fe-fb)*fraction),flatX=(fa+fc)/2,flatY=(fb+fe)/2;
    const flatK=flatW*scene.pitchLH/measure/lineStep;
    const near=bend<1?Math.min(1,anchor-(560-flatY)/flatK):1;
    const first=classic?(P.placement==='page'?Math.floor(current/group)*group:current-row.index)
      :Math.max(0,Math.floor(scroll+(reverse?center-depth(0):near-center)/pitch)-1);
    const last=classic?Math.min(lines.length,first+group)
      :Math.min(lines.length,first+98,Math.ceil(scroll+(reverse?center-near:depth(0)-center)/pitch)+2);
    let drift=0;
    if(classic && speed){
      const end=last<lines.length ? at(last) : videoTime(scene,lines[last-1].end);
      drift=speed*(clamp((now-at(first))/Math.max(.1,end-at(first)))-.5)*lineStep;
    }
    const lineDepth=i=>classic ? Math.max(1+group*lineStep/2,depth(P.position??.57))+
      ((group-1)/2-(i-first))*lineStep-drift : center+dir*(i-scroll)*pitch;
    const ratio=Math.min(1.4,Math.max(.5,cw/measure));
    const tw=Math.ceil(measure*ratio),th=Math.ceil(scene.pitchLH*1.55*ratio),baseline=th*.71;
    const rows=[];
    for(let i=first;i<last;i++){
      const L=lines[i],d=lineDepth(i);
      if(!L || (!ahead && t<L.start) || d+lineStep<near || d-lineStep>depth(0))continue;
      // The line's own stretch of depth, far end first, cut at the far end of the reach and the near edge.
      const far=Math.min(depth(0),d+.8*lineStep),close=Math.max(near,d-.8*lineStep);
      if(far<=close)continue;
      if(bend===1 && (clamp(surface(close))-clamp(surface(far)))*mesh.span*scale<.55)continue;
      const origin=L.line.words[0].x,length=L.line.width;
      const fit=Math.min(1,measure/length);
      const offset=(measure-length*fit)*(align==='left'?0:align==='right'?1:.5);
      rows.push({L,d,far,close,origin,fit,offset});
    }
    // The text's cross section at v: its left end, and the vector to its right end, in 540 units of height.
    function cross(v,reflection){
      const [a,b,c,e]=mesh.edge(v),y=mesh.start+mesh.span*v;
      const drift=mix*((water.rain||0)*.86*Math.sin(y*1.16-12*(water.weatherTime||0))+(.85+water.glass)*Math.sin(y*.48+water.flow*1.4)+.7*Math.sin(y*.19-water.flow)
        +(reflection?3*Math.sin(y*.76+water.flow*2):0));
      const dx=(c-a)*fraction,dy=(e-b)*fraction;
      return [(a+c-dx)/2+drift,(b+e-dy)/2,dx,dy];
    }
    // The same at a depth, with the river grid dial applied. Past the near edge the water's mapping runs straight on.
    function section(at,reflection){
      const R=cross(Math.max(0,surface(Math.max(1,at))),reflection);
      if(at<1)R[1]+=(1-at)*mesh.span/.91;
      if(bend===1)return R;
      const F=[flatX-flatW/2,flatY+(anchor-at)*flatK,flatW,0];
      return F.map((f,i)=>f+(R[i]-f)*bend);
    }
    return {rows,section,mesh,scale,mix,alpha,water,near,far:depth(0),bend,lineStep,measure,ratio,tw,th,baseline,
      preview:ahead?.58:0,pitch:scene.pitchLH,mirror:mix && water.mirror ? alpha*mix*water.mirror*.42*bend : 0};
  }
  // The words' boxes on the water, in the scene's own units, for hover and coupling.
  function pageBoxes(F,item,local,boxes,scene){
    const {section,lineStep,measure,mesh}=F,{d,origin,fit,offset}=item,H=scene.H;
    for(const b of local){
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
      for(let p=0;p<=6;p++){
        const [x,y,dx,dy]=section(clamp(d-lineStep*((b.y+p*b.h/6)/scene.pitchLH+.325),F.near,F.far),false);
        for(const pos of [b.x,b.x+b.w]){
          const u=(offset+(pos-origin)*fit)/measure;
          x0=Math.min(x0,x+u*dx);x1=Math.max(x1,x+u*dx);
          y0=Math.min(y0,y+u*dy);y1=Math.max(y1,y+u*dy);
        }
      }
      if(x1>0&&x0<mesh.r.width&&y1>0&&y0<540&&y1>y0)
        boxes.push({...b,x:x0*H/540,y:y0*H/540,w:(x1-x0)*H/540,h:(y1-y0)*H/540});
    }
  }
  /* The bending on canvas, where there is no WebGL: each kept line copied a pixel row at a time between the banks. */
  function projectPage(ctx,scene,t,water,ink=null){
    const boxes=[],F=pageFrame(scene,t,water,ctx.canvas.width,ctx.canvas.height);
    RIVER.gpu=false;RIVER.typeset=RIVER.kept=0;RIVER.lines=0;RIVER.pictures++;
    if(!F)return boxes;
    const {section,scale,mix,alpha,lineStep,ratio,tw,th,baseline}=F;
    for(const g of ink?[ctx,ink]:[ctx]){
      g.save();g.setTransform(1,0,0,1,0,0);
    }
    lines2D.begin();
    for(const item of F.rows){
      const e=lines2D.line(F,item,scene,t,!!ink);
      if(!e)continue;
      RIVER.lines++;
      pageBoxes(F,item,e.local,boxes,scene);
      const {d,far,close}=item;
      // Map adjacent source strips to affine patches between the two banks.
      // Their local basis includes shear, rotation and the perspective scale.
      const sample=at=>baseline+((d-at)/lineStep-.325)*scene.pitchLH*ratio;
      const height=s=>s[1]+s[3]/2;
      const steps=clamp(Math.ceil(Math.abs(height(section(close,false))-height(section(far,false)))*scale),1,4000);
      function paint(reflection){
        let prev=section(far,reflection),sy=sample(far);
        for(let n=1;n<=steps;n++){
          const v=far+(close-far)*n/steps,next=section(v,reflection),end=sample(v);
          const [x,y,u,w]=prev,dx=next[0]-x+(next[2]-u)/2,dy=next[1]-y+(next[3]-w)/2;
          const source=reflection?baseline*2+.22*scene.pitchLH*ratio-end:sy;
          const size=end-sy;
          if(size>0 && source<th && source+size>0 && (!reflection||sy>baseline+.11*scene.pitchLH*ratio)){
            const opacity=reflection?F.mirror*clamp(1-(sy-baseline)/(th-baseline)):alpha;
            const blit=(g,canvas)=>{
              g.setTransform(u*scale/tw,w*scale/tw,dx*scale,dy*scale,x*scale,y*scale);
              g.globalAlpha=opacity;
              g.drawImage(canvas,0,source,tw,size,0,0,tw,1.04);
            };
            blit(ctx,e.fill);
            if(ink&&!reflection)blit(ink,e.ink);
          }
          prev=next;sy=end;
        }
      }
      if(F.mirror)paint(true);
      paint(false);
    }
    lines2D.end();
    for(const g of ink?[ctx,ink]:[ctx]){
      if(mix*F.bend && water.wake){g.setTransform(scale,0,0,scale,0,0);refractWater(g,water.wake,mix*F.bend)}
      g.restore();
    }
    return boxes;
  }
  /* The bending in the WebGL layer. Each kept line is a texture; its ribbon is a mesh whose rows are cross sections of the
     water about one unit (of 540) apart, so the banks' corners and the water's waves bend it as the strips did. Each
     point carries its depth along the water, from which a pixel finds its row of the line; the reflection is the same mesh reading the line
     upside down, and a pointer's wake moves the mesh's points. The result is the words' texture for the lighting pass,
     with no canvas read back or uploaded whole. */
  const RVS=`#version 300 es
in vec2 p; in vec2 q; uniform vec2 uSize; out vec2 uv;
void main(){ uv=q; gl_Position=vec4(p/uSize*2.-1.,0.,1.); }`;
  const RFS=`#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uLine; uniform float uD,uStep,uBase,uPitch,uAlpha,uReflect;
void main(){
  float sy=uBase+((uD-uv.y)/uStep-.325)*uPitch, a=uAlpha;   // uv.y: the depth along the water
  if(uReflect>.5){
    if(sy<=uBase+.11*uPitch)discard;
    a*=clamp(1.-(sy-uBase)/(1.-uBase),0.,1.);
    sy=2.*uBase+.22*uPitch-sy;
  }
  if(sy<0.||sy>1.)discard;
  o=texture(uLine,vec2(uv.x,sy))*a;
}`;
  let rprog=null,rvao=null,rvbo=null,ribo=null,rfb=null,rfbI=null,RU={},rsize='',raniso=null;
  let rverts=new Float32Array(1<<14),rindex=new Uint32Array(1<<14);
  function riverInit(){
    if(rprog!==null)return !!rprog;
    const sh=(type,src)=>{const x=gl.createShader(type);gl.shaderSource(x,src);gl.compileShader(x);
      if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(x));return x};
    const pr=gl.createProgram();
    gl.attachShader(pr,sh(gl.VERTEX_SHADER,RVS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,RFS));gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){console.error(gl.getProgramInfoLog(pr));rprog=false;return false}
    rprog=pr;
    for(const n of ['uSize','uLine','uD','uStep','uBase','uPitch','uAlpha','uReflect'])RU[n]=gl.getUniformLocation(pr,n);
    rvao=gl.createVertexArray();gl.bindVertexArray(rvao);
    rvbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,rvbo);
    const lp=gl.getAttribLocation(pr,'p'),lq=gl.getAttribLocation(pr,'q');
    gl.enableVertexAttribArray(lp);gl.vertexAttribPointer(lp,2,gl.FLOAT,false,16,0);
    gl.enableVertexAttribArray(lq);gl.vertexAttribPointer(lq,2,gl.FLOAT,false,16,8);
    ribo=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ribo);
    gl.bindVertexArray(null);
    const target=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      for(const [k,x] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,x);
      return t};
    TX.RT=target();TX.RI=target();
    rfb=gl.createFramebuffer();rfbI=gl.createFramebuffer();
    raniso=gl.getExtension('EXT_texture_filter_anisotropic');
    return true;
  }
  function lineTexture(e,which,canvas){
    let t=e[which];
    gl.activeTexture(gl.TEXTURE6);
    if(!t){
      t=e[which]=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      for(const [k,x] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,x);
      // Far lines are squeezed much more along the water than across it.
      if(raniso)gl.texParameterf(gl.TEXTURE_2D,raniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(raniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    }else gl.bindTexture(gl.TEXTURE_2D,t);
    if(canvas){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);gl.generateMipmap(gl.TEXTURE_2D)}
  }
  // A pointer's wake at a point of the picture (540 units): how far the water carries what lies there.
  function wakeAt(wake,x,y,amount){
    const {left,top,span,cols,field}=wake,gx=(x-left)/span,gy=(y-top)/span;
    const i=Math.floor(gx),j=Math.floor(gy),k=2*(j*cols+i),m=k+2*cols;
    if(gx<0 || gy<0 || i>=cols-1 || m+3>=field.length)return [0,0];
    const u=gx-i,v=gy-j;
    return [amount*((1-v)*((1-u)*field[k]+u*field[k+2])+v*((1-u)*field[m]+u*field[m+2])),
      amount*((1-v)*((1-u)*field[k+1]+u*field[k+3])+v*((1-u)*field[m+1]+u*field[m+3]))];
  }
  function riverGPU(scene,t,water,tw,th,cel){
    const boxes=[],F=pageFrame(scene,t,water,tw,th);
    RIVER.gpu=true;RIVER.typeset=RIVER.kept=0;RIVER.lines=0;RIVER.pictures++;
    const size=tw+'x'+th;
    if(rsize!==size){
      rsize=size;
      for(const [fbo,tex] of [[rfb,TX.RT],[rfbI,TX.RI]]){
        gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,tw,th,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      }
    }
    // The targets cannot be read while they are drawn into.
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,null);
    gl.viewport(0,0,tw,th);gl.clearColor(0,0,0,0);
    for(const fbo of cel?[rfbI,rfb]:[rfb]){gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.clear(gl.COLOR_BUFFER_BIT)}
    const done=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,null);return boxes};
    if(!F)return done();
    const {section,mix,water:{wake}}=F,stirred=wake?mix*F.bend:0,cols=stirred?16:1;
    // Typeset what needs it, then lay every line's two meshes (reflection, text) into one buffer.
    linesGL.begin();
    const draws=[];let nv=0,ni=0;
    function grid(item,reflection){
      const a=section(item.far,false),z=section(item.close,false);
      const rows=clamp(Math.ceil(Math.abs(z[1]+z[3]/2-a[1]-a[3]/2)),2,240);
      const count=(rows+1)*(cols+1),tris=rows*cols*6;
      if((nv+count)*4>rverts.length){const big=new Float32Array(Math.max(rverts.length*2,(nv+count)*4));big.set(rverts);rverts=big}
      if(ni+tris>rindex.length){const big=new Uint32Array(Math.max(rindex.length*2,ni+tris));big.set(rindex);rindex=big}
      const base=nv,first=ni;
      for(let j=0;j<=rows;j++){
        const v=item.far+(item.close-item.far)*j/rows,[x,y,dx,dy]=section(v,reflection);
        for(let c=0;c<=cols;c++){
          const u=c/cols;let px=x+u*dx,py=y+u*dy;
          if(cols>1){const [wx,wy]=wakeAt(wake,px,py,stirred);px+=wx;py+=wy}
          rverts.set([px,py,u,v],nv*4);nv++;
        }
      }
      for(let j=0;j<rows;j++)for(let c=0;c<cols;c++){
        const a=base+j*(cols+1)+c,b=a+cols+1;
        rindex.set([a,a+1,b,a+1,b+1,b],ni);ni+=6;
      }
      return [first,tris];
    }
    for(const item of F.rows){
      const e=linesGL.line(F,item,scene,t,cel);
      if(!e)continue;
      RIVER.lines++;
      pageBoxes(F,item,e.local,boxes,scene);
      if(e.fresh){lineTexture(e,'tf',e.fill);if(e.hasInk)lineTexture(e,'ti',e.ink);e.fresh=false}
      draws.push({e,item,mirror:F.mirror?grid(item,true):null,text:grid(item,false)});
    }
    linesGL.end();
    if(!draws.length)return done();
    gl.useProgram(rprog);gl.bindVertexArray(rvao);
    gl.bindBuffer(gl.ARRAY_BUFFER,rvbo);gl.bufferData(gl.ARRAY_BUFFER,rverts.subarray(0,nv*4),gl.DYNAMIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,rindex.subarray(0,ni),gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(RU.uSize,tw*540/th,540);gl.uniform1i(RU.uLine,6);
    gl.uniform1f(RU.uStep,F.lineStep);gl.uniform1f(RU.uBase,F.baseline/F.th);gl.uniform1f(RU.uPitch,F.pitch*F.ratio/F.th);
    gl.activeTexture(gl.TEXTURE6);
    const pass=(range,d,alpha,reflect)=>{
      gl.uniform1f(RU.uD,d);gl.uniform1f(RU.uAlpha,alpha);gl.uniform1f(RU.uReflect,reflect);
      gl.drawElements(gl.TRIANGLES,range[1],gl.UNSIGNED_INT,range[0]*4);
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER,rfb);
    for(const {e,item,mirror,text} of draws){
      gl.bindTexture(gl.TEXTURE_2D,e.tf);
      if(mirror)pass(mirror,item.d,F.mirror,1);
      pass(text,item.d,F.alpha,0);
    }
    if(cel){
      gl.bindFramebuffer(gl.FRAMEBUFFER,rfbI);
      for(const {e,item,text} of draws)if(e.ti){gl.bindTexture(gl.TEXTURE_2D,e.ti);pass(text,item.d,F.alpha,0)}
    }
    gl.disable(gl.BLEND);gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,null);
    return done();
  }
  function floatText(ctx, scene, t, boxes, water, inkPass=false) {
    if (!water || !boxes || !boxes.length) return boxes;
    const {width:tw,height:th}=ctx.canvas, pixel=th/540, {W:sw,H:sh}=scene;
    const {flow,wake,mirror,opacity,glass}=water;
    const mesh=water.mesh||bindRiver(water,scene.P||{},false);
    const view=mesh.path?.view??water.view;
    const phrases=scene.phrases||[], phrase=phrases[root.VC.findLast(phrases,t,'on')];
    const valid=phrase && t<=phrase.off && !scene.vv && !scene.runs;
    const bounds=valid?{x0:phrase.x0,x1:phrase.x1,y0:phrase.top,y1:phrase.bottom}:scene.land;
    if(!bounds)return boxes;
    // The ribbon only samples the band containing the active phrase.
    // Reuse a bucketed scratch texture so every strip avoids a full-frame
    // snapshot, especially on software canvases and tall mobile layouts.
    const pad=(scene.S||sh*.06)*.4;
    const yMin=Math.min(bounds.y0,...boxes.map(b=>b.y))-pad;
    const yMax=Math.max(bounds.y1,...boxes.map(b=>b.y+b.h))+pad;
    const yStart=clamp(Math.floor(yMin*th/sh)-3,0,th);
    const yEnd=clamp(Math.ceil(yMax*th/sh)+3,0,th);
    const rows=yEnd-yStart;
    if(rows<=0)return boxes;
    const cap=Math.min(th,Math.ceil(rows/64)*64);
    if(riverCopy.width!==tw || riverCopy.height!==cap){
      riverCopy.width=tw;riverCopy.height=cap;
    }
    const src=riverCopy.getContext('2d');
    src.clearRect(0,0,tw,cap);
    src.drawImage(ctx.canvas,0,yStart,tw,rows,0,0,tw,rows);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,tw,th);
    // Use the whole phrase for framing, so the first word doesn't slide
    // sideways as the remaining words appear. Pauses removed by edits do not drift.
    const vt=videoTime(scene,t);
    const phase=valid ? clamp((vt-videoTime(scene,phrase.on))/Math.max(.35,videoTime(scene,phrase.off)-videoTime(scene,phrase.on))) : .5+.28*Math.sin(vt*.62);
    const speed=dialAt(scene,'sunRiverSpeed',t);
    const age=clamp(.5+speed*(phase-.5));
    const midX=(bounds.x0+bounds.x1)/2, midY=(bounds.y0+bounds.y1)/2;
    // Travel along a fraction of the actual visible reach, leaving room for
    // descenders and the reflection at the lower edge.
    const origin=mesh.path?.origin??mesh.r.origin;
    const centerY=origin+(540-origin)*((view===0?.32:view===1?.27:.23)+
      (view===0?.46:view===1?.51:.55)*age);
    const span=Math.max(1,bounds.x1-bounds.x0), height=Math.max(1,bounds.y1-bounds.y0);
    const ribbon=mesh.r,reach=ribbon.row(centerY);
    if(reach.width<=0){ctx.restore();return []}
    const size=Math.min((.99+.21*age)*540/sh,reach.width*.85/span,Math.min(164,(510-centerY)*1.65)/height);
    const ys=size*(view===0?.73:view===1?.83:.97);
    // Each source column keeps its fraction of the visible channel. A source
    // row travels by distance along the ribbon, including through turns.
    const position=y=>ribbon.along(reach.arc+(y-midY)*ys).y;
    const scaleAt=bank=>size*bank.width/reach.width;
    function shift(bank,reflection){
      const y=bank.y;
      const wave=(.85+glass)*Math.sin(y*.48+flow*1.4)+.7*Math.sin(y*.19-flow)+(water.rain||0)*.86*Math.sin(y*1.16-12*water.weatherTime);
      return wave+(reflection?3*Math.sin(y*.76+flow*2):0);
    }
    const mapped=boxes.map(b=>{
      const top=position(b.y),bottom=position(b.y+b.h);
      let left=Infinity,right=-Infinity,y0=Infinity,y1=-Infinity;
      function include(y){
        const bank=ribbon.row(y),scale=scaleAt(bank),cx=bank.x+shift(bank,false);
        const [a,v,z,w]=mesh.edge((y-mesh.start)/mesh.span);
        for(const x of [b.x,b.x+b.w]){
          const f=clamp(.5+(cx-bank.x+(x-midX)*scale)/(bank.width||1));
          const px=a+(z-a)*f,py=v+(w-v)*f;
          left=Math.min(left,px);right=Math.max(right,px);
          y0=Math.min(y0,py);y1=Math.max(y1,py);
        }
      }
      include(top);include(bottom);
      for(let y=top+1;y<bottom;y++)include(y);
      return {...b,x:left*sh/540,y:y0*sh/540,w:Math.max(0,right-left)*sh/540,h:(y1-y0)*sh/540};
    });
    const first=Math.max(0,Math.floor(position(yMin)*pixel));
    const last=Math.min(th,Math.ceil(position(yMax)*pixel));
    const bottom=position(bounds.y1),foot=ribbon.row(bottom).arc;
    // Invert Temple's strip warp one destination pixel at a time. This
    // covers each row once, including where the banks converge rapidly.
    function strip(py,reflection){
      if(py<mesh.start*pixel || py>=th)return;
      const bank=ribbon.row((py+.5)/pixel),scale=scaleAt(bank);
      if(scale<=0)return;
      const cx=bank.x+shift(bank,reflection);
      const left=Math.ceil((bank.x-bank.width/2)*pixel);
      const right=Math.floor((bank.x+bank.width/2)*pixel);
      if(right<=left)return;
      const sx=(midX+(left/pixel-cx)/scale)*tw/sw;
      const arc=reflection?foot-(bank.arc-foot)/.52:bank.arc;
      const sy=(midY+(arc-reach.arc)/ys)*th/sh-yStart;
      const sample=540/(ys*sh)*(reflection?1/.52:1);
      if(mesh.edited){
        // Temple affine strips. Both ends travel independently, allowing
        // a slanted or folded section and its reflected copy to turn together.
        const t=(py/pixel-mesh.start)/mesh.span;
        const [a,b,c,d]=mesh.edge(t),[e,f,g,h]=mesh.edge(t+1/(pixel*mesh.span));
        const dx=(e-a+g-c)*pixel/2,dy=(f-b+h-d)*pixel/2;
        ctx.setTransform((c-a)*pixel/(right-left),(d-b)*pixel/(right-left),dx,dy,a*pixel,b*pixel);
        ctx.drawImage(riverCopy,sx,sy-sample/2,(right-left)*tw/(pixel*scale*sw),sample,0,0,right-left,1.08);
        return;
      }
      ctx.drawImage(riverCopy,sx,sy-sample/2,(right-left)*tw/(pixel*scale*sw),sample,left,py,right-left,1);
    }
    if(mirror && !inkPass){
      const length=Math.min(55,position(bounds.y1+height*.52)-bottom);
      for(let dy=0;dy<length*pixel;dy++){
        ctx.globalAlpha=.44*mirror*opacity*(1-dy/(length*pixel));
        strip(Math.round(bottom*pixel)+dy,true);
      }
    }
    ctx.globalAlpha=opacity;
    for(let py=first;py<last;py++)strip(py,false);
    if(wake){
      ctx.setTransform(pixel,0,0,pixel,0,0);
      refractWater(ctx,wake);
    }
    ctx.restore();
    return mapped;
  }
  function plain(ctx, scene, t, raw, liveRiver=false, captions=true) {
    if (S.desert) {
      ctx.save(); ctx.scale(scene.W/W,scene.H/H);
      const tr = paceSum(scene, videoTime(scene, t));
      let frame;
      if(S.amazon) {
        ctx.clearRect(0,0,W,H);
        const u=pictureHour(scene,t);
        if(liveRiver && SUN.studio){
          // The software fallback can reuse a paused image while the user
          // moves the type handles. Never reuse a frame containing a wake.
          const a=plainCache,c=a.canvas,points=riverTrail();
          const width=Math.min(1280,ctx.canvas.width),height=Math.round(width*H/W);
          if(a.scene!==scene || a.t!==t || c.width!==width || c.height!==height || points.length || a.active || a.key!==SKEY){
            if(c.width!==width||c.height!==height){c.width=width;c.height=height}
            const g=c.getContext('2d');
            g.setTransform(width/W,0,0,height/H,0,0);g.clearRect(0,0,W,H);
            a.frame=amazon(g,W,H,tr,u,S,{...riverProgress(scene,t),preview:true},points);
            Object.assign(a,{scene,t,key:SKEY,active:!!points.length});
          }
          ctx.drawImage(c,0,0,W,H);frame=a.frame;
          lastScene=performance.now()/1000;
        }else frame=amazon(ctx,W,H,tr,u,S,riverProgress(scene,t),liveRiver ? riverTrail() : []);
      } else desert(ctx, pictureHour(scene,t), tr, tr*S.wind);
      ctx.restore();
      if(captions && S.amazon && scene.P.sunText==='river'){
        bindRiver(frame.water,scene.P,liveRiver);
        const tw=Math.min(ctx.canvas.width,1920),th=Math.round(tw*scene.H/scene.W);
        if(riverType.width!==tw||riverType.height!==th){riverType.width=tw;riverType.height=th}
        const type=riverType.getContext('2d');
        type.setTransform(1,0,0,1,0,0);type.clearRect(0,0,tw,th);
        type.setTransform(tw/scene.W,0,0,th/scene.H,0,0);
        const boxes=scene.riverPage?projectPage(type,scene,t,frame.water):floatText(type,scene,t,raw(type,scene,t),frame.water);
        ctx.drawImage(riverType,0,0,scene.W,scene.H);
        return boxes;
      }
      return raw(ctx,scene,t);
    }
    const u = hourAt(scene, t), K = skyNow(u), sw = scene.W, sh = scene.H, y0 = sh * Y0 / H;
    ctx.save(); const g = ctx.createLinearGradient(0, 0, 0, y0); for (const [l, p] of SKY_STOPS) g.addColorStop(p, css(K[l]));
    ctx.fillStyle = g; ctx.fillRect(0, 0, sw, y0); ctx.fillStyle = css(mix(K.j, [0, 0, 0], .55)); ctx.fillRect(0, y0, sw, sh - y0); ctx.restore();
    return raw(ctx, scene, t);
  }

  /* ---------- what engine.js calls: one frame of the ground with the words in it ----------
     raw(ctx, scene, t) draws the captions with no ground of their own and returns their boxes. In the studio the meadow moves on
     the wall clock at the look's hold (12 drawings a second at hold 2) and the words at the page's rate; in a render (no clock)
     both follow the recording's time, so a render repeats exactly. */
  let flight = 0;
  function draw(ctx, scene, t, raw) {
    styleFrom(scene.P || {}, autoAt(scene, t));
    const cv = ctx.canvas, nW = Math.round(H * scene.W / scene.H);
    if (nW !== W) { W = nW; want.resize = true; LAYKEY = ''; }
    const main = cv.id === 'cv' || (typeof OffscreenCanvas !== 'undefined' && cv instanceof OffscreenCanvas);   // the studio's picture, or a render's frame
    const liveRiver = S.amazon && cv.id === 'cv' && typeof root.vcChunk !== 'function';
    if (!main || (!gl && !glInit())) return plain(ctx, scene, t, raw, liveRiver);
    if (!S.desert && !Object.keys(CELS).length) bootCels();
    // The desert runs on the video's time (cuts and smoothed pauses left out), so playback or a render crossing a cut carries
    // the flight, the sun and the weather on from where they were; the meadow keeps the recording's time.
    const tc = S.desert ? videoTime(scene, t) : t;
    const render = typeof root.vcChunk === 'function', now = render ? tc : performance.now() / 1000;
    const previous = lastT, jump = lastT == null || Math.abs(tc - lastT) > .6;            // a seek: no rings for the words it lands among
    const dt = lastT == null ? 0 : clamp(render ? tc - lastT : now - lastNow, 0, render ? 1 : .1); lastNow = now; lastT = tc;
    clock += dt; wc += dt * S.wind;
    if (S.desert) flight = S.amazon || render || jump ? tc : flight + (tc === previous ? dt : tc - previous);
    let u = pictureHour(scene, t), k = 0;
    if (turn) { turn.t += dt / TRANS_DUR; if (turn.t >= 1) turn = null; else { if (turn.t < .5) u = turn.from; k = Math.pow(Math.sin(Math.PI * turn.t), 1.3); } }
    const step = (liveRiver && trail.length) || (S.amazon && S.sunStorm && S.sunRain>0) ? 1/24 : Math.max(1, S.hold) / 24, clk = render ? tc : now;
    // flight is the video's time plus whatever the picture has drifted on while paused; the desert has come the speed's sum that far
    const far = S.desert ? paceSum(scene, tc) + (flight - tc) * S.sunSpeed : flight;
    const riverDirty=liveRiver && (tc!==previous || trail.length || R?.water?.active);
    const elapsed=clk-lastScene;
    const frameDue=liveRiver && SUN.studio
      ? riverDirty && (SUN.seeking || trail.length || elapsed>=step-.005)
      : elapsed>=step-1e-6;
    RIVER.ground = !!(!R || want.resize || want.scene || (S.desert && jump) || turn || frameDue || elapsed<0);   // the ground is drawn again in this picture
    if (RIVER.ground) { sceneFrame(u, k, far, riverProgress(scene,t), liveRiver); lastScene = clk; want.scene = false; SUN.u = u; }
    // the words, at the picture's size up to 1920 wide, drawn by the engine with no ground and lit here
    const tw = Math.min(cv.width, liveRiver && SUN.studio ? Math.round(1280*Math.min(1,cv.width/cv.height)) : 1920), th = Math.max(1, Math.round(tw * cv.height / cv.width)), q = tw / cv.width, T = ctx.getTransform();
    if (cT.width !== tw || cT.height !== th) { cT.width = tw; cT.height = th; }
    const cel = S.letters === 'cel';
    const page=S.amazon && scene.P.sunText==='river' && scene.riverPage, bent=!!page && riverInit();
    if(!bent){
      gT.setTransform(1, 0, 0, 1, 0, 0); gT.clearRect(0, 0, tw, th); gT.setTransform(T.a * q, T.b * q, T.c * q, T.d * q, T.e * q, T.f * q);
      if (cel) { if (cI.width !== tw || cI.height !== th) { cI.width = tw; cI.height = th; } gI.setTransform(1, 0, 0, 1, 0, 0); gI.clearRect(0, 0, tw, th); }
    }
    let boxes;
    if(page){
      bindRiver(R.water,scene.P,liveRiver);
      const began=performance.now();
      boxes=bent?riverGPU(scene,t,R.water,tw,th,cel):projectPage(gT,scene,t,R.water,cel?gI:null);
      RIVER.ms=performance.now()-began;
    }else boxes=raw(cel ? CELX : gT, scene, t);
    if(!page && S.amazon && scene.P.sunText==='river'){
      bindRiver(R.water,scene.P,liveRiver);
      if(cel)floatText(gI,scene,t,boxes,R.water,true);
      boxes=floatText(gT,scene,t,boxes,R.water);
    }
    couple(boxes, scene, jump || !!turn);
    wordsPass(tw, th, k, bent);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(view, 0, 0, cv.width, cv.height); ctx.restore();
    return boxes;
  }
  /* ---------- one still of the ground with other words in it (the thumbnail, engine.js drawThumb) ----------
     The same two passes as a frame, at recording time t as a render has it (the field's clocks are t, no rings, no turn), into any
     canvas of 600 px or more; smaller ones (the look chips) get the flat sky. The moving picture's own state is put back, and
     its next frame draws the scene again. raw(ctx) draws the words with no ground and returns their boxes. */
  function still(ctx, scene, t, raw) {
    styleFrom(scene.P || {}, autoAt(scene, t));
    const cv = ctx.canvas;
    if (cv.width < 600 || (!gl && !glInit())) return plain(ctx, scene, t, raw, false, false);
    const keep = { lastT, lastNow, clock, wc, flight, turn, W, boxes: WORDS.boxes, rings: WORDS.rings, seen: WORDS.seen };
    try {
      const nW = Math.round(H * scene.W / scene.H);
      if (nW !== W) { W = nW; want.resize = true; LAYKEY = ''; }
      if (!Object.keys(CELS).length) bootCels();
      turn = null; clock = t; wc = t * S.wind; flight = t; WORDS.rings = [];
      sceneFrame(pictureHour(scene, t), 0, S.desert ? paceSum(scene, videoTime(scene, t)) : flight, riverProgress(scene,t));
      const tw = Math.min(cv.width, 1920), th = Math.max(1, Math.round(tw * cv.height / cv.width)), q = tw / cv.width, T = ctx.getTransform();
      if (cT.width !== tw || cT.height !== th) { cT.width = tw; cT.height = th; }
      gT.setTransform(1, 0, 0, 1, 0, 0); gT.clearRect(0, 0, tw, th); gT.setTransform(T.a * q, T.b * q, T.c * q, T.d * q, T.e * q, T.f * q);
      const cel = S.letters === 'cel';
      if (cel) { if (cI.width !== tw || cI.height !== th) { cI.width = tw; cI.height = th; } gI.setTransform(1, 0, 0, 1, 0, 0); gI.clearRect(0, 0, tw, th); }
      const boxes = raw(cel ? CELX : gT, scene, t);
      couple(boxes, scene, true);
      wordsPass(tw, th, 0);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(view, 0, 0, cv.width, cv.height); ctx.restore();
      return boxes;
    } finally {
      ({ lastT, lastNow, clock, wc, flight, turn } = keep); WORDS.boxes = keep.boxes; WORDS.rings = keep.rings; WORDS.seen = keep.seen;
      if (W !== keep.W) { W = keep.W; LAYKEY = ''; } want.resize = true; want.scene = true; SKEY = '';
    }
  }
  const SUN = {
    draw, still, stir, leave, PHASES, freezeRiver, riverMesh, drawRiverGrid,
    // The river page, for the studio's picture loop and the tests: whether the last picture was bent in the WebGL layer, how
    // many lines it showed, how many of them were typeset for it and how many were kept from before.
    river: () => ({ ...RIVER, held: linesGL.size() + lines2D.size() }), riverScroll, riverScrollAt, RIVER_EASE,
    riverCheck(scene, t) { const F = R && R.water && R.water.mesh && scene.riverPage && pageFrame(scene, t, R.water, view.width, view.height); return F ? linesGL.check(F, scene, t, false) : [0, 0]; },
    amazonSVG(scene,t){
      const style=styleFrom(scene.P,autoAt(scene,t));
      return riverSVG(scene.W,scene.H,g=>amazon(g,scene.W,scene.H,paceSum(scene,videoTime(scene,t)),
        pictureHour(scene,t),style,riverProgress(scene,t)));
    },
    u: 0,
    /* the meadow is alive: true when its next drawing is due (the studio draws a paused frame then) */
    due() {
      if(S.amazon && SUN.studio && !turn && !trail.length &&
          (gl ? !want.resize && !want.scene && R : plainCache.frame))return false;
      return (!R && !(S.amazon && SUN.studio && plainCache.frame)) || performance.now() / 1000 - lastScene >= (S.amazon && trail.length ? 1 : Math.max(1, S.hold)) / 24; },
    /* a turn: flames close over the picture and it comes back at the hour of wherever playback now is */
    turn() { turn = { t: 0, from: SUN.u }; },
    turning: () => !!turn,
    hourAt, pictureHour, desertPhases, desertDials, riverDials, weatherDials, linesFor, LINE_KEYS, dialAt, autoAt, hourPoints, PH_U, phaseOf: (u) => PHASES[nearPhase(u)], phaseIndex: nearPhase,
    ok: () => !!(gl || glInit()),
    keys: KEYS, palettes: Object.keys(PAL), letters: LETTERS, axes: Object.keys(AXES),
    words: () => ({ on: WORDS.boxes.length, rings: WORDS.rings.length }),
    fontOf,          // for the tests: the words the field feels
  };
  root.SUN = SUN;
})(typeof window !== "undefined" ? window : globalThis);
