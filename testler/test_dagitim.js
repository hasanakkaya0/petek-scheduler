/* DAGITIM TESTI (js/dagitim.js + donusumlu izin): uydurma kadro, gercek kisi adi yok */
(async () => {
  await new Promise(r => setTimeout(r, 60));
  let hata = 0;
  const K = (ad, ok) => { console.log(`[${ok ? 'GECTI' : 'KALDI'}] ${ad}`); if(!ok) hata++; };
  console.log('=== DAGITIM TESTI ===');
  const kisi = (name, primary, backup, ek) => Object.assign({name, hasRow: true, type: 'Tam zamanlı', hours: 8.5, primary, backup, sup: false}, ek);
  const kur = ek => { PEOPLE = [
    kisi('Sevk A', ['SEVKIYAT'], ['KASA', 'FOTOKOPI'], {yedekMax: 3, sup: true}),
    kisi('Sevk B', ['SEVKIYAT'], ['KASA'], {sup: true, prefOffDay: 4, prefOffStrict: true}),
    kisi('Muhasebe', ['MUHASEBE'], ['KASA', 'KIRTASIYE'], {earlyDays: 3, prefOffDay: 0, prefOffStrict: true}),
    kisi('Kasiyer', ['KASA'], [], {earlyDays: 5, prefOff: 'alt', altDays: [4, 6], altPhase: 0, prefOffStrict: true}),
    kisi('Sorumlu', ['MAGAZA'], ['KASA', 'KIRTASIYE'], {earlyDays: 2, prefOff: 'alt', altDays: [4, 6], altPhase: 1, prefOffStrict: true}),
    kisi('Kirtasiye', ['KIRTASIYE'], [], {earlyDays: 5, prefOffDay: 6, prefOffStrict: true}),
    kisi('Ders A', ['DERS_KITAPLARI'], ['KIRTASIYE']), kisi('Ders B', ['DERS_KITAPLARI'], ['FOTOKOPI', 'DEPO']),
    kisi('Ders C', ['DERS_KITAPLARI', 'DEPO'], [], {prefOffDay: 4, prefOffStrict: true}),
    kisi('Kafe A', ['KAFE'], [], {prefOffDay: 4}), kisi('Kafe B', ['KAFE'], ['FOTOKOPI'], {prefOffDay: 6}),
    kisi('Fotokopici', ['FOTOKOPI'], []), kisi('Depocu', ['DEPO'], ['DERS_KITAPLARI'], {yedekMax: 0, prefOffDay: 5, maxClose: 0}),
  ].concat(ek || []); rebuildPeople(); };
  const hafta = async (y, m, g, hazirla) => {
    currentMonday = new Date(y, m, g); await loadWeek(); haftayaGoreKadroyuTazele(); ensureWeekPeople();
    Object.values(weekData.days).forEach(d => { d.sup = null; delete d.supManual; d.assignments = {}; });
    delete weekData.locked; ensureWeekPeople();
    if(hazirla) hazirla(i => weekData.days[fmtDate(addDays(currentMonday, i))].assignments);
    await donusumGecmisiniYukle();
    const rapor = generateWeek();
    await store.set('week:' + fmtDate(currentMonday), JSON.stringify(weekData));
    return {rapor, gun: i => weekData.days[fmtDate(addDays(currentMonday, i))]};
  };
  const baska = (a, zone) => !isWorking(a) ? 0 : a.zone === zone ? toMin(a.end) - toMin(a.start)
    : (a.blocks || []).filter(b => b.zone === zone).reduce((t, b) => t + toMin(b.end) - toMin(b.start), 0);
  const GUNLER = [0,1,2,3,4,5,6];


  kur();
  let enCokFoto = 0, depoDisi = 0, kasaBos = 0, kasaTakimiYok = 0, ikiSevk = 0, depoSabah = 0, disari = 0, yediGun = 0, tekUc = 0, sorumluYok = 0, sira = [];
  for(let n = 0; n < 6; n++){
    const h = await hafta(2027, 0, 4 + 7 * n);
    GUNLER.forEach(i => {
      const g = h.gun(i), A = g.assignments, dObj = addDays(currentMonday, i), key = fmtDate(dObj);
      if(i < 6){
        enCokFoto = Math.max(enCokFoto, baska(A['Sevk A'], 'FOTOKOPI'));
        if(isWorking(A['Depocu']) && (A['Depocu'].zone !== 'DEPO' || A['Depocu'].blocks)) depoDisi++;
        for(let m = 540; m < 1200; m += 30) if(!ROSTER.some(p => zoneAtMinute(A[p.name], m, p.primary[0]) === 'KASA')) kasaBos++;
        if(isWorking(A['Kafe A']) && isWorking(A['Kafe B']) && A['Kafe A'].start === A['Kafe B'].start) tekUc++;
        const kapatir = ad => isWorking(A[ad]) && toMin(A[ad].end) >= 1200;
        if(!['Muhasebe', 'Kasiyer', 'Sorumlu'].some(kapatir)) kasaTakimiYok++;
        if(kapatir('Sevk A') && kapatir('Sevk B')) ikiSevk++;
        if(i < 5 && isWorking(A['Depocu']) && toMin(A['Depocu'].start) > 540) depoSabah++;
        if(g.sup && A[g.sup] && toMin(A[g.sup].end) < 1200) sorumluYok++;
      }
      Object.values(A).forEach(a => (a.blocks || []).forEach(b => { if(b.start < a.start || b.end > a.end) disari++; }));
    });
    ROSTER.forEach(p => { if(GUNLER.every(i => isWorking(h.gun(i).assignments[p.name]))) yediGun++; });
    sira.push(['Kasiyer', 'Sorumlu'].map(ad => GUNLER.filter(i => h.gun(i).assignments[ad].leave === 'IZINLI').join('')).join('/'));
  }
  K(`yedek siniri 3 saat: hafta ici ve cumartesi fotokopide en cok ${enCokFoto / 60} saat`, enCokFoto <= 180);
  K('yedek siniri 0: depocu pazar disinda hep depoda', depoDisi === 0);
  K(`kasada her an gercekten biri var, aksam sorumlusu kasiyer sayilmaz (${kasaBos} bos yarim saat)`, kasaBos === 0);
  K(`kasa, magaza ya da muhasebeden biri aksama kalir (36 gunde ${kasaTakimiYok} istisna)`, kasaTakimiYok <= 4);
  K('iki sevkiyatci ayni aksama kalmaz', ikiSevk === 0);
  K('kapanisa kalmayan depocu hafta ici sabah acar', depoSabah === 0);
  K('kafede iki kisi varsa biri acar biri kapatir', tekUc === 0);
  K('gecisler vardiyanin disina tasmaz', disari === 0);
  K('kimse 7 gun calismaz', yediGun === 0);
  K('aksam sorumlusu kapanista dukkanda', sorumluYok === 0);
  K(`donusumlu izin her hafta doner (${sira.join(' ')})`, sira.every((x, n) => n === 0 || (x !== sira[n - 1] && ['4/6', '6/4'].includes(x))));

  // Patron sirayi kaydirirsa program kaldigi yerden devam eder (ayni gun iki hafta ust uste cikmaz)
  const onceki = JSON.parse((await store.get('week:2027-02-08')).value);
  GUNLER.forEach(i => { const a = onceki.days[fmtDate(addDays(new Date(2027, 1, 8), i))].assignments;
    a['Kasiyer'] = {leave: i === 4 ? 'IZINLI' : 'NONE', start: i === 4 ? null : '09:00', end: i === 4 ? null : '17:30', zone: 'KASA'}; });
  await store.set('week:2027-02-08', JSON.stringify(onceki));
  let h = await hafta(2027, 1, 15);
  K('gecen hafta cuma izinliyse bu hafta pazar', h.gun(6).assignments['Kasiyer'].leave === 'IZINLI' && h.gun(4).assignments['Kasiyer'].leave !== 'IZINLI');
  const kas = PEOPLE.find(p => p.name === 'Kasiyer');
  kas.altPhase = donusumFazi(0); kas.altBasla = weekIndex();
  K('ayardan elle secilen hafta gecmisin onune gecer', donusumluIzin(kas).target === 4);
  delete kas.altBasla;

  // Fotokopici yillik izinde: fotokopi butun gun sahipsiz kalmaz
  kur();
  h = await hafta(2027, 2, 1, A => GUNLER.forEach(i => { A(i)['Fotokopici'] = {leave: 'YILLIK', start: null, end: null, zone: null, manual: true}; }));
  const fotoBos = GUNLER.filter(i => { const A = h.gun(i).assignments; return !ROSTER.some(p => baska(A[p.name], 'FOTOKOPI') > 0); }).length;
  K('fotokopici yillik izindeyken her gun fotokopiye biri bakar', fotoBos === 0);
  const izinKaldi = GUNLER.every(i => h.gun(i).assignments['Fotokopici'].leave === 'YILLIK');
  K('yillik izin korunur', izinKaldi);

  // Elle girilen hucre korunur; ayni girdi ayni sonucu verir
  const elle = {leave: 'NONE', start: '10:00', end: '20:00', zone: 'KASA', manual: true};
  h = await hafta(2027, 2, 8, A => { A(1)['Sorumlu'] = JSON.parse(JSON.stringify(elle)); });
  const bir = JSON.stringify(weekData.days);
  K('elle girilen hucreye dokunulmaz', JSON.stringify(h.gun(1).assignments['Sorumlu']) === JSON.stringify(elle));
  await hafta(2027, 2, 8, A => { A(1)['Sorumlu'] = JSON.parse(JSON.stringify(elle)); });
  K('ayni hafta tekrar olusturulunca ayni sonuc cikar', JSON.stringify(weekData.days) === bir);
  // Aksamci isaretli kisi cogunlukla kapanisa kalir
  const aksamSay = async isaretli => {
    kur(); if(isaretli) PEOPLE.find(p => p.name === 'Ders B').aksamci = true;
    let kapanis = 0, gun = 0;
    for(let n = 0; n < 3; n++){
      h = await hafta(2027, 3, 5 + 7 * n);
      for(let i = 0; i < 6; i++){ const a = h.gun(i).assignments['Ders B']; if(isWorking(a)){ gun++; if(toMin(a.end) >= 1200) kapanis++; } }
    }
    return [kapanis, gun];
  };
  const [k0, g0] = await aksamSay(false), [k1, g1] = await aksamSay(true);
  K(`aksamci ayari kapanisi artirir (${k0}/${g0} iken ${k1}/${g1})`, k1 > k0 && k1 >= g1 * 0.75);

  // HAFTALIK IZIN SABIT: rapor ve yillik izin onun yerine gecmez, ustune eklenir
  const izinYaz = (ad, tur, gunler) => A => gunler.forEach(i => { A(i)[ad] = {leave: tur, start: null, end: null, zone: null, manual: true}; });
  const say = (h, ad, tur) => GUNLER.filter(i => h.gun(i).assignments[ad].leave === tur).length;
  for(const [ad, tur, gunler, beklenen] of [
    ['Kasiyer', 'RAPOR', [2], 1], ['Ders A', 'YILLIK', [0], 1], ['Ders B', 'YILLIK', [0, 1, 2], 1],
    ['Kirtasiye', 'RAPOR', [6], 1],                    // zorunlu gunu raporlu: haftalik izin baska gune
    ['Kafe B', 'YILLIK', [0, 1, 2, 3, 4, 5], 1], ['Fotokopici', 'YILLIK', GUNLER, 0],
  ]){
    kur();
    h = await hafta(2027, 4, 31, izinYaz(ad, tur, gunler));
    K(`${gunler.length} gun ${tur}: haftalik izin ${beklenen ? 'ayrica durur' : 'yazilmaz (butun hafta izinli)'} (${ad})`,
      say(h, ad, 'IZINLI') === beklenen && say(h, ad, tur) === gunler.length && !h.rapor.warnings.some(w => w.includes(ad) && w.includes('izin günü alamadı')));
  }
  kur();
  h = await hafta(2027, 4, 31, izinYaz('Sevk B', 'RAPOR', [1]));
  K('raporlu haftada kisi 5 gun calisir', GUNLER.filter(i => isWorking(h.gun(i).assignments['Sevk B'])).length === 5);
  // Iki sevkiyatcidan biri hep gec gelmesin: aksam nobeti paylasilir, fotokopi destegi kisisel sinirini asmaz
  kur();
  let gecA = 0, gunA = 0, enUzunFoto = 0;
  for(let n = 0; n < 4; n++){
    h = await hafta(2027, 1, 1 + 7 * n);
    for(let i = 0; i < 5; i++){
      const a = h.gun(i).assignments['Sevk A'];
      if(!isWorking(a)) continue;
      gunA++; if(toMin(a.start) >= 600) gecA++;
      enUzunFoto = Math.max(enUzunFoto, baska(a, 'FOTOKOPI'));
    }
  }
  K(`aksam nobeti hep ayni sevkiyatciya kalmaz (${gunA} gunun ${gecA} gunu gec)`, gecA > 0 && gecA <= gunA * 0.7);
  K(`sevkiyatcinin hafta ici fotokopi destegi 3 saati asmaz (${enUzunFoto} dk)`, enUzunFoto <= 180);

  // PAZAR: depo, sevkiyat ve muhasebe isi yok. Depocu ders kitaplarinda, sevkiyatci kasada ya da fotokopide durur
  let pzDepo = 0, pzSevk = 0, pzGun = 0;
  for(let n = 0; n < 4; n++){
    kur();
    h = await hafta(2027, 1, 1 + 7 * n);
    const A = h.gun(6).assignments;
    ['Sevk A', 'Sevk B', 'Depocu'].forEach(ad => { if(isWorking(A[ad])) pzGun++; });
    if(isWorking(A['Depocu']) && A['Depocu'].zone !== 'DERS_KITAPLARI') pzDepo++;
    ['Sevk A', 'Sevk B'].forEach(ad => { if(baska(A[ad], 'SEVKIYAT') > 0) pzSevk++; });
  }
  K(`Pazar depoya ve sevkiyata kimse yazilmaz (${pzGun} kisi-gun)`, pzGun >= 8 && pzDepo === 0 && pzSevk === 0);

  // SEVKIYATCI kapanistaysa 18:00'den sonra yalniz fotokopide ya da kasada durur
  let aksamGun = 0, aksamSevk = 0;
  for(let n = 0; n < 4; n++){
    kur();
    h = await hafta(2027, 1, 1 + 7 * n);
    for(let i = 0; i < 6; i++) ['Sevk A', 'Sevk B'].forEach(ad => {
      const a = h.gun(i).assignments[ad];
      if(!isWorking(a) || toMin(a.end) < 1200) return;
      aksamGun++; for(let m = 1080; m < toMin(a.end); m += 30) if(zoneAtMinute(a, m, null) === 'SEVKIYAT') aksamSevk++;
    });
  }
  K(`sevkiyatci 18:00'den sonra fotokopi ya da kasada (${aksamGun} aksam)`, aksamGun >= 8 && aksamSevk === 0);

  // KALABALIK SAAT: 16:00'dan sonra kasada mumkunse iki kisi, bunun icin baska bolum bosaltilmaz
  const kasaRule = rules.find(r => r.id === 'kasa');
  K('kasada hazir ayar 16:00 ve 2 kisi, baska bolumde yok, 0 yazilinca kapali', kalabalikKurali(kasaRule).from === '16:00' && kalabalikKurali(kasaRule).min === 2
    && !kalabalikKurali({zones: ['KIRTASIYE'], min: 1}) && !kalabalikKurali({zones: ['KASA'], min: 1, kalabalik: {from: null, min: 0}}));
  const kasaSay = async kal => {
    const r = rules.find(x => x.id === 'kasa'); if(kal) r.kalabalik = kal; else delete r.kalabalik;
    let iki = 0, top = 0, bosluk = 0;
    for(let n = 0; n < 4; n++){
      kur();
      h = await hafta(2027, 1, 1 + 7 * n);
      bosluk += haftaSorunlariniHesapla().sorunlar.filter(x => x.tur === 'açık').reduce((t, x) => { const [a, b] = x.aralik.split('–'); return t + toMin(b) - toMin(a); }, 0);
      GUNLER.forEach(i => { for(let m = 960; m < 1200; m += 30){ top++; if(ROSTER.filter(p => zoneAtMinute(h.gun(i).assignments[p.name], m, p.primary[0]) === 'KASA').length >= 2) iki++; } });
    }
    delete r.kalabalik;
    return {iki: Math.round(100 * iki / top), bosluk};
  };
  const kapali = await kasaSay({from: null, min: 0}), acik = await kasaSay(null);
  K(`16:00 sonrasi kasada iki kisi artar (%${kapali.iki} iken %${acik.iki}), bos saat artmaz (${kapali.bosluk} iken ${acik.bosluk} dk)`,
    acik.iki >= kapali.iki + 10 && acik.bosluk <= kapali.bosluk + 60);
  kur();
  h = await hafta(2027, 1, 1);
  h.gun(0).sup = null;                                 // aksam sorumlusu 19:00'dan sonra kasada sayilir
  const ilkGun = h.gun(0).assignments;
  Object.values(ilkGun).forEach(a => { if(isWorking(a)){ a.zone = 'KIRTASIYE'; delete a.blocks; } });
  Object.assign(ilkGun['Kasiyer'], {leave: 'NONE', start: '11:30', end: '20:00', zone: 'KASA'});
  Object.assign(ilkGun['Sorumlu'], {leave: 'NONE', start: '09:00', end: '17:30', zone: 'MAGAZA'});
  const kasaNotu = () => haftaSorunlariniHesapla().notlar.find(x => x.includes('16:00 sonrası 2 kişi olmayan')) || '';
  K('tek kisi kalan saat notlarda yazar, magaza sorumlusu dukkandayken sayilir', kasaNotu().includes('Pazartesi 17:30–20:00'));

  // Kutunun basinda en cok durdugu bolum yazar, gecis gunun kisa parcasidir
  kur();
  let ters = 0, uzunGecis = 0;
  for(let n = 0; n < 3; n++){
    h = await hafta(2027, 5, 7 + 7 * n);
    GUNLER.forEach(i => Object.values(h.gun(i).assignments).forEach(a => {
      if(!isWorking(a) || !a.blocks) return;
      const say = {}; for(let m = toMin(a.start); m < toMin(a.end); m += 30){ const z = zoneAtMinute(a, m, null); say[z] = (say[z] || 0) + 1; }
      if(Object.keys(say).some(z => say[z] > (say[a.zone] || 0))) ters++;
      if(['DEPO', 'KIRTASIYE'].includes(a.zone) && a.blocks.some(b => b.zone === 'DERS_KITAPLARI')) uzunGecis++;
    }));
  }
  K(`kutunun basinda en cok durdugu bolum yazar (ters ${ters}, denenen ${uzunGecis})`, ters === 0 && uzunGecis > 0);
  kur();
  h = await hafta(2027, 4, 31, izinYaz('Sevk B', 'RAPOR', [1]));
  K('zorunlu izin gunu rapor varken de ayni kalir', h.gun(4).assignments['Sevk B'].leave === 'IZINLI');

  // 2026 Pazar telafisi vardiyayi kisaltirken gecis sinirini asmaz, gecis vardiyanin disina tasmaz
  kur();
  let tasan = 0, asan = 0;
  for(let n = 0; n < 4; n++){
    h = await hafta(2026, 10, 9 + 7 * n);
    GUNLER.forEach(i => { const A = h.gun(i).assignments;
      Object.values(A).forEach(a => (a.blocks || []).forEach(b => { if(b.start < a.start || b.end > a.end) tasan++; }));
      if(i < 6 && baska(A['Sevk A'], 'FOTOKOPI') > 180) asan++; });
  }
  K(`Pazar telafisi gecisleri bozmaz (tasan ${tasan}, siniri asan ${asan})`, tasan === 0 && asan === 0);
  // NOBET: kafeyi iki kisi paylasir, acma kapama sirayla doner
  kur();
  let donen = 0, ortak = 0, pazarKasa = 0, pazarDepo = 0;
  for(let n = 0; n < 4; n++){
    h = await hafta(2027, 4, 3 + 7 * n);
    let son = null;
    for(let i = 0; i < 6; i++){
      const A = h.gun(i).assignments, a = A['Kafe A'], b = A['Kafe B'];
      if(!isWorking(a) || !isWorking(b)) continue;
      const aKapatir = toMin(a.end) >= 1200;
      if(son != null){ ortak++; if(son !== aKapatir) donen++; }
      son = aKapatir;
    }
    const P = h.gun(6).assignments;
    if(isWorking(P['Muhasebe']) && (P['Muhasebe'].zone !== 'KASA' || P['Muhasebe'].blocks)) pazarKasa++;
    if(Object.entries(P).some(([ad, a]) => ad.startsWith('Ders') && baska(a, 'DEPO') > 0)) pazarDepo++;
  }
  K(`bolumu paylasan iki kisi sirayla acar kapatir (${donen}/${ortak})`, donen >= ortak * 0.8);
  K('pazar muhasebeci butun gun kasada kalir', pazarKasa === 0);
  K('pazar ders kitaplarindan depoya adam ayrilmaz', pazarDepo === 0);

  // ALISILMIS IZIN GUNU: onceki haftalardan ogrenilir; zorunlu gun, kapsama ve sezon onun onunde
  const pzt = n => new Date(2027, 5, 7 + 7 * n), izinGunu = (hh, ad) => GUNLER.filter(i => hh.gun(i).assignments[ad].leave === 'IZINLI').join('');
  // n. haftayi elle girilmis gibi yazar; izinler: {ad: gun}
  const gecmisYaz = async (n, izinler, elle = true, bosHafta = false) => {
    const gunler = {};
    GUNLER.forEach(i => { const A = {};
      if(!bosHafta) PEOPLE.forEach(p => { A[p.name] = izinler[p.name] === i ? {leave: 'IZINLI', start: null, end: null, zone: null} : {leave: 'NONE', start: '11:00', end: '19:30', zone: p.primary[0]};
        if(elle) A[p.name].manual = true; });
      gunler[fmtDate(addDays(pzt(n), i))] = {sup: null, assignments: A}; });
    await store.set('week:' + fmtDate(pzt(n)), JSON.stringify({days: gunler}));
  };
  const sil = async () => { for(let n = -10; n < 12; n++) await gecmisYaz(n, {}, false, true); };
  const uret = (n, hazirla) => hafta(2027, 5, 7 + 7 * n, hazirla);
  await sil(); kur([kisi('Yeni', ['KIRTASIYE'], [])]);
  const bos = [];
  for(let n = 0; n < 2; n++){ await sil(); h = await uret(n); bos.push(izinGunu(h, 'Ders A')); }
  K(`kayit yokken ogrenilen bir sey yok, hafta yine olusur (${bos.join(' ')})`, bos.every(x => x.length === 1) && Object.values(izinAliskanligi).every(x => x.every(y => y === 0)));
  const ogrenir = [];
  for(const g of [1, 0, 3]){
    await sil(); for(const n of [0, 1, 2]) await gecmisYaz(n, {'Ders A': g, 'Ders C': 1, 'Kafe A': 4, 'Kafe B': 6});
    h = await uret(3); ogrenir.push(izinGunu(h, 'Ders A'));
    if(g === 1) K('zorunlu izin gunu aliskanligin onunde', izinGunu(h, 'Ders C') === '4');
  }
  K(`izin gunu onceki haftalardaki gune gelir (${ogrenir.join(' ')})`, ogrenir.join('') === '103');
  // Gosterilen hafta ve sonrasi okunmaz
  const temiz = JSON.stringify(weekData.days);
  for(let n = 4; n < 10; n++) await gecmisYaz(n, {'Ders A': 0, 'Ders B': 0, 'Kafe A': 1});
  await uret(3);
  K('sonraki haftalar sonucu degistirmez', JSON.stringify(weekData.days) === temiz);
  // Duzen degisince yenisi ogrenilir; hic elle girilmemis hafta sayilmaz
  await sil(); for(const n of [0, 1, 2]) await gecmisYaz(n, {'Ders A': 0}); for(const n of [3, 4, 5]) await gecmisYaz(n, {'Ders A': 2});
  h = await uret(6); K('yeni duzen eskisinin onune gecer', izinGunu(h, 'Ders A') === '2');
  await sil(); for(const n of [0, 1]) await gecmisYaz(n, {'Ders A': 0}); for(const n of [2, 3, 4]) await gecmisYaz(n, {'Ders A': 2}, false);
  h = await uret(5); K('program kendi ciktisindan ogrenmez, elle girilen gun kalir', izinGunu(h, 'Ders A') === '0' && izinAliskanligi['Ders A'][2] === 0);
  // Uc hafta uretilip kaydedilir, ucunde de ayni gun: kendiliginden kaymaz
  const kayma = [izinGunu(h, 'Ders A')]; for(const n of [6, 7]){ h = await uret(n); kayma.push(izinGunu(h, 'Ders A')); }
  K(`art arda uretilen haftalarda izin gunu kaymaz (${kayma.join(' ')})`, kayma.join('') === '000');
  // Uzak hafta, degisen dukkan saati ve degisen kadro: aliskanlik kendiliginden silinir
  const agirlik = () => Math.max(0, ...Object.values(izinAliskanligi).map(x => Math.max(...x)));
  await sil(); for(const n of [0, 1, 2]) await gecmisYaz(n, {'Ders A': 0});
  await uret(11); K('uzak haftada aliskanlik kalmaz', agirlik() === 0);
  SHOP_HOURS.push({from: fmtDate(pzt(3)), days: GUNLER.map(i => i < 6 ? {open: '09:00', close: '21:00'} : {open: '11:00', close: '20:00'})});
  await uret(3); K('dukkan saati degisince (sezon) aliskanlik sayilmaz', agirlik() === 0);
  SHOP_HOURS.pop();
  kur(Array.from({length: 14}, (x, n) => kisi('Sezon ' + n, ['KIRTASIYE'], [])));
  await uret(3); K('kadronun yarisi degisince aliskanlik sayilmaz', agirlik() === 0);
  // Ayrilan, yeni gelen ve uzun izindeki kisi
  await sil(); kur(); for(const n of [0, 1, 2]) await gecmisYaz(n, {'Ders A': 1, 'Ders B': 2});
  kur([kisi('Yeni', ['KIRTASIYE'], [])]); PEOPLE = PEOPLE.filter(p => p.name !== 'Ders B'); rebuildPeople();
  h = await uret(3, A => GUNLER.forEach(i => { A(i)['Ders A'] = {leave: 'YILLIK', start: null, end: null, zone: null, manual: true}; }));
  K('yeni gelen izin alir, ayrilan sayilmaz, uzun izindeki izinde kalir', izinGunu(h, 'Yeni').length === 1 && !izinAliskanligi['Ders B'] && !izinAliskanligi['Yeni']
    && GUNLER.every(i => h.gun(i).assignments['Ders A'].leave === 'YILLIK'));
  console.log(hata ? `SONUC: ${hata} hata` : 'SONUC: tamam');
})();
