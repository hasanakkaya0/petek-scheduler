/* ============================================================
   GORUNUM TESTI: Petek
   Yeni stil ayri dosyada durur ve yalniz data-gorunum="petek" iken
   calisir, boylece tek satirla eski gorunume donulebilir.
   ============================================================ */
(async () => {
  await new Promise(r => setTimeout(r, 80));
  let gecen = 0, kalan = 0;
  const K = (ad, sart) => { if(sart){ gecen++; console.log('  [GECTI] ' + ad); } else { kalan++; console.log('  [KALDI] ' + ad); } };
  const fs = require('fs'), path = require('path'), oku = f => fs.readFileSync(path.join(process.env.APPDIR, f), 'utf8');

  const css = oku('css/petek.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const secici = [...css.matchAll(/([^{}]+)\{/g)].map(m => m[1].trim()).filter(s => !s.startsWith('@'));
  const disari = secici.filter(s => !s.split(/,\s*(?=:root)/).every(x => x.startsWith(':root[data-gorunum="petek"]')));
  K(`petek.css kurallari yalniz Petek'te calisir (${secici.length} kural)` + disari.join(' | '), secici.length > 30 && disari.length === 0);
  const kucuk = [...css.matchAll(/[{;]\s*font-size:([\d.]+)px/g)].map(m => Number(m[1])).filter(x => x < 12);
  K('12 pikselden kucuk yazi tanimi yok', kucuk.length === 0);

  const idx = oku('index.html');
  K('sayfa Petek gorunumuyle acilir', /<html[^>]*data-gorunum="petek"/.test(idx));
  K('petek.css styles.css\'ten sonra yuklenir', idx.indexOf('css/petek.css') > idx.indexOf('css/styles.css') && idx.indexOf('css/styles.css') > 0);
  K('imza bir tane ve ust kisimda', (idx.match(/class="imza"/g) || []).length === 1 && idx.indexOf('class="imza"') < idx.indexOf('</header>'));
  console.log(`\n  Sonuc: ${gecen} gecti, ${kalan} kaldi`);
  if(kalan) process.exitCode = 1;
})();
