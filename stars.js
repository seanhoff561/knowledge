/* The planets and tonight's sky, two of the three views of sky.js at the bottom of Today.
   Planets: where each one is around the Sun, how far from the Earth, and when and where to see it from your place.
   Tonight: a map of the whole sky for any time of the night, with the planets, the Moon and the brightest stars, then tips and meteor showers.
   Worked out on the device. Planets: JPL's approximate Keplerian elements for 1800 to 2050 (E. M. Standish), good to a fraction of a degree;
   brightness as in Meeus, chapter 41. Stars: J2000 places, checked against the Yale Bright Star Catalogue,
   which also gives the unnamed ones in the background (data/stars.json). tools/check_sky.js compares the planets with JPL Horizons. */
window.Stars = (function () {
  const K = window.Sky.calc, R = Math.PI / 180, DAY = 864e5, HR = 36e5, MIN = 6e4, AU = 149597870.7;
  const sin = x => Math.sin(x * R), cos = x => Math.cos(x * R), mod = (x, n) => ((x % n) + n) % n, turn = x => mod(x + 180, 360) - 180, N = x => x.toFixed(1);

  /* ---------- the planets ---------- */
  // a, e, inclination, mean longitude, longitude of perihelion, longitude of the node; then how each changes in a century
  const P = [
    {k: 'mercury', n: 'Mercury', c: '#b9aea2', r: 4, el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081], mag: i => -0.42 + 0.038 * i - 0.000273 * i * i + 0.000002 * i * i * i, dark: -7, low: 4, tip: 'Never far from the Sun, so look low, with a clear view to the horizon.'},
    {k: 'venus', n: 'Venus', c: '#f3dfa6', r: 6, el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418], mag: i => -4.4 + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i * i * i, dark: -4, low: 4, tip: 'In a small telescope it shows phases like the Moon.'},
    {k: 'mars', n: 'Mars', c: '#e8794f', r: 5, el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343], mag: i => -1.52 + 0.016 * i, dark: -8, low: 6, tip: 'Look for its orange color.'},
    {k: 'jupiter', n: 'Jupiter', c: '#e3b98a', r: 9, el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106], mag: i => -9.4 + 0.005 * i, dark: -5, low: 6, tip: 'Steady binoculars show up to four of its moons in a line beside it.'},
    {k: 'saturn', n: 'Saturn', c: '#e6d3a0', r: 8, el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794], mag: i => -8.88 + 0.044 * i, dark: -8, low: 6, tip: 'A small telescope shows its rings.'},
    {k: 'uranus', n: 'Uranus', c: '#9fdbe0', r: 6, el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589], mag: () => -7.19, dark: -15, low: 15, aid: 'binoculars', tip: 'Through binoculars it looks like a faint star, so you need a star chart to tell which one it is.'},
    {k: 'neptune', n: 'Neptune', c: '#7f9df0', r: 6, el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664], mag: () => -6.87, dark: -17, low: 15, aid: 'a telescope', tip: 'The only planet you can never see by eye.'}];
  /* around the Sun: ecliptic longitude of the date, latitude, distance in AU */
  function helio(p, t) {
    const T = (t / DAY + 2440587.5 + 69.2 / 86400 - 2451545) / 36525, [a, e, I, L, w, O] = [0, 1, 2, 3, 4, 5].map(i => p.el[i] + p.el[i + 6] * T), M = turn(L - w);
    let E = M + e / R * sin(M); for (let i = 0; i < 8; i++) E -= (E - e / R * sin(E) - M) / (1 - e * cos(E));
    const x = a * (cos(E) - e), y = a * Math.sqrt(1 - e * e) * sin(E), o = w - O, X = cos(o) * x - sin(o) * y, Y = sin(o) * x + cos(o) * y;
    return {lon: mod(Math.atan2(Y * cos(I), X) / R + O + 1.39697 * T, 360), lat: Math.asin(Y * sin(I) / Math.hypot(x, y)) / R, r: Math.hypot(x, y)};
  }
  const xyz = (lon, lat, r) => [r * cos(lat) * cos(lon), r * cos(lat) * sin(lon), r * sin(lat)];
  /* from the Earth, as the light arrives: ecliptic place, km, and r, the angle from the Sun, the phase angle, the brightness */
  function planet(p, t) {
    const s = K.sun(t), re = s.km / AU, e = xyz(s.lon + 180, 0, re); let h, v, d = 0;
    for (let i = 0; i < 2; i++) { h = helio(p, t - d * 0.0057755183 * DAY); v = xyz(h.lon, h.lat, h.r).map((x, j) => x - e[j]); d = Math.hypot(v[0], v[1], v[2]); }
    const lon = mod(Math.atan2(v[1], v[0]) / R, 360), lat = Math.asin(v[2] / d) / R, el = Math.acos(Math.max(-1, Math.min(1, cos(lat) * cos(lon - s.lon)))) / R, i = Math.acos(Math.max(-1, Math.min(1, (h.r * h.r + d * d - re * re) / (2 * h.r * d)))) / R;
    let m = p.mag(i) + 5 * Math.log10(h.r * d);
    if (p.k === 'saturn') { const b = Math.abs(sin(28.07) * cos(lat) * sin(lon - 169.9) - cos(28.07) * sin(lat)); m += -2.6 * b + 1.25 * b * b; }      // its rings
    return {lon, lat, km: d * AU, r: h.r, el, i, mag: m, east: turn(lon - s.lon) > 0, h};
  }

  /* ---------- in the sky of a place ---------- */
  /* height and compass direction of something at a fixed place among the stars */
  function where(q, t, at) {
    const H = K.sidereal(t) + at.lon - q.ra;
    return {alt: Math.asin(sin(at.lat) * sin(q.dec) + cos(at.lat) * cos(q.dec) * cos(H)) / R, az: mod(Math.atan2(sin(H), cos(H) * sin(at.lat) - Math.tan(q.dec * R) * cos(at.lat)) / R + 180, 360)};
  }
  const WAY = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'], way = az => WAY[Math.round(az / 45) % 8];
  const fists = a => { const n = Math.round(a / 10); return a > 75 ? 'nearly overhead' : n < 1 ? 'just above the horizon' : n === 1 ? 'one fist up' : ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] + ' fists up'; };
  /* the night that begins after a noon: the height of the Sun every ten minutes */
  function night(noon, at) {
    const L = []; for (let t = noon; t <= noon + DAY; t += 10 * MIN) L.push([t, K.height(K.sun, t, at)]);
    const span = h => { const x = L.filter(y => y[1] < h); return x.length ? [x[0][0], x[x.length - 1][0]] : null; };
    return {noon, L, down: span(-0.833), dusk: span(-6), dim: span(-12), dark: span(-18)};
  }
  /* when a planet can be seen that night, and where it is when it is highest */
  function view(p, n, at) {
    const x = planet(p, n.noon + DAY / 2), q = K.equator(x, n.noon + DAY / 2); let best = null; const runs = [];
    n.L.forEach(([t, s], i) => {
      const w = where(q, t, at); if (s > p.dark || w.alt < p.low) return;
      const last = runs[runs.length - 1]; if (last && last.i === i - 1) { last.i = i; last.b = t; } else runs.push({a: t, b: t, i});
      if (s < -6 && (!best || w.alt > best.alt)) best = {t, alt: w.alt, az: w.az};
    });
    const L = runs.filter(r => r.b - r.a >= 10 * MIN); return {x, q, runs: best ? L : [], best: L.length ? best : null};
  }
  /* the next times it is at its best: opposition for the outer planets, farthest from the Sun in the sky for Mercury and Venus; and closest to the Earth */
  const memo = {};
  function next(p, t) {
    const m = memo[p.k]; if (m && t >= m.from && t < m.best && t < m.near) return m;
    const inner = p.el[0] < 1, best = K.cross(inner ? x => planet(p, x + DAY).el - planet(p, x - DAY).el : x => turn(planet(p, x).lon - K.sun(x).lon - 180), t, t + 900 * DAY, -1, inner ? 4 * DAY : 10 * DAY).t;
    const near = K.cross(x => planet(p, x + DAY).km - planet(p, x - DAY).km, t, t + 900 * DAY, 1, 5 * DAY).t;
    return (memo[p.k] = {from: t, inner, best, near, east: planet(p, best).east, km: planet(p, near).km});
  }

  /* ---------- stars: name, right ascension (hours), declination, brightness ---------- */
  const ST = {};
  ('Betelgeuse 5.919 7.41 .5|Rigel 5.242 -8.2 .13|Bellatrix 5.419 6.35 1.6|Saiph 5.796 -9.67 2.1|Alnitak 5.679 -1.94 1.8|Alnilam 5.604 -1.2 1.7|Mintaka 5.533 -.3 2.2|Dubhe 11.062 61.75 1.8|Merak 11.031 56.38 2.4|Phecda 11.897 53.69 2.4|Megrez 12.257 57.03 3.3|Alioth 12.9 55.96 1.8|Mizar 13.399 54.93 2.2|Alkaid 13.792 49.31 1.9|Polaris 2.53 89.26 2|'
    + 'Caph .153 59.15 2.3|Schedar .675 56.54 2.2|Navi .945 60.72 2.5|Ruchbah 1.43 60.24 2.7|Segin 1.907 63.67 3.4|Deneb 20.69 45.28 1.25|Sadr 20.37 40.26 2.2|Aljanah 20.77 33.97 2.5|Fawaris 19.75 45.13 2.9|Albireo 19.512 27.96 3.1|Vega 18.616 38.78 .03|Altair 19.846 8.87 .77|'
    + 'Markab 23.079 15.21 2.5|Scheat 23.063 28.08 2.4|Algenib .22 15.18 2.8|Alpheratz .14 29.09 2.1|Mirach 1.162 35.62 2.1|Almach 2.065 42.33 2.1|Mirfak 3.405 49.86 1.8|Algol 3.136 40.96 2.1|Capella 5.278 46 .08|Menkalinan 5.992 44.95 1.9|Aldebaran 4.599 16.51 .85|Elnath 5.438 28.61 1.65|Castor 7.577 31.89 1.6|Pollux 7.755 28.03 1.1|Alhena 6.629 16.4 1.9|'
    + 'Sirius 6.752 -16.72 -1.46|Adhara 6.977 -28.97 1.5|Wezen 7.14 -26.39 1.8|Mirzam 6.378 -17.96 2|Aludra 7.402 -29.3 2.4|Procyon 7.655 5.22 .34|Regulus 10.14 11.97 1.35|Denebola 11.818 14.57 2.1|Algieba 10.333 19.84 2|Zosma 11.235 20.52 2.6|Chertan 11.237 15.43 3.3|Adhafera 10.278 23.42 3.4|Rasalas 9.879 26.01 3.9|Arcturus 14.261 19.18 -.05|Izar 14.75 27.07 2.4|Spica 13.42 -11.16 1|Alphecca 15.578 26.71 2.2|'
    + 'Antares 16.49 -26.43 1|Acrab 16.091 -19.81 2.6|Dschubba 16.006 -22.62 2.3|Fang 15.981 -26.11 2.9|Larawag 16.836 -34.29 2.3|Sargas 17.622 -43 1.9|Shaula 17.56 -37.1 1.6|Kaus-Australis 18.403 -34.38 1.85|Kaus-Media 18.35 -29.83 2.7|Kaus-Borealis 18.466 -25.42 2.8|Nunki 18.921 -26.3 2.05|Ascella 19.044 -29.88 2.6|Alnasl 18.097 -30.42 3|'
    + 'Fomalhaut 22.961 -29.62 1.16|Achernar 1.629 -57.24 .46|Canopus 6.399 -52.7 -.74|Acrux 12.443 -63.1 .77|Mimosa 12.795 -59.69 1.25|Gacrux 12.519 -57.11 1.6|Imai 12.252 -58.75 2.8|Rigil-Kentaurus 14.66 -60.83 -.27|Hadar 14.064 -60.37 .61|Peacock 20.427 -56.74 1.9|Alnair 22.137 -46.96 1.7|Alphard 9.46 -8.66 2|Diphda .726 -17.99 2|Hamal 2.12 23.46 2|Pleiades 3.791 24.11 1.6')
    .split('|').forEach(r => { const [n, ra, dec, m] = r.split(' '); ST[n] = {n: n.replace('-', ' '), ra: ra * 15, dec: +dec, m: +m}; });
  const LN = [['Orion', 'Betelgeuse Bellatrix Mintaka Alnilam Alnitak Betelgeuse', 'Mintaka Rigel Saiph Alnitak'], ['Big Dipper', 'Alkaid Mizar Alioth Megrez Phecda Merak Dubhe Megrez'], ['Cassiopeia', 'Caph Schedar Navi Ruchbah Segin'], ['Cygnus', 'Deneb Sadr Albireo', 'Fawaris Sadr Aljanah'], ['Pegasus', 'Markab Scheat Alpheratz Algenib Markab', 'Alpheratz Mirach Almach'],
    ['Gemini', 'Castor Pollux'], ['Canis Major', 'Mirzam Sirius Wezen Adhara', 'Wezen Aludra'], ['Leo', 'Rasalas Adhafera Algieba Regulus Chertan Denebola Zosma Algieba', 'Zosma Chertan'], ['Scorpius', 'Acrab Dschubba Antares Larawag Sargas Shaula', 'Dschubba Fang'], ['Teapot', 'Alnasl Kaus-Media Kaus-Borealis Nunki Ascella Kaus-Australis Alnasl', 'Kaus-Media Kaus-Australis'], ['Southern Cross', 'Acrux Gacrux', 'Mimosa Imai']]
    .map(x => ({n: x[0], L: x.slice(1).map(l => l.split(' ').map(s => ST[s]))}));
  const FIND = {Polaris: 'the North Star', Sirius: 'the brightest star of the night', Pleiades: 'a small misty cluster', Betelgeuse: 'the orange shoulder of Orion', Antares: 'the red heart of Scorpius', Arcturus: 'orange', Aldebaran: 'orange', Vega: 'blue-white'};

  /* ---------- meteor showers: peak (the Sun's longitude, J2000), most an hour in a perfect sky, where they seem to come from (ra, dec) ---------- */
  const MS = [['Quadrantids', 283.15, 80, 230, 49], ['Lyrids', 32.32, 18, 271, 34], ['Eta Aquariids', 45.5, 50, 338, -1], ['Southern Delta Aquariids', 128, 25, 340, -16], ['Perseids', 140, 100, 48, 58], ['Orionids', 208, 20, 95, 16], ['Leonids', 235.27, 10, 152, 22], ['Geminids', 262.2, 150, 112, 33], ['Ursids', 270.7, 10, 217, 76]];
  function showers(t, at) {
    return MS.filter(m => 90 - Math.abs(at.lat - m[4]) > 20).map(m => { const c = x => turn(K.sun(x).lon - m[1] - 1.397 * ((x - 946728e6) / DAY / 36525)), p = K.cross(c, t - DAY, t + 368 * DAY, 1, 5 * DAY).t; return {n: m[0], t: p, z: m[2], lit: (1 - cos(K.elong(p))) / 2}; }).sort((a, b) => a.t - b.t);
  }

  const calc = {P, planet, where, view, night, next, showers, ST};
  if (typeof document === 'undefined') return {calc};

  /* ---------- labels that keep clear of each other ---------- */
  function labels(W, dots, items) {
    const used = dots.map(d => [d[0] - d[2], d[1] - d[2], d[0] + d[2], d[1] + d[2]]), over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    return items.map(o => {
      const w = o.t.length * (o.s || 12) * .56 + 3, h = (o.s || 12) + 2, g = o.r + 5; let best = null;
      [[g, h * .36, 'start'], [-g, h * .36, 'end'], [0, -g - 1, 'middle'], [0, g + h * .75, 'middle'], [g * .75, -g * .6, 'start'], [-g * .75, -g * .6, 'end'], [g * .75, g * .6 + h * .7, 'start'], [-g * .75, g * .6 + h * .7, 'end']].forEach(([dx, dy, a]) => {
        const x = o.x + dx, y = o.y + dy, l = a === 'start' ? x : a === 'end' ? x - w : x - w / 2, b = [l, y - h * .8, l + w, y + h * .2], c = used.reduce((s, u) => s + over(b, u), 0) + (b[0] < 1 || b[2] > W - 1 || b[1] < 1 || b[3] > W - 1 ? 1e4 : 0);
        if (!best || c < best.c - .5) best = {c, x, y, a, b};
      });
      if (o.drop && best.c > 6) return '';
      used.push(best.b); return `<text x="${N(best.x)}" y="${N(best.y)}" text-anchor="${best.a}" class="${o.k || ''}"${o.s ? ` style="font-size:${o.s}px"` : ''}>${o.t}</text>`;
    }).join('');
  }

  /* ---------- the planets ---------- */
  const look = m => m < -1.6 ? 'Brighter than any star' : m < 0.5 ? 'As bright as the brightest stars' : m < 1.6 ? 'Like a bright star' : m < 3 ? 'Like an ordinary star' : 'Faint';
  const light = km => { const m = km / 299792.458 / 60; return m < 60 ? Math.round(m) + ' minutes' : Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min'; };
  function map(W, t, D) {
    const C = W / 2, gap = (C - 20) / 8, E = {k: 'earth', n: 'Earth', c: '#5aaae8', r: 5}, all = P.slice(0, 2).concat(E, P.slice(2)), s = K.sun(t), small = W < 470;
    const L = all.map((p, i) => { const a = (p === E ? s.lon + 180 : helio(p, t).lon) - 90, r = gap * (i + 1) + 4; return {p, r, x: C + r * cos(a), y: C - r * sin(a), q: small ? Math.max(3, p.r * .75) : p.r}; });
    return `<svg viewBox="0 0 ${W} ${W}" width="${W}" height="${W}" role="img" aria-label="The planets around the Sun on ${D(t)}">${L.map(o => `<circle cx="${C}" cy="${C}" r="${N(o.r)}" class="${o.p === E ? 'skre' : 'skri'}"/>`).join('')}<circle cx="${C}" cy="${C}" r="${small ? 8 : 11}" fill="#ffd76a"/>
      ${L.map(o => `${o.p.k === 'saturn' ? `<ellipse cx="${N(o.x)}" cy="${N(o.y)}" rx="${N(o.q * 1.9)}" ry="${N(o.q * .6)}" class="skrs"/>` : ''}<circle cx="${N(o.x)}" cy="${N(o.y)}" r="${N(o.q)}" fill="${o.p.c}"/>`).join('')}${labels(W, L.map(o => [o.x, o.y, o.q + 1]).concat([[C, C, 11]]), L.map(o => ({x: o.x, y: o.y, r: o.p.k === 'saturn' ? o.q * 1.7 : o.q, t: o.p.n, k: o.p === E ? 'on' : 'b'})))}</svg>`;
  }
  /* "9:40 PM to 5:10 AM, best at 4:30 AM: south, 62° up (six fists up)" */
  const span = (v, n, c) => v.runs.map(r => `${c.H(r.a)} to ${c.H(r.b)}`).join(', and '), spot = b => `${way(b.az)}, ${Math.round(b.alt)}° up`;
  function part(v, n) {
    const a = v.runs[0].a, b = v.runs[v.runs.length - 1].b, [d0, d1] = n.dusk || n.down, mid = (d0 + d1) / 2, from = a - d0 < 1.5 * HR, till = d1 - b < 1.5 * HR;
    return v.runs.length > 1 ? 'Evening and morning' : from && till ? 'All night' : from ? (b > mid + HR ? 'Evening until late' : 'Evening') : till ? (a < mid + HR ? 'Late evening until morning' : 'Before sunrise') : 'Middle of the night';
  }
  function planets(el, c) {
    const n = night(c.noon, c.at), V = P.map(p => ({p, v: view(p, n, c.at), m: next(p, c.t), now: planet(p, c.t), later: planet(p, c.t + DAY)})), near = V.slice().sort((a, b) => a.now.km - b.now.km), eye = V.filter(x => !x.p.aid && x.v.best);
    const W = Math.max(330, Math.min(560, el.clientWidth)), max = Math.log(31 * AU), min = Math.log(.2 * AU);
    el.innerHTML = `<div class="skg skgp"><figure>${map(W, c.t, c.D)}<figcaption class="note">Where the planets are around the Sun, seen from above the North Pole. They all go counterclockwise. The directions are real; the sizes and the gaps between the rings are not. <a class="lk" href="#learn/3d/planets">Explore them in 3D</a></figcaption></figure>
      <div class="skcl"><h3>How far away they are</h3>${near.map(x => `<div><span><i style="background:${x.p.c}"></i>${x.p.n}</span><b style="width:${N(Math.max(3, (Math.log(x.now.km) - min) / (max - min) * 100))}%;background:${x.p.c}"></b><small>${c.dist(x.now.km)}, ${x.later.km < x.now.km ? 'getting closer' : 'moving away'}</small></div>`).join('')}<p class="note">Closest first. The farther ones are squeezed together to fit: Neptune is about ${Math.round(near[near.length - 1].now.km / near[0].now.km)} times as far as ${near[0].p.n} right now.</p></div></div>
      <h3 class="skhd">${c.night}</h3><p class="sklead">${!n.dusk ? 'It does not get dark enough to see the planets.' : eye.length ? `You can see ${eye.length === 1 ? '' : eye.length + ' planets without a telescope: '}${eye.map(x => x.p.n).join(', ').replace(/, ([^,]*)$/, ' and $1')}${eye.length === 1 ? ' without a telescope' : ''}, if the sky is clear.` : 'None of the planets you can see by eye is up while it is dark.'}</p>
      <div class="skpc">${V.map(({p, v, m, now}) => `<section class="${v.best && !p.aid ? '' : 'off'}"><h4><i style="background:${p.c}"></i>${p.n}<small>${v.best ? (p.aid ? 'With ' + p.aid : part(v, n)) : 'Not visible'}</small></h4>
        <p>${v.best ? `<b>${span(v, n, c)}</b><br>Best at ${c.H(v.best.t)}: look ${spot(v.best)} (${fists(v.best.alt)}).` : !n.dusk ? 'The sky stays too bright.' : v.x.el < 25 ? 'Too close to the Sun in the sky.' : 'It is not high enough while it is dark.'}</p>
        <p class="note">${p.aid || !v.best ? '' : look(now.mag) + '. '}${p.tip}</p>
        <dl><div><dt>Light takes</dt><dd>${light(now.km)} to get here</dd></div><div><dt>Closest next</dt><dd>${c.DY(m.near)}, ${c.dist(m.km)}</dd></div><div><dt>Best time</dt><dd>${m.inner ? `Around ${c.DY(m.best)}, ${m.east ? 'in the evening' : 'in the morning'}` : `Around ${c.DY(m.best)}, when it is up all night`}</dd></div></dl></section>`).join('')}</div>
      <p class="note">A fist at arm's length covers about 10° of sky. The times are for a clear view to the horizon. Never look for Mercury or Venus with binoculars or a telescope while the Sun is up.</p>`;
  }

  /* ---------- tonight's sky ---------- */
  let min = null, face = null;       // the time chosen (minutes after sunset) and the way you face; null: now, or when it gets dark
  let BG = null, bgP = null; const back = () => bgP || (bgP = fetch('data/stars.json').then(r => r.json()).then(j => { BG = j.s.filter(x => !Object.values(ST).some(q => Math.abs(turn(q.ra - x[0])) * cos(q.dec) < .3 && Math.abs(q.dec - x[1]) < .3)).map(x => ({ra: x[0], dec: x[1], m: x[2]})); }).catch(() => { BG = []; }));
  function dome(W, t, c, F) {
    const C = W / 2, Rr = C - 22, at = c.at, pt = w => { const r = (90 - w.alt) / 90 * Rr; return [C + r * sin(w.az - F), C + r * cos(w.az - F)]; }, up = q => { const w = where(q, t, at); return w.alt > 0 ? pt(w) : null; };
    const sa = K.height(K.sun, t, at), bg = sa > -6 ? '#2b3a5c' : sa > -12 ? '#17213a' : sa > -18 ? '#0e1526' : '#090d18', faint = sa > -6 ? 0.6 : sa > -12 ? 2.2 : 5, dots = [], items = [], small = W < 470;
    let s = `<svg viewBox="0 0 ${W} ${W}" width="${W}" height="${W}" role="img" aria-label="The whole sky at ${c.H(t)}, facing ${way(F)}"><circle cx="${C}" cy="${C}" r="${Rr}" fill="${bg}" stroke="#4a4a4a"/>${[30, 60].map(a => `<circle cx="${C}" cy="${C}" r="${N((90 - a) / 90 * Rr)}" class="skal"/>`).join('')}`;
    if (faint > 2.5) LN.forEach(l => {
      const A = []; l.L.forEach(g => { for (let i = 1; i < g.length; i++) { const a = up(g[i - 1]), b = up(g[i]); if (a && b) { s += `<line x1="${N(a[0])}" y1="${N(a[1])}" x2="${N(b[0])}" y2="${N(b[1])}" class="skcn"/>`; A.push(a, b); } } });
      if (A.length > 1) items.push({x: A.reduce((q, p) => q + p[0], 0) / A.length, y: A.reduce((q, p) => q + p[1], 0) / A.length, r: 4, t: l.n, k: 'cn', s: 11, drop: 1});
    });
    if (BG) BG.forEach(q => { const p = q.m < faint && up(q); if (p) s += `<circle cx="${N(p[0])}" cy="${N(p[1])}" r="${N(Math.max(.5, 2.2 - q.m * .42) * (small ? .8 : 1))}" fill="#c9cbd3" opacity=".8"/>`; });
    Object.values(ST).forEach(q => { const p = q.m < faint && up(q); if (!p) return; const r = Math.max(.8, 3.1 - q.m * .7) * (small ? .85 : 1); s += q.n === 'Pleiades' ? [[0, 0], [3, -2], [-3, -1], [1, 3], [-2, 3]].map(d => `<circle cx="${N(p[0] + d[0])}" cy="${N(p[1] + d[1])}" r=".9" fill="#dfe7ff"/>`).join('') : `<circle cx="${N(p[0])}" cy="${N(p[1])}" r="${N(r)}" fill="#f4f1ea"/>`; dots.push([p[0], p[1], r]); if (q.m < 1.3 || FIND[q.n]) items.unshift({x: p[0], y: p[1], r, t: q.n, k: 'sn', s: 11, drop: 1}); });
    const big = P.filter(p => !p.aid).map(p => ({p, w: where(K.equator(planet(p, t), t), t, at)})).filter(x => x.w.alt > 0), M = K.moon(t), mw = where(K.equator(M, t), t, at), first = [];
    big.forEach(({p, w}) => { const q = pt(w), r = small ? Math.max(3.5, p.r * .6) : Math.max(4, p.r * .7); s += `<circle cx="${N(q[0])}" cy="${N(q[1])}" r="${N(r)}" fill="${p.c}" stroke="${bg}"/>`; dots.push([q[0], q[1], r]); first.push({x: q[0], y: q[1], r, t: p.n, k: 'b'}); });
    if (mw.alt > 0) { const q = pt(mw); s += `<g transform="translate(${N(q[0] - 9.6)} ${N(q[1] - 9.6)}) scale(.3)">${c.moonFace}</g>`; dots.push([q[0], q[1], 10]); first.push({x: q[0], y: q[1], r: 10, t: 'Moon', k: 'b'}); }
    s += ['N', 'E', 'S', 'W'].map((l, i) => { const a = i * 90 - F, r = Rr + 13; return `<text x="${N(C + r * sin(a))}" y="${N(C + r * cos(a) + 5)}" text-anchor="middle" class="sknw${Math.abs(turn(a)) < 1 ? ' b' : ''}">${l}</text>`; }).join('');
    return s + labels(W, dots, first.concat(items)) + '</svg>';
  }
  function tonight(el, c) {
    const n = night(c.noon, c.at), at = c.at, down = n.down || [c.noon + 6 * HR, c.noon + 18 * HR], len = Math.round((down[1] - down[0]) / MIN), dark0 = (n.dim || n.dusk || down)[0], now = c.away ? 0 : Date.now(), isNow = min == null && now > down[0] && now < down[1];
    const t = isNow ? now : down[0] + Math.min(len, min == null ? (dark0 - down[0]) / MIN : min) * MIN, F = face == null ? (at.lat < 0 ? 0 : 180) : face, W = Math.max(330, Math.min(600, el.clientWidth));
    const m = K.moon(down[0] + (down[1] - down[0]) / 2), lit = (1 - cos(K.elong(down[0] + (down[1] - down[0]) / 2))) / 2, mq = K.equator(m, down[0]);
    // the longest stretch that is dark and without a bright Moon
    const base = n.dark ? -18 : -12; let cur = null, best = null; n.L.forEach(([x, s]) => { const ok = s < base && (lit < .2 || where(K.equator(K.moon(x), x), x, at).alt < 0); if (ok) { cur = cur || [x, x]; cur[1] = x; if (!best || cur[1] - cur[0] > best[1] - best[0]) best = cur; } else cur = null; });
    const upNow = P.filter(p => !p.aid).map(p => { const x = planet(p, t); return {n: p.n, c: p.c, w: where(K.equator(x, t), t, at), x: look(x.mag).toLowerCase(), ok: K.height(K.sun, t, at) < p.dark}; }).concat([{n: 'The Moon', c: '#f0ece2', w: where(K.equator(K.moon(t), t), t, at), x: c.phase.toLowerCase(), ok: c.lit > .02}]).filter(x => x.ok && x.w.alt > 4)
      .concat(Object.values(ST).filter(q => q.m < 1.1 || q.n === 'Polaris' || q.n === 'Pleiades').sort((a, b) => a.m - b.m).map(q => ({n: q.n === 'Pleiades' ? 'The Pleiades' : q.n, star: 1, w: where(q, t, at), x: FIND[q.n] || 'a bright star', ok: 1})).filter(x => x.w.alt > 12).slice(0, 6));
    const S = showers(c.t, at).slice(0, 3), H = c.H, sky = K.height(K.sun, t, at), keep = el.querySelector('#skm'), held = keep && document.activeElement === keep;
    if (!el.querySelector('.skdm')) el.innerHTML = `<div class="skw skwt"><span id="skmt"></span><input type="range" id="skm" min="0" step="10" aria-label="Time of night"><button class="ic" data-st="now"></button></div><div class="chips skfc" id="skfc"></div><div class="skg skgp"><figure><div class="skdm"></div><figcaption class="note">The whole sky above you. The edge is the horizon and the middle is straight overhead; the rings are 30° and 60° up. Pick the way you face, then hold the page up in front of you: what is at the bottom is ahead of you. East and west look swapped because you are looking up, not down at a map.</figcaption></figure><div id="skup"></div></div><div id="sktp"></div>`;
    if (!BG) back().then(() => { if (el.isConnected && el.querySelector('.skdm') && !el.hidden) tonight(el, c); });
    const $ = s => el.querySelector(s);
    $('#skmt').innerHTML = `<b>${H(t - (isNow ? 30000 : 0))}</b>${isNow ? ', now' : ''}${sky > -6 ? ' · still light' : sky > -18 ? ' · twilight' : ' · dark'}`; $('#skm').max = len; if (!held) $('#skm').value = (t - down[0]) / MIN;
    const b = $('[data-st="now"]'); b.textContent = now > down[0] && now < down[1] ? 'Back to now' : 'Back to nightfall'; b.style.visibility = min == null ? 'hidden' : '';
    $('#skfc').innerHTML = '<span class="note">Facing</span>' + [['North', 0], ['East', 90], ['South', 180], ['West', 270]].map(x => `<button class="chip${F === x[1] ? ' on' : ''}" data-face="${x[1]}" aria-pressed="${F === x[1]}">${x[0]}</button>`).join('');
    $('.skdm').innerHTML = dome(W, t, c, F);
    $('#skup').innerHTML = `<div class="skup"><h3>What is up at ${H(t - (isNow ? 30000 : 0))}</h3>${upNow.length ? `<ul>${upNow.map(x => `<li><i style="background:${x.star ? '#f4f1ea' : x.c}"${x.star ? ' class="s"' : ''}></i><div><b>${x.n}</b> <small>${x.x}</small><span>${way(x.w.az).replace(/^./, y => y.toUpperCase())}, ${Math.round(x.w.alt)}° up (${fists(x.w.alt)})</span></div></li>`).join('')}</ul>` : '<p class="note">Nothing bright yet.</p>'}</div>`;
    $('#sktp').innerHTML = `<div class="skfs"><section><h3>${c.away ? 'That night' : 'Is it a good night?'}</h3><ul>
        ${!n.dusk ? '<li><b>No: it stays light all night</b><small>At this time of year the Sun does not go far enough below the horizon here.</small></li>' : `<li><b>${lit < .2 ? 'Yes: the Moon is thin' : best && best[1] - best[0] > 2 * HR ? 'Yes, for part of the night' : 'Best for the Moon and planets'}</b><small>${lit < .2 ? 'With little moonlight, this is a good night for faint stars and the Milky Way.' : `The Moon is ${Math.round(lit * 100)}% lit. Its light hides faint stars, but not planets and bright stars.`}</small></li>
        <li><b>${best ? `Darkest from ${H(best[0])} to ${H(best[1])}` : n.dim ? 'No dark hours without the Moon' : 'It does not get fully dark'}</b><small>${best ? (n.dark ? 'The Sun is far below the horizon' : 'The sky keeps a little twilight') + (lit < .2 ? '.' : ' and the Moon is down.') : 'Stay with the Moon, the planets and the brightest stars.'}</small></li>`}
        <li><b>Check the clouds</b><small>This page knows where things are, not the weather. Look at the forecast for your place before you go.</small></li></ul></section>
      <section><h3>Meteor showers</h3><ul>${S.map(x => `<li><b>${x.n}</b><span>Peak around ${c.DY(x.t)}</span><small>Up to ${x.z} an hour in a perfect dark sky, far fewer near a city. ${x.lit < .25 ? 'Little moonlight this time.' : x.lit > .7 ? 'Bright moonlight will hide many.' : 'Some moonlight.'}</small></li>`).join('')}</ul><p class="note">No equipment needed: lie back and look at as much sky as you can. Most are best after midnight.</p></section>
      <section><h3>Stargazing tips</h3><ul><li><b>Give your eyes 20 to 30 minutes</b><small>They keep adjusting to the dark. One look at a bright phone undoes it, so dim the screen or use a red light.</small></li><li><b>Get away from lights</b><small>Even standing in the shadow of a building helps. Outside the city you see many times more stars.</small></li><li><b>Planet or star?</b><small>Stars twinkle. Planets mostly shine steadily, and they lie near the path the Sun and Moon follow.</small></li></ul></section>
      <section><h3>Finding your way</h3><ul><li><b>Measure with your hand</b><small>At arm's length, a fist is about 10° and your little finger about 1°. The Moon is only half a degree.</small></li>${at.lat > 10 ? '<li><b>Find north</b><small>Follow the two stars at the front of the Big Dipper\'s bowl, Merak then Dubhe, to Polaris. It is always due north, as high as your latitude.</small></li>' : at.lat < -10 ? '<li><b>Find south</b><small>Follow the long arm of the Southern Cross, from Gacrux through Acrux, about four and a half times its length. Then go straight down to the horizon.</small></li>' : ''}<li><b>Start with binoculars</b><small>They show craters on the Moon, Jupiter's moons and star clusters, and are easier than a telescope. Never point them near the Sun.</small></li></ul></section></div>`;
  }
  /* what is tapped or dragged here; true if it was ours */
  function act(e) {
    const f = e.target.closest('[data-face]'), b = e.target.closest('[data-st]');
    if (e.type === 'input' && e.target.id === 'skm') { min = +e.target.value; return true; }
    if (e.type === 'click' && f) { face = +f.dataset.face; return true; }
    if (e.type === 'click' && b) { min = null; return true; }
    return false;
  }
  return {planets, tonight, act, calc};
})();
