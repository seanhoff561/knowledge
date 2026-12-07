/* Quest: quizzes you take on the real thing. On the globe: type where something is, one level up
   (a city's country, a country's continent, an event's time and modern country), then tap the spot.
   On 3D models (models.js): type the system or stage, then tap the part.
   Places come from the same data as Explore; events from the timeline (data/time.json);
   US states from data/geo/states.json (tools/build_states.py). Scores are kept through KStore,
   and also count for the matching deck in Learn. Every question gets a due date from Learn's scheduler. */
window.Quest = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const gk = t => 'https://grokipedia.com/page/' + encodeURIComponent(String(t).replace(/ /g, '_'));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const j = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  const GOOD = '#7cc99a', BAD = '#e07a5f';
  const first = t => { const m = String(t || '').match(/^.*?[.!?](?=\s+[A-Z]|$)/); return m ? m[0] : t || ''; };

  /* ---------- what you can take ---------- */
  const LIST = [
    {id: 'continents', n: 'Continents and oceans', deck: 'geo-continents-oceans', d: 'Turn the globe and tap each one.'},
    {id: 'countries', n: 'Countries', deck: 'world-continents', d: 'Type the continent, then tap the country.', levels: true},
    {id: 'capitals', n: 'Capital cities', deck: 'world-capitals', d: 'Type the country, then tap where its capital is.', levels: true},
    {id: 'cities', n: 'Major cities', deck: 'world-cities', d: 'Type the country, then tap the city.', levels: true},
    {id: 'landmarks', n: 'Famous landmarks', deck: 'world-landmarks', d: 'Type the country, then tap where the landmark stands.', levels: true},
    {id: 'states', n: 'US states and their capitals', deck: 'geo-us-states', d: 'Tap the state. For a capital, type its state, then tap the city.'},
    {id: 'seas', n: 'Seas, gulfs and straits', deck: null, d: 'Type the ocean it belongs to, then tap it.'},
    {id: 'history', n: 'Where history happened', deck: 'timeline-dates', d: 'Type the time period and the modern country, then tap the place.'},
    {id: 'deeptime', n: 'Deep time: fossils and rocks', deck: 'timeline-deep', d: 'Type the geological period and the modern country, then tap the site.'}
  ];
  const all = () => LIST.concat(window.Models ? Models.list : []);
  const get = id => all().find(x => x.id === id);
  const forDeck = id => all().find(x => x.deck === id);
  const best = () => KStore.get('quiz3d', {});

  /* ---------- matching what you type ---------- */
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\bst\b/g, 'saint').replace(/^\s*the\s+/, '').replace(/\s+/g, ' ').trim();
  function dist(a, b) {
    let p = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const q = [i]; for (let k = 1; k <= b.length; k++) q[k] = Math.min(p[k] + 1, q[k - 1] + 1, p[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1)); p = q; }
    return p[b.length];
  }
  /* right if it names one of ok; small spelling mistakes pass, unless they spell another possible answer */
  function same(v, ok, others) {
    v = norm(v); if (!v) return false;
    const O = ok.map(norm).filter(Boolean); if (O.includes(v)) return true;
    if ((others || []).some(o => norm(o) === v)) return false;
    return O.some(o => dist(v, o) <= (o.length >= 9 ? 2 : o.length >= 5 ? 1 : 0));
  }

  /* ---------- places ---------- */
  const NAME = {CHN: 'China', NLD: 'Netherlands', BHS: 'Bahamas', GMB: 'Gambia'};
  const ALSO = {USA: ['USA', 'US', 'America', 'United States of America'], GBR: ['UK', 'Britain', 'Great Britain', 'England', 'Scotland', 'Wales', 'Northern Ireland'], COD: ['DR Congo', 'DRC', 'Congo Kinshasa', 'Congo'], COG: ['Congo', 'Congo Brazzaville'],
    CIV: ["Cote d'Ivoire"], CZE: ['Czechia'], ARE: ['UAE', 'Emirates'], MMR: ['Burma', 'Myanmar'], TUR: ['Turkey', 'Turkiye'], SWZ: ['Swaziland', 'Eswatini'], TLS: ['East Timor', 'Timor-Leste'], CHN: ['PRC'],
    NLD: ['Holland'], BIH: ['Bosnia'], MKD: ['Macedonia'], TTO: ['Trinidad'], KOR: ['Korea', 'Republic of Korea'], RUS: ['Russian Federation'], CAF: ['CAR'], PSE: ['State of Palestine', 'Palestine', 'West Bank', 'Gaza'], TWN: ['Republic of China', 'Taiwan'], IRL: ['Republic of Ireland'], GRL: ['Denmark']};
  const CONT = {Africa: {ll: [18, 3], k: 1.35}, Antarctica: {ll: [0, -86], k: 1.6}, Asia: {ll: [85, 36], k: 1.25}, Europe: {ll: [14, 53], k: 2.5}, 'North America': {ll: [-94, 42], k: 1.3}, 'South America': {ll: [-60, -22], k: 1.5}, Oceania: {ll: [148, -24], k: 1.6}};
  const CALSO = {Oceania: ['Australia', 'Australasia', 'Australia and Oceania'], 'North America': ['Central America', 'Caribbean'], 'South America': ['Latin America']};
  const XCONT = {GEO: ['Asia', 'Europe'], AZE: ['Asia', 'Europe'], ARM: ['Asia', 'Europe'], CYP: ['Europe', 'Asia'], Q23681: ['Europe', 'Asia'], EGY: ['Africa', 'Asia'], IDN: ['Asia', 'Oceania'], TLS: ['Asia', 'Oceania'], ATA: ['Antarctica'], ATF: ['Antarctica'], KAZ: ['Asia', 'Europe'], TUR: ['Asia', 'Europe']};
  const OCEANS = {'Pacific Ocean': [-165, 0], 'Atlantic Ocean': [-35, 12], 'Indian Ocean': [78, -22], 'Arctic Ocean': [0, 84], 'Southern Ocean': [0, -66]};
  const OFACT = {'Pacific Ocean': 'The largest: it covers about a third of the planet, more than all the land together.', 'Atlantic Ocean': 'It opened when the Americas split from Europe and Africa, and still widens by a few centimetres a year.', 'Indian Ocean': 'Its monsoon winds reverse twice a year, which made it one of the first great trade routes by sea.', 'Arctic Ocean': 'The smallest and shallowest ocean, mostly covered by ice that is shrinking as the climate warms.', 'Southern Ocean': 'It circles Antarctica with no land in the way, driving the strongest current on Earth.'};
  // name, circles that cover it [lon, lat, km], the ocean(s) it counts as part of, a fact
  const SEAS = [
    ['Mediterranean Sea', [[4, 39.5, 480], [18, 35, 560], [30, 33.8, 420], [-2, 36, 190], [19, 38, 260]], ['Atlantic'], 'Almost enclosed by Europe, Africa and Asia, it carried the trade of Egypt, Greece, Carthage and Rome.'],
    ['Caribbean Sea', [[-75, 15, 650], [-82, 17, 380], [-66, 14.5, 400]], ['Atlantic'], 'Its sugar islands were at the centre of the Atlantic slave trade.'],
    ['Red Sea', [[38, 20.5, 340], [35.5, 25.5, 280], [41.5, 15.5, 240]], ['Indian'], 'It is widening as the African and Arabian plates move apart, and leads to the Suez Canal.'],
    ['Black Sea', [[34, 43.2, 480]], ['Atlantic'], 'It drains through the Bosporus, at Istanbul, towards the Mediterranean.'],
    ['Baltic Sea', [[19, 57, 280], [20, 60.5, 220], [17, 55.5, 150], [20, 63, 220]], ['Atlantic'], 'So many rivers feed it that it is only slightly salty.'],
    ['North Sea', [[3, 56, 380]], ['Atlantic'], 'Part of it was dry land: people lived on Doggerland until the seas rose after the last Ice Age.'],
    ['Gulf of Mexico', [[-90, 25, 680]], ['Atlantic'], 'The US government has called it the Gulf of America since 2025.'],
    ['Persian Gulf', [[51.5, 27, 360]], ['Indian'], 'Some of the largest oil and gas fields on Earth lie under and around it.'],
    ['Arabian Sea', [[63, 16, 900]], ['Indian'], 'Its monsoon winds drove trade between Africa, Arabia and India for 2,000 years.'],
    ['Bay of Bengal', [[88, 14, 780]], ['Indian'], 'The largest bay in the world.'],
    ['South China Sea', [[114, 13, 850]], ['Pacific'], 'One of the busiest shipping routes, claimed in part by China and several neighbours.'],
    ['Sea of Japan', [[135, 40, 520]], ['Pacific'], 'Koreans call it the East Sea.'],
    ['Bering Sea', [[-178, 58, 750]], ['Pacific'], 'In the last Ice Age part of it was land, and people crossed there into the Americas.'],
    ['Coral Sea', [[155, -17, 850]], ['Pacific'], 'Home of the Great Barrier Reef.'],
    ['Tasman Sea', [[160, -38, 880]], ['Pacific'], 'Named after Abel Tasman, who crossed it in 1642.'],
    ['Hudson Bay', [[-85, 60, 520]], ['Arctic', 'Atlantic'], 'Henry Hudson’s crew set him adrift here in 1611.'],
    ['Barents Sea', [[38, 74, 620]], ['Arctic'], 'Warm Atlantic water keeps much of it free of ice.'],
    ['English Channel', [[-2, 50, 240]], ['Atlantic'], 'The Channel Tunnel runs under its narrow eastern end.'],
    ['Gulf of Guinea', [[3, 2, 680]], ['Atlantic'], 'The Equator meets the Prime Meridian here, at 0°, 0°.'],
    ['Strait of Gibraltar', [[-5.6, 35.95, 130]], ['Atlantic'], 'About 14 km wide, with Spain on one side and Morocco on the other.'],
    ['Strait of Hormuz', [[56.4, 26.5, 160]], ['Indian'], 'The only way out of the Persian Gulf by sea.'],
    ['Strait of Malacca', [[100.3, 4, 360]], ['Indian', 'Pacific'], 'The short way by sea between India and China.'],
    ['Bering Strait', [[-169, 65.9, 210]], ['Pacific', 'Arctic'], 'About 82 km between Russia and Alaska.'],
    ['Bab-el-Mandeb', [[43.4, 12.6, 170]], ['Indian'], 'The southern gate of the Red Sea, between Yemen and Djibouti.'],
    ['Drake Passage', [[-64, -59, 560]], ['Southern', 'Atlantic', 'Pacific'], 'No land blocks the wind here, so the seas are some of the roughest on Earth.']];
  const line = (x, P) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[P.length - 1][1]; };
  function oceanAt([lo, la]) {
    if (la > 66) return 'Arctic Ocean';
    if (la < -60) return 'Southern Ocean';
    const west = la >= 0 ? line(la, [[0, -78], [8.5, -79], [11, -84.5], [15, -88], [18, -96], [30, -103], [66, -120]]) : -69;      // the Pacific side of the Americas
    if (lo < west) return 'Pacific Ocean';
    if (lo < 20 || (la > 30.5 && lo < 43)) return 'Atlantic Ocean';
    const east = la > 0 ? line(la, [[0, 103.5], [6, 100], [30, 98]]) : line(-la, [[0, 104], [6, 105.5], [8.5, 125], [11, 142], [60, 147]]);
    return lo < east ? 'Indian Ocean' : 'Pacific Ocean';
  }
  let G = null, gp = null;
  function geo() {
    return gp || (gp = Promise.all([Current.data(), j('data/places.json'), j('data/time.json')]).then(([d, p, t]) => {
      if (!d.GEO.length) { gp = null; throw new Error('no map data'); }
      G = {C: d.C.c, GEO: d.GEO, P: (p && p.c) || {}, by: {}};
      d.GEO.forEach(f => G.by[f.id] = f);
      G.pins = pins(t ? t.stops : []);
      return G;
    }));
  }
  const info = iso => G.C[iso] || {};
  const cn = iso => iso === 'ATA' ? 'Antarctica' : NAME[iso] || info(iso).n || iso;
  const the = iso => (/^(Republic|Democratic|United|Central African|Dominican Rep|Czech Rep|Netherlands|Bahamas|Gambia|Philippines|Solomon|Falkland)/.test(cn(iso)) ? 'the ' : '') + cn(iso);
  const conts = iso => XCONT[iso] || [...new Set((info(iso).cont || []).map(c => /Oceania/.test(c) ? 'Oceania' : c))];
  const contAt = (iso, ll) => iso === 'RUS' ? (ll[0] > 0 && ll[0] < 60 ? 'Europe' : 'Asia') : iso === 'FRA' && ll[0] < -30 ? 'South America' : iso === 'IDN' && ll[0] > 130.5 ? 'Oceania' : iso === 'USA' && ll[0] < -150 && ll[1] < 30 ? 'Oceania' : iso === 'TUR' && ll[0] < 29 && ll[1] > 40.2 ? 'Europe' : iso === 'EGY' && ll[0] > 32.6 ? 'Asia' : conts(iso)[0];
  const countries = () => G.GEO.map(f => f.id).filter(i => i !== 'ATA' && i !== 'ATF');
  const named = () => countries().filter(i => !/^Q/.test(i));
  const names = () => countries().map(cn).sort();
  const mid = iso => G.by[iso].fc || G.by[iso].c;
  function isoAt(ll) { for (const f of G.GEO) { const [[a, b], [c, d]] = f.b; if (ll[1] < b - .1 || ll[1] > d + .1 || (c >= a && (ll[0] < a - .1 || ll[0] > c + .1))) continue; if (d3.geoContains(f, ll)) return f.id; } return null; }
  /* the country a point is in, or the nearest one for a point on the coast */
  function isoNear(ll) { let i = isoAt(ll); for (const r of [.25, .6]) for (let a = 0; a < 8 && !i; a++) i = isoAt([ll[0] + r * Math.cos(a * Math.PI / 4), ll[1] + r * Math.sin(a * Math.PI / 4)]); return i; }
  const km = (a, b) => d3.geoDistance([a[0], a[1]], [b[0], b[1]]) * 6371;
  const span = iso => { const f = G.by[iso], [[x0, y0], [x1, y1]] = f.fb || f.b; return Math.max(60, x1 < x0 ? 5000 : Math.max(km([x0, y0], [x1, y1]), km([x0, y1], [x1, y0]))); };

  /* ---------- time ---------- */
  // name, first year, last year (BCE negative), other names
  const PER = [['Stone Age', -3.4e6, -3000], ['Paleolithic', -3.4e6, -9500, 'Palaeolithic', 'Old Stone Age', 'Early Stone Age'], ['Ice Age', -2.6e6, -9700, 'Pleistocene', 'Last Ice Age'], ['Neolithic', -10500, -3000, 'New Stone Age', 'Agricultural Revolution'], ['Copper Age', -5500, -3000, 'Chalcolithic'],
    ['Bronze Age', -3300, -1000], ['Iron Age', -1200, 100], ['Ancient times', -3500, 500, 'Ancient', 'Antiquity', 'Ancient history', 'Ancient world', 'Ancient era', 'Ancient period', 'Ancient Egypt'], ['Classical antiquity', -800, 500, 'Classical', 'Classical period', 'Classical era', 'Ancient Greece', 'Ancient Greek times'], ['Roman Empire', -30, 476, 'Roman times', 'Ancient Rome', 'Roman era', 'Roman period'],
    ['Middle Ages', 476, 1500, 'Medieval', 'Medieval times', 'Medieval period', 'Medieval era'], ['Early Middle Ages', 476, 1000, 'Dark Ages'], ['Viking Age', 793, 1066], ['Islamic Golden Age', 750, 1258], ['High Middle Ages', 1000, 1300], ['Late Middle Ages', 1300, 1500], ['Renaissance', 1350, 1620], ['Age of Discovery', 1415, 1650, 'Age of Exploration'], ['Reformation', 1517, 1648],
    ['Scientific Revolution', 1543, 1700], ['Early modern period', 1450, 1800, 'Early modern', 'Early modern era'], ['Enlightenment', 1685, 1815, 'Age of Enlightenment', 'Age of Reason'], ['Age of Revolutions', 1765, 1850, 'Age of Revolution'], ['Industrial Revolution', 1760, 1900, 'Industrial Age', 'Industrial era'], ['Victorian era', 1837, 1901, 'Victorian', 'Victorian times'],
    ['World War I', 1914, 1918, 'WWI', 'WW1', 'First World War', 'World War 1', 'World War One'], ['Interwar period', 1918, 1939, 'Interwar', 'Roaring Twenties'], ['Great Depression', 1929, 1939], ['World War II', 1939, 1945, 'WWII', 'WW2', 'Second World War', 'World War 2', 'World War Two'], ['Cold War', 1945, 1991], ['Modern times', 1800, 2040, 'Modern', 'Modern era', 'Modern period', 'Modern day'], ['Information Age', 1970, 2040, 'Digital Age', 'Internet age', 'Computer age']];
  const MA = (n, a, b, ...x) => [n, -a * 1e6, -b * 1e6, ...x];
  const ROCK = [MA('Hadean', 4600, 4000), MA('Archean', 4000, 2500, 'Archaean'), MA('Proterozoic', 2500, 539), MA('Precambrian', 4600, 539), MA('Ediacaran', 635, 539), MA('Cambrian', 539, 485), MA('Ordovician', 485, 443), MA('Silurian', 444, 419), MA('Devonian', 419, 359), MA('Carboniferous', 359, 299, 'Mississippian', 'Pennsylvanian'), MA('Permian', 299, 251.9), MA('Triassic', 252, 201), MA('Jurassic', 201.5, 145), MA('Cretaceous', 145, 66),
    MA('Paleocene', 66, 56), MA('Eocene', 56, 33.9), MA('Oligocene', 33.9, 23), MA('Miocene', 23, 5.3), MA('Pliocene', 5.4, 2.6), MA('Pleistocene', 2.6, .0117), MA('Paleogene', 66, 23, 'Palaeogene'), MA('Neogene', 23, 2.6), MA('Paleozoic', 539, 252, 'Palaeozoic'), MA('Mesozoic', 252, 66, 'Age of dinosaurs'), MA('Cenozoic', 66, 0, 'Age of mammals')];
  /* what was typed, as a span of years (BCE negative), or null if it is not a time */
  function when(t, table) {
    const v = norm(t); if (!v) return null;
    const N = table.map(p => [p[0], ...p.slice(3)]), bare = v.replace(/ (period|era|epoch|eon|age)$/, '');
    let i = N.findIndex(n => n.some(x => norm(x) === v || norm(x) === bare));
    if (i < 0 && !/\d/.test(v)) i = N.findIndex(n => same(v, n));
    if (i >= 0) return [table[i][1], table[i][2]];
    const s = String(t).toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').replace(/[–—]/g, '-'), bc = /\bb\.?\s?c/.test(s) || /\d\s?bc/.test(s), num = s.match(/\d+(\.\d+)?/g);
    if (!num) return null;
    const a = +num[0], mul = /billion|bya|\d\s?ga\b/.test(s) ? 1e9 : /million|mya|\d\s?ma\b/.test(s) ? 1e6 : /thousand|kya|\d\s?ka\b/.test(s) ? 1e3 : 1;
    if (mul > 1 || /ago|\bbp\b/.test(s)) { const b = num[1] ? +num[1] : a; return [-Math.max(a, b) * mul + 2000, -Math.min(a, b) * mul + 2000]; }
    if (/cent|\dth c\b/.test(s) && a < 100) return bc ? [-a * 100, -(a - 1) * 100] : [(a - 1) * 100, a * 100];
    if (/millen/.test(s)) return bc ? [-a * 1000, -(a - 1) * 1000] : [(a - 1) * 1000, a * 1000];
    if (/\d0'?s\b/.test(s)) { const w = a % 100 === 0 ? 99 : 9; return bc ? [-a - w, -a] : [a, a + w]; }
    if (num[1]) return bc ? [-Math.max(a, +num[1]), -Math.min(a, +num[1])] : [a, +num[1]];
    return bc ? [-a, -a] : [a, a];
  }
  const slack = y => y >= 1900 ? 5 : y >= 1500 ? 20 : y >= 500 ? 60 : y >= -1000 ? 150 : y >= -4000 ? 400 : y >= -4e6 ? Math.abs(y) * .2 : Math.abs(y) * .04;
  function showY(y) {
    const ago = 2000 - y;
    if (y >= 1) return String(y); if (y > -10000) return -y + ' BCE';
    return 'about ' + (ago >= 1e9 ? +(ago / 1e9).toFixed(2) + ' billion' : ago >= 1e6 ? +(ago / 1e6).toFixed(1) + ' million' : (Math.round(ago / 1000) * 1000).toLocaleString()) + ' years ago';
  }
  const perOf = (y, table) => table.filter(p => p[1] <= y && y <= p[2]).sort((a, b) => (a[2] - a[1]) - (b[2] - b[1]))[0];
  function pins(stops) {
    const out = [];
    stops.forEach(s => {
      if (s.ahead != null || s.pre || (s.yr == null && s.ago == null) || s.v !== 'earth') return;
      const y = s.yr != null ? s.yr : 2000 - s.ago; if (y > 2026) return;
      (s.pins || []).forEach(p => { if (p.ll) out.push({s, p, y, deep: s.id.startsWith('t-e-')}); });
    });
    return out;
  }
  const pinIso = x => x.iso !== undefined ? x.iso : (x.iso = isoNear(x.p.ll));

  /* ---------- the globe ---------- */
  function Globe(host, onTap) {
    host.innerHTML = `<canvas class="qgl"></canvas><canvas class="qov" aria-label="Globe. Drag to turn, scroll or pinch to zoom, tap to answer."></canvas><div class="qzm"><button data-z="1.6" aria-label="Zoom in">+</button><button data-z="0.625" aria-label="Zoom out">−</button></div>`;
    const [glc, ov] = host.querySelectorAll('canvas'), ctx = ov.getContext('2d');
    const proj = d3.geoOrthographic().clipAngle(90).precision(.3), path = d3.geoPath(proj, ctx);
    let W = 0, H = 0, DPR = 1, rot = [-10, -20], k = 1, fly = null, raf = 0, hov = null, dead = false, gl = null;
    const blank = () => ({layer: G.GEO, keep: null, col: {}, dots: [], rings: [], hover: true});
    const v = blank();
    try { gl = Current.earth(glc, () => kick()); } catch (e) { console.warn(e); }
    const R = () => Math.min(W, H) * .46 * k;
    const sees = ll => d3.geoDistance(ll, [-rot[0], -rot[1]]) < Math.PI / 2 - .01;
    const box = f => f.b || (f.b = d3.geoBounds(f));
    function kick() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0; if (!host.isConnected) return free();
      if (fly) { const t = Math.max(0, Math.min(1, (now - fly.t0) / fly.ms)), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, ll = fly.i(e); rot = [-ll[0], -ll[1]]; k = fly.k0 * Math.pow(fly.k1 / fly.k0, e); if (t >= 1) fly = null; }
      draw(); if (fly) kick();
    }
    function tag(x, y, t, col) {
      ctx.font = '600 13px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(t).width, lx = Math.max(4, Math.min(W - w - 4, x + 10 + w > W ? x - 10 - w : x + 10));
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(t, lx, y); ctx.fillStyle = col || '#fff'; ctx.fillText(t, lx, y);
    }
    function draw() {
      if (!W) return;
      proj.translate([W / 2, H / 2]).scale(R()).rotate([rot[0], rot[1], 0]);
      if (gl) gl.draw(W / 2, H / 2, R(), rot, 0, H, DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
      if (!gl) { ctx.beginPath(); path({type: 'Sphere'}); ctx.fillStyle = '#16202c'; ctx.fill(); }
      for (const f of v.layer) {
        const c = v.col[f.id], out = v.keep && !v.keep.has(f.id), h = hov === f.id && !out && !c;
        if (!c && !out && !h && gl) continue;
        ctx.beginPath(); path(f);
        if (!gl) { ctx.fillStyle = '#3d3f43'; ctx.fill(); }
        if (out) { ctx.fillStyle = 'rgba(8,9,12,.62)'; ctx.fill(); }
        if (h) { ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fill(); }
        if (c) { ctx.globalAlpha = .6; ctx.fillStyle = c; ctx.fill(); ctx.globalAlpha = 1; }
      }
      ctx.beginPath(); for (const f of v.layer) path(f); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = .7; ctx.stroke();
      for (const r of v.rings) { ctx.beginPath(); path(d3.geoCircle().center([r[0], r[1]]).radius(r[2] / 111.2)()); ctx.globalAlpha = .28; ctx.fillStyle = GOOD; ctx.fill(); ctx.globalAlpha = 1; }
      for (const d of v.dots) {
        if (!sees(d.ll)) continue;
        const [x, y] = proj(d.ll);
        ctx.beginPath(); ctx.arc(x, y, d.r || 7, 0, 7); ctx.fillStyle = d.c || '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#111'; ctx.stroke();
      }
      for (const d of v.dots) if (d.n && sees(d.ll)) { const [x, y] = proj(d.ll); tag(x, y, d.n, d.c); }
    }
    function at(e) {
      const r = ov.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, touch = e.pointerType === 'touch';
      let dot = null, bd = touch ? 26 : 16;
      v.dots.forEach(d => { if (d.id == null || !sees(d.ll)) return; const [a, b] = proj(d.ll), q = Math.hypot(a - x, b - y); if (q < bd) { bd = q; dot = d; } });
      if (Math.hypot(x - W / 2, y - H / 2) > R()) return null;
      const ll = proj.invert([x, y]); if (!ll) return null;
      let id = null;
      for (const f of v.layer) { const [[a, b], [c, d]] = box(f); if (ll[1] < b - .1 || ll[1] > d + .1 || (c >= a && (ll[0] < a - .1 || ll[0] > c + .1))) continue; if (d3.geoContains(f, ll)) { id = f.id; break; } }
      return {ll, id, dot, near: (p, px) => sees(p) && Math.hypot(proj(p)[0] - x, proj(p)[1] - y) <= px * (touch ? 1.5 : 1)};
    }
    const pts = new Map(); let moved = 0, pinch = null;
    const zoom = z => Math.max(.7, Math.min(60, z));
    ov.addEventListener('pointerdown', e => { try { ov.setPointerCapture(e.pointerId); } catch (er) {} pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; fly = null; if (pts.size === 2) { moved = 99; const [a, b] = [...pts.values()]; pinch = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), k}; } });
    ov.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) {
        if (e.pointerType !== 'mouse') return;
        const h = at(e), id = h && v.hover && (!v.keep || v.keep.has(h.id)) ? h.id : null;
        ov.style.cursor = h && (h.dot || id) ? 'pointer' : 'grab'; if (id !== hov) { hov = id; kick(); } return;
      }
      const [px, py] = pts.get(e.pointerId), dx = e.clientX - px, dy = e.clientY - py;
      pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; k = zoom(pinch.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d); kick(); return; }
      if (moved > 5) { const s = 57.3 / R(); rot = [rot[0] + dx * s, Math.max(-89, Math.min(89, rot[1] - dy * s))]; kick(); }
    });
    ov.addEventListener('pointerup', e => { const was = pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (was && moved <= 5) { const h = at(e); if (h) onTap(h); } });
    ov.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = null; });
    ov.addEventListener('pointerleave', () => { if (hov) { hov = null; kick(); } });
    ov.addEventListener('wheel', e => { e.preventDefault(); fly = null; k = zoom(k * Math.pow(.998, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY)); kick(); }, {passive: false});
    host.querySelector('.qzm').addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (b) go(fly ? fly.i(1) : [-rot[0], -rot[1]], (fly ? fly.k1 : k) * +b.dataset.z, 260); });
    function size() {
      if (!host.isConnected) return free();
      const r = host.getBoundingClientRect(); if (!r.width) return; W = r.width; H = r.height; DPR = Math.min(2, devicePixelRatio || 1);
      for (const c of [glc, ov]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); } draw(); kick();
    }
    const ro = new ResizeObserver(size); ro.observe(host);
    function go(ll, z, ms) { fly = {i: d3.geoInterpolate([-rot[0], -rot[1]], ll), k0: k, k1: zoom(z), t0: performance.now(), ms: ms || 1100}; kick(); }
    function free() { if (dead) return; dead = true; ro.disconnect(); if (gl) gl.free(); }
    size();
    return {v, go, kick, free, clear() { Object.assign(v, blank()); hov = null; if (k > 3) go([-rot[0], -rot[1]], 1.2, 600); kick(); },
      px: ll => sees(ll) ? proj(ll) : null,
      /* show a whole feature; a smaller pad leaves more of its surroundings in view */
      fit(f, pad) { const [[x0, y0], [x1, y1]] = f.fb || box(f), c = f.fc || f.c || (f.c = d3.geoCentroid(f)); let s = Math.max(d3.geoDistance([x0, y0], [x1, y1]), d3.geoDistance([x0, y1], [x1, y0])); if (x1 < x0) s = Math.max(s, 1.2); go(c, Math.max(1, Math.min(34, (pad || 1.55) / Math.max(s, .03)))); }};
  }

  /* ---------- questions on the globe ----------
     A question has steps. type: {ask, list, ans, test(text) → true or a hint, then(globe, text)}.
     tap: {ask, ans, setup(globe), test(hit) → true or what you tapped instead, show(globe, hit, ok)}. */
  const contNames = Object.keys(CONT);
  function contStep(iso) {
    const ok = conts(iso);
    return {t: 'type', label: 'Continent', ask: `Which continent is ${the(iso)} in?`, list: contNames, ans: ok.join(' or '), test: x => same(x, ok.concat(ok.flatMap(c => CALSO[c] || [])), contNames),
      then: (g, x) => { const c = ok.find(o => same(x || '', [o].concat(CALSO[o] || []), contNames)) || ok[0]; g.v.keep = new Set(countries().filter(i => conts(i).includes(c))); g.go(CONT[c].ll, CONT[c].k); }};
  }
  const tapCountry = iso => ({t: 'tap', label: 'Country', ask: `Now tap ${the(iso)}.`, ans: cn(iso),
    test: h => h.id === iso || (span(iso) < 450 && h.near(mid(iso), 14)) || (h.id ? 'That is ' + the(h.id) + '.' : 'That is the sea.'),
    show: (g, h, ok) => { if (!ok && h && h.id) g.v.col[h.id] = BAD; g.v.col[iso] = GOOD; g.v.dots = [{ll: mid(iso), n: cn(iso), r: 3, c: GOOD}]; if (!ok) g.fit(G.by[iso], .6); }});
  const countryStep = (iso, ask, label) => ({t: 'type', label: label || 'Country', ask, list: names(), ans: cn(iso), test: x => same(x, [cn(iso), info(iso).n].concat(ALSO[iso] || []), names()),
    then: g => { g.v.keep = new Set([iso]); g.fit(G.by[iso]); }});
  /* tap a spot: one of several unnamed dots when the country has other places to tell it from, or anywhere near enough */
  function spotStep(iso, ll, name, others, verb) {
    const sp = span(iso), dots = [];
    shuffle(others).sort((a, b) => (b.w || 0) - (a.w || 0)).forEach(o => { if (dots.length < 5 && o.n !== name && [ll, ...dots.map(d => d.ll)].every(q => km(q, o.ll) > sp * .09)) dots.push(o); });
    const pick = dots.length >= 2, tol = Math.max(25, sp * .13);
    return {t: 'tap', label: 'Place', ask: pick ? `Which dot is ${verb || name}?` : `Tap where ${verb || name} is.`, ans: name,
      setup: g => { g.v.hover = false; if (pick) g.v.dots = shuffle([{ll, id: 'x', o: name}, ...dots.map((d, i) => ({ll: d.ll, id: i, o: d.n}))]); },
      ready: h => !pick || !!h.dot,
      test: h => pick ? h.dot.id === 'x' || `That is ${h.dot.o}.` : km(h.ll, ll) <= tol || `That is about ${Math.round(km(h.ll, ll) / 10) * 10} km away.`,
      show: (g, h, ok) => { g.v.dots = (pick ? g.v.dots.filter(d => d.id !== 'x').map(d => ({ll: d.ll, n: d.o, r: 4, c: h && h.dot && h.dot.id === d.id ? BAD : '#b9bcc2'})) : h && !ok ? [{ll: h.ll, r: 5, c: BAD}] : []).concat([{ll, n: name, r: 7, c: GOOD}]); }};
  }
  const cityDots = iso => ((G.P[iso] || {}).cities || []).map(c => ({n: c[0], ll: [c[1], c[2]], w: c[3] || 0}));
  const siteDots = iso => ((G.P[iso] || {}).sites || []).map(s => ({n: s[0], ll: [s[1], s[2]], w: 0}));
  const ppl = n => (n >= 1e9 ? +(n / 1e9).toFixed(2) + ' billion' : n >= 1e6 ? +(n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' million' : Math.round(n).toLocaleString()) + ' people';
  const facts = iso => { const c = info(iso); return [c.cap && c.cap[0] ? 'Capital ' + c.cap[0] : '', c.pop ? ppl(c.pop) : ''].filter(Boolean).join(' · '); };
  /* what else connects to this place: moments from the timeline in the same country */
  function here(iso, not) {
    const L = shuffle(G.pins.filter(x => x.p !== not && pinIso(x) === iso)).slice(0, 3).sort((a, b) => a.y - b.y);
    return (L.length ? `<div class="q3c"><h4>Also in ${esc(cn(iso))}</h4>${L.map(x => `<p><b>${esc(x.p.n)}</b> ${esc(x.p.d)} <small>${esc(x.s.n)}, ${esc(showY(x.y))}</small></p>`).join('')}</div>` : '') +
      `<div class="lx"><button class="ic" data-go="${iso}">Open ${esc(cn(iso))} on the world map</button></div>`;
  }
  const popOf = i => info(i).pop || 0;
  const topPop = n => named().sort((a, b) => popOf(b) - popOf(a)).slice(0, n);
  const isoByName = () => { const m = {}; countries().forEach(i => { m[info(i).n] = i; }); return m; };
  const deck = id => j('data/learn/decks/' + id + '.json').then(d => d ? d.cards : []);

  const MAKE = {
    continents: () => geo().then(() => contNames.map(c => ({q: c === 'Oceania' ? 'Australia and Oceania' : c, steps: [{t: 'tap', label: 'Continent', ask: 'Turn the globe and tap this continent.', ans: c,
      setup: g => { g.v.hover = false; },
      test: h => h.id ? contAt(h.id, h.ll) === c || (conts(h.id).length > 1 && h.id !== 'RUS' && conts(h.id).includes(c)) || `That is ${contAt(h.id, h.ll)}.` : `That is the ${oceanAt(h.ll)}.`,
      show: (g, h, ok) => { countries().concat(['ATA']).forEach(i => { if (conts(i)[0] === c || (i === 'RUS' && c === 'Asia')) g.v.col[i] = GOOD; }); g.v.dots = [{ll: CONT[c].ll, n: c, r: 3}]; if (!ok) g.go(CONT[c].ll, 1); }}],
      after: () => { const L = countries().filter(i => conts(i)[0] === c); return c === 'Antarctica' ? '<p>No country owns it: a treaty keeps it for peace and science.</p>' : `<p>The countries here with the most people: ${esc(L.sort((a, b) => popOf(b) - popOf(a)).slice(0, 3).map(cn).join(', '))}.</p>`; }}))
      .concat(Object.entries(OCEANS).map(([o, ll]) => ({q: o, steps: [{t: 'tap', label: 'Ocean', ask: 'Turn the globe and tap this ocean.', ans: o,
        setup: g => { g.v.hover = false; },
        test: h => { if (h.id) return 'That is land: ' + the(h.id) + '.'; const x = oceanAt(h.ll); return x === o || (o === 'Southern Ocean' && h.ll[1] < -52) || (o === 'Arctic Ocean' && h.ll[1] > 63) || `That is the ${x}.`; },
        show: (g, h, ok) => { g.v.dots = [{ll, n: o, r: 4, c: GOOD}]; if (!ok) g.go(ll, 1); }}],
        after: () => `<p>${OFACT[o]}</p>`})))),

    countries: lv => geo().then(() => (lv === 'big' ? topPop(60) : named()).map(iso => ({q: cn(iso), iso2: info(iso).iso2, card: {f: `Which continent is ${cn(iso)} in?`, b: conts(iso).join(' and ') + '\n\n' + first(info(iso).x)},
      steps: [contStep(iso), tapCountry(iso)], after: () => `<p>${esc(first(info(iso).x))}</p><p class="note">${esc(facts(iso))}</p>` + here(iso)}))),

    capitals: lv => Promise.all([geo(), deck('world-capitals')]).then(([, cards]) => { const by = isoByName(), big = new Set(topPop(60)); return cards.map(c => {
      const m = c.q.match(/^What is the capital of (.*)\?$/), iso = m && by[m[1]], ct = iso && ((G.P[iso] || {}).cities || []).find(x => norm(x[0]) === norm(c.a));
      if (!ct || (lv === 'big' && !big.has(iso))) return null;
      return {q: c.a, c, steps: [countryStep(iso, `Which country is ${c.a} the capital of?`), spotStep(iso, [ct[1], ct[2]], c.a, cityDots(iso))], after: () => `<p>${esc(c.a)} is the capital of ${esc(the(iso))}. ${esc(first(c.x))}</p><p class="note">${esc(facts(iso))}</p>` + here(iso)};
    }).filter(Boolean); }),

    cities: lv => Promise.all([geo(), deck('world-cities')]).then(([, cards]) => { const by = isoByName(); return cards.map(c => {
      const m = c.q.match(/^Which country is (.*) in\?$/), iso = by[c.a], ct = m && iso && ((G.P[iso] || {}).cities || []).find(x => x[0] === m[1]);
      if (!ct || (lv === 'big' && (ct[3] || 0) < 2.5e6)) return null;
      return {q: ct[0], c, steps: [countryStep(iso, `Which country is ${ct[0]} in?`), spotStep(iso, [ct[1], ct[2]], ct[0], cityDots(iso))], after: () => `<p>${esc(ct[0])}, ${esc(cn(iso))}${ct[3] ? ': ' + ppl(ct[3]) : ''}.</p>` + here(iso)};
    }).filter(Boolean); }),

    landmarks: lv => Promise.all([geo(), deck('world-landmarks')]).then(([, cards]) => { const by = isoByName(), big = new Set(topPop(45)); return cards.map(c => {
      const m = c.q.match(/^Which country is (.*) in\?$/), iso = by[c.a], s = m && iso && ((G.P[iso] || {}).sites || []).find(x => x[0] === m[1]);
      if (!s || (lv === 'big' && !big.has(iso))) return null;
      return {q: s[0], c, img: s[5] ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(s[5])}?width=480` : c.img, steps: [countryStep(iso, `Which country is ${s[0]} in?`), spotStep(iso, [s[1], s[2]], s[0], siteDots(iso).concat(cityDots(iso).slice(0, 3)))], after: () => `<p>${esc(c.x || s[0] + ' is in ' + cn(iso) + '.')}</p>` + here(iso)};
    }).filter(Boolean); }),

    states: () => Promise.all([geo(), j('data/geo/states.json')]).then(([, S]) => {
      const F = S.features, nm = F.map(f => f.id), ctr = f => f.c || (f.c = d3.geoCentroid(f)), pre = g => { g.v.layer = F; g.go([-97, 39], 2.3); };
      const size = f => { const [[x0, y0], [x1, y1]] = d3.geoBounds(f); return f.id === 'Alaska' ? 3500 : f.id === 'Hawaii' ? 600 : km([x0, y0], [x1, y1]); };
      const tap = f => ({t: 'tap', label: 'State', ask: 'Tap this state.', ans: f.id, test: h => h.id === f.id || h.near(ctr(f), 9) || (h.id ? `That is ${h.id}.` : 'That is outside the 50 states.'),
        show: (g, h, ok) => { if (!ok && h && h.id) g.v.col[h.id] = BAD; g.v.col[f.id] = GOOD; g.v.dots = [{ll: ctr(f), n: f.id, r: 3, c: GOOD}]; if (!ok) g.fit(f, .5); }});
      const after = f => () => `<p>The capital of ${esc(f.id)} is ${esc(f.cap)}.</p>` + here('USA');
      return F.map(f => ({q: f.id, pre, card: {f: `What is the capital of ${f.id}?`, b: f.cap}, steps: [tap(f)], after: after(f)}))
        .concat(F.map(f => ({q: f.cap, pre, card: {f: `Which state is ${f.cap} the capital of?`, b: f.id}, steps: [
          {t: 'type', label: 'State', ask: `Which state is ${f.cap} the capital of?`, list: nm, ans: f.id, test: x => same(x, [f.id], nm), then: g => { g.v.keep = new Set([f.id]); g.fit(f, 1.2); }},
          {t: 'tap', label: 'City', ask: `Tap where ${f.cap} is in ${f.id}.`, ans: f.cap, setup: g => { g.v.hover = false; }, test: h => { const d = km(h.ll, f.ll); return d <= Math.max(25, size(f) * .17) || `That is about ${Math.round(d / 10) * 10} km away.`; },
            show: (g, h, ok) => { g.v.dots = (h && !ok ? [{ll: h.ll, r: 5, c: BAD}] : []).concat([{ll: f.ll, n: f.cap, c: GOOD}]); }}], after: after(f)})));
    }),

    seas: () => geo().then(() => { const on = Object.keys(OCEANS).map(o => o.replace(' Ocean', '')); return SEAS.map(([n, cs, oc, fact]) => ({q: n, card: {f: `Which ocean is the ${n} part of?`, b: oc[0] + ' Ocean\n\n' + fact}, steps: [
      {t: 'type', label: 'Ocean', ask: 'Which ocean is it part of, or next to?', list: on.map(o => o + ' Ocean'), ans: oc.map(o => o + ' Ocean').join(' or '), test: x => same(x.replace(/\s*ocean\s*$/i, ''), oc, on),
        then: g => g.go({Atlantic: [-30, 32], Indian: [68, 10], Pacific: [cs[0][0] < 0 ? -160 : 145, 12], Arctic: [0, 78], Southern: [-40, -66]}[oc[0]], 1.1)},
      {t: 'tap', label: 'Place', ask: `Now tap the ${n}.`, ans: n, setup: g => { g.v.hover = false; }, test: h => cs.some(c => km(h.ll, c) <= c[2]) && (!h.id || cs[0][2] < 400) || (h.id ? 'That is land: ' + the(h.id) + '.' : `That is about ${Math.round(Math.min(...cs.map(c => km(h.ll, c))) / 50) * 50} km away.`),
        show: (g, h, ok) => { g.v.rings = cs; g.v.dots = [{ll: [cs[0][0], cs[0][1]], n, r: 4, c: GOOD}].concat(h && !ok ? [{ll: h.ll, r: 5, c: BAD}] : []); if (!ok) g.go([cs[0][0], cs[0][1]], Math.min(8, 2000 / cs[0][2])); }}],
      after: () => `<p>${esc(fact)}</p>`})); }),

    history: () => events(false), deeptime: () => events(true)
  };
  function events(deep) {
    return geo().then(() => {
      const table = deep ? ROCK : PER, L = G.pins.filter(x => x.deep === deep);
      return L.map(x => {
        const iso = pinIso(x); if (!iso || iso === 'ATF') return null;
        const ant = iso === 'ATA', per = perOf(x.y, table), at = showY(x.y) + (per ? ` (${per[0]})` : '');
        const mates = L.filter(o => o !== x && pinIso(o) === iso).map(o => ({n: o.p.n, ll: o.p.ll, w: 1e9}));
        return {q: x.p.d, sub: 'Part of: ' + x.s.n, g: x.p.g, short: x.p.n, card: {f: `${x.s.n}\n${x.p.d}\nWhen, and where?`, b: `${x.p.n}, ${cn(iso)}

${x.s.n}: ${at}`}, steps: [
          {t: 'type', label: 'Time', ask: `When was this: ${x.s.n}? Type ${deep ? 'a geological period or a date' : 'a period, century or year'}.`, list: table.map(p => p[0]).concat(deep ? [] : ['21st century', '20th century', '19th century', '18th century']), ans: at,
            test: v => { const r = when(v, table), s = slack(x.y); return !r ? 'Type a period such as ' + (deep ? 'Jurassic, or a date such as 150 million years ago.' : 'Middle Ages, a century such as 15th century, or a year.') : (r[0] - s <= x.y && x.y <= r[1] + s) || (r[0] > x.y ? 'It was earlier than that.' : 'It was later than that.'); }, soft: v => !when(v, table)},
          ant ? null : countryStep(iso, 'Which country is this place in today?', 'Country today'),
          Object.assign(spotStep(iso, x.p.ll, x.p.n, mates.concat(cityDots(iso).slice(0, 5)), 'this place'), ant ? {setup: g => { g.v.hover = false; g.go([0, -88], 1.5); g.v.dots = [{ll: x.p.ll, id: 'x', o: x.p.n}]; }} : {})].filter(Boolean),
          after: () => {
            const twin = G.pins.filter(o => o.s === x.s && o !== x).slice(0, 3), near = G.pins.filter(o => o.s !== x.s && o.deep === deep && pinIso(o) && pinIso(o) !== iso).sort((a, b) => Math.abs(a.y - x.y) - Math.abs(b.y - x.y)).filter((o, i, a) => a.findIndex(z => z.s === o.s) === i).slice(0, 3);
            return `<p><b>${esc(x.p.n)}</b>, ${esc(cn(iso))}. ${esc(x.s.n)}: ${esc(at)}. ${esc(x.s.d || '')}</p>
              ${twin.length ? `<div class="q3c"><h4>The same story, elsewhere</h4>${twin.map(o => `<p>${esc(o.p.n)}: ${esc(o.p.d)}</p>`).join('')}</div>` : ''}
              ${near.length ? `<div class="q3c"><h4>Closest in time</h4>${near.map(o => `<p><b>${esc(showY(o.y))}</b> ${esc(o.s.n)} (${esc(cn(pinIso(o)))})</p>`).join('')}</div>` : ''}` + (ant ? '' : here(iso, x.p));
          }};
      }).filter(Boolean);
    });
  }
  /* where and when something was invented, as a closing question for a 3D model */
  function origin(o) {
    const iso = isoNear(o.ll), near = cityDots(iso).slice(0, 6);
    const s = slack(o.y);
    return {last: true, scene: 'globe', q: o.q, g: o.g, short: o.n, card: {f: o.q + ' When, and where?', b: `${o.y}, ${o.n}, ${cn(iso)}`}, steps: [
      {t: 'type', label: 'Time', ask: 'When? Type a period, century or year.', list: PER.map(p => p[0]).concat(['20th century', '19th century', '18th century']), ans: String(o.y), soft: v => !when(v, PER),
        test: v => { const r = when(v, PER); return !r ? 'Type a period, a century such as 19th century, or a year.' : (r[0] - s <= o.y && o.y <= r[1] + s) || (r[0] > o.y ? 'It was earlier than that.' : 'It was later than that.'); }},
      countryStep(iso, 'Which country is that place in today?', 'Country today'), spotStep(iso, o.ll, o.n, near, 'this place')],
      after: () => { const near2 = G.pins.filter(p => !p.deep && pinIso(p)).sort((a, b) => Math.abs(a.y - o.y) - Math.abs(b.y - o.y)).filter((p, i, a) => a.findIndex(z => z.s === p.s) === i).slice(0, 3);
        return `<p>${esc(o.d)}</p><div class="q3c"><h4>Closest in time</h4>${near2.map(p => `<p><b>${esc(showY(p.y))}</b> ${esc(p.s.n)} (${esc(cn(pinIso(p)))})</p>`).join('')}</div>` + here(iso); }};
  }

  /* ---------- taking a quiz ---------- */
  let Z = null;
  const drop = () => { if (Z && Z.scene) Z.scene.free(); Z = null; };
  function render(main, id) {
    drop();
    const m = get(id); if (!m) return home(main);
    const b = best()[id], lv = KStore.get('quiz3dLevel', 'big'), due = dueOf(id);
    main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a> / <a href="#learn/3d">On the globe and in 3D</a></div><h1>${esc(m.n)}</h1><p class="lede">${esc(m.d)}${b ? ` Your best is ${b.best}%.` : ''}</p>
      ${m.levels ? `<div class="chips" style="margin:0 0 14px"><button class="chip${lv === 'big' ? ' on' : ''}" data-lv="big">The best known</button><button class="chip${lv !== 'big' ? ' on' : ''}" data-lv="all">All of them</button></div>` : ''}
      <div class="btns" style="margin-top:0"><button class="btn" data-n="10">Start: 10 questions</button><button class="ic" data-n="25">25 questions</button>${due ? `<a class="ic gold" href="#learn/due/3d/${m.id}">Review the ${due} due</a>` : ''}${m.deck || m.rel ? `<a class="ic" href="#learn/deck/${m.deck || m.rel}">${m.deck ? 'Its cards' : 'Cards on the subject'}</a>` : ''}</div>${m.explore ? '<div id="q3ex"></div>' : ''}`;
    main.onclick = e => {
      const l = e.target.closest('[data-lv]'); if (l) { KStore.set('quiz3dLevel', l.dataset.lv); return render(main, id); }
      const n = e.target.closest('[data-n]'); if (n) start(main, m, +n.dataset.n);
    };
    if (m.explore) m.explore(main.querySelector('#q3ex'), m);
  }
  function home(main) {
    const B = best();
    main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a></div><h1>On the globe and in 3D</h1><p class="lede">Learn where things are and how they work on the real thing: turn it, zoom in and tap it. Each answer shows what else it connects to.</p>
      ${[['On the globe', LIST], ['In 3D', window.Models ? Models.list : []]].filter(x => x[1].length).map(([h, L]) => `<h2>${h}</h2><div class="ldecks">${L.map(m => row(m, B)).join('')}</div>`).join('')}`;
    main.onclick = null;
  }
  const dueOf = id => (Learn.q.due()['q:' + id] || {}).due || 0;
  const row = (m, B) => { const b = B[m.id], ok = b && b.best >= 80, due = dueOf(m.id); return `<a class="ldeck${ok ? ' done' : ''}" href="#learn/3d/${m.id}"><div><b>${ok ? '✓ ' : ''}${esc(m.n)}</b><small>${esc(m.d)}</small></div><div class="lmeta">${b || due ? `<span>${due ? `<b class="ldue">${due} due</b>` : ''}${b ? `${due ? ' · ' : ''}Best ${b.best}%` : ''}</span>` : ''}</div></a>`; };

  const keyOf = x => x.k || x.q;      // what a question is remembered by
  const build = (m, lv) => Promise.resolve((m.make || MAKE[m.id])(lv)).then(L => { L.forEach(x => { x.m = m; }); return L; });
  function begin(main, m, n, load) {
    drop(); main.innerHTML = '<p class="note">Loading…</p>'; main.onclick = null;
    const me = Z = {m, n, main, i: 0, s: 0, got: 0, of: 0, right: 0, missed: [], scene: null, kind: null};
    load().then(items => {
      if (Z !== me || !main.isConnected) return;
      if (!items.length) throw new Error('no questions');
      me.items = items; me.asked = items.length;
      main.innerHTML = `<div class="crumb" id="q3cr"></div><div class="q3"><div class="q3q" id="q3q"></div><div class="q3s" id="q3s"></div></div>`;
      main.onclick = click; question();
    }).catch(e => { console.error(e); if (Z === me) main.innerHTML = `<h1>${esc(m.n)}</h1><p class="lede">This could not load. Check your connection and try again.</p>`; });
  }
  const start = (main, m, n) => begin(main, m, n, () => build(m, KStore.get('quiz3dLevel', 'big')).then(items => {
    const last = items.filter(x => x.last), rec = Learn.q.rec('q:' + m.id);
    return Learn.q.pick(items.filter(x => !x.last), Math.max(1, n - last.length), x => rec(keyOf(x))).concat(last);
  }));
  /* the questions that are due, from one quiz or from all of them: whole quizzes at a time, so the scene changes as little as possible */
  function due(main, id) {
    const D = Learn.q.due(), ms = all().filter(m => (D['q:' + m.id] || {}).due && (!id || m.id === id)).sort((a, b) => D['q:' + a.id].next - D['q:' + b.id].next);
    if (!ms.length) { location.replace('#learn/due'); return; }
    const take = []; let n = 0; ms.forEach(m => { if (n < Learn.q.ROUND) { take.push(m); n += D['q:' + m.id].due; } });
    begin(main, {id: 'due', n: 'Quizzes due', due: true, one: id}, 0, () => Promise.all(take.map(m => build(m, 'all').then(L => shuffle(Learn.q.find('q:' + m.id, L, keyOf).map(f => f.x)), e => { console.error(e); return []; }))).then(L => {
      const items = L.flat().slice(0, Learn.q.ROUND), sc = x => x.scene || x.m.scene || 'globe', order = [...new Set(items.map(sc))];
      return items.sort((a, b) => order.indexOf(sc(a)) - order.indexOf(sc(b)));
    }));
  }
  const it = () => Z.items[Z.i], step = () => it().steps[Z.s];
  function question() {
    const x = it(), want = x.scene || x.m.scene || 'globe', me = Z, host = Z.main.querySelector('#q3s');
    x.steps.forEach(s => { s.res = null; });
    Object.assign(Z, {again: Z.i >= Z.asked, back: '', s: 0, miss: false, tries: 0, msg: '', done: false});
    const ready = () => { if (Z !== me) return; Z.scene.clear(); if (x.pre) x.pre(Z.scene); setup(); panel(); };
    if (Z.kind === want && Z.scene) return ready();
    if (Z.scene) Z.scene.free();
    Z.scene = null; Z.kind = want;
    if (want === 'globe') geo().then(() => { if (Z !== me) return; Z.scene = Globe(host, tap); ready(); });
    else Models.scene(host, want, tap).then(s => { if (Z !== me) return s.free(); Z.scene = s; ready(); }, e => { console.error(e); host.innerHTML = '<p class="note" style="padding:20px">The 3D model could not load. It needs an internet connection and a browser with WebGL.</p>'; });
  }
  function setup() { const s = step(); if (s.setup) s.setup(Z.scene); Z.scene.kick(); }
  function panel() {
    const x = it(), S = x.steps, s = S[Z.s], main = Z.main;
    main.querySelector('#q3cr').innerHTML = Z.m.due ? `<a href="#learn/due">${esc(Z.m.n)}</a> · ${Z.items.length - Z.i} left${Z.again ? ' · once more' : ''}` : `<a href="#learn/3d/${Z.m.id}" data-quit="1">${esc(Z.m.n)}</a> · question ${Z.i + 1} of ${Z.items.length} · ${Z.right} right`;
    const el = main.querySelector('#q3q');
    el.innerHTML = `${Z.m.due ? `<div class="qfrom">${esc(x.m.n)}</div>` : ''}${x.iso2 ? `<img class="q3f" src="https://flagcdn.com/w80/${x.iso2.toLowerCase()}.png" alt="">` : ''}${x.img ? `<img class="q3i" src="${esc(x.img)}" alt="">` : ''}
      <div class="q3t${String(x.q).length > 46 ? ' long' : ''}">${esc(x.q)}</div>${x.sub ? `<p class="note" style="margin:0 0 8px">${esc(x.sub)}</p>` : ''}
      ${S.length > 1 ? `<ol class="q3st">${S.map((y, i) => `<li class="${y.res == null ? (i === Z.s && !Z.done ? 'on' : '') : y.res ? 'ok' : 'bad'}">${y.res == null ? esc(y.label) : esc(y.ans)}</li>`).join('')}</ol>` : ''}
      ${Z.done ? `<div class="btns q3n"><button class="btn" data-a="next">${Z.i + 1 < Z.items.length ? 'Next' : Z.m.due ? 'Finish' : 'See my score'}</button></div><div class="qx" aria-live="polite">${Z.msg}${Z.back ? `<div class="note qnext">Back ${Z.back}</div>` : ''}${x.after ? x.after() : ''}${x.g || (x.c && x.c.g) ? `<div class="lx"><a href="${gk(x.g || x.c.g)}" target="_blank" rel="noopener">Grokipedia ↗</a></div>` : ''}</div>`
        : `<div class="q3a" aria-live="polite">${Z.msg ? `<p class="q3m">${Z.msg}</p>` : ''}<p>${esc(s.ask)}</p></div>
          ${s.t === 'type' ? `<form class="q3w"><input class="in" id="q3in" autocomplete="off" spellcheck="false" list="q3dl" aria-label="${esc(s.ask)}" placeholder="${esc(s.label)}"><datalist id="q3dl">${s.list.map(o => `<option value="${esc(o)}">`).join('')}</datalist><button class="btn">Go</button></form>` : ''}
          <div class="btns" style="margin-top:10px"><button class="ic" data-a="tell">Show me</button></div>`}`;
    const f = el.querySelector('form'); if (f) f.addEventListener('submit', e => { e.preventDefault(); typed(el.querySelector('#q3in').value); });
    const focus = Z.done ? el.querySelector('[data-a="next"]') : matchMedia('(hover:hover)').matches ? el.querySelector('#q3in') : null;
    if (focus) focus.focus({preventScroll: true});
  }
  function settle(ok, hit, val) {
    const s = step(); s.res = ok; if (!Z.again) { Z.of++; if (ok) Z.got++; } if (!ok) Z.miss = true; Z.tries = 0;
    if (s.t === 'type') { if (s.then) s.then(Z.scene, val); } else if (s.show) s.show(Z.scene, hit, ok);
    if (Z.s + 1 < it().steps.length) { Z.s++; setup(); }
    else {
      Z.done = true;
      if (!Z.again) { if (Z.miss) Z.missed.push(it()); else Z.right++; Z.back = Learn.q.mark('q:' + it().m.id, keyOf(it()), !Z.miss); }
      if (Z.m.due && Z.miss) Z.items.push(it());      // asked again until you get it
    }
    Z.scene.kick(); panel();
  }
  function typed(v) {
    if (!Z.scene || Z.done || !v.trim()) return; const s = step(); if (s.t !== 'type') return;
    const r = s.test(v), soft = s.soft && s.soft(v);
    if (r === true) { const clean = !Z.tries; Z.msg = clean ? '<b class="ok">Right.</b>' : `<b class="ok">Yes, ${esc(s.ans)}.</b>`; return settle(clean, null, v); }
    if (!soft) Z.tries++;
    if (Z.tries >= 2) { Z.msg = `<b class="bad">It is ${esc(s.ans)}.</b>`; return settle(false); }
    Z.msg = `<b class="bad">${typeof r === 'string' ? esc(r) : 'Not ' + esc(v.trim()) + '.'}</b>${soft ? '' : ' One more try.'}`; panel();
  }
  function tap(h) {
    if (!Z || !Z.scene || Z.done) return; const s = step(); if (s.t !== 'tap' || (s.ready && !s.ready(h))) return;
    const r = s.test(h), ok = r === true;
    Z.msg = ok ? '<b class="ok">Right.</b> ' : `<b class="bad">${typeof r === 'string' ? esc(r) : 'Not that one.'}</b> ${esc(s.ans)} is marked in green. `;
    settle(ok, h);
  }
  function click(e) {
    const go = e.target.closest('[data-go]'); if (go) { location.hash = 'explore'; setTimeout(() => Current.select(go.dataset.go), 300); return; }
    if (e.target.closest('[data-quit]')) { e.preventDefault(); return render(Z.main, Z.m.id); }
    if (Z.m.due && !Z.m.one && e.target.closest('[data-act="more3"]')) { e.preventDefault(); return due(Z.main, ''); }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'tell' && Z.scene) { Z.msg = `<b class="bad">It is ${esc(step().ans)}.</b> `; settle(false); }
    if (a === 'next') { Z.i++; if (Z.i < Z.items.length) { question(); window.scrollTo(0, 0); } else finish(); }
    if (a === 'again') start(Z.main, Z.m, Z.n);
    if (a === 'add') { const n = Learn.addCards(Z.missed.map(x => x.c ? {f: x.c.q, b: x.c.a + (x.c.x ? '\n\n' + x.c.x : ''), img: x.c.img, g: x.c.g} : x.card).filter(Boolean), Z.m.n); b.textContent = n ? n + ' cards added' : 'Already in your flashcards'; b.disabled = true; }
  }
  function finish() {
    const pct = Math.round(Z.got / Math.max(1, Z.of) * 100), m = Z.m;
    if (Z.scene) Z.scene.free(); Z.scene = null; Z.kind = null;
    const lost = Z.missed.length ? `<h2>Missed</h2>${Z.missed.map(x => `<div class="li"><span class="t">${esc(x.short || x.q)}<small>${esc(x.steps.map(s => s.ans).join(' → '))}</small></span></div>`).join('')}` : '';
    window.scrollTo(0, 0);
    if (m.due) {
      Z.main.innerHTML = `<div class="crumb"><a href="#learn/due">Quizzes due</a></div><h1>${Z.right} of ${Z.asked} remembered</h1><p class="lede">${Z.missed.length ? `The ${Z.missed.length === 1 ? 'one' : Z.missed.length} you missed ${Z.missed.length === 1 ? 'comes' : 'come'} back tomorrow. ` : ''}${Z.right ? `The ${Z.missed.length ? 'others' : 'questions'} will wait longer than last time.` : ''}</p>
        <div class="btns">${Learn.q.next()}<a class="ic" href="#learn/due">Quizzes due</a></div>${lost}`;
      return;
    }
    const save = (key, id) => { const A = KStore.get(key, {}), o = A[id]; A[id] = {best: Math.max(pct, o ? o.best : 0), last: pct, runs: (o ? o.runs : 0) + 1, at: Date.now()}; KStore.set(key, A); return o; };
    const old = save('quiz3d', m.id); if (m.deck) save('quiz', m.deck);
    const cards = Z.missed.filter(x => x.c || x.card).length;
    Z.main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a> / <a href="#learn/3d">On the globe and in 3D</a></div><h1>${Z.right} of ${Z.items.length}</h1><p class="lede">${pct}% of the steps right${old && pct > old.best ? ', your best yet' : old ? `. Your best is ${Math.max(pct, old.best)}%` : ''}. These questions <a class="lk" href="#learn/due">come back</a> before you forget them${Z.missed.length ? ', starting tomorrow with the ones you missed' : ''}.</p>
      <div class="btns"><button class="btn" data-a="again">Another round</button><a class="ic" href="#learn/3d/${m.id}" data-quit="1">Back</a>${cards ? `<button class="ic" data-a="add">Make flashcards of the ${cards === 1 ? 'one' : cards} I missed</button>` : ''}</div>${lost}`;
  }
  return {list: all, get, forDeck, render, due, build, keyOf, row, best, geo, same, when, oceanAt, origin, stop: drop, make: MAKE, isoNear, state: () => Z, PER, ROCK};
})();
