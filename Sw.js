// Uncle Group Sports — Service Worker v2
// Strategy: cache-first for app shell, network-first for API calls

const CACHE_NAME = 'uncle-group-v2';

// Files to pre-cache on install
const APP_SHELL = [
  '/uncle-group-badminton-expenses/',
  '/uncle-group-badminton-expenses/index.html',
  '/uncle-group-badminton-expenses/cricket-scoring-app.html',
  '/uncle-group-badminton-expenses/badminton-scoring-app.html',
  '/uncle-group-badminton-expenses/game-stats.html',
  '/uncle-group-badminton-expenses/manifest.json',
  '/uncle-group-badminton-expenses/icons/icon-192.png',
  '/uncle-group-badminton-expenses/icons/icon-512.png',
  '/uncle-group-badminton-expenses/icons/apple-touch-icon.png',
];

// ── Install: pre-cache the app shell ──────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

// ── Activate: delete old caches ───────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// ── Fetch: serve strategy based on request type ───────────
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // 1. Always network for Supabase API (live data must be fresh)
  if (url.hostname.includes('supabase.co')) {
    event.respondWith(
      fetch(event.request).catch(() =>
        new Response(JSON.stringify({ error: 'offline' }), {
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );
    return;
  }

  // 2. Always network for CDN dependencies (Tailwind, Supabase JS, Chart.js)
  if (url.hostname.includes('cdn.jsdelivr.net') ||
      url.hostname.includes('cdn.tailwindcss.com') ||
      url.hostname.includes('esm.sh')) {
    event.respondWith(
      fetch(event.request)
        .then(res => {
          // Cache CDN files after first fetch
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // 3. Cache-first for everything else (HTML, icons, manifest)
  event.respondWith(
    caches.match(event.request)
      .then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(res => {
          // Cache new responses
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return res;
        });
      })
  );
});