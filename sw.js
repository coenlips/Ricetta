// Service worker: zorgt dat de app ook offline werkt.
// Verhoog VERSION na elke wijziging, samen met APP_VERSION in app.js (major.minor.patch:
// hele punt = grote vernieuwing, tiende = nieuwe functie, honderdste = kleine aanpassing of fix).
const VERSION = 'v1.93.0';
const CACHE = `recepten-${VERSION}`;
const FILES = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'via.js',
  'i18n.js',
  'en.js',
  'db.js',
  'config.js',
  'sync.js',
  'samen.js',
  'omgeving.js',
  'timer.js',
  'caption.js',
  'importer.js',
  'shopping.js',
  'barcode.js',
  'scanner.js',
  'pdf.js',
  'menus.js',
  'weeks.js',
  'plannen.js',
  'connecties.js',
  'adapt.js',
  'nutrition.js',
  'egg.js',
  'vendor/qrcode.js',
  'manifest.webmanifest',
  'icons/apple-touch-icon-w.png',
  'icons/icon-192-w.png',
  'icons/favicon-32-w.png',
  'icons/icon-512-w.png',
  'icons/icon-512-maskable-w.png',
  'fonts/bebas-neue-400.woff2',
  'fonts/oswald-300.woff2',
  'fonts/oswald-500.woff2',
  'fonts/oswald-600.woff2',
  'images/bolognese.jpg',
  'images/fork.png',
  ...Array.from({ length: 8 }, (_, i) => `images/placeholders/p${i + 1}.svg`),
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Eerst netwerk (zodat updates direct binnenkomen), cache als terugval bij offline.
// 'no-cache' dwingt de browser om bij de server te controleren of er een nieuwere
// versie is, in plaats van een tot 10 minuten oude kopie te gebruiken.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

// Pushmeldingen van de server (nieuwe boodschappen, of voor de beheerder). iOS wil dat elke push een melding laat zien.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  const jobs = [self.registration.showNotification(d.title || 'Ricetta', {
    body: d.body || '', tag: d.tag || 'ricetta', icon: 'icons/icon-192-w.png', data: { url: d.url || '' },
  })];
  if (typeof d.badge === 'number' && 'setAppBadge' in self.navigator) jobs.push((d.badge > 0 ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge()).catch(() => {}));
  e.waitUntil(Promise.all(jobs.map(j => j.catch(() => {}))));
});

// Tik op een melding: open de app (of breng hem naar voren) op het juiste scherm
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list[0];
    if (c) return c.focus().then(w => { if (url) (w || c).postMessage({ go: url }); });
    return self.clients.openWindow('./' + url);
  }));
});
