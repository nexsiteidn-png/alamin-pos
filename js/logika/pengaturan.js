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
    latarTegak: s.latar_tegak_url || s.latar_tegak_data || '', latarTegakKecil: s.latar_tegak_data || ''
  };
};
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
      CC.env.rahasia.set(k, v); ubah.push(k);
    });
    if (ubah.length) CC.audit(ctx, 'integrasi.simpan', 'Ubah integrasi: ' + ubah.join(', '));  // nilai tidak pernah dicatat
    return CC.A['integrasi.get'].fn(ctx, {});
  }
});
