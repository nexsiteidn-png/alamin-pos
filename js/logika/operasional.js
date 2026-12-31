/* =====================================================================
 * ALAMIN POS — Pelanggan & Pengeluaran Operasional (BERSAMA)  · Tahap 4
 *  - Pelanggan: kontak, catatan, jumlah kunjungan & total belanja (bertambah otomatis dari
 *    kasir, berkurang saat void/retur). Kasir boleh menambah & mengubah, tidak boleh menghapus.
 *  - Pengeluaran: biaya operasional untuk laba bersih. Belanja stok ke PBF TIDAK dicatat di sini
 *    (modal obat sudah dihitung lewat HPP). Pengeluaran dari kas laci dikelola lewat shift.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.KATEGORI_PELANGGAN = ['Umum', 'Member', 'Pasien Resep', 'Klinik / Instansi', 'Grosir / Toko Obat'];     // v7: golongan harga (potongan % di Pengaturan)
CC.KAT_HARGA = ['Member', 'Klinik / Instansi', 'Grosir / Toko Obat'];                                       // golongan yang bisa punya harga khusus
/* Golongan ini memengaruhi harga? (potongan % di Pengaturan atau harga khusus di salah satu produk) */
CC.golBerharga_ = function (kat) {
  if (CC.KAT_HARGA.indexOf(kat) < 0) return false;
  if (CC.persenGolongan_ && CC.persenGolongan_()[kat]) return true;
  return CC.env.db.all('Satuan_Konversi').some(function (s) { return s.harga_gol && String(s.harga_gol).indexOf('"' + kat + '"') > -1; });
};
CC.KATEGORI_PENGELUARAN = ['Gaji Karyawan', 'Sewa & Lainnya', 'Listrik & Air', 'Internet & Telepon', 'Kantong Obat & Etiket', 'Kebersihan', 'Konsumsi',
  'Transport', 'Perawatan & Perbaikan', 'Pajak & Perizinan', 'Pemasaran', 'Lain-lain'];
CC.METODE_PENGELUARAN = ['Tunai', 'Transfer', 'QRIS / E-wallet', 'Kartu'];

CC.hpNorm_ = function (hp) { var d = String(hp || '').replace(/\D/g, ''); return d.indexOf('62') === 0 ? '0' + d.slice(2) : d; };
CC.pelangganAktif_ = function (p) { return p.aktif === '' || p.aktif === undefined || p.aktif === null || CC.bool(p.aktif); };
CC.ringkasPelanggan_ = function (p) {
  return { id: p.id, nama: p.nama, hp: String(p.hp || ''), alamat: p.alamat || '', kategori: p.kategori || 'Umum', catatan: p.catatan || '', wa: CC.bool(p.wa_optin),
    terakhir: p.kunjungan_terakhir || '', n: CC.angka(p.n_trx), belanja: CC.angka(p.total_belanja), aktif: CC.pelangganAktif_(p), dibuat: p.dibuat || '',
    tempo: p.tempo_hari === '' || p.tempo_hari == null ? null : CC.angka(p.tempo_hari) };
};

/* ---------- Pelanggan ---------- */
CC.daftar('pelanggan.list', {
  roles: ['owner', 'kasir'],
  fn: function (ctx) {
    var owner = ctx.user.peran === 'owner', pi = CC.punyaIzin_(ctx.user, 'piutang') && CC.piutang_ ? CC.piutang_() : null;
    var rows = CC.env.db.all('Pelanggan').filter(function (p) { return owner || CC.pelangganAktif_(p); }).map(function (p) {
      var o = CC.ringkasPelanggan_(p); if (pi) { var x = pi.per[p.id]; o.piutang = x ? x.sisa : 0; o.piutangLewat = x ? x.lewat : 0; } return o;
    }).sort(function (a, b) { return String(b.terakhir).localeCompare(String(a.terakhir)) || a.nama.localeCompare(b.nama); });
    var o = { pelanggan: rows, kategori: CC.KATEGORI_PELANGGAN };
    if (pi) { o.piutang = { total: pi.total, n: pi.n, lewat: pi.lewat, dekat: pi.dekat }; o.persenGol = CC.persenGolongan_(); o.tempo = CC.tempoPiutang_(null); }
    return o;
  }
});
CC.daftar('pelanggan.detail', {
  roles: ['owner', 'kasir'],
  fn: function (ctx, p) {
    var pl = CC.env.db.get('Pelanggan', p.id); if (!pl) throw CC.galat('NOT_FOUND', 'Pelanggan tidak ditemukan.');
    var nm = CC.petaNama_(), trx = CC.env.db.cari('Transaksi', 'pelanggan_id', pl.id, 40).reverse().map(function (t) {
      return { id: t.id, no: t.no_struk, waktu: t.waktu, tipe: t.tipe, total: CC.angka(t.total), metode: t.metode, status: t.status, item: CC.angka(t.item), kasir: nm(t) };
    });
    var o = CC.ringkasPelanggan_(pl); o.transaksi = trx;
    if (CC.punyaIzin_(ctx.user, 'piutang') && CC.ringkasPiutang_) {     // v7: piutang pelanggan ini
      var hari = CC.tglStr(); o.piutang = CC.env.db.all('Piutang').filter(function (r) { return r.pelanggan_id === pl.id; }).map(function (r) { return CC.ringkasPiutang_(r, hari); })
        .sort(function (a, b) { return (b.sisa > 0) - (a.sisa > 0) || String(a.jatuh_tempo).localeCompare(String(b.jatuh_tempo)); }).slice(0, 60);
      o.tempoEfektif = CC.tempoPiutang_(pl);
    }
    return o;
  }
});
CC.daftar('pelanggan.simpan', {
  roles: ['owner', 'kasir'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, ada = p.id ? db.get('Pelanggan', p.id) : null, f = {}, nama = CC.teks(p.nama, 80), hp = CC.teks(p.hp, 20), hpN = CC.hpNorm_(hp);
    if (p.id && !ada && !/^c-[\w-]{4,40}$/.test(String(p.id))) throw CC.galat('NOT_FOUND', 'Pelanggan tidak ditemukan.');
    if (!nama) f.nama = 'Nama wajib diisi.';
    if (hp && !/^[0-9+\-\s().]{8,20}$/.test(hp)) f.hp = 'Nomor HP tidak valid.';
    else if (hpN) { var kembar = db.all('Pelanggan').filter(function (x) { return x.id !== p.id && CC.hpNorm_(x.hp) === hpN; })[0]; if (kembar) f.hp = 'Nomor ini sudah dipakai pelanggan ' + kembar.nama + '.'; }
    if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
    var row = { nama: nama, hp: hp, alamat: CC.teks(p.alamat, 200), kategori: CC.KATEGORI_PELANGGAN.indexOf(p.kategori) > -1 ? p.kategori : 'Umum', catatan: CC.teks(p.catatan, 300),
      wa_optin: CC.bool(p.wa) };
    if (ctx.user.peran === 'owner' && p.aktif !== undefined) row.aktif = CC.bool(p.aktif);
    if (ctx.user.peran === 'owner' && p.tempo !== undefined) {      // v7: tempo piutang khusus pelanggan ini (kosong = bawaan)
      var tp = String(p.tempo == null ? '' : p.tempo).trim();
      if (tp !== '' && !(parseInt(tp, 10) >= 0 && parseInt(tp, 10) <= 365)) throw CC.galat('VALIDATION', 'Tempo piutang 0–365 hari.', { tempo: '0–365' });
      row.tempo_hari = tp === '' ? '' : parseInt(tp, 10);
    }
    if (ctx.user.peran !== 'owner') {      // v7: golongan yang memengaruhi harga (Member, Klinik, Grosir) hanya diatur Owner
      var lamaKat = ada ? (ada.kategori || 'Umum') : 'Umum';
      if (row.kategori !== lamaKat && (CC.golBerharga_(row.kategori) || CC.golBerharga_(lamaKat))) row.kategori = lamaKat;
    }
    if (ada) { db.update('Pelanggan', ada.id, row); return { id: ada.id, pelanggan: CC.ringkasPelanggan_(db.get('Pelanggan', ada.id)) }; }
    row.id = p.id && /^c-[\w-]{4,40}$/.test(String(p.id)) ? p.id : CC.uid_('c-', 8); row.kunjungan_terakhir = ''; row.dibuat = CC.waktuStr(); row.n_trx = 0; row.total_belanja = 0; row.aktif = true;
    db.insert('Pelanggan', [row]); CC.audit(ctx, 'pelanggan.tambah', nama);
    return { id: row.id, pelanggan: CC.ringkasPelanggan_(row) };
  }
});
CC.daftar('pelanggan.hapus', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, pl = db.get('Pelanggan', p.id); if (!pl) throw CC.galat('NOT_FOUND', 'Pelanggan tidak ditemukan.');
    if (CC.angka(pl.n_trx) > 0 || pl.kunjungan_terakhir) { db.update('Pelanggan', pl.id, { aktif: false }); CC.audit(ctx, 'pelanggan.nonaktif', pl.nama); return { id: pl.id, nonaktif: true }; }
    db.hapusJika('Pelanggan', function (r) { return r.id === pl.id; }); CC.audit(ctx, 'pelanggan.hapus', pl.nama);
    return { id: pl.id, dihapus: true };
  }
});

/* ---------- Pengeluaran ---------- */
/* v1.10.0: pembayaran faktur PBF ikut tampil & dijumlah sebagai pengeluaran (uang keluar), tetapi TIDAK mengurangi laba lagi:
 * modal obatnya sudah dipotong lewat HPP saat obat terjual. Datanya tetap satu, di Bayar_Faktur. */
CC.KAT_FAKTUR = 'Pembayaran Faktur PBF';
CC.bayarFaktur_ = function (dari, sampai) {
  var F = CC.peta(CC.env.db.all('Faktur_Pembelian')), S = CC.peta(CC.env.db.all('Supplier'));
  return CC.env.db.all('Bayar_Faktur').filter(function (b) { var t = String(b.tanggal).slice(0, 10); return t >= dari && t <= sampai; }).map(function (b) {
    var f = F[b.faktur_id] || {};
    return { id: b.id, faktur_id: b.faktur_id, tanggal: String(b.tanggal).slice(0, 10), nominal: CC.angka(b.nominal), metode: b.metode || '', catatan: b.catatan || '', pencatat: b.pencatat || '', no: f.no_faktur || '-', supplier: (S[b.supplier_id || f.supplier_id] || {}).nama || '-' };
  });
};
CC.daftar('pengeluaran.list', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var R = CC.rentang(p.dari, p.sampai), kat = {}, total = 0, totalLalu = 0;
    var rows = CC.env.db.all('Pengeluaran').filter(function (r) {
      var t = String(r.tanggal).slice(0, 10);
      if (t >= R.dariLalu && t <= R.sampaiLalu) totalLalu += CC.angka(r.nominal);
      return t >= R.dari && t <= R.sampai;
    }).map(function (r) {
      var n = CC.angka(r.nominal); total += n; kat[r.kategori] = (kat[r.kategori] || 0) + n;
      return { id: r.id, tanggal: String(r.tanggal).slice(0, 10), kategori: r.kategori, nominal: n, keterangan: r.keterangan || '', metode: r.metode || '', pencatat: r.pencatat || '',
        laci: r.metode === 'Tunai (laci)' || !!r.ref };
    }).sort(function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)) || String(b.id).localeCompare(String(a.id)); });
    var operasional = total, faktur = 0;
    if (CC.punyaIzin_(ctx.user, 'pembelian')) {                  // kasir berizin pengeluaran saja tidak melihat belanja PBF
      CC.bayarFaktur_(R.dari, R.sampai).forEach(function (b) { faktur += b.nominal; rows.push({ id: b.id, tanggal: b.tanggal, kategori: CC.KAT_FAKTUR, nominal: b.nominal, keterangan: b.supplier + ' · ' + b.no + (b.catatan ? ' · ' + b.catatan : ''), metode: b.metode, pencatat: b.pencatat, faktur: b.faktur_id }); });
      if (faktur) kat[CC.KAT_FAKTUR] = faktur;
      CC.bayarFaktur_(R.dariLalu, R.sampaiLalu).forEach(function (b) { totalLalu += b.nominal; });
      total += faktur; rows.sort(function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)) || String(b.id).localeCompare(String(a.id)); });
    }
    var perKat = Object.keys(kat).map(function (k) { return { kategori: k, nominal: kat[k] }; }).sort(function (a, b) { return b.nominal - a.nominal; });
    return { rentang: R, pengeluaran: rows, operasional: operasional, faktur: faktur, total: total, totalLalu: totalLalu, persen: CC.persen(total, totalLalu), perKategori: perKat,
      kategori: CC.KATEGORI_PENGELUARAN, metode: CC.METODE_PENGELUARAN };
  }
});
CC.daftar('pengeluaran.simpan', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, ada = p.id ? db.get('Pengeluaran', p.id) : null, f = {};
    if (p.id && !ada) throw CC.galat('NOT_FOUND', 'Data pengeluaran tidak ditemukan.');
    if (ada && (ada.metode === 'Tunai (laci)' || ada.ref)) throw CC.galat('VALIDATION', 'Pengeluaran dari kas laci diubah lewat ringkasan shift, bukan di sini.');
    var tgl = String(p.tanggal || CC.tglStr()).slice(0, 10), nom = Math.round(CC.angka(p.nominal)), kat = CC.teks(p.kategori, 60), ket = CC.teks(p.keterangan, 200);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl) || tgl > CC.tglStr()) f.tanggal = 'Tanggal tidak valid (tidak boleh setelah hari ini).';
    if (!(nom > 0)) f.nominal = 'Nominal harus lebih dari 0.';
    if (CC.KATEGORI_PENGELUARAN.indexOf(kat) < 0) f.kategori = 'Pilih kategori.';
    if (kat === 'Lain-lain' && !ket) f.keterangan = 'Tulis keterangan untuk kategori Lain-lain.';
    if (/stok|pbf|faktur|kulak/i.test(ket) && /beli|belanja|bayar/i.test(ket)) f.keterangan = 'Pembayaran faktur PBF dicatat di menu Supplier. Setelah itu otomatis muncul di Pengeluaran, jadi jangan ditulis dua kali.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
    var row = { tanggal: tgl, kategori: kat, nominal: nom, keterangan: ket, metode: CC.METODE_PENGELUARAN.indexOf(p.metode) > -1 ? p.metode : 'Tunai', diubah: CC.waktuStr() };
    if (ada) { db.update('Pengeluaran', ada.id, row); CC.audit(ctx, 'pengeluaran.ubah', kat + ' Rp ' + nom); return { id: ada.id }; }
    row.id = CC.uid_('e-'); row.pencatat = ctx.user.nama; row.outlet = 'PUSAT'; row.ref = '';
    db.insert('Pengeluaran', [row]); CC.audit(ctx, 'pengeluaran.tambah', kat + ' Rp ' + nom);
    return { id: row.id };
  }
});
CC.daftar('pengeluaran.hapus', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, r = db.get('Pengeluaran', p.id); if (!r) return { id: p.id, ganda: true };
    if (r.metode === 'Tunai (laci)' || r.ref) throw CC.galat('VALIDATION', 'Pengeluaran dari kas laci tidak bisa dihapus di sini karena sudah tercatat di shift.');
    db.hapusJika('Pengeluaran', function (x) { return x.id === r.id; }); CC.audit(ctx, 'pengeluaran.hapus', r.kategori + ' Rp ' + r.nominal);
    return { id: r.id };
  }
});
