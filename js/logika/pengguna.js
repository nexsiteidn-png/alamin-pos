/* =====================================================================
 * ALAMIN POS — Logika Login, Sesi & Pengguna (BERSAMA)
 * Login (v1.5.3): username + PIN 6 digit untuk SEMUA peran · Google (opsional, semua peran) · Akses darurat (Owner)
 * v1.8.0: satu layar masuk untuk semua peran. Hak akses ditentukan server dari akun, bukan dari pilihan di layar masuk.
 * PIN & sandi darurat disimpan sebagai HASH di Script Properties (gas-rahasia R4),
 * tidak pernah di Google Sheets.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };   // aman walau berkas dimuat tidak berurutan
CC.PERAN_LABEL = { owner: 'Pemilik Apotek', kasir: 'Kasir' };

CC.publikPengguna = function (u) {
  if (!u) return null;
  return {
    id: u.id, nama: u.nama, email: u.email || '', username: u.username || '', peran: u.peran,
    peranLabel: u.sebutan || CC.PERAN_LABEL[u.peran] || u.peran, sebutan: u.sebutan || '', panggilan: u.panggilan || '', foto: u.foto_url || '', inisial: CC.inisial(u.nama),
    aktif: CC.bool(u.aktif), loginTerakhir: u.login_terakhir || '', izin: u.peran === 'kasir' ? CC.izinRapi_(u.izin) : []
  };
};
/* v1.9.0: nama akun TERBARU menurut id. Catatan lama (shift, transaksi) menyimpan nama saat itu; di layar dipakai nama akun sekarang
 * supaya satu akun tidak tampil dengan dua nama. Akun yang sudah dihapus tetap memakai nama yang tercatat. */
CC.petaNama_ = function () { var o = {}; CC.env.db.all('Pengguna').forEach(function (u) { if (u.nama) o[u.id] = u.nama; }); return function (r) { return o[r.kasir_id] || r.kasir_nama || ''; }; };
CC.cariPengguna = function (fn) {
  var rows = CC.env.db.all('Pengguna');
  for (var i = 0; i < rows.length; i++) if (fn(rows[i])) return rows[i];
  return null;
};
CC.sesiUntuk_ = function (u, cara) {
  CC.env.db.update('Pengguna', u.id, { login_terakhir: CC.waktuStr() });
  CC.audit({ user: { nama: u.nama } }, 'auth.masuk', 'Masuk lewat ' + cara);
  return { token: CC.buatToken({ id: u.id, peran: u.peran, nama: u.nama, email: u.email }), me: CC.publikPengguna(u) };
};

/* ---------- Masuk dengan Google ---------- */
CC.daftar('auth.google', {
  publik: true, tulis: true,
  fn: function (ctx, p) {
    CC.wajib(p, ['credential']);
    var clientId = CC.env.rahasia.get('GOOGLE_CLIENT_ID');
    if (!clientId) throw CC.galat('CONFIG', 'Login Google belum diaktifkan. Owner perlu mengisi Client ID di Pengaturan › Integrasi.');
    var g = CC.env.verifikasiGoogle(p.credential, clientId);     // dilempar galat bila token palsu/kedaluwarsa
    var email = CC.normEmail(g.email);
    var u = CC.cariPengguna(function (r) { return CC.normEmail(r.email) === email; });
    if (!u) throw CC.galat('NOT_REGISTERED', 'Email ' + email + ' belum terdaftar. Minta Owner menambahkannya di Pengaturan › Pengguna.');
    if (!CC.bool(u.aktif)) throw CC.galat('NONAKTIF', 'Akun ini sedang dinonaktifkan. Hubungi Owner apotek.');
    if (!u.foto_url && g.foto) CC.env.db.update('Pengguna', u.id, { foto_url: g.foto });
    return CC.sesiUntuk_(u, 'Google');
  }
});

/* ---------- Masuk dengan username + PIN (Admin & Kasir) ---------- */
CC.daftar('auth.pin', {
  publik: true, tulis: true,
  fn: function (ctx, p) {
    CC.wajib(p, ['username', 'pin']);
    var un = String(p.username).trim().toLowerCase(), kunci = 'pin_' + un;
    CC.env.percobaan.cek(kunci);
    var u = CC.cariPengguna(function (r) { return String(r.username || '').toLowerCase() === un; });
    var cocok = u && (u.peran === 'kasir' || u.peran === 'owner') && CC.bool(u.aktif) && /^\d{6}$/.test(String(p.pin)) && CC.env.pin.cek(u.id, String(p.pin));
    if (!cocok) {
      var sisa = CC.env.percobaan.gagal(kunci);
      if (u && !CC.bool(u.aktif)) throw CC.galat('NONAKTIF', 'Akun ini sedang dinonaktifkan. Hubungi Owner apotek.');
      if (u && u.peran === 'owner' && !CC.env.pin.ada(u.id)) throw CC.galat('AUTH', 'PIN Admin ini belum diatur. Masuk dengan Google atau Akses darurat, lalu atur PIN di Pengaturan › Pengguna.');
      throw CC.galat('AUTH', 'Username atau PIN salah.' + (sisa > 0 ? ' Sisa ' + sisa + ' kali percobaan.' : ''));
    }
    CC.env.percobaan.reset(kunci);
    return CC.sesiUntuk_(u, 'PIN');
  }
});

/* ---------- Akses darurat Owner (lupa PIN / PIN belum diatur & Google belum siap) ---------- */
CC.daftar('auth.darurat', {
  publik: true, tulis: true,
  fn: function (ctx, p) {
    CC.wajib(p, ['username', 'sandi']);
    CC.env.percobaan.cek('darurat');
    if (!CC.env.darurat.cek(String(p.username), String(p.sandi))) {
      var sisa = CC.env.percobaan.gagal('darurat');
      throw CC.galat('AUTH', 'Username atau sandi darurat salah.' + (sisa > 0 ? ' Sisa ' + sisa + ' kali percobaan.' : ''));
    }
    CC.env.percobaan.reset('darurat');
    CC.audit({ user: { nama: 'Akses Darurat' } }, 'auth.darurat', 'Masuk dengan akses darurat');
    var u = { id: 'darurat', peran: 'owner', nama: 'Akses Darurat', email: '' };
    return { token: CC.buatToken(u), me: { id: 'darurat', nama: 'Akses Darurat', peran: 'owner', peranLabel: 'Owner (darurat)', foto: '', inisial: 'AD', darurat: true } };
  }
});

/* ---------- Sinyal perubahan antar akun (v1.8.0) ----------
 * Perangkat mengirim versi data terakhir yang ia tahu, lalu server MENAHAN jawaban sampai ada yang berubah
 * (maks. 25 detik). Jadi tidak ada tanya-berulang: jawaban datang begitu akun lain menyimpan sesuatu.
 * Yang diperiksa selama menahan hanya satu kunci cache; Google Sheets tidak disentuh.
 * Hasil: { v, t: {tab: versi}, ubah: [tab yang berubah], stok: potongan stok yang berubah | penuh: true } */
CC.daftar('sinyal.tunggu', {
  roles: ['owner', 'kasir'],
  fn: function (ctx, p) {
    if (!CC.env.sinyal) return { v: '', t: {}, ubah: [], mati: true };
    var r = CC.env.sinyal.tunggu(CC.teks(p.v, 20), Math.min(25, Math.max(0, CC.angka(p.tahan)))), lama = p.t || {};
    var ubah = p.v ? Object.keys(r.t).filter(function (k) { return r.t[k] !== lama[k]; }) : [], o = { v: r.v, t: r.t, ubah: ubah };
    if (ubah.indexOf('Produk') > -1 || ubah.indexOf('Batch') > -1) {
      if (r.pids && r.pids.length <= 150) o.stok = CC.potonganStok_(CC.peranKatalog_(ctx.user), r.pids); else o.penuh = true;
    }
    return o;
  }
});
/* Potongan stok beberapa produk (bentuk yang sama dengan balasan penjualan) → ditambal ke katalog perangkat tanpa unduh ulang */
CC.potonganStok_ = function (peran, pids) {
  var ks = CC.katalogStok_(peran), ada = {}, o = { produk: {}, batch: [], pids: [], lokasi: {}, versi: CC.env.hash(JSON.stringify(ks)) };
  pids.forEach(function (id) { if (ks.stok[id] === undefined) return; ada[id] = 1; o.pids.push(id); o.produk[id] = ks.stok[id]; });
  o.batch = ks.batch.filter(function (b) { return ada[b[1]]; });
  o.batch.forEach(function (b) { if (ks.lokasi[b[0]]) o.lokasi[b[0]] = 'g'; });
  return o;
};

/* ---------- Boot: satu panggilan untuk seluruh kerangka (turbo2 §4.3) ---------- */
CC.daftar('auth.boot', {
  roles: ['owner', 'kasir'],
  fn: function (ctx) {
    var s = CC.setelan(), u = ctx.user, me;
    if (u.id === 'darurat') me = { id: 'darurat', nama: 'Akses Darurat', peran: 'owner', peranLabel: 'Owner (darurat)', foto: '', inisial: 'AD', darurat: true };
    else {
      var row = CC.env.db.get('Pengguna', u.id);
      if (!row || !CC.bool(row.aktif)) throw CC.galat('AUTH_REQUIRED', 'Akun tidak aktif lagi. Silakan hubungi Owner.');
      me = CC.publikPengguna(row);
    }
    var badge = {}, bisa = function (z) { return CC.punyaIzin_(u, z); };                 // v1.7.0: lencana mengikuti izin akun
    if (bisa('stok') || bisa('pembelian') || bisa('piutang')) {
      var hari = CC.tglStr();
      if (bisa('stok')) badge.stokMenipis = CC.env.db.all('Produk').filter(function (r) { return CC.bool(r.aktif) && CC.angka(r.stok) <= CC.angka(r.stok_min); }).length;
      if (bisa('stok')) badge.hampirED = CC.env.db.all('Batch').filter(function (b) { return CC.angka(b.sisa) > 0 && b.ed && CC.selisihHari(hari, String(b.ed).slice(0, 10)) <= 90; }).length;
      if (bisa('stok')) try { badge.laporanStok = CC.env.db.all('Laporan_Stok').filter(function (r) { return r.status === 'baru'; }).length; } catch (e) { badge.laporanStok = 0; }   // tab v2 belum dimigrasi
      if (bisa('pembelian')) try { badge.spMenunggu = CC.env.db.all('Surat_Pesanan').filter(function (r) { return r.status === 'menunggu'; }).length; } catch (e) { badge.spMenunggu = 0; }   // tab v6 belum dimigrasi
      if (bisa('pembelian')) try { var hu = CC.hutang_ ? CC.hutang_() : null; badge.jatuhTempo = hu ? hu.dekat.n + hu.lewat.n : 0; badge.lewatTempo = hu ? hu.lewat.n : 0; } catch (e) { badge.jatuhTempo = 0; }
      if (bisa('piutang')) try { var pi = CC.piutang_ ? CC.piutang_() : null; badge.piutangTempo = pi ? pi.dekat.n + pi.lewat.n : 0; badge.piutangLewat = pi ? pi.lewat.n : 0; } catch (e) { badge.piutangTempo = 0; }   // v7
    }
    try { badge.perluPindah = CC.perluPindah_ ? CC.perluPindah_().length : 0; } catch (e) { badge.perluPindah = 0; }      // v7: Gudang → Etalase (owner & kasir)
    return {
      me: me, menu: CC.menuUntuk(u.peran, u.izin), izinTersedia: u.peran === 'owner' ? CC.IZIN.map(function (z) { return { id: z.id, judul: z.judul, ket: z.ket, ikon: z.ikon, modal: !!z.modal }; }) : undefined, branding: CC.branding(s), toko: CC.setelanPublik(s),
      badge: badge, server: { versi: CC.VERSI, tahap: CC.TAHAP, mode: CC.env.mode, skema: CC.SKEMA_VERSI, rilis: CC.RILIS, sinyal: !!CC.env.sinyal, bayarKetat: true }
    };
  }
});

/* ---------- Owner: kelola pengguna ---------- */
CC.daftar('pengguna.list', {
  roles: ['owner'],
  fn: function () {
    return CC.env.db.all('Pengguna').map(function (r) {
      var o = CC.publikPengguna(r); o.punyaPin = CC.env.pin.ada(r.id); return o;
    }).sort(function (a, b) { return (b.aktif - a.aktif) || (a.peran === b.peran ? a.nama.localeCompare(b.nama) : a.peran === 'owner' ? -1 : 1); });
  }
});

CC.daftar('pengguna.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var f = {}, semua = CC.env.db.all('Pengguna');
    var data = {
      nama: CC.teks(p.nama, 80), email: CC.normEmail(p.email), username: CC.teks(p.username, 30).toLowerCase(),
      peran: p.peran, sebutan: p.sebutan === undefined ? undefined : CC.teks(p.sebutan, 40), panggilan: p.panggilan === undefined ? undefined : CC.teks(p.panggilan, 30), aktif: p.aktif === undefined ? true : CC.bool(p.aktif)
    };
    ['sebutan', 'panggilan'].forEach(function (k) { if (data[k] === undefined) delete data[k]; });
    var izin = p.izin === undefined ? null : data.peran === 'kasir' ? CC.izinRapi_(p.izin) : [];       // v1.7.0: akses tambahan (hanya kasir)
    if (izin) data.izin = izin.join(',');
    else if (data.peran === 'owner') data.izin = '';
    if (!data.nama) f.nama = 'Nama wajib diisi.';
    if (['owner', 'kasir'].indexOf(data.peran) < 0) f.peran = 'Pilih Owner atau Kasir.';
    if (data.email && !CC.emailValid(data.email)) f.email = 'Format email tidak valid.';
    if (!data.username) f.username = 'Username wajib diisi (dipakai masuk bersama PIN).';
    else if (data.username && !/^[a-z0-9._-]{3,30}$/.test(data.username)) f.username = '3–30 huruf kecil/angka, tanpa spasi.';
    semua.forEach(function (r) {
      if (r.id === p.id) return;
      if (data.email && CC.normEmail(r.email) === data.email) f.email = 'Email sudah dipakai ' + r.nama + '.';
      if (data.username && String(r.username || '').toLowerCase() === data.username) f.username = 'Username sudah dipakai ' + r.nama + '.';
    });
    if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Periksa kembali data pengguna.', f);

    if (p.id) {
      var lama = CC.env.db.get('Pengguna', p.id);
      if (!lama) throw CC.galat('NOT_FOUND', 'Pengguna tidak ditemukan.');
      if (p.id === ctx.user.id && (data.peran !== 'owner' || !data.aktif)) throw CC.galat('VALIDATION', 'Anda tidak bisa menonaktifkan atau menurunkan peran akun sendiri.');
      var ownerAktif = semua.filter(function (r) { return r.peran === 'owner' && CC.bool(r.aktif) && r.id !== p.id; }).length;
      if (lama.peran === 'owner' && (data.peran !== 'owner' || !data.aktif) && ownerAktif === 0) throw CC.galat('VALIDATION', 'Minimal harus ada satu Owner aktif.');
      var izinLama = lama.izin;
      CC.env.db.update('Pengguna', p.id, data);
      if (lama.peran !== data.peran || (CC.bool(lama.aktif) && !data.aktif)) CC.env.sesi.cabut(p.id);   // keluarkan dari semua perangkat
      CC.audit(ctx, 'pengguna.ubah', data.nama + ' (' + data.peran + (data.aktif ? '' : ', nonaktif') + ')');
      if (izin && izin.join(',') !== CC.izinRapi_(izinLama).join(',')) CC.audit(ctx, 'pengguna.izin', data.nama + ': akses tambahan ' + (izin.join(', ') || 'dikosongkan'));
      return CC.publikPengguna(CC.env.db.get('Pengguna', p.id));
    }
    var baru = { id: 'u-' + CC.env.uuid().slice(0, 8), foto_url: '', login_terakhir: '', dibuat: CC.waktuStr() };
    Object.keys(data).forEach(function (k) { baru[k] = data[k]; });
    CC.env.db.insert('Pengguna', [baru]);
    CC.audit(ctx, 'pengguna.tambah', baru.nama + ' (' + baru.peran + ')');
    return CC.publikPengguna(baru);
  }
});

/* v1.9.0: hapus akun. Riwayat transaksi, shift, dan log tidak ikut terhapus (nama tersimpan di catatannya). */
CC.daftar('pengguna.hapus', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var u = CC.env.db.get('Pengguna', p.id);
    if (!u) return { id: p.id, ganda: true };
    if (u.id === ctx.user.id) throw CC.galat('VALIDATION', 'Anda tidak bisa menghapus akun sendiri.');
    if (u.peran === 'owner' && !CC.env.db.all('Pengguna').some(function (r) { return r.peran === 'owner' && CC.bool(r.aktif) && r.id !== u.id; })) throw CC.galat('VALIDATION', 'Minimal harus ada satu Owner aktif.');
    if (CC.env.db.all('Shift').some(function (s) { return s.status === 'buka' && s.kasir_id === u.id; })) throw CC.galat('VALIDATION', 'Shift ' + u.nama + ' masih terbuka. Tutup dulu shiftnya, baru hapus akunnya.');
    CC.env.db.hapusJika('Pengguna', function (r) { return r.id === u.id; });
    CC.env.pin.hapus(u.id); CC.env.sesi.cabut(u.id);
    CC.audit(ctx, 'pengguna.hapus', u.nama + ' (@' + (u.username || '-') + ', ' + u.peran + ')');
    return { id: u.id };
  }
});

/* Akun kasir contoh dari pemasangan awal yang tidak dipakai (nonaktif & belum diganti) */
CC.KASIR_CONTOH = { 'd-u3': 'dina', 'd-u4': 'rina', 'd-u5': 'hendra' };
CC.hapusKasirContoh_ = function () {
  var sibuk = {}; CC.env.db.all('Shift').forEach(function (s) { if (s.status === 'buka') sibuk[s.kasir_id] = 1; });
  var L = CC.env.db.all('Pengguna').filter(function (u) { return CC.KASIR_CONTOH[u.id] && CC.KASIR_CONTOH[u.id] === String(u.username || '').toLowerCase() && u.peran === 'kasir' && !CC.bool(u.aktif) && !sibuk[u.id]; });
  if (!L.length) return [];
  CC.env.db.hapusJika('Pengguna', function (r) { return L.indexOf(r) > -1; });
  L.forEach(function (u) { CC.env.pin.hapus(u.id); CC.env.sesi.cabut(u.id); });
  CC.audit({ user: { nama: 'Sistem' } }, 'pengguna.hapus', 'Kasir contoh dihapus: ' + L.map(function (u) { return u.nama; }).join(', '));
  return L.map(function (u) { return u.id; });
};
/* Akun contoh yang sudah diganti menjadi akun sungguhan (nama/username lain) tidak boleh ikut terhapus oleh "Hapus data demo" */
CC.akunDemoAsli_ = function (u) {
  var N = { 'd-u2': 'budi', 'd-u3': 'dina', 'd-u4': 'rina', 'd-u5': 'hendra' }, un = String(u.username || '').toLowerCase();
  return N[u.id] ? N[u.id] === un : /^d-/.test(String(u.id));
};

CC.pinLemah = function (pin) {
  if (/^(\d)\1{5}$/.test(pin)) return true;
  return '0123456789'.indexOf(pin) > -1 || '9876543210'.indexOf(pin) > -1;
};
CC.daftar('pengguna.pin', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var u = CC.env.db.get('Pengguna', p.id);
    if (!u) throw CC.galat('NOT_FOUND', 'Pengguna tidak ditemukan.');
    if (!u.username) throw CC.galat('VALIDATION', 'Isi username ' + u.nama.split(' ')[0] + ' dulu (Ubah), baru atur PIN.');
    var pin = String(p.pin || '');
    if (!/^\d{6}$/.test(pin)) throw CC.galat('VALIDATION', 'PIN harus 6 angka.', { pin: 'Harus 6 angka.' });
    if (CC.env.mode !== 'demo' && CC.pinLemah(pin)) throw CC.galat('VALIDATION', 'PIN terlalu mudah ditebak. Hindari angka sama atau berurutan.', { pin: 'Terlalu mudah ditebak.' });
    CC.env.pin.set(u.id, pin);
    if (u.id !== ctx.user.id) CC.env.sesi.cabut(u.id);          // PIN milik sendiri: perangkat ini tetap masuk
    CC.env.percobaan.reset('pin_' + String(u.username || '').toLowerCase());
    CC.audit(ctx, 'pengguna.pin', 'Atur ulang PIN ' + u.nama);
    return { ok: true };
  }
});

/* ---------- Semua peran: foto profil sendiri ---------- */
CC.daftar('profil.foto', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    if (ctx.user.id === 'darurat') throw CC.galat('VALIDATION', 'Akses darurat tidak punya profil.');
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(String(p.foto || ''))) throw CC.galat('VALIDATION', 'Foto harus PNG, JPG, atau WEBP.');
    if (p.foto.length > 600000) throw CC.galat('VALIDATION', 'Foto terlalu besar. Pilih foto lain.');
    var simpan = CC.env.simpanGambar(p.foto, 'profil', 'profil-' + ctx.user.id);
    var url = p.foto.length <= 45000 ? p.foto : simpan.url;
    CC.env.db.update('Pengguna', ctx.user.id, { foto_url: url });
    CC.audit(ctx, 'profil.foto', 'Ganti foto profil');
    return CC.publikPengguna(CC.env.db.get('Pengguna', ctx.user.id));
  }
});
