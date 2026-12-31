// Offline support for the installed game. Only the game's own files are
// cached, and the network always wins when it answers: a change shows on the
// next load, and the cache is only a fallback for offline play. Anything else
// on this origin (tools pages, candidate art) is never touched. Sprites and
// modules are cached as they load, so a game played once works offline.
const CACHE = 'lemonade-stand-v49';
const FILES = ['./', './index.html', './app.js', './src/rules.js', './src/kid.js', './src/themes/lemonade.js', './dist/style.css', './manifest.webmanifest', './icons/favicon-32.png', './icons/apple-touch-icon.png'];
const SHELL = new Set(FILES.map((path) => new URL(path, self.location).href));
const FOLDERS = ['./assets/sprites/', './src/'].map((path) => new URL(path, self.location).href);
const ours = (href) => SHELL.has(href) || FOLDERS.some((folder) => href.startsWith(folder));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (!ours(url.href)) return;
  event.respondWith(fetch(event.request).then((response) => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(event.request, copy)); }
    return response;
  }).catch(() => caches.match(event.request)));
});
