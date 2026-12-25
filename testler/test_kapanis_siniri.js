/* ============================================================
   KAPANIS SINIRI ("haftada N gun kapanisa kalmasin")
   - Sinir gercekten uygulanmali
   - KAPANIS GRUBU siniri EZMEMELI (15 Agustos hatasi)
   - Saatler kisalmamali
   - Kapsama bozulmamali
   ============================================================ */
(async () => {
  await new Promise(r=>setTimeout(r,80));
  const gec=[],kal=[]; const K=(a,s)=>(s?gec:kal).push(a);

  // Kapanis grubu OLAN birini sec (asil test bu)
  const d = ROSTER.find(p=>p.closeGroup && isFullTime(p) && !isOnCall(p))
         || ROSTER.find(p=>isFullTime(p) && !isOnCall(p));
  currentMonday = new Date(2026,7,17);

  const olc = async () => {
    await loadWeek(); ensureWeekPeople();
    const r = generateWeek();
    const keys=[...Array(7)].map((_,i)=>fmtDate(addDays(currentMonday,i)));
    let kap=0, calisilan=0, kotaAlti=0, bos=0;
    for(let i=0;i<7;i++){
      const dObj=addDays(currentMonday,i), oh=operatingHours(dObj);
      const a=weekData.days[keys[i]].assignments[d.name];
      if(isWorking(a)){
        calisilan++;
        if(toMin(a.end)>=toMin(oh.close) && (toMin(oh.close)-toMin(oh.open))>600) kap++;
        const sure=(toMin(a.end)-toMin(a.start))/60;
        if(d.hours && sure < d.hours-0.01 && !a.sundayComp
           && !(toMin(a.start)<=toMin(oh.open)&&toMin(a.end)>=toMin(oh.close))) kotaAlti++;
      }
      for(let m=toMin(oh.open); m<toMin(oh.close); m+=30){
        const cov=coverageAt(dObj,keys[i],m);
        rules.filter(x=>x.enabled).forEach(rule=>{
          if(!kuralGecerliMi(rule,m,toMin(oh.open),toMin(oh.close))) return;
          const cc=rule.zones.reduce((s,z)=>s+(cov[z]?cov[z].length:0),0);
          if(cc<rule.min) bos+=0.5;
        });
      }
    }
    return {kap, calisilan, kotaAlti, bos, gaps:r.gaps.length};
  };

  delete d.earlyDays;
  const once = await olc();
  d.earlyDays = 6;                       // 6 gun kapanisa kalmasin -> 0 kapanis
  const sonra = await olc();
  delete d.earlyDays;

  console.log('Test kisisi: ' + d.name + (d.closeGroup ? '  (kapanis grubu: ' + d.closeGroup + ')' : ''));
  console.log('   ayarsiz  -> ' + once.kap + ' kapanis, ' + once.bos + ' bos saat');
  console.log('   sinirli  -> ' + sonra.kap + ' kapanis, ' + sonra.bos + ' bos saat');
  console.log('');

  K('kapanis sayisi 0a indi (grup zorlamasi siniri ezmedi)', sonra.kap === 0);
  K('calisilan gun sayisi degismedi', sonra.calisilan === once.calisilan);
  K('saatler kisalmadi (kota-alti gun yok)', sonra.kotaAlti === 0);
  K('kapsama bozulmadi (bos saat artmadi)', sonra.bos <= once.bos + 0.01);

  // MUHASEBECI (24 Aralik 2026): asil gorevi Muhasebe olan kisi kasada kapatinca uyari
  // "Muhasebeye 1 kisi bakiyor, birinin kapatmasi gerekiyor" diyordu. Muhasebenin kurali
  // yok, orada kapanis zorunlu degil: sebep gercekten kapattigi bolum (Kasa) olmali.
  ROSTER.forEach(p => { p.primary = p.primary.filter(z => z !== 'KASA'); p.backup = (p.backup || []).filter(z => z !== 'KASA'); });
  d.primary = ['MUHASEBE']; d.backup = ['KASA']; delete d.closeGroup; d.earlyDays = 5;
  currentMonday = new Date(2026,8,7); await loadWeek(); ensureWeekPeople();
  Object.values(weekData.days).forEach(g => Object.keys(g.assignments).forEach(n => { g.assignments[n] = blankAssignment(); }));
  Object.keys(weekData.days).sort().slice(1, 5).forEach(k => {                      // 4 aksam elle: kasada kapatiyor
    weekData.days[k].assignments[d.name] = {leave:'NONE', start:'11:00', end:operatingHours(new Date(k + 'T12:00')).close, zone:'KASA', manual:true};
  });
  const uyari = generateWeek().warnings.find(w => w.includes('Kapanış sınırı')) || '';
  const parca = uyari.slice(uyari.indexOf(d.name));
  const cumle = parca.slice(0, parca.indexOf(';') < 0 ? undefined : parca.indexOf(';'));
  K('muhasebeci kasada kapatinca sebep Kasa yazar', uyari.includes(d.name) && /Kasa \d gün/.test(cumle));
  K('Muhasebe kapanis sebebi olarak gosterilmez', !uyari.includes('Muhasebe'));

  // YEDEK GOREVLI KENDI ISINDE KALIR: kasiyer kapanisa kalmiyor, kasanin tek yedegi sevkiyatci.
  // Eskiden sevkiyatci butun gun kasaya yaziliyordu; simdi yalniz kasiyerin olmadigi saatlerde bakar.
  const kasiyer = ROSTER.find(p => p !== d && isFullTime(p) && !isOnCall(p) && !p.closeGroup && !p.dayBlocks);
  ROSTER.forEach(p => { p.primary = p.primary.filter(z => z !== 'SEVKIYAT'); });
  Object.assign(kasiyer, {primary: ['KASA'], backup: [], earlyDays: 6, hours: 8.5});
  Object.assign(d, {primary: ['SEVKIYAT'], backup: ['KASA'], hours: 8.5}); delete d.earlyDays;
  currentMonday = new Date(2026,8,14); await loadWeek(); ensureWeekPeople();
  Object.values(weekData.days).forEach(g => Object.keys(g.assignments).forEach(n => { g.assignments[n] = blankAssignment(); }));
  generateWeek();
  let ikisiVar = 0, tamGunKasa = 0, aksamKasa = 0, kasaBos = 0;
  Object.keys(weekData.days).sort().forEach(k => {
    const g = weekData.days[k].assignments, x = g[d.name], y = g[kasiyer.name];
    if(!isWorking(x) || !isWorking(y) || new Date(k + 'T12:00').getDay() === 0) return;   // Pazar sevkiyat yok, kasada durur
    ikisiVar++;
    if(x.zone === 'KASA') tamGunKasa++;
    if((x.blocks || []).some(b => b.zone === 'KASA')) aksamKasa++;
    for(let m = toMin(y.end); m < toMin(x.end); m += 30) if(!(coverageAt(new Date(k + 'T12:00'), k, m).KASA || []).length && kuralGecerliMi(rules.find(r => r.id === 'kasa'), m, 540, toMin(operatingHours(new Date(k + 'T12:00')).close))) kasaBos++;
  });
  K(`sevkiyatci tam gun kasaya yazilmaz (${ikisiVar} gunde ${tamGunKasa})`, ikisiVar >= 4 && tamGunKasa === 0);
  K(`kasiyer cikinca kasaya gecer (${aksamKasa} gun), kasa bos kalmaz`, aksamKasa >= 4 && kasaBos === 0);

  console.log('=== KAPANIS SINIRI TESTI ===');
  gec.forEach(x=>console.log('  [GECTI] '+x));
  kal.forEach(x=>console.log('  [KALDI] '+x));
  console.log('');
  console.log('  Sonuc: '+gec.length+' gecti, '+kal.length+' kaldi');
})();
