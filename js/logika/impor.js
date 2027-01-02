/* =====================================================================
 * ALAMIN POS — Impor data dari Excel sistem lama (BERSAMA)  · v1.11.0
 *  Bagian 1 (MURNI, juga dipakai perangkat untuk pratinjau): kenali kolom, rapikan angka & tanggal, susun baris menjadi barang.
 *  Bagian 2 (server): impor.kirim — mencatat per potongan, aman diulang.
 *  Aturan penting:
 *   - Barang dikenali dari kode → barcode → nama. Yang sudah ada dilewati atau diperbarui, tidak pernah digandakan.
 *   - Stok awal hanya diisi untuk barang yang BELUM pernah punya batch, jadi impor ulang tidak menggandakan stok.
 *   - Produk contoh (id "d-") tidak disentuh: isinya akan ikut hilang saat Hapus data demo.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

/* [kunci, label, wajib, nama kolom yang umum dipakai sistem kasir lain] */
CC.IMPOR = {
  produk: { judul: 'Obat & stok', satuan: 'barang', kolom: [
    ['nama', 'Nama obat / barang', 1, 'nama barang|nama brg|nm brg|nm barang|nama produk|nama obat|nama item|nama|item|produk|barang|deskripsi|description|product name|item name|uraian'],
    ['kode', 'Kode barang', 0, 'kode barang|kode produk|kode obat|kode item|kode|sku|plu|item code|product code|kd barang|kd brg|kode brg'],
    ['barcode', 'Barcode', 0, 'barcode|kode barcode|ean|upc|bar code'],
    ['zat', 'Zat aktif / kandungan', 0, 'zat aktif|kandungan|komposisi|nama generik|generik'],
    ['kategori', 'Kategori', 0, 'kategori|kategori barang|kelompok|jenis barang|jenis|grup|group|category|departemen'],
    ['golongan', 'Golongan obat', 0, 'golongan|golongan obat|gol obat|gol'],
    ['satuan', 'Satuan terkecil', 0, 'satuan|sat kecil|satuan kcl|sat|satuan terkecil|satuan dasar|satuan kecil|satuan jual|unit|uom|satuan 1'],
    ['harga_beli', 'Harga beli (modal)', 0, 'harga beli|hpp|harga modal|modal|harga pokok|hna|harga beli terakhir|harga beli satuan|cost|h beli|hrg beli|harga dasar|hrg pokok|hrg modal'],
    ['harga_jual', 'Harga jual', 0, 'harga jual|harga jual umum|harga umum|harga eceran|harga jual satuan|harga jual 1|hja|selling price|price|h jual|hrg jual|hrg umum|hrg eceran|harga resep|harga'],
    ['stok', 'Jumlah stok', 0, 'stok|stock|stok total|stok akhir|jumlah stok|sisa stok|stok tersedia|stok sistem|total stok|qty|kuantitas|quantity|saldo stok|saldo|jumlah|sisa'],
    ['stok_min', 'Stok minimum', 0, 'stok minimum|stok minimal|stok min|min stok|minimum stok|minimal stok|batas minimum|min stock|reorder point|minimum'],
    ['rak', 'Rak', 0, 'rak|no rak|lokasi rak|nama rak|lokasi|posisi|shelf'],
    ['no_batch', 'Nomor batch', 0, 'no batch|nomor batch|batch|kode batch|batch no|lot|no lot'],
    ['ed', 'Tanggal kedaluwarsa', 0, 'kedaluwarsa|kadaluarsa|kadaluwarsa|kedaluarsa|tanggal kedaluwarsa|tanggal kadaluarsa|tanggal kadaluwarsa|tgl kadaluarsa|tgl kedaluwarsa|expired|expired date|expire date|exp date|tgl expired|tanggal expired|tgl ed|ed|exp'],
    ['satuan2', 'Satuan ke-2 (mis. Strip)', 0, 'satuan 2|satuan ke 2|satuan sedang|satuan tengah'],
    ['isi2', 'Isi satuan ke-2', 0, 'isi satuan 2|isi 2|konversi 2|isi satuan ke 2|konversi satuan 2'],
    ['harga2', 'Harga jual satuan ke-2', 0, 'harga jual satuan 2|harga satuan 2|harga jual 2|harga 2|harga jual satuan ke 2'],
    ['satuan3', 'Satuan ke-3 (mis. Box)', 0, 'satuan 3|satuan ke 3|satuan besar|satuan terbesar'],
    ['isi3', 'Isi satuan ke-3', 0, 'isi satuan 3|isi 3|konversi 3|isi satuan ke 3|konversi satuan 3'],
    ['harga3', 'Harga jual satuan ke-3', 0, 'harga jual satuan 3|harga satuan 3|harga jual 3|harga 3|harga jual satuan ke 3'],
    ['hj_2', 'Harga 2 (satuan terkecil)', 0, 'harga resep dokter|harga dokter'],
    ['hj_3', 'Harga 3 (satuan terkecil)', 0, 'harga grosir|harga partai|harga jual grosir'],
    ['hj_4', 'Harga 4 (satuan terkecil)', 0, 'harga jual 4|harga 4|harga online|harga jual online|harga marketplace']] },
  pelanggan: { judul: 'Pelanggan', satuan: 'pelanggan', kolom: [
    ['nama', 'Nama pelanggan', 1, 'nama pelanggan|nama customer|nama konsumen|nama member|nama pasien|nama|pelanggan|customer|customer name'],
    ['hp', 'Nomor HP / WhatsApp', 0, 'no hp|hp|nomor hp|no telp|no telepon|telepon|telp|whatsapp|no wa|wa|phone|handphone|nomor telepon|kontak'],
    ['alamat', 'Alamat', 0, 'alamat|alamat lengkap|address'],
    ['kategori', 'Kategori', 0, 'kategori|kategori pelanggan|jenis pelanggan|jenis|golongan|grup|group|tipe'],
    ['tempo', 'Tempo piutang (hari)', 0, 'tempo|jatuh tempo|tempo hari|termin|top'],
    ['catatan', 'Catatan', 0, 'catatan|keterangan|note|notes']] },
  supplier: { judul: 'Supplier / PBF', satuan: 'supplier', kolom: [
    ['nama', 'Nama supplier', 1, 'nama supplier|nama pbf|nama distributor|nama pemasok|nama|supplier|pbf|distributor|pemasok|vendor|supplier name'],
    ['hp', 'Telepon', 0, 'no telp|telepon|telp|no hp|hp|nomor hp|no telepon|phone|whatsapp|kontak|nomor telepon'],
    ['alamat', 'Alamat', 0, 'alamat|alamat lengkap|address'],
    ['email', 'Email', 0, 'email|e mail|surel'], ['npwp', 'NPWP', 0, 'npwp|no npwp'],
    ['tempo', 'Tempo bayar (hari)', 0, 'tempo|jatuh tempo|tempo hari|termin|top'],
    ['catatan', 'Catatan', 0, 'catatan|keterangan|note|notes']] }
};
CC.IMPOR_POTONG = 150;                                                         // baris per kiriman (server Apps Script nyaman di ±2–4 detik)

/* ---------- 1a. Mengenali kolom ---------- */
CC.imporNorm_ = function (s) { return String(s == null ? '' : s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
CC.imporTebakPeta = function (jenis, kepala) {
  var K = CC.IMPOR[jenis].kolom, H = kepala.map(CC.imporNorm_), pakai = {}, peta = {};
  function ambil(cocok) {
    var L = [];
    K.forEach(function (k, ki) { if (peta[k[0]] !== undefined) return; var A = k[3].split('|'); H.forEach(function (h, i) { if (!h || pakai[i]) return; var n = cocok(A, h, k[0]); if (n !== null) L.push([n, ki, i, k[0]]); }); });
    L.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; }).forEach(function (x) { if (peta[x[3]] !== undefined || pakai[x[2]]) return; peta[x[3]] = x[2]; pakai[x[2]] = 1; });
  }
  ambil(function (A, h) { var i = A.indexOf(h); return i < 0 ? null : i; });      // nama persis sama
  ambil(function (A, h, kunci) {                                                  // nama kolom memuat kata yang dikenal, mis. "Harga Jual (Rp)"
    if (/\b[2-9]\b/.test(h) !== /[23]$/.test(kunci)) return null;
    var baik = null; A.forEach(function (a) { if (a.length < 4 || a === 'harga' || a === 'jumlah' || a === 'nama' || a === 'barang') return; if ((' ' + h + ' ').indexOf(' ' + a + ' ') > -1) { var n = h.length - a.length; if (baik === null || n < baik) baik = n; } });
    return baik;
  });
  // v1.22.0: kasir lama punya Harga Jual 1–4. Tanpa kolom "Satuan 2/3", kolom "Harga jual 2/3" berarti tingkat harga, bukan harga satuan lain.
  if (jenis === 'produk') [2, 3].forEach(function (n) { if (peta['harga' + n] !== undefined && peta['satuan' + n] === undefined) { if (peta['hj_' + n] === undefined) peta['hj_' + n] = peta['harga' + n]; delete peta['harga' + n]; } });
  return peta;
};
/* Baris judul kolom: baris (dari 20 pertama) yang paling banyak dikenali */
CC.imporCariKepala = function (jenis, baris) {
  var baik = -1, skor = 0;
  baris.slice(0, 20).forEach(function (b, i) { var n = Object.keys(CC.imporTebakPeta(jenis, b)).length; if (n > skor) { skor = n; baik = i; } });
  if (skor >= 2 || (skor === 1 && CC.imporTebakPeta(jenis, baris[baik]).nama !== undefined)) return baik;
  for (var i = 0; i < Math.min(20, baris.length); i++) if (baris[i].filter(function (x) { return x !== '' && x != null; }).length >= 2) return i;
  return 0;
};

/* ---------- 1b. Merapikan nilai ---------- */
/* "Rp 12.500" · "12.500,50" · "12,500.50" · 12500 → angka; kosong / bukan angka → null */
CC.imporAngka = function (v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var s = String(v == null ? '' : v).replace(/rp\.?|idr/gi, '').replace(/,-+\s*$/, '').replace(/[\s\u00a0]/g, ''); if (!s) return null;
  var neg = /^\(.*\)$/.test(s) || /^-/.test(s), m = s.replace(/[()\-+]/g, '').match(/^[\d.,]+/); if (!m) return null;
  s = m[0].replace(/[.,]+$/, ''); if (!/\d/.test(s)) return null;
  var t = s.lastIndexOf('.'), k = s.lastIndexOf(',');
  if (t > -1 && k > -1) s = t > k ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (t > -1 || k > -1) { var p = t > -1 ? '.' : ',', b = s.split(p); s = b.length > 2 || (b[1].length === 3 && /^[1-9]\d{0,2}$/.test(b[0])) ? b.join('') : b.join('.'); }
  var n = parseFloat(s); return isFinite(n) ? (neg ? -n : n) : null;
};
CC.imporTeks_ = function (v, maks) {
  if (typeof v === 'number') v = Math.abs(v) >= 1e15 || Math.round(v) !== v ? String(v) : v.toFixed(0);
  var s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u00a0]+/g, ' ').replace(/\s+/g, ' ').trim(); if (/^(-+|null|n\/?a|#n\/a)$/i.test(s)) s = '';
  return s.slice(0, maks || 200);
};
CC.IMPOR_BULAN = { jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };
/* → 'YYYY-MM-DD', '' bila kosong, null bila tidak terbaca. Hanya bulan & tahun → akhir bulan itu. */
CC.imporTgl = function (v) {
  if (v === '' || v == null) return '';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function buat(y, m, d) {
    if (y < 100) y += 2000; if (y < 1950) return ''; if (y > 2100 || !(m >= 1 && m <= 12)) return null;
    var akhir = new Date(Date.UTC(y, m, 0)).getUTCDate(); if (d === undefined) d = akhir; if (!(d >= 1 && d <= akhir)) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }
  function seri(n) { var x = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5); return buat(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); }
  if (typeof v === 'number') { if (v > 19900000 && v < 21001232) return CC.imporTgl(String(v)); return v >= 18264 && v < 73050 ? seri(v) : v <= 1 ? '' : null; }
  var s = String(v).trim().toLowerCase().replace(/[t ]\d{1,2}[:.]\d{2}([:.]\d{2}(\.\d+)?)?\s*(z|am|pm)?$/, ''), m;
  if (!s || /^[-0\/.: ]*$/.test(s) || s === 'null') return '';
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return buat(+m[1], +m[2], +m[3]);
  if (/^\d{5}(\.\d+)?$/.test(s)) return CC.imporTgl(parseFloat(s));
  if ((m = s.match(/^(\d{4})[-\/. ](\d{1,2})(?:[-\/. ](\d{1,2}))?$/))) return buat(+m[1], +m[2], m[3] ? +m[3] : undefined);
  if ((m = s.match(/^(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{4}|\d{2})$/))) return +m[2] > 12 && +m[1] <= 12 ? buat(+m[3], +m[1], +m[2]) : buat(+m[3], +m[2], +m[1]);      // hari dulu (Indonesia)
  if ((m = s.match(/^(\d{1,2})[-\/. ](\d{4}|\d{2})$/))) return buat(+m[2], +m[1]);
  if ((m = s.match(/^(?:(\d{1,2})[-\/. ]*)?([a-z]{3,9})[-\/., ]*(\d{4}|\d{2})$/)) && CC.IMPOR_BULAN[m[2].slice(0, 3)]) return buat(+m[3], CC.IMPOR_BULAN[m[2].slice(0, 3)], m[1] ? +m[1] : undefined);
  return null;
};
CC.IMPOR_GOL = [['Psikotropika', /psikotropi/], ['Narkotika', /narkoti/], ['Prekursor', /pre[ck]ursor/], ['OOT', /^oot$|obat obat tertentu/], ['Bebas Terbatas', /terbatas|^bt$|^w$|^obt$|lingkaran biru/], ['Keras', /keras|^k$|^g$|ethical|etikal|lingkaran merah|^daftar g$/],
  ['Bebas', /bebas|^otc$|^b$|^ob$|lingkaran hijau/], ['Alkes', /alkes|alat kesehatan|alat medis|bmhp/], ['Suplemen', /suplemen|vitamin|supplement/], ['Herbal', /herbal|jamu|fitofarmaka|^oht$/], ['Lainnya', /^lain|kosmetik|^umum$/]];
CC.imporGolongan = function (v) { var s = CC.imporNorm_(v); if (!s) return ''; for (var i = 0; i < CC.IMPOR_GOL.length; i++) if (CC.IMPOR_GOL[i][1].test(s)) return CC.IMPOR_GOL[i][0]; return ''; };
CC.imporHp = function (v) { var d = CC.imporTeks_(v, 40).split(/[\/,;]/)[0].replace(/\D/g, ''); if (d.indexOf('62') === 0) d = '0' + d.slice(2); else if (d.charAt(0) === '8') d = '0' + d; return d.length >= 6 && d.length <= 16 ? d : ''; };

/* Ejaan satuan yang umum di kasir lama → satu ejaan ("SCHT", "SACHE" → "Sachet"). Yang tidak pasti (mis. KAP) dibiarkan. */
CC.IMPOR_SATUAN = { Tablet: 'tab tabl tablet', Kapsul: 'cap caps capsul capsule kaps kapsul', Kaplet: 'kapl kaplt kaplet capl caplet', Strip: 'strp strip str', Blister: 'bls blis blister', Botol: 'btl botol', Fles: 'fls fles fl flc', Tube: 'tube tub', Tabung: 'tabung tbg', Pcs: 'pcs pc psc pce', Pak: 'pak pack pck',
  Sachet: 'sach sache sachet scht schet sch saset', Kotak: 'ktk kotak', Ampul: 'amp ampul', Rol: 'roll rol', Dus: 'dus dos', Kaleng: 'klg kaleng', Buah: 'bh buah', Lembar: 'lbr lembar', Pasang: 'psg pasang', Batang: 'btg batang', Suppo: 'supp suppo sup', Bungkus: 'bks bungkus', Lusin: 'lsn lusin dozin dz dzn', Toples: 'top toples' };
CC.imporSatuan = function (s) {
  if (!CC._petaSat) { CC._petaSat = {}; Object.keys(CC.IMPOR_SATUAN).forEach(function (k) { CC.IMPOR_SATUAN[k].split(' ').forEach(function (x) { CC._petaSat[x] = k; }); }); }
  s = String(s || '').trim(); var k = s.toLowerCase().replace(/\.$/, ''); if (CC._petaSat[k]) return CC._petaSat[k];
  return s === s.toUpperCase() || s === s.toLowerCase() ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;
};

/* ---------- 1c. Menyusun baris Excel ----------
 * baris: larik baris data (tanpa judul) · peta: { kunci: nomor kolom } · mulai: nomor baris Excel dari baris data pertama
 * opsi: { golongan, kategori, satuan } nilai pengganti bila kosong · tanpaHarga: true = barang tanpa harga jual ikut (harga 0, terkunci di kasir)
 * Hasil: { item, galat: [{no, nama, pesan}], ingat: [{no, nama, pesan}] } — beberapa baris batch milik satu obat menjadi satu item */
CC.imporSusun = function (jenis, baris, peta, mulai, opsi) {
  opsi = opsi || {};
  var out = { item: [], galat: [], ingat: [], kosong: 0, tanpaHarga: 0 }, K = CC.IMPOR[jenis].kolom, per = {}, nama = {}, bar = {};
  baris.forEach(function (b, i) {
    var no = mulai + i, r = {}; K.forEach(function (k) { r[k[0]] = peta[k[0]] === undefined || peta[k[0]] === '' ? '' : b[peta[k[0]]]; if (r[k[0]] === undefined || r[k[0]] === null) r[k[0]] = ''; });
    if (b.every(function (x) { return x === '' || x == null; })) { out.kosong++; return; }
    var nm = CC.imporTeks_(r.nama, 120), salah = function (p) { out.galat.push({ no: no, nama: nm, pesan: p }); }, ingat = function (p) { out.ingat.push({ no: no, nama: nm, pesan: p }); };
    if (!nm) { if (K.some(function (k) { return k[0] !== 'nama' && CC.imporTeks_(r[k[0]]); }) && !/^(grand )?(sub ?)?total/i.test(CC.imporTeks_(b.filter(function (x) { return x !== '' && x != null; })[0]))) salah('Nama kosong.'); else out.kosong++; return; }
    if (/^(grand |sub ?)?total\b[ :]*$/i.test(nm) || /^CONTOH /.test(nm)) { out.kosong++; return; }
    if (jenis !== 'produk') { CC.imporKontak_(jenis, r, nm, no, out, per, ingat); return; }
    var kode = CC.imporTeks_(r.kode, 30), barcode = CC.imporTeks_(r.barcode, 40), jual = CC.imporAngka(r.harga_jual), beli = CC.imporAngka(r.harga_beli), stok = CC.imporAngka(r.stok), ed = CC.imporTgl(r.ed), nb = CC.imporTeks_(r.no_batch, 40).toUpperCase();
    if (/^\d(\.\d+)?e\+\d+$/i.test(barcode)) { barcode = ''; ingat('Barcode rusak di Excel (tertulis 8.99E+12), jadi dikosongkan.'); }
    if (r.stok !== '' && stok === null && CC.imporTeks_(r.stok)) { salah('Jumlah stok tidak terbaca: "' + CC.imporTeks_(r.stok, 30) + '".'); return; }
    if (ed === null) { salah('Tanggal kedaluwarsa tidak terbaca: "' + CC.imporTeks_(r.ed, 30) + '".'); return; }
    stok = stok || 0; if (stok < 0) { ingat('Stok minus (' + stok + ') dianggap 0.'); stok = 0; } if (Math.floor(stok) !== stok) { ingat('Stok ' + stok + ' dibulatkan ke bawah.'); stok = Math.floor(stok + 1e-9); }
    var kunci = kode ? 'k|' + kode.toLowerCase() : 'n|' + nm.toLowerCase(), ada = per[kunci];
    if (ada && ada.nama.toLowerCase() !== nm.toLowerCase()) { salah('Kode ' + kode + ' sudah dipakai "' + ada.nama + '" di baris ' + ada.no[0] + '.'); return; }
    if (ada) {                                                                     // baris batch berikutnya dari obat yang sama
      var sama = ada.batch.filter(function (x) { return x.nb === nb && x.ed === ed; })[0]; ada.no.push(no);
      if (!sama) { if (stok > 0) ada.batch.push({ nb: nb, ed: ed, qty: stok }); }
      else if (sama.qty === stok || !stok) ingat('Baris dobel (sama dengan baris ' + ada.no[0] + '), tidak dihitung lagi.');
      else { sama.qty += stok; ingat('Obat yang sama di baris ' + ada.no[0] + ', stoknya dijumlahkan.'); }
      return;
    }
    if (/^jasa$/i.test(CC.imporTeks_(r.satuan))) { salah('Ini biaya jasa, bukan barang. Atur di Pengaturan › Biaya.'); return; }
    if (stok > 10000000) { salah('Jumlah stok tidak wajar: ' + stok + '.'); return; }
    var tanpa = !(jual !== null && Math.round(jual) > 0); if (tanpa) { out.tanpaHarga++; if (!opsi.tanpaHarga) { salah('Harga jual kosong atau 0.'); return; } jual = 0; }
    var x = { no: [no], nama: nm, kode: kode, barcode: barcode, zat: CC.imporTeks_(r.zat, 160), kategori: CC.imporTeks_(r.kategori, 40), rak: CC.imporTeks_(r.rak, 20), harga: Math.round(jual), hpp: beli > 0 ? Math.round(beli * 100) / 100 : 0,
      min: Math.max(0, Math.floor(CC.imporAngka(r.stok_min) || 0)), adaMin: CC.imporAngka(r.stok_min) !== null, batch: stok > 0 ? [{ nb: nb, ed: ed, qty: stok }] : [] };
    x.gol = CC.imporGolongan(r.golongan) || CC.imporGolongan(r.kategori); x.golDari = x.gol ? 'excel' : 'pilihan'; if (!x.gol) x.gol = opsi.golongan || '';
    x.adaKat = !!x.kategori; if (!x.kategori) x.kategori = opsi.kategori || 'Umum';
    x.adaSat = !!CC.imporTeks_(r.satuan); var s1 = CC.imporTeks_(r.satuan, 20) || opsi.satuan || 'Pcs'; s1 = CC.imporSatuan(s1); if (tanpa) x.tanpa = true;
    x.satuan = [[s1, 1, x.harga]]; var H4 = {}; [2, 3, 4].forEach(function (n) { var v = Math.round(CC.imporAngka(r['hj_' + n]) || 0); if (v > 0 && !tanpa) H4['H' + n] = v; }); if (Object.keys(H4).length) x.satuan[0].push(H4);
    [2, 3].forEach(function (n) {
      var s = CC.imporTeks_(r['satuan' + n], 20), isi = Math.floor(CC.imporAngka(r['isi' + n]) || 0), h = Math.round(CC.imporAngka(r['harga' + n]) || 0); if (!s || tanpa || (peta['isi' + n] === undefined && !isi)) return;
      s = CC.imporSatuan(s);
      if (x.satuan.some(function (z) { return z[0].toLowerCase() === s.toLowerCase(); })) return;
      if (!(isi > 1)) { ingat('Satuan ' + s + ' dilewati karena isinya kosong.'); return; }
      if (x.satuan.some(function (z) { return z[1] === isi; })) { ingat('Satuan ' + s + ' dilewati karena isinya sama dengan satuan lain.'); return; }
      if (!(h > 0)) { h = x.harga * isi; ingat('Harga ' + s + ' kosong, dihitung ' + isi + ' × harga satuan terkecil.'); }
      x.satuan.push([s, isi, h]);
    });
    x.satuan.sort(function (a, b) { return a[1] - b[1]; });
    var kn = nm.toLowerCase(); if (nama[kn]) { x.nama = CC.imporTeks_(nm.slice(0, 85) + ' (' + (kode || 'baris ' + no) + ')', 120); ingat('Nama sama dengan baris ' + nama[kn] + ', jadi ditulis "' + x.nama + '".'); } else nama[kn] = no;
    if (barcode) { if (bar[barcode]) { x.barcode = ''; ingat('Barcode sama dengan baris ' + bar[barcode] + ', jadi dikosongkan.'); } else bar[barcode] = no; }
    if (x.hpp && !tanpa && x.hpp > x.harga) ingat('Harga jual lebih rendah dari harga beli.');
    per[kunci] = x; out.item.push(x);
  });
  if (jenis === 'produk') out.tanpaGol = out.item.filter(function (x) { return x.golDari === 'pilihan'; }).length;
  return out;
};
CC.imporKontak_ = function (jenis, r, nm, no, out, per, ingat) {
  var hp = CC.imporHp(r.hp), t = CC.imporAngka(r.tempo), x = { no: [no], nama: nm.slice(0, jenis === 'supplier' ? 100 : 80), hp: hp, alamat: CC.imporTeks_(r.alamat, 200), catatan: CC.imporTeks_(r.catatan, 200), tempo: t === null || t < 0 || t > 365 ? '' : Math.round(t) };
  if (CC.imporTeks_(r.hp) && !hp) ingat('Nomor "' + CC.imporTeks_(r.hp, 30) + '" tidak dikenali, jadi dikosongkan.');
  if (jenis === 'supplier') { x.email = CC.imporTeks_(r.email, 120); if (x.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x.email)) { x.email = ''; ingat('Email tidak valid, jadi dikosongkan.'); } x.npwp = CC.imporTeks_(r.npwp, 30); }
  else { var k = CC.imporNorm_(r.kategori); x.kategori = /member|langganan/.test(k) ? 'Member' : /resep|pasien/.test(k) ? 'Pasien Resep' : /klinik|instansi|rumah sakit|^rs/.test(k) ? 'Klinik / Instansi' : /grosir|toko/.test(k) ? 'Grosir / Toko Obat' : 'Umum'; }
  var kunci = jenis === 'pelanggan' && hp ? 'h|' + hp : 'n|' + nm.toLowerCase();
  if (per[kunci]) { ingat('Baris dobel (sama dengan baris ' + per[kunci] + '), dilewati.'); return; }
  per[kunci] = no; out.item.push(x);
};

/* ---------- 1d. Mencocokkan dengan data yang sudah ada ---------- */
CC.imporIndeks = function (jenis, rows) {      // rows: [{ id, nama, kode, barcode, hp }]
  var o = { kode: {}, barcode: {}, nama: {}, hp: {} };
  rows.forEach(function (r) {
    if (r.kode) o.kode[String(r.kode).trim().toLowerCase()] = r; if (r.barcode) o.barcode[String(r.barcode).trim()] = r; o.nama[String(r.nama || '').trim().toLowerCase()] = r;
    if (jenis === 'pelanggan' && r.hp) { var h = CC.imporHp(r.hp); if (h) o.hp[h] = r; }
  });
  return o;
};
CC.imporCocok = function (jenis, x, idx) {
  if (jenis === 'produk') return (x.kode && idx.kode[x.kode.toLowerCase()]) || (x.barcode && idx.barcode[x.barcode]) || idx.nama[x.nama.toLowerCase()] || null;
  if (jenis === 'pelanggan') { if (x.hp) return idx.hp[x.hp] || null; }
  return idx.nama[x.nama.toLowerCase()] || null;
};
CC.imporContoh_ = function (id) { return /^d-/.test(String(id)); };

/* =====================================================================
 * 2. Server
 * ===================================================================== */
/* p: { jenis, item: [...] (hasil imporSusun), opsi: { ada: 'lewati'|'perbarui', stok: bool, lokasi } } */
CC.daftar('impor.kirim', {
  roles: ['owner'], tulis: true, sekali: true,
  fn: function (ctx, p) {
    var J = CC.IMPOR[p.jenis]; if (!J) throw CC.galat('VALIDATION', 'Jenis impor tidak dikenal.');
    var item = Array.isArray(p.item) ? p.item : []; if (!item.length) throw CC.galat('VALIDATION', 'Tidak ada baris untuk diimpor.');
    if (item.length > CC.IMPOR_POTONG) throw CC.galat('VALIDATION', 'Terlalu banyak baris dalam satu kiriman.');
    var h = { baru: 0, ubah: 0, lewati: 0, stok: 0, nilai: 0, kategori: 0, galat: [] }, o = p.opsi || {};
    var tolak = function (x, s) { h.nGalat = (h.nGalat || 0) + 1; if (h.galat.length < 30) h.galat.push({ no: ((x && x.no) || [0])[0], nama: CC.teks(x && x.nama, 50), pesan: s }); };
    (p.jenis === 'produk' ? CC.imporProduk_ : CC.imporKontakSimpan_)(ctx, item, { perbarui: o.ada === 'perbarui', stok: o.stok !== false, lokasi: o.lokasi === 'gudang' ? 'gudang' : 'etalase' }, h, tolak, p.jenis);
    CC.audit(ctx, 'impor.' + p.jenis, 'Impor Excel: ' + h.baru + ' baru, ' + h.ubah + ' diperbarui, ' + h.lewati + ' dilewati' + (h.nGalat ? ', ' + h.nGalat + ' ditolak' : ''));
    h.nilai = Math.round(h.nilai); return h;
  }
});
CC.imporProduk_ = function (ctx, item, o, h, tolak) {
  var db = CC.env.db, P = db.all('Produk'), now = CC.waktuStr(), hari = CC.tglStr(), G = {}, K = {}, urut = 0, sat = {}, punyaBatch = {}, bar = {};
  CC.GOLONGAN.forEach(function (g) { G[g[0]] = g; });
  db.all('Kategori').forEach(function (k) { K[String(k.nama).trim().toLowerCase()] = k.id; urut = Math.max(urut, CC.angka(k.urutan)); });
  db.all('Satuan_Konversi').forEach(function (s) { (sat[s.produk_id] = sat[s.produk_id] || []).push(s); if (s.barcode) bar[String(s.barcode)] = s.produk_id; });
  db.all('Batch').forEach(function (b) { punyaBatch[b.produk_id] = 1; }); P.forEach(function (x) { if (x.barcode) bar[String(x.barcode)] = x.id; });
  var idx = CC.imporIndeks('produk', P), nomor = +CC.kodeBaru_(P).slice(4), baruP = [], baruS = [], baruB = [], baruK = [], log = [], WARNA = ['#F97316', '#0EA5E9', '#22C55E', '#A855F7', '#EAB308', '#EF4444', '#14B8A6', '#EC4899'], ref = 'IMPOR-' + hari.replace(/-/g, '');
  function kategori(nama) {
    var k = nama.toLowerCase(); if (K[k]) return K[k];
    var id = 'k-' + CC.env.uuid().replace(/-/g, '').slice(0, 8); urut++; baruK.push({ id: id, nama: nama, inisial: CC.inisialKategori(nama), warna: WARNA[urut % WARNA.length], urutan: urut, aktif: true }); K[k] = id; h.kategori++; return id;
  }
  item.forEach(function (x) {
    var nama = CC.teks(x && x.nama, 120), S = ((x && x.satuan) || []).slice(0, 4).map(function (s) { return [CC.teks(s[0], 20), Math.floor(CC.angka(s[1])), Math.round(CC.angka(s[2])), s[3] && typeof s[3] === 'object' ? CC.hargaGolValid_(s[3], 0) : {}]; }), gol = G[x && x.gol];
    if (!nama) return tolak(x, 'Nama kosong.');
    var tanpa = x.tanpa === true && S.length === 1 && S[0][2] === 0;                       // belum ada harga: stok boleh masuk, kasir menguncinya
    if (!S.length || S[0][1] !== 1 || !tanpa && S.some(function (s, i) { return !s[0] || !(s[2] > 0) || (i && !(s[1] > S[i - 1][1])); })) return tolak(x, 'Satuan atau harga jual tidak lengkap.');
    var kode = CC.teks(x.kode, 30), barcode = CC.teks(x.barcode, 40), hpp = CC.bulat(Math.max(0, CC.angka(x.hpp)), 2), ada = CC.imporCocok('produk', { kode: kode, barcode: barcode, nama: nama }, idx), id;
    if (ada && CC.imporContoh_(ada.id)) return tolak(x, 'Sama dengan produk contoh "' + ada.nama + '". Hapus data demo dulu, lalu impor lagi.');
    if (!ada && !gol) return tolak(x, 'Golongan obat belum dipilih.');
    if (ada && !o.perbarui) { h.lewati++; id = ada.id; }
    else if (ada) {
      id = ada.id; var L = sat[id] || [], dasar = String(ada.satuan_dasar || ''), u = { diubah: now }; if (!tanpa) u.harga_jual = S[0][2];
      if (CC.imporSatuan(dasar) !== CC.imporSatuan(S[0][0])) { if (x.adaSat) return tolak(x, 'Satuan terkecil berbeda: di aplikasi ' + dasar + ', di Excel ' + S[0][0] + '.'); } S[0][0] = dasar;
      if (hpp) u.hpp = hpp; if (x.zat) u.zat_aktif = CC.teks(x.zat, 160); if (x.rak) u.rak = CC.teks(x.rak, 20); if (x.adaMin) u.stok_min = Math.max(0, Math.floor(CC.angka(x.min)));
      if (x.adaKat) u.kategori_id = kategori(CC.teks(x.kategori, 40)); if (x.golDari === 'excel' && gol) { u.golongan = gol[0]; u.wajib_resep = gol[3] || (ada.golongan === gol[0] ? CC.bool(ada.wajib_resep) : gol[2]); }
      if (barcode && !ada.barcode && !bar[barcode]) { u.barcode = barcode; bar[barcode] = id; }
      db.update('Produk', id, u);
      if (!tanpa) S.forEach(function (s) {
        var z = L.filter(function (y) { return String(y.satuan).toLowerCase() === s[0].toLowerCase(); })[0];
        if (z) db.update('Satuan_Konversi', z.id, Object.assign({ harga_jual: s[2], isi: s[1] === 1 ? 1 : CC.angka(z.isi) }, Object.keys(s[3]).length ? { harga_gol: JSON.stringify(Object.assign(CC.json(z.harga_gol, {}) || {}, s[3])) } : {}));                     // isi satuan lama tidak diubah: stok & riwayat memakainya
        else if (L.length < 4 && !L.some(function (y) { return CC.angka(y.isi) === s[1]; })) { var n = { id: 'sk-' + CC.env.uuid().replace(/-/g, '').slice(0, 10), produk_id: id, satuan: s[0], isi: s[1], harga_jual: s[2], barcode: '', urutan: L.length + 1, jenjang: '', harga_gol: Object.keys(s[3]).length ? JSON.stringify(s[3]) : '' }; baruS.push(n); L.push(n); }
      });
      h.ubah++;
    } else {
      if (kode && idx.kode[kode.toLowerCase()]) return tolak(x, 'Kode ' + kode + ' sudah dipakai.');
      if (!kode) { do { kode = 'OBT-' + CC.pad(nomor++, 4); } while (idx.kode[kode.toLowerCase()]); }
      if (barcode && bar[barcode]) barcode = '';
      id = 'p-' + CC.env.uuid().replace(/-/g, '').slice(0, 10);
      var n = { id: id, kode: kode, barcode: barcode, nama: nama, zat_aktif: CC.teks(x.zat, 160), kategori_id: kategori(CC.teks(x.kategori, 40) || 'Umum'), golongan: gol[0], satuan_dasar: S[0][0], hpp: hpp, harga_jual: S[0][2], stok: 0, rak: CC.teks(x.rak, 20),
        stok_min: Math.max(0, Math.floor(CC.angka(x.min))), foto_url: '', favorit: false, wajib_resep: gol[2], aktif: true, dibuat: now, diubah: now };
      baruP.push(n); ada = n; if (barcode) bar[barcode] = id; idx.kode[kode.toLowerCase()] = n; idx.nama[nama.toLowerCase()] = n; if (barcode) idx.barcode[barcode] = n;
      S.forEach(function (s, i) { baruS.push({ id: 'sk-' + CC.env.uuid().replace(/-/g, '').slice(0, 10), produk_id: id, satuan: s[0], isi: s[1], harga_jual: s[2], barcode: '', urutan: i + 1, jenjang: '', harga_gol: Object.keys(s[3]).length ? JSON.stringify(s[3]) : '' }); });
      h.baru++;
    }
    // stok awal: hanya bila barang ini belum pernah punya batch
    var B = (x.batch || []).filter(function (b) { return Math.floor(CC.angka(b.qty)) > 0; }).slice(0, 60); if (!o.stok || !B.length) return;
    if (punyaBatch[id] || CC.angka(ada.stok) !== 0) { h.stokTetap = (h.stokTetap || 0) + 1; return; }
    var saldo = 0, modal = hpp || CC.angka(ada.hpp);
    B.forEach(function (b) {
      var q = Math.floor(CC.angka(b.qty)), ed = /^\d{4}-\d{2}-\d{2}$/.test(String(b.ed || '')) ? String(b.ed) : '', bt = { id: 'b-' + CC.env.uuid().replace(/-/g, '').slice(0, 10), produk_id: id, no_batch: CC.teks(b.nb, 40).toUpperCase() || 'STOK-AWAL', ed: ed, jumlah_awal: q, sisa: q, tgl_masuk: hari, supplier_id: '', faktur_id: '', hpp: modal, outlet: 'PUSAT', lokasi: o.lokasi };
      baruB.push(bt); saldo += q;
      log.push({ id: 'ls-' + CC.env.uuid().replace(/-/g, '').slice(0, 10), waktu: now, produk_id: id, batch_id: bt.id, jenis: 'saldo_awal', qty: q, saldo: saldo, referensi: ref, pelaku: ctx.user.nama || ctx.user.id, outlet: 'PUSAT', catatan: 'Stok awal dari Excel · ' + CC.LOKASI[o.lokasi] });
    });
    punyaBatch[id] = 1; h.stok++; h.nilai += saldo * modal; if (baruP.indexOf(ada) > -1) ada.stok = saldo; else db.update('Produk', id, { stok: saldo, diubah: now });
  });
  if (baruK.length) db.insert('Kategori', baruK); if (baruP.length) db.insert('Produk', baruP); if (baruS.length) db.insert('Satuan_Konversi', baruS); if (baruB.length) db.insert('Batch', baruB); if (log.length) db.append('Log_Stok', log);
};
CC.imporKontakSimpan_ = function (ctx, item, o, h, tolak, jenis) {
  var db = CC.env.db, tab = jenis === 'supplier' ? 'Supplier' : 'Pelanggan', semua = db.all(tab), idx = CC.imporIndeks(jenis, semua), baru = [], now = CC.waktuStr(), n = semua.length, kode = {}; semua.forEach(function (s) { kode[s.kode] = 1; });
  item.forEach(function (x) {
    var nama = CC.teks(x && x.nama, jenis === 'supplier' ? 100 : 80); if (!nama) return tolak(x, 'Nama kosong.');
    var hp = CC.imporHp(x.hp), ada = CC.imporCocok(jenis, { nama: nama, hp: hp }, idx), t = x.tempo === '' || x.tempo == null ? '' : Math.min(365, Math.max(0, Math.round(CC.angka(x.tempo)))), r = {};
    if (ada && CC.imporContoh_(ada.id)) return tolak(x, 'Sama dengan data contoh "' + ada.nama + '". Hapus data demo dulu, lalu impor lagi.');
    if (ada && !o.perbarui) { h.lewati++; return; }
    if (hp || !ada) r.hp = hp; if (x.alamat || !ada) r.alamat = CC.teks(x.alamat, 200); if (x.catatan || !ada) r.catatan = CC.teks(x.catatan, 200); if (t !== '' || !ada) r.tempo_hari = t === '' && jenis === 'supplier' ? 0 : t;
    if (jenis === 'supplier') { if (x.email || !ada) r.email = CC.emailValid(x.email) ? CC.teks(x.email, 120) : ''; if (x.npwp || !ada) r.npwp = CC.teks(x.npwp, 30); }
    else if (!ada || x.kategori !== 'Umum') r.kategori = CC.KATEGORI_PELANGGAN.indexOf(x.kategori) > -1 ? x.kategori : 'Umum';
    if (ada) { db.update(tab, ada.id, r); h.ubah++; return; }
    r.nama = nama; r.aktif = true; r.id = CC.uid_(jenis === 'supplier' ? 's-' : 'c-', 10);
    if (jenis === 'supplier') { do { n++; r.kode = 'PBF-' + CC.pad(n, 3); } while (kode[r.kode]); kode[r.kode] = 1; } else { r.wa_optin = false; r.kunjungan_terakhir = ''; r.dibuat = now; r.n_trx = 0; r.total_belanja = 0; }
    baru.push(r); idx.nama[nama.toLowerCase()] = r; if (hp) idx.hp[hp] = r; h.baru++;
  });
  if (baru.length) db.insert(tab, baru);
};

/* Bahan pratinjau: daftar ringkas data yang sudah ada (hanya kolom untuk mencocokkan) */
CC.daftar('impor.siap', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var J = CC.IMPOR[p.jenis]; if (!J) throw CC.galat('VALIDATION', 'Jenis impor tidak dikenal.');
    var db = CC.env.db, tab = p.jenis === 'produk' ? 'Produk' : p.jenis === 'supplier' ? 'Supplier' : 'Pelanggan', B = {};
    if (p.jenis === 'produk') db.all('Batch').forEach(function (b) { B[b.produk_id] = 1; });
    return { golongan: CC.GOLONGAN.map(function (g) { return [g[0], g[1], g[2] ? 1 : 0]; }), contoh: db.all('Produk').some(function (r) { return CC.imporContoh_(r.id); }),
      ada: db.all(tab).map(function (r) { return p.jenis === 'produk' ? [r.id, r.nama, r.kode, String(r.barcode || ''), '', B[r.id] || CC.angka(r.stok) !== 0 ? 1 : 0, CC.angka(r.harga_jual) > 0 ? 0 : 1] : [r.id, r.nama, '', '', r.hp || '', 0]; }) };
  }
});
