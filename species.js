/* Species: everything alive today, or at any time in the past, as pictures you can scroll through.
   Nothing is stored in this repository. The page asks two open databases as you scroll:
   - today: iNaturalist (api.inaturalist.org), about 1.1 million named species, the most often seen first. They ask for at
     most 60 requests a minute, so requests wait their turn. Only photos under an open licence are shown, with their credit.
   - the past: the Paleobiology Database (paleobiodb.org) for which fossil genera lived when, and Wikipedia for the pictures.
   Addresses: #species, #species/<iNaturalist group>, #species/at/<million years ago>/<group>, #species/find/<words>. */
window.Species = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const num = n => Math.round(n).toLocaleString('en-US');
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const web = u => /^https:\/\//.test(u || '') ? u : '';
  const gk = t => (window.KAPP && KAPP.gkUrl ? KAPP.gkUrl(t) : 'https://grokipedia.com/page/' + encodeURIComponent(t));
  const ALL = 48460;
  const NOWG = [[ALL, 'All', 100], [40151, 'Mammals', 50], [3, 'Birds', 50], [26036, 'Reptiles', 50], [20978, 'Amphibians', 50], [47178, 'Fish', 50], [47273, 'Sharks and rays', 50], [47158, 'Insects', 50], [47119, 'Spiders and kin', 50], [47115, 'Snails, clams, octopuses', 60], [47126, 'Plants', 70], [47170, 'Fungi', 70]];   // the last number: iNaturalist's rank level
  const RANKS = [[70, 'kingdom'], [60, 'phylum'], [50, 'class'], [40, 'order'], [30, 'family'], [20, 'genus']];
  // groups of the past, with the oldest and youngest time (million years ago) at which it makes sense to offer them
  const PASTG = [['Vertebrata', 'With a backbone', 520, 0], ['Dinosauria', 'Dinosaurs', 240, 66], ['Mammalia', 'Mammals', 225, 0], ['Aves', 'Birds', 130, 0], ['Reptilia', 'Reptiles', 315, 0], ['Amphibia', 'Amphibians', 340, 0], ['Actinopterygii', 'Ray-finned fish', 420, 0], ['Chondrichthyes', 'Sharks and rays', 440, 0], ['Trilobita', 'Trilobites', 521, 252], ['Insecta', 'Insects', 410, 0], ['Mollusca', 'Shellfish and kin', 535, 0], ['Plantae', 'Plants', 470, 0], ['Life', 'Everything', 4000, 0]];
  const TIMES = [[0.02, 'the last ice age'], [3, 'early human relatives'], [20, 'grasslands spread'], [50, 'early whales and horses'], [67, 'the last big dinosaurs'], [110, 'first flowers'], [150, 'giant sauropods'], [200, 'dinosaurs take over'], [230, 'first dinosaurs'], [260, 'before the great dying'], [305, 'coal forests'], [375, 'fish move onto land'], [430, 'first land plants spread'], [470, 'seas fill with life'], [508, 'the Cambrian'], [560, 'first large animals']];
  const agoT = ma => ma < 1 ? num(+(ma * 1e6).toPrecision(2)) + ' years ago' : ma < 1000 ? +(+ma).toPrecision(3) + ' million years ago' : +(ma / 1000).toPrecision(3) + ' billion years ago';
  const IUCN = {10: 'Least concern', 20: 'Near threatened', 30: 'Vulnerable', 40: 'Endangered', 50: 'Critically endangered', 60: 'Extinct in the wild', 70: 'Extinct'};

  let root = null, st = null, run = 0, io = null, tiles = new Map(), drawn = null;

  /* ---------- the two sources ---------- */
  let last = 0, line = Promise.resolve();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function inat(path, keep) {                 // one at a time, at least a second apart; keep() false: no longer wanted
    const job = line.then(async () => {
      if (keep && !keep()) return null;
      for (let i = 0; ; i++) {
        await wait(Math.max(0, last + 1050 - Date.now())); last = Date.now();
        const r = await fetch('https://api.inaturalist.org/v1/' + path);
        if (r.ok) return r.json();
        if (r.status !== 429 || i > 1) throw new Error('iNaturalist ' + r.status);
        await wait(8000);
      }
    });
    line = job.catch(() => {});
    return job;
  }
  const open = p => p && p.license_code && web(p.url);
  const size = (p, s) => p.url.replace(/\/square\./, '/' + s + '.');
  const living = r => ({id: r.id, n: cap(r.preferred_common_name || r.name), sci: r.name, pic: open(r.default_photo) ? size(r.default_photo, 'small') : '', by: open(r.default_photo) ? r.default_photo.attribution : '', hid: !!(r.default_photo && !open(r.default_photo))});
  async function wiki(names) {                // up to 50 genus names: picture and short description
    const q = 'action=query&format=json&origin=*&redirects=1&prop=pageimages%7Cdescription&piprop=thumbnail%7Cname&pithumbsize=330&pilimit=50&titles=' + encodeURIComponent(names.join('|'));
    const j = (await (await fetch('https://en.wikipedia.org/w/api.php?' + q)).json()).query || {}, to = {}, P = {}, out = {};
    (j.normalized || []).concat(j.redirects || []).forEach(x => { to[x.from] = x.to; });
    Object.values(j.pages || {}).forEach(p => { P[p.title] = p; });
    names.forEach(n => {
      let t = n; for (let i = 0; i < 3 && to[t]; i++) t = to[t];
      const p = P[t]; if (!p || p.missing != null) return;
      // the name may also be a person, a town or a list of meanings: keep only pages about living things
      const bio = p.description ? /genus|genera|species|famil|extinct|fossil|prehistoric|dinosaur|reptile|mammal|\bbirds?\b|fish|shark|amphibian|insect|mollus|clam|snail|trilobite|plant|tree|fern|alga|animal|organism|taxon|clade|order of|class of/i.test(p.description) : t === n;
      if (bio) out[n] = {t: p.title, d: p.description || '', pic: p.thumbnail ? web(p.thumbnail.source) : '', file: p.pageimage || ''};
    });
    return out;
  }
  const PB = {};
  function past(ma, g) {                      // every fossil genus of the group whose known range includes the time
    const k = ma + g;
    return PB[k] || (PB[k] = fetch(`https://paleobiodb.org/data1.2/taxa/list.json?base_name=${g}&rank=genus&taxon_status=accepted&pres=regular&max_ma=${+(ma * 1.001).toPrecision(8)}&min_ma=${+(ma * 0.999).toPrecision(8)}&order=n_occs.desc&show=app,class&limit=all`)
      .then(r => { if (!r.ok) throw new Error('Paleobiology Database ' + r.status); return r.json(); })
      .then(j => (j.records || []).filter(r => r.fea >= ma && (r.lla || 0) <= ma))
      .catch(e => { delete PB[k]; throw e; }));
  }

  /* ---------- the page ---------- */
  function parse(key) {
    const p = String(key || '').split('/');
    if (p[0] === 'at') { const ma = Math.min(4000, Math.max(0.0001, +p[1] || 67)), G = groupsAt(ma); return {past: true, ma, g: G.some(x => x[0] === p[2]) ? p[2] : G[0][0], q: ''}; }
    if (p[0] === 'find') return {g: ALL, q: p.slice(1).join('/')};
    return {g: +p[0] || ALL, q: ''};
  }
  const groupsAt = ma => { const G = PASTG.filter(g => ma <= g[2] && ma >= g[3]); return ma > 430 ? [G.pop()].concat(G) : G; };   // before most fish, start with everything
  function show(el, key) {
    root = el;
    // after a search the address is still that of the page before it, so a link to that page has to be followed by hand
    root.onclick = e => { const a = e.target.closest('a[href^="#species"]'); if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); drawn = null; show(root, location.hash.slice(9)); } };
    if (drawn === (key || '') && root.innerHTML) return;
    drawn = key || ''; st = Object.assign({page: 0, n: 0, end: false, busy: false, all: st ? st.all : false}, parse(key));
    draw();
  }
  function draw() {
    const me = ++run, past1 = st.past; tiles = new Map();
    root.innerHTML = `<div class="spin">
      <h1>${past1 ? 'Alive ' + agoT(st.ma) : 'Species alive today'}</h1>
      <div class="sptb">
        <div class="chips"><a class="chip${past1 ? '' : ' on'}" href="#species">Today</a><a class="chip${past1 ? ' on' : ''}" href="#species/at/67">In the past</a></div>
        ${past1 ? `<select class="sel" id="spt" aria-label="Time">${(TIMES.some(t => t[0] === st.ma) ? '' : `<option value="${st.ma}" selected>${cap(agoT(st.ma))}</option>`) + TIMES.map(([m, l]) => `<option value="${m}"${m === st.ma ? ' selected' : ''}>${agoT(m)}: ${l}</option>`).join('')}</select>` : ''}
        <input class="in" id="spq" type="search" autocomplete="off" placeholder="${past1 ? 'Find a name, family or order' : 'Find a species or group'}" aria-label="Find a species" value="${esc(st.q)}">
        <label class="chk"><input type="checkbox" id="spa"${st.all ? ' checked' : ''}> Also without a picture</label>
      </div>
      <div class="chips" id="spg">${past1 ? groupsAt(st.ma).map(([g, l]) => `<a class="chip${g === st.g ? ' on' : ''}" href="#species/at/${st.ma}/${g}">${l}</a>`).join('') : NOWG.map(([g, l]) => `<a class="chip${g === st.g && !st.q ? ' on' : ''}" href="#species${g === ALL ? '' : '/' + g}">${l}</a>`).join('')}</div>
      <div id="spn"></div>
      <p class="note" id="spc" aria-live="polite"></p>
      <div class="spg" id="spl"></div>
      <div class="spe" id="spe">Loading…</div>
      <details class="info"><summary>Where this comes from</summary>
        <p class="note">Living species: <a class="lk" href="https://www.inaturalist.org" target="_blank" rel="noopener">iNaturalist</a>, about 1.1 million names, the most often seen first. Close to 600,000 of them have been photographed there. Science has named about 2 million living species and most have no open photo anywhere; many more have no name yet.</p>
        <p class="note">The past: the <a class="lk" href="https://paleobiodb.org" target="_blank" rel="noopener">Paleobiology Database</a> (CC BY 4.0), with the fossils found most often first, and pictures from Wikipedia. Fossils are usually told apart by genus, the group just above species, so that is what is listed. A genus is shown if the time falls within the range of its known fossils, which is often uncertain by millions of years. Most life left no fossil.</p></details></div>`;
    root.scrollTop = 0;
    const q = root.querySelector('#spq'); let deb = 0;
    q.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => find(q.value.trim()), 500); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(deb); find(q.value.trim()); } });
    const t = root.querySelector('#spt'); if (t) t.addEventListener('change', () => { location.hash = 'species/at/' + t.value; });
    root.querySelector('#spa').addEventListener('change', e => { st.all = e.target.checked; restart(); });
    root.querySelector('#spl').addEventListener('click', e => { const b = e.target.closest('[data-sp]'); if (b) detail(tiles.get(b.dataset.sp)); });
    root.querySelector('#spe').addEventListener('click', e => { if (e.target.closest('button')) { st.end = false; more(); } });
    if (io) io.disconnect();
    io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) more(); }, {root, rootMargin: '1800px'});
    io.observe(root.querySelector('#spe'));
    more();
    if (!past1) narrow(me);
  }
  function restart() {
    run++; Object.assign(st, {page: 0, n: 0, end: false, busy: false, list: null}); tiles = new Map();
    root.querySelector('#spl').innerHTML = ''; root.querySelector('#spc').textContent = ''; root.querySelector('#spe').textContent = 'Loading…';
    more();
    if (!st.past) narrow(run);
  }
  function find(q) {
    if (q === st.q) return;
    st.q = q;
    if (!st.past) { st.g = ALL; root.querySelector('h1').textContent = 'Species alive today'; root.querySelectorAll('#spg .chip').forEach((c, i) => c.classList.toggle('on', !q && i === 0)); }
    drawn = null;                              // the address still names the page before the search
    restart();
  }
  /* smaller groups inside the one on screen, or the groups that match the search */
  const chipT = c => `<a class="chip" href="#species/${c.id}" title="${esc(cap(c.rank) + ' ' + c.name)}">${esc(cap(c.preferred_common_name || c.name))}</a>`;
  function narrow(me) {
    const box = root.querySelector('#spn'), ok = () => me === run; box.innerHTML = '';
    if (st.q) {
      inat('taxa?is_active=true&locale=en&per_page=8&rank=kingdom,phylum,class,order,suborder,infraorder,superfamily,family,subfamily,tribe,genus&q=' + encodeURIComponent(st.q), ok).then(j => {
        if (j && ok() && j.results.length) box.innerHTML = `<div class="chips spnar"><span class="note">Groups</span>${j.results.map(chipT).join('')}</div>`;
      }).catch(() => {});
      return;
    }
    const main = NOWG.find(g => g[0] === st.g), g = st.g;
    (main ? Promise.resolve(null) : inat('taxa/' + g + '?locale=en', ok)).then(j => {
      if (!ok()) return null;
      const T = j && j.results[0], next = RANKS.find(r => r[0] < (main ? main[2] : T ? T.rank_level : 0));
      if (T) {
        const nm = cap(T.preferred_common_name || T.name), up = (T.ancestors || []).filter(a => /^(kingdom|phylum|class|order|family|genus)$/.test(a.rank));
        root.querySelector('h1').textContent = nm;
        box.innerHTML = `<div class="crumb"><a href="#species">All</a>${up.map(a => `<span>›</span><a href="#species/${a.id}">${esc(cap(a.preferred_common_name || a.name))}</a>`).join('')}<span>›</span><span>${esc(nm)}</span></div>`;
      }
      return next && inat(`taxa?is_active=true&locale=en&order=desc&order_by=observations_count&per_page=200&rank=${next[1]}&taxon_id=${g}`, ok);
    }).then(j => {
      const kids = j && ok() ? j.results.filter(c => !c.extinct && c.id !== g) : []; if (!kids.length) return;
      box.insertAdjacentHTML('beforeend', `<div class="chips spnar"><span class="note">Smaller groups</span>${kids.slice(0, 10).map(chipT).join('')}${kids.length > 10 ? `<button class="chip" data-kids>${kids.length - 10}${j.total_results > 200 ? '+' : ''} more</button>` : ''}</div>`);
      const b = box.querySelector('[data-kids]'); if (b) b.addEventListener('click', () => { b.outerHTML = kids.slice(10).map(chipT).join(''); });
    }).catch(() => {});
  }

  /* ---------- filling the page ---------- */
  function add(L) {
    L = L.filter(x => (st.all || x.pic) && !tiles.has(String(x.id))); L.forEach(x => tiles.set(String(x.id), x)); st.n += L.length;
    root.querySelector('#spl').insertAdjacentHTML('beforeend', L.map(x => `<button class="spc" data-sp="${esc(x.id)}" title="${esc(x.by ? 'Photo: ' + x.by : x.n)}"><span class="spi"><em>${esc(x.n[0])}</em>${x.pic ? `<img src="${esc(x.pic)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span><b>${esc(x.n)}</b><small${x.sci && x.sci !== x.n ? ' class="it"' : ''}>${esc(x.sub || (x.sci !== x.n ? x.sci : ''))}</small></button>`).join(''));
    return L.length;
  }
  const PER = 50;
  async function moreNow(ok) {
    const j = await inat(`taxa?rank=species&is_active=true&locale=en&order=desc&order_by=observations_count&per_page=${PER}&page=${st.page + 1}&taxon_id=${st.g}${st.q ? '&q=' + encodeURIComponent(st.q) : ''}`, ok);
    if (!j || !ok()) return;
    st.page++; st.total = j.total_results;
    const L = j.results.filter(r => !r.extinct).map(living), hid = L.filter(x => x.hid).slice(0, 30);
    if (hid.length) {                          // the usual photo is not free to show: look for another one that is
      const k = await inat('taxa/' + hid.map(x => x.id).join(',') + '?locale=en', ok).catch(() => null);
      if (!ok()) return;
      (k ? k.results : []).forEach(r => { const p = (r.taxon_photos || []).map(x => x.photo).find(open), x = hid.find(y => y.id === r.id); if (p && x) { x.pic = size(p, 'small'); x.by = p.attribution; } });
    }
    add(L);
    root.querySelector('#spc').textContent = st.total ? num(st.total) + (st.q ? ' species match' : ' named species, the most often seen first') : '';
    if (st.page * PER >= st.total) st.end = st.total ? 'That is all of them.' : 'Nothing found. Try another name.';
    else if ((st.page + 1) * PER > 10000) st.end = 'These are the 10,000 most often seen. Choose a smaller group at the top to see the others.';
  }
  async function morePast(ok) {
    if (!st.list) {
      const q = st.q.toLowerCase(), L = await past(st.ma, st.g); if (!ok()) return;
      st.list = q ? L.filter(r => [r.nam, r.fml, r.odl, r.cll, r.phl].some(x => x && !/^NO_/.test(x) && x.toLowerCase().includes(q))) : L;
      root.querySelector('#spc').textContent = st.list.length ? `${num(st.list.length)} known fossil ${st.list.length > 1 ? 'genera' : 'genus'}${q ? ' match' : ', the most often found first'}` : '';
    }
    const part = st.list.slice(st.page * PER, (st.page + 1) * PER); st.page++;
    if (part.length) {
      const W = await wiki(part.map(r => r.nam)); if (!ok()) return;
      add(part.map(r => { const w = W[r.nam] || {}; return {id: r.oid, n: r.nam, sci: r.nam, sub: w.d || kin(r), pic: w.pic || '', w: w.t, file: w.file, r}; }));
    }
    if (st.page * PER >= st.list.length) st.end = !st.list.length ? (st.q ? 'Nothing found. Try another name.' : 'No known fossils of this group from this time.') : st.n ? 'That is all of them.' : 'None of these has a picture. Tick “Also without a picture” to see their names.';
  }
  const kin = r => [r.fml, r.odl, r.cll, r.phl].filter(x => x && !/^NO_/.test(x))[0] || '';
  async function more() {
    if (st.busy || st.end) return;
    st.busy = true;
    const me = run, s = st, ok = () => me === run && s === st, e = root.querySelector('#spe');
    try {
      const n0 = st.n;
      do await (st.past ? morePast(ok) : moreNow(ok)); while (ok() && !st.end && st.n - n0 < 20);   // skip over long runs without pictures
    } catch (x) {
      if (ok()) st.end = 'err';
    }
    if (!ok()) return;
    st.busy = false;
    if (st.end === 'err') { e.innerHTML = `Could not reach ${st.past ? 'the Paleobiology Database or Wikipedia' : 'iNaturalist'}. This page needs a connection. <button class="ic">Try again</button>`; return; }
    e.textContent = st.end || 'Loading…';
    // still on screen after filling (a tall window): the observer only reports changes, so ask again
    if (!st.end && root.offsetParent !== null && e.getBoundingClientRect().top < root.getBoundingClientRect().bottom + 1800) more();
  }

  /* ---------- one species ---------- */
  function detail(x) {
    if (!x) return;
    const d = document.createElement('div'), from = document.activeElement; d.className = 'alarm-pop spd';
    d.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-label="${esc(x.n)}"><button class="ib spx" aria-label="Close">×</button>
      <div class="spbig">${x.pic ? `<img src="${esc(x.pic.replace('/small.', '/medium.'))}" alt="${esc(x.n)}">` : ''}</div><p class="spby">${x.by ? 'Photo: ' + esc(x.by) : x.file ? `<a href="https://en.wikipedia.org/wiki/File:${encodeURIComponent(x.file)}" target="_blank" rel="noopener">Picture: Wikipedia, credit and licence ↗</a>` : ''}</p>
      <div class="spth"></div><h2>${esc(x.n)}</h2><p class="spsci">${x.sci !== x.n ? `<i>${esc(x.sci)}</i>` : esc(x.sub || '')}</p><div class="spmore"><p class="note">Loading…</p></div></div>`;
    document.body.appendChild(d);
    const shut = () => { d.remove(); removeEventListener('keydown', key, true); if (from && from.focus) from.focus(); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } };
    addEventListener('keydown', key, true);
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('.spx') || e.target.closest('a[href^="#"]')) shut(); });
    d.querySelector('.spx').focus();
    const box = d.querySelector('.spmore'), here = () => d.isConnected;
    (x.r ? pastMore(x) : nowMore(x, d, here)).then(h => { if (here()) box.innerHTML = h; }).catch(() => { if (here()) box.innerHTML = '<p class="note">Could not load more about it.</p>'; });
  }
  const links = L => `<div class="links">${L.filter(Boolean).map(([u, l]) => `<a class="ic" href="${esc(u)}" target="_blank" rel="noopener">${l} ↗</a>`).join('')}</div>`;
  const dl = R => `<dl class="adl">${R.filter(r => r[1]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  async function nowMore(x, d, here) {
    const j = await inat('taxa/' + x.id + '?locale=en', here), r = j && j.results[0]; if (!r) return '';
    const P = (r.taxon_photos || []).map(p => p.photo).filter(open).slice(0, 8), th = d.querySelector('.spth');
    if (P.length > 1 && here()) {
      th.innerHTML = P.map((p, i) => `<button data-i="${i}" aria-label="Photo ${i + 1}"><img src="${esc(size(p, 'square'))}" alt=""></button>`).join('');
      th.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const p = P[+b.dataset.i]; d.querySelector('.spbig').innerHTML = `<img src="${esc(size(p, 'medium'))}" alt="${esc(x.n)}">`; d.querySelector('.spby').textContent = 'Photo: ' + p.attribution; });
    }
    const txt = new DOMParser().parseFromString(r.wikipedia_summary || '', 'text/html').body.textContent.trim(), cs = r.conservation_status;
    const t = r.wikipedia_url ? decodeURIComponent(r.wikipedia_url.split('/wiki/')[1] || '') : '';
    return `${txt ? `<p>${esc(txt)}</p>` : ''}${dl([['Belongs to', (r.ancestors || []).filter(a => /^(class|order|family|genus)$/.test(a.rank)).map(a => `<a class="lk" href="#species/${a.id}">${esc(cap(a.preferred_common_name || a.name))}</a>`).join(' › ')], ['Status', cs && /IUCN/.test(cs.authority || '') && IUCN[cs.iucn] ? IUCN[cs.iucn] + ' (IUCN Red List)' : ''], ['Seen', r.observations_count ? num(r.observations_count) + ' times on iNaturalist' : '']])}
      ${links([t && [gk(t), 'Grokipedia'], ['https://www.inaturalist.org/taxa/' + x.id, 'iNaturalist, with a map']])}${txt ? '<p class="note">Text from Wikipedia, CC BY-SA.</p>' : ''}`;
  }
  async function pastMore(x) {
    const r = x.r; let txt = '';
    if (x.w) { const j = await (await fetch('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=extracts&exintro=1&explaintext=1&exsentences=4&titles=' + encodeURIComponent(x.w))).json().catch(() => null); txt = ((j && Object.values(j.query.pages)[0]) || {}).extract || ''; txt = txt.replace(/ ?\([\s,;]*\)/g, ''); }
    return `${txt ? `<p>${esc(txt.trim())}</p>` : ''}${dl([['Lived', 'Between about ' + agoT(r.fea) + ' and ' + (r.lla ? agoT(r.lla) : 'today') + ', by its known fossils'], ['Belongs to', [r.cll, r.odl, r.fml].filter(y => y && !/^NO_/.test(y)).map(esc).join(' › ')], ['Found', num(r.noc || 0) + ' times in the Paleobiology Database']])}
      ${links([x.w && [gk(x.w.replace(/ /g, '_')), 'Grokipedia'], ['https://paleobiodb.org/classic/basicTaxonInfo?taxon_no=' + String(r.oid).replace(/\D/g, ''), 'Paleobiology Database']])}${txt ? '<p class="note">Text from Wikipedia, CC BY-SA.</p>' : ''}`;
  }

  /* a few for the panel in Universe */
  let topP = null;
  const top = () => topP || (topP = inat('taxa?rank=species&is_active=true&locale=en&order=desc&order_by=observations_count&per_page=20&taxon_id=' + ALL).then(j => j.results.map(living).filter(x => x.pic).slice(0, 6)).catch(() => { topP = null; return []; }));
  return {show, top};
})();
