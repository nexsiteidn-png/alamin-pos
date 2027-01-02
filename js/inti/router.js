/* =====================================================================
 * ALAMIN POS — Router instan (kontrak gas-scale-turbo2 §4.5)
 *  - Skrip halaman dimuat saat dibutuhkan (code-splitting tanpa build)
 *  - Skeleton hanya bila render > 90 ms (data dari cache tampil tanpa kedip)
 *  - Penjaga seq: respons lambat halaman lama tidak menimpa halaman baru
 *  - segarkanDiam(): data baru masuk tanpa kedip, posisi gulir tetap
 *  - Prefetch saat kursor/jari mendekati menu
 * ===================================================================== */
var Halaman = {};
var HST = {};   // state filter/tab per halaman (dibersihkan saat ganti pengguna)
var Router = {
  seq: 0, kini: null,
  /* v1.8.0: halaman yang sudah digambar disimpan utuh dan dipasang kembali tanpa menggambar ulang, selama data, stok, tanggal,
   * filter, dan hak aksesnya masih sama. Halaman berisi formulir tidak disimpan (isian lama tidak boleh muncul lagi). */
  SIMPAN: { dashboard: 1, kasir: 1, laporan: 1, riwayat: 1, inventori: 1, pelanggan: 1, supplier: 1, pengeluaran: 1, kas: 1 }, JANGAN: { opname: 1, mutasi: 1, kartu: 1, retur: 1 },
  lemari: {}, lupakan: function () { Router.lemari = {}; },
  tanda: function (id) { try { return JSON.stringify([Sesi.uid, Fmt.hariIni(), window.Katalog && Halaman[id] && Halaman[id].pakaiKatalog ? Katalog.urutan : id === 'kasir' && window.Katalog ? hashData(Katalog.kategori()) : 0, HST[id] || 0, (Sesi.me && Sesi.me.izin) || 0, navigator.onLine === false]); } catch (e) { return Math.random(); } },
  titip: function () {                                                 // dipanggil sebelum pindah: simpan halaman yang sedang tampil
    var k = Router.kini; if (!k || !k.jadi || k.hari !== Fmt.hariIni() || k.ctx.el.querySelector('.pita-lama') || !Router.SIMPAN[k.r.id] || Router.JANGAN[k.r.sub] || !k.ctx.el.isConnected || k.r.q.id || k.isian) return;
    var pakai = {}; Object.keys(Data.dipakai).forEach(function (x) { pakai[x] = Data.c[x] ? Data.c[x].h : null; });
    Router.lemari[k.kunci] = { kini: k, pakai: pakai, tanda: Router.tanda(k.r.id), t: Date.now() };
    var L = Object.keys(Router.lemari); if (L.length > 14) delete Router.lemari[L.sort(function (a, b) { return Router.lemari[a].t - Router.lemari[b].t; })[0]];
  },
  ambilTitipan: function (kunci, id) {
    var x = Router.lemari[kunci]; if (!x) return null; delete Router.lemari[kunci];
    if (x.tanda !== Router.tanda(id)) return null;
    return Object.keys(x.pakai).every(function (k) { return Data.c[k] && x.pakai[k] === Data.c[k].h; }) ? x : null;       // v1.15.0: data yang mungkin sudah berubah tetap ditampilkan dulu, lalu disegarkan di latar
  },
  SKRIP: { dashboard: ['js/hal/grafik.js', 'js/hal/dashboard.js'], pengaturan: ['js/hal/pengaturan.js'], profil: ['js/hal/pengaturan.js'],
    kasir: ['js/logika/hitung.js', 'js/hal/barang.js', 'js/hal/kandungan.js', 'js/hal/struk.js', 'js/hal/kasir.js'], inventori: ['js/hal/barang.js', 'js/hal/kandungan.js', 'js/hal/library.js', 'js/hal/retur.js', 'js/hal/mutasi.js', 'js/hal/lembar-opname.js', 'js/hal/inventori.js'], cekstok: ['js/hal/barang.js', 'js/hal/kandungan.js', 'js/hal/mutasi.js', 'js/hal/lembar-opname.js', 'js/hal/cekstok.js'],
    riwayat: ['js/logika/hitung.js', 'js/hal/struk.js', 'js/hal/retur.js', 'js/hal/riwayat.js'], supplier: ['js/hal/barang.js', 'js/hal/kandungan.js', 'js/hal/retur.js', 'js/hal/suratpesanan.js', 'js/hal/supplier.js'],
    pelanggan: ['js/hal/pelanggan.js'], pengeluaran: ['js/hal/pengeluaran.js'], kas: ['js/hal/grafik.js', 'js/hal/kas.js'], laporan: ['js/hal/grafik.js', 'js/hal/ekspor.js', 'js/hal/laporan.js'] },
  daftar: function (id, def) { Halaman[id] = def; },
  parse: function () {
    var h = location.hash.replace(/^#\/?/, ''), bagian = h.split('?'), jalur = bagian[0].split('/'), q = {};
    (bagian[1] || '').split('&').forEach(function (x) { if (!x) return; var kv = x.split('='); q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ''); });
    return { id: jalur[0] || '', sub: jalur[1] || '', q: q };
  },
  ke: function (hash) { if (location.hash === hash) Router.tampilkan(); else location.hash = hash; },
  /* v1.22.0: Library menyatu dengan Inventori, Supplier menyatu dengan Pelanggan. Halamannya tetap dua, menunya satu. Hak akses tetap dari server. */
  izinMenu: function () {
    var b = Sesi.boot; if (!b) return [];
    if (Router._m && Router._m.b === b.menu && Router._m.h === Sesi.hpBatas()) return Router._m.L;
    var L = b.menu.slice(), ada = function (id) { return L.some(function (x) { return x.id === id; }); };
    L = L.filter(function (x) { return x.id !== 'library' || !ada('inventori'); }).map(function (x) { return x.id === 'library' ? Object.assign({}, x, { id: 'inventori', judul: 'Inventori', ikon: 'package' }) : x; });
    L = L.filter(function (x) { return Sesi.hpBoleh(x.id); });
    Router._m = { b: b.menu, h: Sesi.hpBatas(), L: L }; return L;
  },
  menu: function () {
    var L = Router.izinMenu(), dua = L.some(function (x) { return x.id === 'pelanggan'; }) && L.some(function (x) { return x.id === 'supplier'; });
    return !dua ? L : L.filter(function (x) { return x.id !== 'supplier'; }).map(function (x) { return x.id === 'pelanggan' ? Object.assign({}, x, { judul: 'Pelanggan & Supplier' }) : x; });
  },
  menuIzin: function (id) { return Router.izinMenu().filter(function (x) { return x.id === id; })[0] || null; },
  /* Pindah antara Pelanggan dan Supplier: dua tombol di atas halaman (hanya bila akunnya boleh membuka keduanya) */
  duaHalaman: function (kini) {
    if (!Router.menuIzin('pelanggan') || !Router.menuIzin('supplier')) return '';
    return '<nav class="dua-hal" aria-label="Pelanggan dan Supplier">' + [['pelanggan', 'users', 'Pelanggan'], ['supplier', 'truck', 'Supplier & Faktur']].map(function (x) { return '<a href="#/' + x[0] + '"' + (x[0] === kini ? ' class="aktif" aria-current="page"' : '') + '>' + ik(x[1], 's') + x[2] + '</a>'; }).join('') + '</nav>';
  },
  awal: function () { var m = Router.menu(); var siap = m.filter(function (x) { return x.siap; }); return (siap[0] || m[0] || { id: 'profil' }).id; },
  siapkan: function (id) {
    var m = Router.menuIzin(id);
    var skrip = m && !m.siap ? ['js/hal/segera.js'] : (Router.SKRIP[id] || ['js/hal/segera.js']);
    return Promise.all(skrip.map(function (s) { return Skrip.muat(s, { urut: true }); }))                 // v1.17.0: diunduh bersamaan, dijalankan berurutan
      .then(function () { return m && !m.siap ? Halaman.segera : (Halaman[id] || Halaman.segera); });
  },
  tampilkan: function (o) {
    o = o || {};
    if (!Sesi.boot) return;
    var r = Router.parse();
    if (!r.id) { location.replace('#/' + Router.awal()); return; }
    if (r.id === 'library') { location.replace(location.hash.replace('#/library', '#/inventori')); return; }
    var m = Router.menuIzin(r.id);
    if (!m) { if (r.id !== 'login') Toast.info(Sesi.hpBatas() && (Sesi.boot.menu || []).some(function (x) { return x.id === r.id; }) ? 'Di HP, akun ini hanya untuk melihat stok dan kedaluwarsa. Buka lewat laptop, atau minta Owner mengubah aksesnya.' : 'Menu itu tidak tersedia untuk akun Anda.'); location.replace('#/' + Router.awal()); return; }
    // v1.15.0: aplikasi dibiarkan terbuka sampai ganti hari → pilihan "hari ini / bulan ini" ikut bergeser, tidak tertinggal di tanggal kemarin
    var hr = Fmt.hariIni(); if (Router.hari && Router.hari !== hr) { ['riwayat', 'pengeluaran', 'laporan', 'retur', 'dashboard'].forEach(function (k) { delete HST[k]; }); Router.lupakan(); } Router.hari = hr;
    var seq = ++Router.seq, t0 = performance.now(), isi = $('#isi'), kunci = location.hash;
    if (!o.diam && Router.kini && Router.kini.kunci !== kunci) Router.titip();
    if (Router.kini && Router.kini.r.id === r.id && !o.diam) o.tetapGulir = o.tanpaGerak = true;   // pindah tab/filter di halaman yang sama: posisi gulir tetap
    Shell.aktifkan(r.id, m.judul);
    if (!o.diam) { Tarik.tutup(); Data.dipakai = {}; }              // v1.7.0: hanya data milik halaman yang terbuka yang boleh memicu gambar ulang
    var dariCache = true, skeleton = null, lama = o.diam ? null : Router.ambilTitipan(kunci, r.id);
    if (lama) {
      var k = Router.kini = lama.kini; k.ctx.seq = seq; Data.mulaiHalaman(); Data.dipakai = {}; Object.keys(lama.pakai).forEach(function (x) { Data.dipakai[x] = 1; });
      k.ctx.el.style.animation = 'none'; k.ctx.el.classList.remove('memuat-tab', 'memuat-ulang');
      isi.replaceChildren(k.ctx.el); isi.setAttribute('data-hal', r.id); window.scrollTo(0, 0);
      if (k.def.kembali) try { k.def.kembali(k.ctx); } catch (e) { console.error(e); }
      Antrean.pita(r.id, k.ctx.el);
      Kinerja.catatNav(r.id + (r.sub ? '/' + r.sub : ''), performance.now() - t0, true);
      Object.keys(lama.pakai).forEach(function (x) { var i = x.indexOf('|'), a = x.slice(0, i), p = JSON.parse(x.slice(i + 1)); if (Data.perlu(a, p, Sinyal.hidup && Sinyal.TAB[a] ? 600000 : Data.SEGAR)) Data.latar(a, p, x); });
      return;
    }
    if (!o.diam && o.tanpaGerak) skeleton = setTimeout(function () { var w = $('#isi .isi-hal'); if (seq === Router.seq && w) w.classList.add('memuat-tab'); }, 90);      // tab/filter yang datanya belum ada: beri tanda, jangan diam saja
    if (!o.diam && !o.tanpaGerak) skeleton = setTimeout(function () { if (seq === Router.seq) { dariCache = false; isi.innerHTML = Router.kerangka((Halaman[r.id] || {}).kerangka); } }, 90);
    Router.siapkan(r.id).then(function (def) {
      if (seq !== Router.seq) return;
      var wadah = document.createElement('div'); wadah.className = 'isi-hal';
      var nanti = [], dengar = [];
      var ctx = {
        id: r.id, sub: r.sub, q: r.q, el: wadah, menu: m, seq: seq,
        basi: function () { return ctx.seq !== Router.seq; },
        nanti: function (fn) { nanti.push(fn); },
        on: function (ev, sel, fn) { dengar.push([ev, sel, fn]); },
        aksi: function (nama, fn) { dengar.push(['click', '[data-aksi="' + nama + '"]', fn]); }
      };
      var kini = Router.kini = { r: r, def: def, ctx: ctx, kunci: kunci, jadi: false, hari: hr };
      Data.mulaiHalaman(o.tunggu);
      return Promise.resolve(def.render(ctx)).then(function () {
        clearTimeout(skeleton);
        if (ctx.basi()) return;
        dengar.forEach(function (d) { wadah.addEventListener(d[0], function (e) { var t = d[1] ? e.target.closest(d[1]) : wadah; if (t && wadah.contains(t)) d[2](e, t); }); });
        var gulir = window.scrollY, gerak = !o.diam && !o.tanpaGerak;
        if (!gerak) wadah.style.animation = 'none';                // v1.7.0: hanya pudar-masuk singkat (compositor); tidak lagi memotret seluruh layar
        (function () {
          if (seq !== Router.seq) return;
          Antrean.pita(r.id, wadah);
          isi.replaceChildren(wadah); isi.setAttribute('data-hal', r.id); kini.jadi = true;
          if (o.diam || o.tetapGulir) window.scrollTo(0, gulir); else window.scrollTo(0, 0);
          nanti.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
          if (!o.diam) Kinerja.catatNav(r.id + (r.sub ? '/' + r.sub : ''), performance.now() - t0, dariCache);
        })();
      });
    }).catch(function (er) {
      clearTimeout(skeleton);
      if (seq !== Router.seq) return;
      console.error(er);
      isi.innerHTML = '<div class="kartu kosong">' + ik('circle-alert') + '<h3 style="margin-bottom:6px">Halaman gagal dimuat</h3><p class="redup">' + esc(er.message || er) +
        '</p><button class="btn utama" style="margin-top:16px" onclick="Router.tampilkan()">' + ik('refresh-cw', 's') + 'Coba lagi</button></div>';
    });
  },
  segarkanDiam: debounce(function () {
    if (!Router.kini) return; if (Modal.tumpuk.length) { Router.tertunda = true; return; }
    if (Router.kini.isian) return;                                 // formulir di halaman ini sudah diisi sebagian: jangan digambar ulang
    var a = document.activeElement, isi = $('#isi');
    if (a && isi && isi.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { a.addEventListener('blur', function () { Router.segarkanDiam(); }, { once: true }); return; }   // sedang mengetik: jangan diganggu
    Router.tampilkan({ diam: true });
  }, 120),
  muatUlang: function () { var w = $('#isi .isi-hal'); if (w) w.classList.add('memuat-ulang'); Router.tampilkan({ diam: true, tunggu: true }); },
  kerangka: function (jenis) {
    var k = function (w, h, extra) { return '<div class="kerangka" style="width:' + w + ';height:' + h + 'px;' + (extra || '') + '"></div>'; };
    if (jenis === 'dashboard') return '<div class="kerangka-hal">' + k('100%', 110) + '<div class="grid g-3">' + [1, 2, 3, 4, 5, 6].map(function () { return k('100%', 150, 'border-radius:16px'); }).join('') + '</div><div class="grid g-2">' + k('100%', 280) + k('100%', 280) + '</div></div>';
    return '<div class="kerangka-hal">' + k('40%', 34) + k('100%', 90) + '<div class="grid g-2">' + k('100%', 220) + k('100%', 220) + '</div></div>';
  }
};
window.addEventListener('hashchange', function () { Modal.tumpuk.slice().forEach(function (m) { m.tutup(); }); Router.tampilkan(); });
/* Tautan internal diproses sendiri: klik bawaan browser bisa menggulir ke atas sebelum router bekerja (tab di halaman yang sama jadi melompat) */
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
  e.preventDefault();
  var h = a.getAttribute('href'); if (location.hash !== h) location.hash = h;
});
document.addEventListener('input', function (e) { var k = Router.kini; if (k && e.isTrusted && k.ctx.el.contains(e.target) && e.target.closest('form')) k.isian = true; });
window.addEventListener('resize', debounce(function () { Router.lupakan(); }, 200));             // ukuran layar berubah: grafik digambar ulang
/* v1.8.0: menu utama bereaksi saat DITEKAN, tidak menunggu jari/tombol mouse dilepas (hemat ±60–120 ms). Klik sesudahnya tidak berefek karena alamatnya sudah sama. */
document.addEventListener('pointerdown', function (e) {
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || !Sesi.boot) return;
  var a = e.target.closest && e.target.closest(e.pointerType === 'mouse' ? '.sisi a[data-menu], .bawah a[data-menu]' : '.bawah a[data-menu]'); if (!a) return;
  var h = a.getAttribute('href'); if (location.hash !== h && !Modal.tumpuk.length) location.hash = h;
});

/* Prefetch niat: kursor masuk / jari menyentuh / fokus pada tautan menu → muat skrip & data lebih dulu */
(function () {
  var niat = {};
  ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a || !Sesi.boot) return;
      var id = a.getAttribute('href').slice(2).split(/[?\/]/)[0];
      if (!Router.menuIzin(id) || Date.now() - (niat[id] || 0) < 15000) return;
      niat[id] = Date.now();
      Router.siapkan(id).then(function (def) { if (def && def.muat) Data.prefetch(def.muat({}), true); }).catch(function () { });
    }, { passive: true });
  });
})();
