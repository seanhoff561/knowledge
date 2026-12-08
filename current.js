/* Explore → Current: the world today. A WebGL Earth (NASA Blue Marble imagery and SRTM/GEBCO elevation),
   coloured by a chosen lens, with every country clickable for its key facts, cities and landmarks,
   and a side panel with this month's events and the markets. The list of layers and the overlays are in layers.js;
   the scatter plot, the side-by-side view, the table and similar countries are in compare.js.
   Data: data/countries.json and data/geo/countries.json (tools/build_countries.py), data/lenses.json
   (tools/build_lenses.py), data/over/ (climate, farming, trade and more filters; tools/build_land.py, build_trade.py, build_more.py),
   data/years/ (each filter year by year, loaded when asked for; tools/build_years.py), data/places.json (tools/build_places.py), data/tex/* (NASA, public domain). */
window.Current = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const K = () => window.KAPP || {};
  const gk = t => 'https://grokipedia.com/page/' + encodeURIComponent(String(t).replace(/ /g, '_'));
  const flag = iso2 => iso2 ? `<img class="flg" src="https://flagcdn.com/w40/${iso2.toLowerCase()}.png" alt="" loading="lazy">` : '';
  const D2R = Math.PI / 180;

  let root = null, glc, ovc, gl = null, ctx, W = 0, H = 0, DPR = 1;
  let rot = [-10, -25], k = 1, rotT = null, kT = null, fly = null, raf = 0, dirty = true, shown = false;
  let C = null, GEO = null, LENS = null, LAND = null, GOODS = null, PLACES = null, lens = 'natural', sel = null, hov = null;
  const proj = d3.geoOrthographic().clipAngle(90).precision(0.3);
  let path = null;

  /* ---------- data ---------- */
  const j = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  let loading = null;
  function load() {
    if (loading) return loading;
    loading = Promise.all([j('data/countries.json'), j('data/geo/countries.json'), j('data/lenses.json'), j('data/over/land.json'), j('data/over/goods.json'), j('data/over/more.json'), j('data/years/index.json')]).then(([c, g, l, la, go, mo, yx]) => {
      C = c || {c: {}, meta: {}}; LENS = l || {lenses: []}; LAND = la; GOODS = go; YIX = yx || {};
      [la, go, mo].forEach(x => { if (x) LENS.lenses = LENS.lenses.concat(x.lenses); });
      GEO = g ? g.features : [];
      GEO.forEach(f => { f.b = d3.geoBounds(f); f.c = d3.geoCentroid(f); f.area = d3.geoArea(f);
        // zoom to the main landmass (mainland France, not French Guiana too): the largest part, plus any part at least a fifth its size
        const g = f.geometry;
        if (g && g.type === 'MultiPolygon' && g.coordinates.length > 1) {
          const parts = g.coordinates.map(c => ({type: 'Polygon', coordinates: c})).map(p => [p, d3.geoArea(p)]).sort((a, b) => b[1] - a[1]);
          const main = {type: 'MultiPolygon', coordinates: parts.filter(p => p[1] >= parts[0][1] / 5).map(p => p[0].coordinates)};
          f.fb = d3.geoBounds(main); f.fc = d3.geoCentroid(main);
        } });
      GEO.sort((a, b) => b.area - a.area);
      dirty = true; kick(); renderPanel(); renderLenses(); renderLegend();
    });
    j('data/places.json').then(p => { PLACES = p; if (sel) renderPanel(); kick(); });
    return loading;
  }

  /* ---------- lenses ---------- */
  /* BASE: pictures laid over the whole Earth; the rest color countries */
  const BASE = [{id: 'natural', n: 'Satellite view'}, {id: 'height', n: 'Height of the land'}, {id: 'zones', n: 'Climate zones', note: 'Rainforest, desert, tundra and the rest, every 11 km'}, {id: 'cropmap', n: 'Where crops can grow', note: 'From temperature, rain and soil'}];
  let era = '1991';
  const pic = () => lens === 'zones' ? `data/over/climate-${era}.png` : lens === 'cropmap' ? 'data/over/crops.png' : null;
  const UNIT = {density: ' per km²', co2: ' t', conflict: ' per 100,000', homicide: ' per 100,000', life: ' years', age: ' years', fertility: ' children', press: ' of 100', cpi: ' of 100', fh_score: ' of 100', rain: ' mm', yield: ' t'};
  const RENAME = {lean: 'Leader left–right (2020)', un_us: 'UN votes with the US', un_cn: 'UN votes with China'};
  function lensList() {
    const L = ((LENS && LENS.lenses) || []).map(x => RENAME[x.id] && !x.renamed ? Object.assign(x, {n: RENAME[x.id], renamed: 1}) : x);
    const by = {}; L.forEach(x => by[x.id] = x);
    return BASE.concat(LENS && LENS.blocs && !by.blocs ? [{id: 'blocs', n: 'Alliances', scale: 'cat'}] : [], L);
  }
  /* a filter over time: yr is the year on the slider, or null for the newest figures */
  let YIX = {}, yr = null, playT = 0; const YD = {};
  const years = id => YD[id] && !YD[id].then ? Promise.resolve(YD[id]) : YD[id] || (YD[id] = j(`data/years/${id}.json`).then(d => { if (d) YD[id] = d; else delete YD[id]; return d; }));
  /* a country's figure as [value, year]: for an old year, the newest one up to D.keep years older */
  function at(D, iso, y) { const a = D.v[iso]; if (a) for (let q = 0; q <= D.keep && y - q >= a[0]; q++) { const v = a[y - q - a[0] + 1]; if (v != null) return [v, y - q]; } return null; }
  const timed = L => yr != null && YD[L.id] && YD[L.id].v ? YD[L.id] : null;
  const valOf = (L, iso) => { const D = timed(L); return D ? at(D, iso, yr) : L.v && L.v[iso] != null ? [L.v[iso], L.y && L.y[iso] || ''] : null; };
  const eff = L => { const D = timed(L); return D && D.lo != null ? Object.assign({}, L, {lo: D.lo, hi: D.hi}) : L; };   // colors that suit every year
  function setYear(y) {
    yr = y; const L = curLens(); colorFn = scaleOf(eff(L));
    const o = document.getElementById('cyr'), s = document.getElementById('cyrs'); if (o) o.textContent = y; if (s) { s.value = y; s.setAttribute('aria-valuetext', y); }
    kick();
  }
  function stopPlay() { clearInterval(playT); playT = 0; const b = document.getElementById('cplay'); if (b) { b.textContent = '▶'; b.setAttribute('aria-label', 'Play'); } }
  function play() {
    if (playT) { stopPlay(); return; }
    const [a, b] = YIX[lens]; if (yr >= b) setYear(a);
    playT = setInterval(() => { if (yr >= b) stopPlay(); else setYear(yr + 1); }, Math.max(100, Math.min(400, 12000 / (b - a))));
    const x = document.getElementById('cplay'); if (x) { x.textContent = '❚❚'; x.setAttribute('aria-label', 'Pause'); }
  }
  function timeOn() { const id = lens; years(id).then(d => { if (!d || lens !== id) return; spin = false; setYear(YIX[id][0]); renderLegend(); play(); const b = document.getElementById('cplay'); if (b) b.focus({preventScroll: true}); }); }
  function timeOff() { stopPlay(); yr = null; colorFn = scaleOf(curLens()); renderLegend(); kick(); }
  const timeHTML = L => !YIX[L.id] ? '' : !timed(L) ? `<button class="ic cty" data-yr="on">▶ Watch it change, ${YIX[L.id].join(' to ')}</button>`
    : `<div class="ctime"><button id="cplay" data-yr="play" aria-label="${playT ? 'Pause' : 'Play'}">${playT ? '❚❚' : '▶'}</button><input type="range" id="cyrs" min="${YIX[L.id][0]}" max="${YIX[L.id][1]}" step="1" value="${yr}" aria-label="Year"><b id="cyr">${yr}</b><button class="ic" data-yr="off">Newest</button></div><span class="note">Gray: no figure. Borders are today’s.</span>`;
  const curLens = () => lensList().find(x => x.id === lens) || BASE[0];
  const scaleOf = L => {
    if (!L || !L.v) return null;
    if (L.scale === 'cat') return null;
    const vals = Object.values(L.v).filter(v => typeof v === 'number');
    const lo = L.lo != null ? L.lo : d3.quantile(vals.slice().sort(d3.ascending), 0.05), hi = L.hi != null ? L.hi : d3.quantile(vals.slice().sort(d3.ascending), 0.95);
    const t = L.log ? (v => (Math.log10(Math.max(v, 1e-9)) - Math.log10(Math.max(lo, 1e-9))) / (Math.log10(hi) - Math.log10(Math.max(lo, 1e-9)))) : (v => (v - lo) / (hi - lo || 1));
    const interp = L.scale === 'div' ? d3.interpolateRdBu : L.better === 'lo' ? (x => d3.interpolateYlOrRd(x)) : d3.interpolateViridis;
    return v => interp(Math.max(0, Math.min(1, L.scale === 'div' && L.better !== 'hi' ? 1 - t(v) : t(v))));
  };
  let colorFn = null;
  function setLens(id) {
    stopPlay(); yr = null; lens = id;
    const L = curLens();
    colorFn = scaleOf(L);
    renderLenses(); renderLegend(); if (sel) renderPanel();
    dirty = true; kick();
  }
  function blocsOf(iso) {
    if (!LENS || !LENS.blocs) return [];
    const PRI = ['nato', 'us_treaty', 'csto', 'sco', 'brics', 'eu', 'gcc', 'asean', 'au', 'quad', 'aukus', 'five_eyes', 'g7', 'g20'];
    return Object.entries(LENS.blocs).filter(([, b]) => (b.m || []).includes(iso)).map(([kk, b]) => ({k: kk, n: b.n, c: b.c}))
      .sort((a, b) => (PRI.indexOf(a.k) + 99) % 99 - (PRI.indexOf(b.k) + 99) % 99);
  }
  /* ethnicity: L.g has each country's share per group: a percentage, or 'all' (nearly all), 'most' or 'some' when no figure exists */
  let ethGroup = '';   // '' colors by largest group; otherwise the share of this group
  const ETH_N = {all: 97, most: 75, some: 5}, ASIAN = ['easia', 'sasia', 'casia', 'asian'], E0 = '#26282c';
  const ethCat = kk => kk === 'asian' ? {k: 'asian', n: 'Asian', c: '#b565b5'} : curEth().cats.find(x => x.k === kk);
  const curEth = () => LENS.lenses.find(x => x.id === 'ethnic');
  const ethNum = v => ETH_N[v] || +v || 0;
  const ethTxt = v => v === 'all' ? 'nearly all' : v === 'most' ? 'most, no exact figure' : v === 'some' ? 'some, no exact figure' : v < 10 ? v + '%' : Math.round(v) + '%';
  function ethShare(iso, grp) {   // null: the source cannot say
    const g = curEth().g[iso]; if (!g) return null;
    if (grp === 'asian') return Math.min(100, d3.sum(ASIAN, x => ethNum(g[x])));
    if (g[grp] == null && ((g.wm != null && (grp === 'white' || grp === 'mixed')) || (g.asian != null && ASIAN.includes(grp)))) return null;
    return ethNum(g[grp]);
  }
  const ethShade = (c, p) => d3.interpolateRgb(E0, c)(Math.pow(Math.max(0, Math.min(100, p)) / 100, .65));   // the curve keeps small minorities visible
  function ethFill(iso) {
    const L = curEth(), v = L.v[iso]; if (v == null) return null;
    if (!ethGroup) return d3.interpolateRgb(E0, ethCat(v).c)(.3 + .7 * Math.min(100, ethNum(L.g[iso][v])) / 100);
    const p = ethShare(iso, ethGroup); return p == null ? null : ethShade(ethCat(ethGroup).c, p);
  }
  const ethRows = iso => Object.entries(curEth().g[iso] || {}).map(([kk, v]) => ({c: ethCat(kk), v}));
  const ethRow = r => `<span class="eth"><i style="background:${r.c.c}"></i>${esc(r.c.n)} <b>${ethTxt(r.v)}</b></span>`;
  function ethHTML(iso) {
    const L = LENS && LENS.lenses && LENS.lenses.find(x => x.id === 'ethnic'); if (!L || !L.g[iso]) return '';
    const R = ethRows(iso), num = R.every(r => typeof r.v === 'number'), left = num ? 100 - d3.sum(R, r => r.v) : 0;
    return `<h4><a href="#" data-lens="ethnic">Ethnicity</a></h4>${num ? `<div class="ethbar">${R.map(r => `<i style="flex:${r.v};background:${r.c.c}" title="${esc(r.c.n)} ${ethTxt(r.v)}"></i>`).join('')}${left > 0 ? `<i style="flex:${left}" title="Other or not stated"></i>` : ''}</div>` : ''}
      <div class="eths">${R.map(ethRow).join('')}${left >= 1 ? `<span class="eth"><i></i>Other or not stated <b>${Math.round(left)}%</b></span>` : ''}</div>
      <p class="note">${[L.y[iso] ? 'Figures from ' + L.y[iso] : '', L.b[iso] ? L.basis[L.b[iso]] : ''].filter(Boolean).map(esc).join('. ')}</p>`;
  }
  function fillOf(iso) {
    const L = curLens();
    if (!L.v && L.id !== 'blocs') return null;
    if (L.id === 'blocs') {
      if (sel && sel !== iso) {   // relationship to the selected country: how many blocs they share
        const mine = new Set(blocsOf(sel).filter(b => b.k !== 'g20').map(b => b.k)); if (!mine.size) return null;
        const n = blocsOf(iso).filter(b => mine.has(b.k)).length;
        return n ? d3.interpolateRgb('#4a3d22', '#f0c869')(Math.min(1, n / Math.min(4, mine.size))) : null;
      }
      const b = blocsOf(iso).filter(x => x.k !== 'g20' && x.k !== 'g7'); return b.length ? b[0].c : null;
    }
    if (L.id === 'ethnic') return ethFill(iso);
    const tv = valOf(L, iso), v = tv && tv[0];
    if (v == null) return null;
    if (L.scale === 'cat') { const c = (L.cats || []).find(x => x.k === (Array.isArray(v) ? v[0] : v)); return c ? c.c : null; }
    return colorFn ? colorFn(v) : null;
  }
  function fmtV(L, v) {
    if (v == null) return '–';
    if (L.scale === 'cat') { const c = (L.cats || []).find(x => x.k === (Array.isArray(v) ? v[0] : v)); return c ? c.n : String(v); }
    const f = L.fmt, u = L.u || UNIT[L.id] || '';
    if (f === 'pct1') return (+v).toFixed(1) + '%';
    if (f === 'int') return Math.round(v).toLocaleString();
    if (f === 'big') return fmtPop(v) + u;
    if (f === 'bal') { const t = (100 + Math.abs(v)) / Math.max(.1, 100 - Math.abs(v)), x = t < 1.1 ? '' : t >= 20 ? 'over 20 times' : t.toFixed(t < 3 ? 1 : 0) + ' times'; return !x ? 'sells about as much as it buys' : v > 0 ? `sells ${x} what it buys` : `buys ${x} what it sells`; }
    if (f === 'money') return '$' + (v >= 1e12 ? (v / 1e12).toFixed(2) + ' trillion' : v >= 1e9 ? (v / 1e9).toFixed(1) + ' billion' : Math.round(v).toLocaleString());
    if (f === 'pct') return (+v).toFixed(v < 10 ? 1 : 0) + '%';
    if (f === 'idx') return (+v).toFixed(2) + u;
    if (f === '1dp') return (+v).toFixed(1) + u;
    return (Math.abs(v) >= 100 || Number.isInteger(v) ? Math.round(v).toLocaleString() : (+v).toFixed(Math.abs(v) < 1 ? 2 : 1)) + u;
  }

  /* ---------- WebGL Earth ---------- */
  const VS = `#version 300 es
  in vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`;
  const FS = `#version 300 es
  precision highp float;
  uniform sampler2D uE, uH, uO; uniform vec2 uC; uniform float uR; uniform vec2 uRot; uniform int uMode; uniform vec2 uTex; uniform vec3 uG;
  out vec4 o;
  vec3 ramp(float e){
    vec3 c0=vec3(.16,.36,.22), c1=vec3(.45,.55,.28), c2=vec3(.72,.64,.38), c3=vec3(.58,.42,.30), c4=vec3(.92,.92,.95);
    if(e<.08) return mix(c0,c1,e/.08); if(e<.25) return mix(c1,c2,(e-.08)/.17); if(e<.5) return mix(c2,c3,(e-.25)/.25); return mix(c3,c4,min(1.,(e-.5)/.35));
  }
  void main(){
    vec2 p=(gl_FragCoord.xy-uC)/uR; float r2=dot(p,p);
    if(r2>1.){ float d=sqrt(r2)-1.; float g=exp(-d*28.)*.55; o=vec4(uG,1.)*g; o.a=g; return; }
    float z=sqrt(1.-r2);
    float x=z, y=p.x, zc=p.y; float cp=cos(uRot.y), sp=sin(uRot.y);
    float lam=atan(y, x*cp+zc*sp); float phi=asin(clamp(zc*cp-x*sp,-1.,1.));
    float lon=lam-uRot.x;
    vec2 uv=vec2(fract(lon/6.2831853+.5), .5-phi/3.1415927);
    vec2 uv2=vec2(fract(uv.x+.5)-.5, uv.y);
    vec2 dx=dFdx(uv), dy=dFdy(uv), dx2=dFdx(uv2), dy2=dFdy(uv2);
    if(dot(dx2,dx2)<dot(dx,dx)) dx=dx2; if(dot(dy2,dy2)<dot(dy,dy)) dy=dy2;
    vec3 col=textureGrad(uE,uv,dx,dy).rgb;
    float h=textureGrad(uH,uv,dx,dy).r;
    vec2 t=2.5/uTex;
    float hx=texture(uH,uv+vec2(t.x,0.)).r-texture(uH,uv-vec2(t.x,0.)).r;
    float hy=texture(uH,uv+vec2(0.,t.y)).r-texture(uH,uv-vec2(0.,t.y)).r;
    float shade=clamp(1.+(-hx+hy)*4.,.6,1.3);
    float light=.72+.28*dot(normalize(vec3(p,z)),normalize(vec3(-.35,.45,.82)));
    if(uMode==1){ col = h>.006 ? ramp(h/.85)*shade : col*.55; }
    else if(uMode>=4){ vec4 c=textureGrad(uO,uv,dx,dy); col = uMode==4 ? col*(1.-c.a)+c.rgb : uMode==5 ? c.rgb : c.rgb*(.62+shade*.38); }
    else if(uMode>=2){ float l=dot(col,vec3(.3,.59,.11)); col=vec3(l)*.42+vec3(.02,.03,.05);
      if(uMode==3){ vec4 c=textureGrad(uO,uv,dx,dy); col=col*(1.-c.a*.86)+c.rgb*.86*(.82+shade*.18); } }
    o=vec4(col*light,1.);
  }`;
  /* An Earth drawn on a canvas (also used by the globe quizzes in quest.js). Returns null without WebGL 2. */
  function earth(glc, onTex) {
    const gl = glc.getContext('webgl2', {antialias: true, premultipliedAlpha: false});
    if (!gl) return null;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const loc = {}; prog.u = n => n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(prog, n));
    const tex = (unit, color) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(color)); return t; };
    const tE = tex(0, [20, 34, 60, 255]), tH = tex(1, [0, 0, 0, 255]), tO = tex(2, [0, 0, 0, 0]); let oSrc = null;
    gl.uniform1i(prog.u('uE'), 0); gl.uniform1i(prog.u('uH'), 1); gl.uniform1i(prog.u('uO'), 2); gl.uniform2f(prog.u('uTex'), 2048, 1024);
    const big = Math.min(innerWidth, innerHeight) > 700 && (navigator.deviceMemory || 8) >= 4;
    const put = (t, unit, src, then) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      if (unit === 1) gl.uniform2f(prog.u('uTex'), im.width, im.height);
      onTex(); if (then) then(); }; im.src = src; };
    put(tE, 0, 'data/tex/earth-2k.jpg', () => { if (big) put(tE, 0, 'data/tex/earth-4k.jpg'); });
    put(tH, 1, 'data/tex/elev-2k.jpg', () => { if (big) put(tH, 1, 'data/tex/elev-4k.jpg'); });
    return {
      big,
      paint(cv) {          // the same from a canvas, at once (modes 4 to 6)
        oSrc = null; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tO); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      },
      over(src) {          // a see-through picture of the whole Earth for mode 3
        if (src === oSrc) return; oSrc = src; const im = new Image();
        im.onload = () => { if (src !== oSrc) return; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tO); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); onTex(); };
        im.onerror = () => { if (src === oSrc) oSrc = null; }; im.src = src;
      },
      draw(cx, cy, R, rot, mode, H, DPR, glow) {   // mode 0 natural, 1 height, 2 grey, 3 grey under the picture of over(); 4 natural under it, 5 only the picture, 6 the picture with relief
        gl.viewport(0, 0, glc.width, glc.height);
        gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        const q = R * 1.25 * DPR, x0 = Math.max(0, Math.floor(cx * DPR - q)), y0 = Math.max(0, Math.floor((H - cy) * DPR - q));   // only the pixels the globe and its glow can touch
        gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, Math.max(0, Math.min(glc.width, Math.ceil(cx * DPR + q)) - x0), Math.max(0, Math.min(glc.height, Math.ceil((H - cy) * DPR + q)) - y0));
        gl.uniform3fv(prog.u('uG'), glow || [.45, .62, .9]);
        gl.uniform2f(prog.u('uC'), cx * DPR, (H - cy) * DPR);
        gl.uniform1f(prog.u('uR'), R * DPR);
        gl.uniform2f(prog.u('uRot'), rot[0] * D2R, rot[1] * D2R);
        gl.uniform1i(prog.u('uMode'), mode);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      free() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    };
  }

  /* ---------- drawing ---------- */
  const LY = () => window.Layers ? Layers.width() : 0, side = () => W > 1100 ? 396 : 366;   // the list of layers on the left, the panel on the right
  const baseR = () => W > 760 ? Math.min(W * 0.36, H * 0.44, (W - side() - LY()) * 0.5) : Math.min(W * 0.46, H * 0.44);
  const center = () => [W > 760 ? LY() + (W - side() - LY()) / 2 + 8 : W / 2, W > 760 ? H / 2 + 8 : sel ? H * 0.2 : H * 0.42];
  function draw() {
    if (!ctx || !W) return;
    const [cx, cy] = center(), R = baseR() * k;
    proj.translate([cx, cy]).scale(R).rotate([rot[0], rot[1], 0]);
    if (gl) { if (pic()) gl.over(pic()); gl.draw(cx, cy, R, rot, lens === 'natural' ? 0 : lens === 'height' ? 1 : pic() ? 3 : 2, H, DPR); }
    syncZoom();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!gl) { ctx.beginPath(); path({type: 'Sphere'}); ctx.fillStyle = '#16202c'; ctx.fill(); }
    if (!GEO) return;
    const L = curLens(), lensOn = !!L.v || L.id === 'blocs', v3 = {cx, cy, R, rot, W, H};
    if (!GEO.lines) shapes();
    const shape = f => { ctx.beginPath(); for (const s of f.s) Terr.cover(ctx, s, v3); };
    for (const f of GEO) {
      const fill = lensOn ? fillOf(f.id) : (!gl ? '#3d3f43' : null);
      const isSel = sel === f.id, isHov = hov === f.id;
      if (!fill && !isSel && !isHov && !lensOn) continue;
      shape(f);
      if (fill) { ctx.globalAlpha = 0.78; ctx.fillStyle = fill; ctx.fill('evenodd'); ctx.globalAlpha = 1; }
      else if (lensOn) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#2a2a2a'; ctx.fill('evenodd'); ctx.globalAlpha = 1; }
      if (isSel || isHov) { ctx.fillStyle = isSel ? 'rgba(201,161,74,.12)' : 'rgba(255,255,255,.07)'; ctx.fill('evenodd'); }
    }
    // borders
    ctx.beginPath(); Terr.trace(ctx, GEO.lines, v3);
    ctx.strokeStyle = lensOn ? 'rgba(10,10,10,.65)' : 'rgba(255,255,255,.28)'; ctx.lineWidth = lensOn ? 0.6 : 0.45; ctx.stroke();
    if (hov && hov !== sel) { const f = GEO.find(x => x.id === hov); if (f) { ctx.beginPath(); Terr.trace(ctx, f.l, v3); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1; ctx.stroke(); } }
    if (sel) { const f = GEO.find(x => x.id === sel); if (f) { ctx.beginPath(); Terr.trace(ctx, f.l, v3); ctx.strokeStyle = '#e2c27a'; ctx.lineWidth = 1.6; ctx.stroke(); } }
    if (window.Layers) Layers.draw(ctx, {path, proj, k, R, W, H, cx, cy, rot, see: visibleLL});
    const names = drawPlaces(R) || [];
    if (window.Layers) Layers.labels(ctx, {proj, k, R, W, H, cx, cy, rot, see: visibleLL}, names.map(t => [t[0] - t[2] / 2, t[1], t[0] + t[2] / 2]));
    drawPins();
  }
  /* ---------- a place you searched for, and your saved pins (shared with Universe, kept in this browser) ---------- */
  const PKEY = 'knowledge.pins.v1';
  const myPins = () => { try { return JSON.parse(localStorage.getItem(PKEY)) || []; } catch (e) { return []; } };
  let spot = null;
  function drawPins() {
    const list = myPins().slice(); if (spot && !list.some(u => u.id === spot.id)) list.push(spot);
    for (const u of list) {
      if (!u.ll || !visibleLL(u.ll)) continue;
      const [x, y] = proj(u.ll), on = spot && u.id === spot.id;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x - 7, y - 9, x - 6, y - 18, x, y - 18); ctx.bezierCurveTo(x + 6, y - 18, x + 7, y - 9, x, y); ctx.closePath();
      ctx.fillStyle = on ? '#e87650' : '#c9a14a'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y - 12, 2.3, 0, 7); ctx.fillStyle = '#111'; ctx.fill();
      marks.push({x, y: y - 10, r: 10, kind: 'pin', d: u});
      if (on || k > 3) { ctx.font = '500 12px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(u.n, x + 9, y - 12); ctx.fillStyle = '#fff'; ctx.fillText(u.n, x + 9, y - 12); }
    }
  }
  function pinCard(u) {
    const c = document.getElementById('ccard'); if (!c) return;
    const saved = myPins().some(x => x.id === u.id), [lo, la] = u.ll;
    c.innerHTML = `<button class="ib" data-cc="x" aria-label="Close">×</button><div class="pn">${esc(u.n)}</div><p>${esc(u.a || '')}</p>
      <div class="plinks"><a class="xgk" href="${gk(u.wp ? u.wp.replace(/^[a-z]+:/, '') : u.n)}" target="_blank" rel="noopener">Grokipedia ↗</a><a class="glk" href="https://www.google.com/maps/search/?api=1&query=${la},${lo}" target="_blank" rel="noopener">Google Maps ↗</a>
      <button class="ic" data-cpin="${esc(u.id)}">${saved ? 'Remove pin' : 'Save pin'}</button></div>`;
    c.hidden = false;
  }
  function place(u) {
    spot = u; spin = false;
    load().then(() => {
      const f = GEO && GEO.find(g => { const [[a, b], [c2, d]] = g.b; if (u.ll[1] < b - .5 || u.ll[1] > d + .5) return false; return d3.geoContains(g, u.ll); });
      if (f) { sel = f.id; renderPanel(); renderLegend(); }
      flyTo(u.ll, Math.max(k, 6)); pinCard(u); kick();
    });
  }
  /* every country once as quick shapes and border lines, so that turning the globe stays smooth */
  function shapes() {
    const cut = (a, b) => Math.abs(a[0]) > 179.99 && Math.abs(b[0]) > 179.99 || a[1] < -89.9 || b[1] < -89.9;      // where the flat map was cut, not a border
    GEO.lines = [];
    for (const f of GEO) {
      const rings = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat(), open = [];
      f.s = rings.map(r => Terr.area(Terr.split([].concat(...r.slice(0, -1)))));
      rings.forEach(r => { let cur = [r[0]]; const end = () => { if (cur.length > 1) open.push(Terr.split([].concat(...cur), true)); }; for (let i = 1; i < r.length; i++) { if (cut(r[i - 1], r[i])) { end(); cur = [r[i]]; } else cur.push(r[i]); } end(); });
      f.l = Terr.lines(open); GEO.lines.push(...f.l);
    }
  }
  let marks = [];
  function visibleLL(ll) { const c = [-rot[0], -rot[1]]; return d3.geoDistance(ll, c) < Math.PI / 2 - 0.02; }
  function drawPlaces(R) {
    marks = [];
    if (!PLACES || !PLACES.c || (window.Layers && !Layers.on('places'))) return;
    const isos = sel ? [sel] : k > 2.6 ? Object.keys(PLACES.c) : [];
    ctx.font = '500 11.5px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle';
    const taken = [];
    const free = (x, y, w) => { for (const t of taken) if (Math.abs(t[0] - x) < (t[2] + w) / 2 + 4 && Math.abs(t[1] - y) < 14) return false; taken.push([x, y, w]); return true; };
    // a label to the right of its marker, or to the left when that side is taken
    const label = (x, y, t, off, col) => {
      const w = ctx.measureText(t).width;
      const lx = free(x + off + w / 2, y, w) ? x + off : free(x - off - w / 2, y, w) ? x - off - w : null;
      if (lx == null) return;
      ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(t, lx, y); ctx.fillStyle = col; ctx.fillText(t, lx, y);
    };
    for (const iso of isos) {
      const P = PLACES.c[iso]; if (!P) continue;
      const own = iso === sel;
      (P.cities || []).forEach((c, i) => {
        if (!own && !c[5] && (c[3] || 0) < 3e6) return;
        const ll = [c[1], c[2]]; if (!visibleLL(ll)) return;
        const [x, y] = proj(ll);
        ctx.beginPath(); ctx.arc(x, y, c[5] ? 3.6 : 2.6, 0, 7); ctx.fillStyle = c[5] ? '#fff' : '#e8e8e8'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.stroke();
        marks.push({x, y, r: 6, kind: 'city', d: c, iso});
        if (own || c[5] || i < 2) label(x, y, c[0], 6, '#f2f2f2');
      });
      if (own) (P.sites || []).forEach(s => {
        const ll = [s[1], s[2]]; if (!visibleLL(ll)) return;
        const [x, y] = proj(ll);
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#c9a14a'; ctx.fillRect(-3.2, -3.2, 6.4, 6.4); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.strokeRect(-3.2, -3.2, 6.4, 6.4); ctx.restore();
        marks.push({x, y, r: 7, kind: 'site', d: s, iso});
        label(x, y, s[0], 7, '#e8d3a0');
      });
      if (own && P.peak) {
        const pk = P.peak, ll = [pk[1], pk[2]];
        if (visibleLL(ll)) { const [x, y] = proj(ll); ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 4.5, y + 3); ctx.lineTo(x - 4.5, y + 3); ctx.closePath(); ctx.fillStyle = '#d8dde6'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.stroke(); marks.push({x, y, r: 7, kind: 'peak', d: pk, iso}); label(x, y + 1, pk[0], 7, '#d8dde6'); }
      }
    }
    return taken;                              // where the names are, so that the layers' names keep clear
  }

  /* ---------- animation ---------- */
  function kick() { dirty = true; if (!raf && shown) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    let more = false;
    if (fly) {
      const t = Math.min(1, (now - fly.t0) / fly.ms), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const ll = fly.i(e); rot = [-ll[0], -ll[1]];
      k = fly.k0 * Math.pow(fly.k1 / fly.k0, e);
      if (t >= 1) fly = null; else more = true; dirty = true;
    }
    // a slow turn until you touch the globe, at the same speed on every screen; not while this page is out of sight
    if (spin && shown && !fly && !drag && !sel) { rot[0] = (rot[0] + 2.4 * Math.min(0.1, (now - spinAt) / 1000)) % 360; dirty = true; more = true; }
    spinAt = now;
    if (dirty) { dirty = false; draw(); }
    if (more) raf = requestAnimationFrame(frame);
  }
  let spin = !matchMedia('(prefers-reduced-motion: reduce)').matches, spinAt = 0;
  function flyTo(ll, k1, ms) {
    const c0 = [-rot[0], -rot[1]];
    fly = {i: d3.geoInterpolate(c0, ll), k0: k, k1: Math.max(0.6, Math.min(40, k1)), t0: performance.now(), ms: ms || 1100};
    kick();
  }
  /* The zoom slider: each step multiplies the zoom by the same amount, so it feels even from the whole globe to a city. */
  const K0 = 0.6, K1 = 40, toS = z => Math.log(z / K0) / Math.log(K1 / K0) * 100, fromS = v => K0 * Math.pow(K1 / K0, v / 100);
  let zr = null;
  function syncZoom() {
    if (!zr) return;
    const v = Math.max(0, Math.min(100, toS(k)));
    if (Math.abs(zr.value - v) > 0.2) zr.value = v;
    zr.style.setProperty('--z', v + '%');
    zr.setAttribute('aria-valuetext', k < 9.95 ? k.toFixed(1) + ' times' : Math.round(k) + ' times');
  }
  /* the arrow on top of the zoom bar pushes it off the bottom of the screen, or brings it back */
  const ZKEY = 'knowledge.zoombar.v1';
  function zoomBar(flip) {
    let off = false; try { off = localStorage.getItem(ZKEY) === 'off'; if (flip) { off = !off; localStorage.setItem(ZKEY, off ? 'off' : 'on'); } } catch (e) { if (flip) off = !root.querySelector('#czw').classList.contains('off'); }
    const w = root.querySelector('#czw'), b = root.querySelector('#czt'), t = off ? 'Show the zoom bar' : 'Hide the zoom bar';
    w.classList.toggle('off', off); b.setAttribute('aria-expanded', !off); b.setAttribute('aria-label', t); b.title = t; root.querySelector('#czoom').inert = off;
  }
  function zoomBy(f) { spin = false; flyTo(fly ? fly.i(1) : [-rot[0], -rot[1]], (fly ? fly.k1 : k) * f, 260); }
  function fitCountry(f) {
    const [[x0, y0], [x1, y1]] = f.fb || f.b;
    const c = f.fc || f.c;
    let span = Math.max(d3.geoDistance([x0, y0], [x1, y1]), d3.geoDistance([x0, y1], [x1, y0]));
    if (x1 < x0) span = Math.max(span, 1.2);    // crosses the antimeridian
    span = Math.max(span, 0.035);
    const far = window.Layers && (Layers.on('trade') || Layers.on('fly'));      // keep the far ends of its routes in view
    const k1 = far ? 1 : Math.max(1, Math.min(30, 1.35 / span));
    flyTo([c[0], Math.max(-70, Math.min(75, c[1]))], k1);
  }

  /* ---------- interaction ---------- */
  let drag = null;
  function hit(e) {
    const r = ovc.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 1e9;
    for (const m of marks) { const d = Math.hypot(m.x - x, m.y - y); if (d < m.r && d < bd) { bd = d; best = m; } }
    if (best) return {mark: best};
    const lm = window.Layers && Layers.hit(x, y); if (lm && lm.place) return {mark: {kind: 'land', d: lm.place}}; if (lm) return {layer: lm, iso: lm.iso && C && C.c[lm.iso] ? lm.iso : null};
    const ll = proj.invert([x, y]);
    if (!ll || !visibleLL(ll) || !GEO) return null;
    const [cx, cy] = center(); if (Math.hypot(x - cx, y - cy) > baseR() * k) return null;
    for (const f of GEO) { const [[a, b], [c, d]] = f.b; if (ll[1] < b - .5 || ll[1] > d + .5) continue; if (c >= a && (ll[0] < a - .5 || ll[0] > c + .5)) continue; if (d3.geoContains(f, ll)) return {iso: f.id, ll}; }
    return {ll};
  }
  function bind() {
    const pts = new Map(); let moved = 0, pinch = null;
    ovc.addEventListener('pointerdown', e => { ovc.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; spin = false; fly = null;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), k}; } });
    ovc.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) { hoverAt(e); return; }
      const [px, py] = pts.get(e.pointerId), dx = e.clientX - px, dy = e.clientY - py;
      pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; k = Math.max(0.6, Math.min(40, pinch.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); kick(); return; }
      if (moved > 3) { drag = true; const s = 57.3 / (baseR() * k); rot[0] += dx * s; rot[1] = Math.max(-89, Math.min(89, rot[1] - dy * s)); hideTip(); kick(); }
    });
    const up = e => { const was = pts.has(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (was && moved <= 4) click(e); drag = null; };
    ovc.addEventListener('pointerup', up);
    ovc.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = null; drag = null; });
    ovc.addEventListener('pointerleave', () => { if (hov) { hov = null; kick(); } hideTip(); });
    ovc.addEventListener('wheel', e => { e.preventDefault(); spin = false; fly = null; const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; k = Math.max(0.6, Math.min(40, k * Math.pow(0.998, d))); kick(); }, {passive: false});
  }
  function hoverAt(e) {
    const h = hit(e);
    const id = h && h.iso || null;
    ovc.style.cursor = h && (h.iso || h.mark) ? 'pointer' : 'grab';
    if (id !== hov) { hov = id; kick(); }
    if (e.pointerType !== 'mouse') return;
    if (h && h.mark && h.mark.kind === 'pin') { tip(e, `<div class="tt">${esc(h.mark.d.n)}</div><div class="tm">Pin</div>`); return; }
    if (h && h.mark) { markTip(e, h.mark); return; }
    if (h && h.layer) { tip(e, `<div class="tt">${esc(h.layer.n)}</div><div class="tm">${esc(h.layer.t)}</div>`); return; }
    const pos = window.Layers && h && h.ll ? Layers.where(h.ll) : '', at = pos ? `<div class="tm">${pos}</div>` : '';
    if (h && h.iso && C && C.c[h.iso]) { const c = C.c[h.iso], L = curLens(), tv = valOf(L, h.iso), v = tv ? tv[0] : null;
      tip(e, `<div class="tt">${esc(c.n)}</div>${L.id === 'ethnic' ? `<div class="tm eths">${ethRows(h.iso).map(ethRow).join('') || 'No figures by group'}</div>` : L.v ? `<div class="tm">${esc(L.n)}: ${L.id === 'blocs' ? esc(blocsOf(h.iso).map(b => b.n).join(', ') || 'none') : fmtV(L, v)}${L.t && L.t[h.iso] ? `<br>${esc(L.t[h.iso])}` : ''}${tv && tv[1] ? ` (${esc(tv[1])})` : ''}</div>` : pic() ? landTip(h.iso) : ''}${at}`); }
    else if (at) tip(e, at);
    else hideTip();
  }
  let tipFor = null;
  const tip = (e, html, rich) => {
    const t = document.getElementById('ctip'); if (!t) return;
    tipFor = rich || null; t.classList.toggle('rich', !!rich); t.innerHTML = html; t.hidden = false;
    const r = root.getBoundingClientRect(), w = t.offsetWidth, hh = t.offsetHeight;
    const x = e.clientX - r.left, y = e.clientY - r.top;
    t.style.left = Math.max(8, x + 14 + w > W - 8 ? x - w - 14 : x + 14) + 'px';
    t.style.top = Math.max(8, y + 12 + hh > r.height - 8 ? y - hh - 12 : y + 12) + 'px';
  };
  const hideTip = () => { tipFor = null; const t = document.getElementById('ctip'); if (t) t.hidden = true; };
  /* a place on the map: what it is, a picture and the start of its article; a click opens it on Grokipedia */
  const markKind = m => { const d = m.d;
    return m.kind === 'city' ? (d[5] ? 'Capital · ' : 'City · ') + (d[3] ? fmtPop(d[3]) + ' people' : '')
      : m.kind === 'land' ? d[3]
      : m.kind === 'peak' ? 'Highest point · ' + Math.round(d[3]).toLocaleString() + ' m'
      : ({heritage: 'World Heritage Site', building: 'Landmark', mountain: 'Mountain', park: 'Park or reserve', nature: 'Natural wonder', other: 'Historic site'}[d[3]] || 'Landmark') + (d[6] ? ' · ' + d[6] : ''); };
  const markTitle = m => m.d[4] || m.d[0];
  const SUM = {};
  function summary(t) {
    if (!SUM[t]) SUM[t] = fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t.replace(/ /g, '_')))
      .then(r => r.ok ? r.json() : null).then(j => j && j.extract && j.type !== 'disambiguation' ? {x: j.extract, img: j.thumbnail && j.thumbnail.source} : {}).catch(() => ({}));
    return SUM[t];
  }
  const clip = (x, n) => x.length > n ? x.slice(0, n - 3).replace(/\s+\S*$/, '') + '…' : x;
  function markTip(e, m) {
    const t = markTitle(m), key = m.kind + ':' + t;
    const own = m.kind === 'site' && m.d[5] ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(m.d[5])}?width=300` : '';
    const paint = s => `${own || (s && s.img) ? `<img src="${esc(own || s.img)}" alt="">` : ''}<div class="tt">${esc(m.d[0])}</div><div class="tm">${esc(markKind(m))}</div>${s && s.x ? `<p>${esc(clip(s.x, 220))}</p>` : ''}<div class="tg">Click to read on Grokipedia ↗</div>`;
    const done = SUM[t] && SUM[t].v;
    tip(e, paint(done), key);
    if (!done) summary(t).then(s => { SUM[t].v = s; if (tipFor === key) tip(e, paint(s), key); });
  }
  function click(e) {
    const h = hit(e);
    if (h && h.mark) {
      if (h.mark.kind === 'pin') pinCard(h.mark.d);
      else if (e.pointerType === 'mouse') { hideTip(); window.open(gk(markTitle(h.mark)), '_blank', 'noopener'); }
      else markCard(h.mark);
      return;
    }
    closeCard();
    if (h && h.layer && h.layer.more) { liveCard(h.layer); return; }
    if (h && h.iso) select(h.iso, true);
    else if (sel) { sel = null; renderPanel(); renderLegend(); kick(); }
  }
  function select(iso, flyThere) {
    sel = iso; spin = false; renderLegend();
    const f = GEO && GEO.find(x => x.id === iso);
    if (f && flyThere) fitCountry(f);
    renderPanel(); kick();
    const p = document.getElementById('cpanel'); if (p) { p.scrollTop = 0; p.classList.add('open'); }
  }
  function liveCard(m) {       // an earthquake, storm or volcano
    const c = document.getElementById('ccard'); if (!c) return;
    c.innerHTML = `<button class="ib" data-cc="x" aria-label="Close">×</button><div class="pn">${esc(m.n)}</div><p>${esc(m.t)}</p>${m.url ? `<div class="plinks"><a class="glk" href="${esc(m.url)}" target="_blank" rel="noopener">Official report ↗</a></div>` : ''}`;
    c.hidden = false; hideTip();
  }
  function markCard(m) {
    const c = document.getElementById('ccard'); if (!c) return;
    const d = m.d;
    const img = m.kind === 'site' && d[5] ? `<img src="https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(d[5])}?width=480" alt="" loading="lazy">` : '';
    const title = markTitle(m);
    c.innerHTML = `<button class="ib" data-cc="x" aria-label="Close">×</button>${img}<div class="pn">${esc(d[0])}</div>
      <p>${esc(markKind(m))}</p><p class="csm"></p>
      <div class="plinks"><a class="xgk" href="${gk(title)}" target="_blank" rel="noopener">Grokipedia ↗</a><a class="glk" href="https://www.google.com/maps/search/?api=1&query=${d[2]},${d[1]}" target="_blank" rel="noopener">Google Maps ↗</a><button class="ic" data-cfly="${d[1]},${d[2]}">Zoom in</button></div>`;
    c.hidden = false;
    summary(title).then(sm => { const p = c.querySelector('.csm'); if (p && sm.x) p.textContent = clip(sm.x, 260); });
  }
  const closeCard = () => { const c = document.getElementById('ccard'); if (c) c.hidden = true; };
  const fmtPop = n => n >= 1e12 ? (n / 1e12).toFixed(1) + ' trillion' : n >= 1e9 ? (n / 1e9).toFixed(2) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' million' : n >= 1e3 ? Math.round(n / 1e3) + ' thousand' : String(Math.round(n));

  /* ---------- side panel: the world now, or one country ---------- */
  let hubData = {};
  function renderPanel() {
    const p = document.getElementById('cpanel'); if (!p) return;
    p.innerHTML = sel && C && C.c[sel] ? countryHTML(sel) : hubHTML();
  }
  function hubHTML() {
    const N = window.News, months = N && N.months ? N.months() : [];
    const M = months && months[0] && N.month(months[0].month);
    const mk = (window.Markets && Markets.data && Markets.data()) || (window.KLive && KLive.peek('markets.json'));
    const bets = (window.Bets && Bets.data && Bets.data()) || (window.KLive && KLive.peek('predictions.json'));
    const now = new Date();
    const pc = p => K().pc ? K().pc(p) : '#ddd', fmt = p => K().fmt ? K().fmt(p) : Math.round(p) + '%';
    return `<div class="ch"><div class="chd">${now.toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}</div></div>
      ${M ? `<h4><a href="#news/${M.month}">${esc(N.mlabel(M.month))} ↗</a></h4><p class="chl">${esc(M.headline || '')}</p>
        <div class="cst">${(M.stories || []).slice().sort((a, b) => (b.impact || 0) - (a.impact || 0)).slice(0, 6).map(s => `<a href="#news/${M.month}/${esc(s.id)}"><b style="color:${pc(s.p)}">${fmt(s.p)}</b><span>${esc(s.t)}</span></a>`).join('')}</div>` : ''}
      ${mk ? `<h4><a href="#markets">Markets, past month ↗</a></h4><div class="cmk">${Markets.mini('m')}</div>` : ''}
      ${bets ? `<h4><a href="#bets">Betting markets ↗</a></h4><div class="cbt">${bets.p.filter(b => b.c !== 'Sports').slice(0, 5).map(b => `<a href="${esc(b.u)}" target="_blank" rel="noopener"><span>${esc(b.t)}</span><b>${b.o.length === 1 ? Math.round(b.o[0][1] * 100) + '%' : esc(b.o[0][0]) + ' ' + Math.round((b.o[0][1] || 0) * 100) + '%'}</b></a>`).join('')}</div>` : ''}
`;
  }
  const short = n => ({"People's Republic of China": 'China', 'Kingdom of the Netherlands': 'Netherlands'}[n] || n);
  const CG = {A: 'Tropical', B: 'Dry', C: 'Mild', D: 'Cold winter', E: 'Polar'};
  const grow = p => p < 3 ? 'Almost nowhere' : p < 15 ? 'Hard in most places' : p < 30 ? 'Possible in parts' : p < 50 ? 'Good in many places' : 'Good in most places';
  const landTip = iso => { const x = LAND && LAND.c[iso]; return !x ? '' : `<div class="tm">${lens === 'cropmap' ? `Farming: ${grow(x.suit).toLowerCase()}. ${x.suit}% of the land suits crops` : x.t.map(t => `${esc(t[0])} ${t[1]}%`).join('<br>')}</div>`; };
  function landHTML(iso) {
    const x = LAND && LAND.c[iso]; if (!x) return '';
    const G = LAND.groups.filter(g => x.z[g.k]), v = id => { const l = LENS.lenses.find(y => y.id === id); return l && l.v[iso] != null ? fmtV(l, l.v[iso]) : null; }, row = (a, b) => b ? `<dt>${a}</dt><dd>${b}</dd>` : '';
    const [s0, n0] = x.lat, la = window.Layers ? Layers.latT : y => y + '°';
    return `<h4><a href="#" data-lens="zones">Climate</a></h4><div class="ethbar">${G.map(g => `<i style="flex:${x.z[g.k]};background:${g.c}" title="${g.n} ${x.z[g.k]}%"></i>`).join('')}</div>
      <div class="lgc" style="margin-bottom:8px">${G.map(g => `<span><i style="background:${g.c}"></i>${g.n} ${Math.round(x.z[g.k]) || 'under 1'}%</span>`).join('')}</div>
      <dl class="cdl">${row('Mostly', x.t.map(t => esc(t[0].toLowerCase()) + ' ' + t[1] + '%').join(', '))}${row('Latitude', `${la(s0)} to ${la(n0)}`)}${row('In the tropics', x.trop >= 99.5 ? 'all of it' : x.trop ? x.trop + '% of the land' : 'none')}${row('Average temperature', v('temp'))}${row('Rain and snow', v('rain') && v('rain') + ' a year')}${row('By 2071 to 2099', x.move >= 1 ? `${Math.round(x.move)}% of the land changes climate group` : 'same climate groups')}</dl>
      ${iso === 'ATA' ? '' : `<h4><a href="#" data-lens="cropmap">Farming</a></h4><dl class="cdl">${row('Can crops grow?', `${grow(x.suit)} <small>${x.suit}% of the land suits them without irrigation</small>`)}${row('Land under crops now', v('arable'))}${row('Farmland that is watered', v('irrig'))}${row('Grain per hectare', v('yield'))}${row('People who farm', v('farmjobs'))}${row('Food trade', v('foodnet'))}</dl>`}`;
  }
  function tradeHTML(iso) {
    const g = GOODS && GOODS.c[iso]; if (!g) return '';
    const nm = k => short(C.c[k] ? C.c[k].n : GOODS.names[k] || k), list = (L, f) => L.map(x => `${esc(f ? nm(x[0]) : x[0])} ${x[1] < 1 ? 'under 1' : Math.round(x[1])}%`).join(', '), row = (a, b) => b ? `<dt>${a}</dt><dd>${b}</dd>` : '';
    const m = x => window.Layers ? Layers.money(x) : '$' + fmtPop(x * 1e6);
    return `<h4><a href="#" data-lens="sells">Trade in goods</a></h4><dl class="cdl">${row('Sells', `${m(g.x)}: ${list(g.sell)}`)}${row('Makes most', g.made.length ? list(g.made.slice(0, 4)) + ' <small>of exports</small>' : '')}${row('Sells to', list(g.to, 1))}${row('Buys', `${m(g.m)}: ${list(g.buy)}`)}${row('Buys from', list(g.from, 1))}</dl>
      <div class="btns" style="margin-top:8px"><button class="ic" data-show="trade">Show trade routes</button><button class="ic" data-show="fly">Show flights</button></div><p class="note" style="margin:6px 0 0">CEPII BACI, ${GOODS.year}. Services are not counted.</p>`;
  }
  function countryHTML(iso) {
    const c = C.c[iso], f = GEO.find(x => x.id === iso);
    const L = curLens();
    const n = (v, d) => v == null ? null : v >= 1e12 ? (v / 1e12).toFixed(2) + ' trillion' : v >= 1e9 ? (v / 1e9).toFixed(1) + ' billion' : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + ' million' : Math.round(v).toLocaleString();
    const row = (k1, v) => v ? `<dt>${k1}</dt><dd>${v}</dd>` : '';
    const yr = y => y ? ` <small>${esc(y)}</small>` : '';
    const lead = (c.lead || []).map(([r, w]) => `${esc(r)}: <a class="lk" href="${gk(w)}" target="_blank" rel="noopener">${esc(w)}</a>`).join('<br>') ||
      [c.hos && c.hos.length ? 'Head of state: ' + c.hos.map(esc).join(', ') : '', c.hog && c.hog.length ? 'Government: ' + c.hog.map(esc).join(', ') : ''].filter(Boolean).join('<br>');
    const meta = C.meta || {};
    const one = x => {
      const vals = Object.values(x.v).filter(v => typeof v === 'number').sort((a, b) => x.better === 'lo' ? a - b : b - a);
      const rk = typeof x.v[iso] === 'number' && x.better && x.scale !== 'div' ? vals.indexOf(x.v[iso]) + 1 : 0;
      return `<dt${x.id === lens ? ' class="on"' : ''}><a href="#" data-lens="${x.id}">${esc(x.n)}</a></dt><dd>${fmtV(x, x.v[iso])}${rk ? ` <small>#${rk} of ${vals.length}</small>` : ''}${x.y && x.y[iso] ? ` <small>${esc(x.y[iso])}</small>` : x.year && x.year !== 'now' ? ` <small>${esc(x.year)}</small>` : ''}</dd>`;
    };
    const all = lensList().filter(x => x.v && x.v[iso] != null && x.id !== 'blocs' && x.id !== 'ethnic');
    const lensRows = (window.Layers ? Layers.CATS.map(q => [q[0], q[2]]) : [['Figures', all.map(x => x.id)]]).map(([cat, ids]) => { const L2 = ids.map(id => all.find(x => x.id === id)).filter(Boolean); return L2.length ? `<details class="ccmp"${ids.includes(lens) ? ' open' : ''}><summary>${esc(cat)} <small>${L2.length}</small></summary><dl class="cdl cmp">${L2.map(one).join('')}</dl></details>` : ''; }).join('');
    const blocs = blocsOf(iso);
    const P = PLACES && PLACES.c && PLACES.c[iso];
    const news = window.News && News.find ? News.find(c.n, 4) : [];
    const BD = (window.Bets && Bets.data && Bets.data()) || (window.KLive && KLive.peek('predictions.json'));
    const bets = BD ? BD.p.filter(b => new RegExp('\\b' + c.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(b.t + ' ' + (b.o || []).map(o => o[0]).join(' '))).slice(0, 4) : [];
    return `<div class="ch"><button class="ib" data-cback="1" aria-label="Back">×</button>
      <div class="cn">${flag(c.iso2)}<span>${esc(c.n)}</span></div>
      <div class="note">${[(c.cont || []).join(', '), c.cap && c.cap.length ? 'capital ' + c.cap.join(', ') : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
      ${c.x ? `<p class="csum">${esc(c.x)}</p>` : ''}
      ${window.Compare ? `<div class="btns" style="margin:0 0 10px"><button class="ic" data-cmp="with">Compare with another country</button></div>` : ''}
      <dl class="cdl">
        ${row('Population', c.pop ? n(c.pop) + yr(c.popY) : '')}
        ${row('Area', c.area ? Math.round(c.area).toLocaleString() + ' km²' : '')}
        ${row('GDP', c.gdp ? '$' + n(c.gdp) + yr(c.gdpY) : '')}
        ${row('Income per person', c.gni ? '$' + Math.round(c.gni).toLocaleString() + ' <small>GNI, PPP, 2025</small>' : c.gdppc ? '$' + Math.round(c.gdppc).toLocaleString() : '')}
        ${row('Government', (c.gov || []).map(esc).join(', '))}
        ${row('Leaders', lead)}
        ${row('Languages', (c.lang || []).map(esc).join(', '))}
        ${row('Currency', (c.cur || []).map(esc).join(', '))}
        ${row('Alliances', blocs.map(b => `<span class="bloc" style="border-color:${b.c}">${esc(b.n)}</span>`).join(' '))}
      </dl>
      ${ethHTML(iso)}
      ${landHTML(iso)}
      ${tradeHTML(iso)}
      <h4>Quality of life</h4>
      <dl class="cdl">
        ${row('Human Development Index', c.hdi ? c.hdi.toFixed(3) + (c.hdiR ? ` <small>#${c.hdiR} of ${meta.hdiN || 193}</small>` : '') + yr(c.hdiY) : '')}
        ${row('Happiness', c.whr ? c.whr.toFixed(2) + ' / 10' + (c.whrR ? ` <small>#${c.whrR} of ${meta.whrN || 147}</small>` : '') : '')}
        ${row('Life expectancy', c.le ? c.le.toFixed(1) + ' years' + yr(c.leY) : '')}
        ${row('Inequality (Gini)', c.gini ? c.gini.toFixed(1) + yr(c.giniY) : '')}
      </dl>
      ${window.Compare ? Compare.likeHTML(iso) : ''}
      ${lensRows ? `<h4>Compared with other countries</h4>${lensRows}` : ''}
      ${P && P.cities && P.cities.length ? `<h4>Cities</h4><div class="cpl">${P.cities.map(x => `<a href="#" data-cfly="${x[1]},${x[2]}" data-cz="1"><span>${esc(x[0])}${x[5] ? ' <small>capital</small>' : ''}</span><small>${x[3] ? fmtPop(x[3]) : ''}</small></a>`).join('')}</div>` : ''}
      ${P && P.sites && P.sites.length ? `<h4>Landmarks</h4><div class="csites">${P.sites.map(s => `<a href="${gk(s[4] || s[0])}" target="_blank" rel="noopener" data-cfly2="${s[1]},${s[2]}">${s[5] ? `<img src="https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(s[5])}?width=240" alt="" loading="lazy">` : '<i></i>'}<span>${esc(s[0])}</span></a>`).join('')}</div>` : ''}
      ${P && P.peak ? `<p class="note">Highest point: <a class="lk" href="${gk(P.peak[4] || P.peak[0])}" target="_blank" rel="noopener">${esc(P.peak[0])}</a>, ${Math.round(P.peak[3]).toLocaleString()} m</p>` : ''}
      ${news.length ? `<h4>In the news</h4><div class="cst">${news.map(s => `<a href="#news/${s.month}/${esc(s.id)}"><b style="color:${K().pc ? K().pc(s.p) : '#ddd'}">${K().fmt ? K().fmt(s.p) : Math.round(s.p) + '%'}</b><span>${esc(s.t)}</span></a>`).join('')}</div>` : ''}
      ${bets.length ? `<h4>Betting markets</h4><div class="cbt">${bets.map(b => `<a href="${esc(b.u)}" target="_blank" rel="noopener"><span>${esc(b.t)}</span><b>${b.o.length === 1 ? Math.round(b.o[0][1] * 100) + '%' : esc(b.o[0][0]) + ' ' + Math.round((b.o[0][1] || 0) * 100) + '%'}</b></a>`).join('')}</div>` : ''}
      <div class="plinks" style="margin-top:14px">${c.wp ? `<a class="xgk" href="${gk(c.wp)}" target="_blank" rel="noopener">Grokipedia ↗</a><a class="glk" href="https://en.wikipedia.org/wiki/${encodeURIComponent(c.wp)}" target="_blank" rel="noopener">Wikipedia ↗</a>` : ''}${f ? `<a class="glk" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.n)}" target="_blank" rel="noopener">Google Maps ↗</a>` : ''}</div>
      <p class="note" style="margin-top:10px">${esc(meta.credit || '')}</p>`;
  }

  function renderLenses() {
    const el = document.getElementById('clens'); if (!el) return;
    if (!el.firstChild) el.innerHTML = `<button class="lybtn" id="lybtn" aria-label="Show the map layers"></button><input class="in" id="cfind" type="search" placeholder="Find a country" autocomplete="off" list="cfl"><datalist id="cfl"></datalist>${window.Compare ? '<button class="lybtn" id="cmpbtn" data-cmp="open">Compare</button>' : ''}`;
    if (C) el.querySelector('#cfl').innerHTML = Object.values(C.c).map(c => `<option value="${esc(c.n)}">`).join('');
    if (window.Layers) Layers.render();
  }
  /* the key: the filter first, then each overlay in use */
  function renderLegend() {
    const el = document.getElementById('clegend'); if (!el) return;
    const L = curLens(), box = document.createElement('section'); box.className = 'lyc'; lensLegend(box);
    const head = L.id === 'natural' ? '' : `<div class="lyt"><b>${esc(L.n)}</b><button class="ib" data-lens="natural" aria-label="Turn off this filter" title="Turn off">×</button></div>`;
    const over = window.Layers ? Layers.legend() : '', keep = el.scrollTop, op = [...el.querySelectorAll('details[open]>summary')].map(x => x.textContent);
    el.innerHTML = (L.id === 'natural' && over ? '' : `<section class="lyc">${head}${box.innerHTML}</section>`) + over; el.scrollTop = keep;
    el.querySelectorAll('details>summary').forEach(x => { if (op.includes(x.textContent)) x.parentNode.open = true; });
  }
  function lensLegend(el) {
    const L0 = curLens(), L = eff(L0);
    if (L.id === 'natural') { el.innerHTML = '<span class="note">NASA Blue Marble</span>'; return; }
    if (L.id === 'zones' && LAND) {
      const key = LAND.groups.map(g => `<div class="lgc"><b>${esc(g.n)}: <span>${esc(g.d)}</span></b>${LAND.zones.filter(z => z[2] === g.k).map(z => `<span><i style="background:${z[1]}"></i>${esc(z[0])}</span>`).join('')}</div>`).join('');
      el.innerHTML = `<select class="sel" id="cera" aria-label="Years">${[['1901', '1901 to 1930'], ['1991', '1991 to 2020'], ['2071', '2071 to 2099, predicted']].map(([v, n]) => `<option value="${v}"${v === era ? ' selected' : ''}>${n}</option>`).join('')}</select>
        ${innerWidth <= 760 ? `<details class="note"><summary>Color key</summary>${key}</details>` : key}
        <span class="note">${era === '2071' ? 'If emissions follow a middle path (SSP2-4.5). ' : ''}<a href="https://doi.org/10.1038/s41597-023-02549-6" target="_blank" rel="noopener">Beck et al. 2023</a> (CC BY 4.0), Köppen system</span>`; return; }
    if (L.id === 'cropmap') { el.innerHTML = `<div class="lg"><span>Poor</span><i style="background:linear-gradient(90deg,#3a3129,#7a4a2a 15%,#c98a3a 35%,#d9cf5a 60%,#3fae4e)"></i><span>Good</span></div><span class="note">How well temperature, rain and soil suit crops, without irrigation. Egypt looks poor here, yet the Nile waters its fields. <a href="https://sage.nelson.wisc.edu/data-and-models/atlas-of-the-biosphere/mapping-the-biosphere/land-use/suitability-for-agriculture" target="_blank" rel="noopener">Ramankutty et al. 2002</a></span>`; return; }
    if (L.id === 'height') { el.innerHTML = `<div class="lg"><span>Sea level</span><i style="background:linear-gradient(90deg,#295c38,#738c47,#b8a361,#946b4d,#ebebf2)"></i><span>Highest</span></div><span class="note">Elevation: NASA SRTM / GEBCO</span>`; return; }
    if (L.id === 'blocs' && LENS && LENS.blocs) {
      if (sel && C && C.c[sel]) { el.innerHTML = `<div class="lg"><span>1 shared bloc</span><i style="background:linear-gradient(90deg,#4a3d22,#f0c869)"></i><span>4+</span></div><span class="note">Ties to ${esc(C.c[sel].n)}: alliances and blocs in common</span>`; return; }
      el.innerHTML = `<div class="lgc">${Object.entries(LENS.blocs).filter(([kk]) => kk !== 'g20' && kk !== 'g7').map(([, b]) => `<span><i style="background:${b.c}"></i>${esc(b.n)}</span>`).join('')}</div><span class="note">Military alliances first. Tap a country to see its ties.</span>`; return; }
    if (L.id === 'ethnic') {
      const opts = [['', 'Largest group'], ['white'], ['black'], ['asian', 'Asian (all)'], ['easia'], ['sasia'], ['casia'], ['mena'], ['indig'], ['pacific'], ['mixed']];
      const c = ethGroup && ethCat(ethGroup), small = innerWidth <= 760;   // on phones the key folds away, so it does not hide the globe
      const key = `<div class="lgc">${L.cats.map(x => `<span><i style="background:${x.c}"></i>${esc(x.n)}</span>`).join('')}</div>`;
      const scale = c && `<div class="lg"><span>0%</span><i style="background:linear-gradient(90deg,${[0, 10, 25, 50, 75, 100].map(p => `${ethShade(c.c, p)} ${p}%`).join(',')})"></i><span>100%</span></div>`;
      el.innerHTML = `<select class="sel" id="cethg" aria-label="Ethnic group to show">${opts.map(([kk, n]) => `<option value="${kk}"${kk === ethGroup ? ' selected' : ''}>${esc(n || ethCat(kk).n)}</option>`).join('')}</select>
        ${c ? scale : small ? '' : key}
        <details class="note"><summary>${c ? 'Uncolored: not counted separately' : small ? 'Color key and notes' : 'Stronger color: larger share'}</summary>${!c && small ? key + 'Stronger color: larger share. ' : ''}Many countries do not record race, so some figures are by nationality or people, and dates vary. ${esc(L.note)}. Source: <a href="${esc(L.url)}" target="_blank" rel="noopener">${esc(L.src)}</a>.</details>`;
      return;
    }
    if (L.scale === 'cat') { el.innerHTML = `<div class="lgc">${(L.cats || []).map(c => `<span><i style="background:${c.c}"></i>${esc(c.n)}</span>`).join('')}</div><span class="note">${L.note ? esc(L.note) + '. ' : ''}${L.url ? `<a href="${esc(L.url)}" target="_blank" rel="noopener">${esc(L.src || 'Source')}</a>` : esc(L.src || '')}${L.year ? ', ' + esc(L.year) : ''}</span>${timeHTML(L)}`; return; }
    const st = [0, .25, .5, .75, 1].map(t => { const f = scaleOf(L); const vals = Object.values(L.v || {}).filter(v => typeof v === 'number'); const lo = L.lo ?? d3.min(vals), hi = L.hi ?? d3.max(vals); return f ? f(L.log ? Math.pow(10, Math.log10(Math.max(lo, 1e-9)) + t * (Math.log10(hi) - Math.log10(Math.max(lo, 1e-9)))) : lo + t * (hi - lo)) : '#888'; });
    el.innerHTML = `<div class="lg"><span>${L.words ? L.words[0] : fmtV(L, L.lo ?? d3.min(Object.values(L.v)))}</span><i style="background:linear-gradient(90deg,${st.join(',')})"></i><span>${L.words ? L.words[1] : fmtV(L, L.hi ?? d3.max(Object.values(L.v)))}</span></div>
      <span class="note"${timed(L0) && innerWidth <= 760 ? ' hidden' : ''}>${L.note ? esc(L.note) + ' · ' : ''}${L.url ? `<a href="${esc(L.url)}" target="_blank" rel="noopener">${esc(L.src || 'Source')}</a>` : esc(L.src || '')}${!timed(L0) && L.year && L.year !== 'now' ? `, ${L.y ? 'mostly ' : ''}${esc(L.year)}` : ''}</span>${timeHTML(L0)}`;
  }

  /* ---------- mount ---------- */
  function mount(el) {
    if (root) return;
    root = el;
    root.innerHTML = `<canvas id="cgl"></canvas><canvas id="cov" aria-label="The world today. Drag to turn, scroll, pinch or use the slider to zoom, tap a country."></canvas>
      <div class="clens" id="clens"></div>
      <div class="cbot"><div class="clegend" id="clegend"></div>
        <div class="czw" id="czw"><button class="czt" id="czt"></button><div class="czoom" id="czoom" role="group" aria-label="Zoom"><button data-cz1="0.625" aria-label="Zoom out" title="Zoom out (−)">−</button><input type="range" min="0" max="100" step="0.1" aria-label="Zoom"><button data-cz1="1.6" aria-label="Zoom in" title="Zoom in (+)">+</button></div></div></div>
      <aside class="cpanel" id="cpanel"></aside><div class="ccard xpop" id="ccard" hidden></div><div class="ctip" id="ctip" hidden></div>`;
    glc = root.querySelector('#cgl'); ovc = root.querySelector('#cov'); ctx = ovc.getContext('2d');
    path = d3.geoPath(proj, ctx);
    try { gl = earth(glc, () => { dirty = true; kick(); }); } catch (e) { console.warn(e); gl = null; }
    new ResizeObserver(resize).observe(root);
    zr = root.querySelector('#czoom input');
    zr.addEventListener('input', () => { spin = false; fly = null; k = fromS(+zr.value); hideTip(); kick(); });
    document.addEventListener('keydown', e => {
      if (!shown || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.alarm-pop') || (e.target.closest && e.target.closest('input:not([type=range]),textarea,select'))) return;
      if (e.key === '+' || e.key === '=') zoomBy(1.6); else if (e.key === '-' || e.key === '_') zoomBy(0.625);
    });
    zoomBar(); resize(); bind();
    root.addEventListener('click', e => {
      const zb = e.target.closest('[data-cz1]'); if (zb) { zoomBy(+zb.dataset.cz1); return; }
      if (e.target.closest('#czt')) { zoomBar(true); return; }
      const yb = e.target.closest('[data-yr]'); if (yb) { const a = yb.dataset.yr; if (a === 'on') timeOn(); else if (a === 'off') timeOff(); else play(); return; }
      const lz = e.target.closest('[data-lens]'); if (lz) { e.preventDefault(); setLens(lz.dataset.lens); return; }
      if (e.target.closest('[data-cback]')) { sel = null; renderPanel(); renderLegend(); closeCard(); flyTo([-rot[0], -rot[1]], 1); return; }
      if (e.target.closest('[data-cc]')) { closeCard(); return; }
      const pb = e.target.closest('[data-cpin]'); if (pb) {
        let L = myPins(); const id = pb.dataset.cpin, u = L.find(x => x.id === id) || (spot && spot.id === id ? spot : null);
        const had = L.some(x => x.id === id);
        if (had) { L = L.filter(x => x.id !== id); if (spot && spot.id === id) spot = null; } else if (u) L.push({id: u.id, n: u.n, a: u.a || '', ll: u.ll, wp: u.wp || null});
        try { localStorage.setItem(PKEY, JSON.stringify(L)); } catch (er) {}
        if (had) closeCard(); else if (u) pinCard(u);
        kick(); return;
      }
      const fl = e.target.closest('[data-cfly]'); if (fl) { e.preventDefault(); const [a, b] = fl.dataset.cfly.split(',').map(Number); flyTo([a, b], Math.max(k, 6)); return; }
      if (e.target.closest('.cpanel .ch') && innerWidth <= 760) root.querySelector('#cpanel').classList.toggle('open');
    });
    root.addEventListener('input', e => { if (e.target.id === 'cyrs') { stopPlay(); setYear(+e.target.value); } });
    root.addEventListener('change', e => {
      if (e.target.id === 'cera') { era = e.target.value; renderLegend(); kick(); const x = document.getElementById('cera'); if (x) x.focus(); }
      if (e.target.id === 'cethg') { ethGroup = e.target.value; renderLegend(); dirty = true; kick(); document.getElementById('cethg').focus(); }
      if (e.target.id === 'cfind') findCountry(e.target.value);
    });
    root.addEventListener('keydown', e => { if (e.target.id === 'cfind' && e.key === 'Enter') findCountry(e.target.value); });
    if (window.Layers) Layers.mount(root, {lenses: lensList, lens: () => lens, setLens, sel: () => sel, name: iso => C && C.c[iso] ? short(C.c[iso].n) : null, changed: () => { renderLegend(); kick(); }, resize: () => { dirty = true; kick(); }, back: () => { if (k > 1.3) flyTo([-rot[0], -rot[1]], 1); }, shown: () => shown});
    if (window.Compare) Compare.mount(root, {C: () => C, lenses: lensList, fmt: fmtV, short, flag, sel: () => sel, years, index: () => YIX, select: iso => select(iso, true), setLens, ready: load});
    renderLenses(); renderLegend(); renderPanel();
    load();
    // the hub reads news, markets and betting data; ask for them and redraw when they arrive
    Promise.all([window.News && News.load ? News.load() : null, window.KLive ? KLive.load('markets.json') : null, window.KLive ? KLive.load('predictions.json') : null]).then(() => {
      if (!sel) renderPanel();
    });
  }
  function findCountry(q) {
    if (!q || !C) return;
    const s = q.trim().toLowerCase();
    const hitc = Object.entries(C.c).find(([, c]) => c.n.toLowerCase() === s) || Object.entries(C.c).find(([, c]) => c.n.toLowerCase().startsWith(s));
    if (hitc) { select(hitc[0], true); const i = root.querySelector('#cfind'); if (i) { i.value = ''; i.blur(); } }
  }
  function resize() {
    if (!root) return;
    const r = root.getBoundingClientRect();
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    for (const c of [glc, ovc]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); c.style.width = W + 'px'; c.style.height = H + 'px'; }
    dirty = true; kick();
  }
  return {
    mount, earth, data: () => load().then(() => ({C, GEO})),
    show() { shown = true; if (root) { resize(); renderPanel(); } kick(); },
    hide() { shown = false; stopPlay(); hideTip(); closeCard(); },
    select: iso => { load().then(() => select(iso, true)); },
    place,
    lens: id => setLens(id),
    refresh: () => { if (!sel) renderPanel(); }
  };
})();
