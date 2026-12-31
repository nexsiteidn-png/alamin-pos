/* =====================================================================
 * ALAMIN POS — Riwayat Transaksi (Owner & Kasir) · Tahap 4
 * Kasir: transaksi hari ini + cari nomor struk (untuk retur). Owner: rentang ≤ 31 hari,
 * filter void / diretur / bertanda, tandai sudah diperiksa.
 * Detail: cetak ulang, WhatsApp, retur, void (sesuai hak dari server).
 * ===================================================================== */
(function () {
  var Rw = window.Riwayat = {};
  var F = [['semua', 'Semua'], ['lunas', 'Lunas'], ['void', 'Dibatalkan'], ['retur', 'Ada retur'], ['tanda', 'Bertanda']];
  var ALASAN_VOID = ['Salah input barang/jumlah', 'Pelanggan batal membeli', 'Metode bayar salah', 'Transaksi ganda'];
  function owner() { return Sesi.me && Sesi.me.peran === 'owner'; }
  function st() { var h = Fmt.hariIni(); return HST.riwayat = HST.riwayat || { dari: h, sampai: h, f: 'semua', kasir: '', metode: '', q: '' }; }
  function payload() { var s = st(); return owner() ? { dari: s.dari, sampai: s.sampai } : {}; }
  function online(aksi) { return Antrean.boleh(aksi); }                          // v1.15.0: dengan nama aksi = boleh juga saat offline (masuk antrean)
  // data yang dibutuhkan layar setelah menulis: ikut dikirim di eksekusi yang sama (_sesudah) → 0 panggilan tambahan
  function sesudahD(id) { return [['riwayat.list', payload()], ['riwayat.detail', { id: id }]]; }
  function setelStruk() { return Q('kasir.data', {}).then(function (d) { return { set: Object.assign({}, d.struk, { rekening: d.bayar.rekening }), kertas: d.struk.kertas }; }); }

  Router.daftar('riwayat', {
    judul: 'Riwayat Transaksi',
    muat: function () { return [['riwayat.list', payload()]]; },
    render: function (ctx) {
      var s = st(), hari = Fmt.hariIni(), own = owner();
      if (navigator.onLine === false && !Data.ada('riwayat.list', payload())) {
        ctx.el.innerHTML = kepala(own, s, hari) + '<div class="kartu kosong">' + ik('cloud-off') + '<h3>Riwayat periode ini belum tersimpan di perangkat</h3><p class="redup">Struk yang dibuat di perangkat ini tetap bisa dicetak ulang dari layar Kasir › ⋮ › Struk terakhir.</p></div>';
        return;
      }
      return Q('riwayat.list', payload()).then(function (d) {
        if (ctx.basi()) return;
        var r = d.ringkas;
        ctx.el.innerHTML = kepala(own, s, hari) +
          '<div class="grid g-4 g-kpi" style="margin-bottom:var(--gap)">' +
          kpi('Transaksi', Fmt.angka(r.n), 'receipt-text', 'Lunas pada periode ini', true) + kpi('Penjualan', Fmt.rp(r.total), 'wallet', 'Sebelum retur') +
          kpi('Dibatalkan (void)', r.void_n + ' · ' + Fmt.rp(r.void_nilai), 'ban', 'Stok sudah dikembalikan', false, r.void_n ? 'bahaya' : '') +
          (own ? kpi('Perlu diperiksa', Fmt.angka(r.belumDiperiksa), 'flag', r.bertanda + ' transaksi bertanda · retur ' + Fmt.rp(r.retur), false, r.belumDiperiksa ? 'waspada' : '')
            : kpi('Retur', Fmt.rp(r.retur), 'rotate-ccw', 'Uang dikembalikan')) + '</div>' +
          '<div class="kartu"><div class="alat-baris"><div class="input-ikon" style="flex:1;min-width:200px">' + ik('search', 's') + '<input class="input" id="rwCari" placeholder="Cari no. struk atau pelanggan…" value="' + esc(s.q) + '"></div>' +
          '<select class="input" id="rwKasir" style="width:auto"><option value="">Semua kasir</option>' + d.kasir.map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') + '</select>' +
          '<select class="input" id="rwMetode" style="width:auto"><option value="">Semua metode</option>' + Object.keys(CC.METODE_SEMUA).map(function (k) { return '<option value="' + k + '">' + esc(CC.METODE_SEMUA[k]) + '</option>'; }).join('') + '</select></div>' +
          '<div class="chip-baris" id="rwF">' + F.filter(function (f) { return own || f[0] !== 'tanda'; }).map(function (f) { return '<button class="chip-pilih" data-f="' + f[0] + '">' + f[1] + ' <span data-n="' + f[0] + '"></span></button>'; }).join('') + '</div>' +
          '<div id="rwTabel"></div></div>';
        $('#rwKasir', ctx.el).value = s.kasir; $('#rwMetode', ctx.el).value = s.metode;
        gambarTabel(ctx, d);
        var kunciR = JSON.stringify(payload()), adaR = Rw.ada && Rw.ada.k === kunciR ? Rw.ada.id : null, idR = {}; d.baris.forEach(function (b) { idR[b[0]] = 1; });        // v1.8.0: transaksi yang baru masuk (mis. dari akun lain) disorot sebentar
        if (adaR) $$('[data-trx]', ctx.el).forEach(function (x) { if (!adaR[x.dataset.trx]) x.classList.add('trx-baru'); }); Rw.ada = { k: kunciR, id: idR };
        var c = $('#rwCari', ctx.el);
        c.addEventListener('input', debounce(function () { s.q = c.value; gambarTabel(ctx, d); }, 80));
        c.addEventListener('keydown', function (e) { if (e.key === 'Enter' && /^INV-/i.test(c.value.trim())) { e.preventDefault(); Rw.buka(null, c.value.trim()); } });
        $('#rwKasir', ctx.el).onchange = function (e) { s.kasir = e.target.value; gambarTabel(ctx, d); };
        $('#rwMetode', ctx.el).onchange = function (e) { s.metode = e.target.value; gambarTabel(ctx, d); };
        ctx.on('click', '[data-f]', function (e, t) { s.f = t.dataset.f; gambarTabel(ctx, d); });
        ctx.on('click', '[data-trx]', function (e, t) { Rw.buka(t.dataset.trx); });
        ctx.on('click', '[data-preset]', function (e, t) { var p = t.dataset.preset; s.dari = p === 'kemarin' ? Fmt.tambahHari(hari, -1) : p === '7' ? Fmt.tambahHari(hari, -6) : p === '30' ? Fmt.tambahHari(hari, -29) : hari; s.sampai = p === 'kemarin' ? s.dari : hari; Router.tampilkan(); });
        ctx.on('change', '#rwDari', function (e, t) { s.dari = t.value; if (s.sampai < s.dari) s.sampai = s.dari; Router.tampilkan(); });
        ctx.on('change', '#rwSampai', function (e, t) { s.sampai = t.value; Router.tampilkan(); });
        ctx.aksi('cariNo', function () { Modal.buka({ judul: 'Cari struk lama', isi: '<div class="medan"><label>Nomor struk</label><input class="input" id="rwNo" placeholder="INV-20261218-AB-012" style="text-transform:uppercase" autofocus></div><p class="mini redup">Kasir bisa membuka struk hingga ' + d.batasRetur + ' hari ke belakang untuk diproses retur.</p>', kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="rwNoOk">' + ik('search', 's') + 'Cari</button>',
          saatBuka: function (lp, m) { var go = function () { var v = lp.querySelector('#rwNo').value.trim(); if (v) { m.tutup(); Rw.buka(null, v); } }; lp.querySelector('#rwNoOk').onclick = go; lp.querySelector('#rwNo').onkeydown = function (e) { if (e.key === 'Enter') go(); }; } }); });
        if (ctx.q.id) ctx.nanti(function () { Rw.buka(ctx.q.id); history.replaceState(null, '', '#/riwayat'); });
      });
    }
  });
  function kepala(own, s, hari) {
    return '<div class="kepala-hal"><div><h1>Riwayat Transaksi</h1><p>' + (own ? 'Semua penjualan, pembatalan (void), retur, dan transaksi yang ditandai server untuk diperiksa.' : 'Transaksi hari ini. Buka detail untuk cetak ulang, retur, atau membatalkan transaksi di shift yang masih buka.') + '</p></div>' +
      '<div class="aksi">' + (own ? '<div class="rentang-tgl"><div class="chip-baris" style="margin:0">' + [['hari', 'Hari ini'], ['kemarin', 'Kemarin'], ['7', '7 hari'], ['30', '30 hari']].map(function (p) {
        var dari = p[0] === 'kemarin' ? Fmt.tambahHari(hari, -1) : p[0] === '7' ? Fmt.tambahHari(hari, -6) : p[0] === '30' ? Fmt.tambahHari(hari, -29) : hari, smp = p[0] === 'kemarin' ? dari : hari;
        return '<button class="chip-pilih' + (s.dari === dari && s.sampai === smp ? ' aktif' : '') + '" data-preset="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>' +
        '<input class="input" type="date" id="rwDari" value="' + s.dari + '" max="' + hari + '"><span class="redup">–</span><input class="input" type="date" id="rwSampai" value="' + s.sampai + '" max="' + hari + '"></div>'
        : '<button class="btn" data-aksi="cariNo">' + ik('search', 's') + 'Cari struk lama</button>') + '</div></div>';
  }
  function kpi(judul, nilai, ikon, ket, sorot, warna) {
    return '<div class="kartu kpi' + (sorot ? ' sorot' : '') + '"><div class="kpi-kepala"><span>' + judul + '</span><span class="kpi-ikon"' + (warna ? ' style="background:var(--' + warna + '-l);color:var(--' + warna + ')"' : '') + '>' + ik(ikon, 's') + '</span></div><div class="kpi-nilai" style="font-size:1.35rem' + (warna ? ';color:var(--' + warna + ')' : '') + '">' + nilai + '</div><div class="kpi-banding"><span>' + esc(ket) + '</span></div></div>';
  }
  function cocok(b, f) { return f === 'semua' || (f === 'lunas' && b[8] === 'lunas') || (f === 'void' && b[8] === 'void') || (f === 'retur' && b[10] > 0) || (f === 'tanda' && b[9]); }
  function chipStatus(b) {
    return (b[8] === 'void' ? '<span class="chip bahaya">' + ik('ban', 's') + 'Void</span>' : '') + (b[10] ? '<span class="chip info">' + ik('rotate-ccw', 's') + 'Retur ' + Fmt.rpRingkas(b[10]) + '</span>' : '') +
      (b[9] && owner() ? '<span class="chip ' + (b[11] ? '' : 'waspada') + '" title="' + esc(String(b[9]).split(',').map(function (t) { return CC.TANDA_LABEL[t] || t; }).join(' · ')) + '">' + ik(b[11] ? 'check' : 'flag', 's') + (b[11] ? 'Diperiksa' : 'Bertanda') + '</span>' : '') +
      (b[8] === 'lunas' && !b[10] && !(b[9] && owner()) ? '<span class="chip sukses">Lunas</span>' : '');
  }
  function gambarTabel(ctx, d) {
    var s = st(), q = s.q.trim().toLowerCase();
    var dasar = d.baris.filter(function (b) { return (!s.kasir || b[3] === s.kasir) && (!s.metode || b[6] === s.metode) && (!q || String(b[1]).toLowerCase().indexOf(q) > -1 || String(b[5]).toLowerCase().indexOf(q) > -1); });
    F.forEach(function (f) { var n = $('[data-n="' + f[0] + '"]', ctx.el); if (n) n.textContent = dasar.filter(function (b) { return cocok(b, f[0]); }).length; });
    $$('#rwF [data-f]', ctx.el).forEach(function (x) { x.classList.toggle('aktif', x.dataset.f === s.f); });
    var rows = dasar.filter(function (b) { return cocok(b, s.f); }), w = $('#rwTabel', ctx.el), maks = 400;
    if (!rows.length) { w.innerHTML = '<div class="kosong">' + ik('receipt-text') + (d.baris.length ? 'Tidak ada transaksi pada filter ini.' : 'Belum ada transaksi pada periode ini.') + '</div>'; return; }
    var multiHari = d.dari !== d.sampai;
    w.innerHTML = Rupa.html(function () { return '<div class="tabel-wadah sembunyi-hp-blok"><table class="tabel tabel-riwayat"><thead><tr><th>Waktu</th><th>No. struk</th><th>Kasir</th><th>Pelanggan · jenis</th><th>Metode</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>' +
      rows.slice(0, maks).map(function (b) {
        return '<tr data-trx="' + esc(b[0]) + '" class="' + (b[8] === 'void' ? 'baris-void' : '') + '"><td class="kecil" style="white-space:nowrap">' + esc(multiHari ? Fmt.tglJam(b[2]) : String(b[2]).slice(11)) + '</td><td class="kecil tebal">' + esc(b[1]) + '</td><td class="kecil">' + esc(b[3]) + '</td>' +
          '<td class="kecil">' + (b[5] ? esc(b[5]) : '<span class="redup">Umum</span>') + (b[4] !== 'Umum' ? '<div class="mini redup">' + esc(b[4]) + '</div>' : '') + '</td><td class="kecil">' + esc(CC.METODE_SEMUA[b[6]] || b[6]) + '</td>' +
          '<td class="num"><b' + (b[8] === 'void' ? ' style="text-decoration:line-through" class="redup"' : '') + '>' + Fmt.rp(b[7]) + '</b><div class="mini redup">' + Fmt.angka(b[12]) + ' item</div></td><td><div class="chip-sel">' + chipStatus(b) + '</div></td></tr>';
      }).join('') + '</tbody></table></div>'; }, function () { return '<div class="kartu-hp">' + rows.slice(0, maks).map(function (b) {
        return '<div class="kp-hp riwayat-hp' + (b[8] === 'void' ? ' baris-void' : '') + '" data-trx="' + esc(b[0]) + '"><div style="display:flex;justify-content:space-between;gap:8px"><div style="min-width:0"><b class="kecil">' + esc(b[1]) + '</b><div class="mini redup">' + esc(Fmt.tglJam(b[2])) + ' · ' + esc(b[3]) + '</div><div class="mini">' + esc(b[5] || 'Umum') + ' · ' + esc(CC.METODE_SEMUA[b[6]] || b[6]) + '</div></div>' +
          '<div style="text-align:right"><b' + (b[8] === 'void' ? ' style="text-decoration:line-through" class="redup"' : '') + '>' + Fmt.rp(b[7]) + '</b><div class="chip-sel" style="justify-content:flex-end;margin-top:4px">' + chipStatus(b) + '</div></div></div></div>';
      }).join('') + '</div>'; }) +
      (rows.length > maks ? '<p class="mini redup" style="margin-top:10px">Menampilkan ' + maks + ' dari ' + Fmt.angka(rows.length) + ' transaksi. Persempit dengan pencarian atau filter.</p>' : '');
  }

  /* ---------- Detail transaksi ---------- */
  Rw.buka = function (id, no) {
    var p = id ? { id: id } : { no: no };
    if (navigator.onLine === false && !Data.punya('riwayat.detail', p)) { Toast.galat('Rincian struk ini belum tersimpan di perangkat. Buka lagi saat online.'); return; }
    var m = Modal.buka({ judul: no ? String(no).toUpperCase() : 'Detail transaksi', laci: true, lebar: true, isi: '<div class="kerangka" style="height:320px"></div>' });
    Q('riwayat.detail', p).then(function (d) { if (m.el.isConnected) { m.tutup(); tampil(d); } }).catch(function (er) { m.tutup(); Toast.galat(er.message); });
  };
  function tampil(d) {
    var own = owner(), void_ = d.status === 'void', laba = own && d.hpp != null ? d.total - d.hpp - d.returNilai : null;
    var tandai = d.tandai.map(function (t) { return '<li>' + ik('flag', 's') + esc(CC.TANDA_LABEL[t] || t) + '</li>'; }).join('');
    var bisaRetur = d.hak.retur === true && d.baris.some(function (b) { return b.qty > b.retur; }), bisaVoid = d.hak.void === true;
    Modal.buka({
      judul: d.no, laci: true, lebar: true, kelas: 'modal-riwayat',
      isi: '<div class="rw-kepala"><div class="chip-sel">' + (void_ ? '<span class="chip bahaya">' + ik('ban', 's') + 'Dibatalkan</span>' : d.piutang && d.piutang.sisa > 0 ? '<span class="chip ' + (d.piutang.level === 'lewat' ? 'bahaya' : 'waspada') + '">' + ik('hand-coins', 's') + 'Piutang · sisa ' + Fmt.rp(d.piutang.sisa) + '</span>' : '<span class="chip sukses">' + ik('circle-check', 's') + 'Lunas</span>') + (d.returNilai ? '<span class="chip info">' + ik('rotate-ccw', 's') + 'Retur ' + Fmt.rp(d.returNilai) + '</span>' : '') +
        (d.tipe !== 'Umum' ? '<span class="chip">' + esc(d.tipe) + '</span>' : '') + '</div>' +
        '<div class="rw-meta"><div><small>Waktu</small><b>' + esc(Fmt.tglJam(d.waktu)) + '</b></div><div><small>Kasir</small><b>' + esc(d.kasir) + '</b></div><div><small>Pelanggan</small><b>' + esc(d.pelanggan || 'Umum') + '</b></div><div><small>Pembayaran</small><b>' + esc(CC.METODE_SEMUA[d.metode] || d.metode) + (d.ref_bayar ? ' · ' + esc(d.ref_bayar) : '') + '</b></div></div></div>' +
        (void_ ? '<div class="peringatan bahaya">' + ik('ban', 's') + '<div><b>Dibatalkan ' + esc(Fmt.tglJam(d.void_waktu)) + ' oleh ' + esc(d.void_oleh) + '</b><small>' + esc(d.alasan_void) + '</small></div></div>' : '') +
        (tandai && own ? '<div class="peringatan waspada"><div style="flex:1"><b>Ditandai server untuk diperiksa</b><ul class="daftar-tanda">' + tandai + '</ul>' + (d.diperiksa ? '<small>' + ik('check', 's') + ' Diperiksa: ' + esc(d.diperiksa) + '</small>' : '') + '</div>' +
          (d.diperiksa ? '' : '<button class="btn kecil" id="rwPeriksa">' + ik('check', 's') + 'Sudah diperiksa</button>') + '</div>' : '') +
        '<div class="tabel-wadah"><table class="tabel tabel-rinci"><thead><tr><th>Barang</th><th class="num">Jumlah</th><th class="num">Harga</th><th class="num">Subtotal</th>' + (own ? '<th class="num">HPP</th>' : '') + '</tr></thead><tbody>' +
        d.baris.map(function (b) {
          return '<tr><td><b class="kecil">' + esc(b.nama) + '</b>' + (b.batch.length ? '<div class="mini redup">' + b.batch.map(function (x) { return esc(x[0]) + (x[1] ? ' · ED ' + Fmt.tgl(x[1]) : ''); }).join(' / ') + '</div>' : '') +
            (b.aturan ? '<div class="mini">' + ik('pill', 's') + ' ' + esc(b.aturan) + '</div>' : '') + (b.catatan ? '<div class="mini redup">' + esc(b.catatan) + '</div>' : '') + (b.retur ? '<div class="mini" style="color:var(--info)">' + ik('rotate-ccw', 's') + ' Diretur ' + Fmt.angka(b.retur) + ' ' + esc(b.satuan) + '</div>' : '') + '</td>' +
            '<td class="num kecil">' + Fmt.angka(b.qty) + ' ' + esc(b.satuan) + '</td><td class="num kecil">' + Fmt.rp(b.harga) + (b.diskon ? '<div class="mini" style="color:var(--sukses)">−' + Fmt.rp(b.diskon) + '</div>' : '') + '</td>' +
            '<td class="num kecil"><b>' + Fmt.rp(b.subtotal - b.diskon) + '</b></td>' + (own ? '<td class="num mini redup">' + Fmt.rp(b.hpp) + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="rw-total"><div><span>Subtotal</span><b>' + Fmt.rp(d.subtotal) + '</b></div>' + (d.diskon ? '<div><span>Diskon</span><b>−' + Fmt.rp(d.diskon) + '</b></div>' : '') + (d.pajak ? '<div><span>Pajak</span><b>' + Fmt.rp(d.pajak) + '</b></div>' : '') +
        (d.biaya ? '<div><span>Biaya tambahan</span><b>' + Fmt.rp(d.biaya) + '</b></div>' : '') + '<div class="rt-besar"><span>Total</span><b>' + Fmt.rp(d.total) + '</b></div>' +
        (d.metode === 'tunai' ? '<div><span>Diterima · kembali</span><b>' + Fmt.rp(d.bayar) + ' · ' + Fmt.rp(d.kembali) + '</b></div>' : '') +
        (d.piutang ? '<div><span>Piutang · jatuh tempo ' + esc(Fmt.tgl(d.piutang.jatuh_tempo)) + '</span><b>' + esc(d.piutang.status) + '</b></div><div><span>Dibayar' + (d.piutang.retur ? ' · potong retur' : '') + '</span><b>' + Fmt.rp(d.piutang.dibayar) + (d.piutang.retur ? ' · ' + Fmt.rp(d.piutang.retur) : '') + '</b></div>' +
          '<div class="rt-besar"><span>Sisa piutang</span><b' + (d.piutang.sisa > 0 ? ' style="color:var(--waspada)"' : '') + '>' + Fmt.rp(d.piutang.sisa) + '</b></div>' +
          (d.piutang.sisa > 0 && own ? '<div><span></span><a class="tautan kecil" href="#/pelanggan/piutang?p=' + encodeURIComponent(d.piutang.pelanggan_id) + '">Catat pembayaran di Pelanggan › Piutang</a></div>' : '') : '') +
        (laba != null && !void_ ? '<div class="redup"><span>HPP · laba kotor</span><b>' + Fmt.rp(d.hpp) + ' · ' + Fmt.rp(laba) + '</b></div>' : '') + '</div>' +
        (d.resep ? '<div class="rw-blok"><h4>' + ik('stethoscope', 's') + ' Resep' + (d.resep.khusus ? ' <span class="chip bahaya" style="height:20px">Golongan khusus</span>' : '') + '</h4><div class="mini">Pasien <b>' + esc(d.resep.pasien) + '</b> · ' + esc(d.resep.hp || '') + '<br>' + esc(d.resep.alamat || '') + '<br>Dokter ' + esc(d.resep.dokter || '-') + (d.resep.no_resep ? ' · No. ' + esc(d.resep.no_resep) : '') + '</div></div>' : '') +
        (d.retur.length ? '<div class="rw-blok"><h4>' + ik('rotate-ccw', 's') + ' Riwayat retur</h4>' + d.retur.map(function (r) {
          return '<div class="mini" style="margin-bottom:6px"><b>' + esc(r.kode) + '</b> · ' + esc(Fmt.tglJam(r.tanggal)) + ' · ' + esc(r.pencatat) + ' · <b>' + Fmt.rp(r.nilai) + '</b> (' + (r.metode === 'laci' ? 'tunai laci' : 'non-tunai') + ')<br>' +
            r.baris.map(function (b) { return esc(b[0]) + ' ' + Fmt.angka(b[1]) + ' ' + esc(b[2]) + (b[3] ? '' : ' (rusak)'); }).join(', ') + '<br><span class="redup">' + esc(r.alasan) + '</span></div>';
        }).join('') + '</div>' : '') +
        (d.shift ? '<p class="mini redup" style="margin-top:10px">Shift ' + esc(d.shift.kasir) + ' · dibuka ' + esc(Fmt.tglJam(d.shift.buka)) + ' · ' + (d.shift.status === 'buka' ? 'masih buka' : 'sudah ditutup') + (d.perangkat ? ' · perangkat ' + esc(d.perangkat) : '') + '</p>' : ''),
      kaki: '<button class="btn" id="rwCetak">' + ik('printer', 's') + '<span class="sembunyi-hp">Cetak ulang</span></button><button class="btn" id="rwWa">' + ik('message-circle', 's') + '<span class="sembunyi-hp">WhatsApp</span></button>' +
        (void_ ? '' : '<button class="btn garis-p" id="rwRetur"' + (bisaRetur ? '' : ' disabled title="' + esc(d.hak.retur === true ? 'Semua barang sudah diretur.' : d.hak.retur) + '"') + '>' + ik('rotate-ccw', 's') + 'Retur</button>' +
          '<button class="btn bahaya" id="rwVoid"' + (bisaVoid ? '' : ' disabled title="' + esc(d.hak.void) + '"') + '>' + ik('ban', 's') + 'Batalkan</button>'),
      saatBuka: function (lp, m) {
        lp.querySelector('#rwCetak').onclick = function () { setelStruk().then(function (x) { Struk.cetak(Struk.penjualan(d.struk, x.set), x.kertas); }).catch(function (er) { Toast.galat(er.message); }); };
        lp.querySelector('#rwWa').onclick = function () { setelStruk().then(function (x) { window.open(Struk.waUrl(d.resep ? d.resep.hp : '', 'Struk ' + (x.set.toko.nama || '') + '\n' + Struk.teksWa(Struk.penjualan(d.struk, x.set))), '_blank', 'noopener'); }); };
        var bR = lp.querySelector('#rwRetur'); if (bR) bR.onclick = function () { m.tutup(); Retur.formJual(d, function (res) { setelahTulis(d.id); tawarNota(res); }, sesudahD(d.id)); };
        var bV = lp.querySelector('#rwVoid'); if (bV) bV.onclick = function () { m.tutup(); formVoid(d); };
        var bP = lp.querySelector('#rwPeriksa'); if (bP) bP.onclick = function () {
          if (!online()) return; Form.sibuk(bP, true, '');
          T('transaksi.periksa', { id: d.id }, { sesudah: sesudahD(d.id) }).then(function () { Toast.sukses('Ditandai sudah diperiksa.'); m.tutup(); setelahTulis(d.id, true); }).catch(function (er) { Form.sibuk(bP, false); Toast.galat(er.message); });
        };
        if (!bisaVoid && !void_ && d.hak.void !== true) lp.querySelector('.modal-kaki').insertAdjacentHTML('afterbegin', '<span class="mini redup kaki-info">' + ik('info', 's') + esc(d.hak.void) + '</span>');
      }
    });
  }
  function tawarNota(res) {
    Modal.buka({ judul: 'Retur tersimpan', isi: '<div class="sukses-bayar">' + ik('rotate-ccw', 'xl') + '<small>' + (res.potongPiutang ? 'Nilai retur' : 'Uang dikembalikan') + '</small><b>' + Fmt.rp(res.nilai) + '</b><span>' + esc(res.kode) + ' · ' + (res.potongPiutang ? 'memotong piutang ' + Fmt.rp(res.potongPiutang) + (res.uang ? ' · uang kembali ' + Fmt.rp(res.uang) : '') : res.metode === 'laci' ? 'tunai dari laci' : 'di luar laci') + '</span></div>',
      kaki: '<button class="btn" id="ntCetak">' + ik('printer', 's') + 'Cetak nota retur</button><button class="btn utama" data-tutup>Selesai</button>',
      saatBuka: function (lp) { lp.querySelector('#ntCetak').onclick = function () { setelStruk().then(function (x) { Struk.cetak(Retur.nota(res, x.set), x.kertas); }); }; } });
  }
  function setelahTulis(id, bukaLagi) {
    if (Router.kini && Router.kini.r.id === 'riwayat') Router.muatUlang();
    if (bukaLagi) setTimeout(function () { Rw.buka(id); }, 250);
  }
  function formVoid(d) {
    if (!online('transaksi.void')) return;
    var own = owner(), shiftTutup = d.shift && d.shift.status !== 'buka', tanyaLaci = own && shiftTutup && d.metode === 'tunai';
    Modal.buka({
      judul: 'Batalkan transaksi ' + d.no,
      isi: '<div class="peringatan bahaya">' + ik('triangle-alert', 's') + '<div><b>Total ' + Fmt.rp(d.total) + ' akan dibatalkan</b><small>Stok semua barang kembali ke batch asal, angka penjualan & shift dikoreksi. Tidak bisa diurungkan.</small></div></div>' +
        '<div class="medan" style="margin-top:12px"><label>Alasan pembatalan</label><input class="input" id="vdAlasan" list="vdL" maxlength="200" placeholder="Wajib diisi" autofocus><datalist id="vdL">' + ALASAN_VOID.map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist></div>' +
        (tanyaLaci ? '<div class="medan"><label>Uang tunai dikembalikan</label><select class="input" id="vdLaci"><option value="laci">Ambil dari laci shift yang sedang buka</option><option value="luar">Di luar laci (oleh Owner)</option></select></div>'
          : '<p class="mini redup">' + (d.metode === 'piutang' ? 'Piutang pelanggan ' + esc(d.pelanggan || '') + ' ikut dibatalkan (tidak ada uang yang dikembalikan).' : d.metode === 'tunai' ? (shiftTutup ? '' : 'Uang tunai ' + Fmt.rp(d.total) + ' dikembalikan dari laci shift ini.') : 'Dana ' + esc(CC.METODE[d.metode] || d.metode) + ' dikembalikan ke pelanggan di luar laci.') + '</p>') +
        '<pre class="galat-blok" id="vdGalat" hidden></pre>',
      kaki: '<button class="btn" data-tutup>Kembali</button><button class="btn bahaya" id="vdOk">' + ik('ban', 's') + 'Batalkan transaksi</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#vdOk').onclick = function () {
          if (!online('transaksi.void')) return;
          var btn = this, g = lp.querySelector('#vdGalat'), al = lp.querySelector('#vdAlasan').value.trim();
          if (al.length < 5) { g.textContent = 'Tulis alasan pembatalan (minimal 5 huruf).'; g.hidden = false; return; }
          Form.sibuk(btn, true, 'Membatalkan…');
          Antrean.tulis('transaksi.void', { id: d.id, alasan: al, kembali: tanyaLaci ? lp.querySelector('#vdLaci').value : '' }, { sesudah: sesudahD(d.id), modal: m, label: 'Batalkan ' + d.no, kembar: function (p) { return p.id === d.id; } }).then(function (res) {
            if (res.stok) Katalog.tambal(res.stok);
            m.tutup(); Toast.sukses('Transaksi ' + d.no + ' dibatalkan.' + (res.uang === 'laci' ? ' Uang ' + Fmt.rp(res.total) + ' keluar dari laci.' : ''));
            if (window.Kasir && Kasir.segarData) Kasir.segarData();
            setelahTulis(d.id, true);
          }).catch(function (er) { Form.sibuk(btn, false); g.textContent = er.message; g.hidden = false; });
        };
      }
    });
  }
})();
