/* Compares sky.js with published values. Run: node tools/check_sky.js
   Moon: the worked example 47.a in Meeus. Seasons and lunar phases: USNO / LINZ / timeanddate. Perihelion and aphelion: IMCCE, USNO. Planets: JPL Horizons. */
global.window = {};
require('../sky.js');
const C = window.Sky.calc, U = s => Date.parse(s + 'Z'), iso = t => new Date(t).toISOString().slice(0, 16); let bad = 0;
const near = (n, got, want, min) => { const d = (got - U(want)) / 6e4, ok = Math.abs(d) <= min; if (!ok) bad++; console.log((ok ? 'ok   ' : 'WRONG'), n.padEnd(26), iso(got), 'published', want, d.toFixed(1) + ' min'); };
const num = (n, got, want, tol) => { const ok = Math.abs(got - want) <= tol; if (!ok) bad++; console.log((ok ? 'ok   ' : 'WRONG'), n.padEnd(26), got.toFixed(5), 'published', want); };
// 1992 April 12, 0h dynamical time: apparent longitude 133.167265, latitude -3.229126, distance 368409.7 km
const m = C.moon(U('1992-04-12T00:00') - 69200); num('Moon longitude', m.lon, 133.167265, .001); num('Moon latitude', m.lat, -3.229126, .0001); num('Moon distance, km', m.km, 368409.7, 1);
const s = C.sun(U('1992-10-13T00:00') - 69200); num('Sun longitude', s.lon, 199.90895, .001);      // example 25.a
near('September equinox 2026', C.quarter(2026, 2), '2026-09-23T00:05', 2); near('December solstice 2026', C.quarter(2026, 3), '2026-12-21T20:50', 2);
near('March equinox 2027', C.quarter(2027, 0), '2027-03-20T20:25', 2); near('June solstice 2027', C.quarter(2027, 1), '2027-06-21T14:11', 2);
near('Perihelion 2026', C.apsis(2026, false), '2026-01-03T17:16', 35); near('Aphelion 2026', C.apsis(2026, true), '2026-07-06T17:30', 35); near('Perihelion 2027', C.apsis(2027, false), '2027-01-03T02:33', 35);
const d = U('2026-12-02T00:00');
near('New moon', C.phaseAt(d, 0), '2026-12-09T00:52', 4); near('First quarter', C.phaseAt(d, 90), '2026-12-17T05:43', 4); near('Full moon', C.phaseAt(d, 180), '2026-12-24T01:28', 4); near('Last quarter', C.phaseAt(d, 270), '2026-12-30T18:59', 4);
// planets seen from the center of the Earth: right ascension, declination (degrees), distance (AU), from JPL Horizons
require('../stars.js'); const S = window.Stars.calc;
Object.entries({mercury: [242.13883, -20.36536, 1.33494], venus: [211.77775, -10.3661, .48215], mars: [157.50389, 12.14625, 1.10757], jupiter: [149.50355, 13.29692, 4.9121], saturn: [8.29465, .80059, 9.01576], uranus: [61.12472, 20.63933, 18.47068], neptune: [2.03795, -.63521, 29.61133]}).forEach(([k, v]) => {
  const t = U('2026-12-09T00:00'), x = S.planet(S.P.find(p => p.k === k), t), q = C.equator(x, t); num(k + ' right ascension', q.ra, v[0], .1); num(k + ' declination', q.dec, v[1], .1); num(k + ' distance', x.km / 149597870.7, v[2], v[2] * .001);
});
module.exports = {C, U, iso}; console.log(bad ? bad + ' wrong' : 'all right');
