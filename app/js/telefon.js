/* =====================================================================
   EKRANA UYUM (25 Aralık 2026)
   1) PC: çizelgede kişi başına düşen yer daralınca tablo "sıkı" düzene
      geçer (boşluklar azalır, yazı okunur kalır). Ayar yok, kendiliğinden.
   2) Telefon: çizelgenin üstünde GÜN GÜN liste. Bir güne basılır, o gün
      kim, kaçta, hangi bölümde alt alta görünür. Haftanın tamamı altta durur.
   Görünüm kuralları css/petek.css'te.
===================================================================== */
const RAHAT_SUTUN = 104;      // kişi başına bu kadar piksel varsa sıkıştırmaya gerek yok
const YAN_SUTUNLAR = 274;     // gün + akşam sorumlusu sütunu

function cizelgeSikisikMi(genislik, kisi){
  return genislik > 0 && kisi > 0 && (genislik - YAN_SUTUNLAR) / kisi < RAHAT_SUTUN;
}
function cizelgeSigdir(){
  const t = document.getElementById('gridTable');
  if(!t || !t.parentElement || !t.parentElement.clientWidth) return;
  t.classList.toggle('sikisik', cizelgeSikisikMi(t.parentElement.clientWidth, ROSTER.length));
}
// Pencere boyu değişince ve Çizelge sekmesine dönülünce de çalışır
if(typeof ResizeObserver !== 'undefined'){
  const kutu = document.getElementById('gridTable');
  if(kutu && kutu.parentElement) new ResizeObserver(cizelgeSigdir).observe(kutu.parentElement);
}

// Telefonda "kopyala" yerine paylaşma penceresi açılır (js/export-png.js), düğmenin adı da onu söylesin
if(telefondaPaylasilirMi()){
  const d = document.getElementById('btnPngKopyala');
  if(d){ d.textContent = '📤 Görseli gönder'; d.title = 'WhatsApp, Fotoğraflar gibi uygulamalara gönderir'; }
}

let listeGunu = null;         // 'YYYY-MM-DD'

// Bugün bu haftadaysa bugün, değilse Pazartesi. Aynı haftada kalındıkça seçilen gün korunur.
function listeGunuSec(gunler, secili, bugun){
  if(gunler.includes(secili)) return secili;
  return gunler.includes(bugun) ? bugun : gunler[0];
}
// Önce çalışanlar, sonra izinliler, en sonda boş hücreler. Kendi içlerinde çizelgedeki sıra.
function listeSirasi(kisiler, atamalar){
  const sira = a => isWorking(a) ? 0 : (a && a.leave && a.leave !== 'NONE') ? 1 : 2;
  return kisiler.map((p, i) => ({p, i, s: sira(atamalar[p.name])}))
    .sort((a, b) => a.s - b.s || a.i - b.i).map(x => x.p);
}

function renderGunListesi(){
  const el = document.getElementById('gunListesi');
  if(!el || !weekData) return;
  const tarihler = [...Array(7)].map((_, i) => addDays(currentMonday, i));
  const gunler = tarihler.map(fmtDate), bugun = fmtDate(new Date());
  listeGunu = listeGunuSec(gunler, listeGunu, bugun);
  const gi = gunler.indexOf(listeGunu), gun = weekData.days[listeGunu], saat = operatingHours(tarihler[gi]);

  el.innerHTML = `
    <div class="gl-gunler">${gunler.map((g, i) => `
      <button data-gun="${g}" class="${g === listeGunu ? 'secili' : ''}${g === bugun ? ' bugun' : ''}" aria-pressed="${g === listeGunu}">
        ${DAY_NAMES[i].slice(0, 3)}<b>${tarihler[i].getDate()}</b></button>`).join('')}</div>
    <div class="gl-ust">
      <b>${DAY_NAMES[gi]}${listeGunu === bugun ? ' (bugün)' : ''}</b>
      <button class="gl-saat" title="Güne özel dükkân saati">🕘 ${saat.open}–${saat.close}</button>
    </div>
    <label class="gl-sorumlu">Akşam sorumlusu
      <select><option value="">yok</option>${SUP_POOL.map(p => `<option value="${p.name}">${p.name}</option>`).join('')}</select>
    </label>
    ${listeSirasi(ROSTER, gun.assignments).map(p => `
      <button class="gl-kisi" data-name="${p.name}"><span class="gl-ad">${p.name}</span><span class="gl-ic">${cellContent(gun.assignments[p.name])}</span></button>`).join('')}
    <h3 class="gl-hafta">📆 Haftanın tamamı <small>(yana kaydır)</small></h3>`;

  el.querySelectorAll('[data-gun]').forEach(b => b.addEventListener('click', () => { listeGunu = b.dataset.gun; renderGunListesi(); }));
  el.querySelectorAll('.gl-kisi').forEach(b => b.addEventListener('click', () => openEditor(listeGunu, b.dataset.name)));
  el.querySelectorAll('.gl-saat').forEach(b => b.addEventListener('click', () => openDayHours(listeGunu)));
  // Akşam sorumlusu: tablodaki seçim kutusunu değiştirir, kural (elle atandı, geri al, kayıt) tek yerde kalır
  el.querySelectorAll('.gl-sorumlu select').forEach(s => {
    s.value = gun.sup || '';
    s.addEventListener('change', () => {
      const asil = document.querySelector(`#gridTable td.supcell select[data-date="${listeGunu}"]`);
      asil.value = s.value;
      asil.dispatchEvent(new Event('change'));
    });
  });
}
