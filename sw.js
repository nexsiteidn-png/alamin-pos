/* =====================================================================
 * ALAMIN POS — Service Worker (PWA) · v1.14.0
 *  - Aset aplikasi & halaman: SELALU dari perangkat dulu → buka instan, tidak menunggu internet, tetap jalan offline.
 *  - Berkas berversi (?v=) tidak diunduh ulang; hanya config.js & index.html yang diperiksa di latar.
 *  - API Google Apps Script & login Google: TIDAK PERNAH di-cache.
 *  - Push notification: tampil di panel notifikasi walau aplikasi ditutup; ditekan → buka halaman terkait.
 * Naikkan VERSI setiap rilis agar perangkat mengambil berkas terbaru.
 * ===================================================================== */
var VERSI = 'alamin-1.14.0', V = '?v=1.14.0';
var JS = ['config', 'inti/ikon', 'inti/util', 'inti/tema', 'inti/api', 'inti/router', 'inti/shell', 'inti/offline', 'inti/sinyal', 'inti/latar-dash', 'inti/push', 'inti/app',
  'hal/login', 'hal/dashboard', 'hal/grafik', 'hal/pengaturan', 'hal/monitoring', 'hal/segera', 'hal/barang', 'hal/library', 'hal/lembar-opname', 'hal/inventori', 'hal/koreksi', 'hal/cekstok', 'logika/hitung', 'hal/struk', 'hal/kasir',
  'hal/retur', 'hal/riwayat', 'hal/suratpesanan', 'hal/cek', 'vendor/qrcode', 'hal/supplier', 'hal/pelanggan', 'hal/pengeluaran', 'hal/fotofaktur', 'hal/editor-foto', 'hal/ekspor', 'hal/laporan', 'hal/mutasi', 'hal/kas', 'logika/impor', 'hal/baca-excel', 'hal/impor'];
var INTI = ['./index.html', './manifest.webmanifest', './css/app.css' + V].concat(JS.map(function (x) { return './js/' + x + '.js' + V; }), [
  './fonts/inter-var.woff2', './fonts/urbanist-600.woff2', './fonts/urbanist-700.woff2', './fonts/urbanist-800.woff2',
  './img/logo.png', './img/icon-192.png', './img/lencana.png', './img/favicon.png', './img/latar-daun-lebar.webp', './img/latar-apotek-etalase.webp', './img/logo-masuk.webp', './img/latar-masuk-lebar.webp', './img/latar-masuk-tegak.webp', './img/apple-touch-icon.png', './img/stempel-habis.webp'],
  ['semua', 'diskon', 'favorit', 'umum', 'sirup', 'tablet', 'salep', 'alkes', 'supositoria', 'tetes', 'injeksi', 'nonobat', 'nasal', 'inhalasi', 'vitamin', 'herbal', 'bayi', 'bebas', 'terbatas', 'keras', 'p3k', 'lain'].map(function (x) { return './img/kategori/' + x + '.webp'; }));
var FOTO = []; for (var i = 1; i <= 29; i++) FOTO.push('./img/produk/p' + ('00' + i).slice(-3) + '.webp');            // foto produk contoh: ikut tersedia offline
var JANGAN_CACHE = /script\.google\.com|script\.googleusercontent\.com|accounts\.google\.com|oauth2\.googleapis\.com|googleapis\.com/;

self.addEventListener('install', function (e) {
  var isi = function (c, L) { return Promise.all(L.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () { }); })); };      // satu berkas gagal tidak menggagalkan semua
  e.waitUntil(caches.open(VERSI).then(function (c) { return isi(c, INTI).then(function () { return isi(c, FOTO); }); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('alamin-') === 0 && k !== VERSI && k !== 'alamin-foto'; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function perbarui(req, kunci) {
  return fetch(req).then(function (res) { if (res && res.ok && res.type === 'basic') { var s = res.clone(); caches.open(VERSI).then(function (c) { c.put(kunci || req, s); }); } return res; });
}
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || JANGAN_CACHE.test(url.hostname)) return;          // API & login langsung ke jaringan
  if (/(^|\.)googleusercontent\.com$|^drive\.google\.com$/.test(url.hostname) && req.destination === 'image') {   // foto produk Drive: cache-dulu
    e.respondWith(caches.open('alamin-foto').then(function (c) { return c.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }); }); }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then(function (hit) {
      var jaring = perbarui(new Request('./index.html', { cache: 'no-cache' }), './index.html');
      if (hit) { e.waitUntil(jaring.catch(function () { })); return hit; }
      return jaring.catch(function () { return fetch(req); });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    if (!hit) return perbarui(req);
    if (/\/js\/config\.js$/.test(url.pathname)) e.waitUntil(perbarui(new Request(req.url, { cache: 'no-cache' }), req).catch(function () { }));
    return hit;
  }));
});

/* ---------- Push notification ---------- */
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { }
  var judul = d.judul || 'AL AMIN POS', isi = d.isi || 'Ada kabar baru. Ketuk untuk membuka.';
  e.waitUntil(Promise.all([
    self.registration.showNotification(judul, { body: isi, icon: './img/icon-192.png', badge: './img/lencana.png', tag: d.tag || 'alamin', lang: 'id', data: { url: d.url || '#/' }, timestamp: Date.now() }),       // tag sama → menggantikan, bukan menumpuk
    self.clients.matchAll({ type: 'window' }).then(function (L) { L.forEach(function (c) { c.postMessage({ jenis: 'push', judul: judul, isi: isi }); }); })
  ]));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var hash = String((e.notification.data || {}).url || '#/'); if (!/^#\//.test(hash)) hash = '#/';                 // hanya halaman di dalam aplikasi ini
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (L) {
    var c = L.filter(function (x) { return x.url.indexOf(self.registration.scope) === 0; })[0];
    if (c) { c.postMessage({ jenis: 'buka', url: hash }); return c.focus(); }
    return self.clients.openWindow(self.registration.scope + hash);
  }));
});
