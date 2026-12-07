/* People, in two places: your own contacts (Personal -> Contacts) and public figures (Data -> Public figures),
   the most influential living people, with your notes on each. The public list (data/people.json) comes
   from tools/build_people.py. Everything you type is saved through KStore:
   { added: [contact], edits: {id: fields}, hidden: [id], fav: [id] }. */
window.People = (function () {
  const A = () => window.KAPP;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  let base = null, meta = {groups: {}}, loading = null, el = null;
  let st = {q: '', sort: 'rank', g: 'all', showHidden: false}, cq = '';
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

  /* ---------- public figures: the list ---------- */
  function renderList() {
    const ps = all().filter(p => p.base), u = U();
    const counts = {all: 0, yours: 0, fav: 0};
    ps.forEach(p => { if (p.hidden) return; counts.all++; if (p.phone || p.email || p.notes) counts.yours++; if (p.fav) counts.fav++; counts[p.g] = (counts[p.g] || 0) + 1; });
    const w = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    let list = ps.filter(p => (st.showHidden ? p.hidden : !p.hidden)
      && (st.g === 'all' || (st.g === 'yours' ? (p.phone || p.email || p.notes) : st.g === 'fav' ? p.fav : p.g === st.g))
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
    const nh = u.hidden.length;
    el.innerHTML = `<div class="pg">
      <h1>Public figures</h1>
      <div class="tb">
        <input class="in grow" id="pq" type="search" placeholder="Search names, roles, countries, your notes" value="${esc(st.q)}" autocomplete="off">
        <select class="sel" id="psort" aria-label="Sort by">
          ${[['rank', 'Most influential'], ['name', 'Name, A–Z'], ['last', 'Last name, A–Z'], ['group', 'Field'], ['edited', 'Your latest notes'], ['bday', 'Next birthday'], ['young', 'Youngest'], ['old', 'Oldest']]
            .map(([k, l]) => `<option value="${k}"${st.sort === k ? ' selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>
      <div class="chips" id="pchips">${chip('all', 'Everyone') + chip('fav', 'Starred') + chip('yours', 'With your notes') + GORDER.map(g => chip(g, gname(g))).join('')}</div>
      ${nh ? `<p class="note" style="margin:12px 0 8px"><a class="lk" href="#" id="phid">${st.showHidden ? 'Back to the list' : `Show the ${nh} you removed`}</a></p>` : ''}
      <div class="pplist">${list.map(row).join('') || '<div class="empty">No one matches.</div>'}</div>
      <p class="note" style="margin-top:18px">${esc(meta.credit || '')} Ranked by Wikipedia language editions and links in the knowledge graph. Built ${esc(meta.built || '')}.</p>
    </div>`;
    const q = el.querySelector('#pq');
    q.addEventListener('input', () => { st.q = q.value; const pos = q.selectionStart; renderList(); const q2 = el.querySelector('#pq'); q2.focus(); q2.setSelectionRange(pos, pos); });
    el.querySelector('#psort').addEventListener('change', e => { st.sort = e.target.value; renderList(); });
    el.querySelector('#pchips').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { st.g = b.dataset.g; renderList(); } });
    const ph = el.querySelector('#phid'); if (ph) ph.addEventListener('click', e => { e.preventDefault(); st.showHidden = !st.showHidden; renderList(); });
    listen(renderList);
  }
  const hrefOf = p => (p.base ? 'people/' : 'personal/contacts/') + encodeURIComponent(p.id);
  function listen(again) {
    const L = el.querySelector('.pplist'), go = e => { const r = e.target.closest('.prow'), p = r && byId(r.dataset.id); if (p) location.hash = hrefOf(p); };
    L.addEventListener('click', e => {
      const s = e.target.closest('.star'); if (s) { e.preventDefault(); toggleFav(s.dataset.id); again(); return; }
      if (!e.target.closest('a,button')) go(e);
    });
    L.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('prow')) go(e); });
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

  /* ---------- your contacts ---------- */
  const canPick = () => 'contacts' in navigator && 'ContactsManager' in window;
  function renderContacts() {
    const ps = all().filter(p => !p.base), w = cq.toLowerCase().split(/\s+/).filter(Boolean);
    const L = ps.filter(p => w.every(x => [p.n, p.d, p.phone, p.email, p.tags, p.notes, p.where].join(' ').toLowerCase().includes(x))).sort((a, b) => (b.fav - a.fav) || a.n.localeCompare(b.n));
    const soon = ps.map(p => [p, daysToBirthday(p.birthday)]).filter(x => x[1] <= 30).sort((a, b) => a[1] - b[1]);
    el.innerHTML = `<h1>Contacts</h1>
      <div class="btns" style="margin-top:0"><a class="btn" href="#personal/contacts/new">Add a contact</a>${canPick() ? '<button class="ic" data-c="pick">Bring from phone contacts</button>' : ''}<label class="ic" style="cursor:pointer">${canPick() ? 'Bring from a file' : 'Bring from phone contacts'}<input type="file" id="cvcf" accept=".vcf,text/vcard,text/x-vcard" multiple hidden></label>${ps.length ? '<button class="ic" data-c="out">Export to contacts</button>' : ''}</div>
      <details class="info chow"><summary>How to move contacts</summary><ul class="tips">
        ${canPick() ? '<li><b>From this phone:</b> press Bring from phone contacts and tick the people you want.</li>' : ''}
        <li><b>From an iPhone:</b> in Contacts, press and hold a list (or open one person), choose Export or Share, save the .vcf file, then choose it here.</li>
        <li><b>From Android:</b> in Google Contacts, Organise → Export to file, then choose that .vcf file here.</li>
        <li><b>To your phone:</b> Export to contacts downloads one .vcf file. Open it on the phone and it offers to add everyone.</li></ul></details>
      ${soon.length ? `<p class="note">${soon.map(([p, n]) => `<a class="lk" href="#personal/contacts/${esc(p.id)}">${esc(p.n)}</a>’s birthday is ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days'}.`).join(' ')}</p>` : ''}
      ${ps.length > 7 || cq ? `<div class="qa"><input class="in" id="cq" type="search" placeholder="Search your contacts" value="${esc(cq)}" autocomplete="off"></div>` : ''}
      <div class="pplist">${L.map(row).join('') || `<div class="empty">${ps.length ? 'No one matches.' : 'No one yet.'}</div>`}</div>`;
    const q = el.querySelector('#cq');
    if (q) q.addEventListener('input', () => { cq = q.value; const pos = q.selectionStart; renderContacts(); const q2 = el.querySelector('#cq'); q2.focus(); q2.setSelectionRange(pos, pos); });
    listen(renderContacts);
    el.querySelector('#cvcf').addEventListener('change', e => Promise.all(Array.from(e.target.files).map(f => f.text())).then(T => bring(T.flatMap(fromVcf))));
    el.querySelector('.btns').addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'out') KStore.download('contacts.vcf', ps.map(vcard).join(''), 'text/vcard');
      if (b.dataset.c === 'pick') navigator.contacts.select(['name', 'tel', 'email'], {multiple: true}).then(X => { if (X.length) bring(X.map(x => ({n: (x.name || [])[0] || (x.tel || [])[0] || (x.email || [])[0] || '', phone: (x.tel || [])[0] || '', email: (x.email || [])[0] || ''}))); }).catch(() => toast('Your browser did not open the contacts. Use a file instead.'));
    });
  }
  // add people you do not have yet; for those you have, fill in only what was empty
  function bring(X) {
    const u = U(), num = s => String(s || '').replace(/\D/g, '').slice(-9), key = s => String(s || '').trim().toLowerCase(); let n = 0, f = 0;
    X.filter(x => x.n).forEach((x, i) => {
      const have = u.added.find(p => (num(x.phone) && num(p.phone) === num(x.phone) && key(p.n).split(' ')[0] === key(x.n).split(' ')[0]) || (key(p.n) === key(x.n) && (!p.phone || !x.phone || num(p.phone) === num(x.phone))));
      if (have) { let c = 0; Object.keys(x).forEach(k => { if (x[k] && x[k].length && !(have[k] && have[k].length)) { have[k] = x[k]; c = 1; } }); if (c) { have.at = Date.now(); f++; } return; }
      u.added.push(Object.assign({id: 'u' + Date.now().toString(36) + i.toString(36), at: Date.now(), g: 'other', soc: [], d: '', notes: ''}, x)); n++;
    });
    if (n + f) saveU(u);
    toast(n || f ? [n ? n + ' added' : '', f ? f + ' filled in' : ''].filter(Boolean).join(', ') : X.length ? 'You already have them all' : 'No contacts in that file');
    renderContacts();
  }
  function fromVcf(t) {
    const qp = s => { try { return decodeURIComponent(s.replace(/=([0-9A-F]{2})/gi, '%$1')); } catch (e) { return s; } };
    const un = s => s.replace(/\\n/gi, '\n').replace(/\\([,;:\\])/g, '$1').trim();
    // long lines are folded: either the next one starts with a space, or (quoted-printable) the line ends in =
    const L = []; t.replace(/\r\n?/g, '\n').split('\n').forEach(l => { const k = L.length - 1, p = L[k]; if (p && /QUOTED-PRINTABLE/i.test(p) && p.endsWith('=')) L[k] = p.slice(0, -1) + l; else if (p && /^[ \t]/.test(l)) L[k] = p + l.slice(1); else L.push(l); });
    t = L.join('\n');
    return t.split(/BEGIN:VCARD/i).slice(1).map(c => {
      const o = {n: '', phone: '', email: '', birthday: '', where: '', d: '', notes: '', mysoc: []}; let N = '', org = '', cell = false;
      c.split('\n').forEach(l => {
        const i = l.indexOf(':'); if (i < 1) return;
        const head = l.slice(0, i), k = head.split(';')[0].replace(/^[^.]+\./, '').toUpperCase(); let v = l.slice(i + 1); if (/QUOTED-PRINTABLE/i.test(head)) v = qp(v);
        const split = s => s.split(/(?<!\\);/).map(un);
        if (k === 'FN') o.n = un(v);
        if (k === 'N') { const [a, b, m] = split(v); N = [b, m, a].filter(Boolean).join(' '); }
        if (k === 'TEL' && v && (!o.phone || (!cell && /CELL|MOBILE|IPHONE/i.test(head)))) { o.phone = v.replace(/^tel:/i, '').trim(); cell = /CELL|MOBILE|IPHONE/i.test(head); }
        if (k === 'EMAIL' && !o.email) o.email = un(v);
        if (k === 'BDAY') { const m = v.match(/^(\d{4})-?(\d\d)-?(\d\d)/); if (m && +m[1] > 1800) o.birthday = `${m[1]}-${m[2]}-${m[3]}`; }
        if (k === 'ADR' && !o.where) { const a = split(v); o.where = [a[3], a[6]].filter(Boolean).join(', '); }
        if (k === 'TITLE') o.d = un(v);
        if (k === 'ORG') org = split(v).filter(Boolean)[0] || '';
        if (k === 'NOTE') o.notes = un(v);
        if (k === 'URL' && /^https?:/i.test(un(v))) { const ty = (head.match(/TYPE=([^;]+)/i) || [])[1] || ''; o.mysoc.push([/^(pref|home|work|internet)?$/i.test(ty) ? 'Website' : un(ty), un(v)]); }
      });
      o.n = o.n || N || org || o.phone || o.email; if (org && org !== o.n && !o.d.includes(org)) o.d = [o.d, org].filter(Boolean).join(', ');
      return o;
    }).filter(o => o.n);
  }

  /* ---------- one person ---------- */
  const FIELDS = [['phone', 'Phone', 'tel'], ['email', 'Email', 'email'], ['birthday', 'Birthday', 'date'], ['where', 'Where they live', 'text'], ['met', 'How you know them', 'text'], ['tags', 'Tags (comma separated)', 'text']];
  function renderPerson(id, own) {
    const home = own ? '#personal/contacts' : '#people';
    const p = own && id === 'new' ? {id: 'new', n: '', d: '', soc: [], base: false} : byId(id);
    if (!p) { el.innerHTML = `<div class="${own ? '' : 'pg'}"><div class="crumb"><a href="${home}">${own ? 'Contacts' : 'Public figures'}</a></div><div class="empty">This person is not in the list any more.</div></div>`; return; }
    const isNew = own && id === 'new', ag = age(p.born || p.birthday);
    const gk = A() ? A().gkUrl : (t => 'https://grokipedia.com/page/' + encodeURIComponent(t));
    const mySoc = p.mysoc || [];
    el.innerHTML = `<div class="${own ? '' : 'pg'}">
      <div class="crumb"><a href="${home}">${own ? 'Contacts' : 'Public figures'}</a><span>›</span><span>${isNew ? 'New contact' : esc(p.n)}</span></div>
      ${isNew ? '<h1>Add a contact</h1>' : `<div class="phead">${avatar(p, true)}<div><h1>${esc(p.n)}</h1><div class="mut">${esc(p.d || '')}${ag != null ? ` · age ${ag}` : ''}${p.ctry && p.ctry.length ? ' · ' + esc(p.ctry.join(', ')) : ''}</div></div></div>`}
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
        ${isNew ? '<button class="btn" id="psave">Save</button><a class="btn g" href="${home}">Cancel</a>'
          : `<span class="note" id="pst">Saved as you type.</span>
             ${p.phone ? `<a class="ic" href="tel:${esc(p.phone.replace(/[^\d+]/g, ''))}">Call</a><a class="ic" href="sms:${esc(p.phone.replace(/[^\d+]/g, ''))}">Text</a>` : ''}
             ${p.email ? `<a class="ic" href="mailto:${esc(p.email)}">Email</a>` : ''}
             ${own ? '<button class="ic" id="pvcf">Export to contacts</button>' : ''}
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
      u.added.push(np); saveU(u); toast('Saved'); location.hash = 'personal/contacts/' + np.id;
    });
    on('#pfav', () => { toggleFav(p.id); renderPerson(p.id, own); });
    on('#phide', () => { const u = U(); const i = u.hidden.indexOf(p.id); if (i < 0) u.hidden.push(p.id); else u.hidden.splice(i, 1); saveU(u); toast(i < 0 ? 'Removed from your list' : 'Back in your list'); location.hash = 'people'; });
    on('#pdel', () => { if (!confirm(`Delete ${p.n || 'this person'} and your notes on them? This cannot be undone.`)) return; const u = U(); u.added = u.added.filter(x => x.id !== p.id); u.fav = u.fav.filter(x => x !== p.id); saveU(u); location.hash = 'personal/contacts'; });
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

  /* ---------- a contact someone shared: #personal/contacts/add/<base64url JSON> ---------- */
  function decodeShare(d) {
    try { const b = d.replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))))); } catch (e) { return null; }
  }
  function renderAdd(data) {
    const c = decodeShare(data);
    if (!c || !c.n) { el.innerHTML = `<div class="crumb"><a href="#personal/contacts">Contacts</a></div><div class="empty">This contact link is incomplete. Ask for it again.</div>`; return; }
    const have = U().added.find(x => x.n === c.n && (x.phone || '') === (c.phone || ''));
    const sh = (k, l) => c[k] ? `<div><span class="mut">${l}</span> ${esc(c[k])}</div>` : '';
    el.innerHTML = `<div class="crumb"><a href="#personal/contacts">Contacts</a><span>›</span><span>Add a contact</span></div>
      <div class="phead">${avatar(c, true)}<div><h1>${esc(c.n)}</h1><div class="mut">${esc(c.d || '')}</div></div></div>
      <div class="card shc">${sh('phone', 'Phone')}${sh('email', 'Email')}${sh('birthday', 'Birthday')}${sh('where', 'Lives in')}${(c.soc || []).map(([k, u]) => `<div><span class="mut">${esc(k)}</span> ${esc(u)}</div>`).join('')}</div>
      ${have ? `<div class="okbox">Already in your contacts. <a class="lk" href="#personal/contacts/${esc(have.id)}">Open</a></div>` : `
      <div class="btns"><button class="btn" id="padd">Add to my contacts</button><a class="btn g" href="#personal/contacts">Cancel</a></div>`}`;
    const b = el.querySelector('#padd'); if (!b) return;
    b.addEventListener('click', () => {
      const u = U(), id = 'u' + Date.now().toString(36);
      u.added.push({id, at: Date.now(), g: 'other', soc: [], n: c.n, d: c.d || '', phone: c.phone || '', email: c.email || '', birthday: c.birthday || '', where: c.where || '', mysoc: c.soc || [], notes: ''});
      saveU(u);
      toast('Added'); location.hash = 'personal/contacts/' + id;
    });
  }
  function shareLink(c) {
    const j = JSON.stringify(c), b = btoa(unescape(encodeURIComponent(j))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return location.origin + location.pathname + '#personal/contacts/add/' + b;
  }

  function contacts(target, sub) {
    el = target; sub = sub || '';
    if (sub.startsWith('add/')) return renderAdd(sub.slice(4));
    if (sub) renderPerson(sub, true); else renderContacts();
  }
  function render(target, sub, force) {
    if (sub === 'public') { location.replace('#people'); return; }
    if (sub && (/^(new$|add\/)/.test(sub) || U().added.some(p => p.id === sub))) { location.replace('#personal/contacts/' + sub); return; }   // links from before contacts moved
    el = target;
    if (!base) { el.innerHTML = '<div class="loading">Loading…</div>'; load().then(() => { if (el === target) render(target, sub, true); }); return; }
    if (el.dataset.sub === sub && el.innerHTML && sub && (!force || el.contains(document.activeElement))) return;   // keep what you are typing
    el.dataset.sub = sub;
    if (sub) renderPerson(sub); else renderList();
  }
  return {load, render, contacts, find, all, byId, hrefOf, daysToBirthday, age, shareLink};
})();
