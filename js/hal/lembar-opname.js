/* =====================================================================
 * ALAMIN POS — Lembar Stok Opname (v1.10.0)
 * Daftar semua obat & alat kesehatan per kategori dan rak untuk dihitung manual di atas kertas,
 * lalu dicocokkan dengan sistem lewat Inventori › Stok Opname.
 * Data dari katalog di perangkat (tetap jalan saat offline). Tidak memuat harga modal, jadi aman untuk kasir.
 *   LembarOpname.buka()   — jendela pilihan + pratinjau
 *   LembarOpname.susun(o) — murni: daftar kelompok & baris (dipakai cetak, PDF, Excel, dan uji)
 * ===================================================================== */
var LembarOpname = (function () {
  var KUNCI = 'alamin_lembar_opname', TANPA = 'Tanpa rak', BARIS_TULIS = 20;
  function banding(a, b) { return String(a).localeCompare(String(b), 'id', { numeric: true, sensitivity: 'base' }); }
  function bawaan() { var o = {}; try { o = JSON.parse(localStorage.getItem(KUNCI) || '{}'); } catch (e) { } return Object.assign({ urut: 'kategori', kat: '', rak: '', batch: true, stok: false, kosong: true }, o, { kat: '', rak: [] }); }
  function ingat(o) { try { localStorage.setItem(KUNCI, JSON.stringify({ urut: o.urut, batch: o.batch, stok: o.stok, kosong: o.kosong })); } catch (e) { } }
  /* v1.14.0: rak dipilih per nomor (A-1, A-2, B-1, …), dikelompokkan menurut hurufnya */
  function rakPenuh(p) { return p.rak ? String(p.rak).trim() : TANPA; }
  function hurufRak(r) { return r === TANPA ? TANPA : (String(r).match(/^[^\d\s-]+/) || [String(r).split('-')[0].trim()])[0].toUpperCase(); }

  /* o: { urut: 'kategori'|'rak', kat, rak, batch, stok, kosong } → { grup: [{ judul, baris: [...] }], n, nBaris } */
  function susun(o) {
    var K = {}; Katalog.kategori().forEach(function (k) { K[k.id] = k.nama; });
    var pilih = null; if (o.rak && o.rak.length) { pilih = {}; [].concat(o.rak).forEach(function (r) { pilih[r] = 1; }); }
    var P = Katalog.semua().filter(function (p) { return p.aktif && (!o.kat || p.kat === o.kat) && (!pilih || pilih[rakPenuh(p)]) && (o.kosong || p.stok > 0); });
    var G = {}, n = 0;
    P.forEach(function (p) {
      var kat = K[p.kat] || 'Tanpa kategori', rak = rakPenuh(p), judul = o.urut === 'rak' ? [rak === TANPA ? TANPA : 'Rak ' + rak, kat] : [kat, rak === TANPA ? TANPA : 'Rak ' + rak];
      var g = G[judul.join('|')] = G[judul.join('|')] || { a: judul[0], b: judul[1], akhir: rak === TANPA, p: [] }; g.p.push(p);
    });
    if (pilih) Object.keys(pilih).forEach(function (r) {                 // v1.14.0: rak yang belum ada obatnya → lembar kosong untuk ditulis tangan
      if (r === TANPA || Katalog.semua().some(function (p) { return p.aktif && rakPenuh(p) === r; })) return;
      G['#' + r] = { a: 'Rak ' + r, b: 'belum ada data obat', akhir: false, p: [], tulis: r };
    });
    var grup = Object.keys(G).map(function (k) { return G[k]; }).sort(function (x, y) { return (o.urut === 'rak' ? x.akhir - y.akhir : 0) || banding(x.a, y.a) || (x.akhir - y.akhir) || banding(x.b, y.b); });
    grup.forEach(function (g) {
      g.judul = g.a + ' · ' + g.b; g.baris = [];
      if (g.tulis) for (var z = 0; z < BARIS_TULIS; z++) g.baris.push({ no: '', kode: '', nama: '', rak: '', satuan: '', isi: '', batch: '', ed: '', lok: '', sistem: '', qty: '', dasar: '' });
      g.p.sort(function (x, y) { return banding(x.rak || '', y.rak || '') || banding(x.nama, y.nama); }).forEach(function (p, i) {
        var B = Katalog.batch(p.id).filter(function (b) { return b.sisa > 0 || (o.kosong && b.sisa < 0); }), satuan = Barang.satuanTurun(p).map(function (s) { return s[0]; }).join(' / ');
        var dasar = { no: ++n, kode: p.kode || '', nama: p.nama, rak: p.rak || '', satuan: satuan, isi: Barang.satuanTurun(p).slice(0, -1).map(function (s) { return '1 ' + s[0] + ' = ' + Fmt.angka(s[1]) + ' ' + p.dasar; }).join(', '), batch: '', ed: '', lok: '', sistem: Barang.rincian(p, p.stok), qty: p.stok, dasar: p.dasar };
        if (!o.batch || !B.length) { g.baris.push(dasar); return; }
        B.forEach(function (b, j) {
          g.baris.push(Object.assign({}, dasar, { no: j ? '' : dasar.no, nama: j ? '' : dasar.nama, namaAsli: p.nama, kode: j ? '' : dasar.kode, rak: j ? '' : dasar.rak, satuan: j ? '' : satuan, isi: j ? '' : dasar.isi, lanjut: j > 0, batch: b.no || '', ed: b.ed || '', lok: b.lok === 'gudang' ? 'Gudang' : 'Etalase', sistem: Barang.rincian(p, b.sisa), qty: b.sisa }));
        });
      });
    });
    return { grup: grup, n: n, nBaris: grup.reduce(function (a, g) { return a + g.baris.length; }, 0) };
  }
  function kolom(o) {
    return [['No', 'n1', 5], ['Nama obat / alkes', 't', 34], ['Rak', 't', 8]].concat(o.batch ? [['No. batch', 't', 14], ['Kedaluwarsa', 'd', 11], ['Lokasi', 't', 9]] : [], [['Satuan', 't', 17]], o.stok ? [['Stok sistem', 't', 17]] : [], [['Jumlah fisik', 'k', 16], ['Catatan', 'k', 16]]);
  }
  function isiBaris(o, b) {
    return [b.no, b.nama, b.rak].concat(o.batch ? [b.batch, b.ed ? Fmt.tgl(b.ed) : '', b.batch ? b.lok : ''] : [], [b.satuan], o.stok ? [b.sistem] : [], ['', '']);
  }
  function toko() { return (Sesi.boot && Sesi.boot.toko) || {}; }
  function ket(o) {
    var k = Katalog.kategori().filter(function (x) { return x.id === o.kat; })[0];
    return [k ? 'Kategori ' + k.nama : 'Semua kategori', o.rak && o.rak.length ? (o.rak.length > 8 ? o.rak.length + ' rak terpilih' : 'Rak ' + o.rak.map(function (r) { return r === TANPA ? '(tanpa rak)' : r; }).join(', ')) : 'Semua rak'].join(' · ');
  }

  /* ---------- HTML A4 untuk dicetak (kepala tabel berulang di tiap halaman) ---------- */
  function html(o, d) {
    var t = toko(), kol = kolom(o), rapat = kol.length > 8;
    var tot = kol.reduce(function (a, k) { return a + k[2]; }, 0);
    return '<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Lembar Stok Opname ' + Fmt.hariIni() + '</title><style>' +
      '@page{size:A4 ' + (rapat ? 'landscape' : 'portrait') + ';margin:11mm 10mm 13mm}*{box-sizing:border-box}body{font:' + (rapat ? '9.5pt' : '10pt') + '/1.35 Arial,Helvetica,sans-serif;color:#111;margin:0}' +
      'header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:8px}h1{font-size:15pt;margin:0}header p{margin:2px 0 0;font-size:9pt}' +
      '.isian{display:flex;gap:22px;margin:0 0 8px;font-size:9.5pt}.isian span{flex:1;border-bottom:1px solid #555;padding-bottom:12px}' +
      'table{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:10px}thead{display:table-header-group}tr{break-inside:avoid}' +
      'th{background:#eee;text-align:left;font-size:8.5pt;padding:4px 5px;border:1px solid #777;-webkit-print-color-adjust:exact;print-color-adjust:exact}td{padding:5px;border:1px solid #999;vertical-align:top;overflow-wrap:anywhere;height:' + (rapat ? '20px' : '24px') + '}' +
      'th.grup{background:#222;color:#fff;font-size:10pt;border-color:#222}.lanjut td:nth-child(-n+3){border-top-color:transparent}td small{display:block;color:#555;font-size:7.8pt}td.no{text-align:center}' +
      'footer{display:flex;justify-content:space-between;margin-top:22px;break-inside:avoid;font-size:9.5pt}footer div{width:30%;text-align:center}footer i{display:block;border-bottom:1px solid #555;height:52px;margin-bottom:4px}</style></head><body>' +
      '<header><div><h1>Lembar Stok Opname</h1><p>' + esc(ket(o)) + ' · ' + Fmt.angka(d.n) + ' barang</p></div><div style="text-align:right"><b>' + esc(t.nama_apotek || (Tema.b && Tema.b.namaApp) || 'Apotek') + '</b><p>Dicetak ' + esc(Fmt.tgl(Fmt.hariIni())) + (Sesi.me ? ' oleh ' + esc(Sesi.me.nama) : '') + '</p></div></header>' +
      '<div class="isian"><span>Tanggal hitung:</span><span>Petugas hitung:</span><span>Pemeriksa:</span></div>' +
      d.grup.map(function (g) {
        return '<table><colgroup>' + kol.map(function (k) { return '<col style="width:' + (k[2] / tot * 100).toFixed(2) + '%">'; }).join('') + '</colgroup><thead><tr><th class="grup" colspan="' + kol.length + '">' + esc(g.judul) + ' (' + (g.tulis ? 'isi tangan' : g.p.length) + ')</th></tr><tr>' + kol.map(function (k) { return '<th>' + k[0] + '</th>'; }).join('') + '</tr></thead><tbody>' +
          g.baris.map(function (b) { return '<tr' + (b.lanjut ? ' class="lanjut"' : '') + '>' + isiBaris(o, b).map(function (v, i) { return '<td' + (i ? '' : ' class="no"') + '>' + esc(v) + (i === 1 && b.isi ? '<small>' + esc(b.isi) + '</small>' : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
      }).join('') + '<footer><div><i></i>Petugas hitung</div><div><i></i>Pemeriksa</div><div><i></i>Apoteker</div></footer></body></html>';
  }
  function cetak(o, d) {
    return new Promise(function (ok) {
      var f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      f.onload = function () { setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { Toast.galat('Browser menolak membuka dialog cetak. Pakai tombol PDF.'); } ok(); setTimeout(function () { f.remove(); }, 60000); }, 150); };
      f.srcdoc = html(o, d); document.body.appendChild(f);
    });
  }
  /* ---------- PDF & Excel memakai mesin ekspor yang sama dengan Laporan ---------- */
  function laporan(o, d) {
    var t = toko(), K = kolom(o).map(function (k) { return [k[0], 't', k[2]]; });
    return { jenis: 'opname', judul: 'Lembar Stok Opname', periode: { dari: Fmt.hariIni(), sampai: Fmt.hariIni(), label: ket(o) }, ringkasan: [], catatan: [], dibuat: Fmt.hariIni() + ' ' + new Date().toTimeString().slice(0, 5), oleh: Sesi.me ? Sesi.me.nama : '',
      toko: { nama: t.nama_apotek || (Tema.b && Tema.b.namaApp) || 'Apotek', alamat: t.alamat || '', telepon: t.telepon || '', sia: t.no_sia || '', apoteker: t.apoteker ? 'Apoteker: ' + t.apoteker : '', logo: Tema.b && Tema.b.logo }, garisIsi: true,
      tabel: d.grup.map(function (g) { return { judul: g.judul + ' (' + (g.tulis ? 'isi tangan' : g.p.length) + ')', kolom: K, baris: g.baris.map(function (b) { return isiBaris(o, b).map(String); }), total: null }; }) };
  }
  function laporanExcel(o, d) {      // satu lembar yang bisa disaring; stok sistem & jumlah fisik berupa angka satuan terkecil
    var L = laporan(o, d), kol = [['No', 'n', 6], ['Kategori & rak', 't', 28], ['Kode', 't', 13], ['Nama obat / alkes', 't', 34], ['Rak', 't', 9]].concat(o.batch ? [['No. batch', 't', 16], ['Kedaluwarsa', 'd', 13], ['Lokasi', 't', 10]] : [], [['Satuan hitung', 't', 13]], o.stok ? [['Stok sistem', 'n', 12]] : [], [['Jumlah fisik', 'n', 13], ['Catatan', 't', 24]]), i = 0, baris = [];
    d.grup.forEach(function (g) { var nama = '', kode = '', rak = ''; g.baris.forEach(function (b) { if (!b.lanjut) { nama = b.nama; kode = b.kode; rak = b.rak; } baris.push([++i, g.judul, kode, nama, rak].concat(o.batch ? [b.batch, b.ed || '', b.batch ? b.lok : ''] : [], [b.dasar], o.stok ? [b.qty] : [], ['', ''])); }); });
    L.tabel = [{ judul: 'Lembar Opname', kolom: kol, baris: baris, total: null }]; return L;
  }

  function buka() {
    if (!Katalog.siap) { Toast.info('Daftar obat belum selesai diunduh. Coba beberapa detik lagi.'); return; }
    var o = bawaan(), raks, R, HR;
    function hitungRak() {                                             // nomor rak = yang dipakai produk + buatan sendiri
      raks = Barang.semuaRak(); var tanpa = Katalog.semua().filter(function (p) { return p.aktif && !p.rak; }).length; if (tanpa) raks[TANPA] = tanpa;
      R = Object.keys(raks).sort(function (a, b) { return (a === TANPA) - (b === TANPA) || banding(a, b); }); HR = [];
      R.forEach(function (r) { var h = hurufRak(r), g = HR.filter(function (x) { return x.h === h; })[0]; if (!g) HR.push(g = { h: h, r: [] }); g.r.push(r); });
      o.rak = o.rak.filter(function (r) { return raks[r] !== undefined; });
    }
    hitungRak();
    var saklar = function (id, judul, sub) { return '<label class="baris-atur" style="cursor:pointer"><span class="ket"><b>' + judul + '</b><small>' + sub + '</small></span><span class="saklar"><input type="checkbox" data-o="' + id + '"' + (o[id] ? ' checked' : '') + '><span></span></span></label>'; };
    Modal.buka({
      judul: 'Cetak lembar stok opname', laci: true,
      isi: '<p class="redup kecil" style="margin-bottom:14px">Daftar obat dan alat kesehatan untuk dihitung manual di rak. Setelah dihitung, masukkan angkanya di <b>Inventori › Stok Opname</b> agar selisihnya muncul.</p>' +
        '<div class="medan"><label>Kelompokkan menurut</label><div class="segmen penuh" id="loUrut"><button type="button" data-v="kategori">Kategori, lalu rak</button><button type="button" data-v="rak">Rak, lalu kategori</button></div></div>' +
        '<div class="medan"><label for="loKat">Kategori</label><select class="input" id="loKat"><option value="">Semua kategori</option>' + Katalog.kategori().map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama) + '</option>'; }).join('') + '</select></div>' +
        '<div class="medan"><label>Rak <span class="redup" id="loRakKet"></span></label>' + '<div class="lo-rak" id="loRak"></div><div class="bantu">Boleh pilih lebih dari satu. Ketuk hurufnya untuk memilih semua nomor di rak itu. Rak yang belum ada obatnya dicetak kosong ' + BARIS_TULIS + ' baris untuk ditulis tangan.</div>' +
          '<div class="lo-rak-kaki"><div class="rk-baru"><input class="input" id="loRakBaru" placeholder="Tambah rak, mis. A-1, A-2" maxlength="600" autocomplete="off" aria-label="Tambah nomor rak"><button type="button" class="btn" id="loRakTambah">' + ik('plus', 's') + 'Tambah</button></div><button type="button" class="btn ikon" id="loRakKelola" title="Ganti nama atau hapus nomor rak" aria-label="Kelola nomor rak">' + ik('pencil', 's') + '</button></div></div>' +
        saklar('batch', 'Rinci per batch', 'Satu baris per nomor batch dan tanggal kedaluwarsa, sama seperti isian Stok Opname.') +
        saklar('stok', 'Tampilkan stok sistem', 'Matikan agar petugas menghitung tanpa melihat angka di sistem.') +
        saklar('kosong', 'Sertakan barang yang stoknya 0', 'Berguna untuk menemukan barang yang ternyata masih ada di rak.') +
        '<div class="lo-ringkas" id="loRingkas"></div>',
      kaki: '<button class="btn" id="loExcel">' + ik('download', 's') + 'Excel</button><button class="btn" id="loPdf">' + ik('file-text', 's') + 'PDF</button><button class="btn utama" id="loCetak">' + ik('printer', 's') + 'Cetak</button>',
      saatBuka: function (lp, m) {
        var d, seg = lp.querySelector('#loUrut');
        var segar = function () {
          d = susun(o); $$('button', seg).forEach(function (b) { b.classList.toggle('aktif', b.dataset.v === o.urut); });
          lp.querySelector('#loRingkas').innerHTML = d.nBaris ? '<b>' + Fmt.angka(d.n) + ' barang</b> dalam ' + Fmt.angka(d.grup.length) + ' kelompok, ' + Fmt.angka(d.nBaris) + ' baris<ul>' + d.grup.slice(0, 6).map(function (g) { return '<li><span>' + esc(g.judul) + '</span><b>' + (g.tulis ? 'isi tangan' : g.p.length) + '</b></li>'; }).join('') + (d.grup.length > 6 ? '<li class="redup">dan ' + (d.grup.length - 6) + ' kelompok lain</li>' : '') + '</ul>' : 'Tidak ada barang pada pilihan ini.';
          ['#loExcel', '#loPdf', '#loCetak'].forEach(function (x) { lp.querySelector(x).disabled = !d.nBaris; });
        };
        seg.onclick = function (e) { var b = e.target.closest('button'); if (b) { o.urut = b.dataset.v; ingat(o); segar(); } };
        lp.querySelector('#loKat').onchange = function (e) { o.kat = e.target.value; segar(); };
        var kr = lp.querySelector('#loRak');
        function gambarRak() {
          kr.innerHTML = '<div class="lo-rak-b"><button type="button" class="chip-pilih" data-r="*">Semua rak</button></div>' + HR.map(function (g) {
            return '<div class="lo-rak-b">' + (g.h === TANPA ? '' : '<button type="button" class="lo-huruf" data-h="' + esc(g.h) + '" title="Pilih semua rak ' + esc(g.h) + '">' + esc(g.h) + '</button>') + g.r.map(function (r) { return '<button type="button" class="chip-pilih" data-r="' + esc(r) + '">' + esc(r) + ' <span>' + Fmt.angka(raks[r]) + '</span></button>'; }).join('') + '</div>'; }).join('');
          tandai();
        }
        function tandai() {
          lp.querySelector('#loRakKet').textContent = o.rak.length ? '· ' + o.rak.length + ' dipilih' : '';
          $$('[data-r]', kr).forEach(function (b) { b.classList.toggle('aktif', b.dataset.r === '*' ? !o.rak.length : o.rak.indexOf(b.dataset.r) > -1); });
          $$('[data-h]', kr).forEach(function (b) { b.classList.toggle('aktif', HR.filter(function (g) { return g.h === b.dataset.h; })[0].r.every(function (r) { return o.rak.indexOf(r) > -1; })); });
        }
        kr.onclick = function (e) {
          var b = e.target.closest('[data-r],[data-h]'); if (!b) return;
          if (b.dataset.h) { var L = HR.filter(function (g) { return g.h === b.dataset.h; })[0].r, penuh = L.every(function (r) { return o.rak.indexOf(r) > -1; }); o.rak = o.rak.filter(function (r) { return L.indexOf(r) < 0; }).concat(penuh ? [] : L); }
          else if (b.dataset.r === '*') o.rak = []; else { var i = o.rak.indexOf(b.dataset.r); if (i > -1) o.rak.splice(i, 1); else o.rak.push(b.dataset.r); }
          o.rak.sort(function (x, y) { return R.indexOf(x) - R.indexOf(y); }); tandai(); segar();
        };
        gambarRak();
        lp.querySelector('#loRakTambah').onclick = function () {
          var b = this, i = lp.querySelector('#loRakBaru'), lama = R.slice(); if (!i.value.trim()) return i.focus(); if (!Barang.online('rak.simpan')) return;
          Form.sibuk(b, true); Barang.tambahRak(i.value).then(function () { Form.sibuk(b, false); i.value = ''; hitungRak(); o.rak = o.rak.concat(R.filter(function (r) { return lama.indexOf(r) < 0; })).sort(banding); gambarRak(); segar(); }).catch(function (er) { Form.sibuk(b, false); Toast.galat(er.message); });
        };
        lp.querySelector('#loRakBaru').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); lp.querySelector('#loRakTambah').click(); } };
        lp.querySelector('#loRakKelola').onclick = function () { Barang.kelolaRak(function () { hitungRak(); gambarRak(); segar(); }); };
        lp.addEventListener('change', function (e) { var k = e.target.dataset && e.target.dataset.o; if (k) { o[k] = e.target.checked; ingat(o); segar(); } });
        lp.querySelector('#loCetak').onclick = function () { var b = this; Form.sibuk(b, true, 'Menyiapkan…'); cetak(o, d).then(function () { Form.sibuk(b, false); }); };
        var ekspor = function (b, fn) { Form.sibuk(b, true, 'Membuat…'); Skrip.muat('js/hal/ekspor.js').then(fn).then(function (r) { Form.sibuk(b, false); Toast.sukses('Diunduh: ' + r.nama); }).catch(function (er) { Form.sibuk(b, false); Toast.galat('Gagal membuat berkas: ' + er.message); }); };
        lp.querySelector('#loPdf').onclick = function () { ekspor(this, function () { return Ekspor.pdf(laporan(o, d)); }); };
        lp.querySelector('#loExcel').onclick = function () { ekspor(this, function () { return Ekspor.excel(laporanExcel(o, d)); }); };
        segar();
      }
    });
  }
  return { buka: buka, susun: susun, html: html, laporan: laporan, laporanExcel: laporanExcel };
})();
