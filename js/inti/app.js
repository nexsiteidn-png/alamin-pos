/* =====================================================================
 * ALAMIN POS — Urutan mulai aplikasi
 * 1. Terapkan branding tersimpan (logo & nama langsung tampil)
 * 2. Mode demo? muat logika + adaptor demo
 * 3. Sesi tersimpan? gambar kerangka + halaman dari boot tersimpan (0 menunggu),
 *    lalu segarkan boot diam-diam (turbo2 §4.3 "F5 tanpa menunggu")
 * 4. Tidak ada sesi → layar login
 * ===================================================================== */
var App = {
  promptPasang: null,
  LOGIKA: ['js/logika/inti.js', 'js/logika/skema.js', 'js/logika/rekap.js', 'js/logika/pengaturan.js', 'js/logika/pengguna.js',
    'js/logika/dashboard.js', 'js/logika/monitoring.js', 'js/logika/barang.js', 'js/logika/hitung.js', 'js/logika/kasir.js', 'js/logika/transaksi.js', 'js/logika/pembelian.js', 'js/logika/operasional.js', 'js/logika/fotofaktur.js', 'js/logika/laporan.js', 'js/logika/suratpesanan.js', 'js/logika/notifikasi.js', 'js/logika/push.js', 'js/logika/keuangan.js', 'js/logika/impor.js', 'js/logika/carifoto.js', 'js/logika/demo-data.js', 'js/demo/adapter.js'],
  mulai: function () {
    Tema.terapkan(Tema.muatLokal());
    App.daftarSW();
    // v1.5.2: logika demo diunduh paralel (dijalankan berurutan); layar masuk tidak menunggunya
    var siapDemo = App.siapDemo = API.demo() ? Promise.all(App.LOGIKA.map(function (s) { return Skrip.muat(s, { urut: true }); })) : Promise.resolve();
    var cek = location.hash.match(/^#\/cek\/([A-Za-z0-9-]{10,40})/);      // Tahap 6: halaman publik cek keaslian SP (tanpa login)
    if (!cek && !Sesi.muat()) { App.keLogin(); siapDemo.catch(App.galatMulai); return; }
    siapDemo.then(function () {
      if (cek) { Skrip.muat('js/hal/cek.js').then(function () { CekSP.tampil(cek[1].replace(/-/g, '')); Splash.tutup(); }).catch(App.galatMulai); return; }
      if (Sesi.muat()) {
        var lama = Sesi.bootTersimpan();
        if (lama) {
          var buka = function (b0) {
            Sesi.terapkanBoot(b0); Shell.pasang(b0);
            return Promise.race([Data.pulihkanSesi(), jeda(350)]).then(function () { Router.tampilkan(); Splash.tutup(); });      // data terakhir di perangkat langsung tampil
          };
          if (Sesi.habis && navigator.onLine !== false) {                     // sesi lewat 12 jam: tanya server dulu; server tak terjangkau → lanjut memakai data di perangkat
            Promise.race([API.panggil('auth.boot', {}, { diam: true, ulang: false, batasMs: 7000 }), jeda(7000).then(function () { throw new ApiError('JARINGAN', ''); })])
              .then(function (b) { return buka(b).then(App.idle); }, function (er) { if (er.code === 'AUTH_REQUIRED') { Sesi.berakhir(er.message); return; } return buka(lama).then(App.idle); }).catch(App.galatMulai);
            return;
          }
          buka(lama);
          API.panggil('auth.boot', {}, { diam: true }).then(function (b) {
            if (hashData(b) !== hashData(lama)) { Sesi.terapkanBoot(b); Shell.gambarMenu(); }
          }).catch(function (er) { if (er.code === 'AUTH_REQUIRED') Sesi.berakhir(er.message); });
        } else {
          App.layarTunggu();
          API.panggil('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); Shell.pasang(b); Router.tampilkan(); Splash.tutup(); App.idle(); })
            .catch(function (er) { if (er.code === 'AUTH_REQUIRED') Sesi.berakhir(er.message); else App.galatMulai(er); });
          return;
        }
        App.idle();
      } else App.keLogin();
    }).catch(App.galatMulai);
  },
  /* v1.15.0: rincian yang paling sering dibuka (struk terakhir, faktur belum lunas, SP berjalan) ikut disiapkan untuk dipakai saat offline */
  rinci: function () {
    var isi = function (aksi) { var best = null; Object.keys(Data.c).forEach(function (k) { if (k.indexOf(aksi + '|') === 0 && (!best || Data.c[k].t > best.t)) best = Data.c[k]; }); return (best && best.d) || {}; };
    var L = (isi('riwayat.list').baris || []).slice(0, 12).map(function (b) { return ['riwayat.detail', { id: b[0] }]; });
    L = L.concat((isi('faktur.list').faktur || []).filter(function (f) { return f.sisa > 0; }).slice(0, 8).map(function (f) { return ['faktur.detail', { id: f.id }]; }));
    return L.concat((isi('sp.list').sp || []).slice(0, 4).map(function (x) { return ['sp.detail', { id: x.id }]; }));
  },
  idle: function () {
    API.hangatkan('app');
    Katalog.mulai(); Antrean.mulai();
    Push.mulai(); Sinyal.mulai();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }          // minta peramban tidak menghapus data offline
    // v1.7.0: siapkan SEMUA menu milik akun ini selagi perangkat luang — skripnya, lalu datanya sedikit demi sedikit.
    // Hasilnya: membuka menu mana pun langsung tampil, dan tetap bisa dibuka saat offline.
    var uid = Sesi.uid, menu = (Sesi.boot.menu || []).filter(function (m) { return m.siap && m.id !== 'pengaturan' && m.id !== 'profil'; });
    var kerja = function () {
      var nanti = [];                                                 // v1.15.0: halaman utama semua menu dulu, baru tab & laporan lainnya
      menu.reduce(function (p, m) { return p.then(function (L) { return Router.siapkan(m.id).then(function (d) { if (d && d.muatLuring) nanti = nanti.concat(d.muatLuring()); return L.concat(d && d.muat ? d.muat({}) : []); }, function () { return L; }); }); }, Promise.resolve([]))
        .then(function (L) { if (Sesi.uid === uid) return Data.prefetch(Sesi.me.peran === 'owner' ? L.concat([['pengaturan.get', {}]], nanti, [ ['pengguna.list', {}], ['penyesuaian.list', {}], ['niaga.setelan', {}], ['cadangan.info', {}], ['notif.info', {}]]) : L.concat(nanti)); }).then(function () { if (Sesi.uid === uid) return Data.prefetch(App.rinci()); }).then(function () { if (window.Kandungan && Katalog.siap) Kandungan.siap(); return Router.siapkan('pengaturan'); }).then(function () { if (Sesi.uid === uid) return Push.siapkan(); }).then(function () { if (Sesi.uid === uid) return App.siapkanFoto(); }).catch(function () { });
    };
    setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(kerja, { timeout: 3000 }); else kerja(); }, 1200);
  },
  /* v1.17.0: foto obat yang tampil paling awal di Kasir diunduh lebih dulu (dua-dua, saat senggang), jadi tidak muncul satu per satu.
   * Dilewati bila hemat data, memakai data seluler/jaringan lambat, atau ruang simpan perangkat mulai penuh. */
  siapkanFoto: function () {
    var j = navigator.connection || {}, sw = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!sw || !window.caches || !Katalog.siap || navigator.onLine === false || j.saveData || j.type === 'cellular' || /2g|3g/.test(j.effectiveType || '')) return;
    var ruang = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().catch(function () { return {}; }) : Promise.resolve({});
    return Promise.all([ruang, caches.open('alamin-foto').then(function (c) { return c.keys(); })]).then(function (h) {
      if (h[0].quota && h[0].usage / h[0].quota > .3) return; var ada = {}; h[1].forEach(function (r) { ada[r.url] = 1; });
      var L = Katalog.L.filter(function (p) { return p.aktif && /^https:/.test(p.foto || ''); }).slice(0, 180).map(function (p) { return p.foto; }).filter(function (u) { return !ada[u]; }), gagal = 0;
      var satu = function () { if (!L.length || gagal > 5 || document.hidden || navigator.onLine === false) return Promise.resolve(); var u = L.shift(); return new Promise(function (ok) { var i = new Image(); i.onload = ok; i.onerror = function () { gagal++; ok(); }; i.src = u; }).then(satu); };
      return Promise.all([satu(), satu()]);
    });
  },
  keLogin: function () {
    Sinyal.henti(); Router.lupakan(); Shell.terpasang = false; Router.kini = null; HST = {};
    if (location.hash && location.hash !== '#/login') { try { sessionStorage.setItem('alamin_tujuan', location.hash); } catch (e) { } }
    history.replaceState(null, '', location.pathname + location.search);
    App.layarTunggu();
    Skrip.muat('js/hal/login.js').then(function () { Login.tampil(); }).catch(App.galatMulai);
  },
  setelahMasuk: function (boot) {
    Router.lupakan();
    if (window.Sapaan && !document.hidden) Sapaan.tampil(boot.me, function () { App.buka(boot); }); else App.buka(boot);
  },
  buka: function (boot) {
    Shell.pasang(boot);
    var tujuan = ''; try { tujuan = sessionStorage.getItem('alamin_tujuan') || ''; sessionStorage.removeItem('alamin_tujuan'); } catch (e) { }
    var id = tujuan.replace(/^#\/?/, '').split(/[\/?]/)[0];
    Router.ke(id && Router.menuIzin(id) ? tujuan : '#/' + Router.awal());
    App.idle();
  },
  layarTunggu: function () {
    var b = Tema.b || Tema.BAWAAN;
    document.body.innerHTML = '<div style="min-height:100vh;display:grid;place-items:center;background:var(--latar)"><div style="text-align:center">' +
      '<img class="logo-app" src="' + esc(b.logo) + '" alt="" style="width:76px;height:76px;border-radius:50%;margin:0 auto 14px;animation:masuk .4s">' +
      '<div class="redup kecil" style="display:flex;gap:8px;align-items:center;justify-content:center">' + ik('loader-circle', 's putar') + 'Memuat ' + esc(b.namaApp) + '…</div></div></div>';
  },
  galatMulai: function (er) {
    Splash.tutup();
    document.body.innerHTML = '<div style="min-height:100vh;display:grid;place-items:center;padding:20px"><div class="kartu kosong" style="max-width:440px">' + ik('wifi-off') +
      '<h3 style="margin-bottom:6px">Aplikasi belum bisa dibuka</h3><p class="redup">' + esc((er && er.message) || er) + '</p>' +
      '<button class="btn utama" style="margin-top:16px" onclick="location.reload()">' + ik('refresh-cw', 's') + 'Muat ulang</button></div></div>';
  },
  /* ---------- PWA ---------- */
  daftarSW: function () {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        reg.addEventListener('updatefound', function () {
          var w = reg.installing; if (!w) return;
          w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) App.versiBaru(); });
        });
      }).catch(function () { });
    });
  },
  versiBaru: function () {      // kasir tidak pernah dimuat ulang paksa; pengguna memilih waktunya
    Toast.tampil('Versi baru siap. Keranjang & data yang belum terkirim tetap aman.', 'info', 15000, { label: 'Muat ulang', fn: function () { location.reload(); } });
  },
  bisaPasang: function () { return !!App.promptPasang || App.iOS(); },
  iOS: function () { return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone; },
  pasang: function () {
    if (App.promptPasang) { App.promptPasang.prompt(); App.promptPasang.userChoice.then(function () { App.promptPasang = null; }); return; }
    Modal.buka({ judul: 'Pasang di iPhone / iPad', isi: '<ol class="langkah"><li>Buka halaman ini di <b>Safari</b>.</li><li>Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas).</li><li>Pilih <b>Tambahkan ke Layar Utama</b>, lalu ketuk <b>Tambah</b>.</li></ol>' });
  }
};
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); App.promptPasang = e; });
window.addEventListener('appinstalled', function () { App.promptPasang = null; Toast.sukses('Aplikasi terpasang. Buka dari ikon di layar utama.'); });
document.addEventListener('DOMContentLoaded', App.mulai);
