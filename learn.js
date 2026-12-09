/* Learn: one path from counting to the world today (math, physics, chemistry, the universe, Earth, life, mind,
   economics, geography, history), in an order where each subject builds on earlier ones.
   Every day: do the review, then learn as long as you like. A subject has a summary, flashcards and a quiz.
   Its cards join your review once you have done some of them; finishing the quiz brings its questions back there too,
   on the schedule FSRS gives (the scheduler Anki uses). Globe and 3D quizzes (quest.js, models.js) belong to
   their subject. The course is data/learn/course.json (tools/course.txt), its cards data/learn/decks/.
   People can also make subjects of their own and share them. Everything is saved through KStore:
   cards (cards and their schedule), learnState ({subject: {at, pick, read, done}}), quiz (scores), quizDue (globe and
   3D questions), subjects (your own). */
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
  /* Read a card aloud (browser speech), for cards with something to hear. */
  let VO = [];
  const voices = () => VO.length || !window.speechSynthesis ? VO : (VO = speechSynthesis.getVoices());
  if (window.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', () => { VO = speechSynthesis.getVoices(); });
  /* the device's voice for a language: the exact variety, or another of the same language (never Mandarin for Cantonese) */
  const voiceFor = l => { const lo = l.toLowerCase(), b = lo.split('-')[0], V = voices(), of = v => v.lang.replace('_', '-').toLowerCase(); return V.find(v => of(v) === lo) || (b === 'zh' ? null : V.find(v => of(v).split('-')[0] === b)); };
  function say(t, l) {
    if (!t || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const v = l && voiceFor(l);
    if (l && !v && voices().length) return toast('This device has no voice for this language. Follow the “say it like” spelling.');
    const u = new SpeechSynthesisUtterance(t); u.lang = l || 'en-US'; if (v) u.voice = v; u.rate = l ? 0.8 : 0.85; speechSynthesis.speak(u);
  }
  const sayBtn = (t, l) => t && window.speechSynthesis ? `<button class="ic say" data-say="${esc(t)}"${l ? ` data-sl="${esc(l)}"` : ''} aria-label="Hear it" title="Hear it">🔊</button>` : '';
  const bigHTML = c => c.big ? `<div class="qbig${[...c.big].length > 12 ? ' long' : ''}">${esc(c.big)}</div>` : '';

  /* ---------- the course ---------- */
  let CO = {levels: [], s: []}, coP = null;
  const loaded = {};
  const index = () => coP || (coP = fetch('data/learn/course.json').then(r => r.json()).then(j => { CO = j; return migrate(); }).catch(e => { console.error(e); coP = null; }).then(() => CO));
  const own = () => S('subjects', []);
  const isOwn = id => own().some(x => x.id === id);
  const sub = id => CO.s.find(x => x.id === id) || own().find(x => x.id === id);
  const path = (id, step) => '#learn/subject/' + encodeURIComponent(id) + (step ? '/' + step : '');
  /* the cards of a subject: {n, cards: [{q, a, w: wrong answers, x: explanation, g: page, mc: only ever asked as a question}]} */
  function deck(id) {
    const o = own().find(x => x.id === id);
    if (o) return Promise.resolve(loaded[id] = {n: o.n, cards: o.c.concat((o.z || []).map(x => Object.assign({mc: 1}, x)))});
    if (loaded[id]) return Promise.resolve(loaded[id]);
    const s = CO.s.find(x => x.id === id); if (!s) return Promise.resolve(null);
    return fetch('data/learn/decks/' + encodeURIComponent(id) + '.json').then(r => r.ok ? r.json() : null).catch(() => null)
      .then(D => D && (loaded[id] = {n: s.n, cards: s.max ? D.cards.slice(0, s.max) : D.cards, lang: D.lang}));
  }
  const q3 = id => window.Quest && Quest.forDeck(id);                                             // its quiz on the globe or in 3D
  const near = id => window.Quest ? Quest.list().filter(m => m.rel === id) : [];                  // other models on the subject

  /* ---------- your cards ---------- */
  const CD = () => S('cards', {decks: [], cards: []});
  const key = o => (o.f || o.q) + '|' + (o.img || '') + '|' + (o.big || '') + '|' + (o.say || '');
  const asCard = c => ({f: c.q, b: c.a + (c.x ? '\n\n' + c.x : ''), img: c.img, g: c.g, big: c.big, say: c.say, sl: c.sl, mc: c.mc});
  /* FSRS-4.5: models each card's memory stability and difficulty and schedules the next review
     for when recall would drop to 90%. Learning steps 1 and 10 minutes. */
  const FW = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
  const RET = 0.9, FF = 19 / 81, DEC = -0.5, DAY = 864e5, MIN = 6e4;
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
  function nextIv(c, g) {
    const x = Object.assign({}, c); grade(x, g); const ms = x.due - Date.now();
    if (ms < 3600e3) return Math.max(1, Math.round(ms / MIN)) + ' min';
    const d = x.iv || Math.round(ms / DAY); return d <= 1 ? '1 day' : d < 31 ? d + ' days' : d < 365 ? Math.round(d / 30) + ' mo' : (d / 365).toFixed(1) + ' yr';
  }

  /* quizDue: {q:<globe or 3D quiz>: {hash of the question: [due, last (minutes), stability, difficulty, answered, forgotten]}}.
     Right: the question comes back after the interval FSRS gives. Wrong: tomorrow. */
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
    G[h32(k)] = pack(c); W('quizDue', A); return t;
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
    if (gone.length) { gone.forEach(h => delete G[h]); if (!Object.keys(G).length) delete A[group]; W('quizDue', A); }
    const now = Date.now() / MIN;
    return Object.keys(G).filter(h => G[h][0] <= now).sort((a, b) => G[a][0] - G[b][0]).map(h => ({x: by[h], due: G[h][0]}));
  }

  /* Get a subject's cards ready. They only join the review, and the subject only counts as started, once you do some of them. Returns a promise. */
  function start(id) {
    return deck(id).then(D => {
      if (!D) return null;
      const s = sub(id), C = CD(), dk = C.decks.find(x => x.src === id) || (C.decks.push({id: uid(), n: s.n, src: id}), C.decks[C.decks.length - 1]);
      const have = new Set(C.cards.filter(c => c.deck === dk.id).map(key)), A = QS(), G = A['d:' + id] || {}; let n = 0;
      D.cards.forEach(x => {
        const o = asCard(x), k = key(o); if (have.has(k)) return; have.add(k);
        const c = {id: uid(), deck: dk.id, f: o.f, b: o.b, st: 0, reps: 0, lapses: 0, due: Date.now(), at: Date.now() + n};
        ['img', 'g', 'big', 'say', 'sl', 'mc'].forEach(f => { if (o[f]) c[f] = o[f]; });
        if (G[h32(k)]) Object.assign(c, open(G[h32(k)]), {z: 1});     // answered in a quiz before subjects had their cards added
        C.cards.push(c); n++;
      });
      if (A['d:' + id]) { delete A['d:' + id]; W('quizDue', A); }
      if (n) W('cards', C);
      if (!S('learnState', {})[id]) note(id, {});
      return D;
    });
  }
  const note = (id, o) => { const T = S('learnState', {}); T[id] = Object.assign({at: Date.now()}, T[id], o); W('learnState', T); };
  /* What was saved by earlier versions: quiz questions without cards become started subjects, loose decks become your own subjects. */
  function migrate() {
    const C = CD(), loose = C.decks.filter(d => !d.src);
    if (loose.length) {
      const L = own();
      loose.forEach(d => {
        const cs = C.cards.filter(c => c.deck === d.id); if (!cs.length) return;
        d.src = 'm' + d.id;
        L.push({id: d.src, n: d.n, at: Date.now(), s: [], z: [], c: cs.map(c => { const o = {q: c.f, a: c.b}; ['img', 'g', 'big', 'say'].forEach(f => { if (c[f]) o[f] = c[f]; }); return o; })});
      });
      C.decks = C.decks.filter(d => d.src); W('subjects', L); W('cards', C);
    }
    const A = QS(), old = Object.keys(A).filter(g => g.startsWith('d:')), gone = old.filter(g => !sub(g.slice(2)));
    if (gone.length) { gone.forEach(g => delete A[g]); W('quizDue', A); }
    return old.filter(g => !gone.includes(g)).reduce((p, g) => p.then(() => start(g.slice(2))), Promise.resolve());
  }

  /* ---------- how far along you are ---------- */
  function progress() {
    const C = CD(), by = {}, src = {}, T = S('learnState', {}), Q = S('quiz', {});
    C.decks.forEach(d => { if (d.src) { src[d.id] = d.src; by[d.src] = {seen: 0, learned: 0, all: 0}; } });
    C.cards.forEach(c => { const b = by[src[c.deck]]; if (!b) return; b.all++; if (mig(c).st) b.seen++; if (c.st === 2) b.learned++; });
    const of = id => {
      const b = by[id] || {seen: 0, learned: 0, all: 0}, t = T[id] || {}, q = Q[id];
      return Object.assign({}, b, {on: !!(b.seen || t.pick || t.read || t.done || q || (by[id] && isOwn(id))), at: Math.max(t.at || 0, t.pick || 0, t.read || 0, t.done || 0, q ? q.at : 0), read: t.read, best: q ? q.best : null, done: !!(t.done || (q && q.best >= 80) || (b.all > 3 && b.learned >= b.all * 0.8))});
    };
    const memo = {}; return id => memo[id] || (memo[id] = of(id));
  }
  const begun = p => p.seen > 0 || p.done;         // flashcards or quiz questions answered: only then is it listed
  /* forget everything you did in a subject: its cards, scores, and globe and 3D questions */
  function forget(id) {
    const C = CD(), dk = C.decks.filter(d => d.src === id).map(d => d.id), M = near(id).concat(q3(id) || []).map(m => m.id);
    C.decks = C.decks.filter(d => !dk.includes(d.id)); C.cards = C.cards.filter(c => !dk.includes(c.deck)); W('cards', C);
    const drop = (k, L) => { const o = S(k, {}), has = L.filter(x => x in o); if (has.length) { has.forEach(x => delete o[x]); W(k, o); } };
    drop('learnState', [id]); drop('quiz', [id]); drop('quiz3d', M); drop('quizDue', ['d:' + id].concat(M.map(x => 'q:' + x)));
  }
  function askForget(id) {
    const s = sub(id);
    if (!confirm(`Remove your progress in “${s.n}”? Its flashcards leave your review and its scores are deleted. The subject stays in the course, so you can start it again. This cannot be undone.`)) return false;
    forget(id); toast('Progress removed'); return true;
  }
  const travel = s => /^lang-/.test(s.id);         // the travel languages: listed on their own, not offered on the path
  /* what to offer next: the next subject of the path, then others you are ready for, on different things */
  function options(P) {
    const cur = going(P)[0], L = CO.s.filter(s => s !== cur && !travel(s) && !begun(P(s.id)) && s.need.every(x => P(x).done));
    const out = [], kind = s => s.id.split('-')[0], add = s => { if (s && !out.includes(s)) out.push(s); };
    add(L[0]);
    L.forEach(s => { if (!out.some(o => kind(o) === kind(s))) add(s); }); L.forEach(add);
    return out;
  }

  /* ---------- what is due ---------- */
  const newPerDay = () => S('newPerDay', 20);
  function dueList(C, ahead) {
    const now = Date.now(), t = today(), used = C.newDay && C.newDay.d === t ? C.newDay.n : 0, day = new Date().setHours(0, 0, 0, 0);
    C.cards.forEach(mig);
    const old = C.cards.filter(c => c.st !== 0 && c.due <= now + (ahead || 0)).sort((a, b) => a.due - b.due);
    // new cards come from subjects you have done some cards of, from the day after, taking turns between subjects
    const T = S('learnState', {}), go = new Set(C.decks.filter(d => isOwn(d.src) || (T[d.src] || {}).done).map(d => d.id)); C.cards.forEach(c => { if (c.st !== 0) go.add(c.deck); });
    const by = {}; C.cards.forEach(c => { if (c.st === 0 && go.has(c.deck) && (c.at || 0) < day) (by[c.deck] = by[c.deck] || []).push(c); });
    const L = Object.values(by).map(x => x.sort((a, b) => a.at - b.at)), fresh = [], room = newPerDay() - used;
    for (let i = 0; fresh.length < room && L.some(x => x[i]); i++) L.forEach(x => { if (x[i] && fresh.length < room) fresh.push(x[i]); });
    return old.concat(fresh);
  }
  const cardsDue = () => dueList(CD());
  const due = () => cardsDue().length + quizDue('q:');

  /* ---------- shell ---------- */
  let el = null, main = null, at = null, run = null, skip = 0;       // run: the cards or quiz on screen
  const OLD = {deck: a => path(a), quiz: a => path(a, 'quiz'), study: () => '#personal/study', due: a => /^3d/.test(a) ? '#learn/review/3d' : '#learn/review'};
  function render(target, s, force) {
    el = target; s = s || '';
    if (!force && at === s && main && el.contains(main)) return;
    if (force && at === s && main && el.contains(main) && (run || /^(make|edit|add|review)/.test(s) || (window.Quest && Quest.state()))) return;      // something was saved or synced: do not interrupt
    const [r, ...rest] = s.split('/');
    if (OLD[r]) { location.replace(OLD[r](decodeURIComponent(rest.join('/')))); return; }
    const moved = at !== s;
    at = s; run = null; if (window.Quest) Quest.stop();
    el.innerHTML = '<div class="pmain lmain"><p class="note">Loading…</p></div>'; main = el.firstElementChild;
    const me = main;
    index().then(() => {
      if (main !== me || !el.contains(me)) return;
      if (!CO.s.length) { main.innerHTML = '<h1>Learn</h1><div class="empty">This could not load. Check your connection and open it again.</div>'; return; }
      if (r === 'review') return rest[0] === '3d' ? Quest.due(main, rest[1]) : dReview();
      if (r === 'subject' && sub(decodeURIComponent(rest[0] || ''))) return dSubject(decodeURIComponent(rest[0]), rest[1]);
      if (r === '3d' && window.Quest && Quest.get(rest[0])) return Quest.render(main, rest[0]);
      if (r === 'make') return dMake();
      if (r === 'edit' && isOwn(rest[0])) return dMake(rest[0]);
      if (r === 'add') return dAdd(rest.join('/'));
      dHome();
    });
    if (moved) window.scrollTo(0, 0);
  }
  const subjectOf = m => m.deck || m.rel;
  const on = (type, f) => { main['on' + type] = f; };
  const bar = (x, of) => `<div class="lbar"><i style="width:${of ? Math.min(100, x / of * 100) : 0}%"></i></div>`;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const lvl = s => s.lv ? CO.levels[s.lv - 1] : 'Your own';
  // what to do next in a subject, in order
  const step = p => !p.read ? ['', 'Read the summary'] : p.seen < Math.min(10, p.all || 10) ? ['cards', 'Learn the flashcards'] : ['quiz', 'Take the quiz'];

  /* ---------- start page ---------- */
  function choices(P) {
    const L = options(P); if (!L.length) return '';
    const pick = L.length <= 3 ? L : [0, 1, 2].map(i => L[(skip + i) % L.length]);
    return `<div class="lpick">${pick.map(s => `<button class="larea" data-start="${esc(s.id)}"><span class="note">${lvl(s)}${s === L[0] && L.length > 1 ? ' · next on the path' : ''}</span><b>${esc(s.n)}</b><small>${esc(s.sum.slice(0, 3).map(x => x[0]).join(' · '))}</small></button>`).join('')}</div>${L.length > 3 ? '<button class="ic" data-more="1">Show others</button>' : ''}`;
  }
  function onChoice(e, again) {
    const b = e.target.closest('[data-start]'), m = e.target.closest('[data-more]');
    if (m) { skip += 3; again(); return; }
    if (b) { const id = b.dataset.start; b.disabled = true; start(id).then(D => { if (D) { note(id, {pick: Date.now()}); location.hash = path(id); } else { b.disabled = false; toast('This could not load. Check your connection.'); } }); }
  }
  const rowOf = (s, p) => `<a class="ldeck${p.done ? ' done' : ''}" href="${path(s.id)}"><div><b>${p.done ? '✓ ' : ''}${esc(s.n)}</b></div><div class="lmeta">${p.all ? `<span>${p.learned || !p.seen ? `${p.learned} of ${p.all} cards learned` : `${p.seen} of ${p.all} cards started`}</span>${bar(p.learned, p.all)}` : ''}</div></a>`;
  const going = P => CO.s.concat(own()).filter(s => P(s.id).on && !P(s.id).done).sort((a, b) => P(b.id).at - P(a.id).at);
  function dHome() {
    const P = progress(), n = due(), mine = own(), G = going(P), cur = G[0], done = CO.s.filter(s => P(s.id).done && !travel(s)), LG = CO.s.filter(travel), mark = CO.s.filter(s => begun(P(s.id)));
    const next = cur && step(P(cur.id)), first = !G.length && !done.length, opt = choices(P);
    main.innerHTML = `<h1>Learn</h1>
      ${first ? '<p class="lede">One path from counting to the world today. Each subject builds on the ones before it, and has a summary, flashcards and a quiz. What you learn comes back in a daily review, so you keep it.</p>' : ''}
      <section class="card lstep"><div><h3>1. Review</h3><p>${n ? (n === 1 ? 'One card or question is' : n + ' cards and questions are') + ' due today.' : first ? 'Nothing yet. What you learn turns up here from tomorrow.' : 'Nothing due right now.'}</p></div>${n ? '<a class="btn" href="#learn/review">Start the review</a>' : ''}</section>
      <section class="card lstep col"><h3>2. Learn</h3>
        ${cur ? `<div class="lcur"><div><span class="note">${lvl(cur)}</span><b>${esc(cur.n)}</b></div><a class="btn${n ? ' g' : ''}" href="${path(cur.id, next[0])}">${next[1]}</a></div>${opt ? `<details class="lels"><summary>Start another subject</summary>${opt}</details>` : ''}`
        : opt ? `<p>${first ? 'The path starts here.' : 'Choose what to learn next.'}</p>${opt}` : '<p>You have finished the whole course. Keep reviewing, or make a subject of your own.</p>'}</section>
      ${LG.length ? `<h2>Languages for travel</h2><p class="note">The words and phrases that get you around, with how to say them. Start with any of them.</p><div class="chips llangs">${LG.map(s => `<a class="chip${P(s.id).done ? ' done' : ''}" href="${path(s.id)}">${P(s.id).done ? '✓ ' : ''}${esc(s.n)}</a>`).join('')}</div>` : ''}
      ${mark.length ? `<h2>What you have learned · ${done.length} of ${CO.s.length - LG.length} finished</h2>${CO.levels.map((l, i) => { const L = mark.filter(s => s.lv === i + 1); return L.length ? `<h3 class="llv">${l}</h3><div class="ldecks">${L.map(s => `<div class="lrm">${rowOf(s, P(s.id))}<button class="ic" data-forget="${esc(s.id)}" aria-label="Remove progress in ${esc(s.n)}">Remove</button></div>`).join('')}</div>` : ''; }).join('')}` : ''}
      <details class="lels lpath"><summary>See the whole path</summary>${CO.levels.map((l, i) => { const L = CO.s.filter(s => s.lv === i + 1 && !travel(s)); return !L.length ? '' : `<h3 class="llv">${i + 1}. ${esc(l)} <small>${L.filter(s => P(s.id).done).length} of ${L.length}</small></h3><p>${L.map(s => `<a href="${path(s.id)}"${P(s.id).done ? ' class="done"' : ''}>${P(s.id).done ? '✓ ' : ''}${esc(s.n)}</a>`).join('')}</p>`; }).join('')}</details>
      <h2>Your own subjects</h2>${mine.length ? `<div class="ldecks">${mine.map(s => rowOf(s, P(s.id))).join('')}</div>` : ''}
      <div class="btns"><a class="ic" href="#learn/make">Make a subject</a><a class="ic" href="#personal/study">How to study</a></div>`;
    on('click', e => { const f = e.target.closest('[data-forget]'); if (f) { if (askForget(f.dataset.forget)) dHome(); return; } onChoice(e, () => { const was = !!main.querySelector('.lels'); dHome(); if (was) main.querySelector('.lels').open = true; }); });
  }

  /* ---------- a subject ---------- */
  function dSubject(id, tab) {
    const s = sub(id), me = at, T = [['', 'Summary'], ['cards', 'Flashcards'], ['quiz', 'Quiz']];
    if (!T.some(t => t[0] === (tab || ''))) tab = '';
    const p = progress()(id), ok = {'': p.read, cards: p.all && p.seen >= p.all, quiz: p.done};
    main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a> / ${lvl(s)}</div><h1>${esc(s.n)}</h1>
      <nav class="lsteps">${T.map(([k, l]) => `<a href="${path(id, k)}" class="${(tab || '') === k ? 'on' : ''}">${ok[k] ? '<i>✓</i>' : ''}${l}</a>`).join('')}</nav><div id="lbody"><p class="note">Loading…</p></div>`;
    const go = D => {
      if (at !== me || run) return;
      if (!D) { body('<div class="empty">This could not load. Check your connection and open it again.</div>'); return; }
      ({cards: tCards, quiz: tQuiz}[tab] || tSum)(s, D);
    };
    (tab ? start(id) : deck(id)).then(go);
  }
  const body = h => { main.querySelector('#lbody').innerHTML = h; };
  const gkA = (g, t) => `<a href="${gk(g)}" target="_blank" rel="noopener">${t || 'Read more on Grokipedia'} ↗</a>`;
  const secHTML = ([h, g, t]) => `<section class="lsec"><div>${h ? `<h3>${esc(h)}</h3>` : ''}<p>${esc(t)}</p>${g ? gkA(g) : ''}</div>${g ? `<a class="lim" data-g="${esc(g)}" href="${gk(g)}" target="_blank" rel="noopener" tabindex="-1" hidden></a>` : ''}</section>`;
  const namesOf = L => L.map(x => `<a href="${path(x.id)}">${esc(x.n)}</a>`).join(', ');
  /* how it follows from earlier subjects; and where it is in the rest of the app: 3D models and moments of the Universe */
  const whyHTML = s => s.why ? `<section class="lwhy"><p>${esc(s.why)}</p>${s.need.length ? `<div class="note">Builds on ${namesOf(s.need.map(sub).filter(Boolean))}</div>` : ''}</section>` : '';
  function seeHTML(s) {
    const z = q3(s.id), M = near(s.id).filter(m => m.scene).concat(z && z.scene ? [z] : []), G = s.go || [];
    const uni = G.length && G.every(g => /^(t-|universe|species|technology)/.test(g[0]));
    return (M.length ? `<h2>See it in 3D</h2><div class="chips">${M.map(m => `<a class="chip" href="#learn/3d/${m.id}">${esc(m.n)}</a>`).join('')}</div>` : '')
      + (G.length ? `<h2>${uni ? 'Explore it in Universe' : 'Explore it in the app'}</h2><div class="chips">${G.map(g => `<a class="chip" href="#${esc(g[0])}">${esc(g[1])}</a>`).join('')}</div>` : '');
  }
  function tSum(s, D) {
    const L = s.sum || s.s || [], lg = D && D.lang, then = CO.s.filter(x => (x.need || []).includes(s.id)), labs = window.Labs ? Labs.of(s.id) : [];
    body(`${whyHTML(s)}${L.map(x => secHTML(x) + labs.filter(l => l.after === x[0]).map(l => Labs.html(l.id, s.id)).join('')).join('') || '<p class="tx">This subject has no summary.</p>'}
      ${lg ? bookHTML(D) : ''}${seeHTML(s)}${then.length ? `<p class="note">You will need this for ${namesOf(then)}.</p>` : ''}
      <div class="btns lgo"><a class="btn" href="${path(s.id, 'cards')}" data-read="1">Next: flashcards</a></div>${isOwn(s.id) ? mineBar(s) : ''}`);
    if (labs.length) Labs.mount(main);
    if (lg && window.speechSynthesis) { const me = main, chk = () => { const x = me.querySelector('.lnov'); if (x && voices().length) x.hidden = !!voiceFor(lg.speech); }; chk(); setTimeout(chk, 800); }
    pictures(L.map(x => x[1]).filter(Boolean));
    on('click', e => { if (e.target.closest('[data-read]')) note(s.id, {read: Date.now()}); if (isOwn(s.id)) mineAct(e, s); });
  }
  /* a language's phrases by topic: in its script, the romanization, how to say it, and a note */
  function bookHTML(D) {
    const g = D.lang, by = {};
    D.cards.forEach(c => (by[c.t] = by[c.t] || []).push(c));
    return `<h2>Phrasebook</h2><p class="note">Capitals in the “say it like” spelling show the stressed syllable.${window.speechSynthesis ? ' Tap 🔊 to hear it.' : ''}</p><p class="note lnov" hidden>This device has no voice for ${esc(g.name)}, so follow the “say it like” spelling.</p>
      ${Object.keys(g.topics).filter(k => by[k]).map((k, i) => `<details class="lbook"${i ? '' : ' open'}><summary>${esc(g.topics[k])} <small>${by[k].length}</small></summary>${by[k].map(c => `<div class="lph"><div class="en">${esc(c.q)}</div><div><div class="nv" lang="${esc(g.speech)}" dir="auto">${esc(c.n)} ${sayBtn(c.say, g.speech)}</div>${c.r ? `<div class="ro">${esc(c.r)}</div>` : ''}<div class="sl">${esc(c.p)}</div>${c.nt ? `<div class="note">${esc(c.nt)}</div>` : ''}</div></div>`).join('')}</details>`).join('')}`;
  }
  /* the lead picture of each page, from Wikipedia, whose page names Grokipedia shares */
  function pictures(pages) {
    const me = main, name = p => p.replace(/_/g, ' '); if (!pages.length) return;
    fetch('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=480&pilimit=50&titles=' + encodeURIComponent([...new Set(pages)].slice(0, 50).map(name).join('|'))).then(r => r.json()).then(j => {
      if (main !== me || !j.query) return;
      const to = {}, img = {};
      (j.query.normalized || []).concat(j.query.redirects || []).forEach(x => { to[x.from] = x.to; });
      Object.values(j.query.pages).forEach(p => { if (p.thumbnail) img[p.title] = p.thumbnail.source; });
      main.querySelectorAll('[data-g]').forEach(a => { let t = name(a.dataset.g); t = to[t] || t; const u = img[to[t] || t]; if (u) { a.innerHTML = `<img src="${esc(u)}" alt="" loading="lazy">`; a.hidden = false; } });
    }).catch(() => {});
  }
  function tCards(s, D) {
    const p = progress()(s.id), left = p.all - p.seen, enough = p.seen >= Math.min(10, p.all);
    body(`<section class="card lstep"><div><h3>${p.seen} of ${p.all} seen</h3><p>${left ? 'Go through them in small groups. Any you leave come up in your daily review, a few a day.' : 'You have seen them all. They come back in your daily review just before you would forget them.'}</p>${bar(p.seen, p.all)}</div><div class="btns" style="margin:0">${left ? `<button class="btn${enough ? ' g' : ''}" data-act="go">Learn ${Math.min(10, left)}${p.seen ? ' more' : left > 1 ? ' cards' : ' card'}</button>` : ''}${enough ? `<a class="btn" href="${path(s.id, 'quiz')}">Next: quiz</a>` : ''}</div></section>
      <details class="lels"><summary>See all the cards</summary><div class="lcards">${D.cards.map(c => `<div class="lcard">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : ''}<div><div class="lq">${esc(c.q)}</div><div class="la">${esc(c.a)}</div>${c.x ? `<div class="note">${esc(c.x)}</div>` : ''}${c.g || c.b ? `<div class="lx">${c.g ? gkA(c.g, 'Grokipedia') : ''}${c.b ? `<a href="#${esc(c.b)}">In this app</a>` : ''}</div>` : ''}</div></div>`).join('')}</div></details>${begun(p) ? '<div class="btns"><button class="ic" data-act="forget">Remove my progress</button></div>' : ''}`);
    on('click', e => {
      if (e.target.closest('[data-act="forget"]')) { if (askForget(s.id)) dSubject(s.id, 'cards'); return; }
      if (!e.target.closest('[data-act="go"]')) return;
      const C = CD(), dk = C.decks.find(d => d.src === s.id);
      run = {kind: 'cards', s, ids: C.cards.filter(c => c.deck === dk.id && mig(c).st === 0).sort((a, b) => a.at - b.at).slice(0, 10).map(c => c.id)};
      nextCard();
    });
  }
  function tQuiz(s, D) {
    const p0 = progress(), p = p0(s.id), z = q3(s.id), M = near(s.id), where = z && (z.scene ? 'in 3D' : 'on the globe');
    const pool = D.cards.some(c => c.mc) ? D.cards.filter(c => c.mc) : D.cards, n = Math.min(20, pool.length), can = pool.some(c => optsOf(c, D).length > 1);
    body(`<section class="card lstep col"><h3>${p.done ? `Finished${p.best != null ? ` · best ${p.best}%` : ''}` : 'Quiz'}</h3><p><b>Answer from memory: no notes, no searching, no AI.</b> Having to remember is what makes it stick. Questions you miss come round again until you get them right. When you finish, they join your daily review.${(s.need || []).some(x => p0(x).done) ? ' A few questions come from what it builds on.' : ''}</p>
      <div class="btns" style="margin:0">${z ? `<a class="btn" href="#learn/3d/${z.id}">Take the quiz ${where}</a>` : ''}${can ? `<button class="${z ? 'ic' : 'btn'}" data-act="go">${z ? 'Multiple choice instead' : 'Start: ' + plural(n, 'question')}</button>` : ''}</div></section>${can || z ? '' : '<p class="note">A quiz needs at least two cards.</p>'}
      ${M.length ? `<h2>More on this, ${M.some(m => m.scene) ? 'in 3D' : 'on the globe'}</h2><div class="ldecks">${M.map(m => Quest.row(m, Quest.best())).join('')}</div>` : ''}`);
    on('click', e => {
      if (!e.target.closest('[data-act="go"]')) return;
      const b = e.target.closest('[data-act="go"]'), me = at; b.disabled = true;
      const ask = (id, D, L, n) => { const T = twins(CD(), id); return qPick(L, n, c => { const x = T[key(c)]; return x && x.z ? x : null; }).map(c => ({c, id, opts: optsOf(c, D)})).filter(x => x.opts.length > 1); };
      const P = progress(), past = (s.need || []).filter(x => P(x).done && P(x).all);
      Promise.all(past.map(x => deck(x).then(d => d ? shuffle(ask(x, d, d.cards.filter(c => !c.img), 4)) : []))).then(old => {
        if (at !== me || run) return;
        run = {kind: 'quiz', s, i: 0, right: 0, missed: [], pick: null, items: ask(s.id, D, pool, n)};
        const extra = []; for (let i = 0; i < 4; i++) old.forEach(L => { if (L[i] && extra.length < 4) extra.push(L[i]); });
        extra.forEach((x, i) => run.items.splice(Math.min(run.items.length, 3 + i * 5), 0, x));
        run.of = run.items.length; dQuiz();
      });
    });
  }
  function twins(C, id) { const dk = C.decks.find(d => d.src === id), m = {}; if (dk) C.cards.forEach(c => { if (c.deck === dk.id) m[key(c)] = mig(c); }); return m; }
  function optsOf(c, D) {
    const w = c.w && c.w.length ? shuffle(c.w) : shuffle([...new Set(D.cards.map(x => x.a))].filter(x => x !== c.a));
    return shuffle([c.a].concat(w.slice(0, 3)));
  }

  /* ---------- a question, in a quiz or in the review ---------- */
  const qHTML = (c, opts, pick, back, from) => `<div class="qz">${from ? `<div class="qfrom">${esc(from)}</div>` : ''}${c.img ? `<img class="qimg" src="${esc(c.img)}" alt="">` : ''}${bigHTML(c)}<div class="qq">${esc(c.q).replace(/\n/g, '<br>')} ${c.sl ? '' : sayBtn(c.say)}</div>
      <div class="qopts">${opts.map((o, i) => `<button class="qo${pick != null ? (o === c.a ? ' ok' : o === pick ? ' bad' : '') : ''}" data-o="${i}"${pick != null ? ' disabled' : ''}><span class="k">${i + 1}</span>${esc(o)}</button>`).join('')}</div>
      ${pick != null ? `<div class="qx">${pick === c.a ? '<b class="ok">Right.</b>' : `<b class="bad">The answer is ${esc(c.a)}.</b>`}${c.sl ? ' ' + sayBtn(c.say, c.sl) : ''}${c.x ? ' ' + esc(c.x) : ''}${back ? `<div class="note qnext">Back ${back}</div>` : ''}${c.g || c.b ? `<div class="lx">${c.g ? gkA(c.g, 'Grokipedia') : ''}${c.b ? `<a href="#${esc(c.b)}" target="_blank">In this app ↗</a>` : ''}</div>` : ''}</div><div class="btns" style="justify-content:center"><button class="btn" data-act="next">Next</button></div>` : ''}</div>`;
  const missedHTML = L => L.length ? `<h2>Missed at first</h2>${L.map(c => `<div class="li"><span class="t">${esc(c.q)}<small>${esc(c.a)}${c.x ? '. ' + esc(c.x) : ''}</small></span></div>`).join('')}` : '';
  const quit = e => { e.preventDefault(); run = null; const s = at; at = null; render(el, s); };
  function dQuiz() {
    const Z = run, it = Z.items[Z.i];
    if (!it) { run = null; finish(Z.s.id, Math.round(Z.right / Z.of * 100)); return dEnd(Z.s, `${Z.right} of ${Z.of} right first time`, missedHTML(Z.missed)); }
    main.innerHTML = `<div class="crumb"><a href="${path(Z.s.id, 'quiz')}" data-act="quit">${esc(Z.s.n)}</a> · ${Z.items.length - Z.i} left${it.again ? ' · once more' : ''}</div>` + qHTML(it.c, it.opts, Z.pick, Z.back, it.id !== Z.s.id ? 'From ' + (sub(it.id) || {}).n : '');
    on('click', e => { const o = e.target.closest('[data-o]'), b = e.target.closest('[data-act]'); if (o) choose(+o.dataset.o); else if (b && b.dataset.act === 'next') next(); else if (b) quit(e); });
  }
  const countNew = C => { const t = today(); C.newDay = {d: t, n: (C.newDay && C.newDay.d === t ? C.newDay.n : 0) + 1}; };
  /* mark a card right or wrong from a multiple-choice answer; returns when it comes back, in words */
  function markCard(id, ok) { const C = CD(), x = C.cards.find(y => y.id === id); if (!x) return ''; if (mig(x).st === 0) countNew(C); const t = qGrade(x, ok); x.z = 1; W('cards', C); return t; }
  function choose(i) {
    const R = run; if (!R || R.pick != null) return;
    const it = R.kind === 'quiz' ? R.items[R.i] : R.q; if (!it || it.opts[i] == null) return;
    R.pick = it.opts[i]; R.back = ''; const ok = R.pick === it.c.a;
    if (R.kind === 'quiz') {
      if (!it.again) { const x = twins(CD(), it.id)[key(it.c)]; if (x) R.back = markCard(x.id, ok); if (ok) R.right++; else R.missed.push(it.c); }
      if (!ok) R.items.push({c: it.c, id: it.id, opts: shuffle(it.opts), again: true});
      return dQuiz();
    }
    if (R.more) { R.again.shift(); if (!ok) R.again.push(R.card.id); }        // a missed question, once more: its schedule is already set
    else { R.back = markCard(R.card.id, ok); R.n++; if (!ok) R.again.push(R.card.id); }
    dCard();
  }
  function next() { if (!run || run.pick == null) return; run.pick = null; if (run.kind === 'quiz') { run.i++; dQuiz(); } else nextCard(); window.scrollTo(0, 0); }
  /* the quiz is done: the subject counts as learned (quest.js calls this too) */
  function finish(id, pct) {
    const Q = S('quiz', {}), o = Q[id]; Q[id] = {best: Math.max(pct, o ? o.best : 0), last: pct, runs: (o ? o.runs : 0) + 1, at: Date.now()}; W('quiz', Q);
    note(id, {done: Date.now(), read: (S('learnState', {})[id] || {}).read || Date.now()});
  }
  /* after a subject: what next? */
  function dEnd(s, score, extra) {
    skip = 0;
    const draw = () => {
      const P = progress(), opt = choices(P), n = due();
      main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a> / <a href="${path(s.id)}">${esc(s.n)}</a></div><h1>${esc(s.n)}: finished</h1><p class="lede">${score}. It is in your daily review now, so it comes back before you forget it.</p>
        ${n ? `<div class="btns"><a class="btn" href="#learn/review">Review the ${n} due</a></div>` : ''}${seeHTML(s)}${opt ? `<h2>What next?</h2>${opt}` : '<div class="btns"><a class="btn" href="#learn">Done</a></div>'}${extra || ''}`;
      on('click', e => onChoice(e, draw));
    };
    draw(); window.scrollTo(0, 0);
  }

  /* ---------- the daily review, and learning a group of new cards ---------- */
  function dReview() {
    const L = cardsDue(), me = at, src = {}; CD().decks.forEach(d => { src[d.id] = d.src; });
    if (!L.length) return reviewed();
    Promise.all([...new Set(L.map(c => src[c.deck]))].filter(Boolean).map(deck)).then(() => { if (at !== me) return; run = {kind: 'review', n: 0, again: [], src}; nextCard(); });
  }
  function nextCard() {
    const C = CD(), R = run, now = Date.now(); let c = null, left = 0; R.more = false;
    if (R.kind === 'cards') {       // ten new ones, which come round until each has been right twice
      const L = R.ids.map(id => C.cards.find(x => x.id === id)).filter(x => x && mig(x).st !== 2);
      c = L.filter(x => x.st !== 0 && x.due <= now)[0] || L.find(x => x.st === 0) || L.sort((a, b) => a.due - b.due)[0]; left = L.length;
      if (!c) { run = null; toast(plural(R.ids.length, 'card') + ' learned'); return dSubject(R.s.id, 'cards'); }
    } else {
      const L = dueList(C), soon = L.length ? L : dueList(C, 20 * MIN).filter(x => x.st === 1 || x.st === 3);     // learn ahead 20 minutes, as Anki does
      c = soon[0]; left = soon.length + R.again.length;
      if (!c) { while (R.again.length && !(c = C.cards.find(x => x.id === R.again[0]))) R.again.shift(); R.more = !!c; }
      if (!c) { run = null; return reviewed(); }
    }
    // a question you have been quizzed on comes back as a question every other time, and as a card in between
    const D = R.src && loaded[R.src[c.deck]], x = D && (R.more || c.mc || (c.z && c.reps % 2 === 0)) && D.cards.find(y => key(y) === key(c)), opts = x && optsOf(x, D);
    Object.assign(R, {card: c, left, show: false, pick: null, back: '', q: x && opts.length > 1 ? {c: x, opts} : null, from: R.src ? (sub(R.src[c.deck]) || {}).n || '' : ''});
    if (R.more && !R.q) { R.again.shift(); return nextCard(); }
    dCard();
  }
  /* the back of a card; in a language, the phrase big with its sound, then how to say it */
  const ansHTML = c => { if (!c.sl) return esc(c.b).replace(/\n/g, '<br>'); const [h, ...r] = c.b.split('\n\n'); return `<div class="lnat" lang="${esc(c.sl)}" dir="auto">${esc(h)} ${sayBtn(c.say, c.sl)}</div>${esc(r.join('\n\n')).replace(/\n/g, '<br>')}`; };
  const GR = [[1, 'Again', 'Didn’t know it'], [3, 'Hard', 'Only just'], [4, 'Good', 'Knew it'], [5, 'Easy', 'At once']];
  function dCard() {
    const R = run, c = R.card;
    main.innerHTML = `<div class="crumb"><a href="#learn" data-act="quit">${R.kind === 'cards' ? esc(R.s.n) : 'Learn'}</a> / ${R.kind === 'cards' ? 'Flashcards' : 'Review'} · ${R.left} left</div>` + (R.q ? qHTML(R.q.c, R.q.opts, R.pick, R.back, R.from) : `
      <div class="fc">${R.from ? `<div class="qfrom">${esc(R.from)}</div>` : ''}${c.img ? `<img class="qimg" src="${esc(c.img)}" alt="">` : ''}${bigHTML(c)}<div class="q">${esc(c.f).replace(/\n/g, '<br>')} ${c.sl ? '' : sayBtn(c.say)}</div>${R.show ? `<div class="a">${ansHTML(c)}${c.g ? `<div class="lx" style="justify-content:center">${gkA(c.g, 'Grokipedia')}</div>` : ''}</div>` : ''}</div>
      <div class="btns" style="justify-content:center">${R.show ? `<div class="grade">${GR.map(([g, l, w]) => `<button class="btn${g === 4 ? '' : ' g'}" data-grade="${g}">${l}<small>${w}</small><small>${nextIv(c, g)}</small></button>`).join('')}</div>` : '<button class="btn" data-act="show">Show the answer</button>'}</div>`);
    on('click', e => {
      const g = e.target.closest('[data-grade]'); if (g) return doGrade(+g.dataset.grade);
      const o = e.target.closest('[data-o]'); if (o) return choose(+o.dataset.o);
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'show') { R.show = true; dCard(); }
      if (b.dataset.act === 'next') next();
      if (b.dataset.act === 'quit') { if (R.kind === 'cards') quit(e); else run = null; }
    });
  }
  function doGrade(g) {
    const C = CD(), c = C.cards.find(x => x.id === run.card.id); if (!c) return nextCard();
    if (mig(c).st === 0) countNew(C); grade(c, g); W('cards', C); nextCard();
  }
  /* the cards are done: the globe and 3D questions, then something new */
  function reviewed() {
    const n = cardsDue().length, g = window.Quest ? quizDue('q:') : 0;
    const draw = () => {
      const P = progress(), cur = going(P)[0], st = cur && step(P(cur.id)), opt = cur ? '' : choices(P);
      main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a></div><h1>${g || n ? 'Nearly done' : 'Review done'}</h1><p class="lede">${n ? `${plural(n, 'card')} left.` : g ? `${plural(g, 'question')} left, on the globe and in 3D.` : 'That is all for today. Stop here, or learn something new.'}</p>
        ${n ? '<div class="btns"><a class="btn" href="#learn/review">Carry on</a></div>' : g ? '<div class="btns"><button class="btn" data-g3="1">Carry on</button></div>' : cur ? `<div class="btns"><a class="btn" href="${path(cur.id, st[0])}">${esc(cur.n)}: ${st[1].toLowerCase()}</a></div>` : opt || '<div class="btns"><a class="btn" href="#learn">Done</a></div>'}`;
      on('click', e => { if (e.target.closest('[data-g3]')) { at = 'learn3d'; location.hash = 'learn/review/3d'; render(el, 'review/3d'); } else onChoice(e, draw); });
    };
    draw(); window.scrollTo(0, 0);
  }

  document.addEventListener('click', e => { const b = main && document.contains(main) && e.target.closest && e.target.closest('[data-say]'); if (b && main.contains(b)) { e.preventDefault(); e.stopPropagation(); say(b.dataset.say, b.dataset.sl); } }, true);
  document.addEventListener('keydown', e => {
    if (!run || !main || !document.contains(main) || !document.getElementById('v-learn').classList.contains('on')) return;
    if ((e.target.closest && e.target.closest('input,textarea,select')) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = ['1', '2', '3', '4'].indexOf(e.key), mc = run.kind === 'quiz' || run.q;
    if (mc) { if (run.pick == null && k >= 0) choose(k); else if (run.pick != null && e.key === 'Enter') { e.preventDefault(); next(); } }
    else if (!run.show && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); run.show = true; dCard(); }
    else if (run.show && k >= 0) doGrade(GR[k][0]);
  });

  /* ---------- your own subjects ----------
     Saved as {id, n, at, s: [[heading, page, text]], c: [{q, a}], z: [{q, a, w, x}]}. Shared as plain text in the
     format below, inside a link (#learn/add/…) or a file; an AI can write the same format. */
  const PROMPT = topic => `Make a short study subject about: ${topic || '[TOPIC]'}

It is for someone who knows nothing about it yet. Use Grokipedia (grokipedia.com) or other reliable sources, and only include facts you are sure of. Reply in plain text in exactly this format, with nothing before or after it:

NAME: the subject in a few words

SUMMARY:
Heading | Grokipedia page name | Two or three plain sentences.

FLASHCARDS:
question :: short answer

QUIZ:
question :: right answer :: wrong answer | wrong answer | wrong answer :: one sentence on why

Write 4 to 6 summary lines, 20 to 30 flashcards and 10 to 15 quiz questions, each on one line. Put the most important ideas first. One fact per card. Make the wrong answers believable. Page names look like Roman_Republic. No numbering, bullets or bold.`;
  const clean = l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(/\*\*/g, '').trim();
  const lines = t => String(t || '').split(/\r?\n/).map(clean).filter(l => l && !/^```/.test(l));
  const pSum = t => lines(t).map(l => { const p = l.split('|').map(x => x.trim()); return p.length >= 3 ? [p[0], p[1].replace(/^https?:\/\/(?:www\.)?grokipedia\.com\/page\//i, '').replace(/ /g, '_'), p.slice(2).join(' | ')] : p.length === 2 ? [p[0], '', p[1]] : ['', '', p[0]]; });
  const pCards = t => lines(t).map(l => l.split(/\s*(?:::|\t)\s*/)).filter(p => p.length >= 2 && p[0] && p[1]).map(p => ({q: p[0], a: p.slice(1).join(' ')}));
  const pQuiz = t => lines(t).map(l => l.split(/\s*::\s*/)).filter(p => p.length >= 3 && p[0] && p[1]).map(p => { const o = {q: p[0], a: p[1], w: p[2].split('|').map(x => x.trim()).filter(x => x && x !== p[1])}; if (p[3]) o.x = p[3]; return o; }).filter(o => o.w.length);
  function parts(t) {
    const out = {n: '', s: '', c: '', z: ''}; let k = '';
    String(t || '').split(/\r?\n/).forEach(l => {
      const m = clean(l).replace(/^#+\s*/, '').match(/^(NAME|SUMMARY|FLASHCARDS|QUIZ)\s*:\s*(.*)$/i);
      if (m) { k = {name: 'n', summary: 's', flashcards: 'c', quiz: 'z'}[m[1].toLowerCase()]; if (m[2]) out[k] += m[2] + '\n'; } else if (k) out[k] += l + '\n';
    });
    Object.keys(out).forEach(x => { out[x] = out[x].trim(); }); out.n = out.n.split('\n')[0].slice(0, 80); return out;
  }
  const one = x => String(x || '').replace(/\s*\n+\s*/g, ' ');
  const tSumm = s => s.s.map(x => x.map(one).join(' | ')).join('\n'), tFc = s => s.c.map(c => one(c.q) + ' :: ' + one(c.a)).join('\n'), tQz = s => (s.z || []).map(c => [one(c.q), one(c.a), c.w.map(one).join(' | ')].concat(c.x ? one(c.x) : []).join(' :: ')).join('\n');
  const asText = s => `NAME: ${one(s.n)}\n\nSUMMARY:\n${tSumm(s)}\n\nFLASHCARDS:\n${tFc(s)}\n\nQUIZ:\n${tQz(s)}\n`;
  const fromText = t => { const p = parts(t); return {n: p.n, s: pSum(p.s), c: pCards(p.c), z: pQuiz(p.z)}; };
  function saveOwn(o, id) {
    const L = own(), i = L.findIndex(x => x.id === id), was = L[i], s = Object.assign({}, was, o, {id: was ? id : 'm' + uid(), at: Date.now()});
    if (was) { const by = {}; was.c.forEach(c => { by[one(c.q)] = c; }); s.c = s.c.map(c => { const b = by[c.q]; return b ? Object.assign({}, b, one(b.a) === c.a ? {} : {a: c.a}) : c; }); L[i] = s; }      // cards that did not change keep their pictures
    else L.push(s);
    W('subjects', L);
    const C = CD(), dk = C.decks.find(d => d.src === s.id);
    if (dk) { const keep = new Map(s.c.concat(s.z.map(z => Object.assign({mc: 1}, z))).map(x => [key(x), asCard(x)])); dk.n = s.n; C.cards = C.cards.filter(c => c.deck !== dk.id || keep.has(key(c))); C.cards.forEach(c => { if (c.deck === dk.id) c.b = keep.get(key(c)).b; }); W('cards', C); }
    return start(s.id).then(() => s.id);
  }
  const copy = (t, msg) => (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(msg), () => prompt('Copy this:', t));
  function dMake(id) {
    const s = id ? own().find(x => x.id === id) : {n: '', s: [], c: [], z: []};
    main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a>${id ? ` / <a href="${path(id)}">${esc(s.n)}</a>` : ''}</div><h1>${id ? 'Change this subject' : 'Make a subject'}</h1>
      ${id ? '' : `<p class="lede">Anything you want to learn: a book, a job, a place, a class. It works like every other subject, and you can share it.</p>
      <section class="card"><h3 style="margin:0 0 8px">With AI, in about a minute</h3><ol class="stl"><li>Type the topic and copy the prompt.<div class="qa" style="margin:6px 0 4px"><input class="in" id="mt" aria-label="Topic" placeholder="Roman Republic, knitting, my biology chapter…" autocomplete="off"><button class="btn" data-act="prompt">Copy the prompt</button></div></li><li>Paste it into Claude, ChatGPT, Gemini or Grok. To use your own notes, paste them after it.</li><li>Paste the whole answer here.<textarea class="ta mono" id="mp" rows="5" aria-label="The answer" placeholder="NAME: …"></textarea></li></ol><div class="btns"><button class="btn" data-act="fill">Fill in the boxes below</button><label class="ic" style="cursor:pointer">Open a shared file<input type="file" id="mf" accept=".txt,text/plain" hidden></label></div><p class="note" style="margin:8px 0 0">AI makes mistakes. Read it through before you save.</p></section>
      <h2>Or write it yourself</h2>`}
      <div class="lform"><label>Name<input class="in" id="mn" value="${esc(s.n)}" maxlength="80"></label>
        <label>Summary <small>One line per part: heading | Grokipedia page | text</small><textarea class="ta" id="ms" rows="6" placeholder="How it began | Roman_Republic | Rome drove out its last king around 509 BC.">${esc(tSumm(s))}</textarea></label>
        <label>Flashcards <small>One per line: question :: answer</small><textarea class="ta" id="mc" rows="8" placeholder="Who led the Roman Republic each year? :: Two consuls">${esc(tFc(s))}</textarea></label>
        <label>Quiz <small>One per line: question :: right answer :: wrong | wrong | wrong :: why. Leave it empty to be quizzed on the flashcards.</small><textarea class="ta" id="mz" rows="6" placeholder="When did the Republic begin? :: 509 BC :: 753 BC | 27 BC | AD 476 :: It followed the last king.">${esc(tQz(s))}</textarea></label></div>
      <div class="btns"><button class="btn" data-act="save">Save</button><a class="ic" href="${id ? path(id) : '#learn'}">Cancel</a></div>`;
    const $ = x => main.querySelector(x);
    const fill = t => { const p = parts(t); if (!p.c && !p.z) return toast('No flashcards or quiz found. Paste the whole answer, starting with NAME:'); $('#mn').value = p.n; $('#ms').value = p.s; $('#mc').value = p.c; $('#mz').value = p.z; $('#mn').scrollIntoView({block: 'center'}); toast('Filled in. Check it, then save.'); };
    on('change', e => { if (e.target.id === 'mf' && e.target.files[0]) e.target.files[0].text().then(fill); });
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
      if (a === 'prompt') copy(PROMPT($('#mt').value.trim()), 'Prompt copied');
      if (a === 'fill') fill($('#mp').value);
      if (a === 'save') {
        const o = {n: $('#mn').value.trim(), s: pSum($('#ms').value), c: pCards($('#mc').value), z: pQuiz($('#mz').value)};
        if (!o.n) { $('#mn').focus(); return toast('Give it a name'); }
        if (!o.c.length && !o.z.length) { $('#mc').focus(); return toast('Add at least one card, as question :: answer'); }
        b.disabled = true; saveOwn(o, id).then(x => { toast('Saved'); location.hash = path(x); });
      }
    });
  }
  const mineBar = s => `<h2>This subject is yours</h2><div class="btns" style="margin-top:0"><button class="ic" data-act="share">Share</button><button class="ic" data-act="file">Download as a file</button><a class="ic" href="#learn/edit/${esc(s.id)}">Change</a><button class="ic" data-act="del">Delete</button></div>`;
  function mineAct(e, s) {
    const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, file = () => KStore.download((s.n.replace(/[^\w\- ]+/g, '').trim().slice(0, 50) || 'subject') + '.txt', asText(s), 'text/plain');
    if (a === 'file') file();
    if (a === 'share') encode(asText(s)).then(x => {
      const u = location.origin + location.pathname + '#learn/add/' + x;
      if (u.length > 16000) { file(); return toast('Too long for a link, so here is a file to send. They open it under Make a subject.'); }
      if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({title: s.n, url: u}).catch(() => {}); else copy(u, 'Link copied. Anyone who opens it can add the subject.');
    });
    if (a === 'del' && confirm(`Delete “${s.n}”, its cards and your progress on it? This cannot be undone.`)) {
      W('subjects', own().filter(x => x.id !== s.id));
      const C = CD(), dk = C.decks.find(d => d.src === s.id); if (dk) { C.cards = C.cards.filter(c => c.deck !== dk.id); C.decks = C.decks.filter(d => d !== dk); W('cards', C); }
      ['learnState', 'quiz'].forEach(k => { const o = S(k, {}); if (o[s.id]) { delete o[s.id]; W(k, o); } });
      location.hash = 'learn';
    }
  }
  /* text to a link and back: compressed where the browser can (z), otherwise as it is (t) */
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const pipe = (u, via) => new Response(new Blob([u]).stream().pipeThrough(via)).arrayBuffer().then(x => new Uint8Array(x));
  function encode(t) { const u = new TextEncoder().encode(t); return (window.CompressionStream ? pipe(u, new CompressionStream('deflate')).then(x => 'z' + b64(x)) : Promise.reject()).catch(() => 't' + b64(u)); }
  const decode = x => Promise.resolve().then(() => { const u = Uint8Array.from(atob(x.slice(1).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); return x[0] === 'z' ? pipe(u, new DecompressionStream('deflate')) : u; }).then(u => new TextDecoder().decode(u));
  function dAdd(x) {
    const me = at;
    decode(x).then(fromText).catch(() => null).then(s => {
      if (at !== me) return;
      if (!s || !s.n || !(s.c.length + s.z.length)) { main.innerHTML = '<div class="crumb"><a href="#learn">Learn</a></div><h1>This link is incomplete</h1><p class="lede">Ask for it again, or for the file.</p>'; return; }
      const have = own().find(o => o.n === s.n && o.c.length === s.c.length);
      main.innerHTML = `<div class="crumb"><a href="#learn">Learn</a></div><h1>${esc(s.n)}</h1><p class="lede">Someone shared this subject with you: ${plural(s.c.length, 'flashcard')} and ${plural(s.z.length, 'quiz question')}. This app has not checked it.</p>
        <div class="btns">${have ? `<a class="btn" href="${path(have.id)}">You already have it: open</a>` : '<button class="btn" data-act="add">Add to my subjects</button>'}<a class="ic" href="#learn">Not now</a></div>${s.s.map(secHTML).join('')}`;
      pictures(s.s.map(y => y[1]).filter(Boolean));
      on('click', e => { const b = e.target.closest('[data-act="add"]'); if (b) { b.disabled = true; saveOwn(s).then(id => { toast('Added'); location.replace(path(id)); }); } });
    });
  }

  /* after a quiz on the globe or in 3D that is its subject's own quiz: the subject is finished. Others return false. */
  const after = (m, pct, score, extra) => { if (!m.deck || !sub(m.deck)) return false; finish(m.deck, pct); start(m.deck); dEnd(sub(m.deck), score, extra); return true; };
  const learned = () => { const P = progress(); return CO.s.filter(s => P(s.id).done).sort((a, b) => P(a.id).at - P(b.id).at); };   // the latest last
  return {render, index, cardsDue, quizDue, due, learned, subjectOf, sub, path, after, reviewed, q: {mark: qMark, pick: qPick, rec: qRec, due: qDue, find: qFind, ROUND}};
})();
