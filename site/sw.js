// Stores every app file on the first visit, then serves them from the device.
// The version and file list below are written by `npm run stamp`. A test fails if they are out of date.
/* stamp:start */
const VERSION = '49b789790ebe';
const FILES = [
  'css/app.css',
  'fonts/OFL.txt',
  'fonts/overpass.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'img/arrow.svg',
  'img/border.svg',
  'img/needle.svg',
  'img/running-stitch.svg',
  'img/wordmark.svg',
  './',
  'js/app.js',
  'js/color.js',
  'js/convert.js',
  'js/converter.js',
  'js/estimate.js',
  'js/format.js',
  'js/install.js',
  'js/layout.js',
  'js/picture.js',
  'js/qr.js',
  'js/save.js',
  'js/share.js',
  'js/store.js',
  'js/styles.js',
  'js/surfaces.js',
  'js/threads.js',
  'js/window.js',
  'js/worker.js',
  'manifest.webmanifest',
  'sample/sample.png',
];
/* stamp:end */

// the app's first name, kept so caches from older versions are still found and deleted
const PREFIX = 'gridcraft-app-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  const files = FILES.map((path) => new Request(path, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(files)));
});

self.addEventListener('activate', (event) => {
  const clean = async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  };
  event.waitUntil(clean());
});

// a new version waits until the person presses Update now
self.addEventListener('message', ({ data }) => {
  if (data === 'use-new-version') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const answer = async () => {
    const cache = await caches.open(CACHE);
    const stored = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return stored ?? fetch(request);
  };
  event.respondWith(answer());
});
