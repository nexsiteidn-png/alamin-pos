/* =====================================================================
 * ALAMIN POS — Logika Pengaturan, Tampilan & Integrasi (BERSAMA)
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };   // aman walau berkas dimuat tidak berurutan

CC.setelan = function () {
  var o = {};
  Object.keys(CC.PENGATURAN_BAWAAN).forEach(function (k) { o[k] = CC.PENGATURAN_BAWAAN[k][0]; });
  CC.env.db.all('Pengaturan').forEach(function (r) { if (r.id) o[r.id] = r.nilai === undefined || r.nilai === null ? '' : String(r.nilai); });
  var off = parseInt(o.zona_offset, 10); if (isFinite(off)) CC.OFFSET_MENIT = off;
  return o;
};
CC.setelanPublik = function (s) {
  s = s || CC.setelan(); var o = {};
  CC.SETTING_PUBLIK.forEach(function (k) { o[k] = s[k]; });
  return o;
};
CC.branding = function (s) {
  s = s || CC.setelan();
  return {
    namaApp: s.nama_app, subNama: s.sub_nama, warna: s.warna, mode: s.mode_tema,
    ukuranTeks: s.ukuran_teks, kepadatan: s.kepadatan,
    logo: s.logo_data || s.logo_url || 'img/logo.png',
    latarLebar: s.latar_lebar_url || s.latar_lebar_data || '', latarLebarKecil: s.latar_lebar_data || '',     // v1.5.1: '' = foto bawaan
    latarTegak: s.latar_tegak_url || s.latar_tegak_data || '', latarTegakKecil: s.latar_tegak_data || '',
    dash: { g: CC.latarDash_(s), jeda: CC.angka(s.dash_jeda) }                                                // v1.9.0: gambar latar banner dashboard
    , kartu: CC.latarKartu_(s)                                                                                // v1.18.0: gambar latar kartu Penjualan Kotor di HP
  };
};
/* v1.9.0: gambar latar dashboard — [{ u: alamat gambar, y: posisi tegak 0–100 }]. Kosong → gambar daun bawaan */
CC.LATAR_DASH_BAWAAN = 'img/latar-daun-lebar.webp'; CC.LATAR_DASH_MAKS = 8;
CC.latarDash_ = function (s) {
  var L = CC.json((s || CC.setelan()).dash_latar, null);
  L = Array.isArray(L) ? L.filter(function (x) { return x && x.u; }).map(function (x) { return { u: String(x.u), y: x.y === undefined ? 50 : CC.angka(x.y) }; }) : [];
  return L.length ? L : [{ u: CC.LATAR_DASH_BAWAAN, y: 50 }];
};
/* v1.18.0: gambar latar kartu Penjualan Kotor di HP — { u, y }. u kosong = warna polos. Belum pernah diatur → gambar bawaan */
CC.LATAR_KARTU_BAWAAN = 'img/latar-kartu-laporan.webp';
CC.latarKartu_ = function (s) {
  var x = CC.json((s || CC.setelan()).kartu_latar, null);
  return x && typeof x === 'object' && x.u !== undefined ? { u: String(x.u || ''), y: x.y === undefined ? 50 : CC.angka(x.y) } : { u: CC.LATAR_KARTU_BAWAAN, y: 50 };
};
CC.daftar('tampilan.latarKartu', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var u = String(p.u || ''), y = Math.min(100, Math.max(0, Math.round(CC.angka(p.y === undefined ? 50 : p.y)))), baru = /^data:/.test(u);
    if (baru) {
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(u)) throw CC.galat('VALIDATION', 'Gambar harus JPG, PNG, atau WEBP.');
      if (u.length > 2800000) throw CC.galat('VALIDATION', 'Gambar terlalu besar (maks. ±2 MB).');
      u = CC.env.simpanGambar(u, 'logo', 'latar-kartu', 1200).url; if (!u) throw CC.galat('SERVER', 'Gambar gagal disimpan di Google Drive. Coba lagi.');
    } else if (u && u !== CC.latarKartu_().u && !/^img\/latar-[a-z-]{2,30}\.webp$/.test(u)) throw CC.galat('VALIDATION', 'Gambar tidak dikenal. Unggah ulang gambarnya.');
    CC.simpanSetelan_({ kartu_latar: JSON.stringify({ u: u, y: y }) });
    CC.audit(ctx, 'tampilan.latarKartu', u ? (baru ? 'gambar baru' : 'gambar') + ' untuk latar kartu penjualan (HP)' : 'latar kartu penjualan (HP) warna polos');
    return CC.branding();
  }
});
CC.daftar('tampilan.latarDash', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var minta = Array.isArray(p.gambar) ? p.gambar : [], ada = {}, baru = 0;
    if (!minta.length) throw CC.galat('VALIDATION', 'Pilih minimal satu gambar.');
    if (minta.length > CC.LATAR_DASH_MAKS) throw CC.galat('VALIDATION', 'Paling banyak ' + CC.LATAR_DASH_MAKS + ' gambar.');
    CC.latarDash_().forEach(function (x) { ada[x.u] = 1; });
    minta.forEach(function (x) {                                 // periksa semuanya dulu, baru ada yang diunggah
      var u = String((x && x.u) || '');
      if (/^data:/.test(u)) { if (!/^data:image\/(jpeg|png|webp);base64,/.test(u)) throw CC.galat('VALIDATION', 'Gambar harus JPG, PNG, atau WEBP.'); if (u.length > 2800000) throw CC.galat('VALIDATION', 'Ada gambar yang terlalu besar (maks. ±2 MB).'); }
      else if (!ada[u] && !/^img\/latar-[a-z-]{2,30}\.webp$/.test(u)) throw CC.galat('VALIDATION', 'Gambar tidak dikenal. Unggah ulang gambarnya.');
    });
    var jadi = minta.map(function (x) {
      var u = String(x.u);
      if (/^data:/.test(u)) { u = CC.env.simpanGambar(u, 'logo', 'latar-dashboard', 1600).url; if (!u) throw CC.galat('SERVER', 'Gambar gagal disimpan di Google Drive. Coba lagi.'); baru++; }
      return { u: u, y: Math.min(100, Math.max(0, Math.round(CC.angka(x.y === undefined ? 50 : x.y)))) };
    });
    var jeda = Math.round(CC.angka(p.jeda)); jeda = jeda <= 0 ? 0 : Math.min(300, Math.max(4, jeda));
    CC.simpanSetelan_({ dash_latar: JSON.stringify(jadi), dash_jeda: String(jeda) });
    CC.audit(ctx, 'tampilan.latarDash', jadi.length + ' gambar latar dashboard' + (baru ? ' (' + baru + ' baru)' : '') + (jeda && jadi.length > 1 ? ', bergantian tiap ' + jeda + ' detik' : ''));
    return CC.branding();
  }
});
CC.simpanSetelan_ = function (obj) {
  Object.keys(obj).forEach(function (k) {
    var v = obj[k] == null ? '' : String(obj[k]);
    var ket = CC.PENGATURAN_BAWAAN[k] ? CC.PENGATURAN_BAWAAN[k][1] : '';
    if (CC.env.db.get('Pengaturan', k)) CC.env.db.update('Pengaturan', k, { nilai: v });
    else CC.env.db.insert('Pengaturan', [{ id: k, nilai: v, keterangan: ket }]);
  });
};

/* ---------- Publik: konfigurasi layar login ---------- */
CC.daftar('auth.config', {
  publik: true,
  fn: function () {
    var s = CC.setelan();
    var o = {
      branding: CC.branding(s), namaApotek: s.nama_apotek,
      googleClientId: CC.env.rahasia.get('GOOGLE_CLIENT_ID') || '',
      versi: CC.VERSI, tahap: CC.TAHAP, mode: CC.env.mode
    };
    if (CC.env.mode === 'demo') {   // akun cepat hanya di mode demo
      o.akunDemo = CC.env.db.all('Pengguna').filter(function (u) { return CC.bool(u.aktif); })
        .map(function (u) { return { id: u.id, nama: u.nama, peran: u.peran, username: u.username, foto: u.foto_url }; });
    }
    return o;
  }
});

/* ---------- Owner: baca semua pengaturan ---------- */
CC.daftar('pengaturan.get', {
  roles: ['owner'],
  fn: function () { return CC.setelan(); }
});

CC.KUNCI_TOKO = ['nama_apotek', 'alamat', 'telepon', 'no_sia', 'no_sipa', 'apoteker', 'zona_offset'];
CC.daftar('pengaturan.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var d = p.data || {}, f = {}, ubah = {};
    CC.KUNCI_TOKO.forEach(function (k) { if (d[k] !== undefined) ubah[k] = CC.teks(d[k], 300); });
    if (ubah.nama_apotek === '') f.nama_apotek = 'Nama apotek wajib diisi.';
    if (ubah.zona_offset !== undefined && [420, 480, 540].indexOf(parseInt(ubah.zona_offset, 10)) < 0) f.zona_offset = 'Pilih WIB, WITA, atau WIT.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Periksa kembali isian.', f);
    CC.simpanSetelan_(ubah);
    CC.audit(ctx, 'pengaturan.simpan', 'Ubah data toko: ' + Object.keys(ubah).join(', '));
    return CC.setelan();
  }
});

/* ---------- Owner: tampilan, nama aplikasi & logo ---------- */
CC.daftar('tampilan.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var f = {}, ubah = {};
    var nama = CC.teks(p.nama_app, 40), sub = CC.teks(p.sub_nama, 60);
    if (!nama) f.nama_app = 'Nama aplikasi wajib diisi.';
    if (!/^#[0-9a-fA-F]{6}$/.test(String(p.warna || ''))) f.warna = 'Warna harus format HEX, contoh #F97316.';
    if (['terang', 'gelap', 'sistem'].indexOf(p.mode_tema) < 0) f.mode_tema = 'Pilihan tidak dikenal.';
    if (['normal', 'besar'].indexOf(p.ukuran_teks) < 0) f.ukuran_teks = 'Pilihan tidak dikenal.';
    if (['lega', 'ringkas'].indexOf(p.kepadatan) < 0) f.kepadatan = 'Pilihan tidak dikenal.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Periksa kembali isian tampilan.', f);
    ubah = { nama_app: nama, sub_nama: sub, warna: p.warna.toUpperCase(), mode_tema: p.mode_tema, ukuran_teks: p.ukuran_teks, kepadatan: p.kepadatan };
    if (p.logo === '__BAWAAN__') { ubah.logo_data = ''; ubah.logo_url = ''; }
    else if (p.logo) {
      if (!/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(p.logo)) throw CC.galat('VALIDATION', 'Logo harus gambar PNG, JPG, WEBP, atau SVG.', { logo: 'Format tidak didukung.' });
      if (p.logo.length > 2800000) throw CC.galat('VALIDATION', 'Ukuran logo terlalu besar (maks. 2 MB).', { logo: 'Maks. 2 MB.' });
      var simpan = CC.env.simpanGambar(p.logo, 'logo', 'logo-apotek');
      ubah.logo_url = simpan.url || '';
      ubah.logo_data = p.logoKecil && p.logoKecil.length <= 45000 ? p.logoKecil : (p.logo.length <= 45000 ? p.logo : '');
    }
    var latarBerubah = [];
    [['lebar', p.latarLebar, p.latarLebarKecil, 1920], ['tegak', p.latarTegak, p.latarTegakKecil, 1280]].forEach(function (x) {   // v1.5.1: foto latar layar masuk
      var jenis = x[0], foto = x[1], kecil = x[2];
      if (!foto) return;
      if (foto === '__BAWAAN__') { ubah['latar_' + jenis + '_url'] = ''; ubah['latar_' + jenis + '_data'] = ''; latarBerubah.push(jenis + ' (bawaan)'); return; }
      var nama = jenis === 'lebar' ? 'latar_lebar' : 'latar_tegak';
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(foto)) throw CC.galat('VALIDATION', 'Foto latar harus JPG, PNG, atau WEBP.', (function (o) { o[nama] = 'Format tidak didukung.'; return o; })({}));
      if (foto.length > 4200000) throw CC.galat('VALIDATION', 'Foto latar terlalu besar (maks. ±3 MB).', (function (o) { o[nama] = 'Maks. ±3 MB.'; return o; })({}));
      if (kecil && (!/^data:image\/(jpeg|webp);base64,/.test(kecil) || kecil.length > 45000)) kecil = '';
      var simpan = CC.env.simpanGambar(foto, 'logo', 'latar-masuk-' + jenis, x[3]);
      ubah['latar_' + jenis + '_url'] = simpan.url || '';
      ubah['latar_' + jenis + '_data'] = kecil || '';
      latarBerubah.push(jenis);
    });
    CC.simpanSetelan_(ubah);
    CC.audit(ctx, 'tampilan.simpan', 'Ubah tampilan/nama aplikasi' + (p.logo ? ' + logo' : '') + (latarBerubah.length ? ' + latar masuk ' + latarBerubah.join(', ') : ''));
    return CC.branding();
  }
});

/* ---------- Owner: integrasi (rahasia di Script Properties) ---------- */
CC.daftar('integrasi.get', {
  roles: ['owner'],
  fn: function () {
    var o = {};
    Object.keys(CC.RAHASIA_DASHBOARD).forEach(function (k) {
      var ada = CC.env.rahasia.ada(k);
      o[k] = CC.RAHASIA_DASHBOARD[k].publik ? { ada: ada, nilai: CC.env.rahasia.get(k) } : { ada: ada, samar: CC.env.rahasia.samar(k) };
    });
    return o;
  }
});
CC.daftar('integrasi.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var d = p.data || {}, ubah = [];
    Object.keys(d).forEach(function (k) {
      if (!CC.RAHASIA_DASHBOARD[k]) throw CC.galat('VALIDATION', 'Kunci ' + k + ' tidak boleh diubah dari layar ini.');
      var v = String(d[k] == null ? '' : d[k]).trim();
      if (v === '') return;                                     // kosong = tidak berubah
      if (v === '__HAPUS__') { CC.env.rahasia.hapus(k); ubah.push(k + ' (hapus)'); return; }
      if (k === 'GOOGLE_CLIENT_ID' && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) {
        throw CC.galat('VALIDATION', 'Client ID Google tidak valid.', { GOOGLE_CLIENT_ID: 'Harus berakhiran .apps.googleusercontent.com' });
      }
      if (k === 'GEMINI_API_KEY' && !/^[A-Za-z0-9_\-]{20,200}$/.test(v)) {
        throw CC.galat('VALIDATION', 'API key Gemini tidak valid.', { GEMINI_API_KEY: 'Tempel kunci dari aistudio.google.com/apikey tanpa spasi (biasanya diawali AIza).' });
      }
      if (/^SERP(ER|API)_API_KEY$/.test(k) && !/^[A-Za-z0-9_\-]{20,200}$/.test(v)) {            // v1.20.0: pencari foto produk
        var gs = {}; gs[k] = 'Tempel kuncinya saja, tanpa spasi.'; throw CC.galat('VALIDATION', 'Kunci pencari foto tidak valid.', gs);
      }
      CC.env.rahasia.set(k, v); ubah.push(k);
    });
    if (ubah.length) CC.audit(ctx, 'integrasi.simpan', 'Ubah integrasi: ' + ubah.join(', '));  // nilai tidak pernah dicatat
    return CC.A['integrasi.get'].fn(ctx, {});
  }
});
