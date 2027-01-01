/* =====================================================================
 * ALAMIN POS — Pengaturan › Monitoring Sistem
 * Memantau kinerja (server & perangkat ini), kuota Google, dan database.
 * ===================================================================== */
var Monitoring = (function () {
  var WARNA = { aman: 'sukses', waspada: 'waspada', kritis: 'bahaya', info: 'info' };
  var LABEL = { aman: 'Aman', waspada: 'Waspada', kritis: 'Kritis', info: 'Info' };
  function fmtSatuan(v, s) { return s === 'byte' ? Fmt.byte(v) : s === 'detik' ? (v >= 60 ? Fmt.angka(v / 60, 1) + ' mnt' : Fmt.angka(v) + ' dtk') : Fmt.angka(v) + (s ? ' ' + s : ''); }
  function meter(k) {
    return '<div class="meter"><div class="atas-m"><b>' + esc(k.label) + '</b><span>' + fmtSatuan(k.pakai, k.satuan) + (k.batas ? ' / ' + fmtSatuan(k.batas, k.satuan) : '') + '</span></div>' +
      (k.persen != null ? '<div class="bar ' + WARNA[k.status] + '"><i style="width:' + Math.min(100, Math.max(1, k.persen)) + '%"></i></div>' : '') +
      '<div style="display:flex;justify-content:space-between;gap:10px" class="mini"><span class="redup">' + esc(k.ket) + '</span>' +
      (k.persen != null ? '<span class="chip ' + WARNA[k.status] + '" style="height:22px">' + ik(k.status === 'aman' ? 'circle-check' : 'triangle-alert', 's') + Fmt.angka(k.persen, 1) + '%</span>' : '') + '</div></div>';
  }
  /* v1.21.0: arti kode penolakan dalam bahasa sehari-hari; [penjelasan, wajar?] */
  var SEBAB = {
    AUTH_REQUIRED: ['Sesi masuk berakhir, pengguna diminta masuk lagi', 1], AUTH: ['PIN, sandi, atau akun Google tidak cocok', 1], LOCKED: ['Terlalu banyak salah PIN, dikunci sementara', 1],
    VALIDATION: ['Isian belum lengkap atau tidak cocok', 1], FORBIDDEN: ['Akun tidak punya izin untuk itu', 1], NOT_FOUND: ['Datanya sudah tidak ada', 1], CONFLICT: ['Data baru saja diubah akun lain', 1], SERVER_BUSY: ['Server sibuk sesaat, dicoba ulang otomatis', 1],
    STOK_KURANG: ['Stok tidak cukup saat membayar', 1], SHIFT_TERBUKA: ['Shift masih terbuka', 1], NONAKTIF: ['Akun atau data sudah dinonaktifkan', 1], NOT_REGISTERED: ['Akun Google belum terdaftar', 1], HARGA_KOSONG: ['Obat belum punya harga', 1], BILL_LUNAS: ['Tagihan sudah lunas', 1], PERANGKAT_PENUH: ['Batas jumlah perangkat tercapai', 1],
    AI_GAGAL: ['Foto faktur gagal dibaca', 1], AI_KUOTA: ['Jatah baca foto faktur habis', 1], AI_KUNCI: ['Kunci Gemini ditolak', 0], AI_BELUM: ['Kunci Gemini belum diisi', 1],
    FOTO_GAGAL: ['Foto dari internet tidak bisa diambil', 1], FOTO_BELUM: ['Cari foto dicoba sebelum kuncinya diisi', 1], FOTO_KUOTA: ['Jatah pencarian foto habis', 1], FOTO_KUNCI: ['Kunci pencari foto ditolak', 0], CONFIG: ['Pemasangan server belum lengkap', 0], SERVER: ['Kerusakan tidak terduga', 0], LAIN: ['Lain-lain', 1]
  };
  function kartuSebab(K) {
    if (!K.galat) return ''; var S = K.sebab, ada = (S || []).reduce(function (a, x) { return a + x.n; }, 0), sisa = K.galat - ada;
    if (!S) return '<div class="pemisah"></div><p class="mini redup">Penyebab galat tampil setelah server diperbarui ke V.0.16.</p>';
    return '<div class="pemisah"></div><div class="mini redup tebal" style="margin-bottom:6px">PENYEBAB GALAT</div><div class="daftar">' + S.slice(0, 8).map(function (x) {
      var i = SEBAB[x.kode] || [x.pesan || 'Ditolak server', 1];
      return '<div class="daftar-i" style="padding:8px 0;align-items:flex-start"><div class="tengah"><b class="kecil">' + esc(i[0]) + '</b><div class="mini redup" style="white-space:normal"><code class="kode">' + esc(x.aksi) + '</code> · ' + x.n + '× · terakhir ' + esc(x.jam) + (x.pesan && x.kode !== 'AUTH_REQUIRED' && x.pesan !== i[0] ? '<br>“' + esc(x.pesan) + '”' : '') + '</div></div><span class="chip ' + (i[1] ? 'sukses' : 'bahaya') + '" style="height:22px">' + (i[1] ? 'Wajar' : 'Perlu dilihat') + '</span></div>';
    }).join('') + '</div>' + (sisa > 0 ? '<p class="mini redup" style="margin-top:6px">' + Fmt.angka(sisa) + ' galat lainnya terjadi sebelum pembaruan, jadi penyebabnya tidak tercatat.</p>' : '');
  }
  function rata(arr) { return arr.length ? Math.round(arr.reduce(function (s, x) { return s + x; }, 0) / arr.length) : null; }
  function median(arr) { var a = arr.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : null; }

  function render(ctx, w) {
    return Q('monitor.data', {}, { ttl: 15000 }).then(function (d) {
      if (ctx.basi()) return;
      var buruk = d.kuota.filter(function (k) { return k.status === 'kritis'; }).length, waspada = d.kuota.filter(function (k) { return k.status === 'waspada'; }).length;
      if (d.statusKinerja === 'kritis') buruk++; if (d.statusKinerja === 'waspada') waspada++;
      if (d.database.hilang.length) buruk++;
      var st = buruk ? 'kritis' : waspada || d.galat.length ? 'waspada' : 'aman';
      var judulSt = { aman: 'Sistem sehat', waspada: 'Perlu perhatian', kritis: 'Ada masalah yang perlu ditangani' }[st];
      var K = d.kinerja, navMs = Kinerja.nav.map(function (n) { return n.ms; }), apiMs = Kinerja.panggilan.map(function (p) { return p.total; });
      var navCache = Kinerja.nav.length ? Math.round(Kinerja.nav.filter(function (n) { return n.cache; }).length / Kinerja.nav.length * 100) : null;
      var koneksi = navigator.connection ? (navigator.connection.effectiveType || '').toUpperCase() + (navigator.connection.downlink ? ' · ' + navigator.connection.downlink + ' Mbps' : '') : 'tidak diketahui';
      w.innerHTML =
        '<div class="kepala-hal"><div><h2>Monitoring Sistem</h2><p>Pantau kecepatan aplikasi, kuota Google, dan ukuran database. Diperbarui ' + esc(d.diperbarui.slice(11)) + ' WIB.</p></div>' +
        '<div class="aksi"><button class="btn" data-aksi="uji">' + ik('zap', 's') + 'Uji kecepatan</button><button class="btn" data-aksi="segar">' + ik('refresh-cw', 's') + 'Segarkan</button></div></div>' +
        '<div class="kartu" style="margin-bottom:var(--gap)"><div class="status-besar"><span class="bulat" style="background:var(--' + WARNA[st] + '-l);color:var(--' + WARNA[st] + ')">' + ik(st === 'aman' ? 'shield-check' : 'triangle-alert', 'l') + '</span>' +
        '<div style="flex:1;min-width:0"><h3>' + judulSt + '</h3><div class="redup kecil">' + esc(d.akun.label || '') + (d.akun.email ? ' · ' + esc(d.akun.email) : '') + ' · Aplikasi v' + esc(d.versi) + ' · Skema database v' + d.skema + ' · Tahap ' + d.tahap + '</div></div>' +
        (d.mode === 'demo' ? '<span class="chip p">Mode demo</span>' : '<span class="chip sukses"><span class="titik"></span>Terhubung ke Apps Script</span>') + '</div>' +
        (d.catatan ? '<div class="mini redup" style="margin-top:10px">' + esc(d.catatan) + '</div>' : '') + '</div>' +
        '<div class="grid g-2">' +
        '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('server', 's') + ' Kinerja server</h3><div class="sub">Google Apps Script, sejak 00:00 hari ini</div></div>' +
        (d.statusKinerja ? '<span class="chip ' + WARNA[d.statusKinerja] + '">' + LABEL[d.statusKinerja] + '</span>' : '') + '</div>' +
        '<div class="stat-mini"><div><small>Panggilan API</small><b>' + Fmt.angka(K.panggilan) + '</b></div><div><small>Rata-rata waktu</small><b>' + (K.rataMs == null ? '–' : Fmt.angka(K.rataMs) + ' ms') + '</b></div>' +
        '<div><small>95% selesai dalam</small><b>' + (K.p95Ms == null ? '–' : Fmt.angka(K.p95Ms) + ' ms') + '</b></div><div><small>Dilayani dari cache</small><b>' + (K.cacheHitPersen == null ? '–' : K.cacheHitPersen + '%') + '</b></div>' +
        '<div><small>Lambat (&gt; 5 dtk)</small><b>' + Fmt.angka(K.lambat) + '</b></div><div><small>Galat</small><b style="color:' + (K.galat ? 'var(--bahaya)' : 'inherit') + '">' + Fmt.angka(K.galat) + '</b></div></div>' +
        (K.perAksi && K.perAksi.length ? '<div class="pemisah"></div><div class="mini redup tebal" style="margin-bottom:6px">AKSI TERBANYAK</div><div class="daftar">' + K.perAksi.slice(0, 6).map(function (a) {
          return '<div class="daftar-i" style="padding:7px 0"><code class="kode">' + esc(a.aksi) + '</code><span class="tengah"></span><span class="mini redup angka">' + Fmt.angka(a.n) + '×</span><b class="mini angka" style="min-width:64px;text-align:right">' + Fmt.angka(a.rataMs) + ' ms</b></div>';
        }).join('') + '</div>' : '') + kartuSebab(K) + '</div>' +
        '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('monitor', 's') + ' Perangkat ini</h3><div class="sub">Kecepatan yang dirasakan pengguna</div></div></div>' +
        '<div class="stat-mini"><div><small>Pindah menu (rata-rata)</small><b>' + (rata(navMs) == null ? '–' : Fmt.angka(rata(navMs)) + ' ms') + '</b></div>' +
        '<div><small>Menu tampil instan</small><b>' + (navCache == null ? '–' : navCache + '%') + '</b></div>' +
        '<div><small>Panggilan API (median)</small><b>' + (median(apiMs) == null ? '–' : Fmt.angka(median(apiMs)) + ' ms') + '</b></div>' +
        '<div><small>Jaringan</small><b style="font-size:1rem">' + esc(navigator.onLine === false ? 'Offline' : koneksi) + '</b></div>' +
        '<div><small>Penyimpanan peramban</small><b style="font-size:1rem" id="mSimpan">…</b></div>' +
        '<div><small>Mode offline (service worker)</small><b style="font-size:1rem">' + (navigator.serviceWorker && navigator.serviceWorker.controller ? 'Aktif' : 'Belum aktif') + '</b></div></div>' +
        '<div id="hasilUji"></div>' +
        '<div class="mini redup" style="margin-top:12px">Target: pindah ke menu yang pernah dibuka &lt; 150 ms tanpa menunggu server (gas-scale-turbo2).</div></div>' +
        '</div>' +
        '<div class="grid g-2" style="margin-top:var(--gap)">' +
        '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('gauge', 's') + ' Kuota & batas Google</h3><div class="sub">' + esc(d.akun.label || '') + '</div></div></div>' + d.kuota.map(meter).join('') + '</div>' +
        '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('database', 's') + ' Database (Google Sheets)</h3><div class="sub">' + Fmt.angka(d.database.totalBaris) + ' baris data di ' + d.database.tabel.length + ' tab</div></div>' +
        (d.database.url ? '<a class="btn kecil" href="' + esc(d.database.url) + '" target="_blank" rel="noopener">' + ik('external-link', 's') + 'Buka</a>' : '') + '</div>' +
        '<div class="cad-status ' + (d.cadangan && d.cadangan.waktu ? 'sukses' : 'waspada') + '" style="margin-bottom:12px">' + ik(d.cadangan && d.cadangan.waktu ? 'circle-check' : 'triangle-alert', 's') + '<div><b>' +
          (d.cadangan && d.cadangan.waktu ? 'Cadangan terakhir: ' + esc(Fmt.tgl(d.cadangan.waktu.slice(0, 10))) + ' ' + esc(d.cadangan.waktu.slice(11, 16)) : 'Belum ada cadangan database') + '</b><small>' +
          (d.arsipBatas ? 'Data sebelum ' + esc(Fmt.tgl(d.arsipBatas)) + ' sudah diarsipkan · ' : '') + '<a href="#/pengaturan/data" style="text-decoration:underline">Kelola cadangan & arsip</a></small></div></div>' +
        (d.database.hilang.length ? '<div class="panduan" style="border-color:var(--bahaya);margin-bottom:12px;color:var(--bahaya)">' + ik('circle-alert', 's') + ' Tab belum ada: <b>' + d.database.hilang.map(esc).join(', ') + '</b>. Jalankan <code>migrasiSkema()</code> di editor Apps Script.</div>' : '') +
        '<div class="tabel-wadah" style="max-height:380px;overflow:auto"><table class="tabel"><thead><tr><th>Tab</th><th class="num">Baris</th><th class="num">Sel</th><th style="width:30%">Porsi sel</th></tr></thead><tbody>' +
        d.database.tabel.map(function (t) {
          return '<tr><td><b class="kecil">' + esc(t.nama) + '</b>' + (t.besar ? ' <span class="chip" style="height:20px;font-size:.7rem">tumbuh</span>' : '') + (t.dikenal ? '' : ' <span class="chip waspada" style="height:20px;font-size:.7rem">tak dikenal</span>') + '</td>' +
            '<td class="num angka">' + Fmt.angka(t.baris) + '</td><td class="num angka redup">' + Fmt.angka(t.sel) + '</td><td><div class="bar"><i style="width:' + Math.max(1, t.sel / (d.database.totalSel || 1) * 100).toFixed(1) + '%"></i></div></td></tr>';
        }).join('') + '</tbody></table></div></div></div>' +
        '<div class="grid g-2" style="margin-top:var(--gap)">' +
        '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('circle-alert', 's') + ' Galat terakhir</h3><div class="sub">20 kejadian terakhir (token & ID panjang disamarkan)</div></div></div>' +
        (d.galat.length ? '<div class="daftar">' + d.galat.slice(0, 8).map(function (g) { return '<div class="daftar-i" style="align-items:flex-start"><span class="chip bahaya" style="height:22px">' + esc(g.waktu.slice(11, 16)) + '</span><div class="tengah"><code class="kode">' + esc(g.aksi) + '</code><div class="mini redup" style="white-space:normal">' + esc(g.pesan) + '</div></div></div>'; }).join('') + '</div>'
          : '<div class="kosong kecil">' + ik('circle-check') + 'Tidak ada galat tercatat.</div>') +
        '<div class="pemisah"></div><div class="mini redup tebal" style="margin-bottom:6px">PEMICU OTOMATIS</div>' +
        (d.pemicu.length ? d.pemicu.map(function (p) { return '<div class="daftar-i" style="padding:6px 0"><code class="kode">' + esc(p.fungsi) + '</code><span class="tengah"></span><span class="chip sukses" style="height:22px">tiap 5 menit</span></div>'; }).join('') : '<div class="kecil" style="color:var(--waspada)">' + ik('triangle-alert', 's') + ' Tidak ada pemicu. Jalankan setupAplikasi() lagi.</div>') +
        '<div class="mini redup" style="margin-top:6px">Cache data versi <code class="kode">' + esc(d.cache.versiData || '-') + '</code> · hangatkan otomatis: ' + esc(d.cache.keepWarm || '-') + '</div></div>' +
        '<div class="kartu"><h3 style="margin-bottom:10px">' + ik('info', 's') + ' Apa yang harus dilakukan?</h3><ul class="kecil" style="padding-left:18px;display:flex;flex-direction:column;gap:8px">' +
        '<li><b>Sel spreadsheet &gt; 70%</b>: arsipkan transaksi tahun lalu ke spreadsheet arsip (fitur arsip disiapkan di Tahap 5). Batas Google 10 juta sel per file.</li>' +
        '<li><b>Rata-rata waktu server &gt; 1,5 detik</b>: tekan <i>Data &amp; Cadangan › Segarkan cache</i>. Jika tetap lambat, periksa tab yang paling besar.</li>' +
        '<li><b>Waktu pemicu mendekati batas</b> (akun gmail 90 menit/hari): jalankan <code>matikanPemicu()</code> di editor. Aplikasi tetap jalan, hanya sedikit lebih lambat saat pertama dibuka.</li>' +
        '<li><b>Kuota email/UrlFetch habis</b>: notifikasi otomatis tertunda sampai esok hari (reset harian Google).</li>' +
        '<li><b>Mengedit data langsung di Google Sheets</b>: perubahan terlihat setelah ≤ 1 jam, atau segera setelah <i>Segarkan cache</i>.</li></ul></div>' +
        '</div>';
      if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { var x = $('#mSimpan', w); if (x) x.textContent = Fmt.byte(e.usage) + ' dari ' + Fmt.byte(e.quota); });
      else $('#mSimpan', w).textContent = 'tidak diketahui';
      ctx.aksi('segar', function (e, t) {
        Form.sibuk(t, true, 'Memuat…');
        API.panggil('monitor.data', { segar: true }).then(function (x) { Data.c[Data.kunci('monitor.data', {})] = { d: x, t: Date.now(), h: hashData(x) }; Router.muatUlang(); })
          .catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
      });
      ctx.aksi('uji', function (e, t) {
        Form.sibuk(t, true, 'Menguji…');
        var hasil = [], i = 0;
        (function satu() {
          var t0 = performance.now();
          API.panggil('monitor.ping', {}, { diam: true, lengkap: true }).then(function (r) {
            hasil.push({ total: performance.now() - t0, server: r.ms });
            if (++i < 5) return satu();
            Form.sibuk(t, false);
            var tot = hasil.map(function (h) { return h.total; }), srv = hasil.map(function (h) { return h.server || 0; });
            var m = median(tot), nilai = m < 800 ? ['sukses', 'Cepat'] : m < 2000 ? ['waspada', 'Wajar'] : ['bahaya', 'Lambat'];
            $('#hasilUji', w).innerHTML = '<div class="panduan" style="margin-top:12px"><b>' + ik('zap', 's') + ' Uji 5× panggilan:</b> median <b>' + Fmt.angka(m) + ' ms</b> (tercepat ' + Fmt.angka(Math.min.apply(null, tot)) +
              ' ms). Waktu kerja server ±' + Fmt.angka(median(srv)) + ' ms; sisanya perjalanan jaringan ke Google. <span class="chip ' + nilai[0] + '">' + nilai[1] + '</span></div>';
          }).catch(function (er) { Form.sibuk(t, false); Toast.galat(er.message); });
        })();
      });
    });
  }
  return { render: render };
})();
