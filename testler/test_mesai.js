/* ============================================================
   FAZLA MESAI (2027'den itibaren, ay toplami) + RAPORLU + 2026 ARSIVI
   Kararlastirilan senaryolarin hepsi: standart ay, 5/6/3 izin, bir hafta 2 izin
   ertesi hafta 0, yillik izin, rapor, borc izni, eksinin devretmesi, odendi
   kilidi, kapali gun, ay ortasinda giren, ucret degisikligi.
   Ucretler ornektir (100/150), gercek ucret koda yazilmaz.
   ============================================================ */
(async () => {
  await new Promise(r => setTimeout(r, 80));
  const gec = [], kal = []; const K = (a, s) => (s ? gec : kal).push(a);
  const fs = require('fs');
  const AD = 'Test Mesai', ARK = 'Test Arkadas';
  PEOPLE.push({name: AD, hours: 10, type: 'Tam zamanlı', primary: [], backup: []}, {name: ARK, hours: 9, type: 'Tam zamanlı', primary: [], backup: []});
  saveSettings = async () => ({});
  const sifirla = () => { mesaiAyar = mesaiVarsayilan(); mesaiAyar.kurallar[0].ucret = 100; };

  const vardiya = saat => ({leave: 'NONE', start: '09:00', end: hhmm(540 + saat * 60), zone: null});
  const izin = tur => ({leave: tur, start: null, end: null, zone: null});
  // aylar: {'2027-04': {izinli:[gun..], yillik:[], rapor:[], borc:[], bos:[], saat}}; arkadas hep calisir (gun kapali sayilmasin)
  const okuyucu = (aylar, kapali) => async d => {
    const t = aylar[fmtDate(d).slice(0, 7)], g = d.getDate();
    if(!t) return {};
    if((kapali || []).includes(fmtDate(d))) return {[AD]: izin('IZINLI'), [ARK]: izin('IZINLI')};
    const a = {[ARK]: vardiya(8.5)};
    if((t.bos || []).includes(g)) return a;
    const tur = (t.izinli || []).includes(g) ? 'IZINLI' : (t.yillik || []).includes(g) ? 'YILLIK' : (t.rapor || []).includes(g) ? 'RAPOR' : (t.borc || []).includes(g) ? 'BORC' : null;
    a[AD] = tur ? izin(tur) : vardiya(t.saat || 10);
    return a;
  };
  const satir = async (ay, tarif, kapali) => (await mesaiHesapla(ay, okuyucu({[ay]: tarif}, kapali))).satirlar.find(x => x.ad === AD);
  const araligi = (a, b) => [...Array(b - a + 1)].map((_, i) => a + i);
  sifirla();

  // 1) Nisan 2027 (30 gun), gunde 10 saat: beklenen mesai saatleri
  const NIS = '2027-04';
  for(const [ad, tarif, mesai, sonraki] of [
    ['standart, 4 izin = +39', {izinli:[1,8,15,22]}, 39, 0],
    ['gunde 9 saat = +13', {izinli:[1,8,15,22], saat:9}, 13, 0],
    ['gunde tam 8,5 saat = 0', {izinli:[1,8,15,22], saat:8.5}, 0, 0],
    ['bir hafta 2 izin, ertesi hafta 0 = yine +39', {izinli:[5,6,19,26]}, 39, 0],
    ['izin 5 kez = +37,5', {izinli:[1,8,15,22,29]}, 37.5, 0],
    ['6 izin, 1\'i ekstra = +27,5', {izinli:[1,2,8,15,22,29]}, 27.5, 0],
    ['3 izin = +49', {izinli:[1,8,15]}, 49, 0],
    ['4 izin + 1 gun yillik izin = +37,5', {izinli:[1,8,15,22], yillik:[2]}, 37.5, 0],
    ['4 izin + 1 gun rapor = yillik izinle ayni', {izinli:[1,8,15,22], rapor:[2]}, 37.5, 0],
    ['tam hafta yillik izin (7 gun) + 3 izin = +30', {izinli:[1,8,15], yillik:araligi(19,25)}, 30, 0],
    ['tam hafta 6 yillik + 1 izin yazilsa da ayni = +30', {izinli:[1,8,15,25], yillik:araligi(19,24)}, 30, 0],
    ['2 hafta yillik izin + 2 izin = +21', {izinli:[1,8], yillik:araligi(12,25)}, 21, 0],
    ['yillik izin haftalik iznin yerine gectiyse iki kez sayilmaz = +39', {izinli:[1,8,15], yillik:[22]}, 39, 0],
    ['butun ay yillik izin = 0', {yillik:araligi(1,30)}, 0, 0],
    ['butun ay raporlu = 0', {rapor:araligi(1,30)}, 0, 0],
    ['4 izin + 1 borc izni = +29', {izinli:[1,8,15,22], borc:[2]}, 29, 0],
    ['gunde 8 saat = -13, sonraki aya gecer', {izinli:[1,8,15,22], saat:8}, 0, -13],
  ]){
    const x = await satir(NIS, tarif);
    K(`${ad} (olculen ${x && x.mesai} / ${x && x.sonraki})`, x && x.mesai === mesai && x.sonraki === sonraki && x.tutar === mesai * 100);
  }
  K('28 gunluk ay standart = +36', (await satir('2027-02', {izinli:[1,8,15,22]})).mesai === 36);
  K('28 gunluk ayda 5. izin ekstra sayilir = +26', (await satir('2027-02', {izinli:[1,8,15,22,23]})).mesai === 26);
  K('31 gunluk ay standart = +40,5', (await satir('2027-03', {izinli:[1,8,15,22]})).mesai === 40.5);

  // 2) Kapali gun: herkese Izinli yazilir, kimseyi etkilemez
  const kp = await satir(NIS, {izinli:[1,8,15,22]}, ['2027-04-23']);
  K('kapali gun ekstra izin sayilmaz: 25 gun x 1,5 = 37,5', kp.kapali === 1 && kp.izinli === 4 && kp.mesai === 37.5);

  // 3) Eksi devreder, arti devretmez
  const uc = {'2027-01': {izinli:[1,8,15,22], saat:8}, '2027-02': {izinli:[1,8,15,22], saat:8.75}, '2027-03': {izinli:[1,8,15,22]}, '2027-04': {izinli:[1,8,15,22], saat:8.5}};
  const a = async ay => (await mesaiHesapla(ay, okuyucu(uc))).satirlar.find(x => x.ad === AD);
  const [o, s, m, n] = [await a('2027-01'), await a('2027-02'), await a('2027-03'), await a('2027-04')];
  K('Ocak -13,5: odenen 0', o.mesai === 0 && o.sonraki === -13.5);
  K('Subat +6: eksiyi azaltir, odenen 0, kalan -7,5', s.fark === 6 && s.onceki === -13.5 && s.mesai === 0 && s.sonraki === -7.5);
  K('Mart +40,5: eksi dusuldukten sonra 33 odenir', m.onceki === -7.5 && m.mesai === 33 && m.sonraki === 0);
  K('Nisan: Mart\'in artisi devretmez', n.onceki === 0 && n.mesai === 0);

  // 4) Elle duzeltme eksiyi silebilir
  mesaiAyar.duzeltmeler.push({id: 'x', ay: '2027-01', name: AD, saat: 13.5, not: 'silindi'});
  K('elle duzeltme +13,5 Ocak eksisini siler, Subat 6 saat oder', (await a('2027-01')).sonraki === 0 && (await a('2027-02')).mesai === 6);
  sifirla();

  // 5) Ay ortasinda giren: hesaplanmaz, toplam saati gorunur
  const giren = await satir(NIS, {bos: araligi(1, 11), izinli:[15,22]});
  K('ay ortasinda giren hesaplanmaz, saati gorunur', giren.tamDegil && giren.mesai === 0 && giren.sonraki === 0 && giren.saat === 170 && giren.eksikGun === 11);
  // Butun ay "izinli" gorunen (calismayan) kisi listeye girmez, eksiye dusmez
  K('butun ay izinli gorunen kisi listelenmez', !(await satir(NIS, {izinli: araligi(1, 30)})));

  // 6) Tamamlanmamis ay: yazili gunler uzerinden, eksi uretmez
  const yarim = async d => d.getDate() > 14 && fmtDate(d) >= '2027-01-01' && fmtDate(d) < '2027-02-01' ? {} : okuyucu({'2027-01': {izinli:[1,8], saat:8}, '2027-02': {izinli:[1,8,15,22]}})(d);
  const y1 = await mesaiHesapla('2027-01', yarim), y2 = await mesaiHesapla('2027-02', yarim);
  K('yarim ay: 12 gun yazili, 17 gun bos, durum devam', y1.bosGun === 17 && y1.durum === 'devam' && y1.satirlar.find(x => x.ad === AD).normal === 102);
  K('yarim ay sonraki aya eksi aktarmaz ve bunu soyler', y2.satirlar.find(x => x.ad === AD).onceki === 0 && y2.acikOnceki === '2027-01');

  // 7) Ucret degisikligi yalniz yeni aylari etkiler
  mesaiAyar.kurallar.push({from: '2027-04', gunluk: 8.5, ucret: 150});
  K('ucret degisince eski ay ayni', (await satir('2027-03', {izinli:[1,8,15,22]})).tutar === 4050 && (await satir(NIS, {izinli:[1,8,15,22]})).tutar === 5850);
  mesaiAyar = mesaiVarsayilan();
  const ucretsiz = await mesaiHesapla(NIS, okuyucu({[NIS]: {izinli:[1,8,15,22]}}));
  K('ucret girilmemisse saat cikar, tutar cikmaz, uyari yazar', ucretsiz.satirlar.find(x => x.ad === AD).mesai === 39 && ucretsiz.toplamTutar === null && /ücreti girilmemiş/.test(mesaiDurumMetni(ucretsiz)));
  sifirla();

  // 8) Odendi: rakamlar sabitlenir (bugun = 5 Subat 2027 gibi davran)
  const Gercek = Date, simdi = new Gercek(2027, 1, 5, 12).getTime();
  global.Date = class extends Gercek { constructor(...p){ if(p.length) super(...p); else super(simdi); } static now(){ return simdi; } };
  const oc = {'2027-01': {izinli:[1,8,15,22], saat:8}, '2027-02': {izinli:[1,8,15,22]}};
  const r1 = await mesaiHesapla('2027-01', okuyucu(oc));
  K('ay bitti ve dolu: durum kapandi, odeme gunu 5 Subat 2027', r1.durum === 'kapandi' && /5 Şubat 2027/.test(mesaiDurumMetni(r1)));
  K('ayin basinda odenmemis gecen ay acilir', mesaiAcilisAyi() === '2027-01');
  await mesaiOdendiYap(r1);
  K('odendikten sonra icinde bulunulan ay acilir', mesaiAcilisAyi() === '2027-02');
  oc['2027-01'].saat = 10;                                  // odendikten sonra cizelge degisti
  const r2 = await mesaiHesapla('2027-01', okuyucu(oc)), r3 = await mesaiHesapla('2027-02', okuyucu(oc));
  K('odenen ay degismez ve degisiklik haber verilir', r2.durum === 'odendi' && r2.satirlar.find(x => x.ad === AD).sonraki === -13.5 && r2.sonraDegisti);
  K('sonraki ay odenmis rakamdan devralir (36 - 13,5 = 22,5)', r3.satirlar.find(x => x.ad === AD).mesai === 22.5);

  // 9) 2026 arsivi: eski sayac 31 Aralik'ta biter
  const eskiPzt = new Date(2026, 11, 28), wd = {days: {}};
  for(let i = 0; i < 7; i++) wd.days[fmtDate(addDays(eskiPzt, i))] = {assignments: {[AD]: vardiya(11)}};
  const eskiRoster = ROSTER; ROSTER = ROSTER.concat(PEOPLE.find(p => p.name === AD));
  K('28 Aralik haftasi: yalniz 28-31 Aralik eski sayaca yazilir (4 x +1)', autoDiffForStoredWeek(wd, eskiPzt)[AD] === 4);
  K('2027 haftasi eski sayaca hic yazilmaz', (() => { const p = new Date(2027, 0, 4), w = {days: {}};
    for(let i = 0; i < 7; i++) w.days[fmtDate(addDays(p, i))] = {assignments: {[AD]: vardiya(11)}}; return autoDiffForStoredWeek(w, p)[AD] === 0; })());
  // 2027 duzeni icin kisinin saati degisince 2026 bakiyesi ayni kalir (gercek kisi penceresiyle)
  const kk = PEOPLE.find(p => p.name === AD); kk.eskiSaat = 10; kk.hours = 9;
  K('kisi saati 10 -> 9 olunca 2026 bakiyesi degismez', autoDiffForStoredWeek(wd, eskiPzt)[AD] === 4);
  delete kk.eskiSaat; kk.hours = 10;
  ROSTER = eskiRoster;
  global.Date = Gercek;

  // 10) Hafta -> ay
  K('28 Aralik haftasi 2026, 4 Ocak haftasi 2027 gorunumunde', !mesaiDonemiMi(new Date(2026, 11, 28)) && mesaiDonemiMi(new Date(2027, 0, 4)));

  // 11) Ayar dogrulama + kisi islemleri
  K('bozuk ya da eksik kayit eldeki ayari ezmez', mesaiDogrula(undefined) === null && mesaiDogrula({kurallar: []}) === null);
  K('kural ayi cakisirsa eklenmez', await (async () => { sifirla(); mesaiAyar.kurallar.push({from: '2027-04', gunluk: 8.5, ucret: 150}); await mesaiKuralDegistir(1, {from: '2027-01', gunluk: 8.5, ucret: 1}); return mesaiAyar.kurallar[1].from === '2027-04'; })());
  mesaiAyar.duzeltmeler = [{id: 'a', ay: NIS, name: AD, saat: 1}];
  mesaiAyar.odenen = {'2027-01': {satirlar: [{ad: AD, mesai: 5, sonraki: 0}]}};
  mesaiAdDegistir(AD, 'Yeni Ad');
  K('ad degisince duzeltme ve odenen ay tasinir', mesaiAyar.duzeltmeler[0].name === 'Yeni Ad' && mesaiAyar.odenen['2027-01'].satirlar[0].ad === 'Yeni Ad');
  mesaiKisiSil('Yeni Ad');
  K('tamamen silinen kisinin mesai kayitlari da silinir', !mesaiAyar.duzeltmeler.length && !mesaiAyar.odenen['2027-01'].satirlar.length);

  // 12) Raporlu: jenerator dokunmaz, sabit izin gibi korunur
  sifirla();
  currentMonday = new Date(2026, 7, 17); await loadWeek(); haftayaGoreKadroyuTazele(); ensureWeekPeople();
  const kisi = ROSTER.find(p => !isOnCall(p) && isFullTime(p) && p.hours && p.offDays == null);
  const gunler = [...Array(7)].map((_, i) => fmtDate(addDays(currentMonday, i)));
  gunler.forEach(k => { weekData.days[k].assignments[kisi.name] = blankAssignment(); });
  weekData.days[gunler[1]].assignments[kisi.name] = izin('RAPOR');
  weekData.days[gunler[2]].assignments[kisi.name] = izin('YILLIK');
  generateWeek();
  const tur = i => weekData.days[gunler[i]].assignments[kisi.name].leave;
  K('otomatik olustur raporu ve yillik izni kendi turunde korur', tur(1) === 'RAPOR' && tur(2) === 'YILLIK');
  K('rapor izin sayilir, elle girilen sinifinda', isOffLeave(izin('RAPOR')) && isManualLeave(izin('RAPOR')) && !isWorking(izin('RAPOR')));
  K('cizelgede 🩺 Raporlu yazar', /🩺 Raporlu/.test(cellContent(izin('RAPOR'))));

  // 12b) Pazar telafisi 1 Ocak 2027'de biter; haftanin Pazar'ina bakilir
  const telafiSay = async pzt => {
    currentMonday = pzt; await loadWeek(); haftayaGoreKadroyuTazele(); ensureWeekPeople();
    const gunl = Object.values(weekData.days);
    gunl.forEach(d => Object.keys(d.assignments).forEach(n => { d.assignments[n] = blankAssignment(); }));
    generateWeek();
    return gunl.reduce((t, d) => t + Object.values(d.assignments).filter(x => x.sundayComp).length, 0);
  };
  const t21 = await telafiSay(new Date(2026, 11, 21)), t28 = await telafiSay(new Date(2026, 11, 28)), t04 = await telafiSay(new Date(2027, 0, 4));
  K(`Pazar telafisi: 21 Aralik haftasi var (${t21}), 28 Aralik (Pazar'i 3 Ocak) ve 4 Ocak haftasi yok (${t28}, ${t04})`, t21 > 0 && t28 === 0 && t04 === 0);
  // 9 saatci 28 Aralik haftasinda 6 x 9 calisirsa "1 saat fazla" uyarisi cikmaz
  currentMonday = new Date(2026, 11, 28); await loadWeek(); haftayaGoreKadroyuTazele(); ensureWeekPeople();
  const dokuz = ROSTER.find(p => p.hours === 9 && !isOnCall(p));
  Object.keys(weekData.days).sort().forEach((k, i) => { weekData.days[k].assignments[dokuz.name] = i === 1 ? izin('IZINLI') : {leave: 'NONE', start: '11:00', end: '20:00', zone: null}; });
  K('28 Aralik haftasi 9 saatci 54 saat: uyari yok', !haftalikSaatFarklari().some(x => x.p.name === dokuz.name));

  // 13) Kaynak + Excel
  const html = fs.readFileSync(process.env.APPDIR + '/index.html', 'utf8');
  const kod = fs.readFileSync(process.env.APPDIR + '/js/mesai.js', 'utf8');
  K('hucre penceresinde Raporlu secenegi, PNG\'de etiketi var', /<option value="RAPOR">/.test(html) && /'🩺 Raporlu'/.test(fs.readFileSync(process.env.APPDIR + '/js/export-png.js', 'utf8')));
  K('ayarlar kaydina ve yedege mesai giriyor', (html.match(/mesai: mesaiAyar/g) || []).length === 2 && /mesaiDogrula\(s\.mesai\)/.test(html));
  K('gercek ucret kodda yazmiyor', /ucret: null/.test(kod) && !/ucret: *[1-9]/.test(kod));
  const csv = mesaiCsv(await mesaiHesapla(NIS, okuyucu({[NIS]: {izinli:[1,8,15,22,29]}})));
  K('Excel: virgullu ondalik, mesai ve tutar', csv.includes(`${AD};25;250;5;0;0;0;212,5;0;37,5;0;37,5;100;3750;0;`));

  console.log('=== FAZLA MESAI TESTI ===');
  gec.forEach(x => console.log('  [GECTI] ' + x));
  kal.forEach(x => console.log('  [KALDI] ' + x));
  console.log('\n  Sonuc: ' + gec.length + ' gecti, ' + kal.length + ' kaldi');
})();
