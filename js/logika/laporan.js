/* =====================================================================
 * ALAMIN POS — Logika Laporan (Tahap 5, BERSAMA: server, demo, uji Node)
 * Satu bentuk keluaran untuk semua laporan → layar, Excel & PDF memakai data yang sama:
 *   { jenis, judul, periode:{dari,sampai,label}, ringkasan:[[label, nilai, jenis]], tabel:[T], grafik?, catatan:[], opsi }
 *   T = { judul, kolom:[[label, jenis, lebar]], baris:[[...]], total:[...]|null, gaya:[...]|null, catatan }
 *   jenis kolom: 't' teks · 'n' angka · 'rp' rupiah · 'p' persen · 'd' tanggal (YYYY-MM-DD) · 'w' waktu
 * Sumber cepat: Rekap_Harian/Rekap_Produk (penjualan, laba rugi, rentang ≤ 2 tahun).
 * Sumber rinci: Transaksi/Detail/Resep per rentang (≤ 92 hari) — dicari per nomor struk (INV-YYYYMMDD-…),
 * termasuk spreadsheet ARSIP bila rentang sebelum batas arsip (transaksi > 12 bulan).
 * Hanya Owner (RBAC server).
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.LAP_RINCI_HARI = 92;
CC.LAP_MAKS_BARIS = 20000;
CC.LAPORAN = [
  // [id, judul, kelompok, sumber: 'rekap' | 'rinci' | 'kini' | 'bulan']
  ['penjualan', 'Ringkasan Penjualan', 'Penjualan', 'rekap'],
  ['produk', 'Penjualan per Produk', 'Penjualan', 'rinci'],
  ['kategori', 'Penjualan per Kategori', 'Penjualan', 'rinci'],
  ['kasir', 'Penjualan per Kasir', 'Penjualan', 'rinci'],
  ['transaksi', 'Daftar Transaksi', 'Penjualan', 'rinci'],
  ['labarugi', 'Laba Rugi', 'Keuangan', 'rekap'],
  ['pengeluaran', 'Pengeluaran', 'Keuangan', 'rekap'],
  ['piutang', 'Piutang Pelanggan', 'Keuangan', 'kini'],          // Tahap 7
  ['kas', 'Buku Kas & Bank', 'Keuangan', 'rekap'],                // Tahap 7
  ['pembelian', 'Pembelian & Hutang PBF', 'Pembelian', 'rekap'],
  ['retur', 'Retur Penjualan & Pembelian', 'Pembelian', 'rekap'],
  ['stok', 'Nilai Persediaan', 'Stok', 'kini'],
  ['kedaluwarsa', 'Kedaluwarsa & ED Dekat', 'Stok', 'kini'],
  ['mutasi', 'Mutasi Gudang ⇄ Etalase', 'Stok', 'rekap'],          // Tahap 7
  ['shift', 'Shift & Kas Laci', 'Operasional', 'rekap'],
  ['golkhusus', 'Golongan Khusus (Rincian Resep)', 'Khusus', 'rinci']
];

/* ---------- Bantu ---------- */
CC.bagi_ = function (a, b) { return b ? a / b : 0; };
CC.namaBulan_ = function (b) { var n = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']; return n[+b.slice(5, 7) - 1] + ' ' + b.slice(0, 4); };
CC.labelTgl_ = function (t) { return +t.slice(8, 10) + ' ' + CC.namaBulan_(t.slice(0, 7)); };
CC.labelRentang_ = function (dari, sampai) { return dari === sampai ? CC.labelTgl_(dari) : CC.labelTgl_(dari) + ' – ' + CC.labelTgl_(sampai); };
/* Pola nomor struk untuk rentang tanggal, dipadatkan per bulan: ^INV-(202611\d\d|202612(01|02))- */
CC.polaStruk_ = function (dari, sampai) {
  var bln = {}, d = dari;
  while (d <= sampai) { var b = d.slice(0, 4) + d.slice(5, 7); (bln[b] = bln[b] || []).push(d.slice(8, 10)); d = CC.tambahHari(d, 1); }
  return '^INV-(' + Object.keys(bln).map(function (b) {
    var n = CC.selisihHari(b.slice(0, 4) + '-' + b.slice(4) + '-01', CC.tambahHari(CC.akhirBulanStr_(b.slice(0, 4) + '-' + b.slice(4)), 0)) + 1;
    return bln[b].length === n ? b + '\\d\\d' : b + '(' + bln[b].join('|') + ')';
  }).join('|') + ')-';
};
CC.akhirBulanStr_ = function (ym) { var d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)); return d.toISOString().slice(0, 10); };
/* Baris tab besar (Transaksi / Detail_Transaksi / Resep) untuk rentang, termasuk dari spreadsheet arsip */
CC.barisRentang_ = function (tab, dari, sampai, kolomTgl) {
  var pola = CC.polaStruk_(dari, sampai), maks = CC.LAP_MAKS_BARIS * 3, rows = CC.env.db.cariPola(tab, 'no_struk', pola, maks);
  var ar = CC.env.arsip, batas = ar ? ar.batas() : '';
  if (batas && dari < batas) {
    for (var y = +dari.slice(0, 4); y <= +(sampai < batas ? sampai : CC.tambahHari(batas, -1)).slice(0, 4); y++) rows = rows.concat(ar.cariPola(y, tab, 'no_struk', pola, maks));
  }
  return rows.filter(function (r) { var t = String(r[kolomTgl || 'waktu']).slice(0, 10); return t >= CC.tambahHari(dari, -1) && t <= CC.tambahHari(sampai, 1); });
};
CC.rentangLaporan_ = function (p, rinci) {
  var R = CC.rentang(p.dari, p.sampai);
  if (rinci && R.hari > CC.LAP_RINCI_HARI) throw CC.galat('VALIDATION', 'Laporan rinci maksimal ' + CC.LAP_RINCI_HARI + ' hari (±3 bulan). Persempit rentang tanggal, atau pakai Ringkasan Penjualan / Laba Rugi untuk periode panjang.');
  R.label = CC.labelRentang_(R.dari, R.sampai);
  return R;
};
CC.opsiLaporan_ = function () {
  var db = CC.env.db;
  return {
    kasir: db.all('Pengguna').filter(function (u) { return u.peran === 'kasir' || u.peran === 'owner'; }).map(function (u) { return u.nama; }).sort(),
    kategori: db.all('Kategori').filter(function (k) { return CC.bool(k.aktif); }).map(function (k) { return [k.id, k.nama]; }),
    golongan: (CC.GOLONGAN || []).map(function (g) { return g[0]; }),
    metode: [['tunai', 'Tunai'], ['qris', 'QRIS'], ['transfer', 'Transfer'], ['kartu', 'Kartu'], ['piutang', 'Piutang']],
    arsipBatas: CC.env.arsip ? CC.env.arsip.batas() : '',
    laporan: CC.LAPORAN.map(function (l) { return [l[0], l[1], l[2], l[3]]; })
  };
};
CC.METODE_LABEL = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', kartu: 'Kartu', piutang: 'Piutang (bon)' };
function lapTabel_(judul, kolom, baris, total, o) { o = o || {}; return { judul: judul, kolom: kolom, baris: baris, total: total || null, gaya: o.gaya || null, catatan: o.catatan || '' }; }
function jumlahKol_(baris, idx) { return idx.reduce(function (o, i) { o[i] = baris.reduce(function (s, r) { return s + (CC.angka(r[i]) || 0); }, 0); return o; }, {}); }
function barisTotal_(kolom, baris, idx, label) {
  var j = jumlahKol_(baris, idx); return kolom.map(function (k, i) { return i === 0 ? (label || 'Total') : (i in j ? Math.round(j[i] * 100) / 100 : ''); });
}

/* ---------- Penjualan: ringkasan (Rekap_Harian, ≤ 2 tahun) ---------- */
CC.lapPenjualan_ = function (R) {
  var rek = CC.env.db.all('Rekap_Harian'), H = {};
  rek.forEach(function (r) { var t = String(r.id).slice(0, 10); if (t >= R.dari && t <= R.sampai) H[t] = r; });
  var perBulan = R.hari > 62, kel = {}, urut = [], i, t;
  for (i = 0; i < R.hari; i++) {
    t = CC.tambahHari(R.dari, i); var k = perBulan ? t.slice(0, 7) : t, r = H[t] || {};
    var o = kel[k]; if (!o) { o = kel[k] = { k: k, trx: 0, item: 0, kotor: 0, diskon: 0, pb: 0, retur: 0, bersih: 0, hpp: 0, laba: 0, void_n: 0, m: { tunai: 0, qris: 0, transfer: 0, kartu: 0, piutang: 0 }, n: { tunai: 0, qris: 0, transfer: 0, kartu: 0, piutang: 0 }, tp: [0, 0, 0] }; urut.push(o); }
    o.trx += CC.angka(r.trx); o.item += CC.angka(r.item); o.kotor += CC.angka(r.kotor); o.diskon += CC.angka(r.diskon); o.pb += CC.angka(r.pajak) + CC.angka(r.biaya);
    o.retur += CC.angka(r.retur_nilai); o.bersih += CC.angka(r.bersih); o.hpp += CC.angka(r.hpp); o.laba += CC.angka(r.laba); o.void_n += CC.angka(r.void_n);
    ['tunai', 'qris', 'transfer', 'kartu', 'piutang'].forEach(function (m) { o.m[m] += CC.angka(r['m_' + m]); o.n[m] += CC.angka(r['n_' + m]); });
    o.tp[0] += CC.angka(r.t_umum); o.tp[1] += CC.angka(r.t_resep); o.tp[2] += CC.angka(r.t_online);
  }
  var kolom = [[perBulan ? 'Bulan' : 'Tanggal', perBulan ? 't' : 'd', 14], ['Transaksi', 'n', 10], ['Item', 'n', 9], ['Penjualan kotor', 'rp', 16], ['Diskon', 'rp', 12], ['Pajak & biaya', 'rp', 13],
    ['Retur', 'rp', 12], ['Penjualan bersih', 'rp', 16], ['HPP', 'rp', 15], ['Laba kotor', 'rp', 15], ['Margin', 'p', 9]];
  var baris = urut.map(function (o) { return [perBulan ? CC.namaBulan_(o.k) : o.k, o.trx, o.item, o.kotor, o.diskon, o.pb, o.retur, o.bersih, o.hpp, o.laba, Math.round(CC.bagi_(o.laba, o.bersih) * 1000) / 10]; });
  var tot = urut.reduce(function (a, o) { ['trx', 'item', 'kotor', 'diskon', 'pb', 'retur', 'bersih', 'hpp', 'laba', 'void_n'].forEach(function (k) { a[k] += o[k]; }); ['tunai', 'qris', 'transfer', 'kartu', 'piutang'].forEach(function (m) { a.m[m] += o.m[m]; a.n[m] += o.n[m]; }); o.tp.forEach(function (v, i) { a.tp[i] += v; }); return a; },
    { trx: 0, item: 0, kotor: 0, diskon: 0, pb: 0, retur: 0, bersih: 0, hpp: 0, laba: 0, void_n: 0, m: { tunai: 0, qris: 0, transfer: 0, kartu: 0, piutang: 0 }, n: { tunai: 0, qris: 0, transfer: 0, kartu: 0, piutang: 0 }, tp: [0, 0, 0] });
  var total = ['Total', tot.trx, tot.item, tot.kotor, tot.diskon, tot.pb, tot.retur, tot.bersih, tot.hpp, tot.laba, Math.round(CC.bagi_(tot.laba, tot.bersih) * 1000) / 10];
  var semuaM = tot.m.tunai + tot.m.qris + tot.m.transfer + tot.m.kartu + tot.m.piutang;
  var metode = ['tunai', 'qris', 'transfer', 'kartu', 'piutang'].filter(function (m) { return m !== 'piutang' || tot.n.piutang; }).map(function (m) { return [CC.METODE_LABEL[m], tot.n[m], tot.m[m], Math.round(CC.bagi_(tot.m[m], semuaM) * 1000) / 10]; });
  var tipe = [['Umum & Grosir', tot.tp[0]], ['Resep Dokter', tot.tp[1]], ['Pesanan Online', tot.tp[2]]].map(function (x) { return [x[0], x[1], Math.round(CC.bagi_(x[1], tot.trx) * 1000) / 10]; });
  return {
    ringkasan: [['Penjualan kotor', tot.kotor, 'rp'], ['Penjualan bersih', tot.bersih, 'rp'], ['Laba kotor', tot.laba, 'rp'], ['Transaksi', tot.trx, 'n'],
      ['Rata-rata per transaksi', Math.round(CC.bagi_(tot.bersih, tot.trx)), 'rp'], ['Margin kotor', Math.round(CC.bagi_(tot.laba, tot.bersih) * 1000) / 10, 'p']],
    tabel: [lapTabel_('Penjualan per ' + (perBulan ? 'bulan' : 'hari'), kolom, baris, total, { catatan: 'Retur dibukukan pada tanggal retur. Transaksi dibatalkan (void): ' + tot.void_n + '.' }),
      lapTabel_('Metode pembayaran', [['Metode', 't', 18], ['Transaksi', 'n', 10], ['Nilai', 'rp', 16], ['Porsi', 'p', 9]], metode, barisTotal_([0, 1, 2, 3], metode, [1, 2])),
      lapTabel_('Jenis transaksi', [['Jenis', 't', 18], ['Transaksi', 'n', 10], ['Porsi', 'p', 9]], tipe, null)],
    grafik: { jenis: 'batang', judul: 'Penjualan bersih per ' + (perBulan ? 'bulan' : 'hari'), label: urut.map(function (o) { return perBulan ? CC.namaBulan_(o.k) : CC.labelTgl_(o.k).slice(0, -5); }), nilai: urut.map(function (o) { return Math.round(o.bersih); }) }
  };
};

/* ---------- Rinci: transaksi + detail + retur dalam rentang (≤ 92 hari) ---------- */
CC.dataRinci_ = function (R) {
  var trx = CC.barisRentang_('Transaksi', R.dari, R.sampai).filter(function (t) { var w = String(t.waktu).slice(0, 10); return w >= R.dari && w <= R.sampai; });
  var ids = {}; trx.forEach(function (t) { ids[t.id] = t; });
  var det = CC.barisRentang_('Detail_Transaksi', R.dari, R.sampai).filter(function (d) { return ids[d.transaksi_id]; });
  var retur = CC.env.db.all('Retur').filter(function (x) { var t = String(x.tanggal).slice(0, 10); return x.jenis === 'penjualan' && t >= R.dari && t <= R.sampai; });
  return { trx: trx, det: det, retur: retur, T: ids };
};
CC.lapProduk_ = function (R, f, perKategori) {
  var d = CC.dataRinci_(R), rk = CC.hitungRekap(d.trx, d.det, d.retur), db = CC.env.db, P = CC.peta(db.all('Produk')), K = CC.peta(db.all('Kategori')), agg = {};
  rk.produk.forEach(function (x) { var o = agg[x.produk_id] = agg[x.produk_id] || { qty: 0, omzet: 0, hpp: 0, laba: 0, trx: 0 }; o.qty += x.qty; o.omzet += x.omzet; o.hpp += x.hpp; o.laba += x.laba; o.trx += x.trx; });
  var rows = Object.keys(agg).map(function (id) { var p = P[id] || {}, o = agg[id]; return { id: id, p: p, kat: (K[p.kategori_id] || {}).nama || '-', katId: p.kategori_id, o: o }; })
    .filter(function (x) { return (!f.kategori || x.katId === f.kategori) && (!f.golongan || x.p.golongan === f.golongan); });
  var tot = rows.reduce(function (a, x) { a.omzet += x.o.omzet; a.laba += x.o.laba; a.hpp += x.o.hpp; return a; }, { omzet: 0, laba: 0, hpp: 0 });
  if (perKategori) {
    var kg = {}; rows.forEach(function (x) { var k = kg[x.kat] = kg[x.kat] || { n: 0, omzet: 0, hpp: 0, laba: 0, trx: 0 }; k.n++; k.omzet += x.o.omzet; k.hpp += x.o.hpp; k.laba += x.o.laba; k.trx += x.o.trx; });
    var bk = Object.keys(kg).map(function (k) { var o = kg[k]; return [k, o.n, o.trx, o.omzet, o.hpp, o.laba, Math.round(CC.bagi_(o.laba, o.omzet) * 1000) / 10, Math.round(CC.bagi_(o.omzet, tot.omzet) * 1000) / 10]; }).sort(function (a, b) { return b[3] - a[3]; });
    var kk = [['Kategori', 't', 24], ['Produk terjual', 'n', 11], ['Baris terjual', 'n', 11], ['Penjualan', 'rp', 16], ['HPP', 'rp', 15], ['Laba kotor', 'rp', 15], ['Margin', 'p', 9], ['Porsi', 'p', 9]];
    var tk = barisTotal_(kk, bk, [1, 2, 3, 4, 5]); tk[6] = Math.round(CC.bagi_(tot.laba, tot.omzet) * 1000) / 10; tk[7] = 100;
    return { ringkasan: [['Penjualan', tot.omzet, 'rp'], ['Laba kotor', tot.laba, 'rp'], ['Kategori', bk.length, 'n'], ['Teratas', bk[0] ? bk[0][0] : '-', 't']],
      tabel: [lapTabel_('Penjualan per kategori', kk, bk, tk)],
      grafik: { jenis: 'batang', judul: 'Penjualan per kategori', label: bk.map(function (b) { return b[0]; }), nilai: bk.map(function (b) { return Math.round(b[3]); }) } };
  }
  var kol = [['Kode', 't', 11], ['Produk', 't', 30], ['Kategori', 't', 18], ['Golongan', 't', 14], ['Terjual', 'n', 10], ['Satuan', 't', 9], ['Penjualan', 'rp', 15], ['HPP', 'rp', 14], ['Laba kotor', 'rp', 14], ['Margin', 'p', 8], ['Baris', 'n', 7]];
  var b = rows.sort(function (a, c) { return c.o.omzet - a.o.omzet; }).map(function (x) {
    return [x.p.kode || '', x.p.nama || x.id, x.kat, x.p.golongan || '', x.o.qty, x.p.satuan_dasar || '', x.o.omzet, x.o.hpp, x.o.laba, Math.round(CC.bagi_(x.o.laba, x.o.omzet) * 1000) / 10, x.o.trx];
  });
  var t = barisTotal_(kol, b, [6, 7, 8, 10]); t[9] = Math.round(CC.bagi_(tot.laba, tot.omzet) * 1000) / 10;
  var akt = db.all('Produk').filter(function (p) { return CC.bool(p.aktif) && !agg[p.id] && (!f.kategori || p.kategori_id === f.kategori) && (!f.golongan || p.golongan === f.golongan); });
  return { ringkasan: [['Penjualan', tot.omzet, 'rp'], ['Laba kotor', tot.laba, 'rp'], ['Produk terjual', b.length, 'n'], ['Tidak terjual', akt.length, 'n']],
    tabel: [lapTabel_('Penjualan per produk (terbanyak di atas)', kol, b, t, { catatan: 'Jumlah dalam satuan terkecil, sudah dikurangi retur pada periode ini.' }),
      lapTabel_('Produk aktif yang tidak terjual', [['Kode', 't', 11], ['Produk', 't', 30], ['Stok', 'n', 10], ['Satuan', 't', 9]], akt.map(function (p) { return [p.kode || '', p.nama, CC.angka(p.stok), p.satuan_dasar]; }), null)],
    grafik: { jenis: 'batang', judul: '10 produk terlaris', label: b.slice(0, 10).map(function (x) { return x[1]; }), nilai: b.slice(0, 10).map(function (x) { return Math.round(x[6]); }) } };
};
CC.lapKasir_ = function (R) {
  var d = CC.dataRinci_(R), K = {}, nm = CC.petaNama_();
  d.trx.forEach(function (t) {
    var kn = nm(t) || '-', k = K[kn] = K[kn] || { trx: 0, item: 0, kotor: 0, diskon: 0, bersih: 0, void_n: 0, void: 0, tunai: 0, non: 0 };
    if (t.status === 'void') { k.void_n++; k.void += CC.angka(t.total); return; }
    k.trx++; k.item += CC.angka(t.item); k.kotor += CC.angka(t.subtotal); k.diskon += CC.angka(t.diskon); k.bersih += CC.angka(t.total);
    if (t.metode === 'tunai') k.tunai += CC.angka(t.total); else k.non += CC.angka(t.total);
  });
  var kol = [['Kasir', 't', 26], ['Transaksi', 'n', 10], ['Item', 'n', 9], ['Penjualan kotor', 'rp', 15], ['Diskon', 'rp', 12], ['Penjualan', 'rp', 15], ['Tunai', 'rp', 14], ['Non-tunai', 'rp', 14], ['Rata-rata', 'rp', 13], ['Dibatalkan', 'n', 10], ['Nilai batal', 'rp', 13]];
  var b = Object.keys(K).map(function (n) { var k = K[n]; return [n, k.trx, k.item, k.kotor, k.diskon, k.bersih, k.tunai, k.non, Math.round(CC.bagi_(k.bersih, k.trx)), k.void_n, k.void]; }).sort(function (a, c) { return c[5] - a[5]; });
  var t = barisTotal_(kol, b, [1, 2, 3, 4, 5, 6, 7, 9, 10]); t[8] = Math.round(CC.bagi_(t[5], t[1]));
  return { ringkasan: [['Penjualan', t[5], 'rp'], ['Transaksi', t[1], 'n'], ['Kasir', b.length, 'n'], ['Dibatalkan', t[9], 'n']],
    tabel: [lapTabel_('Penjualan per kasir', kol, b, t, { catatan: 'Penjualan sebelum retur. Retur dibukukan pada laporan Retur.' })],
    grafik: { jenis: 'batang', judul: 'Penjualan per kasir', label: b.map(function (x) { return x[0]; }), nilai: b.map(function (x) { return Math.round(x[5]); }) } };
};
CC.lapTransaksi_ = function (R, f) {
  var d = CC.dataRinci_(R), retur = {}, nm = CC.petaNama_();
  d.retur.forEach(function (x) { if (x.transaksi_id) retur[x.transaksi_id] = (retur[x.transaksi_id] || 0) + CC.angka(x.nilai); });
  var rows = d.trx.filter(function (t) {
    return (!f.kasir || nm(t) === f.kasir) && (!f.metode || t.metode === f.metode) && (!f.status || (f.status === 'void' ? t.status === 'void' : t.status !== 'void')) && (!f.tipe || t.tipe === f.tipe);
  }).sort(function (a, b) { return String(a.waktu).localeCompare(String(b.waktu)) || String(a.no_struk).localeCompare(String(b.no_struk)); });
  var potong = rows.length > CC.LAP_MAKS_BARIS; if (potong) rows = rows.slice(-CC.LAP_MAKS_BARIS);
  var kol = [['Waktu', 'w', 16], ['No. struk', 't', 22], ['Kasir', 't', 20], ['Jenis', 't', 13], ['Pelanggan', 't', 18], ['Metode', 't', 10], ['Item', 'n', 7], ['Subtotal', 'rp', 13], ['Diskon', 'rp', 11],
    ['Pajak & biaya', 'rp', 12], ['Total', 'rp', 13], ['Retur', 'rp', 11], ['Status', 't', 11]];
  var b = rows.map(function (t) {
    return [String(t.waktu).slice(0, 16), t.no_struk, nm(t), t.tipe, t.pelanggan_nama || '', CC.METODE_LABEL[t.metode] || t.metode, CC.angka(t.item), CC.angka(t.subtotal), CC.angka(t.diskon),
      CC.angka(t.pajak) + CC.angka(t.biaya), CC.angka(t.total), Math.round(retur[t.id] || 0), t.status === 'void' ? 'Dibatalkan' : t.tandai ? 'Lunas (bertanda)' : 'Lunas'];
  });
  var sah = b.filter(function (x) { return x[12] !== 'Dibatalkan'; }), t = barisTotal_(kol, sah, [6, 7, 8, 9, 10, 11], 'Total (tanpa yang dibatalkan)');
  return { ringkasan: [['Transaksi', sah.length, 'n'], ['Total', t[10], 'rp'], ['Dibatalkan', b.length - sah.length, 'n'], ['Retur', t[11], 'rp']],
    tabel: [lapTabel_('Daftar transaksi', kol, b, t, { catatan: potong ? 'Hanya ' + CC.LAP_MAKS_BARIS + ' transaksi terakhir yang ditampilkan. Persempit rentang tanggal.' : '' })] };
};

/* ---------- Laba rugi (Rekap_Harian + Pengeluaran) ---------- */
CC.lapLabaRugi_ = function (R) {
  var rek = CC.env.db.all('Rekap_Harian'), keluar = CC.env.db.all('Pengeluaran'), bulan = [], i;
  var bl = R.dari.slice(0, 7); while (bl <= R.sampai.slice(0, 7)) { bulan.push(bl); bl = CC.tambahHari(CC.akhirBulanStr_(bl), 1).slice(0, 7); }
  var perBulan = bulan.length > 1 && bulan.length <= 13, kol = perBulan ? bulan : ['jumlah'];
  function kunci(t) { return perBulan ? t.slice(0, 7) : 'jumlah'; }
  var A = {}; kol.forEach(function (k) { A[k] = { kotor: 0, diskon: 0, pajak: 0, biaya: 0, retur: 0, bersih: 0, hpp: 0, laba: 0, keluar: {} }; });
  rek.forEach(function (r) { var t = String(r.id).slice(0, 10); if (t < R.dari || t > R.sampai) return; var a = A[kunci(t)];
    a.kotor += CC.angka(r.kotor); a.diskon += CC.angka(r.diskon); a.pajak += CC.angka(r.pajak); a.biaya += CC.angka(r.biaya); a.retur += CC.angka(r.retur_nilai); a.bersih += CC.angka(r.bersih); a.hpp += CC.angka(r.hpp); a.laba += CC.angka(r.laba); });
  var kat = {};
  keluar.forEach(function (x) { var t = String(x.tanggal).slice(0, 10); if (t < R.dari || t > R.sampai) return; var k = x.kategori || 'Lain-lain'; kat[k] = 1; var a = A[kunci(t)]; a.keluar[k] = (a.keluar[k] || 0) + CC.angka(x.nominal); });
  var kats = Object.keys(kat).sort(function (a, b) { var ia = (CC.KATEGORI_PENGELUARAN || []).indexOf(a), ib = (CC.KATEGORI_PENGELUARAN || []).indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b); });
  function baris(label, fn, gaya) { var v = kol.map(function (k) { return Math.round(fn(A[k]) * 100) / 100; }); return { r: [label].concat(v, perBulan ? [Math.round(v.reduce(function (s, x) { return s + x; }, 0) * 100) / 100] : []), g: gaya || '' }; }
  function tkeluar(a) { return Object.keys(a.keluar).reduce(function (s, k) { return s + a.keluar[k]; }, 0); }
  var L = [
    baris('Penjualan kotor', function (a) { return a.kotor; }), baris('Diskon', function (a) { return -a.diskon; }, 'sub'), baris('Pajak dipungut', function (a) { return a.pajak; }, 'sub'),
    baris('Biaya tambahan (racik/ongkir)', function (a) { return a.biaya; }, 'sub'), baris('Retur penjualan', function (a) { return -a.retur; }, 'sub'),
    baris('Pembulatan & lainnya', function (a) { return a.bersih - (a.kotor - a.diskon + a.pajak + a.biaya - a.retur); }, 'sub'),
    baris('Penjualan bersih', function (a) { return a.bersih; }, 'tebal'), baris('Harga pokok penjualan (HPP)', function (a) { return -a.hpp; }, 'sub'),
    baris('Laba kotor', function (a) { return a.laba; }, 'tebal')
  ].concat(kats.map(function (k) { return baris(k, function (a) { return -(a.keluar[k] || 0); }, 'sub'); }))
    .concat([baris('Total pengeluaran operasional', function (a) { return -tkeluar(a); }, 'tebal'), baris('LABA BERSIH', function (a) { return a.laba - tkeluar(a); }, 'utama')]);
  var t = L.reduce(function (o, x) { o[x.r[0]] = x.r[x.r.length - 1]; return o; }, {});
  var kolom = [['Keterangan', 't', 32]].concat(kol.map(function (k) { return [perBulan ? CC.namaBulan_(k) : 'Jumlah', 'rp', 15]; }), perBulan ? [['Total', 'rp', 16]] : []);
  var marKotor = Math.round(CC.bagi_(t['Laba kotor'], t['Penjualan bersih']) * 1000) / 10, marBersih = Math.round(CC.bagi_(t['LABA BERSIH'], t['Penjualan bersih']) * 1000) / 10;
  return { ringkasan: [['Penjualan bersih', t['Penjualan bersih'], 'rp'], ['Laba kotor', t['Laba kotor'], 'rp'], ['Pengeluaran', -t['Total pengeluaran operasional'], 'rp'], ['Laba bersih', t['LABA BERSIH'], 'rp'],
      ['Margin kotor', marKotor, 'p'], ['Margin bersih', marBersih, 'p']],
    tabel: [lapTabel_('Laporan laba rugi', kolom, L.map(function (x) { return x.r; }), null, { gaya: L.map(function (x) { return x.g; }),
      catatan: 'Angka negatif = pengurang. HPP = harga beli terakhir saat obat terjual (termasuk diskon & PPN faktur). Pembayaran faktur PBF tidak dikurangkan lagi di sini karena modal obat sudah masuk HPP.' })] };
};

/* ---------- Pengeluaran ---------- */
CC.lapPengeluaran_ = function (R) {
  var bf = CC.bayarFaktur_(R.dari, R.sampai), fak = bf.reduce(function (s, x) { return s + x.nominal; }, 0);
  var rows = CC.env.db.all('Pengeluaran').filter(function (x) { var t = String(x.tanggal).slice(0, 10); return t >= R.dari && t <= R.sampai; })
    .concat(bf.map(function (x) { return { tanggal: x.tanggal, kategori: CC.KAT_FAKTUR, keterangan: x.supplier + ' · ' + x.no, metode: x.metode, pencatat: x.pencatat, nominal: x.nominal }; }))
    .sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); });
  var kg = {}, tot = 0; rows.forEach(function (x) { var k = kg[x.kategori || 'Lain-lain'] = kg[x.kategori || 'Lain-lain'] || [0, 0]; k[0]++; k[1] += CC.angka(x.nominal); tot += CC.angka(x.nominal); });
  var bk = Object.keys(kg).map(function (k) { return [k, kg[k][0], kg[k][1], Math.round(CC.bagi_(kg[k][1], tot) * 1000) / 10]; }).sort(function (a, b) { return b[2] - a[2]; });
  var kd = [['Tanggal', 'd', 12], ['Kategori', 't', 22], ['Keterangan', 't', 34], ['Metode', 't', 12], ['Dicatat oleh', 't', 20], ['Nominal', 'rp', 15]];
  var bd = rows.map(function (x) { return [String(x.tanggal).slice(0, 10), x.kategori, x.keterangan || '', x.metode || '', x.pencatat || '', CC.angka(x.nominal)]; });
  return { ringkasan: [['Total pengeluaran', tot, 'rp'], ['Operasional', tot - fak, 'rp'], ['Pembayaran faktur PBF', fak, 'rp'], ['Catatan', rows.length, 'n'], ['Kategori terbesar', bk[0] ? bk[0][0] : '-', 't'], ['Rata-rata per hari', Math.round(tot / R.hari), 'rp']],
    tabel: [lapTabel_('Per kategori', [['Kategori', 't', 26], ['Catatan', 'n', 9], ['Total', 'rp', 16], ['Porsi', 'p', 9]], bk, barisTotal_([0, 1, 2, 3], bk, [1, 2])),
      lapTabel_('Rincian pengeluaran', kd, bd, barisTotal_(kd, bd, [5]), { catatan: fak ? 'Pembayaran faktur PBF dihitung sebagai uang keluar, tetapi tidak mengurangi laba lagi karena modal obat sudah masuk HPP.' : '' })],
    grafik: { jenis: 'batang', judul: 'Pengeluaran per kategori', label: bk.map(function (x) { return x[0]; }), nilai: bk.map(function (x) { return Math.round(x[2]); }) } };
};

/* ---------- Pembelian & hutang PBF ---------- */
CC.lapPembelian_ = function (R) {
  var db = CC.env.db, S = CC.peta(db.all('Supplier')), hari = CC.tglStr();
  var fk = db.all('Faktur_Pembelian').filter(function (f) { var t = String(f.tanggal).slice(0, 10); return t >= R.dari && t <= R.sampai; }).sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); });
  var kol = [['Tanggal', 'd', 12], ['No. faktur', 't', 18], ['Supplier', 't', 26], ['Jatuh tempo', 'd', 12], ['Subtotal', 'rp', 14], ['Diskon', 'rp', 11], ['PPN', 'rp', 12], ['Total', 'rp', 14], ['Retur', 'rp', 12], ['Dibayar', 'rp', 14], ['Sisa', 'rp', 14], ['Status', 't', 13]];
  var b = fk.map(function (f) { var sisa = Math.max(0, CC.sisaFaktur_(f)); return [String(f.tanggal).slice(0, 10), f.no_faktur, (S[f.supplier_id] || {}).nama || '-', String(f.jatuh_tempo || '').slice(0, 10), CC.angka(f.subtotal), CC.angka(f.diskon), CC.angka(f.ppn), CC.angka(f.total), CC.angka(f.retur), CC.angka(f.dibayar), sisa, CC.statusFaktur_(f)]; });
  var ps = {}; b.forEach(function (x) { var s = ps[x[2]] = ps[x[2]] || [0, 0, 0, 0]; s[0]++; s[1] += x[7]; s[2] += x[9]; s[3] += x[10]; });
  var bs = Object.keys(ps).map(function (k) { return [k, ps[k][0], ps[k][1], ps[k][2], ps[k][3]]; }).sort(function (a, c) { return c[2] - a[2]; });
  var h = CC.hutang_ ? CC.hutang_() : { total: 0, lewat: { n: 0, nilai: 0 }, dekat: { n: 0, nilai: 0 } };
  var tot = barisTotal_(kol, b, [4, 5, 6, 7, 8, 9, 10]);
  var kb = [['Tanggal bayar', 'd', 13], ['No. faktur', 't', 18], ['Supplier', 't', 28], ['Metode', 't', 14], ['Catatan', 't', 24], ['Dicatat oleh', 't', 18], ['Nominal', 'rp', 15]];      // v1.10.0
  var bb = CC.bayarFaktur_(R.dari, R.sampai).sort(function (a, c) { return a.tanggal.localeCompare(c.tanggal); }).map(function (x) { return [x.tanggal, x.no, x.supplier, x.metode, x.catatan, x.pencatat, x.nominal]; }), tb = barisTotal_(kb, bb, [6]);
  return { ringkasan: [['Pembelian', tot[7], 'rp'], ['Faktur', b.length, 'n'], ['Dibayar pada periode ini', tb ? tb[6] : 0, 'rp'], ['Belum dibayar (periode ini)', tot[10], 'rp'], ['Hutang PBF saat ini', h.total, 'rp'], ['Lewat jatuh tempo', h.lewat.nilai, 'rp']],
    tabel: [lapTabel_('Per supplier', [['Supplier', 't', 28], ['Faktur', 'n', 8], ['Total', 'rp', 15], ['Dibayar', 'rp', 15], ['Sisa', 'rp', 15]], bs, barisTotal_([0, 1, 2, 3, 4], bs, [1, 2, 3, 4])),
      lapTabel_('Pembayaran faktur ke PBF', kb, bb, tb, { catatan: 'Menurut tanggal bayar, termasuk faktur dari bulan sebelumnya. Juga dihitung di halaman Pengeluaran.' }),
      lapTabel_('Daftar faktur pembelian', kol, b, tot, { catatan: 'Hutang saat ini dihitung per ' + CC.labelTgl_(hari) + ' untuk semua faktur yang belum lunas.' })] };
};

/* ---------- Retur penjualan & pembelian ---------- */
CC.lapRetur_ = function (R) {
  var db = CC.env.db, S = CC.peta(db.all('Supplier')), F = CC.peta(db.all('Faktur_Pembelian'));
  var rows = db.all('Retur').filter(function (x) { var t = String(x.tanggal).slice(0, 10); return t >= R.dari && t <= R.sampai; }).sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); });
  var kol = [['Tanggal', 'd', 12], ['Kode', 't', 17], ['Jenis', 't', 11], ['Produk', 't', 26], ['Jumlah', 'n', 8], ['Satuan', 't', 9], ['Nilai', 'rp', 13], ['Alasan', 't', 24], ['Referensi', 't', 20], ['Keterangan', 't', 18], ['Dicatat oleh', 't', 18]];
  var b = rows.map(function (x) {
    var jual = x.jenis === 'penjualan';
    return [String(x.tanggal).slice(0, 10), x.kode || x.id, jual ? 'Penjualan' : 'Pembelian', x.produk_nama || x.produk_id, CC.angka(x.qty_satuan) || CC.angka(x.qty), x.satuan || '', CC.angka(x.nilai), x.alasan || '',
      jual ? (x.referensi || '') : ((F[x.faktur_id] || {}).no_faktur || x.referensi || ''), jual ? (CC.bool(x.layak_jual) ? 'Kembali ke stok' : 'Rusak / dibuang') : ((S[x.supplier_id] || {}).nama || ''), x.pencatat || ''];
  });
  var jual = b.filter(function (x) { return x[2] === 'Penjualan'; }), beli = b.filter(function (x) { return x[2] === 'Pembelian'; });
  var nj = jual.reduce(function (s, x) { return s + x[6]; }, 0), nb = beli.reduce(function (s, x) { return s + x[6]; }, 0);
  return { ringkasan: [['Retur penjualan', nj, 'rp'], ['Baris retur jual', jual.length, 'n'], ['Retur ke PBF', nb, 'rp'], ['Baris retur beli', beli.length, 'n']],
    tabel: [lapTabel_('Riwayat retur', kol, b, barisTotal_(kol, b, [6]))] };
};

/* ---------- Stok saat ini: nilai persediaan ---------- */
CC.lapStok_ = function (f) {
  var db = CC.env.db, K = CC.peta(db.all('Kategori')), hari = CC.tglStr(), kunci = {};
  var lok = {};
  db.all('Batch').forEach(function (b) {
    if (CC.angka(b.sisa) > 0 && b.ed && String(b.ed).slice(0, 10) <= hari) kunci[b.produk_id] = (kunci[b.produk_id] || 0) + CC.angka(b.sisa);
    var l = lok[b.produk_id] = lok[b.produk_id] || { etalase: 0, gudang: 0 }; l[CC.lokasiDari(b.lokasi)] += Math.max(0, CC.angka(b.sisa));     // v7
  });
  var rows = db.all('Produk').filter(function (p) { return CC.bool(p.aktif) && (!f.kategori || p.kategori_id === f.kategori) && (!f.golongan || p.golongan === f.golongan); }).map(function (p) {
    var st = CC.angka(p.stok), status = st <= 0 ? 'Habis' : st <= CC.angka(p.stok_min) ? 'Menipis' : 'Aman';
    var lk = lok[p.id] || { etalase: 0, gudang: 0 };
    return [p.kode || '', p.nama, (K[p.kategori_id] || {}).nama || '-', p.golongan || '', p.rak || '', st, p.satuan_dasar, kunci[p.id] || 0, CC.angka(p.hpp), Math.round(st * CC.angka(p.hpp)), CC.angka(p.harga_jual), Math.round(st * CC.angka(p.harga_jual)), status, lk.etalase, lk.gudang];
  }).filter(function (x) { return !f.status || x[12] === f.status; }).sort(function (a, b) { return b[9] - a[9]; });
  var kol = [['Kode', 't', 11], ['Produk', 't', 30], ['Kategori', 't', 18], ['Golongan', 't', 13], ['Rak', 't', 7], ['Stok', 'n', 9], ['Satuan', 't', 9], ['Kedaluwarsa', 'n', 10], ['HPP/satuan', 'rp', 12],
    ['Nilai (HPP)', 'rp', 15], ['Harga jual', 'rp', 12], ['Nilai jual', 'rp', 15], ['Status', 't', 10], ['Etalase', 'n', 9], ['Gudang', 'n', 9]];
  var t = barisTotal_(kol, rows, [9, 11]);
  return { ringkasan: [['Nilai persediaan (HPP)', t[9], 'rp'], ['Potensi nilai jual', t[11], 'rp'], ['Produk', rows.length, 'n'], ['Menipis', rows.filter(function (x) { return x[12] === 'Menipis'; }).length, 'n'], ['Habis', rows.filter(function (x) { return x[12] === 'Habis'; }).length, 'n']],
    tabel: [lapTabel_('Nilai persediaan per ' + CC.labelTgl_(hari), kol, rows, t, { catatan: 'Stok dalam satuan terkecil. "Kedaluwarsa" = bagian stok yang ED-nya sudah lewat (terkunci, tidak bisa dijual).' })] };
};
CC.lapKedaluwarsa_ = function (f) {
  var db = CC.env.db, P = CC.peta(db.all('Produk')), S = CC.peta(db.all('Supplier')), hari = CC.tglStr(), batasHari = Math.max(0, Math.min(730, Math.round(CC.angka(f.hari || 90))));
  var rows = db.all('Batch').filter(function (b) { return CC.angka(b.sisa) > 0 && b.ed; }).map(function (b) {
    var ed = String(b.ed).slice(0, 10), sisa = CC.selisihHari(hari, ed), p = P[b.produk_id] || {};
    return [p.nama || b.produk_id, b.no_batch, ed, sisa, CC.angka(b.sisa), p.satuan_dasar || '', CC.angka(b.hpp), Math.round(CC.angka(b.sisa) * CC.angka(b.hpp)), (S[b.supplier_id] || {}).nama || '',
      sisa <= 0 ? 'Kedaluwarsa' : sisa <= 30 ? '≤ 30 hari' : sisa <= 60 ? '≤ 60 hari' : sisa <= 90 ? '≤ 90 hari' : 'Lebih lama'];
  }).filter(function (x) { return x[3] <= batasHari; }).sort(function (a, b) { return a[3] - b[3]; });
  var kol = [['Produk', 't', 30], ['No. batch', 't', 14], ['ED', 'd', 12], ['Sisa hari', 'n', 9], ['Sisa stok', 'n', 9], ['Satuan', 't', 9], ['HPP/satuan', 'rp', 12], ['Nilai', 'rp', 14], ['Supplier', 't', 24], ['Status', 't', 13]];
  var lewat = rows.filter(function (x) { return x[3] <= 0; });
  return { ringkasan: [['Batch ED ≤ ' + batasHari + ' hari', rows.length, 'n'], ['Nilai berisiko', rows.reduce(function (s, x) { return s + x[7]; }, 0), 'rp'], ['Sudah kedaluwarsa', lewat.length, 'n'], ['Nilai kedaluwarsa', lewat.reduce(function (s, x) { return s + x[7]; }, 0), 'rp']],
    tabel: [lapTabel_('Batch kedaluwarsa & ED dekat (≤ ' + batasHari + ' hari)', kol, rows, barisTotal_(kol, rows, [4, 7]), { catatan: 'Batch kedaluwarsa bisa diretur ke PBF lewat Inventori › Batch.' })] };
};

/* ---------- Shift & kas laci ---------- */
CC.lapShift_ = function (R) {
  var nm = CC.petaNama_();
  var rows = CC.env.db.all('Shift').filter(function (s) { var t = String(s.buka).slice(0, 10); return t >= R.dari && t <= R.sampai; }).sort(function (a, b) { return String(a.buka).localeCompare(String(b.buka)); });
  var kol = [['Buka', 'w', 16], ['Tutup', 'w', 16], ['Kasir', 't', 20], ['Transaksi', 'n', 9], ['Penjualan', 'rp', 14], ['Tunai', 'rp', 13], ['Non-tunai', 'rp', 13], ['Kas masuk', 'rp', 12], ['Kas keluar', 'rp', 12],
    ['Tunai sistem', 'rp', 14], ['Tunai fisik', 'rp', 14], ['Selisih', 'rp', 12], ['Status', 't', 10]];
  var b = rows.map(function (s) {
    var r = CC.ringkasShift_ ? CC.ringkasShift_(s) : null, rc = (r && r.rincian) || CC.json(s.rincian, {}) || {};
    var tunai = CC.angka(rc.tunai), non = CC.angka(rc.qris) + CC.angka(rc.transfer) + CC.angka(rc.kartu), tutup = s.status === 'tutup';
    return [String(s.buka).slice(0, 16), String(s.tutup || '').slice(0, 16), nm(s), CC.angka(s.trx), CC.angka(s.omzet), tunai, non, CC.angka(rc.masuk), CC.angka(rc.keluar),
      r ? Math.round(r.tunaiSistem) : CC.angka(s.tunai_sistem), tutup ? CC.angka(s.tunai_fisik) : '', tutup ? CC.angka(s.selisih) : '', tutup ? 'Ditutup' : 'Buka'];
  });
  var t = barisTotal_(kol, b, [3, 4, 5, 6, 7, 8, 11]), kurang = b.filter(function (x) { return x[11] !== '' && x[11] < 0; });
  return { ringkasan: [['Shift', b.length, 'n'], ['Penjualan', t[4], 'rp'], ['Selisih kas (total)', t[11], 'rp'], ['Shift kurang kas', kurang.length, 'n']],
    tabel: [lapTabel_('Shift kasir', kol, b, t, { catatan: 'Selisih = tunai fisik − tunai sistem saat shift ditutup (negatif = kurang).' })] };
};

/* ---------- Golongan khusus: rincian penyerahan per resep (bulan) ---------- */
CC.lapGolKhusus_ = function (R, f) {
  var db = CC.env.db, P = CC.peta(db.all('Produk')), B = CC.peta(db.all('Batch')), G = CC.GOL_KHUSUS || ['Psikotropika', 'Narkotika', 'Prekursor', 'OOT'];
  var trx = CC.barisRentang_('Transaksi', R.dari, R.sampai), T = {}; trx.forEach(function (t) { T[t.id] = t; });
  var resep = {}; CC.barisRentang_('Resep', R.dari, R.sampai, 'tanggal').forEach(function (r) { resep[r.transaksi_id] = r; });
  var retur = {}; db.all('Retur').forEach(function (x) { if (x.jenis === 'penjualan' && x.transaksi_id) { var k = x.transaksi_id + '|' + x.produk_id; retur[k] = (retur[k] || 0) + CC.angka(x.qty); } });
  var det = CC.barisRentang_('Detail_Transaksi', R.dari, R.sampai).filter(function (d) {
    var t = T[d.transaksi_id], w = String(d.waktu).slice(0, 10), gol = d.golongan || (P[d.produk_id] || {}).golongan || '';
    d._gol = gol; return t && t.status !== 'void' && w >= R.dari && w <= R.sampai && G.indexOf(gol) > -1 && (!f.golongan || gol === f.golongan);
  }).sort(function (a, b) { return String(a.waktu).localeCompare(String(b.waktu)) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }); });
  var kol = [['Tanggal', 'w', 16], ['No. struk', 't', 21], ['No. resep', 't', 13], ['Pasien', 't', 20], ['Alamat pasien', 't', 26], ['Dokter', 't', 20], ['Nama obat', 't', 26], ['Golongan', 't', 12],
    ['Jumlah', 'n', 8], ['Satuan', 't', 9], ['Jumlah (satuan terkecil)', 'n', 12], ['No. batch', 't', 16], ['Petugas', 't', 20], ['Keterangan', 't', 20]];
  var pasien = {}, nResep = {}, perGol = {};
  var b = det.map(function (d) {
    var t = T[d.transaksi_id], r = resep[d.transaksi_id] || {}, isi = CC.angka(d.isi) || 1, dasar = CC.angka(d.qty) * isi;
    var batch = (CC.json(d.batch_alokasi, []) || []).map(function (a) { return a[0] === '-' ? 'stok kurang ' + a[1] : ((B[a[0]] || {}).no_batch || a[0]); }).join(', ');
    var rt = retur[d.transaksi_id + '|' + d.produk_id] || 0, ket = [];
    if (!r.pasien) ket.push('Data resep tidak lengkap'); if (rt) ket.push('Diretur ' + rt + ' ' + ((P[d.produk_id] || {}).satuan_dasar || ''));
    if (r.pasien) pasien[r.pasien + '|' + (r.alamat || '')] = 1; nResep[d.transaksi_id] = 1; perGol[d._gol] = (perGol[d._gol] || 0) + 1;
    return [String(d.waktu).slice(0, 16), d.no_struk, r.no_resep || '', r.pasien || '', r.alamat || '', r.dokter || '', d.nama, d._gol, CC.angka(d.qty), d.satuan, dasar, batch, r.dibuat_oleh || t.kasir_nama || '', ket.join('; ')];
  });
  return { ringkasan: [['Penyerahan obat', b.length, 'n'], ['Resep / transaksi', Object.keys(nResep).length, 'n'], ['Pasien', Object.keys(pasien).length, 'n']].concat(G.filter(function (g) { return perGol[g]; }).map(function (g) { return [g, perGol[g], 'n']; })),
    tabel: [lapTabel_('Rincian penyerahan obat golongan khusus', kol, b, null, { catatan: 'Transaksi yang dibatalkan tidak dicantumkan. Data pasien & dokter dari formulir resep di kasir.' })] };
};

/* ---------- Tahap 7: piutang, buku kas, mutasi ---------- */
CC.lapPiutang_ = function () {
  var hari = CC.tglStr(), rows = CC.env.db.all('Piutang').map(function (r) { return CC.ringkasPiutang_(r, hari); }).filter(function (x) { return x.sisa > 0 && x.status !== 'Batal'; })
    .sort(function (a, b) { return String(a.jatuh_tempo).localeCompare(String(b.jatuh_tempo)); });
  var umur = function (x) { return x.hari === null || x.hari >= 0 ? 'Belum jatuh tempo' : x.hari >= -30 ? 'Lewat 1–30 hari' : x.hari >= -60 ? 'Lewat 31–60 hari' : 'Lewat > 60 hari'; };
  var kol = [['Tanggal', 'd', 12], ['No. struk', 't', 21], ['Pelanggan', 't', 24], ['Jatuh tempo', 'd', 12], ['Total', 'rp', 14], ['Dibayar', 'rp', 13], ['Retur', 'rp', 11], ['Sisa', 'rp', 14], ['Umur', 't', 17]];
  var b = rows.map(function (x) { return [x.tanggal, x.no, x.pelanggan, x.jatuh_tempo, x.total, x.dibayar, x.retur, x.sisa, umur(x)]; });
  var per = {}; rows.forEach(function (x) { var k = per[x.pelanggan] = per[x.pelanggan] || [x.pelanggan, 0, 0, 0]; k[1]++; k[2] += x.sisa; if (x.level === 'lewat') k[3] += x.sisa; });
  var pp = Object.keys(per).map(function (k) { return per[k]; }).sort(function (a, c) { return c[2] - a[2]; });
  var hl = CC.tambahHari(hari, -90), BT = CC.bayarTerakhir_();                                     // v1.10.0: yang sudah lunas, dengan tanggal pelunasannya
  var bl = CC.env.db.all('Piutang').map(function (r) { return CC.ringkasPiutang_(r, hari, BT); }).filter(function (x) { return x.lunas_pada && x.lunas_pada >= hl; }).sort(function (a, c) { return c.lunas_pada.localeCompare(a.lunas_pada); })
    .map(function (x) { return [x.lunas_pada, x.no, x.pelanggan, x.tanggal, x.jatuh_tempo, x.total, x.dibayar, x.lunas_pada > x.jatuh_tempo ? 'Terlambat ' + CC.selisihHari(x.jatuh_tempo, x.lunas_pada) + ' hari' : 'Tepat waktu']; }), kl = [['Tanggal lunas', 'd', 13], ['No. struk', 't', 21], ['Pelanggan', 't', 24], ['Tanggal piutang', 'd', 13], ['Jatuh tempo', 'd', 12], ['Total', 'rp', 14], ['Dibayar', 'rp', 13], ['Keterangan', 't', 18]];
  var t = barisTotal_(kol, b, [4, 5, 6, 7]), lewat = rows.filter(function (x) { return x.level === 'lewat'; });
  return { ringkasan: [['Total piutang', t[7], 'rp'], ['Struk belum lunas', rows.length, 'n'], ['Pelanggan', pp.length, 'n'], ['Lewat jatuh tempo', lewat.reduce(function (s2, x) { return s2 + x.sisa; }, 0), 'rp']],
    tabel: [lapTabel_('Piutang per pelanggan', [['Pelanggan', 't', 28], ['Struk', 'n', 8], ['Sisa piutang', 'rp', 15], ['Lewat jatuh tempo', 'rp', 16]], pp, barisTotal_([0, 1, 2, 3], pp, [1, 2, 3])),
      lapTabel_('Rincian piutang belum lunas', kol, b, t, { catatan: 'Piutang dicatat Owner di kasir (metode Piutang). Pelunasan dicatat di menu Pelanggan › Piutang.' }),
      lapTabel_('Piutang yang sudah lunas (90 hari terakhir)', kl, bl, bl.length ? barisTotal_(kl, bl, [5, 6]) : null)] };
};
CC.lapKas_ = function (R) {
  var d = CC.A['kas.data'].fn({ user: { peran: 'owner' } }, { dari: R.dari, sampai: R.sampai });
  if (!d.siap) return { ringkasan: [], tabel: [lapTabel_('Buku kas belum disiapkan', [['Keterangan', 't', 60]], [['Buka menu Kas & Bank, isi tanggal mulai dan saldo awal.']], null)] };
  var nm = { kas: 'Kas', bank: 'Bank' };   // v1.6.1: nama rekening lengkap cukup di ringkasan & catatan (kolom tabel tetap ringkas)
  var b = d.baris.slice().reverse().map(function (e) { return [e[0], nm[e[1]], e[3], e[5], e[2] === 'masuk' ? e[4] : '', e[2] === 'keluar' ? e[4] : '', e[10]]; });
  var kol = [['Tanggal', 'd', 12], ['Akun', 't', 16], ['Kategori', 't', 30], ['Keterangan', 't', 32], ['Masuk', 'rp', 14], ['Keluar', 'rp', 14], ['Saldo akun', 'rp', 15]];
  var ring = [['Saldo awal Kas', d.awal.kas, 'rp'], ['Saldo akhir Kas', d.akhir.kas, 'rp'], ['Saldo awal Bank', d.awal.bank, 'rp'], ['Saldo akhir Bank', d.akhir.bank, 'rp'],
    ['Total masuk', d.total.kas.masuk + d.total.bank.masuk, 'rp'], ['Total keluar', d.total.kas.keluar + d.total.bank.keluar, 'rp']];
  return { ringkasan: ring, tabel: [lapTabel_('Buku kas ' + CC.labelRentang_(d.dari, d.sampai), kol, b, barisTotal_(kol, b, [4, 5]),
    { catatan: 'Entri otomatis: setoran laci saat tutup shift (Kas), penjualan non-tunai (Bank), pengeluaran, bayar faktur PBF, pelunasan piutang, uang kembali di luar laci. Buku kas dimulai ' + CC.labelTgl_(d.mulai) + '. Bank = ' + d.bankNama + '.' })] };
};
CC.lapMutasi_ = function (R) {
  var rows = CC.env.db.all('Mutasi_Stok').filter(function (r) { var t = String(r.waktu).slice(0, 10); return t >= R.dari && t <= R.sampai; }).sort(function (a, b) { return String(a.waktu).localeCompare(String(b.waktu)); });
  var kol = [['Waktu', 'w', 16], ['Referensi', 't', 24], ['Obat', 't', 28], ['No. batch', 't', 14], ['ED', 'd', 12], ['Dari', 't', 10], ['Ke', 't', 10], ['Jumlah', 'n', 9], ['Satuan', 't', 9], ['Petugas', 't', 18]];
  var b = rows.map(function (r) { return [String(r.waktu).slice(0, 16), r.ref, r.produk_nama, r.no_batch, String(r.ed || '').slice(0, 10), CC.LOKASI[r.dari] || r.dari, CC.LOKASI[r.ke] || r.ke, CC.angka(r.qty_satuan) || CC.angka(r.qty), r.satuan, r.pelaku]; });
  var ref = {}; rows.forEach(function (r) { ref[r.ref] = 1; });
  return { ringkasan: [['Mutasi', Object.keys(ref).length, 'n'], ['Baris batch', rows.length, 'n'], ['Gudang → Etalase', rows.filter(function (r) { return r.ke === 'etalase'; }).length, 'n'], ['Etalase → Gudang', rows.filter(function (r) { return r.ke === 'gudang'; }).length, 'n']],
    tabel: [lapTabel_('Mutasi stok', kol, b, null, { catatan: 'Mutasi memindah stok antar lokasi; total stok tidak berubah.' })] };
};

/* ---------- Aksi ---------- */
CC.daftar('laporan.data', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var jenis = String(p.jenis || 'penjualan'), def = CC.LAPORAN.filter(function (l) { return l[0] === jenis; })[0];
    if (!def) throw CC.galat('VALIDATION', 'Jenis laporan tidak dikenal.');
    var f = p.filter || {}, kini = def[3] === 'kini', R = kini ? { dari: CC.tglStr(), sampai: CC.tglStr(), hari: 1, label: 'Per ' + CC.labelTgl_(CC.tglStr()) } : CC.rentangLaporan_(p, def[3] === 'rinci');
    var isi = jenis === 'penjualan' ? CC.lapPenjualan_(R) : jenis === 'produk' ? CC.lapProduk_(R, f) : jenis === 'kategori' ? CC.lapProduk_(R, f, true) : jenis === 'kasir' ? CC.lapKasir_(R) :
      jenis === 'transaksi' ? CC.lapTransaksi_(R, f) : jenis === 'labarugi' ? CC.lapLabaRugi_(R) : jenis === 'pengeluaran' ? CC.lapPengeluaran_(R) : jenis === 'pembelian' ? CC.lapPembelian_(R) :
      jenis === 'retur' ? CC.lapRetur_(R) : jenis === 'stok' ? CC.lapStok_(f) : jenis === 'kedaluwarsa' ? CC.lapKedaluwarsa_(f) : jenis === 'shift' ? CC.lapShift_(R) :
      jenis === 'piutang' ? CC.lapPiutang_() : jenis === 'kas' ? CC.lapKas_(R) : jenis === 'mutasi' ? CC.lapMutasi_(R) : CC.lapGolKhusus_(R, f);
    var catatan = [], batas = CC.env.arsip ? CC.env.arsip.batas() : '';
    if (batas && def[3] === 'rinci' && R.dari < batas) catatan.push('Sebagian data diambil dari arsip (transaksi sebelum ' + CC.labelTgl_(batas) + ').');
    return { jenis: jenis, judul: def[1], kelompok: def[2], periode: { dari: R.dari, sampai: R.sampai, label: R.label, hari: R.hari }, ringkasan: isi.ringkasan, tabel: isi.tabel, grafik: isi.grafik || null,
      catatan: catatan, filter: f, opsi: CC.opsiLaporan_(), dibuat: CC.waktuStr(), oleh: ctx.user.nama };
  }
});

/* =====================================================================
 * Cadangan & arsip (Tahap 5) — pekerjaan berat dilakukan adaptor server (Cadangan.gs):
 *  - Cadangan: salinan spreadsheet ke folder ALAMIN_Cadangan, otomatis tiap Minggu malam, 12 terakhir disimpan.
 *  - Arsip: baris Transaksi/Detail/Resep/Log_Stok/Log_Audit lebih dari 12 bulan dipindah ke spreadsheet
 *    "Arsip <tahun>". Rekap_Harian & Rekap_Produk tetap di database utama → grafik & laporan bulanan tetap lengkap.
 * ===================================================================== */
CC.CADANGAN_SIMPAN = 12;
CC.ARSIP_BULAN = 12;
CC.ARSIP_TAB = { Transaksi: 'waktu', Detail_Transaksi: 'waktu', Resep: 'tanggal', Log_Stok: 'waktu', Log_Audit: 'waktu' };
/* Batas arsip = tanggal 1 bulan, 12 bulan sebelum bulan ini (contoh: 21 Des 2026 → 2025-12-01) */
CC.batasArsipBaru_ = function (hari) {
  hari = hari || CC.tglStr(); var y = +hari.slice(0, 4), m = +hari.slice(5, 7) - CC.ARSIP_BULAN;
  while (m <= 0) { m += 12; y--; }
  return y + '-' + CC.pad(m) + '-01';
};
CC.daftar('cadangan.info', {
  roles: ['owner'],
  fn: function () {
    var c = CC.env.cadangan, a = CC.env.arsip;
    return { cadangan: c ? c.daftar() : [], terakhir: c ? c.terakhir() : '', simpan: CC.CADANGAN_SIMPAN, jadwal: 'Setiap Minggu mulai pukul 22.00',
      arsip: { batas: a ? a.batas() : '', batasBerikut: CC.batasArsipBaru_(), daftar: a ? a.daftar() : [], bulan: CC.ARSIP_BULAN, tab: Object.keys(CC.ARSIP_TAB) }, demo: CC.env.mode === 'demo' };
  }
});
CC.daftar('cadangan.buat', {
  roles: ['owner'],                 // bukan "tulis": adaptor mengunci sendiri selama menyalin
  fn: function (ctx) {
    if (!CC.env.cadangan) throw CC.galat('VALIDATION', 'Cadangan tidak tersedia di lingkungan ini.');
    var r = CC.env.cadangan.buat('Manual · ' + ctx.user.nama);
    CC.audit(ctx, 'cadangan.buat', 'Cadangan manual: ' + r.nama);
    return r;
  }
});
CC.daftar('arsip.periksa', {
  roles: ['owner'],
  fn: function () {
    if (!CC.env.arsip) throw CC.galat('VALIDATION', 'Arsip tidak tersedia di lingkungan ini.');
    return CC.env.arsip.jalankan({ coba: true });
  }
});
CC.daftar('arsip.jalankan', {
  roles: ['owner'],
  fn: function (ctx, p) {
    if (String(p.konfirmasi || '') !== 'ARSIPKAN') throw CC.galat('VALIDATION', 'Ketik ARSIPKAN untuk melanjutkan.', { konfirmasi: 'Ketik ARSIPKAN' });
    var r = CC.env.arsip.jalankan({ oleh: ctx.user.nama });
    CC.audit(ctx, 'arsip.jalankan', 'Arsip data sebelum ' + r.batas + ': ' + r.total + ' baris dipindah' + (r.sisa ? ' (berlanjut otomatis)' : ''));
    return r;
  }
});
