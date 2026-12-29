/* =====================================================================
 * ALAMIN POS — Tema & branding (nama aplikasi, logo, warna, mode gelap)
 * Branding bersifat publik: disimpan di localStorage agar layar login & menu
 * langsung tampil dengan logo/nama apotek walau offline.
 * ===================================================================== */
var Tema = {
  BAWAAN: { namaApp: 'AL AMIN POS', subNama: 'Apotek Al Amin', warna: '#F97316', mode: 'terang', ukuranTeks: 'normal', kepadatan: 'lega', logo: 'img/logo.png' },
  b: null,
  hexKeRgb: function (h) { h = String(h || '#F97316').replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1'); var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; },
  campur: function (hex, ke, t) { var a = Tema.hexKeRgb(hex), b = Tema.hexKeRgb(ke); return '#' + a.map(function (v, i) { return ('0' + Math.round(v + (b[i] - v) * t).toString(16)).slice(-2); }).join(''); },
  terang: function (hex) { var c = Tema.hexKeRgb(hex); return (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000 > 165; },
  palet: function (warna) {
    return { p: warna, tua: Tema.campur(warna, '#000000', 0.12), lembut: Tema.campur(warna, '#FFFFFF', 0.82), tipis: Tema.campur(warna, '#FFFFFF', 0.94), gelapTeks: Tema.campur(warna, '#000000', 0.45), teksDiAtas: Tema.terang(warna) ? '#1F2937' : '#FFFFFF' };
  },
  muatLokal: function () { try { return JSON.parse(localStorage.getItem('alamin_brand') || 'null'); } catch (e) { return null; } },
  modePerangkat: function () { try { return localStorage.getItem('alamin_mode') || ''; } catch (e) { return ''; } },
  terapkan: function (b, simpan) { if (window.Router) Router.lupakan();
    b = Object.assign({}, Tema.BAWAAN, b || {}); Tema.b = b;
    var r = document.documentElement, pl = Tema.palet(b.warna);
    r.style.setProperty('--p', pl.p); r.style.setProperty('--p-tua', pl.tua); r.style.setProperty('--p-teks', pl.teksDiAtas);
    var mode = Tema.modePerangkat() || b.mode;
    var gelap = mode === 'gelap' || (mode === 'sistem' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    r.setAttribute('data-tema', gelap ? 'gelap' : 'terang');
    if (!gelap) { r.style.setProperty('--p-lembut', pl.lembut); r.style.setProperty('--p-tipis', pl.tipis); r.style.setProperty('--p-gelap-teks', pl.gelapTeks); }
    else { var c = Tema.hexKeRgb(b.warna).join(','); r.style.setProperty('--p-tipis', 'rgba(' + c + ',.1)'); r.style.setProperty('--p-lembut', 'rgba(' + c + ',.2)'); r.style.setProperty('--p-gelap-teks', Tema.campur(b.warna, '#FFFFFF', 0.45)); }
    r.setAttribute('data-teks', b.ukuranTeks); r.setAttribute('data-padat', b.kepadatan);
    document.title = b.namaApp;
    var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.setAttribute('content', gelap ? '#0B0F17' : pl.p);
    $$('.logo-app').forEach(function (i) { i.src = b.logo; });
    $$('.nama-app').forEach(function (i) { i.textContent = b.namaApp; });
    $$('.sub-app').forEach(function (i) { i.textContent = b.subNama; });
    if (simpan) try { localStorage.setItem('alamin_brand', JSON.stringify(b)); } catch (e) { }
  },
  gantiModePerangkat: function (gelap) {
    try { localStorage.setItem('alamin_mode', gelap ? 'gelap' : 'terang'); } catch (e) { }
    Tema.terapkan(Tema.b);
  },
  gelap: function () { return document.documentElement.getAttribute('data-tema') === 'gelap'; }
};
