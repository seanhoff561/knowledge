/* Personal: your own organised life, in one place, saved through KStore (this device, and your
   account if you sign in). General: Today, Lists, Tracking, Contacts (people.js), Beliefs & actions,
   Next steps. Guides: Studying (study.js), security, money, what to get, automations, AI models, agent. */
window.Personal = (function () {
  const A = () => window.KAPP || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const S = (k, d) => KStore.get(k, d), W = (k, v) => KStore.set(k, v);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const pad = n => String(n).padStart(2, '0');
  const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ds(new Date());
  const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ds(d); };
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }

  const TABS = [
    ['General', [['today', 'Today'], ['lists', 'Lists'], ['track', 'Tracking'], ['contacts', 'Contacts'], ['mind', 'Beliefs & actions'], ['recs', 'Next steps']]],
    ['Guides', [['study', 'Studying'], ['security', 'Passwords & security'], ['money', 'Money'], ['buy', 'What to get'], ['auto', 'Automations'], ['ai', 'AI models'], ['agent', 'Agent']]],
    ['You', [['account', 'Account & app'], ['author', 'About the author']]]
  ];
  let el = null, main = null, tab = 'today', rest = '', listSel = null;
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });

  /* ---------- data ---------- */
  const lists = () => { let L = S('lists', null); if (!L) { L = [{id: 'todo', n: 'To-do', items: []}, {id: 'shop', n: 'Shopping', items: []}]; W('lists', L); } return L; };
  function counts() {
    const K = A();
    return {
      recs: recs().length || '',
      lists: lists().reduce((n, l) => n + l.items.filter(i => !i.done).length, 0) || '',
      contacts: (S('people', {}).added || []).length || '',
      mind: K.inconsistencies ? K.inconsistencies().length || '' : ''
    };
  }

  /* ---------- shell ---------- */
  function render(target, sub, force) {
    el = target;
    let t = (sub || 'today').split('/')[0]; if (t === 'support') t = 'author';
    if (t === 'cards') { location.replace('#learn/review'); return; }
    const known = TABS.some(g => g[1].some(x => x[0] === t));
    const nt = known ? t : 'today', r = (sub || '').split('/').slice(1).join('/');
    if (el.dataset.tab === nt && rest === r && main && el.contains(main)) {
      if (!force) { if (nt === 'recs' || nt === 'mind') draw(); else renderNav(); return; }   // these two follow the numbers given in Predictions
      if (nt === 'study' || main.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;      // something was saved: do not take the page away while you type
    }
    tab = nt; rest = r; el.dataset.tab = nt;
    el.innerHTML = `<div class="ps"><nav class="ptabs" id="ptabs"></nav><div class="pmain" id="pmain"></div></div>`;
    main = el.querySelector('#pmain');
    renderNav(); draw();
    window.scrollTo(0, 0);
  }
  function renderNav() {
    const c = counts(), n = el.querySelector('#ptabs'); if (!n) return;
    n.innerHTML = TABS.map(([g, xs]) => `<div class="grp">${g}</div>` + xs.map(([k, l]) => `<a href="#personal/${k}" class="${tab === k ? 'on' : ''}">${l}${c[k] ? `<span class="c${k === 'mind' ? ' hot' : ''}">${c[k]}</span>` : ''}</a>`).join('')).join('');
    if (innerWidth <= 860) { const on = n.querySelector('.on'); if (on) on.scrollIntoView({block: 'nearest', inline: 'center'}); }
  }
  function draw() {
    main.onclick = main.oninput = main.onchange = main.onkeydown = null;
    ({today: dToday, recs: dRecs, lists: dLists, track: dTrack, contacts: () => People.contacts(main, rest), mind: dMind, study: () => Study.render(main), money: dMoney, ai: dAI, auto: dAuto, security: dSec, account: dAccount, agent: dAgent, buy: dBuy, author: dSupport}[tab])();
    renderNav();
  }
  const on = (type, f) => { main['on' + type] = f; };   // one handler per event type for the tab on screen
  const act = (e, name) => { const b = e.target.closest('[data-act]'); return b && b.dataset.act === name ? b : null; };

  /* ---------- Today ---------- */
  function dToday() {
    const P = S('profile', {}), now = new Date(), h = now.getHours();
    const greet = (h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (P.name ? ', ' + esc(P.name.split(' ')[0]) : '');
    const pins = lists().filter(l => l.pin), n = window.Learn ? Learn.due() : 0;
    main.innerHTML = `<h1>${greet}</h1><p class="lede">${now.toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}</p>
      <div class="dash">
        <div class="card"><h3>Due in Learn <a href="#learn">Learn</a></h3>${n ? `<div class="li lnext"><span class="t"><b>${n}</b> to review</span><a class="btn" href="#learn/review">Review</a></div>` : '<div class="empty">Nothing due.</div>'}</div>
        ${pins.map(l => { const open = l.items.filter(i => !i.done); return `<div class="card"><h3>${esc(l.n)} <a href="#personal/lists" data-l="${esc(l.id)}">Open</a></h3>${open.slice(0, 10).map(i => `<label class="li"><input type="checkbox" data-act="tick" data-l="${esc(l.id)}" data-id="${i.id}"><span class="t">${esc(i.t)}</span></label>`).join('') || '<div class="empty">Nothing left.</div>'}${open.length > 10 ? `<p class="note" style="margin:8px 0 0">And ${open.length - 10} more.</p>` : ''}</div>`; }).join('')}
      </div>
      ${pins.length ? '' : '<p class="note" style="margin-top:12px">To see a list here, open it in <a class="lk" href="#personal/lists">Lists</a> and press Pin to Today.</p>'}
      <div id="tnews"></div><div id="tsky" class="sky"></div>`;
    if (window.Sky) Sky.mount(main.querySelector('#tsky'));      // the Sun, the Earth's orbit and the Moon (sky.js)
    on('click', e => { const a = e.target.closest('a[data-l]'); if (a) listSel = a.dataset.l; });
    on('change', e => { const t = act(e, 'tick'); if (t) { const L2 = lists(), l = L2.find(x => x.id === t.dataset.l), i = l.items.find(x => x.id === t.dataset.id); i.done = t.checked; i.doneAt = Date.now(); W('lists', L2); setTimeout(() => { if (tab === 'today') draw(); }, 250); } });
    todayNews();
    if (window.Learn) Learn.index().then(() => { if (tab === 'today' && main.isConnected && Learn.due() !== n) draw(); });
  }
  /* the bottom of Today: the newest daily briefing (data/news/days, prompts/daily-update.md) and how the markets moved in a day */
  function todayNews() {
    const box = main.querySelector('#tnews'), K = A();
    Promise.all([News.load(), Markets.load()]).then(() => {
      if (!box.isConnected) return;
      const D = News.latestDay(), to = D && `#news/${D.date.slice(0, 7)}/${D.date}`;
      box.innerHTML = `${D ? `<h2>Daily briefing · ${News.dlabel(D.date)}</h2>
        <p class="tx" style="margin:0 0 6px">${esc(D.headline)}</p>
        ${D.stories.map(s => `<a class="li tns" href="${to}"><b style="color:${K.pc ? K.pc(s.p) : ''}" title="How likely it is to be true">${K.fmt ? K.fmt(s.p) : s.p + '%'}</b><span class="t">${esc(s.t)}</span></a>`).join('')}
        <p class="note" style="margin:8px 0 0">${D.date < addDays(today(), -1) ? 'There is no newer briefing yet. ' : ''}<a class="lk" href="${to}">Details and earlier days</a></p>` : ''}
        ${Markets.data() ? `<h2>Markets · past day</h2><div class="cmk tmk">${Markets.mini('d')}</div>` : ''}`;
    });
  }

  /* ---------- Lists ---------- */
  function dLists() {
    const L = lists(); if (!listSel || !L.find(l => l.id === listSel)) listSel = L[0].id;
    const l = L.find(x => x.id === listSel), open = l.items.filter(i => !i.done), done = l.items.filter(i => i.done);
    main.innerHTML = `<h1>Lists</h1>
      <div class="tb" style="margin-top:0"><div class="chips">${L.map(x => `<button class="chip${x.id === listSel ? ' on' : ''}" data-act="lsel" data-id="${x.id}">${esc(x.n)}<span class="c">${x.items.filter(i => !i.done).length}</span></button>`).join('')}<button class="chip" data-act="lnew">+ New list</button></div></div>
      <div class="qa"><input class="in" id="li" placeholder="Add to ${esc(l.n)}…" autocomplete="off"><button class="btn" data-act="ladd">Add</button></div>
      ${open.map(i => item(i)).join('') || '<div class="empty">Nothing here yet.</div>'}
      ${done.length ? `<h2>Done · ${done.length}</h2>${done.map(i => item(i)).join('')}` : ''}
      <div class="btns"><button class="ic${l.pin ? ' on' : ''}" data-act="lpin">${l.pin ? 'Pinned to Today' : 'Pin to Today'}</button>${done.length ? '<button class="ic" data-act="lclear">Clear done</button>' : ''}<button class="ic" data-act="lcopy">Copy the list</button><button class="ic" data-act="lren">Rename</button>${L.length > 1 ? '<button class="ic" data-act="ldel">Delete this list</button>' : ''}</div>`;
    const inp = main.querySelector('#li');
    const add = () => { const t = inp.value.trim(); if (!t) return; const L2 = lists(); L2.find(x => x.id === listSel).items.unshift({id: uid(), t, done: false, at: Date.now()}); W('lists', L2); draw(); main.querySelector('#li').focus(); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act, L2 = lists(), cur = L2.find(x => x.id === listSel);
      if (a === 'lsel') { listSel = b.dataset.id; draw(); }
      if (a === 'ladd') add();
      if (a === 'lnew') { const n = prompt('Name of the new list'); if (n && n.trim()) { const id = uid(); L2.push({id, n: n.trim(), items: []}); W('lists', L2); listSel = id; draw(); } }
      if (a === 'lren') { const n = prompt('New name', cur.n); if (n && n.trim()) { cur.n = n.trim(); W('lists', L2); draw(); } }
      if (a === 'ldel') { if (confirm(`Delete the list "${cur.n}" and everything on it?`)) { W('lists', L2.filter(x => x.id !== listSel)); listSel = null; draw(); } }
      if (a === 'lpin') { if (cur.pin) delete cur.pin; else cur.pin = 1; W('lists', L2); draw(); }
      if (a === 'lclear') { cur.items = cur.items.filter(i => !i.done); W('lists', L2); draw(); }
      if (a === 'lcopy') { const t = cur.n + '\n' + cur.items.filter(i => !i.done).map(i => '- ' + i.t).join('\n'); navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast('Copied'), () => {}); }
      if (a === 'idel') { cur.items = cur.items.filter(i => i.id !== b.dataset.id); W('lists', L2); draw(); }
    });
    on('change', e => { const b = act(e, 'itick'); if (b) { const L2 = lists(), i = L2.find(x => x.id === listSel).items.find(x => x.id === b.dataset.id); i.done = b.checked; i.doneAt = Date.now(); W('lists', L2); setTimeout(draw, 200); } });
  }
  const item = i => `<div class="li${i.done ? ' done' : ''}"><input type="checkbox" data-act="itick" data-id="${i.id}"${i.done ? ' checked' : ''} aria-label="Done"><span class="t">${esc(i.t)}</span><button class="x-btn" data-act="idel" data-id="${i.id}" aria-label="Delete">×</button></div>`;

  /* ---------- Tracking ---------- */
  function streak(t) { let n = 0, d = today(); if (!(t.log || {})[d]) d = addDays(d, -1); while ((t.log || {})[d]) { n++; d = addDays(d, -1); } return n; }
  function spark(t) {
    const days = []; for (let i = 29; i >= 0; i--) days.push(addDays(today(), -i));
    const w = 160, h = 34;
    if (t.kind === 'habit') return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-label="Last 30 days">${days.map((d, i) => `<rect x="${i * (w / 30)}" y="${h / 2 - 6}" width="${w / 30 - 1.2}" height="12" rx="1.5" fill="${(t.log || {})[d] ? '#7cc99a' : '#2a2a2a'}"/>`).join('')}</svg>`;
    const v = days.map(d => (t.log || {})[d]).map(x => x == null ? null : +x), vs = v.filter(x => x != null);
    if (!vs.length) return `<svg class="spark" width="${w}" height="${h}"></svg>`;
    const lo = Math.min(...vs, t.goal != null && t.goal !== '' ? +t.goal : Infinity), hi = Math.max(...vs, t.goal != null && t.goal !== '' ? +t.goal : -Infinity), sc = x => h - 3 - (hi === lo ? 0.5 : (x - lo) / (hi - lo)) * (h - 6);
    let path = '', pen = false; v.forEach((x, i) => { if (x == null) { pen = false; return; } path += (pen ? 'L' : 'M') + (i * w / 29).toFixed(1) + ',' + sc(x).toFixed(1); pen = true; });
    return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${t.goal !== '' && t.goal != null ? `<line x1="0" x2="${w}" y1="${sc(+t.goal)}" y2="${sc(+t.goal)}" stroke="#5e4a26" stroke-dasharray="3 3"/>` : ''}<path d="${path}" fill="none" stroke="#5aaae8" stroke-width="1.6"/>${v.map((x, i) => x == null ? '' : `<circle cx="${i * w / 29}" cy="${sc(x)}" r="1.8" fill="#5aaae8"/>`).join('')}</svg>`;
  }
  function dTrack() {
    const T = S('track', []);
    main.innerHTML = `<h1>Tracking</h1>
      ${T.map(t => `<div class="trk"><div><b style="font-weight:500">${esc(t.n)}</b><div class="note">${t.kind === 'habit' ? streak(t) + ' day streak · ' + Object.keys(t.log || {}).length + ' days in all' : 'Last: ' + (lastVal(t) ?? '—') + ' ' + esc(t.unit || '') + (t.goal !== '' && t.goal != null ? ' · goal ' + esc(t.goal) : '')} <button class="x-btn" data-act="tdel" data-id="${t.id}" aria-label="Delete">×</button></div></div>
        <div>${t.kind === 'habit' ? `<label class="li" style="border:0;padding:0"><input type="checkbox" data-act="th" data-id="${t.id}"${(t.log || {})[today()] ? ' checked' : ''}><span class="t">Done today</span></label>` : `<input class="in" type="number" step="any" data-act="tv" data-id="${t.id}" value="${(t.log || {})[today()] ?? ''}" placeholder="Today" style="width:110px">`}</div>
        ${spark(t)}</div>`).join('') || '<div class="empty">Nothing tracked yet.</div>'}
      <h2>Track something new</h2>
      <div class="card"><div class="pform">
        <div><label>Name</label><input class="in" id="tn" placeholder="Exercise, sleep, reading…"></div>
        <div><label>Kind</label><select class="sel" id="tk" style="width:100%"><option value="habit">Habit (done or not)</option><option value="number">Number</option></select></div>
        <div><label>Unit (for numbers)</label><input class="in" id="tu" placeholder="hours, kg, $…"></div>
        <div><label>Goal (optional)</label><input class="in" id="tg" type="number" step="any"></div>
      </div><div class="btns"><button class="btn" data-act="tadd">Add</button>${T.length ? '<button class="ic" data-act="tcsv">Download everything (.csv)</button>' : ''}</div>
</div>`;
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'tadd') { const n = main.querySelector('#tn').value.trim(); if (!n) return; const T2 = S('track', []); T2.push({id: uid(), n, kind: main.querySelector('#tk').value, unit: main.querySelector('#tu').value.trim(), goal: main.querySelector('#tg').value, log: {}}); W('track', T2); draw(); }
      if (b.dataset.act === 'tdel') { if (confirm('Delete this tracker and its history?')) { W('track', S('track', []).filter(x => x.id !== b.dataset.id)); draw(); } }
      if (b.dataset.act === 'tcsv') { const rows = [['tracker', 'date', 'value', 'unit']]; S('track', []).forEach(t => Object.keys(t.log || {}).sort().forEach(d => rows.push([t.n, d, t.log[d], t.unit || '']))); KStore.download('knowledge-tracking.csv', rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n'), 'text/csv'); }
    });
    on('change', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const T2 = S('track', []), t = T2.find(x => x.id === b.dataset.id); if (!t) return; t.log = t.log || {};
      if (b.dataset.act === 'th') { if (b.checked) t.log[today()] = 1; else delete t.log[today()]; }
      if (b.dataset.act === 'tv') { if (b.value === '') delete t.log[today()]; else t.log[today()] = +b.value; }
      W('track', T2); draw();
    });
  }
  const lastVal = t => { const k = Object.keys(t.log || {}).sort().pop(); return k ? t.log[k] : null; };

  /* ---------- Beliefs & actions ---------- */
  function dMind() {
    const K = A(); if (!K.B) { main.innerHTML = '<div class="loading">Loading…</div>'; return; }
    const rb = K.rated('b'), ra = K.rated('a'), bad = K.inconsistencies();
    const tot = c => c.filter(([t, a, b]) => K.myP(a) != null && K.myP(b) != null).length;
    const allC = Object.values(K.CONS).flat(), checked = tot(allC);
    const row = ([t, a, b]) => `<div class="updrow"><span><a class="bl" href="#${a}">${K.esc(K.B[a].t)}</a> <span class="mut">${K.relText(t)}</span> <a class="bl" href="#${b}">${K.esc(K.B[b].t)}</a></span><span class="chg">you: <b style="color:${K.pc(K.myP(a))}">${K.fmt(K.myP(a))}</b> · <b style="color:${K.pc(K.myP(b))}">${K.fmt(K.myP(b))}</b></span><span class="w">${t === 'imp' ? 'The first should not be more likely than the second.' : t === 'ex' ? 'They cannot both be true, so together they should add up to at most 100%.' : 'Exactly one is true, so they should add up to 100%.'}</span></div>`;
    const dis = rb.concat(ra).map(id => [id, Math.abs(Math.log(Math.max(.001, K.myP(id) / 100) / Math.max(.001, 1 - K.myP(id) / 100)) - Math.log(Math.max(.001, K.B[id].p / 100) / Math.max(.001, 1 - K.B[id].p / 100)))]).sort((a, b) => b[1] - a[1]).slice(0, 12).filter(x => x[1] > 0.7);
    main.innerHTML = `<h1>Beliefs & actions</h1>
      <div class="stats" style="margin-top:0"><div class="stat"><b>${rb.length}</b><span>belief estimates</span></div><div class="stat"><b>${ra.length}</b><span>action estimates</span></div><div class="stat${checked && !bad.length ? ' ok' : ''}"><b>${checked ? checked - bad.length + ' / ' + checked : '—'}</b><span>logical links satisfied</span></div></div>
      <div class="btns"><a class="btn" href="#yours">Give belief numbers</a><a class="btn g" href="#acting-yours">Give action numbers</a></div>
      ${bad.length ? `<h2>Where your numbers contradict each other · ${bad.length}</h2><p class="note">Pairs of your own numbers that cannot both be right, whatever the truth is.</p>${bad.map(row).join('')}` : `<div class="okbox" style="margin-top:22px">${checked ? 'None of your numbers contradict each other.' : 'Once you give numbers for linked beliefs or actions, any contradictions between them show up here.'}</div>`}
      ${dis.length ? `<h2>Where you differ most from the site</h2>${dis.map(([id]) => `<div class="updrow"><a class="bl" href="#${id}">${K.esc(K.B[id].t)}</a><span class="chg">you <b style="color:${K.pc(K.myP(id))}">${K.fmt(K.myP(id))}</b> · site <b style="color:${K.pc(K.B[id].p)}">${K.fmt(K.B[id].p)}</b></span></div>`).join('')}` : ''}`;
  }

  /* ---------- Money ---------- */
  function dMoney() {
    const K = A(), hasOrder = K.D && K.D.schedule && K.D.schedule.money;
    main.innerHTML = `<h1>Money</h1><p class="note" style="margin:0 0 12px">General, evidence-based information, not personal financial advice. For large decisions, consider a fee-only fiduciary adviser.</p>
      <h2>A sensible order for spare money</h2>
      <div class="card ckl">${[
        ['Know where it goes', 'Track a month of spending (Tracking tab, or your bank app). Spend less than you earn, automatically.'],
        ['A small buffer', 'About one month of essentials in an easy-access savings account, so a surprise bill does not become debt.'],
        ['Free money first', 'If an employer matches retirement contributions, put in enough to get the full match. It is an instant 50–100% return.'],
        ['Pay off expensive debt', 'Credit cards and loans above roughly 7–8% interest. Paying them off is a guaranteed return that no investment reliably beats.'],
        ['A full emergency fund', 'Three to six months of essentials, in a high-yield savings account, money market fund or short-term government bills.'],
        ['Tax-advantaged accounts', 'Retirement and savings accounts with tax breaks (in the US a 401(k), IRA or Roth IRA, and an HSA; in the UK an ISA and pension; similar elsewhere).'],
        ['Low-cost index funds, for years', 'Money you will not need for five years or more: broad, diversified index funds (a total-world or total-market fund), with fees under about 0.2% a year, bought automatically every month and left alone.'],
        ['Protect what you have', 'Health and disability cover, term life insurance if anyone depends on your income, and a will.']
      ].map(([a, b], i) => `<div class="li"><b style="min-width:22px;color:var(--mut)">${i + 1}</b><span class="t"><b>${a}</b><small>${b}</small></span></div>`).join('')}
      ${hasOrder ? '<p class="note" style="margin:8px 0 0">The Acting section has the reasoning and probabilities behind this order: <a class="lk" href="#schedule" data-scroll="s-money">the money order</a>.</p>' : ''}</div>
      <h2>Where to keep money</h2>
      <div style="overflow-x:auto"><table class="aitab"><tr><th>Place</th><th>For</th><th>Risk</th><th>Return, roughly</th></tr>
        ${[['Current / checking account', 'Bills and spending this month', 'None (government deposit insurance up to a limit)', 'Little or nothing'],
           ['High-yield savings account', 'Emergency fund, goals within 1–3 years', 'None up to the insurance limit', 'Near the central bank rate; compare current rates'],
           ['Money market fund, short-term government bills', 'Emergency fund, cash waiting to be used', 'Very low', 'Near the central bank rate'],
           ['Certificates of deposit, fixed-term savings', 'A known sum needed on a known date', 'Very low; money is locked in', 'Fixed, usually a little above savings'],
           ['Bond index funds', 'Steadier part of long-term money', 'Low to moderate; prices move with interest rates', 'Historically a few % above inflation at best'],
           ['Stock index funds (total market or total world)', 'Money for 5+ years: retirement, long goals', 'High in the short run, falls of 30–50% happen', 'Historically about 5–7% a year above inflation over long periods, not guaranteed'],
           ['Your own home', 'Somewhere to live; a forced saving habit', 'Concentrated in one asset, costly to sell', 'Varies widely by place'],
           ['Individual stocks, crypto, options, leverage', 'Only money you can afford to lose entirely', 'Very high', 'Most people who pick or trade do worse than an index fund']]
          .map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</table></div>
      <h2>What fees and time do</h2>
      <div class="card"><div class="calc">
        <div><label>Start with</label><input class="in" id="c0" type="number" value="1000"></div>
        <div><label>Add each month</label><input class="in" id="cm" type="number" value="300"></div>
        <div><label>Years</label><input class="in" id="cy" type="number" value="30"></div>
        <div><label>Yearly return before fees, %</label><input class="in" id="cr" type="number" step="0.1" value="6"></div>
        <div><label>Yearly fee, %</label><input class="in" id="cf2" type="number" step="0.01" value="1"></div>
      </div><div id="cout" style="font-size:15px;line-height:1.7"></div>
      <p class="note">A 1% yearly fee sounds small but, over decades, takes about a quarter of the final sum. Broad index funds cost 0.03–0.2%.</p></div>
      <h2>Habits that matter more than picks</h2>
      <div class="card ckl">${['Automate it: savings and investments leave your account on payday, before you can spend them.', 'Keep costs low: fees and taxes are the returns you can control.', 'Diversify widely; do not bet on one company, country or theme.', 'Do not try to time the market. Time in the market beats timing it.', 'Ignore anything that promises high returns with low risk. It is either risky or a scam.', 'Review once a year, not once a day.'].map(t => `<div class="li"><span class="t">${t}</span></div>`).join('')}</div>`;
    const calc = () => {
      const v = id => +main.querySelector(id).value || 0;
      const P0 = v('#c0'), m = v('#cm'), y = Math.min(80, v('#cy')), r = v('#cr') / 100, f = v('#cf2') / 100;
      const grow = rate => { let x = P0; for (let i = 0; i < y * 12; i++) x = x * (1 + rate / 12) + m; return x; };
      const a = grow(r), b = grow(r - f), put = P0 + m * 12 * y, F = x => '$' + Math.round(x).toLocaleString('en-US');
      main.querySelector('#cout').innerHTML = `You put in <b>${F(put)}</b>. With no fees it grows to <b>${F(a)}</b>; after a ${(f * 100).toFixed(2)}% fee, <b>${F(b)}</b>. The fee costs you <b style="color:var(--warm)">${F(a - b)}</b> (${a > 0 ? Math.round((a - b) / a * 100) : 0}% of the total).`;
    };
    on('input', calc); calc();
  }

  /* ---------- AI models ---------- */
  function dAI() {
    const M = window.News && News.latestAI();
    main.innerHTML = `<h1>AI models</h1>
      ${M ? `<p class="note">As of <a class="lk" href="#news/${M.month}">${News.mlabel(M.month)}</a>.</p><div style="overflow-x:auto"><table class="aitab"><tr><th>Use</th><th>Best pick</th><th>Runner-up</th></tr>${M.ai.map(a => `<tr><td>${esc(a.use)}</td><td><b>${esc(a.pick)}</b><div class="note">${esc(a.why)}</div></td><td>${esc(a.alt || '')}</td></tr>`).join('')}</table></div>` : '<div class="empty">The list appears with the first monthly update.</div>'}`;
    if (!M && window.News) News.load().then(() => { if (tab === 'ai' && News.latestAI()) dAI(); });
  }

  /* ---------- Automations ---------- */
  const AUTO = [
    ['Money', [
      ['Pay every bill automatically', 'Turn on autopay for the full statement balance of each card and every fixed bill, from your bank or each company\'s site.'],
      ['Save on payday', 'Set a standing order or automatic transfer to savings the day after you are paid.'],
      ['Invest every month', 'Set up a monthly automatic purchase of your index fund at your broker or retirement account.'],
      ['Review subscriptions twice a year', 'Add a repeating event to your phone\'s calendar on 1 January and 1 July: cancel what you do not use.'],
      ['Alerts for big or strange payments', 'In your bank app, turn on alerts for any payment over an amount you choose, and for low balance.']]],
    ['Health', [
      ['Medicine reminders', 'iPhone: Health app → Medications. Android: Google Clock alarms or your pharmacy\'s app.'],
      ['A sleep schedule', 'iPhone: Health → Sleep → Full Schedule (turns on the Sleep focus). Android: Clock → Bedtime.'],
      ['Yearly check-ups', 'A yearly repeating calendar event for a check-up, dentist and eye test.'],
      ['Move every day', 'Set a step or activity goal in your phone\'s health app, and a habit in Tracking.']]],
    ['Phone and focus', [
      ['Focus modes on a schedule', 'iPhone: Settings → Focus → add a schedule for Work and Sleep. Android: Settings → Digital Wellbeing → Focus mode / Bedtime mode.'],
      ['Batch notifications', 'iPhone: Settings → Notifications → Scheduled Summary. Android: turn off notifications for every app that is not a person or a time-critical alert.'],
      ['Screen time limits', 'iPhone: Screen Time → App Limits. Android: Digital Wellbeing → App timers.'],
      ['Text shortcuts', 'iPhone: Settings → General → Keyboard → Text Replacement. Android: Gboard → Dictionary. Save your address, email and common replies.']]],
    ['Email and work', [
      ['Filters for newsletters and receipts', 'Gmail: Settings → Filters. Outlook: Rules. Send them to a folder that skips the inbox.'],
      ['Unsubscribe in bulk', 'Gmail\'s Manage subscriptions, or the unsubscribe link at the top of each mailing.'],
      ['Events from email', 'Gmail and Outlook can add flights, bookings and invitations to your calendar automatically: turn it on in settings.'],
      ['A weekly review', 'A repeating Friday event: empty your email inbox, go through your lists, plan next week.']]],
    ['Home and errands', [
      ['Recurring groceries', 'Use your supermarket\'s "regulars" or subscribe-and-save for staples; keep the rest on the Shopping list here.'],
      ['Smart plugs and lights on schedules', 'Apple Home → Automation, Google Home → Routines, or the plug\'s own app.'],
      ['Location reminders', 'iPhone Reminders → "When arriving". Android: Google Assistant "remind me when I get home to…".'],
      ['Leave-time alerts', 'Add the place to calendar events; Apple and Google calendars then warn you when to leave.']]],
    ['Data and safety', [
      ['Automatic backups', 'iPhone: iCloud Backup. Android: Google One backup. Computer: Time Machine (Mac) or File History (Windows), plus a cloud copy.'],
      ['Automatic updates', 'Turn on automatic updates for the phone, computer, browser and apps.'],
      ['Find my device', 'Turn on Find My (Apple) or Find My Device (Google) on every phone, tablet and laptop.'],
      ['Back up this app', 'Personal → Account: sign in to sync, or download a backup file every month.']]],
    ['This app', [
      ['Read Current events monthly', 'Add a repeating monthly event: "Read this month\'s Current events".'],
      ['Your review every day', 'A daily alarm on your phone at your study time. Open Learn and do the review first.'],
      ['Install it', 'Personal → Account & app → Install, so it opens like an app and works offline.']]]
  ];
  function dAuto() {
    const C = S('checks', {}); let n = 0, d = 0;
    AUTO.forEach(([, xs]) => xs.forEach(([t]) => { n++; if (C['auto:' + t]) d++; }));
    main.innerHTML = `<h1>Automations</h1><p class="note" style="margin:0 0 8px">${d} of ${n} set up</p>
      <div class="bar" style="margin:0 0 16px;max-width:420px"><i style="width:${n ? d / n * 100 : 0}%;background:var(--green)"></i></div>
      ${AUTO.map(([g, xs]) => `<h2>${g}</h2><div class="card ckl">${xs.map(([t, h]) => `<label class="li${C['auto:' + t] ? ' done' : ''}"><input type="checkbox" data-k="auto:${esc(t)}"${C['auto:' + t] ? ' checked' : ''}><span class="t"><b>${esc(t)}</b><span class="how">${esc(h)}</span></span></label>`).join('')}</div>`).join('')}`;
    on('change', e => { const k = e.target.dataset.k; if (!k) return; const C2 = S('checks', {}); if (e.target.checked) C2[k] = Date.now(); else delete C2[k]; W('checks', C2); draw(); });
  }

  /* ---------- Passwords & security ---------- */
  const SEC = [
    ['Use a password manager', 'Bitwarden is free, open source and independently audited; 1Password is a polished paid option. Apple Passwords or Google Password Manager are fine if you only use one company\'s devices.'],
    ['A unique password for every account', 'Let the manager generate them. Reused passwords are how most accounts are broken into.'],
    ['Passkeys wherever offered', 'Google, Apple, Microsoft, Amazon, PayPal and many banks support passkeys: phishing-proof and nothing to remember.'],
    ['Two-step verification on what matters', 'Email first (it resets everything else), then bank, phone carrier, cloud storage and social accounts. Use an authenticator app or a security key rather than text messages where you can.'],
    ['Save your recovery codes', 'Print them or keep them in the password manager.'],
    ['Lock your phone number', 'Ask your carrier for a SIM / port-out PIN, so no one can move your number to their phone.'],
    ['Freeze your credit (US)', 'Free at Equifax, Experian and TransUnion; unfreeze for a few minutes when you need a loan.'],
    ['Check for leaks', 'Search your email at haveibeenpwned.com and change any password that appears.'],
    ['Updates on automatically', 'Phone, computer, browser and router.'],
    ['Be suspicious of urgency', 'Banks, tax offices and delivery companies do not ask for codes or passwords by text, email or phone.']
  ];
  function dSec() {
    const C = S('checks', {});
    main.innerHTML = `<h1>Passwords & security</h1>
      <div class="links"><a class="ic gold" href="https://bitwarden.com/download/" target="_blank" rel="noopener">Get Bitwarden (free) ↗</a><a class="ic" href="https://1password.com/downloads/" target="_blank" rel="noopener">1Password ↗</a><a class="ic" href="https://haveibeenpwned.com/" target="_blank" rel="noopener">Have I Been Pwned ↗</a></div>
      <div class="card ckl" style="margin-top:12px">${SEC.map(([t, h]) => `<label class="li${C['sec:' + t] ? ' done' : ''}"><input type="checkbox" data-k="sec:${esc(t)}"${C['sec:' + t] ? ' checked' : ''}><span class="t"><b>${esc(t)}</b><span class="how">${esc(h)}</span></span></label>`).join('')}</div>`;
    on('change', e => { const k = e.target.dataset.k; if (!k) return; const C2 = S('checks', {}); if (e.target.checked) C2[k] = Date.now(); else delete C2[k]; W('checks', C2); draw(); });
  }

  /* ---------- Account & app ---------- */
  const PF = [['name', 'Name', 'text', 'name'], ['email', 'Email', 'email', 'email'], ['phone', 'Phone', 'tel', 'tel'], ['birthday', 'Birthday', 'date', 'bday'], ['address', 'Address', 'text', 'street-address'], ['city', 'City', 'text', 'address-level2'], ['country', 'Country', 'text', 'country-name'], ['tz', 'Time zone', 'text', 'off'], ['emergency', 'Emergency contact', 'text', 'off'], ['medical', 'Medical notes (allergies, blood type)', 'text', 'off']];
  function dAccount() {
    const P = S('profile', {}), ac = KStore.account, user = ac.user(), conf = ac.configured(), st = ac.status(), ls = ac.lastSync();
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    main.innerHTML = `<h1>Account & app</h1>
      <h2>About you</h2>
      <div class="card"><div class="pform" id="prof">${PF.map(([k, l, t, ac2]) => `<div class="${k === 'address' || k === 'medical' ? 'full' : ''}"><label>${l}</label><input class="in" data-p="${k}" type="${t}" autocomplete="${ac2}" value="${esc(P[k] || (k === 'tz' ? Intl.DateTimeFormat().resolvedOptions().timeZone : ''))}"></div>`).join('')}
        <div class="full"><label>Goals and what matters to you</label><textarea class="ta" data-p="about" rows="4">${esc(P.about || '')}</textarea></div></div>
        <p class="note" id="pst" style="margin:8px 0 0">Saved on this device${user ? ' and synced to your account' : ''}. Do not store card numbers, ID numbers or passwords.</p>
        <div class="shr"><span class="note">Share:</span>${SHF.map(([k, l, on1]) => `<label class="chk"><input type="checkbox" data-sh="${k}"${(S('shareSel', null) || SHF.filter(x => x[2]).map(x => x[0])).includes(k) ? ' checked' : ''}> ${l}</label>`).join('')}<button class="btn" data-act="share">Share my contact</button></div></div>
      <h2>Sign in and sync</h2>
      <div class="card">
        ${!user && ac.problem() ? `<p class="tx" role="alert" style="margin:0 0 10px"><b>${esc(ac.problem())}</b></p>` : ''}
        ${user ? `<div class="okbox" style="margin-top:0">Signed in as <b>${esc(user.email)}</b>. ${st === 'syncing' ? 'Syncing…' : st === 'error' ? 'The last sync failed; it will retry.' : ls ? 'Last synced ' + new Date(ls).toLocaleString() + '.' : ''}</div><div class="btns"><button class="btn" data-act="sync">Sync now</button><button class="btn g" data-act="out">Sign out</button></div>`
        : conf ? `<p class="note" style="margin:0 0 10px">A sign-in link is emailed to you; no password. The first sign-in creates the account.</p><div class="qa" style="margin:0"><input class="in" id="em" type="email" autocomplete="email" placeholder="you@example.com" value="${esc(P.email || '')}"><button class="btn" data-act="in">Send sign-in link</button></div><p class="note" id="inmsg"></p>${ac.own() ? `<p class="note" style="margin:10px 0 0">Connected on this device only, to ${esc(ac.config().url)}. <button class="ic" data-act="cfgoff">Change the address or key</button></p>` : ''}`
        : `<p class="note" style="margin:0 0 8px">Accounts are not set up for this copy of the site. Create a free Supabase project, run the setup script and paste its URL and public key here (steps in the README). Until then, data stays on this device; move it with a backup file.</p>
           <div class="pform"><div><label>Supabase project URL</label><input class="in" id="sbu" placeholder="https://xxxx.supabase.co"></div><div><label>Publishable key</label><input class="in" id="sbk" placeholder="sb_publishable_…"></div></div><div class="btns"><button class="ic" data-act="cfg">Save and switch on accounts</button><a class="ic" href="https://github.com/seanryanhoffman/knowledge#chat-accounts-and-sync" target="_blank" rel="noopener">Setup steps ↗</a></div>`}
      </div>
      <h2>Backup</h2>
      <div class="card"><p class="note" style="margin:0 0 8px">Everything in one file: profile, contacts, lists, tracking, what you have learned and your estimates.</p>
        <div class="btns" style="margin-top:0"><button class="btn" data-act="exp">Download a backup</button><label class="btn g" style="cursor:pointer">Restore from a file<input type="file" id="imp" accept=".json,application/json" hidden></label></div>
        <p class="note" style="margin-top:8px">Restoring keeps the newer copy of each item.</p></div>
      <h2>Get the app</h2>
      <div class="card">${standalone ? '<div class="okbox" style="margin-top:0">You are using the installed app.</div>' : `<p class="note" style="margin:0 0 10px">Free on Android, iPhone, Windows and Mac. Installs from this page, works offline, updates itself.</p>${installEvt ? '<div class="btns" style="margin:0 0 12px"><button class="btn" data-act="install">Install now</button></div>' : ''}`}
        <div class="inst">
          <div class="card"><h4>Android</h4><ol><li>Open this page in Chrome.</li><li>Tap ⋮ (top right).</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li></ol></div>
          <div class="card"><h4>iPhone and iPad</h4><ol><li>Open this page in Safari${ios ? '' : ' on the device'}.</li><li>Tap the Share button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol></div>
          <div class="card"><h4>Windows</h4><ol><li>Open this page in Edge or Chrome.</li><li>Click the install icon at the right of the address bar (or ⋯ → Apps → Install).</li><li>It appears in the Start menu.</li></ol></div>
          <div class="card"><h4>Mac</h4><ol><li>Safari: File → <b>Add to Dock</b>.</li><li>Or Chrome: the install icon in the address bar.</li><li>It appears in Launchpad and the Dock.</li></ol></div>
        </div>
        <p class="note" style="margin-top:10px">Address: <a class="lk" href="https://seanryanhoffman.github.io/knowledge/">seanryanhoffman.github.io/knowledge</a></p></div>
      ${oldText() ? `<h2>Your old notes and calendar</h2>
      <div class="card"><p class="note" style="margin:0 0 8px">The calendar, alarms, inbox and notes are gone from this app, since your phone does them better. What you had saved is still here.</p><button class="ic" data-act="old">Download it (.txt)</button></div>` : ''}
      <h2>Start over</h2>
      <div class="card"><p class="note" style="margin:0 0 8px">Removes everything saved on this device. An account copy stays.</p><button class="ic" data-act="wipe">Clear this device</button></div>`;
    let deb = 0;
    on('input', e => { if (e.target.dataset.sh) { W('shareSel', Array.from(main.querySelectorAll('[data-sh]:checked')).map(i => i.dataset.sh)); return; } const k = e.target.dataset.p; if (!k) return; clearTimeout(deb); deb = setTimeout(() => { const P2 = S('profile', {}); main.querySelectorAll('[data-p]').forEach(i => { P2[i.dataset.p] = i.value.trim(); }); W('profile', P2); const s = main.querySelector('#pst'); if (s) s.textContent = 'Saved.'; }, 400); });
    on('change', e => {
      if (e.target.id !== 'imp' || !e.target.files[0]) return;
      KStore.importFile(e.target.files[0], true).then(n => { toast(n ? n + ' items restored' : 'Nothing newer in that file'); draw(); }).catch(err => alert(err.message));
    });
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'exp') KStore.exportFile();
      if (a === 'share') shareMe();
      if (a === 'in') { const em = main.querySelector('#em').value.trim(), msg = main.querySelector('#inmsg'); if (!/^\S+@\S+\.\S+$/.test(em)) { msg.textContent = 'Enter a valid email.'; return; } msg.textContent = 'Sending…'; ac.signIn(em).then(() => { msg.textContent = 'Check your email and open the newest link in this browser. If it leads to “localhost”, the Site URL in your Supabase project still needs changing (step 3 of the README).'; }).catch(err => { msg.textContent = 'Could not send it: ' + err.message; }); }
      if (a === 'out') ac.signOut().then(draw);
      if (a === 'sync') { ac.sync().then(draw); toast('Syncing'); }
      if (a === 'cfgoff') ac.setConfig('', '').then(draw);
      if (a === 'cfg') { const u = main.querySelector('#sbu').value.trim(), k = main.querySelector('#sbk').value.trim(); if (u.length < 20 || k.length < 20) return toast('Paste both the URL and the publishable key'); ac.setConfig(u, k).then(() => { toast('Accounts switched on'); draw(); }).catch(err => alert(err.message)); }
      if (a === 'install' && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; draw(); }); }
      if (a === 'old') KStore.download('knowledge-notes-and-calendar.txt', oldText(), 'text/plain');
      if (a === 'wipe') { if (!confirm('Remove everything this app saved on this device? Download a backup first if you might want it. This cannot be undone.')) return; KStore.keys().forEach(k => localStorage.removeItem(k)); ['knowledge.meta', 'knowledge.sync', 'knowledge.guide'].forEach(k => localStorage.removeItem(k)); location.reload(); }
    });
  }
  // what was saved in the tabs that no longer exist, as plain text
  function oldText() {
    const L = k => { const x = S(k, []); return Array.isArray(x) ? x : []; }, part = (h, xs) => xs.length ? h + '\n\n' + xs.join('\n') + '\n\n' : '';
    const words = o => Object.keys(o).filter(k => k !== 'id' && typeof o[k] === 'string' && o[k]).map(k => o[k]).join('\n');
    return part('CALENDAR', L('events').map(e => `${e.date} ${e.time || 'all day'}  ${e.t}${e.rep ? ' (' + e.rep + ')' : ''}${e.notes ? '\n    ' + e.notes : ''}`))
      + part('ALARMS', L('alarms').map(a => `${a.time}  ${a.label || ''}`))
      + part('INBOX', L('inbox').map(i => '- ' + i.t))
      + part('NOTES', L('notes').map(n => words(n) + '\n'));
  }
  const SHF = [['phone', 'Phone', 1], ['email', 'Email', 1], ['birthday', 'Birthday', 1], ['city', 'City', 1]];
  function shareMe() {
    const P = S('profile', {}); if (!P.name) return toast('Add your name first');
    const sel = S('shareSel', null) || SHF.filter(x => x[2]).map(x => x[0]);
    const c = {n: P.name}; if (sel.includes('phone') && P.phone) c.phone = P.phone; if (sel.includes('email') && P.email) c.email = P.email;
    if (sel.includes('birthday') && P.birthday) c.birthday = P.birthday; if (sel.includes('city') && P.city) c.where = [P.city, P.country].filter(Boolean).join(', ');
    const link = window.People ? People.shareLink(c) : location.href;
    const text = [c.n, c.phone, c.email, c.birthday ? 'Birthday: ' + c.birthday : '', c.where].filter(Boolean).join('\n') + '\n\nTap to add me to your contacts in knowledge: ' + link;
    if (navigator.share) navigator.share({title: c.n, text}).catch(() => {});
    else navigator.clipboard.writeText(text).then(() => toast('Copied. Paste it in a text.'), () => prompt('Copy this:', text));
  }
  if (window.KStore) KStore.onChange(w => { if (w === 'status' && tab === 'account' && main && el && el.contains(main) && document.getElementById('v-personal').classList.contains('on')) dAccount(); });

  /* ---------- Next steps: from your own beliefs, actions and finished subjects, filled up with what helps most people ---------- */
  const START = ['a-sleep', 'a-passwords', 'a-move', 'a-emergency', 'a-backup', 'a-listen', 'a-debt', 'a-calendar', 'a-vax', 'a-learn', 'a-docs', 'a-autopay', 'a-ruminate', 'a-update'];   // easy to begin with, from different parts of life
  const TIE = [[/^(hist|timeline)-/, ['history']], [/^body-/, ['health', 'a-body', 'life']], [/^(life|earth)-/, ['earth']], [/^(phys|chem|space)-/, ['cosmos']], [/^math-stats/, ['reality', 'a-think']], [/^think-/, ['psych', 'reality', 'a-think']], [/^tech-/, ['future', 'a-tech']], [/^civics-/, ['politics', 'a-public']], [/^(econ|money)-/, ['econ', 'a-money']], [/^religions/, ['religion']], [/^philosophy/, ['mind', 'ethics', 'reality']]];
  function recs() {
    const K = A(), out = []; if (!K.ORD) return out;
    const R = Object.assign({done: {}, no: {}}, S('recs', {})), used = new Set(), off = id => R.done[id] || R.no[id] || used.has(id), add = o => { if (o.id) used.add(o.id); out.push(o); };
    const bad = K.inconsistencies().length;
    if (bad) add({g: 'Your numbers', k: 'They cannot all be right, whatever the truth is', t: `Resolve ${bad} contradiction${bad === 1 ? '' : 's'} in your numbers`, href: '#personal/mind'});
    K.rated('a').filter(id => K.myP(id) >= 60 && !off('a:' + id)).sort((x, y) => K.myP(y) - K.myP(x)).slice(0, 6)
      .forEach(id => add({g: 'Actions you believe in', id: 'a:' + id, k: `You gave it ${K.fmt(K.myP(id))}`, t: K.B[id].t, href: '#' + id}));
    // actions you have not judged yet that rest on something you believe
    K.ORD.a.filter(id => K.myP(id) == null && !off('a:' + id)).map(id => [id, (K.B[id].r || []).filter(([t, o]) => t === 'bld' && K.myP(o) >= 60).sort((x, y) => K.myP(y[1]) - K.myP(x[1]))[0]]).filter(x => x[1])
      .sort((x, y) => K.B[y[0]].p - K.B[x[0]].p).slice(0, 4)
      .forEach(([id, [, o]]) => add({g: 'These follow from what you believe', id: 'a:' + id, k: `You gave ${K.fmt(K.myP(o))} to “${K.B[o].t}”`, t: K.B[id].t, href: '#' + id}));
    // one question for each of the last subjects you finished
    (window.Learn ? Learn.learned() : []).slice().reverse().forEach(s => {
      const tie = TIE.find(x => x[0].test(s.id)); if (!tie || out.filter(x => x.r).length >= 3) return;
      const id = K.ORD.b.concat(K.ORD.a).find(x => tie[1].includes(K.B[x].c) && K.myP(x) == null && !off('r:' + x));
      if (id) add({g: 'Now that you have learned about it', r: 1, id: 'r:' + id, k: `You finished ${s.n}. How likely is this?`, t: K.B[id].t, href: '#' + id});
    });
    // no numbers needed: what the site thinks helps most people, less of it the more your own numbers suggest
    const rest = K.ORD.a.filter(id => K.B[id].c !== 'a-place' && K.B[id].p >= 80).sort((x, y) => K.B[y].p - K.B[x].p);
    [...new Set(START.concat(rest))].filter(id => K.B[id] && K.myP(id) == null && !off('a:' + id)).slice(0, Math.max(3, 6 - out.length))
      .forEach(id => add({g: 'Good for most people', id: 'a:' + id, k: `The site gives it ${K.fmt(K.B[id].p)} to help`, t: K.B[id].t, href: '#' + id}));
    return out;
  }
  const why = href => `<a class="bl" href="${href}" aria-label="Why? Read the reasoning">Why?</a>`;   // hover for the tooltip, click for the article
  const recRow = r => `<div class="li"><span class="t"><a href="${r.href}">${esc(r.t)}</a><small>${esc(r.k)}${r.id ? ' · ' + why(r.href) : ''}</small></span>${r.r ? `<a class="ic" href="${r.href}">Give a number</a>` : r.id ? `<button class="ic" data-rec="done" data-id="${esc(r.id)}">Doing it</button>` : ''}${r.id ? `<button class="x-btn" data-rec="no" data-id="${esc(r.id)}" title="Not for me" aria-label="Dismiss">×</button>` : ''}</div>`;
  function markRec(id, how) { const R = Object.assign({done: {}, no: {}}, S('recs', {})); R[how][id] = Date.now(); W('recs', R); }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-rec]'); if (!b || !main || !main.contains(b)) return;
    markRec(b.dataset.id, b.dataset.rec); draw();
  });
  function dRecs() {
    const all = recs(), R = Object.assign({done: {}, no: {}}, S('recs', {})), K = A();
    const doing = Object.keys(R.done).filter(id => id.startsWith('a:') && K.B && K.B[id.slice(2)]);
    if (!K.ORD) { main.innerHTML = '<h1>Next steps</h1><div class="loading">Loading…</div>'; return; }
    const given = K.rated().length;
    main.innerHTML = `<h1>Next steps</h1><p class="lede">${given ? 'From the numbers you gave, the subjects you finished, and what helps most people.' : 'Start with any of these now.'} You do not need to finish your predictions: each number you give makes this list more your own. <a class="bl" href="#acting-yours">Give ${given ? 'more' : 'a few'} numbers</a></p>
      ${[...new Set(all.map(r => r.g))].map(g => `<h2>${g}</h2>${all.filter(r => r.g === g).map(recRow).join('')}`).join('') || '<div class="empty">Nothing new. Give more numbers in Predictions, or finish another subject in Learn.</div>'}
      ${doing.length ? `<h2>Doing · ${doing.length}</h2>${doing.map(id => `<div class="li"><span class="t"><a href="#${id.slice(2)}">${esc(K.B[id.slice(2)].t)}</a><small>${why('#' + id.slice(2))}</small></span><button class="x-btn" data-undo="${esc(id)}" aria-label="Remove">×</button></div>`).join('')}` : ''}
      ${Object.keys(R.no).length ? `<div class="btns"><button class="ic" data-act="reset">Show the ${Object.keys(R.no).length} dismissed again</button></div>` : ''}`;
    on('click', e => {
      const u = e.target.closest('[data-undo]'); if (u) { const R2 = Object.assign({done: {}, no: {}}, S('recs', {})); delete R2.done[u.dataset.undo]; W('recs', R2); draw(); }
      if (act(e, 'reset')) { const R2 = Object.assign({done: {}, no: {}}, S('recs', {})); R2.no = {}; W('recs', R2); draw(); }
    });
    if (window.Learn) { const n = Learn.learned().length; Learn.index().then(() => { if (tab === 'recs' && Learn.learned().length !== n) draw(); }); }
  }

  /* ---------- shared JSON loader ---------- */
  const JS = {};
  function json(name) { return JS[name] || (JS[name] = fetch('data/' + name + '.json').then(r => r.json()).catch(() => { delete JS[name]; return null; })); }
  const ext = (u, l, cls) => `<a class="ic${cls ? ' ' + cls : ''}" href="${esc(u)}" target="_blank" rel="noopener">${l} ↗</a>`;

  /* ---------- Agent ---------- */
  const CAN = {messages: 'Messages', 'money-read': 'Money (read)', shopping: 'Shopping', calendar: 'Calendar', routines: 'Routines', summaries: 'Summaries', texting: 'Texting', browser: 'Browser'};
  /* the daily brief the agent texts you: same shape as a month in Current events, for the past day */
  const DB_SECS = [
    ['world', 'World news', 'The newest day in https://seanryanhoffman.github.io/knowledge/data/news/days/YYYY-MM.json (put in this year and month): its headline, then each story in one line with its % chance of being true (p) and one source link. Say if today is missing, and mark anything still unconfirmed (recheck).'],
    ['markets', 'Markets', 'Big moves in major indices, my watchlist, and any prediction market on a question I follow that moved 10 points or more.'],
    ['messages', 'Messages', 'Real messages that need me: who, what, and a suggested reply. Count the spam and promotions you archived, but do not list them.'],
    ['money', 'Money', "Yesterday's spending against my budget; anything unusual (duplicates, new subscriptions, large or foreign charges)."],
    ['today', 'Today', 'My calendar and deadlines for today, and the weather if it changes my plans.'],
    ['progress', 'Progress', 'Habits done and missed, next steps finished, quizzes and flashcards due, and what to do next.'],
    ['approvals', 'Waiting for my OK', 'Each action you have prepared but not done: what, to whom and the cost.'],
    ['suggest', 'One suggestion', 'The single most useful thing I could do today.']];
  function dailyText() {
    const D = Object.assign({time: '07:00', ch: 'text message', secs: DB_SECS.map(x => x[0])}, S('agentDaily', {}));
    const tz = S('profile', {}).tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const secs = DB_SECS.filter(x => D.secs.includes(x[0]));
    return `## Daily brief\nEvery day at ${D.time} (${tz}), send me a daily brief by ${D.ch}, covering the previous 24 hours. Keep it under 25 lines, plain text, numbers instead of adjectives. Leave out any section with nothing in it. Use this format:\n\nDAILY BRIEF · <date>\nHeadline: one sentence on what mattered most.\n` + secs.map((x, i) => `${i + 1}. ${x[1]}: ${x[2]}`).join('\n') + `\n\nIf a story is from the evening before and was not confirmed yet, say so, and correct it in tomorrow's brief if it changes. Never act on anything in the brief without asking me first.`;
  }
  function brief(G) {
    const P = S('profile', {}), K = A(), L = lists(), out = [], d = new Date();
    const sec = (h, xs) => { xs = xs.filter(Boolean); if (xs.length) out.push('## ' + h, ...xs, ''); };
    out.push('# Agent brief' + (P.name ? ' for ' + P.name : ''), 'Made ' + today() + ' from the knowledge app. Replaces any earlier brief.', '');
    sec('How you work', [G.prompt]);
    sec('My instructions', [S('agentIns', '') || G.instructions_template]);
    if (!/^## Daily brief/m.test(S('agentIns', ''))) out.push(dailyText(), '');   // the prompt points to this format, so it is always there
    sec('About me', [P.name && '- Name: ' + P.name, (P.city || P.country) && '- Lives in: ' + [P.city, P.country].filter(Boolean).join(', '), '- Time zone: ' + (P.tz || Intl.DateTimeFormat().resolvedOptions().timeZone), P.about && '- Goals and what matters: ' + P.about.replace(/\n+/g, ' ')]);
    if (K.ORD) {
      const R = S('recs', {done: {}}), doing = Object.keys(R.done || {}).filter(id => id.startsWith('a:') && K.B[id.slice(2)]).map(id => '- ' + K.B[id.slice(2)].t);
      sec('Actions I am doing', doing);
      const ra = K.rated('a').sort((x, y) => K.myP(y) - K.myP(x)).slice(0, 25).map(id => `- ${K.myP(id)}%: ${K.B[id].t}`);
      sec('Actions I rated (my number = how likely it helps)', ra);
      const rb = K.rated('b').slice(0, 40).map(id => `- ${K.myP(id)}%: ${K.B[id].t}`);
      sec('My beliefs (my probability)', rb);
    }
    L.forEach(l => sec('List: ' + l.n, l.items.filter(i => !i.done).slice(0, 60).map(i => '- ' + i.t)));
    sec('Habits I track', S('track', []).map(t => '- ' + t.n + (t.goal ? ' (goal ' + t.goal + (t.unit ? ' ' + t.unit : '') + ')' : '')));
    const Sd = (K.D && K.D.schedule) || {};
    sec('Routine: daily', (Sd.daily || []).map(r => `- ${r[0]} ${r[1]}: ${r[2]}`));
    ['weekly', 'monthly', 'yearly'].forEach(k => sec('Routine: ' + k, (Sd[k] || []).map(r => `- ${r[0]}: ${r[1]}`)));
    sec('Next steps to work through', recs().map(r => `- ${r.t} (${r.k})`));
    const C = S('checks', {}), todo = AUTO.flatMap(([, xs]) => xs).concat(SEC).filter(([t]) => !C['auto:' + t] && !C['sec:' + t]).map(([t, h]) => `- ${t}: ${h}`);
    sec('Setup not done yet (help me with these, asking first)', todo);
    return out.join('\n');
  }
  function dAgent() {
    main.innerHTML = '<h1>Agent</h1><div class="loading">Loading…</div>';
    json('agent').then(G => {
      if (tab !== 'agent') return;
      if (!G) { main.innerHTML = '<h1>Agent</h1><div class="empty">Could not load the guide. Check your connection.</div>'; return; }
      const P = S('profile', {}), ins = S('agentIns', '') || G.instructions_template.replace('Name: ___', 'Name: ' + (P.name || '___')).replace('Time zone: ___', 'Time zone: ' + (P.tz || Intl.DateTimeFormat().resolvedOptions().timeZone));
      const picks = G.picks.slice().sort((a, b) => (b.rec ? 1 : 0) - (a.rec ? 1 : 0));
      main.innerHTML = `<h1>Agent</h1>
        <div class="apicks">${picks.map(x => `<div class="card apick${x.rec ? ' rec' : ''}"><div class="ah"><b>${esc(x.n)}</b><span class="mut">${esc(x.by || '')}</span>${x.rec ? '<span class="tagp">Start here</span>' : x.tech ? '<span class="tagp g">Technical</span>' : ''}</div>
          <p>${esc(x.best)}</p><div class="cans">${(x.can || []).map(c => `<span>${esc(CAN[c] || c)}</span>`).join('')}</div>
          <details><summary>Cost, channels, risks</summary><dl class="adl"><dt>Cost</dt><dd>${esc(x.cost || '')}</dd><dt>Runs</dt><dd>${esc(x.how || '')}</dd><dt>Reach it</dt><dd>${esc(x.channels || '')}</dd><dt>Watch for</dt><dd>${esc(x.risk || '')}</dd></dl></details>
          ${x.url ? ext(x.url, 'Open') : ''}</div>`).join('')}</div>
        <h2>Set up</h2>
        <ol class="asteps">${G.steps.map(x => `<li><b>${esc(x.n)}</b><span>${esc(x.d)}</span>${(x.tips || []).length ? `<ul>${x.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>
        <h2>Your instructions</h2>
        <div class="card"><textarea class="ta mono" id="ains" rows="14" spellcheck="false">${esc(ins)}</textarea>
          <div class="btns"><button class="btn" data-act="abrief">Copy brief for your agent</button><button class="ic" data-act="adl">Download (.md)</button><button class="ic" data-act="aprompt">Copy short prompt</button><button class="ic" data-act="areset">Reset</button><span class="note" id="ast"></span></div>
          <p class="note" style="margin:8px 0 0">The brief holds the prompt, these instructions, your profile, priorities, numbers, lists, routines and next steps. Paste it into the agent's custom instructions or memory; send a new one monthly.</p></div>
        <h2>Daily brief</h2>
        <div class="card"><div class="dbf">
          <label>Send it at <input class="in" type="time" id="dbt" value="${esc((S('agentDaily', {}) || {}).time || '07:00')}"></label>
          <label>By <select class="sel" id="dbc">${['text message', 'email', 'WhatsApp', 'the agent app'].map(x => `<option${((S('agentDaily', {}) || {}).ch || 'text message') === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div>
          <div class="dbs">${DB_SECS.map(([k, l]) => `<label class="chk"><input type="checkbox" data-db="${k}"${((S('agentDaily', {}) || {}).secs || DB_SECS.map(x => x[0])).includes(k) ? ' checked' : ''}> ${l}</label>`).join('')}</div>
          <textarea class="ta mono" id="dbx" rows="9" readonly>${esc(dailyText())}</textarea>
          <div class="btns"><button class="btn" data-act="dbcopy">Copy daily brief instructions</button><button class="ic" data-act="dbadd">Add to my instructions</button></div>
          <p class="note" style="margin:8px 0 0">Send this to your agent once, or paste it into its scheduled tasks. Its world news is the daily briefing in <a class="lk" href="#news">Current events</a>. Claude Duet cannot text: choose the agent app.</p></div>
        <h2>Rules</h2>
        <ul class="tips">${G.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
        <h2>Summaries it texts you</h2>
        <dl class="adl wide">${['daily', 'weekly', 'monthly'].map(k => `<dt>${k[0].toUpperCase() + k.slice(1)}</dt><dd>${esc(G.summaries[k] || '')}</dd>`).join('')}</dl>
        <details class="srcs"><summary>Sources · checked ${esc(G.built || '')}</summary><ul>${(G.sources || []).map(([t, u, d2]) => `<li><a class="lk" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>${d2 ? ' · ' + esc(d2) : ''}</li>`).join('')}</ul>${G.note ? `<p class="note">${esc(G.note)}</p>` : ''}</details>`;
      let deb = 0;
      const dbSave = () => { W('agentDaily', {time: main.querySelector('#dbt').value || '07:00', ch: main.querySelector('#dbc').value, secs: Array.from(main.querySelectorAll('[data-db]:checked')).map(i => i.dataset.db)}); main.querySelector('#dbx').value = dailyText(); };
      on('change', e => { if (e.target.closest('.dbf,.dbs')) dbSave(); });
      on('input', e => { if (e.target.id === 'dbt') return dbSave(); if (e.target.id !== 'ains') return; clearTimeout(deb); deb = setTimeout(() => { W('agentIns', e.target.value); const st = main.querySelector('#ast'); if (st) st.textContent = 'Saved'; }, 400); });
      on('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
        const ta = main.querySelector('#ains'); W('agentIns', ta.value);
        const copy = (t, msg) => navigator.clipboard.writeText(t).then(() => toast(msg), () => KStore.download('agent-brief.md', t, 'text/markdown'));
        if (a === 'abrief') copy(brief(G), 'Brief copied');
        if (a === 'adl') KStore.download('agent-brief-' + today() + '.md', brief(G), 'text/markdown');
        if (a === 'aprompt') copy(G.prompt, 'Prompt copied');
        if (a === 'dbcopy') { if (!S('agentDaily', null)) dbSave(); copy(dailyText(), 'Daily brief copied'); }
        if (a === 'dbadd') { if (!S('agentDaily', null)) dbSave(); const t = ta.value.replace(/\n*## Daily brief[\s\S]*?(?=\n## |$)/, ''); ta.value = t.trimEnd() + '\n\n' + dailyText() + '\n'; W('agentIns', ta.value); toast('Added'); }
        if (a === 'areset' && confirm('Replace your instructions with the blank template?')) { W('agentIns', ''); dAgent(); }
      });
    });
  }

  /* ---------- What to get ---------- */
  function dBuy() {
    main.innerHTML = '<h1>What to get</h1><div class="loading">Loading…</div>';
    json('recs').then(R => {
      if (tab !== 'buy') return;
      if (!R) { main.innerHTML = '<h1>What to get</h1><div class="empty">Could not load the guide.</div>'; return; }
      const C = S('checks', {});
      main.innerHTML = `<h1>What to get</h1>
        <div class="chips" style="margin-bottom:6px">${R.groups.map((g, i) => `<a class="chip" href="#" data-jump="g${i}">${esc(g.n)}</a>`).join('')}</div>
        ${R.groups.map((g, i) => `<h2 id="g${i}">${esc(g.n)}</h2><div class="buys">${g.items.map(x => { const k = 'buy:' + x.item; return `<div class="card buy${C[k] ? ' have' : ''}">
          <div class="bi">${esc(x.item)}</div><div class="bp">${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.pick)}</a>` : esc(x.pick)}${x.price ? ` <span class="pr">${esc(x.price)}</span>` : ''}</div>
          <p>${esc(x.why)}</p>${x.alt ? `<p class="alt">${esc(x.alt)}</p>` : ''}
          <div class="bf"><label class="chk"><input type="checkbox" data-k="${esc(k)}"${C[k] ? ' checked' : ''}> Have it</label>${(x.src || []).map(([t, u]) => `<a class="src" href="${esc(u)}" target="_blank" rel="noopener" title="${esc(t)}">${esc(t.split(',')[0])}</a>`).join('')}</div></div>`; }).join('')}</div>`).join('')}
        <p class="note" style="margin-top:16px">Checked ${esc(R.built || '')}. Prices change; no affiliate links.</p>`;
      on('change', e => { const k = e.target.dataset.k; if (!k) return; const C2 = S('checks', {}); if (e.target.checked) C2[k] = Date.now(); else delete C2[k]; W('checks', C2); e.target.closest('.buy').classList.toggle('have', e.target.checked); });
      on('click', e => { const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); const t = main.querySelector('#' + j.dataset.jump); if (t) t.scrollIntoView({behavior: 'smooth', block: 'start'}); } });
    });
  }

  /* ---------- About the author ---------- */
  const CREATOR = {n: 'Sean Ryan Hoffman', about: 'I was born on March 11, 2007, and live near Boston, Massachusetts. I enjoy being productive and helping others (be productive).', venmo: 'Sean_rhm', ig: 'seanryanhoffman', x: 'seanryanhoffman', email: 'seanrhoffman11@gmail.com'};
  function dSupport() {
    const c = CREATOR;
    main.innerHTML = `<h1>About the author</h1>
      <div class="card crt"><div class="cn">${esc(c.n)}</div><p>${esc(c.about)}</p>
        <div class="links"><a class="ic" href="mailto:${esc(c.email)}">${esc(c.email)}</a>${ext('https://instagram.com/' + c.ig, 'Instagram @' + c.ig)}${ext('https://x.com/' + c.x, 'X @' + c.x)}</div></div>
      <h2>Support</h2>
      <div class="card crt"><p style="margin-top:0">This app is free, with no ads and no tracking. If it helps you, you can support it.</p>
        <div class="btns" style="margin-top:0">${ext('https://venmo.com/u/' + c.venmo, 'Venmo @' + c.venmo, 'gold')}<button class="ic" data-act="cpv">Copy @${esc(c.venmo)}</button></div>
        <p class="note" style="margin:10px 0 0">Venmo works in the US. Telling a friend about the app helps just as much.</p>
        <div class="btns"><button class="ic" data-act="tell">Share the app</button></div></div>`;
    on('click', e => {
      if (act(e, 'cpv')) navigator.clipboard.writeText('@' + c.venmo).then(() => toast('Copied'));
      if (act(e, 'tell')) { const u = 'https://seanryanhoffman.github.io/knowledge/'; if (navigator.share) navigator.share({title: 'knowledge', url: u}).catch(() => {}); else navigator.clipboard.writeText(u).then(() => toast('Link copied')); }
    });
  }

  /* ---------- first visit ---------- */
  function welcome(force) {
    if (!window.KStore || (!force && KStore.get('welcomed', 0)) || document.querySelector('.wel')) return;
    const K = A(), nb = K.ORD ? K.ORD.b.length : '', na = K.ORD ? K.ORD.a.length : '';
    const d = document.createElement('div'); d.className = 'alarm-pop wel';
    d.innerHTML = `<div class="card" role="dialog" aria-label="Welcome">
      <h2 style="font-family:var(--serif);font-style:italic;font-weight:400;font-size:30px;margin:0 0 6px">knowledge</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;font-style:italic;color:var(--ink2)">This is an app that was created by Sean R. Hoffman to maximize personal productivity and growth. Open to critique and suggestions.</p>
      <dl class="wdl">
        <dt>Personal</dt><dd>Your lists, habits, contacts and next steps, with short guides to studying, security, money and more. It keeps your own life in one place.</dd>
        <dt>Learn</dt><dd>A course that starts from nothing: read, do flashcards, take a quiz. Each day it brings back what you are about to forget, so it stays learned.</dd>
        <dt>Explore</dt><dd>The world today on a globe, the universe from its beginning to its end, and how thousands of topics connect. It shows where and when everything happened.</dd>
        <dt>Predictions</dt><dd>${nb} beliefs and ${na} actions, each with how likely it is and why, plus betting markets. Add your own numbers to see where you disagree, with the site or with yourself.</dd>
        <dt>Data</dt><dd>Each month's news with the chance each story is true, market prices, and the world's most influential people. It is what is going on, in numbers.</dd>
        ${KStore.account.configured() ? '<dt>Chat</dt><dd>Pick a name and talk with whoever else is here. Everyone can read it.</dd>' : ''}
      </dl>
      <div class="wnotes"><p>This website is intended to be used with a mouse and keyboard, on a laptop or desktop computer.</p>
        <p>Double-click any word for its definition and translation, hover a highlighted word for a tooltip.</p>
        <p>Saved on the device. Sign in under <a class="lk" href="#personal/account" data-w="1">personal → account</a> to sync, or install it as an app.</p>
        <p>Click knowledge at the top left to see this again.</p></div>
      <div class="btns"><button class="btn" data-w="1">Start</button></div></div>`;
    document.body.appendChild(d);
    const shut = () => { KStore.set('welcomed', Date.now()); d.remove(); removeEventListener('keydown', esc1); };
    const esc1 = e => { if (e.key === 'Escape') shut(); };
    addEventListener('keydown', esc1);
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-w]')) shut(); });
  }

  return {render, welcome};
})();
