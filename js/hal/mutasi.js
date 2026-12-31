/* =====================================================================
 * ALAMIN POS — Mutasi stok Gudang ⇄ Etalase (Tahap 7)
 * Dipakai Owner (Inventori › Mutasi) dan kasir (Cek Stok › Pindahkan).
 * Kasir menjual dari Etalase; bila etalase kurang, server mengambil dari Gudang & menandai
 * transaksinya. Daftar "perlu dipindah" = stok etalase di bawah minimum & gudang masih ada.
 * Total stok tidak berubah; tercatat di kartu stok & laporan Mutasi. Wajib online.
 * ===================================================================== */
var Mutasi = (function () {
  var LOK = { etalase: 'Etalase', gudang: 'Gudang' };
  function satuanPas(p, dasar) {          // satuan terbesar yang muat dalam jumlah dasar → [satuan, qty]
    var s = Barang.satuanTurun(p).filter(function (x) { return x[1] <= Math.max(1, dasar); })[0] || p.satuan[0];
    return [s[0], Math.max(1, Math.floor(dasar / s[1]))];
  }
  function opsiSat(p, pilih) { return Barang.satuanTurun(p).map(function (s) { return '<option value="' + esc(s[0]) + '" data-isi="' + s[1] + '"' + (s[0] === pilih ? ' selected' : '') + '>' + esc(s[0]) + '</option>'; }).join(''); }
  function refBaru() { return 'MUT-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  function kirim(dari, ke, item, catatan, btn, setelah) {
    Form.sibuk(btn, true, 'Memindah…');
    var sesudah = Katalog.sesudah().concat([['mutasi.data', {}]]), iM = sesudah.length - 1;
    return Antrean.kirim('stok.mutasi', { dari: dari, ke: ke, item: item, catatan: catatan || '', ref: refBaru() }, { sesudah: sesudah, latar: true, sesudahHal: [['mutasi.data', {}]], setelah: setelah, pesanOk: function (d) { return (d.obat || item.length) + ' obat dipindah ' + LOK[dari] + ' → ' + LOK[ke] + '.'; }, label: 'Mutasi ' + LOK[dari] + ' → ' + LOK[ke] + ' · ' + item.length + ' obat' }).then(function (res) {
      if (res.latar) { Form.sibuk(btn, false); return res; }                                            // v1.17.0: stok di layar sudah berpindah, kirimannya di latar
      if (res.antre) { Toast.sukses('Mutasi disimpan di perangkat. Terkirim otomatis saat online.'); return res; }
      Katalog.terimaSesudah(res);
      Toast.sukses((res.data.obat || item.length) + ' obat dipindah ' + LOK[dari] + ' → ' + LOK[ke] + '.');
      var md = res.sesudah && res.sesudah[iM];
      if (md && md.ok && Sesi.boot && Sesi.boot.badge) { Sesi.boot.badge.perluPindah = md.data.perlu.length; if (window.Shell && Shell.gambarMenu) Shell.gambarMenu(); }
      return res;
    }).catch(function (er) { Form.sibuk(btn, false); if (er) Toast.galat(er.message); throw er; });
  }
  function htmlPanel(d) {
    var perlu = (d.perlu || []).filter(function (x) { return Katalog.produk(x.produk_id); });
    var html = '<div class="kartu" style="margin-bottom:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('move', 's') + ' Perlu dipindah ke Etalase</h3><div class="sub">Stok etalase di bawah minimum, sementara Gudang masih ada. Jumlah usulan bisa diubah.</div></div></div>' +
      (perlu.length ? '<div class="tabel-wadah"><table class="tabel"><thead><tr><th style="width:34px"><input type="checkbox" id="mtSemua" checked aria-label="Pilih semua"></th><th>Obat</th><th>Etalase</th><th>Gudang</th><th>Pindahkan</th></tr></thead><tbody>' +
        perlu.map(function (x) {
          var p = Katalog.produk(x.produk_id), sar = satuanPas(p, x.saran);
          return '<tr data-mt="' + esc(p.id) + '"><td><input type="checkbox" data-pilih checked aria-label="Pilih ' + esc(p.nama) + '"></td><td><b class="kecil">' + esc(p.nama) + '</b>' + (x.habis ? ' <span class="chip bahaya" style="height:20px">Etalase kosong</span>' : '') +
            '<div class="mini redup">Rak ' + esc(p.rak || '—') + ' · minimum ' + Fmt.angka(x.min) + ' ' + esc(p.dasar) + '</div></td><td class="kecil">' + esc(Barang.rincian(p, x.etalase)) + '</td><td class="kecil">' + esc(Barang.rincian(p, x.gudang)) + '</td>' +
            '<td><div style="display:flex;gap:6px;min-width:170px"><input class="input angka" type="number" min="1" step="1" data-qty value="' + sar[1] + '" style="width:80px"><select class="input" data-sat style="width:auto">' + opsiSat(p, sar[0]) + '</select></div></td></tr>';
        }).join('') + '</tbody></table></div><div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn utama" id="mtKirimPerlu">' + ik('move', 's') + 'Pindahkan yang dicentang ke Etalase</button></div>'
        : '<div class="kosong kecil">' + ik('circle-check', 's') + ' Semua obat di etalase cukup.</div>') + '</div>';
    html += '<div class="kartu" style="margin-bottom:var(--gap)"><div class="kartu-kepala"><div><h3>' + ik('box', 's') + ' Pindah stok lain</h3><div class="sub">Misalnya mengisi etalase lebih banyak, atau mengembalikan obat dari etalase ke gudang.</div></div></div>' +
      '<form id="mtForm" autocomplete="off"><div class="baris-2"><div class="medan"><label>Obat</label><div class="input-ikon">' + ik('search', 's') + '<input class="input" id="mtCari" placeholder="Cari nama obat…"></div><div class="mini redup" id="mtInfo"></div></div>' +
      '<div class="medan"><label>Arah</label><div class="segmen penuh" id="mtArah"><button type="button" data-v="gudang" class="aktif">Gudang → Etalase</button><button type="button" data-v="etalase">Etalase → Gudang</button></div></div></div>' +
      '<div class="baris-2"><div class="medan"><label>Jumlah</label><div style="display:flex;gap:6px"><input class="input angka" type="number" min="1" id="mtQty" style="min-width:0"><select class="input" id="mtSat" style="width:auto;min-width:92px"></select></div></div>' +
      '<div class="medan"><label>Catatan (opsional)</label><input class="input" id="mtCat" maxlength="120" placeholder="mis. isi rak depan"></div></div>' +
      '<div style="display:flex;justify-content:flex-end"><button class="btn" type="submit" id="mtKirim">' + ik('move', 's') + 'Pindahkan</button></div></form></div>';
    var rw = d.riwayat || [];
    html += '<div class="kartu"><div class="kartu-kepala"><div><h3>' + ik('history', 's') + ' Riwayat mutasi</h3><div class="sub">60 mutasi terakhir. Laporan lengkap: Laporan › Mutasi Gudang ⇄ Etalase.</div></div></div>' +
      (rw.length ? '<div class="daftar">' + rw.slice(0, 30).map(function (r) {
        return '<div class="daftar-i"><div class="tengah"><b class="kecil">' + esc(LOK[r.dari] || r.dari) + ' → ' + esc(LOK[r.ke] || r.ke) + ' · ' + r.baris.length + ' baris</b><small>' + esc(Fmt.tglJam(r.waktu)) + ' · ' + esc(r.pelaku) + (r.catatan ? ' · ' + esc(r.catatan) : '') + '</small>' +
          '<small class="mini">' + r.baris.slice(0, 4).map(function (b) { return esc(b[0]) + ' ' + Fmt.angka(b[1]) + ' ' + esc(b[2]); }).join(' · ') + (r.baris.length > 4 ? ' …' : '') + '</small></div><span class="mini redup">' + esc(r.ref) + '</span></div>';
      }).join('') + '</div>' : '<div class="kosong kecil">Belum ada mutasi.</div>') + '</div>';
    return html;
  }
  function pasang(el, d, segar) {
    el.innerHTML = htmlPanel(d);
    var nanti = function () { if (el.isConnected && Modal.tumpuk.length) segar(); };          // di jendela Cek Stok; halaman Inventori menyegarkan dirinya sendiri
    var semua = $('#mtSemua', el);
    if (semua) semua.onchange = function () { $$('[data-pilih]', el).forEach(function (c) { c.checked = semua.checked; }); };
    var kp = $('#mtKirimPerlu', el);
    if (kp) kp.onclick = function () {
      var item = $$('tr[data-mt]', el).filter(function (r) { return r.querySelector('[data-pilih]').checked; }).map(function (r) {
        return { produk_id: r.dataset.mt, qty: +r.querySelector('[data-qty]').value || 0, satuan: r.querySelector('[data-sat]').value };
      }).filter(function (x) { return x.qty > 0; });
      if (!item.length) { Toast.galat('Centang obat dan isi jumlahnya.'); return; }
      kirim('gudang', 'etalase', item, 'Isi ulang etalase', kp, nanti).then(function (r) { if (!r.latar) return segar(); item.forEach(function (x) { var b = $('tr[data-mt="' + x.produk_id + '"]', el); if (b) b.remove(); }); if (!$('tr[data-mt]', el)) kp.disabled = true; }).catch(function () { });
    };
    // pindah manual
    var p = null, arah = 'gudang', f = $('#mtForm', el), sat = $('#mtSat', el), info = $('#mtInfo', el);
    function infoP() {
      if (!p) { info.textContent = ''; return; }
      var L = Barang.stokLokasi(p); info.innerHTML = 'Etalase <b>' + esc(Barang.rincian(p, L.etalaseJual)) + '</b> · Gudang <b>' + esc(Barang.rincian(p, L.gudangJual)) + '</b>' + (L.etalase > L.etalaseJual || L.gudang > L.gudangJual ? ' · ada yang kedaluwarsa' : '');
    }
    Barang.pilihProduk($('#mtCari', el), function (pr) { p = pr; Tarik.tutup(); $('#mtCari', el).value = pr.nama; sat.innerHTML = opsiSat(pr, (Barang.satuanTurun(pr)[1] || pr.satuan[0])[0]); infoP(); $('#mtQty', el).focus(); });
    $('#mtArah', el).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; arah = b.dataset.v; $$('#mtArah button', el).forEach(function (x) { x.classList.toggle('aktif', x === b); }); };
    f.onsubmit = function (e) {
      e.preventDefault();
      if (!p) { Toast.galat('Pilih obatnya dulu.'); return; }
      var q = +$('#mtQty', el).value || 0; if (q <= 0) { Toast.galat('Isi jumlah yang dipindah.'); return; }
      kirim(arah, arah === 'gudang' ? 'etalase' : 'gudang', [{ produk_id: p.id, qty: q, satuan: sat.value }], $('#mtCat', el).value, $('#mtKirim', el), nanti).then(function (r) { if (!r.latar) return segar(); p = null; f.reset(); sat.innerHTML = ''; infoP(); if (Router.kini) Router.kini.isian = false; }).catch(function () { });
    };
  }
  return {
    // Tab di Inventori (Owner)
    tab: function (ctx, w) {
      w.innerHTML = '<div class="kerangka" style="height:240px"></div>';
      Q('mutasi.data', {}).then(function (d) { if (ctx.basi()) return; pasang(w, d, function () { Router.muatUlang(); }); }).catch(function (er) { if (!ctx.basi()) w.innerHTML = '<div class="kosong">' + esc(er.message) + '</div>'; });
    },
    // Jendela (kasir di Cek Stok, atau dari lencana)
    buka: function () {
      if (navigator.onLine === false && !(Antrean.bisaAntre() && Data.punya('mutasi.data', {})) && !Barang.online()) return;
      Modal.buka({
        judul: 'Mutasi Gudang ⇄ Etalase', laci: true, lebar: true, isi: '<div id="mtIsi"><div class="kerangka" style="height:240px"></div></div>',
        saatBuka: function (lp) {
          var el = lp.querySelector('#mtIsi');
          var muat = function (paksa) { Q('mutasi.data', {}, paksa ? { paksa: true } : {}).then(function (d) { pasang(el, d, function () { muat(true); }); }).catch(function (er) { el.innerHTML = '<div class="kosong">' + esc(er.message) + '</div>'; }); };
          muat(true);
        }
      });
    }
  };
})();
