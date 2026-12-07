/* Studying (Personal → Guides): a time and a minimum, music, places, the review first, and how to do flashcards.
   The music is each station's own public stream, played straight from the station; nothing is stored.
   The timer and the radio keep going on other pages, with a small control in the corner. */
window.Study = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const S = (k, d) => KStore.get(k, d), W = (k, v) => KStore.set(k, v);
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
  // a link to one of this app's actions, with its number
  const a = (id, t) => { const K = window.KAPP || {}, b = K.B && K.B[id]; return b ? `<a class="lk" href="#${id}">${t}</a> <span class="note">${K.fmt ? K.fmt(b.p) : b.p + '%'}</span>` : t; };

  const RADIO = [
    ['Classical', [
      ['swiss', 'Radio Swiss Classic', 'Switzerland. Almost no talking, no adverts.', 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128', 'https://www.radioswissclassic.ch/en'],
      ['wcpe', 'The Classical Station (WCPE)', 'North Carolina. Run on listeners’ donations.', 'https://audio-mp3.ibiblio.org/wcpe.mp3', 'https://theclassicalstation.org/'],
      ['wqxr', 'WQXR', 'New York’s classical station.', 'https://stream.wqxr.org/wqxr-web', 'https://www.wqxr.org/'],
      ['cfm', 'Classic FM', 'Britain. Well-known pieces, with adverts and presenters.', 'https://media-ice.musicradio.com/ClassicFMMP3', 'https://www.classicfm.com/radio/']]],
    ['Lofi and calm', [
      ['laut', 'laut.fm Lofi', 'Germany. Slow beats, mostly without words.', 'https://stream.laut.fm/lofi', 'https://laut.fm/lofi'],
      ['hunter', 'Hunter FM Lo-Fi', 'Brazil. Slow beats, mostly without words.', 'https://live.hunter.fm/lofi_high', 'https://hunter.fm/lo-fi/']]]
  ];
  const OUT = [['Lofi Girl', 'https://www.youtube.com/@LofiGirl'], ['SomaFM Groove Salad', 'https://somafm.com/groovesalad/'], ['SomaFM Drone Zone', 'https://somafm.com/dronezone/'], ['BBC Radio 3', 'https://www.bbc.co.uk/sounds/play/live:bbc_radio_three'], ['myNoise: rain, cafés, waves', 'https://mynoise.net/']];
  const station = id => RADIO.flatMap(g => g[1]).find(x => x[0] === id);

  /* ---------- radio ---------- */
  let au = null, cur = null, state = '';       // state: '', loading, on, failed
  const vol = () => S('studyVol', 0.5);
  function play(id) {
    const s = station(id); if (!s) return;
    hush(); cur = id; state = 'loading';
    const me = au = new Audio(); me.volume = vol(); me.src = s[3];
    const fail = () => { if (au === me) { state = 'failed'; au = null; paint(); } };
    me.onplaying = () => { if (au === me) { state = 'on'; paint(); } };
    me.onerror = fail;
    me.play().catch(e => { if (e.name !== 'AbortError') fail(); });
    paint();
  }
  function hush() { if (au) { const x = au; au = null; x.onerror = x.onplaying = null; x.pause(); x.removeAttribute('src'); x.load(); } cur = null; state = ''; }

  /* ---------- timer ---------- */
  let T = null, tick = null;                   // {end, min, kind: 'work' | 'rest'}
  const len = () => S('studyPlan', {min: 20}).min, rest = m => Math.max(3, Math.round(m / 5));
  function start(min, kind) { T = {end: Date.now() + min * 6e4, min, kind}; clearInterval(tick); tick = setInterval(beat, 500); paint(); }
  function halt() { T = null; clearInterval(tick); tick = null; paint(); }
  function left() { const s = Math.max(0, Math.ceil((T.end - Date.now()) / 1000)); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function beat() {
    if (!T) return;
    if (Date.now() < T.end) { document.querySelectorAll('[data-left]').forEach(x => { x.textContent = left(); }); return; }
    const was = T; chime();
    if (was.kind === 'work') {
      const L = S('studyLog', {}), d = ymd(new Date()); L[d] = (L[d] || 0) + was.min; W('studyLog', L);
      toast('Done for today’s minimum. Take a break, then go on if you like.'); start(rest(was.min), 'rest');
    } else { toast('Break over.'); halt(); }
  }
  function chime() {
    try {
      const c = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((t, i) => { const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t; o.connect(g); g.connect(c.destination); o.frequency.value = [523, 659, 784][i]; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.2, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.9); o.start(t0); o.stop(t0 + 1); });
      setTimeout(() => c.close(), 2500);
    } catch (e) { /* no sound available */ }
  }

  /* ---------- drawing ---------- */
  let main = null;
  const here = () => main && main.offsetParent && main.querySelector('#sttimer');       // open and on screen, not just left behind in a hidden section
  function paint() {
    if (here()) {
      const day = S('studyLog', {})[ymd(new Date())] || 0;
      main.querySelector('#sttimer').innerHTML = T
        ? `<div class="big-n" data-left>${left()}</div><p class="note">${T.kind === 'work' ? 'One thing at a time. Anything else that comes to mind goes on paper.' : 'Break: stand up, drink some water, look out of a window.'}</p><button class="ic" data-st="halt">${T.kind === 'work' ? 'Stop' : 'End the break'}</button>`
        : `<div class="stgo"><button class="btn" data-st="go">Start ${len()} minutes</button><span class="note">Then a break. Write down anything else that comes to mind, and look later.${day ? ` ${day} minutes done today.` : ''}</span></div>`;
      main.querySelector('#stradio').innerHTML = RADIO.map(([g, L]) => `<div><h3 class="sth">${g}</h3>${L.map(([id, n, d, , site]) => { const me = cur === id; return `<div class="li strow"><button class="stp${me && state !== 'failed' ? ' on' : ''}" data-st="play" data-id="${id}" aria-label="${me && state !== 'failed' ? 'Stop' : 'Play'} ${esc(n)}">${me && state !== 'failed' ? '■' : '▶'}</button><span class="t">${esc(n)}<small>${me && state === 'loading' ? 'Connecting…' : me && state === 'on' ? 'Playing' : me && state === 'failed' ? 'It would not play here. Open the station’s own site.' : esc(d)}</small></span><a class="ic" href="${site}" target="_blank" rel="noopener">Site ↗</a></div>`; }).join('')}</div>`).join('');
    }
    corner();
  }
  // the control shown on every other page while something is running
  function corner() {
    let c = document.getElementById('stcorner');
    const want = !here() && (T || (cur && state !== 'failed'));
    if (!want) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement('div'); c.id = 'stcorner'; c.addEventListener('click', act); document.body.appendChild(c); }
    c.innerHTML = `<a href="#personal/study">${T ? `<b data-left>${left()}</b>${T.kind === 'rest' ? ' break' : ''}` : ''}${cur ? `<span>♪ ${esc(station(cur)[1])}</span>` : ''}</a><button data-st="all" aria-label="Stop the timer and the radio">✕</button>`;
  }
  function act(e) {
    const b = e.target.closest('[data-st]'); if (!b) return;
    const k = b.dataset.st;
    if (k === 'go') start(len(), 'work');
    if (k === 'halt') halt();
    if (k === 'all') { hush(); halt(); }
    if (k === 'play') { if (cur === b.dataset.id && state !== 'failed') { hush(); paint(); } else play(b.dataset.id); }
  }

  function render(el) {
    main = el;
    const P = S('studyPlan', {time: '17:00', min: 20}), n = window.Learn ? Learn.due() : 0;
    el.innerHTML = `<h1>Studying</h1>
      <p class="lede">A fixed time, somewhere quiet, the review first and then something new. That is the whole method.</p>

      <h2>1. Choose a time and a minimum</h2>
      <p class="tx">Pick one time of day and the least you will do, and keep both every day. Make the minimum small enough for a bad day: twenty minutes that happen beat two hours that don’t. You can always go on for longer.</p>
      <div class="stform"><label class="note">Every day at <input class="in" type="time" id="stt" value="${esc(P.time)}"></label><label class="note">for at least <select class="sel" id="stm">${[5, 10, 15, 20, 30, 45, 60, 90].map(m => `<option value="${m}"${P.min === m ? ' selected' : ''}>${m} minutes</option>`).join('')}</select></label></div>
      <p class="note">Set a daily alarm on your phone for that time. If you miss a day, do the next one as normal.</p>

      <h2>2. Find a place</h2>
      <p class="tx">Use the same place each time, with your phone in another room.</p>
      <div class="stplaces">${[
        ['At home', 'One spot only for studying, facing a wall or window, with good light. Not the bed.', ''],
        ['Public library', 'Free and quiet, and everyone around you is working. Ask about silent rooms.', 'public library'],
        ['University library', 'Often the quietest, with long hours. Many let visitors in.', 'university library'],
        ['Café', 'If a little noise helps you. Bring headphones.', 'quiet cafe']
      ].map(([h, d, s]) => `<div class="card"><h3>${h}</h3><p class="note">${d}</p>${s ? `<a class="ic" href="https://www.google.com/maps/search/${encodeURIComponent(s + ' near me')}" target="_blank" rel="noopener">Find one near me ↗</a>` : ''}</div>`).join('')}</div>

      <h2>3. Put on music, or nothing</h2>
      <p class="tx">Words in music get in the way of reading, so choose music without them and keep it low. For hard reading, try silence. It keeps playing while you use the rest of the app.</p>
      <label class="stvol note">Volume <input type="range" min="0" max="1" step="0.02" id="stv" value="${vol()}"></label>
      <div id="stradio" class="stradio"></div>
      <p class="note" style="margin:14px 0 6px">More, on their own sites:</p><div class="chips">${OUT.map(([n2, u]) => `<a class="chip" href="${u}" target="_blank" rel="noopener">${esc(n2)} ↗</a>`).join('')}</div>

      <h2>4. Do the review, then learn</h2>
      <p class="tx"><b>Review first, every day.</b> It brings back what you are about to forget, which is the best moment to see it again. <b>Then learn something new</b> for as long as you like: read the summary, do its flashcards, take the quiz without looking anything up.</p>
      <div class="card stnow"><div id="sttimer"></div></div>
      <div class="btns"><a class="btn" href="${n ? '#learn/review' : '#learn'}">${n ? `Review the ${n} due` : 'Nothing due: learn something new'}</a></div>

      <h2>How to do flashcards</h2>
      <ol class="stl"><li>Read the question and <b>say the answer before you turn the card</b>, out loud if you can. Trying to remember is what makes it stick, even when you fail.</li>
        <li>Turn it, compare honestly, and press the button for how it felt. The button decides when the card comes back.</li></ol>
      <table class="aitab stgr"><tr><th>How it felt</th><th>Press</th><th>What happens</th></tr>
        <tr><td>I didn’t know it, or got it wrong</td><td><b class="g1">Again</b></td><td>It comes back in a minute, until you know it.</td></tr>
        <tr><td>I got it, but it was a struggle, or only partly right</td><td><b class="g2">Hard</b></td><td>It comes back sooner than usual.</td></tr>
        <tr><td>I got it after a moment’s thought</td><td><b class="g3">Good</b></td><td>The normal gap, longer each time. Use this for most cards.</td></tr>
        <tr><td>I knew it at once, without thinking</td><td><b class="g4">Easy</b></td><td>A much longer gap.</td></tr></table>
      <p class="note">Don’t press Hard for a card you got wrong: the app then thinks you knew it. If a card keeps failing, read its summary again.</p>
      <label class="stform note">New cards added to your review each day <select class="sel" id="stn">${[5, 10, 15, 20, 30, 50].map(x => `<option${S('newPerDay', 20) === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      <p class="note">If the review gets too long, lower this number. It is better than skipping days.</p>

      <h2>Good habits</h2>
      <ul class="stl">
        <li>${a('a-environment', 'Put temptation out of reach')}: the phone in another room, and no tabs open that you don’t need.</li>
        <li>${a('a-focus', 'Take short breaks')} between blocks. Walking is a good break and scrolling is a poor one.</li>
        <li>${a('a-sleep', 'Sleep 7 to 9 hours')}. Much of what you learned settles while you sleep.</li>
        <li>${a('a-learn', 'Test yourself')} instead of rereading. Explain what you learned out loud, simply; where you get stuck is what to read again.</li>
      </ul>`;
    el.onclick = act;
    el.querySelector('#stv').oninput = e => { W('studyVol', +e.target.value); if (au) au.volume = +e.target.value; };
    const plan = () => W('studyPlan', {time: el.querySelector('#stt').value || '17:00', min: +el.querySelector('#stm').value});
    el.onchange = e => { if (e.target.id === 'stt') plan(); if (e.target.id === 'stm') { plan(); paint(); } if (e.target.id === 'stn') W('newPerDay', +e.target.value); };
    paint();
  }
  addEventListener('hashchange', () => setTimeout(corner, 60));
  return {render};
})();
