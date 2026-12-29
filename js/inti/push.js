/* =====================================================================
 * ALAMIN POS — Notifikasi di luar aplikasi (Web Push) · v1.7.0
 *  - Izin hanya diminta setelah pengguna menekan "Aktifkan" (tidak pernah tiba-tiba).
 *  - Langganan tersimpan per perangkat; jenis kabar bisa dipilih per perangkat.
 *  - Kabar tampil di panel notifikasi HP/laptop oleh service worker (sw.js) walau aplikasi ditutup.
 *    Ditekan → aplikasi terbuka langsung di halaman terkait.
 *  - Keluar dari akun → perangkat ini berhenti menerima kabar akun itu.
 * ===================================================================== */
var Push = {
  sub: null, info: null, K: 'alamin_push',
  didukung: function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol !== 'file:'; },
  // 'demo' | 'pasang' (iPhone: harus dipasang dulu) | 'tidak' | 'blokir' | 'mati' | 'aktif'
  status: function () {
    if (API.demo()) return 'demo';
    if (!Push.didukung()) return App.iOS() ? 'pasang' : 'tidak';
    if (Notification.permission === 'denied') return 'blokir';
    return Push.sub && Notification.permission === 'granted' ? 'aktif' : 'mati';
  },
  perangkat: function () {
    var u = navigator.userAgent, os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'HP Android' : /Windows/.test(u) ? 'Laptop Windows' : /Mac/.test(u) ? 'Mac' : 'Perangkat';
    var b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox/.test(u) ? 'Firefox' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Peramban';
    return os + ' · ' + b;
  },
  catatan: function (v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(Push.K) || 'null'); if (v) localStorage.setItem(Push.K, JSON.stringify(v)); else localStorage.removeItem(Push.K); } catch (e) { } return null; },
  byte: function (s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); },
  panggil: function (aksi, p) { return API.panggil(aksi, p || {}, { diam: true, baca: true }); },       // tidak mengubah data bisnis → cache halaman tidak dibuang

  mulai: function () {
    if (API.demo() || !Push.didukung() || !Sesi.me || Sesi.me.darurat) return;
    var uid = Sesi.uid;
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (Sesi.uid !== uid) return;
      Push.sub = sub; if (!sub) { Push.tawarkan(); return; }
      var c = Push.catatan();
      if (!c || c.uid !== uid) { Push.sub = null; Push.catatan(null); return sub.unsubscribe(); }          // langganan milik akun lain di perangkat bersama
      if (c.ep !== sub.endpoint || Date.now() - c.t > 7 * 864e5) return Push.kirimLangganan(sub, c.mati || []);   // alamat berganti / perbarui mingguan
    }).catch(function () { });
  },
  kirimLangganan: function (sub, mati) {
    return Push.panggil('push.daftar', { sub: JSON.parse(JSON.stringify(sub)), perangkat: Push.perangkat(), mati: mati }).then(function (r) { Push.catatan({ uid: Sesi.uid, ep: sub.endpoint, t: Date.now(), mati: mati }); return r; });
  },
  /* Tawaran halus, sekali per akun per perangkat, bukan jendela izin peramban */
  tawarkan: function () {
    if (Sesi.me.peran !== 'owner' || Notification.permission !== 'default') return;
    var k = 'alamin_tawar_push_' + Sesi.uid; try { if (localStorage.getItem(k)) return; } catch (e) { return; }
    setTimeout(function () {
      if (!Sesi.me || Modal.tumpuk.length || !Router.kini || Router.kini.r.id !== 'dashboard') return;
      try { localStorage.setItem(k, '1'); } catch (e) { }
      Toast.tampil('Ingin dikabari soal tagihan, stok, dan transaksi penting walau aplikasi ditutup?', 'info', 14000, { label: 'Atur', fn: function () { location.hash = Push.halaman(); } });
    }, 25000);
  },
  halaman: function () { return Sesi.me && Sesi.me.peran === 'owner' ? '#/pengaturan/notifikasi' : '#/profil'; },
  aktifkan: function (mati) {
    var info;
    // izin diminta tepat setelah tombol ditekan (syarat peramban), baru menghubungi server
    return Promise.resolve(Notification.requestPermission()).then(function (iz) {
      if (iz !== 'granted') throw new Error(iz === 'denied' ? 'Izin notifikasi ditolak. Buka pengaturan situs di peramban untuk mengizinkannya lagi.' : 'Izin notifikasi belum diberikan.');
      return Push.panggil('push.info');
    }).then(function (i) {
      info = i; if (!i.siap || !i.kunci) throw new Error('Server belum siap mengirim notifikasi.');
      return Promise.race([navigator.serviceWorker.ready, jeda(9000).then(function () { throw new Error('Aplikasi belum siap di perangkat ini. Muat ulang halaman lalu coba lagi.'); })]);
    }).then(function (reg) {
      var opsi = { userVisibleOnly: true, applicationServerKey: Push.byte(info.kunci) };
      return reg.pushManager.subscribe(opsi).catch(function (e) {                  // kunci server lama masih terpasang → ganti
        return reg.pushManager.getSubscription().then(function (s) { if (!s) throw e; return s.unsubscribe().then(function () { return reg.pushManager.subscribe(opsi); }); });
      });
    }).then(function (sub) { return Push.kirimLangganan(sub, mati || []).then(function () { Push.sub = sub; }); }, function (e) {
      throw /push service|abort|registration failed/i.test(e.message || '') ? new Error('Layanan notifikasi peramban tidak bisa dihubungi. Periksa internet, atau pakai Chrome/Edge biasa (bukan mode penyamaran).') : e;
    });
  },
  matikan: function () {
    var s = Push.sub; Push.sub = null; Push.catatan(null);
    return Promise.all([s ? Push.panggil('push.hapus', { endpoint: s.endpoint }).catch(function () { }) : 0, s ? s.unsubscribe().catch(function () { }) : 0]);
  },
  lepas: function () { if (Push.sub) Push.matikan(); },        // saat keluar akun (token masih dipakai untuk panggilan ini)

  /* ---------- Kartu pengaturan (Pengaturan › Notifikasi untuk Owner, Profil untuk kasir) ---------- */
  KET: { demo: 'Mode demo: notifikasi luar aplikasi aktif setelah terhubung ke server.', tidak: 'Peramban ini tidak mendukung notifikasi. Pakai Chrome, Edge, atau Firefox terbaru.',
    pasang: 'Di iPhone/iPad, pasang dulu aplikasinya: Safari › Bagikan › Tambahkan ke Layar Utama. Lalu buka dari ikon itu dan aktifkan di sini.',
    blokir: 'Izin notifikasi diblokir di peramban. Ketuk ikon gembok di kolom alamat › Izin › Notifikasi › Izinkan, lalu muat ulang.',
    mati: 'Belum aktif di perangkat ini.', aktif: 'Aktif di perangkat ini. Kabar tetap masuk walau aplikasi ditutup.' },
  siapkan: function () { var uid = Sesi.uid; if (API.demo()) return Promise.resolve(); return Push.panggil('push.info').then(function (d) { Push._info = { uid: uid, d: d }; return d; }); },
  kartu: function (w) {
    var st = Push.status(), owner = Sesi.me.peran === 'owner', kepala = '<div class="kartu-kepala"><div><h3>' + ik('bell-ring', 's') + ' Notifikasi di HP & laptop</h3><div class="sub">Muncul di panel notifikasi perangkat, seperti aplikasi lain.</div></div>' +
      (st === 'aktif' ? '<span class="chip sukses"><span class="titik"></span>Aktif</span>' : '') + '</div>';
    if (st === 'demo') { w.innerHTML = kepala + '<p class="panduan kecil">' + ik('info', 's') + ' ' + Push.KET.demo + '</p>'; return; }
    var lama = Push._info && Push._info.uid === Sesi.uid ? Push._info.d : null;                 // v1.8.0: isi terakhir tampil dulu, lalu dicocokkan dengan server
    var gambar = function (d) {
      var c = Push.catatan() || {}, mati = c.mati || [], id = c.ep && d.perangkat.length ? 1 : 0; st = Push.status();
      w.innerHTML = kepala + (d.aktif ? '' : '<div class="peringatan waspada" style="margin-bottom:12px">' + ik('triangle-alert', 's') + '<div><b>Pengiriman sedang dimatikan Owner</b></div></div>') +
        '<p class="kecil redup" style="margin-bottom:12px">' + Push.KET[st] + '</p>' +
        (st === 'mati' ? '<button class="btn utama" data-px="on">' + ik('bell-ring', 's') + 'Aktifkan di perangkat ini</button>' : '') +
        (st === 'aktif' ? '<div class="mini redup tebal" style="margin-bottom:2px">KABAR YANG DITERIMA PERANGKAT INI</div>' + d.jenis.map(function (j) {
          return '<label class="izin-i"><span class="tengah"><b class="kecil">' + esc(j.judul) + '</b><small>' + esc(j.ket) + '</small></span><span class="saklar"><input type="checkbox" data-pj="' + esc(j.id) + '"' + (mati.indexOf(j.id) < 0 ? ' checked' : '') + '><span></span></span></label>';
        }).join('') + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn" data-px="uji">' + ik('send', 's') + 'Kirim notifikasi uji</button><button class="btn hantu" data-px="off">' + ik('bell-off', 's') + 'Matikan di perangkat ini</button></div>' : '') +
        (d.perangkat.length ? '<div class="pemisah"></div><div class="mini redup tebal" style="margin-bottom:4px">PERANGKAT AKUN ANDA (' + d.perangkat.length + ')</div><div class="daftar">' + d.perangkat.map(function (x) {
          return '<div class="daftar-i">' + ik(/Laptop|Mac/.test(x.perangkat) ? 'monitor' : 'smartphone', 's') + '<div class="tengah"><b class="kecil">' + esc(x.perangkat) + '</b><small>sejak ' + esc(Fmt.tgl(x.dibuat)) + '</small></div><button class="btn kecil hantu" data-pd="' + esc(x.id) + '">Lepas</button></div>'; }).join('') + '</div>' : '') +
        (owner ? '<div class="pemisah"></div><form id="fPush"><label class="izin-i"><span class="tengah"><b class="kecil">Kirim notifikasi untuk semua pengguna</b><small>Saklar utama. Setiap orang tetap hanya menerima kabar sesuai hak aksesnya.</small></span><span class="saklar"><input type="checkbox" name="aktif"' + (d.aktif ? ' checked' : '') + '><span></span></span></label>' +
          '<div class="medan" style="margin-top:8px"><label>Kabari transaksi mulai nominal (Rp)</label><input class="input angka" type="number" min="0" step="50000" inputmode="numeric" name="batas" value="' + d.batas + '"><div class="bantu">Isi 0 bila tidak perlu. Pembatalan dan retur selalu dikabarkan.</div></div><button class="btn" type="submit">' + ik('save', 's') + 'Simpan</button></form>' : '');
      var ulang = function () { Push.kartu(w); };
      w.onclick = function (e) {
        var b = e.target.closest('[data-px],[data-pd]'); if (!b) return;
        if (b.dataset.pd) { Form.sibuk(b, true, ''); Push.panggil('push.hapus', { id: b.dataset.pd }).then(function () { Toast.sukses('Perangkat dilepas.'); ulang(); }, function (er) { Form.sibuk(b, false); Toast.galat(er.message); }); return; }
        var x = b.dataset.px;
        if (x === 'on') { Form.sibuk(b, true, 'Mengaktifkan…'); Push.aktifkan(mati).then(function () { Toast.sukses('Notifikasi aktif di perangkat ini.'); ulang(); }, function (er) { Form.sibuk(b, false); Toast.galat(er.message); ulang(); }); }
        if (x === 'off') { Form.sibuk(b, true, ''); Push.matikan().then(function () { Toast.sukses('Notifikasi dimatikan di perangkat ini.'); ulang(); }); }
        if (x === 'uji') { Form.sibuk(b, true, 'Mengirim…'); Push.panggil('push.uji').then(function () { return Push.panggil('push.kuras'); }).then(function (r) { Form.sibuk(b, false);
          if (r.saya && !r.saya.ok) Toast.galat('Gagal terkirim: ' + r.saya.pesan); else Toast.sukses('Terkirim. Lihat panel notifikasi perangkat Anda.'); }).catch(function (er) { Form.sibuk(b, false); Toast.galat(er.message); }); }
      };
      w.onchange = function (e) {
        var t = e.target.closest('[data-pj]'); if (!t || !Push.sub) return;
        mati = $$('[data-pj]', w).filter(function (i) { return !i.checked; }).map(function (i) { return i.dataset.pj; });
        Push.kirimLangganan(Push.sub, mati).then(function () { Toast.sukses('Pilihan tersimpan.'); }, function (er) { t.checked = !t.checked; Toast.galat(er.message); });
      };
      var f = $('#fPush', w); if (f) f.onsubmit = function (e) { e.preventDefault(); var b = f.querySelector('[type=submit]'); Form.sibuk(b, true); Push.panggil('push.setel', { aktif: f.aktif.checked, batas: f.batas.value }).then(function () { Form.sibuk(b, false); Toast.sukses('Tersimpan.'); ulang(); }, function (er) { Form.sibuk(b, false); Toast.galat(er.message); }); };
    };
    if (lama) gambar(lama); else w.innerHTML = kepala + '<div class="kerangka" style="height:88px"></div>';
    Push.siapkan().then(function (d) { if (w.isConnected && JSON.stringify(d) !== JSON.stringify(lama)) gambar(d); }).catch(function (er) { if (w.isConnected && !lama) w.innerHTML = kepala + '<p class="kecil redup">' + esc(er.code === 'JARINGAN' ? 'Butuh koneksi internet untuk mengatur notifikasi.' : er.message) + '</p>'; });
  }
};
/* Pesan dari service worker: notifikasi ditekan → buka halamannya; kabar masuk saat aplikasi terlihat → popup di tengah + lencana terbaru */
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.jenis === 'buka' && /^#\//.test(d.url || '')) { if (location.hash === d.url) Router.tampilkan(); else location.hash = d.url; }
  if (d.jenis === 'push' && Sesi.boot && !document.hidden) { Toast.tampil(d.judul + (d.isi ? ' — ' + d.isi : ''), 'info', 5000); Shell.segarkanLencana(); }
});
