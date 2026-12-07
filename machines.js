/* Machines, a cell and the planets: models made from simple shapes, drawn to show how each one works
   and not to scale. Each entry gives its shapes (build), its parts with the question each answers (job),
   the steps of how it works, where it sits in the world, and where and when it began (a globe question).
   models.js shows them and turns them into quizzes; kit (k) holds the shape helpers. */
(function () {
  if (!window.Models) return;
  const PI = Math.PI, TAU = PI * 2, CUT = {from: .2, arc: 4.35};   // CUT leaves a wall open towards you, so you can see in
  const part = (id, n, job, d, also, o) => Object.assign({id, n, job, d, also: also || []}, o);

  /* balls that run along a path: step(dt, speed) */
  function flow(T, k, pts, n, r, m, closed) {
    const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), !!closed, 'catmullrom', .2), P = c.getSpacedPoints(300), g = k.dots(n, r, m); let u = 0;
    g.userData.step = (dt, s) => { u = (u + dt * s + 1) % 1; for (let i = 0; i < n; i++) { const q = ((i / n + u) % 1) * 300, a = P[Math.floor(q)], b = P[Math.min(300, Math.floor(q) + 1)], f = q % 1; g.userData.set(i, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f); } };
    g.userData.step(0, 0); return g;
  }
  /* a ring of blades around the x axis */
  function blades(T, n, r1, r2, w, twist, m) {
    const g = new T.InstancedMesh(new T.BoxGeometry(w, r2 - r1, .035), m, n), o = new T.Object3D();
    for (let i = 0; i < n; i++) { const a = i / n * TAU, r = (r1 + r2) / 2; o.position.set(0, Math.cos(a) * r, Math.sin(a) * r); o.rotation.set(a, 0, 0); o.rotateY(twist); o.updateMatrix(); g.setMatrixAt(i, o.matrix); }
    return g;
  }
  /* put a rod between two points */
  function span(o, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1]; o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, o.position.z); o.rotation.z = Math.atan2(dy, dx); }

  /* ---------- steam engine ---------- */
  Models.add({id: 'steam', rel: 'tech-inventions', n: 'Steam engine', d: 'Fire, water and a piston: the machine behind the Industrial Revolution.', view: {yaw: .25, pitch: .22, pad: 1},
    build(T, k) {
      const iron = k.metal(0x5d646c), dark = k.metal(0x3b4046), brass = k.metal(0xc79a4b), steel = k.metal(0xb9c1c9), brick = k.mat(0x8c4a38), copper = k.metal(0xb8734a);
      const fire = k.group([0, 1, 2, 3, 4].map(i => k.put(new T.Mesh(new T.ConeGeometry(.22, .6, 10), k.glow(i % 2 ? 0xffb03a : 0xff7a2a)), -7.1 + i * .4, -1.55, .1 + (i % 2) * .25)));
      const firebox = k.group(k.box(2.6, .25, 1.9, brick, -6.3, -2, 0), k.box(.25, 1.1, 1.9, brick, -7.5, -1.4, 0), k.box(.25, 1.1, 1.9, brick, -5.1, -1.4, 0), k.box(2.6, 1.1, .2, brick, -6.3, -1.4, -.85), fire);
      const water = k.cyl(1.02, 2.5, k.mat(0x3f7fb8, {transparent: true, opacity: .8}), 'x', {x: -6.3, y: .2, from: PI * .02, arc: PI * .96});
      const boiler = k.group(k.lathe([[0, -1.4], [1.12, -1.4], [1.12, 1.4], [0, 1.4]], k.metal(0x7a5148, {side: T.DoubleSide}), 'x', Object.assign({x: -6.3, y: .2}, CUT)), water);
      const pipe = k.tube([[-6.3, 1.3, 0], [-6.3, 2.1, 0], [-4.5, 2.2, 0], [-2.4, 2.1, 0], [-2.1, 1.5, 0]], .13, copper);
      const cyl = k.group(k.lathe([[.82, -1.5], [.95, -1.5], [.95, 1.5], [.82, 1.5], [.82, -1.5]], k.metal(0x6d747c, {side: T.DoubleSide}), 'x', Object.assign({x: -2.1}, CUT)), k.cyl(.95, .12, iron, 'x', {x: -3.65}), k.cyl(.95, .12, iron, 'x', {x: -.55}), k.box(3.2, .3, 1.3, dark, -2.1, -1.15, 0));
      const chest = k.box(2, .12, .9, dark, -2.1, 1.02, 0), slide = k.box(.9, .22, .55, brass, -2.1, 1.22, 0), valveRod = k.cyl(.05, 2.6, brass, 'x', {x: -.6, y: 1.22}), valve = k.group(slide, valveRod);
      const piston = k.group(k.cyl(.8, .34, steel, 'x'), k.ring(.8, .03, dark, 'x'));
      const rod = k.cyl(.11, 2.7, steel, 'x'), head = k.box(.4, .46, .46, brass), guide = k.group(k.box(2.6, .1, .5, dark, 1.25, .34, 0), k.box(2.6, .1, .5, dark, 1.25, -.34, 0));
      const con = k.box(3.2, .18, .16, steel), cx = 5.6, r = 1.05;
      const web = k.box(1.45, .38, .18, iron), pin = k.cyl(.13, .5, steel, 'z'), shaft = k.cyl(.17, 2.6, steel, 'z', {x: cx, z: -1.1}), crank = k.group(shaft, k.group(web, pin));
      const wheel = k.group(k.ring(2.1, .17, k.metal(0x7d2f2a), 'z'), k.cyl(.36, .3, iron, 'z'), [0, 1, 2, 3, 4, 5].map(i => { const s = k.box(2, .13, .1, k.metal(0x7d2f2a)); const g = k.group(k.put(s, 1.05, 0, 0)); g.rotation.z = i * PI / 3; return g; })); wheel.position.set(cx, 0, -1.7);
      const cond = k.group(k.cyl(.62, 1.3, k.metal(0x47708c), 'y', {x: -2.1, y: -2.5}), k.tube([[-2.1, -1.25, .3], [-2.1, -1.9, .3]], .12, copper)), tank = k.box(2.2, 1, 1.9, k.mat(0x3f7fb8, {transparent: true, opacity: .3, depthWrite: false}), -2.1, -2.65, 0);
      const base = k.box(5.2, .2, 2.2, k.mat(0x4a3f36), 3.3, -2.45, -.9), bear = k.box(.5, 2.3, .4, iron, cx, -1.3, -.55);
      const sm = k.glow(0xf2f4f6), inA = k.dots(26, .075, sm), inB = k.dots(26, .075, k.glow(0x8fa6b8)), sp = flow(T, k, [[-6.3, 1.1, .16], [-6.3, 2.1, .16], [-4.5, 2.2, .16], [-2.4, 2.1, .16], [-2.1, 1.4, .16]], 9, .07, sm), bub = k.dots(16, .06, sm);
      const R = Array.from({length: 26}, (_, i) => [((i * .618) % 1), Math.sqrt((i * .37) % 1) * .62, i * 2.4]); let a = .6, t = 0;
      const set = () => {
        const px = cx + r * Math.cos(a), py = r * Math.sin(a), hx = px - Math.sqrt(3.2 * 3.2 - py * py), x = hx - 2.9 - 1.55;
        piston.position.x = x; rod.position.x = x + 1.5; rod.scale.x = 1; head.position.x = hx; rod.position.x = (x + hx) / 2; rod.scale.x = (hx - x) / 2.7; span(con, [hx, 0], [px, py]); con.position.z = 0;
        const g = crank.children[1]; g.position.set(cx + r / 2 * Math.cos(a), r / 2 * Math.sin(a), -.32); g.rotation.z = a; pin.position.set(r / 2, 0, .3); wheel.rotation.z = a;
        const push = Math.sin(a) < 0, sx = -2.1 + .38 * Math.cos(a + PI / 2) * -1; slide.position.x = sx; valveRod.position.x = sx + 1.6;   // fresh steam on the left while the piston moves right
        R.forEach(([u, q, w], i) => { const l = -3.55 + u * Math.max(.02, x - .2 + 3.55), ri = x + .2 + u * Math.max(.02, -.65 - x - .2), y = q * Math.cos(w + t), z = q * Math.sin(w + t); (push ? inA : inB).userData.set(i, l, y, z); (push ? inB : inA).userData.set(i, ri, y, z); });
        for (let i = 0; i < 16; i++) { const u = (i / 16 + t * .5) % 1; bub.userData.set(i, -7.3 + (i * .618 % 1) * 2, -.55 + u * .75, .2 + (i * .37 % 1) * .5); }
        fire.children.forEach((f, i) => { f.scale.y = 1 + .3 * Math.sin(t * 9 + i * 2); });
      }; set();
      const root = k.group(firebox, boiler, pipe, cyl, chest, valve, piston, rod, head, guide, con, crank, wheel, cond, tank, base, bear, inA, inB, sp, bub);
      return {root, parts: {firebox, boiler, pipe, valve, cylinder: cyl, piston, rod: [rod, head, con], crank, wheel, condenser: [cond, tank]}, tick: dt => { a += dt * 2.2; t += dt; sp.userData.step(dt, .5); set(); }};
    },
    parts: [
      part('firebox', 'Firebox', 'Burns coal or wood to make the heat.', 'All the energy starts here. Coal is ancient forest, so an engine like this runs on sunlight hundreds of millions of years old.', ['Furnace', 'Fire']),
      part('boiler', 'Boiler', 'Turns water into steam under pressure.', 'Water grows about 1,700 times in volume when it becomes steam at normal pressure. Held in, it pushes hard.'),
      part('pipe', 'Steam pipe', 'Carries the steam from the boiler to the engine.', 'Wrapping it to keep the heat in was one of the cheapest ways to save coal.', ['Pipe']),
      part('valve', 'Slide valve', 'Lets fresh steam in on one side and used steam out on the other, then swaps.', 'The engine moves it by itself. Because steam pushes both ways in turn, the piston works on every stroke.', ['Valve']),
      part('cylinder', 'Cylinder', 'The tube that the steam pushes inside.', 'Making one round enough to hold steam needed John Wilkinson’s cannon-boring machine.'),
      part('piston', 'Piston', 'The disc that the steam pushes to and fro.', 'Car engines still use one.'),
      part('rod', 'Connecting rod', 'Links the sliding motion to the turning crank.', 'The part that turns back-and-forth into round-and-round. Your shin does the same on a bicycle.', ['Rod', 'Con rod']),
      part('crank', 'Crankshaft', 'Turns back-and-forth movement into rotation.', 'Early engines only pumped up and down. Once they could turn a shaft, they could drive mills, looms and locomotives.', ['Crank']),
      part('wheel', 'Flywheel', 'Its weight keeps the engine turning smoothly between pushes.', 'It stores energy as motion. Potter’s wheels work the same way.'),
      part('condenser', 'Condenser', 'Cools the used steam back into water, away from the hot cylinder.', 'James Watt’s great idea. Older engines cooled the cylinder itself on every stroke; his used far less coal.', ['Separate condenser'])],
    steps: [{n: 'Boil', d: 'The fire heats the boiler. Water turns to steam, and the pressure rises.', ids: ['firebox', 'boiler', 'pipe']}, {n: 'Push', d: 'The valve lets steam in behind the piston, and the pressure drives it along the cylinder.', ids: ['valve', 'cylinder', 'piston']}, {n: 'Turn', d: 'The connecting rod swings the crank round. The heavy flywheel carries it past the ends of each stroke.', ids: ['rod', 'crank', 'wheel']}, {n: 'Cool and repeat', d: 'The valve slides across, steam pushes the other way, and the used steam turns back to water in the condenser.', ids: ['valve', 'condenser']}],
    world: 'Steam pumped water out of coal mines, then drove cotton mills, railways and ships. Work moved from homes to factories and people from villages to cities. Most of the world’s electricity still comes from steam, now spinning <a class="lk" href="#learn/3d/nuclear">turbines</a> instead of pushing pistons.',
    links: [['Steam engine on Grokipedia', 'https://grokipedia.com/page/Steam_engine'], ['See the Industrial Revolution in the graph', '#topic/Industrial_Revolution']],
    origin: {q: 'James Watt has the idea for the separate condenser', n: 'Glasgow', ll: [-4.25, 55.86], y: 1765, g: 'Watt_steam_engine', d: 'In 1765, on a walk in Glasgow, James Watt worked out how to keep the cylinder hot while the steam cooled somewhere else. His engines helped power the Industrial Revolution.'}
  });

  /* ---------- car engine ---------- */
  Models.add({id: 'engine', rel: 'tech-inventions', n: 'Car engine', d: 'Four cylinders, four strokes: suck, squeeze, bang, blow.', view: {yaw: .75, pitch: .2},
    build(T, k) {
      const steel = k.metal(0xb9c1c9), dark = k.metal(0x444a51), alu = k.metal(0x9ba4ad), Z = [-3, -1, 1, 3], OFF = [0, 3 * PI, PI, 2 * PI], r = .75, L = 2.5;
      const sleeves = k.group(Z.map(z => k.cyl(.86, 2.7, k.glass(0xaac4d8, .2), 'y', {y: 3.1, z, open: true}))), block = k.group(sleeves, k.box(.16, 4.6, 8.4, alu, -1.25, 2, 0), k.box(2.6, .3, 8.4, alu, 0, 4.62, 0));
      const pistons = k.group(Z.map(z => k.put(k.group(k.cyl(.83, .62, alu, 'y'), k.ring(.83, .025, dark, 'y', {y: .18}), k.ring(.83, .025, dark, 'y', {y: .06})), 0, 0, z)));
      const rods = k.group(Z.map(z => k.put(k.box(L, .2, .18, steel), 0, 0, z)));
      const crank = k.group(k.cyl(.24, 9.4, steel, 'z'), Z.map((z, i) => { const g = k.group(k.box(.42, 1.5, .16, dark, 0, .15, -.3), k.box(.42, 1.5, .16, dark, 0, .15, .3), k.cyl(.2, .6, steel, 'z', {y: r})); g.position.z = z; g.rotation.z = -OFF[i]; return g; }));
      const vg = new T.CylinderGeometry(.05, .05, 1, 10), vh = new T.CylinderGeometry(.08, .32, .12, 20), valve = (x, z, m) => k.put(k.group(k.mesh(vg, m, 0, .55, 0), k.mesh(vh, m)), x, 4.4, z);
      const inV = k.group(Z.map(z => valve(.4, z, k.metal(0x6fa8dc)))), exV = k.group(Z.map(z => valve(-.4, z, k.metal(0xd98a5a))));
      const cam = x => k.put(k.group(k.cyl(.13, 8.8, steel, 'z'), Z.map((z, i) => { const c = k.group(k.cyl(.22, .3, dark, 'z'), k.put(k.cyl(.12, .3, dark, 'z'), 0, -.24, 0)); c.position.z = z; c.userData.i = i; return c; })), x, 5.85, 0), camI = cam(.4), camE = cam(-.4);
      const plugs = k.group(Z.map(z => k.put(k.group(k.cyl(.09, .8, k.mat(0xf2f2ee), 'y', {y: 1.1}), k.cyl(.06, 1, steel, 'y', {y: .35})), 0, 4.5, z))), sparks = Z.map(z => k.ball(.16, k.glow(0xfff2b0), 0, 4.25, z, 10));
      const belt = k.group(k.tube([[.62, 5.85, 4.7], [0, 6.3, 4.7], [-.62, 5.85, 4.7], [-.42, 0, 4.7], [0, -.42, 4.7], [.42, 0, 4.7]], .07, k.mat(0x26282b), true), k.cyl(.3, .16, dark, 'z', {z: 4.7}), k.cyl(.3, .16, dark, 'z', {x: .4, y: 5.85, z: 4.7}), k.cyl(.3, .16, dark, 'z', {x: -.4, y: 5.85, z: 4.7}));
      const fly = k.group(k.cyl(1.5, .3, k.metal(0x70777f), 'z'), k.ring(1.5, .07, dark, 'z'), [0, 1, 2, 3, 4, 5].map(i => k.cyl(.12, .34, dark, 'z', {x: Math.cos(i * PI / 3), y: Math.sin(i * PI / 3)}))); fly.position.z = -4.9;
      const gas = Z.map(z => k.put(new T.Mesh(new T.CylinderGeometry(.8, .8, 1, 28), new T.MeshBasicMaterial({transparent: true, opacity: .5, depthWrite: false})), 0, 0, z));
      const C = [0x5aa0e8, 0x9a7ae0, 0xff8a2a, 0x8a8f96].map(k.lin); let a = .9;
      const top = 4.3, root = k.group(block, pistons, rods, crank, inV, exV, camI, camE, plugs, sparks, belt, fly, gas);
      const set = () => {
        crank.rotation.z = -a; fly.rotation.z = -a; camI.children.slice(1).forEach(c => { c.rotation.z = -(a - OFF[c.userData.i]) / 2 + PI / 4; }); camE.children.slice(1).forEach(c => { c.rotation.z = -(a - OFF[c.userData.i]) / 2 + PI * 7 / 4; });
        Z.forEach((z, i) => {
          const p = (((a - OFF[i]) % (2 * TAU)) + 2 * TAU) % (2 * TAU), x = r * Math.sin(p), y = r * Math.cos(p), h = y + Math.sqrt(L * L - x * x), s = Math.floor(p / PI), u = p / PI - s;
          pistons.children[i].position.y = h + .2; span(rods.children[i], [x, y], [0, h]); const t0 = h + .52, g = gas[i], lv = top - t0; g.scale.y = Math.max(.04, lv); g.position.y = t0 + lv / 2; g.material.color.copy(C[s]); g.material.opacity = s === 1 ? .35 + .35 * u : s === 2 ? .85 - .4 * u : .42;
          inV.children[i].position.y = 4.4 - (s === 0 ? .28 * Math.sin(u * PI) : 0); exV.children[i].position.y = 4.4 - (s === 3 ? .28 * Math.sin(u * PI) : 0); sparks[i].visible = s === 2 && u < .16;
        });
      }; set();
      return {root, parts: {block, piston: pistons, rod: rods, crank, intake: inV, exhaust: exV, cam: [camI, camE], plug: plugs, belt, wheel: fly}, tick: dt => { a += dt * 3; set(); }};
    },
    parts: [
      part('block', 'Cylinders', 'The tubes where fuel burns.', 'Four in most cars. Shown here as glass; the real ones are holes in a block of metal cooled by water.', ['Cylinder', 'Engine block', 'Block']),
      part('piston', 'Pistons', 'Are driven down by the burning gas.', 'At motorway speed each one goes up and down around 40 times a second.', ['Piston']),
      part('rod', 'Connecting rods', 'Join the pistons to the crankshaft.', 'They pass on the push of every explosion, so they are forged to be very strong.', ['Connecting rod', 'Con rods', 'Rods']),
      part('crank', 'Crankshaft', 'Turns the up-and-down motion into rotation.', 'The same trick as in a steam engine. From here the turning goes through the gearbox to the wheels.', ['Crank']),
      part('intake', 'Intake valves', 'Open to let in air and fuel.', 'They open on the way down, when the cylinder sucks like a syringe.', ['Inlet valves', 'Intake valve', 'Inlet valve']),
      part('exhaust', 'Exhaust valves', 'Open to let the burned gas out.', 'What leaves is mostly nitrogen, carbon dioxide and water, plus small amounts of harmful gases that the catalytic converter cleans.', ['Exhaust valve']),
      part('cam', 'Camshafts', 'Open the valves at the right moment with egg-shaped bumps.', 'They turn at exactly half the speed of the crankshaft, because each valve opens once in every two turns.', ['Camshaft', 'Cams', 'Cam']),
      part('plug', 'Spark plugs', 'Light the fuel with a tiny bolt of electricity.', 'The spark needs tens of thousands of volts. Diesel engines have none: they squeeze the air until it is hot enough to light the fuel.', ['Spark plug', 'Plugs']),
      part('belt', 'Timing belt', 'Keeps the camshafts in step with the crankshaft.', 'If it snaps in some engines, pistons hit open valves and wreck the engine. Many cars use a chain instead.', ['Timing chain', 'Belt', 'Cam belt']),
      part('wheel', 'Flywheel', 'Smooths out the separate pushes into steady turning.', 'Only one cylinder pushes at a time; the weight of the flywheel carries the engine to the next.')],
    steps: [{n: 'Suck', d: 'Intake: the intake valve opens, the piston goes down and draws in air and fuel (blue).', ids: ['intake', 'piston', 'block']}, {n: 'Squeeze', d: 'Compression: both valves shut and the piston squeezes the mix to about a tenth of its volume (violet).', ids: ['piston', 'block']}, {n: 'Bang', d: 'Power: the spark plug lights it. Hot gas (orange) shoves the piston down. This is the only stroke that makes power.', ids: ['plug', 'piston', 'rod', 'crank']}, {n: 'Blow', d: 'Exhaust: the exhaust valve opens and the rising piston pushes the burned gas out (gray). Then it starts again.', ids: ['exhaust', 'piston', 'cam']}],
    world: 'Cars remade cities, with suburbs, motorways and supermarkets, and made oil one of the most fought-over things on Earth. A petrol engine turns only about a quarter to two fifths of its fuel into movement and loses the rest as heat. An <a class="lk" href="#learn/3d/motor">electric motor</a> manages around nine tenths of what it is fed.',
    links: [['Four-stroke engine on Grokipedia', 'https://grokipedia.com/page/Four-stroke_engine'], ['Car in the graph', '#topic/Car']],
    origin: {q: 'Nicolaus Otto builds the first practical four-stroke engine', n: 'Cologne', ll: [6.96, 50.94], y: 1876, g: 'Nicolaus_Otto', d: 'In 1876 Nicolaus Otto and his team in Deutz, now part of Cologne, built the four-stroke engine. Ten years later Karl Benz patented a car powered by one.'}
  });

  /* ---------- electric motor ---------- */
  Models.add({id: 'motor', rel: 'phys-waves-electricity', n: 'Electric motor', d: 'How electricity and magnets make things turn.', view: {yaw: -.5, pitch: .72},
    build(T, k) {
      const steel = k.metal(0xb9c1c9), cop = k.metal(0xd08a4a), red = k.mat(0xc8463c), blue = k.mat(0x4a6fc0);
      const mag = (m, a) => { const s = new T.Shape(); s.absarc(0, 0, 2.5, a - .62, a + .62, false); s.absarc(0, 0, 1.85, a + .62, a - .62, true); const g = new T.ExtrudeGeometry(s, {depth: 3.4, bevelEnabled: false, curveSegments: 24}); g.translate(0, 0, -1.7); g.rotateY(PI / 2); return new T.Mesh(g, m); };
      const magnets = k.group(mag(red, PI / 2 - PI / 2), mag(blue, PI));
      const core = k.group([0, 1, 2].map(i => k.cyl(.62, .9, k.metal(0x5c636b), 'x', {x: -1 + i})));
      const coil = k.group([0, 1, 2, 3].map(i => { const w = 1.25 + i * .13, l = 1.65 + i * .06; return k.tube([[-l, w, 0], [l, w, 0], [l + .1, 0, 0], [l, -w, 0], [-l, -w, 0], [-l - .1, 0, 0]], .06, cop, true); }));
      const shaft = k.cyl(.16, 9, steel, 'x', {x: .4}), half = a => k.cyl(.42, .9, cop, 'x', {x: -2.9, from: a, arc: PI * .9}), comm = k.group(half(.15), half(.15 + PI));
      const rotor = k.group(core, coil, shaft, comm), fan = k.group([0, 1, 2].map(i => { const b = k.box(.06, 1.7, .6, k.mat(0x7fb6a6), 0, 1, 0); b.rotation.y = .5; const g = k.group(b); g.rotation.x = i * TAU / 3; return g; }), k.ball(.28, k.mat(0x7fb6a6))); fan.position.x = 4.9; rotor.add(fan);
      const brush = k.group(k.box(.6, .45, .3, k.mat(0x2b2d31), -2.9, 0, .6), k.box(.6, .45, .3, k.mat(0x2b2d31), -2.9, 0, -.6));
      const bat = k.group(k.cyl(.55, 2, k.mat(0x2f3338), 'x', {x: -3.6, y: -3.2}), k.cyl(.55, .7, k.metal(0xc79a4b), 'x', {x: -2.3, y: -3.2}), k.cyl(.2, .2, steel, 'x', {x: -1.85, y: -3.2}));
      const p1 = [[-1.75, -3.2, 0], [-1.2, -2.9, .6], [-1.7, -1.2, 1.2], [-2.9, 0, .95], [-2.9, 0, .7]], p2 = [[-2.9, 0, -.7], [-2.9, 0, -.95], [-4.6, -1.2, -.9], [-5.1, -2.9, -.3], [-4.6, -3.2, 0]];
      const wires = k.group(k.tube(p1, .06, k.mat(0xc8463c)), k.tube(p2, .06, k.mat(0x3a3d42))), yel = k.glow(0xffe680), f1 = flow(T, k, p1, 9, .1, yel), f2 = flow(T, k, p2, 9, .1, yel);
      const w = 1.64, l = 1.85, f3 = flow(T, k, [[-l, w, 0], [l, w, 0], [l + .1, 0, 0], [l, -w, 0], [-l, -w, 0], [-l - .1, 0, 0]], 16, .09, yel, true); rotor.add(f3);
      const field = k.group([-1, 0, 1].flatMap(x => [-.5, .5].map(y => { const c = new T.Mesh(new T.ConeGeometry(.09, .26, 10), k.glow(0x8fa6b8)); c.rotation.x = -PI / 2; return k.put(c, x * 1.2, y * 1.6, 0); })));
      const base = k.box(5.4, .2, 3.4, k.mat(0x3a3f45), .2, -2.7, 0); let a = .3;
      const root = k.group(magnets, rotor, brush, bat, wires, f1, f2, base, k.box(.3, 2.6, .5, k.mat(0x3a3f45), 2.7, -1.4, 0), k.box(.3, 2.6, .5, k.mat(0x3a3f45), -2.1, -1.4, 0));
      return {root, parts: {magnets, coil, core, commutator: comm, brushes: brush, shaft, battery: bat, wires, load: fan}, tick: dt => { a += dt * 2; rotor.rotation.x = a; const s = Math.floor((a + PI / 2) / PI) % 2 ? -1 : 1; f1.userData.step(dt, .25); f2.userData.step(dt, .25); f3.userData.step(dt, .25 * s); }};
    },
    parts: [
      part('magnets', 'Magnets', 'Make a steady magnetic field for the coil to push against.', 'One faces the coil with its north pole (red) and the other with its south pole (blue). Strong ones use neodymium, a metal mined mostly in China.', ['Magnet', 'Permanent magnets', 'Stator']),
      part('coil', 'Coil', 'Becomes a magnet when current flows through it.', 'Ørsted noticed in 1820 that a current moves a compass needle. A coil adds up the effect of every turn of wire.', ['Coils', 'Winding', 'Windings', 'Wire coil', 'Copper coil']),
      part('core', 'Iron core', 'Sits inside the coil and makes its magnetism far stronger.', 'It is built from thin sheets, because a solid lump would waste energy as heat.', ['Core', 'Armature']),
      part('commutator', 'Commutator', 'Swaps the direction of the current every half turn.', 'Without it the coil would line up with the magnets and stop. Many newer motors switch the current with electronics instead.', ['Split ring', 'Split-ring commutator']),
      part('brushes', 'Brushes', 'Pass current to the spinning part by rubbing against it.', 'They are blocks of carbon that slowly wear away, which is why “brushless” motors in drones and electric cars last longer.', ['Brush', 'Carbon brushes']),
      part('shaft', 'Shaft', 'Carries the turning force out of the motor.', 'Wheels, pumps, drills and washing machines are all attached to one of these.', ['Axle']),
      part('battery', 'Battery', 'Supplies the electric current.', 'A chemical reaction pushes electrons out of one end and takes them in at the other.', ['Cell']),
      part('load', 'Fan', 'The useful thing this motor turns.', 'Turn the fan by hand and the motor becomes a generator that makes electricity. A wind turbine is just that.', ['Propeller']),
      part('wires', 'Wires', null, 'Copper, because it lets current through very easily.')],
    steps: [{n: 'Current flows', d: 'The battery drives current through the wires and brushes into the coil.', ids: ['battery', 'wires', 'brushes']}, {n: 'The coil becomes a magnet', d: 'Current makes a magnetic field, and the iron core strengthens it.', ids: ['coil', 'core']}, {n: 'Push and pull', d: 'One side of the coil is pushed up by the magnets and the other down, so it turns.', ids: ['magnets', 'coil']}, {n: 'Swap', d: 'Each half turn the commutator reverses the current, so the push always goes the same way round.', ids: ['commutator', 'brushes']}],
    world: 'Motors use nearly half of the world’s electricity: in fridges, lifts, trains, factories, fans and the buzzer in your phone. Run backwards, the same machine is a generator, so almost every power station ends in one. See the <a class="lk" href="#learn/3d/wind">wind turbine</a>.',
    links: [['Electric motor on Grokipedia', 'https://grokipedia.com/page/Electric_motor']],
    origin: {q: 'Michael Faraday makes a wire turn around a magnet with electricity', n: 'London', ll: [-.14, 51.51], y: 1821, g: 'Michael_Faraday', d: 'In 1821, at the Royal Institution in London, Faraday made a hanging wire circle a magnet for as long as current flowed: the first electric motor. Ten years later he found the reverse, the generator.'}
  });

  /* ---------- jet engine ---------- */
  Models.add({id: 'jet', rel: 'phys-mechanics', n: 'Jet engine', d: 'Look inside the engine of an airliner.', view: {yaw: -.35, pitch: .2},
    build(T, k) {
      const ti = k.metal(0x8e98a3, {side: T.DoubleSide}), steel = k.metal(0xb9c1c9, {side: T.DoubleSide}), hot = k.metal(0xb87a4a, {side: T.DoubleSide});
      const duct = k.lathe([[2.75, -4.2], [3.05, -4.4], [3.3, -3.9], [3.35, -1], [3.1, 1.8], [2.75, 2.6], [2.7, 2.5], [2.95, 1], [2.95, -2.8], [2.75, -4.2]], k.mat(0xdfe4ea, {side: T.DoubleSide}), 'x', CUT);
      const fan = k.group(blades(T, 22, .7, 2.65, .62, .75, k.metal(0x7f8a96)), k.lathe([[0, -1.1], [.35, -.8], [.62, -.3], [.72, .25], [0, .25]], k.metal(0x50575f), 'x')); fan.position.x = -3;
      const stage = (x, r1, r2, n, tw, m) => k.put(k.group(blades(T, n, r1, r2, .2, tw, m), k.cyl(r1, .22, m, 'x')), x, 0, 0);
      const comp = k.group([0, 1, 2, 3, 4, 5, 6].map(i => stage(-1.7 + i * .36, .55 + i * .07, 1.5 - i * .075, 26, .7, steel)));
      const turb = k.group([0, 1, 2, 3].map(i => stage(2.55 + i * .42, .72 - i * .04, 1.12 + i * .13, 26, -.8, hot)));
      const core = k.lathe([[1.62, -2.1], [1.7, -2.05], [1.2, .9], [1.3, 1.6], [1.3, 2.3], [1.7, 4], [1.62, 4], [1.22, 2.3], [1.22, 1.6], [1.12, .9], [1.62, -2.1]], ti, 'x', CUT);
      const burn = k.group(k.lathe([[1.12, 1], [1.16, 1.5], [1.14, 2.2]], k.metal(0xd06a3a, {side: T.DoubleSide}), 'x', CUT), k.lathe([[.5, 1], [.48, 2.2]], k.metal(0xd06a3a, {side: T.DoubleSide}), 'x'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const c = new T.Mesh(new T.ConeGeometry(.15, .8, 10), k.glow(i % 2 ? 0xffc04a : 0xff7a2a)); c.rotation.z = -PI / 2; return k.put(c, 1.6, .82 * Math.cos(i * TAU / 10), .82 * Math.sin(i * TAU / 10)); }));
      const shaft = k.cyl(.2, 7.4, k.metal(0xe0e6ec), 'x', {x: .5}), cone = k.lathe([[1.72, 4], [1.5, 5], [1.42, 5]], ti, 'x', CUT), plug = k.lathe([[.6, 4.15], [.5, 4.7], [0, 5.6]], hot, 'x'), nozzle = k.group(cone, plug);
      const fuel = k.group(k.ring(1.45, .045, k.metal(0x7ac08a), 'x', {x: 1}), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => k.put(k.ball(.08, k.metal(0x7ac08a)), 1.05, 1.2 * Math.cos(i * TAU / 10), 1.2 * Math.sin(i * TAU / 10))));
      const N = 90, cold = k.dots(N, .055, k.glow(0x7ab8f0)), warm = k.dots(50, .055, k.glow(0xffa04a)), inn = k.dots(34, .055, k.glow(0x7ab8f0)); let t = 0;
      const air = () => { for (let i = 0; i < N; i++) { const u = (i * .618 + t * .42) % 1, a = i * i * 1.37, x = -6 + u * 11.5, r = x < -3 ? 2.2 : 2.35; cold.userData.set(i, x, r * Math.cos(a), r * Math.sin(a)); } for (let i = 0; i < 34; i++) { const u = (i * .618 + t * .42) % 1, a = i * i * 1.37, x = -6 + u * 7; inn.userData.set(i, x, (1.35 - Math.max(0, x + 2) * .14) * Math.cos(a), (1.35 - Math.max(0, x + 2) * .14) * Math.sin(a)); } for (let i = 0; i < 50; i++) { const u = (i * .618 + t * 1.1) % 1, a = i * i * 1.37, r = .9 + u * .25; warm.userData.set(i, 1.3 + u * 6.6, r * Math.cos(a), r * Math.sin(a)); } }; air();
      const root = k.group(duct, fan, comp, turb, core, burn, shaft, nozzle, fuel, cold, warm, inn);
      return {root, frame: ['duct', 'nozzle'], parts: {fan, duct, compressor: comp, burner: burn, fuel, turbine: turb, shaft, nozzle, core}, tick: dt => { t += dt * .7; fan.rotation.x -= dt * 2.6; comp.rotation.x -= dt * 5; turb.rotation.x -= dt * 5; air(); }};
    },
    parts: [
      part('fan', 'Fan', 'Pulls in the air and makes most of the thrust.', 'On a big airliner most of the air never enters the hot core. Moving a lot of air slowly wastes less fuel than moving a little quickly, and is quieter.'),
      part('duct', 'Bypass duct', 'Guides most of the air around the outside of the core.', 'In new engines about ten times as much air goes round the core as through it.', ['Bypass', 'Casing', 'Nacelle', 'Duct']),
      part('compressor', 'Compressor', 'Squeezes the air to around 40 times its normal pressure.', 'Row after row of spinning blades. The squeezing alone heats the air to hundreds of degrees.'),
      part('burner', 'Combustion chamber', 'Mixes air with fuel and burns it without stopping.', 'The gas here is hotter than the melting point of the metal nearby. Cool air flowing through tiny holes protects it.', ['Combustor', 'Burner', 'Combustion chambers']),
      part('fuel', 'Fuel injectors', 'Spray in the jet fuel.', 'Jet fuel is close to the kerosene once burned in lamps.', ['Injectors', 'Fuel nozzles', 'Fuel injector']),
      part('turbine', 'Turbine', 'Is spun by the hot gas, like a windmill, to drive the rest.', 'Some of its blades are grown as a single crystal of metal so they do not stretch in the heat.', ['Turbines']),
      part('shaft', 'Shaft', 'Connects the turbine at the back to the fan at the front.', 'Real engines have two or three, one inside another, turning at different speeds.', ['Shafts']),
      part('nozzle', 'Nozzle', 'Speeds up the gas as it leaves.', 'Pushing gas backwards pushes the plane forwards: Newton’s third law, the same as letting go of a balloon.', ['Exhaust', 'Exhaust nozzle']),
      part('core', 'Core casing', null, 'Holds the compressor, combustion chamber and turbine.')],
    steps: [{n: 'Suck', d: 'The fan pulls in more than a tonne of air a second. Most goes round the outside (blue) and pushes the plane.', ids: ['fan', 'duct']}, {n: 'Squeeze', d: 'The rest goes into the core, where the compressor packs it tight.', ids: ['compressor']}, {n: 'Bang', d: 'Fuel is sprayed in and burns steadily. The air expands and has only one way to go.', ids: ['fuel', 'burner']}, {n: 'Blow', d: 'The hot gas (orange) spins the turbine, which drives the fan and compressor through the shaft, then rushes out of the nozzle.', ids: ['turbine', 'shaft', 'nozzle']}],
    world: 'The strokes are the same as in a <a class="lk" href="#learn/3d/engine">car engine</a>, only all at once. Jets made it ordinary to cross an ocean in a day, which changed trade, migration, holidays and how fast diseases spread. Flying causes about 2.5% of carbon dioxide emissions.',
    links: [['Jet engine on Grokipedia', 'https://grokipedia.com/page/Jet_engine']],
    origin: {q: 'The first plane powered only by a jet engine takes off', n: 'Rostock', ll: [12.1, 54.12], y: 1939, g: 'Heinkel_He_178', d: 'The Heinkel He 178, with an engine by Hans von Ohain, flew near Rostock on 27 August 1939, days before the Second World War began in Europe. Frank Whittle had built a jet engine in England separately, first running it in 1937.'}
  });

  /* ---------- rocket ---------- */
  Models.add({id: 'rocket', rel: 'space-solar-system', n: 'Rocket', d: 'How to reach space: mostly by carrying fuel.', view: {yaw: .5, pitch: .04},
    build(T, k) {
      const white = k.mat(0xeef0f2, {side: T.DoubleSide}), dark = k.metal(0x3b4046, {side: T.DoubleSide}), steel = k.metal(0xb9c1c9, {side: T.DoubleSide});
      const tank = (y0, y1, r, c) => k.lathe([[0, y0], [r * .7, y0 + .12], [r, y0 + .4], [r, y1 - .4], [r * .7, y1 - .12], [0, y1]], k.mat(c), 'y');
      const skin = k.group(k.lathe([[1.05, -6], [1.05, 2.1]], white, 'y', CUT)), lox = tank(-1.9, 1.9, .93, 0x6fb4e8), fuel = tank(-5, -2.1, .93, 0xd9a04a);
      const inter = k.lathe([[1.05, 2.1], [1.05, 3.5]], dark, 'y', CUT), bell = (s, m) => k.lathe([[.16, 0], [.14, -.15], [.3, -.5], [.45, -1]].map(p => [p[0] * s, p[1] * s]), m || steel, 'y');
      const s2 = k.group(k.lathe([[1.05, 3.5], [1.05, 6]], white, 'y', CUT), tank(4.75, 5.95, .9, 0x6fb4e8), tank(3.55, 4.65, .9, 0xd9a04a), k.put(bell(1), 0, 3.45, 0));
      const guide = k.group(k.box(.7, .22, .7, k.mat(0x2f6a4a), 0, 6.25, 0), k.box(.3, .12, .3, k.metal(0xc79a4b), 0, 6.42, 0));
      const sat = k.group(k.box(.6, .8, .6, k.metal(0xd9b04a), 0, 7.3, 0), k.box(.05, .7, .5, k.mat(0x2f4f9a), .42, 7.3, 0), k.box(.05, .7, .5, k.mat(0x2f4f9a), -.42, 7.3, 0), k.mesh(new T.ConeGeometry(.22, .2, 20, 1, true), white, 0, 7.85, 0));
      const fair = k.lathe([[1.05, 6], [1.15, 6.4], [1.15, 7.8], [.95, 8.8], [.5, 9.6], [0, 9.95]], white, 'y', CUT);
      const E = [[0, 0]].concat([0, 1, 2, 3, 4, 5].map(i => [.66 * Math.cos(i * PI / 3), .66 * Math.sin(i * PI / 3)])), chambers = k.group(E.map(([x, z]) => k.cyl(.15, .34, k.metal(0xd06a3a), 'y', {x, y: -6.15, z}))), bells = k.group(E.map(([x, z]) => k.put(bell(.72), x, -6.3, z)));
      const pumps = k.group(k.cyl(.22, .34, k.metal(0x7ac08a), 'y', {x: .3, y: -5.5, z: .35}), k.cyl(.22, .34, k.metal(0x7ac08a), 'y', {x: -.35, y: -5.5, z: .3}), k.tube([[.3, -5.05, .35], [.3, -5.9, .35]], .06, steel), k.tube([[-.35, -5.05, .3], [-.35, -5.9, .3]], .06, steel)), feed = k.cyl(.12, 3.6, steel, 'y', {y: -3.6, x: .0, z: .0});
      const fins = k.group([0, 1, 2, 3].map(i => { const f = k.box(.1, 1.3, .9, dark, 0, -5.7, 1.45); const g = k.group(f); g.rotation.y = i * PI / 2 + PI / 4; return g; }));
      const fl = k.dots(170, .15, k.glow(0xffa040)), fc = k.dots(60, .11, k.glow(0xfff0b0)); let t = 0;
      const burn = () => { for (let i = 0; i < 170; i++) { const u = (i * .618 + t * 1.6) % 1, e = E[i % 7], s = 1 + u * 1.1, w = .22 * u; fl.userData.set(i, e[0] * s + w * Math.cos(i * 2.4), -7 - u * 4.2, e[1] * s + w * Math.sin(i * 2.4), 1.1 - u * .9); } for (let i = 0; i < 60; i++) { const u = (i * .618 + t * 2) % 1, e = E[i % 7]; fc.userData.set(i, e[0], -6.9 - u * 1.4, e[1], 1 - u * .8); } }; burn();
      const body = k.group(skin, lox, fuel, inter, s2, guide, sat, fair, chambers, bells, pumps, fins, feed);
      return {root: k.group(body, fl, fc), frame: body, parts: {fairing: fair, payload: sat, guidance: guide, second: s2, oxygen: lox, fuel, pumps, chamber: chambers, nozzle: bells, fins, stage: [skin, inter]}, tick: dt => { t += dt * .8; burn(); }};
    },
    parts: [
      part('fairing', 'Fairing', 'Shields the cargo from the rushing air, then falls away.', 'Once the rocket is above most of the air it is only dead weight, so it splits in two and drops.', ['Nose cone', 'Payload fairing']),
      part('payload', 'Satellite', 'The cargo: the whole point of the trip.', 'Usually only a few percent of what stood on the launch pad. Weather forecasts, GPS and many phone calls depend on them.', ['Payload', 'Cargo']),
      part('guidance', 'Flight computer', 'Steers, by measuring every movement and correcting it.', 'The computer that guided Apollo to the Moon had about 4 kilobytes of working memory.', ['Computer', 'Guidance computer', 'Guidance system', 'Guidance']),
      part('second', 'Second stage', 'Takes over when the first part is empty and has dropped off.', 'Throwing away empty tanks is what makes orbit possible.', ['Upper stage', 'Stage two']),
      part('oxygen', 'Oxygen tank', 'Carries the liquid that lets fuel burn where there is no air.', 'A jet takes oxygen from the air. A rocket must bring its own, chilled to below −183 °C.', ['Liquid oxygen tank', 'LOX tank', 'Oxidizer tank', 'Oxidiser tank']),
      part('fuel', 'Fuel tank', 'Carries what is burned: kerosene, methane or hydrogen.', 'Fuel and oxygen make up around nine tenths of a rocket’s weight at launch.', ['Kerosene tank', 'Propellant tank']),
      part('pumps', 'Turbopumps', 'Force huge amounts of liquid into the engines.', 'Those of the Saturn V’s big engines were as powerful as dozens of locomotives.', ['Turbopump', 'Pumps', 'Pump', 'Fuel pumps']),
      part('chamber', 'Combustion chambers', 'Burn the fuel and oxygen at over 3,000 °C.', 'Cold fuel runs through channels in the walls first, so they don’t melt.', ['Combustion chamber']),
      part('nozzle', 'Nozzles', 'Turn the hot gas into a fast jet that pushes the rocket up.', 'The gas leaves at several kilometres a second. It pushes on the rocket, not on the ground or the air, so it works in empty space.', ['Nozzle', 'Engine nozzles', 'Engine bells']),
      part('fins', 'Fins', 'Keep it pointing the right way in the air.', 'Like the feathers of an arrow. Many modern rockets do without them and tilt their engines instead.', ['Fin']),
      part('stage', 'First-stage body', null, 'The outer shell. Some companies now land it and fly it again.')],
    steps: [{n: 'Pump', d: 'Turbopumps drive fuel and liquid oxygen from the tanks into the engines.', ids: ['oxygen', 'fuel', 'pumps']}, {n: 'Burn', d: 'They burn in the combustion chambers. The gas rushes down through the nozzles, so the rocket goes up.', ids: ['chamber', 'nozzle']}, {n: 'Drop', d: 'After two or three minutes the first stage is empty and falls away. The second stage lights, and the fairing drops.', ids: ['second', 'fairing']}, {n: 'Orbit', d: 'Getting high is the easy part. To stay up, the satellite must go sideways at about 7.8 km a second, so that it keeps falling around the Earth.', ids: ['payload', 'guidance']}],
    world: 'Rockets began as Chinese gunpowder weapons, and the first to reach space was the German V-2, built to bomb cities. The same knowledge put people on the Moon and satellites overhead. See what is out there in <a class="lk" href="#learn/3d/planets">the solar system</a>.',
    links: [['Rocket on Grokipedia', 'https://grokipedia.com/page/Rocket'], ['The universe timeline', '#universe']],
    origin: {q: 'Robert Goddard launches the first liquid-fuelled rocket', n: 'Auburn, Massachusetts', ll: [-71.84, 42.2], y: 1926, g: 'Robert_H._Goddard', d: 'On 16 March 1926, on his aunt’s farm in Auburn, Goddard’s rocket flew for about two and a half seconds and rose 12 metres. Forty-three years later people walked on the Moon.'}
  });

  /* ---------- wind turbine ---------- */
  Models.add({id: 'wind', rel: 'phys-waves-electricity', n: 'Wind turbine', d: 'What is inside the box at the top.', view: {yaw: -.6, pitch: .18},
    build(T, k) {
      const white = k.mat(0xe9edf0), steel = k.metal(0xb9c1c9), dark = k.metal(0x4a5057), green = k.metal(0x5a9a78), cop = k.metal(0xd08a4a);
      const bs = new T.Shape([[0, -.16], [.35, -.36], [1.2, -.4], [6.2, -.06], [6.3, 0], [6.2, .05], [1, .16], [0, .16]].map(p => new T.Vector2(...p))), bg = new T.ExtrudeGeometry(bs, {depth: .09, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2}); bg.rotateY(PI / 2);
      const blade = k.group([0, 1, 2].map(i => { const b = new T.Mesh(bg, white); b.rotation.set(0, 0, 0); b.geometry = bg; const g = k.group(b); b.rotation.y = 0; b.position.set(0, 0, 0); g.rotation.x = i * TAU / 3; return g; }));
      const hub = k.lathe([[0, -.95], [.4, -.75], [.62, -.2], [.62, .45], [0, .45]], white, 'x'), rotor = k.group(blade, hub); rotor.position.x = -2.5;
      const low = k.cyl(.2, 1.7, steel, 'x', {x: -1.4}), gear = k.group(k.box(1.1, 1.25, 1.2, green, -.1, 0, 0)), g1 = k.group(k.cyl(.56, .12, dark, 'x'), [0, 1, 2, 3, 4, 5, 6, 7].map(i => k.box(.1, .14, .12, dark, 0, .6 * Math.cos(i * PI / 4), .6 * Math.sin(i * PI / 4)))); g1.position.set(-.1, 0, .68); gear.add(g1); g1.rotation.y = PI / 2;
      const high = k.cyl(.09, 1.1, steel, 'x', {x: .95, y: .2}), brake = k.group(k.cyl(.38, .07, k.metal(0xc8463c), 'x', {x: .95, y: .2}), k.box(.25, .3, .2, dark, .95, .55, 0));
      const gen = k.group(k.cyl(.6, 1.3, k.metal(0x4a6fc0), 'x', {x: 2.1, y: .2}), [0, 1, 2, 3, 4].map(i => k.ring(.6, .04, cop, 'x', {x: 1.6 + i * .25, y: .2})));
      const bed = k.box(5, .18, 1.3, dark, .5, -.78, 0), shell = k.mesh(new T.BoxGeometry(5.4, 2.1, 1.9), k.glass(0xdfe8ee, .16), .6, 0, 0);
      const tower = k.cyl(.75, 9, white, 'y', {r2: .5, x: .2, y: -5.6}), yaw = k.group(k.cyl(.75, .22, k.metal(0xc79a4b), 'y', {x: .2, y: -1}), k.cyl(.14, .4, k.metal(0xc79a4b), 'y', {x: 1, y: -1})), vane = k.group(k.cyl(.03, .6, dark, 'y', {x: 2.9, y: 1.35}), k.box(.55, .22, .03, k.mat(0xc8463c), 3.1, 1.65, 0), k.ball(.06, dark, 2.72, 1.65, 0));
      const cable = k.tube([[2.4, -.4, 0], [1.4, -.95, 0], [.25, -1.4, .0], [.25, -6, .0], [.25, -10, 0]], .06, k.mat(0x26282b)), trans = k.group(k.box(1.3, 1.1, 1, k.mat(0x5f7a6a), 3, -9.6, 0), [0, 1, 2].map(i => k.cyl(.08, .35, k.mat(0xd9c8a8), 'y', {x: 2.6 + i * .4, y: -8.9}))), link = k.tube([[.25, -10, 0], [1.5, -10, .1], [2.4, -9.8, 0]], .06, k.mat(0x26282b));
      const wd = k.dots(46, .05, k.glow(0x9ccbe6)), el = flow(T, k, [[2.4, -.4, .1], [1.4, -.95, .5], [.9, -1.4, .6], [.95, -6, .75], [1, -9.9, .85], [2.4, -9.6, .6]], 16, .075, k.glow(0xffe680)); let t = 0;
      const air = () => { for (let i = 0; i < 46; i++) { const u = (i * .618 + t * .22) % 1, a = i * i * 1.37, r = 1 + (i * .37 % 1) * 4.6, s = u > .4 ? 1 + (u - .4) * .35 : 1; wd.userData.set(i, -7.5 + u * 13, r * s * Math.cos(a), r * s * Math.sin(a)); } }; air();
      const ground = k.cyl(3.6, .12, k.mat(0x3d5a3c), 'y', {x: 1.2, y: -10.2, seg: 48}), root = k.group(rotor, low, gear, high, brake, gen, bed, shell, tower, yaw, vane, cable, link, trans, ground, wd, el);
      return {root, parts: {blades: blade, hub, low, gearbox: gear, high, brake, generator: gen, yaw, vane, tower, transformer: trans}, tick: dt => { t += dt; rotor.rotation.x += dt * .9; g1.rotation.x += dt * .9; high.rotation.x += dt * 9; el.userData.step(dt, .2); air(); }};
    },
    parts: [
      part('blades', 'Blades', 'Catch the wind, shaped so that it lifts them round.', 'They work like an aeroplane’s wing. The biggest are over 100 metres long, and their tips move at around 300 km an hour.', ['Blade', 'Rotor', 'Rotor blades']),
      part('hub', 'Hub', 'Joins the blades and turns them to suit the wind.', 'In a storm it twists the blades edge-on so they stop.'),
      part('low', 'Main shaft', 'Turns slowly, with great force, at the speed of the blades.', 'Around 10 to 20 turns a minute.', ['Low-speed shaft', 'Slow shaft', 'Low speed shaft']),
      part('gearbox', 'Gearbox', 'Trades slow and strong for fast.', 'It speeds the turning up around a hundred times. Bicycle gears do the same. Some turbines skip it and use a much bigger generator.', ['Gears', 'Gear box']),
      part('high', 'High-speed shaft', 'Spins at over a thousand turns a minute.', 'It carries the sped-up turning to the generator.', ['Fast shaft', 'High speed shaft']),
      part('brake', 'Brake', 'Holds everything still for repairs and emergencies.', 'A disc, like the one on a car’s wheel.', ['Disc brake']),
      part('generator', 'Generator', 'Turns movement into electricity.', 'Magnets spinning past coils of wire push electrons along: an electric motor run backwards.'),
      part('yaw', 'Yaw drive', 'Turns the whole top to face the wind.', 'Windmills in the Netherlands were turned by hand, or by a small extra wheel.', ['Yaw motor', 'Yaw', 'Yaw bearing']),
      part('vane', 'Wind vane', 'Senses which way the wind blows.', 'A computer reads it and tells the turbine where to point.', ['Weather vane', 'Vane']),
      part('tower', 'Tower', 'Lifts the blades up to where the wind is stronger.', 'Wind speeds up with height. Doubling the wind’s speed gives eight times the power.'),
      part('transformer', 'Transformer', 'Raises the voltage so that less energy is lost on the way.', 'High voltage means less current for the same power, and less heat wasted in the cables.')],
    steps: [{n: 'Face the wind', d: 'The vane reads the wind, and the yaw drive turns the top into it.', ids: ['vane', 'yaw']}, {n: 'Turn', d: 'Air flowing over the blades lifts them round, and the main shaft turns with them.', ids: ['blades', 'hub', 'low']}, {n: 'Speed up', d: 'The gearbox turns slow and strong into fast.', ids: ['gearbox', 'high']}, {n: 'Make electricity', d: 'The generator turns the spinning into current, and the transformer readies it for the grid.', ids: ['generator', 'transformer']}],
    world: 'Wind is sunlight at one remove: the Sun heats the Earth unevenly, and air moves to even it out. Wind turns grain mills and fills sails in history, and now makes roughly a twelfth of the world’s electricity. Its weak point is calm days, so grids need storage, other sources or long cables.',
    links: [['Wind turbine on Grokipedia', 'https://grokipedia.com/page/Wind_turbine']],
    origin: {q: 'James Blyth lights his cottage with a wind turbine, among the first to make electricity', n: 'Marykirk', ll: [-2.52, 56.78], y: 1887, g: 'James_Blyth_(engineer)', d: 'In July 1887 James Blyth put up a turbine with cloth sails at Marykirk in Scotland and lit his holiday cottage. He offered the spare power to the village, which is said to have turned it down as the work of the devil.'}
  });

  /* ---------- nuclear power station ---------- */
  Models.add({id: 'nuclear', rel: 'phys-modern', n: 'Nuclear power station', d: 'Splitting atoms to boil water.', view: {yaw: .12, pitch: .22},
    build(T, k) {
      const steel = k.metal(0xb9c1c9, {side: T.DoubleSide}), con = k.mat(0xb8b4aa, {side: T.DoubleSide}), dark = k.metal(0x4a5057), hotP = k.metal(0xc8603c), coldP = k.metal(0x5a86c0), white = k.mat(0xd9dee2);
      const dome = k.lathe([[3.1, -2.6], [3.1, 2], [2.9, 3], [2.2, 4], [1.2, 4.6], [0, 4.8]], con, 'y', {from: 1.15, arc: 4.0, x: -5.6}), floor = k.box(19.5, .25, 6.2, k.mat(0x4c5a4a), 1.9, -2.75, 0);
      const vessel = k.lathe([[0, -2], [.7, -1.85], [1, -1.3], [1, 1], [.7, 1.5], [0, 1.65]], k.metal(0x7f8a96, {side: T.DoubleSide}), 'y', Object.assign({x: -6.5}, {from: 1, arc: 4.4}));
      const rodsX = [-.45, -.15, .15, .45], fuel = k.group(rodsX.flatMap(x => [-.4, -.1, .2].map(z => k.cyl(.055, 1.7, k.glow(0x8ee08a), 'y', {x: -6.5 + x, y: -.75, z, seg: 10})))), ctrl = k.group(rodsX.slice(0, 3).map(x => k.cyl(.05, 1.9, k.mat(0x2b2d31), 'y', {x: -6.35 + x, y: .95, z: .05, seg: 10})), k.box(1, .12, .3, dark, -6.5, 1.95, .05));
      const sg = k.group(k.lathe([[0, -1.6], [.55, -1.5], [.62, 0], [.85, .6], [.85, 2], [.5, 2.5], [0, 2.6]], k.glass(0xc4d4e0, .3), 'y', {x: -3.9}), k.tube([[-4.15, -1.3, 0], [-4.2, .6, 0], [-3.9, 1.1, 0], [-3.6, .6, 0], [-3.65, -1.3, 0]], .08, hotP), k.tube([[-4, -1.3, .22], [-4.02, .4, .22], [-3.9, .7, .22], [-3.78, .4, .22], [-3.8, -1.3, .22]], .07, hotP));
      const pump = k.group(k.cyl(.36, .6, k.metal(0x5a9a78), 'y', {x: -5.2, y: -1.85}), k.cyl(.2, .5, dark, 'y', {x: -5.2, y: -1.35}));
      const L1 = [[-5.6, .5, 0], [-4.9, .6, 0], [-4.6, -1.4, 0], [-4.15, -1.3, 0], [-4.2, .6, 0], [-3.9, 1.1, 0], [-3.6, .6, 0], [-3.65, -1.4, 0], [-3.8, -2.1, 0], [-5.2, -2.05, 0], [-6.1, -1.5, 0], [-6.5, -.8, .5], [-6.3, .3, .5]], pipe1 = k.group(k.tube([[-5.5, .5, 0], [-4.9, .6, 0], [-4.6, -1.4, 0], [-4.15, -1.4, 0]], .12, hotP), k.tube([[-3.65, -1.4, 0], [-3.8, -2.1, 0], [-5.2, -2.05, 0], [-5.9, -1.5, 0]], .12, coldP));
      const st = k.group([0, 1, 2, 3, 4, 5].map(i => k.put(k.group(blades(T, 20, .25, .5 + i * .1, .12, .7, k.metal(0xb87a4a))), .6 + i * .32, 0, 0)), k.cyl(.13, 4.4, steel, 'x', {x: 2.3})), tcase = k.lathe([[.75, .3], [1.25, 2.6], [1.2, 2.6], [.7, .3]], k.metal(0x7f8a96, {side: T.DoubleSide}), 'x', CUT), turb = k.group(st, tcase); turb.position.y = .4;
      const gen = k.group(k.cyl(.8, 1.7, k.metal(0x4a6fc0), 'x', {x: 4.3, y: .4}), [0, 1, 2, 3, 4].map(i => k.ring(.8, .05, k.metal(0xd08a4a), 'x', {x: 3.7 + i * .3, y: .4})));
      const cond = k.group(k.box(2.5, 1.1, 1.6, k.glass(0x9cc0dc, .3), 1.7, -1.75, 0), [0, 1, 2].map(i => k.cyl(.07, 2.5, coldP, 'x', {x: 1.7, y: -1.5 - i * .25, z: .2}))), L2 = [[-3.9, 1.9, 0], [-3.9, 3.1, 0], [-2.2, 3.1, 0], [-.6, 2.4, 0], [.3, .9, 0], [1.2, .5, .5], [2.3, .2, .5], [2.3, -1, .3], [1.5, -1.7, .3], [.2, -2.1, .3], [-1.8, -2.2, .3], [-3.1, -1, .2], [-3.9, 0, .3], [-3.9, 1.2, .3]];
      const pipe2 = k.group(k.tube([[-3.9, 2.5, 0], [-3.9, 3.1, 0], [-2.2, 3.1, 0], [-.6, 2.4, 0], [.4, 1, 0]], .13, white), k.tube([[.5, -2.1, .3], [-1.8, -2.2, .3], [-3.1, -1, .2], [-3.4, -.6, .2]], .1, coldP));
      const tower = k.lathe([[2.1, -2.6], [1.65, -.6], [1.4, 1.4], [1.5, 3], [1.6, 3.4]], con, 'y', {x: 8.8, from: .9, arc: 4.9}), L3 = [[2.9, -1.5, .2], [5, -2.2, .4], [7.4, -2, .4], [8.8, -.9, .3], [8.4, -2.3, .5], [6, -2.5, .8], [3, -2, .5]], pipe3 = k.group(k.tube([[2.9, -1.5, .2], [5, -2.2, .4], [7.4, -2, .4]], .09, coldP), k.tube([[7, -2.45, .8], [5, -2.45, .8], [2.9, -2, .5]], .09, coldP));
      const f1 = flow(T, k, L1.map(p => [p[0], p[1], p[2] + .16]), 26, .085, k.glow(0xff9a5a), true), f2 = flow(T, k, L2.map(p => [p[0], p[1], p[2] + .16]), 40, .075, k.glow(0xf2f6fa), true), f3 = flow(T, k, L3.map(p => [p[0], p[1], p[2] + .12]), 22, .075, k.glow(0x6ab0f0), true), cloud = k.dots(34, .42, k.mat(0xf2f5f7, {transparent: true, opacity: .28, depthWrite: false})); let t = 0;
      const puff = () => { for (let i = 0; i < 34; i++) { const u = (i * .618 + t * .12) % 1; cloud.userData.set(i, 8.8 + Math.sin(i * 2.4) * (.8 + u * .8) + u * 1.2, 1.5 + u * 4.6, Math.cos(i * 2.4) * (.8 + u * .6), .6 + u * 1.3); } }; puff();
      const root = k.group(dome, floor, vessel, fuel, ctrl, sg, pump, pipe1, pipe2, pipe3, turb, gen, cond, tower, f1, f2, f3, cloud);
      return {root, parts: {containment: dome, vessel, fuel, control: ctrl, pump, steamgen: sg, turbine: turb, generator: gen, condenser: cond, tower, pipes: [pipe1, pipe2, pipe3]}, tick: dt => { t += dt; f1.userData.step(dt, .07); f2.userData.step(dt, .06); f3.userData.step(dt, .06); st.rotation.x += dt * 4; ctrl.position.y = .12 * Math.sin(t * .4); puff(); }};
    },
    parts: [
      part('containment', 'Containment building', 'A thick concrete shell that keeps radiation in if something goes wrong.', 'Chernobyl had nothing like it. At Three Mile Island it held nearly everything in.', ['Containment', 'Containment dome', 'Dome']),
      part('vessel', 'Reactor vessel', 'The steel pot where the atoms split.', 'Its walls are around 20 cm thick, and the water inside is kept under such pressure that it stays liquid above 300 °C.', ['Reactor', 'Pressure vessel', 'Reactor pressure vessel']),
      part('fuel', 'Fuel rods', 'Hold the uranium whose atoms split and give off heat.', 'A pellet the size of a fingertip gives as much heat as about a tonne of coal. Used fuel stays dangerous for thousands of years.', ['Fuel rod', 'Uranium', 'Uranium rods', 'Fuel']),
      part('control', 'Control rods', 'Soak up neutrons to slow or stop the reaction.', 'Drop them all the way in and the chain reaction stops within seconds, though leftover heat still has to be cooled away for days.', ['Control rod']),
      part('pump', 'Coolant pump', 'Keeps water moving through the reactor.', 'When the pumps lost power at Fukushima in 2011, the fuel overheated and melted.', ['Pump', 'Pumps']),
      part('steamgen', 'Steam generator', 'Lets the hot reactor water boil separate, clean water.', 'The two never mix, so the steam that leaves the dome is not radioactive.', ['Steam generators', 'Heat exchanger']),
      part('turbine', 'Turbine', 'Is spun by the steam.', 'From here on, a nuclear station is the same as a coal one.', ['Steam turbine']),
      part('generator', 'Generator', 'Turns the spinning into electricity.', 'Faraday’s discovery of 1831, at the end of nearly every kind of power station.'),
      part('condenser', 'Condenser', 'Cools the used steam back into water.', 'James Watt’s idea again, two and a half centuries on.'),
      part('tower', 'Cooling tower', 'Gets rid of the left-over heat into the air.', 'What comes out of the top is cloud: water droplets, not smoke. About two thirds of the heat is lost this way or to a river or the sea.', ['Cooling towers']),
      part('pipes', 'Pipes', null, 'Three separate loops of water: reactor, steam and cooling.')],
    steps: [{n: 'Split', d: 'A neutron hits a uranium atom, which splits, gives off heat and frees more neutrons that split more atoms. Control rods set the pace.', ids: ['fuel', 'control', 'vessel']}, {n: 'Carry the heat', d: 'Water under high pressure (orange) takes the heat to the steam generator and boils separate water there.', ids: ['pump', 'steamgen']}, {n: 'Spin', d: 'The steam (white) spins the turbine, which turns the generator.', ids: ['turbine', 'generator']}, {n: 'Cool', d: 'A third loop (blue) condenses the steam and gives its heat to the air in the cooling tower.', ids: ['condenser', 'tower']}],
    world: 'Nuclear power makes about a tenth of the world’s electricity and almost no carbon dioxide. Counting accidents and air pollution, it has killed far fewer people for each unit of energy than coal, oil or gas. It is slow and expensive to build, its waste needs guarding, and the same knowledge can make bombs.',
    links: [['Nuclear power on Grokipedia', 'https://grokipedia.com/page/Nuclear_power'], ['Steam engine, its ancestor', '#learn/3d/steam']],
    origin: {q: 'The first nuclear power station to feed a public electricity grid starts up', n: 'Obninsk', ll: [36.61, 55.1], y: 1954, g: 'Obninsk_Nuclear_Power_Plant', d: 'Obninsk, in the Soviet Union, began supplying the grid on 27 June 1954, less than nine years after the atomic bombs on Hiroshima and Nagasaki.'}
  });

  /* ---------- fridge ---------- */
  Models.add({id: 'fridge', rel: 'phys-mechanics', n: 'Refrigerator', d: 'It does not make cold. It moves heat.', view: {yaw: -.75, pitch: .15},
    build(T, k) {
      const white = k.mat(0xe4e8eb), dark = k.metal(0x33373c), hot = k.metal(0xd0603c), cold = k.metal(0x5a96d8);
      const walls = k.group(k.box(4.2, .3, 3, white, 0, 4, 0), k.box(4.2, .3, 3, white, 0, -2.4, 0), k.box(.3, 6.7, 3, white, 2.1, .8, 0), k.box(.12, 6.2, .14, white, -2.05, .8, 1.4));
      const back = k.mesh(new T.BoxGeometry(4.2, 6.1, .22), k.glass(0xdfe8ee, .25), 0, .8, -1.4), shelves = k.group([0, 1, 2].map(i => k.box(3.8, .06, 2.3, k.glass(0xcfe4f0, .4), 0, -.9 + i * 1.35, .1)));
      const food = k.group(k.cyl(.28, .9, k.mat(0xf4f6f8), 'y', {x: -1, y: -.4, z: .2}), k.box(.8, .5, .7, k.mat(0xe0b04a), .5, -.6, .2), k.ball(.28, k.mat(0xc8463c), -.8, .76, .3), k.ball(.28, k.mat(0x7ab04a), -.2, .76, .4), k.ball(.28, k.mat(0xc8463c), .3, .76, .1), k.cyl(.35, .4, k.mat(0x8a5a3a), 'y', {x: .9, y: 2.05, z: .2}));
      const zig = (x0, x1, y0, y1, n, z) => { const p = []; for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; p.push(i % 2 ? [x1, y, z] : [x0, y, z], i % 2 ? [x0, y, z] : [x1, y, z]); } return p; };
      const E = zig(-1.5, 1.5, 3.5, 2.5, 4, -1.1), C = zig(1.5, -1.5, -.9, 3.3, 8, -1.9), evap = k.tube(E, .085, cold), cond = k.group(k.tube(C, .085, hot), Array.from({length: 15}, (_, i) => k.box(.025, 4.5, .03, dark, -1.4 + i * .2, 1.2, -1.8)));
      const comp = k.group(k.lathe([[0, -.6], [.7, -.5], [.85, 0], [.7, .5], [0, .62]], dark, 'y', {x: .9, y: -3.2, z: -.9}), k.box(2.2, .12, 1.6, k.metal(0x70777f), .8, -3.85, -.9)), valve = k.group(k.ball(.26, k.metal(0xc79a4b), -1.5, 2.95, -1.65), k.tube([[-1.5, 3.3, -1.9], [-1.62, 3.15, -1.7], [-1.5, 2.95, -1.6], [-1.6, 3.3, -1.25], [-1.5, 3.5, -1.1]], .045, k.metal(0xc79a4b)));
      const up = [[1.4, -2.9, -1], [1.7, -2.2, -1.9], [1.5, -.9, -1.9]], down = [[1.5, 2.5, -1.1], [1.85, 1.6, -1.25], [1.85, -2, -1.25], [.6, -2.6, -1], [.6, -2.9, -.95]], pipes = k.group(k.tube(up, .085, hot), k.tube(down, .085, cold)), thermo = k.group(k.box(.55, .35, .12, k.mat(0x2f3338), 1.2, 3.55, 1), k.cyl(.1, .12, k.mat(0x7cc99a), 'z', {x: 1.2, y: 3.55, z: 1.1}));
      const last = C[C.length - 1], f1 = flow(T, k, [[.9, -3.2, -.9]].concat(up, C), 44, .11, k.glow(0xff9a5a)), f2 = flow(T, k, [last, [-1.5, 2.95, -1.6]].concat(E, down), 34, .11, k.glow(0x8fd0ff)), heat = k.dots(24, .06, k.glow(0xff7a4a)), inn = k.dots(18, .06, k.glow(0xffb08a)); let t = 0;
      const warm = () => { for (let i = 0; i < 24; i++) { const u = (i * .618 + t * .3) % 1; heat.userData.set(i, -1.5 + (i * .37 % 1) * 3, -.6 + (i * .73 % 1) * 3.8 + u * .8, -2 - u * 1.7, 1 - u * .7); } for (let i = 0; i < 18; i++) { const u = (i * .618 + t * .2) % 1, x = -1.2 + (i * .37 % 1) * 2.4; inn.userData.set(i, x, -.4 + u * 3.2, .7 - u * 1.6, 1 - u * .5); } }; warm();
      const root = k.group(walls, back, shelves, food, evap, cond, comp, valve, pipes, thermo, f1, f2, heat, inn);
      return {root, parts: {compressor: comp, condenser: cond, valve, evaporator: evap, thermostat: thermo, walls, pipes, food: [food, shelves]}, tick: dt => { t += dt; f1.userData.step(dt, .07); f2.userData.step(dt, .09); warm(); comp.position.x = .012 * Math.sin(t * 40); }};
    },
    parts: [
      part('compressor', 'Compressor', 'Squeezes the gas, which makes it hot.', 'The humming lump at the bottom, and the part that uses nearly all the electricity. A bicycle pump warms up for the same reason.', ['Pump']),
      part('condenser', 'Condenser', 'The warm pipes outside, where the gas gives its heat to the room and turns to liquid.', 'Feel behind or under a fridge. A fridge left open heats the kitchen.', ['Condenser coils', 'Condenser coil']),
      part('valve', 'Expansion valve', 'A narrow gap where the liquid sprays through, expands and turns very cold.', 'A spray can gets cold for the same reason.', ['Capillary tube', 'Valve', 'Throttle valve']),
      part('evaporator', 'Evaporator', 'The cold pipes inside, where the liquid boils and soaks up heat from the food.', 'Sweat cools you in the same way: turning a liquid to gas takes heat.', ['Evaporator coils', 'Evaporator coil']),
      part('thermostat', 'Thermostat', 'Turns the machine on when it gets too warm inside.', 'About 4 °C is right. Most germs that spoil food grow slowly there, but they do still grow.'),
      part('walls', 'Insulation', 'Slows the heat leaking back in.', 'Foam full of tiny bubbles. A thick coat works the same way.', ['Walls', 'Insulated walls', 'Foam']),
      part('pipes', 'Pipes', null, 'They carry the refrigerant, a fluid that boils at a low temperature, round and round.'), part('food', 'Food', null, 'It keeps several times longer here than in a warm room.')],
    steps: [{n: 'Squeeze', d: 'The compressor squeezes the refrigerant gas. It comes out hot (orange).', ids: ['compressor', 'pipes']}, {n: 'Give away heat', d: 'In the pipes outside it cools to room temperature and becomes liquid. The room takes the heat.', ids: ['condenser']}, {n: 'Expand', d: 'Squirted through the narrow valve, it expands and its temperature plunges (blue).', ids: ['valve']}, {n: 'Take in heat', d: 'Inside, the cold liquid boils into gas and takes heat from the food. Then back to the compressor.', ids: ['evaporator', 'food']}],
    world: 'Fridges made it possible to eat fresh food far from farms, ship meat across oceans and keep vaccines alive. Air conditioners are the same machine, and so are heat pumps, which warm a house by cooling the outdoors. Older refrigerants, the CFCs, tore a hole in the ozone layer; nearly every country agreed in 1987 to stop using them, and it is healing.',
    links: [['Refrigerator on Grokipedia', 'https://grokipedia.com/page/Refrigerator']],
    origin: {q: 'Jacob Perkins patents the first refrigerator that works by squeezing and boiling a fluid', n: 'London', ll: [-.12, 51.51], y: 1834, g: 'Jacob_Perkins', d: 'Jacob Perkins, an American living in London, patented it in 1834. For decades ice cut from frozen lakes and shipped around the world was still cheaper.'}
  });

  /* ---------- computer ---------- */
  Models.add({id: 'computer', rel: 'tech-computing', n: 'Computer', d: 'What each part inside the box is for.', view: {yaw: .45, pitch: .12},
    build(T, k) {
      const pcb = k.mat(0x1f5a44), black = k.mat(0x24272b), metal = k.metal(0x9aa3ad), gold = k.metal(0xd0a850), alu = k.metal(0xc4ccd4);
      const casing = k.group(k.box(.12, 8, 3.2, k.metal(0x4a5057), -4, 0, 0), k.box(.12, 8, 3.2, k.metal(0x4a5057), 4, 0, 0), k.box(8, .12, 3.2, k.metal(0x4a5057), 0, 4, 0), k.box(8, .12, 3.2, k.metal(0x4a5057), 0, -4, 0), k.box(8, 8, .1, k.metal(0x3b4046), 0, 0, -1.55));
      const traces = []; for (let i = 0; i < 26; i++) { const y = -1.6 + (i * .618 % 1) * 5, x = -3 + (i * .37 % 1) * 4; traces.push(k.box(.5 + (i % 4) * .4, .025, .02, gold, x, y, -1.25)); }
      const board = k.group(k.box(6, 5.6, .12, pcb, -.8, 1, -1.35), traces, [0, 1, 2, 3, 4, 5].map(i => k.cyl(.11, .3, k.metal(0x707a84), 'z', {x: -3.3, y: 3 - i * .32, z: -1.12})));
      const cpu = k.group(k.box(1.15, 1.15, .08, pcb, -1.2, 2, -1.22), k.box(.9, .9, .1, alu, -1.2, 2, -1.14)), fins = k.group(Array.from({length: 9}, (_, i) => k.box(.05, 1.5, .7, alu, -1.8 + i * .15, 2, -.55))), fanB = k.group([0, 1, 2, 3, 4, 5, 6].map(i => { const b = k.box(.5, .2, .04, k.mat(0x6f7c88), .36, 0, 0); b.rotation.x = .5; const g = k.group(b); g.rotation.z = i * TAU / 7; return g; }), k.cyl(.17, .14, black, 'z')); fanB.position.set(-1.2, 2, -.02);
      const cooler = k.group(fins, fanB, k.ring(.72, .05, black, 'z', {x: -1.2, y: 2, z: -.02}));
      const ram = k.group([0, 1].map(i => k.group(k.box(.09, 2.4, .6, pcb, .6 + i * .34, 2, -1), [0, 1, 2, 3, 4, 5].map(j => k.box(.12, .26, .34, black, .6 + i * .34, 1.05 + j * .38, -.98)))));
      const gf = x => { const g = k.group([0, 1, 2, 3, 4, 5, 6].map(i => { const b = k.box(.42, .18, .03, k.mat(0x8a96a2), .32, 0, 0); b.rotation.x = .5; const q = k.group(b); q.rotation.z = i * TAU / 7; return q; }), k.cyl(.14, .1, black, 'z')); g.position.set(x, -.75, .34); return g; }, g1 = gf(-2.2), g2 = gf(-.6);
      const gpu = k.group(k.box(4.2, 1.5, .5, k.mat(0x3a3f47), -1.5, -.75, .02), k.box(4.2, .1, 1.4, pcb, -1.5, -.2, -.6), g1, g2, k.ring(.66, .04, metal, 'z', {x: -2.2, y: -.75, z: .3}), k.ring(.66, .04, metal, 'z', {x: -.6, y: -.75, z: .3}));
      const ssd = k.group(k.box(1.5, .42, .07, k.mat(0x18324a), 1.1, -.1, -1.2), k.box(.4, .3, .09, black, .75, -.1, -1.14), k.box(.4, .3, .09, black, 1.3, -.1, -1.14)), psu = k.group(k.box(3, 1.5, 2.4, k.mat(0x33373c), -2.3, -3.1, -.2), k.ring(.55, .05, metal, 'z', {x: -2.3, y: -3.1, z: 1.02}), k.ring(.3, .04, metal, 'z', {x: -2.3, y: -3.1, z: 1.02}), k.tube([[-.8, -3, 0], [1.6, -2.8, .2], [2.6, -1, .1], [2.5, 1.5, -.6], [2, 2, -1.1]], .12, k.mat(0x8a3a34)));
      const ff = k.group([0, 1, 2, 3, 4, 5, 6].map(i => { const b = k.box(.04, .6, .24, k.mat(0x6f7c88), 0, .45, 0); b.rotation.y = .6; const g = k.group(b); g.rotation.x = i * TAU / 7; return g; }), k.cyl(.18, .14, black, 'x')); ff.position.set(3.75, 1.2, 0); const fan = k.group(ff, k.ring(.85, .07, black, 'x', {x: 3.75, y: 1.2}));
      const d = k.glow(0x8ff0c0), f1 = flow(T, k, [[1.1, -.1, -1.05], [.8, .5, -1.1], [.75, 1.4, -.75]], 7, .055, d), f2 = flow(T, k, [[.6, 2.5, -.75], [-.1, 2.5, -1.1], [-.7, 2.2, -1.02]], 8, .055, d), f3 = flow(T, k, [[-1.2, 1.4, -1.05], [-1.2, .6, -1.1], [-1.3, -.1, -.7]], 7, .055, d);
      const root = k.group(casing, board, cpu, cooler, ram, gpu, ssd, psu, fan, f1, f2, f3);
      return {root, parts: {board, cpu, cooler, ram, gpu, ssd, psu, fan, casing}, tick: dt => { fanB.rotation.z += dt * 7; g1.rotation.z += dt * 5; g2.rotation.z -= dt * 5; ff.rotation.x += dt * 5; [f1, f2, f3].forEach(f => f.userData.step(dt, .5)); }};
    },
    parts: [
      part('cpu', 'Processor', 'Follows the instructions, billions of them a second.', 'Also called the CPU. It holds billions of switches called transistors, each far smaller than a virus. Tap the cooler’s edge to look behind it.', ['CPU', 'Central processing unit', 'Microprocessor', 'Chip']),
      part('cooler', 'Cooler', 'Carries heat away from the processor.', 'A chip smaller than a stamp can give off as much heat as an old light bulb or two. Metal fins and a fan spread it into the air.', ['Heat sink', 'Heatsink', 'CPU cooler', 'Fan and heat sink']),
      part('ram', 'Memory', 'Holds what you are working on right now, and forgets it when the power goes.', 'Also called RAM. Like the top of a desk: quick to reach but limited, with the drive as the filing cabinet.', ['RAM', 'Random-access memory', 'Random access memory']),
      part('ssd', 'Storage drive', 'Keeps your files when the power is off.', 'Also called an SSD. It traps electric charge in billions of tiny cells. Older hard disks used spinning magnetic plates.', ['SSD', 'Solid-state drive', 'Solid state drive', 'Hard drive', 'Storage', 'Drive', 'Hard disk']),
      part('gpu', 'Graphics card', 'Does thousands of simple sums at the same time, for pictures and for AI.', 'Also called a GPU. Made for games; the same kind of sums trains today’s AI models.', ['GPU', 'Graphics processing unit', 'Video card']),
      part('board', 'Motherboard', 'Connects all the parts to each other.', 'Copper tracks thinner than a hair carry the signals between them.', ['Mainboard', 'Main board']),
      part('psu', 'Power supply', 'Turns mains electricity into the low, steady voltage the chips need.', 'From 120 or 230 volts of alternating current down to 12 volts or less of direct current.', ['PSU', 'Power supply unit']),
      part('fan', 'Case fan', 'Blows cool air through the box.', 'Data centres spend a good share of their electricity on cooling.', ['Fan']),
      part('casing', 'Case', null, 'A metal box that protects the parts and blocks electrical noise.')],
    steps: [{n: 'Fetch', d: 'You open a program. It is copied from the storage drive into memory, which is far quicker to reach.', ids: ['ssd', 'ram']}, {n: 'Work', d: 'The processor reads instructions from memory, adds, compares and moves numbers, and writes the results back.', ids: ['ram', 'cpu']}, {n: 'Draw', d: 'The graphics card works out the colour of millions of dots, many times a second, and sends them to the screen.', ids: ['gpu']}, {n: 'Power and cool', d: 'Every switch that flips turns a little electricity into heat, so it must all be fed and cooled.', ids: ['psu', 'cooler', 'fan']}],
    world: 'A phone is the same machine on a few chips. Making them may be the most complicated work people do: designs mostly from the United States, machines from the Netherlands, chemicals from Japan and the most advanced chips mostly from Taiwan. That makes one island matter to the whole world economy.',
    links: [['Computers, the internet and AI: the subject', '#learn/subject/tech-computing'], ['Microprocessor on Grokipedia', 'https://grokipedia.com/page/Microprocessor'], ['Markets', '#markets']],
    origin: {q: 'Intel sells the first microprocessor, a whole processor on one chip', n: 'Santa Clara', ll: [-121.95, 37.35], y: 1971, g: 'Intel_4004', d: 'The Intel 4004 came out in November 1971, made for a Japanese calculator. It had about 2,300 transistors; today’s chips have tens of billions.'}
  });

  /* ---------- cell ---------- */
  Models.add({id: 'cell', rel: 'life-cells-genetics', n: 'An animal cell', d: 'A city too small to see, and you are made of about 30 trillion of them.', view: {yaw: .1, pitch: .5},
    build(T, k) {
      const cutBall = (r, m, o) => { const g = new T.SphereGeometry(r, 56, 36, 0, TAU, PI * .5, PI * .5); return k.mesh(g, m); };
      const rim = k.ring(5, .13, k.mat(0xe0a06a), 'y'), membrane = k.group(cutBall(5, k.mat(0xd9925c, {side: T.DoubleSide, transparent: true, opacity: .55})), rim); membrane.scale.y = .72;
      const jelly = k.cyl(4.85, .05, k.mat(0x7fb0c8, {transparent: true, opacity: .25, depthWrite: false}), 'y', {y: -.35, seg: 64});
      const nuc = k.group(k.mesh(new T.SphereGeometry(1.55, 44, 30, .5, TAU - 1.7), k.mat(0x7d6ac0, {side: T.DoubleSide})), k.tube(Array.from({length: 26}, (_, i) => [Math.sin(i * 2.1) * .85, Math.sin(i * 1.3) * .8, Math.cos(i * 1.7) * .85]), .06, k.mat(0xe0d26a))); nuc.position.set(-.9, .1, -.5); nuc.rotation.y = -.35;
      const nucleolus = k.ball(.48, k.mat(0x4a3a8a), -.9, .1, -.4);
      const mito = (x, y, z, r) => { const c = new T.SphereGeometry(.42, 24, 16); c.scale(1.9, 1, 1); const fold = Array.from({length: 13}, (_, i) => [-.58 + i * .097, .35, (i % 2 ? .2 : -.2)]); const g = k.group(k.mesh(c, k.mat(0xd0603c, {transparent: true, opacity: .72})), k.tube(fold, .05, k.mat(0xf2c08a))); g.position.set(x, y, z); g.rotation.y = r; return g; }, mitos = k.group(mito(2.7, 0, 1.5, .5), mito(-3.3, 0, 1.6, -.8), mito(.6, .05, 3.2, .1), mito(2.6, 0, -2.6, 1), mito(-2.6, 0, -3, .4));
      const sheet = (r, a0, a1, m) => { const g = new T.TorusGeometry(r, .17, 10, 46, a1 - a0); g.rotateX(PI / 2); g.scale(1, 1.9, 1); const s = k.mesh(g, m); s.rotation.y = -a0; return s; };
      const rough = k.group([2, 2.38, 2.76].map((r, i) => sheet(r, 2.3 + i * .12, 4.6 - i * .1, k.mat(0x5a8ad0)))); rough.position.set(-.9, 0, -.5);
      const ribo = k.dots(120, .07, k.mat(0x2b3a5a)); for (let i = 0; i < 120; i++) { if (i < 80) { const r = [2, 2.38, 2.76][i % 3] + (i % 2 ? .12 : -.12), a = 2.4 + (i * .618 % 1) * 2; ribo.userData.set(i, -.9 + r * Math.cos(a), .3, -.5 + r * Math.sin(a)); } else { const a = i * 2.4, r = 1.8 + (i * .37 % 1) * 2.6; ribo.userData.set(i, r * Math.cos(a), .12, r * Math.sin(a)); } }
      const smooth = k.group([0, 1, 2, 3].map(i => k.tube([[1, 0, -1.5 - i * .33], [1.6, .12, -1.2 - i * .4], [2.1, -.05, -1.6 - i * .36], [2.8, .1, -1.1 - i * .3], [3.3, 0, -1.3 - i * .2]], .13, k.mat(0x6ac0b0))));
      const golgi = k.group([0, 1, 2, 3, 4].map(i => { const g = new T.TorusGeometry(1.5 - i * .06, .13, 10, 30, 1.5 - i * .12); g.rotateX(PI / 2); g.scale(1, 1.6, 1); const m = k.mesh(g, k.mat(0xe0b04a), -.0, 0, i * .33); m.rotation.y = -.82 - i * .06; return m; })); golgi.position.set(-1.5, 0, 1.1);
      const lys = k.group([[3.6, .1, .2], [1.8, .1, 2.6], [-1, .1, 3.9], [-3.9, .1, .2], [3.5, .1, -1]].map(p => k.ball(.3, k.mat(0x8ac04a), ...p))), cent = k.group([0, 1].map(j => { const g = k.group(Array.from({length: 9}, (_, i) => k.cyl(.045, .75, k.mat(0xd86a9a), 'y', {x: .2 * Math.cos(i * TAU / 9), z: .2 * Math.sin(i * TAU / 9), seg: 8}))); if (j) { g.rotation.z = PI / 2; g.position.set(.62, 0, 0); } return g; })); cent.position.set(1.5, .25, .6);
      const skel = k.group(Array.from({length: 22}, (_, i) => { const a = i * 2.4, b = a + 1.2 + (i % 5) * .3, r = 4.7; return k.tube([[r * Math.cos(a), -.27, r * Math.sin(a)], [2.2 * Math.cos((a + b) / 2), -.25, 2.2 * Math.sin((a + b) / 2)], [r * Math.cos(b), -.27, r * Math.sin(b)]], .04, k.mat(0x9ab0c0)); }));
      const ves = k.dots(14, .13, k.mat(0xf2d58a)), atp = k.dots(30, .06, k.glow(0xffe680)); let t = 0; const M = [[2.7, 1.5], [-3.3, 1.6], [.6, 3.2], [2.6, -2.6], [-2.6, -3]];
      const go = () => { for (let i = 0; i < 14; i++) { const u = (i / 14 + t * .05) % 1, a = 1.2 + (i % 5) * .35, r = 2.4 + u * 2.4; ves.userData.set(i, -1.2 + r * Math.cos(a) * .9, .25, .6 + r * Math.sin(a) * .85, Math.min(1, (1 - u) * 5)); } for (let i = 0; i < 30; i++) { const m = M[i % 5], u = (i * .618 + t * .25) % 1, a = i * 2.4; atp.userData.set(i, m[0] + (.5 + u * 1.2) * Math.cos(a), .3 + u * .3, m[1] + (.4 + u * 1.2) * Math.sin(a), 1 - u); } }; go();
      const root = k.group(membrane, jelly, nuc, nucleolus, mitos, rough, ribo, smooth, golgi, lys, cent, skel, ves, atp);
      return {root, parts: {membrane, nucleus: nuc, nucleolus, mitochondria: mitos, rough, ribosomes: ribo, smooth, golgi, lysosomes: lys, centrioles: cent, skeleton: skel, cytoplasm: jelly}, tick: dt => { t += dt; go(); }};
    },
    say: p => p.n === 'Golgi apparatus' ? 'the Golgi apparatus' : 'the ' + p.n[0].toLowerCase() + p.n.slice(1),
    parts: [
      part('membrane', 'Cell membrane', 'The city wall and its gates: decides what gets in and out.', 'Two layers of fat molecules, thousands of times thinner than paper. Soap kills many germs by pulling layers like this apart.', ['Membrane', 'Plasma membrane']),
      part('nucleus', 'Nucleus', 'The town hall: keeps the DNA, the plans for everything.', 'Stretched out, the DNA in a single cell would be about two metres long.'),
      part('nucleolus', 'Nucleolus', 'The dark spot inside the nucleus where ribosomes are put together.', 'The busier the cell, the bigger it is.'),
      part('mitochondria', 'Mitochondria', 'The power stations: use oxygen to turn sugar into energy the cell can spend.', 'They were once free-living bacteria, and still have their own DNA, which you get only from your mother. They are why you breathe.', ['Mitochondrion']),
      part('ribosomes', 'Ribosomes', 'The builders: tiny dots that join amino acids into proteins.', 'Every living thing has them. Many antibiotics work by jamming those of bacteria and leaving ours alone.', ['Ribosome']),
      part('rough', 'Rough endoplasmic reticulum', 'Folded sheets dotted with builders, where new proteins are folded and shipped.', 'Cells that make a lot of protein, such as those that make antibodies, are packed with it.', ['Rough ER', 'RER', 'Endoplasmic reticulum', 'ER']),
      part('smooth', 'Smooth endoplasmic reticulum', 'Tubes without dots, which make fats and break down poisons.', 'Liver cells grow more of it in heavy drinkers.', ['Smooth ER', 'SER', 'Endoplasmic reticulum', 'ER']),
      part('golgi', 'Golgi apparatus', 'The post office: finishes proteins, packs them and sends them where they belong.', 'It is named after Camillo Golgi, who saw it in Italy in 1898.', ['Golgi', 'Golgi body', 'Golgi complex'], {g: 'Golgi_apparatus'}),
      part('lysosomes', 'Lysosomes', 'The recycling centers: bags of acid that digest worn-out parts.', 'When one of their enzymes is missing, waste builds up and causes illnesses such as Tay–Sachs disease.', ['Lysosome']),
      part('centrioles', 'Centrioles', 'A pair of small barrels that help pull the chromosomes apart when the cell divides.', 'Most plants manage without them.', ['Centriole', 'Centrosome']),
      part('skeleton', 'Cytoskeleton', 'The roads and scaffolding: threads that hold the shape and carry loads.', 'Motor proteins really do walk along these threads, carrying packages.', ['Skeleton']),
      part('cytoplasm', 'Cytoplasm', 'The watery jelly that everything else sits in.', 'Mostly water, crowded with proteins. Your body’s water is largely inside cells like this.', ['Cytosol'])],
    steps: [{n: 'Read the plans', d: 'A gene in the nucleus is copied into a message, RNA.', ids: ['nucleus', 'nucleolus']}, {n: 'Build', d: 'Ribosomes read the message and build a protein.', ids: ['ribosomes', 'rough']}, {n: 'Pack and send', d: 'The Golgi apparatus finishes it and sends it off in small bubbles, often out through the membrane.', ids: ['golgi', 'membrane', 'skeleton']}, {n: 'Power and clean up', d: 'Mitochondria supply the energy for all this, and lysosomes recycle the waste.', ids: ['mitochondria', 'lysosomes']}],
    world: 'A plant cell has the same parts plus a stiff wall, a big store of water and green chloroplasts that catch sunlight. The oxygen they give off is what your mitochondria use, so you and the plants keep each other going. Cancer is cells dividing when they should not; a virus is a set of plans that hijacks the ribosomes.',
    links: [['Cells and genetics: the subject', '#learn/subject/life-cells-genetics'], ['The human body', '#learn/3d/body'], ['Cell on Grokipedia', 'https://grokipedia.com/page/Cell_(biology)']], note: 'Simplified and not to scale. Colours are only to tell the parts apart.',
    origin: {q: 'Robert Hooke looks at cork through a microscope and names the “cell”', n: 'London', ll: [-.1, 51.51], y: 1665, g: 'Robert_Hooke', d: 'In his book Micrographia, published in London in 1665, Hooke named the tiny boxes he saw after the cells monks live in. They were dead plant cells; living ones were first described by Leeuwenhoek in Delft in the 1670s.'}
  });

  /* ---------- planets ---------- */
  const PL = [['mercury', 'Mercury', 'rocky', .26, 2.9, 0x9a9088, 4.1], ['venus', 'Venus', 'rocky', .42, 3.9, 0xe0c48a, 1.6], ['earth', 'Earth', 'rocky', .45, 5, 0x4a86c8, 1], ['mars', 'Mars', 'rocky', .33, 6.1, 0xc8643c, .53], ['jupiter', 'Jupiter', 'gas', 1.15, 8.6, 0xd0a880, .24], ['saturn', 'Saturn', 'gas', .98, 11.6, 0xe0cc9a, .17], ['uranus', 'Uranus', 'ice', .66, 14.2, 0x9ad4dc, .12], ['neptune', 'Neptune', 'ice', .64, 16.4, 0x4a6ad8, .095], ['pluto', 'Pluto', 'dwarf', .18, 18.2, 0xc8b09a, .08]];
  Models.add({id: 'planets', rel: 'space-solar-system', n: 'The solar system', d: 'Type what kind of world it is, then find it among the others.', view: {yaw: .3, pitch: .62, pad: .74},
    kinds: {star: 'Star', rocky: 'Rocky planet', gas: 'Gas giant', ice: 'Ice giant', dwarf: 'Dwarf planet', moon: 'Moon', belt: 'Asteroids'}, kindLabel: 'Kind', kindAlso: {rocky: ['Rocky', 'Terrestrial planet', 'Terrestrial'], gas: ['Gas', 'Gas planet', 'Giant'], ice: ['Ice', 'Ice planet'], dwarf: ['Dwarf'], belt: ['Asteroid belt', 'Asteroid', 'Rocks']}, kindAsk: p => `What kind of thing ${p.id === 'belt' ? 'makes up the asteroid belt' : 'is ' + (/sun|moon/.test(p.id) ? p.n.replace('The ', 'the ') : p.n)}?`,
    say: p => p.n.replace('The ', 'the '),
    build(T, k) {
      const tex = (c, id) => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d'), b = new T.Color(c), R = i => { const s = Math.sin(i * 127.1 + id.length * 31.7) * 43758.5; return s - Math.floor(s); }; x.fillStyle = '#' + b.getHexString(); x.fillRect(0, 0, 256, 128);
        if (/jup|sat|ura|nep|ven/.test(id)) for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(${R(i) > .5 ? '255,246,230' : '110,66,40'},${(id === 'jupiter' ? .26 : id === 'saturn' ? .15 : .06) * R(i + 50)})`; x.fillRect(0, R(i + 9) * 128, 256, 3 + R(i + 20) * 10); } else for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${R(i) > .5 ? '255,240,220' : '30,20,14'},.12)`; x.beginPath(); x.arc(R(i + 3) * 256, R(i + 7) * 128, 2 + R(i + 11) * 9, 0, 7); x.fill(); }
        if (id === 'jupiter') { x.fillStyle = 'rgba(190,70,40,.8)'; x.beginPath(); x.ellipse(90, 80, 13, 7, 0, 0, 7); x.fill(); } if (id === 'mars') { x.fillStyle = '#f4f0ea'; x.fillRect(0, 0, 256, 6); x.fillRect(0, 123, 256, 5); } const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; return t; };
      const root = k.group(), parts = {}, turn = [], sun = k.group(k.ball(1.75, k.glow(0xffd060), 0, 0, 0, 48), k.mesh(new T.SphereGeometry(2.15, 40, 28), k.ghost(0xffb040, .9))); root.add(sun); parts.sun = sun; const light = new T.PointLight(0xfff2d8, .9, 0, 0); root.add(light);
      PL.forEach(([id, , , r, d, c, w], i) => {
        const m = new T.MeshPhongMaterial({color: 0xffffff, map: id === 'earth' ? (() => { const t = new T.TextureLoader().load('data/tex/earth-2k.jpg', () => {}); t.encoding = T.sRGBEncoding; return t; })() : tex(c, id), shininess: 6, specular: 0x111111}), b = k.ball(r, m, 0, 0, 0, 40), g = k.group(b);
        if (id === 'saturn') { const q = new T.RingGeometry(1.25, 2.1, 72), v = k.mesh(q, new T.MeshBasicMaterial({color: k.lin(0xd9c79a), side: T.DoubleSide, transparent: true, opacity: .75})); v.rotation.x = PI / 2; const v2 = k.mesh(new T.RingGeometry(1.72, 1.79, 72), new T.MeshBasicMaterial({color: 0x14130f, side: T.DoubleSide})); v2.rotation.x = PI / 2; v2.position.y = .01; g.add(k.group(v, v2)); g.rotation.z = .45; }
        if (id === 'uranus') { g.add(k.ring(1, .012, k.mat(0xbcd8dc), 'y')); g.rotation.z = 1.7; }
        const at = k.group(g); root.add(at); parts[id] = g; const pts = Array.from({length: 121}, (_, j) => new T.Vector3(d * Math.cos(j / 60 * PI), 0, d * Math.sin(j / 60 * PI))); root.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({color: 0x3a4250})));
        let mo = null; if (id === 'earth') { mo = k.ball(.14, k.mat(0xb8b8b4), .85, 0, 0, 20); at.add(mo); parts.moon = mo; } turn.push({at, b, d, w, mo, a: i * 2.2 + .6});
      });
      const belt = k.dots(260, .045, k.mat(0x9a8f80)), B = Array.from({length: 260}, (_, i) => [6.95 + (i * .618 % 1) * .55, i * 2.39996, ((i * .37) % 1 - .5) * .25]); root.add(belt); parts.belt = belt; let t = 0;
      const go = dt => { t += dt; turn.forEach(o => { o.a += dt * o.w * .16; o.at.position.set(o.d * Math.cos(o.a), 0, -o.d * Math.sin(o.a)); o.b.rotation.y += dt * .5; if (o.mo) o.mo.position.set(.85 * Math.cos(t * 1.3), 0, -.85 * Math.sin(t * 1.3)); }); B.forEach((p, i) => belt.userData.set(i, p[0] * Math.cos(p[1] + t * .05), p[2], -p[0] * Math.sin(p[1] + t * .05))); }; go(0);
      return {root, parts, tick: go};
    },
    parts: [
      part('sun', 'The Sun', null, 'A ball of hot gas with 99.8% of the mass in the solar system. Hydrogen fuses into helium in its core, and the light takes about 8 minutes to reach you. Nearly all the energy you use began here.', [], {kind: 'star', g: 'Sun'}),
      part('mercury', 'Mercury', null, 'The smallest planet and the closest to the Sun. With almost no air to hold heat, it swings from about 430 °C by day to −180 °C at night.', [], {kind: 'rocky', g: 'Mercury_(planet)'}),
      part('venus', 'Venus', null, 'The hottest planet, at about 465 °C, hotter than Mercury because its thick carbon dioxide traps heat. It is the greenhouse effect taken to the extreme.', [], {kind: 'rocky', g: 'Venus'}),
      part('earth', 'Earth', null, 'The only place known to have life. It is at a distance from the Sun where water can stay liquid.', [], {kind: 'rocky', g: 'Earth'}),
      part('moon', 'The Moon', null, 'Earth’s moon probably formed when something the size of Mars hit the young Earth. Its pull makes the tides, and people walked on it between 1969 and 1972.', [], {kind: 'moon', g: 'Moon', kindAlso: ['Natural satellite', 'Satellite']}),
      part('mars', 'Mars', null, 'Red because its dust is rusty iron. It once had rivers, and it has the tallest volcano known, Olympus Mons.', [], {kind: 'rocky', g: 'Mars'}),
      part('belt', 'The asteroid belt', null, 'Leftover rocks between Mars and Jupiter. All together they weigh much less than our Moon.', [], {kind: 'belt', g: 'Asteroid_belt'}),
      part('jupiter', 'Jupiter', null, 'More than twice as heavy as all the other planets together. Its Great Red Spot is a storm wider than the Earth that has blown for well over a century.', [], {kind: 'gas', g: 'Jupiter'}),
      part('saturn', 'Saturn', null, 'Its rings are pieces of ice and rock, from dust to the size of houses, in a sheet often only about ten metres thick.', [], {kind: 'gas', g: 'Saturn'}),
      part('uranus', 'Uranus', null, 'Lies on its side, probably after a huge collision, so each pole gets about 42 years of sunlight and then 42 of darkness.', [], {kind: 'ice', g: 'Uranus'}),
      part('neptune', 'Neptune', null, 'Found in 1846 by arithmetic: astronomers worked out where it must be from its pull on Uranus, then pointed a telescope there.', [], {kind: 'ice', g: 'Neptune'}),
      part('pluto', 'Pluto', null, 'Called a planet until 2006. Then astronomers agreed that a planet must have cleared its path, and Pluto shares its own with many other icy bodies.', [], {kind: 'dwarf', g: 'Pluto'})],
    steps: [{n: 'The Sun', d: 'It formed about 4.6 billion years ago from a collapsing cloud of gas and dust. The planets are what was left over.', ids: ['sun']}, {n: 'Rocky planets', d: 'Near the young Sun it was too hot for ice and light gas to settle, so small worlds of rock and metal formed.', ids: ['mercury', 'venus', 'earth', 'mars']}, {n: 'Gas giants', d: 'Farther out, ice could form. The cores grew big enough to pull in huge amounts of hydrogen and helium.', ids: ['jupiter', 'saturn']}, {n: 'Ice giants and beyond', d: 'Uranus and Neptune hold more water, ammonia and methane. Past them lie Pluto and other small icy bodies.', ids: ['uranus', 'neptune', 'pluto']}],
    world: 'Our seven days are named after the Sun, the Moon and the five planets you can see without a telescope. Watching the planets move is how Copernicus, Kepler, Galileo and Newton worked out that the Earth goes round the Sun and that one law of gravity rules both apples and moons.',
    links: [['The solar system: the subject', '#learn/subject/space-solar-system'], ['The universe from the Big Bang on', '#universe'], ['Rocket', '#learn/3d/rocket']], note: 'Sizes and distances are not to scale. If the Sun were a football, the Earth would be a peppercorn-sized 2 mm ball about 24 metres away.',
    origin: {q: 'Galileo sees moons circling Jupiter, so not everything circles the Earth', n: 'Padua', ll: [11.88, 45.41], y: 1610, g: 'Galilean_moons', d: 'In January 1610 in Padua, Galileo pointed his home-made telescope at Jupiter and saw four small lights that moved around it.'}
  });
})();
