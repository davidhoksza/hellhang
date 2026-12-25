// Offline cache. Bump VERSION on each release: it is also the number shown in Settings.
const VERSION = 'hellhang-v0.12.0';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'update.js', 'data.js', 'seed.js', 'manifest.webmanifest', 'onsight.webp', 'icon.svg', 'icon-192.png', 'icon-512.png'];
// A new version downloads completely, then waits until the user installs it (update.js) or closes the app.
// 'reload' skips the browser's HTTP cache, so a release never mixes old and new files.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
// Only removes old copies of the app files. Workouts and history are in localStorage, which is never touched here.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('hellhang-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => {
  if (e.data === 'version') e.ports[0]?.postMessage(VERSION.replace('hellhang-v', ''));
  if (e.data === 'install') self.skipWaiting();
});
// Serve the installed version; go to the network only for files that are not part of it.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
