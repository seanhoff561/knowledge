/* Technology: what people invented, when, where and by whom, and what it is credited with and blamed for.
   data/tech.json holds the main ones, written for this site (tools/tech.txt). data/tech-more.json holds lesser-known ones,
   with facts only, from Wikidata; it loads when asked for. Pictures come from Wikimedia Commons as you scroll.
   Addresses: #technology, #technology/<id>, #technology/find/<words>. */
window.Tech = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const num = n => Math.round(n).toLocaleString('en-US');
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const gk = t => (window.KAPP && KAPP.gkUrl ? KAPP.gkUrl(t.replace(/ /g, '_')) : 'https://grokipedia.com/page/' + encodeURIComponent(t.replace(/ /g, '_')));
  const pic = (f, w) => 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(f) + '?width=' + w;
  const FIELDS = [['food', 'Food and farming'], ['health', 'Health'], ['home', 'Home and building'], ['mat', 'Materials and tools'], ['make', 'Machines and making'], ['energy', 'Energy'], ['move', 'Transport and space'], ['info', 'Writing and media'], ['comp', 'Computing'], ['sci', 'Science and measuring'], ['war', 'Weapons'], ['other', 'Other']];
  const FN = Object.fromEntries(FIELDS);
  const ERAS = [['Before writing', -1e8, -3300], ['Ancient world', -3300, 500], ['500 to 1499', 500, 1500], ['1500 to 1799', 1500, 1800], ['1800 to 1899', 1800, 1900], ['1900 to 1949', 1900, 1950], ['1950 to 1999', 1950, 2000], ['Since 2000', 2000, 1e5]];
  const SORTS = [['imp', 'Most important'], ['old', 'Oldest first'], ['new', 'Newest first'], ['good', 'Best regarded'], ['bad', 'Most harmful'], ['place', 'By country'], ['az', 'A to Z']];
  const VIEW = {'3': 'Seen as very good', '2': 'Seen as mostly good', '1': 'Seen as more good than bad', '0': 'Opinions are split', '-1': 'Seen as more bad than good', '-2': 'Seen as mostly harmful', '-3': 'Seen as very harmful'};
  const VCOL = {'3': '#7cc99a', '2': '#7cc99a', '1': '#a9c7a0', '0': '#b5b5b5', '-1': '#e0a878', '-2': '#e07a5f', '-3': '#e07a5f'};
  function when(x) {
    const y = x.y, a = x.c ? 'about ' : '';
    if (x.life) return x.life[1] ? `Inventor lived ${x.life[0]} to ${x.life[1]}` : `Inventor born ${x.life[0]}`;
    if (y == null) return 'Date unknown';
    if (y <= -10000) { const ago = -y + 2000, n = ago >= 1e6 ? +(ago / 1e6).toPrecision(2) + ' million' : num(+ago.toPrecision(2)); return a + n + ' years ago'; }
    return a + (y < 0 ? num(-y) + ' BCE' : y < 1000 ? y + ' CE' : y);
  }

  let root = null, main = null, rest = null, asked = null, list = [], shown = 0, io = null, drawn = null;
  const st = {q: '', f: '', era: '', co: '', sort: 'imp', more: false};
  const get = f => fetch('data/' + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
  const words = x => (x.s || (x.s = [x.n, x.t, x.by, x.pl, x.co, x.w, FN[x.f]].join(' ').toLowerCase()));
  const load = () => asked || (asked = get('tech.json').then(j => { main = j.items; }).catch(e => { asked = null; throw e; }));
  const loadMore = () => rest ? Promise.resolve() : get('tech-more.json').then(j => { rest = j.items.map(([id, n, y, c, f, co, by, w, p, s, life]) => ({id, n, y, c, f, co: co.replace('~', ''), home: co[0] === '~', by, w, p, life, t: n, i: s / 1000, lesser: true})); });
  const all = () => st.more && rest ? main.concat(rest) : main;

  function pick() {
    const W = st.q.toLowerCase().split(/\s+/).filter(Boolean), E = ERAS[st.era];
    const L = all().filter(x => (!st.f || x.f === st.f) && (!st.co || x.co === st.co) && (!E || st.era === '' || (x.y != null && x.y >= E[1] && x.y < E[2])) && W.every(w => words(x).includes(w)));
    const imp = (a, b) => b.i - a.i || a.n.localeCompare(b.n), v = x => x.v == null ? 0 : x.v, yr = (x, no) => x.y == null ? no : x.y;
    L.sort({imp, az: (a, b) => a.n.localeCompare(b.n), old: (a, b) => yr(a, 1e9) - yr(b, 1e9) || imp(a, b), new: (a, b) => yr(b, -1e9) - yr(a, -1e9) || imp(a, b),
      good: (a, b) => !!a.lesser - !!b.lesser || v(b) - v(a) || imp(a, b), bad: (a, b) => !!a.lesser - !!b.lesser || v(a) - v(b) || imp(a, b),
      place: (a, b) => !a.co - !b.co || (a.co || '').localeCompare(b.co || '') || imp(a, b)}[st.sort]);
    return L;
  }
  const headOf = x => st.sort === 'place' ? x.co || 'Place not known' : st.sort === 'old' || st.sort === 'new' ? (x.y == null ? 'Date unknown' : ERAS.find(e => x.y >= e[1] && x.y < e[2])[0]) : st.sort === 'good' || st.sort === 'bad' ? (x.lesser ? 'Not rated here' : VIEW[x.v]) : '';

  function show(el, key) {
    root = el; key = key || '';
    const go = () => {
      if (/^find\//.test(key)) { st.q = key.slice(5); st.f = st.era = st.co = ''; draw(); }
      else if (!root.innerHTML || drawn !== main) draw();
      const x = key && !/^find\//.test(key) && main.concat(rest || []).find(y => y.id === key); if (x) detail(x);
    };
    if (main) return go();
    root.innerHTML = '<div class="spin"><h1>Technology</h1><div class="spe">Loading…</div></div>';
    load().then(go).catch(() => { root.innerHTML = '<div class="spin"><h1>Technology</h1><div class="spe">Could not load the list. Check your connection, then open this page again.</div></div>'; });
  }
  function draw() {
    drawn = main;
    const opt = (v, l, on) => `<option value="${esc(v)}"${String(v) === String(on) ? ' selected' : ''}>${esc(l)}</option>`;
    root.innerHTML = `<div class="spin">
      <h1>Technology</h1>
      <div class="sptb">
        <input class="in" id="tecq" type="search" autocomplete="off" placeholder="Find an invention, person or place" aria-label="Find an invention, person or place" value="${esc(st.q)}">
        <select class="sel" id="tecs" aria-label="Sort by">${SORTS.map(([k, l]) => opt(k, l, st.sort)).join('')}</select>
        <select class="sel" id="tece" aria-label="Time">${opt('', 'Any time', st.era) + ERAS.map((e, i) => opt(i, e[0], st.era)).join('')}</select>
        <select class="sel" id="tecc" aria-label="Country"></select>
        <label class="chk"><input type="checkbox" id="tecm"${st.more ? ' checked' : ''}> Also lesser-known inventions</label>
      </div>
      <div class="chips tecf" id="tecf"></div>
      <p class="note" id="tecn" aria-live="polite"></p>
      <div class="tecl" id="tecl"></div>
      <div class="spe" id="tecx"></div>
      <details class="info"><summary>How this list is made</summary>
        <p class="note"><b>Importance</b> (1 to 100) is this site's own judgment of how much something changed how people live, over all of history, for good or bad. The notes on how it is seen sum up what it is commonly credited with and blamed for. Both are opinions to argue with, not measurements.</p>
        <p class="note"><b>Who and when.</b> Most inventions had several authors and took years. The date is the first clear version, and “about” marks an estimate. For the oldest, it is the oldest find so far, so older ones may turn up. Places use today's country names.</p>
        <p class="note"><b>Lesser-known inventions</b> come from <a class="lk" href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (public domain), in order of how many languages of Wikipedia have a page on them. They have facts only, with gaps and some errors. Where no date or place is recorded, the inventor’s lifetime or country stands in and is marked. No list can hold every invention: patent databases alone hold over 100 million documents.</p>
        <p class="note">Pictures: Wikimedia Commons. Open one for its author and licence.</p></details></div>`;
    root.scrollTop = 0;
    const $ = s => root.querySelector(s); let deb = 0;
    $('#tecq').addEventListener('input', e => { clearTimeout(deb); deb = setTimeout(() => { st.q = e.target.value.trim(); fill(); }, 160); });
    $('#tecs').addEventListener('change', e => { st.sort = e.target.value; fill(); });
    $('#tece').addEventListener('change', e => { st.era = e.target.value; fill(); });
    $('#tecc').addEventListener('change', e => { st.co = e.target.value; fill(); });
    $('#tecf').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { st.f = b.dataset.f; fill(); } });
    $('#tecm').addEventListener('change', e => {
      const box = e.target; st.more = box.checked; if (!st.more || rest) return fill();
      $('#tecn').textContent = 'Loading…';
      loadMore().then(fill).catch(() => { st.more = box.checked = false; fill(); $('#tecn').textContent = 'Could not load the lesser-known ones. Check your connection.'; });
    });
    $('#tecl').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) detail(list[+b.dataset.i]); });
    $('#tecx').addEventListener('click', e => { if (e.target.closest('[data-more]')) { $('#tecm').click(); return; } if (e.target.closest('button')) { st.q = st.f = st.era = st.co = ''; $('#tecq').value = ''; $('#tece').value = ''; fill(); } });
    if (io) io.disconnect();
    io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) add(); }, {root, rootMargin: '1500px'});
    io.observe($('#tecx'));
    fill();
  }
  function fill() {
    const $ = s => root.querySelector(s), A = all(), n = {}, c = {};
    A.forEach(x => { n[x.f] = (n[x.f] || 0) + 1; if (x.co) c[x.co] = (c[x.co] || 0) + 1; });
    if (st.co && !c[st.co]) st.co = '';
    if (st.f && !n[st.f]) st.f = '';
    $('#tecf').innerHTML = [['', 'All']].concat(FIELDS.filter(f => n[f[0]])).map(([k, l]) => `<button class="chip${st.f === k ? ' on' : ''}" data-f="${k}">${l}</button>`).join('');
    $('#tecc').innerHTML = `<option value="">Any country</option>` + Object.keys(c).sort().map(k => `<option value="${esc(k)}"${k === st.co ? ' selected' : ''}>${esc(k)} (${c[k]})</option>`).join('');
    list = pick(); shown = 0; $('#tecl').innerHTML = '';
    $('#tecn').textContent = list.length ? `${num(list.length)} ${list.length > 1 ? 'technologies' : 'technology'}` : '';
    add();
  }
  function add() {
    const part = list.slice(shown, shown + 60), box = root.querySelector('#tecl'), end = root.querySelector('#tecx'); let h = '';
    part.forEach((x, k) => { const i = shown + k, hd = headOf(x); if (hd && (!i || headOf(list[i - 1]) !== hd)) h += `<h2>${esc(hd)}</h2>`; h += card(x, i); });
    box.insertAdjacentHTML('beforeend', h); shown += part.length;
    end.innerHTML = !list.length ? `Nothing matches. ${st.more ? '' : '<button class="ic" data-more>Search lesser-known inventions too</button> '}<button class="ic">Show everything</button>` : shown < list.length ? 'Loading…' : '';
    if (shown < list.length && root.offsetParent !== null && end.getBoundingClientRect().top < root.getBoundingClientRect().bottom + 1500) add();
  }
  const where = x => x.home ? `${x.co} (inventor’s country)` : x.pl || x.co || '';
  const pm = x => x.lesser ? '' : `<span class="tecp"><i class="g">+</i><span>${esc(x.g)}</span></span><span class="tecp"><i class="b">−</i><span>${esc(x.b)}</span></span>`;
  const card = (x, i) => `<button class="tec" data-i="${i}"><span class="teci"><em>${esc(x.n[0])}</em>${x.p ? `<img src="${esc(pic(x.p, 250))}" alt="" loading="lazy" onload="this.className='in1'" onerror="this.remove()">` : ''}</span><span class="tect"><span class="tech"><b>${esc(x.n)}</b>${x.lesser ? '' : `<u title="Importance, out of 100">${x.i}</u>`}</span><small>${esc([cap(String(when(x))), where(x)].filter(Boolean).join(' · '))}</small>${x.by ? `<small>${esc(x.by)}</small>` : ''}${x.lesser ? (x.w ? `<span class="tecw">${esc(cap(x.w))}</span>` : '') : pm(x)}</span></button>`;

  /* ---------- one of them, with the next and the previous in the list ---------- */
  let pop = null;
  function detail(x) {
    const from = pop ? pop.from : document.activeElement; if (pop) pop.shut(true);
    const i = list.indexOf(x), d = document.createElement('div'); d.className = 'alarm-pop spd tecd';
    const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
    d.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-label="${esc(x.n)}"><button class="ib spx" aria-label="Close">×</button>
      ${x.p ? `<div class="spbig"><img src="${esc(pic(x.p, 960))}" alt="${esc(x.n)}" onerror="this.remove()"></div><p class="spby"><a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(x.p)}" target="_blank" rel="noopener">Picture: Wikimedia Commons, author and licence ↗</a></p>` : ''}
      <h2>${esc(x.n)}</h2><p class="spsci">${esc(cap(x.w || ''))}</p>
      <dl class="adl wide">${row('When', esc(cap(String(when(x)))))}${row('Where', esc(where(x)))}${row('By', esc(x.by))}${row('Field', esc(FN[x.f]))}${x.lesser ? '' : row('Importance', `${x.i} of 100 <span class="tecbar"><i style="width:${x.i}%"></i></span>`)}</dl>
      ${x.lesser ? '<div class="spmore"></div>' : `<div class="tecv" style="color:${VCOL[x.v]}">${VIEW[x.v]}</div><h3>Credited with</h3><p>${esc(x.g)}.</p><h3>Blamed for</h3><p>${esc(x.b)}.</p>`}
      <div class="links"><a class="ic" href="${esc(gk(x.t))}" target="_blank" rel="noopener">Grokipedia ↗</a><a class="ic" href="https://en.wikipedia.org/wiki/${encodeURIComponent(x.t.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipedia ↗</a></div>
      ${i < 0 ? '' : `<div class="tecnv"><button class="ic" data-go="-1"${i ? '' : ' disabled'}>‹ Previous</button><span>${num(i + 1)} of ${num(list.length)}</span><button class="ic" data-go="1"${i < list.length - 1 ? '' : ' disabled'}>Next ›</button></div>`}</div>`;
    document.body.appendChild(d);
    const step = k => { if (i >= 0 && list[i + k]) { detail(list[i + k]); const b = pop.d.querySelector(`[data-go="${k}"]`); if (b && !b.disabled) b.focus(); } };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); };
    const shut = quiet => { d.remove(); removeEventListener('keydown', key, true); pop = null; if (quiet) return; if (/^#technology\/(?!find\/)/.test(location.hash)) history.replaceState(null, '', '#technology'); if (from && from.isConnected) from.focus(); };
    addEventListener('keydown', key, true);
    d.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) step(+g.dataset.go); else if (e.target === d || e.target.closest('.spx')) shut(); });
    pop = {d, shut, from}; d.querySelector('.spx').focus();
    if (x.lesser) fetch('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=extracts&exintro=1&explaintext=1&exsentences=4&titles=' + encodeURIComponent(x.t)).then(r => r.json()).then(j => {
      const t = (Object.values(j.query.pages)[0] || {}).extract; if (t && d.isConnected) d.querySelector('.spmore').innerHTML = `<p>${esc(t.trim())}</p><p class="note">Text from Wikipedia, CC BY-SA.</p>`;
    }).catch(() => {});
  }
  function hide() { if (pop) pop.shut(true); }
  /* for the search at the top of the site */
  function find(q, n) {
    if (!main) return [];
    const W = q.toLowerCase().split(/\s+/).filter(Boolean), at = x => { const t = x.n.toLowerCase(); return t === q.toLowerCase() ? 3 : W.every(w => t.includes(w)) ? 2 : 1; };
    return main.filter(x => W.every(w => words(x).includes(w))).sort((a, b) => at(b) - at(a) || b.i - a.i).slice(0, n).map(x => ({id: x.id, n: x.n, d: [cap(String(when(x))), where(x)].join(' · ')}));
  }
  return {show, hide, load, find};
})();
