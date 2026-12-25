/* =====================================================================
   dagitim.js: haftanın vardiyalarını ve bölüm geçişlerini TEK SEFERDE seçer

   Neden var (24 Aralık 2026): eskiden vardiyalar art arda yamalarla dağıtılıyordu
   ve her yama bir öncekini bozabiliyordu (sevkiyatçı bütün hafta kasada, depocu
   fotokopide). Patronun elle yaptığı 9 hafta incelendi, onun yaptığı şu:
     1. Herkes kendi işinde durur.
     2. Aynı bölümde iki kişi varsa biri açar, biri kapatır.
     3. Boşluk kalırsa yedeği olan biri yalnız o saatlerde geçer.
     4. Kendi bölümü boşalacaksa kimse yerinden oynatılmaz.
     5. Bir bölümü iki kişi paylaşıyorsa açma ve kapama sırayla döner.
   Burada her kişi-gün için "açılış mı kapanış mı" denenir, geçişler kurulur,
   sonuç puanlanır ve en düşük cezalı hafta seçilir. Aynı haftada hep aynı sonucu
   verir (rastgelelik hafta numarasına bağlı).

   İzinlere, 📌 elle girilen hücrelere ve ihtiyaç halinde çağrılanlara dokunmaz.
   Kullandığı ortak fonksiyonlar: utils.js, generator.js (makeShift, weekIndex)
   ===================================================================== */

// CEZALAR: büyük olan daha önemli. Birimi yok, yalnız birbirine oranı anlamlı.
const DAGITIM_CEZA = {
  bosluk: 10,         // kuralı olan bölümün boş kaldığı her yarım saat
  ikinciKisi: 3,      // kalabalık saatte istenen ek kişinin olmadığı her yarım saat (kasa 16:00 sonrası, bkz. kalabalikKurali)
  kritikBosluk: 12,   // kritik bölümde (kafe) aynısı
  kritikAksam: 2,     // kritik bölüm günün son 2,5 saatinde boşsa ek (boşluk kalacaksa sabah kalsın)
  fazla: 3,           // "aynı anda en fazla N kişi" aşımı, yarım saat başı
  gecis: 4,           // başka bölüme her geçiş
  gecisSure: 0.5,     // geçişin her yarım saati (kişi kendi işinden uzak kalıyor)
  kisaGecis: 3,       // 1,5 saatten kısa geçiş (bir iş bölünüyor, değmesi lazım)
  kapanisSiniri: 70,  // kişinin haftalık kapanış sınırını aşan her gün
  ayniUc: 6,          // aynı bölümden iki kişinin ikisi de açıyor / ikisi de kapatıyor
  ayniUcSorumlu: 26,  // aynısı, ikisi de akşam sorumlusu olabiliyorsa (sevkiyat)
  kasasizAksam: 30,   // kasa, mağaza ve muhasebeden kimse akşama kalmıyor
  sorumsuzAksam: 20,  // sorumlu olabilecek biri çalıştığı halde akşama kimsesi kalmıyor
  kapanisDenge: 0.8,  // kapanış sayısının ortalamadan farkının karesi
  ikiliDenge: 2,      // aynı bölümden iki kişinin kapanış farkının karesi
  aksamci: 8,         // akşamcı kişinin açılışa yazıldığı her gün (Pazar hariç)
  gecAcilis: 2,       // dün kapatıp bugün açmak
  nobet: 12,          // bölümü paylaşan iki kişide sıra bozuldu (bkz. nobetciler)
};

function haftayiDagit(ctx){
  // ctx: {activeRules, izinli(p,i), kilitli(p,i), kapanisSiniri, grupGunu}
  const C = DAGITIM_CEZA, kurallar = ctx.activeRules;
  const kuralNo = {};                                  // bölüm -> kural sırası
  kurallar.forEach((r, n) => r.zones.forEach(z => { kuralNo[z] = n; }));
  const kalabalik = kurallar.map(kalabalikKurali);
  // Boşluğa kim geçebilir? "Bölümlerin tamamına bakabilmeli" kuralında (kafe) tek reyonu bilen yetmez; asıl işi orada olan hep sayılır
  const bakabilir = (r, p) => capableFor(r, p) || r.zones.some(z => p.primary.includes(z));
  const anaBolge = p => {
    const z = p.primary[0] || (p.backup || [])[0] || null;
    if(z == null || kuralNo[z] == null) return z;
    return kurallar[kuralNo[z]].zones.find(x => p.primary.includes(x)) || z;
  };

  // --- Günleri hazırla ---
  const gunler = [];
  for(let i = 0; i < 7; i++){
    const dObj = addDays(currentMonday, i), key = fmtDate(dObj), {open, close} = operatingHours(dObj);
    const oM = toMin(open), cM = toMin(close), n = Math.max(0, Math.ceil((cM - oM) / 30));
    const kisiler = [], sabit = [];
    ROSTER.forEach(p => {
      if(ctx.izinli(p, i)) return;
      if(ctx.kilitli(p, i)){
        const a = weekData.days[key].assignments[p.name];
        if(isWorking(a)) sabit.push({p, a});
        return;
      }
      if(isOnCall(p) || n === 0) return;
      const ac = makeShift(p, dObj, 'open'), kap = makeShift(p, dObj, 'close');
      let sec = (ac.start === kap.start && ac.end === kap.end) ? [ac] : [ac, kap];
      if(p.closeGroup && ctx.grupGunu[p.closeGroup] != null) sec = [i === ctx.grupGunu[p.closeGroup] ? kap : ac];
      else if(!isFullTime(p)) sec = [kap];             // part-time akşamı güçlendirir
      // PAZAR düzeni: mal gelmez, muhasebe, sevkiyat ve depo işi olmaz. Muhasebeci kasada, depocu ders kitaplarında durur
      // (yalnız o bölüm kişinin görevleri arasındaysa). Sevkiyatçı için aşağıdaki "sevkiyatçı boşta" adımına bak.
      const pazarYeri = {MUHASEBE: 'KASA', DEPO: 'DERS_KITAPLARI'}[p.primary[0]];
      const ana = (dObj.getDay() === 0 && pazarYeri && canCover(p, pazarYeri)) ? pazarYeri : anaBolge(p);
      kisiler.push({p, ana, sec: sec.map(s => ({start: toMin(s.start), end: toMin(s.end)}))});
    });
    gunler.push({i, dObj, key, oM, cM, n, kisiler, sabit, bellek: new Map(),
      uzun: cM - oM > 600, pazar: dObj.getDay() === 0});
  }

  // --- Bir günün geçişlerini kur ve puanla (secim: her kişinin seçtiği vardiya) ---
  function gunuKur(g, secim){
    const anahtar = secim.join('');
    const eski = g.bellek.get(anahtar);
    if(eski) return eski;
    const N = g.n, dk = s => g.oM + s * 30;
    // O yarım saatte istenen kişi sayısı (kalabalık saatte asgariden fazla)
    const hedef = (rn, s) => kalabalik[rn] && dk(s) >= toMin(kalabalik[rn].from) ? kalabalik[rn].min : kurallar[rn].min;
    const say = kurallar.map(() => new Array(N).fill(0));
    const gecerli = kurallar.map(r => Array.from({length: N}, (_, s) => kuralGecerliMi(r, dk(s), g.oM, g.cM)));
    g.sabit.forEach(({p, a}) => {
      for(let s = 0; s < N; s++){
        const k = kuralNo[zoneAtMinute(a, dk(s), p.primary[0])];
        if(k != null) say[k][s]++;
      }
    });
    const k = g.kisiler.map((x, n) => {
      const v = x.sec[secim[n]], yer = new Array(N).fill(null);
      for(let s = 0; s < N; s++) if(v.start <= dk(s) && dk(s) < v.end) yer[s] = x.ana;
      (x.p.dayBlocks || []).forEach(b => {             // ayardaki sabit kaydırma
        if(!ZONE_MAP[b.zone]) return;
        for(let s = 0; s < N; s++) if(yer[s] != null && toMin(b.start) <= dk(s) && dk(s) < toMin(b.end)) yer[s] = b.zone;
      });
      yer.forEach((z, s) => { if(z != null && kuralNo[z] != null) say[kuralNo[z]][s]++; });
      return {x, yer, v, odunc: 0, gecis: 0, sinir: (!g.pazar && x.p.yedekMax != null) ? x.p.yedekMax * 2 : N};
    });
    let ceza = 0;

    // Boşlukları doldur: her adımda en kazançlı geçişi yap. Önce gerçek boşluklar, sonra kalabalık saatin ek kişisi
    const doldur = ekTuru => { for(let tur = 0; tur < 24; tur++){
      let en = null;
      kurallar.forEach((r, rn) => {
        for(let s = 0; s < N; s++){
          if(!gecerli[rn][s] || say[rn][s] >= hedef(rn, s)) continue;
          const ek = say[rn][s] >= r.min;               // bölüm boş değil, kalabalık saatte ek kişi aranıyor
          if(ek !== ekTuru) continue;
          let son = s;
          while(son < N && gecerli[rn][son] && say[rn][son] < hedef(rn, son) && (say[rn][son] >= r.min) === ek) son++;
          k.forEach((q, qn) => {
            const zone = r.zones.find(z => canCover(q.x.p, z));
            if(!zone || q.gecis >= 2 || !bakabilir(r, q.x.p)) return;
            if(ek && q.x.ana === 'SEVKIYAT') return;     // 18:00'e kadar mal işi var, sonrasını aşağıdaki "boşta" adımı verir
            // Bu kişinin boşluk içinde kesintisiz verebileceği en uzun parça
            let bas = -1;
            for(let t = s; t <= son; t++){
              const kn = t < son && q.yer[t] != null ? kuralNo[q.yer[t]] : null;
              const uygun = t < son && q.yer[t] === q.x.ana && kn !== rn
                && (kn == null || !gecerli[kn][t] || say[kn][t] > hedef(kn, t));
              if(uygun){ if(bas < 0) bas = t; continue; }
              if(bas < 0) continue;
              const sure = Math.min(t - bas, q.sinir - q.odunc);
              if(sure > 0){
                // Sınır yüzünden kısalıyorsa kapanışa yakın uçta dursun
                const b0 = son === N ? t - sure : bas;
                let bedel = C.gecis + sure * C.gecisSure + (sure < 3 ? C.kisaGecis : 0);
                bedel += dagitimTercihi(zone, q.x.ana, dk(b0) < 720, kuralNo);
                const kazanc = sure * (ek ? C.ikinciKisi : r.critical ? C.kritikBosluk : C.bosluk) - bedel;
                if(kazanc > 0 && (!en || kazanc > en.kazanc)) en = {kazanc, bedel, qn, rn, zone, b0, sure};
              }
              bas = -1;
            }
          });
          s = son;
        }
      });
      if(!en) break;
      const q = k[en.qn];
      for(let t = en.b0; t < en.b0 + en.sure; t++){
        if(kuralNo[q.yer[t]] != null) say[kuralNo[q.yer[t]]][t]--;
        q.yer[t] = en.zone; say[en.rn][t]++;
      }
      q.odunc += en.sure; q.gecis++; ceza += en.bedel;
    } };
    doldur(false);

    // SEVKİYATÇI BOŞTA: hafta içi 18:00'den kapanışa kadar ve Pazar bütün gün sevkiyat işi yoktur.
    // Fotokopi boşsa oraya (kişinin yedek sınırı kadar), değilse kasaya bakar.
    k.forEach(q => {
      if(q.x.ana !== 'SEVKIYAT' || !(g.pazar || q.v.end >= g.cM)) return;
      const bakar = z => canCover(q.x.p, z) && kuralNo[z] != null;
      for(let s = 0; s < N; s++){
        if(q.yer[s] !== 'SEVKIYAT' || !(g.pazar || dk(s) >= 1080)) continue;
        const f = kuralNo.FOTOKOPI, bos = bakar('FOTOKOPI') && q.odunc < q.sinir && gecerli[f][s] && say[f][s] < kurallar[f].min;
        const z = bos ? 'FOTOKOPI' : bakar('KASA') ? 'KASA' : null;
        if(!z) continue;
        if(!g.pazar && q.yer[s - 1] !== z){ q.gecis++; ceza += C.gecis; }
        q.yer[s] = z; say[kuralNo[z]][s]++; q.odunc++; ceza += C.gecisSure;
      }
    });
    doldur(true);

    // İkinci ana görev: kendi bölümünde fazlalıksa kuralsız öteki işine bakar (sabah depo, sonra ders kitapları)
    k.forEach(q => {
      const ikinci = q.x.p.primary.find(z => z !== q.x.ana && kuralNo[z] == null && ZONE_MAP[z]);
      const kn = kuralNo[q.x.ana];
      if(g.pazar) return;                               // Pazar mal gelmez, depoya adam ayrılmaz
      if(!ikinci || kn == null || !q.x.p.primary.includes(q.x.ana) || q.odunc || kurallar[kn].critical) return;   // kafe bölünmez
      const icinde = [];
      for(let s = 0; s < N; s++) if(q.yer[s] != null) icinde.push(s);
      let bos = 0;
      while(bos < icinde.length && say[kn][icinde[bos]] > hedef(kn, icinde[bos])) bos++;
      if(bos < 4) return;
      if(icinde.length - bos < 4 && bos < icinde.length) bos = Math.max(4, icinde.length - 4);
      icinde.slice(0, bos).forEach(s => { q.yer[s] = ikinci; say[kn][s]--; });
    });

    // Kendi bölümünde 2 saatten uzun fazlalık varsa yedek bölümüne destek verir (ders kitaplarında iki kişi: biri kırtasiyeye)
    k.forEach(q => {
      const kn = kuralNo[q.x.ana];
      if(q.x.ana === 'KASA') return;                    // kasada ikinci kişi fazlalık değil, mola idaresi
      if(kn == null || q.odunc || kurallar[kn].critical || q.yer.some(z => z != null && z !== q.x.ana)) return;
      const destek = (q.x.p.backup || []).find(z => kuralNo[z] != null && kuralNo[z] !== kn && kurallar[kuralNo[z]].max == null && !kurallar[kuralNo[z]].critical && z !== 'KASA');
      if(!destek) return;
      let en = [0, 0], bas = -1;
      for(let s = 0; s <= N; s++){
        const uygun = s < N && q.yer[s] === q.x.ana && say[kn][s] > hedef(kn, s);
        if(uygun && bas < 0) bas = s;
        if(!uygun && bas >= 0){ if(s - bas > en[1] - en[0]) en = [bas, s]; bas = -1; }
      }
      if(en[1] - en[0] > q.sinir) en[1] = en[0] + q.sinir;
      if(en[1] - en[0] < 4) return;
      for(let s = en[0]; s < en[1]; s++){ say[kn][s]--; q.yer[s] = destek; say[kuralNo[destek]][s]++; }
    });

    kurallar.forEach((r, rn) => {
      for(let s = 0; s < N; s++){
        if(!gecerli[rn][s]) continue;
        if(say[rn][s] < r.min) ceza += (r.min - say[rn][s]) * (r.critical ? C.kritikBosluk + (s >= N - 5 ? C.kritikAksam : 0) : C.bosluk);
        ceza += Math.max(0, hedef(rn, s) - Math.max(r.min, say[rn][s])) * C.ikinciKisi;
        if(r.max != null && say[rn][s] > r.max) ceza += (say[rn][s] - r.max) * C.fazla;
      }
    });
    // Aynı bölümdekilerden biri açsın biri kapatsın
    const grup = {};
    k.forEach(q => { (grup[q.x.ana] || (grup[q.x.ana] = [])).push(q); });
    Object.values(grup).forEach(u => {
      if(!g.uzun || u.length < 2) return;
      const kapatan = u.filter(q => q.v.end >= g.cM).length;
      if(kapatan === 0 || kapatan === u.length) ceza += u.every(q => q.x.p.sup) ? C.ayniUcSorumlu : C.ayniUc;
    });
    const sorumluSayisi = ROSTER.filter(p => p.sup && !isOnCall(p)).length;   // tek kişiyse her akşam ona yüklenmez
    const kasaTakimi = p => ['KASA', 'MAGAZA', 'MUHASEBE'].includes(p.primary[0]);
    if(!g.pazar && k.some(q => kasaTakimi(q.x.p)) && !k.some(q => kasaTakimi(q.x.p) && q.v.end >= g.cM)
      && !g.sabit.some(({p, a}) => kasaTakimi(p) && toMin(a.end) >= g.cM)) ceza += C.kasasizAksam;
    if(!g.pazar && sorumluSayisi > 1 && k.some(q => q.x.p.sup) && !k.some(q => q.x.p.sup && q.v.end >= g.cM)
      && !g.sabit.some(({p, a}) => p.sup && toMin(a.end) >= g.cM)) ceza += C.sorumsuzAksam;
    const sonuc = {ceza, k, kapanis: k.map(q => g.uzun && q.v.end >= g.cM)};
    g.bellek.set(anahtar, sonuc);
    return sonuc;
  }

  // --- Haftanın toplam cezası ---
  const sabitKapanis = {};
  gunler.forEach(g => g.sabit.forEach(({p, a}) => {
    if(g.uzun && toMin(a.end) >= g.cM) sabitKapanis[p.name] = (sabitKapanis[p.name] || 0) + 1;
  }));
  const esnek = ROSTER.filter(p => !isOnCall(p) && isFullTime(p) && ctx.grupGunu[p.closeGroup] == null && !p.aksamci && ctx.kapanisSiniri[p.name] == null);
  const ikililer = [];
  esnek.forEach((p, a) => esnek.slice(a + 1).forEach(q => { if(anaBolge(p) && anaBolge(p) === anaBolge(q)) ikililer.push([p.name, q.name]); }));
  // NÖBET: kuralı olan bir bölüme asıl görevi olarak yalnız iki kişi bakıyorsa, ikisinin birlikte çalıştığı
  // günlerde dün açan bugün kapatır. Üç kişilik bölümde böyle bir sıra yok, akşamcı ya da kapanış grubu olan
  // da karışmaz.
  const paylasan = {}, ELLE = -2;                      // vardiyası elle girilmiş (o gün gelmeyen -1)
  ROSTER.forEach(p => { const z = anaBolge(p); if(!isOnCall(p) && isFullTime(p) && kuralNo[z] != null) (paylasan[z] || (paylasan[z] = [])).push(p); });
  const nobetciler = Object.values(paylasan).filter(u => u.length === 2 && !u.some(p => p.aksamci || p.closeGroup))
    .map(u => gunler.map(g => g.uzun ? u.map(p => g.sabit.some(x => x.p === p) ? ELLE : g.kisiler.findIndex(x => x.p === p)) : null));
  function nobetCezasi(sonuclar){
    let t = 0;
    nobetciler.forEach(gun => {
      let son = null;                                  // son birlikte çalışılan günde ilk kişi mi kapattı
      gun.forEach((yer, i) => {
        if(!yer || yer[0] < 0 || yer[1] < 0) return;
        const [ka, kb] = yer.map(n => sonuclar[i].kapanis[n]), yarin = gun[i + 1];
        if(ka === kb) return;
        if(son === ka) t += C.nobet;
        son = ka;
      });
    });
    return t;
  }
  function haftaCezasi(sonuclar){                      // sonuclar: her günün gunuKur sonucu
    let t = nobetCezasi(sonuclar);
    const kap = Object.assign({}, sabitKapanis), dun = {};
    gunler.forEach((g, i) => {
      const r = sonuclar[i];
      t += r.ceza;
      g.kisiler.forEach((x, n) => {
        const ad = x.p.name;
        if(r.kapanis[n]) kap[ad] = (kap[ad] || 0) + 1;
        else if(dun[ad] === i - 1 && x.sec.length > 1) t += C.gecAcilis;
        if(x.p.aksamci && g.uzun && x.sec.length > 1 && !r.kapanis[n]) t += C.aksamci;
        if(r.kapanis[n]) dun[ad] = i;
      });
    });
    Object.keys(ctx.kapanisSiniri).forEach(ad => { t += Math.max(0, (kap[ad] || 0) - ctx.kapanisSiniri[ad]) * C.kapanisSiniri; });
    if(esnek.length){
      const ort = esnek.reduce((s, p) => s + (kap[p.name] || 0), 0) / esnek.length;
      esnek.forEach(p => { t += C.kapanisDenge * Math.pow((kap[p.name] || 0) - ort, 2); });
    }
    ikililer.forEach(([a, b]) => { t += C.ikiliDenge * Math.pow((kap[a] || 0) - (kap[b] || 0), 2); });
    return t;
  }

  // --- Ara: farklı başlangıçlardan, tek tek ve ikişer değiştirerek iyileştir ---
  // İlk 6 deneme rastgele başlar, sonrakiler o ana kadarki en iyi haftanın 5 yerini bozup yeniden iyileştirir
  let tohum = ((weekIndex() + 1000) * 2654435761) >>> 0;
  const zar = () => { tohum = (Math.imul(tohum ^ (tohum >>> 15), 2246822507) + 0x9E3779B9) >>> 0; return tohum / 4294967296; };
  const oynar = [];
  gunler.forEach((g, i) => g.kisiler.forEach((x, n) => { if(x.sec.length > 1) oynar.push([i, n]); }));
  let enIyi = null, enCeza = Infinity;
  for(let deneme = 0; deneme < 40; deneme++){
    const s = deneme < 6 ? gunler.map(g => g.kisiler.map(x => x.sec.length > 1 && zar() < 0.5 ? 1 : 0)) : enIyi.map(g => g.slice());
    const sonuclar = gunler.map((g, i) => gunuKur(g, s[i]));
    const cevir = ([i, n]) => { s[i][n] = 1 - s[i][n]; sonuclar[i] = gunuKur(gunler[i], s[i]); };
    if(deneme >= 6 && oynar.length) for(let j = 0; j < 5; j++) cevir(oynar[Math.floor(zar() * oynar.length)]);
    let c = haftaCezasi(sonuclar);
    for(let adim = 0, bosa = 0; oynar.length && adim < 2600 && bosa < 900; adim++, bosa++){
      const a = oynar[Math.floor(zar() * oynar.length)];
      let b = null;
      if(zar() < 0.6){
        // Aynı gün başka biri ya da aynı kişinin başka günü: takas işe yarayan değişiklik
        const ad = gunler[a[0]].kisiler[a[1]].p.name, ayniGun = zar() < 0.5;
        const aday = oynar.filter(y => y !== a && (ayniGun ? y[0] === a[0] : gunler[y[0]].kisiler[y[1]].p.name === ad));
        b = aday.length ? aday[Math.floor(zar() * aday.length)] : null;
      }
      cevir(a); if(b) cevir(b);
      const y = haftaCezasi(sonuclar);
      if(y < c - 1e-9){ c = y; bosa = 0; }
      else if(y > c + 1e-9){ cevir(a); if(b) cevir(b); }
    }
    if(c < enCeza - 1e-9){ enCeza = c; enIyi = s.map(g => g.slice()); }
  }

  // --- Sonucu çizelgeye yaz ---
  const gecisler = [];
  gunler.forEach((g, i) => {
    if(!g.kisiler.length) return;
    gunuKur(g, enIyi[i]).k.forEach(q => {
      const a = {leave: 'NONE', start: hhmm(q.v.start), end: hhmm(q.v.end), zone: q.x.ana}, parca = [];
      q.yer.forEach((z, s) => {
        if(z == null) return;
        const son = parca[parca.length - 1];
        if(son && son.zone === z && son.bit === s) son.bit++;
        else parca.push({zone: z, bas: s, bit: s + 1});
      });
      if(parca.length === 1) a.zone = parca[0].zone;   // bütün gün aynı yerde
      else {
        // Kutunun başında en çok durduğu bölüm yazar, kalanı geçiş olur (eşitse asıl işi)
        const sure = {};
        parca.forEach(x => { sure[x.zone] = (sure[x.zone] || 0) + x.bit - x.bas; });
        Object.keys(sure).forEach(z => { if(sure[z] > (sure[a.zone] || 0)) a.zone = z; });
        const blok = parca.filter(x => x.zone !== a.zone)
          .map(x => ({start: hhmm(g.oM + x.bas * 30), end: hhmm(Math.min(g.oM + x.bit * 30, q.v.end)), zone: x.zone}));
        if(blok.length) a.blocks = blok;
      }
      weekData.days[g.key].assignments[q.x.p.name] = a;
      const etiket = z => ZONE_MAP[z] ? ZONE_MAP[z].label : z;
      if(a.zone !== q.x.ana) gecisler.push(`${DAY_NAMES[i]}: ${q.x.p.name} ${a.blocks ? 'günün çoğunda' : 'bütün gün'} ${etiket(a.zone)} bölümünde (asıl görevi ${etiket(q.x.ana)}).`);
      else (a.blocks || []).forEach(b => gecisler.push(`${DAY_NAMES[i]}: ${q.x.p.name} ${b.start}–${b.end} arası ${etiket(b.zone)} bölümüne geçiyor (asıl görevi ${etiket(q.x.ana)}).`));
    });
  });
  return {gecisler, ceza: enCeza};
}

// Patronun tercihi: aynı boşluğa birden çok kişi geçebiliyorsa kim önce gelir? (ek ceza, 0 = ilk tercih)
function dagitimTercihi(zone, ana, sabah, kuralNo){
  // Kasa: akşama kalan mağaza sorumlusu ya da muhasebe bakar, sevkiyat ondan sonra
  if(zone === 'KASA') return (ana === 'MAGAZA' || ana === 'MUHASEBE') ? 0 : 2;
  if(zone === 'FOTOKOPI'){
    // Sabah önce bölümünde fazlalık olan biri geçer, akşam sevkiyatçı. Yasak değil: ceza yüksek olursa (eskiden 15 ve
    // 17:00 öncesi yasak) akşam nöbeti hep aynı sevkiyatçıya kalıyor, o da her gün geç geliyordu (Hasan, 25 Aralık 2026)
    if(sabah) return ana === 'SEVKIYAT' ? 8 : 0;
    return ana === 'SEVKIYAT' ? 0 : 2;
  }
  return kuralNo[ana] == null && ana !== 'DEPO' ? 1 : 0;
}
