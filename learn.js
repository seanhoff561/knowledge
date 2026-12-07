/* Learn: the general education the rest of the app builds on, from the first years of school to the
   end of high school. Subjects hold ready-made decks; each deck can be added to your flashcards
   (FSRS spaced repetition, the scheduler Anki uses) or taken as a multiple-choice quiz. Every quiz
   question you answer, here or in quest.js, gets a due date from the same scheduler (Quizzes due).
   Decks live in data/learn/ (tools/build_learn.py writes the index and the decks made from the
   site's own data). Your cards and scores are saved through KStore. */
window.Learn = (function () {
  const A = () => window.KAPP || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const S = (k, d) => KStore.get(k, d), W = (k, v) => KStore.set(k, v);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const gk = t => 'https://grokipedia.com/page/' + encodeURIComponent(String(t).replace(/ /g, '_'));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }
  const stName = st => ((IDX && IDX.stages || []).find(x => x.id === st) || {}).n || '';
  /* Read a card aloud (browser speech), so a child who cannot read yet can still play. */
  function say(t) {
    if (!t || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = 0.85; speechSynthesis.speak(u);
  }
  const sayBtn = t => t && window.speechSynthesis ? `<button class="ic say" data-say="${esc(t)}" aria-label="Hear it" title="Hear it">🔊</button>` : '';
  const bigHTML = c => c.big ? `<div class="qbig${[...c.big].length > 12 ? ' long' : ''}">${esc(c.big)}</div>` : '';

  /* ---------- your route ---------- */
  // start: the stage to begin at; basics: show the very first steps (learning to read and count); likes: subjects to put first
  const SET = () => S('learnSet', null);
  const known = () => S('learnKnown', {});
  const stOrder = () => (IDX.stages || []).map(s => s.id);
  function visible(d) { const s = SET(); return !(d.basic && s && s.basics === false); }
  function isDone(d, P, Q, K) { const p = P[d.id], q = Q[d.id]; return !!(K[d.id] || (q && q.best >= 80) || (p && p.learned >= d.size * 0.8)); }
  function path() {
    const s = SET() || {start: 'el', basics: true, likes: []}, O = stOrder(), from = Math.max(0, O.indexOf(s.start));
    const likes = s.likes || [];
    return IDX.decks.filter(d => visible(d) && O.indexOf(d.st) >= from)
      .sort((a, b) => O.indexOf(a.st) - O.indexOf(b.st) || (a.st !== 'pre' && (likes.includes(b.area) - likes.includes(a.area))) || IDX.decks.indexOf(a) - IDX.decks.indexOf(b));
  }

  /* ---------- deck data ---------- */
  let IDX = null, idxP = null;
  const decks = {};
  function index() {
    return idxP || (idxP = fetch('data/learn/index.json').then(r => r.ok ? r.json() : {areas: [], decks: []}).catch(() => ({areas: [], decks: []})).then(j => (IDX = j)));
  }
  function deck(id) {
    return decks[id] || (decks[id] = fetch('data/learn/decks/' + encodeURIComponent(id) + '.json').then(r => r.ok ? r.json() : null).catch(() => null));
  }
  const meta = id => IDX && IDX.decks.find(d => d.id === id);
  const area = id => IDX && IDX.areas.find(a => a.id === id);

  /* ---------- your flashcards (FSRS-4.5) ---------- */
  const CD = () => S('cards', {decks: [], cards: []});
  function deckId(C, name, src) {
    let d = C.decks.find(x => (src && x.src === src) || x.n.toLowerCase() === name.toLowerCase());
    if (!d) { d = {id: uid(), n: name}; C.decks.push(d); }
    if (src) d.src = src;
    return d.id;
  }
  /* items: [front, back] pairs or {f, b, img} objects. Returns how many were new. */
  const key = o => (o.f || o.q) + '|' + (o.img || '') + '|' + (o.big || '') + '|' + (o.say || '');
  function addCards(items, deckName, src) {
    const A = QS(), G = (src && A['d:' + src]) || {}; let moved = 0;
    const C = CD(), id = deckId(C, deckName, src), have = new Set(C.cards.map(c => c.deck + '|' + key(c)));
    let n = 0;
    items.forEach(it => {
      const o = Array.isArray(it) ? {f: it[0], b: it[1]} : it;
      if (!o.f || !o.b || have.has(id + '|' + key(o))) return;
      have.add(id + '|' + key(o));
      const c = {id: uid(), deck: id, f: o.f, b: o.b, ef: 2.5, iv: 0, reps: 0, due: Date.now(), at: Date.now() + n};
      ['img', 'g', 'big', 'say'].forEach(k => { if (o[k]) c[k] = o[k]; });
      const k = h32(key(o)); if (G[k]) { Object.assign(c, open(G[k])); delete G[k]; moved++; }   // answered in a quiz: the card keeps that progress, and the question is due once
      C.cards.push(c); n++;
    });
    if (moved) { if (!Object.keys(G).length) delete A['d:' + src]; W('quizDue', A); }
    W('cards', C); return n;
  }
  function cardsFromText(t, deck) {
    const pairs = String(t || '').split('\n').map(l => l.split(/\s*(?:::|\t|\s;\s)\s*/)).filter(p => p.length >= 2).map(p => [p[0].trim(), p.slice(1).join(' ').trim()]);
    return pairs.length ? addCards(pairs, deck) : 0;
  }
  const back = c => c.a + (c.x ? '\n\n' + c.x : '');
  const asCard = c => ({f: c.q, b: back(c), img: c.img, g: c.g, big: c.big, say: c.say});

  /* FSRS-4.5: models each card's memory stability and difficulty and schedules the next review
     for when recall would drop to 90%. Learning steps 1 and 10 minutes, 20 new cards a day. */
  const FW = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
  const RET = 0.9, FF = 19 / 81, DEC = -0.5, DAY = 864e5, MIN = 6e4;
  const newPerDay = () => S('newPerDay', 20);
  const clampD = d => Math.min(10, Math.max(1, d)), d0 = G => clampD(FW[4] - (G - 3) * FW[5]);
  const ivDays = st => Math.min(36500, Math.max(1, Math.round(st / FF * (Math.pow(RET, 1 / DEC) - 1))));
  const sod = n => { const d = new Date(); d.setHours(4, 0, 0, 0); return d.getTime() + n * DAY; };
  function mig(c) {
    if (c.st != null) return c;
    if (c.reps > 0) { c.st = 2; c.s = Math.max(c.iv || 1, 1); c.d = 5; c.last = (c.due || Date.now()) - c.s * DAY; }
    else c.st = 0;
    c.lapses = c.lapses || 0; return c;
  }
  function grade(c, g) {     // g: 1 again, 3 hard, 4 good, 5 easy  ->  FSRS rating 1..4
    mig(c); const G = g === 1 ? 1 : g - 1, now = Date.now();
    const grad = () => { c.st = 2; c.iv = ivDays(c.s); c.due = sod(c.iv); };
    if (c.st === 0) {
      c.s = FW[G - 1]; c.d = d0(G); c.st = 1; c.seen = now;
      if (G === 4) grad(); else c.due = now + (G === 1 ? 1 : G === 2 ? 6 : 10) * MIN;
    } else if (c.st === 1 || c.st === 3) {
      if (G === 1) c.due = now + MIN;
      else if (G === 2) c.due = now + 6 * MIN;
      else { if (G === 4) c.s *= 1.3; grad(); }
    } else {
      const t = Math.max(0, (now - (c.last || now)) / DAY), R = Math.pow(1 + FF * t / c.s, DEC);
      c.d = clampD(FW[7] * d0(4) + (1 - FW[7]) * (c.d - FW[6] * (G - 3)));
      if (G === 1) {
        c.s = Math.min(c.s, FW[11] * Math.pow(c.d, -FW[12]) * (Math.pow(c.s + 1, FW[13]) - 1) * Math.exp(FW[14] * (1 - R)));
        c.lapses = (c.lapses || 0) + 1; c.st = 3; c.due = now + 10 * MIN;
      } else {
        c.s = c.s * (Math.exp(FW[8]) * (11 - c.d) * Math.pow(c.s, -FW[9]) * (Math.exp(FW[10] * (1 - R)) - 1) * (G === 2 ? FW[15] : 1) * (G === 4 ? FW[16] : 1) + 1);
        grad();
      }
    }
    c.reps = (c.reps || 0) + 1; c.last = now;
  }
  function dueList(C, inDeck, ahead) {
    const now = Date.now(), t = today(), nd = C.newDay && C.newDay.d === t ? C.newDay.n : 0;
    C.cards.forEach(mig);
    const old = C.cards.filter(c => inDeck(c) && c.st !== 0 && c.due <= now + (ahead || 0)).sort((a, b) => a.due - b.due);
    const fresh = C.cards.filter(c => inDeck(c) && c.st === 0).sort((a, b) => a.at - b.at).slice(0, Math.max(0, newPerDay() - nd));
    return old.concat(fresh);
  }
  function cardsDue() { return dueList(CD(), () => true); }
  function nextIv(c, g) {
    const x = Object.assign({}, c); grade(x, g); const ms = x.due - Date.now();
    if (ms < 3600e3) return Math.max(1, Math.round(ms / MIN)) + ' min';
    const d = x.iv || Math.round(ms / DAY); return d <= 1 ? '1 day' : d < 31 ? d + ' days' : d < 365 ? Math.round(d / 30) + ' mo' : (d / 365).toFixed(1) + ' yr';
  }
  /* How far along you are with a ready-made deck: cards added, cards learned (in long-term review). */
  function progress() {
    const C = CD(), by = {}, src = {};
    C.decks.forEach(d => { if (d.src) src[d.id] = d.src; });
    C.cards.forEach(c => { const s = src[c.deck]; if (!s) return; by[s] = by[s] || {added: 0, learned: 0}; by[s].added++; if (mig(c).st === 2) by[s].learned++; });
    return by;
  }
  const scores = () => S('quiz', {});

  /* ---------- quiz questions come back too ----------
     quizDue: {group: {question: [due, last (minutes), stability, difficulty, answered, forgotten]}}. A group is
     d:<deck> for multiple choice or q:<quiz> for the globe and 3D (quest.js); a question is a hash of its text.
     Right: it comes back after the interval FSRS gives. Wrong: tomorrow. No steps within the day, unlike flashcards.
     A question that is also one of your flashcards uses the card's own schedule, so it is never due twice. */
  const QS = () => S('quizDue', {}), ROUND = 20;
  const h32 = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const open = r => r ? {st: 2, due: r[0] * MIN, last: r[1] * MIN, s: r[2], d: r[3], reps: r[4], lapses: r[5], iv: Math.max(1, Math.round((r[0] - r[1]) / 1440))} : {st: 0, reps: 0, lapses: 0};
  const pack = c => [Math.round(c.due / MIN), Math.round(c.last / MIN), +c.s.toFixed(2), +c.d.toFixed(2), c.reps, c.lapses || 0];
  function qGrade(c, ok) {
    grade(c, ok ? 4 : 1);
    if (!ok || c.st !== 2) { c.st = 2; c.iv = ok ? ivDays(c.s) : 1; c.due = sod(c.iv); }
    return c.iv <= 1 ? 'tomorrow' : c.iv < 31 ? 'in ' + c.iv + ' days' : c.iv < 350 ? (m => m === 1 ? 'in a month' : 'in ' + m + ' months')(Math.round(c.iv / 30.4)) : (y => y === 1 ? 'in a year' : 'in ' + y + ' years')(Math.round(c.iv / 365));
  }
  /* save an answer; returns when the question comes back, in words */
  function qMark(group, k, ok) {
    const A = QS(), G = A[group] || (A[group] = {}), c = open(G[h32(k)]), t = qGrade(c, ok);
    G[h32(k)] = pack(c); W('quizDue', A); badge(); return t;
  }
  // the flashcards that stand in for a deck's questions, by question
  function twins(C, deckId) { const dk = C.decks.find(d => d.src === deckId), m = {}; if (dk) C.cards.forEach(c => { if (c.deck === dk.id) m[key(c)] = mig(c); }); return m; }
  function mark(deckId, c, ok) {
    const C = CD(), card = c.cid ? C.cards.find(x => x.id === c.cid) : twins(C, deckId)[key(c)];
    if (!card) return c.cid ? '' : qMark('d:' + deckId, key(c), ok);
    mig(card); const t = qGrade(card, ok); W('cards', C); badge(); return t;
  }
  /* n questions for a quiz: what is due first, then what you have not been asked, then what is due soonest */
  function qPick(items, n, rec) {
    const now = Date.now(), L = shuffle(items).map(x => { const r = rec(x); return [x, !r ? 1 : r.due <= now ? 0 : 2, r ? r.due : 0]; });
    return shuffle(L.sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, n).map(x => x[0]));
  }
  const qRec = group => { const G = QS()[group] || {}; return k => { const r = G[h32(k)]; return r ? open(r) : null; }; };
  /* what is due: {group: {due, all, next}} */
  function qDue() {
    const A = QS(), now = Date.now() / MIN, out = {};
    Object.keys(A).forEach(g => { const v = Object.values(A[g]); if (v.length) out[g] = {due: v.filter(r => r[0] <= now).length, all: v.length, next: Math.min(...v.map(r => r[0])) * MIN}; });
    return out;
  }
  const quizDue = pre => { const D = qDue(); return Object.keys(D).reduce((s, g) => s + (!pre || g.startsWith(pre) ? D[g].due : 0), 0); };
  /* the questions of a group that are due; a saved question that no longer exists is forgotten */
  function qFind(group, items, k) {
    const A = QS(), G = A[group]; if (!G || !items.length) return [];
    const by = {}; items.forEach(x => { by[h32(k(x))] = x; });
    const gone = Object.keys(G).filter(h => !by[h]);
    if (gone.length) { gone.forEach(h => delete G[h]); if (!Object.keys(G).length) delete A[group]; W('quizDue', A); badge(); }
    const now = Date.now() / MIN;
    return Object.keys(G).filter(h => G[h][0] <= now).sort((a, b) => G[a][0] - G[b][0]).map(h => ({x: by[h], due: G[h][0]}));
  }
  const dueIn = (D, d) => ((D['d:' + d.id] || {}).due || 0) + (q3(d.id) ? (D['q:' + q3(d.id).id] || {}).due || 0 : 0);
  function badge() { const a = el && el.querySelector('#ltabs a[href="#learn/due"]'); if (a) a.innerHTML = 'Quizzes due' + (n => n ? `<span class="c">${n}</span>` : '')(quizDue()); }

  /* ---------- shell ---------- */
  let el = null, main = null, route = 'home', arg = '', deckSel = 'all', review = null, quiz = null, q = '';
  function render(target, sub, force) {
    el = target;
    const parts = (sub || '').split('/');
    const r = parts[0] || 'home', a = decodeURIComponent(parts.slice(1).join('/'));
    if (!force && route === r && arg === a && main && el.contains(main)) { nav(); return; }
    if (route !== r || arg !== a) { review = null; if (!(r === 'quiz' && quiz && quiz.id === a)) quiz = null; }
    if (window.Quest) Quest.stop();
    route = r; arg = a;
    el.innerHTML = `<div class="ps"><nav class="ptabs" id="ltabs"></nav><div class="pmain" id="lmain"><p class="note">Loading…</p></div></div>`;
    main = el.querySelector('#lmain');
    index().then(() => { if (!el.contains(main)) return; nav(); draw(); });
    window.scrollTo(0, 0);
  }
  function nav() {
    const n = el && el.querySelector('#ltabs'); if (!n || !IDX) return;
    const due = cardsDue().length, cur = route === 'area' ? 'area/' + arg : route === 'deck' || route === 'quiz' ? 'area/' + ((meta(arg) || {}).area || '') : route;
    const link = (h, l, c) => `<a href="#learn${h ? '/' + h : ''}" class="${cur === (h || 'home') ? 'on' : ''}">${l}${c ? `<span class="c">${c}</span>` : ''}</a>`;
    const nVis = a => IDX.decks.filter(d => d.area === a.id && visible(d)).length;
    n.innerHTML = `<div class="grp">Learn</div>${link('', 'Start')}${link('route', 'Your route')}${window.Quest ? `<a href="#learn/3d" class="${route === '3d' ? 'on' : ''}">Globe and 3D</a>` : ''}${link('due', 'Quizzes due', quizDue() || '')}${link('review', 'Your flashcards', due || '')}${link('make', 'Make your own')}${window.Study ? link('study', 'How to study') : ''}${link('setup', 'Settings')}
      <div class="grp">Subjects</div>${IDX.areas.filter(nVis).map(a => link('area/' + a.id, esc(a.n), nVis(a))).join('')}`;
    if (innerWidth <= 860) { const on = n.querySelector('.on'); if (on) on.scrollIntoView({block: 'nearest', inline: 'center'}); }
  }
  function draw() {
    main.onclick = main.oninput = main.onchange = null;
    if (route === 'review') return dReview();
    if (route === 'due') return dDue(arg);
    if (route === 'make') return dMake();
    if (route === 'setup' || (route === 'home' && !SET())) return dSetup();
    if (route === 'route') return dRoute();
    if (route === 'area' && area(arg)) return dArea(area(arg));
    if (route === 'deck') return dDeck(arg);
    if (route === 'quiz') return dQuiz(arg);
    if (route === '3d') return Quest.render(main, arg);
    if (route === 'study' && window.Study) return Study.render(main);
    dHome();
  }
  const on = (type, f) => { main['on' + type] = f; };
  const q3 = id => window.Quest && Quest.forDeck(id);   // the globe or 3D version of a deck's quiz
  const quizHref = id => q3(id) ? '#learn/3d/' + q3(id).id : '#learn/quiz/' + encodeURIComponent(id);
  // models on the same subject as a deck, such as the engines with Great inventions
  const near3 = id => { const L = window.Quest ? Quest.list().filter(m => m.rel === id) : []; return L.length ? `<h2>See it in 3D</h2><div class="chips">${L.map(m => `<a class="chip" href="#learn/3d/${m.id}">${esc(m.n)}</a>`).join('')}</div>` : ''; };
  const bar = (x, of) => `<div class="lbar" title="${of ? Math.round(x / of * 100) : 0}%"><i style="width:${of ? Math.min(100, x / of * 100) : 0}%"></i></div>`;
  // speaker buttons work on every Learn page
  function speakers(e) { const b = e.target.closest && e.target.closest('[data-say]'); if (b) { e.preventDefault(); e.stopPropagation(); say(b.dataset.say); return true; } return false; }

  function deckRow(d, P, Q, K) {
    const p = P[d.id], s = Q[d.id], done = K && isDone(d, P, Q, K), due = dueIn(Q.$due || (Q.$due = qDue()), d);
    return `<a class="ldeck${done ? ' done' : ''}" href="#learn/deck/${encodeURIComponent(d.id)}"><div><b>${done ? '✓ ' : ''}${esc(d.n)}</b><small>${esc(d.d || '')}</small></div>
      <div class="lmeta"><span>${d.size} cards · ${esc(stName(d.st))}</span>${p ? `<span>${p.learned} of ${d.size} learned</span>${bar(p.learned, d.size)}` : ''}${s || due ? `<span>${due ? `<b class="ldue">${due} due</b>` : ''}${s ? `${due ? ' · ' : ''}Best quiz ${s.best}%` : ''}</span>` : ''}</div></a>`;
  }

  /* ---------- where to start ---------- */
  function dSetup() {
    const s = SET() || {start: '', basics: true, likes: []}, first = !SET();
    const opts = [['pre', 'From the very beginning', 'Learning to read and count. The questions can be read aloud, so a young child can play alone or with a parent.'],
      ['el', 'Elementary school', 'I can read; start with the basics of maths, the world, the body and nature.'],
      ['ms', 'Middle school', 'Skip the elementary decks.'],
      ['hs', 'High school', 'Start with the high-school subjects.'],
      ['app', 'I know the basics', 'Only the world today and this app’s own beliefs. Every deck stays open in Subjects.']];
    main.innerHTML = `${first ? '' : '<div class="crumb"><a href="#learn">Learn</a></div>'}<h1>${first ? 'Learn' : 'Settings'}</h1>
      <p class="lede">${first ? 'Everything school teaches up to the end of high school, free, from learning to read onwards: the general knowledge the rest of this app builds on. There is a recommended route through it, and you can open any subject at any time. ' : ''}Where do you want to start?</p>
      <div class="lstart">${opts.map(([k, n, d]) => `<label class="lopt${s.start === k ? ' on' : ''}"><input type="radio" name="lst" value="${k}"${s.start === k ? ' checked' : ''}><b>${n}</b><small>${d}</small></label>`).join('')}</div>
      <h2>Subjects you most want to learn</h2>
      <p class="note" style="margin:0 0 8px">These come first at each stage. Optional.</p>
      <div class="chips" id="llikes">${IDX.areas.filter(a => a.decks && a.id !== 'app').map(a => `<button class="chip${(s.likes || []).includes(a.id) ? ' on' : ''}" data-like="${a.id}">${esc(a.n)}</button>`).join('')}</div>
      <h2>The very basics</h2>
      <label class="li" style="gap:10px"><input type="checkbox" id="lbas"${s.basics !== false ? ' checked' : ''}><span class="t">Show learning to read and count<small>Turn off to hide the alphabet, sight words, counting and the other first steps everywhere in Learn.</small></span></label>
      <div class="btns"><button class="btn" data-act="save">${first ? 'Show my route' : 'Save'}</button>${first ? '<button class="ic" data-act="skip">Just let me browse</button>' : ''}</div>`;
    on('change', e => { if (e.target.name === 'lst') main.querySelectorAll('.lopt').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)); });
    on('click', e => {
      const lk = e.target.closest('[data-like]'); if (lk) { lk.classList.toggle('on'); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const pick = main.querySelector('input[name="lst"]:checked');
      const v = {start: pick ? pick.value : b.dataset.act === 'skip' ? 'el' : '', basics: main.querySelector('#lbas').checked, likes: [...main.querySelectorAll('[data-like].on')].map(x => x.dataset.like)};
      if (!v.start) return toast('Pick where to start');
      if (v.start === 'pre') v.basics = true;
      W('learnSet', v); nav();
      if (b.dataset.act === 'skip' || !first) { location.hash = 'learn'; if (route === 'home') draw(); } else location.hash = 'learn/route';
    });
  }

  /* ---------- the recommended route ---------- */
  function dRoute() {
    const P = progress(), Q = scores(), K = known(), L = path(), O = stOrder();
    const done = L.filter(d => isDone(d, P, Q, K)).length;
    const st = O.map(id => [IDX.stages.find(x => x.id === id), L.filter(d => d.st === id)]).filter(x => x[1].length);
    main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a></div><h1>Your route</h1>
      <p class="lede">The recommended order, from where you chose to start (<a class="lk" href="#learn/setup">change</a>). A deck counts as done when you score 80% or more in a quiz, learn 80% of its cards, or mark it as known. Take them in any order you like.</p>
      <div class="card lrev"><div><div class="big-n">${done}</div><span class="note">of ${L.length} decks done</span></div><div style="flex:1;min-width:160px">${bar(done, L.length)}</div></div>
      ${st.map(([s, ds]) => { const k = ds.filter(d => isDone(d, P, Q, K)).length; return `<h2>${esc(s.n)} · ${k} of ${ds.length}</h2><p class="note" style="margin:-4px 0 8px">${esc(s.d)}</p><div class="ldecks">${ds.map(d => deckRow(d, P, Q, K)).join('')}</div>`; }).join('')}`;
  }

  /* ---------- start ---------- */
  function dHome() {
    const P = progress(), Q = scores(), K = known(), due = cardsDue(), nNew = due.filter(c => c.st === 0).length, nq = quizDue();
    const L = path(), next = L.filter(d => !isDone(d, P, Q, K)).slice(0, 3), ndone = L.length - L.filter(d => !isDone(d, P, Q, K)).length;
    const going = IDX.decks.filter(d => P[d.id] && P[d.id].learned < d.size && !next.includes(d)).slice(0, 4);
    main.innerHTML = `<h1>Learn</h1>
      <p class="lede">The general knowledge the rest of this app is built on, from learning to read to the end of high school: how the world works, its history and geography, the human body, plants and animals, maths, and clear thinking. Follow the route, or open any subject.</p>
      <div class="dash">
        <div class="card"><h3>Next on your route <a href="#learn/route">All · ${ndone} of ${L.length} done</a></h3>${next.map(d => `<div class="li lnext"><span class="t"><a href="#learn/deck/${encodeURIComponent(d.id)}">${esc(d.n)}</a><small>${esc(stName(d.st))} · ${esc((area(d.area) || {}).n || '')} · ${d.size} cards</small></span><a class="ic" href="${quizHref(d.id)}">Quiz</a></div>`).join('') || '<div class="empty">You have finished the route. Make your own decks for anything further.</div>'}</div>
        <div class="card"><h3>Due today</h3>
          <div class="li lnext"><span class="t"><a href="#learn/due">Quiz questions</a><small>${nq ? nq + ' to answer again before you forget ' + (nq === 1 ? 'it' : 'them') : Object.keys(qDue()).length ? 'Nothing due' : 'Take a quiz, and its questions come back here before you forget them'}</small></span>${nq ? '<a class="btn" href="#learn/due">Review</a>' : ''}</div>
          <div class="li lnext"><span class="t"><a href="#learn/review">Your flashcards</a><small>${due.length ? [due.length - nNew ? (due.length - nNew) + ' to review' : '', nNew ? nNew + ' new' : ''].filter(Boolean).join(' · ') : CD().cards.length ? 'Nothing due' : 'Add a deck to start'}</small></span>${due.length ? '<a class="btn" href="#learn/review">Review</a>' : ''}</div></div>
      </div>
      ${going.length ? `<h2>Carry on</h2><div class="ldecks">${going.map(d => deckRow(d, P, Q, K)).join('')}</div>` : ''}
      ${window.Quest ? `<h2>On the globe and in 3D</h2><p class="note" style="margin:0 0 8px">Type where or when, then find it on the real thing. <a class="lk" href="#learn/3d">See all</a></p><div class="chips">${Quest.list().map(m => `<a class="chip" href="#learn/3d/${m.id}">${esc(m.n)}</a>`).join('')}</div>` : ''}
      <h2>Subjects</h2>
      <input class="in" id="lq" placeholder="Find a deck: capitals, cells, World War II…" value="${esc(q)}" autocomplete="off" style="width:100%;max-width:480px;margin:0 0 12px">
      <div id="lres"></div>
      <div class="lgrid" id="lgrid">${IDX.areas.map(a => {
        const ds = IDX.decks.filter(d => d.area === a.id && visible(d)); if (!ds.length) return '';
        const tot = ds.length, got = ds.filter(d => isDone(d, P, Q, K)).length;
        return `<a class="larea" href="#learn/area/${a.id}"><b>${esc(a.n)}</b><small>${esc(a.d)}</small><span class="note">${ds.length} deck${ds.length === 1 ? '' : 's'} · ${ds.reduce((s, d) => s + d.size, 0).toLocaleString()} cards${got ? ` · ${got} done` : ''}</span>${got ? bar(got, tot) : ''}</a>`;
      }).join('')}</div>
      ${window.Study ? `<h2>How to study</h2><p class="tx">A timer, classical and lofi radio, quiet places to go, and the habits that help: <a class="lk" href="#learn/study">open the study guide</a>.</p>` : ''}
      <h2>Beyond high school</h2>
      <p class="tx">For anything further, make your own cards from Grokipedia with an AI's help: <a class="lk" href="#learn/make">how to make your own</a>.</p>`;
    const res = () => {
      q = main.querySelector('#lq').value.trim(); const w = q.toLowerCase().split(/\s+/).filter(Boolean);
      const hit = w.length ? IDX.decks.filter(d => visible(d) && w.every(x => (d.n + ' ' + d.d + ' ' + ((area(d.area) || {}).n || '') + ' ' + stName(d.st)).toLowerCase().includes(x))) : [];
      main.querySelector('#lres').innerHTML = w.length ? (hit.length ? `<div class="ldecks">${hit.map(d => deckRow(d, P, Q, K)).join('')}</div>` : '<p class="note">No deck matches. You can make your own.</p>') : '';
      main.querySelector('#lgrid').hidden = !!w.length;
    };
    on('input', e => { if (e.target.id === 'lq') res(); });
    if (q) res();
  }

  /* ---------- a subject ---------- */
  function dArea(a) {
    const P = progress(), Q = scores(), ds = IDX.decks.filter(d => d.area === a.id);
    const K = A(), rel = (a.cats || []).length && K.ORD ? K.ORD.b.map(id => K.B[id]).filter(b => b && a.cats.includes(b.c)).sort((x, y) => Math.abs(y.p - 50) - Math.abs(x.p - 50)).slice(0, 8) : [];
    const K2 = known(), lv = stOrder().map(st => [st, ds.filter(d => d.st === st && visible(d))]).filter(x => x[1].length);
    main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a></div><h1>${esc(a.n)}</h1><p class="lede">${esc(a.d)}</p>
      ${a.g ? `<div class="links" style="margin:0 0 6px"><a class="ic gold" href="${gk(a.g)}" target="_blank" rel="noopener">${esc(a.g.replace(/_/g, ' '))} on Grokipedia ↗</a></div>` : ''}
      ${lv.map(([l, xs]) => `<h2>${esc(stName(l))}</h2><div class="ldecks">${xs.map(d => deckRow(d, P, Q, K2)).join('')}</div>`).join('')}
      ${rel.length ? `<h2>What this app believes about it</h2><p class="note" style="margin:0 0 8px">These rest on the basics above.</p>${rel.map(b => `<a class="li lrel" href="#${esc(b.id)}"><span class="t">${esc(b.t)}</span><b>${K.fmt ? K.fmt(b.p) : b.p + '%'}</b></a>`).join('')}` : ''}`;
  }

  /* ---------- a deck ---------- */
  function dDeck(id) {
    const m = meta(id);
    deck(id).then(D => {
      if (route !== 'deck' || arg !== id) return;
      if (!D) { main.innerHTML = '<div class="crumb"><a href="#learn">Learn</a></div><h1>Deck not found</h1>'; return; }
      const a = area(D.area) || {}, P = progress()[id], s = scores()[id], size = D.cards.length;
      main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a> / <a href="#learn/area/${a.id}">${esc(a.n || '')}</a></div>
        <h1>${esc(D.n)}</h1><p class="lede">${esc(D.d || (m && m.d) || '')}</p>
        <div class="card lrev">
          <div><div class="big-n">${size}</div><span class="note">cards · ${esc(stName(m ? m.st : ''))}</span></div>
          ${P ? `<div><div class="big-n">${P.learned}</div><span class="note">learned</span></div>` : ''}
          ${s ? `<div><div class="big-n">${s.best}%</div><span class="note">best quiz</span></div>` : ''}
          <div class="btns" style="margin:0">${q3(id) ? `<a class="btn" href="#learn/3d/${q3(id).id}">Quiz me ${q3(id).scene ? 'in 3D' : 'on the globe'}</a><button class="ic" data-act="quiz" data-n="10">10 multiple-choice questions</button>` : '<button class="btn" data-act="quiz" data-n="10">Quiz me: 10 questions</button>'}<button class="ic" data-act="quiz" data-n="${Math.min(size, 30)}">${Math.min(size, 30)} questions</button>
          ${P ? `<a class="ic" href="#learn/review">In your flashcards (${P.added})</a><button class="ic" data-act="rm">Remove from flashcards</button>` : `<button class="ic" data-act="add">Add all ${size} to my flashcards</button>`}
          <button class="ic" data-act="known">${known()[id] ? '✓ Marked as known' : 'I know this already'}</button></div>
        </div>
        ${(() => { const G = qDue(), a = (G['d:' + id] || {}).due, z = q3(id), b = z && (G['q:' + z.id] || {}).due; return a || b ? `<p class="note ldl">Due for review: ${[a ? `<a class="lk" href="#learn/due/quiz/${encodeURIComponent(id)}">${a} multiple-choice</a>` : '', b ? `<a class="lk" href="#learn/due/3d/${z.id}">${b} ${z.scene ? 'in 3D' : 'on the globe'}</a>` : ''].filter(Boolean).join(' · ')}</p>` : ''; })()}
        ${D.g ? `<div class="links" style="margin:10px 0 0"><a class="ic gold" href="${gk(D.g)}" target="_blank" rel="noopener">Read about it on Grokipedia ↗</a></div>` : ''}
        ${near3(id)}
        <h2>The cards</h2>
        <div class="lcards">${D.cards.map(c => `<div class="lcard">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : c.big ? `<div class="lbig">${esc(c.big)}</div>` : ''}<div><div class="lq">${esc(c.q).replace(/\n/g, '<br>')} ${sayBtn(c.say)}</div><div class="la">${esc(c.a)}</div>${c.x ? `<div class="note">${esc(c.x)}</div>` : ''}${c.g || c.b ? `<div class="lx">${c.g ? `<a href="${gk(c.g)}" target="_blank" rel="noopener">Grokipedia ↗</a>` : ''}${c.b ? `<a href="#${esc(c.b)}">In this app</a>` : ''}</div>` : ''}</div></div>`).join('')}</div>`;
      on('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'quiz') { quiz = newQuiz(id, D, +b.dataset.n); location.hash = 'learn/quiz/' + encodeURIComponent(id); }
        if (b.dataset.act === 'known') { const K = known(); if (K[id]) delete K[id]; else K[id] = Date.now(); W('learnKnown', K); dDeck(id); return; }
        if (b.dataset.act === 'add') { const n = addCards(D.cards.map(asCard), D.n, id); toast(n + ' cards added. Up to ' + newPerDay() + ' new ones a day.'); nav(); dDeck(id); }
        if (b.dataset.act === 'rm') {
          if (!confirm('Remove this deck’s cards from your flashcards? Your progress on them is lost.')) return;
          const C = CD(), dk = C.decks.find(x => x.src === id); if (dk) { C.cards = C.cards.filter(c => c.deck !== dk.id); C.decks = C.decks.filter(x => x !== dk); W('cards', C); }
          nav(); dDeck(id);
        }
      });
    });
  }

  /* ---------- quiz ---------- */
  function ask(c, pool) {
    const wrong = (c.w && c.w.length >= 3 ? c.w : shuffle([...new Set(pool.map(x => x.a))].filter(x => x !== c.a))).slice(0, 3);
    return {c, opts: shuffle([c.a].concat(wrong))};
  }
  function newQuiz(id, D, n) {
    const C = CD(), T = twins(C, id), R = qRec('d:' + id), seen = c => c && c.st !== 0 ? c : null;
    const rec = c => c.cid ? seen(mig(C.cards.find(x => x.id === c.cid))) : T[key(c)] ? seen(T[key(c)]) : R(key(c));
    return {id, n: D.n, items: qPick(D.cards, Math.max(1, Math.min(n || 10, D.cards.length)), rec).map(c => ask(c, D.cards)), i: 0, right: 0, missed: [], pick: null};
  }

  /* ---------- quizzes due ---------- */
  const gName = g => g.startsWith('d:') ? (meta(g.slice(2)) || {}).n : window.Quest && (Quest.get(g.slice(2)) || {}).n;
  const gHref = g => '#learn/due/' + (g.startsWith('d:') ? 'quiz/' : '3d/') + encodeURIComponent(g.slice(2));
  // forget a quiz that has been taken out of the app
  function tidy() { if (!IDX.decks.length || !window.Quest || !window.Models) return; const A = QS(), gone = Object.keys(A).filter(g => !gName(g)); if (gone.length) { gone.forEach(g => delete A[g]); W('quizDue', A); badge(); } }
  function dDue(a) {
    tidy(); const [kind, ...rest] = a.split('/'), one = rest.join('/');
    if (kind === '3d' && window.Quest) return Quest.due(main, one);
    if (kind === 'quiz') { if (quiz && quiz.id === 'due:' + one) return dQuiz(quiz.id); return startDue(one); }
    const D = qDue(), n = quizDue(), G = Object.keys(D).filter(gName), now = G.filter(g => D[g].due).sort((x, y) => D[y].due - D[x].due), later = G.filter(g => !D[g].due).sort((x, y) => D[x].next - D[y].next);
    const day = t => { const k = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / DAY); return k <= 0 ? 'today' : k === 1 ? 'tomorrow' : k < 14 ? 'in ' + k + ' days' : 'on ' + new Date(t).toLocaleDateString(); };
    const li = g => `<div class="li lnext"><span class="t"><a href="${D[g].due ? gHref(g) : g.startsWith('d:') ? '#learn/deck/' + encodeURIComponent(g.slice(2)) : '#learn/3d/' + g.slice(2)}">${esc(gName(g))}</a><small>${D[g].due ? D[g].due + ' due of ' : ''}${D[g].all} question${D[g].all === 1 ? '' : 's'} answered${g.startsWith('q:') ? Quest.get(g.slice(2)).scene ? ' · in 3D' : ' · on the globe' : ''}${D[g].due ? '' : ' · next ' + day(D[g].next)}</small></span>${D[g].due ? `<a class="ic" href="${gHref(g)}">Review</a>` : ''}<button class="x-btn" data-off="${esc(g)}" aria-label="Stop reviewing ${esc(gName(g))}" title="Stop reviewing this quiz">×</button></div>`;
    main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a></div><h1>Quizzes due</h1>
      <p class="lede">Every quiz question you answer comes back just before you would forget it. Miss one and it is due tomorrow; each time you get it right, the wait grows, from days to months.</p>
      <div class="card lrev"><div><div class="big-n">${n}</div><span class="note">question${n === 1 ? '' : 's'} due</span></div>${n ? `<a class="btn" href="#learn/due/${quizDue('d:') ? 'quiz' : '3d'}">Start</a>${n > ROUND ? `<span class="note">Up to ${ROUND} at a time, so you can stop whenever you like.</span>` : ''}` : `<span class="note">${G.length ? 'You are up to date.' : 'Nothing yet. <a class="lk" href="#learn/route">Take a quiz</a> to start.'}</span>`}</div>
      ${now.length ? `<h2>Due now</h2>${now.map(li).join('')}` : ''}
      ${later.length ? `<h2>Coming up</h2>${later.map(li).join('')}` : ''}
      ${G.length ? '<p class="note" style="margin-top:16px">Questions that are also in <a class="lk" href="#learn/review">your flashcards</a> come back there instead.</p>' : ''}`;
    on('click', e => {
      const b = e.target.closest('[data-off]'); if (!b || !confirm(`Stop reviewing “${gName(b.dataset.off)}”? Its questions are no longer due. They start again if you take the quiz again.`)) return;
      const A = QS(); delete A[b.dataset.off]; W('quizDue', A); badge(); dDue('');
    });
  }
  function startDue(one) {
    const at = arg, D = qDue(), ids = Object.keys(D).filter(g => g.startsWith('d:') && D[g].due && (!one || g === 'd:' + one)).map(g => g.slice(2));
    if (!ids.length) { location.replace('#learn/due'); return; }
    Promise.all(ids.map(id => deck(id).then(K => K ? qFind('d:' + id, K.cards, key).map(f => ({f, K, id})) : []))).then(L => {
      if (route !== 'due' || arg !== at) return;
      const all = L.flat().sort((a, b) => a.f.due - b.f.due).slice(0, ROUND);
      if (!all.length) { if (ids.some(id => (qDue()['d:' + id] || {}).due)) main.innerHTML = '<h1>Quizzes due</h1><p class="lede">These could not load. Check your connection and try again.</p>'; else location.replace('#learn/due'); return; }
      quiz = {id: 'due:' + one, due: true, one, n: 'Quizzes due', items: shuffle(all).map(x => Object.assign(ask(x.f.x, x.K.cards), {deck: x.id, from: x.K.n})), i: 0, right: 0, missed: [], pick: null};
      quiz.of = quiz.items.length; dQuiz(quiz.id); window.scrollTo(0, 0);
    });
  }
  /* what to do after a round of due questions, shared with the globe and 3D round */
  function dueNext() {
    const a = quizDue('d:'), b = window.Quest ? quizDue('q:') : 0;
    return a ? `<a class="btn" href="#learn/due/quiz" data-act="more">Carry on: ${Math.min(a, ROUND)} more</a>` : b ? `<a class="btn" href="#learn/due/3d" data-act="more3">Carry on: ${b} on the globe and in 3D</a>` : '<a class="btn" href="#learn">Done for today</a>';
  }
  function dDueEnd(Z) {
    main.innerHTML = `<div class="crumb"><a href="#learn/due">Quizzes due</a></div><h1>${Z.right} of ${Z.of} remembered</h1>
      <p class="lede">${Z.missed.length ? `The ${Z.missed.length === 1 ? 'one' : Z.missed.length} you missed ${Z.missed.length === 1 ? 'comes' : 'come'} back tomorrow. ` : ''}${Z.right ? `The ${Z.missed.length ? 'others' : 'questions'} will wait longer than last time.` : ''}</p>
      <div class="btns">${dueNext()}<a class="ic" href="#learn/due">Quizzes due</a></div>
      ${Z.missed.length ? `<h2>Missed</h2>${Z.missed.map(c => `<div class="li"><span class="t">${esc(c.q)}<small>${esc(c.a)}${c.x ? ' — ' + esc(c.x) : ''}</small></span></div>`).join('')}` : ''}`;
    on('click', e => { if (e.target.closest('[data-act="more"]') && arg === 'quiz') { e.preventDefault(); quiz = null; startDue(''); } });
  }
  function dQuiz(id) {
    if (quiz && quiz.due && quiz.i >= quiz.items.length) return dDueEnd(quiz);
    if (!quiz || quiz.id !== id) {
      if (id.startsWith('mine:')) { location.hash = 'learn/review'; return; }
      return deck(id).then(D => { if (!D || route !== 'quiz') return; quiz = newQuiz(id, D, 10); dQuiz(id); });
    }
    const Z = quiz, back = Z.due ? '#learn/due' : Z.id.startsWith('mine:') ? '#learn/review' : '#learn/deck/' + encodeURIComponent(Z.id);
    if (Z.i >= Z.items.length) {
      const pct = Math.round(Z.right / Z.items.length * 100), all = scores(), old = all[Z.id];
      all[Z.id] = {best: Math.max(pct, old ? old.best : 0), last: pct, runs: (old ? old.runs : 0) + 1, at: Date.now()}; W('quiz', all);
      if (!Z.saved && pct >= 80 && !Z.id.startsWith('mine:') && !(old && old.best >= 80)) setTimeout(() => toast('Done on your route'), 300);
      Z.saved = true;
      main.innerHTML = `<div class="crumb"><a href="${back}">${esc(Z.n)}</a></div><h1>${Z.right} of ${Z.items.length}</h1>
        <p class="lede">${pct}%${old && pct > old.best ? ', your best yet' : old ? `. Your best is ${Math.max(pct, old.best)}%` : ''}. ${pct === 100 ? 'Perfect.' : pct >= 80 ? 'Strong.' : pct >= 50 ? 'Getting there. The ones you missed are below.' : 'The ones you missed are below.'} These questions <a class="lk" href="${Z.id.startsWith('mine:') ? '#learn/review' : '#learn/due'}">come back</a> before you forget them${Z.missed.length ? ', starting tomorrow with the ones you missed' : ''}.</p>
        <div class="btns"><button class="btn" data-act="again">Another quiz</button><a class="ic" href="${back}">Back to the deck</a>${Z.missed.length && !Z.id.startsWith('mine:') ? `<button class="ic" data-act="addm">Make flashcards of the ${Z.missed.length === 1 ? 'one' : Z.missed.length} I missed</button>` : ''}</div>
        ${Z.missed.length ? `<h2>Missed</h2>${Z.missed.map(c => `<div class="li"><span class="t">${esc(c.q)}<small>${esc(c.a)}${c.x ? ' — ' + esc(c.x) : ''}</small></span></div>`).join('')}` : ''}`;
      on('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'addm') { const n = addCards(Z.missed.map(asCard), Z.n, Z.id.startsWith('mine:') ? null : Z.id); toast(n ? n + ' cards added' : 'Already in your flashcards'); b.remove(); nav(); }
        if (b.dataset.act === 'again') { if (Z.id.startsWith('mine:')) { quiz = mineQuiz(Z.id.slice(5)); dQuiz(Z.id); } else deck(Z.id).then(D => { quiz = newQuiz(Z.id, D, Z.items.length); dQuiz(Z.id); }); }
      });
      return;
    }
    const it = Z.items[Z.i], c = it.c, done = Z.pick != null;
    main.innerHTML = `<div class="crumb"><a href="${back}">${esc(Z.n)}</a> · ${Z.due ? `${Z.items.length - Z.i} left${it.again ? ' · once more' : ''}` : `question ${Z.i + 1} of ${Z.items.length} · ${Z.right} right`}</div>
      <div class="qz">${Z.due ? `<div class="qfrom">${esc(it.from)}</div>` : ''}${c.img ? `<img class="qimg" src="${esc(c.img)}" alt="">` : ''}${bigHTML(c)}<div class="qq">${esc(c.q).replace(/\n/g, '<br>')} ${sayBtn(c.say)}</div>
        <div class="qopts">${it.opts.map((o, i) => `<button class="qo${/^[^\p{L}\p{N}]+$/u.test(o) || [...o].length <= 2 ? ' pic' : ''}${done ? (o === c.a ? ' ok' : o === Z.pick ? ' bad' : '') : ''}" data-o="${i}"${done ? ' disabled' : ''}><span class="k">${i + 1}</span>${esc(o)}</button>`).join('')}</div>
        ${done ? `<div class="qx">${Z.pick === c.a ? '<b class="ok">Right.</b>' : `<b class="bad">The answer is ${esc(c.a)}.</b>`}${c.x ? ' ' + esc(c.x) : ''}${Z.next ? `<div class="note qnext">Back ${Z.next}</div>` : ''}${c.g || c.b ? `<div class="lx">${c.g ? `<a href="${gk(c.g)}" target="_blank" rel="noopener">Grokipedia ↗</a>` : ''}${c.b ? `<a href="#${esc(c.b)}" target="_blank">In this app ↗</a>` : ''}</div>` : ''}</div>
          <div class="btns"><button class="btn" data-act="next">${Z.i + 1 < Z.items.length ? 'Next (Enter)' : Z.due ? 'Finish' : 'See my score'}</button></div>` : ''}
      </div>`;
    if (!done && c.say && Z.spoke !== Z.i) { Z.spoke = Z.i; setTimeout(() => say(c.say), 250); }
    on('click', e => {
      const o = e.target.closest('[data-o]'); if (o && !done) return pickOpt(+o.dataset.o);
      const b = e.target.closest('[data-act]'); if (b && b.dataset.act === 'next') nextQ();
    });
  }
  function pickOpt(i) {
    const Z = quiz, it = Z.items[Z.i]; if (Z.pick != null) return;
    Z.pick = it.opts[i];
    const ok = Z.pick === it.c.a;
    if (it.again) Z.next = '';
    else { if (ok) Z.right++; else Z.missed.push(it.c); Z.next = mark(it.deck || Z.id, it.c, ok); }
    if (Z.due && !ok) Z.items.push(Object.assign({}, it, {opts: shuffle(it.opts), again: true}));   // asked again until you get it
    dQuiz(Z.id);
  }
  function nextQ() { quiz.i++; quiz.pick = null; dQuiz(quiz.id); window.scrollTo(0, 0); }
  /* A quiz from one of your own flashcard decks: the wrong options are other answers in that deck. */
  function mineQuiz(deckId) {
    const C = CD(), dk = C.decks.find(d => d.id === deckId) || {n: 'All your cards'};
    const cs = C.cards.filter(c => deckId === 'all' || c.deck === deckId).map(c => ({cid: c.id, q: c.f, a: c.b.split('\n\n')[0], img: c.img, g: c.g, big: c.big, say: c.say}));
    const Z = newQuiz('mine:' + deckId, {n: dk.n, cards: cs.map(c => Object.assign({}, c, {w: null}))}, 10);
    return Z;
  }

  /* ---------- your flashcards ---------- */
  function dReview() {
    const C = CD(), now = Date.now();
    const inDeck = c => deckSel === 'all' || c.deck === deckSel;
    const due = dueList(C, inDeck), nNew = due.filter(c => c.st === 0).length;
    if (review) {
      const c = C.cards.find(x => x.id === review.id);
      if (!c) { review = null; return dReview(); }
      main.innerHTML = `<h1>Review</h1><p class="note" style="margin:0 0 12px">${due.length - nNew} to review · ${nNew} new</p>
        <div class="fc">${c.img ? `<img class="qimg" src="${esc(c.img)}" alt="">` : ''}${bigHTML(c)}<div class="q">${esc(c.f).replace(/\n/g, '<br>')} ${sayBtn(c.say)}</div>${review.show ? `<div class="a">${esc(c.b).replace(/\n/g, '<br>')}${c.g ? `<div class="lx"><a href="${gk(c.g)}" target="_blank" rel="noopener">Grokipedia ↗</a></div>` : ''}</div>` : ''}</div>
        <div class="btns" style="justify-content:center">${review.show
          ? `<div class="grade"><button class="btn g" data-g="1">Again<small>${nextIv(c, 1)}</small></button><button class="btn g" data-g="3">Hard<small>${nextIv(c, 3)}</small></button><button class="btn" data-g="4">Good<small>${nextIv(c, 4)}</small></button><button class="btn g" data-g="5">Easy<small>${nextIv(c, 5)}</small></button></div>`
          : '<button class="btn" data-act="show">Show answer (space)</button>'}<button class="ic" data-act="stop">Stop</button></div>`;
      on('click', e => {
        const g = e.target.closest('[data-g]'); if (g) return doGrade(+g.dataset.g);
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'show') { review.show = true; dReview(); }
        if (b.dataset.act === 'stop') { review = null; draw(); }
      });
      return;
    }
    const counts = {}; C.cards.forEach(c => { counts[c.deck] = counts[c.deck] || [0, 0]; counts[c.deck][0]++; if (c.due <= now) counts[c.deck][1]++; });
    const mine = C.cards.filter(inDeck);
    main.innerHTML = `<h1>Your flashcards</h1>
      <p class="lede">Spaced repetition: each card comes back just before you would forget it, so a few minutes a day is enough. Up to ${newPerDay()} new cards a day.</p>
      <div class="tb" style="margin-top:0"><div class="chips"><button class="chip${deckSel === 'all' ? ' on' : ''}" data-act="deck" data-id="all">All decks<span class="c">${C.cards.length}</span></button>${C.decks.map(d => `<button class="chip${deckSel === d.id ? ' on' : ''}" data-act="deck" data-id="${d.id}">${esc(d.n)}<span class="c">${(counts[d.id] || [0])[0]}</span></button>`).join('')}</div></div>
      <div class="card lrev"><div><div class="big-n">${due.length - nNew}</div><span class="note">to review</span></div><div><div class="big-n">${nNew}</div><span class="note">new</span></div>${due.length ? '<button class="btn" data-act="start">Start review</button>' : '<span class="note">Nothing due.</span>'}${mine.length >= 4 ? '<button class="ic" data-act="mquiz">Quiz me on these</button>' : ''}
        <label class="note" style="margin-left:auto">New a day <select class="sel" id="npd">${[5, 10, 20, 30, 50, 100].map(n => `<option${n === newPerDay() ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      ${!C.cards.length ? '<p class="tx">No cards yet. <a class="lk" href="#learn">Pick a subject</a> and add a deck, or write your own below.</p>' : ''}
      <h2>Add a card</h2>
      <div class="card"><div class="pform">
        <div><label>Front (question)</label><textarea class="ta" id="cf" rows="3"></textarea></div>
        <div><label>Back (answer)</label><textarea class="ta" id="cb" rows="3"></textarea></div>
        <div><label>Deck</label><input class="in" id="cdk" list="decks" value="${esc((C.decks.find(d => d.id === deckSel) || {n: 'General'}).n)}"><datalist id="decks">${C.decks.map(d => `<option>${esc(d.n)}</option>`).join('')}</datalist></div>
      </div><div class="btns"><button class="btn" data-act="cadd">Add card</button></div></div>
      <h2>Add many at once</h2>
      <div class="card"><textarea class="ta" id="cbulk" rows="5" placeholder="One card per line: question :: answer  (a tab between them also works, so you can paste from a spreadsheet)"></textarea><div class="btns"><button class="ic" data-act="bulk">Add these cards</button><a class="ic" href="#learn/make">How to make cards with AI</a></div></div>
      ${mine.length ? `<h2>Cards · ${mine.length}</h2>${mine.slice(0, 200).map(c => `<div class="li"><span class="t">${esc(c.f)}<small>${esc(c.b.slice(0, 120))} · ${mig(c).st === 0 ? 'new' : 'next ' + (c.due <= now ? 'now' : new Date(c.due).toLocaleDateString())}</small></span><button class="x-btn" data-act="cdel" data-id="${c.id}" aria-label="Delete">×</button></div>`).join('')}${mine.length > 200 ? `<p class="note">And ${mine.length - 200} more.</p>` : ''}${deckSel !== 'all' ? '<div class="btns"><button class="ic" data-act="ddel">Delete this deck</button></div>' : ''}` : ''}`;
    on('change', e => { if (e.target.id === 'npd') { W('newPerDay', +e.target.value); nav(); dReview(); } });
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'deck') { deckSel = b.dataset.id; draw(); }
      if (a === 'start' && due.length) { review = {id: due[0].id, show: false}; dReview(); }
      if (a === 'mquiz') { quiz = mineQuiz(deckSel); route = 'quiz'; arg = quiz.id; dQuiz(quiz.id); }
      if (a === 'cadd') { const f = main.querySelector('#cf').value.trim(), bk = main.querySelector('#cb').value.trim(); if (!f || !bk) return toast('Fill in both sides'); addCards([[f, bk]], main.querySelector('#cdk').value.trim() || 'General'); toast('Card added'); nav(); draw(); }
      if (a === 'bulk') { const n = cardsFromText(main.querySelector('#cbulk').value, (C.decks.find(d => d.id === deckSel) || {n: 'General'}).n); toast(n ? n + ' cards added' : 'No lines with "question :: answer" found'); if (n) { nav(); draw(); } }
      if (a === 'cdel') { const C2 = CD(); C2.cards = C2.cards.filter(c => c.id !== b.dataset.id); W('cards', C2); nav(); draw(); }
      if (a === 'ddel') { if (!confirm('Delete this deck and all its cards?')) return; const C2 = CD(); C2.cards = C2.cards.filter(c => c.deck !== deckSel); C2.decks = C2.decks.filter(d => d.id !== deckSel); W('cards', C2); deckSel = 'all'; nav(); draw(); }
    });
  }
  function doGrade(g) {
    const C = CD(), c = C.cards.find(x => x.id === review.id), wasNew = mig(c).st === 0; grade(c, g);
    if (wasNew) { const t = today(); C.newDay = C.newDay && C.newDay.d === t ? {d: t, n: C.newDay.n + 1} : {d: t, n: 1}; }
    W('cards', C);
    const inDeck = x => deckSel === 'all' || x.deck === deckSel;
    const next = dueList(C, inDeck)[0] || dueList(C, inDeck, 20 * MIN).filter(x => x.st === 1 || x.st === 3)[0];   // learn ahead 20 min, as Anki does
    review = next ? {id: next.id, show: false} : null;
    if (!next) toast('Done for today');
    nav(); draw();
  }
  document.addEventListener('click', e => { const v = document.getElementById('v-learn'); if (v && v.contains(e.target)) speakers(e); }, true);
  document.addEventListener('keydown', e => {
    if (!main || !document.body.contains(main) || !document.getElementById('v-learn').classList.contains('on')) return;
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (route === 'review' && review) {
      if (e.key === ' ' && !review.show) { e.preventDefault(); review.show = true; dReview(); }
      else if (review.show && '1234'.includes(e.key)) doGrade([1, 3, 4, 5]['1234'.indexOf(e.key)]);
    } else if (quiz && (route === 'quiz' || route === 'due') && quiz.i < quiz.items.length) {
      if (quiz.pick == null && '1234'.includes(e.key) && quiz.items[quiz.i].opts[+e.key - 1] != null) pickOpt(+e.key - 1);
      else if (quiz.pick != null && e.key === 'Enter') { e.preventDefault(); nextQ(); }
    }
  });

  /* ---------- make your own ---------- */
  const PROMPT = `Make flashcards from the article below for someone learning this subject for the first time.
- 20 to 40 cards, covering the most important facts and ideas first.
- One fact per card. Questions short and specific; answers a few words or one sentence.
- Plain text, one card per line, in this exact format:  question :: answer
- No numbering, headings or anything else.

Article:
`;
  function dMake() {
    main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a></div><h1>Make your own</h1>
      <p class="lede">The subjects here stop at roughly the end of high school. For anything further, such as a field you work in, a language, a country you will visit, a book or a course, make your own cards in a few minutes with Grokipedia and an AI.</p>
      <h2>1. Find the article</h2>
      <div class="card"><form id="gks" class="qa" style="margin:0"><input class="in" id="gkq" placeholder="A topic: Roman Republic, photosynthesis, Japanese verbs…" autocomplete="off"><button class="btn">Open on Grokipedia ↗</button></form>
        <p class="note" style="margin:8px 0 0">Grokipedia is an AI-written encyclopedia. Wikipedia or a good textbook works the same way.</p></div>
      <h2>2. Ask an AI to turn it into cards</h2>
      <div class="card"><p class="tx" style="margin-top:0">Copy this prompt into Claude, ChatGPT, Gemini or Grok, then paste the article (or just its link, if the AI can browse) after it.</p>
        <textarea class="ta mono" id="mkp" rows="8" readonly>${esc(PROMPT)}</textarea>
        <div class="btns"><button class="btn" data-act="copy">Copy the prompt</button></div>
        <p class="note">Check the cards it gives you: AI makes mistakes, and a wrong card is worse than none. Keep the ones you actually want to remember.</p></div>
      <h2>3. Paste the cards here</h2>
      <div class="card"><div class="pform"><div class="full"><label>Cards, one per line: question :: answer</label><textarea class="ta" id="mkc" rows="7"></textarea></div>
        <div><label>Deck name</label><input class="in" id="mkd" placeholder="e.g. Roman Republic"></div></div>
        <div class="btns"><button class="btn" data-act="add">Add to my flashcards</button></div></div>
      <h2>Tips</h2>
      <ul class="tx">
        <li>Make cards for what you understand, not to understand it: read first, then card the facts worth keeping.</li>
        <li>Short cards beat long ones. Split a list of five things into five cards.</li>
        <li>Review every day, even for five minutes. Missing days is what makes reviews pile up.</li>
        <li>Your notes in Personal can become cards too: write lines like <code>question :: answer</code> and press “Make flashcards”.</li>
        <li>Once a deck has four or more cards you can take it as a quiz from <a class="lk" href="#learn/review">Your flashcards</a>.</li>
      </ul>`;
    main.querySelector('#gks').addEventListener('submit', e => { e.preventDefault(); const v = main.querySelector('#gkq').value.trim(); if (v) window.open(gk(v), '_blank', 'noopener'); });
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'copy') { const t = main.querySelector('#mkp'); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => toast('Prompt copied'), () => { t.select(); document.execCommand('copy'); toast('Prompt copied'); }); }
      if (b.dataset.act === 'add') { const n = cardsFromText(main.querySelector('#mkc').value, main.querySelector('#mkd').value.trim() || 'My cards'); toast(n ? n + ' cards added' : 'No lines with "question :: answer" found'); if (n) { main.querySelector('#mkc').value = ''; nav(); } }
    });
  }

  return {render, cardsDue, quizDue, cardsFromText, addCards, index, q: {mark: qMark, pick: qPick, rec: qRec, due: qDue, find: qFind, next: dueNext, ROUND}};
})();
