'use strict';

/* Todo se pide siempre a la red, salvo la mascota y el video del neumático,
   que se guardan en Cache Storage para no volver a descargarlos. */
var KEEP_CACHE = 'seo-keep-assets-v1';
var KEEP_PATHS = [
  new URL('./img/zorro.png', self.location.href).pathname,
  new URL('./video/rueda-loop.mp4', self.location.href).pathname
];

function isKeptAsset(url) {
  return url.origin === self.location.origin && KEEP_PATHS.indexOf(url.pathname) !== -1;
}

async function handleKeptAsset(url) {
  var cache = await caches.open(KEEP_CACHE);
  var cached = await cache.match(url.href);
  if (cached) return cached;

  var response = await fetch(url.href, { cache: 'no-store' });
  if (response && response.ok && response.status === 200) {
    try {
      await cache.put(url.href, response.clone());
    } catch (error) {}
  }
  return response;
}

self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key === KEEP_CACHE) return Promise.resolve();
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isKeptAsset(url)) {
    event.respondWith(handleKeptAsset(url));
    return;
  }

  event.respondWith(
    fetch(request, { cache: 'no-store' }).catch(function () {
      return new Response('Sin conexión', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })
  );
});
