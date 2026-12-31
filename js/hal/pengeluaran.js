/* =====================================================================
 * ALAMIN POS — Pengeluaran Operasional (Owner) · Tahap 4
 * Biaya harian/bulanan (gaji, sewa, listrik, kantong obat, …) untuk menghitung laba bersih.
 * v1.10.0: pembayaran faktur PBF ikut tampil & dijumlah (dari Bayar_Faktur), tanpa mengurangi laba lagi karena modalnya sudah masuk HPP.
 * Biaya dari kas laci kasir otomatis tercatat & terkunci (dikelola lewat shift).
 * ===================================================================== */
(function () {
  var WARNA = ['#F97316', '#0EA5E9', '#22C55E', '#A855F7', '#EAB308', '#EF4444', '#14B8A6', '#64748B', '#EC4899', '#8B5CF6', '#84CC16', '#F59E0B'];
  function st() { var h = Fmt.hariIni(); return HST.pengeluaran = HST.pengeluaran || { dari: h.slice(0, 8) + '01', sampai: h, kat: '' }; }
  function online(aksi) { return Antrean.boleh(aksi); }                          // v1.15.0: dengan nama aksi = boleh juga saat offline (masuk antrean)
  function akhirBulan(t) { var d = new Date(t.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); }

  Router.daftar('pengeluaran', {
    judul: 'Pengeluaran',
    muat: function () { var s = st(); return [['pengeluaran.list', { dari: s.dari, sampai: s.sampai }]]; },
    render: function (ctx) {
      var s = st(), hari = Fmt.hariIni(), p = { dari: s.dari, sampai: s.sampai };
      if (navigator.onLine === false && !Data.ada('pengeluaran.list', p)) { ctx.el.innerHTML = '<div class="kartu kosong">' + ik('cloud-off') + '<h3>Data pengeluaran periode ini belum tersimpan di perangkat</h3><p class="redup">Sambungkan internet sekali untuk memuatnya.</p></div>'; return; }
      return Q('pengeluaran.list', p).then(function (d) {
        if (ctx.basi()) return;
        var bln = hari.slice(0, 8) + '01', blnLaluAwal = Fmt.tambahHari(bln, -1).slice(0, 8) + '01';
        var PRESET = [['ini', 'Bulan ini', bln, hari], ['lalu', 'Bulan lalu', blnLaluAwal, akhirBulan(blnLaluAwal)], ['30', '30 hari', Fmt.tambahHari(hari, -29), hari], ['tahun', 'Tahun ini', hari.slice(0, 5) + '01-01', hari]];
        var warna = { 'Pembayaran Faktur PBF': '#0F766E' }; d.kategori.forEach(function (k, i) { warna[k] = WARNA[i % WARNA.length]; });
        var laci = d.pengeluaran.filter(function (x) { return x.laci; }).reduce(function (a, x) { return a + x.nominal; }, 0), terbesar = d.perKategori[0], ops = d.operasional === undefined ? d.total : d.operasional;
        ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Pengeluaran</h1><p>Biaya operasional apotek dan pembayaran faktur ke PBF.</p></div>' +
          '<div class="aksi"><div class="rentang-tgl"><div class="chip-baris" style="margin:0">' + PRESET.map(function (x) { return '<button class="chip-pilih' + (s.dari === x[2] && s.sampai === x[3] ? ' aktif' : '') + '" data-pre="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
          '<input class="input" type="date" id="pgDari" value="' + s.dari + '" max="' + hari + '"><span class="redup">–</span><input class="input" type="date" id="pgSampai" value="' + s.sampai + '" max="' + hari + '"></div>' +
          '<button class="btn utama" data-aksi="baru">' + ik('plus', 's') + 'Catat pengeluaran</button></div></div>' +
          (d.faktur ? '<div class="panduan kecil" style="margin-bottom:var(--gap)">' + ik('info', 's') + ' Pembayaran faktur ke PBF masuk otomatis dari menu <a href="#/supplier">Supplier</a> dan ikut dihitung di total. Laba bersih tidak dipotong lagi, karena modal obat sudah dihitung saat obat terjual.</div>' : '') +
          '<div class="grid g-4 g-kpi" style="margin-bottom:var(--gap)">' +
          '<div class="kartu kpi sorot"><div class="kpi-kepala"><span>Total pengeluaran</span><span class="kpi-ikon">' + ik('receipt', 's') + '</span></div><div class="kpi-nilai">' + Fmt.rp(d.total) + '</div><div class="kpi-banding">' + naikTurun(d.persen, true) + '<span>vs periode sebelumnya (' + Fmt.rpRingkas(d.totalLalu) + ')</span></div></div>' +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Operasional</span><span class="kpi-ikon">' + ik('wallet', 's') + '</span></div><div class="kpi-nilai">' + Fmt.rp(ops) + '</div><div class="kpi-banding"><span>Mengurangi laba · ' + Fmt.rpRingkas(ops / Math.max(1, d.rentang.hari)) + ' per hari</span></div></div>' +
          (d.faktur !== undefined && Sesi.bisa('pembelian') ? '<div class="kartu kpi"><div class="kpi-kepala"><span>Pembayaran faktur PBF</span><span class="kpi-ikon">' + ik('truck', 's') + '</span></div><div class="kpi-nilai">' + Fmt.rp(d.faktur) + '</div><div class="kpi-banding"><span>Belanja stok, tidak memotong laba lagi</span></div></div>' :
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Kategori terbesar</span><span class="kpi-ikon">' + ik('chart-pie', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.2rem">' + esc(terbesar ? terbesar.kategori : '—') + '</div><div class="kpi-banding"><span>' + (terbesar ? Fmt.rp(terbesar.nominal) : 'Belum ada data') + '</span></div></div>') +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Dari kas laci kasir</span><span class="kpi-ikon">' + ik('wallet', 's') + '</span></div><div class="kpi-nilai">' + Fmt.rp(laci) + '</div><div class="kpi-banding"><span>Tercatat otomatis dari shift</span></div></div></div>' +
          '<div class="grid g-pengeluaran"><div class="kartu"><h3 class="judul-kartu">Per kategori</h3>' + (d.perKategori.length ? '<div class="batang-kat">' + d.perKategori.map(function (x) {
            var pr = Math.round(x.nominal / Math.max(1, d.total) * 1000) / 10;
            return '<button class="bk-i' + (s.kat === x.kategori ? ' aktif' : '') + '" data-kat="' + esc(x.kategori) + '"><div class="bk-atas"><span><i class="titik" style="color:' + (warna[x.kategori] || '#999') + '"></i>' + esc(x.kategori) + '</span><b>' + Fmt.rp(x.nominal) + '</b></div><div class="bk-bar"><i style="width:' + pr + '%;background:' + (warna[x.kategori] || '#999') + '"></i></div><small class="redup">' + String(pr).replace('.', ',') + '%</small></button>';
          }).join('') + '</div>' : '<div class="kosong">' + ik('chart-pie') + 'Belum ada pengeluaran.</div>') + '</div>' +
          '<div class="kartu"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px"><h3 class="judul-kartu" style="margin:0">Daftar pengeluaran' + (s.kat ? ' · ' + esc(s.kat) : '') + '</h3>' + (s.kat ? '<button class="btn kecil" data-kat="">Semua kategori</button>' : '') + '</div><div id="pgDaftar"></div></div></div>';
        var TT = Antrean.tertunda('pengeluaran.simpan', 'pengeluaran.hapus');              // v1.17.0: yang sedang disimpan langsung terlihat
        var rows = d.pengeluaran.filter(function (x) { return !TT.hapus[x.id]; }).map(function (x) { var u = TT.ubah[x.id]; return u ? Object.assign({}, x, { tanggal: u.tanggal, kategori: u.kategori, nominal: +u.nominal || 0, keterangan: u.keterangan, metode: u.metode, simpan: 1 }) : x; }).filter(function (x) { return !s.kat || x.kategori === s.kat; }), w = $('#pgDaftar', ctx.el);
        var tunda = TT.baru.map(function (i) { return '<div class="daftar-i">' + Antrean.tanda(i) + '<div class="tengah"><b class="kecil">' + esc(i.payload.kategori) + '</b><small>' + esc(i.payload.keterangan || Fmt.tgl(i.payload.tanggal)) + '</small></div><b class="kecil">' + Fmt.rp(i.payload.nominal) + '</b></div>'; }).join('');   // v1.7.0: dicatat offline
        w.innerHTML = tunda + (rows.length ? '<div class="daftar">' + rows.map(function (x) {
          return '<div class="daftar-i pg-i" data-id="' + esc(x.id) + '"' + (x.laci ? '' : ' style="cursor:pointer"') + '><span class="pg-titik" style="background:' + (warna[x.kategori] || '#999') + '"></span><div class="tengah"><b class="kecil">' + esc(x.kategori) + '</b>' + (x.simpan ? ' ' + Antrean.tanda({ latar: 1 }) : '') + '<small>' + esc(Fmt.tgl(x.tanggal)) + ' · ' + esc(x.keterangan || '-') + '</small><small class="redup">' + esc(x.metode) + ' · ' + esc(x.pencatat) + (x.laci ? ' · ' + ik('lock', 's') + ' dari kas laci' : x.faktur ? ' · ' + ik('truck', 's') + ' dari menu Supplier' : '') + '</small></div><b class="kecil">' + Fmt.rp(x.nominal) + '</b></div>';
        }).join('') + '</div>' : '<div class="kosong">' + ik('receipt') + 'Tidak ada pengeluaran pada periode ini.</div>');
        ctx.on('click', '[data-pre]', function (e, t) { var x = PRESET.filter(function (y) { return y[0] === t.dataset.pre; })[0]; s.dari = x[2]; s.sampai = x[3]; Router.tampilkan(); });
        ctx.on('change', '#pgDari', function (e, t) { s.dari = t.value; if (s.sampai < s.dari) s.sampai = s.dari; Router.tampilkan(); });
        ctx.on('change', '#pgSampai', function (e, t) { s.sampai = t.value; Router.tampilkan(); });
        ctx.on('click', '[data-kat]', function (e, t) { s.kat = s.kat === t.dataset.kat ? '' : t.dataset.kat; Router.tampilkan(); });
        ctx.on('click', '.pg-i', function (e, t) { var x = d.pengeluaran.filter(function (y) { return y.id === t.dataset.id; })[0]; if (x && x.faktur) { location.hash = '#/supplier?id=' + encodeURIComponent(x.faktur); return; } if (x && x.laci) { Toast.info('Pengeluaran dari kas laci diatur lewat ringkasan shift di layar Kasir.'); return; } if (x) form(x, d); });
        ctx.aksi('baru', function () { form(null, d); });
      });
    }
  });

  function form(x, d) {
    Modal.buka({
      judul: x ? 'Ubah pengeluaran' : 'Catat pengeluaran', laci: true,
      isi: '<form id="fPg"><div class="baris-2"><div class="medan"><label>Tanggal</label><input class="input" type="date" name="tanggal" max="' + Fmt.hariIni() + '" value="' + esc(x ? x.tanggal : Fmt.hariIni()) + '"></div>' +
        '<div class="medan"><label>Nominal (Rp)</label><input class="input angka" type="number" name="nominal" min="1" step="500" value="' + (x ? x.nominal : '') + '" autofocus></div></div>' +
        '<div class="medan"><label>Kategori</label><div class="chip-baris pilih-kat">' + d.kategori.map(function (k) { return '<label class="chip-radio"><input type="radio" name="kategori" value="' + esc(k) + '"' + (x && x.kategori === k ? ' checked' : '') + '><span>' + esc(k) + '</span></label>'; }).join('') + '</div></div>' +
        '<div class="baris-2"><div class="medan"><label>Keterangan</label><input class="input" name="keterangan" maxlength="200" value="' + esc(x ? x.keterangan : '') + '" placeholder="mis. Token listrik Desember"></div>' +
        '<div class="medan"><label>Dibayar dengan</label><select class="input" name="metode">' + d.metode.map(function (m) { return '<option' + (x && x.metode === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select></div></div></form>',
      kaki: (x && Sesi.me.peran === 'owner' ? '<button class="btn hantu bahaya-teks" id="pgHapus" style="margin-right:auto">' + ik('trash-2', 's') + 'Hapus</button>' : '') + '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="pgOk">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        var s = st(), muat = [['pengeluaran.list', { dari: s.dari, sampai: s.sampai }]];
        lp.querySelector('#pgOk').onclick = function () {
          if (!online('pengeluaran.simpan')) return; var btn = this, fm = lp.querySelector('#fPg'), v = Form.nilai(fm);
          v.kategori = (fm.querySelector('[name=kategori]:checked') || {}).value || ''; if (x) v.id = x.id;
          Form.sibuk(btn, true);
          var g = {}; if (!(+v.nominal > 0)) g.nominal = 'Isi nominal.'; if (!v.kategori) Toast.galat('Pilih kategori.'); if (v.kategori === 'Lain-lain' && !v.keterangan.trim()) g.keterangan = 'Tulis keterangan.';
          if (Object.keys(g).length || !v.kategori) { Form.sibuk(btn, false); Form.galat(fm, g); return; }
          Antrean.tulis('pengeluaran.simpan', v, { sesudah: muat, modal: m, latar: true, label: (x ? 'Ubah pengeluaran ' : 'Pengeluaran ') + v.kategori + ' ' + Fmt.rp(v.nominal), pesanOk: function () { return 'Pengeluaran tersimpan.'; } }).then(function () { m.tutup(); Toast.sukses('Pengeluaran tersimpan.'); Router.muatUlang(); })
            .catch(function (er) { Form.sibuk(btn, false); Form.galat(fm, er.fields); if (!er.fields || er.fields.kategori) Toast.galat(er.message); });
        };
        var h = lp.querySelector('#pgHapus'); if (h) h.onclick = function () {
          Modal.konfirmasi({ judul: 'Hapus pengeluaran?', pesan: x.kategori + ' ' + Fmt.rp(x.nominal) + ' akan dihapus.', ya: 'Hapus', bahaya: true }).then(function (ya) {
            if (!ya || !online('pengeluaran.hapus')) return;
            Antrean.tulis('pengeluaran.hapus', { id: x.id }, { sesudah: muat, modal: m, latar: true, pesanOk: function () { return 'Pengeluaran dihapus.'; }, label: 'Hapus pengeluaran ' + x.kategori + ' ' + Fmt.rp(x.nominal), kembar: function (p) { return p.id === x.id; } }).then(function () { m.tutup(); Toast.sukses('Pengeluaran dihapus.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); });
          });
        };
      }
    });
  }
})();
