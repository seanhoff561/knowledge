/* Guide: the tutorial. A few questions about you (or your child), then a page on how to use the app
   for the goals you picked. The text is put together here from the answers; nothing is sent anywhere.
   The answers are kept on this device only: store.js never syncs or exports 'knowledge.guide'. */
window.Guide = (function () {
  const A = () => window.KAPP || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const S = (k, d) => KStore.get(k, d), W = (k, v) => KStore.set(k, v);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }
  const get = () => S('guide', null);

  /* ---------- the questions ---------- */
  const RELS = [['christianity', 'Christianity', 'church'], ['islam', 'Islam', 'mosque'], ['hinduism', 'Hinduism', 'temple'], ['buddhism', 'Buddhism', 'temple'], ['sikhism', 'Sikhism', 'gurdwara'], ['judaism', 'Judaism', 'synagogue'], ['other', 'Another religion', 'place of worship'], ['spiritual', 'Spiritual, not religious'], ['agnostic', 'Agnostic'], ['atheist', 'Atheist'], ['', 'Prefer not to say']];
  const ECOS = [['low', 'Struggling to cover the basics'], ['tight', 'Getting by'], ['ok', 'Comfortable'], ['high', 'Well off'], ['', 'Prefer not to say']];
  const EDUS = [['pre', 'Not started school'], ['el', 'Elementary school'], ['ms', 'Middle school'], ['hs', 'High school'], ['col', 'College or trade school'], ['deg', 'Degree or higher']];
  const startOf = edu => edu === 'col' || edu === 'deg' ? 'hs' : edu;

  // id, name, subjects in Learn, text for you, text for a child ({N} is the child's name)
  const LEARN = [
    ['world', 'Countries and the world', ['geography', 'today'],
      'In <a href="#explore">Explore → Current</a>, click a country to see its facts and the countries most like it, then press <b>Compare</b> to put them side by side. Then quiz yourself on what stuck.',
      'Spin the globe in <a href="#explore">Explore → Current</a> together and let {N} pick a country. Its landmarks have photos.'],
    ['history', 'History', ['history'],
      '<a href="#universe">Explore → Universe</a> runs from before the Big Bang to the far future. Step through it for the big picture, then use the decks to fix the order in memory.',
      'Step through a few moments at a time in <a href="#universe">Explore → Universe</a>, and ask what might come next.'],
    ['science', 'Science and nature', ['life', 'earth-space', 'physical'],
      'Use the decks for the principles, then follow one topic to the next in <a href="#topics">Explore → Graph</a>.',
      'Pair each deck with the real thing: a walk, the night sky, or a simple experiment at home.'],
    ['body', 'Health and the body', ['body'],
      'Learn how the body works first, then read the <a href="#acting-index" data-cat="a-body">health actions</a>. Each one shows its evidence and how likely it is to help.',
      'Use the cards to talk about why sleep, food and washing hands matter.'],
    ['math', 'Maths', ['math'],
      'Short daily practice beats long sessions. Take the quiz first: 80% or more marks a deck as done, so you skip what you already know.',
      'Five to ten minutes a day is plenty. Ask {N} to explain an answer out loud now and then.'],
    ['read', 'Reading, writing and languages', ['language'],
      'Double-click any word in the app for its definition and a translation, and make flashcards of the ones you want to keep.',
      'The first decks read their questions aloud, so a child can play before being able to read. Keep reading books together too; cards do not replace that.'],
    ['think', 'Thinking clearly', ['thinking'],
      'Give your own percentages in <a href="#yours">Predictions → Yours</a>. <a href="#personal/mind">Beliefs & actions</a> then shows where your numbers contradict each other.',
      'Make a game of asking “how sure are you, out of 100?” and then checking together.'],
    ['society', 'Money and government', ['society'],
      'The decks explain how money and government work. <a href="#news">Current events</a> and <a href="#markets">Markets</a> show the same ideas happening now.',
      'Let {N} help plan and compare prices for something on the <a href="#personal/lists">Shopping list</a>.'],
    ['tech', 'Technology and AI', ['tech'],
      '<a href="#personal/ai">AI models</a> lists a good pick for each use, and <a href="#personal/agent">Agent</a> shows how to set one up as an assistant that asks before it acts.',
      'Sit alongside when {N} uses an AI, and check its answers together. Learning that it can be wrong is the most useful lesson.'],
    ['culture', 'Religion, ideas and the arts', ['culture'],
      'The decks cover the world’s religions, philosophy, literature and music. For each card that catches your interest, go to one real work.',
      'When a card catches {N}’s interest, find the real song, picture or story.']
  ];
  // id, name, name for a child, text for you, text for a child, habit for you, habit for a child
  const LIFE = [
    ['health', 'Get healthier', 'Healthy body and sleep',
      () => `The habits that do most are cheap: ${a('a-sleep', 'sleep 7 to 9 hours')}, ${a('a-move', 'move for 150 minutes a week')} and ${a('a-strength', 'do strength exercise twice a week')}. Start with one, tick it off in <a href="#personal/track">Tracking</a>, and set a bedtime in <a href="#personal/alarms">Alarms</a>.`,
      () => 'School-age children need more sleep than adults and about an hour of active play a day. Set a bedtime in <a href="#personal/alarms">Alarms</a> and tick off active play in <a href="#personal/track">Tracking</a>.',
      'Move for 30 minutes', 'An hour of active play'],
    ['order', 'Get organized', 'Good routines',
      () => `Put every appointment in <a href="#personal/calendar">Calendar</a>, every task in <a href="#personal/lists">Lists</a> and everything else in <a href="#personal/inbox">Inbox</a>. Then ${a('a-plan-day', 'plan each morning')} and ${a('a-review-week', 'review once a week')}. <a href="#schedule">Schedule</a> has a full example day.`,
      () => 'Children do well with the same few steps at the same times. Put school, activities and bedtime in <a href="#personal/calendar">Calendar</a>, and make a morning and an evening list in <a href="#personal/lists">Lists</a> for {N} to tick off.',
      'Plan the day', 'Morning routine done'],
    ['money', 'Improve my finances', 'Good sense with money',
      () => `Work down the order in <a href="#personal/money">Money</a> one step at a time. Begin by ${a('a-budget', 'tracking what you spend')} for a month. ${a('a-debt', 'Paying off expensive debt')} and ${a('a-emergency', 'building an emergency fund')} come before investing.`,
      () => 'If you can, give {N} a small regular amount to split between spending, saving and giving, and let small mistakes happen while they are cheap.',
      'Write down what I spent', null],
    ['calm', 'Feel calmer', 'Handling feelings',
      () => `Try ${a('a-meditate', 'ten minutes of meditation')}, ${a('a-decenter', 'treating thoughts as passing events')} and ${a('a-label', 'naming strong emotions')}. If low mood or worry lasts for weeks and gets in the way of life, ${a('a-therapy', 'get proper help')}; an app is no substitute.`,
      () => 'Name feelings out loud together, keep the hour before bed quiet, and try a minute of slow breathing. If worry or sadness lasts for weeks, talk to a doctor or the school.',
      'Meditate for 10 minutes', 'A minute of slow breathing'],
    ['people', 'Better relationships', 'Friends and kindness',
      () => `Add the people who matter in <a href="#people">People</a>; their birthdays then show up in <a href="#personal/today">Today</a>. Then ${a('a-initiate', 'reach out first')}, ${a('a-friends', 'protect time in person')} and ${a('a-presence', 'put the phone away')} when you are together.`,
      () => `Add birthdays of family and friends in <a href="#people">People</a>, and let {N} choose someone to call or invite each week. ${a('a-kind', 'Kindness')} and ${a('a-listen', 'listening')} are mostly learned by watching you.`,
      'Contact a friend or relative', 'Did something kind'],
    ['career', 'Do better at work or study', 'Do well at school',
      () => `${a('a-focus', 'Work in focused blocks')} and put them in <a href="#personal/calendar">Calendar</a>, ${a('a-learn', 'learn by testing yourself')}, and ${a('a-network', 'get to know people in your field')} before you need them. Turn your course or work notes into cards in <a href="#learn/make">Make your own</a>. <a href="#learn/study">How to study</a> has a timer, music without words and places to go.`,
      () => `A few minutes of flashcards on most days beats a long session before a test (${a('a-learn', 'why')}). Turn schoolwork into cards in <a href="#learn/make">Make your own</a>. <a href="#learn/study">How to study</a> has the rest: a fixed time, a quiet place and the phone away.`,
      'One focused hour', 'Ten minutes of Learn'],
    ['screen', 'Less time on screens', 'Less time on screens',
      () => `${a('a-notif', 'Turn off most notifications')}, ${a('a-phone-bed', 'keep the phone out of the bedroom')} and ${a('a-environment', 'put temptations out of reach')}. <a href="#personal/auto">Automations</a> has the exact phone settings.`,
      () => 'Agree on when and where screens are used, and follow the same rules yourself. This app counts too: ten or fifteen minutes is enough.',
      'No phone in bed', 'Screens off an hour before bed'],
    ['help', 'Help other people', 'Helping others',
      g => `${a('a-volunteer', 'Give some regular time')}, even an hour a month, and put it in <a href="#personal/calendar">Calendar</a>. ${g.eco === 'low' || g.eco === 'tight' ? 'Time counts as much as money, so there is no need to give what you cannot spare.' : `If you give money, ${a('a-effective', 'choose charities with strong evidence')}; the difference between them is large.`}`,
      () => 'Pick one small, regular thing, such as helping a neighbor or sorting toys to give away, and let {N} choose it.',
      'Helped someone', 'Helped someone']
  ];
  function a(id, text) { const b = (A().B || {})[id]; return b ? `<a href="#${id}" title="${esc(b.t)}">${text}</a>` : text; }
  const claim = id => { const K = A(), b = (K.B || {})[id]; return b ? `<a href="#${id}">${esc(b.t.replace(/\.$/, ''))}</a> (${K.fmt ? K.fmt(b.p) : b.p + '%'})` : ''; };

  /* ---------- countries ---------- */
  let CS = null, csP = null;
  const countries = () => csP || (csP = fetch('data/countries.json').then(r => r.json()).then(j => (CS = j.c)).catch(() => { csP = null; return (CS = {}); }));
  const NICK = {usa: 'USA', us: 'USA', 'u.s.': 'USA', america: 'USA', 'united states of america': 'USA', uk: 'GBR', britain: 'GBR', 'great britain': 'GBR', england: 'GBR', scotland: 'GBR', wales: 'GBR', china: 'CHN', bahamas: 'BHS', gambia: 'GMB', uae: 'ARE', holland: 'NLD', netherlands: 'NLD', 'the netherlands': 'NLD', czechia: 'CZE', 'türkiye': 'TUR', "côte d'ivoire": 'CIV', swaziland: 'SWZ', burma: 'MMR', macedonia: 'MKD', 'east timor': 'TLS', 'the united states': 'USA', 'the uk': 'GBR', 'the philippines': 'PHL'};
  const findC = t => { const k = t.trim().toLowerCase(); if (!k || !CS) return ''; if (NICK[k] && CS[NICK[k]]) return NICK[k]; return Object.keys(CS).find(i => CS[i].n.toLowerCase() === k) || ''; };
  // income level of a country, from income per person (the few without a figure are listed)
  const tier = iso => { const g = iso && CS && CS[iso] && CS[iso].gni; if (g) return g >= 35000 ? 'rich' : g >= 9000 ? 'mid' : 'poor'; return ['TWN', 'PRI', 'GRL', 'NCL', 'FLK'].includes(iso) ? 'rich' : ['PRK', 'ESH'].includes(iso) ? 'poor' : iso === 'XKS' ? 'mid' : ''; };

  /* ---------- the pop-up ---------- */
  function open() {
    if (!window.KStore || document.querySelector('.gdq')) return;
    const old = document.querySelector('.wel'); if (old) old.remove();
    countries().then(() => { const l = d.querySelector('#gdcl'); if (l) l.innerHTML = opts(); });
    const g = Object.assign({who: 'me', name: '', country: '', iso: '', rel: '', eco: '', edu: '', learn: [], life: []}, get() || {});
    if (!g.name && g.who === 'me') g.name = S('profile', {}).name || '';
    if (!g.country) g.country = S('profile', {}).country || '';
    let step = 0;
    const opts = () => Object.values(CS || {}).map(c => c.n).sort().map(n => `<option value="${esc(n)}">`).join('');
    const d = document.createElement('div'); d.className = 'alarm-pop wel gdq';
    const chips = (key, xs) => `<div class="chips" role="group">${xs.map(([k, n]) => `<button type="button" class="chip${(Array.isArray(g[key]) ? g[key].includes(k) : g[key] === k) ? ' on' : ''}" aria-pressed="${Array.isArray(g[key]) ? g[key].includes(k) : g[key] === k}" data-k="${key}" data-v="${k}">${n}</button>`).join('')}</div>`;
    const kid = () => g.who === 'child';
    const STEPS = [
      () => `<h3>Who is this for?</h3>${chips('who', [['me', 'Me'], ['child', 'My child']])}
        <h3><label for="gdn">${kid() ? 'Your child’s first name' : 'Your name'}</label></h3><input class="in" id="gdn" autocomplete="off" maxlength="40" value="${esc(g.name)}" placeholder="Optional">
        <h3><label for="gdc">Country</label></h3><input class="in" id="gdc" list="gdcl" autocomplete="off" maxlength="60" value="${esc(g.country)}" placeholder="Optional; start typing"><datalist id="gdcl">${opts()}</datalist>`,
      () => `<h3>${kid() ? 'Your child’s education level' : 'Education level'}</h3><p class="note">In now, or the highest reached.</p>${chips('edu', kid() ? EDUS.slice(0, 5) : EDUS)}
        <h3>${kid() ? 'Your family’s religion' : 'Religion'}</h3>${chips('rel', RELS)}
        <h3>${kid() ? 'Your family’s economic situation' : 'Economic situation'}</h3>${chips('eco', ECOS)}`,
      () => `<h3>${kid() ? 'What should your child learn most?' : 'What do you most want to learn?'}</h3><p class="note">Pick two.</p>${chips('learn', LEARN)}`,
      () => `<h3>${kid() ? 'What matters most in your child’s daily life?' : 'What do you most want to change in your life?'}</h3><p class="note">Pick two.</p>${chips('life', LIFE.map(x => [x[0], kid() ? x[2] : x[1]]))}`
    ];
    const ready = () => step === 1 ? !!g.edu : step === 2 ? g.learn.length === 2 : step === 3 ? g.life.length === 2 : true;
    const draw = () => {
      d.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-label="Tutorial">
        <div class="gdh"><span class="note">Tutorial · ${step + 1} of ${STEPS.length}</span><button class="x-btn" data-g="close" aria-label="Close">×</button></div>
        <div class="lbar"><i style="width:${(step + 1) / STEPS.length * 100}%"></i></div>
        ${STEPS[step]()}
        <div class="btns"><button class="btn" data-g="next"${ready() ? '' : ' disabled'}>${step < STEPS.length - 1 ? 'Next' : kid() ? 'Show the guide' : 'Show my guide'}</button>${step ? '<button class="btn g" data-g="back">Back</button>' : ''}</div>
        <p class="note gdp">Your answers stay on this device. They are never uploaded, synced or put in a backup.</p></div>`;
    };
    const keep = () => { const n = d.querySelector('#gdn'), c = d.querySelector('#gdc'); if (n) g.name = n.value.trim(); if (c) { g.country = c.value.trim(); g.iso = findC(g.country); } };
    const shut = () => { W('welcomed', Date.now()); d.remove(); removeEventListener('keydown', key); };
    const key = e => { if (e.key === 'Escape') shut(); if (e.key === 'Enter' && e.target.tagName === 'INPUT' && d.contains(e.target)) { e.preventDefault(); next(); } };
    const next = () => {
      keep(); if (!ready()) return;
      if (step < STEPS.length - 1) { step++; return draw(); }
      countries().then(() => {
        if (g.country) g.iso = findC(g.country);
        g.at = Date.now(); delete g.applied; W('guide', g);
        if (!kid()) { const P = S('profile', {}); let ch = false; if (g.name && !P.name) { P.name = g.name; ch = true; } if (g.country && !P.country) { P.country = g.country; ch = true; } if (ch) W('profile', P); }
        shut();
        if (location.hash === '#personal/guide') Personal.render(document.getElementById('v-personal'), 'guide', true); else location.hash = 'personal/guide';
      });
    };
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-g]'), c = e.target.closest('[data-k]');
      if (b) { if (b.dataset.g === 'close') shut(); if (b.dataset.g === 'next') next(); if (b.dataset.g === 'back') { step--; draw(); } return; }
      if (!c) return;
      keep();
      const k = c.dataset.k, v = c.dataset.v;
      if (Array.isArray(g[k])) {
        if (g[k].includes(v)) g[k] = g[k].filter(x => x !== v);
        else if (g[k].length >= 2) return toast('Two are picked. Unpick one first.');
        else g[k] = g[k].concat(v);
      } else {
        if (k === 'who' && g.who !== v) { g.name = v === 'me' ? S('profile', {}).name || '' : ''; g.edu = ''; }
        g[k] = v;
      }
      const top = d.querySelector('.card').scrollTop; draw(); d.querySelector('.card').scrollTop = top;
      const f = d.querySelector(`[data-k="${k}"][data-v="${v}"]`); if (f) f.focus({preventScroll: true});
    });
    addEventListener('keydown', key);
    draw(); document.body.appendChild(d);
  }

  /* ---------- the page ---------- */
  const deckLink = d => `<a href="#learn/deck/${encodeURIComponent(d.id)}">${esc(d.n)}</a>`;
  const list = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  /* The first decks to take for a goal: from the person's level up, or the hardest there are if the subject stops below it. */
  function decksFor(I, areas, start) {
    const O = I.stages.map(s => s.id), from = O.indexOf(start), lv = d => O.indexOf(d.st);
    const all = I.decks.filter(d => areas.includes(d.area)).sort((x, y) => lv(x) - lv(y) || (y.id === 'geo-regions') - (x.id === 'geo-regions') || areas.indexOf(x.area) - areas.indexOf(y.area));
    const up = all.filter(d => lv(d) >= from);
    const ds = up.length ? up : all.filter(d => lv(d) === Math.max(...all.map(lv)));
    // one from each subject first, so a goal that covers several is not filled by the first
    const lo = ds.filter(d => lv(d) === lv(ds[0])), pick = [];
    areas.forEach(x => { const d = lo.find(y => y.area === x); if (d) pick.push(d); });
    ds.forEach(d => { if (pick.length < 3 && !pick.includes(d)) pick.push(d); });
    return {ds: pick.slice(0, 3), later: ds.length && lv(ds[0]) > from ? I.stages[lv(ds[0])].n : ''};
  }
  function places(g) {
    const t = tier(g.iso), kid = g.who === 'child';
    let ids = !t ? [] : g.eco === 'low' ? (t === 'rich' ? ['rich-struggling'] : t === 'mid' ? ['urban-poor'] : ['rural-poverty', 'urban-poor'])
      : g.eco === 'tight' ? [t === 'rich' ? 'rich-struggling' : 'middle-income'] : g.eco === 'ok' ? [t === 'rich' ? 'comfortable' : 'middle-income'] : g.eco === 'high' ? ['comfortable'] : [];
    if (kid) ids = ['young'].concat(g.eco === 'low' ? ids : []);
    return ids.map(id => ((A().D || {}).places || []).find(p => p.id === id)).filter(Boolean).map(p => `<a href="#places" data-scroll="pl-${p.id}">${esc(p.n)}</a>`);
  }
  function text(g, I) {
    const kid = g.who === 'child', N = esc(g.name || 'your child'), start = startOf(g.edu), st = I.stages.find(s => s.id === start) || {n: ''};
    const fill = s => s.replace(/\{N\}/g, N), c = CS && CS[g.iso], cn = esc(c ? c.n.replace(/^People's Republic of /, '').replace(/^The /, 'the ').replace(/^(?=United |Netherlands|Philippines|Dominican Rep|Central African|Democratic Rep|Republic of|Solomon|Falkland|French Southern|Kingdom of|Czech Rep)/, 'the ') : g.country);
    const L = g.learn.map(id => LEARN.find(x => x[0] === id)).filter(Boolean), F = g.life.map(id => LIFE.find(x => x[0] === id)).filter(Boolean);
    const low = s => s.charAt(0).toLowerCase() + s.slice(1), fit = L.map(x => decksFor(I, x[2], start)).find(k => k.ds.length && !k.later), first = fit ? fit.ds[0] : I.decks.find(d => d.id === (start === 'pre' ? 'read-letters' : '')) || I.decks.find(d => d.st === start);
    const out = [];
    out.push(`<h1>${kid ? (g.name ? N + '’s guide' : 'Your child’s guide') : g.name ? 'Your guide, ' + esc(g.name.split(' ')[0]) : 'Your guide'}</h1>
      <p class="lede">${kid ? `How to use this app with ${N}` : 'How to get the most from this app'}, based on your goals: ${L.map(x => low(x[1])).concat(F.map(x => low(kid ? x[2] : x[1]))).join('; ')}. You do not need the rest of it yet.</p>`);

    out.push(`<h2>Start today</h2><ol>
      <li>${first ? `Take one quiz${kid ? ' together' : ''}: ${deckLink(first)}. It shows what ${kid ? N + ' already knows' : 'you already know'}, and the questions come back on their own before ${kid ? N + ' forgets' : 'you forget'} them.` : 'Open <a href="#learn">Learn</a> and take one quiz.'}</li>
      <li>${F.some(x => x[kid ? 6 : 5]) ? `Add one habit in <a href="#personal/track">Tracking</a>: “${esc(F.map(x => x[kid ? 6 : 5]).find(Boolean))}”. One is easier to keep than five.` : 'Put one fixed time for this in <a href="#personal/calendar">Calendar</a>.'}</li>
      <li>${c ? `<a href="#explore" data-iso="${esc(g.iso)}">Open ${cn} on the globe</a> to see its leaders, figures, cities, landmarks and news.` : 'Open <a href="#explore">the globe</a> and click a country you know well.'}</li></ol>`);

    out.push(`<h2>What ${kid ? N + ' will' : 'you want to'} learn</h2><p>${kid ? 'The' : 'Your'} route in <a href="#learn/route">Learn</a> should start at the <b>${esc(st.n)}</b> stage${g.edu === 'col' || g.edu === 'deg' ? ', the highest level here. Use it to find gaps quickly, then go further with <a href="#learn/make">your own cards</a>' : ''}.</p>`);
    L.forEach(x => { const k = decksFor(I, x[2], start); out.push(`<p><b>${x[1]}.</b> ${fill(kid ? x[4] : x[3])}${k.ds.length ? ` ${k.later ? `The decks for this begin at ${esc(k.later.toLowerCase())} level, so they come later: ` : 'Good decks to begin with: '}${k.ds.map(deckLink).join('; ')}.` : ''}</p>`); });

    out.push(`<h2>${kid ? 'Daily life' : 'How you want to live'}</h2>`);
    F.forEach(x => out.push(`<p><b>${kid ? x[2] : x[1]}.</b> ${fill((kid ? x[4] : x[3])(g))}</p>`));

    const P = places(g), path = P.length ? `The step-by-step path${P.length > 1 ? 's' : ''} closest to ${kid ? 'this' : 'your situation'}: ${list(P)}.` : `<a href="#places">Places</a> has step-by-step paths from ${((A().D || {}).places || []).length || 14} starting situations.`;
    const eco = kid ? {
      low: `Everything here is free, and ${a('a-p-school', 'staying in school')} is one of the best investments a family can make.`,
      tight: 'What helps most at this age costs little: sleep, play, reading together and school. Nothing here needs to be bought.',
      ok: 'What helps most at this age costs little: sleep, play, reading together and school. Your time matters more than anything you could buy.',
      high: 'What helps most at this age costs little: sleep, play, reading together and school. Your time matters more than anything you could buy.'
    } : {
      low: `Everything here is free. In <a href="#personal/money">Money</a>, only the first steps matter for now: knowing where it goes and a small buffer. ${tier(g.iso) === 'poor' ? `${a('a-p-aid', 'Use every aid program and community support')} you can.` : `If debt is the problem, ${a('a-p-debttrap', 'this is the way out')}.`} Skip Markets.`,
      tight: 'In <a href="#personal/money">Money</a>, aim first for a small buffer and for clearing any expensive debt, then let <a href="#personal/auto">Automations</a> keep both going.',
      ok: `${a('a-p-comfort', 'Your biggest levers')} are now probably health, relationships and skills rather than more money. Check that the steps in <a href="#personal/money">Money</a> are done, and <a href="#personal/auto">automate</a> them.`,
      high: `${a('a-p-comfort', 'Your biggest levers')} are now health, relationships and how much you help others. Check the last steps in <a href="#personal/money">Money</a>, such as insurance and ${a('a-will', 'a will')}.`
    };
    out.push(`<h2>${kid ? 'Your family’s situation' : 'Your situation'}</h2><p>${g.eco ? eco[g.eco] + ' ' : ''}${path}${c && c.lang && c.lang.length && !c.lang.includes('English') ? ' If English is not your first language, double-click any word to translate it; the language you choose is remembered.' : ''}</p>`);

    const r = RELS.find(x => x[0] === g.rel), God = '<a href="#index" data-cat="religion">God, religion & meaning</a>', deck = I.decks.find(d => d.id === 'religions'), rd = deck ? deckLink(deck) : 'religions';
    if (g.rel) {
      let t;
      if (kid) t = `${r[2] ? `Put ${r[2] === 'place of worship' ? 'services' : r[2] + ' visits'} and holy days in <a href="#personal/calendar">Calendar</a>. ` : ''}The ${rd} deck describes each tradition neutrally, which helps in understanding friends and neighbors. The Predictions on ${God} are written for adults and give percentages that many families disagree with, so read them yourself first.`;
      else if (r[2]) t = `Put services and holy days in <a href="#personal/calendar">Calendar</a>. Your ${r[2]} is also a ${a('a-community', 'community')}, which matters: ${claim('g-attend')}. The Predictions on ${God} are this site’s estimates from public evidence, not a verdict on your faith, and many will differ from yours. Give your own in <a href="#yours">Yours</a>.`;
      else if (g.rel === 'atheist') t = `This site’s numbers on ${God} often lean your way, so use them to test yourself: ${a('a-steelman', 'state the other side’s case')} well enough that a believer would accept it. One finding worth using is this: ${claim('g-attend')}. If you have no congregation, find another ${a('a-community', 'community')}.`;
      else if (g.rel === 'agnostic') t = `Not knowing can still be a number. Go through ${God} and give each claim your own percentage in <a href="#yours">Yours</a>; you may find you are surer about some than you thought. The ${rd} deck covers what each tradition teaches.`;
      else t = `The ${rd} deck covers what each tradition teaches, and ${a('a-meditate', 'meditation')} is the practice here with the most evidence behind it. Give your own percentages for ${God} in <a href="#yours">Yours</a>, and see which of your beliefs depend on each other.`;
      out.push(`<h2>${r[2] && !kid ? 'Your faith' : 'Belief'}</h2><p>${t}</p>`);
    }

    out.push(`<h2>A rhythm that works</h2><ul>${kid ? `
      <li><b>Most days, ten minutes:</b> the <a href="#learn/due">quiz questions</a> and <a href="#learn/review">flashcards</a> that are due, then one new quiz${start === 'pre' || start === 'el' ? ', sitting together' : ''}. Stop while it is still fun.</li>
      <li><b>Once a week:</b> explore a country or a moment in time together, and look at the habit in <a href="#personal/track">Tracking</a>.</li>
      <li><b>Leave for later:</b> Predictions, betting markets and Markets are made for adults.</li>` : `
      <li><b>Every day, ten minutes:</b> open <a href="#personal/today">Today</a>, then do the <a href="#learn/due">quiz questions</a> and <a href="#learn/review">flashcards</a> that are due.</li>
      <li><b>Every week, half an hour:</b> empty the <a href="#personal/inbox">Inbox</a>, plan the week in <a href="#personal/calendar">Calendar</a>, and take one suggestion from <a href="#personal/recs">Next steps</a>.</li>
      <li><b>Every month:</b> read <a href="#news">Current events</a>, and change any of your numbers the news should change.</li>`}</ul>`);
    return out.join('');
  }

  /* Learn starts at the right level with the chosen subjects first, and the habits are added to Tracking. */
  function apply(g) {
    const start = startOf(g.edu), kid = g.who === 'child';
    W('learnSet', {start, basics: start === 'pre' || start === 'el', likes: [...new Set(LEARN.filter(x => g.learn.includes(x[0])).flatMap(x => x[2]))].filter(x => x !== 'today')});
    const T = S('track', []);
    LIFE.filter(x => g.life.includes(x[0])).map(x => x[kid ? 6 : 5]).filter(Boolean).forEach(n => { if (!T.some(t => t.n === n)) T.push({id: uid(), n, kind: 'habit', unit: '', goal: '', log: {}}); });
    W('track', T); g.applied = Date.now(); W('guide', g);
  }

  function page(main) {
    const g = get();
    if (!g) {
      main.innerHTML = `<h1>Your guide</h1><p class="lede">Answer a few questions about yourself or your child, and get a page on how to use this app for your goals.</p><div class="btns"><button class="btn" data-act="redo">Take the tutorial</button></div>`;
      main.onclick = e => { if (e.target.closest('[data-act="redo"]')) open(); };
      return;
    }
    main.innerHTML = '<div class="loading">Loading…</div>';
    const here = document.createElement('div'); here.className = 'gd';
    Promise.all([Learn.index(), countries()]).then(([I]) => {
      if (!main.isConnected || !main.querySelector('.loading')) return;
      const habits = LIFE.filter(x => g.life.includes(x[0])).map(x => x[g.who === 'child' ? 6 : 5]).filter(Boolean);
      here.innerHTML = (I.decks.length ? text(g, I) : '<h1>Your guide</h1><p>The guide could not load. Check your connection and open this page again.</p>') + `
        <div class="card gda">${g.applied ? '<b>Set up.</b> <span class="note">Your <a href="#learn/route">Learn route</a> and <a href="#personal/track">habits</a> are ready.</span>' : `<b>Set this up for me</b><p class="note">Starts Learn at the right level with these subjects first${habits.length ? `, and adds ${list(habits.map(h => '“' + esc(h) + '”'))} to Tracking` : ''}.${S('learnSet', null) ? ' This replaces your current Learn settings.' : ''}</p><button class="btn" data-act="apply">Set it up</button>`}</div>
        <div class="btns"><button class="btn g" data-act="redo">Change my answers</button><button class="btn g" data-act="forget">Delete my answers</button></div>
        <p class="note">This page is always in Personal → Your guide. Your answers are kept on this device only.</p>`;
      main.innerHTML = ''; main.appendChild(here);
    });
    main.onclick = e => {
      const i = e.target.closest('[data-iso]'); if (i) { const iso = i.dataset.iso; addEventListener('hashchange', () => setTimeout(() => window.Current && Current.select(iso), 60), {once: true}); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'redo') open();
      if (b.dataset.act === 'apply') { apply(g); toast('Set up'); page(main); }
      if (b.dataset.act === 'forget' && confirm('Delete your tutorial answers and this guide?')) { KStore.del('guide'); page(main); }
    };
  }

  return {open, page, has: () => !!get()};
})();
