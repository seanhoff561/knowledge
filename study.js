/* Study guide (Learn → How to study): a timer, radio without words, where to go, and the habits that help.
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
  const REST = {25: 5, 50: 10, 90: 20};
  const len = () => S('studyLen', 25);
  function start(min, kind) { T = {end: Date.now() + min * 6e4, min, kind}; clearInterval(tick); tick = setInterval(beat, 500); paint(); }
  function halt() { T = null; clearInterval(tick); tick = null; paint(); }
  function left() { const s = Math.max(0, Math.ceil((T.end - Date.now()) / 1000)); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function beat() {
    if (!T) return;
    if (Date.now() < T.end) { document.querySelectorAll('[data-left]').forEach(x => { x.textContent = left(); }); return; }
    const was = T; chime();
    if (was.kind === 'work') {
      const L = S('studyLog', {}), d = ymd(new Date()); L[d] = (L[d] || 0) + was.min; W('studyLog', L);
      toast('Block done. Take a break away from the screen.'); start(REST[was.min] || 5, 'rest');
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
  const here = () => main && document.body.contains(main) && main.querySelector('#sttimer');
  function paint() {
    if (here()) {
      const day = S('studyLog', {})[ymd(new Date())] || 0;
      main.querySelector('#sttimer').innerHTML = T
        ? `<div class="big-n" data-left>${left()}</div><p class="note">${T.kind === 'work' ? 'One thing at a time. Anything else that comes to mind goes on paper.' : 'Break: stand up, drink some water, look out of a window.'}</p><button class="ic" data-st="halt">${T.kind === 'work' ? 'Stop' : 'End the break'}</button>`
        : `<div class="chips">${[25, 50, 90].map(m => `<button class="chip${len() === m ? ' on' : ''}" data-st="len" data-m="${m}">${m} min</button>`).join('')}</div><p class="note">Then a ${REST[len()]}-minute break.${day ? ` ${day} minutes done today.` : ''}</p><button class="btn" data-st="go">Start</button>`;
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
    c.innerHTML = `<a href="#learn/study">${T ? `<b data-left>${left()}</b>${T.kind === 'rest' ? ' break' : ''}` : ''}${cur ? `<span>♪ ${esc(station(cur)[1])}</span>` : ''}</a><button data-st="all" aria-label="Stop the timer and the radio">✕</button>`;
  }
  function act(e) {
    const b = e.target.closest('[data-st]'); if (!b) return;
    const k = b.dataset.st;
    if (k === 'len') { W('studyLen', +b.dataset.m); paint(); }
    if (k === 'go') start(len(), 'work');
    if (k === 'halt') halt();
    if (k === 'all') { hush(); halt(); }
    if (k === 'play') { if (cur === b.dataset.id && state !== 'failed') { hush(); paint(); } else play(b.dataset.id); }
    if (k === 'block') {
      const time = main.querySelector('#stt').value, dur = +main.querySelector('#std').value, rep = main.querySelector('#str').value;
      if (!time) return toast('Pick a time');
      const E = S('events', []).filter(x => x.id !== 'study-block'), d = new Date();
      if (rep === 'weekdays') while (d.getDay() % 6 === 0) d.setDate(d.getDate() + 1);
      E.push({id: 'study-block', t: 'Study', date: ymd(d), time, dur, rep, alert: '10', notes: 'Phone in another room. Decide what to work on before you sit down.'}); W('events', E);
      toast('In your calendar'); block();
    }
  }
  function block() {
    const ev = S('events', []).find(x => x.id === 'study-block');
    const DUR = [[30, '30 minutes'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours']];
    main.querySelector('#stblock').innerHTML = `<input class="in" type="time" id="stt" value="${esc(ev ? ev.time : '17:00')}" aria-label="Time"><select class="sel" id="std" aria-label="Length">${DUR.map(([v, l]) => `<option value="${v}"${(ev ? ev.dur : 60) === v ? ' selected' : ''}>${l}</option>`).join('')}</select><select class="sel" id="str" aria-label="Days"><option value="daily">Every day</option><option value="weekdays"${ev && ev.rep === 'weekdays' ? ' selected' : ''}>Monday to Friday</option></select><button class="btn" data-st="block">${ev ? 'Change it' : 'Put it in my calendar'}</button>${ev ? `<a class="lk" href="#personal/calendar">Set for ${esc(ev.time)}</a>` : ''}`;
  }

  function render(el) {
    main = el;
    el.innerHTML = `<div class="crumb"><a href="#learn">Learn</a></div><h1>How to study</h1>
      <p class="lede">Same time every day, somewhere quiet, phone in another room, and test yourself instead of rereading. The rest of this page is detail.</p>
      <div class="stgrid"><div class="card"><h3>Study now</h3><div id="sttimer"></div></div>
        <div class="card"><h3>Before you press start</h3><ol class="stl"><li>Write down the one thing you will finish.</li><li>Put the phone in another room.</li><li>Close every tab you don’t need.</li><li>Get water, so you have no reason to get up.</li></ol></div></div>

      <h2>A fixed block every day</h2>
      <p class="tx">Pick one time and keep it, weekends too if you can. Once it is a habit you stop having to decide. Start smaller than you think you need: thirty minutes that happen beat two hours that don’t. If you miss a day, do the next one as normal.</p>
      <div class="stform" id="stblock"></div>

      <h2>Keep the phone away</h2>
      <ul class="stl"><li>Another room is best; a bag across the room is next. Face down on the desk still leaves it in reach.</li><li>${a('a-notif', 'Turn off notifications')} on the computer too.</li><li>If you need the phone for music or a timer, use this page on a computer, or turn on airplane mode or a focus mode first.</li><li>Want to look something up that isn’t the task? Write it on paper and look later.</li></ul>
      <p class="note">This is ${a('a-environment', 'putting temptation out of reach')}, which works better than trying harder to resist it.</p>

      <h2>Where to go</h2>
      <div class="stplaces">${[
        ['Public library', 'Free, quiet and warm, and everyone around you is working. Ask about silent rooms and study rooms you can book.', 'public library'],
        ['University library', 'Often the quietest, with long hours. Many let visitors in; check the rules first.', 'university library'],
        ['Museum or garden café', 'Calmer than most cafés, especially on weekday mornings.', 'museum cafe'],
        ['Café', 'Good for lighter work if some noise helps you. Bring headphones.', 'quiet cafe'],
        ['Park', 'For reading on paper, or for going over what you learned while you walk.', 'park']
      ].map(([n, d, s]) => `<div class="card"><h3>${n}</h3><p class="note">${d}</p><a class="ic" href="https://www.google.com/maps/search/${encodeURIComponent(s + ' near me')}" target="_blank" rel="noopener">Find one near me ↗</a></div>`).join('')}
        <div class="card"><h3>At home</h3><p class="note">Use one spot only for studying, facing a wall or window, with good light. Keep the bed for sleep. Tell people when you’ll be done.</p></div></div>

      <h2>Music</h2>
      <p class="tx">Words in music get in the way of reading and writing, so choose music without them and keep it low. For the hardest reading, try silence. The radio keeps playing while you use the rest of the app.</p>
      <label class="stvol note">Volume <input type="range" min="0" max="1" step="0.02" id="stv" value="${vol()}"></label>
      <div id="stradio" class="stradio"></div>
      <p class="note" style="margin:14px 0 6px">More, on their own sites:</p><div class="chips">${OUT.map(([n, u]) => `<a class="chip" href="${u}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join('')}</div>

      <h2>What to do in the block</h2>
      <ul class="stl">
        <li><b>Test yourself.</b> Close the book and write down what you remember, then check. ${a('a-learn', 'Testing and spacing')} beat rereading and highlighting. The <a class="lk" href="#learn/due">quizzes</a> and <a class="lk" href="#learn/review">flashcards</a> here handle the spacing for you.</li>
        <li><b>Explain it simply.</b> Say it out loud as if to a child. Where you get stuck is what to study next.</li>
        <li><b>Mix similar kinds of problems</b> once you know the basics, so you practice choosing the method as well as using it.</li>
        <li><b>Tie it to something real.</b> Find it on the <a class="lk" href="#learn/3d">globe or a 3D model</a>, see what else was happening <a class="lk" href="#universe">at the time</a>, or follow its links in the <a class="lk" href="#topics">graph</a>.</li>
        <li><b>Hardest thing first,</b> while you are fresh.</li>
        <li><b>Stop with a note</b> saying exactly where to start tomorrow.</li>
      </ul>

      <h2>Breaks, sleep and exams</h2>
      <ul class="stl">
        <li>${a('a-focus', 'Work in blocks with short breaks')}. The best length varies from person to person, so try 25, 50 and 90 minutes. Scrolling is a poor break; walking is a good one.</li>
        <li>${a('a-sleep', 'Sleep 7 to 9 hours')}. Sleep is when much of what you learned settles, so staying up all night before a test usually costs more than it gains.</li>
        <li>${a('a-move', 'Move every day')}. Even a short walk beforehand helps many people settle.</li>
        <li>For an exam, start weeks ahead in short sessions, and do past papers with a clock running.</li>
        <li>Stuck for twenty minutes? Ask someone, or an AI, for a hint and not the answer.</li>
      </ul>
      <p class="note">If you can’t concentrate for weeks however you set things up, or it comes with low mood or poor sleep, talk to a doctor or your school. There may be a cause you can treat.</p>`;
    el.onclick = act;
    el.querySelector('#stv').oninput = e => { W('studyVol', +e.target.value); if (au) au.volume = +e.target.value; };
    block(); paint();
  }
  addEventListener('hashchange', () => setTimeout(corner, 60));
  return {render};
})();
