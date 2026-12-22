/* =====================================================================
 * EditorFoto — atur foto sebelum diunggah: geser, zoom, putar, luruskan.
 * Dipakai untuk foto profil (bingkai bulat) dan foto produk (bingkai persegi).
 * Semua diproses di peramban; hasil = gambar persegi kecil (hemat kuota).
 *   EditorFoto.buka(dataUrl, { bentuk:'bulat'|'persegi', ukuran:320, tipe, kualitas, latar, judul })
 *     → Promise<dataUrl | null>   (null = dibatalkan)
 * ===================================================================== */
(function () {
  'use strict';
  var LATAR = [['#FFFFFF', 'Putih'], ['#FFE8D6', 'Krem'], ['#E5E7EB', 'Abu'], ['#1F2937', 'Gelap']];
  var SUMBER_MAKS = 1600;            // sisi terpanjang salinan kerja (foto kamera 12 MP diperkecil dulu → geser tetap mulus)

  function salinKerja(img) {
    var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, SUMBER_MAKS / Math.max(w, h));
    if (k === 1) return img;
    var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  function buka(src, o) {
    o = o || {};
    var bulat = o.bentuk !== 'persegi';
    return Gambar.muat(src).then(function (asli) {
      var img = salinKerja(asli), W = img.width, H = img.height;
      return new Promise(function (selesai) {
        var hasil = null;
        var st = { putar: 0, halus: 0, k: 1, ox: 0, oy: 0, latar: o.latar || (bulat ? '#FFE8D6' : '#FFFFFF') };
        function dimensi() { var tegak = st.putar % 180 !== 0; return { w: tegak ? H : W, h: tegak ? W : H }; }
        function kPenuh() { var d = dimensi(); return Math.max(1 / d.w, 1 / d.h); }                         // isi bingkai
        function kUtuh() { var d = dimensi(); return bulat ? 1 / Math.sqrt(d.w * d.w + d.h * d.h) : Math.min(1 / d.w, 1 / d.h); }   // seluruh foto terlihat
        function kMin() { return kUtuh() * 0.8; }
        function kMaks() { return kPenuh() * 5; }
        st.k = kPenuh();

        var m = Modal.buka({
          judul: o.judul || 'Atur foto', kelas: 'modal-editor-foto',
          isi: '<div class="ef">' +
            '<div class="ef-panggung' + (bulat ? ' bulat' : '') + '" id="efPanggung"><canvas id="efKanvas"></canvas><div class="ef-bingkai"></div>' +
            '<div class="ef-petunjuk">' + ik('move', 's') + 'Geser untuk mengatur posisi</div></div>' +
            '<div class="ef-kontrol">' +
            '<div class="ef-baris"><button type="button" class="btn kecil ikon" data-zoom="-1" aria-label="Perkecil">' + ik('zoom-out', 's') + '</button>' +
            '<input type="range" id="efZoom" min="0" max="1000" step="1" aria-label="Zoom"><button type="button" class="btn kecil ikon" data-zoom="1" aria-label="Perbesar">' + ik('zoom-in', 's') + '</button><span class="ef-nilai angka" id="efZoomN"></span></div>' +
            '<div class="ef-baris"><button type="button" class="btn kecil ikon" data-putar="-90" aria-label="Putar ke kiri" title="Putar 90° ke kiri">' + ik('rotate-ccw', 's') + '</button>' +
            '<input type="range" id="efHalus" min="-45" max="45" step="0.5" value="0" aria-label="Luruskan"><button type="button" class="btn kecil ikon" data-putar="90" aria-label="Putar ke kanan" title="Putar 90° ke kanan">' + ik('rotate-cw', 's') + '</button><span class="ef-nilai angka" id="efHalusN">0°</span></div>' +
            '<div class="ef-cepat"><button type="button" class="chip-tombol" data-pas="utuh">' + ik('maximize', 's') + 'Tampil utuh</button><button type="button" class="chip-tombol" data-pas="penuh">' + ik('crop', 's') + 'Isi penuh</button><button type="button" class="chip-tombol" data-pas="reset">' + ik('rotate-ccw', 's') + 'Atur ulang</button></div>' +
            '<div class="ef-latar"><span class="mini redup">Warna latar</span>' + LATAR.map(function (x) { return '<button type="button" data-latar="' + x[0] + '" title="' + x[1] + '" aria-label="Latar ' + x[1] + '" style="background:' + x[0] + '"></button>'; }).join('') + '</div>' +
            '</div></div>',
          kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="efPakai">' + ik('check', 's') + 'Pakai foto</button>',
          saatTutup: function () { selesai(hasil); },
          saatBuka: function (lp) {
            var pg = lp.querySelector('#efPanggung'), kv = lp.querySelector('#efKanvas'), cx = kv.getContext('2d');
            var zoom = lp.querySelector('#efZoom'), halus = lp.querySelector('#efHalus');
            var ukur = 0, rafId = 0;
            function gambar(ctx, S) {
              ctx.save(); ctx.fillStyle = st.latar; ctx.fillRect(0, 0, S, S);
              ctx.translate(S / 2 + st.ox * S, S / 2 + st.oy * S);
              ctx.rotate((st.putar + st.halus) * Math.PI / 180);
              var sk = st.k * S; ctx.scale(sk, sk);
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(img, -W / 2, -H / 2, W, H); ctx.restore();
            }
            function render() {
              rafId = 0;
              var s = pg.clientWidth, dpr = Math.min(2, window.devicePixelRatio || 1);
              if (s !== ukur) { ukur = s; kv.width = kv.height = Math.round(s * dpr); }
              cx.setTransform(1, 0, 0, 1, 0, 0); cx.scale(dpr, dpr); gambar(cx, s);
              lp.querySelector('#efZoomN').textContent = Math.round(st.k / kPenuh() * 100) + '%';
              lp.querySelector('#efHalusN').textContent = (st.halus > 0 ? '+' : '') + st.halus + '°';
              $$('[data-latar]', lp).forEach(function (b) { b.classList.toggle('aktif', b.dataset.latar === st.latar); });
            }
            function jadwal() { if (!rafId) rafId = requestAnimationFrame(render); }
            // slider zoom memakai skala logaritmik agar halus dari "utuh" sampai 5× "penuh"
            function kDariSlider(v) { var a = Math.log(kMin()), b = Math.log(kMaks()); return Math.exp(a + (b - a) * v / 1000); }
            function sliderDariK(k) { var a = Math.log(kMin()), b = Math.log(kMaks()); return Math.round((Math.log(k) - a) / (b - a) * 1000); }
            function aturK(k, titik) {
              k = Math.max(kMin(), Math.min(kMaks(), k));
              if (titik) {                                     // zoom berpusat di jari/kursor
                var f = k / st.k; st.ox = titik.x + (st.ox - titik.x) * f; st.oy = titik.y + (st.oy - titik.y) * f;
              }
              st.k = k; batasi(); zoom.value = sliderDariK(k); jadwal();
            }
            function batasi() { var b = 0.5 + Math.max(0, st.k / kPenuh() - 1) * 0.5 + 0.25; st.ox = Math.max(-b, Math.min(b, st.ox)); st.oy = Math.max(-b, Math.min(b, st.oy)); }
            function titikRel(e) { var r = pg.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 }; }

            zoom.value = sliderDariK(st.k);
            zoom.oninput = function () { aturK(kDariSlider(+zoom.value)); };
            halus.oninput = function () { st.halus = +halus.value; jadwal(); };
            lp.querySelector('.ef-kontrol').addEventListener('click', function (e) {
              var z = e.target.closest('[data-zoom]'), p = e.target.closest('[data-putar]'), ps = e.target.closest('[data-pas]'), lt = e.target.closest('[data-latar]');
              if (z) aturK(st.k * (+z.dataset.zoom > 0 ? 1.15 : 1 / 1.15));
              if (p) { st.putar = (st.putar + (+p.dataset.putar) + 360) % 360; st.k = Math.max(kMin(), Math.min(kMaks(), st.k)); zoom.value = sliderDariK(st.k); jadwal(); }
              if (ps) {
                if (ps.dataset.pas === 'reset') { st.putar = 0; st.halus = 0; halus.value = 0; }
                st.ox = st.oy = 0; aturK(ps.dataset.pas === 'utuh' ? kUtuh() : kPenuh());
              }
              if (lt) { st.latar = lt.dataset.latar; jadwal(); }
            });
            // geser (1 jari / mouse) & cubit untuk zoom (2 jari)
            var jari = {}, awal = null;
            pg.addEventListener('pointerdown', function (e) {
              pg.setPointerCapture(e.pointerId); jari[e.pointerId] = { x: e.clientX, y: e.clientY }; pg.classList.add('geser');
              var ids = Object.keys(jari);
              if (ids.length === 2) { var a = jari[ids[0]], b = jari[ids[1]]; awal = { jarak: Math.hypot(a.x - b.x, a.y - b.y), k: st.k }; }
            });
            pg.addEventListener('pointermove', function (e) {
              var lama = jari[e.pointerId]; if (!lama) return;
              var ids = Object.keys(jari), s = pg.clientWidth || 1;
              if (ids.length === 1) { st.ox += (e.clientX - lama.x) / s; st.oy += (e.clientY - lama.y) / s; batasi(); jadwal(); }
              jari[e.pointerId] = { x: e.clientX, y: e.clientY };
              if (ids.length === 2 && awal) {
                var a = jari[ids[0]], b = jari[ids[1]], j = Math.hypot(a.x - b.x, a.y - b.y);
                aturK(awal.k * j / (awal.jarak || 1), titikRel({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }));
              }
            });
            function lepas(e) { delete jari[e.pointerId]; if (Object.keys(jari).length < 2) awal = null; if (!Object.keys(jari).length) pg.classList.remove('geser'); }
            pg.addEventListener('pointerup', lepas); pg.addEventListener('pointercancel', lepas);
            pg.addEventListener('wheel', function (e) { e.preventDefault(); aturK(st.k * Math.exp(-e.deltaY * 0.0015), titikRel(e)); }, { passive: false });
            pg.addEventListener('dblclick', function (e) { var penuh = Math.abs(st.k - kPenuh()) < 1e-9; st.ox = st.oy = 0; aturK(penuh ? kUtuh() : kPenuh()); });
            window.addEventListener('resize', jadwal);

            lp.querySelector('#efPakai').onclick = function () {
              var S = o.ukuran || 320, c = document.createElement('canvas'); c.width = c.height = S;
              gambar(c.getContext('2d'), S);
              hasil = c.toDataURL(o.tipe || 'image/webp', o.kualitas || 0.86);
              if (hasil.indexOf('data:image/webp') !== 0 && (o.tipe || 'image/webp') === 'image/webp') hasil = c.toDataURL('image/jpeg', 0.88);   // Safari lama tanpa WebP
              window.removeEventListener('resize', jadwal); m.tutup();
            };
            requestAnimationFrame(render);
          }
        });
      });
    });
  }

  window.EditorFoto = { buka: buka };
})();
