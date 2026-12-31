/* =====================================================================
 * ALAMIN POS — Supplier (PBF), Faktur Pembelian, Pembayaran & Retur Pembelian (BERSAMA) · Tahap 4
 *  - Faktur dibuat bersamaan dengan penerimaan barang (stok.masuk + faktur): stok per batch,
 *    HPP sudah termasuk diskon & PPN faktur (dibagi rata).
 *  - Pembayaran faktur boleh dicicil. Pembayaran ke PBF TIDAK masuk Pengeluaran operasional,
 *    karena modal obat sudah dihitung lewat HPP saat obat terjual.
 *  - Retur pembelian: stok batch berkurang, nilai = jumlah × HPP batch, mengurangi sisa tagihan faktur.
 *  - Semua fitur di berkas ini hanya untuk Owner (PRD: supplier, faktur, retur pembelian).
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.METODE_BAYAR_PBF = ['Transfer', 'Tunai', 'Giro', 'Lainnya'];
CC.ALASAN_RETUR_BELI = ['Kedaluwarsa / ED dekat', 'Rusak / cacat', 'Salah kirim', 'Kelebihan kirim', 'Ditarik produsen', 'Lainnya'];

CC.sisaFaktur_ = function (f) { return Math.round(CC.angka(f.total) - CC.angka(f.retur) - CC.angka(f.dibayar)); };
CC.statusFaktur_ = function (f) {
  var sisa = CC.sisaFaktur_(f);
  return sisa <= 0 ? 'Lunas' : CC.angka(f.dibayar) > 0 || CC.angka(f.retur) > 0 ? 'Sebagian' : 'Belum Lunas';
};
CC.ringkasFaktur_ = function (f, S, hari) {
  var sisa = CC.sisaFaktur_(f), jt = String(f.jatuh_tempo || '').slice(0, 10), hariLagi = jt ? CC.selisihHari(hari, jt) : null;
  return { id: f.id, no: f.no_faktur, supplier_id: f.supplier_id, supplier: (S[f.supplier_id] || {}).nama || '-', tanggal: String(f.tanggal).slice(0, 10), jatuh_tempo: jt,
    total: CC.angka(f.total), dibayar: CC.angka(f.dibayar), retur: CC.angka(f.retur), sisa: Math.max(0, sisa), lebih: sisa < 0 ? -sisa : 0, status: CC.statusFaktur_(f),
    hari: hariLagi, level: sisa <= 0 ? 'lunas' : hariLagi === null ? 'biasa' : hariLagi < 0 ? 'lewat' : hariLagi <= 7 ? 'dekat' : 'biasa',
    item: (CC.json(f.rincian, []) || []).length };
};
/* Ringkasan hutang (dipakai dashboard, lencana menu, halaman Supplier) */
CC.hutang_ = function () {
  var hari = CC.tglStr(), S = CC.peta(CC.env.db.all('Supplier')), o = { total: 0, n: 0, dekat: { n: 0, nilai: 0 }, lewat: { n: 0, nilai: 0 }, daftar: [] };
  CC.env.db.all('Faktur_Pembelian').forEach(function (f) {
    var r = CC.ringkasFaktur_(f, S, hari); if (r.sisa <= 0) return;
    o.total += r.sisa; o.n++;
    if (r.level === 'lewat') { o.lewat.n++; o.lewat.nilai += r.sisa; o.daftar.push(r); }
    else if (r.level === 'dekat') { o.dekat.n++; o.dekat.nilai += r.sisa; o.daftar.push(r); }
  });
  o.daftar.sort(function (a, b) { return a.hari - b.hari; }); o.daftar = o.daftar.slice(0, 6);
  return o;
};

/* ---------- Supplier ---------- */
CC.daftar('supplier.list', {
  roles: ['owner'],
  fn: function () {
    var hari = CC.tglStr(), S = CC.peta(CC.env.db.all('Supplier')), per = {};
    CC.env.db.all('Faktur_Pembelian').forEach(function (f) {
      var r = CC.ringkasFaktur_(f, S, hari), x = per[f.supplier_id] = per[f.supplier_id] || { n: 0, hutang: 0, lewat: 0, terakhir: '' };
      x.n++; x.hutang += r.sisa; if (r.level === 'lewat') x.lewat++; if (r.tanggal > x.terakhir) x.terakhir = r.tanggal;
    });
    return {
      supplier: CC.env.db.all('Supplier').map(function (s) {
        var x = per[s.id] || { n: 0, hutang: 0, lewat: 0, terakhir: '' };
        return { id: s.id, kode: String(s.kode || ''), nama: s.nama, alamat: s.alamat || '', hp: String(s.hp || ''), email: s.email || '', npwp: String(s.npwp || ''),
          tempo: CC.angka(s.tempo_hari), catatan: s.catatan || '', aktif: CC.bool(s.aktif), faktur: x.n, hutang: x.hutang, lewat: x.lewat, terakhir: x.terakhir };
      }).sort(function (a, b) { return (b.aktif - a.aktif) || a.nama.localeCompare(b.nama); }),
      hutang: CC.hutang_()
    };
  }
});
CC.daftar('supplier.simpan', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, nama = CC.teks(p.nama, 100), f = {}, semua = db.all('Supplier'), ada = p.id ? db.get('Supplier', p.id) : null;
    if (p.id && !ada) throw CC.galat('NOT_FOUND', 'Supplier tidak ditemukan.');
    if (!nama) f.nama = 'Nama supplier wajib diisi.';
    else if (semua.some(function (s) { return s.id !== p.id && String(s.nama).trim().toLowerCase() === nama.toLowerCase(); })) f.nama = 'Nama ini sudah dipakai supplier lain.';
    var tempo = Math.round(CC.angka(p.tempo)); if (tempo < 0 || tempo > 365) f.tempo = 'Tempo 0–365 hari.';
    var email = CC.teks(p.email, 120); if (email && !CC.emailValid(email)) f.email = 'Format email tidak valid.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
    var row = { nama: nama, alamat: CC.teks(p.alamat, 200), hp: CC.teks(p.hp, 30), email: email, npwp: CC.teks(p.npwp, 30), tempo_hari: tempo, catatan: CC.teks(p.catatan, 200),
      aktif: p.aktif === undefined ? true : CC.bool(p.aktif) };
    if (ada) { db.update('Supplier', ada.id, row); CC.audit(ctx, 'supplier.ubah', nama); return { id: ada.id }; }
    row.id = CC.uid_('s-', 8); row.kode = 'PBF-' + CC.pad(semua.length + 1, 3);
    db.insert('Supplier', [row]); CC.audit(ctx, 'supplier.tambah', nama);
    return { id: row.id };
  }
});
CC.daftar('supplier.hapus', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, s = db.get('Supplier', p.id); if (!s) throw CC.galat('NOT_FOUND', 'Supplier tidak ditemukan.');
    var dipakai = db.all('Faktur_Pembelian').some(function (f) { return f.supplier_id === s.id; }) || db.all('Batch').some(function (b) { return b.supplier_id === s.id; }) || db.all('Produk').some(function (x) { return x.pbf_id === s.id; });
    if (dipakai) { db.update('Supplier', s.id, { aktif: false }); CC.audit(ctx, 'supplier.nonaktif', s.nama); return { id: s.id, nonaktif: true }; }
    db.hapusJika('Supplier', function (r) { return r.id === s.id; }); CC.audit(ctx, 'supplier.hapus', s.nama);
    return { id: s.id, dihapus: true };
  }
});

/* ---------- Faktur ---------- */
CC.daftar('faktur.list', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var hari = CC.tglStr(), S = CC.peta(CC.env.db.all('Supplier')), st = p.status || 'belum';
    var rows = CC.env.db.all('Faktur_Pembelian').map(function (f) { return CC.ringkasFaktur_(f, S, hari); }).filter(function (r) {
      if (p.supplier_id && r.supplier_id !== p.supplier_id) return false;
      if (st === 'belum') return r.sisa > 0;
      if (st === 'lunas') return r.sisa <= 0;
      if (st === 'tempo') return r.level === 'lewat' || r.level === 'dekat';
      return true;
    });
    rows.sort(function (a, b) { return st === 'belum' || st === 'tempo' ? String(a.jatuh_tempo).localeCompare(String(b.jatuh_tempo)) : String(b.tanggal).localeCompare(String(a.tanggal)); });
    return { faktur: rows.slice(0, 500), hutang: CC.hutang_(), metode: CC.METODE_BAYAR_PBF };
  }
});
CC.daftar('faktur.detail', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var db = CC.env.db, f = db.get('Faktur_Pembelian', p.id); if (!f) throw CC.galat('NOT_FOUND', 'Faktur tidak ditemukan.');
    var S = CC.peta(db.all('Supplier')), B = CC.peta(db.all('Batch')), r = CC.ringkasFaktur_(f, S, CC.tglStr());
    r.subtotal = CC.angka(f.subtotal); r.diskon = CC.angka(f.diskon); r.ppn = CC.angka(f.ppn); r.catatan = f.catatan || ''; r.dibuat_oleh = f.dibuat_oleh || ''; r.ref_stok = f.ref_stok || '';
    r.faktor = r.subtotal > 0 ? (r.subtotal - r.diskon + r.ppn) / r.subtotal : 1;
    r.barang = (CC.json(f.rincian, []) || []).map(function (x) {
      var b = B[x[7]]; return { produk_id: x[0], nama: x[1], satuan: x[2], qty: CC.angka(x[3]), harga: CC.angka(x[4]), batch: x[5], ed: x[6], batch_id: x[7], sisa: b ? CC.angka(b.sisa) : 0,
        d: [CC.angka(x[8]), CC.angka(x[9]), CC.angka(x[10])] };     // v7: diskon bertingkat D1–D3 (%)
    });
    if (!r.barang.length) r.barang = db.all('Batch').filter(function (b) { return b.faktur_id === f.id; }).map(function (b) {   // faktur lama tanpa rincian
      var pr = db.get('Produk', b.produk_id) || {}; return { produk_id: b.produk_id, nama: pr.nama || b.produk_id, satuan: pr.satuan_dasar || '', qty: CC.angka(b.jumlah_awal), harga: CC.angka(b.hpp), batch: b.no_batch, ed: String(b.ed || '').slice(0, 10), batch_id: b.id, sisa: CC.angka(b.sisa) };
    });
    r.bayar = db.all('Bayar_Faktur').filter(function (x) { return x.faktur_id === f.id; }).sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); })
      .map(function (x) { return { id: x.id, tanggal: String(x.tanggal).slice(0, 10), nominal: CC.angka(x.nominal), metode: x.metode, catatan: x.catatan || '', pencatat: x.pencatat }; });
    r.returList = db.all('Retur').filter(function (x) { return x.jenis === 'pembelian' && x.faktur_id === f.id; })
      .map(function (x) { return { kode: x.kode, tanggal: String(x.tanggal).slice(0, 10), nama: x.produk_nama, qty: CC.angka(x.qty_satuan) || CC.angka(x.qty), satuan: x.satuan, nilai: CC.angka(x.nilai), alasan: x.alasan }; });
    r.supplierInfo = S[f.supplier_id] ? { nama: S[f.supplier_id].nama, hp: String(S[f.supplier_id].hp || ''), tempo: CC.angka(S[f.supplier_id].tempo_hari) } : null;
    try { r.foto = f.foto ? JSON.parse(f.foto) : []; } catch (e) { r.foto = []; }       // 1.3.1: arsip foto faktur di Drive
    r.sumber = f.sumber || 'manual';
    return r;
  }
});
CC.daftar('faktur.ubah', {      // hanya kepala faktur; barang diterima tidak diubah (koreksi lewat retur/opname)
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, f = db.get('Faktur_Pembelian', p.id); if (!f) throw CC.galat('NOT_FOUND', 'Faktur tidak ditemukan.');
    var no = CC.teks(p.no_faktur, 40).toUpperCase(), tgl = String(p.tanggal || '').slice(0, 10), jt = String(p.jatuh_tempo || '').slice(0, 10), e = {};
    if (!no) e.no_faktur = 'Nomor faktur wajib diisi.';
    else if (db.all('Faktur_Pembelian').some(function (x) { return x.id !== f.id && x.supplier_id === f.supplier_id && String(x.no_faktur).toUpperCase() === no; })) e.no_faktur = 'Nomor ini sudah dipakai faktur lain dari supplier yang sama.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) e.tanggal = 'Tanggal tidak valid.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jt) || jt < tgl) e.jatuh_tempo = 'Jatuh tempo tidak boleh sebelum tanggal faktur.';
    if (Object.keys(e).length) throw CC.galat('VALIDATION', e[Object.keys(e)[0]], e);
    db.update('Faktur_Pembelian', f.id, { no_faktur: no, tanggal: tgl, jatuh_tempo: jt, catatan: CC.teks(p.catatan, 200), diubah: CC.waktuStr() });
    CC.audit(ctx, 'faktur.ubah', no);
    return { id: f.id };
  }
});
CC.daftar('faktur.bayar', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, cid = CC.teks(p.client_id, 60);
    var f = db.get('Faktur_Pembelian', p.faktur_id); if (!f) throw CC.galat('NOT_FOUND', 'Faktur tidak ditemukan.');
    if (cid && db.all('Bayar_Faktur').some(function (x) { return x.id === cid; })) return { id: cid, ganda: true };
    var sisa = CC.sisaFaktur_(f), nom = Math.round(CC.angka(p.nominal)), tgl = String(p.tanggal || CC.tglStr()).slice(0, 10), e = {};
    if (sisa <= 0) throw CC.galat('VALIDATION', 'Faktur ini sudah lunas.');
    if (!(nom > 0)) e.nominal = 'Nominal harus lebih dari 0.'; else if (nom > sisa) e.nominal = 'Melebihi sisa tagihan (Rp ' + sisa.toLocaleString('id-ID') + ').';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl) || tgl > CC.tglStr()) e.tanggal = 'Tanggal bayar tidak valid.';
    if (Object.keys(e).length) throw CC.galat('VALIDATION', e[Object.keys(e)[0]], e);
    var row = { id: /^bf-[\w-]{4,40}$/.test(cid) ? cid : CC.uid_('bf-', 8), faktur_id: f.id, supplier_id: f.supplier_id, tanggal: tgl, nominal: nom,
      metode: CC.METODE_BAYAR_PBF.indexOf(p.metode) > -1 ? p.metode : 'Transfer', catatan: CC.teks(p.catatan, 200), pencatat: ctx.user.nama, dibuat: CC.waktuStr() };
    db.insert('Bayar_Faktur', [row]);
    var baru = { dibayar: CC.angka(f.dibayar) + nom }; baru.status_bayar = CC.statusFaktur_({ total: f.total, retur: f.retur, dibayar: baru.dibayar }); baru.diubah = row.dibuat;
    db.update('Faktur_Pembelian', f.id, baru);
    CC.audit(ctx, 'faktur.bayar', f.no_faktur + ' Rp ' + nom + ' (' + row.metode + ')');
    return { id: row.id, status: baru.status_bayar, sisa: Math.max(0, sisa - nom) };
  }
});
CC.daftar('faktur.bayarHapus', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, b = db.get('Bayar_Faktur', p.id); if (!b) return { id: p.id, ganda: true };
    var f = db.get('Faktur_Pembelian', b.faktur_id);
    db.hapusJika('Bayar_Faktur', function (r) { return r.id === b.id; });
    if (f) { var dib = Math.max(0, CC.angka(f.dibayar) - CC.angka(b.nominal)); db.update('Faktur_Pembelian', f.id, { dibayar: dib, status_bayar: CC.statusFaktur_({ total: f.total, retur: f.retur, dibayar: dib }), diubah: CC.waktuStr() }); }
    CC.audit(ctx, 'faktur.bayarHapus', (f ? f.no_faktur : '') + ' Rp ' + b.nominal);
    return { id: b.id };
  }
});

/* ---------- Retur pembelian (ke supplier) ---------- */
CC.daftar('retur.beli', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, cid = CC.teks(p.client_id, 60);
    if (cid) { var ada = db.all('Retur').filter(function (r) { return r.client_id === cid; }); if (ada.length) return { kode: ada[0].kode, ganda: true }; }
    var sup = db.get('Supplier', p.supplier_id); if (!sup) throw CC.galat('VALIDATION', 'Pilih supplier tujuan retur.', { supplier_id: 'Wajib.' });
    var alasan = CC.ALASAN_RETUR_BELI.indexOf(p.alasan) > -1 ? p.alasan : '', cat = CC.teks(p.catatan, 200);
    if (!alasan) throw CC.galat('VALIDATION', 'Pilih alasan retur.', { alasan: 'Wajib.' });
    if (alasan === 'Lainnya' && !cat) throw CC.galat('VALIDATION', 'Tulis keterangan retur.', { catatan: 'Wajib.' });
    var baris = (p.baris || []).filter(function (b) { return CC.angka(b.qty) > 0; }).slice(0, 50);
    if (!baris.length) throw CC.galat('VALIDATION', 'Pilih batch dan jumlah yang diretur.');
    var hari = CC.tglStr(), waktu = CC.waktuStr(), kode = 'RTB-' + hari.replace(/-/g, '') + '-' + CC.env.uuid().replace(/-/g, '').slice(0, 4).toUpperCase();
    var satAll = db.all('Satuan_Konversi'), rows = [], galat = [], perFaktur = {}, pids = {}, total = 0, pakai = {};
    baris.forEach(function (x) {
      var b = db.get('Batch', x.batch_id), pr = b ? db.get('Produk', b.produk_id) : null;
      if (!b || !pr) { galat.push('Batch tidak ditemukan.'); return; }
      var sat = CC.satuanDari(pr.id, satAll).filter(function (s) { return s.satuan === x.satuan; })[0] || { satuan: pr.satuan_dasar, isi: 1 };
      var isi = CC.angka(sat.isi) || 1, qtyS = Math.round(CC.angka(x.qty)), qd = qtyS * isi;
      pakai[b.id] = (pakai[b.id] || 0) + qd;
      if (!(qd > 0) || pakai[b.id] > CC.angka(b.sisa)) { galat.push(pr.nama + ' batch ' + b.no_batch + ': jumlah melebihi sisa stok batch (' + CC.angka(b.sisa) + ' ' + pr.satuan_dasar + ').'); return; }
      var nilai = Math.round(qd * CC.angka(b.hpp)), fid = x.faktur_id || b.faktur_id || p.faktur_id || '', f = fid ? db.get('Faktur_Pembelian', fid) : null;
      db.update('Batch', b.id, { sisa: CC.angka(b.sisa) - qd });
      var stokBaru = CC.angka(pr.stok) - qd; db.update('Produk', pr.id, { stok: stokBaru, diubah: waktu }); pr.stok = stokBaru;
      CC.logStok_(ctx, { waktu: waktu, produk_id: pr.id, batch_id: b.id, jenis: 'retur_beli', qty: -qd, saldo: stokBaru, referensi: kode, catatan: qtyS + ' ' + sat.satuan + ' ke ' + sup.nama + ' · ' + alasan });
      rows.push({ id: CC.uid_('rt-'), jenis: 'pembelian', referensi: f ? f.no_faktur : kode, tanggal: waktu, produk_id: pr.id, batch_id: b.id, qty: qd, alasan: alasan + (cat ? ' · ' + cat : ''),
        nilai: nilai, layak_jual: '', pencatat: ctx.user.nama, kode: kode, transaksi_id: '', supplier_id: sup.id, faktur_id: f ? f.id : '', produk_nama: pr.nama,
        satuan: sat.satuan, qty_satuan: qtyS, hpp: nilai, metode: '', shift_id: '', client_id: cid });
      if (f) perFaktur[f.id] = (perFaktur[f.id] || 0) + nilai;
      pids[pr.id] = 1; total += nilai;
    });
    if (galat.length) throw CC.galat('VALIDATION', galat[0], { baris: galat.join('\n') });
    db.insert('Retur', rows);
    Object.keys(perFaktur).forEach(function (id) {
      var f = db.get('Faktur_Pembelian', id), ret = CC.angka(f.retur) + perFaktur[id];
      db.update('Faktur_Pembelian', id, { retur: ret, status_bayar: CC.statusFaktur_({ total: f.total, retur: ret, dibayar: f.dibayar }), diubah: waktu });
    });
    CC.audit(ctx, 'retur.beli', kode + ' ke ' + sup.nama + ' Rp ' + total + ' · ' + alasan);
    return { kode: kode, nilai: total, potongFaktur: Object.keys(perFaktur).length, stok: CC.patchKatalog_ ? CC.patchKatalog_(ctx, Object.keys(pids)) : null };
  }
});

/* ---------- Riwayat retur (pembelian & penjualan) ---------- */
CC.daftar('retur.list', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var R = CC.rentang(p.dari || CC.tambahHari(CC.tglStr(), -29), p.sampai), S = CC.peta(CC.env.db.all('Supplier')), K = {};
    CC.env.db.all('Retur').forEach(function (r) {
      var t = String(r.tanggal).slice(0, 10); if (t < R.dari || t > R.sampai) return;
      if (p.jenis && p.jenis !== 'semua' && r.jenis !== p.jenis) return;
      var kode = r.kode || r.id, k = K[kode] = K[kode] || { kode: kode, jenis: r.jenis, tanggal: r.tanggal, referensi: r.referensi, transaksi_id: r.transaksi_id || '', faktur_id: r.faktur_id || '',
        pihak: r.jenis === 'pembelian' ? (S[r.supplier_id] || {}).nama || '-' : r.referensi, alasan: r.alasan, pencatat: r.pencatat, metode: r.metode || '', nilai: 0, baris: [] };
      k.nilai += CC.angka(r.nilai); k.baris.push([r.produk_nama || r.produk_id, CC.angka(r.qty_satuan) || CC.angka(r.qty), r.satuan || '', r.jenis === 'penjualan' ? CC.bool(r.layak_jual) : null]);
    });
    var daftar = Object.keys(K).map(function (k) { K[k].nilai = Math.round(K[k].nilai); return K[k]; }).sort(function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)); });
    var ring = { jual: { n: 0, nilai: 0 }, beli: { n: 0, nilai: 0 } };
    daftar.forEach(function (x) { var g = x.jenis === 'penjualan' ? ring.jual : ring.beli; g.n++; g.nilai += x.nilai; });
    return { rentang: R, retur: daftar, ringkas: ring, alasanBeli: CC.ALASAN_RETUR_BELI };
  }
});
