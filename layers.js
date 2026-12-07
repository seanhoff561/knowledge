/* The map layers of Explore → Current: the side list that sorts every filter and overlay by category, and the overlays
   themselves (latitude and longitude, rivers, mountains, roads, day and night, trade routes, flights, places, and live earthquakes, storms and volcanoes). Filters color the whole map, so one shows at a
   time; overlays are drawn on top, any number at once. The filters' own numbers and colors live in current.js.
   Data: data/over/ (tools/build_land.py, build_trade.py, build_more.py, build_terrain.py); rivers, mountains, roads, trade and flights load when first switched on.
   Live: earthquakes from the US Geological Survey, storms and volcanoes from NASA EONET, asked for again every ten minutes. */
window.Layers = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const j = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
  const KEY = 'knowledge.layers.v1', D = Math.PI / 180, OUTC = '#f0a24a', INC = '#5fb4f0';

  /* ---------- what there is, by category: overlays first, then filters ---------- */
  const OVER = {
    grid: {n: 'Latitude and longitude', d: 'The equator, the tropics and the polar circles'},
    quakes: {n: 'Earthquakes this week', d: 'Magnitude 4.5 and up, updated all day'},
    storms: {n: 'Storms now', d: 'Hurricanes, typhoons and cyclones, and the way they came'},
    volc: {n: 'Active volcanoes', d: 'Erupting or restless in the past year'},
    night: {n: 'Day and night now', d: 'Where it is dark at this moment'},
    rivers: {n: 'Rivers', d: 'The world’s rivers, with more of them as you zoom in'},
    mountains: {n: 'Mountains', d: 'Ranges and peaks, with their heights'},
    roads: {n: 'Roads', d: 'Expressways and main roads, with famous ones named'},
    places: {n: 'Cities and landmarks', d: 'Zoom in or pick a country to see them'},
    trade: {n: 'Trade routes', d: 'Who sells what to whom, and the way it travels'},
    fly: {n: 'Flights between countries', d: 'Direct passenger routes in 2014'}
  };
  const CATS = [
    ['Map', ['places', 'rivers', 'mountains', 'roads', 'grid'], ['natural', 'height']],
    ['Live now', ['quakes', 'storms', 'volc', 'night'], []],
    ['Climate and nature', [], ['zones', 'climate', 'tropical', 'temp', 'rain', 'shift', 'forest', 'parks', 'water', 'air']],
    ['Farming and food', [], ['cropmap', 'crops', 'arable', 'yield', 'irrig', 'farmjobs', 'foodnet', 'wheatp', 'ricep', 'calories', 'hunger', 'meat']],
    ['Trade and industry', ['trade'], ['sells', 'makes', 'madeshare', 'uscn', 'onegood', 'open']],
    ['Travel', ['fly'], ['links', 'tourists']],
    ['Energy', [], ['fuelnet', 'oil', 'gasp', 'coalp', 'energy', 'power', 'renew', 'nuke', 'ev', 'co2', 'co2t']],
    ['Economy', [], ['gdppc', 'gni', 'gdp', 'gdpg', 'gini', 'poverty', 'unemp', 'infl', 'hours', 'net', 'rnd', 'patents']],
    ['People', [], ['pop', 'density', 'area', 'growth', 'age', 'fertility', 'urban', 'migrants', 'ethnic', 'relig', 'school', 'literacy', 'hdi', 'happy']],
    ['Health', [], ['life', 'childm', 'doctors', 'health', 'obese', 'smoke', 'alcohol']],
    ['Government and rights', [], ['regime', 'dem', 'fh', 'fh_score', 'rights', 'press', 'cpi', 'womenp', 'gii', 'lean']],
    ['Power and conflict', [], ['blocs', 'conflict', 'homicide', 'military', 'soldiers', 'warheads', 'refin', 'refout', 'un_us', 'un_cn']]
  ];
  let S = {on: ['places'], good: 'crude', open: null, cats: ['Map', 'Live now']};
  try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  S.on = S.on.filter(x => OVER[x]);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  let A = null, box = null, find = '';        // A: what current.js lends us
  const on = id => S.on.includes(id);
  const small = () => innerWidth <= 760;
  const isOpen = () => small() ? !!S.phone : S.open == null ? innerWidth >= 1200 : !!S.open;

  /* ---------- the list ---------- */
  function render() {
    if (!box) return;
    const op = isOpen(), L = A.lenses(), by = Object.fromEntries(L.map(x => [x.id, x])), cur = A.lens();
    A.root.classList.toggle('lay', op);
    const name = x => x.id === cur ? 'on' : '', had = new Set(CATS.flatMap(c => c[2]));
    const q = find.trim().toLowerCase(), ok = (n, c) => !q || (n + ' ' + c).toLowerCase().includes(q);
    const cats = CATS.map(c => c[0] === 'Power and conflict' ? [c[0], c[1], c[2].concat(L.filter(x => !had.has(x.id)).map(x => x.id))] : c);
    const at = box.querySelector('.lyl') ? box.querySelector('.lyl').scrollTop : 0;
    box.hidden = !op;
    const body = cats.map(([c, os, fs]) => {
      const o = os.filter(id => ok(OVER[id].n, c)), f = fs.filter(id => by[id] && ok(by[id].n, c)); if (!o.length && !f.length) return '';
      const live = os.filter(on).filter(id => id !== 'places').length + (fs.includes(cur) && cur !== 'natural' ? 1 : 0);
      return `<details data-cat="${esc(c)}"${q || S.cats.includes(c) ? ' open' : ''}><summary>${esc(c)}${live ? ' <i class="lyd" title="In use"></i>' : ''}<small>${o.length + f.length}</small></summary>
        ${o.map(id => `<button class="lyo" role="switch" aria-checked="${on(id)}" data-over="${id}" title="${esc(OVER[id].d)}"><i></i><span>${esc(OVER[id].n)}</span></button>`).join('')}
        ${f.map(id => `<button class="lyf ${name(by[id])}" aria-pressed="${id === cur}" data-filter="${id}"${by[id].note ? ` title="${esc(by[id].note)}"` : ''}><i></i><span>${esc(by[id].n)}</span></button>`).join('')}</details>`;
    }).join('');
    const extra = S.on.filter(x => x !== 'places').length + (cur !== 'natural' ? 1 : 0);
    box.innerHTML = `<div class="lyh"><b>Map layers</b>${extra ? '<button class="ic" data-ly="clear">Clear</button>' : ''}<button class="ib" data-ly="hide" aria-label="Hide the map layers" title="Hide">${small() ? '×' : '«'}</button></div>
      <input class="in" id="lyq" type="search" placeholder="Find a layer" autocomplete="off" value="${esc(find)}">
      <p class="note lyk"><span><i class="k1"></i>Overlays: any number</span><span><i class="k2"></i>Filters: one at a time</span></p>
      <div class="lyl">${body || '<p class="note">No layer has that name.</p>'}</div>`;
    const l = box.querySelector('.lyl'); if (l) l.scrollTop = at;
    const b = A.root.querySelector('#lybtn'); if (b) { b.hidden = op; b.innerHTML = `<span aria-hidden="true">»</span> Map layers${extra ? ` <b>${extra}</b>` : ''}`; }
  }
  function setOpen(v) { if (small()) S.phone = v; else S.open = v; save(); render(); A.resize(); const f = v ? box.querySelector('[data-ly="hide"]') : A.root.querySelector('#lybtn'); if (f) f.focus({preventScroll: true}); }
  function toggle(id, v) {
    const was = on(id); if (v == null) v = !was; if (v === was) return;
    S.on = S.on.filter(x => x !== id); if (v) S.on.push(id); save();
    if (v) need(id); render(); A.changed();
  }
  function mount(root, api) {
    A = Object.assign({root}, api); S.phone = false;
    box = document.createElement('aside'); box.className = 'lay-p'; box.setAttribute('aria-label', 'Map layers'); root.appendChild(box);
    box.addEventListener('click', e => {
      const o = e.target.closest('[data-over]'); if (o) { toggle(o.dataset.over); const b = box.querySelector(`[data-over="${o.dataset.over}"]`); if (b) b.focus({preventScroll: true}); return; }
      const f = e.target.closest('[data-filter]'); if (f) { const id = f.dataset.filter; A.setLens(A.lens() === id ? 'natural' : id); const b = box.querySelector(`[data-filter="${id}"]`); if (b) b.focus({preventScroll: true}); return; }
      const b = e.target.closest('[data-ly]'); if (b && b.dataset.ly === 'hide') setOpen(false);
      if (b && b.dataset.ly === 'clear') { S.on = S.on.filter(x => x === 'places'); save(); A.setLens('natural'); A.changed(); render(); }
    });
    box.addEventListener('input', e => { if (e.target.id !== 'lyq') return; find = e.target.value; const p = e.target.selectionStart; render(); const i = box.querySelector('#lyq'); i.focus(); try { i.setSelectionRange(p, p); } catch (er) {} });
    box.addEventListener('toggle', e => { const c = e.target.dataset && e.target.dataset.cat; if (!c || find) return; const had = S.cats.includes(c); if (e.target.open === had) return; S.cats = S.cats.filter(x => x !== c); if (e.target.open) S.cats.push(c); save(); }, true);
    root.addEventListener('click', e => {
      if (e.target.closest('#lybtn')) setOpen(true);
      const t = e.target.closest('[data-show]'); if (t) { e.preventDefault(); if (t.dataset.good) pick(t.dataset.good); toggle(t.dataset.show, true); A.back(); if (small()) { const p = root.querySelector('#cpanel'); if (p) p.classList.remove('open'); } }
      const x = e.target.closest('[data-off]'); if (x) toggle(x.dataset.off, false);
    });
    root.addEventListener('change', e => { if (e.target.id === 'lygood') { pick(e.target.value); const s = root.querySelector('#lygood'); if (s) s.focus(); } });
    let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; render(); } });
    setInterval(() => { if (!A.shown()) return; if (on('night')) A.changed(); Object.keys(LIVE).filter(on).forEach(live); }, 60e3);
    render(); S.on.forEach(need);
  }
  const pick = g => { S.good = g; save(); A.changed(); };

  /* ---------- data that loads when it is wanted ---------- */
  let SEA = null, TR = null, FL = null; const busy = {}, failed = {};
  /* live feeds: each becomes a list of {ll, n: name, t: text, at: time, url, ...} */
  const EO = c => `https://eonet.gsfc.nasa.gov/api/v3/events?category=${c}&status=open`, DAY = 864e5;
  const ago = t => { const h = (Date.now() - t) / 36e5; return h < 1.5 ? 'in the last hour' : h < 24 ? Math.round(h) + ' hours ago' : h < 36 ? 'a day ago' : h < 24 * 60 ? Math.round(h / 24) + ' days ago' : 'in ' + new Date(t).toLocaleDateString([], {month: 'long', year: 'numeric'}); };
  const safe = u => /^https:\/\//.test(u || '') ? u : '', src = e => safe((e.sources && e.sources[0] || {}).url);
  const points = e => (e.geometry || []).filter(g => g.type === 'Point').map(g => ({ll: g.coordinates, at: +new Date(g.date), kt: g.magnitudeUnit === 'kts' ? g.magnitudeValue : null})).sort((a, b) => a.at - b.at);
  const force = kt => kt >= 137 ? 'Category 5' : kt >= 113 ? 'Category 4' : kt >= 96 ? 'Category 3' : kt >= 83 ? 'Category 2' : kt >= 64 ? 'Category 1' : kt >= 34 ? 'Tropical storm strength' : 'Weak';
  const LIVE = {
    quakes: {u: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson', read: d => d.features.filter(f => f.geometry && f.properties.mag != null).map(f => { const p = f.properties, g = f.geometry.coordinates;
      return {ll: [g[0], g[1]], m: p.mag, at: p.time, place: p.place || 'At sea', n: `Magnitude ${p.mag.toFixed(1)}`, t: `${p.place || 'At sea'}, ${ago(p.time)}. ${Math.max(0, Math.round(g[2]))} km deep${p.tsunami ? '. Checked for a tsunami' : ''}`, url: safe(p.url)}; }).sort((a, b) => a.m - b.m)},
    storms: {u: EO('severeStorms'), read: d => d.events.map(e => { const P = points(e), z = P[P.length - 1]; if (!z || Date.now() - z.at > 2 * DAY) return null;
      return {ll: z.ll, at: z.at, kt: z.kt, n: e.title, t: `${z.kt ? `${force(z.kt)}: winds of ${Math.round(z.kt * 1.151)} mph (${Math.round(z.kt * 1.852)} km/h)` : 'Wind speed not given'}, ${ago(z.at)}`, way: P.map(p => p.ll), url: src(e)}; }).filter(Boolean).sort((a, b) => a.kt - b.kt)},
    volc: {u: EO('volcanoes'), read: d => d.events.map(e => { const P = points(e), z = P[P.length - 1]; if (!z || Date.now() - z.at > 365 * DAY) return null;
      return {ll: z.ll, at: z.at, n: e.title.replace(/ Volcano(?=,|$)/, ''), t: `Activity reported ${ago(z.at)}`, url: src(e)}; }).filter(Boolean).sort((a, b) => a.at - b.at)}
  };
  function live(id) {
    const f = LIVE[id]; if (busy[id] || (f.got && Date.now() - f.got < 6e5)) return;
    failed[id] = false; busy[id] = true;
    fetch(f.u).then(r => { if (!r.ok) throw new Error(f.u + ' ' + r.status); return r.json(); }).then(d => { f.l = f.read(d); f.got = Date.now(); }).catch(e => { console.warn(e); failed[id] = true; }).then(() => { busy[id] = false; A.changed(); });
  }
  function need(id) {
    if (LIVE[id]) { live(id); return; }
    const get = id === 'trade' ? () => Promise.all([j('data/over/sea.json'), j('data/over/trade.json')]).then(([s, t]) => { SEA = prep(s); TR = t; })
      : id === 'fly' ? () => j('data/over/flights.json').then(f => { FL = f; }) : READ[id] ? () => j(`data/over/${id}.json`).then(x => { TN[id] = READ[id](x); }) : null;
    if (!get || busy[id] || (id === 'trade' ? TR : id === 'fly' ? FL : TN[id])) return;
    failed[id] = false; busy[id] = true; get().catch(e => { console.warn(e); failed[id] = true; }).then(() => { busy[id] = false; A.changed(); });
  }
  const nm = iso => A.name(iso) || (TR && TR.names[iso]) || (iso[0] === '~' ? iso.slice(1) : {HKG: 'Hong Kong', MAC: 'Macau', SGP: 'Singapore'}[iso] || iso);

  /* ---------- rivers, mountains and roads (Natural Earth): more of them, and more names, the closer you are ---------- */
  const TN = {};                               // what has loaded: rivers, mountains, roads
  const undelta = (d, u) => { const f = new Float64Array(d.length); let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; f[i] = x / u; f[i + 1] = y / u; } return f; };
  const ranks = (list, rank, lines) => { const B = []; list.forEach((x, i) => { const L = Terr.lines(lines(x)); L.forEach(q => { q.of = i; }); (B[rank(x)] = B[rank(x)] || []).push(...L); }); return B; };
  const READ = {
    rivers: j => ({l: j.l, b: ranks(j.l, x => x[0], x => x[4].map(d => undelta(d, j.u)))}),
    mountains: j => ({r: j.r.map(x => x.slice(0, 5).concat([x[5].map(d => Terr.area(undelta(d, j.u)))])), p: j.p}),
    roads: j => ({t: j.t.map(t => Terr.lines(t.map(d => undelta(d, j.u)))), n: j.n, f: j.f})
  };
  const depth = k => 4 + 2 * Math.log2(Math.max(.5, k));      // the lowest rank to draw: 4 from afar, 10 up close
  function drawTerrain(ctx, v) {
    const k = v.k, dp = depth(k);
    if (on('mountains') && TN.mountains) {
      ctx.beginPath(); TN.mountains.r.forEach(r => { if (r[0] <= dp) r[5].forEach(f => Terr.cover(ctx, f, v)); });
      ctx.fillStyle = 'rgba(236,196,140,.2)'; ctx.fill(); ctx.strokeStyle = 'rgba(236,196,140,.45)'; ctx.lineWidth = .8; ctx.stroke();
    }
    if (on('rivers') && TN.rivers) TN.rivers.b.forEach((L, r) => { if (!L || r > dp) return; ctx.beginPath(); Terr.trace(ctx, L, v); ctx.strokeStyle = '#7cc8ff'; ctx.globalAlpha = r <= 4 ? .95 : .75; ctx.lineWidth = Math.max(.7, (dp - r) * .32 + .7); ctx.stroke(); ctx.globalAlpha = 1; });
    if (on('roads') && TN.roads) [[2, 3.2, '#cfc6b4', .7], [1, 1.5, '#f1e6cc', .9], [0, 0, '#ffc95e', 1.2]].forEach(([t, at, c, w]) => { if (k < at) return; ctx.beginPath(); Terr.trace(ctx, TN.roads.t[t], v); if (k > 2) { ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = w * Math.min(2.2, .7 + k * .12) + 1.6; ctx.stroke(); } ctx.strokeStyle = c; ctx.lineWidth = w * Math.min(2.2, .7 + k * .12); ctx.globalAlpha = k < 1.5 ? .8 : 1; ctx.stroke(); ctx.globalAlpha = 1; });
  }
  const FT = m => `${m.toLocaleString()} m (${Math.round(m * 3.2808).toLocaleString()} ft)`;
  function nameTerrain(ctx, v, say) {
    const k = v.k, dp = depth(k), at = ll => Terr.project(ll, v), inside = q => q[2] && q[0] > 0 && q[1] > 0 && q[0] < v.W && q[1] < v.H && Math.hypot(q[0] - v.cx, q[1] - v.cy) < v.R * .94;   // names crowd at the very edge
    const mark = (b, n, t, g, ll) => { if (b) marks.push({x: (b[0] + b[2]) / 2, y: b[1], box: [b[0] - 3, b[1] - 8, b[2] + 3, b[1] + 8], r: 0, n, t, more: true, place: g ? [n, ll[0], ll[1], t, g] : null}); };
    if (on('mountains') && TN.mountains) {
      TN.mountains.p.forEach(p => {
        if (p[0] > dp - 2) return; const ll = [p[3], p[4]], q = at(ll); if (!inside(q)) return; const [x, y] = q;
        ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 4.5, y + 3); ctx.lineTo(x - 4.5, y + 3); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.stroke();
        const t = 'Mountain · ' + FT(p[5]); marks.push({x, y, r: 8, n: p[1], t, more: true, place: p[2] ? [p[1], ll[0], ll[1], t, p[2]] : null});
        mark(say(k > 2.4 ? `${p[1]} ${p[5].toLocaleString()} m` : p[1], x + 8, y, '#fff'), p[1], t, p[2], ll);
      });
      TN.mountains.r.forEach(r => { if (r[0] > dp - 1.4) return; const ll = [r[3], r[4]], q = at(ll); if (inside(q)) mark(say(r[1], q[0], q[1], '#f3d3a2', 'center', r[0] < 3 ? 13 : 12), r[1], 'Mountain range', r[2], ll); });
    }
    if (on('rivers') && TN.rivers) { const had = new Set(); TN.rivers.l.forEach(r => {
      if (r[0] > dp - 1 || had.has(r[1])) return;
      for (let i = 0; i < r[3].length; i += 2) { const ll = [r[3][i], r[3][i + 1]], q = at(ll); if (!inside(q)) continue; const b = say(r[1], q[0], q[1], '#b5e0ff', 'center', 11.5, 'italic '); if (b) { had.add(r[1]); mark(b, r[1], 'River', r[2], ll); break; } } }); }
    if (on('roads') && TN.roads) {
      TN.roads.f.forEach(f => { const ll = [f[2], f[3]], q = at(ll); if (inside(q)) mark(say(f[0], q[0], q[1], '#ffe0a0', 'center', 12), f[0], 'Road', f[1], ll); });
      const put = []; if (k > 2.6) TN.roads.n.forEach(n => { if (n[3] && k < 2.6 + n[3] * 2) return; const q = at([n[1], n[2]]); if (!inside(q) || put.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < (p[2] === n[0] ? 220 : 62))) return; if (say(n[0], q[0], q[1], '#111', 'center', 10, '', '#ffd98a')) put.push([q[0], q[1], n[0]]); });
    }
  }
  /* the river under the pointer, if its line is a few pixels away */
  function riverAt(x, y) {
    const v = lastView; if (!v || !on('rivers') || !TN.rivers) return null;
    const ll = Terr.unproject(x, y, v); if (!ll) return null;
    const q = Math.cos(ll[1] * D), a = q * Math.cos(ll[0] * D), b = q * Math.sin(ll[0] * D), c = Math.sin(ll[1] * D), dp = depth(v.k); let best = 5 / v.R, hit = null;
    TN.rivers.b.forEach((L, r) => { if (!L || r > dp) return; for (const s of L) {
      if (Math.hypot(s.a - a, s.b - b, s.c - c) > s.w + best) continue; const p = s.p;
      for (let i = 3; i < p.length; i += 3) {
        const ux = p[i] - p[i - 3], uy = p[i + 1] - p[i - 2], uz = p[i + 2] - p[i - 1], wx = a - p[i - 3], wy = b - p[i - 2], wz = c - p[i - 1], m = ux * ux + uy * uy + uz * uz, t = m ? Math.max(0, Math.min(1, (ux * wx + uy * wy + uz * wz) / m)) : 0, d = Math.hypot(wx - t * ux, wy - t * uy, wz - t * uz);
        if (d < best) { best = d; hit = s.of; }
      } } });
    if (hit == null) return null; const r = TN.rivers.l[hit]; return r[1] ? {x, y, r: 5, n: r[1], t: 'River', more: true, place: r[2] ? [r[1], ll[0], ll[1], 'River', r[2]] : null} : null;
  }
  let lastView = null;

  /* ---------- sea routes: the shortest way through the lane network ---------- */
  function prep(s) {
    const n = s.n.length, deg = new Int32Array(n + 1); s.e.forEach(e => { deg[e[0] + 1]++; deg[e[1] + 1]++; });
    for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
    const at = deg.slice(), to = new Int32Array(deg[n]), by = new Int32Array(deg[n]);
    s.e.forEach((e, i) => { to[at[e[0]]] = e[1]; by[at[e[0]]++] = i; to[at[e[1]]] = e[0]; by[at[e[1]]++] = i; });
    s.from = deg; s.to = to; s.by = by; s.land = new Set(s.land); s.gate = new Set(s.gate); s.memo = {}; return s;
  }
  function spread(iso, only) {                // distances from all of a country's ports at once
    const key = iso + (only || ''); if (SEA.memo[key]) return SEA.memo[key];
    const n = SEA.n.length, dist = new Float64Array(n).fill(Infinity), via = new Int32Array(n).fill(-1), start = {};
    const hk = [], hv = []; // a binary heap
    const push = (d, v) => { let i = hk.length; hk.push(d); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= d) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = d; hv[i] = v; };
    const pop = () => { const r = [hk[0], hv[0]], d = hk.pop(), v = hv.pop(), m = hk.length; if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hk[c + 1] < hk[c]) c++; if (hk[c] >= d) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = d; hv[i] = v; } return r; };
    (SEA.ports[iso] || []).forEach(p => { if (only && !only.includes(p[0])) return; if (p[4] < dist[p[3]]) { dist[p[3]] = p[4]; start[p[3]] = p; push(p[4], p[3]); } });
    while (hk.length) { const [d, v] = pop(); if (d > dist[v]) continue; for (let q = SEA.from[v]; q < SEA.from[v + 1]; q++) { const w = SEA.to[q], e = SEA.by[q], x = d + SEA.e[e][2]; if (x < dist[w]) { dist[w] = x; via[w] = e; push(x, w); } } }
    return SEA.memo[key] = {dist, via, start};
  }
  function route(a, b, good) {                // → {edges, from port, to port, km}
    const o = SEA.only[good] && SEA.only[good][a], T = spread(a, o); let best = null, bd = Infinity;
    (SEA.ports[b] || []).forEach(p => { const d = T.dist[p[3]] + p[4]; if (d < bd) { bd = d; best = p; } });
    if (!best) return null;
    const edges = []; let v = best[3]; while (T.via[v] >= 0) { const e = T.via[v]; edges.push(e); v = SEA.e[e][0] === v ? SEA.e[e][1] : SEA.e[e][0]; }
    return {edges, from: T.start[v], to: best, km: bd};
  }
  const overland = (a, b) => SEA.land.has(a < b ? a + '-' + b : b + '-' + a);

  /* what to draw for a good, and for the chosen country if there is one; kept until either changes */
  let tv = null;
  function tradeView() {
    const sel = A.sel(), key = S.good + '|' + (sel || ''); if (tv && tv.key === key) return tv;
    const g = TR.goods.find(x => x.id === S.good) || TR.goods[1], flows = sel ? g.f.filter(f => f[0] === sel || f[1] === sel) : g.f.slice(0, 110);
    const E = new Map(), lines = [], sell = {}, buy = {}, ports = new Map();
    const add = (id, coords, v, out) => { let x = E.get(id); if (!x) E.set(id, x = {c: coords(), v: 0, o: 0}); x.v += v; if (out) x.o += v; };
    for (const [a, b, v] of flows) {
      const out = a === sel, H = SEA.hub; sell[a] = (sell[a] || 0) + v; buy[b] = (buy[b] || 0) + v;
      const r = g.m === 'sea' && !overland(a, b) ? route(a, b, g.id) : null;
      if (!r) { if (H[a] && H[b]) add('L' + (a < b ? a + b : b + a), () => [H[a], H[b]], v, out); continue; }
      r.edges.forEach(e => add(e, () => { const q = SEA.e[e]; return [SEA.n[q[0]], ...q[3], SEA.n[q[1]]]; }, v, out));
      [[a, r.from], [b, r.to]].forEach(([c, p]) => { ports.set(p[0], p); add('P' + p[0], () => [[p[1], p[2]], SEA.n[p[3]]], v, out);
        if (SEA.gate.has(c) && H[c]) add('G' + c + p[0], () => [H[c], [p[1], p[2]]], v, out); });
    }
    const max = Math.max(1, ...[...E.values()].map(x => x.v)), B = new Map();
    for (const x of E.values()) { const w = Math.max(1, Math.round(Math.pow(x.v / max, .42) * 7)), side = !sel ? 'n' : x.o > x.v / 2 ? 'o' : 'i', k = side + w; if (!B.has(k)) B.set(k, {w, side, g: {type: 'MultiLineString', coordinates: []}}); B.get(k).g.coordinates.push(x.c); }
    return tv = {key, g, sel, flows, sell, buy, ports: [...ports.values()], lines: [...B.values()].sort((a, b) => a.w - b.w), max: Math.max(1, ...Object.values(sell), ...Object.values(buy))};
  }
  let fv = null;
  function flyView() {
    const sel = A.sel(), key = sel || ''; if (fv && fv.key === key) return fv;
    const a = FL.a, all = sel ? FL.l.filter(l => a[l[0]][2] === sel || a[l[1]][2] === sel) : FL.l, L = all.slice(0, sel ? 700 : 600), to = {}, hubs = {};
    if (sel) all.forEach(l => { const o = a[l[0]][2] === sel ? a[l[1]] : a[l[0]], me = a[l[0]][2] === sel ? a[l[0]] : a[l[1]]; to[o[2]] = (to[o[2]] || 0) + 1; hubs[me[1]] = (hubs[me[1]] || 0) + 1; });
    const B = {}, dots = new Map(); L.forEach(l => { const w = Math.min(4, l[2]); (B[w] = B[w] || {w, g: {type: 'MultiLineString', coordinates: []}}).g.coordinates.push([[a[l[0]][3], a[l[0]][4]], [a[l[1]][3], a[l[1]][4]]]); [l[0], l[1]].forEach(i => dots.set(i, (dots.get(i) || 0) + 1)); });
    const pairs = {}; if (!sel) all.forEach(l => { const k = [a[l[0]][2], a[l[1]][2]].sort().join('|'); pairs[k] = (pairs[k] || 0) + 1; });
    const top = o => Object.entries(o).sort((x, y) => y[1] - x[1]);
    return fv = {key, n: all.length, drawn: L.length, to: top(to), hubs: top(hubs), pairs: top(pairs).slice(0, 5), lines: Object.values(B).sort((x, y) => x.w - y.w), dots: [...dots].sort((x, y) => y[1] - x[1]).slice(0, 160).map(([i, n]) => [a[i], n])};
  }

  /* ---------- drawing ---------- */
  const TROPIC = 23.436, POLAR = 66.564;
  const circle = la => ({type: 'LineString', coordinates: d3.range(-180, 181, 5).map(x => [x, la])});
  const LINES = [[0, 'Equator', 'rgba(255,214,120,.95)', 1.6], [TROPIC, 'Tropic of Cancer', 'rgba(255,170,90,.9)', 1.2], [-TROPIC, 'Tropic of Capricorn', 'rgba(255,170,90,.9)', 1.2], [POLAR, 'Arctic Circle', 'rgba(150,210,255,.9)', 1.2], [-POLAR, 'Antarctic Circle', 'rgba(150,210,255,.9)', 1.2]]
    .map(l => l.concat([d3.geoPath ? circle(l[0]) : null]));
  const grids = {}, grid = s => grids[s] || (grids[s] = d3.geoGraticule().extentMajor([[-180, -90], [180, 90.001]]).extentMinor([[-180, -85], [180, 85.001]]).step([s, s]).stepMajor([90, 360])());
  const deg = (v, p, m) => { const a = Math.abs(v); return (a < 10 ? a.toFixed(a % 1 ? 1 : 0) : a % 1 ? a.toFixed(1) : a) + '°' + (a < .05 ? '' : ' ' + (v > 0 ? p : m)); };
  const latT = v => deg(v, 'N', 'S'), lonT = v => Math.abs(v) >= 179.95 ? '180°' : deg(v, 'E', 'W');
  const sunAt = t => {                        // where the Sun is overhead, good to a fraction of a degree
    const n = t / 864e5 - 10957.5, g = (357.529 + .98560028 * n) * D, q = 280.459 + .98564736 * n, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * D, e = 23.439 * D;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / D, dec = Math.asin(Math.sin(e) * Math.sin(L)) / D, gmst = (280.46062 + 360.98564737 * n) % 360;
    return [((ra - gmst) % 360 + 540) % 360 - 180, dec];
  };
  let marks = [];
  function draw(ctx, v) {                     // v: {path, proj, k, R, W, H, cx, cy, see(ll), rot}
    marks = []; lastView = v; const {path, proj, k} = v;
    if (on('grid')) {
      const s = k > 14 ? 1 : k > 6 ? 5 : k > 2.4 ? 10 : 15;
      ctx.save(); ctx.beginPath(); path({type: 'Sphere'}); [[0, 90], [0, -90]].forEach(c => path(d3.geoCircle().center(c).radius(90 - TROPIC)())); ctx.fillStyle = 'rgba(255,170,80,.10)'; ctx.fill('evenodd'); ctx.restore();
      ctx.beginPath(); path(grid(s)); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = .6; ctx.stroke();
      ctx.beginPath(); path({type: 'LineString', coordinates: d3.range(-90, 91, 5).map(y => [0, y])}); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.stroke();
      LINES.forEach(l => { ctx.beginPath(); path(l[4]); ctx.strokeStyle = l[2]; ctx.lineWidth = l[3]; ctx.stroke(); });
    }
    if (on('night')) {
      const u = sunAt(Date.now()), c = [((u[0] + 360) % 360) - 180, -u[1]]; ctx.fillStyle = 'rgba(2,4,16,.2)';
      [90, 84, 78, 72].forEach(r => { ctx.beginPath(); path(d3.geoCircle().center(c).radius(r)()); ctx.fill(); });
      if (v.see(u)) { const [x, y] = proj(u); ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fillStyle = '#ffdf80'; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.strokeStyle = 'rgba(255,223,128,.6)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    ctx.lineCap = ctx.lineJoin = 'round';
    drawTerrain(ctx, v);
    if (on('fly') && FL) {
      const F = flyView();
      F.lines.forEach(b => { ctx.beginPath(); path(b.g); ctx.strokeStyle = `rgba(190,150,255,${(F.key ? .3 : .2) + b.w * .1})`; ctx.lineWidth = .5 + b.w * .3; ctx.stroke(); });
      F.dots.forEach(([a, n]) => { const ll = [a[3], a[4]]; if (!v.see(ll)) return; const [x, y] = proj(ll); ctx.beginPath(); ctx.arc(x, y, Math.min(4, 1.2 + Math.sqrt(n) * .3), 0, 7); ctx.fillStyle = '#e6d8ff'; ctx.fill(); marks.push({x, y, r: 6, n: a[1], t: `Airport ${a[0]}, ${nm(a[2])}. ${n} direct route${n === 1 ? '' : 's'} drawn`}); });
    }
    if (on('trade') && TR) {
      const T = tradeView();
      T.lines.forEach(b => { ctx.beginPath(); path(b.g); ctx.strokeStyle = b.side === 'o' ? OUTC : b.side === 'i' ? INC : '#ffd27a'; ctx.globalAlpha = .5 + b.w * .06; ctx.lineWidth = .6 + b.w * .8; ctx.stroke(); });
      ctx.globalAlpha = 1;
      const dot = (iso, val, c, dx) => { const ll = SEA.hub[iso]; if (!ll || !v.see(ll)) return; const [x, y] = proj(ll), r = 2 + Math.sqrt(val / T.max) * 11; ctx.beginPath(); ctx.arc(x + dx, y, r, 0, 7); ctx.fillStyle = c; ctx.globalAlpha = .75; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1; ctx.stroke(); marks.push({x: x + dx, y, r: Math.max(6, r), iso, n: nm(iso), t: `${c === OUTC ? 'Sells' : 'Buys'} ${money(val)} of ${low(T.g.n)}${T.sel && iso !== T.sel ? (c === OUTC ? ' to ' : ' from ') + nm(T.sel) : ' on the routes drawn'}`}); };
      const big = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 45).reverse();
      big(T.buy).forEach(([i, x]) => dot(i, x, INC, 0)); big(T.sell).forEach(([i, x]) => dot(i, x, OUTC, 0));
      if (!T.sel) Object.entries(T.g.p).forEach(([i, pc]) => { if (pc < 3) return; const [n, ll] = TR.pass[i]; if (!v.see(ll)) return; const [x, y] = proj(ll);
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#fff'; ctx.fillRect(-3.5, -3.5, 7, 7); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.strokeRect(-3.5, -3.5, 7, 7); ctx.restore();
        marks.push({x, y, r: 9, n, t: `About ${pc}% of the world’s trade in ${low(T.g.n)} goes this way, if ships take the shortest route`}); });
    }
    drawLive(ctx, v);
  }
  const QR = m => 2 + Math.pow(Math.max(0, m - 4), 1.5) * 2.6;
  function drawLive(ctx, v) {
    const put = (e, r, col) => { const [x, y] = v.proj(e.ll); marks.push({x, y, r: Math.max(9, r + 3), n: e.n, t: e.t, url: e.url, more: true}); return [x, y]; };
    if (on('volc') && LIVE.volc.l) LIVE.volc.l.forEach(e => { if (!v.see(e.ll)) return; const [x, y] = put(e, 7); ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 7, y + 5); ctx.lineTo(x - 7, y + 5); ctx.closePath(); ctx.fillStyle = '#ff6a4d'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 1.2; ctx.stroke(); });
    if (on('quakes') && LIVE.quakes.l) LIVE.quakes.l.forEach(e => { if (!v.see(e.ll)) return; const r = QR(e.m), [x, y] = put(e, r), now = Date.now() - e.at < DAY; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = now ? 'rgba(255,208,74,.75)' : 'rgba(255,208,74,.16)'; ctx.fill(); ctx.strokeStyle = now ? '#111' : 'rgba(255,208,74,.85)'; ctx.lineWidth = 1.2; ctx.stroke(); });
    if (on('storms') && LIVE.storms.l) LIVE.storms.l.forEach(e => {
      ctx.beginPath(); v.path({type: 'LineString', coordinates: e.way}); ctx.strokeStyle = 'rgba(140,220,255,.85)'; ctx.lineWidth = 2; ctx.stroke();
      if (!v.see(e.ll)) return; const [x, y] = put(e, 12);
      ctx.save(); ctx.translate(x, y); if (e.ll[1] < 0) ctx.scale(-1, 1);       // storms turn the other way south of the equator
      ctx.strokeStyle = '#111'; for (const w of [5.5, 2.6]) { ctx.lineWidth = w; [0, Math.PI].forEach(a => { ctx.beginPath(); ctx.arc(Math.cos(a) * 4, Math.sin(a) * 4, 8, a + Math.PI, a + Math.PI * 1.75); ctx.stroke(); }); ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.stroke(); ctx.strokeStyle = '#8cdcff'; }
      ctx.restore();
    });
  }
  function labels(ctx, v, taken) {            // taken: [left, middle, right] of names that are already there
    const {proj} = v; ctx.textBaseline = 'middle';
    const say = (t, x, y, c, al, size, style, plate) => {     // writes t where nothing else is written; gives back [left, middle, right]
      ctx.font = `${style || ''}${plate ? 600 : 500} ${size || 11}px Inter, system-ui, sans-serif`;
      const w = ctx.measureText(t).width, l = al === 'center' ? x - w / 2 : x; if (l < 4 || l + w > v.W - 4 || taken.some(q => l < q[2] + 5 && l + w > q[0] - 5 && Math.abs(y - q[1]) < 14)) return null;
      const b = [l, y, l + w]; taken.push(b); ctx.textAlign = 'left';
      if (plate) { ctx.fillStyle = plate; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(l - 3, y - 7, w + 6, 13, 3) : ctx.rect(l - 3, y - 7, w + 6, 13); ctx.fill(); }
      else { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(t, l, y); }
      ctx.fillStyle = c; ctx.fillText(t, l, y); return b; };
    if (on('trade') && TR && !A.sel()) { const T = tradeView(); Object.entries(T.g.p).sort((a, b) => b[1] - a[1]).forEach(([i, pc]) => { if (pc < 3) return; const [n, ll] = TR.pass[i]; if (v.see(ll)) { const [x, y] = proj(ll); say(`${n} ${pc}%`, x + 9, y, '#fff'); } }); }
    if (on('storms') && LIVE.storms.l) LIVE.storms.l.forEach(e => { if (v.see(e.ll)) { const [x, y] = proj(e.ll); say(e.n, x + 16, y, '#d9f3ff'); } });
    if (on('quakes') && LIVE.quakes.l) LIVE.quakes.l.slice().reverse().forEach(e => { if (e.m >= 6 && v.see(e.ll)) { const [x, y] = proj(e.ll); say(e.m.toFixed(1), x + QR(e.m) + 4, y, '#ffe9a8'); } });
    if (on('grid')) {
      const lon = -v.rot[0], lat = -v.rot[1], s = v.k > 14 ? 1 : v.k > 6 ? 5 : v.k > 2.4 ? 10 : 30, span = Math.min(80, 62 / v.k), nl = x => ((x + 540) % 360) - 180;
      LINES.forEach(l => { const ll = [nl(lon - Math.min(38, span * .62)), l[0]]; if (v.see(ll)) { const [x, y] = proj(ll); say(`${l[1]} ${latT(Math.round(l[0] * 10) / 10)}`, x, y - 8, l[2]); } });
      for (let a = Math.ceil((lat - span) / s) * s; a <= lat + span; a += s) if (a && Math.abs(a) < 90) { const ll = [nl(Math.round(lon / s) * s), a]; if (v.see(ll)) { const [x, y] = proj(ll); say(latT(a), x + 4, y - 7, 'rgba(255,255,255,.75)'); } }
      const row = Math.abs(lat) < span ? 0 : Math.round(lat / s) * s;
      for (let o = Math.ceil((lon - span) / s) * s; o <= lon + span; o += s) { const ll = [nl(o), row]; if (v.see(ll)) { const [x, y] = proj(ll); say(lonT(nl(o)), x + 4, y + 8, 'rgba(255,255,255,.75)'); } }
    }
    nameTerrain(ctx, v, say);
  }
  const low = n => /^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n;
  const money = m => '$' + (m >= 1e6 ? (m / 1e6).toFixed(1) + ' trillion' : m >= 1e3 ? (m / 1e3).toFixed(m >= 1e4 ? 0 : 1) + ' billion' : m + ' million');
  const hit = (x, y) => { let b = null, bd = 1e9; for (const m of marks) { const d = Math.hypot(m.x - x, m.y - y); if ((d < m.r || (m.box && x > m.box[0] && x < m.box[2] && y > m.box[1] && y < m.box[3])) && d < bd) { bd = d; b = m; } } return b || riverAt(x, y); };

  /* ---------- the key for each overlay in use ---------- */
  const card = (id, t, body) => `<section class="lyc"><div class="lyt"><b>${t}</b><button class="ib" data-off="${id}" aria-label="Turn off: ${esc(OVER[id].n)}" title="Turn off">×</button></div>${body}</section>`;
  const told = (id, f) => LIVE[id].l ? f(LIVE[id].l) : wait(id), by = (n, u) => `<span class="note">Tap one for details. Source: <a href="${u}" target="_blank" rel="noopener">${n}</a></span>`;
  const wait = id => card(id, esc(OVER[id].n), failed[id] ? '<span class="note">This data could not load. Check the connection, then switch it off and on.</span>' : '<span class="note">Loading…</span>');
  const list = (L, f) => L.map(f).join(', ');
  function legend() {
    let h = ''; const sel = A.sel(), sm = small();
    if (on('trade')) {
      if (!TR) h += wait('trade'); else {
        const T = tradeView(), g = T.g, G = [...new Set(TR.goods.map(x => x.g))];
        const opt = `<select class="sel" id="lygood" aria-label="Goods to follow">${G.map(x => `<optgroup label="${esc(x)}">${TR.goods.filter(y => y.g === x).map(y => `<option value="${y.id}"${y.id === g.id ? ' selected' : ''}>${esc(y.n)}</option>`).join('')}</optgroup>`).join('')}</select>`;
        const part = (o, me) => T.flows.filter(f => f[me] === sel).sort((a, b) => b[2] - a[2]).slice(0, 5), o = sel ? part(T, 0) : [], i = sel ? part(T, 1) : [];
        const key = `<div class="lgc"><span><i style="background:${OUTC}"></i>${sel ? 'Sold by ' + esc(nm(sel)) : 'Sellers'}</span><span><i style="background:${INC}"></i>${sel ? 'Bought by ' + esc(nm(sel)) : 'Buyers'}</span></div>`;
        const txt = sel ? (o.length || i.length ? `${o.length ? `<p><b>Sells to</b> ${list(o, f => esc(nm(f[1])) + ' ' + money(f[2]))}</p>` : ''}${i.length ? `<p><b>Buys from</b> ${list(i, f => esc(nm(f[0])) + ' ' + money(f[2]))}</p>` : ''}` : `<p>No large trade in ${esc(low(g.n))}. Try other goods.</p>`)
          : `<p>${money(g.v)} crossed borders in ${TR.year}.</p><p><b>Biggest sellers</b> ${list(g.s.slice(0, 4), x => esc(nm(x[0])) + ' ' + Math.round(x[1]) + '%')}</p><p><b>Biggest buyers</b> ${list(g.b.slice(0, 4), x => esc(nm(x[0])) + ' ' + Math.round(x[1]) + '%')}</p>`;
        const how = g.m === 'sea' ? 'Each line is the shortest way by sea between main ports, so it is an estimate. Since late 2023 many ships have gone round Africa to avoid attacks in the Red Sea. Wars and blockades since ' + TR.year + ' have changed some routes too. Neighbors are joined by a straight line.' : g.m === 'air' ? 'These goods mostly fly, so lines go straight from one country’s largest city to the other’s.' : 'Lines join the two countries’ largest cities; the pipelines themselves take other paths.';
        h += card('trade', 'Trade routes', `${opt}${key}${sm ? `<details class="note"><summary>Who sells and buys</summary>${txt}<p>${how}</p></details>` : `${txt}<details class="note"><summary>About these lines</summary>${how} ${sel ? '' : 'The 110 biggest flows are drawn; pick a country to see its own. '}Source: <a href="${esc(TR.url)}" target="_blank" rel="noopener">${esc(TR.src)}</a>; sea lanes from searoute and Eurostat.</details>`}`);
      }
    }
    if (on('fly')) {
      if (!FL) h += wait('fly'); else {
        const F = flyView(), txt = sel ? (F.n ? `<p>Direct to <b>${F.to.length}</b> countries and territories on ${F.n.toLocaleString()} routes.</p><p><b>Most routes</b> ${list(F.to.slice(0, 5), x => esc(nm(x[0])) + ' ' + x[1])}</p><p><b>Main airports</b> ${list(F.hubs.slice(0, 4), x => esc(x[0]))}</p>` : '<p>No direct flights abroad in this data.</p>')
          : `<p>${F.n.toLocaleString()} direct routes cross a border; the ${F.drawn} with the most airlines are drawn.</p><p><b>Most routes</b> ${list(F.pairs.slice(0, 4), x => x[0].split('|').map(nm).map(esc).join(' and ') + ' ' + x[1])}</p>`;
        const src = `June 2014, the last open worldwide list. Some routes have since closed, such as most between Russia and Europe. Source: <a href="${esc(FL.url)}" target="_blank" rel="noopener">${esc(FL.src)}</a>.`;
        h += card('fly', `Flights${sel ? ' from ' + esc(nm(sel)) : ''}, 2014`, sm ? `<details class="note"><summary>Routes and source</summary>${txt}<p>${src}</p></details>` : `${txt}<details class="note"><summary>About this data</summary>${src}</details>`);
      }
    }
    const fold = (s, t) => sm ? `<details class="note"><summary>${s}</summary>${t}</details>` : t;     // phones: one line until tapped
    if (on('quakes')) h += told('quakes', L => { const b = L[L.length - 1]; return card('quakes', 'Earthquakes this week', fold(`${L.length}${b ? `, the strongest ${b.m.toFixed(1)}` : ''}`, `${b ? `<p>${L.length} of magnitude 4.5 or more. The strongest was <b>${b.m.toFixed(1)}</b>: ${esc(b.place)}, ${ago(b.at)}.</p>` : '<p>None of magnitude 4.5 or more.</p>'}<div class="lgc"><span><i style="background:#ffd04a;border-radius:50%"></i>Last 24 hours</span><span><i style="box-shadow:inset 0 0 0 1.5px #ffd04a;border-radius:50%"></i>Earlier</span><span>Bigger is stronger</span></div>${by('US Geological Survey', 'https://earthquake.usgs.gov/earthquakes/map/')}`)); });
    if (on('storms')) h += told('storms', L => card('storms', 'Storms now', fold(L.length ? L.length + (L.length === 1 ? ' storm' : ' storms') : 'None', `${L.length ? L.slice().reverse().map(e => `<p><b>${esc(e.n)}</b> ${esc(e.t)}</p>`).join('') : '<p>No tropical storms right now.</p>'}${L.length ? '<span class="note">The line is the way each one came.</span>' : ''}${by('NASA EONET', 'https://eonet.gsfc.nasa.gov/')}`)));
    if (on('volc')) h += told('volc', L => card('volc', 'Active volcanoes', fold(L.length + ' this year', `<p>${L.length} with eruptions or unrest reported in the past year.</p>${by('NASA EONET', 'https://eonet.gsfc.nasa.gov/')}`)));
    const NE = 'Source: <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>', ter = (id, body) => { h += TN[id] ? card(id, OVER[id].n, body) : wait(id); };
    const last = ['roads', 'mountains', 'rivers'].find(on), more = id => id !== last ? '' : fold('About', `<span class="note">Zoom in for more. Click a name to read about it.${on('roads') ? ' Most road numbers are from Europe and North America.' : ''} ${NE}</span>`);
    if (on('rivers')) ter('rivers', more('rivers'));
    if (on('mountains')) ter('mountains', `<div class="lgc"><span><i style="background:rgba(236,196,140,.7)"></i>Range</span><span>▲ Peak</span></div>${more('mountains')}`);
    if (on('roads')) ter('roads', `<div class="lgc"><span><i style="background:#ffc95e"></i>Expressway</span><span><i style="background:#f1e6cc"></i>Main road</span></div>${more('roads')}`);
    if (on('night')) { const d = new Date(), u = sunAt(+d); h += card('night', 'Day and night', `<p>At ${d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})} your time the Sun is overhead at ${latT(Math.round(u[1] * 10) / 10)}, ${lonT(Math.round(u[0]))}.</p>${sm ? '' : '<span class="note">The Sun is always overhead somewhere between the tropics. That is why they are warm.</span>'}`); }
    if (on('grid') && !sm) h += card('grid', 'Latitude and longitude', '<div class="lgc"><span><i style="background:#ffaa50"></i>The tropics, 23.4° N to 23.4° S</span><span><i style="background:#96d2ff"></i>Polar circles, 66.6°</span></div><span class="note">Point at the map to read a position.</span>');
    return h;
  }
  const where = ll => on('grid') && ll ? `${latT(Math.round(ll[1] * 10) / 10)}, ${lonT(Math.round(ll[0] * 10) / 10)}` : '';
  return {CATS, mount, render, draw, legend, labels, hit, on, toggle, where, latT, width: () => A && isOpen() && !small() ? 276 : 0, name: nm, money};
})();
