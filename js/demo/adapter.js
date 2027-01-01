/* =====================================================================
 * ALAMIN POS — Adaptor MODE DEMO (berjalan penuh di peramban)
 * Menjalankan logika bersama yang SAMA dengan server (CC.A), memakai data
 * contoh dari CC.demoData(). Perubahan kecil (pengguna, pengaturan) disimpan
 * di localStorage perangkat ini. Latensi buatan 84–140 ms meniru server.
 * Dimuat HANYA bila mode demo aktif.
 * ===================================================================== */
(function () {
  var KUNCI = 'alamin_demo_v7', SIMPAN_TAB = ['Pengguna', 'Pengaturan', 'Log_Audit'], kotor = {};   // tab lain disimpan hanya bila diubah
  var simpanan = {}; try { simpanan = JSON.parse(localStorage.getItem(KUNCI) || '{}'); } catch (e) { }
  var hariIni = (function () { var d = new Date(Date.now() + 7 * 3600e3); return d.toISOString().slice(0, 10); })();
  if (simpanan.hari && simpanan.hari !== hariIni) {     // data contoh dibangkitkan ulang per tanggal: buang transaksi uji hari sebelumnya
    var tetap = {}; SIMPAN_TAB.forEach(function (t) { if (simpanan.tab && simpanan.tab[t]) tetap[t] = simpanan.tab[t]; });
    simpanan = { tab: tetap, rahasia: simpanan.rahasia, pin: simpanan.pin, rev: simpanan.rev, prk: simpanan.prk, hapusDemo: simpanan.hapusDemo };
  }
  var T = CC.demoData(hariIni, { denganOwner: true });
  CC.TAB.forEach(function (t) { if (!T[t]) T[t] = []; });
  Object.keys(CC.PENGATURAN_BAWAAN).forEach(function (k) { T.Pengaturan.push({ id: k, nilai: CC.PENGATURAN_BAWAAN[k][0], keterangan: CC.PENGATURAN_BAWAAN[k][1] }); });
  // Tahap 6: apoteker penanggung jawab demo = Owner contoh (PIN persetujuan SP demo: 123456)
  T.Pengaturan.forEach(function (r) { if (r.id === 'sp_apoteker_id') r.nilai = 'd-u1'; if (r.id === 'sp_apoteker_hp') r.nilai = '0812-3456-7801'; });
  // Tahap 7: potongan harga golongan & buku kas contoh (mulai 30 hari lalu)
  var t7 = CC.DEMO_SETELAN_T7 ? CC.DEMO_SETELAN_T7(hariIni) : {};
  T.Pengaturan.forEach(function (r) { if (t7[r.id] !== undefined) r.nilai = t7[r.id]; });
  Object.keys(simpanan.tab || {}).forEach(function (t) { if (CC.SKEMA[t]) { T[t] = simpanan.tab[t]; kotor[t] = 1; } });
  // tab besar (Transaksi, Detail, Log, Resep): hanya baris baru & baris contoh yang diubah yang disimpan
  var ubahBesar = {};
  function besar(t) { return !!(CC.SKEMA[t] && CC.SKEMA[t].besar); }
  Object.keys(simpanan.besar || {}).forEach(function (t) {
    if (!CC.SKEMA[t]) return; kotor[t] = 1; ubahBesar[t] = {};
    var idx = {}; T[t].forEach(function (r, i) { idx[r.id] = i; });
    simpanan.besar[t].forEach(function (r) { if (/^d-/.test(String(r.id)) && idx[r.id] !== undefined) { T[t][idx[r.id]] = r; ubahBesar[t][r.id] = 1; } else T[t].push(r); });
  });
  if (simpanan.hapusDemo) CC.TAB.forEach(function (t) { if (SIMPAN_TAB.indexOf(t) < 0) T[t] = T[t].filter(function (r) { return !/^d-/.test(String(r.id)) && t.indexOf('Rekap') < 0; }); });
  function cadanganDemo() {                       // 3 cadangan Minggu malam terakhir sebagai contoh, plus yang dibuat manual di perangkat ini
    if (simpanan.cadangan) return simpanan.cadangan;
    var h = CC.tglStr(), dow = (CC.dariTgl(h + ' 12:00').getUTCDay() + 6) % 7, minggu = CC.tambahHari(h, -dow - 1);
    return [0, 7, 14].map(function (d) { var t = CC.tambahHari(minggu, -d); return { id: 'demo-cad-' + t, nama: 'Cadangan ALAMIN POS ' + t + ' 22.05', waktu: t + ' 22:05', url: '', oleh: 'Otomatis (mingguan)' }; });
  }
  var fotoDemo = {}, aiu = null;      // foto faktur & pemakaian AI di mode demo: sessionStorage tab ini (foto bisa ±500 KB, tidak ke localStorage)
  try { fotoDemo = JSON.parse(sessionStorage.getItem('alamin_demo_foto') || '{}'); } catch (e) { }
  function simpanFotoDemo() { try { var k = Object.keys(fotoDemo); while (k.length > 6) delete fotoDemo[k.shift()]; sessionStorage.setItem('alamin_demo_foto', JSON.stringify(fotoDemo)); } catch (e) { } }
  var rahasia = simpanan.rahasia || {}, pin = simpanan.pin || { 'd-u1': '123456', 'd-u2': '123456', 'd-u3': '123456', 'd-u4': '123456', 'SP_d-u1': '123456' }, rev = simpanan.rev || {}, prk = simpanan.prk || {};
  // v1.5.3: Admin juga masuk dengan username + PIN → Owner contoh = rofifah / 123456 (juga untuk data demo yang tersimpan sebelum v1.5.3)
  if (!pin['d-u1']) pin['d-u1'] = '123456';
  T.Pengguna.forEach(function (u) { if (u.id === 'd-u1' && !u.username && !T.Pengguna.some(function (x) { return String(x.username || '').toLowerCase() === 'rofifah'; })) u.username = 'rofifah'; });
  var coba = {}, stat = { n: 0, ms: 0, aksi: {}, ring: [], galat: 0 };
  function simpan() {
    try {
      var tab = {}, bsr = {};
      SIMPAN_TAB.concat(Object.keys(kotor)).forEach(function (t) {
        if (t === 'Log_Audit') tab[t] = T[t].slice(-200);
        else if (besar(t)) bsr[t] = T[t].filter(function (r) { return !/^d-/.test(String(r.id)) || (ubahBesar[t] || {})[r.id]; });
        else tab[t] = T[t];
      });
      localStorage.setItem(KUNCI, JSON.stringify({ hari: hariIni, tab: tab, besar: bsr, rahasia: rahasia, pin: pin, rev: rev, prk: prk, hapusDemo: simpanan.hapusDemo }));
    } catch (e) { console.warn('Demo: gagal menyimpan ke localStorage', e); }
  }
  // Salinan sebelum tulis (agar gagal validasi tidak meninggalkan perubahan setengah jadi)
  var jurnal = null;
  // tab besar yang hanya ditambah cukup dicatat panjangnya (tanpa menyalin ribuan baris setiap penjualan)
  function catatJurnal(t, ubahIsi) {
    kotor[t] = 1; if (!jurnal) return;
    var j = jurnal[t];
    if (!j) jurnal[t] = besar(t) && !ubahIsi ? { len: T[t].length } : JSON.parse(JSON.stringify(T[t]));
    else if (ubahIsi && !Array.isArray(j)) jurnal[t] = JSON.parse(JSON.stringify(T[t].slice(0, j.len)));
  }
  var db = {
    all: function (t) { return T[t] || []; },
    get: function (t, id) { var r = T[t] || []; for (var i = 0; i < r.length; i++) if (String(r[i].id) === String(id)) return r[i]; return null; },
    insert: function (t, rows) { catatJurnal(t); rows.forEach(function (r) { T[t].push(JSON.parse(JSON.stringify(r))); }); },
    append: function (t, rows) { db.insert(t, rows); },
    update: function (t, id, patch) { catatJurnal(t, true); if (besar(t) && /^d-/.test(String(id))) (ubahBesar[t] = ubahBesar[t] || {})[id] = 1; var r = db.get(t, id); if (!r) throw new Error('Baris ' + id + ' tidak ada di ' + t); Object.keys(patch).forEach(function (k) { r[k] = patch[k]; }); },
    ekor: function (t, n) { return (T[t] || []).slice(-n); },
    cari: function (t, kolom, nilai, maks) { return (T[t] || []).filter(function (r) { return String(r[kolom]) === String(nilai); }).slice(-(maks || 300)); },
    cariPola: function (t, kolom, pola, maks) { var re = new RegExp(pola); return (T[t] || []).filter(function (r) { return re.test(String(r[kolom])); }).slice(-(maks || 300)); },
    ubahCari: function (t, kolom, nilai, patch) { var n = 0; (T[t] || []).forEach(function (r) { if (String(r[kolom]) === String(nilai)) { db.update(t, r.id, patch); n++; } }); return n; },
    hapusJika: function (t, fn) { catatJurnal(t, true); var awal = T[t].length; T[t] = T[t].filter(function (r) { return !fn(r); }); return awal - T[t].length; }
  };
  function hashSederhana(s) {   // HMAC tiruan untuk mode demo (BUKAN untuk keamanan produksi)
    var h1 = 0x811c9dc5, h2 = 0x01000193; s = 'demo-rahasia|' + s;
    for (var i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619); h2 = Math.imul(h2 + s.charCodeAt(i), 2246822519); }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
  }
  CC.env = {
    versiTab: function () { return null; },
    mode: 'demo', db: db,
    now: function () { return new Date(); },
    uuid: function () { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36); },
    hmac: hashSederhana,
    hash: function (s) { return hashSederhana('h|' + s); },
    lock: function (fn) {
      jurnal = {};
      try { var r = fn(); jurnal = null; simpan(); return r; }
      catch (e) { Object.keys(jurnal || {}).forEach(function (t) { var j = jurnal[t]; if (Array.isArray(j)) T[t] = j; else T[t].length = j.len; }); jurnal = null; throw e; }
    },
    verifikasiGoogle: function () { throw CC.galat('AUTH', 'Mode demo tidak memakai login Google. Gunakan tombol akun demo.'); },
    pin: { set: function (id, p) { pin[id] = p; }, cek: function (id, p) { return pin[id] === p; }, ada: function (id) { return !!pin[id]; }, hapus: function (id) { delete pin[id]; } },
    percobaan: {
      cek: function (k) { var c = coba[k]; if (c && c.sampai > Date.now()) throw CC.galat('LOCKED', 'Terlalu banyak percobaan gagal. Coba lagi dalam ' + Math.ceil((c.sampai - Date.now()) / 60000) + ' menit.'); },
      gagal: function (k) { var c = coba[k] = coba[k] || { n: 0 }; c.n++; if (c.n >= 5) { c.sampai = Date.now() + 15 * 60000; c.n = 0; return 0; } return 5 - c.n; },
      reset: function (k) { delete coba[k]; }
    },
    darurat: { cek: function (u, s) { return u === 'darurat' && s === 'demo1234'; } },
    perangkat: {
      ambil: function (u, d) { return (prk[u] || {})[d] || null; }, hapus: function (u, d) { if (prk[u]) delete prk[u][d]; simpan(); },
      daftar: function (u) { return Object.keys(prk[u] || {}).map(function (d) { return Object.assign({ id: d }, prk[u][d]); }); },
      simpan: function (u, d, o) { prk[u] = prk[u] || {}; prk[u][d] = o; simpan(); }, segar: function (u, d, t) { if ((prk[u] || {})[d]) { prk[u][d].t = t; simpan(); } }
    },
    sesi: { revAt: function (uid) { return rev[uid] || 0; }, cabut: function (uid) { rev[uid] = Date.now(); } },
    rahasia: {
      get: function (k) { return CC.RAHASIA_DASHBOARD[k] && CC.RAHASIA_DASHBOARD[k].publik ? (rahasia[k] || '') : ''; },
      ada: function (k) { return !!rahasia[k]; },
      samar: function (k) { var v = rahasia[k] || ''; return !v ? '' : v.length <= 8 ? '••••••' : v.slice(0, 4) + '••••••' + v.slice(-3); },
      set: function (k, v) { rahasia[k] = v; }, hapus: function (k) { delete rahasia[k]; }
    },
    // 1.3.1: AI tiruan untuk mode demo — tidak memanggil Google; selalu mengembalikan hasil baca contoh faktur
    ai: {
      ada: function () { return true; },
      samar: function () { var v = rahasia.GEMINI_API_KEY || ''; return !v ? '' : v.slice(0, 4) + '••••••' + v.slice(-3); },
      generate: function (model, prompt, gambar) {
        if (!gambar || !gambar.length) return { teks: '{"ok":true,"pesan":"siap"}', ms: 640, demo: true };
        return { teks: JSON.stringify(CC.DEMO_FAKTUR_AI), ms: 2400, demo: true };
      },
      daftarModel: function () {
        return { model: [{ id: 'gemini-flash-latest', nama: 'Gemini Flash Latest' }, { id: 'gemini-flash-lite-latest', nama: 'Gemini Flash-Lite Latest' },
          { id: 'gemini-3.5-flash-lite', nama: 'Gemini 3.5 Flash-Lite' }, { id: 'gemini-3.5-flash', nama: 'Gemini 3.5 Flash' }], diambil: CC.waktuStr() };
      },
      catat: function (ok, ms, err) {
        var h = CC.tglStr(), u = aiu && aiu.tgl === h ? aiu : { tgl: h, n: 0, ok: 0, gagal: 0, ms: 0, err: '' };
        u.n++; if (ok) { u.ok++; u.ms = Math.round(u.ms ? u.ms * 0.7 + ms * 0.3 : ms); u.err = ''; } else { u.gagal++; u.err = String(err || '').slice(0, 160); }
        aiu = u;
      },
      pemakaian: function () { var h = CC.tglStr(); return aiu && aiu.tgl === h ? aiu : { tgl: h, n: 0, ok: 0, gagal: 0, ms: 0, err: '' }; }
    },
    // v1.20.0: cari foto online tiruan (gambar kotak obat digambar sendiri, tidak memakai internet)
    fotoWeb: {
      ada: function () { return true; },
      cari: function (q, hal) { var L = []; for (var i = 1; i <= 10; i++) { var u = 'https://contoh.demo/' + ((hal - 1) * 10 + i) + '/' + encodeURIComponent(q); L.push({ u: u, tu: u, j: 'Contoh ' + q, s: 'contoh.demo', w: 360, h: 360 }); } return { lagi: hal < 2, hasil: L }; },
      kecil: function (L) { return L.map(this.ambil); },
      ambil: function (u) {
        var m = u.match(/demo\/(\d+)\/(.*)$/), n = +m[1], c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 360;
        x.fillStyle = n % 5 === 0 ? '#7C8A9A' : '#fff'; x.fillRect(0, 0, 360, 360); x.fillStyle = 'hsl(' + n * 47 % 360 + ',62%,46%)'; x.fillRect(70, 90, 220, 180); x.fillStyle = '#fff'; x.fillRect(70, 200, 220, 34);
        x.font = '700 24px sans-serif'; x.textAlign = 'center'; x.fillText(decodeURIComponent(m[2]).slice(0, 16), 180, 150, 200); x.fillStyle = '#374151'; x.font = '600 17px sans-serif'; x.fillText('Contoh ' + n, 180, 223); return c.toDataURL('image/jpeg', .85);
      }
    },
    fotoFaktur: {
      simpan: function (dataUrl) { var id = 'demo-foto-' + Math.random().toString(36).slice(2, 10); fotoDemo[id] = dataUrl; simpanFotoDemo(); return id; },
      ambil: function (id) {
        if (id === 'demo-faktur-contoh') return 'img/demo/faktur-contoh.jpg';
        if (fotoDemo[id]) return fotoDemo[id];
        throw CC.galat('NOT_FOUND', 'Mode demo: foto faktur hanya tersimpan selama tab ini terbuka.');
      }
    },
    // Tahap 5: cadangan & arsip tiruan (mode demo tidak punya Google Drive)
    cadangan: {
      daftar: function () { return cadanganDemo().slice(0, 20); },
      terakhir: function () { var c = cadanganDemo()[0]; return c ? { waktu: c.waktu, oleh: c.oleh } : null; },
      buat: function (oleh) {
        var w = CC.waktuStr(), c = { id: 'demo-cad-' + Date.now().toString(36), nama: 'Cadangan ALAMIN POS ' + w.replace(':', '.'), waktu: w, url: '', oleh: oleh };
        simpanan.cadangan = [c].concat(cadanganDemo()).slice(0, CC.CADANGAN_SIMPAN || 12); simpan();
        return { id: c.id, nama: c.nama, waktu: w, url: '', dibuang: 0, demo: true };
      }
    },
    arsip: {
      batas: function () { return ''; }, cariPola: function () { return []; }, daftar: function () { return []; }, info: function () { return null; },
      jalankan: function (o) {
        var batas = CC.batasArsipBaru_(CC.tglStr()), lap = { batas: batas, tab: {}, total: 0, sisa: false, tahun: [], coba: !!(o && o.coba), demo: true };
        Object.keys(CC.ARSIP_TAB).forEach(function (t) { var k = CC.ARSIP_TAB[t], n = (T[t] || []).filter(function (r) { return String(r[k]).slice(0, 10) < batas; }).length; lap.tab[t] = n; lap.total += n; });
        return lap;                                          // data demo hanya 75 hari → tidak ada yang perlu diarsipkan
      }
    },
    // Tahap 6: notifikasi tiruan — mode demo tidak mengirim WA/email sungguhan, antrean langsung ditandai terkirim
    notif: {
      tandai: function () { },
      kuotaEmail: function () { return 97; },
      info: function () { var h = CC.tglStr(), dow = (CC.dariTgl(h + ' 12:00').getUTCDay() + 6) % 7, senin = CC.tambahHari(h, -dow); return simpanan.notifInfo || { waktu: senin + ' 07:03', n: 1, oleh: 'Otomatis (Senin)' }; },
      proses: function (o) {
        var ids = o && o.ids ? o.ids : null, hasil = [], w = CC.waktuStr();
        (T.Antrean_Notif || []).forEach(function (r) {
          if (r.status !== 'antri' || (ids && ids.indexOf(r.id) < 0)) return;
          r.status = 'terkirim'; r.percobaan = CC.angka(r.percobaan) + 1; r.dikirim = w; r.respon = 'Mode demo: tidak benar-benar dikirim'; r.galat = '';
          hasil.push({ id: r.id, kanal: r.kanal, tujuan: r.tujuan, ok: true, respon: r.respon });
        });
        if (hasil.length) { kotor.Antrean_Notif = 1; simpanan.notifInfo = { waktu: w, n: hasil.length, oleh: 'Manual' }; simpan(); }
        return hasil;
      }
    },
    simpanGambar: function (dataUrl) { return { url: dataUrl, id: '' }; },
    statistik: function () {
      var tabel = CC.TAB.map(function (t) { var r = T[t] || [], k = CC.SKEMA[t].kolom.length; return { nama: t, baris: r.length, kolom: k, sel: Math.max(1000, r.length + 200) * (k + 2) }; });
      var totalSel = tabel.reduce(function (s, x) { return s + x.sel; }, 0), ring = stat.ring.slice().sort(function (a, b) { return a - b; });
      var perAksi = Object.keys(stat.aksi).map(function (k) { return { aksi: k, n: stat.aksi[k][0], rataMs: Math.round(stat.aksi[k][1] / stat.aksi[k][0]) }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 10);
      return {
        akun: { email: 'owner@demo.alaminpos', jenis: 'konsumen', label: 'Mode demo (angka contoh)', zona: 'Asia/Jakarta' },
        kuota: { emailBatas: 100, emailTerpakai: 3, urlFetch: 41, urlFetchBatas: 20000, pemicuDetik: 312, pemicuBatasDetik: 5400 },
        kinerja: { panggilan: stat.n, rataMs: stat.n ? Math.round(stat.ms / stat.n) : null, p95Ms: ring.length ? ring[Math.floor(ring.length * 0.95)] : null, lambat: 0, galat: Math.max(2, stat.galat), cacheHitPersen: 62, perAksi: perAksi,
          sebab: [{ aksi: 'produk.simpan', kode: 'VALIDATION', n: 1, jam: '09:12', pesan: '' }, { aksi: 'auth.pin', kode: 'AUTH', n: 1, jam: '07:58', pesan: '' }] },
        database: { tabel: tabel, totalSel: totalSel, totalBaris: tabel.reduce(function (s, x) { return s + x.baris; }, 0), url: '' },
        drive: { terpakai: 2.4e9, batas: 15e9 }, properties: { ukuran: 3400, jumlahKunci: 14 },
        cache: { versiData: 'demo', keepWarm: 'on' },
        pemicu: [{ fungsi: 'pemicuRutin', jenis: 'CLOCK' }], galat: [],
        catatan: 'Mode demo: angka kuota & penyimpanan adalah contoh. Hubungkan ke Apps Script untuk angka sungguhan.'
      };
    },
    bersihkanCache: function () { },
    log: function (lv, m) { console.warn('[demo]', m); }
  };
  if (CC.isiSidikDemo_) CC.isiSidikDemo_(T.Surat_Pesanan);      // Tahap 6: sidik SP contoh (butuh adaptor hash)
  // hapus demo: tandai agar tetap kosong setelah muat ulang
  var asliHapus = CC.A['data.hapusDemo'].fn;
  CC.A['data.hapusDemo'].fn = function (ctx, p) { var r = asliHapus(ctx, p); simpanan.hapusDemo = true; simpan(); return r; };

  // Masuk cepat dengan akun contoh — HANYA ada di mode demo, tidak pernah di server
  CC.daftar('auth.demo', {
    publik: true, tulis: true,
    fn: function (ctx, p) { var u = db.get('Pengguna', p.id); if (!u || !CC.bool(u.aktif)) throw CC.galat('AUTH', 'Akun demo tidak aktif.'); return CC.sesiUntuk_(u, 'akun demo', p); }
  });
  function jalankan(req) { return CC.handle(req); }
  window.DemoServer = {
    post: function (req) {
      var t0 = performance.now();
      if (navigator.onLine === false) return jeda(60).then(function () { throw new Error('Perangkat sedang offline.'); });
      return jeda(req.action === 'faktur.baca' ? 2600 : 84 + Math.random() * 56).then(function () {   // AI tiruan: meniru lama membaca
        var res;
        req = JSON.parse(JSON.stringify(req));
        if (req.action === 'batch') {
          res = { ok: true, data: ((req.payload && req.payload.calls) || []).slice(0, 10).map(function (c) {
            var a = CC.A[c.action]; if (!a || a.tulis) return { ok: false, error: { code: 'VALIDATION', message: 'Batch hanya untuk aksi baca.' } };
            return jalankan({ action: c.action, token: req.token, payload: c.payload || {} });
          }) };
        } else {
          var sesudah = req.payload && req.payload._sesudah; if (sesudah) delete req.payload._sesudah;
          res = jalankan(req);
          if (res.ok && sesudah) {
            var tok = res.tokenBaru || (res.data && res.data.token) || req.token;
            res.sesudah = sesudah.slice(0, 6).map(function (c) { return jalankan({ action: c[0], token: tok, payload: c[1] || {} }); });
          }
        }
        var ms = Math.round(performance.now() - t0);
        res.ms = ms; res.v = CC.VERSI + '-demo';
        stat.n++; stat.ms += ms; stat.ring.push(ms); if (stat.ring.length > 100) stat.ring.shift(); if (!res.ok) stat.galat++;
        var a = stat.aksi[req.action] = stat.aksi[req.action] || [0, 0]; a[0]++; a[1] += ms;
        return JSON.parse(JSON.stringify(res));
      });
    },
    reset: function () { localStorage.removeItem(KUNCI); location.reload(); }
  };
})();
