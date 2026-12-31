/* =====================================================================
 * ALAMIN POS — Inventori & Stok Obat (Owner) · mengikuti referensi inventori_batch_fefo
 * Tab: Daftar Produk · Batch & Kedaluwarsa (FEFO) · Kartu Stok · Stok Opname
 * v1.12.0: koreksi stok per produk (hal/koreksi.js), daftar batch & opname tidak lagi terpotong
 * Data produk & batch dibaca dari katalog di perangkat (instan, bisa offline);
 * kartu stok, opname, dan laporan kasir mengambil dari server.
 * ===================================================================== */
(function () {
  var TAB = [['', 'Daftar Produk', 'package'], ['batch', 'Batch & Kedaluwarsa (FEFO)', 'hourglass'], ['kartu', 'Kartu Stok', 'scroll-text'], ['opname', 'Stok Opname', 'clipboard-list'], ['mutasi', 'Mutasi Gudang ⇄ Etalase', 'move'], ['retur', 'Retur', 'rotate-ccw']];
  var FILTER = [['semua', 'Semua'], ['menipis', 'Stok menipis'], ['habis', 'Habis'], ['h30', 'Kritis H-30'], ['h60', 'Waspada H-60'], ['h90', 'H-90'], ['kedaluwarsa', 'Kedaluwarsa']];
  var PER = 25;
  function st() { return HST.inventori = HST.inventori || { q: '', kat: '', f: 'semua', hal: 1, bf: 'semua', bhal: 1, bq: '', on: 150, pbf: '', kp: '', oq: '', okat: '', orak: '' }; }
  function lembar(n, jml) { return Math.max(1, Math.min(jml, Math.floor(n) || 1)); }               // nomor halaman selalu angka yang sah
  /* Tombol halaman memakai data-lembar. Jangan data-hal: nama itu dipakai pembungkus halaman (#isi), sehingga ketukan di mana pun
   * ikut terbaca sebagai "pindah halaman" dan nomornya menjadi NaN → daftar kosong (bug s.d. v1.11.3). */
  function penomoran(hal, jml, per, total, benda) {
    return '<div class="paginasi"><span class="mini redup">Menampilkan ' + Fmt.angka((hal - 1) * per + 1) + '–' + Fmt.angka(Math.min(hal * per, total)) + ' dari ' + Fmt.angka(total) + ' ' + benda + '</span><div>' +
      '<button class="btn kecil ikon" data-lembar="' + (hal - 1) + '" aria-label="Halaman sebelumnya"' + (hal <= 1 ? ' disabled' : '') + '>' + ik('chevron-left', 's') + '</button><span class="kecil tebal" style="padding:0 10px">' + hal + ' / ' + jml + '</span>' +
      '<button class="btn kecil ikon" data-lembar="' + (hal + 1) + '" aria-label="Halaman berikutnya"' + (hal >= jml ? ' disabled' : '') + '>' + ik('chevron-right', 's') + '</button></div></div>';
  }
  function keAtas(el) { var y = el.getBoundingClientRect().top; if (y < 0) window.scrollBy(0, y - 80); }       // 80 = tinggi bilah atas
  /* Alamat ikut pilihan terakhir: penyegaran data di latar menggambar ulang dari alamat, jangan sampai kembali ke pilihan lama */
  function alamat(sub, q) { try { var h = '#/inventori' + (sub ? '/' + sub : '') + (q ? '?' + q : ''); if (location.hash !== h) { history.replaceState(history.state, '', h); if (Router.kini) Router.kini.kunci = h; } } catch (e) { } }
  function draft() { try { return JSON.parse(localStorage.getItem('alamin_opname_' + Sesi.uid) || '{}'); } catch (e) { return {}; } }
  var hitungStatus = {};
  function simpanDraft(d) { try { localStorage.setItem('alamin_opname_' + Sesi.uid, JSON.stringify(d)); } catch (e) { } }

  Router.daftar('inventori', {
    judul: 'Inventori', pakaiKatalog: true,
    muat: function () { return [['stok.laporList', {}]]; },
    muatLuring: function () { return [['mutasi.data', {}], ['opname.riwayat', {}]].concat(Sesi.bisa('pembelian') ? [['retur.list', { dari: Fmt.tambahHari(Fmt.hariIni(), -29), sampai: Fmt.hariIni(), jenis: 'semua' }]] : []); },
    render: function (ctx) {
      var bStok = Sesi.bisa('stok'), bBeli = Sesi.bisa('pembelian'), bProduk = Sesi.bisa('produk'), TAB1 = TAB.filter(function (t) { return t[0] !== 'retur' || bBeli; });       // v1.7.0: tombol & tab mengikuti hak akses
      var s = st(), tab = TAB1.some(function (t) { return t[0] === ctx.sub; }) ? ctx.sub : '';
      if (ctx.q.q != null) s.q = ctx.q.q; if (ctx.q.p) s.kp = ctx.q.p;
      if (!Katalog.siap) { Barang.menungguKatalog(ctx.el); return; }
      var semua = Katalog.semua().filter(function (p) { return p.aktif; });
      var k = hitungStatus.u === Katalog.urutan && hitungStatus.h === Fmt.hariIni() ? hitungStatus.k : null;                    // v1.15.0: dihitung sekali per perubahan stok
      if (!k) { k = { total: semua.length, aman: 0, waspada: 0, kritis: 0 }; hitungStatus.u = Katalog.urutan; hitungStatus.h = Fmt.hariIni(); hitungStatus.k = k; semua.forEach(function (p) { var x = Barang.status(p).kode; if (x === 'aman' || x === 'h90') k.aman++; else if (x === 'h60' || x === 'menipis') k.waspada++; else k.kritis++; }); }
      var lap = Data.punya('stok.laporList', {}) ? Data.c[Data.kunci('stok.laporList', {})].d : null;
      ctx.el.classList.toggle('hal-tab-dalam', !!tab);
      ctx.el.innerHTML =
        '<div class="kepala-hal"><div><h1>Inventori & Stok Obat</h1><p>Pantau ketersediaan stok, harga modal, dan prioritas kedaluwarsa metode FEFO (keluar lebih dulu: obat dengan kedaluwarsa terdekat).</p></div>' +
        '<div class="aksi"><button class="btn" data-aksi="menuStok">' + ik('sliders-horizontal', 's') + 'Aksi stok' + ik('chevron-down', 's') + '</button>' + (bBeli ? '<button class="btn garis-p" data-aksi="fotoFaktur">' + ik('camera', 's') + 'Foto faktur</button>' : '') + (bStok ? '<button class="btn garis-p" data-aksi="koreksi">' + ik('pencil', 's') + 'Koreksi stok</button>' : '') + '<button class="btn garis-p" data-aksi="masuk">' + ik('plus', 's') + 'Input stok</button>' + (bProduk ? '<button class="btn utama" data-aksi="tambah">' + ik('plus', 's') + 'Tambah produk</button>' : '') + '</div></div>' +
        '<div id="lapKasir"></div>' +
        '<div class="grid g-4 g-kpi" style="margin-bottom:var(--gap)">' +
        '<div class="kartu kpi sorot"><div class="kpi-kepala"><span>Total SKU obat</span><span class="kpi-ikon">' + ik('package', 's') + '</span></div><div class="kpi-nilai">' + Fmt.angka(k.total) + '</div><div class="kpi-banding"><span>Produk aktif</span></div></div>' +
        '<div class="kartu kpi"><div class="kpi-kepala"><span>Stok aman</span><span class="kpi-ikon" style="background:var(--sukses-l);color:var(--sukses)">' + ik('circle-check', 's') + '</span></div><div class="kpi-nilai">' + Fmt.angka(k.aman) + '</div><div class="kpi-banding"><span style="color:var(--sukses)">Tersedia &amp; tidak dekat kedaluwarsa</span></div></div>' +
        '<div class="kartu kpi"><div class="kpi-kepala"><span>Waspada (H-60 / menipis)</span><span class="kpi-ikon" style="background:var(--waspada-l);color:var(--waspada)">' + ik('clock', 's') + '</span></div><div class="kpi-nilai" style="color:var(--waspada)">' + Fmt.angka(k.waspada) + '</div><div class="kpi-banding"><span>Prioritaskan penjualan / restok</span></div></div>' +
        '<div class="kartu kpi"><div class="kpi-kepala"><span>Kritis (H-30 / habis / ED)</span><span class="kpi-ikon" style="background:var(--bahaya-l);color:var(--bahaya)">' + ik('circle-alert', 's') + '</span></div><div class="kpi-nilai" style="color:var(--bahaya)">' + Fmt.angka(k.kritis) + '</div><div class="kpi-banding"><span>Perlu retur, restok, atau tindakan</span></div></div>' +
        '</div>' +
        '<div class="kartu" style="padding-top:6px"><nav class="tab-bar">' + TAB1.map(function (t) { return '<a href="#/inventori' + (t[0] ? '/' + t[0] : '') + '" class="' + (t[0] === tab ? 'aktif' : '') + '">' + ik(t[2], 's') + '<span>' + t[1] + '</span></a>'; }).join('') + '</nav><div id="isiTab"></div></div>';
      var w = $('#isiTab', ctx.el);
      ctx.nanti(function () { var t = $('.tab-bar', ctx.el), a = $('.tab-bar a.aktif', ctx.el); if (t && a) t.scrollLeft = a.offsetLeft - (t.clientWidth - a.offsetWidth) / 2; });      // HP: tab yang terbuka selalu terlihat
      ({ '': tabProduk, batch: tabBatch, kartu: tabKartu, opname: tabOpname, mutasi: Mutasi.tab, retur: Retur.tabRiwayat })[tab](ctx, w, s);
      gambarLaporan(ctx, lap);
      if (navigator.onLine !== false) Q('stok.laporList', {}).then(function (d) { if (!ctx.basi()) gambarLaporan(ctx, d); }).catch(function () { });
      ctx.aksi('masuk', function () { Barang.formInputStok(); });
      ctx.aksi('pbf', function (e, t) { Barang.pilihPbf(t.dataset.pid); });
      ctx.aksi('koreksi', function (e, t) { Barang.koreksi(t.dataset.pid || ''); });
      ctx.aksi('fotoFaktur', function () { Skrip.muat('js/hal/fotofaktur.js').then(function () { FotoFaktur.buka({ setelah: function () { Router.muatUlang(); } }); }).catch(function (er) { Toast.galat(er.message); }); });
      ctx.aksi('tambah', function () { Barang.formProduk(null); });
      ctx.aksi('menuStok', function (e, t) {
        Tarik.buka(t, (bStok ? '<button data-x="koreksi">' + ik('pencil', 's') + 'Koreksi stok</button>' : '') + '<a href="#/inventori/opname">' + ik('clipboard-list', 's') + 'Stok opname</a><button data-x="lembar">' + ik('printer', 's') + 'Cetak lembar opname</button><a href="#/inventori/kartu">' + ik('scroll-text', 's') + 'Kartu stok</a>' + (bProduk ? '<a href="#/library">' + ik('book-open', 's') + 'Library produk</a>' +
          '<button data-x="kat">' + ik('layers', 's') + 'Kelola kategori</button>' : '') + (bBeli ? '<button data-x="retur">' + ik('truck', 's') + 'Retur ke PBF</button><a href="#/inventori/retur">' + ik('rotate-ccw', 's') + 'Riwayat retur</a>' : ''));
        var xk = Tarik.aktif.querySelector('[data-x=kat]'), xr = Tarik.aktif.querySelector('[data-x=retur]'), xs = Tarik.aktif.querySelector('[data-x=koreksi]');
        Tarik.aktif.querySelector('[data-x=lembar]').onclick = LembarOpname.buka;
        if (xs) xs.onclick = function () { Barang.koreksi(''); }; if (xk) xk.onclick = Barang.kelolaKategori; if (xr) xr.onclick = function () { Retur.formBeli({}); };
      });
      ctx.aksi('lembar', LembarOpname.buka);
      ctx.on('click', '[data-detail]', function (e, t) { if (!e.target.closest('[data-aksi],[data-retur]')) Barang.detail(t.dataset.detail); });
    }
  });

  function gambarLaporan(ctx, d) {
    var el = $('#lapKasir', ctx.el); if (!el || !d) return;
    var baru = d.filter(function (x) { return x.status === 'baru'; });
    if (!baru.length) { el.innerHTML = ''; return; }
    var buka = HST.invLapBuka;
    el.innerHTML = '<div class="kartu laporan-kasir' + (buka ? ' buka' : '') + '"><button class="lk-kepala" data-x="lap">' + ik('message-circle') + '<span><b>' + baru.length + ' laporan stok dari kasir</b><small>' + baru.slice(0, 2).map(function (x) { return esc(x.produk) + ' · ' + esc(x.jenisLabel); }).join(' — ') + (baru.length > 2 ? ' …' : '') + '</small></span><span class="lk-tombol">' + (buka ? 'Tutup' : 'Tinjau') + ik('chevron-down', 's') + '</span></button><div class="daftar lk-isi">' +
      baru.slice(0, 5).map(function (x) {
        return '<div class="daftar-i"><span class="chip ' + (x.jenis === 'rusak' || x.jenis === 'kedaluwarsa' ? 'bahaya' : 'waspada') + '" style="height:22px">' + esc(x.jenisLabel) + '</span><div class="tengah"><b class="kecil" data-detail="' + esc(x.produk_id) + '" style="cursor:pointer">' + esc(x.produk) + '</b><small>' + esc(x.pelapor) + ' · ' + esc(Fmt.relatif(x.waktu)) + (x.catatan ? ' · "' + esc(x.catatan) + '"' : '') + '</small></div>' +
          '<button class="btn kecil" data-selesai="' + esc(x.id) + '">' + ik('check', 's') + '<span class="sembunyi-hp">Selesai</span></button></div>';
      }).join('') + '</div></div>';
    $('[data-x=lap]', el).onclick = function () { HST.invLapBuka = !HST.invLapBuka; gambarLaporan(ctx, d); };
    $$('[data-selesai]', el).forEach(function (b) {
      b.onclick = function () {
        if (!Barang.online('stok.laporSelesai')) return; Form.sibuk(b, true, '');
        Antrean.tulis('stok.laporSelesai', { id: b.dataset.selesai }, { label: 'Laporan stok selesai', latar: true, pesanOk: function () { return 'Laporan ditandai selesai.'; }, setelah: function () { Shell.segarkanLencana(); }, antre: function () { var k = b.closest('.daftar-i') || b; k.remove(); }, sesudah: [['stok.laporList', {}], ['auth.boot', {}]], lengkap: true }).then(function (res) {
          var bt = res.sesudah && res.sesudah[1]; if (bt && bt.ok) { Sesi.terapkanBoot(bt.data); Shell.gambarMenu(); }
          gambarLaporan(ctx, res.sesudah[0].data); Toast.sukses('Laporan ditandai selesai.');
        }).catch(function (er) { Form.sibuk(b, false); Toast.galat(er.message); });
      };
    });
  }

  /* ---------------- Tab: Daftar Produk ---------------- */
  function tabProduk(ctx, w, s) {
    var PBF = !!Katalog.m.supplier;                                          // hanya untuk yang boleh melihat supplier
    function selPbf(p, hp) {
      var x = Katalog.pbf(p), nama = x.nama ? esc(x.nama) + (x.lain ? ' <span class="redup mini">+' + x.lain + ' lain</span>' : '') : '';
      return '<button class="pbf-sel' + (x.nama ? '' : ' kosong-pbf') + '" data-aksi="pbf" data-pid="' + esc(p.id) + '" title="' + (x.nama ? 'Ganti sumber PBF' : 'Isi sumber PBF') + '">' + (hp || !x.nama ? ik(x.nama ? 'truck' : 'plus', 's') : '') + '<span>' + (nama || 'Isi PBF') + '</span></button>';
    }
    w.innerHTML = '<div class="alat-baris"><div class="input-ikon" style="flex:1;min-width:220px">' + ik('search', 's') + '<input class="input" id="cariInv" placeholder="Cari nama dagang, zat aktif, nomor batch, atau rak…" value="' + esc(s.q) + '"></div>' +
      '<select class="input" id="katInv" style="width:auto"><option value="">Semua kategori</option>' + Katalog.kategori().map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama) + '</option>'; }).join('') + '</select>' + (PBF ? '<select class="input" id="pbfInv" style="width:auto;max-width:220px" aria-label="Saring sumber PBF"><option value="">Semua PBF</option><option value="-">PBF belum diisi</option>' + (Katalog.m.supplier || []).map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nama) + '</option>'; }).join('') + '</select>' : '') + '</div>' +
      '<div class="chip-baris" id="fInv">' + FILTER.map(function (f) { return '<button class="chip-pilih" data-f="' + f[0] + '">' + f[1] + ' <span data-n="' + f[0] + '"></span></button>'; }).join('') + '</div><div id="tblInv"></div>';
    $('#katInv', w).value = s.kat; if (PBF) { $('#pbfInv', w).value = s.pbf || ''; if (!$('#pbfInv', w).value) s.pbf = ''; $('#pbfInv', w).onchange = function (e) { s.pbf = e.target.value; s.hal = 1; gambar(); }; }
    function golong(p) {                                                    // semua saringan yang cocok untuk satu produk, dihitung sekali
      var o = { semua: 1 }; if (p.stok <= 0) o.habis = 1; else if (p.stok <= p.min) o.menipis = 1;
      o[Barang.status(p).kode] = 1; if (Barang.stokTerkunci(p) > 0) o.kedaluwarsa = 1;
      if (Katalog.batch(p.id).some(function (b) { return Barang.levelED(b.ed).level === 'h30'; })) o.h30 = 1;
      return o;
    }
    var bKor = Sesi.bisa('stok'), rp = function (n, kosong) { return n > 0 ? Fmt.rp(n) : '<span class="redup kecil">' + kosong + '</span>'; };
    function gambar() {
      var dasar = Katalog.cari(s.q, { kat: s.kat });
      if (s.q && !dasar.length) { var q = s.q.toLowerCase(); dasar = Katalog.semua().filter(function (p) { return p.aktif && Katalog.batch(p.id).some(function (b) { return b.no.toLowerCase().indexOf(q) > -1; }); }); }
      if (PBF && s.pbf) dasar = dasar.filter(function (p) { var id = Katalog.pbf(p).id; return s.pbf === '-' ? !id : id === s.pbf; });
      var jumlah = {}, daftar = dasar.filter(function (p) { var o = golong(p); Object.keys(o).forEach(function (k) { jumlah[k] = (jumlah[k] || 0) + 1; }); return o[s.f]; });
      FILTER.forEach(function (f) { var n = $('[data-n="' + f[0] + '"]', w); if (n) n.textContent = Fmt.angka(jumlah[f[0]] || 0); });
      $$('#fInv [data-f]', w).forEach(function (b) { b.classList.toggle('aktif', b.dataset.f === s.f); });
      var hal = Math.max(1, Math.ceil(daftar.length / PER)); s.hal = lembar(s.hal, hal);
      var tampil = daftar.slice((s.hal - 1) * PER, s.hal * PER), t = $('#tblInv', w);
      if (!daftar.length) { t.innerHTML = '<div class="kosong">' + ik('package') + 'Tidak ada produk pada filter ini.</div>'; return; }
      t.innerHTML = Rupa.html(function () { return '<div class="tabel-wadah sembunyi-hp-blok"><table class="tabel"><thead><tr><th style="min-width:200px">Produk</th><th>Batch terdekat · rak</th><th>Stok (setara)</th><th class="num">HPP</th><th class="num">Harga jual</th><th>Kedaluwarsa & status</th>' + (PBF ? '<th>Sumber PBF</th>' : '') + '</tr></thead><tbody>' +
        tampil.map(function (p) {
          var b = Barang.edTerdekat(p), stt = Barang.status(p), h = Barang.hargaUtama(p), isiH = (p.satuan.filter(function (x) { return x[0] === h.satuan; })[0] || [0, 1])[1];
          return '<tr data-detail="' + esc(p.id) + '" style="cursor:pointer"><td><div style="display:flex;gap:10px;align-items:center">' + Barang.foto(p) + '<div style="min-width:0"><b>' + esc(p.nama) + '</b><div class="mini redup">' + esc(p.zat || '') + '</div><div class="mini kat-mini"><i class="titik" style="color:' + esc((Katalog.K[p.kat] || {}).warna || '#999') + '"></i>' + esc((Katalog.K[p.kat] || {}).nama || '') + '</div></div></div></td>' +
            '<td class="kecil" style="white-space:nowrap">' + (b ? esc(b.no) : '<span class="redup">—</span>') + '<div class="mini redup">Rak ' + esc(p.rak || '—') + '</div></td>' +
            '<td>' + Barang.kotakSetara(p, p.stok) + '</td><td class="num kecil redup">' + (p.hpp > 0 ? Fmt.rp(p.hpp * isiH) + '<div class="mini">/' + esc(h.satuan) + '</div>' : '—') + '</td><td class="num">' + (h.harga > 0 ? '<b>' + Fmt.rp(h.harga) + '</b><div class="mini redup">/' + esc(h.satuan) + '</div>' : rp(0, 'Belum ada')) + '</td>' +
            '<td><span class="chip ' + stt.kelas + '">' + ik(stt.ikon, 's') + esc(stt.label) + '</span>' + (bKor ? '<br><button class="btn kecil" style="margin-top:6px" data-aksi="koreksi" data-pid="' + esc(p.id) + '" title="Betulkan stok barang ini">' + ik('pencil', 's') + 'Koreksi stok</button>' : '') + '</td>' + (PBF ? '<td class="kecil">' + selPbf(p) + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div>'; }, function () { return '<div class="kartu-hp">' + tampil.map(function (p) {
          var b = Barang.edTerdekat(p), stt = Barang.status(p), h = Barang.hargaUtama(p), isiH = (p.satuan.filter(function (x) { return x[0] === h.satuan; })[0] || [0, 1])[1];
          return '<div class="kp-hp" data-detail="' + esc(p.id) + '"><div class="kp-hp-atas">' + Barang.foto(p, 'foto-sedang') + '<div style="min-width:0;flex:1"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(p.nama) + '</b><span class="chip ' + stt.kelas + '" style="height:22px;flex:none">' + esc(stt.kode === 'aman' ? 'Aman' : stt.label.split(' · ')[0]) + '</span></div>' +
            '<div class="mini redup">' + esc(p.zat || '') + '</div><div class="mini redup" style="margin-top:4px">' + (b ? ik('scan-barcode', 's') + ' ' + esc(b.no) + ' · ' : '') + ik('layers', 's') + ' Rak ' + esc(p.rak || '—') + '</div>' +
            (b && b.ed ? '<div class="mini" style="margin-top:2px">' + ik('calendar', 's') + ' ED ' + Fmt.tgl(b.ed) + '</div>' : '') + '</div></div>' + (PBF ? '<div class="pbf-hp mini"><span class="redup">PBF</span>' + selPbf(p, true) + '</div>' : '') + Barang.kotakSetara(p, p.stok) +
            '<div class="kp-hp-bawah"><div><small class="redup">Harga jual</small><b>' + (h.harga > 0 ? Fmt.rp(h.harga) + '<small class="redup"> /' + esc(h.satuan) + '</small>' : rp(0, 'Belum ada harga')) + '</b>' + (p.hpp > 0 ? '<small class="redup">HPP ' + Fmt.rp(p.hpp * isiH) + '</small>' : '') + '</div>' + (bKor ? '<button class="btn kecil" data-aksi="koreksi" data-pid="' + esc(p.id) + '">' + ik('pencil', 's') + 'Koreksi stok</button>' : ik('chevron-right')) + '</div></div>';
        }).join('') + '</div>'; }) +
        penomoran(s.hal, hal, PER, daftar.length, 'produk');
    }
    gambar();
    var c = $('#cariInv', w); c.addEventListener('input', debounce(function () { s.q = c.value; s.hal = 1; alamat('', ''); gambar(); }, 80));
    $('#katInv', w).onchange = function (e) { s.kat = e.target.value; s.hal = 1; gambar(); };
    w.addEventListener('click', function (e) {
      var f = e.target.closest('[data-f]'); if (f) { s.f = f.dataset.f; s.hal = 1; gambar(); return; }
      var h = e.target.closest('[data-lembar]'); if (h) { s.hal = +h.dataset.lembar; gambar(); keAtas(w); }
    });
  }

  /* ---------------- Tab: Batch & Kedaluwarsa ---------------- */
  function tabBatch(ctx, w, s) {
    var PERB = 50, semua = [], sup = {}; (Katalog.m.supplier || []).forEach(function (z) { sup[z.id] = z.nama; });
    Katalog.semua().forEach(function (p) { if (p.aktif) Katalog.batch(p.id).forEach(function (b) { semua.push({ p: p, b: b, lv: Barang.levelED(b.ed) }); }); });
    semua.sort(function (a, b) { return (a.b.ed || '9999') < (b.b.ed || '9999') ? -1 : 1; });
    var F = [['semua', 'Semua batch'], ['kedaluwarsa', 'Kedaluwarsa'], ['h30', 'H-30'], ['h60', 'H-60'], ['h90', 'H-90'], ['aman', 'Aman']];
    /* Ringkasan & kolom cari digambar sekali; hanya daftarnya yang diganti, supaya ketikan tidak terputus */
    function gambar() {
      var kata = String(s.bq || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
      var cari = kata.length ? semua.filter(function (x) { var t = (x.p.nama + ' ' + x.b.no + ' ' + (x.p.rak || '') + ' ' + (x.p.kode || '') + ' ' + (sup[x.b.sup] || '')).toLowerCase(); return kata.every(function (k) { return t.indexOf(k) > -1; }); }) : semua;
      var d = cari.filter(function (x) { return s.bf === 'semua' || x.lv.level === s.bf || (s.bf === 'aman' && x.lv.level === 'nonED'); }), jml = Math.max(1, Math.ceil(d.length / PERB)); s.bhal = lembar(s.bhal, jml);
      var nilaiKunci = semua.filter(function (x) { return x.lv.level === 'kedaluwarsa'; }).reduce(function (a, x) { return a + x.b.sisa * (x.b.hpp || 0); }, 0);
      var nilaiH30 = semua.filter(function (x) { return x.lv.level === 'h30'; }).reduce(function (a, x) { return a + x.b.sisa * (x.b.hpp || 0); }, 0);
      if (!$('#isiBatch', w)) w.innerHTML = '<div class="stat-mini" style="margin:4px 0 14px"><div><small>Batch aktif</small><b>' + Fmt.angka(semua.length) + '</b></div><div><small>Nilai stok kedaluwarsa (terkunci)</small><b style="color:var(--bahaya)">' + Fmt.rp(nilaiKunci) + '</b></div>' +
        '<div><small>Nilai stok H-30</small><b style="color:var(--waspada)">' + Fmt.rp(nilaiH30) + '</b></div><div><small>Urutan keluar</small><b style="font-size:1rem">FEFO · ED terdekat dulu</b></div></div>' +
        '<div class="alat-baris"><div class="input-ikon" style="flex:1;min-width:220px">' + ik('search', 's') + '<input class="input" id="cariBatch" placeholder="Cari nama obat, nomor batch, rak, atau supplier…" value="' + esc(s.bq || '') + '"></div></div><div id="isiBatch"></div>';
      $('#isiBatch', w).innerHTML = '<div class="chip-baris">' + F.map(function (f) { var n = f[0] === 'semua' ? cari.length : cari.filter(function (x) { return x.lv.level === f[0] || (f[0] === 'aman' && x.lv.level === 'nonED'); }).length; return '<button class="chip-pilih' + (s.bf === f[0] ? ' aktif' : '') + '" data-bf="' + f[0] + '">' + f[1] + ' <span>' + Fmt.angka(n) + '</span></button>'; }).join('') + '</div>' +
        (d.length ? '<div class="tabel-wadah"><table class="tabel tabel-batch"><thead><tr><th>Produk</th><th>No. batch</th><th>Kedaluwarsa</th><th class="num">Sisa</th><th class="num">HPP / ' + 'dasar</th><th class="num">Nilai</th><th>Masuk</th><th>Supplier</th></tr></thead><tbody>' +
          d.slice((s.bhal - 1) * PERB, s.bhal * PERB).map(function (x) {
            return '<tr data-detail="' + esc(x.p.id) + '" style="cursor:pointer' + (x.lv.level === 'kedaluwarsa' ? ';background:var(--bahaya-l)' : '') + '"><td><b class="kecil">' + esc(x.p.nama) + '</b><div class="mini redup">Rak ' + esc(x.p.rak || '—') + '</div></td><td class="kecil">' + esc(x.b.no) + '<div style="margin-top:4px">' + Barang.chipLokasi(x.b.lok) + '</div></td>' +
              '<td>' + Barang.chipED(x.b) + (x.lv.level === 'kedaluwarsa' ? '<div class="mini" style="color:var(--bahaya);margin-top:4px">' + ik('lock', 's') + ' Terkunci, tidak dijual</div>' : '') +
                (Sesi.bisa('pembelian') && x.b.sup && x.b.sisa > 0 && (x.lv.level === 'kedaluwarsa' || x.lv.level === 'h30' || x.lv.level === 'h60') ? '<button class="btn kecil" data-retur="' + esc(x.b.id) + '" style="margin-top:6px">' + ik('rotate-ccw', 's') + 'Retur ke PBF</button>' : '') + '</td>' +
              '<td class="num kecil">' + esc(Barang.rincian(x.p, x.b.sisa)) + '</td><td class="num kecil">' + (x.b.hpp > 0 ? Fmt.rp(x.b.hpp) : '—') + '</td><td class="num kecil"><b>' + (x.b.hpp > 0 ? Fmt.rp(x.b.sisa * x.b.hpp) : '—') + '</b></td>' +
              '<td class="kecil redup">' + Fmt.tgl(x.b.masuk) + '</td><td class="kecil redup">' + esc(sup[x.b.sup] || '—') + '</td></tr>';
          }).join('') + '</tbody></table></div>' + penomoran(s.bhal, jml, PERB, d.length, 'batch') : '<div class="kosong">' + ik('circle-check') + 'Tidak ada batch pada filter ini.</div>') +
        '<p class="mini redup" style="margin-top:10px">Batch kedaluwarsa otomatis dikunci dan tidak akan dipotong saat penjualan. Batch ED dekat atau kedaluwarsa bisa langsung diretur ke PBF lewat tombol <b>Retur</b>.</p>';
    }
    gambar();
    var cb = $('#cariBatch', w); cb.addEventListener('input', debounce(function () { s.bq = cb.value; s.bhal = 1; gambar(); }, 100));
    w.addEventListener('click', function (e) {
      var h = e.target.closest('[data-lembar]'); if (h) { s.bhal = +h.dataset.lembar; gambar(); keAtas(w); return; }
      var r = e.target.closest('[data-retur]'); if (r) { e.stopPropagation(); Retur.formBeli({ batch_id: r.dataset.retur, alasan: 'Kedaluwarsa / ED dekat' }, function () { gambar(); }); return; }
      var f = e.target.closest('[data-bf]'); if (f) { s.bf = f.dataset.bf; s.bhal = 1; gambar(); }
    });
  }

  /* ---------------- Tab: Kartu Stok ---------------- */
  var JENIS = { saldo_awal: ['Saldo awal', 'info'], masuk: ['Masuk', 'sukses'], penjualan: ['Penjualan', 'p'], opname: ['Opname', 'waspada'], retur: ['Retur', 'bahaya'], void: ['Void (batal)', 'bahaya'], retur_jual: ['Retur pelanggan', 'info'], retur_beli: ['Retur ke PBF', 'bahaya'], mutasi: ['Mutasi', 'info'], koreksi: ['Koreksi', 'waspada'] };
  function tabKartu(ctx, w, s) {
    var p = s.kp ? Katalog.produk(s.kp) : null;
    w.innerHTML = '<div class="alat-baris"><div class="input-ikon" style="flex:1;min-width:240px">' + ik('search', 's') + '<input class="input" id="cariKartu" placeholder="Pilih produk untuk melihat kartu stok…" value="' + esc(p ? p.nama : '') + '"></div></div><div id="isiKartu"></div>';
    var isi = $('#isiKartu', w);
    Barang.pilihProduk($('#cariKartu', w), function (x) { s.kp = x.id; alamat('kartu', 'p=' + encodeURIComponent(x.id)); $('#cariKartu', w).value = x.nama; Tarik.tutup(); muat(); });
    function muat() {
      var p = Katalog.produk(s.kp); if (!p) { isi.innerHTML = '<div class="kosong">' + ik('scroll-text') + 'Pilih produk untuk melihat riwayat masuk, keluar, opname, dan saldo stoknya.</div>'; return; }
      if (navigator.onLine === false && !Data.ada('stok.kartu', { produk_id: p.id })) { isi.innerHTML = '<div class="kosong">' + ik('cloud-off') + 'Kartu stok barang ini belum tersimpan di perangkat. Buka sekali saat online.</div>'; return; }
      isi.innerHTML = '<div class="kerangka" style="height:240px;margin-top:12px"></div>';
      Q('stok.kartu', { produk_id: p.id }).then(function (d) {
        if (ctx.basi() || s.kp !== p.id) return;
        var masuk = 0, keluar = 0; d.baris.forEach(function (r) { if (r.qty > 0 && r.jenis !== 'saldo_awal') masuk += r.qty; if (r.qty < 0) keluar -= r.qty; });
        isi.innerHTML = '<div class="kartu-stok-kepala">' + Barang.foto(p, 'foto-sedang') + '<div style="flex:1;min-width:0"><h3>' + esc(p.nama) + '</h3><div class="mini redup">' + esc(p.kode) + ' · satuan dasar ' + esc(p.dasar) + (d.produk.hpp > 0 ? ' · HPP ' + Fmt.rp(d.produk.hpp) : '') + '</div>' + (Sesi.bisa('stok') ? '<button class="btn kecil" style="margin-top:8px" data-aksi="koreksi" data-pid="' + esc(p.id) + '">' + ik('pencil', 's') + 'Koreksi stok</button>' : '') + '</div>' +
          '<div class="stat-mini tiga" style="flex:1.4;min-width:280px"><div><small>Stok sekarang</small><b>' + esc(Barang.rincian(p, d.produk.stok)) + '</b></div><div><small>Masuk (periode tampil)</small><b style="color:var(--sukses)">+' + Fmt.angka(masuk) + '</b></div><div><small>Keluar</small><b>-' + Fmt.angka(keluar) + '</b></div></div></div>' +
          '<div class="tabel-wadah"><table class="tabel"><thead><tr><th>Waktu</th><th>Jenis</th><th>Batch</th><th class="num">Masuk</th><th class="num">Keluar</th><th class="num">Saldo</th><th>Oleh</th><th>Keterangan</th></tr></thead><tbody>' +
          d.baris.map(function (r) {
            var j = JENIS[r.jenis] || [r.jenis, ''];
            return '<tr><td class="kecil" style="white-space:nowrap">' + esc(Fmt.tglJam(r.waktu)) + '</td><td><span class="chip ' + j[1] + '" style="height:22px">' + esc(j[0]) + '</span></td><td class="kecil">' + esc(r.batch || '—') + '</td>' +
              '<td class="num kecil" style="color:var(--sukses)">' + (r.qty > 0 ? '+' + Fmt.angka(r.qty) : '') + '</td><td class="num kecil">' + (r.qty < 0 ? Fmt.angka(-r.qty) : '') + '</td><td class="num"><b>' + Fmt.angka(r.saldo) + '</b></td>' +
              '<td class="kecil redup">' + esc(r.pelaku || '') + '</td><td class="mini redup">' + esc(r.ref || '') + (r.catatan ? '<br>' + esc(r.catatan) : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>' + (d.terbatas ? '<p class="mini redup" style="margin-top:8px">Menampilkan 300 catatan terakhir. Riwayat lengkap ada di tab Log_Stok Google Sheets.</p>' : '') +
          '<p class="mini redup" style="margin-top:8px">Jumlah dalam satuan dasar (' + esc(p.dasar) + ').</p>';
      }).catch(function (er) { isi.innerHTML = '<div class="kosong">' + ik('circle-alert') + esc(er.message) + '</div>'; });
    }
    muat();
  }

  /* ---------------- Tab: Stok Opname ---------------- */
  function tabOpname(ctx, w, s) {
    var d = draft(), raks = {};
    Katalog.semua().forEach(function (p) { if (p.aktif && p.rak) raks[p.rak.split('-')[0]] = 1; });
    w.innerHTML = '<div class="panduan kecil" style="margin:4px 0 14px">' + ik('info', 's') + ' Hitung barang di rak, isi jumlah fisik per batch (boleh dalam Box/Strip/Tablet). Hitungan tersimpan otomatis di perangkat ini sampai Anda menekan <b>Simpan opname</b>. Hanya batch yang diisi yang dikirim.</div>' +
      '<div class="lo-ajak">' + ik('printer') + '<span><b>Hitung manual di kertas dulu?</b><small>Cetak daftar semua obat dan alkes per kategori dan rak, lalu isi hasilnya di sini.</small></span><button class="btn garis-p" data-aksi="lembar">' + ik('printer', 's') + 'Cetak lembar</button></div>' +
      '<div class="alat-baris"><div class="input-ikon" style="flex:1;min-width:200px">' + ik('search', 's') + '<input class="input" id="cariOpn" placeholder="Cari produk…" value="' + esc(s.oq) + '"></div>' +
      '<select class="input" id="katOpn" style="width:auto"><option value="">Semua kategori</option>' + Katalog.kategori().map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama) + '</option>'; }).join('') + '</select>' +
      '<select class="input" id="rakOpn" style="width:auto"><option value="">Semua rak</option>' + Object.keys(raks).sort().map(function (r) { return '<option value="' + esc(r) + '">Rak ' + esc(r) + '</option>'; }).join('') + '</select></div>' +
      '<div id="daftarOpn"></div><div class="bar-opname" id="barOpn"></div><div id="riwayatOpn" style="margin-top:20px"></div>';
    $('#katOpn', w).value = s.okat; $('#rakOpn', w).value = s.orak;
    function baris(p, b) {
      var sat = Barang.satuanTurun(p).slice(0, 3), v = d[b.id] || {};
      return '<div class="baris-opname" data-b="' + esc(b.id) + '" data-p="' + esc(p.id) + '"><div class="bo-info">' + Barang.foto(p, 'foto-mini') + '<div style="min-width:0"><b class="kecil">' + esc(p.nama) + '</b><div class="mini redup">' + esc(b.no) + ' · ED ' + (b.ed ? Fmt.tgl(b.ed) : '—') + ' · Rak ' + esc(p.rak || '—') + ' ' + Barang.chipLokasi(b.lok) + '</div></div></div>' +
        '<div class="bo-sistem mini"><span class="redup">Sistem</span><b>' + esc(Barang.rincian(p, b.sisa)) + '</b></div>' +
        '<div class="bo-input">' + sat.map(function (x) { return '<label><input class="input angka" type="number" min="0" inputmode="numeric" data-isi="' + x[1] + '" data-sat="' + esc(x[0]) + '" value="' + (v[x[0]] != null ? esc(v[x[0]]) : '') + '" placeholder="0"><span>' + esc(x[0]) + '</span></label>'; }).join('') + '</div>' +
        '<div class="bo-selisih mini" data-sel><span class="redup">belum dihitung</span></div></div>';
    }
    function hitungBaris(el) {
      var inp = $$('input', el), ada = inp.some(function (i) { return i.value !== ''; }), tot = 0, v = {};
      inp.forEach(function (i) { if (i.value !== '') { tot += Math.max(0, Math.floor(+i.value) || 0) * (+i.dataset.isi); v[i.dataset.sat] = i.value; } });
      var b = (Katalog.batch(el.dataset.p).filter(function (x) { return x.id === el.dataset.b; })[0]) || { sisa: 0 }, sel = tot - b.sisa, sx = $('[data-sel]', el);
      if (!ada) { sx.innerHTML = '<span class="redup">belum dihitung</span>'; delete d[el.dataset.b]; el.classList.remove('dihitung'); }
      else { d[el.dataset.b] = v; v._fisik = tot; el.classList.add('dihitung'); sx.innerHTML = sel === 0 ? '<span style="color:var(--sukses)">' + ik('check', 's') + ' sesuai</span>' : '<b style="color:' + (sel < 0 ? 'var(--bahaya)' : 'var(--info)') + '">' + (sel > 0 ? '+' : '') + Fmt.angka(sel) + '</b> <span class="redup">' + esc(Katalog.produk(el.dataset.p).dasar) + '</span>'; }
    }
    var peta = null; function petaBatch() { if (!peta) { peta = {}; Katalog.semua().forEach(function (p) { Katalog.batch(p.id).forEach(function (b) { peta[b.id] = [p, b]; }); }); } return peta; }     // sekali saja, bukan tiap ketikan
    function ringkas() {
      var n = 0, nSel = 0, nilai = 0, P = petaBatch();
      Object.keys(d).forEach(function (bid) {
        var x = d[bid]; if (!x || x._fisik == null) return; var pb = P[bid]; if (!pb) return; n++; var sel = x._fisik - pb[1].sisa; if (sel) { nSel++; nilai += sel * (pb[0].hpp || 0); }
      });
      simpanDraft(d);
      $('#barOpn', w).innerHTML = n ? '<div><b>' + Fmt.angka(n) + ' batch dihitung</b><span class="redup"> · ' + Fmt.angka(nSel) + ' selisih · nilai ' + Fmt.rp(nilai) + '</span></div><div style="display:flex;gap:8px"><button class="btn kecil" data-x="kosong">Kosongkan</button><button class="btn utama" data-x="simpan">' + ik('check', 's') + 'Simpan opname</button></div>' : '';
      $('#barOpn', w).classList.toggle('tampil', n > 0);
    }
    function gambar(penuh) {
      var daftar = Katalog.cari(s.oq, { kat: s.okat }).filter(function (p) { return !s.orak || String(p.rak).split('-')[0] === s.orak; });
      var R = [], html = '', n = 0, total = 0, kosong = [], giliran = gambar.ke = (gambar.ke || 0) + 1; peta = null;
      daftar.forEach(function (p) {
        var L = Katalog.batch(p.id).filter(function (b) { return b.id.indexOf('lokal-') !== 0; }); if (!L.length && p.stok <= 0) kosong.push(p);
        L.forEach(function (b) { total++; if (n < s.on) { R.push([p, b]); n++; } });
      });
      if (total > n) html += '<div style="text-align:center;margin-top:12px"><button class="btn" data-lagi>Tampilkan ' + Fmt.angka(Math.min(150, total - n)) + ' lagi</button><p class="mini redup" style="margin-top:6px">' + Fmt.angka(n) + ' dari ' + Fmt.angka(total) + ' batch tampil</p></div>';
      // Barang yang di sistem kosong tidak punya batch untuk dihitung: bila ternyata ada di rak, catat lewat Koreksi stok
      if (kosong.length) html += '<div class="opn-kosong"><div class="kecil"><b>' + Fmt.angka(kosong.length) + ' barang tercatat kosong</b><span class="redup"> · bila ternyata ada di rak, catat lewat Koreksi stok.</span></div>' + (s.oq || s.okat || s.orak ? kosong.slice(0, 20).map(function (p) {
        return '<div class="opn-kosong-i"><span class="kecil"><b>' + esc(p.nama) + '</b> <span class="redup mini">Rak ' + esc(p.rak || '—') + '</span></span><button class="btn kecil" data-aksi="koreksi" data-pid="' + esc(p.id) + '">' + ik('pencil', 's') + 'Koreksi stok</button></div>'; }).join('') + (kosong.length > 20 ? '<p class="mini redup" style="margin-top:6px">20 dari ' + Fmt.angka(kosong.length) + ' ditampilkan. Ketik namanya untuk mempersempit.</p>' : '')
        : '<div class="mini redup" style="margin-top:4px">Ketik nama barangnya di kolom cari di atas.</div>') + '</div>';
      var isiR = function (L) { return L.map(function (x) { return baris(x[0], x[1]); }).join(''); }, AWAL = penuh || window.scrollY > 500 ? s.on : 30;                           // v1.15.0: 30 baris pertama langsung tampil, sisanya menyusul sepersekian detik kemudian
      $('#daftarOpn', w).innerHTML = R.length || html ? '<div id="opnBaris">' + isiR(R.slice(0, AWAL)) + '</div>' + html : '<div class="kosong">' + ik('clipboard-list') + 'Tidak ada batch pada filter ini.</div>';
      var tandai = function (L) { L.forEach(function (el) { if (d[el.dataset.b]) hitungBaris(el); }); };
      tandai($$('.baris-opname', w)); ringkas();
      (function susul(i) {
        if (i >= R.length) return;
        setTimeout(function () { var o = $('#opnBaris', w); if (giliran !== gambar.ke || !o) return; var a = o.children.length; o.insertAdjacentHTML('beforeend', isiR(R.slice(i, i + 40))); tandai([].slice.call(o.children, a)); susul(i + 40); }, 40);
      })(AWAL);      // v1.15.0: hanya baris yang sudah diisi yang dihitung
    }
    gambar();
    var c = $('#cariOpn', w); c.addEventListener('input', debounce(function () { s.oq = c.value; s.on = 150; gambar(); }, 100));
    $('#daftarOpn', w).addEventListener('click', function (e) { if (e.target.closest('[data-lagi]')) { s.on += 150; gambar(true); } });
    $('#katOpn', w).onchange = function (e) { s.okat = e.target.value; s.on = 150; gambar(); };
    $('#rakOpn', w).onchange = function (e) { s.orak = e.target.value; s.on = 150; gambar(); };
    $('#daftarOpn', w).addEventListener('input', function (e) { var r = e.target.closest('.baris-opname'); if (r) { hitungBaris(r); ringkas(); } });
    $('#barOpn', w).addEventListener('click', function (e) {
      var x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'kosong') { Modal.konfirmasi({ judul: 'Kosongkan hitungan?', pesan: 'Semua angka fisik yang sudah diisi akan dihapus dari perangkat ini.', ya: 'Kosongkan' }).then(function (ya) { if (ya) { d = {}; simpanDraft(d); gambar(); } }); return; }
      var sis = {}; Katalog.semua().forEach(function (p) { Katalog.batch(p.id).forEach(function (b) { sis[b.id] = b.sisa; }); });
      var item = Object.keys(d).filter(function (bid) { return d[bid] && d[bid]._fisik != null && sis[bid] !== undefined; }).map(function (bid) { return { batch_id: bid, fisik: d[bid]._fisik, sistem: sis[bid] }; });
      if (!item.length) { Toast.info('Belum ada batch yang dihitung.'); return; }
      Modal.buka({
        judul: 'Simpan stok opname',
        isi: '<p>' + item.length + ' batch akan dicatat. Batch yang berbeda dengan sistem akan disesuaikan dan tercatat di kartu stok.</p><div class="medan" style="margin-top:14px"><label>Catatan (opsional)</label><input class="input" id="catOpn" maxlength="200" placeholder="mis. Opname akhir bulan rak A"></div>',
        kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="yaOpn">' + ik('check', 's') + 'Simpan</button>',
        saatBuka: function (lp, m) {
          lp.querySelector('#yaOpn').onclick = function () {
            var btn = this, cat = lp.querySelector('#catOpn').value, PAKET = 200, i = 0, sel = 0, nilai = 0, antre = false; Form.sibuk(btn, true);
            // Server menerima maksimal 400 batch sekali simpan. Hitungan yang banyak dikirim bertahap; yang sudah tersimpan langsung dicoret dari hitungan.
            (function kirim() {
              var bag = item.slice(i, i + PAKET), akhir = i + PAKET >= item.length;
              if (item.length > PAKET) btn.innerHTML = ik('loader-circle', 'putar') + 'Menyimpan ' + Fmt.angka(Math.min(i + PAKET, item.length)) + ' / ' + Fmt.angka(item.length);
              return Antrean.kirim('stok.opname', { item: bag, catatan: cat }, { sesudah: akhir ? Barang.sesudah([['opname.riwayat', {}]]) : undefined, label: 'Stok opname · ' + bag.length + ' batch', latar: true, pesanOk: function (h) { return 'Opname tersimpan: ' + Fmt.angka(h.item_selisih) + ' batch disesuaikan (' + Fmt.rp(h.nilai_selisih) + ').'; } }).then(function (res) {
                bag.forEach(function (x) { delete d[x.batch_id]; }); simpanDraft(d); i += PAKET;
                if (res.antre) antre = true; else { sel += res.data.item_selisih; nilai += res.data.nilai_selisih; }
                if (!akhir) return kirim();
                m.tutup(); d = {}; simpanDraft(d);
                if (res.antre) { gambar(); if (!res.latar) Toast.sukses('Opname disimpan di perangkat. Terkirim otomatis saat online.'); return; }
                Katalog.terimaSesudah(res);
                Toast.sukses('Opname tersimpan: ' + Fmt.angka(sel) + ' batch disesuaikan (' + Fmt.rp(nilai) + ').');
              });
            })().catch(function (er) { Form.sibuk(btn, false); if (i) { m.tutup(); Katalog.sinkron(true); gambar(); } Toast.galat(er.message + (i ? ' ' + Fmt.angka(Math.min(i, item.length)) + ' batch pertama sudah tersimpan; sisanya masih ada di hitungan, tekan Simpan opname lagi.' : '')); });
          };
        }
      });
    });
    Q('opname.riwayat', {}).then(function (r) {
      if (ctx.basi()) return;
      $('#riwayatOpn', w).innerHTML = '<h4 style="margin-bottom:8px">Riwayat opname</h4>' + (r.length ? '<div class="tabel-wadah"><table class="tabel"><thead><tr><th>Waktu</th><th>Oleh</th><th class="num">Dihitung</th><th class="num">Selisih</th><th class="num">Nilai selisih</th><th>Catatan</th></tr></thead><tbody>' +
        r.map(function (x) { return '<tr><td class="kecil">' + esc(Fmt.tglJam(x.tanggal)) + '</td><td class="kecil">' + esc(x.pelaku) + '</td><td class="num">' + Fmt.angka(x.item_dihitung) + '</td><td class="num">' + Fmt.angka(x.item_selisih) + '</td><td class="num" style="color:' + (x.nilai_selisih < 0 ? 'var(--bahaya)' : 'inherit') + '">' + Fmt.rp(x.nilai_selisih) + '</td><td class="mini redup">' + esc(x.catatan || '') + '</td></tr>'; }).join('') +
        '</tbody></table></div>' : '<p class="redup kecil">Belum ada opname.</p>');
    }).catch(function () { });
  }
})();
