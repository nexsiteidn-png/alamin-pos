/* =====================================================================
 * ALAMIN POS — Skema Database (BERSAMA: server, demo, uji)
 * Satu sumber kebenaran untuk nama tab & kolom Google Sheets.
 * Aturan migrasi (gas-migrasi-database): kolom & tab HANYA ditambah, tidak pernah
 * dihapus/diubah urutannya. Kolom baru selalu ditaruh di belakang.
 * Naikkan SKEMA_VERSI setiap ada perubahan, lalu jalankan migrasiSkema() di editor.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.SKEMA_VERSI = 11;   // v11 (1.13.0): sumber PBF per produk · v10 (1.10.0): batas perangkat per akun · v9 (1.9.0): sebutan & nama panggilan pengguna · v8 (1.7.0): izin per pengguna, Push_Langganan, Sinkron_Masuk · v7 (Tahap 7): harga jenjang & golongan, lokasi Gudang/Etalase + Mutasi_Stok, Piutang, Bayar_Piutang, Buku_Kas · v6 (Tahap 6): Surat_Pesanan + kolom antrean notifikasi · v2 (Tahap 2): Opname & Laporan_Stok · v3 (Tahap 3): Kas_Shift, Tagihan, kolom kasir · v4 (Tahap 4): Bayar_Faktur, void & retur · v5 (1.3.1): foto faktur + Alias_Produk

// teks: kolom yang diformat teks '@' agar nol di depan (HP, kode, barcode) tidak hilang.
// besar: tab yang terus bertambah (tidak dimuat utuh ke cache; hanya ditambah di ujung).
CC.SKEMA = {
  Pengaturan: { kolom: ['id', 'nilai', 'keterangan'], teks: ['id', 'nilai'] },
  Pengguna: { kolom: ['id', 'email', 'username', 'nama', 'peran', 'foto_url', 'aktif', 'login_terakhir', 'dibuat',
    'izin', 'sebutan', 'panggilan', 'batas_perangkat'], teks: ['username', 'izin', 'sebutan', 'panggilan'] },                                               // v8: akses tambahan kasir, dipisah koma
  Kategori: { kolom: ['id', 'nama', 'inisial', 'warna', 'urutan', 'aktif'] },
  Produk: {
    kolom: ['id', 'kode', 'barcode', 'nama', 'zat_aktif', 'kategori_id', 'golongan', 'satuan_dasar', 'hpp', 'harga_jual',
      'stok', 'rak', 'stok_min', 'foto_url', 'favorit', 'wajib_resep', 'aktif', 'dibuat', 'diubah',
      'pbf_id'],                                                                        // v11: sumber PBF (supplier terakhir)
    teks: ['kode', 'barcode', 'rak']
  },
  Satuan_Konversi: { kolom: ['id', 'produk_id', 'satuan', 'isi', 'harga_jual', 'barcode', 'urutan',
    'jenjang', 'harga_gol'], teks: ['barcode'] },                                     // v7: jenjang = [[min qty, harga]] (JSON) · harga_gol = {golongan: harga} (JSON)
  Batch: { kolom: ['id', 'produk_id', 'no_batch', 'ed', 'jumlah_awal', 'sisa', 'tgl_masuk', 'supplier_id', 'faktur_id', 'hpp', 'outlet',
    'lokasi'], teks: ['no_batch'] },                                                    // v7: gudang / etalase (kosong = etalase, data lama)
  Transaksi: {
    kolom: ['id', 'no_struk', 'waktu', 'kasir_id', 'kasir_nama', 'tipe', 'pelanggan_id', 'pelanggan_nama', 'metode', 'subtotal',
      'diskon', 'pajak', 'biaya', 'total', 'bayar', 'kembali', 'hpp_total', 'item', 'status', 'shift_id', 'catatan',
      'client_id', 'perangkat', 'outlet', 'sinkron_pada', 'alasan_void', 'void_oleh',
      'rincian', 'tandai', 'split_dari', 'tagihan_id', 'ref_bayar',                      // v3
      'void_waktu', 'diperiksa'],                                                         // v4
    teks: ['no_struk', 'client_id'], besar: true
  },
  Detail_Transaksi: {
    kolom: ['id', 'transaksi_id', 'no_struk', 'waktu', 'produk_id', 'nama', 'satuan', 'isi', 'qty', 'harga', 'diskon', 'subtotal', 'hpp', 'batch_alokasi', 'catatan',
      'golongan', 'aturan_pakai'],                                                        // v3
    teks: ['no_struk'], besar: true
  },
  Rekap_Harian: {
    kolom: ['id', 'trx', 'item', 'kotor', 'diskon', 'pajak', 'biaya', 'bersih', 'hpp', 'laba', 'm_tunai', 'm_qris', 'm_transfer', 'm_kartu',
      'n_tunai', 'n_qris', 'n_transfer', 'n_kartu', 't_umum', 't_resep', 't_online', 'void_n', 'void_nilai', 'diubah',
      'retur_n', 'retur_nilai', 'retur_hpp',                                             // v4
    'm_piutang', 'n_piutang']                                                          // v7
  },
  Rekap_Produk: { kolom: ['id', 'bulan', 'produk_id', 'qty', 'omzet', 'hpp', 'laba', 'trx'] },
  Pelanggan: { kolom: ['id', 'nama', 'hp', 'alamat', 'kategori', 'catatan', 'wa_optin', 'kunjungan_terakhir', 'dibuat',
    'n_trx', 'total_belanja', 'aktif',                                                  // v4
    'tempo_hari'], teks: ['hp'] },                                                      // v7: tempo piutang (kosong = bawaan pengaturan)
  Resep: { kolom: ['id', 'transaksi_id', 'pasien', 'alamat', 'hp', 'dokter', 'tanggal', 'obat', 'aturan_pakai', 'dibuat_oleh', 'no_struk', 'no_resep', 'khusus'],
    teks: ['hp', 'no_struk', 'no_resep'], besar: true },
  Pengeluaran: { kolom: ['id', 'tanggal', 'kategori', 'nominal', 'keterangan', 'metode', 'pencatat', 'outlet', 'ref', 'diubah'] },   // v4: ref = Kas_Shift (kas laci)
  Supplier: { kolom: ['id', 'kode', 'nama', 'alamat', 'hp', 'email', 'npwp', 'tempo_hari', 'catatan', 'aktif'], teks: ['kode', 'hp', 'npwp'] },
  Faktur_Pembelian: {
    kolom: ['id', 'no_faktur', 'supplier_id', 'tanggal', 'jatuh_tempo', 'subtotal', 'diskon', 'ppn', 'total', 'status_bayar', 'dibayar', 'catatan', 'dibuat_oleh',
      'retur', 'rincian', 'ref_stok', 'diubah',                                           // v4: rincian = baris barang (JSON)
      'foto', 'sumber'],                                                                  // v5: foto = ID berkas Drive (JSON), sumber = manual / foto
    teks: ['no_faktur']
  },
  // v5: padanan nama barang di faktur PBF → produk (dipelajari setiap faktur dari foto disimpan)
  Alias_Produk: { kolom: ['id', 'supplier_id', 'nama_faktur', 'produk_id', 'satuan', 'n', 'diperbarui'], teks: ['nama_faktur'] },
  Retur: { kolom: ['id', 'jenis', 'referensi', 'tanggal', 'produk_id', 'batch_id', 'qty', 'alasan', 'nilai', 'layak_jual', 'pencatat',
    'kode', 'transaksi_id', 'supplier_id', 'faktur_id', 'produk_nama', 'satuan', 'qty_satuan', 'hpp', 'metode', 'shift_id', 'client_id'], teks: ['referensi', 'kode'] },   // v4
  Log_Stok: { kolom: ['id', 'waktu', 'produk_id', 'batch_id', 'jenis', 'qty', 'saldo', 'referensi', 'pelaku', 'catatan', 'outlet'], teks: ['referensi'], besar: true },
  Diskon: { kolom: ['id', 'nama', 'jenis', 'nilai', 'aktif', 'berlaku', 'min_belanja', 'kategori_id'] },   // berlaku: transaksi / item
  Pajak: { kolom: ['id', 'nama', 'jenis', 'nilai', 'aktif'] },
  Biaya_Tambahan: { kolom: ['id', 'nama', 'jenis', 'nilai', 'aktif', 'berlaku', 'bisa_ubah'] },     // berlaku: manual / semua / resep / online
  Shift: {
    kolom: ['id', 'kasir_id', 'kasir_nama', 'buka', 'tutup', 'modal_awal', 'trx', 'omzet', 'tunai_sistem', 'tunai_fisik', 'selisih', 'non_tunai', 'catatan', 'status',
      'rincian', 'kas_masuk', 'kas_keluar', 'ditutup_oleh', 'client_id', 'tandai',
      'setor_kas']                                                                      // v7: uang laci yang diserahkan ke Kas apotek saat tutup shift
  },
  Antrean_Notif: { kolom: ['id', 'kanal', 'tujuan', 'pesan', 'status', 'percobaan', 'dibuat', 'dikirim', 'galat',
    'nama', 'subjek', 'html', 'event', 'ref', 'diambil', 'respon'], teks: ['tujuan'] },                                // v6
  Log_Audit: { kolom: ['id', 'waktu', 'pelaku', 'aksi', 'ringkasan'], besar: true },
  // ---- v2 (Tahap 2) ----
  Opname: { kolom: ['id', 'tanggal', 'pelaku', 'item_dihitung', 'item_selisih', 'nilai_selisih', 'catatan'] },
  Laporan_Stok: {
    kolom: ['id', 'waktu', 'produk_id', 'produk_nama', 'pelapor_id', 'pelapor', 'jenis', 'catatan', 'status', 'ditangani_oleh', 'ditangani_pada', 'client_id'],
    teks: ['client_id']
  },
  // ---- v3 (Tahap 3) ----
  Kas_Shift: { kolom: ['id', 'shift_id', 'waktu', 'jenis', 'kategori', 'nominal', 'keterangan', 'pelaku', 'client_id'], teks: ['client_id'] },
  Tagihan: { kolom: ['id', 'nama', 'tipe', 'pelanggan_nama', 'item', 'total', 'data', 'dibuat', 'dibuat_oleh', 'diubah', 'status', 'client_id'], teks: ['client_id'] },
  // ---- v4 (Tahap 4) ----
  Bayar_Faktur: { kolom: ['id', 'faktur_id', 'supplier_id', 'tanggal', 'nominal', 'metode', 'catatan', 'pencatat', 'dibuat'] },
  // ---- v6 (Tahap 6) ---- Surat Pesanan ke PBF ber-QR (baris, apotek, apoteker, supplier = JSON beku saat disetujui)
  Surat_Pesanan: {
    kolom: ['id', 'nomor', 'urut', 'jenis', 'status', 'supplier_id', 'tanggal', 'kota', 'baris', 'catatan', 'apotek', 'apoteker', 'supplier', 'kode', 'sidik',
      'dibuat', 'dibuat_oleh', 'diajukan', 'disetujui', 'disetujui_oleh', 'disetujui_nama', 'batal_alasan', 'batal_oleh', 'batal_waktu', 'diterima', 'faktur_id', 'diubah'],
    teks: ['nomor', 'kode', 'tanggal']
  },
  // ---- v7 (Tahap 7) ----
  Mutasi_Stok: { kolom: ['id', 'waktu', 'ref', 'produk_id', 'produk_nama', 'no_batch', 'ed', 'dari', 'ke', 'qty', 'satuan', 'qty_satuan', 'pelaku', 'catatan', 'batch_dari', 'batch_ke'],
    teks: ['ref', 'no_batch'] },
  Piutang: { kolom: ['id', 'transaksi_id', 'no_struk', 'pelanggan_id', 'pelanggan_nama', 'tanggal', 'jatuh_tempo', 'total', 'dibayar', 'retur', 'status', 'catatan', 'dibuat_oleh', 'diubah'],
    teks: ['no_struk', 'tanggal', 'jatuh_tempo'] },
  Bayar_Piutang: { kolom: ['id', 'piutang_id', 'pelanggan_id', 'tanggal', 'nominal', 'metode', 'catatan', 'pencatat', 'dibuat'], teks: ['tanggal'] },
  // Buku kas: entri manual Owner + entri otomatis yang tidak punya tabel sumber (uang kembali di luar laci). Sumber lain dihitung saat dibaca.
  Buku_Kas: { kolom: ['id', 'tanggal', 'akun', 'jenis', 'kategori', 'nominal', 'keterangan', 'ref', 'sumber', 'pencatat', 'dibuat', 'pasangan'], teks: ['tanggal', 'ref'] },
  // ---- v8 (1.7.0) ----
  // Perangkat yang mengizinkan push notification (alamat push + kunci enkripsi publik perangkat). mati = jenis yang dimatikan di perangkat itu.
  Push_Langganan: { kolom: ['id', 'pengguna_id', 'endpoint', 'p256dh', 'auth', 'perangkat', 'mati', 'dibuat', 'terakhir', 'gagal'], teks: ['p256dh', 'auth'] },
  // Tanda terima kiriman offline: client_id yang sudah diproses tidak dijalankan dua kali
  Sinkron_Masuk: { kolom: ['id', 'aksi', 'waktu', 'pelaku', 'hasil'] }
};
CC.TAB = Object.keys(CC.SKEMA);

/* Nilai bawaan pengaturan (Kelas C, boleh di Sheets). Rahasia TIDAK di sini. */
CC.PENGATURAN_BAWAAN = {
  rak_daftar: ['[]', 'Daftar nomor rak buatan sendiri (diatur dari aplikasi)'],
  ikon_kategori: ['{}', 'Gambar kategori yang diunggah (diatur dari aplikasi)'],
  nama_app: ['AL AMIN POS', 'Nama aplikasi di menu, login, dan judul tab'],
  sub_nama: ['Apotek Al Amin', 'Teks kecil di bawah nama aplikasi'],
  warna: ['#F97316', 'Warna utama tampilan (HEX)'],
  mode_tema: ['terang', 'terang / gelap / sistem'],
  ukuran_teks: ['normal', 'normal / besar'],
  kepadatan: ['lega', 'lega / ringkas'],
  logo_data: ['', 'Logo kecil (data URL) untuk tampilan — diisi otomatis'],
  logo_url: ['', 'Tautan logo asli di Google Drive — diisi otomatis'],
  latar_lebar_url: ['', 'Foto latar layar masuk (laptop) di Google Drive — diisi otomatis. Kosong = foto bawaan'],
  latar_lebar_data: ['', 'Foto latar layar masuk (laptop) versi kecil (data URL) — diisi otomatis'],
  latar_tegak_url: ['', 'Foto latar layar masuk (HP) di Google Drive — diisi otomatis. Kosong = foto bawaan'],
  latar_tegak_data: ['', 'Foto latar layar masuk (HP) versi kecil (data URL) — diisi otomatis'],
  dash_latar: ['', 'Daftar gambar latar banner dashboard (JSON) — diisi dari aplikasi. Kosong = gambar daun bawaan'],
  kartu_latar: ['', 'Gambar latar kartu Penjualan Kotor di HP (JSON) — diisi dari aplikasi. Kosong = gambar bawaan'],
  dash_jeda: ['10', 'Jeda pergantian gambar latar dashboard (detik). 0 = tidak bergantian'],
  nama_apotek: ['Apotek Al Amin', 'Nama apotek di struk'],
  alamat: ['Jl. Kesehatan No. 45, Kebayoran Baru, Jakarta Selatan 12120', 'Alamat apotek'],
  telepon: ['0812-0000-4545', 'Nomor telepon/WA apotek'],
  no_sia: ['SIA: 449/1234/Dinkes/2025', 'Nomor Surat Izin Apotek'],
  no_sipa: ['SIPA: 19900101/SIPA_31/2025/2.001', 'Nomor SIPA apoteker penanggung jawab'],
  apoteker: ['apt. Rofifah Zarina, S.Farm.', 'Apoteker penanggung jawab'],
  zona_offset: ['420', 'Selisih zona waktu dari UTC dalam menit (WIB=420, WITA=480, WIT=540)'],
  // ---- Tahap 3: pembayaran & struk ----
  bayar_metode: ['tunai,qris,transfer,kartu', 'Metode bayar yang tampil di kasir'],
  bayar_rekening: ['BCA 123-456-7890 a.n. Apotek Al Amin', 'Info rekening untuk pembayaran transfer'],
  bayar_qris: ['', 'Gambar QRIS statis (data URL) yang ditunjukkan ke pelanggan'],
  pembulatan: ['0', 'Kelipatan pembulatan total (0 = tanpa pembulatan, 100, 500, 1000)'],
  pembulatan_arah: ['bawah', 'Arah pembulatan: bawah / terdekat / atas'],
  kas_kasir: ['ya', 'Kasir boleh mencatat kas masuk/keluar laci (ya/tidak)'],
  struk_kertas: ['58', 'Lebar kertas struk: 58 atau 80 (mm)'],
  struk_logo: ['ya', 'Cetak logo di struk (ya/tidak)'],
  struk_logo_data: ['', 'Logo khusus struk (data URL hitam-putih). Kosong = pakai logo aplikasi'],
  struk_header: ['', 'Baris tambahan di kepala struk (opsional)'],
  struk_footer: ['Terima kasih atas kunjungan Anda.\nSemoga lekas sembuh.', 'Pesan di kaki struk'],
  struk_tampil_sia: ['ya', 'Tampilkan SIA, SIPA & apoteker di struk (ya/tidak)'],
  struk_qr: ['', 'Gambar QR di kaki struk (data URL), mis. ulasan Google atau WA apotek'],
  struk_qr_label: ['Scan untuk ulasan & info apotek', 'Teks di bawah QR struk'],
  // ---- Tahap 4 ----
  retur_hari_kasir: ['7', 'Kasir boleh memproses retur penjualan untuk struk maksimal sekian hari (Owner tanpa batas)'],
  // ---- 1.3.1: AI pembaca foto faktur ----
  ai_model: ['gemini-flash-latest', 'Model Google Gemini untuk membaca foto faktur PBF'],
  // ---- Tahap 6: notifikasi & Surat Pesanan ----
  notif_email_aktif: ['ya', 'Kirim ringkasan mingguan lewat email (ya/tidak)'],
  notif_wa_aktif: ['tidak', 'Kirim ringkasan mingguan lewat WhatsApp/Fonnte (ya/tidak)'],
  notif_email_ke: ['', 'Email penerima ringkasan (pisahkan koma). Kosong = semua akun Owner'],
  notif_wa_ke: ['', 'Nomor WhatsApp penerima ringkasan (pisahkan koma)'],
  sp_apoteker_id: ['', 'ID pengguna apoteker penanggung jawab yang menyetujui Surat Pesanan'],
  sp_kota: ['Jakarta', 'Kota pada tanggal Surat Pesanan'],
  sp_format_nomor: ['{no}/{kode}/APT-AA/{bln}/{thn}', 'Format nomor SP: {no} {kode} {bln} {bulan} {thn}'],
  sp_apoteker_hp: ['', 'Nomor telepon apoteker penanggung jawab (dicetak di SP)'],
  // ---- Tahap 7 ----
  harga_daftar: ['', 'Nama 4 harga jual dan jenis penjualan yang memakainya (diatur dari aplikasi)'],
  harga_golongan: ['{}', 'Potongan harga (%) per golongan pelanggan, JSON mis. {"Member":5}. Harga khusus per produk diatur di form produk'],
  piutang_tempo: ['30', 'Tempo piutang pelanggan bawaan (hari)'],
  lokasi_masuk: ['gudang', 'Lokasi bawaan barang masuk: gudang / etalase'],
  kas_mulai: ['', 'Tanggal mulai buku kas (YYYY-MM-DD). Kosong = buku kas belum disiapkan'],
  kas_saldo_awal: ['0', 'Saldo awal Kas (tunai apotek, di luar laci) pada tanggal mulai'],
  bank_saldo_awal: ['0', 'Saldo awal rekening bank pada tanggal mulai'],
  bank_nama: ['Rekening bank', 'Nama rekening bank di buku kas (mis. BCA a.n. Apotek)'],
  // ---- 1.7.0: push notification ----
  push_aktif: ['ya', 'Kirim push notification ke perangkat yang mengizinkan (ya/tidak)'],
  harga_ubah_maks: ['10', 'Batas kasir mengubah harga item di bill, persen dari harga normal (0 = tidak boleh). Owner tidak dibatasi'],
  push_batas_trx: ['500000', 'Transaksi mulai nominal ini dikabarkan ke Owner lewat push (0 = tidak)']
};
// Kunci yang boleh dikirim ke peramban sebelum/ sesudah login (allowlist SETTING_PUBLIK)
CC.SETTING_PUBLIK = ['nama_app', 'sub_nama', 'warna', 'mode_tema', 'ukuran_teks', 'kepadatan', 'logo_data', 'logo_url',
  'nama_apotek', 'alamat', 'telepon', 'no_sia', 'no_sipa', 'apoteker'];
// Rahasia/identitas yang boleh diatur Owner dari layar Integrasi (allowlist gas-rahasia R5)
CC.RAHASIA_DASHBOARD = { GOOGLE_CLIENT_ID: { publik: true }, FONNTE_TOKEN: { publik: false }, GEMINI_API_KEY: { publik: false }, SERPER_API_KEY: { publik: false }, SERPAPI_API_KEY: { publik: false } };
