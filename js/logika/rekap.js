/* =====================================================================
 * ALAMIN POS — Rekap penjualan (BERSAMA)
 * Rekap_Harian (1 baris per tanggal) & Rekap_Produk (1 baris per bulan×produk)
 * membuat dashboard tetap cepat walau Transaksi sudah puluhan ribu baris.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };   // aman walau berkas dimuat tidak berurutan
CC.REKAP_HARIAN_KOSONG = function (tgl) {
  return { id: tgl, trx: 0, item: 0, kotor: 0, diskon: 0, pajak: 0, biaya: 0, bersih: 0, hpp: 0, laba: 0, m_tunai: 0, m_qris: 0, m_transfer: 0, m_kartu: 0,
    n_tunai: 0, n_qris: 0, n_transfer: 0, n_kartu: 0, t_umum: 0, t_resep: 0, t_online: 0, void_n: 0, void_nilai: 0, diubah: '', retur_n: 0, retur_nilai: 0, retur_hpp: 0, m_piutang: 0, n_piutang: 0 };
};
// Hitung rekap dari daftar transaksi, detail & retur penjualan (murni, tanpa menulis)
// Retur penjualan dibukukan pada TANGGAL RETUR: penjualan bersih berkurang sebesar nilai pengembalian;
// bila barang layak jual (kembali ke stok) HPP-nya ikut berkurang, bila rusak modalnya tetap jadi beban.
CC.hitungRekap = function (trx, detail, retur) {
  var H = {}, P = {}, lunas = {}, kodeHari = {};
  trx.forEach(function (t) {
    var tgl = String(t.waktu).slice(0, 10), h = H[tgl] = H[tgl] || CC.REKAP_HARIAN_KOSONG(tgl);
    if (t.status === 'void') { h.void_n++; h.void_nilai += CC.angka(t.total); return; }
    if (t.status !== 'lunas') return;
    lunas[t.id] = 1;
    var met = ['tunai', 'qris', 'transfer', 'kartu', 'piutang'].indexOf(t.metode) > -1 ? t.metode : 'tunai';
    h.trx++; h.item += CC.angka(t.item); h.kotor += CC.angka(t.subtotal); h.diskon += CC.angka(t.diskon); h.pajak += CC.angka(t.pajak); h.biaya += CC.angka(t.biaya);
    h.bersih += CC.angka(t.total); h.hpp += CC.angka(t.hpp_total); h.laba += CC.angka(t.total) - CC.angka(t.hpp_total);
    h['m_' + met] += CC.angka(t.total); h['n_' + met]++;
    h[t.tipe === 'Resep Dokter' ? 't_resep' : t.tipe === 'Pesanan Online' ? 't_online' : 't_umum']++;
  });
  detail.forEach(function (d) {
    if (!lunas[d.transaksi_id]) return;
    var bln = String(d.waktu).slice(0, 7), k = bln + '|' + d.produk_id;
    var r = P[k] = P[k] || { id: 'rp-' + bln + '-' + d.produk_id, bulan: bln, produk_id: d.produk_id, qty: 0, omzet: 0, hpp: 0, laba: 0, trx: 0 };
    r.qty += CC.angka(d.qty) * (CC.angka(d.isi) || 1); r.omzet += CC.angka(d.subtotal) - CC.angka(d.diskon); r.hpp += CC.angka(d.hpp);
    r.laba += CC.angka(d.subtotal) - CC.angka(d.diskon) - CC.angka(d.hpp); r.trx++;
  });
  (retur || []).forEach(function (x) {
    if (x.jenis !== 'penjualan') return;
    var tgl = String(x.tanggal).slice(0, 10), h = H[tgl] = H[tgl] || CC.REKAP_HARIAN_KOSONG(tgl), nilai = CC.angka(x.nilai), hk = CC.bool(x.layak_jual) ? CC.angka(x.hpp) : 0;
    var kk = tgl + '|' + (x.kode || x.id); if (!kodeHari[kk]) { kodeHari[kk] = 1; h.retur_n++; }
    h.retur_nilai += nilai; h.retur_hpp += hk; h.bersih -= nilai; h.hpp -= hk; h.laba -= nilai - hk;
    if (!x.produk_id) return;
    var bln = tgl.slice(0, 7), k = bln + '|' + x.produk_id;
    var r = P[k] = P[k] || { id: 'rp-' + bln + '-' + x.produk_id, bulan: bln, produk_id: x.produk_id, qty: 0, omzet: 0, hpp: 0, laba: 0, trx: 0 };
    r.qty -= CC.angka(x.qty); r.omzet -= nilai; r.hpp -= hk; r.laba -= nilai - hk;
  });
  var w = CC.waktuStr();
  return {
    harian: Object.keys(H).sort().map(function (k) { H[k].diubah = w; return H[k]; }),
    produk: Object.keys(P).sort().map(function (k) { return P[k]; })
  };
};
// Bangun ulang seluruh rekap dari Transaksi (dipakai setelah hapus data demo / perbaikan)
CC.bangunUlangRekap_ = function () {
  // Tahap 5: transaksi lama sudah dipindah ke arsip → rekap sebelum batas arsip DIPERTAHANKAN (tidak dihitung ulang)
  var batas = CC.env.arsip ? CC.env.arsip.batas() : '', bb = batas.slice(0, 7);
  var r = CC.hitungRekap(CC.env.db.all('Transaksi'), CC.env.db.all('Detail_Transaksi'), CC.env.db.all('Retur'));
  if (batas) { r.harian = r.harian.filter(function (x) { return String(x.id).slice(0, 10) >= batas; }); r.produk = r.produk.filter(function (x) { return String(x.bulan).slice(0, 7) >= bb; }); }
  CC.env.db.hapusJika('Rekap_Harian', function (x) { return !batas || String(x.id).slice(0, 10) >= batas; });
  CC.env.db.hapusJika('Rekap_Produk', function (x) { return !batas || String(x.bulan).slice(0, 7) >= bb; });
  if (r.harian.length) CC.env.db.insert('Rekap_Harian', r.harian);
  if (r.produk.length) CC.env.db.insert('Rekap_Produk', r.produk);
  return { harian: r.harian.length, produk: r.produk.length };
};
