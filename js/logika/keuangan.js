/* =====================================================================
 * ALAMIN POS — Piutang Pelanggan & Buku Kas (BERSAMA)  · Tahap 7
 *  - Piutang (bon): penjualan dengan metode "piutang" HANYA oleh Owner/Admin, wajib pelanggan.
 *    Jatuh tempo = tempo pelanggan atau pengaturan (bawaan 30 hari). Tanpa pesan ke pelanggan.
 *    Pelunasan boleh dicicil; bisa per struk atau per pelanggan (dibagi ke piutang terlama).
 *    Retur struk piutang memotong sisa piutang dulu.
 *  - Buku kas (Kas tunai apotek & Bank) mulai tanggal yang ditetapkan Owner. Entri otomatis
 *    DIHITUNG SAAT DIBACA dari sumbernya agar selalu cocok walau sumbernya diubah/dihapus:
 *      tutup shift (setoran laci → Kas, non-tunai → Bank), kas laci "Setor ke Owner/Bank" → Kas,
 *      pengeluaran non-laci, bayar faktur PBF, pelunasan piutang.
 *    Tabel Buku_Kas hanya berisi entri manual Owner dan uang kembali di luar laci (batal/retur).
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.METODE_PELUNASAN = { tunai: 'Tunai', transfer: 'Transfer', qris: 'QRIS' };
CC.KATEGORI_KAS = {
  masuk: ['Modal / setoran pemilik', 'Pendapatan lain-lain', 'Pinjaman diterima', 'Lain-lain'],
  keluar: ['Ambil pemilik (prive)', 'Bayar pinjaman', 'Biaya administrasi bank', 'Lain-lain']
};

/* ---------- Piutang ---------- */
CC.piutangTrx_ = function (trxId) { return CC.env.db.all('Piutang').filter(function (r) { return r.transaksi_id === trxId; })[0] || null; };
CC.sisaPiutang_ = function (r) { return Math.round(CC.angka(r.total) - CC.angka(r.dibayar) - CC.angka(r.retur)); };
CC.statusPiutang_ = function (r) {
  if (r.status === 'Batal') return 'Batal';
  var sisa = CC.sisaPiutang_(r);
  return sisa <= 0 ? 'Lunas' : CC.angka(r.dibayar) > 0 || CC.angka(r.retur) > 0 ? 'Sebagian' : 'Belum Lunas';
};
/* v1.10.0: pembayaran terakhir tiap piutang { id: 'YYYY-MM-DD' } → tanggal pelunasan */
CC.bayarTerakhir_ = function () {
  var o = {}; CC.env.db.all('Bayar_Piutang').forEach(function (b) { var t = String(b.tanggal).slice(0, 10); if (!o[b.piutang_id] || t > o[b.piutang_id]) o[b.piutang_id] = t; }); return o;
};
CC.ringkasPiutang_ = function (r, hari, BT) {
  var sisa = CC.sisaPiutang_(r), st = CC.statusPiutang_(r), jt = String(r.jatuh_tempo || '').slice(0, 10), h = jt ? CC.selisihHari(hari, jt) : null;
  var bt = (BT || {})[r.id] || '';
  return { bayar_terakhir: bt, lunas_pada: st === 'Lunas' ? bt || String(r.diubah || '').slice(0, 10) : '', id: r.id, no: r.no_struk, trx_id: r.transaksi_id, pelanggan_id: r.pelanggan_id, pelanggan: r.pelanggan_nama || '-', tanggal: String(r.tanggal).slice(0, 10), jatuh_tempo: jt,
    total: CC.angka(r.total), dibayar: CC.angka(r.dibayar), retur: CC.angka(r.retur), sisa: Math.max(0, sisa), status: st, hari: h, catatan: r.catatan || '', oleh: r.dibuat_oleh || '',
    level: st === 'Batal' ? 'batal' : sisa <= 0 ? 'lunas' : h === null ? 'biasa' : h < 0 ? 'lewat' : h <= 7 ? 'dekat' : 'biasa' };
};
/* Ringkasan piutang terbuka (lencana menu, dashboard, daftar pelanggan) */
CC.piutang_ = function () {
  var hari = CC.tglStr(), o = { total: 0, n: 0, lewat: { n: 0, nilai: 0 }, dekat: { n: 0, nilai: 0 }, per: {} };
  CC.env.db.all('Piutang').forEach(function (r) {
    var x = CC.ringkasPiutang_(r, hari); if (x.sisa <= 0 || x.status === 'Batal') return;
    o.total += x.sisa; o.n++;
    if (x.level === 'lewat') { o.lewat.n++; o.lewat.nilai += x.sisa; } else if (x.level === 'dekat') { o.dekat.n++; o.dekat.nilai += x.sisa; }
    var pp = o.per[x.pelanggan_id] = o.per[x.pelanggan_id] || { sisa: 0, n: 0, lewat: 0 }; pp.sisa += x.sisa; pp.n++; if (x.level === 'lewat') pp.lewat++;
  });
  return o;
};
CC.daftar('piutang.list', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var hari = CC.tglStr(), st = p.status || 'terbuka', BT = CC.bayarTerakhir_();
    var rows = CC.env.db.all('Piutang').map(function (r) { return CC.ringkasPiutang_(r, hari, BT); }).filter(function (x) {
      if (p.pelanggan_id && x.pelanggan_id !== p.pelanggan_id) return false;
      if (st === 'terbuka') return x.sisa > 0 && x.status !== 'Batal';
      if (st === 'lewat') return x.level === 'lewat';
      if (st === 'lunas') return x.status === 'Lunas';
      if (st === 'batal') return x.status === 'Batal';
      return true;
    });
    rows.sort(function (a, b) { return st === 'terbuka' || st === 'lewat' ? String(a.jatuh_tempo).localeCompare(String(b.jatuh_tempo)) : st === 'lunas' ? b.lunas_pada.localeCompare(a.lunas_pada) : String(b.tanggal).localeCompare(String(a.tanggal)); });
    var ring = CC.piutang_(), P = CC.peta(CC.env.db.all('Pelanggan'));
    var perPel = Object.keys(ring.per).map(function (id) { var x = ring.per[id], pl = P[id] || {}; return { id: id, nama: pl.nama || '-', hp: String(pl.hp || ''), kategori: pl.kategori || '', sisa: x.sisa, n: x.n, lewat: x.lewat }; })
      .sort(function (a, b) { return b.sisa - a.sisa; });
    return { piutang: rows.slice(0, 500), ringkas: { total: ring.total, n: ring.n, lewat: ring.lewat, dekat: ring.dekat }, perPelanggan: perPel, metode: CC.METODE_PELUNASAN, tempo: CC.tempoPiutang_(null) };
  }
});
CC.daftar('piutang.detail', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var db = CC.env.db, r = db.get('Piutang', p.id); if (!r) throw CC.galat('NOT_FOUND', 'Piutang tidak ditemukan.');
    var o = CC.ringkasPiutang_(r, CC.tglStr(), CC.bayarTerakhir_()), pl = r.pelanggan_id ? db.get('Pelanggan', r.pelanggan_id) : null;
    o.bayar = db.all('Bayar_Piutang').filter(function (b) { return b.piutang_id === r.id; }).sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); })
      .map(function (b) { return { id: b.id, tanggal: String(b.tanggal).slice(0, 10), nominal: CC.angka(b.nominal), metode: b.metode, catatan: b.catatan || '', pencatat: b.pencatat || '' }; });
    o.barang = db.cari('Detail_Transaksi', 'transaksi_id', r.transaksi_id, 100).map(function (d) { return [d.nama, CC.angka(d.qty), d.satuan, CC.angka(d.subtotal) - CC.angka(d.diskon)]; });
    o.pelangganInfo = pl ? { nama: pl.nama, hp: String(pl.hp || ''), alamat: pl.alamat || '', kategori: pl.kategori || '' } : null;
    return o;
  }
});
/* Pelunasan: per struk (piutang_id) atau per pelanggan (pelanggan_id → dibagi ke jatuh tempo terdekat dulu) */
CC.daftar('piutang.bayar', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, cid = /^bp-[\w-]{4,40}$/.test(String(p.client_id || '')) ? String(p.client_id) : '';
    if (cid && db.all('Bayar_Piutang').some(function (b) { return b.id === cid || String(b.id).indexOf(cid + '-') === 0; })) return { id: cid, ganda: true };
    var nom = Math.round(CC.angka(p.nominal)), tgl = String(p.tanggal || CC.tglStr()).slice(0, 10), e = {}, hari = CC.tglStr();
    var metode = CC.METODE_PELUNASAN[p.metode] ? p.metode : 'tunai';
    var target = p.piutang_id ? [db.get('Piutang', p.piutang_id)].filter(Boolean)
      : db.all('Piutang').filter(function (r) { return p.pelanggan_id && r.pelanggan_id === p.pelanggan_id && r.status !== 'Batal' && CC.sisaPiutang_(r) > 0; })
        .sort(function (a, b) { return String(a.jatuh_tempo).localeCompare(String(b.jatuh_tempo)) || String(a.tanggal).localeCompare(String(b.tanggal)); });
    if (!target.length) throw CC.galat(p.piutang_id ? 'NOT_FOUND' : 'VALIDATION', p.piutang_id ? 'Piutang tidak ditemukan.' : 'Pelanggan ini tidak punya piutang terbuka.');
    var sisa = target.reduce(function (s, r) { return s + (r.status === 'Batal' ? 0 : Math.max(0, CC.sisaPiutang_(r))); }, 0);
    if (sisa <= 0) throw CC.galat('VALIDATION', 'Piutang ini sudah lunas.');
    if (!(nom > 0)) e.nominal = 'Nominal harus lebih dari 0.'; else if (nom > sisa) e.nominal = 'Melebihi sisa piutang (Rp ' + sisa.toLocaleString('id-ID') + ').';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl) || tgl > hari) e.tanggal = 'Tanggal bayar tidak valid.';
    if (Object.keys(e).length) throw CC.galat('VALIDATION', e[Object.keys(e)[0]], e);
    var baseId = cid || CC.uid_('bp-', 8), w = CC.waktuStr(), rows = [], tinggal = nom;
    target.forEach(function (r, i) {
      if (tinggal <= 0 || r.status === 'Batal') return;
      var q = Math.min(tinggal, Math.max(0, CC.sisaPiutang_(r))); if (q <= 0) return;
      rows.push({ id: target.length > 1 ? baseId + '-' + (i + 1) : baseId, piutang_id: r.id, pelanggan_id: r.pelanggan_id, tanggal: tgl, nominal: q, metode: metode,
        catatan: CC.teks(p.catatan, 200), pencatat: ctx.user.nama, dibuat: w });
      var dib = CC.angka(r.dibayar) + q, pb = { dibayar: dib, diubah: w }; pb.status = CC.statusPiutang_({ total: r.total, dibayar: dib, retur: r.retur, status: r.status });
      db.update('Piutang', r.id, pb); tinggal -= q;
    });
    db.insert('Bayar_Piutang', rows);
    CC.audit(ctx, 'piutang.bayar', (target[0].pelanggan_nama || '') + ' Rp ' + nom + ' (' + CC.METODE_PELUNASAN[metode] + ', ' + rows.length + ' struk)');
    return { id: baseId, struk: rows.length, sisa: sisa - nom };
  }
});
CC.daftar('piutang.bayarHapus', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, b = db.get('Bayar_Piutang', p.id); if (!b) return { id: p.id, ganda: true };
    var r = db.get('Piutang', b.piutang_id);
    db.hapusJika('Bayar_Piutang', function (x) { return x.id === b.id; });
    if (r) { var dib = Math.max(0, CC.angka(r.dibayar) - CC.angka(b.nominal)); db.update('Piutang', r.id, { dibayar: dib, status: CC.statusPiutang_({ total: r.total, dibayar: dib, retur: r.retur, status: r.status }), diubah: CC.waktuStr() }); }
    CC.audit(ctx, 'piutang.bayarHapus', (r ? r.no_struk : '') + ' Rp ' + b.nominal);
    return { id: b.id };
  }
});
CC.daftar('piutang.ubah', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, r = db.get('Piutang', p.id); if (!r) throw CC.galat('NOT_FOUND', 'Piutang tidak ditemukan.');
    var jt = String(p.jatuh_tempo || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jt) || jt < String(r.tanggal).slice(0, 10)) throw CC.galat('VALIDATION', 'Jatuh tempo tidak boleh sebelum tanggal piutang.', { jatuh_tempo: 'Tidak valid.' });
    db.update('Piutang', r.id, { jatuh_tempo: jt, catatan: CC.teks(p.catatan, 200), diubah: CC.waktuStr() });
    CC.audit(ctx, 'piutang.ubah', r.no_struk + ' jatuh tempo ' + jt);
    return { id: r.id };
  }
});

/* ---------- Buku kas ---------- */
CC.setelanKas_ = function () {
  var s = CC.setelan(), mulai = String(s.kas_mulai || '').slice(0, 10);
  return { siap: /^\d{4}-\d{2}-\d{2}$/.test(mulai), mulai: mulai, saldoKas: Math.round(CC.angka(s.kas_saldo_awal)), saldoBank: Math.round(CC.angka(s.bank_saldo_awal)),
    bankNama: s.bank_nama || 'Rekening bank' };
};
CC.kasOtomatis_ = function (ctx, akun, jenis, kategori, nominal, ket, ref, sumber, tanggal) {
  if (!(nominal > 0)) return null;
  var row = { id: CC.uid_('kb-'), tanggal: tanggal || CC.tglStr(), akun: akun === 'bank' ? 'bank' : 'kas', jenis: jenis === 'masuk' ? 'masuk' : 'keluar', kategori: kategori, nominal: Math.round(nominal),
    keterangan: CC.teks(ket, 200), ref: CC.teks(ref, 60), sumber: sumber || 'otomatis', pencatat: ctx && ctx.user ? ctx.user.nama : '', dibuat: CC.waktuStr(), pasangan: '' };
  CC.env.db.insert('Buku_Kas', [row]);
  return row;
};
/* Semua entri buku kas (otomatis dihitung + tabel Buku_Kas) sejak tanggal mulai sampai `sampai`.
 * Entri: [tanggal, akun, jenis, kategori, nominal, keterangan, ref, sumber, id, bisaHapus] */
CC.entriKas_ = function (mulai, sampai) {
  var db = CC.env.db, out = [], ok = function (t) { return t >= mulai && t <= sampai; };
  var tambah = function (t, akun, jenis, kat, n, ket, ref, sumber, id, hapus) { n = Math.round(n); if (n > 0 && ok(t)) out.push([t, akun, jenis, kat, n, ket || '', ref || '', sumber, id || '', !!hapus]); };
  db.all('Shift').forEach(function (sh) {
    if (sh.status !== 'tutup' || !sh.tutup) return;
    var t = String(sh.tutup).slice(0, 10), rc = CC.json(sh.rincian, null), modal = CC.angka(sh.modal_awal);
    var setor = sh.setor_kas === '' || sh.setor_kas == null ? Math.max(0, CC.angka(sh.tunai_fisik) - modal) : CC.angka(sh.setor_kas);
    var non = rc ? CC.angka(rc.qris) + CC.angka(rc.transfer) + CC.angka(rc.kartu) : CC.angka(sh.non_tunai);
    tambah(t, 'kas', 'masuk', 'Setoran laci (tutup shift)', setor, 'Shift ' + (sh.kasir_nama || '') + ' ' + String(sh.buka).slice(0, 16), sh.id, 'shift');
    tambah(t, 'bank', 'masuk', 'Penjualan non-tunai (QRIS/transfer/kartu)', non, 'Shift ' + (sh.kasir_nama || '') + ' ' + String(sh.buka).slice(0, 16), sh.id, 'shift');
  });
  db.all('Kas_Shift').forEach(function (k) {
    if (k.jenis === 'keluar' && (CC.KAS_BUKAN_BIAYA || []).indexOf(k.kategori) > -1) tambah(String(k.waktu).slice(0, 10), 'kas', 'masuk', 'Setoran dari laci', CC.angka(k.nominal), k.keterangan || k.pelaku, k.id, 'laci');
  });
  db.all('Pengeluaran').forEach(function (r) {
    if (r.metode === 'Tunai (laci)' || r.ref) return;      // dari laci: sudah mengurangi setoran shift
    tambah(String(r.tanggal).slice(0, 10), r.metode === 'Tunai' || !r.metode ? 'kas' : 'bank', 'keluar', 'Pengeluaran · ' + r.kategori, CC.angka(r.nominal), r.keterangan, r.id, 'pengeluaran');
  });
  var S = CC.peta(db.all('Supplier')), F = CC.peta(db.all('Faktur_Pembelian'));
  db.all('Bayar_Faktur').forEach(function (b) {
    var f = F[b.faktur_id] || {}; tambah(String(b.tanggal).slice(0, 10), b.metode === 'Tunai' || b.metode === 'Lainnya' ? 'kas' : 'bank', 'keluar', 'Bayar faktur PBF', CC.angka(b.nominal),
      (S[b.supplier_id] || {}).nama + ' · ' + (f.no_faktur || ''), b.faktur_id, 'faktur');
  });
  var PT = CC.peta(db.all('Piutang'));
  db.all('Bayar_Piutang').forEach(function (b) {
    var r = PT[b.piutang_id] || {}; tambah(String(b.tanggal).slice(0, 10), b.metode === 'tunai' ? 'kas' : 'bank', 'masuk', 'Pelunasan piutang', CC.angka(b.nominal), (r.pelanggan_nama || '') + ' · ' + (r.no_struk || ''), b.piutang_id, 'piutang');
  });
  db.all('Buku_Kas').forEach(function (r) {
    tambah(String(r.tanggal).slice(0, 10), r.akun === 'bank' ? 'bank' : 'kas', r.jenis === 'masuk' ? 'masuk' : 'keluar', r.kategori, CC.angka(r.nominal), r.keterangan, r.ref, r.sumber || 'manual', r.id, r.sumber === 'manual');
  });
  return out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
};
CC.daftar('kas.data', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var k = CC.setelanKas_(), hari = CC.tglStr(), o = { siap: k.siap, mulai: k.mulai, saldoAwal: { kas: k.saldoKas, bank: k.saldoBank }, bankNama: k.bankNama, kategori: CC.KATEGORI_KAS, hari: hari };
    if (!k.siap) return o;
    var R = CC.rentang(p.dari || CC.tambahHari(hari, -29), p.sampai || hari), dari = R.dari < k.mulai ? k.mulai : R.dari, akun = p.akun === 'kas' || p.akun === 'bank' ? p.akun : '';
    var semua = CC.entriKas_(k.mulai, hari > R.sampai ? hari : R.sampai), awal = { kas: k.saldoKas, bank: k.saldoBank }, kini = { kas: k.saldoKas, bank: k.saldoBank };
    var tot = { kas: { masuk: 0, keluar: 0 }, bank: { masuk: 0, keluar: 0 } }, baris = [];
    semua.forEach(function (e) {
      var d = e[2] === 'masuk' ? e[4] : -e[4];
      if (e[0] <= hari) kini[e[1]] += d;
      if (e[0] < dari) { awal[e[1]] += d; return; }
      if (e[0] > R.sampai) return;
      tot[e[1]][e[2]] += e[4];
      if (!akun || e[1] === akun) baris.push(e);
    });
    var akhir = { kas: awal.kas + tot.kas.masuk - tot.kas.keluar, bank: awal.bank + tot.bank.masuk - tot.bank.keluar };
    // saldo berjalan per baris (urut tanggal), ditampilkan terbaru di atas
    var jalan = { kas: awal.kas, bank: awal.bank };
    baris = baris.map(function (e) { jalan[e[1]] += e[2] === 'masuk' ? e[4] : -e[4]; return e.concat([jalan[e[1]]]); }).reverse();
    o.dari = dari; o.sampai = R.sampai; o.akun = akun; o.awal = awal; o.akhir = akhir; o.kini = kini; o.total = tot; o.baris = baris.slice(0, 1500); o.terpotong = baris.length > 1500;
    return o;
  }
});
CC.daftar('kas.setelan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var mulai = String(p.mulai || '').slice(0, 10), f = {}, sk = Math.round(CC.angka(p.saldo_kas)), sb = Math.round(CC.angka(p.saldo_bank));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mulai) || mulai > CC.tglStr()) f.mulai = 'Tanggal mulai tidak valid (tidak boleh setelah hari ini).';
    if (String(p.saldo_kas == null ? '' : p.saldo_kas).trim() === '' || sk < 0) f.saldo_kas = 'Isi saldo kas awal (boleh 0).';
    if (String(p.saldo_bank == null ? '' : p.saldo_bank).trim() === '') f.saldo_bank = 'Isi saldo bank awal (boleh 0, boleh minus bila cerukan).';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
    CC.simpanSetelan_({ kas_mulai: mulai, kas_saldo_awal: String(sk), bank_saldo_awal: String(sb), bank_nama: CC.teks(p.bank_nama, 60) || 'Rekening bank' });
    CC.audit(ctx, 'kas.setelan', 'mulai ' + mulai + ' · kas ' + sk + ' · bank ' + sb);
    return CC.setelanKas_();
  }
});
CC.daftar('kas.simpan', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var k = CC.setelanKas_(); if (!k.siap) throw CC.galat('VALIDATION', 'Siapkan buku kas dulu: tanggal mulai & saldo awal.');
    var cid = /^kb-[\w-]{4,40}$/.test(String(p.client_id || '')) ? String(p.client_id) : '';
    if (cid && CC.env.db.get('Buku_Kas', cid)) return { id: cid, ganda: true };
    var jenis = ['masuk', 'keluar', 'pindah'].indexOf(p.jenis) > -1 ? p.jenis : '', tgl = String(p.tanggal || CC.tglStr()).slice(0, 10), nom = Math.round(CC.angka(p.nominal)), f = {};
    var kat = CC.teks(p.kategori, 60), ket = CC.teks(p.keterangan, 200);
    if (!jenis) f.jenis = 'Pilih jenis.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl) || tgl > CC.tglStr()) f.tanggal = 'Tanggal tidak valid (tidak boleh setelah hari ini).';
    else if (tgl < k.mulai) f.tanggal = 'Tanggal sebelum buku kas dimulai (' + k.mulai + ').';
    if (!(nom > 0)) f.nominal = 'Nominal harus lebih dari 0.';
    if (jenis === 'masuk' || jenis === 'keluar') { if (CC.KATEGORI_KAS[jenis].indexOf(kat) < 0) f.kategori = 'Pilih kategori.'; if (kat === 'Lain-lain' && !ket) f.keterangan = 'Tulis keterangan.'; }
    if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
    var w = CC.waktuStr(), id = cid || CC.uid_('kb-'), rows;
    if (jenis === 'pindah') {
      var keBank = p.arah !== 'bank_ke_kas', id2 = id + '-2';
      rows = [{ id: id, tanggal: tgl, akun: keBank ? 'kas' : 'bank', jenis: 'keluar', kategori: keBank ? 'Setor tunai ke bank' : 'Tarik tunai dari bank', nominal: nom, keterangan: ket, ref: '', sumber: 'manual', pencatat: ctx.user.nama, dibuat: w, pasangan: id2 },
        { id: id2, tanggal: tgl, akun: keBank ? 'bank' : 'kas', jenis: 'masuk', kategori: keBank ? 'Setor tunai ke bank' : 'Tarik tunai dari bank', nominal: nom, keterangan: ket, ref: '', sumber: 'manual', pencatat: ctx.user.nama, dibuat: w, pasangan: id }];
    } else rows = [{ id: id, tanggal: tgl, akun: p.akun === 'bank' ? 'bank' : 'kas', jenis: jenis, kategori: kat, nominal: nom, keterangan: ket, ref: '', sumber: 'manual', pencatat: ctx.user.nama, dibuat: w, pasangan: '' }];
    CC.env.db.insert('Buku_Kas', rows);
    CC.audit(ctx, 'kas.simpan', rows[0].kategori + ' Rp ' + nom);
    return { id: id };
  }
});
CC.daftar('kas.hapus', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, r = db.get('Buku_Kas', p.id); if (!r) return { id: p.id, ganda: true };
    if (r.sumber !== 'manual') throw CC.galat('VALIDATION', 'Entri otomatis tidak bisa dihapus di sini. Ubah dari sumbernya (shift, pengeluaran, faktur, piutang).');
    db.hapusJika('Buku_Kas', function (x) { return x.id === r.id || (r.pasangan && x.id === r.pasangan); });
    CC.audit(ctx, 'kas.hapus', r.kategori + ' Rp ' + r.nominal);
    return { id: r.id };
  }
});

/* ---------- Pengaturan harga golongan, tempo piutang, lokasi barang masuk ---------- */
CC.daftar('niaga.setelan', {
  roles: ['owner'],
  fn: function () {
    var s = CC.setelan();
    return { persen: CC.persenGolongan_(), golongan: CC.KAT_HARGA, harga: CC.hargaDaftar(s.harga_daftar), tipe: CC.TIPE_JUAL, tempo: CC.tempoPiutang_(null), lokasi: CC.lokasiDari(s.lokasi_masuk) };
  }
});
CC.daftar('niaga.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var f = {}, persen = {}, src = p.persen || {};
    Object.keys(src).forEach(function (k) {
      var v = CC.bulat(CC.angka(src[k]), 2); if (!v) return;
      if (CC.KAT_HARGA.indexOf(k) < 0) f.persen = 'Golongan "' + k + '" tidak dikenal.'; else if (v < 0 || v >= 100) f['persen_' + k] = 'Potongan 0–99%.'; else persen[k] = v;
    });
    var tempo = parseInt(p.tempo, 10); if (!(tempo >= 0 && tempo <= 365)) f.tempo = 'Tempo 0–365 hari.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
    var hd = null;
    if (Array.isArray(p.harga)) {
      var pk = {}; p.harga.slice(1, 4).forEach(function (x) { var t = x && x.tipe; if (!t) return; if (t === 'Umum') f.harga = 'Penjualan Umum selalu memakai Harga 1.'; else if (pk[t]) f.harga = t + ' dipilih di dua harga. Pilih salah satu.'; pk[t] = 1; });
      if (f.harga) throw CC.galat('VALIDATION', f.harga, f); hd = CC.hargaDaftar(p.harga);
    }
    if (hd) CC.simpanSetelan_({ harga_daftar: JSON.stringify(hd) });
    CC.simpanSetelan_({ harga_golongan: JSON.stringify(persen), piutang_tempo: String(tempo), lokasi_masuk: CC.lokasiDari(p.lokasi) });
    CC.audit(ctx, 'niaga.simpan', 'golongan ' + JSON.stringify(persen) + ' · tempo ' + tempo + ' · lokasi ' + CC.lokasiDari(p.lokasi));
    return CC.A['niaga.setelan'].fn(ctx, {});
  }
});
