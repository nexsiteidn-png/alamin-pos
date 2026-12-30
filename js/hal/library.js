/* =====================================================================
 * ALAMIN POS — Library Produk (Owner)
 * Kotak kategori berinisial (gaya Moka), tampilan Grid bergambar atau Daftar,
 * cari instan dari katalog di perangkat. Klik produk → ubah.
 * ===================================================================== */
(function () {
  var PER = 60;
  function st() { return HST.library = HST.library || { kat: '', q: '', tampil: 'grid', status: 'aktif', fav: false, n: PER }; }
  Router.daftar('library', {
    judul: 'Library', pakaiKatalog: true,
    render: function (ctx) {
      var s = st(); if (ctx.q.q != null) s.q = ctx.q.q;
      if (!Katalog.siap) { Barang.menungguKatalog(ctx.el); return; }
      var semua = Katalog.semua(), kat = Katalog.kategori();
      var nTanpa = semua.filter(function (p) { return p.aktif && Barang.tanpaHarga(p); }).length;
      var hitung = {}; semua.forEach(function (p) { if (p.aktif) hitung[p.kat] = (hitung[p.kat] || 0) + 1; });
      ctx.el.innerHTML =
        '<div class="kepala-hal"><div><h1>Library Produk</h1><p>' + Fmt.angka(semua.filter(function (p) { return p.aktif; }).length) + ' produk aktif di ' + kat.filter(function (k) { return k.aktif; }).length + ' kategori. Pencarian berjalan dari data di perangkat, jadi tetap cepat walau offline.</p></div>' +
        '<div class="aksi">' + (Sesi.me && Sesi.me.peran === 'owner' ? '<a class="btn" href="#/pengaturan/impor">' + ik('upload', 's') + 'Impor Excel</a>' : '') + '<button class="btn" data-aksi="kategori">' + ik('layers', 's') + 'Kategori</button><button class="btn utama" data-aksi="tambah">' + ik('plus', 's') + 'Tambah produk</button></div></div>' +
        '<div class="ubin-baris" role="tablist">' +
        '<button class="ubin' + (!s.kat ? ' aktif' : '') + '" data-kat=""><span class="ubin-kat" style="background:var(--sisi)">AI</span><span><b>Semua item</b><small>' + Fmt.angka(semua.filter(function (p) { return p.aktif; }).length) + '</small></span></button>' +
        kat.filter(function (k) { return k.aktif; }).map(function (k) {
          return '<button class="ubin' + (s.kat === k.id ? ' aktif' : '') + '" data-kat="' + esc(k.id) + '"><span class="ubin-kat" style="background:' + esc(k.warna) + '">' + esc(k.inisial) + '</span><span><b>' + esc(k.nama) + '</b><small>' + Fmt.angka(hitung[k.id] || 0) + '</small></span></button>';
        }).join('') + '</div>' +
        '<div class="alat-baris"><div class="input-ikon" style="flex:1;min-width:220px">' + ik('search', 's') + '<input class="input" id="cariLib" placeholder="Cari nama, zat aktif, kode, barcode, atau rak…" value="' + esc(s.q) + '"></div>' +
        '<select class="input" id="stLib" style="width:auto"><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>' + (nTanpa || s.status === 'tanpa' ? '<option value="tanpa">Belum ada harga (' + Fmt.angka(nTanpa) + ')</option>' : '') + '<option value="semua">Semua</option></select>' +
        '<label class="chip-saklar"><input type="checkbox" id="favLib"' + (s.fav ? ' checked' : '') + '>' + ik('star', 's') + 'Favorit</label>' +
        '<div class="segmen" id="tampilLib"><button data-v="grid" title="Grid">' + ik('grid-2x2', 's') + '</button><button data-v="daftar" title="Daftar">' + ik('list', 's') + '</button></div></div>' +
        '<div id="hasilLib"></div>';
      $('#stLib', ctx.el).value = s.status;
      $$('#tampilLib button', ctx.el).forEach(function (b) { b.classList.toggle('aktif', b.dataset.v === s.tampil); });
      function gambar() {
        var daftar = Katalog.cari(s.q, { aktif: false, kat: s.kat }).filter(function (p) { return s.status === 'semua' || (s.status === 'tanpa' ? p.aktif && Barang.tanpaHarga(p) : (s.status === 'aktif') === p.aktif); }).filter(function (p) { return !s.fav || p.fav; });
        var w = $('#hasilLib', ctx.el), tampil = daftar.slice(0, s.n);
        if (!daftar.length) { w.innerHTML = '<div class="kartu kosong">' + ik('package') + '<h3>Tidak ada produk yang cocok</h3><p class="redup">Coba kata lain, atau tambah produk baru.</p></div>'; return; }
        if (s.tampil === 'grid') {
          w.innerHTML = '<div class="grid-produk">' + tampil.map(function (p) {
            var h = Barang.hargaUtama(p), stt = Barang.status(p);
            return '<button class="kartu-produk' + (p.aktif ? '' : ' mati') + '" data-pid="' + esc(p.id) + '">' + (p.fav ? '<span class="bintang">' + ik('star', 's') + '</span>' : '') + Barang.foto(p, 'kp-foto') +
              '<span class="kp-nama">' + esc(p.nama) + '</span><span class="kp-zat">' + esc(p.zat || (Katalog.K[p.kat] || {}).nama || '') + '</span>' +
              '<span class="kp-bawah"><b class="angka">' + (h.harga > 0 ? Fmt.rp(h.harga) + '<small>/' + esc(h.satuan) + '</small>' : '<small>Belum ada harga</small>') + '</b><span class="titik-st ' + stt.kelas + '" title="' + esc(stt.label) + '"></span></span></button>';
          }).join('') + '</div>';
        } else {
          w.innerHTML = '<div class="kartu" style="padding-bottom:4px"><div class="tabel-wadah"><table class="tabel"><thead><tr><th>Produk</th><th>Kategori</th><th>Golongan</th><th>Satuan & harga jual</th><th class="num">Stok</th><th>Rak</th></tr></thead><tbody>' +
            tampil.map(function (p) {
              return '<tr data-pid="' + esc(p.id) + '" style="cursor:pointer' + (p.aktif ? '' : ';opacity:.5') + '"><td><div style="display:flex;gap:10px;align-items:center">' + Barang.foto(p) + '<div style="min-width:0"><b>' + esc(p.nama) + '</b><div class="mini redup">' + esc(p.kode) + (p.zat ? ' · ' + esc(p.zat) : '') + '</div></div></div></td>' +
                '<td class="kecil">' + esc((Katalog.K[p.kat] || {}).nama || '') + '</td><td>' + Barang.golBadge(p.gol, true) + '</td>' +
                '<td class="kecil">' + p.satuan.map(function (x) { return esc(x[0]) + ' <b class="angka">' + (x[2] > 0 ? Fmt.rp(x[2]) : 'belum ada harga') + '</b>'; }).join('<br>') + '</td>' +
                '<td class="num kecil">' + esc(Barang.rincian(p, p.stok)) + '</td><td class="kecil">' + esc(p.rak || '—') + '</td></tr>';
            }).join('') + '</tbody></table></div></div>';
        }
        if (daftar.length > s.n) w.insertAdjacentHTML('beforeend', '<div style="text-align:center;margin-top:16px"><button class="btn" data-aksi="lagi">Tampilkan lebih banyak (' + Fmt.angka(daftar.length - s.n) + ' lagi)</button></div>');
        w.insertAdjacentHTML('beforeend', '<p class="mini redup" style="margin-top:12px;text-align:center">' + Fmt.angka(daftar.length) + ' produk · katalog diperbarui ' + esc((Katalog.waktu || '').slice(11) || '-') + '</p>');
      }
      gambar();
      var cari = $('#cariLib', ctx.el);
      cari.addEventListener('input', debounce(function () { s.q = cari.value; s.n = PER; gambar(); }, 80));
      cari.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var r = Katalog.cari(cari.value, { aktif: false }); if (r.length === 1) Barang.formProduk(r[0]); } });
      $('#stLib', ctx.el).onchange = function (e) { s.status = e.target.value; s.n = PER; gambar(); };
      $('#favLib', ctx.el).onchange = function (e) { s.fav = e.target.checked; gambar(); };
      $('#tampilLib', ctx.el).onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; s.tampil = b.dataset.v; $$('#tampilLib button', ctx.el).forEach(function (x) { x.classList.toggle('aktif', x === b); }); gambar(); };
      ctx.on('click', '[data-kat]', function (e, t) { s.kat = t.dataset.kat; s.n = PER; $$('[data-kat]', ctx.el).forEach(function (x) { x.classList.toggle('aktif', x === t); }); gambar(); });
      ctx.on('click', '[data-pid]', function (e, t) { Barang.formProduk(Katalog.produk(t.dataset.pid)); });
      ctx.aksi('tambah', function () { Barang.formProduk(null); });
      ctx.aksi('kategori', Barang.kelolaKategori);
      ctx.aksi('lagi', function () { s.n += PER; gambar(); });
    }
  });
})();
