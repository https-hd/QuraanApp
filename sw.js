/* Al-Maktabah service worker — offline app support + installability.
 *
 * Strategy:
 *  - Precache the app shell + all local assets at install.
 *  - Navigation requests (and the SPA fallback) are served from the cached
 *    index.html so the app works fully offline.
 *  - Same-origin assets: cache-first, then network (and cache the result).
 *  - Cross-origin (YouTube thumbnails, media): network-only, no caching.
 */
const VERSION = 'al-maktabah-v10';
/*
 * Offline audio — Asma ul Husna (99 Names) topic + per-name players
 * ----------------------------------------------------------------
 * The Names page plays the full 99-names reading from a local file:
 *   assets/names/asma-ul-husna.mp3
 *
 * That path is in PRECACHE below; the install step caches entries
 * individually and skips any that are missing, so the app keeps working
 * offline even before the audio file is added. Once you drop the mp3 in,
 * the next visit reinstalls the worker (VERSION changed) and the audio
 * is cached for offline use.
 */
const PRECACHE = [
  './',
  './assets/names/asma-ul-husna.mp3',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/data-names.js',
  './js/data-quran.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './assets/islamic-pattern.jpg',
  './assets/fonts/lora-latin-400-normal.woff2',
  './assets/fonts/lora-latin-500-normal.woff2',
  './assets/fonts/lora-latin-600-normal.woff2',
  './assets/fonts/lora-latin-700-normal.woff2',
  './assets/fonts/inter-latin-400-normal.woff2',
  './assets/fonts/inter-latin-500-normal.woff2',
  './assets/fonts/inter-latin-600-normal.woff2',
  './assets/fonts/inter-latin-700-normal.woff2',
  './assets/fonts/indopak-quran.ttf'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.allSettled(
        PRECACHE.map((url) => cache.add(url).catch(() => null))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => {
        if (k !== VERSION) return caches.delete(k);
        return null;
      })))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  /* Navigation / SPA fallback — always serve the cached shell. */
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith(
      caches.match('./index.html')
        .then((res) => res || fetch(req))
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  /* Same-origin assets: cache-first, then network (and cache). */
  if (url.origin === self.location.origin) {
    /* config.js is edited by the user — always fetch fresh, fall back to cache. */
    if (url.pathname.endsWith('/js/config.js')) {
      event.respondWith(
        fetch(req).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(VERSION).then((c) => c.put(req, clone));
          }
          return res;
        }).catch(() => caches.match(req))
      );
      return;
    }

    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque') && res.type !== 'error') {
            const clone = res.clone();
            caches.open(VERSION).then((c) => c.put(req, clone));
          }
          return res;
        }).catch(() => cached);
      })
    );
    return;
  }

  /* Cross-origin: network only. */
  event.respondWith(fetch(req));
});
