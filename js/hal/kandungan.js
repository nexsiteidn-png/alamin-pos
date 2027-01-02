/* =====================================================================
 * ALAMIN POS — Kandungan obat & pengganti saat stok habis (v1.16.0)
 *
 * Aturannya sengaja ketat, karena menyangkut keamanan pasien:
 *  1. Kandungan yang DIISI Owner di Inventori selalu dipakai lebih dulu.
 *  2. Bila belum diisi, kandungan hanya diambil dari NAMA obat yang memang menyebut zat aktifnya
 *     (mis. "ACETYLCYSTEIN 200 MG (NOVA)"). Nama merek TIDAK pernah ditebak isinya.
 *  3. Pengganti = semua zat aktif sama + kekuatan sama + bentuk sediaan sama. Bila salah satunya belum
 *     tercatat atau berbeda, obat hanya masuk daftar "perlu dicek apoteker" dan tidak bisa langsung dipilih.
 * ===================================================================== */
(function (akar) {
  /* Nama zat | ejaan lain. Ejaan Inggris/Indonesia (c-k-s, y-i, ph-f, th-t, -e di akhir) disamakan otomatis oleh bunyi(). */
  var ZAT = ['Paracetamol|acetaminophen|parasetamol|paracetamole', 'Ibuprofen', 'Asam mefenamat|mefenamic acid|mefenamat acid|acid mefenamat|mefenamat|as mefenamat', 'Natrium diklofenak|diclofenac sodium|sodium diclofenac|natrium diclofenac|na diclofenac|diclofenac natrium|diclofenac na|na diklofenak', 'Diklofenak|diclofenac', 'Kalium diklofenak|diclofenac potassium|potassium diclofenac|kalium diclofenac|diclofenac kalium|diclofenac pottasium',
    'Meloxicam', 'Piroxicam', 'Ketoprofen', 'Ketorolac', 'Celecoxib', 'Etoricoxib', 'Naproxen', 'Asam asetilsalisilat|aspirin|acetylsalicylic acid|asetosal|acetosal', 'Tramadol', 'Antalgin|metamizole|methampyrone|metampiron|metamizol', 'Allopurinol|alopurinol', 'Kolkisin|colchicine|colchicin', 'Febuxostat', 'Glukosamin|glucosamine|glucosamin',
    'Amoksisilin|amoxicillin|amoxycillin|amoxicilin|amoxcillin|amoxilin', 'Ampisilin|ampicillin', 'Kloksasilin|cloxacillin', 'Amoksisilin + asam klavulanat|co amoxiclav|coamoxiclav|amoxiclav', 'Asam klavulanat|clavulanic acid|klavulanat|clavulanate|potassium clavulanate|kalium klavulanat', 'Sulfametoksazol|sulfamethoxazole|sulfametoxazole', 'Trimetoprim|trimethoprim', 'Sefadroksil|cefadroxil', 'Sefaleksin|cephalexin|cefalexin', 'Sefiksim|cefixime|cefixim', 'Sefuroksim|cefuroxime', 'Seftriakson|ceftriaxone|ceftriaxon', 'Sefotaksim|cefotaxime', 'Sefdinir|cefdinir', 'Sefpodoksim|cefpodoxime', 'Seftazidim|ceftazidime', 'Sefoperazon|cefoperazone', 'Sefprozil|cefprozil', 'Sefditoren|cefditoren',
    'Azitromisin|azithromycin|azitromicin', 'Eritromisin|erythromycin|eritromicin', 'Klaritromisin|clarithromycin', 'Spiramisin|spiramycin', 'Klindamisin|clindamycin|clindamicin', 'Linkomisin|lincomycin|lincomicin', 'Doksisiklin|doxycycline|doxycyclin', 'Tetrasiklin|tetracycline|tetracyclin', 'Siprofloksasin|ciprofloxacin', 'Levofloksasin|levofloxacin', 'Ofloksasin|ofloxacin', 'Moksifloksasin|moxifloxacin', 'Kloramfenikol|chloramphenicol|cloramphenicol|cloramfenicol|chlorampenicol', 'Tiamfenikol|thiamphenicol|thiamfenicol|thiampenicol', 'Kanamisin|kanamycin', 'Gentamisin|gentamycin|gentamicin|gentamicine', 'Neomisin|neomycin', 'Kotrimoksazol|cotrimoxazole|cotrimoxazol|cotrimoksazole', 'Metronidazol|metronidazole', 'Tinidazol', 'Asam fusidat|fusidic acid|natrium fusidat|sodium fusidate', 'Mupirosin|mupirocin', 'Isoniazid', 'Rifampisin|rifampicin', 'Pirazinamid|pyrazinamide', 'Etambutol|ethambutol', 'Fosfomisin|fosfomycin',
    'Asiklovir|acyclovir|aciclovir', 'Valasiklovir|valacyclovir', 'Oseltamivir', 'Ketokonazol|ketoconazole|ketokonazole', 'Flukonazol|fluconazole', 'Itrakonazol|itraconazole', 'Mikonazol|miconazole', 'Klotrimazol|clotrimazole', 'Griseofulvin|griseofulfin', 'Terbinafin|terbinafine', 'Nistatin|nystatin|nistatin', 'Albendazol|albendazole', 'Mebendazol|mebendazole', 'Pirantel pamoat|pyrantel pamoate|pyrantel', 'Permetrin|permethrin', 'Ivermektin|ivermectin',
    'Amlodipin|amlodipine|amlodipine besylate|amlodipin besilat', 'Nifedipin|nifedipine', 'Nikardipin|nicardipine', 'Diltiazem', 'Verapamil', 'Kaptopril|captopril', 'Lisinopril', 'Ramipril', 'Perindopril', 'Enalapril', 'Imidapril', 'Kandesartan|candesartan|candesartan cilexetil', 'Valsartan', 'Losartan|losartan potassium|losartan kalium', 'Irbesartan', 'Telmisartan', 'Olmesartan', 'Bisoprolol|bisoprolol fumarate|bisoprolol fumarat', 'Propranolol|propanolol', 'Atenolol', 'Metoprolol', 'Karvedilol|carvedilol', 'Nebivolol', 'Klonidin|clonidine', 'Metildopa|methyldopa', 'Hidroklorotiazid|hydrochlorothiazide|hct|hidroclorothiazid', 'Furosemid|furosemide', 'Spironolakton|spironolactone|spironolacton', 'Isosorbid dinitrat|isosorbide dinitrate|isdn|isosorbid dinitrate', 'Isosorbid mononitrat|isosorbide mononitrate|ismn', 'Nitrogliserin|nitroglycerin|glyceryl trinitrate', 'Digoksin|digoxin', 'Klopidogrel|clopidogrel', 'Silostazol|cilostazol', 'Warfarin', 'Rivaroksaban|rivaroxaban', 'Amiodaron|amiodarone', 'Trimetazidin|trimetazidine', 'Sakubitril|sacubitril', 'Ivabradin|ivabradine',
    'Simvastatin', 'Atorvastatin', 'Rosuvastatin', 'Pravastatin', 'Pitavastatin', 'Fenofibrat|fenofibrate', 'Gemfibrozil', 'Ezetimib|ezetimibe',
    'Metformin|metformin hcl|metformine', 'Glimepirid|glimepiride', 'Glibenklamid|glibenclamide|glibenclamid|glibenclanid', 'Gliklazid|gliclazide', 'Glikuidon|gliquidone|gliquidon', 'Glipizid|glipizide', 'Akarbosa|acarbose|akarbose', 'Pioglitazon|pioglitazone', 'Vildagliptin', 'Sitagliptin|sitaglipin', 'Linagliptin', 'Saksagliptin|saxagliptin', 'Empagliflozin', 'Dapagliflozin',
    'Omeprazol|omeprazole|omeperazole|omeperazol', 'Lansoprazol|lansoprazole', 'Pantoprazol|pantoprazole', 'Esomeprazol|esomeprazole', 'Rabeprazol|rabeprazole', 'Ranitidin|ranitidine', 'Simetidin|cimetidine', 'Famotidin|famotidine', 'Sukralfat|sucralfate|sukralfate', 'Rebamipid|rebamipide', 'Misoprostol', 'Domperidon|domperidone', 'Metoklopramid|metoclopramide', 'Ondansetron|ondancentron|ondancetron|ondansentron', 'Dimenhidrinat|dimenhydrinate|dimenhydrinat', 'Loperamid|loperamide', 'Attapulgit|attapulgite', 'Bisakodil|bisacodyl', 'Laktulosa|lactulose|lactulosa', 'Hiosin butilbromida|hyoscine butylbromide|hyoscine n butylbromide|hyoscin', 'Ursodeoxycholic acid|asam ursodeoksikolat|ursodeoxycholic', 'Zinc|zink|zinc sulfate|zinc sulfat|zinc sulphate', 'Papaverin|papaverine', 'Simetikon|simethicone', 'Oralit', 'Aluminium hidroksida|aluminium hydroxide|aluminum hydroxide', 'Magnesium hidroksida|magnesium hydroxide', 'Pankreatin|pancreatin', 'Diosmin', 'Hesperidin',
    'Cetirizine|cetirizin|setirizin|cetirizine hcl', 'Levosetirizin|levocetirizine', 'Loratadin|loratadine', 'Desloratadin|desloratadine', 'Feksofenadin|fexofenadine', 'Klorfeniramin maleat|chlorpheniramine maleate|chlorpheniramine|chlorfeniramin|ctm|clorfeniramin maleat', 'Siproheptadin|cyproheptadine|cyproheptadin', 'Difenhidramin|diphenhydramine', 'Ketotifen', 'Mebhidrolin|mebhydrolin|mebhydroline', 'Deksametason|dexamethasone|dexametason|dexamethason|deksametasone', 'Metilprednisolon|methylprednisolone|methylprednisolon|metylprednisolon|metil prednisolon|methyl prednisolon|methyl prednisolone', 'Prednison|prednisone', 'Prednisolon|prednisolone', 'Betametason|betamethasone|betametasone|betamethason', 'Triamsinolon|triamcinolone|triamcinolon', 'Hidrokortison|hydrocortisone|hydrocortison|hidrocortison', 'Desoksimetason|desoximetasone|desoximetason', 'Mometason|mometasone', 'Flutikason|fluticasone', 'Klobetasol|clobetasol', 'Fluosinolon|fluocinolone|fluocinolon', 'Budesonid|budesonide',
    'Salbutamol|albuterol', 'Teofilin|theophylline|theophyllin', 'Aminofilin|aminophylline|aminophyllin|aminopylin', 'Montelukast', 'Ipratropium|ipratropium bromide', 'Terbutalin|terbutaline', 'Prokaterol|procaterol', 'Formoterol', 'Ambroxol|ambroxol hcl|ambroksol', 'Bromheksin|bromhexine|bromhexin', 'Asetilsistein|acetylcysteine|acetylcystein|n acetylcysteine', 'Erdostein|erdosteine', 'Karbosistein|carbocisteine', 'Gliseril guaiakolat|guaifenesin|glyceryl guaiacolate|gliceril guaiacolat', 'Dekstrometorfan|dextromethorphan', 'Pseudoefedrin|pseudoephedrine', 'Kodein|codeine|codein', 'Kafein|caffeine|coffein|cafein', 'Fenilefrin|phenylephrine', 'Fenilpropanolamin|phenylpropanolamine|ppa', 'Triprolidin|triprolidine', 'Bromfeniramin|brompheniramine', 'Deksklorfeniramin maleat|dexchlorpheniramine maleate|dexchlorpheniramine',
    'Diazepam', 'Alprazolam', 'Lorazepam', 'Klobazam|clobazam', 'Estazolam', 'Amitriptilin|amitriptyline|amitriptilin|amitriptylin', 'Fluoksetin|fluoxetine', 'Sertralin|sertraline', 'Haloperidol', 'Risperidon|risperidone', 'Klorpromazin|chlorpromazine|chlorpromazin', 'Klozapin|clozapine', 'Olanzapin|olanzapine', 'Kuetiapin|quetiapine', 'Aripiprazol|aripiprazole', 'Triheksifenidil|trihexyphenidyl|trihexyphenidil', 'Karbamazepin|carbamazepine', 'Fenitoin|phenytoin', 'Fenobarbital|phenobarbital', 'Asam valproat|valproic acid|natrium valproat', 'Gabapentin|gabapentine', 'Pregabalin', 'Levetirasetam|levetiracetam', 'Donepezil', 'Pirasetam|piracetam', 'Sitikolin|citicoline|citicolin|citikolin', 'Betahistin|betahistine|betahistine mesylate|betahistin mesilat', 'Flunarizin|flunarizine', 'Sinarizin|cinnarizine', 'Eperison|eperisone|eperison hcl', 'Mekobalamin|mecobalamin|methylcobalamin|mecobalamine', 'Sumatriptan', 'Ergotamin|ergotamine',
    'Asam traneksamat|tranexamic acid|tranexamat|acid tranexamat|asam tranexamat|tranexamat acid', 'Vitamin K|phytomenadione|fitomenadion', 'Asam folat|folic acid|acid folic', 'Vitamin C|asam askorbat|ascorbic acid|vit c', 'Vitamin B1|thiamine|tiamin|vit b1|vitamin b 1', 'Vitamin B6|pyridoxine|piridoksin|vit b6|vitamin b 6', 'Vitamin B12|cyanocobalamin|sianokobalamin|vit b12|vitamin b 12', 'Vitamin B kompleks|vitamin b complex|vit b complex|b complex|b comp|b com|vitamin b komplek|vit b complek', 'Vitamin A|vit a', 'Vitamin D3|vit d3|cholecalciferol', 'Vitamin E|vit e|tocopherol', 'Kalsium laktat|calcium lactate|calcium lactat|kalk|calcium laktat', 'Kalsium karbonat|calcium carbonate|caco3', 'Kalsium glukonat|calcium gluconate', 'Natrium bikarbonat|sodium bicarbonate|bicnat|natrium bicarbonat|na bicarbonat', 'Kalium klorida|potassium chloride', 'Ferro sulfat|ferrous sulfate|sulfas ferrosus',
    'Levotiroksin|levothyroxine|levothyroxin', 'Propiltiourasil|propylthiouracil|ptu', 'Metimazol|methimazole|thiamazole|tiamazol', 'Medroksiprogesteron|medroxyprogesterone', 'Noretisteron|norethisterone|norethisteron', 'Progesteron|progesterone', 'Klomifen|clomiphene|clomifene', 'Alendronat|alendronate', 'Tamsulosin', 'Finasterid|finasteride', 'Dutasterid|dutasteride', 'Sildenafil|sildenafil citrate', 'Tadalafil', 'Azatioprin|azathioprine', 'Metotreksat|methotrexate', 'Hidroksiklorokuin|hydroxychloroquine', 'Klorokuin|chloroquine', 'Primakuin|primaquine',
    'Perak sulfadiazin|silver sulfadiazine|silver sulfadiazin', 'Asam salisilat|salicylic acid|acid salicyl|salicyl acid|acid salicylic|as salicyl', 'Tretinoin', 'Adapalen|adapalene', 'Benzoil peroksida|benzoyl peroxide', 'Hidrokuinon|hydroquinone', 'Urea', 'Povidon iodin|povidone iodine|povidon iodine|povidon', 'Kalamin|calamine', 'Hidrogen peroksida|hydrogen peroxide|h2o2', 'Klorheksidin|chlorhexidine|chlorhexidin', 'Lidokain|lidocaine|lidocain', 'Heparin', 'Rivanol|ethacridine', 'Timolol', 'Natrium klorida|sodium chloride|nacl', 'Tobramisin|tobramycin', 'Latanoprost', 'Ringer laktat|ringer lactate|ringer lactat', 'Dekstrosa|dextrose', 'Ketamin', 'Atropin|atropine', 'Epinefrin|epinephrine|adrenalin'];

  /* Samakan ejaan: "Methylprednisolone" = "metilprednisolon", "Cefixime" = "sefiksim" */
  function bunyi(s) {
    return String(s || '').toLowerCase().split(' ').map(bunyiKata).join(' ');
  }
  /* Kata pendek (C, K, B6, CTM, …) dipakai apa adanya: "vitamin C" tidak boleh terbaca "vitamin K" */
  function bunyiKata(k) {
    if (k.length < 5 || /\d/.test(k)) return k;
    return k.replace(/ph/g, 'f').replace(/th/g, 't').replace(/ch/g, 'k').replace(/qu/g, 'ku').replace(/y/g, 'i').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/ae|oe/g, 'e').replace(/([a-z])\1+/g, '$1').replace(/([a-z]{4,})e$/, '$1');
  }
  var KAMUS = {}, PANJANG = 1;
  ZAT.forEach(function (z) { var a = z.split('|'); a.forEach(function (n) { var k = bunyi(n.replace(/[^a-z0-9 ]/gi, ' ').replace(/\s+/g, ' ').trim()); if (!KAMUS[k]) KAMUS[k] = a[0]; PANJANG = Math.max(PANJANG, k.split(' ').length); }); });

  function angka(s) { return +String(s).replace(',', '.'); }
  function rapi(n) { return String(Math.round(n * 10000) / 10000).replace('.', ','); }
  /* Kekuatan dari teks → ditulis seragam: 0,5 g = 500 mg · 24 mg/ml = 120 mg/5 ml · "1%". Tanpa keterangan → ''.
     o.tube: "10 GR" pada nama salep/krim adalah berat isi, bukan kekuatan. o.suntik: volume ampul ikut dibandingkan (4 mg/2 ml ≠ 8 mg/4 ml). */
  function kekuatan(t, o) {
    o = o || {}; t = ' ' + String(t || '').toLowerCase().replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2') + ' ';
    var U = { ug: 'mcg', 'µg': 'mcg', ui: 'iu', gr: 'g', gram: 'g' }, m = t.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|µg|ug|iu|ui|gr|g)\s*\/\s*(\d+(?:[.,]\d+)?)?\s*(ml|cc)/), u, v;
    if (m) {
      var per = m[3] ? angka(m[3]) : 1; u = U[m[2]] || m[2]; v = angka(m[1]); if (u === 'g') { u = 'mg'; v *= 1000; }
      return o.suntik ? rapi(v) + ' ' + u + '/' + rapi(per) + ' ml' : rapi(v / per * 5) + ' ' + u + '/5 ml';
    }
    m = t.match(/(\d+(?:[.,]\d+)?)\s*%/); if (m) return rapi(angka(m[1])) + '%';
    m = t.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|µg|ug|iu|ui)(?![a-z])/) || (o.tube ? null : t.match(/(\d+(?:[.,]\d+)?)\s*(gram|gr|g)(?![a-z])/));
    if (!m) return '';
    u = U[m[2]] || m[2]; v = angka(m[1]);
    return u === 'g' ? rapi(v * 1000) + ' mg' : u === 'mcg' && v >= 1000 ? rapi(v / 1000) + ' mg' : rapi(v) + ' ' + u;
  }
  var BENTUK = [[/\b(salep mata|eye oint\w*|eye ointment|oint\w* mata)\b/, 'salep mata'], [/\b(tetes mata|minidose|minidos|eye ?drops?|eye|opht\w*)\b/, 'tetes mata'], [/\b(tetes telinga|telinga|ear ?drops?|ear|otic)\b/, 'tetes telinga'],
    [/\b(vaginal|vag|ovula)\b/, 'vaginal'], [/\b(suppo|supp|suppos\w*|supos\w*|rectal|enema)\b/, 'suppositoria'], [/\b(nasal|hidung)\b/, 'semprot hidung'], [/\b(nebul\w*|respules?)\b/, 'nebul'], [/\b(inhaler|inhal\w*|turbuhaler|rotacaps?)\b/, 'inhaler'], [/\b(infus)\b/, 'infus'], [/\b(inj\w*|ampul|amp|vial|flacon)\b/, 'injeksi'],
    [/\b(gel|jelly|emulgel)\b/, 'gel'], [/\b(salep|oint\w*|zalf|zalp|sk)\b/, 'salep'], [/\b(cream|crm|cr|krim|krm|creme)\b/, 'krim'], [/\b(lotion|lotio|scalp|shampo\w*|sampo)\b/, 'cairan luar'], [/\b(solution|sol|spray|larutan)\b/, ''], [/\b(bedak|powder)\b/, 'bedak'],
    [/\b(drops?|tetes)\b/, 'tetes minum'], [/\b(syr|syrup|syp|sirup|syrop|sir|susp\w*|suspensi|elixir|eliksir|emulsi|dry)\b/, 'sirup'], [/\b(tab|tabs|tb|tablet|tbl|kaplet|kapl|caplet|capl|cap|caps|capul\w*|capsul\w*|kap|kaps|kapsul|strip|strp|str|bls|blister)\b/, 'padat']];
  var SATUAN = { tablet: 'padat', kapsul: 'padat', kaplet: 'padat', kap: 'padat', strip: 'padat', blister: 'padat', cpr: 'padat', ampul: 'injeksi', vial: 'injeksi', suppo: 'suppositoria', ovula: 'vaginal' };
  function bentuk(p, kat) {
    var n = String(p.nama || '').toLowerCase().replace(/[^a-z0-9%]+/g, ' '), i = 0, s = (p.satuan || []).map(function (x) { return SATUAN[String(x[0]).toLowerCase()]; }).filter(Boolean)[0];
    if (s === 'padat' && /\bcr\b/.test(n) && !/\b(gr|g|krim|cream)\b/.test(n)) return 'padat';                                     // "CR" pada tablet = lepas lambat, bukan krim
    for (; i < BENTUK.length; i++) if (BENTUK[i][0].test(n)) return BENTUK[i][1];
    if (s) return s;
    kat = String(kat || '').toLowerCase(); return /tablet|kapsul/.test(kat) ? 'padat' : /injeksi|infus/.test(kat) ? 'injeksi' : '';
  }
  /* Tablet lepas lambat, effervescent, kunyah, dst. tidak dianggap sama dengan tablet biasa */
  function jenisTablet(n, b) {
    if (b !== 'padat') return ''; n = String(n).toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    return /\b(xr|sr|er|mr|cr|od|xl|la|retard|slow|oros)\b/.test(n) ? ' lepas lambat' : /\b(ec|enteric|salut enterik)\b/.test(n) ? ' salut enterik' : /\b(eff|efferves\w*)\b/.test(n) ? ' effervescent' : /\b(chew\w*|kunyah)\b/.test(n) ? ' kunyah' : /\b(sl|sublingual)\b/.test(n) ? ' sublingual' : /\b(odt|dispers\w*)\b/.test(n) ? ' larut mulut' : '';
  }
  function sediaan(b) { return b === 'padat' ? 'tablet/kapsul' : b; }

  var VIT = { b1: 'Vitamin B1', b6: 'Vitamin B6', b12: 'Vitamin B12', d: 'Vitamin D', e: 'Vitamin E' }, BUKAN_MG = /^(Vitamin|Mekobalamin|Levotiroksin|Asam folat|Zinc|Kalsium)/;
  /* Zat yang disebut jelas di nama obat. Hasil [] bila tidak ada. */
  function dariNama(nama) {
    var t = String(nama || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' '), out = [], i = 0, n, k, vit = /\bvit(amin)?\b/i.test(nama), tambahZat = function (z) { if (out.indexOf(z) < 0) out.push(z); };
    while (i < t.length) {
      for (n = Math.min(PANJANG, t.length - i); n > 0; n--) { k = KAMUS[bunyi(t.slice(i, i + n).join(' '))]; if (k) break; }
      if (n > 0) { k.split(' + ').forEach(tambahZat); i += n; } else { var v = vit && VIT[t[i]]; if (v && out.indexOf(v) < 0) out.push(v); i++; }
    }
    return out;
  }
  function baku(z) { var t = z.replace(/\(.*?\)/g, ' ').replace(/\d+(?:[.,]\d+)?\s*(mg|mcg|µg|ug|iu|ui|gram|gr|g|ml|cc|%)(?![a-z])(\s*\/\s*\d*\s*(ml|cc))?/gi, ' ').replace(/\b(hcl|hydrochloride|hidroklorida)\b/gi, ' ').replace(/[^a-z0-9 ]/gi, ' ').replace(/\s+/g, ' ').trim(); return KAMUS[bunyi(t)] || (t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : ''); }

  /* → null bila tidak diketahui, atau { zat: [[nama, kekuatan], …], bentuk, sediaan, sumber: 'isi' | 'nama', inti, kunci, lengkap, beda, teks } */
  function baca(p, namaKat) {
    var isi = String(p.zat || '').trim(), L, sumber = 'isi', beda = false, nama = String(p.nama || '');
    if (!isi && (/alat kesehatan|alkes|non[\s-]*obat/i.test(String(namaKat || '')) || /\b(test|tes|sinocare|easy touch|kasa|plester|masker|permen)\b/i.test(nama))) return null;
    var b = bentuk(p, namaKat), o = { tube: !/injeksi|infus/.test(b), suntik: /injeksi|infus/.test(b) }, kn = kekuatan(nama, o);
    if (isi) {
      var per = isi.match(/^\s*(?:tiap|setiap|per)\s+(?:(\d+)\s*ml)?[^:]{0,40}?(?::|mengandung)\s*/i); if (per) isi = isi.slice(per[0].length);
      L = []; isi.replace(/(\d),(\d)/g, '$1.$2').split(/\s*(?:\+|,|;|&|\bdan\b|\n|\/(?=\s*(?!ml|cc|\d)[a-z]))\s*/i).forEach(function (z) {
        var k = kekuatan(per && per[1] ? z.replace(/((?:mg|mcg|iu|g|gr))\s*$/i, '$1/' + per[1] + ' ml') : z, { suntik: o.suntik }); baku(z).split(' + ').forEach(function (n, i, a) { if (n) L.push([n, a.length > 1 ? '' : k]); });
      });
    } else {
      sumber = 'nama'; L = dariNama(nama).map(function (z) { return [z, '']; });
      if (L.length < 2 && /\b(plus|comp|kombinasi|combi|co)\b|\+/i.test(nama)) return null;                                       // ada campuran lain yang tidak disebut
      // "CAPTOPRIL 25", "MELOXICAM 7,5 HEXPHAREM": angka tanpa satuan pada tablet berzat tunggal = mg. Angka jumlah isi (20 TAB, 10'S, 5 X 7) dilewati.
      if (L.length === 1 && !kn && b === 'padat' && !BUKAN_MG.test(L[0][0])) { var m = (' ' + nama).match(/[^\d.,x](\d+(?:[.,]\d+)?)(?![\d.,]*\s*(?:tab|tb|cap|kap|kpl|strip|strp|str|bls|btl|box|ml|cc|gr|g\b|pcs|isi|'s|'|x|%|\/|\d))/i); if (m && angka(m[1]) > 0 && angka(m[1]) <= 1200) kn = rapi(angka(m[1])) + ' mg'; }
    }
    if (!L.length) return null;
    if (L.length === 1) { if (!L[0][1]) L[0][1] = kn; else beda = !!kn && kn !== L[0][1] && kn.replace(/[\d.,]/g, '') === L[0][1].replace(/[\d.,]/g, ''); }      // isian "5 mg" padahal namanya "10 MG" → jangan dipercaya
    L.sort(function (x, y) { return x[0] < y[0] ? -1 : 1; });
    var jt = jenisTablet(nama, b), inti = L.map(function (z) { return bunyi(z[0]); }).join('+');
    return { zat: L, bentuk: b, sediaan: b ? sediaan(b) + jt : '', sumber: sumber, inti: inti, beda: beda, kunci: inti + '|' + L.map(function (z) { return z[1]; }).join('+') + '|' + b + jt,
      lengkap: !!b && !beda && L.every(function (z) { return z[1]; }), teks: L.map(function (z) { return z[0] + (z[1] ? ' ' + z[1] : ''); }).join(' + ') };
  }
  var X = { baca: baca, dariNama: dariNama, kekuatan: kekuatan, bunyi: bunyi, bentuk: bentuk, ZAT: ZAT };
  if (typeof module !== 'undefined' && module.exports) { module.exports = X; return; }

  /* ---------- Indeks di perangkat: dibangun dari katalog, jadi tetap jalan saat offline ---------- */
  var titip = new Map(), idx = null;
  X.lihat = function (p) {
    var kat = (Katalog.K[p.kat] || {}).nama || '', t = p.nama + '|' + p.zat + '|' + kat + '|' + p.satuan.map(function (s) { return s[0]; }).join(), a = titip.get(p.id);
    if (!a || a.t !== t) { a = { t: t, k: baca(p, kat) }; titip.set(p.id, a); }
    return a.k;
  };
  X.perlu = function (p) { var k = X.lihat(p), kat = (Katalog.K[p.kat] || {}).nama || ''; return p.aktif && !(k && k.lengkap) && !/alat kesehatan|alkes|non[\s-]*obat/i.test(kat); };
  function indeks() {
    if (idx && idx.u === Katalog.urutan && idx.L === Katalog.L) return idx;
    idx = { u: Katalog.urutan, L: Katalog.L, inti: {} };
    Katalog.L.forEach(function (p) { if (!p.aktif) return; var k = X.lihat(p); if (k) (idx.inti[k.inti] = idx.inti[k.inti] || []).push([p, k]); });
    return idx;
  }
  /* Pengganti untuk satu produk → { k, sama: [produk…], cek: [[produk, alasan]…] }; semua = ikutkan yang stoknya kosong */
  X.cari = function (p, semua) {
    var k = X.lihat(p), h = { k: k, sama: [], cek: [] }; if (!k) return h;
    (indeks().inti[k.inti] || []).forEach(function (x) {
      var q = x[0], y = x[1]; if (q.id === p.id || (!semua && Barang.stokJual(q) <= 0)) return;
      if (k.lengkap && y.lengkap && k.kunci === y.kunci) { h.sama.push(q); return; }
      var a = y.beda ? 'kekuatan di nama dan di isian berbeda' : k.beda ? 'periksa kekuatan ' + p.nama : y.sediaan && k.sediaan && y.sediaan !== k.sediaan ? 'bentuknya ' + y.sediaan : !y.lengkap ? (y.bentuk ? 'kekuatan belum tercatat' : 'bentuk sediaan belum dikenali') : !k.lengkap ? 'kekuatan ' + p.nama + ' belum tercatat' : 'kekuatannya beda';
      h.cek.push([q, a, y]);
    });
    var harga = function (q) { var u = Barang.hargaUtama(q), s = q.satuan.filter(function (z) { return z[0] === u.satuan; })[0]; return u.harga > 0 ? u.harga / ((s && s[1]) || 1) : Infinity; };
    var urut = function (a, b) { var x = harga(a), y = harga(b); return x === y ? a.nama.localeCompare(b.nama) : x - y; };
    h.sama.sort(urut); h.cek.sort(function (a, b) { return urut(a[0], b[0]); });
    return h;
  };
  /* v1.17.0: nama 3.000-an obat dibaca sedikit demi sedikit saat perangkat senggang, jadi Kasir terbuka tanpa menunggu.
   * Selama belum selesai, tanda "pengganti" di kartu belum tampil; setelah selesai, fn dipanggil sekali. */
  var antreSiap = null;
  X.siap = function (fn) {
    if (!Katalog.L || titip.size >= Katalog.L.length * .9) return true;
    if (antreSiap) { if (fn) antreSiap.push(fn); return false; }
    antreSiap = fn ? [fn] : []; var L = Katalog.L.slice(), i = 0;
    (function kerja() {
      var t0 = performance.now(); while (i < L.length && performance.now() - t0 < 7) { for (var k = 0; k < 10 && i < L.length; k++) X.lihat(L[i++]); }
      if (i < L.length) { if (window.requestIdleCallback) requestIdleCallback(kerja, { timeout: 250 }); else setTimeout(kerja, 16); return; }
      var F = antreSiap; antreSiap = null; F.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
    })();
    return false;
  };
  X.jumlah = function (p) { return X.cari(p).sama.length; };

  /* ---------- Tampilan ---------- */
  function baris(q, ket, pilih) {
    var u = Barang.hargaUtama(q);
    return '<div class="daftar-i kd-i">' + Barang.foto(q, 'foto-mini') + '<div class="tengah"><b class="kecil">' + esc(q.nama) + '</b><small>Stok ' + esc(Barang.rincian(q, Barang.stokJual(q))) + (q.rak ? ' · Rak ' + esc(q.rak) : '') + (ket ? '<br>' + esc(ket) : '') + '</small></div>' +
      '<span class="kd-harga">' + (u.harga > 0 ? '<b class="angka">' + Fmt.rp(u.harga) + '</b><small>/' + esc(u.satuan) + '</small>' : '<small>Belum ada harga</small>') + '</span>' + (pilih && u.harga > 0 ? '<button type="button" class="btn utama kecil" data-ganti="' + esc(q.id) + '">Pilih</button>' : '') + '</div>';
  }
  /* Isi bagian "pengganti". o.pilih: tombol Pilih (Kasir). o.ringkas: tanpa penjelasan bila tidak ada apa-apa */
  X.bagian = function (p, o) {
    o = o || {}; var h = X.cari(p), k = h.k, bisaIsi = Sesi.bisa('produk'), kat = (Katalog.K[p.kat] || {}).nama || '';
    if (!k) return o.ringkas || /alat kesehatan|alkes|non[\s-]*obat/i.test(kat) ? '' : '<div class="panduan kecil">' + ik('info', 's') + ' Kandungan obat ini belum diisi, jadi penggantinya belum bisa dicarikan.' + (bisaIsi ? '' : ' Minta Owner mengisinya di Inventori.') + '</div>';
    if (o.ringkas && !h.sama.length && !h.cek.length) return '';
    var N = 6, lagi = h.sama.length > N;
    return '<div class="kd-zat">' + ik('pill', 's') + '<span>Kandungan: <b>' + esc(k.teks) + '</b>' + (k.sediaan ? ' · ' + esc(k.sediaan) : '') + '<small>' + (k.sumber === 'isi' ? 'sesuai isian di Inventori' : 'terbaca dari nama obatnya') + '</small></span></div>' +
      (h.sama.length ? '<div class="mini redup tebal kd-judul">KANDUNGAN SAMA PERSIS, STOK ADA (' + h.sama.length + ')</div><div class="daftar kd-daftar">' + h.sama.slice(0, N).map(function (q) { return baris(q, '', o.pilih); }).join('') + '</div>' +
        (lagi ? '<details class="kd-lagi"><summary>Tampilkan ' + (h.sama.length - N) + ' lagi</summary><div class="daftar kd-daftar">' + h.sama.slice(N).map(function (q) { return baris(q, '', o.pilih); }).join('') + '</div></details>' : '') +
        (o.pilih && h.sama.some(Barang.tanpaHarga) ? '<p class="mini redup kd-ket">Yang belum ada harganya belum bisa dijual. ' + (bisaIsi ? 'Isi harganya di Inventori.' : 'Minta Owner mengisinya.') + '</p>' : '') +
        (CC.perluResep(p.resep, p.gol) ? '<p class="mini redup kd-ket">' + ik('stethoscope', 's') + ' Obat resep: minta persetujuan dokter atau pasien dulu sebelum mengganti mereknya.</p>' : '')
        : '<div class="kosong kecil kd-kosong">' + (k.lengkap ? 'Tidak ada obat lain dengan kandungan sama persis yang stoknya ada.' : k.beda ? 'Kekuatan di nama dan di isian kandungan berbeda. Perbaiki dulu di Inventori.' : (k.bentuk ? 'Kekuatan obat ini belum tercatat (mis. 500 mg)' : 'Bentuk sediaan obat ini belum dikenali') + ', jadi belum bisa dipastikan sama persis.') + '</div>') +
      (h.cek.length ? '<details class="kd-lagi"' + (h.sama.length ? '' : ' open') + '><summary>Zatnya sama, tetapi perlu dicek apoteker (' + h.cek.length + ')</summary><div class="daftar kd-daftar">' + h.cek.slice(0, 20).map(function (x) { return baris(x[0], x[2].teks + (x[2].sediaan ? ' · ' + x[2].sediaan : '') + ' — ' + x[1], false); }).join('') + '</div></details>' : '');
  };
  /* Kasir: produk yang stoknya kosong diketuk. o.pilih(produk), o.tetap() atau null */
  X.jendela = function (p, o) {
    var k = X.lihat(p), isi = Sesi.bisa('produk') && !(k && k.lengkap) && X.perlu(p);
    var selesai = false;
    return Modal.buka({
      saatTutup: function () { if (!selesai && o.batal) o.batal(); },
      judul: 'Stok habis: ' + p.nama, isi: X.bagian(p, { pilih: true }) + (o.tetap ? '<p class="mini redup kd-ket">Barangnya ternyata ada di tangan Anda? Tekan <b>Tetap jual</b>. Penjualan dicatat dan ditandai untuk diperiksa Owner (opname).</p>' : '<p class="mini redup kd-ket">' + esc(p.nama) + ' juga belum ada harga jualnya.</p>'),
      kaki: '<button class="btn" data-tutup>Tutup</button>' + (isi ? '<button class="btn" data-isi>' + ik('pencil', 's') + 'Isi kandungan</button>' : '') + (o.tetap ? '<button class="btn garis-p" data-ya>Tetap jual</button>' : ''),
      saatBuka: function (lp, md) {
        lp.addEventListener('click', function (e) {
          var g = e.target.closest('[data-ganti]'), y = e.target.closest('[data-ya]'), z = e.target.closest('[data-isi]'); if (!g && !y && !z) return;
          selesai = true; md.tutup(); if (g) o.pilih(Katalog.produk(g.dataset.ganti)); else if (y) o.tetap(); else setTimeout(function () { Barang.formProduk(p, { fokus: 'zat_aktif' }); }, 240);
        });
      }
    });
  };
  /* Kolom isian kandungan: saran nama + keterangan langsung apa yang terbaca aplikasi */
  X.saran = function (id) {
    var ada = {}, L = []; Katalog.L.forEach(function (p) { var z = String(p.zat || '').trim(); if (z && !ada[z.toLowerCase()]) { ada[z.toLowerCase()] = 1; L.push(z); } });
    return '<datalist id="' + id + '">' + L.sort().slice(0, 400).concat(ZAT.map(function (z) { return z.split('|')[0]; }).sort()).map(function (z) { return '<option value="' + esc(z) + '">'; }).join('') + '</datalist>';
  };
  X.keterangan = function (p) {                       // p: isian formulir yang belum disimpan
    var kat = (Katalog.K[p.kat] || {}).nama || '', k = baca(p, kat); if (!k) return { teks: '', baik: false };
    if (k.beda) return { teks: 'Kekuatannya berbeda dengan yang tertulis di nama obat. Periksa lagi.', awas: true };
    if (!k.lengkap) return { teks: 'Terbaca: ' + k.teks + '. ' + (k.bentuk ? 'Tambahkan kekuatannya, mis. ' + k.zat[0][0] + ' 500 mg.' : 'Bentuknya belum dikenali. Tambahkan TAB, SIRUP, KRIM, dst. di nama obat.'), awas: true };
    var n = (indeks().inti[k.inti] || []).filter(function (x) { return x[0].id !== p.id && x[1].lengkap && x[1].kunci === k.kunci; }).length;
    return { teks: (k.sumber === 'isi' ? 'Terbaca: ' : 'Terbaca dari nama: ') + k.teks + ' · ' + k.sediaan + '. ' + (n ? n + ' produk lain kandungannya sama persis.' : 'Belum ada produk lain dengan kandungan yang sama.'), baik: true };
  };
  akar.Kandungan = X;
})(typeof window !== 'undefined' ? window : globalThis);
