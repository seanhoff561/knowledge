/* Lookup: double-click any word for its definition (dictionaryapi.dev, from Wiktionary) and a
   translation (MyMemory); hover a Grokipedia link for a picture and a two-line summary (Wikipedia).
   Nothing is sent until you double-click or hover, and only the word or page title is sent. */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const LANGS = [['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['pt', 'Portuguese'], ['zh-CN', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['ar', 'Arabic'], ['hi', 'Hindi'], ['ru', 'Russian'], ['tr', 'Turkish'], ['nl', 'Dutch'], ['pl', 'Polish'], ['sv', 'Swedish'], ['uk', 'Ukrainian'], ['he', 'Hebrew'], ['el', 'Greek'], ['vi', 'Vietnamese'], ['id', 'Indonesian'], ['th', 'Thai'], ['fa', 'Persian'], ['bn', 'Bengali'], ['ur', 'Urdu'], ['sw', 'Swahili'], ['tl', 'Filipino'], ['la', 'Latin']];
  const get = (k, d) => window.KStore ? KStore.get(k, d) : d;
  const set = (k, v) => { if (window.KStore) KStore.set(k, v); };
  const memo = {};
  const json = url => memo[url] || (memo[url] = fetch(url).then(r => r.ok ? r.json() : null).catch(() => null));

  /* ---------- dictionary ---------- */
  let box = null;
  function close() { if (box) { box.remove(); box = null; } }
  function place(el, r) {
    const w = Math.min(340, innerWidth - 16);
    el.style.width = w + 'px';
    el.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    const below = r.bottom + 8, h = el.offsetHeight;
    el.style.top = (below + h > innerHeight - 8 && r.top - h - 8 > 8 ? r.top - h - 8 : below) + 'px';
  }
  function translate(word, lang) {
    return json('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(word) + '&langpair=en|' + lang)
      .then(j => j && j.responseData && j.responseData.translatedText && !/MYMEMORY WARNING|INVALID/i.test(j.responseData.translatedText) ? j.responseData.translatedText : null);
  }
  function show(word, r) {
    close();
    const lang = get('dictLang', 'es');
    box = document.createElement('div'); box.className = 'dict';
    box.innerHTML = `<div class="dw"><b>${esc(word)}</b><span class="dp"></span><button class="x-btn" aria-label="Close">×</button></div><div class="dd"><span class="mut">Looking up…</span></div>
      <div class="dt"><select class="sel" aria-label="Translate into">${LANGS.map(([k, n]) => `<option value="${k}"${k === lang ? ' selected' : ''}>${n}</option>`).join('')}</select><span class="dtr mut">…</span></div>
      <div class="dl"><a href="https://en.wiktionary.org/wiki/${encodeURIComponent(word)}" target="_blank" rel="noopener">Wiktionary ↗</a><a href="https://grokipedia.com/page/${encodeURIComponent(word[0].toUpperCase() + word.slice(1))}" target="_blank" rel="noopener" class="gk">Grokipedia ↗</a></div>`;
    document.body.appendChild(box); place(box, r);
    const me = box;
    json('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word)).then(j => {
      if (box !== me) return;
      const e = Array.isArray(j) && j[0];
      const dd = me.querySelector('.dd');
      if (!e) { dd.innerHTML = '<span class="mut">No English definition found.</span>'; place(me, r); return; }
      me.querySelector('.dp').textContent = e.phonetic || ((e.phonetics || []).find(p => p.text) || {}).text || '';
      const ms = [];
      j.forEach(en => (en.meanings || []).forEach(m => { if (ms.length < 4 && m.definitions && m.definitions[0]) ms.push([m.partOfSpeech, m.definitions[0].definition, m.definitions[0].example]); }));
      dd.innerHTML = ms.map(([pos, d, ex]) => `<div><i>${esc(pos)}</i> ${esc(d)}${ex ? `<div class="ex">“${esc(ex)}”</div>` : ''}</div>`).join('');
      place(me, r);
    });
    const tr = () => { const l = me.querySelector('select').value; set('dictLang', l); me.querySelector('.dtr').textContent = '…'; translate(word, l).then(t => { if (box === me) me.querySelector('.dtr').textContent = t || 'No translation found'; }); };
    me.querySelector('select').addEventListener('change', tr);
    me.querySelector('.x-btn').addEventListener('click', close);
    tr();
  }
  document.addEventListener('dblclick', e => {
    const t = e.target;
    if (!t.closest || t.closest('input,textarea,select,canvas,svg,button,.dict,[contenteditable],.xmode,.cur canvas')) return;
    const sel = getSelection(), w = String(sel).trim();
    if (!/^[A-Za-zÀ-ÿ'’-]{2,30}$/.test(w) || !sel.rangeCount) return;
    show(w.replace(/’/g, "'"), sel.getRangeAt(0).getBoundingClientRect());
  });
  document.addEventListener('mousedown', e => { if (box && !box.contains(e.target)) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); hideCard(); } });
  addEventListener('scroll', () => { close(); hideCard(); }, {passive: true, capture: true});

  /* ---------- picture cards on Grokipedia links ---------- */
  let card = null, timer = 0, cur = null;
  function hideCard() { clearTimeout(timer); cur = null; if (card) card.hidden = true; }
  function title(a) {
    const m = (a.getAttribute('href') || '').match(/grokipedia\.com\/page\/([^?#]+)/); if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  function showCard(a) {
    const t = title(a); if (!t) return;
    json('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t.replace(/ /g, '_'))).then(j => {
      if (cur !== a || !j || j.type === 'disambiguation' || !j.extract) return;
      if (!card) { card = document.createElement('div'); card.className = 'hcard'; document.body.appendChild(card); }
      const img = j.thumbnail && j.thumbnail.source;
      card.innerHTML = `${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}<div><b>${esc(j.title)}</b>${j.description ? `<span class="mut">${esc(j.description)}</span>` : ''}<p>${esc(j.extract.length > 240 ? j.extract.slice(0, 237).replace(/\s+\S*$/, '') + '…' : j.extract)}</p><small>Wikipedia</small></div>`;
      card.hidden = false;
      const r = a.getBoundingClientRect(), w = Math.min(320, innerWidth - 16);
      card.style.width = w + 'px';
      card.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
      const h = card.offsetHeight;
      card.style.top = (r.bottom + 8 + h > innerHeight && r.top - h - 8 > 0 ? r.top - h - 8 : r.bottom + 8) + 'px';
    });
  }
  if (matchMedia('(hover: hover)').matches) {
    document.addEventListener('mouseover', e => {
      const a = e.target.closest && e.target.closest('a[href*="grokipedia.com/page/"]');
      if (a === cur) return;
      hideCard(); if (!a) return;
      cur = a; timer = setTimeout(() => showCard(a), 380);
    });
  }
})();
