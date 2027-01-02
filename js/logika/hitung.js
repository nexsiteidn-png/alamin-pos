/* =====================================================================
 * ALAMIN POS — Hitung transaksi (MURNI, BERSAMA)  · Tahap 3
 * Dipakai di 3 tempat dengan hasil yang identik:
 *   - perangkat kasir (selalu dimuat, juga di produksi) → struk langsung jadi walau offline
 *   - server Apps Script (Logika_03_Hitung.gs)          → pemeriksaan & pencatatan
 *   - uji Node
 * Tidak memakai DOM, CC.env, atau fungsi dari berkas lain: berdiri sendiri.
 * Semua uang dalam Rupiah bulat.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};

CC.METODE = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer Bank', kartu: 'Kartu Debit/Kredit' };
CC.TIPE_JUAL = ['Umum', 'Resep Dokter', 'Grosir', 'Pesanan Online'];
/* v1.22.0: 4 harga jual per satuan. Harga 1 = kolom harga_jual (dasar), Harga 2–4 disimpan di harga_gol sebagai H2, H3, H4 (kolom lama, tanpa migrasi).
 * Nama dan penjualan yang memakainya diatur Owner (pengaturan harga_daftar). Yang kosong memakai Harga 1. */
CC.HARGA_BAWAAN = [['Umum', 'Umum'], ['Resep', 'Resep Dokter'], ['Grosir', 'Grosir'], ['Online', 'Pesanan Online']];
CC.hargaDaftar = function (v) {
  var a = CC._json(v, []), pakai = {};
  return CC.HARGA_BAWAAN.map(function (b, i) {
    var x = Array.isArray(a) && a[i] && typeof a[i] === 'object' ? a[i] : null, tipe = i === 0 ? 'Umum' : x ? String(x.tipe || '') : b[1];
    if (tipe && (CC.TIPE_JUAL.indexOf(tipe) < 0 || pakai[tipe])) tipe = ''; if (tipe) pakai[tipe] = 1;
    return { no: i + 1, nama: String((x && x.nama) || b[0]).trim().slice(0, 20) || b[0], tipe: tipe };
  });
};
CC.noHarga = function (daftar, tipe) { var h = (daftar || []).filter(function (x) { return x.tipe === tipe; })[0]; return h ? h.no : 1; };
// Tahap 7: Piutang (bon) hanya untuk Owner/Admin — bukan metode yang diatur di Pengaturan Pembayaran
CC.METODE_PIUTANG = 'piutang';
CC.METODE_SEMUA = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer Bank', kartu: 'Kartu Debit/Kredit', piutang: 'Piutang (bon)' };
CC.LOKASI = { etalase: 'Etalase', gudang: 'Gudang' };
CC.lokasiDari = function (v) { return v === 'gudang' ? 'gudang' : 'etalase'; };        // kosong (data lama) = etalase
CC.GOL_KHUSUS = ['Psikotropika', 'Narkotika', 'Prekursor', 'OOT'];
/* Arti tanda yang diberikan server pada transaksi (Tahap 3) — tampil di Riwayat (Tahap 4) */
CC.TANDA_LABEL = { stok_minus: 'Stok sistem kurang saat dijual', harga_beda: 'Harga berbeda dari master', resep_kurang: 'Data resep belum lengkap', diskon_beda: 'Diskon tidak sesuai daftar Owner',
  diskon_manual_kasir: 'Diskon manual oleh kasir', penyesuaian_beda: 'Pajak/biaya/pembulatan berbeda dari pengaturan', item_manual: 'Ada item manual (Custom)', satuan_beda: 'Satuan tidak dikenal',
  harga_khusus: 'Harga di bill diubah melebihi batas kasir', bill_ganda: 'Bill yang sama sudah dibayar di perangkat lain', produk_hilang: 'Produk sudah dihapus', produk_nonaktif: 'Produk nonaktif', total_beda: 'Total di perangkat ≠ hitungan server', metode_beda: 'Metode bayar tidak dikenal',
  metode_nonaktif: 'Metode bayar sedang nonaktif', bayar_kurang: 'Uang diterima kurang dari total', shift_lain: 'Masuk ke shift lain', tanpa_shift: 'Tanpa shift terbuka',
  setelah_tutup_shift: 'Masuk setelah shift ditutup', waktu_server: 'Jam perangkat tidak wajar (dipakai jam server)',
  ambil_gudang: 'Stok etalase kurang, diambil dari Gudang', piutang_kasir: 'Piutang dicatat bukan oleh Owner' };
CC.KAS_KATEGORI = {
  keluar: ['Kantong Obat & Etiket', 'Kebersihan', 'Konsumsi', 'Transport', 'Lain-lain', 'Setor ke Owner/Bank'],
  masuk: ['Tambah uang kembalian', 'Lain-lain']
};
CC.KAS_BUKAN_BIAYA = ['Setor ke Owner/Bank'];   // keluar dari laci tetapi bukan biaya operasional

CC._n = function (v) { var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };

/* Obat yang mewajibkan data resep: ditandai wajib resep, atau golongan khusus */
CC.perluResep = function (wajibResep, golongan) {
  return wajibResep === true || /^(true|1|ya)$/i.test(String(wajibResep)) || CC.GOL_KHUSUS.indexOf(String(golongan || '')) > -1;
};
CC.golKhusus = function (golongan) { return CC.GOL_KHUSUS.indexOf(String(golongan || '')) > -1; };

/* Nilai satu penyesuaian (diskon/pajak/biaya): persen dari dasar, atau nominal tetap */
CC.nilaiPenyesuaian = function (d, dasar) {
  var v = CC._n(d && d.nilai);
  return Math.round(d && d.jenis === 'persen' ? dasar * v / 100 : v);
};

CC.adaNilai_ = function (v) { return v !== undefined && v !== null && v !== ''; };
/* v1.8.0: batas perubahan harga di bill untuk kasir tanpa izin diskon. maks = persen dari harga normal (0 = tidak boleh). */
CC.hargaKhususSah = function (sub, normal, maks) { var b = Math.max(0, CC._n(maks)); return b > 0 && normal > 0 && sub >= Math.floor(normal * (100 - b) / 100) && sub <= Math.ceil(normal * (100 + b) / 100); };

/* ---------- Keranjang → rincian angka ----------
 * k = { baris:[{qty, harga, sub? (subtotal khusus), diskon:{jenis,nilai}|null}], diskon:{jenis,nilai,min_belanja}|null,
 *       pajak:[{id,nama,jenis,nilai}], biaya:[{id,nama,jenis,nilai,nominal?}], pembulatan:0|100|500|1000, pembulatanArah:'bawah'|'terdekat'|'atas' }
 * Urutan: subtotal → diskon item → diskon transaksi → DPP → pajak & biaya (dari DPP) → pembulatan. */
CC.hitungKeranjang = function (k) {
  k = k || {};
  var r = { baris: [], subtotal: 0, diskonItem: 0, diskonTrx: 0, diskon: 0, dpp: 0, pajak: [], pajakTotal: 0, biaya: [], biayaTotal: 0,
    sebelumBulat: 0, bulat: 0, total: 0, item: 0, diskonTidakBerlaku: false };
  (k.baris || []).forEach(function (b) {
    var qty = CC._n(b.qty), harga = Math.round(CC._n(b.harga)), sub = CC.adaNilai_(b.sub) ? Math.max(0, Math.round(CC._n(b.sub))) : Math.round(qty * harga), dsk = 0;      // v1.8.0: b.sub = subtotal khusus di bill ini
    if (b.diskon && sub > 0) dsk = Math.min(sub, Math.max(0, CC.nilaiPenyesuaian(b.diskon, sub)));
    r.baris.push({ sub: sub, dsk: dsk, net: sub - dsk });
    r.subtotal += sub; r.diskonItem += dsk; r.item += qty;
  });
  if (!r.baris.length || r.subtotal <= 0) return r;
  var dasar = r.subtotal - r.diskonItem;
  if (k.diskon) {
    var min = CC._n(k.diskon.min_belanja);
    if (!min || r.subtotal >= min) r.diskonTrx = Math.min(dasar, Math.max(0, CC.nilaiPenyesuaian(k.diskon, dasar)));
    else r.diskonTidakBerlaku = true;
  }
  r.diskon = r.diskonItem + r.diskonTrx;
  r.dpp = r.subtotal - r.diskon;
  (k.pajak || []).forEach(function (x) {
    var n = Math.max(0, CC.nilaiPenyesuaian(x, r.dpp));
    r.pajak.push({ id: x.id, nama: x.nama, jenis: x.jenis, nilai: CC._n(x.nilai), n: n }); r.pajakTotal += n;
  });
  (k.biaya || []).forEach(function (x) {
    var n = x.nominal !== undefined && x.nominal !== null && x.nominal !== '' ? Math.max(0, Math.round(CC._n(x.nominal))) : Math.max(0, CC.nilaiPenyesuaian(x, r.dpp));
    r.biaya.push({ id: x.id, nama: x.nama, jenis: x.jenis, nilai: CC._n(x.nilai), n: n }); r.biayaTotal += n;
  });
  r.sebelumBulat = r.dpp + r.pajakTotal + r.biayaTotal;
  var kel = CC._n(k.pembulatan), f = k.pembulatanArah === 'atas' ? Math.ceil : k.pembulatanArah === 'terdekat' ? Math.round : Math.floor;
  r.total = kel > 0 ? f(r.sebelumBulat / kel) * kel : r.sebelumBulat;
  r.bulat = r.total - r.sebelumBulat;
  return r;
};

/* ---------- Harga jual efektif (Tahap 7) ----------
 * harga: harga umum satuan · jenjang: [[min qty, harga]] (qty dalam satuan yang sama) · hargaGol: {golongan: harga khusus}
 * kat: golongan/kategori pelanggan · persen: {golongan: potongan %}. Dipakai harga TERMURAH dari: umum, jenjang, golongan.
 * Hasil: { harga, sumber: 'umum'|'grosir'|'golongan', ket } */
CC.jenjangValid = function (jenjang, harga) {
  var j = Array.isArray(jenjang) ? jenjang : CC._json(jenjang, []);
  return (j || []).map(function (x) { return [Math.floor(CC._n(x && x[0])), Math.round(CC._n(x && x[1]))]; })
    .filter(function (x) { return x[0] >= 2 && x[1] > 0 && (!harga || x[1] < harga); }).sort(function (a, b) { return a[0] - b[0]; });
};
CC._json = function (v, def) { if (v && typeof v === 'object') return v; try { var o = JSON.parse(String(v || '')); return o && typeof o === 'object' ? o : def; } catch (e) { return def; } };
/* no (v1.22.0): harga jual ke-2..4. Bila terisi dipakai apa adanya (boleh lebih mahal dari Harga 1, mis. resep); bila kosong kembali ke aturan Harga 1. */
CC.hargaJual = function (harga, jenjang, hargaGol, qty, kat, persen, no) {
  var hx = no >= 2 && no <= 4 ? Math.round(CC._n(CC._json(hargaGol, {})['H' + no])) : 0;
  if (hx > 0) return { harga: hx, sumber: 'tingkat', ket: 'Harga ' + no, no: +no };
  var dasar = Math.round(CC._n(harga)), q = CC._n(qty), o = { harga: dasar, sumber: 'umum', ket: '' };
  CC.jenjangValid(jenjang, dasar).forEach(function (x) { if (q >= x[0] && x[1] < o.harga) { o.harga = x[1]; o.sumber = 'grosir'; o.ket = 'Grosir ≥' + x[0]; } });
  if (kat && kat !== 'Umum') {
    var khusus = Math.round(CC._n(CC._json(hargaGol, {})[kat])), p = CC._n(CC._json(persen, {})[kat]), hg = 0;
    if (khusus > 0) hg = khusus; else if (p > 0 && p < 100) hg = Math.round(dasar * (100 - p) / 100);
    if (hg > 0 && hg < o.harga) { o.harga = hg; o.sumber = 'golongan'; o.ket = kat + (khusus > 0 ? '' : ' −' + p + '%'); }
  }
  return o;
};
/* Diskon bertingkat faktur PBF: nilai bersih = qty × harga × (1−D1)(1−D2)(1−D3) */
CC.faktorDiskon = function (d1, d2, d3) {
  return [d1, d2, d3].reduce(function (f, d) { var x = Math.min(100, Math.max(0, CC._n(d))); return f * (100 - x) / 100; }, 1);
};
CC.netBaris = function (qty, harga, d1, d2, d3) { return Math.round(CC._n(qty) * CC._n(harga) * CC.faktorDiskon(d1, d2, d3)); };

/* ---------- FEFO per lokasi (Tahap 7): Etalase dulu, kekurangan diambil dari Gudang ----------
 * batches: [{id, ed, sisa, lokasi}] → { alok:[{id,q}], kurang, gudang: qty yang diambil dari Gudang } */
CC.alokasiLokasi = function (batches, qty, hari) {
  var et = (batches || []).filter(function (b) { return CC.lokasiDari(b.lokasi) === 'etalase'; }), gd = (batches || []).filter(function (b) { return CC.lokasiDari(b.lokasi) === 'gudang'; });
  var a = CC.alokasiFEFO(et, qty, hari), g = { alok: [], kurang: a.kurang };
  if (a.kurang > 0 && gd.length) g = CC.alokasiFEFO(gd, a.kurang, hari);
  var dariGudang = g.alok.reduce(function (s, x) { return s + x.q; }, 0);
  return { alok: a.alok.concat(g.alok), kurang: g.kurang, gudang: dariGudang };
};

/* ---------- FEFO: ambil dari batch dengan kedaluwarsa paling dekat ----------
 * batches: [{id, ed:'YYYY-MM-DD'|'', sisa}] · hari: 'YYYY-MM-DD'
 * Batch yang ED-nya sudah lewat (ED < hari ini) terkunci dan tidak dipakai.
 * Hasil: { alok:[{id, q}], kurang } — kurang > 0 berarti stok sistem tidak cukup. */
CC.alokasiFEFO = function (batches, qty, hari) {
  var urut = (batches || []).filter(function (b) { var ed = String(b.ed || '').slice(0, 10); return CC._n(b.sisa) > 0 && (!ed || ed >= hari); })
    .sort(function (a, b) { var x = String(a.ed || '9999').slice(0, 10), y = String(b.ed || '9999').slice(0, 10); return x < y ? -1 : x > y ? 1 : 0; });
  var sisa = Math.max(0, Math.round(CC._n(qty))), alok = [];
  urut.forEach(function (b) { if (sisa <= 0) return; var q = Math.min(sisa, CC._n(b.sisa)); alok.push({ id: b.id, q: q }); sisa -= q; });
  return { alok: alok, kurang: sisa };
};

/* ---------- Data resep wajib ----------
 * perluBaris: array boolean (baris mana yang wajib resep). Kembali: { field: pesan } kosong = lengkap. */
CC.cekResep = function (perluBaris, resep, baris) {
  var f = {};
  if (!(perluBaris || []).some(Boolean)) return f;
  resep = resep || {};
  [['pasien', 'Nama pasien'], ['alamat', 'Alamat pasien'], ['hp', 'No. HP pasien'], ['dokter', 'Nama dokter']].forEach(function (x) {
    if (!String(resep[x[0]] || '').trim()) f[x[0]] = x[1] + ' wajib diisi.';
  });
  if (resep.hp && !/^[0-9+\-\s().]{8,20}$/.test(String(resep.hp).trim())) f.hp = 'Nomor HP tidak valid.';
  (perluBaris || []).forEach(function (p, i) {
    if (p && !String(((baris || [])[i] || {}).aturan || '').trim()) f['aturan_' + i] = 'Aturan pakai wajib diisi.';
  });
  return f;
};

/* Tanda pembayaran: tunai harus ≥ total; non-tunai = total */
CC.cekBayar = function (metode, bayar, total) {
  if (metode === CC.METODE_PIUTANG) return '';
  if (!CC.METODE[metode]) return 'Pilih metode pembayaran.';
  if (metode === 'tunai' && CC._n(bayar) < total) return 'Uang diterima kurang dari total.';
  return '';
};
