/* =====================================================================
 * ALAMIN POS — Supplier (PBF), Faktur Pembelian & Hutang (Owner) · Tahap 4
 * Tab: Faktur & Hutang (bawaan) · Daftar Supplier
 * Terima barang + faktur memakai formulir Input stok (satu formulir: stok & tagihan).
 * ===================================================================== */
(function () {
  var TAB = [['', 'Faktur & Hutang', 'file-text'], ['sp', 'Surat Pesanan', 'file-signature'], ['daftar', 'Daftar Supplier', 'truck']];
  var STF = [['belum', 'Belum lunas'], ['tempo', 'Jatuh tempo ≤ 7 hari'], ['lunas', 'Lunas'], ['semua', 'Semua']];
  function st() { return HST.supplier = HST.supplier || { f: 'belum', sup: '', q: '' }; }
  function sesudahF(id) { var s = st(); return [['supplier.list', {}], ['faktur.list', { status: s.f }]].concat(id ? [['faktur.detail', { id: id }]] : []); }
  function online(aksi) { return Antrean.boleh(aksi); }                          // v1.15.0: dengan nama aksi = boleh juga saat offline (masuk antrean)
  function chipFaktur(f) {
    if (f.level === 'lunas') return '<span class="chip sukses">' + ik('circle-check', 's') + 'Lunas</span>' + (f.lebih ? '<span class="chip info">Lebih bayar ' + Fmt.rpRingkas(f.lebih) + '</span>' : '');
    if (f.level === 'lewat') return '<span class="chip bahaya">' + ik('circle-alert', 's') + 'Lewat ' + Math.abs(f.hari) + ' hari</span>';
    if (f.level === 'dekat') return '<span class="chip waspada">' + ik('clock', 's') + (f.hari === 0 ? 'Jatuh tempo hari ini' : f.hari + ' hari lagi') + '</span>';
    return '<span class="chip">' + (f.status === 'Sebagian' ? 'Sebagian · ' : '') + f.hari + ' hari lagi</span>';
  }

  Router.daftar('supplier', {
    judul: 'Supplier', pakaiKatalog: true,
    muat: function () { var s = st(); return [['faktur.list', { status: s.f }], ['supplier.list', {}]]; },
    muatLuring: function () { return [['sp.list', { status: 'aktif' }], ['sp.opsi', {}]]; },
    render: function (ctx) {
      var s = st(), tab = ctx.sub === 'daftar' || ctx.sub === 'sp' ? ctx.sub : '';
      if (ctx.sub === 'faktur') tab = '';
      if (navigator.onLine === false && !Data.punya('supplier.list', {})) { ctx.el.innerHTML = '<div class="kartu kosong">' + ik('cloud-off') + '<h3>Data supplier belum tersimpan di perangkat</h3><p class="redup">Sambungkan internet sekali untuk memuatnya.</p></div>'; return; }
      var minta = [Q('supplier.list', {}), Q('faktur.list', { status: s.f })];
      if (tab === 'sp') { var sp = HST.sp = HST.sp || { status: 'aktif', jenis: '' }; minta.push(Q('sp.list', { status: sp.status }), Q('sp.opsi', {})); }   // Tahap 6: tetap 1 panggilan (batch)
      return Promise.all(minta).then(function (h) {
        if (ctx.basi()) return;
        var sl = h[0], fl = h[1], hu = sl.hutang;
        ctx.el.innerHTML = Router.duaHalaman('supplier') + '<div class="kepala-hal"><div><h1>Supplier & Faktur Pembelian</h1><p>Hutang ke PBF, jatuh tempo, pembayaran, dan retur barang. Pembayaran faktur tidak dihitung sebagai pengeluaran operasional karena modal obat sudah masuk HPP.</p></div>' +
          '<div class="aksi"><button class="btn" data-aksi="retur">' + ik('rotate-ccw', 's') + 'Retur ke PBF</button><button class="btn garis-p" data-aksi="supBaru">' + ik('plus', 's') + 'Supplier</button><button class="btn garis-p" data-aksi="fotoFaktur">' + ik('camera', 's') + 'Foto faktur</button><button class="btn utama" data-aksi="terima">' + ik('package-plus', 's') + 'Terima barang + faktur</button></div></div>' +
          '<div class="grid g-4 g-kpi" style="margin-bottom:var(--gap)">' +
          '<div class="kartu kpi sorot"><div class="kpi-kepala"><span>Total hutang ke PBF</span><span class="kpi-ikon">' + ik('wallet', 's') + '</span></div><div class="kpi-nilai">' + Fmt.rp(hu.total) + '</div><div class="kpi-banding"><span>' + hu.n + ' faktur belum lunas</span></div></div>' +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Jatuh tempo ≤ 7 hari</span><span class="kpi-ikon" style="background:var(--waspada-l);color:var(--waspada)">' + ik('clock', 's') + '</span></div><div class="kpi-nilai" style="color:var(--waspada)">' + Fmt.rp(hu.dekat.nilai) + '</div><div class="kpi-banding"><span>' + hu.dekat.n + ' faktur</span></div></div>' +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Lewat jatuh tempo</span><span class="kpi-ikon" style="background:var(--bahaya-l);color:var(--bahaya)">' + ik('circle-alert', 's') + '</span></div><div class="kpi-nilai" style="color:var(--bahaya)">' + Fmt.rp(hu.lewat.nilai) + '</div><div class="kpi-banding"><span>' + hu.lewat.n + ' faktur · segera bayar</span></div></div>' +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Supplier aktif</span><span class="kpi-ikon">' + ik('truck', 's') + '</span></div><div class="kpi-nilai">' + sl.supplier.filter(function (x) { return x.aktif; }).length + '</div><div class="kpi-banding"><span>PBF & distributor</span></div></div></div>' +
          '<div class="kartu" style="padding-top:6px"><nav class="tab-bar">' + TAB.map(function (t) { return '<a href="#/supplier' + (t[0] ? '/' + t[0] : '') + '" class="' + (t[0] === tab ? 'aktif' : '') + '">' + ik(t[2], 's') + '<span>' + t[1] + '</span></a>'; }).join('') + '</nav><div id="isiSup"></div></div>';
        var w = $('#isiSup', ctx.el);
        if (tab === 'daftar') tabDaftar(ctx, w, sl); else if (tab === 'sp') SuratPesanan.tab(ctx, w, h[2], h[3]); else tabFaktur(ctx, w, fl, sl);
        ctx.aksi('terima', function () { Barang.formInputStok(null, { faktur: true, setelah: function () { Router.muatUlang(); } }); });
        ctx.aksi('fotoFaktur', function () { Skrip.muat('js/hal/fotofaktur.js').then(function () { FotoFaktur.buka({ setelah: function () { Router.muatUlang(); } }); }).catch(function (er) { Toast.galat(er.message); }); });
        ctx.aksi('supBaru', function () { formSupplier(null); });
        ctx.aksi('retur', function () { Retur.formBeli({ sesudah: sesudahF() }, function () { Router.muatUlang(); }); });
        if (ctx.q.id) ctx.nanti(function () { detailFaktur(ctx.q.id); history.replaceState(null, '', '#/supplier'); });
      });
    }
  });

  /* ---------- Tab Faktur ---------- */
  function tabFaktur(ctx, w, fl, sl) {
    var s = st();
    w.innerHTML = '<div class="alat-baris"><div class="chip-baris" style="margin:0" id="fkF">' + STF.map(function (f) { return '<button class="chip-pilih' + (s.f === f[0] ? ' aktif' : '') + '" data-f="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<select class="input" id="fkSup" style="width:auto;margin-left:auto"><option value="">Semua supplier</option>' + sl.supplier.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nama) + '</option>'; }).join('') + '</select>' +
      '<div class="input-ikon" style="min-width:200px">' + ik('search', 's') + '<input class="input" id="fkCari" placeholder="Cari no. faktur…" value="' + esc(s.q) + '"></div></div><div id="fkTabel"></div>';
    $('#fkSup', w).value = s.sup;
    function gambar() {
      var q = s.q.trim().toLowerCase(), rows = fl.faktur.filter(function (f) { return (!s.sup || f.supplier_id === s.sup) && (!q || String(f.no).toLowerCase().indexOf(q) > -1); }), t = $('#fkTabel', w);
      if (!rows.length) { t.innerHTML = '<div class="kosong">' + ik('file-text') + (s.f === 'belum' ? 'Tidak ada faktur yang belum lunas. 🎉' : 'Tidak ada faktur pada filter ini.') + '</div>'; return; }
      t.innerHTML = Rupa.html(function () { return '<div class="tabel-wadah sembunyi-hp-blok"><table class="tabel"><thead><tr><th>No. faktur</th><th>Supplier</th><th>Tanggal</th><th>Jatuh tempo</th><th class="num">Total</th><th class="num">Sisa tagihan</th><th>Status</th></tr></thead><tbody>' +
        rows.map(function (f) {
          return '<tr data-faktur="' + esc(f.id) + '" style="cursor:pointer"><td class="kecil tebal">' + esc(f.no) + '<div class="mini redup">' + f.item + ' barang</div></td><td class="kecil">' + esc(f.supplier) + '</td><td class="kecil">' + Fmt.tgl(f.tanggal) + '</td>' +
            '<td class="kecil">' + Fmt.tgl(f.jatuh_tempo) + '</td><td class="num kecil">' + Fmt.rp(f.total) + (f.retur ? '<div class="mini redup">retur −' + Fmt.rp(f.retur) + '</div>' : '') + '</td>' +
            '<td class="num"><b>' + Fmt.rp(f.sisa) + '</b>' + (f.dibayar ? '<div class="mini redup">dibayar ' + Fmt.rp(f.dibayar) + '</div>' : '') + '</td><td>' + chipFaktur(f) + '</td></tr>';
        }).join('') + '</tbody></table></div>'; }, function () { return '<div class="kartu-hp">' + rows.map(function (f) {
          return '<div class="kp-hp" data-faktur="' + esc(f.id) + '"><div style="display:flex;justify-content:space-between;gap:8px"><div style="min-width:0"><b class="kecil">' + esc(f.no) + '</b><div class="mini redup">' + esc(f.supplier) + '</div><div class="mini">Jatuh tempo ' + Fmt.tgl(f.jatuh_tempo) + '</div></div>' +
            '<div style="text-align:right"><b>' + Fmt.rp(f.sisa) + '</b><div style="margin-top:4px">' + chipFaktur(f) + '</div></div></div></div>';
        }).join('') + '</div>'; });
    }
    gambar();
    $('#fkF', w).addEventListener('click', function (e) { var b = e.target.closest('[data-f]'); if (b) { s.f = b.dataset.f; Router.tampilkan(); } });
    $('#fkSup', w).onchange = function (e) { s.sup = e.target.value; gambar(); };
    var c = $('#fkCari', w); c.addEventListener('input', debounce(function () { s.q = c.value; gambar(); }, 80));
    w.addEventListener('click', function (e) { var r = e.target.closest('[data-faktur]'); if (r) detailFaktur(r.dataset.faktur); });
  }

  function detailFaktur(id) {
    var m0 = Modal.buka({ judul: 'Faktur', laci: true, lebar: true, isi: '<div class="kerangka" style="height:300px"></div>' });
    Q('faktur.detail', { id: id }).then(function (f) {
      m0.tutup();
      Modal.buka({
        judul: 'Faktur ' + f.no, laci: true, lebar: true, kelas: 'modal-riwayat',
        isi: '<div class="rw-kepala"><div class="chip-sel">' + chipFaktur(f) + '<span class="chip">' + esc(f.status) + '</span></div>' +
          '<div class="rw-meta"><div><small>Supplier</small><b>' + esc(f.supplier) + '</b></div><div><small>Tanggal faktur</small><b>' + Fmt.tgl(f.tanggal) + '</b></div><div><small>Jatuh tempo</small><b>' + Fmt.tgl(f.jatuh_tempo) + '</b></div><div><small>Dicatat oleh</small><b>' + esc(f.dibuat_oleh || '-') + '</b></div></div></div>' +
          ((f.foto || []).length ? '<div class="fk-foto"><span>' + ik('file-image', 's') + ' <b>Foto faktur</b> · ' + f.foto.length + ' halaman' + (f.sumber === 'foto' ? ' · diisi dari foto (AI)' : '') + '</span><button type="button" class="btn kecil" id="fkLihatFoto">' + ik('maximize', 's') + 'Lihat foto</button></div>' : '') +
          '<div class="tabel-wadah"><table class="tabel tabel-rinci"><thead><tr><th>Barang</th><th>Batch · ED</th><th class="num">Jumlah</th><th class="num">Harga beli</th><th class="num">Subtotal</th><th class="num">Sisa batch<div class="mini redup" style="font-weight:400;text-transform:none">satuan dasar</div></th></tr></thead><tbody>' +
          f.barang.map(function (b) { return '<tr><td class="kecil"><b>' + esc(b.nama) + '</b></td><td class="mini">' + esc(b.batch) + (b.ed ? '<br>ED ' + Fmt.tgl(b.ed) : '') + '</td><td class="num kecil">' + Fmt.angka(b.qty) + ' ' + esc(b.satuan) + '</td><td class="num kecil">' + Fmt.rp(b.harga) + (b.d && (b.d[0] || b.d[1] || b.d[2]) ? '<div class="mini" style="color:var(--sukses)">' + b.d.map(function (x, i) { return x ? 'D' + (i + 1) + ' ' + Fmt.angka(x, 1) + '%' : ''; }).filter(Boolean).join(' + ') + '</div>' : '') + '</td><td class="num kecil">' + Fmt.rp(b.d ? Math.round(b.qty * b.harga * b.d.reduce(function (f, x) { return f * (100 - Math.min(100, x || 0)) / 100; }, 1)) : b.qty * b.harga) + '</td><td class="num mini redup">' + Fmt.angka(b.sisa) + '</td></tr>'; }).join('') +
          '</tbody></table></div>' +
          '<div class="rw-total"><div><span>Subtotal</span><b>' + Fmt.rp(f.subtotal) + '</b></div>' + (f.diskon ? '<div><span>Diskon faktur</span><b>−' + Fmt.rp(f.diskon) + '</b></div>' : '') + (f.ppn ? '<div><span>PPN</span><b>' + Fmt.rp(f.ppn) + '</b></div>' : '') +
          '<div class="rt-besar"><span>Total faktur</span><b>' + Fmt.rp(f.total) + '</b></div>' + (f.retur ? '<div><span>Potongan retur</span><b>−' + Fmt.rp(f.retur) + '</b></div>' : '') +
          '<div><span>Sudah dibayar</span><b>' + Fmt.rp(f.dibayar) + '</b></div><div class="rt-besar"><span>Sisa tagihan</span><b style="color:' + (f.sisa ? 'var(--bahaya)' : 'var(--sukses)') + '">' + Fmt.rp(f.sisa) + '</b></div>' +
          (f.lebih ? '<div><span>Kelebihan bayar (minta potong faktur berikutnya)</span><b>' + Fmt.rp(f.lebih) + '</b></div>' : '') + '</div>' +
          '<div class="rw-blok"><h4>' + ik('wallet', 's') + ' Pembayaran</h4>' + (f.bayar.length ? f.bayar.map(function (b) {
            return '<div class="daftar-i" style="padding:6px 0"><div class="tengah"><b class="kecil">' + Fmt.rp(b.nominal) + ' · ' + esc(b.metode) + '</b><small>' + Fmt.tgl(b.tanggal) + ' · ' + esc(b.pencatat) + (b.catatan ? ' · ' + esc(b.catatan) : '') + '</small></div>' + (Sesi.me.peran === 'owner' ? '<button class="btn kecil ikon hantu" data-hapus-bayar="' + esc(b.id) + '" title="Hapus (salah input)">' + ik('trash-2', 's') + '</button>' : '') + '</div>';
          }).join('') : '<p class="mini redup">Belum ada pembayaran.</p>') + '</div>' +
          (f.returList.length ? '<div class="rw-blok"><h4>' + ik('rotate-ccw', 's') + ' Retur ke supplier</h4>' + f.returList.map(function (r) { return '<div class="mini" style="margin-bottom:4px"><b>' + esc(r.kode) + '</b> · ' + Fmt.tgl(r.tanggal) + ' · ' + esc(r.nama) + ' ' + Fmt.angka(r.qty) + ' ' + esc(r.satuan) + ' · <b>' + Fmt.rp(r.nilai) + '</b><br><span class="redup">' + esc(r.alasan) + '</span></div>'; }).join('') + '</div>' : '') +
          (f.catatan ? '<p class="mini redup" style="margin-top:8px">Catatan: ' + esc(f.catatan) + '</p>' : '') + (f.ref_stok ? '<p class="mini redup">Penerimaan barang: ' + esc(f.ref_stok) + ' (lihat kartu stok)</p>' : ''),
        kaki: '<button class="btn" id="fkUbah">' + ik('pencil', 's') + '<span class="sembunyi-hp">Ubah</span></button><button class="btn" id="fkRetur">' + ik('rotate-ccw', 's') + 'Retur barang</button><button class="btn utama" id="fkBayar"' + (f.sisa ? '' : ' disabled') + '>' + ik('wallet', 's') + 'Catat pembayaran</button>',
        saatBuka: function (lp, m) {
          lp.querySelector('#fkBayar').onclick = function () { m.tutup(); formBayar(f); };
          lp.querySelector('#fkRetur').onclick = function () { m.tutup(); Retur.formBeli({ supplier_id: f.supplier_id, faktur_id: f.id, sesudah: sesudahF(f.id) }, function () { segar(f.id); }); };
          lp.querySelector('#fkUbah').onclick = function () { m.tutup(); formUbah(f); };
          var lf = lp.querySelector('#fkLihatFoto');
          if (lf) lf.onclick = function () { Skrip.muat('js/hal/fotofaktur.js').then(function () { FotoFaktur.lihatArsip(f.foto, 0, lf); }); };
          $$('[data-hapus-bayar]', lp).forEach(function (b) {
            b.onclick = function () {
              Modal.konfirmasi({ judul: 'Hapus pembayaran?', pesan: 'Pembayaran ini dihapus (salah input). Sisa tagihan faktur bertambah lagi.', ya: 'Hapus', bahaya: true }).then(function (ya) {
                if (!ya || !online('faktur.bayarHapus')) return;
                Antrean.tulis('faktur.bayarHapus', { id: b.dataset.hapusBayar }, { sesudah: sesudahF(f.id), modal: m, label: 'Hapus pembayaran faktur ' + f.no, kembar: function (p) { return p.id === b.dataset.hapusBayar; } }).then(function () { m.tutup(); Toast.sukses('Pembayaran dihapus.'); segar(f.id); }).catch(function (er) { Toast.galat(er.message); });
              });
            };
          });
        }
      });
    }).catch(function (er) { m0.tutup(); Toast.galat(er.message); });
  }
  function segar(id) { if (Router.kini && Router.kini.r.id === 'supplier') Router.muatUlang(); if (id) setTimeout(function () { detailFaktur(id); }, 260); }
  function formBayar(f) {
    if (!online('faktur.bayar')) return;
    Modal.buka({
      judul: 'Bayar faktur ' + f.no,
      isi: '<form id="fBayar"><p class="kecil" style="margin-bottom:12px">Sisa tagihan <b>' + Fmt.rp(f.sisa) + '</b> ke ' + esc(f.supplier) + '. Boleh dicicil.</p>' +
        '<div class="baris-2"><div class="medan"><label>Nominal</label><input class="input angka" name="nominal" type="number" min="1" max="' + f.sisa + '" value="' + f.sisa + '"></div>' +
        '<div class="medan"><label>Tanggal bayar</label><input class="input" name="tanggal" type="date" max="' + Fmt.hariIni() + '" value="' + Fmt.hariIni() + '"></div></div>' +
        '<div class="baris-2"><div class="medan"><label>Metode</label><select class="input" name="metode"><option>Transfer</option><option>Tunai</option><option>Giro</option><option>Lainnya</option></select></div>' +
        '<div class="medan"><label>Catatan</label><input class="input" name="catatan" maxlength="200" placeholder="mis. Transfer BCA ref 12345"></div></div>' +
        '<p class="mini redup">Pembayaran ke PBF tidak masuk Pengeluaran operasional (modal obat sudah dihitung lewat HPP).</p></form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="byOk2">' + ik('check', 's') + 'Simpan pembayaran</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#byOk2').onclick = function () {
          if (!online('faktur.bayar')) return; var btn = this, fm = lp.querySelector('#fBayar'), v = Form.nilai(fm); v.faktur_id = f.id; v.client_id = 'bf-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          Form.sibuk(btn, true);
          if (!(+v.nominal > 0) || +v.nominal > f.sisa) { Form.sibuk(btn, false); Form.galat(fm, { nominal: 'Isi 1 sampai ' + Fmt.rp(f.sisa) + '.' }); Toast.galat('Nominal harus 1 sampai ' + Fmt.rp(f.sisa) + '.'); return; }
          var pesan = function (r) { return 'Pembayaran tersimpan · status ' + r.status + (r.sisa ? ' · sisa ' + Fmt.rp(r.sisa) : '') + '.'; };
          Antrean.tulis('faktur.bayar', v, { sesudah: sesudahF(f.id), modal: m, latar: true, pesanOk: pesan, label: 'Bayar faktur ' + f.no + ' ' + Fmt.rp(+v.nominal) }).then(function (r) { m.tutup(); Toast.sukses(pesan(r)); segar(f.id); })
            .catch(function (er) { Form.sibuk(btn, false); Form.galat(fm, er.fields); if (!er.fields) Toast.galat(er.message); });
        };
      }
    });
  }
  function formUbah(f) {
    Modal.buka({
      judul: 'Ubah faktur',
      isi: '<form id="fUbahF"><div class="medan"><label>No. faktur</label><input class="input" name="no_faktur" value="' + esc(f.no) + '" style="text-transform:uppercase"></div>' +
        '<div class="baris-2"><div class="medan"><label>Tanggal</label><input class="input" name="tanggal" type="date" value="' + esc(f.tanggal) + '"></div><div class="medan"><label>Jatuh tempo</label><input class="input" name="jatuh_tempo" type="date" value="' + esc(f.jatuh_tempo) + '"></div></div>' +
        '<div class="medan"><label>Catatan</label><input class="input" name="catatan" maxlength="200" value="' + esc(f.catatan) + '"></div>' +
        '<p class="mini redup">Barang yang sudah diterima tidak diubah di sini. Koreksi jumlah lewat Retur atau Stok opname.</p></form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="ubOk">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#ubOk').onclick = function () {
          if (!online('faktur.ubah')) return; var btn = this, fm = lp.querySelector('#fUbahF'), v = Form.nilai(fm); v.id = f.id; Form.sibuk(btn, true);
          Antrean.tulis('faktur.ubah', v, { sesudah: sesudahF(f.id), modal: m, latar: true, pesanOk: function () { return 'Faktur diperbarui.'; }, label: 'Ubah faktur ' + f.no }).then(function () { m.tutup(); Toast.sukses('Faktur diperbarui.'); segar(f.id); }).catch(function (er) { Form.sibuk(btn, false); Form.galat(fm, er.fields); if (!er.fields) Toast.galat(er.message); });
        };
      }
    });
  }

  /* ---------- Tab Daftar Supplier ---------- */
  function tabDaftar(ctx, w, sl) {
    w.innerHTML = sl.supplier.length ? '<div class="grid g-3 kartu-supplier-grid">' + sl.supplier.map(function (x) {
      return '<div class="kartu-supplier' + (x.aktif ? '' : ' nonaktif') + '" data-sup="' + esc(x.id) + '"><div class="ks-atas"><span class="ks-ikon">' + ik('truck') + '</span><div style="min-width:0;flex:1"><b>' + esc(x.nama) + '</b><div class="mini redup">' + esc(x.kode) + ' · ' + (x.tempo ? 'Tempo ' + x.tempo + ' hari' : 'Tunai / COD') + '</div></div>' + (x.aktif ? '' : '<span class="chip">Nonaktif</span>') + '</div>' +
        '<div class="mini redup ks-kontak">' + (x.hp ? ik('phone', 's') + ' ' + esc(x.hp) + ' ' : '') + (x.email ? ik('mail', 's') + ' ' + esc(x.email) : '') + (x.alamat ? '<br>' + ik('map-pin', 's') + ' ' + esc(x.alamat) : '') + '</div>' +
        '<div class="ks-angka"><div><small>Hutang</small><b style="color:' + (x.hutang ? 'var(--bahaya)' : 'inherit') + '">' + Fmt.rp(x.hutang) + '</b></div><div><small>Faktur</small><b>' + x.faktur + (x.lewat ? ' <span class="chip bahaya" style="height:18px;font-size:.66rem">' + x.lewat + ' lewat</span>' : '') + '</b></div><div><small>Terakhir</small><b>' + (x.terakhir ? Fmt.tgl(x.terakhir) : '—') + '</b></div></div></div>';
    }).join('') + '</div>' : '<div class="kosong">' + ik('truck') + 'Belum ada supplier. Tambahkan PBF langganan Anda.</div>';
    w.addEventListener('click', function (e) { var k = e.target.closest('[data-sup]'); if (k) formSupplier(sl.supplier.filter(function (x) { return x.id === k.dataset.sup; })[0]); });
  }
  function formSupplier(x) {
    Modal.buka({
      judul: x ? 'Ubah supplier' : 'Tambah supplier', laci: true,
      isi: '<form id="fSup"><div class="medan"><label>Nama PBF / distributor</label><input class="input" name="nama" maxlength="100" value="' + esc(x ? x.nama : '') + '" autofocus></div>' +
        '<div class="baris-2"><div class="medan"><label>Telepon / WA</label><input class="input" name="hp" maxlength="30" value="' + esc(x ? x.hp : '') + '"></div><div class="medan"><label>Email</label><input class="input" name="email" type="email" maxlength="120" value="' + esc(x ? x.email : '') + '"></div></div>' +
        '<div class="medan"><label>Alamat</label><input class="input" name="alamat" maxlength="200" value="' + esc(x ? x.alamat : '') + '"></div>' +
        '<div class="baris-2"><div class="medan"><label>Tempo pembayaran (hari)</label><input class="input angka" name="tempo" type="number" min="0" max="365" value="' + (x ? x.tempo : 30) + '"><small class="redup">0 = tunai / COD. Dipakai menghitung jatuh tempo faktur.</small></div><div class="medan"><label>NPWP</label><input class="input" name="npwp" maxlength="30" value="' + esc(x ? x.npwp : '') + '"></div></div>' +
        '<div class="medan"><label>Catatan</label><input class="input" name="catatan" maxlength="200" value="' + esc(x ? x.catatan : '') + '" placeholder="mis. Sales: Pak Andi, kirim Selasa & Jumat"></div>' +
        (x ? '<div class="baris-atur"><div><b>Supplier aktif</b><small>Supplier nonaktif tidak muncul saat input stok</small></div><label class="saklar"><input type="checkbox" name="aktif"' + (x.aktif ? ' checked' : '') + '><span></span></label></div>' : '') + '</form>',
      kaki: (x && Sesi.me.peran === 'owner' ? '<button class="btn hantu bahaya-teks" id="supHapus" style="margin-right:auto">' + ik('trash-2', 's') + 'Hapus</button>' : '') + '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="supOk">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#supOk').onclick = function () {
          if (!online('supplier.simpan')) return; var btn = this, fm = lp.querySelector('#fSup'), v = Form.nilai(fm); if (x) v.id = x.id; Form.sibuk(btn, true);
          Antrean.tulis('supplier.simpan', v, { sesudah: API.demo() || !Antrean.bisaAntre('supplier.simpan') ? Barang.sesudah() : [['supplier.list', {}]], lengkap: true, modal: m, latar: true, pesanOk: function () { return 'Supplier tersimpan.'; }, label: 'Supplier ' + v.nama }).then(function (res) {
            Katalog.terimaSesudah(res); m.tutup(); Toast.sukses('Supplier tersimpan.'); Router.muatUlang();
          }).catch(function (er) { Form.sibuk(btn, false); Form.galat(fm, er.fields); if (!er.fields) Toast.galat(er.message); });
        };
        var h = lp.querySelector('#supHapus'); if (h) h.onclick = function () {
          Modal.konfirmasi({ judul: 'Hapus supplier?', pesan: 'Supplier yang sudah punya faktur atau batch hanya dinonaktifkan agar riwayat tetap utuh.', ya: 'Hapus', bahaya: true }).then(function (ya) {
            if (!ya || !online('supplier.hapus')) return;
            Antrean.tulis('supplier.hapus', { id: x.id }, { sesudah: sesudahF(), modal: m, latar: true, pesanOk: function (r) { return r && r.nonaktif ? 'Supplier dinonaktifkan (punya riwayat).' : 'Supplier dihapus.'; }, label: 'Hapus supplier ' + x.nama, kembar: function (p) { return p.id === x.id; } }).then(function (r) { m.tutup(); Toast.sukses(r.nonaktif ? 'Supplier dinonaktifkan (punya riwayat).' : 'Supplier dihapus.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); });
          });
        };
      }
    });
  }
})();
