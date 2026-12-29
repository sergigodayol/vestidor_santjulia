// Service worker del Vestidor: la interfície s'obre sense connexió i es carrega més ràpid.
// Les dades (Supabase, full de càlcul) NO es guarden mai: sempre van a la xarxa.
const VERSIO = 'vestidor-v8';
const BASE = ['./', 'index.html', 'dashboard.html', 'recuperar.html', 'manifest.json', 'escut.png', 'icon-192.png', 'icon-512.png', 'vendor/supabase-js-2.120.1.js', 'config.js', 'wrapped.js', 'wrapped.css'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSIO).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((claus) => Promise.all(claus.filter((k) => k !== VERSIO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // Supabase, Google Sheets, FCF, fonts: directes a la xarxa

  // Pàgines: xarxa primer (així les actualitzacions arriben sempre); sense connexió, l'última còpia
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith(
      fetch(req).then((r) => { const c = r.clone(); caches.open(VERSIO).then((ca) => ca.put(req, c)); return r; })
        .catch(() => caches.match(req).then((r) => r || caches.match('dashboard.html')))
    );
    return;
  }

  // Imatges i resta d'estàtics: cau primer i s'actualitza en segon pla
  e.respondWith(
    caches.match(req).then((cau) => {
      const xarxa = fetch(req).then((r) => {
        if (r && r.ok) { const c = r.clone(); caches.open(VERSIO).then((ca) => ca.put(req, c)); }
        return r;
      }).catch(() => cau);
      return cau || xarxa;
    })
  );
});
