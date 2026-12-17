/* Offline support: keeps the app's own files on the phone.
   Pages load from the network when online (so updates show up right away) and
   from this cache when offline. Calls to the Google Sheet are never cached. */
var CACHE = 'workouts-v31';
var FILES = [
  './',
  'index.html',
  'today.html',
  'logger.html',
  'progress.html',
  'api.js',
  'admin.html',
  'push.js',
  'lock.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    // no-cache: always ask the server, so a phone never shows a page older than the last update.
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        // One copy per page: admin.html?t=… updates admin.html instead of adding a new entry each time
        e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(req.url.split('?')[0], copy); }).catch(function () {}));
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()); });
    })
  );
});

/* Rest-over alert: sent by the rest-push server at the moment a rest timer ends (see push.js). The push carries
   no data, so the text is fixed. */
self.addEventListener('push', function (e) {
  e.waitUntil(self.registration.showNotification('Rest over', { body: 'Start your next set.', tag: 'rest-over', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png' }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) if ('focus' in list[i]) return list[i].focus();
    return self.clients.openWindow('./');
  }));
});
