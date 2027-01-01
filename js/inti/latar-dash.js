/* =====================================================================
 * ALAMIN POS — Gambar latar banner dashboard · v1.9.0
 *  - Owner memilih 1–8 gambar (bawaan atau unggahan sendiri) dan menggeser posisinya.
 *  - Lebih dari satu gambar: bergantian otomatis dengan memudar. Gambar berikutnya dimuat dulu, baru ditampilkan.
 *  - Berhenti saat halaman ditutup atau layar disembunyikan. Tersimpan di server, berlaku di semua perangkat Owner.
 * ===================================================================== */
var LatarDash = {
  BAWAAN: [['img/latar-daun-lebar.webp', 'Daun oranye'], ['img/latar-apotek-etalase.webp', 'Etalase apotek'], ['img/latar-masuk-lebar.webp', 'Gradasi hangat']], MAKS: 8,
  JEDA: [['5', '5 detik'], ['8', '8 detik'], ['10', '10 detik'], ['15', '15 detik'], ['30', '30 detik'], ['60', '1 menit'], ['300', '5 menit']],
  kini: function () { var d = (Tema.b || {}).dash || {}; return { g: d.g && d.g.length ? d.g : [{ u: LatarDash.BAWAAN[0][0], y: 50 }], jeda: d.jeda == null ? 10 : +d.jeda }; },
  gaya: function (x) { return 'background-image:url("' + String(x.u).replace(/["\\\n]/g, '') + '");background-position:center ' + (x.y == null ? 50 : +x.y) + '%'; },
  html: function () { var d = LatarDash.kini(), i = (HST.ldIdx || 0) % d.g.length; return '<div class="banner-latar" data-i="' + i + '" aria-hidden="true"><i class="tampil" style="' + esc(LatarDash.gaya(d.g[i])) + '"></i></div>'; },
  jalankan: function (w, d) {
    if (!w) return; d = d || LatarDash.kini(); var giliran = w._giliran = (w._giliran || 0) + 1;
    if (d.g.length < 2 || !(d.jeda > 0)) return;
    (function detak() {
      setTimeout(function () {
        if (!w.isConnected || w._giliran !== giliran) return;
        if (document.hidden) { detak(); return; }
        var i = (+w.dataset.i + 1) % d.g.length;
        Gambar.muat(d.g[i].u).then(function () {
          if (!w.isConnected || w._giliran !== giliran) return;
          var lama = w.lastElementChild, baru = el('<i style="' + esc(LatarDash.gaya(d.g[i])) + '"></i>');
          w.appendChild(baru); void baru.offsetWidth; baru.classList.add('tampil'); w.dataset.i = i; if (!w.closest('.lapis')) HST.ldIdx = i;
          setTimeout(function () { if (lama && lama.parentNode) lama.remove(); }, 1300);
        }, function () { w.dataset.i = i; }).then(detak);                              // gambar gagal dimuat (offline): lewati
      }, d.jeda * 1000);
    })();
  },
  buka: function (selesai) {
    var d = LatarDash.kini(), L = d.g.map(function (x) { return { u: x.u, y: x.y }; }), jeda = d.jeda || 10, ganti = d.jeda > 0;
    Modal.buka({
      judul: 'Gambar latar dashboard', lebar: true,
      isi: '<div class="banner ld-pratinjau"><div class="banner-latar" id="ldPrev" data-i="0"></div><img class="logo-app" src="' + esc(Tema.b.logo) + '" alt=""><div><h2>' + esc(Tema.b.namaApp) + '</h2><p>Pratinjau. Belum berlaku sampai Anda menekan Simpan.</p></div></div>' +
        '<div class="ld-daftar" id="ldDaftar"></div>' +
        '<div class="ld-tambah"><label class="btn" style="cursor:pointer">' + ik('upload', 's') + 'Unggah gambar<input type="file" id="ldFile" accept="image/jpeg,image/png,image/webp" multiple hidden></label><span id="ldBawaan"></span></div>' +
        '<div class="bantu ld-bantu">Pakai gambar mendatar, minimal lebar 1200 px. Paling banyak ' + LatarDash.MAKS + ' gambar. Sisi kiri otomatis digelapkan agar tulisan terbaca.</div>' +
        '<div id="ldGanti"><label class="baris-atur" style="cursor:pointer"><span class="ket"><b>Bergantian otomatis</b><small>Gambar berganti sendiri dengan halus.</small></span><span class="saklar"><input type="checkbox" id="ldOto"' + (ganti ? ' checked' : '') + '><span></span></span></label>' +
        '<div class="medan" id="ldJedaM"><label for="ldJeda">Ganti setiap</label><select class="input" id="ldJeda">' + (LatarDash.JEDA.some(function (x) { return +x[0] === jeda; }) ? LatarDash.JEDA : [[String(jeda), jeda + ' detik']].concat(LatarDash.JEDA)).map(function (x) { return '<option value="' + x[0] + '"' + (+x[0] === jeda ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div></div>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="ldSimpan">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        var D = lp.querySelector('#ldDaftar'), P = lp.querySelector('#ldPrev'), oto = lp.querySelector('#ldOto'), jd = lp.querySelector('#ldJeda');
        var lihat = function (i) { P.dataset.i = i; P.innerHTML = '<i class="tampil" style="' + esc(LatarDash.gaya(L[i])) + '"></i>'; };
        var putar = function () { LatarDash.jalankan(P, { g: L, jeda: L.length > 1 && oto.checked ? +jd.value : 0 }); };
        var gambar = function (i) {
          D.innerHTML = L.map(function (x, n) {
            return '<div class="ld-item" data-n="' + n + '"><button type="button" class="ld-gambar" data-ld="lihat" aria-label="Lihat gambar ' + (n + 1) + '" style="' + esc(LatarDash.gaya(x)) + '"><b>' + (n + 1) + '</b></button>' +
              '<label class="ld-geser"><span class="mini redup">Geser naik/turun</span><input type="range" min="0" max="100" value="' + x.y + '" data-ld="y"></label>' +
              '<div class="ld-aksi"><button type="button" class="btn kecil ikon" data-ld="naik" title="Pindah ke depan" aria-label="Pindah ke depan"' + (n ? '' : ' disabled') + '>' + ik('chevron-up', 's') + '</button><button type="button" class="btn kecil ikon" data-ld="turun" title="Pindah ke belakang" aria-label="Pindah ke belakang"' + (n < L.length - 1 ? '' : ' disabled') + '>' + ik('chevron-down', 's') + '</button>' +
              '<button type="button" class="btn kecil ikon" data-ld="hapus" title="Hapus dari daftar" aria-label="Hapus gambar ' + (n + 1) + '"' + (L.length > 1 ? '' : ' disabled') + '>' + ik('trash-2', 's') + '</button></div></div>';
          }).join('');
          var sisa = LatarDash.BAWAAN.filter(function (b) { return !L.some(function (x) { return x.u === b[0]; }); }), penuh = L.length >= LatarDash.MAKS;
          lp.querySelector('#ldBawaan').innerHTML = penuh ? '' : sisa.map(function (b) { return '<button type="button" class="ld-pilih" data-ldb="' + b[0] + '"><i style="background-image:url(' + b[0] + ')"></i>' + ik('plus', 's') + b[1] + '</button>'; }).join('');
          lp.querySelector('#ldFile').disabled = penuh; lp.querySelector('#ldGanti').hidden = L.length < 2; lp.querySelector('#ldJedaM').hidden = !oto.checked;
          lihat(Math.min(i || 0, L.length - 1)); putar();
        };
        D.addEventListener('input', function (e) { var r = e.target.closest('[data-ld=y]'); if (!r) return; var n = +r.closest('.ld-item').dataset.n; L[n].y = +r.value; r.closest('.ld-item').querySelector('.ld-gambar').style.backgroundPosition = 'center ' + r.value + '%'; lihat(n); });
        D.addEventListener('change', putar);
        lp.addEventListener('click', function (e) {
          var b = e.target.closest('button[data-ld]'), t = e.target.closest('[data-ldb]');
          if (t && L.length < LatarDash.MAKS) { L.push({ u: t.dataset.ldb, y: 50 }); gambar(L.length - 1); return; }
          if (!b) return; var n = +b.closest('.ld-item').dataset.n, a = b.dataset.ld;
          if (a === 'lihat') { lihat(n); putar(); return; }
          if (a === 'hapus') L.splice(n, 1); else { var ke = n + (a === 'naik' ? -1 : 1), x = L[n]; L[n] = L[ke]; L[ke] = x; n = ke; }
          gambar(n);
        });
        oto.onchange = function () { lp.querySelector('#ldJedaM').hidden = !oto.checked; putar(); }; jd.onchange = putar;
        lp.querySelector('#ldFile').onchange = function (e) {
          var F = Array.prototype.slice.call(e.target.files, 0, LatarDash.MAKS - L.length), banyak = e.target.files.length > F.length; e.target.value = '';
          F.reduce(function (p, f) {
            return p.then(function () {
              return Gambar.baca(f).then(function (u) {
                if (f.type === 'image/svg+xml') throw new Error('Gambar harus JPG, PNG, atau WEBP.');
                return Gambar.muat(u).then(function (img) { var r = img.naturalHeight / img.naturalWidth; if (img.naturalWidth < 900) Toast.info('Gambar "' + f.name + '" kecil, mungkin tampak kurang tajam.'); return Gambar.kompres(u, { maks: Math.round(1600 * Math.max(1, Math.min(1.5, r))), tipe: 'image/jpeg', kualitas: 0.82 }); });
              }).then(function (u) { L.push({ u: u, y: 50 }); gambar(L.length - 1); });
            }).catch(function (er) { Toast.galat(er.message); });
          }, Promise.resolve()).then(function () { if (banyak) Toast.info('Paling banyak ' + LatarDash.MAKS + ' gambar.'); });
        };
        lp.querySelector('#ldSimpan').onclick = function () {
          var btn = this; Form.sibuk(btn, true, 'Menyimpan…');
          T('tampilan.latarDash', { gambar: L, jeda: oto.checked ? +jd.value : 0 }).then(function (b) {
            HST.ldIdx = 0; Tema.terapkan(b, true); if (Sesi.boot) Sesi.boot.branding = b; m.tutup(); Toast.sukses('Gambar latar dashboard tersimpan.'); if (selesai) selesai();
          }).catch(function (er) { Form.sibuk(btn, false); Toast.galat(er.code === 'VALIDATION' && /tidak dikenal: tampilan/.test(er.message) ? 'Server masih versi lama. Terbitkan "Versi baru" di Apps Script dulu.' : er.message); });
        };
        gambar(0);
      }
    });
  }
};

/* v1.18.0: gambar latar kartu "Penjualan Kotor" di Dashboard, khusus HP. Laptop & tablet tetap warna polos. u kosong = polos. */
var LatarKartu = {
  BAWAAN: [['img/latar-kartu-laporan.webp', 'Kalkulator & laporan']].concat(LatarDash.BAWAAN),
  kini: function () { var k = (Tema.b || {}).kartu; return k && k.u !== undefined ? k : { u: LatarKartu.BAWAAN[0][0], y: 50 }; },
  html: function () { var k = LatarKartu.kini(); return k.u ? '<i class="kpi-latar" style="' + esc(LatarDash.gaya(k)) + '" aria-hidden="true"></i>' : ''; },
  buka: function (selesai) {
    var k = LatarKartu.kini(), x = { u: k.u, y: k.y == null ? 50 : k.y }, unggahan = /^img\//.test(x.u) || !x.u ? '' : x.u;
    Modal.buka({
      judul: 'Latar kartu penjualan (HP)',
      isi: '<div class="kartu kpi sorot lk-pratinjau"><span id="lkPrev"></span><div class="kpi-kepala"><span>Penjualan Kotor</span><span class="kpi-ikon">' + ik('banknote', 's') + '</span></div><div class="kpi-nilai">Rp 1.250.000</div><div class="kpi-banding">' + naikTurun(12.5) + '<span>vs kemarin</span></div></div>' +
        '<label class="ld-geser" id="lkGeser" style="margin-top:14px"><span class="mini redup">Geser gambar naik/turun</span><input type="range" min="0" max="100" value="' + x.y + '" id="lkY"></label>' +
        '<div class="lk-pilihan" id="lkPilih"></div><label class="btn" style="cursor:pointer;margin-top:12px">' + ik('upload', 's') + 'Unggah gambar sendiri<input type="file" id="lkFile" accept="image/jpeg,image/png,image/webp" hidden></label>' +
        '<div class="bantu ld-bantu">Pakai gambar mendatar, sebaiknya lebar minimal 1000 px. Gambar otomatis digelapkan agar angka tetap terbaca. Hanya tampil di HP.</div>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="lkSimpan">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        var gambar = function () {
          lp.querySelector('#lkPrev').innerHTML = x.u ? '<i class="kpi-latar" style="' + esc(LatarDash.gaya(x)) + '"></i>' : ''; lp.querySelector('#lkGeser').hidden = !x.u;
          var L = [['', 'Polos']].concat(unggahan ? [[unggahan, 'Gambar Anda']] : [], LatarKartu.BAWAAN);
          lp.querySelector('#lkPilih').innerHTML = L.map(function (b, i) { return '<button type="button" data-n="' + i + '" aria-pressed="' + (b[0] === x.u) + '"><i style="' + (b[0] ? esc(LatarDash.gaya({ u: b[0], y: 50 })) : 'background:var(--p)') + '"></i><span>' + esc(b[1]) + '</span></button>'; }).join('');
          $$('#lkPilih button', lp).forEach(function (t, i) { t.onclick = function () { x = { u: L[i][0], y: 50 }; lp.querySelector('#lkY').value = 50; gambar(); }; });
        };
        lp.querySelector('#lkY').oninput = function () { x.y = +this.value; var i = lp.querySelector('#lkPrev i'); if (i) i.style.backgroundPosition = 'center ' + x.y + '%'; };
        lp.querySelector('#lkFile').onchange = function (e) {
          var f = e.target.files[0]; e.target.value = ''; if (!f) return;
          Gambar.baca(f).then(function (u) {
            if (f.type === 'image/svg+xml') throw new Error('Gambar harus JPG, PNG, atau WEBP.');
            return Gambar.muat(u).then(function (img) { if (img.naturalWidth < 700) Toast.info('Gambar ini kecil, mungkin tampak kurang tajam.'); return Gambar.kompres(u, { maks: 1200, tipe: 'image/jpeg', kualitas: 0.82 }); });
          }).then(function (u) { unggahan = u; x = { u: u, y: 50 }; lp.querySelector('#lkY').value = 50; gambar(); }).catch(function (er) { Toast.galat(er.message); });
        };
        lp.querySelector('#lkSimpan').onclick = function () {
          var btn = this; Form.sibuk(btn, true, 'Menyimpan…');
          T('tampilan.latarKartu', x).then(function (b) { Tema.terapkan(b, true); if (Sesi.boot) Sesi.boot.branding = b; Router.lupakan(); m.tutup(); Toast.sukses('Latar kartu penjualan tersimpan.'); if (selesai) selesai(); })
            .catch(function (er) { Form.sibuk(btn, false); Toast.galat(er.code === 'VALIDATION' && /tidak dikenal: tampilan/.test(er.message) ? 'Server belum diperbarui ke V.0.14. Ikuti langkah A di Panduan Pembaruan (sampai Deploy → Versi baru), lalu coba lagi.' : er.message); });
        };
        gambar();
      }
    });
  }
};

/* Kata sapaan sesuai jam & nama panggilan. Selalu dimuat: dipakai layar sapaan (login) dan banner Dashboard. */
var Sapa = {
  MULAI: [['pagi', 4], ['siang', 11], ['sore', 15], ['malam', 18]],
  waktu: function (jam) { if (jam == null) jam = new Date().getHours(); var w = 'malam'; Sapa.MULAI.forEach(function (x) { if (jam >= x[1]) w = x[0]; }); return w; },      // lewat tengah malam = malam
  panggilan: function (nama) { var n = String(nama || '').split(',')[0].replace(/^((apt|drs?|dra|hj?|ns|bpk|ibu)\.?\s+)+/i, '').trim().replace(/^(muh?ammad|mohamm?ad|muh|moh|moch|m)\.?\s+(?=\S)/i, '').split(/\s+/)[0] || ''; return n.charAt(0).toUpperCase() + n.slice(1); }
};
