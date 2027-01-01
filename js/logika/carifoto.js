/* =====================================================================
 * Logika bersama — Cari foto produk online (v1.20.0)
 * Dipakai server (Logika_23_CariFoto.gs), mode demo, dan uji Node.
 *  - Nama obat → hasil Google Gambar lewat layanan pencari: Serper (utama), SerpApi (cadangan bila kuota Serper habis).
 *  - Peramban menerima gambar kecil, lalu menyaring sendiri yang latarnya putih (hal/cari-foto.js).
 *  - Gambar yang dipilih diunduh server → diperkecil di peramban → disimpan seperti foto biasa (produk.simpan).
 * Kunci API hanya di Script Properties (SERPER_API_KEY, SERPAPI_API_KEY): tidak pernah ke peramban, log, atau pesan galat.
 * ===================================================================== */
CC.FOTO_WEB = { PER: 10, MAKS_BYTE: 3500000, SIMPAN_DTK: 21600 };

/* Nama dagang sering memuat tanda kurung & simbol yang mengganggu pencarian: "ACNE - PINK { FAMILY DR. }" → "ACNE PINK FAMILY DR." */
CC.fotoWebKueri_ = function (s) { return CC.teks(s, 160).replace(/[{}\[\]()<>|"'`*_~^\\\/=+#@;:]/g, ' ').replace(/(^|\s)[-–—.,]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110); };
CC.fotoWeb_ = function () { return CC.env.fotoWeb || (typeof UrlFetchApp !== 'undefined' ? CC.fotoWebServer_ : null); };
/* Hanya alamat gambar yang berasal dari hasil pencarian kita yang boleh diunduh server */
CC.fotoWebTanda_ = function (u) { return String(CC.env.hmac('fotoweb|' + u)).slice(0, 24); };
CC.fotoWebGalat_ = function (e) {
  if (e.kuota) return CC.galat('FOTO_KUOTA', 'Jatah pencarian foto sudah habis. Isi kunci cadangan di Pengaturan › Integrasi, atau pakai cara tempel gambar.');
  if (e.kunci) return CC.galat('FOTO_KUNCI', 'Kunci pencari foto ditolak. Periksa kuncinya di Pengaturan › Integrasi.');
  return CC.galat('FOTO_GAGAL', 'Pencarian foto sedang tidak bisa dihubungi. Coba lagi sebentar, atau pakai cara tempel gambar.');
};

CC.daftar('foto.cari', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var w = CC.fotoWeb_(), q = CC.fotoWebKueri_(p.q), hal = Math.min(5, Math.max(1, parseInt(p.hal, 10) || 1));
    if (!w || !w.ada()) throw CC.galat('FOTO_BELUM', 'Pencarian foto online belum diaktifkan. Owner: isi kuncinya di Pengaturan › Integrasi.');
    if (q.length < 3) throw CC.galat('VALIDATION', 'Tulis nama produknya dulu, minimal 3 huruf.');
    var r; try { r = w.cari(q, hal); } catch (e) { if (e.code) throw e; throw CC.fotoWebGalat_(e); }
    var L = (r.hasil || []).filter(function (x) { return /^https?:\/\/[^\s"'<>]{4,1900}$/.test(x.u) && x.tu; }).slice(0, CC.FOTO_WEB.PER), kecil = w.kecil(L.map(function (x) { return x.tu; }));
    return { q: q, hal: hal, lagi: !!r.lagi && hal < 5, hasil: L.map(function (x, i) {
      return { u: x.u, k: CC.fotoWebTanda_(x.u), t: kecil[i] || '', j: CC.teks(x.j, 120), s: CC.teks(x.s, 60), w: +x.w || 0, h: +x.h || 0 };
    }).filter(function (x) { return x.t; }) };
  }
});
CC.daftar('foto.ambil', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var w = CC.fotoWeb_(), u = String(p.u || '');
    if (!w || !u || CC.fotoWebTanda_(u) !== String(p.k || '')) throw CC.galat('VALIDATION', 'Gambar ini bukan dari hasil pencarian. Cari ulang, lalu pilih lagi.');
    var foto = ''; try { foto = w.ambil(u); } catch (e) { foto = ''; }
    if (!foto) throw CC.galat('FOTO_GAGAL', 'Situs asalnya tidak mengizinkan gambar ini diambil.');
    return { foto: foto };
  }
});

/* ---------- Adaptor server (hanya berjalan di Google Apps Script) ---------- */
CC.fotoWebServer_ = {
  ada: function () { return !!(prop_('SERPER_API_KEY') || prop_('SERPAPI_API_KEY')); },
  _galat: function (kode, teks) {                                                                    // pesan penyedia TIDAK diteruskan: bisa memuat kunci
    var e = new Error('HTTP ' + kode), t = String(teks || '');
    e.kuota = kode === 429 || kode === 402 || /not enough credits|run out of searches|quota|exceeded/i.test(t);
    e.kunci = !e.kuota && (kode === 401 || kode === 403 || /invalid api key|unauthorized/i.test(t));
    return e;
  },
  _minta: function (url, o) {
    var r; o.muteHttpExceptions = true;
    try { r = UrlFetchApp.fetch(url, o); } catch (x) { throw new Error('Tidak tersambung'); }          // pesan asli bisa memuat alamat + kunci
    var kode = r.getResponseCode(), t = r.getContentText(); if (kode !== 200) throw this._galat(kode, t);
    return JSON.parse(t);
  },
  _penyedia: {
    SERPER_API_KEY: function (kunci, q, hal) {
      var j = this._minta('https://google.serper.dev/images', { method: 'post', contentType: 'application/json', headers: { 'X-API-KEY': kunci },
        payload: JSON.stringify({ q: q, gl: 'id', hl: 'id', num: CC.FOTO_WEB.PER, page: hal, tbs: 'ic:specific,isc:white' }) }), L = j.images || [];
      return { lagi: L.length > 0, hasil: L.map(function (x) { return { u: x.imageUrl, tu: x.thumbnailUrl, j: x.title, s: x.domain || x.source, w: x.imageWidth, h: x.imageHeight }; }) };
    },
    SERPAPI_API_KEY: function (kunci, q, hal) {
      var j = this._minta('https://serpapi.com/search.json?engine=google_images&gl=id&hl=id&image_color=white&q=' + encodeURIComponent(q) + '&api_key=' + encodeURIComponent(kunci), { method: 'get' }), n = CC.FOTO_WEB.PER, L = j.images_results || [];
      return { lagi: L.length > hal * n, hasil: L.slice((hal - 1) * n, hal * n).map(function (x) { return { u: x.original, tu: x.thumbnail, j: x.title, s: x.source, w: x.original_width, h: x.original_height }; }) };
    }
  },
  cari: function (q, hal) {
    var c = CacheService.getScriptCache(), k = 'fotoweb_' + CC.env.hash(q.toLowerCase() + '|' + hal), ada = c.get(k), akhir = null, self = this;
    if (ada) return JSON.parse(ada);                                                                  // pencarian yang sama dalam 6 jam tidak memakai jatah lagi
    var U = ['SERPER_API_KEY', 'SERPAPI_API_KEY'].filter(function (x) { return prop_(x); });
    for (var i = 0; i < U.length; i++) {
      try {
        var r = self._penyedia[U[i]].call(self, prop_(U[i]), q, hal);
        r.hasil = r.hasil.filter(function (x) { return x.u && x.tu && String(x.u).length < 1900 && String(x.tu).length < 1900; }).map(function (x) { x.j = String(x.j || '').slice(0, 120); return x; });
        try { c.put(k, JSON.stringify(r), CC.FOTO_WEB.SIMPAN_DTK); } catch (x) { }
        return r;
      } catch (e) { if (!akhir || e.kuota) akhir = e; }
    }
    throw akhir || new Error('Tidak ada penyedia');
  },
  _data: function (r, maks) {
    try {
      if (r.getResponseCode() !== 200) return '';
      var b = r.getBlob().getBytes(); if (!b || b.length < 300 || b.length > maks) return '';
      var x = function (i) { return (b[i] + 256) % 256; }, tipe = x(0) === 255 && x(1) === 216 ? 'jpeg' : x(0) === 137 && x(1) === 80 ? 'png' : x(0) === 82 && x(1) === 73 && x(8) === 87 && x(9) === 69 ? 'webp' : x(0) === 71 && x(1) === 73 ? 'gif' : '';
      return tipe ? 'data:image/' + tipe + ';base64,' + Utilities.base64Encode(b) : '';               // jenis dibaca dari isinya, bukan dari pengakuan situs
    } catch (e) { return ''; }
  },
  kecil: function (L) {
    var self = this, minta = L.map(function (u) { return { url: String(u), method: 'get', muteHttpExceptions: true }; }), R = null;
    if (!minta.length) return [];
    try { R = UrlFetchApp.fetchAll(minta); } catch (e) { R = null; }
    if (!R) R = L.map(function (u) { try { return UrlFetchApp.fetch(String(u), { muteHttpExceptions: true }); } catch (e) { return null; } });   // satu alamat rusak tidak menggagalkan semuanya
    return R.map(function (r) { return r ? self._data(r, 120000) : ''; });
  },
  ambil: function (u) { return this._data(UrlFetchApp.fetch(u, { muteHttpExceptions: true }), CC.FOTO_WEB.MAKS_BYTE); }
};
