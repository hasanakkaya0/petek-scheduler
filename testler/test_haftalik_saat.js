/* ============================================================
   HAFTALIK SAAT KONTROLU + HAFTA ICI ERKEN GELIS (Aralik 2026)
   - Uzun ve kisa gunler birbirini dengeler: haftalik toplam dogruysa
     ne "eksik" uyarisi ne "fazla" notu cikar (eskiden her gun icin cikiyordu)
   - Haftalik toplam gercekten eksik/fazlaysa bir kez yazilir
   - Pazar telafisi: Pazar calisan kisinin 1 saat eksigi normal
   - "Hafta ici erken gelir" (08:30): acilis vardiyasi o saatte baslar,
     sure ayni kalir; Cumartesi/Pazar etkilenmez
   Not: gercek ad yazilmaz (depo herkese acik); kisiler ozelliklerine gore secilir.
   ============================================================ */
(async () => {
  await new Promise(r=>setTimeout(r,80));
  const gec=[],kal=[]; const K=(a,s)=>(s?gec:kal).push(a);

  // Verisi olmayan ileri hafta
  currentMonday = new Date(2026,11,7); await loadWeek(); haftayaGoreKadroyuTazele(); ensureWeekPeople();
  const keys = [...Array(7)].map((_,i)=>fmtDate(addDays(currentMonday,i)));
  const tam = ROSTER.filter(p => !isOnCall(p) && isFullTime(p));
  const P10 = tam.find(p => p.hours === 10), P9 = tam.find(p => p.hours === 9);
  const yaz = (p, gunler) => keys.forEach((k,i) => {
    weekData.days[k].assignments[p.name] = gunler[i]
      ? {leave:'NONE', start:gunler[i][0], end:gunler[i][1], zone:p.primary[0], manual:true}
      : {leave:'IZINLI', start:null, end:null, zone:null, manual:true};
  });
  const bul = p => haftalikSaatFarklari().find(x => x.p === p);
  const kotaNotu = p => haftaSorunlariniHesapla().notlar.filter(n => n.includes(p.name) && /saat/.test(n));

  // 1) 10 saatci: iki gun 11 saat, iki gun 9 saat, Pazar 11-20 (dukkan 9 saat): toplam dogru
  yaz(P10, [['09:00','20:00'],['09:00','18:00'],['09:00','20:00'],['10:00','19:00'],['09:00','19:00'],null,['11:00','20:00']]);
  K('10 saatci: uzun ve kisa gunler dengeliyse fark yok', !bul(P10));
  K('10 saatci: dengeli haftada kota notu cikmaz (eskiden 2 not cikardi)', kotaNotu(P10).length === 0);

  // 2) 9 saatci: Pazar calisiyor, 53 saat = Pazar telafisiyle dogru
  yaz(P9, [['09:00','20:00'],['09:00','16:00'],['09:00','18:00'],['09:00','18:00'],['09:00','17:00'],null,['11:00','20:00']]);
  K('9 saatci: Pazar calisip 53 saat = dogru (Pazar telafisi)', !bul(P9));

  // 3) 9 saatci: 51 saat = 2 saat eksik
  yaz(P9, [['09:00','18:00'],['09:00','16:00'],['09:00','18:00'],['09:00','18:00'],['09:00','17:00'],null,['11:00','20:00']]);
  const e = bul(P9);
  K('9 saatci: 51 saat -> "2 saat eksik", olmasi gereken 53', e && e.fark === -2 && e.toplam === 51 && e.beklenen === 53);

  // 4) 9 saatci: 57 saat (11+11+9+9+8+9) -> 53 olmali, +4 fazla notu bir kez
  yaz(P9, [['09:00','20:00'],['09:00','20:00'],['09:00','18:00'],['09:00','18:00'],['09:00','17:00'],null,['11:00','20:00']]);
  const f = bul(P9);
  K('9 saatci: 57 saat -> +4 fazla, tek not', f && f.fark === 4 && f.toplam === 57 && kotaNotu(P9).length === 1);

  // 4b) Borc/Alacak sayaci ayni Pazar telafisi kuralini kullanir
  const sayac = p => Math.round((autoDiffForStoredWeek(weekData, currentMonday)[p.name] || 0) * 10) / 10;
  yaz(P9, [['09:00','20:00'],['09:00','16:00'],['09:00','18:00'],['09:00','18:00'],['09:00','17:00'],null,['11:00','20:00']]);
  K('Borc/Alacak: elle yazilmis 53 saat (Pazar calisti) = 0, borclu yazilmaz', sayac(P9) === 0);
  yaz(P9, [['09:00','18:00'],['09:00','18:00'],['09:00','18:00'],['09:00','18:00'],['09:00','18:00'],null,['11:00','20:00']]);
  K('Borc/Alacak: 54 saat (Pazar telafisi yapilmamis) = +1', sayac(P9) === 1);
  yaz(P9, [['09:00','18:00'],['09:00','18:00'],['09:00','18:00'],['09:00','18:00'],['09:00','18:00'],['09:00','18:00'],null]);
  K('Borc/Alacak: Pazar calismayan 54 saat = 0 (telafi yok)', sayac(P9) === 0);
  yaz(P10, [['09:00','20:00'],['09:00','18:00'],['09:00','20:00'],['10:00','19:00'],['09:00','19:00'],null,['11:00','20:00']]);
  K('Borc/Alacak: 10 saatci tam Pazar (11-20) 59 saat = 0 (cift sayilmaz)', sayac(P10) === 0);
  const k1 = keys[1];   // Sali: jeneratorun Pazar telafisi icin kistigi gun (8 saat, isaretli)
  yaz(P9, [['09:00','18:00'],null,['09:00','18:00'],['09:00','18:00'],['09:00','18:00'],null,['11:00','20:00']]);
  weekData.days[k1].assignments[P9.name] = {leave:'NONE', start:'09:00', end:'17:00', zone:P9.primary[0], sundayComp:true};
  K('Borc/Alacak: otomatik olusturulan (telafi isaretli) hafta eskisi gibi 0', sayac(P9) === 0);

  // 5) Erken gelis
  const eskiE = P10.erkenGelis;
  P10.erkenGelis = '08:30';
  const pzt = addDays(currentMonday, 0), cmt = addDays(currentMonday, 5);
  const s1 = makeShift(P10, pzt, 'open'), s2 = makeShift(P10, cmt, 'open'), s3 = makeShift(P10, pzt, 'close');
  const acilis = operatingHours(pzt).open;
  K('Erken gelis: hafta ici acilis vardiyasi 08:30da baslar, sure ayni', s1.start === '08:30' && (toMin(s1.end) - toMin(s1.start)) === P10.hours*60);
  K('Erken gelis: Cumartesi dukkan acilisinda baslar', s2.start === operatingHours(cmt).open);
  K('Erken gelis: kapanis vardiyasini etkilemez', s3.end === operatingHours(pzt).close);
  delete P10.erkenGelis;
  K('Erken gelis bos: acilis vardiyasi dukkan acilisinda', makeShift(P10, pzt, 'open').start === acilis);
  if(eskiE) P10.erkenGelis = eskiE;

  // 6) Otomatik olusturma erken gelisi kullanir
  P10.erkenGelis = '08:30';
  weekData = emptyWeek(); generateWeek();
  const erkenGun = keys.slice(0,5).some(k => { const a = weekData.days[k].assignments[P10.name]; return isWorking(a) && a.start === '08:30'; });
  const hsErken = keys.slice(5).some(k => { const a = weekData.days[k].assignments[P10.name]; return isWorking(a) && a.start === '08:30'; });
  K('Otomatik olusturma: hafta ici en az bir gun 08:30 acilis', erkenGun);
  K('Otomatik olusturma: hafta sonu 08:30 yok', !hsErken);
  delete P10.erkenGelis; if(eskiE) P10.erkenGelis = eskiE;

  // 7) Ayar penceresinde alan var
  const fs = require('fs');
  const html = fs.readFileSync(process.env.APPDIR + '/index.html', 'utf8');
  const sp = fs.readFileSync(process.env.APPDIR + '/js/settings-panels.js', 'utf8');
  K('Kisi penceresinde "Hafta ici acilista erken gelir" alani var ve kaydediliyor',
    html.includes('id="pErkenGelis"') && /rec\.erkenGelis = erkenGelis/.test(sp));

  weekData = emptyWeek();
  console.log('=== HAFTALIK SAAT + ERKEN GELIS TESTI ===');
  gec.forEach(x=>console.log('  [GECTI] '+x));
  kal.forEach(x=>console.log('  [KALDI] '+x));
  console.log('');
  console.log('  Sonuc: '+gec.length+' gecti, '+kal.length+' kaldi');
})();
