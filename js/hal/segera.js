/* =====================================================================
 * ALAMIN POS — Halaman modul yang dibangun pada tahap berikutnya
 * Menjelaskan apa yang akan ada di menu ini (sesuai PRD), bukan layar kosong.
 * ===================================================================== */
(function () {
  var RENCANA = {
    kasir: ['Grid produk bergambar, cari nama dagang/zat aktif, scan barcode (kamera & scanner USB)', 'Multi-satuan (Tablet/Strip/Box) dengan potong stok otomatis FEFO',
      'Bayar Tunai (kalkulator kembalian), QRIS, Transfer, Kartu', 'Simpan Tagihan, Billing List, Split Bill, input nominal Custom', 'Mode resep: data pasien & dokter, obat golongan khusus wajib data resep',
      'Tetap jalan saat offline — transaksi tersimpan di perangkat lalu disinkronkan', 'Cetak struk thermal 58/80 mm, kirim struk via WhatsApp', 'Pintasan F1–F5 & Esc di desktop, keranjang bottom-sheet di HP', 'Tutup shift & hitung laci kasir'],
    library: ['Daftar produk dengan foto, kategori berinisial, harga jual per satuan', 'Tambah/ubah/nonaktifkan produk & unggah foto kemasan', 'Kategori, satuan konversi, dan produk favorit'],
    cekstok: ['Cari obat cepat: nama dagang, zat aktif, barcode, atau nomor rak', 'Sisa stok per satuan & tanggal kedaluwarsa terdekat', 'Harga jual (tanpa harga modal — khusus Owner)'],
    inventori: ['Stok per batch & tanggal kedaluwarsa (FEFO)', 'Barang masuk dengan nomor batch & ED', 'Kartu stok per produk & stok opname tercatat siapa dan kapan', 'Peringatan stok minimum dan kedaluwarsa H-90/H-60/H-30'],
    pelanggan: ['Data pelanggan & pasien resep rutin', 'Riwayat kunjungan & pembelian', 'Persetujuan notifikasi WhatsApp'],
    supplier: ['Data PBF & faktur pembelian', 'Pengingat jatuh tempo pembayaran', 'Retur pembelian per batch', 'Surat Pesanan (SP) resmi ber-QR untuk ditandatangani apoteker (gas-doc-engine)'],
    pengeluaran: ['Catat biaya harian: listrik, gaji, kantong obat, belanja stok', 'Rekap per kategori untuk laba bersih yang akurat'],
    laporan: ['Laporan penjualan, transaksi, faktur, shift, stok, kedaluwarsa, dan retur', 'Filter tanggal, kasir, kategori, metode bayar', 'Unduh Excel & PDF', 'Laporan bulanan obat golongan khusus ber-QR (gas-doc-engine)', 'Cadangan otomatis & arsip tahunan'],
    riwayat: ['Riwayat struk per shift', 'Cetak ulang & kirim struk via WhatsApp', 'Void transaksi dengan PIN Owner']
  };
  var TAHAP = { 2: 'Offline-first & Master Barang', 3: 'Kasir, Struk & Printer', 4: 'Supplier, Pelanggan, Pengeluaran & Riwayat', 5: 'Dashboard lengkap & Laporan' };
  Router.daftar('segera', {
    judul: 'Segera hadir',
    render: function (ctx) {
      var m = ctx.menu, poin = RENCANA[m.id] || [];
      ctx.el.innerHTML = '<div class="kartu segera-kartu"><div class="ikon-besar">' + ik(m.ikon, 'xl') + '</div>' +
        '<span class="chip p">Tahap ' + m.tahap + ' · ' + esc(TAHAP[m.tahap] || '') + '</span><h2 style="margin-top:12px">' + esc(m.judul) + '</h2>' +
        '<p class="redup" style="margin-top:6px">Menu ini sudah disiapkan di struktur aplikasi dan database, dan akan diisi pada Tahap ' + m.tahap + '. Yang akan tersedia:</p>' +
        '<ul>' + poin.map(function (p) { return '<li>' + ik('circle-check', 's') + '<span>' + esc(p) + '</span></li>'; }).join('') + '</ul>' +
        (Sesi.me.peran === 'owner' ? '<div style="margin-top:24px"><a class="btn utama" href="#/dashboard">' + ik('layout-dashboard', 's') + 'Kembali ke Dashboard</a></div>' : '') + '</div>';
    }
  });
})();
