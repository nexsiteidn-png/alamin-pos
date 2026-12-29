/* =====================================================================
 * ALAMIN POS — Notifikasi WhatsApp (Fonnte) & Email (BERSAMA) · Tahap 6
 * Pola gas-notifikasi-wa-crm:
 *  - Antrean non-blocking: logika hanya MENULIS baris ke tab Antrean_Notif; pengiriman ke Fonnte/Gmail
 *    dikerjakan adaptor (Notifikasi.gs) di luar lock, oleh pemicu rutin atau tombol "Kirim sekarang".
 *  - Dua lapis saklar: saklar per kanal (email / WA) + daftar penerima.
 *  - Token Fonnte hanya di Script Properties (FONNTE_TOKEN), tidak pernah ke Sheets/peramban.
 *  - Nomor disimpan 08…, dikirim 62….
 * Kejadian Tahap 6: ringkasan mingguan untuk Owner (Senin pagi) — stok menipis/habis, kedaluwarsa
 * H-90/H-60/H-30, faktur PBF jatuh tempo, dan Surat Pesanan yang menunggu persetujuan.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {}; CC.daftar = CC.daftar || function (n, d) { CC.A[n] = d; };

CC.NOTIF_EVENT = { ringkasan: 'Ringkasan mingguan', uji: 'Pesan uji' };
CC.NOTIF_JADWAL = 'Setiap Senin mulai pukul 07.00';
CC.NOTIF_MAKS_BARIS = { wa: 8, email: 40 };

CC.hp62_ = function (hp) {
  var d = String(hp || '').replace(/\D/g, '');
  if (d.indexOf('0') === 0) d = '62' + d.slice(1); else if (d.indexOf('8') === 0) d = '62' + d;
  return d;
};
CC.hp08_ = function (hp) { var d = CC.hp62_(hp); return d.indexOf('62') === 0 ? '0' + d.slice(2) : d; };
CC.hpWaValid_ = function (hp) { return /^628\d{7,12}$/.test(CC.hp62_(hp)); };
CC.rpTeks_ = function (n) { n = Math.round(CC.angka(n)); return (n < 0 ? '-Rp ' : 'Rp ') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
CC.BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
CC.HARI_NAMA = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
CC.tglPanjang_ = function (t) { t = String(t || '').slice(0, 10); return +t.slice(8, 10) + ' ' + CC.BULAN_PANJANG[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4); };
CC.tglHari_ = function (t) { var d = CC.dariTgl(t + ' 12:00'); return CC.HARI_NAMA[CC.lokal(d).getUTCDay()] + ', ' + CC.tglPanjang_(t); };
CC.escHtml_ = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
CC.samarTujuan_ = function (kanal, t) {
  t = String(t || '');
  if (kanal === 'wa') return t.length > 6 ? t.slice(0, 4) + '••••' + t.slice(-3) : t;
  var i = t.indexOf('@'); return i > 2 ? t.slice(0, 2) + '•••' + t.slice(i) : t;
};

/* ---------- Setelan ---------- */
CC.daftarEmail_ = function (s) { return String(s || '').split(/[\s,;]+/).map(CC.normEmail).filter(Boolean); };
CC.daftarWa_ = function (s) { return String(s || '').split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean); };
CC.emailOwner_ = function () {
  return CC.env.db.all('Pengguna').filter(function (u) { return u.peran === 'owner' && CC.bool(u.aktif) && CC.emailValid(u.email); }).map(function (u) { return CC.normEmail(u.email); });
};
CC.setelanNotif_ = function (s) {
  s = s || CC.setelan();
  var ke = CC.daftarEmail_(s.notif_email_ke);
  return { email: CC.bool(s.notif_email_aktif), wa: CC.bool(s.notif_wa_aktif), emailKe: ke, emailKeEfektif: ke.length ? ke : CC.emailOwner_(),
    waKe: CC.daftarWa_(s.notif_wa_ke).map(CC.hp08_) };
};

/* ---------- Isi ringkasan mingguan ---------- */
CC.ringkasanMingguan_ = function () {
  var db = CC.env.db, s = CC.setelan(), hari = CC.tglStr(), P = CC.peta(db.all('Produk'));
  var aktif = db.all('Produk').filter(function (p) { return CC.bool(p.aktif); });
  var habis = [], menipis = [];
  aktif.forEach(function (p) {
    var st = CC.angka(p.stok), min = CC.angka(p.stok_min), x = { nama: p.nama, stok: st, min: min, satuan: p.satuan_dasar || '' };
    if (st <= 0 && min > 0) habis.push(x); else if (min > 0 && st <= min) menipis.push(x);
  });
  menipis.sort(function (a, b) { return a.stok / (a.min || 1) - b.stok / (b.min || 1); });
  habis.sort(function (a, b) { return a.nama.localeCompare(b.nama); });
  var ed = { lewat: [], h30: [], h60: [], h90: [] };
  db.all('Batch').forEach(function (b) {
    var sisa = CC.angka(b.sisa); if (sisa <= 0 || !b.ed) return;
    var t = String(b.ed).slice(0, 10), h = CC.selisihHari(hari, t); if (h > 90) return;
    var p = P[b.produk_id] || {}, x = { nama: p.nama || b.produk_id, batch: b.no_batch || '-', ed: t, hari: h, sisa: sisa, satuan: p.satuan_dasar || '', nilai: Math.round(sisa * CC.angka(b.hpp || p.hpp)) };
    (h <= 0 ? ed.lewat : h <= 30 ? ed.h30 : h <= 60 ? ed.h60 : ed.h90).push(x);
  });
  Object.keys(ed).forEach(function (k) { ed[k].sort(function (a, b) { return a.hari - b.hari; }); });
  var S = CC.peta(db.all('Supplier')), fLewat = [], fDekat = [];
  if (CC.ringkasFaktur_) db.all('Faktur_Pembelian').forEach(function (f) {
    var r = CC.ringkasFaktur_(f, S, hari); if (r.sisa <= 0) return;
    if (r.level === 'lewat') fLewat.push(r); else if (r.level === 'dekat') fDekat.push(r);
  });
  fLewat.sort(function (a, b) { return a.hari - b.hari; }); fDekat.sort(function (a, b) { return a.hari - b.hari; });
  var spMenunggu = [];
  try { spMenunggu = db.all('Surat_Pesanan').filter(function (r) { return r.status === 'menunggu'; }).map(function (r) { return { supplier: (S[r.supplier_id] || {}).nama || '-', jenis: (CC.SP_JENIS && CC.SP_JENIS[r.jenis] || {}).label || r.jenis, item: (CC.json(r.baris, []) || []).length }; }); } catch (e) { }
  var jumlah = { habis: habis.length, menipis: menipis.length, lewat: ed.lewat.length, h30: ed.h30.length, h60: ed.h60.length, h90: ed.h90.length,
    fakturLewat: fLewat.length, fakturDekat: fDekat.length, sp: spMenunggu.length };
  var total = Object.keys(jumlah).reduce(function (a, k) { return a + jumlah[k]; }, 0);
  var nilai = function (a) { return a.reduce(function (t, x) { return t + (x.nilai || x.sisa || 0); }, 0); };
  var apotek = s.nama_apotek || 'Apotek', subjek = 'Ringkasan mingguan ' + apotek + ' · ' + CC.tglPanjang_(hari) + (total ? ' · ' + total + ' perlu perhatian' : ' · semua aman');

  // ---- WhatsApp (teks, *tebal*) ----
  var M = CC.NOTIF_MAKS_BARIS.wa, L = ['*Ringkasan Mingguan — ' + apotek + '*', CC.tglHari_(hari), ''];
  function daftarWa(arr, fn) { arr.slice(0, M).forEach(function (x) { L.push('   - ' + fn(x)); }); if (arr.length > M) L.push('   - … dan ' + (arr.length - M) + ' lainnya'); }
  if (!total) L.push('✅ Semua aman: tidak ada stok menipis, obat mendekati kedaluwarsa (≤ 90 hari), maupun faktur jatuh tempo.');
  if (habis.length || menipis.length) {
    L.push('*Stok*');
    if (habis.length) { L.push('• Habis: ' + habis.length + ' obat'); daftarWa(habis, function (x) { return x.nama + ' (min ' + x.min + ' ' + x.satuan + ')'; }); }
    if (menipis.length) { L.push('• Menipis: ' + menipis.length + ' obat'); daftarWa(menipis, function (x) { return x.nama + ' — sisa ' + x.stok + '/' + x.min + ' ' + x.satuan; }); }
    L.push('');
  }
  if (jumlah.lewat + jumlah.h30 + jumlah.h60 + jumlah.h90) {
    L.push('*Kedaluwarsa (ED)*');
    [['lewat', 'Sudah lewat ED'], ['h30', 'ED ≤ 30 hari'], ['h60', 'ED 31–60 hari'], ['h90', 'ED 61–90 hari']].forEach(function (g) {
      var a = ed[g[0]]; if (!a.length) return;
      L.push('• ' + g[1] + ': ' + a.length + ' batch (' + CC.rpTeks_(nilai(a)) + ')');
      daftarWa(a, function (x) { return x.nama + ' · ' + x.batch + ' · ED ' + CC.tglPanjang_(x.ed) + ' · sisa ' + x.sisa + ' ' + x.satuan; });
    });
    L.push('');
  }
  if (fLewat.length || fDekat.length) {
    L.push('*Faktur PBF*');
    if (fLewat.length) { L.push('• Lewat jatuh tempo: ' + fLewat.length + ' (' + CC.rpTeks_(fLewat.reduce(function (t, f) { return t + f.sisa; }, 0)) + ')'); daftarWa(fLewat, function (f) { return f.supplier + ' · ' + f.no + ' · lewat ' + Math.abs(f.hari) + ' hari · ' + CC.rpTeks_(f.sisa); }); }
    if (fDekat.length) { L.push('• Jatuh tempo ≤ 7 hari: ' + fDekat.length + ' (' + CC.rpTeks_(fDekat.reduce(function (t, f) { return t + f.sisa; }, 0)) + ')'); daftarWa(fDekat, function (f) { return f.supplier + ' · ' + f.no + ' · ' + (f.hari === 0 ? 'hari ini' : f.hari + ' hari lagi') + ' · ' + CC.rpTeks_(f.sisa); }); }
    L.push('');
  }
  if (spMenunggu.length) { L.push('*Surat Pesanan*'); L.push('• Menunggu persetujuan apoteker: ' + spMenunggu.length); L.push(''); }
  L.push('_Dikirim otomatis oleh ' + (s.nama_app || 'AL AMIN POS') + '. Detail di menu Dashboard, Inventori & Supplier._');
  var teks = L.join('\n');

  // ---- Email (HTML bergaya inline) ----
  var E = CC.escHtml_, warna = /^#[0-9a-f]{6}$/i.test(s.warna || '') ? s.warna : '#F97316', ME = CC.NOTIF_MAKS_BARIS.email;
  function blok(judul, ket, kolom, arr, baris, warnaChip) {
    if (!arr.length) return '';
    var h = '<h3 style="margin:22px 0 6px;font-size:15px;color:#111827">' + E(judul) + ' <span style="display:inline-block;background:' + (warnaChip || '#FEF3C7') + ';color:#111827;border-radius:999px;padding:1px 9px;font-size:12px;font-weight:600">' + arr.length + '</span></h3>' +
      (ket ? '<div style="font-size:12px;color:#6B7280;margin-bottom:6px">' + E(ket) + '</div>' : '') +
      '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px"><tr>' + kolom.map(function (k) { return '<th style="text-align:' + (k[1] || 'left') + ';padding:6px 8px;background:#F9FAFB;border-bottom:1px solid #E5E7EB;color:#374151;font-weight:600">' + E(k[0]) + '</th>'; }).join('') + '</tr>';
    arr.slice(0, ME).forEach(function (x) { h += '<tr>' + baris(x).map(function (v, i) { return '<td style="padding:6px 8px;border-bottom:1px solid #F3F4F6;text-align:' + (kolom[i][1] || 'left') + '">' + E(v) + '</td>'; }).join('') + '</tr>'; });
    if (arr.length > ME) h += '<tr><td colspan="' + kolom.length + '" style="padding:6px 8px;color:#6B7280">… dan ' + (arr.length - ME) + ' lainnya — lihat aplikasi</td></tr>';
    return h + '</table>';
  }
  var kpi = [['Stok habis', jumlah.habis, '#FEE2E2'], ['Stok menipis', jumlah.menipis, '#FEF3C7'], ['ED ≤ 90 hari', jumlah.lewat + jumlah.h30 + jumlah.h60 + jumlah.h90, '#FEF3C7'], ['Faktur jatuh tempo', jumlah.fakturLewat + jumlah.fakturDekat, '#DBEAFE']];
  var html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:680px;margin:0 auto;color:#1F2937">' +
    '<div style="background:' + warna + ';color:#fff;padding:18px 22px;border-radius:12px 12px 0 0"><div style="font-size:12px;opacity:.9">' + E(CC.tglHari_(hari)) + '</div><div style="font-size:20px;font-weight:700;margin-top:2px">Ringkasan Mingguan</div><div style="font-size:14px;opacity:.95">' + E(apotek) + '</div></div>' +
    '<div style="border:1px solid #E5E7EB;border-top:0;border-radius:0 0 12px 12px;padding:18px 22px">' +
    '<table role="presentation" cellpadding="0" cellspacing="6" style="width:100%"><tr>' + kpi.map(function (k) { return '<td style="background:' + k[2] + ';border-radius:10px;padding:10px 12px;width:25%"><div style="font-size:11px;color:#4B5563">' + E(k[0]) + '</div><div style="font-size:22px;font-weight:700">' + k[1] + '</div></td>'; }).join('') + '</tr></table>' +
    (!total ? '<p style="background:#DCFCE7;color:#166534;padding:12px 14px;border-radius:10px">✅ Semua aman: tidak ada stok menipis, obat mendekati kedaluwarsa (≤ 90 hari), maupun faktur jatuh tempo.</p>' : '') +
    blok('Stok habis', 'Obat aktif dengan stok 0', [['Obat'], ['Stok minimum', 'right']], habis, function (x) { return [x.nama, x.min + ' ' + x.satuan]; }, '#FEE2E2') +
    blok('Stok menipis', 'Di bawah atau sama dengan stok minimum', [['Obat'], ['Sisa', 'right'], ['Minimum', 'right']], menipis, function (x) { return [x.nama, x.stok + ' ' + x.satuan, x.min + ' ' + x.satuan]; }) +
    blok('Sudah lewat kedaluwarsa', 'Pisahkan dari rak; bisa diretur ke PBF lewat Inventori › Batch', [['Obat'], ['Batch'], ['ED'], ['Sisa', 'right'], ['Nilai', 'right']], ed.lewat, function (x) { return [x.nama, x.batch, CC.tglPanjang_(x.ed), x.sisa + ' ' + x.satuan, CC.rpTeks_(x.nilai)]; }, '#FEE2E2') +
    blok('Kedaluwarsa ≤ 30 hari (H-30)', '', [['Obat'], ['Batch'], ['ED'], ['Sisa', 'right'], ['Nilai', 'right']], ed.h30, function (x) { return [x.nama, x.batch, CC.tglPanjang_(x.ed), x.sisa + ' ' + x.satuan, CC.rpTeks_(x.nilai)]; }) +
    blok('Kedaluwarsa 31–60 hari (H-60)', '', [['Obat'], ['Batch'], ['ED'], ['Sisa', 'right'], ['Nilai', 'right']], ed.h60, function (x) { return [x.nama, x.batch, CC.tglPanjang_(x.ed), x.sisa + ' ' + x.satuan, CC.rpTeks_(x.nilai)]; }) +
    blok('Kedaluwarsa 61–90 hari (H-90)', '', [['Obat'], ['Batch'], ['ED'], ['Sisa', 'right'], ['Nilai', 'right']], ed.h90, function (x) { return [x.nama, x.batch, CC.tglPanjang_(x.ed), x.sisa + ' ' + x.satuan, CC.rpTeks_(x.nilai)]; }) +
    blok('Faktur PBF lewat jatuh tempo', '', [['Supplier'], ['No. faktur'], ['Jatuh tempo'], ['Sisa tagihan', 'right']], fLewat, function (f) { return [f.supplier, f.no, CC.tglPanjang_(f.jatuh_tempo) + ' (lewat ' + Math.abs(f.hari) + ' hari)', CC.rpTeks_(f.sisa)]; }, '#FEE2E2') +
    blok('Faktur PBF jatuh tempo ≤ 7 hari', '', [['Supplier'], ['No. faktur'], ['Jatuh tempo'], ['Sisa tagihan', 'right']], fDekat, function (f) { return [f.supplier, f.no, CC.tglPanjang_(f.jatuh_tempo), CC.rpTeks_(f.sisa)]; }, '#DBEAFE') +
    blok('Surat Pesanan menunggu persetujuan apoteker', '', [['Supplier'], ['Jenis'], ['Item', 'right']], spMenunggu, function (x) { return [x.supplier, x.jenis, x.item]; }, '#DBEAFE') +
    '<p style="font-size:12px;color:#6B7280;margin-top:22px;border-top:1px solid #E5E7EB;padding-top:12px">Dikirim otomatis oleh ' + E(s.nama_app || 'AL AMIN POS') + ' ' + E(CC.NOTIF_JADWAL.toLowerCase()) + '. Ubah penerima atau matikan di Pengaturan › Notifikasi.</p></div></div>';
  return { tanggal: hari, subjek: subjek, teks: teks, html: html, jumlah: jumlah, total: total };
};

/* ---------- Antrean ---------- */
CC.antreNotif_ = function (event, ref, daftar) {
  var rows = (daftar || []).map(function (d) {
    return { id: CC.uid_ ? CC.uid_('n-', 10) : 'n-' + CC.env.uuid().slice(0, 10), kanal: d.kanal, tujuan: d.tujuan, nama: CC.teks(d.nama, 80), subjek: CC.teks(d.subjek, 200),
      pesan: CC.teks(d.pesan, 30000), html: CC.teks(d.html, 45000), event: event, ref: CC.teks(ref, 60), status: 'antri', percobaan: 0, dibuat: CC.waktuStr(), dikirim: '', galat: '', diambil: '', respon: '' };
  });
  if (rows.length) { CC.env.db.insert('Antrean_Notif', rows); if (CC.env.notif) CC.env.notif.tandai(); }
  return rows.map(function (r) { return r.id; });
};
/* Masukkan ringkasan mingguan ke antrean sesuai setelan. Hasil: { n, ringkasan, lewati } */
CC.antreRingkasan_ = function (oleh) {
  var st = CC.setelanNotif_(), r = CC.ringkasanMingguan_(), d = [], lewati = [];
  if (st.email) { if (st.emailKeEfektif.length) st.emailKeEfektif.forEach(function (e) { d.push({ kanal: 'email', tujuan: e, subjek: r.subjek, pesan: r.teks.replace(/[*_]/g, ''), html: r.html }); }); else lewati.push('email: belum ada penerima'); }
  else lewati.push('email nonaktif');
  if (st.wa) {
    if (!CC.env.rahasia.ada('FONNTE_TOKEN')) lewati.push('WhatsApp: token Fonnte belum diisi');
    else if (!st.waKe.length) lewati.push('WhatsApp: belum ada nomor tujuan');
    else st.waKe.forEach(function (h) { d.push({ kanal: 'wa', tujuan: CC.hp62_(h), pesan: r.teks }); });
  } else lewati.push('WhatsApp nonaktif');
  var ids = CC.antreNotif_('ringkasan', r.tanggal, d);
  return { n: ids.length, ids: ids, ringkasan: { subjek: r.subjek, jumlah: r.jumlah, total: r.total }, lewati: lewati, oleh: oleh || '' };
};
CC.ringkasAntrean_ = function (r) {
  return { id: r.id, kanal: r.kanal, tujuan: CC.samarTujuan_(r.kanal, r.tujuan), event: CC.NOTIF_EVENT[r.event] || r.event || '', subjek: r.subjek || '', status: r.status || '',
    percobaan: CC.angka(r.percobaan), dibuat: r.dibuat || '', dikirim: r.dikirim || '', galat: r.galat || '', respon: r.respon || '' };
};
/* Senin berikutnya (atau hari ini bila Senin sebelum 07.00) */
CC.jadwalNotifBerikut_ = function () {
  var now = CC.lokal(CC.env.now()), hari = CC.tglStr(), dow = now.getUTCDay(), jam = now.getUTCHours();
  var tambah = dow === 1 && jam < 7 ? 0 : ((8 - dow) % 7 || 7);
  return CC.tambahHari(hari, tambah) + ' 07:00';
};

/* ---------- Aksi ---------- */
CC.daftar('notif.info', {
  roles: ['owner'],
  fn: function () {
    var s = CC.setelan(), st = CC.setelanNotif_(s), N = CC.env.notif || {};
    var riwayat = CC.env.db.all('Antrean_Notif').filter(function (r) { return r.kanal !== 'push'; }).slice(-40).reverse().map(CC.ringkasAntrean_);
    return { setelan: { email: st.email, wa: st.wa, emailKe: st.emailKe.join(', '), waKe: st.waKe.join(', ') }, emailOwner: CC.emailOwner_(),
      waToken: CC.env.rahasia.ada('FONNTE_TOKEN'), waSamar: CC.env.rahasia.ada('FONNTE_TOKEN') ? CC.env.rahasia.samar('FONNTE_TOKEN') : '',
      kuotaEmail: N.kuotaEmail ? N.kuotaEmail() : null, terakhir: N.info ? N.info() : null, berikut: CC.jadwalNotifBerikut_(), jadwal: CC.NOTIF_JADWAL,
      riwayat: riwayat, antri: riwayat.filter(function (r) { return r.status === 'antri' || r.status === 'proses'; }).length, demo: CC.env.mode === 'demo' };
  }
});
CC.daftar('notif.simpan', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var f = {}, email = CC.bool(p.email), wa = CC.bool(p.wa), ke = CC.daftarEmail_(p.emailKe), waKe = CC.daftarWa_(p.waKe);
    var salahE = ke.filter(function (e) { return !CC.emailValid(e); }); if (salahE.length) f.emailKe = 'Email tidak valid: ' + salahE.join(', ');
    if (ke.length > 5) f.emailKe = 'Maksimal 5 alamat email.';
    var salahW = waKe.filter(function (h) { return !CC.hpWaValid_(h); }); if (salahW.length) f.waKe = 'Nomor WA tidak valid: ' + salahW.join(', ') + ' (contoh 0812xxxxxxx)';
    if (waKe.length > 5) f.waKe = 'Maksimal 5 nomor WA.';
    if (email && !ke.length && !CC.emailOwner_().length) f.emailKe = 'Isi minimal satu alamat email penerima.';
    if (wa && !waKe.length) f.waKe = 'Isi minimal satu nomor WhatsApp penerima.';
    if (wa && !CC.env.rahasia.ada('FONNTE_TOKEN')) f.wa = 'Isi token Fonnte dulu di Pengaturan › Integrasi.';
    if (Object.keys(f).length) throw CC.galat('VALIDATION', f[Object.keys(f)[0]], f);
    CC.simpanSetelan_({ notif_email_aktif: email ? 'ya' : 'tidak', notif_wa_aktif: wa ? 'ya' : 'tidak', notif_email_ke: ke.join(', '), notif_wa_ke: waKe.map(CC.hp08_).join(', ') });
    CC.audit(ctx, 'notif.simpan', 'Email ' + (email ? 'aktif' : 'mati') + ', WA ' + (wa ? 'aktif' : 'mati') + ', ' + (ke.length || 'pemilik') + ' email, ' + waKe.length + ' nomor WA');
    return { ok: true };
  }
});
CC.daftar('notif.pratinjau', {
  roles: ['owner'],
  fn: function () { var r = CC.ringkasanMingguan_(); return { subjek: r.subjek, teks: r.teks, html: r.html, jumlah: r.jumlah, total: r.total }; }
});
/* Kirim sekarang: jenis 'ringkasan' (ke semua penerima di setelan) atau 'uji' (satu kanal & tujuan). Bukan aksi "tulis":
   antrean ditulis dalam lock pendek, lalu pengiriman ke Fonnte/Gmail dikerjakan di luar lock. */
CC.daftar('notif.kirim', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var hasil, jenis = p.jenis === 'uji' ? 'uji' : 'ringkasan';
    if (jenis === 'uji') {
      var kanal = p.kanal === 'wa' ? 'wa' : 'email', tujuan = String(p.tujuan || '').trim(), s = CC.setelan();
      if (kanal === 'email' && !CC.emailValid(tujuan)) throw CC.galat('VALIDATION', 'Alamat email tidak valid.', { tujuan: 'Email tidak valid' });
      if (kanal === 'wa') {
        if (!CC.env.rahasia.ada('FONNTE_TOKEN')) throw CC.galat('VALIDATION', 'Isi token Fonnte dulu di Pengaturan › Integrasi.');
        if (!CC.hpWaValid_(tujuan)) throw CC.galat('VALIDATION', 'Nomor WhatsApp tidak valid (contoh 0812xxxxxxx).', { tujuan: 'Nomor tidak valid' });
        tujuan = CC.hp62_(tujuan);
      }
      var teks = 'Pesan uji dari ' + (s.nama_app || 'AL AMIN POS') + ' (' + (s.nama_apotek || 'Apotek') + ').\nBila pesan ini sampai, notifikasi ' + (kanal === 'wa' ? 'WhatsApp' : 'email') + ' sudah siap. — ' + CC.waktuStr();
      hasil = { ids: CC.env.lock(function () { return CC.antreNotif_('uji', ctx.user.nama, [{ kanal: kanal, tujuan: tujuan, subjek: 'Pesan uji ' + (s.nama_app || 'AL AMIN POS'), pesan: teks,
        html: '<div style="font-family:Arial,sans-serif"><p>' + CC.escHtml_(teks).replace(/\n/g, '<br>') + '</p></div>' }]); }) };
    } else {
      hasil = CC.env.lock(function () { var r = CC.antreRingkasan_('Manual · ' + ctx.user.nama); CC.audit(ctx, 'notif.kirim', 'Ringkasan mingguan dikirim manual ke ' + r.n + ' penerima'); return r; });
      if (!hasil.n) throw CC.galat('VALIDATION', 'Tidak ada penerima aktif: ' + hasil.lewati.join('; ') + '.');
    }
    var kirim = CC.env.notif ? CC.env.notif.proses({ ids: hasil.ids }) : [];
    var ok = kirim.filter(function (k) { return k.ok; }).length;
    return { jenis: jenis, n: hasil.ids.length, terkirim: ok, gagal: kirim.length - ok, hasil: kirim.map(function (k) { return { kanal: k.kanal, tujuan: CC.samarTujuan_(k.kanal, k.tujuan), ok: k.ok, pesan: k.galat || k.respon || '' }; }),
      lewati: hasil.lewati || [] };
  }
});
