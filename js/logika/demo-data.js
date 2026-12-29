/* =====================================================================
 * ALAMIN POS — Pembangkit Data Demo (BERSAMA: mode demo peramban & Setup.gs)
 * Deterministik (acak berbenih) dan relatif terhadap "hari ini", sehingga
 * dashboard selalu tampak hidup. Semua id berawalan "d-" agar mudah dihapus
 * lewat Pengaturan › Data › Hapus Data Demo.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};

CC.acak = function (benih) {          // mulberry32
  var a = benih >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

CC.DEMO_KATEGORI = [
  ['k1', 'Obat Bebas', 'OB', '#16A34A'], ['k2', 'Obat Bebas Terbatas', 'BT', '#2563EB'], ['k3', 'Obat Keras', 'OK', '#DC2626'],
  ['k4', 'Vitamin & Suplemen', 'VS', '#F59E0B'], ['k5', 'Alat Kesehatan', 'AK', '#0EA5E9'], ['k6', 'Herbal & Perawatan', 'HP', '#15803D']
];
// [id, nama, zat aktif, kategori, golongan, satuan dasar, [[satuan, isi, harga]], hpp/dasar, stok min, rak, wajib resep, bobot laku]
CC.DEMO_PRODUK = [
  ['p001', 'Paracetamol 500 mg', 'Paracetamol', 'k1', 'Bebas', 'Tablet', [['Tablet', 1, 600], ['Strip', 10, 5000], ['Box', 100, 48000]], 380, 100, 'A-01', 0, 10],
  ['p002', 'Amoxicillin 500 mg', 'Amoxicillin trihydrate', 'k3', 'Keras', 'Kapsul', [['Kapsul', 1, 900], ['Strip', 10, 8500], ['Box', 100, 80000]], 600, 150, 'A-02', 1, 6],
  ['p003', 'Vitamin C 1000 mg', 'Asam askorbat', 'k4', 'Suplemen', 'Tablet', [['Tablet', 1, 4000], ['Tube', 10, 38000]], 2700, 30, 'C-01', 0, 7],
  ['p004', 'Obat Batuk Hitam 100 ml', 'Succus liquiritiae', 'k2', 'Bebas Terbatas', 'Botol', [['Botol', 1, 18000]], 12500, 10, 'B-03', 0, 6],
  ['p005', 'Antasida Doen', 'Aluminium & magnesium hidroksida', 'k2', 'Bebas Terbatas', 'Tablet', [['Tablet', 1, 400], ['Strip', 10, 3500]], 230, 60, 'B-01', 0, 5],
  ['p006', 'Amlodipine 5 mg', 'Amlodipine besilate', 'k3', 'Keras', 'Tablet', [['Tablet', 1, 700], ['Strip', 10, 6500], ['Box', 100, 60000]], 450, 100, 'A-08', 1, 6],
  ['p007', 'Termometer Digital', '', 'k5', 'Alkes', 'Unit', [['Unit', 1, 65000]], 45000, 3, 'D-02', 0, 1],
  ['p008', 'Masker Medis 3-Ply', '', 'k5', 'Alkes', 'Lembar', [['Lembar', 1, 1000], ['Box', 50, 35000]], 500, 100, 'D-04', 0, 4],
  ['p009', 'Ibuprofen 400 mg', 'Ibuprofen', 'k2', 'Bebas Terbatas', 'Tablet', [['Tablet', 1, 650], ['Strip', 10, 6000]], 380, 80, 'B-02', 0, 5],
  ['p010', 'Cetirizine 10 mg', 'Cetirizine HCl', 'k3', 'Keras', 'Tablet', [['Tablet', 1, 800], ['Strip', 10, 7500]], 420, 50, 'A-05', 1, 4],
  ['p011', 'Omeprazole 20 mg', 'Omeprazole', 'k3', 'Keras', 'Kapsul', [['Kapsul', 1, 1600], ['Strip', 10, 15000], ['Box', 30, 42000]], 950, 60, 'A-06', 1, 4],
  ['p012', 'Metformin 500 mg', 'Metformin HCl', 'k3', 'Keras', 'Tablet', [['Tablet', 1, 550], ['Strip', 10, 5000], ['Box', 100, 45000]], 320, 100, 'A-09', 1, 5],
  ['p013', 'Captopril 25 mg', 'Captopril', 'k3', 'Keras', 'Tablet', [['Tablet', 1, 450], ['Strip', 10, 4000], ['Box', 100, 36000]], 250, 100, 'A-10', 1, 4],
  ['p014', 'Oralit 200', 'Garam rehidrasi oral', 'k1', 'Bebas', 'Sachet', [['Sachet', 1, 1500]], 900, 20, 'B-05', 0, 3],
  ['p015', 'Minyak Kayu Putih 60 ml', 'Oleum cajuputi', 'k6', 'Herbal', 'Botol', [['Botol', 1, 24000]], 18500, 10, 'E-01', 0, 5],
  ['p016', 'Plester Luka', '', 'k5', 'Alkes', 'Lembar', [['Lembar', 1, 700], ['Pak', 10, 6000]], 350, 50, 'D-01', 0, 3],
  ['p017', 'Kasa Steril 16x16', '', 'k5', 'Alkes', 'Pak', [['Pak', 1, 9000]], 6000, 10, 'D-03', 0, 2],
  ['p018', 'Alkohol 70% 100 ml', 'Etanol 70%', 'k1', 'Bebas', 'Botol', [['Botol', 1, 12000]], 7500, 10, 'E-03', 0, 3],
  ['p019', 'Vitamin B Kompleks', 'Vitamin B1, B6, B12', 'k4', 'Bebas', 'Tablet', [['Tablet', 1, 600], ['Botol', 50, 25000]], 380, 100, 'C-02', 0, 3],
  ['p020', 'Zinc 20 mg Sirup Anak 60 ml', 'Zinc sulfate', 'k3', 'Keras', 'Botol', [['Botol', 1, 32000]], 22000, 6, 'A-12', 1, 2],
  ['p021', 'Madu Herbal 150 ml', 'Madu & ekstrak herbal', 'k6', 'Herbal', 'Botol', [['Botol', 1, 45000]], 32000, 6, 'E-02', 0, 2],
  ['p022', 'Tensimeter Digital', '', 'k5', 'Alkes', 'Unit', [['Unit', 1, 385000]], 290000, 2, 'D-05', 0, 0.3],
  ['p023', 'Salbutamol 2 mg', 'Salbutamol sulfat', 'k3', 'Keras', 'Tablet', [['Tablet', 1, 400], ['Strip', 10, 3500]], 220, 50, 'A-11', 1, 2],
  ['p024', 'Dexamethasone 0,5 mg', 'Dexamethasone', 'k3', 'Keras', 'Tablet', [['Tablet', 1, 300], ['Strip', 10, 2500]], 150, 50, 'A-13', 1, 2],
  ['p025', 'Pseudoefedrin 30 mg', 'Pseudoephedrine HCl', 'k3', 'Prekursor', 'Tablet', [['Tablet', 1, 950], ['Strip', 10, 9000]], 600, 30, 'A-15', 1, 1],
  ['p026', 'Salep Hidrokortison 2,5% 5 g', 'Hydrocortisone acetate', 'k3', 'Keras', 'Tube', [['Tube', 1, 14000]], 9000, 5, 'A-14', 1, 1.5],
  ['p027', 'Loratadine 10 mg', 'Loratadine', 'k1', 'Bebas', 'Tablet', [['Tablet', 1, 850], ['Strip', 10, 8000]], 500, 50, 'B-06', 0, 2],
  ['p028', 'Krim Antijamur 10 g', 'Miconazole nitrate 2%', 'k2', 'Bebas Terbatas', 'Tube', [['Tube', 1, 16000]], 10500, 5, 'B-07', 0, 2],
  // Tahap 6: contoh Obat-Obat Tertentu (OOT) untuk Surat Pesanan OOT — bobot laku 0 agar urutan acak transaksi contoh tidak berubah
  ['p029', 'Tramadol 50 mg', 'Tramadol HCl', 'k3', 'OOT', 'Kapsul', [['Kapsul', 1, 1500], ['Strip', 10, 14000]], 950, 20, 'A-16', 1, 0]
];
// stok akhir per batch [produk, sisa, hari-ke-ED] — sebagian sengaja menipis / hampir kedaluwarsa
CC.DEMO_BATCH = [
  ['p001', 420, 540], ['p001', 120, 210], ['p002', 90, 400], ['p003', 60, 75], ['p003', 40, 380], ['p004', 24, 600], ['p005', 150, 330],
  ['p006', 310, 720], ['p006', 80, 150], ['p007', 6, 1500], ['p008', 0, 900], ['p009', 260, 480], ['p010', 30, 48], ['p010', 70, 410],
  ['p011', 45, 260], ['p012', 20, -5], ['p012', 380, 500], ['p013', 240, 620], ['p014', 60, 390], ['p015', 18, 700], ['p016', 120, 1000],
  ['p017', 14, 800], ['p018', 22, 640], ['p019', 250, 300], ['p020', 4, 15], ['p021', 9, 280], ['p022', 3, 2000], ['p023', 90, 350],
  ['p024', 110, 420], ['p025', 40, 300], ['p026', 6, 25], ['p027', 130, 520], ['p028', 11, 450]
];
CC.DEMO_PENGGUNA = [
  ['d-u1', 'owner@demo.alaminpos', 'rofifah', 'apt. Rofifah Zarina, S.Farm.', 'owner', 'img/avatar/a1.svg', true],
  ['d-u2', '', 'budi', 'Budi Santoso', 'kasir', 'img/avatar/a2.svg', true],
  ['d-u3', '', 'dina', 'Dina Kartika', 'kasir', 'img/avatar/a3.svg', true],
  ['d-u4', '', 'rina', 'apt. Rina Wijaya, S.Farm.', 'kasir', 'img/avatar/a5.svg', true],
  ['d-u5', '', 'hendra', 'Hendra Saputra', 'kasir', 'img/avatar/a6.svg', false]
];

/**
 * @param {string} hariIni  'YYYY-MM-DD'
 * @param {Object} opsi     { denganOwner: true (mode demo) / false (Setup.gs memakai owner asli), hari: 75 }
 * @return {Object} { NamaTab: [baris...] }
 */
CC.demoData = function (hariIni, opsi) {
  opsi = opsi || {};
  var R = CC.acak(20261220), nHari = opsi.hari || 75, dibuat = CC.tambahHari(hariIni, -nHari - 5) + ' 08:00';
  function pilih(arr, bobot) { var t = 0, i; for (i = 0; i < arr.length; i++) t += bobot(arr[i]); var x = R() * t; for (i = 0; i < arr.length; i++) { x -= bobot(arr[i]); if (x <= 0) return arr[i]; } return arr[arr.length - 1]; }
  function bulat(n, ke) { return Math.round(n / ke) * ke; }
  var D = {};
  D.Kategori = CC.DEMO_KATEGORI.map(function (k, i) { return { id: 'd-' + k[0], nama: k[1], inisial: k[2], warna: k[3], urutan: i + 1, aktif: true }; });
  D.Produk = []; D.Satuan_Konversi = []; D.Batch = [];
  var P = {};
  CC.DEMO_PRODUK.forEach(function (p, i) {
    var id = 'd-' + p[0];
    var row = { id: id, kode: 'OBT-' + CC.pad(i + 1, 4), barcode: '899' + CC.pad(1000000 + i * 7919, 10).slice(-10), nama: p[1], zat_aktif: p[2],
      kategori_id: 'd-' + p[3], golongan: p[4], satuan_dasar: p[5], hpp: p[7], harga_jual: p[6][0][2], stok: 0, rak: p[9], stok_min: p[8],
      foto_url: 'img/produk/' + p[0] + '.webp', favorit: i < 6, wajib_resep: !!p[10], aktif: true, dibuat: dibuat, diubah: dibuat };
    D.Produk.push(row); P[id] = { row: row, satuan: p[6], bobot: p[11] };
    p[6].forEach(function (s, j) { D.Satuan_Konversi.push({ id: 'd-sk-' + p[0] + '-' + j, produk_id: id, satuan: s[0], isi: s[1], harga_jual: s[2], barcode: '', urutan: j + 1 }); });
  });
  var sup = [['s1', 'PT Mitra Farma Nusantara', 'Jl. Pulogadung Raya No. 12, Jakarta Timur', 30], ['s2', 'PT Sinar Medika Distribusi', 'Jl. Raya Bekasi Km 21 No. 8, Bekasi', 30],
    ['s3', 'PT Cahaya Sehat Abadi', 'Jl. Imam Bonjol No. 77, Tangerang', 21], ['s4', 'CV Alkes Prima Jaya', 'Jl. Margonda Raya No. 150, Depok', 0]];
  D.Supplier = sup.map(function (s, i) {
    return { id: 'd-' + s[0], kode: 'PBF-' + CC.pad(i + 1, 3), nama: s[1], alamat: s[2], hp: '021-' + (5550100 + i * 37), email: 'order' + (i + 1) + '@pbf-demo.id',
      npwp: '01.234.567.' + i + '-012.000', tempo_hari: s[3], catatan: s[3] ? 'Kredit ' + s[3] + ' hari' : 'Tunai / COD', aktif: true };
  });
  CC.DEMO_BATCH.forEach(function (b, i) {
    var pid = 'd-' + b[0], pr = P[pid].row;
    D.Batch.push({ id: 'd-b' + CC.pad(i + 1, 3), produk_id: pid, no_batch: 'BCH-' + (240500 + i * 37), ed: CC.tambahHari(hariIni, b[2]),
      jumlah_awal: b[1] + bulat(b[1] * (0.6 + R()), 10) + 20, sisa: b[1], tgl_masuk: CC.tambahHari(hariIni, -20 - Math.floor(R() * 60)),
      supplier_id: pr.kategori_id === 'd-k5' ? 'd-s4' : 'd-s' + (1 + (i % 3)), faktur_id: '', hpp: pr.hpp, outlet: 'PUSAT' });
    pr.stok += b[1];
  });
  // Pengguna
  D.Pengguna = CC.DEMO_PENGGUNA.filter(function (u) { return opsi.denganOwner !== false || u[4] !== 'owner'; }).map(function (u) {
    return { id: u[0], email: u[1], username: u[2], nama: u[3], peran: u[4], foto_url: u[5], aktif: u[6], login_terakhir: '', dibuat: dibuat };
  });
  var kasir = ['d-u2', 'd-u3', 'd-u4'], namaKasir = { 'd-u2': 'Budi Santoso', 'd-u3': 'Dina Kartika', 'd-u4': 'apt. Rina Wijaya, S.Farm.' };
  // Pelanggan
  var pel = [['Ahmad Fauzi', 'Pasien Resep', 'Riwayat: Hipertensi'], ['Nurul Hidayah', 'Member', 'Member apotek'], ['Slamet Widodo', 'Pasien Resep', 'Riwayat: Diabetes melitus'],
    ['Ratna Sari', 'Umum', 'Sering beli vitamin'], ['Bambang Prasetyo', 'Pasien Resep', 'Riwayat: Kolesterol'], ['Siti Aminah', 'Umum', ''],
    ['Hendra Wijaya', 'Member', ''], ['Dewi Lestari', 'Umum', 'Pesanan online']];
  D.Pelanggan = pel.map(function (x, i) {
    return { id: 'd-c' + (i + 1), nama: x[0], hp: '08' + (12 + i) + '-' + (3456 + i * 111) + '-' + (7890 - i * 37), alamat: 'Jakarta Selatan', kategori: x[1], catatan: x[2],
      wa_optin: i % 3 !== 2, kunjungan_terakhir: '', dibuat: dibuat, n_trx: 0, total_belanja: 0, aktif: true };
  });
  // Transaksi + rekap
  D.Transaksi = []; D.Detail_Transaksi = []; D.Shift = []; D.Resep = []; D.Kas_Shift = [];
  var dokter = ['dr. Andi Wijaya, Sp.PD', 'dr. Maya Kusuma', 'dr. Hasan Basri, Sp.A', 'dr. Lina Marlina', 'drg. Fajar Ramadhan'];
  var aturanContoh = ['3 x sehari 1 tablet sesudah makan', '2 x sehari 1 kapsul, habiskan', '1 x sehari 1 tablet pagi hari', '3 x sehari 1 sendok takar (5 ml)', '2 x sehari oleskan tipis'];
  var pasienLain = ['Yusuf Hidayat', 'Rina Kartika', 'Agus Salim', 'Wulan Sari', 'Teguh Santoso', 'Indah Permata'];
  var RH = {}, RP = {}, daftarP = D.Produk.map(function (p) { return P[p.id]; });
  var metodeB = [['qris', 45], ['tunai', 30], ['transfer', 15], ['kartu', 10]], returDemo = null;
  D.Retur = [];
  var batchUtama = {};                               // Tahap 5: batch asal penjualan contoh (ED terdekat yang belum lewat) → tampil di laporan & riwayat
  D.Batch.slice().sort(function (a, b) { return String(a.ed).localeCompare(String(b.ed)); }).forEach(function (b) { if (!batchUtama[b.produk_id] && String(b.ed) > hariIni) batchUtama[b.produk_id] = b.id; });
  for (var h = nHari - 1; h >= 0; h--) {
    var tgl = CC.tambahHari(hariIni, -h), dow = CC.dariTgl(tgl + ' 12:00'); dow = new Date(dow.getTime() + CC.OFFSET_MENIT * 60000).getUTCDay();
    var faktor = [0.75, 1, 0.95, 1, 1.05, 1.08, 1.15][dow] * (1 + 0.004 * (nHari - h)) * (0.85 + R() * 0.3);
    var n = Math.round(26 * faktor * (h === 0 ? 0.55 : 1));
    var rh = RH[tgl] = CC.REKAP_HARIAN_KOSONG(tgl); rh.diubah = tgl + ' 21:30';
    var shiftKasir = [kasir[(h) % 3], kasir[(h + 1) % 3]];
    var shiftStat = [0, 1].map(function () { var o = CC.RINCIAN_KOSONG(); o.trx = 0; o.omzet = 0; return o; });
    var menit = [];
    for (var q = 0; q < n; q++) menit.push(8 * 60 + Math.floor(R() * (h === 0 ? 5 * 60 : 13 * 60)));
    menit.sort(function (a, b) { return a - b; });
    for (q = 0; q < n; q++) {
      var jam = CC.pad(Math.floor(menit[q] / 60)) + ':' + CC.pad(menit[q] % 60), sh = menit[q] < 15 * 60 ? 0 : 1;
      var txId = 'd-t' + tgl.replace(/-/g, '') + CC.pad(q + 1, 3), noStruk = 'INV-' + tgl.replace(/-/g, '') + '-' + CC.pad(q + 1, 3);
      var batal = h === 1 && q === 4;                     // contoh void (Tahap 4): salah input, transaksi diulang
      var baris = 1 + Math.floor(R() * R() * 4), dipakai = {}, sub = 0, hppT = 0, item = 0, resep = false, det = [];
      for (var b = 0; b < baris; b++) {
        var pr = pilih(daftarP, function (x) { return dipakai[x.row.id] ? 0 : x.bobot; }); dipakai[pr.row.id] = 1;
        var sat = pr.satuan.length > 1 && R() < 0.72 ? pr.satuan[1] : (pr.satuan.length > 2 && R() < 0.06 ? pr.satuan[2] : pr.satuan[0]);
        var qty = sat[1] === 1 && pr.satuan.length > 1 ? 2 + Math.floor(R() * 8) : 1 + Math.floor(R() * R() * 3);
        var subB = qty * sat[2], hppB = qty * sat[1] * pr.row.hpp;
        sub += subB; hppT += hppB; item += qty; if (pr.row.wajib_resep) resep = true;
        det.push({ id: txId + '-' + (b + 1), transaksi_id: txId, no_struk: noStruk, waktu: tgl + ' ' + jam, produk_id: pr.row.id, nama: pr.row.nama, satuan: sat[0], isi: sat[1],
          qty: qty, harga: sat[2], diskon: 0, subtotal: subB, hpp: hppB, batch_alokasi: batchUtama[pr.row.id] ? JSON.stringify([[batchUtama[pr.row.id], qty * sat[1]]]) : '', catatan: '', golongan: pr.row.golongan,
          aturan_pakai: pr.row.wajib_resep ? aturanContoh[Math.floor(R() * aturanContoh.length)] : '' });
        var kb = tgl.slice(0, 7) + '|' + pr.row.id, rp = RP[kb] = RP[kb] || { id: kb, bulan: tgl.slice(0, 7), produk_id: pr.row.id, qty: 0, omzet: 0, hpp: 0, laba: 0, trx: 0 };
        if (!batal) { rp.qty += qty * sat[1]; rp.omzet += subB; rp.hpp += hppB; rp.laba += subB - hppB; rp.trx++; }
      }
      var disk = R() < 0.1 ? bulat(sub * 0.05, 100) : 0, total = sub - disk;
      var met = pilih(metodeB, function (x) { return x[1]; })[0];
      var tipe = resep && R() < 0.75 ? 'Resep Dokter' : (R() < 0.05 ? 'Pesanan Online' : 'Umum');
      var khususAda = det.some(function (d) { return ['Psikotropika', 'Narkotika', 'Prekursor', 'OOT'].indexOf(d.golongan) > -1; }), paksaResep = khususAda && tipe !== 'Resep Dokter';
      if (khususAda) tipe = 'Resep Dokter';                // Tahap 5: obat golongan khusus selalu dengan resep (urutan acak demo tidak berubah)
      var bayar = met === 'tunai' ? Math.max(total, Math.ceil(total / (total > 60000 ? 50000 : 10000)) * (total > 60000 ? 50000 : 10000)) : total;
      var pl = R() < 0.3 ? D.Pelanggan[Math.floor(R() * D.Pelanggan.length)] : null;
      D.Transaksi.push({ id: txId, no_struk: noStruk, waktu: tgl + ' ' + jam, kasir_id: shiftKasir[sh], kasir_nama: namaKasir[shiftKasir[sh]], tipe: tipe,
        pelanggan_id: pl ? pl.id : '', pelanggan_nama: pl ? pl.nama : '', metode: met, subtotal: sub, diskon: disk, pajak: 0, biaya: 0, total: total, bayar: bayar,
        kembali: bayar - total, hpp_total: hppT, item: item, status: batal ? 'void' : 'lunas', shift_id: 'd-sh-' + tgl.replace(/-/g, '') + '-' + (sh + 1), catatan: '', client_id: txId,
        perangkat: 'Kasir-1', outlet: 'PUSAT', sinkron_pada: tgl + ' ' + jam, alasan_void: batal ? 'Salah input jumlah, transaksi diulang' : '', void_oleh: batal ? namaKasir[shiftKasir[sh]] : '',
        rincian: JSON.stringify({ dt: disk ? ['Diskon Member', disk] : null, di: 0, pj: [], by: [], bl: 0 }), tandai: h === 2 && q === 6 ? 'harga_beda' : '', split_dari: '', tagihan_id: '', ref_bayar: '',
        void_waktu: batal ? tgl + ' ' + CC.pad(Math.min(23, Math.floor(menit[q] / 60) + (menit[q] % 60 > 54 ? 1 : 0))) + ':' + CC.pad((menit[q] + 5) % 60) : '', diperiksa: '' });
      if (h === 3 && q === 2) returDemo = { trx: D.Transaksi[D.Transaksi.length - 1], det: det[0], pl: pl };
      if (tipe === 'Resep Dokter') {
        var obatR = det.filter(function (d) { return d.aturan_pakai; }), pas = pl && pl.kategori === 'Pasien Resep' ? pl : null;
        var acak = paksaResep ? function () { return ((q * 37 + h * 11) % 97) / 97; } : R;   // resep tambahan: nilai tetap, tidak menggeser urutan acak
        D.Resep.push({ id: 'd-r' + txId.slice(3), transaksi_id: txId, pasien: pas ? pas.nama : pasienLain[Math.floor(acak() * pasienLain.length)], alamat: pas ? pas.alamat : 'Jakarta Selatan',
          hp: pas ? pas.hp : '0813-' + (2000 + Math.floor(acak() * 7000)) + '-' + (1000 + Math.floor(acak() * 8999)), dokter: dokter[Math.floor(acak() * dokter.length)], tanggal: tgl,
          obat: JSON.stringify(obatR.map(function (d) { return [d.nama, d.qty + ' ' + d.satuan, d.aturan_pakai]; })), aturan_pakai: obatR.map(function (d) { return d.aturan_pakai; }).join(' | '),
          dibuat_oleh: namaKasir[shiftKasir[sh]], no_struk: noStruk, no_resep: khususAda ? 'R/' + tgl.slice(2, 4) + tgl.slice(5, 7) + '/' + CC.pad(q + 1, 3) : '', khusus: khususAda });
      }
      det.forEach(function (d) { D.Detail_Transaksi.push(d); });
      if (batal) { rh.void_n++; rh.void_nilai += total; shiftStat[sh].void_n++; shiftStat[sh].void += total; continue; }
      if (pl) { pl.kunjungan_terakhir = tgl + ' ' + jam; pl.n_trx++; pl.total_belanja += total; }
      rh.trx++; rh.item += item; rh.kotor += sub; rh.diskon += disk; rh.bersih += total; rh.hpp += hppT; rh.laba += total - hppT;
      rh['m_' + met] += total; rh['n_' + met]++; rh[tipe === 'Umum' ? 't_umum' : tipe === 'Resep Dokter' ? 't_resep' : 't_online']++;
      var st = shiftStat[sh]; st.trx++; st.omzet += total; st[met] += total; st['n_' + met]++;
    }
    if (h === 2 && returDemo) {                           // contoh retur penjualan (Tahap 4): sehari setelah membeli, kemasan rusak
      var rt = returDemo.trx, rd = returDemo.det, nilaiR = Math.round(rd.harga * (rt.subtotal - rt.diskon) / rt.subtotal), qD = rd.isi, kodeR = 'RTJ-' + tgl.replace(/-/g, '') + '-D001';
      D.Retur.push({ id: 'd-rt1', jenis: 'penjualan', referensi: rt.no_struk, tanggal: tgl + ' 10:20', produk_id: rd.produk_id, batch_id: '', qty: qD, alasan: 'Kemasan sobek, pelanggan minta uang kembali',
        nilai: nilaiR, layak_jual: false, pencatat: namaKasir[shiftKasir[0]], kode: kodeR, transaksi_id: rt.id, supplier_id: '', faktur_id: '', produk_nama: rd.nama, satuan: rd.satuan,
        qty_satuan: 1, hpp: Math.round(rd.hpp / rd.qty), metode: 'laci', shift_id: 'd-sh-' + tgl.replace(/-/g, '') + '-1', client_id: 'd-rt1' });
      rh.retur_n = 1; rh.retur_nilai = nilaiR; rh.retur_hpp = 0; rh.bersih -= nilaiR; rh.laba -= nilaiR;
      var rpR = RP[tgl.slice(0, 7) + '|' + rd.produk_id]; if (rpR) { rpR.qty -= qD; rpR.omzet -= nilaiR; rpR.laba -= nilaiR; }
      shiftStat[0].kembali += nilaiR; shiftStat[0].n_kembali++;
      if (returDemo.pl) returDemo.pl.total_belanja -= nilaiR;
    }
    (h === 0 ? [0] : [0, 1]).forEach(function (s) {       // satu laci bergantian: hari ini baru shift pagi yang terbuka
      var buka = h === 0, st = shiftStat[s], id = 'd-sh-' + tgl.replace(/-/g, '') + '-' + (s + 1);
      if (buka) {                                         // contoh kas keluar laci di shift yang sedang berjalan
        D.Kas_Shift.push({ id: 'd-ks1', shift_id: id, waktu: tgl + ' 10:30', jenis: 'keluar', kategori: 'Kantong Obat & Etiket', nominal: 25000, keterangan: 'Beli kantong plastik & etiket di toko sebelah', pelaku: namaKasir[shiftKasir[s]], client_id: 'd-ks1' });
        st.keluar += 25000;
      }
      var selisih = buka ? '' : (R() < 0.12 ? -bulat(R() * 9000 + 1000, 500) : 0), sistem = 500000 + st.tunai + st.masuk - st.keluar - st.kembali;
      var rinci = {}; Object.keys(CC.RINCIAN_KOSONG()).forEach(function (k) { rinci[k] = st[k]; });
      D.Shift.push({ id: id, kasir_id: shiftKasir[s], kasir_nama: namaKasir[shiftKasir[s]],
        buka: tgl + (s ? ' 15:00' : ' 08:00'), tutup: buka ? '' : tgl + (s ? ' 21:00' : ' 15:00'), modal_awal: 500000, trx: st.trx, omzet: st.omzet,
        tunai_sistem: sistem, tunai_fisik: buka ? '' : sistem + selisih, selisih: selisih, non_tunai: st.qris + st.transfer + st.kartu,
        catatan: selisih ? 'Selisih kecil, sudah dicek bersama Owner' : '', status: buka ? 'buka' : 'tutup', rincian: JSON.stringify(rinci), kas_masuk: st.masuk, kas_keluar: st.keluar,
        ditutup_oleh: buka ? '' : namaKasir[shiftKasir[s]], client_id: id, tandai: '' });
    });
  }
  // ---- Tahap 7 (A): harga grosir & golongan, pelanggan bertempo, penjualan piutang oleh Owner ----
  // Ditambahkan SETELAH perulangan transaksi & tanpa angka acak agar data contoh tahap sebelumnya tidak berubah.
  var JENJANG = { 'd-p001': { 1: [[10, 4700]], 2: [[5, 46000]] }, 'd-p005': { 1: [[10, 3200], [25, 3000]] }, 'd-p012': { 1: [[10, 4600]], 2: [[3, 43000]] }, 'd-p013': { 1: [[10, 3700]] },
    'd-p014': { 0: [[10, 1350], [50, 1250]] }, 'd-p016': { 1: [[5, 5500]] }, 'd-p019': { 1: [[3, 23500]] }, 'd-p027': { 1: [[5, 7500]] } };
  var HGOL = { 'd-p012': { 1: { 'Grosir / Toko Obat': 4300 } } };
  D.Satuan_Konversi.forEach(function (sk) {
    var j = +sk.urutan - 1, jj = (JENJANG[sk.produk_id] || {})[j], hg = (HGOL[sk.produk_id] || {})[j];
    sk.jenjang = jj ? JSON.stringify(jj) : ''; sk.harga_gol = hg ? JSON.stringify(hg) : '';
  });
  D.Pelanggan.forEach(function (x) { x.tempo_hari = ''; });
  D.Pelanggan.push({ id: 'd-c9', nama: 'Klinik Pratama Medika', hp: '021-7654-3210', alamat: 'Jl. Radio Dalam No. 21, Jakarta Selatan', kategori: 'Klinik / Instansi',
    catatan: 'Langganan obat klinik, bayar tempo', wa_optin: false, kunjungan_terakhir: '', dibuat: dibuat, n_trx: 0, total_belanja: 0, aktif: true, tempo_hari: 30 });
  D.Pelanggan.push({ id: 'd-c10', nama: 'Toko Obat Berkah Jaya', hp: '0812-7788-4455', alamat: 'Pasar Mayestik Blok B-12, Jakarta Selatan', kategori: 'Grosir / Toko Obat',
    catatan: 'Mitra toko obat, beli grosir', wa_optin: false, kunjungan_terakhir: '', dibuat: dibuat, n_trx: 0, total_belanja: 0, aktif: true, tempo_hari: 14 });
  var PEL = CC.peta(D.Pelanggan), SH = CC.peta(D.Shift);
  D.Piutang = []; D.Bayar_Piutang = [];
  // [hari lalu, jam, pelanggan, [[produk, indeks satuan, qty]], [hari-lalu bayar, nominal|'lunas', metode]]
  [[40, '10:15', 'd-c9', [['d-p012', 2, 2], ['d-p013', 1, 20], ['d-p001', 1, 10]], [12, 'lunas', 'transfer']],
   [20, '09:40', 'd-c9', [['d-p006', 1, 10], ['d-p011', 1, 5]], [6, 0.5, 'tunai']],
   [18, '11:05', 'd-c10', [['d-p005', 1, 30], ['d-p014', 0, 50], ['d-p016', 1, 10]], null],
   [3, '10:50', 'd-c10', [['d-p019', 1, 6], ['d-p027', 1, 10], ['d-p001', 1, 20]], null]].forEach(function (x, i) {
    var tgl = CC.tambahHari(hariIni, -x[0]), w = tgl + ' ' + x[1], pl = PEL[x[2]], txId = 'd-tp' + (i + 1), no = 'INV-' + tgl.replace(/-/g, '') + '-P0' + (i + 1);
    var sub = 0, hppT = 0, item = 0, det = [];
    x[3].forEach(function (b, k) {
      var pr = P[b[0]], sat = pr.satuan[b[1]], sk = D.Satuan_Konversi.filter(function (z) { return z.produk_id === b[0] && +z.urutan === b[1] + 1; })[0] || {};
      var harga = CC.hargaJual(sat[2], sk.jenjang, sk.harga_gol, b[2], pl.kategori, CC.DEMO_PERSEN_GOL).harga, subB = harga * b[2], hppB = b[2] * sat[1] * pr.row.hpp;
      sub += subB; hppT += hppB; item += b[2];
      det.push({ id: txId + '-' + (k + 1), transaksi_id: txId, no_struk: no, waktu: w, produk_id: b[0], nama: pr.row.nama, satuan: sat[0], isi: sat[1], qty: b[2], harga: harga, diskon: 0,
        subtotal: subB, hpp: hppB, batch_alokasi: batchUtama[b[0]] ? JSON.stringify([[batchUtama[b[0]], b[2] * sat[1]]]) : '', catatan: '', golongan: pr.row.golongan, aturan_pakai: '' });
      var kb = tgl.slice(0, 7) + '|' + b[0], rp = RP[kb] = RP[kb] || { id: kb, bulan: tgl.slice(0, 7), produk_id: b[0], qty: 0, omzet: 0, hpp: 0, laba: 0, trx: 0 };
      rp.qty += b[2] * sat[1]; rp.omzet += subB; rp.hpp += hppB; rp.laba += subB - hppB; rp.trx++;
    });
    var shId = 'd-sh-' + tgl.replace(/-/g, '') + '-1', sh = SH[shId];
    D.Transaksi.push({ id: txId, no_struk: no, waktu: w, kasir_id: 'd-u1', kasir_nama: 'apt. Rofifah Zarina, S.Farm.', tipe: 'Umum', pelanggan_id: pl.id, pelanggan_nama: pl.nama, metode: 'piutang',
      subtotal: sub, diskon: 0, pajak: 0, biaya: 0, total: sub, bayar: 0, kembali: 0, hpp_total: hppT, item: item, status: 'lunas', shift_id: sh ? shId : '', catatan: 'Penjualan tempo', client_id: txId,
      perangkat: 'Laptop-Owner', outlet: 'PUSAT', sinkron_pada: w, alasan_void: '', void_oleh: '', rincian: JSON.stringify({ dt: null, di: 0, pj: [], by: [], bl: 0 }), tandai: '', split_dari: '', tagihan_id: '',
      ref_bayar: '', void_waktu: '', diperiksa: '' });
    det.forEach(function (d) { D.Detail_Transaksi.push(d); });
    var rh = RH[tgl]; rh.trx++; rh.item += item; rh.kotor += sub; rh.bersih += sub; rh.hpp += hppT; rh.laba += sub - hppT; rh.m_piutang = (rh.m_piutang || 0) + sub; rh.n_piutang = (rh.n_piutang || 0) + 1; rh.t_umum++;
    if (sh) { var rc = JSON.parse(sh.rincian); rc.piutang = (rc.piutang || 0) + sub; rc.n_piutang = (rc.n_piutang || 0) + 1; sh.rincian = JSON.stringify(rc); sh.trx += 1; sh.omzet += sub; }
    if (w > String(pl.kunjungan_terakhir || '')) pl.kunjungan_terakhir = w; pl.n_trx++; pl.total_belanja += sub;
    var pt = { id: 'd-pt' + (i + 1), transaksi_id: txId, no_struk: no, pelanggan_id: pl.id, pelanggan_nama: pl.nama, tanggal: tgl, jatuh_tempo: CC.tambahHari(tgl, pl.tempo_hari), total: sub,
      dibayar: 0, retur: 0, status: 'Belum Lunas', catatan: 'Penjualan tempo', dibuat_oleh: 'apt. Rofifah Zarina, S.Farm.', diubah: w };
    if (x[4]) {
      var nom = x[4][1] === 'lunas' ? sub : bulat(sub * x[4][1], 1000), tb = CC.tambahHari(hariIni, -x[4][0]);
      D.Bayar_Piutang.push({ id: 'd-bp' + (i + 1), piutang_id: pt.id, pelanggan_id: pl.id, tanggal: tb, nominal: nom, metode: x[4][2], catatan: x[4][1] === 'lunas' ? 'Pelunasan' : 'Cicilan pertama',
        pencatat: 'apt. Rofifah Zarina, S.Farm.', dibuat: tb + ' 14:00' });
      pt.dibayar = nom; pt.status = nom >= sub ? 'Lunas' : 'Sebagian'; pt.diubah = tb + ' 14:00';
    }
    D.Piutang.push(pt);
  });
  D.Rekap_Harian = Object.keys(RH).sort().map(function (k) { return RH[k]; });
  D.Rekap_Produk = Object.keys(RP).sort().map(function (k) { var r = RP[k]; r.id = 'd-rp-' + k.replace('|', '-'); return r; });
  // Pengeluaran (rutin bulanan + insidental)
  D.Pengeluaran = []; var no = 0, t;
  var catat = function (kat, nom, ket, met, oleh) { D.Pengeluaran.push({ id: 'd-e' + CC.pad(++no, 3), tanggal: t, kategori: kat, nominal: nom, keterangan: ket, metode: met, pencatat: oleh, outlet: 'PUSAT', ref: '', diubah: t + ' 09:00' }); };
  for (h = nHari - 1; h >= 0; h--) {
    t = CC.tambahHari(hariIni, -h); var tg = +t.slice(8, 10);
    dow = new Date(CC.dariTgl(t + ' 12:00').getTime() + CC.OFFSET_MENIT * 60000).getUTCDay();
    if (tg === 1) { catat('Gaji Karyawan', 2500000, 'Gaji kasir & apoteker pendamping', 'Transfer', 'apt. Rofifah Zarina, S.Farm.'); catat('Sewa & Lainnya', 1500000, 'Sewa ruko bulanan', 'Transfer', 'apt. Rofifah Zarina, S.Farm.'); }
    if (tg === 10) catat('Listrik & Air', 640000 + bulat(R() * 120000, 1000), 'Tagihan listrik & air', 'Transfer', 'apt. Rofifah Zarina, S.Farm.');
    if (dow === 1) catat('Kantong Obat & Etiket', 150000 + bulat(R() * 60000, 1000), 'Kantong obat, etiket, plastik klip', 'Tunai', 'Budi Santoso');
    if (tg === 20) catat('Kebersihan', 150000, 'Disinfektan & alat kebersihan ruang racik', 'Tunai', 'Dina Kartika');
    if (tg === 15) catat('Internet & Telepon', 385000, 'Internet & telepon apotek', 'Transfer', 'apt. Rofifah Zarina, S.Farm.');
  }
  D.Pengeluaran.push({ id: 'd-e-ks1', tanggal: hariIni, kategori: 'Kantong Obat & Etiket', nominal: 25000, keterangan: 'Beli kantong plastik & etiket di toko sebelah (kas laci)', metode: 'Tunai (laci)',
    pencatat: 'Budi Santoso', outlet: 'PUSAT', ref: 'd-ks1', diubah: hariIni + ' 10:30' });
  // Faktur pembelian (Tahap 4): setiap batch diterima lewat satu faktur PBF; total dihitung setelah jumlah batch final
  var FK = [[1, 'd-s1', -24, 0.05, 'belum'], [2, 'd-s2', -21, 0, 'sebagian'], [3, 'd-s3', -35, 0, 'lunas'], [4, 'd-s1', -15, 0.025, 'belum'],
    [5, 'd-s4', -9, 0, 'lunas'], [6, 'd-s2', -50, 0, 'lunas'], [7, 'd-s3', -26, 0.03, 'belum'], [8, 'd-s1', -58, 0, 'lunas']];
  D.Faktur_Pembelian = FK.map(function (f) {
    var sup = D.Supplier.filter(function (s) { return s.id === f[1]; })[0], tg = CC.tambahHari(hariIni, f[2]);
    return { id: 'd-f' + f[0], no_faktur: 'FKT-' + tg.slice(0, 4) + '-' + CC.pad(200 + f[0] * 7, 4), supplier_id: f[1], tanggal: tg, jatuh_tempo: CC.tambahHari(tg, sup.tempo_hari),
      subtotal: 0, diskon: 0, ppn: 0, total: 0, status_bayar: '', dibayar: 0, catatan: '', dibuat_oleh: 'apt. Rofifah Zarina, S.Farm.', retur: 0, rincian: '[]',
      ref_stok: 'MSK-' + tg.replace(/-/g, '') + '-0915', diubah: tg + ' 09:15', _dk: f[3], _st: f[4] };
  });
  D.Batch.forEach(function (b, i) {
    var milik = D.Faktur_Pembelian.filter(function (f) { return f.supplier_id === b.supplier_id; });
    if (!milik.length) return;
    var f = milik[i % milik.length]; b.faktur_id = f.id; b.tgl_masuk = f.tanggal;
  });
  // Retur pembelian (Tahap 4): batch Vitamin C yang ED-nya ≤ 2 bulan dikembalikan sebagian ke PBF
  var RB = { 'd-b013': { qty: 20, w: CC.tambahHari(hariIni, -6) + ' 14:10', kode: 'RTB-' + CC.tambahHari(hariIni, -6).replace(/-/g, '') + '-D001' } };
  var katVit = (D.Kategori.filter(function (k) { return /vitamin|suplemen/i.test(k.nama); })[0] || {}).id || '';
  D.Diskon = [
    { id: 'd-dk1', nama: 'Diskon Member', jenis: 'persen', nilai: 5, aktif: true, berlaku: 'transaksi', min_belanja: 0, kategori_id: '' },
    { id: 'd-dk2', nama: 'Promo Vitamin', jenis: 'persen', nilai: 10, aktif: true, berlaku: 'item', min_belanja: 0, kategori_id: katVit },
    { id: 'd-dk3', nama: 'Potongan Belanja ≥ Rp 150 rb', jenis: 'nominal', nilai: 10000, aktif: true, berlaku: 'transaksi', min_belanja: 150000, kategori_id: '' }];
  D.Pajak = [{ id: 'd-pj1', nama: 'PPN', jenis: 'persen', nilai: 11, aktif: false }];
  D.Biaya_Tambahan = [
    { id: 'd-bt1', nama: 'Biaya Racik', jenis: 'nominal', nilai: 5000, aktif: true, berlaku: 'manual', bisa_ubah: false },
    { id: 'd-bt2', nama: 'Ongkos Kirim', jenis: 'nominal', nilai: 10000, aktif: true, berlaku: 'online', bisa_ubah: true }];
  // Tagihan tersimpan (Billing List): pelanggan menunggu racikan / ambil uang dulu
  var tg = function (id, nama, tipe, pel, baris, jam) {
    var tot = baris.reduce(function (a, b) { return a + b.qty * b.harga; }, 0), it = baris.reduce(function (a, b) { return a + b.qty; }, 0);
    return { id: id, nama: nama, tipe: tipe, pelanggan_nama: pel, item: it, total: tot,
      data: JSON.stringify({ tipe: tipe, pelanggan: pel ? { nama: pel } : null, baris: baris, diskon: null, biaya: [], resep: null, catatan: '' }),
      dibuat: hariIni + ' ' + jam, dibuat_oleh: 'Budi Santoso', diubah: hariIni + ' ' + jam, status: 'aktif', client_id: id };
  };
  var bp = function (pid, si) { var x = P[pid]; if (!x) return null; var sat = x.satuan[Math.min(si, x.satuan.length - 1)];
    return { pid: pid, nama: x.row.nama, satuan: sat[0], isi: sat[1], qty: 1, harga: sat[2], diskon: null, catatan: '', aturan: '' }; };
  D.Tagihan = [
    tg('d-tg1', 'Bu Ratna (ambil uang)', 'Umum', 'Ratna Sari', [bp('d-p003', 0), bp('d-p001', 1)].filter(Boolean), '11:05'),
    tg('d-tg2', 'Pesanan WA · Pak Hendra', 'Pesanan Online', 'Hendra Wijaya', [bp('d-p005', 1), bp('d-p010', 0)].filter(Boolean), '12:20')];

  // ---- Tahap 2: kartu stok yang konsisten -------------------------------------------------
  // saldo awal + barang masuk (per batch) + opname − penjualan harian = stok akhir (= jumlah sisa batch)
  var owner = 'apt. Rofifah Zarina, S.Farm.', terjual = {}, harian = {}, nLog = 0, tglOpn = CC.tambahHari(hariIni, -15);
  var OPN = { 'd-p002': -4, 'd-p009': -2, 'd-p016': -3 };
  var batalT = {}; D.Transaksi.forEach(function (t) { if (t.status === 'void') batalT[t.id] = 1; });
  D.Detail_Transaksi.forEach(function (d) {
    if (batalT[d.transaksi_id]) return;
    var q = d.qty * d.isi, k = d.produk_id + '|' + d.waktu.slice(0, 10);
    terjual[d.produk_id] = (terjual[d.produk_id] || 0) + q; harian[k] = (harian[k] || 0) + q;
  });
  var hariJual = Object.keys(harian).sort();
  D.Log_Stok = [];
  D.Produk.forEach(function (pr) {
    var bs = D.Batch.filter(function (b) { return b.produk_id === pr.id; }), jual = terjual[pr.id] || 0, opn = OPN[pr.id] || 0, pilihan = null;
    [0.6, 0.4, 0.2, 0].some(function (fr) {      // ambil porsi "masuk" terbesar yang tidak membuat saldo sempat minus
      var tamb = bs.length ? Math.floor(jual * fr / bs.length) : 0, ev = [], masuk = 0;
      var rbT = 0;
      bs.forEach(function (b) {
        var rb = RB[b.id], j = b.sisa + tamb + (rb ? rb.qty : 0); masuk += j;
        ev.push({ w: b.tgl_masuk + ' 09:15', jenis: 'masuk', qty: j, b: b.id, ref: 'MSK-' + b.tgl_masuk.replace(/-/g, '') + '-0915', pel: owner, cat: 'Penerimaan barang dari PBF' });
        if (rb) { rbT += rb.qty; ev.push({ w: rb.w, jenis: 'retur_beli', qty: -rb.qty, b: b.id, ref: rb.kode, pel: owner, cat: 'Retur ke PBF · Kedaluwarsa / ED dekat' }); }
      });
      hariJual.forEach(function (k) { var x = k.split('|'); if (x[0] === pr.id) ev.push({ w: x[1] + ' 21:30', jenis: 'penjualan', qty: -harian[k], b: '', ref: 'Rekap ' + x[1], pel: 'Kasir', cat: 'Penjualan harian (data demo)' }); });
      if (opn) ev.push({ w: tglOpn + ' 18:30', jenis: 'opname', qty: opn, b: bs[0] ? bs[0].id : '', ref: 'OPN-' + tglOpn.replace(/-/g, '') + '-1830', pel: owner, cat: 'Opname rutin pertengahan bulan' });
      var awal = pr.stok + jual - masuk - opn + rbT, saldo = awal, aman = awal >= 0;
      ev.sort(function (a, b) { return a.w < b.w ? -1 : a.w > b.w ? 1 : 0; });
      ev.forEach(function (e) { saldo += e.qty; e.saldo = saldo; if (saldo < 0) aman = false; });
      if (aman) { pilihan = { awal: awal, ev: ev, tamb: tamb }; return true; }
      return false;
    });
    bs.forEach(function (b) { b.jumlah_awal = b.sisa + pilihan.tamb + (RB[b.id] ? RB[b.id].qty : 0); });
    var ls = function (w, jenis, qty, saldo, bid, ref, pel, cat) { D.Log_Stok.push({ id: 'd-ls' + CC.pad(++nLog, 5), waktu: w, produk_id: pr.id, batch_id: bid, jenis: jenis, qty: qty, saldo: saldo, referensi: ref, pelaku: pel, catatan: cat, outlet: 'PUSAT' }); };
    ls(CC.tambahHari(hariIni, -nHari) + ' 07:00', 'saldo_awal', pilihan.awal, pilihan.awal, '', 'Saldo awal', owner, 'Saldo awal periode demo');
    pilihan.ev.forEach(function (e) { ls(e.w, e.jenis, e.qty, e.saldo, e.b, e.ref, e.pel, e.cat); });
  });
  D.Log_Stok.sort(function (a, b) { return a.waktu < b.waktu ? -1 : a.waktu > b.waktu ? 1 : 0; });
  // Faktur: harga beli per satuan = HPP ÷ (1 − diskon) ÷ 1,11 (PPN), total ≈ nilai HPP barang yang diterima
  var PR = CC.peta(D.Produk); D.Bayar_Faktur = [];
  D.Faktur_Pembelian.forEach(function (f) {
    var bs = D.Batch.filter(function (b) { return b.faktur_id === f.id; }), sub = 0, rinc = [];
    bs.forEach(function (b) {
      var pr = PR[b.produk_id], sat = P[b.produk_id].satuan, s1 = sat.length > 1 ? sat[1] : sat[0], isi = s1[1], qty = Math.max(1, Math.round(b.jumlah_awal / isi));
      var harga = Math.round(b.hpp * isi / (1 - f._dk) / 1.11);
      sub += qty * harga; rinc.push([pr.id, pr.nama, s1[0], qty, harga, b.no_batch, String(b.ed).slice(0, 10), b.id]);
    });
    f.subtotal = sub; f.diskon = Math.round(sub * f._dk); f.ppn = Math.round((sub - f.diskon) * 0.11); f.total = sub - f.diskon + f.ppn; f.rincian = JSON.stringify(rinc);
    var bayar = f._st === 'lunas' ? f.total : f._st === 'sebagian' ? bulat(f.total * 0.5, 1000) : 0;
    if (bayar) D.Bayar_Faktur.push({ id: 'd-bf' + f.id.slice(3), faktur_id: f.id, supplier_id: f.supplier_id, tanggal: f._st === 'lunas' ? CC.tambahHari(f.tanggal, Math.min(14, Math.max(0, CC.selisihHari(f.tanggal, f.jatuh_tempo) - 2))) : CC.tambahHari(hariIni, -3),
      nominal: bayar, metode: f.supplier_id === 'd-s4' ? 'Tunai' : 'Transfer', catatan: f._st === 'sebagian' ? 'Cicilan pertama' : '', pencatat: owner, dibuat: f.tanggal + ' 10:00' });
    f.dibayar = bayar; delete f._dk; delete f._st;
  });
  Object.keys(RB).forEach(function (bid) {
    var b = D.Batch.filter(function (x) { return x.id === bid; })[0], rb = RB[bid]; if (!b) return;
    var pr = PR[b.produk_id], f = D.Faktur_Pembelian.filter(function (x) { return x.id === b.faktur_id; })[0], nilai = Math.round(rb.qty * b.hpp);
    D.Retur.push({ id: 'd-rt2', jenis: 'pembelian', referensi: f ? f.no_faktur : rb.kode, tanggal: rb.w, produk_id: pr.id, batch_id: b.id, qty: rb.qty, alasan: 'Kedaluwarsa / ED dekat · ED kurang dari 2 bulan',
      nilai: nilai, layak_jual: '', pencatat: owner, kode: rb.kode, transaksi_id: '', supplier_id: b.supplier_id, faktur_id: f ? f.id : '', produk_nama: pr.nama,
      satuan: pr.satuan_dasar, qty_satuan: rb.qty, hpp: nilai, metode: '', shift_id: '', client_id: 'd-rt2' });
    if (f) f.retur += nilai;
  });
  D.Faktur_Pembelian.forEach(function (f) { f.status_bayar = CC.statusFaktur_ ? CC.statusFaktur_(f) : (f.dibayar >= f.total ? 'Lunas' : 'Belum Lunas'); });
  D.Opname = [{ id: 'd-opn1', tanggal: tglOpn + ' 18:30', pelaku: owner, item_dihitung: 24, item_selisih: 3, nilai_selisih: -(4 * 600 + 2 * 380 + 3 * 350), catatan: 'Opname rutin pertengahan bulan' }];
  D.Laporan_Stok = [
    { id: 'd-lap1', waktu: hariIni + ' 10:12', produk_id: 'd-p008', produk_nama: 'Masker Medis 3-Ply', pelapor_id: 'd-u2', pelapor: 'Budi Santoso', jenis: 'habis', catatan: 'Rak D-04 kosong, ada pembeli menanyakan masker.', status: 'baru', ditangani_oleh: '', ditangani_pada: '', client_id: 'd-lap1' },
    { id: 'd-lap2', waktu: CC.tambahHari(hariIni, -1) + ' 16:40', produk_id: 'd-p026', produk_nama: 'Salep Hidrokortison 2,5% 5 g', pelapor_id: 'd-u3', pelapor: 'Dina Kartika', jenis: 'rusak', catatan: 'Satu tube penyok, kemasan bocor.', status: 'baru', ditangani_oleh: '', ditangani_pada: '', client_id: 'd-lap2' },
    { id: 'd-lap3', waktu: CC.tambahHari(hariIni, -5) + ' 13:05', produk_id: 'd-p012', produk_nama: 'Metformin 500 mg', pelapor_id: 'd-u4', pelapor: 'apt. Rina Wijaya, S.Farm.', jenis: 'kedaluwarsa', catatan: 'Ada strip dengan ED lewat di rak A-09.', status: 'selesai', ditangani_oleh: owner, ditangani_pada: CC.tambahHari(hariIni, -5) + ' 15:20', client_id: 'd-lap3' }
  ];
  // ---- Tahap 6: Surat Pesanan contoh (1 disetujui ber-QR, 1 menunggu persetujuan, 1 draf) & riwayat notifikasi ----
  var B0 = CC.PENGATURAN_BAWAAN || {}, tSP = CC.tambahHari(hariIni, -6), SUP = CC.peta(D.Supplier);
  function snap(sid) { var x = SUP[sid] || {}; return JSON.stringify({ id: sid, nama: x.nama, alamat: x.alamat, hp: x.hp }); }
  function bSP(pid, satuan, isi, jml, bentuk, kekuatan) {
    var pr = PR['d-' + pid]; return { produk_id: pr.id, nama: pr.nama, golongan: pr.golongan, zat: pr.zat_aktif, bentuk: bentuk, kekuatan: kekuatan, satuan: satuan, isi: isi, jumlah: jml,
      jumlah_huruf: CC.terbilang_ ? CC.terbilang_(jml) : String(jml), ket: '' };
  }
  var nomor1 = CC.nomorSP_ ? CC.nomorSP_((B0.sp_format_nomor || [])[0], 'reguler', tSP, 1) : '001/SP/' + tSP.slice(0, 4);
  D.Surat_Pesanan = [
    { id: 'd-sp1', nomor: nomor1, urut: 1, jenis: 'reguler', status: 'disetujui', supplier_id: 'd-s1', tanggal: tSP, kota: (B0.sp_kota || [])[0] || 'Jakarta',
      baris: JSON.stringify([bSP('p001', 'Box', 'Box @ 10 strip x 10 tablet', 5, 'Tablet', '500 mg'), bSP('p002', 'Box', 'Box @ 10 strip x 10 kapsul', 3, 'Kapsul', '500 mg'),
        bSP('p011', 'Box', 'Box @ 3 strip x 10 kapsul', 4, 'Kapsul', '20 mg'), bSP('p008', 'Box', 'Box @ 50 lembar', 6, '', '')]),
      catatan: 'Pesanan rutin mingguan', apotek: JSON.stringify({ nama: (B0.nama_apotek || [])[0], alamat: (B0.alamat || [])[0], telepon: (B0.telepon || [])[0], izin: (B0.no_sia || [])[0] }),
      apoteker: JSON.stringify({ nama: (B0.apoteker || [])[0], sipa: (B0.no_sipa || [])[0], hp: '0812-3456-7801', jabatan: 'Apoteker Penanggung Jawab', user_id: 'd-u1' }), supplier: snap('d-s1'),
      kode: 'DEMQR7K2P9AX4M3R8TZE', sidik: '', dibuat: tSP + ' 09:10', dibuat_oleh: owner, diajukan: tSP + ' 09:12', disetujui: tSP + ' 09:20', disetujui_oleh: 'd-u1', disetujui_nama: owner,
      batal_alasan: '', batal_oleh: '', batal_waktu: '', diterima: '', faktur_id: '', diubah: tSP + ' 09:20' },
    { id: 'd-sp2', nomor: '', urut: '', jenis: 'prekursor', status: 'menunggu', supplier_id: 'd-s2', tanggal: '', kota: '',
      baris: JSON.stringify([bSP('p025', 'Box', 'Box @ 10 strip x 10 tablet', 2, 'Tablet', '30 mg')]), catatan: 'Stok menipis, permintaan resep meningkat',
      apotek: '', apoteker: '', supplier: '', kode: '', sidik: '', dibuat: CC.tambahHari(hariIni, -1) + ' 15:40', dibuat_oleh: owner, diajukan: CC.tambahHari(hariIni, -1) + ' 15:42', disetujui: '', disetujui_oleh: '', disetujui_nama: '',
      batal_alasan: '', batal_oleh: '', batal_waktu: '', diterima: '', faktur_id: '', diubah: CC.tambahHari(hariIni, -1) + ' 15:42' },
    { id: 'd-sp3', nomor: '', urut: '', jenis: 'oot', status: 'draf', supplier_id: 'd-s3', tanggal: '', kota: '',
      baris: JSON.stringify([bSP('p029', 'Box', 'Box @ 10 strip x 10 kapsul', 1, 'Kapsul', '50 mg')]), catatan: '',
      apotek: '', apoteker: '', supplier: '', kode: '', sidik: '', dibuat: hariIni + ' 08:15', dibuat_oleh: owner, diajukan: '', disetujui: '', disetujui_oleh: '', disetujui_nama: '',
      batal_alasan: '', batal_oleh: '', batal_waktu: '', diterima: '', faktur_id: '', diubah: hariIni + ' 08:15' }
  ];
  var senin = CC.tambahHari(hariIni, -((CC.lokal(CC.dariTgl(hariIni + ' 12:00')).getUTCDay() + 6) % 7));
  D.Antrean_Notif = [
    { id: 'd-n1', kanal: 'email', tujuan: 'owner@demo.alaminpos', pesan: 'Ringkasan mingguan (contoh)', status: 'terkirim', percobaan: 1, dibuat: senin + ' 07:00', dikirim: senin + ' 07:03', galat: '',
      nama: owner, subjek: 'Ringkasan mingguan ' + ((B0.nama_apotek || [])[0] || 'Apotek') + ' · ' + (CC.tglPanjang_ ? CC.tglPanjang_(senin) : senin), html: '', event: 'ringkasan', ref: senin, diambil: senin + ' 07:03', respon: 'Mode demo: contoh riwayat' }
  ];
  // ---- Tahap 7 (B): stok per lokasi (Gudang/Etalase), riwayat mutasi, buku kas ----
  // Batch contoh semula = Etalase. Sebagian dipindah ke baris Gudang (nomor batch & ED sama); 3 obat sengaja perlu dipindah ke etalase.
  var GUD = { 'd-b007': 90, 'd-b017': 250, 'd-b018': 150, 'd-b024': 150, 'd-b028': 50, 'd-b032': 80, 'd-b019': 50, 'd-b021': -1, 'd-b029': -1 }, BB = CC.peta(D.Batch);
  Object.keys(GUD).forEach(function (bid) {
    var b = BB[bid]; if (!b) return; var q = GUD[bid] < 0 ? b.sisa : Math.min(b.sisa, GUD[bid]); if (q <= 0) return;
    b.sisa -= q; b.lokasi = '';
    D.Batch.push({ id: 'd-bg' + bid.slice(3), produk_id: b.produk_id, no_batch: b.no_batch, ed: b.ed, jumlah_awal: 0, sisa: q, tgl_masuk: b.tgl_masuk, supplier_id: b.supplier_id,
      faktur_id: b.faktur_id, hpp: b.hpp, outlet: 'PUSAT', lokasi: 'gudang' });
  });
  D.Batch.forEach(function (b) { if (b.lokasi === undefined) b.lokasi = ''; });
  D.Mutasi_Stok = [];
  [[6, '08:20', [['d-b024', 50, 'Botol', 1]]], [2, '08:15', [['d-b017', 100, 'Strip', 10], ['d-b018', 50, 'Strip', 5]]]].forEach(function (m, i) {
    var t = CC.tambahHari(hariIni, -m[0]), ref = 'MUT-' + t.replace(/-/g, '') + '-' + m[1].replace(':', '') + '-D00' + (i + 1);
    m[2].forEach(function (x, k) {
      var b = BB[x[0]], pr = PR[b.produk_id];
      D.Mutasi_Stok.push({ id: 'd-mt' + (i + 1) + '-' + (k + 1), waktu: t + ' ' + m[1], ref: ref, produk_id: b.produk_id, produk_nama: pr.nama, no_batch: b.no_batch, ed: String(b.ed).slice(0, 10),
        dari: 'gudang', ke: 'etalase', qty: x[1], satuan: x[2], qty_satuan: x[3], pelaku: i ? 'Budi Santoso' : 'Dina Kartika', catatan: 'Isi ulang rak', batch_dari: 'd-bg' + x[0].slice(3), batch_ke: b.id });
    });
  });
  // Buku kas (Kas tunai apotek & Bank): entri manual Owner. Tanggal mulai & saldo awal ada di CC.DEMO_SETELAN_T7 (mode demo).
  D.Buku_Kas = [];
  var kb = function (id, h, akun, jenis, kat, nom, ket, pas) { D.Buku_Kas.push({ id: id, tanggal: CC.tambahHari(hariIni, -h), akun: akun, jenis: jenis, kategori: kat, nominal: nom, keterangan: ket, ref: '', sumber: 'manual', pencatat: owner, dibuat: CC.tambahHari(hariIni, -h) + ' 17:00', pasangan: pas || '' }); };
  kb('d-kb1', 28, 'kas', 'masuk', 'Modal / setoran pemilik', 2000000, 'Tambahan modal kas toko');
  [22, 15, 8, 1].forEach(function (h, i) { var id = 'd-kb' + (2 + i); kb(id, h, 'kas', 'keluar', 'Setor tunai ke bank', 1500000, 'Setoran mingguan', id + '-2'); kb(id + '-2', h, 'bank', 'masuk', 'Setor tunai ke bank', 1500000, 'Setoran mingguan', id); });
  kb('d-kb6', 10, 'kas', 'keluar', 'Ambil pemilik (prive)', 1500000, 'Keperluan pribadi Owner');
  kb('d-kb7', 2, 'bank', 'keluar', 'Biaya administrasi bank', 15000, 'Biaya admin bulanan');
  return D;
};
/* Tahap 7: pengaturan contoh yang dipakai MODE DEMO peramban (server memakai pengaturan Owner) */
CC.DEMO_PERSEN_GOL = { 'Member': 3, 'Klinik / Instansi': 8, 'Grosir / Toko Obat': 10 };
CC.DEMO_SETELAN_T7 = function (hariIni) {
  return { harga_golongan: JSON.stringify(CC.DEMO_PERSEN_GOL), kas_mulai: CC.tambahHari(hariIni, -30), kas_saldo_awal: '1500000', bank_saldo_awal: '12000000',
    bank_nama: 'BCA 123-456-7890 a.n. Apotek Al Amin' };
};

/* 1.3.1 — Hasil baca AI TIRUAN untuk contoh foto faktur (img/demo/faktur-contoh.jpg). Hanya dipakai mode demo.
 * Isinya sama persis dengan yang tercetak di gambar contoh; 1 baris sengaja obat baru (Lansoprazole) dan 1 ED ditandai ragu. */
CC.DEMO_FAKTUR_AI = {
  supplier: 'PT MITRA FARMA NUSANTARA', npwp: '01.234.567.0-012.000', no_faktur: 'MFN/2612/04871', tanggal: '2026-12-19', jatuh_tempo: '2027-01-18',
  barang: [
    { nama: 'PARACETAMOL 500MG TAB 10X10', kode: 'PCT500', no_batch: 'PCT2611A', ed: '2029-08', qty: 5, bonus: 0, satuan: 'BOX', harga: 36000, diskon_persen: 0, diskon_rp: 0, subtotal: 180000, ragu: [] },
    { nama: 'AMOXICILLIN 500MG KAPS 10X10', kode: 'AMX500', no_batch: 'AMX24117', ed: '2028-05', qty: 3, bonus: 0, satuan: 'BOX', harga: 58500, diskon_persen: 5, diskon_rp: 0, subtotal: 166725, ragu: [] },
    { nama: 'CETIRIZINE HCL 10MG TAB', kode: 'CTZ10', no_batch: 'CT2610B', ed: '2028-11', qty: 10, bonus: 2, satuan: 'STRIP', harga: 4100, diskon_persen: 0, diskon_rp: 0, subtotal: 41000, ragu: [] },
    { nama: 'OMEPRAZOLE 20MG CAPS 3X10', kode: 'OMZ20', no_batch: 'OMZ2609', ed: '2028-03', qty: 2, bonus: 0, satuan: 'BOX', harga: 27600, diskon_persen: 0, diskon_rp: 0, subtotal: 55200, ragu: ['ed'] },
    { nama: 'VIT C 1000MG TUBE @10', kode: 'VTC1000', no_batch: 'VC261205', ed: '2028-12', qty: 6, bonus: 0, satuan: 'TUBE', harga: 26500, diskon_persen: 0, diskon_rp: 0, subtotal: 159000, ragu: [] },
    { nama: 'LANSOPRAZOLE 30MG CAPS 3X10', kode: 'LNZ30', no_batch: 'LNZ2611', ed: '2028-09', qty: 2, bonus: 0, satuan: 'BOX', harga: 31000, diskon_persen: 0, diskon_rp: 0, subtotal: 62000, ragu: [] }
  ],
  diskon_faktur: 0, ppn_persen: 11, ppn_rp: 73032, total: 736957, catatan: 'Stempel & tanda tangan penerima ada di bawah faktur.', ragu: []
};
