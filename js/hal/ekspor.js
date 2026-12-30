/* =====================================================================
 * Ekspor laporan → Excel (.xlsx) & PDF, dibuat langsung di peramban (tanpa pustaka luar, tanpa kuota server).
 *   Ekspor.excel(lap) · Ekspor.pdf(lap)  — lap = keluaran aksi laporan.data (+ toko: kop apotek)
 * XLSX: OOXML minimal (sel inlineStr, format Rp/angka/persen/tanggal, judul, baris kepala beku, filter otomatis).
 * PDF : A4 (otomatis mendatar bila kolom banyak), font standar Helvetica, kop apotek + logo, tabel berhalaman,
 *       kepala tabel diulang tiap halaman, nomor halaman. Dikompres bila peramban mendukung CompressionStream.
 * ===================================================================== */
(function () {
  'use strict';
  var enc = new TextEncoder();
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  /* ---------- ZIP (tanpa kompresi) ---------- */
  function zip(files, mime) {
    var bag = [], pusat = [], off = 0, d = new Date();
    var jam = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, tgl = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    files.forEach(function (f) {
      var nama = enc.encode(f.nama), data = typeof f.isi === 'string' ? enc.encode(f.isi) : f.isi, crc = crc32(data);
      var l = new DataView(new ArrayBuffer(30));
      l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true); l.setUint16(10, jam, true); l.setUint16(12, tgl, true);
      l.setUint32(14, crc, true); l.setUint32(18, data.length, true); l.setUint32(22, data.length, true); l.setUint16(26, nama.length, true);
      bag.push(new Uint8Array(l.buffer), nama, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, jam, true); c.setUint16(14, tgl, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nama.length, true); c.setUint32(42, off, true);
      pusat.push(new Uint8Array(c.buffer), nama);
      off += 30 + nama.length + data.length;
    });
    var uk = pusat.reduce(function (s, b) { return s + b.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, uk, true); e.setUint32(16, off, true);
    return new Blob(bag.concat(pusat, [new Uint8Array(e.buffer)]), { type: mime });
  }

  /* ---------- bantu ---------- */
  function xe(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function kol(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function serial(t) {   // 'YYYY-MM-DD[ HH:mm]' → nomor seri tanggal Excel
    var m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/); if (!m) return null;
    return (Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) - Date.UTC(1899, 11, 30)) / 864e5;
  }
  function namaBerkas(lap, ext) {
    var p = lap.periode || {}, rentang = lap.jenis === 'stok' || lap.jenis === 'kedaluwarsa' || lap.jenis === 'opname' ? (p.dari || '') : (p.dari === p.sampai ? p.dari : p.dari + '_sd_' + p.sampai);
    return ((lap.jenis === 'opname' ? '' : 'Laporan ') + lap.judul + ' ' + (rentang || '')).replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim() + '.' + ext;
  }
  function unduh(blob, nama) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = nama; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function teksNilai(v, j) {
    if (v === '' || v == null) return '';
    if (j === 'rp') return Fmt.rp(v);
    if (j === 'n') return Fmt.angka(v, Math.round(v) === v ? 0 : 2);
    if (j === 'p') return Fmt.angka(v, 1) + '%';
    if (j === 'd') return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? Fmt.tgl(String(v).slice(0, 10)) : String(v);
    if (j === 'w') { var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1].slice(2) + ' ' + m[4] : String(v); }
    return String(v);
  }

  /* =================================================================== XLSX */
  var S = { teks: 0, judul: 1, kepala: 2, rp: 3, n0: 4, n2: 5, p: 6, d: 7, w: 8, tTeks: 9, tRp: 10, tN0: 11, tN2: 12, tP: 13, ket: 14, kepalaKanan: 15, sub: 16, utama: 17, utamaRp: 18 };
  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="4"><numFmt numFmtId="164" formatCode="&quot;Rp&quot;\\ #,##0;\\-&quot;Rp&quot;\\ #,##0"/><numFmt numFmtId="165" formatCode="0.0&quot;%&quot;"/>' +
    '<numFmt numFmtId="166" formatCode="dd/mm/yyyy"/><numFmt numFmtId="167" formatCode="dd/mm/yyyy hh:mm"/></numFmts>' +
    '<fonts count="5"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF9A3412"/><name val="Calibri"/></font>' +
    '<font><i/><sz val="9"/><color rgb="FF6B7280"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFEDD5"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFED7AA"/></patternFill></fill></fills>' +
    '<borders count="3"><border/><border><bottom style="thin"><color rgb="FFF97316"/></bottom></border><border><top style="thin"><color rgb="FF9CA3AF"/></top></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="19">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +                                                   // 0 teks
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1"/>' +                                      // 1 judul
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +   // 2 kepala
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>' +                            // 3 rp
    '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>' +                              // 4 angka bulat
    '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>' +                              // 5 angka desimal
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>' +                            // 6 persen
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>' +   // 7 tanggal
    '<xf numFmtId="167" fontId="0" fillId="0" borderId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>' +   // 8 waktu
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="2" applyFont="1" applyFill="1" applyBorder="1"/>' +       // 9 total teks
    '<xf numFmtId="164" fontId="1" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +   // 10 total rp
    '<xf numFmtId="3" fontId="1" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +     // 11 total angka
    '<xf numFmtId="4" fontId="1" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +     // 12 total desimal
    '<xf numFmtId="165" fontId="1" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +   // 13 total persen
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" applyFont="1"/>' +                                      // 14 keterangan
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>' +   // 15 kepala kanan
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyAlignment="1"><alignment indent="2"/></xf>' +      // 16 sub (laba rugi)
    '<xf numFmtId="0" fontId="4" fillId="4" borderId="2" applyFont="1" applyFill="1" applyBorder="1"/>' +       // 17 utama teks
    '<xf numFmtId="164" fontId="4" fillId="4" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +   // 18 utama rp
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function sel(ref, v, j, mode) {      // mode: '' | 'total' | 'tebal' | 'utama' | 'sub'
    if (v === '' || v == null) return mode === 'total' || mode === 'utama' ? '<c r="' + ref + '" s="' + (mode === 'utama' ? S.utama : S.tTeks) + '"/>' : '';
    var total = mode === 'total' || mode === 'tebal', utama = mode === 'utama';
    if ((j === 'rp' || j === 'n' || j === 'p') && typeof v === 'number' && isFinite(v)) {
      var s = j === 'rp' ? (utama ? S.utamaRp : total ? S.tRp : S.rp) : j === 'p' ? (total ? S.tP : S.p) : (Math.round(v) === v ? (total ? S.tN0 : S.n0) : (total ? S.tN2 : S.n2));
      return '<c r="' + ref + '" s="' + s + '"><v>' + v + '</v></c>';
    }
    if ((j === 'd' || j === 'w') && serial(v) != null && !total) return '<c r="' + ref + '" s="' + (j === 'd' ? S.d : S.w) + '"><v>' + serial(v) + '</v></c>';
    var st = utama ? S.utama : total ? S.tTeks : mode === 'sub' ? S.sub : S.teks;
    return '<c r="' + ref + '" t="inlineStr" s="' + st + '"><is><t xml:space="preserve">' + xe(v) + '</t></is></c>';
  }
  function lembar(judulAtas, sub, tabel) {
    var r = [], n = tabel.kolom.length, rowNo = 0;
    function baris(sels, tinggi) { rowNo++; r.push('<row r="' + rowNo + '"' + (tinggi ? ' ht="' + tinggi + '" customHeight="1"' : '') + '>' + sels.join('') + '</row>'); }
    baris([sel('A1', judulAtas, 't').replace('s="0"', 's="' + S.judul + '"')], 22);
    baris([sel('A2', sub, 't').replace('s="0"', 's="' + S.ket + '"')]);
    if (tabel.catatan) baris([sel('A3', tabel.catatan, 't').replace('s="0"', 's="' + S.ket + '"')]); else baris([]);
    var kepalaRow = rowNo + 1;
    baris(tabel.kolom.map(function (k, i) { var kanan = k[1] === 'rp' || k[1] === 'n' || k[1] === 'p'; return '<c r="' + kol(i) + kepalaRow + '" t="inlineStr" s="' + (kanan ? S.kepalaKanan : S.kepala) + '"><is><t>' + xe(k[0]) + '</t></is></c>'; }), 30);
    tabel.baris.forEach(function (b, bi) {
      var g = tabel.gaya ? tabel.gaya[bi] : '', mode = g === 'tebal' ? 'tebal' : g === 'utama' ? 'utama' : g === 'sub' ? 'sub' : '', no = rowNo + 1;
      baris(b.map(function (v, i) { return sel(kol(i) + no, v, tabel.kolom[i][1], i === 0 && mode === 'sub' ? 'sub' : (mode === 'sub' ? '' : mode)); }));
    });
    if (tabel.total) { var nt = rowNo + 1; baris(tabel.total.map(function (v, i) { return sel(kol(i) + nt, v, tabel.kolom[i][1], 'total'); })); }
    var cols = '<cols>' + tabel.kolom.map(function (k, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.max(6, Math.min(60, (k[2] || 12) + 2)) + '" customWidth="1"/>'; }).join('') + '</cols>';
    var akhir = kepalaRow + tabel.baris.length;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="' + kepalaRow + '" topLeftCell="A' + (kepalaRow + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/>' + cols + '<sheetData>' + r.join('') + '</sheetData>' +
      (tabel.baris.length && !tabel.gaya ? '<autoFilter ref="A' + kepalaRow + ':' + kol(n - 1) + akhir + '"/>' : '') +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="' + (n > 8 ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/></worksheet>';
  }
  function excel(lap) {
    var toko = lap.toko || {}, atas = (toko.nama || 'Apotek') + ' — ' + lap.judul, sub = 'Periode: ' + lap.periode.label + ' · Dicetak ' + lap.dibuat + ' oleh ' + (lap.oleh || '') + ' · AL AMIN POS';
    var lembaran = [], dipakai = {};
    function namaLembar(s) { var x = String(s).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 28).trim() || 'Lembar', y = x, i = 2; while (dipakai[y.toLowerCase()]) y = x.slice(0, 26) + ' ' + i++; dipakai[y.toLowerCase()] = 1; return y; }
    if (lap.ringkasan && lap.ringkasan.length) {         // lembar Ringkasan: nilai campuran (Rp / angka / persen / teks) dengan gaya per baris
      var xml = lembar(atas, sub, { kolom: [['Ringkasan', 't', 34], ['Nilai', 't', 24]], baris: [], catatan: (lap.catatan || []).join(' ') });
      var rows = lap.ringkasan.map(function (x, i) { var no = 5 + i; return '<row r="' + no + '">' + sel('A' + no, x[0], 't') + sel('B' + no, x[1], x[2] === 't' ? 't' : x[2]) + '</row>'; }).join('');
      lembaran.push({ nama: namaLembar('Ringkasan'), xml: xml.replace('</sheetData>', rows + '</sheetData>') });
    }
    lap.tabel.forEach(function (t) { lembaran.push({ nama: namaLembar(t.judul), xml: lembar(atas, sub + ' · ' + t.judul, t) }); });
    var files = [
      { nama: '[Content_Types].xml', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        lembaran.map(function (l, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
      { nama: '_rels/.rels', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { nama: 'docProps/core.xml', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>' + xe(atas) + '</dc:title><dc:creator>AL AMIN POS</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</dcterms:created></cp:coreProperties>' },
      { nama: 'xl/workbook.xml', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        lembaran.map(function (l, i) { return '<sheet name="' + xe(l.nama) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' },
      { nama: 'xl/_rels/workbook.xml.rels', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        lembaran.map(function (l, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (lembaran.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { nama: 'xl/styles.xml', isi: STYLES }
    ].concat(lembaran.map(function (l, i) { return { nama: 'xl/worksheets/sheet' + (i + 1) + '.xml', isi: l.xml }; }));
    var blob = zip(files, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), nama = namaBerkas(lap, 'xlsx');
    return { blob: blob, nama: nama };
  }

  /* =================================================================== PDF */
  // Lebar huruf Helvetica & Helvetica-Bold (AFM standar, per 1000 em) untuk kode 32–126
  var WH = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  var WB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  var WIN = { '€': [0x80, 556], '‚': [0x82, 222], '„': [0x84, 333], '…': [0x85, 1000], '‘': [0x91, 222], '’': [0x92, 222], '“': [0x93, 333], '”': [0x94, 333], '•': [0x95, 350], '–': [0x96, 556], '—': [0x97, 1000],
    '›': [0x9B, 333], '‹': [0x8B, 333], '·': [0xB7, 278], '×': [0xD7, 584], '°': [0xB0, 400], 'é': [0xE9, 556], 'è': [0xE8, 556], 'à': [0xE0, 556], 'ö': [0xF6, 556], 'ü': [0xFC, 556], ' ': [0x20, 278], '−': [0x2D, 333] };
  var GANTI = { '≤': '<=', '≥': '>=', '✓': 'v', '→': '->', '←': '<-', '\u2009': ' ', '\u202F': ' ' };
  function bersih(s) { return String(s == null ? '' : s).replace(/[≤≥✓→←\u2009\u202F]/g, function (c) { return GANTI[c]; }); }
  function lebar(s, uk, tebal) { s = bersih(s); var w = 0, t = tebal ? WB : WH; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); w += c >= 32 && c <= 126 ? t[c - 32] : (WIN[s[i]] ? WIN[s[i]][1] : 556); } return w * uk / 1000; }
  function pdfStr(s) {
    s = bersih(s); var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i), b = c >= 32 && c <= 126 ? c : (WIN[s[i]] ? WIN[s[i]][0] : 63);
      if (b === 40 || b === 41 || b === 92) o += '\\' + String.fromCharCode(b); else if (b < 32 || b > 126) o += '\\' + ('00' + b.toString(8)).slice(-3); else o += String.fromCharCode(b);
    }
    return '(' + o + ')';
  }
  function potong(s, maks, uk, tebal) {
    s = bersih(s); if (lebar(s, uk, tebal) <= maks) return s;
    while (s.length > 1 && lebar(s + '…', uk, tebal) > maks) s = s.slice(0, -1);
    return s + '…';
  }
  function warna(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(function (x) { return x.toFixed(3); }).join(' '); }

  function logoJpeg(src) {
    return new Promise(function (ok) {
      if (!src) return ok(null);
      var img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          var s = 160, k = Math.min(1, s / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
          var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
          var b64 = c.toDataURL('image/jpeg', 0.9).split(',')[1], bin = atob(b64), u = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
          ok({ data: u, w: c.width, h: c.height });
        } catch (e) { ok(null); }          // logo dari domain lain tanpa CORS → PDF tanpa logo
      };
      img.onerror = function () { ok(null); };
      img.src = src;
    });
  }
  function kompres(bytes) {
    if (!window.CompressionStream) return Promise.resolve(null);
    try {
      var cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(bytes); w.close();
      return new Response(cs.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  function pdf(lap) {
    var toko = lap.toko || {};
    var lebarTot = lap.tabel.reduce(function (m, t) { return Math.max(m, t.kolom.reduce(function (s, k) { return s + (k[2] || 12); }, 0)); }, 0);
    var mendatar = lebarTot > 125 || lap.tabel.some(function (t) { return t.kolom.length > 8; });
    var PW = mendatar ? 841.89 : 595.28, PH = mendatar ? 595.28 : 841.89, M = 32, CW = PW - 2 * M;
    var UK = mendatar && lebarTot > 190 ? 6.8 : 7.6, BT = UK * (lap.garisIsi ? 2.7 : 1.95);      // garisIsi: lembar yang ditulisi tangan, baris lebih tinggi & bergaris
    var halaman = [], isi = null, y = 0;
    function halBaru() { isi = []; halaman.push(isi); y = PH - M; kop(); }
    function teks(x, yy, s, uk, tebal, rgb, kanan, miring) {
      var w = kanan ? lebar(s, uk, tebal) : 0;
      isi.push('BT /' + (miring ? 'F3' : tebal ? 'F2' : 'F1') + ' ' + uk + ' Tf ' + (rgb ? warna(rgb) + ' rg ' : '0.122 0.161 0.216 rg ') + (x - w).toFixed(2) + ' ' + yy.toFixed(2) + ' Td ' + pdfStr(s) + ' Tj ET');
    }
    function kotak(x, yy, w, h, rgb) { isi.push(warna(rgb) + ' rg ' + x.toFixed(2) + ' ' + yy.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f'); }
    function garis(x1, yy, x2, rgb, tebal) { isi.push(warna(rgb) + ' RG ' + (tebal || 0.6) + ' w ' + x1.toFixed(2) + ' ' + yy.toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + yy.toFixed(2) + ' l S'); }
    var adaLogo = false;
    function kop() {
      var x = M;
      if (adaLogo) { isi.push('q 30 0 0 30 ' + M + ' ' + (y - 30).toFixed(2) + ' cm /Im1 Do Q'); x = M + 38; }
      teks(x, y - 11, toko.nama || 'Apotek', 11.5, true, '#9A3412');
      teks(x, y - 21, potong([toko.alamat, toko.telepon ? 'Telp ' + toko.telepon : ''].filter(Boolean).join(' · '), CW * 0.55, 7.2), 7.2, false, '#4B5563');
      teks(x, y - 29.5, potong([toko.sia, toko.apoteker].filter(Boolean).join(' · '), CW * 0.55, 7.2), 7.2, false, '#4B5563');
      teks(PW - M, y - 12, lap.judul, 12, true, '#111827', true);
      teks(PW - M, y - 23, (lap.garisIsi ? '' : 'Periode: ') + lap.periode.label, 8, false, '#374151', true);
      y -= 36; garis(M, y, PW - M, '#F97316', 1.2); y -= 12;
    }
    function ruang(h) { if (y - h < M + 22) halBaru(); }
    function ringkasan() {
      var R = lap.ringkasan || []; if (!R.length) return;
      var per = mendatar ? 6 : 4, gap = 6, w = (CW - gap * (per - 1)) / per, h = 34;
      for (var i = 0; i < R.length; i += per) {
        ruang(h + 6);
        R.slice(i, i + per).forEach(function (x, j) {
          var xx = M + j * (w + gap); kotak(xx, y - h, w, h, i === 0 && j === 0 ? '#FFEDD5' : '#F9FAFB');
          teks(xx + 7, y - 11, potong(x[0], w - 12, 6.8), 6.8, false, '#6B7280');
          teks(xx + 7, y - 25, potong(teksNilai(x[1], x[2]), w - 12, 10.5, true), 10.5, true, '#111827');
        });
        y -= h + 6;
      }
      y -= 4;
    }
    function tabel(t) {
      var lb = t.kolom.map(function (k) { return k[2] || 12; }), tot = lb.reduce(function (s, v) { return s + v; }, 0), W = lb.map(function (v) { return v / tot * CW; });
      var X = [M]; W.forEach(function (w, i) { X.push(X[i] + w); });
      function kanan(i) { var j = t.kolom[i][1]; return j === 'rp' || j === 'n' || j === 'p'; }
      function kiri(i) { return X[i] + (i > 0 && kanan(i - 1) ? 10 : 3); }      // teks sesudah kolom angka: beri jarak lebih
      function kepala() {
        var h = UK * 2.6; kotak(M, y - h, CW, h, '#FFEDD5');
        t.kolom.forEach(function (k, i) {
          var kata = bersih(k[0]), baris1 = potong(kata, W[i] - 6, UK, true), sisa = '';
          if (baris1 !== kata && kata.indexOf(' ') > 0) {           // kepala panjang: pecah jadi 2 baris
            var ks = kata.split(' '), a = ''; while (ks.length && lebar((a ? a + ' ' : '') + ks[0], UK, true) <= W[i] - 6) a += (a ? ' ' : '') + ks.shift();
            if (a) { baris1 = a; sisa = potong(ks.join(' '), W[i] - 6, UK, true); }
          }
          var xx = kanan(i) ? X[i + 1] - 3 : kiri(i);
          teks(xx, y - (sisa ? UK * 1.15 : UK * 1.65), baris1, UK, true, '#7C2D12', kanan(i)); if (sisa) teks(xx, y - UK * 2.2, sisa, UK, true, '#7C2D12', kanan(i));
        });
        y -= h; garis(M, y, PW - M, '#F97316', 0.8);
      }
      ruang(30 + BT * 3);
      teks(M, y - 9, t.judul, 9.5, true, '#111827'); y -= 15;
      if (!t.baris.length) { teks(M, y - 8, 'Tidak ada data pada periode ini.', UK, false, '#6B7280', false, true); y -= 18; return; }
      kepala();
      t.baris.forEach(function (b, bi) {
        if (y - BT < M + 22) { halBaru(); teks(M, y - 9, t.judul + ' (lanjutan)', 9, true, '#374151'); y -= 15; kepala(); }
        var g = t.gaya ? t.gaya[bi] : '', tebal = g === 'tebal' || g === 'utama';
        if (g === 'utama') kotak(M, y - BT, CW, BT, '#FED7AA'); else if (bi % 2 === 1 && !lap.garisIsi) kotak(M, y - BT, CW, BT, '#F9FAFB');
        if (g === 'tebal') garis(M, y, PW - M, '#9CA3AF', 0.5);
        b.forEach(function (v, i) {
          var s = teksNilai(v, t.kolom[i][1]), ind = i === 0 && g === 'sub' ? 10 : 0;
          teks(kanan(i) ? X[i + 1] - 3 : kiri(i) + ind, y - BT + UK * (lap.garisIsi ? 1 : 0.62), potong(s, W[i] - 6 - ind, UK, tebal), UK, tebal, v < 0 && kanan(i) ? '#B91C1C' : '#1F2937', kanan(i));
        });
        y -= BT;
        if (lap.garisIsi) { garis(M, y, PW - M, '#9CA3AF', 0.5); X.forEach(function (x) { isi.push(warna('#9CA3AF') + ' RG 0.5 w ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' m ' + x.toFixed(2) + ' ' + (y + BT).toFixed(2) + ' l S'); }); }
      });
      if (t.total) {
        ruang(BT + 2); kotak(M, y - BT - 1, CW, BT + 1, '#F3F4F6'); garis(M, y, PW - M, '#6B7280', 0.7);
        t.total.forEach(function (v, i) { teks(kanan(i) ? X[i + 1] - 3 : kiri(i), y - BT + UK * 0.55, potong(teksNilai(v, t.kolom[i][1]), W[i] - 6, UK, true), UK, true, '#111827', kanan(i)); });
        y -= BT + 1;
      }
      if (t.catatan) { ruang(14); teks(M, y - 9, potong(t.catatan, CW, 6.8), 6.8, false, '#6B7280', false, true); y -= 12; }
      y -= 10;
    }
    return logoJpeg(toko.logo).then(function (lg) {
      adaLogo = !!lg;
      halBaru(); ringkasan();
      (lap.catatan || []).forEach(function (c) { ruang(12); teks(M, y - 8, potong(c, CW, 7.2), 7.2, false, '#9A3412', false, true); y -= 12; });
      lap.tabel.forEach(tabel);
      halaman.forEach(function (h, i) {
        isi = h;
        garis(M, M + 12, PW - M, '#E5E7EB', 0.5);
        teks(M, M + 2, potong('Dicetak ' + lap.dibuat + ' oleh ' + (lap.oleh || '-') + ' · AL AMIN POS', CW * 0.7, 6.8), 6.8, false, '#6B7280');
        teks(PW - M, M + 2, 'Halaman ' + (i + 1) + ' dari ' + halaman.length, 6.8, false, '#6B7280', true);
      });
      return Promise.all(halaman.map(function (h) { var b = enc.encode(h.join('\n')); return kompres(b).then(function (z) { return z ? { data: z, flate: true } : { data: b, flate: false }; }); })).then(function (aliran) {
        // ---- rakit berkas PDF (objek, xref, trailer)
        var bag = [], off = 0, posisi = [];
        function tulis(x) { var b = typeof x === 'string' ? (function (s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; })(x) : x; bag.push(b); off += b.length; }
        function obj(n, isiObj) { posisi[n] = off; tulis(n + ' 0 obj\n'); isiObj(); tulis('\nendobj\n'); }
        var nPage0 = 6, nHal = halaman.length, nImg = 5;
        tulis('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
        obj(1, function () { tulis('<< /Type /Catalog /Pages 2 0 R >>'); });
        obj(2, function () { tulis('<< /Type /Pages /Count ' + nHal + ' /Kids [' + halaman.map(function (h, i) { return (nPage0 + i * 2) + ' 0 R'; }).join(' ') + '] >>'); });
        obj(3, function () { tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); });
        obj(4, function () { tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); });
        obj(nImg, function () {
          if (lg) { tulis('<< /Type /XObject /Subtype /Image /Width ' + lg.w + ' /Height ' + lg.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + lg.data.length + ' >>\nstream\n'); tulis(lg.data); tulis('\nendstream'); }
          else tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
        });
        var nMiring = lg ? nPage0 + nHal * 2 : nImg;
        aliran.forEach(function (a, i) {
          var np = nPage0 + i * 2;
          obj(np, function () { tulis('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 ' + nMiring + ' 0 R >>' + (lg ? ' /XObject << /Im1 ' + nImg + ' 0 R >>' : '') + ' >> /Contents ' + (np + 1) + ' 0 R >>'); });
          obj(np + 1, function () { tulis('<< /Length ' + a.data.length + (a.flate ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n'); tulis(a.data); tulis('\nendstream'); });
        });
        if (lg) obj(nMiring, function () { tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>'); });
        var n = posisi.length, xref = off;
        tulis('xref\n0 ' + n + '\n0000000000 65535 f \n');
        for (var i = 1; i < n; i++) tulis(('0000000000' + (posisi[i] || 0)).slice(-10) + ' 00000 n \n');
        tulis('trailer\n<< /Size ' + n + ' /Root 1 0 R /Info << /Title ' + pdfStr(lap.judul + ' - ' + (toko.nama || '')) + ' /Producer (AL AMIN POS) >> >>\nstartxref\n' + xref + '\n%%EOF');
        return { blob: new Blob(bag, { type: 'application/pdf' }), nama: namaBerkas(lap, 'pdf'), halaman: nHal };
      });
    });
  }

  /* =================================================================== PDF dokumen (surat)
   * Ekspor.pdfDok(gambar, opsi) — kanvas sederhana untuk dokumen resmi (Surat Pesanan).
   * Koordinat dari KIRI ATAS dalam pt (A4 = 595 × 842). gambar(D) dipanggil sekali; D.halBaru() menambah halaman.
   * D: PW, PH, teks(x,y,s,{uk,tebal,miring,rgb,rata}), bungkus(s,maks,uk,tebal) → baris[], kotak(x,y,w,h,rgb), bingkai(x,y,w,h,rgb,t),
   *    garis(x1,y1,x2,y2,rgb,t), logo(x,y,ukuran) (bila opsi.logo termuat), qr(x,y,ukuran,matriks), teksMiring(x,y,s,uk,rgb,sudut), lebar(s,uk,tebal). */
  function pdfDok(gambar, opsi) {
    opsi = opsi || {};
    var PW = opsi.mendatar ? 841.89 : 595.28, PH = opsi.mendatar ? 595.28 : 841.89, halaman = [], isi = null, adaLogo = false;
    function Y(y) { return (PH - y).toFixed(2); }
    var D = {
      PW: PW, PH: PH,
      halBaru: function () { isi = []; halaman.push(isi); return halaman.length; },
      lebar: lebar,
      teks: function (x, y, s, o) {
        o = o || {}; var uk = o.uk || 10, tb = !!o.tebal, w = o.rata === 'kanan' ? lebar(s, uk, tb) : o.rata === 'tengah' ? lebar(s, uk, tb) / 2 : 0;
        isi.push('BT /' + (o.miring ? 'F3' : tb ? 'F2' : 'F1') + ' ' + uk + ' Tf ' + warna(o.rgb || '#1F2937') + ' rg ' + (x - w).toFixed(2) + ' ' + Y(y) + ' Td ' + pdfStr(s) + ' Tj ET');
        if (o.garisBawah) isi.push(warna(o.rgb || '#1F2937') + ' RG 0.6 w ' + (x - w).toFixed(2) + ' ' + Y(y + 1.6) + ' m ' + (x - w + lebar(s, uk, tb)).toFixed(2) + ' ' + Y(y + 1.6) + ' l S');
      },
      teksMiring: function (x, y, s, uk, rgb, sudut) {
        var r = (sudut || 35) * Math.PI / 180, c = Math.cos(r).toFixed(4), sn = Math.sin(r).toFixed(4), w = lebar(s, uk, true) / 2;
        isi.push('q BT /F2 ' + uk + ' Tf ' + warna(rgb || '#DC2626') + ' rg ' + c + ' ' + sn + ' ' + (-sn) + ' ' + c + ' ' + (x - w * c).toFixed(2) + ' ' + (PH - y - w * sn).toFixed(2) + ' Tm ' + pdfStr(s) + ' Tj ET Q');
      },
      bungkus: function (s, maks, uk, tebal) {
        var kata = bersih(s).split(/\s+/), out = [], b = '';
        kata.forEach(function (k) { var c = b ? b + ' ' + k : k; if (lebar(c, uk, tebal) <= maks || !b) b = c; else { out.push(b); b = k; } });
        if (b) out.push(b);
        return out.map(function (x) { return lebar(x, uk, tebal) > maks ? potong(x, maks, uk, tebal) : x; });
      },
      kotak: function (x, y, w, h, rgb) { isi.push(warna(rgb) + ' rg ' + x.toFixed(2) + ' ' + Y(y + h) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f'); },
      bingkai: function (x, y, w, h, rgb, t) { isi.push(warna(rgb || '#9CA3AF') + ' RG ' + (t || 0.6) + ' w ' + x.toFixed(2) + ' ' + Y(y + h) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re S'); },
      garis: function (x1, y1, x2, y2, rgb, t) { isi.push(warna(rgb || '#9CA3AF') + ' RG ' + (t || 0.6) + ' w ' + x1.toFixed(2) + ' ' + Y(y1) + ' m ' + x2.toFixed(2) + ' ' + Y(y2) + ' l S'); },
      logo: function (x, y, u) { if (adaLogo) isi.push('q ' + u + ' 0 0 ' + u + ' ' + x.toFixed(2) + ' ' + Y(y + u) + ' cm /Im1 Do Q'); return adaLogo; },
      qr: function (x, y, u, m) {          // m: matriks boolean [baris][kolom]; dirapatkan per deret gelap agar PDF kecil
        var n = m.length, k = u / (n + 8), ops = ['0 0 0 rg'];
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
          if (!m[r][c]) continue; var a = c; while (c + 1 < n && m[r][c + 1]) c++;
          ops.push((x + (a + 4) * k).toFixed(2) + ' ' + (PH - y - (r + 5) * k).toFixed(2) + ' ' + ((c - a + 1) * k + 0.02).toFixed(2) + ' ' + (k + 0.02).toFixed(2) + ' re');
        }
        isi.push('1 1 1 rg ' + x.toFixed(2) + ' ' + Y(y + u) + ' ' + u.toFixed(2) + ' ' + u.toFixed(2) + ' re f ' + ops.join(' ') + ' f');
      }
    };
    return logoJpeg(opsi.logo).then(function (lg) {
      adaLogo = !!lg; D.halBaru(); gambar(D);
      return Promise.all(halaman.map(function (h) { var b = enc.encode(h.join('\n')); return kompres(b).then(function (z) { return z ? { data: z, flate: true } : { data: b, flate: false }; }); })).then(function (aliran) {
        var bag = [], off = 0, posisi = [];
        function tulis(x) { var b = typeof x === 'string' ? (function (s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; })(x) : x; bag.push(b); off += b.length; }
        function obj(n, f) { posisi[n] = off; tulis(n + ' 0 obj\n'); f(); tulis('\nendobj\n'); }
        var nHal = halaman.length, nPage0 = 7;
        tulis('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
        obj(1, function () { tulis('<< /Type /Catalog /Pages 2 0 R >>'); });
        obj(2, function () { tulis('<< /Type /Pages /Count ' + nHal + ' /Kids [' + halaman.map(function (h, i) { return (nPage0 + i * 2) + ' 0 R'; }).join(' ') + '] >>'); });
        obj(3, function () { tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); });
        obj(4, function () { tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); });
        obj(5, function () { tulis('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>'); });
        obj(6, function () {
          if (lg) { tulis('<< /Type /XObject /Subtype /Image /Width ' + lg.w + ' /Height ' + lg.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + lg.data.length + ' >>\nstream\n'); tulis(lg.data); tulis('\nendstream'); }
          else tulis('<< >>');
        });
        aliran.forEach(function (a, i) {
          var np = nPage0 + i * 2;
          obj(np, function () { tulis('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>' + (lg ? ' /XObject << /Im1 6 0 R >>' : '') + ' >> /Contents ' + (np + 1) + ' 0 R >>'); });
          obj(np + 1, function () { tulis('<< /Length ' + a.data.length + (a.flate ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n'); tulis(a.data); tulis('\nendstream'); });
        });
        var n = posisi.length, xref = off;
        tulis('xref\n0 ' + n + '\n0000000000 65535 f \n');
        for (var i = 1; i < n; i++) tulis(('0000000000' + (posisi[i] || 0)).slice(-10) + ' 00000 n \n');
        tulis('trailer\n<< /Size ' + n + ' /Root 1 0 R /Info << /Title ' + pdfStr(opsi.judul || 'Dokumen') + ' /Producer (AL AMIN POS) >> >>\nstartxref\n' + xref + '\n%%EOF');
        return { blob: new Blob(bag, { type: 'application/pdf' }), halaman: nHal };
      });
    });
  }

  window.Ekspor = {
    excel: function (lap) { var r = excel(lap); unduh(r.blob, r.nama); return r; },
    pdf: function (lap) { return pdf(lap).then(function (r) { unduh(r.blob, r.nama); return r; }); },
    pdfDok: pdfDok, unduh: unduh,
    _excel: excel, _pdf: pdf, _teksNilai: teksNilai      // untuk uji
  };
})();
