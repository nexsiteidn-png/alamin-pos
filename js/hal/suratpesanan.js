/* =====================================================================
 * ALAMIN POS — Surat Pesanan (SP) ke PBF ber-QR · Tahap 6 (tab di menu Supplier, Owner)
 * Draf (diketik manual) → Ajukan → Disetujui apoteker penanggung jawab dengan PIN → Cetak PDF ber-QR
 * (tanda tangan basah + stempel) → Terima barang (stok & faktur) → status "Barang diterima".
 * PDF dibuat di perangkat (js/hal/ekspor.js · pdfDok) dengan QR dari js/vendor/qrcode.js.
 * ===================================================================== */
(function () {
  var STF = [['aktif', 'Berjalan'], ['menunggu', 'Menunggu persetujuan'], ['disetujui', 'Disetujui'], ['diterima', 'Diterima'], ['dibatalkan', 'Dibatalkan'], ['semua', 'Semua']];
  var JENIS = {
    reguler: { label: 'SP Reguler', judul: 'SURAT PESANAN', ket: 'Obat bebas, bebas terbatas, keras, alkes, suplemen. Obat golongan khusus tidak boleh di SP ini.', gol: null },
    prekursor: { label: 'SP Prekursor', judul: 'SURAT PESANAN PREKURSOR FARMASI', ket: 'Hanya obat bergolongan Prekursor (mis. pseudoefedrin). Wajib zat aktif, bentuk sediaan, kekuatan, dan isi kemasan.', gol: 'Prekursor', frasa: 'obat mengandung Prekursor Farmasi' },
    oot: { label: 'SP OOT', judul: 'SURAT PESANAN OBAT-OBAT TERTENTU', ket: 'Hanya Obat-Obat Tertentu (mis. tramadol, triheksifenidil). Wajib zat aktif, bentuk sediaan, kekuatan, dan isi kemasan.', gol: 'OOT', frasa: 'Obat-Obat Tertentu' }
  };
  var BENTUK = { tablet: 'Tablet', kaplet: 'Kaplet', kapsul: 'Kapsul', botol: 'Sirup', tube: 'Krim/Salep', sachet: 'Serbuk', ampul: 'Injeksi', vial: 'Injeksi' };
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  function st() { return HST.sp = HST.sp || { status: 'aktif', jenis: '', q: '' }; }
  function tglPanjang(t) { t = String(t || '').slice(0, 10); return t ? +t.slice(8, 10) + ' ' + BULAN[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4) : '-'; }
  function chipStatus(s) {
    var k = { draf: ['', 'pencil'], menunggu: ['waspada', 'clock'], disetujui: ['sukses', 'badge-check'], diterima: ['info', 'package-plus'], dibatalkan: ['bahaya', 'ban'] }[s.status] || ['', 'file-text'];
    return '<span class="chip ' + k[0] + '">' + ik(k[1], 's') + esc(s.statusLabel || s.status) + '</span>';
  }
  function chipJenis(j) { return '<span class="chip ' + (j === 'reguler' ? '' : 'p') + '">' + esc((JENIS[j] || {}).label || j) + '</span>'; }
  function tebakKekuatan(n) { var m = String(n || '').match(/(\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|g|ml|mL|IU|iu|%)(?:\s*\/\s*\d*\s*(?:ml|mL|g))?)/); return m ? m[1].replace(/\s+/g, ' ') : ''; }
  function isiKemasan(p, satuan) {          // "Box @ 10 Strip × 10 Tablet"
    var sat = Barang.satuanTurun(p), i = sat.findIndex(function (s) { return s[0] === satuan; }); if (i < 0) return satuan || '';
    var bag = [], cur = sat[i][1];
    for (var j = i + 1; j < sat.length; j++) { if (sat[j][1] < cur && cur % sat[j][1] === 0) { bag.push(Fmt.angka(cur / sat[j][1]) + ' ' + sat[j][0]); cur = sat[j][1]; } }
    return sat[i][0] + (bag.length ? ' @ ' + bag.join(' × ') : '');
  }
  function urlCek(kode) { return location.origin + location.pathname.replace(/index\.html$/, '') + '#/cek/' + kode; }
  function tanpa(awal, v) { return String(v || '').replace(new RegExp('^' + awal + ':?\\s*', 'i'), ''); }   // "SIPA: 123" → "123"
  function kodeRapi(k) { return String(k || '').replace(/(.{4})(?=.)/g, '$1-'); }
  function sesudah(id) {                   // semua data yang dibutuhkan halaman setelah menulis ikut kembali di respons yang sama (1 panggilan)
    var s = st(), sup = HST.supplier || { f: 'belum' };
    return [['sp.list', { status: s.status }], ['sp.opsi', {}], ['faktur.list', { status: sup.f }], ['supplier.list', {}], ['auth.boot', {}]].concat(id ? [['sp.detail', { id: id }]] : []);
  }
  function segarBadge() {                 // lencana "SP menunggu" di menu & lonceng ikut diperbarui (data dari _sesudah, 0 panggilan tambahan)
    var e = Data.c[Data.kunci('auth.boot', {})];
    if (e && !e.tulis && e.d && e.d.me) { Sesi.terapkanBoot(e.d); Shell.gambarMenu(); }
  }

  var SP = window.SuratPesanan = {
    /* ---------- Tab daftar (dipanggil supplier.js) ---------- */
    tab: function (ctx, w, L, O) {
      var s = st(), pj = L.pj, h = L.hitung || {};
      var banner = !pj ? '<div class="peringatan waspada" style="margin-bottom:12px">' + ik('triangle-alert', 's') + '<div><b>Apoteker penanggung jawab belum ditentukan.</b><small>SP hanya bisa disetujui oleh apoteker PJ dengan PIN. <a href="#/pengaturan/sp" style="text-decoration:underline">Atur di Pengaturan › Surat Pesanan</a>.</small></div></div>' :
        (L.sayaPJ && h.menunggu ? '<div class="peringatan info" style="margin-bottom:12px">' + ik('file-signature', 's') + '<div><b>' + h.menunggu + ' Surat Pesanan menunggu persetujuan Anda.</b><small>Buka SP, periksa isinya, lalu tekan Setujui dan masukkan PIN persetujuan.</small></div></div>' : '');
      w.innerHTML = banner + '<div class="alat-baris"><div class="chip-baris" style="margin:0" id="spF">' + STF.map(function (f) {
        var n = f[0] === 'aktif' ? (h.draf || 0) + (h.menunggu || 0) + (h.disetujui || 0) : f[0] === 'semua' ? '' : h[f[0]] || 0;
        return '<button class="chip-pilih' + (s.status === f[0] ? ' aktif' : '') + '" data-f="' + f[0] + '">' + f[1] + (n !== '' && n ? ' <span class="redup">' + n + '</span>' : '') + '</button>';
      }).join('') + '</div>' +
        '<select class="input" id="spJenis" style="width:auto;margin-left:auto"><option value="">Semua jenis</option>' + Object.keys(JENIS).map(function (k) { return '<option value="' + k + '"' + (s.jenis === k ? ' selected' : '') + '>' + JENIS[k].label + '</option>'; }).join('') + '</select>' +
        '<button class="btn utama" id="spBaru">' + ik('file-plus', 's') + 'Surat Pesanan</button></div><div id="spTabel"></div>';
      function gambar() {
        var rows = L.sp.filter(function (r) { return !s.jenis || r.jenis === s.jenis; }), t = $('#spTabel', w);
        if (!rows.length) { t.innerHTML = '<div class="kosong">' + ik('file-signature') + (s.status === 'aktif' ? 'Belum ada Surat Pesanan yang berjalan. Tekan <b>+ Surat Pesanan</b> untuk membuat.' : 'Tidak ada SP pada filter ini.') + '</div>'; return; }
        t.innerHTML = Rupa.html(function () { return '<div class="tabel-wadah sembunyi-hp-blok"><table class="tabel"><thead><tr><th>Nomor</th><th>Jenis</th><th>PBF tujuan</th><th class="num">Obat</th><th>Dibuat</th><th>Status</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr data-sp="' + esc(r.id) + '" style="cursor:pointer"><td class="kecil tebal">' + (r.nomor ? esc(r.nomor) : '<span class="redup">Belum bernomor</span>') + (r.tanggal ? '<div class="mini redup">' + Fmt.tgl(r.tanggal) + '</div>' : '') + '</td>' +
              '<td>' + chipJenis(r.jenis) + '</td><td class="kecil">' + esc(r.supplier) + '</td><td class="num kecil">' + r.item + '</td><td class="mini">' + Fmt.tgl(String(r.dibuat).slice(0, 10)) + '<br><span class="redup">' + esc(r.dibuat_oleh) + '</span></td><td>' + chipStatus(r) + '</td></tr>';
          }).join('') + '</tbody></table></div>'; }, function () { return '<div class="kartu-hp">' + rows.map(function (r) {
            return '<div class="kp-hp" data-sp="' + esc(r.id) + '"><div style="display:flex;justify-content:space-between;gap:8px"><div style="min-width:0"><b class="kecil">' + (r.nomor ? esc(r.nomor) : 'Draf · belum bernomor') + '</b>' +
              '<div class="mini redup">' + esc(r.supplier) + '</div><div class="mini">' + r.item + ' obat · ' + Fmt.tgl(String(r.tanggal || r.dibuat).slice(0, 10)) + '</div></div>' +
              '<div style="text-align:right;display:flex;flex-direction:column;gap:4px;align-items:flex-end">' + chipJenis(r.jenis) + chipStatus(r) + '</div></div></div>';
          }).join('') + '</div>'; });
      }
      gambar();
      $('#spF', w).onclick = function (e) { var b = e.target.closest('[data-f]'); if (!b) return; s.status = b.dataset.f; Router.tampilkan({ diam: true }); };
      $('#spJenis', w).onchange = function () { s.jenis = this.value; gambar(); };
      $('#spBaru', w).onclick = function () { SP.form(null, O); };
      w.addEventListener('click', function (e) { var r = e.target.closest('[data-sp]'); if (r) SP.buka(r.dataset.sp, O); });
      if (ctx.q.sp) ctx.nanti(function () { SP.buka(ctx.q.sp, O); history.replaceState(null, '', '#/supplier/sp'); });
    },

    /* ---------- Detail ---------- */
    buka: function (id, O) {
      var m0 = Modal.buka({ judul: 'Surat Pesanan', laci: true, lebar: true, isi: '<div class="kerangka" style="height:300px"></div>' });
      Promise.all([Q('sp.detail', { id: id }, { ttl: 0 }), O ? Promise.resolve(O) : Q('sp.opsi', {})]).then(function (h) {
        m0.tutup(); SP.detail(h[0], h[1]);
      }).catch(function (er) { m0.tutup(); Toast.galat(er.message); });
    },
    detail: function (d, O) {
      var J = JENIS[d.jenis] || JENIS.reguler, khusus = d.jenis !== 'reguler', B = Sesi.me.peran === 'owner' ? d.boleh : Object.assign({}, d.boleh, { hapus: false, batal: false, setujui: false });   // v1.7.0: kasir berizin hanya menyusun & mengajukan
      var judul = d.nomor ? 'SP ' + d.nomor : J.label + (d.status === 'draf' ? ' · draf' : ' · belum bernomor');
      var waktu = [['Dibuat', d.dibuat, d.dibuat_oleh], ['Diajukan', d.diajukan, ''], ['Disetujui', d.disetujui, d.disetujui_nama], ['Barang diterima', d.diterima, ''], ['Dibatalkan', d.batal && d.batal.waktu, d.batal && d.batal.oleh]]
        .filter(function (x) { return x[1]; });
      var isi = '<div class="rw-kepala"><div class="chip-sel">' + chipJenis(d.jenis) + chipStatus(d) + '</div>' +
        '<div class="rw-meta"><div><small>PBF tujuan</small><b>' + esc(d.supplierData.nama) + '</b><span class="mini redup">' + esc(d.supplierData.alamat || '') + '</span></div>' +
        '<div><small>Nomor</small><b>' + (d.nomor ? esc(d.nomor) : '<span class="redup">Diberikan saat disetujui</span>') + '</b></div>' +
        '<div><small>Tanggal SP</small><b>' + (d.tanggal ? esc((d.kota ? d.kota + ', ' : '') + tglPanjang(d.tanggal)) : '-') + '</b></div>' +
        '<div><small>Apoteker penanggung jawab</small><b>' + esc(d.apoteker ? d.apoteker.nama : (d.pj ? d.pj.nama : 'Belum ditentukan')) + '</b>' + (d.apoteker ? '<span class="mini redup">' + esc(d.apoteker.sipa || '') + '</span>' : '') + '</div></div></div>' +
        (d.batal ? '<div class="peringatan bahaya" style="margin-bottom:12px">' + ik('ban', 's') + '<div><b>Dibatalkan</b><small>' + esc(d.batal.alasan) + ' · ' + esc(d.batal.oleh) + ', ' + esc(d.batal.waktu) + '</small></div></div>' : '') +
        '<div class="tabel-wadah"><table class="tabel tabel-rinci"><thead><tr><th style="width:28px">No</th><th>Nama obat</th><th>Kemasan</th><th class="num">Jumlah</th></tr></thead><tbody>' +
        d.baris.map(function (b, i) {
          return '<tr><td class="mini redup">' + (i + 1) + '</td><td class="kecil"><b>' + esc(b.nama) + '</b>' + (b.golongan ? ' <span class="chip" style="height:20px;font-size:.7rem">' + esc(b.golongan) + '</span>' : '') + (khusus || b.zat ? '<div class="mini">' + esc([b.zat, b.bentuk, b.kekuatan].filter(Boolean).join(' · ')) + '</div>' : '') + (b.ket ? '<div class="mini redup">' + esc(b.ket) + '</div>' : '') + '</td>' +
            '<td class="mini">' + esc(b.isi || b.satuan) + '</td><td class="num kecil"><b>' + Fmt.angka(b.jumlah) + ' ' + esc(b.satuan) + '</b>' + (b.jumlah_huruf ? '<div class="mini redup">' + esc(b.jumlah_huruf) + '</div>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (d.catatan ? '<p class="mini redup" style="margin-top:8px">Catatan internal (tidak dicetak): ' + esc(d.catatan) + '</p>' : '') +
        (d.kode ? '<div class="sp-verif"><div class="sp-verif-ikon">' + ik('qr-code') + '</div><div class="tengah"><b class="kecil">Kode verifikasi ' + esc(kodeRapi(d.kode)) + '</b>' +
          '<small>QR di SP membuka halaman cek keaslian berisi isi SP lengkap & status terkini.</small><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
          '<button class="btn kecil" id="spSalinUrl">' + ik('copy', 's') + 'Salin tautan cek</button><a class="btn kecil hantu" href="' + esc(urlCek(d.kode)) + '" target="_blank" rel="noopener">' + ik('external-link', 's') + 'Buka halaman cek</a></div></div></div>' : '') +
        '<div class="rw-blok"><h4>' + ik('history', 's') + ' Riwayat</h4>' + waktu.map(function (x) { return '<div class="mini" style="margin-bottom:3px"><b>' + x[0] + '</b> · ' + esc(x[1]) + (x[2] ? ' · ' + esc(x[2]) : '') + '</div>'; }).join('') + '</div>' +
        (d.status === 'menunggu' && !B.setujui ? '<p class="mini redup">Menunggu persetujuan ' + esc(d.pj ? d.pj.nama : 'apoteker penanggung jawab') + '.</p>' : '');
      var kaki = (B.hapus ? '<button class="btn hantu" id="spHapus" title="Hapus draf">' + ik('trash-2', 's') + '</button>' : '') +
        (B.batal ? '<button class="btn hantu" id="spBatal">' + ik('ban', 's') + '<span class="sembunyi-hp">Batalkan</span></button>' : '') +
        '<button class="btn hantu" id="spSalin" title="Salin menjadi draf baru">' + ik('copy', 's') + '<span class="sembunyi-hp">Salin</span></button>' +
        '<span style="flex:1"></span>' +
        (B.ubah ? '<button class="btn" id="spUbah">' + ik('pencil', 's') + 'Ubah</button>' : '') +
        (B.ajukan && !B.setujui ? '<button class="btn utama" id="spAjukan">' + ik('send', 's') + 'Ajukan</button>' : '') +
        (B.setujui ? '<button class="btn utama" id="spSetujui">' + ik('file-signature', 's') + 'Setujui</button>' : '') +
        (B.terima ? '<button class="btn" id="spTerima">' + ik('package-plus', 's') + '<span class="sembunyi-hp">Terima barang</span></button>' : '') +
        (B.cetak || d.status === 'dibatalkan' && d.nomor ? '<button class="btn utama" id="spCetak">' + ik('printer', 's') + 'Cetak PDF</button>' : '');
      Modal.buka({
        judul: judul, laci: true, lebar: true, kelas: 'modal-riwayat', isi: isi, kaki: kaki,
        saatBuka: function (lp, m) {
          function on(id, fn) { var b = lp.querySelector('#' + id); if (b) b.onclick = fn; }
          on('spUbah', function () { m.tutup(); SP.form(d, O); });
          on('spSalin', function () { var b = this; Form.sibuk(b, true, ''); T('sp.salin', { id: d.id }, { sesudah: sesudah() }).then(function (r) { m.tutup(); segarBadge(); Toast.sukses('Draf baru dibuat dari ' + (d.nomor || 'SP ini') + '.'); Router.muatUlang(); SP.buka(r.id, O); }).catch(function (er) { Form.sibuk(b, false); Toast.galat(er.message); }); });
          on('spHapus', function () { Modal.konfirmasi({ judul: 'Hapus draf SP?', pesan: 'Draf ini dihapus permanen.', ya: 'Hapus', bahaya: true }).then(function (ya) { if (ya) T('sp.hapus', { id: d.id }, { sesudah: sesudah() }).then(function () { m.tutup(); segarBadge(); Toast.sukses('Draf dihapus.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); }); }); });
          on('spAjukan', function () { var b = this; Form.sibuk(b, true, 'Mengajukan…'); T('sp.ajukan', { id: d.id }, { sesudah: sesudah(d.id) }).then(function () { m.tutup(); segarBadge(); Toast.sukses('SP diajukan ke ' + (d.pj ? d.pj.nama : 'apoteker penanggung jawab') + '.'); Router.muatUlang(); }).catch(function (er) { Form.sibuk(b, false); Toast.galat(er.message); }); });
          on('spSetujui', function () { m.tutup(); SP.setujui(d, O); });
          on('spBatal', function () { m.tutup(); SP.batal(d, O); });
          on('spTerima', function () { m.tutup(); SP.terima(d); });
          on('spCetak', function (e) { SP.menuCetak(this, d); });
          on('spSalinUrl', function () { var u = urlCek(d.kode); Promise.resolve().then(function () { return navigator.clipboard.writeText(u); }).then(function () { Toast.sukses('Tautan cek keaslian disalin.'); }).catch(function () { Toast.info(u); }); });
        }
      });
    },

    /* ---------- Formulir (buat / ubah draf) ---------- */
    form: function (d, O) {
      if (!Antrean.boleh('sp.simpan')) return;
      if (!O) { Q('sp.opsi', {}).then(function (o) { SP.form(d, o); }).catch(function (er) { Toast.galat(er.message); }); return; }
      var jenis = d ? d.jenis : (st().jenis || 'reguler'), baris = [], sayaPJ = O.sayaPJ;
      Modal.buka({
        judul: d ? 'Ubah ' + (JENIS[d.jenis] || {}).label : 'Surat Pesanan baru', laci: true, lebar: true,
        isi: '<form id="fSP" autocomplete="off"><div class="medan"><label>Jenis Surat Pesanan</label><div class="seg-jenis" id="spSeg">' + Object.keys(JENIS).map(function (k) {
          return '<button type="button" data-j="' + k + '"' + (k === jenis ? ' class="aktif"' : '') + '>' + JENIS[k].label + '</button>'; }).join('') + '</div><div class="mini redup" id="spKet" style="margin-top:6px"></div></div>' +
          '<div class="medan"><label>PBF tujuan</label><select class="input" name="supplier_id"><option value="">— Pilih PBF —</option>' + O.supplier.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.nama) + '</option>'; }).join('') + '</select><div class="mini redup" id="spAlamat"></div></div>' +
          '<div class="medan" style="margin-bottom:6px"><label>Obat yang dipesan <span class="redup">(maks. ' + O.maks + ')</span></label></div><div id="spBaris"></div>' +
          '<button type="button" class="btn kecil" id="spTambah">' + ik('plus', 's') + 'Tambah obat</button>' +
          '<div class="medan" style="margin-top:14px"><label>Catatan internal <span class="redup">(tidak dicetak)</span></label><input class="input" name="catatan" maxlength="300" placeholder="mis. untuk stok bulan depan"></div>' +
          '<pre class="galat-blok" id="spGalat" hidden></pre></form>',
        kaki: '<button class="btn" data-tutup>Batal</button><button class="btn" id="spDraf">' + ik('save', 's') + 'Simpan draf</button>' +
          (sayaPJ ? '<button class="btn utama" id="spSimpanSetujui">' + ik('file-signature', 's') + 'Simpan & setujui</button>' : '<button class="btn utama" id="spSimpanAjukan">' + ik('send', 's') + 'Simpan & ajukan</button>'),
        saatBuka: function (lp, m) {
          var f = lp.querySelector('#fSP'), wadah = lp.querySelector('#spBaris'), sel = f.supplier_id;
          function khusus() { return jenis !== 'reguler'; }
          function ketJenis() {
            $$('#spSeg button', lp).forEach(function (b) { b.classList.toggle('aktif', b.dataset.j === jenis); });
            lp.querySelector('#spKet').textContent = JENIS[jenis].ket;
            baris.forEach(function (b) { if (!b.hapus) segarBaris(b); });
          }
          function segarBaris(b) {
            b.el.classList.toggle('khusus', khusus());
            var gol = b.p ? b.p.gol || '' : '', J = JENIS[jenis], salah = b.p && (J.gol ? gol !== J.gol : ['Psikotropika', 'Narkotika', 'Prekursor', 'OOT'].indexOf(gol) > -1);
            b.el.querySelector('[data-gol]').innerHTML = b.p ? '<span class="chip ' + (salah ? 'bahaya' : '') + '" style="height:20px;font-size:.7rem">' + esc(gol || 'tanpa golongan') + '</span>' + (salah ? ' <span class="mini" style="color:var(--bahaya)">' + (J.gol ? 'bukan ' + J.gol : 'golongan khusus — pakai SP ' + (gol === 'OOT' ? 'OOT' : gol === 'Prekursor' ? 'Prekursor' : 'khusus')) + '</span>' : '') : (khusus() ? '<span class="mini" style="color:var(--waspada)">Pilih dari daftar produk</span>' : '<span class="mini redup">Boleh diketik bebas bila belum ada di daftar</span>');
          }
          function tambah(x) {
            if (baris.filter(function (b) { return !b.hapus; }).length >= O.maks) { Toast.info('Maksimal ' + O.maks + ' obat per SP.'); return; }
            wadah.insertAdjacentHTML('beforeend', '<div class="sp-baris"><div class="sp-b1"><div class="input-ikon">' + ik('search', 's') + '<input class="input" data-cari placeholder="Cari / ketik nama obat…" maxlength="100"></div>' +
              '<select class="input" data-f="satuan" style="width:auto;min-width:90px"></select><input class="input angka" data-f="jumlah" type="number" min="1" max="99999" placeholder="Jumlah" style="width:96px">' +
              '<button type="button" class="btn kecil ikon hantu" data-hapus title="Hapus">' + ik('trash-2', 's') + '</button></div>' +
              '<div class="sp-b2"><span data-gol></span></div>' +
              '<div class="sp-b3"><label class="sp-f"><small>Zat aktif</small><input class="input" data-f="zat" placeholder="mis. Pseudoefedrin HCl" maxlength="100"></label>' +
              '<label class="sp-f"><small>Bentuk sediaan</small><input class="input" data-f="bentuk" placeholder="mis. Tablet" maxlength="40"></label>' +
              '<label class="sp-f"><small>Kekuatan</small><input class="input" data-f="kekuatan" placeholder="mis. 30 mg" maxlength="40"></label>' +
              '<label class="sp-f sp-isi"><small>Isi kemasan</small><input class="input" data-f="isi" placeholder="mis. Box @ 10 strip × 10 tablet" maxlength="60"></label>' +
              '<label class="sp-f"><small>Keterangan <span class="redup">(opsional)</span></small><input class="input" data-f="ket" maxlength="80"></label></div></div>');
            var b = { el: wadah.lastElementChild, p: null }; baris.push(b);
            var cari = b.el.querySelector('[data-cari]'), selS = b.el.querySelector('[data-f=satuan]');
            function pasang(p, sat) {
              b.p = p; Tarik.tutup(); cari.value = p.nama;
              var sl = Barang.satuanTurun(p); selS.innerHTML = sl.map(function (s) { return '<option>' + esc(s[0]) + '</option>'; }).join('');
              selS.value = sat && sl.some(function (s) { return s[0] === sat; }) ? sat : sl[0][0];
              var v = function (k) { return b.el.querySelector('[data-f=' + k + ']'); };
              if (!v('zat').value) v('zat').value = p.zat || '';
              if (!v('bentuk').value) v('bentuk').value = BENTUK[String(p.dasar || '').toLowerCase()] || p.dasar || '';
              if (!v('kekuatan').value) v('kekuatan').value = tebakKekuatan(p.nama);
              if (!v('isi').value || v('isi').dataset.auto) { v('isi').value = isiKemasan(p, selS.value); v('isi').dataset.auto = '1'; }
              segarBaris(b); if (!v('jumlah').value) v('jumlah').focus();
            }
            selS.onchange = function () { var i = b.el.querySelector('[data-f=isi]'); if (b.p && (!i.value || i.dataset.auto)) { i.value = isiKemasan(b.p, selS.value); i.dataset.auto = '1'; } };
            b.el.querySelector('[data-f=isi]').addEventListener('input', function () { delete this.dataset.auto; });
            Barang.pilihProduk(cari, function (p) { pasang(p); });
            cari.addEventListener('input', function () { if (b.p && cari.value !== b.p.nama) { b.p = null; selS.innerHTML = '<option>Box</option><option>Strip</option><option>Botol</option><option>Tube</option><option>Pcs</option>'; segarBaris(b); } });
            b.el.querySelector('[data-hapus]').onclick = function () { b.el.remove(); b.hapus = true; };
            if (x) {
              var pr = x.produk_id ? Katalog.produk(x.produk_id) : null;
              ['zat', 'bentuk', 'kekuatan', 'isi', 'ket', 'jumlah'].forEach(function (k) { b.el.querySelector('[data-f=' + k + ']').value = x[k] == null ? '' : x[k]; });
              if (pr) pasang(pr, x.satuan); else { cari.value = x.nama || ''; selS.innerHTML = '<option>' + esc(x.satuan || 'Box') + '</option><option>Box</option><option>Strip</option><option>Botol</option><option>Tube</option><option>Pcs</option>'; segarBaris(b); }
            } else { selS.innerHTML = '<option>Box</option><option>Strip</option><option>Botol</option><option>Tube</option><option>Pcs</option>'; segarBaris(b); cari.focus(); }
          }
          lp.querySelector('#spSeg').onclick = function (e) { var b = e.target.closest('[data-j]'); if (!b) return; jenis = b.dataset.j; ketJenis(); };
          sel.onchange = function () { var s = O.supplier.filter(function (x) { return x.id === sel.value; })[0]; lp.querySelector('#spAlamat').textContent = s ? [s.alamat, s.hp].filter(Boolean).join(' · ') : ''; };
          lp.querySelector('#spTambah').onclick = function () { tambah(); };
          if (d) { sel.value = d.supplier_id; f.catatan.value = d.catatan || ''; d.baris.forEach(tambah); } else tambah();
          sel.onchange(); ketJenis();
          function kumpul() {
            return { id: d ? d.id : undefined, jenis: jenis, supplier_id: sel.value, catatan: f.catatan.value,
              baris: baris.filter(function (b) { return !b.hapus && (b.p || b.el.querySelector('[data-cari]').value.trim()); }).map(function (b) {
                var v = function (k) { return b.el.querySelector('[data-f=' + k + ']').value.trim(); };
                return { produk_id: b.p ? b.p.id : '', nama: b.p ? b.p.nama : b.el.querySelector('[data-cari]').value.trim(), satuan: v('satuan'), jumlah: +v('jumlah') || 0,
                  zat: v('zat'), bentuk: v('bentuk'), kekuatan: v('kekuatan'), isi: v('isi'), ket: v('ket') };
              }) };
          }
          function simpan(btn, lanjut) {
            var g = lp.querySelector('#spGalat'); g.hidden = true;
            Form.sibuk(btn, true, 'Menyimpan…');
            var isi = kumpul(); if (lanjut === 'ajukan') isi.ajukan = true;
            if (lanjut === 'setujui' && !Antrean.boleh()) { Form.sibuk(btn, false); return; }
            Antrean.tulis('sp.simpan', isi, { sesudah: sesudah(), modal: m, label: 'Surat Pesanan ' + (isi.id ? '(ubah)' : 'baru') }).then(function (r) {
              m.tutup(); segarBadge(); Router.muatUlang();
              if (lanjut === 'setujui') { Toast.sukses('Draf tersimpan. Masukkan PIN untuk menyetujui.'); SP.setujui(r.sp, O); }
              else { Toast.sukses(lanjut === 'ajukan' ? 'SP diajukan untuk disetujui ' + (O.pj ? O.pj.nama : 'apoteker') + '.' : 'Draf SP tersimpan.'); }
            }).catch(function (er) {
              Form.sibuk(btn, false);
              var pesan = er.fields ? Object.keys(er.fields).map(function (k) { return er.fields[k]; }).join('\n') : er.message;
              g.textContent = pesan; g.hidden = false; g.scrollIntoView({ block: 'center' });
            });
          }
          lp.querySelector('#spDraf').onclick = function () { simpan(this, ''); };
          var bA = lp.querySelector('#spSimpanAjukan'); if (bA) bA.onclick = function () { simpan(this, 'ajukan'); };
          var bS = lp.querySelector('#spSimpanSetujui'); if (bS) bS.onclick = function () { simpan(this, 'setujui'); };
        }
      });
    },

    /* ---------- Persetujuan dengan PIN ---------- */
    setujui: function (d, O) {
      if (O && O.sayaPJ && !O.pinAda) { SP.aturPin(O, function () { O.pinAda = true; SP.setujui(d, O); }); return; }
      var demo = API.demo && API.demo();
      Modal.buka({
        judul: 'Setujui Surat Pesanan',
        isi: '<p class="kecil">Dengan memasukkan PIN, Anda sebagai <b>apoteker penanggung jawab</b> menyetujui <b>' + esc((JENIS[d.jenis] || {}).label) + '</b> ke <b>' + esc(d.supplierData ? d.supplierData.nama : d.supplier) + '</b> (' + d.baris.length + ' obat). ' +
          'Nomor, tanggal, dan kode QR diberikan sekarang dan isi SP tidak bisa diubah lagi.</p>' +
          '<div class="medan" style="margin-top:14px"><label>PIN persetujuan (6 angka)</label><input class="input pin-besar" id="spPin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" autofocus></div>' +
          (demo ? '<div class="mini redup">' + ik('info', 's') + ' Mode demo: PIN persetujuan <b>123456</b>.</div>' : '') +
          '<pre class="galat-blok" id="spPinGalat" hidden></pre>',
        kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="spOk" disabled>' + ik('file-signature', 's') + 'Setujui</button>',
        saatBuka: function (lp, m) {
          var inp = lp.querySelector('#spPin'), ok = lp.querySelector('#spOk'), g = lp.querySelector('#spPinGalat');
          inp.oninput = function () { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); ok.disabled = inp.value.length !== 6; };
          inp.onkeydown = function (e) { if (e.key === 'Enter' && !ok.disabled) ok.click(); };
          ok.onclick = function () {
            Form.sibuk(ok, true, 'Menyetujui…'); g.hidden = true;
            T('sp.setujui', { id: d.id, pin: inp.value }, { sesudah: sesudah(d.id) }).then(function (r) {
              m.tutup(); segarBadge(); Router.muatUlang();
              Toast.sukses('SP disetujui · ' + r.nomor);
              SP.detail(r.sp, O);
            }).catch(function (er) { Form.sibuk(ok, false); inp.value = ''; ok.disabled = true; g.textContent = er.message; g.hidden = false; inp.focus(); });
          };
        }
      });
    },
    aturPin: function (O, lanjut) {
      Modal.buka({
        judul: O.pinAda ? 'Ganti PIN persetujuan' : 'Buat PIN persetujuan SP',
        isi: '<p class="kecil">PIN 6 angka ini khusus untuk menyetujui Surat Pesanan, terpisah dari login. Disimpan terenkripsi (hash) di server, tidak ada yang bisa melihatnya.</p>' +
          (O.pinAda ? '<div class="medan"><label>PIN lama</label><input class="input pin-besar" data-pin="lama" type="password" inputmode="numeric" maxlength="6"></div>' : '') +
          '<div class="medan"><label>PIN baru</label><input class="input pin-besar" data-pin="baru" type="password" inputmode="numeric" maxlength="6" autofocus></div>' +
          '<div class="medan"><label>Ulangi PIN baru</label><input class="input pin-besar" data-pin="ulang" type="password" inputmode="numeric" maxlength="6"></div><pre class="galat-blok" id="pinGalat" hidden></pre>',
        kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="pinOk">' + ik('lock', 's') + 'Simpan PIN</button>',
        saatBuka: function (lp, m) {
          $$('[data-pin]', lp).forEach(function (i) { i.oninput = function () { i.value = i.value.replace(/\D/g, '').slice(0, 6); }; });
          lp.querySelector('#pinOk').onclick = function () {
            var v = function (k) { var e = lp.querySelector('[data-pin=' + k + ']'); return e ? e.value : ''; }, g = lp.querySelector('#pinGalat'), b = this;
            if (v('baru').length !== 6) { g.textContent = 'PIN harus 6 angka.'; g.hidden = false; return; }
            if (v('baru') !== v('ulang')) { g.textContent = 'Ulangan PIN tidak sama.'; g.hidden = false; return; }
            Form.sibuk(b, true, 'Menyimpan…');
            T('sp.pin.atur', { pinBaru: v('baru'), pinLama: v('lama') }).then(function () { m.tutup(); Toast.sukses('PIN persetujuan tersimpan.'); if (lanjut) lanjut(); })
              .catch(function (er) { Form.sibuk(b, false); g.textContent = er.message; g.hidden = false; });
          };
        }
      });
    },
    batal: function (d, O) {
      Modal.buka({
        judul: 'Batalkan ' + (d.nomor ? 'SP ' + d.nomor : 'SP'),
        isi: '<p class="kecil">Nomor SP tidak dipakai ulang. QR pada lembar yang sudah dicetak akan menampilkan status <b>DIBATALKAN</b>. Coret lembar fisiknya dan simpan sebagai arsip.</p>' +
          '<div class="medan" style="margin-top:12px"><label>Alasan pembatalan</label><input class="input" id="btAlasan" maxlength="200" placeholder="mis. PBF kehabisan stok" autofocus></div>',
        kaki: '<button class="btn" data-tutup>Kembali</button><button class="btn bahaya" id="btOk">' + ik('ban', 's') + 'Batalkan SP</button>',
        saatBuka: function (lp, m) {
          lp.querySelector('#btOk').onclick = function () {
            var b = this; Form.sibuk(b, true, 'Membatalkan…');
            T('sp.batal', { id: d.id, alasan: lp.querySelector('#btAlasan').value }, { sesudah: sesudah(d.id) }).then(function () { m.tutup(); segarBadge(); Toast.sukses('SP dibatalkan.'); Router.muatUlang(); })
              .catch(function (er) { Form.sibuk(b, false); Toast.galat(er.message); });
          };
        }
      });
    },
    terima: function (d) {
      Barang.formInputStok(null, { faktur: true, supplier_id: d.supplier_id, dariSP: { id: d.id, nomor: d.nomor, barang: d.baris.filter(function (b) { return b.produk_id; }) },
        setelah: function () { Router.muatUlang(); } });
    },

    /* ---------- Cetak PDF ---------- */
    menuCetak: function (btn, d) {
      var saran = d.jenis !== 'reguler' ? 3 : 1;
      var t = Tarik.buka(btn, '<button data-rk="1">' + ik('file-text', 's') + '1 lembar' + (saran === 1 ? ' <small class="redup">(disarankan)</small>' : '') + '</button>' +
        '<button data-rk="3">' + ik('layers', 's') + 'Rangkap 3 berlabel' + (saran === 3 ? ' <small class="redup">(disarankan)</small>' : '') + '</button>');
      t.addEventListener('click', function (e) { var b = e.target.closest('[data-rk]'); if (!b) return; Tarik.tutup(); SP.cetak(d, +b.dataset.rk, btn); });
    },
    cetak: function (d, rangkap, btn) {
      if (btn) Form.sibuk(btn, true, 'Membuat PDF…');
      Promise.all([Skrip.muat('js/vendor/qrcode.js'), Skrip.muat('js/hal/ekspor.js')]).then(function () {
        return SP.pdf(d, rangkap || 1);
      }).then(function (r) {
        if (btn) Form.sibuk(btn, false);
        Ekspor.unduh(r.blob, r.nama);
        Toast.sukses('PDF diunduh: ' + r.nama + '. Cetak, tanda tangani, dan beri stempel.');
      }).catch(function (er) { if (btn) Form.sibuk(btn, false); Toast.galat('Gagal membuat PDF: ' + er.message); });
    },
    pdf: function (d, rangkap) {
      var J = JENIS[d.jenis] || JENIS.reguler, khusus = d.jenis !== 'reguler', A = d.apotek || {}, AP = d.apoteker || {}, S = d.supplierData || {}, tk = (Sesi.boot && Sesi.boot.toko) || {};
      var url = urlCek(d.kode), qr = qrcode(0, 'M'); qr.addData(url); qr.make();
      var n = qr.getModuleCount(), M = []; for (var r0 = 0; r0 < n; r0++) { M.push([]); for (var c0 = 0; c0 < n; c0++) M[r0].push(qr.isDark(r0, c0)); }
      var nama = ('SP ' + String(d.nomor || d.id).replace(/[\/\\]/g, '-') + ' ' + (S.nama || '')).replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim() + '.pdf';
      return Ekspor.pdfDok(function (D) {
        var L = 46, R = D.PW - 46, CW = R - L, batal = d.status === 'dibatalkan';
        function cap() { if (batal) D.teksMiring(D.PW / 2, D.PH / 2, 'DIBATALKAN', 72, '#FECACA', 35); }   // digambar lebih dulu agar teks tetap terbaca di atasnya
        for (var lb = 1; lb <= rangkap; lb++) {
          if (lb > 1) D.halBaru();
          cap();
          var y = 44, x0 = L;
          // ---- kop
          if (D.logo(L, y - 4, 44)) x0 = L + 54;
          D.teks(x0, y + 10, A.nama || tk.nama_apotek || 'Apotek', { uk: 14, tebal: true, rgb: '#111827' });
          D.teks(x0, y + 24, [A.alamat].filter(Boolean).join(''), { uk: 8.5, rgb: '#374151' });
          D.teks(x0, y + 35, [A.telepon ? 'Telp. ' + A.telepon : '', A.izin || ''].filter(Boolean).join('  ·  '), { uk: 8.5, rgb: '#374151' });
          if (rangkap > 1) D.teks(R, y + 4, 'Rangkap ' + lb + ' dari ' + rangkap, { uk: 7.5, rgb: '#6B7280', rata: 'kanan' });
          y += 46; D.garis(L, y, R, y, '#111827', 1.4); D.garis(L, y + 2.5, R, y + 2.5, '#111827', 0.5);
          // ---- judul
          y += 26; D.teks(D.PW / 2, y, J.judul, { uk: 13, tebal: true, rata: 'tengah', rgb: '#111827' });
          y += 15; D.teks(D.PW / 2, y, 'Nomor: ' + (d.nomor || '-'), { uk: 9.5, rata: 'tengah' });
          y += 22;
          var kv = function (lbl, val, yy, lebarL) { D.teks(L + 14, yy, lbl, { uk: 9.5 }); D.teks(L + 14 + (lebarL || 92), yy, ': ' + (val || '-'), { uk: 9.5, tebal: lbl === 'Nama' }); };
          if (khusus) {
            D.teks(L, y, 'Yang bertanda tangan di bawah ini:', { uk: 9.5 }); y += 15;
            kv('Nama', AP.nama, y); y += 13; kv('Jabatan', AP.jabatan || 'Apoteker Penanggung Jawab', y); y += 13; kv('Nomor SIPA', tanpa('SIPA', AP.sipa), y); y += 13;
            if (AP.hp) { kv('No. telepon', AP.hp, y); y += 13; }
            y += 6; D.teks(L, y, 'Mengajukan pesanan ' + J.frasa + ' kepada:', { uk: 9.5 }); y += 15;
            kv('Nama PBF', S.nama, y); y += 13;
            D.bungkus(S.alamat || '-', CW - 120, 9.5).forEach(function (t, i) { if (i === 0) kv('Alamat', t, y); else D.teks(L + 14 + 92 + 7, y, t, { uk: 9.5 }); y += 13; });
            if (S.hp) { kv('Telepon', S.hp, y); y += 13; }
            y += 4; D.teks(L, y, 'dengan rincian sebagai berikut:', { uk: 9.5 }); y += 8;
          } else {
            D.teks(L, y, 'Kepada Yth.', { uk: 9.5 }); y += 13;
            D.teks(L, y, S.nama || '-', { uk: 9.5, tebal: true }); y += 13;
            D.bungkus(S.alamat || '', CW * 0.7, 9.5).forEach(function (t) { D.teks(L, y, t, { uk: 9.5 }); y += 12; });
            if (S.hp) { D.teks(L, y, 'Telp. ' + S.hp, { uk: 9.5 }); y += 12; }
            y += 8; D.teks(L, y, 'Dengan hormat, mohon dikirimkan obat/barang berikut:', { uk: 9.5 }); y += 8;
          }
          // ---- tabel
          var kol = khusus ? [['No', 20, 'c'], ['Nama obat', 92], ['Zat aktif', 74], ['Bentuk sediaan', 50], ['Kekuatan', 44], ['Isi kemasan', 76], ['Jumlah', 40, 'c'], ['Jumlah (huruf)', 70], ['Ket.', 34]]
            : [['No', 22, 'c'], ['Nama obat / barang', 170], ['Kemasan', 120], ['Jumlah', 50, 'c'], ['Jumlah (huruf)', 80], ['Ket.', 60]];
          var tot = kol.reduce(function (t, k) { return t + k[1]; }, 0), X = [L]; kol.forEach(function (k, i) { k[1] = k[1] / tot * CW; X.push(X[i] + k[1]); });
          var uk = khusus ? 8 : 8.8, huruf = function (b) { return (b.jumlah_huruf || '') + ' ' + String(b.satuan || '').toLowerCase(); };
          function kepala() {
            var tinggi = 24; D.kotak(L, y, CW, tinggi, '#F3F4F6'); D.bingkai(L, y, CW, tinggi, '#374151', 0.7);
            kol.forEach(function (k, i) {
              var b = D.bungkus(k[0], k[1] - 6, uk, true); if (i) D.garis(X[i], y, X[i], y + tinggi, '#374151', 0.5);
              b.slice(0, 2).forEach(function (t, j) { D.teks(k[2] === 'c' ? X[i] + k[1] / 2 : X[i] + 3, y + (b.length > 1 ? 10 + j * 9 : 15), t, { uk: uk, tebal: true, rata: k[2] === 'c' ? 'tengah' : '' }); });
            });
            y += tinggi;
          }
          kepala();
          d.baris.forEach(function (b, i) {
            var sel = khusus ? [String(i + 1), b.nama, b.zat, b.bentuk, b.kekuatan, b.isi || b.satuan, Fmt.angka(b.jumlah) + ' ' + b.satuan, huruf(b), b.ket]
              : [String(i + 1), b.nama, b.isi || b.satuan, Fmt.angka(b.jumlah) + ' ' + b.satuan, huruf(b), b.ket];
            var bk = sel.map(function (v, j) { return D.bungkus(v || '', kol[j][1] - 6, uk); }), tinggi = Math.max.apply(null, bk.map(function (z) { return z.length; })) * (uk + 2.5) + 7;
            if (y + tinggi > D.PH - 230) { D.teks(R, y + 12, 'bersambung ke halaman berikut', { uk: 7.5, miring: true, rgb: '#6B7280', rata: 'kanan' }); D.halBaru(); cap(); y = 50; kepala(); }
            D.bingkai(L, y, CW, tinggi, '#374151', 0.5);
            bk.forEach(function (z, j) {
              if (j) D.garis(X[j], y, X[j], y + tinggi, '#374151', 0.5);
              z.forEach(function (t, k) { D.teks(kol[j][2] === 'c' ? X[j] + kol[j][1] / 2 : X[j] + 3, y + 11 + k * (uk + 2.5), t, { uk: uk, tebal: j === 1, rata: kol[j][2] === 'c' ? 'tengah' : '' }); });
            });
            y += tinggi;
          });
          y += 16;
          if (khusus) {
            D.teks(L, y, J.frasa.charAt(0).toUpperCase() + J.frasa.slice(1) + ' tersebut akan digunakan untuk memenuhi kebutuhan:', { uk: 9.5 }); y += 15;
            kv('Nama sarana', A.nama, y, 100); y += 13;
            D.bungkus(A.alamat || '-', CW - 130, 9.5).forEach(function (t, i) { if (i === 0) kv('Alamat sarana', t, y, 100); else D.teks(L + 14 + 100 + 7, y, t, { uk: 9.5 }); y += 13; });
            kv('Nomor izin (SIA)', tanpa('SIA', A.izin), y, 100); y += 13;
            if (A.telepon) { kv('Telepon', A.telepon, y, 100); y += 13; }
            y += 6;
          }
          // ---- tanda tangan (kanan) & QR (kiri)
          if (y > D.PH - 210) { D.halBaru(); cap(); y = 60; }
          var xT = L + CW * 0.58;
          D.teks(xT, y + 8, (d.kota ? d.kota + ', ' : '') + tglPanjang(d.tanggal), { uk: 9.5 });
          D.teks(xT, y + 22, 'Pemesan,', { uk: 9.5 });
          D.teks(xT, y + 34, AP.jabatan || 'Apoteker Penanggung Jawab', { uk: 9.5 });
          D.teks(xT + 4, y + 70, '(tanda tangan & stempel)', { uk: 7, miring: true, rgb: '#9CA3AF' });
          D.teks(xT, y + 104, AP.nama || '', { uk: 9.5, tebal: true, garisBawah: true });
          D.teks(xT, y + 117, 'SIPA: ' + (tanpa('SIPA', AP.sipa) || '-'), { uk: 8.5 });
          var uQ = 92; D.qr(L, y, uQ, M); D.bingkai(L, y, uQ, uQ, '#D1D5DB', 0.5);
          D.teks(L + uQ + 8, y + 12, 'Cek keaslian SP:', { uk: 8, tebal: true });
          D.teks(L + uQ + 8, y + 24, 'pindai QR ini', { uk: 7.5, rgb: '#374151' });
          D.teks(L + uQ + 8, y + 40, 'Kode verifikasi', { uk: 7, rgb: '#6B7280' });
          D.teks(L + uQ + 8, y + 51, kodeRapi(d.kode), { uk: 7.5, tebal: true });
          D.teks(L + uQ + 8, y + 66, 'Disetujui elektronik:', { uk: 7, rgb: '#6B7280' });
          D.teks(L + uQ + 8, y + 76, D.bungkus(d.disetujui_nama || '', 120, 7)[0] || '', { uk: 7, rgb: '#374151' });
          D.teks(L + uQ + 8, y + 85, String(d.disetujui || ''), { uk: 7, rgb: '#374151' });
          // ---- kaki
          D.garis(L, D.PH - 44, R, D.PH - 44, '#E5E7EB', 0.5);
          D.teks(L, D.PH - 32, (khusus ? 'SP asli bertanda tangan basah & berstempel; dibuat rangkap sesuai ketentuan. ' : '') + 'Dibuat dengan AL AMIN POS · sidik ' + String(d.sidik || '').slice(0, 12), { uk: 6.8, rgb: '#6B7280' });
          if (batal) D.teks(D.PW / 2, 30, 'SP INI DIBATALKAN — JANGAN DIPROSES', { uk: 9, tebal: true, rgb: '#DC2626', rata: 'tengah' });
        }
      }, { logo: Tema.b && Tema.b.logo, judul: J.judul + ' ' + (d.nomor || '') }).then(function (r) { r.nama = nama; return r; });
    }
  };
})();
