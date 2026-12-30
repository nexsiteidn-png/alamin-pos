/* =====================================================================
 * ALAMIN POS — Pembaca berkas Excel di perangkat (tanpa pustaka luar)  · v1.11.0
 *  .xlsx / .xlsm · .xls (Excel 97–2003) · .csv / .tsv / .txt · .xls yang isinya sebenarnya tabel HTML atau XML
 *  BacaExcel.berkas(file) → Promise<[{ nama, baris: [[sel, …], …] }]> ; sel: angka, teks, atau '' (tanggal → 'YYYY-MM-DD')
 *  Berkas tidak dikirim ke mana pun; hanya hasil yang sudah disetujui pengguna yang dikirim ke server.
 * ===================================================================== */
(function (g) {
  'use strict';
  var MAKS = 25 * 1024 * 1024, MAKS_KOL = 120, MAKS_BARIS = 50000;
  function salah(s) { var e = new Error(s); e.ramah = true; return e; }
  function tglSeri(n, th1904) {
    if (th1904) n += 1462; if (!(n >= 1 && n < 109575)) return n;                      // 1900–2199
    var d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5); return d.toISOString().slice(0, 10);
  }
  function fmtTanggal(id, pola) {
    if (pola === undefined) return (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58);
    var s = String(pola).replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, ''); return /[dy]/i.test(s) || (/m/i.test(s) && !/[h0#s]/i.test(s));
  }
  function rapikan(baris) {                                                              // samakan lebar, buang ekor kosong
    var lebar = 0, akhir = 0;
    for (var i = 0; i < baris.length; i++) { var b = baris[i] || (baris[i] = []); for (var j = Math.min(b.length, MAKS_KOL) - 1; j >= 0; j--) if (b[j] !== '' && b[j] != null) { if (j + 1 > lebar) lebar = j + 1; akhir = i + 1; break; } }
    return baris.slice(0, akhir).map(function (b) { var o = new Array(lebar); for (var j = 0; j < lebar; j++) o[j] = b[j] == null ? '' : b[j]; return o; });
  }

  /* ------------------------------------------------------------ ZIP + XLSX */
  function inflasi(u8) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(salah('Browser ini terlalu lama untuk membuka .xlsx. Perbarui Chrome, atau simpan berkasnya sebagai CSV.'));
    return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function bukaZip(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), i = u8.length - 22, min = Math.max(0, u8.length - 66000);
    while (i >= min && dv.getUint32(i, true) !== 0x06054b50) i--; if (i < min) throw salah('Berkas Excel rusak atau belum selesai diunduh.');
    var n = dv.getUint16(i + 10, true), p = dv.getUint32(i + 16, true), isi = {}, td = new TextDecoder();
    for (var k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var cara = dv.getUint16(p + 10, true), uk = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      isi[td.decode(u8.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/').replace(/^\//, '').toLowerCase()] = { cara: cara, uk: uk, lo: lo }; p += 46 + nl + xl + cl;
    }
    return { ada: function (f) { return !!isi[f.toLowerCase()]; }, teks: function (f) {
      var e = isi[f.toLowerCase()]; if (!e) return Promise.resolve('');
      var a = e.lo + 30 + dv.getUint16(e.lo + 26, true) + dv.getUint16(e.lo + 28, true), d = u8.subarray(a, a + e.uk);
      return (e.cara === 0 ? Promise.resolve(d) : inflasi(d)).then(function (x) { return new TextDecoder().decode(x); });
    } };
  }
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  function ent(s) { return s.indexOf('&') < 0 ? s : s.replace(/&(#x?[0-9a-f]+|\w+);/gi, function (m, k) { if (k.charAt(0) === '#') { var n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; } return ENT[k.toLowerCase()] || m; }); }
  function atr(s, k) { var m = s.match(new RegExp('(?:^|\\s)(?:\\w+:)?' + k + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')')); return m ? ent(m[1] !== undefined ? m[1] : m[2]) : ''; }
  function teksT(x) { var s = '', r = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g, m; x = x.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''); while ((m = r.exec(x))) s += m[1]; return ent(s).replace(/_x([0-9A-F]{4})_/g, function (a, h) { return String.fromCharCode(parseInt(h, 16)); }); }
  function kolRef(r) { var n = 0; for (var i = 0; i < r.length; i++) { var c = r.charCodeAt(i); if (c >= 97) c -= 32; if (c < 65 || c > 90) break; n = n * 26 + c - 64; } return n - 1; }
  function xlsx(u8) {
    var z = bukaZip(u8), dasar = 'xl/';
    if (!z.ada('xl/workbook.xml')) throw salah(z.ada('xl/workbook.bin') ? 'Format .xlsb belum didukung. Buka di Excel, lalu Simpan Sebagai .xlsx.' : z.ada('content.xml') ? 'Berkas .ods belum didukung. Simpan sebagai .xlsx dulu.' : 'Ini bukan berkas Excel.');
    return Promise.all([z.teks('xl/workbook.xml'), z.teks('xl/_rels/workbook.xml.rels'), z.teks('xl/sharedStrings.xml'), z.teks('xl/styles.xml')]).then(function (h) {
      var rel = {}, m, r = /<(?:\w+:)?Relationship\s([^>]*)>/g; while ((m = r.exec(h[1]))) { var t = atr(m[1], 'Target'); rel[atr(m[1], 'Id')] = t.charAt(0) === '/' ? t.slice(1) : (dasar + t).replace(/[^\/]+\/\.\.\//g, ''); }
      var ss = [], pos = 0; r = /<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g; while ((m = r.exec(h[2]))) ss.push(teksT(m[1] || ''));
      var fm = {}, xf = []; r = /<(?:\w+:)?numFmt\s([^>]*)>/g; while ((m = r.exec(h[3]))) fm[atr(m[1], 'numFmtId')] = atr(m[1], 'formatCode');
      var cx = h[3].match(/<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/); if (cx) { r = /<(?:\w+:)?xf\s([^>]*)>/g; while ((m = r.exec(cx[0]))) { var id = +atr(m[1], 'numFmtId'); xf.push(fmtTanggal(id, fm[id])); } }
      var th = /date1904\s*=\s*"(1|true)"/.test(h[0]), L = []; r = /<(?:\w+:)?sheet\s([^>]*)>/g;
      while ((m = r.exec(h[0]))) { var f = rel[atr(m[1], 'id')]; if (f && z.ada(f) && /worksheets\//.test(f)) L.push({ nama: atr(m[1], 'name'), f: f, sembunyi: /hidden/i.test(atr(m[1], 'state')) }); }
      return L.reduce(function (pr, l) {
        return pr.then(function (out) { return z.teks(l.f).then(function (x) { out.push({ nama: l.nama, sembunyi: l.sembunyi, baris: lembarX(x, ss, xf, th) }); return out; }); });
      }, Promise.resolve([]));
    });
  }
  function lembarX(x, ss, xf, th) {
    var out = [], rb = /<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g, m, urut = 0;
    while ((m = rb.exec(x))) {
      var no = +atr(m[1] || '', 'r') || urut + 1; urut = no; if (no > MAKS_BARIS) break; while (out.length < no - 1) out.push([]);
      var b = [], rc = /<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g, c, k = -1;
      while ((c = rc.exec(m[2] || ''))) {
        var a = c[1] || '', ref = atr(a, 'r'); k = ref ? kolRef(ref) : k + 1; if (k >= MAKS_KOL || !c[2]) continue;
        var t = atr(a, 't'), vm = c[2].match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/), v = vm ? ent(vm[1]) : '';
        while (b.length < k) b.push('');
        if (t === 's') v = ss[+v] === undefined ? '' : ss[+v]; else if (t === 'inlineStr') v = teksT(c[2]); else if (t === 'd') v = v.slice(0, 10); else if (t === 'e') v = ''; else if (t === 'b') v = v === '1' ? 'Ya' : 'Tidak';
        else if (t !== 'str' && v !== '') { v = Number(v); if (xf[+atr(a, 's') || 0]) v = tglSeri(v, th); }
        b[k] = v;
      }
      out[no - 1] = b;
    }
    return rapikan(out);
  }

  /* ------------------------------------------------------------ XLS (BIFF8 / BIFF5 di dalam OLE2) */
  function ole(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), sz = 1 << dv.getUint16(30, true), mini = 1 << dv.getUint16(32, true), dirS = dv.getInt32(48, true), batas = dv.getUint32(56, true), mfS = dv.getInt32(60, true), difS = dv.getInt32(68, true), fat = [], i;
    function off(s) { return (s + 1) * sz; }
    var dif = []; for (i = 0; i < 109; i++) dif.push(dv.getInt32(76 + i * 4, true));
    for (var jaga = 0; difS >= 0 && jaga < 1000; jaga++) { for (i = 0; i < sz / 4 - 1; i++) dif.push(dv.getInt32(off(difS) + i * 4, true)); difS = dv.getInt32(off(difS) + sz - 4, true); }
    dif.forEach(function (s) { if (s < 0 || off(s) + sz > u8.length) return; for (var j = 0; j < sz / 4; j++) fat.push(dv.getInt32(off(s) + j * 4, true)); });
    function rantai(s, uk) { var P = [], n = 0; while (s >= 0 && n++ < fat.length + 1) { P.push(u8.subarray(off(s), off(s) + sz)); s = fat[s]; } return gabung(P, uk); }
    function gabung(P, uk) { var t = P.reduce(function (a, b) { return a + b.length; }, 0), o = new Uint8Array(t), p = 0; P.forEach(function (x) { o.set(x, p); p += x.length; }); return uk === undefined ? o : o.subarray(0, uk); }
    var dir = rantai(dirS), dd = new DataView(dir.buffer), akar = null, buku = null;
    for (i = 0; i + 128 <= dir.length; i += 128) {
      var nl = dd.getUint16(i + 64, true), nm = ''; for (var q = 0; q + 2 < nl; q += 2) nm += String.fromCharCode(dd.getUint16(i + q, true));
      var e = { nm: nm, tipe: dir[i + 66], s: dd.getInt32(i + 116, true), uk: dd.getUint32(i + 120, true) };
      if (e.tipe === 5) akar = e; if (/^(workbook|book)$/i.test(nm) && e.tipe === 2 && (!buku || /^workbook$/i.test(nm))) buku = e;
    }
    if (!buku) throw salah('Berkas ini bukan Excel, atau dikunci dengan kata sandi.');
    if (buku.uk >= batas || !akar) return rantai(buku.s, buku.uk);
    var mf = rantai(mfS), md = new DataView(mf.buffer, mf.byteOffset, mf.byteLength), ms = rantai(akar.s), P = [], s = buku.s, n = 0;
    while (s >= 0 && n++ < 100000) { P.push(ms.subarray(s * mini, s * mini + mini)); s = md.getInt32(s * 4, true); } return gabung(P, buku.uk);
  }
  function xls(u8) {
    var d = ole(u8), dv = new DataView(d.buffer, d.byteOffset, d.byteLength), p = 0, sst = [], fm = {}, xf = [], L = [], th = false, b8 = true, latin = new TextDecoder('windows-1252');
    function u16(o) { return dv.getUint16(o, true); } function u32(o) { return dv.getUint32(o, true); }
    function rk(o) { var r = dv.getInt32(o, true), v; if (r & 2) v = r >> 2; else { var bf = new DataView(new ArrayBuffer(8)); bf.setInt32(4, r & 0xFFFFFFFC, true); v = bf.getFloat64(0, true); } return r & 1 ? v / 100 : v; }
    function teks16(o, n) { var s = ''; for (var i = 0; i < n; i++) s += String.fromCharCode(u16(o + i * 2)); return s; }
    function str(o, n) { var f = d[o]; o++; return f & 1 ? teks16(o, n) : latin1(o, n); }
    function latin1(o, n) { var s = ''; for (var i = 0; i < n; i++) s += String.fromCharCode(d[o + i]); return s; }
    function bacaSst(potong) {                                                           // SST boleh terpotong di rekaman CONTINUE
      var pi = 0, o = potong[0][0] + 8, akhir = potong[0][1], n = u32(potong[0][0] + 4);
      function maju() { pi++; if (pi >= potong.length) return false; o = potong[pi][0]; akhir = potong[pi][1]; return true; }
      for (var i = 0; i < n; i++) {
        if (o >= akhir && !maju()) break;
        var len = u16(o), f = d[o + 2], runs = 0, ext = 0, s = ''; o += 3; if (f & 8) { runs = u16(o); o += 2; } if (f & 4) { ext = u32(o); o += 4; }
        var lebar = f & 1;
        while (len > 0) {
          if (o >= akhir) { if (!maju()) break; lebar = d[o] & 1; o++; }
          var muat = Math.min(len, lebar ? (akhir - o) >> 1 : akhir - o); if (muat <= 0) { o = akhir; continue; }
          s += lebar ? teks16(o, muat) : latin1(o, muat); o += lebar ? muat * 2 : muat; len -= muat;
        }
        var lewat = runs * 4 + ext; while (lewat > 0) { if (o >= akhir && !maju()) break; var y = Math.min(lewat, akhir - o); o += y; lewat -= y; }
        sst.push(s);
      }
    }
    var lembar = null, rows = null, tunggu = null;
    function isi(r, c, x, v) { if (!rows || r >= MAKS_BARIS || c >= MAKS_KOL) return; while (rows.length <= r) rows.push([]); var b = rows[r]; while (b.length < c) b.push(''); b[c] = typeof v === 'number' && xf[x] ? tglSeri(v, th) : v; }
    var dalam = 0;
    while (p + 4 <= d.length) {
      var id = u16(p), n = u16(p + 2), o = p + 4; p = o + n; if (p > d.length) break;
      if (id === 0x809) {
        var tipe = u16(o + 2); if (tipe === 5) b8 = u16(o) >= 0x600; dalam++;
        if (tipe === 0x10 || tipe === 0x20 || tipe === 6) { lembar = null; L.forEach(function (l) { if (l.o === o - 4) lembar = l; }); if (dalam === 1 && lembar && tipe === 0x10) rows = lembar.baris; }
        continue;
      }
      if (id === 0x0A) { dalam = Math.max(0, dalam - 1); if (!dalam) rows = null; continue; }
      if (id === 0x2F) throw salah('Berkas Excel ini dikunci dengan kata sandi. Buka kuncinya dulu, lalu simpan ulang.');
      if (id === 0x22) th = u16(o) === 1;
      else if (id === 0x85) { var ln = d[o + 6]; L.push({ o: u32(o), sembunyi: (d[o + 4] & 3) > 0, tipe: d[o + 5], nama: b8 ? str(o + 7, ln) : latin1(o + 7, ln), baris: [] }); }
      else if (id === 0x41E) fm[u16(o)] = b8 ? str(o + 4, u16(o + 2)) : latin1(o + 3, d[o + 2]);
      else if (id === 0xE0) { var fi = u16(o + 2); xf.push(fmtTanggal(fi, fm[fi])); }
      else if (id === 0xFC) { var P = [[o, o + n]]; while (p + 4 <= d.length && u16(p) === 0x3C) { var m = u16(p + 2); P.push([p + 4, p + 4 + m]); p += 4 + m; } bacaSst(P); }
      else if (rows && dalam === 1) {
        if (id === 0xFD) isi(u16(o), u16(o + 2), 0, sst[u32(o + 6)] || '');
        else if (id === 0x203) isi(u16(o), u16(o + 2), u16(o + 4), dv.getFloat64(o + 6, true));
        else if (id === 0x27E) isi(u16(o), u16(o + 2), u16(o + 4), rk(o + 6));
        else if (id === 0xBD) { var r0 = u16(o), c0 = u16(o + 2), jm = (n - 6) / 6; for (var i = 0; i < jm; i++) isi(r0, c0 + i, u16(o + 4 + i * 6), rk(o + 6 + i * 6)); }
        else if (id === 0x204 || id === 0xD6) isi(u16(o), u16(o + 2), 0, b8 ? str(o + 8, u16(o + 6)) : latin1(o + 8, u16(o + 6)));
        else if (id === 6) { if (u16(o + 12) === 0xFFFF) { if (d[o + 6] === 0) tunggu = [u16(o), u16(o + 2)]; else if (d[o + 6] === 1) isi(u16(o), u16(o + 2), 0, d[o + 8] ? 'Ya' : 'Tidak'); } else isi(u16(o), u16(o + 2), u16(o + 4), dv.getFloat64(o + 6, true)); }
        else if (id === 0x207 && tunggu) { isi(tunggu[0], tunggu[1], 0, b8 ? str(o + 2, u16(o)) : latin1(o + 2, u16(o))); tunggu = null; }
      }
    }
    return L.filter(function (l) { return l.tipe === 0; }).map(function (l) { return { nama: l.nama, sembunyi: l.sembunyi, baris: rapikan(l.baris) }; });
  }

  /* ------------------------------------------------------------ teks: CSV, HTML, XML 2003 */
  function dekode(u8) {
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2)); if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^\uFEFF/, ''); } catch (e) { return new TextDecoder('windows-1252').decode(u8); }
  }
  function csv(s) {
    var m = s.match(/^sep=(.)\r?\n/i), pem; if (m) { pem = m[1]; s = s.slice(m[0].length); }
    if (!pem) { var hit = { ';': 0, ',': 0, '\t': 0, '|': 0 }, q = false, baris = 0; for (var i = 0; i < s.length && baris < 10; i++) { var c = s[i]; if (c === '"') q = !q; else if (!q) { if (c === '\n') baris++; else if (hit[c] !== undefined) hit[c]++; } } pem = Object.keys(hit).sort(function (a, b) { return hit[b] - hit[a]; })[0]; }
    var out = [], b = [], v = '', kut = false;
    for (var j = 0; j < s.length; j++) {
      var h = s[j];
      if (kut) { if (h === '"') { if (s[j + 1] === '"') { v += '"'; j++; } else kut = false; } else v += h; }
      else if (h === '"' && v === '') kut = true; else if (h === pem) { b.push(v); v = ''; }
      else if (h === '\n' || h === '\r') { if (h === '\r' && s[j + 1] === '\n') j++; b.push(v); out.push(b); b = []; v = ''; if (out.length > MAKS_BARIS) break; }
      else v += h;
    }
    if (v !== '' || b.length) { b.push(v); out.push(b); }
    return rapikan(out.map(function (r) { return r.map(function (x) { return x.trim().replace(/^="?([^"]*)"?$/, '$1'); }); }));
  }
  function html(s) {
    var d = new DOMParser().parseFromString(s, 'text/html'), L = [];                     // hanya dibaca; skrip di dalamnya tidak pernah berjalan
    d.querySelectorAll('table').forEach(function (t, i) {
      if (t.querySelector('table')) return; var sisa = [], out = [];
      Array.prototype.slice.call(t.rows, 0, MAKS_BARIS).forEach(function (tr) {
        var b = [], k = 0; function taruh(v) { while (sisa[k] > 0) { sisa[k]--; b[k++] = ''; } b[k++] = v; }
        Array.prototype.forEach.call(tr.cells, function (td) { var a = k, rs = td.rowSpan || 1, cs = Math.min(td.colSpan || 1, MAKS_KOL); while (sisa[a] > 0) a++; taruh(td.textContent.replace(/\s+/g, ' ').trim()); for (var c = 1; c < cs; c++) taruh(''); if (rs > 1) for (var x = a; x < a + cs; x++) sisa[x] = rs - 1; });
        out.push(b);
      });
      out = rapikan(out); if (out.length > 1) L.push({ nama: 'Tabel ' + (i + 1), baris: out });
    });
    return L;
  }
  function xml2003(s) {
    var d = new DOMParser().parseFromString(s, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw salah('Berkas XML Excel ini rusak.');
    var ns = '*'; return Array.prototype.map.call(d.getElementsByTagNameNS(ns, 'Worksheet'), function (w) {
      var out = [], r = 0;
      Array.prototype.forEach.call(w.getElementsByTagNameNS(ns, 'Row'), function (row) {
        var ix = +(row.getAttribute('ss:Index') || 0); if (ix) r = ix - 1; if (r > MAKS_BARIS) return; while (out.length < r) out.push([]); var b = [], k = 0;
        Array.prototype.forEach.call(row.getElementsByTagNameNS(ns, 'Cell'), function (c) {
          var ci = +(c.getAttribute('ss:Index') || 0); if (ci) { while (k < ci - 1 && k < MAKS_KOL) { b[k] = ''; k++; } }
          var x = c.getElementsByTagNameNS(ns, 'Data')[0], v = x ? x.textContent : '', t = x ? x.getAttribute('ss:Type') : ''; b[k++] = t === 'Number' && v !== '' ? Number(v) : t === 'DateTime' ? v.slice(0, 10) : v; k += +(c.getAttribute('ss:MergeAcross') || 0);
        });
        out[r++] = b;
      });
      return { nama: w.getAttribute('ss:Name') || 'Lembar', baris: rapikan(out) };
    });
  }

  function dariByte(u8, nama) {
    if (!u8.length) return Promise.reject(salah('Berkasnya kosong.'));
    return Promise.resolve().then(function () {
      if (u8[0] === 0x50 && u8[1] === 0x4B) return xlsx(u8);
      if (u8[0] === 0xD0 && u8[1] === 0xCF && u8[2] === 0x11 && u8[3] === 0xE0) return xls(u8);
      if (u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44) throw salah('Ini berkas PDF. Ekspor ulang dari kasir lama sebagai Excel atau CSV.');
      var s = dekode(u8), awal = s.slice(0, 3000);
      if (/urn:schemas-microsoft-com:office:spreadsheet/.test(awal) && /<(\w+:)?Workbook/.test(awal)) return xml2003(s);
      if (/<(html|table|!doctype html|meta|style)/i.test(awal)) return html(s);
      if (/[\u0000-\u0008]/.test(awal)) throw salah('Jenis berkas ini tidak dikenali. Simpan sebagai .xlsx atau .csv.');
      return [{ nama: 'CSV', baris: csv(s) }];
    }).then(function (L) {
      L = L.filter(function (l) { return l.baris.length; }); var tampak = L.filter(function (l) { return !l.sembunyi; }); L = tampak.length ? tampak : L;
      if (!L.length) throw salah('Tidak ada tabel berisi data di berkas ini.'); return L;
    }).catch(function (e) { throw e.ramah ? e : salah('Berkas tidak bisa dibaca' + (nama ? ' (' + nama + ')' : '') + '. Buka di Excel, lalu Simpan Sebagai .xlsx dan coba lagi.'); });
  }
  g.BacaExcel = { berkas: function (f) { if (f.size > MAKS) return Promise.reject(salah('Berkas terlalu besar (maksimal 25 MB).')); return new Response(f).arrayBuffer().then(function (b) { return dariByte(new Uint8Array(b), f.name); }); }, dariByte: dariByte };
})(typeof window !== 'undefined' ? window : globalThis);
