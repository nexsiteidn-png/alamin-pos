/* =====================================================================
 * ALAMIN POS — Logika Monitoring Sistem & Data (BERSAMA)
 * Angka mentah dikumpulkan adaptor (CC.env.statistik). Di sini dihitung
 * status (aman / waspada / kritis) agar tampilan cukup membaca hasilnya.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };   // aman walau berkas dimuat tidak berurutan

CC.statusPakai = function (pakai, batas) {
  if (!batas) return { persen: null, status: 'info' };
  var pr = Math.round(pakai / batas * 1000) / 10;
  return { persen: pr, status: pr >= 90 ? 'kritis' : pr >= 70 ? 'waspada' : 'aman' };
};

CC.daftar('monitor.data', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var s = CC.env.statistik({ segar: !!p.segar });
    var db = s.database || {};
    var tabel = (db.tabel || []).map(function (t) {
      var sk = CC.SKEMA[t.nama];
      return { nama: t.nama, baris: t.baris, kolom: t.kolom, sel: t.sel, besar: !!(sk && sk.besar), dikenal: !!sk };
    }).sort(function (a, b) { return b.sel - a.sel; });
    var hilang = CC.TAB.filter(function (n) { return !tabel.some(function (t) { return t.nama === n; }); });
    var k = s.kuota || {};
    function item(id, label, pakai, batas, satuan, ket) {
      var st = CC.statusPakai(pakai, batas);
      return { id: id, label: label, pakai: pakai, batas: batas, satuan: satuan || '', persen: st.persen, status: st.status, ket: ket || '' };
    }
    var kuota = [
      item('sel', 'Sel spreadsheet terpakai', db.totalSel || 0, 10000000, 'sel', 'Batas Google Sheets: 10 juta sel per file.'),
      item('drive', 'Penyimpanan Google Drive', s.drive ? s.drive.terpakai : 0, s.drive ? s.drive.batas : 0, 'byte', 'Dipakai bersama Gmail & Google Foto pada akun pemilik.'),
      item('props', 'Script Properties', s.properties ? s.properties.ukuran : 0, 500 * 1024, 'byte', 'Tempat rahasia & PIN. Batas ±500 KB.'),
      item('email', 'Kuota email hari ini', k.emailTerpakai || 0, k.emailBatas || 0, 'email', 'Sisa kuota diambil langsung dari Google.'),
      item('fetch', 'Panggilan UrlFetch hari ini', k.urlFetch || 0, k.urlFetchBatas || 0, 'panggilan', 'Dipakai verifikasi login Google & WhatsApp.'),
      item('pemicu', 'Waktu jalan pemicu hari ini', k.pemicuDetik || 0, k.pemicuBatasDetik || 0, 'detik', 'Pemicu rutin menghangatkan cache tiap 5 menit.')
    ];
    var kinerja = s.kinerja || {};
    var nilaiKinerja = kinerja.rataMs == null ? null : kinerja.rataMs < 300 ? 'aman' : kinerja.rataMs < 1500 ? 'waspada' : 'kritis';
    return {
      mode: CC.env.mode, versi: CC.VERSI, tahap: CC.TAHAP, skema: CC.SKEMA_VERSI, akun: s.akun || {},
      kuota: kuota, kinerja: kinerja, statusKinerja: nilaiKinerja,
      database: { tabel: tabel, totalSel: db.totalSel || 0, totalBaris: db.totalBaris || 0, hilang: hilang, url: db.url || '' },
      cache: s.cache || {}, pemicu: s.pemicu || [], galat: s.galat || [], diperbarui: CC.waktuStr(), catatan: s.catatan || '',
      cadangan: CC.env.cadangan ? CC.env.cadangan.terakhir() : null, arsipBatas: CC.env.arsip ? CC.env.arsip.batas() : ''
    };
  }
});

CC.daftar('monitor.segarkan', {
  roles: ['owner'],
  fn: function (ctx) { CC.env.bersihkanCache(); return { ok: true, waktu: CC.waktuStr() }; }
});

CC.daftar('monitor.ping', {
  roles: ['owner', 'kasir'],
  fn: function () { return { t: CC.env.now().getTime() }; }
});

/* Hapus semua data contoh (id berawalan "d-") sebelum apotek mulai dipakai sungguhan */
CC.daftar('data.hapusDemo', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    if (p.konfirmasi !== 'HAPUS DATA DEMO') throw CC.galat('VALIDATION', 'Ketik HAPUS DATA DEMO untuk konfirmasi.', { konfirmasi: 'Ketik persis: HAPUS DATA DEMO' });
    var hasil = {}, kasirDemo = CC.env.db.all('Pengguna').filter(function (u) { return CC.akunDemoAsli_(u) && u.id !== ctx.user.id; }).map(function (u) { return u.id; });
    CC.TAB.forEach(function (t) {
      if (t === 'Pengaturan' || t === 'Log_Audit') return;
      if (t === 'Rekap_Harian' || t === 'Rekap_Produk') return;          // dibangun ulang di bawah
      hasil[t] = CC.env.db.hapusJika(t, function (r) { return /^d-/.test(String(r.id)) && r.id !== ctx.user.id && (t !== 'Pengguna' || CC.akunDemoAsli_(r)); });   // akun yang sedang dipakai tidak ikut terhapus
    });
    var rk = CC.bangunUlangRekap_(); hasil.Rekap_Harian = 'dibangun ulang (' + rk.harian + ' hari)';
    kasirDemo.forEach(function (id) { CC.env.pin.hapus(id); CC.env.sesi.cabut(id); });
    CC.audit(ctx, 'data.hapusDemo', 'Hapus data demo: ' + Object.keys(hasil).map(function (t) { return t + ' ' + hasil[t]; }).join(', '));
    return hasil;
  }
});
