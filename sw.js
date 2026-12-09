/* Offline support for the installed app: try the network first so updates show at once,
   and fall back to the last copy saved on this device when there is no connection. */
const CACHE = 'knowledge-v17';
const SHELL = ['./', './index.html', './sections.css', './explore.js', './species.js', './technology.js', './data/tech.json', './figures.js', './data/impact.json', './terr.js', './eras.js', './current.js', './layers.js', './compare.js', './data/years/index.json', './data/over/land.json', './data/over/goods.json', './data/over/more.json', './graph.js', './store.js', './config.js', './people.js', './personal.js', './learn.js', './quest.js', './models.js', './machines.js', './ideas.js', './labs.js', './study.js', './sky.js', './stars.js', './data/stars.json', './data/cities.json', './data/geo/states.json', './data/places.json', './data/learn/course.json', './news.js', './markets.js', './chat.js', './lookup.js',
  './data/countries.json', './data/geo/countries.json', './data/lenses.json', './data/tex/earth-2k.jpg', './data/live/markets.json', './data/agent.json', './data/recs.json',
  './data/beliefs.json', './data/time.json', './data/people.json', './data/news/index.json', './data/news/days/index.json', './manifest.webmanifest', './icons/icon-192.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const same = u.origin === self.location.origin;
  const cdn = /(^|\.)(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com)$/.test(u.hostname);
  if (!same && !cdn) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok && (same || res.type === 'cors' || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(() => caches.match(r, {ignoreSearch: true}).then(m => m || (r.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window'}).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./#personal')));
});
