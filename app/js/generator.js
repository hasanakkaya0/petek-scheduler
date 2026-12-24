/* =====================================================================
   OTOMATIK HAFTALIK LISTE OLUSTURUCU
   "Haftayi otomatik olustur" butonunun arkasindaki tum mantik.

   Kurallari (saat kotasi, kim nereye bakabilir, asgari kapsama, izin
   gunleri, dukkan saatleri) kullanarak bos haftayi doldurur.
   Kapatamadigi bosluklari gizlemez: rapor eder, insan duzeltir.

   Icindekiler:
     computeOffDays   - kime hangi gun izin verilecek
     makeShift/shiftAt- vardiya saatlerini uretir
     generateWeek     - ana motor: haftayi bastan kurar
     renderGenReport  - sonucu ekranda raporlar

   NOT: Bu dosya index.html ana kodundan ONCE yuklenir.
        Yuklendiginde sadece sabitleri tanimlar ve butona tiklama
        baglantisi kurar; hesaplama ancak butona basilinca calisir.
===================================================================== */
/* ---------------------------------------------------------------------
   Faz 5: Otomatik haftalık liste oluşturucu
   Kuralları (saat kotası, kim nereye bakabilir, asgari kapsama, izin,
   dükkân saatleri) kullanarak boş haftayı doldurur. Kapatamadığı
   boşlukları gizlemez, rapor eder, insan düzeltir.
--------------------------------------------------------------------- */
// isFullTime -> js/utils.js dosyasına taşındı
// Otomatik atama ASLA fazla mesai yazmaz, kimsenin vardiyası günlük saat
// kotasını aşmaz. (Fazla mesai gerçekte olabiliyor, ama onu sistem değil
// insan yazar; elle girilen saatler olduğu gibi korunur.)
const MAX1_OVERTIME_MIN = 0;
// İhtiyaç halinde çağrılan personel (varsa) en az bu kadarlık bir boşluk için
// çağrılır, çok kısa boşluklar için insan işe çağrılmaz.
const MIN_CALL_IN_MIN = 120;
// Haftadan haftaya adalet: izin günleri ve kapanış vardiyaları her hafta kaysın
function weekIndex(){
  const anchor = new Date(2026, 0, 5);   // bir Pazartesi
  return Math.round((currentMonday - anchor) / (7 * 86400000));
}

// Her çalışana haftada 1 izin günü (part-time'a 2). İki hedef:
//  - aynı bölümdekiler aynı gün izinli olmasın
//  - izinler haftaya dengeli yayılsın (bir gün 6 kişi birden izinli kalmasın)
// fixedWork: {ad: Set(günIndeksi)}: kullanıcının o güne ELLE "çalışsın" yazıp
// sabitlediği günler. Bu günlere izin YAZILAMAZ: yazılsa bile aşağıda sabit
// vardiya izni ezer ve kişi izinsiz kalırdı (7 gün çalışırdı).
// DÖNÜŞÜMLÜ İZİN: kişi iki gün arasında haftadan haftaya dönüşüyor.
//   prefOff 'weekend-alt' : eski ayar, Cumartesi/Pazar (çift hafta Cmt)
//   prefOff 'alt'         : iki gün seçilebilir (altDays [a,b]); altPhase hangi
//                           günün hangi haftaya düşeceğini belirler (formda
//                           "bu hafta hangisi" sorusuyla ayarlanır).
// Döner: {target: bu haftanın izin günü, other: öteki gün} ya da null.
// SIRA GERÇEK GEÇMİŞTEN: dönüşümlü kişinin son izni hangi gündeyse sıradaki öteki gündür.
// Yalnız takvimden (tek/çift hafta) saymak, patron bir hafta sırayı kaydırınca ters düşüyordu:
// 28 Aralık'ta cuma izinli olan kişiye 4 Ocak'ta yine cuma çıkıyordu.
// {ad: [{hafta: weekIndex, gun}]}, en yeni önce. donusumGecmisiniYukle doldurur.
let donusumGecmisi = {};
// ALIŞILMIŞ İZİN GÜNÜ: ayardan izin günü verilmemiş kişi hep aşağı yukarı aynı gün izinli olsun, hafta
// numarasına göre gezmesin. Gösterilen haftadan ÖNCEKİ kayıtlardan her seferinde yeniden çıkarılır:
// {ad: [7 gün, 0..1]}. Yalnız birbirine yakın günler arasında seçtirir: zorunlu izin, kapsama, aynı
// bölümden iki kişinin aynı gün olmaması ve tercih edilen gün puanları bundan çok büyüktür.
let izinAliskanligi = {};
const IZIN_ALISKANLIK_PUANI = 6;
// Eski bir hafta bugünkü düzene ne kadar benziyor (0..1)? Dükkân saati farklıysa (yaz, yoğun sezon) 0,
// kadro değiştikçe azalır (yarısı değişmişse 0), her iki haftada bir yarıya iner. Yani alışkanlık
// sezon ya da kadro değişince kendiliğinden silinir, o zaman izinler yalnız dengeye göre dağıtılır.
function haftaBenzerligi(gunler, pzt, kacHafta){
  const kadro = new Set(ROSTER.filter(p => !isOnCall(p)).map(p => p.name)), calisan = new Set();
  for(let i = 0; i < 7; i++){
    const eski = dowDefaultHours(addDays(pzt, i)), simdi = dowDefaultHours(addDays(currentMonday, i));
    if(eski.open !== simdi.open || eski.close !== simdi.close) return 0;
    const A = (gunler[fmtDate(addDays(pzt, i))] || {}).assignments || {};
    Object.keys(A).forEach(ad => { if(isWorking(A[ad])) calisan.add(ad); });
  }
  const ortak = [...kadro].filter(ad => calisan.has(ad)).length, hepsi = new Set([...kadro, ...calisan]).size || 1;
  return Math.max(0, 2 * ortak / hepsi - 1) * Math.pow(0.5, (kacHafta - 1) / 2);
}
async function donusumGecmisiniYukle(){
  const yeni = {}, buHafta = weekIndex(), gun = {}, izin = {};
  const kisiler = ROSTER.filter(p => p.prefOff === 'alt' || p.prefOff === 'weekend-alt');
  for(let n = 1; n <= 8; n++){
    const pzt = addDays(currentMonday, -7 * n);
    let gunler = null;
    try{ const r = await store.get('week:' + fmtDate(pzt)); gunler = r && r.value && JSON.parse(r.value).days; }catch(e){ /* hafta yok */ }
    if(!gunler) continue;
    // Program kendi çıktısından öğrenmesin: 📌 olmayan hücre, o haftanın elle girilen payı kadar sayılır
    const hucre = [];
    for(let i = 0; i < 7; i++) ROSTER.forEach(p => {
      const g = gunler[fmtDate(addDays(pzt, i))], a = g && g.assignments && g.assignments[p.name];
      if(isWorking(a) || (a && a.leave === 'IZINLI')) hucre.push({ad: p.name, i, a});
    });
    const elle = hucre.filter(h => h.a.manual).length / (hucre.length || 1), benzer = haftaBenzerligi(gunler, pzt, n);
    hucre.forEach(({ad, i, a}) => {
      const w = benzer * (a.manual ? 1 : elle);
      if(!gun[ad]){ gun[ad] = [0,0,0,0,0,0,0]; izin[ad] = [0,0,0,0,0,0,0]; }
      gun[ad][i] += w;
      if(a.leave === 'IZINLI') izin[ad][i] += w;
    });
    kisiler.forEach(p => {
      const ikili = p.prefOff === 'alt' ? (p.altDays || []) : [5, 6];
      const izinli = ikili.filter(i => {
        const g = gunler[fmtDate(addDays(pzt, i))], a = g && g.assignments && g.assignments[p.name];
        return a && a.leave === 'IZINLI';
      });
      if(izinli.length === 1) (yeni[p.name] || (yeni[p.name] = [])).push({hafta: buHafta - n, gun: izinli[0]});
    });
  }
  donusumGecmisi = yeni;
  izinAliskanligi = {};
  Object.keys(gun).forEach(ad => { izinAliskanligi[ad] = izin[ad].map((x, i) => x / (gun[ad][i] + 1)); });   // + 1: az kayıt zayıf kalsın
}
// Geçmişe göre bu haftanın günü; kayıt yoksa null (o zaman ayardaki sıra geçerli).
function gecmistenDonusum(p, ikili){
  const wk = weekIndex();
  const son = (donusumGecmisi[p.name] || []).find(x => x.hafta < wk && ikili.includes(x.gun)
    && (p.altBasla == null || x.hafta >= p.altBasla));   // ayardan elle seçilen haftadan öncesi sayılmaz
  if(!son) return null;
  const i = (ikili.indexOf(son.gun) + (wk - son.hafta)) % 2;
  return {target: ikili[i], other: ikili[1 - i]};
}
function donusumluIzin(p){
  const wk = weekIndex();
  if(p.prefOff === 'weekend-alt'){
    const g = gecmistenDonusum(p, [5, 6]);
    if(g) return g;
    const target = (wk % 2 === 0) ? 5 : 6;
    return {target, other: target === 5 ? 6 : 5};
  }
  if(p.prefOff === 'alt' && Array.isArray(p.altDays) && p.altDays.length === 2
     && p.altDays[0] !== p.altDays[1]){
    const g = gecmistenDonusum(p, p.altDays);
    if(g) return g;
    const i = (((wk + (p.altPhase || 0)) % 2) + 2) % 2;
    return {target: p.altDays[i], other: p.altDays[1 - i]};
  }
  return null;
}
// Bu hafta kesin izinli olması gereken gün (Zorunlu işaretliyse), yoksa null.
function zorunluIzinGunu(p){
  if(!p.prefOffStrict) return null;
  const alt = donusumluIzin(p);
  if(alt) return alt.target;
  return (p.prefOffDay != null) ? p.prefOffDay : null;
}
// Formdaki "görüntülenen haftada hangisi" seçiminden altPhase'i hesaplar
// (secilenIdx: altDays içinde bu haftaki günün sırası, 0 ya da 1).
function donusumFazi(secilenIdx){
  return (((secilenIdx - weekIndex()) % 2) + 2) % 2;
}

function computeOffDays(annual, noOffReport, manualOff, fixedWork, strictReport, debt){
  annual = annual || {};
  manualOff = manualOff || {};
  fixedWork = fixedWork || {};
  const off = {};
  const groupOf = {};
  ROSTER.forEach(p => { groupOf[p.name] = p.primary[0]; });
  const perDayCount = [0,0,0,0,0,0,0];
  const groupDays = {};   // bölüm -> o bölümde kullanılmış izin günleri
  const offByDay = [[],[],[],[],[],[],[]];   // gün -> o gün izinli kişiler
  const onAnnual = (p, d) => annual[p.name] && annual[p.name].has(d);
  const hasManualOff = p => manualOff[p.name] && manualOff[p.name].size > 0;
  // O gün elle "çalışsın" denmiş mi? (izin günü olarak seçilemez)
  const onFixedWork = (p, d) => fixedWork[p.name] && fixedWork[p.name].has(d);

  // Elle girilmiş izinleri önceden yerleştir, böylece aynı bölümden başka
  // birine izin verilirken bu günler "dolu" sayılır ve denge doğru hesaplanır.
  ROSTER.forEach(p => {
    if(manualOff[p.name]) manualOff[p.name].forEach(d => {
      perDayCount[d]++; offByDay[d].push(p);
      const g = p.primary[0];
      (groupDays[g] || (groupDays[g] = new Set())).add(d);
    });
  });

  // O gün izin verilirse hangi bölümler tam zamanlı bakacak 2 kişinin altına
  // düşer? (12 saatlik günü tek kişi kapatamadığı için 2 kritik eşik)
  const weakZones = (day, extra) => {
    // Sadece KİŞİNİN KENDİ etkisini ölç: bu kişi o gün izin alırsa, baktığı
    // KRİTİK blok (kafe) 2 yetkinin altına düşüyor mu? Günün mutlak inceliğini
    // ölçmüyoruz, yoksa doğal olarak ince olan Pazar hep cezalanır ve izinler
    // Pazar'a hiç düşmezdi. Kafe-dışı kişiler (Kişi H, Kişi I...) için bu 0'dır,
    // yani onların izin günü tamamen dengeye/rastgeleye kalır.
    if(!extra) return 0;
    const oh = operatingHours(addDays(currentMonday, day));
    const need = (toMin(oh.close) - toMin(oh.open)) > 600 ? 2 : 1;   // uzun gün 2, kısa gün (Pazar) 1
    const offNames = new Set(offByDay[day].map(x => x.name || x));
    const avail = q => !isOnCall(q) && !offNames.has(q.name) && !onAnnual(q, day);
    let weak = 0;
    rules.forEach(rule => {
      if(!rule.enabled || !rule.critical || !capableFor(rule, extra)) return;
      const after = ROSTER.filter(q => avail(q) && capableFor(rule, q)).length - 1;  // extra çıkınca
      if(after < need) weak += 6;   // kritik blokta tampon koru (kısa günde 1 yeter)
    });
    return weak;
  };

  // SERT KISIT: bir gün izin verilince kritik bir bölümde (ör. kafe bloğu)
  // tam zamanlı hiç yetkin kişi kalmıyorsa o gün izin verilemez. Part-time
  // tek başına günü kapatamaz, o yüzden "en az 1 tam zamanlı" şartı aranır.
  const breaksCritical = (p, d) => {
    const offNames = new Set(offByDay[d].concat([p]).map(x => x.name || x));
    const oh = operatingHours(addDays(currentMonday, d));
    const spanD = toMin(oh.close) - toMin(oh.open);
    // Bir bölge, günün süresi o bölgeye bakan tam zamanlıların EN UZUN vardiyasını
    // (azami saatini) aşıyorsa tek kişiyle kapanamaz → 2 kişi gerekir. Kafe kişileri
    // 9 saatçi (9s günü tek kapatır ama 10-12s'yi kapatamaz); Kasa 10 saatçi.
    const needsTwo = rule => {
      const qs = ROSTER.filter(q => isFullTime(q) && capableFor(rule, q)).map(q => (q.hours || 10) * 60);
      const maxQ = qs.length ? Math.max(...qs) : 600;
      return spanD > maxQ;
    };
    return rules.some(rule => {
      if(!rule.enabled || !capableFor(rule, p)) return false;   // bu kişinin bakamadığı bölümü etkilemez
      const capWorking = ROSTER.filter(q => !isOnCall(q)
        && !offNames.has(q.name) && !onAnnual(q, d) && capableFor(rule, q));
      if(rule.critical){
        // Kritik blok (kafe): part-time TEK BAŞINA kapatamaz → her gün en az 1
        // TAM ZAMANLI; ayrıca gün tek kişinin kapatabileceğinden uzunsa 2 yetkin.
        if(capWorking.filter(isFullTime).length < 1) return true;
        if(needsTwo(rule) && capWorking.length < 2) return true;
        return false;
      }
      if(rule.zones.includes('KASA')){
        // Kasa asla boş kalmasın + mola idaresi: uzun günde 2 kasiyer çalışsın.
        return capWorking.filter(isFullTime).length < (needsTwo(rule) ? 2 : 1);
      }
      // diğer zorunlu bölgeler: en az 1 yetkin (yedek dahil) kalsın
      return capWorking.length === 0;
    });
  };

  const pickDay = (p, exclude) => {
    const g = groupOf[p.name];
    const used = groupDays[g] || (groupDays[g] = new Set());
    const wk = weekIndex();
    let best = null, bestScore = Infinity;
    let fb = null, fbScore = Infinity;                     // hiçbir gün uygun değilse yedek
    for(let n=0; n<7; n++){
      // Taramaya her hafta farklı günden başla, eşit puanlı günlerde izinler
      // haftadan haftaya kaysın, hep aynı kişi Pazar çalışmasın.
      const d = (n + wk) % 7;
      if(onAnnual(p, d)) continue;                        // zaten yıllık izinde
      if(onFixedWork(p, d)) continue;                     // o güne elle "çalışsın" denmiş
      if(exclude != null && d === exclude) continue;
      if(exclude != null && ((d===5&&exclude===6)||(d===6&&exclude===5))) continue; // jeneratör hafta sonu çift izin vermez
      const critBreak = breaksCritical(p, d);             // bu gün kritik bölümü boşaltır mı
      // Dönüşümlü hafta sonu izni: bir hafta Cumartesi, sonraki hafta Pazar.
      // Çift hafta (weekIndex % 2 == 0) Cumartesi, tek hafta Pazar hedeflenir;
      // hedef gün uygun değilse (yıllık izin/kritik boşluk) öteki hafta sonu günü.
      let altBias = 0;
      const alt = donusumluIzin(p);
      if(alt){
        if(d === alt.target) altBias = -1000;
        else if(d === alt.other) altBias = -30;
      }
      const kasaCap = q => q.primary.includes('KASA') || (q.backup || []).includes('KASA');
      // Kasa'da hep 2 kişi kalsın: Kasa'ya bakabilen (Kişi D/Kişi F/Kişi G)
      // 3'lüsünden aynı gün 2'si izinli olmasın, kasa mola idaresi + asla boş
      // kalmasın diye (soft, gerekirse aşılabilir).
      let kasaBias = 0;
      if(kasaCap(p) && offByDay[d].filter(kasaCap).length >= 1) kasaBias = 60;
      // Kişiye özel tercih edilen izin günü (ör. Kişi A Cuma, Kişi B Pazar)
      const prefDayBias = (p.prefOffDay != null && d === p.prefOffDay) ? -50 : 0;
      // Geçen hafta Pazar izinliyse bu hafta izni Çarşamba SONRASINA (Per/Cum)
      // yönlendir, dinlenme aralığı daha optimal olsun (soft).
      let restBias = 0;
      if(prevSundayOff.has(p.name)){ if(d === 3 || d === 4) restBias = -25; else if(d < 3) restBias = 12; }
      const alisilmis = izinAliskanligi[p.name] ? -IZIN_ALISKANLIK_PUANI * izinAliskanligi[p.name][d] : 0;
      const score = perDayCount[d] + alisilmis
        + (used.has(d) ? 100 : 0)          // aynı bölümden iki kişi aynı gün: ağır ceza
        + weakZones(d, p) * 8              // KİŞİNİN kritik bloğa etkisi (kafe-dışına 0)
        + kasaBias + prefDayBias + restBias
        + (p.prefOff === 'weekend' && (d === 5 || d === 6) ? -40 : 0)  // hafta sonu izin tercihi
        + altBias;
      if(critBreak){
        // Kritik/asgari bölümü boşaltır, normalde izin verilmez. Ama kişinin
        // HİÇ uygun günü yoksa (ör. tek tam zamanlı kafe kişisi, diğeri tüm hafta
        // yıllık izinde) kişi 7 gün çalışmasın diye en az zararlı gün yedek tutulur;
        // oluşan açık raporda uyarılır.
        if(score < fbScore){ fbScore = score; fb = d; }
        continue;
      }
      if(score < bestScore){ bestScore = score; best = d; }
    }
    if(best == null) best = fb;                           // uygun gün yoksa yedeğe düş
    if(best == null) return null;
    used.add(best); perDayCount[best]++; offByDay[best].push(p);
    return best;
  };

  // Güçlü tercihli kişileri ÖNCE ata (dönüşümlü hafta sonu / belirli gün / hafta
  // sonu tercihi), böcece onlar günlerini kaparlar, diğerleri (Kasa dengesi vb.)
  // buna göre uyum sağlar ve çakışma azalır.
  const prefRank = p => (zorunluIzinGunu(p) != null ? -1
    : (donusumluIzin(p) ? 0 : (p.prefOffDay != null ? 1 : (p.prefOff === 'weekend' ? 2 : 3))));
  const offOrder = ROSTER.slice().sort((a, b) => prefRank(a) - prefRank(b));
  offOrder.forEach(p => {
    if(isOnCall(p)) return;                          // ihtiyaç dahilinde, hiç atanmaz
    // HAFTALIK İZİN SABİTTİR (Hasan'ın kararı, 24 Aralık 2026): rapor mecburidir, yıllık izin patronla
    // anlaşılmıştır, ikisi de haftalık iznin yerine geçmez, üstüne eklenir. Borç izni ise o haftanın
    // izni sayılır (eski karar).
    // Yalnız bütün haftası dolu olana (7 gün izinli) ayrıca izin yazılmaz.
    const izinliGun = annual[p.name] ? annual[p.name].size : 0;
    if(izinliGun >= 7 || (debt && debt[p.name])){ off[p.name] = []; return; }
    // Elle izin girilmişse (ör. Kişi D'e Pazar) o kişinin haftalık izni odur,
    // jeneratör ÜSTÜNE bir izin daha vermez, yoksa kişi iki gün izinli kalır.
    if(hasManualOff(p)){ off[p.name] = []; return; }
    // Haftalık izin günü sayısı kişiye göre ayarlanabilir. Ayarlı değilse
    // varsayılan: tam zamanlı 1 gün, part-time 2 gün.
    const wantOff = (p.offDays != null) ? p.offDays : (isFullTime(p) ? 1 : 2);
    if(wantOff <= 0){ off[p.name] = []; return; }   // 0 => 6-7 gün çalışır (izin yok)
    // ZORUNLU İZİN GÜNÜ (patron isteği, Aralık 2026): o gün puanlamaya girmeden
    // doğrudan izin yazılır. Kafe/kasa açığı doğarsa izin YİNE verilir, raporda
    // uyarı çıkar, açığı insan elle kapatır. Tek istisna: o güne elle
    // "çalışsın" (📌) yazılmışsa elle yazılan kazanır.
    const zt = zorunluIzinGunu(p);
    let d1 = null;
    if(zt != null && onFixedWork(p, zt)){
      if(strictReport) strictReport.push({name: p.name, day: zt, sebep: 'sabit'});
    } else if(zt != null && onAnnual(p, zt)){
      if(strictReport) strictReport.push({name: p.name, day: zt, sebep: 'izinli'});   // o gün raporlu/yıllık izinli: haftalık izin başka güne
    } else if(zt != null){
      if(breaksCritical(p, zt) && strictReport) strictReport.push({name: p.name, day: zt, sebep: 'kapsama'});
      groupDays[groupOf[p.name]] = groupDays[groupOf[p.name]] || new Set();
      groupDays[groupOf[p.name]].add(zt); perDayCount[zt]++; offByDay[zt].push(p);
      d1 = zt;
    }
    if(d1 == null) d1 = pickDay(p, null);
    if(d1 == null){
      off[p.name] = [];
      if(noOffReport) noOffReport.push(p.name);
      return;
    }
    const days = [d1];
    let last = d1;
    for(let k = 1; k < wantOff; k++){
      const dn = pickDay(p, last);
      if(dn == null) break;
      days.push(dn); last = dn;
    }
    off[p.name] = days;
  });
  return off;
}

// "Haftada N gün erken çıkabilir" tanımlı kişiler için hangi günler erken
// çıkacağını seçer (çalıştığı günlere yayarak).
// Bir kişiye, günün açılış/kapanışına göre kotası kadar vardiya üret
function makeShift(p, dObj, mode){
  const {open, close} = operatingHours(dObj);
  const oM = toMin(open), cM = toMin(close);
  const span = cM - oM;
  const dur = Math.min(p.hours ? p.hours*60 : span, span);
  if(mode === 'close') return {start: hhmm(cM - dur), end: hhmm(cM)};
  // "Hafta içi erken gelir" (ör. 08:30): açılış vardiyası o saatte başlar, süre aynı
  // kalır (çıkış da o kadar erken olur). Hafta sonu ve açılıştan geç saat yazılmışsa etkisiz.
  const eM = erkenGelisDakika(p, dObj);
  if(eM != null && eM < oM) return {start: hhmm(eM), end: hhmm(eM + dur)};
  return {start: hhmm(oM), end: hhmm(oM + dur)};
}

// Kişinin o gün erken geliş saati (dakika) ya da null. Yalnız Pazartesi-Cuma.
function erkenGelisDakika(p, dObj){
  if(!p || !p.erkenGelis) return null;
  const g = dObj.getDay();
  if(g === 0 || g === 6) return null;
  return toMin(p.erkenGelis);
}

// ORTA VARDİYA: istenen saatte başlayan (ne açılışa ne kapanışa yaslı)
// vardiya. Elle yapılan listelerdeki 10:00-21:00, 12:00-21:00 gibi kalıplar.
function shiftAt(p, dObj, startMin){
  const {open, close} = operatingHours(dObj);
  const oM = toMin(open), cM = toMin(close);
  const dur = Math.min(p.hours ? p.hours*60 : (cM - oM), cM - oM);
  let s = Math.max(oM, Math.min(startMin, cM - dur));
  return {start: hhmm(s), end: hhmm(s + dur)};
}

// KADRO DEĞİŞİNCE ESKİYEN AYARLAR: kişi girip çıkınca kimse fark etmeden boşa düşen ayarları söyler.
// Kadro, kurallar ve kişi ayarlarından hesaplanır; yapılacak bir şey yoksa boş döner.
function kadroNotlari(){
  const notlar = [], kadro = ROSTER.filter(p => !isOnCall(p));
  const adlar = l => l.map(p => p.name).join(', '), etiket = z => ZONE_MAP[z] ? ZONE_MAP[z].label : z;
  rules.filter(r => r.enabled && r.min > 0).forEach(r => {
    const asil = kadro.filter(p => r.zones.some(z => p.primary.includes(z)));
    const yedek = kadro.filter(p => !asil.includes(p) && p.yedekMax !== 0 && capableFor(r, p));
    const hepsi = asil.concat(yedek);
    if(!hepsi.length) notlar.push(`${r.label}: kadroda buraya bakabilen kimse yok. Birinin görevlerine ekle ya da kuralı kapat.`);
    else if(hepsi.length <= r.min) notlar.push(`${r.label}: buraya yalnız ${adlar(hepsi)} bakabiliyor. İzinli olduğu gün ve vardiyası dışında boş kalır, birine yedek görev olarak ekle${r.fullBlock ? ' (bölümlerin hepsini)' : ''}.`);
    else if(!asil.length) notlar.push(`${r.label}: asıl görevi burası olan kimse kalmadı, yalnız yedekler bakıyor (${adlar(yedek)}). Birinin ana görevi yap ya da yerine geleni ekle.`);
  });
  const gunluk = mesaiDonemiMi(currentMonday) ? mesaiKurali(mesaiHaftaAyi(currentMonday)).gunluk : null;
  kadro.forEach(p => {
    if(!p.primary.length) notlar.push(`${p.name}: ana görevi seçilmemiş, ${(p.backup || []).length ? `yedek görevi (${etiket(p.backup[0])}) ana işi sayılıyor` : 'hiçbir bölümde sayılmıyor'}. Kişi ayarından ana görevini seç.`);
    if(!/part/i.test(p.type || '') && !isFullTime(p)) notlar.push(`${p.name}: türü tam zamanlı ama günlük saati ${p.hours ? mSaat(p.hours) : 'boş'}, program onu part-time gibi dağıtıyor. Kişi ayarından günlük saatini düzelt.`);
  });
  const farkli = kadro.filter(p => gunluk && isFullTime(p) && p.hours !== gunluk);
  if(farkli.length) notlar.push(`Günlük saati fazla mesai kuralındaki ${mSaat(gunluk)} saatten farklı: ${farkli.map(p => `${p.name} (${mSaat(p.hours)})`).join(', ')}. Eski saatte kaldıysa kişi ayarından düzelt.`);
  const grup = {};
  kadro.forEach(p => { if(p.closeGroup) (grup[p.closeGroup] || (grup[p.closeGroup] = [])).push(p); });
  Object.keys(grup).filter(g => grup[g].length < 2).forEach(g =>
    notlar.push(`${adlar(grup[g])}: "${g}" kapanış grubunda tek kaldı, bu ayar artık işe yaramıyor. Kişi ayarından sil ya da yeni eşine de aynı grubu yaz.`));
  return notlar;
}

function generateWeek(){
  // Elle girilmiş SABİT vardiyalar, yıllık izinler ve borç izinleri korunur,
  // otomatik oluşturma bunlara asla dokunmaz (kişinin o gün işi var vb.).
  const annual = {};       // yıllık izin VE rapor (ikisi de aynı davranır, hangisi olduğu rapor'da)
  const rapor = {};        // {ad: Set(gün)}: annual içindeki günlerden raporlu olanlar
  const debt = {};         // BORC, elle girilmiş; jeneratör dokunmaz, saatleri
                            // borca yazılır (bkz. js/ledger.js autoDiffForStoredWeek)
  const manualOff = {};    // elle girilmiş RUTİN izin (İZİNLİ): kişinin bu haftaki izni sayılır
  const fixed = {};        // "isim|gün" -> elle girilmiş atama
  const fixedWork = {};    // {ad: Set(gün)}: elle "çalışsın" denmiş günler (izin verilemez)
  for(let i=0;i<7;i++){
    const k = fmtDate(addDays(currentMonday, i));
    ROSTER.forEach(p => {
      const a = weekData.days[k] && weekData.days[k].assignments[p.name];
      if(!a) return;
      if(a.leave === 'YILLIK' || a.leave === 'RAPOR'){
        (annual[p.name] || (annual[p.name] = new Set())).add(i);
        if(a.leave === 'RAPOR') (rapor[p.name] || (rapor[p.name] = new Set())).add(i);
      }
      else if(a.leave === 'BORC') (debt[p.name] || (debt[p.name] = new Set())).add(i);
      else if(a.leave === 'IZINLI' && a.manual) (manualOff[p.name] || (manualOff[p.name] = new Set())).add(i);
      else if(a.manual && isWorking(a)){   // BOŞ "sabit" kayıt günü kilitlemesin (bkz. bosSabitleriTemizle)
        fixed[p.name + '|' + i] = JSON.parse(JSON.stringify(a));
        // Elle sabitlenmiş ÇALIŞMA günü: izin dağıtıcı bu güne izin yazmasın.
        // (Yazsaydı birkaç satır aşağıda sabit vardiya izni ezer ve kişi
        //  izinsiz kalırdı, 7 gün çalışırdı.)
        if(isWorking(a)) (fixedWork[p.name] || (fixedWork[p.name] = new Set())).add(i);
      }
    });
  }
  const isFixed = (name, i) => Object.prototype.hasOwnProperty.call(fixed, name + '|' + i);
  // computeOffDays'e "zaten izinli" olarak annual + borç birlikte gider,
  // ikisi de haftalık izin dağıtımında aynı şekilde "dolu gün" sayılır, tek
  // fark geri yazılırken hangi leave türünün yazılacağı (aşağıda ayrı ayrı).
  const annualOrDebt = {};
  [annual, debt].forEach(src => Object.keys(src).forEach(name => {
    const s = annualOrDebt[name] || (annualOrDebt[name] = new Set());
    src[name].forEach(d => s.add(d));
  }));
  const noOff = [];
  const zorunluUyari = [];
  const off = computeOffDays(annualOrDebt, noOff, manualOff, fixedWork, zorunluUyari, debt);
  // Rapor bölümlere ayrılıyor: açıklar / sistemin yaptığı düzenlemeler /
  // korunan ve bilgilendirici notlar / son çare çağrılar
  /* -------------------------------------------------------------------
     KAPANIŞ ÜST SINIRI
     İki ayar buraya akar:
       maxClose, "haftada en fazla kaç gün geç çıkabilir" (doğrudan sınır)
       earlyDays, "haftada kaç gün erken çıkar" = O KADAR GÜN KAPANIŞA KALMASIN
                   (15 Ağustos: eskiden vardiyayı kısaltıyordu, yanlıştı,
                    kişi kotasının altında çalışıyordu. Artık saatler tam,
                    sadece o kadar gün kapanışçı yazılmıyor.)
     İkisi de varsa DAHA SIKI olan uygulanır.
  ------------------------------------------------------------------- */
  const kapanisSiniri = {};
  ROSTER.forEach(p => {
    let sinir = (p.maxClose != null) ? p.maxClose : null;
    if(p.earlyDays){
      // Bu hafta kaç gün çalışıyor? (7 − izinli günler)
      let izinliGun = 0;
      for(let i = 0; i < 7; i++){
        if((annual[p.name] && annual[p.name].has(i))
          || (debt[p.name] && debt[p.name].has(i))
          || (manualOff[p.name] && manualOff[p.name].has(i))
          || (off[p.name] || []).includes(i)) izinliGun++;
      }
      const calisilanGun = 7 - izinliGun;
      const erkenSinir = Math.max(0, calisilanGun - p.earlyDays);
      sinir = (sinir == null) ? erkenSinir : Math.min(sinir, erkenSinir);
    }
    if(sinir != null) kapanisSiniri[p.name] = sinir;
  });

  const report = {gaps: [], moves: [], info: [], lastResort: [], warnings: []};
  const annualNames = Object.keys(annual);
  let lastSup = null;   // akşam sorumlusu sırası (aynı kişi üst üste gelmesin)
  // Kapanış sayacı, haftalık kapanış üst sınırını (ör. Kişi B en fazla 2) takip
  // eder ve rapordaki dağılım satırını besler.
  const closeCount = {};
  const manualSups = [];             // elle atanmış ve korunan sorumlu günleri
  if(annualNames.length){
    report.info.push(`Yıllık izinler${Object.keys(rapor).length ? ' ve raporlar' : ''} korundu: ${annualNames.map(n => `${n} (${annual[n].size} gün)`).join(', ')}.`);
  }
  const debtNames = Object.keys(debt);
  if(debtNames.length){
    report.info.push(`Borç izinleri korundu: ${debtNames.map(n => `${n} (${debt[n].size} gün)`).join(', ')}.`);
  }
  if(noOff.length){
    // Sebebi ayır: kişinin tüm günleri elle "çalışsın" diye sabitlenmişse bunu
    // sistem değil kullanıcı yapmıştır, mesaj da onu söylesin.
    const hepsiSabit = noOff.filter(n => fixedWork[n] && fixedWork[n].size + (annualOrDebt[n] ? annualOrDebt[n].size : 0) >= 6);
    const kapsamaYuzunden = noOff.filter(n => !hepsiSabit.includes(n));
    if(hepsiSabit.length){
      report.warnings.push(`${hepsiSabit.join(', ')} bu hafta izin günü alamadı: neredeyse tüm günleri elle "çalışsın" diye sabitlenmiş (📌). İzin verilebilmesi için en az bir günü çizelgeden serbest bırakman gerekiyor.`);
    }
    if(kapsamaYuzunden.length){
      report.warnings.push(`${kapsamaYuzunden.join(', ')} bu hafta izin günü alamadı. İzinli olsaydı kritik bir bölüm (kafe bloğu gibi) tamamen boş kalacaktı. Yıllık izindekiler döndüğünde ya da o bloğa bakabilecek biri daha yetkilendirildiğinde çözülür.`);
    }
  }
  zorunluUyari.forEach(z => {
    if(z.sebep === 'izinli'){
      if(!noOff.includes(z.name)) report.info.push(`${z.name}: zorunlu izin günü ${DAY_NAMES[z.day]} zaten izinli ya da raporlu, haftalık izni başka güne yazıldı.`);
    } else if(z.sebep === 'sabit'){
      report.warnings.push(`${z.name}: zorunlu izin günü ${DAY_NAMES[z.day]}, ama o güne elle "çalışsın" yazılmış (📌). Elle yazılan korundu, izin başka güne verildi.`);
    } else {
      report.warnings.push(`${z.name}: ${DAY_NAMES[z.day]} zorunlu izin günü olduğu için izinli yazıldı, ama o gün kafe/kasa gibi kritik bir bölümde tam zamanlı kimse kalmayabilir, çizelgeden elle kontrol et.`);
    }
  });
  report.warnings.push(...kadroNotlari());
  const fixedKeys = Object.keys(fixed);
  if(fixedKeys.length){
    const list = fixedKeys.map(k => {
      const [n, d] = k.split('|');
      const a = fixed[k];
      return `${n} ${DAY_NAMES[Number(d)]} ${a.leave === 'NONE' ? a.start + '–' + a.end : a.leave}`;
    });
    report.info.push(`Elle girilen sabit vardiyalar korundu: ${list.join(', ')}.`);
  }

  // KAPANIŞ GRUPLARI: aynı gruptaki kişiler (ör. Kişi D + Kişi E) haftada TEK
  // bir hafta içi günü BİRLİKTE kapanış yapsın, başka gün kapanış yapmasın.
  // Ortak günü şimdi seçiyoruz: ikisinin de izinli/sabit olmadığı bir hafta içi.
  const closeGroups = {};
  ROSTER.forEach(p => { if(p.closeGroup){ (closeGroups[p.closeGroup] || (closeGroups[p.closeGroup] = [])).push(p); } });
  const groupCloseDay = {};
  {
    const wk = weekIndex();
    const isOffGen = (p, d) => (annual[p.name] && annual[p.name].has(d))
      || (manualOff[p.name] && manualOff[p.name].has(d))
      || (off[p.name] || []).includes(d);
    Object.entries(closeGroups).forEach(([g, members]) => {
      if(members.length < 2) return;            // eşi ayrılmış: tek kişi grup olmaz, kapanışı serbest dağıtılır
      let chosen = null;
      for(let n = 0; n < 5; n++){
        const d = (n + wk) % 5;                 // yalnızca hafta içi (Pzt–Cum)
        if(members.every(m => !isOffGen(m, d) && !isFixed(m.name, d))){ chosen = d; break; }
      }
      groupCloseDay[g] = chosen;
      if(chosen == null){
        report.warnings.push(`${members.map(m => m.name).join(' + ')} aynı gün kapanış yapamadı: ikisinin de uygun olduğu ortak bir hafta içi günü bulunamadı.`);
      } else {
        report.info.push(`${members.map(m => m.name).join(' + ')} bu hafta ${DAY_NAMES[chosen]} günü birlikte kapanış yapıyor.`);
      }
    });
  }

  for(let i=0;i<7;i++){
    const dObj = addDays(currentMonday, i);
    const key = fmtDate(dObj);
    const {open, close} = operatingHours(dObj);
    const oM = toMin(open), cM = toMin(close);
    const day = weekData.days[key];

    // sıfırla
    ROSTER.forEach(p => day.assignments[p.name] = blankAssignment());
    // önce yıllık izinler ve borç izinleri (elle girilmiş, dokunulmaz), sonra
    // elle rutin izinler, sonra jeneratörün dağıttığı haftalık izinler
    ROSTER.forEach(p => {
      if(annual[p.name] && annual[p.name].has(i))
        day.assignments[p.name] = {leave: rapor[p.name] && rapor[p.name].has(i) ? 'RAPOR' : 'YILLIK', start:null, end:null, zone:null};
      else if(debt[p.name] && debt[p.name].has(i))
        day.assignments[p.name] = {leave:'BORC', start:null, end:null, zone:null};
      else if(manualOff[p.name] && manualOff[p.name].has(i))
        day.assignments[p.name] = {leave:'IZINLI', start:null, end:null, zone:null, manual:true};
      else if(off[p.name] && off[p.name].includes(i))
        day.assignments[p.name] = {leave:'IZINLI', start:null, end:null, zone:null};
    });
    // elle girilmiş sabit vardiyaları geri koy ve "atanmış" say, hiçbir geçiş
    // bunları değiştirmesin
    ROSTER.forEach(p => {
      if(!isFixed(p.name, i)) return;
      day.assignments[p.name] = JSON.parse(JSON.stringify(fixed[p.name + '|' + i]));
    });
  }

  // VARDİYALAR VE BÖLÜM GEÇİŞLERİ (js/dagitim.js): bütün hafta birlikte denenir, en iyisi yazılır
  const izinliMi = (p, i) => {
    if(isFixed(p.name, i)) return !isWorking(fixed[p.name + '|' + i]);
    return [annual, debt, manualOff].some(m => m[p.name] && m[p.name].has(i)) || (off[p.name] || []).includes(i);
  };
  const activeRules = rules.filter(r => r.enabled);
  const dagitim = haftayiDagit({activeRules, izinli: izinliMi, kilitli: (p, i) => isFixed(p.name, i),
    kapanisSiniri, grupGunu: groupCloseDay});
  report.moves.push(...dagitim.gecisler);

  for(let i=0;i<7;i++){
    const dObj = addDays(currentMonday, i);
    const key = fmtDate(dObj);
    const {open, close} = operatingHours(dObj);
    const oM = toMin(open), cM = toMin(close);
    const day = weekData.days[key];
    const isOffToday = p => izinliMi(p, i);
    const locked = p => isFixed(p.name, i);

    // Bir kuralın açık pencereleri, ayrı ayrı (birleştirilmeden), böylece
    // sabah açığı ile mola açığı karışmaz ve doldurma tam yerine yapılır
    const gapRuns = rule => {
      const runs = [];
      let runStart = null;
      for(let m = oM; m <= cM; m += 30){
        let bad = false;
        // Kuralın saat aralığı dışındaki boşluklar AÇIK sayılmaz (ör. Fotokopi
        // 09:00–11:00 boş kalabilir). Onlar ayrıca bilgi olarak raporlanır.
        if(m < cM && kuralGecerliMi(rule, m, oM, cM)){
          const cov = coverageAt(dObj, key, m);
          const c = rule.zones.reduce((s,z) => s + (cov[z] ? cov[z].length : 0), 0);
          bad = c < rule.min;
        }
        if(bad && runStart === null) runStart = m;
        if(!bad && runStart !== null){ runs.push({start: runStart, end: m}); runStart = null; }
      }
      return runs;
    };

    // Kuralın saat aralığı DIŞINDA kalan boşluklar, hata değil, bilgi notu.
    const toleransliBosluklar = rule => {
      const runs = [];
      let runStart = null;
      for(let m = oM; m <= cM; m += 30){
        let bos = false;
        if(m < cM && !kuralGecerliMi(rule, m, oM, cM)){
          const cov = coverageAt(dObj, key, m);
          const c = rule.zones.reduce((s,z) => s + (cov[z] ? cov[z].length : 0), 0);
          bos = c < rule.min;
        }
        if(bos && runStart === null) runStart = m;
        if(!bos && runStart !== null){ runs.push({start: runStart, end: m}); runStart = null; }
      }
      return runs;
    };
    const gapOf = rule => { const r = gapRuns(rule); return r.length ? r[0] : null; };

    // AKŞAM SORUMLUSU: vardiyalar kurulduktan SONRA seçilir, çünkü kadrodaki
    // biri ancak kapanışa kadar kalıyorsa sorumlu olabilir (ör. Kişi K
    // 19:00'da çıkıyorsa o gün sorumlu yazılamaz). Yöneticilerin çizelgede satırı yok, onlar her zaman uygun.
    // Pazar bilerek boş, o gün herkes aynı vardiyada (kurallar madde 4).
    if(day.supManual){
      if(day.sup) lastSup = day.sup;
      manualSups.push(`${DAY_NAMES[i]}: ${day.sup || '(boş bırakılmış)'}`);
    } else if(dObj.getDay() === 0){
      day.sup = null;
    } else {
      const eligible = SUP_POOL.filter(p => {
        const r = ROSTER.find(x => x.name === p.name);
        if(!r) return true;                          // kadroda satırı yok, yönetici
        if(isOffToday(r)) return false;
        const a = day.assignments[p.name];
        return isWorking(a) && toMin(a.end) >= cM;   // kapanışa kadar kalıyor mu?
      });
      // Önce çizelgede kapanışa kalanlar sırayla, onlardan kimse yoksa yöneticiler (önce patron)
      const kadrodan = eligible.filter(p => ROSTER.some(x => x.name === p.name));
      const yonetici = eligible.filter(p => !kadrodan.includes(p))
        .sort((x, y) => (/patron/i.test(y.type || '') ? 1 : 0) - (/patron/i.test(x.type || '') ? 1 : 0));
      let pick = null;
      if(kadrodan.length) pick = (kadrodan.find(p => p.name !== lastSup) || kadrodan[0]).name;
      else if(yonetici.length) pick = yonetici[0].name;
      day.sup = pick;
      if(pick) lastSup = pick;
    }

    // toplam ihlal dakikası (hem eksik hem azami aşımı), kaydırmanın işe
    // yarayıp yaramadığını ölçmek için
    const totalGapScore = () => {
      let n = 0;
      rules.filter(r => r.enabled).forEach(rule => {
        for(let m = oM; m < cM; m += 30){
          const cov = coverageAt(dObj, key, m);
          const c = rule.zones.reduce((s,z) => s + (cov[z] ? cov[z].length : 0), 0);
          if(c < rule.min) n++;
          if(rule.max !== null && c > rule.max) n++;
        }
      });
      return n;
    };

    // Bu günün gerçek kapanışlarını say (tüm kaydırmalar bittikten sonra),
    // haftalık kapanış üst sınırı buna göre uygulanır. Dükkânın tamamını kapsayan
    // günler (ör. Pazar 11:00–20:00) "geç çıkış" sayılmaz, kimsenin tercihi değil.
    const wholeDay = cM - oM <= 600;
    ROSTER.forEach(p => {
      const a = day.assignments[p.name];
      if(!isWorking(a) || toMin(a.end) < cM) return;
      if(wholeDay) return;
      closeCount[p.name] = (closeCount[p.name] || 0) + 1;
    });

    // SON ÇARE: başka kimse kapatamıyorsa "ihtiyaç halinde çağrılan" personel
    // (UI'dan işaretlenmişse) çağrılır. Çok kısa boşluklar için çağrılmaz.
    activeRules.forEach(rule => {
      let g = 0;
      while(gapOf(rule) && g++ < 3){
        const gap = gapOf(rule);
        if(gap.end - gap.start < MIN_CALL_IN_MIN) break;
        const p = ROSTER.find(x => isOnCall(x) && !isOffToday(x) && !locked(x)
          && capableFor(rule, x) && !isWorking(day.assignments[x.name]));
        if(!p) break;
        const before = totalGapScore();
        const prev = Object.assign({}, day.assignments[p.name]);
        const zone = rule.zones.find(z => canCover(p, z));
        const dur = p.hours ? Math.min(p.hours*60, cM - oM) : (gap.end - gap.start);
        const st = Math.max(oM, Math.min(gap.start, cM - dur));
        const en = Math.min(cM, st + dur);
        day.assignments[p.name] = {leave:'NONE', start:hhmm(st), end:hhmm(en), zone};
        if(totalGapScore() < before){
          report.lastResort.push(`${DAY_NAMES[i]}: ${rule.label} boşluğu için ${p.name} çağrıldı (son çare, ${hhmm(st)}–${hhmm(en)}).`);
        } else {
          day.assignments[p.name] = prev;
          break;
        }
      }
    });

    // 3. FİNAL TARAMA: geriye ne kaldıysa dürüstçe raporla + kim kapatabilir
    activeRules.forEach(rule => {
      gapRuns(rule).forEach(gap => {
      const working = ROSTER.filter(p => !isOffToday(p) && isWorking(day.assignments[p.name])
        && !isOnCall(p) && capableFor(rule, p));
      const offButCapable = ROSTER.filter(p => !isOnCall(p) && isOffToday(p)
        && capableFor(rule, p));
      let who, fixable = false;
      if(working.length){ who = `${working.map(p => p.name).join(' / ')} o gün çalışıyor, saatleri elden düzenlenirse kapanabilir (sistem kendi çözemedi)`; fixable = true; }
      else if(offButCapable.length) who = `bu işi yapabilenler bugün izinli (${offButCapable.map(p => p.name).join(', ')})`;
      else { const o = ROSTER.find(isOnCall); who = o ? `bu işi yapabilecek kimse yok, ${o.name} çağrılabilir` : 'bu işi yapabilecek kimse yok'; }
      report.gaps.push({day: DAY_NAMES[i], label: rule.label, window: `${hhmm(gap.start)}–${hhmm(gap.end)}`, who, fixable});
      });

      // Kuralın saat aralığı dışında kalan boşluklar, HATA DEĞİL, sadece bilgi.
      // (ör. "Fotokopi 11:00–21:00" kuralında sabah 09:00–11:00 boş kalabilir.)
      toleransliBosluklar(rule).forEach(bos => {
        report.info.push(`${DAY_NAMES[i]}: ${rule.label} ${hhmm(bos.start)}–${hhmm(bos.end)} arası boş `
          + `(kural ${kuralSaatMetni(rule)} arasında geçerli, bu saat dışarıda, sorun değil).`);
      });
    });

  }

  // Vardiya adaleti özeti, bu hafta kim kaç kapanış aldı
  const closings = {};
  for(let i=0;i<7;i++){
    const k = fmtDate(addDays(currentMonday, i));
    const oh = operatingHours(addDays(currentMonday, i));
    const op = toMin(oh.open), cl = toMin(oh.close);
    const wholeDay = (cl - op) <= 600;   // Pazar gibi kısa günler herkes için aynı, sayılmaz
    ROSTER.forEach(p => {
      const a = weekData.days[k].assignments[p.name];
      if(!isWorking(a) || toMin(a.end) < cl) return;
      if(wholeDay) return;
      closings[p.name] = (closings[p.name] || 0) + 1;
    });
  }
  const closeLine = Object.entries(closings).sort((a,b) => b[1]-a[1])
    .map(([n,c]) => `${n.split(' ')[0]}: ${c}`).join(' · ');
  if(closeLine) report.info.push(`Kapanış vardiyası dağılımı: ${closeLine}`);

  if(manualSups.length){
    report.info.push(`Elle atanan akşam sorumluları korundu: ${manualSups.join(', ')}.`);
  }
  report.info.push('Diğer günlerde akşam sorumlusu sıralı bir öneri olarak atandı, elle değiştirdiğin gün kilitlenir.');
  const oc2 = ROSTER.filter(isOnCall).map(p => p.name);
  if(oc2.length) report.info.push(`${oc2.join(', ')} atanmadı, ihtiyaç dahilinde çağrılıyor.`);
  // PAZAR TELAFİSİ (patron insiyatifi), Pazar çalışan personelin haftalık toplamı,
  // tam 6 günlük kotanın 1 saat altına insin (10 saatçi 60→59, 9 saatçi 54→53).
  // ÖNEMLİ: Pazar zaten 9 saat (11:00–20:00). Yani 10 saatçi Pazar'da zaten 1 saat
  // eksik yapıyor → haftalık kendiliğinden 59, ekstra kısıntı YOK. 9 saatçi Pazar'da
  // tam kota yapıyor → 1 saat HAFTA İÇİNDEN kısılır. Kısıntı = 1 saat − Pazar'daki
  // eksik. Kapanışı ve kritik (kafe) bloğunu bozmaz; uygun gün yoksa kısılmaz.
  if(pazarTelafisiVar(currentMonday)){
    const sunKey = fmtDate(addDays(currentMonday, 6));
    const enabledRules = rules.filter(r => r.enabled);
    ROSTER.forEach(p => {
      if(!isFullTime(p) || !p.hours) return;                    // part-time hariç
      const sa = weekData.days[sunKey].assignments[p.name];
      if(!isWorking(sa)) return;                                // Pazar çalışmıyorsa telafi yok
      const sunShort = Math.max(0, p.hours*60 - (toMin(sa.end) - toMin(sa.start)));  // Pazar'daki eksik
      const deduct = 60 - sunShort;                            // hafta içinden kısılacak miktar
      if(deduct <= 0) return;                                  // 10 saatçi: kısa Pazar zaten 59 yaptı
      let best = null;
      for(let i = 0; i < 5; i++){                               // yalnız hafta içi
        const dObj = addDays(currentMonday, i), key = fmtDate(dObj);
        const dayAsg = weekData.days[key].assignments;
        const a = dayAsg[p.name];
        if(!isWorking(a) || a.manual) continue;                 // izinli/kilitli güne dokunma
        if(p.closeGroup && groupCloseDay[p.closeGroup] === i) continue;  // grup kapanış günü hariç
        const oh = operatingHours(dObj), cM = toMin(oh.close);
        const st = toMin(a.start), en = toMin(a.end);
        if(en - st < deduct + 180) continue;                    // kısaltınca ~3 saatten aza inmesin
        const closes = en >= cM;                                // kapanışçı: baştan kıs (geç gel)
        const winStart = closes ? st : en - deduct;             // kaldırılacak pencere
        const winEnd = closes ? st + deduct : en;
        const mid = winStart + Math.floor((winEnd - winStart) / 2);
        const pZone = zoneAtMinute(a, mid, p.primary[0]);
        const cov = coverageAt(dObj, key, mid);
        let safe = true, surplus = 0, relevant = false;
        const absorbs = [];
        for(const rule of enabledRules){
          if(!rule.zones.includes(pZone)) continue;
          relevant = true;
          const c = rule.zones.reduce((s, z) => s + (cov[z] ? cov[z].length : 0), 0);
          if(c - 1 >= rule.min){ surplus += (c - 1 - rule.min); continue; }
          // p çıkınca asgari bozulur, bir YARDIMCI, o bölgedeki bloğunu bu
          // pencereyi kapatacak şekilde öne/geriye çekip boşluğu EMEBİLİR mi?
          // (ör. Kişi H 1 saat erken çıkınca Kişi J'in Fotokopi bloğu 1 saat uzar.)
          let emen = null;
          for(const q of ROSTER){
            const qa = dayAsg[q.name];
            if(q.name === p.name || !qa || qa.manual || !isWorking(qa)) continue;
            // Yedek görev sınırı olan kişinin bloğu sınırın üstüne uzatılmaz
            const yedekte = (qa.blocks || []).reduce((s, b) => s + toMin(b.end) - toMin(b.start), 0);
            if(q.yedekMax != null && yedekte + deduct > q.yedekMax * 60) continue;
            const blk = (qa.blocks || []).find(b => rule.zones.includes(b.zone)
              && ((!closes && toMin(b.start) <= winEnd && toMin(b.end) >= winEnd && toMin(b.start) > winStart && toMin(qa.start) <= winStart)
               || ( closes && toMin(b.end) >= winStart && toMin(b.start) <= winEnd && toMin(b.end) < winEnd && toMin(qa.end) >= winEnd)));
            if(blk){ emen = {q, blk}; break; }
          }
          if(!emen){ safe = false; break; }
          absorbs.push(emen);
        }
        if(!safe) continue;
        if(!relevant) surplus += 5;                             // hiçbir kurala bağlı değilse en güvenli
        surplus -= absorbs.length * 3;                          // emmeyle çözülen günü biraz geriye it
        if(!best || surplus > best.surplus) best = {i, mode: closes ? 'start' : 'end', a, st, en, surplus, absorbs, winStart, winEnd};
      }
      if(best){
        best.absorbs.forEach(({blk}) => {                       // yardımcı bloğunu uzat (emme)
          if(best.mode === 'end') blk.start = hhmm(best.winStart);
          else blk.end = hhmm(best.winEnd);
        });
        if(best.mode === 'start') best.a.start = hhmm(best.st + deduct);
        else best.a.end = hhmm(best.en - deduct);
        if(best.a.blocks){                                      // kısalan vardiyanın dışında kalan geçişi kırp
          best.a.blocks.forEach(b => { if(b.start < best.a.start) b.start = best.a.start; if(b.end > best.a.end) b.end = best.a.end; });
          best.a.blocks = best.a.blocks.filter(b => b.start < b.end);
          if(!best.a.blocks.length) delete best.a.blocks;
        }
        best.a.early = true;                                    // kota-altı uyarısını bastır
        best.a.sundayComp = true;
        const emNote = best.absorbs.length ? ` (${best.absorbs[0].q.name} devraldı)` : '';
        report.moves.push(`${p.name}, Pazar telafisi: ${DAY_NAMES[best.i]} günü ${Math.round(deduct/60*10)/10} saat kısaldı${emNote} (${best.a.start}–${best.a.end}).`);
      } else {
        report.info.push(`${p.name}: Pazar telafisi uygulanamadı, kısaltılabilecek uygun bir hafta içi günü yok.`);
      }
    });
  }

  /* ---------------------------------------------------------------------
     SON KONTROL: kapanış sınırı tutturulabildi mi?
     "Haftada N gün kapanışa kalmasın" ayarı her zaman sağlanamaz: bir bölümde
     yalnızca 2 kişi varsa ve dükkân ikisinin vardiyasından uzun süre açıksa,
     HER GÜN birinin kapatması gerekir. Böyle bir durumda sessiz kalmak yerine
     sebebiyle birlikte raporlanır, kullanıcı ya kadroya birini ekler ya da
     beklentisini bilerek değiştirir.
  --------------------------------------------------------------------- */
  {
    const asanlar = [];
    ROSTER.forEach(p => {
      const sinir = kapanisSiniri[p.name];
      if(sinir == null || isOnCall(p)) return;
      const yapilan = closeCount[p.name] || 0;
      if(yapilan <= sinir) return;
      // Kapattığı günlerde GERÇEKTEN hangi bölümdeydi? Asıl görevi değil, o akşam baktığı bölüm
      // yazılır (muhasebeci kasaya çekilip kapattıysa sebep Kasa'dır, Muhasebe değil).
      const yerler = {};
      for(let i = 0; i < 7; i++){
        const dObj = addDays(currentMonday, i), a = weekData.days[fmtDate(dObj)].assignments[p.name];
        const oh = operatingHours(dObj), cM = toMin(oh.close);
        if(!isWorking(a) || toMin(a.end) < cM || cM - toMin(oh.open) <= 600) continue;
        const z = zoneAtMinute(a, cM - 30, p.primary[0]);
        if(z) yerler[z] = (yerler[z] || 0) + 1;
      }
      // Yalnız her an birinin bulunması gereken (kuralı açık) bölümler sebep sayılır
      const zorunlu = Object.keys(yerler).filter(z => rules.some(r => r.enabled && r.min > 0 && r.zones.includes(z)))
        .sort((x, y) => yerler[y] - yerler[x]);
      const sebepler = [];
      if(zorunlu.length) sebepler.push(`akşam boş kalmasın diye kapattığı bölümler: ${zorunlu.map(z => `${ZONE_MAP[z] ? ZONE_MAP[z].label : z} ${yerler[z]} gün`).join(', ')}`);
      if(groupCloseDay[p.closeGroup] != null) sebepler.push(`"${p.closeGroup}" kapanış grubunda, grup haftada bir gün birlikte kapanış yapıyor (grubu kaldırırsan bu gün de düşer)`);
      asanlar.push(`${p.name}: ${yapilan} kapanış yaptı (istenen en fazla ${sinir})`
        + (sebepler.length ? '. Sebep: ' + sebepler.join('; ') : ''));
    });
    if(asanlar.length){
      report.warnings.push(`⚠ Kapanış sınırı tutturulamadı: ${asanlar.join('; ')}. `
        + `Sınırı tutturmak için bu bölümlere bakabilen başka birini o akşama yazabilirsin.`);
    }
  }

  /* ---------------------------------------------------------------------
     SON KONTROL: kimse izinsiz kalmasın
     Yukarıdaki adımların herhangi biri (izin dağıtımı, sabit vardiyalar,
     boşluk doldurma, Pazar telafisi) yanlışlıkla birinin tek izin gününü
     yiyebilir. Bu blok üretilen çizelgeyi baştan tarar ve 7 gün çalışan
     kimse varsa RAPORDA AÇIKÇA UYARIR, sessizce geçmez.
  --------------------------------------------------------------------- */
  {
    const izinsiz = [];
    ROSTER.forEach(p => {
      if(isOnCall(p)) return;
      let calisilan = 0, izinli = 0;
      for(let i = 0; i < 7; i++){
        const a = weekData.days[fmtDate(addDays(currentMonday, i))].assignments[p.name];
        if(isWorking(a)) calisilan++;
        else if(isOffLeave(a)) izinli++;
      }
      if(izinli === 0 && calisilan >= 7) izinsiz.push(p.name);
    });
    if(izinsiz.length){
      report.warnings.push(`⚠ İZİNSİZ ÇALIŞMA: ${izinsiz.join(', ')} bu hafta 7 gün çalışıyor, hiç izin günü yok. Bu kişilerin bir gününü çizelgeden "İzinli" yap ya da elle sabitlediğin (📌) bir gününü serbest bırak.`);
    }
  }

  return report;
}

function renderGenReport(report){
  // Jeneratörün ne yaptığını SAKLA; ekranı canlı durum paneli çizer.
  // (Eskiden burası ekranı doğrudan yazıyordu ve kullanıcı elle değişiklik
  //  yapınca rapor donup kalıyordu, "bildirimler hep sabit" şikâyeti buydu.)
  sonOlusturmaRaporu = report;
  sonOlusturmaZamani = report ? new Date() : null;
  if(typeof renderCanliDurum === 'function'){ renderCanliDurum(); return; }
  return renderGenReportEski(report);
}
function renderGenReportEski(report){
  const el = document.getElementById('genReport');
  if(!report){ el.innerHTML = ''; return; }

  const realGaps = report.gaps;
  const fixable = realGaps.filter(g => g.fixable);
  const shortStaffed = realGaps.filter(g => !g.fixable);

  // ÖZET
  const chips = [];
  chips.push(realGaps.length
    ? `<span class="sumchip bad">${realGaps.length} açık nokta</span>`
    : `<span class="sumchip ok">açık nokta yok</span>`);
  if(report.moves.length) chips.push(`<span class="sumchip">${report.moves.length} düzenleme</span>`);
  if(report.moves.length) chips.push(`<span class="sumchip">${report.moves.length} düzenleme</span>`);
  if(report.lastResort.length) chips.push(`<span class="sumchip warn">${report.lastResort.length} son çare çağrı</span>`);
  if(report.warnings.length) chips.push(`<span class="sumchip warn">${report.warnings.length} dikkat</span>`);
  let html = `<div class="g-head">Otomatik oluşturma sonucu</div><div class="sumrow">${chips.join('')}</div>`;

  // DİKKAT EDİLMESİ GEREKENLER
  if(report.warnings.length){
    html += report.warnings.map(w => `<div class="g-gap">⚠ ${w}</div>`).join('');
  }

  // AÇIKLAR: güne göre gruplu, iki kategoride
  const groupByDay = list => {
    const m = new Map();
    list.forEach(g => { if(!m.has(g.day)) m.set(g.day, []); m.get(g.day).push(g); });
    return [...m.entries()].map(([day, items]) =>
      `<div class="g-day"><span class="g-dayname">${day}</span>` +
      items.map(g => `<div class="g-item"><b>${g.label}</b> <span class="g-win">${g.window}</span><br><span class="g-who">${g.who}</span></div>`).join('') +
      `</div>`).join('');
  };
  if(shortStaffed.length){
    html += `<div class="g-sec">Personel yetersiz: o gün bu işi yapabilecek kimse yok (${shortStaffed.length})</div>` + groupByDay(shortStaffed);
  }
  if(fixable.length){
    html += `<div class="g-sec">Elle müdahale gerekiyor (${fixable.length})</div>` + groupByDay(fixable);
  }
  if(!report.gaps.length){
    html += `<div class="g-ok">✓ Tüm kapsama kuralları karşılandı.</div>`;
  }

  // SON ÇARE ÇAĞRILAR
  if(report.lastResort.length){
    html += `<details class="g-det"><summary>Son çare çağrılar (${report.lastResort.length})</summary>` +
      report.lastResort.map(t => `<div class="g-note">· ${t}</div>`).join('') + `</details>`;
  }
  // SİSTEM NE YAPTI
  if(report.moves.length){
    html += `<details class="g-det"><summary>Sistemin yaptığı düzenlemeler (${report.moves.length})</summary>` +
      report.moves.map(t => `<div class="g-note">· ${t}</div>`).join('') + `</details>`;
  }
  // BİLGİ
  if(report.info.length){
    html += `<details class="g-det"><summary>Korunanlar ve bilgi notları (${report.info.length})</summary>` +
      report.info.map(t => `<div class="g-note">· ${t}</div>`).join('') + `</details>`;
  }
  el.innerHTML = html;
}

document.getElementById('btnGenerate').addEventListener('click', async () => {
  if(kilitEngeli('Haftayı otomatik oluştur')) return;   // kilitli hafta korunur
  if(!confirm('Bu haftadaki mevcut plan silinip kurallara göre yeniden oluşturulacak. Devam edilsin mi?')) return;

  // Geçen haftanın Pazar iznini yükle (dinlenme aralığı tercihi için)
  prevSundayOff = new Set();
  try{
    const prevSunKey = 'week:' + fmtDate(addDays(currentMonday, -7));
    const r = await store.get(prevSunKey);
    if(r && r.value){
      const pw = JSON.parse(r.value);
      const sunKey = fmtDate(addDays(currentMonday, -1));   // geçen haftanın Pazarı
      const asg = pw.days && pw.days[sunKey] && pw.days[sunKey].assignments;
      if(asg) ROSTER.forEach(p => { const a = asg[p.name]; if(isOffLeave(a)) prevSundayOff.add(p.name); });
    }
  }catch(e){ /* geçen hafta yok, tercih uygulanmaz */ }
  await donusumGecmisiniYukle();
  undoKaydet();
  const report = generateWeek();
  renderGrid();
  renderValidation();
  renderGenReport(report);
  scheduleSave();
});
