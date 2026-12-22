/* =====================================================================
 * ALAMIN POS — Halaman publik "Cek keaslian Surat Pesanan" (#/cek/<kode>) · Tahap 6
 * Dibuka dari QR pada SP oleh siapa saja (mis. petugas PBF) TANPA login. Menampilkan isi SP
 * lengkap dari server + status terkini (asli / barang diterima / dibatalkan / isi berubah / tidak terdaftar).
 * ===================================================================== */
var CekSP = (function () {
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  function tgl(t) { t = String(t || '').slice(0, 10); return t ? +t.slice(8, 10) + ' ' + BULAN[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4) : '-'; }
  function tglJam(w) { w = String(w || ''); return w ? tgl(w) + (w.length > 11 ? ' pukul ' + w.slice(11, 16).replace(':', '.') : '') : ''; }
  function rapi(k) { return String(k || '').toUpperCase().replace(/(.{4})(?=.)/g, '$1-'); }
  function kerangka(isi) {
    var b = Tema.b || Tema.BAWAAN;
    document.title = 'Cek keaslian Surat Pesanan · ' + b.namaApp;
    document.body.innerHTML = '<main class="cek-hal"><header class="cek-kepala"><img class="logo-app" src="' + esc(b.logo) + '" alt=""><div><b>' + esc(b.namaApp) + '</b><small>Cek keaslian Surat Pesanan</small></div></header>' + isi +
      '<footer class="cek-kaki">Halaman ini dibaca langsung dari sistem apotek saat dibuka. Cocokkan isi di bawah dengan lembar SP yang Anda pegang.</footer></main>';
  }
  function tampil(kode) {
    kerangka('<div class="kartu cek-kartu"><div class="kosong">' + ik('loader-circle', 'putar') + 'Memeriksa kode ' + esc(rapi(kode)) + '…</div></div>');
    API.panggil('sp.verifikasi', { kode: kode }, { diam: true, baca: true }).then(function (v) {
      if (!v.valid) {
        kerangka('<div class="cek-status bahaya">' + ik('circle-alert') + '<div><b>Tidak terdaftar</b><span>' + esc(v.alasan || 'Kode verifikasi tidak dikenali.') + '</span></div></div>' +
          '<div class="kartu cek-kartu"><p class="kecil">Kode yang diperiksa: <b>' + esc(rapi(kode)) + '</b>. Bila Anda menerima SP dengan QR ini, hubungi apotek pemesan untuk konfirmasi sebelum memproses pesanan.</p></div>');
        return;
      }
      var s = v.status === 'dibatalkan' ? ['bahaya', 'ban', 'SP DIBATALKAN', 'Dibatalkan ' + tglJam(v.batal.waktu) + (v.batal.alasan ? ' · ' + v.batal.alasan : '') + '. Jangan diproses.']
        : !v.utuh ? ['waspada', 'triangle-alert', 'Isi SP berubah', 'Data di sistem tidak sama dengan saat disetujui. Hubungi apotek pemesan sebelum memproses.']
          : v.status === 'diterima' ? ['sukses', 'badge-check', 'SP ASLI · barang sudah diterima', 'Disetujui ' + tglJam(v.disetujui) + '. Apotek sudah mencatat penerimaan barang ' + tglJam(v.diterima) + '.']
            : ['sukses', 'badge-check', 'SP ASLI · berlaku', 'Disetujui secara elektronik oleh apoteker penanggung jawab pada ' + tglJam(v.disetujui) + '.'];
      var khusus = v.jenis !== 'reguler', A = v.apotek || {}, P = v.apoteker || {}, S = v.supplier || {};
      kerangka('<div class="cek-status ' + s[0] + '">' + ik(s[1]) + '<div><b>' + esc(s[2]) + '</b><span>' + esc(s[3]) + '</span></div></div>' +
        '<div class="kartu cek-kartu"><div class="cek-judul"><h1>' + esc(v.judul) + '</h1><div class="redup">Nomor <b>' + esc(v.nomor) + '</b> · ' + esc((v.kota ? v.kota + ', ' : '') + tgl(v.tanggal)) + '</div></div>' +
        '<div class="cek-grid"><div><small>Apotek pemesan</small><b>' + esc(A.nama || '-') + '</b><span>' + esc(A.alamat || '') + '</span><span>' + esc(A.izin || '') + '</span></div>' +
        '<div><small>Apoteker penanggung jawab</small><b>' + esc(P.nama || '-') + '</b><span>' + esc(P.sipa || '') + '</span></div>' +
        '<div><small>PBF tujuan</small><b>' + esc(S.nama || '-') + '</b><span>' + esc(S.alamat || '') + '</span></div></div>' +
        '<div class="tabel-wadah"><table class="tabel cek-tabel"><thead><tr><th>No</th><th>Nama obat</th>' + (khusus ? '<th>Zat aktif</th><th>Bentuk · kekuatan</th>' : '') + '<th>Kemasan</th><th class="num">Jumlah</th></tr></thead><tbody>' +
        v.baris.map(function (b, i) {
          return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(b.nama) + '</b>' + (b.ket ? '<div class="mini redup">' + esc(b.ket) + '</div>' : '') + '</td>' + (khusus ? '<td>' + esc(b.zat || '') + '</td><td>' + esc([b.bentuk, b.kekuatan].filter(Boolean).join(' · ')) + '</td>' : '') +
            '<td>' + esc(b.isi || b.satuan) + '</td><td class="num"><b>' + Fmt.angka(b.jumlah) + ' ' + esc(b.satuan) + '</b><div class="mini redup">' + esc(b.jumlah_huruf || '') + '</div></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="cek-kode">' + ik('qr-code', 's') + ' Kode verifikasi <b>' + esc(rapi(v.kode)) + '</b> · diperiksa ' + esc(new Date().toLocaleString('id-ID')) + '</div></div>');
    }).catch(function (er) {
      kerangka('<div class="cek-status waspada">' + ik('wifi-off') + '<div><b>Belum bisa memeriksa</b><span>' + esc(er.message || 'Koneksi gagal.') + '</span></div></div>' +
        '<div class="kartu cek-kartu" style="text-align:center"><button class="btn utama" onclick="location.reload()">' + ik('refresh-cw', 's') + 'Coba lagi</button></div>');
    });
  }
  return { tampil: tampil };
})();
