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
const BASE = 2026;                  // the year that 'ahead' in data/time.json counts from
const NOW = Math.max(BASE, (d => d.getFullYear() + (d - new Date(d.getFullYear(), 0, 1)) / 3.15576e10)(new Date()));   // this moment, as a year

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
const stopTime = s => s.pre ? {pre: true} : s.bb != null ? {tb: s.bb / SY} : s.ago != null ? {T: -s.ago} : s.id === 't-m-now' ? {T: 0}                  // 'Where we are now' is always today, after everything that has happened
  : s.yr != null ? {T: Math.min((s.yr < 0 ? s.yr + 1 : s.yr) - NOW, -0.004)} : {T: s.ahead < 1000 ? BASE + s.ahead - NOW : s.ahead};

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
  if (Math.abs(T) < 0.02) return 'Today';
  if (T <= 0.5) { const y = Math.floor(NOW + T + 1e-4); return y <= 0 ? (1 - y).toLocaleString('en-US') + ' BCE' : y < 1000 ? y + ' CE' : String(y); }
  if (T < 1000) return String(Math.floor(NOW + T + 1e-4));
  return 'In ' + num(T) + ' years';
}
const stopDate = s => s.pre ? 'Before the Big Bang' : s.id === 't-m-now' ? 'Today' : s.yr >= 1000 ? String(Math.floor(s.yr)) : dateLabel(stopTime(s).tb != null && s.bb != null ? stopTime(s) : (() => { const t = stopTime(s); return t.T != null ? {T: t.T, tb: t.T + AGE} : t; })());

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
let zl = 3.9, zlTarget = 3.9;
let rot = [-20, -12], rotTarget = null, autoSpin = true, lastInteract = 0;
const COAST = {}, LOADING = {};
let BORDERS = null;
let canvas, ctx, VH = 0, CY = 0, W = 0, H = 0, DPR = 1, proj, path, raf = 0, dirty = true;
let pinHits = [], bodyHits = [], hoverPin = null;
let GDPR = 1, uview = 'sat';        // the modern globe: 'sat' (satellite) or 'terr' (coloured territories)
try { if (JSON.parse(localStorage.getItem('knowledge.uview')) === 'terr') uview = 'terr'; } catch (e) {}
const ZOOMS = [['Earth', 3.9], ['Moon', 5.75], ['Solar system', 9.35], ['Nearby stars', 14.3], ['Galaxy', 17.95], ['Local Group', 19.9], ['Universe', 23.75]];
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
  const s = {exists: true, ocean: '#10273b', land: T < -4.2e8 ? '#86705a' : '#66704a', edge: '#b9bba4', rim: 'rgba(200,215,235,.35)', ice: [], snow: false, lava: 0, schematic: false, slice: null, borders: false};
  if (T < -4.42e9) { s.ocean = '#2a120c'; s.land = '#2a120c'; s.edge = '#2a120c'; s.lava = 1; s.rim = 'rgba(255,140,80,.45)'; s.label = 'Molten surface'; return s; }
  if (T < -2.45e9) { s.rim = 'rgba(230,150,80,.42)'; s.ocean = T < -4.0e9 ? '#232a2c' : '#1b3a35'; }   // hazy, oxygen-poor sky
  const ma = +(-T / 1e6).toPrecision(6);   // rounded, so that a moment halfway between two maps always gets the same one
  if (T > 0) {
    if (T < 5e7) { s.slice = 0; s.borders = T < 300; }
    else if (T < 1.5e9) { s.schematic = 'future'; }
    else { s.schematic = 'future'; s.ocean = '#3a2e24'; s.land = '#5a4535'; s.edge = '#6b5444'; s.rim = 'rgba(240,170,110,.35)'; s.label = 'Oceans gone'; }
    if (T > 6e8 && T < 1.5e9) { s.ocean = '#16293a'; }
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
    if (built) { setCat(cat); update(true); }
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
  <canvas id="xgl" aria-hidden="true"></canvas>
  <canvas id="xc" aria-label="Globe and sky. Drag to spin, scroll or pinch to zoom."></canvas>
  <div class="kg" id="kg" hidden></div>
  <div class="cur" id="cur"></div>
  <div class="spv" id="sp" tabindex="-1"></div>
  <div class="spv" id="tec" tabindex="-1"></div>
  <div class="spv" id="figv" tabindex="-1"></div>
  <div class="xmode" id="xmode" role="tablist"><a href="#explore" data-xm="current" class="on" role="tab">Current</a><a href="#universe" data-xm="globe" role="tab">Universe</a><a href="#topics" data-xm="graph" role="tab">Graph</a><a href="#species" data-xm="species" role="tab">Species</a><a href="#technology" data-xm="tech" role="tab">Technology</a><a href="#figures" data-xm="people" role="tab">People</a></div>
  <div class="xplace" id="xplace"><input id="xpq" type="search" placeholder="Find a place" autocomplete="off" enterkeyhint="search" aria-label="Find a place on the globe"><div class="xpres" id="xpres" hidden></div></div>
  <div class="xinfo" id="xinfo"></div>
  <div class="xright"><aside class="xside" id="xside"></aside><aside class="xppl" id="xppl" hidden></aside><aside class="xppl xlife" id="xlife" hidden></aside></div>
  <form class="xwhen" id="xwhen"><input id="xwq" type="search" placeholder="Find a time: 1969, 3000 BC, 65 million years ago" autocomplete="off" enterkeyhint="go" aria-label="Go to a time"><div class="xwq" id="xwerr"></div></form>
  <div class="xctls"><div class="xzoom" id="xzoom" role="group" aria-label="Map scale">${ZOOMS.map(([n, z]) => `<button data-z="${z}" title="${n}" aria-label="${n}"><i></i><span>${n}</span></button>`).join('')}</div>
  <div class="xview" id="xview" hidden><button data-uv="sat">Satellite</button><button data-uv="terr">Territories</button></div></div>
  <div class="xvn" id="xvn"></div>
  <div class="xhint" id="xhint">Drag to spin · ${matchMedia('(pointer:coarse)').matches ? 'pinch' : 'scroll'} to zoom out to the stars · move the time bar</div>
  <div class="xnote" id="xnote"></div>
  <div class="xbar" id="xbar">
    <div class="xrow">
      <div class="xctl"><button id="xprev" title="Previous moment (←)" aria-label="Previous moment">‹</button><button class="xhd" id="xhd" title="Type a time"></button><button id="xnext" title="Next moment (→)" aria-label="Next moment">›</button></div>
      <div class="xcats" id="xcats" role="tablist" aria-label="Part of time"></div>
      <button class="xsrc" id="xsrc" title="Sources and credits">Sources</button>
    </div>
    <div class="xtrack" id="xtrack"><div class="xev" id="xev"></div><div class="xbands" id="xbands"></div><div class="xhandle" id="xhandle"></div></div>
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
  root.querySelector('#xview').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; uview = b.dataset.uv; try { localStorage.setItem('knowledge.uview', JSON.stringify(uview)); } catch (x) {} hidePop(); kick(); });
  root.querySelector('#xsrc').addEventListener('click', toggleCredits);
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-stop]'); if (a) { e.preventDefault(); X.goStop(a.dataset.stop); }
    const hm = e.target.closest('[data-home]'); if (hm) { goHome(hm.dataset.home); return; }
    const p = e.target.closest('[data-pin]'); if (p) { e.preventDefault(); focusPin(+p.dataset.pin); }
    const xm = e.target.closest('a[data-xm]'); if (xm && xm.dataset.xm === 'globe') { e.preventDefault(); if (xmode !== 'globe') location.hash = 'universe'; }
    if (xm && xm.dataset.xm === 'current') { e.preventDefault(); if (location.hash !== '#explore') location.hash = 'explore'; else X.setMode('current'); }
    const z = e.target.closest('[data-zoomto]'); if (z) { e.preventDefault(); zlTarget = +z.dataset.zoomto; kick(); }
    if (!e.target.closest('#xpop') && !e.target.closest('canvas') && !e.target.closest('#xplace')) hidePop();
  });
  document.addEventListener('keydown', e => {
    if (!visible || xmode === 'species' || xmode === 'tech' || K.panelOpen()) return;
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') { zlTarget = Math.max(ZMIN, zlTarget - 0.5); kick(); }
    else if (e.key === '-') { zlTarget = Math.min(ZMAX, zlTarget + 0.5); kick(); }
  });
  if (STOPS.length) { setCat(cat); lastStop = null; update(true); }   // the timeline loaded first: draw its panels now
  if (xmode !== 'current') { loadLife(); loadMedia(); }
}
let lifeAsked = false;   // 0.8 MB of fossils and species: only once the Universe is opened
function loadLife() { if (lifeAsked) return; lifeAsked = true; fetch('data/life.json').then(r => r.json()).then(j => { LIFE = j; renderLife(); }).catch(() => { lifeAsked = false; }); }
let MEDIA = {pins: {}, people: []}, mediaAsked = false;   // pictures of the places, and the people of each time
function loadMedia() { if (mediaAsked) return; mediaAsked = true; fetch('data/time-media.json').then(r => r.json()).then(j => { MEDIA = j; lastStop = null; update(true); kick(); }).catch(() => { mediaAsked = false; }); }
function resize() {
  const r = canvas.parentNode.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  canvas.parentNode.style.setProperty('--xmw', document.getElementById('xmode').offsetWidth / 2 + 'px');   // the zoom dots stand right beside the tabs
  // the free part of the screen, between the menu and the time bar (on phones also above the text): the globe is centred in it
  if (W > 860) { VH = H - 124; CY = 66 + (VH - 66) / 2; } else { const free = Math.max(150, H * 0.62 - 194); CY = 88 + free / 2; VH = Math.min(free / 0.82, W * 0.98); }
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const g = document.getElementById('xgl'); GDPR = Math.min(DPR, 1.5); g.width = Math.round(W * GDPR); g.height = Math.round(H * GDPR); g.style.width = W + 'px'; g.style.height = H + 'px';
  dirty = true; if (STOPS.length) buildBar();
  if (visible) { if (raf) cancelAnimationFrame(raf); raf = 0; draw(); kick(); }
}
X.show = function (stopId) {
  visible = true;
  if (!built) build();
  if (stopId) X.goStop(stopId, true);
  if (xmode === 'current') { Current.show(); return; }
  resize(); kick();
};
X.hide = function () { visible = false; Tech.hide(); Figures.hide(); stopPlay(); hidePop(); if (window.KGraph && xmode === 'graph') KGraph.hide(); if (window.Current) Current.hide(); };
X.goStop = function (id, instant) {
  uniSeen = true;
  const s = SBYID[id];
  if (!s) { pendingStop = id; return; }
  hidePop(); mark = null;
  const z = viewZoom(s);
  targetStop = s; follow(s.pos);
  if (instant) { posTarget = null; setPos(s.pos); zl = zlTarget = z; targetStop = null; } else { animatePos(s.pos); zlTarget = z; update(); }
  const ll = stopCenter(s, stopTime(s)); if (ll) rotTarget = [-ll[0], -Math.max(-50, Math.min(50, ll[1]))];
  interacted();
};
function viewZoom(s) {
  const v = s.v || 'earth';
  if (v === 'earth') return 3.9;
  if (v === 'solar') return s.ahead != null && s.ahead > 6e9 ? 10.3 : 9.35;
  if (v === 'galaxy') return s.ahead != null && s.ahead > 3e9 && s.ahead < 1e10 ? 19.9 : 17.95;
  return 23.75;
}

/* ---------------- time bar ---------------- */
/* The bar shows one part of time (or all of it) at once: cat -1 is everything, otherwise an index into Eras.CATS. */
const tOf = v => v === 'pre' ? {pre: true} : v[0] === 's' ? {tb: v[1] / SY} : v[0] === 'b' ? {tb: v[1]} : v[0] === 'a' ? {T: -v[1]} : v[0] === 'y' ? {T: (v[1] < 0 ? v[1] + 1 : v[1]) - NOW} : {T: v[1]};
const yearOf = T => { const y = NOW + T; return y < 1 ? y - 1 : y; };   // as in 539 BC = -539; there was no year 0
const tOfY = y => ({T: (y < 0 ? y + 1 : y || 1) - NOW, tb: AGE});
const pOf = v => v === 'pre' ? 0 : posOf(tOf(v));
const CATP = Eras.CATS.map(c => pOf(c[0])).concat([1]);
const catOf = p => { let k = 0; while (k < CATP.length - 2 && CATP[k + 1] <= p + 1e-9) k++; return k; };
let cat = -1, va = 0, vb = 1;
const xOf = p => (p - va) / (vb - va);
function setCat(k) {
  cat = k; va = k < 0 ? 0 : CATP[k]; vb = k < 0 ? 1 : CATP[k + 1];
  buildBar();
  const el = document.getElementById('xcats'); if (!el) return;
  if (!el.children.length) el.innerHTML = `<button data-cat="-1" role="tab">All of time</button>` + Eras.CATS.map((c, i) => `<button data-cat="${i}" role="tab">${c[1]}</button>`).join('');
  paintCats();
  const on = el.children[k + 1]; el.scrollTo({left: on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth'});
}
function paintCats() {
  const el = document.getElementById('xcats'); if (!el || !el.children.length) return; const here = catOf(pos);
  Array.from(el.children).forEach((b, i) => { b.classList.toggle('on', i - 1 === cat); b.setAttribute('aria-selected', i - 1 === cat); b.classList.toggle('here', i - 1 === here && cat !== here); });
}
/* the bar follows when you leave the part of time it shows */
const follow = p => { if (cat >= 0 && catOf(p) !== cat) setCat(catOf(p)); };
const spanTxt = e => { const f = v => v === 'pre' ? '' : dateLabel((t => ({tb: t.tb != null ? t.tb : t.T + AGE, T: t.T != null ? t.T : t.tb - AGE}))(tOf(v))); const a = f(e[0]), b = f(e[1]); return !a ? 'Before the Big Bang' : e[0][1] === 1e-50 ? 'Until ' + b : a + ' to ' + b; };
let MEAS = null;
const tw = (s, font) => { MEAS = MEAS || document.createElement('canvas').getContext('2d'); MEAS.font = font; return MEAS.measureText(s).width; };
function buildBar() {
  const bands = document.getElementById('xbands'), ev = document.getElementById('xev'); if (!bands || !STOPS.length) return;
  const w = bands.clientWidth; if (!w) return;
  // two rows of periods: eras above, ages below
  const row = (L, c) => L.map((e, i) => {
    const a = Math.max(0, xOf(pOf(e[0]))), b = Math.min(1, xOf(pOf(e[1]))); if (b - a < 0.0008) return '';
    const px = (b - a) * w, name = px > tw(e[2], c === 'e' ? '600 11px Inter, system-ui' : '500 10.5px Inter, system-ui') + 12 ? e[2] : '';
    return `<div class="xb ${c} z${e[3]}${i % 2 ? ' o' : ''}" data-era="${c}${i}" style="left:${a * 100}%;width:${(b - a) * 100}%">${name ? `<span>${name}</span>` : ''}</div>`;
  }).join('');
  bands.innerHTML = row(Eras.ERAS, 'e') + row(Eras.AGES, 'a');
  // events: a mark for each, and names in two lines, the most important first, where they fit
  const lanes = W > 860 ? 2 : 1, busy = [[], []], font = '500 11.5px Inter, system-ui, sans-serif', free = (l, a, b) => busy[l].every(([x, y]) => b < x || a > y);
  const list = STOPS.filter(s => s.pos >= va - 1e-9 && (s.pos < vb - 1e-9 || vb === 1)).map(s => ({s, x: xOf(s.pos) * w, e: Eras.EV[s.id] || [clipT(s.n, 24), 1]}));
  let html = '';
  list.slice().sort((a, b) => b.e[1] - a.e[1] || a.x - b.x).forEach(o => {
    const L = tw(o.e[0], font) + 12; let put = null;
    for (let l = 0; l < lanes && !put; l++) for (const left of [false, true]) {          // lane 0 is the lower one
      const a = left ? o.x - L + 4 : o.x - 4, b = a + L; if (a < -5 || b > w + 5 || !free(l, a, b)) continue;
      if (l === 1 && !free(0, o.x - 2, o.x + 2)) continue;                                // its line would cross a name below
      put = {l, left}; busy[l].push([a, b]); if (l === 1) busy[0].push([o.x - 2, o.x + 2]); break;
    }
    html += `<button class="xe w${o.e[1]}${put ? ` l${put.l}${put.left ? ' lf2' : ''}` : ''}" data-tk="${o.s.id}" style="left:${o.x.toFixed(1)}px" tabindex="-1" aria-label="${K.esc(o.s.n)}">${put ? `<span>${K.esc(o.e[0])}</span>` : ''}</button>`;
  });
  ev.innerHTML = html; tickOn(); moveHandle();
}
function tickOn() { $$('#xev .on').forEach(i => i.classList.remove('on')); const tk = cur && document.querySelector(`#xev [data-tk="${CSS.escape(cur.id)}"]`); if (tk) tk.classList.add('on'); }
function moveHandle() { const h = document.getElementById('xhandle'); if (!h) return; const x = xOf(pos); h.style.left = Math.max(0, Math.min(1, x)) * 100 + '%'; h.style.opacity = x < -0.001 || x > 1.001 ? 0 : 1; }
const $$ = s => Array.from(document.querySelectorAll(s));
let dragging = false;
function bindBar() {
  const tr = document.getElementById('xtrack');
  const at = e => { const r = tr.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); return va + (vb - va) * f - (vb < 1 && f === 1 ? 1e-6 : 0); };
  let want = null, q = 0;                       // at most one step per frame, however fast the pointer reports
  const go = () => { q = 0; if (want != null) { setPos(want); want = null; } };
  tr.addEventListener('pointerdown', e => {
    const tk = e.target.closest('[data-tk]');
    if (tk) { X.goStop(tk.dataset.tk); return; }
    dragging = true; tr.setPointerCapture(e.pointerId); stopPlay(); posTarget = null; targetStop = null; K.hideTip(); setPos(at(e)); interacted();
  });
  tr.addEventListener('pointermove', e => {
    if (dragging) { want = at(e); if (!q) q = requestAnimationFrame(go); return; }
    if (e.pointerType !== 'mouse') return;
    const tk = e.target.closest('[data-tk]'), er = e.target.closest('[data-era]');
    if (tk) { const s = SBYID[tk.dataset.tk]; K.showTip(e, `<div class="tt">${K.esc(s.n)}</div><div class="tm">${K.esc(stopDate(s))}</div>`); }
    else if (er) { const x = (er.dataset.era[0] === 'e' ? Eras.ERAS : Eras.AGES)[+er.dataset.era.slice(1)]; K.showTip(e, `<div class="tt">${K.esc(x[2])}</div><div class="tm">${K.esc(spanTxt(x))}</div>${x[4] ? `<div class="tx">${K.esc(x[4])}</div>` : ''}`); }
    else K.hideTip();
  });
  tr.addEventListener('pointerleave', () => K.hideTip());
  const end = () => {
    if (!dragging) return; if (q) { cancelAnimationFrame(q); go(); } dragging = false;
    const near = STOPS.reduce((b, s) => Math.abs(s.pos - pos) < Math.abs(b.pos - pos) ? s : b, STOPS[0]);
    if (near && Math.abs(near.pos - pos) / (vb - va) * tr.clientWidth < 7 && (cat < 0 || catOf(near.pos) === cat)) X.goStop(near.id);
    else { update(); kick(); }
    if (cur && xmode === 'globe' && K.setStop) K.setStop(cur.id);
  };
  tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
  document.getElementById('xcats').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const k = +b.dataset.cat;
    setCat(k); interacted();
    if (k >= 0 && catOf(pos) !== k) { const s = STOPS.find(x => x.pos >= CATP[k] - 1e-9 && catOf(x.pos) === k); if (s) X.goStop(s.id); else animatePos(CATP[k] + 1e-6); }
  });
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
  if (mult === 1 && !m[4] && Math.floor(n) === Math.floor(NOW)) return {T: 0};
  if (mult === 1 && !m[4]) return {T: (n < 0 ? n + 1 : n) - NOW};          // a calendar year, e.g. 1969 or -500
  return {T: -n};                                        // "65 million years" means ago
}
function bindWhen() {
  const f = document.getElementById('xwhen'), q = document.getElementById('xwq'), err = document.getElementById('xwerr');
  document.getElementById('xhd').addEventListener('click', () => { err.textContent = ''; q.value = ''; q.focus(); });
  q.addEventListener('input', () => { err.textContent = ''; });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const t = parseWhen(q.value);
    if (!t) { err.textContent = 'Try 1969, 3000 BC, 65 million years ago or in 1 billion years'; return; }
    q.value = ''; q.blur(); posTarget = null; targetStop = null;
    const p = posOf(t.tb != null ? {tb: t.tb} : {T: t.T, tb: t.T + AGE});
    follow(p); animatePos(p); interacted();
  });
  q.addEventListener('keydown', e => { if (e.key === 'Escape') { q.value = ''; err.textContent = ''; q.blur(); } });
}

/* ---------------- the current moment ---------------- */
let lastStop = null, lastCat = -2;
function curTime() { return timeAt(pos); }
function update(force) {
  if (!STOPS.length) return;
  const t = curTime();
  let s = null;
  for (const x of STOPS) { if (x.pos <= pos + 1e-9) s = x; else break; }
  if (!s) s = STOPS[0];
  if (targetStop && posTarget != null) s = targetStop;
  cur = s;
  const hd = document.getElementById('xhd'); if (hd) { const d = dateLabel(t); if (hd.textContent !== d) hd.textContent = d; }
  moveHandle();
  if (catOf(pos) !== lastCat) { lastCat = catOf(pos); paintCats(); }
  if (s !== lastStop || force) { lastStop = s; renderInfo(); renderSide(); tickOn(); if (xmode === 'globe' && !dragging) K.setStop && K.setStop(s.id); }
  if (xmode === 'graph' && window.KGraph) KGraph.setTime(pos, t);
  renderStats(t);
  renderLife();
  renderPeople(t);
  const st = earthState(posTarget != null ? timeAt(posTarget) : t);   // on the way to a moment, only its own map is fetched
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
/* where a pin was at time t (plate positions are precomputed per coastline slice).
   A pin marked "off" is about the moment but not where it happened (a museum, a lab): it is listed, never drawn */
function pinLL(s, i, t) {
  const p = s.pins[i]; if (!p || p.off) return null;
  const st = earthState(t);
  if (!st.exists || st.schematic) return null;
  if (st.slice == null) return null;
  if (st.slice === 0) return p.ll;
  if (!p.pp) return null; if (p.pp[st.slice]) return p.pp[st.slice];
  const k = Object.keys(p.pp).reduce((b, x) => Math.abs(x - st.slice) < Math.abs(b - st.slice) ? x : b, 1e9);   // or the closest map it was worked out for
  return Math.abs(k - st.slice) <= 25 ? p.pp[k] : null;
}
function renderInfo() {
  const s = cur, el = document.getElementById('xinfo');
  if (!el || !s) { lastStop = null; return; }   // the globe is not built yet (the app opened on another page): draw it once it is
  const seen = new Set();
  const item = (p, i, map) => `<li${MEDIA.pins[p.g] ? ' class="im"' : ''}>${MEDIA.pins[p.g] ? `<a class="pi" href="${K.gkUrl(p.g)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="${K.esc(MEDIA.pins[p.g])}" alt="" loading="lazy" onerror="this.closest('li').classList.remove('im');this.parentNode.remove()"></a>` : ''}${map ? `<a href="#" data-pin="${i}" title="Show on the globe">${K.esc(p.n)}</a><a class="go" href="${K.gkUrl(p.g)}" target="_blank" rel="noopener" title="${K.esc(p.n)} on Grokipedia">↗</a>` : `<a href="${K.gkUrl(p.g)}" target="_blank" rel="noopener">${K.esc(p.n)} ↗</a>`}<div class="pd">${K.esc(p.d || '')}</div></li>`;
  const on = [], now = [], away = [];   // drawn on the globe; real, but nobody knows where it lay on the globe then; and only related
  (s.pins || []).forEach((p, i) => { const map = !!pinLL(s, i, stopTime(s)); (map ? on : p.off || s.v !== 'earth' ? away : now).push(item(p, i, map)); });
  el.innerHTML = `<div class="xdt">${K.esc(stopDate(s))}</div>
  <h2>${K.esc(s.n)}</h2>
  <p>${K.gk(s.d, seen)}</p>
  ${s.g ? `<a class="xgk" href="${K.gkUrl(s.g)}" target="_blank" rel="noopener">Read about ${K.esc(s.g.replace(/_/g, ' ').replace(/ \(.*\)$/, ''))} on Grokipedia ↗</a>` : ''}
  ${on.length ? `<h3>Where it happened</h3><ul class="xpins">${on.join('')}</ul>` : ''}
  ${now.length ? `<h3>Where to see it today</h3><ul class="xpins">${now.join('')}</ul>` : ''}
  ${away.length ? `<h3>Related places</h3><ul class="xpins">${away.join('')}</ul>` : ''}
  <div class="xlifei" id="xlifei"></div>
  <div class="xbm">${sideList(s)}</div>
  <div class="xbm" id="xppli"></div>
  <div class="xstats" id="xstats"></div>`;
  el.scrollTop = 0; pplKey = null; lifeKey = null;   // redraw both lists, even when the new moment has no animals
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
/* the people of a time: alive then, the most influential and closest to their best-known years first */
let pplKey = '';
const yTxt = y => y < 0 ? -y + ' BC' : y < 1000 ? 'AD ' + y : String(y);
const lived = p => p.g === 'The_Beatles' ? 'Together 1960 to 1970' : p.b == null ? 'Born ' + p.a : (p.y < 1300 ? 'About ' : '') + (p.a < 0 && p.b < 0 ? `${-p.a} to ${-p.b} BC` : `${yTxt(p.a)} to ${p.a < 0 ? yTxt(p.b) : p.b}`);
const home = p => !p.l ? '' : !p.s || p.s === p.l ? p.l : `${p.l}, ${p.s}`;
/* turn to where someone mainly lived and outline their state; if this moment's map lacks it, go to the nearest one in their life that has it */
let mark = null;
function goHome(g) {
  const p = MEDIA.people.find(x => x.g === g); if (!p || !p.ll) return;
  const name = p.k || p.s, slack = p.y < -1000 ? 200 : p.y < 500 ? 60 : p.y < 1500 ? 25 : 5, has = terrNow && terrNow.t.some(r => r.n === name);
  hidePop(); stopPlay(); mark = {ll: p.ll, n: p.l, s: p.m != null ? name : '', a: Math.min(p.a - slack, p.m == null ? 1e9 : p.m), b: Math.max(p.b == null ? NOW + 2 : p.b + slack, p.m == null ? -1e9 : p.m + 1)}; uview = 'terr';
  if (!has && p.m != null && p.m >= p.a - slack && p.m <= (p.b == null ? 1e4 : p.b + slack)) { const q = posOf({T: tOfY(p.m).T + 0.3, tb: tOfY(p.m).T + AGE}); targetStop = null; follow(q); animatePos(q); }
  rotTarget = [-p.ll[0], -Math.max(-60, Math.min(60, p.ll[1]))]; zlTarget = 3.4; interacted(); kick();
}
function renderPeople(t) {
  const el = document.getElementById('xppl'); if (!el) return;
  const y = yearOf(t.T); let L = [];
  if (!t.pre && y > -3300 && y < NOW + 1.5) {
    const near = y < -1000 ? 60 : y < 500 ? 30 : y < 1500 ? 12 : 1;       // early dates are only roughly known
    L = MEDIA.people.filter(p => p.a + 14 <= y + near && (p.b == null || p.b + near >= y)).map(p => [p.w * 12 - Math.abs(p.y - y), p]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(x => x[1]);
  }
  const key = L.map(p => p.g).join(); if (key === pplKey) return; pplKey = key;
  const html = L.length ? `<h3>People of this time</h3>${L.map(p => { const u = `href="${K.gkUrl(p.g)}" target="_blank" rel="noopener"`, s = home(p); return `<div class="xp"><a class="xpi" ${u} tabindex="-1" aria-hidden="true"><em>${K.esc(p.n.replace(/^The /, '')[0])}</em>${p.i ? `<img src="${K.esc(p.i)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</a><span><a ${u}><b>${K.esc(p.n)}</b></a><small>${lived(p)}</small>${s ? `<button class="xph" data-home="${K.esc(p.g)}" title="Where they mainly lived. Show it on the globe">${K.esc(s)}</button>` : ''}<a ${u}>${K.esc(p.d)}</a></span></div>`; }).join('')}` : '';
  el.innerHTML = html; el.hidden = !html; el.scrollTop = 0;
  const e2 = document.getElementById('xppli'); if (e2) e2.innerHTML = html;
}
let lifeKey = '';
function renderLife() {
  const el = document.getElementById('xlife'); if (!el || !LIFE.length) return;
  const t = curTime(), T = t.T, ma = -T / 1e6;
  let list = [];
  const old = !t.pre && T > -3.6e9 && yearOf(T) < -10000;      // only up to the first farms: from then on the panel is about people
  if (old) list = LIFE.filter(o => ma <= o.from && ma >= o.to);
  list.sort((a, b) => (a.from - a.to) - (b.from - b.to));
  // "See all": every known species of this time (species.js)
  const at = old ? +ma.toPrecision(3) : 0, key = list.map(o => o.k).join() + at;
  if (key === lifeKey) return; lifeKey = key;
  const el2 = document.getElementById('xlifei');
  el.innerHTML = old ? `<h3>Alive at this time<a class="xall" href="#species/at/${at}">See all ›</a></h3><div class="xlr">${list.map(o => `<a class="lf" href="${K.gkUrl(o.g)}" target="_blank" rel="noopener" title="${K.esc(o.n)} · silhouette: ${K.esc(o.credit)}"><svg viewBox="${o.vb}" preserveAspectRatio="xMidYMid meet"><g transform="${o.tf}">${o.d.map(d => `<path d="${d}"/>`).join('')}</g></svg><span>${K.esc(o.n.replace(/,.*$/, ''))}</span><small>${o.size >= 1 ? +o.size.toFixed(1) + ' m' : Math.round(o.size * 100) + ' cm'} ${K.esc(o.what)}</small></a>`).join('')}</div>` : '';
  el.hidden = !old; if (el2) el2.innerHTML = el.innerHTML;
}
function toggleCredits() {
  const el = document.getElementById('xcred');
  if (!el.hidden) { el.hidden = true; return; }
  const by = {}; LIFE.forEach(o => { (by[o.credit] = by[o.credit] || []).push(o.n.replace(/,.*$/, '')); });
  el.innerHTML = `<button class="ib" id="xcredc" aria-label="Close">×</button><h3>Sources</h3>
  <p>Coastlines from 5 million to 1 billion years ago: plate reconstructions from the <a class="lk" href="https://gws.gplates.org" target="_blank" rel="noopener">GPlates Web Service</a> using the model of Merdith et al. (2021). Earlier continents and the far-future supercontinent are schematic: their shapes are not known. Ice sheets and land bridges are approximate. Today's coast: Natural Earth. The satellite view is NASA's Blue Marble, so it shows the land as it looks today.</p>
  <p>Territories: <a class="lk" href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noopener">Cliopatria</a> by the Seshat Global History Databank, <a class="lk" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, changed here: simplified, recoloured and drawn for chosen years. Old borders were often zones instead of lines, and early ones are estimates. Gray land had no state in this data, which does not mean nobody lived there. Pictures of places and people: Wikimedia Commons, through Wikipedia.</p>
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
      interacted(); rotTarget = null; K.hideTip();
      const R = globeR(); const k = 57.3 / Math.max(R, 60);
      rot[0] += dx * k; rot[1] = Math.max(-89, Math.min(89, rot[1] - dy * k)); kick();
    }
  });
  const up = e => { const was = pts.has(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; if (was && moved <= 3) click(e); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch0 = null; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; zlTarget = clampZ(zlTarget + d * 0.0022); interacted(); kick(); }, {passive: false});
  canvas.addEventListener('pointerleave', () => { he = null; if (hoverPin != null || hoverT) { hoverPin = hoverT = null; dirty = true; kick(); } canvas.style.cursor = ''; K.hideTip(); });
}
const clampZ = z => Math.max(ZMIN, Math.min(ZMAX, z));
function hitAt(e) {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, bd = 14;
  for (const h of pinHits.concat(bodyHits)) { const d = Math.hypot(h.x - x, h.y - y) - (h.r || 0); if (d < bd) { bd = d; best = h; } }
  return best;
}
const years = r => `${dateLabel(tOfY(r.a))} to ${r.b >= 2024 ? 'today' : dateLabel(tOfY(r.b))}`;
function terrAt(e) {                         // the state under the pointer, on the globe of the last 5,400 years
  if (!terrNow || !view3) return [];
  const r = canvas.getBoundingClientRect(), ll = Terr.unproject(e.clientX - r.left, e.clientY - r.top, view3);
  return ll ? Terr.find(terrNow, ll) : [];
}
const terrTip = T => { const r = T[0], more = T.slice(1).filter(x => x.n !== r.n && x.n !== r.grp); return `<div class="tt">${K.esc(r.n)}</div><div class="tm">${r.grp && r.grp !== r.n ? 'Part of ' + K.esc(r.grp) + ' · ' : ''}about ${K.esc(years(r))}</div>${r.no ? `<div class="tx">${K.esc(r.no)}</div>` : ''}${more.length ? `<div class="tx">Also held or claimed by ${K.esc(more.map(x => x.n).join(' and '))}.</div>` : ''}`; };
const picOf = g => g && MEDIA.pins[g] ? `<img class="tpic" src="${K.esc(MEDIA.pins[g])}" alt="">` : '';
let hoverT = null, hq = 0, he = null;
function hover(e) { he = e; if (!hq) hq = requestAnimationFrame(() => { hq = 0; if (he) hoverNow(he); }); }
function hoverNow(e) {
  const h = hitAt(e), T = h ? [] : terrAt(e);
  canvas.style.cursor = h || T.length ? 'pointer' : 'grab';
  const id = h ? h.key : null;
  if (id !== hoverPin || (T[0] || null) !== hoverT) { hoverPin = id; hoverT = T[0] || null; dirty = true; kick(); }
  if (e.pointerType !== 'mouse') return;
  if (h) K.showTip(e, `${picOf(h.g)}<div class="tt">${K.esc(h.n)}</div>${h.d ? `<div class="tx">${K.esc(h.d)}</div>` : ''}<div class="tm">${h.place != null ? 'Click for more' : 'Click to read on Grokipedia'}</div>`);
  else if (T.length) K.showTip(e, terrTip(T) + '<div class="tm">Click to read on Grokipedia</div>'); else K.hideTip();
}
function click(e) {
  const h = hitAt(e), mouse = e.pointerType === 'mouse';
  K.hideTip(); if (mark) { mark = null; kick(); }
  if (!h) {
    const T = terrAt(e); if (!T.length) { hidePop(); return; }
    if (mouse) { hidePop(); window.open(K.gkUrl(T[0].g), '_blank', 'noopener'); return; }
    const r = canvas.getBoundingClientRect(); hoverT = T[0]; kick();
    popAt(`${terrTip(T).replace('class="tt"', 'class="pn"')}<a class="xgk" href="${K.gkUrl(T[0].g)}" target="_blank" rel="noopener">Read on Grokipedia ↗</a>`, e.clientX - r.left, e.clientY - r.top); return;
  }
  if (h.place != null) { const p = UPINS.find(u => u.id === h.place) || placeSel; if (p) placeCard(p); return; }
  if (mouse && h.g) { hidePop(); window.open(K.gkUrl(h.g), '_blank', 'noopener'); return; }
  showPop(h, e);
}
function popAt(html, x, y) {
  const pop = document.getElementById('xpop'); pop.classList.remove('pl');
  pop.innerHTML = `<button class="ib" aria-label="Close">×</button>${html}`; pop.hidden = false;
  pop.style.left = Math.min(W - 270, Math.max(10, x + 14)) + 'px'; pop.style.top = Math.min(H - pop.offsetHeight - 10, Math.max(10, y - 20)) + 'px';
  pop.querySelector('.ib').onclick = hidePop;
}
function showPop(h) {
  popAt(`${picOf(h.g)}<div class="pn">${K.esc(h.n)}</div>${h.d ? `<p>${K.esc(h.d)}</p>` : ''}<a class="xgk" href="${K.gkUrl(h.g)}" target="_blank" rel="noopener">Read on Grokipedia ↗</a>${h.pin != null && zl > 3.3 ? `<button class="zin" data-pin="${h.pin}">Zoom in</button>` : ''}`, h.x, h.y);
}
function hidePop() { const p = document.getElementById('xpop'); if (p) { p.hidden = true; p.classList.remove('pl'); } }
function focusPin(i) {
  const ll = pinLL(cur, i, curTime()) || null;
  hidePop();
  if (!ll) { const p = cur.pins[i]; if (p) window.open(K.gkUrl(p.g), '_blank', 'noopener'); return; }
  rotTarget = [-ll[0], -ll[1]]; zlTarget = Math.min(zlTarget, 3.35); if (zlTarget > 3.9) zlTarget = 3.35; interacted(); kick();
}

/* ---------------- globe or graph ---------------- */
let xmode = 'current';
X.setMode = function (m, key) {
  if (!built) build();
  const changed = m !== xmode;
  xmode = m;
  const root = document.getElementById('v-explore'); root.dataset.xm = m;
  $$('#xmode [data-xm]').forEach(a => { const on = a.dataset.xm === m; a.classList.toggle('on', on); if (on && innerWidth <= 760) a.parentNode.scrollLeft = a.offsetLeft - 60; });
  if (m === 'current') {
    hidePop(); stopPlay();
    if (window.KGraph) KGraph.hide();
    Current.mount(document.getElementById('cur'));
    if (visible) Current.show();
    return;
  }
  if (window.Current) Current.hide();
  if (m !== 'tech') Tech.hide();
  if (m !== 'people') Figures.hide();
  if (m === 'species' || m === 'tech' || m === 'people') {
    hidePop(); stopPlay();
    if (window.KGraph) KGraph.hide();
    if (m === 'tech') Tech.show(document.getElementById('tec'), key); else if (m === 'people') Figures.show(document.getElementById('figv'), key); else Species.show(document.getElementById('sp'), key);
    return;
  }
  if (m === 'graph') {
    hidePop(); stopPlay();
    KGraph.mount(document.getElementById('kg'), graphApi());
    KGraph.show(key || null);
    if (STOPS.length) KGraph.setTime(pos, curTime());
  } else {
    if (window.KGraph) KGraph.hide();
    loadLife(); loadMedia();
    if (changed) { resize(); kick(); }
  }
};
X.mode = () => xmode;
X.graphFind = (q, n) => window.KGraph ? KGraph.find(q, n) : [];
X.loadGraph = () => { if (!window.KGraph) return null; if (!built) build(); KGraph.mount(document.getElementById('kg'), graphApi()); return KGraph.load(); };
function graphApi() {
  return {K, NOW, posOf, timeAt, dateLabel, short: x => num(x), stopDate, stops: () => STOPS,
    setPos: p => { animatePos(p); },
    goStop: id => { location.hash = id; },
    setHash: h => K.setHash(h),
    goGlobe: (ll, name) => { placeSel = {id: 'g:' + ll.join(), n: name, a: '', ll, g: null}; location.hash = cur ? cur.id : 'explore'; setTimeout(() => { flyTo(ll); }, 60); }};
}
function flyTo(ll) { rotTarget = [-ll[0], -Math.max(-60, Math.min(60, ll[1]))]; zlTarget = Math.min(zlTarget, 3.6); if (zlTarget < 2.9) zlTarget = 3.2; if (zlTarget > 3.9) zlTarget = 3.6; interacted(); kick(); }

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
  if (!autoSpin && performance.now() - lastInteract > 12000 && !playing && earthState(curTime()).slice !== 0) autoSpin = true;
  if (autoSpin && zl < 7 && !rotTarget) { rot[0] += 0.0027 * dt; moving = true; }
  draw();
  if (moving || playing) raf = requestAnimationFrame(frame); else lastFrame = 0;
}

/* ---------------- drawing ---------------- */
function globeR() { return RE * (VH * 0.5) / Math.pow(10, zl); }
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
  ctx.clearRect(0, 0, W, H);                      // the globe itself is on the canvas below
  pinHits = []; bodyHits = []; view3 = null; terrNow = null;
  const ppk = (VH * 0.5) / Math.pow(10, zl);       // pixels per km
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
  const SX = x => W / 2 + (x - cx) * ppk, SYp = y => CY + (y - cy) * ppk;

  const early = !t.pre && t.tb < 380000, dark = !t.pre && t.tb >= 380000 && t.tb < 2e8;
  // background stars (not before stars existed, not after they die)
  const starA = t.pre || t.tb < 1.5e8 ? 0 : T > 1e14 ? Math.max(0, 1 - (Math.log10(T) - 14) / 2) : 1;
  if (starA > 0 && zl < 21) {
    ctx.fillStyle = '#fff';
    const eR = zl < 6 && earthState(t).exists ? globeR() * 1.02 : 0;
    for (const [x, y, s, a] of SKY) { if (eR && Math.hypot(x * W - W / 2, y * H - CY) < eR) continue; ctx.globalAlpha = (0.12 + a * 0.35) * starA * (1 - smooth(19, 21, zl)); ctx.fillRect(x * W, y * H, s, s); }
    ctx.globalAlpha = 1;
  }
  if (t.pre) { drawPre(); emptyCheck(t, {}); glOff(); drawScale(ppk); return; }
  if (early) { drawPlasma(t); emptyCheck(t, {}); glOff(); drawScale(ppk); return; }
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
  if (!st.exists || RE * ppk < 12) glOff();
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
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', W / 2, CY);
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
/* borders and names of the states of the time */
function drawStates(sat, R) {
  ctx.beginPath(); Terr.trace(ctx, Terr.borders(terrNow, sea), view3);
  ctx.strokeStyle = sat ? 'rgba(255,255,255,.5)' : 'rgba(12,14,16,.75)'; ctx.lineWidth = R > 700 ? 1.2 : 0.8; ctx.stroke();
  if (hoverT && terrNow.t.includes(hoverT)) { ctx.beginPath(); Terr.trace(ctx, Terr.outline(hoverT), view3); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke(); }
  if (mark && mark.s) { const L = terrNow.t.filter(r => r.n === mark.s); if (L.length) { ctx.beginPath(); for (const r of L) Terr.trace(ctx, Terr.outline(r), view3); ctx.strokeStyle = '#f2cf7a'; ctx.lineWidth = 2.6; ctx.stroke(); } }
  const k = R * Math.PI / 180, taken = []; let n = 0, rank = 0;
  const mb = mark && markBox(); if (mb) taken.push(mb.box);
  (cur && cur.pins || []).forEach(p => { if (p.off) return; const q = Terr.project(p.ll, view3); if (q[2]) taken.push([q[0] - 18, q[1] - 18, q[0] + 24 + p.n.length * 6.6, q[1] + 18]); });   // leave the pins readable
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const r of terrNow.t) {
    if (n > 70) break;
    const px = r.w * k, size = Math.max(11, Math.min(16, Math.round(px / 13))); if (px < (rank++ < 14 ? 14 : 30)) continue;      // the largest states keep their names when seen from afar
    const q = Terr.project(r.ll, view3); if (!q[2] || q[0] < -60 || q[1] < -20 || q[0] > W + 60 || q[1] > H + 20) continue;
    const name = r.n.replace(/ \(.*\)$/, ''), f = `600 ${size}px Inter, system-ui, sans-serif`;
    const w = r['m' + size] || (r['m' + size] = tw(name, f)); if (w > px * 1.6 + (rank < 15 ? 70 : 18)) continue;
    const b = [q[0] - w / 2 - 3, q[1] - size / 2 - 2, q[0] + w / 2 + 3, q[1] + size / 2 + 2];
    if (taken.some(x => b[0] < x[2] && b[2] > x[0] && b[1] < x[3] && b[3] > x[1])) continue;
    taken.push(b); n++;
    ctx.font = f; ctx.strokeStyle = 'rgba(8,10,12,.72)'; ctx.lineWidth = 3; ctx.strokeText(name, q[0], q[1]); ctx.fillStyle = r === hoverT ? '#fff' : 'rgba(255,255,255,.92)'; ctx.fillText(name, q[0], q[1]);
  }
}
/* a round picture of a place, once it has loaded */
const PICS = {};
function pic(g) {
  const u = MEDIA.pins[g]; if (!u) return null;
  if (!PICS[g]) { const im = PICS[g] = new Image(); im.onload = () => { im.ok = im.naturalWidth > 0; kick(); }; im.src = u; }
  return PICS[g].ok ? PICS[g] : null;
}
/* without WebGL 2, and for the tiny Earth seen from far away */
function flatEarth(ex, ey, R, st, t) {
  const T = t.T;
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
    if (st.borders && !terrNow && BORDERS && R > 90) { ctx.beginPath(); path(BORDERS); ctx.strokeStyle = 'rgba(245,245,245,.16)'; ctx.lineWidth = 0.5; ctx.stroke(); }
    if (st.lava) drawLava(T, ctx, path, 1.2);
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
}
/* The globe. Land, ice and territories are painted once onto a flat map, which WebGL wraps round the sphere, so turning it costs almost nothing. */
let GLE, glOn = false, terrNow = null, view3 = null, PC = null, paintKey = null, paintAt = 0, paintWait = 0;
function glOff() {
  if (glOn) { document.getElementById('xgl').style.visibility = 'hidden'; glOn = false; }
  viewUI(false);
}
let vKey = '';
function viewUI(on, note) {
  const k = on + uview + (note || ''); if (k === vKey) return; vKey = k;
  const v = document.getElementById('xview'); v.hidden = !on; v.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.uv === uview); b.setAttribute('aria-pressed', b.dataset.uv === uview); });
  document.getElementById('xvn').textContent = on && note || '';
}
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const LANDC = {};
function landMap(w) {                      // today's land, gray, on a flat map
  if (LANDC[w] || !COAST[0]) return LANDC[w];
  const c = cv(w, w / 2), x = c.getContext('2d'), p = d3.geoPath(d3.geoEquirectangular().translate([w / 2, w / 4]).scale(w / 2 / Math.PI).precision(0.3), x);
  x.fillStyle = '#6c6c69'; x.beginPath(); p(COAST[0]); x.fill();
  return (LANDC[w] = c);
}
let SEA = null;
function sea(lo, la) {                     // is there sea within a quarter of a degree or so?
  if (!SEA) { const l = landMap(2048); if (!l) return false; const c = cv(1440, 720), x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(l, 0, 0, 1440, 720); const d = x.getImageData(0, 0, 1440, 720).data; SEA = new Uint8Array(1440 * 720); for (let i = 0; i < SEA.length; i++) SEA[i] = d[i * 4 + 3] < 200 ? 1 : 0; }
  const x = Math.floor((lo + 180) * 4), y = Math.floor((90 - la) * 4);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (SEA[Math.max(0, Math.min(719, y + b)) * 1440 + (x + a + 1440) % 1440]) return true;
  return false;
}
function paintEarth(st, t, sat) {
  const T = t.T, terr = st.slice === 0 && !sat, w = dragging || posTarget != null ? 1024 : GLE.big ? 4096 : 2048;
  if (st.slice != null && !COAST[st.slice]) return;                 // keep the last picture until the new one is here
  const sch = st.schematic ? st.schematic + (st.schematic === 'early' ? Math.round(-T / 1e8) : Math.round(T / 5e7)) : '';
  const key = [st.slice, sch, st.lava && Math.round(T / 2e7), st.snow, st.ice.join('/'), st.lgm, st.ocean, st.land, sat, terr && terrNow ? terrNow.y : ''].join('|');
  if (paintKey && paintKey.k === key && paintKey.w >= w) return;
  const now = performance.now(); if (paintKey && w === 1024 && now - paintAt < 60) { if (!paintWait) paintWait = setTimeout(() => { paintWait = 0; kick(); }, 70); return; }
  paintAt = now; paintKey = {k: key, w};
  const h = w / 2; if (!PC || PC.width !== w) PC = cv(w, h);
  const c = PC.getContext('2d'), p = d3.geoPath(d3.geoEquirectangular().translate([w / 2, h / 2]).scale(w / 2 / Math.PI).precision(0.3), c), s = w / 2048;
  const fill = (g, col) => { c.beginPath(); p(g); c.fillStyle = col; c.fill(); };
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h);
  if (sat) { if (st.lgm) { fill(LANDBRIDGE, '#5d5c40'); fill(LGM, 'rgba(228,234,240,.88)'); } GLE.paint(PC); return; }
  if (terr) {
    if (terrNow) { Terr.paint(c, terrNow, w); c.globalCompositeOperation = 'destination-in'; c.drawImage(landMap(w), 0, 0); }
    c.globalCompositeOperation = 'destination-over'; if (st.lgm) fill(LANDBRIDGE, '#6c6c69'); c.drawImage(landMap(w), 0, 0); c.fillStyle = '#10273b'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
  } else {
    c.fillStyle = st.ocean; c.fillRect(0, 0, w, h);
    const land = st.lava ? null : st.schematic ? schematicLand(st.schematic, T) : COAST[st.slice];
    if (land) {                                                     // a light coast first, then the land over it, so that seams between plates do not show
      const col = st.snow ? '#d9dde2' : st.land; c.lineJoin = 'round';
      c.beginPath(); p(land); c.strokeStyle = st.snow ? '#eef1f4' : st.edge; c.globalAlpha = 0.45; c.lineWidth = 2.6 * s; c.stroke(); c.globalAlpha = 1;
      c.fillStyle = c.strokeStyle = col; c.fill(); c.lineWidth = 0.9 * s; c.stroke();
    }
    if (st.lava) drawLava(T, c, p, 1.6 * s);
  }
  if (!terr) for (const [pole, deg] of st.ice) for (const [f, a] of [[1, 0.14], [0.85, 0.18], [0.7, 0.22], [0.55, 0.26]]) fill(d3.geoCircle().center([0, pole]).radius(deg * f)(), `rgba(214,222,232,${a})`);
  if (st.lgm) fill(LGM, 'rgba(214,222,232,.6)');
  if (st.snow) { c.fillStyle = 'rgba(206,214,224,.6)'; c.fillRect(0, 0, w, h); }
  GLE.paint(PC);
}
const rgb = s => { const m = s.match(/[\d.]+/g).map(Number); return [m[0] / 255, m[1] / 255, m[2] / 255]; };
let CL = null;                             // today's coast as quick lines
function drawEarth(ex, ey, R, st, t) {
  const T = t.T;
  proj.translate([ex, ey]).scale(R).rotate([rot[0], rot[1], 0]);
  if (GLE === undefined && R >= 12) { try { GLE = Current.earth(document.getElementById('xgl'), () => kick()); } catch (e) { console.warn(e); GLE = null; } }
  const modern = st.slice === 0, sat = modern && uview === 'sat', yr = yearOf(T);
  view3 = {cx: ex, cy: ey, R, rot, W, H};
  if (modern && T < 100) terrNow = Terr.at(Math.floor(yr + 0.05), kick, dragging || posTarget != null);
  if (R >= 12) viewUI(modern && zl < 5.4, uview !== 'terr' ? '' : yr < Terr.MIN ? 'No states are known this early, so the land is gray.' : T > 0.5 ? 'Today’s borders. Nobody knows the future ones.' : terrNow ? `Borders around ${dateLabel(tOfY(terrNow.y))}` : '');
  if (GLE && R >= 12) {
    if (!glOn) { document.getElementById('xgl').style.visibility = 'visible'; glOn = true; }
    paintEarth(st, t, sat);
    GLE.draw(ex, ey, R, rot, !paintKey ? 2 : modern ? sat ? st.lgm ? 4 : 0 : 6 : 5, H, GDPR, st.rim && !modern ? rgb(st.rim) : null);
    ctx.lineJoin = 'round';
    if (modern && !sat && R > 700 && COAST[0]) {     // close up, a sharp coast over the painted one
      CL = CL || Terr.lines(COAST[0].coordinates.map(q => [].concat(...q[0])));
      ctx.beginPath(); Terr.trace(ctx, CL, view3); ctx.strokeStyle = 'rgba(12,20,28,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
  } else flatEarth(ex, ey, R, st, t);
  if (terrNow && R > 90 && COAST[0]) drawStates(sat, R);
  if (mark && posTarget == null && (yr < mark.a || yr > mark.b)) mark = null;       // another time than theirs
  const mb = mark && R > 90 ? markBox() : null;
  if (st.label && R > 60) label(ex, ey + R + 22, st.label, 0.7, 'center');
  // the places of this moment, with a picture where there is room
  if (cur && R > 40) {
    const big = [], used = mb ? [mb.box] : [], late = [], clash = b => used.some(x => b[0] < x[2] && b[2] > x[0] && b[1] < x[3] && b[3] > x[1]);
    (cur.pins || []).forEach((p, i) => {
      const ll = pinLL(cur, i, t); if (!ll) return; const q = Terr.project(ll, view3); if (!q[2]) return;
      const [x, y] = q, key = cur.id + ':' + i, hov = hoverPin === key;
      const im = R > 115 && !big.some(b => Math.hypot(b[0] - x, b[1] - y) < 42) && !(mb && clash([x - 19, y - 19, x + 19, y + 19])) ? pic(p.g) : null, r = im ? hov ? 22 : 17 : 3.4;
      if (im) {
        big.push([x, y]);
        const m = Math.min(im.naturalWidth, im.naturalHeight);
        ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip(); ctx.drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, x - r, y - r, 2 * r, 2 * r); ctx.restore();
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.strokeStyle = '#0b0b0c'; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = '#dcb866'; ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(220,184,102,.25)'; ctx.beginPath(); ctx.arc(x, y, hov ? 10 : 7.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#dcb866'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.strokeStyle = '#0b0b0c'; ctx.lineWidth = 1; ctx.stroke();
      }
      used.push([x - r, y - r, x + r, y + r]); late.push({x, y, r, n: p.n, hov});
      pinHits.push({x, y, r: im ? r - 6 : 0, n: p.n, d: p.d, g: p.g, pin: i, key});
    });
    for (const o of late.sort((a, b) => b.hov - a.hov)) {              // its name to the right, left, below or above, where it is free
      const w = tw(o.n, '500 12px system-ui, -apple-system, "Segoe UI", sans-serif'), at = [[o.x + o.r + 6, o.y + 4], [o.x - o.r - 6 - w, o.y + 4], [o.x - w / 2, o.y + o.r + 14], [o.x - w / 2, o.y - o.r - 6]];
      const q = at.find(a => a[0] > 4 && a[0] + w < W - 4 && !clash([a[0], a[1] - 10, a[0] + w, a[1] + 3])) || (o.hov ? at[0] : null); if (!q) continue;
      used.push([q[0], q[1] - 10, q[0] + w, q[1] + 3]); label(q[0], q[1], o.n, o.hov ? 1 : 0.95, 'left', true);
    }
  }
  if (R > 40) drawPlaces(t);
  if (mb) {
    ctx.beginPath(); ctx.arc(mb.x, mb.y, 5.5, 0, 7); ctx.fillStyle = '#f2cf7a'; ctx.fill(); ctx.strokeStyle = '#15130d'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = MARKF; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,10,12,.85)'; ctx.lineWidth = 3.5;
    ctx.strokeText(mark.n, mb.tx, mb.y); ctx.fillStyle = '#ffe3a3'; ctx.fillText(mark.n, mb.tx, mb.y); ctx.textBaseline = 'alphabetic';
  }
}
/* the home of the person picked in the list: its dot, and its name to the right or, at the edge, to the left */
const MARKF = '600 13px Inter, system-ui, sans-serif';
function markBox() {
  const [x, y, on] = Terr.project(mark.ll, view3); if (!on) return null;
  const w = tw(mark.n, MARKF), tx = x + 11 + w > W - 6 && x - 11 - w > 6 ? x - 11 - w : x + 11;
  return {x, y, tx, box: [Math.min(x - 8, tx - 3), y - 10, Math.max(x + 8, tx + w + 3), y + 10]};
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
function drawLava(T, ctx, path, lw) {
  const r = rng(41), heat = 1 - smooth(-4.54e9, -4.42e9, T);
  ctx.strokeStyle = `rgba(255,${120 + heat * 60},60,${0.35 + heat * 0.4})`; ctx.lineWidth = lw;
  for (let i = 0; i < 70; i++) {
    let lon = r() * 360 - 180, lat = r() * 160 - 80; const line = [[lon, lat]];
    for (let j = 0; j < 8; j++) { lon += (r() - 0.5) * 18; lat += (r() - 0.5) * 12; line.push([lon, Math.max(-85, Math.min(85, lat))]); }
    ctx.beginPath(); path({type: 'LineString', coordinates: line}); ctx.stroke();
  }
}
let zKey = '';
function drawScale(ppk) {
  const km = Math.pow(10, zl) * 0.4;
  let txt;
  if (km < 1e6) txt = num(Math.round(km / Math.pow(10, Math.floor(Math.log10(km)))) * Math.pow(10, Math.floor(Math.log10(km)))) + ' km';
  else if (km < 0.05 * LY) txt = (km / AU < 10 ? (km / AU).toFixed(1) : Math.round(km / AU).toLocaleString('en-US')) + ' × Earth–Sun distance';
  else txt = num(km / LY) + ' light years';
  let best = 0; ZOOMS.forEach(([, v], i) => { if (Math.abs(v - zl) < Math.abs(ZOOMS[best][1] - zl)) best = i; });
  if (best + txt === zKey) return; zKey = best + txt;
  const z = document.getElementById('xzoom'); z.title = 'Across: ' + txt; z.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === best));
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
