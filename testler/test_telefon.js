/* ============================================================
   EKRANA UYUM TESTI: PC'de sikisik cizelge, telefonda gun gun liste
   ============================================================ */
(async () => {
  await new Promise(r => setTimeout(r, 80));
  let gecen = 0, kalan = 0;
  const K = (ad, sart) => { if(sart){ gecen++; console.log('  [GECTI] ' + ad); } else { kalan++; console.log('  [KALDI] ' + ad); } };

  K('buyuk ekran + 13 kisi: rahat duzen', cizelgeSikisikMi(1804, 13) === false);
  K('1536 ekran + 13 kisi: sikisik', cizelgeSikisikMi(1440, 13) === true);
  K('1366 ekran + 6 kisi: rahat', cizelgeSikisikMi(1290, 6) === false);
  K('gizli sekmede (genislik 0) karar vermez', cizelgeSikisikMi(0, 13) === false);

  const g = ['2027-01-04', '2027-01-05', '2027-01-06'];
  K('bugun bu haftadaysa bugun acilir', listeGunuSec(g, null, '2027-01-05') === '2027-01-05');
  K('baska haftada Pazartesi acilir', listeGunuSec(g, '2026-12-30', '2026-12-30') === '2027-01-04');
  K('secilen gun korunur', listeGunuSec(g, '2027-01-06', '2027-01-05') === '2027-01-06');

  const kisi = ['A', 'B', 'C', 'D'].map(name => ({name}));
  const at = {A: {leave: 'IZINLI'}, B: {leave: 'NONE'}, C: {leave: 'NONE', start: '09:00', end: '17:30', zone: 'KASA'}, D: {leave: 'NONE', start: '10:00', end: '18:30', zone: 'DEPO'}};
  K('calisanlar once, izinli sonra, bos en sonda', listeSirasi(kisi, at).map(p => p.name).join('') === 'CDAB');

  console.log(`\n  Sonuc: ${gecen} gecti, ${kalan} kaldi`);
  if(kalan) process.exitCode = 1;
})();
