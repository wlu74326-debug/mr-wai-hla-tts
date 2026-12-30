const CACHE_NAME = 'mr-wai-hla-v10.5.0';
const CORE_ASSETS = [
  './',
  './index.html', './recap.html', './recap-old.html',
  './offline.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  // Cache new app shell in background WITHOUT auto-activating.
  // Activation happens ONLY when the user explicitly clicks "Update တင်မည်".
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        CORE_ASSETS.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      ))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Always fetch live status files (never cache) so update alerts & remote revoke stay real-time
  if (url.pathname.endsWith('/revoked.json') || url.pathname.endsWith('/version.json') ||
      event.request.url.includes('revoked.json') || event.request.url.includes('version.json')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }

  // Let external requests (Gemini API, Groq API, CDN fonts, etc.) go straight to network
  if (url.origin !== self.location.origin) return;

  // Cache-First for same-origin app shell so users stay on their current version
  // until they explicitly approve updating.
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => (event.request.mode === 'navigate' ? caches.match('./offline.html') : undefined));
    })
  );
});
