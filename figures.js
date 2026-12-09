/* People in Explore: who changed the world, when and where they lived, and what they are credited with and criticized for.
   data/impact.json holds the main ones, written for this site (tools/impact.txt). data/impact-more.json holds everyone else with
   a page in 60 or more languages of Wikipedia, with facts only, from Wikidata; it loads when asked for or when you search.
   A search that finds few people also asks Wikidata itself, so anyone with a Wikipedia page can be looked up.
   Addresses: #figures, #figures/<id>, #figures/find/<words>. (Public figures, with your notes, are in people.js.) */
window.Figures = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const num = n => Math.round(n).toLocaleString('en-US');
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const plain = s => ' ' + String(s || '').normalize('NFD').replace(/[̀-ͯ'’ʼ`.]/g, '').toLowerCase().replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  const gk = t => (window.KAPP && KAPP.gkUrl ? KAPP.gkUrl(t.replace(/ /g, '_')) : 'https://grokipedia.com/page/' + encodeURIComponent(t.replace(/ /g, '_')));
  const pic = (f, w) => 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(f) + '?width=' + w;
  const FIELDS = [['lead', 'Leaders'], ['rights', 'Rights and reform'], ['faith', 'Religion'], ['ideas', 'Philosophy and society'], ['sci', 'Science and math'], ['health', 'Medicine'], ['make', 'Invention and business'], ['art', 'Art and architecture'], ['write', 'Writers'], ['stage', 'Music, film and sport'], ['go', 'Exploration and space'], ['other', 'Other']];
  const FN = Object.fromEntries(FIELDS), NOW = new Date().getFullYear();
  const ERAS = [['Before 500 BCE', -1e5, -500], ['500 BCE to 499 CE', -500, 500], ['500 to 1399', 500, 1400], ['1400 to 1699', 1400, 1700], ['1700 to 1799', 1700, 1800], ['1800 to 1899', 1800, 1900], ['1900 to 1949', 1900, 1950], ['Since 1950', 1950, 1e5]];
  const SORTS = [['imp', 'Most impact'], ['old', 'Earliest first'], ['new', 'Latest first'], ['place', 'By country'], ['az', 'A to Z']];
  /* when they were about 40, or died if sooner: where they belong in time */
  const prime = x => { const [a, b] = x.life; return a != null ? Math.min(a + 40, b == null ? (a < NOW - 115 ? 1e9 : NOW) : b) : b; };
  function when(x) {
    const [a, b] = x.life, y = (v, e) => v < 0 ? num(-v) + (e ? ' BCE' : '') : v + (e && (v < 500 || a < 0) ? ' CE' : ''), c = x.c ? 'about ' : '';
    if (a == null && b == null) return 'Dates unknown';
    if (a == null) return `Died ${c}${y(b, 1)}`;
    if (b == null) return `Born ${c}${y(a, 1)}`;
    return `${c}${y(a, a < 0 && b >= 0)} to ${y(b, 1)}`;
  }

  let root = null, main = null, rest = null, asked = null, askedMore = null, list = [], shown = 0, io = null, drawn = null, live = {q: '', items: []};
  const st = {q: '', f: '', era: '', co: '', sort: 'imp', more: false};
  const get = f => fetch('data/' + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
  const words = x => (x.s || (x.s = plain([x.n, x.t, x.pl, x.co, x.w, FN[x.f]].join(' '))));
  const name = x => (x.sn || (x.sn = plain(x.n + ' ' + x.t)));
  const split = q => plain(q).trim().split(' ').filter(Boolean);
  const hit = (s, W) => W.every(w => s.includes(' ' + w));
  const at = (x, W) => W.every(w => name(x).includes(' ' + w + ' ')) ? 2 : hit(name(x), W) ? 1 : 0;   // whole names first, then the start of one, then a mention
  const load = () => asked || (asked = get('impact.json').then(j => { main = j.items; }).catch(e => { asked = null; throw e; }));
  const loadMore = () => askedMore || (askedMore = get('impact-more.json').then(j => { rest = j.items.map(([id, n, a, b, c, f, co, born, w, p, s]) => ({id, n: n.replace(/ \([^)]*\)$/, ''), t: n, life: [a, b], c, f, co, born, w, p, i: s / 1000, lesser: true})); }).catch(e => { askedMore = null; throw e; }));
  const all = () => (st.more || st.q) && rest ? main.concat(rest) : main;

  function pick() {
    const W = split(st.q), E = st.era === '' ? null : ERAS[st.era], imp = (a, b) => b.i - a.i || a.n.localeCompare(b.n);
    const L = all().filter(x => (!st.f || x.f === st.f) && (!st.co || x.co === st.co) && (!E || (prime(x) != null && prime(x) >= E[1] && prime(x) < E[2])) && hit(words(x), W));
    const yr = (x, no) => prime(x) == null ? no : prime(x), by = x => W.length ? at(x, W) : 0;
    L.sort({imp: (a, b) => by(b) - by(a) || imp(a, b), az: (a, b) => a.n.localeCompare(b.n), old: (a, b) => yr(a, 1e9) - yr(b, 1e9) || imp(a, b), new: (a, b) => yr(b, -1e9) - yr(a, -1e9) || imp(a, b), place: (a, b) => !a.co - !b.co || (a.co || '').localeCompare(b.co || '') || imp(a, b)}[st.sort]);
    return L;
  }
  const headOf = x => st.sort === 'place' ? x.co || 'Place not known' : st.sort === 'old' || st.sort === 'new' ? (prime(x) == null ? 'Dates unknown' : (ERAS.find(e => prime(x) >= e[1] && prime(x) < e[2]) || ERAS[7])[0]) : '';

  function show(el, key) {
    root = el; key = key || '';
    const go = () => {
      if (/^find\//.test(key)) { st.q = key.slice(5); st.f = st.era = st.co = ''; draw(); }
      else if (!root.innerHTML || drawn !== main) draw();
      if (!key || /^find\//.test(key)) return;
      const who = () => main.concat(rest || [], live.items).find(y => y.id === key), x = who();
      if (x) detail(x);
      else if (/^q\d+$/.test(key)) loadMore().catch(() => {}).then(() => who() || entities([key.toUpperCase()]).then(L => L[0])).then(y => { if (y && location.hash === '#figures/' + key) detail(y); }).catch(() => {});
    };
    if (main) return go();
    root.innerHTML = '<div class="spin"><h1>People</h1><div class="spe">Loading…</div></div>';
    load().then(go).catch(() => { root.innerHTML = '<div class="spin"><h1>People</h1><div class="spe">Could not load the list. Check your connection, then open this page again.</div></div>'; });
  }
  function draw() {
    drawn = main;
    const opt = (v, l, on) => `<option value="${esc(v)}"${String(v) === String(on) ? ' selected' : ''}>${esc(l)}</option>`;
    root.innerHTML = `<div class="spin">
      <h1>People</h1>
      <div class="sptb">
        <input class="in" id="figq" type="search" autocomplete="off" placeholder="Look up anyone" aria-label="Look up a person, place or idea" value="${esc(st.q)}">
        <select class="sel" id="figs" aria-label="Sort by">${SORTS.map(([k, l]) => opt(k, l, st.sort)).join('')}</select>
        <select class="sel" id="fige" aria-label="Time">${opt('', 'Any time', st.era) + ERAS.map((e, i) => opt(i, e[0], st.era)).join('')}</select>
        <select class="sel" id="figc" aria-label="Country"></select>
        <label class="chk"><input type="checkbox" id="figm"${st.more ? ' checked' : ''}> Show thousands more</label>
      </div>
      <div class="chips tecf" id="figf"></div>
      <p class="note" id="fign" aria-live="polite"></p>
      <div class="tecl" id="figl"></div>
      <div class="spe" id="figx"></div>
      <div id="figo"></div>
      <details class="info"><summary>How this list is made</summary>
        <p class="note"><b>Impact</b> (1 to 100) is this site's own judgment of how much someone changed how people live and think, over all of history, for good or bad. It is not a mark for being a good person: some of the highest numbers belong to people who did terrible harm. The notes sum up what each person is commonly credited with and criticized for. Both are opinions to argue with, not measurements.</p>
        <p class="note"><b>When and where.</b> “About” marks an estimate. Early lives are often known only from later stories. The place is where they mainly lived or worked, under today's country name.</p>
        <p class="note"><b>Thousands more</b> adds everyone with a page in 60 or more languages of Wikipedia, in order of how many. They come from <a class="lk" href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (public domain) with facts only, with gaps and some errors, and the country is mostly where they were born. Today's political leaders are here, without a number or a verdict. Being widely known is not the same as having impact.</p>
        <p class="note">Searching always looks through both lists, and then through Wikidata for anyone else with a Wikipedia page. Public figures alive today, with room for your own notes, are in <a class="lk" href="#people">Data</a>.</p>
        <p class="note">Pictures: Wikimedia Commons. Open one for its author and licence. For people from long ago they are often imagined.</p></details></div>`;
    root.scrollTop = 0;
    const $ = s => root.querySelector(s); let deb = 0;
    const more = (then, fail) => loadMore().then(then).catch(fail);
    $('#figq').addEventListener('input', e => { clearTimeout(deb); deb = setTimeout(() => { st.q = e.target.value.trim(); fill(); }, 160); });
    $('#figs').addEventListener('change', e => { st.sort = e.target.value; fill(); });
    $('#fige').addEventListener('change', e => { st.era = e.target.value; fill(); });
    $('#figc').addEventListener('change', e => { st.co = e.target.value; fill(); });
    $('#figf').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { st.f = b.dataset.f; fill(); } });
    $('#figm').addEventListener('change', e => {
      const box = e.target; st.more = box.checked; if (!st.more || rest) return fill();
      $('#fign').textContent = 'Loading…';
      more(() => fill(), () => { st.more = box.checked = false; fill(); $('#fign').textContent = 'Could not load the rest. Check your connection.'; });
    });
    $('#figl').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) detail(list[+b.dataset.i]); });
    $('#figo').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) detail(live.items[+b.dataset.i]); });
    $('#figx').addEventListener('click', e => { if (e.target.closest('button')) { st.q = st.f = st.era = st.co = ''; $('#figq').value = ''; $('#fige').value = ''; fill(); } });
    if (io) io.disconnect();
    io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) add(); }, {root, rootMargin: '1500px'});
    io.observe($('#figx'));
    fill();
  }
  function fill(without) {
    const $ = s => root.querySelector(s);
    if (st.q && !rest && without !== true) loadMore().then(() => { if (st.q) fill(); }, () => { if (st.q) fill(true); });   // a search looks through everyone, or goes on without the long list
    const A = all(), n = {}, c = {};
    A.forEach(x => { n[x.f] = (n[x.f] || 0) + 1; if (x.co) c[x.co] = (c[x.co] || 0) + 1; });
    if (st.co && !c[st.co]) st.co = '';
    if (st.f && !n[st.f]) st.f = '';
    $('#figf').innerHTML = [['', 'All']].concat(FIELDS.filter(f => n[f[0]])).map(([k, l]) => `<button class="chip${st.f === k ? ' on' : ''}" data-f="${k}">${l}</button>`).join('');
    $('#figc').innerHTML = `<option value="">Any country</option>` + Object.keys(c).sort().map(k => `<option value="${esc(k)}"${k === st.co ? ' selected' : ''}>${esc(k)} (${c[k]})</option>`).join('');
    list = pick(); shown = 0; $('#figl').innerHTML = '';
    $('#fign').textContent = list.length ? `${num(list.length)} ${list.length > 1 ? 'people' : 'person'}` : '';
    add(); others();
  }
  function add() {
    const part = list.slice(shown, shown + 60), box = root.querySelector('#figl'), end = root.querySelector('#figx'); let h = '';
    part.forEach((x, k) => { const i = shown + k, hd = headOf(x); if (hd && (!i || headOf(list[i - 1]) !== hd)) h += `<h2>${esc(hd)}</h2>`; h += card(x, i); });
    box.insertAdjacentHTML('beforeend', h); shown += part.length;
    end.innerHTML = !list.length ? (live.q && live.q === st.q && live.items.length ? '' : st.q && !rest && askedMore ? 'Searching…' : `No one here matches. <button class="ic">Show everyone</button>`) : shown < list.length ? 'Loading…' : '';
    if (shown < list.length && root.offsetParent !== null && end.getBoundingClientRect().top < root.getBoundingClientRect().bottom + 1500) add();
  }
  const where = x => x.lesser ? (x.co ? (x.born ? 'Born in ' : '') + x.co : '') : [x.pl, x.co].filter((v, i, L) => v && L.indexOf(v) === i).join(', ');
  const pm = x => (x.g ? `<span class="tecp"><i class="g">+</i><span>${esc(x.g)}</span></span>` : '') + (x.b ? `<span class="tecp"><i class="b">−</i><span>${esc(x.b)}</span></span>` : '');
  const card = (x, i) => `<button class="tec fig" data-i="${i}"><span class="teci"><em>${esc(x.n[0])}</em>${x.p ? `<img src="${esc(pic(x.p, 250))}" alt="" loading="lazy" onload="this.className='in1'" onerror="this.remove()">` : ''}</span><span class="tect"><span class="tech"><b>${esc(x.n)}</b>${x.lesser ? '' : `<u title="Impact, out of 100">${x.i}</u>`}</span><small>${esc([cap(when(x)), where(x)].filter(Boolean).join(' · '))}</small><span class="tecw">${esc(cap(x.w || ''))}</span>${x.lesser ? '' : pm(x)}</span></button>`;

  /* ---------- anyone else: Wikidata's own search, people with an English Wikipedia page only ---------- */
  const API = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
  function entities(ids) {
    return fetch(API + 'action=wbgetentities&languages=en|mul&sitefilter=enwiki&props=labels|descriptions|claims|sitelinks&ids=' + ids.join('|')).then(r => r.json()).then(j => ids.map(id => (j.entities || {})[id]).filter(e => e && e.sitelinks && e.sitelinks.enwiki && e.claims).map(e => {
      const best = p => { const L = (e.claims[p] || []).filter(s => s.rank !== 'deprecated' && s.mainsnak.datavalue); return ((L.find(s => s.rank === 'preferred') || L[0] || {}).mainsnak || {datavalue: {}}).datavalue.value; };
      if (!(e.claims.P31 || []).some(s => s.mainsnak.datavalue && s.mainsnak.datavalue.value.id === 'Q5')) return null;
      const yr = v => { const m = v && /^([+-])(\d+)-/.exec(v.time); return m && v.precision >= 7 ? (m[1] === '-' ? -m[2] : +m[2]) : null; }, a = best('P569'), b = best('P570'), t = e.sitelinks.enwiki.title;
      return {id: e.id.toLowerCase(), n: ((e.labels.en || e.labels.mul || {}).value) || t, t, life: [yr(a), yr(b)], c: (a && a.precision < 9) || (b && b.precision < 9) ? 1 : 0, f: '', co: '', w: ((e.descriptions.en || {}).value || '').replace(/\s*\([^()]*\d[^()]*\)/g, ''), p: best('P18') || '', i: 0, lesser: true};
    }).filter(Boolean));
  }
  let wait = 0;
  function others() {
    const box = root.querySelector('#figo'), q = st.q; clearTimeout(wait);
    const paint = () => { box.innerHTML = live.items.length ? `<div class="tecl"><h2>Others on Wikipedia</h2>${live.items.map(card).join('')}</div>` : ''; const end = root.querySelector('#figx'); if (live.items.length && !list.length) end.innerHTML = ''; };
    if (q.length < 3 || (!rest && askedMore) || list.length >= 12 || st.f || st.co || st.era !== '') { live = {q: '', items: []}; box.innerHTML = ''; return; }
    if (live.q === q) return paint();
    box.innerHTML = '';
    wait = setTimeout(() => {
      fetch(API + 'action=query&list=search&srlimit=20&srprop=&srsearch=' + encodeURIComponent(q + ' haswbstatement:P31=Q5')).then(r => r.json()).then(j => {
        const have = new Set((rest || []).map(x => x.id)), ids = ((j.query || {}).search || []).map(x => x.title).filter(id => !have.has(id.toLowerCase()));
        return ids.length ? entities(ids) : [];
      }).then(L => {
        if (st.q !== q) return;
        const W = split(q), T = new Set(main.map(x => x.t)), N = new Set(main.map(x => x.n));
        live = {q, items: L.filter(x => !T.has(x.t) && !N.has(x.n)).sort((a, b) => at(b, W) - at(a, W)).slice(0, 9)};
        paint();
      }).catch(() => {});
    }, 500);
  }

  /* ---------- one of them, with the next and the previous in the list ---------- */
  let pop = null;
  /* influential people who were grown up at the same time for at least ten years, those in the same field first */
  function peers(x) {
    const [a, b] = x.life; if (a == null) return [];
    const end = y => y[1] == null ? (y[0] < NOW - 115 ? y[0] + 60 : NOW) : y[1], e = end([a, b]);
    const L = main.filter(y => y !== x && y.t !== x.t && y.life[0] != null && Math.min(e, end(y.life)) - Math.max(a, y.life[0]) >= 30).sort((p, q) => q.i - p.i), same = L.filter(y => y.f === x.f).slice(0, 4);
    return same.concat(L.filter(y => y.f !== x.f).slice(0, 6 - same.length));
  }
  /* moments of Universe that name them, or else the one nearest to their prime */
  function moments(x) {
    const S = (window.KAPP && KAPP.stops ? KAPP.stops() : []).filter(s => s.yr != null && s.yr <= NOW), y = prime(x); if (y == null || y > NOW) return [];
    const last = x.n.split(' ').pop(), near = S.filter(s => Math.abs(s.yr - y) < 60), by = (a, b) => Math.abs(a.yr - y) - Math.abs(b.yr - y);
    const M = near.filter(s => (s.n + ' ' + s.d).includes(x.n) || (last.length > 4 && s.n.includes(last))).sort(by);
    return (M.length ? M : near.sort(by)).slice(0, M.length ? 2 : 1);
  }
  function detail(x) {
    const from = pop ? pop.from : document.activeElement; if (pop) pop.shut(true);
    const L = list.includes(x) ? list : live.items.includes(x) ? live.items : [], i = L.indexOf(x), P = peers(x), d = document.createElement('div'); d.className = 'alarm-pop spd tecd figd';
    const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '', url = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(x.t.replace(/ /g, '_'));
    d.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-label="${esc(x.n)}"><button class="ib spx" aria-label="Close">×</button>
      ${x.p ? `<div class="spbig"><img src="${esc(pic(x.p, 960))}" alt="${esc(x.n)}" onerror="this.remove()"></div><p class="spby"><a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(x.p)}" target="_blank" rel="noopener">Picture: Wikimedia Commons, author and licence ↗</a></p>` : ''}
      <h2>${esc(x.n)}</h2><p class="spsci">${esc(cap(x.w || ''))}</p>
      <dl class="adl wide">${row('When', esc(cap(when(x))))}${row(x.lesser ? 'Country' : 'Where', esc(where(x)))}${row('Field', esc(FN[x.f]))}${x.lesser ? '' : row('Impact', `${x.i} of 100 <span class="tecbar"><i style="width:${x.i}%"></i></span>`)}</dl>
      ${x.lesser ? '' : `${x.g ? `<h3>Credited with</h3><p>${esc(x.g)}.</p>` : ''}${x.b ? `<h3>Criticized for</h3><p>${esc(x.b)}.</p>` : ''}`}
      <div class="spmore"></div><div class="figt"></div>
      ${P.length ? `<h3>Alive at the same time</h3><div class="chips figp">${P.map(p => `<button class="chip" data-p="${esc(p.id)}">${esc(p.n)}</button>`).join('')}</div>` : ''}
      <div class="links"><a class="ic" href="${esc(gk(x.t))}" target="_blank" rel="noopener">Grokipedia ↗</a><a class="ic" href="${esc(url)}" target="_blank" rel="noopener">Wikipedia ↗</a></div>
      ${i < 0 ? '' : `<div class="tecnv"><button class="ic" data-go="-1"${i ? '' : ' disabled'}>‹ Previous</button><span>${num(i + 1)} of ${num(L.length)}</span><button class="ic" data-go="1"${i < L.length - 1 ? '' : ' disabled'}>Next ›</button></div>`}</div>`;
    document.body.appendChild(d);
    const step = k => { if (i >= 0 && L[i + k]) { detail(L[i + k]); const b = pop.d.querySelector(`[data-go="${k}"]`); if (b && !b.disabled) b.focus(); } };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); };
    const shut = quiet => { d.remove(); removeEventListener('keydown', key, true); pop = null; if (quiet) return; if (/^#figures\/(?!find\/)/.test(location.hash)) history.replaceState(null, '', '#figures'); if (from && from.isConnected) from.focus(); };
    addEventListener('keydown', key, true);
    d.addEventListener('click', e => {
      const g = e.target.closest('[data-go]'), p = e.target.closest('[data-p]');
      if (g) step(+g.dataset.go); else if (p) detail(main.find(y => y.id === p.dataset.p)); else if (e.target === d || e.target.closest('.spx')) shut();
    });
    pop = {d, shut, from}; d.querySelector('.spx').focus({preventScroll: true});
    fetch('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=extracts&exintro=1&explaintext=1&exsentences=4&titles=' + encodeURIComponent(x.t)).then(r => r.json()).then(j => {
      const t = (Object.values(j.query.pages)[0] || {}).extract; if (t && d.isConnected) d.querySelector('.spmore').innerHTML = `<h3>In short</h3><p>${esc(t.trim().replace(/\(\s*[;,]\s*/g, '(').replace(/\s*\(\s*\)/g, '').replace(/ {2,}/g, ' '))}</p><p class="note">Text from Wikipedia, CC BY-SA.</p>`;
    }).catch(() => {});
    /* elsewhere in the app: what they invented, and their time in Universe */
    const M = moments(x), see = inv => { if (d.isConnected && inv.length + M.length) d.querySelector('.figt').innerHTML = `<h3>See in the app</h3><div class="chips">${inv.map(t => `<a class="chip" href="#technology/${esc(t.id)}">${esc(t.n)}</a>`).join('')}${M.map(m => `<a class="chip" href="#${esc(m.id)}">${esc(m.n)}</a>`).join('')}</div>`; };
    see([]); if (window.Tech) Tech.load().then(() => see(Tech.find(x.n, 4))).catch(() => {});
  }
  function hide() { if (pop) pop.shut(true); }
  /* for the search at the top of the site: names first, then what they did */
  function find(q, n) {
    const W = split(q); if (!main || !W.length) return [];
    const L = main.filter(x => hit(words(x), W)).concat((rest || []).filter(x => hit(name(x), W)));
    return L.sort((a, b) => at(b, W) - at(a, W) || b.i - a.i).slice(0, n).map(x => ({id: x.id, n: x.n, d: [cap(when(x)), x.w].filter(Boolean).join(' · ')}));
  }
  return {show, hide, load: () => load().then(loadMore), find};
})();
