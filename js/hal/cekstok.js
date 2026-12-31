/* =====================================================================
 * ALAMIN POS — Cek Stok (Kasir)
 * Cari obat secepat mengetik: nama dagang, zat aktif, barcode (scanner USB),
 * atau nomor rak. Data dari katalog di perangkat → tetap jalan saat offline.
 * Tidak menampilkan harga modal (server memang tidak mengirimnya ke kasir).
 * ===================================================================== */
(function () {
  var PER = 40;
  function st() { return HST.cekstok = HST.cekstok || { q: '', kat: '', n: PER }; }
  Router.daftar('cekstok', {
    judul: 'Cek Stok', pakaiKatalog: true,
    render: function (ctx) {
      var s = st(); if (ctx.q.q != null) s.q = ctx.q.q;
      if (!Katalog.siap) { Barang.menungguKatalog(ctx.el); return; }
      var offline = navigator.onLine === false;
      ctx.el.innerHTML =
        '<div class="cek-kepala cs-kepala"><div class="cek-judul"><h1>Cek Stok & Harga</h1><button class="btn kecil' + ((Sesi.boot.badge || {}).perluPindah ? ' garis-p' : '') + '" data-aksi="mutasi">' + ik('move', 's') + 'Gudang ⇄ Etalase' + ((Sesi.boot.badge || {}).perluPindah ? ' <span class="lencana statis">' + Sesi.boot.badge.perluPindah + '</span>' : '') + '</button><button class="btn kecil" data-aksi="lembar">' + ik('printer', 's') + 'Lembar opname</button></div><p class="redup kecil">' + ik(offline ? 'cloud-off' : 'cloud', 's') + ' Katalog di perangkat · diperbarui ' + esc((Katalog.waktu || '').slice(11) || '-') + (offline ? ' · <b>sedang offline</b>, pencarian tetap jalan' : '') + '</p>' +
        '<div class="input-ikon cari-besar">' + ik('search') + '<input class="input" id="cariCek" placeholder="Nama obat, zat aktif, barcode, atau rak…" value="' + esc(s.q) + '" autocomplete="off" enterkeyhint="search"></div>' +
        '<div class="chip-baris"><button class="chip-pilih' + (!s.kat ? ' aktif' : '') + '" data-kat="">Semua</button>' + Katalog.kategori().filter(function (k) { return k.aktif && !k.otomatis; }).map(function (k) {
          return '<button class="chip-pilih' + (s.kat === k.id ? ' aktif' : '') + '" data-kat="' + esc(k.id) + '"><i class="titik" style="color:' + esc(Barang.warnaKat(k)) + '"></i>' + esc(k.nama) + '</button>';
        }).join('') + '</div></div><div id="hasilCek"></div>';
      var cari = $('#cariCek', ctx.el), w = $('#hasilCek', ctx.el);
      function gambar() {
        var d = Katalog.cari(s.q, { kat: s.kat }), tampil = d.slice(0, s.n);
        if (!d.length) { w.innerHTML = '<div class="kartu kosong">' + ik('search') + '<h3>Obat tidak ditemukan</h3><p class="redup">Periksa ejaan, coba zat aktifnya, atau tanyakan ke apoteker.</p></div>'; return; }
        w.innerHTML = '<div class="daftar-cek">' + tampil.map(function (p) {
          var jual = Barang.stokJual(p), b = Katalog.batch(p.id).filter(function (x) { return Barang.levelED(x.ed).level !== 'kedaluwarsa'; })[0], kunci = Barang.stokTerkunci(p);
          var habis = jual <= 0, nG = habis && Kandungan.siap() ? Kandungan.jumlah(p) : 0;
          return '<button class="kartu-cek' + (habis ? ' habis' : '') + '" data-pid="' + esc(p.id) + '">' + Barang.foto(p, 'foto-sedang') +
            '<div class="kc-isi"><div class="kc-atas"><b>' + esc(p.nama) + '</b>' + (habis ? '<span class="chip bahaya" style="height:22px">Habis</span>' : jual <= p.min ? '<span class="chip waspada" style="height:22px">Menipis</span>' : '') + '</div>' +
            '<div class="mini redup">' + esc(p.zat || '') + '</div>' +
            '<div class="kc-tag">' + Barang.golBadge(p.gol, true) + (p.resep ? '<span class="chip bahaya" style="height:20px;font-size:.7rem">' + ik('stethoscope', 's') + 'Resep</span>' : '') + '<span class="chip" style="height:20px;font-size:.7rem">' + ik('layers', 's') + 'Rak ' + esc(p.rak || '—') + '</span></div>' +
            '<div class="kc-stok"><span><small class="redup">Stok siap jual</small><b>' + esc(habis ? '0 ' + p.dasar : Barang.rincian(p, jual)) + '</b></span>' + (b && b.ed ? '<span><small class="redup">ED terdekat</small>' + Barang.chipED(b) + '</span>' : '') + '</div>' +
            (function () { var L = Barang.stokLokasi(p); return L.gudangJual > 0 ? '<div class="kc-lok mini">' + Barang.chipLokasi('etalase') + ' ' + esc(L.etalaseJual > 0 ? Barang.rincian(p, L.etalaseJual) : 'kosong') + ' · ' + Barang.chipLokasi('gudang') + ' ' + esc(Barang.rincian(p, L.gudangJual)) + '</div>' : ''; })() +
            (nG ? '<span class="kd-ada">' + ik('pill', 's') + nG + ' pengganti, kandungan sama persis</span>' : '') +
            (kunci ? '<div class="mini" style="color:var(--bahaya)">' + ik('lock', 's') + ' ' + esc(Barang.rincian(p, kunci)) + ' kedaluwarsa — jangan dijual</div>' : '') +
            '<div class="kc-harga">' + p.satuan.slice().reverse().map(function (x) { return '<span>' + esc(x[0]) + ' <b>' + (x[2] > 0 ? Fmt.rp(x[2]) : 'Belum ada harga') + '</b>' + ((x[4] || []).length ? ' <small class="grosir-info">≥' + x[4][0][0] + ' ' + Fmt.rp(x[4][0][1]) + '</small>' : '') + '</span>'; }).join('') + '</div></div></button>';
        }).join('') + '</div>' + (d.length > s.n ? '<div style="text-align:center;margin-top:14px"><button class="btn" data-aksi="lagi">Tampilkan lebih banyak (' + (d.length - s.n) + ')</button></div>' : '') +
          '<p class="mini redup" style="text-align:center;margin-top:12px">' + Fmt.angka(d.length) + ' produk ditemukan</p>';
      }
      gambar(); Kandungan.siap(function () { if (!ctx.basi()) gambar(); });
      cari.addEventListener('input', debounce(function () { s.q = cari.value; s.n = PER; gambar(); }, 60));
      cari.addEventListener('keydown', function (e) {                       // scanner barcode mengirim Enter
        if (e.key !== 'Enter') return; e.preventDefault();
        var r = Katalog.cari(cari.value, { kat: s.kat }); if (r.length === 1) Barang.detail(r[0].id);
      });
      ctx.on('click', '[data-kat]', function (e, t) { s.kat = t.dataset.kat; s.n = PER; $$('[data-kat]', ctx.el).forEach(function (x) { x.classList.toggle('aktif', x === t); }); gambar(); });
      ctx.on('click', '[data-pid]', function (e, t) { Barang.detail(t.dataset.pid); });
      ctx.aksi('lagi', function () { s.n += PER; gambar(); });
      ctx.aksi('lembar', LembarOpname.buka);
      ctx.aksi('mutasi', function () { Mutasi.buka(); });
      if (ctx.q.pindah) ctx.nanti(function () { Mutasi.buka(); });
      ctx.nanti(function () { if (window.matchMedia('(min-width: 768px)').matches) cari.focus(); });
    }
  });
})();
