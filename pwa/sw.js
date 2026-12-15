/* Service worker versi HP. Data selalu dari Supabase (tidak disimpan di sini).
   Berkas tampilan: ambil dari jaringan dulu supaya selalu versi terbaru; cache hanya cadangan saat sinyal hilang. */
const CACHE = 'cuti-hp-3';
const DASAR = ['./', './index.html', './pwa.css', './hp.js', './manifest.webmanifest', './ikon-192.png',
  '../web/tema.css', '../web/config.js', '../web/cuti-logika.js', '../web/kop-surat.js', '../web/surat-transport.js', '../web/kartu-cuti.js', '../web/app.js', '../web/xlsx-mini.js', '../web/favicon.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(DASAR)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // Supabase, CDN, font: langsung ke jaringan
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const salin = r.clone(); caches.open(CACHE).then(c => c.put(e.request, salin)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
