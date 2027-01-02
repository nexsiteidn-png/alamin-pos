/* =====================================================================
 * ALAMIN POS — Komponen bersama Master Barang (Tahap 2)
 * Dipakai Library, Inventori, dan Cek Stok: status stok & kedaluwarsa,
 * tampilan satuan, form produk, form input stok, detail produk, laporan stok.
 * ===================================================================== */
var Barang = (function () {
  var KAT_TOMBOL = { _semua: ['AI', '#1F2937'], _diskon: ['Rp', '#F97316'], _fav: ['★', '#D97706'] }, warnaKat_ = null;
  function jarakWarna(a, b) { var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), r = (x >> 16) - (y >> 16), g = (x >> 8 & 255) - (y >> 8 & 255), l = (x & 255) - (y & 255); return Math.sqrt(2 * r * r + 4 * g * g + 3 * l * l); }
  var KHUSUS = { Psikotropika: 1, Narkotika: 1, Prekursor: 1, OOT: 1 };
  function selisihHari(a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5); }

  var B = {
    KAT_HARGA: ['Member', 'Klinik / Instansi', 'Grosir / Toko Obat'],                 // v7: golongan pelanggan yang bisa punya harga khusus
    LOKASI: { etalase: 'Etalase', gudang: 'Gudang' },
    // stok per lokasi (yang boleh dijual = belum kedaluwarsa)
    stokLokasi: function (p) {
      var o = { etalase: 0, gudang: 0, etalaseJual: 0, gudangJual: 0 };
      Katalog.batch(p.id).forEach(function (b) { var l = b.lok || 'etalase'; o[l] += b.sisa; if (B.levelED(b.ed).level !== 'kedaluwarsa') o[l + 'Jual'] += b.sisa; });
      return o;
    },
    chipLokasi: function (lok) { return '<span class="chip-lok ' + (lok === 'gudang' ? 'gudang' : 'etalase') + '">' + ik(lok === 'gudang' ? 'box' : 'store', 's') + (lok === 'gudang' ? 'Gudang' : 'Etalase') + '</span>'; },
    online: function (aksi) { return Antrean.boleh(aksi); },
    levelED: function (ed) {
      if (!ed) return { level: 'nonED', hari: null, label: 'Tanpa ED', kelas: '' };
      var h = selisihHari(Fmt.hariIni(), String(ed).slice(0, 10));
      if (h < 0) return { level: 'kedaluwarsa', hari: h, label: 'Kedaluwarsa', kelas: 'kedaluwarsa' };
      if (h <= 30) return { level: 'h30', hari: h, label: 'H-' + h, kelas: 'h30' };
      if (h <= 60) return { level: 'h60', hari: h, label: 'H-' + h, kelas: 'h60' };
      if (h <= 90) return { level: 'h90', hari: h, label: 'H-' + h, kelas: 'h90' };
      return { level: 'aman', hari: h, label: 'Aman', kelas: 'aman' };
    },
    // stok yang boleh dijual = sisa batch yang belum kedaluwarsa
    stokJual: function (p) {
      var bs = Katalog.batch(p.id); if (!bs.length) return p.stok;
      return bs.reduce(function (s, b) { return s + (B.levelED(b.ed).level === 'kedaluwarsa' ? 0 : b.sisa); }, 0);
    },
    stokTerkunci: function (p) { return Katalog.batch(p.id).reduce(function (s, b) { return s + (B.levelED(b.ed).level === 'kedaluwarsa' ? b.sisa : 0); }, 0); },
    edTerdekat: function (p) { var b = Katalog.batch(p.id)[0]; return b ? b : null; },
    status: function (p) {
      var bs = Katalog.batch(p.id), lv = bs.length ? B.levelED(bs[0].ed) : { level: 'nonED' };
      if (p.stok <= 0) return { kode: 'habis', label: 'Habis', kelas: 'bahaya', ikon: 'circle-alert' };
      if (lv.level === 'kedaluwarsa') return { kode: 'kedaluwarsa', label: 'Ada yang kedaluwarsa', kelas: 'bahaya', ikon: 'circle-alert' };
      if (lv.level === 'h30') return { kode: 'h30', label: 'H-' + lv.hari + ' · ' + Fmt.tgl(bs[0].ed), kelas: 'bahaya', ikon: 'clock' };
      if (p.stok <= p.min) return { kode: 'menipis', label: 'Stok menipis', kelas: 'waspada', ikon: 'triangle-alert' };
      if (lv.level === 'h60') return { kode: 'h60', label: 'H-' + lv.hari + ' · ' + Fmt.tgl(bs[0].ed), kelas: 'waspada', ikon: 'clock' };
      if (lv.level === 'h90') return { kode: 'h90', label: 'H-' + lv.hari + ' · ' + Fmt.tgl(bs[0].ed), kelas: 'info', ikon: 'clock' };
      return { kode: 'aman', label: bs.length && bs[0].ed ? 'Aman · ' + Fmt.tgl(bs[0].ed) : 'Aman', kelas: 'sukses', ikon: 'circle-check' };
    },
    satuanTurun: function (p) { return p.satuan.slice().sort(function (a, b) { return b[1] - a[1]; }); },   // Box, Strip, Tablet
    // stok yang sama dinyatakan dalam tiap satuan (seperti referensi: 4 Box · 42 Strip · 420 Tablet)
    setara: function (p, qty) { return B.satuanTurun(p).slice(0, 3).map(function (s) { return { satuan: s[0], n: Math.floor(qty / s[1]) }; }); },
    // rincian habis dibagi: 4 Box 2 Strip 5 Tablet
    rincian: function (p, qty) {
      if (qty <= 0) return '0 ' + p.dasar;
      var sisa = qty, out = [];
      B.satuanTurun(p).forEach(function (s) { var n = Math.floor(sisa / s[1]); if (n > 0) { out.push(Fmt.angka(n) + ' ' + s[0]); sisa -= n * s[1]; } });
      return out.join(' ');
    },
    nonObat: function (k) { return !!k && (k.id === 'non-obat' || /^non[\s-]*obat$/i.test(String(k.nama).trim())); },
    tanpaHarga: function (p) { return !p.satuan.some(function (s) { return s[2] > 0; }); },       // v1.11.3: hasil impor yang harganya menyusul
    hargaUtama: function (p) { var s = p.satuan.length > 1 ? p.satuan[1] : p.satuan[0]; if (s && !(s[2] > 0)) s = p.satuan.filter(function (x) { return x[2] > 0; })[0] || s;    // v1.12.0: satuan yang harganya menyusul dilewati
      return s ? { satuan: s[0], harga: s[2] } : { satuan: p.dasar, harga: p.harga }; },
    /* v1.17.0: lambang resmi golongan obat (lingkaran hijau, biru, merah berhuruf K, palang merah). Selain obat tidak punya lambang resmi → kosong. */
    LAMBANG: { 'Bebas': ['bebas', 'Obat bebas'], 'Bebas Terbatas': ['terbatas', 'Obat bebas terbatas'], 'Keras': ['keras', 'Obat keras'], 'Psikotropika': ['keras', 'Psikotropika'], 'Narkotika': ['narkotika', 'Narkotika'], 'Prekursor': ['keras', 'Prekursor'], 'OOT': ['keras', 'Obat-obat tertentu'] },
    lambangGol: function (gol, kelas) { var l = B.LAMBANG[gol]; return l ? '<i class="gl gl-' + l[0] + (kelas ? ' ' + kelas : '') + '" role="img" title="' + l[1] + '" aria-label="' + l[1] + '"></i>' : ''; },
    golBadge: function (gol, kecil) {
      return '<span class="gol' + (kecil ? ' kecil' : '') + '" title="' + esc(gol) + '">' + B.lambangGol(gol) + esc(gol) + '</span>';
    },
    /* v1.16.0: kategori = kotak warna + inisial (seperti semula), dan tiap kategori dijamin berbeda warna */
    WARNA_KAT: ['#0EA5E9', '#16A34A', '#7C3AED', '#F59E0B', '#DC2626', '#0D9488', '#DB2777', '#1D4ED8', '#92400E', '#64748B', '#65A30D', '#EA580C', '#A21CAF', '#164E63', '#9F1239', '#4D7C0F'],
    warnaKat: function (k) {
      var L = Katalog.kategori(), tanda = L.map(function (x) { return x.id + x.warna; }).join();
      if (!warnaKat_ || warnaKat_.tanda !== tanda) {
        var pakai = [], M = {}, jauh = function (w) { return pakai.length ? Math.min.apply(null, pakai.map(function (x) { return jarakWarna(w, x); })) : 999; };
        L.forEach(function (x) {
          var w = /^#[0-9a-f]{6}$/i.test(x.warna || '') ? x.warna : '';
          if (!w || jauh(w) < 105) w = B.WARNA_KAT.filter(function (c) { return jauh(c) >= 105; })[0] || B.WARNA_KAT.slice().sort(function (a, b) { return jauh(b) - jauh(a); })[0];       // sudah mirip kategori lain → pilih yang paling beda
          pakai.push(w); M[x.id] = w;
        });
        warnaKat_ = { tanda: tanda, M: M };
      }
      return (k && warnaKat_.M[k.id]) || (k && k.warna) || '#64748B';
    },
    ubinKat: function (k, kecil) {
      var t = KAT_TOMBOL[k && k.id];
      return '<span class="ubin-kat' + (kecil ? ' kecil' : '') + '" style="background:' + esc(t ? t[1] : B.warnaKat(k)) + '">' + esc(t ? t[0] : (k && (k.inisial || String(k.nama || '').slice(0, 2).toUpperCase())) || '?') + '</span>';
    },
    /* Foto pada kartu etalase. v1.20.0: stok habis → stiker "Stok kosong" di tengah, ukurannya sedang supaya foto obatnya tetap terlihat */
    fotoKartu: function (p, kelas, habis) { return '<span class="kf' + (habis ? ' kf-habis' : '') + '">' + B.foto(p, kelas) + (habis ? '<img class="cap-habis" src="img/stok-kosong.webp" alt="Stok kosong" decoding="async">' : '') + '</span>'; },
    khusus: function (gol) { return !!KHUSUS[gol]; },
    fotoKosong: function (kelas) { return '<span class="' + (kelas || 'foto-produk') + ' foto-kosong" title="Foto belum tersedia"><b>Foto belum tersedia</b></span>'; },
    foto: function (p, kelas) {
      if (!p.foto) return B.fotoKosong(kelas);
      return '<img class="' + (kelas || 'foto-produk') + '" src="' + esc(fotoProduk(p.foto)) + '" alt="" loading="lazy" decoding="async" onerror="Barang.fotoGagal(this)">';
    },
    /* v1.17.0: foto yang gagal dimuat dibuang dari simpanan perangkat lalu dicoba sekali lagi, supaya tidak terus-menerus kosong */
    fotoGagal: function (img) {
      var kosong = function () { if (img.parentNode) img.outerHTML = B.fotoKosong(img.className); };
      if (img.dataset.ulang || navigator.onLine === false || !window.caches || !/^https:/.test(img.src)) return kosong();
      img.dataset.ulang = 1; var u = img.src; caches.open('alamin-foto').then(function (c) { return c.delete(u); }).then(function () { return new Promise(function (ok) { setTimeout(ok, 600); }); }).then(function () { img.src = u; }, kosong);
    },
    chipED: function (b) { var lv = B.levelED(b && b.ed); if (lv.level === 'nonED') return '<span class="lv aman">Tanpa ED</span>'; return '<span class="lv ' + lv.kelas + '">' + ik(lv.level === 'kedaluwarsa' ? 'lock' : lv.level === 'aman' ? 'circle-check' : 'clock', 's') + (lv.level === 'aman' ? 'Aman' : lv.label) + ' · ' + Fmt.tgl(b.ed) + '</span>'; },
    kotakSetara: function (p, qty) { return '<div class="unit-box">' + B.setara(p, qty).map(function (u) { return '<span><b>' + Fmt.angka(u.n) + '</b>' + esc(u.satuan) + '</span>'; }).join('') + '</div>'; },
    menungguKatalog: function (el) {
      el.innerHTML = navigator.onLine === false
        ? '<div class="kartu kosong">' + ik('cloud-off') + '<h3>Katalog belum tersimpan di perangkat ini</h3><p class="redup">Sambungkan internet sekali untuk mengunduh katalog. Setelah itu halaman ini bisa dibuka saat offline.</p></div>'
        : '<div class="kerangka-hal">' + '<div class="kerangka" style="height:40px;width:40%"></div><div class="grid g-4">' + [1, 2, 3, 4].map(function () { return '<div class="kerangka" style="height:120px;border-radius:16px"></div>'; }).join('') + '</div><div class="kerangka" style="height:320px"></div></div>';
    }
  };

  /* ---------- Pilih produk (kolom cari dengan daftar saran) ---------- */
  B.pilihProduk = function (input, saatPilih, opsi) {
    opsi = opsi || {};
    var tampil = debounce(function () {
      var hasil = Katalog.cari(input.value, { aktif: opsi.semua ? false : true }).slice(0, 8);
      Tarik.buka(input, hasil.length ? hasil.map(function (p) {
        return '<button type="button" data-pid="' + esc(p.id) + '">' + B.foto(p, 'foto-mini') + '<span style="min-width:0"><b class="kecil" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(p.nama) + '</b><small class="redup">' + esc(p.kode) + ' · stok ' + esc(B.rincian(p, p.stok)) + '</small></span></button>';
      }).join('') : '<div class="kosong kecil" style="padding:12px">Produk tidak ditemukan.</div>');
      Tarik.aktif.style.width = Math.max(280, input.offsetWidth) + 'px';
      Tarik.aktif.addEventListener('click', function (e) { var b = e.target.closest('[data-pid]'); if (b) saatPilih(Katalog.produk(b.dataset.pid)); });
    }, 60);
    input.addEventListener('input', tampil);
    input.addEventListener('focus', function () { if (input.value) tampil(); });
  };

  /* ---------- Form produk (tambah / ubah) ---------- */
  /* v1.15.0: ketentuan server diperiksa di perangkat juga, supaya formulir bisa langsung ditutup tanpa menunggu */
  B.cekProduk = function (v, lama) {
    var f = {}, nama = String(v.nama || '').trim(), kecil = function (x) { return String(x || '').trim().toLowerCase(); }, L = Katalog.semua().filter(function (x) { return x.id !== v.id && x.id !== v.id_baru; }), nm = {};
    if (!nama) f.nama = 'Nama dagang wajib diisi.';
    var k = nama && L.filter(function (x) { return kecil(x.nama) === nama.toLowerCase(); })[0]; if (k) f.nama = 'Nama ini sudah dipakai ' + (k.kode || 'produk lain') + '. Bila memang berbeda, tambahkan merek/pabriknya.';
    if (!v.kategori_id) f.kategori_id = 'Pilih kategori.'; if (!v.golongan) f.golongan = 'Pilih golongan obat.'; if (v.stok_min < 0) f.stok_min = 'Tidak boleh negatif.';
    if (v.kode && L.some(function (x) { return String(x.kode) === String(v.kode).trim(); })) f.kode = 'Kode sudah dipakai produk lain.';
    var bc = String(v.barcode || '').trim(), kb = bc && L.filter(function (x) { return String(x.barcode) === bc || x.satuan.some(function (s) { return s[3] === bc; }); })[0]; if (kb) f.barcode = 'Barcode sudah dipakai ' + kb.nama + '.';
    var sat = v.satuan.filter(function (s) { return s.satuan; }), belum = !!lama && B.tanpaHarga(lama); if (!sat.length) f.satuan = 'Minimal satu satuan (satuan dasar).';
    sat.forEach(function (s, i) {
      if (nm[kecil(s.satuan)]) f.satuan = 'Nama satuan "' + s.satuan + '" dipakai dua kali.'; nm[kecil(s.satuan)] = 1;
      if (i && !(s.isi > sat[i - 1].isi)) f.satuan = 'Isi ' + s.satuan + ' harus lebih besar dari ' + sat[i - 1].satuan + ' (dalam ' + sat[0].satuan + ').';
      var hl = lama && lama.satuan[i] ? lama.satuan[i][2] : 0;
      if (s.harga_jual < 0) f.satuan = 'Harga jual ' + s.satuan + ' tidak boleh minus.'; else if (!s.harga_jual && !belum && !(lama && lama.satuan[i] && !(hl > 0))) f.satuan = hl > 0 ? 'Harga jual ' + s.satuan + ' sebelumnya ' + Fmt.rp(hl) + ', tidak boleh dikosongkan.' : 'Harga jual ' + s.satuan + ' wajib diisi.';
      if (!s.harga_jual && (s.jenjang.length || Object.keys(s.harga_gol).length)) f.satuan = 'Isi dulu harga jual ' + s.satuan + ' sebelum harga lainnya.';
      s.jenjang.forEach(function (j, n) {
        if (!(j[0] >= 2)) f.satuan = s.satuan + ': jumlah minimal harga grosir paling sedikit 2.'; else if (n && !(j[0] > s.jenjang[n - 1][0])) f.satuan = s.satuan + ': jumlah minimal grosir harus makin besar.';
        if (!(j[1] > 0)) f.satuan = s.satuan + ': isi harga grosir.'; else if (s.harga_jual && !(j[1] < s.harga_jual)) f.satuan = s.satuan + ': harga grosir harus lebih murah dari harga umum ' + Fmt.rp(s.harga_jual) + '.'; else if (n && !(j[1] <= s.jenjang[n - 1][1])) f.satuan = s.satuan + ': harga grosir untuk jumlah lebih besar tidak boleh lebih mahal.';
      });
      Object.keys(s.harga_gol).forEach(function (g) { if (!/^H\d$/.test(g) && s.harga_jual && s.harga_gol[g] >= s.harga_jual) f.satuan = s.satuan + ': harga ' + g + ' harus lebih murah dari harga umum.'; });
    });
    return f;
  };
  /* v1.22.0: apa saja yang berubah → ditunjukkan dulu sebelum disimpan, supaya salah ketik ketahuan */
  B.bedaProduk = function (a, v) {
    var U = [], D = Katalog.hargaDaftar(), ya = function (x) { return x ? 'Ya' : 'Tidak'; }, rp = function (n) { return n > 0 ? Fmt.rp(n) : 'kosong'; }, t = function (l, x, y) { if (String(x == null ? '' : x).trim() !== String(y == null ? '' : y).trim()) U.push([l, x || 'kosong', y || 'kosong']); };
    t('Nama', a.nama, v.nama); t('Kategori', (Katalog.K[a.kat] || {}).nama, (Katalog.K[v.kategori_id] || {}).nama); t('Golongan', a.gol, v.golongan); t('Kode', a.kode, v.kode || a.kode); t('Barcode', a.barcode, v.barcode);
    t('Wajib resep', ya(a.resep), ya(v.wajib_resep)); t('Produk aktif', ya(a.aktif), ya(v.aktif === undefined ? a.aktif : v.aktif)); t('Stok minimum', String(a.min || 0), String(v.stok_min || 0));
    for (var i = 0; i < Math.max(a.satuan.length, v.satuan.length); i++) {
      var x = a.satuan[i], y = v.satuan[i]; if (!y) { U.push(['Satuan ' + x[0], Fmt.rp(x[2]), 'dihapus']); continue; } if (!x) { U.push(['Satuan ' + y.satuan, 'belum ada', 'baru, ' + rp(y.harga_jual)]); continue; }
      t('Nama satuan', x[0], y.satuan); if (x[1] !== y.isi) U.push(['Isi ' + y.satuan, Fmt.angka(x[1]), Fmt.angka(y.isi)]);
      D.forEach(function (h) { var m = h.no === 1 ? x[2] : +(x[5] || {})['H' + h.no] || 0, n = h.no === 1 ? y.harga_jual : y.harga_gol['H' + h.no] || 0; if (m !== n) U.push(['Harga ' + h.no + ' ' + h.nama + ' / ' + y.satuan, rp(m), rp(n)]); });
      if (JSON.stringify((x[4] || [])) !== JSON.stringify(y.jenjang)) U.push(['Harga beli banyak / ' + y.satuan, (x[4] || []).length + ' tingkat', y.jenjang.length + ' tingkat, diubah']);
    }
    return U;
  };
  B.tanyaUbah = function (nama, U) {
    return new Promise(function (ok) {
      var jadi = false;
      Modal.buka({ judul: 'Simpan perubahan ini?', isi: '<p style="margin-bottom:10px"><b>' + esc(nama) + '</b></p><div class="beda-l">' + U.map(function (u) { return '<div><span>' + esc(u[0]) + '</span><s>' + esc(u[1]) + '</s>' + ik('chevron-right', 's') + '<b>' + esc(u[2]) + '</b></div>'; }).join('') + '</div>',
        kaki: '<button class="btn" data-tutup>Periksa lagi</button><button class="btn utama" id="ubYa">' + ik('check', 's') + 'Ya, simpan</button>', saatTutup: function () { if (!jadi) ok(false); },
        saatBuka: function (lp, m) { lp.querySelector('#ubYa').onclick = function () { jadi = true; m.tutup(); setTimeout(function () { ok(true); }, 30); }; } });
    });
  };
  B.formProduk = function (p, opsiP) {
    if (!B.online('produk.simpan')) return;
    opsiP = opsiP || {};
    var baru = !p, asli = p, ulang = opsiP.ulang, gol = (Katalog.m && Katalog.m.golongan) || [];
    p = p || { nama: '', zat: '', kat: (Katalog.kategori().filter(function (k) { return k.aktif && !k.otomatis; })[0] || {}).id || '', gol: 'Bebas', kode: '', barcode: '', rak: '', min: 0, fav: false, aktif: true, resep: false, foto: '', satuan: [['Tablet', 1, 0, ''], ['Strip', 10, 0, '']], hpp: 0 };
    if (baru && opsiP.awal) { p.nama = opsiP.awal.nama || ''; p.zat = opsiP.awal.zat || ''; if (opsiP.awal.satuan && opsiP.awal.satuan.length) p.satuan = opsiP.awal.satuan; }   // 1.3.1: dari baris foto faktur
    if (ulang) p = Object.assign({}, p, Katalog.rupaProduk(ulang.payload));                                                  // kiriman yang ditolak: isian semula ditampilkan lagi
    var fotoBaru = ulang && ulang.payload.foto || null, belumHarga = !baru && B.tanpaHarga(p), pbfP = Katalog.pbf(p), supplier = (Katalog.m && Katalog.m.supplier) || null;
    var HD = Katalog.hargaDaftar();
    function barisSatuan(s, i) {
      var jj = s[4] || [], hg = s[5] || {}, buka = false;
      return '<div class="baris-sat" data-i="' + i + '"><div class="bs-sat"><span class="bs-l">Satuan</span><input class="input" data-f="satuan" value="' + esc(s[0]) + '" placeholder="' + (i ? 'mis. Strip' : 'mis. Tablet') + '" maxlength="20" aria-label="Nama satuan"></div>' +
        '<div class="input-isi"><span class="bs-l">Isi</span>' + (i ? '<input class="input angka" data-f="isi" type="number" min="2" value="' + esc(s[1]) + '" aria-label="Isi satuan"><small data-dasar></small>' : '<span class="redup mini">satuan terkecil</span>') + '</div>' +
        HD.map(function (h) {
          return '<div class="bs-h"><span class="bs-l">' + h.no + ' · ' + esc(h.nama) + '</span><input class="input angka" data-f="' + (h.no === 1 ? 'harga' : 'h' + h.no) + '" type="number" min="0" step="50" inputmode="numeric" value="' + esc((h.no === 1 ? s[2] : hg['H' + h.no]) || '') + '" placeholder="' + (h.no > 1 ? '= Harga 1' : belumHarga ? 'Menyusul' : 'Harga jual') + '" aria-label="Harga ' + h.no + ' ' + esc(h.nama) + '"><span class="margin mini" data-mg="' + h.no + '"></span></div>';
        }).join('') +
        (i ? '<button type="button" class="btn kecil ikon hantu" data-hapus-sat title="Hapus satuan">' + ik('x', 's') + '</button>' : '<span></span>') +
        // Tahap 7: harga grosir bertingkat & harga khusus golongan pelanggan (opsional)
        '<button type="button" class="tautan-grosir" data-grosir aria-expanded="' + (buka ? 'true' : 'false') + '">' + ik('layers', 's') + '<span data-ring-grosir></span></button>' +
        '<div class="grosir-sat"' + (buka ? '' : ' hidden') + '><div class="mini redup">Harga beli banyak: dipakai otomatis di kasir bila jumlah beli mencapai batas. Bila pelanggan juga punya harga golongan, kasir memakai yang <b>termurah</b>.</div>' +
        '<div data-jenjang>' + jj.map(barisJenjang).join('') + '</div><button type="button" class="btn kecil hantu" data-tambah-jj>' + ik('plus', 's') + 'Tambah batas jumlah</button>' +
        '<div class="mini" style="margin-top:8px"><b>Harga khusus golongan</b> <span class="redup">(kosongkan = pakai potongan % di Pengaturan)</span></div><div class="gol-harga">' +
        B.KAT_HARGA.map(function (k) { return '<label><span class="mini">' + esc(k) + '</span><input class="input angka" type="number" min="0" step="50" data-gol="' + esc(k) + '" value="' + esc(hg[k] || '') + '" placeholder=""></label>'; }).join('') + '</div></div></div>';
    }
    function barisJenjang(j) {
      return '<div class="baris-jj"><span class="mini">Beli ≥</span><input class="input angka" type="number" min="2" data-jj-min value="' + esc(j ? j[0] : '') + '" placeholder="10"><span class="mini" data-jj-sat></span>' +
        '<span class="mini">→ Rp</span><input class="input angka" type="number" min="0" step="50" data-jj-harga value="' + esc(j ? j[1] : '') + '" placeholder="per satuan"><button type="button" class="btn kecil ikon hantu" data-hapus-jj title="Hapus">' + ik('x', 's') + '</button></div>';
    }
    Modal.buka({
      judul: baru ? (opsiP.awal ? 'Produk baru dari faktur' : 'Tambah produk') : 'Ubah produk', laci: true, lebar: true,
      isi: '<form id="fProduk" autocomplete="off">' +
        '<div class="unggah-logo" id="zonaFoto" style="margin-bottom:16px"><span id="fotoPrev">' + B.foto(p, 'foto-besar') + '</span>' +
        '<div style="flex:1;min-width:0"><b class="kecil">Foto kemasan</b><div class="mini redup">JPG/PNG, dikompres otomatis ±40 KB</div></div>' +
        '<div class="uf-aksi"><label class="btn kecil" style="cursor:pointer">' + ik('image', 's') + 'Pilih<input type="file" accept="image/png,image/jpeg,image/webp" id="fileFoto" hidden></label><button type="button" class="btn kecil" id="cariFoto">' + ik('search', 's') + 'Cari online</button></div></div>' +
        '<div class="medan"><label>Nama dagang *</label><input class="input" name="nama" value="' + esc(p.nama) + '" maxlength="120" placeholder="mis. Paracetamol 500 mg"><div class="galat-medan"></div></div>' +
        '<div class="medan"><label>Zat aktif / kandungan</label><input class="input" name="zat_aktif" value="' + esc(p.zat) + '" maxlength="160" placeholder="mis. Amlodipin 10 mg" list="saranZat" autocomplete="off">' + Kandungan.saran('saranZat') +
        '<div class="bantu">Tulis zat dan kekuatannya. Bila lebih dari satu, pisahkan dengan +, mis. Paracetamol 500 mg + Kafein 65 mg. Dipakai untuk mencari pengganti saat stoknya habis.</div><div class="bantu kd-baca" id="ketZat" hidden></div></div>' +
        '<div class="baris-2"><div class="medan"><label>Kategori *</label><select class="input" name="kategori_id">' + (p.kat && Katalog.K[p.kat] ? '' : '<option value="">Pilih kategori…</option>') + Katalog.kategori().filter(function (k) { return k.aktif || k.id === p.kat; }).map(function (k) { return '<option value="' + esc(k.id) + '"' + (k.id === p.kat ? ' selected' : '') + '>' + esc(k.nama) + '</option>'; }).join('') + '</select><div class="galat-medan"></div></div>' +
        '<div class="medan"><label>Golongan *</label><select class="input" name="golongan">' + gol.map(function (g) { return '<option value="' + esc(g[0]) + '"' + (g[0] === p.gol ? ' selected' : '') + '>' + esc(g[1]) + '</option>'; }).join('') + '</select><div class="bantu" id="ketGol" hidden></div><div class="galat-medan"></div></div></div>' +
        '<label class="baris-atur" style="cursor:pointer;padding-top:0"><span class="ket"><b>Wajib resep dokter</b><small id="ketResep">Kasir wajib mengisi data resep saat menjual.</small></span><span class="saklar"><input type="checkbox" name="wajib_resep"' + (p.resep ? ' checked' : '') + '><span></span></span></label>' +
        '<div class="medan" style="margin-top:12px"><label>Satuan & 4 harga jual</label><div class="bantu">Baris pertama = satuan terkecil. Harga 2 sampai 4 boleh kosong; yang kosong memakai Harga 1. ' + (Sesi.me.peran === 'owner' ? 'Nama harganya diatur di <a href="#/pengaturan/niaga">Pengaturan › Harga Jual</a>.' : '') + '</div>' + (belumHarga ? '<div class="panduan kecil" id="infoHarga">' + ik('info', 's') + ' Harganya boleh menyusul. Kategori, golongan, dan status aktif tetap bisa disimpan sekarang. Selama belum ada harga, produk ini terkunci di Kasir.</div>' : '') +
        '<div class="tabel-sat harga-' + HD.length + '"><div class="kepala-sat"><span>Satuan</span><span>Isi</span>' + HD.map(function (h) { return '<span class="num"><small>Harga ' + h.no + '</small>' + esc(h.nama) + '</span>'; }).join('') + '<span></span></div><div id="daftarSat">' + p.satuan.map(barisSatuan).join('') + '</div></div>' +
        (HD.length > 1 ? '<div class="isi-cepat"><span>Isi cepat:</span><select class="input" id="icNo" aria-label="Harga yang diisi">' + HD.slice(1).map(function (h) { return '<option value="' + h.no + '">Harga ' + h.no + ' · ' + esc(h.nama) + '</option>'; }).join('') + '</select><span>= Harga 1</span><div class="input-akhir"><input class="input angka" id="icP" type="number" step="1" placeholder="10" aria-label="Persen"><span>%</span></div><button type="button" class="btn kecil" id="icOk">Terapkan</button><small class="redup" id="icKet" aria-live="polite">Minus untuk lebih murah, mis. -5</small></div>' : '') +
        '<button type="button" class="btn kecil hantu" id="tambahSat" style="align-self:flex-start">' + ik('plus', 's') + 'Tambah satuan</button><div class="galat-medan" data-galat="satuan"></div><input type="hidden" name="satuan"></div>' +
        (baru ? '' : '<div class="panduan kecil" style="margin-bottom:16px">HPP saat ini (harga beli terakhir): <b>' + (p.hpp > 0 ? Fmt.rp(p.hpp) + '</b> per ' + esc(p.dasar) : 'belum ada</b>') + '. HPP berubah otomatis setiap Input Stok.</div>') +
        '<div class="baris-2"><div class="medan"><label>Kode produk</label><input class="input" name="kode" value="' + esc(p.kode) + '" placeholder="Otomatis (OBT-0001)"><div class="galat-medan"></div></div>' +
        '<div class="medan"><label>Barcode</label><input class="input" name="barcode" value="' + esc(p.barcode) + '" placeholder="Pindai atau ketik"><div class="galat-medan"></div></div></div>' +
        (supplier ? '<div class="medan"><label>Sumber PBF <span class="redup">(boleh kosong)</span></label><select class="input" name="pbf_id"><option value="">Belum diisi</option>' + (pbfP.id && !supplier.some(function (x) { return x.id === pbfP.id; }) ? '<option value="' + esc(pbfP.id) + '" selected>' + esc(pbfP.nama) + ' (nonaktif)</option>' : '') + supplier.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === pbfP.id ? ' selected' : '') + '>' + esc(x.nama) + '</option>'; }).join('') + '</select><div class="bantu">Terisi otomatis setiap barang masuk dengan supplier.</div><div class="galat-medan"></div></div>' : '') +
        '<div class="baris-2"><div class="medan"><label>Nomor rak</label><input class="input" name="rak" value="' + esc(p.rak) + '" placeholder="mis. A-1" maxlength="20" list="rakProduk" autocomplete="off">' + B.pilihanRak('rakProduk') + '</div>' +
        '<div class="medan"><label>Stok minimum (<span data-dasar></span>)</label><input class="input angka" name="stok_min" type="number" min="0" value="' + esc(p.min) + '"><div class="galat-medan"></div></div></div>' +
        '<label class="baris-atur" style="cursor:pointer"><span class="ket"><b>Produk favorit</b><small>Tampil di urutan atas layar kasir.</small></span><span class="saklar"><input type="checkbox" name="favorit"' + (p.fav ? ' checked' : '') + '><span></span></span></label>' +
        (baru ? '' : '<label class="baris-atur" style="cursor:pointer"><span class="ket"><b>Produk aktif</b><small>Produk nonaktif tidak tampil di kasir & cek stok. Riwayatnya tetap tersimpan.</small></span><span class="saklar"><input type="checkbox" name="aktif"' + (p.aktif ? ' checked' : '') + '><span></span></span></label>') +
        '</form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="btnSimpanProduk">' + ik('check', 's') + 'Simpan produk</button>',
      saatBuka: function (lp, m) {
        var f = lp.querySelector('#fProduk'), daftar = lp.querySelector('#daftarSat');
        function baca() {
          return $$('.baris-sat', daftar).map(function (r, i) {
            var gol = {}; $$('[data-gol]', r).forEach(function (x) { if (+x.value > 0) gol[x.dataset.gol] = +x.value; }); [2, 3, 4].forEach(function (n) { var x = r.querySelector('[data-f=h' + n + ']'); if (x && +x.value > 0) gol['H' + n] = +x.value; });
            return { satuan: r.querySelector('[data-f=satuan]').value.trim(), isi: i ? +(r.querySelector('[data-f=isi]').value || 0) : 1, harga_jual: +(r.querySelector('[data-f=harga]').value || 0),
              jenjang: $$('.baris-jj', r).map(function (j) { return [+(j.querySelector('[data-jj-min]').value || 0), +(j.querySelector('[data-jj-harga]').value || 0)]; }).filter(function (j) { return j[0] || j[1]; }),
              harga_gol: gol };
          });
        }
        function segar() {
          var s = baca(), dasar = s[0] ? s[0].satuan || 'satuan dasar' : '';
          $$('[data-dasar]', lp).forEach(function (x) { x.textContent = x.tagName === 'SMALL' ? '× ' + dasar : dasar; });
          $$('.baris-sat', daftar).forEach(function (r, i) {
            var x = s[i], modal = p.hpp * (x.isi || 1);
            $$('[data-mg]', r).forEach(function (mg) { var n = +mg.dataset.mg, v = n === 1 ? x.harga_jual : x.harga_gol['H' + n] || 0; mg.textContent = !baru && p.hpp > 0 && v > 0 ? 'margin ' + Fmt.angka((v - modal) / v * 100, 0) + '%' : ''; mg.className = 'margin mini ' + (v && modal >= v ? 'rugi' : ''); });
            var pg = Katalog.hargaGol(), nJ = x.jenjang.length, nG = Object.keys(x.harga_gol).filter(function (k) { return !/^H\d$/.test(k); }).length;
            r.querySelector('[data-ring-grosir]').textContent = nJ || nG ? (nJ ? x.jenjang.map(function (j) { return '≥' + j[0] + ' → ' + Fmt.rp(j[1]); }).join(' · ') : '') + (nG ? (nJ ? ' · ' : '') + nG + ' harga golongan' : '') : 'Harga beli banyak & member (opsional)';
            $$('[data-jj-sat]', r).forEach(function (z) { z.textContent = x.satuan || ''; });
            $$('[data-gol]', r).forEach(function (z) { var pc = pg[z.dataset.gol]; z.placeholder = pc && x.harga_jual ? '−' + pc + '% = ' + Fmt.angka(Math.round(x.harga_jual * (100 - pc) / 100)) : 'harga umum'; });
          });
          lp.querySelector('#tambahSat').style.display = s.length >= 4 ? 'none' : '';
        }
        daftar.addEventListener('input', segar);
        daftar.addEventListener('click', function (e) {
          var b = e.target.closest('[data-hapus-sat]'); if (b) { b.closest('.baris-sat').remove(); segar(); return; }
          var g = e.target.closest('[data-grosir]'); if (g) { var pn = g.nextElementSibling, buka = pn.hidden; pn.hidden = !buka; g.setAttribute('aria-expanded', buka ? 'true' : 'false'); if (buka && !$('.baris-jj', pn)) pn.querySelector('[data-jenjang]').insertAdjacentHTML('beforeend', barisJenjang(null)); segar(); return; }
          var t = e.target.closest('[data-tambah-jj]'); if (t) { var dj = t.previousElementSibling; if ($$('.baris-jj', dj).length < 3) dj.insertAdjacentHTML('beforeend', barisJenjang(null)); segar(); return; }
          var h = e.target.closest('[data-hapus-jj]'); if (h) { h.closest('.baris-jj').remove(); segar(); }
        });
        var ic = lp.querySelector('#icOk'); if (ic) ic.onclick = function () {
          var no = lp.querySelector('#icNo').value, pc = lp.querySelector('#icP').value, n = 0; if (pc === '' || !(+pc > -100)) { Toast.galat('Isi persennya dulu, mis. 10 atau -5.'); return; }
          $$('.baris-sat', daftar).forEach(function (r) { var h = +r.querySelector('[data-f=harga]').value || 0; if (!h) return; var v = h * (100 + +pc) / 100, b = v >= 1000 ? 100 : 50; r.querySelector('[data-f=h' + no + ']').value = Math.round(v / b) * b || Math.round(v); n++; });
          segar(); if (n) lp.querySelector('#icKet').innerHTML = '<b>Harga ' + no + ' terisi di ' + n + ' satuan</b>, dibulatkan. Periksa dulu sebelum menyimpan.'; else Toast.galat('Isi Harga 1 dulu.');
        };
        lp.querySelector('#tambahSat').onclick = function () {
          var s = baca(), akhir = s[s.length - 1];
          daftar.insertAdjacentHTML('beforeend', barisSatuan(['', (akhir.isi || 1) * 10, 0], s.length)); segar();
          $$('.baris-sat', daftar).pop().querySelector('input').focus();
        };
        /* Kategori Non Obat: golongannya ikut menjadi "Bukan obat" (tidak perlu resep, ED boleh kosong). Kembali ke kategori obat → golongan semula. */
        var golSemula = '';
        f.kategori_id.onchange = function () {
          var non = B.nonObat(Katalog.K[f.kategori_id.value]), k = lp.querySelector('#ketGol'), OBAT = ['Bebas', 'Bebas Terbatas', 'Keras', 'Psikotropika', 'Narkotika', 'Prekursor', 'OOT'];
          if (non && OBAT.indexOf(f.golongan.value) > -1) { golSemula = f.golongan.value; f.golongan.value = 'Lainnya'; f.golongan.onchange(); k.textContent = 'Golongan ikut diganti karena kategorinya Non Obat. Boleh diubah.'; k.hidden = false; }
          else if (!non && golSemula) { f.golongan.value = golSemula; golSemula = ''; f.golongan.onchange(); k.hidden = true; }
        };
        f.golongan.onchange = function () { var g = gol.filter(function (x) { return x[0] === f.golongan.value; })[0]; if (g) { f.wajib_resep.checked = g[2]; lp.querySelector('#ketResep').textContent = g[3] ? 'Golongan khusus: wajib resep & tercatat untuk laporan bulanan.' : 'Kasir wajib mengisi data resep saat menjual.'; } };
        lp.querySelector('#fileFoto').onchange = function (e) {
          var file = e.target.files[0]; e.target.value = ''; if (!file) return;
          Promise.all([Gambar.baca(file), Skrip.muat('js/hal/editor-foto.js')]).then(function (r) {
            return EditorFoto.buka(r[0], { bentuk: 'persegi', ukuran: 360, latar: '#FFFFFF', tipe: 'image/jpeg', kualitas: 0.82, judul: 'Atur foto kemasan' });
          }).then(function (u) { if (!u) return; fotoBaru = u; lp.querySelector('#fotoPrev').innerHTML = '<img class="foto-besar" src="' + u + '" alt="">'; }).catch(function (er) { Toast.galat(er.message); });
        };
        lp.querySelector('#cariFoto').onclick = function () {                                          // v1.20.0: cari di internet sesuai nama produk
          if (f.nama.value.trim().length < 3) { Form.galat(f, { nama: 'Isi nama produknya dulu.' }); f.nama.focus(); return; }
          Skrip.muat('js/hal/cari-foto.js').then(function () { return CariFoto.buka(f.nama.value); }).then(function (u) {
            if (!u) return; fotoBaru = u; lp.querySelector('#fotoPrev').innerHTML = '<img class="foto-besar" src="' + u + '" alt="">'; Toast.sukses('Foto dipasang. Tekan Simpan untuk menyimpannya.');
          }).catch(function (er) { Toast.galat(er.message); });
        };
        var ketZat = debounce(function () {                         // langsung memberi tahu apa yang terbaca aplikasi
          var e = lp.querySelector('#ketZat'), h = Kandungan.keterangan({ id: p.id, nama: f.nama.value, zat: f.zat_aktif.value, kat: f.kategori_id.value, satuan: baca().map(function (x) { return [x.satuan]; }) });
          e.hidden = !h.teks; e.textContent = h.teks; e.classList.toggle('awas', !!h.awas);
        }, 150);
        f.addEventListener('input', function (e) { if (/^(nama|zat_aktif|kategori_id)$/.test(e.target.name) || e.target.dataset.f === 'satuan') ketZat(); }); ketZat();
        if (opsiP.fokus && f[opsiP.fokus]) setTimeout(function () { f[opsiP.fokus].focus(); f[opsiP.fokus].scrollIntoView({ block: 'center' }); }, 320);
        segar();
        var yakin = false;
        lp.querySelector('#btnSimpanProduk').onclick = function () {
          if (!B.online('produk.simpan')) return;
          var v = Form.nilai(f), btn = this;
          v.satuan = baca(); v.stok_min = +v.stok_min || 0; if (!baru) v.id = p.id; if (fotoBaru) v.foto = fotoBaru;
          Form.galat(f, {}); var gs = lp.querySelector('[data-galat=satuan]'); gs.style.display = 'none';
          if (Antrean.bisaAntre('produk.simpan')) {                      // v1.15.0: langsung tersimpan di perangkat, dikirim di latar (juga saat offline)
            if (baru) v.id_baru = (ulang && ulang.payload.id_baru) || 'p-' + Antrean.idBaru().slice(2).replace(/[^a-z0-9]/g, '').slice(0, 12);
            v.satuan = v.satuan.filter(function (s) { return s.satuan; }).slice(0, 4);
            var g0 = B.cekProduk(v, asli); if (Object.keys(g0).length) { Form.galat(f, g0); if (g0.satuan) { gs.textContent = g0.satuan; gs.style.display = 'block'; } Toast.galat(g0[Object.keys(g0)[0]]); return; }
            var U = baru || yakin ? [] : B.bedaProduk(asli, v);
            if (U.length) { B.tanyaUbah(asli.nama, U).then(function (ya) { if (ya) { yakin = true; btn.click(); } }); return; }
            var luring = navigator.onLine === false, idp = v.id || v.id_baru; Form.sibuk(btn, true); m.tutup();
            (ulang ? Antrean.buang(ulang.id) : Promise.resolve()).then(function () {
              return Antrean.kirim('produk.simpan', v, { latar: true, label: (baru ? 'Produk baru ' : 'Produk ') + v.nama, pesanOk: function (d) { return baru ? 'Produk ' + v.nama + ' ditambahkan (' + d.kode + ').' : asli.aktif && !v.aktif ? v.nama + ' dinonaktifkan. Tidak tampil lagi di Kasir.' : !asli.aktif && v.aktif ? v.nama + ' diaktifkan lagi.' : 'Perubahan produk tersimpan.'; } });
            }).then(function () { if (luring) Toast.sukses('Produk disimpan di perangkat. Terkirim otomatis saat online.'); if (opsiP.setelah) opsiP.setelah({ id: idp }); });
            return;
          }
          Form.sibuk(btn, true);
          T('produk.simpan', v, { sesudah: B.sesudah(), lengkap: true }).then(function (res) {
            Katalog.terimaSesudah(res); m.tutup(); Toast.sukses(baru ? 'Produk ditambahkan (' + res.data.kode + ').' : p.aktif && !v.aktif ? v.nama + ' dinonaktifkan. Tidak tampil lagi di Kasir.' : !p.aktif && v.aktif ? v.nama + ' diaktifkan lagi.' : 'Perubahan produk tersimpan.');
            if (opsiP.setelah) opsiP.setelah(res.data);
          }).catch(function (er) {
            Form.sibuk(btn, false); if (er.fields) { Form.galat(f, er.fields); var gsT = er.fields.satuan || er.fields.jenjang || er.fields.harga_gol; if (gsT) { gs.textContent = gsT; gs.style.display = 'block'; } }
            Toast.galat(er.message);
          });
        };
      }
    });
  };

  /* ---------- Kategori ---------- */
  B.kelolaKategori = function () {
    var WARNA = B.WARNA_KAT;
    function warnaBebas() { var d = Katalog.kategori().map(B.warnaKat); return WARNA.filter(function (w) { return d.indexOf(w) < 0; })[0] || WARNA[0]; }
    function isi() {
      var semua = Katalog.semua();
      return '<div class="daftar kat-daftar">' + Katalog.kategori().map(function (k) {
        var n = semua.filter(function (p) { return p.kat === k.id && p.aktif; }).length;
        return '<div class="daftar-i" style="' + (k.aktif ? '' : 'opacity:.5') + '">' + B.ubinKat(k, true) + '<div class="tengah"><b>' + esc(k.nama) + '</b><small>' + n + ' produk aktif' + (k.aktif ? '' : ' · nonaktif') + '</small></div><button class="btn kecil ikon" data-ubah="' + esc(k.id) + '" aria-label="Ubah">' + ik('pencil', 's') + '</button></div>';
      }).join('') + '</div><form id="fKat" class="panduan" style="margin-top:14px"><b id="judulFKat">Tambah kategori</b><input type="hidden" name="id">' +
        '<div class="baris-2" style="margin-top:10px"><div class="medan"><label>Nama</label><input class="input" name="nama" maxlength="40" placeholder="mis. Obat Batuk & Flu"><div class="galat-medan"></div></div>' +
        '<div class="medan"><label>Inisial (2 huruf)</label><input class="input" name="inisial" maxlength="2" placeholder="Otomatis"></div></div>' +
        '<div class="warna-pilih" id="kWarna">' + WARNA.map(function (w) { return '<button type="button" data-w="' + w + '" style="background:' + w + '"></button>'; }).join('') + '</div><input type="hidden" name="warna" value="' + warnaBebas() + '"><div class="bantu">Bila warnanya sudah dipakai kategori lain, aplikasi memilihkan warna lain supaya semuanya berbeda.</div>' +
        '<label class="baris-atur" id="kAktifBaris" style="display:none;cursor:pointer"><span class="ket"><b>Aktif</b></span><span class="saklar"><input type="checkbox" name="aktif" checked><span></span></span></label>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button type="button" class="btn kecil" id="kBatal">Batal</button><button class="btn utama kecil" type="submit">' + ik('check', 's') + 'Simpan kategori</button></div></form>';
    }
    if (!B.online('kategori.simpan')) return;
    Modal.buka({
      judul: 'Kategori produk', isi: '<div id="isiKat"></div>',
      saatBuka: function (lp) {
        function gambar() {
          lp.querySelector('#isiKat').innerHTML = isi();
          var f = lp.querySelector('#fKat');
          var pilihWarna = function (w) { f.warna.value = w; $$('#kWarna [data-w]', lp).forEach(function (b) { b.classList.toggle('aktif', b.dataset.w === w); }); };
          pilihWarna(f.warna.value);
          lp.querySelector('#kWarna').onclick = function (e) { var b = e.target.closest('[data-w]'); if (b) pilihWarna(b.dataset.w); };
          lp.querySelector('#kBatal').onclick = gambar;
          $$('[data-ubah]', lp).forEach(function (b) {
            b.onclick = function () {
              var k = Katalog.K[b.dataset.ubah]; f.id.value = k.id; f.nama.value = k.nama; f.inisial.value = k.inisial; f.aktif.checked = k.aktif; pilihWarna(B.warnaKat(k));
              lp.querySelector('#judulFKat').textContent = 'Ubah kategori'; lp.querySelector('#kAktifBaris').style.display = ''; f.nama.focus();
            };
          });
          f.onsubmit = function (e) {
            e.preventDefault(); if (!B.online('kategori.simpan')) return;
            var v = Form.nilai(f), btn = f.querySelector('[type=submit]'); if (!v.id) delete v.id;
            Form.sibuk(btn, true); Form.galat(f, {});
            Antrean.tulis('kategori.simpan', v, { sesudah: B.sesudah(), lengkap: true, label: 'Kategori ' + v.nama, antre: gambar }).then(function (res) { Katalog.terimaSesudah(res); Toast.sukses('Kategori tersimpan.'); gambar(); })
              .catch(function (er) { Form.sibuk(btn, false); if (er.fields) Form.galat(f, er.fields); Toast.galat(er.message); });
          };
        }
        gambar();
      }
    });
  };

  /* ---------- Nomor rak buatan sendiri (v1.14.0) ---------- */
  B.TANPA_RAK = 'Tanpa rak';
  B.semuaRak = function () {                                          // { nomor rak: jumlah produk aktif } — dari produk + daftar buatan sendiri
    var h = {}; ((Katalog.m && Katalog.m.rak) || []).forEach(function (r) { h[r] = 0; }); Katalog.semua().forEach(function (p) { var r = String(p.rak || '').trim(); if (r) h[r] = (h[r] || 0) + (p.aktif ? 1 : 0); }); return h;
  };
  B.urutRak = function (h) { return Object.keys(h).sort(function (a, b) { return a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }); }); };
  B.pilihanRak = function (id) { return '<datalist id="' + id + '">' + B.urutRak(B.semuaRak()).map(function (r) { return '<option value="' + esc(r) + '">'; }).join('') + '</datalist>'; };
  B.simpanRak = function (isi, antre) { return Antrean.tulis('rak.simpan', isi, { sesudah: B.sesudah(), lengkap: true, label: 'Nomor rak', antre: antre }).then(function (res) { Katalog.terimaSesudah(res); return res.data; }, function (er) { throw new Error(B.pesanVersi(er)); }); };
  B.tambahRak = function (teks, antre) { return B.simpanRak({ tambah: String(teks || '').split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean) }, antre); };
  B.kelolaRak = function (setelah) {
    if (!B.online('rak.simpan')) return;
    Modal.buka({
      judul: 'Nomor rak', isi: '<form id="rkBaru" class="rk-baru"><input class="input" id="rkIsi" placeholder="mis. A-1, A-2, B-1" maxlength="600" autocomplete="off" aria-label="Nomor rak baru"><button class="btn utama">' + ik('plus', 's') + 'Tambah</button></form><div class="mini redup" style="margin-top:6px">Namanya bebas. Pisahkan dengan koma untuk menambah beberapa rak sekaligus.</div><div id="rkL" style="margin-top:14px"></div>',
      saatTutup: function () { if (setelah) setelah(); },
      saatBuka: function (lp) {
        var L = lp.querySelector('#rkL'), isi = lp.querySelector('#rkIsi'), f = lp.querySelector('#rkBaru');
        function gambar() {
          var h = B.semuaRak(), R = B.urutRak(h);
          L.innerHTML = R.length ? '<div class="daftar">' + R.map(function (r) { return '<div class="daftar-i"><div class="tengah"><b>' + esc(r) + '</b><small>' + (h[r] ? Fmt.angka(h[r]) + ' produk' : 'belum ada produk') + '</small></div><button class="btn kecil" data-ganti="' + esc(r) + '">' + ik('pencil', 's') + 'Ganti nama</button>' + (h[r] ? '' : '<button class="btn kecil ikon" data-hapus="' + esc(r) + '" aria-label="Hapus rak ' + esc(r) + '">' + ik('trash-2', 's') + '</button>') + '</div>'; }).join('') + '</div>' : '<div class="kosong kecil">Belum ada nomor rak.</div>';
        }
        gambar();
        f.onsubmit = function (e) { e.preventDefault(); var b = f.querySelector('button'); if (!isi.value.trim() || !B.online('rak.simpan')) return; Form.sibuk(b, true); B.tambahRak(isi.value, function () { Form.sibuk(b, false); isi.value = ''; gambar(); }).then(function () { Form.sibuk(b, false); isi.value = ''; gambar(); isi.focus(); }).catch(function (er) { Form.sibuk(b, false); Toast.galat(er.message); }); };
        L.onclick = function (e) {
          var h = e.target.closest('[data-hapus]'), g = e.target.closest('[data-ganti]');
          if (h && B.online('rak.simpan')) { Form.sibuk(h, true); B.simpanRak({ hapus: h.dataset.hapus }, gambar).then(gambar).catch(function (er) { Form.sibuk(h, false); Toast.galat(er.message); }); }
          if (g) {
            var r = g.dataset.ganti, bs = g.closest('.daftar-i'); bs.innerHTML = '<form class="rk-baru"><input class="input" maxlength="20" value="' + esc(r) + '" aria-label="Nama baru rak ' + esc(r) + '"><button class="btn utama kecil">Simpan</button></form>';
            var fm = bs.querySelector('form'), x = fm.querySelector('input'); x.select();
            fm.onsubmit = function (ev) { ev.preventDefault(); if (x.value.trim() === r) return gambar(); if (!B.online('rak.simpan')) return; var bt = fm.querySelector('button'); Form.sibuk(bt, true); B.simpanRak({ dari: r, ke: x.value }, gambar).then(function () { gambar(); Toast.sukses('Nomor rak diganti. Produknya ikut pindah.'); }).catch(function (er) { Form.sibuk(bt, false); Toast.galat(er.message); }); };
          }
        };
        setTimeout(function () { isi.focus(); }, 60);
      }
    });
  };

  /* ---------- Input stok (barang masuk, banyak baris sekaligus) ---------- */
  /* Data yang diminta kembali bersama aksi simpan: katalog + data halaman yang sedang terbuka → layar terbarui tanpa panggilan ke-2 */
  B.sesudah = function (tambahan) {
    var k = Router.kini, muat = k && k.def && k.def.muat ? k.def.muat(k.ctx.q || {}) : [];
    return Katalog.sesudah().concat(tambahan || [], muat).slice(0, 6);
  };

  /* Nomor faktur yang sama dari supplier yang sama: diperiksa dari daftar faktur di perangkat dan dari antrean */
  B.fakturAda = function (sup, no, kecuali) {
    var kena = Antrean.daftar.some(function (x) { return x.aksi === 'stok.masuk' && x.id !== kecuali && x.payload.faktur && x.payload.supplier_id === sup && String(x.payload.faktur.no_faktur).toUpperCase() === no; });
    Object.keys(Data.c).forEach(function (k) { if (k.indexOf('faktur.list|') === 0) ((Data.c[k].d || {}).faktur || []).forEach(function (x) { if (x.supplier_id === sup && String(x.no).toUpperCase() === no) kena = true; }); });
    return kena;
  };

  // opsi: { supplier_id, faktur: true } — dari menu Supplier ("Terima barang + faktur")
  B.formInputStok = function (pidAwal, opsi) {
    opsi = opsi || {};
    if (!B.online('stok.masuk')) return;                              // v1.15.0: faktur dan barang dari Surat Pesanan juga bisa dicatat offline
    var ulang = opsi.ulang;
    var sup = ((Katalog.m && Katalog.m.supplier) || []).slice(), baris = [], hari = Fmt.hariIni(), H = opsi.isian || null, fotoL = opsi.fotoLokal || [];
    var RAGU_MEDAN = { ed: 'ed', no_batch: 'no_batch', qty: 'qty', harga: 'harga_beli', subtotal: 'harga_beli', satuan: 'satuan' };
    function htmlBaris(i) {
      return '<div class="baris-masuk" data-i="' + i + '"><div class="bm-produk"><div class="input-ikon">' + ik('search', 's') + '<input class="input" data-cari placeholder="Cari produk…"></div><div class="mini redup" data-info></div></div>' +
        '<div class="bm-isi">' +
        '<div class="medan"><label class="mini">No. batch</label><input class="input" data-f="no_batch" placeholder="mis. BCH-2501" style="text-transform:uppercase"></div>' +
        '<div class="medan"><label class="mini">Kedaluwarsa (ED)</label><input class="input" data-f="ed" type="date"></div>' +
        '<div class="medan"><label class="mini">Jumlah</label><div style="display:flex;gap:6px"><input class="input angka" data-f="qty" type="number" min="1" style="min-width:0"><select class="input" data-f="satuan" style="width:auto;min-width:92px"></select></div></div>' +
        '<div class="medan"><label class="mini">Harga beli / satuan</label><input class="input angka" data-f="harga_beli" type="number" min="0" step="any"></div>' +
        '<div class="medan bm-diskon"><label class="mini">Diskon bertingkat (%) <span class="redup">D1 · D2 · D3</span></label><div class="d3">' +
        ['d1', 'd2', 'd3'].map(function (d) { return '<input class="input angka" data-f="' + d + '" type="number" min="0" max="99" step="any" placeholder="' + d.toUpperCase() + '">'; }).join('') + '<span class="mini redup" data-net></span></div></div>' +
        '</div><button type="button" class="btn kecil ikon hantu bm-hapus" data-hapus title="Hapus baris">' + ik('trash-2', 's') + '</button><div class="bm-faktur" data-faktur hidden></div></div>';
    }
    /* ---- 1.3.1: hasil baca foto faktur (AI) ---- */
    function bannerHasil() {
      if (!H) return '';
      var n = H.barang.length, kenal = H.barang.filter(function (b) { return b.produk_id; }).length, cek = H.barang.filter(function (b) { return b.produk_id && (b.ragu.length || !b.satuan_cocok || (b.cocok === 'mirip' && b.skor < 0.9)); }).length;
      return '<div class="ff-hasil' + (H.demo ? ' demo' : '') + '">' + ik('sparkles', 's') + '<div><b>Dibaca AI dari foto' + (H.ms ? ' dalam ' + Fmt.angka(H.ms / 1000, 1) + ' dtk' : '') + '.</b> ' +
        n + ' baris barang: ' + kenal + ' dikenali' + (cek ? ' (' + cek + ' perlu dicek)' : '') + (n - kenal ? ', <b>' + (n - kenal) + ' belum ada di daftar produk</b>' : '') + '. ' +
        'Kolom <span class="tanda-ragu">kuning</span> = periksa dengan foto. Stok baru bertambah setelah Anda menekan <b>Simpan</b>.' +
        (H.demo ? '<div class="mini" style="margin-top:4px">' + ik('info', 's') + ' Mode demo: AI tiruan selalu mengembalikan isi contoh faktur PT Mitra Farma Nusantara, apa pun foto yang dipilih.</div>' : '') +
        (H.ganda ? '<div class="ff-ganda">' + ik('triangle-alert', 's') + ' Faktur <b>' + esc(H.no_faktur) + '</b> sudah pernah dicatat (' + esc(Fmt.tgl ? Fmt.tgl(H.ganda.tanggal) : H.ganda.tanggal) + (H.ganda.supplier ? ', ' + esc(H.ganda.supplier) : '') + '). Menyimpan lagi akan ditolak agar stok & hutang tidak ganda.</div>' : '') +
        (H.catatan ? '<div class="mini redup" style="margin-top:4px">Catatan AI: ' + esc(H.catatan) + '</div>' : '') + '</div></div>';
    }
    function panelFoto() {
      if (!fotoL.length && !(H && H.foto && H.foto.length)) return '';
      var src = fotoL.length ? fotoL : [];
      return '<aside class="ff-panel"><div class="ff-panel-kepala"><b class="kecil">' + ik('file-image', 's') + ' Foto faktur</b><span class="mini redup">' + (src.length || H.foto.length) + ' halaman · ketuk untuk perbesar</span></div>' +
        '<div class="ff-panel-isi">' + src.map(function (u, i) { return '<button type="button" class="ff-panel-foto" data-lihat="' + i + '"><img src="' + u + '" alt="Foto faktur halaman ' + (i + 1) + '"></button>'; }).join('') + '</div></aside>';
    }
    Modal.buka({
      judul: H ? 'Periksa hasil baca · faktur PBF' : opsi.faktur ? 'Terima barang · faktur PBF' : 'Input stok · barang masuk', laci: true, lebar: true, kelas: panelFoto() ? 'modal-faktur-foto' : '',
      isi: (panelFoto() ? '<div class="ff-tata">' + panelFoto() + '<div class="ff-kolom-form">' : '') + bannerHasil() +
        '<form id="fMasuk" autocomplete="off"><div class="baris-2"><div class="medan"><label>Supplier (PBF)</label><select class="input" name="supplier_id"><option value="">— Tidak dicatat —</option>' +
        sup.map(function (s) { return '<option value="' + esc(s.id) + '" data-tempo="' + (s.tempo || 0) + '">' + esc(s.nama) + '</option>'; }).join('') + '</select><div id="supBaru"></div></div>' +
        '<div class="medan"><label>Catatan</label><input class="input" name="catatan" maxlength="120" placeholder="mis. Pesanan rutin mingguan"></div></div>' +
        '<div class="medan"><label>Simpan di</label><div class="segmen" id="segLokasi"><button type="button" data-v="gudang">' + ik('box', 's') + 'Gudang</button><button type="button" data-v="etalase">' + ik('store', 's') + 'Etalase</button></div>' +
        '<input type="hidden" name="lokasi" value="' + esc((Katalog.m && Katalog.m.lokasiMasuk) || 'gudang') + '"><div class="bantu">Kasir menjual dari Etalase. Barang di Gudang dipindah lewat Inventori › Mutasi.</div></div>' +
        '<label class="saklar-baris"><span class="saklar"><input type="checkbox" id="pakaiFaktur"' + (opsi.faktur ? ' checked' : '') + '><span></span></span><span><b>Catat sebagai faktur pembelian</b><small class="redup">Tagihan ke PBF, jatuh tempo & pembayaran ikut tercatat di menu Supplier</small></span></label>' +
        '<div id="kotakFaktur" class="kotak-faktur" hidden><div class="baris-3">' +
        '<div class="medan"><label>No. faktur</label><input class="input" id="fkNo" maxlength="40" placeholder="mis. FKT-2026-0231" style="text-transform:uppercase"></div>' +
        '<div class="medan"><label>Tanggal faktur</label><input class="input" id="fkTgl" type="date" max="' + hari + '" value="' + hari + '"></div>' +
        '<div class="medan"><label>Jatuh tempo <small class="redup" id="fkTempoInfo"></small></label><input class="input" id="fkJt" type="date"></div></div>' +
        '<div class="baris-3"><div class="medan"><label>Diskon faktur (Rp)</label><input class="input angka" id="fkDisk" type="number" min="0" step="any" value="0"></div>' +
        '<div class="medan"><label>PPN (%)</label><input class="input angka" id="fkPpn" type="number" min="0" max="100" step="any" value="11"></div>' +
        '<div class="medan"><label>Pembayaran</label><select class="input" id="fkBayar"><option value="">Belum dibayar (tempo)</option><option value="Tunai">Lunas sekarang · Tunai</option><option value="Transfer">Lunas sekarang · Transfer</option></select></div></div></div>' +
        '<div id="barisMasuk"></div><button type="button" class="btn kecil" id="tambahBaris">' + ik('plus', 's') + 'Tambah barang</button>' +
        '<div class="panduan kecil" style="margin-top:14px">' + ik('info', 's') + ' Batch dengan nomor & ED yang sama digabung otomatis. HPP produk diperbarui ke <b>harga beli terakhir</b>; bila dicatat sebagai faktur, diskon & PPN faktur ikut dibagi rata ke HPP. Barang dengan ED yang sudah lewat ditolak.</div>' +
        '<div id="totalFaktur" class="total-faktur" hidden></div>' +
        '<pre class="galat-blok" id="galatMasuk" hidden></pre></form>' + (panelFoto() ? '</div></div>' : ''),
      kaki: '<span class="redup kecil" id="ringkasMasuk" style="margin-right:auto"></span><button class="btn" data-tutup>Batal</button><button class="btn utama" id="btnMasuk">' + ik('check', 's') + 'Simpan stok masuk</button>',
      saatBuka: function (lp, m) {
        var wadah = lp.querySelector('#barisMasuk');
        var selSup = lp.querySelector('[name=supplier_id]'), cbF = lp.querySelector('#pakaiFaktur'), kotakF = lp.querySelector('#kotakFaktur'), totF = lp.querySelector('#totalFaktur');
        var segL = lp.querySelector('#segLokasi'), inL = lp.querySelector('[name=lokasi]'), aturL = function () { $$('button', segL).forEach(function (b) { b.classList.toggle('aktif', b.dataset.v === inL.value); }); };
        segL.onclick = function (e) { var b = e.target.closest('button'); if (b) { inL.value = b.dataset.v; aturL(); } }; aturL();
        function jtOtomatis() {
          var o = selSup.selectedOptions[0], tempo = o ? +o.dataset.tempo || 0 : 0, tgl = lp.querySelector('#fkTgl').value || hari;
          lp.querySelector('#fkJt').value = Fmt.tambahHari ? Fmt.tambahHari(tgl, tempo) : tgl;
          lp.querySelector('#fkTempoInfo').textContent = o && o.value ? '(tempo ' + tempo + ' hari)' : '';
        }
        // v7: rumus sama dengan server — bersih baris = qty × harga × (1−D1)(1−D2)(1−D3); diskon faktur & PPN dari jumlah bersih
        function faktorD(el) { return ['d1', 'd2', 'd3'].reduce(function (f, d) { var x = Math.min(100, Math.max(0, +el.querySelector('[data-f=' + d + ']').value || 0)); return f * (100 - x) / 100; }, 1); }
        function ringkas() {
          var n = 0, nilai = 0, kotor = 0;
          baris.forEach(function (b) {
            if (!b.p || b.hapus) return; var q = +b.el.querySelector('[data-f=qty]').value || 0, h = +b.el.querySelector('[data-f=harga_beli]').value || 0, fd = faktorD(b.el), net = Math.round(q * h * fd);
            var ni = b.el.querySelector('[data-net]'); if (ni) ni.textContent = fd < 1 && q && h ? '= ' + Fmt.rp(net) + ' (' + Fmt.rp(Math.round(h * fd)) + '/sat)' : '';
            if (q) { n++; nilai += net; kotor += Math.round(q * h); }
          });
          lp.querySelector('#ringkasMasuk').innerHTML = n ? n + ' barang · nilai <b class="angka">' + Fmt.rp(nilai) + '</b>' : '';
          var pakai = cbF.checked; kotakF.hidden = !pakai; totF.hidden = !pakai || !n;
          if (pakai && n) {
            var dk = Math.min(nilai, Math.round(+lp.querySelector('#fkDisk').value || 0)), ppn = Math.round((nilai - dk) * (+lp.querySelector('#fkPpn').value || 0) / 100), tot = Math.round(nilai - dk + ppn);
            var cocok = '';
            if (H && H.total_foto) {
              var bedaRp = tot - H.total_foto, sisa = baris.filter(function (b) { return !b.hapus && !b.p && b.isi; }).length;
              cocok = Math.abs(bedaRp) <= 2 && !sisa ? '<div class="tf-cek ok">' + ik('circle-check', 's') + ' Sama dengan total di foto faktur (' + Fmt.rp(H.total_foto) + ')</div>' :
                '<div class="tf-cek beda">' + ik('triangle-alert', 's') + ' Total di foto faktur ' + Fmt.rp(H.total_foto) + (sisa ? ' — ' + sisa + ' baris belum dipilih produknya' : ' — selisih ' + Fmt.rp(Math.abs(bedaRp)) + '. Periksa jumlah, harga, diskon & PPN.') + '</div>';
            }
            totF.innerHTML = (kotor > nilai ? '<div><span>Subtotal (sebelum diskon)</span><b>' + Fmt.rp(kotor) + '</b></div><div><span>Diskon baris D1–D3</span><b>−' + Fmt.rp(kotor - nilai) + '</b></div>' : '<div><span>Subtotal</span><b>' + Fmt.rp(nilai) + '</b></div>') + (dk ? '<div><span>Diskon faktur</span><b>−' + Fmt.rp(dk) + '</b></div>' : '') + (ppn ? '<div><span>PPN</span><b>' + Fmt.rp(ppn) + '</b></div>' : '') +
              '<div class="tf-total"><span>Total faktur (hutang ke PBF)</span><b>' + Fmt.rp(tot) + '</b></div>' + cocok + (nilai ? '<div class="mini redup">HPP per unit = harga beli' + (kotor > nilai ? ' bersih (setelah D1–D3)' : '') + ' × ' + (tot / nilai).toFixed(4).replace('.', ',') + ' (diskon faktur & PPN dibagi rata)</div>' : '');
          }
        }
        cbF.onchange = function () { if (cbF.checked && !lp.querySelector('#fkJt').value) jtOtomatis(); ringkas(); if (cbF.checked && !H) lp.querySelector('#fkNo').focus(); };
        selSup.onchange = function () { jtOtomatis(); ringkas(); var sb = lp.querySelector('#supBaru'); if (selSup.value && sb) sb.innerHTML = ''; };
        lp.querySelector('#fkTgl').onchange = jtOtomatis;
        kotakF.addEventListener('input', function (e) { if (e.target.classList) e.target.classList.remove('ragu'); ringkas(); });
        if (opsi.supplier_id) selSup.value = opsi.supplier_id;
        jtOtomatis();
        function infoFaktur(b) {
          var x = b.isi, el = b.el.querySelector('[data-faktur]'); if (!x) return;
          var cat = [];
          if (x.bonus) cat.push('termasuk bonus ' + x.bonus);
          if (x.diskon_persen) cat.push('diskon ' + Fmt.angka(x.diskon_persen, 1) + '%');
          if (x.diskon_rp) cat.push('potongan ' + Fmt.rp(x.diskon_rp));
          if (x.harga_faktur && Math.abs(x.harga_faktur - x.harga) > 0.5) cat.push('harga di faktur ' + Fmt.rp(x.harga_faktur) + ' → bersih ' + Fmt.rp(x.harga));
          if (x.ed_tulis && x.ed) cat.push('ED tertulis ' + x.ed_tulis);
          var label = !b.p ? '' : x.cocok === 'ingat' ? '<span class="chip sukses kecil">' + ik('badge-check', 's') + 'Dikenali</span>' : x.cocok === 'kode' ? '<span class="chip sukses kecil">' + ik('badge-check', 's') + 'Kode cocok</span>' :
            x.cocok === 'mirip' && b.p.id === x.produk_id ? '<span class="chip ' + (x.skor < 0.9 ? 'waspada' : 'info') + ' kecil">Cocok otomatis ' + Math.round(x.skor * 100) + '%' + (x.skor < 0.9 ? ' · periksa' : '') + '</span>' :
            x.cocok === 'baru' ? '<span class="chip sukses kecil">' + ik('package-plus', 's') + 'Produk baru</span>' : '<span class="chip kecil">Dipilih manual</span>';
          var kand = !b.p && x.kandidat && x.kandidat.length ? '<div class="bm-kandidat"><span class="mini redup">Mungkin:</span>' + x.kandidat.map(function (k) { return '<button type="button" class="chip-pilih" data-kand="' + esc(k.id) + '">' + esc(k.nama) + ' <small>' + Math.round(k.skor * 100) + '%</small></button>'; }).join('') + '</div>' : '';
          el.innerHTML = '<div class="bm-faktur-atas">' + ik('file-text', 's') + '<span class="mini">Di faktur: <b>' + esc(x.nama_faktur) + '</b> · ' + Fmt.angka(x.qty_beli) + ' ' + esc(x.satuan_faktur || '') + (cat.length ? ' · ' + esc(cat.join(' · ')) : '') + '</span>' + label + '</div>' +
            (!b.p ? '<div class="bm-belum">' + ik('circle-alert', 's') + '<span>Belum ada di daftar produk. Cari di kolom produk, pilih saran, atau</span><button type="button" class="btn kecil" data-produk-baru>' + ik('package-plus', 's') + 'Buat produk baru</button></div>' + kand : '');
          el.hidden = false;
          b.el.classList.toggle('belum-cocok', !b.p);
        }
        function tandaiRagu(b) {
          var x = b.isi; if (!x) return;
          var r = (x.ragu || []).slice(); if (b.p && !x.satuan_cocok) r.push('satuan');
          r.forEach(function (k) { var f = RAGU_MEDAN[k]; if (f) { var e = b.el.querySelector('[data-f=' + f + ']'); if (e) { e.classList.add('ragu'); e.title = 'Periksa dengan foto faktur'; } } });
          b.el.classList.toggle('perlu-cek', r.length > 0 || (b.p && x.cocok === 'mirip' && x.skor < 0.9));
        }
        function pasangProduk(b, p, isi) {
          b.p = p; Tarik.tutup();
          b.el.querySelector('[data-cari]').value = p.nama;
          var sel = b.el.querySelector('[data-f=satuan]'), sat = Barang.satuanTurun(p), hEl = b.el.querySelector('[data-f=harga_beli]');
          sel.classList.remove('ragu');
          sel.innerHTML = sat.map(function (s) { return '<option value="' + esc(s[0]) + '" data-isi="' + s[1] + '">' + esc(s[0]) + '</option>'; }).join('');
          var info = function () { var s = sat.filter(function (x) { return x[0] === sel.value; })[0] || sat[0]; b.el.querySelector('[data-info]').innerHTML = esc(p.kode) + ' · 1 ' + esc(s[0]) + ' = ' + Fmt.angka(s[1]) + ' ' + esc(p.dasar) + ' · HPP terakhir ' + Fmt.rp((p.hpp || 0) * s[1]) + '/' + esc(s[0]) + ' · stok ' + esc(Barang.rincian(p, p.stok)); };
          sel.onchange = function () {
            info(); var s = sat.filter(function (x) { return x[0] === sel.value; })[0];
            if (s && b.isiSat && +hEl.value > 0) hEl.value = Math.round(+hEl.value / b.isiSat * s[1] * 100) / 100;   // ganti satuan → harga ikut dikonversi
            else if (s && p.hpp) hEl.value = Math.round(p.hpp * s[1]);
            b.isiSat = s ? s[1] : 0; sel.classList.remove('ragu'); ringkas();
          };
          b.isiSat = 0;
          if (isi && isi.satuan && sat.some(function (x) { return x[0] === isi.satuan; })) { sel.value = isi.satuan; info(); b.isiSat = (sat.filter(function (x) { return x[0] === isi.satuan; })[0] || [])[1] || 0; }
          else sel.onchange();
          if (isi) infoFaktur(b); else b.el.querySelector('[data-f=no_batch]').focus();
          if (isi) tandaiRagu(b);
          ringkas();
        }
        function isiNilai(b, x) {
          b.el.querySelector('[data-f=no_batch]').value = x.no_batch || '';
          b.el.querySelector('[data-f=ed]').value = x.ed || '';
          b.el.querySelector('[data-f=qty]').value = x.qty || '';
          b.el.querySelector('[data-f=harga_beli]').value = x.harga || '';
        }
        function tambah(p, x) {
          var i = baris.length; wadah.insertAdjacentHTML('beforeend', htmlBaris(i));
          var b = { el: wadah.lastElementChild, p: null, isi: x || null }; baris.push(b);
          Barang.pilihProduk(b.el.querySelector('[data-cari]'), function (pr) {
            if (!b.isi) return pasangProduk(b, pr);
            if (pr.id !== b.isi.produk_id) b.isi = Object.assign({}, b.isi, { cocok: 'manual' });
            pasangProduk(b, pr, pr.id === b.isi.produk_id && b.isi.satuan ? b.isi : Object.assign(b.isi, tebakSatuan(pr, b.isi.satuan_faktur)));   // harga dari faktur dipertahankan
          });
          b.el.querySelector('[data-hapus]').onclick = function () { b.el.remove(); b.p = null; b.hapus = true; ringkas(); };
          b.el.addEventListener('input', function (e) { if (e.target.classList) e.target.classList.remove('ragu'); });
          if (x) {
            isiNilai(b, x);
            if (p) pasangProduk(b, p, x); else { b.el.querySelector('[data-cari]').placeholder = 'Cari produk untuk "' + x.nama_faktur + '"…'; infoFaktur(b); tandaiRagu(b); }
          } else if (p) pasangProduk(b, p); else b.el.querySelector('[data-cari]').focus();
          return b;
        }
        lp.querySelector('#tambahBaris').onclick = function () { tambah(); };
        wadah.addEventListener('input', ringkas);
        // saran produk & produk baru untuk baris yang belum cocok
        wadah.addEventListener('click', function (e) {
          var el = e.target.closest('.baris-masuk'); if (!el) return;
          var b = baris.filter(function (x) { return x.el === el; })[0]; if (!b) return;
          var k = e.target.closest('[data-kand]');
          if (k) { var pr = Katalog.produk(k.dataset.kand); if (pr) { b.isi = Object.assign({}, b.isi, { cocok: 'manual' }, tebakSatuan(pr, b.isi.satuan_faktur)); pasangProduk(b, pr, b.isi); } }
          if (e.target.closest('[data-produk-baru]')) {
            B.formProduk(null, { awal: produkDariFaktur(b.isi), setelah: function (d) {
              var pr = Katalog.produk(d.id); if (!pr) return;
              b.isi = Object.assign({}, b.isi, { cocok: 'baru', produk_id: pr.id }, tebakSatuan(pr, b.isi.satuan_faktur));
              pasangProduk(b, pr, b.isi);
            } });
          }
        });
        lp.addEventListener('click', function (e) { var t = e.target.closest('[data-lihat]'); if (t && window.FotoFaktur) FotoFaktur.lihat(fotoL, +t.dataset.lihat); });
        // isi awal
        if (H) {
          if (H.supplier_id && sup.some(function (s) { return s.id === H.supplier_id; })) selSup.value = H.supplier_id;
          else if (H.supplier) lp.querySelector('#supBaru').innerHTML = '<div class="bm-belum" style="margin-top:6px">' + ik('circle-alert', 's') + '<span>PBF di faktur: <b>' + esc(H.supplier) + '</b> belum terdaftar.</span><button type="button" class="btn kecil" id="daftarSup">' + ik('plus', 's') + 'Daftarkan</button></div>';
          lp.querySelector('#fkNo').value = H.no_faktur || '';
          if (H.tanggal) lp.querySelector('#fkTgl').value = H.tanggal;
          jtOtomatis();
          if (H.jatuh_tempo) lp.querySelector('#fkJt').value = H.jatuh_tempo;
          lp.querySelector('#fkDisk').value = H.diskon || 0;
          lp.querySelector('#fkPpn').value = H.ppn_persen;
          (H.ragu || []).forEach(function (k) { var id = { tanggal: 'fkTgl', jatuh_tempo: 'fkJt', ppn: 'fkPpn', no_faktur: 'fkNo', diskon_faktur: 'fkDisk' }[k]; if (id) lp.querySelector('#' + id).classList.add('ragu'); });
          if (!H.no_faktur) lp.querySelector('#fkNo').classList.add('ragu');
          H.barang.forEach(function (x) { tambah(x.produk_id ? Katalog.produk(x.produk_id) : null, x); });
          var ds = lp.querySelector('#daftarSup');
          if (ds) ds.onclick = function () {
            var tempo = H.tanggal && H.jatuh_tempo ? Math.max(0, Math.round((new Date(H.jatuh_tempo) - new Date(H.tanggal)) / 864e5)) : 30;
            Form.sibuk(ds, true, 'Menyimpan…');
            T('supplier.simpan', { nama: judulKata(H.supplier), npwp: H.npwp, tempo: tempo, catatan: 'Ditambahkan dari foto faktur ' + (H.no_faktur || '') }).then(function (r) {
              var nm = judulKata(H.supplier); sup.push({ id: r.id, nama: nm, tempo: tempo }); if (Katalog.m && Katalog.m.supplier) Katalog.m.supplier.push({ id: r.id, nama: nm, tempo: tempo });
              selSup.insertAdjacentHTML('beforeend', '<option value="' + esc(r.id) + '" data-tempo="' + tempo + '">' + esc(nm) + '</option>'); selSup.value = r.id;
              lp.querySelector('#supBaru').innerHTML = ''; if (!H.jatuh_tempo) jtOtomatis(); Toast.sukses('Supplier ' + nm + ' ditambahkan.');
            }).catch(function (er) { Form.sibuk(ds, false); Toast.galat(er.message); });
          };
        } else if (opsi.dariSP && opsi.dariSP.barang.length) {                // Tahap 6: barang datang dari Surat Pesanan
          opsi.dariSP.barang.forEach(function (x) {
            var pr = Katalog.produk(x.produk_id); if (!pr) return;
            var b = tambah(pr), sl = b.el.querySelector('[data-f=satuan]');
            if ([].some.call(sl.options, function (o) { return o.value === x.satuan; })) { sl.value = x.satuan; sl.onchange(); }
            b.el.querySelector('[data-f=qty]').value = x.jumlah;
          });
          var bannerSP = document.createElement('div'); bannerSP.className = 'peringatan info'; bannerSP.style.marginBottom = '12px';
          bannerSP.innerHTML = ik('file-signature', 's') + '<div><b>Barang dari SP ' + esc(opsi.dariSP.nomor || '') + '</b><small>Jumlah diisi dari SP. Sesuaikan dengan barang yang benar-benar datang, lalu lengkapi batch, ED, harga beli, dan nomor faktur.</small></div>';
          lp.querySelector('#fMasuk').insertBefore(bannerSP, lp.querySelector('#fMasuk').firstChild);
        } else if (ulang) {                                                  // v1.15.0: kiriman yang ditolak server dibuka lagi lengkap dengan isiannya
          var U = ulang.payload, isiU = function (s, v) { var e = lp.querySelector(s); if (e && v != null) e.value = v; };
          isiU('[name=supplier_id]', U.supplier_id); isiU('[name=catatan]', U.catatan); if (U.lokasi) { inL.value = U.lokasi; aturL(); }
          if (U.faktur) { isiU('#fkNo', U.faktur.no_faktur); isiU('#fkTgl', U.faktur.tanggal); isiU('#fkJt', U.faktur.jatuh_tempo); isiU('#fkDisk', U.faktur.diskon); isiU('#fkPpn', U.faktur.ppn_persen); isiU('#fkBayar', U.faktur.metode || ''); }
          (U.item || []).forEach(function (x) {
            var pr = Katalog.produk(x.produk_id); if (!pr) return; var b = tambah(pr), sl = b.el.querySelector('[data-f=satuan]');
            if ([].some.call(sl.options, function (o) { return o.value === x.satuan; })) { sl.value = x.satuan; sl.onchange(); }
            ['no_batch', 'ed', 'qty', 'harga_beli', 'd1', 'd2', 'd3'].forEach(function (k) { if (x[k] != null) b.el.querySelector('[data-f=' + k + ']').value = x[k]; });
          });
          lp.querySelector('#galatMasuk').textContent = 'Ditolak server: ' + ulang.pesan; lp.querySelector('#galatMasuk').hidden = false;
        } else tambah(pidAwal ? Katalog.produk(pidAwal) : null);
        ringkas();
        lp.querySelector('#btnMasuk').onclick = function () {
          var f = Form.nilai(lp.querySelector('#fMasuk')), btn = this, g = lp.querySelector('#galatMasuk');
          var belum = baris.filter(function (b) { return !b.hapus && !b.p && (b.isi || b.el.querySelector('[data-cari]').value); });
          if (belum.length) {
            g.textContent = belum.map(function (b) { return 'Baris ' + (baris.indexOf(b) + 1) + (b.isi ? ' ("' + b.isi.nama_faktur + '")' : '') + ': pilih produknya, buat produk baru, atau hapus barisnya.'; }).join('\n');
            g.hidden = false; belum[0].el.scrollIntoView({ block: 'center' }); return;
          }
          f.item = baris.filter(function (b) { return !b.hapus && b.p; }).map(function (b) {
            var o = { produk_id: b.p.id }; ['no_batch', 'ed', 'qty', 'satuan', 'harga_beli', 'd1', 'd2', 'd3'].forEach(function (k) { o[k] = b.el.querySelector('[data-f=' + k + ']').value; }); return o;
          });
          if (cbF.checked) {
            if (!f.supplier_id) { g.textContent = 'Pilih supplier (PBF) pengirim faktur.'; g.hidden = false; return; }
            if (!lp.querySelector('#fkNo').value.trim()) { g.textContent = 'Isi nomor faktur.'; g.hidden = false; lp.querySelector('#fkNo').focus(); return; }
            var by = lp.querySelector('#fkBayar').value;
            f.faktur = { no_faktur: lp.querySelector('#fkNo').value.trim(), tanggal: lp.querySelector('#fkTgl').value, jatuh_tempo: lp.querySelector('#fkJt').value,
              diskon: lp.querySelector('#fkDisk').value, ppn_persen: lp.querySelector('#fkPpn').value, lunas: !!by, metode: by };
            if (H && H.foto) f.faktur.foto = H.foto; else if (ulang && ulang.payload.faktur && ulang.payload.faktur.foto) f.faktur.foto = ulang.payload.faktur.foto;
            var noF = f.faktur.no_faktur.toUpperCase(), kembar = B.fakturAda(f.supplier_id, noF, ulang && ulang.id);
            if (kembar || f.faktur.tanggal > Fmt.hariIni() || (f.faktur.jatuh_tempo && f.faktur.jatuh_tempo < f.faktur.tanggal)) { g.textContent = kembar ? 'Faktur ' + noF + ' dari supplier ini sudah pernah dicatat.' : f.faktur.tanggal > Fmt.hariIni() ? 'Tanggal faktur tidak boleh setelah hari ini.' : 'Jatuh tempo tidak boleh sebelum tanggal faktur.'; g.hidden = false; g.scrollIntoView({ block: 'nearest' }); return; }
          }
          if (opsi.dariSP) f.sp_id = opsi.dariSP.id; else if (ulang && ulang.payload.sp_id) f.sp_id = ulang.payload.sp_id;
          if (H) f.alias = baris.filter(function (b) { return !b.hapus && b.p && b.isi && b.isi.nama_faktur; }).map(function (b) { return { nama: b.isi.nama_faktur, produk_id: b.p.id, satuan: b.el.querySelector('[data-f=satuan]').value }; });
          g.hidden = true; Form.sibuk(btn, true);
          // ketentuan server diperiksa di sini juga, supaya kiriman offline tidak ditolak belakangan
          var hr = Fmt.hariIni(), salah = f.item.map(function (x) { var pr = Katalog.produk(x.produk_id), n = pr ? pr.nama : ''; return !(+x.qty > 0) ? n + ': isi jumlah.' : x.ed && x.ed <= hr ? n + ': ED sudah lewat, barang tidak boleh diterima.' : !x.ed && ['Alkes', 'Lainnya'].indexOf(pr && pr.gol) < 0 ? n + ': isi tanggal kedaluwarsa.' : x.ed && !x.no_batch.trim() ? n + ': isi nomor batch.' : ''; }).filter(Boolean);
          if (f.item.length > 200) salah.push('Maksimal 200 barang sekali simpan. Bagi menjadi beberapa kali.');
          if (!f.item.length || salah.length) { Form.sibuk(btn, false); g.textContent = salah.join('\n') || 'Tambahkan minimal satu barang.'; g.hidden = false; return; }
          // v1.15.0: SEMUA stok masuk (juga faktur, Surat Pesanan, dan hasil foto) langsung tertutup dan dikirim di latar. Bila server menolak, isiannya bisa dibuka lagi.
          var latar = navigator.onLine !== false && Antrean.bisaAntre('stok.masuk'); if (latar) m.tutup();
          if (ulang) Antrean.buang(ulang.id);
          Antrean.kirim('stok.masuk', f, { sesudah: B.sesudah(), label: (f.faktur ? 'Faktur ' + f.faktur.no_faktur.toUpperCase() : 'Stok masuk') + ' · ' + f.item.length + ' barang', latar: latar, pesanOk: function (d) { return 'Stok masuk tersimpan (' + d.referensi + ', ' + d.baris + ' barang)' + (d.faktur_id ? ' · faktur ' + Fmt.rp(d.faktur_total) + ' tercatat' : '') + (d.sp_diterima ? ' · SP ditandai diterima' : '') + '.'; } }).then(function (res) {
            if (res.latar) return;                                        // halaman menyegarkan diri begitu server menjawab
            if (res.antre) { m.tutup(); Toast.sukses('Stok masuk disimpan di perangkat. Terkirim otomatis saat online.'); if (opsi.setelah) opsi.setelah({}); return; }
            Katalog.terimaSesudah(res); m.tutup();
            Toast.sukses('Stok masuk tersimpan (' + res.data.referensi + ', ' + res.data.baris + ' barang)' + (res.data.faktur_id ? ' · faktur ' + Fmt.rp(res.data.faktur_total) + ' tercatat' : '') + (res.data.sp_diterima ? ' · SP ditandai diterima' : '') + '.');
            if (opsi.setelah) opsi.setelah(res.data);
          }).catch(function (er) { Form.sibuk(btn, false); g.textContent = (er.fields && (er.fields.item || er.fields.no_faktur || er.fields.tanggal_faktur || er.fields.jatuh_tempo)) || er.message; g.hidden = false; g.scrollIntoView({ block: 'nearest' }); });
        };
      }
    });
  };
  /* ---- bantu: produk baru dari baris faktur ---- */
  function judulKata(s) {
    return String(s || '').toLowerCase().replace(/\b(pt|cv|tbk|ud|pbf)\b/g, function (x) { return x.toUpperCase(); })
      .replace(/(^|[\s(\/-])([a-z])/g, function (m, a, c) { return a + c.toUpperCase(); }).replace(/\s+/g, ' ').trim();
  }
  function tebakSatuan(pr, satFaktur) {   // → { satuan, satuan_cocok }
    var k = String(satFaktur || '').toLowerCase().replace(/[^a-z]/g, ''), peta = { bx: 'box', dus: 'box', ds: 'box', dos: 'box', btl: 'botol', fls: 'botol', str: 'strip', strp: 'strip', tb: 'tube', tab: 'tablet', kaps: 'kapsul', caps: 'kapsul', cap: 'kapsul', pcs: 'unit', pc: 'unit', sct: 'sachet', sch: 'sachet', lbr: 'lembar' };
    k = peta[k] || k;
    var s = pr.satuan.filter(function (x) { return x[0].toLowerCase() === k; })[0];
    return { satuan: s ? s[0] : Barang.satuanTurun(pr)[0][0], satuan_cocok: !!s || pr.satuan.length === 1 };
  }
  function produkDariFaktur(x) {
    var t = String(x.nama_faktur || '').toUpperCase(), kem = t.match(/(\d+)\s*[X×]\s*(\d+)/), at = t.match(/@\s*(\d+)/);
    var dasar = /\b(CAPS?|KAPS?|KAPSUL|CAPSULE)\b/.test(t) ? 'Kapsul' : /\b(TAB|TABLET|KAPLET|TBL)\b/.test(t) ? 'Tablet' : /\b(SYR|SIRUP|SYRUP|BTL|BOTOL|SUSP)\b/.test(t) ? 'Botol' :
      /\b(TUBE|SALEP|KRIM|CREAM|GEL)\b/.test(t) ? 'Tube' : /\b(SACHET|SCT)\b/.test(t) ? 'Sachet' : judulKata(x.satuan_faktur || 'Unit');
    var nama = t.replace(/(\d+)\s*[X×]\s*(\d+)('?S)?/g, ' ').replace(/@\s*\d+/g, ' ').replace(/\b(CAPS?|KAPS?|KAPSUL|CAPSULE|TAB|TABLET|TBL|SYR|BTL|SACHET|SCT)\b/g, ' ')
      .replace(/(\d)\s*(MG|ML|MCG|G|GR|IU)\b/g, function (m, a, u) { return a + ' ' + u.toLowerCase(); }).replace(/\s+/g, ' ').trim();
    nama = nama.split(' ').map(function (w) { return /^(mg|ml|mcg|g|gr|iu)$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase(); }).join(' ');
    var sat = [[dasar, 1, 0, '']], sf = judulKata(x.satuan_faktur || '');
    if (kem) { var a = +kem[1], b = +kem[2]; if (b > 1) sat.push(['Strip', b, 0, '']); if (a > 1 && sf && sf !== 'Strip') sat.push([sf, a * b, 0, '']); }
    else if (at && sf && sf !== dasar) sat.push([sf, +at[1], 0, '']);
    else if (sf && sf !== dasar) sat.push([sf, 10, 0, '']);
    var kz = Kandungan.baca({ nama: nama, zat: '', satuan: sat }, '');                                                       // v1.16.0: hanya bila namanya memang menyebut zat aktif; nama merek tidak dianggap kandungan
    return { nama: nama, zat: kz ? kz.teks : '', satuan: sat.slice(0, 4) };
  }
  B.produkDariFaktur = produkDariFaktur;   // diuji di uji browser

  /* ---------- Detail produk ---------- */
  /* v1.22.0: satu isi detail untuk jendela (HP/tablet) dan panel kanan Inventori (laptop). Hanya untuk DIBACA; mengubah lewat tombol "Ubah produk". */
  B.hppTampil = function () { try { return localStorage.getItem('alamin_hpp') === '1'; } catch (e) { return false; } };
  B.gantiHpp = function () {
    var t = !B.hppTampil(); try { localStorage.setItem('alamin_hpp', t ? '1' : '0'); } catch (e) { }
    $$('.tbl-harga').forEach(function (x) { x.classList.toggle('hpp-buka', t); }); $$('[data-hpp]').forEach(function (x) { x.innerHTML = 'HPP' + ik(t ? 'eye-off' : 'eye', 's'); x.title = t ? 'Tutup HPP' : 'Lihat HPP'; });
  };
  B.tabelHarga = function (p, lihatHpp) {
    var D = Katalog.hargaDaftar(), buka = B.hppTampil();
    return '<div class="tbl-harga-w"><table class="tbl-harga' + (buka ? ' hpp-buka' : '') + '"><thead><tr><th>Satuan</th><th class="num isi">Isi</th>' + (lihatHpp ? '<th class="num th-hpp"><button type="button" data-hpp title="' + (buka ? 'Tutup HPP' : 'Lihat HPP') + '">HPP' + ik(buka ? 'eye-off' : 'eye', 's') + '</button></th>' : '') + D.map(function (h) { return '<th class="num"><small>Harga ' + h.no + '</small>' + esc(h.nama) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      p.satuan.map(function (s, i) {
        var bw = i ? p.satuan[i - 1] : null, pas = bw && s[1] % bw[1] === 0, hp = (p.hpp || 0) * s[1];
        return '<tr><th scope="row">' + esc(s[0]) + (i ? '<small>isi ' + Fmt.angka(s[1]) + '</small>' : '') + '</th><td class="num isi">' + (i ? Fmt.angka(pas ? s[1] / bw[1] : s[1]) + ' ' + esc(pas ? bw[0] : p.dasar) + (pas && i > 1 ? '<small>= ' + Fmt.angka(s[1]) + ' ' + esc(p.dasar) + '</small>' : '') : '1') + '</td>' +
          (lihatHpp ? '<td class="num td-hpp"><span class="h-tutup">•••••</span><span class="h-buka">' + (hp > 0 ? Fmt.rp(hp) : 'belum ada') + '</span></td>' : '') +
          D.map(function (h) { var x = h.no === 1 ? s[2] : +(s[5] || {})['H' + h.no] || 0, m = lihatHpp && hp > 0 && x > 0 ? (x - hp) / x * 100 : null; return '<td class="num">' + (x > 0 ? '<b>' + Fmt.rp(x) + '</b>' + (m != null ? '<small class="h-buka' + (m < 0 ? ' rugi' : '') + '">' + Fmt.angka(m, 0) + '%</small>' : '') : '<span class="redup">' + (h.no === 1 ? 'Belum ada' : '–') + '</span>') + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  };
  B.tabelBatch = function (p) {
    var bs = Katalog.batch(p.id), gd = bs.some(function (b) { return b.lok === 'gudang'; }); if (!bs.length) return '<p class="dp-kosong">Belum ada batch.</p>';
    return '<table class="tbl-batch"><thead><tr><th>No. batch</th><th>Kedaluwarsa (ED)</th><th class="num">Sisa</th></tr></thead><tbody>' + bs.map(function (b) {
      var lv = B.levelED(b.ed), dekat = b.ed && lv.level !== 'aman';
      return '<tr class="' + lv.kelas + '"' + (b.masuk ? ' title="Masuk ' + Fmt.tgl(b.masuk) + '"' : '') + '><td><b>' + esc(b.no) + '</b></td><td><b>' + (b.ed ? Fmt.tgl(b.ed) : 'Tanpa ED') + '</b>' + (dekat ? '<small>' + (lv.hari < 0 ? 'Lewat ' + Fmt.angka(-lv.hari) + ' hari, tidak dijual' : Fmt.angka(lv.hari) + ' hari lagi') + '</small>' : '') + '</td><td class="num"><b>' + esc(B.rincian(p, b.sisa)) + '</b>' + (gd ? B.chipLokasi(b.lok) : '') + '</td></tr>';
    }).join('') + '</tbody></table>';
  };
  /* v1.22.1: susunan Master Stok aplikasi lama → identitas, tabel harga, stok, batch & ED, sumber. Satu warna tekanan saja: merah bila ada yang harus diperhatikan. */
  B.isiDetail = function (p, panel) {
    var bStok = Sesi.bisa('stok') || Sesi.bisa('pembelian'), bProduk = Sesi.bisa('produk'), owner = p.hpp !== undefined && (bStok || bProduk), k = Katalog.K[p.kat] || {}, kunci = B.stokTerkunci(p), jual = B.stokJual(p), L = B.stokLokasi(p);
    var info = function (l, v) { return '<div><dt>' + l + '</dt><dd>' + v + '</dd></div>'; }, akhir = Katalog.batch(p.id).reduce(function (a, b) { return b.masuk && b.masuk > a ? b.masuk : a; }, ''), banyak = p.satuan.filter(function (s) { return (s[4] || []).length; });
    var ganti = Kandungan.lihat(p) ? Kandungan.bagian(p, jual > 0 ? { ringkas: true } : {}) : '', adaPbf = owner && (Katalog.m || {}).supplier;
    return '<div class="dp-kepala"><div class="dp-foto">' + B.foto(p, 'foto-besar') + '</div><div class="dp-teks">' + (panel ? '<h2>' + esc(p.nama) + '</h2>' : '') + '<dl class="dp-info">' + info('Kode', esc(p.kode)) + info('No. rak', '<b>' + esc(p.rak || '–') + '</b>') + info('Kategori', esc(k.nama || '–')) +
      info('Golongan', B.lambangGol(p.gol) + esc(p.gol) + (p.resep ? ', wajib resep' : '')) + (p.barcode ? info('Barcode', esc(p.barcode)) : '') + (p.zat ? info('Kandungan', esc(p.zat)) : '') + (p.aktif ? '' : info('Status', '<b class="t-merah">Nonaktif</b>')) + '</dl></div></div>' +
      B.tabelHarga(p, owner) + (Katalog.hargaDaftar().length > 1 && p.satuan.some(function (s) { return s[2] > 0 && [2, 3, 4].some(function (n) { return !(+(s[5] || {})['H' + n] > 0); }); }) ? '<p class="dp-catatan">Yang bertanda – memakai Harga 1.</p>' : '') +
      (banyak.length ? '<p class="dp-catatan">Beli banyak: ' + banyak.map(function (s) { return s[4].map(function (j) { return '≥' + j[0] + ' ' + esc(s[0]) + ' ' + Fmt.rp(j[1]); }).join(', '); }).join(', ') + '</p>' : '') +
      '<dl class="dp-stok"><div class="' + (jual <= 0 ? 't-merah' : '') + '"><dt>Stok saat ini</dt><dd>' + Fmt.angka(jual) + ' <small>' + esc(p.dasar) + '</small></dd></div>' + (p.satuan.length > 1 && jual > 0 ? '<div><dt>Terjemahan</dt><dd>' + esc(B.rincian(p, jual)) + '</dd></div>' : '') +
      (L.gudang ? '<div><dt>Etalase</dt><dd>' + Fmt.angka(L.etalaseJual) + '</dd></div><div><dt>Gudang</dt><dd>' + Fmt.angka(L.gudangJual) + '</dd></div>' : '') + '<div><dt>Minimum</dt><dd>' + Fmt.angka(p.min) + '</dd></div></dl>' +
      (kunci ? '<p class="dp-catatan t-merah">' + esc(B.rincian(p, kunci)) + ' sudah kedaluwarsa, tidak bisa dijual.</p>' : '') + B.tabelBatch(p) +
      (adaPbf || akhir ? '<dl class="dp-info dp-bawah">' + (adaPbf ? '<div class="dp-pbf"><dt>Sumber PBF</dt><dd>' + esc(Katalog.pbf(p).nama || '–') + (Antrean.bisaAntre('produk.pbf') || navigator.onLine !== false ? ' <button type="button" class="ks-tautan" data-a="pbf">' + (Katalog.pbf(p).nama ? 'Ganti' : 'Isi') + '</button>' : '') + '</dd></div>' : '') + (akhir ? info('Beli akhir', Fmt.tgl(akhir)) : '') + '</dl>' : '') +
      (ganti ? panel ? '<details class="dp-ganti"><summary>Obat pengganti (kandungan sama)</summary>' + ganti + '</details>' : '<div class="pemisah"></div>' + ganti : '');
  };
  B.kakiDetail = function (p) {
    var bS = Sesi.bisa('stok'), bM = bS || Sesi.bisa('pembelian'), bP = Sesi.bisa('produk');
    if (!bM && !bP) return Sesi.hpLihat() ? '<button class="btn" data-tutup>Tutup</button>' : '<button class="btn" data-tutup>Tutup</button><button class="btn garis-p" data-a="lapor">' + ik('message-circle', 's') + 'Laporkan ke Owner</button>';
    return (bS ? '<button class="btn" data-a="kartu">' + ik('scroll-text', 's') + 'Kartu stok</button><button class="btn" data-a="koreksi">' + ik('sliders-horizontal', 's') + 'Koreksi</button>' : '') + (bM ? '<button class="btn' + (bP ? '' : ' utama') + '" data-a="masuk">' + ik('package', 's') + 'Input stok</button>' : '') + (bP ? '<button class="btn utama" data-a="ubah">' + ik('pencil', 's') + 'Ubah produk</button>' : '');
  };
  B.aksiDetail = function (x, p) {
    if (x === 'ubah') B.formProduk(p); else if (x === 'masuk') B.formInputStok(p.id); else if (x === 'koreksi') B.koreksi(p.id); else if (x === 'pbf') B.pilihPbf(p.id);
    else if (x === 'kartu') Router.ke('#/inventori/kartu?p=' + encodeURIComponent(p.id)); else if (x === 'lapor') B.formLapor(p);
  };
  B.detail = function (pid) {
    var p = Katalog.produk(pid); if (!p) return;
    Modal.buka({
      judul: p.nama, lebar: true, isi: '<div class="detail-produk">' + B.isiDetail(p) + '</div>', kaki: B.kakiDetail(p),
      saatBuka: function (lp, m) {
        lp.addEventListener('click', function (e) {
          if (e.target.closest('[data-hpp]')) return B.gantiHpp();
          var a = e.target.closest('[data-a]'); if (!a) return; m.tutup(); setTimeout(function () { B.aksiDetail(a.dataset.a, p); }, 240);
        });
      }
    });
  };

  /* ---------- Sumber PBF satu produk (v1.13.0) ---------- */
  B.pilihPbf = function (pid) {
    var p = Katalog.produk(pid), sup = (Katalog.m && Katalog.m.supplier) || []; if (!p || !B.online('produk.pbf')) return;
    var kini = Katalog.pbf(p), bisaBaru = Sesi.bisa('pembelian'), awal = kini.id || (sup.some(function (x) { return x.id === HST.pbfAkhir; }) ? HST.pbfAkhir : ''), lama = kini.id && !sup.some(function (x) { return x.id === kini.id; });
    Modal.buka({
      judul: 'Sumber PBF', isi: '<p style="margin-bottom:12px"><b>' + esc(p.nama) + '</b><br><span class="redup kecil">Dari PBF mana barang ini biasa dibeli?</span></p>' +
        '<div class="medan"><label for="pbfPilih">PBF</label><select class="input" id="pbfPilih"><option value="">' + (kini.id ? 'Kosongkan' : 'Pilih PBF…') + '</option>' + (lama ? '<option value="' + esc(kini.id) + '">' + esc(kini.nama) + ' (nonaktif)</option>' : '') +
        sup.slice().sort(function (a, b) { return a.nama.localeCompare(b.nama); }).map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nama) + '</option>'; }).join('') + (bisaBaru ? '<option value="+">+ Tambah PBF baru…</option>' : '') + '</select></div>' +
        '<div class="medan" id="pbfBaru" hidden><label for="pbfNama">Nama PBF baru</label><input class="input" id="pbfNama" maxlength="100" placeholder="mis. PT Anugrah Argon Medica"><div class="bantu">Alamat dan nomor teleponnya bisa dilengkapi di menu Supplier.</div></div>' +
        '<p class="mini redup">Terisi otomatis setiap kali barang ini masuk dengan supplier.</p>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="pbfSimpan">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        var s = lp.querySelector('#pbfPilih'), nb = lp.querySelector('#pbfNama'), btn = lp.querySelector('#pbfSimpan');
        s.value = !sup.length && !lama && bisaBaru ? '+' : awal;
        function atur() { var b = s.value === '+'; lp.querySelector('#pbfBaru').hidden = !b; btn.disabled = b ? !nb.value.trim() : s.value === kini.id; }
        s.onchange = function () { atur(); if (s.value === '+') nb.focus(); }; nb.oninput = atur; nb.onkeydown = function (e) { if (e.key === 'Enter' && !btn.disabled) btn.click(); }; atur();
        btn.onclick = function () {
          Form.sibuk(btn, true);
          Antrean.tulis('produk.pbf', s.value === '+' ? { produk_id: p.id, nama_baru: nb.value.trim() } : { produk_id: p.id, supplier_id: s.value }, { sesudah: B.sesudah(), lengkap: true, modal: m, label: 'Sumber PBF ' + p.nama }).then(function (res) {
            if (res.data.supplier_id) HST.pbfAkhir = res.data.supplier_id; Katalog.terimaSesudah(res); m.tutup(); Toast.sukses(res.data.nama ? 'Sumber PBF ' + p.nama + ': ' + res.data.nama + '.' : 'Sumber PBF dikosongkan.');
          }).catch(function (er) { Form.sibuk(btn, false); Toast.galat(/Aksi tidak dikenal/.test(er.message) ? 'Server belum diperbarui ke V.0.12. Ikuti langkah A di Panduan Pembaruan (sampai Deploy → Versi baru), lalu coba lagi.' : er.message); });
        };
      }
    });
  };

  B.idBaru = function () { return 'c-' + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); };
  B.pesanVersi = function (er) { return /Aksi tidak dikenal/.test(er.message) ? 'Server belum diperbarui ke V.0.12. Ikuti langkah A di Panduan Pembaruan (sampai Deploy → Versi baru), lalu coba lagi.' : er.message; };
  /* ---------- Koreksi stok (v1.12.0): jendelanya dimuat saat dibutuhkan ---------- */
  B.koreksi = function (pid, ulang) { return Skrip.muat('js/hal/koreksi.js').then(function () { KoreksiStok.buka(pid, ulang); }).catch(function (er) { Toast.galat(er.message); }); };

  /* ---------- Laporan stok dari kasir (antrean offline) ---------- */
  B.formLapor = function (p) {
    var JENIS = [['habis', 'Stok di rak habis'], ['selisih', 'Jumlah berbeda dengan sistem'], ['rusak', 'Kemasan rusak'], ['kedaluwarsa', 'Ditemukan kedaluwarsa'], ['lainnya', 'Lainnya']];
    Modal.buka({
      judul: 'Laporkan ke Owner',
      isi: '<form id="fLapor"><div class="daftar-i" style="padding-top:0">' + B.foto(p) + '<div class="tengah"><b>' + esc(p.nama) + '</b><small>Rak ' + esc(p.rak || '—') + ' · sistem ' + esc(B.rincian(p, p.stok)) + '</small></div></div>' +
        '<div class="medan"><label>Apa yang terjadi?</label><div class="pilih-jenis">' + JENIS.map(function (j, i) { return '<label><input type="radio" name="jenis" value="' + j[0] + '"' + (i ? '' : ' checked') + '><span>' + j[1] + '</span></label>'; }).join('') + '</div></div>' +
        '<div class="medan"><label>Keterangan (opsional)</label><textarea class="input" name="catatan" maxlength="300" placeholder="mis. Tinggal 1 strip di rak, pembeli menanyakan"></textarea></div>' +
        '<p class="mini redup">' + ik('cloud-off', 's') + ' Tetap bisa dikirim saat offline — laporan disimpan di perangkat lalu terkirim otomatis saat online.</p></form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="btnLapor">' + ik('check', 's') + 'Kirim laporan</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#btnLapor').onclick = function () {
          var v = Form.nilai(lp.querySelector('#fLapor')), jenis = (lp.querySelector('[name=jenis]:checked') || {}).value;
          var w = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
          Antrean.tambah('stok.lapor', { produk_id: p.id, jenis: jenis, catatan: v.catatan, waktu: w }, 'Laporan stok · ' + p.nama).then(function () {
            m.tutup(); Toast.sukses(navigator.onLine === false ? 'Laporan disimpan di perangkat. Terkirim otomatis saat online.' : 'Laporan dikirim ke Owner.');
          });
        };
      }
    });
  };
  return B;
})();
