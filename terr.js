/* knowledge — states and empires through time (data/terr, from the Cliopatria dataset), and quick lines on a globe.
   Explore → Universe paints the territories once per year onto a flat map that WebGL wraps round the globe,
   and draws only the borders and names again while the globe turns. */
window.Terr = (function () {
  'use strict';
  const R = Math.PI / 180;
  const COL = ['#b5654a', '#5b8a72', '#c79a45', '#6a7fb0', '#a0688f', '#7d9a4a', '#4f93a3', '#c2776f', '#8c78b8', '#b0894f', '#5f9a5a', '#4d78a0', '#b8607f', '#8f8f52'];
  const DISPUTED = {
    'Russian-occupied territories': 'Disputed: held by Russia, and Ukraine’s under international law.',
    'Cyprus Condominium': 'Disputed between the empires that shared or claimed it.',
    'Halych-Volhynia occupation': 'Disputed: occupied by its neighbours at this time.',
    'Tangier International Zone': 'Run by several countries together.'};
  let IX = null, asked = false; const Y = {}; let last = null;
  const MIN = -3400;

  /* ---------- quick lines: points are turned into 3D once, then a frame is one multiplication per point ---------- */
  function lines(list, closed) {          // list of flat [lon, lat, …] → pieces of at most 48 points with a bounding circle
    const out = [];
    for (const f of list) {
      const n = f.length / 2, m = closed ? n + 1 : n;
      for (let s = 0; s < m - 1; s += 47) {
        const k = Math.min(48, m - s), p = new Float32Array(k * 3); let a = 0, b = 0, c = 0;
        for (let i = 0; i < k; i++) { const j = (s + i) % n, lo = f[j * 2] * R, la = f[j * 2 + 1] * R, q = Math.cos(la); p[i * 3] = q * Math.cos(lo); p[i * 3 + 1] = q * Math.sin(lo); p[i * 3 + 2] = Math.sin(la); a += p[i * 3]; b += p[i * 3 + 1]; c += p[i * 3 + 2]; }
        const h = Math.hypot(a, b, c) || 1; a /= h; b /= h; c /= h; let w = 0;
        for (let i = 0; i < k; i++) w = Math.max(w, Math.hypot(p[i * 3] - a, p[i * 3 + 1] - b, p[i * 3 + 2] - c));
        out.push({p, a, b, c, w});
      }
    }
    return out;
  }
  /* v: {cx, cy, R, rot, W, H}. Adds the visible part of the lines to the current path. */
  function trace(ctx, L, v) {
    const cl = Math.cos(v.rot[0] * R), sl = Math.sin(v.rot[0] * R), cp = Math.cos(v.rot[1] * R), sp = Math.sin(v.rot[1] * R), Q = v.R;
    for (const s of L) {
      const d = (s.a * cl - s.b * sl) * cp - s.c * sp; if (d < -s.w) continue;
      const X = v.cx + Q * (s.a * sl + s.b * cl), Z = v.cy - Q * ((s.a * cl - s.b * sl) * sp + s.c * cp), w = s.w * Q;
      if (X < -w || Z < -w || X > v.W + w || Z > v.H + w) continue;
      if (w < 0.7) continue;
      const p = s.p; let on = false, lx = 0, ly = 0;
      for (let i = 0; i < p.length; i += 3) {
        const a = p[i], b = p[i + 1], c = p[i + 2], f = a * cl - b * sl;
        if (f * cp - c * sp <= 0) { on = false; continue; }
        const x = v.cx + Q * (a * sl + b * cl), y = v.cy - Q * (f * sp + c * cp);
        if (!on) { ctx.moveTo(x, y); on = true; lx = x; ly = y; }
        else if (i === p.length - 3 || Math.abs(x - lx) + Math.abs(y - ly) > 1.2) { ctx.lineTo(x, y); lx = x; ly = y; }
      }
    }
  }
  /* closed shapes to fill: points behind the globe's edge are laid along it */
  function split(f, open) {                     // long straight edges follow the shortest way round the globe
    const n = f.length / 2, out = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = f[i * 2], b = f[i * 2 + 1], c = f[j * 2], d = f[j * 2 + 1]; out.push(a, b); if (open && !j) break;
      const q = Math.cos(b * R), s = Math.cos(d * R), A = [q * Math.cos(a * R), q * Math.sin(a * R), Math.sin(b * R)], B = [s * Math.cos(c * R), s * Math.sin(c * R), Math.sin(d * R)], m = Math.min(90, Math.floor(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) / 0.026));
      for (let k = 1; k < m; k++) { const t = k / m, x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t, z = A[2] + (B[2] - A[2]) * t; out.push(Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R); }
    }
    return out;
  }
  function area(f) {                      // flat [lon, lat, …] of one ring
    const n = f.length / 2, p = new Float32Array(n * 3); let a = 0, b = 0, c = 0, w = 0;
    for (let i = 0; i < n; i++) { const lo = f[i * 2] * R, la = f[i * 2 + 1] * R, q = Math.cos(la); a += p[i * 3] = q * Math.cos(lo); b += p[i * 3 + 1] = q * Math.sin(lo); c += p[i * 3 + 2] = Math.sin(la); }
    const h = Math.hypot(a, b, c) || 1; a /= h; b /= h; c /= h;
    for (let i = 0; i < n; i++) w = Math.max(w, Math.hypot(p[i * 3] - a, p[i * 3 + 1] - b, p[i * 3 + 2] - c));
    return {p, a, b, c, w};
  }
  function cover(ctx, s, v) {             // adds the shape to the current path; true if any of it can be seen
    const cl = Math.cos(v.rot[0] * R), sl = Math.sin(v.rot[0] * R), cp = Math.cos(v.rot[1] * R), sp = Math.sin(v.rot[1] * R), Q = v.R, p = s.p, e = s.a * cl - s.b * sl, w = s.w * Q;
    if (e * cp - s.c * sp < -s.w) return false;
    const X = v.cx + Q * (s.a * sl + s.b * cl), Y = v.cy - Q * (e * sp + s.c * cp); if (w < 0.5 || X < -w || Y < -w || X > v.W + w || Y > v.H + w) return false;
    let front = false; for (let i = 0; i < p.length && !front; i += 3) front = (p[i] * cl - p[i + 1] * sl) * cp - p[i + 2] * sp > 0; if (!front) return false;
    let lx = 0, ly = 0;
    for (let i = 0; i < p.length; i += 3) {
      const f = p[i] * cl - p[i + 1] * sl; let x = p[i] * sl + p[i + 1] * cl, y = f * sp + p[i + 2] * cp;
      if (f * cp - p[i + 2] * sp <= 0) { const h = Math.hypot(x, y) || 1; x /= h; y /= h; }
      x = v.cx + Q * x; y = v.cy - Q * y;
      if (!i) ctx.moveTo(x, y); else if (Math.abs(x - lx) + Math.abs(y - ly) > 0.9) ctx.lineTo(x, y); else continue;
      lx = x; ly = y;
    }
    ctx.closePath(); return true;
  }
  const project = (ll, v) => {            // [x, y, visible]
    const lo = (ll[0] + v.rot[0]) * R, la = ll[1] * R, cp = Math.cos(v.rot[1] * R), sp = Math.sin(v.rot[1] * R), q = Math.cos(la), a = q * Math.cos(lo), c = Math.sin(la);
    return [v.cx + v.R * q * Math.sin(lo), v.cy - v.R * (a * sp + c * cp), a * cp - c * sp > 0.05];
  };
  const unproject = (x, y, v) => {        // lon and lat under the pointer, or null beside the globe
    const a = (x - v.cx) / v.R, b = (v.cy - y) / v.R, r = a * a + b * b; if (r > 1) return null;
    const d = Math.sqrt(1 - r), cp = Math.cos(v.rot[1] * R), sp = Math.sin(v.rot[1] * R);
    const lo = Math.atan2(a, d * cp + b * sp) / R - v.rot[0];
    return [((lo + 540) % 360 + 360) % 360 - 180, Math.asin(Math.max(-1, Math.min(1, b * cp - d * sp))) / R];
  };

  /* ---------- data ---------- */
  function ask(cb) {
    if (asked) return; asked = true;
    fetch('data/terr/index.json').then(r => r.json()).then(j => { IX = j; cb(); }).catch(() => { asked = false; });
  }
  function read(j) {
    const U = IX.unit;
    return {y: j.y, t: j.t.map(([i, lo, la, w, col, grp, sh]) => {
      const n = IX.n[i]; let x0 = 999, y0 = 999, x1 = -999, y1 = -999;
      const polys = sh.map(rings => rings.map(d => { const f = new Float32Array(d.length); let x = 0, y = 0; for (let k = 0; k < d.length; k += 2) { x += d[k]; y += d[k + 1]; const a = f[k] = x / U, b = f[k + 1] = y / U; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; } return f; }));
      const no = DISPUTED[n[0]] || '';
      return {n: n[0], g: n[1], a: n[2], b: n[3], ll: [lo, la], w, col: no ? '#77756f' : COL[col % COL.length], grp, no, polys, bb: [x0, y0, x1, y1]};
    })};
  }
  /* the map for a calendar year: the last one before it. Returns what is loaded (or the previous map while it loads), null before the first states. */
  function at(yr, cb, hold) {
    if (yr < MIN) return null;
    ask(cb); if (!IX) return null;
    const ys = IX.years; let k = 0; while (k < ys.length - 1 && ys[k + 1] <= yr) k++;
    const y = ys[k];
    if (Y[y] && Y[y].t) return (last = Y[y]);
    if (!Y[y] && !hold) { Y[y] = {}; fetch(`data/terr/${y}.json`).then(r => r.json()).then(j => { Y[y] = read(j); cb(); }).catch(() => { delete Y[y]; }); }
    return last;
  }
  const inRing = (f, x, y) => { let c = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) { const yi = f[i + 1], yj = f[j + 1]; if ((yi > y) !== (yj > y) && x < (f[j] - f[i]) * (y - yi) / (yj - yi) + f[i]) c = !c; } return c; };
  function find(D, ll) {                  // every territory at a point, the smallest first
    const out = []; if (!D || !ll) return out;
    for (let k = D.t.length - 1; k >= 0; k--) { const t = D.t[k], b = t.bb; if (ll[0] < b[0] || ll[0] > b[2] || ll[1] < b[1] || ll[1] > b[3]) continue; if (t.polys.some(p => inRing(p[0], ll[0], ll[1]) && !p.slice(1).some(h => inRing(h, ll[0], ll[1])))) out.push(t); }
    return out;
  }
  /* colours on a flat map w × w/2; the caller cuts them to the land */
  function paint(c, D, w) {
    const s = w / 360, go = t => { c.beginPath(); for (const p of t.polys) for (const f of p) { for (let i = 0; i < f.length; i += 2) { const x = (f[i] + 180) * s, y = (90 - f[i + 1]) * s; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); } };
    c.lineJoin = 'round'; c.lineWidth = Math.max(2, w / 700);          // a wide edge first, so that no grey gap is left along the coast
    for (const t of D.t) { go(t); c.strokeStyle = t.col; c.stroke(); }
    for (const t of D.t) { go(t); c.fillStyle = t.col; c.fill('evenodd'); }
  }
  /* borders without the coast: a point with sea next to it is not on a border between lands */
  function borders(D, sea) {
    if (D.L) return D.L;
    const list = [];
    for (const t of D.t) for (const p of t.polys) for (const f of p) {
      const n = f.length / 2, co = i => sea(f[i * 2], f[i * 2 + 1]); let run = [], prev = co(0);
      for (let i = 1; i <= n; i++) { const j = i % n, c = co(j); if (prev && c) { if (run.length > 2) list.push(run); run = []; } else { if (!run.length) run.push(f[(i - 1) * 2], f[(i - 1) * 2 + 1]); run.push(f[j * 2], f[j * 2 + 1]); } prev = c; }
      if (run.length > 2) list.push(run);
    }
    return (D.L = lines(list));
  }
  const outline = t => t.L || (t.L = lines([].concat(...t.polys), true));
  return {lines, split, area, cover, trace, project, unproject, at, find, paint, borders, outline, MIN, get first() { return MIN; }};
})();
