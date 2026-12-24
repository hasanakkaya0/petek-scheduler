/* KADRO DEGISIMI TESTI: biri ayrilinca / gelince ayarlar ve ileri haftalar eskimesin.
   Uydurma kadro, gercek kisi adi yok. */
(async () => {
  await new Promise(r => setTimeout(r, 60));
  let hata = 0;
  const K = (ad, ok) => { console.log(`[${ok ? 'GECTI' : 'KALDI'}] ${ad}`); if(!ok) hata++; };
  console.log('=== KADRO DEGISIMI TESTI ===');
  const kisi = (name, primary, backup, ek) => Object.assign({name, hasRow: true, type: 'Tam zamanlı', hours: 8.5, primary, backup: backup || [], sup: false}, ek);
  const KAFE = ['KAFE', 'SANATSAL', 'OKUMA_KITABI'];
  const kur = degis => {
    rules = JSON.parse(JSON.stringify(DEFAULT_RULES));
    const k = {sevkA: kisi('Sevk A', ['SEVKIYAT'], ['KASA', 'FOTOKOPI'], {sup: true}), sevkB: kisi('Sevk B', ['SEVKIYAT'], ['KASA'], {sup: true}),
      kasa: kisi('Kasiyer', ['KASA']), kasa2: kisi('Kasiyer 2', ['KASA'], ['KIRTASIYE']), kirt: kisi('Kirtasiye', ['KIRTASIYE']),
      dersA: kisi('Ders A', ['DERS_KITAPLARI'], ['KIRTASIYE']), dersB: kisi('Ders B', ['DERS_KITAPLARI'], ['FOTOKOPI']),
      kafeA: kisi('Kafe A', KAFE), kafeB: kisi('Kafe B', KAFE), foto: kisi('Fotokopici', ['FOTOKOPI'], ['OKUMA_KITABI'])};
    if(degis) degis(k);
    PEOPLE = Object.values(k); rebuildPeople();
  };
  const git = async (y, m, g) => { currentMonday = new Date(y, m, g); haftayaGoreKadroyuTazele(); await loadWeek(); ensureWeekPeople(); };
  const bosHafta = async (y, m, g) => {
    await git(y, m, g);
    Object.values(weekData.days).forEach(d => { d.sup = null; delete d.supManual; d.assignments = {}; });
    delete weekData.locked; ensureWeekPeople();
  };
  const gun = i => weekData.days[fmtDate(addDays(currentMonday, i))];
  const kaydet = () => store.set('week:' + fmtDate(currentMonday), JSON.stringify(weekData));
  const GUNLER = [0,1,2,3,4,5,6];
  const izin = ad => GUNLER.filter(i => gun(i).assignments[ad].leave === 'IZINLI').join('');

  // --- Kadro ayarlara uyuyorsa not yok ---
  kur(); await bosHafta(2027, 1, 1);
  K('kadro ve ayarlar uyumluysa eskiyen ayar notu yok', kadroNotlari().length === 0);

  // --- Notlar ---
  const not = degis => { kur(degis); return kadroNotlari(); };
  let n = not(k => { delete k.foto; });
  K('asil gorevlisi ayrilan bolum soylenir, yedekler sayilir', n.length === 1 && /^Fotokopi: asıl görevi burası olan kimse kalmadı/.test(n[0]) && n[0].includes('Sevk A, Ders B'));
  n = not(k => { delete k.kafeB; });
  K('kafeye tek kisi kalinca adiyla soylenir (tek reyonu bilen yedek sayilmaz)', n.length === 1 && n[0].includes('yalnız Kafe A bakabiliyor') && n[0].includes('bölümlerin hepsini'));
  n = not(k => { delete k.kafeA; delete k.kafeB; });
  K('kimse kalmayinca soylenir', n.length === 1 && n[0].includes('bakabilen kimse yok'));
  n = not(k => { delete k.kirt; delete k.kasa2; k.dersA.yedekMax = 0; });
  K('yedek siniri 0 olan kisi yedek sayilmaz', n.length === 1 && /^Kırtasiye: kadroda buraya bakabilen kimse yok/.test(n[0]));
  n = not(k => { k.yeni = kisi('Yeni Biri', []); });
  K('ana gorevi secilmemis yeni kisi soylenir', n.length === 1 && n[0].startsWith('Yeni Biri: ana görevi seçilmemiş'));
  n = not(k => { k.yeni = kisi('Yeni Biri', ['KIRTASIYE'], [], {hours: null}); });
  K('tam zamanli ama saati bos kisi soylenir', n.length === 1 && n[0].includes('günlük saati boş'));
  n = not(k => { k.yeni = kisi('Yeni Biri', ['KIRTASIYE'], [], {hours: null, type: 'Part-time'}); });
  K('part-time kiside saat bosken not yok', n.length === 0);
  n = not(k => { k.yeni = kisi('Donen Biri', ['KIRTASIYE'], [], {hours: 10}); });
  K('eski gunluk saatiyle donen kisi soylenir', n.length === 1 && n[0].includes('kuralındaki 8,5 saatten farklı: Donen Biri (10).'));
  currentMonday = new Date(2026, 10, 16);
  K('2026 haftalarinda mesai saati notu cikmaz', kadroNotlari().length === 0);
  n = not(k => { delete k.foto; }); rules.find(r => r.id === 'fotokopi').enabled = false;
  K('kapali kural icin not yok', kadroNotlari().length === 0);
  K('notlarda bozuk metin yok', !/undefined|NaN|null|—/.test(n.join()));

  // --- Kapanis grubunda tek kalan ---
  kur(k => { k.kirt.closeGroup = 'A'; }); await bosHafta(2027, 1, 1);
  let r = generateWeek();
  K('tek kisilik kapanis grubu "birlikte kapanis" yazmaz', !r.info.concat(r.warnings).some(x => /birlikte kapanış/.test(x)));
  K('tek kisilik kapanis grubu soylenir', r.warnings.some(x => x.includes('Kirtasiye: "A" kapanış grubunda tek kaldı')));
  kur(k => { k.kirt.closeGroup = 'A'; k.kasa.closeGroup = 'A'; }); await bosHafta(2027, 1, 1);
  r = generateWeek();
  K('iki kisilik kapanis grubu calisir', r.info.some(x => /Kasiyer \+ Kirtasiye bu hafta .* birlikte kapanış/.test(x)) && !r.warnings.some(x => x.includes('tek kaldı')));

  // --- Kafede bosluk olsa da tek reyonu bilen yazilmaz ---
  kur(k => { delete k.kafeB; k.foto2 = kisi('Fotokopici 2', ['FOTOKOPI'], ['OKUMA_KITABI']); }); await bosHafta(2027, 1, 1);
  generateWeek();
  K('bolumlerin tamamina bakamayan kafe bosluguna yazilmaz', GUNLER.every(i => ['Fotokopici', 'Fotokopici 2'].every(ad => {
    const a = gun(i).assignments[ad]; return !isWorking(a) || (a.zone !== 'OKUMA_KITABI' && !(a.blocks || []).some(b => b.zone === 'OKUMA_KITABI')); })));

  // --- Izin gunu dagitimi guncel kurallara bakar, kodda yazili ilk kurallara degil ---
  kur(k => { ['kirt', 'sevkA', 'dersA'].forEach(x => { k[x].prefOffDay = 2; k[x].prefOffStrict = true; });
    k.kafeA.prefOffDay = 2; k.kafeB.primary = ['OKUMA_KITABI', 'KAFE', 'SANATSAL']; k.kafeB.prefOffDay = 2; });
  rules.find(x => x.critical).enabled = false;
  await bosHafta(2027, 1, 1); generateWeek();
  K(`kafe kurali kapaliysa iki kafeci ayni tercih gununde izin alir (${izin('Kafe A')}/${izin('Kafe B')})`, izin('Kafe A') === '2' && izin('Kafe B') === '2');

  // --- Ayrilan kisinin ileri haftalari ---
  kur();
  for(const g of [4, 11, 18, 25]){
    await bosHafta(2027, 0, g);
    [0,1,2,3,4,5].forEach(i => { gun(i).assignments['Sevk A'] = {leave: 'NONE', start: '09:00', end: '20:00', zone: 'SEVKIYAT', manual: true}; });
    gun(6).assignments['Sevk A'] = {leave: 'IZINLI', start: null, end: null, zone: null, manual: true};
    gun(6).assignments['Kasiyer'] = {leave: 'NONE', start: '11:00', end: '19:30', zone: 'KASA', manual: true};
    gun(1).sup = 'Sevk A'; gun(1).supManual = true; gun(2).sup = 'Sevk B'; gun(2).supManual = true;
    await kaydet();
  }
  const hafta = async k => JSON.parse((await store.get('week:' + k)).value);
  await git(2027, 0, 11);
  await ileriHaftalardanCikar('Sevk A');
  const h4 = await hafta('2027-01-04'), h18 = await hafta('2027-01-18'), h25 = await hafta('2027-01-25');
  K('ayrilanin ileri haftalardaki gunleri silinir', [h18, h25].every(h => Object.values(h.days).every(d => !d.assignments['Sevk A'] && d.sup !== 'Sevk A')));
  K('onceki haftalari durur', Object.values(h4.days).filter(d => isWorking(d.assignments['Sevk A'])).length === 6 && h4.days['2027-01-05'].sup === 'Sevk A');
  K('baskasinin gunune ve sorumlusuna dokunulmaz', h18.days['2027-01-24'].assignments['Kasiyer'].manual === true && h18.days['2027-01-20'].sup === 'Sevk B' && h18.days['2027-01-20'].supManual === true);
  // Eski bir haftaya bakarken cikarilirsa bugune kadarki gercek haftalar silinmez
  const bugun = mondayOf(new Date());
  currentMonday = new Date(bugun); await bosHafta(bugun.getFullYear(), bugun.getMonth(), bugun.getDate());
  gun(0).assignments['Sevk A'] = {leave: 'NONE', start: '09:00', end: '17:30', zone: 'SEVKIYAT'}; await kaydet();
  const eski = addDays(bugun, -28); await git(eski.getFullYear(), eski.getMonth(), eski.getDate());
  await ileriHaftalardanCikar('Sevk A');
  K('bugunun haftasi ve oncesi silinmez', isWorking((await hafta(fmtDate(bugun))).days[fmtDate(bugun)].assignments['Sevk A']));

  // --- Eskiden kalmis kayit: ayrilan hala elle sorumlu ---
  h18.days['2027-01-19'].sup = 'Sevk A'; h18.days['2027-01-19'].supManual = true;
  await store.set('week:2027-01-18', JSON.stringify(h18));
  await store.set('week:2027-01-04', JSON.stringify(h4));      // yukaridaki silme ileri hafta diye bunu da temizledi
  PEOPLE.find(p => p.name === 'Sevk A').endWeek = '2027-01-04';
  await git(2027, 0, 18);
  K('ayrilan kisi aksam sorumlusu kalmaz', gun(1).sup === null && !gun(1).supManual);
  K('ayrilan kisi 19:00 da kasada sayilmaz', !(coverageAt(addDays(currentMonday, 1), '2027-01-19', 19 * 60).KASA || []).includes('Sevk A'));
  await donusumGecmisiniYukle(); r = generateWeek();
  K('uretilen haftada ve raporda ayrilanin adi gecmez', !JSON.stringify([weekData, r]).includes('Sevk A'));
  await git(2027, 0, 4);
  K('calistigi haftada sorumlulugu durur', gun(1).sup === 'Sevk A');

  // "Kadrodan cikar" dugmesi bu temizligi yapiyor mu? (taklit tarayicida dugmeye basilamiyor, kaynaktan bakilir)
  const kaynak = fs.readFileSync(process.env.APPDIR + '/js/settings-panels.js', 'utf8');
  const cikar = kaynak.slice(kaynak.indexOf("getElementById('pDelete').addEventListener"), kaynak.indexOf('async function ileriHaftalardanCikar'));
  K('kadrodan cikarinca ileri haftalar, geri al ve eski rapor temizlenir', ['await ileriHaftalardanCikar(editingPerson)', 'undoTemizle()', 'sonOlusturmaRaporu = null'].every(x => cikar.includes(x)));
  console.log(hata ? `SONUC: ${hata} hata` : 'SONUC: tamam');
})();
