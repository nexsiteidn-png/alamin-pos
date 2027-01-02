/* =====================================================================
 * ALAMIN POS — Logika Kasir (BERSAMA)  · Tahap 3
 *  - Satu laci, kasir bergantian: hanya satu shift terbuka. Semua penjualan masuk ke shift
 *    yang sedang terbuka, siapa pun yang melayani (nama penjual tetap tercatat per transaksi).
 *  - Penjualan dibuat di perangkat (offline-first) lalu dikirim lewat antrean ber-client_id.
 *    Penjualan yang sudah terjadi SELALU diterima server; pelanggaran aturan tidak menolak
 *    transaksi tetapi DITANDAI untuk Owner (stok kurang, harga berbeda, resep kurang, dst).
 *  - Potong stok FEFO per batch, HPP dari harga beli batch, kartu stok, rekap harian & produk.
 *  - Kasir hanya memakai diskon dari daftar Owner. Diskon manual hanya Owner.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.json = function (s, def) { try { var v = typeof s === 'string' ? JSON.parse(s) : s; return v && typeof v === 'object' ? v : def; } catch (e) { return def; } };
CC.uid_ = function (awalan, n) { return awalan + CC.env.uuid().replace(/-/g, '').slice(0, n || 10); };
// void_n/void: penjualan shift ini yang dibatalkan (sudah dikurangkan dari tunai/qris/…); kembali: uang tunai laci yang dikembalikan ke pelanggan (retur / void shift lain)
CC.RINCIAN_KOSONG = function () { return { tunai: 0, qris: 0, transfer: 0, kartu: 0, n_tunai: 0, n_qris: 0, n_transfer: 0, n_kartu: 0, masuk: 0, keluar: 0, void_n: 0, void: 0, kembali: 0, n_kembali: 0, piutang: 0, n_piutang: 0 }; };
CC.tempoPiutang_ = function (pel) { var t = pel ? parseInt(pel.tempo_hari, 10) : NaN; if (!(t >= 0)) t = parseInt(CC.setelan().piutang_tempo, 10); return t >= 0 && t <= 365 ? t : 30; };

/* Waktu dari perangkat dipakai bila wajar (penjualan offline tercatat di tanggal sebenarnya) */
CC.waktuKlien_ = function (w) {
  var s = String(w || ''), d = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s) ? CC.dariTgl(s) : null, now = CC.env.now().getTime();
  return d && d.getTime() <= now + 15 * 60000 && d.getTime() >= now - 14 * 864e5 ? s : CC.waktuStr();
};

/* ---------- Penyesuaian (diskon, pajak, biaya) ---------- */
CC.normPenyesuaian_ = function (t, r) {
  var o = { id: r.id, nama: r.nama, jenis: r.jenis === 'persen' ? 'persen' : 'nominal', nilai: CC.angka(r.nilai), aktif: CC.bool(r.aktif) };
  if (t === 'Diskon') { o.berlaku = r.berlaku === 'item' ? 'item' : 'transaksi'; o.min_belanja = CC.angka(r.min_belanja); o.kategori_id = r.kategori_id || ''; }
  if (t === 'Biaya_Tambahan') { o.berlaku = ['semua', 'resep', 'online'].indexOf(r.berlaku) > -1 ? r.berlaku : 'manual'; o.bisa_ubah = CC.bool(r.bisa_ubah); }
  return o;
};
CC.penyesuaian_ = function (semua) {
  var o = {};
  [['diskon', 'Diskon'], ['pajak', 'Pajak'], ['biaya', 'Biaya_Tambahan']].forEach(function (x) {
    o[x[0]] = CC.env.db.all(x[1]).map(function (r) { return CC.normPenyesuaian_(x[1], r); }).filter(function (r) { return semua || r.aktif; });
  });
  return o;
};
CC.setelanBayar_ = function (s) {
  var met = String(s.bayar_metode || 'tunai').split(',').filter(function (m) { return CC.METODE[m]; });
  return { metode: met.length ? met : ['tunai'], rekening: s.bayar_rekening || '', qris: s.bayar_qris || '',
    pembulatan: CC.angka(s.pembulatan), arah: s.pembulatan_arah || 'bawah', kasKasir: CC.bool(s.kas_kasir),
    hargaMaks: Math.min(100, Math.max(0, CC.angka(s.harga_ubah_maks))) };
};
CC.setelanStruk_ = function (s) {
  return { kertas: String(s.struk_kertas) === '80' ? 80 : 58, logo: CC.bool(s.struk_logo), logoData: s.struk_logo_data || s.logo_data || '',
    header: s.struk_header || '', footer: String(s.struk_footer || '').replace(/\\n/g, '\n'), tampilSia: CC.bool(s.struk_tampil_sia),
    qr: s.struk_qr || '', qrLabel: s.struk_qr_label || '',
    toko: { nama: s.nama_apotek, alamat: s.alamat, telepon: s.telepon, sia: s.no_sia, sipa: s.no_sipa, apoteker: s.apoteker } };
};

/* ---------- Shift ---------- */
/* v1.9.0: beberapa kasir boleh bertugas bersamaan — setiap akun punya shift & hitungan uang sendiri.
 * uid: shift milik akun itu. Tanpa uid: semua shift terbuka (terbaru di depan). */
CC.shiftAktif_ = function (uid) {
  var buka = CC.env.db.all('Shift').filter(function (r) { return r.status === 'buka' && (!uid || r.kasir_id === uid); })
    .sort(function (a, b) { return String(b.buka).localeCompare(String(a.buka)); });
  return { row: buka[0] || null, n: buka.length, semua: buka };
};
/* Laci untuk uang yang dikembalikan (batal/retur): shift sendiri → shift transaksinya → satu-satunya shift yang terbuka */
CC.shiftLaci_ = function (ctx, t) {
  var a = CC.shiftAktif_(ctx.user.id).row; if (a) return a;
  var S = CC.shiftAktif_().semua, asal = S.filter(function (s) { return t && s.id === t.shift_id; })[0];
  return asal || (S.length === 1 ? S[0] : null);
};
CC.ringkasShift_ = function (sh) {
  if (!sh) return null;
  var rc = CC.json(sh.rincian, null);
  if (!rc) {                                     // baris lama (tanpa rincian): perkiraan dari kolom ringkas
    rc = CC.RINCIAN_KOSONG(); rc.tunai = CC.angka(sh.tunai_sistem) - CC.angka(sh.modal_awal); rc.qris = CC.angka(sh.non_tunai);
  }
  var kas = CC.env.db.all('Kas_Shift').filter(function (k) { return k.shift_id === sh.id; })
    .map(function (k) { return { id: k.id, waktu: k.waktu, jenis: k.jenis, kategori: k.kategori, nominal: CC.angka(k.nominal), ket: k.keterangan, pelaku: k.pelaku }; });
  Object.keys(CC.RINCIAN_KOSONG()).forEach(function (k) { rc[k] = CC.angka(rc[k]); });
  var modal = CC.angka(sh.modal_awal), sistem = modal + rc.tunai + rc.masuk - rc.keluar - rc.kembali;
  return { id: sh.id, kasir_id: sh.kasir_id, kasir: CC.petaNama_()(sh), buka: sh.buka, tutup: sh.tutup || '', status: sh.status, modal: modal,
    trx: CC.angka(sh.trx), omzet: CC.angka(sh.omzet), rincian: rc, tunaiSistem: sistem, nonTunai: rc.qris + rc.transfer + rc.kartu,
    fisik: sh.tunai_fisik === '' || sh.tunai_fisik == null ? null : CC.angka(sh.tunai_fisik), selisih: sh.selisih === '' || sh.selisih == null ? null : CC.angka(sh.selisih),
    catatan: sh.catatan || '', ditutupOleh: sh.ditutup_oleh || '', tandai: sh.tandai || '', kas: kas,
    setorKas: sh.setor_kas === '' || sh.setor_kas == null ? null : CC.angka(sh.setor_kas) };
};

CC.daftar('kasir.data', {
  roles: ['owner', 'kasir'],
  fn: function (ctx) {
    var s = CC.setelan(), sh = CC.shiftAktif_(ctx.user.id), nm = CC.petaNama_();
    return {
      zona: CC.OFFSET_MENIT, hari: CC.tglStr(), waktu: CC.waktuStr(),
      shift: CC.ringkasShift_(sh.row), shiftBentrok: sh.n > 1,
      shiftLain: CC.shiftAktif_().semua.filter(function (x) { return x.kasir_id !== ctx.user.id; }).map(function (x) { return { id: x.id, kasir: nm(x), buka: x.buka, trx: CC.angka(x.trx) }; }),
      penyesuaian: CC.penyesuaian_(false), bayar: CC.setelanBayar_(s), struk: CC.setelanStruk_(s),
      kas: CC.KAS_KATEGORI,
      pelanggan: CC.env.db.all('Pelanggan').filter(function (p) { return p.aktif === '' || p.aktif === undefined || CC.bool(p.aktif); }).map(function (p) { return [p.id, p.nama, String(p.hp || ''), p.alamat || '', p.kategori || '', CC.tempoPiutang_(p)]; }),
      piutangTempo: CC.tempoPiutang_(null),
      tagihan: CC.daftarTagihan_()
    };
  }
});

CC.daftar('shift.buka', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var cid = CC.teks(p.client_id, 60), semua = CC.env.db.all('Shift');
    var ada = semua.filter(function (r) { return (cid && String(r.client_id) === cid) || (p.id && r.id === p.id); })[0];
    if (ada) return { shift: CC.ringkasShift_(ada), ganda: true };
    var modal = Math.round(CC.angka(p.modal_awal));
    if (String(p.modal_awal == null ? '' : p.modal_awal).trim() === '' || modal < 0) throw CC.galat('VALIDATION', 'Isi modal awal laci (boleh 0).', { modal_awal: 'Wajib diisi.' });
    var buka = semua.filter(function (r) { return r.status === 'buka' && r.kasir_id === ctx.user.id; }), tandai = '';
    if (buka.length) {
      if (!p.offline) throw CC.galat('SHIFT_TERBUKA', 'Shift Anda masih terbuka sejak ' + String(buka[0].buka).slice(0, 16) + '. Tutup dulu sebelum membuka shift baru.');
      tandai = 'bentrok';
    }
    var row = { id: /^sh-[\w-]{4,40}$/.test(String(p.id || '')) ? p.id : CC.uid_('sh-'), kasir_id: ctx.user.id, kasir_nama: ctx.user.nama, buka: CC.waktuKlien_(p.waktu), tutup: '',
      modal_awal: modal, trx: 0, omzet: 0, tunai_sistem: modal, tunai_fisik: '', selisih: '', non_tunai: 0, catatan: CC.teks(p.catatan, 200), status: 'buka',
      rincian: JSON.stringify(CC.RINCIAN_KOSONG()), kas_masuk: 0, kas_keluar: 0, ditutup_oleh: '', client_id: cid, tandai: tandai };
    CC.env.db.insert('Shift', [row]);
    CC.audit(ctx, 'shift.buka', row.id + ' modal ' + modal + (tandai ? ' (bentrok)' : ''));
    return { shift: CC.ringkasShift_(row) };
  }
});

CC.daftar('shift.kas', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var cid = CC.teks(p.client_id, 60);
    if (cid) { var ada = CC.env.db.all('Kas_Shift').filter(function (k) { return String(k.client_id) === cid; })[0]; if (ada) return { id: ada.id, ganda: true }; }
    if (ctx.user.peran === 'kasir' && !CC.bool(CC.setelan().kas_kasir)) throw CC.galat('FORBIDDEN', 'Owner belum mengizinkan kasir mencatat kas laci.');
    var jenis = p.jenis === 'masuk' ? 'masuk' : 'keluar', nominal = Math.round(CC.angka(p.nominal)), kat = CC.teks(p.kategori, 60), ket = CC.teks(p.keterangan, 200);
    var f = {};
    if (!(nominal > 0)) f.nominal = 'Nominal harus lebih dari 0.';
    if (CC.KAS_KATEGORI[jenis].indexOf(kat) < 0) f.kategori = 'Pilih kategori.';
    if (kat === 'Lain-lain' && !ket) f.keterangan = 'Tulis keterangan.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Periksa kembali isian kas.', f);
    var sh = (p.shift_id && CC.env.db.get('Shift', p.shift_id)) || CC.shiftAktif_(ctx.user.id).row;
    if (!sh) throw CC.galat('VALIDATION', 'Belum ada shift terbuka.');
    var waktu = CC.waktuKlien_(p.waktu), row = { id: CC.uid_('ks-'), shift_id: sh.id, waktu: waktu, jenis: jenis, kategori: kat, nominal: nominal, keterangan: ket, pelaku: ctx.user.nama, client_id: cid };
    CC.env.db.insert('Kas_Shift', [row]);
    var rc = CC.json(sh.rincian, CC.RINCIAN_KOSONG()); rc[jenis] = CC.angka(rc[jenis]) + nominal;
    var patch = { rincian: JSON.stringify(rc), tunai_sistem: CC.angka(sh.tunai_sistem) + (jenis === 'masuk' ? nominal : -nominal) };
    patch[jenis === 'masuk' ? 'kas_masuk' : 'kas_keluar'] = CC.angka(sh[jenis === 'masuk' ? 'kas_masuk' : 'kas_keluar']) + nominal;
    CC.env.db.update('Shift', sh.id, patch);
    if (jenis === 'keluar' && CC.KAS_BUKAN_BIAYA.indexOf(kat) < 0) {       // biaya operasional dari laci → ikut laporan pengeluaran
      CC.env.db.insert('Pengeluaran', [{ id: CC.uid_('e-'), tanggal: waktu.slice(0, 10), kategori: kat, nominal: nominal, keterangan: (ket || kat) + ' (kas laci)', metode: 'Tunai (laci)', pencatat: ctx.user.nama, outlet: 'PUSAT', ref: row.id, diubah: waktu }]);
    }
    return { id: row.id, shift: CC.ringkasShift_(CC.env.db.get('Shift', sh.id)) };
  }
});

CC.daftar('shift.tutup', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var sh = CC.env.db.get('Shift', p.shift_id); if (!sh) throw CC.galat('NOT_FOUND', 'Shift tidak ditemukan.');
    if (sh.status === 'tutup') return { shift: CC.ringkasShift_(sh), ganda: true };
    if (String(p.tunai_fisik == null ? '' : p.tunai_fisik).trim() === '' || CC.angka(p.tunai_fisik) < 0) throw CC.galat('VALIDATION', 'Hitung dan isi uang tunai fisik di laci.', { tunai_fisik: 'Wajib diisi.' });
    var r = CC.ringkasShift_(sh), fisik = Math.round(CC.angka(p.tunai_fisik));
    // Tahap 7: uang yang diserahkan ke Kas apotek (masuk buku kas). Bawaan = fisik − modal awal (modal tetap di laci sebagai uang kembalian).
    var setor = String(p.setor_kas == null ? '' : p.setor_kas).trim() === '' ? Math.max(0, fisik - r.modal) : Math.round(CC.angka(p.setor_kas));
    if (setor < 0 || setor > fisik) throw CC.galat('VALIDATION', 'Uang yang disetor ke kas harus antara 0 dan uang fisik di laci.', { setor_kas: '0 – ' + fisik });
    CC.env.db.update('Shift', sh.id, { tutup: p.waktu ? CC.waktuKlien_(p.waktu) : CC.waktuStr(), tunai_fisik: fisik, tunai_sistem: r.tunaiSistem, selisih: fisik - r.tunaiSistem, non_tunai: r.nonTunai, status: 'tutup',
      catatan: CC.teks(p.catatan, 300) || sh.catatan || '', ditutup_oleh: ctx.user.nama, setor_kas: setor });
    CC.audit(ctx, 'shift.tutup', sh.id + ' fisik ' + fisik + ' selisih ' + (fisik - r.tunaiSistem) + ' setor kas ' + setor + (sh.kasir_id !== ctx.user.id ? ' (shift milik ' + r.kasir + ')' : ''));
    if (CC.push_) {
      var slP = fisik - r.tunaiSistem;
      CC.push_(ctx, { jenis: 'shift', kunci: 'shift-' + sh.id, judul: slP ? 'Shift ditutup, laci ' + (slP < 0 ? 'kurang ' : 'lebih ') + CC.rpTeks_(Math.abs(slP)) : 'Shift ditutup, laci pas',
        isi: 'Shift ' + r.kasir + ' · ' + CC.angka(sh.trx) + ' transaksi · omzet ' + CC.rpTeks_(sh.omzet), url: '#/riwayat' });
    }
    return { shift: CC.ringkasShift_(CC.env.db.get('Shift', sh.id)) };
  }
});

CC.daftar('shift.ringkasan', {
  roles: ['owner', 'kasir'],
  fn: function (ctx, p) {
    var sh = p.shift_id ? CC.env.db.get('Shift', p.shift_id) : CC.shiftAktif_(ctx.user.id).row;
    if (!sh) return { shift: null, transaksi: [] };
    var nm = CC.petaNama_(), trx = CC.env.db.cari('Transaksi', 'shift_id', sh.id, 300).reverse().map(function (t) {
      return { id: t.id, no: t.no_struk, waktu: t.waktu, kasir: nm(t), tipe: t.tipe, metode: t.metode, total: CC.angka(t.total), status: t.status, tandai: t.tandai || '' };
    });
    return { shift: CC.ringkasShift_(sh), transaksi: trx };
  }
});

/* ---------- Tagihan tersimpan (Billing List) ---------- */
CC.daftarTagihan_ = function () {
  return CC.env.db.all('Tagihan').filter(function (t) { return t.status === 'aktif'; })
    .sort(function (a, b) { return String(b.diubah).localeCompare(String(a.diubah)); })
    .map(function (t) { return { id: t.id, nama: t.nama, tipe: t.tipe, pelanggan: t.pelanggan_nama, item: CC.angka(t.item), total: CC.angka(t.total), diubah: t.diubah, oleh: t.dibuat_oleh, data: CC.json(t.data, {}) }; });
};
CC.daftar('tagihan.list', { roles: ['owner', 'kasir'], fn: function () { return CC.daftarTagihan_(); } });
CC.daftar('tagihan.simpan', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var data = JSON.stringify(p.data || {});
    if (data.length > 45000) throw CC.galat('VALIDATION', 'Bill terlalu besar untuk disimpan. Bayar sebagian dulu.');
    var id = /^tg-[\w-]{4,40}$/.test(String(p.id || '')) ? p.id : CC.uid_('tg-'), ada = CC.env.db.get('Tagihan', id), w = CC.waktuKlien_(p.waktu);
    var row = { nama: CC.teks(p.nama, 60) || 'Bill', tipe: CC.TIPE_JUAL.indexOf(p.tipe) > -1 ? p.tipe : 'Umum', pelanggan_nama: CC.teks(p.pelanggan_nama, 80),
      item: CC.angka(p.item), total: Math.round(CC.angka(p.total)), data: data, diubah: w, status: 'aktif' };
    if (ada) { if (ada.status === 'dibayar') return { id: id, ganda: true }; CC.env.db.update('Tagihan', id, row); }
    else { row.id = id; row.dibuat = w; row.dibuat_oleh = ctx.user.nama; row.client_id = CC.teks(p.client_id, 60); CC.env.db.insert('Tagihan', [row]); }
    return { id: id };
  }
});
CC.daftar('tagihan.hapus', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var t = CC.env.db.get('Tagihan', p.id); if (!t) return { id: p.id, ganda: true };
    if (t.status === 'aktif') { CC.env.db.update('Tagihan', p.id, { status: 'hapus', diubah: CC.waktuStr() }); CC.audit(ctx, 'tagihan.hapus', t.nama + ' Rp ' + t.total); }
    return { id: p.id };
  }
});

/* ---------- Rekap bertambah (tanpa membaca ulang semua transaksi) ---------- */
CC.ANGKA_REKAP = ['trx', 'item', 'kotor', 'diskon', 'pajak', 'biaya', 'bersih', 'hpp', 'laba', 'm_tunai', 'm_qris', 'm_transfer', 'm_kartu', 'n_tunai', 'n_qris', 'n_transfer', 'n_kartu', 't_umum', 't_resep', 't_online', 'void_n', 'void_nilai',
  'retur_n', 'retur_nilai', 'retur_hpp', 'm_piutang', 'n_piutang'];
CC.ANGKA_REKAP_P = ['qty', 'omzet', 'hpp', 'laba', 'trx'];
// r = hasil CC.hitungRekap; tanda +1 menambah, −1 mengurangi (void)
CC.terapkanRekap_ = function (r, tanda) {
  tanda = tanda || 1;
  r.harian.forEach(function (h) {
    var ada = CC.env.db.get('Rekap_Harian', h.id), patch = { diubah: h.diubah };
    CC.ANGKA_REKAP.forEach(function (k) { patch[k] = (ada ? CC.angka(ada[k]) : 0) + tanda * CC.angka(h[k]); });
    if (ada) CC.env.db.update('Rekap_Harian', h.id, patch); else { patch.id = h.id; CC.env.db.insert('Rekap_Harian', [patch]); }
  });
  if (!r.produk.length) return;
  var peta = {}; CC.env.db.all('Rekap_Produk').forEach(function (x) { peta[x.bulan + '|' + x.produk_id] = x; });
  r.produk.forEach(function (p) {
    var ada = peta[p.bulan + '|' + p.produk_id], patch = {};
    CC.ANGKA_REKAP_P.forEach(function (k) { patch[k] = (ada ? CC.angka(ada[k]) : 0) + tanda * CC.angka(p[k]); });
    if (ada) CC.env.db.update('Rekap_Produk', ada.id, patch); else { patch.id = p.id; patch.bulan = p.bulan; patch.produk_id = p.produk_id; CC.env.db.insert('Rekap_Produk', [patch]); }
  });
};
CC.tambahRekap_ = function (trx, det) { CC.terapkanRekap_(CC.hitungRekap([trx], det), 1); };

/* ---------- Penjualan ---------- */
CC.samaPenyesuaian_ = function (a, b) { return a && b && a.jenis === b.jenis && Math.abs(CC.angka(a.nilai) - CC.angka(b.nilai)) < 0.001; };
CC.daftar('penjualan.simpan', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, cid = CC.teks(p.client_id, 60);
    if (!cid) throw CC.galat('VALIDATION', 'client_id wajib.');
    var ada = db.cari('Transaksi', 'client_id', cid, 1)[0];
    if (ada) return { id: ada.id, no_struk: ada.no_struk, ganda: true, tandai: ada.tandai || '' };     // idempoten: antrean boleh mengirim ulang
    var baris = (p.baris || []).slice(0, 200);
    if (!baris.length) throw CC.galat('VALIDATION', 'Keranjang kosong.');
    var tandai = [], tanda = function (t) { if (tandai.indexOf(t) < 0) tandai.push(t); };
    var waktu = CC.waktuKlien_(p.waktu), hari = waktu.slice(0, 10), peran = CC.peranKatalog_(ctx.user);
    if (p.waktu && waktu !== p.waktu) tanda('waktu_server');
    var versiAwal = p.versi_stok ? CC.env.hash(JSON.stringify(CC.katalogStok_(peran))) : '';
    var satAll = db.all('Satuan_Konversi'), BP = {}, persenGol = CC.persenGolongan_(), noTipe = CC.noHarga(CC.hargaDaftar(CC.setelan().harga_daftar), CC.TIPE_JUAL.indexOf(p.tipe) > -1 ? p.tipe : 'Umum');
    // v7: pelanggan terdaftar menentukan golongan harga (Member, Grosir, …); piutang hanya Owner & wajib pelanggan
    var pel0 = p.pelanggan || null, pelLama = pel0 && pel0.id ? db.get('Pelanggan', pel0.id) : null, katPel = pelLama ? (pelLama.kategori || 'Umum') : 'Umum';
    var piutang = p.metode === CC.METODE_PIUTANG;
    if (piutang && !CC.punyaIzin_(ctx.user, 'piutang')) throw CC.galat('FORBIDDEN', 'Penjualan piutang (bon) hanya bisa dicatat Owner/Admin.');
    if (piutang && !pelLama && !(pel0 && CC.teks(pel0.nama) && CC.teks(pel0.hp))) throw CC.galat('VALIDATION', 'Piutang wajib memilih pelanggan terdaftar (atau isi nama & nomor HP pelanggan baru).');
    db.all('Batch').forEach(function (b) { (BP[b.produk_id] = BP[b.produk_id] || []).push(b); });
    var D = CC.peta(db.all('Diskon').map(function (r) { return CC.normPenyesuaian_('Diskon', r); })), split = !!CC.teks(p.split_dari);   // split bill: nominal dibagi proporsional
    var cekDiskon = function (d) {
      if (!d) return null;
      var asli = D[d.id], o = { id: CC.teks(d.id, 40), nama: CC.teks(d.nama, 60) || 'Diskon', jenis: d.jenis === 'persen' ? 'persen' : 'nominal', nilai: CC.angka(d.nilai), min_belanja: CC.angka(d.min_belanja) };
      if (d.id === 'manual') { if (!CC.punyaIzin_(ctx.user, 'diskon')) tanda('diskon_manual_kasir'); }
      else if (!asli || !asli.aktif || (split ? asli.jenis !== o.jenis || (o.jenis === 'persen' && !CC.samaPenyesuaian_(asli, o)) : !CC.samaPenyesuaian_(asli, o))) tanda('diskon_beda');
      return o;
    };
    var bebasHarga = CC.punyaIzin_(ctx.user, 'diskon'), maksHarga = CC.setelanBayar_(CC.setelan()).hargaMaks, HK = [];
    // 1) baris: harga & satuan dibandingkan dengan master
    var siap = baris.map(function (b) {
      var pr = b.pid ? db.get('Produk', b.pid) : null, qty = Math.max(1, Math.round(CC.angka(b.qty))), isi = 1, satuan = CC.teks(b.satuan, 20) || 'pcs', harga = Math.round(CC.angka(b.harga)), sub = '', hk = b.hk && typeof b.hk === 'object' ? b.hk : null;
      if (b.pid && !pr) tanda('produk_hilang');
      if (!pr) tanda('item_manual');
      if (pr) {
        var daftarSat = CC.satuanDari(pr.id, satAll), sat = daftarSat.filter(function (s) { return s.satuan === b.satuan; })[0];
        if (!sat) { tanda('satuan_beda'); sat = daftarSat[0] || { satuan: pr.satuan_dasar, isi: 1, harga_jual: pr.harga_jual }; }
        isi = CC.angka(sat.isi) || 1; satuan = sat.satuan;
        var hj = CC.hargaJual(sat.harga_jual, sat.jenjang, sat.harga_gol, qty, katPel, persenGol, +b.lv >= 1 && +b.lv <= 4 ? +b.lv : noTipe), boleh = [hj.harga];
        [1, 2, 3, 4].forEach(function (n) { var x = CC.hargaJual(sat.harga_jual, sat.jenjang, sat.harga_gol, qty, katPel, persenGol, n).harga; if (x > 0 && boleh.indexOf(x) < 0) boleh.push(x); });     // v1.22.0: kasir boleh memilih salah satu dari 4 harga resmi
        if (split) {      // split bill: jumlah per bagian bisa di bawah batas grosir → harga grosir/golongan dari keranjang asal tetap sah
          CC.jenjangValid(sat.jenjang, CC.angka(sat.harga_jual)).forEach(function (j) { boleh.push(j[1]); });
          boleh.push(CC.hargaJual(sat.harga_jual, [], sat.harga_gol, 1, katPel, persenGol).harga, Math.round(CC.angka(sat.harga_jual)));
        }
        if (hk) {         // v1.8.0: harga khusus HANYA di bill ini. Harga produk di tab Produk/Satuan tidak pernah ditulis dari sini.
          if (CC.adaNilai_(hk.sub)) { sub = Math.max(0, Math.round(CC.angka(hk.sub))); harga = Math.round(sub / qty); }
          var jadi = CC.adaNilai_(hk.sub) ? sub : qty * harga, normal = qty * hj.harga;
          if (!bebasHarga && !boleh.some(function (hb) { return CC.hargaKhususSah(jadi, qty * hb, maksHarga); })) { if (p.ketat) throw CC.galat('HARGA_KHUSUS', 'Harga ' + pr.nama + ' melebihi batas yang diizinkan Owner (' + maksHarga + '%).'); tanda('harga_khusus'); }
          if (jadi !== normal) HK.push([pr.nama, satuan, qty, normal, jadi]);
        } else if (boleh.indexOf(harga) < 0) tanda('harga_beda');
        if (!(CC.angka(sat.harga_jual) > 0) && !(harga > 0)) { if (p.ketat) throw CC.galat('HARGA_KOSONG', pr.nama + ' belum ada harga jualnya. Isi dulu di Inventori.'); tanda('harga_beda'); }      // v1.11.3
        if (!CC.bool(pr.aktif)) tanda('produk_nonaktif');
      }
      if (harga < 0) { harga = 0; tanda('harga_beda'); }
      return { b: b, pr: pr, qty: qty, isi: isi, satuan: satuan, harga: harga, sub: sub, normal: hk && pr ? hj.harga : 0, diskon: cekDiskon(b.diskon), perlu: pr ? CC.perluResep(pr.wajib_resep, pr.golongan) : false,
        khusus: pr ? CC.golKhusus(pr.golongan) : false, aturan: CC.teks(b.aturan, 160) };
    });
    // 1b) v1.8.0: dua akun memproses barang/bill yang sama. Pemeriksaan ini di dalam kunci tulis, jadi hanya satu yang bisa lolos.
    //     Kasir yang sedang online (ketat) ditolak sebelum struk jadi; kiriman offline tetap dicatat karena barang sudah keluar, lalu ditandai.
    var tgLama = p.tagihan_id ? db.get('Tagihan', p.tagihan_id) : null;
    if (tgLama && tgLama.status === 'dibayar') { if (p.ketat) throw CC.galat('BILL_LUNAS', 'Bill "' + tgLama.nama + '" sudah dibayar di perangkat lain. Penjualan ini tidak dicatat.'); tanda('bill_ganda'); }
    if (p.ketat) {
      var butuh = {}, lewati = {}, kurang = []; (p.izin_minus || []).forEach(function (id) { lewati[id] = 1; });
      siap.forEach(function (x) { if (x.pr && !lewati[x.pr.id]) butuh[x.pr.id] = (butuh[x.pr.id] || 0) + x.qty * x.isi; });
      Object.keys(butuh).forEach(function (id) { var a = CC.alokasiLokasi(BP[id] || [], butuh[id], hari); if (a.kurang) { var q = db.get('Produk', id); kurang.push({ pid: id, nama: q.nama, sisa: butuh[id] - a.kurang, butuh: butuh[id], dasar: q.satuan_dasar }); } });
      if (kurang.length) throw CC.galat('STOK_KURANG', kurang.map(function (k) { return k.nama + ' tinggal ' + k.sisa + ' ' + k.dasar; }).join(', ') + '.', { item: kurang });
    }
    // 2) penyesuaian transaksi (salinan dari perangkat), dibandingkan dengan pengaturan aktif
    var akt = CC.penyesuaian_(false), Pj = CC.peta(akt.pajak), By = CC.peta(akt.biaya);
    var pajak = (p.pajak || []).slice(0, 10).map(function (x) { var o = { id: x.id, nama: CC.teks(x.nama, 60), jenis: x.jenis === 'persen' ? 'persen' : 'nominal', nilai: CC.angka(x.nilai) }; if (!CC.samaPenyesuaian_(Pj[x.id], o)) tanda('penyesuaian_beda'); return o; });
    if (akt.pajak.length !== pajak.length) tanda('penyesuaian_beda');
    var biaya = (p.biaya || []).slice(0, 10).map(function (x) {
      var o = { id: x.id, nama: CC.teks(x.nama, 60), jenis: x.jenis === 'persen' ? 'persen' : 'nominal', nilai: CC.angka(x.nilai) }, asli = By[x.id];
      if (x.nominal !== undefined && x.nominal !== null && x.nominal !== '') { o.nominal = Math.round(CC.angka(x.nominal)); if (!asli || (!asli.bisa_ubah && !split && o.nominal !== CC.nilaiPenyesuaian(asli, 0))) tanda('penyesuaian_beda'); }
      else if (!CC.samaPenyesuaian_(asli, o)) tanda('penyesuaian_beda');
      return o;
    });
    var s = CC.setelan(), sb = CC.setelanBayar_(s);
    if (CC.angka(p.pembulatan) !== sb.pembulatan || (sb.pembulatan && p.pembulatanArah !== sb.arah)) tanda('penyesuaian_beda');
    var h = CC.hitungKeranjang({ baris: siap.map(function (x) { return { qty: x.qty, harga: x.harga, sub: x.sub, diskon: x.diskon }; }), diskon: cekDiskon(p.diskon),
      pajak: pajak, biaya: biaya, pembulatan: CC.angka(p.pembulatan), pembulatanArah: p.pembulatanArah });
    if (p.total_klien !== undefined && Math.round(CC.angka(p.total_klien)) !== h.total) tanda('total_beda');
    // 3) pembayaran
    var metode = CC.METODE[p.metode] || piutang ? p.metode : 'tunai'; if (metode !== p.metode) tanda('metode_beda');
    if (!piutang && sb.metode.indexOf(metode) < 0) tanda('metode_nonaktif');
    var bayar = metode === 'tunai' ? Math.round(CC.angka(p.bayar)) : piutang ? 0 : h.total;
    if (CC.cekBayar(metode, bayar, h.total)) tanda('bayar_kurang');
    // 4) resep
    var perlu = siap.map(function (x) { return x.perlu; }), adaResep = perlu.some(Boolean), resep = p.resep || null;
    if (Object.keys(CC.cekResep(perlu, resep, siap)).length) tanda('resep_kurang');
    var tipe = CC.TIPE_JUAL.indexOf(p.tipe) > -1 ? p.tipe : 'Umum';
    if (tipe === 'Umum' && (adaResep || (resep && CC.teks(resep.pasien)))) tipe = 'Resep Dokter';
    // 5) shift: pakai shift yang dikirim perangkat, atau shift akun ini yang sedang terbuka
    var sh = p.shift_id ? db.get('Shift', p.shift_id) : null;
    if (!sh) { sh = CC.shiftAktif_(ctx.user.id).row; if (!sh) tanda('tanpa_shift'); else if (p.shift_id) tanda('shift_lain'); }
    if (sh && sh.status === 'tutup') tanda('setelah_tutup_shift');
    // 6) potong stok FEFO, HPP dari batch, kartu stok
    // Tahap 5: nomor struk wajib berpola INV-YYYYMMDD-… dengan tanggal = tanggal transaksi (±1 hari) agar laporan & arsip bisa menemukannya
    var noStruk = CC.teks(p.no_struk, 40), mNo = noStruk.match(/^INV-(\d{4})(\d{2})(\d{2})-[A-Za-z0-9-]{1,24}$/);
    if (!mNo || Math.abs(CC.selisihHari(hari, mNo[1] + '-' + mNo[2] + '-' + mNo[3])) > 1) noStruk = 'INV-' + hari.replace(/-/g, '') + '-S' + CC.env.uuid().slice(0, 4).toUpperCase();
    var trxId = CC.uid_('t-'), det = [], hppTotal = 0, ubahP = {};
    siap.forEach(function (x, i) {
      var hb = h.baris[i], hpp = 0, alokTeks = '';
      if (x.pr) {
        var qd = x.qty * x.isi, a = CC.alokasiLokasi(BP[x.pr.id] || [], qd, hari);       // v7: Etalase dulu, kekurangan dari Gudang
        if (a.gudang > 0) tanda('ambil_gudang');
        a.alok.forEach(function (al) {
          var bt = db.get('Batch', al.id), sisaBaru = CC.angka(bt.sisa) - al.q;
          db.update('Batch', al.id, { sisa: sisaBaru });
          hpp += al.q * (CC.angka(bt.hpp) || CC.angka(x.pr.hpp));
        });
        if (a.kurang) { tanda('stok_minus'); hpp += a.kurang * CC.angka(x.pr.hpp); }
        var stokBaru = CC.angka(x.pr.stok) - qd;
        db.update('Produk', x.pr.id, { stok: stokBaru });
        alokTeks = JSON.stringify(a.alok.map(function (al) { return [al.id, al.q]; }).concat(a.kurang ? [['-', a.kurang]] : []));
        CC.logStok_(ctx, { waktu: waktu, produk_id: x.pr.id, batch_id: a.alok.length ? a.alok[0].id : '', jenis: 'penjualan', qty: -qd, saldo: stokBaru, referensi: noStruk,
          catatan: x.qty + ' ' + x.satuan + (a.alok.length > 1 ? ' · ' + a.alok.length + ' batch' : '') + (a.gudang ? ' · ' + a.gudang + ' ' + x.pr.satuan_dasar + ' dari Gudang' : '') + (a.kurang ? ' · stok sistem kurang ' + a.kurang : '') });
        ubahP[x.pr.id] = 1;
      }
      hpp = Math.round(hpp); hppTotal += hpp;
      det.push({ id: trxId + '-' + (i + 1), transaksi_id: trxId, no_struk: noStruk, waktu: waktu, produk_id: x.pr ? x.pr.id : '', nama: x.pr ? x.pr.nama : (CC.teks(x.b.nama, 80) || 'Item manual'),
        satuan: x.satuan, isi: x.isi, qty: x.qty, harga: x.harga, diskon: hb.dsk, subtotal: hb.sub, hpp: hpp, batch_alokasi: alokTeks, catatan: CC.teks(x.b.catatan, 120) + (x.normal && hb.sub !== x.normal * x.qty ? (x.b.catatan ? ' · ' : '') + 'Harga bill (normal ' + CC.rpTeks_(x.normal) + ')' : ''),
        golongan: x.pr ? x.pr.golongan : '', aturan_pakai: x.aturan });
    });
    // 7) pelanggan (pilih yang ada, atau tambah cepat dari kasir)
    var pel = pel0, pelId = '', pelNama = '';
    if (pel && (pel.id || CC.teks(pel.nama))) {
      var lama = pelLama;
      if (lama) { pelId = lama.id; pelNama = lama.nama; db.update('Pelanggan', lama.id, { kunjungan_terakhir: waktu > String(lama.kunjungan_terakhir || '') ? waktu : lama.kunjungan_terakhir, n_trx: CC.angka(lama.n_trx) + 1, total_belanja: CC.angka(lama.total_belanja) + h.total }); }
      else if (CC.teks(pel.nama)) {
        pelId = /^c-[\w-]{4,40}$/.test(String(pel.id || '')) ? pel.id : CC.uid_('c-', 8); pelNama = CC.teks(pel.nama, 80);
        db.insert('Pelanggan', [{ id: pelId, nama: pelNama, hp: CC.teks(pel.hp, 20), alamat: CC.teks(pel.alamat, 200), kategori: tipe === 'Resep Dokter' ? 'Pasien Resep' : 'Umum',
          catatan: 'Ditambahkan dari kasir', wa_optin: false, kunjungan_terakhir: waktu, dibuat: waktu, n_trx: 1, total_belanja: h.total, aktif: true }]);
      }
    }
    // 8) catat transaksi, detail, resep
    var trx = { id: trxId, no_struk: noStruk, waktu: waktu, kasir_id: ctx.user.id, kasir_nama: ctx.user.nama, tipe: tipe, pelanggan_id: pelId,
      pelanggan_nama: pelNama || (resep ? CC.teks(resep.pasien, 80) : ''), metode: metode, subtotal: h.subtotal, diskon: h.diskon, pajak: h.pajakTotal, biaya: h.biayaTotal,
      total: h.total, bayar: bayar, kembali: Math.max(0, bayar - h.total), hpp_total: hppTotal, item: h.item, status: 'lunas', shift_id: sh ? sh.id : '',
      catatan: CC.teks(p.catatan, 200), client_id: cid, perangkat: CC.teks(p.perangkat, 30), outlet: 'PUSAT', sinkron_pada: CC.waktuStr(), alasan_void: '', void_oleh: '', void_waktu: '', diperiksa: '',
      rincian: JSON.stringify({ dt: h.diskonTrx ? [cekDiskon(p.diskon).nama, h.diskonTrx] : null, di: h.diskonItem, pj: h.pajak.map(function (x) { return [x.nama, x.n]; }),
        by: h.biaya.map(function (x) { return [x.nama, x.n]; }), bl: h.bulat, hk: HK.length ? HK : undefined }),
      tandai: tandai.join(','), split_dari: CC.teks(p.split_dari, 60), tagihan_id: CC.teks(p.tagihan_id, 60), ref_bayar: CC.teks(p.ref_bayar, 60) };
    db.append('Transaksi', [trx]);
    db.append('Detail_Transaksi', det);
    if (adaResep || (resep && CC.teks(resep.pasien))) {
      var obat = siap.filter(function (x) { return x.perlu || x.aturan; });
      db.append('Resep', [{ id: CC.uid_('r-'), transaksi_id: trxId, pasien: CC.teks(resep && resep.pasien, 80), alamat: CC.teks(resep && resep.alamat, 200), hp: CC.teks(resep && resep.hp, 20),
        dokter: CC.teks(resep && resep.dokter, 80), tanggal: /^\d{4}-\d{2}-\d{2}$/.test(String(resep && resep.tanggal)) ? resep.tanggal : hari,
        obat: JSON.stringify(obat.map(function (x) { return [x.pr ? x.pr.nama : CC.teks(x.b.nama, 80), x.qty + ' ' + x.satuan, x.aturan]; })),
        aturan_pakai: obat.map(function (x) { return x.aturan; }).filter(Boolean).join(' | ').slice(0, 300), dibuat_oleh: ctx.user.nama,
        no_struk: noStruk, no_resep: CC.teks(resep && resep.no_resep, 40), khusus: siap.some(function (x) { return x.khusus; }) }]);
    }
    // 9) shift, rekap, tagihan
    if (sh) {
      var rc = CC.json(sh.rincian, CC.RINCIAN_KOSONG()); rc[metode] = CC.angka(rc[metode]) + h.total; rc['n_' + metode] = CC.angka(rc['n_' + metode]) + 1;
      var sistemBaru = CC.angka(sh.tunai_sistem) + (metode === 'tunai' ? h.total : 0), patchSh = { trx: CC.angka(sh.trx) + 1, omzet: CC.angka(sh.omzet) + h.total,
        tunai_sistem: sistemBaru, non_tunai: CC.angka(sh.non_tunai) + (metode === 'tunai' || piutang ? 0 : h.total), rincian: JSON.stringify(rc) };
      if (sh.status === 'tutup' && sh.tunai_fisik !== '') patchSh.selisih = CC.angka(sh.tunai_fisik) - sistemBaru;
      db.update('Shift', sh.id, patchSh);
    }
    CC.tambahRekap_(trx, det);
    if (p.tagihan_id) { var tg = db.get('Tagihan', p.tagihan_id); if (tg && tg.status === 'aktif') db.update('Tagihan', tg.id, { status: 'dibayar', diubah: waktu }); }
    // v7: piutang pelanggan (bon) — jatuh tempo dari perangkat (Owner) atau tempo pelanggan/pengaturan
    var piut = null;
    if (piutang) {
      var plRow = pelId ? db.get('Pelanggan', pelId) : null, jt = String(p.jatuh_tempo || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(jt) || jt < hari || CC.selisihHari(hari, jt) > 365) jt = CC.tambahHari(hari, CC.tempoPiutang_(plRow));
      piut = { id: CC.uid_('pt-'), transaksi_id: trxId, no_struk: noStruk, pelanggan_id: pelId, pelanggan_nama: pelNama, tanggal: hari, jatuh_tempo: jt, total: h.total, dibayar: 0, retur: 0,
        status: 'Belum Lunas', catatan: CC.teks(p.catatan, 200), dibuat_oleh: ctx.user.nama, diubah: waktu };
      db.insert('Piutang', [piut]);
    }
    // 10) potongan stok untuk katalog perangkat: tanpa unduh ulang seluruh katalog
    var hasil = { id: trxId, no_struk: noStruk, tandai: trx.tandai, total: h.total };
    // v1.7.0: transaksi besar → kabari Owner (push), sekali per transaksi
    var btsPush = CC.angka(s.push_batas_trx);
    if (CC.push_ && btsPush > 0 && h.total >= btsPush) CC.push_(ctx, { jenis: 'transaksi', kunci: 'trx-' + trxId, judul: 'Transaksi besar ' + CC.rpTeks_(h.total), isi: noStruk + ' · ' + h.item + ' item · kasir ' + ctx.user.nama + (pelNama ? ' · ' + pelNama : ''), url: '#/riwayat?id=' + trxId });
    if (piut) hasil.piutang = { id: piut.id, jatuh_tempo: piut.jatuh_tempo };
    if (p.versi_stok !== undefined) {
      var ks = CC.katalogStok_(peran), pid = Object.keys(ubahP);
      hasil.stok = { produk: {}, batch: ks.batch.filter(function (b) { return ubahP[b[1]]; }), pids: pid, lokasi: {} };
      hasil.stok.batch.forEach(function (b) { if (ks.lokasi[b[0]]) hasil.stok.lokasi[b[0]] = 'g'; });
      pid.forEach(function (id) { hasil.stok.produk[id] = ks.stok[id]; });
      if (versiAwal && versiAwal === p.versi_stok) hasil.stok.versi = CC.env.hash(JSON.stringify(ks));
    }
    return hasil;
  }
});

/* ---------- Owner: pengaturan pembayaran, struk, diskon/pajak/biaya ---------- */
CC.KUNCI_KASIR = ['bayar_metode', 'bayar_rekening', 'bayar_qris', 'pembulatan', 'pembulatan_arah', 'kas_kasir', 'struk_kertas', 'struk_logo', 'struk_logo_data',
  'struk_header', 'struk_footer', 'struk_tampil_sia', 'struk_qr', 'struk_qr_label', 'retur_hari_kasir', 'harga_ubah_maks'];
CC.daftar('kasir.setelan.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var d = p.data || {}, ubah = {}, f = {};
    CC.KUNCI_KASIR.forEach(function (k) { if (d[k] !== undefined) ubah[k] = String(d[k] == null ? '' : d[k]); });
    if (ubah.bayar_metode !== undefined) {
      var m = ubah.bayar_metode.split(',').filter(function (x) { return CC.METODE[x]; });
      if (!m.length) f.bayar_metode = 'Pilih minimal satu metode bayar.'; ubah.bayar_metode = m.join(',');
    }
    if (ubah.pembulatan !== undefined && ['0', '100', '200', '500', '1000'].indexOf(ubah.pembulatan) < 0) f.pembulatan = 'Pilih kelipatan pembulatan.';
    if (ubah.pembulatan_arah !== undefined && ['bawah', 'terdekat', 'atas'].indexOf(ubah.pembulatan_arah) < 0) f.pembulatan_arah = 'Pilih arah pembulatan.';
    if (ubah.struk_kertas !== undefined && ['58', '80'].indexOf(ubah.struk_kertas) < 0) f.struk_kertas = 'Pilih 58 atau 80 mm.';
    if (ubah.retur_hari_kasir !== undefined && !/^(0|1|3|7|14|30)$/.test(ubah.retur_hari_kasir)) f.retur_hari_kasir = 'Pilih batas hari retur.';
    if (ubah.harga_ubah_maks !== undefined && !/^(0|5|10|20|30|50|100)$/.test(ubah.harga_ubah_maks)) f.harga_ubah_maks = 'Pilih batas perubahan harga.';
    ['bayar_qris', 'struk_logo_data', 'struk_qr'].forEach(function (k) {
      if (ubah[k] && (!/^data:image\/(png|jpeg|webp);base64,/.test(ubah[k]) || ubah[k].length > 45000)) f[k] = 'Gambar harus PNG/JPG dan berukuran kecil (otomatis dikompres).';
    });
    ['kas_kasir', 'struk_logo', 'struk_tampil_sia'].forEach(function (k) { if (ubah[k] !== undefined) ubah[k] = CC.bool(ubah[k]) ? 'ya' : 'tidak'; });
    ['bayar_rekening', 'struk_header', 'struk_footer', 'struk_qr_label'].forEach(function (k) { if (ubah[k] !== undefined) ubah[k] = CC.teks(ubah[k], 300); });
    if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Periksa kembali isian.', f);
    CC.simpanSetelan_(ubah);
    CC.audit(ctx, 'kasir.setelan.simpan', Object.keys(ubah).join(', '));
    var s = CC.setelan();
    return { bayar: CC.setelanBayar_(s), struk: CC.setelanStruk_(s) };
  }
});
CC.TAB_PENYESUAIAN = { diskon: 'Diskon', pajak: 'Pajak', biaya: 'Biaya_Tambahan' };
CC.daftar('penyesuaian.list', {
  roles: ['owner'],
  fn: function () { return CC.penyesuaian_(true); }
});
CC.daftar('penyesuaian.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var t = CC.TAB_PENYESUAIAN[p.jenis_data]; if (!t) throw CC.galat('VALIDATION', 'Jenis data tidak dikenal.');
    var f = {}, nama = CC.teks(p.nama, 60), jenis = p.jenis === 'persen' ? 'persen' : 'nominal', nilai = CC.angka(p.nilai);
    if (!nama) f.nama = 'Nama wajib diisi.';
    if (!(nilai > 0)) f.nilai = 'Nilai harus lebih dari 0.';
    if (jenis === 'persen' && nilai > 100) f.nilai = 'Persen maksimal 100.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Periksa kembali isian.', f);
    var row = { nama: nama, jenis: jenis, nilai: nilai, aktif: CC.bool(p.aktif) };
    if (t === 'Diskon') { row.berlaku = p.berlaku === 'item' ? 'item' : 'transaksi'; row.min_belanja = Math.max(0, Math.round(CC.angka(p.min_belanja))); row.kategori_id = p.kategori_id && CC.env.db.get('Kategori', p.kategori_id) ? p.kategori_id : ''; }
    if (t === 'Biaya_Tambahan') { row.berlaku = ['semua', 'resep', 'online'].indexOf(p.berlaku) > -1 ? p.berlaku : 'manual'; row.bisa_ubah = CC.bool(p.bisa_ubah); }
    var id = p.id && CC.env.db.get(t, p.id) ? p.id : null;
    if (id) CC.env.db.update(t, id, row); else { row.id = CC.uid_(t === 'Diskon' ? 'dk-' : t === 'Pajak' ? 'pj-' : 'bt-', 6); CC.env.db.insert(t, [row]); id = row.id; }
    CC.audit(ctx, 'penyesuaian.simpan', t + ': ' + nama + ' ' + nilai + (jenis === 'persen' ? '%' : '') + (row.aktif ? ' aktif' : ' nonaktif'));
    return CC.penyesuaian_(true);
  }
});
CC.daftar('penyesuaian.hapus', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var t = CC.TAB_PENYESUAIAN[p.jenis_data]; if (!t) throw CC.galat('VALIDATION', 'Jenis data tidak dikenal.');
    var n = CC.env.db.hapusJika(t, function (r) { return r.id === p.id; });
    if (n) CC.audit(ctx, 'penyesuaian.hapus', t + ' ' + p.id);
    return CC.penyesuaian_(true);
  }
});
