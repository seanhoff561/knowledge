/* Current events: one file per month in data/news/, listed in data/news/index.json (written by build.py).
   Each month is made with the prompt in prompts/monthly-update.md.
   Daily briefings: one file per month in data/news/days/ with every day of it, made with prompts/daily-update.md. */
window.News = (function () {
  const A = () => window.KAPP || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const AREAS = {politics: 'Politics', conflict: 'War & security', economy: 'Economy', science: 'Science', tech: 'Technology & AI', health: 'Health', climate: 'Climate & energy', space: 'Space', society: 'Society'};
  const mlabel = m => { const [y, mo] = m.split('-'); return MN[+mo - 1] + ' ' + y; };
  let idx = null, loading = null, months = {}, el = null, prompts = {}, days = {}, dayIdx = [], daysAt = 0, daysP = null;
  let st = {area: 'all', sort: 'impact'};

  function load() {
    return Promise.all([loadMonths(), loadDays()]);
  }
  function loadMonths() {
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
  /* the daily briefings: the list of months that have some, and the days of the two newest. Looks again after 15 minutes,
     so that a page left open overnight shows the new day. */
  const thisMonth = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  function loadDays() {
    if (daysP && Date.now() - daysAt < 9e5) return daysP;
    daysAt = Date.now();
    return (daysP = fetch('data/news/days/index.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : dayIdx).catch(() => dayIdx).then(j => {
      dayIdx = (j || []).slice().sort((a, b) => b.month.localeCompare(a.month));
      return Promise.all(dayIdx.slice(0, 2).map(x => monthDays(x.month, true)));
    }));
  }
  function monthDays(m, again) {
    if (days[m] && !again) return Promise.resolve(days[m]);
    return fetch('data/news/days/' + m + '.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : null).then(j => (days[m] = (j && j.days || []).slice().sort((a, b) => b.date.localeCompare(a.date)))).catch(() => days[m] || []);
  }
  const hasDays = m => dayIdx.some(x => x.month === m);
  const latestDay = () => { for (const x of dayIdx) if ((days[x.month] || []).length) return days[x.month][0]; return null; };
  const allMonths = () => Array.from(new Set((idx || []).concat(dayIdx).map(x => x.month))).sort().reverse();
  const dlabel = (d, o) => new Date(d + 'T12:00').toLocaleDateString(undefined, o || {weekday: 'long', day: 'numeric', month: 'long'});
  const web = u => /^https?:\/\//.test(u || '') ? esc(u) : '#news';
  function find(q, n) {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return [];
    const out = [];
    Object.values(months).forEach(M => (M.stories || []).forEach(s => {
      const t = (s.t + ' ' + (s.d || '') + ' ' + (AREAS[s.area] || '')).toLowerCase();
      if (w.every(x => t.includes(x))) out.push({id: s.id, t: s.t, p: s.p, month: M.month, label: mlabel(M.month) + ' · ' + (AREAS[s.area] || s.area), imp: s.impact || 0});
    }));
    Object.entries(days).forEach(([m, D]) => D.forEach(d => (d.stories || []).forEach(s => {
      const t = (s.t + ' ' + (s.d || '') + ' ' + (AREAS[s.area] || '')).toLowerCase();
      if (w.every(x => t.includes(x))) out.push({id: d.date, t: s.t, p: s.p, month: m, label: dlabel(d.date, {day: 'numeric', month: 'long', year: 'numeric'}) + ' · ' + (AREAS[s.area] || ''), imp: s.impact || 0});
    })));
    return out.sort((a, b) => b.month.localeCompare(a.month) || b.imp - a.imp).slice(0, n);
  }
  const latestAI = () => { for (const m of idx || []) { const M = months[m.month]; if (M && M.ai && M.ai.length) return M; } return null; };
  const pcol = p => A().pc ? A().pc(p) : '#ddd';
  const fmtp = p => A().fmt ? A().fmt(p) : Math.round(p) + '%';

  const ABOUT = `
    <p class="tx">Each day: a short briefing with the few stories that matter most, judged quickly on what is known that day. Open a month to see all its days.</p>
    <p class="tx">Each month: the stories with the largest impact across politics, war, the economy, science, technology, health, climate, space and society. Each is a checkable claim with how widely it is believed, who stands behind it, the evidence, the strongest arguments on both sides, and a <b>percentage chance it is true</b>. Widely believed rumours are included and judged.</p>
    <p class="tx">The month then updates the rest of the site: beliefs, actions and timeline moments that its evidence moves, each with the old and new number and the reason. It also lists the most cost-effective charities per cause and the best AI model for each use.</p>
    <p class="tx"><b>Importance</b> runs from 0 to 100 (an ordinary month is about 30) and is revised when later events change how a month looks. Events from the last days of a month often have no proof yet, so a month can include a story from the month before that was only confirmed later (it shows the real date), and weak late stories are marked and checked again next month. Every month is made with the same <a class="lk" href="#news/how">published prompt</a>.</p>`;

  /* ---------- home ---------- */
  function renderHome() {
    const L = idx || [];
    const latest = L[0] && months[L[0].month];
    const years = {};
    L.forEach(m => { (years[m.month.slice(0, 4)] = years[m.month.slice(0, 4)] || {})[+m.month.slice(5) - 1] = m; });
    dayIdx.forEach(x => { const y = x.month.slice(0, 4), i = +x.month.slice(5) - 1; years[y] = years[y] || {}; if (!years[y][i]) years[y][i] = {month: x.month, only: x}; });
    const now = new Date(), T = latestDay();
    if (!years[now.getFullYear()]) years[now.getFullYear()] = {};
    const top = L.slice().sort((a, b) => b.importance - a.importance).slice(0, 10);
    const mcard = m => { const M = months[m.month] || m, top = (M.stories || []).slice().sort((a, b) => b.impact - a.impact).slice(0, 5);
      return `<a class="card mcard" href="#news/${m.month}">
        <div class="mhead"><div style="flex:1;min-width:220px"><div class="mlab">${mlabel(m.month)}</div><h3>${esc(M.headline || m.headline)}</h3></div><div class="imp"><b>${m.importance}</b><span>importance</span></div></div>
        ${top.length ? `<div style="margin-top:10px">${top.map(s => `<div class="li"><b style="color:${pcol(s.p)};min-width:52px;font-variant-numeric:tabular-nums">${fmtp(s.p)}</b><span class="t">${esc(s.t)}</span></div>`).join('')}</div>` : ''}</a>`; };
    el.innerHTML = `<div class="pg">
      <h1>Current events</h1>
      ${T ? `<a class="card mcard" href="#news/${T.date.slice(0, 7)}/${T.date}"><div class="mlab">Daily briefing · ${dlabel(T.date)}</div><h3>${esc(T.headline)}</h3>
        <div style="margin-top:10px">${T.stories.map(s => `<div class="li"><b style="color:${pcol(s.p)};min-width:52px;font-variant-numeric:tabular-nums">${fmtp(s.p)}</b><span class="t">${esc(s.t)}</span></div>`).join('')}</div></a>` : ''}
      ${L.length ? L.slice(0, 3).map(mcard).join('') : '<div class="empty">No months yet.</div>'}
      <h2>Calendar</h2>
      ${Object.keys(years).sort().reverse().map(y => `<div class="yr"><b>${y}</b></div>
        <div class="months">${MN.map((n, i) => { const m = years[y][i];
          if (!m) return `<div class="mt none"><span class="m">${n.slice(0, 3)}</span></div>`;
          if (m.only) { const D = days[m.month] || []; return `<a class="mt" href="#news/${m.month}" title="${m.only.n} daily briefing${m.only.n > 1 ? 's' : ''}; the month's own update comes when it is over"><span class="m">${n.slice(0, 3)} · ${m.only.n} day${m.only.n > 1 ? 's' : ''}</span><span class="h">${esc(D[0] ? D[0].headline : 'Daily briefings')}</span></a>`; }
          const w = Math.max(0.25, m.importance / 100);
          return `<a class="mt${m.importance >= 60 ? ' big' : ''}" href="#news/${m.month}" style="border-color:rgba(201,161,74,${(0.15 + w * 0.7).toFixed(2)});background:rgba(201,161,74,${(w * 0.13).toFixed(3)})" title="Importance ${m.importance}"><span class="m">${n.slice(0, 3)} · ${m.importance}</span><span class="h">${esc(m.headline)}</span><span class="i" style="width:${m.importance}%"></span></a>`; }).join('')}</div>`).join('')}
      ${top.length > 3 ? `<h2>Most important</h2><div class="toplist">${top.map(m => `<a href="#news/${m.month}"><span class="sc">${m.importance}</span><span class="mo">${mlabel(m.month)}</span><span>${esc(m.headline)}</span></a>`).join('')}</div>` : ''}
      <details class="info"><summary>Info</summary>${ABOUT}${A().pctExplainer ? A().pctExplainer() : ''}</details>
    </div>`;
  }

  /* ---------- the days of a month ---------- */
  const tabs = (m, on) => months[m] && hasDays(m) ? `<div class="chips" style="margin:14px 0 4px"><a class="chip${on === 'month' ? ' on' : ''}" href="#news/${m}">The month</a><a class="chip${on === 'days' ? ' on' : ''}" href="#news/${m}/days">Day by day<span class="c">${dayIdx.find(x => x.month === m).n}</span></a></div>` : '';
  function mnav(m, days1) {
    const L = allMonths(), i = L.indexOf(m), newer = i > 0 ? L[i - 1] : null, older = i >= 0 && i < L.length - 1 ? L[i + 1] : null;
    return `<div class="mnav">${older ? `<a href="#news/${older}">← ${mlabel(older)}</a>` : '<span></span>'}<a href="#news/how${days1 ? '/daily' : ''}">How this was made</a>${newer ? `<a href="#news/${newer}">${mlabel(newer)} →</a>` : '<span></span>'}</div>`;
  }
  function renderDays(m, focus) {
    const sub = el.dataset.sub;
    if (!days[m]) { el.innerHTML = '<div class="loading">Loading…</div>'; monthDays(m).then(D => { days[m] = D; if (el.dataset.sub === sub) renderDays(m, focus); }); return; }
    const D = days[m], open = D.some(d => d.date === focus) ? focus : D[0] && D[0].date;
    el.innerHTML = `<div class="pg">
      <div class="crumb"><a href="#news">Current events</a><span>›</span><span>${mlabel(m)}</span></div>
      <h1>${mlabel(m)}</h1>
      ${months[m] ? tabs(m, 'days') : `<p class="note">${m >= thisMonth() ? 'Day by day so far. The update for the whole month comes when it is over.' : 'Day by day.'}</p>`}
      <div id="stories">${D.map(d => `<div class="story day${d.date === open ? ' open' : ''}" id="day-${esc(d.date)}">
        <button class="sh" aria-expanded="${d.date === open}"><span class="pt">${+d.date.slice(8)}<small>${dlabel(d.date, {weekday: 'short'})}</small></span><span class="st">${esc(d.headline)}</span><span class="im">${d.stories.length} ${d.stories.length > 1 ? 'stories' : 'story'}</span></button>
        <div class="body">${d.stories.map(s => `<div class="dst"><b style="color:${pcol(s.p)}" title="How likely it is to be true">${fmtp(s.p)}</b><div><div class="ar">${esc(AREAS[s.area] || s.area)} · impact ${s.impact}${s.recheck ? ' · not yet confirmed' : ''}</div><div class="t">${esc(s.t)}</div><p>${esc(s.d || '')}</p>${s.fix ? `<p class="fx"><b>Corrected:</b> ${esc(s.fix)}</p>` : ''}<div class="srcs">${(s.src || []).map(([l, u]) => `<a href="${web(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join('')}</div></div></div>`).join('')}</div></div>`).join('') || '<div class="empty">No daily briefings for this month.</div>'}</div>
      ${mnav(m, true)}
    </div>`;
    el.querySelector('#stories').addEventListener('click', e => { const h = e.target.closest('.sh'); if (h) h.setAttribute('aria-expanded', h.parentNode.classList.toggle('open')); });
    if (focus && focus === open && D[0].date !== focus) toStory('day-' + focus);
  }
  const toStory = id => { const s = document.getElementById(id); if (s) { s.classList.add('open'); requestAnimationFrame(() => { const top = parseFloat(getComputedStyle(document.body).getPropertyValue('--top')) || 52; window.scrollTo(0, s.getBoundingClientRect().top + scrollY - top - 12); }); } };

  /* ---------- a month ---------- */
  function renderMonth(m, focus) {
    const M = months[m];
    if (!M) { el.innerHTML = '<div class="loading">Loading…</div>'; loadMonth(m).then(() => renderMonth(m, focus)).catch(() => { el.innerHTML = `<div class="pg"><div class="crumb"><a href="#news">Current events</a></div><div class="empty">There is no update for ${esc(m)} yet.</div></div>`; }); return; }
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
      ${tabs(m, 'month')}
      ${M.summary ? `<p class="tx">${esc(M.summary)}</p>` : ''}
      <h2>The stories · ${S.length}</h2>
      <div class="tb" style="margin-top:0">
        <div class="chips" id="nar"><button class="chip${st.area === 'all' ? ' on' : ''}" data-a="all">All<span class="c">${S.length}</span></button>${Object.keys(AREAS).filter(a => cnt[a]).map(a => `<button class="chip${st.area === a ? ' on' : ''}" data-a="${a}">${AREAS[a]}<span class="c">${cnt[a]}</span></button>`).join('')}</div>
        <select class="sel" id="nsort" aria-label="Sort stories" style="margin-left:auto">${[['impact', 'Most impactful'], ['true', 'Most likely true'], ['false', 'Least likely true'], ['contested', 'Most uncertain']].map(([k, l]) => `<option value="${k}"${st.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div id="stories">${list.map(s => story(s, blink)).join('') || '<div class="empty">No stories in this area this month.</div>'}</div>
      ${(M.updates || []).length ? `<h2>What this month changed on the site</h2>
        ${M.updates.map(u => `<div class="updrow"><span>${blink(u.id)}</span><span class="chg">${u.from == null ? 'added' : typeof u.from === 'number' && typeof u.to === 'number' ? `<b style="color:${pcol(u.from)}">${fmtp(u.from)}</b> → <b style="color:${pcol(u.to)}">${fmtp(u.to)}</b>` : esc(u.from) + ' → ' + esc(u.to)}</span><span class="w">${esc(u.why)}</span></div>`).join('')}` : ''}
      ${M.notes ? `<h2>What it means for earlier beliefs and months</h2><p class="tx">${esc(M.notes)}</p>` : ''}
      ${(M.charities || []).length ? `<h2>Where a donation does the most good</h2><p class="note" style="margin-bottom:10px">Most cost-effective per dollar within each cause, from independent evaluators.</p>
        <div class="cards">${Object.entries(groups).map(([c, xs]) => xs.map(x => `<div class="card charity"><span class="cz">${esc(c)}</span><span class="cn">${esc(x.n)}</span><span class="cw">${esc(x.why)}</span>${x.cost ? `<span class="cc">${esc(x.cost)}</span>` : ''}<span class="note">Rated by ${esc(x.eval || '—')}</span><a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener">Donate ↗</a></div>`).join('')).join('')}</div>` : ''}
      ${(M.ai || []).length ? `<h2>The best AI models for each job</h2><table class="aitab"><tr><th>Use</th><th>Best pick</th><th>Runner-up</th></tr>${M.ai.map(a => `<tr><td>${esc(a.use)}</td><td><b>${esc(a.pick)}</b><div class="note">${esc(a.why)}</div></td><td>${esc(a.alt || '')}</td></tr>`).join('')}</table>` : ''}
      ${(M.sources || []).length ? `<h2>Sources for the charities and AI models</h2><div class="srcs">${M.sources.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join('')}</div>` : ''}
      ${mnav(m)}
    </div>`;
    el.querySelector('#nar').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { st.area = b.dataset.a; renderMonth(m); } });
    el.querySelector('#nsort').addEventListener('change', e => { st.sort = e.target.value; renderMonth(m); });
    if (window.KLive && !KLive.peek('predictions.json')) KLive.load('predictions.json').then(() => { if (el.dataset.sub && el.dataset.sub.split('/')[0] === m) renderMonth(m); });
    el.querySelector('#stories').addEventListener('click', e => { const h = e.target.closest('.sh'); if (h && !e.target.closest('a')) h.parentNode.classList.toggle('open'); });
    if (focus) toStory(focus);
  }
  function story(s, blink) {
    const gk = A().gkUrl;
    return `<div class="story" id="${esc(s.id)}">
      <div class="sh"><div class="pt" style="color:${pcol(s.p)}">${fmtp(s.p)}<small>true</small></div>
        <div><div class="ar">${esc(AREAS[s.area] || s.area)}${s.when ? ` · happened ${esc(new Date(s.when + 'T12:00').toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'}))}` : ''}${s.recheck ? ' · not yet confirmed, rechecked next month' : ''}</div><div class="st">${esc(s.t)}</div><div class="sd">${esc(s.d || '')}</div></div>
        <div class="im">Impact ${s.impact}<div class="bar"><i style="width:${s.impact}%"></i></div></div></div>
      <div class="body">
        ${s.support ? `<h4>How many believe it</h4><p>${esc(s.support)}</p>` : ''}
        ${s.credence ? `<h4>Who stands behind it</h4><p>${esc(s.credence)}</p>` : ''}
        ${s.evidence ? `<h4>The evidence</h4><p>${esc(s.evidence)}</p>` : ''}
        ${(s.for || []).length || (s.against || []).length ? `<div class="fa"><div class="f"><h4>For</h4><ul>${(s.for || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="a"><h4>Against</h4><ul>${(s.against || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : ''}
        ${window.Bets && Bets.relatedHTML ? Bets.relatedHTML(s.t, 3) : ''}
        ${(s.b || []).length ? `<h4>Related beliefs and actions</h4><div class="srcs">${s.b.map(blink).join('')}</div>` : ''}
        ${(s.src || []).length ? `<h4>Sources</h4><div class="srcs">${s.src.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join('')}</div>` : ''}
        ${s.g && gk ? `<div class="links" style="margin-top:12px"><a class="ic gold" href="${gk(s.g)}" target="_blank" rel="noopener">${esc(s.g.replace(/_/g, ' '))} on Grokipedia ↗</a></div>` : ''}
      </div></div>`;
  }

  /* ---------- the prompt ---------- */
  function renderHow(daily) {
    const file = `prompts/${daily ? 'daily' : 'monthly'}-update.md`, prompt = prompts[file], sub = el.dataset.sub;
    if (prompt == null) { el.innerHTML = '<div class="loading">Loading…</div>'; fetch(file).then(r => r.ok ? r.text() : '').catch(() => '').then(t => { prompts[file] = t; if (el.dataset.sub === sub) renderHow(daily); }); return; }
    const part = (a, b) => { const i = prompt.indexOf(a); if (i < 0) return ''; const j = b ? prompt.indexOf(b, i + a.length) : -1; return prompt.slice(i + a.length, j < 0 ? undefined : j).trim(); };
    const body = part('## The prompt', '---').split('\n').map(l => l.replace(/^> ?/, '')).join('\n').trim();
    const model = ((prompt.match(/\*\*Model[^*]*\*\*\s*([^\n]+)/) || [])[1] || '').replace(/`/g, '');
    const fmtBlock = (part(daily ? '## The format' : '## The format of a month').match(/```json\n([\s\S]*?)```/) || [])[1] || '';
    el.innerHTML = `<div class="pg">
      <div class="crumb"><a href="#news">Current events</a><span>›</span><span>How it is made</span></div>
      <h1>The ${daily ? 'daily' : 'monthly'} prompt</h1>
      <div class="chips" style="margin:14px 0 8px"><a class="chip${daily ? ' on' : ''}" href="#news/how/daily">Daily</a><a class="chip${daily ? '' : ' on'}" href="#news/how">Monthly</a></div>
      <p class="note">${daily ? 'A scheduled task runs it every morning in this repository.' : 'Run it in Claude Code inside this repository, with <code>{MONTH}</code> replaced by the month just ended.'}</p>
      ${model ? `<p class="note"><b>Model:</b> ${esc(model)}</p>` : ''}
      <div class="btns" style="margin:14px 0 10px"><button class="btn" id="cpp">Copy the prompt</button><a class="btn g" href="${file}" target="_blank" rel="noopener">Open the file</a></div>
      <div class="prompt" id="ptext">${esc(body || prompt)}</div>
      ${fmtBlock ? `<h2>The format each ${daily ? 'day' : 'month'} is saved in</h2><div class="prompt">${esc(fmtBlock)}</div>` : ''}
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
    if (sub === 'how' || sub === 'how/daily') return renderHow(sub !== 'how');
    const [m, sid] = sub.split('/');
    if (sid === 'days' || /^\d{4}-\d\d-\d\d$/.test(sid || '') || (!months[m] && hasDays(m))) return renderDays(m, sid);
    if (prev && prev.split('/')[0] !== m) st.area = 'all';
    renderMonth(m, sid ? decodeURIComponent(sid) : null);
  }
  return {load, render, find, latestAI, latestDay, dlabel, months: () => idx || [], month: m => months[m], AREAS, mlabel};
})();
