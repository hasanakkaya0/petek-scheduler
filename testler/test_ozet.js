/* ============================================================
   OZET KUTULARI TESTI: bos saat, bugun izinli, aksam sorumlusu
   ============================================================ */
(async () => {
  await new Promise(r => setTimeout(r, 80));
  let gecen = 0, kalan = 0;
  const K = (ad, sart) => { if(sart){ gecen++; console.log('  [GECTI] ' + ad); } else { kalan++; console.log('  [KALDI] ' + ad); } };

  const acik = aralik => ({tur: 'açık', aralik, metin: `Salı: Kasa ${aralik} arası boş`});
  K('bos saatler toplanir, baska sorunlar sayilmaz', bosSaatToplami([acik('09:00–10:00'), acik('18:30–20:00'), {tur: 'izin', metin: 'x'}]) === 2.5);
  K('sorun yoksa sifir', bosSaatToplami([]) === 0);

  const kutu = {innerHTML: ''}, eski = document.getElementById.bind(document);
  document.getElementById = id => id === 'ozetKutulari' ? kutu : eski(id);
  const bugun = fmtDate(new Date());
  currentMonday = mondayOf(new Date()); weekData = emptyWeek();
  renderOzet([], true);
  K('bos haftada yaniltici sayi yok', /Hafta henüz boş/.test(kutu.innerHTML) && /henüz doldurulmamış/.test(kutu.innerHTML) && !/Yok/.test(kutu.innerHTML));

  const [a, b, c] = ROSTER.map(p => p.name), at = weekData.days[bugun].assignments;
  Object.assign(at[a], {leave: 'NONE', start: '09:00', end: '18:00', zone: 'KASA'});
  at[b].leave = 'IZINLI'; at[c].leave = 'RAPOR'; weekData.days[bugun].sup = a;
  renderOzet([acik('09:00–10:00'), acik('18:30–20:00')], false);
  K('bos saat ve ilk yer yazar', kutu.innerHTML.includes('2,5 saat') && kutu.innerHTML.includes('Salı: Kasa 09:00–10:00 ve 1 yer daha'));
  K('bugun izinliler ve raporlu sayilir', kutu.innerHTML.includes('2 kişi') && kutu.innerHTML.includes(`${b}, ${c}`));
  K('aksam sorumlusu yazar', kutu.innerHTML.includes(`<b>${a}</b>`));

  currentMonday = addDays(currentMonday, 7); weekData = emptyWeek();
  renderOzet([], true);
  K('baska haftada da bugunu gosterir', kutu.innerHTML.includes('2 kişi') && kutu.innerHTML.includes(`<b>${a}</b>`));

  console.log(`\n  Sonuc: ${gecen} gecti, ${kalan} kaldi`);
  if(kalan) process.exitCode = 1;
})();
