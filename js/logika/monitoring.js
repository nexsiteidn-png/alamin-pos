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
    // v1.11.0: kategori & supplier contoh yang sudah dipakai data sungguhan (mis. hasil impor) dipertahankan
    var pakai = {}, demo = function (x) { return /^d-/.test(String(x)); };
    CC.env.db.all('Produk').forEach(function (r) { if (!demo(r.id)) { pakai[r.kategori_id] = 1; if (r.pbf_id) pakai[r.pbf_id] = 1; } });
    ['Batch', 'Faktur_Pembelian'].forEach(function (t) { CC.env.db.all(t).forEach(function (r) { if (!demo(r.id) && !demo(r.produk_id)) pakai[r.supplier_id] = 1; }); });
    CC.TAB.forEach(function (t) {
      if (t === 'Pengaturan' || t === 'Log_Audit') return;
      if (t === 'Rekap_Harian' || t === 'Rekap_Produk') return;          // dibangun ulang di bawah
      hasil[t] = CC.env.db.hapusJika(t, function (r) { if ((t === 'Kategori' || t === 'Supplier') && pakai[r.id]) return false; return /^d-/.test(String(r.id)) && r.id !== ctx.user.id && (t !== 'Pengguna' || CC.akunDemoAsli_(r)); });   // akun yang sedang dipakai tidak ikut terhapus
    });
    var rk = CC.bangunUlangRekap_(); hasil.Rekap_Harian = 'dibangun ulang (' + rk.harian + ' hari)';
    kasirDemo.forEach(function (id) { CC.env.pin.hapus(id); CC.env.sesi.cabut(id); });
    CC.audit(ctx, 'data.hapusDemo', 'Hapus data demo: ' + Object.keys(hasil).map(function (t) { return t + ' ' + hasil[t]; }).join(', '));
    return hasil;
  }
});

/* ---------- Kosongkan data (mulai dari nol) · v1.11.2 ----------
 * Dipakai sekali sebelum apotek mulai berjualan: menghapus SEMUA isi kelompok yang dipilih, termasuk yang diinput sendiri.
 * Tidak pernah disentuh: pengguna, pengaturan, log audit, diskon, pajak, biaya, langganan notifikasi, catatan sinkron.
 * Pengaman: khusus Owner, wajib ada cadangan ≤ 60 menit, ketik KOSONGKAN, dan ditolak bila aplikasi terlihat sudah lama dipakai. */
CC.KOSONG_GRUP = {
  transaksi: ['Transaksi', 'Detail_Transaksi', 'Resep', 'Retur', 'Tagihan', 'Shift', 'Kas_Shift', 'Piutang', 'Bayar_Piutang', 'Pengeluaran', 'Faktur_Pembelian', 'Bayar_Faktur', 'Surat_Pesanan', 'Buku_Kas', 'Log_Stok', 'Mutasi_Stok', 'Opname', 'Laporan_Stok', 'Antrean_Notif', 'Rekap_Harian', 'Rekap_Produk'],
  obat: ['Produk', 'Satuan_Konversi', 'Batch', 'Kategori', 'Alias_Produk'],
  kontak: ['Pelanggan', 'Supplier']
};
CC.KOSONG_TETAP = ['Pengguna', 'Pengaturan', 'Log_Audit', 'Diskon', 'Pajak', 'Biaya_Tambahan', 'Push_Langganan', 'Sinkron_Masuk'];
CC.KOSONG_MAKS = 1000;                                    // lebih dari ini = bukan lagi uji coba
CC.daftar('data.isi', {
  roles: ['owner'],
  fn: function () {
    var n = function (t) { return CC.env.db.all(t).length; };
    return { transaksi: n('Transaksi'), shift: n('Shift'), faktur: n('Faktur_Pembelian'), pengeluaran: n('Pengeluaran'), kas: n('Buku_Kas'), piutang: n('Piutang'), obat: n('Produk'), batch: n('Batch'), pelanggan: n('Pelanggan'), supplier: n('Supplier'),
      shiftBuka: CC.env.db.all('Shift').filter(function (s) { return s.status === 'buka'; }).length };
  }
});
CC.daftar('data.kosongkan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    if (p.konfirmasi !== 'KOSONGKAN') throw CC.galat('VALIDATION', 'Ketik KOSONGKAN untuk konfirmasi.', { konfirmasi: 'Ketik persis: KOSONGKAN' });
    var db = CC.env.db, obat = p.obat === true, kontak = p.kontak === true, asli = db.all('Transaksi').filter(function (t) { return !/^d-/.test(String(t.id)); }).length;
    if (asli > CC.KOSONG_MAKS || (CC.env.arsip && CC.env.arsip.batas())) throw CC.galat('VALIDATION', 'Ada ' + asli + ' transaksi. Aplikasi terlihat sudah dipakai sungguhan, jadi pengosongan dikunci demi keamanan.');
    if (CC.env.cadangan) {
      var c = CC.env.cadangan.terakhir(), w = c && c.waktu ? String(c.waktu).slice(0, 16) : '', batas = CC.waktuStr(new Date(CC.env.now().getTime() - 36e5)).slice(0, 16);
      if (!w || w < batas) throw CC.galat('VALIDATION', 'Buat cadangan dulu. Pengosongan hanya boleh paling lama 1 jam setelah cadangan.');
    }
    var hasil = {}, buang = function (t) { hasil[t] = db.hapusJika(t, function () { return true; }); };
    CC.KOSONG_GRUP.transaksi.forEach(buang); if (obat) CC.KOSONG_GRUP.obat.forEach(buang); if (kontak) CC.KOSONG_GRUP.kontak.forEach(buang);
    if (!obat) {                                          // obat dipertahankan: stok tetap seperti sekarang, Kartu Stok dimulai lagi dari saldo awal
      var saldo = {}, log = [], now = CC.waktuStr();
      db.all('Batch').forEach(function (b) {
        if (b.faktur_id || (kontak && b.supplier_id)) db.update('Batch', b.id, kontak ? { faktur_id: '', supplier_id: '' } : { faktur_id: '' });
        var q = CC.angka(b.sisa); if (!q) return; saldo[b.produk_id] = (saldo[b.produk_id] || 0) + q;
        log.push({ id: 'ls-' + CC.env.uuid().replace(/-/g, '').slice(0, 10), waktu: now, produk_id: b.produk_id, batch_id: b.id, jenis: 'saldo_awal', qty: q, saldo: saldo[b.produk_id], referensi: 'MULAI', pelaku: ctx.user.nama || ctx.user.id, outlet: b.outlet || 'PUSAT', catatan: 'Saldo awal setelah data uji coba dikosongkan' });
      });
      if (log.length) db.append('Log_Stok', log);
    }
    if (!kontak) db.all('Pelanggan').forEach(function (x) { if (CC.angka(x.n_trx) || CC.angka(x.total_belanja) || x.kunjungan_terakhir) db.update('Pelanggan', x.id, { n_trx: 0, total_belanja: 0, kunjungan_terakhir: '' }); });
    CC.simpanSetelan_({ kas_mulai: '', kas_saldo_awal: '0', bank_saldo_awal: '0' });
    CC.audit(ctx, 'data.kosongkan', 'Kosongkan data (transaksi' + (obat ? ', obat & stok' : '') + (kontak ? ', pelanggan & supplier' : '') + '): ' + Object.keys(hasil).filter(function (t) { return hasil[t]; }).map(function (t) { return t + ' ' + hasil[t]; }).join(', '));
    return hasil;
  }
});
