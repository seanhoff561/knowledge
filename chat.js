/* Chat: one public room, like the chat beside a livestream. You pick a name and write; no account.
   Messages are in the Supabase project of config.js and go in and out only through the functions in
   tools/supabase.sql. A name stays with the device that uses it: a random key, kept in KStore as "chat". */
window.Chat = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const MAXN = 24, MAXB = 300, SHOW = 200;
  const COLS = ['#5aaae8', '#e8906f', '#d3ad58', '#7cc99a', '#c49be8', '#e88fb4', '#6fc9c9', '#b3c46a', '#9aa8f0', '#e0a27a'];
  const ERR = {
    chat_taken: 'Someone else is using that name. Change yours to write.', chat_fast: 'That is a lot of messages. Wait a few seconds and send it again.',
    chat_blocked: 'You can read this chat but not write in it.', chat_length: `Messages can have up to ${MAXB} characters.`, chat_name: `Pick a name of up to ${MAXN} characters.`
  };
  const low = s => String(s).trim().toLowerCase();
  const me = () => KStore.get('chat', {}), hidden = () => KStore.get('chatHide', []);
  const color = n => { let h = 7; for (const c of low(n)) h = (h * 31 + c.codePointAt(0)) >>> 0; return COLS[h % COLS.length]; };
  const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');

  let el = null, sb = null, ch = null, live = false, loaded = false, shown = false, host = false, run = 0, timer = 0, fetching = null;
  let msgs = new Map(), gone = new Set(), open = null, naming = false, unseen = 0;
  const $ = s => el.querySelector(s);

  /* ---------- page ---------- */
  function render(target) {
    el = target;
    if (!KStore.account.configured()) {
      el.innerHTML = `<div class="pg"><h1>Chat</h1><p class="lede">The chat is built but not switched on yet.</p><p class="tx">It needs a free place to keep the messages. Setting that up takes about five minutes and is done once, by the owner of the site.</p><a class="btn" href="https://github.com/seanryanhoffman/knowledge#chat-accounts-and-sync" target="_blank" rel="noopener">Setup steps ↗</a></div>`;
      return;
    }
    if (!$('.cq')) {
      el.innerHTML = `<div class="cq"><div class="cqh"><h1>Chat</h1><span class="cqn" id="cqn"></span></div>
        <div class="cqw"><div class="cql" id="cql" role="log" aria-label="Messages" tabindex="0"></div><button class="btn cqj" id="cqj" hidden></button></div>
        <p class="cqe" id="cqe" role="alert" hidden></p><div class="cqf" id="cqf"></div>${KStore.account.siteWide() ? '' : '<p class="note">Only this browser is connected. For everyone to see the chat, put the same address and key in <a class="lk" href="https://github.com/seanryanhoffman/knowledge/edit/main/config.js" target="_blank" rel="noopener">config.js ↗</a> and commit.</p>'}</div>`;
      wire(); form(); list();
    } else if (!$('#cqf').contains(document.activeElement)) form();   // a sync may have brought your name
    if (!shown) { shown = true; fit(); list(true); start(); }
  }
  function hide() { if (!shown) return; shown = false; stop(); }
  function form() {
    const m = me(), draft = $('#cqt') ? $('#cqt').value : '';
    if (!m.name || naming) {
      const first = (KStore.get('profile', {}).name || '').trim().split(/\s+/)[0].slice(0, MAXN);
      $('#cqf').innerHTML = `<form class="cqr" data-f="name"><input class="in" id="cqnm" maxlength="${MAXN}" autocomplete="nickname" placeholder="Your name" aria-label="Your name in the chat" value="${esc(m.name || first)}"><button class="btn">${m.name ? 'Save' : 'Join'}</button>${m.name ? '<button type="button" class="btn g" data-c="cancel">Cancel</button>' : ''}</form>
        <p class="note">Anyone can read this chat and see this name. Keep private details out of it.</p>`;
      $('#cqf').dataset.draft = draft || $('#cqf').dataset.draft || '';
    } else {
      const d = draft || $('#cqf').dataset.draft || ''; $('#cqf').dataset.draft = '';
      $('#cqf').innerHTML = `<form class="cqr" data-f="say"><input class="in" id="cqt" maxlength="${MAXB}" autocomplete="off" enterkeyhint="send" placeholder="Say something" aria-label="Your message" value="${esc(d)}"><button class="btn">Send</button></form>
        <p class="note">You are <b style="color:${color(m.name)}">${esc(m.name)}</b> · <button class="cqb" data-c="rename">Change name</button>${hidden().length ? ` · ${hidden().length} hidden · <button class="cqb" data-c="unhide">Show</button>` : ''}</p>`;
    }
  }
  const error = t => { const e = $('#cqe'); delete e.dataset.net; e.hidden = !t; e.textContent = t || ''; };
  function status() {
    let n = 0; if (live && ch) n = Object.keys(ch.presenceState()).length;
    $('#cqn').innerHTML = n ? `<i></i>${n} here now` : '';
  }
  const atEnd = () => { const l = $('#cql'); return l.scrollHeight - l.scrollTop - l.clientHeight < 60; };
  const toEnd = () => { const l = $('#cql'); l.scrollTop = l.scrollHeight; unseen = 0; jump(); };
  function jump() { const j = $('#cqj'); j.hidden = !unseen; j.textContent = unseen === 1 ? '1 new message ↓' : unseen + ' new messages ↓'; }
  const dayOf = m => new Date(m.at).toDateString();
  function row(m, prev) {
    const d = new Date(m.at), k = dayOf(m), own = low(m.name) === low(me().name || '');
    const sep = prev && dayOf(prev) === k ? '' : `<div class="cqd">${k === new Date().toDateString() ? 'Today' : esc(d.toLocaleDateString([], {weekday: 'long', month: 'long', day: 'numeric'}))}</div>`;
    const acts = open !== m.id ? '' : `<div class="cqa">${own || host ? '<button class="ic" data-c="del">Delete</button>' : ''}${host && !own ? '<button class="ic" data-c="block">Block this person</button>' : ''}${own ? '' : '<button class="ic" data-c="hide">Hide this person</button>'}</div>`;
    return `${sep}<div class="cqm" data-id="${+m.id}"><time datetime="${esc(m.at)}">${esc(d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}))}</time><div class="cqx"><b style="color:${color(m.name)}">${esc(m.name)}</b>${m.host ? '<span class="cqt">Host</span>' : ''} <span>${esc(m.body)}</span>${acts}</div><button class="x-btn" data-c="more" aria-label="Options for this message by ${esc(m.name)}" aria-expanded="${open === m.id}">⋯</button></div>`;
  }
  const visible = () => { const hid = new Set(hidden()); return Array.from(msgs.values()).sort((a, b) => a.id - b.id).filter(m => !hid.has(low(m.name))); };
  function list(end) {
    const l = $('#cql'), stay = !end && !atEnd(), top = l.scrollTop, xs = visible();
    l.innerHTML = !loaded ? '<p class="empty">Connecting…</p>' : !xs.length ? '<p class="empty">No messages yet. Say the first thing.</p>' : xs.map((m, i) => row(m, xs[i - 1])).join('');
    if (stay) l.scrollTop = top; else toEnd();
  }
  // the page is as tall as what is visible, also while a phone's keyboard is open
  function fit() { if (shown && window.visualViewport) { const end = atEnd(); $('.cq').style.setProperty('--vh', visualViewport.height + 'px'); if (end) toEnd(); } }
  if (window.visualViewport) visualViewport.addEventListener('resize', fit);

  function wire() {
    $('.cq').addEventListener('submit', e => { e.preventDefault(); e.target.dataset.f === 'name' ? join() : say(); });
    $('#cql').addEventListener('scroll', () => { if (unseen && atEnd()) { unseen = 0; jump(); } });
    $('.cq').addEventListener('click', e => {
      if (e.target.closest('#cqj')) return toEnd();
      const b = e.target.closest('[data-c]'); if (!b) return;
      const row = b.closest('.cqm'), m = row && msgs.get(+row.dataset.id), a = b.dataset.c;
      if (a === 'rename') { naming = true; form(); $('#cqnm').select(); }
      if (a === 'cancel') { naming = false; error(); form(); }
      if (a === 'unhide') { KStore.set('chatHide', []); form(); list(); }
      if (!m) return;
      if (a === 'more') { open = open === m.id ? null : m.id; list(); const x = $(`.cqm[data-id="${m.id}"] [data-c="more"]`); if (x) { x.focus({preventScroll: true}); x.closest('.cqm').scrollIntoView({block: 'nearest'}); } }
      if (a === 'hide') { open = null; KStore.set('chatHide', hidden().concat(low(m.name))); form(); list(); }
      if (a === 'del') act('chat_remove', {p_id: m.id, p_key: me().key || ''}, () => drop(m.id));
      if (a === 'block' && confirm(`Block ${m.name}? Everything they wrote is deleted and they can no longer write.`)) act('chat_block', {p_id: m.id}, () => load());
    });
  }
  function join() {
    const n = $('#cqnm').value.replace(/\s+/g, ' ').trim(), m = me();
    if (!n) return $('#cqnm').focus();
    KStore.set('chat', {name: n, key: m.key || newKey()});
    naming = false; error(); form(); list(); $('#cqt').focus();
  }
  function act(fn, args, done) {
    if (!sb) return error('Not connected yet. Try again in a moment.');
    sb.rpc(fn, args).then(({data, error: e}) => { if (e || !data) return error('That did not work. Try again.'); error(); open = null; done(); }, () => error('That did not work. Try again.'));
  }
  let sending = false;
  function say() {
    const i = $('#cqt'), t = i.value.trim(), m = me(); if (!t || sending) return;
    if (!sb) return error('Not connected yet. Your message is still in the box.');
    sending = true;
    const fail = e => { const k = Object.keys(ERR).find(x => String(e && e.message).includes(x)); error(k ? ERR[k] : 'Not sent. Check your connection and try again.'); if (k === 'chat_taken') { naming = true; form(); $('#cqnm').select(); } };
    sb.rpc('chat_say', {p_name: m.name, p_body: t, p_key: m.key}).then(({data, error: e}) => {
      if (e) return fail(e);
      const now = $('#cqt'); if (now && now.value.trim() === t) now.value = '';
      error(); add(Array.isArray(data) ? data[0] : data); toEnd();
    }, fail).finally(() => { sending = false; });
  }

  /* ---------- messages ---------- */
  function add(m) {
    if (!m || !m.id || msgs.has(m.id) || gone.has(m.id)) return;
    const end = atEnd(), hid = hidden().includes(low(m.name));
    msgs.set(m.id, m);
    if (msgs.size > SHOW) msgs.delete(Math.min(...msgs.keys()));
    if (hid) return;
    if (!end) unseen++;
    const xs = visible();
    // only the new line is added to the page, so a screen reader reads just that
    if (loaded && xs.length > 1 && xs[xs.length - 1].id === m.id) { const l = $('#cql'); l.insertAdjacentHTML('beforeend', row(m, xs[xs.length - 2])); if (end) toEnd(); } else list();
    jump();
  }
  function drop(id) { gone.add(id); if (msgs.delete(id)) list(); }
  function load() {
    if (!sb) return Promise.resolve();
    if (fetching) return fetching;
    const before = new Set(msgs.keys()), my = run;
    return fetching = sb.from('chat').select('id,name,body,host,at').order('id', {ascending: false}).limit(SHOW).then(({data, error: e, status: st}) => {
      if (my !== run) return;
      if (e) throw Object.assign({}, e, {message: e.message, status: st});
      const was = msgs, end = atEnd(), first = !loaded, next = new Map();
      data.forEach(m => { if (!gone.has(m.id)) next.set(m.id, m); });
      was.forEach((m, id) => { if (!before.has(id)) next.set(id, m); });   // arrived while this was on its way
      const fresh = Array.from(next.values()).filter(m => !was.has(m.id)), same = !fresh.length && next.size === was.size;
      msgs = next; loaded = true;
      if ($('#cqe').dataset.net) { delete $('#cqe').dataset.net; error(); }
      if (same && !first) return;
      const last = Math.max(0, ...was.keys());
      if (!first && !end) unseen += fresh.filter(m => m.id > last && !hidden().includes(low(m.name))).length;
      list(first); jump();
    }).catch(e => { if (my === run) offline(e); }).finally(() => { fetching = null; });
  }
  // what is wrong, in words the owner of the site can act on
  function why(e) {
    const m = String(e && e.message || ''), c = e && e.code, s = e && e.status;
    if (!navigator.onLine) return 'This device is offline.';
    if (window.top !== window.self || /claude/.test(location.hostname)) return 'This copy of the app cannot connect to other sites. Open the chat at seanryanhoffman.github.io/knowledge.';
    if (c === 'PGRST205' || c === '42P01' || c === '42501') return 'The project answers, but the chat is not set up in it yet. In Supabase, open SQL Editor → New query, paste all of tools/supabase.sql, and click Run.';
    if (s === 401 || /api key|jwt/i.test(m)) return 'Supabase does not accept the key. Copy the publishable key again (it starts with sb_publishable_), from the same project as the address.';
    if (s === 404 || /^PGRST1/.test(c || '')) return 'The project address looks wrong. It should look like https://abcdefghijklmnopqrst.supabase.co.';
    if (!s) return 'Nothing answers at ' + KStore.account.config().url + '. Check the address for typos, and that the project is running and not paused in Supabase.';
    return 'Supabase says: ' + (m || 'error ' + s) + '.';
  }
  function offline(e) {
    if (!loaded) $('#cql').innerHTML = `<p class="empty">Could not reach the chat. Trying again…</p><p class="note">${esc(why(e))}${KStore.account.own() ? ' <a class="lk" href="#personal/account">Change the address or key</a>' : ''}</p>`;
    else { error('Connection lost. Trying again…'); }
    $('#cqe').dataset.net = '1';
  }

  /* ---------- connection: live while the page is open, and asking now and then in case the live line drops ---------- */
  function start() {
    const my = ++run;
    KStore.account.shared().then(c => {
      if (my !== run || !c) return;
      sb = c; load();
      c.rpc('chat_host').then(({data}) => { if (my === run && !!data !== host) { host = !!data; list(); } }, () => {});
      ch = c.channel('chat', {config: {presence: {key: newKey().slice(0, 16)}}});
      ch.on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'chat'}, p => { if (my === run) add(p.new); })
        .on('postgres_changes', {event: 'DELETE', schema: 'public', table: 'chat'}, p => { if (my === run) drop(p.old.id); })
        .on('presence', {event: 'sync'}, () => { if (my === run) status(); })
        .subscribe(s => { if (my !== run) return; live = s === 'SUBSCRIBED'; if (live) { ch.track({}); load(); } status(); });
    }).catch(e => { if (my === run) offline(e); });
    let n = 0; clearInterval(timer);
    timer = setInterval(() => {
      if (document.hidden) return;
      if (!sb) { if (++n % 2 === 0) start(); return; }
      if (!live || ++n % 6 === 0) load();
    }, 5000);
  }
  function stop() { run++; clearInterval(timer); live = false; fetching = null; if (ch && sb) sb.removeChannel(ch); ch = null; }
  document.addEventListener('visibilitychange', () => { if (shown && !document.hidden) load(); });

  return {render, hide};
})();
