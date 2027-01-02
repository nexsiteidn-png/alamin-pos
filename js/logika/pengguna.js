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
    aktif: CC.bool(u.aktif), batasPerangkat: CC.batasPerangkat_(u), loginTerakhir: u.login_terakhir || '', izin: u.peran === 'kasir' ? CC.izinRapi_(u.izin) : []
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
CC.sesiUntuk_ = function (u, cara, p) {
  var prk = CC.catatPerangkat_(u, p || {});                      // v1.10.0: melempar PERANGKAT_PENUH bila batas akun tercapai
  CC.env.db.update('Pengguna', u.id, { login_terakhir: CC.waktuStr() });
  CC.audit({ user: { nama: u.nama } }, 'auth.masuk', 'Masuk lewat ' + cara);
  return { token: CC.buatToken({ id: u.id, peran: u.peran, nama: u.nama, email: u.email, prk: prk }), me: CC.publikPengguna(u) };
};
CC.idPerangkat_ = function (x) { var id = String((x && x.id) || '').toLowerCase(); return /^[a-z0-9]{8,40}$/.test(id) ? id : 'x' + CC.env.uuid().replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 20); };
/* Daftarkan perangkat yang masuk. Batas penuh → login ditahan sampai pengguna memilih perangkat mana yang dikeluarkan (p.keluarkan: [id]). */
CC.catatPerangkat_ = function (u, p) {
  var per = CC.env.perangkat; if (!per) return '';
  if (per.muat) per.muat();                                      // di dalam kunci tulis: baca catatan terbaru, bukan salinan awal eksekusi
  var id = CC.idPerangkat_(p.perangkat), nama = CC.teks((p.perangkat || {}).nama, 60) || 'Perangkat', kini = CC.env.now().getTime();
  var aktif = CC.perangkatAktif_(u.id), lain = aktif.filter(function (x) { return x.id !== id; }), batas = CC.batasPerangkat_(u);
  if (batas && lain.length >= batas) {
    if (!p.keluarkan) throw CC.galat('PERANGKAT_PENUH', 'Akun ini sudah dipakai di ' + lain.length + ' perangkat (batasnya ' + batas + ').', { batas: batas, perangkat: lain.map(function (x) { return CC.perangkatPublik_(x); }) });
    var pilih = [].concat(p.keluarkan).map(String), keluar = lain.filter(function (x) { return pilih.indexOf(x.id) > -1; });
    lain = lain.filter(function (x) { return keluar.indexOf(x) < 0; });
    while (lain.length >= batas) keluar.push(lain.pop());        // masih lebih: yang paling lama masuk ikut dikeluarkan
    keluar.forEach(function (x) { per.hapus(u.id, x.id); });
    CC.audit({ user: { nama: u.nama } }, 'auth.perangkat', 'Dikeluarkan dari ' + keluar.map(function (x) { return x.n; }).join(', ') + ' karena masuk di ' + nama);
  }
  per.daftar(u.id).forEach(function (x) { if (aktif.every(function (y) { return y.id !== x.id; })) per.hapus(u.id, x.id); });      // buang catatan yang sudah kedaluwarsa
  per.simpan(u.id, id, { n: nama, m: kini, t: kini });
  return id;
};
CC.daftar('auth.keluar', {                                       // tombol Keluar: lepaskan jatah perangkat ini
  roles: ['owner', 'kasir'],
  fn: function (ctx) { if (ctx.user.prk && CC.env.perangkat) CC.env.perangkat.hapus(ctx.user.id, ctx.user.prk); delete ctx.sesi.tokenBaru; return { ok: true }; }
});
CC.daftar('pengguna.perangkatKeluar', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var u = CC.env.db.get('Pengguna', p.id); if (!u) throw CC.galat('NOT_FOUND', 'Pengguna tidak ditemukan.');
    if (u.id === ctx.user.id && p.perangkat === ctx.user.prk) throw CC.galat('VALIDATION', 'Ini perangkat yang sedang Anda pakai. Gunakan tombol Keluar.');
    var x = CC.perangkatAktif_(u.id).filter(function (y) { return y.id === p.perangkat; })[0]; if (!x) return { id: p.perangkat, ganda: true };
    CC.env.perangkat.hapus(u.id, x.id); CC.env.db.update('Pengguna', u.id, { login_terakhir: u.login_terakhir });      // versi tab naik → perangkat itu langsung mendapat kabar
    CC.audit(ctx, 'pengguna.perangkat', u.nama + ': dikeluarkan dari ' + x.n);
    return { id: x.id };
  }
});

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
    return CC.sesiUntuk_(u, 'Google', p);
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
    return CC.sesiUntuk_(u, 'PIN', p);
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
      if (r.pids && r.pids.length <= 150) { if (!p.kat) o.stok = CC.potonganStok_(CC.peranKatalog_(ctx.user), r.pids); } else o.penuh = true;
    }
    // v1.14.0: perubahan produk / satuan / kategori / supplier juga dikirim sebagai potongan, tidak perlu mengunduh ulang katalog
    if (p.kat && CC.env.versiTab && !o.penuh && r.pids && ['Produk', 'Batch', 'Satuan_Konversi', 'Kategori', 'Supplier', 'Pengaturan'].some(function (t) { return ubah.indexOf(t) > -1; }))
      o.kat = CC.katalogUbahan_(CC.peranKatalog_(ctx.user), r.pids, { P: lama.Produk, B: lama.Batch, S: lama.Satuan_Konversi, K: lama.Kategori, U: lama.Supplier, A: lama.Pengaturan });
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
      if (bisa('stok')) badge.stokMenipis = CC.env.db.all('Produk').filter(function (r) { return CC.bool(r.aktif) && CC.angka(r.stok_min) > 0 && CC.angka(r.stok) <= CC.angka(r.stok_min); }).length;
      if (bisa('stok')) badge.hampirED = CC.env.db.all('Batch').filter(function (b) { return CC.angka(b.sisa) > 0 && b.ed && CC.selisihHari(hari, String(b.ed).slice(0, 10)) <= 90; }).length;
      if (bisa('stok')) try { badge.laporanStok = CC.env.db.all('Laporan_Stok').filter(function (r) { return r.status === 'baru'; }).length; } catch (e) { badge.laporanStok = 0; }   // tab v2 belum dimigrasi
      if (bisa('pembelian')) try { badge.spMenunggu = CC.env.db.all('Surat_Pesanan').filter(function (r) { return r.status === 'menunggu'; }).length; } catch (e) { badge.spMenunggu = 0; }   // tab v6 belum dimigrasi
      if (bisa('pembelian')) try { var hu = CC.hutang_ ? CC.hutang_() : null; badge.jatuhTempo = hu ? hu.dekat.n + hu.lewat.n : 0; badge.lewatTempo = hu ? hu.lewat.n : 0; } catch (e) { badge.jatuhTempo = 0; }
      if (bisa('piutang')) try { var pi = CC.piutang_ ? CC.piutang_() : null; badge.piutangTempo = pi ? pi.dekat.n + pi.lewat.n : 0; badge.piutangLewat = pi ? pi.lewat.n : 0; } catch (e) { badge.piutangTempo = 0; }   // v7
    }
    try { badge.perluPindah = CC.perluPindah_ ? CC.perluPindah_().length : 0; } catch (e) { badge.perluPindah = 0; }      // v7: Gudang → Etalase (owner & kasir)
    return {
      me: me, hpAtur: true, menu: CC.menuUntuk(u.peran, u.izin), izinTersedia: u.peran === 'owner' ? CC.IZIN.map(function (z) { return { id: z.id, judul: z.judul, ket: z.ket, ikon: z.ikon, modal: !!z.modal }; }) : undefined, branding: CC.branding(s), toko: CC.setelanPublik(s),
      badge: badge, server: { versi: CC.VERSI, tahap: CC.TAHAP, mode: CC.env.mode, skema: CC.SKEMA_VERSI, rilis: CC.RILIS, sinyal: !!CC.env.sinyal, bayarKetat: true, antre: 2 }
    };
  }
});

/* ---------- Owner: kelola pengguna ---------- */
CC.daftar('pengguna.list', {
  roles: ['owner'],
  fn: function (ctx) {
    return CC.env.db.all('Pengguna').map(function (r) {
      var o = CC.publikPengguna(r); o.punyaPin = CC.env.pin.ada(r.id); o.perangkat = CC.perangkatAktif_(r.id).map(function (x) { return CC.perangkatPublik_(x, ctx.user.id === r.id ? ctx.user.prk : ''); }); return o;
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
    if (p.batas_perangkat !== undefined) { data.batas_perangkat = Math.floor(CC.angka(p.batas_perangkat)); if (CC.BATAS_PERANGKAT.indexOf(data.batas_perangkat) < 0) f.batas_perangkat = 'Pilih 1 perangkat, 2 perangkat, atau tidak dibatasi.'; }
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
      var izinLama = lama.izin, batasLama = lama.batas_perangkat;
      CC.env.db.update('Pengguna', p.id, data);
      if (lama.peran !== data.peran || (CC.bool(lama.aktif) && !data.aktif)) CC.env.sesi.cabut(p.id);   // keluarkan dari semua perangkat
      if (data.batas_perangkat !== undefined && data.batas_perangkat !== CC.batasPerangkat_({ batas_perangkat: batasLama })) CC.terapkanBatas_(ctx, p, data);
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

/* Batas baru langsung berlaku: perangkat terbaru dipertahankan, sisanya keluar. Perangkat yang sedang dipakai Owner tidak pernah ikut keluar. */
CC.terapkanBatas_ = function (ctx, p, data) {
  var per = CC.env.perangkat; if (!per) return;
  var sendiri = p.id === ctx.user.id, n = data.batas_perangkat;
  if (sendiri && !ctx.user.prk) {                                // sesi Owner ini dibuat sebelum v1.10.0: beri tanda perangkat agar tidak ikut terputus
    var id = CC.idPerangkat_(p.perangkat), t = CC.env.now().getTime(); per.simpan(p.id, id, { n: CC.teks((p.perangkat || {}).nama, 60) || 'Perangkat', m: t, t: t });
    ctx.user.prk = id; ctx.sesi.tokenBaru = CC.buatToken(ctx.user);
  }
  CC.audit(ctx, 'pengguna.batas', data.nama + ': ' + (n ? 'maksimal ' + n + ' perangkat' : 'perangkat tidak dibatasi'));
  if (!n) return;
  var L = CC.perangkatAktif_(p.id); if (sendiri) L.sort(function (a, b) { return (b.id === ctx.user.prk) - (a.id === ctx.user.prk) || b.t - a.t; });
  L.slice(n).forEach(function (x) { per.hapus(p.id, x.id); });
};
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
