/* Compare, opened from Explore → Current: one sheet with three simple views of the same numbers that color the map.
   Two measures: a dot for every country, and a sentence that says what the dots show.
   Countries: up to four side by side; a measure opens into a line chart when there are yearly figures.
   Table: every country, any columns, sorted by a tap and saved as a spreadsheet (CSV).
   It also finds the countries most like another one, for the country panel. The numbers come from current.js. */
window.Compare = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const KEY = 'knowledge.compare.v1', COL = ['#3978e0', '#c98500', '#b0488f', '#23a88c'];   // told apart by color-blind readers too
  const TABS = [['two', 'Two measures'], ['side', 'Countries'], ['table', 'Table']];
  const TRY = [['gni', 'happy', 'Income and happiness'], ['school', 'childm', 'School and child deaths'], ['gni', 'co2', 'Income and CO₂'], ['urban', 'fertility', 'Cities and births'], ['temp', 'gni', 'Heat and income'], ['dem', 'press', 'Democracy and free press']];
  const MAIN = ['pop', 'gni', 'life', 'happy', 'school', 'fertility', 'urban', 'gini', 'dem', 'homicide', 'co2', 'temp'];
  // how life is there, not how big the country is
  const LIKE = ['gni', 'life', 'childm', 'age', 'fertility', 'urban', 'school', 'net', 'farmjobs', 'gini', 'happy', 'relig', 'migrants', 'womenp', 'dem', 'rights', 'press', 'cpi', 'homicide', 'conflict', 'military', 'calories', 'meat', 'obese', 'alcohol', 'energy', 'renew', 'temp', 'rain'];
  const CONT = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
  let S = {tab: 'two', x: 'gni', y: 'life', iso: null, cols: ['pop', 'gni', 'life', 'happy', 'dem'], sort: 'pop', up: false};
  try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  let A = null, box = null, cont = '', all = false, openM = null, find = '', back = null, w = 0;

  /* ---------- the numbers ---------- */
  const L = id => A.lenses().find(x => x.id === id), isNum = x => x && x.v && x.scale !== 'cat' && x.fmt !== 'bal', usable = x => x && x.v && x.id !== 'blocs' && x.id !== 'ethnic';
  const cats = ok => Layers.CATS.map(c => [c[0], c[2].map(L).filter(ok)]).filter(c => c[1].length);
  const nm = iso => A.short(A.C().c[iso].n), low = n => /^[A-Z][a-z]+(?![a-z])(?! [A-Z])/.test(n) ? n[0].toLowerCase() + n.slice(1) : n;
  const contOf = iso => { const c = (A.C().c[iso].cont || [])[0] || ''; return c === 'Insular Oceania' ? 'Oceania' : c; };
  const isos = () => Object.keys(A.C().c);
  const byName = q => { const s = q.trim().toLowerCase(); if (!s) return null; const E = isos().map(i => [i, nm(i).toLowerCase(), A.C().c[i].n.toLowerCase()]); return (E.find(e => e[1] === s || e[2] === s) || E.find(e => e[1].startsWith(s) || e[2].startsWith(s)) || [])[0]; };
  const ranks = {};                           // each country's place among all, 0 lowest to 1 highest
  function rank(x) {
    if (ranks[x.id]) return ranks[x.id];
    const E = Object.entries(x.v).filter(e => typeof e[1] === 'number').sort((a, b) => a[1] - b[1]), r = {};
    for (let i = 0; i < E.length;) { let k = i; while (k < E.length && E[k][1] === E[i][1]) k++; for (let m = i; m < k; m++) r[E[m][0]] = E.length > 1 ? (i + k - 1) / 2 / (E.length - 1) : .5; i = k; }
    return ranks[x.id] = r;
  }
  const opts = (ok, sel, first) => (first ? `<option value="">${first}</option>` : '') + cats(ok).map(([c, l]) => `<optgroup label="${esc(c)}">${l.map(x => `<option value="${x.id}"${x.id === sel ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</optgroup>`).join('');
  const year = x => x.year && x.year !== 'now' ? (x.y ? 'mostly ' : '') + x.year : '';
  const UNIT = {density: 'people per km²', co2: 'metric tons', conflict: 'per 100,000 people a year', homicide: 'per 100,000 people', life: 'years', age: 'years', fertility: 'children per woman', press: 'out of 100', cpi: 'out of 100, high is clean', fh_score: 'out of 100', rain: 'mm a year', yield: 'metric tons', happy: 'out of 10'};
  const unit = x => UNIT[x.id] || (x.u || '').trim();
  /* short numbers for an axis */
  const tick = x => v => {
    const a = Math.abs(v), r = y => +y.toPrecision(6), n = a >= 1e12 ? r(v / 1e12) + 'T' : a >= 1e9 ? r(v / 1e9) + 'B' : a >= 1e6 ? r(v / 1e6) + 'M' : a >= 1e4 ? r(v / 1e3) + 'K' : r(v).toLocaleString(undefined, {maximumFractionDigits: 6});
    return (x.fmt === 'money' ? '$' : '') + n + (/^pct/.test(x.fmt) ? '%' : '');
  };
  const round10 = v => Math.abs(Math.log10(v) - Math.round(Math.log10(v))) < 1e-9, thin = (t, n) => { while (t.length > n) t = t.filter((v, i) => i % 2 === 0); return t; };
  const logTicks = (k, n) => { const t = k.ticks(n); const a = t.filter(round10); return thin(a.length >= 4 ? a : t.filter(v => /^[125](\.0+)?e/.test(v.toExponential())), n); };
  /* an axis: each step multiplies where the map's colors do, and it is cut short when a few countries are far out of line */
  function scale(x, vals, r0, r1, n) {
    const s = vals.slice().sort(d3.ascending), lo = s[0], hi = s[s.length - 1];
    if (x.log) { const k = d3.scaleLog().domain([lo * .85, hi * 1.15]).range([r0, r1]); return {k, t: logTicks(k, n), far: 0}; }
    const p = d3.quantile(s, .97), cut = hi > p * 2.2 && p > 0 && s.length > 30, top = cut ? p * 1.15 : hi, pad = (top - lo) * .04 || 1;
    const k = d3.scaleLinear().domain([lo >= 0 && lo < pad * 3 ? 0 : lo - pad, top + pad]).nice(n).range([r0, r1]).clamp(true); if (/^pct/.test(x.fmt) && hi <= 100 && k.domain()[1] > 100) k.domain([k.domain()[0], 101]);
    return {k, t: k.ticks(n), far: cut ? s.filter(v => v > k.domain()[1]).length : 0};
  }

  /* ---------- countries most like this one ---------- */
  function like(iso) {
    const M = LIKE.map(L).filter(isNum).map(x => [x, rank(x)]), mine = M.filter(m => m[1][iso] != null); if (mine.length < 15) return [];
    return isos().filter(i => i !== iso).map(i => {
      const both = mine.filter(m => m[1][i] != null); if (both.length < mine.length * .75) return null;
      let d = 0, far = null, fd = -1; both.forEach(([x, r]) => { const calm = x.id === 'conflict' && x.v[i] < 1 && x.v[iso] < 1, q = calm ? 0 : Math.abs(r[i] - r[iso]);   // a few deaths more or less are not a war
        d += q * q; if (q > fd) { fd = q; far = x; } });
      return {i, d: d / both.length, far};
    }).filter(Boolean).sort((a, b) => a.d - b.d);
  }
  const likes = {}, top = iso => likes[iso] || (likes[iso] = like(iso).slice(0, 5));
  function likeHTML(iso) {
    if (!A || !A.C() || !L('gni')) return ''; const T = top(iso); if (!T.length) return '';
    return `<h4>Most like ${esc(nm(iso))}</h4><div class="clk">${T.map(t => `<button data-cmp="pair" data-iso="${t.i}" title="Compare the two">${A.flag(A.C().c[t.i].iso2)}<span><b>${esc(nm(t.i))}</b><small>Main difference: ${esc(low(t.far.n))}, ${esc(A.fmt(t.far, t.far.v[t.i]))} (${esc(nm(iso))}: ${esc(A.fmt(t.far, t.far.v[iso]))})</small></span></button>`).join('')}</div>
      <p class="note">Closest on ${LIKE.length} measures of daily life, such as income, health, freedom and climate. Size is left out. Tap one to compare.</p>`;
  }

  /* ---------- the sheet ---------- */
  function mount(root, api) {
    A = api; box = document.createElement('section'); box.className = 'cmpw'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Compare'); root.appendChild(box);
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-cmp]'); if (!b) return; const a = b.dataset.cmp, me = A.sel();
      if (a === 'open') open();
      else if (a === 'with') { S.iso = [me, ...(S.iso || []).filter(i => i !== me)].slice(0, 4); if (S.iso.length < 2 && top(me)[0]) S.iso.push(top(me)[0].i); open('side'); }
      else if (a === 'pair') { S.iso = [me, b.dataset.iso]; open('side'); }
    });
    box.addEventListener('click', click); box.addEventListener('change', change);
    box.addEventListener('input', e => { if (e.target.id === 'cmq') { find = e.target.value; rows(); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden && box.offsetParent) close(); });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'cmadd') add(e.target.value); });
    new ResizeObserver(() => { if (box.hidden || Math.abs(box.clientWidth - w) < 2) return; w = box.clientWidth; if (S.tab === 'two') plot(); else if (S.tab === 'side' && openM) line(); }).observe(box);
  }
  function open(tab) {
    back = document.activeElement; if (tab) S.tab = tab;
    A.ready().then(() => {
      if (!S.iso) S.iso = A.sel() ? [A.sel(), ...top(A.sel()).slice(0, 1).map(t => t.i)] : ['USA', 'CHN', 'IND'];
      S.iso = S.iso.filter(i => A.C().c[i]); S.cols = S.cols.filter(i => usable(L(i))); if (!isNum(L(S.x))) S.x = 'gni'; if (!isNum(L(S.y))) S.y = 'life'; if (S.sort !== 'name' && !S.cols.includes(S.sort)) S.sort = S.cols[0] || 'name';
      save(); box.hidden = false; w = box.clientWidth; render(); box.querySelector('[role=tab][aria-selected=true]').focus({preventScroll: true});
    });
  }
  function close() { box.hidden = true; if (back && back.isConnected) back.focus({preventScroll: true}); }
  function render() {
    box.innerHTML = `<header class="cmh"><b>Compare</b><div class="cmt" role="tablist">${TABS.map(([k, n]) => `<button role="tab" aria-selected="${k === S.tab}" data-tab="${k}">${n}</button>`).join('')}</div><button class="ib" data-x="1" aria-label="Close" title="Close">×</button></header><div class="cmb" id="cmb"></div>`;
    ({two, side, table}[S.tab] || two)();
  }
  const body = () => box.querySelector('#cmb');
  function go(iso) { close(); A.select(iso); }

  /* ---------- two measures ---------- */
  function two() {
    const now = S.x + ',' + S.y;
    body().innerHTML = `<p class="cmi">Pick two measures. Each dot is a country.</p>
      <div class="cmr"><label>Up the side<select class="sel" id="cmy">${opts(isNum, S.y)}</select></label><label>Along the bottom<select class="sel" id="cmx">${opts(isNum, S.x)}</select></label></div>
      <div class="chips"><span class="note">Try</span>${TRY.map(([x, y, n]) => `<button class="chip${now === x + ',' + y ? ' on' : ''}" data-try="${x},${y}">${n}</button>`).join('')}</div>
      <p class="cms" id="cms"></p>
      <div class="cmp-p" id="cmplot"></div>
      <div class="chips"><span class="note">Highlight</span>${['', ...CONT].map(c => `<button class="chip${c === cont ? ' on' : ''}" aria-pressed="${c === cont}" data-cont="${c}">${c || 'All'}</button>`).join('')}</div>
      <div class="btns"><button class="ic" data-totable="1">See these numbers in a table</button></div><div class="note" id="cmn"></div>`;
    plot();
  }
  /* how closely two measures rise and fall together, from -1 to 1, by rank, so a few extreme countries cannot decide it */
  function together(P) {
    const r = k => { const o = P.map((p, i) => [p[k], i]).sort((a, b) => a[0] - b[0]), R = []; for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let m = i; m < j; m++) R[o[m][1]] = (i + j - 1) / 2; i = j; } return R; };
    const a = r('x'), b = r('y'), ma = d3.mean(a), mb = d3.mean(b); let n = 0, da = 0, db = 0;
    a.forEach((v, i) => { n += (v - ma) * (b[i] - mb); da += (v - ma) ** 2; db += (b[i] - mb) ** 2; }); return da && db ? n / Math.sqrt(da * db) : 0;
  }
  function plot() {
    const el = box.querySelector('#cmplot'); if (!el) return;
    const X = L(S.x), Y = L(S.y), W = el.clientWidth, sm = W < 620, H = Math.round(Math.min(W * (sm ? .95 : .56), Math.max(300, innerHeight * .56))), m = {l: 56, r: 14, t: 26, b: 44};
    const say = box.querySelector('#cms'), note = box.querySelector('#cmn'), b = x => `<b>${esc(low(x.n))}</b>`;
    if (S.x === S.y) { say.textContent = 'Pick two different measures.'; el.innerHTML = note.innerHTML = ''; return; }
    const P = isos().filter(i => typeof X.v[i] === 'number' && typeof Y.v[i] === 'number' && (!X.log || X.v[i] > 0) && (!Y.log || Y.v[i] > 0)).map(i => ({i, x: X.v[i], y: Y.v[i], c: contOf(i), pop: A.C().c[i].pop || 0}));
    if (P.length < 3) { say.textContent = 'Too few countries have both numbers.'; el.innerHTML = note.innerHTML = ''; return; }
    if (P.length < 12) say.textContent = `Only ${P.length} countries have both numbers, too few to show a pattern.`;
    else {
      const r = together(P), a = Math.abs(r), how = a >= .7 ? 'strong' : a >= .4 ? 'clear' : 'weak';
      say.innerHTML = a < .2 ? `There is no real link between ${b(X)} and ${b(Y)}.` : `Countries that are higher on ${b(X)} tend to be ${r > 0 ? 'higher' : 'lower'} on ${b(Y)}. The link is ${how}${how === 'weak' ? ', with many exceptions' : ''}. <span class="note">That does not prove one causes the other. Something else may drive both.</span>`;
    }
    const sx = scale(X, P.map(p => p.x), m.l, W - m.r, sm ? 4 : 7), sy = scale(Y, P.map(p => p.y), H - m.b, m.t, sm ? 5 : 6), tx = tick(X), ty = tick(Y), far = sx.far + sy.far, me = A.sel();
    P.forEach(p => { p.px = sx.k(p.x); p.py = sy.k(p.y); p.on = !cont || p.c === cont; });
    const D = P.slice().sort((a, b) => (a.on - b.on) || ((a.i === me) - (b.i === me)) || b.pop - a.pop);
    // names: the chosen country, then the most populous, wherever there is room
    const taken = [], names = [];
    P.filter(p => p.on).sort((a, b) => ((b.i === me) - (a.i === me)) || b.pop - a.pop).slice(0, sm ? 14 : 44).forEach(p => {
      const n = nm(p.i), w = n.length * 6.6 + 4; if (names.length >= (sm ? 7 : 20)) return;
      for (const [x, al] of [[p.px + 8, 'start'], [p.px - 8, 'end']]) {
        const l = al === 'start' ? x : x - w, q = [l, p.py - 7, l + w, p.py + 7];
        if (l < m.l || l + w > W - 2 || taken.some(t => q[0] < t[2] && q[2] > t[0] && q[1] < t[3] && q[3] > t[1])) continue;
        taken.push(q); names.push([x, p.py + 4, al, n, p.i === me]); return;
      }
    });
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(Y.n)} against ${esc(X.n)} for ${P.length} countries. The table view has every number.">
      ${sy.t.map(v => `<line class="g" x1="${m.l}" x2="${W - m.r}" y1="${sy.k(v)}" y2="${sy.k(v)}"/><text x="${m.l - 8}" y="${sy.k(v) + 4}" text-anchor="end">${ty(v)}</text>`).join('')}
      ${sx.t.map(v => `<line class="g" x1="${sx.k(v)}" x2="${sx.k(v)}" y1="${m.t}" y2="${H - m.b}"/><text x="${sx.k(v)}" y="${H - m.b + 16}" text-anchor="middle">${tx(v)}</text>`).join('')}
      <text class="ax" x="4" y="13">↑ ${esc(Y.n)}${unit(Y) && !sm ? `, ${esc(unit(Y))}` : ''}</text><text class="ax" x="${W - m.r}" y="${H - 8}" text-anchor="end">${esc(X.n)}${unit(X) && !sm ? `, ${esc(unit(X))}` : ''} →</text>
      ${D.map(p => `<circle cx="${p.px}" cy="${p.py}" r="${p.i === me ? 7 : 5}" class="${p.i === me ? 'me' : p.on ? '' : 'off'}"/>`).join('')}
      ${names.map(n => `<text class="nm${n[4] ? ' me' : ''}" x="${n[0]}" y="${n[1]}" text-anchor="${n[2]}">${esc(n[3])}</text>`).join('')}<circle class="hv" r="8" hidden/></svg><div class="cmtip" hidden></div>`;
    note.innerHTML = `${P.length} countries have both numbers.${X.log || Y.log ? ' Where an axis goes 10, 100, 1,000, each step multiplies.' : ''}${far ? ` ${far} ${far === 1 ? 'country is off the scale and sits' : 'countries are off the scale and sit'} at the edge.` : ''}<details><summary>About these numbers</summary>${[Y, X].map(x => `<p><b>${esc(x.n)}</b>: ${x.note ? esc(x.note) + '. ' : ''}<a class="lk" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.src)}</a>${year(x) ? ', ' + esc(year(x)) : ''}.</p>`).join('')}</details>`;
    const svg = el.querySelector('svg'), tip = el.querySelector('.cmtip'), hv = el.querySelector('.hv');
    const near = e => { const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bd = e.pointerType === 'mouse' ? 18 : 28; P.forEach(p => { const d = Math.hypot(p.px - x, p.py - y) + (p.on ? 0 : 10); if (d < bd) { bd = d; b = p; } }); return b; };
    const show = (p, keep) => {
      if (!p) { tip.hidden = true; hv.setAttribute('hidden', ''); return; }
      hv.removeAttribute('hidden'); hv.setAttribute('cx', p.px); hv.setAttribute('cy', p.py);
      tip.innerHTML = `<b>${esc(nm(p.i))}</b><span>${esc(Y.n)}: ${esc(A.fmt(Y, p.y))}</span><span>${esc(X.n)}: ${esc(A.fmt(X, p.x))}</span>${keep ? `<div class="btns"><button class="ic" data-map="${p.i}">See on the map</button><button class="ic" data-side="${p.i}">Side by side</button></div>` : '<small>Click for more</small>'}`;
      tip.classList.toggle('keep', !!keep); tip.hidden = false; tip.style.left = tip.style.top = '0';
      const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(0, p.px + 14 + w > W ? p.px - w - 14 : p.px + 14) + 'px'; tip.style.top = Math.max(0, Math.min(H - h, p.py - h / 2)) + 'px';
    };
    let held = null;
    svg.addEventListener('pointermove', e => { if (!held && e.pointerType === 'mouse') { const p = near(e); svg.style.cursor = p ? 'pointer' : ''; show(p); } });
    svg.addEventListener('pointerleave', () => { if (!held) show(null); });
    svg.addEventListener('click', e => { held = near(e); show(held, true); });
  }

  /* ---------- countries side by side ---------- */
  function side() {
    const I = S.iso, full = I.length >= 4;
    body().innerHTML = `<p class="cmi">Put up to four countries next to each other. Tap a measure with an arrow to see it over time.</p>
      <div class="cmw">${I.map((i, n) => `<span class="cmc"><i style="background:${COL[n]}"></i>${A.flag(A.C().c[i].iso2)}${esc(nm(i))}<button data-rm="${i}" aria-label="Remove ${esc(nm(i))}">×</button></span>`).join('')}
        ${full ? '<span class="note">Remove one to add another.</span>' : `<input class="in" id="cmadd" type="search" placeholder="Add a country" aria-label="Add a country" list="cmlist" autocomplete="off"><datalist id="cmlist">${isos().filter(i => !I.includes(i)).map(i => `<option value="${esc(nm(i))}">`).join('')}</datalist>`}</div>
      ${I.length ? sideRows(I) : '<p class="note">Add a country to begin.</p>'}`;
    if (openM) line();
  }
  function sideRows(I) {
    const G = all ? cats(usable) : [['', MAIN.map(L).filter(usable)]], YX = A.index();
    const cell = (x, i, n) => { const v = x.v[i], r = x.scale === 'cat' ? null : rank(x)[i]; return `<div class="cmv" role="cell">${v == null ? '<span class="note">No figure</span>' : esc(A.fmt(x, v))}${r != null ? `<i title="${esc(nm(i))} is higher than ${Math.round(r * 100)}% of countries"><u style="width:${Math.max(3, r * 100)}%;background:${COL[n]}"></u></i>` : ''}</div>`; };
    const row = x => { const t = YX[x.id] && isNum(x), o = t && openM === x.id; return `<div class="cmrow" role="row"><div class="cmk" role="rowheader">${t ? `<button data-m="${x.id}" aria-expanded="${o}">${esc(x.n)}</button>` : esc(x.n)}</div>${I.map((i, n) => cell(x, i, n)).join('')}</div>${o ? '<div class="cml" id="cmline"></div>' : ''}`; };
    return `<div class="cmg" style="--n:${I.length}"><div role="table" aria-label="Countries side by side"><div class="cmrow hd" role="row"><div class="cmk" role="columnheader"><span class="note">Bars show where it stands among all countries, lowest to highest.</span></div>${I.map((i, n) => `<div class="cmv" role="columnheader"><b><em style="background:${COL[n]}"></em>${esc(nm(i))}</b></div>`).join('')}</div>
      ${G.map(([c, l]) => `${c ? `<h4>${esc(c)}</h4>` : ''}${l.filter(x => I.some(i => x.v[i] != null)).map(row).join('')}`).join('')}</div>
      <div class="btns" style="margin-top:14px"><button class="ic" data-all="1">${all ? 'Show only the main measures' : `Show all ${cats(usable).reduce((n, c) => n + c[1].length, 0)} measures`}</button></div></div>`;
  }
  function line() {
    const el = box.querySelector('#cmline'), id = openM; if (!el) return; if (!el.firstChild) el.innerHTML = '<p class="note">Loading…</p>';
    A.years(id).then(D => {
      if (id !== openM || !el.isConnected) return; if (!D) { el.innerHTML = '<p class="note">The yearly figures could not load. Check the connection and try again.</p>'; return; }
      const x = L(id), W = el.clientWidth, sm = W < 620, m = {l: 54, r: sm ? 14 : 130, t: 12, b: 26}, H = sm ? 220 : 250;
      const R = S.iso.filter(i => D.v[i]).map(i => ({i, c: COL[S.iso.indexOf(i)], p: D.v[i].slice(1).map((v, k) => [D.v[i][0] + k, v]).filter(p => p[1] != null && p[0] >= D.from && p[0] <= D.to && (!x.log || p[1] > 0))})).filter(r => r.p.length);
      if (!R.length) { el.innerHTML = '<p class="note">No yearly figures for these countries.</p>'; return; }
      const last = r => r.p[r.p.length - 1], vs = R.flatMap(r => r.p.map(p => p[1])), y0 = d3.min(R, r => r.p[0][0]), y1 = d3.max(R, r => last(r)[0]), lo = d3.min(vs), hi = d3.max(vs), log = x.log && hi / lo > 30;
      const sx = d3.scaleLinear().domain([y0, Math.max(y1, y0 + 1)]).range([m.l, W - m.r]);
      const sy = (log ? d3.scaleLog().domain([lo * .9, hi * 1.1]) : d3.scaleLinear().domain([lo >= 0 && lo < hi * .5 ? 0 : lo, hi === lo ? hi + 1 : hi]).nice(5)).range([H - m.b, m.t]), yt = log ? logTicks(sy, 6) : sy.ticks(5);
      const ln = d3.line().x(p => sx(p[0])).y(p => sy(p[1])), segs = r => { const o = [[]]; r.p.forEach((p, k) => { if (k && p[0] - r.p[k - 1][0] > D.keep + 1) o.push([]); o[o.length - 1].push(p); }); return o; };
      // names at the ends of the lines, unless two would collide; the key above always names them
      const ends = R.map(r => [r, sy(last(r)[1])]).sort((a, b) => a[1] - b[1]), clash = ends.some((e, k) => k && e[1] - ends[k - 1][1] < 14);
      el.innerHTML = `${R.length > 1 ? `<div class="lgc cmkey">${R.map(r => `<span><i style="background:${r.c}"></i>${esc(nm(r.i))}</span>`).join('')}</div>` : ''}<div class="cmp-p"><svg width="${W}" height="${H}" role="img" aria-label="${esc(x.n)}, ${y0} to ${y1}: ${esc(R.map(r => `${nm(r.i)} from ${A.fmt(x, r.p[0][1])} to ${A.fmt(x, last(r)[1])}`).join('; '))}">
        ${yt.map(v => `<line class="g" x1="${m.l}" x2="${W - m.r}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${m.l - 8}" y="${sy(v) + 4}" text-anchor="end">${tick(x)(v)}</text>`).join('')}
        ${sx.ticks(sm ? 4 : 8).filter(v => v % 1 === 0).map(v => `<text x="${sx(v)}" y="${H - 8}" text-anchor="middle">${v}</text>`).join('')}
        <line class="xh" y1="${m.t}" y2="${H - m.b}" hidden/>
        ${R.map(r => segs(r).map(s => `<path d="${ln(s)}" stroke="${r.c}"/>`).join('') + `<circle class="end" cx="${sx(last(r)[0])}" cy="${sy(last(r)[1])}" r="4.5" fill="${r.c}"/>`).join('')}
        ${sm || clash ? '' : ends.map(([r, y]) => `<text class="nm" x="${sx(last(r)[0]) + 10}" y="${y + 4}">${esc(nm(r.i).length > 17 ? nm(r.i).slice(0, 16) + '…' : nm(r.i))}</text>`).join('')}</svg><div class="cmtip" hidden></div></div>
        <p class="note">${x.note ? esc(x.note) + '. ' : ''}<a class="lk" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.src)}</a></p>`;
      const svg = el.querySelector('svg'), tip = el.querySelector('.cmtip'), xh = el.querySelector('.xh');
      const at = (r, y) => { let b = null; for (const p of r.p) { if (p[0] > y) break; b = p; } return b && y - b[0] <= D.keep ? b : null; };
      const move = e => {
        const b = svg.getBoundingClientRect(), y = Math.round(Math.max(y0, Math.min(y1, sx.invert(e.clientX - b.left)))), px = sx(y); xh.removeAttribute('hidden'); xh.setAttribute('x1', px); xh.setAttribute('x2', px);
        tip.innerHTML = `<b>${y}</b>${R.map(r => [r, at(r, y)]).sort((a, b) => (b[1] ? b[1][1] : -1e99) - (a[1] ? a[1][1] : -1e99)).map(([r, p]) => `<span><i style="background:${r.c}"></i>${esc(nm(r.i))}: ${p ? esc(A.fmt(x, p[1])) : 'no figure'}</span>`).join('')}`; tip.hidden = false; tip.style.left = '0';
        const w = tip.offsetWidth; tip.style.left = (px + 12 + w > W ? Math.max(0, px - w - 12) : px + 12) + 'px'; tip.style.top = m.t + 'px';
      };
      svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', () => { tip.hidden = true; xh.setAttribute('hidden', ''); });
    });
  }
  function add(q) { const i = byName(q); if (!i || S.iso.includes(i) || S.iso.length >= 4) return; S.iso.push(i); save(); side(); const a = box.querySelector('#cmadd'); if (a && innerWidth > 760) a.focus(); }

  /* ---------- the table ---------- */
  function table() {
    body().innerHTML = `<p class="cmi">Every country. Tap a heading to sort by it, or a country to see it on the map.</p>
      <div class="cmr"><input class="in" id="cmq" type="search" placeholder="Find a country" aria-label="Find a country" autocomplete="off" value="${esc(find)}"><select class="sel" id="cmcont" aria-label="Continent">${['', ...CONT].map(c => `<option value="${c}"${c === cont ? ' selected' : ''}>${c || 'All continents'}</option>`).join('')}</select>
        <select class="sel" id="cmcol" aria-label="Add a column">${opts(x => usable(x) && !S.cols.includes(x.id), '', 'Add a column')}</select><button class="ic" data-csv="view">Download this table</button><button class="ic" data-csv="all">Download everything</button></div>
      <div class="cmx" id="cmx0"></div><p class="note">Downloads are CSV files, which open in Excel, Google Sheets and Numbers.</p>`;
    rows();
  }
  function list() {
    const q = find.trim().toLowerCase(), x = S.sort === 'name' ? null : L(S.sort), val = i => !x ? nm(i) : x.scale === 'cat' ? (x.v[i] == null ? null : A.fmt(x, x.v[i])) : x.v[i];
    return isos().filter(i => (!cont || contOf(i) === cont) && (!q || nm(i).toLowerCase().includes(q) || A.C().c[i].n.toLowerCase().includes(q))).sort((a, b) => {
      const p = val(a), r = val(b); if (p == null || r == null) return (p == null) - (r == null) || nm(a).localeCompare(nm(b));
      const d = typeof p === 'string' ? p.localeCompare(r) : p - r; return (S.up ? d : -d) || nm(a).localeCompare(nm(b));
    });
  }
  function rows() {
    const el = box.querySelector('#cmx0'); if (!el) return; const C = S.cols.map(L).filter(usable), T = list(), ar = k => S.sort === k ? `<i>${S.up ? '▲' : '▼'}</i>` : '', as = k => S.sort === k ? ` aria-sort="${S.up ? 'ascending' : 'descending'}"` : '';
    el.innerHTML = `<table><thead><tr><th${as('name')}><button data-sort="name">Country ${ar('name')}</button></th>${C.map(x => `<th${as(x.id)}><button data-sort="${x.id}" title="${esc([x.note, unit(x), year(x)].filter(Boolean).join('. '))}">${esc(x.n)} ${ar(x.id)}</button><button class="rx" data-drop="${x.id}" aria-label="Remove the column ${esc(x.n)}" title="Remove this column">×</button></th>`).join('')}</tr></thead>
      <tbody>${T.map(i => `<tr><th scope="row"><button data-map="${i}">${A.flag(A.C().c[i].iso2)}<span>${esc(nm(i))}</span></button></th>${C.map(x => `<td${x.y && x.y[i] ? ` title="${esc(x.y[i])}"` : ''}>${x.v[i] == null ? '<span class="note">–</span>' : esc(A.fmt(x, x.v[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table>${T.length ? '' : '<p class="note" style="padding:10px">No country matches.</p>'}`;
  }
  function csv(every) {
    const C = every ? cats(usable).flatMap(c => c[1]) : S.cols.map(L).filter(usable), I = every ? isos().sort((a, b) => nm(a).localeCompare(nm(b))) : list();
    const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const u = x => [x.fmt === 'money' ? '$' : /^pct/.test(x.fmt) ? '%' : x.fmt === 'bal' ? '-100 buys it all, 100 sells it all' : unit(x), year(x)].filter(Boolean).join(', ');
    const out = [['Country', 'Code', 'Continent', ...C.map(x => x.n + (u(x) ? ` (${u(x)})` : ''))], ...I.map(i => [nm(i), i, contOf(i), ...C.map(x => x.v[i] == null ? '' : x.scale === 'cat' ? A.fmt(x, x.v[i]) : x.v[i])])].map(r => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + out], {type: 'text/csv'})); a.download = every ? 'countries-all-measures.csv' : 'countries.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* ---------- taps ---------- */
  function click(e) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.x) close();
    else if (d.tab) { S.tab = d.tab; save(); render(); box.querySelector(`[data-tab="${d.tab}"]`).focus(); }
    else if (d.try) { [S.x, S.y] = d.try.split(','); save(); two(); box.querySelector(`[data-try="${d.try}"]`).focus({preventScroll: true}); }
    else if (d.cont != null) { cont = d.cont; box.querySelectorAll('[data-cont]').forEach(c => { c.classList.toggle('on', c.dataset.cont === cont); c.setAttribute('aria-pressed', c.dataset.cont === cont); }); plot(); }
    else if (d.map) go(d.map);
    else if (d.side) { S.iso = [...S.iso.filter(i => i !== d.side).slice(0, 3), d.side]; S.tab = 'side'; save(); render(); }
    else if (d.totable) { S.cols = [S.y, S.x]; S.sort = S.y; S.up = false; find = ''; S.tab = 'table'; save(); render(); }
    else if (d.rm) { S.iso = S.iso.filter(i => i !== d.rm); save(); side(); }
    else if (d.all) { all = !all; const t = body().scrollTop; side(); body().scrollTop = all ? t : 0; }
    else if (d.m) { openM = openM === d.m ? null : d.m; const t = body().scrollTop; side(); body().scrollTop = t; const r = box.querySelector(`[data-m="${d.m}"]`); if (r) r.focus({preventScroll: true}); }
    else if (d.sort) { if (S.sort === d.sort) S.up = !S.up; else { S.sort = d.sort; S.up = d.sort === 'name'; } save(); rows(); const r = box.querySelector(`[data-sort="${d.sort}"]`); if (r) r.focus({preventScroll: true}); }
    else if (d.drop) { S.cols = S.cols.filter(c => c !== d.drop); if (S.sort === d.drop) { S.sort = S.cols[0] || 'name'; S.up = S.sort === 'name'; } save(); table(); }
    else if (d.csv) csv(d.csv === 'all');
  }
  function change(e) {
    const t = e.target;
    if (t.id === 'cmx' || t.id === 'cmy') { S[t.id[2]] = t.value; save(); two(); box.querySelector('#' + t.id).focus({preventScroll: true}); }
    else if (t.id === 'cmadd') add(t.value);
    else if (t.id === 'cmcont') { cont = t.value; rows(); }
    else if (t.id === 'cmcol' && t.value) { S.cols.push(t.value); S.sort = t.value; S.up = false; save(); table(); const w = box.querySelector('#cmx0'); w.scrollLeft = w.scrollWidth; }
  }
  return {mount, open, likeHTML};
})();
