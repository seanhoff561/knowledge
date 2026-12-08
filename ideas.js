/* Ideas that are easier to see than to read: the Moon's phases, the seasons, curved spacetime and the double slit.
   Same format as machines.js. The viewer's light follows the camera, so whatever the Sun lights here is drawn
   unlit, with a dark see-through half (night) laid over the side that faces away. */
(function () {
  if (!window.Models) return;
  const PI = Math.PI, TAU = PI * 2;
  const part = (id, n, job, d, also, o) => Object.assign({id, n, job, d, also: also || []}, o);
  const low = s => s[0].toLowerCase() + s.slice(1);
  /* the half of a ball that faces (x, z), as a dark cover */
  const night = (T, k, r, x, z, a) => { const m = k.mesh(new T.SphereGeometry(r * 1.02, 40, 24, 0, PI), new T.MeshBasicMaterial({color: 0x04060c, transparent: true, opacity: a, depthWrite: false, side: T.DoubleSide})); m.rotation.y = Math.atan2(x, z); return m; };
  const earthMap = T => { const t = new T.TextureLoader().load('data/tex/earth-2k.jpg', () => {}); t.encoding = T.sRGBEncoding; return new T.MeshBasicMaterial({map: t}); };
  const sunlight = (T, k, x0, x1, zs, y) => k.group(zs.map(z => { const c = k.glow(0x8a6a2c); return k.group(k.cyl(.025, Math.abs(x1 - x0) - .3, c, 'x', {x: (x0 + x1) / 2, y, z, seg: 8}), (() => { const p = k.cyl(.12, .34, c, 'y', {r2: 0, seg: 14}); p.rotation.z = PI / 2; return k.put(p, x1, y, z); })()); }));

  /* ---------- the Moon's phases ---------- */
  const PH = [['new', 'New moon'], ['wxc', 'Waxing crescent'], ['fq', 'First quarter'], ['wxg', 'Waxing gibbous'], ['full', 'Full moon'], ['wng', 'Waning gibbous'], ['lq', 'Last quarter'], ['wnc', 'Waning crescent']];
  /* the Moon as seen from the north of Earth, i eighths of the way from new to new */
  function disc(T, i) {
    const cv = document.createElement('canvas'), s = 128, R = 58, x = cv.getContext('2d'); cv.width = cv.height = s; const c = Math.cos(i * PI / 4), side = i < 4 ? 1 : -1;
    const at = (f, y) => [64 + f * R * Math.sqrt(Math.max(0, 1 - y * y)), 64 + y * R];
    x.fillStyle = '#20242e'; x.beginPath(); x.arc(64, 64, R, 0, 7); x.fill();
    if (i) { x.fillStyle = '#f1eee4'; x.beginPath(); for (let j = 0; j <= 40; j++) x.lineTo(...at(side, j / 20 - 1)); for (let j = 40; j >= 0; j--) x.lineTo(...at(side * c, j / 20 - 1)); x.fill();
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(110,108,100,.28)'; [[48, 42, 13], [76, 38, 10], [44, 66, 15], [82, 62, 9], [66, 88, 8]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }); }
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; return t;
  }
  Models.add({id: 'phases', rel: 'space-sun-earth-moon', n: 'The Moon’s phases', d: 'Say which phase it is, then find where the Moon must be.', view: {yaw: 0, pitch: 1.02, pad: 1},
    ask: 'Which phase is this? Type its name.', say: p => 'the ' + low(p.n).replace(/^the /, ''),
    build(T, k) {
      const root = k.group(), parts = {}, R = 4;
      const earth = k.ball(.95, earthMap(T), 0, 0, 0, 40); root.add(earth, night(T, k, .95, -1, 0, .78));
      const sun = k.group(k.ball(1.5, k.glow(0xffd060), 10.6, 0, 0, 40), k.put(k.mesh(new T.SphereGeometry(1.9, 36, 24), k.ghost(0xffb040, .9)), 10.6, 0, 0)); root.add(sun); parts.sun = sun; parts.earth = earth;
      root.add(sunlight(T, k, 9, 7.4, [-3.4, -1.7, 1.7, 3.4], 0));
      root.add(new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length: 97}, (_, j) => new T.Vector3(R * Math.cos(j / 48 * PI), 0, R * Math.sin(j / 48 * PI)))), new T.LineBasicMaterial({color: 0x3a4250})));
      PH.forEach(([id], i) => {
        const a = i * PI / 4, x = Math.cos(a), z = -Math.sin(a), m = k.ball(.5, k.glow(0xe9e6dc), x * R, 0, z * R, 32), n = night(T, k, .5, -1, 0, .9); n.position.copy(m.position); root.add(m, n);
        const f = k.mesh(new T.CircleGeometry(.86, 40), new T.MeshBasicMaterial({map: disc(T, i), side: T.DoubleSide})); f.rotation.x = -PI / 2; k.put(f, x * 6.1, 0, z * 6.1); root.add(f); parts[id] = [m, f];
      });
      return {root, parts};
    },
    parts: [
      part('new', 'New moon', 'The Moon is between us and the Sun, so its lit half faces away from us', 'You cannot see it. It rises and sets with the Sun. Only now can there be a solar eclipse, when the three line up exactly.', ['New'], {g: 'New_moon'}),
      part('wxc', 'Waxing crescent', 'A thin slice on the right is lit, low in the west after sunset', 'The lit part grows each evening. The rest often glows faintly: that is sunlight reflected off Earth.', ['Crescent, waxing', 'Young moon'], {g: 'Lunar_phase'}),
      part('fq', 'First quarter', 'One week after new moon, the right half is lit', 'It is called a quarter because the Moon has gone a quarter of the way around. It is high in the south at sunset.', ['1st quarter', 'Half moon'], {g: 'Lunar_phase'}),
      part('wxg', 'Waxing gibbous', 'More than half is lit, and it is still growing', 'Gibbous means humped. It is up for most of the evening and night.', ['Gibbous, waxing'], {g: 'Lunar_phase'}),
      part('full', 'Full moon', 'Earth is between the Sun and the Moon, and we see the whole lit half', 'It rises at sunset and sets at sunrise. Only now can there be a lunar eclipse. Usually the Moon passes a little above or below Earth’s shadow.', ['Full'], {g: 'Full_moon'}),
      part('wng', 'Waning gibbous', 'More than half is lit, and it is shrinking', 'It rises later each evening, about 50 minutes a day.', ['Gibbous, waning'], {g: 'Lunar_phase'}),
      part('lq', 'Last quarter', 'Three weeks after new moon, the left half is lit', 'It rises around midnight and is still in the sky in the morning.', ['Third quarter', '3rd quarter'], {g: 'Lunar_phase'}),
      part('wnc', 'Waning crescent', 'A thin slice on the left is lit, low in the east before sunrise', 'A few days later it is new again. The whole round takes 29.5 days, which is where months come from.', ['Crescent, waning', 'Old moon'], {g: 'Lunar_phase'}),
      part('sun', 'The Sun', null, 'It always lights exactly half of the Moon and half of Earth. It is really 400 times as far away as the Moon.', [], {g: 'Sun'}),
      part('earth', 'Earth', null, 'You are here. The side turned away from the Sun has night. Stand on it in your mind and look at each Moon in turn.', [], {g: 'Earth'})],
    steps: [{n: 'Half of it is always lit', d: 'Look at the inner ring of Moons. Each one is bright on the side toward the Sun. That never changes.', ids: ['sun', 'new', 'fq', 'full', 'lq']}, {n: 'We see it from the middle', d: 'The discs on the outside show what you see from the north of Earth. At new moon the lit half faces away from you. At full moon it faces you.', ids: ['new', 'full', 'earth']}, {n: 'Growing: the right side is lit', d: 'For two weeks the Moon moves from new to full, and you see a little more of the lit half each evening.', ids: ['wxc', 'fq', 'wxg']}, {n: 'Shrinking: the left side is lit', d: 'For the next two weeks you see less each night, until it is new again.', ids: ['wng', 'lq', 'wnc']}],
    world: 'Nearly every old calendar began with the Moon, and the Muslim, Jewish and Chinese ones still follow it. South of the equator the picture is upside down: the left side is lit while the Moon grows.',
    links: [['Seasons, the Moon and tides: the subject', '#learn/subject/space-sun-earth-moon'], ['How the Moon formed', '#t-e-moon-impact'], ['Why there are seasons', '#learn/3d/seasons']], note: 'Not to scale. If Earth were a basketball, the Moon would be a tennis ball about 7 meters away.',
    origin: {q: 'Anaxagoras explains that the Moon shines with light from the Sun', n: 'Athens', ll: [23.73, 37.98], y: -450, g: 'Anaxagoras', d: 'Anaxagoras taught in Athens in the 400s BC that the Moon is a body of earth lit by the Sun, and used that to explain eclipses. He was put on trial for saying that the Sun is a burning rock.'}
  });

  /* ---------- the seasons ---------- */
  const SE = [['jun', 1, 0], ['sep', 0, -1], ['dec', -1, 0], ['mar', 0, 1]], TILT = 23.4 * PI / 180;
  Models.add({id: 'seasons', rel: 'space-sun-earth-moon', n: 'Solstices, equinoxes and seasons', d: 'Say which point of the year it is, then find it on Earth’s path.', view: {yaw: 0, pitch: .62, pad: .88},
    ask: 'Which point of the year is this? Type its name.', say: p => 'the ' + (/^(June|Sept|Dec|March)/.test(p.n) ? p.n : low(p.n).replace(/^the /, '')),
    build(T, k) {
      const root = k.group(), parts = {}, R = 6.6, balls = [];
      const sun = k.group(k.ball(1.35, k.glow(0xffd060), 0, 0, 0, 40), k.mesh(new T.SphereGeometry(1.75, 36, 24), k.ghost(0xffb040, .9))); root.add(sun); parts.sun = sun;
      root.add(new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length: 121}, (_, j) => new T.Vector3(R * Math.cos(j / 60 * PI), 0, R * Math.sin(j / 60 * PI)))), new T.LineBasicMaterial({color: 0x4a5262})));
      [.5, 1.5, 2.5, 3.5].forEach(q => { const a = q * PI / 2, p = k.cyl(.16, .5, k.glow(0x6b7486), 'y', {r2: 0, seg: 16}); p.rotation.set(PI / 2, 0, PI - a, 'YXZ'); p.lookAt(0, 0, 0); p.position.set(R * Math.cos(a), 0, -R * Math.sin(a)); const d = new T.Vector3(-Math.sin(a), 0, -Math.cos(a)); p.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d); root.add(p); });
      SE.forEach(([id, x, z]) => {
        const b = k.ball(1.15, earthMap(T), 0, 0, 0, 44), lean = k.group(b, k.cyl(.035, 3.5, k.glow(0xd86a5a), 'y', {seg: 10}), k.ball(.11, k.glow(0xd86a5a), 0, 1.75, 0, 14), k.ring(1.165, .014, k.glow(0xe8c25a), 'y')); lean.rotation.z = TILT; balls.push(b);
        const g = k.put(k.group(lean), x * R, 0, z * R), n = night(T, k, 1.15, x, z, .74); n.position.copy(g.position); root.add(g, n); parts[id] = g;
      });
      return {root, parts, tick: dt => balls.forEach(b => { b.rotation.y += dt * .7; })};
    },
    parts: [
      part('jun', 'June solstice', 'The north leans toward the Sun as far as it can: its longest day, and the south’s shortest', 'Around June 21. The Sun is straight above the Tropic of Cancer. North of the Arctic Circle it does not set. Summer begins in the north and winter in the south.', ['June', 'Summer solstice', 'Northern summer solstice', 'The June solstice'], {g: 'Summer_solstice'}),
      part('sep', 'September equinox', 'Earth leans sideways to the Sun, and fall begins in the north', 'Around September 22. The Sun is straight above the equator, day and night are about equal, and the Sun rises due east.', ['September', 'Autumnal equinox', 'Fall equinox', 'Autumn equinox'], {g: 'September_equinox'}),
      part('dec', 'December solstice', 'The north leans away from the Sun as far as it can: its shortest day, and the south’s longest', 'Around December 21. The Sun is straight above the Tropic of Capricorn. North of the Arctic Circle it does not rise. From now on the days in the north grow longer.', ['December', 'Winter solstice', 'Northern winter solstice'], {g: 'Winter_solstice'}),
      part('mar', 'March equinox', 'Earth leans sideways to the Sun, and spring begins in the north', 'Around March 20. Day and night are about equal everywhere. At the North Pole the Sun comes up and stays up for six months. Easter and the Persian New Year are tied to this day.', ['March', 'Vernal equinox', 'Spring equinox'], {g: 'March_equinox'}),
      part('sun', 'The Sun', null, 'It is about 150 million km away all year. Earth is slightly closer in January than in July, so distance does not make the seasons.', [], {g: 'Sun'})],
    steps: [{n: 'The axis always leans the same way', d: 'Follow the red rods. All four lean to the left, toward the same stars, by 23.4 degrees. Only Earth’s place changes.', ids: ['jun', 'sep', 'dec', 'mar']}, {n: 'June solstice', d: 'On this side of the Sun, leaning left means leaning toward it. The north gets more than 12 hours of light, from higher in the sky.', ids: ['jun']}, {n: 'September equinox', d: 'Three months later the lean is sideways. Both halves get the same light. The line between day and night runs through the poles.', ids: ['sep']}, {n: 'December solstice', d: 'Now the same lean points away from the Sun. The north has short days and low Sun, and the south has summer.', ids: ['dec']}, {n: 'March equinox', d: 'Sideways again. The days are equal, and in the north they are getting longer at their fastest.', ids: ['mar']}],
    world: 'Where you live decides how much this matters. On the equator a day lasts about 12 hours all year. In New York it goes from about 9 to 15 hours, in Stockholm from 6 to 18.5. That is why northern countries tried daylight saving time and tropical ones did not.',
    links: [['Seasons, the Moon and tides: the subject', '#learn/subject/space-sun-earth-moon'], ['Stonehenge', '#t-h-stonehenge'], ['The Moon’s phases', '#learn/3d/phases']], note: 'Sizes and distances are not to scale. The yellow ring is the equator. Earth’s path is drawn as a circle, and it very nearly is one.',
    origin: {q: 'Eratosthenes uses the Sun at the June solstice to measure Earth', n: 'Alexandria', ll: [29.92, 31.2], y: -240, g: 'Eratosthenes', d: 'At noon on the June solstice the Sun shone straight down in Syene, in southern Egypt, and at an angle in Alexandria. From the difference Eratosthenes worked out the size of Earth.'}
  });

  /* ---------- curved spacetime ---------- */
  const dent = r => -4.4 / Math.sqrt(r * r + 1.5) + .42;
  Models.add({id: 'spacetime', rel: 'phys-general', n: 'Curved spacetime', d: 'Say what each part shows, then find it.', view: {yaw: .5, pitch: .58, pad: .84},
    build(T, k) {
      const root = k.group(), parts = {}, N = 28, H = 8, L = [], y = (x, z) => dent(Math.hypot(x, z));
      for (let i = 0; i <= N; i++) for (let j = 0; j < N * 2; j++) { const a = -H + i / N * H * 2, b = -H + j / N * H, c = -H + (j + 1) / N * H; L.push(a, y(a, b), b, a, y(a, c), c, b, y(b, a), a, c, y(c, a), a); }
      root.add(new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(L, 3)), new T.LineBasicMaterial({color: 0x5f7fae})));
      const g = new T.PlaneGeometry(H * 2, H * 2, 64, 64); g.rotateX(-PI / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, y(P.getX(i), P.getZ(i)) - .03); g.computeVertexNormals();
      const sheet = k.mesh(g, k.mat(0x22406e, {side: T.DoubleSide, transparent: true, opacity: .55})); root.add(sheet); parts.sheet = sheet;
      const star = k.group(k.ball(1.02, k.glow(0xffc24a), 0, 0, 0, 40), k.mesh(new T.SphereGeometry(1.3, 36, 24), k.ghost(0xffb040, .8))); k.put(star, 0, dent(0) + 1.1, 0); root.add(star); parts.star = star;
      const planet = k.ball(.3, k.mat(0x4a9ad8), 4.1, y(4.1, 0) + .3, 0, 24); root.add(planet); parts.planet = planet;
      root.add(new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length: 97}, (_, j) => new T.Vector3(4.1 * Math.cos(j / 48 * PI), dent(4.1) + .05, 4.1 * Math.sin(j / 48 * PI)))), new T.LineBasicMaterial({color: 0x9fc4ee})));
      // light that comes in straight and leaves turned toward the star
      const ray = Array.from({length: 17}, (_, i) => { const x = -8 + i, z = -2.3 + (x < -3 ? 0 : x > 3 ? .42 * (x - 3) + .75 : .0208 * (x + 3) * (x + 3)); return [x, y(x, z) + .14, z]; });
      const light = k.tube(ray, .06, k.glow(0xfff0b0)); root.add(light); parts.light = light; root.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(Array.from({length: 24}, (_, i) => new T.Vector3(-4 + i * .5, y(-4 + i * .5, -2.3) + .14, -2.3))), new T.LineBasicMaterial({color: 0x8a8468})));
      const clock = (x, z) => { const hand = k.group(k.box(.05, .42, .05, k.glow(0xe05a4a), 0, .19, .07)), c = k.group(k.cyl(.6, .1, k.mat(0xe8e4d8), 'z', {seg: 40}), k.ring(.6, .06, k.metal(), 'z'), [0, 1, 2, 3].map(i => k.box(.05, .12, .04, k.mat(0x33363c), .46 * Math.sin(i * PI / 2), .46 * Math.cos(i * PI / 2), .06)), hand); k.put(c, x, y(x, z) + .75, z); c.rotation.y = .5; root.add(c); return [c, hand]; };
      const [nc, nh] = clock(-1.1, 2), [fc, fh] = clock(-6.6, 6.4); parts.near = nc; parts.far = fc; let t = 0;
      return {root, parts, tick: dt => { t += dt; const a = t * .8; k.put(planet, 4.1 * Math.cos(a), dent(4.1) + .3, -4.1 * Math.sin(a)); fh.rotation.z = -t * 1.6; nh.rotation.z = -t * 1.05; }};
    },
    parts: [
      part('star', 'The star', 'Its mass and energy bend what is around it', 'Any mass does this: the Sun, Earth, you. The more mass in the smaller space, the stronger the curve. Squeezed enough, a star becomes a black hole.', ['Star', 'Sun', 'Mass', 'The Sun'], {g: 'Einstein_field_equations'}),
      part('sheet', 'Curved spacetime', 'It tells everything how to move, and takes the place of Newton’s pull', 'The sheet stands for curved space. The two clocks show the other half, curved time. Things in free fall go as straight as they can through it, and the curve makes those paths bend.', ['Spacetime', 'Space-time', 'Space', 'Sheet'], {g: 'Spacetime'}),
      part('planet', 'The planet', 'It goes as straight as it can and still ends up going around', 'No rope and no push. An orbit is what a straight path looks like in curved spacetime. You feel nothing in free fall, just as astronauts do.', ['Planet', 'Orbit', 'Earth'], {g: 'Geodesics_in_general_relativity'}),
      part('light', 'The light ray', 'It has no mass, and its path bends all the same', 'Compare it with the dim straight line. The bending of starlight near the Sun, measured in the eclipse of 1919, made Einstein famous. Whole galaxies act as lenses in this way.', ['Light', 'Ray', 'Beam', 'Starlight'], {g: 'Gravitational_lens'}),
      part('near', 'The near clock', 'It runs slower, because it is deeper in the curve', 'Time itself goes slower close to a mass. On Earth the difference between floor and ceiling is tiny, but the best clocks can measure it.', ['Near clock', 'Slow clock', 'Clock near the star'], {g: 'Gravitational_time_dilation'}),
      part('far', 'The far clock', 'It runs faster, because spacetime is nearly flat there', 'Satellite clocks run about 38 millionths of a second a day fast. Without a correction, GPS would be wrong by kilometers within a day.', ['Far clock', 'Fast clock', 'Clock far from the star'], {g: 'Error_analysis_for_the_Global_Positioning_System'})],
    say: p => low(p.n),
    steps: [{n: 'Mass curves spacetime', d: 'Far from the star the grid is flat. Near it the lines are bent.', ids: ['star', 'sheet']}, {n: 'The curve tells things how to move', d: 'The planet follows the straightest path there is, again and again around the star.', ids: ['sheet', 'planet']}, {n: 'Light bends too', d: 'Light takes the straightest path as well, and comes out pointing a little toward the star.', ids: ['light']}, {n: 'And time slows down', d: 'Watch the two clocks. This is the most important part: for slow things, such as an apple, nearly all of gravity is time running at different speeds.', ids: ['near', 'far']}],
    world: 'You use this theory when your phone finds its way. It also predicted an expanding universe, years before it was seen, and black holes and ripples in spacetime, decades before anyone found them.',
    links: [['General relativity: the subject', '#learn/subject/phys-general'], ['The black hole era', '#t-c-blackholes'], ['How the universe began', '#learn/subject/space-origins']], note: 'This is a picture, not the theory. Real spacetime does not bend downward into anything, nothing rolls on it, and the curve is in all directions and in time. All effects are drawn far too strong.',
    origin: {q: 'Einstein presents the equations of general relativity', n: 'Berlin', ll: [13.4, 52.52], y: 1915, g: 'General_relativity', d: 'On November 25, 1915, in Berlin, Einstein gave the Prussian Academy the final form of his equations, after eight years of work and several wrong turns.'}
  });

  /* ---------- the double slit ---------- */
  Models.add({id: 'slits', rel: 'phys-quantum', n: 'The double slit', d: 'Say what each part shows, then find it.', view: {yaw: -.62, pitch: .72, pad: .74}, say: p => low(p.n),
    build(T, k) {
      const root = k.group(), parts = {}, S = .62, W = 1.3, X = 6, M = 900, R = i => { const s = Math.sin(i * 127.1 + 11.3) * 43758.5453; return s - Math.floor(s); };
      const gun = k.group(k.cyl(.5, 1.5, k.metal(0x7d8794), 'x', {x: -6.4}), k.cyl(.2, .7, k.metal(0xb8c0c8), 'x', {x: -5.4})); root.add(gun); parts.gun = gun;
      const wall = k.mat(0x8b7f70, {transparent: true, opacity: .62}), hw = 3.4, gap = .26, mid = S * 2 - gap, side = hw - S - gap / 2;
      const bar = k.group(k.box(.16, 3.4, mid, wall, 0, 0, 0), k.box(.16, 3.4, side, wall, 0, 0, S + gap / 2 + side / 2), k.box(.16, 3.4, side, wall, 0, 0, -(S + gap / 2 + side / 2)), [1, -1].map(q => k.box(.16, .5, hw * 2, wall, 0, q * 1.95, 0)), [S, -S].map(z => k.box(.05, 3.4, gap * .7, k.glow(0xbfe2ff), 0, 0, z))); root.add(bar); parts.bar = bar;
      // waves that spread from the source and then from each slit
      const wm = new T.MeshBasicMaterial({color: k.lin(0x4f9be0), transparent: true, opacity: .6, depthWrite: false}), arc = (x, z, from, len) => { const g = new T.TorusGeometry(1, .012, 8, 40, len); g.rotateZ(from); g.rotateX(PI / 2); return k.mesh(g, wm, x, 0, z); };
      const wave = k.group(), A = [], B = []; for (let i = 0; i < 6; i++) { const a = arc(-5, 0, -.5, 1); A.push(a); [S, -S].forEach(z => { const b = arc(.1, z, -1.1, 2.2); B.push([b, i]); wave.add(b); }); wave.add(a); } root.add(wave); parts.wave = wave;
      const scr = k.box(.12, 3.6, hw * 2, k.mat(0x191d26), X + .12, 0, 0); root.add(scr); parts.scr = scr;
      // the chance of landing at z: two waves in step or out of step, under a wide hump
      const p = z => Math.pow(Math.cos(PI * z / W), 2) * Math.exp(-z * z / 4.2), strip = (c, o) => new T.MeshBasicMaterial({color: k.lin(c), transparent: true, opacity: o, depthWrite: false});
      const bright = k.group([0, 1, -1, 2, -2].map(i => k.box(.03, 3.3, W * .42, strip(0x8fd0a8, .2), X + .03, 0, i * W))), dark = k.group([.5, -.5, 1.5, -1.5].map(i => k.box(.03, 3.3, W * .3, strip(0xb05a6a, .2), X + .03, 0, i * W))); root.add(bright, dark); parts.bright = bright; parts.dark = dark;
      const hits = k.dots(M, .042, k.glow(0xfff2c0)), H = []; for (let i = 0; H.length < M; i++) { const z = (R(i * 3) - .5) * 6.4; if (R(i * 3 + 1) < p(z)) H.push([z, (R(i * 3 + 2) - .5) * 3.1]); } root.add(hits);
      const e = k.ball(.13, k.glow(0x9fd4ff), -5, 0, 0, 16); root.add(e); let t = 0, shown = 0;
      const go = dt => {
        t += dt; const u = t % 46, n = Math.min(M, Math.floor(u * 1.5 + u * u * .62)); if (n < shown) { for (let i = 0; i < shown; i++) hits.userData.set(i, 0, 0, 0, 0); shown = 0; } for (; shown < n; shown++) hits.userData.set(shown, X + .04, H[shown][1], H[shown][0], 1);
        A.forEach((a, i) => a.scale.setScalar(.25 + ((i / 6 + t * .28) % 1) * 4.6)); B.forEach(([b, i]) => b.scale.setScalar(.15 + ((i / 6 + t * .28) % 1) * 5.6)); e.position.x = -5 + (t * 1.3 % 1) * 4.7;
      };
      go(14); return {root, parts, tick: go};
    },
    parts: [
      part('gun', 'The source', 'It sends out one particle at a time', 'Electrons, light or even large molecules: the result is the same. Sending them one by one rules out that they bump into each other.', ['Source', 'Electron gun', 'Gun', 'Emitter', 'Lamp'], {g: 'Electron_gun'}),
      part('bar', 'The barrier', 'It leaves only two narrow ways through', 'With only one slit open you get one wide smear. With both open you get bands, and some places are hit less than before, although there are now two ways to reach them.', ['Barrier', 'Slits', 'Double slit', 'Wall', 'Two slits'], {g: 'Double-slit_experiment'}),
      part('wave', 'The wave', 'It goes through both slits and adds up or cancels out beyond them', 'This is the wave function. Its square gives the chance of finding the particle at each place. It is not a wave of stuff, and nobody sees it directly.', ['Wave', 'Wave function', 'Waves', 'Wavefunction'], {g: 'Wave_function'}),
      part('scr', 'The screen', 'Each particle arrives here as one single dot', 'Never half a dot, never a smear. The place of the next one cannot be predicted. The pattern of a thousand can.', ['Screen', 'Detector'], {g: 'Measurement_in_quantum_mechanics'}),
      part('bright', 'The bright bands', 'The two waves arrive in step here, so many particles land', 'The path from one slit is longer than from the other by a whole number of wavelengths, or by nothing at all in the middle.', ['Bright bands', 'Bright band', 'Light bands', 'Bright'], {g: 'Wave_interference'}),
      part('dark', 'The dark bands', 'The two waves cancel here, so almost nothing lands', 'One path is longer by half a wavelength, or one and a half, and so on, so a crest meets a trough. Particles would land here if one slit were closed.', ['Dark bands', 'Dark band', 'Dark'], {g: 'Wave_interference'})],
    steps: [{n: 'One at a time', d: 'The source sends a single electron. Nothing else is on the way.', ids: ['gun']}, {n: 'Through both', d: 'What travels is a wave of possibilities. It passes both slits, and beyond them the two parts overlap.', ids: ['bar', 'wave']}, {n: 'One dot', d: 'At the screen it is found in one place, like a particle.', ids: ['scr']}, {n: 'Bands build up', d: 'Keep watching. The dots look random at first. Then bands appear, where the waves add up, with gaps where they cancel.', ids: ['bright', 'dark']}],
    world: 'Put a detector at the slits to find out which way each electron goes, and the bands disappear. No one has to look: any trace left behind is enough. Richard Feynman called this the only mystery of quantum mechanics.',
    links: [['Quantum mechanics, the evidence: the subject', '#learn/subject/phys-quantum'], ['How it works: the theory', '#learn/subject/phys-quantum-theory'], ['Fields and what light is', '#learn/subject/phys-fields']], note: 'Drawn far too large. For electrons the slits are narrower than a hundredth of a hair. The green and red strips only mark the bands.',
    origin: {q: 'Thomas Young shows that light makes bands like a wave', n: 'London', ll: [-.13, 51.51], y: 1801, g: 'Young\'s_interference_experiment', d: 'Young described the interference of light to the Royal Society in London from 1801 on. The same experiment with electrons was first done in Tübingen in 1961.'}
  });
})();
