/* =====================================================================
 * ALAMIN POS — Layar masuk (desain Stitch V.0.3) + sapaan sesudah masuk · v1.8.0
 * SATU layar untuk semua peran: username + kode PIN, atau akun Google. Peran, menu, dan hak akses
 * ditentukan server dari akunnya — layar ini tidak bertanya dan tidak menyimpan "Admin/Kasir".
 * Keadaan tiap kolom: biasa · fokus (cincin oranye) · salah (garis merah + pesan) · memeriksa (tombol berputar).
 * ===================================================================== */
var Login = {
  cfg: null,
  LATAR: { lebar: 'img/latar-masuk-lebar.webp', tegak: 'img/latar-masuk-tegak.webp' },
  logo: function (b) { return /(^|\/)img\/logo\.png$/.test(b.logo || '') || !b.logo ? 'img/logo-masuk.webp' : b.logo; },
  tampil: function () {
    var b = Tema.b || Tema.BAWAAN, un = ''; try { un = localStorage.getItem('alamin_un') || localStorage.getItem('alamin_un_admin') || ''; } catch (e) { }
    Gerak.ganti(function () {
      document.body.innerHTML =
        '<div class="masuk"><div class="masuk-latar" id="latarMasuk" aria-hidden="true"></div><div class="masuk-redup" aria-hidden="true"></div>' +
        '<main class="masuk-kartu"><header class="masuk-kepala"><img class="masuk-logo" id="logoMasuk" src="' + esc(Login.logo(b)) + '" alt="Logo ' + esc(b.namaApp) + '">' +
        '<h1>Selamat Datang</h1><p><span class="nama-app">' + esc(b.namaApp) + '</span> • Sistem Manajemen Apotek Terpadu</p></header>' +
        '<div id="demoBox"></div>' +
        '<form id="formPin" autocomplete="on" novalidate>' +
        '<div class="masuk-medan"><label for="unKasir">Username</label><div class="masuk-input">' + ik('user', 's') +
        '<input id="unKasir" name="username" placeholder="Masukkan username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="pesanLogin" value="' + esc(un) + '" required></div></div>' +
        '<div class="masuk-medan"><label for="pinKasir">Kode PIN</label><div class="masuk-input">' + ik('lock', 's') +
        '<input id="pinKasir" name="pin" type="password" inputmode="numeric" maxlength="6" pattern="\\d{6}" autocomplete="off" placeholder="••••••" aria-describedby="pesanLogin" required>' +
        '<button type="button" class="masuk-mata" id="mataPin" aria-label="Tampilkan PIN" aria-pressed="false">' + ik('eye', 's') + '</button></div></div>' +
        '<p class="masuk-pesan" id="pesanLogin" role="alert"></p>' +
        '<button class="masuk-btn" type="submit" id="btnPin"><span>Masuk ke Aplikasi</span>' + ik('arrow-right', 's') + '</button></form>' +
        '<div class="masuk-atau"><span>atau</span></div><div class="gsi-wadah" id="gsi"></div></main>' +
        '<div class="masuk-kaki" id="kakiLogin"><button type="button" class="masuk-tautan" id="btnDarurat">' + ik('circle-help', 's') + 'Lupa PIN?</button>' +
        (App.bisaPasang() ? '<button type="button" class="masuk-tautan" id="btnPasang">' + ik('download', 's') + 'Pasang aplikasi</button>' : '') + '</div></div>';
    });
    Login.latar(b); Login.pasang(); Login.tombolGoogle($('#gsi'));
    Splash.tutup(); API.hangatkan('login');
    Q('auth.config', {}, { ttl: 60000 }).then(function (c) {
      if (!$('#formPin')) return;
      Login.cfg = c; Tema.terapkan(c.branding, true); Login.latar(Tema.b);
      var g = $('#logoMasuk'), s = Login.logo(Tema.b); if (g && g.getAttribute('src') !== s) g.src = s;
      if (c.mode === 'demo') Login.kotakDemo(c);
      Login.tombolGoogle($('#gsi'));
    }).catch(function (er) { Login.pesan(er.message); });
  },
  /* Foto latar: tampilkan versi kecil (data URL, seketika) lalu ganti ke versi penuh saat sudah termuat */
  latar: function (b) {
    var el = $('#latarMasuk'); if (!el) return;
    var lebar = window.matchMedia('(min-width: 768px) and (min-aspect-ratio: 4/5)').matches, kustom = lebar ? b.latarLebar : b.latarTegak;
    var penuh = kustom || Login.LATAR[lebar ? 'lebar' : 'tegak'], kecil = lebar ? b.latarLebarKecil : b.latarTegakKecil;
    if (el.dataset.src === penuh) return;
    el.dataset.src = penuh; el.classList.toggle('kustom', !!kustom);               // latar bawaan sudah diburamkan di berkasnya; foto unggahan diburamkan peramban
    var img = new Image(), pasang = function (u) { el.style.backgroundImage = 'url("' + u + '")'; el.classList.add('siap'); };
    img.onload = function () { if (el.dataset.src === penuh) pasang(penuh); };
    img.onerror = function () { if (el.dataset.src === penuh) pasang(kecil || Login.LATAR[lebar ? 'lebar' : 'tegak']); };
    img.src = penuh;
    if (img.complete && img.naturalWidth) { el.classList.add('langsung'); pasang(penuh); }     // sudah dimuat lebih dulu oleh splash: tampil seketika
    else if (kustom && kecil) pasang(kecil);
  },
  pesan: function (t, kolom) {
    var p = $('#pesanLogin'); if (p) p.textContent = t || '';
    ['#unKasir', '#pinKasir'].forEach(function (k) {
      var i = $(k), salah = !!t && !!kolom && kolom.indexOf(k) > -1; if (!i) return;
      i.setAttribute('aria-invalid', salah ? 'true' : 'false'); var w = i.closest('.masuk-input'); w.classList.toggle('salah', salah);
      if (salah) { w.classList.remove('goyang'); void w.offsetWidth; w.classList.add('goyang'); }
    });
  },
  sibuk: function (on, teks) {
    var btn = $('#btnPin'); if (!btn) return; Form.sibuk(btn, on, teks || 'Memeriksa…');
    $('.masuk-kartu').classList.toggle('sibuk', on); ['#unKasir', '#pinKasir', '#mataPin'].forEach(function (k) { var i = $(k); if (i) i.disabled = on; });
  },
  pasang: function () {
    var un = $('#unKasir'), pin = $('#pinKasir'), mata = $('#mataPin');
    $('#btnDarurat').onclick = Login.bantuan; var bp = $('#btnPasang'); if (bp) bp.onclick = App.pasang;
    mata.onclick = function () {
      var lihat = pin.type === 'password'; pin.type = lihat ? 'text' : 'password';
      mata.innerHTML = ik(lihat ? 'eye-off' : 'eye', 's'); mata.setAttribute('aria-pressed', lihat ? 'true' : 'false'); mata.setAttribute('aria-label', lihat ? 'Sembunyikan PIN' : 'Tampilkan PIN'); pin.focus();
    };
    un.addEventListener('input', function () { Login.pesan(''); });
    un.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !pin.value) { e.preventDefault(); pin.focus(); } });
    pin.addEventListener('input', function () {
      var v = pin.value.replace(/\D/g, '').slice(0, 6); if (v !== pin.value) pin.value = v; Login.pesan('');
      if (v.length === 6 && un.value.trim()) Login.kirim();                         // PIN lengkap: langsung diperiksa
    });
    $('#formPin').addEventListener('submit', function (e) { e.preventDefault(); Login.kirim(); });
    if (!('ontouchstart' in window) && window.top === window) (un.value ? pin : un).focus();     // di HP keyboard tidak dibuka paksa
  },
  kirim: function () {
    var un = $('#unKasir'), pin = $('#pinKasir'), u = un.value.trim(); if ($('#btnPin').disabled) return;
    if (!u) { Login.pesan('Isi username dulu.', ['#unKasir']); un.focus(); return; }
    if (!/^\d{6}$/.test(pin.value)) { Login.pesan('Kode PIN harus 6 angka.', ['#pinKasir']); pin.focus(); return; }
    var isi = { username: u, pin: pin.value }; Login.pesan(''); Login.sibuk(true);
    Sesi.masuk('auth.pin', isi).then(function (b) { try { localStorage.setItem('alamin_un', u); localStorage.removeItem('alamin_un_admin'); localStorage.removeItem('alamin_tab_login'); } catch (er) { } App.setelahMasuk(b); })
      .catch(function (er) { if (!$('#formPin')) return; Login.sibuk(false); pin.value = ''; if (er.code === 'PERANGKAT_PENUH') { Login.penuh(er, 'auth.pin', isi); return; } Login.pesan(er.message, er.code === 'JARINGAN' ? null : ['#unKasir', '#pinKasir']); pin.focus(); });
  },
  tombolGoogle: function (wadah) {
    if (!wadah) return;
    var c = Login.cfg;
    var mati = function (ket) {
      wadah.innerHTML = '<button type="button" class="btn-google" disabled>' + Login.logoG() + '<span>Masuk dengan Google</span></button>'; wadah.title = ket || '';
      $$('[data-ket-g]').forEach(function (x) { x.remove(); }); if (ket) wadah.insertAdjacentHTML('afterend', '<p class="masuk-ket" data-ket-g>' + ket + '</p>');
    };
    if (!c) { mati(); return; }
    if (c.mode === 'demo') { mati('Mode demo: pakai akun contoh di atas.'); return; }
    if (!c.googleClientId) { mati('Login Google belum diaktifkan. Masuk dengan username + PIN.'); return; }
    Skrip.muat('https://accounts.google.com/gsi/client').then(function () {
      if (!wadah.isConnected) return;
      google.accounts.id.initialize({ client_id: c.googleClientId, callback: function (r) { Login.google(r.credential); }, auto_select: false, itp_support: true, use_fedcm_for_prompt: true });
      wadah.innerHTML = ''; wadah.classList.add('asli');
      google.accounts.id.renderButton(wadah, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'signin_with', logo_alignment: 'center', width: Math.min(400, Math.round(wadah.offsetWidth) || 320), locale: 'id' });
    }).catch(function () { mati('Tombol Google tidak bisa dimuat (offline?). Tetap bisa masuk dengan username + PIN.'); });
  },
  logoG: function () {
    return '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>' +
      '<path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>' +
      '<path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>' +
      '<path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>';
  },
  google: function (credential) {
    Login.pesan(''); Login.sibuk(true, 'Memeriksa akun Google…');
    Sesi.masuk('auth.google', { credential: credential }).then(App.setelahMasuk).catch(function (er) { Login.sibuk(false); if (er.code === 'PERANGKAT_PENUH') Login.penuh(er, 'auth.google', { credential: credential }); else Login.pesan(er.message); });
  },
  /* v1.10.0: batas perangkat akun sudah penuh → pilih perangkat yang dikeluarkan, atau batal */
  penuh: function (er, aksi, isi) {
    var L = (er.fields && er.fields.perangkat) || [], batas = (er.fields && er.fields.batas) || 1;
    Modal.buka({
      judul: 'Akun sedang dipakai', tengah: true, kelas: 'modal-prk',
      isi: '<p class="redup kecil" style="margin-bottom:12px">Akun ini hanya boleh masuk di <b>' + batas + ' perangkat</b>. ' + (L.length > 1 ? 'Pilih perangkat yang dikeluarkan:' : 'Untuk masuk di sini, perangkat berikut akan dikeluarkan:') + '</p><div class="prk-daftar">' +
        L.map(function (x, i) { return '<label class="prk-i"><input type="radio" name="prk" value="' + esc(x.id) + '"' + (i === L.length - 1 ? ' checked' : '') + (L.length > 1 ? '' : ' hidden') + '>' + ik(/HP|iPhone/.test(x.nama) ? 'smartphone' : 'monitor') + '<span><b>' + esc(x.nama) + '</b><small>Masuk ' + esc(Fmt.tglJam(x.masuk)) + '</small></span></label>'; }).join('') + '</div>' +
        '<p class="mini redup" style="margin-top:12px">Data di perangkat itu yang belum terkirim tetap tersimpan di sana.</p>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="prkOk">' + ik('log-in', 's') + 'Keluarkan & masuk di sini</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#prkOk').onclick = function () {
          var btn = this, r = lp.querySelector('[name=prk]:checked'); Form.sibuk(btn, true, 'Memproses…');
          Sesi.masuk(aksi, Object.assign({}, isi, { keluarkan: [r ? r.value : ''] })).then(function (b) { m.tutup(); if (isi.username) try { localStorage.setItem('alamin_un', isi.username); } catch (e) { } App.setelahMasuk(b); })
            .catch(function (e2) { m.tutup(); Login.pesan(e2.message); });
        };
      }
    });
  },
  /* Lupa PIN: kasir diarahkan ke Owner; akses darurat Owner tetap tersedia tapi tidak menonjol */
  bantuan: function () {
    Modal.buka({
      judul: 'Lupa PIN?', tengah: true,
      isi: '<p class="redup kecil" style="margin-bottom:14px">Minta Owner mengatur ulang PIN Anda di <b>Pengaturan › Pengguna › Atur PIN</b>. Akun dengan email Google terdaftar juga bisa memakai tombol <b>Masuk dengan Google</b>.</p>' +
        '<details class="masuk-darurat"><summary class="btn">' + ik('key-round', 's') + 'Akses darurat pemilik apotek</summary>' +
        '<p class="redup mini" style="margin:12px 0">Username & sandi darurat tercatat di Log saat <code class="kode">setupAplikasi()</code> dijalankan.' + (API.demo() ? ' <b>Mode demo:</b> darurat / demo1234' : '') + '</p>' +
        '<form id="formDarurat"><div class="medan"><label>Username</label><input class="input" name="username" autocomplete="off" required></div>' +
        '<div class="medan"><label>Sandi darurat</label><input class="input" name="sandi" type="password" autocomplete="off" required></div>' +
        '<button class="btn utama penuh" type="submit">' + ik('log-in', 's') + 'Masuk</button></form></details>',
      saatBuka: function (lp, m) {
        lp.querySelector('#formDarurat').addEventListener('submit', function (e) {
          e.preventDefault(); var f = Form.nilai(e.target), btn = e.target.querySelector('button[type=submit]');
          Form.sibuk(btn, true, 'Memeriksa…');
          Sesi.masuk('auth.darurat', f).then(function (b) { m.tutup(); App.setelahMasuk(b); }).catch(function (er) { Form.sibuk(btn, false); Toast.galat(er.message); });
        });
      }
    });
  },
  kotakDemo: function (c) {
    var akun = (c.akunDemo || []).filter(function (u) { return u.peran === 'owner' || u.username; }).slice(0, 4), kotak = $('#demoBox'); if (!kotak || kotak.innerHTML) return;
    kotak.innerHTML = '<div class="kotak-demo"><b>' + ik('info', 's') + ' Mode demo</b><div class="mini" style="margin-top:2px;opacity:.9">Ketuk akun contoh. PIN semua akun: <b>123456</b></div>' +
      '<div class="akun-demo">' + akun.map(function (u) {
        return '<button type="button" data-demo="' + esc(u.id) + '" title="Username ' + esc(u.username || '') + '">' + avatarHtml({ foto: u.foto, inisial: CC.inisial(u.nama) }, 'kecil') + '<span class="nm-demo">' + esc(Sapaan.panggilan(u.nama)) + ' · ' + (u.peran === 'owner' ? 'Owner' : 'Kasir') + '</span>' + '</button>';
      }).join('') + '</div></div>';
    kotak.addEventListener('click', function (e) {
      var b = e.target.closest('[data-demo]'); if (!b) return;
      b.disabled = true;
      Sesi.masuk('auth.demo', { id: b.dataset.demo }).then(App.setelahMasuk).catch(function (er) { b.disabled = false; Login.pesan(er.message); });
    });
  }
};

/* ---------- Sapaan sesudah masuk (desain V.0.3) ----------
 * Muncul HANYA sesudah berhasil masuk, bukan setiap aplikasi dibuka. Aplikasi disiapkan di belakangnya, jadi waktu tunggu
 * dan sapaan berjalan bersamaan. Ketuk layar atau tekan tombol apa pun untuk melewatinya. Jam mengikuti perangkat. */
var Sapaan = {
  LAMA: 4000, KUNCI: 1200, KALIMAT: 'Siap melayani hari ini dengan sepenuh hati.',
  waktu: function (jam) { return Sapa.waktu(jam); },
  panggilan: function (nama) { return Sapa.panggilan(nama); },
  teks: function (me, jam) { return ('Halo, selamat ' + Sapaan.waktu(jam) + ' ' + (me.panggilan || Sapaan.panggilan(me.nama))).trim(); },
  tampil: function (me, siapkan) {
    var asal = $('#logoMasuk'), a = asal && asal.getBoundingClientRect(), src = asal ? asal.getAttribute('src') : Login.logo(Tema.b || {}), t0 = performance.now(), selesai = false;
    if (document.activeElement) document.activeElement.blur();                      // tutup keyboard di HP
    var s = el('<div class="sapaan" role="status"><div class="sapaan-tirai"></div><div class="sapaan-foto"><i class="sapaan-cincin"></i><span class="sapaan-bingkai"><img alt=""><i class="sapaan-kilau"></i></span></div>' +
      '<div class="sapaan-teks"><p class="sapaan-judul">' + Sapaan.teks(me).split(' ').map(function (k, i) { return '<span style="animation-delay:' + (.4 + i * .14).toFixed(2) + 's">' + esc(k) + '</span>'; }).join(' ') + '</p><p class="sapaan-kalimat">' + esc(Sapaan.KALIMAT) + '</p></div></div>');
    var g = s.querySelector('img'), logo = function () { g.onerror = null; g.className = 'logo'; g.src = src; };
    g.onerror = logo; if (me.foto) g.src = me.foto; else logo();
    document.documentElement.appendChild(s);                                        // di luar <body> agar tidak hilang saat aplikasi dipasang
    var f = s.querySelector('.sapaan-foto'), r = f.getBoundingClientRect();
    if (a && a.width) { f.style.setProperty('--dx', Math.round(a.left + a.width / 2 - r.left - f.offsetWidth / 2) + 'px'); f.style.setProperty('--dy', Math.round(a.top + a.height / 2 - f.offsetTop - f.offsetHeight / 2) + 'px'); f.style.setProperty('--ds', (a.width / f.offsetWidth).toFixed(3)); }
    var tutup = function () {
      if (selesai || !disiapkan) { mau = true; return; } selesai = true;
      document.removeEventListener('keydown', lewati, true); s.classList.add('keluar'); setTimeout(function () { s.remove(); }, 320);
    }, mau = false, disiapkan = false, lewati = function () { if (performance.now() - t0 > Sapaan.KUNCI) tutup(); };          // Enter sesudah mengetik PIN tidak langsung melewatinya
    s.addEventListener('pointerdown', lewati); document.addEventListener('keydown', lewati, true);
    setTimeout(function () { siapkan(); disiapkan = true; if (mau) tutup(); else setTimeout(tutup, Math.max(0, Sapaan.LAMA - (performance.now() - t0))); }, 260);      // tirai sudah menutup layar masuk
  }
};
