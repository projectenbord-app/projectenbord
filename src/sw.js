// Bewaart alleen de app zelf. Antwoorden van GitHub en tokens komen hier nooit in.
// __VERSIE__ en __BESTANDEN__ worden bij de build ingevuld.
const VOOR = 'projectenbord-app-';
const CACHE = VOOR + __VERSIE__;
const BESTANDEN = __BESTANDEN__;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(BESTANDEN.map((b) => new Request(b, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  // Andere apps op hetzelfde adres delen deze opslag: alleen eigen oude versies weg.
  e.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n.startsWith(VOOR) && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const vraag = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(vraag, { ignoreSearch: true })).then((r) => r ?? fetch(e.request)));
});
