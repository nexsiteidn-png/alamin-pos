/* =====================================================================
 * ALAMIN POS — Grafik SVG ringan buatan sendiri (tanpa pustaka chart)
 * Mengikuti skill dataviz: garis 2px, ujung batang membulat 4px di dasar,
 * celah 2px antar segmen, satu sumbu Y, grid samar, tooltip + crosshair.
 * Palet kategori tervalidasi (light & dark) — warna mengikuti entitas, bukan urutan.
 * ===================================================================== */
var Grafik = {
  PALET: { terang: ['#F97316', '#257DE0', '#00B894', '#6A4CE2'], gelap: ['#E76624', '#338CED', '#00A888', '#9887EF'] },
  warna: function (i) { return Grafik.PALET[Tema.gelap() ? 'gelap' : 'terang'][i]; },
  abu: function () { return Tema.gelap() ? '#475569' : '#CBD5E1'; },
  ns: 'http://www.w3.org/2000/svg',
  // atribut SVG tidak selalu mendukung var(--x): ganti dengan nilai warna nyata saat menggambar
  isiVar: function (s) { var cs = getComputedStyle(document.documentElement); return s.replace(/var\((--[\w-]+)\)/g, function (m, n) { return cs.getPropertyValue(n).trim() || '#9CA3AF'; }); },
  skalaRapi: function (maks, n) {
    if (maks <= 0) return { maks: 1, langkah: 1 / n };
    var kasar = maks / n, p = Math.pow(10, Math.floor(Math.log10(kasar))), f = kasar / p;
    var langkah = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    return { maks: langkah * Math.ceil(maks / langkah), langkah: langkah };
  },
  // jalur halus monoton (Fritsch–Carlson): tidak melampaui data / turun di bawah nol
  jalur: function (pt) {
    var n = pt.length; if (!n) return ''; if (n === 1) return 'M' + pt[0][0] + ',' + pt[0][1];
    var dx = [], dy = [], m = [], t = [], i;
    for (i = 0; i < n - 1; i++) { dx[i] = pt[i + 1][0] - pt[i][0]; dy[i] = pt[i + 1][1] - pt[i][1]; m[i] = dy[i] / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    var d = 'M' + pt[0][0].toFixed(1) + ',' + pt[0][1].toFixed(1);
    for (i = 0; i < n - 1; i++) {
      var h = dx[i] / 3;
      d += 'C' + (pt[i][0] + h).toFixed(1) + ',' + (pt[i][1] + t[i] * h).toFixed(1) + ' ' + (pt[i + 1][0] - h).toFixed(1) + ',' + (pt[i + 1][1] - t[i + 1] * h).toFixed(1) + ' ' + pt[i + 1][0].toFixed(1) + ',' + pt[i + 1][1].toFixed(1);
    }
    return d;
  },
  siapkan: function (el, tinggi) {
    el.classList.add('grafik'); el.innerHTML = '';
    var w = Math.max(260, el.clientWidth || 600), svg = document.createElementNS(Grafik.ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + tinggi); svg.setAttribute('role', 'img');
    el.appendChild(svg);
    var tip = document.createElement('div'); tip.className = 'tip'; el.appendChild(tip);
    return { svg: svg, w: w, h: tinggi, tip: tip };
  },
  sumbuY: function (g, x0, x1, y0, y1, sk, fmt) {
    var s = '', m0 = sk.min || 0;
    for (var v = m0; v <= sk.maks + 1e-9; v += sk.langkah) {
      if (Math.abs(v) < sk.langkah / 1e6) v = 0;
      var y = y1 - ((v - m0) / (sk.maks - m0)) * (y1 - y0);
      s += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + y + '" y2="' + y + '" stroke="var(--garis)" stroke-width="1"' + (v ? ' stroke-dasharray="3 4"' : '') + '/>' +
        '<text x="' + (x0 - 8) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="var(--teks-2)">' + esc(fmt(v)) + '</text>';
    }
    return s;
  },
  tampilTip: function (c, x, y, html) {
    c.tip.innerHTML = html; c.tip.classList.add('tampil');
    var skala = c.svg.getBoundingClientRect().width / c.w;
    var px = Math.max(70, Math.min(c.w * skala - 70, x * skala));
    c.tip.style.left = px + 'px'; c.tip.style.top = (y * skala) + 'px';
  },
  /* ---------- Garis/area: 1+ seri pada satu sumbu ---------- */
  garis: function (el, o) {
    // o: { label:[...], seri:[{nama, warna, nilai:[...], area:bool}], tinggi, fmtY, fmtTip, fmtX }
    var c = Grafik.siapkan(el, o.tinggi || 240), L = 56, R = 12, T = 12, B = 28, n = o.label.length;
    var maks = 0, min = 0; o.seri.forEach(function (s) { s.nilai.forEach(function (v) { if (v != null && v > maks) maks = v; if (v != null && v < min) min = v; }); });
    var sk = Grafik.skalaRapi((maks - min) * 1.05, 4); if (min < 0) { sk.min = -sk.langkah * Math.ceil(-min / sk.langkah); sk.maks = sk.langkah * Math.max(1, Math.ceil(maks * 1.05 / sk.langkah)); }       // v1.17.0: saldo bisa di bawah nol
    var m0 = sk.min || 0, x = function (i) { return n === 1 ? (L + c.w - R) / 2 : L + i * (c.w - L - R) / (n - 1); };
    var y = function (v) { return c.h - B - ((v - m0) / (sk.maks - m0)) * (c.h - T - B); };
    var s = Grafik.sumbuY(null, L, c.w - R, T, c.h - B, sk, o.fmtY || Fmt.rpRingkas);
    var tiap = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((c.w - L) / 74))));
    o.label.forEach(function (lb, i) { if ((i % tiap === 0 && (n - 1 - i) >= tiap * .7) || i === n - 1) s += '<text x="' + x(i) + '" y="' + (c.h - 8) + '" text-anchor="' + (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') + '" font-size="11" fill="var(--teks-2)">' + esc((o.fmtX || String)(lb)) + '</text>'; });
    o.seri.forEach(function (se, si) {
      var pt = []; se.nilai.forEach(function (v, i) { if (v != null) pt.push([x(i), y(v)]); });
      if (!pt.length) return;
      var d = Grafik.jalur(pt);
      if (se.area) s += '<path d="' + d + 'L' + pt[pt.length - 1][0] + ',' + y(0) + 'L' + pt[0][0] + ',' + y(0) + 'Z" fill="' + se.warna + '" opacity="' + (Tema.gelap() ? .16 : .1) + '"/>';
      s += '<path d="' + d + '" fill="none" stroke="' + se.warna + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      var akhir = pt[pt.length - 1];
      s += '<circle cx="' + akhir[0] + '" cy="' + akhir[1] + '" r="4" fill="' + se.warna + '" stroke="var(--kartu)" stroke-width="2"/>';
    });
    s += '<g data-silang style="display:none"><line y1="' + T + '" y2="' + (c.h - B) + '" stroke="var(--teks-3)" stroke-width="1" stroke-dasharray="3 3"/>' +
      o.seri.map(function (se) { return '<circle r="5" fill="' + se.warna + '" stroke="var(--kartu)" stroke-width="2"/>'; }).join('') + '</g>' +
      '<rect x="' + L + '" y="0" width="' + (c.w - L - R) + '" height="' + c.h + '" fill="transparent" data-hit/>';
    c.svg.innerHTML = Grafik.isiVar(s);
    var silang = c.svg.querySelector('[data-silang]'), hit = c.svg.querySelector('[data-hit]');
    var gerak = function (e) {
      var r = c.svg.getBoundingClientRect(), px = (e.clientX - r.left) * c.w / r.width;
      var i = Math.max(0, Math.min(n - 1, Math.round((px - L) / ((c.w - L - R) / Math.max(1, n - 1)))));
      var ada = o.seri.some(function (se) { return se.nilai[i] != null; }); if (!ada) return;
      silang.style.display = ''; silang.querySelector('line').setAttribute('x1', x(i)); silang.querySelector('line').setAttribute('x2', x(i));
      var yMin = c.h;
      $$('circle', silang).forEach(function (ci, si) { var v = o.seri[si].nilai[i]; ci.style.display = v == null ? 'none' : ''; if (v != null) { ci.setAttribute('cx', x(i)); ci.setAttribute('cy', y(v)); yMin = Math.min(yMin, y(v)); } });
      Grafik.tampilTip(c, x(i), yMin, (o.fmtTip || function (lb) { return '<div class="mini" style="opacity:.8">' + esc(lb) + '</div>'; })(o.label[i], i) +
        o.seri.map(function (se) { return se.nilai[i] == null ? '' : '<div style="display:flex;gap:8px;align-items:center"><i style="width:8px;height:8px;border-radius:2px;background:' + se.warna + '"></i>' + esc(se.nama) + ' <b style="margin-left:auto">' + Fmt.rp(se.nilai[i]) + '</b></div>'; }).join(''));
    };
    hit.addEventListener('pointermove', gerak); hit.addEventListener('pointerdown', gerak);
    hit.addEventListener('pointerleave', function () { silang.style.display = 'none'; c.tip.classList.remove('tampil'); });
    c.svg.setAttribute('aria-label', o.aria || 'Grafik garis');
  },
  /* ---------- Batang berkelompok: kini vs lalu ---------- */
  batang: function (el, o) {
    // o: { kelompok:[{k, nilai:[a,b]}], seri:[{nama, warna}], tinggi }
    var c = Grafik.siapkan(el, o.tinggi || 240), L = 52, R = 8, T = 12, B = 28, n = o.kelompok.length, m = o.seri.length;
    var maks = 0; o.kelompok.forEach(function (g) { g.nilai.forEach(function (v) { maks = Math.max(maks, v); }); });
    var sk = Grafik.skalaRapi(maks * 1.05, 4), y = function (v) { return c.h - B - (v / sk.maks) * (c.h - T - B); };
    var lebarK = (c.w - L - R) / n, lebarB = Math.min(26, (lebarK * 0.62 - (m - 1) * 2) / m);
    var s = Grafik.sumbuY(null, L, c.w - R, T, c.h - B, sk, o.fmtY || Fmt.rpRingkas);
    var lbl = o.kelompok.map(function (g) { return String(o.fmtX ? o.fmtX(g.k) : g.k); }), tiap = Math.max(1, Math.ceil((Math.max.apply(null, lbl.map(function (t) { return t.length; }).concat([1])) * 6 + 8) / lebarK));      // label rapat: tampilkan sebagian
    o.kelompok.forEach(function (g, i) {
      var tengah = L + lebarK * (i + .5), awal = tengah - (m * lebarB + (m - 1) * 2) / 2;
      g.nilai.forEach(function (v, j) {
        var bx = awal + j * (lebarB + 2), by = y(v), bh = Math.max(0, y(0) - by), r = Math.min(4, bh, lebarB / 2);
        s += '<path d="M' + bx + ',' + y(0) + 'V' + (by + r) + 'Q' + bx + ',' + by + ' ' + (bx + r) + ',' + by + 'H' + (bx + lebarB - r) + 'Q' + (bx + lebarB) + ',' + by + ' ' + (bx + lebarB) + ',' + (by + r) + 'V' + y(0) + 'Z" fill="' + o.seri[j].warna + '"/>';
      });
      s += (i % tiap ? '' : '<text x="' + tengah + '" y="' + (c.h - 8) + '" text-anchor="middle" font-size="11" fill="var(--teks-2)">' + esc(lbl[i]) + '</text>') +
        '<rect x="' + (L + lebarK * i) + '" y="' + T + '" width="' + lebarK + '" height="' + (c.h - T - B) + '" fill="transparent" data-k="' + i + '"/>';
    });
    c.svg.innerHTML = Grafik.isiVar(s);
    $$('[data-k]', c.svg).forEach(function (r) {
      var tampil = function () {
        var i = +r.getAttribute('data-k'), g = o.kelompok[i];
        $$('[data-k]', c.svg).forEach(function (x) { x.setAttribute('fill', 'transparent'); }); r.setAttribute('fill', Grafik.isiVar('var(--garis-2)')); r.setAttribute('fill-opacity', '.5');
        Grafik.tampilTip(c, L + lebarK * (i + .5), y(Math.max.apply(null, g.nilai)), '<div class="mini" style="opacity:.8">' + esc(o.judulTip ? o.judulTip(g, i) : g.k) + '</div>' +
          o.seri.map(function (se, j) { return '<div style="display:flex;gap:8px;align-items:center"><i style="width:8px;height:8px;border-radius:2px;background:' + se.warna + '"></i>' + esc(se.nama) + ' <b style="margin-left:auto">' + Fmt.rp(g.nilai[j]) + '</b></div>'; }).join(''));
      };
      r.addEventListener('pointerenter', tampil); r.addEventListener('pointerdown', tampil);
    });
    c.svg.addEventListener('pointerleave', function () { c.tip.classList.remove('tampil'); $$('[data-k]', c.svg).forEach(function (x) { x.setAttribute('fill', 'transparent'); }); });
    c.svg.setAttribute('aria-label', o.aria || 'Grafik batang');
  },
  /* ---------- Donat ---------- */
  donat: function (el, o) {
    // o: { data:[{label, nilai, warna}], tengahAtas, tengahBawah }
    el.classList.add('grafik'); el.innerHTML = '';
    var S = 168, R = 76, r = 52, cx = S / 2, total = o.data.reduce(function (s, d) { return s + d.nilai; }, 0) || 1, a0 = -Math.PI / 2, s = '';
    var celah = o.data.filter(function (d) { return d.nilai > 0; }).length > 1 ? 0.025 : 0;
    o.data.forEach(function (d, i) {
      if (!d.nilai) return;
      var a1 = a0 + d.nilai / total * Math.PI * 2, b0 = a0 + celah, b1 = a1 - celah, besar = b1 - b0 > Math.PI ? 1 : 0;
      var p = function (rad, a) { return (cx + rad * Math.cos(a)).toFixed(2) + ',' + (cx + rad * Math.sin(a)).toFixed(2); };
      if (b1 - b0 >= Math.PI * 2 - 0.01) s += '<circle cx="' + cx + '" cy="' + cx + '" r="' + ((R + r) / 2) + '" fill="none" stroke="' + d.warna + '" stroke-width="' + (R - r) + '" data-i="' + i + '"/>';
      else s += '<path data-i="' + i + '" d="M' + p(R, b0) + 'A' + R + ',' + R + ' 0 ' + besar + ' 1 ' + p(R, b1) + 'L' + p(r, b1) + 'A' + r + ',' + r + ' 0 ' + besar + ' 0 ' + p(r, b0) + 'Z" fill="' + d.warna + '" style="transition:opacity .15s"/>';
      a0 = a1;
    });
    s += '<text x="' + cx + '" y="' + (cx - 2) + '" text-anchor="middle" font-size="20" font-weight="700" fill="var(--teks)" font-family="Urbanist,Inter,sans-serif">' + esc(o.tengahAtas || '') + '</text>' +
      '<text x="' + cx + '" y="' + (cx + 16) + '" text-anchor="middle" font-size="11" fill="var(--teks-2)">' + esc(o.tengahBawah || '') + '</text>';
    el.innerHTML = '<svg viewBox="0 0 ' + S + ' ' + S + '" role="img" aria-label="' + esc(o.aria || 'Grafik donat') + '">' + Grafik.isiVar(s) + '</svg>';
    var svg = el.querySelector('svg');
    $$('[data-i]', svg).forEach(function (seg) {
      seg.addEventListener('pointerenter', function () { $$('[data-i]', svg).forEach(function (x) { x.style.opacity = x === seg ? 1 : .35; }); if (o.saatSorot) o.saatSorot(+seg.getAttribute('data-i')); });
    });
    svg.addEventListener('pointerleave', function () { $$('[data-i]', svg).forEach(function (x) { x.style.opacity = 1; }); if (o.saatSorot) o.saatSorot(-1); });
  },
  /* Gambar ulang saat lebar wadah berubah (hemat: hanya bila lebar berbeda) */
  responsif: function (el, gambar) {
    gambar(); var lebar = el.clientWidth;
    if (window.ResizeObserver) new ResizeObserver(debounce(function () { if (el.isConnected && Math.abs(el.clientWidth - lebar) > 8) { lebar = el.clientWidth; gambar(); } }, 150)).observe(el);
  }
};
