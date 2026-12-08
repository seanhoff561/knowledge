/* Things to try inside the summaries of Learn: a chart with one to three sliders, or a short game, shown right after the
   paragraph that explains it. Labs.of(subject) lists them as {id, after}; Labs.html(id) is the empty box and
   Labs.mount(element) brings every box inside it to life. Nothing here is saved. */
window.Labs = (function () {
  const B = '#338ced', O = '#e76624', A = '#00a888';      // blue, orange, aqua: told apart by color-blind readers on this background
  const $ = n => (n < 0 ? '−' : '') + '$' + Math.round(Math.abs(n)).toLocaleString('en-US');
  const $2 = n => (n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(2);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const range = (n, f) => Array.from({length: n}, (_, i) => f(i));

  /* ---------- a line chart ---------- */
  // o: x, y [from, to], fx, fy (labels), lines [{n, c, p: [[x, y]], dash, end}], band {c, lo, hi}, marks [{x, n}], dots [{x, y, c, n}], bars, label, tip
  function ticks(a, b, n) {
    const raw = (b - a) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), s = [1, 2, 2.5, 5, 10].find(k => k * p >= raw) * p, out = [];
    for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + 1e-9; v += s) out.push(+v.toFixed(10));
    return out;
  }
  function chart(box, o) {
    const W = Math.max(260, box.clientWidth || 600), H = o.h || 250, L = 52, R = o.right || 16, T = 14, D = 38;
    const X = v => L + (v - o.x[0]) / (o.x[1] - o.x[0]) * (W - L - R), Y = v => T + (1 - (v - o.y[0]) / (o.y[1] - o.y[0])) * (H - T - D);
    const inY = v => clamp(v, o.y[0] - (o.y[1] - o.y[0]), o.y[1] + (o.y[1] - o.y[0]));
    const path = p => p.map((q, i) => (i ? 'L' : 'M') + X(q[0]).toFixed(1) + ' ' + Y(inY(q[1])).toFixed(1)).join('');
    const xt = ticks(o.x[0], o.x[1], W < 420 ? 4 : 7), yt = ticks(o.y[0], o.y[1], 4), id = 'lb' + Math.random().toString(36).slice(2, 8);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${o.label || ''}"><clipPath id="${id}"><rect x="${L}" y="${T - 6}" width="${W - L - R}" height="${H - T - D + 12}"/></clipPath>`;
    s += yt.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v === 0 ? 'lax' : 'lgr'}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${o.fy(v)}</text>`).join('');
    s += xt.map(v => `<text x="${X(v)}" y="${H - D + 18}" text-anchor="middle">${o.fx(v)}</text>`).join('');
    s += `<text x="${(L + W - R) / 2}" y="${H - 3}" text-anchor="middle" class="lxl">${o.xl || ''}</text><g clip-path="url(#${id})">`;
    if (o.band) s += `<path d="${path(o.band.hi)}${path(o.band.lo.slice().reverse()).replace('M', 'L')}Z" fill="${o.band.c}" opacity=".16"/>`;
    if (o.bars) { const w = Math.max(2, (W - L - R) / o.bars.p.length - 2); s += o.bars.p.map(q => `<rect x="${(X(q[0]) - w / 2).toFixed(1)}" y="${Y(q[1]).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0, Y(0) - Y(q[1])).toFixed(1)}" rx="${Math.min(3, w / 3)}" fill="${q[2] || o.bars.c}"/>`).join(''); }
    s += (o.marks || []).map(m => m.y != null ? `<line x1="${L}" x2="${W - R}" y1="${Y(m.y)}" y2="${Y(m.y)}" class="lmk"/><text x="${L + 6}" y="${Y(m.y) - 6}">${m.n}</text>` : `<line x1="${X(m.x)}" x2="${X(m.x)}" y1="${T}" y2="${H - D}" class="lmk"/>`).join('');
    s += (o.lines || []).map(l => `<path d="${path(l.p)}" fill="none" stroke="${l.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${l.dash ? ' stroke-dasharray="5 5"' : ''}/>`).join('');
    s += (o.dots || []).map(d => `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="5" fill="${d.c}" class="ldt"/>`).join('') + '</g><g class="ltip"></g></svg>';
    const key = (o.lines || []).filter(l => l.n).concat(o.band ? [{n: o.band.n, c: o.band.c, band: 1}] : []);
    box.innerHTML = (key.length > 1 ? `<div class="lkey">${key.map(l => `<span><i style="${l.band ? `background:${l.c};opacity:.35;height:10px` : `border-top:2px ${l.dash ? 'dashed' : 'solid'} ${l.c};height:0`}"></i>${l.n}</span>`).join('')}</div>` : '') + s;
    if (!o.tip) return;
    const svg = box.querySelector('svg'), g = svg.querySelector('.ltip');
    svg.onpointermove = e => {
      const r = svg.getBoundingClientRect(), v = clamp(Math.round(o.x[0] + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (o.x[1] - o.x[0])), o.x[0], o.x[1]), t = o.tip(v);
      if (!t) { g.innerHTML = ''; return; }
      const w = Math.max(...t.map(x => x.length)) * 6.4 + 16, x = X(v) + w + 14 > W ? X(v) - w - 8 : X(v) + 8;
      g.innerHTML = `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - D}" class="lmk"/><rect x="${x}" y="${T}" width="${w}" height="${t.length * 17 + 10}" rx="5"/>${t.map((n, i) => `<text x="${x + 8}" y="${T + 18 + i * 17}"${i ? '' : ' class="b"'}>${n}</text>`).join('')}`;
    };
    svg.onpointerleave = () => { g.innerHTML = ''; };
  }

  /* ---------- sliders, choices and results ---------- */
  // C: [{k, n, a, b, s, v, f}] sliders, or {k, n, opts: [[value, label]], v}
  function panel(el, C, draw) {
    const v = {}; C.forEach(c => { v[c.k] = c.v; });
    el.innerHTML = `<div class="lctl">${C.map(c => c.opts ? `<div class="lch" role="group" aria-label="${c.n}">${c.opts.map(([x, l]) => `<button class="ic${x === c.v ? ' on' : ''}" aria-pressed="${x === c.v}" data-k="${c.k}" data-v="${x}">${l}</button>`).join('')}</div>`
      : `<label><span>${c.n} <b data-o="${c.k}">${c.f(c.v)}</b></span><input type="range" min="${c.a}" max="${c.b}" step="${c.s}" value="${c.v}" data-k="${c.k}" aria-valuetext="${c.f(c.v)}"></label>`).join('')}</div><div class="lout" aria-live="polite"></div><div class="lcht"></div><p class="note lnt"></p>`;
    const out = el.querySelector('.lout'), box = el.querySelector('.lcht'), nt = el.querySelector('.lnt');
    const go = () => draw(v, {stats: L => { out.innerHTML = L.map(([n, x]) => `<div><span>${n}</span><b>${x}</b></div>`).join(''); }, chart: o => chart(box, o), box, note: t => { nt.textContent = t; }});
    el.oninput = e => { const c = C.find(c => c.k === e.target.dataset.k); if (!c || c.opts) return; v[c.k] = +e.target.value; e.target.setAttribute('aria-valuetext', c.f(v[c.k])); el.querySelector(`[data-o="${c.k}"]`).textContent = c.f(v[c.k]); go(); };
    el.onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; v[b.dataset.k] = b.dataset.v; el.querySelectorAll(`button[data-k="${b.dataset.k}"]`).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); go(); };
    go(); return go;
  }
  const pct = (d = 0) => v => v.toFixed(d) + '%';
  const short = v => v === 0 ? '$0' : Math.abs(v) >= 1e6 ? '$' + +(v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1e3 ? '$' + +(v / 1e3).toFixed(1) + 'k' : '$' + +v.toFixed(0);

  /* ---------- the labs ---------- */
  const LAB = {
    growth: {n: 'Watch interest grow', rel: {'money-basics': 'Compound interest'}, go: el => panel(el, [
      {k: 'm', n: 'You put in each month', a: 50, b: 1000, s: 50, v: 200, f: $}, {k: 'r', n: 'Growth a year', a: 0, b: 10, s: .5, v: 6, f: pct(1)}, {k: 'f', n: 'Fee a year', a: 0, b: 2, s: .1, v: 1, f: pct(1)}], (v, U) => {
      const N = 40, run = r => { const q = Math.pow(1 + r / 100, 1 / 12) - 1, p = [[0, 0]]; let s = 0; for (let y = 1; y <= N; y++) { for (let i = 0; i < 12; i++) s = s * (1 + q) + v.m; p.push([y, s]); } return p; };
      const a = run(v.r), b = run(v.r - v.f), c = range(N + 1, y => [y, v.m * 12 * y]), top = Math.max(a[N][1], c[N][1]) * 1.05;
      U.stats([['You put in', $(c[N][1])], ['After 40 years', $(a[N][1])], ['With the fee', $(b[N][1])], ['The fee took', $(a[N][1] - b[N][1])]]);
      U.chart({x: [0, N], y: [0, top], fx: x => x, fy: short, xl: 'Years', label: `Savings over 40 years: ${$(a[N][1])} without the fee, ${$(b[N][1])} with it, ${$(c[N][1])} put in`, lines: [{n: 'Without the fee', c: B, p: a}, {n: 'With the fee', c: O, p: b}, {n: 'What you put in', c: A, dash: 1, p: c}],
        tip: x => ['Year ' + x, 'Without the fee ' + $(a[x][1]), 'With the fee ' + $(b[x][1]), 'Put in ' + $(c[x][1])]});
      U.note('Real growth is never this even, and prices rise as well.');
    })},

    market: {n: 'Move supply and demand', rel: {'econ-basics': 'Supply and demand', 'econ-micro': 'Why curves slope'}, go: (el, sub) => {
      const full = sub === 'econ-micro';
      return panel(el, [{k: 'd', n: 'Demand for coffee', a: 6, b: 14, s: .5, v: 10, f: x => x === 10 ? 'normal' : x > 10 ? 'more' : 'less'}, {k: 's', n: 'Cost to make it', a: 0, b: 6, s: .5, v: 2, f: x => x === 2 ? 'normal' : x > 2 ? 'more' : 'less'}].concat(full ? [{k: 'r', n: 'Rule', v: 'no', opts: [['no', 'No rule'], ['tax', 'Tax of $2 a cup'], ['cap', 'Price limit of $4']]}] : []), (v, U) => {
        // buyers would pay d − q for the next cup, sellers need s + q; q in hundreds of cups
        const q0 = Math.max(0, (v.d - v.s) / 2), p0 = v.s + q0, t = v.r === 'tax' ? 2 : 0, cap = v.r === 'cap' && p0 > 4 ? 4 : null;
        let q = q0, buy = p0, sell = p0;
        if (t) { q = Math.max(0, (v.d - v.s - t) / 2); buy = v.d - q; sell = buy - t; }
        if (cap) { q = Math.max(0, cap - v.s); buy = sell = cap; }
        const want = cap ? v.d - cap : q;
        U.stats(t ? [['Cups sold', Math.round(q * 100)], ['Buyers pay', $2(buy)], ['Sellers keep', $2(sell)]] : cap ? [['Cups sold', Math.round(q * 100)], ['Price', $2(cap)], ['Wanted but not found', Math.round((want - q) * 100)]] : [['Cups sold', Math.round(q * 100)], ['Price', $2(p0)]]);
        U.chart({x: [0, 14], y: [0, 14], fx: x => x * 100, fy: y => '$' + y, xl: 'Cups a day', label: `Demand and supply for coffee. ${Math.round(q * 100)} cups are sold at ${$2(buy)}`,
          lines: [{n: 'Demand: what buyers would pay', c: B, p: [[0, v.d], [v.d, 0]]}, {n: 'Supply: what sellers need', c: O, p: [[0, v.s], [14, v.s + 14]]}].concat(t ? [{n: 'Supply with the tax', c: O, dash: 1, p: [[0, v.s + t], [14, v.s + t + 14]]}] : []), marks: v.r === 'cap' ? [{y: 4, n: 'Price limit'}] : [], dots: [{x: q, y: buy, c: '#f5f5f5'}]});
        U.note(t ? 'The tax is split between buyers and sellers. Here both react equally, so each bears half.' : v.r === 'cap' ? (cap ? 'At this price more cups are wanted than offered. Some people pay less, and others go without.' : 'The market price is already below the limit, so the limit changes nothing.') : 'The dot is where every buyer who will pay the price finds a seller who will take it.');
      });
    }},

    dilemma: {n: 'Play ten rounds', rel: {'econ-games': 'Meeting again'}, go: el => {
      const WHO = [['Copycat', 'starts friendly, then does what you did last time', h => h.length ? h[h.length - 1][0] : 1], ['Copycat', 'starts friendly, then does what you did last time', h => h.length ? h[h.length - 1][0] : 1], ['Grudger', 'is friendly until you cheat once, then never again', h => h.every(x => x[0]) ? 1 : 0], ['Cheater', 'always cheats', () => 0], ['Saint', 'always cooperates', () => 1]];
      let who, h;
      const pay = (a, b) => a ? (b ? 3 : 0) : b ? 5 : 1, sum = i => h.reduce((s, x) => s + pay(x[i], x[1 - i]), 0);
      const draw = () => {
        const end = h.length === 10, l = h[h.length - 1], me = sum(0), it = sum(1);
        el.innerHTML = `<p>You and a hidden partner choose at the same time. If both cooperate, each gets 3 points. If one cheats, the cheat gets 5 and the other 0. If both cheat, each gets 1.</p>
          <div class="lgm" aria-hidden="true">${['You', 'Partner'].map((n, i) => `<div><span>${n}</span>${range(10, k => `<i class="${h[k] ? (h[k][i] ? 'c' : 'd') : ''}">${h[k] ? (h[k][i] ? '✓' : '✕') : ''}</i>`).join('')}<b>${sum(i)}</b></div>`).join('')}</div>
          <p aria-live="polite">${end ? `Your partner was the <b>${who[0]}</b>, who ${who[1]}. You got ${me} points and your partner ${it}. Cooperating all the way would have given you ${[0, 1].includes(WHO.indexOf(who)) || who[0] === 'Grudger' || who[0] === 'Saint' ? 30 : 0}.` : l ? `Round ${h.length}: you ${l[0] ? 'cooperated' : 'cheated'}, your partner ${l[1] ? 'cooperated' : 'cheated'}. You got ${pay(l[0], l[1])}.` : 'Round 1 of 10. What do you do?'}</p>
          <div class="btns" style="margin:0">${end ? '<button class="btn" data-g="new">Play someone else</button>' : '<button class="btn" data-g="1">Cooperate</button><button class="btn g" data-g="0">Cheat</button>'}</div>`;
      };
      const fresh = () => { const was = who; do who = WHO[Math.floor(Math.random() * WHO.length)]; while (was && who[0] === was[0]); h = []; draw(); };
      el.onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; if (b.dataset.g === 'new') fresh(); else { const a = +b.dataset.g; h.push([a, who[2](h)]); draw(); } const f = el.querySelector(`[data-g="${b.dataset.g}"]`) || el.querySelector('[data-g]'); if (f) f.focus({preventScroll: true}); };
      fresh();
    }},

    loans: {n: 'Follow $1,000 through the banks', rel: {'econ-banking': 'Loans make money'}, go: el => panel(el, [{k: 'n', n: 'Times it is lent on', a: 0, b: 20, s: 1, v: 3, f: x => x}, {k: 'k', n: 'Share each bank keeps back', a: 5, b: 50, s: 5, v: 10, f: pct()}], (v, U) => {
      const d = range(v.n + 1, i => 1000 * Math.pow(1 - v.k / 100, i)), t = d.reduce((a, b) => a + b, 0), all = 1000 / (v.k / 100);
      U.stats([['Cash at the start', '$1,000'], ['Money in all accounts', $(t)], ['If it went on forever', $(all)]]);
      U.chart({x: [-.6, 20.6], y: [0, 1050], fx: x => x, fy: short, xl: 'Each loan is spent and lands in another account', h: 210, label: `Deposits after ${v.n} loans add up to ${$(t)}`, bars: {c: B, p: range(21, i => [i, d[i] || 0, i ? B : A])},
        tip: x => x >= 0 && x < d.length ? [x ? 'Loan ' + x : 'First deposit', $(d[x]) + ' in an account'] : null});
      U.note('A simple picture. US banks have had no required share to keep back since 2020. Their own capital, the interest rate and finding good borrowers set the limit.');
    })},

    value: {n: 'What would you pay for it?', rel: {'invest-value': 'The formula to remember'}, go: el => panel(el, [{k: 'r', n: 'Return you ask for', a: 3, b: 12, s: .5, v: 5, f: pct(1)}, {k: 'g', n: 'Growth of the payments', a: -2, b: 5, s: .5, v: 2, f: pct(1)}], (v, U) => {
      const r = v.r / 100, g = v.g / 100, p = range(50, i => [i + 1, 10 * Math.pow(1 + g, i) / Math.pow(1 + r, i + 1)]), ok = r > g;
      const first = p.slice(0, 10).reduce((s, q) => s + q[1], 0), all = ok ? 10 / (r - g) : Infinity;
      U.stats([['First payment, in a year', '$10'], ['Worth today, all payments', ok ? $(all) : 'No limit'], ['From the first 10 years', ok ? Math.round(first / all * 100) + '%' : '–']]);
      U.chart({x: [.4, 50.6], y: [0, 11], fx: x => x, fy: y => '$' + y, xl: 'Year of the payment', h: 220, label: 'What each yearly payment is worth today', bars: {c: B, p}, tip: x => x >= 1 && x <= 50 ? ['Year ' + x, 'Pays ' + $2(10 * Math.pow(1 + g, x - 1)), 'Worth ' + $2(p[x - 1][1]) + ' today'] : null});
      U.note(ok ? 'Each bar is what one payment is worth today. Payments after year 50 count too. Move the growth by one step, and see how far the price jumps.' : 'If payments grow as fast as the return you ask for, or faster, the sum never ends. Nothing grows like that forever.');
    })},

    bond: {n: 'Move the interest rate', rel: {'invest-bonds': 'The seesaw'}, go: el => panel(el, [{k: 'r', n: 'Interest on new bonds', a: 1, b: 10, s: .25, v: 5, f: pct(2)}], (v, U) => {
      const price = (r, n) => { const q = r / 100; return 50 * (1 - Math.pow(1 + q, -n)) / q + 1000 * Math.pow(1 + q, -n); }, S = [[2, A], [10, O], [30, B]];
      U.stats(S.map(([n]) => [n + '-year bond', $(price(v.r, n)) + (Math.abs(price(v.r, n) - 1000) < .5 ? '' : ` (${price(v.r, n) > 1000 ? '+' : '−'}${Math.abs(price(v.r, n) / 10 - 100).toFixed(0)}%)`)]));
      U.chart({x: [1, 10], y: [0, 2100], fx: x => x + '%', fy: short, xl: 'Interest on new bonds', label: 'Price of three bonds as interest rates change', lines: S.slice().reverse().map(([n, c]) => ({n: n + ' years', c, p: range(73, i => [1 + i / 8, price(1 + i / 8, n)])})), marks: [{x: v.r}], dots: S.map(([n, c]) => ({x: v.r, y: price(v.r, n), c}))});
      U.note('Three old bonds of $1,000 that each pay $50 a year. At 5% all are worth $1,000. The longer one runs, the further it moves.');
    })},

    mix: {n: 'Mix shares and bonds', rel: {'invest-risk': 'The best mixes'}, go: el => {
      const N = 600, Y = 30; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, nrm = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
      const Z = range(N, () => range(Y, () => { const a = nrm(), b = .1 * a + Math.sqrt(.99) * nrm(); return [a, b]; }));
      const ret = (m, s, z) => Math.exp(Math.log(1 + m) - s * s / 2 + s * z) - 1;      // the average year is m, the swings about s
      return panel(el, [{k: 's', n: 'Part in shares', a: 0, b: 100, s: 10, v: 60, f: pct()}], (v, U) => {
        const w = v.s / 100, at = range(Y + 1, () => []), bad = [];
        Z.forEach(p => { let x = 10000, worst = 1; at[0].push(x); p.forEach((z, i) => { const r = w * ret(.07, .18, z[0]) + (1 - w) * ret(.02, .07, z[1]); worst = Math.min(worst, r); x *= 1 + r; at[i + 1].push(x); }); bad.push(worst); });
        at.forEach(a => a.sort((p, q) => p - q)); bad.sort((p, q) => p - q);
        const q = f => at.map((a, i) => [i, a[Math.floor(f * (N - 1))]]), lo = q(.1), mid = q(.5), hi = q(.9);
        U.stats([['Middle result', $(mid[Y][1])], ['One in ten ends below', $(lo[Y][1])], ['One in ten ends above', $(hi[Y][1])], ['Typical worst year', '−' + Math.abs(bad[N >> 1] * 100).toFixed(0) + '%']]);
        U.chart({x: [0, Y], y: [0, 180000], fx: x => x, fy: short, xl: 'Years', label: `Range of simulated results of $10,000 over 30 years with ${v.s}% in shares`, band: {n: 'Eight in ten results', c: B, lo, hi}, lines: [{n: 'Middle result', c: B, p: mid}, {n: 'What you put in', c: A, dash: 1, p: [[0, 10000], [Y, 10000]]}],
          tip: x => ['Year ' + x, 'Middle ' + $(mid[x][1]), 'Range ' + short(lo[x][1]) + ' to ' + short(hi[x][1])]});
        U.note('Simulated: $10,000 after inflation in 600 imagined futures, with shares at 7% a year on average and bonds at 2%, and swings like those of the past. The real future may be better or worse.');
      });
    }},

    option: {n: 'See what an option pays', rel: {'invest-derivatives': 'Options'}, go: el => panel(el, [{k: 't', n: 'Kind', v: 'call', opts: [['call', 'Buy a call'], ['put', 'Buy a put'], ['sell', 'Sell a call']]}, {k: 'p', n: 'Share price at the end', a: 30, b: 80, s: 1, v: 60, f: $}], (v, U) => {
      const f = p => v.t === 'put' ? Math.max(0, 50 - p) - 3 : (v.t === 'sell' ? -1 : 1) * (Math.max(0, p - 50) - 3), r = f(v.p);
      U.stats([[r < 0 ? 'You lose' : 'You gain', $(Math.abs(r)) + ' a share'], [v.t === 'sell' ? 'The most you can gain' : 'The most you can lose', '$3'], [v.t === 'sell' ? 'The most you can lose' : 'The most you can gain', v.t === 'put' ? '$47' : 'No limit']]);
      U.chart({x: [30, 80], y: [-30, 30], fx: $, fy: y => (y > 0 ? '+' : '') + $(y), xl: 'Share price at the end', label: `Gain or loss of the option: ${$(r)} at a price of ${$(v.p)}`, lines: [{c: B, p: range(51, i => [30 + i, f(30 + i)])}], marks: [{x: v.p}], dots: [{x: v.p, y: r, c: '#f5f5f5'}], tip: x => ['Price ' + $(x), (f(x) < 0 ? 'Loss ' : 'Gain ') + $(Math.abs(f(x)))]});
      U.note({call: 'The right to buy at $50, for $3. You need a price above $53 to gain.', put: 'The right to sell at $50, for $3. You gain below $47. If you own the share as well, this is insurance.', sell: 'You take $3 now and promise to sell at $50. A small sure gain, against a loss without limit if you do not own the share.'}[v.t]);
    })}
  };

  const of = sub => Object.keys(LAB).filter(k => LAB[k].rel[sub]).map(id => ({id, n: LAB[id].n, after: LAB[id].rel[sub]}));
  const html = (id, sub) => `<section class="lab" data-lab="${id}" data-sub="${sub}"><h3><small>Try it</small> ${LAB[id].n}</h3><div class="lbx"></div></section>`;
  let redo = [], wide = 0;
  function mount(root) {
    redo = []; wide = innerWidth;
    root.querySelectorAll('[data-lab]').forEach(s => { const b = s.querySelector('.lbx'), again = LAB[s.dataset.lab].go(b, s.dataset.sub); if (again) redo.push([b, again]); });
  }
  addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; redo = redo.filter(x => x[0].isConnected); redo.forEach(x => x[1]()); });
  return {of, html, mount};
})();
