/* People: the most influential living people, plus anyone you add, with your own notes on each.
   The starting list (data/people.json) comes from tools/build_people.py. Everything you type is
   saved through KStore: { added: [person], edits: {id: fields}, hidden: [id], fav: [id] }. */
window.People = (function () {
  const A = () => window.KAPP;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  let base = null, meta = {groups: {}}, loading = null, el = null;
  let st = {q: '', sort: 'rank', g: 'all', showHidden: false}, pub = false;
  const U = () => Object.assign({added: [], edits: {}, hidden: [], fav: []}, KStore.get('people', {}));
  const saveU = u => KStore.set('people', u);
  const GORDER = ['politics', 'business', 'science', 'media', 'culture', 'sports', 'religion', 'activism', 'other'];

  function load() {
    if (base) return Promise.resolve();
    if (!loading) loading = fetch('data/people.json').then(r => r.json()).then(j => { base = j.people; meta = j.meta; })
      .catch(() => { base = []; });
    return loading;
  }
  function all() {
    const u = U(), hid = new Set(u.hidden), fav = new Set(u.fav);
    const out = [];
    for (const p of base || []) {
      const e = u.edits[p.id] || {};
      out.push(Object.assign({}, p, e, {base: true, hidden: hid.has(p.id), fav: fav.has(p.id), edited: e.at || 0}));
    }
    for (const p of u.added) out.push(Object.assign({rank: 9999, g: 'other', soc: []}, p, {base: false, hidden: false, fav: fav.has(p.id), edited: p.at || 0}));
    return out;
  }
  const byId = id => all().find(p => p.id === id);
  const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const avatar = (p, big) => p.img ? `<span class="av${big ? ' big' : ''}" style="background-image:url('${esc(p.img)}')" role="img" aria-label="${esc(p.n)}"></span>` : `<span class="av${big ? ' big' : ''}">${esc(initials(p.n))}</span>`;
  const gname = g => (meta.groups || {})[g] || 'Other';
  function age(born) {
    if (!born || !/^\d{4}-\d\d-\d\d/.test(born)) return null;
    const [y, m, d] = born.split('-').map(Number), n = new Date();
    if (m === 0 || d === 0) return n.getFullYear() - y;
    return n.getFullYear() - y - ((n.getMonth() + 1 < m || (n.getMonth() + 1 === m && n.getDate() < d)) ? 1 : 0);
  }
  function daysToBirthday(born) {
    if (!born || !/^\d{4}-\d\d-\d\d/.test(born)) return 9999;
    const [, m, d] = born.split('-').map(Number); if (!m || !d) return 9999;
    const n = new Date(), t = new Date(n.getFullYear(), m - 1, d);
    const today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    if (t < today) t.setFullYear(t.getFullYear() + 1);
    return Math.round((t - today) / 864e5);
  }
  function find(q, n) {
    if (!base) return [];
    const w = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!w.length) return [];
    return all().filter(p => !p.hidden && w.every(x => (p.n + ' ' + (p.d || '') + ' ' + (p.tags || '')).toLowerCase().includes(x)))
      .sort((a, b) => (a.rank || 9999) - (b.rank || 9999)).slice(0, n);
  }
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }

  /* ---------- list ---------- */
  const mine = p => !p.base;
  function renderList() {
    const ps = all().filter(p => pub ? p.base : mine(p)), u = U();
    const counts = {all: 0, yours: 0, fav: 0};
    ps.forEach(p => { if (p.hidden) return; counts.all++; if (!p.base || p.phone || p.email || p.notes) counts.yours++; if (p.fav) counts.fav++; counts[p.g] = (counts[p.g] || 0) + 1; });
    const w = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    let list = ps.filter(p => (st.showHidden ? p.hidden : !p.hidden)
      && (!pub || st.g === 'all' || (st.g === 'yours' ? (p.phone || p.email || p.notes) : st.g === 'fav' ? p.fav : p.g === st.g))
      && w.every(x => (p.n + ' ' + (p.d || '') + ' ' + (p.ctry || []).join(' ') + ' ' + (p.tags || '') + ' ' + (p.notes || '')).toLowerCase().includes(x)));
    const S = {
      rank: (a, b) => (b.fav - a.fav) || (a.rank || 9999) - (b.rank || 9999) || (b.at || 0) - (a.at || 0) || a.n.localeCompare(b.n),
      name: (a, b) => a.n.localeCompare(b.n),
      last: (a, b) => (a.n.split(' ').pop()).localeCompare(b.n.split(' ').pop()),
      added: (a, b) => (b.at || 0) - (a.at || 0) || (a.rank || 9999) - (b.rank || 9999),
      edited: (a, b) => (b.edited || 0) - (a.edited || 0) || (a.rank || 9999) - (b.rank || 9999),
      bday: (a, b) => daysToBirthday(a.born || a.birthday) - daysToBirthday(b.born || b.birthday),
      young: (a, b) => (age(a.born || a.birthday) ?? 999) - (age(b.born || b.birthday) ?? 999),
      old: (a, b) => (age(b.born || b.birthday) ?? -1) - (age(a.born || a.birthday) ?? -1),
      group: (a, b) => GORDER.indexOf(a.g) - GORDER.indexOf(b.g) || (a.rank || 9999) - (b.rank || 9999)
    };
    list.sort(S[st.sort] || S.rank);
    const chip = (g, l) => counts[g] || g === 'all' ? `<button class="chip${st.g === g ? ' on' : ''}" data-g="${g}">${l}<span class="c">${counts[g] || 0}</span></button>` : '';
    const nh = pub ? u.hidden.length : 0;
    el.innerHTML = `<div class="pg">
      <div class="ptop"><h1>People</h1><div class="pseg"><a href="#people" class="${pub ? '' : 'on'}">Yours<span class="c">${u.added.length}</span></a><a href="#people/public" class="${pub ? 'on' : ''}">Public figures</a></div></div>
      <div class="tb">
        <input class="in grow" id="pq" type="search" placeholder="${pub ? 'Search names, roles, countries, your notes' : 'Search your people'}" value="${esc(st.q)}" autocomplete="off">
        <select class="sel" id="psort" aria-label="Sort by">
          ${[['rank', 'Most influential'], ['name', 'Name, A–Z'], ['last', 'Last name, A–Z'], ['group', 'Field'], ['added', 'Recently added'], ['edited', 'Recently edited'], ['bday', 'Next birthday'], ['young', 'Youngest'], ['old', 'Oldest']]
            .map(([k, l]) => `<option value="${k}"${st.sort === k ? ' selected' : ''}>${l}</option>`).join('')}
        </select>
        <a class="btn" href="#people/new">Add a person</a>
      </div>
      <div class="chips" id="pchips">${pub ? chip('all', 'Everyone') + chip('fav', 'Starred') + chip('yours', 'With your notes') + GORDER.map(g => chip(g, gname(g))).join('') : ''}</div>
      ${nh ? `<p class="note" style="margin:12px 0 8px"><a class="lk" href="#" id="phid">${st.showHidden ? 'Back to the list' : `Show the ${nh} you removed`}</a></p>` : ''}
      <div class="pplist">${list.map(row).join('') || (pub || st.q ? '<div class="empty">No one matches.</div>' : '<div class="empty">No one yet. Add a person, or open a contact link someone shared with you.</div>')}</div>
      ${pub ? `<p class="note" style="margin-top:18px">${esc(meta.credit || '')} Ranked by Wikipedia language editions and links in the knowledge graph. Built ${esc(meta.built || '')}.</p>` : ''}
    </div>`;
    const q = el.querySelector('#pq');
    q.addEventListener('input', () => { st.q = q.value; const pos = q.selectionStart; renderList(); const q2 = el.querySelector('#pq'); q2.focus(); q2.setSelectionRange(pos, pos); });
    el.querySelector('#psort').addEventListener('change', e => { st.sort = e.target.value; renderList(); });
    el.querySelector('#pchips').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { st.g = b.dataset.g; renderList(); } });
    const ph = el.querySelector('#phid'); if (ph) ph.addEventListener('click', e => { e.preventDefault(); st.showHidden = !st.showHidden; renderList(); });
    el.querySelector('.pplist').addEventListener('click', e => {
      const s = e.target.closest('.star'); if (s) { e.preventDefault(); toggleFav(s.dataset.id); renderList(); return; }
      if (e.target.closest('a,button')) return;
      const r = e.target.closest('.prow'); if (r) location.hash = 'people/' + encodeURIComponent(r.dataset.id);
    });
    el.querySelector('.pplist').addEventListener('keydown', e => { const r = e.target.closest('.prow'); if (r && e.key === 'Enter') location.hash = 'people/' + encodeURIComponent(r.dataset.id); });
  }
  function row(p) {
    const tel = p.phone ? `<a class="ic" href="tel:${esc(p.phone.replace(/[^\d+]/g, ''))}" title="Call">Call</a><a class="ic" href="sms:${esc(p.phone.replace(/[^\d+]/g, ''))}" title="Text">Text</a>` : '';
    const ag = age(p.born || p.birthday);
    return `<div class="prow" data-id="${esc(p.id)}" role="link" tabindex="0">${avatar(p)}
      <div style="min-width:0"><div><span class="nm">${esc(p.n)}</span>${p.base ? `<span class="tg">${esc(gname(p.g))}</span>` : ''}</div>
      <div class="ds">${esc([p.d || p.notes || '', ag != null ? ag : '', p.ctry && p.ctry.length ? p.ctry[p.ctry.length - 1] : p.where || ''].filter(x => x !== '').join(' · '))}</div></div>
      <span class="act">${tel}<button class="star${p.fav ? ' on' : ''}" data-id="${esc(p.id)}" title="${p.fav ? 'Unstar' : 'Star'}" aria-label="Star">${p.fav ? '★' : '☆'}</button></span></div>`;
  }
  function toggleFav(id) { const u = U(); const i = u.fav.indexOf(id); if (i < 0) u.fav.push(id); else u.fav.splice(i, 1); saveU(u); }

  /* ---------- one person ---------- */
  const FIELDS = [['phone', 'Phone', 'tel'], ['email', 'Email', 'email'], ['birthday', 'Birthday', 'date'], ['where', 'Where they live', 'text'], ['met', 'How you know them', 'text'], ['tags', 'Tags (comma separated)', 'text']];
  function renderPerson(id) {
    const p = id === 'new' ? {id: 'new', n: '', d: '', soc: [], base: false} : byId(id);
    if (!p) { el.innerHTML = `<div class="pg"><div class="crumb"><a href="#people">People</a></div><div class="empty">This person is not in your list any more.</div></div>`; return; }
    const isNew = id === 'new', ag = age(p.born || p.birthday);
    const gk = A() ? A().gkUrl : (t => 'https://grokipedia.com/page/' + encodeURIComponent(t));
    const mySoc = p.mysoc || [];
    el.innerHTML = `<div class="pg">
      <div class="crumb"><a href="#people${p.base ? '/public' : ''}">${p.base ? 'Public figures' : 'People'}</a><span>›</span><span>${isNew ? 'New person' : esc(p.n)}</span></div>
      ${isNew ? '<h1>Add a person</h1>' : `<div class="phead">${avatar(p, true)}<div><h1>${esc(p.n)}</h1><div class="mut">${esc(p.d || '')}${ag != null ? ` · age ${ag}` : ''}${p.ctry && p.ctry.length ? ' · ' + esc(p.ctry.join(', ')) : ''}</div></div></div>`}
      ${p.x ? `<p class="psum">${esc(p.x)}</p>` : ''}
      ${p.base ? `<div class="links"><a class="ic gold" href="${gk(p.wp)}" target="_blank" rel="noopener">Grokipedia ↗</a><a class="ic" href="https://en.wikipedia.org/wiki/${encodeURIComponent(p.wp)}" target="_blank" rel="noopener">Wikipedia ↗</a>${(p.soc || []).map(([k, u]) => `<a class="ic" href="${esc(u)}" target="_blank" rel="noopener">${esc(k)} ↗</a>`).join('')}<a class="ic" href="https://news.google.com/search?q=${encodeURIComponent(p.n)}" target="_blank" rel="noopener">Latest news ↗</a></div>` : ''}
      <h2>${p.base ? 'Your notes on them' : 'Details'}</h2>
      <div class="pform" id="pf">
        ${!p.base ? `<div class="full"><label>Name</label><input class="in" data-f="n" value="${esc(p.n)}" placeholder="Full name" autocomplete="off"></div>
        <div class="full"><label>Who they are</label><input class="in" data-f="d" value="${esc(p.d)}" placeholder="Friend from college, dentist, colleague…"></div>` : ''}
        ${FIELDS.map(([f, l, t]) => `<div><label>${l}</label><input class="in" data-f="${f}" type="${t}" value="${esc(p[f] || '')}"${t === 'tel' ? ' inputmode="tel"' : ''}></div>`).join('')}
        <div class="full"><label>Social accounts and links</label><div id="socs">${mySoc.map((s, i) => socRow(s, i)).join('')}</div><button class="ic" id="addsoc" type="button" style="margin-top:6px">+ Add an account</button></div>
        <div class="full"><label>Notes</label><textarea class="ta" data-f="notes" rows="6" placeholder="Anything worth remembering: interests, gift ideas, what you talked about last time…">${esc(p.notes || '')}</textarea></div>
      </div>
      <div class="btns">
        ${isNew ? '<button class="btn" id="psave">Save person</button><a class="btn g" href="#people">Cancel</a>'
          : `<span class="note" id="pst">Saved as you type.</span>
             ${p.phone ? `<a class="ic" href="tel:${esc(p.phone.replace(/[^\d+]/g, ''))}">Call</a><a class="ic" href="sms:${esc(p.phone.replace(/[^\d+]/g, ''))}">Text</a>` : ''}
             ${p.email ? `<a class="ic" href="mailto:${esc(p.email)}">Email</a>` : ''}
             <button class="ic" id="pvcf">Save to contacts (.vcf)</button>
             <button class="ic${p.fav ? ' on' : ''}" id="pfav">${p.fav ? '★ Starred' : '☆ Star'}</button>
             ${p.base ? `<button class="ic" id="phide">${p.hidden ? 'Put back in the list' : 'Remove from my list'}</button>` : '<button class="ic" id="pdel">Delete</button>'}`}
      </div>
    </div>`;
    const pf = el.querySelector('#pf');
    const collect = () => {
      const o = {};
      pf.querySelectorAll('[data-f]').forEach(i => { o[i.dataset.f] = i.value.trim(); });
      o.mysoc = Array.from(pf.querySelectorAll('.socrow')).map(r => [r.querySelector('.sk').value.trim(), r.querySelector('.su').value.trim()]).filter(s => s[1]);
      return o;
    };
    let tm = 0;
    const save = () => {
      if (isNew) return;
      const u = U(), o = collect(); o.at = Date.now();
      if (p.base) u.edits[p.id] = Object.assign(u.edits[p.id] || {}, o);
      else { const i = u.added.findIndex(x => x.id === p.id); if (i >= 0) u.added[i] = Object.assign(u.added[i], o); }
      saveU(u);
      const s = el.querySelector('#pst'); if (s) { s.textContent = 'Saved'; clearTimeout(tm); tm = setTimeout(() => { s.textContent = 'Saved as you type.'; }, 1200); }
    };
    let deb = 0;
    pf.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(save, 450); });
    pf.addEventListener('click', e => { const x = e.target.closest('.x-btn'); if (x) { x.closest('.socrow').remove(); save(); } });
    el.querySelector('#addsoc').addEventListener('click', () => { const d = document.createElement('div'); d.innerHTML = socRow(['', ''], 0); el.querySelector('#socs').appendChild(d.firstElementChild); });
    const on = (s, f) => { const b = el.querySelector(s); if (b) b.addEventListener('click', f); };
    on('#psave', () => {
      const o = collect(); if (!o.n) { pf.querySelector('[data-f=n]').focus(); return; }
      const u = U(); const np = Object.assign({id: 'u' + Date.now().toString(36), at: Date.now(), g: 'other', soc: []}, o);
      u.added.push(np); saveU(u); toast('Saved'); location.hash = 'people/' + np.id;
    });
    on('#pfav', () => { toggleFav(p.id); renderPerson(p.id); });
    on('#phide', () => { const u = U(); const i = u.hidden.indexOf(p.id); if (i < 0) u.hidden.push(p.id); else u.hidden.splice(i, 1); saveU(u); toast(i < 0 ? 'Removed from your list' : 'Back in your list'); location.hash = 'people'; });
    on('#pdel', () => { if (!confirm(`Delete ${p.n || 'this person'} and your notes on them? This cannot be undone.`)) return; const u = U(); u.added = u.added.filter(x => x.id !== p.id); u.fav = u.fav.filter(x => x !== p.id); saveU(u); location.hash = 'people'; });
    on('#pvcf', () => KStore.download((p.n || 'contact').replace(/[^\w\- ]+/g, '') + '.vcf', vcard(byId(p.id) || p), 'text/vcard'));
  }
  const socRow = ([k, u], i) => `<div class="socrow"><input class="in sk" placeholder="X, Instagram…" value="${esc(k)}" list="socl"><input class="in su" placeholder="https://… or @handle" value="${esc(u)}"><button class="x-btn" type="button" aria-label="Remove">×</button></div>${i === 0 ? '<datalist id="socl"><option>X</option><option>Instagram</option><option>Facebook</option><option>LinkedIn</option><option>TikTok</option><option>YouTube</option><option>Threads</option><option>Bluesky</option><option>Snapchat</option><option>WhatsApp</option><option>Website</option></datalist>' : ''}`;
  function vcard(p) {
    const e = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
    const L = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + e(p.n)];
    const parts = String(p.n || '').split(' '); L.push('N:' + e(parts.slice(-1).join('')) + ';' + e(parts.slice(0, -1).join(' ')) + ';;;');
    if (p.phone) L.push('TEL;TYPE=CELL:' + p.phone);
    if (p.email) L.push('EMAIL:' + p.email);
    const b = p.birthday || p.born; if (b && /^\d{4}-\d\d-\d\d$/.test(b)) L.push('BDAY:' + b);
    if (p.d) L.push('TITLE:' + e(p.d));
    (p.mysoc || []).concat(p.soc || []).forEach(([k, u]) => { if (/^https?:/.test(u)) L.push('URL;TYPE=' + e(k || 'link') + ':' + u); else if (u) L.push('X-SOCIALPROFILE;TYPE=' + e(k || 'social') + ':' + e(u)); });
    if (p.notes) L.push('NOTE:' + e(p.notes));
    L.push('END:VCARD');
    return L.join('\r\n') + '\r\n';
  }

  /* ---------- a contact someone shared: #people/add/<base64url JSON> ---------- */
  function decodeShare(d) {
    try { const b = d.replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))))); } catch (e) { return null; }
  }
  function renderAdd(data) {
    const c = decodeShare(data);
    if (!c || !c.n) { el.innerHTML = `<div class="pg"><div class="crumb"><a href="#people">People</a></div><div class="empty">This contact link is incomplete. Ask for it again.</div></div>`; return; }
    const have = U().added.find(x => x.n === c.n && (x.phone || '') === (c.phone || ''));
    const sh = (k, l) => c[k] ? `<div><span class="mut">${l}</span> ${esc(c[k])}</div>` : '';
    el.innerHTML = `<div class="pg">
      <div class="crumb"><a href="#people">People</a><span>›</span><span>Add a contact</span></div>
      <div class="phead">${avatar(c, true)}<div><h1>${esc(c.n)}</h1><div class="mut">${esc(c.d || '')}</div></div></div>
      <div class="card shc">${sh('phone', 'Phone')}${sh('email', 'Email')}${sh('birthday', 'Birthday')}${sh('where', 'Lives in')}${(c.soc || []).map(([k, u]) => `<div><span class="mut">${esc(k)}</span> ${esc(u)}</div>`).join('')}</div>
      ${have ? `<div class="okbox">Already in your people. <a class="lk" href="#people/${esc(have.id)}">Open</a></div>` : `
      ${c.birthday ? '<label class="li" style="border:0"><input type="checkbox" id="pbd" checked><span class="t">Add their birthday to my calendar, every year</span></label>' : ''}
      <div class="btns"><button class="btn" id="padd">Add to my people</button><a class="btn g" href="#people">Cancel</a></div>`}
    </div>`;
    const b = el.querySelector('#padd'); if (!b) return;
    b.addEventListener('click', () => {
      const u = U(), id = 'u' + Date.now().toString(36);
      u.added.push({id, at: Date.now(), g: 'other', soc: [], n: c.n, d: c.d || '', phone: c.phone || '', email: c.email || '', birthday: c.birthday || '', where: c.where || '', mysoc: c.soc || [], notes: ''});
      saveU(u);
      const bd = el.querySelector('#pbd');
      if (bd && bd.checked && /^\d{4}-\d\d-\d\d$/.test(c.birthday)) {
        const ev = KStore.get('events', []);
        ev.push({id: Date.now().toString(36) + 'b', t: c.n + "'s birthday", date: c.birthday, time: '', dur: 0, rep: 'yearly', alert: '', notes: ''});
        KStore.set('events', ev);
      }
      toast('Added'); location.hash = 'people/' + id;
    });
  }
  function shareLink(c) {
    const j = JSON.stringify(c), b = btoa(unescape(encodeURIComponent(j))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return location.origin + location.pathname + '#people/add/' + b;
  }

  function render(target, sub, force) {
    el = target;
    if (!base) { el.innerHTML = '<div class="loading">Loading…</div>'; load().then(() => render(target, sub, true)); return; }
    if (!force && el.dataset.sub === sub && el.innerHTML && sub) return;   // keep what you are typing
    el.dataset.sub = sub;
    if (sub && sub.startsWith('add/')) return renderAdd(sub.slice(4));
    pub = sub === 'public';
    if (sub && !pub) renderPerson(decodeURIComponent(sub)); else renderList();
  }
  return {load, render, find, all, byId, daysToBirthday, age, shareLink};
})();
