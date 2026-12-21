/* ============================================================
   AYLIK SAAT RAPORU + YENI DUZEN TARIHI + GORSELI KOPYALA + LOGO (Aralik 2026)
   - Aylik rapor gun bazinda sayar (ay sinirindaki hafta bolunur),
     elle yapilan sayimla ayni sonucu verir
   - Excel (CSV) ; ayracli, virgullu ondalik, BOM'lu
   - "Yeni duzen ekle" tarihi sorar, ayni tarihe ikinci duzen eklemez,
     yeni duzen o tarihte gecerli olanin kopyasiyla baslar
   - "Gorseli kopyala" dugmesi var, "Gorsel indir" yerinde duruyor
   - Logo, sekme simgesi ve gelistiren imzasi sayfada
   ============================================================ */
(async () => {
  await new Promise(r=>setTimeout(r,80));
  const gec=[],kal=[]; const K=(a,s)=>(s?gec:kal).push(a);
  const fs = require('fs');

  // 1) Aylik rapor: verideki en dolu ayi sec, bir kisiyi elle say, karsilastir
  const haftaKeys = (await store.listKeys('week:')).sort();
  const sayim = {};
  for(const k of haftaKeys){
    const r = await store.get(k); if(!r || !r.value) continue;
    const wd = JSON.parse(r.value);
    for(const g in (wd.days || {})) sayim[g.slice(0,7)] = (sayim[g.slice(0,7)] || 0)
      + Object.values(wd.days[g].assignments || {}).filter(a => isWorking(a)).length;   // en cok vardiyali ay
  }
  const ay = Object.entries(sayim).sort((a,b) => b[1]-a[1])[0][0];
  const rap = await aylikRaporHesapla(ay);
  K('Aylik rapor: ' + ay + ' icin satir uretti (' + rap.satirlar.length + ' kisi)', rap.satirlar.length > 0);

  const kisi = rap.satirlar[0];
  let gun = 0, saat = 0, izinli = 0, pazar = 0;
  for(const k of haftaKeys){
    const wd = JSON.parse((await store.get(k)).value);
    for(const g in wd.days){
      if(!g.startsWith(ay)) continue;
      const a = wd.days[g].assignments[kisi.ad];
      if(!a) continue;
      if(isWorking(a)){ gun++; saat += (toMin(a.end)-toMin(a.start))/60; if(new Date(g+'T12:00').getDay()===0) pazar++; }
      else if(a.leave === 'IZINLI') izinli++;
    }
  }
  K('Aylik rapor: elle sayimla ayni (gun, saat, Pazar, izinli)',
    kisi.gun === gun && kisi.saat === Math.round(saat*10)/10 && kisi.pazar === pazar && kisi.izinli === izinli);
  K('Aylik rapor: ay disindaki gunler sayilmaz (gun <= ayin gun sayisi)', rap.satirlar.every(s => s.gun + s.izinli + s.yillik + s.borc <= rap.gunSayisi));
  const bos = await aylikRaporHesapla('2031-02');
  K('Aylik rapor: verisi olmayan ay bos, tum gunler "cizelge yok"', bos.satirlar.length === 0 && bos.bosGun === 28);

  const csv = aylikRaporCsv({satirlar:[{ad:'Kisi X', gun:5, saat:47.5, pazar:1, kapanis:2, izinli:1, yillik:0, borc:0}]});
  K('Excel: BOM + ; ayrac + virgullu ondalik', csv.charCodeAt(0) === 0xFEFF && /Kisi X;5;47,5;1;2;1;0;0/.test(csv));

  // 2) Yeni duzen tarihi
  const eski = JSON.parse(JSON.stringify(SHOP_HOURS));
  const t1 = '2031-03-10';
  const ok1 = yeniDuzenEkle(t1);
  K('Yeni duzen: secilen tarihle eklendi', ok1 && SHOP_HOURS.some(e => e.from === t1));
  const once = SHOP_HOURS.filter(e => !e.from || e.from < t1).sort((a,b)=>(a.from||'').localeCompare(b.from||'')).pop();
  K('Yeni duzen: o tarihte gecerli duzenin saatleriyle baslar',
    JSON.stringify(SHOP_HOURS.find(e => e.from === t1).days) === JSON.stringify(once.days));
  const adet = SHOP_HOURS.length;
  const ok2 = yeniDuzenEkle(t1);
  K('Yeni duzen: ayni tarihe ikinci duzen eklenmez', !ok2 && SHOP_HOURS.length === adet);
  K('Yeni duzen: tarihsiz eklenmez', !yeniDuzenEkle(''));
  dukkanSaatleriniUygula(eski);

  // 3) Kaynak kontrolleri
  const html = fs.readFileSync(process.env.APPDIR + '/index.html', 'utf8');
  const sh = fs.readFileSync(process.env.APPDIR + '/js/shop-hours.js', 'utf8');
  const png = fs.readFileSync(process.env.APPDIR + '/js/export-png.js', 'utf8');
  K('Yeni duzen kutusu var, eski "gelecek ayin 1i" kendiliginden atamasi kalkti',
    html.includes('id="yeniDuzenTarih"') && !/getMonth\(\) \+ 1, 1\)/.test(sh));
  K('Gorsel: "Gorsel indir" duruyor + "Gorseli kopyala" eklendi',
    html.includes('id="btnPng"') && html.includes('id="btnPngKopyala"') && /exportPng\('kopyala'\)/.test(html));
  K('Gorsel: kopyalama desteklenmezse indirmeye duser', /function gorseliPanoyaKopyala/.test(png) && /indir\(\); return Promise\.resolve\(false\)/.test(png));
  K('Logo + sekme simgesi + gelistiren imzasi',
    html.includes('src="img/petek-logo.png"') && html.includes('rel="icon"') && /Geliştiren<\/small><b>Hasan Akkaya/.test(html)
    && fs.existsSync(process.env.APPDIR + '/img/petek-logo.png') && fs.existsSync(process.env.APPDIR + '/img/favicon.png'));

  const rnd = fs.readFileSync(process.env.APPDIR + '/js/render.js', 'utf8');
  K('Izin hucresi cizgili: PNG + uygulama', /izinZeminiCiz\(ctx, colX\(i\), rowTop/.test(png) && /izin-hucre/.test(rnd) && /🌴 İzinli/.test(png));

  console.log('=== AYLIK RAPOR + YENI DUZEN + KOPYALA + LOGO TESTI ===');
  gec.forEach(x=>console.log('  [GECTI] '+x));
  kal.forEach(x=>console.log('  [KALDI] '+x));
  console.log('');
  console.log('  Sonuc: '+gec.length+' gecti, '+kal.length+' kaldi');
})();
