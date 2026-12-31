/* =====================================================================
 * ALAMIN POS — Sinyal perubahan antar akun · v1.8.0
 * Google Apps Script tidak menyediakan WebSocket. Penggantinya: satu permintaan yang DITAHAN server sampai
 * akun lain menyimpan sesuatu ("long-polling"), jadi kabar datang karena ada kejadian, bukan karena ditanya terus.
 *  - Satu sambungan per peramban walau banyak tab terbuka (navigator.locks); tab lain dikabari lewat BroadcastChannel.
 *  - Dilepas saat layar mati/tab disembunyikan, saat offline, dan saat keluar akun.
 *  - Jawabannya sudah membawa data halaman yang sedang dibuka + potongan stok yang berubah: tanpa permintaan susulan.
 *  - Selama sinyal hidup, data di perangkat dianggap baru sampai ada kabar berubah → pindah halaman tidak memanggil server.
 * ===================================================================== */
var Sinyal = {
  v: '', t: {}, hidup: false, _aktif: false, _ctrl: null, _gagal: 0, _putar: 0, saluran: null,
  /* aksi baca → tab Google Sheets yang memengaruhinya */
  TAB: (function () {
    var P = 'Pengaturan', o = {
      'riwayat.list': 'Transaksi Retur Pengguna', 'riwayat.detail': 'Transaksi Retur Piutang', 'kasir.data': 'Shift Kas_Shift Tagihan Pelanggan Diskon Pajak Biaya_Tambahan Pengguna ' + P, 'dash.data': 'Transaksi Retur Produk Batch Faktur Piutang Pengeluaran Bayar_Faktur Bayar_Piutang Shift Pengguna ' + P,
      'pelanggan.list': 'Pelanggan', 'pelanggan.detail': 'Pelanggan Transaksi Piutang', 'piutang.list': 'Piutang Bayar_Piutang Pelanggan', 'pengeluaran.list': 'Pengeluaran Kas_Shift Bayar_Faktur', 'supplier.list': 'Supplier Faktur', 'faktur.list': 'Faktur Bayar_Faktur Supplier',
      'faktur.detail': 'Faktur Bayar_Faktur Retur', 'retur.list': 'Retur', 'sp.list': 'Surat_Pesanan', 'sp.opsi': 'Supplier ' + P, 'stok.laporList': 'Laporan_Stok', 'stok.kartu': 'Batch', 'opname.riwayat': 'Opname', 'mutasi.data': 'Mutasi_Stok Batch',
      'kas.data': 'Buku_Kas Transaksi Pengeluaran Bayar_Faktur Bayar_Piutang Retur Shift', 'laporan.data': 'Transaksi Retur Produk Batch Faktur Bayar_Faktur Pengeluaran Piutang Bayar_Piutang Shift', 'pengguna.list': 'Pengguna', 'pengaturan.get': P, 'penyesuaian.list': 'Diskon Pajak Biaya_Tambahan', 'niaga.setelan': P
    }; Object.keys(o).forEach(function (k) { o[k] = o[k].split(' ').map(function (t) { return t === 'Faktur' ? 'Faktur_Pembelian' : t; }); }); return o;
  })(),
  kena: function (aksi, ubah) { var T = Sinyal.TAB[aksi]; return !!T && T.some(function (t) { return ubah.indexOf(t) > -1; }); },
  bisa: function () { return !API.demo() && !!Sesi.boot && !!(Sesi.boot.server && Sesi.boot.server.sinyal) && navigator.onLine !== false && !document.hidden; },

  mulai: function () {
    if (Sinyal._aktif || !Sinyal.bisa()) return;
    var id = ++Sinyal._putar, kerja = function () { return id === Sinyal._putar && Sinyal.bisa() ? Sinyal.putar(id) : undefined; };
    Sinyal._aktif = true; Sinyal.dengar();
    if (!navigator.locks) { kerja(); return; }
    var ctrl = window.AbortController ? new AbortController() : null; Sinyal._kunci = ctrl;
    navigator.locks.request('alamin-sinyal-' + Sesi.uid, ctrl ? { signal: ctrl.signal } : {}, kerja).catch(function () { });
  },
  henti: function () {
    Sinyal._putar++; Sinyal._aktif = false; Sinyal.hidup = false;
    [Sinyal._ctrl, Sinyal._kunci].forEach(function (c) { if (c) try { c.abort(); } catch (e) { } }); Sinyal._ctrl = Sinyal._kunci = null;
  },
  lupa: function () { Sinyal.henti(); Sinyal.v = ''; Sinyal.t = {}; Sinyal._gagal = 0; if (Sinyal.saluran) { Sinyal.saluran.close(); Sinyal.saluran = null; } },
  dengar: function () {
    if (Sinyal.saluran || !window.BroadcastChannel) return;
    var uid = Sesi.uid; Sinyal.saluran = new BroadcastChannel('alamin-sinyal');
    Sinyal.saluran.onmessage = function (e) { var d = e.data || {}; if (d.uid !== uid || Sesi.uid !== uid || !Sesi.boot) return; Sinyal.v = d.v; Sinyal.t = d.t; Sinyal.hidup = true; Sinyal.terapkan(d.ubah, d.stok, d.penuh, {}, d.kat); };
  },
  /* Yang ingin langsung dibawa pulang bila berubah: data halaman ini + riwayat hari ini + data kasir */
  minta: function () {
    var L = [], ada = {}, tambah = function (a, p) { var k = Data.kunci(a, p); if (ada[k] || !Sinyal.TAB[a] || L.length >= 6) return; ada[k] = 1; L.push([a, p, Sinyal.TAB[a]]); };
    Object.keys(Data.dipakai).forEach(function (k) { var i = k.indexOf('|'); tambah(k.slice(0, i), JSON.parse(k.slice(i + 1))); });
    if (Router.menuIzin('riwayat')) tambah('riwayat.list', Sesi.me.peran === 'owner' ? { dari: Fmt.hariIni(), sampai: Fmt.hariIni() } : {});
    if (Router.menuIzin('kasir')) tambah('kasir.data', {});
    return L;
  },
  putar: function (id) {
    if (id !== Sinyal._putar || !Sinyal.bisa()) { if (id === Sinyal._putar) Sinyal.henti(); return Promise.resolve(); }
    var pertama = !Sinyal.v, L = pertama ? null : Sinyal.minta(), uid = Sesi.uid; Sinyal._ctrl = window.AbortController ? new AbortController() : null;
    return API.panggil('sinyal.tunggu', { v: Sinyal.v, t: Sinyal.t, tahan: pertama ? 0 : 25, kat: 1 }, { diam: true, baca: true, ulang: false, lengkap: true, batasMs: 45000, ctrl: Sinyal._ctrl, sinyal: true, sesudah: L }).then(function (res) {
      if (id !== Sinyal._putar || uid !== Sesi.uid) return;
      var d = res.data; if (d.mati) { Sinyal.henti(); return; }
      var H = {}; (res.sesudah || []).forEach(function (r, i) { if (r && r.ok) H[Data.kunci(L[i][0], L[i][1])] = r.data; });
      Sinyal._gagal = 0; Sinyal.v = d.v; Sinyal.t = d.t; Sinyal.hidup = true;
      if (pertama) Katalog.sinkron(true); else if (d.ubah.length) { Sinyal.terapkan(d.ubah, d.stok, d.penuh, H, d.kat); if (Sinyal.saluran) Sinyal.saluran.postMessage({ uid: uid, v: d.v, t: d.t, ubah: d.ubah, stok: d.stok, penuh: d.penuh, kat: d.kat }); }
      return Sinyal.putar(id);
    }, function (er) {
      if (id !== Sinyal._putar) return;
      Sinyal.hidup = false;
      if (er.code === 'AUTH_REQUIRED' || er.code === 'VALIDATION' || er.code === 'FORBIDDEN') { Sinyal.henti(); return; }        // sesi habis / server versi lama
      return jeda(Math.min(60000, 2000 * Math.pow(2, Sinyal._gagal++))).then(function () { return Sinyal.putar(id); });          // gangguan: mundur bertahap, tidak membanjiri server
    });
  },
  terapkan: function (ubah, stok, penuh, H, kat) {
    ubah = ubah || []; if (!ubah.length) return;
    Object.keys(H).forEach(function (k) { Data.isi(k, H[k]); });
    Object.keys(Data.c).forEach(function (k) {
      var i = k.indexOf('|'), a = k.slice(0, i); if (H[k] !== undefined || !Sinyal.kena(a, ubah)) return;
      Data.c[k].basi = true; if (Data.dipakai[k]) Data.latar(a, JSON.parse(k.slice(i + 1)), k);
    });
    if (kat) Katalog.ubahan(kat); else if (stok) { if (Antrean.kini) Antrean.tunda.push(function () { Katalog.tambal(stok); }); else Katalog.tambal(stok); }
    var ada = function (t) { return ubah.indexOf(t) > -1; };
    if (!kat && (penuh || ada('Kategori') || ada('Satuan_Konversi') || ada('Pengaturan') || (ada('Produk') && !ada('Batch')))) Katalog.sinkron(true);
    if (ada('Pengguna') || ada('Pengaturan') || ada('Laporan_Stok') || ada('Surat_Pesanan')) Shell.segarkanLencana(); else if (ada('Produk') || ada('Faktur') || ada('Piutang')) Sinyal.lencanaNanti();
  },
  lencanaNanti: (function () { var t0 = 0, j; return function () { clearTimeout(j); j = setTimeout(function () { t0 = Date.now(); Shell.segarkanLencana(); }, Math.max(4000, 60000 - (Date.now() - t0))); }; })()
};
document.addEventListener('visibilitychange', function () { if (document.hidden) Sinyal.henti(); else Sinyal.mulai(); });
window.addEventListener('offline', function () { Sinyal.henti(); });
window.addEventListener('online', function () { setTimeout(function () { Sinyal._gagal = 0; Sinyal.mulai(); }, 600); });
window.addEventListener('pagehide', function () { Sinyal.henti(); });
