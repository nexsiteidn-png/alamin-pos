/* =====================================================================
 * ALAMIN POS — Koreksi stok satu produk (v1.12.0)
 * Membetulkan stok yang salah tanpa opname penuh. Jumlah boleh diisi dalam satuan apa pun, dari yang terkecil sampai
 * yang terbesar; hasilnya langsung terlihat (sebelum → sesudah) sebelum disimpan. Tetap bisa dicatat saat offline.
 * ===================================================================== */
var KoreksiStok = (function () {
  var CARA = [['jadikan', 'Ganti jadi', 'Isi jumlah barang yang benar-benar ada sekarang.'], ['tambah', 'Tambah', 'Isi berapa yang ditambahkan ke stok.'], ['kurangi', 'Kurangi', 'Isi berapa yang dikurangkan dari stok.']];
  var ALASAN = ['Salah input / salah hitung', 'Barang rusak / pecah', 'Barang hilang', 'Barang ditemukan / lebih', 'Dipakai sendiri', 'Lainnya'];     // sama dengan CC.KOREKSI_ALASAN di server
  function pesan(er) { return /Aksi tidak dikenal/.test(er.message) ? 'Server belum diperbarui ke V.0.12. Ikuti langkah A di Panduan Pembaruan (sampai Deploy → Versi baru), lalu coba lagi.' : er.message; }
  function naik(p) { return p.satuan.slice().sort(function (a, b) { return a[1] - b[1]; }); }      // terkecil → terbesar
  function batchAda(pid) { return Katalog.batch(pid).filter(function (b) { return b.id.indexOf('lokal-') !== 0 && b.sisa > 0; }); }

  // ulang: kiriman yang ditolak server → isiannya ditampilkan lagi
  function buka(pid, ulang) {
    var S = { pid: pid || '', batch: '', cara: 'jadikan', isi: {}, tambahSat: false, sistem: 0 }, u = ulang && ulang.payload;
    if (u) { S.batch = u.batch_id || 'baru'; S.cara = u.cara; S.caraDipilih = true; (u.jumlah || []).forEach(function (j) { S.isi[j[0]] = j[1]; }); S.alasan = u.alasan; S.cat = u.catatan; S.nb = u.no_batch || ''; S.ed = u.ed || ''; S.lok = u.lokasi || 'etalase'; }
    Modal.buka({
      judul: 'Koreksi stok', laci: true, lebar: true, isi: '<div id="ksIsi" class="kor"></div>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="ksSimpan" disabled>' + ik('check', 's') + 'Simpan koreksi</button>',
      saatBuka: function (lp, m) {
        var w = lp.querySelector('#ksIsi'), btn = lp.querySelector('#ksSimpan');
        function p_() { return Katalog.produk(S.pid); }
        function b_() { return S.batch === 'baru' ? null : batchAda(S.pid).filter(function (b) { return b.id === S.batch; })[0] || null; }
        function pilih(id) { S.pid = id; var L = batchAda(id); S.batch = L.length ? L[0].id : 'baru'; S.isi = {}; S.tambahSat = false; S.cara = L.length ? 'jadikan' : 'tambah'; gambar(); }

        function gambar() {
          var p = p_();
          if (!p) {
            btn.disabled = true;
            w.innerHTML = '<p class="redup" style="margin-bottom:12px">Pilih obat atau barang yang stoknya mau dibetulkan.</p><div class="input-ikon">' + ik('search', 's') + '<input class="input" id="korCari" placeholder="Ketik nama obat, kode, atau pindai barcode…" autocomplete="off" autofocus></div>';
            Barang.pilihProduk(w.querySelector('#korCari'), function (x) { Tarik.tutup(); pilih(x.id); }); return;
          }
          var L = batchAda(p.id), b = b_(), sat = naik(p), baru = !b;
          if (baru && S.batch !== 'baru') S.batch = 'baru';
          S.sistem = b ? b.sisa : 0;
          w.innerHTML = '<div class="kor-produk">' + Barang.foto(p, 'foto-sedang') + '<div><b>' + esc(p.nama) + '</b><small class="redup">' + esc(p.kode) + ' · Rak ' + esc(p.rak || '—') + '</small><small>Stok di sistem: <b>' + esc(Barang.rincian(p, p.stok)) + '</b></small></div>' + (pid ? '' : '<button type="button" class="btn kecil" data-k="ganti">Ganti</button>') + '</div>' +
            (L.length ? '<div class="medan"><label>' + (L.length > 1 ? 'Batch yang dibetulkan' : 'Batch') + '</label><div class="pilih-jenis kor-batch">' +
              L.map(function (x) { return '<label><input type="radio" name="korB" value="' + esc(x.id) + '"' + (S.batch === x.id ? ' checked' : '') + '><span><b>' + esc(x.no) + '</b><small class="redup">' + (x.ed ? 'ED ' + Fmt.tgl(x.ed) : 'Tanpa ED') + ' · ' + (x.lok === 'gudang' ? 'Gudang' : 'Etalase') + '</small></span><b class="kor-sisa">' + esc(Barang.rincian(p, x.sisa)) + '</b></label>'; }).join('') +
              '<label><input type="radio" name="korB" value="baru"' + (baru ? ' checked' : '') + '><span><b>Batch lain</b><small class="redup">Barang yang belum tercatat di atas</small></span></label></div></div>'
              : '<div class="panduan kecil" style="margin-bottom:16px">' + ik('info', 's') + ' Stok barang ini masih kosong. Isi jumlah yang ada, nanti dicatat sebagai stok baru.</div>') +
            (baru ? '<div class="baris-2"><div class="medan"><label>Nomor batch <span class="redup">(boleh kosong)</span></label><input class="input" id="korNb" maxlength="40" value="' + esc(S.nb || '') + '" placeholder="KOREKSI"></div><div class="medan"><label>Kedaluwarsa <span class="redup">(boleh kosong)</span></label><input class="input" type="date" id="korEd" min="' + Fmt.tambahHari(Fmt.hariIni(), 1) + '" value="' + esc(S.ed || '') + '"></div></div>' +
              '<div class="medan"><label>Disimpan di</label><div class="segmen penuh" data-seg="lok"><button type="button" data-v="etalase" class="' + (S.lok !== 'gudang' ? 'aktif' : '') + '">Etalase</button><button type="button" data-v="gudang" class="' + (S.lok === 'gudang' ? 'aktif' : '') + '">Gudang</button></div></div>'
              : '<div class="medan"><label>Cara membetulkan</label><div class="segmen penuh p" data-seg="cara">' + CARA.map(function (c) { return '<button type="button" data-v="' + c[0] + '" class="' + (S.cara === c[0] ? 'aktif' : '') + '">' + c[1] + '</button>'; }).join('') + '</div><div class="bantu">' + CARA.filter(function (c) { return c[0] === S.cara; })[0][2] + '</div></div>') +
            '<div class="medan"><label>Jumlah</label><div class="bantu">Isi di satuan mana saja. Boleh lebih dari satu, nanti dijumlahkan.</div><div class="kor-sat">' +
            sat.map(function (s) { return '<label><span><b>' + esc(s[0]) + '</b><small class="redup">' + (s[1] > 1 ? 'isi ' + Fmt.angka(s[1]) + ' ' + esc(p.dasar) : 'satuan terkecil') + '</small></span><button type="button" class="btn kecil ikon" data-geser="-1" aria-label="Kurangi 1 ' + esc(s[0]) + '">−</button><input class="input angka" type="number" min="0" step="1" inputmode="numeric" data-sat="' + esc(s[0]) + '" data-isi="' + s[1] + '" value="' + esc(S.isi[s[0]] == null ? '' : S.isi[s[0]]) + '" placeholder="0" aria-label="Jumlah ' + esc(s[0]) + '"><button type="button" class="btn kecil ikon" data-geser="1" aria-label="Tambah 1 ' + esc(s[0]) + '">' + ik('plus', 's') + '</button></label>'; }).join('') + '</div>' +
            (sat.length < 4 && Sesi.bisa('produk') ? S.tambahSat ? formSatuan(p, sat) : '<button type="button" class="btn kecil hantu" data-k="tambahSat" style="align-self:flex-start">' + ik('plus', 's') + 'Tambah satuan lebih besar</button>' : '') + '</div>' +
            '<div id="korHasil"></div>' +
            '<div class="medan"><label>Alasan *</label><select class="input" id="korAlasan"><option value="">Pilih alasan…</option>' + ALASAN.map(function (a) { return '<option' + (S.alasan === a ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select></div>' +
            '<div class="medan"><label>Keterangan <span class="redup" id="korWajib">(boleh kosong)</span></label><input class="input" id="korCat" maxlength="160" value="' + esc(S.cat || '') + '" placeholder="mis. 1 strip terinjak"></div>';
          hitung();
        }
        function formSatuan(p, sat) {
          var ada = {}; sat.forEach(function (s) { ada[s[0].toLowerCase()] = 1; });
          var saran = ['Strip', 'Box', 'Botol', 'Dus', 'Pak'].filter(function (x) { return !ada[x.toLowerCase()]; }), hd = sat[0][2];
          return '<div class="kor-baru"><b class="kecil">Satuan baru untuk ' + esc(p.nama) + '</b><div class="kor-baru-isi"><label class="mini">Nama<input class="input" id="korSn" maxlength="20" list="korSl" value="' + esc(saran[0] || '') + '"><datalist id="korSl">' + saran.map(function (x) { return '<option value="' + x + '">'; }).join('') + '</datalist></label>' +
            '<label class="mini">Isi (' + esc(p.dasar) + ')<input class="input angka" id="korSi" type="number" min="2" step="1" inputmode="numeric" placeholder="mis. 10"></label>' +
            '<label class="mini">Harga jual<input class="input angka" id="korSh" type="number" min="0" inputmode="numeric" placeholder="' + (hd > 0 ? 'otomatis' : 'menyusul') + '"></label></div>' +
            '<div class="mini redup">Contoh: 1 Strip isi 10 ' + esc(p.dasar) + '. Lihat isi yang benar di kemasannya. Satuan ini tersimpan dan ikut tampil di Kasir' + (hd > 0 ? '.' : ' setelah harganya diisi.') + '</div>' +
            '<div style="display:flex;gap:8px"><button type="button" class="btn kecil" data-k="batalSat">Batal</button><button type="button" class="btn kecil garis-p" data-k="simpanSat">Simpan satuan</button></div></div>';
        }
        /* Ambil isian yang sedang tampil supaya tidak hilang saat bagian lain digambar ulang */
        function simpanIsian() {
          var v = function (id) { var e = w.querySelector(id); return e ? e.value : undefined; };
          $$('[data-sat]', w).forEach(function (i) { if (i.value === '') delete S.isi[i.dataset.sat]; else S.isi[i.dataset.sat] = i.value; });
          if (v('#korNb') !== undefined) { S.nb = v('#korNb'); S.ed = v('#korEd'); } if (v('#korAlasan') !== undefined) { S.alasan = v('#korAlasan'); S.cat = v('#korCat'); }
        }
        function hitung() {
          var p = p_(), h = w.querySelector('#korHasil'); if (!p || !h) return null; simpanIsian();      // h kosong: kolom cari baru saja dilepas saat layar diganti
          var tot = 0, isi = 0, salah = '', b = b_(), kini = b ? b.sisa : 0, cara = b ? S.cara : 'tambah';
          $$('[data-sat]', w).forEach(function (i) {
            if (i.value === '' && !(i.validity && i.validity.badInput)) return; var n = Number(i.value); isi++;
            if (i.value === '' || !(n >= 0) || n !== Math.floor(n)) salah = 'Jumlah harus angka bulat, tidak boleh minus atau koma.'; else tot += n * +i.dataset.isi;
          });
          var wajib = S.alasan === 'Lainnya'; w.querySelector('#korWajib').textContent = wajib ? '(wajib diisi)' : '(boleh kosong)';
          var jadi = cara === 'jadikan' ? tot : cara === 'tambah' ? kini + tot : kini - tot, sel = jadi - kini;
          if (!salah && isi && jadi < 0) salah = 'Stok batch ini hanya ' + Barang.rincian(p, kini) + ', tidak bisa dikurangi ' + Barang.rincian(p, tot) + '.';
          if (salah) h.innerHTML = '<div class="panduan bahaya kecil" style="margin-bottom:16px">' + ik('circle-alert', 's') + ' ' + esc(salah) + '</div>';
          else if (!isi) h.innerHTML = '';
          else h.innerHTML = '<div class="kor-hasil' + (sel < 0 ? ' turun' : sel > 0 ? ' naik' : '') + '"><div><small>Stok sekarang</small><b>' + esc(Barang.rincian(p, p.stok)) + '</b></div>' + ik('chevron-right') + '<div><small>Setelah disimpan</small><b>' + esc(Barang.rincian(p, p.stok + sel)) + '</b></div>' +
            '<span>' + (sel ? (sel > 0 ? '+' : '−') + Fmt.angka(Math.abs(sel)) + ' ' + esc(p.dasar) : 'Tidak ada perubahan') + '</span></div>';
          btn.disabled = !!S.mengirim || !!salah || !isi || !sel || !S.alasan || (wajib && String(S.cat || '').trim().length < 3);
          return { tot: tot, sel: sel, cara: cara, b: b };
        }
        w.addEventListener('input', hitung);
        w.addEventListener('change', function (e) { if (e.target.name === 'korB') { simpanIsian(); S.batch = e.target.value; if (S.batch !== 'baru' && !S.caraDipilih) S.cara = 'jadikan'; gambar(); } else hitung(); });
        w.addEventListener('click', function (e) {
          var g = e.target.closest('[data-geser]'), sg = e.target.closest('[data-seg] button'), k = e.target.closest('[data-k]');
          if (g) { e.preventDefault(); var i = g.parentNode.querySelector('input'); i.value = Math.max(0, (Math.floor(+i.value) || 0) + +g.dataset.geser); hitung(); return; }
          if (sg) { simpanIsian(); if (sg.parentNode.dataset.seg === 'lok') S.lok = sg.dataset.v; else { S.cara = sg.dataset.v; S.caraDipilih = true; } gambar(); return; }
          if (!k) return;
          if (k.dataset.k === 'ganti') { S.pid = ''; S.nb = S.ed = ''; gambar(); var c = w.querySelector('#korCari'); if (c) c.focus(); return; }
          simpanIsian();
          if (k.dataset.k === 'tambahSat') { if (!Barang.online()) return; S.tambahSat = true; gambar(); w.querySelector('#korSi').focus(); }
          if (k.dataset.k === 'batalSat') { S.tambahSat = false; gambar(); }
          if (k.dataset.k === 'simpanSat') {
            if (!Barang.online()) return;
            var p = p_(), nm = w.querySelector('#korSn').value.trim(), is = w.querySelector('#korSi').value, hj = w.querySelector('#korSh').value;
            if (!nm || !(+is >= 2)) { Toast.galat('Isi nama satuan dan isinya (minimal 2).'); return; }
            Form.sibuk(k, true);
            T('produk.satuan', { produk_id: p.id, satuan: nm, isi: +is, harga_jual: +hj || 0, client_id: S.cidSat = S.cidSat || idBaru() }, { sesudah: Barang.sesudah(), lengkap: true }).then(function (res) {
              Katalog.terimaSesudah(res); S.cidSat = ''; S.tambahSat = false; gambar(); Toast.sukses('Satuan ' + nm + ' isi ' + Fmt.angka(+is) + ' ditambahkan.');
            }).catch(function (er) { if (er.code !== 'JARINGAN') S.cidSat = ''; Form.sibuk(k, false); Toast.galat(pesan(er)); });
          }
        });
        function idBaru() { return 'c-' + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); }
        btn.onclick = function () {
          var h = hitung(), p = p_(); if (!h || btn.disabled) return;
          var kirim = { produk_id: p.id, batch_id: h.b ? h.b.id : '', cara: h.cara, sistem: h.b ? h.b.sisa : '', alasan: S.alasan, catatan: S.cat || '', jumlah: Object.keys(S.isi).map(function (k) { return [k, +S.isi[k]]; }) };
          if (!h.b) { kirim.no_batch = S.nb || ''; kirim.ed = S.ed || ''; kirim.lokasi = S.lok || 'etalase'; }
          S.mengirim = true; Form.sibuk(btn, true); if (ulang) Antrean.buang(ulang.id);
          // v1.15.0: jendela langsung tertutup, angkanya langsung berubah, pengirimannya di latar
          var latar = navigator.onLine !== false && Antrean.bisaAntre('stok.koreksi'); if (latar) m.tutup();
          Antrean.kirim('stok.koreksi', kirim, { sesudah: Barang.sesudah(), label: 'Koreksi stok · ' + p.nama, latar: latar, pesanOk: function (d) { return 'Stok ' + p.nama + ' sekarang ' + Barang.rincian(p, d.stok) + '.'; } }).then(function (res) {
            if (res.latar) return;
            if (res.antre) { m.tutup(); Toast.sukses('Koreksi disimpan di perangkat. Terkirim otomatis saat online.'); return; }
            Katalog.terimaSesudah(res); m.tutup();
            Toast.sukses('Stok ' + p.nama + ' sekarang ' + Barang.rincian(p, res.data.stok) + '.');
          }).catch(function (er) {
            S.mengirim = false; Form.sibuk(btn, false); Toast.galat(pesan(er));
            if (er.fields && er.fields.sistem) { Katalog.tab = null; Katalog.sinkron(true).then(function () { simpanIsian(); gambar(); }); }      // stok berubah di perangkat lain: tampilkan angka terbaru
          });
        };
        if (S.pid && !u) pilih(S.pid); else gambar();
        if (u) Toast.info('Stoknya sudah berubah sejak diisi. Periksa angkanya, lalu simpan lagi.');
      }
    });
  }
  return { buka: buka };
})();
