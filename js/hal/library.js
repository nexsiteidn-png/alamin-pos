/* =====================================================================
 * ALAMIN POS — Library Produk (Owner)
 * Kotak kategori berinisial (gaya Moka), tampilan Grid bergambar atau Daftar,
 * cari instan dari katalog di perangkat. Klik produk → ubah.
 * ===================================================================== */
(function () {
  var PER = 60;
  function GOLONGAN() { return (Katalog.m && Katalog.m.golongan) || []; }           // [kode, nama, wajib resep, golongan khusus]
  function st() { return HST.library = HST.library || { kat: '', q: '', tampil: 'grid', status: 'aktif', gol: '', fav: false, n: PER, pilih: null }; }
  Router.daftar('library', {
    judul: 'Library', pakaiKatalog: true,
    render: function (ctx) {
      var s = st(); if (ctx.q.q != null) s.q = ctx.q.q;
      if (!Katalog.siap) { Barang.menungguKatalog(ctx.el); return; }
      var semua = Katalog.semua(), kat = Katalog.kategori();
      var siapZat = Kandungan.siap(function () { if (!ctx.basi()) Router.segarkanDiam(); }), nZat = siapZat || s.status === 'zat' ? semua.filter(Kandungan.perlu).length : 0, nTanpa = semua.filter(function (p) { return p.aktif && Barang.tanpaHarga(p); }).length;
      var hitung = {}, hitungGol = {}; semua.forEach(function (p) { if (p.aktif) { hitung[p.kat] = (hitung[p.kat] || 0) + 1; hitungGol[p.gol] = (hitungGol[p.gol] || 0) + 1; } });
      ctx.el.innerHTML =
        '<div class="kepala-hal"><div><h1>Library Produk</h1><p>' + Fmt.angka(semua.filter(function (p) { return p.aktif; }).length) + ' produk aktif di ' + kat.filter(function (k) { return k.aktif; }).length + ' kategori. Pencarian berjalan dari data di perangkat, jadi tetap cepat walau offline.</p></div>' +
        '<div class="aksi">' + (Sesi.me && Sesi.me.peran === 'owner' ? '<a class="btn" href="#/pengaturan/impor">' + ik('upload', 's') + 'Impor Excel</a>' : '') + '<button class="btn' + (s.pilih ? ' garis-p' : '') + '" data-aksi="pilih">' + ik('clipboard-list', 's') + (s.pilih ? 'Selesai memilih' : 'Pilih banyak') + '</button><button class="btn" data-aksi="rak">' + ik('map-pin', 's') + 'Nomor rak</button><button class="btn" data-aksi="kategori">' + ik('layers', 's') + 'Kategori</button><button class="btn utama" data-aksi="tambah">' + ik('plus', 's') + 'Tambah produk</button></div></div>' +
        '<div class="ubin-baris" role="tablist">' +
        '<button class="ubin' + (!s.kat ? ' aktif' : '') + '" data-kat="">' + Barang.ubinKat({ id: '_semua' }) + '<span><b>Semua item</b><small>' + Fmt.angka(semua.filter(function (p) { return p.aktif; }).length) + '</small></span></button>' +
        kat.filter(function (k) { return k.aktif; }).map(function (k) {
          return '<button class="ubin' + (s.kat === k.id ? ' aktif' : '') + '" data-kat="' + esc(k.id) + '">' + Barang.ubinKat(k) + '<span><b>' + esc(k.nama) + '</b><small>' + Fmt.angka(hitung[k.id] || 0) + '</small></span></button>';
        }).join('') + '</div>' +
        '<div class="alat-baris"><div class="input-ikon" style="flex:1;min-width:220px">' + ik('search', 's') + '<input class="input" id="cariLib" placeholder="Cari nama, zat aktif, kode, barcode, atau rak…" value="' + esc(s.q) + '"></div>' +
        '<select class="input" id="stLib" style="width:auto"><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>' + (nTanpa || s.status === 'tanpa' ? '<option value="tanpa">Belum ada harga (' + Fmt.angka(nTanpa) + ')</option>' : '') + (nZat || s.status === 'zat' ? '<option value="zat">Kandungan belum lengkap (' + Fmt.angka(nZat) + ')</option>' : '') + '<option value="semua">Semua</option></select>' +
        '<select class="input" id="golLib" style="width:auto" aria-label="Saring golongan"><option value="">Semua golongan</option>' + GOLONGAN().filter(function (g) { return hitungGol[g[0]] || s.gol === g[0]; }).map(function (g) { return '<option value="' + g[0] + '"' + (s.gol === g[0] ? ' selected' : '') + '>' + esc(g[1]) + ' (' + Fmt.angka(hitungGol[g[0]] || 0) + ')</option>'; }).join('') + '</select>' +
        '<label class="chip-saklar"><input type="checkbox" id="favLib"' + (s.fav ? ' checked' : '') + '>' + ik('star', 's') + 'Favorit</label>' +
        '<div class="segmen" id="tampilLib"><button data-v="grid" title="Grid">' + ik('grid-2x2', 's') + '</button><button data-v="daftar" title="Daftar">' + ik('list', 's') + '</button></div></div>' +
        '<div id="hasilLib"></div><div class="bar-opname bar-pilih" id="barPilih"></div>';
      $('#stLib', ctx.el).value = s.status;
      $$('#tampilLib button', ctx.el).forEach(function (b) { b.classList.toggle('aktif', b.dataset.v === s.tampil); });
      /* Pilih banyak (v1.14.0): ubah rak, kategori, PBF, atau aktif/nonaktif untuk banyak produk sekaligus */
      var hasil = [];
      function bar() {
        var b = $('#barPilih', ctx.el), n = s.pilih ? Object.keys(s.pilih).length : 0; b.classList.toggle('tampil', !!s.pilih);
        b.innerHTML = !s.pilih ? '' : '<div><b>' + Fmt.angka(n) + ' dipilih</b><span class="redup"> · ' + (n ? 'pilih yang mau diubah' : 'ketuk produknya') + '</span><div class="bar-tautan"><button type="button" data-m="semua">Pilih ' + Fmt.angka(hasil.length) + ' hasil ini</button>' + (n ? '<button type="button" data-m="kosong">Batal pilih</button>' : '') + '</div></div>' +
          '<div class="bar-tombol">' + [['rak', 'layers', 'Atur rak'], ['kategori', 'tag', 'Kategori'], ['golongan', 'shield-check', 'Golongan'], ['zat', 'pill', 'Kandungan'], ['pbf', 'truck', 'PBF'], s.status === 'nonaktif' ? ['aktif', 'check', 'Aktifkan'] : ['mati', 'x', 'Nonaktifkan']].map(function (x) { return '<button class="btn kecil" data-m="' + x[0] + '"' + (n ? '' : ' disabled') + '>' + ik(x[1], 's') + x[2] + '</button>'; }).join('') + '</div>';
      }
      function massal(jenis) {
        var ids = Object.keys(s.pilih).filter(function (id) { return Katalog.produk(id); }), n = ids.length; if (!n || !Barang.online('produk.massal')) return;
        var vs = /^1\.(\d+)/.exec(API.versiServer || ''); if (jenis === 'zat' && vs && +vs[1] < 16) { Toast.galat('Server belum diperbarui ke V.0.11. Ikuti langkah A di Panduan Pembaruan (sampai Deploy → Versi baru), lalu coba lagi.'); return; }
        if (jenis === 'golongan' && vs && +vs[1] < 17) { Toast.galat('Server belum diperbarui ke V.0.12. Ikuti langkah A di Panduan Pembaruan (sampai Deploy → Versi baru), lalu coba lagi.'); return; }
        var F = {
          rak: ['Atur rak', '<div class="medan"><label for="mIsi">Nomor rak</label><input class="input" id="mIsi" maxlength="20" list="mRak" placeholder="mis. A-1" autocomplete="off"style="text-transform:uppercase">' + Barang.pilihanRak('mRak') + '<div class="bantu">Tulis huruf dan nomornya, mis. A-1, A-2, B-1. Kosongkan untuk menghapus nomor rak.</div></div>'],
          kategori: ['Ganti kategori', '<div class="medan"><label for="mIsi">Kategori</label><select class="input" id="mIsi">' + Katalog.kategori().filter(function (k) { return k.aktif; }).map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama) + '</option>'; }).join('') + '</select><div class="bantu" id="mKet"></div></div>'],
          zat: ['Isi kandungan', '<div class="medan"><label for="mIsi">Zat aktif / kandungan</label><input class="input" id="mIsi" maxlength="160" list="mZat" placeholder="mis. Amlodipin 10 mg" autocomplete="off">' + Kandungan.saran('mZat') + '<div class="bantu">Untuk obat yang isinya sama persis: zat dan kekuatannya sama. Bila lebih dari satu zat, pisahkan dengan +. Kosongkan untuk menghapus.</div><div class="bantu kd-baca" id="mBaca" hidden></div></div>'],
          golongan: ['Ganti golongan obat', '<div class="medan"><label for="mIsi">Golongan</label><select class="input" id="mIsi">' + GOLONGAN().map(function (g) { return '<option value="' + g[0] + '">' + esc(g[1]) + '</option>'; }).join('') + '</select><div class="bantu gol-lihat" id="mGol"></div></div>' +
            '<div class="medan" id="mResepW" hidden><label for="mResep">Data resep di Kasir</label><select class="input" id="mResep"><option value="tetap">Biarkan seperti sekarang</option><option value="ya">Wajib diisi saat menjual</option><option value="tidak">Tidak wajib</option></select></div>'],
          pbf: ['Isi sumber PBF', '<div class="medan"><label for="mIsi">PBF</label><select class="input" id="mIsi"><option value="">Kosongkan</option>' + ((Katalog.m && Katalog.m.supplier) || []).map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nama) + '</option>'; }).join('') + '</select><div class="bantu">PBF baru ditambahkan di menu Supplier.</div></div>'],
          mati: ['Nonaktifkan produk', '<p>Produk yang dinonaktifkan tidak tampil lagi di Kasir. Data dan riwayatnya tetap ada, dan bisa diaktifkan lagi kapan saja.</p>'],
          aktif: ['Aktifkan produk', '<p>Produk akan tampil lagi di Kasir.</p>']
        }[jenis];
        Modal.buka({
          judul: F[0], isi: '<p style="margin-bottom:12px"><b>' + Fmt.angka(n) + ' produk</b> akan diubah' + (n <= 3 ? ': ' + ids.map(function (id) { return esc(Katalog.produk(id).nama); }).join(', ') : '') + '.</p>' + F[1],
          kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="mYa">' + ik('check', 's') + 'Simpan</button>',
          saatBuka: function (lp, m) {
            var i = lp.querySelector('#mIsi'), ket = lp.querySelector('#mKet'), btn = lp.querySelector('#mYa');
            if (ket) { i.onchange = function () { ket.textContent = Barang.nonObat(Katalog.K[i.value]) ? 'Golongannya ikut menjadi "Bukan obat / lainnya".' : ''; }; i.onchange(); }
            if (jenis === 'golongan') {
              i.onchange = function () {
                var g = GOLONGAN().filter(function (x) { return x[0] === i.value; })[0], l = Barang.lambangGol(g[0]); lp.querySelector('#mResepW').hidden = !(g[2] && !g[3]);
                lp.querySelector('#mGol').innerHTML = (l ? l + ' Lambang ini tampil di Kasir, di samping harga.' : 'Tidak memakai lambang di Kasir.') + (g[3] ? ' Golongan khusus: Kasir selalu wajib mengisi data resep.' : '');
              }; i.onchange();
            }
            if (jenis === 'zat') i.oninput = function () {                     // peringatan bila kekuatan di nama obat yang dipilih tidak sama dengan yang diketik
              var e = lp.querySelector('#mBaca'), z = i.value.trim(), L = ids.map(function (id) { return Katalog.produk(id); }), k = z ? L.map(function (p) { return Kandungan.baca(Object.assign({}, p, { zat: z }), (Katalog.K[p.kat] || {}).nama); }) : [];
              var beda = L.filter(function (p, x) { return k[x] && k[x].beda; }), kurang = L.filter(function (p, x) { return k[x] && !k[x].beda && !k[x].lengkap; }); e.hidden = !k.length || !k[0]; if (e.hidden) return;
              e.classList.toggle('awas', !!(beda.length || kurang.length));
              e.textContent = beda.length ? Fmt.angka(beda.length) + ' produk di namanya tertulis kekuatan lain, mis. ' + beda[0].nama + '. Periksa lagi pilihannya.' : kurang.length ? 'Terbaca: ' + k[L.indexOf(kurang[0])].teks + '. ' + (k[L.indexOf(kurang[0])].bentuk ? 'Tambahkan kekuatannya, mis. 500 mg.' : 'Bentuk sediaan ' + kurang[0].nama + ' belum dikenali dari namanya.') : 'Terbaca: ' + k[0].teks + '.';
            };
            var golongan = function (v) { var g = GOLONGAN().filter(function (x) { return x[0] === v; })[0], r = lp.querySelector('#mResep').value; return { golongan: v, wajib_resep: !g[2] ? false : g[3] ? true : r === 'tetap' ? 'tetap' : r === 'ya' }; };
            btn.onclick = function () {
              var v = i ? i.value.trim() : '', u = jenis === 'rak' ? { rak: v } : jenis === 'kategori' ? { kategori_id: v } : jenis === 'pbf' ? { pbf_id: v } : jenis === 'zat' ? { zat_aktif: v } : jenis === 'golongan' ? golongan(v) : { aktif: jenis === 'aktif' }, k = 0, PAKET = 400;
              if (jenis === 'kategori' && Barang.nonObat(Katalog.K[v])) u.golongan = 'Lainnya';
              Form.sibuk(btn, true);
              if (Antrean.bisaAntre('produk.massal')) {                    // v1.15.0: langsung berubah di layar, dikirim di latar (juga saat offline)
                var L = []; while (k < n) { L.push(ids.slice(k, k + PAKET)); k += PAKET; } s.pilih = {}; m.tutup();
                L.reduce(function (p, bag) { return p.then(function () { return Antrean.kirim('produk.massal', { ids: bag, ubah: u }, { latar: true, label: F[0] + ' · ' + bag.length + ' produk', pesanOk: function () { return Fmt.angka(bag.length) + ' produk diperbarui.'; } }); }); }, Promise.resolve())
                  .then(function () { if (navigator.onLine === false) Toast.sukses('Disimpan di perangkat. Terkirim otomatis saat online.'); });
                return;
              }
              (function kirim() {
                var bag = ids.slice(k, k + PAKET); if (n > PAKET) btn.innerHTML = ik('loader-circle', 'putar') + 'Menyimpan ' + Fmt.angka(Math.min(k + PAKET, n)) + ' / ' + Fmt.angka(n);
                return T('produk.massal', { ids: bag, ubah: u, client_id: Barang.idBaru() }, { sesudah: Katalog.sesudah(), lengkap: true }).then(function (res) { k += PAKET; bag.forEach(function (id) { delete s.pilih[id]; }); if (k < n) { Katalog.terimaSesudah(res); return kirim(); } m.tutup(); s.pilih = {}; Katalog.terimaSesudah(res); Toast.sukses(Fmt.angka(n) + ' produk diperbarui.'); });
              })().catch(function (er) { Form.sibuk(btn, false); Toast.galat(Barang.pesanVersi(er) + (k ? ' ' + Fmt.angka(k) + ' produk pertama sudah tersimpan.' : '')); });
            };
            if (i) setTimeout(function () { i.focus(); }, 60);
          }
        });
      }
      function gambar() {
        var daftar = Katalog.cari(s.q, { aktif: false, kat: s.kat }).filter(function (p) { return s.status === 'semua' || (s.status === 'tanpa' ? p.aktif && Barang.tanpaHarga(p) : s.status === 'zat' ? Kandungan.perlu(p) : (s.status === 'aktif') === p.aktif); }).filter(function (p) { return (!s.fav || p.fav) && (!s.gol || p.gol === s.gol); });
        var w = $('#hasilLib', ctx.el), tampil = daftar.slice(0, s.n); hasil = daftar; bar();
        if (!daftar.length) { w.innerHTML = '<div class="kartu kosong">' + ik('package') + '<h3>Tidak ada produk yang cocok</h3><p class="redup">Coba kata lain, atau tambah produk baru.</p></div>'; return; }
        if (s.tampil === 'grid') {
          w.innerHTML = '<div class="grid-produk">' + tampil.map(function (p) {
            var h = Barang.hargaUtama(p), stt = Barang.status(p);
            return '<button class="kartu-produk' + (p.aktif ? '' : ' mati') + (s.pilih && s.pilih[p.id] ? ' terpilih' : '') + '" data-pid="' + esc(p.id) + '">' + (p.fav ? '<span class="bintang">' + ik('star', 's') + '</span>' : '') + (s.pilih ? '<span class="kp-cek">' + ik('check', 's') + '</span>' : '') + Barang.fotoKartu(p, 'kp-foto', p.stok <= 0) +
              '<span class="kp-nama">' + esc(p.nama) + '</span><span class="kp-zat">' + esc(p.zat || (Katalog.K[p.kat] || {}).nama || '') + '</span>' +
              '<span class="kp-bawah"><b class="angka">' + (h.harga > 0 ? Fmt.rp(h.harga) + '<small>/' + esc(h.satuan) + '</small>' : '<small>Belum ada harga</small>') + '</b><span class="titik-st ' + stt.kelas + '" title="' + esc(stt.label) + '"></span></span></button>';
          }).join('') + '</div>';
        } else {
          w.innerHTML = '<div class="kartu" style="padding-bottom:4px"><div class="tabel-wadah"><table class="tabel"><thead><tr><th>Produk</th><th>Kategori</th><th>Golongan</th><th>Satuan & harga jual</th><th class="num">Stok</th><th>Rak</th></tr></thead><tbody>' +
            tampil.map(function (p) {
              return '<tr' + (s.pilih && s.pilih[p.id] ? ' class="terpilih"' : '') + ' data-pid="' + esc(p.id) + '" style="cursor:pointer' + (p.aktif ? '' : ';opacity:.5') + '"><td><div style="display:flex;gap:10px;align-items:center">' + (s.pilih ? '<span class="kp-cek diam">' + ik('check', 's') + '</span>' : '') + Barang.foto(p) + '<div style="min-width:0"><b>' + esc(p.nama) + '</b><div class="mini redup">' + esc(p.kode) + (p.zat ? ' · ' + esc(p.zat) : '') + '</div></div></div></td>' +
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
      $('#golLib', ctx.el).onchange = function (e) { s.gol = e.target.value; s.n = PER; gambar(); };
      $('#favLib', ctx.el).onchange = function (e) { s.fav = e.target.checked; gambar(); };
      $('#tampilLib', ctx.el).onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; s.tampil = b.dataset.v; $$('#tampilLib button', ctx.el).forEach(function (x) { x.classList.toggle('aktif', x === b); }); gambar(); };
      ctx.on('click', '[data-kat]', function (e, t) { s.kat = t.dataset.kat; s.n = PER; $$('[data-kat]', ctx.el).forEach(function (x) { x.classList.toggle('aktif', x === t); }); gambar(); });
      ctx.on('click', '#barPilih [data-m]', function (e, t) {
        var x = t.dataset.m; if (x === 'semua') { hasil.forEach(function (p) { s.pilih[p.id] = 1; }); gambar(); } else if (x === 'kosong') { s.pilih = {}; gambar(); } else massal(x);
      });
      ctx.aksi('rak', function () { Barang.kelolaRak(); });
      ctx.aksi('pilih', function () { s.pilih = s.pilih ? null : {}; Router.muatUlang(); });
      ctx.on('click', '[data-pid]', function (e, t) { if (s.pilih) { if (s.pilih[t.dataset.pid]) delete s.pilih[t.dataset.pid]; else s.pilih[t.dataset.pid] = 1; t.classList.toggle('terpilih', !!s.pilih[t.dataset.pid]); bar(); return; } Barang.formProduk(Katalog.produk(t.dataset.pid)); });
      ctx.aksi('tambah', function () { Barang.formProduk(null); });
      ctx.aksi('kategori', Barang.kelolaKategori);
      ctx.aksi('lagi', function () { s.n += PER; gambar(); });
    }
  });
})();
