/* knowledge — the topic graph
   Important topics on Grokipedia as points, sized by how many of the others they link to,
   coloured by category, joined where one page links to another. The time bar of the explorer
   filters it by era. Explore calls KGraph.mount(root, api) once, then show(), hide() and setTime(). */
(function () {
'use strict';
const G = window.KGraph = {};
let A = null, root = null, cv, ctx, W = 0, H = 0, DPR = 1;
let N = [], E = null, EORD = null, CATS = [], maxd = 1, BYK = {}, STOPREF = {};
let BYD = [], VIS = null;             // topics from least to most connected; which are on screen
let tr = null, zoomB = null, qt = null, mounted = false, shown = false, raf = 0, loading = null;
let pos = 0.8, T = 0, sel = null, hov = null, hiCats = new Set(), eraOn = true, arrange = 'cluster', morph = null;
let pending = null, lastPanelKey = '';
const WIN = 0.008;                   // half-width of the era window, in time-bar units

/* ---------------- data ---------------- */
G.load = () => loading || (loading = fetch('data/graph.json').then(r => r.json()).then(prep));
G.ready = () => N.length > 0;
function prep(j) {
  CATS = j.cats;
  N = j.nodes.map((a, i) => ({i, k: a[0], t: a[1] || a[0].replace(/_/g, ' '), c: a[2], s: a[3], e: a[4], cx: a[5], cy: a[6], d: a[7], ll: a[8], sl: a[9], v: a[10], app: a[11], nb: []}));
  N.forEach(n => { BYK[n.k] = n; n.lt = n.t.toLowerCase(); });
  const ed = j.edges, m = ed.length / 3;
  E = new Int32Array(m * 2);
  const w = new Uint8Array(m);
  for (let i = 0; i < m; i++) { const a = ed[3 * i], b = ed[3 * i + 1]; E[2 * i] = a; E[2 * i + 1] = b; w[i] = ed[3 * i + 2]; N[a].nb.push(b); N[b].nb.push(a); }
  maxd = Math.max(...N.map(n => n.d));
  // edges in order of importance, so a zoomed-out view can draw just the strongest
  const imp = new Float32Array(m);
  for (let i = 0; i < m; i++) imp[i] = Math.min(N[E[2 * i]].d, N[E[2 * i + 1]].d) * (w[i] > 1 ? 2 : 1);
  EORD = Uint32Array.from({length: m}, (_, i) => i).sort((a, b) => imp[b] - imp[a]);
  // the file counts years from 2026 (0 as an end means it is still going on); the app counts from this moment
  const at = s => { const y = s + 2026; return s > -12000 && s < 1000 ? Math.min((y < 0 ? y + 1 : y) - A.NOW, s > 0 ? 1e9 : -0.004) : s; };
  N.forEach(n => {
    if (n.s != null) { const one = n.e === n.s; n.s = at(n.s); if (one && n.s < 0) n.e = n.s; else if (n.e) n.e = at(n.e); }
    if (n.c === 0 && n.e === 0 && n.s != null && n.s < -130) n.e = n.s + 70;   // no recorded death: assume a typical lifespan
    n.r = 2.2 + 10 * Math.sqrt(n.d / maxd);
    n.ps = n.s == null ? null : A.posOf({T: n.s});
    n.pe = n.e == null ? null : A.posOf({T: n.e});
    n.nb.sort((a, b) => N[b].d - N[a].d);
  });
  N.forEach(n => { n.x = n.cx; n.y = n.cy; });
  // each topic's closest links, for when you zoom in: pages that link both ways, near it in the layout, and not linked to everything
  const both = new Set(); for (let i = 0; i < m; i++) if (w[i] > 1) both.add(E[2 * i] * 8192 + E[2 * i + 1]);
  N.forEach(n => {
    const sc = j => { const b = N[j]; return (both.has(n.i * 8192 + j) || both.has(j * 8192 + n.i) ? 2 : 1) / Math.sqrt(b.d + 20) / (1 + Math.hypot(b.cx - n.cx, b.cy - n.cy) / 60); };
    n.near = n.nb.map(j => [sc(j), j]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]);
    n.set = new Set(n.nb);
  });
  BYD = N.slice().sort((a, b) => a.d - b.d);
  (A.stops() || []).forEach(s => {
    const add = g => { if (!g) return; const k = g.replace(/ /g, '_'); (STOPREF[k] = STOPREF[k] || []).includes(s) || STOPREF[k].push(s); };
    add(s.g); (s.pins || []).forEach(p => add(p.g));
  });
  buildTree(); status();
}
/* the timeline arrangement: oldest on the left, one lane per category, busier categories get taller lanes.
   The axis is spaced so each stretch holds about the same number of topics (year labels show how the scale
   changes), and the whole thing is shaped to fill the space on screen. */
function timelineLayout(aspect) {
  const dated = N.filter(n => n.s != null).sort((a, b) => a.s - b.s);
  const Ht = 2400, span = Ht * Math.max(1.1, Math.min(4, aspect)), K = 60;
  const bp = [];
  for (let i = 0; i <= K; i++) { const v = dated[Math.round(i * (dated.length - 1) / K)].s; if (!bp.length || v > bp[bp.length - 1]) bp.push(v); }
  const xOf = T => {
    if (T <= bp[0]) return -span / 2;
    if (T >= bp[bp.length - 1]) return span / 2;
    let i = 1; while (bp[i] < T) i++;
    const f = (T - bp[i - 1]) / (bp[i] - bp[i - 1]);
    return -span / 2 + ((i - 1 + f) / (bp.length - 1)) * span;
  };
  const cnt = CATS.map(() => 0); dated.forEach(n => cnt[n.c]++);
  const wt = cnt.map(c => c ? Math.pow(Math.max(c, 60), 0.42) : 0), tot = wt.reduce((a, b) => a + b, 0);
  const lanes = []; let y = -Ht / 2;
  wt.forEach(w => { const h = w / tot * Ht; lanes.push([y, y + h]); y += h; });
  // grow the points until the fullest lane is about half covered
  const area = CATS.map(() => 0); dated.forEach(n => { const r = 1.4 + 4.2 * Math.sqrt(n.d / maxd); area[n.c] += Math.PI * r * r; });
  TRF = Math.max(1, Math.min(7, Math.min(...lanes.map(([a, b], c) => area[c] ? Math.sqrt(0.42 * span * (b - a) / area[c]) : 99))));
  const cell = Math.max(12, 12 * TRF), grid = new Map();
  const hit = (x, yy, r) => {
    for (let gx = Math.floor((x - r - cell) / cell); gx <= Math.floor((x + r + cell) / cell); gx++)
      for (let gy = Math.floor((yy - r - cell) / cell); gy <= Math.floor((yy + r + cell) / cell); gy++)
        for (const o of grid.get(gx + ',' + gy) || []) if (Math.hypot(o.x - x, o.y - yy) < o.r + r + 0.6) return true;
    return false;
  };
  dated.slice().sort((a, b) => b.d - a.d).forEach(n => {
    const [y0, y1] = lanes[n.c], cy = (y0 + y1) / 2, half = (y1 - y0) / 2 - 14, r = trR(n);
    const x = xOf(n.s);
    let yy = cy;
    for (let k = 0; k < 900; k++) { yy = cy + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.2 * TRF; if (Math.abs(yy - cy) > half) { yy = cy + (Math.random() - 0.5) * 2 * half; break; } if (!hit(x, yy, r)) break; }
    n.tx = x; n.ty = yy;
    const kk = Math.floor(x / cell) + ',' + Math.floor(yy / cell); (grid.get(kk) || grid.set(kk, []).get(kk)).push({x, y: yy, r});
  });
  G.tl = {span, Ht, lanes, xOf, T0: bp[0], T1: bp[bp.length - 1]};
}
let TRF = 1;
const trR = n => (1.4 + 4.2 * Math.sqrt(n.d / maxd)) * TRF;     // size of a point in the timeline, in world units
function buildTree() { qt = d3.quadtree().x(n => n.x).y(n => n.y).addAll(N.filter(n => arrange === 'cluster' || n.s != null)); }

/* ---------------- era ---------------- */
// 0 not yet, 1 faint (ended, or timeless), 2 existed already, 3 from this era
function status() {
  const lo = pos - WIN, hi = pos + WIN, humans = T > -3e5;
  for (const n of N) {
    if (!eraOn) { n.st = 3; continue; }
    if (n.ps == null) { n.st = humans || n.c === 2 || n.c === 3 || n.c === 4 ? 1 : 0; continue; }
    if (n.ps > hi) { n.st = 0; continue; }
    const end = n.pe != null ? n.pe : n.ps;
    if (end >= lo) n.st = 3;
    else n.st = n.pe != null ? 1 : 2;
  }
}
G.setTime = function (p, t) {
  pos = p; T = t.T;
  if (!N.length) return;
  status(); kick(); panel();
};

/* ---------------- mount ---------------- */
G.mount = function (el, api) {
  if (mounted) return; mounted = true; A = api; root = el;
  root.innerHTML = `<canvas id="gc" aria-label="Graph of topics. Drag to move, scroll or pinch to zoom, click a point for details."></canvas>
  <div class="gi" id="gi"></div>
  <div class="gs2" id="gs2"></div>
  <div class="gz"><button data-z="in" title="Zoom in" aria-label="Zoom in">+</button><button data-z="out" title="Zoom out" aria-label="Zoom out">−</button><button data-z="fit" title="Show everything" aria-label="Show everything">⤢</button></div>
  <div class="gload" id="gload">Loading the graph…</div>`;
  cv = root.querySelector('#gc'); ctx = cv.getContext('2d');
  zoomB = d3.zoom().scaleExtent([0.15, 80]).on('zoom', e => { tr = e.transform; kick(); });
  d3.select(cv).call(zoomB).on('dblclick.zoom', null);
  cv.addEventListener('pointermove', e => { if (e.buttons) return; const n = nodeAt(e); if (n !== hov) { hov = n; kick(); } cv.style.cursor = n ? 'pointer' : 'grab'; if (n && e.pointerType === 'mouse') A.K.showTip(e, tipHtml(n)); else A.K.hideTip(); });
  cv.addEventListener('pointerleave', () => { hov = null; A.K.hideTip(); kick(); });
  cv.addEventListener('click', e => { const n = nodeAt(e); select(n ? n.k : null, false); });
  root.querySelector('.gz').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.z === 'fit') fit(true);
    else d3.select(cv).transition().duration(300).call(zoomB.scaleBy, b.dataset.z === 'in' ? 1.6 : 1 / 1.6);
  });
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-gk]'); if (a) { e.preventDefault(); select(a.dataset.gk, true); return; }
    const c = e.target.closest('[data-cat]'); if (c) { const i = +c.dataset.cat; hiCats.has(i) ? hiCats.delete(i) : hiCats.add(i); kick(); legend(); panel(true); return; }
    const o = e.target.closest('[data-opt]'); if (o) { option(o.dataset.opt); return; }
    const s = e.target.closest('[data-gstop]'); if (s) { e.preventDefault(); A.goStop(s.dataset.gstop); return; }
    const g = e.target.closest('[data-globe]'); if (g) { e.preventDefault(); const n = BYK[g.dataset.globe]; A.goGlobe(n.ll, n.t); return; }
    const t = e.target.closest('[data-when]'); if (t) { e.preventDefault(); const n = BYK[t.dataset.when]; A.setPos(n.ps); if (!eraOn) option('era'); return; }
  });
  new ResizeObserver(resize).observe(root);
};
G.show = function (key) {
  shown = true; root.hidden = false;
  if (key) pending = key;
  G.load().then(() => {
    const l = document.getElementById('gload'); if (l) l.remove();
    resize();
    if (!tr) fit(false);
    legend(); status();
    if (pending) { const k = pending; pending = null; select(k, true); } else panel(true);
    kick();
  }).catch(e => { console.error(e); const l = document.getElementById('gload'); if (l) l.textContent = 'The graph could not be loaded. Check your connection and reload.'; });
};
G.hide = function () { shown = false; if (root) root.hidden = true; if (A) A.K.hideTip(); };
function resize() {
  if (!cv) return;
  const r = root.getBoundingClientRect(); if (!r.width) return;
  DPR = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  kick();
}
/* the part of the screen not covered by the panels (all of it when there is no room for them) */
function plotArea() {
  const mob = W < 860, roomy = W - 680 > 420;
  const l = mob || !roomy ? 0 : 400, r = mob || !roomy ? 0 : 280, t = mob ? 100 : (arrange === 'time' ? 34 : 20), b = mob ? H * 0.42 + 80 : 90;
  return {l, r, t, b, w: W - l - r, h: H - t - b, cx: l + (W - l - r) / 2, cy: t + (H - t - b) / 2};
}
function fit(anim) {
  const a = plotArea();
  const box = arrange === 'cluster' ? [2100, 2100] : [G.tl.span * 1.03, G.tl.Ht * 1.02];
  const k = Math.min(a.w / box[0], a.h / box[1]);
  const t = d3.zoomIdentity.translate(a.cx, a.cy).scale(k);
  (anim ? d3.select(cv).transition().duration(600) : d3.select(cv)).call(zoomB.transform, t);
  tr = t;
}
function option(o) {
  if (o === 'era') { eraOn = !eraOn; status(); }
  if (o === 'arrange') {
    arrange = arrange === 'cluster' ? 'time' : 'cluster';
    if (arrange === 'time') { const a = plotArea(); timelineLayout(a.w / a.h); }
    const from = N.map(n => [n.x, n.y]), t0 = performance.now();
    morph = () => {
      const f = Math.min(1, (performance.now() - t0) / 900), e = f < .5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
      N.forEach((n, i) => { const tx = arrange === 'cluster' ? n.cx : (n.tx != null ? n.tx : n.cx), ty = arrange === 'cluster' ? n.cy : (n.ty != null ? n.ty : n.cy); n.x = from[i][0] + (tx - from[i][0]) * e; n.y = from[i][1] + (ty - from[i][1]) * e; });
      if (f >= 1) { morph = null; buildTree(); }
    };
    fit(true);
  }
  legend(); panel(true); kick();
}

/* ---------------- picking ---------------- */
function nodeAt(e) {
  if (!qt || !tr) return null;
  const r = cv.getBoundingClientRect(), [wx, wy] = tr.invert([e.clientX - r.left, e.clientY - r.top]);
  const n = qt.find(wx, wy, (radius({r: 12.2}) + 6) / tr.k);
  if (!n || alphaOf(n) < 0.1) return null;
  return Math.hypot(n.x - wx, n.y - wy) * tr.k <= radius(n) + 6 ? n : null;
}
const radius = n => arrange === 'time' ? Math.max(1.4, Math.min(18, trR(n) * tr.k)) : Math.max(1.3, n.r * Math.pow(tr.k, 0.55) * 0.9);
function select(k, fly) {
  const n = k ? BYK[k] : null;
  sel = n; hov = null; A.K.hideTip();
  if (n && fly) {
    if (arrange === 'time' && n.s == null) option('arrange');
    const k2 = Math.max(tr.k, arrange === 'time' ? 2.2 : 1.6), tx = arrange === 'cluster' ? n.cx : n.tx, ty = arrange === 'cluster' ? n.cy : n.ty;
    const a = plotArea();
    d3.select(cv).transition().duration(700).call(zoomB.transform, d3.zoomIdentity.translate(a.cx - tx * k2, a.cy - ty * k2).scale(k2));
  }
  A.setHash(n ? 'topic/' + n.k : 'topics');
  panel(true); kick();
}
G.select = k => { if (N.length) select(k, true); else pending = k; };
G.find = function (q, max) {
  if (!N.length) return [];
  const ws = q.toLowerCase().split(/\s+/).filter(Boolean); if (!ws.length) return [];
  const out = [];
  for (const n of N) {
    let sc = 0;
    for (const w of ws) { const i = n.lt.indexOf(w); if (i < 0) { sc = 0; break; } sc += i === 0 ? 3 : n.lt[i - 1] === ' ' ? 2.5 : 1; }
    if (sc) out.push([sc + n.d / maxd * 2 + (n.lt === q.toLowerCase() ? 5 : 0), n]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, max || 6).map(x => ({k: x[1].k, t: x[1].t, c: CATS[x[1].c].n, col: CATS[x[1].c].col, d: x[1].d}));
};

/* ---------------- drawing ---------------- */
function kick() { if (!raf && shown) raf = requestAnimationFrame(draw); }
function alphaOf(n) {
  let a = [0, 0.13, 0.42, 1][n.st];
  if (arrange === 'time' && n.s == null) return 0;
  if (hiCats.size && !hiCats.has(n.c)) a *= 0.22;
  const f = sel || hov;
  if (f && a > 0) { if (n === f || f.set.has(n.i)) a = Math.max(a, 0.95); else a *= 0.3; }
  return a;
}
function draw() {
  raf = 0;
  if (!shown || !W || !N.length) return;
  if (morph) morph();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#0b0b0c'; ctx.fillRect(0, 0, W, H);
  const k = tr.k, X = x => x * k + tr.x, Y = y => y * k + tr.y;
  const al = N.map(alphaOf);
  if (arrange === 'time') drawAxes(X, Y);
  // connections
  const focus = sel || hov;
  // only links between two topics on screen, and never more than about 1,500, so it stays readable and quick at any zoom
  const LINKS = 1500;
  VIS = VIS || new Uint8Array(N.length);
  for (const n of N) { const x = X(n.x), y = Y(n.y); VIS[n.i] = al[n.i] >= 0.12 && x > -20 && y > -20 && x < W + 20 && y < H + 20 ? 1 : 0; }
  ctx.lineWidth = 0.6;
  let drawn = 0;
  const strong = (max, ok, put) => { for (let q = 0, c = 0; q < EORD.length && c < max; q++) { const i = EORD[q], a = E[2 * i], b = E[2 * i + 1]; if (VIS[a] && VIS[b] && ok(N[a], N[b])) { put(N[a], N[b]); c++; drawn++; } } };
  const close = (per, ok, put) => { for (let q = BYD.length - 1; q >= 0 && drawn < LINKS; q--) { const n = BYD[q]; if (!VIS[n.i]) continue; let c = 0; for (const j of n.near) { if (c >= per || drawn >= LINKS) break; if (VIS[j] && ok(n, N[j])) { put(n, N[j]); c++; drawn++; } } } };
  // seen from far away, the strongest links overall; closer in, each topic's own closest few
  const far = Math.round(1400 * Math.max(0, Math.min(1, 1.6 - k))), per = Math.max(0, Math.min(5, Math.floor((k - 0.5) * 4)));
  if (hiCats.size) {
    const P = {}, put = (a, b) => { const c = a.c === b.c ? a.c : 'x', p = P[c] = P[c] || new Path2D(); p.moveTo(X(a.x), Y(a.y)); p.lineTo(X(b.x), Y(b.y)); }, ok = (a, b) => hiCats.has(a.c) && hiCats.has(b.c) && al[a.i] >= 0.3 && al[b.i] >= 0.3;
    strong(Math.max(far, 250), ok, put); close(Math.max(per, 2), ok, put);
    for (const c in P) { ctx.strokeStyle = c === 'x' ? '#d8d8d8' : CATS[c].col; ctx.globalAlpha = c === 'x' ? 0.3 : 0.2; ctx.stroke(P[c]); }
  } else if (arrange === 'cluster') {
    ctx.strokeStyle = '#c8c8c8'; ctx.beginPath();
    const put = (a, b) => { ctx.moveTo(X(a.x), Y(a.y)); ctx.lineTo(X(b.x), Y(b.y)); }, ok = () => true;
    if (far) strong(far, ok, put);
    if (per) close(per, ok, put);
    ctx.globalAlpha = (focus ? 0.35 : 1) * Math.min(0.22, 0.06 + 0.08 * Math.max(0, k - 0.6)); ctx.stroke();
  }
  if (focus) {
    ctx.lineWidth = 1; ctx.strokeStyle = CATS[focus.c].col; ctx.globalAlpha = 0.5; ctx.beginPath();
    const L = [...new Set(focus.near.concat(focus.nb.filter(j => VIS[j]).slice(0, 80), focus.nb.slice(0, 20)))];
    for (const j of L) { const b = N[j]; if (al[j] < 0.05) continue; ctx.moveTo(X(focus.x), Y(focus.y)); ctx.lineTo(X(b.x), Y(b.y)); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // points, small first so big ones sit on top
  const order = BYD.filter(n => { if (al[n.i] <= 0.01) return false; const x = X(n.x), y = Y(n.y); return x > -40 && y > -40 && x < W + 40 && y < H + 40; });
  for (const n of order) {
    const x = X(n.x), y = Y(n.y), r = radius(n);
    if (x < -r || y < -r || x > W + r || y > H + r) continue;
    ctx.globalAlpha = al[n.i];
    ctx.fillStyle = hiCats.size && !hiCats.has(n.c) ? '#777' : CATS[n.c].col;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    if (n === sel || n === hov) { ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  labels(order, al, X, Y);
  if (arrange === 'time') laneNames(X, Y);
}
function labels(order, al, X, Y) {
  const focus = sel || hov, placed = [];
  const cand = [];
  if (focus) { cand.push(focus); focus.nb.slice(0, 40).forEach(j => cand.push(N[j])); }
  for (let i = order.length - 1; i >= 0 && cand.length < 900; i--) { const n = order[i]; if (al[n.i] >= 0.4) cand.push(n); }
  let count = 0; const maxL = Math.round(Math.min(160, 26 + W * H / 9000));
  for (const n of cand) {
    if (count >= maxL) break;
    const x = X(n.x), y = Y(n.y), r = radius(n);
    if (x < -40 || y < -10 || x > W + 40 || y > H + 10) continue;
    const big = n === focus || n.d > maxd * 0.25;
    const fs = n === focus ? 15 : big ? 13 : 11.5;
    ctx.font = `${n === focus || big ? 600 : 500} ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const w = n['w' + fs] || (n['w' + fs] = ctx.measureText(n.t).width), bx = x - w / 2, by = y + r + 3;
    const box = [bx - 2, by - 1, bx + w + 2, by + fs + 2];
    if (n !== focus && placed.some(b => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
    placed.push(box); count++;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.globalAlpha = Math.min(1, al[n.i] + 0.15); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(11,11,12,.92)'; ctx.strokeText(n.t, bx, by);
    ctx.fillStyle = n === focus ? '#fff' : '#ececec'; ctx.fillText(n.t, bx, by);
  }
  ctx.globalAlpha = 1;
}
function laneNames(X, Y) {
  const {span, lanes} = G.tl, a = plotArea(), x0 = Math.max(a.l + 8, X(-span / 2));
  ctx.font = '700 10.5px system-ui, -apple-system, "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  lanes.forEach(([l0, l1], i) => {
    if (l1 - l0 < 1) return;
    const y = Math.max(Y(l0) + 13, 36); if (y > Y(l1) - 2 || y > H) return;
    const t = CATS[i].n.toUpperCase(), w = ctx.measureText(t).width;
    ctx.fillStyle = 'rgba(11,11,12,.85)'; ctx.fillRect(x0 - 4, y - 11, w + 8, 15);
    ctx.fillStyle = CATS[i].col; ctx.fillText(t, x0, y);
  });
}
function drawAxes(X, Y) {
  const {span, lanes, xOf, T0, T1} = G.tl, a = plotArea();
  const xs = T => X(xOf(T)), x0 = Math.max(a.l + 8, X(-span / 2));
  ctx.textBaseline = 'alphabetic';
  lanes.forEach(([l0, l1], i) => {
    if (l1 - l0 < 1) return;
    const y0 = Y(l0), y1 = Y(l1);
    if (y1 < 0 || y0 > H) return;
    if (i % 2) { ctx.fillStyle = 'rgba(255,255,255,.022)'; ctx.fillRect(0, y0, W, y1 - y0); }
  });
  ctx.globalAlpha = 1;
  const yrs = [-1e10, -4e9, -1e9, -5e8, -2.5e8, -6.6e7, -1e7, -2e6, -3e5, -1e5, -4e4, -1.2e4, -3000, -1000, -500, 0, 500, 1000, 1200, 1400, 1500, 1600, 1700, 1750, 1800, 1850, 1900, 1925, 1950, 1975, 2000, 2010, 2020];
  ctx.font = '500 11px system-ui, -apple-system, "Segoe UI", sans-serif'; ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1;
  let last = -1e9;
  for (const y of yrs) {
    const Tt = y < -1.2e4 ? y : (y < 0 ? y + 1 : y || 1) - A.NOW;
    if (Tt < T0 || Tt > T1) continue;
    const x = xs(Tt); if (x < a.l || x > W - a.r || x - last < 74) continue; last = x;
    ctx.beginPath(); ctx.moveTo(x, 24); ctx.lineTo(x, H); ctx.stroke();
    ctx.fillStyle = '#9a9a9a';
    ctx.fillText(y < -1.2e4 ? A.short(-y) + ' yrs ago' : y < 0 ? (-y).toLocaleString('en-US') + ' BC' : y === 0 ? '1 AD' : String(y), x, 18);
  }
  // the time on the bar, and the era window around it
  if (eraOn && T >= T0 && T <= T1) {
    const lo = A.timeAt(pos - WIN).T, hi = A.timeAt(pos + WIN).T, xn = xs(T);
    ctx.fillStyle = 'rgba(245,245,245,.055)'; ctx.fillRect(xs(lo), 24, Math.max(2, xs(hi) - xs(lo)), H);
    ctx.strokeStyle = 'rgba(245,245,245,.6)'; ctx.beginPath(); ctx.moveTo(xn, 24); ctx.lineTo(xn, H); ctx.stroke();
  }
}

/* ---------------- panels ---------------- */
function when(n) {
  const yr = T => { const y = Math.floor(A.NOW + T + 1e-6); return y <= 0 ? (1 - y).toLocaleString('en-US') + ' BC' : String(y); };
  const one = T => T > -10000 ? yr(T) : A.short(-T) + ' years ago';
  if (n.s == null) return '';
  if (n.c === 0 && n.pe != null) return n.e === 0 ? `Born ${yr(n.s)}` : `${yr(n.s)} – ${yr(n.e)}`;
  if (n.e != null && n.e !== n.s && n.e !== 0) return n.s > -10000 ? `${yr(n.s)} – ${yr(n.e)}` : `${A.short(-n.s)} to ${A.short(-n.e)} years ago`;
  return n.e === n.s ? one(n.s) : (n.s > -10000 ? 'From ' : '') + one(n.s);
}
function tipHtml(n) { const w = when(n); return `<div class="tt">${A.K.esc(n.t)}</div><div class="tm">${CATS[n.c].n}${w ? ' · ' + w : ''} · ${n.d} connections</div>`; }
function legend() {
  const el = document.getElementById('gs2'); if (!el) return;
  const cnt = CATS.map(() => [0, 0]);
  N.forEach(n => { if (n.st >= 2 || !eraOn) cnt[n.c][0]++; if (n.st === 3) cnt[n.c][1]++; });
  el.innerHTML = `<h3>Highlight</h3><div class="gcats">${CATS.map((c, i) => `<button data-cat="${i}" class="${hiCats.has(i) ? 'on' : ''}" title="Highlight ${c.n.toLowerCase()} and the connections between them"><i style="background:${c.col}"></i>${c.n}</button>`).join('')}</div>
  <div class="gopts"><button data-opt="arrange" class="${arrange === 'time' ? 'on' : ''}">${arrange === 'time' ? 'Arranged by time' : 'Arrange by time'}</button><button data-opt="era" class="${eraOn ? 'on' : ''}">${eraOn ? 'Filtered by era' : 'Showing all eras'}</button></div>
  <p class="gnote">${N.length.toLocaleString('en-US')} topics from Grokipedia. Size shows how many of the others each one links to. Pick several categories to see the links between them.</p>`;
}
function panel(force) {
  const el = document.getElementById('gi'); if (!el || !N.length) return;
  const key = sel ? 'n:' + sel.k : 'era:' + (eraOn ? Math.round(pos / 0.004) : 'all') + [...hiCats].join();
  if (!force && key === lastPanelKey) return;
  lastPanelKey = key;
  const esc = A.K.esc;
  if (sel) {
    const n = sel, c = CATS[n.c];
    const groups = {};
    n.nb.forEach(j => (groups[N[j].c] = groups[N[j].c] || []).push(N[j]));
    const stops = STOPREF[n.k] || [];
    el.innerHTML = `<button class="ib gx" data-gk="" aria-label="Close">×</button>
    <div class="xdt"><i class="gdot" style="background:${c.col}"></i>${esc(c.n)}${when(n) ? ' · ' + esc(when(n)) : ''}</div>
    <h2>${esc(n.t)}</h2>
    <div class="gact"><a class="xgk" href="${A.K.gkUrl(n.k)}" target="_blank" rel="noopener">Read on Grokipedia ↗</a>${n.ll ? `<a class="glk" href="https://www.google.com/maps/search/?api=1&query=${n.ll[1]},${n.ll[0]}" target="_blank" rel="noopener">Google Maps ↗</a><a class="glk" href="#" data-globe="${esc(n.k)}">Show on the globe</a>` : ''}${n.ps != null ? `<a class="glk" href="#" data-when="${esc(n.k)}">Go to this time</a>` : ''}</div>
    <p class="gsum">Linked with <b>${n.d}</b> of the ${N.length.toLocaleString('en-US')} topics here${n.d > maxd * 0.3 ? ', one of the most connected' : ''}.</p>
    ${stops.length ? `<h3>In the timeline</h3>${stops.map(s => `<a class="gst" href="#${s.id}" data-gstop="${s.id}">${esc(s.n)} <span>${esc(A.stopDate(s))}</span></a>`).join('')}` : ''}
    <h3>Connections</h3>
    ${Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length).map(ci => `<div class="ggrp"><div class="ggh"><i class="gdot" style="background:${CATS[ci].col}"></i>${CATS[ci].n} <span>${groups[ci].length}</span></div>${groups[ci].slice(0, 10).map(m => `<a href="#" data-gk="${esc(m.k)}" class="${m.st === 0 ? 'fut' : ''}">${esc(m.t)}</a>`).join('')}${groups[ci].length > 10 ? `<span class="gmore">and ${groups[ci].length - 10} more</span>` : ''}</div>`).join('')}`;
  } else {
    const act = N.filter(n => n.st === 3 && (!hiCats.size || hiCats.has(n.c)));
    const by = {};
    act.forEach(n => (by[n.c] = by[n.c] || []).push(n));
    const t = A.timeAt(pos);
    el.innerHTML = `<div class="xdt">${eraOn ? esc(A.dateLabel(t)) : 'All of time'}</div>
    <h2>${eraOn ? (act.length ? 'Topics from this time' : 'Nothing dated here') : 'The most connected topics'}</h2>
    ${eraOn && act.length ? `<p class="gsum">${act.length.toLocaleString('en-US')} topics</p>` : ''}
    ${(eraOn ? Object.keys(by).sort((a, b) => by[b].length - by[a].length) : CATS.map((_, i) => i)).map(ci => {
      const list = (eraOn ? by[ci] : N.filter(n => n.c == ci)).slice().sort((a, b) => b.d - a.d).slice(0, 8);
      if (!list.length || (hiCats.size && !hiCats.has(+ci))) return '';
      return `<div class="ggrp"><div class="ggh"><i class="gdot" style="background:${CATS[ci].col}"></i>${CATS[ci].n}${eraOn ? ` <span>${by[ci].length}</span>` : ''}</div>${list.map(m => `<a href="#" data-gk="${esc(m.k)}">${esc(m.t)}${m.s != null && eraOn ? `<small>${esc(when(m))}</small>` : ''}</a>`).join('')}</div>`;
    }).join('')}`;
  }
  el.scrollTop = 0;
  legend();
}
})();
