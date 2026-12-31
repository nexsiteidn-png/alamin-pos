/* =====================================================================
 * ALAMIN POS — Kas & Bank (Owner) · Tahap 7
 * Buku kas apotek: saldo Kas (tunai di tangan Owner) & Bank, dihitung otomatis dari
 * setoran tutup shift, penjualan non-tunai, pengeluaran, bayar faktur PBF, pelunasan piutang,
 * dan pengembalian dana di luar laci — ditambah catatan manual (modal, prive, setor ke bank, …).
 * Entri otomatis diubah dari sumbernya; entri manual bisa dihapus di sini.
 * ===================================================================== */
(function () {
  var PERIODE = [['7', '7 hari'], ['30', '30 hari'], ['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['atur', 'Pilih tanggal']];
  var SUMBER = { shift: 'Tutup shift', laci: 'Laci kasir', pengeluaran: 'Pengeluaran', faktur: 'Faktur PBF', piutang: 'Piutang', manual: 'Manual', otomatis: 'Otomatis' };
  var TAUTAN = { shift: '#/kasir', pengeluaran: '#/pengeluaran', faktur: '#/supplier', piutang: '#/pelanggan/piutang' };
  function st() { return HST.kas = HST.kas || { per: '30', akun: '', dari: '', sampai: '', n: 100 }; }
  function online(aksi) { return Antrean.boleh(aksi); }                          // v1.15.0: dengan nama aksi = boleh juga saat offline (masuk antrean)
  function rentang(s) {
    var h = Fmt.hariIni();
    if (s.per === '7') return { dari: Fmt.tambahHari(h, -6), sampai: h };
    if (s.per === 'bulan') return { dari: h.slice(0, 8) + '01', sampai: h };
    if (s.per === 'lalu') { var awal = Fmt.tambahHari(h.slice(0, 8) + '01', -1); return { dari: awal.slice(0, 8) + '01', sampai: awal }; }
    if (s.per === 'atur' && s.dari && s.sampai) return { dari: s.dari, sampai: s.sampai };
    return { dari: Fmt.tambahHari(h, -29), sampai: h };
  }
  function param() { var s = st(), r = rentang(s); return { dari: r.dari, sampai: r.sampai, akun: s.akun }; }
  function chipAkun(a, nb) { return '<span class="chip-akun ' + a + '"' + (a === 'bank' && nb ? ' title="' + esc(nb) + '"' : '') + '>' + ik(a === 'bank' ? 'landmark' : 'wallet', 's') + (a === 'bank' ? 'Bank' : 'Kas') + '</span>'; }
  var PER_HAL = 100;

  Router.daftar('kas', {
    judul: 'Kas & Bank',
    muat: function () { return [['kas.data', param()]]; },
    render: function (ctx) {
      var s = st();
      if (navigator.onLine === false && !Data.ada('kas.data', param())) { ctx.el.innerHTML = '<div class="kartu kosong">' + ik('cloud-off') + '<h3>Buku kas periode ini belum tersimpan di perangkat</h3><p class="redup">Sambungkan internet sekali untuk memuatnya.</p></div>'; return; }
      return Q('kas.data', param()).then(function (d) {
        if (ctx.basi()) return;
        if (!d.siap) { gambarSiapkan(ctx, d); return; }
        var hari = d.hari, nb = d.bankNama;
        ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Kas & Bank</h1><p>Buku kas apotek sejak ' + esc(Fmt.tgl(d.mulai)) + '. Setoran shift, penjualan non-tunai, pengeluaran, bayar faktur & pelunasan piutang tercatat otomatis.</p></div>' +
          '<div class="aksi"><button class="btn" data-aksi="setelan">' + ik('settings', 's') + '<span class="sembunyi-hp">Saldo awal</span></button><button class="btn utama" data-aksi="catat">' + ik('plus', 's') + 'Catat kas</button></div></div>' +
          '<div class="grid g-3 g-kpi" style="margin-bottom:var(--gap)">' +
          '<div class="kartu kpi sorot"><div class="kpi-kepala"><span>Saldo kas (tunai)</span><span class="kpi-ikon">' + ik('wallet', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.4rem' + (d.kini.kas < 0 ? ';color:var(--bahaya)' : '') + '">' + Fmt.rp(d.kini.kas) + '</div><div class="kpi-banding"><span>Per hari ini</span></div></div>' +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Saldo bank</span><span class="kpi-ikon">' + ik('landmark', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.4rem' + (d.kini.bank < 0 ? ';color:var(--bahaya)' : '') + '">' + Fmt.rp(d.kini.bank) + '</div><div class="kpi-banding"><span>' + esc(nb) + ' · per hari ini</span></div></div>' +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Total kas + bank</span><span class="kpi-ikon">' + ik('banknote', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.4rem">' + Fmt.rp(d.kini.kas + d.kini.bank) + '</div><div class="kpi-banding"><span>Uang apotek di luar laci</span></div></div></div>' +
          '<div class="kartu"><div class="alat-baris"><div class="chip-baris" id="ksPer" style="margin:0">' + PERIODE.map(function (p) { return '<button class="chip-pilih' + (s.per === p[0] ? ' aktif' : '') + '" data-per="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>' +
          '<div class="segmen" id="ksAkun" style="margin-left:auto"><button data-a=""' + (!s.akun ? ' class="aktif"' : '') + '>Semua</button><button data-a="kas"' + (s.akun === 'kas' ? ' class="aktif"' : '') + '>Kas</button><button data-a="bank"' + (s.akun === 'bank' ? ' class="aktif"' : '') + '>Bank</button></div></div>' +
          (s.per === 'atur' ? '<div class="baris-2" style="max-width:420px;margin-top:8px"><div class="medan"><label>Dari</label><input class="input" type="date" id="ksDari" min="' + esc(d.mulai) + '" max="' + hari + '" value="' + esc(d.dari) + '"></div><div class="medan"><label>Sampai</label><input class="input" type="date" id="ksSampai" max="' + hari + '" value="' + esc(d.sampai) + '"></div></div>' : '') +
          '<div class="kas-ringkas">' + ['kas', 'bank'].filter(function (a) { return !s.akun || s.akun === a; }).map(function (a) {
            var t = d.total[a];
            return '<div class="kr-akun">' + chipAkun(a, nb) + '<div><small>Saldo ' + esc(Fmt.tgl(d.dari)) + '</small><b>' + Fmt.rp(d.awal[a]) + '</b></div><div><small>Masuk</small><b class="kr-masuk">+' + Fmt.rp(t.masuk) + '</b></div><div><small>Keluar</small><b class="kr-keluar">−' + Fmt.rp(t.keluar) + '</b></div><div><small>Saldo ' + esc(Fmt.tgl(d.sampai)) + '</small><b>' + Fmt.rp(d.akhir[a]) + '</b></div></div>';
          }).join('') + '</div>' +
          '<div id="ksTabel"></div>' + (d.terpotong ? '<p class="mini redup">Menampilkan 1.500 entri terbaru. Persempit periode untuk melihat semuanya.</p>' : '') +
          '<p class="mini redup" style="margin-top:10px">' + ik('info', 's') + ' Entri otomatis (ikon gembok) diubah dari sumbernya. Untuk mengoreksi saldo, gunakan <b>Catat kas</b> (mis. “Lain-lain” dengan keterangan).</p></div>';
        var t = $('#ksTabel', ctx.el), Bsemua = d.baris, B = Bsemua.slice(0, s.n || PER_HAL);
        t.innerHTML = B.length ? '<div class="tabel-wadah sembunyi-hp-blok"><table class="tabel tabel-kas"><thead><tr><th>Tanggal</th><th>Akun</th><th>Keterangan</th><th class="num">Masuk</th><th class="num">Keluar</th><th class="num">Saldo</th><th></th></tr></thead><tbody>' + B.map(function (e) {
          var tau = TAUTAN[e[7]];
          return '<tr><td class="kecil">' + esc(Fmt.tgl(e[0])) + '</td><td>' + chipAkun(e[1], nb) + '</td><td><b class="kecil">' + esc(e[3]) + '</b>' + (e[5] ? '<div class="mini redup">' + esc(e[5]) + '</div>' : '') + '<div class="mini redup">' + (e[9] ? ik('pencil', 's') : ik('lock', 's')) + ' ' + esc(SUMBER[e[7]] || e[7]) + '</div></td>' +
            '<td class="num kr-masuk">' + (e[2] === 'masuk' ? Fmt.rp(e[4]) : '') + '</td><td class="num kr-keluar">' + (e[2] === 'keluar' ? Fmt.rp(e[4]) : '') + '</td><td class="num kecil"><b>' + Fmt.rp(e[10]) + '</b></td>' +
            '<td class="num">' + (e[9] ? '<button class="btn kecil ikon hantu" data-hapus="' + esc(e[8]) + '" title="Hapus entri manual">' + ik('trash-2', 's') + '</button>' : tau ? '<a class="btn kecil ikon hantu" href="' + tau + '" title="Buka sumber">' + ik('arrow-up-right', 's') + '</a>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div><div class="kartu-hp">' + B.map(function (e) {
          return '<div class="kp-hp"><div style="display:flex;justify-content:space-between;gap:8px"><div style="min-width:0"><b class="kecil">' + esc(e[3]) + '</b><div class="mini redup">' + esc(Fmt.tgl(e[0])) + (e[5] ? ' · ' + esc(e[5]) : '') + '</div><div style="margin-top:4px">' + chipAkun(e[1], nb) + '</div></div>' +
            '<div style="text-align:right"><b class="' + (e[2] === 'masuk' ? 'kr-masuk' : 'kr-keluar') + '">' + (e[2] === 'masuk' ? '+' : '−') + Fmt.rp(e[4]) + '</b><div class="mini redup">saldo ' + Fmt.rp(e[10]) + '</div>' +
            (e[9] ? '<button class="btn kecil hantu" data-hapus="' + esc(e[8]) + '" style="margin-top:4px">' + ik('trash-2', 's') + '</button>' : '') + '</div></div></div>';
        }).join('') + '</div>' + (Bsemua.length > B.length ? '<div style="text-align:center;margin-top:12px"><button class="btn" data-aksi="lagi">Tampilkan lebih banyak (' + (Bsemua.length - B.length) + ')</button></div>' : '') : '<div class="kosong">' + ik('wallet') + 'Belum ada arus kas pada periode ini.</div>';
        ctx.aksi('lagi', function () { s.n = (s.n || PER_HAL) + PER_HAL; Router.segarkanDiam ? Router.segarkanDiam() : Router.muatUlang(); });
        ctx.on('click', '[data-per]', function (e, b) { s.per = b.dataset.per; s.n = PER_HAL; if (s.per === 'atur' && !s.dari) { s.dari = d.dari; s.sampai = d.sampai; } Router.muatUlang(); });
        ctx.on('click', '[data-a]', function (e, b) { s.akun = b.dataset.a; Router.muatUlang(); });
        var fd = $('#ksDari', ctx.el), fs = $('#ksSampai', ctx.el);
        if (fd) [fd, fs].forEach(function (x) { x.onchange = function () { if (fd.value && fs.value && fd.value <= fs.value) { s.dari = fd.value; s.sampai = fs.value; Router.muatUlang(); } }; });
        ctx.aksi('catat', function () { formCatat(d); });
        ctx.aksi('setelan', function () { formSetelan(d); });
        ctx.on('click', '[data-hapus]', function (e, b) {
          Modal.konfirmasi({ judul: 'Hapus entri kas?', pesan: 'Entri manual ini (dan pasangannya bila pindah kas ⇄ bank) dihapus. Saldo dihitung ulang.', ya: 'Hapus', bahaya: true }).then(function (ya) {
            if (!ya || !online()) return;
            T('kas.hapus', { id: b.dataset.hapus }, { sesudah: [['kas.data', param()]] }).then(function () { Toast.sukses('Entri dihapus.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); });
          });
        });
      });
    }
  });

  function isiSetelan(d) {
    var h = Fmt.hariIni();
    return '<form id="fKs" autocomplete="off"><div class="baris-2"><div class="medan"><label>Buku kas mulai tanggal</label><input class="input" name="mulai" type="date" max="' + h + '" value="' + esc(d.mulai || h.slice(0, 8) + '01') + '"><div class="bantu">Transaksi sebelum tanggal ini tidak dihitung.</div></div>' +
      '<div class="medan"><label>Nama rekening bank</label><input class="input" name="bank_nama" maxlength="60" value="' + esc(d.bankNama && d.bankNama !== 'Rekening bank' ? d.bankNama : '') + '" placeholder="mis. BCA 123-456-7890"></div></div>' +
      '<div class="baris-2"><div class="medan"><label>Saldo kas (tunai) pada tanggal itu</label><input class="input angka" name="saldo_kas" type="number" min="0" inputmode="numeric" value="' + (d.saldoAwal ? d.saldoAwal.kas : '') + '" placeholder="0"><div class="bantu">Uang tunai apotek di luar laci kasir.</div></div>' +
      '<div class="medan"><label>Saldo rekening bank pada tanggal itu</label><input class="input angka" name="saldo_bank" type="number" inputmode="numeric" value="' + (d.saldoAwal ? d.saldoAwal.bank : '') + '" placeholder="0"><div class="bantu">Lihat mutasi rekening / m-banking.</div></div></div></form>';
  }
  function kirimSetelan(lp, btn, setelah) {
    if (!online()) return;
    var f = lp.querySelector('#fKs'), v = Form.nilai(f); Form.sibuk(btn, true); Form.galat(f, {});
    T('kas.setelan', v, { sesudah: [['kas.data', param()]] }).then(function () { Toast.sukses('Buku kas siap.'); setelah(); Router.muatUlang(); })
      .catch(function (er) { Form.sibuk(btn, false); if (er.fields) Form.galat(f, er.fields); Toast.galat(er.message); });
  }
  function gambarSiapkan(ctx, d) {
    ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Kas & Bank</h1><p>Siapkan buku kas sekali: tanggal mulai dan saldo awal. Setelah itu saldo kas & bank dihitung otomatis.</p></div></div>' +
      '<div class="kartu" style="max-width:720px"><div class="kas-alur">' +
      [['wallet', 'Kas', 'Setoran tutup shift, pelunasan piutang tunai, pengeluaran & bayar faktur tunai'], ['landmark', 'Bank', 'QRIS/transfer/kartu dari penjualan, pelunasan transfer, bayar faktur transfer'], ['pencil', 'Manual', 'Modal pemilik, prive, setor tunai ke bank, biaya admin, dll.']]
        .map(function (x) { return '<div>' + ik(x[0]) + '<b>' + x[1] + '</b><small>' + x[2] + '</small></div>'; }).join('') + '</div>' +
      isiSetelan(d) + '<div style="display:flex;justify-content:flex-end"><button class="btn utama" id="ksMulai">' + ik('check', 's') + 'Mulai buku kas</button></div></div>';
    $('#ksMulai', ctx.el).onclick = function () { kirimSetelan(ctx.el, this, function () { }); };
  }
  function formSetelan(d) {
    Modal.buka({
      judul: 'Saldo awal buku kas', laci: true,
      isi: '<div class="panduan kecil" style="margin-bottom:12px">' + ik('info', 's') + ' Mengubah tanggal mulai atau saldo awal akan menghitung ulang semua saldo. Entri manual tidak ikut terhapus.</div>' + isiSetelan(d),
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="ksOk">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) { lp.querySelector('#ksOk').onclick = function () { kirimSetelan(lp, this, function () { m.tutup(); }); }; }
    });
  }
  function formCatat(d) {
    if (!online('kas.simpan')) return;
    var jenis = 'masuk', akun = 'kas';
    Modal.buka({
      judul: 'Catat kas', laci: true,
      isi: '<div class="segmen penuh" id="kcJenis"><button type="button" data-j="masuk" class="aktif">' + ik('arrow-down-to-line', 's') + 'Masuk</button><button type="button" data-j="keluar">' + ik('arrow-up-from-line', 's') + 'Keluar</button><button type="button" data-j="pindah">' + ik('move', 's') + 'Pindah kas ⇄ bank</button></div>' +
        '<form id="fKc" autocomplete="off" style="margin-top:14px"><div id="kcAkun"></div>' +
        '<div class="baris-2"><div class="medan"><label>Tanggal</label><input class="input" name="tanggal" type="date" min="' + esc(d.mulai) + '" max="' + d.hari + '" value="' + d.hari + '"></div><div class="medan"><label>Nominal (Rp)</label><input class="input angka" name="nominal" type="number" min="1" inputmode="numeric"></div></div>' +
        '<div class="medan"><label>Keterangan</label><input class="input" name="keterangan" maxlength="200" placeholder="mis. setoran modal awal bulan"></div></form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="kcOk">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        var wA = lp.querySelector('#kcAkun'), f = lp.querySelector('#fKc');
        function gambar() {
          $$('#kcJenis [data-j]', lp).forEach(function (b) { b.classList.toggle('aktif', b.dataset.j === jenis); });
          wA.innerHTML = jenis === 'pindah'
            ? '<div class="medan"><label>Arah</label><select class="input" name="arah"><option value="kas_ke_bank">Setor tunai: Kas → ' + esc(d.bankNama) + '</option><option value="bank_ke_kas">Tarik tunai: ' + esc(d.bankNama) + ' → Kas</option></select></div>'
            : '<div class="baris-2"><div class="medan"><label>Akun</label><select class="input" name="akun"><option value="kas"' + (akun === 'kas' ? ' selected' : '') + '>Kas (tunai)</option><option value="bank"' + (akun === 'bank' ? ' selected' : '') + '>' + esc(d.bankNama) + '</option></select></div>' +
              '<div class="medan"><label>Kategori</label><select class="input" name="kategori">' + d.kategori[jenis].map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') + '</select></div></div>';
          var a = wA.querySelector('[name=akun]'); if (a) a.onchange = function () { akun = a.value; };
        }
        lp.querySelector('#kcJenis').onclick = function (e) { var b = e.target.closest('[data-j]'); if (b) { jenis = b.dataset.j; gambar(); } };
        gambar();
        lp.querySelector('#kcOk').onclick = function () {
          if (!online('kas.simpan')) return;
          var btn = this, v = Form.nilai(f); v.jenis = jenis; v.client_id = 'kb-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          Form.sibuk(btn, true); Form.galat(f, {});
          Antrean.tulis('kas.simpan', v, { sesudah: [['kas.data', param()]], modal: m, label: (jenis === 'pindah' ? 'Pindah kas/bank ' : 'Kas ' + jenis + ' ') + Fmt.rp(+v.nominal || 0) }).then(function () { m.tutup(); Toast.sukses('Tercatat di buku kas.'); Router.muatUlang(); })
            .catch(function (er) { Form.sibuk(btn, false); if (er.fields) Form.galat(f, er.fields); Toast.galat(er.message); });
        };
      }
    });
  }
})();
