/* Current events: one file per month in data/news/, listed in data/news/index.json (written by build.py).
   Each month is made with the prompt in prompts/monthly-update.md. */
window.News = (function () {
  const A = () => window.KAPP || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const AREAS = {politics: 'Politics', conflict: 'War & security', economy: 'Economy', science: 'Science', tech: 'Technology & AI', health: 'Health', climate: 'Climate & energy', space: 'Space', society: 'Society'};
  const mlabel = m => { const [y, mo] = m.split('-'); return MN[+mo - 1] + ' ' + y; };
  let idx = null, loading = null, months = {}, el = null, prompt = null;
  let st = {area: 'all', sort: 'impact'};

  function load() {
    if (idx) return Promise.resolve();
    if (!loading) loading = fetch('data/news/index.json').then(r => r.ok ? r.json() : []).catch(() => []).then(j => {
      idx = (j || []).sort((a, b) => b.month.localeCompare(a.month));
      return Promise.all(idx.map(m => loadMonth(m.month).catch(() => null)));
    });
    return loading;
  }
  function loadMonth(m) {
    if (months[m]) return Promise.resolve(months[m]);
    return fetch('data/news/' + m + '.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => (months[m] = j));
  }
  function find(q, n) {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return [];
    const out = [];
    Object.values(months).forEach(M => (M.stories || []).forEach(s => {
      const t = (s.t + ' ' + (s.d || '') + ' ' + (AREAS[s.area] || '')).toLowerCase();
      if (w.every(x => t.includes(x))) out.push({id: s.id, t: s.t, p: s.p, month: M.month, label: mlabel(M.month) + ' · ' + (AREAS[s.area] || s.area), imp: s.impact || 0});
    }));
    return out.sort((a, b) => b.month.localeCompare(a.month) || b.imp - a.imp).slice(0, n);
  }
  const latestAI = () => { for (const m of idx || []) { const M = months[m.month]; if (M && M.ai && M.ai.length) return M; } return null; };
  const pcol = p => A().pc ? A().pc(p) : '#ddd';
  const fmtp = p => A().fmt ? A().fmt(p) : Math.round(p) + '%';

  const INTRO = `
    <p class="lede">What happened each month, and how much of it is true.</p>
    <p class="tx">Every month, the stories that matter most are chosen from every area: politics, war, the economy, science, technology and AI, health, climate, space and society. Each is judged the way the rest of this site judges beliefs. It sets out what is claimed, how many people believe or report it, who stands behind it and how reliable they are, and the strongest evidence. It then gives the best rational arguments on each side, and finally a <b>percentage true</b>. Rumours that many people believe are included on purpose, because sorting them out is part of the job.</p>
    <p class="tx">Then the month feeds back into the rest of the site. Beliefs, actions and the timeline are updated wherever the month's evidence should move them, and every change is listed with its old number, its new number and the reason. Each month also lists the charities that do the most good per dollar, cause by cause, with links to donate, and the best AI model for each kind of job.</p>
    <p class="tx">Months are weighted by <b>importance</b>, from 0 to 100, where an ordinary month is about 30. The months that mattered most stand out in the archive, and when later events make an earlier month look more or less important, its weight is changed. Every month is made with the same <a class="lk" href="#news/how">published prompt</a>, so you can see exactly how it was done, or run it yourself.</p>`;

  /* ---------- home ---------- */
  function renderHome() {
    const L = idx || [];
    const latest = L[0] && months[L[0].month];
    const years = {};
    L.forEach(m => { (years[m.month.slice(0, 4)] = years[m.month.slice(0, 4)] || {})[+m.month.slice(5) - 1] = m; });
    const now = new Date();
    if (!years[now.getFullYear()]) years[now.getFullYear()] = {};
    const top = L.slice().sort((a, b) => b.importance - a.importance).slice(0, 10);
    el.innerHTML = `<div class="pg">
      <h1>Current events</h1>
      ${INTRO}
      ${latest ? `<h2>Latest · ${mlabel(latest.month)}</h2>
        <a class="card" href="#news/${latest.month}" style="display:block">
          <div class="mhead"><div style="flex:1;min-width:240px"><h3>${esc(latest.headline)}</h3><p class="note" style="font-size:14px;margin:6px 0 0">${esc(latest.summary || '')}</p></div>
          <div class="imp"><b>${latest.importance}</b><span>importance</span></div></div>
          <div style="margin-top:12px">${(latest.stories || []).slice().sort((a, b) => b.impact - a.impact).slice(0, 4).map(s => `<div class="li"><b style="color:${pcol(s.p)};min-width:52px;font-variant-numeric:tabular-nums">${fmtp(s.p)}</b><span class="t">${esc(s.t)}</span></div>`).join('')}</div>
          <div class="btns" style="margin-top:10px"><span class="btn">Read ${mlabel(latest.month)}</span></div>
        </a>` : '<div class="empty">No months yet. The first one appears after the first monthly update.</div>'}
      ${top.length > 1 ? `<h2>The most important months</h2><div class="toplist">${top.map(m => `<a href="#news/${m.month}"><span class="sc">${m.importance}</span><span class="mo">${mlabel(m.month)}</span><span>${esc(m.headline)}</span></a>`).join('')}</div>` : ''}
      <h2>Archive</h2>
      <p class="note">Brighter, larger-barred months mattered more. Tap a month for its stories.</p>
      ${Object.keys(years).sort().reverse().map(y => `<div class="yr"><b>${y}</b><span class="note">${Object.keys(years[y]).length} month${Object.keys(years[y]).length === 1 ? '' : 's'}</span></div>
        <div class="months">${MN.map((n, i) => { const m = years[y][i];
          if (!m) return `<div class="mt none"><span class="m">${n.slice(0, 3)}</span></div>`;
          const w = Math.max(0.25, m.importance / 100);
          return `<a class="mt${m.importance >= 60 ? ' big' : ''}" href="#news/${m.month}" style="border-color:rgba(201,161,74,${(0.15 + w * 0.7).toFixed(2)});background:rgba(201,161,74,${(w * 0.13).toFixed(3)})" title="Importance ${m.importance}"><span class="m">${n.slice(0, 3)} · ${m.importance}</span><span class="h">${esc(m.headline)}</span><span class="i" style="width:${m.importance}%"></span></a>`; }).join('')}</div>`).join('')}
      <h2>How it is made</h2>
      <p class="tx">Each month is researched and written with one fixed prompt, from many sources across countries and political leanings, primary documents, and posts on X from the people and organisations involved. <a class="lk" href="#news/how">Read the exact prompt</a>.</p>
    </div>`;
  }

  /* ---------- a month ---------- */
  function renderMonth(m, focus) {
    const M = months[m];
    if (!M) { el.innerHTML = '<div class="loading">Loading…</div>'; loadMonth(m).then(() => renderMonth(m, focus)).catch(() => { el.innerHTML = `<div class="pg"><div class="crumb"><a href="#news">Current events</a></div><div class="empty">There is no update for ${esc(m)} yet.</div></div>`; }); return; }
    const L = idx || [], i = L.findIndex(x => x.month === m);
    const newer = i > 0 ? L[i - 1] : null, older = i >= 0 && i < L.length - 1 ? L[i + 1] : null;
    const S = (M.stories || []).slice();
    const cnt = {}; S.forEach(s => { cnt[s.area] = (cnt[s.area] || 0) + 1; });
    const SORTS = {impact: (a, b) => b.impact - a.impact, true: (a, b) => b.p - a.p, false: (a, b) => a.p - b.p, contested: (a, b) => Math.abs(a.p - 50) - Math.abs(b.p - 50)};
    const list = S.filter(s => st.area === 'all' || s.area === st.area).sort(SORTS[st.sort] || SORTS.impact);
    const B = A().B || {};
    const stop = id => (A().stops ? A().stops() : []).find(x => x.id === id);
    const blink = id => B[id] ? `<a class="bl" href="#${id}">${esc(B[id].t)}</a>` : stop(id) ? `<a class="lk" href="#${id}">Timeline · ${esc(stop(id).n)}</a>` : esc(id);
    const groups = {}; (M.charities || []).forEach(c => (groups[c.cause] = groups[c.cause] || []).push(c));
    el.innerHTML = `<div class="pg">
      <div class="crumb"><a href="#news">Current events</a><span>›</span><span>${mlabel(m)}</span></div>
      <div class="mhead"><div style="flex:1;min-width:260px"><h1>${mlabel(m)}</h1><p class="lede">${esc(M.headline)}</p></div><div class="imp" title="Compared with other months in recent history; an ordinary month is about 30"><b>${M.importance}</b><span>importance</span></div></div>
      ${M.summary ? `<p class="tx">${esc(M.summary)}</p>` : ''}
      <h2>The stories · ${S.length}</h2>
      <div class="tb" style="margin-top:0">
        <div class="chips" id="nar"><button class="chip${st.area === 'all' ? ' on' : ''}" data-a="all">All<span class="c">${S.length}</span></button>${Object.keys(AREAS).filter(a => cnt[a]).map(a => `<button class="chip${st.area === a ? ' on' : ''}" data-a="${a}">${AREAS[a]}<span class="c">${cnt[a]}</span></button>`).join('')}</div>
        <select class="sel" id="nsort" aria-label="Sort stories" style="margin-left:auto">${[['impact', 'Most impactful'], ['true', 'Most likely true'], ['false', 'Least likely true'], ['contested', 'Most uncertain']].map(([k, l]) => `<option value="${k}"${st.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <p class="note">The number is the chance the claim is true, given the evidence at the end of the month. Tap a story for the evidence, the arguments on both sides and the sources.</p>
      <div id="stories">${list.map(s => story(s, blink)).join('') || '<div class="empty">No stories in this area this month.</div>'}</div>
      ${(M.updates || []).length ? `<h2>What this month changed on the site</h2><p class="note">Beliefs, actions and timeline moments whose numbers moved because of this month's evidence.</p>
        ${M.updates.map(u => `<div class="updrow"><span>${blink(u.id)}</span><span class="chg">${u.from == null ? 'added' : typeof u.from === 'number' && typeof u.to === 'number' ? `<b style="color:${pcol(u.from)}">${fmtp(u.from)}</b> → <b style="color:${pcol(u.to)}">${fmtp(u.to)}</b>` : esc(u.from) + ' → ' + esc(u.to)}</span><span class="w">${esc(u.why)}</span></div>`).join('')}` : ''}
      ${M.notes ? `<h2>What it means for earlier beliefs and months</h2><p class="tx">${esc(M.notes)}</p>` : ''}
      ${(M.charities || []).length ? `<h2>Where a donation does the most good</h2><p class="note" style="margin-bottom:10px">The most cost-effective charities per dollar in each cause, from independent evaluators. Causes are hard to compare with each other; within a cause, these are the best-evidenced picks.</p>
        <div class="cards">${Object.entries(groups).map(([c, xs]) => xs.map(x => `<div class="card charity"><span class="cz">${esc(c)}</span><span class="cn">${esc(x.n)}</span><span class="cw">${esc(x.why)}</span>${x.cost ? `<span class="cc">${esc(x.cost)}</span>` : ''}<span class="note">Rated by ${esc(x.eval || '—')}</span><a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener">Donate ↗</a></div>`).join('')).join('')}</div>` : ''}
      ${(M.ai || []).length ? `<h2>The best AI models for each job</h2><table class="aitab"><tr><th>Use</th><th>Best pick</th><th>Runner-up</th></tr>${M.ai.map(a => `<tr><td>${esc(a.use)}</td><td><b>${esc(a.pick)}</b><div class="note">${esc(a.why)}</div></td><td>${esc(a.alt || '')}</td></tr>`).join('')}</table>` : ''}
      ${(M.sources || []).length ? `<h2>Sources for the charities and AI models</h2><div class="srcs">${M.sources.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join('')}</div>` : ''}
      <div class="mnav">${older ? `<a href="#news/${older.month}">← ${mlabel(older.month)}</a>` : '<span></span>'}<a href="#news/how">How this was made</a>${newer ? `<a href="#news/${newer.month}">${mlabel(newer.month)} →</a>` : '<span></span>'}</div>
    </div>`;
    el.querySelector('#nar').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { st.area = b.dataset.a; renderMonth(m); } });
    el.querySelector('#nsort').addEventListener('change', e => { st.sort = e.target.value; renderMonth(m); });
    el.querySelector('#stories').addEventListener('click', e => { const h = e.target.closest('.sh'); if (h && !e.target.closest('a')) h.parentNode.classList.toggle('open'); });
    if (focus) {
      const s = document.getElementById(focus);
      if (s) { s.classList.add('open'); requestAnimationFrame(() => { const top = parseFloat(getComputedStyle(document.body).getPropertyValue('--top')) || 52; window.scrollTo(0, s.getBoundingClientRect().top + scrollY - top - 12); }); }
    }
  }
  function story(s, blink) {
    const gk = A().gkUrl;
    return `<div class="story" id="${esc(s.id)}">
      <div class="sh"><div class="pt" style="color:${pcol(s.p)}">${fmtp(s.p)}<small>true</small></div>
        <div><div class="ar">${esc(AREAS[s.area] || s.area)}</div><div class="st">${esc(s.t)}</div><div class="sd">${esc(s.d || '')}</div></div>
        <div class="im">Impact ${s.impact}<div class="bar"><i style="width:${s.impact}%"></i></div></div></div>
      <div class="body">
        ${s.support ? `<h4>How many believe it</h4><p>${esc(s.support)}</p>` : ''}
        ${s.credence ? `<h4>Who stands behind it</h4><p>${esc(s.credence)}</p>` : ''}
        ${s.evidence ? `<h4>The evidence</h4><p>${esc(s.evidence)}</p>` : ''}
        ${(s.for || []).length || (s.against || []).length ? `<div class="fa"><div class="f"><h4>For</h4><ul>${(s.for || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="a"><h4>Against</h4><ul>${(s.against || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : ''}
        ${(s.b || []).length ? `<h4>Related beliefs and actions</h4><div class="srcs">${s.b.map(blink).join('')}</div>` : ''}
        ${(s.src || []).length ? `<h4>Sources</h4><div class="srcs">${s.src.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join('')}</div>` : ''}
        ${s.g && gk ? `<div class="links" style="margin-top:12px"><a class="ic gold" href="${gk(s.g)}" target="_blank" rel="noopener">${esc(s.g.replace(/_/g, ' '))} on Grokipedia ↗</a></div>` : ''}
      </div></div>`;
  }

  /* ---------- the prompt ---------- */
  function renderHow() {
    if (prompt == null) { el.innerHTML = '<div class="loading">Loading…</div>'; fetch('prompts/monthly-update.md').then(r => r.text()).then(t => { prompt = t; renderHow(); }).catch(() => { prompt = ''; renderHow(); }); return; }
    const part = (a, b) => { const i = prompt.indexOf(a); if (i < 0) return ''; const j = b ? prompt.indexOf(b, i + a.length) : -1; return prompt.slice(i + a.length, j < 0 ? undefined : j).trim(); };
    const body = part('## The prompt', '---').split('\n').map(l => l.replace(/^> ?/, '')).join('\n').trim();
    const fmtBlock = (part('## The format of a month').match(/```json\n([\s\S]*?)```/) || [])[1] || '';
    el.innerHTML = `<div class="pg">
      <div class="crumb"><a href="#news">Current events</a><span>›</span><span>How it is made</span></div>
      <h1>The monthly prompt</h1>
      <p class="lede">This is the exact prompt used to make every month, and to update the rest of the site to match.</p>
      <p class="tx">Run it once a month in Claude Code, inside this site's repository, and replace <code>{MONTH}</code> with the month that just ended, written like <code>2026-11</code>. It saves the month as <code>data/news/{MONTH}.json</code>, updates beliefs, actions and the timeline, and rebuilds the site.</p>
      <div class="btns" style="margin:14px 0 10px"><button class="btn" id="cpp">Copy the prompt</button><a class="btn g" href="prompts/monthly-update.md" target="_blank" rel="noopener">Open the file</a></div>
      <div class="prompt" id="ptext">${esc(body || prompt)}</div>
      ${fmtBlock ? `<h2>The format each month is saved in</h2><div class="prompt">${esc(fmtBlock)}</div>` : ''}
    </div>`;
    el.querySelector('#cpp').addEventListener('click', e => {
      const done = () => { e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy the prompt'; }, 1500); };
      (navigator.clipboard ? navigator.clipboard.writeText(body).then(done) : Promise.reject()).catch(() => { const r = document.createRange(); r.selectNodeContents(el.querySelector('#ptext')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    });
  }

  function render(target, sub, force) {
    el = target;
    if (!idx) { el.innerHTML = '<div class="loading">Loading…</div>'; load().then(() => render(target, sub, true)); return; }
    if (!force && el.dataset.sub === sub && el.innerHTML && el.innerHTML.length > 60) return;
    const prev = el.dataset.sub; el.dataset.sub = sub;
    if (!sub) return renderHome();
    if (sub === 'how') return renderHow();
    const [m, sid] = sub.split('/');
    if (prev && prev.split('/')[0] !== m) st.area = 'all';
    renderMonth(m, sid ? decodeURIComponent(sid) : null);
  }
  return {load, render, find, latestAI, months: () => idx || [], month: m => months[m], AREAS, mlabel};
})();
