/* =====================================================================
 * ALAMIN POS — Surat Pesanan (SP) ke PBF ber-QR (BERSAMA) · Tahap 6
 * Jenis: SP reguler · SP Prekursor Farmasi · SP Obat-Obat Tertentu (OOT).
 * Alur: Draf (diketik manual) → Ajukan → DISETUJUI apoteker penanggung jawab dengan PIN persetujuan →
 *       dicetak (PDF ber-QR) → ditandatangani basah + stempel → (opsional) "Terima barang" → status diterima.
 * Sesudah disetujui isi SP BEKU (gas-doc-engine "TERBIT = Beku"): nomor, tanggal, kode verifikasi, sidik
 * isi, data apotek/apoteker/PBF disalin saat itu dan hanya diisi server. Pembatalan tidak menghapus nomor.
 * Isi SP mengikuti kelengkapan SP manual (BPOM): nomor urut, kota & tanggal, nama/alamat/izin sarana,
 * PBF tujuan, nama obat, zat aktif, bentuk sediaan, kekuatan, isi kemasan, jumlah angka & huruf, nama
 * apoteker + SIPA (+ telepon), tanda tangan & stempel. Isi tetap perlu diperiksa apoteker sesuai aturan terbaru.
 * QR berisi tautan verifikasi publik (#/cek/<kode>): menampilkan isi SP lengkap + status asli/dibatalkan.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.GOL_KHUSUS = ['Psikotropika', 'Narkotika', 'Prekursor', 'OOT'];
CC.SP_JENIS = {
  reguler: { kode: 'SP', label: 'SP Reguler', judul: 'SURAT PESANAN', golongan: null },
  prekursor: { kode: 'SP-PF', label: 'SP Prekursor', judul: 'SURAT PESANAN PREKURSOR FARMASI', golongan: ['Prekursor'], frasa: 'obat mengandung Prekursor Farmasi' },
  oot: { kode: 'SP-OOT', label: 'SP OOT', judul: 'SURAT PESANAN OBAT-OBAT TERTENTU', golongan: ['OOT'], frasa: 'Obat-Obat Tertentu' }
};
CC.SP_STATUS = { draf: 'Draf', menunggu: 'Menunggu persetujuan', disetujui: 'Disetujui', diterima: 'Barang diterima', dibatalkan: 'Dibatalkan' };
CC.SP_MAKS_BARIS = 25;
CC.SP_FORMAT_BAWAAN = '{no}/{kode}/APT-AA/{bln}/{thn}';

/* ---------- Utilitas murni ---------- */
CC.romawi_ = function (n) { return ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][(+n || 1) - 1] || ''; };
CC.terbilang_ = function (n) {
  n = Math.floor(Math.abs(CC.angka(n)));
  var s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  function t(x) {
    if (x < 12) return s[x];
    if (x < 20) return t(x - 10) + ' belas';
    if (x < 100) return t(Math.floor(x / 10)) + ' puluh' + (x % 10 ? ' ' + t(x % 10) : '');
    if (x < 200) return 'seratus' + (x > 100 ? ' ' + t(x - 100) : '');
    if (x < 1000) return t(Math.floor(x / 100)) + ' ratus' + (x % 100 ? ' ' + t(x % 100) : '');
    if (x < 2000) return 'seribu' + (x > 1000 ? ' ' + t(x - 1000) : '');
    if (x < 1e6) return t(Math.floor(x / 1000)) + ' ribu' + (x % 1000 ? ' ' + t(x % 1000) : '');
    if (x < 1e9) return t(Math.floor(x / 1e6)) + ' juta' + (x % 1e6 ? ' ' + t(x % 1e6) : '');
    return String(x);
  }
  return n === 0 ? 'nol' : t(n);
};
CC.tebakKekuatan_ = function (nama) {
  var m = String(nama || '').match(/(\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|g|ml|mL|IU|iu|%)(?:\s*\/\s*\d*\s*(?:ml|mL|g))?)/);
  return m ? m[1].replace(/\s+/g, ' ') : '';
};
CC.BENTUK_SEDIAAN = { tablet: 'Tablet', kaplet: 'Kaplet', kapsul: 'Kapsul', botol: 'Sirup', tube: 'Krim/Salep', sachet: 'Serbuk', ampul: 'Injeksi', vial: 'Injeksi', unit: '', lembar: '', pcs: '' };
CC.tebakBentuk_ = function (satuanDasar) { var k = String(satuanDasar || '').toLowerCase(); return CC.BENTUK_SEDIAAN.hasOwnProperty(k) ? CC.BENTUK_SEDIAAN[k] : (satuanDasar || ''); };
CC.kodeVerifikasi_ = function () {
  var huruf = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', o = '', u = '';
  while (o.length < 20) { if (!u) u = CC.env.uuid().replace(/-/g, ''); var b = parseInt(u.slice(0, 2), 16); u = u.slice(2); o += huruf[b % huruf.length]; }
  return o;
};

/* Sidik isi SP yang sudah disetujui (dibandingkan ulang saat QR dipindai) */
CC.sidikSP_ = function (r) {
  return CC.env.hash(JSON.stringify({ n: r.nomor, t: String(r.tanggal).slice(0, 10), j: r.jenis, s: CC.json(r.supplier, {}), b: CC.json(r.baris, []), a: CC.json(r.apotek, {}), p: CC.json(r.apoteker, {}), k: r.kode }));
};
/* Data demo dibangkitkan tanpa adaptor: sidik SP contoh diisi setelah adaptor siap (mode demo & pasangDataDemo) */
CC.isiSidikDemo_ = function (rows) { (rows || []).forEach(function (r) { if (r.kode && !r.sidik) r.sidik = CC.sidikSP_(r); }); };

/* ---------- Setelan & apoteker penanggung jawab ---------- */
CC.setelanSP_ = function (s) {
  s = s || CC.setelan();
  return { apotekerId: s.sp_apoteker_id || '', kota: s.sp_kota || '', format: s.sp_format_nomor || CC.SP_FORMAT_BAWAAN, hp: s.sp_apoteker_hp || '',
    apoteker: s.apoteker || '', sipa: s.no_sipa || '' };
};
CC.apotekerPJ_ = function (st) {
  st = st || CC.setelanSP_(); if (!st.apotekerId) return null;
  var u = CC.env.db.get('Pengguna', st.apotekerId);
  return u && u.peran === 'owner' && CC.bool(u.aktif) ? u : null;
};
CC.nomorSP_ = function (format, jenis, tanggal, urut) {
  var J = CC.SP_JENIS[jenis] || CC.SP_JENIS.reguler;
  return String(format || CC.SP_FORMAT_BAWAAN).replace(/\{no\}/g, CC.pad(urut, 3)).replace(/\{kode\}/g, J.kode).replace(/\{bln\}/g, CC.romawi_(+tanggal.slice(5, 7)))
    .replace(/\{bulan\}/g, tanggal.slice(5, 7)).replace(/\{thn\}/g, tanggal.slice(0, 4));
};

/* ---------- Bentuk data ---------- */
CC.ringkasSP_ = function (r, S) {
  var baris = CC.json(r.baris, []) || [], J = CC.SP_JENIS[r.jenis] || CC.SP_JENIS.reguler, sup = CC.json(r.supplier, null);
  return { id: r.id, nomor: r.nomor || '', jenis: r.jenis, jenisLabel: J.label, status: r.status, statusLabel: CC.SP_STATUS[r.status] || r.status,
    supplier_id: r.supplier_id, supplier: (sup && sup.nama) || ((S || {})[r.supplier_id] || {}).nama || '-', item: baris.length,
    jumlah: baris.reduce(function (t, b) { return t + CC.angka(b.jumlah); }, 0), tanggal: r.tanggal || '', dibuat: r.dibuat || '', dibuat_oleh: r.dibuat_oleh || '',
    disetujui: r.disetujui || '', faktur_id: r.faktur_id || '' };
};
CC.detailSP_ = function (r, ctx) {
  var S = CC.peta(CC.env.db.all('Supplier')), o = CC.ringkasSP_(r, S), st = CC.setelanSP_(), pj = CC.apotekerPJ_(st), saya = ctx && ctx.user ? ctx.user.id : '';
  o.baris = CC.json(r.baris, []) || [];
  o.catatan = r.catatan || '';
  o.kota = r.kota || st.kota;
  o.apotek = CC.json(r.apotek, null); o.apoteker = CC.json(r.apoteker, null); o.supplierData = CC.json(r.supplier, null);
  if (!o.supplierData) { var s = S[r.supplier_id] || {}; o.supplierData = { id: r.supplier_id, nama: s.nama || '-', alamat: s.alamat || '', hp: s.hp || '' }; }
  o.kode = r.kode || ''; o.sidik = r.sidik || '';
  o.diajukan = r.diajukan || ''; o.disetujui_nama = r.disetujui_nama || ''; o.batal = r.status === 'dibatalkan' ? { alasan: r.batal_alasan || '', oleh: r.batal_oleh || '', waktu: r.batal_waktu || '' } : null;
  o.diterima = r.diterima || '';
  o.pj = pj ? { id: pj.id, nama: pj.nama } : null;
  o.boleh = {
    ubah: r.status === 'draf' || r.status === 'menunggu', ajukan: r.status === 'draf', hapus: r.status === 'draf',
    setujui: (r.status === 'draf' || r.status === 'menunggu') && !!pj && pj.id === saya,
    batal: r.status === 'menunggu' || r.status === 'disetujui', cetak: r.status === 'disetujui' || r.status === 'diterima',
    terima: r.status === 'disetujui'
  };
  return o;
};

/* Validasi & normalisasi baris SP terhadap data produk saat ini */
CC.barisSP_ = function (jenis, baris) {
  var J = CC.SP_JENIS[jenis], db = CC.env.db, f = {}, out = [], kunci = {};
  if (!Array.isArray(baris) || !baris.length) throw CC.galat('VALIDATION', 'Tambahkan minimal satu obat.', { baris: 'Kosong' });
  if (baris.length > CC.SP_MAKS_BARIS) throw CC.galat('VALIDATION', 'Maksimal ' + CC.SP_MAKS_BARIS + ' obat per Surat Pesanan.', { baris: 'Terlalu banyak' });
  baris.forEach(function (b, i) {
    var no = 'Baris ' + (i + 1), p = b.produk_id ? db.get('Produk', String(b.produk_id)) : null, jumlah = Math.round(CC.angka(b.jumlah));
    if (b.produk_id && !p) { f['b' + i] = no + ': produk tidak ditemukan.'; return; }
    var nama = CC.teks(b.nama || (p && p.nama), 100), gol = p ? p.golongan || '' : '';
    if (!nama) { f['b' + i] = no + ': nama obat wajib diisi.'; return; }
    if (J.golongan) {
      if (!p) { f['b' + i] = no + ' (' + nama + '): pilih obat dari daftar produk agar golongannya bisa diperiksa.'; return; }
      if (J.golongan.indexOf(gol) < 0) { f['b' + i] = nama + ' bergolongan ' + (gol || 'tanpa golongan') + ', bukan ' + J.golongan.join('/') + '. Pesan dengan ' + (CC.GOL_KHUSUS.indexOf(gol) > -1 ? 'SP yang sesuai.' : 'SP Reguler.'); return; }
    } else if (CC.GOL_KHUSUS.indexOf(gol) > -1) {
      f['b' + i] = nama + ' bergolongan ' + gol + ' — tidak boleh di SP Reguler. ' + (gol === 'Prekursor' ? 'Gunakan SP Prekursor.' : gol === 'OOT' ? 'Gunakan SP OOT.' : 'Golongan ini butuh SP khusus.'); return;
    }
    if (!(jumlah >= 1 && jumlah <= 99999)) { f['b' + i] = no + ' (' + nama + '): jumlah harus 1–99.999.'; return; }
    var x = { produk_id: p ? p.id : '', nama: nama, golongan: gol, zat: CC.teks(b.zat != null ? b.zat : (p && p.zat_aktif), 100), bentuk: CC.teks(b.bentuk, 40), kekuatan: CC.teks(b.kekuatan, 40),
      satuan: CC.teks(b.satuan, 30) || (p && p.satuan_dasar) || '', isi: CC.teks(b.isi, 60), jumlah: jumlah, jumlah_huruf: CC.terbilang_(jumlah), ket: CC.teks(b.ket, 80) };
    if (J.golongan) {
      var kurang = [];
      if (!x.zat) kurang.push('zat aktif'); if (!x.bentuk) kurang.push('bentuk sediaan'); if (!x.kekuatan) kurang.push('kekuatan'); if (!x.isi) kurang.push('isi kemasan');
      if (kurang.length) { f['b' + i] = nama + ': lengkapi ' + kurang.join(', ') + '.'; return; }
    }
    var k = (x.produk_id || x.nama.toLowerCase()) + '|' + x.satuan.toLowerCase();
    if (kunci[k]) { f['b' + i] = nama + ' (' + x.satuan + ') tercantum dua kali — gabungkan jumlahnya.'; return; }
    kunci[k] = 1; out.push(x);
  });
  if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
  return out;
};

/* ---------- Aksi ---------- */
CC.daftar('sp.opsi', {
  roles: ['owner'],
  fn: function (ctx) {
    var st = CC.setelanSP_(), pj = CC.apotekerPJ_(st);
    return { jenis: Object.keys(CC.SP_JENIS).map(function (k) { var J = CC.SP_JENIS[k]; return { id: k, label: J.label, judul: J.judul, golongan: J.golongan || [] }; }),
      golKhusus: CC.GOL_KHUSUS, maks: CC.SP_MAKS_BARIS,
      setelan: { apotekerId: st.apotekerId, kota: st.kota, format: st.format, hp: st.hp, apoteker: st.apoteker, sipa: st.sipa, contohNomor: CC.nomorSP_(st.format, 'prekursor', CC.tglStr(), 1) },
      pj: pj ? { id: pj.id, nama: pj.nama, email: pj.email || '' } : null, sayaPJ: !!pj && pj.id === ctx.user.id, pinAda: !!pj && pj.id === ctx.user.id && CC.env.pin.ada('SP_' + pj.id),
      kandidatPJ: CC.env.db.all('Pengguna').filter(function (u) { return u.peran === 'owner' && CC.bool(u.aktif); }).map(function (u) { return { id: u.id, nama: u.nama, email: u.email || '' }; }),
      supplier: CC.env.db.all('Supplier').filter(function (s) { return s.aktif === '' || s.aktif === undefined || CC.bool(s.aktif); }).map(function (s) { return { id: s.id, nama: s.nama, alamat: s.alamat || '', hp: s.hp || '' }; })
        .sort(function (a, b) { return a.nama.localeCompare(b.nama); }) };
  }
});
CC.daftar('sp.list', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var S = CC.peta(CC.env.db.all('Supplier')), status = p.status || 'aktif', hitung = { draf: 0, menunggu: 0, disetujui: 0, diterima: 0, dibatalkan: 0 };
    var semua = CC.env.db.all('Surat_Pesanan').map(function (r) { hitung[r.status] = (hitung[r.status] || 0) + 1; return CC.ringkasSP_(r, S); });
    var rows = semua.filter(function (r) {
      if (p.jenis && r.jenis !== p.jenis) return false;
      if (status === 'semua') return true;
      if (status === 'aktif') return r.status === 'draf' || r.status === 'menunggu' || r.status === 'disetujui';
      return r.status === status;
    }).sort(function (a, b) { return String(b.dibuat).localeCompare(String(a.dibuat)); });
    var st = CC.setelanSP_(), pj = CC.apotekerPJ_(st);
    return { sp: rows, hitung: hitung, pj: pj ? { id: pj.id, nama: pj.nama } : null, sayaPJ: !!pj && pj.id === ctx.user.id };
  }
});
CC.daftar('sp.detail', {
  roles: ['owner'],
  fn: function (ctx, p) { var r = CC.env.db.get('Surat_Pesanan', p.id); if (!r) throw CC.galat('NOT_FOUND', 'Surat Pesanan tidak ditemukan.'); return CC.detailSP_(r, ctx); }
});
CC.daftar('sp.simpan', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, ada = p.id ? db.get('Surat_Pesanan', p.id) : null, jenis = CC.SP_JENIS[p.jenis] ? p.jenis : '';
    if (p.id && !ada) throw CC.galat('NOT_FOUND', 'Surat Pesanan tidak ditemukan.');
    if (ada && ada.status !== 'draf' && ada.status !== 'menunggu') throw CC.galat('VALIDATION', 'SP yang sudah ' + CC.SP_STATUS[ada.status].toLowerCase() + ' tidak bisa diubah. Salin menjadi draf baru bila perlu.');
    if (!jenis) throw CC.galat('VALIDATION', 'Pilih jenis Surat Pesanan.', { jenis: 'Wajib' });
    var sup = p.supplier_id ? db.get('Supplier', p.supplier_id) : null;
    if (!sup) throw CC.galat('VALIDATION', 'Pilih PBF tujuan.', { supplier_id: 'Wajib' });
    var baris = CC.barisSP_(jenis, p.baris), w = CC.waktuStr(), ajukan = CC.bool(p.ajukan) && (!ada || ada.status === 'draf');
    if (ajukan && !CC.apotekerPJ_()) throw CC.galat('VALIDATION', 'Tentukan apoteker penanggung jawab dulu di Pengaturan › Surat Pesanan.');
    var row = { jenis: jenis, supplier_id: sup.id, baris: JSON.stringify(baris), catatan: CC.teks(p.catatan, 300), diubah: w };
    if (ajukan) { row.status = 'menunggu'; row.diajukan = w; }                // "Simpan & ajukan" = 1 panggilan
    if (ada) { db.update('Surat_Pesanan', ada.id, row); CC.audit(ctx, 'sp.ubah', CC.SP_JENIS[jenis].label + ' ke ' + sup.nama + ' · ' + baris.length + ' obat'); return { id: ada.id, sp: CC.detailSP_(db.get('Surat_Pesanan', ada.id), ctx) }; }
    row.id = CC.uid_('sp-', 10); row.status = ajukan ? 'menunggu' : 'draf'; row.nomor = ''; row.urut = ''; row.tanggal = ''; row.dibuat = w; row.dibuat_oleh = ctx.user.nama;
    db.insert('Surat_Pesanan', [row]); CC.audit(ctx, 'sp.buat', CC.SP_JENIS[jenis].label + ' ke ' + sup.nama + ' · ' + baris.length + ' obat');
    return { id: row.id, sp: CC.detailSP_(row, ctx) };
  }
});
CC.daftar('sp.ajukan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, r = db.get('Surat_Pesanan', p.id); if (!r) throw CC.galat('NOT_FOUND', 'Surat Pesanan tidak ditemukan.');
    if (r.status !== 'draf') throw CC.galat('VALIDATION', 'Hanya draf yang bisa diajukan.');
    if (!CC.apotekerPJ_()) throw CC.galat('VALIDATION', 'Tentukan apoteker penanggung jawab dulu di Pengaturan › Surat Pesanan.');
    CC.barisSP_(r.jenis, CC.json(r.baris, []));
    db.update('Surat_Pesanan', r.id, { status: 'menunggu', diajukan: CC.waktuStr() });
    var pjP = CC.apotekerPJ_(), supP = db.get('Supplier', r.supplier_id);
    if (CC.push_) CC.push_(ctx, { jenis: 'laporan', kunci: 'sp-' + r.id, judul: 'Surat Pesanan menunggu persetujuan', isi: ((CC.SP_JENIS[r.jenis] || {}).label || 'SP') + (supP ? ' ke ' + supP.nama : '') + ' · diajukan ' + ctx.user.nama, url: '#/supplier/sp', ke: pjP ? [pjP.id] : null });
    CC.audit(ctx, 'sp.ajukan', (CC.SP_JENIS[r.jenis] || {}).label + ' ' + r.id);
    return { id: r.id };
  }
});
CC.daftar('sp.setujui', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, st = CC.setelanSP_(), pj = CC.apotekerPJ_(st), r = db.get('Surat_Pesanan', p.id);
    if (!r) throw CC.galat('NOT_FOUND', 'Surat Pesanan tidak ditemukan.');
    if (r.status !== 'draf' && r.status !== 'menunggu') throw CC.galat('VALIDATION', 'SP ini sudah ' + (CC.SP_STATUS[r.status] || r.status).toLowerCase() + '.');
    if (!pj) throw CC.galat('VALIDATION', 'Tentukan apoteker penanggung jawab dulu di Pengaturan › Surat Pesanan.');
    if (pj.id !== ctx.user.id) throw CC.galat('FORBIDDEN', 'Hanya apoteker penanggung jawab (' + pj.nama + ') yang bisa menyetujui Surat Pesanan.');
    if (!st.apoteker || !st.sipa) throw CC.galat('VALIDATION', 'Lengkapi nama apoteker & nomor SIPA di Pengaturan › Toko & Identitas.');
    var kunci = 'sp_' + pj.id;
    CC.env.percobaan.cek(kunci);
    if (!CC.env.pin.ada('SP_' + pj.id)) throw CC.galat('VALIDATION', 'Atur PIN persetujuan dulu di Pengaturan › Surat Pesanan.');
    if (!/^\d{6}$/.test(String(p.pin || '')) || !CC.env.pin.cek('SP_' + pj.id, String(p.pin))) {
      var sisa = CC.env.percobaan.gagal(kunci);
      throw CC.galat('VALIDATION', sisa > 0 ? 'PIN persetujuan salah. Sisa ' + sisa + ' kali percobaan.' : 'PIN salah 5 kali. Persetujuan dikunci 15 menit.', { pin: 'PIN salah' });
    }
    CC.env.percobaan.reset(kunci);
    var baris = CC.barisSP_(r.jenis, CC.json(r.baris, [])), sup = db.get('Supplier', r.supplier_id) || {}, s = CC.setelan(), tanggal = CC.tglStr(), thn = tanggal.slice(0, 4);
    var urut = db.all('Surat_Pesanan').reduce(function (m, x) { return x.jenis === r.jenis && String(x.tanggal).slice(0, 4) === thn ? Math.max(m, CC.angka(x.urut)) : m; }, 0) + 1;
    var apotek = { nama: s.nama_apotek || '', alamat: s.alamat || '', telepon: s.telepon || '', izin: s.no_sia || '' };
    var apoteker = { nama: st.apoteker, sipa: st.sipa, hp: st.hp, jabatan: 'Apoteker Penanggung Jawab', user_id: pj.id };
    var supplier = { id: sup.id || r.supplier_id, nama: sup.nama || '-', alamat: sup.alamat || '', hp: sup.hp || '' };
    var nomor = CC.nomorSP_(st.format, r.jenis, tanggal, urut), kode = CC.kodeVerifikasi_(), w = CC.waktuStr();
    var beku = { status: 'disetujui', nomor: nomor, urut: urut, tanggal: tanggal, kota: st.kota, baris: JSON.stringify(baris), apotek: JSON.stringify(apotek),
      apoteker: JSON.stringify(apoteker), supplier: JSON.stringify(supplier), kode: kode, disetujui: w, disetujui_oleh: pj.id, disetujui_nama: pj.nama, diubah: w };
    beku.jenis = r.jenis; beku.sidik = CC.sidikSP_(beku); delete beku.jenis;
    db.update('Surat_Pesanan', r.id, beku);
    CC.audit(ctx, 'sp.setujui', nomor + ' · ' + supplier.nama + ' · ' + baris.length + ' obat');
    return { id: r.id, nomor: nomor, kode: kode, sp: CC.detailSP_(db.get('Surat_Pesanan', r.id), ctx) };
  }
});
CC.daftar('sp.batal', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, r = db.get('Surat_Pesanan', p.id), alasan = CC.teks(p.alasan, 200);
    if (!r) throw CC.galat('NOT_FOUND', 'Surat Pesanan tidak ditemukan.');
    if (r.status !== 'menunggu' && r.status !== 'disetujui') throw CC.galat('VALIDATION', r.status === 'draf' ? 'Draf cukup dihapus.' : 'SP ini sudah ' + (CC.SP_STATUS[r.status] || '').toLowerCase() + '.');
    if (alasan.length < 5) throw CC.galat('VALIDATION', 'Tulis alasan pembatalan (minimal 5 huruf).', { alasan: 'Wajib' });
    db.update('Surat_Pesanan', r.id, { status: 'dibatalkan', batal_alasan: alasan, batal_oleh: ctx.user.nama, batal_waktu: CC.waktuStr(), diubah: CC.waktuStr() });
    CC.audit(ctx, 'sp.batal', (r.nomor || r.id) + ': ' + alasan);
    return { id: r.id };
  }
});
CC.daftar('sp.hapus', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, r = db.get('Surat_Pesanan', p.id); if (!r) throw CC.galat('NOT_FOUND', 'Surat Pesanan tidak ditemukan.');
    if (r.status !== 'draf') throw CC.galat('VALIDATION', 'Hanya draf yang bisa dihapus. SP yang sudah diajukan/disetujui dibatalkan, bukan dihapus.');
    db.hapusJika('Surat_Pesanan', function (x) { return x.id === r.id; }); CC.audit(ctx, 'sp.hapus', 'Draf ' + r.id);
    return { id: r.id, dihapus: true };
  }
});
CC.daftar('sp.salin', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, r = db.get('Surat_Pesanan', p.id); if (!r) throw CC.galat('NOT_FOUND', 'Surat Pesanan tidak ditemukan.');
    var w = CC.waktuStr(), baris = (CC.json(r.baris, []) || []).map(function (b) { var x = Object.assign({}, b); delete x.jumlah_huruf; return x; });
    var row = { id: CC.uid_('sp-', 10), jenis: r.jenis, supplier_id: r.supplier_id, baris: JSON.stringify(baris), catatan: r.catatan || '', status: 'draf', nomor: '', urut: '', tanggal: '', dibuat: w, dibuat_oleh: ctx.user.nama, diubah: w };
    db.insert('Surat_Pesanan', [row]); CC.audit(ctx, 'sp.salin', 'Draf baru dari ' + (r.nomor || r.id));
    return { id: row.id };
  }
});
/* Dipanggil stok.masuk saat barang dari SP diterima (pembelian/barang.js) */
CC.spTerima_ = function (ctx, spId, supplierId, ref) {
  var db = CC.env.db, r = db.get('Surat_Pesanan', spId);
  if (!r || r.status !== 'disetujui' || (supplierId && r.supplier_id !== supplierId)) return false;
  db.update('Surat_Pesanan', r.id, { status: 'diterima', diterima: CC.waktuStr(), faktur_id: ref || '', diubah: CC.waktuStr() });
  CC.audit(ctx, 'sp.diterima', (r.nomor || r.id) + ' → ' + (ref || ''));
  return true;
};

/* ---------- Setelan SP & PIN persetujuan ---------- */
CC.daftar('sp.setelan.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var f = {}, ubah = {}, db = CC.env.db;
    if (p.apotekerId !== undefined) {
      var u = p.apotekerId ? db.get('Pengguna', p.apotekerId) : null;
      if (p.apotekerId && (!u || u.peran !== 'owner' || !CC.bool(u.aktif))) f.apotekerId = 'Pilih akun Owner/Apoteker yang aktif.';
      ubah.sp_apoteker_id = p.apotekerId || '';
    }
    if (p.kota !== undefined) { var k = CC.teks(p.kota, 40); if (!k) f.kota = 'Isi kota tempat SP dibuat.'; ubah.sp_kota = k; }
    if (p.format !== undefined) { var fm = CC.teks(p.format, 60); if (fm.indexOf('{no}') < 0) f.format = 'Format nomor wajib memuat {no}.'; ubah.sp_format_nomor = fm; }
    if (p.hp !== undefined) { var hp = CC.teks(p.hp, 20); if (hp && !/^[0-9+\-\s().]{8,20}$/.test(hp)) f.hp = 'Nomor telepon tidak valid.'; ubah.sp_apoteker_hp = hp; }
    if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
    var lama = CC.setelanSP_();
    CC.simpanSetelan_(ubah);
    CC.audit(ctx, 'sp.setelan', Object.keys(ubah).join(', ') + (ubah.sp_apoteker_id !== undefined && ubah.sp_apoteker_id !== lama.apotekerId ? ' · PJ → ' + ((db.get('Pengguna', ubah.sp_apoteker_id) || {}).nama || 'kosong') : ''));
    return { ok: true };
  }
});
CC.daftar('sp.pin.atur', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var pj = CC.apotekerPJ_();
    if (!pj || pj.id !== ctx.user.id) throw CC.galat('FORBIDDEN', 'Hanya apoteker penanggung jawab yang mengatur PIN persetujuannya sendiri.');
    var baru = String(p.pinBaru || ''), kunci = 'sp_' + pj.id;
    if (!/^\d{6}$/.test(baru)) throw CC.galat('VALIDATION', 'PIN harus 6 angka.', { pinBaru: '6 angka' });
    if (/^(\d)\1{5}$/.test(baru) || '0123456789'.indexOf(baru) > -1 || '9876543210'.indexOf(baru) > -1) throw CC.galat('VALIDATION', 'PIN terlalu mudah ditebak (angka sama/berurutan).', { pinBaru: 'Terlalu mudah' });
    if (CC.env.pin.ada('SP_' + pj.id)) {
      CC.env.percobaan.cek(kunci);
      if (!CC.env.pin.cek('SP_' + pj.id, String(p.pinLama || ''))) { var sisa = CC.env.percobaan.gagal(kunci); throw CC.galat('VALIDATION', 'PIN lama salah.' + (sisa > 0 ? ' Sisa ' + sisa + ' kali.' : ' Dikunci 15 menit.'), { pinLama: 'Salah' }); }
      CC.env.percobaan.reset(kunci);
    }
    CC.env.pin.set('SP_' + pj.id, baru);
    CC.audit(ctx, 'sp.pin', 'PIN persetujuan SP diatur oleh ' + pj.nama);
    return { ok: true };
  }
});
CC.daftar('sp.pin.reset', {
  roles: ['owner'],
  fn: function (ctx) {
    var pj = CC.apotekerPJ_(); if (!pj) throw CC.galat('VALIDATION', 'Belum ada apoteker penanggung jawab.');
    CC.env.pin.hapus('SP_' + pj.id); CC.env.percobaan.reset('sp_' + pj.id);
    CC.audit(ctx, 'sp.pin.reset', 'PIN persetujuan ' + pj.nama + ' dihapus oleh ' + ctx.user.nama);
    return { ok: true };
  }
});

/* ---------- Verifikasi publik (QR) ---------- */
CC.daftar('sp.verifikasi', {
  publik: true,
  fn: function (ctx, p) {
    var kode = String(p.kode || '').toUpperCase();
    if (!/^[A-Z0-9]{20}$/.test(kode)) return { valid: false, alasan: 'Kode verifikasi tidak dikenali.' };
    var r = CC.env.db.all('Surat_Pesanan').filter(function (x) { return x.kode === kode; })[0];
    if (!r || ['disetujui', 'diterima', 'dibatalkan'].indexOf(r.status) < 0) return { valid: false, alasan: 'Kode verifikasi tidak terdaftar di sistem apotek ini.' };
    var J = CC.SP_JENIS[r.jenis] || CC.SP_JENIS.reguler, ap = CC.json(r.apoteker, {}) || {};
    return { valid: true, utuh: CC.sidikSP_(r) === r.sidik, status: r.status, statusLabel: CC.SP_STATUS[r.status], jenis: r.jenis, judul: J.judul, nomor: r.nomor, tanggal: String(r.tanggal).slice(0, 10), kota: r.kota || '',
      apotek: CC.json(r.apotek, {}), apoteker: { nama: ap.nama || '', sipa: ap.sipa || '', jabatan: ap.jabatan || '' }, supplier: (function (s) { return { nama: s.nama || '', alamat: s.alamat || '' }; })(CC.json(r.supplier, {}) || {}),
      baris: (CC.json(r.baris, []) || []).map(function (b) { return { nama: b.nama, zat: b.zat, bentuk: b.bentuk, kekuatan: b.kekuatan, satuan: b.satuan, isi: b.isi, jumlah: b.jumlah, jumlah_huruf: b.jumlah_huruf, ket: b.ket }; }),
      disetujui: r.disetujui || '', batal: r.status === 'dibatalkan' ? { waktu: r.batal_waktu || '', alasan: r.batal_alasan || '' } : null, diterima: r.diterima || '', kode: r.kode, sidik: r.sidik };
  }
});
