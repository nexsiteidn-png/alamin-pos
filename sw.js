/* =====================================================================
 * ALAMIN POS — Service Worker (PWA)
 *  - Aset aplikasi: cache dulu, segarkan di latar (buka instan, tetap jalan offline)
 *  - Navigasi: jaringan dulu, cadangan index.html saat offline
 *  - API Google Apps Script & login Google: TIDAK PERNAH di-cache
 * Naikkan VERSI setiap rilis agar perangkat mengambil berkas terbaru.
 * ===================================================================== */
var VERSI = 'alamin-1.6.1';
var INTI = [
  './', './index.html', './manifest.webmanifest', './css/app.css?v=1.6.1',
  './js/config.js?v=1.6.1', './js/inti/ikon.js?v=1.6.1', './js/inti/util.js?v=1.6.1', './js/inti/tema.js?v=1.6.1', './js/inti/api.js?v=1.6.1',
  './js/inti/router.js?v=1.6.1', './js/inti/shell.js?v=1.6.1', './js/inti/offline.js?v=1.6.1', './js/inti/app.js?v=1.6.1',
  './js/hal/login.js?v=1.6.1', './js/hal/dashboard.js?v=1.6.1', './js/hal/grafik.js?v=1.6.1', './js/hal/pengaturan.js?v=1.6.1',
  './js/hal/monitoring.js?v=1.6.1', './js/hal/segera.js?v=1.6.1',
  './js/hal/barang.js?v=1.6.1', './js/hal/library.js?v=1.6.1', './js/hal/inventori.js?v=1.6.1', './js/hal/cekstok.js?v=1.6.1',
  './js/logika/hitung.js?v=1.6.1', './js/hal/struk.js?v=1.6.1', './js/hal/kasir.js?v=1.6.1',
  './js/hal/retur.js?v=1.6.1', './js/hal/riwayat.js?v=1.6.1', './js/hal/suratpesanan.js?v=1.6.1', './js/hal/cek.js?v=1.6.1', './js/vendor/qrcode.js?v=1.6.1', './js/hal/supplier.js?v=1.6.1', './js/hal/pelanggan.js?v=1.6.1', './js/hal/pengeluaran.js?v=1.6.1', './js/hal/fotofaktur.js?v=1.6.1', './js/hal/editor-foto.js?v=1.6.1', './js/hal/ekspor.js?v=1.6.1', './js/hal/laporan.js?v=1.6.1', './js/hal/mutasi.js?v=1.6.1', './js/hal/kas.js?v=1.6.1',
  './fonts/inter-var.woff2', './fonts/urbanist-600.woff2', './fonts/urbanist-700.woff2', './fonts/urbanist-800.woff2',
  './img/logo.png', './img/icon-192.png', './img/favicon.png', './img/latar-daun-lebar.webp', './img/latar-apotek-lebar.webp', './img/latar-apotek-tegak.webp', './img/apple-touch-icon.png'
];
var JANGAN_CACHE = /script\.google\.com|script\.googleusercontent\.com|accounts\.google\.com|oauth2\.googleapis\.com|googleapis\.com/;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSI).then(function (c) {
    return Promise.all(INTI.map(function (u) { return c.add(u).catch(function () { }); }));   // satu berkas gagal tidak menggagalkan semua
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('alamin-') === 0 && k !== VERSI && k !== 'alamin-foto'; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || JANGAN_CACHE.test(url.hostname)) return;          // API & login langsung ke jaringan
  if (/(^|\.)googleusercontent\.com$|^drive\.google\.com$/.test(url.hostname) && req.destination === 'image') {   // foto produk Drive: cache-dulu
    e.respondWith(caches.open('alamin-foto').then(function (c) { return c.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { c.put(req, res.clone()); return res; }).catch(function () { return hit; }); }); }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) { var salin = res.clone(); caches.open(VERSI).then(function (c) { c.put('./index.html', salin); }); return res; })
      .catch(function () { return caches.match('./index.html').then(function (r) { return r || caches.match('./'); }); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    var jaringan = fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') { var salin = res.clone(); caches.open(VERSI).then(function (c) { c.put(req, salin); }); }
      return res;
    }).catch(function () { return hit; });
    return hit || jaringan;
  }));
});
