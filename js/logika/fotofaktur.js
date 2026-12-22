/* =====================================================================
 * Logika bersama — Input faktur PBF dari FOTO (AI Google Gemini)
 * Dipakai server (Logika_17_FotoFaktur.gs), mode demo, dan uji Node.
 *  - Foto (1–4 halaman) → Gemini membaca → JSON faktur
 *  - Hasil dirapikan (tanggal, ED, angka Indonesia, diskon baris, bonus, PPN efektif)
 *  - Dicocokkan ke Supplier, Produk & satuan (ingat padanan nama per PBF: Alias_Produk)
 *  - HASIL = SARAN: tidak menulis stok. Owner memeriksa di formulir Terima barang lalu menyimpan (stok.masuk).
 * Kunci API hanya di Script Properties (GEMINI_API_KEY) lewat CC.env.ai — tidak pernah ke peramban/log.
 * ===================================================================== */

CC.AI_MODEL_BAWAAN = 'gemini-flash-latest';
/* Rekomendasi (dicek 21 Des 2026). Daftar lengkap diambil langsung dari akun Gemini Anda (ai.model). */
CC.AI_REKOMENDASI = [
  { id: 'gemini-flash-latest', ket: 'Flash terbaru — alias resmi, ikut diperbarui Google (disarankan)' },
  { id: 'gemini-3.5-flash-lite', ket: 'Flash-Lite 3.5 — versi tetap, paling hemat & cepat' }
];
CC.AI_FOTO_MAKS = 4;

CC.PROMPT_FAKTUR = [
  'Anda membaca FOTO FAKTUR PEMBELIAN OBAT dari PBF (Pedagang Besar Farmasi) di Indonesia untuk sebuah apotek.',
  'Bila ada lebih dari satu foto, semuanya halaman dari faktur yang SAMA (urut). Gabungkan semua baris barang.',
  'Ambil data PERSIS seperti tertulis. Jangan menebak atau mengarang. Bila tidak terbaca, isi "" atau 0 lalu sebut nama kolomnya di "ragu".',
  'Aturan:',
  '- Tanggal Indonesia ditulis hari/bulan/tahun (mis. 19-12-2026 atau 19/12/26). Keluarkan YYYY-MM-DD.',
  '- ED/kedaluwarsa sering hanya bulan/tahun (mis. 08/2029, AGT-29, 2029-08). Keluarkan YYYY-MM bila tanpa tanggal; YYYY-MM-DD bila ada tanggalnya.',
  '- Angka rupiah format Indonesia: titik = ribuan, koma = desimal (1.234.567,50 → 1234567.5). Keluarkan angka biasa tanpa Rp.',
  '- qty = jumlah yang dibeli/ditagih (tanpa bonus). bonus = jumlah gratis/bonus/free bila ada (selain itu 0).',
  '- satuan = satuan jual di faktur (BOX, STRIP, BTL, TUBE, PCS, dst.) seperti tertulis.',
  '- harga = harga satuan SEBELUM diskon baris. diskon_persen = diskon baris dalam persen (0 bila tidak ada). diskon_rp = potongan baris dalam rupiah (0 bila tidak ada).',
  '- subtotal = jumlah baris seperti tertulis (biasanya setelah diskon baris, sebelum PPN).',
  '- Jangan memasukkan baris subtotal, diskon faktur, DPP, PPN, materai, atau total sebagai barang.',
  '- diskon_faktur = potongan untuk seluruh faktur (mis. cash discount) dalam rupiah; 0 bila tidak ada.',
  '- ppn_persen = tarif PPN tertulis; ppn_rp = nominal PPN tertulis; total = total akhir yang harus dibayar.',
  '- supplier = nama PBF penerbit faktur (bukan nama apotek pembeli). npwp bila tertulis.',
  '- kode = kode barang di faktur bila ada.'
].join('\n');

/* Skema keluaran terstruktur Gemini (OpenAPI subset). Bila model menolak skema, server mengulang tanpa skema. */
CC.SKEMA_FAKTUR = {
  type: 'OBJECT',
  properties: {
    supplier: { type: 'STRING' }, npwp: { type: 'STRING' }, no_faktur: { type: 'STRING' },
    tanggal: { type: 'STRING' }, jatuh_tempo: { type: 'STRING' },
    barang: {
      type: 'ARRAY', items: {
        type: 'OBJECT',
        properties: {
          nama: { type: 'STRING' }, kode: { type: 'STRING' }, no_batch: { type: 'STRING' }, ed: { type: 'STRING' },
          qty: { type: 'NUMBER' }, bonus: { type: 'NUMBER' }, satuan: { type: 'STRING' }, harga: { type: 'NUMBER' },
          diskon_persen: { type: 'NUMBER' }, diskon_rp: { type: 'NUMBER' }, subtotal: { type: 'NUMBER' },
          ragu: { type: 'ARRAY', items: { type: 'STRING' } }
        },
        required: ['nama', 'qty', 'satuan', 'harga']
      }
    },
    diskon_faktur: { type: 'NUMBER' }, ppn_persen: { type: 'NUMBER' }, ppn_rp: { type: 'NUMBER' }, total: { type: 'NUMBER' },
    catatan: { type: 'STRING' }, ragu: { type: 'ARRAY', items: { type: 'STRING' } }
  },
  required: ['barang']
};

/* ---------- Normalisasi teks untuk pencocokan nama ---------- */
CC.KATA_ABAIKAN_ = ('tab tablet tabs tablets tbl kaplet kapl kpl kap kaps kapsul caps cap capsul capsule kapsl btl botol bottle box bx dus ds dos ' +
  'strip str strp stp blister tube tb sachet sach sct sch pcs pc biji bh buah fls flc flacon syr sirup syrup susp suspensi drop drops ' +
  'inj injeksi amp ampul vial pot salep cream krim gel ml mg gr g mcg iu x isi dan with plus hcl hci hydrochloride hidroklorida ' +
  'na natrium sodium kalium potassium besilate besylate maleate maleat sulfate sulfat trihydrate trihidrat dihydrate citrate sitrat ' +
  'fc sr xr er ds dt od').split(' ');
CC.normNama_ = function (s) {
  return String(s || '').toLowerCase()
    .replace(/(\d)\s*[x×]\s*\d+(\s*(s|'s|tab|tablet|kap|kaps|caps|strip|str|blister))*/g, ' ')   // ukuran kemasan 10x10, 3 x 10's
    .replace(/@\s*\d+(\s*\w+)?/g, ' ').replace(/\bisi\s*\d+(\s*\w+)?/g, ' ')                      // @10, isi 30 tab
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)\s*(mg|ml|mcg|gr|g|iu|%)(?=[^a-z]|$)/g, '$1 $2')
    .replace(/[^a-z0-9.%]+/g, ' ').replace(/\s+/g, ' ').trim();
};
CC.tokenNama_ = function (s) {
  var kata = [], angka = [];
  CC.normNama_(s).split(' ').forEach(function (t) {
    if (!t || t === '.') return;
    if (/^\d+(\.\d+)?%?$/.test(t)) { angka.push(t.replace(/%$/, '')); return; }
    t = t.replace(/\.+$/, '');
    if (t && CC.KATA_ABAIKAN_.indexOf(t) < 0) kata.push(t);
  });
  return { kata: kata, angka: angka };
};
CC.dice_ = function (a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  var bg = {}, n = 0, cocok = 0, i;
  for (i = 0; i < a.length - 1; i++) { var x = a.substr(i, 2); bg[x] = (bg[x] || 0) + 1; n++; }
  for (i = 0; i < b.length - 1; i++) { var y = b.substr(i, 2); if (bg[y] > 0) { bg[y]--; cocok++; } }
  return 2 * cocok / (n + b.length - 1);
};
CC.miripKata_ = function (a, b) {
  if (a === b) return 1;
  var p = a.length <= b.length ? a : b, q = p === a ? b : a;
  if (p.length >= 3 && q.indexOf(p) === 0) return 0.85;      // singkatan: vit → vitamin, amox → amoxicillin
  var d = CC.dice_(a, b);
  return d >= 0.7 ? d : 0;
};
/* Skor 0–1 kemiripan nama di faktur (tf) dengan nama produk (tp). Kekuatan (angka) yang berbeda menurunkan skor tajam. */
CC.skorNama_ = function (tf, tp) {
  if (!tf.kata.length || !tp.kata.length) return 0;
  function terbaik(x, daftar) { var m = 0; daftar.forEach(function (y) { var s = CC.miripKata_(x, y); if (s > m) m = s; }); return m; }
  var jum = 0;
  tf.kata.forEach(function (x) { jum += terbaik(x, tp.kata); });
  tp.kata.forEach(function (y) { jum += terbaik(y, tf.kata); });
  var s = jum / (tf.kata.length + tp.kata.length);
  if (tp.angka.length) {
    var sama = tp.angka.filter(function (n) { return tf.angka.indexOf(n) > -1; }).length;
    if (!tf.angka.length) s *= 0.85;
    else if (!sama) s *= 0.35;                                  // 5 mg ≠ 10 mg
    else if (sama < tp.angka.length) s *= 0.8;
  } else if (tf.angka.length) s *= 0.92;
  return s;
};

/* ---------- Satuan ---------- */
CC.SINONIM_SATUAN_ = {
  box: ['box', 'bx', 'dus', 'ds', 'dos', 'kotak', 'krt', 'karton'], strip: ['strip', 'str', 'strp', 'stp', 'blister', 'blis', 'bls'],
  botol: ['botol', 'btl', 'fls', 'flc', 'flacon', 'bottle', 'bt'], tube: ['tube', 'tb', 'tub'], tablet: ['tablet', 'tab', 'tbl', 'kaplet', 'kpl'],
  kapsul: ['kapsul', 'kaps', 'kap', 'caps', 'cap', 'capsule'], sachet: ['sachet', 'sach', 'sct', 'sch', 'sc'], pak: ['pak', 'pack', 'pck', 'pk'],
  unit: ['unit', 'pcs', 'pc', 'buah', 'bh', 'set', 'piece'], lembar: ['lembar', 'lbr', 'lb', 'sheet'], ampul: ['ampul', 'amp', 'ampule'],
  vial: ['vial', 'vl'], pot: ['pot', 'jar'], rol: ['rol', 'roll']
};
CC.kanonSatuan_ = function (s) {
  s = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  var k = Object.keys(CC.SINONIM_SATUAN_);
  for (var i = 0; i < k.length; i++) if (CC.SINONIM_SATUAN_[k[i]].indexOf(s) > -1) return k[i];
  return s;
};
/* satuanProduk: [{satuan, isi}] → { satuan, cocok } */
CC.pilihSatuan_ = function (satFaktur, satuanProduk) {
  var kf = CC.kanonSatuan_(satFaktur);
  var tepat = satuanProduk.filter(function (s) { return CC.kanonSatuan_(s.satuan) === kf; })[0];
  if (tepat) return { satuan: tepat.satuan, cocok: true };
  if (satuanProduk.length === 1) return { satuan: satuanProduk[0].satuan, cocok: !kf };
  var besar = satuanProduk.slice().sort(function (a, b) { return CC.angka(b.isi) - CC.angka(a.isi); })[0];   // PBF umumnya menjual satuan terbesar
  return { satuan: besar ? besar.satuan : '', cocok: false };
};

/* ---------- Tanggal & angka dari AI ---------- */
CC.tglAi_ = function (s) {
  s = String(s || '').trim(); var m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + CC.pad(+m[2]) + '-' + CC.pad(+m[3]);
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/))) { var y = +m[3]; if (y < 100) y += 2000; return y + '-' + CC.pad(+m[2]) + '-' + CC.pad(+m[1]); }
  return '';
};
CC.tglValid_ = function (s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};
/* ED bulan/tahun → hari TERAKHIR bulan itu (konvensi kedaluwarsa obat). */
CC.edAi_ = function (s) {
  s = String(s || '').trim(); var m, bln = { jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };
  var t = CC.tglAi_(s); if (t && CC.tglValid_(t)) return t;
  if ((m = s.match(/^(\d{4})[\/.-](\d{1,2})$/))) return CC.akhirBulan_(+m[1], +m[2]);
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{2,4})$/))) return CC.akhirBulan_(+m[2] < 100 ? +m[2] + 2000 : +m[2], +m[1]);
  if ((m = s.toLowerCase().match(/^([a-z]{3})[a-z]*[\s\/.-]*(\d{2,4})$/)) && bln[m[1]]) return CC.akhirBulan_(+m[2] < 100 ? +m[2] + 2000 : +m[2], bln[m[1]]);
  return '';
};
CC.akhirBulan_ = function (y, b) {
  if (!(b >= 1 && b <= 12) || !(y >= 2000 && y <= 2100)) return '';
  var d = new Date(Date.UTC(y, b, 0)); return d.toISOString().slice(0, 10);
};
CC.angkaAi_ = function (v) {
  if (typeof v === 'number') return isFinite(v) ? Math.abs(v) : 0;
  var s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');      // 1.234,50
  else s = s.replace(/[.,](?=\d{3}(\D|$))/g, '');                          // 1.234.567
  var n = parseFloat(s); return isFinite(n) ? Math.abs(n) : 0;
};
CC.daftarRagu_ = function (x) { return (Array.isArray(x) ? x : []).map(function (r) { return CC.teks(r, 40).toLowerCase(); }).filter(Boolean).slice(0, 12); };

/* ---------- Rapikan jawaban AI ---------- */
CC.rapikanFakturAi_ = function (j, hari) {
  j = j || {};
  var barang = (Array.isArray(j.barang) ? j.barang : []).slice(0, 60).map(function (b) {
    b = b || {};
    var ragu = CC.daftarRagu_(b.ragu), qty = Math.round(CC.angkaAi_(b.qty)), bonus = Math.round(CC.angkaAi_(b.bonus)),
      harga = CC.angkaAi_(b.harga), dp = Math.min(100, CC.angkaAi_(b.diskon_persen)), dr = CC.angkaAi_(b.diskon_rp), sub = CC.angkaAi_(b.subtotal);
    var hitung = Math.max(0, qty * harga * (1 - dp / 100) - dr);
    if (!sub) sub = hitung;
    else if (hitung && Math.abs(sub - hitung) > Math.max(2, hitung * 0.02) && ragu.indexOf('subtotal') < 0) ragu.push('harga');   // baris tidak cocok → periksa
    var total = qty + bonus, net = total > 0 ? CC.bulat(sub / total, 2) : 0;
    var ed = CC.edAi_(b.ed), edTulis = String(b.ed || '').trim();
    if (!ed && ragu.indexOf('ed') < 0) ragu.push('ed');
    if (ed && ed <= hari && ragu.indexOf('ed') < 0) ragu.push('ed');
    if (!qty && ragu.indexOf('qty') < 0) ragu.push('qty');
    var nb = CC.teks(b.no_batch, 40).toUpperCase().replace(/\s+/g, '');
    if (!nb && ragu.indexOf('no_batch') < 0) ragu.push('no_batch');
    return { nama_faktur: CC.teks(b.nama, 120), kode: CC.teks(b.kode, 40), no_batch: nb, ed: ed, ed_tulis: CC.teks(edTulis, 20),
      qty: total, qty_beli: qty, bonus: bonus, satuan_faktur: CC.teks(b.satuan, 20), harga: net, harga_faktur: harga,
      diskon_persen: dp, diskon_rp: dr, subtotal: CC.bulat(sub, 2), ragu: ragu };
  }).filter(function (b) { return b.nama_faktur; });
  var ragu = CC.daftarRagu_(j.ragu);
  var tgl = CC.tglAi_(j.tanggal); if (!CC.tglValid_(tgl) || tgl > hari) { if (j.tanggal) ragu.push('tanggal'); tgl = ''; }
  var jt = CC.tglAi_(j.jatuh_tempo); if (!CC.tglValid_(jt) || (tgl && jt < tgl)) { if (j.jatuh_tempo) ragu.push('jatuh_tempo'); jt = ''; }
  var sub = barang.reduce(function (s, b) { return s + b.subtotal; }, 0), dk = Math.min(sub, CC.angkaAi_(j.diskon_faktur)),
    ppnRp = CC.angkaAi_(j.ppn_rp), ppnP = CC.angkaAi_(j.ppn_persen), dasar = sub - dk;
  var ppn = ppnRp > 0 && dasar > 0 ? CC.bulat(ppnRp / dasar * 100, 2) : Math.min(100, ppnP);      // PPN efektif (mis. 12% × DPP 11/12 = 11%)
  if (ppn > 30) { ragu.push('ppn'); ppn = 11; }
  var totalHitung = Math.round(dasar + dasar * ppn / 100), totalFoto = Math.round(CC.angkaAi_(j.total));
  return {
    supplier: CC.teks(j.supplier, 100), npwp: CC.teks(j.npwp, 30), no_faktur: CC.teks(j.no_faktur, 40).toUpperCase(),
    tanggal: tgl, jatuh_tempo: jt, diskon: Math.round(dk), ppn_persen: ppn,
    subtotal: Math.round(sub), total_hitung: totalHitung, total_foto: totalFoto,
    selisih: totalFoto ? totalFoto - totalHitung : 0,
    barang: barang, ragu: ragu, catatan: CC.teks(j.catatan, 300)
  };
};

/* ---------- Cocokkan supplier ---------- */
CC.normSupplier_ = function (s) { return CC.normNama_(s).replace(/\b(pt|cv|tbk|pbf|ud|persero|apotek|cabang|cab)\b/g, ' ').replace(/\s+/g, ' ').trim(); };
CC.cocokSupplier_ = function (nama, npwp, daftar) {
  var dn = String(npwp || '').replace(/\D/g, ''), nn = CC.normSupplier_(nama), hasil = { id: '', skor: 0 };
  daftar.forEach(function (s) {
    var skor = 0;
    if (dn.length >= 15 && String(s.npwp || '').replace(/\D/g, '') === dn) skor = 1;
    else if (nn) {
      var a = CC.normSupplier_(s.nama);
      skor = a === nn ? 1 : CC.skorNama_({ kata: nn.split(' '), angka: [] }, { kata: a.split(' '), angka: [] });
    }
    if (skor > hasil.skor) hasil = { id: s.id, skor: skor };
  });
  return hasil.skor >= 0.75 ? hasil : { id: '', skor: hasil.skor };
};

/* ---------- Cocokkan barang → produk (alias PBF dulu, lalu kemiripan nama/zat aktif + kekuatan) ---------- */
CC.cocokBarang_ = function (barang, supplierId) {
  var db = CC.env.db, produk = db.all('Produk').filter(function (p) { return CC.bool(p.aktif); }), satAll = db.all('Satuan_Konversi');
  var alias = {}, siap = {};
  db.all('Alias_Produk').forEach(function (a) { alias[(a.supplier_id || '') + '|' + a.nama_faktur] = a; });
  var indeks = produk.map(function (p) {
    var tn = CC.tokenNama_(p.nama), tz = CC.tokenNama_(p.zat_aktif);
    return { p: p, tn: tn, tz: { kata: tz.kata, angka: tn.angka } };
  });
  function satuanProduk(pid) { return siap[pid] || (siap[pid] = CC.satuanDari(pid, satAll)); }
  return barang.map(function (b) {
    var kunci = CC.normNama_(b.nama_faktur), al = alias[(supplierId || '') + '|' + kunci] || alias['|' + kunci], cocok = '', skor = 0, pid = '', kandidat = [];
    if (al && db.get('Produk', al.produk_id) && CC.bool(db.get('Produk', al.produk_id).aktif)) { pid = al.produk_id; cocok = 'ingat'; skor = 1; }
    if (!pid && b.kode) {
      var k = produk.filter(function (p) { return p.kode && String(p.kode).toUpperCase() === b.kode.toUpperCase() || p.barcode && String(p.barcode) === b.kode; })[0];
      if (k) { pid = k.id; cocok = 'kode'; skor = 1; }
    }
    if (!pid) {
      var tf = CC.tokenNama_(b.nama_faktur);
      kandidat = indeks.map(function (x) { return { id: x.p.id, nama: x.p.nama, skor: Math.max(CC.skorNama_(tf, x.tn), CC.skorNama_(tf, x.tz) * 0.92) }; })
        .filter(function (x) { return x.skor >= 0.3; }).sort(function (a, c) { return c.skor - a.skor; }).slice(0, 3);
      if (kandidat[0] && kandidat[0].skor >= 0.78 && (!kandidat[1] || kandidat[0].skor - kandidat[1].skor >= 0.08)) { pid = kandidat[0].id; cocok = 'mirip'; skor = kandidat[0].skor; }
    }
    var sat = { satuan: '', cocok: false };
    if (pid) {
      var su = satuanProduk(pid);
      if (cocok === 'ingat' && al.satuan && su.some(function (s) { return s.satuan === al.satuan; })) sat = { satuan: al.satuan, cocok: true };   // padanan satuan yang dipilih Owner sebelumnya
      else sat = CC.pilihSatuan_(b.satuan_faktur, su);
    }
    return Object.assign({}, b, {
      produk_id: pid, cocok: cocok, skor: CC.bulat(skor, 2), satuan: sat.satuan, satuan_cocok: sat.cocok,
      kandidat: pid ? [] : kandidat.map(function (x) { return { id: x.id, nama: x.nama, skor: CC.bulat(x.skor, 2) }; })
    });
  });
};

/* ---------- Aksi: status & pengaturan AI (Owner) ---------- */
CC.modelAi_ = function () { var m = CC.teks(CC.setelan().ai_model); return m || CC.AI_MODEL_BAWAAN; };
CC.daftar('ai.info', {
  roles: ['owner'],
  fn: function () {
    var ai = CC.env.ai;
    return { ada: ai.ada(), samar: ai.samar(), demo: CC.env.mode === 'demo', model: CC.modelAi_(), bawaan: CC.AI_MODEL_BAWAAN,
      rekomendasi: CC.AI_REKOMENDASI, pemakaian: ai.pemakaian(), fotoMaks: CC.AI_FOTO_MAKS };
  }
});
CC.daftar('ai.model', {
  roles: ['owner'],
  fn: function (ctx, p) {
    if (!CC.env.ai.ada()) return { langsung: null, galat: 'Simpan API key Gemini dulu, lalu muat daftar model.' };
    try { var r = CC.env.ai.daftarModel(!!p.segar); return { langsung: r.model, diambil: r.diambil, galat: '' }; }
    catch (e) { return { langsung: null, galat: e.message + (e.kunci ? ' — periksa API key.' : '') }; }
  }
});
CC.daftar('ai.setel', {
  roles: ['owner'], tulis: true,
  fn: function (ctx, p) {
    var m = CC.teks(p.model, 120).replace(/^models\//, '');
    if (!/^[\w.:\/@+~-]{2,120}$/.test(m)) throw CC.galat('VALIDATION', 'ID model tidak valid.');
    var lama = CC.modelAi_();
    CC.simpanSetelan_({ ai_model: m });
    CC.audit(ctx, 'ai.setel', 'Model AI faktur: ' + lama + ' → ' + m);
    return { model: m };
  }
});
CC.daftar('ai.uji', {
  roles: ['owner'],
  fn: function (ctx, p) {
    if (!CC.env.ai.ada()) throw CC.galat('VALIDATION', 'API key Gemini belum diisi.');
    var model = CC.teks(p.model, 120) || CC.modelAi_(), t0 = Date.now();
    try {
      var r = CC.env.ai.generate(model, 'Balas hanya dengan JSON {"ok":true,"pesan":"siap"} tanpa teks lain.', [], null);
      var j = CC.jsonAi_(r.teks); CC.env.ai.catat(true, r.ms);
      return { ok: !!j, ms: r.ms || Date.now() - t0, model: model };
    } catch (e) { CC.env.ai.catat(false, Date.now() - t0, e.message); throw CC.galatAi_(e, model); }
  }
});
CC.jsonAi_ = function (t) {
  var s = String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```json|```/gi, '').trim();
  var a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('Jawaban AI bukan JSON.');
  return JSON.parse(s.slice(a, b + 1));
};
CC.galatAi_ = function (e, model) {
  if (e.kunci) return CC.galat('AI_KUNCI', 'API key Gemini ditolak. Periksa kunci di Pengaturan › Integrasi.');
  if (e.kuota) return CC.galat('AI_KUOTA', 'Kuota Gemini sedang penuh (terlalu banyak permintaan). Tunggu 1–2 menit lalu coba lagi, atau isi manual.');
  if (e.model) return CC.galat('AI_MODEL', 'Model ' + model + ' tidak tersedia. Pilih model lain di Pengaturan › Integrasi.');
  return CC.galat('AI_GAGAL', 'AI belum bisa membaca: ' + String(e.message || '').slice(0, 160));
};

/* ---------- Aksi: baca foto faktur ---------- */
CC.daftar('faktur.baca', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var ai = CC.env.ai;
    if (!ai.ada()) throw CC.galat('AI_BELUM', 'AI pembaca faktur belum diaktifkan. Owner: isi API key Gemini di Pengaturan › Integrasi.');
    var foto = (Array.isArray(p.foto) ? p.foto : []).slice(0, CC.AI_FOTO_MAKS + 1);
    if (!foto.length) throw CC.galat('VALIDATION', 'Tambahkan minimal satu foto faktur.');
    if (foto.length > CC.AI_FOTO_MAKS) throw CC.galat('VALIDATION', 'Maksimal ' + CC.AI_FOTO_MAKS + ' foto per faktur.');
    var gambar = foto.map(function (u, i) {
      var m = String(u || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/);
      if (!m) throw CC.galat('VALIDATION', 'Foto ' + (i + 1) + ' bukan gambar JPG/PNG/WEBP.');
      if (m[2].length > 6e6) throw CC.galat('VALIDATION', 'Foto ' + (i + 1) + ' terlalu besar. Ambil ulang foto.');
      return { mime: m[1], b64: m[2] };
    });
    var model = CC.modelAi_(), t0 = Date.now(), r, j;
    try {
      r = ai.generate(model, CC.PROMPT_FAKTUR + '\nJumlah foto: ' + gambar.length + '.', gambar, CC.SKEMA_FAKTUR);
      j = CC.jsonAi_(r.teks);
      ai.catat(true, r.ms || Date.now() - t0);
    } catch (e) { ai.catat(false, Date.now() - t0, e.message); throw e.code ? e : CC.galatAi_(e, model); }
    var hari = CC.tglStr(), h = CC.rapikanFakturAi_(j, hari);
    if (!h.barang.length) throw CC.galat('AI_KOSONG', 'Tidak ada baris barang yang terbaca. Pastikan seluruh tabel faktur terlihat jelas, tidak buram, lalu foto ulang.');
    var sup = CC.env.db.all('Supplier').filter(function (s) { return CC.bool(s.aktif); }), cs = CC.cocokSupplier_(h.supplier, h.npwp, sup);
    h.supplier_id = cs.id; h.supplier_skor = CC.bulat(cs.skor, 2);
    h.barang = CC.cocokBarang_(h.barang, cs.id);
    h.ganda = null;
    if (h.no_faktur) {
      var g = CC.env.db.all('Faktur_Pembelian').filter(function (f) { return String(f.no_faktur).toUpperCase() === h.no_faktur && (!cs.id || f.supplier_id === cs.id); })[0];
      if (g) { var gs = CC.env.db.get('Supplier', g.supplier_id); h.ganda = { id: g.id, tanggal: g.tanggal, supplier: gs ? gs.nama : '' }; }
    }
    // foto disimpan ke Drive SETELAH terbaca (gagal baca = tidak ada berkas sampah)
    h.foto = gambar.map(function (g, i) { return CC.env.fotoFaktur.simpan('data:' + g.mime + ';base64,' + g.b64, (h.no_faktur || 'tanpa-nomor') + ' hal ' + (i + 1)); });
    h.model = model; h.ms = r.ms || Date.now() - t0; h.demo = !!r.demo;
    CC.audit(ctx, 'faktur.baca', 'Baca foto faktur ' + (h.no_faktur || '-') + ': ' + h.barang.length + ' baris (' + model + ')');
    return h;
  }
});
CC.daftar('faktur.foto', {
  roles: ['owner'],
  fn: function (ctx, p) {
    var id = CC.teks(p.id, 120);
    if (!/^[\w-]{6,120}$/.test(id)) throw CC.galat('VALIDATION', 'ID foto tidak valid.');
    return { id: id, src: CC.env.fotoFaktur.ambil(id) };
  }
});

/* ---------- Dipanggil stok.masuk: ingat padanan nama barang PBF → produk ---------- */
CC.ingatAlias_ = function (supplierId, daftar) {
  if (!supplierId || !Array.isArray(daftar)) return 0;
  var db = CC.env.db, semua = db.all('Alias_Produk'), n = 0, w = CC.waktuStr();
  daftar.slice(0, 60).forEach(function (a) {
    var nama = CC.normNama_(a && a.nama).slice(0, 120), pid = CC.teks(a && a.produk_id, 40);
    if (!nama || !pid || !db.get('Produk', pid)) return;
    var ada = semua.filter(function (x) { return x.supplier_id === supplierId && x.nama_faktur === nama; })[0];
    if (ada) { db.update('Alias_Produk', ada.id, { produk_id: pid, satuan: CC.teks(a.satuan, 20), n: CC.angka(ada.n) + 1, diperbarui: w }); }
    else { var row = { id: CC.uid_('al-', 8), supplier_id: supplierId, nama_faktur: nama, produk_id: pid, satuan: CC.teks(a.satuan, 20), n: 1, diperbarui: w }; db.insert('Alias_Produk', [row]); semua.push(row); }
    n++;
  });
  return n;
};
