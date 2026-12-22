/* =====================================================================
 * ALAMIN POS — Logika Inti (BERSAMA)
 * Berkas ini dipakai di 3 tempat yang sama persis:
 *   1. Server Google Apps Script  -> disalin menjadi backend/Logika_Inti.gs
 *   2. Mode demo di peramban       -> js/demo/adapter.js
 *   3. Uji Node (simulator GAS)    -> uji/
 * Aturan: TIDAK BOLEH memakai DOM, window, SpreadsheetApp, dll.
 * Semua akses luar lewat CC.env (adaptor), sesuai pola gas-scale-turbo2 §3.11.
 * ===================================================================== */
var CC = (typeof CC !== 'undefined' && CC) ? CC : {};
CC.A = CC.A || {};
CC.VERSI = '1.6.1';
CC.TAHAP = 7;
CC.OFFSET_MENIT = 420; // WIB (UTC+7). Bisa diubah lewat pengaturan zona_offset.

/* ---------- Registry aksi ---------- */
// def: { roles:['owner','kasir'], tulis:bool, publik:bool, fn:function(ctx, p) }
CC.daftar = function (nama, def) { CC.A[nama] = def; };

CC.galat = function (code, message, fields) {
  var e = new Error(message); e.code = code; if (fields) e.fields = fields; return e;
};

/* ---------- Penangan utama: RBAC + logika ---------- */
CC.handle = function (req) {
  var a = CC.A[req.action];
  if (!a) return { ok: false, error: { code: 'VALIDATION', message: 'Aksi tidak dikenal: ' + req.action } };
  var ctx = { env: CC.env, user: null, sesi: {} };
  try {
    if (!a.publik) {
      var u = CC.verifikasiToken(req.token, ctx.sesi);
      if (!u) return { ok: false, error: { code: 'AUTH_REQUIRED', message: 'Sesi Anda berakhir. Silakan masuk lagi.' } };
      if (a.roles && a.roles.indexOf(u.peran) < 0) {
        return { ok: false, error: { code: 'FORBIDDEN', message: 'Akun Anda tidak punya akses ke fitur ini.' } };
      }
      ctx.user = u;
    }
    var p = req.payload || {};
    CC.muatZona_();
    var data = a.tulis ? CC.env.lock(function () { return a.fn(ctx, p); }) : a.fn(ctx, p);
    var res = { ok: true, data: data };
    if (ctx.sesi.tokenBaru) res.tokenBaru = ctx.sesi.tokenBaru;
    return res;
  } catch (e) {
    var code = e.code || 'SERVER';
    if (!e.code && CC.env && CC.env.log) CC.env.log('galat', req.action + ': ' + e.message, e.stack);
    return { ok: false, error: { code: code, message: e.message || 'Terjadi kesalahan di server.', fields: e.fields || null } };
  }
};

/* Zona waktu apotek (WIB/WITA/WIT) dibaca dari Pengaturan sekali per permintaan (murah: tabel kecil ter-cache) */
CC.muatZona_ = function () {
  try {
    var r = CC.env.db.get('Pengaturan', 'zona_offset'), off = r ? parseInt(r.nilai, 10) : NaN;
    CC.OFFSET_MENIT = [420, 480, 540].indexOf(off) > -1 ? off : 420;
  } catch (e) { CC.OFFSET_MENIT = 420; }
};

/* ---------- Token sesi HMAC tanpa penyimpanan (gas-rahasia R8) ---------- */
CC.SESI_JAM = 12;
CC.b64url = function (s) {
  // base64url untuk teks UTF-8, murni JS (tanpa btoa/Utilities) agar jalan di semua lingkungan
  var bytes = [], i, c;
  for (i = 0; i < s.length; i++) {
    c = s.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  var t = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', o = '';
  for (i = 0; i < bytes.length; i += 3) {
    var n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    o += t[(n >> 18) & 63] + t[(n >> 12) & 63] + (i + 1 < bytes.length ? t[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? t[n & 63] : '');
  }
  return o;
};
CC.b64urlDecode = function (s) {
  var t = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', bytes = [], buf = 0, bits = 0, i;
  for (i = 0; i < s.length; i++) {
    var v = t.indexOf(s[i]); if (v < 0) continue;
    buf = (buf << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((buf >> bits) & 255); }
  }
  var o = '';
  for (i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0x80) o += String.fromCharCode(b);
    else if (b < 0xe0) { o += String.fromCharCode(((b & 31) << 6) | (bytes[++i] & 63)); }
    else { o += String.fromCharCode(((b & 15) << 12) | ((bytes[++i] & 63) << 6) | (bytes[++i] & 63)); }
  }
  return o;
};
CC.samaAman = function (a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};
CC.buatToken = function (u) {
  var now = CC.env.now().getTime();
  var body = CC.b64url(JSON.stringify({ u: u.id, r: u.peran, n: u.nama || '', e: u.email || '', i: now, x: now + CC.SESI_JAM * 3600e3 }));
  return body + '.' + CC.env.hmac(body);
};
CC.verifikasiToken = function (t, sesi) {
  try {
    var parts = String(t || '').split('.');
    if (parts.length !== 2 || !CC.samaAman(CC.env.hmac(parts[0]), parts[1])) return null;
    var p = JSON.parse(CC.b64urlDecode(parts[0]));
    var now = CC.env.now().getTime();
    if (!p.x || p.x < now) return null;
    if (p.i < CC.env.sesi.revAt(p.u)) return null;              // sesi dicabut (nonaktif / ganti peran / reset PIN)
    var u = { id: p.u, peran: p.r, nama: p.n, email: p.e, terbit: p.i, exp: p.x };
    if (sesi && now - p.i > (p.x - p.i) / 2) sesi.tokenBaru = CC.buatToken(u);   // sliding session
    return u;
  } catch (e) { return null; }
};

/* ---------- Waktu (zona tetap, murni) ---------- */
CC.pad = function (n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; };
CC.lokal = function (d) { return new Date(d.getTime() + CC.OFFSET_MENIT * 60000); };  // baca via getUTC*
CC.tglStr = function (d) { var l = CC.lokal(d || CC.env.now()); return l.getUTCFullYear() + '-' + CC.pad(l.getUTCMonth() + 1) + '-' + CC.pad(l.getUTCDate()); };
CC.waktuStr = function (d) { var l = CC.lokal(d || CC.env.now()); return CC.tglStr(d || CC.env.now()) + ' ' + CC.pad(l.getUTCHours()) + ':' + CC.pad(l.getUTCMinutes()); };
CC.dariTgl = function (s) { // 'YYYY-MM-DD[ HH:mm]' lokal -> Date
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/); if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) - CC.OFFSET_MENIT * 60000);
};
CC.tambahHari = function (s, n) { var d = CC.dariTgl(s); return CC.tglStr(new Date(d.getTime() + n * 864e5)); };
CC.selisihHari = function (a, b) { return Math.round((CC.dariTgl(b) - CC.dariTgl(a)) / 864e5); };

/* ---------- Utilitas murni ---------- */
CC.bool = function (v) { return v === true || v === 1 || /^(true|1|ya|y|aktif)$/i.test(String(v)); };
CC.angka = function (v) { var n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
CC.teks = function (v, maks) { v = v == null ? '' : String(v).trim(); return maks ? v.slice(0, maks) : v; };
CC.emailValid = function (e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '')); };
CC.normEmail = function (e) { return String(e || '').trim().toLowerCase(); };
CC.inisial = function (nama) {
  var s = String(nama || '').replace(/^(apt\.?|dr\.?|drs\.?)\s+/i, '').split(',')[0].trim().split(/\s+/);
  return ((s[0] || '?')[0] + (s[1] ? s[1][0] : (s[0] || '')[1] || '')).toUpperCase();
};
CC.wajib = function (p, daftar) {
  var f = {};
  daftar.forEach(function (k) { if (p[k] === undefined || p[k] === null || String(p[k]).trim() === '') f[k] = 'Wajib diisi.'; });
  if (Object.keys(f).length) throw CC.galat('VALIDATION', 'Lengkapi data yang wajib diisi.', f);
};
CC.audit = function (ctx, aksi, ringkasan) {
  CC.env.db.append('Log_Audit', [{ id: CC.env.uuid(), waktu: CC.waktuStr(), pelaku: ctx.user ? (ctx.user.nama || ctx.user.id) : 'sistem', aksi: aksi, ringkasan: CC.teks(ringkasan, 300) }]);
};

/* ---------- Menu & hak akses (satu sumber kebenaran) ---------- */
// tahap = modul dibangun pada tahap berapa (halaman belum jadi tampil sebagai "Segera hadir")
CC.MENU = [
  { id: 'dashboard', judul: 'Dashboard', ikon: 'layout-dashboard', roles: ['owner'], tahap: 1 },
  { id: 'kasir', judul: 'Kasir', ikon: 'shopping-cart', roles: ['owner', 'kasir'], tahap: 3 },
  { id: 'laporan', judul: 'Laporan', ikon: 'chart-column', roles: ['owner'], tahap: 5 },
  { id: 'riwayat', judul: 'Riwayat Transaksi', ikon: 'history', roles: ['owner', 'kasir'], tahap: 4 },
  { id: 'library', judul: 'Library', ikon: 'book-open', roles: ['owner'], tahap: 2 },
  { id: 'cekstok', judul: 'Cek Stok', ikon: 'search', roles: ['kasir'], tahap: 2 },
  { id: 'inventori', judul: 'Inventori', ikon: 'package', roles: ['owner'], tahap: 2 },
  { id: 'pelanggan', judul: 'Pelanggan', ikon: 'users', roles: ['owner', 'kasir'], tahap: 4 },
  { id: 'supplier', judul: 'Supplier', ikon: 'truck', roles: ['owner'], tahap: 4 },
  { id: 'pengeluaran', judul: 'Pengeluaran', ikon: 'receipt', roles: ['owner'], tahap: 4 },
  { id: 'kas', judul: 'Kas & Bank', ikon: 'wallet', roles: ['owner'], tahap: 7 },
  { id: 'pengaturan', judul: 'Pengaturan', ikon: 'settings', roles: ['owner'], tahap: 1 },
  { id: 'profil', judul: 'Profil Saya', ikon: 'user', roles: ['kasir'], tahap: 1 }
];
CC.menuUntuk = function (peran) {
  return CC.MENU.filter(function (m) { return m.roles.indexOf(peran) > -1; })
    .map(function (m) { return { id: m.id, judul: m.judul, ikon: m.ikon, tahap: m.tahap, siap: m.tahap <= CC.TAHAP }; });
};
