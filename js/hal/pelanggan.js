/* =====================================================================
 * ALAMIN POS — Pelanggan (Owner & Kasir) · Tahap 4
 * Kontak, kategori (Umum/Member/Pasien Resep/Klinik/Grosir), jumlah kunjungan & total belanja,
 * riwayat transaksi. Kasir boleh menambah & mengubah; menghapus hanya Owner.
 * Tahap 7 (Owner): tab Piutang — daftar bon per struk & per pelanggan, catat pelunasan, ubah jatuh tempo.
 * ===================================================================== */
(function () {
  function st() { return HST.pelanggan = HST.pelanggan || { q: '', kat: '', urut: 'terakhir', nonaktif: false }; }
  function owner() { return Sesi.me && Sesi.me.peran === 'owner'; }
  function piutangOk() { return Sesi.bisa('piutang'); }                       // v1.7.0: Owner atau kasir berizin piutang
  function online(aksi) { return Antrean.boleh(aksi); }                          // v1.15.0: dengan nama aksi = boleh juga saat offline (masuk antrean)
  function inisial(n) { var k = String(n || '?').replace(/^(apt|dr|drg|ny|tn|bpk|ibu)\.?\s+/i, '').trim().split(/\s+/); return ((k[0] || '?')[0] + (k[1] ? k[1][0] : '')).toUpperCase(); }
  function waLink(hp) { var d = String(hp || '').replace(/\D/g, ''); if (!d) return ''; if (d.indexOf('0') === 0) d = '62' + d.slice(1); return 'https://wa.me/' + d; }

  function navTab(aktif, nPiutang) {
    if (!piutangOk()) return '';
    return '<nav class="tab-bar">' + [['', 'Daftar pelanggan', 'users'], ['piutang', 'Piutang', 'hand-coins']].map(function (t) {
      return '<a href="#/pelanggan' + (t[0] ? '/' + t[0] : '') + '" class="' + (t[0] === aktif ? 'aktif' : '') + '">' + ik(t[2], 's') + '<span>' + t[1] + '</span>' + (t[0] === 'piutang' && nPiutang ? '<span class="lencana statis">' + nPiutang + '</span>' : '') + '</a>';
    }).join('') + '</nav>';
  }
  function chipKat(k) { return '<span class="chip' + (k === 'Member' ? ' p' : k === 'Pasien Resep' ? ' info' : (window.CC && CC.KAT_HARGA || ['Klinik / Instansi', 'Grosir / Toko Obat']).indexOf(k) > -1 ? ' sukses' : '') + '" style="height:22px">' + esc(k) + '</span>'; }

  Router.daftar('pelanggan', {
    judul: 'Pelanggan',
    muat: function (q) { return [['pelanggan.list', {}]]; },
    muatLuring: function () { return Sesi.bisa('piutang') ? [['piutang.list', { status: 'terbuka', pelanggan_id: '' }]] : []; },
    render: function (ctx) {
      var s = st(), own = owner();
      if (piutangOk() && ctx.sub === 'piutang') return tabPiutang(ctx);
      if (navigator.onLine === false && !Data.punya('pelanggan.list', {})) { ctx.el.innerHTML = '<div class="kartu kosong">' + ik('cloud-off') + '<h3>Daftar pelanggan belum tersimpan di perangkat</h3><p class="redup">Sambungkan internet sekali untuk memuatnya.</p></div>'; return; }
      return Q('pelanggan.list', {}).then(function (d) {
        if (ctx.basi()) return;
        var hari = Fmt.hariIni(), batas = Fmt.tambahHari(hari, -30), aktif = d.pelanggan.filter(function (p) { return p.aktif; });
        var k = { n: aktif.length, baru: aktif.filter(function (p) { return String(p.terakhir).slice(0, 10) >= batas; }).length, member: aktif.filter(function (p) { return p.kategori === 'Member'; }).length,
          belanja: aktif.reduce(function (a, p) { return a + p.belanja; }, 0) };
        var TT = Antrean.tertunda('pelanggan.simpan', 'pelanggan.hapus');                  // v1.17.0: yang sedang disimpan langsung terlihat
        var semua = TT.baru.map(function (i) { var v = i.payload; return { id: '', nama: v.nama, hp: v.hp || '', kategori: v.kategori || 'Umum', catatan: v.catatan || '', wa: !!v.wa, aktif: true, terakhir: '', n: 0, belanja: 0, antre: i }; })
          .concat(d.pelanggan.filter(function (p) { return !TT.hapus[p.id]; }).map(function (p) { var u = TT.ubah[p.id]; return u ? Object.assign({}, p, { nama: u.nama, hp: u.hp || '', catatan: u.catatan || '', wa: !!u.wa, kategori: own && u.kategori ? u.kategori : p.kategori, aktif: u.aktif === undefined ? p.aktif : !!u.aktif, antre: { latar: 1 } }) : p; }));
        ctx.el.innerHTML = Router.duaHalaman('pelanggan') + '<div class="kepala-hal"><div><h1>Pelanggan</h1><p>Kontak pelanggan & pasien, riwayat belanja, dan izin kirim WhatsApp. Pelanggan baru juga bisa ditambahkan langsung dari layar Kasir.</p></div>' +
          '<div class="aksi"><button class="btn utama" data-aksi="baru">' + ik('user-plus', 's') + 'Tambah pelanggan</button></div></div>' +
          '<div class="grid g-4 g-kpi" style="margin-bottom:var(--gap)">' +
          '<div class="kartu kpi sorot"><div class="kpi-kepala"><span>Pelanggan aktif</span><span class="kpi-ikon">' + ik('users', 's') + '</span></div><div class="kpi-nilai">' + Fmt.angka(k.n) + '</div><div class="kpi-banding"><span>Terdaftar</span></div></div>' +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Belanja 30 hari terakhir</span><span class="kpi-ikon">' + ik('calendar', 's') + '</span></div><div class="kpi-nilai">' + Fmt.angka(k.baru) + '</div><div class="kpi-banding"><span>Pelanggan kembali</span></div></div>' +
          (piutangOk() && d.piutang ? '<a class="kartu kpi" href="#/pelanggan/piutang"><div class="kpi-kepala"><span>Piutang belum dibayar</span><span class="kpi-ikon" style="background:var(--waspada-l);color:var(--waspada)">' + ik('hand-coins', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.35rem">' + Fmt.rp(d.piutang.total) + '</div><div class="kpi-banding"><span>' + Fmt.angka(d.piutang.n) + ' struk' + (d.piutang.lewat.n ? ' · <b style="color:var(--bahaya)">' + d.piutang.lewat.n + ' lewat jatuh tempo</b>' : '') + '</span></div></a>' : '') +
          (piutangOk() && d.piutang ? '' : '<div class="kartu kpi"><div class="kpi-kepala"><span>Member</span><span class="kpi-ikon">' + ik('badge-check', 's') + '</span></div><div class="kpi-nilai">' + Fmt.angka(k.member) + '</div><div class="kpi-banding"><span>Dapat harga member</span></div></div>') +
          '<div class="kartu kpi"><div class="kpi-kepala"><span>Total belanja tercatat</span><span class="kpi-ikon">' + ik('wallet', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.35rem">' + Fmt.rp(k.belanja) + '</div><div class="kpi-banding"><span>Dari transaksi bernama</span></div></div></div>' +
          '<div class="kartu"' + (piutangOk() ? ' style="padding-top:6px"' : '') + '>' + navTab('', d.piutang && d.piutang.lewat.n + d.piutang.dekat.n) + '<div class="alat-baris"><div class="input-ikon" style="flex:1;min-width:200px">' + ik('search', 's') + '<input class="input" id="plCari" placeholder="Cari nama, nomor HP, atau catatan…" value="' + esc(s.q) + '"></div>' +
          '<select class="input" id="plUrut" style="width:auto"><option value="terakhir">Kunjungan terbaru</option><option value="belanja">Belanja terbanyak</option><option value="nama">Nama A–Z</option></select>' +
          (own ? '<label class="kecil" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="plNon"' + (s.nonaktif ? ' checked' : '') + '>Tampilkan nonaktif</label>' : '') + '</div>' +
          '<div class="chip-baris" id="plKat">' + [''].concat(d.kategori).map(function (x) { return '<button class="chip-pilih' + (s.kat === x ? ' aktif' : '') + '" data-kat="' + esc(x) + '">' + (x || 'Semua') + '</button>'; }).join('') + '</div><div id="plTabel"></div></div>';
        $('#plUrut', ctx.el).value = s.urut;
        function gambar() {
          var q = s.q.trim().toLowerCase(), qd = q.replace(/\D/g, '');
          var rows = semua.filter(function (p) { return (s.nonaktif || p.aktif) && (!s.kat || p.kategori === s.kat) && (!q || p.nama.toLowerCase().indexOf(q) > -1 || (qd.length > 3 && p.hp.replace(/\D/g, '').indexOf(qd) > -1) || p.catatan.toLowerCase().indexOf(q) > -1); });
          rows.sort(function (a, b) { if (!a.id !== !b.id) return a.id ? 1 : -1; return s.urut === 'nama' ? a.nama.localeCompare(b.nama) : s.urut === 'belanja' ? b.belanja - a.belanja : String(b.terakhir).localeCompare(String(a.terakhir)); });
          var t = $('#plTabel', ctx.el);
          if (!rows.length) { t.innerHTML = '<div class="kosong">' + ik('users') + 'Tidak ada pelanggan pada filter ini.</div>'; return; }
          t.innerHTML = Rupa.html(function () { return '<div class="tabel-wadah sembunyi-hp-blok"><table class="tabel"><thead><tr><th>Pelanggan</th><th>Kontak</th><th>Kategori</th><th>Kunjungan terakhir</th><th class="num">Transaksi</th><th class="num">Total belanja</th>' + (own ? '<th class="num">Piutang</th>' : '') + '</tr></thead><tbody>' +
            rows.slice(0, 300).map(function (p) {
              return '<tr data-pl="' + esc(p.id) + '" style="cursor:pointer' + (p.aktif ? '' : ';opacity:.55') + '"><td><div style="display:flex;gap:10px;align-items:center"><span class="avatar kecil">' + esc(inisial(p.nama)) + '</span><div style="min-width:0"><b class="kecil">' + esc(p.nama) + '</b>' + (p.antre ? ' ' + Antrean.tanda(p.antre) : '') + (p.catatan ? '<div class="mini redup">' + esc(p.catatan) + '</div>' : '') + '</div></div></td>' +
                '<td class="kecil">' + (p.hp ? esc(p.hp) + (p.wa ? ' <span class="chip sukses" style="height:18px;font-size:.66rem" title="Bersedia dihubungi lewat WhatsApp">WA</span>' : '') : '<span class="redup">—</span>') + '</td>' +
                '<td>' + chipKat(p.kategori) + (p.aktif ? '' : ' <span class="chip">Nonaktif</span>') + '</td>' +
                '<td class="kecil">' + (p.terakhir ? esc(Fmt.relatif(p.terakhir)) : '<span class="redup">Belum pernah</span>') + '</td><td class="num kecil">' + Fmt.angka(p.n) + '</td><td class="num"><b>' + Fmt.rp(p.belanja) + '</b></td>' +
                (own ? '<td class="num">' + (p.piutang ? '<b style="color:var(--' + (p.piutangLewat ? 'bahaya' : 'waspada') + ')">' + Fmt.rp(p.piutang) + '</b>' + (p.piutangLewat ? '<div class="mini" style="color:var(--bahaya)">' + p.piutangLewat + ' lewat tempo</div>' : '') : '<span class="redup">—</span>') + '</td>' : '') + '</tr>';
            }).join('') + '</tbody></table></div>'; }, function () { return '<div class="kartu-hp">' + rows.slice(0, 300).map(function (p) {
              return '<div class="kp-hp" data-pl="' + esc(p.id) + '"><div style="display:flex;gap:10px;align-items:center"><span class="avatar kecil">' + esc(inisial(p.nama)) + '</span><div style="min-width:0;flex:1"><b class="kecil">' + esc(p.nama) + '</b>' + (p.antre ? ' ' + Antrean.tanda(p.antre) : '') + '<div class="mini redup">' + esc(p.hp || '—') + ' · ' + esc(p.kategori) + '</div></div>' +
                '<div style="text-align:right"><b class="kecil">' + Fmt.rp(p.belanja) + '</b><div class="mini redup">' + Fmt.angka(p.n) + ' trx</div>' + (own && p.piutang ? '<div class="mini" style="color:var(--' + (p.piutangLewat ? 'bahaya' : 'waspada') + ')">bon ' + Fmt.rp(p.piutang) + '</div>' : '') + '</div></div></div>';
            }).join('') + '</div>'; }) + (rows.length > 300 ? '<p class="mini redup" style="margin-top:8px">Menampilkan 300 dari ' + Fmt.angka(rows.length) + '. Persempit dengan pencarian.</p>' : '');
        }
        gambar();
        var c = $('#plCari', ctx.el); c.addEventListener('input', debounce(function () { s.q = c.value; gambar(); }, 80));
        $('#plUrut', ctx.el).onchange = function (e) { s.urut = e.target.value; gambar(); };
        var nn = $('#plNon', ctx.el); if (nn) nn.onchange = function () { s.nonaktif = nn.checked; gambar(); };
        ctx.on('click', '[data-kat]', function (e, t) { s.kat = t.dataset.kat; $$('#plKat [data-kat]', ctx.el).forEach(function (x) { x.classList.toggle('aktif', x === t); }); gambar(); });
        ctx.on('click', '[data-pl]', function (e, t) { if (!t.dataset.pl) { Toast.info('Pelanggan ini sedang disimpan. Tunggu sebentar.'); return; } detail(t.dataset.pl, d.kategori, d); });
        ctx.aksi('baru', function () { form(null, d.kategori); });
      });
    }
  });

  function detail(id, kategori, L) {
    var m0 = Modal.buka({ judul: 'Pelanggan', laci: true, isi: '<div class="kerangka" style="height:260px"></div>' });
    Q('pelanggan.detail', { id: id }).then(function (p) {
      m0.tutup();
      var wa = waLink(p.hp), own = owner(), pg = L && L.persenGol && L.persenGol[p.kategori];
      var piu = p.piutang || [], buka = piu.filter(function (x) { return x.sisa > 0 && x.status !== 'Batal'; }), sisaTot = buka.reduce(function (a, x) { return a + x.sisa; }, 0);
      Modal.buka({
        judul: p.nama, laci: true,
        isi: '<div class="pl-kepala"><span class="avatar besar">' + esc(inisial(p.nama)) + '</span><div style="min-width:0"><div class="chip-sel"><span class="chip">' + esc(p.kategori) + '</span>' + (p.aktif ? '' : '<span class="chip bahaya">Nonaktif</span>') + (p.wa ? '<span class="chip sukses">Bersedia di-WA</span>' : '') + '</div>' +
          '<div class="mini" style="margin-top:6px">' + (p.hp ? ik('phone', 's') + ' ' + esc(p.hp) : '') + (p.alamat ? '<br>' + ik('map-pin', 's') + ' ' + esc(p.alamat) : '') + '</div>' + (p.catatan ? '<div class="mini redup" style="margin-top:4px">' + esc(p.catatan) + '</div>' : '') + '</div></div>' +
          '<div class="stat-mini tiga" style="margin:14px 0"><div><small>Transaksi</small><b>' + Fmt.angka(p.n) + '</b></div><div><small>Total belanja</small><b>' + Fmt.rp(p.belanja) + '</b></div><div><small>Terakhir</small><b style="font-size:.95rem">' + (p.terakhir ? Fmt.tgl(p.terakhir) : '—') + '</b></div></div>' +
          (own && (window.CC && CC.KAT_HARGA || []).indexOf(p.kategori) > -1 ? '<div class="panduan kecil" style="margin-bottom:12px">' + ik('percent', 's') + ' Harga golongan <b>' + esc(p.kategori) + '</b>: ' + (pg ? 'potongan ' + pg + '% dari harga umum' : 'tidak ada potongan umum') + ', ditambah harga khusus per produk bila diatur. Kasir otomatis memakai harga termurah.</div>' : '') +
          (own ? '<div class="pl-piutang"><div class="pl-piutang-kepala"><h4>' + ik('hand-coins', 's') + ' Piutang (bon)</h4><span class="mini redup">Tempo ' + (p.tempo != null ? p.tempo + ' hari (khusus)' : (p.tempoEfektif || 30) + ' hari (bawaan)') + '</span></div>' +
            (buka.length ? '<div class="pl-piutang-sisa"><span>Sisa ' + buka.length + ' struk</span><b>' + Fmt.rp(sisaTot) + '</b><button class="btn kecil utama" id="plBayar">' + ik('banknote', 's') + 'Catat pembayaran</button></div>' : '') +
            (piu.length ? '<div class="daftar">' + piu.slice(0, 12).map(function (x) { return barisPiutang(x); }).join('') + '</div>' : '<p class="mini redup">Belum pernah berutang.</p>') + '</div>' : '') +
          '<h4 style="margin-bottom:6px">Riwayat belanja</h4>' + (p.transaksi.length ? '<div class="daftar">' + p.transaksi.map(function (t) {
            return '<a class="daftar-i" href="#/riwayat?id=' + encodeURIComponent(t.id) + '"><div class="tengah"><b class="kecil">' + esc(t.no) + '</b><small>' + esc(Fmt.tglJam(t.waktu)) + ' · ' + esc(t.tipe) + ' · ' + Fmt.angka(t.item) + ' item</small></div>' +
              (t.status === 'void' ? '<span class="chip bahaya" style="height:20px">Void</span>' : '') + '<b class="kecil"' + (t.status === 'void' ? ' style="text-decoration:line-through"' : '') + '>' + Fmt.rp(t.total) + '</b></a>';
          }).join('') + '</div>' : '<p class="mini redup">Belum ada transaksi atas nama pelanggan ini.</p>'),
        kaki: (wa ? '<a class="btn" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ik('message-circle', 's') + 'WhatsApp</a>' : '') + '<button class="btn" data-tutup>Tutup</button><button class="btn utama" id="plUbah">' + ik('pencil', 's') + 'Ubah</button>',
        saatBuka: function (lp, m) {
          lp.querySelector('#plUbah').onclick = function () { m.tutup(); form(p, kategori); };
          var bb = lp.querySelector('#plBayar'); if (bb) bb.onclick = function () { m.tutup(); formBayar({ pelanggan_id: p.id, nama: p.nama, sisa: sisaTot, n: buka.length }); };
          lp.addEventListener('click', function (e) { var t = e.target.closest('[data-piu]'); if (t) { e.preventDefault(); m.tutup(); detailPiutang(t.dataset.piu); } });
        }
      });
    }).catch(function (er) { m0.tutup(); Toast.galat(er.message); });
  }

  function form(p, kategori) {
    var own = owner();
    Modal.buka({
      judul: p ? 'Ubah pelanggan' : 'Tambah pelanggan', laci: true,
      isi: '<form id="fPl"><div class="medan"><label>Nama lengkap</label><input class="input" name="nama" maxlength="80" value="' + esc(p ? p.nama : '') + '" autofocus></div>' +
        '<div class="baris-2"><div class="medan"><label>No. HP / WA</label><input class="input" name="hp" maxlength="20" inputmode="tel" value="' + esc(p ? p.hp : '') + '" placeholder="08…"></div>' +
        '<div class="medan"><label>Kategori</label><select class="input" name="kategori">' + kategori.map(function (k) { return '<option' + (p && p.kategori === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') + '</select></div></div>' +
        (own ? '' : '<div class="bantu" style="margin:-6px 0 10px">' + ik('info', 's') + ' Kategori yang memberi harga khusus (Member, Klinik, Grosir) hanya bisa diubah Owner.</div>') +
        '<div class="medan"><label>Alamat</label><input class="input" name="alamat" maxlength="200" value="' + esc(p ? p.alamat : '') + '"></div>' +
        (own ? '<div class="medan"><label>Tempo piutang khusus (hari)</label><input class="input angka" name="tempo" type="number" min="0" max="365" inputmode="numeric" value="' + (p && p.tempo != null ? p.tempo : '') + '" placeholder="Kosongkan = pakai bawaan Pengaturan"><div class="bantu">Mis. klinik 30 hari, toko obat 14 hari. Dipakai saat Owner mencatat penjualan piutang.</div></div>' : '') +
        '<div class="medan"><label>Catatan (alergi, riwayat penyakit, preferensi)</label><textarea class="input" name="catatan" maxlength="300" rows="2">' + esc(p ? p.catatan : '') + '</textarea></div>' +
        '<div class="baris-atur"><div><b>Bersedia dihubungi lewat WhatsApp</b><small>Untuk pengingat obat & info apotek. Tanyakan izin pelanggan.</small></div><label class="saklar"><input type="checkbox" name="wa"' + (p && p.wa ? ' checked' : '') + '><span></span></label></div>' +
        (p && own ? '<div class="baris-atur"><div><b>Aktif</b><small>Pelanggan nonaktif tidak muncul di kasir</small></div><label class="saklar"><input type="checkbox" name="aktif"' + (p.aktif ? ' checked' : '') + '><span></span></label></div>' : '') + '</form>',
      kaki: (p && own ? '<button class="btn hantu bahaya-teks" id="plHapus" style="margin-right:auto">' + ik('trash-2', 's') + 'Hapus</button>' : '') + '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="plOk">' + ik('check', 's') + 'Simpan</button>',
      saatBuka: function (lp, m) {
        lp.querySelector('#plOk').onclick = function () {
          if (!online('pelanggan.simpan')) return; var btn = this, fm = lp.querySelector('#fPl'), v = Form.nilai(fm); if (p) v.id = p.id; Form.sibuk(btn, true);
          if (!v.nama.trim()) { Form.sibuk(btn, false); Form.galat(fm, { nama: 'Nama wajib diisi.' }); return; }
          var tersimpan = function (r) { if (!own && r && r.pelanggan && v.kategori && r.pelanggan.kategori !== v.kategori) Toast.info('Kategori tetap ' + r.pelanggan.kategori + ': golongan harga hanya bisa diubah Owner.'); };
          Antrean.tulis('pelanggan.simpan', v, { sesudah: [['pelanggan.list', {}]], modal: m, latar: true, label: (p ? 'Ubah pelanggan ' : 'Pelanggan ') + v.nama, pesanOk: function () { return 'Pelanggan tersimpan.'; }, setelah: tersimpan }).then(function (r) { m.tutup(); Toast.sukses('Pelanggan tersimpan.'); tersimpan(r); Router.muatUlang(); })
            .catch(function (er) { Form.sibuk(btn, false); Form.galat(fm, er.fields); if (!er.fields) Toast.galat(er.message); });
        };
        var h = lp.querySelector('#plHapus'); if (h) h.onclick = function () {
          Modal.konfirmasi({ judul: 'Hapus pelanggan?', pesan: 'Pelanggan yang punya riwayat belanja hanya dinonaktifkan agar laporan tetap utuh.', ya: 'Hapus', bahaya: true }).then(function (ya) {
            if (!ya || !online('pelanggan.hapus')) return;
            Antrean.tulis('pelanggan.hapus', { id: p.id }, { sesudah: [['pelanggan.list', {}]], modal: m, latar: true, pesanOk: function (r) { return r && r.nonaktif ? 'Pelanggan dinonaktifkan (punya riwayat).' : 'Pelanggan dihapus.'; }, label: 'Hapus pelanggan ' + p.nama, kembar: function (x) { return x.id === p.id; } }).then(function (r) { m.tutup(); Toast.sukses(r.nonaktif ? 'Pelanggan dinonaktifkan (punya riwayat).' : 'Pelanggan dihapus.'); Router.muatUlang(); }).catch(function (er) { Toast.galat(er.message); });
          });
        };
      }
    });
  }
  /* ===================== Tahap 7 · Piutang pelanggan (Owner) ===================== */
  var STP = [['terbuka', 'Belum lunas'], ['lewat', 'Lewat jatuh tempo'], ['lunas', 'Lunas'], ['batal', 'Batal'], ['semua', 'Semua']];
  function chipPiutang(x) {
    var k = x.level === 'lewat' ? 'bahaya' : x.level === 'dekat' ? 'waspada' : x.level === 'lunas' ? 'sukses' : x.level === 'batal' ? '' : 'info';
    var t = x.level === 'lewat' ? 'Lewat ' + Math.abs(x.hari) + ' hari' : x.level === 'dekat' ? (x.hari === 0 ? 'Jatuh tempo hari ini' : x.hari + ' hari lagi') : x.status;
    return '<span class="chip ' + k + '" style="height:22px">' + esc(t) + '</span>';
  }
  /* v1.10.0: kapan dilunasi, atau kapan terakhir mencicil */
  function teksLunas(x) {
    if (x.status === 'Lunas' && x.lunas_pada) return '<b style="color:var(--sukses)">' + esc(Fmt.tgl(x.lunas_pada)) + '</b><div class="mini redup">' + (!x.bayar_terakhir ? 'lunas lewat retur' : x.lunas_pada > x.jatuh_tempo ? 'lewat jatuh tempo' : 'tepat waktu') + '</div>';
    return x.bayar_terakhir && x.status !== 'Batal' ? '<span class="redup">Belum lunas</span><div class="mini redup">cicilan terakhir ' + esc(Fmt.tgl(x.bayar_terakhir)) + '</div>' : '<span class="redup">' + (x.status === 'Batal' ? '—' : 'Belum lunas') + '</span>';
  }
  function barisPiutang(x) {
    return '<a class="daftar-i" href="#" data-piu="' + esc(x.id) + '"><div class="tengah"><b class="kecil">' + esc(x.no) + '</b><small>' + esc(Fmt.tgl(x.tanggal)) + ' · jatuh tempo ' + esc(Fmt.tgl(x.jatuh_tempo)) + (x.lunas_pada ? ' · lunas ' + esc(Fmt.tgl(x.lunas_pada)) : '') + ' · total ' + Fmt.rp(x.total) + '</small></div>' +
      chipPiutang(x) + '<b class="kecil" style="min-width:86px;text-align:right">' + (x.sisa > 0 ? Fmt.rp(x.sisa) : '<span class="redup">Rp 0</span>') + '</b></a>';
  }
  function tabPiutang(ctx) {
    var s = st(); s.ps = s.ps || 'terbuka'; s.pv = s.pv || 'struk';
    var pid = ctx.q.p || '';
    return Q('piutang.list', { status: s.ps, pelanggan_id: pid }).then(function (d) {
      if (ctx.basi()) return;
      var r = d.ringkas, namaP = pid ? ((d.perPelanggan.filter(function (x) { return x.id === pid; })[0] || {}).nama || (d.piutang[0] || {}).pelanggan || '') : '';
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Piutang Pelanggan</h1><p>Penjualan bon (dicatat Owner di Kasir) beserta jatuh temponya. Pembayaran tunai masuk Buku Kas, transfer/QRIS masuk rekening bank.</p></div>' +
        (owner() ? '<div class="aksi"><a class="btn" href="#/kas">' + ik('wallet', 's') + 'Kas & Bank</a></div>' : '') + '</div>' +
        '<div class="grid g-4 g-kpi" style="margin-bottom:var(--gap)">' +
        '<div class="kartu kpi sorot"><div class="kpi-kepala"><span>Total belum dibayar</span><span class="kpi-ikon">' + ik('hand-coins', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.35rem">' + Fmt.rp(r.total) + '</div><div class="kpi-banding"><span>' + Fmt.angka(r.n) + ' struk terbuka</span></div></div>' +
        '<div class="kartu kpi"><div class="kpi-kepala"><span>Lewat jatuh tempo</span><span class="kpi-ikon" style="background:var(--bahaya-l);color:var(--bahaya)">' + ik('circle-alert', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.35rem;color:var(--bahaya)">' + Fmt.rp(r.lewat.nilai) + '</div><div class="kpi-banding"><span>' + r.lewat.n + ' struk</span></div></div>' +
        '<div class="kartu kpi"><div class="kpi-kepala"><span>Jatuh tempo ≤ 7 hari</span><span class="kpi-ikon" style="background:var(--waspada-l);color:var(--waspada)">' + ik('calendar-clock', 's') + '</span></div><div class="kpi-nilai" style="font-size:1.35rem;color:var(--waspada)">' + Fmt.rp(r.dekat.nilai) + '</div><div class="kpi-banding"><span>' + r.dekat.n + ' struk</span></div></div>' +
        '<div class="kartu kpi"><div class="kpi-kepala"><span>Pelanggan berutang</span><span class="kpi-ikon">' + ik('users', 's') + '</span></div><div class="kpi-nilai">' + Fmt.angka(d.perPelanggan.length) + '</div><div class="kpi-banding"><span>Tempo bawaan ' + d.tempo + ' hari</span></div></div></div>' +
        '<div class="kartu" style="padding-top:6px">' + navTab('piutang', r.lewat.n + r.dekat.n) +
        '<div class="alat-baris"><div class="segmen" id="piView"><button data-v="struk"' + (s.pv === 'struk' ? ' class="aktif"' : '') + '>Per struk</button><button data-v="pelanggan"' + (s.pv === 'pelanggan' ? ' class="aktif"' : '') + '>Per pelanggan</button></div>' +
        (pid ? '<span class="chip info">' + ik('user', 's') + esc(namaP || 'Pelanggan') + ' <a href="#/pelanggan/piutang" class="ks-x" title="Lepas filter">' + ik('x', 's') + '</a></span>' : '') + '</div>' +
        '<div class="chip-baris" id="piSt"' + (s.pv === 'pelanggan' ? ' hidden' : '') + '>' + STP.map(function (f) { return '<button class="chip-pilih' + (s.ps === f[0] ? ' aktif' : '') + '" data-ps="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
        '<div id="piIsi"></div></div>';
      var w = $('#piIsi', ctx.el);
      function gambar() {
        if (s.pv === 'pelanggan') {
          var P = d.perPelanggan.filter(function (x) { return !pid || x.id === pid; });
          w.innerHTML = P.length ? '<div class="tabel-wadah"><table class="tabel"><thead><tr><th>Pelanggan</th><th>Kategori</th><th class="num">Struk</th><th class="num">Sisa piutang</th><th></th></tr></thead><tbody>' + P.map(function (x) {
            return '<tr><td><b class="kecil">' + esc(x.nama) + '</b><div class="mini redup">' + esc(x.hp || '') + '</div></td><td>' + (x.kategori ? chipKat(x.kategori) : '') + '</td><td class="num kecil">' + x.n + (x.lewat ? '<div class="mini" style="color:var(--bahaya)">' + x.lewat + ' lewat tempo</div>' : '') + '</td>' +
              '<td class="num"><b style="color:var(--' + (x.lewat ? 'bahaya' : 'waspada') + ')">' + Fmt.rp(x.sisa) + '</b></td><td class="num"><button class="btn kecil" data-bayarp="' + esc(x.id) + '">' + ik('banknote', 's') + 'Catat bayar</button> <a class="btn kecil hantu" href="#/pelanggan/piutang?p=' + encodeURIComponent(x.id) + '" data-lihatp>Rincian</a></td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="kosong">' + ik('circle-check') + 'Tidak ada piutang terbuka.</div>';
          return;
        }
        var L = d.piutang;
        w.innerHTML = L.length ? Rupa.html(function () { return '<div class="tabel-wadah sembunyi-hp-blok"><table class="tabel tabel-rapat"><thead><tr><th>Struk</th><th>Pelanggan</th><th>Tanggal piutang</th><th>Jatuh tempo</th><th>Tanggal lunas</th><th class="num">Total</th><th class="num">Sisa</th><th></th></tr></thead><tbody>' + L.map(function (x) {
          return '<tr data-piu="' + esc(x.id) + '" style="cursor:pointer' + (x.level === 'batal' ? ';opacity:.55' : '') + '"><td><b class="kecil">' + esc(x.no) + '</b>' + (x.catatan ? '<div class="mini redup">' + esc(x.catatan) + '</div>' : '') + '</td><td class="kecil">' + esc(x.pelanggan) + '</td><td class="kecil">' + esc(Fmt.tgl(x.tanggal)) + '</td>' +
            '<td class="kecil">' + esc(Fmt.tgl(x.jatuh_tempo)) + '<div>' + chipPiutang(x) + '</div></td><td class="kecil">' + teksLunas(x) + '</td><td class="num kecil">' + Fmt.rp(x.total) + (x.dibayar ? '<div class="mini redup">dibayar ' + Fmt.rp(x.dibayar) + '</div>' : '') + (x.retur ? '<div class="mini redup">retur ' + Fmt.rp(x.retur) + '</div>' : '') + '</td>' +
            '<td class="num"><b>' + Fmt.rp(x.sisa) + '</b></td><td class="num">' + (x.sisa > 0 && x.status !== 'Batal' ? '<button class="btn kecil" data-bayar="' + esc(x.id) + '">' + ik('banknote', 's') + 'Bayar</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'; }, function () { return '<div class="kartu-hp">' + L.map(function (x) {
          return '<div class="kp-hp" data-piu="' + esc(x.id) + '"><div style="display:flex;justify-content:space-between;gap:8px"><div style="min-width:0"><b class="kecil">' + esc(x.pelanggan) + '</b><div class="mini redup">' + esc(x.no) + ' · tempo ' + esc(Fmt.tgl(x.jatuh_tempo)) + '</div>' + (x.lunas_pada ? '<div class="mini" style="color:var(--sukses)">Lunas ' + esc(Fmt.tgl(x.lunas_pada)) + '</div>' : x.bayar_terakhir ? '<div class="mini redup">Cicilan terakhir ' + esc(Fmt.tgl(x.bayar_terakhir)) + '</div>' : '') + '<div style="margin-top:4px">' + chipPiutang(x) + '</div></div>' +
            '<div style="text-align:right"><b>' + Fmt.rp(x.sisa) + '</b><div class="mini redup">dari ' + Fmt.rp(x.total) + '</div>' + (x.sisa > 0 && x.status !== 'Batal' ? '<button class="btn kecil" data-bayar="' + esc(x.id) + '" style="margin-top:6px">Bayar</button>' : '') + '</div></div></div>';
        }).join('') + '</div>'; }) : '<div class="kosong">' + ik('circle-check') + (s.ps === 'terbuka' ? 'Tidak ada piutang yang belum lunas.' : 'Tidak ada data pada filter ini.') + '</div>';
      }
      gambar();
      $('#piView', ctx.el).onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; s.pv = b.dataset.v; $$('#piView [data-v]', ctx.el).forEach(function (x) { x.classList.toggle('aktif', x === b); }); $('#piSt', ctx.el).hidden = s.pv === 'pelanggan'; gambar(); };
      ctx.on('click', '[data-ps]', function (e, t) { s.ps = t.dataset.ps; Router.muatUlang(); });
      ctx.on('click', '[data-bayar]', function (e, t) { e.stopPropagation(); var x = d.piutang.filter(function (y) { return y.id === t.dataset.bayar; })[0]; formBayar({ piutang_id: x.id, nama: x.pelanggan, no: x.no, sisa: x.sisa }); });
      ctx.on('click', '[data-bayarp]', function (e, t) { var x = d.perPelanggan.filter(function (y) { return y.id === t.dataset.bayarp; })[0]; formBayar({ pelanggan_id: x.id, nama: x.nama, sisa: x.sisa, n: x.n }); });
      ctx.on('click', '[data-lihatp]', function () { s.pv = 'struk'; });
      ctx.on('click', '[data-piu]', function (e, t) { if (e.target.closest('[data-bayar]')) return; detailPiutang(t.dataset.piu); });
    }).catch(function (er) { if (!ctx.basi()) ctx.el.innerHTML = '<div class="kartu kosong">' + ik('cloud-off') + '<h3>' + esc(er.message) + '</h3></div>'; });
  }
  function segarkan() { if (Router.kini && Router.kini.r.id === 'pelanggan') Router.muatUlang(); }
  // Catat pelunasan: per struk (piutang_id) atau per pelanggan (pelanggan_id → jatuh tempo terdekat dulu)
  function formBayar(o) {
    if (!online('piutang.bayar')) return;
    Modal.buka({
      judul: 'Catat pembayaran piutang', laci: true,
      isi: '<div class="bayar-piutang">' + ik('hand-coins') + '<div><b>' + esc(o.nama) + '</b><small>' + (o.piutang_id ? 'Struk ' + esc(o.no) : o.n + ' struk terbuka · dibayar ke jatuh tempo terdekat dulu') + ' · sisa <b>' + Fmt.rp(o.sisa) + '</b></small></div></div>' +
        '<form id="fBp" autocomplete="off" style="margin-top:14px"><div class="medan"><label>Nominal diterima (Rp)</label><input class="input angka besar" name="nominal" type="number" min="1" max="' + o.sisa + '" inputmode="numeric" value="' + o.sisa + '"><div class="bayar-cepat" style="margin-top:6px"><button type="button" class="chip-pilih" data-nom="' + o.sisa + '">Lunas ' + Fmt.rp(o.sisa) + '</button>' +
        (o.sisa >= 20000 ? '<button type="button" class="chip-pilih" data-nom="' + Math.round(o.sisa / 2) + '">Setengah</button>' : '') + '</div></div>' +
        '<div class="baris-2"><div class="medan"><label>Tanggal bayar</label><input class="input" name="tanggal" type="date" max="' + Fmt.hariIni() + '" value="' + Fmt.hariIni() + '"></div>' +
        '<div class="medan"><label>Metode</label><select class="input" name="metode"><option value="tunai">Tunai → Kas</option><option value="transfer">Transfer → Bank</option><option value="qris">QRIS → Bank</option></select></div></div>' +
        '<div class="medan"><label>Catatan (opsional)</label><input class="input" name="catatan" maxlength="200" placeholder="mis. dibayar oleh bagian keuangan klinik"></div></form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" id="bpOk">' + ik('check', 's') + 'Simpan pembayaran</button>',
      saatBuka: function (lp, m) {
        var f = lp.querySelector('#fBp');
        lp.querySelector('.bayar-cepat').onclick = function (e) { var b = e.target.closest('[data-nom]'); if (b) f.nominal.value = b.dataset.nom; };
        lp.querySelector('#bpOk').onclick = function () {
          if (!online('piutang.bayar')) return;
          var btn = this, v = Form.nilai(f); v.client_id = 'bp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          if (o.piutang_id) v.piutang_id = o.piutang_id; else v.pelanggan_id = o.pelanggan_id;
          Form.sibuk(btn, true); Form.galat(f, {});
          var pesan = function (r) { return 'Pembayaran ' + Fmt.rp(+v.nominal) + ' tercatat' + (r.struk > 1 ? ' untuk ' + r.struk + ' struk' : '') + (r.sisa > 0 ? ' · sisa ' + Fmt.rp(r.sisa) : ' · LUNAS') + '.'; };
          Antrean.tulis('piutang.bayar', v, { modal: m, latar: true, pesanOk: pesan, setelah: muatBadge, label: 'Pembayaran piutang ' + o.nama + ' ' + Fmt.rp(+v.nominal || 0) }).then(function (r) { m.tutup(); Toast.sukses(pesan(r)); muatBadge(); segarkan(); })
            .catch(function (er) { Form.sibuk(btn, false); if (er.fields) Form.galat(f, er.fields); Toast.galat(er.message); });
        };
      }
    });
  }
  function muatBadge() { API.panggil('auth.boot', {}, { diam: true }).then(function (b) { if (Sesi.terapkanBoot) Sesi.terapkanBoot(b); if (window.Shell) Shell.gambarMenu(); }).catch(function () { }); }
  function detailPiutang(id) {
    var m0 = Modal.buka({ judul: 'Piutang', laci: true, isi: '<div class="kerangka" style="height:240px"></div>' });
    Q('piutang.detail', { id: id }, { paksa: true }).then(function (x) {
      m0.tutup();
      var pl = x.pelangganInfo || {}, wa = waLink(pl.hp), batal = x.status === 'Batal';
      Modal.buka({
        judul: 'Piutang ' + x.no, laci: true,
        isi: '<div class="chip-sel" style="margin-bottom:10px">' + chipPiutang(x) + (pl.kategori ? chipKat(pl.kategori) : '') + '</div>' +
          '<div class="rw-meta"><div><small>Pelanggan</small><b>' + esc(x.pelanggan) + '</b></div><div><small>Tanggal</small><b>' + esc(Fmt.tgl(x.tanggal)) + '</b></div><div><small>Jatuh tempo</small><b>' + esc(Fmt.tgl(x.jatuh_tempo)) + '</b></div><div><small>Tanggal lunas</small><b>' + (x.lunas_pada ? esc(Fmt.tgl(x.lunas_pada)) : 'Belum lunas') + '</b></div><div><small>Dicatat oleh</small><b>' + esc(x.oleh || '-') + '</b></div></div>' +
          '<div class="rw-total" style="margin-top:12px"><div><span>Total</span><b>' + Fmt.rp(x.total) + '</b></div>' + (x.retur ? '<div><span>Dipotong retur</span><b>−' + Fmt.rp(x.retur) + '</b></div>' : '') + '<div><span>Sudah dibayar</span><b>−' + Fmt.rp(x.dibayar) + '</b></div><div class="rt-besar"><span>Sisa</span><b>' + Fmt.rp(x.sisa) + '</b></div></div>' +
          '<h4 style="margin:14px 0 6px">Barang</h4><div class="mini">' + x.barang.map(function (b) { return esc(b[0]) + ' · ' + Fmt.angka(b[1]) + ' ' + esc(b[2]) + ' · <b>' + Fmt.rp(b[3]) + '</b>'; }).join('<br>') + '</div>' +
          '<h4 style="margin:14px 0 6px">Pembayaran</h4>' + (x.bayar.length ? '<div class="daftar">' + x.bayar.map(function (b) {
            return '<div class="daftar-i"><div class="tengah"><b class="kecil">' + Fmt.rp(b.nominal) + ' · ' + esc((CC.METODE_PELUNASAN || {})[b.metode] || b.metode) + '</b><small>' + esc(Fmt.tgl(b.tanggal)) + ' · ' + esc(b.pencatat) + (b.catatan ? ' · ' + esc(b.catatan) : '') + '</small></div>' + (owner() ? '<button class="btn kecil ikon hantu" data-hapusb="' + esc(b.id) + '" title="Hapus pembayaran (salah catat)">' + ik('trash-2', 's') + '</button>' : '') + '</div>';
          }).join('') + '</div>' : '<p class="mini redup">Belum ada pembayaran.</p>') +
          (batal || !owner() ? '' : '<details class="pl-baru" style="margin-top:14px"><summary class="btn kecil">' + ik('calendar-clock', 's') + 'Ubah jatuh tempo / catatan</summary><form id="fJt" style="margin-top:10px"><div class="baris-2"><div class="medan"><label>Jatuh tempo</label><input class="input" name="jatuh_tempo" type="date" min="' + esc(x.tanggal) + '" value="' + esc(x.jatuh_tempo) + '"></div>' +
            '<div class="medan"><label>Catatan</label><input class="input" name="catatan" maxlength="200" value="' + esc(x.catatan) + '"></div></div><button class="btn kecil" type="submit">' + ik('check', 's') + 'Simpan</button></form></details>'),
        kaki: (wa ? '<a class="btn" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ik('message-circle', 's') + '<span class="sembunyi-hp">WhatsApp</span></a>' : '') + '<a class="btn" href="#/riwayat?id=' + encodeURIComponent(x.trx_id) + '">' + ik('receipt', 's') + '<span class="sembunyi-hp">Struk</span></a>' +
          '<button class="btn" data-tutup>Tutup</button>' + (x.sisa > 0 && !batal ? '<button class="btn utama" id="dpBayar">' + ik('banknote', 's') + 'Catat bayar</button>' : ''),
        saatBuka: function (lp, m) {
          var bb = lp.querySelector('#dpBayar'); if (bb) bb.onclick = function () { m.tutup(); formBayar({ piutang_id: x.id, nama: x.pelanggan, no: x.no, sisa: x.sisa }); };
          var fj = lp.querySelector('#fJt'); if (fj) fj.onsubmit = function (e) {
            e.preventDefault(); if (!online()) return; var v = Form.nilai(fj); v.id = x.id; var btn = fj.querySelector('[type=submit]'); Form.sibuk(btn, true);
            T('piutang.ubah', v).then(function () { m.tutup(); Toast.sukses('Jatuh tempo disimpan.'); muatBadge(); segarkan(); }).catch(function (er) { Form.sibuk(btn, false); Form.galat(fj, er.fields); Toast.galat(er.message); });
          };
          lp.addEventListener('click', function (e) {
            var h = e.target.closest('[data-hapusb]'); if (!h) return;
            Modal.konfirmasi({ judul: 'Hapus pembayaran ini?', pesan: 'Pakai hanya bila salah catat. Sisa piutang & Buku Kas ikut terkoreksi.', ya: 'Hapus', bahaya: true }).then(function (ya) {
              if (!ya || !online()) return;
              T('piutang.bayarHapus', { id: h.dataset.hapusb }).then(function () { m.tutup(); Toast.sukses('Pembayaran dihapus.'); muatBadge(); segarkan(); }).catch(function (er) { Toast.galat(er.message); });
            });
          });
        }
      });
    }).catch(function (er) { m0.tutup(); Toast.galat(er.message); });
  }
})();
