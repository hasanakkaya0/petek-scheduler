/* ============================================================
   ZORUNLU IZIN GUNU + SECMELI DONUSUMLU IZIN (Aralik 2026)
   - "Zorunlu" isaretli kisi o gunu HER HAFTA izinli alir
     (ayni bolumden iki kisi ayni gun zorunluysa ikisi de)
   - Dönüsümlü iki gun (ör. Cuma/Pazar) haftadan haftaya doner;
     ters fazli iki kisi hep farkli gunde izinli olur
   - Elle "calissin" (sabit) yazilan gun zorunlu izni ezer + uyari
   - Eski 'weekend-alt' ayari aynen calisir
   - "Neler degisti?" penceresi bir kez cikar
   Not: gercek ad yazilmaz (depo herkese acik); kisiler ozelliklerine gore secilir.
   ============================================================ */
(async () => {
  await new Promise(r=>setTimeout(r,80));
  const gec=[],kal=[]; const K=(a,s)=>(s?gec:kal).push(a);

  const gunler = () => [...Array(7)].map((_,i)=>fmtDate(addDays(currentMonday,i)));
  const izinli = (ad) => gunler().map((k,i)=>({k,i}))
      .filter(({k}) => isOffLeave(weekData.days[k].assignments[ad])).map(({i})=>i);

  // Verisi olmayan ileri haftalar: elle girilmis hucre / yillik izin karismasin
  const ILK = new Date(2027,0,4);
  currentMonday = ILK; await loadWeek(); ensureWeekPeople();

  const adaylar = ROSTER.filter(p => !isOnCall(p) && isFullTime(p));
  // Ayni bolumden iki kisi (Cuma zorunlu) — asil zor durum: normalde ayni gun izin almazlar
  let A=null, B=null;
  for(const p of adaylar){ const q = adaylar.find(x => x!==p && x.primary[0]===p.primary[0]); if(q){ A=p; B=q; break; } }
  const kalan = adaylar.filter(p => p!==A && p!==B);
  const C = kalan[0], D = kalan[1], E = kalan[2];
  const eski = new Map([A,B,C,D,E].map(p => [p, JSON.stringify(p)]));
  const temizle = p => { ['prefOff','prefOffDay','prefOffStrict','altDays','altPhase'].forEach(k => delete p[k]); };
  [A,B,C,D,E].forEach(temizle);

  A.prefOffDay = 4; A.prefOffStrict = true;
  B.prefOffDay = 4; B.prefOffStrict = true;
  C.prefOff = 'alt'; C.altDays = [4,6]; C.altPhase = donusumFazi(0); C.prefOffStrict = true;  // bu hafta Cuma
  D.prefOff = 'alt'; D.altDays = [4,6]; D.altPhase = donusumFazi(1); D.prefOffStrict = true;  // bu hafta Pazar
  E.prefOffDay = 0; E.prefOffStrict = true;

  let hepsi = true, dongu = true, ters = true, tek = true;
  const satirlar = [];
  for(let h=0; h<4; h++){
    currentMonday = addDays(ILK, 7*h); await loadWeek(); ensureWeekPeople();
    generateWeek();
    const iA=izinli(A.name), iB=izinli(B.name), iC=izinli(C.name), iD=izinli(D.name), iE=izinli(E.name);
    satirlar.push(`   hafta ${h+1}: A ${iA} | B ${iB} | C ${iC} | D ${iD} | E ${iE}`);
    if(!iA.includes(4) || !iB.includes(4) || !iE.includes(0)) hepsi = false;
    const beklC = h%2===0 ? 4 : 6, beklD = h%2===0 ? 6 : 4;
    if(!iC.includes(beklC) || !iD.includes(beklD)) dongu = false;
    if(iC.includes(beklD) || iD.includes(beklC)) ters = false;
    // tam zamanli: haftada yine TEK izin gunu (zorunlu gun ustune ikinci verilmez)
    [A,B,C,D,E].forEach(p => { if(p.offDays == null && izinli(p.name).length !== 1) tek = false; });
  }
  console.log('Test kisileri: A,B ayni bolum (' + A.primary[0] + ') Cuma zorunlu; C/D Cuma-Pazar ters donusumlu; E Pazartesi');
  satirlar.forEach(s => console.log(s));
  console.log('   (0=Pzt ... 4=Cum, 6=Paz)');
  console.log('');
  K('zorunlu gun her hafta verildi (ayni bolumden iki kisi ayni Cuma dahil)', hepsi);
  K('donusumlu Cuma/Pazar haftadan haftaya dondu', dongu);
  K('ters fazli iki kisi hic ayni gun izinli olmadi', ters);
  K('zorunlu gunun ustune ikinci izin verilmedi (tam zamanli = 1 gun)', tek);

  // Faz hesabi: formda "bu hafta 2. gun" secilince bu hafta gercekten 2. gun
  currentMonday = new Date(2027,1,15);
  const P = {prefOff:'alt', altDays:[1,3], altPhase: donusumFazi(1), prefOffStrict:true};
  const buHafta = zorunluIzinGunu(P);
  currentMonday = new Date(2027,1,22);
  K('form fazi dogru: bu hafta secilen gun, gelecek hafta oteki', buHafta === 3 && zorunluIzinGunu(P) === 1);

  // Eski ayar aynen: weekend-alt cift haftada Cumartesi
  const W = {prefOff:'weekend-alt'};
  K('eski "donusumlu hafta sonu" ayari degismedi', (() => { const a = donusumluIzin(W); return a && a.target === ((weekIndex()%2===0)?5:6); })());
  K('Zorunlu isaretsizken zorunlu gun yok (eski davranis)', zorunluIzinGunu({prefOffDay:4}) === null);

  // Elle "calissin" yazilan gun zorunlu izni ezer, raporda uyari cikar
  currentMonday = new Date(2027,2,1); await loadWeek(); ensureWeekPeople();
  const cum = gunler()[4];
  weekData.days[cum].assignments[A.name] = {leave:'NONE', start:'09:00', end:'19:00', zone:A.primary[0], manual:true};
  const r = generateWeek();
  const iA = izinli(A.name);
  K('elle "calissin" yazilan Cuma korundu, izin baska gune verildi', !iA.includes(4) && iA.length >= 1);
  K('bu durum raporda uyari olarak yazildi', r.warnings.some(w => w.includes(A.name) && w.includes('zorunlu')));

  // Ayar formu alanlari var mi
  ['pPrefStrict','pAltA','pAltB','pAltBuHafta','pAltAlan','yenilikOverlay','btnYenilikler'].forEach(id =>
    K('sayfada #' + id + ' var', !!document.getElementById(id)));

  // Neler degisti? ozeti veriden ad okuyor, bir kez gosteriliyor
  const oz = Yenilikler.zorunluOzet([A, C, {name:'X', prefOffDay:2}]);
  K('"Neler degisti" ozeti yalnizca zorunlu olanlari listeler', oz.length === 2 && oz[1].ne.includes('Cuma') && oz[1].ne.includes('Pazar'));
  try{ localStorage.removeItem('petek-yenilik-goruldu'); }catch(e){}
  const once = Yenilikler.gorulduMu();
  Yenilikler.kapat();
  K('"Neler degisti" bir kez gosterilir (Anladim sonrasi gorulmus sayilir)', once === false && Yenilikler.gorulduMu() === true);

  // Kisileri eski haline getir
  [A,B,C,D,E].forEach(p => { temizle(p); Object.assign(p, JSON.parse(eski.get(p))); });

  console.log('=== ZORUNLU IZIN TESTI ===');
  gec.forEach(x=>console.log('  [GECTI] '+x));
  kal.forEach(x=>console.log('  [KALDI] '+x));
  console.log('');
  console.log('  Sonuc: '+gec.length+' gecti, '+kal.length+' kaldi');
})();
