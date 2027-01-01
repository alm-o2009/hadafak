/* هدفك - service worker (المطوّر: أسعد المغربي © 2026 جميع الحقوق محفوظة)
   - HTML / firebase-config.js: network-first (a new release is picked up on the next open; offline falls back to cache)
   - icons / manifest: cache-first
   - Firebase SDK modules from gstatic.com/firebasejs: cache-first (lets a signed-in student open the app offline)
    - Google Fonts (fonts.googleapis.com / fonts.gstatic.com): stale-while-revalidate in their own cache
    - other origins (Firebase APIs/Firestore/Auth): never intercepted
   - offline: index.html is served ONLY for page navigations. A script that is not cached gets an empty script
     (never the HTML page: that made the app fail with "Unexpected token '<'" when opened offline).
   Bump VERSION on every release so old caches are removed. */
const VERSION = 'moratteb-v1.51~mycwqxya';
const SDKC = 'moratteb-fbsdk-10.12.2'; // Firebase SDK modules (pinned version): cached on first use so the app can start offline, kept across releases
const FONTC = 'moratteb-fonts-1'; // Google Fonts (CSS + woff2): stale-while-revalidate, so Reem Kufi / IBM Plex Sans Arabic work offline after the first visit
const CORE = ['./', './welcome-bg.webp', './index.html', './privacy.html', './manifest.webmanifest', './favicon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE).then(() => c.add('./firebase-config.js').catch(() => {}))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== SDKC && k !== FONTC).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const offlineStub = req => req.destination === 'script' || req.url.endsWith('.js') ? new Response('', { headers: { 'Content-Type': 'text/javascript' } }) : Response.error();
const put = (req, res) => { if (res && res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return res; };

const swr = (name, req) => caches.open(name).then(c => c.match(req).then(m => {
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; });
  if (m) { net.catch(() => {}); return m; }
  return net.catch(() => Response.error());
}));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(caches.open(SDKC).then(c => c.match(req).then(m => m || fetch(req).then(res => { if (res && res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') { e.respondWith(swr(FONTC, req)); return; }
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  const fresh = req.mode === 'navigate' || p.endsWith('/') || p.endsWith('.html') || p.endsWith('firebase-config.js');
  if (fresh) {
    e.respondWith(
      fetch(req).then(res => put(req, res)).catch(() => caches.match(req).then(m => m || (req.mode === 'navigate' || p.endsWith('/') || p.endsWith('.html') ? caches.match('./index.html') : null)).then(m => m || offlineStub(req)))
    );
  } else {
    e.respondWith(caches.match(req).then(m => m || fetch(req).then(res => put(req, res))).catch(() => offlineStub(req)));
  }
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./index.html');
    })
  );
});
