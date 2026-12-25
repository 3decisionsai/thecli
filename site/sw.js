/* thecli.ai offline cache. Registered when the user runs "install". It caches this site's own page and icons. */
const V = 'thecli-v1', CORE = ['/', '/x', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];
const key = u => u.pathname.replace(/\/+$/, '') === '/x' ? '/x' : '/';
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), nav = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/cdn-cgi/') || u.pathname === '/relay') return;
  if (!nav && !CORE.includes(u.pathname)) return;
  const k = nav ? key(u) : u.pathname;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(ch => ch.put(k, c)); } return r; })
    .catch(() => caches.match(k).then(r => r || Response.error())));
});
