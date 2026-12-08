/* KStore: everything you save in the app, in one place.
   - Saved on this device first (localStorage), so it works offline and without an account.
   - Export and import a single file, to move between devices or keep a backup.
   - Optional account: sign in by email link through Supabase (see README), and your data
     syncs to every device you sign in on. Each piece keeps the time it last changed, and the
     newer copy wins when two devices disagree. */
(function () {
  const PRE = ['knowledge.', 'beliefs.'];
  const LOCAL_ONLY = new Set(['knowledge.meta', 'knowledge.cfg', 'knowledge.sync', 'knowledge.guide', 'knowledge.place']);   // never synced or exported (guide: the tutorial's answers, such as religion; place: where you are, for sunrise and sunset)
  const ls = window.localStorage;
  const raw = k => { try { return ls.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { v == null ? ls.removeItem(k) : ls.setItem(k, v); return true; } catch (e) { return false; } };
  const readJ = (k, d) => { const v = raw(k); if (v == null) return d; try { return JSON.parse(v); } catch (e) { return d; } };
  let meta = readJ('knowledge.meta', {});
  const listeners = [];

  function keys() {
    const out = [];
    try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (PRE.some(p => k.startsWith(p)) && !LOCAL_ONLY.has(k)) out.push(k); } } catch (e) {}
    return out;
  }
  function touch(full) {
    meta[full] = Date.now();
    put('knowledge.meta', JSON.stringify(meta));
    schedulePush();
  }
  function get(k, d) { return readJ('knowledge.' + k, d); }
  function set(k, v) { put('knowledge.' + k, JSON.stringify(v)); touch('knowledge.' + k); }
  function del(k) { put('knowledge.' + k, null); touch('knowledge.' + k); }
  function snapshot() {
    const data = {};
    keys().forEach(k => { data[k] = raw(k); });
    const m = {};
    Object.keys(data).forEach(k => { m[k] = meta[k] || 1; });   // 1: saved before timestamps, older than any real change
    Object.keys(meta).forEach(k => { if (!LOCAL_ONLY.has(k) && !(k in m)) m[k] = meta[k]; });   // deletions
    return {app: 'knowledge', v: 1, at: Date.now(), data, meta: m};
  }
  /* bring in a snapshot. merge: keep whichever copy of each piece changed last.
     Without merge (an import you chose), the file's copy wins. Returns how many pieces changed. */
  function restore(s, merge) {
    if (!s || s.app !== 'knowledge' || !s.data) throw new Error('This is not a knowledge backup file.');
    let n = 0;
    const all = new Set(Object.keys(s.data).concat(Object.keys(s.meta || {})));
    all.forEach(k => {
      if (!PRE.some(p => k.startsWith(p)) || LOCAL_ONLY.has(k)) return;
      const theirs = (s.meta || {})[k] || 0, ours = meta[k] || (raw(k) != null ? 1 : 0);
      if (merge && ours >= theirs) return;
      const v = s.data[k] == null ? null : s.data[k];
      if (raw(k) !== v) { put(k, v); n++; }
      meta[k] = Math.max(theirs, merge ? 0 : Date.now());
    });
    put('knowledge.meta', JSON.stringify(meta));
    if (n) listeners.forEach(f => { try { f(); } catch (e) {} });
    return n;
  }
  function exportFile() {
    const blob = new Blob([JSON.stringify(snapshot(), null, 1)], {type: 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'knowledge-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function importFile(file, merge) {
    return file.text().then(t => { const n = restore(JSON.parse(t), merge); schedulePush(); return n; });
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], {type: type || 'text/plain'}));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- account (Supabase) ---------- */
  /* the project's address in whichever form it was copied: with /rest/v1/ at the end, without https://, the dashboard's own address, or just the project's id */
  function projectUrl(u) {
    u = String(u || '').trim().replace(/^["']|["',;]+$/g, '');
    const d = u.match(/supabase\.com\/dashboard\/project\/([a-z0-9]{20})/i) || u.match(/^([a-z0-9]{20})$/i) || u.match(/^(?:https?:\/\/)?([a-z0-9]{20})\.supabase\.co(?:[/:?#]|$)/i);
    if (d) return 'https://' + d[1].toLowerCase() + '.supabase.co';
    return u.replace(/\/(rest|auth|realtime)\/v1.*$/, '').replace(/\/+$/, '');
  }
  const cleanKey = k => String(k || '').trim().replace(/^["']|["',;]+$/g, '');
  // a secret key gives full control of the project, so it must never be in a page
  function isSecret(k) { if (/^sb_secret_/.test(k)) return true; try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch (e) { return false; } }
  const cfg = () => {
    const c = window.KNOWLEDGE_CONFIG || {}, mine = readJ('knowledge.cfg', {});
    return {url: projectUrl(mine.url || c.supabaseUrl), key: cleanKey(mine.key || c.supabaseKey)};
  };
  /* Back from the sign-in email: Supabase puts the sign-in (or an error) after the # of the address. Take it out at once,
     before the app reads the address as a page, and open the Account page. */
  let back = null, problem = '';
  (function () {
    const h = location.hash, i = h.search(/(access_token|error|error_code|error_description)=/);
    if (i < 0) return;
    const q = new URLSearchParams(h.slice(i));
    if (q.get('access_token') && q.get('refresh_token')) back = {access_token: q.get('access_token'), refresh_token: q.get('refresh_token')};
    else problem = /expired|invalid/i.test((q.get('error_code') || '') + (q.get('error_description') || '')) ? 'That sign-in link has expired or was already used. Send a new one.' : 'Sign-in did not work: ' + (q.get('error_description') || q.get('error') || 'unknown error') + '.';
    history.replaceState(null, '', location.pathname + location.search + '#personal/account');
    if (back && !cfg().url) { back = null; problem = 'The sign-in link worked, but this browser does not have your Supabase address and key yet. Add them below, then send a new link.'; }
  })();
  let sb = null, user = null, status = 'local', pushTimer = null, lastSync = readJ('knowledge.sync', {}).at || null, loading = null;
  const setStatus = s => { status = s; listeners.forEach(f => { try { f('status'); } catch (e) {} }); };
  function client() {
    const c = cfg();
    if (!c.url || !c.key) return Promise.resolve(null);
    if (sb) return Promise.resolve(sb);
    if (!loading) loading = new Promise((res, rej) => {
      if (window.supabase) return res();
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
      s.onload = res; s.onerror = () => rej(new Error('Could not load the sign-in library.'));
      document.head.appendChild(s);
    }).then(() => {
      sb = window.supabase.createClient(c.url, c.key, {auth: {persistSession: true, detectSessionInUrl: false, flowType: 'implicit'}});
      sb.auth.onAuthStateChange((ev, session) => {
        const was = user && user.id;
        user = session ? session.user : null;
        if (user) problem = '';
        if (user && user.id !== was) sync();
        if (!user) setStatus('local');
      });
      const b = back; back = null;
      return (b ? sb.auth.setSession(b).then(r => { if (r.error) { problem = 'Sign-in did not work: ' + r.error.message + '. Send a new link.'; setStatus('local'); } }) : Promise.resolve()).then(() => sb.auth.getSession()).then(({data}) => { user = data.session ? data.session.user : null; if (user) sync(); return sb; });
    }).catch(e => { loading = null; setStatus('error'); throw e; });
    return loading;
  }
  /* the project everyone on this site shares (the chat). It is the one in config.js, also for someone who keeps their own data in another project. */
  let pub = null;
  function shared() {
    const s = window.KNOWLEDGE_CONFIG || {};
    return client().then(c => {
      if (!c || !s.supabaseUrl || !s.supabaseKey || projectUrl(s.supabaseUrl) === cfg().url) return c;
      return pub || (pub = window.supabase.createClient(projectUrl(s.supabaseUrl), cleanKey(s.supabaseKey), {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'knowledge-chat'}}));
    });
  }
  function signIn(email) {
    return client().then(c => {
      if (!c) throw new Error('Sign-in is not set up yet. Add your Supabase address and key below.');
      return c.auth.signInWithOtp({email, options: {emailRedirectTo: location.origin + location.pathname.replace(/index\.html$/, '')}});
    }).then(r => { if (r.error) throw r.error; });
  }
  function signOut() { return sb ? sb.auth.signOut().then(() => { user = null; setStatus('local'); }) : Promise.resolve(); }
  function pull() {
    return sb.from('userdata').select('data').eq('user_id', user.id).maybeSingle().then(({data, error}) => {
      if (error) throw error;
      return data && data.data ? restore(data.data, true) : 0;
    });
  }
  function push() {
    if (!sb || !user) return Promise.resolve();
    setStatus('syncing');
    return sb.from('userdata').upsert({user_id: user.id, data: snapshot(), updated_at: new Date().toISOString()}).then(({error}) => {
      if (error) { setStatus('error'); throw error; }
      lastSync = Date.now(); put('knowledge.sync', JSON.stringify({at: lastSync})); setStatus('synced');
    });
  }
  function sync() {
    if (!sb || !user) return Promise.resolve();
    setStatus('syncing');
    return pull().then(push).catch(e => { console.warn('sync', e); setStatus('error'); });
  }
  function schedulePush() {
    if (!sb || !user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => push().catch(() => {}), 2500);
  }
  window.addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });

  window.KStore = {
    get, set, del, touch, keys, snapshot, restore, exportFile, importFile, download,
    onChange(f) { listeners.push(f); },
    account: {
      configured: () => { const c = cfg(); return !!(c.url && c.key); },
      setConfig(url, key) {
        key = cleanKey(key);
        if (isSecret(key)) return Promise.reject(new Error('That is a secret key. It gives full control of your project, so never put it in a website. Use the publishable key, which starts with sb_publishable_.'));
        put('knowledge.cfg', url ? JSON.stringify({url: projectUrl(url), key}) : null); sb = null; loading = null; return client();
      },
      own: () => !!readJ('knowledge.cfg', {}).url,   // entered on this device only
      siteWide: () => { const c = window.KNOWLEDGE_CONFIG || {}; return !!(c.supabaseUrl && c.supabaseKey); },
      config: cfg,
      start: () => client().catch(() => null),
      signIn, signOut, sync, shared,
      user: () => user, problem: () => problem, status: () => status, lastSync: () => lastSync,
      // a saved sign-in on this device (read synchronously, before the sign-in library loads)
      hasSession() { try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (/^sb-.+-auth-token$/.test(k) && raw(k)) return true; } } catch (e) {} return false; }
    }
  };
  if (cfg().url) client().catch(() => {});
})();
