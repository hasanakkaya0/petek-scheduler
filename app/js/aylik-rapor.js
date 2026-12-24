/* =====================================================================
   AYLIK SAAT RAPORU (Sayaçlar sekmesi)
   Seçilen ay için kişi başına: çalıştığı gün, toplam saat, Pazar,
   kapanış, izinli / yıllık izin / borç izni günleri. Elle saat saymanın
   yerine geçer. Gün bazında sayılır: ay sınırındaki hafta iki aya bölünür.
   "Excel'e indir" CSV verir (Türkçe Excel için ; ayraçlı, virgüllü ondalık).

   NOT: Bu dosya index.html ana kodundan ÖNCE yüklenir.
===================================================================== */

let aylikRaporAy = null;   // 'YYYY-MM'; null = içinde bulunulan ay

function aylikRaporVarsayilanAy(){
  const b = new Date();
  return `${b.getFullYear()}-${String(b.getMonth() + 1).padStart(2, '0')}`;
}

// Ayın günlerini, kayıtlı haftalardan okuyup kişi başına sayar.
// Dönen: {satirlar:[{ad, gun, saat, pazar, kapanis, izinli, yillik, borc}], bosGun, gunSayisi}
async function aylikRaporHesapla(ay){
  const [y, m] = ay.split('-').map(Number);
  const ilk = new Date(y, m - 1, 1), son = new Date(y, m, 0);
  const gunSayisi = son.getDate();
  const haftaOnbellek = {};
  const curKey = 'week:' + fmtDate(currentMonday);
  const haftayiAl = async (pzt) => {
    const k = 'week:' + fmtDate(pzt);
    if(k in haftaOnbellek) return haftaOnbellek[k];
    let wd = null;
    if(k === curKey && weekData) wd = weekData;               // ekrandaki hafta kayıttan daha taze
    else {
      const r = await store.get(k);
      if(r && r.value){ try{ wd = JSON.parse(r.value); }catch(e){ wd = null; } }
    }
    return (haftaOnbellek[k] = wd);
  };
  const say = {};
  let bosGun = 0;
  for(let g = 1; g <= gunSayisi; g++){
    const d = new Date(y, m - 1, g);
    const pzt = addDays(d, -((d.getDay() + 6) % 7));
    const wd = await haftayiAl(pzt);
    const gun = wd && wd.days ? wd.days[fmtDate(d)] : null;
    const atamalar = (gun && gun.assignments) || {};
    let calisanVar = false;
    const oh = (gun && gun.customHours && gun.customHours.open && gun.customHours.close) ? gun.customHours : dowDefaultHours(d);
    for(const ad in atamalar){
      const a = atamalar[ad];
      if(!a) continue;
      const s = say[ad] || (say[ad] = {ad, gun:0, saat:0, pazar:0, kapanis:0, izinli:0, yillik:0, borc:0, rapor:0});
      if(isWorking(a)){
        calisanVar = true;
        s.gun++;
        s.saat += (toMin(a.end) - toMin(a.start)) / 60;
        if(d.getDay() === 0) s.pazar++;
        if(toMin(a.end) >= toMin(oh.close)) s.kapanis++;
      }
      else if(a.leave === 'IZINLI') s.izinli++;
      else if(a.leave === 'YILLIK') s.yillik++;
      else if(a.leave === 'BORC') s.borc++;
      else if(a.leave === 'RAPOR') s.rapor++;
    }
    if(!calisanVar) bosGun++;
  }
  // Kişi ayarlarındaki sıra; ayda hiç kaydı olmayan çıkmaz
  const sira = (typeof PEOPLE !== 'undefined' ? PEOPLE : []).map(p => p.name);
  const satirlar = Object.values(say)
    .filter(s => s.gun || s.izinli || s.yillik || s.borc || s.rapor)
    .sort((a, b) => {
      const ia = sira.indexOf(a.ad), ib = sira.indexOf(b.ad);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    });
  satirlar.forEach(s => { s.saat = Math.round(s.saat * 10) / 10; });
  return {satirlar, bosGun, gunSayisi};
}

const AY_ADLARI = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const sayiTr = n => String(n).replace('.', ',');
let aylikRaporSon = null;
let aylikRaporMesgul = false, aylikRaporBekliyor = false;

async function renderAylikRapor(){
  const t = document.getElementById('aylikRaporTable');
  if(!t) return;
  if(aylikRaporMesgul){ aylikRaporBekliyor = true; return; }
  aylikRaporMesgul = true;
  try{
    do {
      aylikRaporBekliyor = false;
      const ay = aylikRaporAy || aylikRaporVarsayilanAy();
      const sec = document.getElementById('aylikRaporAy');
      if(sec && !sec.value) sec.value = ay;
      let r;
      try{ r = await aylikRaporHesapla(ay); }catch(e){ t.innerHTML = ''; continue; }
      aylikRaporSon = {ay, ...r};
      const top = k => r.satirlar.reduce((s, x) => s + x[k], 0);
      const hucre = v => `<td class="pcell">${v}</td>`;
      t.innerHTML = `<thead><tr>
          <th class="corner">Personel</th><th>Çalıştığı gün</th><th>Toplam saat</th><th>Pazar</th>
          <th>Kapanış</th><th>🌴 İzinli</th><th>🏖 Yıllık izin</th><th>⏳ Borç izni</th><th>🩺 Raporlu</th>
        </tr></thead><tbody>` +
        r.satirlar.map(s => `<tr><td class="pcell"><b>${s.ad}</b></td>` +
          hucre(s.gun) + hucre(`<b>${sayiTr(s.saat)}</b>`) + hucre(s.pazar) + hucre(s.kapanis) +
          hucre(s.izinli) + hucre(s.yillik) + hucre(s.borc) + hucre(s.rapor) + `</tr>`).join('') +
        (r.satirlar.length ? '' : `<tr><td class="pcell" colspan="9">Bu ay için kayıtlı çizelge yok.</td></tr>`) +
        `</tbody>`;
      const ozet = document.getElementById('aylikRaporOzet');
      if(ozet){
        const [y, m] = ay.split('-').map(Number);
        ozet.textContent = `${AY_ADLARI[m - 1]} ${y}: toplam ${sayiTr(Math.round(top('saat') * 10) / 10)} saat`
          + (r.bosGun ? ` · ${r.bosGun} günün çizelgesi henüz yok (o günler sayılmadı)` : '');
      }
    } while(aylikRaporBekliyor);
  } finally {
    aylikRaporMesgul = false;
  }
}

// Excel'e indir: Türkçe Excel ; ayraçlı ve virgüllü ondalık bekler, BOM ile Türkçe harfler bozulmaz
function aylikRaporCsv(rapor){
  const bas = ['Personel','Çalıştığı gün','Toplam saat','Pazar','Kapanış','İzinli','Yıllık izin','Borç izni','Raporlu'];
  const satir = s => [s.ad, s.gun, sayiTr(s.saat), s.pazar, s.kapanis, s.izinli, s.yillik, s.borc, s.rapor || 0]
    .map(v => /[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(';');
  return '﻿' + [bas.join(';'), ...rapor.satirlar.map(satir)].join('\r\n');
}

function aylikRaporIndir(){
  if(!aylikRaporSon){ alert('Önce raporun yüklenmesini bekle.'); return; }
  const blob = new Blob([aylikRaporCsv(aylikRaporSon)], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `petek_aylik_saat_${aylikRaporSon.ay}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

document.getElementById('aylikRaporAy').addEventListener('change', (e) => {
  aylikRaporAy = e.target.value || null;
  renderAylikRapor();
});
document.getElementById('aylikRaporIndir').addEventListener('click', aylikRaporIndir);
