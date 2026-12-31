/* =====================================================================
 * ALAMIN POS — Mesin offline-first (Tahap 2)
 *  IDB      : penyimpanan IndexedDB sederhana (cadangan memori bila tidak tersedia)
 *  Katalog  : salinan katalog obat di perangkat → cari & tampil instan, tetap jalan offline.
 *             Dua bagian: master (nama, satuan, harga) & stok (jumlah, batch). Diunduh ulang
 *             hanya bagian yang versinya berubah.
 *  Antrean  : kotak keluar (outbox). Data yang dibuat saat offline disimpan di perangkat lalu
 *             dikirim otomatis saat online. Setiap item membawa client_id agar server
 *             tidak pernah mencatatnya dua kali (idempoten).
 * ===================================================================== */
var IDB = (function () {
  var dbP = null, mem = {};
  function buka() {
    if (dbP) return dbP;
    dbP = new Promise(function (ok) {
      try {
        if (!window.indexedDB) return ok(null);
        var r = indexedDB.open('alamin_pos', 1);
        r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
        r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ok(null); }; r.onblocked = function () { ok(null); };
      } catch (e) { ok(null); }
    });
    return dbP;
  }
  function jalankan(mode, kerja) {
    return buka().then(function (db) {
      if (!db) return undefined;
      return new Promise(function (ok, gagal) {
        var t = db.transaction('kv', mode), req = kerja(t.objectStore('kv')), hasil;
        if (req) req.onsuccess = function () { hasil = req.result; };
        t.oncomplete = function () { ok(hasil); }; t.onerror = t.onabort = function () { gagal(t.error); };
      });
    }).catch(function () { return undefined; });
  }
  return {
    get: function (k) { return jalankan('readonly', function (s) { return s.get(k); }).then(function (v) { return v == null ? mem[k] : v; }); },
    set: function (k, v) { mem[k] = v; return jalankan('readwrite', function (s) { return s.put(v, k); }); },
    del: function (k) { delete mem[k]; return jalankan('readwrite', function (s) { return s.delete(k); }); },
    awalan: function (awalan) {                                        // semua [kunci, nilai] dengan awalan ini
      return buka().then(function (db) {
        if (!db) return Object.keys(mem).filter(function (k) { return k.indexOf(awalan) === 0; }).map(function (k) { return [k, mem[k]]; });
        return new Promise(function (ok) {
          var t = db.transaction('kv', 'readonly'), s = t.objectStore('kv'), r = IDBKeyRange.bound(awalan, awalan + '\uffff'), a = s.getAllKeys(r), b = s.getAll(r);
          t.oncomplete = function () { ok(a.result.map(function (k, i) { return [String(k), b.result[i]]; })); }; t.onerror = t.onabort = function () { ok([]); };
        });
      });
    },
    hapusAwalan: function (awalan) {
      Object.keys(mem).forEach(function (k) { if (k.indexOf(awalan) === 0) delete mem[k]; });
      return jalankan('readwrite', function (s) {
        var r = s.openCursor();
        r.onsuccess = function () { var c = r.result; if (!c) return; if (String(c.key).indexOf(awalan) === 0) c.delete(); c.continue(); };
        return null;
      });
    }
  };
})();

/* ---------------------------------------------------------------- Katalog */
var Katalog = {
  m: null, s: null, P: {}, K: {}, B: {}, idxCari: [], siap: false, waktu: '', _jalan: null, _uid: null, pendengar: [],
  kunci: function (bag) { return 'kat_' + Sesi.uid + '_' + bag; },
  mulai: function () {
    if (this._uid === Sesi.uid && this.siap) { this.sinkron(); return Promise.resolve(); }
    this._uid = Sesi.uid; this.m = this.s = null; this.siap = false; this._baru = 0;
    var self = this;
    return Promise.all([IDB.get(this.kunci('master')), IDB.get(this.kunci('stok'))]).then(function (r) {
      self.m = r[0] || null; self.s = r[1] || null; self.tab = (self.s && self.s.tab) || null; self.bangun(); self.sinkron();
    });
  },
  // Periksa versi; unduh hanya bagian yang berubah (1 panggilan bila keduanya berubah)
  sinkron: function (paksa) {
    var self = this;
    if (!Sesi.boot || navigator.onLine === false || (!paksa && window.Antrean && Antrean.kini)) return Promise.resolve(false);
    if (!paksa && this._baru && Date.now() - this._baru < 30000) return Promise.resolve(false);   // baru diterima dari login/simpan
    if (this._jalan) return this._jalan;
    // v1.14.0: cukup bandingkan versi tab (server tidak perlu memuat katalog). Sekali per jam tetap diperiksa isinya, untuk perubahan langsung di Google Sheets.
    var q = paksa ? { _fresh: true } : {}; if (this.tab && this.s && Date.now() - (this.s.utuh || 0) < 3600000) q.tab = this.tab;
    this._jalan = API.panggil('katalog.versi', q, { diam: true }).then(function (v) {
      var perlu = [];
      if (v.sama) { self.waktu = v.waktu; return false; }
      if (!self.m || self.m.versi !== v.master) perlu.push(['katalog.master', {}]);
      if (!self.s || self.s.versi !== v.stok) perlu.push(['katalog.stok', {}]);
      if (!perlu.length) { self.waktu = v.waktu; if (v.tab) { self.tab = self.s.tab = v.tab; self.s.utuh = Date.now(); IDB.set(self.kunci('stok'), self.s); } return false; }
      Status.atur({ sinkron: true });
      var ambil = perlu.length === 1 ? API.panggil(perlu[0][0], {}, { diam: true }).then(function (d) { return [{ ok: true, data: d }]; })
        : API.panggil('batch', { calls: perlu.map(function (x) { return { action: x[0], payload: {} }; }) }, { diam: true });
      return ambil.then(function (hasil) { self.terima(perlu.map(function (x) { return x[0]; }), hasil); return true; });
    }).catch(function () { return false; }).then(function (x) { self._jalan = null; Status.atur({ sinkron: false }); return x; });
    return this._jalan;
  },
  // Hasil _sesudah dari aksi tulis (produk.simpan, stok.masuk, …) langsung dipakai tanpa panggilan tambahan
  terima: function (aksi, hasil) {
    var ubah = false, self = this;
    (hasil || []).forEach(function (r, i) {
      if (!r || !r.ok) return;
      if (aksi[i] === 'katalog.master') { self.m = r.data; IDB.set(self.kunci('master'), r.data); ubah = true; }
      if (aksi[i] === 'katalog.stok') { self.s = r.data; IDB.set(self.kunci('stok'), r.data); ubah = true; }
    });
    if (ubah) {
      // Versi tab hanya dipercaya bila kedua bagian berasal dari saat yang sama
      var tm = this.m && this.m.tab, ts = this.s && this.s.tab, k = aksi.length > 1 || (tm && ts && ['P', 'B', 'S'].every(function (x) { return tm[x] === ts[x]; }));
      this.tab = k && ts ? ts : null; if (this.s) this.s.utuh = Date.now();
      this._baru = Date.now(); this.bangun(); this.kabari();
    }
  },
  /* v1.14.0 — kiriman hemat: hanya produk yang berubah, digabung ke katalog di perangkat (lihat katalog.ubahan di server) */
  ubahan: function (d, sendiri) {
    // v1.15.0: kabar dari server bisa datang sebelum balasan simpanan yang sedang dikirim; ditunda sebentar supaya stoknya tidak terhitung dua kali di layar
    var ini = this; if (d && !sendiri && window.Antrean && Antrean.kini) { Antrean.tunda.push(function () { ini.ubahan(d); }); return; }
    var m = this.m, s = this.s, self = this, h = {}, sama = function (a, b) { return !!a && !!b && ['P', 'B', 'S'].every(function (k) { return a[k] && a[k] === b[k]; }); };
    if (!d) return;
    if (d.penuh) { this.terima(['katalog.master', 'katalog.stok'], [{ ok: true, data: d.master }, { ok: true, data: d.stok }]); return; }
    if (!m || !s) { this.sinkron(true); return; }
    if (this.tab && Object.keys(d.tab).every(function (k) { return self.tab[k] === d.tab[k]; })) return;            // sudah diterima lewat jalur lain
    var urut = sama(this.tab, d.dari), baru = {}, ada = {}; d.pids.forEach(function (id) { h[id] = 1; }); d.master.produk.forEach(function (p) { baru[p.id] = p; });
    m.produk = m.produk.map(function (p) { if (!h[p.id]) return p; ada[p.id] = 1; return baru[p.id] || null; }).filter(Boolean).concat(d.master.produk.filter(function (p) { return !ada[p.id]; }));
    ['kategori', 'golongan', 'hargaGol', 'lokasiMasuk', 'supplier', 'rak', 'ikon'].forEach(function (k) { if (d.master[k] !== undefined) m[k] = d.master[k]; });
    if (d.master.supplierLama) m.supplierLama = Object.assign({}, m.supplierLama, d.master.supplierLama);
    this._supDari = null;
    d.pids.forEach(function (id) { if (d.stok.stok[id] === undefined) delete s.stok[id]; else s.stok[id] = d.stok.stok[id]; });
    s.batch = s.batch.filter(function (b) { return !h[b[1]]; }).concat(d.stok.batch); s.lokasi = Object.assign({}, s.lokasi, d.stok.lokasi);
    d.stok.batch.forEach(function (b) { if (!d.stok.lokasi[b[0]]) delete s.lokasi[b[0]]; });
    m.versi = s.versi = ''; m.waktu = s.waktu = d.waktu; this.tab = s.tab = urut ? d.tab : null;
    IDB.set(this.kunci('master'), m); IDB.set(this.kunci('stok'), s); this._baru = Date.now(); this.bangun(); this.kabari();
    if (!urut) { this._baru = 0; this.sinkron(true); }                                                              // ada perubahan lain yang terlewat: samakan di latar
  },
  sesudah: function () { return [['katalog.ubahan', { tab: this.tab }]]; },
  SESUDAH: [['katalog.master', {}], ['katalog.stok', {}]],
  dariLogin: function (hasil) { this._uid = Sesi.uid; this.terima(['katalog.master', 'katalog.stok'], hasil); },
  terimaSesudah: function (res) { var r = res && res.sesudah && res.sesudah[0]; if (r && r.ok) this.ubahan(r.data, true); else if (r) { this._baru = 0; this.sinkron(true); } },      // server versi lama: samakan dengan cara biasa
  bangun: function () {
    this.urutan = (this.urutan || 0) + 1;                    // penanda isi katalog berubah (dipakai Router untuk halaman tersimpan)
    var self = this; this.P = {}; this.K = {}; this.B = {}; this.idxCari = []; this.L = this.m ? this.m.produk : [];
    if (!this.m || !this.s) { this.siap = false; return; }
    this.m.kategori.forEach(function (k) { self.K[k.id] = k; });
    this.s.batch.forEach(function (b) {
      var o = { id: b[0], pid: b[1], no: b[2], ed: b[3], sisa: b[4], hpp: b[5], masuk: b[6], sup: b[7], awal: b[8], faktur: b[9] || '', lok: (self.s.lokasi || {})[b[0]] ? 'gudang' : 'etalase' };
      (self.B[o.pid] = self.B[o.pid] || []).push(o);
    });
    Object.keys(this.B).forEach(function (k) { self.B[k].sort(function (a, b) { return (a.ed || '9999') < (b.ed || '9999') ? -1 : 1; }); });   // FEFO
    this.m.produk.forEach(function (p) {
      p.stok = self.s.stok[p.id] || 0;
      self.P[p.id] = p;
      self.idxCari.push([p, self.kataCari_(p)]);
    });
    this.terapkanAntrean_();
    this.siap = true; this.waktu = this.s.waktu || this.m.waktu || '';
  },
  kataCari_: function (p) { return [p.nama, p.zat, p.kode, p.barcode, p.rak, (this.K[p.kat] || {}).nama].concat(p.satuan.map(function (s) { return s[3]; })).join(' ').toLowerCase(); },
  /* v1.15.0: produk yang baru disimpan langsung tampil. Data asli dari server (m) tidak diubah; yang dipakai layar adalah salinannya. */
  gantiProduk_: function (o) {
    var ada = false, self = this; o.stok = o.stok || 0;
    this.L = this.L.map(function (p) { if (p.id !== o.id) return p; ada = true; return o; }); if (!ada) this.L.push(o);
    this.idxCari = this.idxCari.map(function (x) { return x[0].id === o.id ? [o, self.kataCari_(o)] : x; }); if (!ada) this.idxCari.push([o, this.kataCari_(o)]);
    this.P[o.id] = o;
  },
  rakRapi: function (v) { return String(v || '').trim().toUpperCase().replace(/\s*-\s*/g, '-').replace(/^([A-Z]{1,2})[\s.]*(\d+)$/, '$1-$2'); },       // sama dengan CC.rakRapi_ di server
  // isian formulir produk → bentuk produk di katalog
  rupaProduk: function (p) {
    var l = this.P[p.id || p.id_baru] || { id: p.id || p.id_baru, kode: '', foto: '', hpp: 0, pbf: '', stok: 0, aktif: true }, g = ((this.m && this.m.golongan) || []).filter(function (x) { return x[0] === p.golongan; })[0] || [];
    return Object.assign({}, l, { kode: p.kode || l.kode, barcode: p.barcode || '', nama: String(p.nama || '').trim(), zat: p.zat_aktif || '', kat: p.kategori_id, gol: p.golongan, rak: this.rakRapi(p.rak), min: +p.stok_min || 0,
      dasar: p.satuan[0].satuan, harga: p.satuan[0].harga_jual, fav: !!p.favorit, resep: !!p.wajib_resep || !!g[3], aktif: p.aktif === undefined ? true : !!p.aktif, foto: p.foto && p.foto !== '__HAPUS__' ? p.foto : l.foto, pbf: p.pbf_id === undefined ? l.pbf : p.pbf_id,
      satuan: p.satuan.map(function (s) { return [s.satuan, +s.isi || 1, +s.harga_jual || 0, s.barcode || '', s.jenjang || [], s.harga_gol || {}]; }) });
  },
  // Penjualan yang masih di antrean sudah mengambil barang dari rak: kurangi stok lokal (FEFO) sampai server mengonfirmasi
  terapkanAntrean_: function () {
    var self = this;
    (window.Antrean ? Antrean.daftar : []).forEach(function (it) {
      if (it.status !== 'gagal' && self.EFEK[it.aksi]) { self.EFEK[it.aksi](self, it.payload); return; }      // v1.7.0: stok masuk / opname / mutasi yang belum terkirim
      if (it.aksi !== 'penjualan.simpan') return;
      var hari = String(it.payload.waktu || '').slice(0, 10) || Fmt.hariIni();
      (it.payload.baris || []).forEach(function (b) {
        var p = self.P[b.pid]; if (!p) return;
        var q = (+b.qty || 0) * (+b.isi || 1); p.stok -= q;
        ['etalase', 'gudang'].forEach(function (lok) {          // v7: sama dengan server — Etalase dulu, kekurangan dari Gudang
          (self.B[b.pid] || []).forEach(function (bt) { if (q <= 0 || bt.lok !== lok || bt.sisa <= 0 || (bt.ed && bt.ed < hari)) return; var a = Math.min(q, bt.sisa); bt.sisa -= a; q -= a; });
        });
      });
    });
  },
  urut_: function (pid) { (this.B[pid] || []).sort(function (a, b) { return (a.ed || '9999') < (b.ed || '9999') ? -1 : 1; }); },
  /* Efek sementara di perangkat sampai server mencatatnya (id batch berawalan "lokal-") */
  EFEK: {
    'produk.simpan': function (k, p) { if ((p.id || p.id_baru) && p.satuan && p.satuan.length) k.gantiProduk_(k.rupaProduk(p)); },
    'produk.massal': function (k, p) {
      var u = p.ubah || {}, d = {}; if (u.rak !== undefined) d.rak = k.rakRapi(u.rak); if (u.kategori_id !== undefined) d.kat = u.kategori_id; if (u.golongan !== undefined) d.gol = u.golongan; if (u.pbf_id !== undefined) d.pbf = u.pbf_id; if (u.aktif !== undefined) d.aktif = u.aktif; if (u.zat_aktif !== undefined) d.zat = String(u.zat_aktif).trim();
      var h = {}; (p.ids || []).forEach(function (id) { h[id] = 1; });
      k.L = k.L.map(function (x) { return h[x.id] ? (k.P[x.id] = Object.assign({}, x, d)) : x; }); k.idxCari = k.idxCari.map(function (x) { return h[x[0].id] ? [k.P[x[0].id], k.kataCari_(k.P[x[0].id])] : x; });
    },
    'produk.pbf': function (k, p) { var x = k.P[p.produk_id]; if (x && p.supplier_id !== undefined) k.gantiProduk_(Object.assign({}, x, { pbf: p.supplier_id })); },
    'stok.masuk': function (k, p) {
      (p.item || []).forEach(function (x, i) {
        var pr = k.P[x.produk_id]; if (!pr) return; var s = pr.satuan.filter(function (z) { return z[0] === x.satuan; })[0], q = Math.floor(+x.qty || 0) * (s ? s[1] : 1), nb = String(x.no_batch || 'NON-BATCH').toUpperCase(), lok = p.lokasi === 'gudang' ? 'gudang' : 'etalase';
        var ada = (k.B[pr.id] || []).filter(function (b) { return b.no.toUpperCase() === nb && b.ed === (x.ed || '') && b.lok === lok; })[0]; pr.stok += q;
        if (ada) ada.sisa += q; else { (k.B[pr.id] = k.B[pr.id] || []).push({ id: 'lokal-' + p.client_id + '-' + i, pid: pr.id, no: nb, ed: x.ed || '', sisa: q, hpp: s ? (+x.harga_beli || 0) / s[1] : 0, masuk: String(p.waktu || '').slice(0, 10), sup: p.supplier_id || '', awal: q, faktur: '', lok: lok }); k.urut_(pr.id); }
      });
    },
    'stok.opname': function (k, p) {
      var peta = {}; Object.keys(k.B).forEach(function (pid) { k.B[pid].forEach(function (b) { peta[b.id] = b; }); });
      (p.item || []).forEach(function (x) { var b = peta[x.batch_id]; if (!b) return; var sel = Math.max(-b.sisa, x.fisik - x.sistem); b.sisa += sel; if (k.P[b.pid]) k.P[b.pid].stok += sel; });
    },
    'stok.koreksi': function (k, p) {                       // v1.12.0
      var pr = k.P[p.produk_id]; if (!pr) return; var L = k.B[pr.id] = k.B[pr.id] || [], n = 0;
      (p.jumlah || []).forEach(function (j) { var s = pr.satuan.filter(function (z) { return z[0] === j[0]; })[0]; n += (+j[1] || 0) * (s ? s[1] : 0); });
      var b = p.batch_id ? L.filter(function (z) { return z.id === p.batch_id; })[0] : null; if (p.batch_id && !b) return;
      if (!b) { b = { id: 'lokal-' + p.client_id, pid: pr.id, no: String(p.no_batch || 'KOREKSI').toUpperCase(), ed: p.ed || '', sisa: 0, hpp: pr.hpp || 0, masuk: String(p.waktu || '').slice(0, 10), sup: '', awal: n, faktur: '', lok: p.lokasi === 'gudang' ? 'gudang' : 'etalase' }; L.push(b); }
      var sel = Math.max(-b.sisa, !p.batch_id || p.cara === 'tambah' ? n : p.cara === 'kurangi' ? -n : n - p.sistem);
      b.sisa += sel; pr.stok += sel; k.B[pr.id] = L.filter(function (z) { return z.sisa > 0; }); k.urut_(pr.id);
    },
    'stok.mutasi': function (k, p) {
      (p.item || []).forEach(function (x) {
        var pr = k.P[x.produk_id]; if (!pr) return; var s = pr.satuan.filter(function (z) { return z[0] === x.satuan; })[0], q = Math.round((+x.qty || 0) * (s ? s[1] : 1));
        (k.B[pr.id] || []).slice().forEach(function (b) {
          if (q <= 0 || b.lok !== p.dari || b.sisa <= 0) return; var a = Math.min(q, b.sisa); b.sisa -= a; q -= a;
          var t = k.B[pr.id].filter(function (z) { return z.no === b.no && z.ed === b.ed && z.lok === p.ke; })[0];
          if (t) t.sisa += a; else k.B[pr.id].push(Object.assign({}, b, { id: 'lokal-' + p.client_id + '-' + b.id, sisa: a, lok: p.ke }));
        });
        k.B[pr.id] = (k.B[pr.id] || []).filter(function (b) { return b.sisa > 0; }); k.urut_(pr.id);
      });
    }
  },
  // Potongan stok yang dikirim server sesudah penjualan tersimpan: katalog tetap sinkron tanpa unduh ulang
  tambal: function (stok) {
    if (!stok || !this.s) return;
    var s = this.s, pids = {};
    (stok.pids || []).forEach(function (id) { pids[id] = 1; });
    Object.keys(stok.produk || {}).forEach(function (id) { s.stok[id] = stok.produk[id]; });
    s.batch = s.batch.filter(function (b) { return !pids[b[1]]; }).concat(stok.batch || []);
    if (stok.lokasi) { s.lokasi = s.lokasi || {}; Object.keys(stok.lokasi).forEach(function (id) { s.lokasi[id] = stok.lokasi[id]; }); }
    if (stok.versi) s.versi = stok.versi;
    IDB.set(this.kunci('stok'), s); this.bangun(); this.kabari();
  },
  kabari: function () {
    this.pendengar.forEach(function (f) { try { f(); } catch (e) { } });
    if (!(Router.kini && Router.kini.def && Router.kini.def.pakaiKatalog)) return;
    var a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#isi') && $('#isi').contains(a)) {   // sedang mengetik: segarkan setelah selesai
      a.addEventListener('blur', function () { Router.segarkanDiam(); }, { once: true });
    } else Router.segarkanDiam();
  },
  hapus: function () { var u = Sesi.uid; this.m = this.s = null; this.P = {}; this.siap = false; this._uid = null; this._baru = 0; return IDB.hapusAwalan('kat_' + u + '_'); },
  // ---- bantuan baca ----
  produk: function (id) { return this.P[id] || null; },
  batch: function (id) { return this.B[id] || []; },
  semua: function () { return this.L || []; },
  kategori: function () { return this.m ? this.m.kategori : []; },
  /* Sumber PBF (v1.13.0): { id, nama, lain } — lain = banyaknya PBF lain dari batch yang masih ada */
  pbf: function (p) {
    var S = this._sup; if (!S || this._supDari !== this.m) { S = this._sup = {}; this._supDari = this.m; ((this.m || {}).supplier || []).forEach(function (x) { S[x.id] = x.nama; }); var l = (this.m || {}).supplierLama || {}; Object.keys(l).forEach(function (id) { S[id] = l[id]; }); }
    var o = {}; this.batch(p.id).forEach(function (b) { if (b.sup && b.sup !== p.pbf && S[b.sup]) o[b.sup] = 1; });
    return { id: S[p.pbf] ? p.pbf : '', nama: S[p.pbf] || '', lain: Object.keys(o).length };
  },
  hargaGol: function () { return (this.m && this.m.hargaGol) || {}; },              // v7: potongan % per golongan pelanggan
  cari: function (q, opsi) {
    opsi = opsi || {}; q = String(q || '').trim().toLowerCase();
    var hasil = this.idxCari;
    if (opsi.aktif !== false) hasil = hasil.filter(function (x) { return x[0].aktif !== false; });
    if (opsi.kat) hasil = hasil.filter(function (x) { return x[0].kat === opsi.kat; });
    if (!q) return hasil.map(function (x) { return x[0]; });
    var persis = hasil.filter(function (x) { return x[0].barcode === q || x[0].kode.toLowerCase() === q || x[0].satuan.some(function (s) { return s[3] === q; }); });
    if (persis.length) return persis.map(function (x) { return x[0]; });
    var kata = q.split(/\s+/);
    return hasil.filter(function (x) { return kata.every(function (k) { return x[1].indexOf(k) > -1; }); })
      .map(function (x) { return x[0]; })
      .sort(function (a, b) { var A = a.nama.toLowerCase().indexOf(kata[0]) === 0, B = b.nama.toLowerCase().indexOf(kata[0]) === 0; return (B - A) || a.nama.localeCompare(b.nama); });
  }
};

/* ---------------------------------------------------------------- Antrean (outbox) */
var Antrean = {
  daftar: [], sibuk: false, _uid: null, kini: null, tunda: [],
  SIAP: {},      // aksi → fungsi(payload) dipanggil tepat sebelum dikirim (mis. menyisipkan versi stok terkini)
  OK: {},        // id → fungsi(data) pembuat pesan sukses kiriman latar (hanya selama aplikasi terbuka)
  SELESAI: {},   // aksi → fungsi(data, item) setelah server menerima (mis. menambal katalog)
  kunci: function () { return 'antre_' + Sesi.uid; },
  mulai: function () {
    var self = this;
    if (this._uid === Sesi.uid) { this.proses(); return Promise.resolve(); }
    this._uid = Sesi.uid;
    return IDB.get(this.kunci()).then(function (d) { self.daftar = d || []; self.lapor(); if (Katalog.siap && self.daftar.length) { Katalog.bangun(); Katalog.kabari(); } self.proses(); });
  },
  simpan: function () { return IDB.set(this.kunci(), this.daftar); },
  menunggu: function () { return this.daftar.filter(function (x) { return x.status !== 'gagal'; }).length; },
  gagal: function () { return this.daftar.filter(function (x) { return x.status === 'gagal'; }); },
  lapor: function () { Status.atur({ antre: this.menunggu(), gagalSinkron: this.gagal().length }); },
  tambah: function (aksi, payload, label, o) {
    var id = (payload && payload.client_id) || ('c-' + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)));
    var item = { id: id, aksi: aksi, label: label || aksi, payload: Object.assign({}, payload, { client_id: id }), dibuat: new Date().toISOString(), coba: 0, status: 'antre', pesan: '' };
    if (o && o.latar) { item.latar = true; this.OK[id] = o.pesanOk; }
    this.daftar.push(item);
    var self = this;
    return this.simpan().then(function () { self.lapor(); self.proses(); return item; });
  },
  /* v1.7.0: kirim sekarang bila online; offline atau jaringan putus di tengah jalan → simpan di perangkat & kirim otomatis nanti.
   * client_id dibuat di awal, jadi permintaan yang sempat sampai ke server tidak dicatat dua kali.
   * Hasil: respons lengkap server, atau { antre: true }. */
  /* v1.15.0: aksi di bawah ini baru aman dikirim ulang bila server sudah versi 1.15.0 (penanda `antre: 2`) */
  BARU: /^(produk\.(simpan|aktif|pbf)|rak\.simpan|kategori\.|pelanggan\.hapus|pengeluaran\.hapus|supplier\.|faktur\.|kas\.simpan|piutang\.bayar|sp\.simpan|retur\.|transaksi\.void)/,
  bisaAntre: function (aksi) { if (API.demo()) return true; var s = (Sesi.boot && Sesi.boot.server) || {}; return (s.skema || 0) >= 8 && !(aksi && this.BARU.test(aksi) && !(s.antre >= 2)); },
  idBaru: function () { return 'c-' + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); },
  /* Boleh dilanjutkan? Online, atau offline dengan aksi yang bisa disimpan dulu di perangkat */
  boleh: function (aksi) { if (navigator.onLine !== false || (aksi && this.bisaAntre(aksi))) return true; Toast.galat(aksi ? 'Sedang offline. Bagian ini baru bisa offline setelah server diperbarui ke V.0.10.' : 'Bagian ini butuh internet. Sambungkan dulu, lalu coba lagi.'); return false; },
  /* Simpan biasa: online menunggu jawaban server seperti sebelumnya; offline / jaringan putus → masuk antrean, jendela ditutup, dan pemanggil tidak dilanjutkan.
   * o: { sesudah, lengkap, label, modal, kembar } — kembar(payload) true = catatan yang sama sudah menunggu dikirim */
  tulis: function (aksi, payload, o) {
    o = o || {}; var self = this, p = Object.assign({}, payload, { client_id: payload.client_id || this.idBaru() });
    if (o.kembar && this.daftar.some(function (x) { return x.aksi === aksi && x.status !== 'gagal' && o.kembar(x.payload); })) return Promise.reject(new ApiError('VALIDATION', 'Ini sudah dicatat dan sedang menunggu dikirim ke server.'));
    var simpan = function () {
      p.luring = true; p.waktu = p.waktu || Fmt.sekarang();
      return self.tambah(aksi, p, o.label).then(function () {
        if (Katalog.EFEK[aksi]) { Katalog.bangun(); Katalog.kabari(); }
        if (o.modal) o.modal.tutup(); Toast.sukses('Disimpan di perangkat. Terkirim otomatis saat online.');
        if (o.antre) o.antre(); if (Router.kini) Antrean.pita(Router.kini.r.id, Router.kini.ctx.el);
        return new Promise(function () { });
      });
    };
    if (navigator.onLine === false && this.bisaAntre(aksi)) return simpan();
    return API.panggil(aksi, this.bisaAntre(aksi) ? p : payload, { sesudah: o.sesudah, lengkap: o.lengkap }).catch(function (er) { if (er.code === 'JARINGAN' && self.bisaAntre(aksi)) return simpan(); throw er; });
  },
  /* Pita di atas halaman: apa saja yang masih menunggu dikirim, dan bila datanya bukan yang terbaru */
  HAL: { pengeluaran: /^pengeluaran\./, kas: /^(kas|pengeluaran)\./, pelanggan: /^(pelanggan|piutang)\./, supplier: /^(supplier|faktur|sp|retur\.beli|stok\.masuk)/, riwayat: /^(penjualan|retur\.jual|transaksi)/, inventori: /^(stok|retur\.beli)/, library: /^(produk|rak|kategori)/ },
  pita: function (id, el) {
    $$('.pita-lama, .pita-antre', el).forEach(function (x) { x.remove(); });
    var html = '', luring = Data.luring(), re = this.HAL[id], L = re ? this.daftar.filter(function (x) { return re.test(x.aksi); }) : [], ditolak = L.filter(function (x) { return x.status === 'gagal'; }).length;
    if (Data.lama) html += '<div class="pita-lama">' + ik(luring ? 'cloud-off' : 'refresh-cw', 's' + (luring ? '' : ' putar')) + '<span>' + (luring ? 'Sedang offline. Yang tampil data terakhir, sampai ' + Fmt.tgl(Data.lama.sampai) + '.' : 'Yang tampil data sampai ' + Fmt.tgl(Data.lama.sampai) + '. Data hari ini sedang dimuat…') + '</span></div>';
    if (L.length) html += '<button type="button" class="pita-antre' + (ditolak ? ' ditolak' : '') + '">' + ik(ditolak ? 'triangle-alert' : 'cloud-upload', 's') + '<span><b>' + (ditolak ? ditolak + ' data ditolak server' : L.length + ' data menunggu dikirim') + '</b> ' + esc(L.slice(0, 3).map(function (x) { return x.label; }).join(', ')) + (L.length > 3 ? ', …' : '') + '</span>' + ik('chevron-right', 's') + '</button>';
    if (!html) return; el.insertAdjacentHTML('afterbegin', html); var b = $('.pita-antre', el); if (b) b.onclick = Shell.sinkron;
  },
  /* Kiriman yang ditolak bisa dibuka lagi di formulirnya, lengkap dengan isian semula */
  BAIKI: { 'stok.masuk': function (it) { Barang.formInputStok(null, { ulang: it, faktur: !!it.payload.faktur }); }, 'produk.simpan': function (it) { Barang.formProduk(Katalog.produk(it.payload.id), { ulang: it }); }, 'stok.koreksi': function (it) { Barang.koreksi(it.payload.produk_id, it); } },
  perbaiki: function (id) { var it = this.daftar.filter(function (x) { return x.id === id; })[0]; if (it && this.BAIKI[it.aksi]) Promise.all([Skrip.muat('js/hal/barang.js'), Skrip.muat('js/hal/kandungan.js')]).then(function () { Antrean.BAIKI[it.aksi](it); }); },
  ditolak: function (it) {
    var self = this; if (!this.BAIKI[it.aksi] || Modal.tumpuk.length) { Toast.galat(it.label + ' ditolak: ' + it.pesan); return; }
    Modal.konfirmasi({ judul: 'Belum tersimpan', pesan: it.label + ' ditolak server: ' + it.pesan + ' Isian Anda masih ada dan bisa dibetulkan.', ya: 'Perbaiki', tidak: 'Nanti' }).then(function (ya) { if (ya) self.perbaiki(it.id); });
  },       // server lama belum menolak data ganda
  kirim: function (aksi, payload, o) {
    o = o || {}; var self = this, p = Object.assign({}, payload, { client_id: payload.client_id || 'c-' + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)) });
    var antre = function () {
      p.luring = true; p.waktu = p.waktu || Fmt.sekarang();
      return self.tambah(aksi, p, o.label).then(function () { if (Katalog.EFEK[aksi]) { Katalog.bangun(); Katalog.kabari(); } return { antre: true, data: {} }; });
    };
    // v1.14.0: latar → layar tidak menunggu server. Data disimpan di perangkat dulu, lalu langsung dikirim (nomor kiriman mencegah tercatat dua kali).
    if (o.latar && navigator.onLine !== false && self.bisaAntre(aksi)) {
      p.waktu = p.waktu || Fmt.sekarang();
      return self.tambah(aksi, p, o.label, { latar: true, pesanOk: o.pesanOk }).then(function () { if (Katalog.EFEK[aksi]) { Katalog.bangun(); Katalog.kabari(); } return { antre: true, latar: true, data: {} }; });
    }
    if (navigator.onLine === false) return self.bisaAntre(aksi) ? antre() : Promise.reject(new ApiError('JARINGAN', 'Perangkat sedang offline.'));
    return API.panggil(aksi, p, { sesudah: o.sesudah, lengkap: true }).catch(function (er) { if (er.code === 'JARINGAN' && self.bisaAntre(aksi)) return antre(); throw er; });
  },
  proses: function () {
    var self = this;
    if (this.sibuk || navigator.onLine === false || !Sesi.boot) return Promise.resolve();
    var antre = this.daftar.filter(function (x) { return x.status !== 'gagal'; });
    if (!antre.length) return Promise.resolve();
    this.sibuk = true; Status.atur({ sinkron: true });
    var i = 0, berhenti = false, dicoba = {};
    function satu() {
      if (berhenti || i >= antre.length) return Promise.resolve();
      var it = antre[i++]; dicoba[it.id] = 1; self.kini = it;
      var payload = self.SIAP[it.aksi] ? self.SIAP[it.aksi](Object.assign({}, it.payload)) : it.payload;
      var hemat = it.latar && Katalog.siap;                                                                  // balasan sekaligus membawa perubahan katalog
      return API.panggil(it.aksi, payload, hemat ? { diam: true, sesudah: Katalog.sesudah(), lengkap: true } : { diam: true }).then(function (res) {
        var data = hemat ? res.data : res;
        self.daftar = self.daftar.filter(function (x) { return x.id !== it.id; });
        if (it.latar) { var ok = self.OK[it.id]; delete self.OK[it.id]; Toast.sukses(ok ? ok(data) : it.label + ' tersimpan.'); }
        if (hemat && res.sesudah && res.sesudah[0]) { try { Katalog.terimaSesudah(res); Katalog.bangun(); Katalog.kabari(); Shell.segarkanLencana(); } catch (e) { console.error(e); } }
        else if (self.SELESAI[it.aksi]) try { self.SELESAI[it.aksi](data, it); } catch (e) { console.error(e); }
        else segarUmum(it.aksi);
      }, function (er) {
        it.coba++;
        if (it.latar && er.code === 'JARINGAN') it.payload.luring = true;
        if (er.code === 'JARINGAN' || er.code === 'SERVER_BUSY' || er.code === 'AUTH_REQUIRED') berhenti = true;   // coba lagi nanti, urutan tetap
        else { it.status = 'gagal'; it.pesan = er.message; if (it.latar || Katalog.EFEK[it.aksi]) { Katalog.bangun(); Katalog.kabari(); self.ditolak(it); } }                                                            // ditolak server: perlu ditinjau
      }).then(function () { self.kini = null; var T = self.tunda.splice(0); T.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); return self.simpan(); }).then(satu);
    }
    return satu().then(function () {
      self.sibuk = false; Status.atur({ sinkron: false }); self.lapor();
      if (!berhenti && self.daftar.some(function (x) { return x.status !== 'gagal' && !dicoba[x.id]; })) setTimeout(function () { self.proses(); }, 30);   // ada item baru selama mengirim
    });
  },
  ulangi: function (id) { this.daftar.forEach(function (x) { if (x.id === id) { x.status = 'antre'; x.pesan = ''; } }); var s = this; return this.simpan().then(function () { s.lapor(); return s.proses(); }); },
  buang: function (id) { this.daftar = this.daftar.filter(function (x) { return x.id !== id; }); var s = this; return this.simpan().then(function () { s.lapor(); }); }
};

/* v1.15.0: sesudah kiriman lain diterima server, data yang tampil disamakan */
function segarUmum(aksi) { if (/^(produk|rak|kategori|supplier|retur|transaksi)\./.test(aksi)) segarStok(); Router.segarkanDiam(); }

/* Kait antrean untuk penjualan & kasir (selalu terpasang, juga bila layar kasir belum dibuka) */
Antrean.SIAP['penjualan.simpan'] = function (p) { p.versi_stok = Katalog.s ? Katalog.s.versi : ''; return p; };
Antrean.SELESAI['penjualan.simpan'] = function (d, it) { if (d && d.stok) Katalog.tambal(d.stok); if (window.Kasir) Kasir.setelahSinkron(d, it); };
['shift.buka', 'shift.kas', 'tagihan.simpan', 'tagihan.hapus'].forEach(function (a) { Antrean.SELESAI[a] = function (d, it) { if (window.Kasir) Kasir.setelahSinkron(d, it); }; });

/* v1.7.0: sesudah kiriman stok diterima server, ambil katalog terbaru (batch sementara diganti batch asli) */
var segarStok = debounce(function () { Katalog.sinkron(true).then(function (x) { if (!x) { Katalog.bangun(); Katalog.kabari(); } Shell.segarkanLencana(); }); }, 400);
['stok.masuk', 'stok.opname', 'stok.koreksi', 'stok.mutasi'].forEach(function (a) { Antrean.SELESAI[a] = segarStok; });
['pengeluaran.simpan', 'pelanggan.simpan', 'stok.laporSelesai'].forEach(function (a) { Antrean.SELESAI[a] = function () { Router.segarkanDiam(); }; });
Antrean.SELESAI['shift.tutup'] = function (d, it) { if (window.Kasir) Kasir.setelahSinkron(d, it); };

/* Pemicu sinkron: online kembali, tab terlihat lagi, dan berkala (adaptif: 60 dtk aktif, 180 dtk diam) */
(function () {
  var aktif = Date.now();
  ['pointerdown', 'keydown'].forEach(function (e) { document.addEventListener(e, function () { aktif = Date.now(); }, { passive: true }); });
  var cekK = 0;
  function jalan() { if (!Sesi.boot || document.hidden) return; Antrean.proses(); if (Sinyal.hidup && Date.now() - cekK < 300000) return; cekK = Date.now(); Katalog.sinkron(); }      // v1.8.0: selama sinyal hidup, stok datang sendiri; katalog cukup dicocokkan tiap 5 menit
  window.addEventListener('online', function () { setTimeout(jalan, 800); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) jalan(); });
  (function detak() { setTimeout(function () { jalan(); detak(); }, Date.now() - aktif > 120000 ? 180000 : 60000); })();
})();
