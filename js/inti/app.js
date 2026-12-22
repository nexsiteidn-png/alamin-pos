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
    'js/logika/dashboard.js', 'js/logika/monitoring.js', 'js/logika/barang.js', 'js/logika/hitung.js', 'js/logika/kasir.js', 'js/logika/transaksi.js', 'js/logika/pembelian.js', 'js/logika/operasional.js', 'js/logika/fotofaktur.js', 'js/logika/laporan.js', 'js/logika/suratpesanan.js', 'js/logika/notifikasi.js', 'js/logika/keuangan.js', 'js/logika/demo-data.js', 'js/demo/adapter.js'],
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
          Sesi.terapkanBoot(lama); Shell.pasang(lama); Data.pulihkanSesi(); Router.tampilkan(); Splash.tutup();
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
  idle: function () {
    API.hangatkan('app');
    Katalog.mulai(); Antrean.mulai();
    // prefetch 3–5 menu teratas milik peran saat perangkat sedang luang
    var menu = (Sesi.boot.menu || []).filter(function (m) { return m.siap; }).slice(0, 5);
    var kerja = function () {
      menu.forEach(function (m) { Router.siapkan(m.id).then(function (d) { if (d && d.muat) Data.prefetch(d.muat({})); }).catch(function () { }); });
    };
    if (window.requestIdleCallback) requestIdleCallback(kerja, { timeout: 3000 }); else setTimeout(kerja, 1500);
  },
  keLogin: function () {
    Shell.terpasang = false; Router.kini = null; HST = {};
    if (location.hash && location.hash !== '#/login') { try { sessionStorage.setItem('alamin_tujuan', location.hash); } catch (e) { } }
    history.replaceState(null, '', location.pathname + location.search);
    App.layarTunggu();
    Skrip.muat('js/hal/login.js').then(function () { Login.tampil(); }).catch(App.galatMulai);
  },
  setelahMasuk: function (boot) {
    Shell.pasang(boot);
    var tujuan = ''; try { tujuan = sessionStorage.getItem('alamin_tujuan') || ''; sessionStorage.removeItem('alamin_tujuan'); } catch (e) { }
    var id = tujuan.replace(/^#\/?/, '').split(/[\/?]/)[0];
    Router.ke(id && Router.menuIzin(id) ? tujuan : '#/' + Router.awal());
    Toast.sukses('Selamat datang, ' + boot.me.nama.split(',')[0] + '.');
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
          w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) Toast.tampil('Versi baru tersedia. Muat ulang halaman untuk memperbarui.', 'info', 8000); });
        });
      }).catch(function () { });
    });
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
