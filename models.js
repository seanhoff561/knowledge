/* Models: things to turn, look inside and tap. The viewer, the human body and the heart are here;
   machines, the cell and the planets are in machines.js, which adds them with Models.add().
   three.js is loaded only when a model opens. The body is made from BodyParts3D by tools/build_body.py.
   quest.js runs the quizzes; each model also has a page to explore it. */
window.Models = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const GOOD = 0x7cc99a, BAD = 0xe07a5f, HI = 0xf2d58a;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const list = [], defs = {};
  let T = null, lib = null;
  function three() {
    return lib || (lib = new Promise((ok, no) => {
      if (window.THREE) return ok(T = window.THREE);
      const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
      s.onload = () => ok(T = window.THREE); s.onerror = () => { lib = null; s.remove(); no(new Error('three.js did not load')); };
      document.head.appendChild(s);
    }));
  }

  /* ---------- the viewer ----------
     parts: {id: {n, objs: [Object3D], pick: true or false}}. Calls hit(id, part) on a tap and over(id) under the mouse. */
  function View(host, hit, over) {
    host.innerHTML = '<canvas class="qov" tabindex="0" aria-label="3D model. Drag to turn, scroll or pinch to zoom, tap a part."></canvas><div class="m3ls"></div><div class="qzm"><button data-z="1.35" aria-label="Zoom in">+</button><button data-z="0.74" aria-label="Zoom out">−</button></div>';
    const cv = host.querySelector('canvas'), lab = host.querySelector('.m3ls');
    const R = new T.WebGLRenderer({canvas: cv, antialias: true, alpha: true, powerPreference: 'low-power'});
    R.outputEncoding = T.sRGBEncoding; R.setClearColor(0, 0);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 1, 1000);
    scene.add(cam, new T.HemisphereLight(0xffffff, 0x4a4650, .62));
    const key = new T.DirectionalLight(0xffffff, .72), rim = new T.DirectionalLight(0x9db4ff, .25); key.position.set(-.5, .7, 1); rim.position.set(1, .2, -.6); cam.add(key, key.target, rim, rim.target); key.target.position.set(0, 0, -1); rim.target.position.set(0, 0, -1);
    const V = {scene, cam, R, parts: {}, tick: null, play: true, yaw: .4, pitch: .1, dist: 100, at: new T.Vector3(), labels: [], lim: [1, 1e5]};
    let W = 0, H = 0, raf = 0, dirty = true, seen = true, fly = null, last = 0, dead = false;
    const kick = () => { dirty = true; if (!raf && !dead && seen) raf = requestAnimationFrame(frame); };
    function frame(now) {
      raf = 0; if (dead) return; if (!host.isConnected) return free();
      const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
      if (fly) { const u = Math.min(1, (now - fly.t0) / fly.ms), e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; V.yaw = fly.a[0] + (fly.b[0] - fly.a[0]) * e; V.pitch = fly.a[1] + (fly.b[1] - fly.a[1]) * e; V.dist = Math.exp(Math.log(fly.a[2]) + (Math.log(fly.b[2]) - Math.log(fly.a[2])) * e); V.at.lerpVectors(fly.p, fly.q, e); if (u >= 1) fly = null; dirty = true; }
      const run = V.tick && V.play; if (run) V.tick(dt);
      if (dirty || run) {
        dirty = false; const c = Math.cos(V.pitch);
        cam.position.set(V.at.x + V.dist * c * Math.sin(V.yaw), V.at.y + V.dist * Math.sin(V.pitch), V.at.z + V.dist * c * Math.cos(V.yaw)); cam.lookAt(V.at);
        cam.near = V.dist / 60; cam.far = V.dist * 12 + (V.size || 0) * 4; cam.updateProjectionMatrix(); R.render(scene, cam); place();
      }
      if (fly || run || dirty) kickKeep();
    }
    const kickKeep = () => { if (!raf && !dead && seen) raf = requestAnimationFrame(frame); };
    const box = os => { const b = new T.Box3(); os.forEach(o => b.expandByObject(o)); return b; };
    const objs = ids => ids.flatMap(i => V.parts[i] ? V.parts[i].objs : []);
    /* look at some parts from an angle; pad > 1 leaves more room */
    function look(ids, o) {
      o = o || {}; const L = Array.isArray(ids) ? objs(ids) : [ids]; if (!L.length) return;
      scene.updateMatrixWorld(); const b = box(L); if (b.isEmpty()) return;
      const s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3()), yaw = o.yaw == null ? V.yaw : o.yaw, pitch = o.pitch == null ? V.pitch : o.pitch;
      const tan = Math.tan(cam.fov * Math.PI / 360), w = Math.abs(Math.cos(yaw)) * s.x + Math.abs(Math.sin(yaw)) * s.z, d = Math.abs(Math.sin(yaw)) * s.x + Math.abs(Math.cos(yaw)) * s.z, h = s.y * Math.cos(pitch) + d * Math.abs(Math.sin(pitch));
      const dist = (Math.max(h, w / Math.max(.3, cam.aspect)) / 2 / tan + d / 2) * (o.pad || 1.12);
      const turn = ((yaw - V.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      if (o.now || still.matches) { fly = null; V.yaw = yaw; V.pitch = pitch; V.dist = dist; V.at.copy(c); }
      else fly = {t0: performance.now(), ms: o.ms || 700, a: [V.yaw, V.pitch, V.dist], b: [V.yaw + turn, pitch, dist], p: V.at.clone(), q: c};
      kick();
    }
    /* names that follow a part */
    function label(L) { V.labels = L.map(l => Object.assign({}, l)); lab.innerHTML = L.map(l => `<span style="${l.c ? 'color:' + l.c : ''}">${esc(l.n)}</span>`).join(''); kick(); }
    function place() {
      V.labels.forEach((l, i) => {
        const el = lab.children[i], o = objs([l.id]); if (!el || !o.length) return;
        const b = box(o.slice(0, 1)), p = b.getCenter(new T.Vector3()); p.y = b.max.y; p.project(cam);
        const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H; el.style.transform = `translate(${Math.max(4, Math.min(W - el.offsetWidth - 4, x - el.offsetWidth / 2))}px,${Math.max(4, Math.min(H - 28, y - 28))}px)`; el.hidden = p.z > 1;
      });
    }
    /* what is under a point: each part is drawn off-screen in its own flat colour, and the pixels read back */
    const flat = []; let seer = null;
    function ids(x, y, w, h, tw, th) {      // the part under each pixel of a piece of the view, 0 for none
      const L = Object.entries(V.parts).filter(([, p]) => p.pick), mine = new Map(), keep = [];
      L.forEach(([, p], i) => { const m = flat[i] || (flat[i] = new T.MeshBasicMaterial({color: new T.Color((i + 1) / 255, 0, 0), side: T.DoubleSide})); p.objs.forEach(o => o.traverse(k => { if (k.isMesh) mine.set(k, m); })); });
      scene.traverse(o => { if (!o.isMesh && !o.isPoints && !o.isLine) return; keep.push([o, o.material, o.visible]); if (mine.has(o)) o.material = mine.get(o); else o.visible = false; });
      if (!seer || seer.width !== tw || seer.height !== th) { if (seer) seer.dispose(); seer = new T.WebGLRenderTarget(tw, th, {minFilter: T.NearestFilter, magFilter: T.NearestFilter}); }
      cam.setViewOffset(W, H, x, y, w, h); R.setRenderTarget(seer); R.clear(); R.render(scene, cam);
      const px = new Uint8Array(tw * th * 4); R.readRenderTargetPixels(seer, 0, 0, tw, th, px); R.setRenderTarget(null); cam.clearViewOffset(); keep.forEach(([o, m, v]) => { o.material = m; o.visible = v; });
      return {px, name: i => px[i * 4] ? L[px[i * 4] - 1][0] : null};
    }
    function pick(x, y, wide) {             // exactly there, or within a fingertip of it
      const n = wide ? 35 : 1, c = (n - 1) / 2, r = ids(x - n / 2, y - n / 2, n, n, n, n); let best = null, bd = 1e9;
      for (let i = 0; i < n * n; i++) if (r.px[i * 4]) { const d = Math.hypot(i % n - c, Math.floor(i / n) - c); if (d < bd && d <= 17) { bd = d; best = r.name(i); } }
      return best;
    }
    /* if a part is hidden from here, turn to where it shows best */
    function reveal(list) {
      const aim = (yaw, pitch) => { const c = Math.cos(pitch); cam.position.set(V.at.x + V.dist * c * Math.sin(yaw), V.at.y + V.dist * Math.sin(pitch), V.at.z + V.dist * c * Math.cos(yaw)); cam.lookAt(V.at); cam.updateMatrixWorld(); };
      const seen = (yaw, pitch) => { aim(yaw, pitch); const n = 110, r = ids(0, 0, W, H, n, n); let k = 0; for (let i = 0; i < n * n; i++) if (r.px[i * 4] && list.includes(r.name(i))) k++; return k; };
      if (fly) { V.yaw = fly.b[0]; V.pitch = fly.b[1]; V.dist = fly.b[2]; V.at.copy(fly.q); fly = null; }
      const now = seen(V.yaw, V.pitch); let best = [now * 1.6 + 6, V.yaw, V.pitch];
      for (let i = 0; i < 12; i++) for (const p of [.05, .6]) { const y = V.yaw + i * Math.PI / 6, k = seen(y, p); if (k > best[0]) best = [k, y, p]; }
      if (best[1] !== V.yaw || best[2] !== V.pitch) { const d = ((best[1] - V.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; if (still.matches) { V.yaw = best[1]; V.pitch = best[2]; } else fly = {t0: performance.now(), ms: 800, a: [V.yaw, V.pitch, V.dist], b: [V.yaw + d, best[2], V.dist], p: V.at.clone(), q: V.at.clone()}; }
      kick();
    }
    /* turning, sliding, zooming */
    const P = new Map(); let moved = 0, pinch = 0, hov = null, hoverAt = 0;
    const xy = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const zoom = f => { fly = null; V.dist = Math.max(V.lim[0], Math.min(V.lim[1], V.dist / f)); kick(); };
    const slide = (dx, dy) => { const k = 2 * V.dist * Math.tan(cam.fov * Math.PI / 360) / H, r = new T.Vector3().setFromMatrixColumn(cam.matrix, 0), u = new T.Vector3().setFromMatrixColumn(cam.matrix, 1); V.at.addScaledVector(r, -dx * k).addScaledVector(u, dy * k); };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, xy(e)); if (P.size === 1) moved = 0; else { moved = 99; const [a, b] = [...P.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    cv.addEventListener('pointermove', e => {
      const p = xy(e);
      if (!P.has(e.pointerId)) { const now = performance.now(); if (over && e.pointerType === 'mouse' && now - hoverAt > 60) { hoverAt = now; const h = pick(p[0], p[1]); if (h !== hov) { hov = h; cv.style.cursor = h ? 'pointer' : ''; over(h); } } return; }
      const q = P.get(e.pointerId), dx = p[0] - q[0], dy = p[1] - q[1]; P.set(e.pointerId, p); moved += Math.abs(dx) + Math.abs(dy); if (moved < 5) return; fly = null;
      if (P.size > 1) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch); pinch = d; slide(dx / 2, dy / 2); }
      else if (e.shiftKey || e.buttons & 2) slide(dx, dy);
      else { V.yaw -= dx * .008; V.pitch = Math.max(-1.45, Math.min(1.45, V.pitch + dy * .008)); }
      kick();
    });
    const up = e => { const was = P.delete(e.pointerId); if (was && e.type === 'pointerup' && !P.size && moved < 6 && e.button === 0) { const p = xy(e), id = pick(p[0], p[1], true); hit(id, V.parts[id]); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * .0022)); }, {passive: false});
    cv.addEventListener('keydown', e => { const k = {ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12]}[e.key]; if (k) { e.preventDefault(); V.yaw += k[0]; V.pitch = Math.max(-1.45, Math.min(1.45, V.pitch + k[1])); kick(); } if (e.key === '+' || e.key === '=') zoom(1.2); if (e.key === '-') zoom(.83); });
    host.querySelector('.qzm').addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (b) zoom(+b.dataset.z); });
    const size = () => { const r = host.getBoundingClientRect(); if (!r.width || dead) return; W = r.width; H = r.height; R.setPixelRatio(Math.min(innerWidth <= 860 ? 1.75 : 2, devicePixelRatio || 1)); R.setSize(W, H, false); cam.aspect = W / H; kick(); };
    const ro = new ResizeObserver(size); ro.observe(host);
    const io = new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; if (seen) kick(); }); io.observe(host);
    function free() {
      if (dead) return; dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); }); });
      flat.forEach(m => m.dispose()); if (seer) seer.dispose(); R.dispose(); R.forceContextLoss(); if (host.isConnected) host.innerHTML = '';
    }
    size();
    return Object.assign(V, {kick, look, label, free, zoom, box, objs, pick, ids, reveal});
  }
  /* see-through, brightest at the edges, like an X-ray */
  const ghost = (c, a) => new T.ShaderMaterial({transparent: true, depthWrite: false, side: T.FrontSide, uniforms: {c: {value: new T.Color(c)}, a: {value: a}},
    vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform vec3 c;uniform float a;varying vec3 n,v;void main(){float r=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c,a*(.12+.88*r*r));}'});

  /* ---------- the body ---------- */
  const SYS = {
    bone: {n: 'Skeletal system', also: ['Skeletal', 'Skeleton', 'Bones', 'Bone', 'Musculoskeletal system', 'Musculoskeletal'], c: 0xe9dfc6, d: 'Bones hold you up, protect your organs, store calcium and make blood cells in their marrow.', v: {yaw: .35, pitch: .03}},
    muscle: {n: 'Muscular system', also: ['Muscular', 'Muscles', 'Muscle', 'Musculoskeletal system', 'Musculoskeletal'], c: 0xb5524a, d: 'Muscles move you by pulling, never pushing, so they work in pairs.', v: {yaw: .45, pitch: .03}},
    blood: {n: 'Circulatory system', also: ['Circulatory', 'Cardiovascular system', 'Cardiovascular', 'Circulation', 'Blood'], c: 0xc8403a, d: 'The heart drives blood around two loops: a short one to the lungs and a long one to everywhere else. Vessels that carry fresh blood are red and used blood blue.', v: {yaw: .2, pitch: .03}},
    breath: {n: 'Respiratory system', also: ['Respiratory', 'Breathing', 'Breathing system'], c: 0xd99a9a, d: 'Brings oxygen in and takes carbon dioxide out. Plants do the reverse in daylight.', v: {yaw: .35, pitch: .05}},
    food: {n: 'Digestive system', also: ['Digestive', 'Digestion', 'Gastrointestinal system', 'Gastrointestinal'], c: 0xd08a5a, d: 'A tube about nine metres long from mouth to anus, with the liver, gallbladder and pancreas adding juices on the way.', v: {yaw: .3, pitch: .05}},
    urine: {n: 'Urinary system', also: ['Urinary', 'Excretory system', 'Excretory', 'Renal system', 'Renal'], c: 0xa8553f, d: 'Cleans the blood and keeps its water and salt in balance.', v: {yaw: .3, pitch: .05}},
    nerve: {n: 'Nervous system', also: ['Nervous', 'Nerves', 'Central nervous system', 'Brain'], c: 0xe0b7a8, d: 'Takes in the world, decides and acts. Half of the outer brain is left out here so you can see inside. The model has no spinal cord or body nerves.', v: {yaw: 1.15, pitch: .15}},
    eye: {n: 'Eye', also: ['Eyes', 'The eye', 'Visual system', 'Sensory system', 'Senses', 'Sight', 'Vision', 'Sense organs', 'Nervous system', 'Nervous'], c: 0xdfe6ee, d: 'A living camera: an adjustable lens in front and a light sensor at the back. Turn it to see behind.', v: {yaw: .85, pitch: .55}},
    gland: {n: 'Endocrine system', also: ['Endocrine', 'Glands', 'Hormones', 'Hormonal system', 'Hormone system'], c: 0xe0c070, d: 'Glands that send messages through the blood as hormones. The model has no thyroid gland.', v: {yaw: .3, pitch: .05}},
    immune: {n: 'Lymphatic system', also: ['Lymphatic', 'Immune system', 'Immune', 'Lymph'], c: 0x9a6aa8, d: 'Fights infection and returns leaked fluid to the blood. The model has no lymph nodes or vessels.', v: {yaw: .3, pitch: .05}},
    skin: {n: 'Integumentary system', also: ['Integumentary', 'Skin'], c: 0xd9b59b, d: 'Skin, hair and nails: the barrier between you and everything else.', v: {yaw: .4, pitch: .03}}
  };
  const TONE = {arteries: 0xa83a34, veins: 0x4a62a8, cava: 0x5a74c0, pulart: 0x5a74c0, jugular: 0x5a74c0, femvein: 0x5a74c0, pulvein: 0xd0504a, heart: 0xb8443e, liver: 0x8a3f30, gallbladder: 0x6f8a3c, stomach: 0xd99a84, pancreas: 0xdcb868, smallint: 0xe0a68c, colon: 0xc07a62, appendix: 0xe06a58, duodenum: 0xd48a5c, rectum: 0xa86452, esophagus: 0xc98a78, teeth: 0xf4f0e4, tongue: 0xd0605c, saliva: 0xe0c48a, achilles: 0xeee6d6, diaphragm: 0x9c3f3c, ribcart: 0xb9cdd2, disks: 0xa9c0cc,
    frontal: 0xe3b49c, parietal: 0xc9b6dd, temporal: 0xb4d1b0, occipital: 0xe6cf92, cerebellum: 0xc98d8d, brainstem: 0xa8bfdc, callosum: 0xf2ece0, cingulate: 0xd0c2ba, thalamus: 0xe08a6a, hypothal: 0x7ac0b8, hippoc: 0x6a9ad8, amygdala: 0xd86a9a, optic: 0xf0dc9a, cornea: 0xa6cde6, iris: 0x4f8a78, lens: 0xe8f0f6, retina: 0xe08a5a, sclera: 0xf2f2f0, eyemus: 0xb5524a, larynx: 0xb9cdd2, trachea: 0xc6dbe0, bronchi: 0xa4c2cc, lungs: 0xe0a0a0, epiglottis: 0xe6a884, spleen: 0x8c4a70, thymus: 0xe0b0a0, adrenal: 0xe6c25a, pituitary: 0xf0a04a, pineal: 0xc0d070, kidneys: 0xa04c3c, ureters: 0xe0c08a, bladder: 0xdcc070};
  const HALF = ['frontal', 'parietal', 'temporal', 'occipital', 'cingulate', 'retina', 'sclera', 'eyemus'];   // cut open so you can see inside
  const EXTRA = {gland: ['pancreas', 'kidneys', 'thymus'], immune: ['liver', 'stomach', 'heart', 'kidneys'], breath: ['diaphragm', 'esophagus'], urine: ['adrenal', 'spleen'], eye: ['optic']};
  const ALT = {diaphragm: ['breath'], pancreas: ['gland'], optic: ['eye'], hypothal: ['gland'], thymus: ['gland'], epiglottis: ['food']};
  const GROUP = {vertebrae: {n: 'Vertebrae', s: 'bone', ids: ['neckv', 'thorv', 'lumbv'], d: 'The 24 separate bones of the spine, each with a hole that the spinal cord runs through. A dog, a whale and a frog all have them.'},
    cerebrum: {n: 'Cerebrum', s: 'nerve', ids: ['frontal', 'parietal', 'temporal', 'occipital', 'cingulate'], d: 'The folded outer part of the brain, where you think, remember and decide. Flattened out, its surface would cover a large pillowcase.'}};
  const ASALSO = {heart: ['Heart'], larynx: ['Larynx', 'Voice box'], bronchi: ['Bronchi'], smallint: ['Small intestine']};
  const raw = {};
  const fetched = u => raw[u] || (raw[u] = fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }).then(j => { if (!j.b64) return j; const s = atob(j.b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }).catch(e => { delete raw[u]; throw e; }));
  const info = () => fetched('data/models/body.json');

  function geom(p, buf) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Int16Array(buf, p.o, p.v * 3), 3));
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf, p.o + p.v * 6, p.t * 3), 1)); g.computeVertexNormals(); return g;
  }
  async function body(host, hit, over) {
    const [J, buf] = await Promise.all([info(), fetched('data/models/body-shape.json'), three()]);
    const V = View(host, hit, over); V.lim = [25, 6000]; V.size = 1800;
    J.parts.filter(p => !p.m).forEach(p => {
      const c = TONE[p.id] || SYS[p.s].c, mesh = new T.Mesh(geom(p, buf), null); mesh.scale.setScalar(.1 * (p.k || 1)); mesh.userData.part = p.id;
      const solid = new T.MeshPhongMaterial({color: new T.Color(c).convertSRGBToLinear(), specular: 0x1c1c1c, shininess: p.s === 'bone' ? 12 : 26, side: T.DoubleSide});
      if (p.id === 'cornea' || p.id === 'lens') Object.assign(solid, {transparent: true, opacity: .45, shininess: 90});
      if (p.s === 'bone' && !TONE[p.id]) { let h = 0; for (const x of p.id) h = (h * 31 + x.charCodeAt(0)) % 97; solid.color.offsetHSL(0, 0, (h / 97 - .5) * .12); }
      if (p.s === 'muscle' && !TONE[p.id]) { let h = 0; for (const x of p.id) h = (h * 31 + x.charCodeAt(0)) % 97; solid.color.offsetHSL((h / 97 - .5) * .035, 0, (h / 97 - .5) * .1); }
      mesh.material = solid; V.scene.add(mesh);
      V.parts[p.id] = {n: p.n, d: p.d, s: p.s, l: p.l, objs: [mesh], solid, ghost: null, col: solid.color.clone(), full: mesh.geometry.index, pick: false};
    });
    const cut = id => { const p = V.parts[id], g = p.objs[0].geometry; if (!p.half) { const a = p.full.array, x = g.attributes.position.array, eye = p.s === 'eye', out = []; for (let i = 0; i < a.length; i += 3) { const cx = x[a[i] * 3] + x[a[i + 1] * 3] + x[a[i + 2] * 3], cy = x[a[i] * 3 + 1] + x[a[i + 1] * 3 + 1] + x[a[i + 2] * 3 + 1]; if (eye ? cy / 3 < 6690 || cx < 0 : cx < 0) out.push(a[i], a[i + 1], a[i + 2]); } p.half = new T.BufferAttribute(new Uint16Array(out), 1); } return p.half; };
    const gh = (p, c, a) => { if (!p.ghost) p.ghost = ghost(c, a); p.ghost.uniforms.a.value = a; p.objs[0].material = p.ghost; p.objs[0].visible = true; };
    let mode = '';
    /* show one system and fade the rest; null shows the whole body */
    V.show = (s, quiet) => {
      mode = s || ''; const ex = EXTRA[s] || [];
      Object.entries(V.parts).forEach(([id, p]) => {
        const o = p.objs[0], on = s ? p.s === s || ex.includes(id) : !['skin', 'bone', 'muscle'].includes(p.s);
        p.pick = on && !quiet; o.material = p.solid; o.visible = on; o.renderOrder = p.solid.transparent ? 2 : 0;
        o.geometry.index = HALF.includes(id) && (s === 'nerve' && p.s === 'nerve' || s === 'eye' && p.s === 'eye') ? cut(id) : p.full;
        if (!on && s === 'muscle' && p.s === 'bone') { o.visible = true; }
        else if (!on && p.s === 'bone' && !['nerve', 'eye', 'skin'].includes(s)) { gh(p, 0xaebccb, .22); o.renderOrder = 1; }
        else if (!on && s === 'nerve' && ['skull', 'jaw', 'neckv'].includes(id)) { gh(p, 0xaebccb, .16); o.renderOrder = 1; }
        else if (!on && id === 'skin' && s !== 'eye') { gh(p, 0xd9b59b, s === 'nerve' ? .12 : .3); o.renderOrder = 3; }
      });
      V.paint({}); V.label([]);
    };
    V.paint = m => { Object.entries(V.parts).forEach(([id, p]) => { p.solid.color.copy(m[id] != null ? new T.Color(m[id]).convertSRGBToLinear() : p.col); p.solid.emissive.setHex(m[id] != null ? m[id] : 0).multiplyScalar(.16); if (m[id] != null && !p.objs[0].visible) { p.objs[0].visible = true; p.objs[0].material = p.solid; } }); V.kick(); };
    V.frame = o => { const s = mode, v = s ? SYS[s].v : {yaw: .4, pitch: .04}, ids = !s || s === 'blood' ? ['skin'] : s === 'eye' ? null : Object.keys(V.parts).filter(i => V.parts[i].s === s || (EXTRA[s] || []).includes(i)); if (ids) V.look(ids, Object.assign({}, v, o)); else eye(o); };
    function eye(o) {   // one eye fills the view
      const b = new T.Box3(), g = V.parts.sclera.objs[0], a = g.geometry.attributes.position, t = new T.Vector3(); for (let i = 0; i < a.count; i++) { t.fromBufferAttribute(a, i); if (t.x > 0) b.expandByPoint(t.multiplyScalar(g.scale.x)); }
      const p = new T.Object3D(), m = new T.Mesh(new T.BoxGeometry(...b.getSize(t).toArray()), new T.MeshBasicMaterial()); b.getCenter(m.position); p.add(m); V.look(p, Object.assign({pad: 1.5}, SYS.eye.v, o)); m.geometry.dispose(); m.material.dispose();
    }
    V.modes = Object.entries(SYS).map(([k, s]) => ({id: k, n: s.n, d: s.d}));
    V.credit = J.credit; V.clear = () => { V.show(null, true); V.frame({ms: 500}); };
    V.show(null, true); V.frame({now: true}); return V;
  }

  const CAP = s => s[0].toUpperCase() + s.slice(1), low = n => n.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase());
  
  const art = n => (/^(Achilles)/.test(n) ? 'the ' + n : 'the ' + low(n));
  const many = n => /[^s]s$/.test(n) && !/^(Biceps|Triceps|Quadriceps|Pectoralis|Gluteus|Humerus|Radius|Trapezius|Sartorius|Soleus|Pelvis|Esophagus|Thymus|Epiglottis|Pancreas|Iris|Lens|Serratus|Tibialis|Thalamus|Hypothalamus|Hippocampus)/.test(n);
  function bodyItems(lv) {
    const deck = fetch('data/learn/decks/body-anatomy.json').then(r => r.ok ? r.json() : null).catch(() => null);
    return Promise.all([info(), deck]).then(([J, D]) => {
      const ps = J.parts.filter(p => !p.m && p.l && (lv !== 'big' || p.l === 1)), names = Object.values(SYS).map(s => s.n).filter(n => n !== 'Eye').concat('Eye');
      const by = {}; J.parts.filter(p => !p.m).forEach(p => { by[p.id] = p; });
      const key = s => String(s).toLowerCase().replace(/ (muscle|bone|gland)s?$/, ''), cards = {};
      ((D && D.cards) || []).forEach(c => { if (!/common name/i.test(c.q)) cards[key(c.a)] = c; });
      const make = (p, ids, id) => {
        const s = SYS[p.s], c = cards[key(p.n)] || cards[id], ask = c && Math.random() < .45, ok = [s.n].concat(s.also, (ALT[id] || []).flatMap(k => [SYS[k].n].concat(SYS[k].also))), be = many(p.n) ? 'are' : 'is', say = art(p.n);
        const steps = [{t: 'type', label: 'Body system', ask: ask ? 'Which body system does the answer belong to?' : `Which body system ${be} ${say} part of?`, list: names, ans: s.n, test: v => Quest.same(v, ok, names), then: V => { V.show(p.s); V.frame(); }}];
        if (p.s !== 'skin') steps.push({t: 'tap', label: 'Part', ask: ask ? 'Now tap it. Turn the body if you need to.' : `Now tap ${say}. Turn the body if you need to.`, ans: p.n, ready: h => !!h.id, test: h => ids.includes(h.id) || `That is ${art(h.n)}.`,
          show: (V, h, good) => { const m = {}; if (h && !good) m[h.id] = BAD; ids.forEach(i => { m[i] = GOOD; }); V.paint(m); V.label((h && !good ? [{id: h.id, n: h.n, c: '#e07a5f'}] : []).concat({id: ids[0], n: p.n, c: '#7cc99a'})); if (!good) V.reveal(ids); }});
        return {k: id, q: ask ? c.q : p.n, short: p.n, c: ask ? c : null, card: {f: `Which body system ${be} ${say} part of, and what ${many(p.n) ? 'do they' : 'does it'} do?`, b: s.n + '\n\n' + p.d}, g: c && c.g, steps,
          after: () => `<p><b>${esc(p.n)}</b>. ${esc(p.d)}</p><div class="q3c"><h4>${esc(s.n)}</h4><p>${esc(s.d)}</p></div>`};
      };
      return ps.map(p => make(p, [p.id], p.id)).concat(Object.entries(GROUP).map(([id, g]) => make(g, g.ids, id)));
    });
  }

  /* ---------- the heart ---------- */
  const RICH = 0xd24a42, POOR = 0x5672c8;
  const FLOW = [['h-svc', 'h-ivc'], ['h-ra'], ['h-tri'], ['h-rv'], ['h-pulv'], ['h-pul'], ['h-pv'], ['h-la'], ['h-mit'], ['h-lv'], ['h-aov'], ['h-aorta']];
  async function heart(host, hit, over) {
    const [J, buf] = await Promise.all([info(), fetched('data/models/heart-shape.json'), three()]);
    const V = View(host, hit, over); V.lim = [60, 900]; V.size = 250; const root = new T.Group(); V.scene.add(root);
    J.parts.filter(p => p.m === 'heart').forEach(p => {
      const me = new T.Mesh(geom(p, buf), null); me.scale.setScalar(.1); me.userData.part = p.id; root.add(me);
      const valve = /tri|mit|v$/.test(p.id) && !/pv|-rv|-lv/.test(p.id), c = new T.Color(p.id === 'h-cor' ? 0xf0b24a : p.s === 'rich' ? RICH : POOR); if (valve) c.lerp(new T.Color(0xffffff), .72);
      const solid = new T.MeshPhongMaterial({color: c.clone().convertSRGBToLinear(), specular: 0x222222, shininess: 30, side: T.DoubleSide});
      if (/-(ra|rv|la|lv)$/.test(p.id)) Object.assign(solid, {transparent: true, opacity: .62, depthWrite: true});
      me.material = p.id === 'h-wall' ? ghost(0xe0a090, .5) : solid; me.renderOrder = p.id === 'h-wall' ? 3 : solid.transparent ? 2 : 0;
      V.parts[p.id] = {n: p.n, d: p.d, s: p.s, l: p.l, objs: [me], solid, col: solid.color.clone(), pick: p.id !== 'h-wall'};
    });
    const cav = id => /-(ra|rv|la|lv)$/.test(id);
    V.paint = (m, dim) => { Object.entries(V.parts).forEach(([id, p]) => { if (id === 'h-wall') return; const off = dim && m[id] === undefined, tr = cav(id) || off; if (p.solid.transparent !== tr) { p.solid.transparent = tr; p.solid.needsUpdate = true; } p.solid.opacity = off ? .13 : cav(id) ? (dim ? .9 : .62) : 1; p.solid.depthWrite = !off; p.objs[0].renderOrder = off ? 2 : tr ? 1 : 0; p.solid.color.copy(m[id] != null ? new T.Color(m[id]).convertSRGBToLinear() : p.col); p.solid.emissive.setHex(m[id] != null ? m[id] : 0).multiplyScalar(.2); }); V.kick(); };
    V.frame = o => V.look(['h-wall', 'h-aorta'], Object.assign({yaw: .25, pitch: .08, pad: 1.1}, o));
    // a beat a second: the atria squeeze first, then the ventricles
    let t = 0; const mid = {}; ['h-ra', 'h-la', 'h-rv', 'h-lv'].forEach(i => { const g = V.parts[i].objs[0]; g.geometry.computeBoundingBox(); mid[i] = g.geometry.boundingBox.getCenter(new T.Vector3()).multiplyScalar(.1); });
    const pulse = (x, at, w) => { const d = (x - at) / w; return d > 0 && d < 1 ? Math.sin(d * Math.PI) : 0; };
    V.tick = dt => { t = (t + dt) % 1; ['h-ra', 'h-la', 'h-rv', 'h-lv'].forEach(i => { const k = 1 - (/a$/.test(i) ? .1 * pulse(t, .05, .22) : .12 * pulse(t, .25, .36)), o = V.parts[i].objs[0]; o.scale.setScalar(.1 * k); o.position.copy(mid[i]).multiplyScalar(1 - k); }); };
    V.play = !still.matches; V.credit = J.credit;
    V.clear = () => { V.paint({}); V.label([]); V.frame({ms: 500}); };
    V.frame({now: true}); return V;
  }
  function heartItems() {
    return info().then(J => {
      const ps = J.parts.filter(p => p.m === 'heart' && p.l), say = n => 'the ' + low(n), W = {rich: ['Oxygen-rich', 'Rich', 'High', 'Fresh', 'Oxygenated', 'Red', 'Rich in oxygen'], poor: ['Oxygen-poor', 'Poor', 'Low', 'Used', 'Deoxygenated', 'Blue', 'Low in oxygen', 'Unoxygenated']};
      return ps.map(p => {
        const i = FLOW.findIndex(f => f.includes(p.id)), nm = f => f.map(x => low(J.parts.find(y => y.id === x).n)).join(' and '), from = i > 0 ? nm(FLOW[i - 1]) : 'body', to = i >= 0 && i < FLOW.length - 1 ? nm(FLOW[i + 1]) : 'body';
        return {q: p.n, g: p.n, card: {f: `Is the blood in ${say(p.n)} rich or poor in oxygen, and what does that part do?`, b: W[p.s][0] + '\n\n' + p.d}, steps: [
          {t: 'type', label: 'Blood', ask: `Is the blood passing through ${say(p.n)} oxygen-rich or oxygen-poor?`, list: ['Oxygen-rich', 'Oxygen-poor'], ans: W[p.s][0], test: v => Quest.same(v, W[p.s], W[p.s === 'rich' ? 'poor' : 'rich'])},
          {t: 'tap', label: 'Part', ask: `Now tap ${say(p.n)}. You see the heart from the front, so its left side is on your right.`, ans: p.n, ready: h => !!h.id, test: h => h.id === p.id || `That is ${say(h.n)}.`,
            show: (V, h, ok) => { const m = {}; if (h && !ok) m[h.id] = BAD; m[p.id] = GOOD; V.paint(m); V.label((h && !ok ? [{id: h.id, n: h.n, c: '#e07a5f'}] : []).concat({id: p.id, n: p.n, c: '#7cc99a'})); if (!ok) V.reveal([p.id]); }}],
          after: () => `<p><b>${esc(p.n)}</b>. ${esc(p.d)}</p>${i >= 0 ? `<div class="q3c"><h4>The route of the blood</h4><p>${CAP('the ' + from)} → <b>${esc(low(p.n))}</b> → the ${to}</p></div>` : ''}`};
      });
    });
  }

  /* ---------- models made in code (machines.js) ----------
     {id, n, d, deck, view, build(T, kit) → {root, parts: {id: object or [objects]}, tick(dt)}, parts: [{id, n, also, job, d}], steps: [{n, d, ids}], world, origin} */
  async function made(d, host, hit, over) {
    await three(); const V = View(host, hit, over), b = d.build(T, kit(T)); V.scene.add(b.root);
    d.parts.forEach(p => {
      const os = [].concat(b.parts[p.id] || []); if (!os.length) console.warn('No shape for', d.id, p.id);
      os.forEach(o => { o.userData.part = p.id; }); V.parts[p.id] = {n: p.n, d: p.d, objs: os, pick: true};
    });
    const mats = new Map(); b.root.traverse(o => { if (o.material && !o.material.isShaderMaterial) { o.material = o.material.clone(); mats.set(o, [o.material.color.clone(), o.material.emissive ? o.material.emissive.clone() : null, o.material.opacity, o.material.transparent]); } });
    const tint = (o, c, dim) => o.traverse(x => { const m = mats.get(x); if (!m) return; x.material.color.copy(c != null ? new T.Color(c).convertSRGBToLinear() : m[0]); if (m[1]) x.material.emissive.copy(c != null ? new T.Color(c).multiplyScalar(.25) : m[1]); const tr = m[3] || !!dim; if (x.material.transparent !== tr) { x.material.transparent = tr; x.material.needsUpdate = true; } x.material.opacity = dim ? m[2] * .28 : m[2]; });
    V.paint = (m, dim) => { tint(b.root, null, dim); Object.entries(V.parts).forEach(([id, p]) => { if (m[id] !== undefined) p.objs.forEach(o => tint(o, m[id])); }); V.kick(); };
    V.tick = b.tick || null; V.play = !still.matches; V.kickNow = b.set;
    const s = V.box([b.root]).getSize(new T.Vector3()).length(); V.size = s; V.lim = [s * .12, s * 5];
    V.frame = o => V.look(b.frame || b.root, Object.assign({yaw: .5, pitch: .25}, d.view, o));
    V.clear = () => { V.paint({}); V.label([]); V.frame({ms: 500}); };
    V.frame({now: true}); return V;
  }
  function madeItems(d) {
    const names = d.parts.map(p => p.n), pre = d.kinds ? p => ({t: 'type', label: d.kindLabel, ask: d.kindAsk(p), list: Object.values(d.kinds), ans: d.kinds[p.kind], test: v => Quest.same(v, [d.kinds[p.kind]].concat(p.kindAlso || [], (d.kindAlso || {})[p.kind] || []), Object.values(d.kinds))})
      : p => ({t: 'type', label: 'Part', ask: d.ask || 'Which part does this? Type its name.', list: names, ans: p.n, test: v => Quest.same(v, [p.n].concat(p.also || []), names)});
    const items = d.parts.filter(p => p.job || d.kinds).map(p => ({q: d.kinds ? p.n : p.job, short: p.n, g: p.g, card: d.kinds ? {f: d.kindAsk(p), b: d.kinds[p.kind] + '\n\n' + p.d} : {f: `${d.n}: ${d.ask ? low(d.ask.split('?')[0]) : 'which part does this'}? ${p.job}`, b: p.n + '\n\n' + p.d}, steps: [pre(p),
      {t: 'tap', label: d.kinds ? d.tapLabel || 'Find it' : 'Find it', ask: `Now tap ${d.say ? d.say(p) : 'the ' + low(p.n)}.`, ans: p.n, ready: h => !!h.id, test: h => h.id === p.id || `That is ${d.say ? d.say(h) : 'the ' + low(h.n)}.`,
        show: (V, h, ok) => { const m = {}; if (h && !ok) m[h.id] = BAD; m[p.id] = GOOD; V.paint(m); V.label((h && !ok ? [{id: h.id, n: h.n, c: '#e07a5f'}] : []).concat({id: p.id, n: p.n, c: '#7cc99a'})); if (!ok) V.reveal([p.id]); }}],
      after: () => `<p><b>${esc(p.n)}</b>. ${esc(p.d)}</p>${d.world ? `<div class="q3c"><h4>In the world</h4><p>${d.world}</p></div>` : ''}`}));
    return d.origin ? Quest.geo().then(() => items.concat([].concat(d.origin).map(o => Quest.origin(o)))) : items;
  }
  /* shapes for machines.js and ideas.js; everything is in the model's own units */
  function kit(T) {
    const lin = c => new T.Color(c).convertSRGBToLinear();
    const mat = (c, o) => new T.MeshPhongMaterial(Object.assign({color: lin(c), specular: 0x2a2a2a, shininess: 35}, o));
    const metal = (c, o) => mat(c || 0x9aa3ad, Object.assign({specular: 0x777777, shininess: 70}, o));
    const glass = (c, a) => mat(c || 0xbfd4e6, {transparent: true, opacity: a || .22, depthWrite: false, side: T.DoubleSide, shininess: 90});
    const glow = c => new T.MeshBasicMaterial({color: lin(c)});
    const put = (m, x, y, z) => { m.position.set(x || 0, y || 0, z || 0); return m; };
    const mesh = (g, m, x, y, z) => put(new T.Mesh(g, m), x, y, z);
    const box = (w, h, d, m, x, y, z) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z);
    // a cylinder along x, y or z, with an optional second radius and opening angle
    const cyl = (r, h, m, axis, o) => { o = o || {}; const g = new T.CylinderGeometry(o.r2 == null ? r : o.r2, r, h, o.seg || 36, 1, !!o.open, o.from || 0, o.arc || Math.PI * 2); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return mesh(g, m, o.x, o.y, o.z); };
    const ball = (r, m, x, y, z, seg) => mesh(new T.SphereGeometry(r, seg || 32, Math.round((seg || 32) * .7)), m, x, y, z);
    const ring = (r, w, m, axis, o) => { o = o || {}; const g = new T.TorusGeometry(r, w, 14, 48, o.arc || Math.PI * 2); if (axis === 'x') g.rotateY(Math.PI / 2); if (axis === 'y') g.rotateX(Math.PI / 2); return mesh(g, m, o.x, o.y, o.z); };
    const tube = (pts, r, m, closed) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), !!closed, 'catmullrom', .3), pts.length * 14, r, 12, !!closed), m);
    // turn a profile [[radius, along], …] around an axis; arc < 2π leaves it cut open
    const lathe = (pts, m, axis, o) => { o = o || {}; const g = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), o.seg || 48, o.from || 0, o.arc || Math.PI * 2); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return mesh(g, m, o.x, o.y, o.z); };
    const group = (...a) => { const g = new T.Group(); a.flat().forEach(x => x && g.add(x)); return g; };
    const flat = (pts, d, m) => mesh(new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), {depth: d, bevelEnabled: false}), m);
    // many small balls that tick() moves: set(i, x, y, z, size)
    const dots = (n, r, m) => { const g = new T.InstancedMesh(new T.SphereGeometry(r, 10, 8), m, n), k = new T.Matrix4(); g.frustumCulled = false; g.userData.set = (i, x, y, z, s) => { k.makeScale(s == null ? 1 : s || 1e-4, s == null ? 1 : s || 1e-4, s == null ? 1 : s || 1e-4); k.setPosition(x, y, z); g.setMatrixAt(i, k); g.instanceMatrix.needsUpdate = true; }; for (let i = 0; i < n; i++) g.userData.set(i, 0, 0, 0, 0); return g; };
    return {lin, mat, metal, glass, glow, put, mesh, box, cyl, ball, ring, tube, lathe, group, flat, dots, ghost};
  }

  /* ---------- for quest.js ---------- */
  const MAKE = {body, heart};
  function open(name, host, hit, over) { host.innerHTML = '<p class="note" style="padding:20px">Loading the model…</p>'; return MAKE[name] ? MAKE[name](host, hit, over) : made(defs[name], host, hit, over); }
  const scene = (host, name, tap) => open(name, host, (id, p) => tap(id ? {id, n: p.n} : {}));

  /* ---------- the page where you look around ---------- */
  let seenEx = null;
  function explore(el, m) {
    if (seenEx) { seenEx.free(); seenEx = null; }
    const d = defs[m.id];
    el.innerHTML = `<h2>${d ? 'How it works' : 'Look around'}</h2><div class="q3 m3"><div class="q3q"><div id="m3a"></div><div id="m3i" aria-live="polite"></div></div><div class="q3s" id="m3s"></div></div><div id="m3w"></div>`;
    const A = el.querySelector('#m3a'), I = el.querySelector('#m3i'), host = el.querySelector('#m3s'); let V = null, sel = null, cur = null;
    const say = p => `<div class="m3p"><b>${esc(p.n)}</b><p>${esc(p.d || '')}</p></div>`;
    const tip = '<p class="note">Drag to turn, scroll or pinch to zoom, and tap any part to see what it is.</p>';
    const hit = (id, p) => { sel = id && (p.d || d) ? id : id || null; V.label(id ? [{id, n: p.n}] : []); V.paint(id ? {[id]: HI} : {}); I.innerHTML = id ? say(p) : tip; };
    const over = id => { if (sel) return; V.label(id ? [{id, n: V.parts[id].n}] : []); };
    open(m.scene, host, hit, over).then(v => {
      if (!el.isConnected) return v.free(); V = seenEx = v;
      if (V.modes) {          // the body: one system at a time
        const draw = () => { A.innerHTML = `<div class="chips">${[{id: '', n: 'Whole body'}].concat(V.modes).map(x => `<button class="chip${(cur || '') === x.id ? ' on' : ''}" data-m="${x.id}">${esc(x.n)}</button>`).join('')}</div>`; };
        const go = s => { cur = s; sel = null; V.show(s || null); V.frame(); draw(); const x = V.modes.find(y => y.id === s); I.innerHTML = (x ? `<p>${esc(x.d)}</p>` : '') + tip; };
        A.onclick = e => { const b = e.target.closest('[data-m]'); if (b) go(b.dataset.m); }; draw(); V.show(null); V.frame({now: true}); I.innerHTML = tip;
      } else {
        const st = d ? d.steps : [{n: 'Used blood arrives', d: 'From the whole body, through the two venae cavae, into the right atrium.', ids: ['h-svc', 'h-ivc', 'h-ra']}, {n: 'To the lungs', d: 'It drops through the tricuspid valve into the right ventricle, which pushes it out through the pulmonary valve to the lungs.', ids: ['h-tri', 'h-rv', 'h-pulv', 'h-pul']}, {n: 'Fresh blood returns', d: 'In the lungs it swaps carbon dioxide for oxygen, then comes back through the pulmonary veins to the left atrium.', ids: ['h-pv', 'h-la']}, {n: 'Out to the body', d: 'Through the mitral valve into the strong left ventricle, then through the aortic valve into the aorta. The first branches feed the heart itself.', ids: ['h-mit', 'h-lv', 'h-aov', 'h-aorta', 'h-cor']}];
        const draw = () => { A.innerHTML = `<ol class="m3st">${st.map((s, i) => `<li><button data-s="${i}"${cur === i ? ' class="on"' : ''}><b>${esc(s.n)}</b>${cur === i ? `<span>${esc(s.d)}</span>` : ''}</button></li>`).join('')}</ol><div class="btns" style="margin:8px 0 12px">${V.tick ? `<button class="ic" data-p="1">${V.play ? 'Pause' : 'Play'}</button>` : ''}${cur != null ? '<button class="ic" data-s="all">Show it all</button>' : ''}</div>`; };
        A.onclick = e => {
          const p = e.target.closest('[data-p]'); if (p) { V.play = !V.play; V.kick(); return draw(); }
          const b = e.target.closest('[data-s]'); if (!b) return; sel = null; cur = b.dataset.s === 'all' || +b.dataset.s === cur ? null : +b.dataset.s;
          if (cur == null) { V.paint({}); V.label([]); } else { const ids = st[cur].ids || []; V.paint(Object.fromEntries(ids.map(i => [i, null])), true); V.label(ids.filter(i => V.parts[i] && V.parts[i].objs.length).slice(0, 5).map(i => ({id: i, n: V.parts[i].n}))); }
          I.innerHTML = tip; draw();
        };
        draw(); I.innerHTML = tip;
      }
      el.querySelector('#m3w').innerHTML = (d && d.world ? `<h2>In the world</h2><p class="tx">${d.world}</p>` : '') + (d && d.links ? `<div class="chips" style="margin-top:10px">${d.links.map(([n, h]) => `<a class="chip" href="${h}"${/^http/.test(h) ? ' target="_blank" rel="noopener"' : ''}>${esc(n)}${/^http/.test(h) ? ' ↗' : ''}</a>`).join('')}</div>` : '') + (d && d.note ? `<p class="note" style="margin-top:14px">${esc(d.note)}</p>` : '') + (V.credit ? `<p class="note" style="margin-top:14px">An adult man’s body, simplified. Not in the model: lung tissue, the spinal cord, the thyroid, the female organs and some muscles. Model: ${esc(V.credit)}. Parts were merged and simplified. <a class="lk" href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noopener">License ↗</a></p>` : '');
    }, e => { console.error(e); host.innerHTML = '<p class="note" style="padding:20px">The 3D model could not load. It needs an internet connection and a browser with WebGL.</p>'; });
  }
  addEventListener('hashchange', () => { if (seenEx && !/^#learn\/3d\//.test(location.hash)) { seenEx.free(); seenEx = null; } });

  list.push({id: 'body', n: 'The human body', deck: 'body-anatomy', scene: 'body', d: 'Type the body system, then find the part on a 3D body.', levels: true, make: bodyItems, explore},
    {id: 'heart', n: 'Inside the heart', rel: 'body-physiology', scene: 'heart', d: 'Follow the blood: say whether it is fresh or used, then tap the part.', make: heartItems, explore});
  function add(d) { defs[d.id] = d; list.push({id: d.id, n: d.n, d: d.d, deck: d.deck, rel: d.rel, scene: d.id, make: () => madeItems(d), explore}); }
  return {list, scene, add, open, defs, kit};
})();
