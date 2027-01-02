/* =====================================================================
 * ALAMIN POS — Layar Kasir (Tahap 3) · mengikuti referensi Moka (tablet landscape & HP)
 * Offline-first: keranjang, struk, dan stok dihitung di perangkat (CC.hitungKeranjang yang sama
 * dengan server), lalu penjualan dikirim lewat antrean ber-client_id. Tombol Bayar tidak pernah
 * menunggu server. Aturan apotek: satu laci bergantian, wajib data resep untuk obat bertanda resep,
 * kasir hanya memakai diskon dari daftar Owner.
 * ===================================================================== */
var Kasir = (function () {
  var K = { data: null, cart: null, mode: 'grid', kat: '', q: '', n: 60, panelEl: null, root: null, ctx: null, terpasang: false };
  var acak = function (n) { return (window.crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, n || 10); };
  var salin = function (o) { return JSON.parse(JSON.stringify(o)); };
  var pad3 = function (n) { n = String(n); while (n.length < 3) n = '0' + n; return n; };
  var lebarTablet = function () { return window.matchMedia('(min-width: 768px)').matches; };
  var isOwner = function () { return Sesi.me && Sesi.me.peran === 'owner'; };

  /* ---------- Perangkat, nomor struk ---------- */
  K.perangkat = function () {
    var k = ''; try { k = localStorage.getItem('alamin_perangkat') || ''; } catch (e) { }
    if (!k) { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; k = a[Math.floor(Math.random() * a.length)] + a[Math.floor(Math.random() * a.length)]; try { localStorage.setItem('alamin_perangkat', k); } catch (e) { } }
    return k;
  };
  K.noStruk = function () {
    var hari = Fmt.hariIni(), o = {}; try { o = JSON.parse(localStorage.getItem('alamin_nomor') || '{}'); } catch (e) { }
    if (o.hari !== hari) o = { hari: hari, n: 0 };
    o.n++; try { localStorage.setItem('alamin_nomor', JSON.stringify(o)); } catch (e) { }
    return 'INV-' + hari.replace(/-/g, '') + '-' + K.perangkat() + '-' + pad3(o.n);
  };

  /* ---------- Data kasir: online dari server, offline dari perangkat ---------- */
  K.muatData = function (paksa) {
    var simpan = function (d) { K.data = d; K.dataUid = Sesi.uid; Fmt.zona = d.zona || 420; IDB.set('kd_' + Sesi.uid, d); return d; };
    var dariPerangkat = function (er) { return IDB.get('kd_' + Sesi.uid).then(function (d) { if (!d) throw er; K.data = d; K.dataUid = Sesi.uid; Fmt.zona = d.zona || 420; return d; }); };
    var jaringan = function () { return Q('kasir.data', {}, paksa ? { paksa: true } : {}).then(simpan); };
    if (paksa) return jaringan().catch(dariPerangkat);
    // Tampilkan dulu data yang sudah ada di perangkat (0 menunggu), segarkan dari server di latar
    var lokal = K.data && K.dataUid === Sesi.uid ? Promise.resolve(K.data) : IDB.get('kd_' + Sesi.uid).catch(function () { return null; });
    return lokal.then(function (d) {
      if (!d) return jaringan().catch(dariPerangkat);
      K.data = d; K.dataUid = Sesi.uid; Fmt.zona = d.zona || 420;
      jaringan().then(function () { if (K.aktif()) { gambarTagihan(); gambarBarHp(); } }).catch(function () { });
      return d;
    });
  };
  var segarData = debounce(function () {
    if (!Sesi.boot) return;
    K.muatData(true).then(function () { if (K.aktif()) { gambarTagihan(); gambarBarHp(); } }).catch(function () { });
  }, 900);
  // Begitu server menerima, angka shift di perangkat langsung ikut (tanpa menunggu data kasir dimuat ulang)
  K.setelahSinkron = function (d, it) {
    var sh = K.data && K.data.shift, p = it && it.payload;
    if (sh && p && !(d && d.ganda) && p.shift_id === sh.id) {
      if (it.aksi === 'penjualan.simpan') { var t = +p.total_klien || 0; sh.trx++; sh.omzet += t; sh.rincian[p.metode] = (sh.rincian[p.metode] || 0) + t; if (p.metode === 'tunai') sh.tunaiSistem += t; else if (p.metode !== 'piutang') sh.nonTunai += t; }
      if (it.aksi === 'shift.kas') { var n = +p.nominal || 0; sh.rincian[p.jenis] = (sh.rincian[p.jenis] || 0) + n; sh.tunaiSistem += p.jenis === 'masuk' ? n : -n; }
    }
    if (it && it.aksi === 'shift.tutup' && K.data && sh && sh.id === p.shift_id) K.data.shift = null;
    if (it && it.aksi === 'tagihan.simpan' && K.data) { K.data.tagihan = (K.data.tagihan || []).filter(function (x) { return x.id !== p.id; }).concat([{ id: p.id, nama: p.nama, tipe: p.tipe, pelanggan: p.pelanggan_nama, item: p.item, total: p.total, diubah: p.waktu, oleh: Sesi.me.nama, data: p.data }]); }
    if (it && (it.aksi === 'tagihan.hapus' || (it.aksi === 'penjualan.simpan' && p.tagihan_id)) && K.data) { var hid = it.aksi === 'tagihan.hapus' ? p.id : p.tagihan_id; K.data.tagihan = (K.data.tagihan || []).filter(function (x) { return x.id !== hid; }); }
    if (K.data) IDB.set('kd_' + Sesi.uid, K.data);
    if (K.aktif()) { gambarTagihan(); gambarBarHp(); }
    segarData();
  };

  /* ---------- Keranjang ---------- */
  function cartKosong() { return { id: 'k-' + acak(8), tipe: 'Umum', pelanggan: null, baris: [], diskon: null, biayaManual: [], biayaNominal: {}, biayaPorsi: {}, resep: null, catatan: '', tagihan: null, izinMinus: {}, splitDari: '' }; }
  function rapikanBaris(b) {
    var p = b.pid ? Katalog.produk(b.pid) : null;
    return Object.assign({ k: 'b' + acak(6), pid: '', nama: 'Item', satuan: 'pcs', isi: 1, qty: 1, harga: 0, diskon: null, catatan: '', aturan: '', custom: !b.pid }, b,
      p ? { nama: p.nama, kat: p.kat, gol: p.gol, resep: CC.perluResep(p.resep, p.gol) } : {});
  }
  K.muatCart = function () {
    var c = null; try { c = JSON.parse(localStorage.getItem('alamin_keranjang_' + Sesi.uid) || 'null'); } catch (e) { }
    K.cart = c && c.baris ? Object.assign(cartKosong(), c) : cartKosong();
    K.cart.baris = K.cart.baris.map(rapikanBaris);
  };
  K.simpanCart = function () { try { localStorage.setItem('alamin_keranjang_' + Sesi.uid, JSON.stringify(K.cart)); } catch (e) { } };
  function dataCart(c) {
    return { tipe: c.tipe, pelanggan: c.pelanggan, diskon: c.diskon, biayaManual: c.biayaManual, biayaNominal: c.biayaNominal, biayaPorsi: c.biayaPorsi, resep: c.resep, catatan: c.catatan, splitDari: c.splitDari,
      baris: c.baris.map(function (b) { return { pid: b.pid, nama: b.nama, satuan: b.satuan, isi: b.isi, qty: b.qty, harga: b.harga, diskon: b.diskon, catatan: b.catatan, aturan: b.aturan, custom: b.custom, hk: b.hk, sub: b.sub, hargaNormal: b.hargaNormal, lv: b.lv }; }) };
  }
  var perluResep = function (b) { return !!b.resep; };
  K.biayaBerlaku = function (c) {
    return K.data.penyesuaian.biaya.filter(function (b) {
      return b.berlaku === 'semua' || (b.berlaku === 'resep' && c.tipe === 'Resep Dokter') || (b.berlaku === 'online' && c.tipe === 'Pesanan Online') || (b.berlaku === 'manual' && c.biayaManual.indexOf(b.id) > -1);
    }).map(function (b) {
      var o = { id: b.id, nama: b.nama, jenis: b.jenis, nilai: b.nilai };
      if (c.biayaPorsi && c.biayaPorsi[b.id] != null) o.nominal = c.biayaPorsi[b.id];
      else if (b.bisa_ubah && c.biayaNominal && c.biayaNominal[b.id] != null) o.nominal = c.biayaNominal[b.id];
      return o;
    });
  };
  K.adj = function (c) {
    var d = K.data;
    return { pajak: d.penyesuaian.pajak.map(function (x) { return { id: x.id, nama: x.nama, jenis: x.jenis, nilai: x.nilai }; }), biaya: K.biayaBerlaku(c), pembulatan: d.bayar.pembulatan, pembulatanArah: d.bayar.arah };
  };
  K.hitung = function (c) { var a = K.adj(c); return CC.hitungKeranjang({ baris: c.baris, diskon: c.diskon, pajak: a.pajak, biaya: a.biaya, pembulatan: a.pembulatan, pembulatanArah: a.pembulatanArah }); };
  function qtyDasar(c, pid) { return c.baris.reduce(function (s, b) { return s + (b.pid === pid ? b.qty * b.isi : 0); }, 0); }
  function satuanUtama(p) { var h = Barang.hargaUtama(p); for (var i = 0; i < p.satuan.length; i++) if (p.satuan[i][0] === h.satuan) return i; return 0; }
  /* v7: harga otomatis — grosir (berdasarkan jumlah) & golongan pelanggan (Member/Klinik/Grosir).
   * Aturannya sama dengan server (CC.hargaJual): yang termurah dipakai. Bagian split bill memakai harga dari keranjang asal. */
  /* v1.22.0: 4 harga jual. Nomor harga mengikuti jenis penjualan (diatur di Pengaturan), atau yang dipilih kasir di baris itu (lv). Yang belum diisi memakai Harga 1. */
  K.hargaUntuk = function (c, s, qty, lv) {
    var D = Katalog.hargaDaftar(), h = CC.hargaJual(s[2], s[4] || [], s[5] || {}, qty, (c.pelanggan && c.pelanggan.kat) || 'Umum', Katalog.hargaGol(), lv || CC.noHarga(D, c.tipe));
    if (h.sumber === 'tingkat') h.ket = 'Harga ' + h.no + ' · ' + ((D[h.no - 1] || {}).nama || '');
    return h;
  };
  K.hargaOtomatis = function (c, b) {
    if (!b.pid || b.custom) return;
    var p = Katalog.produk(b.pid); if (!p) return;
    var s = p.satuan.filter(function (x) { return x[0] === b.satuan; })[0]; if (!s) return;
    var h = K.hargaUntuk(c, s, b.qty, b.lv);
    b.harga = h.harga; b.hargaUmum = Math.round(s[2]); b.ketHarga = h.sumber === 'umum' ? '' : h.ket; b.no = h.no || 1;
    K.pasangHk(b);
  };
  K.terapkanHarga = function (c) {
    if (!c) return;
    if (!c.splitDari) { c.baris.forEach(function (b) { K.hargaOtomatis(c, b); }); return; }
    c.baris.forEach(function (b) { if (b.hk && b.hk.sub != null && b.hk.qty !== b.qty) K.lepasHk(b, 'jumlahnya berubah'); });
  };
  /* v1.8.0: harga khusus di bill ini (mis. pembulatan karena tidak ada kembalian). Disimpan di baris keranjang saja:
   * b.hk = {harga} harga satuan khusus, atau {sub, qty} subtotal khusus untuk jumlah itu. Harga produk di katalog/stok tidak disentuh. */
  K.bolehHk = function () { var m = K.data && K.data.bayar.hargaMaks; return m !== undefined && (Sesi.bisa('diskon') || m > 0); };       // server lama (belum di-deploy) tidak mengirim hargaMaks
  K.hkSah = function (sub, normal) { return Sesi.bisa('diskon') || CC.hargaKhususSah(sub, normal, K.data.bayar.hargaMaks); };
  K.lepasHk = function (b, sebab) { b.harga = b.hargaNormal != null ? b.hargaNormal : b.harga; delete b.hk; delete b.sub; delete b.hargaNormal; Toast.info('Harga khusus ' + b.nama + ' dilepas karena ' + sebab + '.'); };
  K.pasangHk = function (b) {
    delete b.sub; delete b.hargaNormal; if (!b.hk) return;
    b.hargaNormal = b.harga;
    if (b.hk.sub != null && b.hk.qty !== b.qty) return K.lepasHk(b, 'jumlahnya berubah');
    if (K.data && !K.hkSah(b.hk.sub != null ? b.hk.sub : b.hk.harga * b.qty, b.harga * b.qty)) return K.lepasHk(b, 'melebihi batas yang diizinkan Owner');
    if (b.hk.sub != null) { b.sub = b.hk.sub; b.harga = Math.round(b.sub / b.qty); } else b.harga = b.hk.harga;
  };

  K.tambah = function (p, si) {
    var c = K.cart, s = p.satuan[si == null ? satuanUtama(p) : si] || [p.dasar, 1, p.harga, ''];
    // v1.16.0: stoknya kosong → tawarkan obat lain yang kandungannya sama persis
    if (Barang.stokJual(p) <= 0 && !c.izinMinus[p.id]) {
      var gt = Kandungan.cari(p), ada = gt.sama.length || gt.cek.length;
      if (s[2] > 0 || ada) return new Promise(function (ok) {
        Kandungan.jendela(p, { pilih: function (q) { ok(K.tambah(q)); }, tetap: s[2] > 0 ? function () { c.izinMinus[p.id] = true; ok(K.tambah(p, si)); } : null, batal: ok });
      });
    }
    if (!(s[2] > 0)) { Toast.galat(p.nama + ' belum ada harga jualnya.' + (Sesi.me && Sesi.me.peran === 'owner' ? ' Isi dulu di Inventori.' : ' Minta Owner mengisinya dulu.')); return Promise.resolve(); }
    var sisa = Barang.stokJual(p) - qtyDasar(c, p.id);
    var lanjut = sisa >= s[1] || c.izinMinus[p.id] ? Promise.resolve(true) : Modal.konfirmasi({
      judul: 'Stok sistem tidak cukup', ya: 'Tetap jual',
      pesan: p.nama + ': stok siap jual di sistem ' + (sisa > 0 ? Barang.rincian(p, sisa) : '0 ' + p.dasar) + '. Bila barangnya memang ada di tangan Anda, penjualan tetap boleh dicatat dan akan ditandai untuk diperiksa Owner (opname).'
    });
    return lanjut.then(function (ya) {
      if (!ya) return;
      if (sisa < s[1]) c.izinMinus[p.id] = true;
      var ada = c.baris.filter(function (b) { return b.pid === p.id && b.satuan === s[0]; })[0];
      if (ada) ada.qty++;
      else c.baris.push(rapikanBaris({ pid: p.id, satuan: s[0], isi: s[1], qty: 1, harga: s[2] }));
      if (CC.perluResep(p.resep, p.gol) && c.tipe === 'Umum') c.tipe = 'Resep Dokter';
      ubah(ada ? ada.k : c.baris[c.baris.length - 1].k);
    });
  };
  K.tambahKode = function (kode) {
    var q = String(kode || '').trim().toLowerCase(); if (!q) return false;
    var hasil = Katalog.cari(q); if (hasil.length !== 1) return false;
    var p = hasil[0], si = null;
    p.satuan.forEach(function (s, i) { if (s[3] && s[3].toLowerCase() === q) si = i; });
    if (si === null && p.barcode && p.barcode.toLowerCase() === q) si = 0;
    K.tambah(p, si); return true;
  };
  function ubah(sorot) {
    K.terapkanHarga(K.cart);
    K.simpanCart(); gambarTagihan(); gambarBarHp(); if (K.kat === '_diskon') gambarGrid(); else tandaiJumlah();
    if (sorot && K.panelEl) { var e = K.panelEl.querySelector('[data-bk="' + sorot + '"]'); if (e) { e.classList.add('baru'); e.scrollIntoView({ block: 'nearest' }); } }
  }

  /* ---------- Keadaan efektif: data server + antrean di perangkat ---------- */
  K.shift = function () {
    if (!K.data) return null;
    var sh = K.data.shift ? salin(K.data.shift) : null;
    Antrean.daftar.forEach(function (it) {
      var p = it.payload;
      if (it.aksi === 'shift.tutup' && sh && sh.id === p.shift_id && it.status !== 'gagal') sh = null;       // v1.7.0: ditutup saat offline, menunggu dikirim
      if (it.aksi === 'shift.buka' && (!sh || sh.status !== 'buka' || sh.id !== p.id)) {
        sh = { id: p.id, kasir_id: Sesi.uid, kasir: Sesi.me.nama, buka: p.waktu, status: 'buka', modal: +p.modal_awal || 0, trx: 0, omzet: 0,
          rincian: { tunai: 0, qris: 0, transfer: 0, kartu: 0, masuk: 0, keluar: 0 }, tunaiSistem: +p.modal_awal || 0, nonTunai: 0, kas: [], lokal: true };
      }
    });
    if (!sh || sh.status !== 'buka') return null;
    Antrean.daftar.forEach(function (it) {
      var p = it.payload;
      if (it.aksi === 'penjualan.simpan' && p.shift_id === sh.id) {
        var t = +p.total_klien || 0; sh.trx++; sh.omzet += t; sh.rincian[p.metode] = (sh.rincian[p.metode] || 0) + t;
        if (p.metode === 'tunai') sh.tunaiSistem += t; else if (p.metode !== 'piutang') sh.nonTunai += t;
      }
      if (it.aksi === 'shift.kas' && p.shift_id === sh.id) { var n = +p.nominal || 0; sh.rincian[p.jenis] = (sh.rincian[p.jenis] || 0) + n; sh.tunaiSistem += p.jenis === 'masuk' ? n : -n; }
    });
    return sh;
  };
  K.daftarTagihan = function () {
    var M = {};
    ((K.data && K.data.tagihan) || []).forEach(function (t) { M[t.id] = salin(t); });
    Antrean.daftar.forEach(function (it) {
      var p = it.payload;
      if (it.aksi === 'tagihan.simpan') M[p.id] = { id: p.id, nama: p.nama, tipe: p.tipe, pelanggan: p.pelanggan_nama, item: p.item, total: p.total, diubah: p.waktu, oleh: Sesi.me.nama, data: p.data, lokal: true };
      if (it.aksi === 'tagihan.hapus') delete M[p.id];
      if (it.aksi === 'penjualan.simpan' && p.tagihan_id) delete M[p.tagihan_id];
    });
    return Object.keys(M).map(function (k) { return M[k]; }).sort(function (a, b) { return String(b.diubah).localeCompare(String(a.diubah)); });
  };
  K.daftarPelanggan = function () {
    var L = ((K.data && K.data.pelanggan) || []).map(function (x) { return { id: x[0], nama: x[1], hp: x[2], alamat: x[3], kat: x[4], tempo: x[5] }; }), ada = {};
    L.forEach(function (x) { ada[x.id] = 1; });
    Antrean.daftar.forEach(function (it) { var pl = it.payload.pelanggan; if (it.aksi === 'penjualan.simpan' && pl && pl.id && !ada[pl.id]) { ada[pl.id] = 1; L.push(pl); } });
    return L;
  };
  K.setelStruk = function () { return Object.assign({}, K.data.struk, { rekening: K.data.bayar.rekening }); };

  /* ---------- Halaman ---------- */
  K.aktif = function () { return !!(K.terpasang && Router.kini && Router.kini.r.id === 'kasir' && K.root && document.body.contains(K.root)); };
  Katalog.pendengar.push(function () {
    if (!(Router.kini && Router.kini.r.id === 'kasir')) return;
    if (!K.aktif()) Router.segarkanDiam(); else { gambarGrid(); gambarTagihan(); gambarBarHp(); }
  });

  function gambarHalaman(ctx) {
    var kat = Katalog.kategori();
    ctx.el.innerHTML = '<div class="kasir" id="kasirRoot">' +
      '<section class="ks-katalog">' +
      '<div class="ks-cari"><div class="input-ikon">' + ik('search', 's') + '<input class="input" id="ksCari" placeholder="Cari nama, zat aktif, atau scan barcode…" autocomplete="off" enterkeyhint="search" value="' + esc(K.q) + '"></div>' +
      (window.BarcodeDetector ? '<button class="btn ikon" data-k="kamera" title="Scan dengan kamera">' + ik('camera') + '</button>' : '') +
      '<div class="ks-alat-hp"><button class="btn ikon" data-k="fav" title="Favorit">' + ik('star') + '</button><button class="btn ikon" data-k="library" title="Daftar A sampai Z">' + ik('book-open') + '</button>' +
      '<button class="btn ikon" data-k="custom" title="Custom">' + ik('calculator') + '</button><button class="btn ikon" data-k="menu" title="Menu">' + ik('menu') + '</button></div></div>' +
      '<div class="kat-teks ks-kat">' + ubin({ id: '_semua', nama: 'Semua item' }) + ubin({ id: '_diskon', nama: 'Diskon' }) + ubin({ id: '_fav', nama: 'Favorit' }) +
      kat.filter(function (k) { return k.aktif && !k.otomatis; }).map(ubin).join('') + '</div>' +
      '<div class="ks-grid-wadah" id="ksGridW"><div id="ksGrid"></div></div>' +
      '<nav class="ks-navbawah"><button data-k="menu">' + ik('menu') + '<span>Menu</span><i class="lencana-titik" id="ksLencana"></i></button><button data-k="fav">' + ik('star') + '<span>Favorit</span></button>' +
      '<button data-k="library">' + ik('book-open') + '<span>A–Z</span></button><button data-k="custom">' + ik('calculator') + '<span>Custom</span></button></nav>' +
      '</section><aside class="ks-tagihan" id="ksPanel"></aside></div><div class="ks-bar-hp" id="ksBarHp"></div>';
    var akar = K.root = $('#kasirRoot', ctx.el); K.panelEl = $('#ksPanel', ctx.el); K.terpasang = true; pasangPanel(K.panelEl);
    var cari = $('#ksCari', ctx.el);
    cari.addEventListener('input', debounce(function () { K.q = cari.value; K.n = 60; if (K.kat === '_diskon') K.kat = ''; gambarKat(); gambarGrid(); }, 70));
    cari.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return; e.preventDefault();
      if (K.tambahKode(cari.value)) { cari.value = ''; K.q = ''; gambarGrid(); }
      else { var h = Katalog.cari(cari.value); if (h.length === 1) { K.tambah(h[0]); cari.value = ''; K.q = ''; gambarGrid(); } else if (!h.length) Toast.info('Produk dengan kode itu tidak ditemukan.'); }
    });
    ctx.el.addEventListener('click', aksi);
    ctx.el.addEventListener('change', aksi);
    gambarKat(); gambarGrid(); gambarTagihan(); gambarBarHp();
    Kandungan.siap(function () { if (K.terpasang && K.root === akar) tandaiGanti(); });
    ctx.nanti(function () { aturTinggi(); if (window.matchMedia('(min-width: 1024px)').matches && !Modal.tumpuk.length) cari.focus({ preventScroll: true }); });
  }
  function ubin(k) { return '<button class="ubin" data-kat="' + esc(k.id === '_semua' ? '' : k.id) + '">' + esc(k.nama) + '</button>'; }
  function gambarKat() { $$('[data-kat]', K.root).forEach(function (b) { b.classList.toggle('aktif', b.dataset.kat === K.kat); }); }
  function aturTinggi() {
    if (!K.root || !document.body.contains(K.root)) return;
    if (!lebarTablet()) { K.root.style.height = ''; return; }
    K.root.style.height = Math.max(480, window.innerHeight - K.root.getBoundingClientRect().top - window.scrollY + (window.scrollY ? 0 : 0) - 14) + 'px';
  }
  window.addEventListener('resize', debounce(function () { if (K.aktif()) aturTinggi(); }, 120));
  document.addEventListener('keydown', function (e) {     // scanner USB: ketikan di mana saja diarahkan ke kolom cari
    if (!K.aktif() || Modal.tumpuk.length || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    var t = e.target; if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
    var c = $('#ksCari', K.root); if (c) c.focus();
  });

  /* ---------- Katalog (grid / library / diskon) ---------- */
  function daftarProduk() {
    if (K.kat === '_fav') return Katalog.cari(K.q).filter(function (p) { return p.fav; });
    return Katalog.cari(K.q, { kat: K.kat && K.kat[0] !== '_' ? K.kat : '' });
  }
  function jumlahDiBill() { var M = {}; K.cart.baris.forEach(function (b) { if (b.pid) M[b.pid] = (M[b.pid] || 0) + b.qty; }); return M; }
  /* v1.15.0: isi bill berubah → hanya angka jumlah di kartu yang diperbarui, kartu lain tidak digambar ulang */
  function tandaiJumlah() {
    if (!K.root) return; var M = jumlahDiBill();
    $$('#ksGrid .ks-p', K.root).forEach(function (el) {
      var n = M[el.dataset.pid] || 0, w = el.querySelector('.ks-p-foto'), e = w && w.querySelector('.ks-n'); if (!w) return;
      if (!n) { if (e) e.remove(); } else if (e) { if (e.textContent !== String(n)) e.textContent = n; } else w.insertAdjacentHTML('beforeend', '<span class="ks-n">' + n + '</span>');
    });
  }
  /* v1.17.0: tanda "… pengganti" menyusul begitu kandungan selesai dibaca, tanpa menggambar ulang kartunya */
  function tandaiGanti() {
    $$('#ksGrid .ks-p.habis', K.root).forEach(function (el) {
      var p = Katalog.produk(el.dataset.pid), n = p && Barang.stokJual(p) <= 0 && !el.querySelector('.kd-ada') ? Kandungan.jumlah(p) : 0;
      if (n) el.insertAdjacentHTML('beforeend', '<span class="kd-ada">' + ik('pill', 's') + n + ' pengganti</span>');
    });
  }
  function kartuProduk(p) {
    var jual = Barang.stokJual(p), h = Barang.hargaUtama(p), isi = (p.satuan[satuanUtama(p)] || [0, 1])[1] || 1, n = kartuProduk.M[p.id] || 0;
    var nG = jual <= 0 && Kandungan.siap() ? Kandungan.jumlah(p) : 0, ganti = nG ? '<span class="kd-ada">' + ik('pill', 's') + nG + ' pengganti</span>' : '';
    var nUtama = Math.floor(jual / isi), badge = jual <= 0 ? '' : jual <= p.min ? '<span class="ks-st sedikit">Sisa ' + Fmt.angka(nUtama) + '</span>' : '<span class="ks-st">Stok ' + Fmt.angka(nUtama) + '</span>';
    return '<button class="ks-p' + (jual <= 0 || Barang.tanpaHarga(p) ? ' habis' : '') + '" data-pid="' + esc(p.id) + '"><span class="ks-p-foto">' + Barang.fotoKartu(p, 'ks-foto', jual <= 0) + badge +
      (CC.perluResep(p.resep, p.gol) ? '<span class="ks-resep">' + (Barang.khusus(p.gol) ? 'Khusus' : 'Wajib Resep') + '</span>' : '') + (n ? '<span class="ks-n">' + n + '</span>' : '') + '</span>' +
      '<span class="ks-p-nama">' + esc(p.nama) + '</span><span class="ks-p-bawah"><span class="ks-p-harga">' + (h.harga > 0 ? Fmt.rp(h.harga) + '<small>/' + esc(h.satuan) + '</small>' : '<small>Belum ada harga</small>') + '</span>' + Barang.lambangGol(p.gol) + '</span>' + ganti + '</button>';
  }
  function gambarGrid() {
    var g = K.root && $('#ksGrid', K.root); if (!g) return; K.urutan = Katalog.urutan;
    if (K.kat === '_diskon') { g.className = 'ks-dk-grid'; g.innerHTML = tampilDiskon(); return; }
    var L = daftarProduk();
    if (!L.length) { g.className = ''; g.innerHTML = '<div class="kosong">' + ik('search') + (K.kat === '_fav' ? 'Belum ada produk favorit. Owner bisa menandai bintang di Inventori.' : 'Produk tidak ditemukan.') + '</div>'; return; }
    if (K.mode === 'list') {
      g.className = 'ks-list';
      var urut = L.slice().sort(function (a, b) { return a.nama.localeCompare(b.nama); }), huruf = '', html = '', ada = {};
      urut.slice(0, Math.max(K.n, 300)).forEach(function (p) {
        var hf = (p.nama[0] || '#').toUpperCase(); if (!/[A-Z]/.test(hf)) hf = '#';
        if (hf !== huruf) { huruf = hf; ada[hf] = 1; html += '<div class="ks-huruf" id="ksH-' + hf + '">' + hf + '</div>'; }
        var h = Barang.hargaUtama(p), k = Katalog.K[p.kat] || {};
        html += '<button class="ks-li" data-pid="' + esc(p.id) + '"><span class="ks-li-nama"><b>' + esc(p.nama) + '</b><small>' + esc([k.nama, p.zat].filter(Boolean).join(' · ')) + '</small></span>' +
          '<span class="ks-li-harga">' + (h.harga > 0 ? Fmt.rp(h.harga) + '<small>/' + esc(h.satuan) + '</small>' : '<small>Belum ada harga</small>') + '</span>' + (Barang.lambangGol(p.gol) || '<i class="gl"></i>') + ik('chevron-right', 's') + '</button>';
      });
      g.innerHTML = '<div class="ks-list-isi">' + html + '</div><nav class="ks-az">' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(function (h) { return '<button data-az="' + h + '"' + (ada[h] ? '' : ' disabled') + '>' + h + '</button>'; }).join('') + '</nav>';
      return;
    }
    kartuProduk.M = jumlahDiBill();
    g.className = 'ks-grid'; g.innerHTML = L.slice(0, K.n).map(kartuProduk).join('');
    lanjutan(g, L);
  }
  /* Sisa produk disambung di bawah saat digulir (kartu yang sudah ada tidak digambar ulang) */
  function lanjutan(g, L) {
    var s = $('#ksLagi', g); if (s) s.remove(); lanjutan.kini = null; if (L.length <= K.n) return;
    g.insertAdjacentHTML('beforeend', '<div class="ks-lagi" id="ksLagi"><button class="btn" data-k="lagi">Tampilkan lebih banyak (' + (L.length - K.n) + ')</button></div>');
    s = $('#ksLagi', g); lanjutan.kini = function () { var a = K.n; K.n += 60; kartuProduk.M = jumlahDiBill(); s.insertAdjacentHTML('beforebegin', L.slice(a, K.n).map(kartuProduk).join('')); lanjutan(g, L); };
    if (window.IntersectionObserver) { if (lanjutan.io) lanjutan.io.disconnect(); var io = lanjutan.io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); if (lanjutan.kini) lanjutan.kini(); } }, { root: lebarTablet() ? $('#ksGridW', K.root) : null, rootMargin: '300px' }); io.observe(s); }
  }
  function tampilDiskon() {
    var c = K.cart, D = K.data.penyesuaian.diskon, h = K.hitung(c);
    var kartu = D.map(function (d) {
      var dipakai = d.berlaku === 'transaksi' ? c.diskon && c.diskon.id === d.id : c.baris.some(function (b) { return b.diskon && b.diskon.id === d.id; });
      var ket = (d.jenis === 'persen' ? d.nilai + '%' : Fmt.rp(d.nilai)) + ' · ' + (d.berlaku === 'item' ? 'per item' + (d.kategori_id && Katalog.K[d.kategori_id] ? ' ' + Katalog.K[d.kategori_id].nama : '') : 'seluruh belanja') + (d.min_belanja ? ' · min. ' + Fmt.rpRingkas(d.min_belanja) : '');
      return '<button class="ks-dk' + (dipakai ? ' aktif' : '') + '" data-dk="' + esc(d.id) + '"><span class="ks-dk-ikon">' + ik('percent') + '</span><b>' + esc(d.nama) + '</b><small>' + esc(ket) + '</small><em>' + (dipakai ? ik('circle-check', 's') + 'Dipakai' : 'Ketuk untuk pakai') + '</em></button>';
    }).join('');
    if (Sesi.bisa('diskon')) kartu += '<button class="ks-dk manual' + (c.diskon && c.diskon.id === 'manual' ? ' aktif' : '') + '" data-dk="manual"><span class="ks-dk-ikon">' + ik('pencil') + '</span><b>Diskon manual</b><small>Khusus Owner · persen atau nominal</small><em>' + (c.diskon && c.diskon.id === 'manual' ? ik('circle-check', 's') + 'Dipakai' : 'Atur') + '</em></button>';
    return (kartu || '<div class="kosong">' + ik('percent') + 'Owner belum membuat diskon. Atur di Pengaturan › Pembayaran.</div>') +
      (h.diskonTidakBerlaku ? '<p class="mini redup" style="grid-column:1/-1">' + ik('info', 's') + ' Diskon transaksi belum berlaku karena belanja belum mencapai minimum.</p>' : '');
  }
  function pakaiDiskon(id) {
    var c = K.cart;
    if (id === 'manual') return modalDiskonManual();
    var d = K.data.penyesuaian.diskon.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    var snap = { id: d.id, nama: d.nama, jenis: d.jenis, nilai: d.nilai, min_belanja: d.min_belanja };
    if (d.berlaku === 'transaksi') {
      if (c.diskon && c.diskon.id === d.id) c.diskon = null;
      else { c.diskon = snap; if (d.min_belanja && K.hitung(c).diskonTidakBerlaku) Toast.info(d.nama + ' berlaku untuk belanja minimal ' + Fmt.rp(d.min_belanja) + '.'); }
    } else {
      var cocok = c.baris.filter(function (b) { return !d.kategori_id || b.kat === d.kategori_id; });
      if (!cocok.length) { Toast.info('Belum ada item di keranjang yang cocok untuk ' + d.nama + '.'); return; }
      var semua = cocok.every(function (b) { return b.diskon && b.diskon.id === d.id; });
      cocok.forEach(function (b) { b.diskon = semua ? null : snap; });
      if (!semua) Toast.sukses(d.nama + ' diterapkan ke ' + cocok.length + ' item.');
    }
    ubah();
  }

  /* ---------- Panel tagihan ---------- */
  function shiftBar(sh) {
    if (!sh) return '<div class="ks-shift kosong">' + ik('lock', 's') + '<span><b>Anda belum membuka shift</b><small>Isi modal laci dulu sebelum menerima pembayaran.</small></span><button class="btn utama kecil" data-k="bukaShift">Buka shift</button>' + (isOwner() && (K.data.shiftLain || []).length ? '<button class="btn ikon kecil hantu" data-k="menu" title="Menu shift" aria-label="Menu shift">' + ik('ellipsis-vertical', 's') + '</button>' : '') + '</div>';
    return '<div class="ks-shift"><span class="titik-hidup"></span><span><b>Shift ' + esc(sh.kasir) + (sh.kasir_id !== Sesi.uid ? ' <em>(laci bersama)</em>' : '') + '</b><small>sejak ' + esc(String(sh.buka).slice(11, 16)) + ' · ' + Fmt.angka(sh.trx) + ' trx · laci ' + Fmt.rp(sh.tunaiSistem) + (sh.lokal ? ' · belum tersinkron' : '') + '</small></span>' +
      '<button class="btn ikon kecil hantu" data-k="menu" title="Menu shift">' + ik('ellipsis-vertical', 's') + '</button></div>';
  }
  /* v1.22.0: batch yang akan terpakai (otomatis, kedaluwarsa terdekat dulu), aturannya sama dengan server */
  K.batchBaris = function (p, sudah, butuh) {
    var L = Katalog.batch(p.id), M = {}, hari = Fmt.hariIni(), dulu = {}, B2 = L.map(function (b) { M[b.id] = b; return { id: b.id, ed: b.ed, sisa: b.sisa, lokasi: b.lok }; });
    if (sudah) CC.alokasiLokasi(B2, sudah, hari).alok.forEach(function (x) { dulu[x.id] = x.q; });
    return CC.alokasiLokasi(B2, sudah + butuh, hari).alok.map(function (x) { var b = M[x.id]; return { no: b.no, ed: b.ed, q: x.q - (dulu[x.id] || 0) }; }).filter(function (x) { return x.q > 0; });
  };
  /* Isian yang sedang diketik tidak hilang walau panel digambar ulang (mis. data baru masuk dari akun lain) */
  K.ingatSel = function (el) { var a = document.activeElement, r = a && a.dataset && a.dataset.sel && el.contains(a) && a.closest('[data-bk]'); return r ? { k: r.dataset.bk, sel: a.dataset.sel, v: a.tagName === 'INPUT' && a.value !== a.defaultValue && !K.selSah ? a.value : null } : null; };
  K.kembaliSel = function (el, o) {
    if (!o) return; var r = el.querySelector('[data-bk="' + o.k + '"]'), x = r && r.querySelector('[data-sel="' + o.sel + '"]'); if (!x) return;
    if (o.v != null) x.value = o.v; x.focus({ preventScroll: true }); if (x.tagName === 'INPUT' && o.v == null) try { x.select(); } catch (e) { }
  };
  /* Perubahan isian langsung dihitung, tetapi gambar ulang menunggu jari/tetikus dilepas supaya ketukan tombol tidak hilang */
  var tekan = false, tunda = false;
  document.addEventListener('pointerdown', function () { tekan = true; }, true);
  ['pointerup', 'pointercancel'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(function () { tekan = false; if (tunda) gambarNanti(); }, 30); }, true); });
  function gambarNanti() { tunda = true; if (!tekan) setTimeout(function () { if (!tunda || tekan) return; tunda = false; if (K.panelEl) { gambarTagihan(); gambarBarHp(); } }, 0); }
  function isiSel(t) {
    var c = K.cart, r = t.closest('[data-i]'), b = r && c.baris.filter(function (x) { return x.k === r.dataset.bk; })[0]; if (!b) return;
    var p = b.pid ? Katalog.produk(b.pid) : null, v = t.value, n = +v || 0, hb = K.hitung(c).baris[c.baris.indexOf(b)], jadi = function () { t.defaultValue = t.value; K.terapkanHarga(c); K.simpanCart(); if (K.kat === '_diskon') gambarGrid(); else tandaiJumlah(); gambarNanti(); };
    switch (t.dataset.sel) {
      case 'qty':
        if (/^\d{8,}$/.test(v)) { t.value = b.qty; if (!K.tambahKode(v)) { Toast.info('Produk dengan kode itu tidak ditemukan.'); gambarNanti(); } return; }   // barcode terpindai saat kursor di kolom Qty
        n = Math.round(n); if (!(n >= 1) || n > 99999) { if (v !== '') Toast.galat('Jumlah tidak wajar. Tombol silang untuk menghapus baris.'); t.value = b.qty; gambarNanti(); return; }
        if (n === b.qty) return gambarNanti();
        var kurang = p && !c.izinMinus[p.id] && n > b.qty && qtyDasar(c, p.id) + (n - b.qty) * b.isi > Barang.stokJual(p);
        if (!kurang) { b.qty = n; return jadi(); }
        t.value = b.qty; t.defaultValue = b.qty;
        Modal.konfirmasi({ judul: 'Stok sistem tidak cukup', ya: 'Tetap jual', pesan: p.nama + ': stok siap jual di sistem ' + Barang.rincian(p, Math.max(0, Barang.stokJual(p))) + '. Bila barangnya memang ada di tangan Anda, penjualan tetap boleh dicatat dan akan ditandai untuk diperiksa Owner (opname).' }).then(function (ya) { if (ya) { c.izinMinus[p.id] = true; b.qty = n; } K.terapkanHarga(c); K.simpanCart(); tandaiJumlah(); gambarNanti(); });
        return;
      case 'satuan':
        var s = p && p.satuan.filter(function (x) { return x[0] === v; })[0]; if (!s) return;
        var sama = c.baris.filter(function (x) { return x !== b && x.pid === b.pid && x.satuan === v && !x.diskon && !b.diskon && !x.hk; })[0];
        if (b.hk) K.lepasHk(b, 'satuannya berubah');
        if (sama) { sama.qty += b.qty; c.baris.splice(c.baris.indexOf(b), 1); } else { b.satuan = s[0]; b.isi = s[1]; b.harga = s[2]; if (b.diskon && b.diskon.id === 'manual' && b.diskon.jenis === 'nominal') b.diskon = null; }
        if (p && qtyDasar(c, p.id) > Barang.stokJual(p) && !c.izinMinus[p.id]) { c.izinMinus[p.id] = true; Toast.info(p.nama + ': jumlahnya melebihi stok sistem. Periksa barangnya dulu.'); }
        return jadi();
      case 'harga':
        if (v === 'lain' || v === 'hk') { gambarNanti(); if (v === 'lain') modalBaris(c.baris.indexOf(b), true); return; }
        if (b.custom || !p) { b.harga = Math.max(0, Math.round(n)); return jadi(); }
        delete b.hk; delete b.sub; delete b.hargaNormal; b.lv = n; if (n === CC.noHarga(Katalog.hargaDaftar(), c.tipe)) delete b.lv; return jadi();
      case 'drp': case 'dpc':
        if (!Sesi.bisa('diskon')) return;
        var pc = t.dataset.sel === 'dpc'; if (n < 0 || (pc && n > 100) || (!pc && n > hb.sub)) { Toast.galat(pc ? 'Diskon paling banyak 100%.' : 'Diskon melebihi harga barang (' + Fmt.rp(hb.sub) + ').'); t.value = t.defaultValue; gambarNanti(); return; }
        b.diskon = n > 0 ? { id: 'manual', nama: 'Diskon manual', jenis: pc ? 'persen' : 'nominal', nilai: pc ? n : Math.round(n) } : null; return jadi();
    }
  }
  function tombolSel(e) {                                                   // Enter = selesai, kembali ke kolom cari · Esc = batal · Tab = kolom berikutnya
    var t = e.target; if (!t.dataset || !t.dataset.sel) return;
    if (e.key === 'Enter') { e.preventDefault(); if (t.tagName === 'INPUT') t.blur(); var cr = K.root && $('#ksCari', K.root); if (cr && cr.offsetParent && !Modal.tumpuk.length) cr.focus(); }
    else if (e.key === 'Escape' && t.tagName === 'INPUT') { e.stopPropagation(); t.value = t.defaultValue; t.blur(); }
  }
  function pasangPanel(el) { el.addEventListener('keydown', tombolSel); el.addEventListener('focusout', function (e) { var t = e.target; if (!K.menggambar && t.dataset && t.dataset.sel && t.tagName === 'INPUT' && t.value !== t.defaultValue) isiSel(t); }); el.addEventListener('wheel', function (e) { if (e.target === document.activeElement && e.target.type === 'number') e.target.blur(); }, { passive: true }); el.addEventListener('focusin', function (e) { if (!K.menggambar && e.target.dataset && e.target.dataset.sel && e.target.tagName === 'INPUT') { K.selBaru = e.target; try { e.target.select(); } catch (er) { } } }); el.addEventListener('click', function (e) { if (K.selBaru && e.target === K.selBaru) try { e.target.select(); } catch (er) { } K.selBaru = null; }); }
  function gambarTagihan() {
    tunda = false;
    var el = K.panelEl; if (!el || !K.data) return;
    var c = K.cart, h = K.hitung(c), sh = K.shift(), nTg = K.daftarTagihan().length, kosong = !c.baris.length, dis = kosong ? ' disabled' : '';
    var perlu = c.baris.map(perluResep), adaResep = perlu.some(Boolean), resepKurang = Object.keys(CC.cekResep(perlu, c.resep, c.baris)).length > 0;
    var info = '';
    if (adaResep || c.tipe === 'Resep Dokter') {
      info = c.resep && c.resep.pasien && !resepKurang
        ? '<button class="ks-info ok" data-k="resep">' + ik('stethoscope', 's') + '<span>Resep: <b>' + esc(c.resep.pasien) + '</b> · ' + esc(c.resep.dokter || '-') + '</span>' + ik('pencil', 's') + '</button>'
        : '<button class="ks-info" data-k="resep">' + ik('info', 's') + '<span>' + (adaResep ? 'Produk bertanda <b>Wajib Resep</b> memerlukan data pasien sebelum bayar.' : 'Isi data resep & aturan pakai.') + '</span><b class="tautan">Isi data</b></button>';
    }
    var D4 = Katalog.hargaDaftar(), bolehD = Sesi.bisa('diskon'), lalu = {};
    var sel = function (nama, i, isi, kelas, label) { return '<div class="kt-s kt-' + nama + (kelas ? ' ' + kelas : '') + '"><span class="kt-l">' + label + '</span>' + isi + '</div>'; };
    var baris = c.baris.map(function (b, i) {
      var hb = h.baris[i], p = b.pid ? Katalog.produk(b.pid) : null, lebih = p && qtyDasar(c, p.id) > Barang.stokJual(p), s = p && p.satuan.filter(function (x) { return x[0] === b.satuan; })[0], bt = p ? K.batchBaris(p, lalu[p.id] || 0, b.qty * b.isi) : [];
      if (p) lalu[p.id] = (lalu[p.id] || 0) + b.qty * b.isi;
      var ket = (b.hk ? '<span class="ks-hk">Harga bill ini</span>' : b.ketHarga && (b.no > 1 || b.hargaUmum > b.harga) ? '<span class="ks-grosir">' + esc(b.ketHarga) + '</span>' : '') +
        (b.diskon && b.diskon.id !== 'manual' ? '<span class="ks-dsk">' + ik('tag', 's') + esc(b.diskon.nama) + '</span>' : '') +
        (b.aturan ? '<span>' + ik('notebook-pen', 's') + esc(b.aturan) + '</span>' : b.resep ? '<span class="ks-warn">' + ik('notebook-pen', 's') + 'Aturan pakai belum diisi</span>' : '') +
        (lebih ? '<span class="ks-warn">' + ik('triangle-alert', 's') + 'Melebihi stok sistem</span>' : '') + (b.catatan ? '<span>' + esc(b.catatan) + '</span>' : '');
      var hargaSel;
      if (b.custom || !s) hargaSel = '<input class="kt-in angka" data-sel="harga" type="number" min="0" inputmode="numeric" value="' + b.harga + '" aria-label="Harga ' + esc(b.nama) + '"' + (c.splitDari ? ' disabled' : '') + '>';
      else {
        var ops = D4.map(function (d) { var x = d.no === 1 ? K.hargaUntuk(c, s, b.qty, 1) : CC.hargaJual(s[2], [], s[5] || {}, 1, 'Umum', {}, d.no); return d.no > 1 && x.sumber !== 'tingkat' ? '' : '<option value="' + d.no + '"' + (!b.hk && (b.no || 1) === d.no ? ' selected' : '') + '>' + Fmt.rp(x.harga) + ' · ' + esc(d.nama) + '</option>'; }).join('');
        hargaSel = '<select class="kt-in" data-sel="harga" aria-label="Harga ' + esc(b.nama) + '"' + (c.splitDari ? ' disabled' : '') + '>' + (b.hk ? '<option value="hk" selected>' + Fmt.rp(b.harga) + ' · bill ini</option>' : '') + ops + (K.bolehHk() ? '<option value="lain">Ketik harga lain…</option>' : '') + '</select>';
      }
      var pc = hb.sub > 0 && hb.dsk ? Math.round(hb.dsk / hb.sub * 10000) / 100 : 0, dP = b.diskon && b.diskon.jenis === 'persen' ? b.diskon.nilai : pc;
      return '<div class="kt-b" data-i="' + i + '" data-bk="' + esc(b.k) + '"><span class="kt-no">' + (i + 1) + '</span>' +
        '<button class="ks-l-info kt-nama" data-k="edit" title="Ubah detail baris ini"><b>' + esc(b.nama) + '</b><small>' + (p ? esc(p.kode) + (p.rak ? ' · Rak ' + esc(p.rak) : '') : 'Item manual') + '</small>' + (ket ? '<small class="kt-ket">' + ket + '</small>' : '') + '</button>' +
        sel('batch', i, bt.length ? '<button class="kt-bt ' + Barang.levelED(bt[0].ed).kelas + '" data-k="edit" title="' + esc(bt.map(function (x) { return x.no + ' · ED ' + (x.ed ? Fmt.tgl(x.ed) : 'tanpa') + ' · ' + x.q + ' ' + p.dasar; }).join('\n')) + '"><b>' + esc(bt[0].no) + (bt.length > 1 ? ' <i>+' + (bt.length - 1) + '</i>' : '') + '</b><small>' + (bt[0].ed ? 'ED ' + Fmt.tgl(bt[0].ed) : 'Tanpa ED') + '</small></button>' : '<span class="redup">—</span>', '', 'No. batch') +
        sel('qty', i, '<div class="ks-l-qty"><button data-k="kurang" tabindex="-1" aria-label="Kurangi">' + ik('minus', 's') + '</button><input class="kt-in" data-sel="qty" type="number" min="1" inputmode="numeric" value="' + b.qty + '" aria-label="Jumlah ' + esc(b.nama) + '"><button data-k="tambah" tabindex="-1" aria-label="Tambah">' + ik('plus', 's') + '</button></div>', '', 'Qty') +
        sel('sat', i, p && !c.splitDari ? '<select class="kt-in" data-sel="satuan" aria-label="Satuan ' + esc(b.nama) + '">' + p.satuan.map(function (x) { return '<option' + (x[0] === b.satuan ? ' selected' : '') + (x[2] > 0 ? '' : ' disabled') + '>' + esc(x[0]) + '</option>'; }).join('') + '</select>' : '<span class="kt-teks">' + esc(b.satuan) + '</span>', '', 'Satuan') +
        sel('harga', i, hargaSel, '', '@Harga') +
        sel('drp', i, bolehD ? '<input class="kt-in angka" data-sel="drp" type="number" min="0" inputmode="numeric" placeholder="0" value="' + (hb.dsk || '') + '" aria-label="Diskon rupiah ' + esc(b.nama) + '">' : '<button class="kt-teks" data-k="edit">' + (hb.dsk ? Fmt.angka(hb.dsk) : '—') + '</button>', '', 'Disc (Rp)') +
        sel('dpc', i, bolehD ? '<input class="kt-in angka" data-sel="dpc" type="number" min="0" max="100" step="any" inputmode="decimal" placeholder="0" value="' + (dP || '') + '" aria-label="Diskon persen ' + esc(b.nama) + '">' : '<button class="kt-teks" data-k="edit">' + (dP ? Fmt.angka(dP, dP % 1 ? 2 : 0) + '%' : '—') + '</button>', '', 'Disc (%)') +
        sel('sub', i, '<b class="ks-l-sub">' + Fmt.rp(hb.net) + (hb.dsk || b.hk ? '<s>' + Fmt.rp(b.hk ? b.hargaNormal * b.qty : hb.sub) + '</s>' : '') + '</b>', '', 'Subtotal') +
        '<button class="kt-x" data-k="buang" tabindex="-1" title="Hapus baris" aria-label="Hapus ' + esc(b.nama) + '">' + ik('x', 's') + '</button></div>';
    }).join('');
    var r = '';
    if (h.diskon) r += '<div class="ks-r">' + (c.diskon && h.diskonTrx ? '<span>' + esc(c.diskon.nama) + ' <button class="ks-x" data-k="hapusDiskon" title="Lepas diskon">' + ik('x', 's') + '</button></span>' : '<span>Diskon</span>') + '<span>(' + Fmt.rp(h.diskon) + ')</span></div>';
    if (c.diskon && h.diskonTidakBerlaku) r += '<div class="ks-r redup"><span>' + esc(c.diskon.nama) + ' (belum memenuhi minimum)</span><button class="ks-x" data-k="hapusDiskon">' + ik('x', 's') + '</button></div>';
    r += '<div class="ks-r"><span>Sub-Total</span><span>' + Fmt.rp(h.dpp) + '</span></div>';
    h.pajak.forEach(function (x) { if (x.n) r += '<div class="ks-r abu"><span>' + esc(x.nama) + (x.jenis === 'persen' ? ' ' + x.nilai + '%' : '') + '</span><span>' + Fmt.rp(x.n) + '</span></div>'; });
    h.biaya.forEach(function (x) { r += '<div class="ks-r abu"><span>' + esc(x.nama) + '</span><span>' + Fmt.rp(x.n) + '</span></div>'; });
    if (h.bulat) r += '<div class="ks-r abu"><span>Pembulatan</span><span>' + (h.bulat < 0 ? '−' : '') + Fmt.rp(Math.abs(h.bulat)) + '</span></div>';
    var adaBiaya = K.data.penyesuaian.biaya.some(function (b) { return b.berlaku === 'manual' || b.bisa_ubah; });
    var TP = { 'Umum': 'Umum', 'Resep Dokter': 'Resep', 'Grosir': 'Grosir', 'Pesanan Online': 'Online' }, ingat = K.ingatSel(el);
    K.menggambar = true;
    el.innerHTML = '<div class="kt-atas">' + shiftBar(sh) +
      '<div class="ks-t-atas"><button class="btn ikon ks-bill" data-k="bill" title="Daftar Bill" aria-label="Daftar Bill">' + ik('receipt-text') + (nTg ? '<span class="lencana">' + nTg + '</span>' : '') + '</button>' +
      '<button class="btn ks-pel" data-k="pel">' + ik(c.pelanggan ? 'user' : 'user-plus', 's') + '<span>' + esc(c.pelanggan ? c.pelanggan.nama : '+ Tambah Pelanggan') + '</span>' + ik('chevron-down', 's') + '</button></div>' +
      '<div class="segmen ks-tipe" role="group" aria-label="Jenis penjualan">' + CC.TIPE_JUAL.map(function (t) { var d = D4.filter(function (x) { return x.tipe === t; })[0]; return '<button data-k="tipe" data-v="' + t + '" class="' + (t === c.tipe ? 'aktif' : '') + '" title="' + (d ? 'Memakai Harga ' + d.no + ' (' + esc(d.nama) + ')' : 'Memakai Harga 1') + '">' + (TP[t] || t) + '</button>'; }).join('') + '</div></div>' +
      (c.tagihan ? '<div class="ks-info tg">' + ik('receipt-text', 's') + '<span>Bill tersimpan: <b>' + esc(c.tagihan.nama) + '</b></span></div>' : '') + info +
      '<div class="ks-items">' + (baris ? '<div class="kt-kepala"><span>No</span><span>Nama barang</span><span>No. batch</span><span>Qty</span><span>Satuan</span><span>@Harga</span><span>Disc (Rp)</span><span>Disc (%)</span><span>Subtotal</span><span></span></div>' + baris : '<div class="ks-kosong">' + ik('shopping-cart') + '<b>Keranjang kosong</b><span>Ketuk produk, scan barcode, atau pakai Custom.</span></div>') + '</div>' +
      '<div class="kt-bawah"><div class="ks-rincian">' + (kosong ? '' : r) + (kosong ? '' : '<div class="kt-tambah"><button class="ks-tautan" data-k="diskon">' + ik('tag', 's') + (c.diskon ? 'Ubah diskon total' : 'Diskon total') + '</button>' + (adaBiaya ? '<button class="ks-tautan" data-k="biaya">' + ik('plus', 's') + 'Biaya tambahan</button>' : '') + '</div>') + '</div>' +
      '<div class="ks-aksi"><div class="kt-total"><span>Total' + (h.item ? ' · ' + Fmt.angka(h.item) + ' item' : '') + '</span><b>' + Fmt.rp(h.total) + '</b></div>' +
      '<div class="ks-dua"><button class="btn ks-hapus" data-k="hapus" title="Hapus Penjualan"' + dis + '>' + ik('trash-2', 's') + 'Hapus</button><button class="btn" data-k="simpan"' + dis + '>' + ik('save', 's') + 'Simpan Bill</button><button class="btn" data-k="cetakTagihan"' + dis + '>' + ik('printer', 's') + 'Cetak Bill</button></div>' +
      '<div class="ks-bayar"><button class="btn ks-split" data-k="split"' + (h.item > 1 ? '' : ' disabled') + '>' + ik('split', 's') + '<span>Split Bill</span></button>' +
      '<button class="btn utama ks-btn-bayar" data-k="bayar"' + dis + '>Bayar ' + Fmt.rp(h.total) + '</button></div></div></div>';
    K.menggambar = false; K.kembaliSel(el, ingat);
    var lc = K.root && $('#ksLencana', K.root); if (lc) lc.hidden = !(nTg || Antrean.menunggu());
  }
  function gambarBarHp() {
    var el = K.root && K.root.parentNode && $('#ksBarHp', K.root.parentNode); if (!el || !K.data) return;
    var h = K.hitung(K.cart);
    el.innerHTML = K.cart.baris.length ? '<button data-k="sheet"><span>' + ik('shopping-cart', 's') + '<b>' + Fmt.angka(h.item) + ' Item</b> · ' + Fmt.rp(h.total) + '</span><span class="btn utama kecil">Lihat Bill / Bayar</span></button>'
      : '<button data-k="sheet" class="kosong"><span>' + ik('shopping-cart', 's') + 'Keranjang kosong</span><span class="redup kecil">' + (K.shift() ? 'Shift aktif' : 'Belum buka shift') + '</span></button>';
  }
  function bukaSheet() {
    K.sheetM = Modal.buka({
      judul: 'Bill', laci: true, isi: '<div class="ks-tagihan sheet" id="ksPanelHp"></div>',
      saatBuka: function (lp) { K.panelEl = lp.querySelector('#ksPanelHp'); pasangPanel(K.panelEl); K.panelEl.addEventListener('click', aksi); K.panelEl.addEventListener('change', aksi); gambarTagihan(); },
      saatTutup: function () { K.sheetM = null; K.panelEl = K.root && $('#ksPanel', K.root); gambarTagihan(); }
    });
  }

  /* ---------- Satu penangan klik untuk seluruh layar kasir ---------- */
  function aksi(e) {
    if (e.type === 'change') { if (!K.menggambar && e.target.dataset && e.target.dataset.sel) isiSel(e.target); return; }
    if (e.target.dataset && e.target.dataset.sel) return;
    var t = e.target.closest('[data-k],[data-pid],[data-kat],[data-dk],[data-az]'); if (!t) return;
    var c = K.cart, i = t.closest('[data-i]') ? +t.closest('[data-i]').dataset.i : -1;
    if (t.dataset.pid) { var p = Katalog.produk(t.dataset.pid); if (p) K.tambah(p); return; }
    if (t.dataset.kat !== undefined) { K.kat = K.kat === t.dataset.kat && t.dataset.kat ? '' : t.dataset.kat; K.n = 60; gambarKat(); gambarGrid(); return; }
    if (t.dataset.dk) { pakaiDiskon(t.dataset.dk); return; }
    if (t.dataset.az) { var hz = $('#ksH-' + t.dataset.az, K.root); if (hz) hz.scrollIntoView({ block: 'start' }); return; }
    switch (t.dataset.k) {
      case 'tipe': if (c.tipe !== t.dataset.v) { c.tipe = t.dataset.v; c.baris.forEach(function (b) { delete b.lv; }); ubah(); } break;       // semua baris ikut harga jenis penjualan yang baru
      case 'buang': if (c.baris[i]) { c.baris.splice(i, 1); ubah(); } break;
      case 'diskon': modalDiskonTotal(); break;
      case 'kurang': if (c.baris[i]) { c.baris[i].qty--; if (c.baris[i].qty <= 0) c.baris.splice(i, 1); ubah(); } break;
      case 'tambah': if (c.baris[i]) { var pp = c.baris[i].pid && Katalog.produk(c.baris[i].pid); if (pp && !c.izinMinus[pp.id] && qtyDasar(c, pp.id) + c.baris[i].isi > Barang.stokJual(pp)) { K.tambah(pp, pp.satuan.map(function (s) { return s[0]; }).indexOf(c.baris[i].satuan)); } else { c.baris[i].qty++; ubah(); } } break;
      case 'edit': modalBaris(i); break;
      case 'hapusDiskon': c.diskon = null; ubah(); break;
      case 'hapus': Modal.konfirmasi({ judul: 'Hapus Penjualan?', pesan: 'Yakin ingin menghapus semua item pada bill ini? Tindakan ini tidak dapat dibatalkan.', ya: 'Ya, Hapus', bahaya: true }).then(function (ya) { if (ya) { K.cart = cartKosong(); ubah(); } }); break;
      case 'simpan': modalSimpanTagihan(); break;
      case 'cetakTagihan': cetakTagihan(); break;
      case 'bill': modalDaftarTagihan(); break;
      case 'pel': modalPelanggan(); break;
      case 'resep': modalResep(K.cart); break;
      case 'biaya': modalBiaya(); break;
      case 'split': modalSplit(); break;
      case 'bayar': mulaiBayar(K.cart, {}); break;
      case 'bukaShift': modalBukaShift(); break;
      case 'menu': menuKasir(t); break;
      case 'fav': K.kat = K.kat === '_fav' ? '' : '_fav'; K.mode = 'grid'; gambarKat(); gambarGrid(); break;
      case 'library': K.mode = K.mode === 'list' ? 'grid' : 'list'; gambarGrid(); Toast.info(K.mode === 'list' ? 'Tampilan daftar A–Z' : 'Tampilan grid'); break;
      case 'custom': modalCustom(); break;
      case 'kamera': scanKamera(); break;
      case 'lagi': if (lanjutan.kini) lanjutan.kini(); break;
      case 'sheet': bukaSheet(); break;
    }
  }
  function menuKasir(tombol) {
    var sh = K.shift(), bolehKas = isOwner() || K.data.bayar.kasKasir;
    Tarik.buka(tombol, (sh ? (bolehKas ? '<button data-m="kas">' + ik('wallet', 's') + 'Kas masuk / keluar laci</button>' : '') + '<button data-m="tutup">' + ik('lock', 's') + 'Ringkasan & tutup shift</button>' : '<button data-m="buka">' + ik('banknote', 's') + 'Buka shift</button>') +
      (isOwner() && navigator.onLine !== false ? (K.data.shiftLain || []).map(function (x) { return '<button data-tl="' + esc(x.id) + '">' + ik('lock', 's') + 'Tutup shift ' + esc(x.kasir) + '</button>'; }).join('') : '') +
      '<a href="#/riwayat">' + ik('rotate-ccw', 's') + 'Riwayat, retur & void</a><button data-m="struk">' + ik('history', 's') + 'Struk terakhir di perangkat</button><button data-m="tagihan">' + ik('receipt-text', 's') + 'Daftar Bill</button>' +
      '<button data-m="printer">' + ik('printer', 's') + 'Printer perangkat ini</button><button data-m="sinkron">' + ik('refresh-cw', 's') + 'Status sinkron' + (Antrean.menunggu() ? ' (' + Antrean.menunggu() + ')' : '') + '</button>', true);
    Tarik.aktif.addEventListener('click', function (e) {
      var tl = e.target.closest('[data-tl]'); if (tl) { Tarik.tutup(); modalTutupShift(tl.dataset.tl); return; }
      var m = e.target.closest('[data-m]'); if (!m) return; Tarik.tutup();   // tautan <a> ditangani router
      ({ kas: modalKas, tutup: function () { modalTutupShift(); }, buka: function () { modalBukaShift(); }, struk: modalStrukTerakhir, tagihan: modalDaftarTagihan, printer: modalPrinter, sinkron: Shell.sinkron })[m.dataset.m]();
    });
  }

  /* ---------- Edit baris ---------- */
  function modalBaris(i, bukaHarga) {
    var c = K.cart, b = c.baris[i]; if (!b) return;
    var p = b.pid ? Katalog.produk(b.pid) : null, v = salin(b);
    var dItem = K.data.penyesuaian.diskon.filter(function (d) { return d.berlaku === 'item' && (!d.kategori_id || d.kategori_id === b.kat); });
    var butuhAturan = b.resep || c.tipe === 'Resep Dokter';
    Modal.buka({
      judul: b.nama, laci: true,
      isi: (p ? '<div class="medan"><label>Satuan</label><div class="pilih-sat">' + p.satuan.map(function (s, j) { return '<button type="button" class="chip-pilih' + (s[0] === b.satuan ? ' aktif' : '') + '" data-s="' + j + '">' + esc(s[0]) + ' · ' + Fmt.rp(s[2]) + '</button>'; }).join('') + '</div><div class="bantu">Stok siap jual: ' + esc(Barang.rincian(p, Barang.stokJual(p))) + '</div></div>' : '') +
        '<div class="medan"><label>Jumlah</label><div class="stepper besar"><button type="button" data-q="-1">' + ik('minus') + '</button><input class="input angka" id="mbQty" type="number" min="1" inputmode="numeric" value="' + b.qty + '"><button type="button" data-q="1">' + ik('plus') + '</button></div></div>' +
        (b.custom ? '<div class="baris-2"><div class="medan"><label>Nama item</label><input class="input" id="mbNama" value="' + esc(b.nama) + '" maxlength="60"></div><div class="medan"><label>Harga</label><input class="input angka" id="mbHarga" type="number" min="0" value="' + b.harga + '"></div></div>' : '') +
        (p && K.bolehHk() ? '<details class="hk-kotak"' + (b.hk || bukaHarga ? ' open' : '') + '><summary>' + ik('pencil', 's') + 'Ubah harga di bill ini<small id="hkRingkas"></small></summary>' +
          '<div class="segmen" style="margin-bottom:10px"><button type="button" data-hkj="sub">Subtotal</button><button type="button" data-hkj="harga">Harga satuan</button></div>' +
          '<input class="input angka" id="hkNilai" type="number" min="0" inputmode="numeric" aria-label="Harga khusus di bill ini"><div class="chip-baris kecil" id="hkChip" style="margin:8px 0 0"></div>' +
          '<div class="hk-hasil" id="hkHasil"></div><div class="bantu">Untuk pembulatan atau saat tidak ada kembalian. Hanya berlaku di bill ini; harga produk di stok <b>tidak berubah</b>.</div></details>' : '') +
        (dItem.length || Sesi.bisa('diskon') ? '<div class="medan"><label>Diskon item</label><select class="input" id="mbDisk"><option value="">Tanpa diskon</option>' + dItem.map(function (d) { return '<option value="' + esc(d.id) + '"' + (b.diskon && b.diskon.id === d.id ? ' selected' : '') + '>' + esc(d.nama) + ' (' + (d.jenis === 'persen' ? d.nilai + '%' : Fmt.rp(d.nilai)) + ')</option>'; }).join('') +
          (Sesi.bisa('diskon') ? '<option value="manual"' + (b.diskon && b.diskon.id === 'manual' ? ' selected' : '') + '>Diskon manual (Owner)…</option>' : '') + '</select>' +
          (Sesi.bisa('diskon') ? '<div class="baris-2" id="mbManual" style="margin-top:8px' + (b.diskon && b.diskon.id === 'manual' ? '' : ';display:none') + '"><select class="input" id="mbMJenis"><option value="persen">Persen (%)</option><option value="nominal"' + (b.diskon && b.diskon.jenis === 'nominal' ? ' selected' : '') + '>Nominal (Rp)</option></select><input class="input angka" id="mbMNilai" type="number" min="0" value="' + (b.diskon && b.diskon.id === 'manual' ? b.diskon.nilai : '') + '" placeholder="Nilai"></div>' : '') + '</div>' : '') +
        (butuhAturan ? '<div class="medan"><label>Aturan pakai' + (b.resep ? ' *' : '') + '</label><input class="input" id="mbAturan" value="' + esc(b.aturan) + '" maxlength="120" placeholder="mis. 3 x sehari 1 tablet sesudah makan">' + chipAturan() + '</div>' : '') +
        '<div class="medan"><label>Catatan</label><input class="input" id="mbCat" value="' + esc(b.catatan) + '" maxlength="100" placeholder="opsional"></div>',
      kaki: '<button class="btn hantu bahaya-teks" id="mbHapus" style="margin-right:auto">' + ik('trash-2', 's') + 'Hapus</button><button class="btn" data-tutup>Batal</button><button class="btn utama" id="mbOk">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        var q = lp.querySelector('#mbQty'), hkEl = lp.querySelector('.hk-kotak'), hkI = lp.querySelector('#hkNilai'), hkJ = b.hk && b.hk.sub == null ? 'harga' : 'sub', hkUbah = !!b.hk;
        var jml = function () { return Math.max(1, Math.round(+q.value || 1)); };
        var normal = function () {
          if (c.splitDari) return v.hargaNormal != null ? v.hargaNormal : v.harga;
          var s = p.satuan.filter(function (x) { return x[0] === v.satuan; })[0]; return s ? K.hargaUntuk(c, s, jml(), v.lv).harga : v.harga;
        };
        var hkHitung = function () { var n = normal(), k = jml(), x = Math.max(0, Math.round(+hkI.value || 0)), sub = hkJ === 'sub' ? x : x * k; return { normal: n * k, sub: sub, x: x, qty: k, isi: hkUbah && hkI.value.trim() !== '' && sub !== n * k, sah: K.hkSah(sub, n * k) }; };
        var hkSegar = function (tulis) {
          if (!hkEl) return;
          var n = normal(), k = jml(); if (!hkUbah || tulis) hkI.value = hkUbah && tulis !== 'normal' ? tulis : hkJ === 'sub' ? n * k : n;
          $$('[data-hkj]', lp).forEach(function (z) { z.classList.toggle('aktif', z.dataset.hkj === hkJ); });
          var h = hkHitung(), ada = {}; ada[h.normal] = 1;
          lp.querySelector('#hkChip').innerHTML = [[Math.floor, 500], [Math.floor, 1000], [Math.ceil, 500], [Math.ceil, 1000]].map(function (r) { return r[0](h.normal / r[1]) * r[1]; }).filter(function (x) { if (ada[x] || x <= 0 || !K.hkSah(x, h.normal)) return false; ada[x] = 1; return true; }).sort(function (a, z) { return a - z; })
            .map(function (x) { return '<button type="button" class="chip-pilih' + (h.isi && h.sub === x ? ' aktif' : '') + '" data-hkc="' + x + '">' + (x < h.normal ? 'Bulatkan turun ' : 'Bulatkan naik ') + Fmt.rp(x) + '</button>'; }).join('') + (h.isi ? '<button type="button" class="chip-pilih" data-hkc="normal">' + ik('rotate-ccw', 's') + 'Harga normal</button>' : '');
          lp.querySelector('#hkRingkas').textContent = h.isi ? Fmt.rp(h.sub) : 'normal ' + Fmt.rp(h.normal);
          var hs = lp.querySelector('#hkHasil'); hs.classList.toggle('bahaya-teks', h.isi && !h.sah);
          hs.innerHTML = !h.isi ? '<span>Subtotal normal</span><b>' + Fmt.rp(h.normal) + '</b>' : !h.sah ? '<span>' + (K.data.bayar.hargaMaks > 0 ? 'Melebihi batas: paling banyak ±' + K.data.bayar.hargaMaks + '% dari ' + Fmt.rp(h.normal) + '.' : 'Tidak diizinkan.') + ' Minta Owner bila perlu lebih.</span>'
            : '<span>Subtotal di bill <s>' + Fmt.rp(h.normal) + '</s></span><b>' + Fmt.rp(h.sub) + ' <small>(' + (h.sub < h.normal ? '−' : '+') + Fmt.rp(Math.abs(h.sub - h.normal)) + ')</small></b>';
        };
        if (hkEl) {
          hkSegar(b.hk ? String(b.hk.sub != null ? b.hk.sub : b.hk.harga) : 'normal');
          hkI.addEventListener('input', function () { hkUbah = true; hkSegar(); });
          hkEl.addEventListener('click', function (e) {
            var j = e.target.closest('[data-hkj]'), ch = e.target.closest('[data-hkc]');
            if (j) { var h0 = hkHitung(); hkJ = j.dataset.hkj; hkSegar(h0.isi ? String(hkJ === 'sub' ? h0.sub : Math.round(h0.sub / h0.qty)) : 'normal'); }
            if (ch) { if (ch.dataset.hkc === 'normal') { hkUbah = false; hkSegar('normal'); } else { hkJ = 'sub'; hkUbah = true; hkSegar(ch.dataset.hkc); } }
          });
          q.addEventListener('input', function () { hkSegar(); });
        }
        lp.addEventListener('click', function (e) {
          var s = e.target.closest('[data-s]'), dq = e.target.closest('[data-q]'), ch = e.target.closest('[data-aturan]');
          if (s) { var x = p.satuan[+s.dataset.s]; v.satuan = x[0]; v.isi = x[1]; v.harga = x[2]; delete v.lv; $$('[data-s]', lp).forEach(function (z) { z.classList.toggle('aktif', z === s); }); hkUbah = false; hkSegar('normal'); }
          if (dq) { q.value = Math.max(1, (+q.value || 1) + (+dq.dataset.q)); hkSegar(); }
          if (ch) lp.querySelector('#mbAturan').value = ch.dataset.aturan;
        });
        var ds = lp.querySelector('#mbDisk'); if (ds && lp.querySelector('#mbManual')) ds.onchange = function () { lp.querySelector('#mbManual').style.display = ds.value === 'manual' ? '' : 'none'; };
        lp.querySelector('#mbHapus').onclick = function () { c.baris.splice(i, 1); m.tutup(); ubah(); };
        lp.querySelector('#mbOk').onclick = function () {
          v.qty = Math.max(1, Math.round(+q.value || 1));
          if (hkEl) {
            var hx = hkHitung(); if (hx.isi && !hx.sah) { hkEl.open = true; hkI.focus(); Toast.galat('Harga khusus melebihi batas yang diizinkan Owner.'); return; }
            if (c.splitDari) v.harga = normal();
            if (hx.isi) v.hk = hkJ === 'sub' ? { sub: hx.sub, qty: hx.qty } : { harga: hx.x }; else delete v.hk;
            if (c.splitDari) K.pasangHk(v);
          }
          if (b.custom) { v.nama = lp.querySelector('#mbNama').value.trim() || 'Item manual'; v.harga = Math.max(0, Math.round(+lp.querySelector('#mbHarga').value || 0)); }
          if (ds) {
            if (ds.value === 'manual') { var nv = +lp.querySelector('#mbMNilai').value || 0, jn = lp.querySelector('#mbMJenis').value; v.diskon = nv > 0 ? { id: 'manual', nama: 'Diskon manual', jenis: jn, nilai: jn === 'persen' ? Math.min(100, nv) : nv } : null; }
            else { var d = dItem.filter(function (x) { return x.id === ds.value; })[0]; v.diskon = d ? { id: d.id, nama: d.nama, jenis: d.jenis, nilai: d.nilai } : null; }
          }
          if (lp.querySelector('#mbAturan')) v.aturan = lp.querySelector('#mbAturan').value.trim();
          v.catatan = lp.querySelector('#mbCat').value.trim();
          var dupe = c.baris.filter(function (x, j) { return j !== i && x.pid && x.pid === v.pid && x.satuan === v.satuan && !x.diskon && !v.diskon && !x.hk && !v.hk && (x.lv || 0) === (v.lv || 0); })[0];
          if (dupe) { dupe.qty += v.qty; c.baris.splice(i, 1); } else c.baris[i] = v;
          m.tutup(); ubah(v.k);
        };
      }
    });
  }
  var ATURAN = ['3 x sehari 1 tablet sesudah makan', '2 x sehari 1 tablet sesudah makan', '1 x sehari 1 tablet', '3 x sehari 1 sendok takar (5 ml)', '2 x sehari oleskan tipis', 'Diminum bila perlu (maks. 3 x sehari)'];
  function chipAturan() { return '<div class="chip-baris kecil" style="margin:6px 0 0">' + ATURAN.map(function (a) { return '<button type="button" class="chip-pilih" data-aturan="' + esc(a) + '">' + esc(a) + '</button>'; }).join('') + '</div>'; }

  /* ---------- Pelanggan ---------- */
  function modalPelanggan() {
    var c = K.cart, semua = K.daftarPelanggan();
    Modal.buka({
      judul: 'Pelanggan', laci: true,
      isi: '<div class="input-ikon" style="margin-bottom:10px">' + ik('search', 's') + '<input class="input" id="plCari" placeholder="Cari nama atau no. HP…" autocomplete="off"></div><div class="daftar" id="plDaftar"></div>' +
        '<details class="pl-baru" id="plBaru"><summary class="btn">' + ik('user-plus', 's') + 'Tambah pelanggan baru</summary><form id="fPl" style="margin-top:12px" autocomplete="off">' +
        '<div class="medan"><label>Nama *</label><input class="input" name="nama" maxlength="80" required></div><div class="medan"><label>No. HP / WA</label><input class="input" name="hp" type="tel" maxlength="20"></div>' +
        '<div class="medan"><label>Alamat</label><input class="input" name="alamat" maxlength="200"></div><button class="btn utama" type="submit">' + ik('check', 's') + 'Pakai pelanggan ini</button></form></details>',
      kaki: (c.pelanggan ? '<button class="btn hantu" id="plLepas" style="margin-right:auto">' + ik('user-x', 's') + 'Lepas pelanggan</button>' : '') + '<button class="btn" data-tutup>Tutup</button>',
      saatBuka: function (lp, m) {
        var cari = lp.querySelector('#plCari'), daftar = lp.querySelector('#plDaftar');
        var gambar = function () {
          var q = cari.value.trim().toLowerCase(), L = semua.filter(function (x) { return !q || x.nama.toLowerCase().indexOf(q) > -1 || String(x.hp).replace(/\D/g, '').indexOf(q.replace(/\D/g, '') || '~') > -1; }).slice(0, 30);
          daftar.innerHTML = L.length ? L.map(function (x) { return '<button class="daftar-i" data-pl="' + esc(x.id) + '">' + avatarHtml({ nama: x.nama }) + '<span class="tengah"><b class="kecil">' + esc(x.nama) + '</b><small>' + esc([x.hp, x.kat].filter(Boolean).join(' · ')) + '</small></span>' + (c.pelanggan && c.pelanggan.id === x.id ? ik('circle-check', 's') : '') + '</button>'; }).join('')
            : '<div class="kosong kecil">' + ik('users') + 'Tidak ada yang cocok. Tambahkan sebagai pelanggan baru.</div>';
        };
        gambar(); cari.addEventListener('input', debounce(gambar, 80));
        daftar.addEventListener('click', function (e) { var b = e.target.closest('[data-pl]'); if (!b) return; var x = semua.filter(function (y) { return y.id === b.dataset.pl; })[0]; c.pelanggan = { id: x.id, nama: x.nama, hp: x.hp, alamat: x.alamat, kat: x.kat || '', tempo: x.tempo };
          var gol = (CC.KAT_HARGA || []).indexOf(x.kat) > -1; m.tutup(); ubah(); if (gol && c.baris.length) Toast.info('Harga golongan ' + x.kat + ' dipakai bila lebih murah.'); });
        lp.querySelector('#fPl').addEventListener('submit', function (e) {
          e.preventDefault(); var v = Form.nilai(e.target); if (!v.nama.trim()) return;
          c.pelanggan = { id: 'c-' + acak(8), nama: v.nama.trim(), hp: v.hp.trim(), alamat: v.alamat.trim(), baru: true }; m.tutup(); ubah(); Toast.sukses('Pelanggan baru dipakai. Tersimpan saat transaksi dibayar.');
        });
        var lepas = lp.querySelector('#plLepas'); if (lepas) lepas.onclick = function () { c.pelanggan = null; m.tutup(); ubah(); };
        if (!semua.length) lp.querySelector('#plBaru').open = true;
      }
    });
  }

  /* ---------- Data resep (wajib untuk obat bertanda resep & golongan khusus) ---------- */
  function modalResep(c, lanjut) {
    var r = Object.assign({ tanggal: Fmt.hariIni() }, c.resep || {}), pel = c.pelanggan || {};
    r.pasien = r.pasien || pel.nama || ''; r.alamat = r.alamat || pel.alamat || ''; r.hp = r.hp || pel.hp || '';
    var perlu = c.baris.map(perluResep), khusus = c.baris.some(function (b) { return Barang.khusus(b.gol); });
    var medanR = function (n, l, t, o) { return '<div class="medan"><label>' + l + '</label><input class="input" name="' + n + '" value="' + esc(r[n] || '') + '"' + (t ? ' type="' + t + '"' : '') + (o || '') + '><div class="galat-medan"></div></div>'; };
    Modal.buka({
      judul: 'Data resep dokter', laci: true,
      isi: (khusus ? '<div class="panduan bahaya kecil" style="margin-bottom:12px">' + ik('triangle-alert', 's') + ' Ada obat golongan khusus (narkotika/psikotropika/OOT/prekursor). Data pasien wajib lengkap untuk laporan bulanan.</div>' : '') +
        '<form id="fResep" autocomplete="off">' + medanR('pasien', 'Nama pasien *', '', ' maxlength="80"') + medanR('alamat', 'Alamat pasien *', '', ' maxlength="200"') +
        '<div class="baris-2">' + medanR('hp', 'No. HP pasien *', 'tel', ' maxlength="20"') + medanR('dokter', 'Nama dokter *', '', ' maxlength="80" placeholder="dr. …"') + '</div>' +
        '<div class="baris-2">' + medanR('tanggal', 'Tanggal resep', 'date') + medanR('no_resep', 'No. resep (opsional)', '', ' maxlength="40"') + '</div>' +
        '<div class="mini redup tebal" style="margin:6px 0 8px">ATURAN PAKAI (ETIKET)</div>' +
        c.baris.map(function (b, i) { return perlu[i] || c.tipe === 'Resep Dokter' ? '<div class="medan"><label>' + esc(b.nama) + ' · ' + Fmt.angka(b.qty) + ' ' + esc(b.satuan) + (perlu[i] ? ' *' : '') + '</label><input class="input" data-aturan-i="' + i + '" value="' + esc(b.aturan) + '" maxlength="120" placeholder="mis. 3 x sehari 1 tablet sesudah makan"><div class="galat-medan" data-g="aturan_' + i + '"></div></div>' : ''; }).join('') +
        '<div class="chip-baris kecil" id="rsChip">' + ATURAN.map(function (a) { return '<button type="button" class="chip-pilih" data-aturan="' + esc(a) + '">' + esc(a) + '</button>'; }).join('') + '</div>' +
        '<p class="mini redup">Ketuk kolom aturan pakai lalu pilih kalimat cepat di atas.</p></form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="rsOk">' + ik('check', 's') + 'Simpan data resep</button>',
      saatBuka: function (lp, m) {
        var fokus = null;
        lp.addEventListener('focusin', function (e) { if (e.target.dataset.aturanI !== undefined) fokus = e.target; });
        lp.querySelector('#rsChip').addEventListener('click', function (e) { var ch = e.target.closest('[data-aturan]'); if (!ch) return; var t = fokus || lp.querySelector('[data-aturan-i]'); if (t) { t.value = ch.dataset.aturan; fokus = t; } });
        lp.querySelector('#rsOk').onclick = function () {
          var f = lp.querySelector('#fResep'), v = Form.nilai(f), baris = c.baris.map(function (b, i) { var x = lp.querySelector('[data-aturan-i="' + i + '"]'); return { aturan: x ? x.value.trim() : b.aturan }; });
          var g = CC.cekResep(perlu, v, baris);
          Form.galat(f, g);
          $$('[data-g]', lp).forEach(function (el) { el.textContent = g[el.dataset.g] || ''; });
          if (Object.keys(g).length) { Toast.galat('Lengkapi data resep yang wajib.'); return; }
          c.resep = { pasien: v.pasien.trim(), alamat: v.alamat.trim(), hp: v.hp.trim(), dokter: v.dokter.trim(), tanggal: v.tanggal, no_resep: v.no_resep.trim() };
          c.baris.forEach(function (b, i) { b.aturan = baris[i].aturan; });
          if (c.tipe === 'Umum') c.tipe = 'Resep Dokter';
          m.tutup(); if (c === K.cart) ubah(); if (lanjut) lanjut();
        };
      }
    });
  }

  /* ---------- Biaya tambahan ---------- */
  function modalBiaya() {
    var c = K.cart, B = K.data.penyesuaian.biaya;
    var label = { semua: 'otomatis semua transaksi', resep: 'otomatis untuk Resep Dokter', online: 'otomatis untuk Pesanan Online', manual: 'pilih manual' };
    Modal.buka({
      judul: 'Biaya tambahan', laci: true,
      isi: B.map(function (b) {
        var otomatis = b.berlaku !== 'manual', aktif = K.biayaBerlaku(c).some(function (x) { return x.id === b.id; });
        return '<div class="baris-atur"><div><b>' + esc(b.nama) + '</b><small>' + (b.jenis === 'persen' ? b.nilai + '%' : Fmt.rp(b.nilai)) + ' · ' + label[b.berlaku] + '</small></div>' +
          (b.bisa_ubah && aktif ? '<input class="input angka" style="width:120px" type="number" min="0" data-nom="' + esc(b.id) + '" value="' + (c.biayaNominal[b.id] != null ? c.biayaNominal[b.id] : b.nilai) + '">' : '') +
          (otomatis ? '<span class="chip' + (aktif ? ' sukses' : '') + '">' + (aktif ? 'Berlaku' : 'Tidak berlaku') + '</span>' : '<label class="saklar"><input type="checkbox" data-by="' + esc(b.id) + '"' + (aktif ? ' checked' : '') + '><span></span></label>') + '</div>';
      }).join('') || '<div class="kosong">' + ik('receipt') + 'Owner belum membuat biaya tambahan.</div>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="byOk">' + ik('check', 's') + 'Terapkan</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#byOk').onclick = function () {
          c.biayaManual = $$('[data-by]', lp).filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.by; });
          $$('[data-nom]', lp).forEach(function (x) { c.biayaNominal[x.dataset.nom] = Math.max(0, Math.round(+x.value || 0)); });
          m.tutup(); ubah();
        };
      }
    });
  }
  function modalDiskonTotal() {
    Modal.buka({ judul: 'Diskon', isi: '<div class="ks-dk-grid">' + tampilDiskon() + '</div>', kaki: (K.cart.diskon ? '<button class="btn hantu" id="dtLepas" style="margin-right:auto">Lepas diskon total</button>' : '') + '<button class="btn" data-tutup>Tutup</button>',
      saatBuka: function (lp, m) {
        lp.addEventListener('click', function (e) { var d = e.target.closest('[data-dk]'); if (!d) return; m.tutup(); if (d.dataset.dk === 'manual') setTimeout(modalDiskonManual, 240); else pakaiDiskon(d.dataset.dk); });
        var l = lp.querySelector('#dtLepas'); if (l) l.onclick = function () { K.cart.diskon = null; m.tutup(); ubah(); };
      } });
  }
  function modalDiskonManual() {
    var c = K.cart, d = c.diskon && c.diskon.id === 'manual' ? c.diskon : { jenis: 'persen', nilai: '' };
    Modal.buka({
      judul: 'Diskon total, ketik sendiri',
      isi: '<div class="baris-2"><div class="medan"><label>Jenis</label><select class="input" id="dmJ"><option value="persen">Persen (%)</option><option value="nominal"' + (d.jenis === 'nominal' ? ' selected' : '') + '>Nominal (Rp)</option></select></div>' +
        '<div class="medan"><label>Nilai</label><input class="input angka" id="dmN" type="number" min="0" value="' + esc(d.nilai) + '"></div></div><p class="mini redup">Berlaku untuk seluruh belanja dan tercatat atas nama Anda.</p>',
      kaki: (c.diskon && c.diskon.id === 'manual' ? '<button class="btn hantu" id="dmLepas" style="margin-right:auto">Lepas</button>' : '') + '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="dmOk">Pakai</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#dmOk').onclick = function () { var j = lp.querySelector('#dmJ').value, n = +lp.querySelector('#dmN').value || 0; if (n <= 0) { Toast.galat('Isi nilai diskon.'); return; } c.diskon = { id: 'manual', nama: 'Diskon manual', jenis: j, nilai: j === 'persen' ? Math.min(100, n) : n, min_belanja: 0 }; m.tutup(); ubah(); };
        var l = lp.querySelector('#dmLepas'); if (l) l.onclick = function () { c.diskon = null; m.tutup(); ubah(); };
      }
    });
  }

  /* ---------- Custom (input nominal manual) ---------- */
  function modalCustom() {
    var n = '';
    Modal.buka({
      judul: 'Custom · item manual',
      isi: '<div class="kalk-layar" id="kkLayar">Rp 0</div><div class="medan"><label>Nama item</label><input class="input" id="kkNama" value="Item manual" maxlength="60"></div>' +
        '<div class="kalk">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map(function (x) { return '<button type="button" data-kk="' + x + '">' + (x === '⌫' ? ik('chevron-left') : x) + '</button>'; }).join('') + '</div>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="kkOk" disabled>' + ik('plus', 's') + 'Tambah ke keranjang</button>',
      saatBuka: function (lp, m) {
        var layar = lp.querySelector('#kkLayar'), ok = lp.querySelector('#kkOk');
        var tampil = function () { layar.textContent = Fmt.rp(+n || 0); ok.disabled = !(+n > 0); };
        lp.querySelector('.kalk').addEventListener('click', function (e) { var b = e.target.closest('[data-kk]'); if (!b) return; var x = b.dataset.kk; n = x === '⌫' ? n.slice(0, -1) : (n + x).replace(/^0+/, '').slice(0, 10); tampil(); });
        lp.addEventListener('keydown', function (e) { if (e.target.id === 'kkNama') return; if (/^\d$/.test(e.key)) { n = (n + e.key).replace(/^0+/, '').slice(0, 10); tampil(); } else if (e.key === 'Backspace') { n = n.slice(0, -1); tampil(); } else if (e.key === 'Enter' && !ok.disabled) ok.click(); });
        ok.onclick = function () { K.cart.baris.push(rapikanBaris({ pid: '', nama: lp.querySelector('#kkNama').value.trim() || 'Item manual', satuan: 'pcs', isi: 1, qty: 1, harga: +n, custom: true })); m.tutup(); ubah(K.cart.baris[K.cart.baris.length - 1].k); };
      }
    });
  }

  /* ---------- Scan kamera (BarcodeDetector) ---------- */
  function scanKamera() {
    if (!window.BarcodeDetector || !navigator.mediaDevices) { Toast.info('Browser ini belum mendukung scan kamera. Pakai scanner USB atau ketik kodenya.'); return; }
    var aliran = null, jalan = true;
    Modal.buka({
      judul: 'Scan barcode', isi: '<video id="vdScan" playsinline muted style="width:100%;border-radius:14px;background:#000;aspect-ratio:4/3;object-fit:cover"></video><p class="mini redup" style="margin-top:8px">Arahkan barcode kemasan ke kamera.</p>',
      saatTutup: function () { jalan = false; if (aliran) aliran.getTracks().forEach(function (t) { t.stop(); }); },
      saatBuka: function (lp, m) {
        var v = lp.querySelector('#vdScan'), det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code'] });
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
          aliran = s; v.srcObject = s; v.play();
          (function loop() {
            if (!jalan) return;
            det.detect(v).then(function (h) { if (h.length) { var kode = h[0].rawValue; m.tutup(); if (!K.tambahKode(kode)) Toast.info('Kode ' + kode + ' tidak ada di katalog.'); } else setTimeout(loop, 250); }).catch(function () { setTimeout(loop, 400); });
          })();
        }).catch(function () { m.tutup(); Toast.galat('Izin kamera ditolak.'); });
      }
    });
  }

  /* ---------- Tagihan tersimpan ---------- */
  function modalSimpanTagihan() {
    var c = K.cart, saran = c.tagihan ? c.tagihan.nama : (c.pelanggan ? c.pelanggan.nama : 'Bill ' + Fmt.sekarang().slice(11));
    Modal.buka({
      judul: c.tagihan ? 'Perbarui bill' : 'Simpan bill',
      isi: '<div class="medan"><label>Nama bill</label><input class="input" id="tgNama" value="' + esc(saran) + '" maxlength="60" placeholder="mis. Bu Ani (ambil uang dulu)"></div><p class="mini redup">Bill bisa dibuka lagi dari perangkat kasir mana pun lewat tombol Daftar Bill.</p>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="tgOk">' + ik('save', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        var inp = lp.querySelector('#tgNama'); inp.select();
        lp.querySelector('#tgOk').onclick = function () { simpanTagihan(c, inp.value.trim() || saran); K.cart = cartKosong(); m.tutup(); ubah(); Toast.sukses('Bill disimpan.'); };
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') lp.querySelector('#tgOk').click(); });
      }
    });
  }
  function simpanTagihan(c, nama) {
    var id = c.tagihan ? c.tagihan.id : 'tg-' + acak(10), h = K.hitung(c);
    Antrean.tambah('tagihan.simpan', { id: id, nama: nama, tipe: c.tipe, pelanggan_nama: c.pelanggan ? c.pelanggan.nama : '', item: h.item, total: h.total, data: dataCart(c), waktu: Fmt.sekarang() }, 'Bill ' + nama);
    return id;
  }
  function bukaTagihan(t) {
    var d = t.data || {};
    K.cart = Object.assign(cartKosong(), d, { tagihan: { id: t.id, nama: t.nama }, izinMinus: {} });
    K.cart.biayaManual = K.cart.biayaManual || []; K.cart.biayaNominal = K.cart.biayaNominal || {}; K.cart.biayaPorsi = K.cart.biayaPorsi || {};
    K.cart.baris = (d.baris || []).map(rapikanBaris);
    ubah(); Toast.info('Bill "' + t.nama + '" dibuka.');
  }
  function modalDaftarTagihan() {
    var L = K.daftarTagihan(), isiDaftar = function () { return L.length ? '<div class="daftar">' + L.map(function (t) {
        return '<div class="daftar-i"><span class="kotak-ikon">' + ik('receipt-text', 's') + '</span><div class="tengah"><b class="kecil">' + esc(t.nama) + '</b><small>' + esc([t.tipe, t.pelanggan, Fmt.angka(t.item) + ' item', String(t.diubah).slice(11, 16), t.oleh].filter(Boolean).join(' · ')) + (t.lokal ? ' · belum tersinkron' : '') + '</small></div>' +
          '<b class="kecil" style="white-space:nowrap">' + Fmt.rp(t.total) + '</b><button class="btn kecil" data-buka="' + esc(t.id) + '">Buka</button><button class="btn kecil ikon hantu" data-hps="' + esc(t.id) + '" title="Hapus">' + ik('trash-2', 's') + '</button></div>';
      }).join('') + '</div>' : '<div class="kosong">' + ik('receipt-text') + '<b>Belum ada bill tersimpan</b><span class="redup kecil">Pakai "Simpan Bill" untuk pelanggan yang menunggu racikan atau mengambil uang dulu.</span></div>'; };
    Modal.buka({
      judul: 'Daftar Bill (' + L.length + ')', laci: true, isi: '<div id="tgIsi">' + isiDaftar() + '</div>',
      kaki: '<button class="btn" data-tutup>Tutup</button>', saatTutup: function () { K.segarDaftar = null; },
      saatBuka: function (lp, m) {
        K.segarDaftar = function () { L = K.daftarTagihan(); lp.querySelector('#tgIsi').innerHTML = isiDaftar(); };              // akun lain menyimpan/membayar bill: daftar ikut berubah
        lp.addEventListener('click', function (e) {
          var b = e.target.closest('[data-buka]'), h = e.target.closest('[data-hps]');
          if (b) {
            var t = L.filter(function (x) { return x.id === b.dataset.buka; })[0];
            if (K.cart.baris.length && (!K.cart.tagihan || K.cart.tagihan.id !== t.id)) {
              Modal.konfirmasi({ judul: 'Keranjang masih berisi', pesan: 'Keranjang saat ini akan disimpan sebagai bill dulu, lalu bill "' + t.nama + '" dibuka.', ya: 'Simpan & buka' }).then(function (ya) {
                if (!ya) return; simpanTagihan(K.cart, K.cart.tagihan ? K.cart.tagihan.nama : (K.cart.pelanggan ? K.cart.pelanggan.nama : 'Bill ' + Fmt.sekarang().slice(11))); m.tutup(); bukaTagihan(t);
              });
            } else { m.tutup(); bukaTagihan(t); }
          }
          if (h) {
            var x = L.filter(function (y) { return y.id === h.dataset.hps; })[0];
            Modal.konfirmasi({ judul: 'Hapus bill?', pesan: 'Bill "' + x.nama + '" (' + Fmt.rp(x.total) + ') akan dihapus dari daftar.', ya: 'Hapus', bahaya: true }).then(function (ya) {
              if (!ya) return; Antrean.tambah('tagihan.hapus', { id: x.id }, 'Hapus bill ' + x.nama);
              if (K.cart.tagihan && K.cart.tagihan.id === x.id) K.cart.tagihan = null;
              m.tutup(); ubah(); modalDaftarTagihan();
            });
          }
        });
      }
    });
  }
  function trxDariCart(c, h, no) {
    return { no: no, waktu: Fmt.sekarang(), kasir: Sesi.me.nama, tipe: c.tipe, pelanggan: c.pelanggan ? c.pelanggan.nama : (c.resep && c.resep.pasien) || '', h: h, diskonNama: c.diskon && c.diskon.nama,
      baris: c.baris.map(function (b, i) { return { nama: b.nama, satuan: b.satuan, qty: b.qty, harga: b.harga, sub: h.baris[i].sub, dsk: h.baris[i].dsk, diskonNama: b.diskon && b.diskon.nama, aturan: b.aturan }; }),
      resep: c.resep, catatan: c.catatan, hp: (c.pelanggan && c.pelanggan.hp) || (c.resep && c.resep.hp) || '' };
  }
  function cetakTagihan() { var c = K.cart, h = K.hitung(c); Struk.cetak(Struk.penjualan(trxDariCart(c, h, c.tagihan ? c.tagihan.nama : '-'), K.setelStruk(), { tagihan: true }), K.data.struk.kertas); }

  /* ---------- Split bill ---------- */
  function bagianHk(b, qty, sisa) {            // subtotal khusus dibagi sesuai jumlah; bagian sisa menerima selisih pembulatannya
    var x = Object.assign({}, b, { qty: qty }); if (!b.hk || b.hk.sub == null || !qty || qty === b.qty) return x;
    x.sub = sisa ? b.sub - Math.round(b.sub * (b.qty - qty) / b.qty) : Math.round(b.sub * qty / b.qty); x.hk = { sub: x.sub, qty: qty }; x.harga = Math.round(x.sub / qty); return x;
  }
  function bagi(c, pilih) {
    var part = salin(c), sisa = salin(c), hF = K.hitung(c);
    part.baris = c.baris.filter(function (b) { return pilih[b.k] > 0; }).map(function (b) { return bagianHk(b, pilih[b.k]); });
    sisa.baris = c.baris.map(function (b) { return bagianHk(b, b.qty - (pilih[b.k] || 0), true); }).filter(function (b) { return b.qty > 0; });
    var subPart = part.baris.reduce(function (s, b) { return s + (b.sub != null ? b.sub : Math.round(b.qty * b.harga)); }, 0), share = hF.subtotal ? subPart / hF.subtotal : 0;
    if (c.diskon && hF.diskonTrx) {
      if (c.diskon.jenis === 'nominal') { var nP = Math.round(hF.diskonTrx * share); part.diskon = Object.assign({}, c.diskon, { nilai: nP, min_belanja: 0 }); sisa.diskon = Object.assign({}, c.diskon, { nilai: hF.diskonTrx - nP, min_belanja: 0 }); }
      else { part.diskon = Object.assign({}, c.diskon, { min_belanja: 0 }); sisa.diskon = Object.assign({}, c.diskon, { min_belanja: 0 }); }
    }
    part.biayaPorsi = {}; sisa.biayaPorsi = {};
    hF.biaya.forEach(function (x) {
      if (x.jenis === 'persen' && c.biayaPorsi[x.id] == null && c.biayaNominal[x.id] == null) return;    // persen dari DPP sudah otomatis proporsional
      var n = Math.round(x.n * share); part.biayaPorsi[x.id] = n; sisa.biayaPorsi[x.id] = x.n - n;
    });
    part.tagihan = null; part.id = 'k-' + acak(8);
    sisa.splitDari = part.splitDari = c.splitDari || c.id;
    return { part: part, sisa: sisa };
  }
  function modalSplit() {
    var c = K.cart, pilih = {};
    Modal.buka({
      judul: 'Split Bill', lebar: true,
      isi: '<div class="split-jumlah"><span>Jumlah yang dipisah</span><b id="spTotal">Rp 0</b></div><div class="mini redup tebal" style="margin:16px 0 6px">ITEM YANG DIPISAH</div><div class="split-grup">' + esc(c.tipe) + '</div>' +
        c.baris.map(function (b) {
          var p = b.pid ? Katalog.produk(b.pid) : null;
          return '<div class="split-i" data-sk="' + esc(b.k) + '">' + (p ? Barang.foto(p, 'foto-mini') : '<span class="foto-mini foto-ikon">' + ik('calculator', 's') + '</span>') + '<span class="tengah"><b class="kecil">' + esc(b.nama) + ' (' + esc(b.satuan) + ')</b><small>' + Fmt.rp(b.harga) + ' · dari ' + Fmt.angka(b.qty) + '</small></span>' +
            '<div class="stepper"><button type="button" data-sq="-1">' + ik('minus', 's') + '</button><span data-sn>1</span><button type="button" data-sq="1">' + ik('plus', 's') + '</button></div><button type="button" class="split-cek" data-sc aria-label="Pilih">' + ik('check', 's') + '</button></div>';
        }).join('') + '<div id="spRinci"></div>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="spOk" disabled>' + ik('split', 's') + 'Split</button>',
      saatBuka: function (lp, m) {
        var segar = function () {
          var tot = 0, ada = false;
          $$('.split-i', lp).forEach(function (r) {
            var b = c.baris.filter(function (x) { return x.k === r.dataset.sk; })[0], on = pilih[b.k] > 0;
            r.classList.toggle('pilih', on); r.querySelector('[data-sn]').textContent = on ? pilih[b.k] : 1;
            $$('[data-sq]', r).forEach(function (x) { x.disabled = !on; });
            if (on) ada = true;
          });
          var hasil = ada ? bagi(c, pilih) : null, h = hasil ? K.hitung(hasil.part) : null;
          lp.querySelector('#spTotal').textContent = Fmt.rp(h ? h.total : 0);
          lp.querySelector('#spRinci').innerHTML = h ? (h.diskon ? '<div class="split-r"><b>Diskon</b><span>' + esc((c.diskon && c.diskon.nama) || 'Diskon item') + '</span><span>−' + Fmt.rp(h.diskon) + '</span></div>' : '') +
            (h.biaya.length || h.pajakTotal ? '<div class="split-r"><b>Biaya Tambahan & Pajak</b>' + h.pajak.concat(h.biaya).filter(function (x) { return x.n; }).map(function (x) { return '<span>' + esc(x.nama) + '</span><span>' + Fmt.rp(x.n) + '</span>'; }).join('') + '</div>' : '') : '';
          lp.querySelector('#spOk').disabled = !ada;
        };
        lp.addEventListener('click', function (e) {
          var r = e.target.closest('.split-i'); if (!r) return;
          var b = c.baris.filter(function (x) { return x.k === r.dataset.sk; })[0];
          if (e.target.closest('[data-sc]')) pilih[b.k] = pilih[b.k] > 0 ? 0 : 1;
          var q = e.target.closest('[data-sq]'); if (q && pilih[b.k] > 0) pilih[b.k] = Math.max(1, Math.min(b.qty, pilih[b.k] + (+q.dataset.sq)));
          segar();
        });
        lp.querySelector('#spOk').onclick = function () {
          var semua = c.baris.every(function (b) { return pilih[b.k] === b.qty; });
          m.tutup();
          if (semua) { mulaiBayar(c, {}); return; }
          var hasil = bagi(c, pilih); mulaiBayar(hasil.part, { split: true, sisa: hasil.sisa });
        };
        segar();
      }
    });
  }

  /* ---------- Bayar ---------- */
  function mulaiBayar(c, opsi) {
    if (!c.baris.length) return;
    if (!K.shift()) { modalBukaShift(function () { mulaiBayar(c, opsi); }); return; }
    var perlu = c.baris.map(perluResep);
    if (Object.keys(CC.cekResep(perlu, c.resep, c.baris)).length) { modalResep(c, function () { mulaiBayar(c, opsi); }); return; }
    modalBayar(c, opsi || {});
  }
  function saranUang(total) {
    var s = [total];
    [2000, 5000, 10000, 20000, 50000, 100000].forEach(function (k) { var v = Math.ceil(total / k) * k; if (v > total && s.indexOf(v) < 0) s.push(v); });
    [50000, 100000].forEach(function (v) { if (v > total && s.indexOf(v) < 0) s.push(v); });
    return s.sort(function (a, b) { return a - b; }).slice(0, 6);
  }
  function modalBayar(c, opsi) {
    var h = K.hitung(c), metode = K.data.bayar.metode.concat(Sesi.bisa('piutang') ? [CC.METODE_PIUTANG] : []), pilih = metode[0], IK = { tunai: 'banknote', qris: 'qr-code', transfer: 'landmark', kartu: 'credit-card', piutang: 'hand-coins' };
    Modal.buka({
      judul: opsi.split ? 'Bayar sebagian (Split Bill)' : 'Pembayaran', lebar: true,
      isi: '<div class="bayar-total"><small>Total bill</small><b>' + Fmt.rp(h.total) + '</b><span>' + Fmt.angka(h.item) + ' item' + (c.pelanggan ? ' · ' + esc(c.pelanggan.nama) : '') + ' · ' + esc(c.tipe) + '</span></div>' +
        '<div class="bayar-metode">' + metode.map(function (m) { return '<button type="button" data-met="' + m + '"' + (m === pilih ? ' class="aktif"' : '') + '>' + ik(IK[m]) + '<span>' + esc(CC.METODE_SEMUA[m]) + '</span></button>'; }).join('') + '</div>' +
        '<div id="byIsi"></div>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama besar" id="byOk">' + ik('check', 's') + 'Selesaikan · ' + Fmt.rp(h.total) + '</button>',
      saatBuka: function (lp, m) {
        var isi = lp.querySelector('#byIsi'), ok = lp.querySelector('#byOk'), bayar = h.total;
        var gambar = function () {
          $$('[data-met]', lp).forEach(function (b) { b.classList.toggle('aktif', b.dataset.met === pilih); });
          if (pilih === 'tunai') {
            isi.innerHTML = '<div class="medan"><label>Uang diterima</label><input class="input angka besar" id="byUang" type="number" inputmode="numeric" min="0" value="' + bayar + '"></div>' +
              '<div class="bayar-cepat">' + saranUang(h.total).map(function (v, i) { return '<button type="button" class="chip-pilih" data-uang="' + v + '">' + (i === 0 ? 'Uang pas' : Fmt.rp(v)) + '</button>'; }).join('') + '</div>' +
              '<div class="bayar-kembali" id="byKembali"></div>';
            var u = isi.querySelector('#byUang');
            var hitungK = function () { bayar = Math.round(+u.value || 0); var k = bayar - h.total, el = isi.querySelector('#byKembali'); el.className = 'bayar-kembali ' + (k < 0 ? 'kurang' : 'ok'); el.innerHTML = k < 0 ? '<span>Kurang</span><b>' + Fmt.rp(-k) + '</b>' : '<span>Kembalian</span><b>' + Fmt.rp(k) + '</b>'; ok.disabled = k < 0; };
            u.addEventListener('input', hitungK); u.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !ok.disabled) ok.click(); });
            isi.querySelector('.bayar-cepat').addEventListener('click', function (e) { var b = e.target.closest('[data-uang]'); if (b) { u.value = b.dataset.uang; hitungK(); } });
            hitungK(); setTimeout(function () { u.select(); }, 60);
          } else if (pilih === CC.METODE_PIUTANG) {         // v7: bon pelanggan, khusus Owner/Admin
            bayar = 0;
            var pl = c.pelanggan, kurang = !pl ? 'Pilih pelanggan dulu (tombol "+ Tambah Pelanggan" di atas keranjang). Piutang wajib atas nama pelanggan.' : pl.baru && !String(pl.hp || '').trim() ? 'Pelanggan baru wajib punya nomor HP agar piutang bisa ditagih.' : '';
            if (kurang) { isi.innerHTML = '<div class="peringatan waspada">' + ik('user-plus', 's') + '<div><b>Belum bisa dicatat sebagai piutang</b><small>' + esc(kurang) + '</small></div></div>'; ok.disabled = true; return; }
            var tempo = parseInt(pl.tempo, 10); if (!(tempo >= 0)) tempo = K.data.piutangTempo || 30;
            isi.innerHTML = '<div class="bayar-piutang">' + ik('hand-coins') + '<div><b>' + esc(pl.nama) + '</b><small>Total ' + Fmt.rp(h.total) + ' dicatat sebagai piutang (bon). Stok tetap berkurang; uang belum masuk laci.</small></div></div>' +
              '<div class="baris-2" style="margin-top:12px"><div class="medan"><label>Jatuh tempo</label><input class="input" id="byJt" type="date" min="' + Fmt.hariIni() + '" value="' + Fmt.tambahHari(Fmt.hariIni(), tempo) + '"><div class="bantu">Tempo ' + tempo + ' hari' + (pl.kat ? ' · ' + esc(pl.kat) : '') + '</div></div>' +
              '<div class="medan"><label>Catatan (opsional)</label><input class="input" id="byRef" maxlength="40" placeholder="mis. no. PO klinik"></div></div>' +
              '<p class="mini redup">Pembayaran dicatat nanti di menu <b>Pelanggan › Piutang</b>.</p>';
            ok.disabled = false;
          } else {
            bayar = h.total; ok.disabled = false;
            var b = K.data.bayar;
            isi.innerHTML = (pilih === 'qris' ? (b.qris ? '<div class="bayar-qris"><img src="' + esc(b.qris) + '" alt="QRIS apotek"></div>' : '<div class="panduan kecil">' + ik('info', 's') + ' Gambar QRIS belum diunggah Owner. Tunjukkan QRIS fisik di meja kasir.</div>') +
              '<p class="mini redup" style="text-align:center">Minta pelanggan memindai, lalu pastikan notifikasi dana <b>' + Fmt.rp(h.total) + '</b> sudah masuk.</p>' : '') +
              (pilih === 'transfer' ? '<div class="bayar-rek">' + ik('landmark') + '<span>' + esc(b.rekening || 'Rekening belum diatur Owner.') + '</span><button type="button" class="btn kecil" id="bySalin">' + ik('copy', 's') + 'Salin</button></div>' : '') +
              '<div class="medan" style="margin-top:12px"><label>' + (pilih === 'kartu' ? 'No. approval / 4 digit kartu (opsional)' : 'No. referensi (opsional)') + '</label><input class="input" id="byRef" maxlength="40"></div>';
            var sl = isi.querySelector('#bySalin'); if (sl) sl.onclick = function () { try { navigator.clipboard.writeText(b.rekening); Toast.sukses('Rekening disalin.'); } catch (e) { } };
          }
        };
        lp.querySelector('.bayar-metode').addEventListener('click', function (e) { var b = e.target.closest('[data-met]'); if (b) { pilih = b.dataset.met; gambar(); } });
        ok.onclick = function () {
          if (pilih === 'tunai' && bayar < h.total) return;
          var ref = lp.querySelector('#byRef') ? lp.querySelector('#byRef').value.trim() : '';
          var jt = lp.querySelector('#byJt') ? lp.querySelector('#byJt').value : '';
          var o = { metode: pilih, bayar: bayar, ref: ref, split: !!opsi.split, jatuh_tempo: jt };
          var jadi = function (trx) {
            m.tutup();
            if (opsi.split) {
              K.cart = opsi.sisa; K.cart.izinMinus = K.cart.izinMinus || {};
              if (K.cart.tagihan) simpanTagihan(K.cart, K.cart.tagihan.nama);
            } else K.cart = cartKosong();
            ubah(); modalSukses(trx, !!opsi.split);
          };
          if (!K.perluPastikan(c, o)) { jadi(K.selesaikan(c, o)); return; }
          var beku = function (on) { $$('button,input', lp).forEach(function (x) { if (x !== ok) x.disabled = on; }); };
          Form.sibuk(ok, true, 'Memastikan stok…'); beku(true);
          K.pastikan(c, o).then(function (trx) { if (trx) jadi(trx); else m.tutup(); }, function (er) { Form.sibuk(ok, false); beku(false); Toast.galat(er.message); });
        };
        gambar();
      }
    });
  }
  /* v1.8.0: dua akun bisa memproses barang atau bill yang sama pada saat bersamaan. Bila itu mungkin terjadi (stok tinggal sedikit
   * atau bill bersama) dan perangkat sedang online, server memastikan dulu di dalam kunci tulis: hanya satu yang lolos. Selain itu Bayar tetap seketika. */
  K.perluPastikan = function (c, o) {
    if (API.demo() || navigator.onLine === false || !Status.serverOk || !(Sesi.boot.server && Sesi.boot.server.bayarKetat)) return false;
    if (c.tagihan && !o.split) return true;
    var butuh = {}; c.baris.forEach(function (b) { if (b.pid && !(c.izinMinus || {})[b.pid]) butuh[b.pid] = (butuh[b.pid] || 0) + b.qty * b.isi; });
    return Object.keys(butuh).some(function (id) { var p = Katalog.produk(id); return p && Barang.stokJual(p) - butuh[id] < Math.max(3, butuh[id]) * (Sinyal.hidup ? 1 : 3); });
  };
  /* Hasil: struk bila berhasil · null bila dibatalkan/keranjang disesuaikan */
  K.pastikan = function (c, o) {
    var s = K.susun(c, o), izin = Object.keys(c.izinMinus || {}).filter(function (id) { return c.izinMinus[id]; });
    var batalNo = function () { try { var n = JSON.parse(localStorage.getItem('alamin_nomor') || '{}'); if (s.trx.no.slice(-3) === pad3(n.n)) { n.n--; localStorage.setItem('alamin_nomor', JSON.stringify(n)); } } catch (e) { } };
    var lewatAntrean = function () { return K.catat(s); };
    var tunggu = function (sampai) { return !Antrean.menunggu() ? Promise.resolve(true) : Date.now() > sampai ? Promise.resolve(false) : jeda(150).then(function () { return tunggu(sampai); }); };       // kiriman sebelumnya (mis. buka shift) sampai dulu
    var kirim = function () {
      return API.panggil('penjualan.simpan', Object.assign({}, s.payload, { ketat: true, izin_minus: izin, versi_stok: Katalog.s ? Katalog.s.versi : '' }), { diam: true, batasMs: 12000 }).then(function (d) {
        Antrean.SELESAI['penjualan.simpan'](d, { aksi: 'penjualan.simpan', payload: s.payload }); s.trx.pasti = true; return K.catat(s, true);
      }, function (er) {
        if (er.code === 'JARINGAN' || er.code === 'SERVER_BUSY') return lewatAntrean();                    // jaringan putus: jangan menahan pelanggan. client_id sama, jadi tidak tercatat dua kali
        if (er.code === 'STOK_KURANG') return stokBerebut((er.fields && er.fields.item) || [], er.message).then(function (pilih) {
          if (pilih === 'tetap') { ((er.fields && er.fields.item) || []).forEach(function (x) { izin.push(x.pid); c.izinMinus[x.pid] = true; }); return kirim(); }
          batalNo(); Katalog.sinkron(true);
          if (pilih === 'sesuai') { er.fields.item.forEach(function (x) { var sisa = Math.max(0, x.sisa); K.cart.baris.forEach(function (b) { if (b.pid !== x.pid) return; var n = Math.min(b.qty, Math.floor(sisa / b.isi)); sisa -= n * b.isi; b.qty = n; }); }); K.cart.baris = K.cart.baris.filter(function (b) { return b.qty > 0; }); ubah(); Toast.info('Jumlah disesuaikan dengan stok yang tersisa. Periksa lagi sebelum bayar.'); }
          return null;
        });
        batalNo();
        if (er.code === 'BILL_LUNAS') return Modal.konfirmasi({ judul: 'Bill sudah dibayar', pesan: er.message + ' Kosongkan keranjang ini agar tidak tercatat dua kali?', ya: 'Kosongkan keranjang' }).then(function (ya) { if (ya) K.cart = cartKosong(); else if (K.cart.tagihan) K.cart.tagihan = null; segarData(); ubah(); return null; });
        throw er;
      });
    };
    return tunggu(Date.now() + 5000).then(function (siap) { return siap ? kirim() : lewatAntrean(); });
  };
  function stokBerebut(L, pesan) {
    return new Promise(function (ok) {
      var pilih = '';
      Modal.buka({
        judul: 'Stok baru saja berubah', tengah: true,
        isi: '<p style="margin-bottom:12px">Barang ini baru terjual atau dipindahkan oleh akun lain.</p><div class="daftar">' + (L.map(function (x) { return '<div class="daftar-i"><div class="tengah"><b class="kecil">' + esc(x.nama) + '</b><small>Anda menjual ' + Fmt.angka(x.butuh) + ' ' + esc(x.dasar) + '</small></div><span class="chip ' + (x.sisa > 0 ? 'waspada' : 'bahaya') + '">Sisa ' + Fmt.angka(Math.max(0, x.sisa)) + ' ' + esc(x.dasar) + '</span></div>'; }).join('') || esc(pesan)) + '</div>',
        kaki: '<button class="btn" data-sb="tetap">Tetap jual, barang ada di tangan</button><button class="btn utama" data-sb="sesuai">Sesuaikan jumlah</button>',
        saatTutup: function () { ok(pilih); },
        saatBuka: function (lp, m) { lp.addEventListener('click', function (e) { var b = e.target.closest('[data-sb]'); if (b) { pilih = b.dataset.sb; m.tutup(); } }); }
      });
    });
  }
  /* Perubahan dari akun lain: perbarui shift, bill, dan pelanggan tanpa menggambar ulang keranjang */
  K.dariLuar = function (d) {
    var lama = (K.data && K.data.tagihan) || [], t = K.cart && K.cart.tagihan, ada = function (L) { return L.some(function (x) { return x.id === t.id; }); };
    K.data = d; K.dataUid = Sesi.uid; IDB.set('kd_' + Sesi.uid, d);
    if (t && !t.kabar && ada(lama) && !ada(d.tagihan || [])) { t.kabar = true; Toast.tampil('Bill "' + t.nama + '" yang sedang Anda buka baru saja dibayar atau dihapus akun lain.', 'info', 9000); }
    if (K.segarDaftar) K.segarDaftar();
    if (K.aktif()) { gambarTagihan(); gambarBarHp(); }
  };
  K.susun = function (c, o) {
    var h = K.hitung(c), a = K.adj(c), no = K.noStruk(), cid = 'jual-' + acak(16), sh = K.shift(), waktu = Fmt.sekarang();
    var payload = { client_id: cid, no_struk: no, waktu: waktu, shift_id: sh ? sh.id : '', tipe: c.tipe,
      pelanggan: c.pelanggan ? { id: c.pelanggan.id, nama: c.pelanggan.nama, hp: c.pelanggan.hp || '', alamat: c.pelanggan.alamat || '' } : null,
      baris: c.baris.map(function (b) { return { pid: b.pid || '', nama: b.nama, satuan: b.satuan, isi: b.isi, qty: b.qty, harga: b.harga, diskon: b.diskon, catatan: b.catatan, aturan: b.aturan, lv: b.lv || undefined, hk: b.hk ? (b.hk.sub != null ? { sub: b.sub } : { harga: b.hk.harga }) : undefined }; }),
      diskon: c.diskon, pajak: a.pajak, biaya: a.biaya, pembulatan: a.pembulatan, pembulatanArah: a.pembulatanArah,
      metode: o.metode, bayar: o.metode === 'tunai' ? o.bayar : o.metode === CC.METODE_PIUTANG ? 0 : h.total, ref_bayar: o.ref || '', resep: c.resep, catatan: c.catatan, jatuh_tempo: o.jatuh_tempo || '',
      tagihan_id: !o.split && c.tagihan ? c.tagihan.id : '', split_dari: o.split || c.splitDari ? (c.splitDari || c.id) : '', total_klien: h.total, perangkat: 'Kasir-' + K.perangkat() };
    var trx = trxDariCart(c, h, no);
    Object.assign(trx, { waktu: waktu, metode: o.metode, bayar: payload.bayar, kembali: Math.max(0, payload.bayar - h.total), ref: o.ref, cid: cid, jatuhTempo: o.metode === CC.METODE_PIUTANG ? o.jatuh_tempo : '' });
    return { payload: payload, trx: trx };
  };
  K.selesaikan = function (c, o) { return K.catat(K.susun(c, o)); };
  K.catat = function (s, terkirim) {
    var trx = s.trx; if (!terkirim) { Antrean.tambah('penjualan.simpan', s.payload, 'Penjualan ' + trx.no + ' · ' + Fmt.rp(trx.h.total)); Katalog.bangun(); }
    K.simpanRiwayat(trx);
    if (Struk.printer().otomatis) Struk.cetak(Struk.penjualan(trx, K.setelStruk()), K.data.struk.kertas);
    return trx;
  };
  function modalSukses(trx, split) {
    var adaResep = trx.baris.some(function (b) { return b.aturan; });
    if (!split && K.sheetM) K.sheetM.tutup();   // HP: lembar tagihan yang sudah kosong ditutup
    Modal.buka({
      judul: 'Pembayaran berhasil', lebar: true, kelas: 'modal-sukses',
      isi: '<div class="sukses-bayar">' + ik('circle-check-big', 'xl') + (trx.metode === 'tunai' ? '<small>Kembalian</small><b>' + Fmt.rp(trx.kembali) + '</b>' : '<small>' + esc(CC.METODE_SEMUA[trx.metode]) + (trx.jatuhTempo ? ' · jatuh tempo ' + esc(Fmt.tgl(trx.jatuhTempo)) : '') + '</small><b>' + Fmt.rp(trx.h.total) + '</b>') +
        '<span>' + esc(trx.no) + ' · ' + Fmt.rp(trx.h.total) + (trx.metode === 'tunai' ? ' · diterima ' + Fmt.rp(trx.bayar) : '') + '</span>' +
        '<em>' + ik(navigator.onLine === false ? 'cloud-off' : 'cloud', 's') + (trx.pasti ? 'Sudah tercatat di server' : navigator.onLine === false ? 'Tersimpan di perangkat · terkirim otomatis saat online' : 'Tersimpan · dikirim ke server di latar') + '</em>' +
        (split ? '<p class="panduan kecil" style="margin-top:12px">' + ik('split', 's') + ' Sisa bill masih ada di keranjang.</p>' : '') + '</div>' +
        '<details class="sukses-pratinjau"><summary>Lihat struk</summary>' + Struk.pratinjau(Struk.penjualan(trx, K.setelStruk()), K.data.struk.kertas) + '</details>',
      kaki: '<button class="btn" id="skWa">' + ik('message-circle', 's') + '<span class="sembunyi-hp">WhatsApp</span></button>' + (adaResep ? '<button class="btn" id="skEtiket">' + ik('tag', 's') + '<span class="sembunyi-hp">Etiket</span></button>' : '') +
        '<button class="btn" id="skCetak">' + ik('printer', 's') + 'Cetak struk</button><button class="btn utama" data-tutup>' + (split ? 'Lanjut' : 'Transaksi baru') + '</button>',
      saatBuka: function (lp) {
        lp.querySelector('#skCetak').onclick = function () { Struk.cetak(Struk.penjualan(trx, K.setelStruk()), K.data.struk.kertas); };
        lp.querySelector('#skWa').onclick = function () { window.open(Struk.waUrl(trx.hp, 'Struk ' + (K.data.struk.toko.nama || '') + '\n' + Struk.teksWa(Struk.penjualan(trx, K.setelStruk()))), '_blank', 'noopener'); };
        var et = lp.querySelector('#skEtiket'); if (et) et.onclick = function () { cetakEtiket(trx); };
      },
      saatTutup: function () { var c = K.root && $('#ksCari', K.root); if (c && window.matchMedia('(min-width: 1024px)').matches) c.focus({ preventScroll: true }); }
    });
  }
  function cetakEtiket(trx) {
    var L = []; trx.baris.filter(function (b) { return b.aturan; }).forEach(function (b, i) { if (i) L.push({ k: 'garis', c: '.' }); L = L.concat(Struk.etiket(trx, b, K.setelStruk())); });
    Struk.cetak(L, K.data.struk.kertas, { feed: 3 });
  }
  K.simpanRiwayat = function (trx) {
    var k = 'struk_' + Sesi.uid;
    IDB.get(k).then(function (L) { L = (L || []).filter(function (x) { return x.no !== trx.no; }); L.unshift(trx); IDB.set(k, L.slice(0, 40)); });
  };
  function modalStrukTerakhir() {
    IDB.get('struk_' + Sesi.uid).then(function (L) {
      L = L || []; var antre = {}; Antrean.daftar.forEach(function (it) { antre[it.id] = it.status; });
      Modal.buka({
        judul: 'Struk terakhir di perangkat ini', laci: true,
        isi: L.length ? '<div class="daftar">' + L.map(function (t, i) {
          var st = antre[t.cid] === 'gagal' ? '<span class="chip bahaya" style="height:20px">Ditolak server</span>' : antre[t.cid] ? '<span class="chip waspada" style="height:20px">Menunggu sinkron</span>' : '<span class="chip sukses" style="height:20px">Terkirim</span>';
          return '<div class="daftar-i"><div class="tengah"><b class="kecil">' + esc(t.no) + '</b><small>' + esc(Fmt.tglJam(t.waktu)) + ' · ' + esc(CC.METODE_SEMUA[t.metode] || t.metode) + (t.pelanggan ? ' · ' + esc(t.pelanggan) : '') + '</small>' + st + '</div><b class="kecil">' + Fmt.rp(t.h.total) + '</b>' +
            '<button class="btn kecil ikon" data-cu="' + i + '" title="Cetak ulang">' + ik('printer', 's') + '</button><button class="btn kecil ikon hantu" data-wa="' + i + '" title="WhatsApp">' + ik('message-circle', 's') + '</button></div>';
        }).join('') + '</div><p class="mini redup" style="margin-top:10px">Pencarian, retur, dan pembatalan (void) ada di menu <a href="#/riwayat">Riwayat Transaksi</a>.</p>' : '<div class="kosong">' + ik('history') + 'Belum ada transaksi di perangkat ini.</div>',
        kaki: '<button class="btn" data-tutup>Tutup</button>',
        saatBuka: function (lp) {
          lp.addEventListener('click', function (e) {
            var c = e.target.closest('[data-cu]'), w = e.target.closest('[data-wa]');
            if (c) { var t = Object.assign({}, L[+c.dataset.cu], { salinan: true }); Struk.cetak(Struk.penjualan(t, K.setelStruk()), K.data.struk.kertas); }
            if (w) { var x = L[+w.dataset.wa]; window.open(Struk.waUrl(x.hp, Struk.teksWa(Struk.penjualan(x, K.setelStruk()))), '_blank', 'noopener'); }
          });
        }
      });
    });
  }

  /* ---------- Shift: buka, kas laci, tutup ---------- */
  function modalBukaShift(lanjut) {
    var lain = K.data.shiftLain || [];
    Modal.buka({
      judul: 'Buka shift kasir',
      isi: '<p class="redup kecil" style="margin-bottom:12px">Hitung uang kembalian di laci, lalu isi sebagai <b>modal awal</b>. Beberapa kasir boleh bertugas bersamaan: setiap kasir punya shift dan hitungan uangnya sendiri. Kalau lacinya dipakai bersama, kasir kedua cukup isi 0.</p>' +
        '<div class="medan"><label>Modal awal laci (Rp)</label><input class="input angka besar" id="bsModal" type="number" min="0" inputmode="numeric" placeholder="0"><div class="galat-medan"></div></div>' +
        '<div class="chip-baris kecil">' + [100000, 200000, 300000, 500000].map(function (v) { return '<button type="button" class="chip-pilih" data-mv="' + v + '">' + Fmt.rp(v) + '</button>'; }).join('') + '</div>' +
        (navigator.onLine === false ? '<div class="panduan kecil" style="margin-top:12px">' + ik('cloud-off', 's') + ' Sedang offline. Shift dibuka di perangkat ini dan dikirim otomatis saat online.</div>' : ''),
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="bsOk">' + ik('banknote', 's') + 'Buka shift</button>',
      saatBuka: function (lp, m) {
        var inp = lp.querySelector('#bsModal'); setTimeout(function () { inp.focus(); }, 60);
        lp.addEventListener('click', function (e) { var b = e.target.closest('[data-mv]'); if (b) inp.value = b.dataset.mv; });
        lp.querySelector('#bsOk').onclick = function () {
          var btn = this; if (inp.value.trim() === '') { Toast.galat('Isi modal awal (boleh 0).'); inp.focus(); return; }
          var p = { id: 'sh-' + acak(10), modal_awal: Math.max(0, Math.round(+inp.value || 0)), waktu: Fmt.sekarang(), client_id: 'shb-' + acak(12) };
          var selesai = function () { m.tutup(); gambarTagihan(); gambarBarHp(); Toast.sukses('Shift dibuka. Selamat bertugas!'); if (lanjut) lanjut(); };
          if (navigator.onLine === false) { p.offline = true; Antrean.tambah('shift.buka', p, 'Buka shift').then(selesai); return; }
          Form.sibuk(btn, true);
          T('shift.buka', p).then(function (d) { K.data.shift = d.shift; IDB.set('kd_' + Sesi.uid, K.data); selesai(); }).catch(function (er) {
            Form.sibuk(btn, false);
            if (er.code === 'JARINGAN') { p.offline = true; Antrean.tambah('shift.buka', p, 'Buka shift').then(selesai); return; }
            Toast.galat(er.message); if (er.code === 'SHIFT_TERBUKA') { m.tutup(); K.muatData(true).then(function () { gambarTagihan(); }); }
          });
        };
        if (lain.length) lp.querySelector('.redup').insertAdjacentHTML('afterend', '<div class="panduan kecil" style="margin-bottom:12px"><span class="titik kedip" style="display:inline-block;color:var(--sukses);margin-right:6px"></span>Sedang bertugas: <b>' + lain.map(function (x) { return esc(x.kasir); }).join(', ') + '</b></div>');
      }
    });
  }
  function modalKas() {
    var sh = K.shift(); if (!sh) return;
    var jenis = 'keluar';
    Modal.buka({
      judul: 'Kas laci', laci: true,
      isi: '<div class="segmen" style="margin-bottom:14px"><button type="button" data-j="keluar" class="aktif">' + ik('arrow-up-from-line', 's') + 'Uang keluar</button><button type="button" data-j="masuk">' + ik('arrow-down-to-line', 's') + 'Uang masuk</button></div>' +
        '<div class="medan"><label>Kategori</label><select class="input" id="ksKat"></select></div><div class="medan"><label>Nominal (Rp)</label><input class="input angka" id="ksNom" type="number" min="1" inputmode="numeric"></div>' +
        '<div class="medan"><label>Keterangan</label><input class="input" id="ksKet" maxlength="200" placeholder="mis. beli kantong plastik"></div>' +
        '<p class="mini redup">Uang keluar untuk biaya (bukan setoran) otomatis tercatat di Pengeluaran. Riwayat kas shift ini: ' + (sh.kas || []).length + ' catatan.</p>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="ksOk">' + ik('check', 's') + 'Catat</button>',
      saatBuka: function (lp, m) {
        var isiKat = function () { lp.querySelector('#ksKat').innerHTML = K.data.kas[jenis].map(function (k) { return '<option>' + esc(k) + '</option>'; }).join(''); };
        lp.querySelector('.segmen').addEventListener('click', function (e) { var b = e.target.closest('[data-j]'); if (!b) return; jenis = b.dataset.j; $$('[data-j]', lp).forEach(function (x) { x.classList.toggle('aktif', x === b); }); isiKat(); });
        isiKat();
        lp.querySelector('#ksOk').onclick = function () {
          var nom = Math.round(+lp.querySelector('#ksNom').value || 0), kat = lp.querySelector('#ksKat').value, ket = lp.querySelector('#ksKet').value.trim();
          if (nom <= 0) { Toast.galat('Isi nominal.'); return; }
          if (kat === 'Lain-lain' && !ket) { Toast.galat('Tulis keterangan.'); return; }
          if (jenis === 'keluar' && nom > sh.tunaiSistem) { Toast.galat('Melebihi uang di laci (' + Fmt.rp(sh.tunaiSistem) + ').'); return; }
          Antrean.tambah('shift.kas', { shift_id: sh.id, jenis: jenis, kategori: kat, nominal: nom, keterangan: ket, waktu: Fmt.sekarang() }, 'Kas ' + jenis + ' ' + Fmt.rp(nom)).then(function () { m.tutup(); gambarTagihan(); Toast.sukses('Kas ' + jenis + ' ' + Fmt.rp(nom) + ' dicatat.'); });
        };
      }
    });
  }
  function modalTutupShift(idLain) {                       // idLain: Owner menutup shift kasir lain yang lupa ditutup
    var sh = idLain ? { id: idLain } : K.shift(); if (!sh) return;
    var luring = navigator.onLine === false;
    if (luring && !Antrean.bisaAntre()) { Toast.galat('Tutup shift perlu internet.'); return; }
    if (!luring && Antrean.menunggu() && !K._tutupPaksa) {
      Toast.info('Mengirim ' + Antrean.menunggu() + ' data yang belum tersinkron…');
      Antrean.proses().then(function () { K._tutupPaksa = true; modalTutupShift(idLain); K._tutupPaksa = false; });
      return;
    }
    luring = !idLain && (luring || Antrean.menunggu() > 0);
    // Offline: ringkasan dihitung dari data di perangkat (termasuk transaksi yang belum terkirim); server menghitung ulang saat data terkirim
    (luring ? Promise.resolve({ shift: Object.assign({ catatan: '' }, sh) }) : Q('shift.ringkasan', { shift_id: sh.id }, { paksa: true })).then(function (d) {
      var r = d.shift; if (!r) { Toast.info('Shift sudah ditutup.'); K.muatData(true).then(function () { gambarTagihan(); }); return; }
      var rc = r.rincian;
      var baris = function (l, v, kelas) { return '<div class="tutup-r' + (kelas ? ' ' + kelas : '') + '"><span>' + l + '</span><b>' + v + '</b></div>'; };
      Modal.buka({
        judul: 'Tutup Shift & Laci Kasir', lebar: true,
        isi: '<p class="redup kecil" style="margin-bottom:12px">' + ik('clock', 's') + ' Shift ' + esc(r.kasir) + ' · ' + esc(Fmt.tglJam(r.buka)) + ' – sekarang · ' + Fmt.angka(r.trx) + ' transaksi</p>' +
          '<div class="tutup-grid"><div class="kartu-dalam"><div class="mini redup tebal">' + ik('receipt', 's') + ' RINGKASAN SISTEM OTOMATIS</div>' +
          baris('Modal awal laci', Fmt.rp(r.modal)) + baris('Penjualan tunai', Fmt.rp(rc.tunai)) + (rc.masuk ? baris('Kas masuk', Fmt.rp(rc.masuk)) : '') + baris('Kas keluar', '− ' + Fmt.rp(rc.keluar)) +
          baris('Total tunai seharusnya di laci', Fmt.rp(r.tunaiSistem), 'besar') + '<small class="redup">Modal + tunai + kas masuk − kas keluar</small></div>' +
          '<div class="kartu-dalam"><div class="mini redup tebal">' + ik('credit-card', 's') + ' NON-TUNAI (INFORMASI)</div>' + baris('QRIS', Fmt.rp(rc.qris)) + baris('Transfer bank', Fmt.rp(rc.transfer)) + baris('Kartu debit/kredit', Fmt.rp(rc.kartu)) +
          (rc.piutang ? baris('Piutang / bon (' + Fmt.angka(rc.n_piutang || 0) + ')', Fmt.rp(rc.piutang)) : '') +
          baris('Total omzet shift', Fmt.rp(r.omzet), 'besar') + '</div></div>' +
          '<div class="medan" style="margin-top:16px"><label>Uang tunai fisik di laci (Rp) · wajib</label><input class="input angka besar" id="tsFisik" type="number" min="0" inputmode="numeric" placeholder="Hitung semua uang kertas & koin"></div>' +
          '<div class="tutup-status" id="tsStatus"></div>' +
          '<div class="medan"><label>Disetor ke kas apotek (Rp)</label><input class="input angka" id="tsSetor" type="number" min="0" inputmode="numeric"><div class="bantu">Uang yang diserahkan ke Owner dan masuk <b>Buku Kas</b>. Bawaan: uang fisik − modal awal ' + Fmt.rp(r.modal) + ' (modal tetap di laci).</div></div>' +
          '<div class="medan"><label>Catatan (opsional)</label><input class="input" id="tsCat" maxlength="300" placeholder="mis. selisih karena uang receh"></div>' +
          (luring ? '<div class="panduan kecil" style="margin-bottom:8px">' + ik('cloud-off', 's') + ' Sedang offline. Angka dihitung dari perangkat ini; penutupan dikirim otomatis saat online dan selisihnya dihitung ulang server bila ada transaksi dari perangkat lain.</div>' : '') +
          (r.kasir_id !== Sesi.uid ? '<div class="panduan kecil">' + ik('info', 's') + ' Anda menutup shift milik ' + esc(r.kasir) + '. Nama Anda tercatat sebagai penutup.</div>' : ''),
        kaki: '<button class="btn" data-tutup>Batal</button><button class="btn" id="tsCetak">' + ik('printer', 's') + 'Cetak ringkasan</button><button class="btn utama" id="tsOk" disabled>' + ik('lock', 's') + 'Konfirmasi tutup shift</button>',
        saatBuka: function (lp, m) {
          var f = lp.querySelector('#tsFisik'), ok = lp.querySelector('#tsOk'), fs = lp.querySelector('#tsSetor'), setorDiubah = false;
          fs.addEventListener('input', function (e) { e.stopPropagation(); setorDiubah = fs.value.trim() !== ''; fs.closest('.medan').classList.remove('galat'); });
          var segar = function () {
            var ada = f.value.trim() !== '', v = Math.round(+f.value || 0), sel = v - r.tunaiSistem, st = lp.querySelector('#tsStatus');
            if (!setorDiubah) fs.value = ada ? Math.max(0, v - (r.modal || 0)) : '';
            ok.disabled = !ada;
            st.className = 'tutup-status ' + (!ada ? '' : sel === 0 ? 'ok' : sel < 0 ? 'kurang' : 'lebih');
            st.innerHTML = !ada ? '' : sel === 0 ? ik('circle-check', 's') + 'Selisih: Rp 0 (Sesuai)' : ik('triangle-alert', 's') + 'Selisih: ' + (sel < 0 ? '− ' : '+ ') + Fmt.rp(Math.abs(sel)) + (sel < 0 ? ' (uang kurang)' : ' (uang lebih)');
          };
          f.addEventListener('input', segar); setTimeout(function () { f.focus(); }, 60);
          lp.querySelector('#tsCetak').onclick = function () { Struk.cetak(Struk.shift(Object.assign({}, r, { catatan: lp.querySelector('#tsCat').value }), K.setelStruk(), f.value.trim() === '' ? null : Math.round(+f.value)), K.data.struk.kertas); };
          ok.onclick = function () {
            var btn = this; Form.sibuk(btn, true);
            var isi2 = { shift_id: r.id, tunai_fisik: Math.round(+f.value || 0), setor_kas: fs.value.trim() === '' ? '' : Math.round(+fs.value), catatan: lp.querySelector('#tsCat').value.trim(), waktu: Fmt.sekarang() };
            (luring ? Antrean.tambah('shift.tutup', isi2, 'Tutup shift ' + r.kasir).then(function () { return { shift: Object.assign({}, r, { selisih: isi2.tunai_fisik - r.tunaiSistem, fisik: isi2.tunai_fisik, catatan: isi2.catatan, tutup: isi2.waktu, status: 'tutup' }) }; }) : T('shift.tutup', isi2)).then(function (d2) {
              m.tutup(); if (!luring) { if (idLain) K.data.shiftLain = (K.data.shiftLain || []).filter(function (x) { return x.id !== idLain; }); else K.data.shift = null; IDB.set('kd_' + Sesi.uid, K.data); } gambarTagihan(); gambarBarHp();
              var s2 = d2.shift;
              Modal.buka({
                judul: 'Shift ditutup', isi: '<div class="sukses-bayar">' + ik('circle-check-big', 'xl') + '<small>Selisih laci</small><b' + (s2.selisih ? ' style="color:var(--bahaya)"' : '') + '>' + (s2.selisih < 0 ? '− ' : s2.selisih > 0 ? '+ ' : '') + Fmt.rp(Math.abs(s2.selisih || 0)) + '</b><span>' + Fmt.angka(s2.trx) + ' transaksi · omzet ' + Fmt.rp(s2.omzet) + '</span></div>',
                kaki: '<button class="btn" id="tsC2">' + ik('printer', 's') + 'Cetak ringkasan</button><button class="btn utama" data-tutup>Selesai</button>',
                saatBuka: function (lp2) { lp2.querySelector('#tsC2').onclick = function () { Struk.cetak(Struk.shift(s2, K.setelStruk()), K.data.struk.kertas); }; }
              });
              if (!luring) K.muatData(true).catch(function () { });
            }).catch(function (er) { Form.sibuk(btn, false); if (er.fields && er.fields.setor_kas) fs.closest('.medan').classList.add('galat'); Toast.galat(er.message); });
          };
          segar();
        }
      });
    }).catch(function (er) { Toast.galat(er.message); });
  }

  /* ---------- Printer perangkat (untuk kasir; Owner juga di Pengaturan) ---------- */
  function modalPrinter() {
    Modal.buka({ judul: 'Printer perangkat ini', laci: true, isi: '<div id="prPanel"></div>', kaki: '<button class="btn" data-tutup>Selesai</button>',
      saatBuka: function (lp) { Struk.panelPrinter(lp.querySelector('#prPanel'), function () { return Struk.penjualan(contohStruk(), K.setelStruk()); }, K.data.struk.kertas); } });
  }
  function contohStruk() {
    var c = { tipe: 'Umum', baris: [{ qty: 2, harga: 5000, diskon: null }, { qty: 1, harga: 38000, diskon: null }], diskon: null }, h = CC.hitungKeranjang(c);
    return { no: 'INV-UJI-CETAK', waktu: Fmt.sekarang(), kasir: Sesi.me.nama, tipe: 'Umum', h: h, metode: 'tunai', bayar: 50000, kembali: 50000 - h.total,
      baris: [{ nama: 'Paracetamol 500 mg', satuan: 'Strip', qty: 2, harga: 5000, sub: 10000, dsk: 0 }, { nama: 'Vitamin C 1000 mg', satuan: 'Tube', qty: 1, harga: 38000, sub: 38000, dsk: 0 }] };
  }
  K.contohStruk = contohStruk;

  /* ---------- Rute ---------- */
  Router.daftar('kasir', {
    judul: 'Kasir', kerangka: 'kasir',
    muat: function () { return [['kasir.data', {}]]; },
    kembali: function (ctx) { K.ctx = ctx; K.root = $('#kasirRoot', ctx.el); K.panelEl = $('#ksPanel', ctx.el); K.terpasang = true; var e = Data.c[Data.kunci('kasir.data', {})]; if (e) K.data = e.d; aturTinggi(); if (K.urutan !== Katalog.urutan) gambarGrid(); gambarTagihan(); gambarBarHp(); if (window.matchMedia('(min-width: 1024px)').matches) $('#ksCari', ctx.el).focus({ preventScroll: true }); },
    render: function (ctx) {
      K.ctx = ctx; K.terpasang = false;
      if (!Katalog.siap) { Barang.menungguKatalog(ctx.el); return; }
      return K.muatData().then(function () {
        if (ctx.basi()) return;
        if (!K.cart || K.cart._uid !== Sesi.uid) { K.muatCart(); K.cart._uid = Sesi.uid; }
        gambarHalaman(ctx);
      }).catch(function (er) {
        ctx.el.innerHTML = '<div class="kartu kosong">' + ik('cloud-off') + '<h3>Data kasir belum tersedia di perangkat ini</h3><p class="redup">' + esc(er.message) + ' Sambungkan internet sekali untuk memuat pengaturan kasir; setelah itu kasir bisa dipakai offline.</p></div>';
      });
    }
  });
  return K;
})();
