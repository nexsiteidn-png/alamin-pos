/* =====================================================================
 * ALAMIN POS — Halaman Laporan (Tahap 5, Owner)
 * 13 laporan dalam satu halaman: pilih jenis (kiri / atas di HP) → rentang tanggal & filter → ringkasan, grafik,
 * tabel (urut per kolom, tampil bertahap) → unduh Excel / PDF (dibuat di peramban, js/hal/ekspor.js).
 * URL: #/laporan/<jenis>?dari=YYYY-MM-DD&sampai=YYYY-MM-DD&<filter>=…
 * ===================================================================== */
(function () {
  var PRESET = [['hari', 'Hari ini'], ['kemarin', 'Kemarin'], ['7hari', '7 hari terakhir'], ['bulan', 'Bulan ini'], ['bulanLalu', 'Bulan lalu'],
    ['3bulan', '3 bulan terakhir'], ['tahun', 'Tahun ini'], ['tahunLalu', 'Tahun lalu']];
  var IKON = { penjualan: 'chart-column', produk: 'pill', kategori: 'layers', kasir: 'users', transaksi: 'receipt-text', labarugi: 'hand-coins', pengeluaran: 'wallet',
    pembelian: 'truck', retur: 'rotate-ccw', stok: 'package', kedaluwarsa: 'hourglass', shift: 'clock', golkhusus: 'shield-check', piutang: 'hand-coins', kas: 'landmark', mutasi: 'move' };
  var FILTER = {      // filter yang tersedia per laporan
    produk: ['kategori', 'golongan'], transaksi: ['kasir', 'metode', 'tipe', 'status'], stok: ['kategori', 'golongan', 'statusStok'], kedaluwarsa: ['hari'], golkhusus: ['golonganKhusus']
  };
  var KINI = { stok: 1, kedaluwarsa: 1, piutang: 1 }, RINCI = { produk: 1, kategori: 1, kasir: 1, transaksi: 1, golkhusus: 1 };
  var DAFTAR = [['penjualan', 'Ringkasan Penjualan', 'Penjualan'], ['produk', 'Per Produk', 'Penjualan'], ['kategori', 'Per Kategori', 'Penjualan'], ['kasir', 'Per Kasir', 'Penjualan'],
    ['transaksi', 'Daftar Transaksi', 'Penjualan'], ['labarugi', 'Laba Rugi', 'Keuangan'], ['pengeluaran', 'Pengeluaran', 'Keuangan'], ['piutang', 'Piutang Pelanggan', 'Keuangan'], ['kas', 'Buku Kas & Bank', 'Keuangan'], ['pembelian', 'Pembelian & Hutang', 'Pembelian'],
    ['retur', 'Retur', 'Pembelian'], ['stok', 'Nilai Persediaan', 'Stok'], ['kedaluwarsa', 'Kedaluwarsa', 'Stok'], ['mutasi', 'Mutasi Gudang ⇄ Etalase', 'Stok'], ['shift', 'Shift & Kas Laci', 'Operasional'], ['golkhusus', 'Golongan Khusus', 'Khusus']];
  var TAMPIL_AWAL = 200;

  function rentangPreset(id) {
    var h = Fmt.hariIni(), b = h.slice(0, 8) + '01';
    switch (id) {
      case 'hari': return [h, h];
      case 'kemarin': var k = Fmt.tambahHari(h, -1); return [k, k];
      case '7hari': return [Fmt.tambahHari(h, -6), h];
      case 'bulanLalu': var akhir = Fmt.tambahHari(b, -1); return [akhir.slice(0, 8) + '01', akhir];
      case '3bulan': return [Fmt.tambahHari(h, -89), h];
      case 'tahun': return [h.slice(0, 4) + '-01-01', h];
      case 'tahunLalu': var y = +h.slice(0, 4) - 1; return [y + '-01-01', y + '-12-31'];
      default: return [b, h];
    }
  }
  function st() { if (!HST.laporan) { var r = rentangPreset('bulan'); HST.laporan = { preset: 'bulan', dari: r[0], sampai: r[1], tampil: {}, urut: {} }; } return HST.laporan; }
  function jenisDari(sub) { return DAFTAR.some(function (d) { return d[0] === sub; }) ? sub : 'penjualan'; }
  function payload(jenis, q) {
    var s = st(), p = { jenis: jenis, filter: {} };
    if (!KINI[jenis]) { p.dari = q.dari || s.dari; p.sampai = q.sampai || s.sampai; }
    ['kasir', 'kategori', 'golongan', 'metode', 'tipe', 'status', 'hari'].forEach(function (k) { if (q[k]) p.filter[k] = q[k]; });
    if (jenis === 'kedaluwarsa' && !p.filter.hari) p.filter.hari = '90';
    return p;
  }
  function hashDengan(jenis, q, ubah) {
    var o = {}; Object.keys(q).forEach(function (k) { if (q[k]) o[k] = q[k]; }); Object.keys(ubah || {}).forEach(function (k) { if (ubah[k]) o[k] = ubah[k]; else delete o[k]; });
    var qs = Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&');
    return '#/laporan/' + jenis + (qs ? '?' + qs : '');
  }
  function labelRentang(s) {
    var p = PRESET.filter(function (x) { return x[0] === s.preset; })[0];
    return (p ? p[1] + ' · ' : '') + (s.dari === s.sampai ? Fmt.tgl(s.dari) : Fmt.tgl(s.dari) + ' – ' + Fmt.tgl(s.sampai));
  }
  function nilai(v, j) {
    if (v === '' || v == null) return '';
    if (j === 'rp') return Fmt.rp(v);
    if (j === 'n') return Fmt.angka(v, Math.round(v) === v ? 0 : 2);
    if (j === 'p') return Fmt.angka(v, 1) + '%';
    if (j === 'd') return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? Fmt.tgl(String(v).slice(0, 10)) : esc(v);
    if (j === 'w') return /^\d{4}-\d{2}-\d{2} /.test(String(v)) ? Fmt.tgl(String(v).slice(0, 10)).replace(/ \d{4}$/, '') + ' ' + esc(String(v).slice(11, 16)) : esc(v);
    return esc(v);
  }
  function kanan(j) { return j === 'rp' || j === 'n' || j === 'p'; }

  function htmlFilter(jenis, d, q) {
    var o = d ? d.opsi : null, f = FILTER[jenis] || [];
    if (!f.length || !o) return '';
    function pilih(k, label, opsi) {
      return '<label class="lap-filter"><span>' + label + '</span><select class="input" data-filter="' + k + '"><option value="">Semua</option>' +
        opsi.map(function (x) { var v = Array.isArray(x) ? x[0] : x, t = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (String(q[k] || '') === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>';
    }
    return f.map(function (k) {
      if (k === 'kategori') return pilih('kategori', 'Kategori', o.kategori);
      if (k === 'golongan') return pilih('golongan', 'Golongan', o.golongan);
      if (k === 'golonganKhusus') return pilih('golongan', 'Golongan', ['Narkotika', 'Psikotropika', 'Prekursor', 'OOT']);
      if (k === 'kasir') return pilih('kasir', 'Kasir', o.kasir);
      if (k === 'metode') return pilih('metode', 'Metode', o.metode);
      if (k === 'tipe') return pilih('tipe', 'Jenis', ['Umum', 'Resep Dokter', 'Pesanan Online']);
      if (k === 'status') return pilih('status', 'Status', [['lunas', 'Lunas'], ['void', 'Dibatalkan']]);
      if (k === 'statusStok') return pilih('status', 'Status', ['Aman', 'Menipis', 'Habis']);
      if (k === 'hari') return '<label class="lap-filter"><span>ED dalam</span><select class="input" data-filter="hari">' + [['30', '30 hari'], ['60', '60 hari'], ['90', '90 hari'], ['180', '6 bulan'], ['365', '1 tahun'], ['0', 'Sudah lewat saja']]
        .map(function (x) { return '<option value="' + x[0] + '"' + ((q.hari || '90') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>';
      return '';
    }).join('');
  }
  function htmlTabel(t, ti, jenis) {
    var s = st(), kunci = jenis + ':' + ti, urut = s.urut[kunci], baris = t.baris.slice(), batas = s.tampil[kunci] || TAMPIL_AWAL;
    if (urut && !t.gaya) {
      var i = urut[0], arah = urut[1], j = t.kolom[i][1];
      baris.sort(function (a, b) { var x = a[i], y = b[i]; if (kanan(j)) { x = +x || 0; y = +y || 0; return (x - y) * arah; } return String(x).localeCompare(String(y), 'id', { numeric: true }) * arah; });
    }
    var tampil = baris.slice(0, batas);
    return '<div class="kartu lap-kartu"><div class="kartu-kepala"><div><h3>' + esc(t.judul) + '</h3>' + (t.catatan ? '<div class="sub">' + esc(t.catatan) + '</div>' : '') + '</div><span class="chip">' + Fmt.angka(t.baris.length) + ' baris</span></div>' +
      (t.baris.length ? '<div class="tabel-wadah lap-wadah' + (tampil.length > 25 && !t.gaya ? ' gulir' : '') + '"><table class="tabel lap-tabel' + (t.gaya ? ' lap-lr' : '') + '"><thead><tr>' + t.kolom.map(function (k, i) {
        var u = urut && urut[0] === i ? (urut[1] > 0 ? ' ▲' : ' ▼') : '';
        return '<th class="' + (kanan(k[1]) ? 'num' : '') + '"' + (t.gaya ? '' : ' data-urut="' + ti + ':' + i + '" title="Urutkan"') + '>' + esc(k[0]) + u + '</th>';
      }).join('') + '</tr></thead><tbody>' + tampil.map(function (b, bi) {
        var g = t.gaya ? t.gaya[bi] || '' : '';
        return '<tr class="' + (g ? 'g-' + g : '') + '">' + b.map(function (v, i) { var j = t.kolom[i][1]; return '<td class="' + (kanan(j) ? 'num' : j === 'd' || j === 'w' ? 'tgl' : '') + (kanan(j) && +v < 0 ? ' negatif' : '') + '">' + nilai(v, j) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody>' + (t.total ? '<tfoot><tr>' + t.total.map(function (v, i) { var j = t.kolom[i][1]; return '<td class="' + (kanan(j) ? 'num' : '') + '">' + nilai(v, j) + '</td>'; }).join('') + '</tr></tfoot>' : '') + '</table></div>' +
        (t.baris.length > tampil.length ? '<div class="lap-lagi"><span class="redup kecil">Menampilkan ' + Fmt.angka(tampil.length) + ' dari ' + Fmt.angka(t.baris.length) + ' baris · unduhan Excel/PDF memuat semua</span><button class="btn kecil" data-lagi="' + ti + '">Tampilkan semua</button></div>' : '')
        : '<div class="kosong">' + ik('file-text') + 'Tidak ada data pada periode / filter ini.</div>') + '</div>';
  }

  Router.daftar('laporan', {
    judul: 'Laporan', kerangka: 'dashboard',
    muat: function (q) { var r = Router.parse(); return [['laporan.data', payload(jenisDari(r.sub), q || {})]]; },
    muatLuring: function () { return ['produk', 'transaksi', 'labarugi', 'stok', 'kedaluwarsa'].map(function (j) { return ['laporan.data', payload(j, {})]; }); },
    render: function (ctx) {
      var r = Router.parse(), jenis = jenisDari(r.sub), q = r.q, s = st();
      if (q.dari && q.sampai && (q.dari !== s.dari || q.sampai !== s.sampai)) {      // rentang dari alamat (tautan dashboard, tombol ‹ ›, tanggal pilihan)
        s.dari = q.dari; s.sampai = q.sampai;
        s.preset = (PRESET.filter(function (x) { var r = rentangPreset(x[0]); return r[0] === q.dari && r[1] === q.sampai; })[0] || [''])[0];
      }
      var pl = payload(jenis, q), def = DAFTAR.filter(function (d) { return d[0] === jenis; })[0];
      function kerangka(isi, d) {
        var kel = '';
        var menu = '<nav class="lap-menu" aria-label="Jenis laporan">' + DAFTAR.map(function (x) {
          var g = x[2] !== kel ? '<div class="lap-grup">' + esc(x[2]) + '</div>' : ''; kel = x[2];
          return g + '<a href="#/laporan/' + x[0] + (KINI[x[0]] ? '' : (s.dari ? '?dari=' + s.dari + '&sampai=' + s.sampai : '')) + '" class="' + (x[0] === jenis ? 'aktif' : '') + '">' + ik(IKON[x[0]], 's') + '<span>' + esc(x[1]) + '</span></a>';
        }).join('') + '</nav>';
        var alat = '<div class="lap-alat rentang">' +
          (KINI[jenis] ? '<span class="chip info">' + ik('calendar', 's') + 'Kondisi saat ini · ' + Fmt.tgl(Fmt.hariIni()) + '</span>' :
            '<div class="pilih-tgl"><button data-aksi="mundur" aria-label="Periode sebelumnya">' + ik('chevron-left', 's') + '</button><button class="label" data-aksi="preset" style="width:auto">' + ik('calendar', 's') + '<span>' + esc(labelRentang(s)) + '</span>' + ik('chevron-down', 's') + '</button>' +
            '<button data-aksi="maju" aria-label="Periode berikutnya"' + (s.sampai >= Fmt.hariIni() ? ' disabled style="opacity:.35"' : '') + '>' + ik('chevron-right', 's') + '</button></div>') +
          htmlFilter(jenis, d, q) +
          '<span class="lap-unduh"><button class="btn kecil hantu" data-aksi="segarkan" title="Ambil data terbaru">' + ik('refresh-cw', 's') + '</button>' +
          '<button class="btn kecil" data-aksi="excel"' + (d ? '' : ' disabled') + '>' + ik('download', 's') + 'Excel</button><button class="btn kecil utama" data-aksi="pdf"' + (d ? '' : ' disabled') + '>' + ik('file-text', 's') + 'PDF</button></span></div>';
        return '<div class="kepala-hal"><div><h1>' + esc(def[1]) + '</h1><p class="redup">' + (RINCI[jenis] ? 'Laporan rinci · maksimal 92 hari per unduhan' : KINI[jenis] ? 'Posisi stok saat ini' : 'Dari rekap harian · sampai 2 tahun') + (jenis === 'golkhusus' ? ' · Narkotika, Psikotropika, Prekursor & OOT' : '') + '</p></div></div>' +
          '<div class="lap-tata">' + menu + '<div class="lap-isi">' + alat + isi + '</div></div>';
      }
      return Q('laporan.data', pl).then(function (d) {
        if (ctx.basi()) return;
        var grafik = d.grafik && d.grafik.nilai && d.grafik.nilai.length > 1;
        var isi = (d.catatan || []).map(function (c) { return '<div class="peringatan info">' + ik('info', 's') + '<span>' + esc(c) + '</span></div>'; }).join('') +
          '<div class="lap-periode mini redup">' + esc(d.periode.label) + ' · dibuat ' + esc(d.dibuat.slice(11)) + '</div>' +
          (d.ringkasan.length ? '<div class="lap-kpi">' + d.ringkasan.map(function (x, i) { return '<div class="kartu kpi' + (i === 0 ? ' sorot' : '') + '"><div class="kpi-kepala"><span>' + esc(x[0]) + '</span></div><div class="kpi-nilai">' + (x[2] === 't' ? esc(x[1]) : nilai(x[1], x[2])) + '</div></div>'; }).join('') + '</div>' : '') +
          (grafik ? '<div class="kartu"><div class="kartu-kepala"><h3>' + esc(d.grafik.judul) + '</h3></div><div id="gLap"></div></div>' : '') +
          d.tabel.map(function (t, i) { return htmlTabel(t, i, jenis); }).join('');
        ctx.el.innerHTML = kerangka(isi, d);
        pasang(d);
        ctx.nanti(gulirMenu);
        if (grafik) ctx.nanti(function () {
          var el = $('#gLap', ctx.el); if (!el) return;
          Grafik.responsif(el, function () {
            Grafik.batang(el, { kelompok: d.grafik.label.map(function (l, i) { return { k: l, nilai: [d.grafik.nilai[i]] }; }), seri: [{ nama: d.grafik.judul, warna: Grafik.warna(0) }],
              fmtX: function (k) { return String(k).length > 12 ? String(k).slice(0, 11) + '…' : k; }, judulTip: function (g) { return esc(g.k); }, aria: d.grafik.judul });
          });
        });
      }).catch(function (er) {
        if (ctx.basi()) return;
        ctx.el.innerHTML = kerangka('<div class="kartu"><div class="kosong">' + ik('circle-alert') + '<b>' + esc(er.message) + '</b>' +
          (/92 hari/.test(er.message) ? '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><button class="btn kecil" data-preset-cepat="bulan">Bulan ini</button><button class="btn kecil" data-preset-cepat="bulanLalu">Bulan lalu</button><button class="btn kecil" data-preset-cepat="3bulan">3 bulan terakhir</button></div>' : '') + '</div></div>', null);
        pasang(null);
        ctx.nanti(gulirMenu);
      });
      function gulirMenu() {      // HP: chip laporan yang aktif digeser agar terlihat
        var m = $('.lap-menu', ctx.el), a = m && m.querySelector('a.aktif');
        if (m && a && m.scrollWidth > m.clientWidth) m.scrollLeft = Math.max(0, a.offsetLeft - m.offsetLeft - 16);
      }

      function pasang(d) {
        function keRentang(dari, sampai, preset) { var x = st(); x.dari = dari; x.sampai = sampai; x.preset = preset || ''; Router.ke(hashDengan(jenis, q, { dari: dari, sampai: sampai })); }
        ctx.aksi('mundur', function () { geser(-1); });
        ctx.aksi('maju', function () { geser(1); });
        function geser(arah) {
          var n = Math.round((new Date(s.sampai) - new Date(s.dari)) / 864e5) + 1, dari, sampai;
          var bulanPenuh = s.dari.slice(8) === '01' && (Fmt.tambahHari(s.sampai, 1).slice(8) === '01' || s.preset === 'bulan');
          var tahunPenuh = s.dari.slice(5) === '01-01' && (s.sampai.slice(5) === '12-31' || s.preset === 'tahun');
          if (tahunPenuh) { var y = +s.dari.slice(0, 4) + arah; dari = y + '-01-01'; sampai = y + '-12-31'; }
          else if (bulanPenuh) { var dd = new Date(s.dari + 'T00:00:00Z'); dd.setUTCMonth(dd.getUTCMonth() + arah); dari = dd.toISOString().slice(0, 10); var e = new Date(dd); e.setUTCMonth(e.getUTCMonth() + 1); e.setUTCDate(0); sampai = e.toISOString().slice(0, 10); }
          else { dari = Fmt.tambahHari(s.dari, arah * n); sampai = Fmt.tambahHari(s.sampai, arah * n); }
          var h = Fmt.hariIni(); if (dari > h) return; if (sampai > h) sampai = h;
          keRentang(dari, sampai, '');
        }
        ctx.aksi('preset', function (e, t) {
          var kotak = Tarik.buka(t, PRESET.map(function (p) { return '<button data-p="' + p[0] + '">' + (s.preset === p[0] ? ik('check', 's') : '<span style="width:16px"></span>') + p[1] + '</button>'; }).join('') +
            '<div class="lap-custom"><b class="mini">Pilih tanggal</b><div style="display:flex;gap:6px;align-items:center"><input type="date" class="input" id="lapDari" value="' + s.dari + '" max="' + Fmt.hariIni() + '"><span class="redup">–</span><input type="date" class="input" id="lapSampai" value="' + s.sampai + '" max="' + Fmt.hariIni() + '"></div>' +
            '<button class="btn utama kecil" id="lapTerapkan" style="width:100%;justify-content:center">Terapkan</button></div>');
          kotak.addEventListener('click', function (ev) {                    // v1.10.0: pakai kotaknya langsung; Tarik.aktif sudah kosong saat tombol ditekan
            var b = ev.target.closest('[data-p]'); if (b) { var r2 = rentangPreset(b.dataset.p); Tarik.tutup(); keRentang(r2[0], r2[1], b.dataset.p); return; }
            if (ev.target.closest('#lapTerapkan')) { var a = kotak.querySelector('#lapDari').value, z = kotak.querySelector('#lapSampai').value; if (!a || !z) { Toast.info('Isi kedua tanggalnya dulu.'); return; } if (z > Fmt.hariIni()) z = Fmt.hariIni(); if (z < a) { var tmp = a; a = z; z = tmp; } Tarik.tutup(); keRentang(a, z, ''); }
          });
        });
        ctx.on('click', '[data-preset-cepat]', function (e, t) { var r2 = rentangPreset(t.dataset.presetCepat); keRentang(r2[0], r2[1], t.dataset.presetCepat); });
        ctx.on('change', '[data-filter]', function (e, t) { var u = {}; u[t.dataset.filter] = t.value; Router.ke(hashDengan(jenis, q, u)); });
        ctx.aksi('segarkan', function (e, t) {
          Form.sibuk(t, true, ''); Data.ambil('laporan.data', Object.assign({}, pl, { _fresh: true }), { paksa: true }).then(function (x) { Data.c[Data.kunci('laporan.data', pl)] = { d: x, t: Date.now(), h: hashData(x) }; Router.muatUlang(); Toast.sukses('Laporan diperbarui.'); })
            .catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
        });
        ctx.on('click', '[data-urut]', function (e, t) {
          var a = t.dataset.urut.split(':'), k = jenis + ':' + a[0], cur = s.urut[k], i = +a[1];
          s.urut[k] = cur && cur[0] === i ? (cur[1] > 0 ? [i, -1] : null) : [i, kanan((d.tabel[+a[0]].kolom[i] || [])[1]) ? -1 : 1];
          Router.tampilkan({ diam: true });
        });
        ctx.on('click', '[data-lagi]', function (e, t) { s.tampil[jenis + ':' + t.dataset.lagi] = 1e9; Router.tampilkan({ diam: true }); });
        function laporanUntukEkspor() {
          var tk = (Sesi.boot && Sesi.boot.toko) || {};
          return Object.assign({}, d, { toko: { nama: tk.nama_apotek || (Tema.b && Tema.b.namaApp) || 'Apotek', alamat: tk.alamat || '', telepon: tk.telepon || '',
            sia: tk.no_sia || '', apoteker: tk.apoteker ? 'Apoteker: ' + tk.apoteker + (tk.no_sipa ? ' · ' + tk.no_sipa : '') : '', logo: Tema.b && Tema.b.logo } });
        }
        ctx.aksi('excel', function (e, t) {
          if (!d) return;
          try { var r2 = Ekspor.excel(laporanUntukEkspor()); Toast.sukses('Excel diunduh: ' + r2.nama); } catch (er) { Toast.galat('Gagal membuat Excel: ' + er.message); }
        });
        ctx.aksi('pdf', function (e, t) {
          if (!d) return;
          Form.sibuk(t, true, 'Membuat…');
          Ekspor.pdf(laporanUntukEkspor()).then(function (r2) { Form.sibuk(t, false); Toast.sukses('PDF diunduh (' + r2.halaman + ' halaman): ' + r2.nama); })
            .catch(function (er) { Form.sibuk(t, false); Toast.galat('Gagal membuat PDF: ' + er.message); });
        });
      }
    }
  });
})();
