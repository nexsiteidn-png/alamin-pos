/* =====================================================================
 * ALAMIN POS — Logika Dashboard Owner (BERSAMA)
 * Sumber angka: tab Rekap_Harian & Rekap_Produk (kecil, cepat di-cache),
 * BUKAN membaca ulang seluruh Transaksi. Rekap diperbarui setiap transaksi (Tahap 3).
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };   // aman walau berkas dimuat tidak berurutan

CC.rentang = function (dari, sampai) {
  var hari = CC.tglStr();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dari || '')) dari = hari.slice(0, 8) + '01';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sampai || '')) sampai = hari;
  if (sampai < dari) { var t = dari; dari = sampai; sampai = t; }
  var n = CC.selisihHari(dari, sampai) + 1;
  if (n > 731) throw CC.galat('VALIDATION', 'Rentang maksimal 2 tahun.');
  return { dari: dari, sampai: sampai, hari: n, dariLalu: CC.tambahHari(dari, -n), sampaiLalu: CC.tambahHari(dari, -1) };
};
CC.persen = function (kini, lalu) { if (!lalu) return kini ? null : 0; return Math.round((kini - lalu) / Math.abs(lalu) * 1000) / 10; };

CC.daftar('dash.data', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var R = CC.rentang(p.dari, p.sampai), hariIni = CC.tglStr();
    var rek = CC.env.db.all('Rekap_Harian');
    var peta = {}; rek.forEach(function (r) { peta[String(r.id).slice(0, 10)] = r; });
    var F = ['trx', 'item', 'kotor', 'diskon', 'bersih', 'hpp', 'laba', 'm_tunai', 'm_qris', 'm_transfer', 'm_kartu', 'n_tunai', 'n_qris', 'n_transfer', 'n_kartu', 't_umum', 't_resep', 't_online', 'retur_nilai', 'retur_n', 'void_n', 'void_nilai'];
    function jumlah(dari, sampai) {
      var o = {}; F.forEach(function (k) { o[k] = 0; });
      rek.forEach(function (r) { var t = String(r.id).slice(0, 10); if (t >= dari && t <= sampai) F.forEach(function (k) { o[k] += CC.angka(r[k]); }); });
      return o;
    }
    var kini = jumlah(R.dari, R.sampai), lalu = jumlah(R.dariLalu, R.sampaiLalu);
    function biaya(dari, sampai) {
      return CC.env.db.all('Pengeluaran').reduce(function (s, r) { var t = String(r.tanggal).slice(0, 10); return t >= dari && t <= sampai ? s + CC.angka(r.nominal) : s; }, 0);
    }
    var bKini = biaya(R.dari, R.sampai), bLalu = biaya(R.dariLalu, R.sampaiLalu);
    function kpi(nilai, nilaiLalu) { return { nilai: nilai, lalu: nilaiLalu, persen: CC.persen(nilai, nilaiLalu) }; }
    var rata = kini.trx ? kini.bersih / kini.trx : 0, rataL = lalu.trx ? lalu.bersih / lalu.trx : 0;
    var mar = kini.bersih ? kini.laba / kini.bersih * 100 : 0, marL = lalu.bersih ? lalu.laba / lalu.bersih * 100 : 0;
    var ringkas = {
      kotor: kpi(kini.kotor, lalu.kotor), bersih: kpi(kini.bersih, lalu.bersih), laba: kpi(kini.laba, lalu.laba),
      trx: kpi(kini.trx, lalu.trx), rata: kpi(Math.round(rata), Math.round(rataL)),
      margin: { nilai: Math.round(mar * 100) / 100, lalu: Math.round(marL * 100) / 100, selisih: Math.round((mar - marL) * 100) / 100 },
      pengeluaran: kpi(bKini, bLalu), labaBersih: kpi(kini.laba - bKini, lalu.laba - bLalu),
      retur: kpi(kini.retur_nilai, lalu.retur_nilai), returN: kini.retur_n, voidN: kini.void_n, voidNilai: kini.void_nilai
    };

    // Seri tren (Tahap 5): harian / mingguan / bulanan / tahunan — bawaan: harian ≤ 62 hari, selain itu bulanan
    var skala = ['hari', 'minggu', 'bulan', 'tahun'].indexOf(p.skala) > -1 ? p.skala : (R.hari <= 62 ? 'hari' : 'bulan');
    if (skala === 'hari' && R.hari > 92) skala = 'bulan';
    var seri = [], i, t, r, grup = {};
    function tambahKe(k, label, t) {
      var o = grup[k]; if (!o) { o = grup[k] = { k: k, label: label, kotor: 0, bersih: 0, laba: 0, trx: 0, masaDepan: t > hariIni }; seri.push(o); }
      var x = peta[t] || {}; o.kotor += CC.angka(x.kotor); o.bersih += CC.angka(x.bersih); o.laba += CC.angka(x.laba); o.trx += CC.angka(x.trx);
      if (t <= hariIni) o.masaDepan = false;
    }
    if (skala === 'tahun') {                                   // sampai 5 tahun terakhir (yang ada datanya) s.d. akhir rentang
      var yAkhir = +R.sampai.slice(0, 4), G = {};
      function nol(y) { return { k: String(y), label: String(y), kotor: 0, bersih: 0, laba: 0, trx: 0, masaDepan: false }; }
      Object.keys(peta).forEach(function (t) {
        var y = +t.slice(0, 4); if (t > R.sampai || y < yAkhir - 4) return;
        var g = G[y] = G[y] || nol(y), x = peta[t]; g.kotor += CC.angka(x.kotor); g.bersih += CC.angka(x.bersih); g.laba += CC.angka(x.laba); g.trx += CC.angka(x.trx);
      });
      if (!G[yAkhir]) G[yAkhir] = nol(yAkhir);
      seri = Object.keys(G).sort().map(function (k) { return G[k]; });
    } else {
      for (i = 0; i < R.hari; i++) {
        t = CC.tambahHari(R.dari, i);
        if (skala === 'hari') tambahKe(t, t, t);
        else if (skala === 'bulan') tambahKe(t.slice(0, 7), t.slice(0, 7), t);
        else {                                                  // minggu: Senin–Minggu
          var dow = (CC.dariTgl(t + ' 12:00').getUTCDay() + 6) % 7, senin = CC.tambahHari(t, -dow);
          tambahKe(senin, senin < R.dari ? R.dari : senin, t);
        }
      }
    }
    // Perbandingan periode: dibagi rata menjadi ≤ 7 kelompok (hari / minggu / bulan)
    var kel = R.hari <= 7 ? 1 : R.hari <= 62 ? 7 : 30, banding = [];
    for (i = 0; i < R.hari; i += kel) {
      var a = { k: kel === 1 ? CC.tambahHari(R.dari, i) : (kel === 7 ? 'M' : 'B') + (banding.length + 1), kini: 0, lalu: 0 };
      for (var j = i; j < Math.min(i + kel, R.hari); j++) {
        a.kini += CC.angka((peta[CC.tambahHari(R.dari, j)] || {}).bersih);
        a.lalu += CC.angka((peta[CC.tambahHari(R.dariLalu, j)] || {}).bersih);
      }
      banding.push(a);
    }
    var metode = [
      { id: 'qris', label: 'QRIS', nilai: kini.m_qris, n: kini.n_qris },
      { id: 'tunai', label: 'Tunai', nilai: kini.m_tunai, n: kini.n_tunai },
      { id: 'transfer', label: 'Transfer', nilai: kini.m_transfer, n: kini.n_transfer },
      { id: 'kartu', label: 'Kartu Debit/Kredit', nilai: kini.m_kartu, n: kini.n_kartu }
    ];
    var tipe = [{ id: 'umum', label: 'Umum & Grosir', n: kini.t_umum }, { id: 'resep', label: 'Resep Dokter', n: kini.t_resep }, { id: 'online', label: 'Pesanan Online', n: kini.t_online }];

    // Produk & kategori dari Rekap_Produk (bulanan)
    var bulanDari = R.dari.slice(0, 7), bulanSampai = R.sampai.slice(0, 7);
    var produk = {}, P = {}, K = {};
    CC.env.db.all('Produk').forEach(function (x) { P[x.id] = x; });
    CC.env.db.all('Kategori').forEach(function (x) { K[x.id] = x; });
    CC.env.db.all('Rekap_Produk').forEach(function (x) {
      var b = String(x.bulan).slice(0, 7); if (b < bulanDari || b > bulanSampai) return;
      var o = produk[x.produk_id] = produk[x.produk_id] || { id: x.produk_id, qty: 0, omzet: 0, laba: 0 };
      o.qty += CC.angka(x.qty); o.omzet += CC.angka(x.omzet); o.laba += CC.angka(x.laba);
    });
    var daftarP = Object.keys(P).filter(function (id) { return CC.bool(P[id].aktif); }).map(function (id) {
      var x = produk[id] || { id: id, qty: 0, omzet: 0, laba: 0 }, pr = P[id];
      return { id: id, nama: pr.nama, foto: pr.foto_url, satuan: pr.satuan_dasar, qty: x.qty, omzet: x.omzet, laba: x.laba, kategori: (K[pr.kategori_id] || {}).nama || '-' };
    });
    var terlaris = daftarP.slice().sort(function (a, b) { return b.omzet - a.omzet; }).slice(0, 5);
    var kurangLaku = daftarP.slice().sort(function (a, b) { return a.qty - b.qty || a.omzet - b.omzet; }).slice(0, 4);
    var kat = {};
    daftarP.forEach(function (x) { var k = kat[x.kategori] = kat[x.kategori] || { label: x.kategori, omzet: 0 }; k.omzet += x.omzet; });
    var kategori = Object.keys(kat).map(function (k) { return kat[k]; }).sort(function (a, b) { return b.omzet - a.omzet; });

    // Peringatan stok & kedaluwarsa
    var menipis = CC.env.db.all('Produk').filter(function (x) { return CC.bool(x.aktif) && CC.angka(x.stok_min) > 0 && CC.angka(x.stok) <= CC.angka(x.stok_min); })
      .map(function (x) { return { id: x.id, nama: x.nama, stok: CC.angka(x.stok), min: CC.angka(x.stok_min), satuan: x.satuan_dasar, foto: x.foto_url }; })
      .sort(function (a, b) { return a.stok / (a.min || 1) - b.stok / (b.min || 1); });
    var hampirED = CC.env.db.all('Batch').filter(function (b) { return CC.angka(b.sisa) > 0 && b.ed; }).map(function (b) {
      var sisaHari = CC.selisihHari(hariIni, String(b.ed).slice(0, 10)), pr = P[b.produk_id] || {};
      return { id: b.id, produk: pr.nama || b.produk_id, batch: b.no_batch, ed: String(b.ed).slice(0, 10), hari: sisaHari, sisa: CC.angka(b.sisa), satuan: pr.satuan_dasar,
        level: sisaHari <= 0 ? 'kedaluwarsa' : sisaHari <= 30 ? 'h30' : sisaHari <= 60 ? 'h60' : 'h90' };
    }).filter(function (b) { return b.hari <= 90; }).sort(function (a, b) { return a.hari - b.hari; });

    // Kasir aktif (shift terbuka)
    var U = {}; CC.env.db.all('Pengguna').forEach(function (u) { U[u.id] = u; });
    var kasirAktif = CC.env.db.all('Shift').filter(function (s) { return s.status === 'buka'; }).map(function (s) {
      var u = U[s.kasir_id] || {};
      return { id: s.kasir_id, nama: u.nama || s.kasir_nama, sebutan: u.sebutan || CC.PERAN_LABEL[u.peran] || '', foto: u.foto_url || '', inisial: CC.inisial(u.nama || s.kasir_nama), buka: s.buka, trx: CC.angka(s.trx), omzet: CC.angka(s.omzet) };
    }).sort(function (a, b) { return String(b.buka).localeCompare(String(a.buka)) || a.nama.localeCompare(b.nama); });

    return {
      rentang: R, ringkas: ringkas, seri: seri, skalaSeri: skala, banding: banding, kelompokBanding: kel,
      metode: metode, tipe: tipe, terlaris: terlaris, kurangLaku: kurangLaku, kategori: kategori,
      bulanProduk: bulanDari === bulanSampai ? bulanDari : bulanDari + '–' + bulanSampai,
      menipis: menipis.slice(0, 8), jumlahMenipis: menipis.length, hampirED: hampirED.slice(0, 8), jumlahHampirED: hampirED.length,
      kasirAktif: kasirAktif, hutang: CC.hutang_ ? CC.hutang_() : null, piutang: CC.piutang_ ? (function (x) { return { total: x.total, n: x.n, lewat: x.lewat, dekat: x.dekat }; })(CC.piutang_()) : null, diperbarui: CC.waktuStr(),
      tagihan: CC.infoTagihan_ ? CC.infoTagihan_() : []                              // v1.7.0: satu baris per tagihan untuk info bergulir
    };
  }
});
