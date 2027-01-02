/* =====================================================================
 * ALAMIN POS — Halaman Pengaturan (Owner) & Profil (semua peran)
 * Tata letak mengikuti referensi pengaturan Moka: menu kiri + isi kanan.
 * ===================================================================== */
(function () {
  var MENU = [
    ['AKUN', [['profil', 'user', 'Profil Saya']]],
    ['APOTEK', [['toko', 'store', 'Toko & Identitas'], ['tampilan', 'palette', 'Tampilan & Logo'], ['pengguna', 'users', 'Pengguna & Akses'], ['sp', 'file-signature', 'Surat Pesanan']]],
    ['PENJUALAN', [['struk', 'printer', 'Struk & Printer'], ['pembayaran', 'credit-card', 'Pembayaran, Diskon & Pajak'], ['niaga', 'hand-coins', 'Harga Jual & Piutang']]],
    ['SISTEM', [['integrasi', 'key-round', 'Integrasi'], ['notifikasi', 'bell-ring', 'Notifikasi'], ['monitoring', 'gauge', 'Monitoring Sistem'], ['data', 'database', 'Data & Cadangan'], ['impor', 'upload', 'Impor dari Excel']]]
  ];
  var JUDUL = {}; MENU.forEach(function (g) { g[1].forEach(function (m) { JUDUL[m[0]] = m[2]; }); });
  var lebar = function () { return window.matchMedia('(min-width: 1024px)').matches; };

  Router.daftar('pengaturan', {
    judul: 'Pengaturan',
    muat: function () { return [['pengaturan.get', {}]]; },
    render: function (ctx) {
      var sub = ctx.sub || (lebar() ? 'toko' : '');
      if (sub && !JUDUL[sub]) sub = 'toko';
      var me = Sesi.me;
      ctx.el.innerHTML = '<div class="atur' + (sub ? ' ada-sub' : '') + '">' +
        '<nav class="kartu atur-menu"><div class="atur-profil">' + avatarHtml(me, 'besar') + '<b>' + esc(me.nama) + '</b><div class="redup mini">' + esc(me.email || me.peranLabel) + '</div></div>' +
        MENU.map(function (g) {
          return '<div class="atur-grup">' + g[0] + '</div>' + g[1].map(function (m) {
            return '<a class="atur-i' + (m[0] === sub ? ' aktif' : '') + '" href="#/pengaturan/' + m[0] + '">' + ik(m[1], 's') + esc(m[2]) + (m[3] ? '<small>Tahap ' + m[3] + '</small>' : '') + '</a>';
          }).join('');
        }).join('') + '</nav>' +
        '<section class="atur-konten" id="aturKonten"></section></div>';
      if (!sub) return;
      var w = $('#aturKonten', ctx.el);
      return Promise.resolve(BAGIAN[sub](ctx, w)).then(function () {
        if (!lebar()) w.insertAdjacentHTML('afterbegin', '<a class="btn hantu kecil kembali-atur" href="#/pengaturan">' + ik('chevron-left', 's') + 'Semua pengaturan</a>');
      });
    }
  });
  Router.daftar('profil', { judul: 'Profil Saya', render: function (ctx) { return BAGIAN.profil(ctx, ctx.el); } });

  function kepala(judul, ket, aksi) { return '<div class="kepala-hal"><div><h2>' + esc(judul) + '</h2>' + (ket ? '<p>' + ket + '</p>' : '') + '</div>' + (aksi ? '<div class="aksi">' + aksi + '</div>' : '') + '</div>'; }
  function medan(nama, label, nilai, o) {
    o = o || {};
    var input = o.area ? '<textarea class="input" name="' + nama + '" rows="' + (o.baris || 3) + '"' + (o.maks ? ' maxlength="' + o.maks + '"' : '') + '>' + esc(nilai) + '</textarea>'
      : o.pilihan ? '<select class="input" name="' + nama + '">' + o.pilihan.map(function (p) { return '<option value="' + esc(p[0]) + '"' + (String(p[0]) === String(nilai) ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join('') + '</select>'
      : '<input class="input" name="' + nama + '" value="' + esc(nilai) + '"' + (o.tipe ? ' type="' + o.tipe + '"' : '') + (o.maks ? ' maxlength="' + o.maks + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.extra || '') + '>';
    return '<div class="medan"><label>' + esc(label) + '</label>' + input + (o.bantu ? '<div class="bantu">' + o.bantu + '</div>' : '') + '<div class="galat-medan"></div></div>';
  }
  function simpanForm(form, btn, aksi, payload, sesudah, pesan) {
    Form.galat(form, {}); Form.sibuk(btn, true);
    return T(aksi, payload, { sesudah: sesudah, lengkap: true }).then(function (res) { Form.sibuk(btn, false); Toast.sukses(pesan || 'Perubahan tersimpan.'); return res; })
      .catch(function (er) { Form.sibuk(btn, false); if (er.fields) Form.galat(form, er.fields); Toast.galat(er.message); throw er; });
  }
  function segarkanBoot(res) {
    var b = res.sesudah && res.sesudah[0];
    if (b && b.ok) { Sesi.terapkanBoot(b.data); Shell.gambarMenu(); }
  }

  var BAGIAN = {};
  /* ---------- Toko ---------- */
  BAGIAN.toko = function (ctx, w) {
    return Q('pengaturan.get', {}).then(function (s) {
      if (ctx.basi()) return;
      w.innerHTML = kepala('Toko & Identitas Apotek', 'Data ini dipakai di kepala struk, laporan, dan dokumen resmi apotek.') +
        '<form class="kartu" id="fToko">' + medan('nama_apotek', 'Nama apotek', s.nama_apotek, { maks: 80 }) +
        medan('alamat', 'Alamat lengkap', s.alamat, { area: true, baris: 2, maks: 200 }) +
        '<div class="baris-2">' + medan('telepon', 'Telepon / WhatsApp apotek', s.telepon, { tipe: 'tel' }) +
        medan('zona_offset', 'Zona waktu', s.zona_offset, { pilihan: [['420', 'WIB (UTC+7)'], ['480', 'WITA (UTC+8)'], ['540', 'WIT (UTC+9)']] }) + '</div>' +
        '<div class="baris-2">' + medan('no_sia', 'Nomor SIA', s.no_sia) + medan('no_sipa', 'Nomor SIPA', s.no_sipa) + '</div>' +
        medan('apoteker', 'Apoteker penanggung jawab', s.apoteker, { bantu: 'Ditulis lengkap dengan gelar, misalnya apt. Nama Lengkap, S.Farm.' }) +
        '<div style="display:flex;justify-content:flex-end;gap:10px"><button class="btn utama" type="submit">' + ik('check', 's') + 'Simpan</button></div></form>' +
        '<div class="panduan" style="margin-top:16px">' + ik('info', 's') + ' Kewajiban isi struk dan pencatatan sebaiknya dikonfirmasi dengan apoteker penanggung jawab sesuai aturan yang berlaku.</div>';
      $('#fToko', w).addEventListener('submit', function (e) {
        e.preventDefault();
        simpanForm(e.target, e.target.querySelector('[type=submit]'), 'pengaturan.simpan', { data: Form.nilai(e.target) }, [['auth.boot', {}]], 'Data toko tersimpan.').then(segarkanBoot).catch(function () { });
      });
    });
  };

  /* ---------- Tampilan, nama aplikasi & logo ---------- */
  var WARNA = [['#F97316', 'Oranye Al Amin'], ['#EA580C', 'Oranye tua'], ['#0F9F8F', 'Teal medis'], ['#16A34A', 'Hijau'], ['#2563EB', 'Biru'], ['#7C3AED', 'Ungu'], ['#DB2777', 'Merah muda'], ['#334155', 'Abu gelap']];
  function kontras(hexA, hexB) {
    var L = function (h) { return Tema.hexKeRgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (s, v, i) { return s + v * [0.2126, 0.7152, 0.0722][i]; }, 0); };
    var a = L(hexA), b = L(hexB); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  BAGIAN.tampilan = function (ctx, w) {
    var asli = Object.assign({}, Tema.b), d = Object.assign({}, asli), logoBaru = null, logoKecil = null;
    var LATAR0 = { lebar: 'img/latar-masuk-lebar.webp', tegak: 'img/latar-masuk-tegak.webp' }, latarBaru = {}, latarKecil = {}, latarBawaan = {};   // v1.5.1
    var latarKini = function (j) { return latarBawaan[j] ? LATAR0[j] : latarBaru[j] || (j === 'lebar' ? d.latarLebar : d.latarTegak) || LATAR0[j]; };
    w.innerHTML = kepala('Tampilan, Logo & Nama Aplikasi', 'Ubah identitas aplikasi. Perubahan berlaku untuk semua pengguna setelah disimpan.') +
      '<div class="grid" style="grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start" id="gridTampil">' +
      '<form class="kartu" id="fTampil">' +
      '<div class="medan"><label>Logo aplikasi</label><div class="unggah-logo" id="zonaLogo"><img id="logoPrev" src="' + esc(d.logo) + '" alt="">' +
      '<div style="flex:1;min-width:0"><b class="kecil">Tarik gambar ke sini atau pilih berkas</b><div class="mini redup">PNG/SVG persegi, minimal 512×512 px, maks. 2 MB</div></div>' +
      '<label class="btn kecil" style="cursor:pointer">' + ik('upload', 's') + 'Pilih<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" id="fileLogo" hidden></label></div>' +
      '<button type="button" class="btn hantu kecil" id="logoBawaan" style="align-self:flex-start">' + ik('rotate-ccw', 's') + 'Pakai logo bawaan</button></div>' +
      '<div class="medan"><label>Foto latar layar masuk</label><div class="latar-pilih" id="latarPilih">' + [['lebar', 'Laptop / tablet', 'monitor', 'mendatar, mis. 1920×1080'], ['tegak', 'HP', 'smartphone', 'tegak, mis. 1080×1920']].map(function (x) {
        return '<div class="latar-kotak" data-latar="' + x[0] + '"><div class="latar-gambar ' + x[0] + '" data-prev="' + x[0] + '"></div><div class="latar-ket"><b class="kecil">' + ik(x[2], 's') + ' ' + x[1] + '</b><span class="mini redup">Foto ' + x[3] + '</span>' +
          '<div class="latar-aksi"><label class="btn kecil" style="cursor:pointer">' + ik('upload', 's') + 'Ganti<input type="file" accept="image/jpeg,image/png,image/webp" data-file="' + x[0] + '" hidden></label>' +
          '<button type="button" class="btn hantu kecil" data-bawaan="' + x[0] + '">' + ik('rotate-ccw', 's') + 'Bawaan</button></div></div></div>';
      }).join('') + '</div><div class="bantu">Foto dipotong otomatis mengikuti layar dan diberi lapisan gelap agar kartu masuk tetap terbaca. JPG/PNG/WEBP, diperkecil otomatis sebelum diunggah.</div></div>' +
      '<div class="medan"><label>Gambar latar dashboard</label><button type="button" class="btn" id="btnLatarDash" style="align-self:flex-start">' + ik('image', 's') + 'Atur gambar latar</button><div class="bantu">Banner paling atas di dashboard. Bisa beberapa gambar yang bergantian otomatis. Tersimpan sendiri, terpisah dari tombol Simpan di bawah.</div></div>' +
      '<div class="medan"><label>Latar kartu penjualan (HP)</label><button type="button" class="btn" id="btnLatarKartu" style="align-self:flex-start">' + ik('smartphone', 's') + 'Atur latar kartu</button><div class="bantu">Kartu Penjualan Kotor di Dashboard, khusus tampilan HP. Bisa gambar atau warna polos. Tersimpan sendiri.</div></div>' +
      medan('nama_app', 'Nama aplikasi', d.namaApp, { maks: 40, bantu: 'Tampil di menu, layar masuk, dan judul tab. Maks. 40 huruf.' }) +
      medan('sub_nama', 'Teks kecil di bawah nama', d.subNama, { maks: 60 }) +
      '<div class="medan"><label>Warna utama</label><div class="warna-pilih" id="warnaPilih">' + WARNA.map(function (x) { return '<button type="button" title="' + x[1] + '" data-w="' + x[0] + '" style="background:' + x[0] + '"></button>'; }).join('') +
      '<input type="color" id="warnaBebas" title="Pilih warna sendiri" value="' + esc(d.warna) + '"><code class="kode" id="warnaHex">' + esc(d.warna) + '</code></div><div class="bantu" id="warnaKet"></div></div>' +
      '<div class="medan"><label>Mode tampilan bawaan</label><div class="segmen penuh" data-seg="mode">' + [['terang', 'Terang'], ['gelap', 'Gelap'], ['sistem', 'Ikuti perangkat']].map(function (x) { return '<button type="button" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="bantu">Setiap perangkat tetap bisa mengganti mode lewat saklar "Mode Gelap" di menu.</div></div>' +
      '<div class="baris-2"><div class="medan"><label>Ukuran teks</label><div class="segmen penuh" data-seg="ukuranTeks"><button type="button" data-v="normal">Normal</button><button type="button" data-v="besar">Besar</button></div></div>' +
      '<div class="medan"><label>Kepadatan</label><div class="segmen penuh" data-seg="kepadatan"><button type="button" data-v="lega">Lega</button><button type="button" data-v="ringkas">Ringkas</button></div></div></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px"><button type="button" class="btn" id="btnBatalTampil">Batalkan</button><button class="btn utama" type="submit">' + ik('check', 's') + 'Simpan tampilan</button></div>' +
      '</form>' +
      '<div class="grid" style="gap:var(--gap)">' +
      '<div class="kartu"><div class="kartu-kepala"><div><h3>Pratinjau langsung</h3><div class="sub">Belum tersimpan sampai Anda menekan Simpan</div></div></div>' +
      '<div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap"><div class="pratinjau-tema" style="flex:1;min-width:240px" id="ptDesk"></div><div class="pt-hp" id="ptHp"></div></div></div>' +
      '<div class="kartu"><h3 style="margin-bottom:10px">' + ik('info', 's') + ' Panduan</h3><ol class="langkah kecil">' +
      '<li><span><b>Logo</b>: pakai gambar persegi berlatar putih atau transparan. Logo bulat akan tampil penuh; logo lebar akan diperkecil agar muat.</span></li>' +
      '<li><span><b>Nama aplikasi</b> tampil di menu dan layar masuk. Nama apotek di struk diatur terpisah di <a href="#/pengaturan/toko" style="color:var(--p-tua);font-weight:600">Toko & Identitas</a>.</span></li>' +
      '<li><span><b>Warna</b>: pilih warna yang cukup gelap agar tulisan putih di tombol tetap terbaca. Sistem memberi peringatan bila kontras kurang.</span></li>' +
      '<li><span>Tekan <b>Simpan</b>. Semua perangkat memakai tampilan baru saat aplikasi dibuka berikutnya.</span></li>' +
      '<li><span><b>Ikon di layar HP</b> berasal dari berkas di GitHub. Setelah mengganti logo, unduh paket ikon di bawah dan unggah ke folder <code>img/</code> repositori Anda, lalu pasang ulang aplikasi di HP.</span></li></ol>' +
      '<div class="pemisah"></div><div class="kartu-kepala" style="margin-bottom:10px"><div><h4>Paket ikon aplikasi (PWA)</h4><div class="sub">Dibuat dari logo & warna di pratinjau</div></div></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px" id="paketIkon"></div>' +
      '<details style="margin-top:12px"><summary class="kecil tebal" style="cursor:pointer">Isi manifest.webmanifest yang sesuai</summary><pre class="panduan" style="white-space:pre-wrap;margin-top:8px;font-size:.78rem" id="isiManifest"></pre>' +
      '<button type="button" class="btn kecil" id="salinManifest">' + ik('copy', 's') + 'Salin</button></details></div>' +
      '</div></div>';
    if (!lebar()) $('#gridTampil', w).style.gridTemplateColumns = 'minmax(0,1fr)';
    var f = $('#fTampil', w);
    function gambar() {
      var pl = Tema.palet(d.warna), logo = logoBaru || d.logo;
      $('#logoPrev', w).src = logo;
      $$('#warnaPilih [data-w]', w).forEach(function (b) { b.classList.toggle('aktif', b.dataset.w.toUpperCase() === d.warna.toUpperCase()); });
      $('#warnaHex', w).textContent = d.warna.toUpperCase(); $('#warnaBebas', w).value = d.warna;
      var k = kontras(d.warna, '#FFFFFF');
      var kt = Fmt.angka(k, 1) + ':1';
      $('#warnaKet', w).innerHTML = pl.teksDiAtas !== '#FFFFFF' ? '<span style="color:var(--waspada)">' + ik('triangle-alert', 's') + ' Warna terang: tulisan di tombol otomatis dibuat gelap agar terbaca.</span>'
        : k >= 4.5 ? '<span style="color:var(--sukses)">' + ik('circle-check', 's') + ' Kontras tulisan putih ' + kt + ' — terbaca baik.</span>'
        : k >= 3 ? '<span style="color:var(--sukses)">' + ik('circle-check', 's') + ' Kontras tulisan putih ' + kt + ' — cukup untuk tombol bertulisan tebal.</span>'
        : '<span style="color:var(--waspada)">' + ik('triangle-alert', 's') + ' Kontras tulisan putih ' + kt + ' (di bawah 3:1). Tombol tetap terbaca karena tulisannya tebal, tetapi warna sedikit lebih gelap (mis. Oranye tua) lebih nyaman di bawah cahaya terang.</span>';
      $$('[data-seg]', w).forEach(function (sg) { var key = sg.dataset.seg; $$('button', sg).forEach(function (b) { b.classList.toggle('aktif', b.dataset.v === d[key]); }); });
      var gelap = d.mode === 'gelap', vars = '--pt-p:' + d.warna + ';--pt-latar:' + (gelap ? '#0B0F17' : '#F8F8F8') + ';--pt-kartu:' + (gelap ? '#141A24' : '#fff') + ';--pt-teks:' + (gelap ? '#E5E7EB' : '#1F2937');
      var nama = esc(f.nama_app.value || 'Nama aplikasi'), sub = esc(f.sub_nama.value), tk = pl.teksDiAtas;
      $('#ptDesk', w).setAttribute('style', vars + ';flex:1;min-width:240px');
      $('#ptDesk', w).innerHTML = '<div class="pt-app"><div class="pt-sisi"><div class="m"><img src="' + esc(logo) + '" alt=""><span><b>' + nama + '</b><small style="color:' + d.warna + '">' + sub + '</small></span></div><i class="a"></i><i></i><i></i><i></i><i></i></div>' +
        '<div class="pt-isi"><div style="font-family:var(--f-judul);font-weight:700;font-size:13px;color:var(--pt-teks)">Dashboard</div><div class="pt-kpi"><div class="pt-kartu a" style="color:' + tk + '">Penjualan<b>Rp 1,2 jt</b></div><div class="pt-kartu">Laba<b>Rp 340 rb</b></div><div class="pt-kartu">Struk<b>35</b></div></div>' +
        '<div class="pt-kartu" style="height:58px;display:flex;align-items:flex-end;gap:4px">' + [30, 45, 38, 52, 47, 60, 72].map(function (h) { return '<span style="flex:1;height:' + h + '%;background:' + d.warna + ';opacity:' + (h === 72 ? 1 : .35) + ';border-radius:3px 3px 0 0"></span>'; }).join('') + '</div>' +
        '<div><span class="pt-tombol" style="color:' + tk + '">Bayar Rp 182.400</span></div></div></div>';
      $('#ptHp', w).setAttribute('style', vars);
      $('#ptHp', w).innerHTML = '<div class="layar pt-masuk" style="background-image:linear-gradient(rgba(10,10,10,.4),rgba(10,10,10,.4)),url(&quot;' + esc(latarKini('tegak')) + '&quot;)"><div class="pt-kaca"><img src="' + esc(logo) + '" alt=""><b>' + nama + '</b>' +
        '<span class="pt-pil">Selamat Datang</span><i class="pt-kolom"></i><i class="pt-kolom"></i><span class="pt-tombol" style="color:' + tk + '">Masuk ke Aplikasi</span></div></div>';
      $$('[data-prev]', w).forEach(function (el) { el.style.backgroundImage = 'url("' + latarKini(el.dataset.prev) + '")'; });
      $$('[data-bawaan]', w).forEach(function (b) { var j = b.dataset.bawaan; b.disabled = latarKini(j) === LATAR0[j]; });
      $('#isiManifest', w).textContent = JSON.stringify({ name: f.nama_app.value || 'ALAMIN POS', short_name: (f.nama_app.value || 'ALAMIN POS').slice(0, 12), start_url: './', scope: './', display: 'standalone', background_color: d.warna, theme_color: d.warna,
        icons: [{ src: 'img/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'img/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'img/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 2);
    }
    $('#paketIkon', w).innerHTML = [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 1], ['apple-touch-icon.png', 180, 1], ['favicon.png', 64, 0]].map(function (x) {
      return '<button type="button" class="btn kecil" data-ikon="' + x[0] + '" data-s="' + x[1] + '" data-m="' + x[2] + '">' + ik('download', 's') + x[0] + '</button>';
    }).join('');
    $('#paketIkon', w).addEventListener('click', function (e) {
      var b = e.target.closest('[data-ikon]'); if (!b) return;
      Gambar.kompres(logoBaru || d.logo, { maks: +b.dataset.s, persegi: true, latar: b.dataset.m === '1' ? d.warna : null, isi: b.dataset.m === '1' ? 0.82 : 1 })
        .then(function (u) { Gambar.unduh(u, b.dataset.ikon); }).catch(function (er) { Toast.galat(er.message); });
    });
    $('#salinManifest', w).onclick = function () { navigator.clipboard.writeText($('#isiManifest', w).textContent).then(function () { Toast.sukses('Isi manifest disalin.'); }); };
    f.addEventListener('input', debounce(gambar, 60));
    $('#warnaPilih', w).addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (b) { d.warna = b.dataset.w; gambar(); } });
    $('#warnaBebas', w).addEventListener('input', function (e) { d.warna = e.target.value.toUpperCase(); gambar(); });
    $$('[data-seg]', w).forEach(function (sg) { sg.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { d[sg.dataset.seg] = b.dataset.v; gambar(); } }); });
    function terimaBerkas(file) {
      Gambar.baca(file).then(function (url) {
        if (file.type === 'image/svg+xml' && url.length < 45000) return [url, url];
        return Promise.all([Gambar.kompres(url, { maks: 512, tipe: 'image/png' }), Gambar.kompres(url, { maks: 160, tipe: 'image/webp', kualitas: 0.9 })]);
      }).then(function (h) { logoBaru = h[0]; logoKecil = h[1]; gambar(); Toast.info('Logo siap. Tekan Simpan untuk menerapkan.'); }).catch(function (er) { Toast.galat(er.message); });
    }
    $('#fileLogo', w).onchange = function (e) { terimaBerkas(e.target.files[0]); e.target.value = ''; };
    var zona = $('#zonaLogo', w);
    ['dragenter', 'dragover'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.add('seret'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.remove('seret'); }); });
    zona.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) terimaBerkas(e.dataTransfer.files[0]); });
    function terimaLatar(j, file) {
      Gambar.baca(file).then(function (url) {
        if (file.type === 'image/svg+xml') throw new Error('Foto latar harus JPG, PNG, atau WEBP.');
        return Promise.all([Gambar.kompres(url, { maks: j === 'lebar' ? 1920 : 1600, tipe: 'image/jpeg', kualitas: 0.82 }), Gambar.kompres(url, { maks: 420, tipe: 'image/webp', kualitas: 0.5 })]);
      }).then(function (h) {
        var kecil = h[1];
        return (kecil.length > 44000 ? Gambar.kompres(h[1], { maks: 300, tipe: 'image/webp', kualitas: 0.4 }) : Promise.resolve(kecil)).then(function (k2) {
          latarBaru[j] = h[0]; latarKecil[j] = k2.length <= 44000 ? k2 : ''; latarBawaan[j] = false; gambar();
          Toast.info('Foto latar ' + (j === 'lebar' ? 'laptop' : 'HP') + ' siap. Tekan Simpan untuk menerapkan.');
        });
      }).catch(function (er) { Toast.galat(er.message); });
    }
    $('#latarPilih', w).addEventListener('change', function (e) { var i = e.target.closest('[data-file]'); if (i && i.files[0]) { terimaLatar(i.dataset.file, i.files[0]); i.value = ''; } });
    $('#latarPilih', w).addEventListener('click', function (e) { var b = e.target.closest('[data-bawaan]'); if (!b) return; var j = b.dataset.bawaan; latarBaru[j] = null; latarKecil[j] = null; latarBawaan[j] = true; gambar(); });
    $$('.latar-kotak', w).forEach(function (z) {
      ['dragenter', 'dragover'].forEach(function (ev) { z.addEventListener(ev, function (e) { e.preventDefault(); z.classList.add('seret'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { z.addEventListener(ev, function (e) { e.preventDefault(); z.classList.remove('seret'); }); });
      z.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) terimaLatar(z.dataset.latar, e.dataTransfer.files[0]); });
    });
    $('#btnLatarDash', w).onclick = function () { LatarDash.buka(function () { asli.dash = d.dash = Tema.b.dash; }); };
    $('#btnLatarKartu', w).onclick = function () { LatarKartu.buka(function () { asli.kartu = d.kartu = Tema.b.kartu; }); };
    $('#logoBawaan', w).onclick = function () { d.logo = 'img/logo.png'; logoBaru = null; logoKecil = null; d.pakaiBawaan = true; gambar(); };
    $('#btnBatalTampil', w).onclick = function () { d = Object.assign({}, asli); logoBaru = null; latarBaru = {}; latarKecil = {}; latarBawaan = {}; f.nama_app.value = asli.namaApp; f.sub_nama.value = asli.subNama; gambar(); };
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var p = { nama_app: f.nama_app.value, sub_nama: f.sub_nama.value, warna: d.warna, mode_tema: d.mode, ukuran_teks: d.ukuranTeks, kepadatan: d.kepadatan };
      if (logoBaru) { p.logo = logoBaru; p.logoKecil = logoKecil; } else if (d.pakaiBawaan) p.logo = '__BAWAAN__';
      ['lebar', 'tegak'].forEach(function (j) {
        var K = j === 'lebar' ? 'latarLebar' : 'latarTegak', ada = j === 'lebar' ? asli.latarLebar : asli.latarTegak;
        if (latarBaru[j]) { p[K] = latarBaru[j]; p[K + 'Kecil'] = latarKecil[j] || ''; } else if (latarBawaan[j] && ada) p[K] = '__BAWAAN__';
      });
      simpanForm(f, f.querySelector('[type=submit]'), 'tampilan.simpan', p, [['auth.boot', {}]], 'Tampilan baru tersimpan dan diterapkan.').then(function (res) {
        try { localStorage.removeItem('alamin_mode'); } catch (er) { }
        segarkanBoot(res); asli = Object.assign({}, Tema.b); d = Object.assign({}, asli); logoBaru = null; latarBaru = {}; latarKecil = {}; latarBawaan = {}; gambar();
      }).catch(function () { });
    });
    gambar();
  };

  /* ---------- Pengguna ---------- */
  BAGIAN.pengguna = function (ctx, w) {
    return Q('pengguna.list', {}, { ttl: 3000 }).then(function (list) {
      if (ctx.basi()) return;
      var me = Sesi.me || {}, saya = list.filter(function (u) { return u.id === me.id; })[0];
      w.innerHTML = kepala('Pengguna & Hak Akses', 'Semua pengguna masuk dari layar yang sama dengan username + PIN 6 digit. Menu dan hak akses mengikuti peran di daftar ini. Email Google opsional sebagai cara masuk tambahan.', '<button class="btn utama" data-aksi="tambah">' + ik('user-plus', 's') + 'Tambah pengguna</button>') +
        (saya && (!saya.username || !saya.punyaPin) ? '<div class="peringatan waspada" style="margin-bottom:var(--gap)">' + ik('triangle-alert', 's') + '<div><b>Username/PIN Anda belum lengkap</b><small>Lengkapi agar bisa masuk tanpa Google: ' +
          (saya.username ? '' : 'tombol Ubah (pensil) untuk mengisi username, lalu ') + 'tombol Atur PIN (kunci) di baris nama Anda.</small></div></div>' : '') +
        '<div class="kartu" style="padding-bottom:6px"><div class="tabel-wadah" style="margin-bottom:0"><table class="tabel tabel-pengguna"><thead><tr><th>Pengguna</th><th>Peran</th><th>Cara masuk</th><th>Status</th><th></th></tr></thead><tbody>' +
        list.map(function (u) {
          var cara = [];
          if (u.email) cara.push(ik('mail', 's') + ' Google');
          if (!u.username) cara.push('<span style="color:var(--waspada)">' + ik('triangle-alert', 's') + ' Username belum diisi</span>');
          else cara.push(u.punyaPin ? ik('key-round', 's') + ' PIN' : '<span style="color:var(--waspada)">' + ik('triangle-alert', 's') + ' PIN belum diatur</span>');
          return '<tr style="' + (u.aktif ? '' : 'opacity:.55') + '"><td><div style="display:flex;gap:10px;align-items:center">' + avatarHtml(u, 'kecil') + '<div><b>' + esc(u.nama) + '</b><div class="mini redup">' + esc(u.email || '@' + u.username) + '</div></div></div></td>' +
            '<td><span class="chip ' + (u.peran === 'owner' ? 'p' : 'info') + '">' + esc(u.peranLabel) + '</span>' + ((u.izin || []).some(function (z) { return !/^hp:/.test(z); }) ? '<div class="izin-chip">' + u.izin.filter(function (z) { return !/^hp:/.test(z); }).map(function (z) { return '<span class="chip p" style="height:20px;font-size:.7rem">+ ' + esc((izinDari(z) || { judul: z }).judul) + '</span>'; }).join('') + '</div>' : '') + '</td><td class="kecil">' + cara.join('<br>') + '</td>' +
            '<td>' + (u.aktif ? '<span class="chip sukses"><span class="titik"></span>Aktif</span>' : '<span class="chip">Nonaktif</span>') + '<div class="mini redup" style="margin-top:4px;white-space:nowrap" title="Terakhir masuk">' + ik('clock', 's') + ' ' + esc(Fmt.relatif(u.loginTerakhir)) + '</div>' + (u.batasPerangkat ? '<div class="mini redup" style="margin-top:2px;white-space:nowrap" title="Perangkat yang sedang masuk / batasnya">' + ik('smartphone', 's') + ' ' + (u.perangkat || []).length + ' dari ' + u.batasPerangkat + ' perangkat</div>' : '') + '</td>' +
            '<td class="num" style="white-space:nowrap"><button class="btn kecil ikon" data-aksi="pin" data-id="' + esc(u.id) + '" title="Atur PIN" aria-label="Atur PIN ' + esc(u.nama) + '">' + ik('key-round', 's') + '</button> ' +
            '<button class="btn kecil ikon" data-aksi="ubah" data-id="' + esc(u.id) + '" title="Ubah" aria-label="Ubah ' + esc(u.nama) + '">' + ik('pencil', 's') + '</button> ' + (u.id === me.id ? '' : '<button class="btn kecil ikon bahaya-teks" data-aksi="hapus" data-id="' + esc(u.id) + '" title="Hapus akun" aria-label="Hapus ' + esc(u.nama) + '">' + ik('trash-2', 's') + '</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>' +
        '<div class="grid g-2" style="margin-top:var(--gap)"><div class="panduan"><b>' + ik('shield-check', 's') + ' Owner / Apoteker</b><ul><li>Akses semua menu: laporan laba, HPP, pengaturan, pengguna.</li><li><b>Sebutan</b> (mis. Apoteker atau Pemilik) bisa diketik bebas lewat tombol Ubah. Sebutan hanya tulisan; hak akses tetap mengikuti peran.</li></ul></div>' +
        '<div class="panduan"><b>' + ik('shopping-cart', 's') + ' Kasir</b><ul><li>Bawaan: kasir, cek stok & harga jual, riwayat, pelanggan, dan profil sendiri.</li><li><b>Akses tambahan</b> bisa diberikan per orang lewat tombol Ubah, tanpa mengubah perannya.</li><li>Beberapa kasir bisa bertugas bersamaan, masing-masing dengan akun dan shiftnya sendiri.</li><li>Tanpa akses tambahan, tidak bisa melihat harga modal (HPP) atau laba. Semua diperiksa di server.</li></ul></div></div>';
      var cari = function (id) { return list.filter(function (u) { return u.id === id; })[0]; };
      ctx.aksi('tambah', function () { formPengguna(null); });
      ctx.aksi('ubah', function (e, t) { formPengguna(cari(t.dataset.id)); });
      ctx.aksi('hapus', function (e, t) { hapusPengguna(cari(t.dataset.id)); });
      ctx.aksi('pin', function (e, t) {
        var u = cari(t.dataset.id);
        if (!u.username) { Toast.info('Isi username ' + u.nama.split(' ')[0] + ' dulu, baru atur PIN.'); formPengguna(u); return; }
        formPin(u);
      });
    });
  };
  function izinDari(id) { return ((Sesi.boot && Sesi.boot.izinTersedia) || []).filter(function (z) { return z.id === id; })[0]; }
  /* v1.7.0: akses tambahan per pengguna — hanya tampil untuk peran Kasir */
  function htmlIzin(u) {
    var L = (Sesi.boot && Sesi.boot.izinTersedia) || []; if (!L.length) return '';
    return '<div class="medan" id="blokIzin"><label>Akses tambahan</label><div class="bantu" style="margin:-2px 0 6px">Hanya untuk akun ini. Kasir lain tidak ikut berubah.</div><div class="kartu-dalam" style="padding:2px 14px">' + L.map(function (z) {
      return '<label class="izin-i">' + ik(z.ikon, 's') + '<span class="tengah"><b class="kecil">' + esc(z.judul) + '</b><small>' + esc(z.ket) + (z.modal ? '. <b>Ikut melihat harga modal (HPP).</b>' : '') + '</small></span><span class="saklar"><input type="checkbox" data-izin="' + esc(z.id) + '"' + ((u.izin || []).indexOf(z.id) > -1 ? ' checked' : '') + '><span></span></span></label>';
    }).join('') + '</div></div>' + (Sesi.boot.hpAtur ? htmlHp(u) : '');
  }
  /* v1.22.0: yang boleh dibuka akun ini di HP */
  var HP = [['hp:kasir', 'shopping-cart', 'Kasir', 'Melayani penjualan dari HP'], ['hp:riwayat', 'history', 'Riwayat transaksi', 'Melihat transaksi, retur, dan pembatalan'], ['hp:pelanggan', 'users', 'Pelanggan', 'Melihat dan menambah pelanggan'], ['hp:input', 'package', 'Input sesuai Akses tambahan', 'Stok, produk, faktur, pengeluaran, dan laporan yang dinyalakan di atas']];
  function htmlHp(u) {
    var z = u.izin || [], cara = z.indexOf('hp:semua') > -1 ? 'semua' : z.some(function (x) { return /^hp:/.test(x); }) ? 'pilih' : 'lihat';
    return '<div class="medan" id="blokHp"><label>Akses di HP</label><div class="bantu" style="margin:-2px 0 6px">Di laptop dan tablet akun ini tetap bekerja seperti biasa.</div>' +
      '<div class="segmen penuh" id="segHp"><button type="button" data-v="lihat">Hanya lihat stok</button><button type="button" data-v="pilih">Pilih sendiri</button><button type="button" data-v="semua">Semua menu</button></div><input type="hidden" name="hp_cara" value="' + cara + '">' +
      '<div class="bantu" id="ketHp"></div><div class="kartu-dalam" id="daftarHp" style="padding:2px 14px;margin-top:8px">' + HP.map(function (h) {
        return '<label class="izin-i">' + ik(h[1], 's') + '<span class="tengah"><b class="kecil">' + h[2] + '</b><small>' + h[3] + '</small></span><span class="saklar"><input type="checkbox" data-hp="' + h[0] + '"' + (z.indexOf(h[0]) > -1 ? ' checked' : '') + '><span></span></span></label>';
      }).join('') + '</div></div>';
  }
  function formPengguna(u) {
    var baru = !u; u = u || { peran: 'kasir', aktif: true, nama: '', email: '', username: '' };
    Modal.buka({
      judul: baru ? 'Tambah pengguna' : 'Ubah pengguna', laci: true,
      isi: '<form id="fUser">' + medan('nama', 'Nama lengkap', u.nama, { maks: 80, ph: 'mis. Budi Santoso' }) +
        '<div class="medan"><label>Peran</label><div class="segmen penuh" id="segPeran"><button type="button" data-v="kasir">Kasir</button><button type="button" data-v="owner">Owner / Apoteker</button></div><input type="hidden" name="peran" value="' + u.peran + '"></div>' +
        '<div class="medan"><label for="usSebut">Sebutan di layar</label><input class="input" id="usSebut" name="sebutan" maxlength="40" value="' + esc(u.sebutan || '') + '"><div class="chip-baris kecil" id="usContoh" style="margin-top:8px"></div><div class="bantu">Ketik bebas sesuka Anda, atau pilih contoh. Hanya tulisan di bawah nama; hak akses tetap dari Peran.</div><div class="galat-medan"></div></div>' +
        medan('panggilan', 'Nama panggilan (untuk sapaan)', u.panggilan || '', { maks: 30, ph: 'mis. Zarin', bantu: 'Dipakai di sapaan masuk: “Halo, selamat pagi Zarin”. Kosong = diambil dari nama.' }) +
        medan('username', 'Username (masuk bersama PIN)', u.username, { maks: 30, ph: 'mis. budi', bantu: 'Huruf kecil/angka tanpa spasi. PIN diatur setelah pengguna disimpan.' }) +
        medan('email', 'Email Google (opsional)', u.email, { tipe: 'email', ph: 'nama@gmail.com', bantu: 'Isi bila pengguna ini juga ingin bisa masuk dengan tombol Google.' }) +
        '<div class="medan"><label>Batas perangkat</label><div class="segmen penuh" id="segBatas"><button type="button" data-v="0">Tidak dibatasi</button><button type="button" data-v="1">1 perangkat</button><button type="button" data-v="2">2 perangkat</button></div><input type="hidden" name="batas_perangkat" value="' + (u.batasPerangkat || 0) + '"><div class="bantu">Jumlah HP atau laptop yang boleh memakai akun ini pada saat bersamaan. Bila penuh, layar masuk menanyakan dulu perangkat mana yang dikeluarkan.</div><div class="galat-medan"></div><div id="prkForm">' + htmlPerangkat(u) + '</div></div>' +
        htmlIzin(u) +
        (baru ? '' : '<label class="baris-atur" style="cursor:pointer"><span class="ket"><b>Akun aktif</b><small>Menonaktifkan akan langsung mengeluarkan pengguna dari semua perangkat.</small></span><span class="saklar"><input type="checkbox" name="aktif"' + (u.aktif ? ' checked' : '') + '><span></span></span></label>') +
        '</form>',
      kaki: (baru || (Sesi.me && Sesi.me.id === u.id) ? '' : '<button class="btn hantu bahaya-teks" id="btnHapusUser" style="margin-right:auto">' + ik('trash-2', 's') + 'Hapus akun</button>') + '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="btnSimpanUser">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        var f = lp.querySelector('#fUser'), seg = lp.querySelector('#segPeran');
        var atur = function () { var p = f.peran.value; $$('button', seg).forEach(function (b) { b.classList.toggle('aktif', b.dataset.v === p); }); ['#blokIzin', '#blokHp'].forEach(function (x) { var bi = lp.querySelector(x); if (bi) bi.hidden = p !== 'kasir'; });
          f.sebutan.placeholder = p === 'owner' ? 'Pemilik Apotek' : 'Kasir'; lp.querySelector('#usContoh').innerHTML = (p === 'owner' ? ['Pemilik Apotek', 'Apoteker', 'Apoteker Penanggung Jawab', 'Owner', 'Admin'] : ['Kasir', 'Apoteker', 'Asisten Apoteker', 'Admin Toko']).map(function (x) { return '<button type="button" class="chip-pilih" data-sbt="' + x + '">' + x + '</button>'; }).join(''); };
        lp.querySelector('#usContoh').onclick = function (e) { var b = e.target.closest('[data-sbt]'); if (b) f.sebutan.value = b.dataset.sbt; };
        var sb = lp.querySelector('#segBatas'), aturB = function () { $$('button', sb).forEach(function (b) { b.classList.toggle('aktif', b.dataset.v === f.batas_perangkat.value); }); };
        sb.onclick = function (e) { var b = e.target.closest('button'); if (b) { f.batas_perangkat.value = b.dataset.v; aturB(); } }; aturB();
        var sh = lp.querySelector('#segHp'), KET = { lihat: 'Di HP hanya bisa membuka Cek Stok dan daftar Kedaluwarsa. Tidak bisa menjual, menginput, atau mengubah apa pun.', pilih: 'Cek Stok dan Kedaluwarsa selalu bisa dibuka. Nyalakan menu lain yang diizinkan:', semua: 'Semua menu akun ini bisa dipakai di HP.' };
        var aturHp = function () { var v = f.hp_cara.value; $$('button', sh).forEach(function (b) { b.classList.toggle('aktif', b.dataset.v === v); }); lp.querySelector('#ketHp').textContent = KET[v]; lp.querySelector('#daftarHp').hidden = v !== 'pilih'; };
        if (sh) { sh.onclick = function (e) { var b = e.target.closest('button'); if (b) { f.hp_cara.value = b.dataset.v; aturHp(); } }; aturHp(); }
        var pd = lp.querySelector('#prkForm');
        if (!baru) Q('pengguna.list', {}, { paksa: true }).then(function (L) { var x = L.filter(function (y) { return y.id === u.id; })[0]; if (x && pd.isConnected) { u.perangkat = x.perangkat; pd.innerHTML = htmlPerangkat(u); } }).catch(function () { });      // daftar perangkat selalu yang terbaru
        pd.onclick = function (e) {
          var b = e.target.closest('[data-prk]'); if (!b) return; Form.sibuk(b, true, '');
          T('pengguna.perangkatKeluar', { id: u.id, perangkat: b.dataset.prk }, { sesudah: [['pengguna.list', {}]] }).then(function () { u.perangkat = u.perangkat.filter(function (x) { return x.id !== b.dataset.prk; }); pd.innerHTML = htmlPerangkat(u); Toast.sukses('Perangkat dikeluarkan.'); }).catch(function (er) { Form.sibuk(b, false); Toast.galat(er.message); });
        };
        var hp = lp.querySelector('#btnHapusUser'); if (hp) hp.onclick = function () { hapusPengguna(u, m); };
        seg.onclick = function (e) { var b = e.target.closest('button'); if (b) { f.peran.value = b.dataset.v; atur(); } };
        atur();
        lp.querySelector('#btnSimpanUser').onclick = function () {
          var v = Form.nilai(f); if (!baru) v.id = u.id; else v.aktif = true; v.perangkat = Perangkat.data();
          if (lp.querySelector('#blokIzin')) v.izin = v.peran === 'kasir' ? $$('[data-izin]', lp).filter(function (i) { return i.checked; }).map(function (i) { return i.dataset.izin; }).concat(!sh ? [] : v.hp_cara === 'semua' ? ['hp:semua'] : v.hp_cara === 'pilih' ? $$('[data-hp]', lp).filter(function (i) { return i.checked; }).map(function (i) { return i.dataset.hp; }) : []) : []; delete v.hp_cara;
          simpanForm(f, this, 'pengguna.simpan', v, [['pengguna.list', {}]], baru ? 'Pengguna ditambahkan.' : 'Perubahan tersimpan.').then(function (res) {
            m.tutup(); Router.muatUlang(); if (Sesi.me && res.data.id === Sesi.me.id) Shell.segarkanLencana();
            if ((baru || !u.username) && res.data.username) setTimeout(function () { formPin(res.data); }, 280);
          }).catch(function () { });
        };
      }
    });
  }
  function htmlPerangkat(u) {
    var L = u.perangkat || []; if (!L.length) return '';
    return '<div class="prk-daftar" style="margin-top:10px"><div class="mini redup tebal">SEDANG MASUK DI</div>' + L.map(function (x) {
      return '<div class="prk-i">' + ik(/HP|iPhone/.test(x.nama) ? 'smartphone' : 'monitor') + '<span><b>' + esc(x.nama) + '</b><small>Masuk ' + esc(Fmt.tglJam(x.masuk)) + '</small></span>' + (x.ini ? '<span class="chip sukses" style="height:22px">Perangkat ini</span>' : '<button type="button" class="btn kecil" data-prk="' + esc(x.id) + '">Keluarkan</button>') + '</div>';
    }).join('') + '</div>';
  }
  function hapusPengguna(u, m) {
    Modal.konfirmasi({ judul: 'Hapus akun ' + u.nama + '?', pesan: 'Akun ini tidak bisa masuk lagi dan hilang dari daftar. Riwayat transaksi dan shiftnya tetap tersimpan. Tidak bisa dibatalkan.', ya: 'Hapus akun', bahaya: true }).then(function (ya) {
      if (!ya) return;
      T('pengguna.hapus', { id: u.id }, { sesudah: [['pengguna.list', {}]] }).then(function () { if (m) m.tutup(); Toast.sukses('Akun ' + u.nama + ' dihapus.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); });
    });
  }
  function formPin(u) {
    Modal.buka({
      judul: 'Atur PIN · ' + u.nama,
      isi: '<form id="fPin"><p class="redup kecil" style="margin-bottom:14px">PIN dipakai bersama username <b>' + esc(u.username) + '</b> untuk masuk. PIN disimpan sebagai hash di Script Properties, tidak bisa dilihat siapa pun termasuk Owner.' +
        (u.peran === 'owner' ? ' PIN ini berbeda dengan PIN persetujuan Surat Pesanan.' : '') + '</p>' +
        medan('pin', 'PIN baru (6 angka)', '', { tipe: 'password', extra: ' inputmode="numeric" maxlength="6" autocomplete="new-password"' }) +
        '<button type="button" class="btn kecil" id="pinAcak">' + ik('refresh-cw', 's') + 'Buat PIN acak</button><div id="pinTampil" class="angka-besar" style="margin-top:10px"></div></form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="btnPinSimpan">' + ik('key-round', 's') + 'Simpan PIN</button>',
      saatBuka: function (lp, m) {
        var f = lp.querySelector('#fPin');
        lp.querySelector('#pinAcak').onclick = function () {
          var a = new Uint32Array(1), p; do { crypto.getRandomValues(a); p = String(a[0] % 1000000).padStart(6, '0'); } while (/^(\d)\1+$/.test(p) || '0123456789'.indexOf(p) > -1 || '9876543210'.indexOf(p) > -1);
          f.pin.value = p; lp.querySelector('#pinTampil').textContent = p.replace(/(\d{3})(\d{3})/, '$1 $2');
        };
        lp.querySelector('#btnPinSimpan').onclick = function () {
          var sendiri = Sesi.me && Sesi.me.id === u.id;
          simpanForm(f, this, 'pengguna.pin', { id: u.id, pin: f.pin.value }, [['pengguna.list', {}]], sendiri ? 'PIN Anda tersimpan. Pakai saat masuk berikutnya.' : 'PIN tersimpan. Sampaikan PIN langsung ke ' + u.nama.split(' ')[0] + '.').then(function () { m.tutup(); Router.muatUlang(); }).catch(function () { });
        };
      }
    });
  }

  /* ---------- Integrasi ---------- */
  BAGIAN.integrasi = function (ctx, w) {
    return Q('integrasi.get', {}).then(function (g) {
      if (ctx.basi()) return;
      var G = g.GOOGLE_CLIENT_ID, F = g.FONNTE_TOKEN, AI = g.GEMINI_API_KEY || { ada: false };
      w.innerHTML = kepala('Integrasi', 'Kunci & identitas layanan luar disimpan di Script Properties (bukan di Sheets). Token rahasia hanya ditampilkan tersamar.') +
        '<form class="kartu" id="fGoogle"><div class="kartu-kepala"><div><h3>' + Login_logoKecil() + ' Login dengan Google</h3><div class="sub">Opsional, cara masuk tambahan bagi pengguna yang emailnya terdaftar. Username + PIN tetap bisa dipakai.</div></div>' +
        (G.ada ? '<span class="chip sukses"><span class="titik"></span>Aktif</span>' : '<span class="chip waspada">' + ik('triangle-alert', 's') + 'Belum aktif</span>') + '</div>' +
        medan('GOOGLE_CLIENT_ID', 'OAuth Client ID', '', { ph: G.nilai || '1234567890-xxxx.apps.googleusercontent.com', bantu: G.ada ? 'Terpasang: <code>' + esc(G.nilai) + '</code>. Kosongkan bila tidak ingin mengubah.' : 'Format: angka-huruf.apps.googleusercontent.com' }) +
        '<details class="panduan" style="margin-bottom:14px"' + (G.ada ? '' : ' open') + '><summary class="tebal" style="cursor:pointer">Cara membuat Client ID (±10 menit, sekali saja)</summary><ol class="langkah" style="margin-top:12px">' +
        '<li><span>Buka <b>console.cloud.google.com</b> dengan akun Google pemilik apotek, buat proyek baru (mis. <i>alamin-pos</i>).</span></li>' +
        '<li><span>Menu <b>APIs & Services › OAuth consent screen</b>: pilih <i>External</i>, isi nama aplikasi & email, simpan. Tambahkan email Owner dan kasir di <i>Test users</i>, atau tekan <i>Publish app</i>.</span></li>' +
        '<li><span>Menu <b>Credentials › Create credentials › OAuth client ID</b>, jenis <b>Web application</b>.</span></li>' +
        '<li><span>Di <b>Authorized JavaScript origins</b> tambahkan alamat aplikasi ini: <code id="asalApp">' + esc(location.origin) + '</code> <button type="button" class="btn kecil hantu" id="salinAsal">' + ik('copy', 's') + '</button></span></li>' +
        '<li><span>Tekan <b>Create</b>, salin <b>Client ID</b>, tempel di kolom di atas, lalu Simpan. Client ID bukan rahasia; yang rahasia (Client secret) tidak diperlukan.</span></li></ol></details>' +
        '<div style="display:flex;justify-content:flex-end;gap:10px">' + (G.ada ? '<button type="button" class="btn hantu" data-hapus="GOOGLE_CLIENT_ID">Nonaktifkan</button>' : '') + '<button class="btn utama" type="submit">' + ik('check', 's') + 'Simpan</button></div></form>' +
        '<form class="kartu" id="fFonnte" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('message-circle', 's') + ' WhatsApp (Fonnte)</h3><div class="sub">Untuk struk & pengingat via WhatsApp — dipakai mulai Tahap 6</div></div>' +
        (F.ada ? '<span class="chip sukses"><span class="titik"></span>Tersimpan</span>' : '<span class="chip">Belum diisi</span>') + '</div>' +
        medan('FONNTE_TOKEN', 'Token Fonnte', '', { tipe: 'password', ph: F.ada ? F.samar : 'Tempel token dari dashboard fonnte.com', bantu: F.ada ? 'Token tersimpan: <code>' + esc(F.samar) + '</code>. Kosongkan bila tidak ingin mengubah.' : 'Token tidak pernah dikirim balik ke peramban.', extra: ' autocomplete="off"' }) +
        '<div style="display:flex;justify-content:flex-end;gap:10px">' + (F.ada ? '<button type="button" class="btn hantu" data-hapus="FONNTE_TOKEN">Hapus token</button>' : '') + '<button class="btn utama" type="submit">' + ik('check', 's') + 'Simpan</button></div></form>' +
        // 1.3.1: AI pembaca foto faktur (Google Gemini) — kunci di Script Properties, model lewat dropdown + uji otomatis
        '<form class="kartu" id="fGemini" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('sparkles', 's') + ' AI pembaca foto faktur (Google Gemini)</h3><div class="sub">Foto faktur PBF → formulir Terima barang terisi otomatis, Anda tinggal memeriksa</div></div>' +
        (AI.ada ? '<span class="chip sukses"><span class="titik"></span>Aktif</span>' : '<span class="chip">Belum diisi</span>') + '</div>' +
        medan('GEMINI_API_KEY', 'API key Gemini', '', { tipe: 'password', ph: AI.ada ? AI.samar : 'Tempel kunci dari aistudio.google.com/apikey', bantu: AI.ada ? 'Kunci tersimpan: <code>' + esc(AI.samar) + '</code>. Kosongkan bila tidak ingin mengubah.' : 'Kunci disimpan di Script Properties server, tidak pernah dikirim balik ke peramban.', extra: ' autocomplete="off"' }) +
        '<div id="aiModelWadah"></div>' +
        '<details class="panduan" style="margin-bottom:14px"' + (AI.ada ? '' : ' open') + '><summary class="tebal" style="cursor:pointer">Cara mendapatkan API key (±3 menit, sekali saja)</summary><ol class="langkah" style="margin-top:12px">' +
        '<li><span>Buka <b>aistudio.google.com/apikey</b> dengan akun Google apotek, setujui ketentuannya bila diminta.</span></li>' +
        '<li><span>Tekan <b>Create API key</b> (pilih/buat proyek bila diminta), lalu <b>salin</b> kuncinya (biasanya diawali <code>AIza</code>).</span></li>' +
        '<li><span>Tempel di kolom di atas, tekan <b>Simpan</b>. Daftar model termuat otomatis; biarkan <code>gemini-flash-latest</code> bila ragu, lalu tekan <b>Uji koneksi</b>.</span></li></ol>' +
        '<p class="mini redup" style="margin-top:10px">Paket gratis Google AI Studio dibatasi jumlah permintaan per menit & per hari (lihat batasnya di AI Studio). Menurut ketentuan Gemini API, pada paket gratis Google dapat memakai isi yang dikirim untuk meningkatkan layanannya. Faktur PBF berisi harga beli apotek, bukan data pasien. Bila keberatan, aktifkan penagihan (paket berbayar) di proyek Google Anda.</p></details>' +
        '<div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap">' + (AI.ada ? '<button type="button" class="btn hantu" data-hapus="GEMINI_API_KEY">Hapus kunci</button><button type="button" class="btn" id="aiUji">' + ik('zap', 's') + 'Uji koneksi</button>' : '') + '<button class="btn utama" type="submit">' + ik('check', 's') + 'Simpan</button></div></form>';
      w.insertAdjacentHTML('beforeend', kartuCariFoto(g)); pasangCariFoto(ctx, w);
      var salinAsal = $('#salinAsal', w); if (salinAsal) salinAsal.onclick = function () { navigator.clipboard.writeText(location.origin).then(function () { Toast.sukses('Alamat disalin.'); }); };
      [['#fGoogle', 'GOOGLE_CLIENT_ID'], ['#fFonnte', 'FONNTE_TOKEN'], ['#fGemini', 'GEMINI_API_KEY']].forEach(function (x) {
        $(x[0], w).addEventListener('submit', function (e) {
          e.preventDefault(); var v = e.target[x[1]].value.trim(); if (!v) { Toast.info('Tidak ada perubahan.'); return; }
          var data = {}; data[x[1]] = v;
          simpanForm(e.target, e.target.querySelector('[type=submit]'), 'integrasi.simpan', { data: data }, [['integrasi.get', {}]], 'Integrasi tersimpan.').then(function () { Router.muatUlang(); }).catch(function () { });
        });
      });
      ctx.on('click', '[data-hapus]', function (e, t) {
        Modal.konfirmasi({ judul: 'Hapus ' + t.dataset.hapus + '?', pesan: t.dataset.hapus === 'GOOGLE_CLIENT_ID' ? 'Tombol Masuk dengan Google akan nonaktif. Semua pengguna tetap bisa masuk dengan username + PIN.' : t.dataset.hapus === 'GEMINI_API_KEY' ? 'Fitur Foto faktur berhenti membaca sampai kunci diisi lagi. Input stok manual tetap jalan.' : /^SERP/.test(t.dataset.hapus) ? 'Pencarian foto online memakai kunci yang lain, atau berhenti bila tidak ada. Foto yang sudah terpasang tidak berubah.' : 'Notifikasi WhatsApp tidak akan terkirim sampai token diisi lagi.', ya: 'Hapus', bahaya: true })
          .then(function (ya) { if (!ya) return; var d = {}; d[t.dataset.hapus] = '__HAPUS__'; T('integrasi.simpan', { data: d }).then(function () { Toast.sukses('Dihapus.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); }); });
      });
      panelModelAi(ctx, w, AI.ada);
    });
  };
  /* v1.20.0: cari foto produk online (Serper, cadangan SerpApi) */
  function kartuCariFoto(g) {
    var A = g.SERPER_API_KEY, B = g.SERPAPI_API_KEY, ada = (A && A.ada) || (B && B.ada);
    if (!A) return '<div class="kartu" style="margin-top:var(--gap)"><h3>' + ik('search', 's') + ' Cari foto produk online</h3><p class="sub" style="margin-top:6px">Server belum diperbarui ke V.0.15. Ikuti langkah A di Panduan Pembaruan, lalu buka lagi halaman ini.</p></div>';
    var kol = function (k, x, judul, ph) { return medan(k, judul, '', { tipe: 'password', ph: x.ada ? x.samar : ph, bantu: x.ada ? 'Tersimpan: <code>' + esc(x.samar) + '</code> <button type="button" class="btn kecil hantu" data-hapus="' + k + '">Hapus</button>' : '', extra: ' autocomplete="off"' }); };
    return '<form class="kartu" id="fCariFoto" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('search', 's') + ' Cari foto produk online</h3><div class="sub">Untuk tombol Cari online di formulir produk. Hasilnya dari Google Gambar, disaring yang berlatar putih.</div></div>' +
      (ada ? '<span class="chip sukses"><span class="titik"></span>Aktif</span>' : '<span class="chip">Belum diisi</span>') + '</div>' +
      kol('SERPER_API_KEY', A, 'Kunci Serper (utama)', 'Tempel kunci dari serper.dev') + kol('SERPAPI_API_KEY', B, 'Kunci SerpApi (cadangan, boleh dikosongkan)', 'Tempel kunci dari serpapi.com') +
      '<details class="panduan" style="margin-bottom:14px"' + (ada ? '' : ' open') + '><summary class="tebal" style="cursor:pointer">Cara mendapatkan kunci (±3 menit, sekali saja)</summary><ol class="langkah" style="margin-top:12px">' +
      '<li><span>Buka <b>serper.dev</b>, daftar gratis dengan email apotek, lalu konfirmasi emailnya. Kartu kredit tidak diminta.</span></li>' +
      '<li><span>Di halaman akunnya, buka menu <b>API Key</b>, lalu salin kuncinya.</span></li>' +
      '<li><span>Tempel di kolom <b>Kunci Serper</b>, tekan <b>Simpan</b>, lalu <b>Uji pencarian</b>.</span></li></ol>' +
      '<p class="mini redup" style="margin-top:10px">Saat ini akun baru Serper mendapat 2.500 pencarian gratis sekali saja. SerpApi memberi 250 pencarian gratis setiap bulan, dan dipakai otomatis bila jatah Serper habis. Satu kali mencari memakai 1 sampai 2 pencarian. Jatah gratis bisa diubah penyedianya.</p></details>' +
      '<div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap">' + (ada ? '<button type="button" class="btn" id="cfUji">' + ik('zap', 's') + 'Uji pencarian</button>' : '') + '<button class="btn utama" type="submit">' + ik('check', 's') + 'Simpan</button></div></form>';
  }
  function pasangCariFoto(ctx, w) {
    var f = $('#fCariFoto', w), u = $('#cfUji', w); if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var data = {}; ['SERPER_API_KEY', 'SERPAPI_API_KEY'].forEach(function (k) { var v = f[k].value.trim(); if (v) data[k] = v; });
      if (!Object.keys(data).length) { Toast.info('Tidak ada perubahan.'); return; }
      simpanForm(f, f.querySelector('[type=submit]'), 'integrasi.simpan', { data: data }, [['integrasi.get', {}]], 'Kunci tersimpan. Tekan Uji pencarian.').then(function () { Router.muatUlang(); }).catch(function () { });
    });
    if (u) u.onclick = function () {
      Form.sibuk(u, true, 'Mencari…');
      API.panggil('foto.cari', { q: 'Paracetamol 500 mg', hal: 1 }, { baca: true, ulang: false, batasMs: 60000 }).then(function (r) { Form.sibuk(u, false); if (r.hasil.length) Toast.sukses('Berhasil: ' + r.hasil.length + ' gambar ditemukan.'); else Toast.galat('Tersambung, tetapi tidak ada gambar yang diterima.'); })
        .catch(function (er) { Form.sibuk(u, false); Toast.galat(er.message); });
    };
  }
  /* Pilih model Gemini: rekomendasi + daftar langsung dari akun (cache 6 jam); ganti → simpan → uji otomatis */
  function panelModelAi(ctx, w, ada) {
    var wadah = $('#aiModelWadah', w); if (!wadah) return;
    var info = null, langsung = null, galatDaftar = '';
    function opsi() {
      var cur = info.model, rek = info.rekomendasi || [], ids = {}, h = '';
      rek.forEach(function (x) { ids[x.id] = 1; });
      if (!rek.concat(langsung || []).some(function (x) { return x.id === cur; })) h += '<optgroup label="Dipakai sekarang"><option value="' + esc(cur) + '" selected>' + esc(cur) + '</option></optgroup>';
      h += '<optgroup label="Rekomendasi">' + rek.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === cur ? ' selected' : '') + '>' + esc(x.id + ' — ' + x.ket) + '</option>'; }).join('') + '</optgroup>';
      var lain = (langsung || []).filter(function (x) { return !ids[x.id]; });
      if (lain.length) h += '<optgroup label="Semua model di akun Anda · ' + lain.length + '">' + lain.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === cur ? ' selected' : '') + '>' + esc(x.id + (x.nama && x.nama !== x.id ? ' — ' + x.nama : '')) + '</option>'; }).join('') + '</optgroup>';
      return h;
    }
    function gambar(pesan, kelas) {
      var u = info.pemakaian || {};
      wadah.innerHTML = '<div class="medan"><label for="aiModel">Model AI</label><div style="display:flex;gap:8px"><select class="input" id="aiModel"' + (ada ? '' : ' disabled') + '>' + opsi() + '</select>' +
        '<button type="button" class="btn ikon" id="aiMuat" title="Muat ulang daftar model dari Google" aria-label="Muat ulang daftar model"' + (ada ? '' : ' disabled') + '>' + ik('refresh-cw', 's') + '</button></div>' +
        '<div class="bantu" id="aiKet">' + (pesan ? '<span class="' + (kelas || '') + '">' + esc(pesan) + '</span>' : galatDaftar ? '<span class="ai-gagal">' + esc(galatDaftar) + '</span>' : langsung ? langsung.length + ' model dari akun Gemini Anda. Model baru Google muncul otomatis di sini.' : ada ? 'Memuat daftar model…' : 'Simpan API key dulu, lalu daftar model termuat otomatis.') + '</div></div>' +
        (ada ? '<div class="ai-stat mini"><span>Hari ini: <b>' + (u.n || 0) + '</b> kali dibaca</span><span>Berhasil ' + (u.ok || 0) + '</span><span>Gagal ' + (u.gagal || 0) + '</span><span>Rata-rata ' + (u.ms ? Fmt.angka(u.ms / 1000, 1) + ' dtk' : '–') + '</span>' + (u.err ? '<span class="ai-gagal">Terakhir gagal: ' + esc(u.err) + '</span>' : '') + '</div>' : '');
    }
    function uji(model, lama) {
      var ket = $('#aiKet', w); if (ket) ket.innerHTML = 'Menguji ' + esc(model) + '…';
      return API.panggil('ai.uji', { model: model }, { baca: true, ulang: false, batasMs: 60000 }).then(function (r) {
        gambar('✓ ' + model + ' tersambung (' + Fmt.angka(r.ms / 1000, 1) + ' dtk). Siap membaca foto faktur.', 'ai-ok');
      }).catch(function (er) { gambar('✗ ' + er.message + (lama && lama !== model ? ' Model sebelumnya: ' + lama + '.' : ''), 'ai-gagal'); });
    }
    function muatDaftar(segar) {
      return API.panggil('ai.model', { segar: !!segar }, { baca: true, diam: !segar }).then(function (r) { langsung = r.langsung; galatDaftar = r.galat || ''; gambar(); })
        .catch(function (er) { galatDaftar = er.message; gambar(); });
    }
    Q('ai.info', {}).then(function (x) {
      if (ctx.basi()) return; info = x; gambar();
      if (ada) muatDaftar(false);
      ctx.on('change', '#aiModel', function (e, t) {
        var baru = t.value, lama = info.model; if (baru === lama) return;
        T('ai.setel', { model: baru }).then(function (r) { info.model = r.model; gambar('Model disimpan. Menguji…'); return uji(r.model, lama); }).catch(function (er) { Toast.galat(er.message); gambar(); });
      });
      ctx.on('click', '#aiMuat', function () { var b = $('#aiMuat', w); if (b) b.disabled = true; muatDaftar(true).then(function () { Toast.sukses('Daftar model dimuat ulang.'); }); });
      ctx.on('click', '#aiUji', function () { uji(info.model); });
    }).catch(function () { wadah.innerHTML = ''; });
  }
  function Login_logoKecil() { return '<svg width="16" height="16" viewBox="0 0 48 48" style="vertical-align:-2px"><path fill="#4285F4" d="M43.6 20.5H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/></svg>'; }

  /* ---------- Monitoring (berkas terpisah, dimuat saat dibuka) ---------- */
  BAGIAN.monitoring = function (ctx, w) { return Skrip.muat('js/hal/monitoring.js').then(function () { return Monitoring.render(ctx, w); }); };

  /* ---------- Data & cadangan ---------- */
  BAGIAN.data = function (ctx, w) {
    return Q('cadangan.info', {}).then(function (c) {
      if (ctx.basi()) return;
      var A = c.arsip || {}, terakhir = c.terakhir, lama = terakhir && terakhir.waktu ? Math.floor((Date.now() - new Date(terakhir.waktu.replace(' ', 'T') + ':00').getTime()) / 864e5) : null;
      w.innerHTML = kepala('Data & Cadangan', 'Cadangan database ke Google Drive, arsip data lama, cache server, dan data contoh.') +
        // ---- Cadangan
        '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('cloud-upload', 's') + ' Cadangan database</h3><div class="sub">Salinan utuh spreadsheet di folder Google Drive <b>ALAMIN_Cadangan</b> milik Owner.</div></div>' +
        '<button class="btn utama" data-aksi="cadangkan">' + ik('save', 's') + 'Cadangkan sekarang</button></div>' +
        '<div class="cad-status ' + (lama === null ? 'bahaya' : lama > 8 ? 'waspada' : 'sukses') + '">' + ik(lama === null ? 'circle-alert' : lama > 8 ? 'triangle-alert' : 'circle-check', 's') +
        '<div><b>' + (terakhir && terakhir.waktu ? 'Terakhir: ' + esc(Fmt.tgl(terakhir.waktu.slice(0, 10))) + ' ' + esc(terakhir.waktu.slice(11, 16)) + ' · ' + esc(terakhir.oleh || '') : 'Belum ada cadangan') + '</b>' +
        '<small>Otomatis ' + esc(String(c.jadwal || '').toLowerCase()) + ' · menyimpan ' + c.simpan + ' cadangan terakhir (± 3 bulan), yang lebih lama dibuang ke Sampah Drive.</small></div></div>' +
        (c.cadangan.length ? '<div class="daftar cad-daftar">' + c.cadangan.map(function (x, i) {
          return '<div class="daftar-i"><span class="cad-no">' + (i + 1) + '</span><div class="tengah"><b class="kecil">' + esc(x.nama) + '</b><small>' + esc(Fmt.tgl(String(x.waktu).slice(0, 10))) + ' · ' + esc(String(x.waktu).slice(11, 16)) + (x.oleh ? ' · ' + esc(x.oleh) : '') + '</small></div>' +
            (x.url ? '<button class="btn kecil hantu" data-salin-id="' + esc(x.id) + '" title="Salin ID untuk pemulihan">' + ik('copy', 's') + '<span class="sembunyi-hp">Salin ID</span></button><a class="btn kecil" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + ik('external-link', 's') + '<span class="sembunyi-hp">Buka</span></a>'
              : '<span class="chip">Contoh demo</span>') + '</div>';
        }).join('') + '</div>' : '<div class="kosong kecil">' + ik('cloud') + 'Belum ada cadangan. Tekan "Cadangkan sekarang".</div>') +
        '<details class="panduan-lipat"><summary>' + ik('rotate-ccw', 's') + ' Cara memulihkan database dari cadangan</summary><ol>' +
        '<li>Tekan <b>Salin ID</b> pada cadangan yang ingin dipakai (atau buka cadangannya lalu salin alamatnya).</li>' +
        '<li>Buka proyek <b>Apps Script</b> backend → ikon roda gigi <b>Setelan proyek</b> → <b>Properti skrip</b> → <b>Tambahkan properti skrip</b>.</li>' +
        '<li>Isi nama <code>PULIHKAN_DARI</code>, tempel ID tadi sebagai nilai, lalu <b>Simpan properti skrip</b>.</li>' +
        '<li>Kembali ke <b>Editor</b>, buka berkas <code>Cadangan.gs</code>, pilih fungsi <code>gunakanCadangan</code>, tekan <b>Jalankan</b>.</li>' +
        '<li>Aplikasi langsung memakai salinan cadangan. Database lama <b>tidak dihapus</b> (ID-nya tersimpan di <code>SPREADSHEET_ID_SEBELUM</code>), jadi bisa dikembalikan dengan cara yang sama.</li></ol>' +
        '<p class="redup kecil">Transaksi setelah waktu cadangan tidak ikut. Pulihkan hanya bila database rusak atau terhapus.</p></details></div>' +
        // ---- Arsip
        '<div class="kartu" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('history', 's') + ' Arsip data lama</h3><div class="sub">Transaksi, resep, log stok, dan log audit lebih dari ' + A.bulan + ' bulan dipindah ke spreadsheet terpisah per tahun agar aplikasi tetap cepat.</div></div></div>' +
        '<div class="stat-mini" style="margin-bottom:14px"><div><small>Batas arsip saat ini</small><b>' + (A.batas ? 'sebelum ' + esc(Fmt.tgl(A.batas)) : 'Belum pernah') + '</b></div>' +
        '<div><small>Arsip berikutnya</small><b>data sebelum ' + esc(Fmt.tgl(A.batasBerikut)) + '</b></div><div><small>Jadwal</small><b style="font-size:.95rem">Otomatis tiap awal bulan, setelah cadangan</b></div></div>' +
        (A.daftar && A.daftar.length ? '<div class="daftar" style="margin-bottom:12px">' + A.daftar.map(function (x) {
          return '<div class="daftar-i">' + ik('database', 's') + '<div class="tengah"><b class="kecil">Arsip ' + x.tahun + '</b><small>Spreadsheet "ALAMIN POS — Arsip ' + x.tahun + '"</small></div>' + (x.url ? '<a class="btn kecil" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + ik('external-link', 's') + 'Buka</a>' : '') + '</div>';
        }).join('') + '</div>' : '') +
        '<p class="kecil redup" style="margin-bottom:12px">Dashboard, grafik, dan laporan ringkasan tetap lengkap karena rekap harian tidak diarsipkan. Laporan rinci (per transaksi, golongan khusus) membaca arsip otomatis. Struk lama tetap ada di spreadsheet arsip.</p>' +
        '<div id="hasilArsip"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-aksi="periksaArsip">' + ik('search', 's') + 'Periksa data lama</button></div></div>' +
        // ---- Lain-lain
        '<div class="kartu" style="margin-top:var(--gap)"><div class="baris-atur"><div class="ket"><b>Segarkan cache server</b><small>Pakai setelah Anda mengedit data langsung di Google Sheets agar aplikasi membaca data terbaru.</small></div><button class="btn" data-aksi="cache">' + ik('refresh-cw', 's') + 'Segarkan</button></div>' +
        (API.demo() ? '<div class="baris-atur"><div class="ket"><b>Kembalikan data demo di perangkat ini</b><small>Menghapus perubahan uji coba (pengguna, pengaturan, logo) yang tersimpan di peramban ini.</small></div><button class="btn" data-aksi="resetDemo">' + ik('rotate-ccw', 's') + 'Kembalikan</button></div>' : '') +
        '</div>' +
        '<div class="kartu" style="margin-top:var(--gap);border-color:var(--bahaya-l)"><div class="kartu-kepala"><div><h3 style="color:var(--bahaya)">' + ik('triangle-alert', 's') + ' Hapus data demo</h3><div class="sub">Lakukan sekali sebelum apotek mulai memakai aplikasi sungguhan.</div></div></div>' +
        '<p class="kecil">Menghapus semua data contoh (berawalan <code>d-</code>): produk, batch, transaksi 75 hari, pelanggan, supplier, faktur, pengeluaran, shift, dan akun kasir demo beserta PIN-nya. ' +
        'Pengaturan toko, tampilan, akun Anda, dan log audit <b>tidak</b> terhapus. Tindakan ini tidak bisa dibatalkan.</p>' +
        '<div style="margin-top:14px"><button class="btn bahaya" data-aksi="hapusDemo">' + ik('trash-2', 's') + 'Hapus data demo…</button></div></div>' +
        '<div class="kartu" id="kartuKosong" style="margin-top:var(--gap);border-color:var(--bahaya-l)"><div class="kartu-kepala"><div><h3 style="color:var(--bahaya)">' + ik('triangle-alert', 's') + ' Kosongkan data (mulai dari nol)</h3><div class="sub">Untuk membersihkan hasil coba-coba sebelum apotek mulai berjualan.</div></div></div>' +
        '<p class="kecil">Berbeda dengan Hapus data demo, ini menghapus <b>semua isi</b>, termasuk yang Anda input sendiri. Pilih yang mau dikosongkan:</p>' +
        '<label class="im-saklar"><span><b>Transaksi dan keuangan</b><small>Penjualan, resep, shift, piutang, pengeluaran, faktur PBF, surat pesanan, kas & bank, opname, kartu stok. Angka dashboard kembali 0, dan saldo awal kas diisi ulang.</small></span><span class="saklar"><input type="checkbox" checked disabled><span></span></span></label>' +
        '<label class="im-saklar"><span><b>Obat dan stok</b><small>Semua produk, harga, satuan, batch, stok, dan kategori.</small></span><span class="saklar"><input type="checkbox" id="ksObat"><span></span></span></label>' +
        '<label class="im-saklar"><span><b>Pelanggan dan supplier</b><small>Semua data pelanggan dan PBF.</small></span><span class="saklar"><input type="checkbox" id="ksKontak"><span></span></span></label>' +
        '<p class="kecil redup">Akun, PIN, pengaturan toko, tampilan, diskon, pajak, dan log audit tetap ada. Database dicadangkan otomatis lebih dulu.</p>' +
        '<div style="margin-top:14px"><button class="btn bahaya" data-aksi="kosongkan">' + ik('trash-2', 's') + 'Kosongkan…</button></div></div>';
      ctx.aksi('cadangkan', function (e, t) {
        Form.sibuk(t, true, 'Menyalin database…');
        T('cadangan.buat', {}, { sesudah: [['cadangan.info', {}]] }).then(function (r) {
          Form.sibuk(t, false); Toast.sukses('Cadangan dibuat: ' + r.nama + (r.dibuang ? ' · ' + r.dibuang + ' cadangan lama dibuang' : '')); Router.muatUlang();
        }).catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
      });
      ctx.on('click', '[data-salin-id]', function (e, t) {
        var id = t.dataset.salinId;
        Promise.resolve().then(function () { return navigator.clipboard.writeText(id); }).then(function () { Toast.sukses('ID cadangan disalin. Tempel sebagai nilai PULIHKAN_DARI.'); })
          .catch(function () { Modal.buka({ judul: 'ID cadangan', isi: '<p class="kecil">Salin ID ini:</p><input class="input" readonly value="' + esc(id) + '" onfocus="this.select()">', kaki: '<button class="btn utama" data-tutup>Tutup</button>' }); });
      });
      ctx.aksi('periksaArsip', function (e, t) {
        Form.sibuk(t, true, 'Memeriksa…');
        API.panggil('arsip.periksa', {}, { ulang: false }).then(function (r) {
          Form.sibuk(t, false);
          var el = $('#hasilArsip', w), label = { Transaksi: 'Transaksi', Detail_Transaksi: 'Detail transaksi', Resep: 'Resep', Log_Stok: 'Log stok', Log_Audit: 'Log audit' };
          if (!r.total) { el.innerHTML = '<div class="peringatan sukses" style="margin-bottom:12px">' + ik('circle-check', 's') + '<div><b>Tidak ada data yang perlu diarsipkan.</b><small>Semua data masih di bawah ' + A.bulan + ' bulan (batas: sebelum ' + esc(Fmt.tgl(r.batas)) + ').</small></div></div>'; return; }
          el.innerHTML = '<div class="peringatan waspada" style="margin-bottom:12px">' + ik('info', 's') + '<div><b>' + Fmt.angka(r.total) + ' baris sebelum ' + esc(Fmt.tgl(r.batas)) + ' siap diarsipkan</b><small>' +
            Object.keys(r.tab).filter(function (k) { return r.tab[k]; }).map(function (k) { return esc(label[k] || k) + ' ' + Fmt.angka(r.tab[k]); }).join(' · ') +
            '. Cadangan dibuat dulu bila yang terakhir lebih dari 24 jam.</small></div></div><button class="btn utama" data-aksi="jalankanArsip" style="margin-bottom:12px">' + ik('history', 's') + 'Arsipkan sekarang…</button>';
        }).catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
      });
      ctx.aksi('jalankanArsip', function (e, t) {
        Modal.konfirmasi({ judul: 'Arsipkan data lama?', pesan: 'Baris lama dipindah ke spreadsheet arsip per tahun dan dihapus dari database utama. Laporan tetap bisa membacanya.', ketik: 'ARSIPKAN', ya: 'Arsipkan' }).then(function (teks) {
          if (!teks) return;
          Form.sibuk(t, true, 'Mengarsipkan…');
          T('arsip.jalankan', { konfirmasi: teks }, { sesudah: [['cadangan.info', {}]] }).then(function (r) {
            Toast.sukses(Fmt.angka(r.total) + ' baris diarsipkan' + (r.sisa ? '. Sisanya dilanjutkan otomatis.' : '.')); Router.muatUlang();
          }).catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
        });
      });
      ctx.aksi('cache', function (e, t) { Form.sibuk(t, true, 'Menyegarkan…'); T('monitor.segarkan', {}).then(function () { Form.sibuk(t, false); Data.hapusSemua(); Toast.sukses('Cache server dibersihkan.'); }).catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); }); });
      ctx.aksi('resetDemo', function () { Modal.konfirmasi({ judul: 'Kembalikan data demo?', pesan: 'Perubahan uji coba di perangkat ini akan hilang dan Anda perlu masuk lagi.', ya: 'Kembalikan' }).then(function (ya) { if (ya) { Sesi.hapus(); DemoServer.reset(); } }); });
      ctx.aksi('kosongkan', function (e, t) {
        var obat = $('#ksObat', w).checked, kontak = $('#ksKontak', w).checked;
        if (navigator.onLine === false) { Toast.galat('Perlu internet untuk mengosongkan data.'); return; }
        Form.sibuk(t, true, 'Menghitung…');
        Promise.resolve().then(function () {
          var sisa = Antrean.daftar.length; if (sisa > 0) throw new Error('Masih ada ' + sisa + ' data yang belum terkirim di perangkat ini. Tunggu sampai Tersinkron.');
          return API.panggil('data.isi', {}, { diam: true });
        }).then(function (d) {
          Form.sibuk(t, false);
          var A = [[d.transaksi, 'transaksi'], [d.shift, 'shift'], [d.faktur, 'faktur PBF'], [d.pengeluaran, 'pengeluaran'], [d.kas, 'catatan kas'], [d.piutang, 'piutang']].concat(obat ? [[d.obat, 'obat'], [d.batch, 'batch']] : [], kontak ? [[d.pelanggan, 'pelanggan'], [d.supplier, 'supplier']] : []).filter(function (x) { return x[0]; }).map(function (x) { return Fmt.angka(x[0]) + ' ' + x[1]; });
          return Modal.konfirmasi({ judul: 'Kosongkan data?', pesan: (A.length ? 'Yang akan dihapus: ' + A.join(', ') + '.' : 'Tidak ada transaksi. Kartu stok akan dimulai dari awal.') + (d.shiftBuka ? ' Ada ' + d.shiftBuka + ' shift yang masih terbuka dan ikut terhapus.' : '') + (obat ? '' : ' Stok obat tetap seperti sekarang.'), ketik: 'KOSONGKAN', ya: 'Kosongkan', bahaya: true });
        }).then(function (teks) {
          if (!teks) return;
          Form.sibuk(t, true, 'Mencadangkan…');
          return API.panggil('cadangan.buat', {}, { batasMs: 180000 }).then(function () {
            t.lastChild.textContent = 'Mengosongkan…';
            return T('data.kosongkan', { konfirmasi: teks, obat: obat, kontak: kontak }, { sesudah: [['auth.boot', {}]], lengkap: true, batasMs: 180000 });
          }).then(function (res) { segarkanBoot(res); Data.hapusSemua(); return Katalog.sinkron(true); }).then(function () { Form.sibuk(t, false); Toast.sukses('Data sudah dikosongkan.'); Router.muatUlang(); });
        }).catch(function (er) { Form.sibuk(t, false); Toast.galat(/Aksi tidak dikenal/.test(er.message) ? 'Server belum diperbarui. Ikuti Panduan Pembaruan bagian server dulu.' : er.message); });
      });
      ctx.aksi('hapusDemo', function () {
        Modal.konfirmasi({ judul: 'Hapus semua data demo?', pesan: 'Semua data contoh akan dihapus permanen dari database.', ketik: 'HAPUS DATA DEMO', ya: 'Hapus permanen', bahaya: true }).then(function (teks) {
          if (!teks) return;
          T('data.hapusDemo', { konfirmasi: teks }, { sesudah: [['auth.boot', {}]], lengkap: true }).then(function (res) {
            segarkanBoot(res); Toast.sukses('Data demo terhapus. Aplikasi siap diisi data apotek Anda.');
          }).catch(function (er) { Toast.galat(er.message); });
        });
      });
    });
  };


  /* ---------- Impor dari Excel (v1.11.0) — skripnya diunduh saat dibuka ---------- */
  BAGIAN.impor = function (ctx, w) {
    return Promise.all(['js/logika/impor.js', 'js/hal/baca-excel.js', 'js/hal/ekspor.js', 'js/hal/impor.js'].map(function (s) { return Skrip.muat(s); })).then(function () { if (!ctx.basi()) Impor.render(ctx, w); });
  };

  /* ---------- Notifikasi WA & email (Tahap 6) ---------- */
  BAGIAN.notifikasi = function (ctx, w) {
    return Q('notif.info', {}).then(function (n) {
      if (ctx.basi()) return;
      var S = n.setelan, ST = { terkirim: 'sukses', gagal: 'bahaya', antri: 'waspada', proses: 'info' };
      w.innerHTML = kepala('Notifikasi', 'Kabar langsung ke HP & laptop, dan ringkasan mingguan lewat email atau WhatsApp: stok menipis/habis, obat mendekati kedaluwarsa (H-90, H-60, H-30), faktur PBF jatuh tempo, dan Surat Pesanan yang menunggu persetujuan.') +
        '<div class="kartu" id="kPush" style="margin-bottom:var(--gap)"></div>' +
        '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('calendar-clock', 's') + ' Ringkasan mingguan</h3><div class="sub">' + esc(n.jadwal) + ' · berikutnya <b>' + esc(Fmt.tgl(n.berikut.slice(0, 10))) + ' ' + esc(n.berikut.slice(11)) + '</b></div></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-aksi="pratinjau">' + ik('eye', 's') + 'Pratinjau</button><button class="btn utama" data-aksi="kirim">' + ik('send', 's') + 'Kirim sekarang</button></div></div>' +
        '<div class="stat-mini"><div><small>Terakhir terkirim</small><b style="font-size:.95rem">' + (n.terakhir ? esc(Fmt.tgl(n.terakhir.waktu.slice(0, 10)) + ' ' + n.terakhir.waktu.slice(11)) : 'Belum pernah') + '</b>' + (n.terakhir ? '<span class="mini redup">' + esc(n.terakhir.n + ' pesan · ' + n.terakhir.oleh) + '</span>' : '') + '</div>' +
        '<div><small>Sisa kuota email hari ini</small><b style="font-size:.95rem">' + (n.kuotaEmail == null ? '-' : Fmt.angka(n.kuotaEmail)) + '</b><span class="mini redup">Gmail akun pemilik</span></div>' +
        '<div><small>Antrean</small><b style="font-size:.95rem">' + n.antri + ' pesan</b><span class="mini redup">dikirim pemicu tiap 5 menit</span></div></div>' +
        (n.demo ? '<p class="mini redup" style="margin-top:10px">' + ik('info', 's') + ' Mode demo: pesan tidak benar-benar dikirim; antrean langsung ditandai terkirim.</p>' : '') + '</div>' +
        '<form class="kartu" id="fNotif" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('bell-ring', 's') + ' Kanal & penerima</h3><div class="sub">Pesan hanya untuk pemilik/apoteker, tidak ke pelanggan.</div></div></div>' +
        saklar('email', ik('mail', 's') + ' Email (Gmail)', 'Dikirim dari akun Google pemilik Apps Script. Kuota gratis ±100 email/hari.', S.email) +
        medan('emailKe', 'Email penerima (pisahkan koma, maks. 5)', S.emailKe, { ph: n.emailOwner.length ? 'Kosong = akun Owner: ' + n.emailOwner.join(', ') : 'mis. apoteker@gmail.com', maks: 300 }) +
        saklar('wa', ik('message-circle', 's') + ' WhatsApp (Fonnte)', n.waToken ? 'Token Fonnte tersimpan: <code>' + esc(n.waSamar) + '</code>' : '<span style="color:var(--waspada)">Token Fonnte belum diisi — <a href="#/pengaturan/integrasi" style="text-decoration:underline">isi di Integrasi</a>.</span>', S.wa) +
        medan('waKe', 'Nomor WhatsApp penerima (pisahkan koma, maks. 5)', S.waKe, { ph: 'mis. 0812xxxxxxxx', maks: 120, tipe: 'tel' }) +
        '<div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn utama" type="submit">' + ik('save', 's') + 'Simpan</button></div></form>' +
        '<div class="kartu" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('zap', 's') + ' Uji kirim</h3><div class="sub">Kirim satu pesan pendek untuk memastikan kanal siap.</div></div></div>' +
        '<div class="uji-notif"><select class="input" id="ujiKanal"><option value="email">Email</option><option value="wa">WhatsApp</option></select><input class="input" id="ujiKe" placeholder="alamat email / nomor WA" value="' + esc(n.emailOwner[0] || '') + '"><button class="btn" data-aksi="uji">' + ik('send', 's') + 'Kirim uji</button></div><div id="ujiHasil"></div></div>' +
        '<div class="kartu" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('history', 's') + ' Riwayat pengiriman</h3><div class="sub">40 pesan terakhir · tujuan disamarkan</div></div></div>' +
        (n.riwayat.length ? '<div class="tabel-wadah"><table class="tabel"><thead><tr><th>Waktu</th><th>Kanal</th><th>Tujuan</th><th>Jenis</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>' + n.riwayat.map(function (r) {
          return '<tr><td class="mini">' + esc(r.dikirim || r.dibuat) + '</td><td>' + ik(r.kanal === 'wa' ? 'message-circle' : 'mail', 's') + '</td><td class="mini">' + esc(r.tujuan) + '</td><td class="mini">' + esc(r.event) + '</td>' +
            '<td><span class="chip ' + (ST[r.status] || '') + '">' + esc(r.status) + (r.percobaan > 1 ? ' · ' + r.percobaan + 'x' : '') + '</span></td><td class="mini redup">' + esc(r.galat || r.respon || '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="kosong kecil">' + ik('bell') + 'Belum ada pesan.</div>') + '</div>';
      ctx.nanti(function () { Push.kartu($('#kPush', w)); });
      var f = $('#fNotif', w);
      f.onsubmit = function (e) {
        e.preventDefault();
        simpanForm(f, f.querySelector('[type=submit]'), 'notif.simpan', { email: f.email.checked, wa: f.wa.checked, emailKe: f.emailKe.value, waKe: f.waKe.value }, [['notif.info', {}]], 'Setelan notifikasi tersimpan.')
          .then(function () { Router.muatUlang(); }).catch(function () { });
      };
      $('#ujiKanal', w).onchange = function () { $('#ujiKe', w).value = this.value === 'wa' ? (S.waKe.split(',')[0] || '').trim() : (n.emailOwner[0] || ''); $('#ujiKe', w).placeholder = this.value === 'wa' ? '0812xxxxxxxx' : 'nama@gmail.com'; };
      function hasilKirim(r) {
        return '<div class="daftar" style="margin-top:10px">' + r.hasil.map(function (h) {
          return '<div class="daftar-i">' + ik(h.ok ? 'circle-check' : 'circle-alert', 's') + '<div class="tengah"><b class="kecil">' + (h.kanal === 'wa' ? 'WhatsApp' : 'Email') + ' · ' + esc(h.tujuan) + '</b><small>' + esc(h.pesan) + '</small></div><span class="chip ' + (h.ok ? 'sukses' : 'bahaya') + '">' + (h.ok ? 'Terkirim' : 'Gagal') + '</span></div>';
        }).join('') + '</div>';
      }
      ctx.aksi('uji', function (e, t) {
        Form.sibuk(t, true, 'Mengirim…');
        T('notif.kirim', { jenis: 'uji', kanal: $('#ujiKanal', w).value, tujuan: $('#ujiKe', w).value }, { sesudah: [['notif.info', {}]] }).then(function (r) {
          Form.sibuk(t, false); $('#ujiHasil', w).innerHTML = hasilKirim(r); if (r.terkirim) Toast.sukses('Pesan uji terkirim.'); else Toast.galat('Pesan uji gagal: ' + (r.hasil[0] || {}).pesan);
        }).catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
      });
      ctx.aksi('kirim', function (e, t) {
        Modal.konfirmasi({ judul: 'Kirim ringkasan sekarang?', pesan: 'Ringkasan minggu ini dikirim ke semua penerima yang aktif. Jadwal Senin pagi tetap berjalan.', ya: 'Kirim' }).then(function (ya) {
          if (!ya) return;
          Form.sibuk(t, true, 'Mengirim…');
          T('notif.kirim', { jenis: 'ringkasan' }, { sesudah: [['notif.info', {}]] }).then(function (r) {
            Form.sibuk(t, false); Toast[r.gagal ? 'galat' : 'sukses'](r.terkirim + ' dari ' + r.n + ' pesan terkirim' + (r.lewati.length ? ' · ' + r.lewati.join('; ') : '') + '.');
            Router.muatUlang();
          }).catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
        });
      });
      ctx.aksi('pratinjau', function (e, t) {
        Form.sibuk(t, true, 'Menyusun…');
        API.panggil('notif.pratinjau', {}, { baca: true }).then(function (p) {
          Form.sibuk(t, false);
          Modal.buka({
            judul: 'Pratinjau ringkasan mingguan', lebar: true,
            isi: '<div class="seg-skala" style="margin-bottom:12px" id="prSeg"><button type="button" class="aktif" data-v="email">Email</button><button type="button" data-v="wa">WhatsApp</button></div>' +
              '<div id="prEmail"><div class="mini redup" style="margin-bottom:6px">Subjek: <b>' + esc(p.subjek) + '</b></div><iframe class="pr-email" sandbox="" title="Pratinjau email"></iframe></div>' +
              '<div id="prWa" hidden><div class="pr-wa"><div class="pr-wa-gelembung">' + esc(p.teks).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_([^_\n]+)_/g, '<i>$1</i>') + '</div></div></div>',
            kaki: '<button class="btn" data-tutup>Tutup</button>',
            saatBuka: function (lp) {
              lp.querySelector('.pr-email').srcdoc = '<!doctype html><meta charset="utf-8"><body style="margin:0;padding:12px;background:#F3F4F6">' + p.html + '</body>';
              lp.querySelector('#prSeg').onclick = function (ev) { var b = ev.target.closest('[data-v]'); if (!b) return; $$('#prSeg button', lp).forEach(function (x) { x.classList.toggle('aktif', x === b); }); lp.querySelector('#prEmail').hidden = b.dataset.v !== 'email'; lp.querySelector('#prWa').hidden = b.dataset.v !== 'wa'; };
            }
          });
        }).catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
      });
    });
  };

  /* ---------- Surat Pesanan: apoteker PJ, PIN, nomor (Tahap 6) ---------- */
  BAGIAN.sp = function (ctx, w) {
    return Promise.all([Q('sp.opsi', {}), Skrip.muat('js/hal/suratpesanan.js')]).then(function (h) {
      if (ctx.basi()) return;
      var O = h[0], S = O.setelan, ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
      function contoh(fm) { var t = Fmt.hariIni(); return String(fm || '').replace(/\{no\}/g, '001').replace(/\{kode\}/g, 'SP-PF').replace(/\{bln\}/g, ROM[+t.slice(5, 7) - 1]).replace(/\{bulan\}/g, t.slice(5, 7)).replace(/\{thn\}/g, t.slice(0, 4)); }
      w.innerHTML = kepala('Surat Pesanan', 'SP Reguler, Prekursor, dan OOT ke PBF. SP disetujui apoteker penanggung jawab dengan PIN, lalu dicetak ber-QR dan ditandatangani basah + stempel.') +
        '<form class="kartu" id="fSPset"><div class="kartu-kepala"><div><h3>' + ik('badge-check', 's') + ' Apoteker penanggung jawab</h3><div class="sub">Hanya akun ini yang bisa menyetujui SP.</div></div></div>' +
        medan('apotekerId', 'Akun apoteker penanggung jawab', S.apotekerId, { pilihan: [['', '— Pilih akun Owner/Apoteker —']].concat(O.kandidatPJ.map(function (u) { return [u.id, u.nama + (u.email ? ' · ' + u.email : '')]; })) }) +
        '<div class="baris-2"><div class="medan"><label>Nama apoteker di SP</label><input class="input" value="' + esc(S.apoteker) + '" disabled><div class="bantu">Dari <a href="#/pengaturan/toko">Toko & Identitas</a></div></div>' +
        '<div class="medan"><label>Nomor SIPA</label><input class="input" value="' + esc(S.sipa) + '" disabled><div class="bantu">Dari <a href="#/pengaturan/toko">Toko & Identitas</a></div></div></div>' +
        '<div class="baris-2">' + medan('hp', 'Telepon apoteker (dicetak di SP)', S.hp, { tipe: 'tel', maks: 20, ph: '0812xxxxxxxx' }) + medan('kota', 'Kota pada tanggal SP', S.kota, { maks: 40, ph: 'mis. Jakarta Selatan' }) + '</div>' +
        medan('format', 'Format nomor SP', S.format, { maks: 60, bantu: 'Kode: <code>{no}</code> urut 3 angka (per jenis per tahun) · <code>{kode}</code> SP / SP-PF / SP-OOT · <code>{bln}</code> bulan Romawi · <code>{bulan}</code> 01–12 · <code>{thn}</code> tahun. Contoh: <b id="fmContoh">' + esc(contoh(S.format)) + '</b>' }) +
        '<div style="display:flex;justify-content:flex-end"><button class="btn utama" type="submit">' + ik('save', 's') + 'Simpan</button></div></form>' +
        '<div class="kartu" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('lock', 's') + ' PIN persetujuan</h3><div class="sub">6 angka, terpisah dari login. Disimpan sebagai hash di Script Properties.</div></div></div>' +
        (!O.pj ? '<p class="kecil redup">Pilih apoteker penanggung jawab dulu.</p>' : O.sayaPJ ?
          '<div class="baris-atur"><div class="ket"><b>' + (O.pinAda ? 'PIN persetujuan sudah diatur' : 'PIN belum diatur') + '</b><small>' + (O.pinAda ? 'Ganti PIN bila ada orang lain yang mengetahuinya. 5× salah → dikunci 15 menit.' : 'Buat PIN agar Anda bisa menyetujui Surat Pesanan.') + '</small></div><button class="btn ' + (O.pinAda ? '' : 'utama') + '" data-aksi="pin">' + ik('key-round', 's') + (O.pinAda ? 'Ganti PIN' : 'Buat PIN') + '</button></div>' :
          '<div class="baris-atur"><div class="ket"><b>Diatur oleh ' + esc(O.pj.nama) + '</b><small>PIN hanya bisa dibuat oleh apoteker penanggung jawab saat masuk dengan akunnya. Bila PIN terlupa, hapus di sini lalu PJ membuat PIN baru.</small></div><button class="btn bahaya" data-aksi="resetPin">' + ik('rotate-ccw', 's') + 'Hapus PIN PJ</button></div>') + '</div>' +
        '<div class="kartu" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('info', 's') + ' Alur & kelengkapan SP</h3></div></div><ol class="panduan-ol">' +
        '<li>Supplier › <b>Surat Pesanan</b> › <b>+ Surat Pesanan</b>: pilih jenis & PBF, ketik obat dan jumlahnya.</li>' +
        '<li><b>Ajukan</b> → apoteker PJ membuka SP, memeriksa, lalu <b>Setujui</b> dengan PIN. Nomor urut, tanggal, dan kode QR diberikan saat itu; isi SP tidak bisa diubah lagi.</li>' +
        '<li><b>Cetak PDF</b> (SP Prekursor/OOT disarankan rangkap 3), tanda tangani basah dan beri stempel, kirim ke PBF.</li>' +
        '<li>PBF bisa memindai QR untuk melihat isi SP asli & statusnya (asli / dibatalkan) tanpa login.</li>' +
        '<li>Saat barang datang: buka SP › <b>Terima barang</b> → formulir stok masuk & faktur terisi dari SP; SP menjadi "Barang diterima".</li></ol>' +
        '<p class="mini redup">Isi SP Prekursor/OOT memuat: nomor & tanggal, nama/alamat/izin sarana, nama apoteker + SIPA, PBF tujuan, nama obat, zat aktif, bentuk sediaan, kekuatan, isi kemasan, jumlah angka & huruf, tanda tangan & stempel. Pastikan sesuai ketentuan BPOM terbaru bersama apoteker penanggung jawab.</p></div>';
      var f = $('#fSPset', w);
      f.format.oninput = function () { $('#fmContoh', w).textContent = contoh(f.format.value); };
      f.onsubmit = function (e) {
        e.preventDefault();
        simpanForm(f, f.querySelector('[type=submit]'), 'sp.setelan.simpan', { apotekerId: f.apotekerId.value, hp: f.hp.value, kota: f.kota.value, format: f.format.value }, [['sp.opsi', {}]], 'Setelan Surat Pesanan tersimpan.')
          .then(function () { Router.muatUlang(); }).catch(function () { });
      };
      ctx.aksi('pin', function () { SuratPesanan.aturPin(O, function () { Router.muatUlang(); }); });
      ctx.aksi('resetPin', function () {
        Modal.konfirmasi({ judul: 'Hapus PIN persetujuan ' + O.pj.nama + '?', pesan: 'Apoteker penanggung jawab harus membuat PIN baru sebelum bisa menyetujui SP lagi.', ya: 'Hapus PIN', bahaya: true }).then(function (ya) {
          if (ya) T('sp.pin.reset', {}, { sesudah: [['sp.opsi', {}]] }).then(function () { Toast.sukses('PIN persetujuan dihapus.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); });
        });
      });
    });
  };

  /* ---------- Harga golongan, tempo piutang, lokasi barang masuk (Tahap 7) ---------- */
  BAGIAN.niaga = function (ctx, w) {
    return Q('niaga.setelan', {}).then(function (d) {
      if (ctx.basi()) return;
      var contoh = 10000;
      w.innerHTML = kepala('Harga Jual & Piutang', 'Nama 4 harga jual dan penjualan yang memakainya, potongan untuk golongan pelanggan, tempo piutang, serta lokasi barang masuk.') +
        '<form id="fNiaga">' + (d.harga ? '<div class="kartu" style="margin-bottom:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('tag', 's') + ' 4 harga jual</h3><div class="sub">Tiap satuan obat bisa punya 4 harga. Di Kasir, harganya berganti sendiri mengikuti jenis penjualan.</div></div></div><div class="harga-atur">' +
          d.harga.map(function (h) { return '<div class="ha-i"><span class="ha-no">' + h.no + '</span><div class="medan"><label>Nama harga</label><input class="input" data-hn="' + h.no + '" maxlength="20" value="' + esc(h.nama) + '"></div><div class="medan"><label>Dipakai untuk</label>' +
            (h.no === 1 ? '<input class="input" value="Umum (harga dasar)" disabled>' : '<select class="input" data-ht="' + h.no + '"><option value="">Dipilih sendiri di Kasir</option>' + d.tipe.filter(function (t) { return t !== 'Umum'; }).map(function (t) { return '<option' + (t === h.tipe ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>') + '</div></div>'; }).join('') +
          '</div><p class="bantu" style="margin-top:8px">Harga 2, 3, atau 4 yang belum diisi di sebuah obat otomatis memakai Harga 1.</p></div>' : '') + '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('percent', 's') + ' Potongan harga per golongan pelanggan</h3><div class="sub">Berlaku otomatis di Kasir saat pelanggan golongan ini dipilih. Kosongkan atau 0 = tanpa potongan umum.</div></div></div>' +
        '<div class="gol-atur">' + d.golongan.map(function (g) {
          var v = d.persen[g] || '';
          return '<div class="medan"><label>' + esc(g) + '</label><div class="input-akhir"><input class="input angka" name="persen_' + esc(g) + '" data-gol="' + esc(g) + '" type="number" min="0" max="99" step="0.5" inputmode="decimal" value="' + v + '" placeholder="0"><span>%</span></div>' +
            '<div class="bantu" data-contoh="' + esc(g) + '"></div><div class="galat-medan"></div></div>';
        }).join('') + '</div>' +
        '<ul class="panduan-ol kecil" style="margin-top:6px"><li><b>Harga khusus per produk</b> (mis. Grosir Rp 4.300/strip) diatur di Inventori › Ubah produk › <b>Harga grosir & golongan</b>, dan mengalahkan potongan % di sini bila lebih murah.</li>' +
        '<li><b>Harga grosir</b> (beli banyak, mis. ≥10 strip) juga diatur per produk dan berlaku untuk semua pembeli.</li><li>Bila beberapa aturan berlaku sekaligus, kasir otomatis memakai <b>harga termurah</b>.</li>' +
        '<li>Golongan pelanggan diubah di menu Pelanggan. Kasir tidak bisa mengubah golongan yang memberi harga khusus.</li></ul></div>' +
        '<div class="kartu" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('hand-coins', 's') + ' Piutang (bon) pelanggan</h3><div class="sub">Hanya Owner/Admin yang bisa mencatat penjualan piutang di Kasir.</div></div></div>' +
        '<div class="baris-2">' + medan('tempo', 'Tempo bawaan (hari)', d.tempo, { tipe: 'number', extra: ' min="0" max="365" inputmode="numeric"', bantu: 'Jatuh tempo = tanggal transaksi + tempo. Bisa diganti per pelanggan (menu Pelanggan) dan per transaksi.' }) +
        '<div class="medan"><label>Penagihan</label><input class="input" value="Pengingat jatuh tempo di aplikasi" disabled><div class="bantu">Lencana di menu Pelanggan & notifikasi untuk piutang yang jatuh tempo ≤ 7 hari atau sudah lewat. Tidak mengirim WhatsApp ke pelanggan.</div></div></div></div>' +
        '<div class="kartu" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('box', 's') + ' Lokasi stok</h3><div class="sub">Kasir menjual dari Etalase. Bila etalase kurang, penjualan tetap jalan dan stok diambil dari Gudang (ditandai untuk dipindah).</div></div></div>' +
        medan('lokasi', 'Barang masuk (input stok / faktur PBF) disimpan di', d.lokasi, { pilihan: [['gudang', 'Gudang'], ['etalase', 'Etalase']], bantu: 'Tetap bisa dipilih per penerimaan barang. Pindahkan ke etalase lewat Inventori › Mutasi Gudang ⇄ Etalase.' }) + '</div>' +
        '<div style="display:flex;justify-content:flex-end;margin-top:var(--gap)"><button class="btn utama" type="submit">' + ik('save', 's') + 'Simpan</button></div></form>';
      var f = $('#fNiaga', w);
      function contohkan() {
        $$('[data-gol]', f).forEach(function (i) {
          var p = +i.value || 0, el = f.querySelector('[data-contoh="' + i.dataset.gol + '"]');
          el.textContent = p > 0 && p < 100 ? 'Contoh: harga umum ' + Fmt.rp(contoh) + ' → ' + Fmt.rp(Math.round(contoh * (100 - p) / 100)) : 'Tanpa potongan umum (harga khusus per produk tetap berlaku).';
        });
      }
      f.addEventListener('input', contohkan); contohkan();
      f.onsubmit = function (e) {
        e.preventDefault();
        var persen = {}; $$('[data-gol]', f).forEach(function (i) { if (i.value.trim() !== '') persen[i.dataset.gol] = +i.value; });
        var harga = d.harga ? d.harga.map(function (h) { var t = f.querySelector('[data-ht="' + h.no + '"]'); return { nama: f.querySelector('[data-hn="' + h.no + '"]').value.trim(), tipe: h.no === 1 ? 'Umum' : t.value }; }) : undefined;
        simpanForm(f, f.querySelector('[type=submit]'), 'niaga.simpan', { harga: harga, persen: persen, tempo: f.tempo.value, lokasi: f.lokasi.value }, Katalog.sesudah().concat([['niaga.setelan', {}]]), 'Harga golongan & piutang tersimpan.')
          .then(function (res) { Katalog.terimaSesudah(res); }).catch(function () { });
      };
    });
  };

  /* ---------- Struk & pembayaran (Tahap 3) ---------- */
  /* Gambar untuk struk/QRIS: latar putih (logo transparan tidak berubah hitam), di bawah batas sel Sheets */
  function kompresStruk(url, maks) {
    return Gambar.muat(url).then(function (img) {
      var ukuran = maks || 260, hasil = '';
      for (var i = 0; i < 6; i++) {
        var w = img.naturalWidth || 300, h = img.naturalHeight || 300, k = Math.min(1, ukuran / Math.max(w, h)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        hasil = c.toDataURL('image/jpeg', 0.86 - i * 0.08);
        if (hasil.length < 44000) return hasil;
        ukuran = Math.round(ukuran * 0.85);
      }
      return hasil;
    });
  }
  function contohStruk(nama) {
    var c = { baris: [{ qty: 2, harga: 8500, diskon: null }, { qty: 1, harga: 45000, diskon: null }] }, h = CC.hitungKeranjang(c);
    return { no: 'INV-' + Fmt.hariIni().replace(/-/g, '') + '-K1-014', waktu: Fmt.sekarang(), kasir: nama, tipe: 'Umum', h: h, metode: 'tunai', bayar: 100000, kembali: 100000 - h.total,
      baris: [{ nama: 'Paracetamol 500 mg', satuan: 'Strip', qty: 2, harga: 8500, sub: 17000, dsk: 0 }, { nama: 'Vitamin C 1000 mg', satuan: 'Tube', qty: 1, harga: 45000, sub: 45000, dsk: 0 }] };
  }
  function saklar(nama, label, ket, nyala) { return '<div class="baris-atur"><div><b>' + label + '</b>' + (ket ? '<small>' + ket + '</small>' : '') + '</div><label class="saklar"><input type="checkbox" name="' + nama + '"' + (nyala ? ' checked' : '') + '><span></span></label></div>'; }

  /* ---------- Struk & printer (Tahap 3) ---------- */
  BAGIAN.struk = function (ctx, w) {
    return Promise.all([Q('pengaturan.get', {}), Skrip.muat('js/logika/hitung.js'), Skrip.muat('js/hal/struk.js')]).then(function (r) {
      if (ctx.basi()) return;
      var s = r[0], v = { logo: s.struk_logo_data || '', qr: s.struk_qr || '', kertas: String(s.struk_kertas) === '80' ? '80' : '58' };
      var ya = function (k) { return /^(ya|true|1)$/i.test(String(s[k])); };
      w.innerHTML = kepala('Struk & Printer', 'Informasi ini dicetak di setiap struk. Nama, alamat, SIA/SIPA, dan apoteker diambil dari <a href="#/pengaturan/toko" style="color:var(--p-tua);font-weight:600">Toko & Identitas</a>.') +
        '<div class="struk-atur"><form class="kartu" id="fStruk"><div class="kartu-kepala"><div><h3>Detail kepala & kaki struk</h3><div class="sub">Pratinjau di samping berubah langsung</div></div></div>' +
        '<div class="medan"><label>Logo struk</label><div class="unggah-baris"><img id="stLogo" class="unggah-pratinjau" alt=""><div style="flex:1;min-width:0"><b class="kecil" id="stLogoKet"></b><small class="redup" style="display:block">Disarankan logo kontras tinggi / hitam-putih. Dikompres otomatis.</small></div>' +
        '<label class="btn kecil">' + ik('upload', 's') + 'Unggah<input type="file" accept="image/*" id="stLogoF" hidden></label><button type="button" class="btn kecil hantu" id="stLogoX" title="Pakai logo aplikasi">' + ik('rotate-ccw', 's') + '</button></div></div>' +
        saklar('struk_logo', 'Cetak logo', 'Matikan bila printer lambat mencetak gambar.', ya('struk_logo')) +
        saklar('struk_tampil_sia', 'Tampilkan SIA, SIPA & apoteker', 'Sesuai data di Toko & Identitas.', ya('struk_tampil_sia')) +
        medan('struk_header', 'Baris tambahan di kepala (opsional)', s.struk_header, { maks: 120, ph: 'mis. Buka 07.00–22.00 · Melayani BPJS' }) +
        medan('struk_footer', 'Pesan kaki struk', String(s.struk_footer || '').replace(/\\n/g, '\n'), { area: true, baris: 3, maks: 300 }) +
        '<div class="medan"><label>QR di kaki struk (opsional)</label><div class="unggah-baris"><img id="stQr" class="unggah-pratinjau" alt=""><div style="flex:1;min-width:0"><b class="kecil" id="stQrKet"></b><small class="redup" style="display:block">QR ulasan Google, WhatsApp apotek, atau info lain.</small></div>' +
        '<label class="btn kecil">' + ik('upload', 's') + 'Unggah<input type="file" accept="image/*" id="stQrF" hidden></label><button type="button" class="btn kecil hantu" id="stQrX" title="Hapus QR">' + ik('trash-2', 's') + '</button></div></div>' +
        medan('struk_qr_label', 'Teks di bawah QR', s.struk_qr_label, { maks: 60 }) +
        '<div class="medan"><label>Ukuran kertas thermal</label><div class="pilih-kertas"><button type="button" data-kertas="58">' + ik('printer', 's') + '58 mm</button><button type="button" data-kertas="80">' + ik('printer', 's') + '80 mm</button></div></div>' +
        '<div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap"><button type="button" class="btn" id="stUji">' + ik('printer', 's') + 'Cetak uji coba</button><button class="btn utama" type="submit">' + ik('save', 's') + 'Simpan</button></div></form>' +
        '<div class="struk-pratinjau"><div class="kepala-kecil"><b>Pratinjau struk langsung</b><span class="chip p" id="stLebar"></span></div><div id="stKertas"></div></div></div>' +
        '<div class="kartu" style="margin-top:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('printer', 's') + ' Printer perangkat ini</h3><div class="sub">Setiap HP/tablet/PC kasir mengatur printernya sendiri (juga dari menu ☰ di layar kasir)</div></div></div><div id="stPrinter"></div></div>';
      var f = $('#fStruk', w);
      var setel = function () {
        var x = Form.nilai(f);
        return { kertas: +v.kertas, logo: f.struk_logo.checked, logoData: v.logo || s.logo_data || 'img/logo.png', header: x.struk_header, footer: x.struk_footer, tampilSia: f.struk_tampil_sia.checked,
          qr: v.qr, qrLabel: x.struk_qr_label, toko: { nama: s.nama_apotek, alamat: s.alamat, telepon: s.telepon, sia: s.no_sia, sipa: s.no_sipa, apoteker: s.apoteker } };
      };
      var tampil = function () {
        $('#stLogo', w).src = v.logo || s.logo_data || 'img/logo.png'; $('#stLogoKet', w).textContent = v.logo ? 'Logo khusus struk' : 'Memakai logo aplikasi';
        $('#stQr', w).src = v.qr || 'img/favicon.png'; $('#stQr', w).style.opacity = v.qr ? 1 : .25; $('#stQrKet', w).textContent = v.qr ? 'QR terpasang' : 'Belum ada QR';
        $$('[data-kertas]', w).forEach(function (b) { b.classList.toggle('aktif', b.dataset.kertas === v.kertas); });
        $('#stLebar', w).textContent = v.kertas + ' mm';
        var cols = Struk.kolom(v.kertas);
        $('#stKertas', w).innerHTML = Struk.html(Struk.susun(Struk.penjualan(contohStruk(Sesi.me.nama), setel()), cols), cols);
      };
      tampil();
      f.addEventListener('input', debounce(tampil, 120)); f.addEventListener('change', tampil);
      w.addEventListener('click', function (e) { var k = e.target.closest('[data-kertas]'); if (k) { v.kertas = k.dataset.kertas; tampil(); } });
      var unggah = function (inp, kunci, maks) {
        inp.addEventListener('change', function () {
          var file = inp.files[0]; if (!file) return;
          Gambar.baca(file).then(function (url) { return kompresStruk(url, maks); }).then(function (d) { v[kunci] = d; tampil(); }).catch(function (er) { Toast.galat(er.message); });
          inp.value = '';
        });
      };
      unggah($('#stLogoF', w), 'logo', 260); unggah($('#stQrF', w), 'qr', 300);
      $('#stLogoX', w).onclick = function () { v.logo = ''; tampil(); };
      $('#stQrX', w).onclick = function () { v.qr = ''; tampil(); };
      $('#stUji', w).onclick = function () { Struk.cetak(Struk.penjualan(contohStruk(Sesi.me.nama), setel()), v.kertas); };
      f.addEventListener('submit', function (e) {
        e.preventDefault(); var x = Form.nilai(f);
        simpanForm(f, f.querySelector('[type=submit]'), 'kasir.setelan.simpan', { data: { struk_logo: f.struk_logo.checked ? 'ya' : 'tidak', struk_tampil_sia: f.struk_tampil_sia.checked ? 'ya' : 'tidak',
          struk_logo_data: v.logo, struk_qr: v.qr, struk_header: x.struk_header, struk_footer: x.struk_footer, struk_qr_label: x.struk_qr_label, struk_kertas: v.kertas } }, null, 'Pengaturan struk tersimpan.').catch(function () { });
      });
      Struk.panelPrinter($('#stPrinter', w), function () { return Struk.penjualan(contohStruk(Sesi.me.nama), setel()); }, +v.kertas);
    });
  };

  /* ---------- Pembayaran, diskon, pajak & biaya (Tahap 3) ---------- */
  var JENIS_PY = { diskon: ['Diskon', 'percent'], pajak: ['Pajak', 'landmark'], biaya: ['Biaya tambahan', 'receipt'] };
  var BERLAKU_BY = { manual: 'Pilih manual oleh kasir', semua: 'Otomatis semua transaksi', resep: 'Otomatis tipe Resep Dokter', online: 'Otomatis tipe Pesanan Online' };
  BAGIAN.pembayaran = function (ctx, w) {
    return Promise.all([Q('pengaturan.get', {}), Q('penyesuaian.list', {})]).then(function (r) {
      if (ctx.basi()) return;
      var s = r[0], py = r[1], v = { qris: s.bayar_qris || '' }, met = String(s.bayar_metode || '').split(',');
      w.innerHTML = kepala('Pembayaran, Diskon, Pajak & Biaya', 'Berlaku untuk semua kasir. Perubahan sampai ke perangkat kasir yang sedang online dalam beberapa detik.') +
        '<form class="kartu" id="fBayar"><div class="kartu-kepala"><div><h3>' + ik('credit-card', 's') + ' Metode pembayaran</h3><div class="sub">Yang dimatikan tidak tampil di layar kasir</div></div></div>' +
        [['tunai', 'banknote', 'Tunai', 'Dengan kalkulator kembalian'], ['qris', 'qr-code', 'QRIS', 'Tampilkan gambar QRIS statis ke pelanggan'], ['transfer', 'landmark', 'Transfer bank', 'Tampilkan info rekening'], ['kartu', 'credit-card', 'Kartu debit/kredit', 'Lewat mesin EDC']].map(function (m) {
          return '<div class="baris-atur"><div><b>' + ik(m[1], 's') + ' ' + m[2] + '</b><small>' + m[3] + '</small></div><label class="saklar"><input type="checkbox" data-met="' + m[0] + '"' + (met.indexOf(m[0]) > -1 ? ' checked' : '') + '><span></span></label></div>';
        }).join('') +
        '<div class="medan" style="margin-top:12px"><label>Gambar QRIS</label><div class="unggah-baris"><img id="byQr" class="unggah-pratinjau" alt=""><div style="flex:1;min-width:0"><b class="kecil" id="byQrKet"></b><small class="redup" style="display:block">Foto/unduhan QRIS statis dari bank/penyedia Anda.</small></div>' +
        '<label class="btn kecil">' + ik('upload', 's') + 'Unggah<input type="file" accept="image/*" id="byQrF" hidden></label><button type="button" class="btn kecil hantu" id="byQrX">' + ik('trash-2', 's') + '</button></div></div>' +
        medan('bayar_rekening', 'Info rekening untuk transfer', s.bayar_rekening, { area: true, baris: 2, maks: 300, ph: 'mis. BCA 123-456-7890 a.n. Apotek Al Amin' }) +
        '<div class="baris-2">' + medan('pembulatan', 'Pembulatan total', String(s.pembulatan || '0'), { pilihan: [['0', 'Tanpa pembulatan'], ['100', 'Kelipatan Rp 100'], ['200', 'Kelipatan Rp 200'], ['500', 'Kelipatan Rp 500'], ['1000', 'Kelipatan Rp 1.000']] }) +
        medan('pembulatan_arah', 'Arah pembulatan', s.pembulatan_arah || 'bawah', { pilihan: [['bawah', 'Ke bawah (menguntungkan pelanggan)'], ['terdekat', 'Ke terdekat'], ['atas', 'Ke atas']] }) + '</div>' +
        saklar('kas_kasir', 'Kasir boleh mencatat kas masuk/keluar laci', 'Mis. beli kantong plastik dari laci. Tercatat di ringkasan shift & Pengeluaran.', /^(ya|true|1)$/i.test(String(s.kas_kasir))) +
        medan('harga_ubah_maks', 'Kasir boleh mengubah harga item di bill (pembulatan/kembalian) paling banyak', String(s.harga_ubah_maks == null || s.harga_ubah_maks === '' ? '10' : s.harga_ubah_maks), { pilihan: [['0', 'Tidak boleh'], ['5', '± 5% dari harga normal'], ['10', '± 10% dari harga normal'], ['20', '± 20%'], ['30', '± 30%'], ['50', '± 50%'], ['100', 'Bebas']], bantu: 'Hanya mengubah harga di bill itu, bukan harga produk. Owner dan kasir berizin diskon tidak dibatasi.' }) +
        medan('retur_hari_kasir', 'Kasir boleh memproses retur penjualan untuk struk maksimal', String(s.retur_hari_kasir == null || s.retur_hari_kasir === '' ? '7' : s.retur_hari_kasir), { pilihan: [['0', 'Hanya struk hari ini'], ['1', '1 hari'], ['3', '3 hari'], ['7', '7 hari'], ['14', '14 hari'], ['30', '30 hari']] }) +
        '<p class="mini redup" style="margin:-4px 0 8px">Owner selalu bisa meretur & membatalkan transaksi kapan saja. Kasir hanya bisa membatalkan (void) transaksi di shift yang masih buka.</p>' +
        '<div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn utama" type="submit">' + ik('save', 's') + 'Simpan pembayaran</button></div></form>' +
        ['diskon', 'pajak', 'biaya'].map(function (j) { return '<div class="kartu" style="margin-top:var(--gap)" id="py-' + j + '"></div>'; }).join('');
      var f = $('#fBayar', w);
      var tampilQr = function () { $('#byQr', w).src = v.qris || 'img/favicon.png'; $('#byQr', w).style.opacity = v.qris ? 1 : .25; $('#byQrKet', w).textContent = v.qris ? 'QRIS terpasang' : 'Belum ada gambar QRIS'; };
      tampilQr();
      $('#byQrF', w).addEventListener('change', function () { var inp = this, file = inp.files[0]; if (!file) return; Gambar.baca(file).then(function (u) { return kompresStruk(u, 420); }).then(function (d) { v.qris = d; tampilQr(); }).catch(function (er) { Toast.galat(er.message); }); inp.value = ''; });
      $('#byQrX', w).onclick = function () { v.qris = ''; tampilQr(); };
      f.addEventListener('submit', function (e) {
        e.preventDefault(); var x = Form.nilai(f);
        simpanForm(f, f.querySelector('[type=submit]'), 'kasir.setelan.simpan', { data: { bayar_metode: $$('[data-met]', f).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.met; }).join(','),
          bayar_qris: v.qris, bayar_rekening: x.bayar_rekening, pembulatan: x.pembulatan, pembulatan_arah: x.pembulatan_arah, kas_kasir: f.kas_kasir.checked ? 'ya' : 'tidak', retur_hari_kasir: x.retur_hari_kasir, harga_ubah_maks: x.harga_ubah_maks } }, null, 'Pengaturan pembayaran tersimpan.').catch(function () { });
      });
      var gambarDaftar = function (j) {
        var el = $('#py-' + j, w), L = py[j] || [];
        el.innerHTML = '<div class="kartu-kepala"><div><h3>' + ik(JENIS_PY[j][1], 's') + ' ' + JENIS_PY[j][0] + '</h3><div class="sub">' +
          (j === 'diskon' ? 'Kasir hanya bisa memakai diskon dari daftar ini' : j === 'pajak' ? 'Pajak aktif selalu dihitung dari subtotal setelah diskon' : 'Biaya racik, ongkos kirim, dll.') + '</div></div>' +
          '<button class="btn kecil" data-baru="' + j + '">' + ik('plus', 's') + 'Tambah</button></div>' +
          (L.length ? '<div class="daftar">' + L.map(function (x) {
            var ket = (x.jenis === 'persen' ? x.nilai + '%' : Fmt.rp(x.nilai)) + (j === 'diskon' ? ' · ' + (x.berlaku === 'item' ? 'per item' + (x.kategori_id && Katalog.K[x.kategori_id] ? ' (' + Katalog.K[x.kategori_id].nama + ')' : '') : 'seluruh belanja') + (x.min_belanja ? ' · min. ' + Fmt.rp(x.min_belanja) : '') : '') +
              (j === 'biaya' ? ' · ' + BERLAKU_BY[x.berlaku] + (x.bisa_ubah ? ' · nominal bisa diubah kasir' : '') : '');
            return '<div class="daftar-i"><div class="tengah"><b class="kecil">' + esc(x.nama) + '</b><small>' + esc(ket) + '</small></div>' +
              '<label class="saklar" title="Aktif"><input type="checkbox" data-akt="' + j + '|' + esc(x.id) + '"' + (x.aktif ? ' checked' : '') + '><span></span></label>' +
              '<button class="btn kecil ikon hantu" data-ubah="' + j + '|' + esc(x.id) + '" title="Ubah">' + ik('pencil', 's') + '</button><button class="btn kecil ikon hantu" data-hps="' + j + '|' + esc(x.id) + '" title="Hapus">' + ik('trash-2', 's') + '</button></div>';
          }).join('') + '</div>' : '<p class="redup kecil">Belum ada. Klik Tambah.</p>');
      };
      ['diskon', 'pajak', 'biaya'].forEach(gambarDaftar);
      var kirim = function (j, data, pesan) {
        return T('penyesuaian.simpan', Object.assign({ jenis_data: j }, data)).then(function (d) { py = d; ['diskon', 'pajak', 'biaya'].forEach(gambarDaftar); if (pesan) Toast.sukses(pesan); return d; });
      };
      var cari = function (k) { var a = k.split('|'); return [a[0], (py[a[0]] || []).filter(function (x) { return x.id === a[1]; })[0]]; };
      w.addEventListener('change', function (e) {
        var a = e.target.dataset.akt; if (!a) return; var x = cari(a);
        kirim(x[0], Object.assign({}, x[1], { aktif: e.target.checked }), x[1].nama + (e.target.checked ? ' diaktifkan.' : ' dinonaktifkan.')).catch(function (er) { e.target.checked = !e.target.checked; Toast.galat(er.message); });
      });
      w.addEventListener('click', function (e) {
        var b = e.target.closest('[data-baru],[data-ubah],[data-hps]'); if (!b) return;
        if (b.dataset.hps) { var h = cari(b.dataset.hps); Modal.konfirmasi({ judul: 'Hapus ' + h[1].nama + '?', pesan: 'Transaksi lama tidak berubah. Bill tersimpan yang memakai ini akan ditandai saat dibayar.', ya: 'Hapus', bahaya: true }).then(function (ya) { if (ya) T('penyesuaian.hapus', { jenis_data: h[0], id: h[1].id }).then(function (d) { py = d; ['diskon', 'pajak', 'biaya'].forEach(gambarDaftar); }).catch(function (er) { Toast.galat(er.message); }); }); return; }
        var j = b.dataset.baru || b.dataset.ubah.split('|')[0], x = b.dataset.ubah ? cari(b.dataset.ubah)[1] : { jenis: j === 'diskon' ? 'persen' : 'nominal', aktif: true, berlaku: j === 'diskon' ? 'transaksi' : 'manual' };
        Modal.buka({
          judul: (x.id ? 'Ubah ' : 'Tambah ') + JENIS_PY[j][0].toLowerCase(), laci: true,
          isi: '<form id="fPy">' + medan('nama', 'Nama', x.nama || '', { maks: 60, ph: j === 'diskon' ? 'mis. Diskon Member' : j === 'pajak' ? 'mis. PPN' : 'mis. Biaya Racik' }) +
            '<div class="baris-2">' + medan('jenis', 'Jenis', x.jenis, { pilihan: [['persen', 'Persen (%)'], ['nominal', 'Nominal (Rp)']] }) + medan('nilai', 'Nilai', x.nilai || '', { tipe: 'number', extra: ' min="0" step="any"' }) + '</div>' +
            (j === 'diskon' ? '<div class="baris-2">' + medan('berlaku', 'Berlaku untuk', x.berlaku, { pilihan: [['transaksi', 'Seluruh belanja'], ['item', 'Per item']] }) + medan('min_belanja', 'Minimal belanja (Rp)', x.min_belanja || 0, { tipe: 'number', extra: ' min="0"' }) + '</div>' +
              medan('kategori_id', 'Khusus kategori (untuk diskon per item)', x.kategori_id || '', { pilihan: [['', 'Semua kategori']].concat(Katalog.kategori().map(function (k) { return [k.id, k.nama]; })) }) : '') +
            (j === 'biaya' ? medan('berlaku', 'Cara berlaku', x.berlaku, { pilihan: Object.keys(BERLAKU_BY).map(function (k) { return [k, BERLAKU_BY[k]]; }) }) +
              saklar('bisa_ubah', 'Nominal boleh diubah kasir', 'Cocok untuk ongkos kirim yang berbeda-beda.', x.bisa_ubah) : '') +
            saklar('aktif', 'Aktif', '', x.aktif !== false) + '</form>',
          kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="pyOk">' + ik('check', 's') + 'Simpan</button>',
          saatBuka: function (lp, m) {
            lp.querySelector('#pyOk').onclick = function () {
              var fm = lp.querySelector('#fPy'), d = Form.nilai(fm), btn = this; d.aktif = fm.aktif.checked; if (fm.bisa_ubah) d.bisa_ubah = fm.bisa_ubah.checked; if (x.id) d.id = x.id;
              Form.sibuk(btn, true); Form.galat(fm, {});
              kirim(j, d, 'Tersimpan.').then(function () { m.tutup(); }).catch(function (er) { Form.sibuk(btn, false); if (er.fields) Form.galat(fm, er.fields); Toast.galat(er.message); });
            };
          }
        });
      });
    });
  };
  function segeraBagian(judul, ikon, tahap, poin) {
    return kepala(judul) + '<div class="kartu segera-kartu"><div class="ikon-besar">' + ik(ikon, 'xl') + '</div><h3>Dibangun pada Tahap ' + tahap + '</h3><p class="redup" style="margin-top:6px">Bagian ini akan aktif bersama layar kasir.</p><ul>' +
      poin.map(function (p) { return '<li>' + ik('circle-check', 's') + '<span>' + esc(p) + '</span></li>'; }).join('') + '</ul></div>';
  }

  /* ---------- Profil (semua peran) ---------- */
  BAGIAN.profil = function (ctx, w) {
    var me = Sesi.me;
    w.innerHTML = kepala('Profil Saya', 'Foto profil tampil di menu dan panel kasir aktif.') +
      '<div class="kartu"><div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap"><div id="fotoProfil">' + avatarHtml(me, 'besar') + '</div>' +
      '<div style="flex:1;min-width:200px"><h3>' + esc(me.nama) + '</h3><div class="redup">' + esc(me.email || '@' + me.username) + '</div><span class="chip ' + (me.peran === 'owner' ? 'p' : 'info') + '" style="margin-top:8px">' + esc(me.peranLabel) + '</span></div>' +
      '<label class="btn" style="cursor:pointer">' + ik('image', 's') + 'Ganti foto<input type="file" accept="image/png,image/jpeg,image/webp" id="fileFoto" hidden></label></div>' +
      '<div class="pemisah"></div>' +
      '<div class="baris-atur"><div class="ket"><b>Mode gelap di perangkat ini</b><small>Tidak mengubah tampilan perangkat lain.</small></div><span class="saklar"><input type="checkbox" id="swGelapProfil"' + (Tema.gelap() ? ' checked' : '') + '><span></span></span></div>' +
      (me.peran === 'kasir' ? '<div class="baris-atur"><div class="ket"><b>PIN masuk</b><small>PIN hanya bisa diganti oleh Owner. Jangan bagikan PIN Anda.</small></div>' + ik('lock', 's') + '</div>' : '') +
      (App.bisaPasang() ? '<div class="baris-atur"><div class="ket"><b>Pasang aplikasi</b><small>Buka lebih cepat dari ikon di layar utama, tetap jalan saat offline.</small></div><button class="btn" data-aksi="pasang">' + ik('download', 's') + 'Pasang</button></div>' : '') +
      '<div class="baris-atur"><div class="ket"><b>Keluar</b><small>Akhiri sesi di perangkat ini.</small></div><button class="btn" data-aksi="keluar">' + ik('log-out', 's') + 'Keluar</button></div></div>' + (me.peran === 'kasir' ? '<div class="kartu" id="kPush" style="margin-top:var(--gap)"></div>' : '');
    if (me.peran === 'kasir') ctx.nanti(function () { Push.kartu($('#kPush', w)); });
    $('#swGelapProfil', w).onchange = function (e) { Tema.gantiModePerangkat(e.target.checked); var sw = $('#swGelap'); if (sw) sw.checked = e.target.checked; };
    ctx.aksi('pasang', App.pasang);
    ctx.aksi('keluar', Shell.keluar);
    $('#fileFoto', w).onchange = function (e) {
      var file = e.target.files[0]; e.target.value = ''; if (!file) return;
      // editor: geser, zoom (bisa "Tampil utuh"), putar & luruskan sebelum diunggah
      Promise.all([Gambar.baca(file), Skrip.muat('js/hal/editor-foto.js')]).then(function (r) {
        return EditorFoto.buka(r[0], { bentuk: 'bulat', ukuran: 320, judul: 'Atur foto profil' });
      }).then(function (u) {
        if (!u) return null;
        $('#fotoProfil', w).innerHTML = avatarHtml({ foto: u }, 'besar');
        return T('profil.foto', { foto: u }, { sesudah: [['auth.boot', {}]], lengkap: true });
      }).then(function (res) { if (!res) return; segarkanBoot(res); Toast.sukses('Foto profil diperbarui.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); });
    };
  };
})();
