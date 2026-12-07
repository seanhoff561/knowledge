/* Markets, and the betting markets under Predictions.
   Data: tools/fetch_live.py, run every 30 minutes by .github/workflows/live-data.yml, which publishes
   markets.json and predictions.json to the repository's `data` branch. The copy in data/live is the
   fallback; whichever is newer is used. Crypto prices are also fetched live from CoinGecko. */
window.KLive = (function () {
  const REMOTE = 'https://raw.githubusercontent.com/seanhoff561/knowledge/data/';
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
  return {load};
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

  window.Markets = {
    render(el, sub, force) {
      mel = el;
      if (!timer) timer = setInterval(tick, 60e3);
      renderMarkets();
      loadMarkets(force).then(renderMarkets);
    },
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

  /* ================= Betting markets ================= */
  const SRC = {pm: 'Polymarket', ka: 'Kalshi', mf: 'Manifold'};
  const SORTS = [['sc', 'Most important'], ['v', 'Total volume'], ['v24', 'Volume, last 24 h'], ['move', 'Biggest 24 h move'], ['unc', 'Most uncertain'], ['end', 'Closing soonest']];
  const HOR = [['', 'Any close date'], ['7', 'Closes within a week'], ['31', 'Within a month'], ['365', 'Within a year'], ['>365', 'After a year']];
  let P = null, bel = null, open = {}, bs = {q: '', cat: '', sort: 'sc', hor: '', src: {pm: 1, ka: 1, mf: 1}, n: 40};

  const pct = p => p == null ? '–' : p < .01 ? '<1%' : p > .99 ? '>99%' : Math.round(p * 100) + '%';
  const money = (v, s) => {
    const pre = s === 'mf' ? 'Ṁ' : '$';
    return pre + (v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'K' : Math.round(v));
  };
  const unc = p => { const o = p.o || []; if (!o.length) return 0; if (o.length === 1) return 1 - Math.abs(2 * (o[0][1] || 0) - 1); return p.lad ? 1 - Math.max(...o.map(x => Math.abs(2 * (x[1] || 0) - 1))) : 1 - Math.max(...o.map(x => x[1] || 0)); };
  const move = p => Math.max(0, ...(p.o || []).map(x => Math.abs(x[2] || 0)));
  const fmtDate = d => { if (!d) return ''; const t = new Date(d + 'T12:00:00Z'); return t.getFullYear() > 2090 ? 'no fixed date' : t.toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'}); };
  const days = d => d ? (new Date(d + 'T12:00:00Z') - Date.now()) / 86400e3 : 1e9;

  function filtered() {
    const w = bs.q.toLowerCase().split(/\s+/).filter(Boolean);
    let L = P.p.filter(p => bs.src[p.s] && (!bs.cat || p.c === bs.cat) && (!w.length || w.every(x => (p.t + ' ' + p.o.map(o => o[0]).join(' ') + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(x))));
    if (bs.hor) L = L.filter(p => { const d = days(p.end); return bs.hor[0] === '>' ? d > 365 : d <= +bs.hor; });
    const key = {sc: p => -p.sc, v: p => -p.v, v24: p => -p.v24, move: p => -move(p), unc: p => -unc(p) - p.sc / 100, end: p => days(p.end)}[bs.sort];
    return L.slice().sort((a, b) => key(a) - key(b));
  }

  function outRow(o, i, p) {
    const c = o[2];
    return `<div class="bo"><span class="bl">${esc(o[0])}</span><span class="bb"><i style="width:${Math.max(1, (o[1] || 0) * 100)}%"></i></span><b>${pct(o[1])}</b>${c && Math.abs(c) >= .005 ? `<em class="${c > 0 ? 'up' : 'dn'}">${c > 0 ? '+' : ''}${Math.round(c * 100)}</em>` : '<em></em>'}</div>`;
  }

  function item(p) {
    const o = p.o || [];
    const isOpen = open[p.id];
    const single = o.length === 1;
    const shown = isOpen ? o : o.slice(0, single ? 1 : 3);
    return `<div class="bet${isOpen ? ' open' : ''}" data-bid="${esc(p.id)}">
      <div class="bh"><div class="bt">${esc(p.t)}</div>${single ? `<div class="bp">${pct(o[0][1])}</div>` : ''}</div>
      <div class="bm"><span class="src ${p.s}">${SRC[p.s]}</span><span>${esc(p.c)}</span><span>${money(p.v, p.s)} traded</span>${p.v24 ? `<span>${money(p.v24, p.s)} 24 h</span>` : ''}<span>${p.end ? 'closes ' + fmtDate(p.end) : ''}</span></div>
      ${single ? '' : `<div class="bos">${shown.map((x, i) => outRow(x, i, p)).join('')}${!isOpen && p.n > 3 ? `<div class="note">+${p.n - 3} more</div>` : ''}</div>`}
      ${isOpen ? `<div class="bx">${p.x ? `<div class="note" style="margin-bottom:4px">Terms</div><p>${esc(p.x)}</p>` : ''}
        <p class="note">${p.n > o.length ? `Showing ${o.length} of ${p.n} outcomes. ` : ''}${p.lad ? 'Each line is a separate yes/no market. ' : ''}${p.s === 'ka' ? 'Kalshi volume counts $1 contracts. ' : ''}${p.s === 'mf' ? 'Play money. ' : ''}Changes are in percentage points over 24 hours.</p>
        <a class="lk" href="${esc(p.u)}" target="_blank" rel="noopener">Open on ${SRC[p.s]} ↗</a></div>` : ''}
    </div>`;
  }

  function renderBets() {
    if (!bel) return;
    if (!P) { bel.innerHTML = '<div class="pg"><h1>Betting markets</h1><div class="empty">Loading…</div></div>'; return; }
    const L = filtered();
    const cats = P.cats.filter(c => P.p.some(p => p.c === c));
    const keep = document.activeElement && document.activeElement.id === 'bq' ? document.activeElement.selectionStart : null;
    bel.innerHTML = `<div class="pg bets">
      <h1>Betting markets</h1>
      <p class="note">Prices on Polymarket, Kalshi and Manifold, read as chances: 30¢ for $1 if it happens ≈ 30%. Updated ${ago(P.at)}; refreshed every 30 minutes.</p>
      <div class="tb">
        <input class="in grow" id="bq" placeholder="Search" value="${esc(bs.q)}">
        <select class="sel" id="bsort" title="Most important: money traded and recent activity, weighted by topic; sports, entertainment and near-certain markets rank lower">${SORTS.map(([k, l]) => `<option value="${k}"${bs.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <select class="sel" id="bhor">${HOR.map(([k, l]) => `<option value="${k}"${bs.hor === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div class="tb" style="margin-top:-4px">
        <button class="ic${!bs.cat ? ' on' : ''}" data-bc="">All</button>${cats.map(c => `<button class="ic${bs.cat === c ? ' on' : ''}" data-bc="${esc(c)}">${esc(c)}</button>`).join('')}
        <span style="flex:1"></span>${Object.entries(SRC).map(([k, l]) => `<label class="chk"><input type="checkbox" data-bs="${k}"${bs.src[k] ? ' checked' : ''}> ${l}</label>`).join('')}
      </div>
      <p class="note">${L.length} markets</p>
      <div class="betl">${L.slice(0, bs.n).map(item).join('') || '<div class="empty">Nothing matches.</div>'}</div>
      ${L.length > bs.n ? `<div class="btns"><button class="btn g" data-bmore="1">Show more</button></div>` : ''}
      <p class="note" style="margin-top:24px">Prices from the platforms' public data. Market prices are not certainties and can be moved by a few large traders, especially in thin markets. Not betting or investment advice.</p>
    </div>`;
    if (keep != null) { const q = $('#bq'); q.focus(); q.setSelectionRange(keep, keep); }
  }
  const $ = s => bel.querySelector(s);

  function loadBets(force) {
    return KLive.load('predictions.json', force ? 0 : undefined).then(d => { if (d) P = d; });
  }

  window.Bets = {
    render(el, sub, force) {
      bel = el;
      if (!timer) timer = setInterval(tick, 60e3);
      renderBets();
      loadBets(force).then(renderBets);
    },
    data: () => P
  };

  document.addEventListener('click', e => {
    if (!bel || !bel.contains(e.target)) return;
    const c = e.target.closest('[data-bc]');
    if (c) { bs.cat = c.dataset.bc; bs.n = 40; renderBets(); return; }
    if (e.target.closest('[data-bmore]')) { bs.n += 40; renderBets(); return; }
    if (e.target.closest('a')) return;
    const b = e.target.closest('[data-bid]');
    if (b) { open[b.dataset.bid] = !open[b.dataset.bid]; renderBets(); }
  });
  document.addEventListener('input', e => {
    if (!bel || !bel.contains(e.target)) return;
    if (e.target.id === 'bq') { bs.q = e.target.value; bs.n = 40; renderBets(); }
  });
  document.addEventListener('change', e => {
    if (!bel || !bel.contains(e.target)) return;
    if (e.target.id === 'bsort') bs.sort = e.target.value;
    else if (e.target.id === 'bhor') bs.hor = e.target.value;
    else if (e.target.dataset.bs) bs.src[e.target.dataset.bs] = e.target.checked ? 1 : 0;
    else return;
    bs.n = 40; renderBets();
  });
})();
