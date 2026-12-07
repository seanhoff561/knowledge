/* knowledge — time explorer
   A globe you can spin, a time bar from before the Big Bang to the far future,
   and zoom levels from a single region out to the observable universe.
   The main script calls Explore.init(helpers) once and Explore.show()/hide(). */
(function () {
'use strict';
const X = window.Explore = {};
let K = null;                       // helpers from the main script
let built = false, visible = false;

/* ---------------- constants ---------------- */
const AGE = 13.787e9;               // age of the universe, years
const SY = 3.15576e7;               // seconds per year
const LY = 9.4607e12;               // km per light year
const AU = 1.496e8;                 // km
const RE = 6371, RSUN = 695700;     // km
const NOW = 2026;

/* ---------------- time: slider position <-> time ----------------
   The bar is piecewise logarithmic so every era gets room:
   before | first second to 1 billion years (log time since the Big Bang)
   | 12.8 billion to 100 years ago (log years ago) | the last century (linear)
   | the next century (linear) | 100 years to 100 billion years ahead (log) | beyond (log) */
const P = [0.03, 0.16, 0.76, 0.80, 0.84, 0.96];
const LB = [-43, Math.log10(1e9 * SY)];
const LA = [Math.log10(AGE - 1e9), 2];
function posOf(t) {             // t: {pre} | {tb years after BB} | {T years from now}
  if (t.pre) return P[0] * 0.5;
  if (t.tb != null && t.tb < 1e9) {
    const s = Math.max(t.tb * SY, 1e-43);
    return P[0] + (P[1] - P[0]) * (Math.log10(s) - LB[0]) / (LB[1] - LB[0]);
  }
  const T = t.T != null ? t.T : t.tb - AGE;
  if (T < -100) return P[1] + (P[2] - P[1]) * (LA[0] - Math.log10(-T)) / (LA[0] - LA[1]);
  if (T <= 0) return P[2] + (P[3] - P[2]) * (T + 100) / 100;
  if (T <= 100) return P[3] + (P[4] - P[3]) * T / 100;
  if (T <= 1e11) return P[4] + (P[5] - P[4]) * (Math.log10(T) - 2) / 9;
  return Math.min(1, P[5] + (1 - P[5]) * (Math.log10(T) - 11) / 90);
}
function timeAt(p) {            // returns {pre, tb, T}
  p = Math.max(0, Math.min(1, p));
  if (p < P[0]) return {pre: true, tb: -1, T: -AGE - 1};
  if (p < P[1]) { const s = Math.pow(10, LB[0] + (p - P[0]) / (P[1] - P[0]) * (LB[1] - LB[0])); const tb = s / SY; return {tb, T: tb - AGE}; }
  let T;
  if (p < P[2]) T = -Math.pow(10, LA[0] - (p - P[1]) / (P[2] - P[1]) * (LA[0] - LA[1]));
  else if (p < P[3]) T = -100 + (p - P[2]) / (P[3] - P[2]) * 100;
  else if (p < P[4]) T = (p - P[3]) / (P[4] - P[3]) * 100;
  else if (p < P[5]) T = Math.pow(10, 2 + (p - P[4]) / (P[5] - P[4]) * 9);
  else T = Math.pow(10, 11 + (p - P[5]) / (1 - P[5]) * 90);
  return {tb: T + AGE, T};
}
const stopTime = s => s.pre ? {pre: true} : s.bb != null ? {tb: s.bb / SY} : s.ago != null ? {T: -s.ago} : s.yr != null ? {T: s.yr - NOW} : {T: s.ahead};

/* ---------------- formatting ---------------- */
const sup = n => String(n).replace(/-/g, '−').replace(/[0-9−]/g, c => '⁰¹²³⁴⁵⁶⁷⁸⁹'['0123456789'.indexOf(c)] || '⁻');
function num(x, d) {           // 4.54 billion, 66 million, 300,000
  const a = Math.abs(x);
  const r = v => { const s = v >= 100 ? Math.round(v) : v >= 10 ? +v.toFixed(d == null ? 1 : d) : +v.toPrecision(d == null ? 3 : d); return s.toLocaleString('en-US'); };
  if (a >= 1e15) { const e = Math.floor(Math.log10(a)); const m = a / Math.pow(10, e); return (m >= 1.05 ? +m.toFixed(1) + ' × ' : '') + '10' + sup(e); }
  if (a >= 1e12) return r(a / 1e12) + ' trillion';
  if (a >= 1e9) return r(a / 1e9) + ' billion';
  if (a >= 1e6) return r(a / 1e6) + ' million';
  return Math.round(a).toLocaleString('en-US');
}
function dateLabel(t) {
  if (t.pre) return 'Before the Big Bang';
  if (t.tb < 1e9) {
    const s = t.tb * SY;
    if (s < 1e-3) return '10' + sup(Math.round(Math.log10(s))) + ' seconds after the Big Bang';
    if (s < 1) return +s.toPrecision(1) + ' seconds after the Big Bang';
    if (s < 120) return Math.round(s) + ' seconds after the Big Bang';
    if (s < 7200) return Math.round(s / 60) + ' minutes after the Big Bang';
    if (s < 172800) return Math.round(s / 3600) + ' hours after the Big Bang';
    if (t.tb < 2) return Math.round(s / 86400) + ' days after the Big Bang';
    return num(t.tb) + ' years after the Big Bang';
  }
  const T = t.T;
  if (T < -15000) return num(-T) + ' years ago';
  if (T <= 0.5) { const y = Math.round(NOW + T); return y >= NOW ? 'Today' : y <= 0 ? (1 - y).toLocaleString('en-US') + ' BCE' : y < 1000 ? y + ' CE' : String(y); }
  if (T < 1000) return String(Math.round(NOW + T));
  return 'In ' + num(T) + ' years';
}
const stopDate = s => s.pre ? 'Before the Big Bang' : dateLabel(stopTime(s).tb != null && s.bb != null ? stopTime(s) : (() => { const t = stopTime(s); return t.T != null ? {T: t.T, tb: t.T + AGE} : t; })());

/* ---------------- physics and history ---------------- */
const H0INV = 14.43e9, OL = 0.689, OM = 0.311, TEQ = 51000;
function log10a(tb) {           // scale factor, log10; 0 today
  if (tb <= 0) return -Infinity;
  const am = t => { const x = 1.5 * Math.sqrt(OL) * t / H0INV; const ls = x > 30 ? x / Math.LN10 - Math.log10(2) : Math.log10(Math.sinh(x)); return Math.log10(OM / OL) / 3 + ls * 2 / 3; };
  return tb < TEQ ? am(TEQ) + 0.5 * Math.log10(tb / TEQ) : am(tb);
}
function tempK(tb) {
  if (tb * SY < 3e7) return 1.16e10 / Math.sqrt(tb * SY);
  return 2.7255 / Math.pow(10, log10a(tb));
}
const lerpTab = (tab, x, log) => {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) {
    const [x0, y0] = tab[i - 1], [x1, y1] = tab[i], f = (x - x0) / (x1 - x0);
    return log ? Math.exp(Math.log(y0) + f * (Math.log(y1) - Math.log(y0))) : y0 + f * (y1 - y0);
  }
  return tab[tab.length - 1][1];
};
const SUN_R = [[-4.6e9, 1e-6], [-4.568e9, 2.5], [-4.5e9, 0.9], [0, 1], [5e9, 1.37], [5.5e9, 1.6], [6.5e9, 2.3], [7e9, 10], [7.45e9, 60], [7.59e9, 256], [7.6e9, 11], [7.71e9, 11], [7.72e9, 150], [7.735e9, 180], [7.75e9, 0.012], [1e20, 0.012]];
const SUN_L = [[-4.568e9, 0.7], [0, 1], [1e9, 1.1], [3.5e9, 1.4], [5.4e9, 1.8], [7e9, 50], [7.59e9, 2700], [7.6e9, 45], [7.73e9, 3000], [7.75e9, 0.1], [9e9, 0.001], [1e15, 1e-6]];
const ORBIT_GROW = [[7e9, 1], [7.59e9, 1.5], [7.8e9, 1.85]];
const MOON_D = [[-4.51e9, 25000], [-4.45e9, 120000], [-3.2e9, 270000], [-2.5e9, 300000], [-1.4e9, 341000], [-6.2e8, 372000], [0, 384400], [5e9, 460000]];
const DAY_H = [[-4.51e9, 6], [-3.2e9, 13], [-2.5e9, 17], [-1.9e9, 19], [-1.0e9, 19], [-6.2e8, 21.9], [-4e8, 22], [-7e7, 23.5], [0, 24], [2e9, 31]];
const O2 = [[-4.54e9, 0], [-2.45e9, 0.00001], [-2.3e9, 1], [-2.0e9, 2], [-1.8e9, 0.5], [-8e8, 1], [-6e8, 4], [-5.4e8, 10], [-4.2e8, 15], [-3.6e8, 21], [-3e8, 30], [-2.5e8, 17], [-2e8, 18], [-1e8, 22], [0, 20.9], [1e9, 1], [1.5e9, 0]];
const PEOPLE = [[-12000, 2e6], [-10000, 4.4e6], [-5000, 5e6], [-3000, 14e6], [-1000, 50e6], [1, 230e6], [1000, 310e6], [1500, 460e6], [1700, 600e6], [1800, 980e6], [1900, 1.65e9], [1950, 2.53e9], [1975, 4.07e9], [2000, 6.15e9], [2026, 8.25e9], [2050, 9.66e9], [2084, 10.3e9], [2100, 10.2e9]];
const PLANETS = [ // a (AU), mean longitude at J2000 (deg), period (yr), radius km, name, Grokipedia
  [0.387, 252.25, 0.2408, 2440, 'Mercury', 'Mercury_(planet)'], [0.723, 181.98, 0.6152, 6052, 'Venus', 'Venus'],
  [1.0, 100.46, 1.0, 6371, 'Earth', 'Earth'], [1.524, 355.45, 1.8808, 3390, 'Mars', 'Mars'],
  [5.203, 34.40, 11.862, 69911, 'Jupiter', 'Jupiter'], [9.537, 49.94, 29.457, 58232, 'Saturn', 'Saturn'],
  [19.19, 313.23, 84.011, 25362, 'Uranus', 'Uranus'], [30.07, 304.88, 164.79, 24622, 'Neptune', 'Neptune']];
const STARS = [ // nearby stars: distance ly, galactic longitude deg, name, Grokipedia
  [4.37, 315.7, 'Alpha Centauri', 'Alpha_Centauri'], [5.96, 31.0, "Barnard's Star", "Barnard's_Star"], [7.86, 244.0, 'Wolf 359', 'Wolf_359'],
  [8.6, 227.2, 'Sirius', 'Sirius'], [10.5, 195.8, 'Epsilon Eridani', 'Epsilon_Eridani'], [11.4, 213.7, 'Procyon', 'Procyon'],
  [11.9, 173.1, 'Tau Ceti', 'Tau_Ceti'], [16.7, 47.7, 'Altair', 'Altair'], [25.0, 67.4, 'Vega', 'Vega'], [36.7, 15.1, 'Arcturus', 'Arcturus'],
  [42.9, 129.0, 'Capella', 'Capella'], [65.0, 181.0, 'Aldebaran', 'Aldebaran']];

/* ---------------- state ---------------- */
let STOPS = [], SBYID = {}, LIFE = [], SLICES = [], cur = null;
let pos = 0.79, posTarget = null, posFrom = 0, posT0 = 0, targetStop = null, playing = false, playTimer = null;
let zl = 3.93, zlTarget = 3.93;
let rot = [-20, -12], rotTarget = null, autoSpin = true, lastInteract = 0;
const COAST = {}, LOADING = {};
let BORDERS = null;
let canvas, ctx, W = 0, H = 0, DPR = 1, proj, path, raf = 0, dirty = true;
let pinHits = [], bodyHits = [], hoverPin = null;
const ZOOMS = [['Earth', 3.93], ['Moon', 5.75], ['Solar system', 9.35], ['Nearby stars', 14.3], ['Galaxy', 17.95], ['Local Group', 19.9], ['Universe', 23.75]];
const ZMIN = 2.7, ZMAX = 24.2;

/* ---------------- seeded randomness ---------------- */
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }

/* starfield, galaxy, cosmic web: built once */
let SKY = [], GAL = [], CLUMP = [], M31 = [], WEB = [];
function buildScenery() {
  let r = rng(7);
  SKY = Array.from({length: 420}, () => [r(), r(), Math.pow(r(), 3) * 1.4 + 0.3, r()]);
  r = rng(11);
  const RD = 11500 * LY;                          // disc scale length
  for (let i = 0; i < 5200; i++) {
    let x, y, kind;
    const u = r();
    if (u < 0.16) { const rr = Math.abs(gauss(r)) * 3200 * LY, a = r() * 6.283; x = rr * Math.cos(a) * 1.25; y = rr * Math.sin(a) * 0.75; kind = 0; }   // bulge and bar
    else if (u < 0.82) {                          // two main arms + two weaker, log spiral, pitch ~12 deg
      const arm = (r() * 4) | 0, rr = (3000 + Math.pow(r(), 0.85) * 47000) * LY;
      const th = Math.log(rr / (3000 * LY)) / Math.tan(12 * Math.PI / 180) + arm * Math.PI / 2 + gauss(r) * (arm % 2 ? 0.34 : 0.2);
      x = rr * Math.cos(th); y = rr * Math.sin(th); kind = arm % 2 ? 2 : 1;
    } else { let rr; do rr = -RD * Math.log(r() + 1e-9); while (rr > 52000 * LY); const a = r() * 6.283; x = rr * Math.cos(a); y = rr * Math.sin(a); kind = 3; }
    const ca = r() * 6.283, cr = Math.sqrt(r()), c = [cr * Math.cos(ca), cr * Math.sin(ca)];   // a clumpy early position for the young galaxy
    GAL.push([x, y, kind, r(), c[0], c[1]]);
  }
  for (let i = 0; i < 14; i++) CLUMP.push([gauss(r) * 9000 * LY, gauss(r) * 9000 * LY]);
  for (let i = 0; i < 1200; i++) {               // Andromeda, inclined 77 degrees
    const rr = Math.abs(gauss(r)) * 22000 * LY + (r() < 0.3 ? 0 : r() * 40000 * LY), a = r() * 6.283;
    M31.push([rr * Math.cos(a), rr * Math.sin(a) * 0.23, r()]);
  }
  r = rng(23);                                    // cosmic web: nodes and filaments in a unit disc (comoving)
  const nodes = Array.from({length: 70}, () => { const a = r() * 6.283, d = Math.sqrt(r()); return [d * Math.cos(a), d * Math.sin(a)]; });
  for (let i = 0; i < nodes.length; i++) {
    const [ax, ay] = nodes[i];
    for (let k = 0; k < 40; k++) WEB.push([ax + gauss(r) * 0.012, ay + gauss(r) * 0.012, r()]);
    const near = nodes.map((n, j) => [Math.hypot(n[0] - ax, n[1] - ay), j]).sort((a, b) => a[0] - b[0]).slice(1, 4);
    for (const [, j] of near) { const [bx, by] = nodes[j]; for (let k = 0; k < 22; k++) { const f = r(); WEB.push([ax + (bx - ax) * f + gauss(r) * 0.006, ay + (by - ay) * f + gauss(r) * 0.006, r()]); } }
  }
  for (let k = 0; k < 900; k++) { const a = r() * 6.283, d = Math.sqrt(r()); WEB.push([d * Math.cos(a), d * Math.sin(a), r() * 0.5]); }
}

/* ---------------- Earth's appearance through time ---------------- */
function earthState(t) {
  const T = t.T;
  if (t.pre || T < -4.5405e9) return {exists: false};
  if (T > 7.59e9) return {exists: false, gone: true};
  const s = {exists: true, ocean: '#17191c', land: '#3d3f43', edge: '#77797d', rim: 'rgba(200,215,235,.35)', ice: [], snow: false, lava: 0, schematic: false, slice: null, borders: false};
  if (T < -4.4e9) { s.ocean = '#2a120c'; s.land = '#2a120c'; s.edge = '#2a120c'; s.lava = 1; s.rim = 'rgba(255,140,80,.45)'; s.label = 'Molten surface'; return s; }
  if (T < -2.45e9) { s.rim = 'rgba(230,150,80,.42)'; s.ocean = T < -4.0e9 ? '#1b1a1a' : '#172019'; }   // hazy, oxygen-poor sky
  const ma = -T / 1e6;
  if (T > 0) {
    if (T < 5e7) { s.slice = 0; s.borders = T < 300; }
    else if (T < 1.5e9) { s.schematic = 'future'; }
    else { s.schematic = 'future'; s.ocean = '#3a2e24'; s.land = '#5a4535'; s.edge = '#6b5444'; s.rim = 'rgba(240,170,110,.35)'; s.label = 'Oceans gone'; }
    if (T > 6e8 && T < 1.5e9) { s.ocean = '#202324'; }
    if (T > 5e9) { s.ocean = '#4a2418'; s.land = '#6b3322'; s.edge = '#6b3322'; s.rim = 'rgba(255,120,60,.5)'; s.label = 'Scorched by the red giant Sun'; }
  } else if (ma < 2.5) { s.slice = 0; s.borders = T > -40; }
  else if (ma <= 1025) { s.slice = SLICES.reduce((b, x) => Math.abs(x - ma) < Math.abs(b - ma) ? x : b, SLICES[0]); }
  else s.schematic = 'early';
  // ice
  const snow = (ma > 2400 && ma < 2100 + 300 && ma <= 2400 && ma >= 2220) || (ma >= 660 && ma <= 717) || (ma >= 635 && ma <= 650);
  if (snow) { s.snow = true; s.label = 'Snowball Earth'; }
  else if (T <= 0) {
    if (ma <= 34) s.ice.push([-90, ma <= 14 ? 22 : 16]);
    if (ma <= 2.7) s.ice.push([90, 10]);
    if (ma >= 260 && ma <= 335) s.ice.push([-90, 28]);
    if (ma >= 440 && ma <= 460) s.ice.push([-90, 22]);
    s.lgm = T >= -26500 && T <= -11700;
  } else if (T < 6e8) { s.ice.push([-90, 22]); s.ice.push([90, 10]); }
  return s;
}
/* schematic land before plate reconstructions exist (older than 1 billion years) or in the far future */
const SCHEMA = {};
function schematicLand(kind, T) {
  const ma = -T / 1e6, key = kind + ':' + (kind === 'early' ? Math.round(ma / 100) : Math.round(T / 5e7));
  if (SCHEMA[key]) return SCHEMA[key];
  const r = rng(kind === 'early' ? 99 : 5);
  let n, rad, spread;
  if (kind === 'early') {
    if (ma > 4000) { n = 9; rad = 2.2; spread = 1; }
    else if (ma > 2500) { const f = (4000 - ma) / 1500; n = 12; rad = 3 + f * 7; spread = 1; }
    else { n = 9; rad = 11 + (2500 - ma) / 1500 * 6; spread = ma < 1900 && ma > 1500 ? 0.35 : 1; }      // Columbia gathers ~1.8 Ga
  } else { const f = Math.min(1, (T - 5e7) / 2e8); n = 8; rad = 14 + f * 4; spread = 1 - f * 0.7; }
  const polys = [];
  for (let i = 0; i < n; i++) {
    const lon = (r() * 360 - 180) * spread, lat = (r() * 120 - 60) * (kind === 'future' ? spread * 0.6 + 0.2 : spread);
    const rr = rad * (0.6 + r() * 0.8), ring = [], k = 40, ph = r() * 9;
    for (let j = 0; j < k; j++) {
      const a = j / k * 6.283, w = rr * (1 + 0.28 * Math.sin(3 * a + ph) + 0.16 * Math.sin(7 * a + ph * 2));
      const dLat = w * Math.sin(a), dLon = w * Math.cos(a) / Math.max(0.2, Math.cos((lat + dLat) * Math.PI / 180));
      ring.push([lon + dLon, Math.max(-88, Math.min(88, lat + dLat))]);
    }
    ring.push(ring[0]); polys.push(fixRing(ring));
  }
  return (SCHEMA[key] = {type: 'MultiPolygon', coordinates: polys.map(p => [p])});
}
function fixRing(ring) { return d3.geoArea({type: 'Polygon', coordinates: [ring]}) > 2 * Math.PI ? ring.slice().reverse() : ring; }
function toGeo(rings) {
  return {type: 'MultiPolygon', coordinates: rings.map(f => { const ring = []; for (let i = 0; i < f.length; i += 2) ring.push([f[i], f[i + 1]]); ring.push(ring[0]); return [fixRing(ring)]; })};
}
function loadSlice(s) {
  if (COAST[s] || LOADING[s]) return;
  LOADING[s] = fetch(`data/geo/coast-${s}.json`).then(r => r.json()).then(j => { COAST[s] = toGeo(j); dirty = true; }).catch(() => { delete LOADING[s]; });
}
// Ice sheets at the Last Glacial Maximum (rough outlines)
const LGM = {type: 'MultiPolygon', coordinates: [
  [[[-168, 66], [-150, 62], [-135, 56], [-125, 48], [-115, 49], [-100, 47], [-90, 40], [-82, 39], [-72, 41], [-60, 45], [-55, 52], [-62, 60], [-65, 68], [-75, 75], [-90, 80], [-120, 77], [-140, 70], [-168, 66]]],
  [[[-8, 52], [-5, 58], [5, 61], [10, 54], [20, 53], [30, 55], [40, 60], [50, 66], [60, 70], [55, 75], [30, 75], [15, 72], [0, 66], [-10, 62], [-8, 52]]]].map(p => [fixRing(p[0])])};
const LANDBRIDGE = {type: 'MultiPolygon', coordinates: [   // land exposed by low sea level, ~20,000 years ago
  [[[-178, 62], [-165, 72], [-150, 70], [-160, 60], [-175, 58], [-178, 62]]],
  [[[95, 5], [100, 12], [110, 10], [118, 3], [117, -8], [105, -8], [95, 5]]],
  [[[130, -8], [140, -6], [150, -10], [145, -18], [135, -15], [130, -8]]],
  [[[-2, 51], [3, 55], [8, 56], [6, 52], [0, 50], [-2, 51]]]].map(p => [fixRing(p[0])])};

/* ---------------- data ---------------- */
X.init = function (helpers) {
  K = helpers;
  Promise.all([fetch('data/time.json').then(r => r.json())]).then(([tj]) => {
    STOPS = tj.stops; SLICES = tj.slices || [];
    STOPS.forEach((s, i) => { s.i = i; s.pos = posOf(stopTime(s)); SBYID[s.id] = s; });
    STOPS.sort((a, b) => a.pos - b.pos).forEach((s, i) => s.i = i);
    K.onStops && K.onStops(STOPS);
    if (wantFirst) { wantFirst = false; pendingStop = null; X.goStop(STOPS[0].id, true); }
    else if (pendingStop) { const id = pendingStop; pendingStop = null; X.goStop(id, true); }
    else if (cur == null) { const today = STOPS.filter(s => s.pos <= 0.8001).pop(); setPos(today ? today.pos : 0.8); }
    if (built) { buildBar(); update(true); }
  }).catch(e => { console.error(e); });
  fetch('data/geo/borders.json').then(r => r.json()).then(j => { BORDERS = {type: 'MultiLineString', coordinates: j.map(f => { const l = []; for (let i = 0; i < f.length; i += 2) l.push([f[i], f[i + 1]]); return l; })}; dirty = true; }).catch(() => {});
};
X.stops = () => STOPS;
let wantFirst = false;   // the Universe opens at its first moment, before the Big Bang, once per page load;
let uniSeen = false;     // after that it stays on the moment you were last on
X.goFirst = () => { if (uniSeen) return; uniSeen = true; if (STOPS.length) X.goStop(STOPS[0].id, true); else wantFirst = true; };
X.byId = id => SBYID[id];
let pendingStop = null;

/* ---------------- DOM ---------------- */
function build() {
  built = true;
  buildScenery();
  const root = document.getElementById('v-explore');
  root.innerHTML = `
  <canvas id="xc" aria-label="Globe and sky. Drag to spin, scroll or pinch to zoom."></canvas>
  <div class="kg" id="kg" hidden></div>
  <div class="cur" id="cur"></div>
  <div class="xmode" id="xmode" role="tablist"><a href="#explore" data-xm="current" class="on" role="tab">Current</a><a href="#universe" data-xm="globe" role="tab">Universe</a><a href="#topics" data-xm="graph" role="tab">Graph</a></div>
  <div class="xplace" id="xplace"><input id="xpq" type="search" placeholder="Find a place" autocomplete="off" enterkeyhint="search" aria-label="Find a place on the globe"><div class="xpres" id="xpres" hidden></div></div>
  <div class="xinfo" id="xinfo"></div>
  <aside class="xside" id="xside"></aside>
  <form class="xwhen" id="xwhen"><input id="xwq" type="search" placeholder="Find a time: 1969, 3000 BC, 65 million years ago" autocomplete="off" enterkeyhint="go" aria-label="Go to a time"><div class="xwq" id="xwerr"></div></form>
  <div class="xlife" id="xlife"></div>
  <div class="xzoom" id="xzoom">${ZOOMS.map(([n, z], i) => `<button data-z="${z}" title="Zoom to ${n.toLowerCase()}"><i></i><span>${n}</span></button>`).join('')}</div>
  <div class="xhint" id="xhint">Drag to spin · ${matchMedia('(pointer:coarse)').matches ? 'pinch' : 'scroll'} to zoom out to the stars · move the time bar</div>
  <div class="xnote" id="xnote"></div>
  <div class="xbar">
    <div class="xctl">
      <button id="xprev" title="Previous moment (←)" aria-label="Previous">‹</button>
      <button id="xnext" title="Next moment (→)" aria-label="Next">›</button>
    </div>
    <div class="xtrack" id="xtrack"><div class="xbands" id="xbands"></div><div class="xticks" id="xticks"></div><div class="xhandle" id="xhandle"><span id="xhd"></span></div></div>
    <button class="xsrc" id="xsrc" title="Sources and credits">Sources</button>
  </div>
  <div class="xpop" id="xpop" hidden></div>
  <div class="xcred" id="xcred" hidden></div>`;
  canvas = document.getElementById('xc');
  ctx = canvas.getContext('2d');
  proj = d3.geoOrthographic().clipAngle(90).precision(0.4);
  path = d3.geoPath(proj, ctx);
  const ro = new ResizeObserver(() => { resize(); }); ro.observe(root);
  resize();
  bindCanvas();
  bindBar();
  bindPlace();
  root.querySelector('#xzoom').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { zlTarget = +b.dataset.z; interacted(); kick(); } });
  root.querySelector('#xprev').addEventListener('click', () => step(-1));
  root.querySelector('#xnext').addEventListener('click', () => step(1));
  bindWhen();
  root.querySelector('#xsrc').addEventListener('click', toggleCredits);
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-stop]'); if (a) { e.preventDefault(); X.goStop(a.dataset.stop); }
    const p = e.target.closest('[data-pin]'); if (p) { e.preventDefault(); focusPin(+p.dataset.pin); }
    const xm = e.target.closest('a[data-xm]'); if (xm && xm.dataset.xm === 'globe') { e.preventDefault(); if (xmode !== 'globe') location.hash = 'universe'; }
    if (xm && xm.dataset.xm === 'current') { e.preventDefault(); if (location.hash !== '#explore') location.hash = 'explore'; else X.setMode('current'); }
    const z = e.target.closest('[data-zoomto]'); if (z) { e.preventDefault(); zlTarget = +z.dataset.zoomto; kick(); }
    if (!e.target.closest('#xpop') && !e.target.closest('canvas') && !e.target.closest('#xplace')) hidePop();
  });
  document.addEventListener('keydown', e => {
    if (!visible || K.panelOpen()) return;
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') { zlTarget = Math.max(ZMIN, zlTarget - 0.5); kick(); }
    else if (e.key === '-') { zlTarget = Math.min(ZMAX, zlTarget + 0.5); kick(); }
  });
  if (STOPS.length) { buildBar(); lastStop = null; update(true); }   // the timeline loaded first: draw its panels now
  if (xmode !== 'current') loadLife();
}
let lifeAsked = false;   // 0.8 MB of fossils and species: only once the Universe is opened
function loadLife() { if (lifeAsked) return; lifeAsked = true; fetch('data/life.json').then(r => r.json()).then(j => { LIFE = j; renderLife(); }).catch(() => { lifeAsked = false; }); }
function resize() {
  const r = canvas.parentNode.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  dirty = true; if (STOPS.length) placeTicks();
  if (visible) { if (raf) cancelAnimationFrame(raf); raf = 0; draw(); kick(); }
}
X.show = function (stopId) {
  visible = true;
  if (!built) build();
  if (stopId) X.goStop(stopId, true);
  if (xmode === 'current') { Current.show(); return; }
  resize(); kick();
};
X.hide = function () { visible = false; stopPlay(); hidePop(); if (window.KGraph && xmode === 'graph') KGraph.hide(); if (window.Current) Current.hide(); };
X.goStop = function (id, instant) {
  uniSeen = true;
  const s = SBYID[id];
  if (!s) { pendingStop = id; return; }
  hidePop();
  const z = viewZoom(s);
  targetStop = s;
  if (instant) { posTarget = null; setPos(s.pos); zl = zlTarget = z; targetStop = null; } else { animatePos(s.pos); zlTarget = z; update(); }
  const ll = stopCenter(s, stopTime(s)); if (ll) rotTarget = [-ll[0], -Math.max(-50, Math.min(50, ll[1]))];
  interacted();
};
function viewZoom(s) {
  const v = s.v || 'earth';
  if (v === 'earth') return 3.93;
  if (v === 'solar') return s.ahead != null && s.ahead > 6e9 ? 10.3 : 9.35;
  if (v === 'galaxy') return s.ahead != null && s.ahead > 3e9 && s.ahead < 1e10 ? 19.9 : 17.95;
  return 23.75;
}

/* ---------------- time bar ---------------- */
const BANDS = [
  [{pre: true}, 'Before'], [{tb: 1e-50}, 'Big Bang'], [{tb: 380000}, 'First stars'], [{T: -12.787e9}, 'Galaxies'],
  [{T: -4.568e9}, 'Sun & Earth'], [{T: -4.0e9}, 'Early life'], [{T: -5.39e8}, 'Animals'], [{T: -2.52e8}, 'Dinosaurs'],
  [{T: -6.6e7}, 'Mammals'], [{T: -2.6e6}, 'Humans'], [{T: -12000}, 'Civilization'], [{T: -126}, 'Modern'],
  [{T: 0}, 'Next century'], [{T: 100}, 'Deep future'], [{T: 1e11}, 'The end']];
function buildBar() {
  const bands = document.getElementById('xbands');
  const ps = BANDS.map(([t]) => t.pre ? 0 : posOf(t)).concat([1]);
  bands.innerHTML = BANDS.map(([, n], i) => `<div class="xb${i % 2 ? ' o' : ''}" style="left:${ps[i] * 100}%;width:${(ps[i + 1] - ps[i]) * 100}%" title="${n}"><span>${n}</span></div>`).join('');
  document.getElementById('xticks').innerHTML = STOPS.map(s => `<i data-tk="${s.id}" style="left:${s.pos * 100}%"></i>`).join('');
  placeTicks();
}
function placeTicks() {
  $$('#xbands .xb').forEach(b => { const sp = b.querySelector('span'); sp.style.display = b.getBoundingClientRect().width < sp.textContent.length * 6.2 + 8 ? 'none' : ''; });
}
const $$ = s => Array.from(document.querySelectorAll(s));
function bindBar() {
  const tr = document.getElementById('xtrack');
  let drag = false;
  const at = e => { const r = tr.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  tr.addEventListener('pointerdown', e => {
    const tk = e.target.closest('[data-tk]');
    if (tk) { X.goStop(tk.dataset.tk); return; }
    drag = true; tr.setPointerCapture(e.pointerId); stopPlay(); posTarget = null; targetStop = null; setPos(at(e)); interacted();
  });
  tr.addEventListener('pointermove', e => {
    if (drag) { setPos(at(e)); return; }
    const tk = e.target.closest('[data-tk]');
    if (tk && e.pointerType === 'mouse') { const s = SBYID[tk.dataset.tk]; K.showTip(e, `<div class="tt">${K.esc(s.n)}</div><div class="tm">${K.esc(stopDate(s))}</div>`); }
    else K.hideTip();
  });
  tr.addEventListener('pointerleave', () => K.hideTip());
  const end = () => {
    if (!drag) return; drag = false;
    const near = STOPS.reduce((b, s) => Math.abs(s.pos - pos) < Math.abs(b.pos - pos) ? s : b, STOPS[0]);
    if (near && Math.abs(near.pos - pos) < 0.006) X.goStop(near.id);
  };
  tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
}
function setPos(p) { pos = Math.max(0, Math.min(1, p)); update(); kick(); }
function animatePos(p) { posTarget = p; posFrom = pos; posT0 = performance.now(); kick(); }
function step(d) {
  stopPlay(false);
  if (!STOPS.length) return;
  let i = cur ? cur.i : 0;
  if (d > 0 && cur && pos < cur.pos - 1e-6) i = cur.i - 1;
  const s = STOPS[Math.max(0, Math.min(STOPS.length - 1, i + d))];
  if (s) X.goStop(s.id);
}
function stopPlay() { playing = false; clearTimeout(playTimer); }
/* type a time and travel there: "1969", "3000 BC", "65 million years ago", "in 1 billion years", "big bang", "now" */
function parseWhen(q) {
  q = q.trim().toLowerCase().replace(/,/g, '');
  if (!q) return null;
  if (/^(now|today|present)$/.test(q)) return {T: 0};
  if (/big ?bang/.test(q)) return {tb: 1e-30};
  const m = q.match(/^(in\s+)?(-?\d+(?:\.\d+)?)\s*(thousand|million|billion|trillion|k|m|bn|b)?\s*(years?|yrs?|y)?\s*(ago|bc|bce|ad|ce|from now|ahead|later|in the future)?$/);
  if (!m) return null;
  let n = parseFloat(m[2]);
  const mult = {thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, billion: 1e9, bn: 1e9, b: 1e9, trillion: 1e12}[m[3]] || 1;
  n *= mult;
  const tail = m[5] || '', fut = m[1] || /from now|ahead|later|future/.test(tail);
  if (/bc/.test(tail)) return {T: -(n + NOW - 1)};
  if (tail === 'ago') return n >= AGE ? {tb: 1e-30} : {T: -n};
  if (fut) return {T: n};
  if (mult === 1 && !m[4]) return {T: n - NOW};          // a calendar year, e.g. 1969 or -500
  return {T: -n};                                        // "65 million years" means ago
}
function bindWhen() {
  const f = document.getElementById('xwhen'), q = document.getElementById('xwq'), err = document.getElementById('xwerr');
  // clicking the date on the time bar jumps to the time search
  document.getElementById('xhd').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); err.textContent = ''; q.value = ''; q.focus(); });
  q.addEventListener('input', () => { err.textContent = ''; });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const t = parseWhen(q.value);
    if (!t) { err.textContent = 'Try 1969, 3000 BC, 65 million years ago or in 1 billion years'; return; }
    q.value = ''; q.blur(); posTarget = null; targetStop = null;
    const p = posOf(t.tb != null ? {tb: t.tb} : {T: t.T, tb: t.T + AGE});
    animatePos(p); interacted();
  });
  q.addEventListener('keydown', e => { if (e.key === 'Escape') { q.value = ''; err.textContent = ''; q.blur(); } });
}

/* ---------------- the current moment ---------------- */
let lastStop = null;
function curTime() { return timeAt(pos); }
function update(force) {
  if (!STOPS.length) return;
  const t = curTime();
  let s = null;
  for (const x of STOPS) { if (x.pos <= pos + 1e-9) s = x; else break; }
  if (!s) s = STOPS[0];
  if (targetStop && posTarget != null) s = targetStop;
  cur = s;
  const h = document.getElementById('xhandle'); if (h) { h.style.left = pos * 100 + '%'; const hd = document.getElementById('xhd'); hd.textContent = dateLabel(t); hd.style.transform = `translateX(${pos < 0.08 ? -pos / 0.08 * 50 : pos > 0.92 ? -50 - (pos - 0.92) / 0.08 * 50 : -50}%)`; }
  $$('#xticks i.on').forEach(i => i.classList.remove('on'));
  const tk = document.querySelector(`#xticks i[data-tk="${CSS.escape(s.id)}"]`); if (tk) tk.classList.add('on');
  if (s !== lastStop || force) { lastStop = s; renderInfo(); renderSide(); if (xmode === 'globe') K.setStop && K.setStop(s.id); }
  if (xmode === 'graph' && window.KGraph) KGraph.setTime(pos, t);
  renderStats(t);
  renderLife();
  const st = earthState(t);
  if (st.slice != null) loadSlice(st.slice);
}
let lastNote = null;
function emptyCheck(t, st) {
  const note = document.getElementById('xnote'); if (!note) return;
  let msg = '';
  if (t.pre || t.tb < 380000) msg = '';
  else if (zl < 7.5 && !st.exists) msg = st.gone ? 'Earth is probably gone by now.' : t.pre ? 'There is nothing here yet, and perhaps no “here”.' : t.T < -4.6e9 ? 'Earth has not formed yet.' : 'Earth is still forming.';
  else if (zl < 13 && t.T < -4.6e9) msg = 'The Sun has not formed yet.';
  else if (zl < 20 && t.tb < 4e8) msg = 'No galaxies yet.';
  const target = t.pre || t.tb < 4e8 ? 23.75 : t.T < -4.6e9 ? 17.95 : t.T > 7.59e9 ? 10.3 : 9.35;
  const html = msg ? `${msg} <button data-zoomto="${target}">Zoom out</button>` : '';
  if (html === lastNote) return; lastNote = html;
  note.innerHTML = html; note.style.display = msg ? '' : 'none';
}
function stopCenter(s, t) {
  const pins = (s.pins || []).map((p, i) => pinLL(s, i, t)).filter(Boolean);
  if (!pins.length) return null;
  // average on the sphere
  let x = 0, y = 0, z = 0;
  for (const [lo, la] of pins) { const a = lo * Math.PI / 180, b = la * Math.PI / 180; x += Math.cos(b) * Math.cos(a); y += Math.cos(b) * Math.sin(a); z += Math.sin(b); }
  const n = Math.hypot(x, y, z) || 1;
  if (n / pins.length < 0.35) return pins[0];
  return [Math.atan2(y, x) * 180 / Math.PI, Math.asin(z / n) * 180 / Math.PI];
}
/* where a pin was at time t (plate positions are precomputed per coastline slice) */
function pinLL(s, i, t) {
  const p = s.pins[i]; if (!p) return null;
  const st = earthState(t);
  if (!st.exists || st.schematic) return null;
  if (st.slice === 0 || st.slice == null) return p.ll;
  return p.pp && p.pp[st.slice] ? p.pp[st.slice] : null;
}
function renderInfo() {
  const s = cur, el = document.getElementById('xinfo');
  if (!el || !s) { lastStop = null; return; }   // the globe is not built yet (the app opened on another page): draw it once it is
  const seen = new Set();
  const pins = (s.pins || []).map((p, i) => `<li><a href="#" data-pin="${i}" title="Show on the globe"><b class="kd k-${K.esc(p.k)}"></b>${K.esc(p.n)}</a><a class="go" href="${K.gkUrl(p.g)}" target="_blank" rel="noopener" title="${K.esc(p.n)} on Grokipedia">↗</a><div class="pd">${K.esc(p.d || '')}</div></li>`).join('');
  el.innerHTML = `<div class="xdt">${K.esc(stopDate(s))}</div>
  <h2>${K.esc(s.n)}</h2>
  <p>${K.gk(s.d, seen)}</p>
  ${s.g ? `<a class="xgk" href="${K.gkUrl(s.g)}" target="_blank" rel="noopener">Read about ${K.esc(s.g.replace(/_/g, ' ').replace(/ \(.*\)$/, ''))} on Grokipedia ↗</a>` : ''}
  ${pins ? `<h3>${earthState(stopTime(s)).schematic || !earthState(stopTime(s)).exists ? 'Where to see it today' : 'On the map'}</h3><ul class="xpins">${pins}</ul>` : ''}
  <div class="xlifei" id="xlifei"></div>
  <div class="xbm">${sideList(s)}</div>
  <div class="xstats" id="xstats"></div>`;
  el.scrollTop = 0; lifeKey = null;   // redraw both lists, even when the new moment has no animals
}
function renderSide() {
  const s = cur, el = document.getElementById('xside');
  if (!el || !s) return;
  el.innerHTML = `${sideList(s)}
  <div class="xnav"><span>${s.i + 1} of ${STOPS.length}</span>${s.i > 0 ? `<a href="#" data-stop="${STOPS[s.i - 1].id}">‹ ${K.esc(clipT(STOPS[s.i - 1].n, 30))}</a>` : ''}${s.i < STOPS.length - 1 ? `<a href="#" data-stop="${STOPS[s.i + 1].id}">${K.esc(clipT(STOPS[s.i + 1].n, 30))} ›</a>` : ''}</div>`;
}
function sideList(s) {
  const ids = (s.b || []).filter(id => K.B[id]);
  return `<h3>What to weigh here</h3>${ids.map(id => { const b = K.B[id]; return `<a class="xbel" href="#${id}"><b style="color:${K.pc(b.p)}">${K.fmt(b.p)}</b><span>${K.esc(b.t)}</span><i>${b.part === 'a' ? 'Action' : K.esc(K.catName(b))}</i></a>`; }).join('')}`;
}
const clipT = (t, n) => t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
function renderStats(t) {
  const el = document.getElementById('xstats'); if (!el) return;
  const rows = [];
  if (t.pre) rows.push(['Time', 'may not exist yet']);
  else {
    rows.push(['Age of the universe', t.tb < 1e9 ? dateLabel(t).replace(' after the Big Bang', '') : num(t.tb) + ' years']);
    const la = log10a(t.tb);
    if (t.tb < 1e12) { const k = tempK(t.tb); rows.push(['Temperature of space', k >= 1e6 ? num(k) + ' °C' : k > 100 ? Math.round(k - 273).toLocaleString('en-US') + ' °C' : (k).toFixed(k < 1 ? 3 : 1) + ' K above absolute zero']); }
    if (la < -0.02) rows.push(['Distances vs today', la > -2 ? Math.round(Math.pow(10, la) * 100) + '%' : '1/' + num(Math.pow(10, -la))]);
    else if (la > 0.1) rows.push(['Distances vs today', la < 4 ? (Math.pow(10, la)).toFixed(la < 1 ? 1 : 0) + '× larger' : '10' + sup(Math.round(la)) + '× larger']);
    const T = t.T;
    if (T > -4.568e9 && T < 7.6e9) rows.push(["Sun's brightness", Math.round(lerpTab(SUN_L, T, true) * 100).toLocaleString('en-US') + '% of today']);
    if (T > -4.51e9 && T < 2e9) { rows.push(['Length of a day', (Math.round(lerpTab(DAY_H, T) * 10) / 10) + ' hours']); rows.push(['Moon distance', num(Math.round(lerpTab(MOON_D, T) / 1000) * 1000) + ' km']); }
    if (T > -4.4e9 && T < 1.5e9) { const o = lerpTab(O2, T); rows.push(['Oxygen in the air', o < 0.01 ? 'almost none' : (o < 1 ? 'about ' + o.toFixed(1) : 'about ' + Math.round(o)) + '%' + (T < -5.4e8 ? ' (very uncertain)' : '')]); }
    const yr = NOW + T;
    if (yr >= -12000 && yr <= 2100) rows.push(['People alive', 'about ' + num(lerpTab(PEOPLE, yr, true))]);
  }
  el.innerHTML = `<h3>At this moment</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
let lifeKey = '';
function renderLife() {
  const el = document.getElementById('xlife'); if (!el || !LIFE.length) return;
  const t = curTime(), T = t.T, ma = -T / 1e6;
  let list = [];
  if (!t.pre && T < -12000 && T > -3.6e9) list = LIFE.filter(o => ma <= o.from && ma >= o.to);
  list.sort((a, b) => (a.from - a.to) - (b.from - b.to));
  list = list.slice(0, 6);
  const key = list.map(o => o.k).join();
  if (key === lifeKey) return; lifeKey = key;
  const el2 = document.getElementById('xlifei');
  el.innerHTML = list.length ? `<div class="xlh">Alive at this time</div><div class="xlr">${list.map(o => `<a class="lf" href="${K.gkUrl(o.g)}" target="_blank" rel="noopener" title="${K.esc(o.n)} · silhouette: ${K.esc(o.credit)}"><svg viewBox="${o.vb}" preserveAspectRatio="xMidYMid meet"><g transform="${o.tf}">${o.d.map(d => `<path d="${d}"/>`).join('')}</g></svg><span>${K.esc(o.n.replace(/,.*$/, ''))}</span><small>${o.size >= 1 ? +o.size.toFixed(1) + ' m' : Math.round(o.size * 100) + ' cm'} ${K.esc(o.what)}</small></a>`).join('')}</div>` : '';
  if (el2) el2.innerHTML = el.innerHTML;
}
function toggleCredits() {
  const el = document.getElementById('xcred');
  if (!el.hidden) { el.hidden = true; return; }
  const by = {}; LIFE.forEach(o => { (by[o.credit] = by[o.credit] || []).push(o.n.replace(/,.*$/, '')); });
  el.innerHTML = `<button class="ib" id="xcredc" aria-label="Close">×</button><h3>Sources</h3>
  <p>Coastlines from 5 million to 1 billion years ago: plate reconstructions from the <a class="lk" href="https://gws.gplates.org" target="_blank" rel="noopener">GPlates Web Service</a> using the model of Merdith et al. (2021). Earlier continents and the far-future supercontinent are schematic: their shapes are not known. Ice sheets and land bridges are approximate. Today's map: Natural Earth.</p>
  <p>Cosmic history uses the standard ΛCDM model (Planck 2018 parameters). The Sun's future follows Sackmann et al. (1993) and Schröder &amp; Smith (2008). Day length, Moon distance and oxygen are rounded estimates from published reconstructions; values before 540 million years ago are very uncertain. Population: HYDE and UN World Population Prospects. The galaxy, Andromeda and the cosmic web are drawn to scale but their detailed structure is illustrative.</p>
  <p>Silhouettes from <a class="lk" href="https://www.phylopic.org" target="_blank" rel="noopener">PhyloPic</a>: ${Object.entries(by).map(([c, ns]) => `${K.esc(ns.join(', '))} (${K.esc(c)})`).join('; ')}.</p>`;
  el.hidden = false;
  document.getElementById('xcredc').onclick = () => { el.hidden = true; };
}

/* ---------------- canvas interaction ---------------- */
function interacted() { autoSpin = false; lastInteract = performance.now(); const h = document.getElementById('xhint'); if (h) h.classList.add('gone'); }
function bindCanvas() {
  const pts = new Map(); let moved = 0, pinch0 = null, zl0 = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zl0 = zlTarget; } });
  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) { hover(e); return; }
    const [px, py] = pts.get(e.pointerId), dx = e.clientX - px, dy = e.clientY - py;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 2 && pinch0) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); zlTarget = clampZ(zl0 - Math.log10(d / pinch0)); zl = zlTarget; kick(); return; }
    if (moved > 3) {
      interacted(); rotTarget = null;
      const R = globeR(); const k = 57.3 / Math.max(R, 60);
      rot[0] += dx * k; rot[1] = Math.max(-89, Math.min(89, rot[1] - dy * k)); kick();
    }
  });
  const up = e => { const was = pts.has(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; if (was && moved <= 3) click(e); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch0 = null; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; zlTarget = clampZ(zlTarget + d * 0.0022); interacted(); kick(); }, {passive: false});
  canvas.addEventListener('pointerleave', () => { if (hoverPin != null) { hoverPin = null; dirty = true; kick(); } canvas.style.cursor = ''; K.hideTip(); });
}
const clampZ = z => Math.max(ZMIN, Math.min(ZMAX, z));
function hitAt(e) {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, bd = 14;
  for (const h of pinHits.concat(bodyHits)) { const d = Math.hypot(h.x - x, h.y - y) - (h.r || 0); if (d < bd) { bd = d; best = h; } }
  return best;
}
function hover(e) {
  const h = hitAt(e);
  canvas.style.cursor = h ? 'pointer' : 'grab';
  const id = h ? h.key : null;
  if (id !== hoverPin) { hoverPin = id; dirty = true; kick(); }
  if (h && e.pointerType === 'mouse') K.showTip(e, `<div class="tt">${K.esc(h.n)}</div>${h.d ? `<div class="tx">${K.esc(h.d)}</div>` : ''}<div class="tm">Click for more</div>`); else K.hideTip();
}
function click(e) {
  const h = hitAt(e);
  if (!h) { hidePop(); return; }
  K.hideTip();
  if (h.place != null) { const p = UPINS.find(u => u.id === h.place) || placeSel; if (p) placeCard(p); return; }
  showPop(h, e);
}
function showPop(h, e) {
  const pop = document.getElementById('xpop');
  pop.classList.remove('pl');
  pop.innerHTML = `<button class="ib" aria-label="Close">×</button><div class="pn">${K.esc(h.n)}</div>${h.d ? `<p>${K.esc(h.d)}</p>` : ''}<a class="xgk" href="${K.gkUrl(h.g)}" target="_blank" rel="noopener">Read on Grokipedia ↗</a>${h.pin != null && zl > 3.3 ? `<button class="zin" data-pin="${h.pin}">Zoom in</button>` : ''}`;
  pop.hidden = false;
  const r = canvas.getBoundingClientRect();
  const x = Math.min(r.width - 270, Math.max(10, h.x + 14)), y = Math.min(r.height - 160, Math.max(10, h.y - 20));
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
  pop.querySelector('.ib').onclick = hidePop;
}
function hidePop() { const p = document.getElementById('xpop'); if (p) { p.hidden = true; p.classList.remove('pl'); } }
function focusPin(i) {
  const ll = pinLL(cur, i, curTime()) || null;
  hidePop();
  if (!ll) { const p = cur.pins[i]; if (p) window.open(K.gkUrl(p.g), '_blank', 'noopener'); return; }
  rotTarget = [-ll[0], -ll[1]]; zlTarget = Math.min(zlTarget, 3.35); if (zlTarget > 3.93) zlTarget = 3.35; interacted(); kick();
}

/* ---------------- globe or graph ---------------- */
let xmode = 'current';
X.setMode = function (m, key) {
  if (!built) build();
  const changed = m !== xmode;
  xmode = m;
  const root = document.getElementById('v-explore'); root.dataset.xm = m;
  $$('#xmode [data-xm]').forEach(a => a.classList.toggle('on', a.dataset.xm === m));
  if (m === 'current') {
    hidePop(); stopPlay();
    if (window.KGraph) KGraph.hide();
    Current.mount(document.getElementById('cur'));
    if (visible) Current.show();
    return;
  }
  if (window.Current) Current.hide();
  if (m === 'graph') {
    hidePop(); stopPlay();
    KGraph.mount(document.getElementById('kg'), graphApi());
    KGraph.show(key || null);
    if (STOPS.length) KGraph.setTime(pos, curTime());
  } else {
    if (window.KGraph) KGraph.hide();
    loadLife();
    if (changed) { resize(); kick(); }
  }
};
X.mode = () => xmode;
X.graphFind = (q, n) => window.KGraph ? KGraph.find(q, n) : [];
X.loadGraph = () => { if (!window.KGraph) return null; if (!built) build(); KGraph.mount(document.getElementById('kg'), graphApi()); return KGraph.load(); };
function graphApi() {
  return {K, posOf, timeAt, dateLabel, short: x => num(x), stopDate, stops: () => STOPS,
    setPos: p => { animatePos(p); },
    goStop: id => { location.hash = id; },
    setHash: h => K.setHash(h),
    goGlobe: (ll, name) => { placeSel = {id: 'g:' + ll.join(), n: name, a: '', ll, g: null}; location.hash = cur ? cur.id : 'explore'; setTimeout(() => { flyTo(ll); }, 60); }};
}
function flyTo(ll) { rotTarget = [-ll[0], -Math.max(-60, Math.min(60, ll[1]))]; zlTarget = Math.min(zlTarget, 3.6); if (zlTarget < 2.9) zlTarget = 3.2; if (zlTarget > 3.93) zlTarget = 3.6; interacted(); kick(); }

/* ---------------- find a place, and your own pins ---------------- */
const PKEY = 'knowledge.pins.v1';
let UPINS = (() => { try { return JSON.parse(localStorage.getItem(PKEY)) || []; } catch (e) { return []; } })();
let placeSel = null;
const PALEO = {};
const savePins = () => { try { localStorage.setItem(PKEY, JSON.stringify(UPINS)); } catch (e) {} };
/* where a place was at time t: today's position, or a plate reconstruction for older maps */
function placeLL(p, t) {
  const st = earthState(t);
  if (!st.exists || st.schematic) return null;
  if (st.slice === 0 || st.slice == null) return p.ll;
  const k = p.ll.join() + '@' + st.slice;
  if (!(k in PALEO)) {
    PALEO[k] = 'loading';
    fetch(`https://gws.gplates.org/reconstruct/reconstruct_points/?points=${p.ll[0]},${p.ll[1]}&time=${st.slice}&model=MERDITH2021`).then(r => r.json())
      .then(j => { const c = j.coordinates && j.coordinates[0]; PALEO[k] = c && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90 ? c : null; kick(); paleoReady(p, k); })
      .catch(() => { PALEO[k] = null; paleoReady(p, k); });
    return null;
  }
  return PALEO[k] === 'loading' ? null : PALEO[k];
}
function paleoReady(p, k) {
  if (!placeSel || placeSel.ll.join() !== p.ll.join()) return;
  const pop = document.getElementById('xpop');
  if (pop && !pop.hidden && pop.classList.contains('pl')) placeCard(placeSel);
  if (PALEO[k]) flyTo(PALEO[k]);
}
function bindPlace() {
  const q = document.getElementById('xpq'), box = document.getElementById('xpres');
  let sel = 0, res = [], ctl = null;
  const show = html => { box.innerHTML = html; box.hidden = !html; };
  const mine = () => (UPINS = (() => { try { return JSON.parse(localStorage.getItem(PKEY)) || []; } catch (e) { return []; } })()).length ? `<div class="h">Your pins</div>${UPINS.map(u => `<a href="#" data-up="${K.esc(u.id)}"><b>${K.esc(u.n)}</b><span>${K.esc(u.a || '')}</span></a>`).join('')}` : '<div class="none">Type a place and press Enter. Pins you add are kept in this browser.</div>';
  q.addEventListener('focus', () => { if (!q.value.trim()) show(mine()); else if (res.length && q.dataset.done === q.value) box.hidden = false; });
  q.addEventListener('input', () => { if (!q.value.trim()) show(mine()); else if (!res.length) show('<div class="none">Press Enter to search</div>'); });
  q.addEventListener('keydown', e => {
    const as = Array.from(box.querySelectorAll('a'));
    if (e.key === 'Enter') { e.preventDefault(); if (res.length && as[sel] && q.dataset.done === q.value) as[sel].click(); else search(q.value.trim()); }
    else if (e.key === 'ArrowDown' && as.length) { sel = Math.min(as.length - 1, sel + 1); as.forEach((a, i) => a.classList.toggle('on', i === sel)); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && as.length) { sel = Math.max(0, sel - 1); as.forEach((a, i) => a.classList.toggle('on', i === sel)); e.preventDefault(); }
    else if (e.key === 'Escape') { box.hidden = true; q.blur(); }
  });
  function search(v) {
    if (!v) return;
    if (ctl) ctl.abort(); ctl = new AbortController();
    show('<div class="none">Searching…</div>'); res = [];
    // OpenStreetMap's place search; one request per Enter, as its usage policy asks
    fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&extratags=1&accept-language=en&q=' + encodeURIComponent(v), {signal: ctl.signal})
      .then(r => r.json()).then(j => {
        res = j.map(r => ({id: 'osm:' + r.osm_type + r.osm_id, n: r.name || r.display_name.split(',')[0], a: r.display_name, ll: [+(+r.lon).toFixed(4), +(+r.lat).toFixed(4)], kind: (r.addresstype || r.type || '').replace(/_/g, ' '), wd: r.extratags && r.extratags.wikidata, wp: r.extratags && r.extratags.wikipedia}));
        sel = 0; q.dataset.done = v;
        show(res.length ? res.map((r, i) => `<a href="#" data-pr="${i}" class="${i ? '' : 'on'}"><b>${K.esc(r.n)}</b><span>${K.esc(r.a)}</span></a>`).join('') + '<div class="cr">Search by OpenStreetMap</div>' : '<div class="none">No place found.</div>');
      }).catch(e => { if (e.name !== 'AbortError') show('<div class="none">Place search is not reachable right now.</div>'); });
  }
  box.addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return; e.preventDefault();
    const p = a.dataset.pr != null ? res[+a.dataset.pr] : UPINS.find(u => u.id === a.dataset.up);
    if (!p) return;
    box.hidden = true; q.value = ''; res = []; q.blur();
    if (xmode === 'current' && window.Current && Current.place) Current.place(p); else pickPlace(p);
  });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#xplace')) box.hidden = true; });
}
function pickPlace(p) {
  placeSel = p;
  placeCard(p);
  const ll = placeLL(p, curTime());   // for older maps this may first ask the plate service, then fly when it answers
  if (ll) flyTo(ll);
  if (p.g === undefined) grokFor(p).then(g => { p.g = g; if (UPINS.some(u => u.id === p.id)) savePins(); if (placeSel === p) placeCard(p); });
}
/* the English Wikipedia title of a place (via Wikidata) is also its Grokipedia page title */
function grokFor(p) {
  const fromWp = () => p.wp && /^en:/.test(p.wp) ? p.wp.slice(3).replace(/ /g, '_') : null;
  if (!p.wd) return Promise.resolve(fromWp());
  return fetch(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(p.wd)}&props=sitelinks&sitefilter=enwiki&format=json&origin=*`).then(r => r.json())
    .then(j => { const e = j.entities && j.entities[p.wd], t = e && e.sitelinks && e.sitelinks.enwiki && e.sitelinks.enwiki.title; return t ? t.replace(/ /g, '_') : fromWp(); })
    .catch(fromWp);
}
function placeCard(p) {
  const pop = document.getElementById('xpop');
  const saved = UPINS.some(u => u.id === p.id);
  const st = earthState(curTime()), ll = placeLL(p, curTime());
  const note = !st.exists ? 'Earth does not exist at this time.' : st.schematic ? 'Continents at this time are not known well enough to place it.' : st.slice && st.slice > 0 ? (ll ? `Shown where its rocks were ${st.slice} million years ago.` : PALEO[p.ll.join() + '@' + st.slice] === 'loading' ? 'Finding where it was at this time…' : `The plate model has no position for this spot ${st.slice} million years ago (its rocks may be younger), so it is not on this map.`) : '';
  pop.innerHTML = `<button class="ib" aria-label="Close">×</button><div class="pn">${K.esc(p.n)}</div>${p.a ? `<p>${K.esc(p.a)}</p>` : ''}${note ? `<p class="pnote">${note}</p>` : ''}
  <div class="plinks"><a class="glk" href="https://www.google.com/maps/search/?api=1&query=${p.ll[1]},${p.ll[0]}" target="_blank" rel="noopener">Google Maps ↗</a>${p.g ? `<a class="xgk" href="${K.gkUrl(p.g)}" target="_blank" rel="noopener">Grokipedia ↗</a>` : p.g === undefined && (p.wd || p.wp) ? '<span class="pm">Looking for its Grokipedia page…</span>' : '<span class="pm">No Grokipedia page found</span>'}</div>
  <button class="zin" data-addpin>${saved ? 'Remove pin' : '+ Add pin'}</button>`;
  pop.hidden = false;
  pop.classList.add('pl');
  pop.style.left = ''; pop.style.top = '';
  pop.querySelector('.ib').onclick = () => { hidePop(); };
  pop.querySelector('[data-addpin]').onclick = () => {
    if (UPINS.some(u => u.id === p.id)) UPINS = UPINS.filter(u => u.id !== p.id);
    else UPINS.push({id: p.id, n: p.n, a: p.a, ll: p.ll, g: p.g === undefined ? null : p.g, wd: p.wd});
    savePins(); placeCard(p); kick();
  };
}

/* ---------------- render loop ---------------- */
function kick() { dirty = true; if (!raf && visible && (xmode === 'globe' || posTarget != null)) raf = requestAnimationFrame(frame); }
let lastFrame = 0;
function frame(now) {
  raf = 0;
  if (!visible) return;
  let moving = false;
  const dt = Math.min(250, lastFrame ? now - lastFrame : 16); lastFrame = now;
  const k = 1 - Math.exp(-dt / 110);   // time-based easing, the same speed at any frame rate
  if (posTarget != null) {
    const f = Math.min(1, (performance.now() - posT0) / 1300), e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
    pos = posFrom + (posTarget - posFrom) * e;
    if (f >= 1) { pos = posTarget; posTarget = null; targetStop = null; } else moving = true;
    update();
  }
  if (xmode !== 'globe') { if (posTarget != null) raf = requestAnimationFrame(frame); else lastFrame = 0; return; }
  if (Math.abs(zlTarget - zl) > 1e-3) { zl += (zlTarget - zl) * k; moving = true; } else zl = zlTarget;
  if (rotTarget) {
    let dl = ((rotTarget[0] - rot[0] + 540) % 360) - 180, dp = rotTarget[1] - rot[1];
    if (Math.abs(dl) + Math.abs(dp) < 0.05) { rot = rotTarget.slice(); rotTarget = null; } else { rot[0] += dl * k * 0.7; rot[1] += dp * k * 0.7; moving = true; }
  }
  if (!autoSpin && performance.now() - lastInteract > 12000 && !playing) autoSpin = true;
  if (autoSpin && zl < 7 && !rotTarget) { rot[0] += 0.0027 * dt; moving = true; }
  draw();
  if (moving || playing) raf = requestAnimationFrame(frame); else lastFrame = 0;
}

/* ---------------- drawing ---------------- */
function globeR() { return RE * (H * 0.5) / Math.pow(10, zl); }
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const band = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
function sunState(T) {
  if (T < -4.5705e9) return null;
  const R = lerpTab(SUN_R, T, true) * RSUN;
  let col = '#fff3d6';
  if (T > 6.5e9 && T < 7.745e9) col = T > 7.0e9 ? '#ff7a4a' : '#ffc27a';
  if (T >= 7.745e9) col = T > 1e15 ? '#3a2a2a' : T > 1e12 ? '#a89aa0' : '#f2f4ff';
  return {R, col};
}
function galaxyAngle(T) { return 1.2 + (T / 2.3e8) * 2 * Math.PI * -1; }
function draw() {
  if (!ctx || !W) return;
  const t = curTime(), T = t.T;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#0b0b0c'; ctx.fillRect(0, 0, W, H);
  pinHits = []; bodyHits = [];
  const ppk = (H * 0.5) / Math.pow(10, zl);       // pixels per km
  // world positions (galactic frame, km)
  const ga = galaxyAngle(T), RS = 26000 * LY;
  const sun = [RS * Math.cos(ga), RS * Math.sin(ga)];
  const sst = sunState(T), grow = T > 7e9 ? lerpTab(ORBIT_GROW, T) : 1;
  const earthYr = ((T % 1) + 1) % 1;
  const eA = (100.46 - 360 * (NOW - 2000) * 0 + 360 * (T + (NOW - 2000))) * Math.PI / 180;
  const earth = [sun[0] + AU * grow * Math.cos(eA), sun[1] + AU * grow * Math.sin(eA)];
  // camera centre
  const f1 = smooth(6.2, 8.2, zl), f2 = smooth(16.0, 18.2, zl);
  let cx = earth[0] + (sun[0] - earth[0]) * f1, cy = earth[1] + (sun[1] - earth[1]) * f1;
  cx = cx * (1 - f2); cy = cy * (1 - f2);
  const SX = x => W / 2 + (x - cx) * ppk, SYp = y => H / 2 + (y - cy) * ppk;

  const early = !t.pre && t.tb < 380000, dark = !t.pre && t.tb >= 380000 && t.tb < 2e8;
  // background stars (not before stars existed, not after they die)
  const starA = t.pre || t.tb < 1.5e8 ? 0 : T > 1e14 ? Math.max(0, 1 - (Math.log10(T) - 14) / 2) : 1;
  if (starA > 0 && zl < 21) {
    ctx.fillStyle = '#fff';
    for (const [x, y, s, a] of SKY) { ctx.globalAlpha = (0.12 + a * 0.35) * starA * (1 - smooth(19, 21, zl)); ctx.fillRect(x * W, y * H, s, s); }
    ctx.globalAlpha = 1;
  }
  if (t.pre) { drawPre(); emptyCheck(t, {}); return; }
  if (early) { drawPlasma(t); emptyCheck(t, {}); return; }
  if (dark) { const k = 1 - smooth(380000, 5e7, t.tb); ctx.fillStyle = `rgba(120,30,20,${0.25 * k})`; ctx.fillRect(0, 0, W, H); }

  // universe: cosmic web (comoving positions scaled by a(t))
  const uA = smooth(20.6, 21.8, zl);
  if (uA > 0) drawWeb(t, uA, ppk, SX, SYp);
  // Local Group: Andromeda and friends
  const lgA = band(18.2, 19.2, 22, 23.2, zl);
  if (lgA > 0 && t.tb > 1e9) drawLocal(t, lgA, ppk, SX, SYp);
  // the Milky Way
  const gA = band(14.9, 16.0, 21.5, 23, zl);
  if (gA > 0 && t.tb > 3e8) drawGalaxy(t, gA, ppk, SX, SYp, sun);
  // nearby stars
  const nA = band(11.8, 12.9, 16.3, 17.3, zl);
  if (nA > 0 && Math.abs(T) < 2e6) drawNearby(nA, ppk, SX, SYp, sun);
  // solar system
  const oA = band(5.9, 7.0, 12.6, 13.8, zl);
  if (sst) drawSolar(t, oA, ppk, SX, SYp, sun, sst, grow);
  // Earth and Moon
  const st = earthState(t);
  emptyCheck(t, st);
  if (st.exists) {
    const ex = SX(earth[0]), ey = SYp(earth[1]), R = RE * ppk;
    if (zl < 8.6 && T > -4.51e9) drawMoon(T, ex, ey, ppk, R);
    if (R >= 2.2) drawEarth(ex, ey, R, st, t);
    else if (oA < 0.2 && zl < 12) { ctx.fillStyle = '#9fb4cc'; ctx.beginPath(); ctx.arc(ex, ey, 2, 0, 7); ctx.fill(); }
  }
  // scale bar
  drawScale(ppk);
}
function drawPre() {
  const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.min(W, H) * 0.45);
  g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(245,245,245,.5)'; ctx.font = `italic 500 ${Math.round(Math.min(W, H) * 0.18)}px Newsreader, Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', W / 2, H / 2);
}
function drawPlasma(t) {
  const s = t.tb * SY, k = tempK(t.tb);
  // colour from temperature: white-hot, then yellow, orange, deep red at recombination
  const x = Math.max(0, Math.min(1, (Math.log10(k) - 3.5) / 3.5));
  const c = x > 0.66 ? [255, 250, 240] : x > 0.33 ? [255, 200 + (x - 0.33) * 150, 120 + (x - 0.33) * 300] : [255, 110 + x * 270, 60 + x * 180];
  const size = s < 1e-32 ? Math.max(2, (Math.log10(s) + 43) / 11 * Math.min(W, H) * 0.5) : Math.max(W, H);
  const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, size);
  g.addColorStop(0, `rgba(${c.map(Math.round).join(',')},.95)`); g.addColorStop(0.55, `rgba(${c.map(v => Math.round(v * 0.75)).join(',')},.75)`); g.addColorStop(1, s < 1e-32 ? 'rgba(0,0,0,0)' : `rgba(${c.map(v => Math.round(v * 0.45)).join(',')},.6)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // faint ripples: the density variations that become galaxies
  if (s > 1e-32) {
    const r = rng(3); ctx.fillStyle = 'rgba(0,0,0,.06)';
    for (let i = 0; i < 260; i++) { ctx.beginPath(); ctx.arc(r() * W, r() * H, 6 + r() * 40, 0, 7); ctx.fill(); }
  }
}
function drawWeb(t, A, ppk, SX, SYp) {
  const la = log10a(t.tb), a = Math.pow(10, Math.min(la, 8));
  const R0 = 46.5e9 * LY;                          // today's observable universe radius (proper), km
  const T = t.T;
  const born = 0.25 * smooth(1e8, 4e8, t.tb) + 0.75 * smooth(4e8, 3e9, t.tb);           // galaxies light up
  const fade = T > 1e10 ? 1 - smooth(1e10, 1.5e11, T) : 1;   // galaxies leave our horizon
  const dim = T > 1e12 ? Math.max(0, 1 - (Math.log10(T) - 12) / 2.2) : 1;
  ctx.fillStyle = '#fff';
  for (const [x, y, b] of WEB) {
    const r = Math.hypot(x, y);
    let al = A * born * (0.25 + b * 0.6) * dim;
    if (T > 1e10) al *= r < 0.02 ? 1 : fade * (1 - smooth(0.05, 0.6, r * (1 + Math.log10(Math.max(1, T / 1e10)))));
    if (al < 0.02) continue;
    const px = SX(x * R0 * a), py = SYp(y * R0 * a);
    if (px < -2 || py < -2 || px > W + 2 || py > H + 2) continue;
    ctx.globalAlpha = al; ctx.fillRect(px, py, 1.3, 1.3);
  }
  ctx.globalAlpha = 1;
  // edge of what is today our observable universe
  const rr = R0 * a * ppk;
  if (rr > 20 && rr < 1e5 && t.tb > 3e8) {
    ctx.strokeStyle = `rgba(245,245,245,${0.18 * A})`; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(SX(0), SYp(0), rr, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    label(SX(0), SYp(0) - rr - 8, T > 1e10 ? 'Today’s observable universe, stretched' : t.T < -1e8 ? 'Matter that is now our observable universe' : 'Observable universe', A * 0.8, 'center');
  }
  if (A > 0.3) { dot(SX(0), SYp(0), 3, '#fff', A); label(SX(0) + 8, SYp(0) - 6, 'Milky Way', A * 0.8); }
}
function drawLocal(t, A, ppk, SX, SYp) {
  const T = t.T;
  let d = 2.5e6 * LY, merged = 0;
  if (T > 0) { const f = Math.min(1, T / 4.5e9); d = 2.5e6 * LY * Math.max(0.02, 1 - Math.pow(f, 1.6)); merged = smooth(4.5e9, 7e9, T); }
  const ang = 2.2, mx = Math.cos(ang) * d * (1 - merged), my = Math.sin(ang) * d * (1 - merged);
  const dim = T > 1e12 ? Math.max(0.05, 1 - (Math.log10(T) - 12) / 2.2) : 1;
  if (merged < 0.98) {
    ctx.fillStyle = '#e9e6f2';
    for (const [x, y, b] of M31) {
      const c = Math.cos(0.6), s = Math.sin(0.6), px = SX(mx + x * c - y * s), py = SYp(my + x * s + y * c);
      ctx.globalAlpha = A * (0.15 + b * 0.5) * (1 - merged) * dim; ctx.fillRect(px, py, 1.1, 1.1);
    }
    ctx.globalAlpha = 1;
    bodyHit(SX(mx), SYp(my), 'Andromeda Galaxy', 'Andromeda_Galaxy', T > 0 ? 'Heading towards the Milky Way at about 110 km/s.' : 'The nearest large galaxy, 2.5 million light years away.', A);
    label(SX(mx) + 10, SYp(my) + 4, 'Andromeda', A * 0.85);
  }
  if (T < 4.5e9) {
    const sm = [[160000, 4.3, 'Large Magellanic Cloud', 'Large_Magellanic_Cloud'], [200000, 4.6, 'Small Magellanic Cloud', 'Small_Magellanic_Cloud'], [2.73e6, 2.6, 'Triangulum Galaxy', 'Triangulum_Galaxy']];
    for (const [dd, a, n, g] of sm) { const x = SX(Math.cos(a) * dd * LY), y = SYp(Math.sin(a) * dd * LY); dot(x, y, 1.6, '#ddd', A * 0.8 * dim); if (zl > 18.8 || dd > 1e6) { label(x + 6, y + 3, n, A * 0.6); bodyHit(x, y, n, g, '', A); } }
  }
  if (merged > 0.3) label(SX(0) + 14, SYp(0) - 14, 'Milkomeda, the merged galaxy', A * merged * 0.8);
}
function drawGalaxy(t, A, ppk, SX, SYp, sun) {
  const T = t.T, tb = t.tb;
  const form = smooth(3e8, 1.5e9, tb);            // proto-galaxy appears
  const disc = smooth(3.5e9, 6.5e9, tb);          // the thin disc and arms settle
  const merge = T > 4.5e9 ? smooth(4.5e9, 7e9, T) : 0;   // Andromeda merger: an elliptical
  const dim = T > 1e12 ? Math.max(0.05, 1 - (Math.log10(T) - 12) / 2.2) : 1;
  const rotA = galaxyAngle(T) - 1.2, c = Math.cos(rotA), s = Math.sin(rotA);
  const scale = 0.35 + 0.65 * smooth(3e8, 6e9, tb);
  for (const [x, y, k, b, ex, ey] of GAL) {
    let px = x * c - y * s, py = x * s + y * c;
    if (disc < 1) { const cl = CLUMP[(b * CLUMP.length) | 0]; const qx = cl[0] * 1.1 + ex * 4000 * LY, qy = cl[1] * 1.1 + ey * 4000 * LY; px = qx + (px - qx) * disc; py = qy + (py - qy) * disc; }
    if (merge > 0) { const rr = Math.hypot(x, y) * 0.8, a = b * 40 + k; px += (Math.cos(a) * rr - px) * merge; py += (Math.sin(a) * rr * 0.7 - py) * merge; }
    const X1 = SX(px * scale), Y1 = SYp(py * scale);
    if (X1 < -2 || Y1 < -2 || X1 > W + 2 || Y1 > H + 2) continue;
    ctx.globalAlpha = A * form * dim * (k === 0 ? 0.5 : 0.18 + b * 0.42);
    ctx.fillStyle = k === 0 ? '#ffe7c4' : k === 1 ? '#eef2ff' : '#d8dbe2';
    ctx.fillRect(X1, Y1, 1.2, 1.2);
  }
  ctx.globalAlpha = 1;
  if (form > 0.2 && zl > 16.5) {
    const gx = SX(0), gy = SYp(0);
    bodyHit(gx, gy, 'Sagittarius A*', 'Sagittarius_A*', 'The black hole at the centre of the galaxy, about 4 million times the Sun’s mass.', A);
    if (tb > 9.22e9 && T < 7.75e9) { const x = SX(sun[0]), y = SYp(sun[1]); ctx.strokeStyle = `rgba(220,184,102,${A})`; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.stroke(); label(x + 9, y + 4, 'The Sun, 26,000 light years from the centre', A); bodyHit(x, y, 'The Sun', 'Sun', 'One of about 100 to 400 billion stars in the Milky Way. It goes round the centre once every ~230 million years.', A); }
    if (tb > 3.2e9 && tb < 4.3e9) label(SX(16000 * LY), SYp(-9000 * LY), 'Gaia–Enceladus merging', A * band(3.2e9, 3.5e9, 4.0e9, 4.3e9, tb));
  }
}
function drawNearby(A, ppk, SX, SYp, sun) {
  for (const [d, l, n, g] of STARS) {
    const a = l * Math.PI / 180 + galaxyAngle(0) + Math.PI, x = SX(sun[0] + Math.cos(a) * d * LY), y = SYp(sun[1] + Math.sin(a) * d * LY);
    dot(x, y, 2, '#f4f1ea', A); label(x + 7, y + 4, n, A * 0.85); bodyHit(x, y, n, g, `${d} light years away.`, A);
  }
  // Oort cloud
  const r1 = 2000 * AU * ppk, r2 = 100000 * AU * ppk, x = SX(sun[0]), y = SYp(sun[1]);
  if (r2 > 30) { ctx.strokeStyle = `rgba(245,245,245,${0.08 * A})`; ctx.lineWidth = Math.max(1, r2 - r1); ctx.beginPath(); ctx.arc(x, y, (r1 + r2) / 2, 0, 7); ctx.stroke(); ctx.lineWidth = 1; label(x, y - r2 - 8, 'Oort cloud of comets', A * 0.6, 'center'); }
}
function drawSolar(t, A, ppk, SX, SYp, sun, sst, grow) {
  const T = t.T, sx = SX(sun[0]), sy = SYp(sun[1]);
  // the Sun
  const sr = Math.max(zl < 13 ? 3.5 : 1.5, sst.R * ppk);
  if (sx > -sr && sy > -sr && sx < W + sr && sy < H + sr) {
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 3);
    g.addColorStop(0, sst.col); g.addColorStop(0.33, sst.col); g.addColorStop(0.4, sst.col + '55'); g.addColorStop(1, sst.col + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, sr * 3, 0, 7); ctx.fill();
    if (zl > 6) { label(sx + sr + 6, sy - sr - 4, T > 7.745e9 ? 'White dwarf (the Sun)' : T > 6.5e9 ? 'Red giant (the Sun)' : 'Sun', Math.max(A, 0.5)); bodyHit(sx, sy, 'The Sun', 'Sun', T < 7e9 ? `About ${Math.round(lerpTab(SUN_L, T, true) * 100)}% as bright as today.` : 'Near the end of its life.', 1, sr); }
  }
  if (A <= 0) return;
  // forming system: dust disc
  if (T < -4.5e9) {
    const r = rng(17), f = 1 - smooth(-4.568e9, -4.5e9, T);
    for (let i = 0; i < 900; i++) { const d = (0.1 + Math.pow(r(), 0.7) * 40) * AU, a = r() * 6.283 + T / 1e5; ctx.globalAlpha = A * f * 0.4 * r(); ctx.fillStyle = '#d9c7a8'; ctx.fillRect(SX(sun[0] + Math.cos(a) * d), SYp(sun[1] + Math.sin(a) * d), 1.2, 1.2); }
    ctx.globalAlpha = 1;
    if (T < -4.566e9) return;
  }
  // asteroid and Kuiper belts
  const r = rng(29);
  ctx.fillStyle = '#9a9aa0';
  for (let i = 0; i < 500; i++) { const isK = i > 260, d = (isK ? 30 + r() * 20 : 2.2 + r() * 1.1) * AU * grow, a = r() * 6.283 + (isK ? 0 : T / 4.6); ctx.globalAlpha = A * (isK ? 0.25 : 0.35); ctx.fillRect(SX(sun[0] + Math.cos(a) * d), SYp(sun[1] + Math.sin(a) * d), 1, 1); }
  ctx.globalAlpha = 1;
  for (const [a0, L0, per, rad, n, g] of PLANETS) {
    const a = a0 * AU * (n === 'Mercury' || n === 'Venus' || n === 'Earth' ? grow : grow);
    if (T > -4.56e9 && sst.R > a0 * AU * (n === 'Earth' ? 1 : grow)) continue;     // swallowed by the red giant
    if (n === 'Earth' && T > 7.59e9) continue;
    if (T < -4.55e9 && n !== 'Jupiter' && n !== 'Saturn') continue;
    const rr = a * ppk;
    if (rr < 4) continue;
    ctx.strokeStyle = `rgba(245,245,245,${0.13 * A})`; ctx.beginPath(); ctx.arc(sx, sy, rr, 0, 7); ctx.stroke();
    const ang = (L0 + 360 * (T + (NOW - 2000)) / per) * Math.PI / 180;
    const px = SX(sun[0] + Math.cos(ang) * a), py = SYp(sun[1] + Math.sin(ang) * a);
    if (n === 'Earth' && RE * ppk >= 2.2) continue;
    const pr = Math.max(2.2, rad * ppk);
    dot(px, py, pr, n === 'Earth' ? '#9fb4cc' : n === 'Mars' ? '#d08a6a' : n === 'Jupiter' || n === 'Saturn' ? '#e3d3b6' : '#cfd2d8', A);
    if (n === 'Saturn') { ctx.strokeStyle = `rgba(227,211,182,${0.6 * A})`; ctx.beginPath(); ctx.ellipse(px, py, pr * 2.1, pr * 0.7, -0.3, 0, 7); ctx.stroke(); }
    if (rr > 22) label(px + pr + 5, py + 4, n, A * 0.85);
    bodyHit(px, py, n, g, '', A, pr);
  }
}
function drawMoon(T, ex, ey, ppk, R) {
  const d = lerpTab(MOON_D, T) * ppk;
  if (d < R * 1.3) return;
  const per = 27.32 * Math.pow(lerpTab(MOON_D, T) / 384400, 1.5), a = (T * 365.25 / per) * 2 * Math.PI + 0.8;
  const mx = ex + Math.cos(a) * d, my = ey + Math.sin(a) * d * 0.98, mr = Math.max(2, 1737 * ppk);
  const A = smooth(4.6, 5.3, zl);
  if (A <= 0) return;
  ctx.strokeStyle = `rgba(245,245,245,${0.12 * A})`; ctx.beginPath(); ctx.arc(ex, ey, d, 0, 7); ctx.stroke();
  const g = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, 0, mx, my, mr); g.addColorStop(0, '#e9e9e6'); g.addColorStop(1, '#8d8d8a');
  ctx.globalAlpha = A; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  label(mx + mr + 6, my + 4, `Moon · ${num(Math.round(lerpTab(MOON_D, T) / 1000) * 1000)} km away`, A * 0.85);
  bodyHit(mx, my, 'The Moon', 'Moon', T < -4e9 ? 'Much closer to Earth than today: it drifts away about 3.8 cm a year.' : 'It drifts away from Earth by about 3.8 cm a year.', A, mr);
}
function drawEarth(ex, ey, R, st, t) {
  const T = t.T;
  proj.translate([ex, ey]).scale(R).rotate([rot[0], rot[1], 0]);
  // atmosphere glow
  const halo = ctx.createRadialGradient(ex, ey, R * 0.96, ex, ey, R * 1.12);
  halo.addColorStop(0, st.rim); halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(ex, ey, R * 1.12, 0, 7); ctx.fill();
  // ocean
  ctx.beginPath(); path({type: 'Sphere'}); ctx.fillStyle = st.ocean; ctx.fill();
  if (R > 12) {
    ctx.save(); ctx.beginPath(); path({type: 'Sphere'}); ctx.clip();
    // graticule
    ctx.beginPath(); path(GRAT); ctx.strokeStyle = 'rgba(245,245,245,.045)'; ctx.lineWidth = 0.7; ctx.stroke();
    // land
    let land = null;
    if (st.lava) land = null;
    else if (st.schematic) land = schematicLand(st.schematic, T);
    else if (st.slice != null) land = COAST[st.slice] || null;
    if (land) {
      ctx.beginPath(); path(land); ctx.fillStyle = st.snow ? '#d9dde2' : st.land; ctx.fill();
      if (st.slice === 0) { ctx.strokeStyle = st.edge; ctx.lineWidth = R > 400 ? 0.9 : 0.6; ctx.stroke(); }
      else { ctx.strokeStyle = st.land; ctx.lineWidth = 0.8; ctx.stroke(); }
    }
    if (st.lgm && st.slice === 0) { ctx.beginPath(); path(LANDBRIDGE); ctx.fillStyle = st.land; ctx.fill(); }
    if (st.borders && BORDERS && R > 90) { ctx.beginPath(); path(BORDERS); ctx.strokeStyle = 'rgba(245,245,245,.16)'; ctx.lineWidth = 0.5; ctx.stroke(); }
    if (st.lava) drawLava(T);
    // ice
    // ice: a few translucent layers so caps fade out at the edge instead of ending in a hard white disc
    for (const [pole, deg] of st.ice) {
      for (const [f, a] of [[1, 0.10], [0.85, 0.12], [0.7, 0.14], [0.55, 0.16]]) {
        ctx.fillStyle = `rgba(190,200,212,${a})`; ctx.beginPath(); path(d3.geoCircle().center([0, pole]).radius(deg * f)()); ctx.fill();
      }
    }
    if (st.lgm) { ctx.fillStyle = 'rgba(190,200,212,.34)'; ctx.beginPath(); path(LGM); ctx.fill(); }
    if (st.snow) { ctx.fillStyle = 'rgba(200,208,218,.55)'; ctx.beginPath(); path({type: 'Sphere'}); ctx.fill(); }
    // shading: light from the upper left
    const sh = ctx.createRadialGradient(ex - R * 0.45, ey - R * 0.45, R * 0.1, ex, ey, R * 1.05);
    sh.addColorStop(0, 'rgba(255,255,255,.07)'); sh.addColorStop(0.6, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = sh; ctx.fillRect(ex - R, ey - R, R * 2, R * 2);
    ctx.restore();
  }
  ctx.beginPath(); path({type: 'Sphere'}); ctx.strokeStyle = 'rgba(245,245,245,.18)'; ctx.lineWidth = 1; ctx.stroke();
  if (st.label && R > 60) label(ex, ey + R + 22, st.label, 0.7, 'center');
  // pins
  if (cur && R > 40) {
    const center = [-rot[0], -rot[1]];
    (cur.pins || []).forEach((p, i) => {
      const ll = pinLL(cur, i, t); if (!ll) return;
      if (d3.geoDistance(ll, center) > Math.PI / 2 - 0.03) return;
      const [x, y] = proj(ll), key = cur.id + ':' + i, hov = hoverPin === key;
      ctx.fillStyle = 'rgba(220,184,102,.25)'; ctx.beginPath(); ctx.arc(x, y, hov ? 10 : 7.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#dcb866'; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill();
      ctx.strokeStyle = '#0b0b0c'; ctx.lineWidth = 1; ctx.stroke();
      label(x + 9, y + 4, p.n, hov ? 1 : 0.92, 'left', true);
      pinHits.push({x, y, n: p.n, d: p.d, g: p.g, pin: i, key});
    });
  }
  if (R > 40) drawPlaces(t);
}
function drawPlaces(t) {
  const center = [-rot[0], -rot[1]];
  const list = UPINS.slice(); if (placeSel && !UPINS.some(u => u.id === placeSel.id)) list.push(placeSel);
  for (const p of list) {
    const ll = placeLL(p, t); if (!ll) continue;
    if (d3.geoDistance(ll, center) > Math.PI / 2 - 0.03) continue;
    const [x, y] = proj(ll), key = 'u:' + p.id, hov = hoverPin === key, saved = UPINS.some(u => u.id === p.id);
    ctx.fillStyle = 'rgba(140,200,255,.25)'; ctx.beginPath(); ctx.arc(x, y, hov ? 10 : 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = saved ? '#8cc8ff' : '#f5f5f5'; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#0b0b0c'; ctx.lineWidth = 1; ctx.stroke();
    label(x + 9, y + 4, p.n, hov ? 1 : 0.92, 'left', true);
    pinHits.push({x, y, n: p.n, d: p.a, g: p.g, key, place: p.id});
  }
}
let GRAT = null;
function drawLava(T) {
  const r = rng(41), heat = 1 - smooth(-4.54e9, -4.4e9, T);
  ctx.strokeStyle = `rgba(255,${120 + heat * 60},60,${0.35 + heat * 0.4})`; ctx.lineWidth = 1.2;
  for (let i = 0; i < 70; i++) {
    let lon = r() * 360 - 180, lat = r() * 160 - 80; const line = [[lon, lat]];
    for (let j = 0; j < 8; j++) { lon += (r() - 0.5) * 18; lat += (r() - 0.5) * 12; line.push([lon, Math.max(-85, Math.min(85, lat))]); }
    ctx.beginPath(); path({type: 'LineString', coordinates: line}); ctx.stroke();
  }
}
function drawScale(ppk) {
  const km = Math.pow(10, zl) * 0.4;
  let txt;
  if (km < 1e6) txt = num(Math.round(km / Math.pow(10, Math.floor(Math.log10(km)))) * Math.pow(10, Math.floor(Math.log10(km)))) + ' km';
  else if (km < 0.05 * LY) txt = (km / AU < 10 ? (km / AU).toFixed(1) : Math.round(km / AU).toLocaleString('en-US')) + ' × Earth–Sun distance';
  else txt = num(km / LY) + ' light years';
  const el = document.getElementById('xhint');
  const z = document.getElementById('xzoom');
  if (z) { let best = 0; ZOOMS.forEach(([, v], i) => { if (Math.abs(v - zl) < Math.abs(ZOOMS[best][1] - zl)) best = i; }); z.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === best)); z.dataset.scale = txt; z.setAttribute('data-scale', 'Across: ' + txt); }
}
function dot(x, y, r, col, a) { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
function label(x, y, s, a, align, halo) {
  if (a <= 0.02) return;
  ctx.font = '500 12px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  if (halo !== false) { ctx.globalAlpha = a * 0.85; ctx.strokeStyle = 'rgba(11,11,12,.9)'; ctx.lineWidth = 3; ctx.strokeText(s, x, y); }
  ctx.globalAlpha = a; ctx.fillStyle = '#f0f0f0'; ctx.fillText(s, x, y); ctx.globalAlpha = 1;
}
function bodyHit(x, y, n, g, d, a, r) { if (a > 0.3 && x > -10 && y > -10 && x < W + 10 && y < H + 10) bodyHits.push({x, y, n, g, d, r: r || 0, key: 'b:' + n}); }

GRAT = d3 ? d3.geoGraticule10() : null;
})();
