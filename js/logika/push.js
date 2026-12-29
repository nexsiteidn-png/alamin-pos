/* =====================================================================
 * ALAMIN POS — Push notification (BERSAMA) · v1.7.0
 *  - Logika hanya MENULIS antrean (tab Antrean_Notif, kanal "push"); pengiriman terenkripsi ke
 *    perangkat dikerjakan backend/Push.gs di luar lock, jadi kasir tidak pernah menunggu.
 *  - Penerima mengikuti hak akses: Owner, pemegang izin terkait, atau orang yang ditunjuk.
 *    Pelaku kejadian tidak menerima kabar tentang perbuatannya sendiri.
 *  - Tidak berulang: setiap kabar punya `kunci`. Kunci yang sudah pernah diantrekan untuk pengguna
 *    yang sama tidak dikirim lagi. Tagihan hanya dikabarkan pada hari-hari penting (H-7, H-3, H-1,
 *    hari H, lalu tiap 7 hari setelah lewat); stok hanya saat BARU menyentuh batas minimum.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.PUSH_JENIS = [
  { id: 'tagihan', judul: 'Tagihan & hutang', ket: 'Faktur PBF dan piutang yang mendekati atau lewat jatuh tempo', izin: ['pembelian', 'piutang'] },
  { id: 'stok', judul: 'Stok & kedaluwarsa', ket: 'Obat yang baru menipis atau habis, dan batch yang mendekati kedaluwarsa', izin: ['stok'] },
  { id: 'transaksi', judul: 'Transaksi penting', ket: 'Transaksi besar, pembatalan (void), dan retur', izin: [] },
  { id: 'shift', judul: 'Tutup shift', ket: 'Ringkasan shift dan selisih uang laci', izin: [] },
  { id: 'laporan', judul: 'Laporan & persetujuan', ket: 'Laporan stok dari kasir, tanggapan laporan, dan Surat Pesanan yang menunggu', izin: '*' }
];
CC.PUSH_MAKS_PERANGKAT = 8;
CC.HARI_TAGIHAN = { '7': 1, '3': 1, '1': 1, '0': 1 };

CC.jenisPushUntuk_ = function (u) {
  return CC.PUSH_JENIS.filter(function (j) { return u.peran === 'owner' || j.izin === '*' || j.izin.some(function (z) { return CC.punyaIzin_(u, z); }); });
};
CC.langganan_ = function () { try { return CC.env.db.all('Push_Langganan'); } catch (e) { return []; } };       // tab v8 belum ada → tidak ada penerima
CC.matiPush_ = function (r) { return String(r.mati || '').split(',').filter(Boolean); };

/**
 * Antrekan satu kabar. o: { jenis, kunci, judul, isi, url, izin:[…] (selain Owner), ke:[id pengguna] | null }
 * Tidak pernah menggagalkan aksi utamanya. Hasil: jumlah pengguna yang diantrekan.
 */
CC.push_ = function (ctx, o) {
  try {
    var L = CC.langganan_(); if (!L.length || !CC.bool(CC.setelan().push_aktif)) return 0;
    var punya = {}; L.forEach(function (r) { if (CC.matiPush_(r).indexOf(o.jenis) < 0) punya[r.pengguna_id] = 1; });
    var pelaku = ctx && ctx.user ? ctx.user.id : '';
    var ke = CC.env.db.all('Pengguna').filter(function (u) {
      if (!punya[u.id] || !CC.bool(u.aktif) || u.id === pelaku) return false;
      if (o.ke) return o.ke.indexOf(u.id) > -1;
      if (u.peran === 'owner') return true;
      var iz = CC.izinRapi_(u.izin); return (o.izin || []).some(function (z) { return iz.indexOf(z) > -1; });
    });
    if (!ke.length) return 0;
    var ada = {}; CC.env.db.all('Antrean_Notif').forEach(function (r) { if (r.kanal === 'push') ada[r.tujuan + '|' + r.ref] = 1; });
    var kunci = CC.teks(o.kunci, 80), rows = ke.filter(function (u) { return !ada[u.id + '|' + kunci]; }).map(function (u) {
      return { id: 'n-' + CC.env.uuid().slice(0, 10), kanal: 'push', tujuan: u.id, nama: CC.teks(u.nama, 80), subjek: CC.teks(o.judul, 90), pesan: CC.teks(o.isi, 240), html: CC.teks(o.url, 160),
        event: 'push_' + o.jenis, ref: kunci, status: 'antri', percobaan: 0, dibuat: CC.waktuStr(), dikirim: '', galat: '', diambil: '', respon: '' };
    });
    if (rows.length) { CC.env.db.insert('Antrean_Notif', rows); if (CC.env.notif) CC.env.notif.tandai(); }
    return rows.length;
  } catch (e) { if (CC.env && CC.env.log) CC.env.log('push', e.message); return 0; }
};

/* ---------- Info bergulir di Dashboard: satu tagihan = satu baris ---------- */
CC.infoTagihan_ = function () {
  var hari = CC.tglStr(), S = CC.peta(CC.env.db.all('Supplier')), out = [];
  CC.env.db.all('Faktur_Pembelian').forEach(function (f) { var r = CC.ringkasFaktur_(f, S, hari); if (r.level === 'lewat' || r.level === 'dekat') out.push({ jenis: 'hutang', id: r.id, nama: r.supplier, no: r.no, hari: r.hari, tempo: r.jatuh_tempo, sisa: r.sisa }); });
  if (CC.ringkasPiutang_) CC.env.db.all('Piutang').forEach(function (p) { var r = CC.ringkasPiutang_(p, hari); if (r.level === 'lewat' || r.level === 'dekat') out.push({ jenis: 'piutang', id: r.id, nama: r.pelanggan, no: r.no, hari: r.hari, tempo: r.jatuh_tempo, sisa: r.sisa }); });
  return out.sort(function (a, b) { return a.hari - b.hari || b.sisa - a.sisa; }).slice(0, 60);
};

/* ---------- Kabar harian (dipanggil pemicu sekali sehari, mulai pukul 08.00) ---------- */
CC.teksHari_ = function (h) { return h < 0 ? 'lewat ' + Math.abs(h) + ' hari' : h === 0 ? 'jatuh tempo hari ini' : 'jatuh tempo ' + h + ' hari lagi'; };
CC.pushHarian_ = function () {
  var hari = CC.tglStr(), n = 0;
  var penting = CC.infoTagihan_().filter(function (t) { return CC.HARI_TAGIHAN[String(t.hari)] || (t.hari < 0 && (t.hari === -1 || t.hari % 7 === 0)); });
  [['hutang', 'pembelian', '#/supplier', 'Hutang PBF'], ['piutang', 'piutang', '#/pelanggan/piutang', 'Piutang pelanggan']].forEach(function (g) {
    var a = penting.filter(function (t) { return t.jenis === g[0]; }); if (!a.length) return;
    var satu = a[0], total = a.reduce(function (s, t) { return s + t.sisa; }, 0);
    n += CC.push_(null, { jenis: 'tagihan', kunci: g[0] + '-' + hari, izin: [g[1]], url: g[2],
      judul: a.length === 1 ? g[3] + ' ' + CC.teksHari_(satu.hari) : a.length + ' ' + g[3].toLowerCase() + ' perlu ditindaklanjuti',
      isi: a.length === 1 ? satu.nama + ' · ' + satu.no + ' · ' + CC.rpTeks_(satu.sisa) : 'Total ' + CC.rpTeks_(total) + ' · terdekat ' + satu.nama + ' (' + CC.teksHari_(satu.hari) + ')' });
  });
  // Batch yang HARI INI genap H-90 / H-30 / H-7 / hari kedaluwarsa
  var P = CC.peta(CC.env.db.all('Produk')), ed = [];
  CC.env.db.all('Batch').forEach(function (b) {
    if (CC.angka(b.sisa) <= 0 || !b.ed) return; var h = CC.selisihHari(hari, String(b.ed).slice(0, 10));
    if (h === 90 || h === 30 || h === 7 || h === 0) ed.push({ nama: (P[b.produk_id] || {}).nama || b.produk_id, h: h, batch: b.no_batch });
  });
  if (ed.length) { ed.sort(function (a, b) { return a.h - b.h; });
    n += CC.push_(null, { jenis: 'stok', kunci: 'ed-' + hari, izin: ['stok'], url: '#/inventori/batch', judul: ed.length === 1 ? ed[0].nama + (ed[0].h ? ' kedaluwarsa ' + ed[0].h + ' hari lagi' : ' kedaluwarsa hari ini') : ed.length + ' batch mendekati kedaluwarsa',
      isi: ed.slice(0, 3).map(function (x) { return x.nama + ' (' + (x.h ? 'H-' + x.h : 'hari ini') + ')'; }).join(', ') + (ed.length > 3 ? ', dan ' + (ed.length - 3) + ' lainnya' : '') }); }
  // Rapikan: kabar push > 45 hari & tanda terima sinkron > 60 hari
  var batas = CC.tambahHari(hari, -45), batas2 = CC.tambahHari(hari, -60);
  if (CC.env.db.all('Antrean_Notif').some(function (r) { return r.kanal === 'push' && String(r.dibuat).slice(0, 10) < batas; })) CC.env.db.hapusJika('Antrean_Notif', function (r) { return r.kanal === 'push' && String(r.dibuat).slice(0, 10) < batas; });
  if (CC.env.db.all('Sinkron_Masuk').some(function (r) { return String(r.waktu).slice(0, 10) < batas2; })) CC.env.db.hapusJika('Sinkron_Masuk', function (r) { return String(r.waktu).slice(0, 10) < batas2; });
  return n;
};
/* Obat yang sedang di bawah minimum */
CC.menipis_ = function () { return CC.env.db.all('Produk').filter(function (p) { return CC.bool(p.aktif) && CC.angka(p.stok_min) > 0 && CC.angka(p.stok) <= CC.angka(p.stok_min); }); };
/* lama = daftar id pada pemeriksaan sebelumnya (null = pertama kali). Hanya yang BARU menipis dikabarkan. Hasil: daftar id terkini. */
CC.pushStok_ = function (lama) {
  var kini = CC.menipis_(), S = {}; (lama || []).forEach(function (id) { S[id] = 1; });
  var baru = kini.filter(function (p) { return !S[p.id]; });
  if (baru.length) {
    baru.sort(function (a, b) { return CC.angka(a.stok) - CC.angka(b.stok); });
    var sat = function (p) { return CC.angka(p.stok) <= 0 ? 'habis' : 'sisa ' + CC.angka(p.stok) + ' ' + (p.satuan_dasar || ''); };
    CC.push_(null, { jenis: 'stok', kunci: 'stok-' + CC.tglStr() + '-' + CC.env.hash(baru.map(function (p) { return p.id; }).join(',')).slice(0, 10), izin: ['stok'], url: '#/inventori',
      judul: baru.length === 1 ? baru[0].nama + (CC.angka(baru[0].stok) <= 0 ? ' habis' : ' menipis') : baru.length + ' obat ' + (lama ? 'baru saja menipis' : 'stoknya menipis'),
      isi: baru.length === 1 ? 'Stok ' + sat(baru[0]) + ' · minimum ' + CC.angka(baru[0].stok_min) : baru.slice(0, 3).map(function (p) { return p.nama + ' (' + sat(p) + ')'; }).join(', ') + (baru.length > 3 ? ', dan ' + (baru.length - 3) + ' lainnya' : '') });
  }
  return kini.map(function (p) { return p.id; });
};

/* ---------- Aksi ---------- */
CC.perangkatPush_ = function (uid) {
  return CC.langganan_().filter(function (r) { return r.pengguna_id === uid; }).map(function (r) { return { id: r.id, perangkat: r.perangkat || 'Perangkat', dibuat: r.dibuat || '', terakhir: r.terakhir || '', mati: CC.matiPush_(r) }; });
};
CC.daftar('push.info', {
  roles: ['owner', 'kasir'],
  fn: function (ctx) {
    var s = CC.setelan(), P = CC.env.push;
    return { siap: !!P, kunci: P ? P.kunciPublik() : '', aktif: CC.bool(s.push_aktif), batas: CC.angka(s.push_batas_trx),
      jenis: CC.jenisPushUntuk_(ctx.user).map(function (j) { return { id: j.id, judul: j.judul, ket: j.ket }; }), perangkat: CC.perangkatPush_(ctx.user.id), jumlahPerangkat: CC.langganan_().length };
  }
});
CC.HOST_PUSH = /^https:\/\/([\w-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\//;   // hanya layanan push resmi peramban
CC.daftar('push.daftar', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var db = CC.env.db, sub = p.sub || {}, k = sub.keys || {}, ep = String(sub.endpoint || '');
    if (ctx.user.id === 'darurat') throw CC.galat('VALIDATION', 'Akses darurat tidak bisa menerima notifikasi. Masuk dengan akun biasa.');
    if (!CC.env.push) throw CC.galat('CONFIG', 'Notifikasi luar aplikasi membutuhkan server (tidak tersedia di mode demo).');
    if (ep.length > 900 || !(CC.HOST_PUSH.test(ep) || (CC.env.push.izinkanHost && CC.env.push.izinkanHost(ep)))) throw CC.galat('VALIDATION', 'Alamat layanan notifikasi peramban ini tidak dikenal.');
    if (!/^[\w-]{80,100}$/.test(String(k.p256dh || '')) || !/^[\w-]{16,40}$/.test(String(k.auth || ''))) throw CC.galat('VALIDATION', 'Data langganan notifikasi tidak lengkap. Matikan lalu aktifkan lagi.');
    var sah = CC.PUSH_JENIS.map(function (j) { return j.id; }), mati = (Array.isArray(p.mati) ? p.mati : []).filter(function (x) { return sah.indexOf(x) > -1; }).join(',');
    var semua = db.all('Push_Langganan'), ada = semua.filter(function (r) { return r.endpoint === ep; })[0], w = CC.waktuStr();
    var row = { pengguna_id: ctx.user.id, endpoint: ep, p256dh: String(k.p256dh), auth: String(k.auth), perangkat: CC.teks(p.perangkat, 60) || 'Perangkat', mati: mati, gagal: 0 };
    if (ada) { db.update('Push_Langganan', ada.id, row); return { id: ada.id, perangkat: CC.perangkatPush_(ctx.user.id) }; }
    var milik = semua.filter(function (r) { return r.pengguna_id === ctx.user.id; }).sort(function (a, b) { return String(a.dibuat).localeCompare(String(b.dibuat)); });
    if (milik.length >= CC.PUSH_MAKS_PERANGKAT) { var tua = milik[0].id; db.hapusJika('Push_Langganan', function (r) { return r.id === tua; }); }
    row.id = 'ps-' + CC.env.uuid().slice(0, 8); row.dibuat = w; row.terakhir = '';
    db.insert('Push_Langganan', [row]); CC.audit(ctx, 'push.daftar', row.perangkat);
    return { id: row.id, perangkat: CC.perangkatPush_(ctx.user.id) };
  }
});
CC.daftar('push.hapus', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx, p) {
    var n = CC.env.db.hapusJika('Push_Langganan', function (r) { return r.pengguna_id === ctx.user.id && ((p.endpoint && r.endpoint === p.endpoint) || (p.id && r.id === p.id)); });
    return { dihapus: n, perangkat: CC.perangkatPush_(ctx.user.id) };
  }
});
CC.daftar('push.uji', {
  roles: ['owner', 'kasir'], tulis: true,
  fn: function (ctx) {
    if (!CC.langganan_().some(function (r) { return r.pengguna_id === ctx.user.id; })) throw CC.galat('VALIDATION', 'Aktifkan dulu notifikasi di perangkat ini.');
    var w = CC.waktuStr();
    CC.env.db.insert('Antrean_Notif', [{ id: 'n-' + CC.env.uuid().slice(0, 10), kanal: 'push', tujuan: ctx.user.id, nama: ctx.user.nama, subjek: 'Notifikasi AL AMIN POS aktif', pesan: 'Pesan uji pukul ' + w.slice(11) + '. Kabar penting akan muncul seperti ini.',
      html: '#/', event: 'push_uji', ref: 'uji-' + CC.env.uuid().slice(0, 8), status: 'antri', percobaan: 0, dibuat: w, dikirim: '', galat: '', diambil: '', respon: '' }]);
    if (CC.env.notif) CC.env.notif.tandai();
    return { ok: true };
  }
});
/* Dipanggil diam-diam oleh aplikasi sesudah kejadian → push terkirim dalam hitungan detik, tidak menunggu pemicu 5 menit */
CC.daftar('push.kuras', {
  roles: ['owner', 'kasir'],
  fn: function (ctx) {
    if (!CC.env.notif || !CC.env.push) return { n: 0 };
    var h = CC.env.notif.proses({ kanal: 'push', oleh: 'Aplikasi' }), punyaku = h.filter(function (x) { return x.tujuan === ctx.user.id; })[0];
    return { n: h.filter(function (x) { return x.ok; }).length, saya: punyaku ? { ok: punyaku.ok, pesan: punyaku.ok ? '' : punyaku.galat } : null };
  }
});
CC.daftar('push.setel', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var b = Math.round(CC.angka(p.batas)); if (b < 0 || b > 1e9) throw CC.galat('VALIDATION', 'Batas nominal tidak valid.', { batas: '0 atau lebih.' });
    CC.simpanSetelan_({ push_aktif: CC.bool(p.aktif) ? 'ya' : 'tidak', push_batas_trx: String(b) });
    CC.audit(ctx, 'push.setel', (CC.bool(p.aktif) ? 'aktif' : 'nonaktif') + ' · batas transaksi ' + b);
    return { ok: true };
  }
});
