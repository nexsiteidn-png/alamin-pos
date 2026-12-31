/* =====================================================================
 * ALAMIN POS — Riwayat Transaksi, Void & Retur Penjualan (BERSAMA)  · Tahap 4
 *  - Riwayat dibaca per tanggal lewat pola nomor struk (INV-YYYYMMDD-…), tanpa memuat
 *    seluruh tab Transaksi. Kasir: hari ini + cari nomor struk. Owner: rentang ≤ 31 hari.
 *  - Void (batal): stok kembali ke batch asal, rekap & angka shift dikoreksi.
 *    Kasir hanya untuk transaksi di shift yang MASIH BUKA (wajib alasan); Owner kapan saja.
 *  - Retur penjualan: per baris struk, nilai = harga dibayar (setelah diskon, termasuk pajak;
 *    biaya racik/ongkir tidak dikembalikan). Barang layak jual kembali ke batch asal.
 *    Kasir boleh untuk struk ≤ retur_hari_kasir hari (bawaan 7). Uang tunai keluar dari laci.
 *  - Void & retur wajib online (butuh data transaksi terbaru di server).
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.cariTrx_ = function (id, no) {
  var db = CC.env.db;
  return (id ? db.cari('Transaksi', 'id', id, 1)[0] : null) || (no ? db.cari('Transaksi', 'no_struk', String(no).trim().toUpperCase(), 1)[0] : null) || null;
};
CC.alokasi_ = function (d) {     // Detail.batch_alokasi → [[batchId|'-', qtyDasar]]
  var a = CC.json(d.batch_alokasi, null);
  return Array.isArray(a) ? a.filter(function (x) { return Array.isArray(x) && CC.angka(x[1]) > 0; }).map(function (x) { return [String(x[0]), CC.angka(x[1])]; }) : [];
};
CC.returTrx_ = function (trxId) {
  return CC.env.db.all('Retur').filter(function (r) { return r.jenis === 'penjualan' && r.transaksi_id === trxId; });
};
CC.batasReturKasir_ = function () { var n = parseInt(CC.setelan().retur_hari_kasir, 10); return isNaN(n) || n < 0 ? 7 : Math.min(n, 365); };
CC.umurTrx_ = function (t) { return CC.selisihHari(String(t.waktu).slice(0, 10), CC.tglStr()); };

/* Faktor harga dibayar per baris: (DPP + pajak) / Σ(subtotal − diskon item). Biaya & pembulatan tidak ikut. */
CC.faktorRetur_ = function (t, det) {
  var dasar = det.reduce(function (s, d) { return s + CC.angka(d.subtotal) - CC.angka(d.diskon); }, 0);
  return dasar > 0 ? (CC.angka(t.subtotal) - CC.angka(t.diskon) + CC.angka(t.pajak)) / dasar : 1;
};

/* Hak void/retur untuk pengguna ini → { void: true|'alasan', retur: true|'alasan' } */
CC.hakTrx_ = function (ctx, t, adaRetur) {
  var owner = ctx.user.peran === 'owner', sh = t.shift_id ? CC.env.db.get('Shift', t.shift_id) : null, o = {};
  if (t.status === 'void') o.void = o.retur = 'Transaksi ini sudah dibatalkan.';
  else if (t.metode === CC.METODE_PIUTANG && !owner) o.void = o.retur = 'Struk piutang hanya bisa dibatalkan atau diretur Owner.';
  else {
    o.void = adaRetur ? 'Sudah ada retur untuk struk ini, jadi tidak bisa dibatalkan seluruhnya.'
      : owner || (sh && sh.status === 'buka' && (sh.kasir_id === ctx.user.id || t.kasir_id === ctx.user.id)) ? true
      : sh && sh.status === 'buka' ? 'Transaksi ini milik kasir lain (' + CC.petaNama_()(t) + '). Minta kasir itu atau Owner yang membatalkan.' : 'Shift transaksi ini sudah ditutup. Hanya Owner yang bisa membatalkannya.';
    var batas = CC.batasReturKasir_();
    o.retur = owner || CC.umurTrx_(t) <= batas ? true : 'Struk lebih dari ' + batas + ' hari. Retur hanya bisa diproses Owner.';
  }
  return o;
};

/* Struk untuk dicetak ulang (format Struk.penjualan di peramban) */
CC.strukDari_ = function (t, det, resep) {
  var rc = CC.json(t.rincian, {}) || {}, diskonTrx = rc.dt ? CC.angka(rc.dt[1]) : 0;
  return {
    no: t.no_struk, waktu: t.waktu, kasir: CC.petaNama_()(t), pelanggan: t.pelanggan_nama, tipe: t.tipe, metode: t.metode,
    bayar: CC.angka(t.bayar), kembali: CC.angka(t.kembali), ref: t.ref_bayar || '', catatan: t.catatan || '', diskonNama: rc.dt ? rc.dt[0] : '',
    baris: det.map(function (d) { return { nama: d.nama, satuan: d.satuan, qty: CC.angka(d.qty), harga: CC.angka(d.harga), sub: CC.angka(d.subtotal), dsk: CC.angka(d.diskon), aturan: d.aturan_pakai || '' }; }),
    h: { item: CC.angka(t.item), subtotal: CC.angka(t.subtotal), diskonItem: CC.angka(rc.di) || Math.max(0, CC.angka(t.diskon) - diskonTrx), diskonTrx: diskonTrx,
      pajak: (rc.pj || []).map(function (x) { return { nama: x[0], n: CC.angka(x[1]) }; }), biaya: (rc.by || []).map(function (x) { return { nama: x[0], n: CC.angka(x[1]) }; }),
      bulat: CC.angka(rc.bl), total: CC.angka(t.total) },
    resep: resep ? { pasien: resep.pasien, dokter: resep.dokter } : null, salinan: true
  };
};

/* ---------- Riwayat (daftar) ---------- */
CC.daftar('riwayat.list', {
  roles: ['owner', 'kasir'],
  fn: function (ctx, p) {
    var owner = ctx.user.peran === 'owner', hari = CC.tglStr(), dari, sampai;
    if (owner) { var R = CC.rentang(p.dari || hari, p.sampai || hari); dari = R.dari; sampai = R.sampai; if (R.hari > 31) throw CC.galat('VALIDATION', 'Rentang riwayat maksimal 31 hari. Untuk periode lebih panjang gunakan menu Laporan.'); }
    else { dari = sampai = hari; }
    var tgl = [], d = dari; while (d <= sampai) { tgl.push(d.replace(/-/g, '')); d = CC.tambahHari(d, 1); }
    var rows = CC.env.db.cariPola('Transaksi', 'no_struk', '^INV-(' + tgl.join('|') + ')-', 3000)
      .filter(function (t) { var w = String(t.waktu).slice(0, 10); return w >= CC.tambahHari(dari, -1) && w <= CC.tambahHari(sampai, 1); });
    var retur = {};
    CC.env.db.all('Retur').forEach(function (r) { if (r.jenis === 'penjualan' && r.transaksi_id) retur[r.transaksi_id] = (retur[r.transaksi_id] || 0) + CC.angka(r.nilai); });
    rows.sort(function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)) || String(b.no_struk).localeCompare(String(a.no_struk)); });
    var ring = { n: 0, total: 0, void_n: 0, void_nilai: 0, retur: 0, bertanda: 0, belumDiperiksa: 0 }, kasir = {}, nm = CC.petaNama_();
    var baris = rows.map(function (t) {
      var tot = CC.angka(t.total), rt = Math.round(retur[t.id] || 0);
      if (t.status === 'void') { ring.void_n++; ring.void_nilai += tot; } else { ring.n++; ring.total += tot; }
      ring.retur += rt; if (t.tandai) { ring.bertanda++; if (!t.diperiksa) ring.belumDiperiksa++; }
      var kn = nm(t); kasir[kn] = 1;
      // [id, no, waktu, kasir, tipe, pelanggan, metode, total, status, tandai, retur, diperiksa, item]
      return [t.id, t.no_struk, t.waktu, kn, t.tipe, t.pelanggan_nama || '', t.metode, tot, t.status, t.tandai || '', rt, t.diperiksa ? 1 : 0, CC.angka(t.item)];
    });
    return { dari: dari, sampai: sampai, baris: baris, ringkas: ring, kasir: Object.keys(kasir).sort(), batasRetur: CC.batasReturKasir_() };
  }
});

/* ---------- Detail satu transaksi (cari dengan id atau nomor struk) ---------- */
CC.daftar('riwayat.detail', {
  roles: ['owner', 'kasir'],
  fn: function (ctx, p) {
    var owner = ctx.user.peran === 'owner', t = CC.cariTrx_(p.id, p.no);
    if (!t) {
      var mm = String(p.no || '').toUpperCase().match(/^INV-(\d{4})(\d{2})(\d{2})-/), batas = CC.env.arsip ? CC.env.arsip.batas() : '';
      if (mm && batas && mm[1] + '-' + mm[2] + '-' + mm[3] < batas) throw CC.galat('NOT_FOUND', 'Struk ' + String(p.no).toUpperCase() + ' sudah dipindah ke arsip (transaksi lebih dari 12 bulan). Lihat lewat Laporan › Daftar Transaksi atau spreadsheet "Arsip ' + mm[1] + '" di Google Drive.');
      throw CC.galat('NOT_FOUND', p.no ? 'Struk ' + String(p.no).toUpperCase() + ' tidak ditemukan.' : 'Transaksi tidak ditemukan.');
    }
    if (!owner && CC.umurTrx_(t) > Math.max(CC.batasReturKasir_(), 1)) throw CC.galat('FORBIDDEN', 'Struk ini lebih dari ' + CC.batasReturKasir_() + ' hari. Minta Owner untuk membukanya.');
    var db = CC.env.db, det = db.cari('Detail_Transaksi', 'transaksi_id', t.id, 200).sort(function (a, b) { return String(a.id).localeCompare(String(b.id), undefined, { numeric: true }); });
    var resep = db.cari('Resep', 'transaksi_id', t.id, 1)[0] || null, retur = CC.returTrx_(t.id), B = CC.peta(db.all('Batch'));
    var sudah = {}; retur.forEach(function (r) { sudah[r.produk_id] = (sudah[r.produk_id] || 0) + CC.angka(r.qty); });
    var dipakai = {};   // qty dasar yang sudah diretur, dibagi berurutan ke baris dengan produk sama
    var baris = det.map(function (d) {
      var isi = CC.angka(d.isi) || 1, qd = CC.angka(d.qty) * isi, siap = Math.min(qd, Math.max(0, (sudah[d.produk_id] || 0) - (dipakai[d.produk_id] || 0)));
      dipakai[d.produk_id] = (dipakai[d.produk_id] || 0) + siap;
      var o = { id: d.id, produk_id: d.produk_id, nama: d.nama, satuan: d.satuan, isi: isi, qty: CC.angka(d.qty), harga: CC.angka(d.harga), diskon: CC.angka(d.diskon),
        subtotal: CC.angka(d.subtotal), golongan: d.golongan || '', aturan: d.aturan_pakai || '', catatan: d.catatan || '', retur: Math.floor(siap / isi * 100) / 100,
        batch: CC.alokasi_(d).map(function (a) { var b = B[a[0]]; return b ? [b.no_batch, String(b.ed || '').slice(0, 10), a[1]] : ['(stok kurang)', '', a[1]]; }) };
      if (owner) o.hpp = CC.angka(d.hpp);
      return o;
    });
    var hak = CC.hakTrx_(ctx, t, retur.length > 0), sh = t.shift_id ? db.get('Shift', t.shift_id) : null;
    var kode = {}; retur.forEach(function (r) {
      var k = kode[r.kode] = kode[r.kode] || { kode: r.kode, tanggal: r.tanggal, pencatat: r.pencatat, alasan: r.alasan, metode: r.metode, nilai: 0, baris: [] };
      k.nilai += CC.angka(r.nilai); k.baris.push([r.produk_nama || r.produk_id, CC.angka(r.qty_satuan) || CC.angka(r.qty), r.satuan || '', CC.bool(r.layak_jual)]);
    });
    var o = {
      id: t.id, no: t.no_struk, waktu: t.waktu, kasir: CC.petaNama_()(t), tipe: t.tipe, pelanggan: t.pelanggan_nama || '', pelanggan_id: t.pelanggan_id || '', metode: t.metode,
      subtotal: CC.angka(t.subtotal), diskon: CC.angka(t.diskon), pajak: CC.angka(t.pajak), biaya: CC.angka(t.biaya), total: CC.angka(t.total), bayar: CC.angka(t.bayar), kembali: CC.angka(t.kembali),
      item: CC.angka(t.item), status: t.status, catatan: t.catatan || '', tandai: t.tandai ? String(t.tandai).split(',') : [], diperiksa: t.diperiksa || '',
      alasan_void: t.alasan_void || '', void_oleh: t.void_oleh || '', void_waktu: t.void_waktu || '', ref_bayar: t.ref_bayar || '', split_dari: t.split_dari || '', perangkat: t.perangkat || '',
      shift: sh ? { id: sh.id, kasir: CC.petaNama_()(sh), buka: sh.buka, status: sh.status } : null,
      baris: baris, faktor: CC.faktorRetur_(t, det), resep: resep ? { pasien: resep.pasien, alamat: resep.alamat, hp: resep.hp, dokter: resep.dokter, no_resep: resep.no_resep, khusus: CC.bool(resep.khusus) } : null,
      retur: Object.keys(kode).map(function (k) { kode[k].nilai = Math.round(kode[k].nilai); return kode[k]; }), returNilai: Math.round(retur.reduce(function (s, r) { return s + CC.angka(r.nilai); }, 0)),
      hak: hak, batasRetur: CC.batasReturKasir_(), struk: CC.strukDari_(t, det, resep)
    };
    var pt = t.metode === CC.METODE_PIUTANG && CC.piutangTrx_ ? CC.piutangTrx_(t.id) : null;    // v7
    if (pt) { o.piutang = CC.ringkasPiutang_(pt, CC.tglStr()); o.struk.piutang = { jatuh_tempo: o.piutang.jatuh_tempo, sisa: o.piutang.sisa }; }
    if (owner) o.hpp = CC.angka(t.hpp_total);
    return o;
  }
});

/* Kembalikan stok sejumlah qtyDasar ke batch: [[batchId|'-'|'', q]] */
CC.stokKembali_ = function (ctx, pr, bagian, jenis, ref, catatan, waktu) {
  var db = CC.env.db, total = 0;
  bagian.forEach(function (x) {
    var b = x[0] && x[0] !== '-' ? db.get('Batch', x[0]) : null;
    if (b) db.update('Batch', b.id, { sisa: CC.angka(b.sisa) + x[1] });
    total += x[1];
  });
  if (!pr || !total) return 0;
  var segar = db.get('Produk', pr.id) || pr, stokBaru = CC.angka(segar.stok) + total;
  db.update('Produk', pr.id, { stok: stokBaru, diubah: CC.waktuStr() });
  var bt = bagian.filter(function (x) { return x[0] && x[0] !== '-'; })[0];
  CC.logStok_(ctx, { waktu: waktu, produk_id: pr.id, batch_id: bt ? bt[0] : '', jenis: jenis, qty: total, saldo: stokBaru, referensi: ref, catatan: catatan });
  return total;
};
CC.patchKatalog_ = function (ctx, pids) {
  var ks = CC.katalogStok_(CC.peranKatalog_(ctx.user)), u = {}; pids.forEach(function (id) { u[id] = 1; });
  var o = { produk: {}, batch: ks.batch.filter(function (b) { return u[b[1]]; }), pids: pids, lokasi: {} };
  o.batch.forEach(function (b) { if (ks.lokasi[b[0]]) o.lokasi[b[0]] = 'g'; });
  pids.forEach(function (id) { o.produk[id] = ks.stok[id]; });
  return o;
};

/* ---------- Void (batal transaksi) ---------- */
CC.daftar('transaksi.void', {
  roles: ['owner', 'kasir'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, t = CC.cariTrx_(p.id);
    if (!t) throw CC.galat('NOT_FOUND', 'Transaksi tidak ditemukan.');
    if (t.status === 'void') return { id: t.id, status: 'void', ganda: true };
    var alasan = CC.teks(p.alasan, 200);
    if (alasan.length < 5) throw CC.galat('VALIDATION', 'Tulis alasan pembatalan (minimal 5 huruf).', { alasan: 'Wajib diisi.' });
    var hak = CC.hakTrx_(ctx, t, CC.returTrx_(t.id).length > 0);
    if (hak.void !== true) throw CC.galat(/Owner/.test(hak.void) ? 'FORBIDDEN' : 'VALIDATION', hak.void);
    // v7: penjualan piutang yang sudah dibayar sebagian tidak bisa dibatalkan seluruhnya
    var piut = t.metode === CC.METODE_PIUTANG && CC.piutangTrx_ ? CC.piutangTrx_(t.id) : null;
    if (piut && CC.angka(piut.dibayar) > 0) throw CC.galat('VALIDATION', 'Piutang struk ini sudah dibayar Rp ' + CC.angka(piut.dibayar).toLocaleString('id-ID') + '. Gunakan retur untuk barang yang dikembalikan, atau hapus pembayarannya dulu.');
    var waktu = CC.waktuStr(), det = db.cari('Detail_Transaksi', 'transaksi_id', t.id, 200), pids = {};
    // 1) stok kembali ke batch asal
    det.forEach(function (d) {
      var pr = d.produk_id ? db.get('Produk', d.produk_id) : null; if (!pr) return;
      var qd = CC.angka(d.qty) * (CC.angka(d.isi) || 1), al = CC.alokasi_(d);
      if (!al.length) al = [[CC.batchSegar_(pr.id), qd]];                       // data lama tanpa catatan batch
      CC.stokKembali_(ctx, pr, al, 'void', t.no_struk, 'Batal: ' + alasan, waktu);
      pids[pr.id] = 1;
    });
    // 2) transaksi ditandai void (diubah di tempat)
    db.ubahCari('Transaksi', 'id', t.id, { status: 'void', alasan_void: alasan, void_oleh: ctx.user.nama, void_waktu: waktu });
    // 3) rekap: kurangi penjualan, catat void
    CC.terapkanRekap_(CC.hitungRekap([t], det), -1);
    var tv = {}; Object.keys(t).forEach(function (k) { tv[k] = t[k]; }); tv.status = 'void';
    CC.terapkanRekap_(CC.hitungRekap([tv], []), 1);
    // 4) shift & laci
    var tot = CC.angka(t.total), met = CC.METODE_SEMUA[t.metode] ? t.metode : 'tunai', sh = t.shift_id ? db.get('Shift', t.shift_id) : null, laci = '';
    var nonTunai = ['qris', 'transfer', 'kartu'].indexOf(met) > -1;
    if (sh && sh.status === 'buka') {
      var rc = CC.json(sh.rincian, CC.RINCIAN_KOSONG());
      rc[met] = CC.angka(rc[met]) - tot; rc['n_' + met] = Math.max(0, CC.angka(rc['n_' + met]) - 1); rc.void_n = CC.angka(rc.void_n) + 1; rc.void = CC.angka(rc.void) + tot;
      db.update('Shift', sh.id, { rincian: JSON.stringify(rc), trx: Math.max(0, CC.angka(sh.trx) - 1), omzet: CC.angka(sh.omzet) - tot,
        tunai_sistem: CC.angka(sh.tunai_sistem) - (met === 'tunai' ? tot : 0), non_tunai: CC.angka(sh.non_tunai) - (nonTunai ? tot : 0) });
      laci = met === 'tunai' ? 'laci' : met === 'piutang' ? 'piutang' : 'nontunai';
    } else if (met === 'piutang') {
      laci = 'piutang';
    } else if (met === 'tunai' && p.kembali === 'laci') {
      var ak = CC.shiftLaci_(ctx, t);
      if (!ak) throw CC.galat('VALIDATION', 'Tidak ada shift terbuka untuk mengambil uang dari laci. Pilih "di luar laci" atau buka shift dulu.');
      var rc2 = CC.json(ak.rincian, CC.RINCIAN_KOSONG()); rc2.kembali = CC.angka(rc2.kembali) + tot; rc2.n_kembali = CC.angka(rc2.n_kembali) + 1;
      db.update('Shift', ak.id, { rincian: JSON.stringify(rc2), tunai_sistem: CC.angka(ak.tunai_sistem) - tot });
      laci = 'laci';
    } else {
      laci = 'luar';      // v7: uang dikembalikan di luar laci → keluar dari buku kas (Kas untuk tunai, Bank untuk non-tunai)
      if (CC.kasOtomatis_) CC.kasOtomatis_(ctx, met === 'tunai' ? 'kas' : 'bank', 'keluar', 'Pengembalian penjualan (batal)', tot, 'Batal ' + t.no_struk + ' · ' + alasan, t.no_struk, 'void');
    }
    if (piut) CC.env.db.update('Piutang', piut.id, { status: 'Batal', diubah: waktu, catatan: ('Batal: ' + alasan + (piut.catatan ? ' · ' + piut.catatan : '')).slice(0, 200) });
    // 5) pelanggan
    if (t.pelanggan_id) { var pl = db.get('Pelanggan', t.pelanggan_id); if (pl) db.update('Pelanggan', pl.id, { n_trx: Math.max(0, CC.angka(pl.n_trx) - 1), total_belanja: Math.max(0, CC.angka(pl.total_belanja) - tot) }); }
    if (CC.push_) CC.push_(ctx, { jenis: 'transaksi', kunci: 'void-' + t.id, judul: 'Transaksi dibatalkan ' + CC.rpTeks_(tot), isi: t.no_struk + ' · oleh ' + ctx.user.nama + ' · ' + alasan, url: '#/riwayat?id=' + t.id });
    CC.audit(ctx, 'transaksi.void', t.no_struk + ' Rp ' + tot + ' · ' + alasan + (laci === 'luar' ? ' · uang dikembalikan di luar laci' : ''));
    return { id: t.id, no: t.no_struk, status: 'void', total: tot, uang: laci, stok: CC.patchKatalog_(ctx, Object.keys(pids)) };
  }
});
/* Batch tujuan bila catatan alokasi tidak ada: batch dengan ED terjauh (paling segar) */
CC.batchSegar_ = function (pid) {
  var bs = CC.env.db.all('Batch').filter(function (b) { return b.produk_id === pid; })
    .sort(function (a, b) { return String(b.ed || '9999').localeCompare(String(a.ed || '9999')); });
  return bs[0] ? bs[0].id : '';
};

/* ---------- Retur penjualan ---------- */
CC.daftar('retur.jual', {
  roles: ['owner', 'kasir'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, cid = CC.teks(p.client_id, 60);
    if (cid) { var ada = db.all('Retur').filter(function (r) { return r.client_id === cid; }); if (ada.length) return { kode: ada[0].kode, nilai: Math.round(ada.reduce(function (s, r) { return s + CC.angka(r.nilai); }, 0)), ganda: true }; }
    var t = CC.cariTrx_(p.transaksi_id);
    if (!t) throw CC.galat('NOT_FOUND', 'Transaksi tidak ditemukan.');
    var hak = CC.hakTrx_(ctx, t, true);
    if (hak.retur !== true) throw CC.galat(/Owner/.test(hak.retur) ? 'FORBIDDEN' : 'VALIDATION', hak.retur);
    var alasan = CC.teks(p.alasan, 200);
    if (alasan.length < 3) throw CC.galat('VALIDATION', 'Tulis alasan retur.', { alasan: 'Wajib diisi.' });
    var det = db.cari('Detail_Transaksi', 'transaksi_id', t.id, 200), D = CC.peta(det), lama = CC.returTrx_(t.id), faktor = CC.faktorRetur_(t, det);
    // qty dasar yang sudah diretur per baris detail (catatan di kolom referensi baris: transaksi_id + produk)
    var sudahP = {}; lama.forEach(function (r) { sudahP[r.produk_id] = (sudahP[r.produk_id] || 0) + CC.angka(r.qty); });
    var sudahB = {}; lama.forEach(function (r) { var k = r.produk_id + '|' + r.batch_id; sudahB[k] = (sudahB[k] || 0) + CC.angka(r.qty); });
    var pilih = (p.baris || []).filter(function (b) { return CC.angka(b.qty) > 0; }).slice(0, 100);
    if (!pilih.length) throw CC.galat('VALIDATION', 'Pilih barang dan jumlah yang dikembalikan.');
    var metode = p.metode === 'laci' ? 'laci' : 'nontunai', shAk = null;
    // v7: struk piutang → nilai retur memotong sisa piutang dulu; uang hanya dikembalikan bila melebihi sisa piutang
    var piut = t.metode === CC.METODE_PIUTANG && CC.piutangTrx_ ? CC.piutangTrx_(t.id) : null, sisaPiut = piut && piut.status !== 'Batal' ? Math.max(0, CC.sisaPiutang_(piut)) : 0;
    var hari = CC.tglStr(), waktu = CC.waktuStr(), kode = 'RTJ-' + hari.replace(/-/g, '') + '-' + CC.env.uuid().replace(/-/g, '').slice(0, 4).toUpperCase();
    var rows = [], pids = {}, total = 0, galat = [], pakaiP = {};
    pilih.forEach(function (b) {
      var d = D[b.detail_id]; if (!d) { galat.push('Baris struk tidak dikenal.'); return; }
      var isi = CC.angka(d.isi) || 1, qtyS = Math.round(CC.angka(b.qty) * 100) / 100, qd = Math.round(qtyS * isi);
      // sisa yang boleh diretur untuk baris ini (produk sama di beberapa baris: dibagi berurutan)
      var dasarBaris = CC.angka(d.qty) * isi, sudah = Math.max(0, (sudahP[d.produk_id] || 0) - (pakaiP[d.produk_id] || 0));
      var sudahBaris = Math.min(dasarBaris, sudah); pakaiP[d.produk_id] = (pakaiP[d.produk_id] || 0) + sudahBaris + qd;
      if (qd < 1 || qd > dasarBaris - sudahBaris) { galat.push(d.nama + ': jumlah retur melebihi yang dibeli (sisa ' + Math.floor((dasarBaris - sudahBaris) / isi * 100) / 100 + ' ' + d.satuan + ').'); return; }
      var perDasar = (CC.angka(d.subtotal) - CC.angka(d.diskon)) / dasarBaris * faktor, nilai = Math.round(perDasar * qd), hppDasar = dasarBaris ? CC.angka(d.hpp) / dasarBaris : 0;
      var layak = b.layak !== false && b.layak !== 'false', pr = d.produk_id ? db.get('Produk', d.produk_id) : null;
      // bagi ke batch asal (urutan alokasi saat dijual), dikurangi yang sudah diretur ke batch itu
      var sisa = qd, bagian = [];
      CC.alokasi_(d).forEach(function (a) {
        if (sisa <= 0) return; var k = d.produk_id + '|' + (a[0] === '-' ? '' : a[0]), boleh = Math.max(0, a[1] - (sudahB[k] || 0)), q = Math.min(sisa, boleh);
        if (q > 0) { bagian.push([a[0] === '-' ? '' : a[0], q]); sudahB[k] = (sudahB[k] || 0) + q; sisa -= q; }
      });
      if (sisa > 0) bagian.push([pr ? CC.batchSegar_(pr.id) : '', sisa]);
      bagian.forEach(function (x, i) {
        var n = i === bagian.length - 1 ? nilai - rows.filter(function (r) { return r._d === d.id; }).reduce(function (s, r) { return s + r.nilai; }, 0) : Math.round(nilai * x[1] / qd);
        rows.push({ _d: d.id, id: CC.uid_('rt-'), jenis: 'penjualan', referensi: t.no_struk, tanggal: waktu, produk_id: d.produk_id, batch_id: x[0], qty: x[1], alasan: alasan, nilai: n,
          layak_jual: layak, pencatat: ctx.user.nama, kode: kode, transaksi_id: t.id, supplier_id: '', faktur_id: '', produk_nama: d.nama, satuan: d.satuan,
          qty_satuan: Math.round(x[1] / isi * 100) / 100, hpp: Math.round(hppDasar * x[1]), metode: metode, shift_id: shAk ? shAk.id : '', client_id: cid });
      });
      if (layak && pr) { CC.stokKembali_(ctx, pr, bagian, 'retur_jual', kode, qtyS + ' ' + d.satuan + ' dari ' + t.no_struk + ' · ' + alasan, waktu); pids[pr.id] = 1; }
      total += nilai;
    });
    if (galat.length) throw CC.galat('VALIDATION', galat[0], { baris: galat.join('\n') });
    var potong = Math.min(total, sisaPiut), uang = total - potong;
    if (uang > 0 && metode === 'laci') { shAk = CC.shiftLaci_(ctx, t); if (!shAk) throw CC.galat('VALIDATION', 'Belum ada shift terbuka milik Anda. Buka shift dulu agar uang pengembalian tercatat keluar dari laci.'); }
    rows.forEach(function (r) { delete r._d; r.metode = uang > 0 ? metode : 'piutang'; r.shift_id = shAk ? shAk.id : ''; });
    db.insert('Retur', rows);
    if (piut && potong > 0) { var rtB = CC.angka(piut.retur) + potong, pb = { retur: rtB, diubah: waktu }; pb.status = CC.statusPiutang_({ total: piut.total, dibayar: piut.dibayar, retur: rtB, status: piut.status }); db.update('Piutang', piut.id, pb); }
    if (uang > 0 && metode === 'nontunai' && CC.kasOtomatis_) CC.kasOtomatis_(ctx, 'bank', 'keluar', 'Pengembalian penjualan (retur)', uang, kode + ' · ' + t.no_struk + ' · ' + alasan, kode, 'retur');
    CC.terapkanRekap_(CC.hitungRekap([], [], rows), 1);
    if (shAk && uang > 0) {
      var rc = CC.json(shAk.rincian, CC.RINCIAN_KOSONG()); rc.kembali = CC.angka(rc.kembali) + uang; rc.n_kembali = CC.angka(rc.n_kembali) + 1;
      db.update('Shift', shAk.id, { rincian: JSON.stringify(rc), tunai_sistem: CC.angka(shAk.tunai_sistem) - uang });
    }
    if (t.pelanggan_id) { var pl = db.get('Pelanggan', t.pelanggan_id); if (pl) db.update('Pelanggan', pl.id, { total_belanja: Math.max(0, CC.angka(pl.total_belanja) - total) }); }
    if (CC.push_) CC.push_(ctx, { jenis: 'transaksi', kunci: 'retur-' + kode, judul: 'Retur penjualan ' + CC.rpTeks_(total), isi: t.no_struk + ' · oleh ' + ctx.user.nama + ' · ' + alasan, url: '#/riwayat?id=' + t.id });
    CC.audit(ctx, 'retur.jual', kode + ' ' + t.no_struk + ' Rp ' + total + (potong ? ' (potong piutang Rp ' + potong + ')' : '') + ' · ' + alasan);
    return { kode: kode, no: t.no_struk, nilai: total, metode: uang > 0 ? metode : 'piutang', potongPiutang: potong, uang: uang, tanggal: waktu, pencatat: ctx.user.nama,
      baris: rows.map(function (r) { return [r.produk_nama, r.qty_satuan, r.satuan, r.nilai, r.layak_jual]; }), stok: CC.patchKatalog_(ctx, Object.keys(pids)) };
  }
});

/* ---------- Owner: tandai transaksi bertanda sudah diperiksa ---------- */
CC.daftar('transaksi.periksa', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var t = CC.cariTrx_(p.id); if (!t) throw CC.galat('NOT_FOUND', 'Transaksi tidak ditemukan.');
    var nilai = p.batal ? '' : CC.waktuStr() + ' · ' + ctx.user.nama + (CC.teks(p.catatan) ? ' · ' + CC.teks(p.catatan, 150) : '');
    CC.env.db.ubahCari('Transaksi', 'id', t.id, { diperiksa: nilai });
    return { id: t.id, diperiksa: nilai };
  }
});
