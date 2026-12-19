const CACHE = 'frameshelf-shell-v7';
const FILES = ['./', './index.html', './style.css', './app.mjs', './library.mjs', './media-store.mjs', './manifest.webmanifest', './assets/logo.svg', './assets/brand-mark.svg', './assets/icon.svg', './assets/frameshelf.ico', './assets/icon-180.png', './assets/icon-192.png', './assets/icon-512.png', './assets/icon-maskable-512.png', './assets/orbit.svg', './assets/tide.svg', './assets/mountains.svg', './media/quiet-orbit.mp4', './media/tidal-light.mp4', './media/paper-mountains.mp4'];
FILES.push('./discovery.mjs');
const SHELL = new Set(FILES.map((path) => new URL(path, self.location.href).href));
self.addEventListener('install', (event) => { event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (event) => { event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('frameshelf-shell-') && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.headers.has('range')) {
    event.respondWith((async () => {
      const cached = await caches.match(event.request.url);
      const match = /^bytes=(\d+)-(\d*)$/.exec(event.request.headers.get('range'));
      if (!cached || !match) return fetch(event.request);
      const blob = await cached.blob(), start = Number(match[1]), end = match[2] ? Math.min(Number(match[2]), blob.size - 1) : blob.size - 1;
      if (start >= blob.size || end < start) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
      return new Response(blob.slice(start, end + 1), { status: 206, headers: { 'Content-Type': blob.type, 'Content-Range': `bytes ${start}-${end}/${blob.size}`, 'Content-Length': String(end-start+1), 'Accept-Ranges': 'bytes' } });
    })());
    return;
  }
  if (!SHELL.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request);
      if (response.ok) try { await cache.put(event.request, response.clone()); } catch { /* Storage may be full. */ }
      return response;
    } catch (error) {
      const cached = await cache.match(event.request);
      if (cached) return cached;
      throw error;
    }
  })());
});
