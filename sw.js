/* Лист героя: офлайн и обновления. Файл собирает tools/build.py — руками не править. */
const VERSION = 'lh-1.2.0-fc0d47897a';
const PORTRAITS = 'lh-portraits-1';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './icons/emblem.svg',
  './icons/icon-192.png',
  './icons/apple-touch-icon.png',
  './js/app.js',
  './js/extras.js',
  './js/gear.js',
  './js/hero.js',
  './js/icons.js',
  './js/lists.js',
  './js/main.js',
  './js/menu.js',
  './js/model.js',
  './js/names.js',
  './js/store.js',
  './js/ui.js',
  './js/vendor/preact-htm.js',
  './js/version.js',
  './fonts/cormorant-cyr.woff2',
  './fonts/cormorant-lat.woff2',
  './fonts/inter-cyr.woff2',
  './fonts/inter-lat.woff2',
  './fonts/spectral-cyr.woff2',
  './fonts/spectral-lat.woff2'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION && k !== PORTRAITS).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!u.pathname.startsWith(scope.pathname)) return;
  if (u.pathname.endsWith('/sw.js')) return;
  // портреты: берём из кэша, недостающие докачиваем и кладём в свой кэш
  if (u.pathname.includes('/portraits/')) {
    e.respondWith(caches.open(PORTRAITS).then(async c => {
      const hit = await c.match(r);
      if (hit) return hit;
      const res = await fetch(r);
      if (res.ok) c.put(r, res.clone());
      return res;
    }));
    return;
  }
  // страница и файлы приложения: из кэша этой версии, иначе из сети
  if (r.mode === 'navigate') {
    e.respondWith(caches.match('./index.html', { cacheName: VERSION }).then(m => m || fetch(r)));
    return;
  }
  e.respondWith(caches.match(r, { cacheName: VERSION, ignoreSearch: true }).then(m => m || fetch(r)));
});
