/* =====================================================================
   ÖZET KUTULARI (25 Aralık 2026)
   Çizelgenin üstünde üç kutu: boş kalan saat (bakılan hafta),
   bugün izinli olanlar ve bu akşamın sorumlusu.
   Başka haftaya geçilince son iki kutu yine BUGÜNÜ gösterir.
===================================================================== */
let ozetBugun = null;         // {tarih, izinli:[ad], sorumlu}, bugünün haftası ekrandayken yenilenir

// "10:00–13:30" aralıklarının toplamı, saat olarak
function bosSaatToplami(sorunlar){
  return sorunlar.filter(s => s.tur === 'açık').reduce((t, s) => {
    const [bas, bit] = s.aralik.split('–');
    return t + (toMin(bit) - toMin(bas)) / 60;
  }, 0);
}

function ozetBugunOku(tarih){
  const gun = weekData.days[tarih];
  if(gun) ozetBugun = {
    tarih, sorumlu: gun.sup || null, dolu: gunDoluMu(tarih),
    izinli: ROSTER.filter(p => { const a = gun.assignments[p.name]; return a && a.leave && a.leave !== 'NONE'; }).map(p => p.name)
  };
  return ozetBugun && ozetBugun.tarih === tarih ? ozetBugun : null;
}

function renderOzet(sorunlar, bosHafta){
  const el = document.getElementById('ozetKutulari');
  if(!el || !weekData) return;
  const simdi = new Date(), b = ozetBugunOku(fmtDate(simdi));
  const acik = sorunlar.filter(s => s.tur === 'açık'), saat = bosSaatToplami(sorunlar);
  const kutu = (baslik, buyuk, kucuk, uyari) => `<div class="oz${uyari ? ' uyari' : ''}"><span>${baslik}</span><b>${buyuk}</b><small>${kucuk}</small></div>`;
  const ilk = acik.length ? acik[0].metin.replace(' arası boş', '') + (acik.length > 1 ? ` ve ${acik.length - 1} yer daha` : '') : '';
  el.innerHTML =
    (bosHafta ? kutu('Bu haftada boş kalan', '-', 'Hafta henüz boş')
      : kutu('Bu haftada boş kalan', saat ? `${String(saat).replace('.', ',')} saat` : 'Yok', ilk || 'Her bölümde biri var', saat > 0))
    + kutu('Bugün izinli', !b || !b.dolu ? '-' : b.izinli.length ? `${b.izinli.length} kişi` : 'Yok', b && b.dolu ? b.izinli.join(', ') : 'Bugün henüz doldurulmamış')
    + kutu('Bu akşamın sorumlusu', b && b.sorumlu ? b.sorumlu : '-',
        `${DAY_NAMES[(simdi.getDay() + 6) % 7]}, ${simdi.getDate()} ${AY_ADLARI[simdi.getMonth()]}`);
}
