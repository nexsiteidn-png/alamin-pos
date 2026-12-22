/* =====================================================================
 * ALAMIN POS — Mesin Struk & Printer Thermal (Tahap 3)
 * Satu susunan baris → pratinjau HTML, perintah ESC/POS, dan teks WhatsApp (hasil identik).
 * 58 mm = 32 kolom, 80 mm = 48 kolom. Cetak lewat:
 *   - dialog cetak browser (printer USB/LAN berdriver, juga "Simpan sebagai PDF")
 *   - RawBT (aplikasi Android untuk printer Bluetooth biasa)
 *   - Web Bluetooth langsung (Chrome/Edge, printer BLE)
 * Gagal di Bluetooth/RawBT → otomatis jatuh ke dialog cetak browser.
 * Semua dirender di perangkat: tidak memakai kuota server.
 * ===================================================================== */
var Struk = (function () {
  var S = {};
  var rp = function (n) { return 'Rp ' + Fmt.angka(Math.round(n || 0)); };
  var ASCII = { '—': '-', '–': '-', '•': '*', '≥': '>=', '≤': '<=', '×': 'x', '’': "'", '‘': "'", '“': '"', '”': '"', '…': '...', '·': '-', '₂': '2', '℃': 'C', '°': ' ' };
  function polos(t) {
    return String(t == null ? '' : t).replace(/[—–•≥≤×’‘“”…·₂℃°]/g, function (c) { return ASCII[c]; })
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E\n]/g, '');
  }
  function bungkus(t, w) {
    var hasil = [];
    String(t).split('\n').forEach(function (baris) {
      var kata = baris.split(' '), cur = '';
      kata.forEach(function (k) {
        while (k.length > w) { if (cur) { hasil.push(cur); cur = ''; } hasil.push(k.slice(0, w)); k = k.slice(w); }
        if (!cur) cur = k; else if ((cur + ' ' + k).length <= w) cur += ' ' + k; else { hasil.push(cur); cur = k; }
      });
      hasil.push(cur);
    });
    return hasil;
  }
  function tengah(t, w) { var s = Math.max(0, Math.floor((w - t.length) / 2)); return (new Array(s + 1).join(' ') + t); }
  function kanan(t, w) { return new Array(Math.max(0, w - t.length) + 1).join(' ') + t; }

  /* ---------- Susun: baris logis → baris cetak (teks pas lebar kolom) ---------- */
  // baris logis: {k:'teks',t,a:'l|c|r',b,besar} {k:'lr',l,r,b,besar} {k:'garis',c} {k:'gambar',src,lebar} {k:'kosong'} {k:'kotak',t}
  S.susun = function (logis, cols) {
    var out = [];
    logis.forEach(function (x) {
      var w = x.besar ? Math.floor(cols / 2) : cols;
      if (x.k === 'garis') out.push({ t: new Array(cols + 1).join(x.c || '-') });
      else if (x.k === 'kosong') out.push({ t: '' });
      else if (x.k === 'gambar') { if (x.src) out.push({ img: x.src, lebar: x.lebar || 0.5 }); }
      else if (x.k === 'kotak') out.push({ t: tengah(' ' + polos(x.t) + ' ', cols), kotak: true, b: true });
      else if (x.k === 'lr') {
        var l = polos(x.l), r = polos(x.r);
        if (l.length + r.length + 1 <= w) out.push({ t: l + kanan(r, w - l.length), b: x.b, besar: x.besar });
        else { bungkus(l, w).forEach(function (s) { out.push({ t: s, b: x.b, besar: x.besar }); }); out.push({ t: kanan(r, w), b: x.b, besar: x.besar }); }
      } else {
        bungkus(polos(x.t), w).forEach(function (s) { out.push({ t: x.a === 'c' ? tengah(s, w) : x.a === 'r' ? kanan(s, w) : s, b: x.b, besar: x.besar }); });
      }
    });
    return out;
  };
  S.kolom = function (kertas) { return +kertas === 80 ? 48 : 32; };

  /* ---------- Isi: struk penjualan ---------- */
  function kepalaToko(set, L) {
    var tk = set.toko || {};
    if (set.logo && set.logoData) L.push({ k: 'gambar', src: set.logoData, lebar: 0.32 });
    L.push({ k: 'teks', t: tk.nama || 'Apotek', a: 'c', b: true });
    if (tk.alamat) L.push({ k: 'teks', t: tk.alamat, a: 'c' });
    if (tk.telepon) L.push({ k: 'teks', t: 'Telp/WA ' + tk.telepon, a: 'c' });
    if (set.tampilSia) { [tk.sia, tk.sipa, tk.apoteker].filter(Boolean).forEach(function (t) { L.push({ k: 'teks', t: t, a: 'c' }); }); }
    if (set.header) L.push({ k: 'teks', t: set.header, a: 'c' });
  }
  // t: { no, waktu, kasir, tipe, pelanggan, baris:[{nama,satuan,qty,harga,sub,dsk,aturan}], h (hasil hitungKeranjang), diskonNama, metode, bayar, kembali, ref, resep, catatan, salinan }
  S.penjualan = function (t, set, opsi) {
    opsi = opsi || {}; var L = [];
    kepalaToko(set, L);
    L.push({ k: 'garis' });
    if (opsi.tagihan) L.push({ k: 'kotak', t: 'TAGIHAN - BELUM DIBAYAR' });
    if (t.salinan) L.push({ k: 'teks', t: '** SALINAN STRUK **', a: 'c', b: true });
    L.push({ k: 'lr', l: opsi.tagihan ? 'Tagihan' : 'No. Struk', r: t.no || '-' });
    L.push({ k: 'lr', l: 'Tanggal', r: Fmt.tglJam(t.waktu) });
    L.push({ k: 'lr', l: 'Kasir', r: t.kasir || '-' });
    if (t.pelanggan) L.push({ k: 'lr', l: 'Pelanggan', r: t.pelanggan });
    if (t.tipe && t.tipe !== 'Umum') L.push({ k: 'lr', l: 'Jenis', r: t.tipe });
    L.push({ k: 'garis' });
    (t.baris || []).forEach(function (b) {
      L.push({ k: 'teks', t: b.nama + (b.satuan ? ' (' + b.satuan + ')' : '') });
      L.push({ k: 'lr', l: '  ' + Fmt.angka(b.qty) + ' x ' + Fmt.angka(b.harga), r: Fmt.angka(b.sub) });
      if (b.dsk) L.push({ k: 'lr', l: '  Diskon' + (b.diskonNama ? ' ' + b.diskonNama : ''), r: '-' + Fmt.angka(b.dsk) });
      if (b.aturan) L.push({ k: 'teks', t: '  Aturan: ' + b.aturan });
    });
    L.push({ k: 'garis' });
    var h = t.h || {};
    L.push({ k: 'lr', l: 'Subtotal (' + Fmt.angka(h.item || 0) + ' item)', r: rp(h.subtotal) });
    if (h.diskonItem) L.push({ k: 'lr', l: 'Diskon item', r: '-' + rp(h.diskonItem) });
    if (h.diskonTrx) L.push({ k: 'lr', l: t.diskonNama || 'Diskon', r: '-' + rp(h.diskonTrx) });
    (h.pajak || []).forEach(function (x) { if (x.n) L.push({ k: 'lr', l: x.nama + (x.jenis === 'persen' ? ' ' + x.nilai + '%' : ''), r: rp(x.n) }); });
    (h.biaya || []).forEach(function (x) { if (x.n) L.push({ k: 'lr', l: x.nama, r: rp(x.n) }); });
    if (h.bulat) L.push({ k: 'lr', l: 'Pembulatan', r: (h.bulat < 0 ? '-' : '') + rp(Math.abs(h.bulat)) });
    L.push({ k: 'lr', l: 'TOTAL', r: rp(h.total), b: true, besar: true });
    if (!opsi.tagihan) {
      if (t.metode === 'piutang') { L.push({ k: 'lr', l: 'PIUTANG (BON)', r: rp(h.total), b: true }); var jtS = t.jatuhTempo || (t.piutang && t.piutang.jatuh_tempo); if (jtS) L.push({ k: 'lr', l: 'Jatuh tempo', r: Fmt.tgl(jtS) }); }
      else L.push({ k: 'lr', l: (CC.METODE_SEMUA || CC.METODE)[t.metode] || t.metode, r: rp(t.bayar) });
      if (t.metode === 'tunai') L.push({ k: 'lr', l: 'Kembali', r: rp(t.kembali) });
      if (t.ref) L.push({ k: 'lr', l: 'Ref', r: t.ref });
    } else if (set.rekening) { L.push({ k: 'kosong' }); L.push({ k: 'teks', t: 'Transfer: ' + set.rekening, a: 'c' }); }
    if (t.resep && t.resep.pasien) { L.push({ k: 'garis' }); L.push({ k: 'teks', t: 'Pasien: ' + t.resep.pasien }); if (t.resep.dokter) L.push({ k: 'teks', t: 'Dokter: ' + t.resep.dokter }); }
    if (t.catatan) L.push({ k: 'teks', t: 'Catatan: ' + t.catatan });
    L.push({ k: 'garis' });
    if (set.footer) L.push({ k: 'teks', t: set.footer, a: 'c' });
    if (set.qr) { L.push({ k: 'gambar', src: set.qr, lebar: 0.45 }); if (set.qrLabel) L.push({ k: 'teks', t: set.qrLabel, a: 'c' }); }
    return L;
  };
  // Etiket obat (resep): satu label per obat
  S.etiket = function (t, b, set) {
    var tk = set.toko || {}, L = [];
    L.push({ k: 'teks', t: tk.nama || 'Apotek', a: 'c', b: true });
    if (tk.apoteker) L.push({ k: 'teks', t: tk.apoteker + (tk.sipa ? ' - ' + tk.sipa : ''), a: 'c' });
    if (tk.alamat) L.push({ k: 'teks', t: tk.alamat, a: 'c' });
    L.push({ k: 'garis', c: '=' });
    L.push({ k: 'lr', l: 'No. ' + (t.no || ''), r: Fmt.tgl(String(t.waktu).slice(0, 10)) });
    L.push({ k: 'teks', t: 'Pasien: ' + ((t.resep && t.resep.pasien) || t.pelanggan || '-'), b: true });
    L.push({ k: 'garis' });
    L.push({ k: 'teks', t: b.nama, b: true });
    L.push({ k: 'teks', t: 'Jumlah: ' + Fmt.angka(b.qty) + ' ' + (b.satuan || '') });
    L.push({ k: 'kosong' });
    L.push({ k: 'teks', t: b.aturan || '-', a: 'c', b: true, besar: true });
    L.push({ k: 'kosong' });
    return L;
  };
  // Ringkasan tutup shift
  S.shift = function (r, set, fisik) {
    var L = [], rc = r.rincian || {};
    kepalaToko({ toko: set.toko, logo: false, tampilSia: false }, L);
    L.push({ k: 'garis' }); L.push({ k: 'teks', t: 'RINGKASAN SHIFT', a: 'c', b: true });
    L.push({ k: 'lr', l: 'Kasir', r: r.kasir }); L.push({ k: 'lr', l: 'Buka', r: Fmt.tglJam(r.buka) }); L.push({ k: 'lr', l: 'Tutup', r: r.tutup ? Fmt.tglJam(r.tutup) : Fmt.tglJam(Fmt.sekarang()) });
    L.push({ k: 'lr', l: 'Transaksi', r: Fmt.angka(r.trx) });
    L.push({ k: 'garis' });
    L.push({ k: 'lr', l: 'Modal awal', r: rp(r.modal) }); L.push({ k: 'lr', l: 'Penjualan tunai', r: rp(rc.tunai) });
    if (rc.masuk) L.push({ k: 'lr', l: 'Kas masuk', r: rp(rc.masuk) });
    if (rc.keluar) L.push({ k: 'lr', l: 'Kas keluar', r: '-' + rp(rc.keluar) });
    L.push({ k: 'lr', l: 'Tunai seharusnya', r: rp(r.tunaiSistem), b: true });
    var f = fisik != null ? fisik : r.fisik;
    if (f != null) { L.push({ k: 'lr', l: 'Tunai fisik', r: rp(f), b: true }); L.push({ k: 'lr', l: 'Selisih', r: (f - r.tunaiSistem < 0 ? '-' : '') + rp(Math.abs(f - r.tunaiSistem)), b: true }); }
    L.push({ k: 'garis' });
    ['qris', 'transfer', 'kartu'].forEach(function (m) { L.push({ k: 'lr', l: CC.METODE[m], r: rp(rc[m]) }); });
    if (rc.piutang) L.push({ k: 'lr', l: 'Piutang / bon', r: rp(rc.piutang) });
    if (r.setorKas != null) L.push({ k: 'lr', l: 'Disetor ke kas', r: rp(r.setorKas) });
    L.push({ k: 'lr', l: 'Total omzet', r: rp(r.omzet), b: true });
    if (r.catatan) L.push({ k: 'teks', t: 'Catatan: ' + r.catatan });
    L.push({ k: 'kosong' }); L.push({ k: 'lr', l: 'Kasir', r: 'Penerima' }); L.push({ k: 'kosong' }); L.push({ k: 'kosong' }); L.push({ k: 'lr', l: '(________)', r: '(________)' });
    return L;
  };

  /* ---------- Keluaran: HTML, teks, ESC/POS ---------- */
  S.html = function (baris, cols, opsi) {
    opsi = opsi || {};
    return '<div class="struk-kertas' + (cols === 48 ? ' k80' : '') + '"' + (opsi.gaya ? ' style="' + opsi.gaya + '"' : '') + '>' + baris.map(function (r) {
      if (r.img) return '<div class="sk-img"><img src="' + esc(r.img) + '" style="width:' + Math.round(r.lebar * 100) + '%" alt=""></div>';
      var t = esc(r.t || '') || '&nbsp;';
      return '<div class="sk-b' + (r.b ? ' tebal' : '') + (r.besar ? ' besar' : '') + (r.kotak ? ' kotak' : '') + '">' + t + '</div>';
    }).join('') + '</div>';
  };
  S.teks = function (baris) { return baris.filter(function (r) { return !r.img; }).map(function (r) { return r.t.replace(/\s+$/, ''); }).join('\n'); };
  function gambarKeRaster(src, lebarDot) {
    return new Promise(function (ok) {
      var im = new Image();
      im.onload = function () {
        var w = Math.max(8, Math.floor(lebarDot / 8) * 8), h = Math.max(1, Math.round(im.height * w / im.width));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
        var d = x.getImageData(0, 0, w, h).data, abu = new Float32Array(w * h);
        for (var i = 0; i < w * h; i++) { var a = d[i * 4 + 3] / 255; abu[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) * a + 255 * (1 - a); }
        for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {            // dithering Floyd–Steinberg
          var j = yy * w + xx, lama = abu[j], baru = lama < 128 ? 0 : 255, e = lama - baru; abu[j] = baru;
          if (xx + 1 < w) abu[j + 1] += e * 7 / 16;
          if (yy + 1 < h) { if (xx > 0) abu[j + w - 1] += e * 3 / 16; abu[j + w] += e * 5 / 16; if (xx + 1 < w) abu[j + w + 1] += e / 16; }
        }
        var bw = w / 8, out = [0x1D, 0x76, 0x30, 0x00, bw & 255, (bw >> 8) & 255, h & 255, (h >> 8) & 255];
        for (yy = 0; yy < h; yy++) for (var bx = 0; bx < bw; bx++) { var by = 0; for (var bit = 0; bit < 8; bit++) if (abu[yy * w + bx * 8 + bit] < 128) by |= 0x80 >> bit; out.push(by); }
        ok(out);
      };
      im.onerror = function () { ok([]); };
      im.src = src;
    });
  }
  S.escpos = function (baris, cols, opsi) {
    opsi = opsi || {};
    var dot = cols === 48 ? 576 : 384, b = [0x1B, 0x40, 0x1B, 0x74, 0x00];
    var teks = function (s) { for (var i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 0x7F); b.push(0x0A); };
    return baris.reduce(function (p, r) {
      return p.then(function () {
        if (r.img) return gambarKeRaster(r.img, dot * r.lebar).then(function (ras) { b.push(0x1B, 0x61, 0x01); Array.prototype.push.apply(b, ras); b.push(0x0A, 0x1B, 0x61, 0x00); });
        b.push(0x1B, 0x45, r.b ? 1 : 0); b.push(0x1D, 0x21, r.besar ? 0x11 : 0x00);
        if (r.kotak) b.push(0x1D, 0x42, 1);
        teks(r.t || '');
        if (r.kotak) b.push(0x1D, 0x42, 0);
      });
    }, Promise.resolve()).then(function () {
      b.push(0x1B, 0x45, 0, 0x1D, 0x21, 0, 0x1B, 0x64, opsi.feed || 4);
      if (opsi.potong !== false) b.push(0x1D, 0x56, 0x42, 0x00);
      return new Uint8Array(b);
    });
  };

  /* ---------- Printer perangkat (disimpan di perangkat ini saja) ---------- */
  var KUNCI_P = 'alamin_printer';
  S.printer = function () {
    try { return Object.assign({ metode: 'browser', otomatis: false, rangkap: 1, kertas: '', nama: '' }, JSON.parse(localStorage.getItem(KUNCI_P) || '{}')); }
    catch (e) { return { metode: 'browser', otomatis: false, rangkap: 1, kertas: '', nama: '' }; }
  };
  S.simpanPrinter = function (o) { try { localStorage.setItem(KUNCI_P, JSON.stringify(Object.assign(S.printer(), o))); } catch (e) { } };
  S.android = /Android/i.test(navigator.userAgent);

  var BT = S.bt = {
    dev: null, ch: null,
    LAYANAN: ['000018f0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
      '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000fee7-0000-1000-8000-00805f9b34fb', '0000ae30-0000-1000-8000-00805f9b34fb'],
    tersedia: function () { return !!(navigator.bluetooth && navigator.bluetooth.requestDevice); },
    siap: function () { return !!(this.ch && this.dev && this.dev.gatt.connected); },
    pilih: function () {   // WAJIB dipanggil langsung dari klik (aturan browser)
      var self = this;
      return navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: this.LAYANAN }).then(function (d) {
        self.dev = d; S.simpanPrinter({ nama: d.name || 'Printer Bluetooth' }); return self.hubung();
      });
    },
    hubung: function () {
      var self = this;
      return this.dev.gatt.connect().then(function (srv) { return srv.getPrimaryServices(); }).then(function (layanan) {
        return layanan.reduce(function (p, l) {
          return p.then(function (ada) { return ada || l.getCharacteristics().then(function (cs) { return cs.filter(function (c) { return c.properties.write || c.properties.writeWithoutResponse; })[0] || null; }); });
        }, Promise.resolve(null));
      }).then(function (ch) { if (!ch) throw new Error('Printer tidak punya saluran tulis yang dikenal.'); self.ch = ch; return ch; });
    },
    kirim: function (bytes) {
      var self = this, p = this.siap() ? Promise.resolve() : (this.dev ? this.hubung() : Promise.reject(new Error('Printer Bluetooth belum dipilih.')));
      return p.then(function () {
        var i = 0, ch = self.ch, tulis = ch.properties.writeWithoutResponse && ch.writeValueWithoutResponse ? ch.writeValueWithoutResponse.bind(ch) : ch.writeValue.bind(ch);
        function lanjut() { if (i >= bytes.length) return Promise.resolve(); var potong = bytes.slice(i, i + 180); i += 180; return tulis(potong).then(function () { return new Promise(function (ok) { setTimeout(ok, 18); }); }).then(lanjut); }
        return lanjut();
      });
    }
  };
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(s); }
  function viaBrowser(baris, cols, rangkap) {
    var lebar = cols === 48 ? 80 : 58, isi = new Array(rangkap + 1).join(S.html(baris, cols, { gaya: 'margin:0 auto 6mm' }));
    var doc = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Struk</title><style>@page{size:' + lebar + 'mm auto;margin:0}' +
      'html,body{margin:0;padding:0;background:#fff;color:#000}' + S.CSS_CETAK(lebar) + '</style></head><body>' + isi + '</body></html>';
    var f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    document.body.appendChild(f);
    return new Promise(function (ok) {
      f.onload = function () { setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { Toast.galat('Browser menolak membuka dialog cetak.'); } ok('browser'); setTimeout(function () { f.remove(); }, 60000); }, 150); };
      f.srcdoc = doc;
    });
  }
  S.CSS_CETAK = function (lebar) {
    var area = lebar === 80 ? 72 : 48;
    return '.struk-kertas{width:' + area + 'mm;margin:0 auto;font-family:"Courier New",Courier,monospace;font-size:' + (area / (lebar === 80 ? 48 : 32) / 0.6).toFixed(2) + 'mm;line-height:1.25;padding:3mm 0}' +
      '.sk-b{white-space:pre;overflow:hidden}.sk-b.tebal{font-weight:700}.sk-b.besar{font-size:2em;line-height:1.1}.sk-b.kotak{background:#000;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.sk-img{padding:.5mm 0 1.5mm}.sk-img img{display:block;margin:0 auto;max-width:100%;height:auto;filter:grayscale(1) contrast(1.4)}';
  };
  /* Cetak: pilih jalur sesuai pengaturan perangkat, jatuh ke dialog browser bila gagal. Panggil dari klik. */
  S.cetak = function (logis, kertas, opsi) {
    opsi = opsi || {};
    var pr = S.printer(), cols = S.kolom(pr.kertas || kertas), baris = S.susun(logis, cols), rangkap = Math.max(1, Math.min(3, +(opsi.rangkap || pr.rangkap) || 1));
    if (pr.metode === 'bluetooth' && BT.tersedia()) {
      var siapkan = BT.dev ? Promise.resolve() : BT.pilih();        // pilih printer langsung di dalam klik
      return siapkan.then(function () { return S.escpos(baris, cols, opsi); }).then(function (bytes) {
        var all = new Uint8Array(bytes.length * rangkap); for (var i = 0; i < rangkap; i++) all.set(bytes, i * bytes.length);
        return BT.kirim(all);
      }).then(function () { Toast.sukses('Terkirim ke ' + (BT.dev && BT.dev.name || 'printer') + '.'); return 'bluetooth'; })
        .catch(function (e) { if (e && e.name === 'NotFoundError') return null; Toast.info('Bluetooth gagal (' + (e.message || e) + '). Memakai dialog cetak.'); return viaBrowser(baris, cols, rangkap); });
    }
    if (pr.metode === 'rawbt' && S.android) {
      return S.escpos(baris, cols, opsi).then(function (bytes) {
        var all = new Uint8Array(bytes.length * rangkap); for (var i = 0; i < rangkap; i++) all.set(bytes, i * bytes.length);
        location.href = 'intent:base64,' + b64(all) + '#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;';
        return 'rawbt';
      });
    }
    return viaBrowser(baris, cols, rangkap);
  };
  /* Panel pengaturan printer PERANGKAT INI (dipakai kasir & halaman Pengaturan) */
  S.panelPrinter = function (wadah, buatContoh, kertasToko) {
    var gambar = function () {
      var pr = S.printer(), btOk = BT.tersedia();
      var opsi = [['browser', 'printer', 'Dialog cetak browser', 'Printer USB/LAN yang sudah terpasang di komputer, atau "Simpan sebagai PDF".', true],
        ['rawbt', 'smartphone', 'RawBT (Android)', 'Untuk printer Bluetooth biasa. Pasang aplikasi gratis "RawBT" dari Play Store, pasangkan printernya di sana.', S.android],
        ['bluetooth', 'bluetooth', 'Bluetooth langsung', 'Chrome/Edge + printer thermal Bluetooth LE. Pilih printer sekali setiap aplikasi dibuka.', btOk]];
      wadah.innerHTML = '<div class="pilih-jenis">' + opsi.map(function (o) {
        return '<label' + (o[4] ? '' : ' class="nonaktif"') + '><input type="radio" name="prMetode" value="' + o[0] + '"' + (pr.metode === o[0] ? ' checked' : '') + (o[4] ? '' : ' disabled') + '>' + ik(o[1], 's') +
          '<span><b>' + o[2] + '</b><small class="redup" style="display:block">' + o[3] + (o[4] ? '' : ' (tidak tersedia di perangkat/browser ini)') + '</small></span></label>';
      }).join('') + '</div>' +
        (pr.metode === 'bluetooth' && btOk ? '<div class="baris-atur"><div><b>' + ik('bluetooth', 's') + ' ' + esc(BT.dev ? (BT.dev.name || 'Printer') + (BT.siap() ? ' · tersambung' : ' · dipilih') : 'Belum ada printer dipilih') + '</b><small>Printer harus menyala & dekat.</small></div><button class="btn kecil" id="prPilihBt">' + (BT.dev ? 'Ganti' : 'Pilih printer') + '</button></div>' : '') +
        '<div class="baris-2" style="margin-top:12px"><div class="medan"><label>Lebar kertas</label><select class="input" id="prKertas"><option value="">Ikuti pengaturan toko (' + (kertasToko || 58) + ' mm)</option><option value="58">58 mm (32 kolom)</option><option value="80">80 mm (48 kolom)</option></select></div>' +
        '<div class="medan"><label>Rangkap</label><select class="input" id="prRangkap"><option value="1">1 lembar</option><option value="2">2 lembar</option><option value="3">3 lembar</option></select></div></div>' +
        '<div class="baris-atur"><div><b>Cetak otomatis setelah bayar</b><small>Struk langsung tercetak tanpa menekan tombol.</small></div><label class="saklar"><input type="checkbox" id="prOto"' + (pr.otomatis ? ' checked' : '') + '><span></span></label></div>' +
        '<div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn" id="prUji">' + ik('printer', 's') + 'Cetak uji coba</button></div>' +
        '<p class="mini redup" style="margin-top:8px">Pengaturan ini tersimpan di perangkat ini saja, sehingga tiap HP/tablet kasir boleh memakai printer berbeda.</p>';
      wadah.querySelector('#prKertas').value = pr.kertas || ''; wadah.querySelector('#prRangkap').value = String(pr.rangkap || 1);
    };
    gambar();
    wadah.addEventListener('change', function (e) {
      if (e.target.name === 'prMetode') { S.simpanPrinter({ metode: e.target.value }); gambar(); }
      if (e.target.id === 'prKertas') S.simpanPrinter({ kertas: e.target.value });
      if (e.target.id === 'prRangkap') S.simpanPrinter({ rangkap: +e.target.value });
      if (e.target.id === 'prOto') S.simpanPrinter({ otomatis: e.target.checked });
    });
    wadah.addEventListener('click', function (e) {
      if (e.target.closest('#prPilihBt')) BT.pilih().then(function () { Toast.sukses('Printer ' + (BT.dev.name || '') + ' tersambung.'); gambar(); }).catch(function (er) { if (er && er.name !== 'NotFoundError') Toast.galat('Gagal tersambung: ' + er.message); });
      if (e.target.closest('#prUji')) S.cetak(buatContoh(), kertasToko);
    });
  };
  S.pratinjau = function (logis, kertas) { var cols = S.kolom(S.printer().kertas || kertas); return S.html(S.susun(logis, cols), cols); };
  S.waUrl = function (hp, teks) {
    var n = String(hp || '').replace(/\D/g, ''); if (n.indexOf('0') === 0) n = '62' + n.slice(1);
    return 'https://wa.me/' + (n.length >= 10 ? n : '') + '?text=' + encodeURIComponent(teks);
  };
  S.teksWa = function (logis, kertas) { var cols = 32; return '```\n' + S.teks(S.susun(logis.filter(function (x) { return x.k !== 'gambar'; }), cols)) + '\n```'; };
  return S;
})();
