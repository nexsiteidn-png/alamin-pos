/* =====================================================================
 * ALAMIN POS — Retur (dipakai bersama): retur penjualan (dari Riwayat), retur pembelian
 * ke PBF (dari Supplier/Inventori), dan daftar riwayat retur (tab Inventori › Retur).
 * v1.15.0: retur juga bisa dicatat saat offline (masuk antrean, diperiksa lagi oleh server saat terkirim).
 * ===================================================================== */
(function () {
  var R = window.Retur = {};
  function online(aksi) { return Antrean.boleh(aksi); }                          // v1.15.0: dengan nama aksi = boleh juga saat offline (masuk antrean)
  R.ALASAN_JUAL = ['Salah beli / berubah pikiran', 'Kemasan rusak', 'Salah ambil obat', 'Efek tidak cocok (resep diganti dokter)', 'Kelebihan jumlah'];

  /* ---------- Retur penjualan: d = hasil riwayat.detail ---------- */
  R.formJual = function (d, setelah, sesudah) {
    if (!online('retur.jual')) return;
    var sisa = d.baris.map(function (b) { return Math.max(0, Math.round((b.qty - b.retur) * 100) / 100); });
    if (!sisa.some(function (x) { return x > 0; })) { Toast.info('Semua barang di struk ini sudah diretur.'); return; }
    var q = sisa.map(function () { return 0; }), layak = d.baris.map(function () { return true; });
    var perUnit = d.baris.map(function (b) { return b.qty ? (b.subtotal - b.diskon) / b.qty * (d.faktor || 1) : 0; });
    Modal.buka({
      judul: 'Retur penjualan · ' + d.no, laci: true, lebar: true,
      isi: '<div class="panduan kecil">' + ik('info', 's') + ' Pilih barang yang dikembalikan pelanggan. Nilai pengembalian = harga yang dibayar (setelah diskon, termasuk pajak). Biaya racik/ongkir tidak dikembalikan. Barang <b>layak jual</b> masuk lagi ke stok batch asalnya; barang rusak hanya dicatat.</div>' +
        '<div class="daftar retur-daftar">' + d.baris.map(function (b, i) {
          return '<div class="retur-baris' + (sisa[i] ? '' : ' redup') + '" data-i="' + i + '"><div class="rb-info"><b class="kecil">' + esc(b.nama) + '</b><small class="redup">Dibeli ' + Fmt.angka(b.qty) + ' ' + esc(b.satuan) + ' @ ' + Fmt.rp(b.harga) +
            (b.retur ? ' · sudah diretur ' + Fmt.angka(b.retur) : '') + '</small><small>Kembali ' + Fmt.rp(Math.round(perUnit[i])) + ' / ' + esc(b.satuan) + '</small></div>' +
            (sisa[i] ? '<div class="stepper"><button type="button" data-k="-">' + ik('minus', 's') + '</button><input type="number" min="0" max="' + sisa[i] + '" value="0" inputmode="numeric" data-q><button type="button" data-k="+">' + ik('plus', 's') + '</button></div>' +
              '<label class="saklar-mini" title="Layak dijual lagi"><input type="checkbox" data-layak checked><span>Layak jual</span></label>' : '<span class="chip">Sudah diretur</span>') + '</div>';
        }).join('') + '</div>' +
        '<div class="baris-2" style="margin-top:14px"><div class="medan"><label>Alasan retur</label><input class="input" id="rtAlasan" list="rtAlasanL" maxlength="200" placeholder="Pilih atau ketik alasan"><datalist id="rtAlasanL">' + R.ALASAN_JUAL.map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist></div>' +
        '<div class="medan"><label>' + (d.piutang && d.piutang.sisa > 0 ? 'Bila melebihi sisa piutang, uang dikembalikan' : 'Uang dikembalikan') + '</label><select class="input" id="rtMetode"><option value="laci">Tunai dari laci kasir</option><option value="nontunai">Transfer / QRIS (di luar laci)</option></select></div></div>' +
        (d.piutang && d.piutang.sisa > 0 ? '<div class="panduan kecil">' + ik('hand-coins', 's') + ' Struk ini piutang (sisa ' + Fmt.rp(d.piutang.sisa) + '). Nilai retur <b>memotong sisa piutang dulu</b>; uang baru dikembalikan bila nilai retur melebihi sisa piutang.</div>' : '') +
        '<pre class="galat-blok" id="rtGalat" hidden></pre>',
      kaki: '<span class="retur-total" id="rtTotal">Rp 0</span><button class="btn" data-tutup>Batal</button><button class="btn utama" id="rtOk" disabled>' + ik('rotate-ccw', 's') + 'Proses retur</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#rtMetode').value = d.metode === 'tunai' || d.metode === 'piutang' ? 'laci' : 'nontunai';
        function hitung() {
          var tot = 0; q.forEach(function (x, i) { tot += Math.round(perUnit[i] * x); });
          lp.querySelector('#rtTotal').innerHTML = '<small>Dikembalikan</small><b>' + Fmt.rp(tot) + '</b>';
          lp.querySelector('#rtOk').disabled = !q.some(function (x) { return x > 0; });
        }
        lp.querySelector('.retur-daftar').addEventListener('click', function (e) {
          var k = e.target.closest('[data-k]'); if (!k) return;
          var r = k.closest('.retur-baris'), i = +r.dataset.i, inp = r.querySelector('[data-q]');
          q[i] = Math.max(0, Math.min(sisa[i], q[i] + (k.dataset.k === '+' ? 1 : -1))); inp.value = q[i]; hitung();
        });
        lp.querySelector('.retur-daftar').addEventListener('input', function (e) {
          var r = e.target.closest('.retur-baris'); if (!r) return; var i = +r.dataset.i;
          if (e.target.matches('[data-q]')) { q[i] = Math.max(0, Math.min(sisa[i], Math.floor(+e.target.value || 0))); hitung(); }
        });
        lp.querySelector('.retur-daftar').addEventListener('change', function (e) {
          var r = e.target.closest('.retur-baris'); if (r && e.target.matches('[data-q]')) e.target.value = q[+r.dataset.i];
          if (r && e.target.matches('[data-layak]')) layak[+r.dataset.i] = e.target.checked;
        });
        hitung();
        lp.querySelector('#rtOk').onclick = function () {
          if (!online('retur.jual')) return;
          var btn = this, g = lp.querySelector('#rtGalat'), alasan = lp.querySelector('#rtAlasan').value.trim();
          if (alasan.length < 3) { g.textContent = 'Tulis alasan retur.'; g.hidden = false; lp.querySelector('#rtAlasan').focus(); return; }
          var baris = []; q.forEach(function (x, i) { if (x > 0) baris.push({ detail_id: d.baris[i].id, qty: x, layak: layak[i] }); });
          g.hidden = true; Form.sibuk(btn, true, 'Memproses…');
          Antrean.tulis('retur.jual', { client_id: 'rtj-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), transaksi_id: d.id, alasan: alasan, metode: lp.querySelector('#rtMetode').value, baris: baris }, { sesudah: sesudah, modal: m, label: 'Retur ' + d.no, kembar: function (p) { return p.transaksi_id === d.id; } })
            .then(function (res) {
              if (res.stok) Katalog.tambal(res.stok);
              m.tutup(); Toast.sukses('Retur ' + res.kode + ' tersimpan · ' + Fmt.rp(res.nilai) + (res.potongPiutang ? ' (memotong piutang ' + Fmt.rp(res.potongPiutang) + (res.uang ? ', uang kembali ' + Fmt.rp(res.uang) : '') + ').' : res.metode === 'laci' ? ' keluar dari laci.' : ' dikembalikan di luar laci.'));
              if (setelah) setelah(res);
            }).catch(function (er) { Form.sibuk(btn, false); g.textContent = (er.fields && er.fields.baris) || er.message; g.hidden = false; });
        };
      }
    });
  };
  /* Nota retur sederhana untuk dicetak (pakai mesin struk) */
  R.nota = function (res, set) {
    var L = [], tk = (set && set.toko) || {};
    L.push({ k: 'teks', t: tk.nama || 'Apotek', a: 'c', b: true }); if (tk.alamat) L.push({ k: 'teks', t: tk.alamat, a: 'c' });
    L.push({ k: 'garis' }); L.push({ k: 'kotak', t: 'NOTA RETUR' });
    L.push({ k: 'lr', l: 'No. retur', r: res.kode }); L.push({ k: 'lr', l: 'Struk asal', r: res.no }); L.push({ k: 'lr', l: 'Tanggal', r: Fmt.tglJam(res.tanggal) }); L.push({ k: 'lr', l: 'Petugas', r: res.pencatat || '' });
    L.push({ k: 'garis' });
    (res.baris || []).forEach(function (b) { L.push({ k: 'teks', t: b[0] }); L.push({ k: 'lr', l: '  ' + Fmt.angka(b[1]) + ' ' + b[2] + (b[4] ? '' : ' (rusak)'), r: Fmt.angka(b[3]) }); });
    L.push({ k: 'garis' }); L.push({ k: 'lr', l: 'DIKEMBALIKAN', r: Fmt.rp(res.nilai), b: true, besar: true });
    L.push({ k: 'teks', t: res.metode === 'laci' ? 'Tunai' : 'Transfer / non-tunai', a: 'c' });
    return L;
  };

  /* ---------- Retur pembelian ke PBF ----------
   * opsi: { supplier_id, faktur_id, batch_id } — batch diambil dari katalog Owner (sisa > 0) */
  R.formBeli = function (opsi, setelah) {
    if (!online('retur.beli')) return;
    opsi = opsi || {};
    var sup = (Katalog.m && Katalog.m.supplier) || [], pilih = {}, ALASAN = ['Kedaluwarsa / ED dekat', 'Rusak / cacat', 'Salah kirim', 'Kelebihan kirim', 'Ditarik produsen', 'Lainnya'];
    function batchSup(sid) {
      var out = [];
      Katalog.semua().forEach(function (p) { Katalog.batch(p.id).forEach(function (b) { if (b.sisa > 0 && (!sid || b.sup === sid) && (!opsi.faktur_id || b.faktur === opsi.faktur_id)) out.push({ p: p, b: b, lv: Barang.levelED(b.ed) }); }); });
      return out.sort(function (a, b) { return (a.b.ed || '9999') < (b.b.ed || '9999') ? -1 : 1; });
    }
    if (opsi.batch_id) Katalog.semua().some(function (p) { var b = Katalog.batch(p.id).filter(function (x) { return x.id === opsi.batch_id; })[0]; if (b) { opsi.supplier_id = opsi.supplier_id || b.sup; return true; } return false; });
    Modal.buka({
      judul: 'Retur pembelian ke PBF', laci: true, lebar: true,
      isi: '<div class="baris-2"><div class="medan"><label>Supplier (PBF)</label><select class="input" id="rbSup"><option value="">— Pilih supplier —</option>' + sup.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.nama) + '</option>'; }).join('') + '</select></div>' +
        '<div class="medan"><label>Alasan</label><select class="input" id="rbAlasan">' + ALASAN.map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="medan"><label>Keterangan (wajib bila "Lainnya")</label><input class="input" id="rbCat" maxlength="200" placeholder="mis. No. surat retur dari PBF"></div>' +
        '<div class="input-ikon" style="margin:6px 0 10px">' + ik('search', 's') + '<input class="input" id="rbCari" placeholder="Cari produk atau nomor batch…"></div>' +
        '<div id="rbDaftar" class="daftar retur-daftar"></div><pre class="galat-blok" id="rbGalat" hidden></pre>' +
        '<p class="mini redup" style="margin-top:8px">Stok batch langsung berkurang. Nilai retur = jumlah × HPP batch dan otomatis memotong sisa tagihan faktur asal.</p>',
      kaki: '<span class="retur-total" id="rbTotal"></span><button class="btn" data-tutup>Batal</button><button class="btn utama" id="rbOk" disabled>' + ik('truck', 's') + 'Simpan retur</button>',
      saatBuka: function (lp, m) {
        var selS = lp.querySelector('#rbSup'), cari = lp.querySelector('#rbCari'), wadah = lp.querySelector('#rbDaftar');
        if (opsi.supplier_id) selS.value = opsi.supplier_id;
        if (opsi.alasan) lp.querySelector('#rbAlasan').value = opsi.alasan;
        function total() {
          var t = 0, n = 0; Object.keys(pilih).forEach(function (k) { var x = pilih[k]; if (x.q > 0) { n++; t += x.q * x.isi * (x.b.hpp || 0); } });
          lp.querySelector('#rbTotal').innerHTML = n ? '<small>' + n + ' batch</small><b>' + Fmt.rp(t) + '</b>' : '';
          lp.querySelector('#rbOk').disabled = !n;
        }
        function gambar() {
          var qx = cari.value.trim().toLowerCase(), daftar = selS.value ? batchSup(selS.value) : [];
          if (qx) daftar = daftar.filter(function (x) { return x.p.nama.toLowerCase().indexOf(qx) > -1 || String(x.b.no).toLowerCase().indexOf(qx) > -1; });
          if (!selS.value) { wadah.innerHTML = '<div class="kosong">' + ik('truck') + 'Pilih supplier untuk melihat batch yang bisa diretur.</div>'; return; }
          if (!daftar.length) { wadah.innerHTML = '<div class="kosong">' + ik('package') + 'Tidak ada batch bersisa dari supplier ini.</div>'; return; }
          wadah.innerHTML = daftar.slice(0, 80).map(function (x) {
            var sat = Barang.satuanTurun(x.p), cur = pilih[x.b.id] || { q: 0, sat: (sat[sat.length > 1 ? 1 : 0] || sat[0])[0] };
            return '<div class="retur-baris' + (cur.q ? ' pilih' : '') + '" data-b="' + esc(x.b.id) + '"><div class="rb-info"><b class="kecil">' + esc(x.p.nama) + '</b><small class="redup">' + esc(x.b.no) + ' · sisa ' + esc(Barang.rincian(x.p, x.b.sisa)) + '</small>' + Barang.chipED(x.b) + '</div>' +
              '<div class="stepper"><button type="button" data-k="-">' + ik('minus', 's') + '</button><input type="number" min="0" value="' + cur.q + '" inputmode="numeric" data-q><button type="button" data-k="+">' + ik('plus', 's') + '</button></div>' +
              '<select class="input" data-sat style="width:auto">' + sat.map(function (s) { return '<option value="' + esc(s[0]) + '" data-isi="' + s[1] + '"' + (s[0] === cur.sat ? ' selected' : '') + '>' + esc(s[0]) + '</option>'; }).join('') + '</select></div>';
          }).join('');
        }
        function set(r, dq) {
          var bid = r.dataset.b, x = null; batchSup(selS.value).some(function (y) { if (y.b.id === bid) { x = y; return true; } return false; }); if (!x) return;
          var sel = r.querySelector('[data-sat]'), isi = +sel.selectedOptions[0].dataset.isi || 1, maks = Math.floor(x.b.sisa / isi);
          var cur = pilih[bid] = pilih[bid] || { q: 0, b: x.b, p: x.p }; cur.sat = sel.value; cur.isi = isi; cur.b = x.b;
          cur.q = Math.max(0, Math.min(maks, dq == null ? Math.floor(+r.querySelector('[data-q]').value || 0) : cur.q + dq));
          r.querySelector('[data-q]').value = cur.q; r.classList.toggle('pilih', cur.q > 0); total();
        }
        wadah.addEventListener('click', function (e) { var k = e.target.closest('[data-k]'); if (k) set(k.closest('.retur-baris'), k.dataset.k === '+' ? 1 : -1); });
        wadah.addEventListener('change', function (e) { var r = e.target.closest('.retur-baris'); if (r) set(r, null); });
        selS.onchange = function () { pilih = {}; gambar(); total(); };
        cari.addEventListener('input', debounce(gambar, 80));
        gambar();
        if (opsi.batch_id) { var r0 = wadah.querySelector('[data-b="' + opsi.batch_id + '"]'); if (r0) { r0.scrollIntoView({ block: 'nearest' }); set(r0, 1); } }
        lp.querySelector('#rbOk').onclick = function () {
          if (!online('retur.beli')) return;
          var btn = this, g = lp.querySelector('#rbGalat');
          var baris = Object.keys(pilih).filter(function (k) { return pilih[k].q > 0; }).map(function (k) { return { batch_id: k, satuan: pilih[k].sat, qty: pilih[k].q }; });
          g.hidden = true; Form.sibuk(btn, true);
          Antrean.tulis('retur.beli', { client_id: 'rtb-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), supplier_id: selS.value, faktur_id: opsi.faktur_id || '', alasan: lp.querySelector('#rbAlasan').value, catatan: lp.querySelector('#rbCat').value, baris: baris }, { sesudah: opsi.sesudah, modal: m, label: 'Retur ke ' + ((selS.selectedOptions[0] || {}).textContent || 'PBF') })
            .then(function (res) {
              if (res.stok) Katalog.tambal(res.stok);
              m.tutup(); Toast.sukses('Retur ' + res.kode + ' tersimpan · ' + Fmt.rp(res.nilai) + (res.potongFaktur ? ' (memotong tagihan faktur)' : '') + '.');
              if (setelah) setelah(res);
            }).catch(function (er) { Form.sibuk(btn, false); g.textContent = (er.fields && er.fields.baris) || er.message; g.hidden = false; });
        };
      }
    });
  };

  /* ---------- Riwayat retur (tab Inventori › Retur) ---------- */
  R.tabRiwayat = function (ctx, w) {
    var s = HST.retur = HST.retur || { jenis: 'semua', dari: Fmt.tambahHari(Fmt.hariIni(), -29), sampai: Fmt.hariIni() };
    w.innerHTML = '<div class="alat-baris"><div class="chip-baris" style="margin:0" id="rtJenis">' + [['semua', 'Semua'], ['penjualan', 'Dari pelanggan'], ['pembelian', 'Ke PBF']].map(function (j) { return '<button class="chip-pilih' + (s.jenis === j[0] ? ' aktif' : '') + '" data-j="' + j[0] + '">' + j[1] + '</button>'; }).join('') + '</div>' +
      '<div class="rt-tgl"><input class="input" type="date" id="rtDari" value="' + s.dari + '" style="width:auto"><span class="redup">–</span><input class="input" type="date" id="rtSampai" value="' + s.sampai + '" style="width:auto"></div>' +
      '<button class="btn garis-p" id="rtBaru">' + ik('truck', 's') + 'Retur ke PBF</button></div><div id="rtIsi"><div class="kerangka" style="height:200px"></div></div>';
    function muat() {
      var isi = $('#rtIsi', w);
      if (navigator.onLine === false && !Data.ada('retur.list', { dari: s.dari, sampai: s.sampai, jenis: s.jenis })) { isi.innerHTML = '<div class="kosong">' + ik('cloud-off') + 'Riwayat retur perlu koneksi internet.</div>'; return; }
      Q('retur.list', { dari: s.dari, sampai: s.sampai, jenis: s.jenis }).then(function (d) {
        if (ctx.basi()) return;
        isi.innerHTML = '<div class="stat-mini" style="margin:4px 0 14px"><div><small>Retur dari pelanggan</small><b>' + d.ringkas.jual.n + ' · ' + Fmt.rp(d.ringkas.jual.nilai) + '</b></div><div><small>Retur ke PBF</small><b>' + d.ringkas.beli.n + ' · ' + Fmt.rp(d.ringkas.beli.nilai) + '</b></div></div>' +
          (d.retur.length ? '<div class="tabel-wadah"><table class="tabel"><thead><tr><th>Tanggal</th><th>No. retur</th><th>Jenis</th><th>Referensi / pihak</th><th>Barang</th><th class="num">Nilai</th><th>Alasan · petugas</th></tr></thead><tbody>' +
            d.retur.map(function (x) {
              return '<tr' + (x.transaksi_id ? ' data-trx="' + esc(x.transaksi_id) + '" style="cursor:pointer"' : x.faktur_id ? ' data-faktur="' + esc(x.faktur_id) + '" style="cursor:pointer"' : '') + '><td class="kecil" style="white-space:nowrap">' + esc(Fmt.tglJam(x.tanggal)) + '</td><td class="kecil" style="white-space:nowrap">' + esc(x.kode) + '</td>' +
                '<td><span class="chip ' + (x.jenis === 'penjualan' ? 'info' : 'waspada') + '" style="height:22px">' + (x.jenis === 'penjualan' ? 'Dari pelanggan' : 'Ke PBF') + '</span></td>' +
                '<td class="kecil">' + esc(x.jenis === 'penjualan' ? x.referensi : x.pihak) + (x.jenis === 'pembelian' && x.referensi !== x.kode ? '<div class="mini redup">' + esc(x.referensi) + '</div>' : '') + '</td>' +
                '<td class="mini">' + x.baris.map(function (b) { return esc(b[0]) + ' · ' + Fmt.angka(b[1]) + ' ' + esc(b[2]) + (b[3] === false ? ' <span class="chip bahaya" style="height:18px;font-size:.68rem">rusak</span>' : ''); }).join('<br>') + '</td>' +
                '<td class="num"><b>' + Fmt.rp(x.nilai) + '</b></td><td class="mini redup">' + esc(x.alasan) + '<br>' + esc(x.pencatat) + '</td></tr>';
            }).join('') + '</tbody></table></div>' : '<div class="kosong">' + ik('rotate-ccw') + 'Belum ada retur pada periode ini.</div>');
      }).catch(function (er) { isi.innerHTML = '<div class="kosong">' + ik('circle-alert') + esc(er.message) + '</div>'; });
    }
    muat();
    $('#rtJenis', w).addEventListener('click', function (e) { var b = e.target.closest('[data-j]'); if (!b) return; s.jenis = b.dataset.j; $$('#rtJenis [data-j]', w).forEach(function (x) { x.classList.toggle('aktif', x === b); }); muat(); });
    $('#rtDari', w).onchange = function (e) { s.dari = e.target.value; muat(); };
    $('#rtSampai', w).onchange = function (e) { s.sampai = e.target.value; muat(); };
    $('#rtBaru', w).onclick = function () { R.formBeli({}, function () { muat(); }); };
    w.addEventListener('click', function (e) {
      var t = e.target.closest('[data-trx]'); if (t) { Router.ke('#/riwayat?id=' + encodeURIComponent(t.dataset.trx)); return; }
      var f = e.target.closest('[data-faktur]'); if (f) Router.ke('#/supplier/faktur?id=' + encodeURIComponent(f.dataset.faktur));
    });
  };
})();
