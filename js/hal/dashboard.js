/* =====================================================================
 * ALAMIN POS — Halaman Dashboard Owner (mengikuti referensi dashboard_owner)
 * Semua angka berasal dari data (Rekap_Harian/Rekap_Produk), bukan hiasan.
 * ===================================================================== */
(function () {
  var PRESET = [
    ['hari', 'Hari ini'], ['kemarin', 'Kemarin'], ['7hari', '7 hari terakhir'], ['bulan', 'Bulan ini'],
    ['bulanLalu', 'Bulan lalu'], ['3bulan', '3 bulan terakhir'], ['tahun', 'Tahun ini']
  ];
  function rentangPreset(id) {
    var h = Fmt.hariIni(), b = h.slice(0, 8) + '01';
    switch (id) {
      case 'hari': return [h, h];
      case 'kemarin': var k = Fmt.tambahHari(h, -1); return [k, k];
      case '7hari': return [Fmt.tambahHari(h, -6), h];
      case 'bulanLalu': var akhir = Fmt.tambahHari(b, -1); return [akhir.slice(0, 8) + '01', akhir];
      case '3bulan': return [Fmt.tambahHari(h, -89), h];
      case 'tahun': return [h.slice(0, 4) + '-01-01', h];
      default: return [b, h];
    }
  }
  function st() { if (!HST.dashboard) { var r = rentangPreset('bulan'); HST.dashboard = { preset: 'bulan', dari: r[0], sampai: r[1] }; } return HST.dashboard; }
  function labelRentang(s) {
    var p = PRESET.filter(function (x) { return x[0] === s.preset; })[0];
    var d = s.dari, z = s.sampai, teks = d === z ? Fmt.tgl(d) : d.slice(0, 7) === z.slice(0, 7) ? (+d.slice(8)) + ' – ' + Fmt.tgl(z) :         // ringkas agar muat di HP: "1 – 25 Des 2026"
      d.slice(0, 4) === z.slice(0, 4) ? labelHari(d) + ' – ' + Fmt.tgl(z) : Fmt.tgl(d) + ' – ' + Fmt.tgl(z);
    return (p ? p[1] + ' · ' : '') + teks;
  }
  /* v1.19.0: nama periode untuk kepala di HP: "Bulan ini", "Des 2026", atau tanggalnya */
  function labelPendek(s) {
    var p = PRESET.filter(function (x) { return x[0] === s.preset; })[0]; if (p) return p[1];
    if (s.dari.slice(8) === '01' && s.dari.slice(0, 7) === s.sampai.slice(0, 7) && Fmt.tambahHari(s.sampai, 1).slice(8) === '01') return Fmt.tgl(s.dari).replace(/^\d+ /, '');
    return labelRentang(s);
  }
  /* v1.19.0: di HP tanggal berupa ikon; panah ‹ › dan pilihan periode ada di jendela ini. Angka dimuat sekali saat jendela ditutup. */
  function jendelaPeriode(info) {
    var awal = JSON.stringify(st());
    Modal.buka({
      judul: 'Pilih periode', isi: '<div id="drIsi"></div><p class="mini redup" style="margin-top:14px;text-align:center">' + info + '</p>',
      kaki: '<button class="btn utama" data-tutup>' + ik('check', 's') + 'Tampilkan</button>',
      saatBuka: function (lp, m) {
        var w = lp.querySelector('#drIsi');
        var gambar = function () {
          var s = st();
          w.innerHTML = '<div class="rentang dr-geser"><div class="pilih-tgl"><button data-g="-1" aria-label="Periode sebelumnya">' + ik('chevron-left', 's') + '</button><span class="label"><span>' + esc(labelRentang(s)) + '</span></span><button data-g="1" aria-label="Periode berikutnya"' + (s.sampai >= Fmt.hariIni() ? ' disabled style="opacity:.35"' : '') + '>' + ik('chevron-right', 's') + '</button></div></div>' +
            '<div class="dr-pilihan">' + PRESET.map(function (p) { return '<button data-p="' + p[0] + '" aria-pressed="' + (s.preset === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</div>';
        };
        w.addEventListener('click', function (e) {
          var a = e.target.closest('[data-g]'), b = e.target.closest('[data-p]');
          if (a && !a.disabled) { geser(+a.dataset.g, true); gambar(); }
          else if (b) { var r = rentangPreset(b.dataset.p); HST.dashboard = { preset: b.dataset.p, dari: r[0], sampai: r[1], skala: st().skala }; m.tutup(); }
        });
        gambar();
      },
      saatTutup: function () { if (JSON.stringify(st()) !== awal && Router.kini && Router.kini.r.id === 'dashboard') Router.muatUlang(); }
    });
  }
  function geser(arah, diam) {
    var s = st(), n = Math.round((new Date(s.sampai) - new Date(s.dari)) / 864e5) + 1, dari, sampai;
    var bulanPenuh = s.dari.slice(8) === '01' && Fmt.tambahHari(s.sampai, 1).slice(8) === '01';
    if (bulanPenuh || s.preset === 'bulan') {
      var d = new Date(s.dari + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + arah);
      dari = d.toISOString().slice(0, 10); var e = new Date(d); e.setUTCMonth(e.getUTCMonth() + 1); e.setUTCDate(0); sampai = e.toISOString().slice(0, 10);
    } else { dari = Fmt.tambahHari(s.dari, arah * n); sampai = Fmt.tambahHari(s.sampai, arah * n); }
    var h = Fmt.hariIni(); if (dari > h) return;
    if (sampai > h) sampai = h;
    HST.dashboard = { preset: '', dari: dari, sampai: sampai, skala: s.skala }; if (!diam) Router.muatUlang();
  }
  var IKON_KPI = { kotor: 'banknote', bersih: 'wallet', laba: 'hand-coins', trx: 'receipt', rata: 'shopping-bag', margin: 'percent' };
  function kartuKpi(id, judul, nilaiHtml, banding, sorot) {
    return '<div class="kartu kpi' + (sorot ? ' sorot' : '') + '">' + (sorot ? LatarKartu.html() : '') + '<div class="kpi-kepala"><span>' + judul + '</span><span class="kpi-ikon">' + ik(IKON_KPI[id], 's') + '</span></div>' +
      '<div class="kpi-nilai">' + nilaiHtml + '</div><div class="kpi-banding">' + banding + '</div></div>';
  }
  function labelHari(s) { return Fmt.tgl(s).replace(/ \d{4}$/, ''); }
  var SKALA = [['hari', 'Harian'], ['minggu', 'Mingguan'], ['bulan', 'Bulanan'], ['tahun', 'Tahunan']];
  function payloadDash(s) { var p = { dari: s.dari, sampai: s.sampai }; if (s.skala) p.skala = s.skala; return p; }
  function hariRentang(s) { return Math.round((new Date(s.sampai) - new Date(s.dari)) / 864e5) + 1; }

  /* v1.7.0: hutang PBF & piutang jadi satu baris info — satu tagihan dalam satu waktu, bergulir perlahan.
   * Server lama (belum mengirim d.tagihan) → pakai daftar hutang yang ada. */
  function daftarTagihan(d) {
    if (d.tagihan) return d.tagihan;
    return ((d.hutang && d.hutang.daftar) || []).map(function (f) { return { jenis: 'hutang', id: f.id, nama: f.supplier, no: f.no, hari: f.hari, sisa: f.sisa }; });
  }
  var InfoTagihan = {
    JEDA: 5500,
    slide: function (t) {
      var lewat = t.hari < 0, hari = lewat ? 'Lewat ' + Math.abs(t.hari) + ' hari' : t.hari === 0 ? 'Jatuh tempo hari ini' : t.hari + ' hari lagi', hutang = t.jenis === 'hutang';
      return '<span class="it-ikon ' + (lewat || t.hari === 0 ? 'bahaya' : 'waspada') + '">' + ik(hutang ? 'wallet' : 'hand-coins') + '</span><span class="it-teks"><span class="it-atas"><b>' + esc(t.nama) + '</b><b class="it-nilai">' + Fmt.rp(t.sisa) + '</b></span>' +
        '<span class="it-bawah"><i class="it-hari ' + (lewat || t.hari === 0 ? 'bahaya' : 'waspada') + '">' + hari + '</i><span>' + (hutang ? 'Hutang PBF' : 'Piutang') + ' · ' + esc(t.no) + '</span></span></span>';
    },
    ke: function (t) { return t.jenis === 'hutang' ? '#/supplier' : '#/pelanggan/piutang'; },
    html: function (L) {
      if (!L.length) return '';
      InfoTagihan.L = L; var i = (HST.itIdx || 0) % L.length;
      return '<a class="kartu info-tagihan" href="' + InfoTagihan.ke(L[i]) + '" aria-label="' + L.length + ' tagihan perlu perhatian"><span class="it-jendela"><span class="it-slide">' + InfoTagihan.slide(L[i]) + '</span></span>' +
        (L.length > 1 ? '<span class="it-hitung" aria-hidden="true"><b>' + (i + 1) + '</b>/' + L.length + '</span>' : '') + ik('chevron-right', 's') + '</a>';
    },
    jalankan: function (w) {
      var L = InfoTagihan.L; if (!w || L.length < 2) return;                          // satu tagihan: diam, tanpa animasi
      var tahan = false, jendela = $('.it-jendela', w), giliran = (w._giliran || 0) + 1;
      w.addEventListener('pointerenter', function () { tahan = true; }); w.addEventListener('pointerleave', function () { tahan = false; });
      w.addEventListener('focus', function () { tahan = true; }); w.addEventListener('blur', function () { tahan = false; });
      (function detak() {
        w._giliran = giliran;
        setTimeout(function () {
          if (!w.isConnected || w._giliran !== giliran) return;                                                  // halaman sudah ditutup: berhenti
          if (!tahan && !document.hidden) {
            var i = HST.itIdx = ((HST.itIdx || 0) + 1) % L.length, lama = jendela.lastElementChild, baru = el('<span class="it-slide masuk">' + InfoTagihan.slide(L[i]) + '</span>');
            jendela.appendChild(baru); void baru.offsetWidth; lama.classList.add('keluar'); baru.classList.remove('masuk');
            w.setAttribute('href', InfoTagihan.ke(L[i])); $('.it-hitung b', w).textContent = i + 1;
            setTimeout(function () { while (jendela.children.length > 1) jendela.firstElementChild.remove(); }, 1000);
          }
          detak();
        }, InfoTagihan.JEDA);
      })();
    }
  };

  Router.daftar('dashboard', {
    judul: 'Dashboard', kerangka: 'dashboard',
    muat: function () { return [['dash.data', payloadDash(st())]]; },
    kembali: function (ctx) { InfoTagihan.jalankan($('.info-tagihan', ctx.el)); LatarDash.jalankan($('.banner-latar', ctx.el)); },
    render: function (ctx) {
      var s = st();
      // Hari/rentang baru yang belum tersimpan: tampilkan dulu data terakhir dari awal periode & skala yang sama, lalu diganti begitu server menjawab
      return Q('dash.data', payloadDash(s), { mirip: function (a, b) { return (a.skala || '') === (b.skala || '') && a.dari === b.dari && !a._fresh; } }).then(function (d) {
        if (ctx.basi()) return;
        var R = d.ringkas, me = Sesi.me, b = Tema.b, periode = d.rentang.hari === 1 ? 'kemarin' : 'periode lalu';
        var vs = function (x, kebalik) { return naikTurun(x.persen, kebalik) + '<span>vs ' + periode + '</span>'; };
        var labelSkala = (SKALA.filter(function (x) { return x[0] === d.skalaSeri; })[0] || SKALA[0])[1];
        var sapa = 'Selamat ' + Sapa.waktu();
        var isiKasir = (d.kasirAktif.length ? '<div class="daftar">' + d.kasirAktif.map(function (k) {
            var lama = String(k.buka).slice(0, 10) !== Fmt.hariIni();
            return '<div class="daftar-i"><span class="av-aktif">' + avatarHtml(k) + '<i class="titik kedip"></i></span><div class="tengah"><b>' + esc(k.nama) + '</b><small>' + (k.sebutan ? esc(k.sebutan) + ' · ' : '') + '<span' + (lama ? ' class="ka-lama" title="Shift ini belum ditutup dari hari sebelumnya"' : '') + '>sejak ' + esc(lama ? Fmt.tgl(k.buka).replace(/ \d{4}$/, '') + ' ' + String(k.buka).slice(11, 16) : String(k.buka).slice(11, 16)) + '</span> · ' + Fmt.angka(k.trx) + ' struk</small></div>' + (d.kasirAktif.length > 1 ? '<b class="rp kecil">' + Fmt.rp(k.omzet) + '</b>' : '') + '</div>';
          }).join('') + '</div><div class="pemisah"></div><div style="display:flex;justify-content:space-between" class="kecil"><span class="redup">' + (d.kasirAktif.length > 1 ? 'Total omzet shift berjalan' : 'Omzet shift berjalan') + '</span><b class="rp">' + Fmt.rp(d.kasirAktif.reduce(function (a, k) { return a + k.omzet; }, 0)) + '</b></div>'
            : '<div class="kosong kecil">' + ik('users') + 'Belum ada shift kasir yang dibuka.</div>');
        /* v1.18.0: di HP & tablet tegak, kasir aktif tampil sebagai tombol kecil di sebelah Laporan; ketuk untuk rinciannya */
        var nK = d.kasirAktif.length, tombolKasir = '<button class="btn kecil d-kasir' + (nK ? '' : ' kosong') + '" data-aksi="kasirAktif" aria-label="Kasir aktif: ' + nK + ' orang. Lihat rincian">' +
          (nK ? '<span class="d-tumpuk">' + d.kasirAktif.slice(0, 2).map(function (k) { return '<span class="av-aktif">' + avatarHtml(k, 'kecil') + '</span>'; }).join('') + '<i class="titik kedip"></i></span>' : ik('users', 's')) + '<span>' + nK + ' kasir</span></button>';
        /* v1.19.0: di HP kepala halaman menyatu dengan judul Ringkasan Penjualan: nama periode + empat ikon */
        var jam = (d.diperbarui.slice(0, 10) !== Fmt.hariIni() ? esc(Fmt.tgl(d.diperbarui)) + ' ' : ''), jamHtml = jam + '<span data-diperbarui>' + esc(d.diperbarui.slice(11)) + '</span>';
        var ikonHp = '<div class="dr-ikon"><button class="utama" data-aksi="periodeHp" aria-label="Pilih periode. Sekarang ' + esc(labelRentang(s)) + '">' + ik('calendar') + '</button>' +
          '<button data-aksi="segarkan" aria-label="Segarkan data">' + ik('refresh-cw') + '</button>' +
          '<a href="#/laporan/penjualan?dari=' + s.dari + '&sampai=' + s.sampai + '" aria-label="Buka laporan">' + ik('file-text') + '</a>' +
          '<button data-aksi="kasirAktif" aria-label="Kasir aktif: ' + nK + ' orang. Lihat rincian">' + (nK ? '<span class="d-tumpuk"><span class="av-aktif">' + avatarHtml(d.kasirAktif[0], 'kecil') + '</span>' + (nK > 1 ? '<b class="dr-n">' + nK + '</b>' : '<i class="titik kedip"></i>') + '</span>' : ik('users')) + '</button></div>';
        var html =
          '<div class="kepala-hal kepala-dash" style="align-items:center"><div class="rentang">' +
          '<div class="pilih-tgl"><button data-aksi="mundur" aria-label="Periode sebelumnya">' + ik('chevron-left', 's') + '</button>' +
          '<button class="label" data-aksi="preset" style="width:auto">' + ik('calendar', 's') + '<span>' + esc(labelRentang(s)) + '</span>' + ik('chevron-down', 's') + '</button>' +
          '<button data-aksi="maju" aria-label="Periode berikutnya"' + (s.sampai >= Fmt.hariIni() ? ' disabled style="opacity:.35"' : '') + '>' + ik('chevron-right', 's') + '</button></div>' +
          '<button class="btn kecil hantu" data-aksi="segarkan" title="Ambil data terbaru">' + ik('refresh-cw', 's') + '<span class="sembunyi-hp">Segarkan</span></button>' +
          '<a class="btn kecil" href="#/laporan/penjualan?dari=' + s.dari + '&sampai=' + s.sampai + '" title="Laporan lengkap, unduh Excel / PDF">' + ik('file-text', 's') + '<span class="sembunyi-hp">Laporan</span></a>' + tombolKasir + '</div>' +
          '<span class="redup mini">Diperbarui ' + (d.diperbarui.slice(0, 10) !== Fmt.hariIni() ? esc(Fmt.tgl(d.diperbarui)) + ' ' : '') + '<span data-diperbarui>' + esc(d.diperbarui.slice(11)) + '</span> WIB</span></div>' +
          '<div class="dash"><div class="grid" style="gap:var(--gap)">' +
          '<div class="banner">' + LatarDash.html() + '<img class="logo-app" src="' + esc(b.logo) + '" alt=""><div><h2>' + esc(b.namaApp) + '</h2><p>' + sapa + ', ' + esc(me.panggilan || Sapa.panggilan(me.nama)) + '. Pantau penjualan, stok obat, dan aktivitas kasir di sini.</p></div></div>' +
          InfoTagihan.html(daftarTagihan(d)) +
          '<div><div class="dr-kepala"><div><h3>Ringkasan Penjualan</h3><div class="dr-ket"><i></i>' + esc(labelPendek(s)) + ' · <span class="dr-kata">diperbarui </span>' + jamHtml + '</div></div>' + ikonHp + '</div><div class="grid g-3 g-kpi">' +
          kartuKpi('kotor', 'Penjualan Kotor', Fmt.rp(R.kotor.nilai), vs(R.kotor), true) +
          kartuKpi('bersih', 'Penjualan Bersih', Fmt.rp(R.bersih.nilai), vs(R.bersih)) +
          kartuKpi('laba', 'Laba Kotor', Fmt.rp(R.laba.nilai), vs(R.laba)) +
          kartuKpi('trx', 'Transaksi', Fmt.angka(R.trx.nilai), vs(R.trx)) +
          kartuKpi('rata', 'Rata-rata per Transaksi', Fmt.rp(R.rata.nilai), vs(R.rata)) +
          kartuKpi('margin', 'Margin Kotor', Fmt.angka(R.margin.nilai, 1) + '%', (R.margin.lalu ? naikTurun(Math.round(R.margin.selisih * 10) / 10).replace('%', ' poin') : '<span class="naik datar">baru</span>') + '<span>vs ' + periode + '</span>') +
          '</div></div>' +
          '<div class="grid g-2">' +
          '<div class="kartu"><div class="kartu-kepala" style="flex-wrap:wrap"><div><h3>Penjualan Kotor ' + labelSkala + '</h3><div class="sub">' + (d.skalaSeri === 'tahun' ? 'Per tahun · sampai 5 tahun terakhir' : esc(labelRentang(s))) + '</div></div>' +
          '<div class="seg-skala" role="group" aria-label="Skala grafik">' + SKALA.map(function (x) { var mati = x[0] === 'hari' && hariRentang(s) > 92;
            return '<button type="button" data-skala="' + x[0] + '"' + (d.skalaSeri === x[0] ? ' class="aktif" aria-pressed="true"' : ' aria-pressed="false"') + (mati ? ' disabled title="Harian hanya untuk rentang ≤ 92 hari"' : '') + '>' + x[1].replace('an', '') + '</button>'; }).join('') + '</div></div><div id="gTren"></div></div>' +
          '<div class="kartu"><div class="kartu-kepala"><div><h3>Periode Sebelumnya vs Sekarang</h3><div class="sub">Penjualan bersih per ' + (d.kelompokBanding === 1 ? 'hari' : d.kelompokBanding === 7 ? 'minggu' : 'bulan') + '</div></div></div>' +
          '<div class="legenda"><span><i style="background:' + Grafik.abu() + '"></i>Sebelumnya</span><span><i style="background:' + Grafik.warna(0) + '"></i>Sekarang</span></div><div id="gBanding"></div></div>' +
          '</div>' +
          '<div class="grid g-2">' +
          '<div class="kartu"><div class="kartu-kepala"><div><h3>Performa Keuangan</h3><div class="sub">Penjualan bersih dan laba kotor pada satu skala Rupiah</div></div></div>' +
          '<div class="stat-mini" style="margin-bottom:14px"><div><small>Pengeluaran operasional</small><b>' + Fmt.rp(R.pengeluaran.nilai) + '</b></div><div><small>Estimasi laba bersih</small><b style="color:' + (R.labaBersih.nilai < 0 ? 'var(--bahaya)' : 'inherit') + '">' + Fmt.rp(R.labaBersih.nilai) + '</b></div>' +
          (R.retur ? '<div><small>Retur · void</small><b style="font-size:1rem">' + Fmt.rp(R.retur.nilai) + ' · ' + Fmt.angka(R.voidN || 0) + ' trx</b></div>' : '') + '</div>' +
          '<div class="legenda"><span><i style="background:' + Grafik.warna(0) + '"></i>Penjualan bersih</span><span><i style="background:' + Grafik.warna(1) + '"></i>Laba kotor</span></div><div id="gKeuangan"></div></div>' +
          '<div class="kartu"><div class="kartu-kepala"><div><h3>Metode Pembayaran</h3><div class="sub">' + Fmt.angka(R.trx.nilai) + ' transaksi</div></div></div><div class="donat-wadah"><div id="gMetode"></div><div class="daftar" id="lMetode"></div></div>' +
          '<div class="pemisah"></div><div class="mini redup tebal" style="margin-bottom:8px">TIPE PENJUALAN</div><div class="stat-mini">' +
          d.tipe.map(function (t) { return '<div><small>' + esc(t.label) + '</small><b>' + Fmt.angka(t.n) + '</b></div>'; }).join('') + '</div></div>' +
          '</div>' +
          '<div class="grid g-2">' +
          '<div class="kartu"><div class="kartu-kepala"><div><h3>Produk Terlaris</h3><div class="sub">Berdasarkan omzet · ' + esc(Fmt.tgl(d.bulanProduk.slice(0, 7)) + (d.bulanProduk.length > 7 ? ' – ' + Fmt.tgl(d.bulanProduk.slice(-7)) : '')) + '</div></div></div>' +
          (d.terlaris.some(function (p) { return p.omzet > 0; }) ? '<div class="daftar">' + d.terlaris.map(function (p, i) {
            return '<div class="daftar-i"><span class="redup tebal" style="width:16px">' + (i + 1) + '</span><img class="foto-produk" src="' + esc(fotoProduk(p.foto)) + '" alt="" loading="lazy"><div class="tengah"><b>' + esc(p.nama) + '</b><small>' + Fmt.angka(p.qty) + ' ' + esc(p.satuan) + ' terjual · ' + esc(p.kategori) + '</small></div><b class="rp">' + Fmt.rp(p.omzet) + '</b></div>';
          }).join('') + '</div>' : '<div class="kosong">' + ik('package') + 'Belum ada penjualan pada periode ini.</div>') + '</div>' +
          '<div class="grid" style="gap:var(--gap)">' +
          '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('package', 's') + ' Stok Menipis</h3></div><span class="chip ' + (d.jumlahMenipis ? 'waspada' : 'sukses') + '">' + d.jumlahMenipis + ' item</span></div>' +
          (d.menipis.length ? '<div class="daftar">' + d.menipis.slice(0, 4).map(function (p) {
            return '<div class="daftar-i"><img class="foto-produk" src="' + esc(fotoProduk(p.foto)) + '" alt="" loading="lazy" style="width:36px;height:36px"><div class="tengah"><b>' + esc(p.nama) + '</b><small>Minimal ' + Fmt.angka(p.min) + ' ' + esc(p.satuan) + '</small></div>' +
              '<span class="chip ' + (p.stok <= 0 ? 'bahaya' : 'waspada') + '">' + ik(p.stok <= 0 ? 'circle-alert' : 'triangle-alert', 's') + (p.stok <= 0 ? 'Habis' : 'Sisa ' + Fmt.angka(p.stok)) + '</span></div>';
          }).join('') + '</div>' : '<div class="kosong kecil">' + ik('circle-check') + 'Semua stok di atas batas minimum.</div>') + '</div>' +
          '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('hourglass', 's') + ' Hampir Kedaluwarsa</h3><div class="sub">Sisa stok dengan ED ≤ 90 hari (FEFO)</div></div><span class="chip ' + (d.jumlahHampirED ? 'bahaya' : 'sukses') + '">' + d.jumlahHampirED + ' batch</span></div>' +
          (d.hampirED.length ? '<div class="daftar">' + d.hampirED.slice(0, 4).map(function (x) {
            var lb = x.level === 'kedaluwarsa' ? 'Kedaluwarsa' : 'H-' + x.hari;
            return '<div class="daftar-i"><div class="tengah"><b>' + esc(x.produk) + '</b><small>Batch ' + esc(x.batch) + ' · ED ' + Fmt.tgl(x.ed) + ' · sisa ' + Fmt.angka(x.sisa) + ' ' + esc(x.satuan) + '</small></div><span class="lv ' + x.level + '">' + ik(x.level === 'kedaluwarsa' ? 'circle-alert' : 'clock', 's') + lb + '</span></div>';
          }).join('') + '</div>' : '<div class="kosong kecil">' + ik('circle-check') + 'Tidak ada batch yang mendekati kedaluwarsa.</div>') + '</div>' +
          '</div></div>' +
          '<div class="grid g-2">' +
          '<div class="kartu"><div class="kartu-kepala"><div><h3>Peringkat Kategori</h3><div class="sub">Omzet per kategori produk</div></div></div><div class="daftar">' +
          (function () { var maks = Math.max.apply(null, d.kategori.map(function (k) { return k.omzet; }).concat([1])); return d.kategori.map(function (k) {
            return '<div class="daftar-i" style="flex-wrap:wrap;gap:6px 12px"><div class="tengah"><b>' + esc(k.label) + '</b></div><b class="rp kecil">' + Fmt.rp(k.omzet) + '</b><div class="bar" style="flex-basis:100%"><i style="width:' + (k.omzet / maks * 100).toFixed(1) + '%"></i></div></div>';
          }).join(''); })() + '</div></div>' +
          '<div class="kartu"><div class="kartu-kepala"><div><h3>Produk Paling Sedikit Terjual</h3><div class="sub">Pertimbangkan promo atau kurangi pembelian</div></div><span class="chip waspada">Slow moving</span></div><div class="daftar">' +
          d.kurangLaku.map(function (p) { return '<div class="daftar-i"><img class="foto-produk" src="' + esc(fotoProduk(p.foto)) + '" alt="" loading="lazy" style="width:36px;height:36px"><div class="tengah"><b>' + esc(p.nama) + '</b><small>' + esc(p.kategori) + '</small></div><span class="redup kecil angka">' + Fmt.angka(p.qty) + ' ' + esc(p.satuan) + '</span></div>'; }).join('') +
          '</div></div></div>' +
          '</div>' +
          '<aside class="grid" style="gap:var(--gap);position:sticky;top:calc(var(--tinggi-atas) + 20px)">' +
          '<div class="kartu"><div class="kartu-kepala"><h3>Kasir Aktif</h3>' + (d.kasirAktif.length ? '<span class="chip sukses"><span class="titik"></span>' + d.kasirAktif.length + ' online</span>' : '<span class="chip">0 online</span>') + '</div>' +
          isiKasir + '</div>' +
          '<div class="kartu"><h4 style="margin-bottom:10px">Pintasan</h4><div class="daftar">' +
          [['kasir', 'shopping-cart', 'Buka layar kasir', 0], ['riwayat', 'history', 'Riwayat, retur & void', 0], ['supplier', 'truck', 'Supplier, faktur & hutang', 0], ['supplier/sp', 'file-signature', 'Surat Pesanan ke PBF (ber-QR)', 0], ['pengeluaran', 'receipt', 'Catat pengeluaran', 0], ['kas', 'wallet', 'Kas & Bank', 0], ['pelanggan/piutang', 'hand-coins', 'Piutang pelanggan', 0], ['inventori', 'package', 'Inventori, batch & opname', 0], ['laporan', 'chart-column', 'Laporan & ekspor Excel/PDF', 0], ['pengaturan/monitoring', 'gauge', 'Monitoring sistem', 0]].map(function (x) {
            return '<a class="daftar-i" href="#/' + x[0] + '">' + ik(x[1], 's') + '<span class="tengah"><b class="kecil">' + x[2] + '</b>' + (x[3] > 1 ? '<small>Tahap ' + x[3] + '</small>' : '') + '</span>' + ik('chevron-right', 's') + '</a>';
          }).join('') + '</div></div>' +
          '</aside></div>';
        ctx.el.innerHTML = html;
        ctx.aksi('periodeHp', function () { jendelaPeriode('Data diperbarui ' + (jam || 'hari ini ') + 'pukul ' + esc(($('[data-diperbarui]', ctx.el) || {}).textContent || '') + ' WIB'); });
        ctx.aksi('kasirAktif', function () { Modal.buka({ judul: 'Kasir Aktif', isi: '<p class="redup kecil" style="margin-bottom:10px">Kasir yang shift-nya sedang dibuka.</p>' + isiKasir }); });
        ctx.aksi('mundur', function () { geser(-1); });
        ctx.aksi('maju', function () { geser(1); });
        ctx.aksi('segarkan', function () { var pl = payloadDash(s); Data.ambil('dash.data', Object.assign({ _fresh: true }, pl)).then(function (x) { Data.c[Data.kunci('dash.data', pl)] = { d: x, t: Date.now(), h: hashData(x) }; Router.muatUlang(); Toast.sukses('Data dashboard diperbarui.'); }).catch(function (e) { Toast.galat(e.message); }); });
        ctx.on('click', '[data-skala]', function (e, t) { if (t.disabled || t.dataset.skala === d.skalaSeri) return; s.skala = t.dataset.skala; Router.tampilkan({ diam: true }); });
        ctx.aksi('preset', function (e, t) {
          Tarik.buka(t, PRESET.map(function (p) { return '<button data-p="' + p[0] + '">' + (s.preset === p[0] ? ik('check', 's') : '<span style="width:16px"></span>') + p[1] + '</button>'; }).join(''));
          Tarik.aktif.addEventListener('click', function (ev) { var b = ev.target.closest('[data-p]'); if (!b) return; var r = rentangPreset(b.dataset.p); HST.dashboard = { preset: b.dataset.p, dari: r[0], sampai: r[1], skala: s.skala }; Router.muatUlang(); });
        });
        ctx.nanti(function () {
          LatarDash.jalankan($('.banner-latar', ctx.el));
          InfoTagihan.jalankan($('.info-tagihan', ctx.el));
          var lb = d.seri.map(function (x) { return x.k; }), sk = d.skalaSeri, hari = sk === 'hari', perK = {};
          d.seri.forEach(function (x) { perK[x.k] = x; });
          var fx = function (k) { return hari ? labelHari(k) : sk === 'minggu' ? labelHari((perK[k] || {}).label || k) : sk === 'tahun' ? String(k) : Fmt.tgl(k); };
          var judulTip = function (k) {
            if (hari) return Fmt.HARI[new Date(k + 'T12:00:00').getDay()] + ', ' + Fmt.tgl(k);
            if (sk === 'minggu') { var a = (perK[k] || {}).label || k, z = Fmt.tambahHari(k, 6); if (z > s.sampai) z = s.sampai; return 'Minggu ' + labelHari(a) + ' – ' + Fmt.tgl(z); }
            if (sk === 'tahun') return 'Tahun ' + k;
            return Fmt.tgl(k);
          };
          Grafik.responsif($('#gTren', ctx.el), function () {
            Grafik.garis($('#gTren', ctx.el), { label: lb, fmtX: fx, aria: 'Tren penjualan kotor', seri: [{ nama: 'Penjualan kotor', warna: 'var(--p)', area: true, nilai: d.seri.map(function (x) { return x.masaDepan ? null : x.kotor; }) }],
              fmtTip: function (k) { return '<div class="mini" style="opacity:.8">' + esc(judulTip(k)) + '</div>'; } });
          });
          Grafik.responsif($('#gBanding', ctx.el), function () {
            Grafik.batang($('#gBanding', ctx.el), { kelompok: d.banding.map(function (g) { return { k: g.k, nilai: [g.lalu, g.kini] }; }), seri: [{ nama: 'Sebelumnya', warna: Grafik.abu() }, { nama: 'Sekarang', warna: Grafik.warna(0) }],
              fmtX: function (k) { return /^\d{4}/.test(k) ? labelHari(k) : k; }, judulTip: function (g, i) { return d.kelompokBanding === 1 ? Fmt.tgl(g.k) : (d.kelompokBanding === 7 ? 'Minggu ke-' : 'Bulan ke-') + (i + 1); }, aria: 'Perbandingan periode' });
          });
          Grafik.responsif($('#gKeuangan', ctx.el), function () {
            Grafik.garis($('#gKeuangan', ctx.el), { label: lb, fmtX: fx, aria: 'Penjualan bersih dan laba kotor', seri: [
              { nama: 'Penjualan bersih', warna: Grafik.warna(0), nilai: d.seri.map(function (x) { return x.masaDepan ? null : x.bersih; }) },
              { nama: 'Laba kotor', warna: Grafik.warna(1), nilai: d.seri.map(function (x) { return x.masaDepan ? null : x.laba; }) }] });
          });
          var totalM = d.metode.reduce(function (a, m) { return a + m.nilai; }, 0) || 1;
          $('#lMetode', ctx.el).innerHTML = d.metode.map(function (m, i) {
            var pr = m.nilai / totalM * 100;
            return '<div class="daftar-i" data-m="' + i + '" style="flex-wrap:wrap;gap:4px 10px;transition:opacity .15s"><i style="width:10px;height:10px;border-radius:3px;background:' + Grafik.warna(i) + '"></i><div class="tengah"><b class="kecil">' + esc(m.label) + '</b></div>' +
              '<span class="redup mini angka">' + Fmt.angka(m.n) + '×</span><span class="chip" style="height:22px">' + Fmt.angka(pr, 1) + '%</span>' +
              '<div class="mini redup angka" style="flex-basis:100%;padding-left:20px">' + Fmt.rp(m.nilai) + '</div></div>';
          }).join('');
          Grafik.donat($('#gMetode', ctx.el), { data: d.metode.map(function (m, i) { return { label: m.label, nilai: m.nilai, warna: Grafik.warna(i) }; }), tengahAtas: Fmt.rpRingkas(totalM === 1 ? 0 : totalM).replace('Rp ', ''), tengahBawah: 'total bersih', aria: 'Proporsi metode pembayaran',
            saatSorot: function (i) { $$('#lMetode [data-m]', ctx.el).forEach(function (r) { r.style.opacity = i < 0 || +r.dataset.m === i ? 1 : .4; }); } });
        });
      });
    }
  });
})();
