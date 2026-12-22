/* =====================================================================
 * FotoFaktur — isi formulir Terima barang dari FOTO faktur PBF (AI Gemini).
 *  1) Foto 1–4 halaman (kamera / galeri) → diperkecil di peramban (±300–600 KB)
 *  2) Server membaca dengan Gemini → hasil dicocokkan ke produk & supplier
 *  3) Formulir Terima barang terbuka terisi; Owner memeriksa lalu menyimpan
 * Juga: penampil foto (perbesar/geser) dan arsip foto di detail faktur.
 * ===================================================================== */
(function () {
  'use strict';
  var MAKS_SISI = 2000, KUALITAS = 0.82;

  /* Putar (kelipatan 90°) + perkecil → JPEG. Teks faktur tetap terbaca jelas di 2000 px. */
  function siapkan(src, putar) {
    return Gambar.muat(src).then(function (img) {
      var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, MAKS_SISI / Math.max(w, h)), tegak = putar % 180 !== 0;
      var dw = Math.round(w * k), dh = Math.round(h * k), c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = tegak ? dh : dw; c.height = tegak ? dw : dh;
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.translate(c.width / 2, c.height / 2); x.rotate(putar * Math.PI / 180);
      x.imageSmoothingQuality = 'high'; x.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      return c.toDataURL('image/jpeg', KUALITAS);
    });
  }
  function kb(dataUrl) { return Math.round(dataUrl.length * 0.75 / 1024); }

  function buka(opsi) {
    opsi = opsi || {};
    if (!Barang.online()) return;
    var foto = [], ditutup = false, sibuk = false, info = null, demo = API.demo();
    var m = Modal.buka({
      judul: 'Isi dari foto faktur', laci: true, lebar: true, kelas: 'modal-ff',
      isi: '<div class="ff">' +
        '<div id="ffStatus"></div>' +
        '<ol class="ff-langkah"><li class="aktif"><span>1</span>Foto faktur</li><li><span>2</span>AI membaca</li><li><span>3</span>Periksa & simpan</li></ol>' +
        '<div class="ff-grid" id="ffGrid"></div>' +
        '<div class="ff-ambil" id="ffAmbil">' +
        '<label class="btn utama">' + ik('camera', 's') + 'Kamera<input type="file" accept="image/*" capture="environment" id="ffKamera" hidden></label>' +
        '<label class="btn">' + ik('images', 's') + 'Pilih dari galeri<input type="file" accept="image/png,image/jpeg,image/webp" multiple id="ffGaleri" hidden></label>' +
        (demo ? '<button type="button" class="btn hantu" id="ffContoh">' + ik('file-image', 's') + 'Pakai contoh faktur</button>' : '') + '</div>' +
        '<details class="panduan kecil ff-tips"><summary>' + ik('info', 's') + ' Tips foto yang mudah dibaca</summary><ul>' +
        '<li>Letakkan faktur di meja yang rata, foto <b>lurus dari atas</b>, seluruh tabel & total terlihat.</li>' +
        '<li>Cahaya cukup, tanpa bayangan tangan/HP, dan tidak buram (ketuk layar untuk fokus).</li>' +
        '<li>Faktur 2 halaman atau lebih: tambahkan foto tiap halaman secara berurutan (maks. 4).</li>' +
        '<li>Foto miring? Tekan ' + ik('rotate-cw', 's') + ' pada foto sampai tulisannya tegak.</li></ul></details>' +
        '<div class="ff-proses" id="ffProses" hidden><div class="ff-pindai"><span></span></div><div><b id="ffProsesJudul">AI sedang membaca faktur…</b><div class="mini redup" id="ffProsesKet">Biasanya 10–40 detik. Jangan tutup jendela ini.</div></div></div>' +
        '<div class="galat-blok ff-galat" id="ffGalat" hidden></div></div>',
      kaki: '<span class="mini redup" id="ffInfo" style="margin-right:auto"></span><button class="btn" data-tutup>Batal</button><button class="btn" id="ffManual">Isi manual</button><button class="btn utama" id="ffBaca" disabled>' + ik('scan-text', 's') + 'Baca faktur</button>',
      saatTutup: function () { ditutup = true; },
      saatBuka: function (lp) {
        var grid = lp.querySelector('#ffGrid'), btnBaca = lp.querySelector('#ffBaca'), galat = lp.querySelector('#ffGalat');
        function gambarGrid() {
          grid.innerHTML = foto.map(function (f, i) {
            return '<div class="ff-foto' + (f.siap ? '' : ' memuat') + '"><button type="button" class="ff-foto-img" data-lihat="' + i + '" aria-label="Perbesar halaman ' + (i + 1) + '">' + (f.siap ? '<img src="' + f.siap + '" alt="">' : '') + '</button>' +
              '<span class="ff-hal">Hal ' + (i + 1) + (f.siap ? ' · ' + kb(f.siap) + ' KB' : '') + '</span><div class="ff-alat"><button type="button" class="btn kecil ikon" data-putar="' + i + '" title="Putar 90°" aria-label="Putar">' + ik('rotate-cw', 's') + '</button>' +
              '<button type="button" class="btn kecil ikon" data-hapus="' + i + '" title="Hapus foto" aria-label="Hapus">' + ik('trash-2', 's') + '</button></div></div>';
          }).join('') + (foto.length < (info && info.fotoMaks || 4) ? '<label class="ff-tambah">' + ik('plus') + '<span>' + (foto.length ? 'Tambah halaman' : 'Tambah foto faktur') + '</span><input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden data-tambah></label>' : '');
          lp.querySelector('#ffAmbil').hidden = foto.length > 0;
          btnBaca.disabled = sibuk || !foto.length || foto.some(function (f) { return !f.siap; }) || (info && !info.ada);
          var tot = foto.reduce(function (s, f) { return s + (f.siap ? kb(f.siap) : 0); }, 0);
          lp.querySelector('#ffInfo').textContent = foto.length ? foto.length + ' foto · ' + Fmt.angka(tot) + ' KB' : '';
        }
        function tambahBerkas(files) {
          galat.hidden = true;
          var maks = (info && info.fotoMaks) || 4, daftar = Array.prototype.slice.call(files || []).slice(0, Math.max(0, maks - foto.length));
          if (files && files.length > daftar.length) Toast.info('Maksimal ' + maks + ' foto per faktur.');
          daftar.forEach(function (file) {
            var f = { asli: '', putar: 0, siap: '' }; foto.push(f); gambarGrid();
            Gambar.baca(file).then(function (u) { f.asli = u; return siapkan(u, 0); }).then(function (u) { f.siap = u; gambarGrid(); })
              .catch(function (er) { foto.splice(foto.indexOf(f), 1); gambarGrid(); Toast.galat(er.message); });
          });
        }
        ['#ffKamera', '#ffGaleri'].forEach(function (s) { lp.querySelector(s).onchange = function (e) { tambahBerkas(e.target.files); e.target.value = ''; }; });
        grid.addEventListener('change', function (e) { if (e.target.matches('[data-tambah]')) { tambahBerkas(e.target.files); e.target.value = ''; } });
        grid.addEventListener('click', function (e) {
          var p = e.target.closest('[data-putar]'), h = e.target.closest('[data-hapus]'), l = e.target.closest('[data-lihat]');
          if (p) { var f = foto[+p.dataset.putar]; if (!f || !f.asli) return; f.putar = (f.putar + 90) % 360; f.siap = ''; gambarGrid(); siapkan(f.asli, f.putar).then(function (u) { f.siap = u; gambarGrid(); }); }
          if (h) { foto.splice(+h.dataset.hapus, 1); gambarGrid(); }
          if (l) lihat(foto.map(function (f) { return f.siap; }).filter(Boolean), +l.dataset.lihat);
        });
        var contoh = lp.querySelector('#ffContoh');
        if (contoh) contoh.onclick = function () {
          var f = { asli: '', putar: 0, siap: '' }; foto.push(f); gambarGrid();
          fetch('img/demo/faktur-contoh.jpg').then(function (r) { return r.blob(); }).then(function (bl) { return new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.readAsDataURL(bl); }); })
            .then(function (u) { f.asli = u; return siapkan(u, 0); }).then(function (u) { f.siap = u; gambarGrid(); }).catch(function (er) { foto.splice(foto.indexOf(f), 1); gambarGrid(); Toast.galat(er.message); });
        };
        lp.querySelector('#ffManual').onclick = function () { m.tutup(); Barang.formInputStok(null, { faktur: true, fotoLokal: foto.map(function (f) { return f.siap; }).filter(Boolean), setelah: opsi.setelah }); };
        function langkah(n) { $$('.ff-langkah li', lp).forEach(function (li, i) { li.classList.toggle('aktif', i <= n); }); }
        btnBaca.onclick = function () {
          if (!Barang.online() || !foto.length) return;
          sibuk = true; gambarGrid(); galat.hidden = true; langkah(1);
          var proses = lp.querySelector('#ffProses'), t0 = Date.now(), ket = lp.querySelector('#ffProsesKet');
          proses.hidden = false; Form.sibuk(btnBaca, true, 'Membaca…');
          var jam = setInterval(function () { var d = Math.round((Date.now() - t0) / 1000); ket.textContent = d + ' detik · ' + (d < 15 ? 'mengunggah & membaca tabel…' : d < 40 ? 'mencocokkan dengan daftar produk…' : 'faktur panjang, sedikit lagi…'); }, 1000);
          API.panggil('faktur.baca', { foto: foto.map(function (f) { return f.siap; }) }, { baca: true, ulang: false, batasMs: 170000 }).then(function (h) {
            clearInterval(jam); if (ditutup) return;
            langkah(2); m.tutup();
            Barang.formInputStok(null, { faktur: true, isian: h, fotoLokal: foto.map(function (f) { return f.siap; }), setelah: opsi.setelah });
          }).catch(function (er) {
            clearInterval(jam); if (ditutup) return;
            sibuk = false; proses.hidden = true; langkah(0); Form.sibuk(btnBaca, false); gambarGrid();
            galat.innerHTML = '<b>' + esc(er.message) + '</b>' + (er.code === 'AI_BELUM' || er.code === 'AI_KUNCI' || er.code === 'AI_MODEL' ? '<div style="margin-top:8px"><a class="btn kecil" href="#/pengaturan/integrasi" data-tutup>' + ik('settings', 's') + 'Buka Pengaturan › Integrasi</a></div>' :
              '<div class="mini" style="margin-top:6px">Anda bisa menekan <b>Baca faktur</b> lagi, mengganti foto yang kurang jelas, atau <b>Isi manual</b> sambil melihat fotonya.</div>');
            galat.hidden = false;
          });
        };
        // status AI (Owner) — sekaligus batas jumlah foto
        Q('ai.info', {}).then(function (x) {
          info = x; if (ditutup) return;
          var st = lp.querySelector('#ffStatus');
          if (!x.ada) st.innerHTML = '<div class="ff-belum">' + ik('circle-alert', 's') + '<div><b>AI pembaca faktur belum aktif.</b> Isi API key Google Gemini di Pengaturan › Integrasi (±3 menit, gratis untuk pemakaian ringan). Sementara itu Anda tetap bisa <b>Isi manual</b>.<div style="margin-top:8px"><a class="btn kecil" href="#/pengaturan/integrasi" data-tutup>' + ik('settings', 's') + 'Aktifkan AI</a></div></div></div>';
          else if (x.demo) st.innerHTML = '<div class="ff-demo">' + ik('sparkles', 's') + '<div><b>Mode demo:</b> AI tiruan selalu mengembalikan isi <b>contoh faktur</b>. Tekan <b>Pakai contoh faktur</b> untuk mencoba alurnya; foto Anda sendiri juga boleh, tetapi hasilnya tetap contoh.</div></div>';
          gambarGrid();
        }).catch(function () { });
        gambarGrid();
      }
    });
  }

  /* ---------- Penampil foto: perbesar, geser, halaman berikut ---------- */
  function lihat(srcs, i) {
    srcs = (srcs || []).filter(Boolean); if (!srcs.length) return;
    var idx = Math.max(0, Math.min(srcs.length - 1, i || 0)), zoom = 1;
    var lapis = document.createElement('div'); lapis.className = 'ff-penampil'; lapis.setAttribute('role', 'dialog'); lapis.setAttribute('aria-modal', 'true');
    lapis.innerHTML = '<div class="ffp-atas"><span id="ffpHal"></span><div class="ffp-tombol"><button type="button" data-z="-1" aria-label="Perkecil">' + ik('zoom-out') + '</button><button type="button" data-z="0" aria-label="Pas layar">' + ik('maximize') + '</button><button type="button" data-z="1" aria-label="Perbesar">' + ik('zoom-in') + '</button><button type="button" data-x aria-label="Tutup">' + ik('x') + '</button></div></div>' +
      '<div class="ffp-isi" id="ffpIsi"><img alt="Foto faktur"></div>' +
      (srcs.length > 1 ? '<button type="button" class="ffp-nav kiri" data-n="-1" aria-label="Halaman sebelumnya">' + ik('chevron-left') + '</button><button type="button" class="ffp-nav kanan" data-n="1" aria-label="Halaman berikutnya">' + ik('chevron-right') + '</button>' : '');
    document.body.appendChild(lapis);
    var isi = lapis.querySelector('#ffpIsi'), img = isi.querySelector('img');
    function tampil() { img.src = srcs[idx]; lapis.querySelector('#ffpHal').textContent = 'Halaman ' + (idx + 1) + ' dari ' + srcs.length + (zoom > 1 ? ' · ' + Math.round(zoom * 100) + '%' : ''); img.style.width = (zoom * 100) + '%'; isi.classList.toggle('zoom', zoom > 1); }
    function aturZoom(z, titik) {
      var lama = zoom; zoom = Math.max(1, Math.min(4, z));
      var fx = titik ? (isi.scrollLeft + titik.x) / (isi.scrollWidth || 1) : 0.5, fy = titik ? (isi.scrollTop + titik.y) / (isi.scrollHeight || 1) : 0.5;
      tampil();
      if (zoom !== lama) requestAnimationFrame(function () { isi.scrollLeft = fx * isi.scrollWidth - (titik ? titik.x : isi.clientWidth / 2); isi.scrollTop = fy * isi.scrollHeight - (titik ? titik.y : isi.clientHeight / 2); });
    }
    function tutup() { lapis.remove(); document.removeEventListener('keydown', kunci, true); window.removeEventListener('mousemove', gerak); window.removeEventListener('mouseup', lepas); }
    function kunci(e) { if (e.key === 'Escape') { e.stopPropagation(); tutup(); } if (e.key === 'ArrowRight' && srcs.length > 1) { idx = (idx + 1) % srcs.length; zoom = 1; tampil(); } if (e.key === 'ArrowLeft' && srcs.length > 1) { idx = (idx - 1 + srcs.length) % srcs.length; zoom = 1; tampil(); } }
    document.addEventListener('keydown', kunci, true);
    lapis.addEventListener('click', function (e) {
      if (e.target.closest('[data-x]')) return tutup();
      var z = e.target.closest('[data-z]'), n = e.target.closest('[data-n]');
      if (z) aturZoom(+z.dataset.z === 0 ? 1 : zoom * (+z.dataset.z > 0 ? 1.5 : 1 / 1.5));
      if (n) { idx = (idx + (+n.dataset.n) + srcs.length) % srcs.length; zoom = 1; tampil(); }
    });
    img.addEventListener('dblclick', function (e) { var r = isi.getBoundingClientRect(); aturZoom(zoom > 1 ? 1 : 2.5, { x: e.clientX - r.left, y: e.clientY - r.top }); });
    isi.addEventListener('wheel', function (e) { if (!e.ctrlKey && zoom === 1 && e.deltaY > 0) return; e.preventDefault(); var r = isi.getBoundingClientRect(); aturZoom(zoom * Math.exp(-e.deltaY * 0.002), { x: e.clientX - r.left, y: e.clientY - r.top }); }, { passive: false });
    // geser dengan mouse saat diperbesar (layar sentuh: gulir biasa)
    var tarik = null;
    isi.addEventListener('mousedown', function (e) { if (zoom > 1) { tarik = { x: e.clientX, y: e.clientY, l: isi.scrollLeft, t: isi.scrollTop }; e.preventDefault(); } });
    function gerak(e) { if (tarik) { isi.scrollLeft = tarik.l - (e.clientX - tarik.x); isi.scrollTop = tarik.t - (e.clientY - tarik.y); } }
    function lepas() { tarik = null; }
    window.addEventListener('mousemove', gerak); window.addEventListener('mouseup', lepas);
    tampil();
  }

  /* ---------- Arsip foto di detail faktur (dibaca dari Drive saat diminta) ---------- */
  var cacheFoto = {};
  function lihatArsip(ids, i, tombol) {
    ids = (ids || []).filter(Boolean); if (!ids.length) return;
    if (tombol) Form.sibuk(tombol, true, 'Memuat foto…');
    Promise.all(ids.map(function (id) {
      if (cacheFoto[id]) return cacheFoto[id];
      return (cacheFoto[id] = API.panggil('faktur.foto', { id: id }, { baca: true }).then(function (r) { return r.src; }, function (er) { delete cacheFoto[id]; throw er; }));
    })).then(function (srcs) { if (tombol) Form.sibuk(tombol, false); lihat(srcs, i || 0); })
      .catch(function (er) { if (tombol) Form.sibuk(tombol, false); Toast.galat(er.message); });
  }

  window.FotoFaktur = { buka: buka, lihat: lihat, lihatArsip: lihatArsip, siapkan: siapkan };
})();
