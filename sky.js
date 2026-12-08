/* The sky, at the bottom of Today, in three views that share a place and a day. Earth and Moon (here): where the Earth is on its orbit and the Moon on its own, with the solstices,
   equinoxes, perihelion and aphelion marked, and the sunrise, noon, sunset and midnight of a place.
   Everything is worked out here, on the device, with the formulas of Jean Meeus, Astronomical Algorithms (chapters 12, 13, 22,
   25, 27, 47). Good to a minute or two, and half an hour for perihelion and aphelion; tools/check_sky.js compares them with published times.
   The place is kept on this device only (store.js, LOCAL_ONLY). Cities and time zones: data/cities.json (tools/build_cities.py).
   The planets and tonight's sky are in stars.js. Sky.mount(element) draws it once it is nearly on screen. */
window.Sky = (function () {
  const R = Math.PI / 180, DAY = 864e5, HR = 36e5, MIN = 6e4, AU = 149597870.7, TT = 69.2 / 86400;      // TT: clock time to dynamical time, in days
  const sin = x => Math.sin(x * R), cos = x => Math.cos(x * R), mod = (x, n) => ((x % n) + n) % n, turn = x => mod(x + 180, 360) - 180;
  const jd = t => t / DAY + 2440587.5, cen = t => (jd(t) + TT - 2451545) / 36525, fromJDE = j => (j - TT - 2440587.5) * DAY;

  /* ---------- where the Sun and the Moon are: ecliptic longitude and latitude in degrees, distance in km ---------- */
  function sun(t) {
    const T = cen(t), M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T, e = 0.016708634 - 0.000042037 * T;
    const C = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
    return {lon: mod(280.46646 + 36000.76983 * T + 0.0003032 * T * T + C - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T), 360), lat: 0, km: AU * 1.000001018 * (1 - e * e) / (1 + e * cos(M + C))};
  }
  // D, M, M', F, then longitude (sine, millionths of a degree) and distance (cosine, metres)
  const LR = `0 0 1 0 6288774 -20905355|2 0 -1 0 1274027 -3699111|2 0 0 0 658314 -2955968|0 0 2 0 213618 -569925|0 1 0 0 -185116 48888|0 0 0 2 -114332 -3149|2 0 -2 0 58793 246158|2 -1 -1 0 57066 -152138|2 0 1 0 53322 -170733|2 -1 0 0 45758 -204586|0 1 -1 0 -40923 -129620|1 0 0 0 -34720 108743|0 1 1 0 -30383 104755|2 0 0 -2 15327 10321|0 0 1 2 -12528 0|0 0 1 -2 10980 79661|4 0 -1 0 10675 -34782|0 0 3 0 10034 -23210|4 0 -2 0 8548 -21636|2 1 -1 0 -7888 24208|2 1 0 0 -6766 30824|1 0 -1 0 -5163 -8379|1 1 0 0 4987 -16675|2 -1 1 0 4036 -12831|2 0 2 0 3994 -10445|4 0 0 0 3861 -11650|2 0 -3 0 3665 14403|0 1 -2 0 -2689 -7003|2 0 -1 2 -2602 0|2 -1 -2 0 2390 10056|1 0 1 0 -2348 6322|2 -2 0 0 2236 -9884|0 1 2 0 -2120 5751|0 2 0 0 -2069 0|2 -2 -1 0 2048 -4950|2 0 1 -2 -1773 4130|2 0 0 2 -1595 0|4 -1 -1 0 1215 -3958|0 0 2 2 -1110 0|3 0 -1 0 -892 3258|2 1 1 0 -810 2616|4 -1 -2 0 759 -1897|0 2 -1 0 -713 -2117|2 2 -1 0 -700 2354|2 1 -2 0 691 0|2 -1 0 -2 596 0|4 0 1 0 549 -1423|0 0 4 0 537 -1117|4 -1 0 0 520 -1571|1 0 -2 0 -487 -1739|2 1 0 -2 -399 0|0 0 2 -2 -381 -4421|1 1 1 0 351 0|3 0 -2 0 -340 0|4 0 -3 0 330 0|2 -1 2 0 327 0|0 2 1 0 -323 1165|1 1 -1 0 299 0|2 0 3 0 294 0|2 0 -1 -2 0 8752`.split('|').map(r => r.split(' ').map(Number));
  const LB = `0 0 0 1 5128122|0 0 1 1 280602|0 0 1 -1 277693|2 0 0 -1 173237|2 0 -1 1 55413|2 0 -1 -1 46271|2 0 0 1 32573|0 0 2 1 17198|2 0 1 -1 9266|0 0 2 -1 8822|2 -1 0 -1 8216|2 0 -2 -1 4324|2 0 1 1 4200|2 1 0 -1 -3359|2 -1 -1 1 2463|2 -1 0 1 2211|2 -1 -1 -1 2065|0 1 -1 -1 -1870|4 0 -1 -1 1828|0 1 0 1 -1794|0 0 0 3 -1749|0 1 -1 1 -1565|1 0 0 1 -1491|0 1 1 1 -1475|0 1 1 -1 -1410|0 1 0 -1 -1344|1 0 0 -1 -1335|0 0 3 1 1107|4 0 0 -1 1021|4 0 -1 1 833|0 0 1 -3 777|4 0 -2 1 671|2 0 0 -3 607|2 0 2 -1 596|2 -1 1 -1 491|2 0 -2 1 -451|0 0 3 -1 439|2 0 2 1 422|2 0 -3 -1 421|2 1 -1 1 -366|2 1 0 1 -351|4 0 0 1 331|2 -1 1 1 315|2 -2 0 -1 302|0 0 1 3 -283|2 1 1 -1 -229|1 1 0 -1 223|1 1 0 1 223|0 1 -2 -1 -220|2 1 -1 -1 -220|1 0 1 1 -185|2 -1 -2 -1 181|0 1 2 1 -177|4 0 -2 -1 176|4 -1 -1 -1 166|1 0 1 -1 -164|4 0 1 -1 132|1 0 -1 -1 -119|4 -1 0 -1 115|2 -2 0 1 107`.split('|').map(r => r.split(' ').map(Number));
  function moon(t) {
    const T = cen(t), L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T, D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T, M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T;
    const N = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T, F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T, E = 1 - 0.002516 * T - 0.0000074 * T * T, ec = [1, E, E * E];
    const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.29 * T, A3 = 313.45 + 481266.484 * T;
    let l = 3958 * sin(A1) + 1962 * sin(L - F) + 318 * sin(A2), r = 0, b = -2235 * sin(L) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(L - N) - 115 * sin(L + N);
    for (const x of LR) { const a = x[0] * D + x[1] * M + x[2] * N + x[3] * F, k = ec[Math.abs(x[1])]; l += x[4] * k * sin(a); r += x[5] * k * cos(a); }
    for (const x of LB) b += x[4] * ec[Math.abs(x[1])] * sin(x[0] * D + x[1] * M + x[2] * N + x[3] * F);
    return {lon: mod(L + l / 1e6 - 0.00478 * sin(125.04 - 1934.136 * T), 360), lat: b / 1e6, km: 385000.56 + r / 1000};
  }
  const elong = t => mod(moon(t).lon - sun(t).lon, 360);        // 0 new, 90 first quarter, 180 full, 270 last quarter

  /* ---------- in the sky of a place {lat, lon} ---------- */
  const tilt = T => 23.4392911 - 0.0130042 * T + 0.00256 * cos(125.04 - 1934.136 * T);
  function equator(p, t) {
    const e = tilt(cen(t)), y = sin(p.lon) * cos(e) * cos(p.lat) - sin(p.lat) * sin(e);
    return {ra: mod(Math.atan2(y, cos(p.lon) * cos(p.lat)) / R, 360), dec: Math.asin(sin(p.lat) * cos(e) + cos(p.lat) * sin(e) * sin(p.lon)) / R, km: p.km};
  }
  const sidereal = t => { const d = jd(t) - 2451545, T = d / 36525; return mod(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - 0.00439 * sin(125.04 - 1934.136 * T), 360); };
  const hour = (f, t, at) => turn(sidereal(t) + at.lon - equator(f(t), t).ra);
  function height(f, t, at) { const q = equator(f(t), t), H = sidereal(t) + at.lon - q.ra; return Math.asin(sin(at.lat) * sin(q.dec) + cos(at.lat) * cos(q.dec) * cos(H)) / R; }
  const sunUp = at => t => height(sun, t, at) + 0.833;        // refraction and the Sun's radius
  const moonUp = at => t => { const p = Math.asin(6378.14 / moon(t).km) / R; return height(moon, t, at) - (0.7275 * p - 0.5667); };

  /* ---------- finding moments ---------- */
  function root(f, a, b) { let fa = f(a); for (let i = 0; i < 40 && b - a > 500; i++) { const m = (a + b) / 2, fm = f(m); if (fa < 0 === fm < 0) { a = m; fa = fm; } else b = m; } return (a + b) / 2; }
  /* the first time f goes up (dir 1), down (-1) or either way (0) through zero between a and b */
  function cross(f, a, b, dir, step) {
    let x = a, fx = f(a);
    while (x < b) { const y = Math.min(b, x + step), fy = f(y); if (fx < 0 !== fy < 0 && (!dir || (fy > fx ? 1 : -1) === dir)) return {t: root(f, x, y), up: fy > fx}; x = y; fx = fy; }
    return null;
  }
  const transit = (t, at, to) => { for (let i = 0; i < 4; i++) t -= turn(hour(sun, t, at) - to) / 15.041 * HR; return t; };
  const phaseAt = (t, q) => cross(x => turn(elong(x) - q), t, t + 31 * DAY, 1, DAY).t;      // the next time the Moon is q degrees from the Sun
  const nodeAt = (t, dir) => cross(x => moon(x).lat, t, t + 29 * DAY, dir, DAY).t;
  const apsisAt = (t, near) => cross(x => moon(x + HR).km - moon(x - HR).km, t, t + 30 * DAY, near ? 1 : -1, DAY).t;

  /* equinoxes and solstices (chapter 27) and the nearest and farthest points of the Earth's orbit */
  const Q = [[2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057], [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003], [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078], [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032]];
  const QS = [[485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443], [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513], [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226], [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417], [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921], [12, 95.39, 14577.848], [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074]];
  function quarter(y, i) {
    const Y = (y - 2000) / 1000, c = Q[i], j = c[0] + Y * (c[1] + Y * (c[2] + Y * (c[3] + Y * c[4]))), T = (j - 2451545) / 36525, W = 35999.373 * T - 2.47;
    return fromJDE(j + 0.00001 * QS.reduce((s, x) => s + x[0] * cos(x[1] + x[2] * T), 0) / (1 + 0.0334 * cos(W) + 0.0007 * cos(2 * W)));
  }
  // the Earth's distance from the Sun (VSOP87, shortened as in Meeus, appendix III): size, phase and speed of each wave, in three groups
  const ER = ['100013989 0 0|1670700 3.0984635 6283.07585|13956 3.05525 12566.1517|3084 5.1985 77713.7715|1628 1.1739 5753.3849|1576 2.8469 7860.4194|925 5.453 11506.77|542 4.564 3930.21|472 3.661 5884.927|346 .964 5507.553|329 5.9 5223.694|307 .299 5573.143|243 4.273 11790.629|212 5.847 1577.344|186 5.022 10977.079|175 3.012 18849.228|110 5.055 5486.778|98 .89 6069.78|86 5.69 15720.84|86 1.27 161000.69|65 .27 17260.15|63 .92 529.69|57 2.01 83996.85|56 5.24 71430.7|49 3.25 2544.31|47 2.58 775.52|45 5.54 9437.76|43 6.01 6275.96|39 5.36 4694|38 2.39 8827.39|37 .83 19651.05|37 4.9 12139.55|36 1.67 12036.46|35 1.84 2942.46|33 .24 7084.9|32 .18 5088.63|32 1.78 398.15|28 1.21 6286.6|28 1.9 6279.55|26 4.59 10447.39',
    '103019 1.10749 6283.07585|1721 1.0644 12566.1517|702 3.142 0|32 1.02 18849.23|31 2.84 5507.55|25 1.32 5223.69|18 1.42 1577.34|10 5.91 10977.08|9 1.42 6275.96|9 .27 5486.78', '4359 5.7846 6283.0758|124 5.579 12566.152|12 3.14 0|9 3.63 77713.77'].map(g => g.split('|').map(r => r.split(' ').map(Number)));
  const sunAway = t => { const T = cen(t) / 10; return ER.reduce((s, g, i) => s + g.reduce((q, x) => q + x[0] * Math.cos(x[1] + x[2] * T), 0) * Math.pow(T, i), 0) / 1e8; };
  const seen = {}, apsis = (y, far) => { const k = y + (far ? 'a' : 'p'), a = far ? Date.UTC(y, 5, 25) : Date.UTC(y - 1, 11, 27); return seen[k] || (seen[k] = cross(t => sunAway(t + HR) - sunAway(t - HR), a, a + 22 * DAY, far ? -1 : 1, 6 * HR).t); };
  const EV = [
    {k: 'mar', n: 'March equinox', w: ['March', 'equinox'], x: 'Day and night are about equally long everywhere. Spring starts in the north, fall in the south.', at: y => quarter(y, 0)},
    {k: 'jun', n: 'Cancer solstice', w: ['Cancer', 'solstice'], s: 'summer in the north', x: 'The June solstice: the Sun is overhead at the Tropic of Cancer. Summer starts in the north, winter in the south.', at: y => quarter(y, 1)},
    {k: 'aph', n: 'Aphelion', w: ['Aphelion'], s: 'farthest from the Sun', x: 'The Earth is farthest from the Sun.', rough: 1, at: y => apsis(y, true)},
    {k: 'sep', n: 'September equinox', w: ['September', 'equinox'], x: 'Day and night are about equally long everywhere. Fall starts in the north, spring in the south.', at: y => quarter(y, 2)},
    {k: 'dec', n: 'Capricorn solstice', w: ['Capricorn', 'solstice'], s: 'summer in the south', x: 'The December solstice: the Sun is overhead at the Tropic of Capricorn. Summer starts in the south, winter in the north.', at: y => quarter(y, 3)},
    {k: 'per', n: 'Perihelion', w: ['Perihelion'], s: 'closest to the Sun', x: 'The Earth is closest to the Sun. It is not why we have seasons: those come from the tilt of its axis.', rough: 1, at: y => apsis(y, false)}];
  /* the next time of an event, from t on */
  const nextEv = (e, t) => { for (let y = new Date(t).getUTCFullYear() - 1; ; y++) { const x = e.at(y); if (x >= t) return x; } };
  /* 0 spring, 1 summer, 2 fall, 3 winter in the north, and when the next one starts */
  function season(t) { const y = new Date(t).getUTCFullYear(), L = []; for (let j = y - 1; j <= y + 1; j++) for (let i = 0; i < 4; i++) L.push([quarter(j, i), i]); const n = L.findIndex(x => x[0] > t); return {i: L[n - 1][1], from: L[n - 1][0], to: L[n][0]}; }

  /* ---------- eclipses you can see from a place ---------- */
  const vec = (q, km) => [km * cos(q.dec) * cos(q.ra), km * cos(q.dec) * sin(q.ra), km * sin(q.dec)], len = v => Math.hypot(v[0], v[1], v[2]);
  const apart = (a, b) => Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / len(a) / len(b))) / R;
  /* how much of the Sun the Moon covers at t, 0 to 1 */
  function covered(t, at) {
    const u = Math.atan(0.99664719 * Math.tan(at.lat * R)), th = (sidereal(t) + at.lon) * R, o = [6378.14 * Math.cos(u) * Math.cos(th), 6378.14 * Math.cos(u) * Math.sin(th), 6356.755 * Math.sin(u)];
    const S = sun(t), M = moon(t), s = vec(equator(S, t), S.km).map((x, i) => x - o[i]), m = vec(equator(M, t), M.km).map((x, i) => x - o[i]);
    const a = Math.asin(695700 / len(s)) / R, b = Math.asin(1737.4 / len(m)) / R, d = apart(s, m);
    if (d >= a + b) return 0;
    if (d <= Math.abs(a - b)) return Math.min(1, b * b / (a * a));
    const p = Math.acos((d * d + a * a - b * b) / (2 * d * a)), q = Math.acos((d * d + b * b - a * a) / (2 * d * b));
    return (a * a * (p - Math.sin(2 * p) / 2) + b * b * (q - Math.sin(2 * q) / 2)) / (Math.PI * a * a);
  }
  function solarEclipse(t, at) {
    for (let i = 0, n = t; i < 250; i++) {
      n = phaseAt(n, 0);
      if (Math.abs(moon(n).lat) < 1.65) {
        let best = null; for (let x = Math.max(t, n - 4 * HR); x < n + 4 * HR; x += 3 * MIN) if (height(sun, x, at) > -0.5) { const c = covered(x, at); if (c > 0.01 && (!best || c > best.c)) best = {t: x, c}; }
        if (best) return best;
      }
      n += 25 * DAY;
    }
    return null;
  }
  function lunarEclipse(t, at) {
    for (let i = 0, n = t; i < 250; i++) {
      n = phaseAt(n, 180);
      if (Math.abs(moon(n).lat) < 1.2) {
        const gap = x => { const m = moon(x), s = sun(x); return Math.acos(Math.min(1, cos(m.lat) * cos(m.lon - s.lon - 180))) / R; };
        let x = n, g = gap(n); for (let y = n - 2 * HR; y < n + 2 * HR; y += 2 * MIN) { const d = gap(y); if (d < g) { g = d; x = y; } }
        const m = moon(x), s = sun(x), px = Math.asin(6378.14 / m.km) / R, r = Math.asin(1737.4 / m.km) / R, um = 1.02 * (0.99834 * px + 0.00244 - Math.asin(695700 / s.km) / R), mag = (um + r - g) / (2 * r);
        if (mag > 0.01 && x > t && height(moon, x, at) > 0) return {t: x, mag};
      }
      n += 25 * DAY;
    }
    return null;
  }

  /* ---------- clocks ---------- */
  const F = {}, dtf = (z, o) => { const k = z + JSON.stringify(o); return F[k] || (F[k] = new Intl.DateTimeFormat(o.lc || 'en-US', Object.assign({timeZone: z}, o))); };
  const parts = (t, z) => { const p = {}; dtf(z, {year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23'}).formatToParts(t).forEach(x => { p[x.type] = +x.value; }); return p; };
  const shift = (t, z) => { const p = parts(t, z); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000; };      // local clock minus universal time
  const clock = (z, y, m, d, h) => { const u = Date.UTC(y, m - 1, d, h || 0); let t = u - shift(u, z); return u - shift(t, z); };
  const dayNo = (t, z) => { const p = parts(t, z); return Date.UTC(p.year, p.month - 1, p.day) / DAY; };

  /* all the facts for a moment t at a place {lat, lon, tz} */
  function facts(t, at) {
    const p = parts(t, at.tz), z = at.tz, from = clock(z, p.year, p.month, p.day), to = clock(z, p.year, p.month, p.day + 1), up = sunUp(at), S = 6 * MIN;
    const sides = (t0, f) => { const a = cross(f, t0 - 12 * HR, t0, 1, S), b = cross(f, t0, t0 + 12 * HR, -1, S); return {a: a && a.t, b: b && b.t, all: !a && !b ? (f(t0) > 0 ? 1 : -1) : 0}; };
    const noon = transit(from + 12 * HR, at, 0), d = sides(noon, up), before = sides(transit(noon - DAY, at, 0), up), long = x => x.all ? (x.all > 0 ? DAY : 0) : (x.b || noon + 12 * HR) - (x.a || noon - 12 * HR);
    const m = moon(t), s = sun(t), E = mod(m.lon - s.lon, 360), within = x => x >= from && x < to ? x : null;
    const ph = [0, 90, 180, 270].map(q => ({q, t: phaseAt(from, q)})), asc = nodeAt(from, 1), desc = nodeAt(from, -1);
    const hit = ph.find(x => within(x.t));
    const r = cross(moonUp(at), from, to, 1, S), q = cross(moonUp(at), from, to, -1, S);
    return {t, from, to, p, noon, high: height(sun, noon, at), midnight: transit(noon + 12 * HR, at, 180), rise: d.a, set: d.b, all: d.all, light: long(d), change: long(d) - long(before), civil: sides(noon, x => height(sun, x, at) + 6),
      sun: s, dec: equator(s, t).dec, season: season(t), moon: m, elong: E, lit: (1 - cos(m.lat) * cos(E)) / 2, phases: ph, hit: hit ? hit.q : null, asc, desc, atAsc: within(asc), atDesc: within(desc), near: apsisAt(t, true), farAt: apsisAt(t, false), moonrise: r && r.t, moonset: q && q.t};
  }
  const phaseName = f => f.hit != null ? {0: 'New moon', 90: 'First quarter', 180: 'Full moon', 270: 'Last quarter'}[f.hit] : f.elong < 90 ? 'Waxing crescent' : f.elong < 180 ? 'Waxing gibbous' : f.elong < 270 ? 'Waning gibbous' : 'Waning crescent';

  const calc = {equator, sidereal, cross, sun, moon, elong, height, quarter, apsis, phaseAt, nodeAt, apsisAt, solarEclipse, lunarEclipse, covered, facts, phaseName, clock, season, EV, nextEv};
  if (typeof document === 'undefined') return {calc};

  /* ---------- the place ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  let CI = null, ciP = null, box = null, away = 0, show = 'earth', timer = null, msg = '', ecl = null;
  const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const cities = () => ciP || (ciP = fetch('data/cities.json').then(r => r.json()).then(j => (CI = j)).catch(() => { ciP = null; return null; }));
  const saved = () => KStore.get('place', null);
  /* what you chose, or the city your time zone is named after */
  function place() {
    const s = saved(); if (s) return s;
    const z = here(), i = CI ? (z in CI.alias ? CI.alias[z] : CI.zones.findIndex(x => x[0] === z)) : -1;
    if (i < 0) return {n: 'Greenwich, London', lat: 51.48, lon: 0, tz: z, guess: 2};
    const c = CI.zones[i]; return {n: c[0].split('/').pop().replace(/_/g, ' '), lat: c[1], lon: c[2], tz: z, guess: 1};
  }
  const choose = p => { KStore.set('place', p); ecl = null; msg = ''; draw(); };
  function locate(b) {
    if (!navigator.geolocation) { msg = 'This browser cannot give a location. Choose a city instead.'; return draw(); }
    b.disabled = true; b.textContent = 'Finding you…';
    navigator.geolocation.getCurrentPosition(g => {
      const lat = +g.coords.latitude.toFixed(2), lon = +g.coords.longitude.toFixed(2); let best = null, d = 1;      // about a kilometre: enough for the times
      (CI ? CI.c : []).forEach(c => { const x = Math.acos(Math.min(1, sin(lat) * sin(c[2]) + cos(lat) * cos(c[2]) * cos(lon - c[3]))) / R; if (x < d) { d = x; best = c; } });
      choose({n: best ? 'Near ' + best[0] : 'Your location', lat, lon, tz: here()});
    }, () => { msg = 'Your location is not available. Allow it in the browser, or choose a city.'; draw(); }, {maximumAge: 36e5, timeout: 15000});
  }
  const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function find(q) { q = plain(q.trim()); if (!q || !CI) return []; const L = CI.c.map((c, i) => [c, i, plain(c[0] + ' ' + c[1])]).filter(x => x[2].includes(q)); return L.sort((a, b) => (b[2].startsWith(q) - a[2].startsWith(q)) || a[1] - b[1]).slice(0, 7); }

  /* ---------- words ---------- */
  const miles = /^en-(US|GB|LR)|^my/.test(navigator.language || '');
  const dist = km => { const x = miles ? km / 1.609344 : km, u = miles ? 'miles' : 'km'; return x >= 1e9 ? (x / 1e9).toFixed(2) + ' billion ' + u : x >= 1e6 ? (x / 1e6).toFixed(1) + ' million ' + u : Math.round(x).toLocaleString('en-US') + ' ' + u; };
  const deg = (x, a, b) => Math.abs(x).toFixed(1) + '° ' + (x < 0 ? b : a), span = ms => { const m = Math.round(ms / MIN); return Math.floor(m / 60) + ' h ' + m % 60 + ' min'; };

  /* ---------- pictures ---------- */
  const N = x => x.toFixed(1);
  const ball = (x, y, r, lit, dark, a) => `<circle cx="${N(x)}" cy="${N(y)}" r="${r}" fill="${dark}"/><path d="M${N(x + r * Math.sin(a * R))} ${N(y + r * Math.cos(a * R))}A${r} ${r} 0 0 0 ${N(x - r * Math.sin(a * R))} ${N(y - r * Math.cos(a * R))}Z" fill="${lit}"/>`;      // the half toward screen angle a is lit
  const texts = (x, y, anchor, L, cls) => L.map((t, i) => `<text x="${N(x)}" y="${N(y + i * 15)}" text-anchor="${anchor}" class="${i === 0 ? 'b' : ''}${cls || ''}">${t}</text>`).join('');
  /* Screen angles: the Earth's place at the December solstice is on the right, and it goes round counterclockwise. */
  function orbit(W, f, z, D) {
    const wide = W > 470, rad = W / 2 - (wide ? 78 : 64), C = W / 2, mr = wide ? 26 : 16, inset = mr + (wide ? 12 : 7);
    const at = (t, dr) => { const s = sun(t), a = s.lon + 180 - 90, r = rad * s.km / AU + (dr || 0); return [C + r * cos(a), C - r * sin(a), a]; };
    const y = f.p.year, path = Array.from({length: 122}, (_, i) => { const p = at(f.t + i * 3 * DAY); return (i ? 'L' : 'M') + N(p[0]) + ' ' + N(p[1]); }).join(''), e = at(f.t), far = (p, d) => Math.hypot(p[0] - e[0], p[1] - e[1]) > d;
    let s = `<svg viewBox="0 0 ${W} ${W}" width="${W}" height="${W}" role="img" aria-label="The Earth on its orbit around the Sun on ${esc(D(f.t))}"><defs><radialGradient id="skg"><stop offset="0" stop-color="#ffd76a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs><path d="${path}Z" class="sko"/>`;
    for (let m = 1; m <= 12; m++) {       // each month begins at a tick, with its name in the middle
      const yy = m < f.p.month - 5 ? y + 1 : m > f.p.month + 6 ? y - 1 : y, t = clock(z, yy, m, 1), a = at(t, -5), b = at(t, 5), q = at(t + 15 * DAY, wide ? 20 : 16);
      s += `<line x1="${N(a[0])}" y1="${N(a[1])}" x2="${N(b[0])}" y2="${N(b[1])}" class="skt"/>`;
      if (far(q, mr + 22)) s += `<text x="${N(q[0])}" y="${N(q[1] + 4)}" text-anchor="middle" class="m${m === f.p.month ? ' on' : ''}">${dtf('UTC', {month: 'short'}).format(Date.UTC(2026, m - 1, 5))}</text>`;
    }
    s += `<line x1="${C}" y1="${C}" x2="${N(e[0])}" y2="${N(e[1])}" class="skl"/><circle cx="${C}" cy="${C}" r="${wide ? 44 : 30}" fill="url(#skg)"/><circle cx="${C}" cy="${C}" r="${wide ? 15 : 10}" fill="#ffd76a"/>`;
    EV.forEach(v => {
      const t = nextEv(v, f.from), p = at(t), q = at(t, -inset + 6), w = at(t, -inset), L = (wide ? [v.n, D(t)].concat(v.s || []) : v.w.concat(D(t))), side = {dec: 'end', per: 'end', jun: 'start', aph: 'start'}[v.k] || 'middle';
      const up = v.k === 'per' || v.k === 'jun' || v.k === 'sep', ty = up ? w[1] - (L.length - 1) * 15 + (v.k === 'sep' ? 0 : 4) : w[1] + (v.k === 'mar' ? 10 : 4);
      s += `<g class="ske" data-ev="${v.k}"><line x1="${N(p[0])}" y1="${N(p[1])}" x2="${N(q[0])}" y2="${N(q[1])}" class="skt"/><circle cx="${N(p[0])}" cy="${N(p[1])}" r="5" class="${v.k === 'per' || v.k === 'aph' ? 'p' : 'q'}"/>${texts(w[0], ty, side, L)}<title>${v.x}</title></g>`;
    });
    const ma = f.moon.lon - 90, mx = e[0] + mr * cos(ma), my = e[1] - mr * sin(ma), o = at(f.t, mr + (wide ? 9 : 5)), c = cos(o[2]), an = c > .35 ? 'start' : c < -.35 ? 'end' : 'middle';
    s += `<circle cx="${N(e[0])}" cy="${N(e[1])}" r="${mr}" class="skm"/>${ball(e[0], e[1], wide ? 10 : 8, '#5aaae8', '#16324a', e[2] + 180)}${ball(mx, my, wide ? 4.5 : 3.5, '#f0ece2', '#55524c', e[2] + 180)}`;
    return s + texts(Math.max(2, Math.min(W - 2, o[0])), o[1] + (sin(o[2]) > .35 ? -14 : sin(o[2]) < -.35 ? 12 : -3), an, ['Earth', D(f.t)], ' on') + '</svg>';
  }
  function lunar(W, f, D) {
    const C = W / 2, rad = W / 2 - 50, sa = f.sun.lon - 90, at = (t, dr) => { const m = moon(t), a = m.lon - 90, r = rad * m.km / 385000 + (dr || 0); return [C + r * cos(a), C - r * sin(a), m.lat]; };
    const P = Array.from({length: 111}, (_, i) => at(f.t + i * 27.4 / 110 * DAY)), half = n => P.slice(1).map((p, i) => (p[2] >= 0) === n ? `M${N(P[i][0])} ${N(P[i][1])}L${N(p[0])} ${N(p[1])}` : '').join('');
    const m = at(f.t), far = C - 18, mk = (t, dr, g, n) => { const p = at(t), q = at(t, dr); return `<g><circle cx="${N(p[0])}" cy="${N(p[1])}" r="3.5" class="${dr > 0 ? 'q' : 'p'}"/><text x="${N(q[0])}" y="${N(q[1] + 5)}" text-anchor="middle" class="g">${g}</text><title>${n}, ${D(t)}</title></g>`; };
    return `<svg viewBox="0 0 ${W} ${W}" width="${W}" height="${W}" role="img" aria-label="The Moon on its orbit around the Earth: ${phaseName(f).toLowerCase()}"><line x1="${C}" y1="${C}" x2="${N(C + far * cos(sa))}" y2="${N(C - far * sin(sa))}" class="skl"/><circle cx="${N(C + far * cos(sa))}" cy="${N(C - far * sin(sa))}" r="9" fill="#ffd76a"/><path d="${half(true)}" class="skn"/><path d="${half(false)}" class="sks"/>
      ${mk(f.asc, 17, '☊', 'Ascending node')}${mk(f.desc, 17, '☋', 'Descending node')}${mk(f.near, -15, 'P', 'Perigee')}${mk(f.farAt, -15, 'A', 'Apogee')}
      ${ball(C, C, 15, '#5aaae8', '#16324a', sa)}<text x="${C}" y="${C + 32}" text-anchor="middle">Earth</text>${ball(m[0], m[1], 10, '#f0ece2', '#55524c', sa)}</svg>`;
  }
  /* the Moon as it looks: lit on the right while it grows in the north, on the left in the south */
  function face(f, south) {
    const r = 30, c = cos(f.elong), grow = f.elong < 180;
    return `<svg viewBox="-32 -32 64 64" width="64" height="64" aria-hidden="true"><circle r="${r}" fill="#3a3834"/><path d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${N(Math.max(.1, Math.abs(c) * r))} ${r} 0 0 ${c > 0 ? 0 : 1} 0 ${-r}Z" fill="#f0ece2"${grow === south ? ' transform="scale(-1 1)"' : ''}/></svg>`;
  }
  /* the 24 hours of the day at the place: night, twilight and daylight */
  function strip(f, at, H) {
    const n = 144, w = f.to - f.from, col = h => h > -0.833 ? '#d9a93f' : h > -6 ? '#7d5a3c' : h > -12 ? '#3f3c52' : h > -18 ? '#25283d' : '#15171f', X = t => (t - f.from) / w * 100; let s = '', last = null, x0 = 0;
    for (let i = 0; i <= n; i++) { const c = i < n ? col(height(sun, f.from + (i + .5) / n * w, at)) : null; if (c !== last) { if (last) s += `<i style="left:${N(x0)}%;width:${N(i / n * 100 - x0 + .1)}%;background:${last}"></i>`; last = c; x0 = i / n * 100; } }
    return `<div class="skd" aria-hidden="true"><div class="skb">${s}<b style="left:${N(X(f.t))}%"></b></div><div class="skh">${[0, 6, 12, 18].map(h => { const t = clock(at.tz, f.p.year, f.p.month, f.p.day, h); return `<span style="left:${N(X(t))}%">${H(t).replace(':00', '')}</span>`; }).join('')}</div></div>`;
  }

  /* ---------- the section ---------- */
  function draw() {
    if (!box || !box.isConnected) return;
    const typing = box.querySelector('.skc') && !box.querySelector('.skc').hidden, at = place(), z = at.tz, now = Date.now(), t = now + away * DAY, f = facts(t, at), south = at.lat < 0;
    const H = x => dtf(z, {hour: 'numeric', minute: '2-digit', lc: undefined}).format(x + 30000), D = x => dtf(z, {month: 'short', day: 'numeric'}).format(x), DY = x => dtf(z, {month: 'short', day: 'numeric', year: 'numeric'}).format(x), DH = x => D(x) + ', ' + H(x);
    const inD = x => { const n = dayNo(x, z) - dayNo(t, z); return n === 0 ? (away ? 'that day' : 'today') : n === 1 ? (away ? 'the next day' : 'tomorrow') : 'in ' + n + ' days'; };
    const more = () => {
    if (!ecl || t < ecl.from || [ecl.s, ecl.l].some(x => x && x.t < t)) ecl = {from: t, s: solarEclipse(t, at), l: lunarEclipse(t, at)};
    const se = f.season, SN = ['Spring', 'Summer', 'Fall', 'Winter'], sn = i => SN[(i + (south ? 2 : 0)) % 4], yd = dayNo(t, z) - Date.UTC(f.p.year, 0, 1) / DAY + 1, yl = (Date.UTC(f.p.year + 1, 0, 1) - Date.UTC(f.p.year, 0, 1)) / DAY;
    const ch = Math.round(f.change / 1000), row = (k, v, s) => `<div><dt>${k}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd></div>`;
    const later = x => dayNo(x, z) !== dayNo(t, z) ? D(x) : '', no = f.all > 0 ? 'The Sun stays up' : 'The Sun stays down';
    const node = f.atAsc ? ['At the ascending node ' + (away ? 'that day' : 'today'), `Crosses going north at ${H(f.atAsc)}`] : f.atDesc ? ['At the descending node ' + (away ? 'that day' : 'today'), `Crosses going south at ${H(f.atDesc)}`]
      : ['Not at a node', `${f.moon.lat > 0 ? 'North' : 'South'} of the Earth's orbital plane. Next: ${f.asc < f.desc ? 'ascending' : 'descending'} node, ${DH(Math.min(f.asc, f.desc))}`];
    const up = EV.map(v => ({t: nextEv(v, t), n: v.n, x: v.x, r: v.rough})).concat([{t: phaseAt(t, 0), n: 'New moon'}, {t: phaseAt(t, 180), n: 'Full moon'}]).sort((a, b) => a.t - b.t).slice(0, 5)
      .concat(ecl.l ? {t: ecl.l.t, y: 1, n: (ecl.l.mag >= 1 ? 'Total' : 'Partial') + ' lunar eclipse', x: 'The next one you can see from here, at its deepest.'} : [], ecl.s ? {t: ecl.s.t, y: 1, n: 'Solar eclipse', x: `The next one you can see from here: about ${Math.max(1, Math.min(100, Math.round(ecl.s.c * 100)))}% of the Sun is covered. Never look at it without eclipse glasses.`} : []);
    const zn = (dtf(z, {timeZoneName: 'short'}).formatToParts(t).find(x => x.type === 'timeZoneName') || {}).value || z;
    return {se, sn, yd, yl, ch, row, later, no, node, up, zn};
    };
    const old = box.querySelector('#skr'), drag = old && document.activeElement === old;
    const top = `<h2>The sky</h2><div class="chips skv">${[['earth', 'Earth and Moon'], ['planets', 'Planets'], ['tonight', 'Tonight\'s sky']].map(([k, n]) => `<button class="chip${show === k ? ' on' : ''}" data-view="${k}" aria-pressed="${show === k}">${n}</button>`).join('')}</div><div class="skp"><span><b>${esc(at.n)}</b> · ${deg(at.lat, 'N', 'S')}, ${deg(at.lon, 'E', 'W')}${at.guess ? ` · <i>${at.guess === 1 ? 'guessed from your time zone' : 'no location yet'}</i>` : ''}</span><button class="ic" data-sk="me">Use my location</button><button class="ic" data-sk="city">Choose a city</button></div>
      <div class="skc" hidden><input class="in" id="skq" aria-label="City" placeholder="Type a city" autocomplete="off"><div id="skl"></div></div>${msg ? `<p class="note">${esc(msg)}</p>` : ''}`;
    const when = `<b>${dtf(z, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'}).format(t)}</b>${away ? '' : `, ${H(t - 30000)}`}`;
    if (!box.querySelector('.skg')) box.innerHTML = `<div id="skt"></div><div class="skw"><span id="skx"></span><input type="range" id="skr" min="-183" max="366" step="1" aria-label="Day to show"><button class="ic" data-sk="now">Back to today</button></div><div id="skve"><div class="skg"><figure><div id="sko"></div><figcaption class="note">The Earth's orbit, seen from above the North Pole. It goes counterclockwise. Tap a label to go to that day. The shape of the orbit is real; the Sun, Earth and Moon are drawn far too big.</figcaption></figure><figure><div id="skn"></div><figcaption class="note" id="skk"></figcaption></figure></div><div id="skf"></div></div><div id="skvp"></div><div id="skvt"></div>`;
    if (!typing || msg) box.querySelector('#skt').innerHTML = top;
    const $ = s => box.querySelector(s), w = e => Math.max(240, Math.floor(e.clientWidth));
    $('#skx').innerHTML = when; if (!drag) $('#skr').value = away; $('[data-sk="now"]').style.visibility = away ? '' : 'hidden';
    [['earth', '#skve'], ['planets', '#skvp'], ['tonight', '#skvt']].forEach(x => { $(x[1]).hidden = show !== x[0]; });
    if (show !== 'earth') {
      const early = !away && t < (f.rise || f.noon - 6 * HR);      // before sunrise it is still last night
      return Stars[show]($(show === 'planets' ? '#skvp' : '#skvt'), {t, at, away, H, D, DY, dist, noon: f.noon - (early ? DAY : 0), night: away ? 'The night of ' + D(t) : 'Tonight', phase: phaseName(f), lit: f.lit, moonFace: face(f, south)});
    }
    const {se, sn, yd, yl, ch, row, later, no, node, up, zn} = more();
    $('#sko').innerHTML = orbit(Math.max(343, Math.min(600, w($('#sko')))), f, z, D); $('#skn').innerHTML = lunar(Math.min(340, w($('#skn'))), f, D);
    $('#skk').innerHTML = `The Moon's orbit, seen the same way. The yellow dot is the direction of the Sun. Solid: north of the Earth's orbital plane. Dashed: south of it.<span class="sky1"><span><b>☊</b> Ascending node, ${D(f.asc)}</span><span><b>☋</b> Descending node, ${D(f.desc)}</span><span><b>P</b> Perigee, closest, ${D(f.near)}</span><span><b>A</b> Apogee, farthest, ${D(f.farAt)}</span></span>`;
    $('#skf').innerHTML = `<div class="skfs"><section><h3>The day <small>local time, ${esc(zn)}</small></h3>${strip(f, at, H)}<dl>
        ${row('Sunrise', f.rise ? H(f.rise) : no, f.civil.a ? 'First light ' + H(f.civil.a) : '')}${row('Noon', H(f.noon), `Sun at its highest, ${f.high.toFixed(0)}° ${f.high < 0 ? '(below the horizon)' : 'up'}`)}${row('Sunset', f.set ? H(f.set) : no, [f.set && later(f.set), f.civil.b ? 'Last light ' + H(f.civil.b) : ''].filter(Boolean).join(' · '))}${row('Midnight', H(f.midnight), ['Sun at its lowest', later(f.midnight)].filter(Boolean).join(' · '))}
        ${row('Daylight', span(f.light), Math.abs(ch) < 1 ? 'Same as the day before' : `${Math.abs(ch) >= 60 ? Math.floor(Math.abs(ch) / 60) + ' min ' : ''}${Math.abs(ch) % 60} s ${ch > 0 ? 'longer' : 'shorter'} than the day before`)}</dl></section>
      <section><h3>The year</h3><dl>${row('Month', dtf(z, {month: 'long'}).format(t), `Day ${yd} of ${yl}`)}${row('Season', sn(se.i), `In the ${south ? 'southern' : 'northern'} hemisphere. ${sn(se.i + 1)} starts ${DH(se.to)}`)}${row('Sun overhead at', deg(f.dec, 'N', 'S'), 'Between the tropics, 23.4° north and south')}${row('Distance to the Sun', dist(f.sun.km))}</dl></section>
      <section><h3>The Moon</h3><div class="skmn">${face(f, south)}<div><b>${phaseName(f)}</b><small>${Math.round(f.lit * 100)}% lit</small></div></div><dl>${row('Node', node[0], node[1])}${row('Moonrise', f.moonrise ? H(f.moonrise) : 'None this day')}${row('Moonset', f.moonset ? H(f.moonset) : 'None this day')}${row('Distance', dist(f.moon.km))}</dl></section>
      <section><h3>Coming up</h3><ul>${up.map(x => `<li><b>${x.n}</b><span>${x.y ? DY(x.t) + ', ' + H(x.t) : (x.r ? D(x.t) + ', about ' + dtf(z, {hour: 'numeric'}).format(x.t + 30 * MIN) : DH(x.t)) + ' · ' + inD(x.t)}</span>${x.x ? `<small>${x.x}</small>` : ''}</li>`).join('')}</ul></section></div>
      <p class="note">Sunrise and sunset are for a flat horizon. Worked out on your device; your location is not sent anywhere or synced.</p>`;
  }
  let frame = 0; const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
  function wire() {
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-sk]'), ev = e.target.closest('[data-ev]'), c = e.target.closest('[data-city]');
      if (ev) { const z = place().tz, v = EV.find(x => x.k === ev.dataset.ev), t = nextEv(v, clock(z, ...(p => [p.year, p.month, p.day])(parts(Date.now() + away * DAY, z)))); away = Math.max(-183, Math.min(366, dayNo(t, z) - dayNo(Date.now(), z))); return draw(); }
      if (c) { const x = CI.c[+c.dataset.city]; box.querySelector('.skc').hidden = true; return choose({n: x[0] + ', ' + x[1], lat: x[2], lon: x[3], tz: CI.zones[x[4]][0]}); }
      const v = e.target.closest('[data-view]'); if (v) { show = v.dataset.view; return draw(); }
      if (window.Stars && Stars.act(e)) return draw();
      if (!b) return;
      if (b.dataset.sk === 'now') { away = 0; draw(); }
      if (b.dataset.sk === 'me') locate(b);
      if (b.dataset.sk === 'city') { const c = box.querySelector('.skc'); c.hidden = !c.hidden; if (!c.hidden) c.querySelector('input').focus(); }
    });
    box.addEventListener('input', e => {
      if (window.Stars && Stars.act(e)) return soon();
      if (e.target.id === 'skr') { away = +e.target.value; soon(); }
      if (e.target.id === 'skq') { const L = find(e.target.value); box.querySelector('#skl').innerHTML = L.map(([c, i]) => `<button data-city="${i}">${esc(c[0])} <small>${esc(c[1])}</small></button>`).join('') || (e.target.value.trim() ? '<p class="note">Not in the list. Try the nearest big city, or use your location.</p>' : ''); }
    });
    box.addEventListener('keydown', e => { if (e.target.id === 'skq' && e.key === 'Enter') { const b = box.querySelector('[data-city]'); if (b) b.click(); } });
  }
  let size = null;
  function mount(el) {
    box = el; wire(); el.style.minHeight = '600px';
    const io = new IntersectionObserver(x => {
      if (!x.some(i => i.isIntersecting)) return;
      io.disconnect(); cities().then(() => {
        if (box !== el || !el.isConnected) return;
        el.style.minHeight = ''; draw();
        let w = el.clientWidth; if (size) size.disconnect(); size = new ResizeObserver(() => { if (el.clientWidth && Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; soon(); } }); size.observe(el);
      });
    }, {rootMargin: '500px'});
    io.observe(el);
    clearInterval(timer); timer = setInterval(() => { if (!el.isConnected) return clearInterval(timer); if (!away && el.offsetParent && el.querySelector('.skg')) draw(); }, MIN);
  }
  return {mount, calc};
})();
