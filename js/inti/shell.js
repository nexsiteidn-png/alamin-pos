/* =====================================================================
 * ALAMIN POS — Kerangka aplikasi: menu samping (desktop/tablet), navigasi
 * bawah (HP), header, status sinkron, notifikasi, menu akun.
 * ===================================================================== */
var Shell = {
  terpasang: false,
  pasang: function (boot) {
    var b = boot.branding || Tema.b || Tema.BAWAAN, me = boot.me, toko = boot.toko || {};
    var ciut = false; try { ciut = localStorage.getItem('alamin_ciut') === '1'; } catch (e) { }
    Gerak.ganti(function () {
    document.body.innerHTML =
        '<div class="app' + (ciut ? ' ciut' : '') + '" id="app">' +
        '<aside class="sisi" aria-label="Menu utama">' +
        '  <div class="sisi-merek"><span class="kilau"><img class="logo-app" src="' + esc(b.logo) + '" alt=""></span><div class="nm"><b class="nama-app">' + esc(b.namaApp) + '</b><small class="sub-app">' + esc(b.subNama) + '</small></div>' +
        '    <button class="sisi-ciut" id="btnCiut" aria-label="Perkecil menu">' + ik('chevron-left', 's') + '</button></div>' +
        '  <div class="sisi-blok" title="' + esc(toko.nama_apotek || '') + '">' + ik('store', 's') + '<span>' + esc(toko.nama_apotek || 'Apotek') + '</span></div>' +
        '  <div class="sisi-judul">MENU UTAMA</div><nav id="menuSisi"></nav>' +
        '  <div class="sisi-bawah">' +
        '    <label class="menu-i" style="cursor:pointer">' + ik('moon') + '<span>Mode Gelap</span><span class="saklar" style="margin-left:auto"><input type="checkbox" id="swGelap"' + (Tema.gelap() ? ' checked' : '') + '><span></span></span></label>' +
        '    <a class="menu-i" href="#" data-keluar>' + ik('log-out') + '<span>Keluar</span></a>' +
        '  </div>' +
        '</aside>' +
        '<div class="utama-kol">' +
        (me.darurat ? '<div class="pita-darurat">' + ik('triangle-alert', 's') + 'Anda masuk dengan akses darurat. Segera aktifkan login Google di Pengaturan › Integrasi.</div>' : '') +
        (API.demo() ? '<div class="pita-demo">' + ik('info', 's') + 'Mode demo — data contoh tersimpan di perangkat ini saja. Hubungkan ke Google Apps Script untuk data sungguhan.</div>' : '') +
        '  <header class="atas">' +
        '    <span class="kilau logo-hp"><img class="logo-app" src="' + esc(b.logo) + '" alt=""></span>' +
        '    <div class="judul-hal" id="judulHal">' + esc(b.namaApp) + '</div>' +
        '    <div class="cari input-ikon">' + ik('search', 's') + '<input class="input" id="cariGlobal" placeholder="Cari obat, menu, atau pengaturan…  ( / )" autocomplete="off"></div>' +
        '    <div class="atas-kanan">' +
        '      <span class="status-sinkron" id="statusSinkron"></span>' +
        '      <button class="tombol-ikon" id="btnNotif" aria-label="Notifikasi">' + ik('bell') + '</button>' +
        '      <button class="tombol-ikon sembunyi-hp" id="btnBantu" aria-label="Bantuan">' + ik('circle-help') + '</button>' +
        '      <button class="pengguna-btn" id="btnAkun" aria-label="Akun">' + avatarHtml(me) + '<span class="nm"><b>' + esc(me.nama) + '</b><small>' + esc(me.peranLabel) + '</small></span>' + ik('chevron-down', 's sembunyi-hp') + '</button>' +
        '    </div>' +
        '  </header>' +
        '  <main class="isi" id="isi"></main>' +
        '</div>' +
        '<nav class="bawah" id="menuBawah" aria-label="Navigasi"></nav>' +
        '</div>';
    });
    Shell.terpasang = true;
    Shell.gambarMenu();
    Shell.pasangPeristiwa();
    Status.pendengar = [Shell.gambarStatus];
    Shell.gambarStatus(Status);
  },
  gambarMenu: function () {
    var boot = Sesi.boot, menu = Router.menu(), badge = boot.badge || {}, dua = !menu.some(function (m) { return m.id === 'supplier'; });
    var lencana = function (id) {
      var n = id === 'dashboard' ? (badge.stokMenipis || 0) + (badge.hampirED || 0) : id === 'inventori' ? (badge.laporanStok || 0) + (badge.perluPindah || 0) : id === 'supplier' ? (badge.jatuhTempo || 0) + (badge.spMenunggu || 0) :
        id === 'cekstok' ? (badge.perluPindah || 0) : id === 'pelanggan' ? (badge.piutangTempo || 0) + (dua && Router.menuIzin('supplier') ? (badge.jatuhTempo || 0) + (badge.spMenunggu || 0) : 0) : 0;   // v7: perlu dipindah ke etalase, piutang jatuh tempo
      return n ? '<span class="lencana">' + n + '</span>' : '';
    };
    $('#menuSisi').innerHTML = menu.map(function (m) {
      return '<a class="menu-i" href="#/' + m.id + '" data-menu="' + m.id + '" title="' + esc(m.judul) + '">' + ik(m.ikon) + '<span>' + esc(m.judul) + '</span>' +
        (m.siap ? lencana(m.id) : '<span class="segera">T' + m.tahap + '</span>') + '</a>';
    }).join('');
    // HP: 4 menu utama + "Lainnya"
    var utama = menu.slice(0, 4);
    $('#menuBawah').innerHTML = utama.map(function (m) {
      return '<a href="#/' + m.id + '" data-menu="' + m.id + '">' + ik(m.ikon) + '<span>' + esc(m.judul.split(' ')[0]) + '</span>' + lencana(m.id) + '</a>';
    }).join('') + '<button id="btnLainnya">' + ik('menu') + '<span>Lainnya</span></button>';
    $('#btnNotif').innerHTML = ik('bell') + ((badge.stokMenipis || badge.hampirED || badge.laporanStok || badge.jatuhTempo || badge.spMenunggu || badge.perluPindah || badge.piutangTempo) ? '<span class="titik-notif"></span>' : '');
    var b = boot.branding; Tema.terapkan(b, true);
    var me = boot.me, akun = $('#btnAkun');
    if (akun) akun.innerHTML = avatarHtml(me) + '<span class="nm"><b>' + esc(me.nama) + '</b><small>' + esc(me.peranLabel) + '</small></span>' + ik('chevron-down', 's sembunyi-hp');
    var blok = $('.sisi-blok span'); if (blok && boot.toko) blok.textContent = boot.toko.nama_apotek || 'Apotek';
    if (Router.kini) Shell.aktifkan(Router.kini.r.id, Router.kini.ctx.menu.judul);
  },
  aktifkan: function (id, judul) {
    $$('[data-menu]').forEach(function (a) { a.classList.toggle('aktif', a.getAttribute('data-menu') === (id === 'supplier' && !$('[data-menu=supplier]') ? 'pelanggan' : id)); });
    var j = $('#judulHal'); if (j) j.textContent = judul || '';
    document.title = (judul ? judul + ' · ' : '') + ((Tema.b && Tema.b.namaApp) || 'ALAMIN POS');
  },
  gambarStatus: function (s) {
    var e = $('#statusSinkron'); if (!e) return;
    var l = s.label(); e.className = 'status-sinkron ' + l.kelas; e.innerHTML = ik(l.ikon, 's') + '<span class="sembunyi-hp">' + esc(l.teks) + '</span>';
    e.title = l.teks;
  },
  pasangPeristiwa: function () {
    $('#btnCiut').onclick = function () { var a = $('#app'); a.classList.toggle('ciut'); try { localStorage.setItem('alamin_ciut', a.classList.contains('ciut') ? '1' : '0'); } catch (e) { } };
    $('#swGelap').onchange = function (e) { Tema.gantiModePerangkat(e.target.checked); };
    $$('[data-keluar]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); Shell.keluar(); }; });
    $('#btnAkun').onclick = function () { Shell.menuAkun(this); };
    $('#btnNotif').onclick = Shell.notif;
    $('#btnBantu').onclick = Shell.bantuan;
    $('#statusSinkron').onclick = Shell.sinkron; $('#statusSinkron').setAttribute('role', 'button'); $('#statusSinkron').tabIndex = 0;
    $('#menuBawah').addEventListener('click', function (e) { if (e.target.closest('#btnLainnya')) Shell.lainnya(); });
    var cari = $('#cariGlobal');
    cari.addEventListener('input', debounce(function () { Shell.cari(cari); }, 80));
    cari.addEventListener('focus', function () { if (cari.value) Shell.cari(cari); });
    cari.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var a = Tarik.aktif && Tarik.aktif.querySelector('a'); if (a) { location.hash = a.getAttribute('href'); cari.value = ''; cari.blur(); } } });
  },
  INDEKS: [
    ['Toko & Identitas Apotek', 'pengaturan/toko', 'store'], ['Tampilan, Logo & Nama Aplikasi', 'pengaturan/tampilan', 'palette'], ['Pengguna & Hak Akses', 'pengaturan/pengguna', 'users'],
    ['Notifikasi HP, WhatsApp & Email', 'pengaturan/notifikasi', 'bell-ring'], ['Integrasi Login Google & WhatsApp', 'pengaturan/integrasi', 'key-round'], ['Monitoring Sistem', 'pengaturan/monitoring', 'gauge'], ['Data & Cadangan · Hapus Data Demo', 'pengaturan/data', 'database'], ['Kosongkan Data · Mulai dari Nol', 'pengaturan/data', 'trash-2'], ['Impor Data dari Excel', 'pengaturan/impor', 'upload'],
    ['Profil Saya · Foto', 'pengaturan/profil', 'user']
  ],
  cari: function (input) {
    var q = input.value.trim().toLowerCase(); if (!q) { Tarik.tutup(); return; }
    var hasil = Router.menu().map(function (m) { return [m.judul, m.id, m.ikon]; });
    if (Sesi.me.peran === 'owner') hasil = hasil.concat(Shell.INDEKS);
    hasil = hasil.filter(function (x) { return x[0].toLowerCase().indexOf(q) > -1; }).slice(0, 5);
    if (window.Katalog && Katalog.siap) {
      var tuju = Router.menuIzin('inventori') ? 'inventori' : 'cekstok';
      hasil = hasil.concat(Katalog.cari(q).slice(0, 6).map(function (p) { return [p.nama + (p.rak ? ' · rak ' + p.rak : ''), tuju + '?q=' + encodeURIComponent(p.nama), 'pill']; }));
    }
    Tarik.buka(input, hasil.length ? hasil.map(function (x) { return '<a href="#/' + x[1] + '">' + ik(x[2], 's') + esc(x[0]) + '</a>'; }).join('') :
      '<div class="kosong kecil" style="padding:14px">Tidak ditemukan.</div>');
    Tarik.aktif.style.width = input.offsetWidth + 'px';
  },
  menuAkun: function (btn) {
    var me = Sesi.me, profil = me.peran === 'owner' ? '#/pengaturan/profil' : '#/profil';
    Tarik.buka(btn, '<div class="kepala-tarik"><b>' + esc(me.nama) + '</b><div class="redup mini">' + esc(me.email || me.username || me.peranLabel) + '</div></div>' +
      (me.darurat ? '' : '<a href="' + profil + '">' + ik('user', 's') + 'Profil & foto</a>') +
      (App.bisaPasang() ? '<button data-pasang>' + ik('download', 's') + 'Pasang aplikasi di perangkat ini</button>' : '') +
      '<button data-gelap>' + ik(Tema.gelap() ? 'sun' : 'moon', 's') + (Tema.gelap() ? 'Mode terang' : 'Mode gelap') + '</button>' +
      '<button data-keluar2>' + ik('log-out', 's') + 'Keluar</button>', true);
    var t = Tarik.aktif;
    t.querySelector('[data-keluar2]').onclick = Shell.keluar;
    t.querySelector('[data-gelap]').onclick = function () { Tema.gantiModePerangkat(!Tema.gelap()); var sw = $('#swGelap'); if (sw) sw.checked = Tema.gelap(); };
    var p = t.querySelector('[data-pasang]'); if (p) p.onclick = App.pasang;
  },
  /* v1.10.0: popup tepat di bawah ikon lonceng. Tiap baris mengarah ke halaman terkait. */
  notif: function () {
    var b = (Sesi.boot && Sesi.boot.badge) || {}, L = [], M = Router.menuIzin;
    if (b.lewatTempo || b.jatuhTempo) L.push(['#/supplier', 'wallet', b.lewatTempo ? 'bahaya' : 'waspada', b.jatuhTempo + ' faktur PBF', b.lewatTempo ? b.lewatTempo + ' sudah lewat jatuh tempo' : 'Jatuh tempo dalam 7 hari']);
    if (b.piutangTempo && M('pelanggan')) L.push(['#/pelanggan/piutang', 'hand-coins', b.piutangLewat ? 'bahaya' : 'waspada', b.piutangTempo + ' piutang pelanggan', b.piutangLewat ? b.piutangLewat + ' sudah lewat jatuh tempo' : 'Jatuh tempo dalam 7 hari']);
    if (b.stokMenipis) L.push(['#/' + (M('inventori') ? 'inventori' : 'dashboard'), 'package', 'waspada', b.stokMenipis + ' produk menipis', 'Stok di bawah batas minimum']);
    if (b.hampirED) L.push(['#/inventori/batch', 'hourglass', 'waspada', b.hampirED + ' batch hampir kedaluwarsa', 'Kedaluwarsa dalam 90 hari']);
    if (b.laporanStok) L.push(['#/inventori', 'message-circle', 'info', b.laporanStok + ' laporan stok', 'Dari kasir, menunggu ditinjau']);
    if (b.spMenunggu && M('supplier')) L.push(['#/supplier/sp', 'file-signature', 'info', b.spMenunggu + ' Surat Pesanan', 'Menunggu persetujuan apoteker']);
    if (b.perluPindah) L.push(['#/' + (M('inventori') ? 'inventori/mutasi' : 'cekstok?pindah=1'), 'move', '', b.perluPindah + ' obat perlu dipindah', 'Dari Gudang ke Etalase']);
    var ps = window.Push ? Push.status() : 'demo';
    Modal.buka({
      judul: 'Notifikasi', jangkar: $('#btnNotif'), kelas: 'modal-notif',
      isi: (L.length ? L.map(function (x) { return '<a class="nt-i" href="' + x[0] + '"><span class="nt-ikon ' + x[2] + '">' + ik(x[1], 's') + '</span><span class="nt-teks"><b>' + esc(x[3]) + '</b><small>' + esc(x[4]) + '</small></span>' + ik('chevron-right', 's') + '</a>'; }).join('') : '') +
        (Status.antre ? '<button class="nt-i" data-sinkron><span class="nt-ikon info">' + ik('refresh-cw', 's') + '</span><span class="nt-teks"><b>' + Status.antre + ' data menunggu dikirim</b><small>Terkirim otomatis saat online</small></span>' + ik('chevron-right', 's') + '</button>' : '') +
        (!L.length && !Status.antre ? '<div class="kosong kecil" style="padding:26px 14px">' + ik('circle-check') + '<b>Semua beres</b><br>Belum ada yang perlu ditindaklanjuti.</div>' : '') +
        (ps === 'demo' || ps === 'tidak' ? '' : '<div class="nt-luar">' + ik(ps === 'aktif' ? 'bell-ring' : 'bell-off', 's') + '<span>' + (ps === 'aktif' ? 'Kabar penting juga masuk ke panel notifikasi perangkat ini.' : 'Terima kabar ini walau aplikasi ditutup.') + '</span><a class="btn kecil" href="' + Push.halaman() + '">' + (ps === 'aktif' ? 'Atur' : 'Aktifkan') + '</a></div>'),
      saatBuka: function (lp, m) {
        lp.addEventListener('click', function (e) { if (e.target.closest('a[href]')) m.tutup(); if (e.target.closest('[data-sinkron]')) { m.tutup(); Shell.sinkron(); } });
      }
    });
  },
  /* Lencana & menu terbaru dari server (setelah kabar masuk, setelah sinkron, atau izin akun berubah) */
  segarkanLencana: debounce(function () {
    if (!Sesi.boot || navigator.onLine === false) return;
    API.panggil('auth.boot', {}, { diam: true }).then(function (b) { if (Sesi.boot && hashData(b) !== hashData(Sesi.boot)) { Sesi.terapkanBoot(b); Shell.gambarMenu(); } }).catch(function () { });
  }, 1200),
  lainnya: function () {
    var menu = Router.menu().slice(4), me = Sesi.me;
    Modal.buka({
      judul: 'Menu lainnya',
      isi: '<div class="daftar">' + menu.map(function (m) { return '<a class="daftar-i" href="#/' + m.id + '">' + ik(m.ikon) + '<span class="tengah"><b>' + esc(m.judul) + '</b>' + (m.siap ? '' : '<small>Dibangun di Tahap ' + m.tahap + '</small>') + '</span>' + ik('chevron-right', 's') + '</a>'; }).join('') +
        (me.darurat || menu.some(function (m) { return m.id === 'profil'; }) ? '' : '<a class="daftar-i" href="' + (me.peran === 'owner' ? '#/pengaturan/profil' : '#/profil') + '">' + ik('user') + '<span class="tengah"><b>Profil & foto</b></span>' + ik('chevron-right', 's') + '</a>') +
        '<label class="daftar-i" style="cursor:pointer">' + ik('moon') + '<span class="tengah"><b>Mode gelap</b></span><span class="saklar"><input type="checkbox" data-gelap-hp' + (Tema.gelap() ? ' checked' : '') + '><span></span></span></label>' +
        (App.bisaPasang() ? '<button class="daftar-i" data-pasang style="width:100%;text-align:left">' + ik('download') + '<span class="tengah"><b>Pasang aplikasi</b></span></button>' : '') +
        '<button class="daftar-i" data-keluar-hp style="width:100%;text-align:left;color:var(--bahaya)">' + ik('log-out') + '<span class="tengah"><b>Keluar</b></span></button></div>',
      saatBuka: function (lp, m) {
        lp.querySelector('[data-gelap-hp]').onchange = function (e) { Tema.gantiModePerangkat(e.target.checked); };
        lp.querySelector('[data-keluar-hp]').onclick = function () { m.tutup(); Shell.keluar(); };
        var p = lp.querySelector('[data-pasang]'); if (p) p.onclick = function () { m.tutup(); App.pasang(); };
      }
    });
  },
  bantuan: function () {
    Modal.buka({
      judul: 'Bantuan & pintasan',
      isi: '<div class="daftar">' +
        [['/', 'Fokus ke kolom cari'], ['Esc', 'Tutup jendela / menu'], ['Alt + 1…9', 'Pindah ke menu ke-1 sampai ke-9'], ['Ketik / scan', 'Di layar kasir, langsung masuk ke kolom cari']]
          .map(function (x) { return '<div class="daftar-i"><code class="kode" style="min-width:86px;text-align:center">' + x[0] + '</code><span class="tengah">' + x[1] + '</span></div>'; }).join('') +
        '</div><div class="panduan" style="margin-top:16px">Versi aplikasi <b>' + esc(window.APP_VERSI) + '</b> · server <b>' + esc(API.versiServer || (API.demo() ? 'demo' : '–')) + '</b> · rilis <b>2026 V.0.17</b></div>'
    });
  },
  keluar: function () {
    var n = window.Antrean ? Antrean.menunggu() : 0;
    Modal.konfirmasi({ judul: 'Keluar dari aplikasi?', bahaya: n > 0,
      pesan: n ? 'Masih ada ' + n + ' data yang belum terkirim ke server. Data itu tetap tersimpan di perangkat ini dan terkirim saat akun Anda masuk lagi di perangkat ini dalam keadaan online.' : 'Anda perlu masuk lagi untuk membuka aplikasi di perangkat ini.',
      ya: n ? 'Tetap keluar' : 'Keluar' }).then(function (ya) { if (ya) Sesi.keluar(); });
  },
  sinkron: function () {
    Tarik.tutup();
    var l = Status.label(), isi = function () {
      var item = Antrean.daftar;
      return '<div class="status-besar" style="margin-bottom:14px"><span class="bulat" style="background:var(--' + (Status.online ? 'sukses' : 'kartu-2') + '-l, var(--kartu-2));color:var(--' + (Status.online ? 'sukses' : 'teks-2') + ')">' + ik(Status.online ? 'cloud' : 'cloud-off', 'l') + '</span>' +
        '<div><h3>' + (Status.online ? (API.demo() ? 'Online · mode demo' : 'Online') : 'Offline') + '</h3><div class="redup kecil">Katalog obat di perangkat: ' + (Katalog.siap ? esc(Fmt.angka(Katalog.semua().length)) + ' produk · diperbarui ' + esc((Katalog.waktu || '-').slice(11)) : 'belum diunduh') + '</div></div></div>' +
        '<div class="mini redup tebal" style="margin-bottom:6px">ANTREAN KIRIM (' + item.length + ')</div>' +
        (item.length ? '<div class="daftar">' + item.map(function (x) {
          return '<div class="daftar-i"><span class="chip ' + (x.status === 'gagal' ? 'bahaya' : 'waspada') + '" style="height:22px">' + (x.status === 'gagal' ? 'Ditolak' : 'Menunggu') + '</span><div class="tengah"><b class="kecil">' + esc(x.label) + '</b><small>' + esc(new Date(x.dibuat).toLocaleString('id-ID')) + (x.pesan ? ' · ' + esc(x.pesan) : '') + '</small></div>' +
            (x.status === 'gagal' ? (Antrean.bisaBaiki(x) ? '<button class="btn kecil garis-p" data-baiki="' + esc(x.id) + '">Perbaiki</button>' : '') + '<button class="btn kecil" data-ulang="' + esc(x.id) + '">Ulangi</button><button class="btn kecil ikon hantu" data-buang="' + esc(x.id) + '" title="Buang">' + ik('trash-2', 's') + '</button>' : '') + '</div>';
        }).join('') + '</div>' : '<div class="kosong kecil">' + ik('circle-check') + 'Semua data sudah terkirim.</div>') +
        '<p class="mini redup" style="margin-top:12px">Data yang dibuat saat offline (penjualan, shift, bill, stok, faktur, produk, pelanggan, supplier, pengeluaran, kas, pembayaran, dan retur) disimpan di perangkat lalu dikirim otomatis begitu online. Server menolak data ganda, jadi aman bila terkirim ulang.</p>';
    };
    Modal.buka({ judul: 'Status sinkronisasi', isi: '<div id="isiSinkron">' + isi() + '</div>',
      kaki: '<button class="btn" data-tutup>Tutup</button><button class="btn utama" id="btnSinkronSekarang"' + (Status.online ? '' : ' disabled') + '>' + ik('refresh-cw', 's') + 'Sinkronkan sekarang</button>',
      saatBuka: function (lp, mS) {
        var segar = function () { lp.querySelector('#isiSinkron').innerHTML = isi(); };
        lp.querySelector('#isiSinkron').addEventListener('click', function (e) {
          var u = e.target.closest('[data-ulang]'), b = e.target.closest('[data-buang]');
          var p = e.target.closest('[data-baiki]'); if (p) { mS.tutup(); setTimeout(function () { Antrean.perbaiki(p.dataset.baiki); }, 200); return; }
          if (u) Antrean.ulangi(u.dataset.ulang).then(segar);
          if (b) Antrean.buang(b.dataset.buang).then(segar);
        });
        lp.querySelector('#btnSinkronSekarang').onclick = function () {
          var btn = this; Form.sibuk(btn, true, 'Menyinkronkan…');
          Promise.all([Antrean.proses(), Katalog.sinkron(true), Shell.segarkanLencana()]).then(function () { Form.sibuk(btn, false); segar(); Toast.sukses('Sinkronisasi selesai.'); });
        };
      } });
  }
};

/* Pintasan keyboard global */
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { if (Tarik.aktif) { Tarik.tutup(); return; } if (Modal.tutupAtas()) return; }
  var ketik = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) || (e.target && e.target.isContentEditable);
  if (e.key === '/' && !ketik && $('#cariGlobal') && getComputedStyle($('.atas .cari')).display !== 'none') { e.preventDefault(); $('#cariGlobal').focus(); }
  if (e.altKey && /^[1-9]$/.test(e.key) && Sesi.boot) { var m = Router.menu()[+e.key - 1]; if (m) { e.preventDefault(); location.hash = '#/' + m.id; } }
});
