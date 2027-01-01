/* =====================================================================
 * CariFoto — cari foto kemasan di internet, hanya yang berlatar putih (v1.20.0)
 *   CariFoto.buka(namaProduk) → Promise<dataUrl | null>   (null = dibatalkan)
 *  - Hasil datang dari server (foto.cari); di sini tiap gambar diperiksa tepinya, yang latarnya tidak putih disisihkan.
 *  - Cara lain tanpa kunci: buka Google Gambar, salin gambarnya, lalu tempel di jendela ini.
 *  - Gambar terpilih dirapikan otomatis: tepi kosong dipotong, dipusatkan di kotak putih 360 px.
 * ===================================================================== */
(function () {
  'use strict';
  function kueri(s) { return String(s || '').replace(/[{}\[\]()<>|"'`*_~^\\\/=+#@;:]/g, ' ').replace(/(^|\s)[-–—.,]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110); }
  function kanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; return [c, x]; }
  /* Latar putih = keempat sudut putih dan sebagian besar tepinya putih (kemasan boleh menyentuh tepi) */
  function latarPutih(img) {
    var S = 48, k = kanvas(S, S), d; k[1].drawImage(img, 0, 0, S, S); d = k[1].getImageData(0, 0, S, S).data;
    var putih = function (x, y) { var i = (y * S + x) * 4, a = Math.min(d[i], d[i + 1], d[i + 2]), b = Math.max(d[i], d[i + 1], d[i + 2]); return a >= 234 && b - a <= 14; }, n = 0, t = 0, sudut = 0, isi = 0, i, j;
    for (i = 0; i < S; i++) for (j = 0; j < 2; j++) { t += 4; n += putih(i, j) + putih(i, S - 1 - j) + putih(j, i) + putih(S - 1 - j, i); }
    [[1, 1], [S - 2, 1], [1, S - 2], [S - 2, S - 2]].forEach(function (p) { if (putih(p[0], p[1])) sudut++; });
    for (i = 0; i < S; i++) for (j = 0; j < S; j++) if (!putih(i, j)) isi++;
    return sudut === 4 && n / t >= .7 && isi > S * S * .03;
  }
  function rapikan(src) {
    return Gambar.muat(src).then(function (img) {
      var W = img.naturalWidth, H = img.naturalHeight, s = Math.min(1, 900 / Math.max(W, H)), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s)), k = kanvas(w, h);
      k[1].drawImage(img, 0, 0, w, h);
      var d = k[1].getImageData(0, 0, w, h).data, a = w, b = h, c = -1, e = -1;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var i = (y * w + x) * 4; if (Math.min(d[i], d[i + 1], d[i + 2]) < 238) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } }
      if (c < a || e < b) { a = b = 0; c = w - 1; e = h - 1; }
      var lb = c - a + 1, tg = e - b + 1, U = 360, f = Math.min(U * .88 / lb, U * .88 / tg), o = kanvas(U, U);
      o[1].drawImage(k[0], a, b, lb, tg, (U - lb * f) / 2, (U - tg * f) / 2, lb * f, tg * f);
      return o[0].toDataURL('image/jpeg', .86);
    });
  }
  function buka(nama) {
    return new Promise(function (selesai) {
      var hasil = null, tempel = null, bisaBaca = !!(navigator.clipboard && navigator.clipboard.read && window.ClipboardItem);
      Modal.buka({
        judul: 'Cari foto online', lebar: true, kelas: 'modal-cari-foto',
        isi: '<form class="cf-cari" autocomplete="off"><input class="input" name="q" maxlength="110" value="' + esc(kueri(nama)) + '" placeholder="Nama produk" aria-label="Nama produk yang dicari" enterkeyhint="search"><button class="btn utama" type="submit">' + ik('search', 's') + 'Cari</button></form>' +
          '<div class="cf-ket mini redup" role="status" aria-live="polite"></div><div class="cf-hasil"></div><div class="cf-lagi"></div>' +
          '<div class="cf-lain"><div><b class="kecil">Cara lain: salin lalu tempel</b><div class="mini redup">Buka Google Gambar, tahan atau klik kanan gambarnya, pilih <b>Salin gambar</b>, lalu kembali ke sini dan tempel' + (bisaBaca ? '' : ' (Ctrl+V)') + '.</div></div>' +
          '<div class="cf-tombol"><a class="btn kecil" data-google target="_blank" rel="noopener">' + ik('external-link', 's') + 'Google Gambar</a>' + (bisaBaca ? '<button type="button" class="btn kecil" data-tempel>' + ik('copy', 's') + 'Tempel gambar</button>' : '') + '</div></div>',
        kaki: '<span class="mini redup" style="margin-right:auto;align-self:center;text-align:left">Pastikan kekuatan dan kemasannya sama dengan obat Anda.</span><button class="btn" data-tutup>Batal</button>',
        saatTutup: function () { document.removeEventListener('paste', tempel, true); selesai(hasil); },
        saatBuka: function (lp, m) {
          var f = lp.querySelector('.cf-cari'), ket = lp.querySelector('.cf-ket'), w = lp.querySelector('.cf-hasil'), lg = lp.querySelector('.cf-lagi'), g = lp.querySelector('[data-google]');
          var urut = 0, L = [], semua = false, hal = 1, lagi = false, sibuk = false, kosong = false;
          var tautan = function () { g.href = 'https://www.google.com/search?udm=2&q=' + encodeURIComponent(kueri(f.q.value)) + '&tbs=' + encodeURIComponent('ic:specific,isc:white'); };
          var pakai = function (src) { return rapikan(src).then(function (u) { hasil = u; m.tutup(); }); };
          var kerangka = function (n) { var s = ''; while (n--) s += '<span class="cf-i kerangka"></span>'; return s; };
          function gambar() {
            var P = L.filter(function (x) { return x.putih; }), T = semua ? P.concat(L.filter(function (x) { return !x.putih; })) : P, sisa = L.length - P.length;
            w.innerHTML = T.map(function (x) { return '<button type="button" class="cf-i" data-i="' + L.indexOf(x) + '" title="' + esc(x.j) + '" aria-label="Pakai gambar: ' + esc(x.j || x.s) + '"><img src="' + esc(x.t) + '" alt=""><small>' + esc(x.s || 'internet') + (x.w ? ' · ' + x.w + '×' + x.h : '') + '</small></button>'; }).join('') + (sibuk ? kerangka(T.length ? 2 : 6) : '');
            ket.textContent = sibuk ? 'Mencari gambar berlatar putih…' : P.length ? P.length + ' gambar berlatar putih. Ketuk yang sesuai.' : kosong ? 'Tidak ada gambar untuk nama ini. Coba singkat namanya, mis. merek dan kekuatannya saja.' : 'Belum ada yang berlatar putih. Coba singkat namanya, atau cari lebih banyak.';
            lg.innerHTML = sibuk ? '' : (lagi ? '<button type="button" class="btn kecil" data-lagi>' + ik('plus', 's') + 'Cari lebih banyak</button>' : '') + (sisa && !semua ? '<button type="button" class="btn kecil hantu" data-semua>Tampilkan ' + sisa + ' yang latarnya bukan putih</button>' : '');
          }
          function gagal(er) {
            var lama = /tidak dikenal: foto/.test(er.message || ''), belum = er.code === 'FOTO_BELUM', owner = Sesi.me && Sesi.me.peran === 'owner'; lg.innerHTML = '';
            ket.textContent = ''; w.innerHTML = '<div class="cf-info">' + ik(belum ? 'key-round' : 'triangle-alert') + '<div><b>' + (belum ? 'Pencarian otomatis belum diaktifkan' : lama ? 'Server belum diperbarui' : 'Pencarian belum berhasil') + '</b><p class="mini redup">' +
              (belum ? (owner ? 'Cukup sekali: daftar gratis, lalu isi kuncinya di Pengaturan › Integrasi.' : 'Minta Owner mengaktifkannya di Pengaturan › Integrasi.') : lama ? 'Ikuti langkah A di Panduan Pembaruan V.0.15 sampai Deploy → Versi baru.' : esc(er.message)) + ' Sementara itu, pakai cara salin dan tempel di bawah.</p></div></div>';
          }
          function cari(h, ulang) {
            var q = kueri(f.q.value), no; tautan(); if (q.length < 3) { ket.textContent = 'Tulis nama produknya dulu, minimal 3 huruf.'; w.innerHTML = lg.innerHTML = ''; return; }
            if (h === 1) { L = []; semua = false; kosong = false; } hal = h; sibuk = true; no = ++urut; gambar();
            (navigator.onLine === false ? Promise.reject(new Error('Sedang offline. Pencarian foto memerlukan internet.')) : API.panggil('foto.cari', { q: q, hal: h }, { baca: true, ulang: false, batasMs: 60000 })).then(function (r) {
              return Promise.all(r.hasil.map(function (x) { return Gambar.muat(x.t).then(function (i) { x.putih = latarPutih(i); return x; }, function () { return null; }); })).then(function (H) {
                if (no !== urut || !lp.isConnected) return; sibuk = false; lagi = r.lagi; if (h === 1) kosong = !r.hasil.length;
                H.forEach(function (x) { if (x && !L.some(function (y) { return y.u === x.u; })) L.push(x); });
                if (lagi && !ulang && L.filter(function (x) { return x.putih; }).length < 4) return cari(h + 1, true);          // pilihannya masih sedikit → otomatis ambil satu halaman lagi
                gambar();
              });
            }).catch(function (er) { if (no !== urut || !lp.isConnected) return; sibuk = false; if (L.length) { lagi = false; gambar(); Toast.galat(er.message); } else gagal(er); });
          }
          f.onsubmit = function (e) { e.preventDefault(); cari(1); }; f.q.oninput = tautan;
          lg.onclick = function (e) { if (e.target.closest('[data-lagi]')) cari(hal + 1, true); else if (e.target.closest('[data-semua]')) { semua = true; gambar(); } };
          w.onclick = function (e) {
            var b = e.target.closest('[data-i]'), x = b && L[+b.dataset.i]; if (!x || w.classList.contains('sibuk')) return;
            w.classList.add('sibuk'); b.classList.add('dipilih'); var no = ++urut;
            API.panggil('foto.ambil', { u: x.u, k: x.k }, { baca: true, ulang: false, batasMs: 45000 }).then(function (r) { return Gambar.muat(r.foto).then(function () { return r.foto; }); })
              .catch(function () { Toast.info('Gambar aslinya tidak bisa diambil, jadi dipakai ukuran kecilnya.'); return x.t; })
              .then(function (u) { if (no === urut && lp.isConnected) return pakai(u); }).catch(function (er) { w.classList.remove('sibuk'); b.classList.remove('dipilih'); Toast.galat(er.message); });
          };
          tempel = function (e) {
            var D = (e.clipboardData && e.clipboardData.items) || [], F = null, i; for (i = 0; i < D.length; i++) if (/^image\//.test(D[i].type)) { F = D[i].getAsFile(); break; }
            if (!F) return; e.preventDefault(); e.stopPropagation(); Gambar.baca(F).then(pakai).catch(function (er) { Toast.galat(er.message); });
          };
          document.addEventListener('paste', tempel, true);
          var bt = lp.querySelector('[data-tempel]'); if (bt) bt.onclick = function () {
            navigator.clipboard.read().then(function (I) {
              for (var i = 0; i < I.length; i++) { var t = I[i].types.filter(function (x) { return /^image\/(png|jpeg|webp)$/.test(x); })[0]; if (t) return I[i].getType(t); }
              throw new Error('Belum ada gambar yang disalin. Salin dulu gambarnya, lalu tekan Tempel gambar.');
            }).then(Gambar.baca).then(pakai).catch(function (er) { Toast.galat(er.name === 'NotAllowedError' ? 'Izin menempel ditolak browser. Tekan Ctrl+V, atau simpan gambarnya lalu pakai tombol Pilih.' : er.message); });
          };
          cari(1);
        }
      });
    });
  }
  window.CariFoto = { buka: buka, latarPutih: latarPutih, rapikan: rapikan, kueri: kueri };
})();
