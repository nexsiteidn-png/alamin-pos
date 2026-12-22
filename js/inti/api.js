/* =====================================================================
 * ALAMIN POS — Klien API + lapisan data (gas-scale-turbo2 §4.1–4.3)
 *  - POST text/plain (tanpa preflight CORS) · batas waktu 45 dtk · ulang otomatis untuk BACA & SERVER_BUSY
 *  - SWR 30 dtk · dedupe · epoch tulis · penggabung batch per tik · prefetch · simpan sesi (F5 tanpa menunggu)
 *  - Mode demo: permintaan dijawab adaptor peramban (js/demo/adapter.js) dengan latensi 84–140 ms
 * ===================================================================== */
var CFG = window.CONFIG || {};
var BACA = {};
function aksiBaca(daftar) { daftar.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; }); }
aksiBaca('auth.config auth.boot dash.data pengaturan.get pengguna.list integrasi.get monitor.data monitor.ping ai.info ai.model faktur.foto faktur.baca laporan.data cadangan.info arsip.periksa sp.list sp.opsi sp.detail sp.verifikasi notif.info notif.pratinjau');
aksiBaca('mutasi.data piutang.list piutang.detail kas.data niaga.setelan');      // Tahap 7

function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
ApiError.prototype = Object.create(Error.prototype);

var Muat = {   // bilah progres tipis di atas layar
  n: 0, el: null,
  mulai: function () { if (!this.el || !this.el.isConnected) this.el = $('#progres'); this.n++; if (this.el) { this.el.className = 'progres'; void this.el.offsetWidth; this.el.className = 'progres jalan'; } },
  selesai: function () { this.n = Math.max(0, this.n - 1); if (!this.n && this.el) this.el.className = 'progres selesai'; }
};

var Kinerja = {   // dicatat untuk halaman Monitoring (perangkat ini)
  panggilan: [], nav: [],
  catatPanggilan: function (aksi, msTotal, msServer, cached) { this.panggilan.unshift({ aksi: aksi, total: Math.round(msTotal), server: msServer, cached: !!cached, t: Date.now() }); this.panggilan.length = Math.min(this.panggilan.length, 60); },
  catatNav: function (hal, ms, dariCache) { this.nav.unshift({ hal: hal, ms: Math.round(ms), cache: dariCache, t: Date.now() }); this.nav.length = Math.min(this.nav.length, 60); }
};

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
      Kinerja.catatPanggilan(action, performance.now() - t0, res.ms, res.cached);
      if (res.tokenBaru) { self.token = res.tokenBaru; Sesi.simpanToken(res.tokenBaru); }
      if (res.ms != null) self.lastMs = res.ms;
      if (res.v) self.versiServer = res.v;
      if (!res.ok) {
        var er = res.error || {};
        if (er.code === 'AUTH_REQUIRED' && action.indexOf('auth.') !== 0) Sesi.berakhir(er.message);
        throw new ApiError(er.code, er.message, er.fields);
      }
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
    var ctrl = window.AbortController ? new AbortController() : null;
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

function hashData(d) { var s = JSON.stringify(d) || '', h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }

var Data = {
  c: {}, inflight: {}, epoch: 0, dipakai: {}, antre: null, SEGAR: 30000,
  kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
  punya: function (a, p) { var e = this.c[this.kunci(a, p)]; return !!(e && !e.tulis); },
  ambil: function (a, p, o) {
    o = o || {}; var k = this.kunci(a, p), e = this.c[k], segar = o.ttl == null ? this.SEGAR : o.ttl;
    this.dipakai[k] = 1;
    if (e && !o.paksa && !e.tulis) {
      if (e.basi || Date.now() - e.t > segar) this._jaringan(a, p, k, true);
      return Promise.resolve(e.d);
    }
    return this._jaringan(a, p, k, false);
  },
  _jaringan: function (a, p, k, latar) {
    var self = this, ep = this.epoch;
    if (this.inflight[k]) return this.inflight[k];
    var pr = this._antre(a, p, latar).then(function (d) {
      delete self.inflight[k];
      if (ep !== self.epoch && latar) return d;
      var lama = self.c[k], h = hashData(d);
      self.c[k] = { d: d, t: Date.now(), h: h };
      self.simpanSesi();
      if (latar && lama && lama.h !== h && self.dipakai[k]) Router.segarkanDiam();
      return d;
    }, function (er) { delete self.inflight[k]; if (latar) return null; throw er; });
    this.inflight[k] = pr; return pr;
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
    Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
    (hasil || []).forEach(function (r, i) { var q = minta && minta[i]; if (r && r.ok && q && q[0].indexOf('katalog.') !== 0) self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) }; });
    this.simpanSesi();
  },
  hapusSemua: function () { this.c = {}; this.inflight = {}; this.epoch++; try { sessionStorage.removeItem('swr_' + Sesi.uid); } catch (e) { } },
  prefetch: function (daftar, segera) {
    var self = this, f = function () { daftar.forEach(function (x) { var k = self.kunci(x[0], x[1]); if (!self.c[k] && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true); }); };
    if (segera) f(); else if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 900);
  },
  simpanSesi: debounce(function () {
    try {   // entri besar (mis. laporan rinci 92 hari) tidak disimpan agar kuota sessionStorage (±5 MB) tidak habis
      var o = {}, total = 0; Object.keys(Data.c).sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).slice(0, 30).forEach(function (k) {
        var j = JSON.stringify(Data.c[k]); if (j.length > 200000 || total + j.length > 2500000) return; total += j.length; o[k] = Data.c[k]; });
      sessionStorage.setItem('swr_' + Sesi.uid, JSON.stringify(o)); } catch (e) { }
  }, 1200),
  pulihkanSesi: function () { try { var o = JSON.parse(sessionStorage.getItem('swr_' + Sesi.uid) || '{}'); Object.keys(o).forEach(function (k) { o[k].basi = true; Data.c[k] = o[k]; }); } catch (e) { } }
};
function Q(a, p, o) { return Data.ambil(a, p, o); }   // baca
function T(a, p, o) { return API.panggil(a, p, o); }  // tulis

/* ---------- Sesi: token (localStorage, agar PWA kasir tetap masuk setelah ditutup) ---------- */
var Sesi = {
  uid: 'anon', me: null, boot: null,
  K_TOKEN: 'alamin_token', K_ME: 'alamin_me',
  muat: function () {
    try {
      var t = localStorage.getItem(this.K_TOKEN), me = JSON.parse(localStorage.getItem(this.K_ME) || 'null');
      if (t && me && this.tokenMasihBerlaku(t)) { API.token = t; this.me = me; this.uid = me.id; return true; }
    } catch (e) { }
    this.hapus(); return false;
  },
  tokenMasihBerlaku: function (t) {
    try { var b = t.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; var p = JSON.parse(decodeURIComponent(escape(atob(b)))); return p.x > Date.now(); }
    catch (e) { return false; }
  },
  simpan: function (token, me) {
    API.token = token; this.me = me; this.uid = me.id;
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
    // Tab ADMIN (PIN/Google/darurat): sekalian ambil data dashboard → login sampai dashboard tampil = 1 panggilan
    // Tab KASIR (PIN/Google): sekalian ambil katalog obat → login sampai Cek Stok/Kasir berisi obat = 1 panggilan
    var kasir = payload && payload.tab ? payload.tab === 'kasir' : aksi === 'auth.pin';
    var h = Fmt.hariIni(), awal = kasir ? (window.Katalog ? Katalog.SESUDAH : []).concat([['kasir.data', {}]]) : [['dash.data', { dari: h.slice(0, 8) + '01', sampai: h }]];
    return T(aksi, payload, { lengkap: true, sesudah: [['auth.boot', {}]].concat(awal) }).then(function (res) {
      Sesi.simpan(res.data.token, res.data.me);
      var boot = res.sesudah && res.sesudah[0];
      if (boot && boot.ok) {
        Sesi.terapkanBoot(boot.data);
        if (kasir && window.Katalog) Katalog.dariLogin(res.sesudah.slice(1, 3));
        return boot.data;
      }
      return API.panggil('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); return b; });
    });
  },
  keluar: function () { this.hapus(); try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { } App.keLogin(); }
};

/* ---------- Status koneksi & sinkronisasi (Offline / Menyinkronkan / Tersinkron) ---------- */
var Status = {
  online: navigator.onLine !== false, serverOk: true, antre: 0, gagalSinkron: 0, sinkron: false, pendengar: [],
  server: function (ok) { if (this.serverOk !== ok) { this.serverOk = ok; this.ubah(); } },
  atur: function (o) { Object.keys(o).forEach(function (k) { Status[k] = o[k]; }); this.ubah(); },
  ubah: function () { var s = this; this.pendengar.forEach(function (f) { f(s); }); },
  label: function () {
    if (!this.online) return { kelas: 'offline', ikon: 'cloud-off', teks: 'Offline' + (this.antre ? ' · ' + this.antre + ' antre' : '') };
    if (this.sinkron || this.antre) return { kelas: 'sinkron', ikon: 'refresh-cw', teks: 'Menyinkronkan' + (this.antre ? ' ' + this.antre : '') };
    if (!this.serverOk) return { kelas: 'offline', ikon: 'wifi-off', teks: 'Server tak terjangkau' };
    if (this.gagalSinkron) return { kelas: 'waspada', ikon: 'triangle-alert', teks: this.gagalSinkron + ' data perlu ditinjau' };
    return { kelas: '', ikon: 'cloud', teks: API.demo() ? 'Mode demo' : 'Tersinkron' };
  }
};
window.addEventListener('online', function () { Status.atur({ online: true }); });
window.addEventListener('offline', function () { Status.atur({ online: false }); });
