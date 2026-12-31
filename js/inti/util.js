/* =====================================================================
 * ALAMIN POS — Utilitas tampilan: format angka/tanggal, DOM, toast, modal,
 * laci, menu tarik, konfirmasi, kompres gambar.
 * ===================================================================== */
var $ = function (s, el) { return (el || document).querySelector(s); };
var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
function kirimForm(f) { if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true })); }
function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

var Fmt = {
  _n: new Intl.NumberFormat('id-ID'),
  angka: function (n, des) { n = Number(n) || 0; return des ? n.toLocaleString('id-ID', { minimumFractionDigits: des, maximumFractionDigits: des }) : Fmt._n.format(Math.round(n)); },
  rp: function (n) { n = Math.round(Number(n) || 0); return (n < 0 ? '-Rp ' : 'Rp ') + Fmt._n.format(Math.abs(n)); },
  rpRingkas: function (n) {
    n = Number(n) || 0; var a = Math.abs(n);
    if (a >= 1e9) return 'Rp ' + (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' M';
    if (a >= 1e6) return 'Rp ' + (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    if (a >= 1e3) return 'Rp ' + (n / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 }) + ' rb';
    return Fmt.rp(n);
  },
  byte: function (b) { b = Number(b) || 0; var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0; while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; } return b.toLocaleString('id-ID', { maximumFractionDigits: i > 1 ? 1 : 0 }) + ' ' + u[i]; },
  persen: function (p, des) { return p == null ? '–' : (p > 0 ? '+' : '') + Number(p).toLocaleString('id-ID', { maximumFractionDigits: des == null ? 1 : des }) + '%'; },
  BULAN: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  BULAN_P: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  HARI: ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
tglDari: function (ms) { return new Date(ms + (Fmt.zona || 420) * 60000).toISOString().slice(0, 10); },
  tgl: function (s, panjang) { // 'YYYY-MM-DD[ HH:mm]' -> '20 Des 2026'
    var m = String(s || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/); if (!m) return s || '–';
    var b = (panjang ? Fmt.BULAN_P : Fmt.BULAN)[+m[2] - 1];
    return m[3] ? (+m[3]) + ' ' + b + ' ' + m[1] : b + ' ' + m[1];
  },
  tglJam: function (s) { var j = String(s || '').slice(11, 16); return Fmt.tgl(s) + (j ? ', ' + j : ''); },
  relatif: function (s) {
    if (!s) return 'belum pernah';
    var d = new Date(String(s).replace(' ', 'T') + ':00+07:00'), m = Math.round((Date.now() - d) / 60000);
    if (isNaN(m)) return s; if (m < 1) return 'baru saja'; if (m < 60) return m + ' menit lalu';
    var h = Math.round(m / 60); if (h < 24) return h + ' jam lalu'; var hr = Math.round(h / 24); return hr === 1 ? 'kemarin' : hr + ' hari lalu';
  },
  zona: 420,   // menit dari UTC (WIB); diganti dari pengaturan apotek saat data kasir dimuat
  sekarang: function () { var d = new Date(Date.now() + Fmt.zona * 60000).toISOString(); return d.slice(0, 10) + ' ' + d.slice(11, 16); },
  hariIni: function () { return Fmt.sekarang().slice(0, 10); },
  tambahHari: function (s, n) { var d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
};

function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function avatarHtml(u, kelas) {
  u = u || {};
  if (u.foto) return '<span class="avatar ' + (kelas || '') + '"><img src="' + esc(u.foto) + '" alt="" loading="lazy" onerror="this.parentNode.textContent=\'' + esc(u.inisial || '?') + '\'"></span>';
  return '<span class="avatar ' + (kelas || '') + '">' + esc(u.inisial || '?') + '</span>';
}
function naikTurun(p, kebalik) {
  if (p == null) return '<span class="naik datar">baru</span>';
  var naik = p > 0, datar = Math.abs(p) < 0.05, baik = kebalik ? !naik : naik;
  return '<span class="naik ' + (datar ? 'datar' : baik ? '' : 'turun') + '">' + ik(datar ? 'minus' : naik ? 'trending-up' : 'trending-down', 's') + Fmt.persen(p) + '</span>';
}

/* v1.17.0: daftar yang punya dua bentuk (tabel di laptop, kartu di HP) sekarang hanya dibuat satu, sesuai lebar layar. Dulu dua-duanya dibuat lalu satu disembunyikan.
 * Layar diputar atau jendela diubah lebarnya → bentuknya diganti saat itu juga. */
var Rupa = {
  mq: window.matchMedia ? matchMedia('(max-width: 767px)') : { matches: false }, n: 0, R: {},
  html: function (tabel, kartu) {
    var id = ++Rupa.n, K = Object.keys(Rupa.R); Rupa.R[id] = [tabel, kartu]; if (K.length > 30) delete Rupa.R[K[0]];
    return '<div class="rupa" data-rupa="' + id + '">' + (Rupa.mq.matches ? kartu : tabel)() + '</div>';
  },
  ganti: function () { Router.lupakan(); $$('[data-rupa]').forEach(function (e) { var x = Rupa.R[e.dataset.rupa]; if (x) e.innerHTML = x[Rupa.mq.matches ? 1 : 0](); }); }
};
if (Rupa.mq.addEventListener) Rupa.mq.addEventListener('change', Rupa.ganti); else if (Rupa.mq.addListener) Rupa.mq.addListener(Rupa.ganti);

/* ---------- Pemberitahuan mengambang di tengah layar (v1.7.0) ----------
 * Kartu kecil di tengah; area di sekitarnya tetap bisa disentuh. Hilang sendiri, atau begitu layar disentuh lagi. */
var Toast = {
  wadah: null, MAKS: 2,
  tampil: function (pesan, jenis, ms, aksi) {
    if (!this.wadah || !this.wadah.isConnected) { this.wadah = el('<div class="toast-wadah" role="status" aria-live="polite"></div>'); document.body.appendChild(this.wadah); }
    while (this.wadah.children.length >= this.MAKS) this.wadah.firstElementChild.remove();
    jenis = jenis || 'info';
    var t = el('<div class="toast ' + jenis + '"><span class="toast-ikon">' + ik({ sukses: 'circle-check', bahaya: 'circle-alert', info: 'info' }[jenis]) + '</span><div class="toast-isi">' + esc(pesan) + '</div>' +
      (aksi ? '<button class="btn utama kecil" data-toast-aksi>' + esc(aksi.label) + '</button>' : '') + '</div>'), selesai = false;
    this.wadah.appendChild(t);
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('buka'); }); });
    var luar = function (e) { if (!t.contains(e.target)) tutup(); };
    var tutup = function () { if (selesai) return; selesai = true; document.removeEventListener('pointerdown', luar, true); t.classList.remove('buka'); setTimeout(function () { t.remove(); }, 240); };
    t.onclick = function (e) { if (aksi && e.target.closest('[data-toast-aksi]')) aksi.fn(); tutup(); };
    if (!aksi) setTimeout(function () { if (!selesai) document.addEventListener('pointerdown', luar, true); }, 700);
    setTimeout(tutup, ms || (jenis === 'bahaya' ? 5000 : jenis === 'sukses' ? 2200 : 3200));
  },
  sukses: function (p) { this.tampil(p, 'sukses'); }, galat: function (p) { this.tampil(p, 'bahaya'); }, info: function (p) { this.tampil(p, 'info'); }
};

/* ---------- Modal / laci / lembar bawah ---------- */
var Modal = {
  tumpuk: [],
  buka: function (o) {
    // o: { judul, isi (html), kaki (html), lebar, laci, tengah (popup di tengah, juga di HP), jangkar (elemen: popup tepat di bawahnya), kelas, saatBuka(el), saatTutup() }
    var lapis = el('<div class="lapis' + (o.laci ? ' laci' : '') + (o.tengah ? ' tengah' : '') + (o.jangkar ? ' jangkar' : '') + '" role="dialog" aria-modal="true"><div class="modal' + (o.lebar ? ' lebar' : '') + (o.kelas ? ' ' + o.kelas : '') + '">' +
      '<div class="modal-kepala"><h3>' + esc(o.judul || '') + '</h3><button class="tombol-ikon" data-tutup aria-label="Tutup">' + ik('x') + '</button></div>' +
      '<div class="modal-isi">' + (o.isi || '') + '</div>' + (o.kaki ? '<div class="modal-kaki">' + o.kaki + '</div>' : '') + '</div></div>');
    document.body.appendChild(lapis);
    var letak = o.jangkar && function () {                        // v1.10.0: menempel di bawah tombolnya, panah menunjuk tombol
      var r = o.jangkar.getBoundingClientRect(), md = lapis.firstElementChild, W = document.documentElement.clientWidth, w = Math.min(380, W - 20), x = Math.max(10, Math.min(W - w - 10, r.left + r.width / 2 - w * .72));
      md.style.width = w + 'px'; md.style.left = x + 'px'; md.style.top = (r.bottom + 10) + 'px'; md.style.maxHeight = Math.max(180, window.innerHeight - r.bottom - 26) + 'px'; md.style.setProperty('--panah', (r.left + r.width / 2 - x) + 'px');
    };
    if (letak) { letak(); window.addEventListener('resize', letak); }
    var fokusLama = document.activeElement, hapus = 0;
    var tutup = function () {
      if (!lapis.parentNode || Modal.tumpuk.indexOf(api) < 0) return;
      if (letak) window.removeEventListener('resize', letak);
      lapis.classList.remove('buka'); Modal.tumpuk = Modal.tumpuk.filter(function (x) { return x !== api; });
      hapus = setTimeout(function () { lapis.remove(); }, 230);
      if (o.saatTutup) o.saatTutup();
      if (!Modal.tumpuk.length && window.Router && Router.tertunda) { Router.tertunda = false; Router.segarkanDiam(); }      // data berubah selama jendela terbuka
      if (fokusLama && fokusLama.focus) try { fokusLama.focus(); } catch (e) { }
    };
    var api = { el: lapis, tutup: tutup,
      lagi: function () {                                             // v1.17.0: jendela yang sama dibuka lagi, isiannya masih ada (kiriman latar yang ditolak server)
        clearTimeout(hapus); if (Modal.tumpuk.indexOf(api) < 0) Modal.tumpuk.push(api); if (!lapis.parentNode) document.body.appendChild(lapis);
        $$('button[data-asli]', lapis).forEach(function (b) { if (b.disabled) Form.sibuk(b, false); }); requestAnimationFrame(function () { lapis.classList.add('buka'); });
      } };
    lapis.addEventListener('mousedown', function (e) { if (e.target === lapis) tutup(); });
    lapis.addEventListener('click', function (e) { if (e.target.closest('[data-tutup]')) tutup(); });
    Modal.tumpuk.push(api);
    requestAnimationFrame(function () { lapis.classList.add('buka'); var sentuh = window.matchMedia && matchMedia('(pointer: coarse)').matches; var f = lapis.querySelector(sentuh ? '[autofocus]' : '[autofocus], .modal-isi input, .modal-isi select'); if (f) f.focus(); });   // layar sentuh: jangan munculkan keyboard otomatis
    if (o.saatBuka) o.saatBuka(lapis, api);
    return api;
  },
  tutupAtas: function () { var m = Modal.tumpuk[Modal.tumpuk.length - 1]; if (m) { m.tutup(); return true; } return false; },
  konfirmasi: function (o) {
    return new Promise(function (ok) {
      var selesai = false;
      var m = Modal.buka({
        judul: o.judul, isi: '<p>' + esc(o.pesan) + '</p>' + (o.ketik ? '<div class="medan" style="margin:16px 0 0"><label>Ketik <code class="kode">' + esc(o.ketik) + '</code> untuk melanjutkan</label><input class="input" data-ketik autocomplete="off"></div>' : ''),
        kaki: '<button class="btn" data-tutup>' + esc(o.tidak || 'Batal') + '</button><button class="btn ' + (o.bahaya ? 'bahaya' : 'utama') + '" data-ya' + (o.ketik ? ' disabled' : '') + '>' + esc(o.ya || 'Ya, lanjutkan') + '</button>',
        saatTutup: function () { if (!selesai) ok(false); },
        saatBuka: function (lp) {
          var ya = lp.querySelector('[data-ya]');
          if (o.ketik) lp.querySelector('[data-ketik]').addEventListener('input', function (e) { ya.disabled = e.target.value.trim() !== o.ketik; });
          ya.onclick = function () { selesai = true; ok(o.ketik ? lp.querySelector('[data-ketik]').value.trim() : true); m.tutup(); };
        }
      });
    });
  }
};

/* ---------- Menu tarik (dropdown) ---------- */
var Tarik = {
  aktif: null,
  buka: function (tombol, html, kanan) {
    Tarik.tutup();
    var t = el('<div class="tarik" role="menu">' + html + '</div>');
    document.body.appendChild(t);
    var r = tombol.getBoundingClientRect();
    t.style.top = (r.bottom + window.scrollY + 6) + 'px';
    if (kanan) t.style.right = Math.max(8, document.documentElement.clientWidth - r.right) + 'px'; else t.style.left = r.left + 'px';
    var h = t.offsetHeight, w = t.offsetWidth, lebar = document.documentElement.clientWidth;      // 1.5.0: buka ke atas bila tombol dekat tepi bawah (mis. kaki modal di HP)
    if (r.bottom + h + 12 > window.innerHeight && r.top - h - 6 > 8) t.style.top = (r.top + window.scrollY - h - 6) + 'px';
    if (!kanan && r.left + w > lebar - 8) t.style.left = Math.max(8, lebar - w - 8) + 'px';
    requestAnimationFrame(function () { t.classList.add('buka'); });
    Tarik.aktif = t;
    setTimeout(function () { document.addEventListener('click', Tarik._luar, true); }, 0);
    return t;
  },
  _luar: function (e) { if (Tarik.aktif && (!Tarik.aktif.contains(e.target) || e.target.closest('a,button'))) Tarik.tutup(); },
  tutup: function () {
    if (!Tarik.aktif) return; var t = Tarik.aktif; Tarik.aktif = null;
    document.removeEventListener('click', Tarik._luar, true);
    t.classList.remove('buka'); setTimeout(function () { t.remove(); }, 160);
  }
};

/* ---------- Form: kumpulkan nilai & tampilkan galat per medan ---------- */
var Form = {
  nilai: function (form) {
    var o = {};
    $$('[name]', form).forEach(function (i) { o[i.name] = i.type === 'checkbox' ? i.checked : i.value; });
    return o;
  },
  galat: function (form, fields) {
    $$('.medan.galat', form).forEach(function (m) { m.classList.remove('galat'); });
    Object.keys(fields || {}).forEach(function (k) {
      var i = form.querySelector('[name="' + k + '"]'); if (!i) return;
      var m = i.closest('.medan'); if (!m) return;
      m.classList.add('galat');
      var g = m.querySelector('.galat-medan'); if (!g) { g = el('<div class="galat-medan"></div>'); m.appendChild(g); }
      g.textContent = fields[k];
    });
    var pertama = form.querySelector('.medan.galat [name]'); if (pertama) pertama.focus();
  },
  sibuk: function (btn, on, teks) {
    if (!btn) return;
    if (on) { btn.dataset.asli = btn.innerHTML; btn.disabled = true; btn.innerHTML = ik('loader-circle', 'putar') + (teks || 'Menyimpan…'); }
    else { btn.disabled = false; if (btn.dataset.asli) btn.innerHTML = btn.dataset.asli; }
  }
};

/* ---------- Gambar: kompres di peramban sebelum diunggah (hemat kuota & cepat) ---------- */
var Gambar = {
  baca: function (file) {
    return new Promise(function (ok, gagal) {
      if (!file) return gagal(new Error('Tidak ada berkas.'));
      if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return gagal(new Error('Pilih gambar PNG, JPG, WEBP, atau SVG.'));
      if (file.size > 20 * 1024 * 1024) return gagal(new Error('Ukuran gambar maksimal 20 MB.'));   // diperkecil di peramban sebelum diunggah
      var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { gagal(new Error('Gagal membaca berkas.')); }; fr.readAsDataURL(file);
    });
  },
  muat: function (src) { return new Promise(function (ok, gagal) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { gagal(new Error('Gambar tidak dapat dibuka.')); }; i.src = src; }); },
  // maks: sisi terpanjang (px). persegi: potong tengah menjadi persegi. latar: warna latar (untuk ikon maskable)
  kompres: function (src, o) {
    o = o || {};
    return Gambar.muat(src).then(function (img) {
      var w = img.naturalWidth || 512, h = img.naturalHeight || 512, s = o.maks || 512;
      var c = document.createElement('canvas'), x = c.getContext('2d');
      if (o.persegi) {
        c.width = c.height = s;
        if (o.latar) { x.fillStyle = o.latar; x.fillRect(0, 0, s, s); }
        var isi = s * (o.isi || 1), sk = Math.min(isi / w, isi / h), dw = w * sk, dh = h * sk;
        x.drawImage(img, (s - dw) / 2, (s - dh) / 2, dw, dh);
      } else {
        var k = Math.min(1, s / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k);
        x.drawImage(img, 0, 0, c.width, c.height);
      }
      return c.toDataURL(o.tipe || 'image/png', o.kualitas || 0.86);
    });
  },
  unduh: function (dataUrl, nama) { var a = document.createElement('a'); a.href = dataUrl; a.download = nama; document.body.appendChild(a); a.click(); a.remove(); }
};

/* ---------- Muat skrip halaman sesuai kebutuhan (code-splitting tanpa build) ---------- */
var Skrip = {
  _p: {},
  muat: function (src, o) {
    if (Skrip._p[src]) return Skrip._p[src];
    Skrip._p[src] = new Promise(function (ok, gagal) {
      var s = document.createElement('script');
      if (o && o.urut) s.async = false;          // v1.5.2: diunduh paralel, dijalankan berurutan
      s.src = /^https?:/.test(src) ? src : src + (src.indexOf('?') > -1 ? '' : '?v=' + (window.APP_VERSI || '1'));
      s.onload = function () { ok(); }; s.onerror = function () { delete Skrip._p[src]; gagal(new Error('Gagal memuat ' + src + '. Periksa koneksi.')); };
      document.head.appendChild(s);
    });
    return Skrip._p[src];
  }
};

/* ---------- Gerak halus (v1.7.0: hanya opacity/transform singkat, dikerjakan GPU) ---------- */
var Gerak = {
  kurang: function () { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); },
  /* Ganti seluruh layar (login ↔ aplikasi) secara SINKRON, lalu layar baru muncul memudar */
  ganti: function (fn) {
    fn();
    if (Gerak.kurang() || Splash.ada()) return;
    var a = document.body.firstElementChild && document.body.querySelector('.masuk, #app');
    if (a) { a.classList.remove('layar-muncul'); void a.offsetWidth; a.classList.add('layar-muncul'); }
  },
  /* Bagian kecil berganti isi (mis. panel tab login) */
  muncul: function (el) {
    if (!el || Gerak.kurang()) return;
    el.classList.remove('isi-muncul'); void el.offsetWidth; el.classList.add('isi-muncul');
  }
};

/* ---------- Splash screen (v1.5.1): tampil saat aplikasi dibuka, hilang memudar saat layar pertama siap ---------- */
var Splash = {
  MIN: 450,
  ada: function () { var s = document.getElementById('splash'); return !!s && !s.classList.contains('hilang'); },
  tutup: function () {
    var s = document.getElementById('splash');
    if (!s) return;
    if (s.dataset.tutup) return; s.dataset.tutup = '1';
    var sisa = Math.max(0, Splash.MIN - (performance.now() - (window.__splash0 || 0)));
    setTimeout(function () {
      s.classList.add('hilang');
      setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, Gerak.kurang() ? 0 : 300);
    }, sisa);
  }
};

/* Foto produk contoh (v1.7.0): data contoh yang sudah terpasang menunjuk gambar kartun lama (img/produk/pNNN.svg) →
 * ditampilkan sebagai foto realistis dengan nama yang sama. Foto yang diunggah pengguna (Drive/data URL) tidak disentuh. */
function fotoProduk(u) { return String(u || '').replace(/^(\.\/)?img\/produk\/(p\d{3})\.svg$/, 'img/produk/$2.webp'); }
