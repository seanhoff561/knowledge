/* Markets, and the betting markets under Predictions.
   Data: tools/fetch_live.py, run every 30 minutes by .github/workflows/live-data.yml, which publishes
   markets.json and predictions.json to the repository's `data` branch. The copy in data/live is the
   fallback; whichever is newer is used. Crypto prices are also fetched live from CoinGecko. */
window.KLive = (function () {
  const REMOTE = 'https://raw.githubusercontent.com/seanryanhoffman/knowledge/data/';
  const cache = {};
  const get = url => fetch(url, {cache: 'no-cache'}).then(r => r.ok ? r.json() : null).catch(() => null);
  function load(name, maxAge) {
    const c = cache[name];
    if (c && (c.busy || Date.now() - c.t < (maxAge || 5 * 60e3))) return c.busy || Promise.resolve(c.d);
    const busy = Promise.all([get(REMOTE + name + '?t=' + Math.floor(Date.now() / 60e3)), get('data/live/' + name)]).then(([a, b]) => {
      const d = a && b ? (a.at > b.at ? a : b) : (a || b || (c && c.d) || null);
      cache[name] = {t: Date.now(), d};
      return d;
    });
    cache[name] = {t: c ? c.t : 0, d: c && c.d, busy};
    return busy;
  }
  return {load, peek: name => cache[name] && cache[name].d};
})();

(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const ago = iso => {
    if (!iso) return '';
    const m = Math.round((Date.now() - new Date(iso)) / 60e3);
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : new Date(iso).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
  };
  const visible = el => el && el.classList.contains('on') && document.visibilityState === 'visible';

  /* ================= Markets ================= */
  const PER = [['d', '1D'], ['w', '1W'], ['m', '1M'], ['ytd', 'YTD'], ['y', '1Y']];
  const REF = {d: 'prev', w: 'w', m: 'm', ytd: 'y0', y: 'y'};
  const COINS = {'BTC-USD': 'bitcoin', 'ETH-USD': 'ethereum', 'SOL-USD': 'solana'};
  let M = null, mel = null, live = {}, liveAt = 0, ms = {per: 'w', sort: null, dir: -1}, timer = null;

  function chg(q, k) {
    const ref = q[REF[k]];
    if (ref == null || q.p == null) return null;
    return q.k === 'y' ? (q.p - ref) * 100 : (q.p / ref - 1) * 100;   // yields: basis points
  }
  function fmtP(q) {
    const v = q.p;
    if (v == null) return '–';
    if (q.k === 'y') return v.toFixed(2) + '%';
    const a = Math.abs(v);
    const d = a >= 10000 ? 0 : a >= 100 ? 2 : a >= 10 ? 2 : q.k === 'f' ? 4 : 3;
    return v.toLocaleString(undefined, {minimumFractionDigits: d, maximumFractionDigits: d});
  }
  function fmtC(q, k) {
    const c = chg(q, k);
    if (c == null) return '<td class="c">–</td>';
    const txt = q.k === 'y' ? (c > 0 ? '+' : '') + Math.round(c) + ' bp' : (c > 0 ? '+' : '') + c.toFixed(Math.abs(c) < 10 ? 2 : 1) + '%';
    const s = q.k === 'y' ? c / 25 : c;   // 25 bp of yield ~ 1% of price, for colour only
    const lim = {d: 2, w: 4, m: 8, ytd: 20, y: 25}[k];
    const a = Math.min(1, Math.abs(s) / lim);
    const col = c > 0 ? `rgba(124,201,154,${.08 + a * .32})` : c < 0 ? `rgba(232,118,80,${.08 + a * .32})` : 'transparent';
    return `<td class="c${k === ms.per ? ' cs' : ''}" style="background:${col}">${txt}</td>`;
  }
  function spark(q, w, h) {
    const s = (q.sp || []).filter(x => x != null);
    if (s.length < 2) return '';
    const lo = Math.min(...s), hi = Math.max(...s), r = hi - lo || 1;
    const pts = s.map((v, i) => `${(i / (s.length - 1) * w).toFixed(1)},${(h - 1 - (v - lo) / r * (h - 2)).toFixed(1)}`).join(' ');
    const up = s[s.length - 1] >= s[0];
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? 'var(--green)' : 'var(--warm)'}" stroke-width="1.3"/></svg>`;
  }
  function rows(syms) {
    let L = syms.filter(s => M.q[s]).map(s => [s, M.q[s]]);
    if (ms.sort) L = L.slice().sort((a, b) => ((chg(b[1], ms.sort) ?? -1e9) - (chg(a[1], ms.sort) ?? -1e9)) * (ms.dir < 0 ? 1 : -1));
    return L.map(([s, q]) => {
      const t = q.t ? new Date(q.t * 1000) : null;
      const stale = t && Date.now() - t > 4 * 86400e3;
      return `<tr${stale ? ' class="stale"' : ''}><td class="n"><a href="https://finance.yahoo.com/quote/${encodeURIComponent(s)}" target="_blank" rel="noopener" title="${esc(s)}${t ? ' · as of ' + t.toLocaleString() : ''}${q.cur ? ' · ' + q.cur : ''}">${esc(q.n)}</a>${live[s] ? '<i class="lv" title="Live">●</i>' : ''}</td>
        <td class="p">${fmtP(q)}</td>${PER.map(([k]) => fmtC(q, k)).join('')}<td class="sp">${spark(q, 84, 22)}</td></tr>`;
    }).join('');
  }
  const head = () => `<thead><tr><th class="n"></th><th class="p">Price</th>${PER.map(([k, l]) => `<th class="c${k === ms.per ? ' cs' : ''}" data-ms="${k}">${l}${ms.sort === k ? (ms.dir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}<th class="sp">1 year</th></tr></thead>`;
  const table = syms => `<div class="mtw"><table class="mt">${head()}<tbody>${rows(syms)}</tbody></table></div>`;

  function movers() {
    const L = Object.entries(M.q).filter(([, q]) => q.k !== 'y' && q.k !== 'f' && chg(q, ms.per) != null).map(([s, q]) => [s, q, chg(q, ms.per)]).sort((a, b) => b[2] - a[2]);
    const li = ([s, q, c]) => `<div class="mv"><span>${esc(q.n)}</span><b class="${c >= 0 ? 'up' : 'dn'}">${c > 0 ? '+' : ''}${c.toFixed(1)}%</b></div>`;
    return `<div class="mvs"><div><div class="note">Up most</div>${L.slice(0, 5).map(li).join('')}</div><div><div class="note">Down most</div>${L.slice(-5).reverse().map(li).join('')}</div></div>`;
  }

  function renderMarkets() {
    if (!mel) return;
    if (!M) { mel.innerHTML = '<div class="pg"><h1>Markets</h1><div class="empty">Loading…</div></div>'; return; }
    const groups = M.groups.filter(g => g.s.some(s => M.q[s]));
    const pl = (PER.find(p => p[0] === ms.per) || [])[1];
    mel.innerHTML = `<div class="pg mk">
      <h1>Markets</h1>
      <p class="note">Updated ${ago(M.at)}${liveAt ? ' · crypto live' : ''}. Most prices are delayed about 15 minutes. Changes are against the close 1 day, 1 week, 1 month and 1 year earlier, and the last close of last year. Bond yields change in basis points (0.01%).</p>
      <div class="tb"><span class="seg2">${PER.map(([k, l]) => `<button class="ic${k === ms.per ? ' on' : ''}" data-mp="${k}">${l}</button>`).join('')}</span>
        <span class="jump">${groups.map(g => `<a href="#markets" data-mj="${esc(g.n)}">${esc(g.n)}</a>`).join('')}</span></div>
      ${groups.map((g, i) => `<h2 id="mg-${i}" data-g="${esc(g.n)}">${esc(g.n)}</h2>${table(g.s)}${i === 0 ? `<h2>Biggest moves · ${pl}</h2>${movers()}` : ''}`).join('')}
      <p class="note" style="margin-top:28px">${esc(M.src || '')}. Crypto from CoinGecko. General information, not investment advice. Tap a name for its chart on Yahoo Finance; tap a column heading to sort.</p>
    </div>`;
  }

  function liveCrypto() {
    if (!M) return Promise.resolve();
    return fetch('https://api.coingecko.com/api/v3/simple/price?ids=' + Object.values(COINS).join(',') + '&vs_currencies=usd&include_last_updated_at=true')
      .then(r => r.ok ? r.json() : null).catch(() => null).then(j => {
        if (!j) return;
        for (const [s, id] of Object.entries(COINS)) if (j[id] && M.q[s]) {
          M.q[s].p = j[id].usd;
          if (j[id].last_updated_at) M.q[s].t = j[id].last_updated_at;
          live[s] = 1;
        }
        liveAt = Date.now();
      });
  }

  function loadMarkets(force) {
    return KLive.load('markets.json', force ? 0 : undefined).then(d => {
      if (d && (!M || d.at !== M.at)) { M = JSON.parse(JSON.stringify(d)); live = {}; }
      return liveCrypto();
    });
  }

  function tick() {
    if (visible(mel)) loadMarkets().then(renderMarkets);
    if (visible(bel)) loadBets().then(renderBets);
  }

  const MINI = [['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['^STOXX50E', 'Euro Stoxx 50'], ['^N225', 'Nikkei 225'], ['^TNX', 'US 10-year'], ['BZ=F', 'Brent oil'], ['GC=F', 'Gold'], ['BTC-USD', 'Bitcoin']];
  function mini(per) {
    const D = M || KLive.peek('markets.json'); if (!D) return '';
    return MINI.filter(([s]) => D.q[s]).map(([s, n]) => {
      const q = D.q[s], c = chg(q, per), t = c == null ? '–' : (c >= 0 ? '+' : '') + (q.k === 'y' ? c.toFixed(0) + ' bp' : c.toFixed(per === 'd' ? 2 : 1) + '%');
      return `<a href="#markets"><span>${esc(n)}</span><b>${q.k === 'y' ? q.p.toFixed(2) + '%' : q.p >= 1000 ? Math.round(q.p).toLocaleString() : q.p.toFixed(2)}</b><em class="${c >= 0 ? 'up' : 'dn'}">${t}</em></a>`;
    }).join('');
  }

  window.Markets = {
    render(el, sub, force) {
      mel = el;
      if (!timer) timer = setInterval(tick, 60e3);
      renderMarkets();
      loadMarkets(force).then(renderMarkets);
    },
    load: loadMarkets, mini,
    data: () => M
  };

  document.addEventListener('click', e => {
    if (!mel || !mel.contains(e.target)) return;
    const p = e.target.closest('[data-mp]');
    if (p) { ms.per = p.dataset.mp; renderMarkets(); return; }
    const h = e.target.closest('[data-ms]');
    if (h) { const k = h.dataset.ms; if (ms.sort === k) { if (ms.dir < 0) ms.dir = 1; else ms.sort = null; } else { ms.sort = k; ms.dir = -1; } ms.per = k; renderMarkets(); return; }
    const j = e.target.closest('[data-mj]');
    if (j) {
      e.preventDefault();
      const t = [...mel.querySelectorAll('h2[data-g]')].find(x => x.dataset.g === j.dataset.mj);
      const top = parseFloat(getComputedStyle(document.body).getPropertyValue('--top')) || 52;
      if (t) window.scrollTo({top: t.getBoundingClientRect().top + scrollY - top - 10, behavior: 'smooth'});
    }
  });

  /* ================= Betting markets: Yours · Index · Line · Graph · Info ================= */
  const SRC = {pm: 'Polymarket', ka: 'Kalshi', mf: 'Manifold'};
  const SORTS = [['sc', 'Most important'], ['v', 'Total volume'], ['v24', 'Volume, last 24 h'], ['move', 'Biggest 24 h move'], ['unc', 'Most uncertain'], ['end', 'Closing soonest']];
  const HOR = [['', 'Any close date'], ['7', 'Closes within a week'], ['31', 'Within a month'], ['365', 'Within a year'], ['>365', 'After a year']];
  const SUBS = ['yours', 'index', 'line', 'graph', 'info'];
  let P = null, bel = null, open = {}, bs = {q: '', cat: '', sort: 'sc', hor: '', src: {pm: 1, ka: 1, mf: 1}, n: 40}, sub = 'index';

  const pct = p => p == null ? '–' : p < .01 ? '<1%' : p > .99 ? '>99%' : Math.round(p * 100) + '%';
  const money = (v, s) => {
    const pre = s === 'mf' ? 'Ṁ' : '$';
    return pre + (v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'K' : Math.round(v));
  };
  const unc = p => { const o = p.o || []; if (!o.length) return 0; if (o.length === 1) return 1 - Math.abs(2 * (o[0][1] || 0) - 1); return p.lad ? 1 - Math.max(...o.map(x => Math.abs(2 * (x[1] || 0) - 1))) : 1 - Math.max(...o.map(x => x[1] || 0)); };
  const move = p => Math.max(0, ...(p.o || []).map(x => Math.abs(x[2] || 0)));
  const fmtDate = d => { if (!d) return ''; const t = new Date(d + 'T12:00:00Z'); return t.getFullYear() > 2090 ? 'no fixed date' : t.toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'}); };
  const days = d => d ? (new Date(d + 'T12:00:00Z') - Date.now()) / 86400e3 : 1e9;
  // your own estimates: {marketId: {o: outcome label, p: 0..1, at: time, m: market price then, t: title}}
  const mine = () => (window.KStore ? KStore.get('betmine', {}) : {});
  const saveMine = m => { if (window.KStore) KStore.set('betmine', m); };
  // the headline chance of a market: its only outcome, or its leading one
  const lead = p => (p.o || []).reduce((a, x) => (x[1] || 0) > (a[1] || 0) ? x : a, (p.o || [])[0] || ['', null]);

  function filtered() {
    const w = bs.q.toLowerCase().split(/\s+/).filter(Boolean);
    let L = P.p.filter(p => bs.src[p.s] && (!bs.cat || p.c === bs.cat) && (!w.length || w.every(x => (p.t + ' ' + p.o.map(o => o[0]).join(' ') + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(x))));
    if (bs.hor) L = L.filter(p => { const d = days(p.end); return bs.hor[0] === '>' ? d > 365 : d <= +bs.hor; });
    const key = {sc: p => -p.sc, v: p => -p.v, v24: p => -p.v24, move: p => -move(p), unc: p => -unc(p) - p.sc / 100, end: p => days(p.end)}[bs.sort];
    return L.slice().sort((a, b) => key(a) - key(b));
  }

  function outRow(o, p) {
    const c = o[2], my = mine()[p.id];
    const isMine = my && my.o === o[0];
    return `<div class="bo"><span class="bl">${esc(o[0])}</span><span class="bb"><i style="width:${Math.max(1, (o[1] || 0) * 100)}%"></i>${isMine ? `<u style="left:${my.p * 100}%" title="Yours: ${pct(my.p)}"></u>` : ''}</span><b>${pct(o[1])}</b>${c && Math.abs(c) >= .005 ? `<em class="${c > 0 ? 'up' : 'dn'}">${c > 0 ? '+' : ''}${Math.round(c * 100)}</em>` : '<em></em>'}</div>`;
  }

  function item(p) {
    const o = p.o || [];
    const isOpen = open[p.id];
    const single = o.length === 1;
    const shown = isOpen ? o : o.slice(0, single ? 1 : 3);
    const my = mine()[p.id];
    return `<div class="bet${isOpen ? ' open' : ''}" data-bid="${esc(p.id)}">
      <div class="bh"><div class="bt">${esc(p.t)}</div>${single ? `<div class="bp">${pct(o[0][1])}${my ? `<small title="Yours">${pct(my.p)}</small>` : ''}</div>` : ''}</div>
      <div class="bm"><span class="src ${p.s}">${SRC[p.s]}</span><span>${esc(p.c)}</span><span>${money(p.v, p.s)} traded</span>${p.v24 ? `<span>${money(p.v24, p.s)} 24 h</span>` : ''}<span>${p.end ? 'closes ' + fmtDate(p.end) : ''}</span></div>
      ${single ? '' : `<div class="bos">${shown.map(x => outRow(x, p)).join('')}${!isOpen && p.n > 3 ? `<div class="note">+${p.n - 3} more</div>` : ''}</div>`}
      ${isOpen ? `<div class="bx">
        <div class="bmine">Your chance <select class="sel" data-bmo="${esc(p.id)}">${o.map(x => `<option${my && my.o === x[0] ? ' selected' : ''}>${esc(x[0])}</option>`).join('')}</select>
          <input class="in" type="number" min="0" max="100" step="1" placeholder="%" data-bmp="${esc(p.id)}" value="${my ? Math.round(my.p * 100) : ''}">${my ? `<button class="x-btn" data-bmx="${esc(p.id)}" title="Remove">×</button>` : ''}</div>
        ${p.x ? `<div class="note" style="margin:10px 0 4px">Terms</div><p>${esc(p.x)}</p>` : ''}
        <p class="note">${p.n > o.length ? `Showing ${o.length} of ${p.n} outcomes. ` : ''}${p.lad ? 'Each line is a separate yes/no market. ' : ''}${p.s === 'ka' ? 'Kalshi volume counts $1 contracts. ' : ''}${p.s === 'mf' ? 'Play money. ' : ''}Changes are percentage points over 24 hours.</p>
        <a class="lk" href="${esc(p.u)}" target="_blank" rel="noopener">Open on ${SRC[p.s]} ↗</a></div>` : ''}
    </div>`;
  }

  const filters = () => `<div class="tb">
        <input class="in grow" id="bq" placeholder="Search" value="${esc(bs.q)}">
        <select class="sel" id="bsort" title="Most important: money traded and recent activity, weighted by topic; sports, entertainment and near-certain markets rank lower">${SORTS.map(([k, l]) => `<option value="${k}"${bs.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <select class="sel" id="bhor">${HOR.map(([k, l]) => `<option value="${k}"${bs.hor === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div class="tb" style="margin-top:-4px">
        <button class="ic${!bs.cat ? ' on' : ''}" data-bc="">All</button>${P.cats.filter(c => P.p.some(p => p.c === c)).map(c => `<button class="ic${bs.cat === c ? ' on' : ''}" data-bc="${esc(c)}">${esc(c)}</button>`).join('')}
        <span style="flex:1"></span>${Object.entries(SRC).map(([k, l]) => `<label class="chk"><input type="checkbox" data-bs="${k}"${bs.src[k] ? ' checked' : ''}> ${l}</label>`).join('')}
      </div>`;

  function vIndex() {
    const L = filtered();
    return `<h1>Betting markets</h1><p class="note">Updated ${ago(P.at)}</p>${filters()}
      <p class="note">${L.length} markets</p>
      <div class="betl">${L.slice(0, bs.n).map(item).join('') || '<div class="empty">Nothing matches.</div>'}</div>
      ${L.length > bs.n ? `<div class="btns"><button class="btn g" data-bmore="1">Show more</button></div>` : ''}`;
  }
  function vYours() {
    const M = mine(), ids = Object.keys(M);
    const by = {}; P.p.forEach(p => by[p.id] = p);
    const rows = ids.map(id => {
      const m = M[id], p = by[id], o = p && (p.o || []).find(x => x[0] === m.o);
      const now = o ? o[1] : null, gap = now != null ? m.p - now : null;
      return {id, m, p, now, gap};
    }).sort((a, b) => Math.abs(b.gap || 0) - Math.abs(a.gap || 0));
    const top = P.p.filter(p => !M[p.id] && p.c !== 'Sports').slice(0, 8);
    return `<h1>Your forecasts</h1>
      ${rows.length ? `<p class="note">${rows.length} saved · sorted by how far you are from the market</p><div class="betl">${rows.map(r => `<div class="bet my" data-bid="${esc(r.id)}">
        <div class="bh"><div class="bt">${esc(r.m.t || (r.p && r.p.t) || r.id)}${r.m.o && r.m.o !== 'Yes' ? ` <span class="mut">· ${esc(r.m.o)}</span>` : ''}</div>
        <div class="bcmp"><span>You <b>${pct(r.m.p)}</b></span><span>Market <b>${r.now != null ? pct(r.now) : 'closed'}</b></span>${r.gap != null ? `<span class="${Math.abs(r.gap) >= .15 ? 'gold' : ''}">${r.gap > 0 ? '+' : ''}${Math.round(r.gap * 100)} pts</span>` : ''}</div></div>
        <div class="bm">${r.p ? `<span class="src ${r.p.s}">${SRC[r.p.s]}</span><span>closes ${fmtDate(r.p.end)}</span>` : ''}<span>saved ${new Date(r.m.at).toLocaleDateString()}${r.m.m != null ? ` when the market said ${pct(r.m.m)}` : ''}</span></div></div>`).join('')}</div>` : ''}
      <h2>${rows.length ? 'More to forecast' : 'Give your own chance'}</h2>
      <div class="betl">${top.map(p => { const h = lead(p); return `<div class="bet quick"><div class="bh"><div class="bt">${esc(p.t)}${(p.o || []).length > 1 ? ` <span class="mut">· ${esc(h[0])}</span>` : ''}</div><div class="bq"><span class="mut">market ${pct(h[1])}</span><input class="in" type="number" min="0" max="100" placeholder="you %" data-bqp="${esc(p.id)}" data-bqo="${esc(h[0])}"></div></div></div>`; }).join('')}</div>`;
  }
  function vLine() {
    const L = filtered().slice(0, 160);
    const w = Math.min(980, (bel.clientWidth || 900) - 44), h = 34;
    const cats = [...new Set(L.map(p => p.c))];
    const vmax = Math.max(...L.map(p => p.v), 1);
    const rows = cats.map(c => {
      const pts = L.filter(p => p.c === c).map(p => { const hd = lead(p); const x = (hd[1] || 0) * w; const r = 2.5 + 7 * Math.sqrt(p.v / vmax); return `<a href="#bets/index" data-bline="${esc(p.id)}"><circle cx="${x.toFixed(1)}" cy="${h / 2}" r="${r.toFixed(1)}" class="s-${p.s}"><title>${esc(p.t)}${(p.o || []).length > 1 ? ' — ' + esc(hd[0]) : ''}: ${pct(hd[1])} · ${money(p.v, p.s)}</title></circle></a>`; }).join('');
      return `<div class="lrow"><div class="lcat">${esc(c)}</div><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" class="lax"/>${pts}</svg></div>`;
    }).join('');
    return `<h1>Line</h1>${filters()}
      <div class="bline"><div class="lrow lscale"><div class="lcat"></div><div class="lsc" style="width:${w}px"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div></div>${rows}</div>`;
  }
  function vGraph() {
    return `<h1>Graph</h1>${filters()}<p class="note">Markets grouped by topic; size is money traded, colour is the leading chance. Tap one to open it.</p><div id="bgraph" class="bgraph"></div>`;
  }
  function drawGraph() {
    const el = bel.querySelector('#bgraph'); if (!el || !window.d3) return;
    const L = filtered().slice(0, 220);
    const w = el.clientWidth || 900, h = Math.max(480, Math.min(760, w * 0.72));
    const root = d3.hierarchy({children: [...new Set(L.map(p => p.c))].map(c => ({c, children: L.filter(p => p.c === c).map(p => ({p, v: Math.sqrt(p.v + 1)}))}))}).sum(d => d.v || 0);
    d3.pack().size([w, h]).padding(d => d.depth === 0 ? 10 : 2)(root);
    const col = p => { const x = lead(p)[1] || 0; return d3.interpolateRgbBasis(['#e87650', '#8a8a8a', '#7cc99a'])(x); };
    el.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${root.children.map(g => `<g><circle cx="${g.x}" cy="${g.y}" r="${g.r}" class="gcat"/>${g.children.map(n => `<a href="#bets/index" data-bline="${esc(n.data.p.id)}"><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.r.toFixed(1)}" fill="${col(n.data.p)}" fill-opacity=".8"><title>${esc(n.data.p.t)}: ${pct(lead(n.data.p)[1])} · ${money(n.data.p.v, n.data.p.s)}</title></circle>${n.r > 26 ? `<text x="${n.x}" y="${n.y}" text-anchor="middle" dy=".35em" font-size="${Math.min(13, n.r / 4).toFixed(1)}">${esc(n.data.p.t.slice(0, Math.floor(n.r / 3.4)))}${n.data.p.t.length > n.r / 3.4 ? '…' : ''}</text>` : ''}</a>`).join('')}<text x="${g.x}" y="${g.y - g.r + 14}" text-anchor="middle" class="gcl">${esc(g.data.c)}</text></g>`).join('')}</svg>`;
  }
  function vInfo() {
    const K = window.KAPP || {};
    return `<div class="intro"><h1>Betting markets</h1>
      <p class="ip">The largest open questions on Polymarket and Kalshi (real money) and Manifold (play money). A price is a chance: a contract that pays $1 if something happens and costs 30¢ means traders, together, put it at about 30%.</p>
      <h2>Reading them</h2>
      <ul class="tips">
        <li><b>Volume</b> is money traded since the market opened; <b>24 h</b> is the last day. More money usually means a better-informed price.</li>
        <li><b>Terms decide everything.</b> Open a market for its exact resolution rules: a headline can hide a narrow condition.</li>
        <li>Prices include fees and a small premium for long shots, so a 2% market is often really nearer 1%.</li>
        <li>Thin markets can be moved by one trader. Kalshi counts volume in $1 contracts.</li>
        <li><b>Most important</b> ranks by money traded and recent activity, weighted by topic; sports, entertainment and near-certain markets rank lower.</li>
        <li>In <b>Yours</b>, save your own chance on any outcome and see where you differ most from the market.</li>
      </ul>
      ${K.pctExplainer ? `<h2>What a percentage means</h2>${K.pctExplainer()}` : ''}
      <h2>Sources</h2>
      <p class="ip">${esc(Object.values(P.src || {}).join(' · '))}. Refreshed every 30 minutes from each platform's public data. Not betting or investment advice.</p></div>`;
  }

  function renderBets() {
    if (!bel) return;
    if (!P) { bel.innerHTML = '<div class="pg"><h1>Betting markets</h1><div class="empty">Loading…</div></div>'; return; }
    const keep = document.activeElement && document.activeElement.id === 'bq' ? document.activeElement.selectionStart : null;
    bel.innerHTML = `<div class="pg bets">${{yours: vYours, index: vIndex, line: vLine, graph: vGraph, info: vInfo}[sub]()}</div>`;
    if (sub === 'graph') drawGraph();
    if (keep != null) { const q = bel.querySelector('#bq'); q.focus(); q.setSelectionRange(keep, keep); }
  }

  function loadBets(force) {
    return KLive.load('predictions.json', force ? 0 : undefined).then(d => { if (d) P = d; });
  }
  const pickSub = s => SUBS.includes(s) ? s : Object.keys(mine()).length ? 'yours' : 'index';

  window.Bets = {
    render(el, s, force) {
      bel = el; sub = pickSub(s);
      if (!timer) timer = setInterval(tick, 60e3);
      renderBets();
      loadBets(force).then(renderBets);
    },
    sub: s => pickSub(s),
    data: () => P,
    /* markets that share distinctive words with a piece of text (for Current events and Predictions) */
    related(text, n) {
      const D = P || KLive.peek('predictions.json'); if (!D) return [];
      const STOP = new Set(('will the a an of in on by to be is are was were for and or not with from at as that this than more most less before after end year years next over under any into its their there which what when who how does do did would could should have has had been between during against without about after also only other some such them they these those then than still while where your you his her him she he it its our out per one two three first second last new high higher low lower above below least many much very same each every both all who whom whose '
        + 'united states state america american world global country countries nation national people person government official officially record largest biggest top number percent million billion trillion '
        + 'january february march april may june july august september october november december week month day today date time announce announced report reported win wins won price prices market markets rate rates').split(' '));
      const stem = w => w.length > 4 ? w.replace(/(?:['’]s|s)$/, '') : w;
      const words = t => (t.toLowerCase().match(/[a-z][a-z'’-]{2,}/g) || []).filter(w => !STOP.has(w)).map(stem);
      const want = new Set(words(text)); if (want.size < 2) return [];
      // names: capitalised words (sentence starters like "The" are already stop words)
      const caps = new Set((text.match(/\b[A-Z][a-zA-Z]{2,}/g) || []).map(w => w.toLowerCase()).filter(w => !STOP.has(w)).map(stem));
      const seen = new Set();
      return D.p.map(p => {
        const ws = new Set(words(p.t)); let s = 0, cap = 0;
        ws.forEach(w => { if (want.has(w)) { s++; if (caps.has(w)) cap++; } });
        return {p, s, cap, ws: ws.size};
      })
        .filter(x => x.cap >= 1 && x.s >= 2 && x.s / Math.max(3, x.ws) >= .25)
        .sort((a, b) => (b.s + b.cap) - (a.s + a.cap) || b.p.sc - a.p.sc)
        .filter(x => { const k = x.p.t.toLowerCase().replace(/\W+/g, ' ').trim(); if (seen.has(k)) return false; seen.add(k); return true; })
        .slice(0, n || 3).map(x => x.p);
    },
    /* a compact block of related markets; empty string when nothing matches */
    relatedHTML(text, n) {
      const xs = this.related(text, n || 3); if (!xs.length) return '';
      return `<div class="relm"><div class="relh">Betting markets</div>${xs.map(p => { const o = lead(p); return `<a href="${esc(p.u)}" target="_blank" rel="noopener"><b>${pct(o[1])}</b><span>${esc(p.t)}${(p.o || []).length > 1 && o[0] ? ' · ' + esc(o[0]) : ''}</span><small>${SRC[p.s] || ''} · ${money(p.v || 0, p.s)}</small></a>`; }).join('')}</div>`;
    },
    pct, money, SRC
  };

  function saveEst(id, oLabel, val) {
    const p = P && P.p.find(x => x.id === id); if (!p) return;
    const m = mine();
    if (val === '' || val == null || isNaN(+val)) { delete m[id]; saveMine(m); return; }
    const v = Math.max(0, Math.min(100, +val)) / 100;
    const o = (p.o || []).find(x => x[0] === oLabel) || lead(p);
    m[id] = {o: o[0], p: v, at: Date.now(), m: o[1], t: p.t};
    saveMine(m);
  }

  document.addEventListener('click', e => {
    if (!bel || !bel.contains(e.target)) return;
    const c = e.target.closest('[data-bc]');
    if (c) { bs.cat = c.dataset.bc; bs.n = 40; renderBets(); return; }
    if (e.target.closest('[data-bmore]')) { bs.n += 40; renderBets(); return; }
    const ln = e.target.closest('[data-bline]');
    if (ln) { e.preventDefault(); const id = ln.dataset.bline; open[id] = true; const p = P.p.find(x => x.id === id); if (p) { bs.q = ''; bs.cat = ''; } location.hash = 'bets/index'; setTimeout(() => { const el = bel.querySelector(`[data-bid="${CSS.escape(id)}"]`); if (el) el.scrollIntoView({block: 'center'}); }, 80); return; }
    const x = e.target.closest('[data-bmx]');
    if (x) { const m = mine(); delete m[x.dataset.bmx]; saveMine(m); renderBets(); return; }
    if (e.target.closest('a,input,select,button,.bmine')) return;
    const b = e.target.closest('[data-bid]');
    if (b && !b.classList.contains('my')) { open[b.dataset.bid] = !open[b.dataset.bid]; renderBets(); }
    else if (b) { location.hash = 'bets/index'; open[b.dataset.bid] = true; }
  });
  document.addEventListener('input', e => {
    if (!bel || !bel.contains(e.target)) return;
    if (e.target.id === 'bq') { bs.q = e.target.value; bs.n = 40; renderBets(); }
  });
  document.addEventListener('change', e => {
    if (!bel || !bel.contains(e.target)) return;
    const t = e.target;
    if (t.dataset.bmp) { const sel = bel.querySelector(`[data-bmo="${CSS.escape(t.dataset.bmp)}"]`); saveEst(t.dataset.bmp, sel && sel.value, t.value); renderBets(); return; }
    if (t.dataset.bmo) { const inp = bel.querySelector(`[data-bmp="${CSS.escape(t.dataset.bmo)}"]`); if (inp && inp.value !== '') { saveEst(t.dataset.bmo, t.value, inp.value); renderBets(); } return; }
    if (t.dataset.bqp) { saveEst(t.dataset.bqp, t.dataset.bqo, t.value); renderBets(); return; }
    if (t.id === 'bsort') bs.sort = t.value;
    else if (t.id === 'bhor') bs.hor = t.value;
    else if (t.dataset.bs) bs.src[t.dataset.bs] = t.checked ? 1 : 0;
    else return;
    bs.n = 40; renderBets();
  });
  addEventListener('resize', () => { if (bel && sub === 'graph' && bel.classList.contains('on')) drawGraph(); });
})();
