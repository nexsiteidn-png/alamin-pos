/* =====================================================================
 * ALAMIN POS — Daftar Produk (Inventori + Library jadi satu) · v1.22.1
 * Laptop: daftar di kiri, detail di kanan (tidak saling menutupi). HP & tablet: ketuk produk → detail terbuka.
 * v1.22.1: disederhanakan mengikuti Master Stok aplikasi lama. Yang jarang dipakai ada di tombol titik tiga.
 * ===================================================================== */
var DaftarProduk = (function () {
  var PER = 80, LEBAR = '(min-width: 1180px)';
  var FILTER = [['semua', 'Semua stok'], ['menipis', 'Stok menipis'], ['habis', 'Habis'], ['h30', 'Kritis H-30'], ['h60', 'Waspada H-60'], ['h90', 'H-90'], ['kedaluwarsa', 'Kedaluwarsa']];
  function GOLONGAN() { return (Katalog.m && Katalog.m.golongan) || []; }           // [kode, nama, wajib resep, golongan khusus]
  function golong(p) {                                                    // semua saringan stok yang cocok untuk satu produk, dihitung sekali
    var o = { semua: 1 }; if (p.stok <= 0) o.habis = 1; else if (p.stok <= p.min) o.menipis = 1;
    o[Barang.status(p).kode] = 1; if (Barang.stokTerkunci(p) > 0) o.kedaluwarsa = 1;
    if (Katalog.batch(p.id).some(function (b) { return Barang.levelED(b.ed).level === 'h30'; })) o.h30 = 1;
    return o;
  }
  return {
    tab: function (ctx, w, s) {
      var PBF = !!Katalog.m.supplier, bProduk = Sesi.bisa('produk'), dua = window.matchMedia(LEBAR);
      s.tampil = s.tampil || 'daftar'; s.status = s.status || 'aktif'; s.n = s.n || PER; if (!bProduk) s.pilih = null;
      var semua = Katalog.semua(), kat = Katalog.kategori().filter(function (k) { return k.aktif; }), aktif = semua.filter(function (p) { return p.aktif; });
      var siapZat = Kandungan.siap(function () { if (!ctx.basi()) Router.segarkanDiam(); }), nZat = siapZat || s.status === 'zat' ? semua.filter(Kandungan.perlu).length : 0, nTanpa = aktif.filter(Barang.tanpaHarga).length;
      var hitung = {}, hitungGol = {}; aktif.forEach(function (p) { hitung[p.kat] = (hitung[p.kat] || 0) + 1; hitungGol[p.gol] = (hitungGol[p.gol] || 0) + 1; });
      w.innerHTML = '<div class="inv-dua"><section class="inv-kiri">' +
        '<div class="inv-cari"><div class="input-ikon">' + ik('search', 's') + '<input class="input" id="cariInv" placeholder="Cari nama, kode, atau no. batch…" autocomplete="off" value="' + esc(s.q) + '"></div><b class="inv-n" id="invN" title="Jumlah produk yang cocok"></b>' +
        '</div>' +
        '<div class="inv-saring"><select class="input" id="katInv" aria-label="Saring kategori"><option value="">Semua kategori</option>' + kat.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama) + ' (' + Fmt.angka(hitung[k.id] || 0) + ')</option>'; }).join('') + '</select>' +
        '<select class="input" id="golInv" aria-label="Saring golongan"><option value="">Semua golongan</option>' + GOLONGAN().filter(function (g) { return hitungGol[g[0]] || s.gol === g[0]; }).map(function (g) { return '<option value="' + g[0] + '">' + esc(g[1]) + ' (' + Fmt.angka(hitungGol[g[0]] || 0) + ')</option>'; }).join('') + '</select>' +
        '<select class="input" id="fInv" aria-label="Saring stok">' + FILTER.map(function (f) { return '<option value="' + f[0] + '">' + f[1] + '</option>'; }).join('') + '</select>' +
        '<button class="btn ikon kecil inv-titik" data-aksi="menuProduk" title="Pilihan lain" aria-label="Pilihan lain">' + ik('ellipsis-vertical', 's') + '</button></div>' +
        '<div class="inv-saring inv-lain" id="invLain"' + (s.lain || s.pbf || s.status !== 'aktif' ? '' : ' hidden') + '>' +
        (PBF ? '<select class="input" id="pbfInv" aria-label="Saring sumber PBF"><option value="">Semua PBF</option><option value="-">PBF belum diisi</option>' + (Katalog.m.supplier || []).map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nama) + '</option>'; }).join('') + '</select>' : '') +
        '<select class="input" id="stInv" aria-label="Status produk"><option value="aktif">Produk aktif</option><option value="fav">Favorit</option><option value="nonaktif">Nonaktif</option>' + (nTanpa || s.status === 'tanpa' ? '<option value="tanpa">Belum ada harga (' + Fmt.angka(nTanpa) + ')</option>' : '') + (nZat || s.status === 'zat' ? '<option value="zat">Kandungan belum lengkap (' + Fmt.angka(nZat) + ')</option>' : '') + '<option value="semua">Semua status</option></select>' +
        '<button class="btn ikon kecil hantu inv-titik" data-m="tutuplain" title="Tutup saringan ini" aria-label="Tutup saringan ini">' + ik('x', 's') + '</button></div>' +
        '<div id="tblInv"></div><div class="bar-opname bar-pilih" id="barPilih"></div>' +
        '</section><aside class="inv-kanan" id="invDetail" aria-live="polite"></aside></div>';
      $('#katInv', w).value = s.kat || ''; if (!$('#katInv', w).value) s.kat = ''; $('#golInv', w).value = s.gol || ''; $('#fInv', w).value = s.f || 'semua'; $('#stInv', w).value = s.status; if (!$('#stInv', w).value) $('#stInv', w).value = s.status = 'aktif';
      if (PBF) { $('#pbfInv', w).value = s.pbf || ''; if (!$('#pbfInv', w).value) s.pbf = ''; }
      var hasil = [], kanan = $('#invDetail', w);
      function bar() {
        var b = $('#barPilih', w), n = s.pilih ? Object.keys(s.pilih).length : 0; b.classList.toggle('tampil', !!s.pilih);
        b.innerHTML = !s.pilih ? '' : '<div><b>' + Fmt.angka(n) + ' dipilih</b><span class="redup"> · ' + (n ? 'pilih yang mau diubah' : 'ketuk produknya') + '</span><div class="bar-tautan"><button type="button" data-m="semua">Pilih ' + Fmt.angka(hasil.length) + ' hasil ini</button>' + (n ? '<button type="button" data-m="kosong">Batal pilih</button>' : '') + '<button type="button" data-aksi="pilih">Selesai</button></div></div>' +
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
      function detail(id, gulir) {
        s.sel = id; $$('#tblInv [data-detail]', w).forEach(function (x) { var k = x.dataset.detail === id; x.classList.toggle('dipilih', k); if (k && gulir) x.scrollIntoView({ block: 'nearest' }); });
        var p = id && Katalog.produk(id); if (!dua.matches) return;
        kanan.innerHTML = p ? '<div class="inv-d">' + Barang.isiDetail(p, true) + '</div><div class="inv-d-kaki">' + Barang.kakiDetail(p) + '</div>' : '<div class="kosong">' + ik('package') + 'Pilih produk di kiri untuk melihat detailnya.</div>'; kanan.scrollTop = 0;
      }
      function baris(p) {
        var habis = p.stok <= 0, stt = Barang.status(p), h = Barang.hargaUtama(p), t = s.pilih && s.pilih[p.id], ed = (Katalog.batch(p.id)[0] || {}).ed;
        if (s.tampil === 'grid') return '<button class="kartu-produk' + (p.aktif ? '' : ' mati') + (t ? ' terpilih' : '') + '" data-detail="' + esc(p.id) + '">' + (p.fav ? '<span class="bintang">' + ik('star', 's') + '</span>' : '') + (s.pilih ? '<span class="kp-cek">' + ik('check', 's') + '</span>' : '') + Barang.fotoKartu(p, 'kp-foto', habis) +
          '<span class="kp-nama">' + esc(p.nama) + '</span><span class="kp-zat">' + esc(p.zat || (Katalog.K[p.kat] || {}).nama || '') + '</span><span class="kp-bawah"><b class="angka">' + (h.harga > 0 ? Fmt.rp(h.harga) + '<small>/' + esc(h.satuan) + '</small>' : '<small>Belum ada harga</small>') + '</b><span class="titik-st ' + stt.kelas + '" title="' + esc(stt.label) + '"></span></span></button>';
        var lv = ed ? Barang.levelED(ed).level : '';
        return '<tr class="' + (habis ? 'inv-habis' : stt.kode === 'menipis' ? 'inv-tipis' : '') + (t ? ' terpilih' : '') + (p.aktif ? '' : ' mati') + '" data-detail="' + esc(p.id) + '" tabindex="-1">' + (s.pilih ? '<td class="inv-cek"><span class="kp-cek diam">' + ik('check', 's') + '</span></td>' : '') +
          '<td class="inv-kode">' + esc(p.kode) + '</td><td class="inv-nama"><b>' + esc(p.nama) + '</b>' + (p.fav ? ik('star', 's') : '') + (lv === 'h30' || lv === 'kedaluwarsa' ? '<small class="inv-ed">' + (lv === 'h30' ? 'ED ' + Fmt.tgl(ed).replace(/ \d{4}$/, '') : 'Lewat ED') + '</small>' : '') + '</td>' +
          '<td class="num"><b>' + Fmt.angka(p.stok) + '</b></td><td class="inv-gol">' + Barang.lambangGol(p.gol) + '</td></tr>';
      }
      function gambar(ulangN) {
        if (ulangN) s.n = PER;
        var dasar = Katalog.cari(s.q, { aktif: false, kat: s.kat });
        if (s.q && !dasar.length) { var q = s.q.toLowerCase(); dasar = semua.filter(function (p) { return Katalog.batch(p.id).some(function (b) { return b.no.toLowerCase().indexOf(q) > -1; }); }); }
        dasar = dasar.filter(function (p) {
          if (s.status === 'fav' ? !(p.fav && p.aktif) : s.status === 'tanpa' ? !(p.aktif && Barang.tanpaHarga(p)) : s.status === 'zat' ? !Kandungan.perlu(p) : s.status !== 'semua' && (s.status === 'aktif') !== p.aktif) return false;
          if (s.gol && p.gol !== s.gol) return false; if (PBF && s.pbf) { var id = Katalog.pbf(p).id; return s.pbf === '-' ? !id : id === s.pbf; } return true;
        });
        var jumlah = {}; hasil = dasar.filter(function (p) { var o = golong(p); Object.keys(o).forEach(function (k) { jumlah[k] = (jumlah[k] || 0) + 1; }); return o[s.f]; });
        FILTER.forEach(function (f, i) { $('#fInv', w).options[i].textContent = f[1] + (i ? ' (' + Fmt.angka(jumlah[f[0]] || 0) + ')' : ''); });
        $$('.inv-saring select', w).forEach(function (x) { x.classList.toggle('dipakai', !!x.value && x.value !== 'semua' && !(x.id === 'stInv' && x.value === 'aktif')); });
        $('#invN', w).textContent = Fmt.angka(hasil.length);
        var t = $('#tblInv', w), L = hasil.slice(0, s.n);
        t.innerHTML = !hasil.length ? '<div class="kosong">' + ik('package') + 'Tidak ada produk yang cocok. Coba kata lain atau ubah saringannya.</div>' :
          s.tampil === 'grid' ? '<div class="grid-produk" id="invL">' + L.map(baris).join('') + '</div>' :
          '<table class="inv-tabel"><thead><tr>' + (s.pilih ? '<th></th>' : '') + '<th>Kode</th><th>Nama barang</th><th class="num">Stok</th><th class="inv-gol">Gol</th></tr></thead><tbody id="invL">' + L.map(baris).join('') + '</tbody></table>';
        bar(); lanjut();
        var ada = hasil.some(function (p) { return p.id === s.sel; }); detail(ada ? s.sel : (hasil[0] || {}).id);
      }
      function lanjut() {                                                   // sisanya disambung saat digulir, yang sudah tampil tidak digambar ulang
        var x = $('#invLagi', w); if (x) x.remove(); if (lanjut.io) lanjut.io.disconnect(); if (hasil.length <= s.n) return;
        $('#tblInv', w).insertAdjacentHTML('beforeend', '<div class="ks-lagi" id="invLagi"><button class="btn" data-aksi="lagi">Tampilkan lebih banyak (' + Fmt.angka(hasil.length - s.n) + ' lagi)</button></div>');
        if (window.IntersectionObserver) { lanjut.io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) tambahBaris(); }, { rootMargin: '500px' }); lanjut.io.observe($('#invLagi', w)); }
      }
      function tambahBaris() { var a = s.n; s.n += PER; var L = $('#invL', w); if (!L) return; L.insertAdjacentHTML('beforeend', hasil.slice(a, s.n).map(baris).join('')); if (s.sel) $$('#invL [data-detail="' + s.sel + '"]', w).forEach(function (x) { x.classList.add('dipilih'); }); lanjut(); }
      gambar();
      var c = $('#cariInv', w), al = function () { try { if (location.hash.indexOf('#/inventori?') === 0) { history.replaceState(history.state, '', '#/inventori'); if (Router.kini) Router.kini.kunci = '#/inventori'; } } catch (e) { } };
      c.addEventListener('input', debounce(function () { s.q = c.value; al(); gambar(true); }, 80));
      c.addEventListener('keydown', function (e) {                          // panah atas/bawah memindah pilihan, seperti aplikasi lama
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var i = hasil.map(function (p) { return p.id; }).indexOf(s.sel), n = Math.max(0, Math.min(Math.min(hasil.length, s.n) - 1, i + (e.key === 'ArrowDown' ? 1 : -1))); if (hasil[n]) detail(hasil[n].id, true); }
        if (e.key === 'Enter' && !dua.matches && hasil.length === 1) Barang.detail(hasil[0].id);
      });
      $('#katInv', w).onchange = function (e) { s.kat = e.target.value; gambar(true); }; $('#fInv', w).onchange = function (e) { s.f = e.target.value; gambar(true); };
      $('#golInv', w).onchange = function (e) { s.gol = e.target.value; gambar(true); }; $('#stInv', w).onchange = function (e) { s.status = e.target.value; gambar(true); };
      if (PBF) $('#pbfInv', w).onchange = function (e) { s.pbf = e.target.value; gambar(true); };
      w.addEventListener('click', function (e) {
        var t = e.target.closest('[data-m],[data-detail],[data-a],[data-hpp]'); if (!t || !w.contains(t)) return; var d = t.dataset;
        if (d.m === 'tutuplain') { s.lain = false; s.pbf = ''; s.status = 'aktif'; $('#stInv', w).value = 'aktif'; if (PBF) $('#pbfInv', w).value = ''; $('#invLain', w).hidden = true; gambar(true); }
        else if (d.m) { if (d.m === 'semua') { hasil.forEach(function (p) { s.pilih[p.id] = 1; }); gambar(); } else if (d.m === 'kosong') { s.pilih = {}; gambar(); } else massal(d.m); }
        else if (d.hpp !== undefined) Barang.gantiHpp();
        else if (d.a) { var p = Katalog.produk(s.sel); if (p) Barang.aksiDetail(d.a, p); }
        else if (d.detail && !e.target.closest('[data-aksi]')) {
          if (s.pilih) { if (s.pilih[d.detail]) delete s.pilih[d.detail]; else s.pilih[d.detail] = 1; t.classList.toggle('terpilih', !!s.pilih[d.detail]); bar(); return; }
          if (dua.matches) detail(d.detail); else Barang.detail(d.detail);
        }
      });
      ctx.aksi('lagi', tambahBaris);
      ctx.aksi('pilih', function () { s.pilih = s.pilih ? null : {}; Router.muatUlang(); });
      ctx.aksi('menuProduk', function (e, t) {
        var x = function (k, i, n) { return '<button data-x="' + k + '">' + ik(i, 's') + n + '</button>'; }, grid = s.tampil === 'grid';
        Tarik.buka(t, x('tampil', grid ? 'list' : 'grid-2x2', grid ? 'Tampilan daftar' : 'Tampilan foto') + x('lain', 'sliders-horizontal', 'Saring ' + (PBF ? 'PBF & status' : 'status')) +
          (bProduk ? x('pilih', 'clipboard-list', s.pilih ? 'Selesai memilih' : 'Pilih banyak') + x('kat', 'layers', 'Kelola kategori') + x('rak', 'box', 'Nomor rak') : '') + (Sesi.me.peran === 'owner' ? '<a href="#/pengaturan/niaga">' + ik('tag', 's') + 'Nama 4 harga jual</a><a href="#/pengaturan/impor">' + ik('upload', 's') + 'Impor dari Excel</a>' : ''));
        var A = { tampil: function () { s.tampil = grid ? 'daftar' : 'grid'; gambar(); }, lain: function () { s.lain = true; $('#invLain', w).hidden = false; $('#stInv', w).focus(); }, pilih: function () { s.pilih = s.pilih ? null : {}; Router.muatUlang(); }, kat: function () { Barang.kelolaKategori(); }, rak: function () { Barang.kelolaRak(); } };
        $$('[data-x]', Tarik.aktif).forEach(function (b) { b.onclick = A[b.dataset.x]; });
      });
    }
  };
})();
