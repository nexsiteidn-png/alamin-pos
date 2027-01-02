/* =====================================================================
 * ALAMIN POS — Klien API + lapisan data (gas-scale-turbo2 §4.1–4.3)
 *  - POST text/plain (tanpa preflight CORS) · batas waktu 45 dtk · ulang otomatis untuk BACA & SERVER_BUSY
 *  - SWR 30 dtk · dedupe · epoch tulis · penggabung batch per tik · prefetch · simpan sesi (F5 tanpa menunggu)
 *  - Mode demo: permintaan dijawab adaptor peramban (js/demo/adapter.js) dengan latensi 84–140 ms
 * ===================================================================== */
var CFG = window.CONFIG || {};
var BACA = {};
function aksiBaca(daftar) { daftar.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; }); }
aksiBaca('data.isi foto.cari foto.ambil impor.siap auth.config auth.boot dash.data pengaturan.get pengguna.list integrasi.get monitor.data monitor.ping ai.info ai.model faktur.foto faktur.baca laporan.data cadangan.info arsip.periksa sp.list sp.opsi sp.detail sp.verifikasi notif.info notif.pratinjau');
aksiBaca('mutasi.data piutang.list piutang.detail kas.data niaga.setelan');      // Tahap 7
aksiBaca('push.info sinyal.tunggu katalog.ubahan');
// v1.8.0: dulu daftar ini belum lengkap, sehingga pengecekan katalog tiap menit dianggap penyimpanan dan semua data di perangkat ditandai usang
aksiBaca('katalog.versi katalog.master katalog.stok opname.riwayat stok.kartu stok.laporList kasir.data shift.ringkasan tagihan.list penyesuaian.list pelanggan.list pelanggan.detail pengeluaran.list supplier.list faktur.list faktur.detail retur.list riwayat.list riwayat.detail');

function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
ApiError.prototype = Object.create(Error.prototype);

/* v1.7.0: garis progres oranye dihapus. Hitungan panggilan tetap ada untuk keperluan internal; tidak ada yang digambar. */
var Muat = { n: 0, mulai: function () { this.n++; }, selesai: function () { this.n = Math.max(0, this.n - 1); } };

var Kinerja = {   // dicatat untuk halaman Monitoring (perangkat ini)
  panggilan: [], nav: [],
  catatPanggilan: function (aksi, msTotal, msServer, cached) { this.panggilan.unshift({ aksi: aksi, total: Math.round(msTotal), server: msServer, cached: !!cached, t: Date.now() }); this.panggilan.length = Math.min(this.panggilan.length, 60); },
  catatNav: function (hal, ms, dariCache) { this.nav.unshift({ hal: hal, ms: Math.round(ms), cache: dariCache, t: Date.now() }); this.nav.length = Math.min(this.nav.length, 60); }
};

/* v1.7.0: minta server mengirim push yang baru diantrekan (tanpa menunggu pemicu 5 menit, tanpa menahan layar) */
var kurasPush = debounce(function () { if (Sesi.boot && navigator.onLine !== false) API.panggil('push.kuras', {}, { diam: true, baca: true, ulang: false }).catch(function () { }); }, 700);

var API = {
  token: '', putus: false, lastMs: 0, versiServer: '',
  demo: function () { return !CFG.GAS_API_URL || /[?&]demo=1/.test(location.search); },
  panggil: function (action, payload, o) {
    o = o || {};
    var self = this, req = { action: action, token: this.token, payload: payload || {} }, t0 = performance.now();
    if (o.sesudah) req.payload._sesudah = o.sesudah;
    if (!o.diam) Muat.mulai();
    return this._kirim(req, o, 0).then(function (res) {
      if (!o.diam) Muat.selesai();
      if (!o.sinyal) Kinerja.catatPanggilan(action, performance.now() - t0, res.ms, res.cached);
      if (res.tokenBaru) { self.token = res.tokenBaru; Sesi.simpanToken(res.tokenBaru); }
      if (res.ms != null && !o.sinyal) self.lastMs = res.ms;
      if (res.v) self.versiServer = res.v;
      if (!res.ok) {
        var er = res.error || {};
        if (er.code === 'AUTH_REQUIRED' && action.indexOf('auth.') !== 0) Sesi.berakhir(er.message);
        throw new ApiError(er.code, er.message, er.fields);
      }
      if (res.nq > 0) kurasPush();                                    // v1.7.0: ada kabar push menunggu → dikirim server di latar
      if (!BACA[action] && action !== 'batch' && !o.baca) Data.setelahTulis(o.sesudah, res.sesudah);   // o.baca: panggilan baca tunggal dari Q() — jangan buang cache
      return o.lengkap ? res : res.data;
    }, function (err) {
      if (!o.diam) Muat.selesai();
      throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.');
    });
  },
  _kirim: function (req, o, coba) {
    var self = this;
    if (this.demo()) return (window.App && App.siapDemo ? App.siapDemo : Promise.resolve()).then(function () { return DemoServer.post(req); });   // v1.5.2: layar masuk tampil sebelum logika demo selesai dimuat
    var ctrl = o.ctrl || (window.AbortController ? new AbortController() : null);
    var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000);
    var bolehUlang = (BACA[req.action] || o.baca || req.action === 'batch') && o.ulang !== false;   // ulang:false → aksi mahal (AI) tidak diulang otomatis
    return fetch(CFG.GAS_API_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // simple request: TANPA preflight CORS
      body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { clearTimeout(batas); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error('Respons server bukan JSON. Periksa URL /exec dan akses "Anyone".'); } })
      .then(function (res) {
        self.putus = false; Status.server(true);
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        return res;
      }, function (err) {
        clearTimeout(batas);
        if (bolehUlang && coba < 2 && navigator.onLine !== false) return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        if (o.sinyal) throw new ApiError(ctrl && ctrl.signal.aborted ? 'BATAL' : 'JARINGAN', '');    // sinyal lepas/terputus: tidak menandai server mati, disambung lagi sendiri
        self.putus = true; Status.server(false);
        throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' :
          navigator.onLine === false ? 'Perangkat sedang offline.' : 'Tidak dapat terhubung ke server.');
      });
  },
  hangatkan: function (lingkup) {   // ping no-cors, maks 1×/4 menit
    if (this.demo()) return;
    try { var k = 'warm_' + lingkup, t = +sessionStorage.getItem(k) || 0; if (Date.now() - t < 240000) return;
      sessionStorage.setItem(k, Date.now()); fetch(CFG.GAS_API_URL + '?w=' + lingkup, { mode: 'no-cors' }).catch(function () { }); } catch (e) { }
  }
};

// Cap waktu pembuatan tidak dihitung sebagai perubahan: halaman tidak digambar ulang bila angkanya sama
function hashData(d) { var s = JSON.stringify(d, function (k, v) { return k === 'diperbarui' ? undefined : v; }) || '', h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }

/* ---------- Lapisan data (v1.7.0: tampil dulu, segarkan di latar — juga setelah aplikasi ditutup & saat offline) ----------
 * Entri: { d data, t waktu, h hash, basi: dipulihkan dari perangkat, tulis: ada penyimpanan sesudah data ini diambil }
 *  - Saat BERPINDAH HALAMAN data yang ada langsung ditampilkan, berapa pun umurnya, lalu disegarkan diam-diam.
 *  - Setelah pengguna MENYIMPAN sesuatu di halaman itu (Router.muatUlang) atau membuka jendela detail, data terbaru ditunggu.
 *  - Jaringan putus → salinan terakhir dipakai. Salinan disimpan di IndexedDB per pengguna dan dihapus saat keluar. */
var Data = {
  c: {}, inflight: {}, epoch: 0, dipakai: {}, antre: null, SEGAR: 30000, DEKAT: 300000, UMUR: 14 * 864e5,
  halSampai: 0, wajibSampai: 0, kotor: {}, _latar: 0,
  kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
  punya: function (a, p) { return !!this.c[this.kunci(a, p)]; },
  mulaiHalaman: function (tunggu) { var t = performance.now(); this.halSampai = t + 400; this.wajibSampai = tunggu ? t + 400 : 0; this.lama = null; },
  luring: function () { return navigator.onLine === false && !API.demo(); },
  ambil: function (a, p, o) {
    o = o || {}; var self = this, k = this.kunci(a, p), e = this.c[k], kini = Date.now(), t = performance.now(), segar = o.ttl == null ? this.SEGAR : o.ttl;
    this.dipakai[k] = 1;
    if (e && !o.paksa) {
      var bersih = !e.tulis && !e.basi, umur = kini - e.t; if (Sinyal.hidup && Sinyal.TAB[a] && o.ttl == null) segar = 600000;      // v1.8.0: sinyal hidup → tetap baru sampai ada kabar berubah
      if (bersih && umur <= segar) return Promise.resolve(e.d);
      if (this.luring()) return Promise.resolve(e.d);
      var pindah = t < this.halSampai && !(e.tulis && t < this.wajibSampai);
      if (pindah || (bersih && umur <= this.DEKAT)) { this.latar(a, p, k); return Promise.resolve(e.d); }
    }
    if (!e && (t < this.halSampai || this.luring())) {         // mis. dashboard kemarin sambil menunggu hari ini
      var m = o.mirip ? this.mirip(a, p, o.mirip) : this.kemarin(a, p, true); if (m) { if (!this.luring()) this.latar(a, p, k, true); return Promise.resolve(m); }
    }
    return this._jaringan(a, p, k, false).catch(function (er) { if (e && er && er.code === 'JARINGAN') return e.d; throw er; });
  },
  mirip: function (a, p, cocok) {
    var c = this.c, best = null; Object.keys(c).forEach(function (k) { if (k.indexOf(a + '|') !== 0 || !cocok(JSON.parse(k.slice(a.length + 1)), p)) return; if (!best || c[k].t > best.t) best = c[k]; });
    return best && best.d;
  },
  /* v1.15.0: ganti hari = rentang tanggal bergeser, sehingga data hari ini belum ada di perangkat. Data terakhir dengan pilihan yang sama
   * (hari ini / N hari terakhir / bulan ini) ditampilkan dulu dengan keterangan, sambil yang terbaru diambil. Offline: itulah yang dipakai. */
  lama: null,
  kemarin: function (a, p, tandai) {
    if (!p || !p.sampai || p.sampai !== Fmt.hariIni()) return null;
    var c = this.c, best = null, bk = null, sisa = function (x) { return JSON.stringify(x, function (k, v) { return k === 'dari' || k === 'sampai' ? undefined : v; }); }, inti = sisa(p), hr = function (x) { return Math.round((Date.parse(x.sampai) - Date.parse(x.dari)) / 864e5); };
    Object.keys(c).forEach(function (k) {
      if (k.indexOf(a + '|') !== 0 || (best && best.t > c[k].t)) return; var q = JSON.parse(k.slice(a.length + 1));
      if (!q.sampai || q.sampai >= p.sampai || sisa(q) !== inti || Fmt.tglDari(c[k].t) !== q.sampai) return;                 // hanya data yang saat disimpan memang "sampai hari itu"
      if (hr(q) === hr(p) || (q.dari.slice(8) === '01' && p.dari.slice(8) === '01' && hr(p) < 31 && hr(q) < 31) || (q.dari.slice(5) === '01-01' && p.dari.slice(5) === '01-01')) { best = c[k]; bk = q; }
    });
    if (best && tandai) this.lama = { sampai: bk.sampai };
    return best && best.d;
  },
  ada: function (a, p) { return this.punya(a, p) || !!this.kemarin(a, p); },
  /* v1.8.0: data terbaru yang dibawa sinyal; halaman digambar ulang hanya bila isinya memang berubah */
  isi: function (k, d) {
    var lama = this.c[k], h = hashData(d); this.c[k] = { d: d, t: Date.now(), h: h }; this.kotor[k] = 1; this.simpanSesi();
    if (lama && lama.h === h) return false;
    if (this.dipakai[k]) this.gambar(k, d); return true;
  },
  gambar: function (k, d) { if (k.indexOf('kasir.data|') === 0 && window.Kasir && Kasir.aktif()) Kasir.dariLuar(d); else Router.segarkanDiam(); },        // layar kasir hanya memperbarui angkanya: keranjang & pencarian tidak terganggu
  // Segarkan tanpa menunggu; halaman digambar ulang hanya bila isinya berubah & sedang dipakai
  latar: function (a, p, k, paksaGambar) {
    var self = this, lama = this.c[k]; if (this.luring()) return;
    this._latar++; Status.segarkan(this._latar);
    this._jaringan(a, p, k, true).then(function (d) {
      var e = self.c[k]; if (!self.dipakai[k] || !e) return;
      if (paksaGambar || (lama && lama.h !== e.h)) self.gambar(k, e.d);
      else if (d && d.diperbarui) $$('[data-diperbarui]').forEach(function (x) { x.textContent = String(d.diperbarui).slice(11); });
    }).catch(function () { }).then(function () { self._latar--; Status.segarkan(self._latar); });
  },
  _jaringan: function (a, p, k, latar) {
    var self = this, ep = this.epoch, f = this.inflight[k];
    if (f && f.ep === ep) return f.pr;                                   // menumpang permintaan yang sama; permintaan sebelum penyimpanan tidak dipakai
    var pr = this._antre(a, p, latar).then(function (d) {
      if (self.inflight[k] && self.inflight[k].pr === pr) delete self.inflight[k];
      if (ep === self.epoch) { self.c[k] = { d: d, t: Date.now(), h: hashData(d) }; self.kotor[k] = 1; self.simpanSesi(); }
      return d;
    }, function (er) { if (self.inflight[k] && self.inflight[k].pr === pr) delete self.inflight[k]; throw er; });
    this.inflight[k] = { pr: pr, ep: ep }; return pr;
  },
  _antre: function (a, p, diam) {
    var self = this;
    return new Promise(function (ok, gagal) {
      if (!self.antre) { self.antre = []; setTimeout(function () { self._kirimAntre(); }, 0); }
      self.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam });
    });
  },
  _kirimAntre: function () {
    var q = this.antre; this.antre = null;
    while (q && q.length) {
      var paket = q.splice(0, 10);
      if (paket.length === 1) { var j = paket[0]; API.panggil(j.a, j.p, { diam: j.diam, baca: true }).then(j.ok, j.gagal); continue; }
      (function (paket) {
        API.panggil('batch', { calls: paket.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: paket.every(function (j) { return j.diam; }) })
          .then(function (hasil) {
            paket.forEach(function (j, i) {
              var r = hasil[i] || {};
              if (r.tokenBaru) { API.token = r.tokenBaru; Sesi.simpanToken(r.tokenBaru); }
              if (r.ok) j.ok(r.data);
              else { if (r.error && r.error.code === 'AUTH_REQUIRED') Sesi.berakhir(r.error.message); j.gagal(new ApiError((r.error || {}).code, (r.error || {}).message)); }
            });
          }, function (er) { paket.forEach(function (j) { j.gagal(er); }); });
      })(paket);
    }
  },
  setelahTulis: function (minta, hasil) {
    this.epoch++; var c = this.c, self = this;
    Object.keys(c).forEach(function (k) { c[k].tulis = true; });
    (hasil || []).forEach(function (r, i) { var q = minta && minta[i]; if (r && r.ok && q && q[0].indexOf('katalog.') !== 0) { var k = self.kunci(q[0], q[1]); self.c[k] = { d: r.data, t: Date.now(), h: hashData(r.data) }; self.kotor[k] = 1; } });
    this.simpanSesi();
  },
  hapusSemua: function () { this.c = {}; this.inflight = {}; this.kotor = {}; this.epoch++; if (window.IDB) IDB.hapusAwalan('swr_' + Sesi.uid + '_'); try { sessionStorage.removeItem('swr_' + Sesi.uid); } catch (e) { } },
  perlu: function (a, p, umur) { var k = this.kunci(a, p), e = this.c[k]; return !(this.inflight[k] && this.inflight[k].ep === this.epoch) && (!e || e.tulis || e.basi || Date.now() - e.t > umur); },
  /* Niat pengguna (kursor/jari di menu): ambil sekarang. Latar: isi halaman lain sedikit demi sedikit selagi perangkat luang. */
  prefetch: function (daftar, segera) {
    var self = this; if (this.luring()) return Promise.resolve();
    var antre = daftar.filter(function (x) { return self.perlu(x[0], x[1], segera ? 30000 : 600000); });
    if (segera) { antre.forEach(function (x) { self._jaringan(x[0], x[1] || {}, self.kunci(x[0], x[1]), true).catch(function () { }); }); return Promise.resolve(); }
    var uid = Sesi.uid;
    return (function lanjut() {                                       // 4 bacaan per panggilan, berurutan: tidak berebut dengan yang sedang dibuka pengguna
      if (!antre.length || uid !== Sesi.uid || document.hidden || self.luring()) return Promise.resolve();                 // v1.15.0: penyimpanan di tengah jalan tidak lagi menghentikan penyiapan menu lain
      return Promise.all(antre.splice(0, 4).map(function (x) { return self._jaringan(x[0], x[1] || {}, self.kunci(x[0], x[1]), true).catch(function () { }); })).then(function () { return jeda(250); }).then(lanjut);
    })();
  },
  simpanSesi: debounce(function () {
    var self = Data, uid = Sesi.uid; if (uid === 'anon' || !window.IDB) { self.kotor = {}; return; }
    Object.keys(self.kotor).forEach(function (k) { var e = self.c[k]; if (e && !/^(auth\.|monitor\.|integrasi\.|push\.|ai\.|cadangan\.)/.test(k)) IDB.set('swr_' + uid + '_' + k, { d: e.d, t: e.t, h: e.h }); });
    self.kotor = {};
    var semua = Object.keys(self.c); if (semua.length > 140) semua.sort(function (a, b) { return self.c[a].t - self.c[b].t; }).slice(0, semua.length - 110).forEach(function (k) { delete self.c[k]; IDB.del('swr_' + uid + '_' + k); });
  }, 900),
  pulihkanSesi: function () {
    var self = this, awal = 'swr_' + Sesi.uid + '_', ep = this.epoch; if (!window.IDB) return Promise.resolve();
    return IDB.awalan(awal).then(function (L) {
      if (ep !== self.epoch) return; var batas = Date.now() - self.UMUR;
      L.forEach(function (x) { var k = x[0].slice(awal.length), e = x[1]; if (!e || e.t < batas) { IDB.del(x[0]); return; } if (!self.c[k]) self.c[k] = { d: e.d, t: e.t, h: e.h, basi: true }; });
    }).catch(function () { });
  }
};
function Q(a, p, o) { return Data.ambil(a, p, o); }   // baca
function T(a, p, o) { return API.panggil(a, p, o); }  // tulis

/* ---------- Sesi: token (localStorage, agar PWA kasir tetap masuk setelah ditutup) ---------- */
/* Tanda perangkat ini (v1.10.0): dipakai server untuk membatasi jumlah perangkat per akun. Bukan rahasia dan tidak memuat data pribadi. */
var Perangkat = {
  K: 'alamin_prk', _id: '',
  id: function () {
    if (this._id) return this._id; var v = ''; try { v = localStorage.getItem(this.K) || ''; } catch (e) { }
    if (!/^[a-z0-9]{8,40}$/.test(v)) { var a = new Uint32Array(4); crypto.getRandomValues(a); v = 'p' + Array.prototype.map.call(a, function (n) { return n.toString(36); }).join('').slice(0, 24); try { localStorage.setItem(this.K, v); } catch (e) { } }
    return (this._id = v);
  },
  nama: function () {
    var u = navigator.userAgent, sis = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'HP Android' : 'Tablet Android') : /Windows/.test(u) ? 'Laptop/PC Windows' : /Macintosh/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'Chromebook' : /Linux/.test(u) ? 'Komputer Linux' : 'Perangkat';
    var app = /Edg\w*\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Browser';
    return sis + ' · ' + app;
  },
  data: function () { return { id: this.id(), nama: this.nama() }; }
};
var Sesi = {
  uid: 'anon', me: null, boot: null,
  K_TOKEN: 'alamin_token', K_ME: 'alamin_me',
  muat: function () {
    try {
      var t = localStorage.getItem(this.K_TOKEN), me = JSON.parse(localStorage.getItem(this.K_ME) || 'null');
      if (t && me) {
        var sah = this.tokenMasihBerlaku(t);
        // v1.7.0: sesi 12 jam habis saat tidak ada internet → aplikasi tetap bisa dipakai (maks. 7 hari). Begitu online, server meminta masuk lagi.
        if (sah || (this.kedaluwarsaSejak(t) < 7 * 864e5 && localStorage.getItem('boot_' + me.id))) { API.token = t; this.me = me; this.uid = me.id; this.habis = !sah; return true; }
      }
    } catch (e) { }
    this.hapus(); return false;
  },
  tokenMasihBerlaku: function (t) {
    try { var b = t.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; var p = JSON.parse(decodeURIComponent(escape(atob(b)))); return p.x > Date.now(); }
    catch (e) { return false; }
  },
  kedaluwarsaSejak: function (t) { try { var b = t.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; return Date.now() - JSON.parse(decodeURIComponent(escape(atob(b)))).x; } catch (e) { return Infinity; } },
  /* v1.22.0: pembatasan akun Kasir di HP. Bawaannya hanya melihat stok & kedaluwarsa; Owner mengaturnya per akun di Pengaturan > Pengguna. */
  diHp: function () {
    if (this._hp === undefined) { var n = navigator, s = window.screen || {}; this._hp = !!(n.userAgentData && n.userAgentData.mobile) || /iPhone|iPod|Android.+Mobile/i.test(n.userAgent || '') || (window.matchMedia('(pointer: coarse)').matches && Math.min(s.width || 9999, s.height || 9999) < 600); }
    return this._hp;
  },
  hpBatas: function () { var m = this.me; return !!(m && m.peran === 'kasir' && this.boot && this.boot.hpAtur && (m.izin || []).indexOf('hp:semua') < 0 && this.diHp()); },
  hpBoleh: function (id) { if (!this.hpBatas() || id === 'cekstok' || id === 'profil') return true; return (this.me.izin || []).indexOf('hp:' + ({ kasir: 'kasir', riwayat: 'riwayat', pelanggan: 'pelanggan' }[id] || 'input')) > -1; },
  hpLihat: function () { return this.hpBatas() && (this.me.izin || []).indexOf('hp:input') < 0; },              // di HP hanya melihat: tombol input disembunyikan
  bisa: function (z) { if (z !== 'diskon' && this.hpLihat()) return false; var m = this.me; return !!m && (m.peran === 'owner' || (m.izin || []).indexOf(z) > -1); },      // v1.7.0: hak akses khusus (server tetap memeriksa ulang)
  simpan: function (token, me) {
    API.token = token; this.habis = false; this.me = me; this.uid = me.id;
    try { localStorage.setItem(this.K_TOKEN, token); localStorage.setItem(this.K_ME, JSON.stringify(me)); } catch (e) { }
  },
  simpanToken: function (t) { try { localStorage.setItem(this.K_TOKEN, t); } catch (e) { } },
  terapkanBoot: function (b) {
    this.boot = b; this.me = b.me; this.uid = b.me.id;
    try { localStorage.setItem('boot_' + this.uid, JSON.stringify(b)); localStorage.setItem(this.K_ME, JSON.stringify(b.me)); } catch (e) { }
    Tema.terapkan(b.branding, true);
  },
  bootTersimpan: function () { try { return JSON.parse(localStorage.getItem('boot_' + this.uid) || 'null'); } catch (e) { return null; } },
  hapus: function () {
    var uid = this.uid;
    if (window.Sinyal) Sinyal.lupa(); if (window.Router) Router.lupakan();
    API.token = ''; this.me = null; this.boot = null;
    try { localStorage.removeItem(this.K_TOKEN); localStorage.removeItem(this.K_ME); localStorage.removeItem('boot_' + uid); sessionStorage.removeItem('swr_' + uid); } catch (e) { }
    Data.hapusSemua();
    if (window.Katalog) Katalog.hapus();
    try { localStorage.removeItem('alamin_keranjang_' + this.uid); } catch (e) { }          // keranjang bisa memuat data resep pasien                                   // katalog owner memuat HPP: jangan tertinggal di perangkat
    if (window.Antrean) { Antrean._uid = null; Antrean.daftar = []; Status.atur({ antre: 0, gagalSinkron: 0 }); }   // antrean tetap di IndexedDB milik pengguna itu
    this.uid = 'anon';
  },
  _berakhir: false,
  berakhir: function (pesan) {
    if (this._berakhir) return; this._berakhir = true;
    this.hapus(); Toast.info(pesan || 'Sesi berakhir. Silakan masuk lagi.');
    setTimeout(function () { Sesi._berakhir = false; App.keLogin(); }, 50);
  },
  /* Masuk: 1 panggilan (login + boot + data halaman awal) — turbo2 §4.3 */
  masuk: function (aksi, payload) {
    Data.hapusSemua();
    // v1.8.0: layar masuk tidak tahu peran akun. Peran terakhir username ini di perangkat dipakai HANYA untuk menebak data apa yang diambil duluan;
    // tebakan salah atau belum ada → keduanya diminta, dan server menolak yang bukan haknya.
    var un = payload && payload.username ? String(payload.username).trim().toLowerCase() : '', tebak = ''; try { tebak = (JSON.parse(localStorage.getItem('alamin_kira') || '{}'))[un || aksi] || ''; } catch (e) { }
    var h = Fmt.hariIni(), awalK = Katalog.SESUDAH.concat([['kasir.data', {}]]), awalO = [['dash.data', { dari: h.slice(0, 8) + '01', sampai: h }]], awal = tebak === 'owner' || aksi === 'auth.darurat' ? awalO : tebak === 'kasir' ? awalK : awalO.concat(awalK);
    return T(aksi, Object.assign({ perangkat: Perangkat.data() }, payload), { lengkap: true, sesudah: [['auth.boot', {}]].concat(awal) }).then(function (res) {
      Sesi.simpan(res.data.token, res.data.me);
      try { var kira = JSON.parse(localStorage.getItem('alamin_kira') || '{}'); kira[un || aksi] = res.data.me.peran; localStorage.setItem('alamin_kira', JSON.stringify(kira)); } catch (e) { }
      var boot = res.sesudah && res.sesudah[0];
      if (boot && boot.ok) {
        Sesi.terapkanBoot(boot.data);
        var iM = awal.indexOf(Katalog.SESUDAH[0]); if (iM > -1) Katalog.dariLogin(res.sesudah.slice(iM + 1, iM + 3));
        return boot.data;
      }
      return API.panggil('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); return b; });
    });
  },
  keluar: function () { if (window.Push) Push.lepas(); if (API.token && navigator.onLine !== false) API.panggil('auth.keluar', {}, { diam: true, baca: true, ulang: false }).catch(function () { }); this.hapus(); try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { } App.keLogin(); }
};

/* ---------- Status koneksi & sinkronisasi (Offline / Menyinkronkan / Tersinkron) ---------- */
var Status = {
  online: navigator.onLine !== false, serverOk: true, antre: 0, gagalSinkron: 0, sinkron: false, segar: false, pendengar: [],
  segarkan: (function () { var t; return function (n) { clearTimeout(t); if (!n) { if (Status.segar) Status.atur({ segar: false }); return; } if (!Status.segar) t = setTimeout(function () { Status.atur({ segar: true }); }, 500); }; })(),
  server: function (ok) { if (this.serverOk !== ok) { this.serverOk = ok; this.ubah(); } },
  atur: function (o) { Object.keys(o).forEach(function (k) { Status[k] = o[k]; }); this.ubah(); },
  ubah: function () { var s = this; this.pendengar.forEach(function (f) { f(s); }); },
  label: function () {
    if (!this.online) return { kelas: 'offline', ikon: 'cloud-off', teks: 'Offline' + (this.antre ? ' · ' + this.antre + ' antre' : '') };
    if (this.sinkron || this.antre) return { kelas: 'sinkron', ikon: 'refresh-cw', teks: 'Menyinkronkan' + (this.antre ? ' ' + this.antre : '') };
    if (!this.serverOk) return { kelas: 'offline', ikon: 'wifi-off', teks: 'Server tak terjangkau' };
    if (this.gagalSinkron) return { kelas: 'waspada', ikon: 'triangle-alert', teks: this.gagalSinkron + ' data perlu ditinjau' };
    if (this.segar) return { kelas: 'segar', ikon: 'refresh-cw', teks: 'Memperbarui…' };
    return { kelas: '', ikon: 'cloud', teks: API.demo() ? 'Mode demo' : 'Tersinkron' };
  }
};
window.addEventListener('online', function () { Status.atur({ online: true }); });
window.addEventListener('offline', function () { Status.atur({ online: false }); });
