// tiny traditions LIVE service worker.
// - Pages: network first, falling back to the last good copy (solo games keep working offline).
// - /_next/static, fonts, icons: cache first (file names are content-hashed).
// - /api and room traffic: always network.
// After the first visit, every game's host page and its assets are fetched in the background.
const VERSION = 'tt-v1';
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const GAMES = ['roll-and-swap', 'bingo', 'trivia', 'charades', 'most-likely-to', 'this-or-that', 'three-in-five', 'minute-challenges', 'left-right', 'treasure-hunt'];
const WARM = ['/', '/create', ...GAMES.map((g) => `/play/${g}`)];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(PAGES).then((c) => c.add('/')).catch(() => {}));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (!key.startsWith(VERSION)) await caches.delete(key);
    await self.clients.claim();
  })());
});

const isAsset = (url) => url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/brand/') || /\.(?:woff2?|ttf|svg|png|webp)$/.test(url.pathname);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/r/') || url.pathname.startsWith('/join/')) return;

  if (isAsset(url)) {
    event.respondWith(caches.open(ASSETS).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const c = await caches.open(PAGES);
      try {
        const res = await fetch(req);
        if (res.ok) c.put(url.pathname, res.clone());
        return res;
      } catch {
        return (await c.match(url.pathname)) || (await c.match('/')) || new Response('You are offline. Reconnect and try again.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      }
    })());
  }
});

// The page asks us to warm the cache once it has loaded (so we never compete with first paint).
self.addEventListener('message', (event) => {
  if (event.data !== 'warm') return;
  event.waitUntil((async () => {
    const pages = await caches.open(PAGES);
    const assets = await caches.open(ASSETS);
    for (const path of WARM) {
      try {
        const res = await fetch(path, { credentials: 'same-origin' });
        if (!res.ok) continue;
        await pages.put(path, res.clone());
        const html = await res.text();
        const urls = new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]));
        for (const u of urls) if (!(await assets.match(u))) await assets.add(u).catch(() => {});
      } catch { /* offline or blocked: try again next visit */ }
    }
  })());
});
