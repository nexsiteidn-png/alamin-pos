/* =====================================================================
 * ALAMIN POS — Service Worker (PWA) · v1.22.1
 *  - Aset aplikasi & halaman: SELALU dari perangkat dulu → buka instan, tidak menunggu internet, tetap jalan offline.
 *  - Berkas berversi (?v=) tidak diunduh ulang; hanya config.js & index.html yang diperiksa di latar.
 *  - API Google Apps Script & login Google: TIDAK PERNAH di-cache.
 *  - Push notification: tampil di panel notifikasi walau aplikasi ditutup; ditekan → buka halaman terkait.
 * Naikkan VERSI setiap rilis agar perangkat mengambil berkas terbaru.
 * ===================================================================== */
var VERSI = 'alamin-1.22.1', V = '?v=1.22.1';
var JS = ['config', 'inti/ikon', 'inti/util', 'inti/tema', 'inti/api', 'inti/router', 'inti/shell', 'inti/offline', 'inti/sinyal', 'inti/latar-dash', 'inti/push', 'inti/app',
  'hal/login', 'hal/dashboard', 'hal/grafik', 'hal/pengaturan', 'hal/monitoring', 'hal/segera', 'hal/barang', 'hal/kandungan', 'hal/library', 'hal/lembar-opname', 'hal/inventori', 'hal/koreksi', 'hal/cekstok', 'logika/hitung', 'hal/struk', 'hal/kasir',
  'hal/retur', 'hal/riwayat', 'hal/suratpesanan', 'hal/cek', 'vendor/qrcode', 'hal/supplier', 'hal/pelanggan', 'hal/pengeluaran', 'hal/fotofaktur', 'hal/editor-foto', 'hal/cari-foto', 'hal/ekspor', 'hal/laporan', 'hal/mutasi', 'hal/kas', 'logika/impor', 'hal/baca-excel', 'hal/impor'];
var INTI = ['./index.html', './manifest.webmanifest', './css/app.css' + V].concat(JS.map(function (x) { return './js/' + x + '.js' + V; }), [
  './fonts/inter-var.woff2', './fonts/urbanist-600.woff2', './fonts/urbanist-700.woff2', './fonts/urbanist-800.woff2',
  './img/logo.png', './img/icon-192.png', './img/lencana.png', './img/favicon.png', './img/latar-daun-lebar.webp', './img/latar-apotek-etalase.webp', './img/latar-kartu-laporan.webp', './img/logo-masuk.webp', './img/latar-masuk-lebar.webp', './img/latar-masuk-tegak.webp', './img/apple-touch-icon.png', './img/stok-kosong.webp']);
var FOTO = []; for (var i = 1; i <= 29; i++) FOTO.push('./img/produk/p' + ('00' + i).slice(-3) + '.webp');            // foto produk contoh: ikut tersedia offline
var JANGAN_CACHE = /script\.google\.com|script\.googleusercontent\.com|accounts\.google\.com|oauth2\.googleapis\.com|googleapis\.com/;

self.addEventListener('install', function (e) {
  var isi = function (c, L) { return Promise.all(L.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () { }); })); };      // satu berkas gagal tidak menggagalkan semua
  e.waitUntil(caches.open(VERSI).then(function (c) { return isi(c, INTI).then(function () { return isi(c, FOTO); }); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('alamin-') === 0 && k !== VERSI && k !== 'alamin-foto'; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }).then(function () { rapikanFoto(); }));            // tidak ditunggu, supaya halaman tidak ikut menunggu
});
function perbarui(req, kunci) {
  return fetch(req).then(function (res) { if (res && res.ok && res.type === 'basic') { var s = res.clone(); caches.open(VERSI).then(function (c) { c.put(kunci || req, s); }); } return res; });
}
/* ---------- Foto produk dari Google Drive (v1.22.1) ----------
 * drive.google.com tidak mengizinkan isinya dibaca (jawaban "opaque"), dan browser menghitung tiap jawaban seperti itu ±7 MB walau fotonya hanya ±20 KB.
 * Karena itu foto diambil dari alamat Google yang mengizinkan (lh3…/d/ID), sehingga dihitung sesuai ukuran aslinya. Bila ditolak, kembali ke alamat lama. */
var RUANG = 'alamin-foto', FOTO_MAKS = 3000, FOTO_BURAM = 120, corsGagal = 0, corsJeda = 0, nSimpan = 0, antreTukar = [], tukarJalan = 0;
function alamatCors(url) {
  var m = url.href.match(/^https:\/\/drive\.google\.com\/thumbnail\?id=([\w-]+)&sz=(w\d+)/);
  return m ? 'https://lh3.googleusercontent.com/d/' + m[1] + '=' + m[2] : /(^|\.)googleusercontent\.com$/.test(url.hostname) ? url.href : '';
}
function ambilCors(url) {
  var t = alamatCors(url); if (!t || Date.now() < corsJeda) return Promise.reject(new Error('lewati'));
  return fetch(t, { mode: 'cors', credentials: 'omit' }).then(function (r) { if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) throw new Error('bukan foto'); corsGagal = 0; return r; })
    .catch(function (er) { if (self.navigator.onLine !== false && ++corsGagal >= 4) { corsGagal = 0; corsJeda = Date.now() + 9e5; } throw er; });          // 4× gagal beruntun: 15 menit memakai alamat lama saja
}
function simpanFoto(c, req, res) {
  return c.put(req, res).then(function () { if (++nSimpan % 25 === 0) return rapikanFoto(); }).catch(function () { return rapikanFoto(true); });            // ruang penuh: bersihkan, jangan sampai data penjualan offline tidak kebagian tempat
}
function rapikanFoto(penuh) {
  var est = self.navigator.storage && self.navigator.storage.estimate ? self.navigator.storage.estimate().catch(function () { return {}; }) : Promise.resolve({});
  return Promise.all([caches.open(RUANG), est]).then(function (h) {
    var c = h[0], sesak = penuh || (h[1].quota && h[1].usage / h[1].quota > .4);
    return c.keys().then(function (K) {
      return Promise.all(K.map(function (k) { return c.match(k).then(function (r) { return !!r && r.type === 'opaque'; }); })).then(function (B) {
        var buram = K.filter(function (_, i) { return B[i]; }), buang = buram.slice(0, Math.max(0, buram.length - (sesak ? 30 : FOTO_BURAM))); if (K.length - buang.length > FOTO_MAKS) buang = buang.concat(K.filter(function (k) { return buang.indexOf(k) < 0; }).slice(0, K.length - buang.length - FOTO_MAKS));
        return Promise.all(buang.map(function (k) { return c.delete(k); }));                                                                                // yang tertua dulu; diunduh lagi bila ditampilkan
      });
    });
  }).catch(function () { });
}
/* Simpanan lama yang "±7 MB" diganti sedikit demi sedikit saat fotonya tampil (dua-dua, di latar) */
function tukar(c, req, url) { return new Promise(function (ok) { antreTukar.push([c, req, url, ok]); lanjutTukar(); }); }
function lanjutTukar() {
  if (tukarJalan >= 2 || !antreTukar.length) return; var x = antreTukar.shift(); tukarJalan++;
  ambilCors(x[2]).then(function (r) { return x[0].put(x[1], r); }).catch(function () { }).then(function () { tukarJalan--; x[3](); lanjutTukar(); });
}
function foto(e, req, url) {
  return caches.open(RUANG).then(function (c) { return c.match(req).then(function (hit) {
    if (hit) { if (hit.type === 'opaque' && self.navigator.onLine !== false && Date.now() >= corsJeda) e.waitUntil(tukar(c, req, url)); return hit; }
    return ambilCors(url).then(function (r) { e.waitUntil(simpanFoto(c, req, r.clone())); return r; }, function () {
      return fetch(req).then(function (r) { if (r.ok || r.type === 'opaque') e.waitUntil(simpanFoto(c, req, r.clone())); return r; });
    });
  }); });
}
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || JANGAN_CACHE.test(url.hostname)) return;          // API & login langsung ke jaringan
  if (/(^|\.)googleusercontent\.com$|^drive\.google\.com$/.test(url.hostname) && req.destination === 'image') { e.respondWith(foto(e, req, url)); return; }   // foto produk Drive: cache-dulu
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
