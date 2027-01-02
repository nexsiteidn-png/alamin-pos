/* =====================================================================
 * ALAMIN POS — Logika Master Barang & Stok (BERSAMA)  · Tahap 2
 *  - Katalog untuk perangkat (offline-first): master (jarang berubah) dan stok (sering)
 *    dipisah agar penjualan tidak memaksa unduh ulang seluruh katalog.
 *  - Kasir TIDAK pernah menerima HPP, harga beli batch, atau supplier (diperiksa di server).
 *  - Stok disimpan dalam SATUAN DASAR (bilangan bulat). HPP = harga beli terakhir per satuan dasar.
 *  - Setiap perubahan stok dicatat di Log_Stok (kartu stok) beserta saldo sesudahnya.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };   // aman walau berkas dimuat tidak berurutan

// [kode, label, wajib resep bawaan, khusus (pelaporan)]
CC.GOLONGAN = [
  ['Bebas', 'Obat Bebas', false, false], ['Bebas Terbatas', 'Obat Bebas Terbatas', false, false], ['Keras', 'Obat Keras', true, false],
  ['Psikotropika', 'Psikotropika', true, true], ['Narkotika', 'Narkotika', true, true], ['Prekursor', 'Prekursor', true, true],
  ['OOT', 'Obat-Obat Tertentu', true, true], ['Alkes', 'Alat Kesehatan', false, false], ['Suplemen', 'Suplemen & Vitamin', false, false],
  ['Herbal', 'Herbal / Jamu', false, false], ['Lainnya', 'Bukan obat / lainnya', false, false]
];
/* v1.13.0 / v1.14.0: kategori yang selalu tersedia di Library. Barisnya baru ditulis ke database saat pertama kali dipakai. */
CC.NON_OBAT = { id: 'non-obat', nama: 'Non Obat', inisial: 'NO', warna: '#64748B' };
CC.KAT_BAWAAN = [[{ id: 'nasal-spray', nama: 'Nasal Spray', inisial: 'NS', warna: '#0284C7' }, /nasal|semprot\s*hidung/i], [{ id: 'inhalasi', nama: 'Inhalasi', inisial: 'IH', warna: '#2563EB' }, /inhal|nebul/i], [CC.NON_OBAT, /^non[\s-]*obat$/i]];
CC.katBawaan_ = function (id) { return CC.KAT_BAWAAN.filter(function (x) { return x[0].id === id; })[0] || null; };
CC.kategoriAda_ = function (x) { return CC.env.db.all('Kategori').filter(function (k) { return k.id === x[0].id || x[1].test(String(k.nama).trim()); })[0] || null; };
CC.kategoriNonObat_ = function () { return CC.kategoriAda_(CC.katBawaan_('non-obat')); };
CC.siapkanKategori_ = function (id) {
  var x = CC.katBawaan_(id); if (!x) return id;
  var ada = CC.kategoriAda_(x); if (ada) return ada.id;
  var urut = CC.env.db.all('Kategori').reduce(function (m, k) { return Math.max(m, CC.angka(k.urutan)); }, 0) + 1;
  CC.env.db.insert('Kategori', [Object.assign({}, x[0], { urutan: urut, aktif: true })]); return id;
};
CC.JENIS_LAPOR = { habis: 'Stok di rak habis', selisih: 'Jumlah berbeda dengan sistem', rusak: 'Kemasan rusak', kedaluwarsa: 'Ditemukan kedaluwarsa', lainnya: 'Lainnya' };

CC.peta = function (rows, kunci) { var o = {}; rows.forEach(function (r) { o[r[kunci || 'id']] = r; }); return o; };
CC.satuanDari = function (pid, semua) {
  return (semua || CC.env.db.all('Satuan_Konversi')).filter(function (s) { return s.produk_id === pid; })
    .sort(function (a, b) { return CC.angka(a.isi) - CC.angka(b.isi) || CC.angka(a.urutan) - CC.angka(b.urutan); });
};
CC.bulat = function (n, d) { var k = Math.pow(10, d || 0); return Math.round(n * k) / k; };

/* ---------- Katalog untuk perangkat ---------- */
CC.katalogMaster_ = function (peran, hanya) {            // hanya: { id produk: 1 } → sebagian saja (v1.14.0)
  var owner = peran === 'owner', sat = CC.env.db.all('Satuan_Konversi'), satPer = {};
  sat.forEach(function (s) { if (!hanya || hanya[s.produk_id]) (satPer[s.produk_id] = satPer[s.produk_id] || []).push(s); });
  var kategori = CC.env.db.all('Kategori').filter(function (k) { return owner || CC.bool(k.aktif); })
    .map(function (k) { return { id: k.id, nama: k.nama, inisial: k.inisial, warna: k.warna, urutan: CC.angka(k.urutan), aktif: CC.bool(k.aktif) }; })
    .sort(function (a, b) { return a.urutan - b.urutan; });
  if (owner) CC.KAT_BAWAAN.forEach(function (x, i) { if (!CC.kategoriAda_(x)) kategori.push(Object.assign({}, x[0], { urutan: 9990 + i, aktif: true, otomatis: true })); });
  // Sumber PBF: yang tercatat di produk; bila belum ada, supplier dari batch yang terakhir masuk (juga batch yang sudah habis)
  var sup = {}, dariBatch = {};
  if (owner) {
    CC.env.db.all('Supplier').forEach(function (s) { sup[s.id] = s; });
    CC.env.db.all('Batch').forEach(function (b) { if (!sup[b.supplier_id] || (hanya && !hanya[b.produk_id])) return; var t = String(b.tgl_masuk || ''), x = dariBatch[b.produk_id]; if (!x || t >= x[0]) dariBatch[b.produk_id] = [t, b.supplier_id]; });
  }
  var produk = CC.env.db.all('Produk').filter(function (p) { return (!hanya || hanya[p.id]) && (owner || CC.bool(p.aktif)); }).map(function (p) {
    var o = { id: p.id, kode: String(p.kode || ''), barcode: String(p.barcode || ''), nama: p.nama, zat: p.zat_aktif || '', kat: p.kategori_id, gol: p.golongan,
      dasar: p.satuan_dasar, harga: CC.angka(p.harga_jual), rak: String(p.rak || ''), min: CC.angka(p.stok_min), foto: p.foto_url || '', fav: CC.bool(p.favorit),
      resep: CC.bool(p.wajib_resep), aktif: CC.bool(p.aktif),
      satuan: (satPer[p.id] || []).sort(function (a, b) { return CC.angka(a.isi) - CC.angka(b.isi); })
        .map(function (s) { var h = CC.angka(s.harga_jual); return [s.satuan, CC.angka(s.isi), h, String(s.barcode || ''), CC.jenjangValid(s.jenjang, h), CC.hargaGolValid_(s.harga_gol, h)]; }) };
    if (owner) { o.hpp = CC.angka(p.hpp); o.diubah = p.diubah || ''; o.pbf = sup[p.pbf_id] ? p.pbf_id : (dariBatch[p.id] || [])[1] || ''; }
    return o;
  });
  var hasil = { kategori: kategori, produk: produk, golongan: CC.GOLONGAN.map(function (g) { return [g[0], g[1], g[2], g[3]]; }), hargaGol: CC.persenGolongan_(), hargaDaftar: CC.hargaDaftar(CC.setelan().harga_daftar) };
  hasil.ikon = CC.ikonKategori_(); if (owner) hasil.rak = CC.rakDaftar_();           // v1.14.0: gambar kategori unggahan & daftar nomor rak buatan sendiri
  if (owner) hasil.lokasiMasuk = CC.lokasiDari(CC.setelan().lokasi_masuk);        // v7: bawaan pilihan lokasi di form barang masuk
  if (owner) hasil.supplier = CC.env.db.all('Supplier').filter(function (s) { return CC.bool(s.aktif); }).map(function (s) { return { id: s.id, nama: s.nama, tempo: CC.angka(s.tempo_hari) }; });
  if (owner) {                                                                    // nama PBF nonaktif yang masih menjadi sumber produk (hanya untuk ditampilkan)
    var lama = {}; produk.forEach(function (p) { if (p.pbf && !CC.bool(sup[p.pbf].aktif)) lama[p.pbf] = sup[p.pbf].nama; }); hasil.supplierLama = lama;
  }
  return hasil;
};
/* Tahap 7: potongan % per golongan pelanggan (pengaturan) & harga khusus per satuan */
CC.persenGolongan_ = function () {
  var o = CC.json(CC.setelan().harga_golongan, {}) || {}, h = {};
  (CC.KAT_HARGA || []).forEach(function (k) { var v = CC.angka(o[k]); if (v > 0 && v < 100) h[k] = CC.bulat(v, 2); });
  return h;
};
CC.hargaGolValid_ = function (v, harga) {
  var o = CC.json(v, {}) || {}, h = {};
  Object.keys(o).forEach(function (k) { var x = Math.round(CC.angka(o[k])); if (x > 0 && (/^H[234]$/.test(k) || ((CC.KAT_HARGA || []).indexOf(k) > -1 && (!harga || x < harga)))) h[k] = x; });
  return h;
};
CC.katalogStok_ = function (peran, hanya) {
  var owner = peran === 'owner', stok = {}, lokasi = {};
  CC.env.db.all('Produk').forEach(function (p) { if ((!hanya || hanya[p.id]) && (owner || CC.bool(p.aktif))) stok[p.id] = CC.angka(p.stok); });
  var batch = CC.env.db.all('Batch').filter(function (b) { return CC.angka(b.sisa) > 0 && stok[b.produk_id] !== undefined; }).map(function (b) {
    var x = [b.id, b.produk_id, String(b.no_batch || ''), String(b.ed || '').slice(0, 10), CC.angka(b.sisa)];
    if (owner) x.push(CC.angka(b.hpp), String(b.tgl_masuk || '').slice(0, 10), b.supplier_id || '', CC.angka(b.jumlah_awal), b.faktur_id || '');
    if (CC.lokasiDari(b.lokasi) === 'gudang') lokasi[b.id] = 'g';            // v7: hanya baris Gudang (sisanya Etalase)
    return x;
  });
  return { stok: stok, batch: batch, lokasi: lokasi };
};
CC.daftar('katalog.versi', {
  roles: ['owner', 'kasir'],
  fn: function (ctx, p) {
    var T = CC.env.versiTab ? CC.env.versiTab() : null;                       // v1.14.0: versi tab sama → tidak perlu memuat & menghitung seluruh katalog
    if (T && p.tab && Object.keys(T).every(function (k) { return T[k] === p.tab[k]; })) return { sama: true, tab: T, waktu: CC.waktuStr() };
    var m = CC.katalogMaster_(CC.peranKatalog_(ctx.user)), s = CC.katalogStok_(CC.peranKatalog_(ctx.user));
    return { master: CC.env.hash(JSON.stringify(m)), stok: CC.env.hash(JSON.stringify(s)), tab: T || undefined, waktu: CC.waktuStr() };
  }
});
CC.daftar('katalog.master', {
  roles: ['owner', 'kasir'],
  fn: function (ctx) { return CC.masterUtuh_(CC.peranKatalog_(ctx.user)); }
});
CC.daftar('katalog.stok', {
  roles: ['owner', 'kasir'],
  fn: function (ctx) { return CC.stokUtuh_(CC.peranKatalog_(ctx.user)); }
});
CC.masterUtuh_ = function (peran) { var m = CC.katalogMaster_(peran); m.versi = CC.env.hash(JSON.stringify(m)); m.waktu = CC.waktuStr(); if (CC.env.versiTab) m.tab = CC.env.versiTab(); return m; };
CC.stokUtuh_ = function (peran) { var s = CC.katalogStok_(peran); s.versi = CC.env.hash(JSON.stringify(s)); s.waktu = CC.waktuStr(); if (CC.env.versiTab) s.tab = CC.env.versiTab(); return s; };
/* ---------- Kiriman hemat (v1.14.0) ----------
 * Sesudah menyimpan, perangkat cukup menerima produk yang berubah. Syaratnya: versi tab di perangkat (p.tab) sama dengan versi
 * tepat SEBELUM penyimpanan ini. Bila tidak (ada perubahan lain yang belum diterima), katalog dikirim utuh supaya tidak ada yang terlewat. */
CC.samaKat_ = function (a, b) { return !!a && !!b && ['P', 'B', 'S'].every(function (k) { return a[k] && a[k] === b[k]; }); };
CC.katalogUbahan_ = function (peran, pids, dari) {
  var h = {}, m, s; pids.forEach(function (id) { h[id] = 1; }); m = CC.katalogMaster_(peran, h); s = CC.katalogStok_(peran, h);
  return { pids: Object.keys(h), dari: dari, tab: CC.env.versiTab(), master: m, stok: s, waktu: CC.waktuStr() };
};
CC.daftar('katalog.ubahan', {
  roles: ['owner', 'kasir'],
  fn: function (ctx, p) {
    var peran = CC.peranKatalog_(ctx.user), j = CC.env.jejak ? CC.env.jejak() : null;
    if (j && j.pids && j.pids.length <= 1000 && CC.samaKat_(p.tab, j.dari)) return CC.katalogUbahan_(peran, j.pids, j.dari);
    return { penuh: true, master: CC.masterUtuh_(peran), stok: CC.stokUtuh_(peran) };
  }
});

/* ---------- Produk ---------- */
CC.kodeBaru_ = function (semua) {
  var maks = 0; semua.forEach(function (p) { var m = String(p.kode || '').match(/^OBT-(\d+)$/); if (m) maks = Math.max(maks, +m[1]); });
  return 'OBT-' + CC.pad(maks + 1, 4);
};
CC.daftar('produk.simpan', {
  roles: ['owner'], tulis: true, sekali: true,
  gambar: function (p) { return CC.teks(p.nama, 120) && CC.gambarSah_(p.foto, 900000) ? [p.foto, 'produk', 'produk-' + (p.id || 'baru')] : null; },
  fn: function (ctx, p) {
    var f = {}, semua = CC.env.db.all('Produk'), lama = p.id ? CC.env.db.get('Produk', p.id) : null;
    if (p.id && !lama) throw CC.galat('NOT_FOUND', 'Produk tidak ditemukan.');
    var nama = CC.teks(p.nama, 120), gol = CC.GOLONGAN.filter(function (g) { return g[0] === p.golongan; })[0];
    if (!nama) f.nama = 'Nama dagang wajib diisi.';
    var kembar = nama && semua.filter(function (x) { return x.id !== p.id && String(x.nama).trim().toLowerCase() === nama.toLowerCase(); })[0];
    if (kembar) f.nama = 'Nama ini sudah dipakai ' + (kembar.kode || 'produk lain') + '. Bila memang berbeda, tambahkan merek/pabrik, mis. "' + nama + ' (Hexpharm)".';
    if (!CC.katBawaan_(p.kategori_id) && !CC.env.db.get('Kategori', p.kategori_id)) f.kategori_id = 'Pilih kategori.';
    if (p.pbf_id && !CC.env.db.get('Supplier', p.pbf_id)) f.pbf_id = 'PBF tidak ditemukan. Muat ulang data lalu pilih lagi.';
    if (!gol) f.golongan = 'Pilih golongan obat.';
    var min = Math.floor(CC.angka(p.stok_min)); if (min < 0) f.stok_min = 'Tidak boleh negatif.';
    // satuan bertingkat (maks. 4): baris pertama = satuan dasar, isi 1
    var sat = (p.satuan || []).filter(function (s) { return s && CC.teks(s.satuan); }).slice(0, 4).map(function (s, i) {
      return { satuan: CC.teks(s.satuan, 20), isi: i === 0 ? 1 : Math.floor(CC.angka(s.isi)), harga_jual: Math.round(CC.angka(s.harga_jual)), barcode: CC.teks(s.barcode, 40),
        jenjang: (Array.isArray(s.jenjang) ? s.jenjang : []).filter(function (j) { return j && (CC.angka(j[0]) || CC.angka(j[1])); }).slice(0, 4).map(function (j) { return [Math.floor(CC.angka(j[0])), Math.round(CC.angka(j[1]))]; }),
        gol: s.harga_gol && typeof s.harga_gol === 'object' ? s.harga_gol : {} };
    });
    if (!sat.length) f.satuan = 'Minimal satu satuan (satuan dasar).';
    // v1.13.0: produk lama yang memang belum berharga boleh disimpan (kategori, golongan, nonaktif, …); harganya menyusul dan Kasir tetap menguncinya.
    // Harga yang SUDAH ada tidak boleh menjadi kosong, supaya tidak terhapus tanpa sengaja.
    var satLama = lama ? CC.satuanDari(lama.id) : [], belumHarga = !!lama && !satLama.some(function (s) { return CC.angka(s.harga_jual) > 0; });
    var nm = {};
    sat.forEach(function (s, i) {
      var k = s.satuan.toLowerCase();
      if (nm[k]) f.satuan = 'Nama satuan "' + s.satuan + '" dipakai dua kali.'; nm[k] = 1;
      if (i > 0 && !(s.isi > sat[i - 1].isi)) f.satuan = 'Isi ' + s.satuan + ' harus lebih besar dari ' + sat[i - 1].satuan + ' (dalam ' + sat[0].satuan + ').';
      if (s.harga_jual < 0) f.satuan = 'Harga jual ' + s.satuan + ' tidak boleh minus.';
      else if (!s.harga_jual && !belumHarga && !(satLama[i] && !(CC.angka(satLama[i].harga_jual) > 0))) f.satuan = satLama[i] ? 'Harga jual ' + s.satuan + ' sebelumnya Rp ' + CC.angka(satLama[i].harga_jual) + ', tidak boleh dikosongkan.' : 'Harga jual ' + s.satuan + ' wajib diisi.';
      if (!s.harga_jual && (s.jenjang.length || Object.keys(s.gol).some(function (k) { return CC.angka(s.gol[k]); }))) f.satuan = 'Isi dulu harga jual ' + s.satuan + ' sebelum harga lainnya.';
      // Tahap 7: harga grosir bertingkat — jumlah minimal naik, harga turun, di bawah harga umum
      s.jenjang.forEach(function (j, k) {
        if (!(j[0] >= 2)) f.jenjang = s.satuan + ': jumlah minimal harga grosir paling sedikit 2.';
        else if (k > 0 && !(j[0] > s.jenjang[k - 1][0])) f.jenjang = s.satuan + ': jumlah minimal grosir harus makin besar.';
        if (!(j[1] > 0)) f.jenjang = s.satuan + ': isi harga grosir.';
        else if (s.harga_jual > 0 && !(j[1] < s.harga_jual)) f.jenjang = s.satuan + ': harga grosir harus lebih murah dari harga umum Rp ' + s.harga_jual + '.';
        else if (k > 0 && !(j[1] <= s.jenjang[k - 1][1])) f.jenjang = s.satuan + ': harga grosir untuk jumlah lebih besar tidak boleh lebih mahal.';
      });
      var gol = {};
      Object.keys(s.gol).forEach(function (k) {
        var v = Math.round(CC.angka(s.gol[k])); if (!v) return;
        if (/^H[234]$/.test(k)) { if (v < 0) f.harga_gol = s.satuan + ': Harga ' + k.charAt(1) + ' tidak boleh minus.'; else gol[k] = v; }        // v1.22.0
        else if ((CC.KAT_HARGA || []).indexOf(k) < 0) f.harga_gol = 'Golongan harga "' + k + '" tidak dikenal.';
        else if (v < 0 || (s.harga_jual > 0 && v >= s.harga_jual)) f.harga_gol = s.satuan + ': harga ' + k + ' harus lebih murah dari harga umum.';
        else gol[k] = v;
      });
      s.gol = gol;
    });
    // barcode unik di semua produk & satuan
    var barcode = CC.teks(p.barcode, 40), pakai = {};
    semua.forEach(function (x) { if (x.id !== p.id && x.barcode) pakai[String(x.barcode)] = x.nama; });
    CC.env.db.all('Satuan_Konversi').forEach(function (s) { if (s.produk_id !== p.id && s.barcode) pakai[String(s.barcode)] = (CC.env.db.get('Produk', s.produk_id) || {}).nama; });
    if (barcode && pakai[barcode]) f.barcode = 'Barcode sudah dipakai ' + pakai[barcode] + '.';
    sat.forEach(function (s) { if (s.barcode && pakai[s.barcode]) f.satuan = 'Barcode ' + s.barcode + ' sudah dipakai ' + pakai[s.barcode] + '.'; });
    var kode = CC.teks(p.kode, 30) || (lama ? lama.kode : CC.kodeBaru_(semua));
    if (semua.some(function (x) { return x.id !== p.id && String(x.kode) === kode; })) f.kode = 'Kode sudah dipakai produk lain.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Periksa kembali data produk.', f);

    var now = CC.waktuStr(), id = lama ? lama.id : /^p-[a-z0-9]{8,20}$/.test(String(p.id_baru || '')) && !CC.env.db.get('Produk', p.id_baru) ? p.id_baru : 'p-' + CC.env.uuid().slice(0, 8); p.kategori_id = CC.siapkanKategori_(p.kategori_id);
    var data = { kode: kode, barcode: barcode, nama: nama, zat_aktif: CC.teks(p.zat_aktif, 160), kategori_id: p.kategori_id, golongan: gol[0],
      satuan_dasar: sat[0].satuan, harga_jual: sat[0].harga_jual, rak: CC.rakRapi_(p.rak), stok_min: min, favorit: CC.bool(p.favorit),
      wajib_resep: p.wajib_resep === undefined ? gol[2] : CC.bool(p.wajib_resep) || gol[3], aktif: p.aktif === undefined ? true : CC.bool(p.aktif), diubah: now };
    if (p.pbf_id !== undefined) data.pbf_id = p.pbf_id || '';
    if (p.foto === '__HAPUS__') data.foto_url = '';
    else if (p.foto) {
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(p.foto)) throw CC.galat('VALIDATION', 'Foto harus PNG, JPG, atau WEBP.', { foto: 'Format tidak didukung.' });
      if (p.foto.length > 900000) throw CC.galat('VALIDATION', 'Foto terlalu besar.', { foto: 'Maks. ±600 KB setelah dikompres.' });
      data.foto_url = CC.simpanGambar_(p.foto, 'produk', 'produk-' + id).url || (lama ? lama.foto_url : '');
    }
    if (lama) CC.env.db.update('Produk', id, data);
    else {
      data.id = id; data.hpp = 0; data.stok = 0; data.dibuat = now; if (data.foto_url === undefined) data.foto_url = '';
      CC.env.db.insert('Produk', [data]);
    }
    // satuan: perbarui baris lama di tempat, tambah yang baru; hapus kelebihan hanya bila jumlah berkurang
    var lamaSat = CC.satuanDari(id);
    sat.forEach(function (s, i) {
      var row = { produk_id: id, satuan: s.satuan, isi: s.isi, harga_jual: s.harga_jual, barcode: s.barcode, urutan: i + 1,
        jenjang: s.jenjang.length ? JSON.stringify(s.jenjang) : '', harga_gol: Object.keys(s.gol).length ? JSON.stringify(s.gol) : '' };
      if (lamaSat[i]) CC.env.db.update('Satuan_Konversi', lamaSat[i].id, row);
      else { row.id = 'sk-' + CC.env.uuid().slice(0, 8); CC.env.db.insert('Satuan_Konversi', [row]); }
    });
    if (lamaSat.length > sat.length) {
      var buang = {}; lamaSat.slice(sat.length).forEach(function (s) { buang[s.id] = 1; });
      CC.env.db.hapusJika('Satuan_Konversi', function (r) { return buang[r.id]; });
    }
    CC.audit(ctx, lama ? 'produk.ubah' : 'produk.tambah', nama + ' (' + kode + ')');
    return { id: id, kode: kode };
  }
});
CC.daftar('produk.aktif', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var x = CC.env.db.get('Produk', p.id); if (!x) throw CC.galat('NOT_FOUND', 'Produk tidak ditemukan.');
    CC.env.db.update('Produk', p.id, { aktif: CC.bool(p.aktif), diubah: CC.waktuStr() });
    CC.audit(ctx, 'produk.aktif', x.nama + (CC.bool(p.aktif) ? ' diaktifkan' : ' dinonaktifkan'));
    return { id: p.id, aktif: CC.bool(p.aktif) };
  }
});
/* Sumber PBF satu produk (v1.13.0). Barang masuk dengan supplier mengisinya otomatis; aksi ini untuk mengisi / membetulkan sendiri. */
CC.daftar('produk.pbf', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, pr = db.get('Produk', p.produk_id), sid = String(p.supplier_id || ''), baru = CC.teks(p.nama_baru, 100);
    if (!pr) throw CC.galat('NOT_FOUND', 'Produk tidak ditemukan. Muat ulang data lalu coba lagi.');
    if (baru) {
      var ada = db.all('Supplier').filter(function (s) { return String(s.nama).trim().toLowerCase() === baru.toLowerCase(); })[0];
      if (ada && !CC.bool(ada.aktif)) throw CC.galat('VALIDATION', ada.nama + ' sudah ada, tetapi nonaktif. Aktifkan dulu di menu Supplier.', { nama_baru: 'Nonaktif.' });
      if (!ada && !CC.punyaIzin_(ctx.user, 'pembelian')) throw CC.galat('FORBIDDEN', 'Akun Anda belum diberi izin menambah supplier. Pilih PBF yang sudah ada.');
      sid = ada ? ada.id : CC.A['supplier.simpan'].fn(ctx, { nama: baru }).id;
    } else if (sid && !db.get('Supplier', sid)) throw CC.galat('VALIDATION', 'PBF tidak ditemukan. Muat ulang data lalu pilih lagi.', { supplier_id: 'Tidak ditemukan.' });
    db.update('Produk', pr.id, { pbf_id: sid, diubah: CC.waktuStr() });
    var nama = sid ? db.get('Supplier', sid).nama : '';
    CC.audit(ctx, 'produk.pbf', pr.nama + ' (' + pr.kode + '): ' + (nama || 'dikosongkan'));
    return { produk_id: pr.id, supplier_id: sid, nama: nama };
  }
});
/* ---------- Ubah banyak produk sekaligus (v1.14.0): rak, kategori, golongan, PBF, aktif ---------- */
CC.daftar('produk.massal', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, u = p.ubah || {}, d = {}, ket = [], ids = (Array.isArray(p.ids) ? p.ids : []).filter(function (x, i, a) { return a.indexOf(x) === i; });
    if (!ids.length) throw CC.galat('VALIDATION', 'Pilih produknya dulu.');
    if (ids.length > 500) throw CC.galat('VALIDATION', 'Maksimal 500 produk sekali simpan.');
    if (u.rak !== undefined) { d.rak = CC.rakRapi_(u.rak); ket.push('rak ' + (d.rak || 'dikosongkan')); }
    if (u.kategori_id !== undefined) {
      if (!CC.katBawaan_(u.kategori_id) && !db.get('Kategori', u.kategori_id)) throw CC.galat('VALIDATION', 'Kategori tidak ditemukan.');
      d.kategori_id = CC.siapkanKategori_(u.kategori_id); ket.push('kategori ' + db.get('Kategori', d.kategori_id).nama);
    }
    if (u.golongan !== undefined) { var g = CC.GOLONGAN.filter(function (x) { return x[0] === u.golongan; })[0]; if (!g) throw CC.galat('VALIDATION', 'Golongan tidak dikenal.'); d.golongan = g[0]; ket.push('golongan ' + g[1]);
      if (u.wajib_resep !== 'tetap' || g[3] || !g[2]) d.wajib_resep = g[3] ? true : !g[2] ? false : u.wajib_resep === undefined ? g[2] : CC.bool(u.wajib_resep); }            // v1.17.0: 'tetap' = tanda resep tiap obat tidak diubah
    if (u.pbf_id !== undefined) { if (u.pbf_id && !db.get('Supplier', u.pbf_id)) throw CC.galat('VALIDATION', 'PBF tidak ditemukan.'); d.pbf_id = u.pbf_id || ''; ket.push('PBF ' + (u.pbf_id ? db.get('Supplier', u.pbf_id).nama : 'dikosongkan')); }
    if (u.zat_aktif !== undefined) { d.zat_aktif = CC.teks(u.zat_aktif, 160); ket.push('kandungan ' + (d.zat_aktif || 'dikosongkan')); }                     // v1.16.0
    if (u.aktif !== undefined) { d.aktif = CC.bool(u.aktif); ket.push(d.aktif ? 'diaktifkan' : 'dinonaktifkan'); }
    if (!ket.length) throw CC.galat('VALIDATION', 'Pilih apa yang mau diubah.');
    ids.forEach(function (id) { if (!db.get('Produk', id)) throw CC.galat('NOT_FOUND', 'Ada produk yang tidak ditemukan. Muat ulang data lalu coba lagi.'); });
    d.diubah = CC.waktuStr(); ids.forEach(function (id) { db.update('Produk', id, Object.assign({}, d)); });
    CC.audit(ctx, 'produk.massal', ids.length + ' produk: ' + ket.join(', '));
    return { n: ids.length, ubah: ket };
  }
});
/* ---------- Nomor rak buatan sendiri & gambar kategori (v1.14.0) — disimpan di Pengaturan, tanpa mengubah struktur tabel ---------- */
CC.rakRapi_ = function (v) { return CC.teks(v, 20).toUpperCase().replace(/\s*-\s*/g, '-').replace(/^([A-Z]{1,2})[\s.]*(\d+)$/, '$1-$2'); };      // "a1" / "A 1" → "A-1"
CC.rakDaftar_ = function () { var d = CC.json(CC.setelan().rak_daftar, []); return Array.isArray(d) ? d.map(String) : []; };
CC.ikonKategori_ = function () { var d = CC.json(CC.setelan().ikon_kategori, {}); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; };
CC.daftar('rak.simpan', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var d = CC.rakDaftar_(), db = CC.env.db, pakai = {}, ket = '';
    db.all('Produk').forEach(function (x) { var r = String(x.rak || '').trim(); if (r) (pakai[r] = pakai[r] || []).push(x.id); });
    if (Array.isArray(p.tambah)) {
      var baru = p.tambah.slice(0, 200).map(CC.rakRapi_).filter(function (r, i, a) { return r && a.indexOf(r) === i && d.indexOf(r) < 0; });
      if (!p.tambah.some(function (r) { return CC.rakRapi_(r); })) throw CC.galat('VALIDATION', 'Tulis nomor raknya, mis. A-1.');
      d = d.concat(baru); ket = 'tambah ' + baru.join(', ');
    } else if (p.dari && p.ke !== undefined) {
      var dari = String(p.dari).trim(), ke = CC.rakRapi_(p.ke);
      if (!ke) throw CC.galat('VALIDATION', 'Tulis nomor rak yang baru.');
      if (ke !== dari && (pakai[ke] || d.indexOf(ke) > -1)) throw CC.galat('VALIDATION', 'Rak ' + ke + ' sudah ada.');
      if (!pakai[dari] && d.indexOf(dari) < 0) throw CC.galat('NOT_FOUND', 'Rak itu tidak ditemukan. Muat ulang data lalu coba lagi.');
      d = d.indexOf(dari) > -1 ? d.map(function (r) { return r === dari ? ke : r; }) : d.concat([ke]);
      (pakai[dari] || []).forEach(function (id) { db.update('Produk', id, { rak: ke, diubah: CC.waktuStr() }); });
      ket = dari + ' → ' + ke + ' (' + (pakai[dari] || []).length + ' produk)';
    } else if (p.hapus) {
      var h = String(p.hapus).trim();
      if (pakai[h]) throw CC.galat('VALIDATION', 'Rak ' + h + ' masih dipakai ' + pakai[h].length + ' produk. Pindahkan dulu produknya.');
      d = d.filter(function (r) { return r !== h; }); ket = 'hapus ' + h;
    } else throw CC.galat('VALIDATION', 'Tulis nomor raknya, mis. A-1.');
    if (d.length > 1000) throw CC.galat('VALIDATION', 'Maksimal 1.000 nomor rak.');
    CC.simpanSetelan_({ rak_daftar: JSON.stringify(d) }); CC.audit(ctx, 'rak.simpan', ket);
    return { rak: d };
  }
});
CC.IKON_KHUSUS = { _semua: 'Semua item', _diskon: 'Diskon', _fav: 'Favorit' };
CC.daftar('kategori.ikon', {
  roles: ['owner'], tulis: true, sekali: true,
  gambar: function (p) { return CC.gambarSah_(p.gambar, 700000) ? [p.gambar, 'produk', 'ikon-' + String(p.id || '').replace(/[^\w-]/g, ''), 256] : null; },
  fn: function (ctx, p) {
    var id = String(p.id || ''), d = CC.ikonKategori_(), kat = CC.env.db.get('Kategori', id), bw = CC.katBawaan_(id), nama = CC.IKON_KHUSUS[id] || (kat && kat.nama) || (bw && bw[0].nama);
    if (!nama) throw CC.galat('NOT_FOUND', 'Kategori tidak ditemukan.');
    if (p.gambar === '__HAPUS__') delete d[id];
    else {
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(String(p.gambar || ''))) throw CC.galat('VALIDATION', 'Gambar harus PNG, JPG, atau WEBP.');
      if (p.gambar.length > 700000) throw CC.galat('VALIDATION', 'Gambarnya terlalu besar.');
      var u = CC.simpanGambar_(p.gambar, 'produk', 'ikon-' + id.replace(/[^\w-]/g, ''), 256).url;
      if (!u) throw CC.galat('SERVER', 'Folder gambar di Google Drive belum siap. Hubungi pemasang aplikasi.');
      d[id] = u;
    }
    CC.simpanSetelan_({ ikon_kategori: JSON.stringify(d) }); CC.audit(ctx, 'kategori.ikon', nama + (d[id] ? ': gambar baru' : ': gambar bawaan'));
    return { id: id, ikon: d[id] || '' };
  }
});
CC.inisialKategori = function (nama) {
  var k = String(nama || '').trim().split(/[\s&\/-]+/).filter(Boolean);
  return ((k[0] || '?')[0] + (k[1] ? k[1][0] : (k[0] || '')[1] || '')).toUpperCase();
};
CC.daftar('kategori.simpan', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var nama = CC.teks(p.nama, 40), f = {}, semua = CC.env.db.all('Kategori');
    if (!nama) f.nama = 'Nama kategori wajib diisi.';
    if (semua.some(function (k) { return k.id !== p.id && String(k.nama).toLowerCase() === nama.toLowerCase(); })) f.nama = 'Kategori ini sudah ada.';
    var warna = /^#[0-9a-fA-F]{6}$/.test(String(p.warna || '')) ? p.warna.toUpperCase() : '#F97316';
    var inisial = (CC.teks(p.inisial, 2) || CC.inisialKategori(nama)).toUpperCase();
    if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Periksa kembali kategori.', f);
    if (p.id) {
      p.id = CC.siapkanKategori_(p.id);
      if (!CC.env.db.get('Kategori', p.id)) throw CC.galat('NOT_FOUND', 'Kategori tidak ditemukan.');
      var aktif = p.aktif === undefined ? true : CC.bool(p.aktif);
      if (!aktif && CC.env.db.all('Produk').some(function (x) { return x.kategori_id === p.id && CC.bool(x.aktif); })) throw CC.galat('VALIDATION', 'Masih ada produk aktif di kategori ini. Pindahkan dulu produknya.');
      CC.env.db.update('Kategori', p.id, { nama: nama, inisial: inisial, warna: warna, aktif: aktif });
    } else {
      var urut = semua.reduce(function (m, k) { return Math.max(m, CC.angka(k.urutan)); }, 0) + 1;
      p.id = 'k-' + CC.env.uuid().slice(0, 6);
      CC.env.db.insert('Kategori', [{ id: p.id, nama: nama, inisial: inisial, warna: warna, urutan: urut, aktif: true }]);
    }
    CC.audit(ctx, 'kategori.simpan', nama);
    return { id: p.id };
  }
});

/* ---------- Stok: barang masuk ---------- */
/* v1.7.0: data yang dicatat saat offline diberi keterangan waktu pencatatannya di kartu stok */
CC.ketLuring_ = function (p) { return p && p.luring && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(p.waktu || '')) ? ' · dicatat offline ' + p.waktu : ''; };
CC.logStok_ = function (ctx, row) {
  row.id = 'ls-' + CC.env.uuid().slice(0, 10); row.waktu = row.waktu || CC.waktuStr(); row.pelaku = ctx.user.nama || ctx.user.id; row.outlet = 'PUSAT';
  CC.env.db.append('Log_Stok', [row]);
};
CC.daftar('stok.masuk', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    if (p.faktur && CC.teks(p.faktur.no_faktur) && !CC.punyaIzin_(ctx.user, 'pembelian')) throw CC.galat('FORBIDDEN', 'Akun Anda boleh menginput stok, tetapi belum diberi akses mencatat faktur PBF.');   // v1.7.0
    if ((p.item || []).length > 200) throw CC.galat('VALIDATION', 'Maksimal 200 barang sekali simpan. Bagi menjadi beberapa kali.');
    var item = p.item || [], hari = CC.tglStr(), f = {}, galatBaris = [], luring = CC.ketLuring_(p);
    var lokasi = p.lokasi === 'etalase' || p.lokasi === 'gudang' ? p.lokasi : CC.lokasiDari(CC.setelan().lokasi_masuk);     // v7
    if (!item.length) throw CC.galat('VALIDATION', 'Tambahkan minimal satu barang.');
    if (p.supplier_id && !CC.env.db.get('Supplier', p.supplier_id)) f.supplier_id = 'Supplier tidak ditemukan.';
    // Tahap 4: penerimaan barang sekaligus faktur pembelian (opsional)
    var fotoF = p.faktur && Array.isArray(p.faktur.foto) ? p.faktur.foto.filter(function (x) { return /^[\w-]{6,120}$/.test(String(x)); }).slice(0, CC.AI_FOTO_MAKS || 4) : [];
    var fk = p.faktur && CC.teks(p.faktur.no_faktur) ? p.faktur : null, noF = fk ? CC.teks(fk.no_faktur, 40).toUpperCase() : '', sup = p.supplier_id ? CC.env.db.get('Supplier', p.supplier_id) : null;
    var tglF = fk ? String(fk.tanggal || hari).slice(0, 10) : '', jtF = '';
    if (fk) {
      if (!p.supplier_id) f.supplier_id = 'Pilih supplier (PBF) pengirim faktur.';
      else if (CC.env.db.all('Faktur_Pembelian').some(function (x) { return x.supplier_id === p.supplier_id && String(x.no_faktur).toUpperCase() === noF; })) f.no_faktur = 'Faktur ' + noF + ' dari supplier ini sudah pernah dicatat.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tglF) || tglF > hari) f.tanggal_faktur = 'Tanggal faktur tidak valid (tidak boleh setelah hari ini).';
      jtF = /^\d{4}-\d{2}-\d{2}$/.test(String(fk.jatuh_tempo || '')) ? String(fk.jatuh_tempo).slice(0, 10) : CC.tambahHari(tglF || hari, sup ? CC.angka(sup.tempo_hari) : 0);
      if (jtF < tglF) f.jatuh_tempo = 'Jatuh tempo tidak boleh sebelum tanggal faktur.';
      if (CC.angka(fk.diskon) < 0) f.diskon = 'Diskon tidak boleh negatif.';
      if (CC.angka(fk.ppn_persen) < 0 || CC.angka(fk.ppn_persen) > 100) f.ppn_persen = 'PPN 0–100%.';
    }
    var satAll = CC.env.db.all('Satuan_Konversi');
    var siap = item.map(function (it, i) {
      var pr = CC.env.db.get('Produk', it.produk_id), no = i + 1;
      if (!pr) { galatBaris.push('Baris ' + no + ': pilih produk.'); return null; }
      var sat = CC.satuanDari(pr.id, satAll).filter(function (s) { return s.satuan === it.satuan; })[0];
      var qty = Math.floor(CC.angka(it.qty)), harga = CC.angka(it.harga_beli), ed = String(it.ed || '').slice(0, 10), nb = CC.teks(it.no_batch, 40).toUpperCase();
      var dk = [it.d1, it.d2, it.d3].map(function (d) { return CC.bulat(CC.angka(d), 2); });                   // v7: diskon bertingkat D1–D3 (%)
      if (dk.some(function (d) { return d < 0 || d >= 100; })) galatBaris.push('Baris ' + no + ' (' + pr.nama + '): diskon D1–D3 harus 0–99%.');
      if (!sat) galatBaris.push('Baris ' + no + ' (' + pr.nama + '): satuan tidak dikenal.');
      if (!(qty > 0)) galatBaris.push('Baris ' + no + ' (' + pr.nama + '): jumlah harus lebih dari 0.');
      if (harga < 0) galatBaris.push('Baris ' + no + ' (' + pr.nama + '): harga beli tidak boleh negatif.');
      if (ed && !/^\d{4}-\d{2}-\d{2}$/.test(ed)) galatBaris.push('Baris ' + no + ' (' + pr.nama + '): format tanggal ED salah.');
      else if (ed && ed <= hari) galatBaris.push('Baris ' + no + ' (' + pr.nama + '): ED ' + ed + ' sudah lewat / hari ini — barang tidak boleh diterima.');
      if (!ed && ['Alkes', 'Lainnya'].indexOf(pr.golongan) < 0) galatBaris.push('Baris ' + no + ' (' + pr.nama + '): tanggal kedaluwarsa wajib untuk obat.');
      if (!nb && ed) galatBaris.push('Baris ' + no + ' (' + pr.nama + '): nomor batch wajib diisi.');
      var fd = CC.faktorDiskon(dk[0], dk[1], dk[2]);
      return sat ? { pr: pr, isi: CC.angka(sat.isi), qty: qty, harga: harga, dk: dk, net: CC.netBaris(qty, harga, dk[0], dk[1], dk[2]), qtyDasar: qty * CC.angka(sat.isi),
        hppDasar: CC.bulat(harga * fd / CC.angka(sat.isi), 2), ed: ed, nb: nb || 'NON-BATCH', satuan: sat.satuan } : null;
    });
    if (galatBaris.length || Object.keys(f).length) throw CC.galat('VALIDATION', galatBaris[0] || f[Object.keys(f)[0]] || 'Periksa kembali isian.', Object.assign(f, { item: galatBaris.join('\n') }));
    var ref = 'MSK-' + hari.replace(/-/g, '') + '-' + CC.waktuStr().slice(11).replace(':', ''), batchAll = CC.env.db.all('Batch'), total = 0;
    // Faktur: diskon baris D1–D3 (v7) lalu diskon faktur & PPN dibagi rata ke HPP (modal sebenarnya per unit)
    // subtotal = Σ qty×harga (kotor) · diskon = potongan baris + diskon faktur · total = subtotal − diskon + PPN
    var subF = 0, dkF = 0, ppnF = 0, totF = 0, faktor = 1, fakturId = '', netF = 0;
    if (fk) {
      siap.forEach(function (x) { subF += x.qty * x.harga; netF += x.net; });
      subF = Math.round(subF); var dkFaktur = Math.min(netF, Math.round(CC.angka(fk.diskon)));
      dkF = subF - netF + dkFaktur; ppnF = Math.round((netF - dkFaktur) * CC.angka(fk.ppn_persen) / 100); totF = subF - dkF + ppnF;
      faktor = netF > 0 ? totF / netF : 1; fakturId = CC.uid_('f-', 8);
      siap.forEach(function (x) { x.hargaSatuan = x.harga; x.hppDasar = CC.bulat(x.qty ? x.net / (x.qty * x.isi) * faktor : 0, 2); });
    }
    siap.forEach(function (x) {
      var b = batchAll.filter(function (b) { return b.produk_id === x.pr.id && String(b.no_batch).toUpperCase() === x.nb && String(b.ed || '').slice(0, 10) === x.ed && CC.lokasiDari(b.lokasi) === lokasi; })[0];
      if (b) CC.env.db.update('Batch', b.id, { sisa: CC.angka(b.sisa) + x.qtyDasar, jumlah_awal: CC.angka(b.jumlah_awal) + x.qtyDasar, hpp: x.hppDasar, tgl_masuk: hari, supplier_id: p.supplier_id || b.supplier_id, faktur_id: fakturId || b.faktur_id });
      else {
        b = { id: 'b-' + CC.env.uuid().slice(0, 8), produk_id: x.pr.id, no_batch: x.nb, ed: x.ed, jumlah_awal: x.qtyDasar, sisa: x.qtyDasar, tgl_masuk: hari, supplier_id: p.supplier_id || '', faktur_id: fakturId, hpp: x.hppDasar, outlet: 'PUSAT', lokasi: lokasi };
        CC.env.db.insert('Batch', [b]); batchAll.push(b);
      }
      var stokBaru = CC.angka(x.pr.stok) + x.qtyDasar;
      CC.env.db.update('Produk', x.pr.id, p.supplier_id ? { stok: stokBaru, hpp: x.hppDasar, diubah: CC.waktuStr(), pbf_id: p.supplier_id } : { stok: stokBaru, hpp: x.hppDasar, diubah: CC.waktuStr() });    // HPP = harga beli terakhir
      CC.logStok_(ctx, { produk_id: x.pr.id, batch_id: b.id, jenis: 'masuk', qty: x.qtyDasar, saldo: stokBaru, referensi: ref,
        catatan: x.qty + ' ' + x.satuan + ' @ Rp ' + Math.round(x.hppDasar * x.isi) + ' · ' + CC.LOKASI[lokasi] + (fk ? ' · Faktur ' + noF : '') + (p.catatan ? ' · ' + CC.teks(p.catatan, 120) : '') + luring });
      total += x.qtyDasar * x.hppDasar; x.batchId = b.id;
    });
    if (fk) {
      var lunas = fk.lunas === true || fk.lunas === 'true', w = CC.waktuStr();
      CC.env.db.insert('Faktur_Pembelian', [{ id: fakturId, no_faktur: noF, supplier_id: p.supplier_id, tanggal: tglF, jatuh_tempo: jtF, subtotal: subF, diskon: dkF, ppn: ppnF, total: totF,
        status_bayar: lunas ? 'Lunas' : 'Belum Lunas', dibayar: lunas ? totF : 0, catatan: CC.teks(fk.catatan || p.catatan, 200), dibuat_oleh: ctx.user.nama, retur: 0, ref_stok: ref, diubah: w,
        rincian: JSON.stringify(siap.map(function (x) { return [x.pr.id, x.pr.nama, x.satuan, x.qty, x.hargaSatuan, x.nb, x.ed, x.batchId, x.dk[0], x.dk[1], x.dk[2]]; })),
        foto: fotoF.length ? JSON.stringify(fotoF) : '', sumber: fotoF.length ? 'foto' : 'manual' }]);
      if (fotoF.length) CC.ingatAlias_(p.supplier_id, p.alias);       // 1.3.1: ingat padanan nama barang PBF → produk
      if (lunas) CC.env.db.insert('Bayar_Faktur', [{ id: CC.uid_('bf-', 8), faktur_id: fakturId, supplier_id: p.supplier_id, tanggal: tglF, nominal: totF,
        metode: CC.teks(fk.metode, 30) || 'Tunai', catatan: 'Dibayar saat barang diterima', pencatat: ctx.user.nama, dibuat: w }]);
    }
    var spOk = p.sp_id && CC.spTerima_ ? CC.spTerima_(ctx, String(p.sp_id), p.supplier_id, fakturId || ref) : false;   // Tahap 6: barang dari Surat Pesanan
    CC.audit(ctx, 'stok.masuk', ref + ': ' + siap.length + ' barang' + (fk ? ' · faktur ' + noF + ' Rp ' + totF : ''));
    return { referensi: ref, baris: siap.length, nilai: Math.round(total), faktur_id: fakturId, faktur_total: totF, sp_diterima: spOk, lokasi: lokasi };
  }
});

/* ---------- Stok opname (penyesuaian stok fisik per batch) ---------- */
CC.daftar('stok.opname', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var item = p.item || [], ubah = [], nilai = 0, P = {};
    if (!item.length) throw CC.galat('VALIDATION', 'Belum ada batch yang dihitung.');
    if (item.length > 400) throw CC.galat('VALIDATION', 'Maksimal 400 batch sekali simpan. Muat ulang aplikasi (versi baru mengirimnya bertahap), lalu simpan lagi.');   // v1.12.0: dulu sisanya terbuang diam-diam
    item.forEach(function (it) {
      var b = CC.env.db.get('Batch', it.batch_id), fisik = Math.floor(CC.angka(it.fisik));
      if (!b) throw CC.galat('VALIDATION', 'Batch ' + it.batch_id + ' tidak ditemukan. Muat ulang data lalu coba lagi.');
      if (fisik < 0 || String(it.fisik) === '' || it.fisik === null) throw CC.galat('VALIDATION', 'Jumlah fisik tidak boleh kosong atau negatif.');
      // Offline: selisih dihitung terhadap stok yang terlihat SAAT menghitung, lalu diterapkan ke stok terkini —
      // penjualan yang terjadi di perangkat lain di antaranya tidak ikut terhapus.
      var kini = CC.angka(b.sisa), acuan = p.luring && it.sistem !== undefined && it.sistem !== null && it.sistem !== '' ? CC.angka(it.sistem) : kini;
      var sel = Math.max(-kini, fisik - acuan);
      if (sel !== 0) ubah.push({ b: b, fisik: kini + sel, sel: sel });
    });
    var ref = 'OPN-' + CC.tglStr().replace(/-/g, '') + '-' + CC.waktuStr().slice(11).replace(':', '');
    ubah.forEach(function (u) {
      var pr = P[u.b.produk_id] || (P[u.b.produk_id] = CC.env.db.get('Produk', u.b.produk_id));
      var stokBaru = CC.angka(pr.stok) + u.sel; pr.stok = stokBaru;
      CC.env.db.update('Batch', u.b.id, { sisa: u.fisik });
      CC.env.db.update('Produk', pr.id, { stok: stokBaru, diubah: CC.waktuStr() });
      CC.logStok_(ctx, { produk_id: pr.id, batch_id: u.b.id, jenis: 'opname', qty: u.sel, saldo: stokBaru, referensi: ref, catatan: 'Sistem ' + (u.fisik - u.sel) + ' → fisik ' + u.fisik + (p.catatan ? ' · ' + CC.teks(p.catatan, 120) : '') + CC.ketLuring_(p) });
      nilai += u.sel * CC.angka(pr.hpp);
    });
    var row = { id: ref, tanggal: CC.waktuStr(), pelaku: ctx.user.nama, item_dihitung: item.length, item_selisih: ubah.length, nilai_selisih: Math.round(nilai), catatan: CC.teks(p.catatan, 200) };
    CC.env.db.insert('Opname', [row]);
    CC.audit(ctx, 'stok.opname', ref + ': ' + item.length + ' dihitung, ' + ubah.length + ' selisih');
    return row;
  }
});

/* ---------- Koreksi stok satu produk (v1.12.0) ----------
 * Untuk membetulkan stok yang salah tanpa opname penuh. Jumlah diisi dalam satuan apa pun milik produk (terkecil s.d. terbesar)
 * dan dihitung server ke satuan dasar. Selalu mengenai SATU batch; produk yang belum punya batch dibuatkan batch baru.
 * p: { produk_id, batch_id | '' (batch baru: no_batch, ed, lokasi), cara: jadikan|tambah|kurangi, jumlah: [[satuan, n], …], sistem, alasan, catatan } */
CC.KOREKSI_ALASAN = ['Salah input / salah hitung', 'Barang rusak / pecah', 'Barang hilang', 'Barang ditemukan / lebih', 'Dipakai sendiri', 'Lainnya'];
CC.daftar('stok.koreksi', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, pr = db.get('Produk', p.produk_id), hari = CC.tglStr(), cara = String(p.cara || ''), alasan = CC.teks(p.alasan, 60), cat = CC.teks(p.catatan, 160);
    if (!pr) throw CC.galat('NOT_FOUND', 'Produk tidak ditemukan. Muat ulang data lalu coba lagi.');
    if (['jadikan', 'tambah', 'kurangi'].indexOf(cara) < 0) throw CC.galat('VALIDATION', 'Pilih cara koreksinya.');
    if (CC.KOREKSI_ALASAN.indexOf(alasan) < 0) throw CC.galat('VALIDATION', 'Pilih alasan koreksi.', { alasan: 'Wajib dipilih.' });
    if (alasan === 'Lainnya' && cat.length < 3) throw CC.galat('VALIDATION', 'Tulis keterangan untuk alasan "Lainnya".', { catatan: 'Wajib diisi.' });
    var isi = {}, total = 0, ket = [], terisi = 0, dasar = String(pr.satuan_dasar || '');
    CC.satuanDari(pr.id).forEach(function (s) { isi[s.satuan] = CC.angka(s.isi); });
    (Array.isArray(p.jumlah) ? p.jumlah : []).slice(0, 8).forEach(function (j) {
      if (!j || j[1] === '' || j[1] === null || j[1] === undefined) return;
      var n = Number(j[1]);
      if (!(isi[j[0]] > 0)) throw CC.galat('VALIDATION', 'Satuan "' + CC.teks(j[0], 20) + '" tidak dikenal untuk ' + pr.nama + '.');
      if (!(n >= 0) || n !== Math.floor(n) || n > 1e7) throw CC.galat('VALIDATION', 'Jumlah harus angka bulat, tidak boleh minus.');
      terisi++; total += n * isi[j[0]]; if (n) ket.push(n + ' ' + j[0]);
    });
    if (!terisi) throw CC.galat('VALIDATION', 'Isi jumlahnya dulu.');
    if (cara !== 'jadikan' && !(total > 0)) throw CC.galat('VALIDATION', 'Jumlah harus lebih dari 0.');
    if (total > 1e7) throw CC.galat('VALIDATION', 'Jumlahnya terlalu besar. Periksa lagi satuannya.');
    var b = p.batch_id ? db.get('Batch', p.batch_id) : null, baru = false;
    if (p.batch_id && (!b || b.produk_id !== pr.id)) throw CC.galat('VALIDATION', 'Batch tidak ditemukan. Muat ulang data lalu coba lagi.');
    if (!b) {
      var nb = CC.teks(p.no_batch, 40).toUpperCase() || 'KOREKSI', ed = String(p.ed || '').slice(0, 10), lok = p.lokasi === 'gudang' ? 'gudang' : 'etalase';
      if (cara === 'kurangi') throw CC.galat('VALIDATION', 'Stoknya masih kosong, tidak ada yang bisa dikurangi.');
      if (!(total > 0)) throw CC.galat('VALIDATION', 'Jumlah harus lebih dari 0.');
      if (ed && !/^\d{4}-\d{2}-\d{2}$/.test(ed)) throw CC.galat('VALIDATION', 'Format tanggal kedaluwarsa salah.', { ed: 'Format salah.' });
      if (ed && ed <= hari) throw CC.galat('VALIDATION', 'Tanggal kedaluwarsa sudah lewat / hari ini. Barang ini tidak boleh dijual.', { ed: 'Sudah lewat.' });
      b = db.all('Batch').filter(function (x) { return x.produk_id === pr.id && String(x.no_batch || '').toUpperCase() === nb && String(x.ed || '').slice(0, 10) === ed && CC.lokasiDari(x.lokasi) === lok; })[0] || null;
      if (!b) { baru = true; b = { id: 'b-' + CC.env.uuid().slice(0, 8), produk_id: pr.id, no_batch: nb, ed: ed, jumlah_awal: 0, sisa: 0, tgl_masuk: hari, supplier_id: '', faktur_id: '', hpp: CC.angka(pr.hpp), outlet: 'PUSAT', lokasi: lok }; }
      cara = 'tambah';                                                        // batch baru / batch lama yang sudah habis: selalu menambah
    }
    // Yang dikirim adalah selisih terhadap stok yang DILIHAT saat mengoreksi. Bila sudah berubah: online diminta memeriksa lagi,
    // offline selisihnya diterapkan ke stok terkini supaya penjualan di antaranya tidak terhapus (sama dengan opname).
    var kini = CC.angka(b.sisa), adaAcuan = p.sistem !== undefined && p.sistem !== null && p.sistem !== '', acuan = adaAcuan ? CC.angka(p.sistem) : kini, sel;
    if (cara === 'jadikan') {
      if (!p.luring && acuan !== kini) throw CC.galat('VALIDATION', 'Stok batch ini baru saja berubah dari ' + acuan + ' menjadi ' + kini + ' ' + dasar + ' (mungkin baru terjual). Periksa lagi angkanya, lalu simpan.', { sistem: String(kini) });
      sel = total - acuan;
    } else sel = cara === 'tambah' ? total : -total;
    if (!p.luring && sel < -kini) throw CC.galat('VALIDATION', 'Stok batch ini hanya ' + kini + ' ' + dasar + ', tidak bisa dikurangi ' + total + '.');
    sel = Math.max(-kini, sel);
    if (sel === 0) { if (p.luring) return { selisih: 0, stok: CC.angka(pr.stok), sisa: kini }; throw CC.galat('VALIDATION', 'Jumlahnya sama dengan stok di sistem, tidak ada yang perlu dikoreksi.'); }
    var stokLama = CC.angka(pr.stok), stokBaru = stokLama + sel, w = CC.waktuStr(), ref = 'KOR-' + hari.replace(/-/g, '') + '-' + w.slice(11).replace(':', '');
    if (baru) { b.jumlah_awal = sel; b.sisa = sel; db.insert('Batch', [b]); }
    else db.update('Batch', b.id, { sisa: kini + sel });
    db.update('Produk', pr.id, { stok: stokBaru, diubah: w });
    CC.logStok_(ctx, { produk_id: pr.id, batch_id: b.id, jenis: 'koreksi', qty: sel, saldo: stokBaru, referensi: ref,
      catatan: alasan + ' · ' + (cara === 'jadikan' ? 'dijadikan ' : cara === 'tambah' ? 'ditambah ' : 'dikurangi ') + (ket.join(' ') || '0 ' + dasar) + ' · batch ' + kini + ' → ' + (kini + sel) + ' ' + dasar + (cat ? ' · ' + cat : '') + CC.ketLuring_(p) });
    CC.audit(ctx, 'stok.koreksi', ref + ': ' + pr.nama + ' ' + stokLama + ' → ' + stokBaru + ' ' + dasar + ' (' + alasan + ')');
    return { referensi: ref, produk_id: pr.id, batch_id: b.id, selisih: sel, stok_lama: stokLama, stok: stokBaru, sisa: kini + sel };
  }
});
/* Tambah satu satuan yang lebih besar (mis. Strip isi 10) tanpa membuka formulir produk. Produk yang belum berharga boleh menyusul harganya. */
CC.daftar('produk.satuan', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var pr = CC.env.db.get('Produk', p.produk_id), nama = CC.teks(p.satuan, 20), isi = Number(p.isi), harga = Math.round(CC.angka(p.harga_jual));
    if (!pr) throw CC.galat('NOT_FOUND', 'Produk tidak ditemukan. Muat ulang data lalu coba lagi.');
    var sat = CC.satuanDari(pr.id), dasar = sat.filter(function (s) { return CC.angka(s.isi) === 1; })[0];
    if (!nama) throw CC.galat('VALIDATION', 'Tulis nama satuannya, mis. Strip.', { satuan: 'Wajib diisi.' });
    if (sat.length >= 4) throw CC.galat('VALIDATION', 'Produk ini sudah punya 4 satuan (batas maksimal).');
    if (sat.some(function (s) { return String(s.satuan).trim().toLowerCase() === nama.toLowerCase(); })) throw CC.galat('VALIDATION', 'Satuan ' + nama + ' sudah ada.', { satuan: 'Sudah ada.' });
    if (!(isi >= 2) || isi !== Math.floor(isi) || isi > 100000) throw CC.galat('VALIDATION', 'Isi harus angka bulat mulai dari 2.', { isi: 'Minimal 2.' });
    var sama = sat.filter(function (s) { return CC.angka(s.isi) === isi; })[0];
    if (sama) throw CC.galat('VALIDATION', 'Isi ' + isi + ' sudah dipakai satuan ' + sama.satuan + '.', { isi: 'Sudah dipakai.' });
    if (harga < 0) throw CC.galat('VALIDATION', 'Harga jual tidak boleh minus.');
    if (!harga && dasar) harga = Math.round(CC.angka(dasar.harga_jual) * isi);      // tidak diisi: kelipatan harga satuan terkecil (0 bila belum ada harga)
    CC.env.db.insert('Satuan_Konversi', [{ id: 'sk-' + CC.env.uuid().slice(0, 8), produk_id: pr.id, satuan: nama, isi: isi, harga_jual: harga, barcode: '', urutan: sat.length + 1, jenjang: '', harga_gol: '' }]);
    CC.env.db.update('Produk', pr.id, { diubah: CC.waktuStr() });
    CC.audit(ctx, 'produk.satuan', pr.nama + ' (' + pr.kode + '): ' + nama + ' isi ' + isi + (harga ? ' · Rp ' + harga : ' · harga menyusul'));
    return { satuan: nama, isi: isi, harga_jual: harga };
  }
});
CC.daftar('opname.riwayat', {
  roles: ['owner'],
  fn: function () { return CC.env.db.all('Opname').slice().sort(function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)); }).slice(0, 50); }
});

/* ---------- Mutasi stok Gudang ⇄ Etalase (Tahap 7) ----------
 * Stok tiap batch disimpan per lokasi (satu baris Batch per lokasi, no. batch & ED sama). Mutasi memindah sisa
 * dari baris lokasi asal (ED terdekat dulu) ke baris lokasi tujuan; total stok produk tidak berubah.
 * Owner & kasir boleh (tidak ada data harga/HPP). Gudang → Etalase tidak memindah batch kedaluwarsa. */
CC.stokLokasi_ = function (pid, BP, hari) {
  var o = { etalase: 0, gudang: 0, etalaseJual: 0, gudangJual: 0 };
  (BP[pid] || []).forEach(function (b) {
    var l = CC.lokasiDari(b.lokasi), n = CC.angka(b.sisa), ed = String(b.ed || '').slice(0, 10); if (n <= 0) return;
    o[l] += n; if (!ed || ed >= hari) o[l + 'Jual'] += n;
  });
  return o;
};
CC.perluPindah_ = function () {
  var db = CC.env.db, hari = CC.tglStr(), BP = {}, out = [];
  db.all('Batch').forEach(function (b) { (BP[b.produk_id] = BP[b.produk_id] || []).push(b); });
  db.all('Produk').forEach(function (pr) {
    if (!CC.bool(pr.aktif) || !BP[pr.id]) return;
    var st = CC.stokLokasi_(pr.id, BP, hari), min = Math.max(1, CC.angka(pr.stok_min));
    if (st.etalaseJual < min && st.gudangJual > 0) out.push({ produk_id: pr.id, nama: pr.nama, dasar: pr.satuan_dasar, etalase: st.etalaseJual, gudang: st.gudangJual, min: CC.angka(pr.stok_min),
      saran: Math.min(st.gudangJual, Math.max(min * 2 - st.etalaseJual, 1)), habis: st.etalaseJual <= 0 });
  });
  return out.sort(function (a, b) { return (b.habis - a.habis) || a.nama.localeCompare(b.nama); });
};
CC.daftar('mutasi.data', {
  roles: ['owner', 'kasir'],
  fn: function (ctx, p) {
    var rows = CC.env.db.all('Mutasi_Stok').slice(-300).reverse(), R = {};
    rows.forEach(function (r) {
      var k = R[r.ref] = R[r.ref] || { ref: r.ref, waktu: r.waktu, pelaku: r.pelaku, dari: r.dari, ke: r.ke, catatan: r.catatan || '', baris: [] };
      k.baris.push([r.produk_nama, CC.angka(r.qty_satuan) || CC.angka(r.qty), r.satuan, r.no_batch, String(r.ed || '').slice(0, 10)]);
    });
    return { perlu: CC.perluPindah_(), riwayat: Object.keys(R).map(function (k) { return R[k]; }).slice(0, 60), lokasiMasuk: CC.lokasiDari(CC.setelan().lokasi_masuk) };
  }
});
CC.daftar('stok.mutasi', {
  roles: ['owner', 'kasir'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var db = CC.env.db, ref = /^MUT-[\w-]{6,40}$/.test(String(p.ref || '')) ? String(p.ref) : '';
    if (ref && db.all('Mutasi_Stok').some(function (r) { return r.ref === ref; })) return { ref: ref, ganda: true };    // idempoten: kirim ulang aman
    var dari = CC.lokasiDari(p.dari), ke = CC.lokasiDari(p.ke);
    if (dari === ke) throw CC.galat('VALIDATION', 'Lokasi asal dan tujuan harus berbeda.');
    var item = (p.item || []).filter(function (it) { return it && CC.angka(it.qty) > 0; }).slice(0, 100);
    if (!item.length) throw CC.galat('VALIDATION', 'Pilih obat dan jumlah yang dipindah.');
    var hari = CC.tglStr(), waktu = CC.waktuStr(), satAll = db.all('Satuan_Konversi'), semua = db.all('Batch'), galat = [], kerja = [], pakai = {};
    if (!ref) ref = 'MUT-' + hari.replace(/-/g, '') + '-' + waktu.slice(11).replace(':', '') + '-' + CC.env.uuid().slice(0, 4).toUpperCase();
    item.forEach(function (it) {
      var pr = db.get('Produk', it.produk_id); if (!pr) { galat.push('Obat tidak ditemukan.'); return; }
      var sat = CC.satuanDari(pr.id, satAll).filter(function (x) { return x.satuan === it.satuan; })[0] || { satuan: pr.satuan_dasar, isi: 1 };
      var isi = CC.angka(sat.isi) || 1, qd = Math.round(CC.angka(it.qty) * isi);
      var asal = semua.filter(function (b) {
        if (b.produk_id !== pr.id || CC.lokasiDari(b.lokasi) !== dari || CC.angka(b.sisa) - (pakai[b.id] || 0) <= 0) return false;
        if (it.batch_id && b.id !== it.batch_id) return false;
        var ed = String(b.ed || '').slice(0, 10); return ke === 'gudang' || !ed || ed >= hari;      // obat kedaluwarsa tidak dipindah ke etalase
      }).sort(function (a, b) { return String(a.ed || '9999').localeCompare(String(b.ed || '9999')); });
      var ada = asal.reduce(function (s2, b) { return s2 + CC.angka(b.sisa) - (pakai[b.id] || 0); }, 0);
      if (!(qd > 0) || qd > ada) { galat.push(pr.nama + ': stok ' + CC.LOKASI[dari] + ' hanya ' + Math.floor(ada / isi * 100) / 100 + ' ' + sat.satuan + (isi > 1 ? ' (' + ada + ' ' + pr.satuan_dasar + ')' : '') + '.'); return; }
      var sisa = qd;
      asal.forEach(function (b) { if (sisa <= 0) return; var q = Math.min(sisa, CC.angka(b.sisa) - (pakai[b.id] || 0)); pakai[b.id] = (pakai[b.id] || 0) + q; sisa -= q; kerja.push({ pr: pr, b: b, q: q, isi: isi, satuan: sat.satuan }); });
    });
    if (galat.length) throw CC.galat('VALIDATION', galat[0], { item: galat.join('\n') });
    var rows = [], perP = {};
    kerja.forEach(function (k) {
      var b = db.get('Batch', k.b.id), tuju = semua.filter(function (x) { return x.produk_id === b.produk_id && String(x.no_batch).toUpperCase() === String(b.no_batch).toUpperCase() && String(x.ed || '').slice(0, 10) === String(b.ed || '').slice(0, 10) && CC.lokasiDari(x.lokasi) === ke; })[0];
      db.update('Batch', b.id, { sisa: CC.angka(b.sisa) - k.q });
      if (tuju) { tuju = db.get('Batch', tuju.id); db.update('Batch', tuju.id, { sisa: CC.angka(tuju.sisa) + k.q }); }
      else {
        tuju = { id: 'b-' + CC.env.uuid().slice(0, 8), produk_id: b.produk_id, no_batch: b.no_batch, ed: b.ed, jumlah_awal: 0, sisa: k.q, tgl_masuk: b.tgl_masuk, supplier_id: b.supplier_id || '',
          faktur_id: b.faktur_id || '', hpp: b.hpp, outlet: b.outlet || 'PUSAT', lokasi: ke };
        db.insert('Batch', [tuju]); semua.push(tuju);
      }
      rows.push({ id: CC.uid_('mt-'), waktu: waktu, ref: ref, produk_id: b.produk_id, produk_nama: k.pr.nama, no_batch: b.no_batch, ed: String(b.ed || '').slice(0, 10), dari: dari, ke: ke,
        qty: k.q, satuan: k.satuan, qty_satuan: Math.round(k.q / k.isi * 100) / 100, pelaku: ctx.user.nama, catatan: CC.teks(p.catatan, 200), batch_dari: b.id, batch_ke: tuju.id });
      var x = perP[k.pr.id] = perP[k.pr.id] || { pr: k.pr, q: 0, satuan: k.satuan, isi: k.isi, batch: b.id }; x.q += k.q;
    });
    db.insert('Mutasi_Stok', rows);
    Object.keys(perP).forEach(function (pid) {
      var x = perP[pid], pr = db.get('Produk', pid);
      CC.logStok_(ctx, { waktu: waktu, produk_id: pid, batch_id: x.batch, jenis: 'mutasi', qty: 0, saldo: CC.angka(pr.stok), referensi: ref,
        catatan: Math.round(x.q / x.isi * 100) / 100 + ' ' + x.satuan + ' ' + CC.LOKASI[dari] + ' → ' + CC.LOKASI[ke] + (p.catatan ? ' · ' + CC.teks(p.catatan, 120) : '') });
    });
    CC.audit(ctx, 'stok.mutasi', ref + ': ' + Object.keys(perP).length + ' obat ' + CC.LOKASI[dari] + ' → ' + CC.LOKASI[ke]);
    return { ref: ref, obat: Object.keys(perP).length, baris: rows.length, stok: CC.patchKatalog_ ? CC.patchKatalog_(ctx, Object.keys(perP)) : null };
  }
});

/* ---------- Kartu stok ---------- */
CC.daftar('stok.kartu', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var pr = CC.env.db.get('Produk', p.produk_id); if (!pr) throw CC.galat('NOT_FOUND', 'Produk tidak ditemukan.');
    var B = CC.peta(CC.env.db.all('Batch'));
    var rows = CC.env.db.cari('Log_Stok', 'produk_id', pr.id, 300).reverse();   // urutan baris = urutan kejadian; terbaru di atas
    return {
      produk: { id: pr.id, nama: pr.nama, dasar: pr.satuan_dasar, stok: CC.angka(pr.stok), hpp: CC.angka(pr.hpp), lokasi: CC.stokLokasi_(pr.id, (function () { var o = {}; o[pr.id] = CC.env.db.all('Batch').filter(function (b) { return b.produk_id === pr.id; }); return o; })(), CC.tglStr()) },
      baris: rows.map(function (r) {
        var b = B[r.batch_id] || {};
        return { waktu: r.waktu, jenis: r.jenis, qty: CC.angka(r.qty), saldo: CC.angka(r.saldo), batch: b.no_batch || '', ed: String(b.ed || '').slice(0, 10), ref: r.referensi, pelaku: r.pelaku, catatan: r.catatan, lokasi: b.id ? CC.lokasiDari(b.lokasi) : '' };
      }),
      terbatas: rows.length >= 300
    };
  }
});

/* ---------- Laporan stok dari kasir (bisa dikirim saat offline lewat antrean) ---------- */
CC.daftar('stok.lapor', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var cid = CC.teks(p.client_id, 60);
    if (!cid) throw CC.galat('VALIDATION', 'client_id wajib.');
    var ada = CC.env.db.all('Laporan_Stok').filter(function (r) { return String(r.client_id) === cid; })[0];
    if (ada) return { id: ada.id, ganda: true };                               // idempoten: antrean boleh mengirim ulang
    var pr = CC.env.db.get('Produk', p.produk_id); if (!pr) throw CC.galat('VALIDATION', 'Produk tidak ditemukan.');
    if (!CC.JENIS_LAPOR[p.jenis]) throw CC.galat('VALIDATION', 'Pilih jenis laporan.');
    var row = { id: 'lap-' + CC.env.uuid().slice(0, 8), waktu: CC.teks(p.waktu, 16) || CC.waktuStr(), produk_id: pr.id, produk_nama: pr.nama, pelapor_id: ctx.user.id, pelapor: ctx.user.nama,
      jenis: p.jenis, catatan: CC.teks(p.catatan, 300), status: 'baru', ditangani_oleh: '', ditangani_pada: '', client_id: cid };
    CC.env.db.insert('Laporan_Stok', [row]);
    if (CC.push_) CC.push_(ctx, { jenis: 'laporan', kunci: row.id, judul: 'Laporan stok: ' + pr.nama, isi: (CC.JENIS_LAPOR[p.jenis] || p.jenis) + ' · dari ' + ctx.user.nama + (row.catatan ? ' · ' + row.catatan : ''), url: '#/inventori', izin: ['stok'] });
    return { id: row.id, ganda: false };
  }
});
CC.daftar('stok.laporList', {
  roles: ['owner'],
  fn: function () {
    return CC.env.db.all('Laporan_Stok').slice().sort(function (a, b) { return (a.status === 'baru' ? 0 : 1) - (b.status === 'baru' ? 0 : 1) || String(b.waktu).localeCompare(String(a.waktu)); })
      .slice(0, 100).map(function (r) { return { id: r.id, waktu: r.waktu, produk_id: r.produk_id, produk: r.produk_nama, pelapor: r.pelapor, jenis: r.jenis, jenisLabel: CC.JENIS_LAPOR[r.jenis] || r.jenis, catatan: r.catatan, status: r.status, ditangani: r.ditangani_oleh ? r.ditangani_oleh + ' · ' + r.ditangani_pada : '' }; });
  }
});
CC.daftar('stok.laporSelesai', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var r = CC.env.db.get('Laporan_Stok', p.id); if (!r) throw CC.galat('NOT_FOUND', 'Laporan tidak ditemukan.');
    var sudah = r.status === 'selesai';
    CC.env.db.update('Laporan_Stok', p.id, { status: 'selesai', ditangani_oleh: ctx.user.nama, ditangani_pada: CC.waktuStr() });
    if (CC.push_ && !sudah) CC.push_(ctx, { jenis: 'laporan', kunci: r.id + '-ok', judul: 'Laporan Anda sudah ditangani', isi: r.produk_nama + ' · oleh ' + ctx.user.nama, url: '#/cekstok', ke: [r.pelapor_id] });
    return { id: p.id };
  }
});
