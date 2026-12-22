/* =====================================================================
 * ALAMIN POS — Layar masuk (desain Stitch v1.5.1)
 * Foto interior apotek (bisa diganti di Pengaturan › Tampilan & Logo) + kartu kaca di tengah.
 * v1.5.3: KEDUA tab memakai username + kode PIN 6 digit (kolom bermata, keyboard angka di HP),
 * dengan pilihan "Masuk dengan Google". Tab ADMIN juga punya tautan kecil "Akses darurat Owner".
 * Tab dikirim ke server (`tab`): akun Admin hanya bisa masuk lewat tab ADMIN, Kasir lewat tab KASIR.
 * ===================================================================== */
var Login = {
  cfg: null, tab: 'kasir',
  LATAR: { lebar: 'img/latar-apotek-lebar.webp', tegak: 'img/latar-apotek-tegak.webp' },
  tampil: function () {
    var b = Tema.b || Tema.BAWAAN;
    try { Login.tab = localStorage.getItem('alamin_tab_login') || 'kasir'; } catch (e) { }
    if (Login.tab !== 'owner' && Login.tab !== 'kasir') Login.tab = 'kasir';
    Gerak.ganti(function () {
      document.body.innerHTML =
        '<div class="progres" id="progres"></div><div class="masuk">' +
        '<div class="masuk-latar" id="latarMasuk" aria-hidden="true"></div><div class="masuk-redup" aria-hidden="true"></div>' +
        '<main class="masuk-kartu">' +
        '<header class="masuk-kepala"><div class="masuk-logo"><img class="logo-app" src="' + esc(b.logo) + '" alt="Logo ' + esc(b.namaApp) + '"></div>' +
        '<h1 class="nama-app">' + esc(b.namaApp) + '</h1>' +
        '<div class="masuk-pil"><i></i><span id="pilAkses">Akses Kasir (POS)</span></div></header>' +
        '<section class="masuk-isi">' +
        '<div id="demoBox"></div>' +
        '<div class="masuk-medan"><label id="lblAkses">Pilih Akses</label><div class="masuk-seg" id="tabLogin" role="tablist" aria-labelledby="lblAkses">' +
        '<button type="button" role="tab" data-tab="owner">ADMIN</button><button type="button" role="tab" data-tab="kasir">KASIR</button></div></div>' +
        '<div id="panelLogin"></div>' +
        '<p class="masuk-pesan" id="pesanLogin" role="alert"></p>' +
        '</section></main>' +
        '<div class="masuk-kaki" id="kakiLogin"></div></div>';
    });
    Login.latar(b);
    $('#tabLogin').addEventListener('click', function (e) { var t = e.target.closest('[data-tab]'); if (t) Login.pilihTab(t.dataset.tab); });
    Login.pilihTab(Login.tab);
    Splash.tutup();
    API.hangatkan('login');
    if (App.bisaPasang()) { $('#kakiLogin').innerHTML = '<button class="masuk-tautan" id="btnPasang">' + ik('download', 's') + 'Pasang aplikasi</button>'; $('#btnPasang').onclick = App.pasang; }
    Q('auth.config', {}, { ttl: 60000 }).then(function (c) {
      Login.cfg = c; Tema.terapkan(c.branding, true); Login.latar(Tema.b);
      if (c.mode === 'demo') Login.kotakDemo(c);
      Login.pilihTab(Login.tab, true);
    }).catch(function (er) { Login.pesan(er.message, true); });
  },
  /* Foto latar: tampilkan versi kecil (data URL, seketika) lalu ganti ke versi penuh saat sudah termuat */
  latar: function (b) {
    var el = $('#latarMasuk'); if (!el) return;
    var lebar = window.matchMedia('(min-width: 768px) and (min-aspect-ratio: 4/5)').matches;
    var penuh = (lebar ? b.latarLebar : b.latarTegak) || Login.LATAR[lebar ? 'lebar' : 'tegak'];
    var kecil = lebar ? b.latarLebarKecil : b.latarTegakKecil;
    if (el.dataset.src === penuh) return;
    el.dataset.src = penuh;
    var img = new Image(), pasang = function (u) { el.style.backgroundImage = 'url("' + u + '")'; el.classList.add('siap'); };
    img.onload = function () { if (el.dataset.src === penuh) pasang(penuh); };
    img.onerror = function () { if (el.dataset.src === penuh) pasang(kecil || Login.LATAR[lebar ? 'lebar' : 'tegak']); };
    img.src = penuh;
    if (img.complete && img.naturalWidth) { el.classList.add('langsung'); pasang(penuh); }     // sudah dimuat lebih dulu oleh splash: tampil seketika
    else if (kecil) pasang(kecil);
  },
  pesan: function (t, galat) { var p = $('#pesanLogin'); if (p) { p.textContent = t || ''; p.classList.toggle('galat', !!galat); } },
  /* Galat masuk. Tab salah → pesan + tombol tab yang benar berdenyut agar mudah dipindah. */
  gagal: function (er) {
    Login.pesan(er.message, true);
    if (er.code !== 'TAB_SALAH') return;
    var b = $('#tabLogin [data-tab="' + (er.fields && er.fields.tab === 'owner' ? 'owner' : 'kasir') + '"]');
    if (b) { b.classList.remove('denyut'); void b.offsetWidth; b.classList.add('denyut'); }
  },
  pilihTab: function (tab, diam) {
    var ganti = Login.tab !== tab || !$('#panelLogin').innerHTML;
    Login.tab = tab; try { localStorage.setItem('alamin_tab_login', tab); } catch (e) { }
    $$('#tabLogin [data-tab]').forEach(function (b) { var a = b.dataset.tab === tab; b.classList.toggle('aktif', a); b.setAttribute('aria-selected', a ? 'true' : 'false'); });
    $('#pilAkses').textContent = tab === 'owner' ? 'Akses Admin (Owner / Apoteker)' : 'Akses Kasir (POS)';
    if (!diam) Login.pesan('');
    var p = $('#panelLogin'), pesan = $('#pesanLogin');
    if (diam && !ganti) {            // konfigurasi baru tiba: cukup perbarui tombol Google, jangan hapus isian kasir
      Login.tombolGoogle($('#gsi')); return;
    }
    p.parentNode.insertBefore(pesan, p.nextSibling);          // amankan kotak pesan sebelum isi panel diganti
    var admin = tab === 'owner', kunciUn = admin ? 'alamin_un_admin' : 'alamin_un';
    p.innerHTML = '<form id="formPin" autocomplete="off" novalidate>' +
      '<div class="masuk-medan"><label for="unKasir">Username</label><div class="masuk-input">' + ik('user', 's') +
      '<input id="unKasir" name="username" placeholder="Masukkan Username" autocapitalize="none" autocorrect="off" spellcheck="false" required></div></div>' +
      '<div class="masuk-medan"><label for="pinKasir">Kode PIN</label><div class="masuk-input">' + ik('lock', 's') +
      '<input id="pinKasir" name="pin" type="password" inputmode="numeric" maxlength="6" pattern="\\d{6}" autocomplete="off" placeholder="Masukkan 6 Digit Kode PIN" required>' +
      '<button type="button" class="masuk-mata" id="mataPin" aria-label="Tampilkan PIN" aria-pressed="false">' + ik('eye-off', 's') + '</button></div></div>' +
      '<button class="masuk-btn" type="submit" id="btnPin"><span>' + (admin ? 'Masuk sebagai Admin' : 'Buka Layar Kasir') + '</span>' + ik('arrow-right', 's') + '</button></form>' +
      '<div class="masuk-atau"><span>atau</span></div><div class="gsi-wadah" id="gsi"></div>' +
      (admin ? '<div class="masuk-darurat"><button type="button" class="masuk-tautan" id="btnDarurat">' + ik('key-round', 's') + 'Akses darurat Owner</button></div>' : '');
    $('#formPin').insertBefore(pesan, $('#btnPin'));         // pesan salah PIN tepat di atas tombol
    if (admin) $('#btnDarurat').onclick = Login.darurat;
    try { $('#unKasir').value = localStorage.getItem(kunciUn) || ''; } catch (e) { }
    var pin = $('#pinKasir'), mata = $('#mataPin'), kirim = function () { var f = $('#formPin'); if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true })); };
    mata.onclick = function () {
      var lihat = pin.type === 'password'; pin.type = lihat ? 'text' : 'password';
      mata.innerHTML = ik(lihat ? 'eye' : 'eye-off', 's'); mata.setAttribute('aria-pressed', lihat ? 'true' : 'false'); mata.setAttribute('aria-label', lihat ? 'Sembunyikan PIN' : 'Tampilkan PIN');
      pin.focus();
    };
    pin.addEventListener('input', function () { var v = pin.value.replace(/\D/g, '').slice(0, 6); if (v !== pin.value) pin.value = v; Login.pesan(''); if (v.length === 6 && $('#unKasir').value.trim()) kirim(); });
    $('#formPin').addEventListener('submit', function (e) {
      e.preventDefault();
      var un = $('#unKasir').value.trim(), btn = $('#btnPin');
      if (btn.disabled) return;
      if (!un) { Login.pesan('Isi username dulu.', true); $('#unKasir').focus(); return; }
      if (!/^\d{6}$/.test(pin.value)) { Login.pesan('Kode PIN harus 6 angka.', true); pin.focus(); return; }
      Form.sibuk(btn, true, 'Memeriksa…');
      Sesi.masuk('auth.pin', { username: un, pin: pin.value, tab: tab }).then(function (b) {
        try { localStorage.setItem(kunciUn, un); } catch (er) { }       // diingat hanya bila berhasil masuk di tab ini
        App.setelahMasuk(b);
      }).catch(function (er) {
        Form.sibuk(btn, false); pin.value = ''; Login.gagal(er);
        var kotak = pin.closest('.masuk-input'); kotak.classList.remove('goyang'); void kotak.offsetWidth; kotak.classList.add('goyang'); pin.focus();
      });
    });
    if (!('ontouchstart' in window) && window.top === window) { if (!$('#unKasir').value) $('#unKasir').focus(); else pin.focus(); }   // di dalam bingkai (pratinjau) fokus otomatis diblokir peramban
    Login.tombolGoogle($('#gsi'));
    if (ganti && !diam) Gerak.muncul(p);
  },
  tombolGoogle: function (wadah) {
    if (!wadah) return;
    var c = Login.cfg;
    var mati = function (ket) {
      wadah.innerHTML = '<button type="button" class="btn-google" disabled>' + Login.logoG() + 'Masuk dengan Google</button>';
      if (ket) wadah.insertAdjacentHTML('afterend', '<p class="masuk-ket" data-ket-g>' + ket + '</p>');
    };
    $$('[data-ket-g]').forEach(function (x) { x.remove(); });
    if (!c) { mati(); return; }
    if (c.mode === 'demo') { mati('Mode demo: pakai akun contoh di atas.'); return; }
    if (!c.googleClientId) { mati('Login Google belum diaktifkan. Masuk dengan username + PIN di atas.'); return; }
    wadah.innerHTML = '<div class="kerangka" style="width:100%;height:44px;border-radius:999px"></div>';
    Skrip.muat('https://accounts.google.com/gsi/client').then(function () {
      google.accounts.id.initialize({ client_id: c.googleClientId, callback: function (r) { Login.google(r.credential); }, auto_select: false, itp_support: true, use_fedcm_for_prompt: true });
      wadah.innerHTML = '';
      google.accounts.id.renderButton(wadah, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', logo_alignment: 'center', width: Math.min(400, wadah.offsetWidth || 320), locale: 'id' });
    }).catch(function () { mati('Tombol Google tidak bisa dimuat (offline?). Tetap bisa masuk dengan username + PIN.'); });
  },
  logoG: function () {
    return '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>' +
      '<path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>' +
      '<path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>' +
      '<path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>';
  },
  google: function (credential) {
    Login.pesan('Memeriksa akun Google…');
    Sesi.masuk('auth.google', { credential: credential, tab: Login.tab }).then(App.setelahMasuk).catch(Login.gagal);
  },
  darurat: function () {
    Modal.buka({
      judul: 'Akses darurat Owner',
      isi: '<p class="redup kecil" style="margin-bottom:14px">Dipakai bila PIN Admin lupa atau belum diatur, dan login Google belum aktif. Username & sandi darurat tercatat di Log saat <code class="kode">setupAplikasi()</code> dijalankan.' +
        (API.demo() ? ' <b>Mode demo:</b> darurat / demo1234' : '') + '</p>' +
        '<form id="formDarurat"><div class="medan"><label>Username</label><input class="input" name="username" autocomplete="username" required></div>' +
        '<div class="medan"><label>Sandi darurat</label><input class="input" name="sandi" type="password" autocomplete="current-password" required></div>' +
        '<button class="btn utama penuh" type="submit">' + ik('log-in', 's') + 'Masuk</button></form>',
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
    var akun = (c.akunDemo || []).filter(function (u) { return u.peran === 'owner' || u.username; }).slice(0, 4);
    $('#demoBox').innerHTML = '<div class="kotak-demo"><b>' + ik('info', 's') + ' Mode demo</b><div class="mini" style="margin-top:2px;opacity:.9">Ketuk akun contoh. PIN semua akun: <b>123456</b></div>' +
      '<div class="akun-demo">' + akun.map(function (u) {
        return '<button type="button" data-demo="' + esc(u.id) + '" title="' + esc((u.username ? 'Username ' + u.username + ' · ' : '') + 'tab ' + (u.peran === 'owner' ? 'ADMIN' : 'KASIR')) + '">' + avatarHtml({ foto: u.foto, inisial: CC.inisial(u.nama) }, 'kecil') + '<span class="nm-demo">' + esc(u.nama.split(',')[0].replace(/^apt\.\s*/, '').split(' ')[0]) + ' · ' + (u.peran === 'owner' ? 'Owner' : 'Kasir') + '</span>' + '</button>';
      }).join('') + '</div></div>';
    $('#demoBox').addEventListener('click', function (e) {
      var b = e.target.closest('[data-demo]'); if (!b) return;
      b.disabled = true;
      Sesi.masuk('auth.demo', { id: b.dataset.demo }).then(App.setelahMasuk).catch(function (er) { b.disabled = false; Login.pesan(er.message, true); });
    });
  }
};
