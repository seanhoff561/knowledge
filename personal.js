/* Personal: your own organised life, in one place, saved through KStore (this device, and your
   account if you sign in). Tabs: Today, Calendar, Alarms, Lists, Inbox & notes, Flashcards,
   Tracking, Money, AI models, Automations, Passwords & security, Account & app. */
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
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const nice = s => { const d = parseD(s); return DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()].slice(0, 3); };
  const t12 = t => { if (!t) return 'All day'; const [h, m] = t.split(':').map(Number); return ((h % 12) || 12) + ':' + pad(m) + (h < 12 ? ' am' : ' pm'); };
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }

  const TABS = [
    ['Every day', [['today', 'Today'], ['recs', 'Recommended'], ['calendar', 'Calendar'], ['alarms', 'Alarms'], ['lists', 'Lists'], ['inbox', 'Inbox & notes']]],
    ['Learn and grow', [['cards', 'Flashcards'], ['track', 'Tracking'], ['mind', 'Beliefs & actions']]],
    ['Guides', [['money', 'Money'], ['ai', 'AI models'], ['auto', 'Automations'], ['security', 'Passwords & security']]],
    ['You', [['account', 'Account & app']]]
  ];
  let el = null, main = null, tab = 'today', calSel = today(), calMonth = today().slice(0, 7), listSel = null, noteSel = null, deckSel = 'all', review = null, noteQ = '';
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });

  /* ---------- data ---------- */
  const lists = () => { let L = S('lists', null); if (!L) { L = [{id: 'todo', n: 'To-do', items: []}, {id: 'shop', n: 'Shopping', items: []}]; W('lists', L); } return L; };
  const occurs = (e, d) => {
    if (d < e.date) return false;
    if (e.until && d > e.until) return false;
    if (!e.rep) return d === e.date;
    if (e.rep === 'daily') return true;
    const a = parseD(e.date), b = parseD(d);
    if (e.rep === 'weekly') return a.getDay() === b.getDay();
    if (e.rep === 'weekdays') return b.getDay() > 0 && b.getDay() < 6;
    if (e.rep === 'monthly') return a.getDate() === b.getDate();
    if (e.rep === 'yearly') return a.getDate() === b.getDate() && a.getMonth() === b.getMonth();
    return false;
  };
  const eventsOn = d => S('events', []).filter(e => occurs(e, d)).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  function cardsDue() { const C = S('cards', {decks: [], cards: []}), now = Date.now(); return C.cards.filter(c => (c.due || 0) <= now); }
  function birthdaysSoon(days) {
    if (!window.People) return [];
    try { return People.all().filter(p => !p.hidden && (!p.base || p.fav || p.birthday) && (p.birthday || (p.fav && p.born))).map(p => [p, People.daysToBirthday(p.birthday || p.born)]).filter(x => x[1] <= days).sort((a, b) => a[1] - b[1]); } catch (e) { return []; }
  }
  function counts() {
    const L = lists(), todo = L.find(l => l.id === 'todo'), shop = L.find(l => l.id === 'shop');
    const K = A();
    return {
      today: eventsOn(today()).length || '',
      recs: recs().filter(r => r.id).length || '',
      lists: (todo ? todo.items.filter(i => !i.done).length : 0) + (shop ? shop.items.filter(i => !i.done).length : 0) || '',
      inbox: S('inbox', []).length || '',
      cards: cardsDue().length || '',
      mind: K.inconsistencies ? K.inconsistencies().length || '' : '',
      alarms: S('alarms', []).filter(a => a.on).length || ''
    };
  }

  /* ---------- shell ---------- */
  function render(target, sub, force) {
    el = target;
    const t = (sub || 'today').split('/')[0];
    const known = TABS.some(g => g[1].some(x => x[0] === t));
    const nt = known ? t : 'today';
    if (!force && el.dataset.tab === nt && main && el.contains(main)) { renderNav(); return; }
    tab = nt; el.dataset.tab = nt; review = null;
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
    ({today: dToday, recs: dRecs, calendar: dCal, alarms: dAlarms, lists: dLists, inbox: dInbox, cards: dCards, track: dTrack, mind: dMind, money: dMoney, ai: dAI, auto: dAuto, security: dSec, account: dAccount}[tab])();
    renderNav();
  }
  const on = (type, f) => { main['on' + type] = f; };   // one handler per event type for the tab on screen
  const act = (e, name) => { const b = e.target.closest('[data-act]'); return b && b.dataset.act === name ? b : null; };

  /* ---------- Today ---------- */
  function dToday() {
    const P = S('profile', {}), now = new Date(), h = now.getHours();
    const greet = (h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (P.name ? ', ' + esc(P.name.split(' ')[0]) : '');
    const up = []; for (let i = 0; i < 7; i++) { const d = addDays(today(), i); eventsOn(d).forEach(e => up.push([d, e])); }
    const al = S('alarms', []).filter(a => a.on && (!a.days.length || a.days.includes(now.getDay()))).sort((a, b) => a.time.localeCompare(b.time));
    const L = lists(), todo = L.find(l => l.id === 'todo') || L[0], shop = L.find(l => l.id === 'shop');
    const habits = S('track', []).filter(t => t.kind === 'habit');
    const due = cardsDue().length, K = A(), bad = K.inconsistencies ? K.inconsistencies() : [], rb = K.rated ? K.rated('b').length : 0, ra = K.rated ? K.rated('a').length : 0;
    const latest = window.News && News.months()[0], bd = birthdaysSoon(14), inbox = S('inbox', []);
    main.innerHTML = `<h1>${greet}</h1><p class="lede">${DOW[now.getDay()]}day, ${now.getDate()} ${MON[now.getMonth()]} ${now.getFullYear()}.</p>
      <div class="qa"><input class="in" id="cap" placeholder="Capture…" autocomplete="off"><select class="sel" id="capto" aria-label="Where it goes"><option value="inbox">Inbox</option><option value="todo">To-do</option><option value="shop">Shopping</option></select></div>
      <div class="dash">
        <div class="card"><h3>Recommended <a href="#personal/recs">All</a></h3>${recs().slice(0, 5).map(r => recRow(r, true)).join('') || '<div class="empty">Nothing pending.</div>'}</div>
        <div class="card"><h3>Coming up <a href="#personal/calendar">Calendar</a></h3>
          ${al.map(a => `<div class="li"><span class="t">⏰ ${t12(a.time)} <small>${esc(a.label || 'Alarm')}</small></span></div>`).join('')}
          ${up.slice(0, 8).map(([d, e]) => `<div class="li"><span class="t">${esc(e.t)}<small>${d === today() ? 'Today' : nice(d)} · ${t12(e.time)}</small></span></div>`).join('') || (al.length ? '' : '<div class="empty">Nothing in the next week.</div>')}
        </div>
        <div class="card"><h3>${esc(todo.n)} <a href="#personal/lists">All lists</a></h3>
          ${todo.items.filter(i => !i.done).slice(0, 8).map(i => `<label class="li"><input type="checkbox" data-act="tick" data-l="${todo.id}" data-id="${i.id}"><span class="t">${esc(i.t)}</span></label>`).join('') || '<div class="empty">Nothing to do. Add tasks above.</div>'}
          ${shop ? `<p class="note" style="margin:8px 0 0">${(n => n === 1 ? '1 thing' : n + ' things')(shop.items.filter(i => !i.done).length)} on the shopping list.</p>` : ''}
        </div>
        ${habits.length ? `<div class="card"><h3>Habits today <a href="#personal/track">Tracking</a></h3>${habits.map(t => `<label class="li"><input type="checkbox" data-act="habit" data-id="${t.id}"${(t.log || {})[today()] ? ' checked' : ''}><span class="t">${esc(t.n)}<small>${streak(t)} day streak</small></span></label>`).join('')}</div>` : ''}
        <div class="card"><h3>Flashcards <a href="#personal/cards">Open</a></h3><div class="big-n">${due}</div><p class="note">${due ? 'cards to review today' : 'Nothing due.'}</p>${due ? '<a class="btn" href="#personal/cards" style="margin-top:8px">Review now</a>' : ''}</div>
        <div class="card"><h3>Beliefs and actions <a href="#personal/mind">Details</a></h3>
          <p style="margin:0 0 6px;font-size:14px">${rb} belief and ${ra} action estimates saved.</p>
          ${bad.length ? `<p style="margin:0;color:var(--warm);font-size:14px">${bad.length} of your numbers contradict each other.</p><a class="ic" href="#personal/mind" style="margin-top:8px">See them</a>` : `<p class="note">${rb + ra ? 'No contradictions between your numbers.' : 'Give your own numbers in Beliefs → Yours and Acting → Yours, and they are checked against each other here.'}</p>`}
        </div>
        ${inbox.length ? `<div class="card"><h3>Inbox <a href="#personal/inbox">Sort it</a></h3><div class="big-n">${inbox.length}</div><p class="note">to sort</p></div>` : ''}
        ${latest ? `<div class="card"><h3>Current events <a href="#news">All months</a></h3><a href="#news/${latest.month}" style="display:block;font-size:14.5px;line-height:1.5">${esc(latest.headline)}</a><p class="note" style="margin:6px 0 0">${News.mlabel(latest.month)} · importance ${latest.importance}</p></div>` : ''}
        ${bd.length ? `<div class="card"><h3>Birthdays <a href="#people">People</a></h3>${bd.map(([p, n]) => `<a class="li" href="#people/${encodeURIComponent(p.id)}"><span class="t">${esc(p.n)}<small>${n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : 'In ' + n + ' days'}</small></span></a>`).join('')}</div>` : ''}
      </div>`;
    const cap = main.querySelector('#cap');
    cap.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !cap.value.trim()) return;
      const to = main.querySelector('#capto').value, t = cap.value.trim();
      if (to === 'inbox') { const I = S('inbox', []); I.unshift({id: uid(), t, at: Date.now()}); W('inbox', I); }
      else { const L2 = lists(), l = L2.find(x => x.id === to); l.items.unshift({id: uid(), t, done: false, at: Date.now()}); W('lists', L2); }
      toast('Saved to ' + main.querySelector('#capto').selectedOptions[0].text); draw(); main.querySelector('#cap').focus();
    });
    on('change', e => {
      const t = act(e, 'tick'); if (t) { const L2 = lists(), l = L2.find(x => x.id === t.dataset.l), i = l.items.find(x => x.id === t.dataset.id); i.done = t.checked; i.doneAt = Date.now(); W('lists', L2); setTimeout(draw, 250); }
      const h2 = act(e, 'habit'); if (h2) { const T = S('track', []), tr = T.find(x => x.id === h2.dataset.id); tr.log = tr.log || {}; if (h2.checked) tr.log[today()] = 1; else delete tr.log[today()]; W('track', T); draw(); }
    });
  }

  /* ---------- Calendar ---------- */
  function dCal() {
    const [y, m] = calMonth.split('-').map(Number), first = new Date(y, m - 1, 1), start = new Date(first); start.setDate(1 - first.getDay());
    const cells = []; for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); cells.push(ds(d)); }
    const evs = eventsOn(calSel);
    main.innerHTML = `<h1>Calendar</h1>
      <div class="tb" style="margin-top:0"><button class="ic" data-act="mprev">←</button><b style="font-size:17px;min-width:150px;text-align:center">${MON[m - 1]} ${y}</b><button class="ic" data-act="mnext">→</button><button class="ic" data-act="mtoday">Today</button>
        <span style="flex:1"></span><button class="ic" data-act="icsall">Add all to my calendar (.ics)</button>${notifBtn()}</div>
      <p class="note" style="margin:-4px 0 8px">Reminders appear while the app is open. For alerts on a locked phone, add events to your phone's calendar.</p>
      <div class="cal">${DOW.map(d => `<div class="dh">${d}</div>`).join('')}${cells.map(d => { const e = eventsOn(d); return `<div class="d${d.slice(0, 7) !== calMonth ? ' o' : ''}${d === today() ? ' today' : ''}${d === calSel ? ' sel' : ''}" data-act="day" data-d="${d}">${+d.slice(8)}${e.slice(0, 3).map(x => `<i>${esc(x.t)}</i>`).join('')}${e.length > 3 ? `<i>+${e.length - 3}</i>` : ''}</div>`; }).join('')}</div>
      <h2>${calSel === today() ? 'Today' : nice(calSel)}</h2>
      ${evs.map(e => `<div class="li"><span class="t"><b>${esc(e.t)}</b><small>${t12(e.time)}${e.dur && e.time ? ' · ' + e.dur + ' min' : ''}${e.rep ? ' · repeats ' + e.rep : ''}${e.alert != null && e.alert !== '' ? ' · reminder ' + (+e.alert ? e.alert + ' min before' : 'at the time') : ''}${e.notes ? ' · ' + esc(e.notes) : ''}</small></span><button class="ic" data-act="ics1" data-id="${e.id}">Add to my calendar</button><button class="x-btn" data-act="edel" data-id="${e.id}" aria-label="Delete">×</button></div>`).join('') || '<div class="empty">Nothing on this day.</div>'}
      <h2>Add an event</h2>
      <div class="card"><div class="pform">
        <div class="full"><label>What</label><input class="in" id="et" placeholder="Dentist, call Mum, project due…"></div>
        <div><label>Date</label><input class="in" id="ed" type="date" value="${calSel}"></div>
        <div><label>Time (leave empty for all day)</label><input class="in" id="etm" type="time"></div>
        <div><label>Length</label><select class="sel" id="edu" style="width:100%"><option value="15">15 min</option><option value="30">30 min</option><option value="60" selected>1 hour</option><option value="120">2 hours</option><option value="240">Half a day</option></select></div>
        <div><label>Repeats</label><select class="sel" id="erep" style="width:100%"><option value="">Never</option><option value="daily">Every day</option><option value="weekdays">Every weekday</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="yearly">Every year</option></select></div>
        <div><label>Reminder</label><select class="sel" id="eal" style="width:100%"><option value="">None</option><option value="0">At the time</option><option value="10" selected>10 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option><option value="1440">1 day before</option></select></div>
        <div><label>Notes</label><input class="in" id="en"></div>
      </div><div class="btns"><button class="btn" data-act="eadd">Add event</button></div></div>`;
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'mprev' || a === 'mnext') { const d = new Date(y, m - 1 + (a === 'mnext' ? 1 : -1), 1); calMonth = ds(d).slice(0, 7); draw(); }
      if (a === 'mtoday') { calSel = today(); calMonth = calSel.slice(0, 7); draw(); }
      if (a === 'day') { calSel = b.dataset.d; draw(); }
      if (a === 'eadd') {
        const t = main.querySelector('#et').value.trim(); if (!t) { main.querySelector('#et').focus(); return; }
        const ev = {id: uid(), t, date: main.querySelector('#ed').value || today(), time: main.querySelector('#etm').value, dur: +main.querySelector('#edu').value, rep: main.querySelector('#erep').value, alert: main.querySelector('#eal').value, notes: main.querySelector('#en').value.trim()};
        const E = S('events', []); E.push(ev); W('events', E); calSel = ev.date; calMonth = ev.date.slice(0, 7); toast('Event added'); draw();
      }
      if (a === 'edel') { if (!confirm('Delete this event' + (b.dataset.id && S('events', []).find(x => x.id === b.dataset.id).rep ? ' and all its repeats' : '') + '?')) return; W('events', S('events', []).filter(x => x.id !== b.dataset.id)); draw(); }
      if (a === 'ics1') { const ev = S('events', []).find(x => x.id === b.dataset.id); KStore.download(ev.t.replace(/[^\w\- ]+/g, '').slice(0, 40) + '.ics', ics([ev]), 'text/calendar'); }
      if (a === 'icsall') { const E = S('events', []); if (!E.length) return toast('No events yet'); KStore.download('knowledge-calendar.ics', ics(E), 'text/calendar'); }
      if (a === 'notif') askNotif();
    });
  }
  function ics(evs, alarms) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const e = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//knowledge//personal//EN', 'CALSCALE:GREGORIAN'];
    const RR = {daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY'};
    (evs || []).forEach(ev => {
      const d = ev.date.replace(/-/g, '');
      L.push('BEGIN:VEVENT', 'UID:' + ev.id + '@knowledge', 'DTSTAMP:' + stamp, 'SUMMARY:' + e(ev.t));
      if (ev.time) {
        const st = parseD(ev.date); const [h, mi] = ev.time.split(':').map(Number); st.setHours(h, mi);
        const en = new Date(st.getTime() + (ev.dur || 60) * 60000), f = x => ds(x).replace(/-/g, '') + 'T' + pad(x.getHours()) + pad(x.getMinutes()) + '00';
        L.push('DTSTART:' + f(st), 'DTEND:' + f(en));
      } else L.push('DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + addDays(ev.date, 1).replace(/-/g, ''));
      if (ev.rep && RR[ev.rep]) L.push('RRULE:' + RR[ev.rep]);
      if (ev.notes) L.push('DESCRIPTION:' + e(ev.notes));
      if (ev.alert !== '' && ev.alert != null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(ev.t), 'TRIGGER:-PT' + (+ev.alert) + 'M', 'END:VALARM');
      L.push('END:VEVENT');
    });
    (alarms || []).forEach(a => {
      const BD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
      let d = new Date(); const [h, mi] = a.time.split(':').map(Number); d.setHours(h, mi, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1);
      if (a.days.length) while (!a.days.includes(d.getDay())) d.setDate(d.getDate() + 1);
      const f = x => ds(x).replace(/-/g, '') + 'T' + pad(x.getHours()) + pad(x.getMinutes()) + '00';
      L.push('BEGIN:VEVENT', 'UID:alarm-' + a.id + '@knowledge', 'DTSTAMP:' + stamp, 'SUMMARY:⏰ ' + e(a.label || 'Alarm'), 'DTSTART:' + f(d), 'DTEND:' + f(new Date(d.getTime() + 5 * 60000)));
      if (a.days.length) L.push('RRULE:FREQ=WEEKLY;BYDAY=' + a.days.map(x => BD[x]).join(','));
      L.push('BEGIN:VALARM', 'ACTION:AUDIO', 'TRIGGER:PT0M', 'END:VALARM', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(a.label || 'Alarm'), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }
  const notifBtn = () => !('Notification' in window) ? '' : Notification.permission === 'granted' ? '<span class="note">Pop-up reminders on</span>' : Notification.permission === 'denied' ? '<span class="note">Pop-up reminders are blocked in your browser settings</span>' : '<button class="ic" data-act="notif">Turn on pop-up reminders</button>';
  function askNotif() { if (!('Notification' in window)) return; Notification.requestPermission().then(() => draw()); }

  /* ---------- Alarms ---------- */
  function dAlarms() {
    const AL = S('alarms', []).sort((a, b) => a.time.localeCompare(b.time));
    main.innerHTML = `<h1>Alarms</h1><p class="note" style="margin:0 0 12px">Alarms ring while the app is open with sound on. For alarms that must wake a locked phone, use <b>Add all to my phone</b> or your Clock app.</p>
      <div class="tb" style="margin-top:0">${notifBtn()}<button class="ic" data-act="test">Test the sound</button>${AL.length ? '<button class="ic" data-act="aics">Add all to my phone (.ics)</button>' : ''}</div>
      ${AL.map(a => `<div class="li"><input type="checkbox" data-act="aon" data-id="${a.id}"${a.on ? ' checked' : ''} aria-label="On"><span class="t"><b style="font-size:20px;font-weight:500">${t12(a.time)}</b><small>${esc(a.label || 'Alarm')} · ${a.days.length === 7 ? 'Every day' : a.days.length ? a.days.map(d => DOW[d]).join(' ') : 'Once'}</small></span><button class="x-btn" data-act="adel" data-id="${a.id}" aria-label="Delete">×</button></div>`).join('') || '<div class="empty">No alarms yet.</div>'}
      <h2>New alarm</h2>
      <div class="card"><div class="pform">
        <div><label>Time</label><input class="in" id="at" type="time" value="07:00"></div>
        <div><label>Label</label><input class="in" id="al" placeholder="Wake up, take medicine…"></div>
        <div class="full"><label>Repeat on</label><div class="chips" id="adays">${DOW.map((d, i) => `<button class="chip${i > 0 && i < 6 ? ' on' : ''}" data-d="${i}" type="button">${d}</button>`).join('')}</div><p class="note" style="margin-top:6px">No days picked means it rings once.</p></div>
      </div><div class="btns"><button class="btn" data-act="aadd">Add alarm</button></div></div>`;
    on('click', e => {
      const ch = e.target.closest('#adays .chip'); if (ch) ch.classList.toggle('on');
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'aadd') { const days = Array.from(main.querySelectorAll('#adays .chip.on')).map(x => +x.dataset.d); const X = S('alarms', []); X.push({id: uid(), time: main.querySelector('#at').value || '07:00', label: main.querySelector('#al').value.trim(), days, on: true}); W('alarms', X); toast('Alarm set'); draw(); }
      if (a === 'adel') { W('alarms', S('alarms', []).filter(x => x.id !== b.dataset.id)); draw(); }
      if (a === 'test') beep(3);
      if (a === 'notif') askNotif();
      if (a === 'aics') KStore.download('knowledge-alarms.ics', ics([], S('alarms', []).filter(x => x.on)), 'text/calendar');
    });
    on('change', e => { const b = act(e, 'aon'); if (b) { const X = S('alarms', []); X.find(x => x.id === b.dataset.id).on = b.checked; W('alarms', X); renderNav(); } });
  }
  let actx = null;
  function beep(n) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      for (let i = 0; i < n; i++) [0, 0.25].forEach(off => {
        const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * 1 + off;
        o.frequency.value = 880; o.type = 'sine'; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.25, t0 + 0.02); g.gain.linearRampToValueAtTime(0, t0 + 0.2);
        o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + 0.22);
      });
    } catch (e) {}
  }

  /* reminders and alarms, checked every 20 seconds while the app is open */
  function notify(title, body) {
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(title, {body, icon: 'icons/icon-192.png', tag: title + body}));
        else new Notification(title, {body, icon: 'icons/icon-192.png'});
      }
    } catch (e) {}
    toast(title + (body ? ' · ' + body : ''));
  }
  function tick() {
    if (!window.KStore) return;
    const now = new Date(), fired = KStore.get('fired', {}), key0 = today();
    let changed = false;
    for (const d of [today(), addDays(today(), 1)]) for (const ev of eventsOn(d)) {
      if (ev.alert === '' || ev.alert == null) continue;
      const at = parseD(d); if (ev.time) { const [h, m] = ev.time.split(':').map(Number); at.setHours(h, m); } else at.setHours(9, 0);
      const fire = at.getTime() - (+ev.alert) * 60000, k = ev.id + '@' + d;
      if (now >= fire && now - fire < 15 * 60000 && !fired[k]) { fired[k] = 1; changed = true; notify(ev.t, (ev.time ? t12(ev.time) : 'Today') + (ev.notes ? ' · ' + ev.notes : '')); }
    }
    const hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
    const AL = KStore.get('alarms', []);
    let alChanged = false;
    for (const a of AL) {
      if (!a.on || a.time !== hm) continue;
      if (a.days.length && !a.days.includes(now.getDay())) continue;
      const k = 'al' + a.id + '@' + key0 + hm; if (fired[k]) continue;
      fired[k] = 1; changed = true; ring(a);
      if (!a.days.length) { a.on = false; alChanged = true; }
    }
    if (alChanged) KStore.set('alarms', AL);
    if (changed) { Object.keys(fired).forEach(k => { if (k.split('@')[1] < addDays(key0, -3)) delete fired[k]; }); KStore.set('fired', fired); }
  }
  function ring(a) {
    notify('⏰ ' + (a.label || 'Alarm'), t12(a.time));
    let n = 0; const iv = setInterval(() => { beep(2); if (++n > 20) stop(); }, 2000); beep(2);
    const pop = document.createElement('div'); pop.className = 'alarm-pop';
    pop.innerHTML = `<div class="card"><div class="big-n">${t12(a.time)}</div><p style="font-size:18px">${esc(a.label || 'Alarm')}</p><div class="btns" style="justify-content:center"><button class="btn" data-x="stop">Stop</button><button class="btn g" data-x="snooze">Snooze 9 min</button></div></div>`;
    document.body.appendChild(pop);
    function stop() { clearInterval(iv); pop.remove(); }
    pop.addEventListener('click', e => {
      const x = e.target.dataset.x; if (!x) return; stop();
      if (x === 'snooze') { const t = new Date(Date.now() + 9 * 60000); const X = KStore.get('alarms', []); X.push({id: uid(), time: pad(t.getHours()) + ':' + pad(t.getMinutes()), label: (a.label || 'Alarm') + ' (snoozed)', days: [], on: true}); KStore.set('alarms', X); }
    });
  }
  setInterval(tick, 20000); setTimeout(tick, 3000);

  /* ---------- Lists ---------- */
  function dLists() {
    const L = lists(); if (!listSel || !L.find(l => l.id === listSel)) listSel = L[0].id;
    const l = L.find(x => x.id === listSel), open = l.items.filter(i => !i.done), done = l.items.filter(i => i.done);
    main.innerHTML = `<h1>Lists</h1>
      <div class="tb" style="margin-top:0"><div class="chips">${L.map(x => `<button class="chip${x.id === listSel ? ' on' : ''}" data-act="lsel" data-id="${x.id}">${esc(x.n)}<span class="c">${x.items.filter(i => !i.done).length}</span></button>`).join('')}<button class="chip" data-act="lnew">+ New list</button></div></div>
      <div class="qa"><input class="in" id="li" placeholder="Add to ${esc(l.n)}…" autocomplete="off"><button class="btn" data-act="ladd">Add</button></div>
      ${open.map(i => item(i)).join('') || '<div class="empty">Nothing here yet.</div>'}
      ${done.length ? `<h2>Done · ${done.length}</h2>${done.map(i => item(i)).join('')}` : ''}
      <div class="btns">${done.length ? '<button class="ic" data-act="lclear">Clear done</button>' : ''}<button class="ic" data-act="lcopy">Copy the list</button><button class="ic" data-act="lren">Rename</button>${L.length > 1 ? '<button class="ic" data-act="ldel">Delete this list</button>' : ''}</div>`;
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
      if (a === 'lclear') { cur.items = cur.items.filter(i => !i.done); W('lists', L2); draw(); }
      if (a === 'lcopy') { const t = cur.n + '\n' + cur.items.filter(i => !i.done).map(i => '- ' + i.t).join('\n'); navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast('Copied'), () => {}); }
      if (a === 'idel') { cur.items = cur.items.filter(i => i.id !== b.dataset.id); W('lists', L2); draw(); }
    });
    on('change', e => { const b = act(e, 'itick'); if (b) { const L2 = lists(), i = L2.find(x => x.id === listSel).items.find(x => x.id === b.dataset.id); i.done = b.checked; i.doneAt = Date.now(); W('lists', L2); setTimeout(draw, 200); } });
  }
  const item = i => `<div class="li${i.done ? ' done' : ''}"><input type="checkbox" data-act="itick" data-id="${i.id}"${i.done ? ' checked' : ''} aria-label="Done"><span class="t">${esc(i.t)}</span><button class="x-btn" data-act="idel" data-id="${i.id}" aria-label="Delete">×</button></div>`;

  /* ---------- Inbox & notes ---------- */
  function dInbox() {
    const I = S('inbox', []), N = S('notes', []);
    const ql = noteQ.toLowerCase();
    const notes = N.filter(n => !ql || (n.title + ' ' + n.body).toLowerCase().includes(ql)).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at);
    const cur = N.find(n => n.id === noteSel);
    main.innerHTML = `<h1>Inbox & notes</h1>
      <div class="qa"><input class="in" id="ii" placeholder="Capture…" autocomplete="off"></div>
      <h2>Inbox · ${I.length}</h2>
      ${I.map(x => `<div class="li"><span class="t">${esc(x.t)}<small>${new Date(x.at).toLocaleString()}</small></span><button class="ic" data-act="to" data-to="todo" data-id="${x.id}">To-do</button><button class="ic" data-act="to" data-to="shop" data-id="${x.id}">Shopping</button><button class="ic" data-act="to" data-to="note" data-id="${x.id}">Note</button><button class="ic" data-act="to" data-to="cal" data-id="${x.id}">Calendar</button><button class="x-btn" data-act="idel" data-id="${x.id}" aria-label="Delete">×</button></div>`).join('') || '<div class="empty">Inbox empty.</div>'}
      <h2>Notes · ${N.length}</h2>
      <div class="tb" style="margin-top:0"><input class="in grow" id="nq" type="search" placeholder="Search notes" value="${esc(noteQ)}"><button class="btn" data-act="nnew">New note</button></div>
      ${cur ? `<div class="card" style="margin-bottom:12px"><input class="in" id="ntitle" value="${esc(cur.title)}" placeholder="Title" style="width:100%;font-size:17px;font-weight:500;margin-bottom:8px"><textarea class="ta" id="nbody" rows="12" placeholder="Write…">${esc(cur.body)}</textarea>
        <div class="btns"><span class="note" id="nst">Saved as you type.</span><button class="ic" data-act="npin">${cur.pin ? 'Unpin' : 'Pin to top'}</button><button class="ic" data-act="ncards">Make flashcards from it</button><button class="ic" data-act="nclose">Close</button><button class="ic" data-act="ndel">Delete</button></div></div>` : ''}
      ${notes.map(n => `<div class="li" data-act="nopen" data-id="${n.id}" style="cursor:pointer"><span class="t">${n.pin ? '📌 ' : ''}<b>${esc(n.title || 'Untitled')}</b><small>${esc((n.body || '').slice(0, 140))}</small></span><small class="note">${new Date(n.at).toLocaleDateString()}</small></div>`).join('') || '<div class="empty">No notes yet.</div>'}`;
    main.querySelector('#ii').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.value.trim()) { const I2 = S('inbox', []); I2.unshift({id: uid(), t: e.target.value.trim(), at: Date.now()}); W('inbox', I2); draw(); main.querySelector('#ii').focus(); } });
    main.querySelector('#nq').addEventListener('input', e => { noteQ = e.target.value; const p = e.target.selectionStart; draw(); const q = main.querySelector('#nq'); q.focus(); q.setSelectionRange(p, p); });
    let deb = 0;
    const saveNote = () => { const N2 = S('notes', []), n = N2.find(x => x.id === noteSel); if (!n) return; n.title = main.querySelector('#ntitle').value; n.body = main.querySelector('#nbody').value; n.at = Date.now(); W('notes', N2); const s = main.querySelector('#nst'); if (s) s.textContent = 'Saved'; };
    on('input', e => { if (e.target.id === 'ntitle' || e.target.id === 'nbody') { clearTimeout(deb); deb = setTimeout(saveNote, 400); } });
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'to') {
        const I2 = S('inbox', []), x = I2.find(y => y.id === b.dataset.id); W('inbox', I2.filter(y => y.id !== x.id));
        if (b.dataset.to === 'note') { const N2 = S('notes', []); const n = {id: uid(), title: x.t.slice(0, 60), body: x.t.length > 60 ? x.t : '', at: Date.now()}; N2.unshift(n); W('notes', N2); noteSel = n.id; }
        else if (b.dataset.to === 'cal') { location.hash = 'personal/calendar'; setTimeout(() => { const t = document.querySelector('#et'); if (t) { t.value = x.t; t.focus(); t.scrollIntoView({block: 'center'}); } }, 60); return; }
        else { const L = lists(); L.find(l => l.id === b.dataset.to).items.unshift({id: uid(), t: x.t, done: false, at: Date.now()}); W('lists', L); toast('Moved'); }
        draw();
      }
      if (a === 'idel') { W('inbox', S('inbox', []).filter(y => y.id !== b.dataset.id)); draw(); }
      if (a === 'nnew') { const N2 = S('notes', []); const n = {id: uid(), title: '', body: '', at: Date.now()}; N2.unshift(n); W('notes', N2); noteSel = n.id; draw(); main.querySelector('#ntitle').focus(); }
      if (a === 'nopen') { saveNoteIfOpen(); noteSel = b.dataset.id; draw(); main.scrollIntoView(); }
      if (a === 'nclose') { saveNote(); noteSel = null; draw(); }
      if (a === 'npin') { saveNote(); const N2 = S('notes', []), n = N2.find(x => x.id === noteSel); n.pin = !n.pin; W('notes', N2); draw(); }
      if (a === 'ndel') { if (confirm('Delete this note? This cannot be undone.')) { W('notes', S('notes', []).filter(x => x.id !== noteSel)); noteSel = null; draw(); } }
      if (a === 'ncards') { saveNote(); const n = S('notes', []).find(x => x.id === noteSel); const made = cardsFromText(n.body, n.title || 'Notes'); toast(made ? made + ' cards made' : 'Write lines like "question :: answer" to make cards'); }
    });
    function saveNoteIfOpen() { if (noteSel && main.querySelector('#ntitle')) saveNote(); }
  }

  /* ---------- Flashcards (SM-2 spaced repetition) ---------- */
  const CD = () => S('cards', {decks: [], cards: []});
  function deckId(C, name) { let d = C.decks.find(x => x.n.toLowerCase() === name.toLowerCase()); if (!d) { d = {id: uid(), n: name}; C.decks.push(d); } return d.id; }
  function addCards(pairs, deckName) {
    const C = CD(), id = deckId(C, deckName), have = new Set(C.cards.map(c => c.deck + '|' + c.f));
    let n = 0; pairs.forEach(([f, b]) => { if (!f || !b || have.has(id + '|' + f)) return; C.cards.push({id: uid(), deck: id, f, b, ef: 2.5, iv: 0, reps: 0, due: Date.now(), at: Date.now()}); n++; });
    W('cards', C); return n;
  }
  function cardsFromText(t, deck) {
    const pairs = String(t || '').split('\n').map(l => l.split(/\s*(?:::|\t|\s;\s)\s*/)).filter(p => p.length >= 2).map(p => [p[0].trim(), p.slice(1).join(' ').trim()]);
    return pairs.length ? addCards(pairs, deck) : 0;
  }
  function grade(c, g) {     // g: 1 again, 3 hard, 4 good, 5 easy
    const day = 864e5, sod = () => { const d = new Date(); d.setHours(4, 0, 0, 0); return d.getTime(); };
    if (g < 3) { c.reps = 0; c.iv = 0; c.due = Date.now() + 60000; c.ef = Math.max(1.3, c.ef - 0.2); return; }
    c.reps += 1;
    c.iv = c.reps === 1 ? (g === 5 ? 3 : 1) : c.reps === 2 ? (g === 3 ? 3 : 6) : Math.round(c.iv * c.ef * (g === 3 ? 0.8 : g === 5 ? 1.3 : 1));
    c.ef = Math.max(1.3, c.ef + (0.1 - (5 - g) * (0.08 + (5 - g) * 0.02)));
    c.due = sod() + c.iv * day;
  }
  function dCards() {
    const C = CD(), now = Date.now();
    const inDeck = c => deckSel === 'all' || c.deck === deckSel;
    const due = C.cards.filter(c => inDeck(c) && c.due <= now).sort((a, b) => a.due - b.due);
    if (review) {
      const c = C.cards.find(x => x.id === review.id);
      if (!c) { review = null; return dCards(); }
      main.innerHTML = `<h1>Review</h1><p class="note" style="margin:0 0 12px">${due.length} left today</p>
        <div class="fc"><div class="q">${esc(c.f)}</div>${review.show ? `<div class="a">${esc(c.b).replace(/\n/g, '<br>')}</div>` : ''}</div>
        <div class="btns" style="justify-content:center">${review.show
          ? `<div class="grade"><button class="btn g" data-g="1">Again<small>soon</small></button><button class="btn g" data-g="3">Hard<small>${nextIv(c, 3)}</small></button><button class="btn" data-g="4">Good<small>${nextIv(c, 4)}</small></button><button class="btn g" data-g="5">Easy<small>${nextIv(c, 5)}</small></button></div>`
          : '<button class="btn" data-act="show">Show answer (space)</button>'}<button class="ic" data-act="stop">Stop</button></div>`;
      on('click', e => {
        const g = e.target.closest('[data-g]'); if (g) return doGrade(+g.dataset.g);
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'show') { review.show = true; dCards(); }
        if (b.dataset.act === 'stop') { review = null; draw(); }
      });
      return;
    }
    const counts = {}; C.cards.forEach(c => { counts[c.deck] = counts[c.deck] || [0, 0]; counts[c.deck][0]++; if (c.due <= now) counts[c.deck][1]++; });
    main.innerHTML = `<h1>Flashcards</h1><p class="note" style="margin:0 0 12px">Spaced repetition (SM-2): each card returns just before you would forget it.</p>
      <div class="tb" style="margin-top:0"><div class="chips"><button class="chip${deckSel === 'all' ? ' on' : ''}" data-act="deck" data-id="all">All decks<span class="c">${C.cards.length}</span></button>${C.decks.map(d => `<button class="chip${deckSel === d.id ? ' on' : ''}" data-act="deck" data-id="${d.id}">${esc(d.n)}<span class="c">${(counts[d.id] || [0])[0]}</span></button>`).join('')}</div></div>
      <div class="card" style="display:flex;align-items:center;gap:18px;flex-wrap:wrap"><div><div class="big-n">${due.length}</div><span class="note">due now</span></div>${due.length ? '<button class="btn" data-act="start">Start review</button>' : '<span class="note">Nothing due.</span>'}</div>
      <h2>Add a card</h2>
      <div class="card"><div class="pform">
        <div><label>Front (question)</label><textarea class="ta" id="cf" rows="3"></textarea></div>
        <div><label>Back (answer)</label><textarea class="ta" id="cb" rows="3"></textarea></div>
        <div><label>Deck</label><input class="in" id="cdk" list="decks" value="${esc((C.decks.find(d => d.id === deckSel) || {n: 'General'}).n)}"><datalist id="decks">${C.decks.map(d => `<option>${esc(d.n)}</option>`).join('')}</datalist></div>
      </div><div class="btns"><button class="btn" data-act="cadd">Add card</button></div></div>
      <h2>Add many at once</h2>
      <div class="card"><textarea class="ta" id="cbulk" rows="5" placeholder="One card per line: question :: answer  (a tab between them also works, so you can paste from a spreadsheet)"></textarea><div class="btns"><button class="ic" data-act="bulk">Add these cards</button></div></div>
      <h2>Learn from this site</h2>
      <div class="card"><p class="note" style="margin:0 0 8px">Cards that ask how likely a belief or action is; the site's number and reasoning on the back.</p>
        <div class="btns" style="margin-top:0"><button class="ic" data-act="fromb" data-p="b">20 beliefs</button><button class="ic" data-act="fromb" data-p="a">20 actions</button></div></div>
      ${C.cards.filter(inDeck).length ? `<h2>Cards · ${C.cards.filter(inDeck).length}</h2>${C.cards.filter(inDeck).slice(0, 200).map(c => `<div class="li"><span class="t">${esc(c.f)}<small>${esc(c.b.slice(0, 120))} · next ${c.due <= now ? 'now' : new Date(c.due).toLocaleDateString()}</small></span><button class="x-btn" data-act="cdel" data-id="${c.id}" aria-label="Delete">×</button></div>`).join('')}${deckSel !== 'all' ? '<div class="btns"><button class="ic" data-act="ddel">Delete this deck</button></div>' : ''}` : ''}`;
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'deck') { deckSel = b.dataset.id; draw(); }
      if (a === 'start' && due.length) { review = {id: due[0].id, show: false}; dCards(); }
      if (a === 'cadd') { const f = main.querySelector('#cf').value.trim(), bk = main.querySelector('#cb').value.trim(); if (!f || !bk) return toast('Fill in both sides'); addCards([[f, bk]], main.querySelector('#cdk').value.trim() || 'General'); toast('Card added'); draw(); }
      if (a === 'bulk') { const n = cardsFromText(main.querySelector('#cbulk').value, (C.decks.find(d => d.id === deckSel) || {n: 'General'}).n); toast(n ? n + ' cards added' : 'No lines with "question :: answer" found'); if (n) draw(); }
      if (a === 'fromb') {
        const K = A(); if (!K.ORD) return;
        const part = b.dataset.p, have = new Set(CD().cards.map(c => c.f));
        const ids = K.ORD[part].filter(id => !have.has(q(K.B[id]))).sort(() => Math.random() - 0.5).slice(0, 20);
        const n = addCards(ids.map(id => [q(K.B[id]), back(K.B[id])]), part === 'a' ? 'Actions' : 'Beliefs');
        toast(n + ' cards added'); draw();
      }
      if (a === 'cdel') { const C2 = CD(); C2.cards = C2.cards.filter(c => c.id !== b.dataset.id); W('cards', C2); draw(); }
      if (a === 'ddel') { if (!confirm('Delete this deck and all its cards?')) return; const C2 = CD(); C2.cards = C2.cards.filter(c => c.deck !== deckSel); C2.decks = C2.decks.filter(d => d.id !== deckSel); W('cards', C2); deckSel = 'all'; draw(); }
    });
    const q = b => (b.part === 'a' ? 'How likely is this to help most people? ' : 'How likely is this? ') + b.t;
    const back = b => { const K = A(), s = K.plain ? K.plain(b.s || '') : ''; return (K.fmt ? K.fmt(b.p) : b.p + '%') + (s ? ' — ' + (s.length > 260 ? s.slice(0, 257).replace(/\s+\S*$/, '') + '…' : s) : ''); };
  }
  function nextIv(c, g) { const x = Object.assign({}, c); grade(x, g); const d = Math.round((x.due - Date.now()) / 864e5); return d <= 0 ? 'today' : d === 1 ? '1 day' : d < 31 ? d + ' days' : Math.round(d / 30) + ' mo'; }
  function doGrade(g) {
    const C = CD(), c = C.cards.find(x => x.id === review.id); grade(c, g); W('cards', C);
    const now = Date.now(), next = C.cards.filter(x => (deckSel === 'all' || x.deck === deckSel) && x.due <= now).sort((a, b) => a.due - b.due)[0];
    review = next ? {id: next.id, show: false} : null;
    if (!next) toast('Done for today');
    draw();
  }
  document.addEventListener('keydown', e => {
    if (!review || tab !== 'cards' || (e.target.closest && e.target.closest('input,textarea'))) return;
    if (e.key === ' ' && !review.show) { e.preventDefault(); review.show = true; dCards(); }
    else if (review.show && '1234'.includes(e.key)) doGrade([1, 3, 4, 5]['1234'.indexOf(e.key)]);
  });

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
    const allC = K.CONS.b.concat(K.CONS.a, K.CONS.ab), checked = tot(allC);
    const row = ([t, a, b]) => `<div class="updrow"><span><a class="bl" href="#${a}">${K.esc(K.B[a].t)}</a> <span class="mut">${K.relText(t)}</span> <a class="bl" href="#${b}">${K.esc(K.B[b].t)}</a></span><span class="chg">you: <b style="color:${K.pc(K.myP(a))}">${K.fmt(K.myP(a))}</b> · <b style="color:${K.pc(K.myP(b))}">${K.fmt(K.myP(b))}</b></span><span class="w">${t === 'imp' ? 'The first should not be more likely than the second.' : t === 'ex' ? 'They cannot both be true, so together they should add up to at most 100%.' : 'Exactly one is true, so they should add up to 100%.'}</span></div>`;
    const dis = rb.concat(ra).map(id => [id, Math.abs(Math.log(Math.max(.001, K.myP(id) / 100) / Math.max(.001, 1 - K.myP(id) / 100)) - Math.log(Math.max(.001, K.B[id].p / 100) / Math.max(.001, 1 - K.B[id].p / 100)))]).sort((a, b) => b[1] - a[1]).slice(0, 12).filter(x => x[1] > 0.7);
    main.innerHTML = `<h1>Beliefs & actions</h1><p class="note" style="margin:0 0 12px">Your estimates from Predictions → Yours (beliefs and actions), checked against each other.</p>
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
      ['Review subscriptions twice a year', 'Add a repeating calendar event (Calendar tab) on 1 January and 1 July: cancel what you do not use.'],
      ['Alerts for big or strange payments', 'In your bank app, turn on alerts for any payment over an amount you choose, and for low balance.']]],
    ['Health', [
      ['Medicine reminders', 'iPhone: Health app → Medications. Android: Google Clock alarms or your pharmacy\'s app. Or an Alarm here.'],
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
      ['A weekly review', 'A repeating Friday event: empty the inbox (this app and email), plan next week.']]],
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
      ['Flashcards every morning', 'A daily alarm or habit: five minutes of flashcards.'],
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
    main.innerHTML = `<h1>Passwords & security</h1><p class="note" style="margin:0 0 12px">Passwords are not stored in this app. Use an audited password manager.</p>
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
        <p class="note" id="pst" style="margin:8px 0 0">Saved on this device${user ? ' and synced to your account' : ''}. Do not store card numbers, ID numbers or passwords.</p></div>
      <h2>Sign in and sync</h2>
      <div class="card">
        ${user ? `<div class="okbox" style="margin-top:0">Signed in as <b>${esc(user.email)}</b>. ${st === 'syncing' ? 'Syncing…' : st === 'error' ? 'The last sync failed; it will retry.' : ls ? 'Last synced ' + new Date(ls).toLocaleString() + '.' : ''}</div><div class="btns"><button class="btn" data-act="sync">Sync now</button><button class="btn g" data-act="out">Sign out</button></div>`
        : conf ? `<p class="note" style="margin:0 0 10px">A sign-in link is emailed to you; no password. The first sign-in creates the account.</p><div class="qa" style="margin:0"><input class="in" id="em" type="email" autocomplete="email" placeholder="you@example.com" value="${esc(P.email || '')}"><button class="btn" data-act="in">Send sign-in link</button></div><p class="note" id="inmsg"></p>`
        : `<p class="note" style="margin:0 0 8px">Accounts are not set up for this copy of the site. Create a free Supabase project, run the setup script and paste its URL and public key here (steps in the README). Until then, data stays on this device; move it with a backup file.</p>
           <div class="pform"><div><label>Supabase project URL</label><input class="in" id="sbu" placeholder="https://xxxx.supabase.co"></div><div><label>Anon public key</label><input class="in" id="sbk" placeholder="eyJ…"></div></div><div class="btns"><button class="ic" data-act="cfg">Save and switch on accounts</button><a class="ic" href="https://github.com/seanhoff561/knowledge#accounts-and-sync" target="_blank" rel="noopener">Setup steps ↗</a></div>`}
      </div>
      <h2>Backup</h2>
      <div class="card"><p class="note" style="margin:0 0 8px">Everything in one file: profile, people, lists, notes, calendar, alarms, flashcards, tracking and your estimates.</p>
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
        <p class="note" style="margin-top:10px">Address: <a class="lk" href="https://seanhoff561.github.io/knowledge/">seanhoff561.github.io/knowledge</a></p></div>
      <h2>Reminders</h2>
      <div class="card"><div class="btns" style="margin-top:0">${notifBtn()}</div><p class="note" style="margin-top:8px">Pop-ups work while the app is open. For alerts on a locked phone, use the .ics export in Calendar and Alarms.</p></div>
      <h2>Start over</h2>
      <div class="card"><p class="note" style="margin:0 0 8px">Removes everything saved on this device. An account copy stays.</p><button class="ic" data-act="wipe">Clear this device</button></div>`;
    let deb = 0;
    on('input', e => { const k = e.target.dataset.p; if (!k) return; clearTimeout(deb); deb = setTimeout(() => { const P2 = S('profile', {}); main.querySelectorAll('[data-p]').forEach(i => { P2[i.dataset.p] = i.value.trim(); }); W('profile', P2); const s = main.querySelector('#pst'); if (s) s.textContent = 'Saved.'; }, 400); });
    on('change', e => {
      if (e.target.id !== 'imp' || !e.target.files[0]) return;
      KStore.importFile(e.target.files[0], true).then(n => { toast(n ? n + ' items restored' : 'Nothing newer in that file'); draw(); }).catch(err => alert(err.message));
    });
    on('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'exp') KStore.exportFile();
      if (a === 'in') { const em = main.querySelector('#em').value.trim(), msg = main.querySelector('#inmsg'); if (!/^\S+@\S+\.\S+$/.test(em)) { msg.textContent = 'Enter a valid email.'; return; } msg.textContent = 'Sending…'; ac.signIn(em).then(() => { msg.textContent = 'Check your email for the sign-in link. Open it on this device.'; }).catch(err => { msg.textContent = 'Could not send it: ' + err.message; }); }
      if (a === 'out') ac.signOut().then(draw);
      if (a === 'sync') { ac.sync().then(draw); toast('Syncing'); }
      if (a === 'cfg') { const u = main.querySelector('#sbu').value.trim(), k = main.querySelector('#sbk').value.trim(); if (!/^https:\/\/.+/.test(u) || k.length < 20) return toast('Paste both the URL and the anon key'); ac.setConfig(u, k).then(() => { toast('Accounts switched on'); draw(); }).catch(err => alert(err.message)); }
      if (a === 'install' && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; draw(); }); }
      if (a === 'notif') askNotif();
      if (a === 'wipe') { if (!confirm('Remove everything this app saved on this device? Download a backup first if you might want it. This cannot be undone.')) return; KStore.keys().forEach(k => localStorage.removeItem(k)); ['knowledge.meta', 'knowledge.sync'].forEach(k => localStorage.removeItem(k)); location.reload(); }
    });
  }
  if (window.KStore) KStore.onChange(w => { if (w === 'status' && tab === 'account' && main && el && el.contains(main) && document.getElementById('v-personal').classList.contains('on')) dAccount(); });

  /* ---------- Recommended ---------- */
  function recs() {
    const R = Object.assign({done: {}, no: {}}, S('recs', {})), C = S('checks', {}), K = A(), out = [];
    const off = id => R.done[id] || R.no[id];
    const due = cardsDue().length; if (due) out.push({k: 'Today', t: `Review ${due} flashcard${due === 1 ? '' : 's'}`, href: '#personal/cards'});
    const ib = S('inbox', []).length; if (ib) out.push({k: 'Today', t: `Sort ${ib} inbox item${ib === 1 ? '' : 's'}`, href: '#personal/inbox'});
    const bad = K.inconsistencies ? K.inconsistencies().length : 0; if (bad) out.push({k: 'Your numbers', t: `Resolve ${bad} contradiction${bad === 1 ? '' : 's'} in your estimates`, href: '#personal/mind'});
    SEC.filter(([t]) => !C['sec:' + t] && !off('sec:' + t)).slice(0, 2).forEach(([t, h]) => out.push({id: 'sec:' + t, check: 1, k: 'Security', t, d: h, href: '#personal/security'}));
    AUTO.flatMap(([g, xs]) => xs.map(([t, h]) => [g, t, h])).filter(([, t]) => !C['auto:' + t] && !off('auto:' + t)).slice(0, 2).forEach(([g, t, h]) => out.push({id: 'auto:' + t, check: 1, k: 'Automate · ' + g, t, d: h, href: '#personal/auto'}));
    if (window.News) { const m = News.months()[0]; if (m && !off('news:' + m.month)) out.push({id: 'news:' + m.month, k: 'Read', t: News.mlabel(m.month) + ': ' + m.headline, href: '#news/' + m.month}); }
    if (K.ORD) {
      const seen = new Set();
      // habits from the site's schedule first (daily, weekly, monthly, yearly, automation), then any action
      const Sd = (K.D && K.D.schedule) || {}, sched = new Set();
      (Sd.daily || []).forEach(r => (r[3] || []).forEach(id => sched.add(id)));
      ['weekly', 'monthly', 'yearly', 'automate'].forEach(k => (Sd[k] || []).forEach(r => (r[2] || []).forEach(id => sched.add(id))));
      K.ORD.a.filter(id => K.B[id]).sort((a, b) => (sched.has(b) - sched.has(a)) || K.B[b].p - K.B[a].p).forEach(id => {
        const b = K.B[id]; if (off('a:' + id) || seen.has(b.c) || seen.size >= 8) return;
        seen.add(b.c); out.push({id: 'a:' + id, k: K.CAT[b.c].n + ' · ' + K.fmt(b.p) + ' likely to help', t: b.t, href: '#' + id});
      });
      if (K.rated('b').length < 20 && !off('rate-b')) out.push({id: 'rate-b', k: 'Calibrate', t: 'Give your own numbers for 10 beliefs', href: '#yours'});
    }
    return out;
  }
  const recRow = (r, short) => `<div class="li"><span class="t"><a href="${r.href}">${esc(r.t)}</a><small>${esc(r.k)}${r.d && !short ? ' · ' + esc(r.d) : ''}</small></span>${r.id ? `<button class="ic" data-rec="done" data-id="${esc(r.id)}">${r.check ? 'Done' : r.id.startsWith('a:') ? 'Doing it' : 'Done'}</button><button class="x-btn" data-rec="no" data-id="${esc(r.id)}" title="Not for me" aria-label="Dismiss">×</button>` : ''}</div>`;
  function markRec(id, how) {
    if (how === 'done' && (id.startsWith('sec:') || id.startsWith('auto:'))) { const C = S('checks', {}); C[id] = Date.now(); W('checks', C); return; }
    const R = Object.assign({done: {}, no: {}}, S('recs', {})); R[how][id] = Date.now(); W('recs', R);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-rec]'); if (!b || !main || !main.contains(b)) return;
    markRec(b.dataset.id, b.dataset.rec); draw();
  });
  function dRecs() {
    const all = recs(), R = Object.assign({done: {}, no: {}}, S('recs', {})), K = A();
    const doing = Object.keys(R.done).filter(id => id.startsWith('a:') && K.B && K.B[id.slice(2)]);
    main.innerHTML = `<h1>Recommended</h1>
      ${all.map(r => recRow(r)).join('') || '<div class="empty">Nothing pending.</div>'}
      ${doing.length ? `<h2>Doing · ${doing.length}</h2>${doing.map(id => `<div class="li"><span class="t"><a href="#${id.slice(2)}">${esc(K.B[id.slice(2)].t)}</a></span><button class="x-btn" data-undo="${esc(id)}" aria-label="Remove">×</button></div>`).join('')}` : ''}
      ${Object.keys(R.no).length ? `<div class="btns"><button class="ic" data-act="reset">Show the ${Object.keys(R.no).length} dismissed again</button></div>` : ''}`;
    on('click', e => {
      const u = e.target.closest('[data-undo]'); if (u) { const R2 = Object.assign({done: {}, no: {}}, S('recs', {})); delete R2.done[u.dataset.undo]; W('recs', R2); draw(); }
      if (act(e, 'reset')) { const R2 = Object.assign({done: {}, no: {}}, S('recs', {})); R2.no = {}; W('recs', R2); draw(); }
    });
  }

  /* ---------- first visit ---------- */
  function welcome() {
    if (!window.KStore || KStore.get('welcomed', 0)) return;
    const K = A(), nb = K.ORD ? K.ORD.b.length : '', na = K.ORD ? K.ORD.a.length : '';
    const d = document.createElement('div'); d.className = 'alarm-pop wel';
    d.innerHTML = `<div class="card" role="dialog" aria-label="Welcome">
      <h2 style="font-family:var(--serif);font-style:italic;font-weight:400;font-size:30px;margin:0 0 4px">knowledge</h2>
      <p class="note" style="margin:0 0 14px;font-size:13.5px">What is known, how likely it is, and what to do about it, with your own day organised alongside.</p>
      <dl class="wdl">
        <dt>Personal</dt><dd>Today, calendar, alarms, lists, notes, flashcards, tracking, and what to buy and use.</dd>
        <dt>Current events</dt><dd>Each month's main stories, judged for truth; charities; AI models.</dd>
        <dt>Predictions</dt><dd>${nb} beliefs and ${na} actions, each with a probability, evidence and logical links; plus the largest betting markets.</dd>
        <dt>Markets</dt><dd>Stocks, bonds, currencies, commodities and crypto, with daily to yearly changes.</dd>
        <dt>People</dt><dd>Influential people and your own contacts.</dd>
        <dt>Explore</dt><dd>The globe and timeline from the Big Bang to the far future; click a country for its key facts. Graph: 4,500 linked topics.</dd>
      </dl>
      <p style="font-size:13.5px;line-height:1.6;margin:14px 0 0;color:var(--ink2)"><b>Daily:</b> Personal → Today. <b>Weekly:</b> give your own numbers in Predictions → Yours. <b>Monthly:</b> read Current events.</p>
      <p class="note" style="margin:8px 0 0">Saved on this device. Sign in under Personal → Account to sync; install it as an app from the same page.</p>
      <div class="btns"><a class="btn" href="#personal" data-w="1">Open Personal</a><button class="btn g" data-w="1">Explore</button></div></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-w]')) { KStore.set('welcomed', Date.now()); d.remove(); } });
  }

  return {render, welcome};
})();
