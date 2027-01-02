/* =====================================================================
 * ALAMIN POS — Impor data dari Excel (Pengaturan › Impor dari Excel, khusus Owner)  · v1.11.0
 *  1 pilih data & berkas → 2 cocokkan kolom → 3 periksa → 4 impor per potongan (bisa dilanjutkan bila internet putus)
 *  Berkas dibaca di perangkat. Aturan merapikan data ada di js/logika/impor.js dan diperiksa ulang oleh server.
 * ===================================================================== */
var Impor = (function () {
  var S = kosong('produk');
  function kosong(jenis) { return { tahap: 1, jenis: jenis, ada: 'lewati', stok: true, lokasi: 'etalase', gol: '', satuan: 'Pcs', cadang: true, saring: 'semua', tampil: 15 }; }
  function J() { return CC.IMPOR[S.jenis]; }
  function acak() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2); }
  function lembar() { return S.lembar[S.iLembar]; }
  function hurufKol(i) { var s = ''; i++; while (i > 0) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; }
  function tampilNilai(v) { return v === '' || v == null ? '' : typeof v === 'number' ? CC.imporTeks_(v) : String(v); }

  function pasangLembar(i) {
    S.iLembar = i; var b = lembar().baris; S.kepala = CC.imporCariKepala(S.jenis, b); S.peta = CC.imporTebakPeta(S.jenis, b[S.kepala] || []);
  }
  function wajibKurang() { return J().kolom.filter(function (k) { return k[2] && S.peta[k[0]] === undefined; }).map(function (k) { return k[1]; }); }

  function hitung() {
    var b = lembar().baris, h = CC.imporSusun(S.jenis, b.slice(S.kepala + 1), S.peta, S.kepala + 2, { golongan: S.gol, satuan: S.satuan, tanpaHarga: S.tanpaHarga });
    var idx = CC.imporIndeks(S.jenis, S.siap.ada.map(function (r) { return { id: r[0], nama: r[1], kode: r[2], barcode: r[3], hp: r[4], isi: r[5], kosongHarga: r[6] }; }));
    var n = { baru: 0, ada: 0, contoh: 0, stok: 0, stokTetap: 0, batch: 0, tanpaEd: 0, lewatEd: 0, nilai: 0, gol: {}, isiHarga: 0 }, hari = Fmt.hariIni();
    h.item = h.item.filter(function (x) {
      var a = CC.imporCocok(S.jenis, x, idx);
      if (a && CC.imporContoh_(a.id)) { n.contoh++; h.galat.push({ no: x.no[0], nama: x.nama, pesan: 'Sama dengan data contoh "' + a.nama + '".' }); return false; }
      x._ada = a ? a.nama : ''; if (a) n.ada++; else n.baru++;
      if (S.jenis === 'produk') {
        if (a && a.kosongHarga && !x.tanpa) n.isiHarga++;
        if (!a) n.gol[x.gol || ''] = (n.gol[x.gol || ''] || 0) + 1;
        if (S.stok && x.batch.length) {
          if (a && a.isi) { n.stokTetap++; x._tetap = true; }
          else { n.stok++; x.batch.forEach(function (t) { n.batch++; n.nilai += t.qty * x.hpp; if (!t.ed && x.gol !== 'Alkes' && x.gol !== 'Lainnya') n.tanpaEd++; if (t.ed && t.ed < hari) n.lewatEd++; }); }
        }
      }
      return true;
    });
    h.tanpaGol = S.jenis === 'produk' ? h.item.filter(function (x) { return !x._ada && x.golDari === 'pilihan'; }).length : 0;
    h.galat.sort(function (a, b) { return a.no - b.no; }); h.n = n; S.hasil = h; return h;
  }

  /* ------------------------------------------------------------ tampilan */
  function kepala(ket) { return '<div class="kepala-hal"><div><h2>Impor dari Excel</h2><p>' + ket + '</p></div>' + (S.tahap > 1 && !S.jalan ? '<div class="aksi"><button class="btn" data-aksi="ulangImpor">' + ik('rotate-ccw', 's') + 'Mulai ulang</button></div>' : '') + '</div>'; }
  function langkah() { return '<ol class="im-langkah">' + ['Pilih berkas', 'Cocokkan kolom', 'Periksa', 'Selesai'].map(function (t, i) { return '<li class="' + (i + 1 < S.tahap ? 'lewat' : i + 1 === S.tahap ? 'kini' : '') + '"' + (i + 1 === S.tahap ? ' aria-current="step"' : '') + '><i>' + (i + 1 < S.tahap ? ik('check', 's') : i + 1) + '</i><span>' + t + '</span></li>'; }).join('') + '</ol>'; }
  function status(jenis, judul, isi) { return '<div class="cad-status ' + jenis + '">' + ik(jenis === 'sukses' ? 'circle-check' : jenis === 'bahaya' ? 'circle-alert' : 'triangle-alert', 's') + '<div><b>' + judul + '</b><small>' + isi + '</small></div></div>'; }
  function saklar(nama, label, ket, on) { return '<label class="im-saklar"><span><b>' + label + '</b><small>' + ket + '</small></span><span class="saklar"><input type="checkbox" data-op="' + nama + '"' + (on ? ' checked' : '') + '><span></span></span></label>'; }

  function tahap1() {
    var P = [['produk', 'pill', 'Obat & stok', 'Nama, harga, satuan, kategori, stok awal, nomor batch, kedaluwarsa'], ['pelanggan', 'users', 'Pelanggan', 'Nama, nomor HP, alamat, kategori'], ['supplier', 'truck', 'Supplier / PBF', 'Nama, telepon, alamat, tempo bayar']];
    return kepala('Pindahkan data dari sistem kasir lama. Berkas dibaca di perangkat ini, dan tidak ada yang tersimpan sebelum Anda menekan Impor.') + langkah() +
      '<div class="kartu"><h3>1. Data apa yang mau diimpor?</h3><div class="im-jenis" role="radiogroup">' + P.map(function (x) {
        return '<button role="radio" aria-checked="' + (S.jenis === x[0]) + '" class="' + (S.jenis === x[0] ? 'aktif' : '') + '" data-jenis="' + x[0] + '">' + ik(x[1]) + '<span><b>' + x[2] + '</b><small>' + x[3] + '</small></span></button>';
      }).join('') + '</div>' +
      '<h3 style="margin-top:20px">2. Pilih berkas Excel</h3><label class="im-jatuh" id="imJatuh">' + ik('upload') + '<b>' + (S.baca ? 'Membaca berkas…' : 'Pilih atau letakkan berkas di sini') + '</b><small>.xlsx, .xls, atau .csv · maksimal 25 MB</small><input type="file" id="imBerkas" accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt,.xml,.htm,.html,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"' + (S.baca ? ' disabled' : '') + '></label>' +
      (S.galat ? status('bahaya', 'Berkas belum bisa dibaca', esc(S.galat)) : '') +
      '<div class="im-baris"><button class="btn" data-aksi="contohImpor">' + ik('download', 's') + 'Unduh contoh Excel ' + esc(J().judul.toLowerCase()) + '</button><span class="redup kecil">Dipakai bila sistem lama tidak bisa mengekspor Excel.</span></div></div>' +
      '<div class="kartu"><h3>Yang perlu diketahui</h3><ul class="im-tahu"><li>Susunan kolom bebas. Nama kolom dikenali otomatis dan bisa Anda ubah.</li><li>Impor pelanggan dan supplier dilakukan terpisah, satu per satu.</li><li>Riwayat penjualan, saldo piutang, dan hutang PBF dari sistem lama <b>tidak ikut</b>. Simpan berkas lamanya sebagai arsip.</li><li>Paling aman saat apotek tutup, supaya stok di Excel tidak berubah lagi.</li></ul></div>';
  }
  function tahap2() {
    var L = lembar(), b = L.baris, kep = b[S.kepala] || [], contoh = b.slice(S.kepala + 1, S.kepala + 40), kurang = wajibKurang(), lebar = b.reduce(function (a, r) { return Math.max(a, r.length); }, 0);
    var opsi = []; for (var i = 0; i < lebar; i++) opsi.push([i, hurufKol(i) + ' · ' + (tampilNilai(kep[i]) || 'tanpa judul').slice(0, 40)]);
    return kepala('Berkas <b>' + esc(S.nama) + '</b>. Pastikan setiap data diambil dari kolom yang benar.') + langkah() +
      '<div class="kartu"><div class="im-dua">' +
      (S.lembar.length > 1 ? '<div class="medan"><label for="imLembar">Lembar Excel</label><select class="input" id="imLembar">' + S.lembar.map(function (x, i) { return '<option value="' + i + '"' + (i === S.iLembar ? ' selected' : '') + '>' + esc(x.nama) + ' (' + Fmt.angka(x.baris.length) + ' baris)</option>'; }).join('') + '</select></div>' : '') +
      '<div class="medan"><label for="imKepala">Baris judul kolom</label><select class="input" id="imKepala">' + b.slice(0, 20).map(function (r, i) { return '<option value="' + i + '"' + (i === S.kepala ? ' selected' : '') + '>Baris ' + (i + 1) + ': ' + esc(r.filter(function (x) { return x !== ''; }).slice(0, 4).map(tampilNilai).join(', ').slice(0, 60) || '(kosong)') + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="im-peta">' + J().kolom.map(function (k) {
        var i = S.peta[k[0]], c = ''; if (i !== undefined) for (var j = 0; j < contoh.length && !c; j++) c = tampilNilai(contoh[j][i]);
        return '<div class="im-kol' + (i === undefined ? k[2] ? ' kurang' : ' kosongan' : '') + '"><label for="imK_' + k[0] + '">' + esc(k[1]) + (k[2] ? ' <em>wajib</em>' : '') + '</label><select class="input" id="imK_' + k[0] + '" data-kol="' + k[0] + '"><option value="">' + (k[2] ? 'Pilih kolom…' : 'Tidak ada') + '</option>' +
          opsi.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === i ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select><small>' + (c ? 'Contoh isi: ' + esc(c.slice(0, 50)) : i === undefined ? '' : 'Kolom ini kosong') + '</small></div>';
      }).join('') + '</div>' +
      (S.jenis === 'produk' && S.peta.harga_jual === undefined ? status('waspada', 'Kolom harga jual tidak ditemukan', 'Barang dan stoknya tetap bisa dimasukkan, tetapi belum bisa dijual sampai harganya diisi. Bila sebenarnya ada, pilih kolomnya di atas.') : '') +
      (S.jenis === 'produk' ? '<p class="redup kecil">Harga dan jumlah stok harus dalam <b>satuan terkecil</b>, misalnya per tablet. Bila stok di sistem lama dicatat per box, ubah dulu di Excel.</p>' : '') +
      '<div class="im-kaki"><span class="kecil ' + (kurang.length ? 'im-merah' : 'redup') + '">' + (kurang.length ? 'Belum dipilih: ' + esc(kurang.join(', ')) + '.' : Fmt.angka(Math.max(0, b.length - S.kepala - 1)) + ' baris akan diperiksa.') + '</span><button class="btn utama" data-aksi="periksaImpor"' + (kurang.length ? ' disabled' : '') + '>Periksa data' + ik('chevron-right', 's') + '</button></div></div>';
  }
  function kotak(n, label, kelas, saring) { return '<button class="im-angka ' + (kelas || '') + (S.saring === saring ? ' aktif' : '') + '" data-saring="' + saring + '" aria-pressed="' + (S.saring === saring) + '"><b>' + Fmt.angka(n) + '</b><small>' + label + '</small></button>'; }
  function barisItem(x) {
    var ket, kanan;
    if (S.jenis === 'produk') {
      var stok = x.batch.reduce(function (a, b) { return a + b.qty; }, 0), ed = x.batch.map(function (b) { return b.ed; }).filter(Boolean).sort()[0];
      ket = [x.kode, x.kategori, x._ada && x.golDari === 'pilihan' ? '' : x.gol || 'golongan belum dipilih', x.satuan.slice(1).map(function (s) { return '1 ' + s[0] + ' = ' + Fmt.angka(s[1]) + ' ' + x.satuan[0][0] + ' (' + Fmt.rp(s[2]) + ')'; }).join(', '), x.satuan[0][3] ? Object.keys(x.satuan[0][3]).map(function (k) { return 'Harga ' + k.slice(1) + ' ' + Fmt.rp(x.satuan[0][3][k]); }).join(', ') : ''].filter(Boolean).join(' · ');
      kanan = '<b>' + (x.tanpa ? 'Belum ada harga' : Fmt.rp(x.harga)) + '</b><small>' + (S.stok && stok ? x._tetap ? 'stok lama tetap' : 'stok ' + Fmt.angka(stok) + ' ' + esc(x.satuan[0][0]) + (ed ? ' · ED ' + Fmt.tgl(ed) : '') : 'tanpa stok') + '</small>';
    } else { ket = [x.hp, x.alamat, S.jenis === 'pelanggan' ? x.kategori : x.tempo !== '' ? 'tempo ' + x.tempo + ' hari' : ''].filter(Boolean).join(' · '); kanan = ''; }
    return '<div class="daftar-i im-item"><div class="tengah"><b>' + esc(x.nama) + '</b><small>' + esc(ket) + '</small></div>' + (kanan ? '<div class="im-kanan">' + kanan + '</div>' : '') + '<span class="chip ' + (x._ada ? 'info' : 'sukses') + '">' + (x._ada ? S.ada === 'perbarui' ? 'Diperbarui' : 'Sudah ada' : 'Baru') + '</span></div>';
  }
  function barisPesan(x, jenis) { return '<div class="daftar-i im-item"><span class="im-no">Baris ' + x.no + '</span><div class="tengah"><b>' + esc(x.nama || '(tanpa nama)') + '</b><small class="' + (jenis === 'galat' ? 'im-merah' : '') + '">' + esc(x.pesan) + '</small></div></div>'; }
  function tahap3() {
    var h = hitung(), n = h.n, p = S.jenis === 'produk', akan = n.baru + (S.ada === 'perbarui' ? n.ada : p ? 0 : 0), adaStokSusulan = p && S.stok && S.ada === 'lewati' && h.item.some(function (x) { return x._ada && x.batch.length && !x._tetap; });
    var L = S.saring === 'galat' ? h.galat : S.saring === 'ingat' ? h.ingat : h.item.filter(function (x) { return S.saring === 'baru' ? !x._ada : S.saring === 'ada' ? x._ada : true; });
    var golKurang = p && h.tanpaGol > 0 && !S.gol, bisa = (akan > 0 || adaStokSusulan) && !golKurang, sat = J().satuan;
    return kepala('Belum ada yang tersimpan. Periksa dulu, lalu tekan Impor.') + langkah() +
      (S.siap.contoh ? status('waspada', 'Data contoh masih ada di aplikasi', 'Sebaiknya hapus dulu di <a href="#/pengaturan/data">Data & Cadangan</a>. Perhatian: transaksi pada produk contoh ikut terhapus, termasuk stok yang pernah Anda tambahkan ke produk contoh itu.') : '') +
      '<div class="im-angka-baris">' + kotak(h.item.length, 'Terbaca', '', 'semua') + kotak(n.baru, 'Baru', 'sukses', 'baru') + kotak(n.ada, 'Sudah ada', 'info', 'ada') + kotak(h.ingat.length, 'Catatan', 'waspada', 'ingat') + kotak(h.galat.length, 'Tidak bisa diimpor', 'bahaya', 'galat') + '</div>' +
      '<div class="kartu"><h3>Pengaturan impor</h3>' +
      (h.tanpaGol ? '<div class="medan' + (golKurang ? ' galat' : '') + '" style="margin-top:12px"><label for="imGol">Golongan untuk ' + Fmt.angka(h.tanpaGol) + ' obat yang golongannya kosong</label><select class="input" id="imGol"><option value="">Pilih golongan…</option>' + S.siap.golongan.map(function (g) { return '<option value="' + esc(g[0]) + '"' + (g[0] === S.gol ? ' selected' : '') + '>' + esc(g[1]) + (g[2] ? ' (wajib resep)' : '') + '</option>'; }).join('') + '</select><div class="bantu">Golongan menentukan obat wajib resep. Untuk hasil paling tepat, isi kolom Golongan di Excel. Bisa juga diubah satu per satu di Inventori.</div></div>' : '') +
      (p && S.peta.satuan === undefined ? '<div class="medan" style="margin-top:12px"><label for="imSat">Satuan terkecil (kolomnya tidak ada di Excel)</label><input class="input" id="imSat" maxlength="20" value="' + esc(S.satuan) + '"></div>' : '') +
      (n.ada ? '<div class="medan" style="margin-top:12px"><label>' + Fmt.angka(n.ada) + ' ' + sat + ' sudah ada di aplikasi</label><div class="segmen penuh"><button type="button" data-ada="lewati" class="' + (S.ada === 'lewati' ? 'aktif' : '') + '">Lewati</button><button type="button" data-ada="perbarui" class="' + (S.ada === 'perbarui' ? 'aktif' : '') + '">Perbarui dari Excel</button></div><div class="bantu">' + (S.ada === 'lewati' ? 'Data di aplikasi tidak diubah.' : p ? 'Harga dan kolom yang terisi di Excel menggantikan data di aplikasi. Kolom kosong tidak menghapus apa pun.' : 'Kolom yang terisi di Excel menggantikan data di aplikasi.') + '</div></div>' : '') +
      (p && h.tanpaHarga ? saklar('tanpaHarga', 'Masukkan barang yang belum ada harganya', Fmt.angka(h.tanpaHarga) + ' barang. Stoknya masuk, tetapi terkunci di Kasir sampai harga jualnya diisi.', S.tanpaHarga) : '') +
      (p && S.peta.stok !== undefined ? saklar('stok', 'Isi stok awal', n.stokTetap ? Fmt.angka(n.stokTetap) + ' obat sudah punya stok di aplikasi. Stoknya tidak diubah.' : 'Hanya untuk obat yang belum punya stok di aplikasi.', S.stok) +
        (S.stok ? '<div class="medan"><label>Letak stok awal</label><div class="segmen penuh"><button type="button" data-lok="etalase" class="' + (S.lokasi === 'etalase' ? 'aktif' : '') + '">Etalase</button><button type="button" data-lok="gudang" class="' + (S.lokasi === 'gudang' ? 'aktif' : '') + '">Gudang</button></div></div>' : '') : '') +
      saklar('cadang', 'Cadangkan database dulu', 'Salinan disimpan ke Google Drive, jadi keadaan sebelum impor bisa dipulihkan.', S.cadang) +
      (p && S.stok && n.stok ? '<div class="im-ringkas"><span>Stok awal</span><b>' + Fmt.angka(n.stok) + ' obat, ' + Fmt.angka(n.batch) + ' batch</b><span>Nilai modal stok</span><b>' + Fmt.rp(n.nilai) + '</b>' + (n.tanpaEd ? '<span>Tanpa tanggal kedaluwarsa</span><b class="im-kuning">' + Fmt.angka(n.tanpaEd) + ' batch</b>' : '') + (n.lewatEd ? '<span>Sudah kedaluwarsa</span><b class="im-merah">' + Fmt.angka(n.lewatEd) + ' batch</b>' : '') + '</div>' : '') +
      (n.tanpaEd ? '<p class="redup kecil">Batch tanpa tanggal kedaluwarsa tetap bisa dijual, tetapi aplikasi tidak bisa memberi peringatan. Isi tanggalnya di Excel bila ada.</p>' : '') + (n.lewatEd ? '<p class="redup kecil">Batch yang sudah kedaluwarsa tetap dicatat, tetapi tidak bisa dijual.</p>' : '') +
      '<div class="im-kaki"><button class="btn" data-aksi="kembaliPeta">' + ik('chevron-left', 's') + 'Kolom</button><button class="btn utama besar" data-aksi="jalankanImpor"' + (bisa ? '' : ' disabled') + '>' + ik('upload', 's') + (golKurang ? 'Pilih golongan dulu' : akan ? 'Impor ' + Fmt.angka(akan) + ' ' + sat : adaStokSusulan ? 'Isi stok awal' : 'Tidak ada yang diimpor') + '</button></div></div>' +
      '<div class="kartu"><div class="kartu-kepala"><h3>' + { semua: 'Semua ' + sat, baru: 'Akan ditambahkan', ada: 'Sudah ada di aplikasi', ingat: 'Dirapikan otomatis', galat: 'Tidak bisa diimpor' }[S.saring] + '</h3>' +
      (h.galat.length || h.ingat.length ? '<button class="btn kecil" data-aksi="unduhMasalah">' + ik('download', 's') + 'Unduh daftar masalah</button>' : '') + '</div>' +
      (L.length ? '<div class="daftar">' + L.slice(0, S.tampil).map(function (x) { return S.saring === 'galat' || S.saring === 'ingat' ? barisPesan(x, S.saring) : barisItem(x); }).join('') + '</div>' + (L.length > S.tampil ? '<button class="btn penuh" style="margin-top:12px" data-aksi="lagiImpor">Tampilkan lagi (' + Fmt.angka(L.length - S.tampil) + ')</button>' : '') : '<div class="kosong kecil">Tidak ada.</div>') + '</div>';
  }
  function tahap4() {
    var R = S.lari, total = R.potong.length, persen = Math.round(R.i / total * 100), t = R.total, sat = J().satuan;
    if (!R.selesai) return kepala('Jangan tutup aplikasi sampai selesai.') + langkah() + '<div class="kartu im-jalan"><h3>' + (R.galat ? 'Impor berhenti di tengah jalan' : R.tahap === 'cadang' ? 'Mencadangkan database…' : 'Mengimpor ' + Fmt.angka(R.n) + ' ' + sat + '…') + '</h3><div class="im-batang" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + persen + '"><i style="width:' + persen + '%"></i></div><p class="redup kecil">Bagian ' + R.i + ' dari ' + total + ' selesai</p>' +
      (R.galat ? status('bahaya', esc(R.galat), 'Yang sudah masuk tetap aman dan tidak akan dobel saat dilanjutkan.') + '<div class="im-kaki"><button class="btn utama" data-aksi="lanjutImpor">' + ik('rotate-ccw', 's') + 'Lanjutkan</button></div>' : '') + '</div>';
    return kepala('Data dari <b>' + esc(S.nama) + '</b> sudah diproses.') + langkah() + '<div class="kartu">' + status(t.nGalat ? 'waspada' : 'sukses', t.nGalat ? 'Selesai, dengan ' + Fmt.angka(t.nGalat) + ' baris ditolak server' : 'Impor selesai', S.jenis === 'produk' ? 'Obat sudah bisa dicari di Inventori dan Kasir.' : 'Data sudah bisa dipakai.') +
      '<div class="im-ringkas"><span>Ditambahkan</span><b>' + Fmt.angka(t.baru) + '</b><span>Diperbarui</span><b>' + Fmt.angka(t.ubah) + '</b><span>Dilewati karena sudah ada</span><b>' + Fmt.angka(t.lewati) + '</b>' + (S.jenis === 'produk' ? '<span>Stok awal diisi</span><b>' + Fmt.angka(t.stok) + ' obat</b><span>Nilai modal stok</span><b>' + Fmt.rp(t.nilai) + '</b><span>Kategori baru</span><b>' + Fmt.angka(t.kategori) + '</b>' : '') + '<span>Tidak diimpor dari Excel</span><b>' + Fmt.angka(S.hasil.galat.length) + '</b></div>' +
      (t.galat.length ? '<div class="daftar">' + t.galat.slice(0, 30).map(function (x) { return barisPesan(x, 'galat'); }).join('') + '</div>' : '') +
      '<div class="im-kaki">' + (S.hasil.galat.length || t.galat.length ? '<button class="btn" data-aksi="unduhMasalah">' + ik('download', 's') + 'Unduh daftar masalah</button>' : '<button class="btn" data-aksi="ulangImpor">Impor data lain</button>') + '<a class="btn utama" href="#/' + { produk: 'library', pelanggan: 'pelanggan', supplier: 'supplier' }[S.jenis] + '">Lihat ' + { produk: 'Inventori', pelanggan: 'Pelanggan', supplier: 'Supplier' }[S.jenis] + '</a></div></div>' +
      (S.jenis === 'produk' ? '<div class="kartu"><h3>Setelah ini</h3><ul class="im-tahu"><li>Cocokkan 10–20 obat secara acak: harga, stok, dan kedaluwarsa.</li><li>Cetak Lembar Opname di Inventori untuk mencocokkan stok fisik.</li><li>Stok hasil impor tercatat sebagai Saldo awal di Kartu Stok, bukan sebagai pembelian.</li>' + (S.tanpaHarga ? '<li>Isi harga jual: di Inventori pilih <b>Belum ada harga</b>, atau lengkapi kolom harga di Excel lalu impor lagi.</li>' : '') + '</ul></div>' : '');
  }

  /* ------------------------------------------------------------ jalan */
  function gambar(awal) {
    if (!S.w || (!S.w.isConnected && !awal)) return;                       // pengguna sedang di halaman lain; digambar saat kembali
    var fokus = document.activeElement && document.activeElement.id, y = window.scrollY, kembali = S.w.querySelector('.kembali-atur');
    S.w.innerHTML = '<div class="im">' + [tahap1, tahap2, tahap3, tahap4][S.tahap - 1]() + '</div>'; if (kembali) S.w.insertBefore(kembali, S.w.firstChild);
    if (S.gulir) { S.gulir = false; window.scrollTo(0, 0); } else window.scrollTo(0, y); if (fokus) { var f = document.getElementById(fokus); if (f) f.focus({ preventScroll: true }); }
  }
  function ke(t) { S.tahap = t; S.gulir = true; gambar(); }
  function pilihBerkas(f) {
    if (!f || S.baca) return; var s = S; s.baca = true; s.galat = ''; gambar();
    BacaExcel.berkas(f).then(function (L) {
      s.baca = false; s.lembar = L; s.nama = f.name; if (S !== s) return;
      var skor = L.map(function (l) { return Object.keys(CC.imporTebakPeta(s.jenis, l.baris[CC.imporCariKepala(s.jenis, l.baris)] || [])).length; }), nama = s.jenis === 'produk' ? /obat|barang|produk|stok|item/i : s.jenis === 'pelanggan' ? /pelanggan|customer|member|pasien/i : /supplier|pbf|distributor/i;
      var pas = L.map(function (l, i) { return skor[i] + (nama.test(l.nama) ? 3 : 0); }); pasangLembar(pas.indexOf(Math.max.apply(null, pas))); ke(2);
    }).catch(function (er) { s.baca = false; s.galat = er.message; gambar(); });
  }
  /* Berkas yang sama sekali tidak berisi harga → tawarkan masuk tanpa harga. Barang di aplikasi yang belum berharga & ada harganya di Excel → langsung mode perbarui. */
  function siapkanHarga(s) {
    if (s.jenis !== 'produk') return; var b = s.lembar[s.iLembar].baris, i = s.peta.harga_jual; s.tanpaHarga = i === undefined || !b.slice(s.kepala + 1).some(function (r) { return CC.imporAngka(r[i]) > 0; });
    if (hitung().n.isiHarga) s.ada = 'perbarui';
  }
  function periksa(btn) {
    var s = S; Form.sibuk(btn, true, 'Memeriksa…');
    API.panggil('impor.siap', { jenis: s.jenis }, { baca: true, batasMs: 60000 }).then(function (d) { if (S !== s) return; s.siap = d; siapkanHarga(s); s.saring = 'semua'; s.tampil = 15; ke(3); })
      .catch(function (er) { Form.sibuk(btn, false); Toast.galat(/Aksi tidak dikenal/.test(er.message) ? 'Server belum diperbarui ke V.0.6. Ikuti Panduan Pembaruan bagian server dulu.' : er.message); });
  }
  function mulai() {
    var item = S.hasil.item.filter(function (x) { return !x._ada || S.ada === 'perbarui' || (S.jenis === 'produk' && S.stok && x.batch.length && !x._tetap); }).map(function (x) { var o = Object.assign({}, x); delete o._ada; delete o._tetap; return o; }), P = [];
    var dilewati = S.hasil.item.length - item.length; for (var i = 0; i < item.length; i += CC.IMPOR_POTONG) P.push({ id: 'imp-' + acak(), item: item.slice(i, i + CC.IMPOR_POTONG) });
    S.lari = { potong: P, n: item.length, i: 0, tahap: S.cadang ? 'cadang' : 'kirim', total: { baru: 0, ubah: 0, lewati: dilewati, stok: 0, nilai: 0, kategori: 0, nGalat: 0, galat: [] } }; ke(4); lanjut();
  }
  function lanjut() {
    var s = S, R = s.lari, opsi = { ada: s.ada, stok: s.stok, lokasi: s.lokasi }, coba = 0; if (s.jalan) return; s.jalan = true; R.galat = '';
    function jaga(e) { e.preventDefault(); e.returnValue = ''; } window.addEventListener('beforeunload', jaga); if (S === s) gambar();
    function satu() {
      if (R.tahap === 'cadang') return API.panggil('cadangan.buat', {}, { diam: true, batasMs: 180000 }).then(function () { R.tahap = 'kirim'; gambar(); return satu(); }, function (er) { throw new Error('Cadangan gagal dibuat: ' + er.message); });
      if (R.i >= R.potong.length) return Promise.resolve();
      var P = R.potong[R.i];
      return API.panggil('impor.kirim', { client_id: P.id, jenis: s.jenis, item: P.item, opsi: opsi }, { diam: true, batasMs: 180000 }).then(function (d) {
        coba = 0; ['baru', 'ubah', 'lewati', 'stok', 'nilai', 'kategori', 'nGalat'].forEach(function (k) { R.total[k] += d[k] || 0; }); R.total.galat = R.total.galat.concat(d.galat || []); R.i++; gambar(); return satu();
      }, function (er) { if ((er.code === 'JARINGAN' || er.code === 'SERVER_BUSY') && navigator.onLine !== false && coba++ < 2) return jeda(2500 * coba).then(satu); throw er; });      // client_id sama: tidak tercatat dua kali
    }
    satu().then(function () { R.selesai = true; return s.jenis === 'produk' ? Katalog.sinkron(true) : null; }, function (er) { R.galat = er.message; })
      .then(function () { s.jalan = false; window.removeEventListener('beforeunload', jaga); gambar(); if (R.selesai && !(s.w && s.w.isConnected)) Toast.sukses('Impor Excel selesai.'); });
  }
  function laporan(judul, kolom, baris, catatan) { return { jenis: 'impor', judul: judul, periode: { dari: Fmt.hariIni(), sampai: Fmt.hariIni(), label: S.nama || 'Contoh' }, ringkasan: [], catatan: [], dibuat: Fmt.hariIni(), oleh: Sesi.me ? Sesi.me.nama : '', toko: { nama: 'AL AMIN POS' }, tabel: [{ judul: judul, kolom: kolom, baris: baris, total: null, catatan: catatan }] }; }
  function contoh() {
    var K = J().kolom, isi = { nama: S.jenis === 'produk' ? 'CONTOH Paracetamol 500 mg' : S.jenis === 'pelanggan' ? 'CONTOH Ibu Siti' : 'CONTOH PT Farma Jaya', kode: 'OBT-0001', barcode: '8990000000017', zat: 'Paracetamol', kategori: S.jenis === 'pelanggan' ? 'Umum' : 'Tablet', golongan: 'Bebas', satuan: 'Tablet', harga_beli: '350', harga_jual: '500', stok: '1200', stok_min: '100', rak: 'A1', no_batch: 'PCT240101', ed: '31/12/2027', satuan2: 'Strip', isi2: '10', harga2: '4500', satuan3: 'Box', isi3: '100', harga3: '42000', hj_2: '550', hj_3: '450', hj_4: '600', hp: '081234567890', alamat: 'Jl. Melati No. 1', email: 'farma@contoh.com', npwp: '', tempo: '30', catatan: '' };
    var b2 = Object.assign({}, isi, { no_batch: 'PCT240202', ed: '30/06/2028', stok: '600' });
    Ekspor.excel(laporan('Contoh Impor ' + J().judul.replace(/[&\/]/g, 'dan'), K.map(function (k) { return [k[1], 't', Math.max(14, Math.min(30, k[1].length + 2))]; }), (S.jenis === 'produk' ? [isi, b2] : [isi]).map(function (r) { return K.map(function (k) { return r[k[0]] || ''; }); }),
      'Isi mulai baris 5. Baris yang namanya diawali CONTOH dilewati otomatis.' + (S.jenis === 'produk' ? ' Satu obat dengan dua nomor batch ditulis dua baris dengan kode yang sama.' : '')));
  }
  function render(ctx, w) {
    S.w = w; if (!S.jalan && S.lari && S.lari.selesai) { S = kosong(S.jenis); S.w = w; }
    ctx.on('click', '[data-jenis]', function (e, t) { S.jenis = t.dataset.jenis; S.galat = ''; gambar(); });
    ctx.on('change', '#imBerkas', function (e, t) { pilihBerkas(t.files[0]); });
    ctx.on('dragover', '#imJatuh', function (e, t) { e.preventDefault(); t.classList.add('seret'); }); ctx.on('dragleave', '#imJatuh', function (e, t) { t.classList.remove('seret'); });
    ctx.on('drop', '#imJatuh', function (e, t) { e.preventDefault(); t.classList.remove('seret'); pilihBerkas(e.dataTransfer.files[0]); });
    ctx.on('change', '#imLembar', function (e, t) { pasangLembar(+t.value); gambar(); });
    ctx.on('change', '#imKepala', function (e, t) { S.kepala = +t.value; S.peta = CC.imporTebakPeta(S.jenis, lembar().baris[S.kepala]); gambar(); });
    ctx.on('change', '[data-kol]', function (e, t) { var k = t.dataset.kol; if (t.value === '') delete S.peta[k]; else { Object.keys(S.peta).forEach(function (x) { if (S.peta[x] === +t.value) delete S.peta[x]; }); S.peta[k] = +t.value; } gambar(); });
    ctx.on('change', '#imGol', function (e, t) { S.gol = t.value; gambar(); }); ctx.on('change', '#imSat', function (e, t) { S.satuan = t.value.trim() || 'Pcs'; gambar(); });
    ctx.on('change', '[data-op]', function (e, t) { S[t.dataset.op] = t.checked; gambar(); });
    ctx.on('click', '[data-ada]', function (e, t) { S.ada = t.dataset.ada; gambar(); }); ctx.on('click', '[data-lok]', function (e, t) { S.lokasi = t.dataset.lok; gambar(); });
    ctx.on('click', '[data-saring]', function (e, t) { S.saring = t.dataset.saring; S.tampil = 15; gambar(); });
    ctx.aksi('lagiImpor', function () { S.tampil += 100; gambar(); }); ctx.aksi('contohImpor', contoh); ctx.aksi('periksaImpor', function (e, t) { periksa(t); }); ctx.aksi('kembaliPeta', function () { ke(2); });
    ctx.aksi('ulangImpor', function () { if (S.jalan) return; S = kosong(S.jenis); S.w = w; ke(1); }); ctx.aksi('lanjutImpor', lanjut);
    ctx.aksi('jalankanImpor', function () { if (S.jalan) return; Modal.konfirmasi({ judul: 'Impor sekarang?', pesan: 'Data dari ' + S.nama + ' akan ditulis ke database.' + (S.cadang ? ' Database dicadangkan lebih dulu.' : ' Anda memilih tanpa cadangan.'), ya: 'Impor' }).then(function (ya) { if (ya) mulai(); }); });
    ctx.aksi('unduhMasalah', function () { var h = S.hasil, B = h.galat.map(function (x) { return ['Tidak diimpor', x.no, x.nama, x.pesan]; }).concat(((S.lari && S.lari.total.galat) || []).map(function (x) { return ['Ditolak server', x.no, x.nama, x.pesan]; }), h.ingat.map(function (x) { return ['Catatan', x.no, x.nama, x.pesan]; })); Ekspor.excel(laporan('Masalah Impor ' + J().judul.replace(/[&\/]/g, 'dan'), [['Jenis', 't', 16], ['Baris Excel', 'n', 12], ['Nama', 't', 36], ['Keterangan', 't', 70]], B)); });
    gambar(true);
  }
  return { render: render, _s: function () { return S; } };
})();
