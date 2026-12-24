/* =====================================================================
   FAZLA MESAİ (1 Ocak 2027'den itibaren)
   Eski Borç/Alacak hesabının (9/10 saatlik günlük kota) yerini alır.

   KURAL (ay toplamı, hafta hafta BAKILMAZ):
     normal saat = (ayın günü - haftalık izin - kapalı gün) × günlük saat
     fark        = çalıştığı saat + (yıllık izin + rapor) × günlük saat - normal saat + elle düzeltme
     net         = fark + önceki aydan gelen eksi
     net > 0 ise mesai olarak ödenir, net < 0 ise eksi olarak sonraki aya geçer.
     Artı devretmez (o ay ödenir). Maaşa hiç karışmaz.

   İZİN GÜNLERİ:
     - Haftalık izin ayda 4 ya da 5 gün normaldir (28 günlük ayda 4), hangi haftada
       kullanıldığı önemsizdir. Fazlası normal saatten düşmez, yani mesaiyi azaltır.
     - 4'ten az izin yaptıysa hakkı yine 4 sayılır. Eksik kalanı önce yıllık izin / rapor
       günleri doldurur (uzun izinde haftalık izin ayrıca yazılmaz), yoksa çalıştığı gün mesaidir.
     - Borç izni ne çalışma ne haktır: kendiliğinden mesaiden düşer.
     - Kimsenin çalışmadığı, izin yazılmış gün "dükkân kapalı" sayılır, kimseyi etkilemez.
     - Ayın her günü yazılı olmayan kişi (ay ortasında giren/çıkan) hesaplanmaz.

   Ücret koda YAZILMAZ (depo herkese açık), Ayarlar'dan girilir ve bulutta durur.
   NOT: Bu dosya index.html ana kodundan ÖNCE yüklenir.
===================================================================== */
const MESAI_BASLANGIC = '2027-01';                    // ilk ay
const MESAI_BASLANGIC_GUN = MESAI_BASLANGIC + '-01';  // eski sayaç bu günden öncesini sayar
const MESAI_AYLAR = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

// kurallar: [{from:'YYYY-MM', gunluk, ucret}]  duzeltmeler: [{id, ay, name, saat, not, ts}]
// odenen: {'YYYY-MM': {ts, gunluk, ucret, satirlar:[...]}} (rakamlar sabitlenir)
let mesaiAyar = mesaiVarsayilan();
function mesaiVarsayilan(){
  return {kurallar: [{from: MESAI_BASLANGIC, gunluk: 8.5, ucret: null}], duzeltmeler: [], odenen: {}};
}

const mYuvarla = n => Math.round((n + Number.EPSILON) * 100) / 100 || 0;
const mSaat = n => String(mYuvarla(n)).replace('.', ',');
const mFark = n => (mYuvarla(n) > 0 ? '+' : '') + mSaat(n);
const mTL = n => mYuvarla(n).toLocaleString('tr-TR') + ' TL';
const mesaiAyAdi = ay => MESAI_AYLAR[Number(ay.slice(5)) - 1] + ' ' + ay.slice(0, 4);
const mesaiAyKey = d => fmtDate(d).slice(0, 7);
function mesaiAyEkle(ay, n){
  const [y, m] = ay.split('-').map(Number);
  return mesaiAyKey(new Date(y, m - 1 + n, 1));
}
const mesaiGunSayisi = ay => { const [y, m] = ay.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const mesaiOdemeGunu = ay => '5 ' + mesaiAyAdi(mesaiAyEkle(ay, 1));

// Kayıttan gelen ayarı doğrular; bozuksa null (eldeki korunur)
function mesaiDogrula(m){
  if(!m || !Array.isArray(m.kurallar)) return null;
  const kurallar = m.kurallar.filter(k => k && /^\d{4}-\d{2}$/.test(k.from) && Number(k.gunluk) > 0)
    .map(k => ({from: k.from, gunluk: Number(k.gunluk), ucret: Number(k.ucret) > 0 ? Number(k.ucret) : null}))
    .sort((a, b) => a.from.localeCompare(b.from));
  if(!kurallar.length || kurallar[0].from > MESAI_BASLANGIC) return null;
  return {kurallar, duzeltmeler: Array.isArray(m.duzeltmeler) ? m.duzeltmeler.slice() : [],
    odenen: (m.odenen && typeof m.odenen === 'object') ? Object.assign({}, m.odenen) : {}};
}
function mesaiKurali(ay){
  let k = mesaiAyar.kurallar[0];
  mesaiAyar.kurallar.forEach(x => { if(x.from <= ay) k = x; });
  return k;
}

// Hafta hangi aya bakıyor? Günlerinin çoğu hangi aydaysa (Perşembe'nin ayı).
const mesaiHaftaAyi = pzt => mesaiAyKey(addDays(pzt, 3));
const mesaiDonemiMi = pzt => mesaiHaftaAyi(pzt) >= MESAI_BASLANGIC;

/* ---------- HESAP ---------- */
// Kayıtlı haftaları bir hesap boyunca tek kez okur
function mesaiHaftaOkuyucu(){
  const bellek = {}, curKey = 'week:' + fmtDate(currentMonday);
  return async gun => {
    const k = 'week:' + fmtDate(mondayOf(gun));
    if(!(k in bellek)){
      bellek[k] = null;
      if(k === curKey && weekData) bellek[k] = weekData;      // ekrandaki hafta kayıttan daha taze
      else {
        const r = await store.get(k);
        if(r && r.value){ try{ bellek[k] = JSON.parse(r.value); }catch(e){ /* bozuk hafta: yok say */ } }
      }
    }
    const g = bellek[k] && bellek[k].days && bellek[k].days[fmtDate(gun)];
    return (g && g.assignments) || {};
  };
}

// Ayın günlerini kişi başına sayar (yorum yok, ham sayım)
async function mesaiAySay(ay, oku){
  const [y, m] = ay.split('-').map(Number), gunSayisi = mesaiGunSayisi(ay);
  const kisiler = {};
  let bosGun = 0;
  for(let g = 1; g <= gunSayisi; g++){
    const asg = await oku(new Date(y, m - 1, g));
    const dolu = Object.keys(asg).filter(ad => isWorking(asg[ad]) || isOffLeave(asg[ad]));
    if(!dolu.length){ bosGun++; continue; }
    const kapali = !dolu.some(ad => isWorking(asg[ad]));
    dolu.forEach(ad => {
      const a = asg[ad];
      const s = kisiler[ad] || (kisiler[ad] = {gun:0, saat:0, izinli:0, yillik:0, rapor:0, borc:0, kapali:0, kayit:0});
      s.kayit++;
      if(isWorking(a)){ s.gun++; s.saat += (toMin(a.end) - toMin(a.start)) / 60; }
      else if(a.leave === 'YILLIK') s.yillik++;
      else if(a.leave === 'RAPOR') s.rapor++;
      else if(a.leave === 'BORC') s.borc++;
      else if(kapali) s.kapali++;
      else s.izinli++;
    });
  }
  return {kisiler, gunSayisi, bosGun};
}

/* Bir kişinin ay farkı (elle düzeltme ve devir HARİÇ).
   bosGun > 0 ise ay henüz tamamlanmamıştır: yazılı günler üzerinden "şu ana kadar" hesaplanır. */
function mesaiKisiHesabi(s, gunSayisi, bosGun, gunluk){
  const tamAy = bosGun === 0;
  const eksikGun = gunSayisi - bosGun - s.kayit;      // çizelgesi olan günlerden kaçı bu kişide boş
  let izin = Math.min(s.izinli, gunSayisi <= 28 ? 4 : 5), hak = s.yillik + s.rapor;
  if(tamAy && izin < 4){ hak -= Math.min(4 - izin, hak); izin = 4; }
  const normal = (s.kayit - s.kapali - izin) * gunluk;
  const sayilan = s.saat + hak * gunluk;
  return {eksikGun, izin, normal: mYuvarla(normal), sayilan: mYuvarla(sayilan), fark: mYuvarla(sayilan - normal)};
}

const mesaiDuzeltmeToplami = (ay, ad) =>
  mYuvarla(mesaiAyar.duzeltmeler.filter(d => d.ay === ay && d.name === ad).reduce((t, d) => t + (Number(d.saat) || 0), 0));

// Bir ayın satırları. devir: {ad: önceki aydan gelen eksi (<= 0)}
function mesaiAySatirlari(ay, sayim, devir){
  const kural = mesaiKurali(ay);
  const adlar = new Set(Object.keys(sayim.kisiler).filter(ad => {
    const s = sayim.kisiler[ad];
    return s.gun || s.yillik || s.rapor || s.borc;     // bütün ay izinli görünen kişi çalışmıyor demektir
  }));
  mesaiAyar.duzeltmeler.forEach(d => { if(d.ay === ay) adlar.add(d.name); });
  Object.keys(devir).forEach(ad => {                   // ayrılmış kişinin eksisi sonsuza kadar taşınmasın
    const p = PEOPLE.find(x => x.name === ad);
    if(devir[ad] < 0 && p && !p.endWeek) adlar.add(ad);
  });
  const sira = PEOPLE.map(p => p.name);
  const yer = ad => { const i = sira.indexOf(ad); return i < 0 ? 999 : i; };
  return [...adlar].filter(ad => sira.includes(ad)).sort((a, b) => yer(a) - yer(b)).map(ad => {
    const s = sayim.kisiler[ad] || {gun:0, saat:0, izinli:0, yillik:0, rapor:0, borc:0, kapali:0, kayit:0};
    const h = mesaiKisiHesabi(s, sayim.gunSayisi, sayim.bosGun, kural.gunluk);
    const tamDegil = h.eksikGun > 0;                   // hesabı patron yapar, yalnız elle düzeltme işler
    const duzeltme = mesaiDuzeltmeToplami(ay, ad);
    const onceki = mYuvarla(devir[ad] || 0);
    const fark = mYuvarla((tamDegil ? 0 : h.fark) + duzeltme);
    const net = mYuvarla(onceki + fark);
    const mesai = Math.max(0, net);
    return Object.assign({ad}, s, {saat: mYuvarla(s.saat)}, h, {tamDegil, duzeltme, onceki, fark, mesai,
      tutar: kural.ucret ? mYuvarla(mesai * kural.ucret) : null, sonraki: Math.min(0, net)});
  });
}

/* Seçilen ayı, 1 Ocak 2027'den başlayıp ay ay eksileri taşıyarak hesaplar.
   Ödenmiş ayın rakamları kayıttan gelir: çizelge sonradan değişse de oynamaz. */
async function mesaiHesapla(ay, okuyucu){
  const oku = okuyucu || mesaiHaftaOkuyucu();
  let devir = {}, sonuc = null, acikOnceki = null;
  for(let a = MESAI_BASLANGIC; a <= ay; a = mesaiAyEkle(a, 1)){
    const sayim = await mesaiAySay(a, oku);
    const canli = mesaiAySatirlari(a, sayim, devir);
    const odenen = mesaiAyar.odenen[a];
    const satirlar = odenen ? odenen.satirlar : canli;
    const kural = odenen ? {gunluk: odenen.gunluk, ucret: odenen.ucret} : mesaiKurali(a);
    const bitti = fmtDate(new Date()).slice(0, 7) > a;
    sonuc = {ay: a, kural, satirlar, gunSayisi: sayim.gunSayisi, bosGun: sayim.bosGun, acikOnceki,
      durum: odenen ? 'odendi' : (bitti && !sayim.bosGun ? 'kapandi' : 'devam'),
      odemeZamani: odenen ? odenen.ts : null,
      sonraDegisti: !!odenen && canli.some(c => { const o = satirlar.find(x => x.ad === c.ad); return !o || o.mesai !== c.mesai || o.sonraki !== c.sonraki; }),
      toplamMesai: mYuvarla(satirlar.reduce((t, x) => t + x.mesai, 0)),
      toplamTutar: kural.ucret ? mYuvarla(satirlar.reduce((t, x) => t + (x.tutar || 0), 0)) : null};
    if(!odenen && sayim.bosGun){ acikOnceki = acikOnceki || a; continue; }   // tamamlanmamış ay eksi üretmez, gelen eksi aynen geçer
    const yeni = {};
    satirlar.forEach(x => { if(x.sonraki < 0) yeni[x.ad] = x.sonraki; });
    devir = yeni;
  }
  return sonuc;
}

/* ---------- KİŞİ ADI İŞLEMLERİ (ad değiştirme, birleştirme, tamamen silme) ---------- */
function mesaiAdDegistir(eski, yeni){
  mesaiAyar.duzeltmeler.forEach(d => { if(d.name === eski) d.name = yeni; });
  Object.values(mesaiAyar.odenen).forEach(o => {
    const e = o.satirlar.find(x => x.ad === eski), y = o.satirlar.find(x => x.ad === yeni);
    if(!e || eski === yeni) return;
    if(!y){ e.ad = yeni; return; }
    Object.keys(e).forEach(k => { if(typeof e[k] === 'number') y[k] = mYuvarla((y[k] || 0) + e[k]); });
    o.satirlar = o.satirlar.filter(x => x !== e);
  });
}
function mesaiKisiSil(ad){
  mesaiAyar.duzeltmeler = mesaiAyar.duzeltmeler.filter(d => d.name !== ad);
  Object.values(mesaiAyar.odenen).forEach(o => { o.satirlar = o.satirlar.filter(x => x.ad !== ad); });
}

/* ---------- PANEL (Sayaçlar sekmesi) ---------- */
let mesaiAy = null;        // seçili ay, null = kendiliğinden
let mesaiSon = null;       // ekrandaki sonuç (Excel ve Ödendi bunu kullanır)
let mesaiMesgul = false, mesaiBekliyor = false;

// Ayın ilk 10 günü ödeme zamanıdır: geçen ay ödenmediyse o açılır
function mesaiAcilisAyi(){
  const bugun = new Date(), bu = mesaiAyKey(bugun), gecen = mesaiAyEkle(bu, -1);
  if(bu <= MESAI_BASLANGIC) return MESAI_BASLANGIC;
  return (bugun.getDate() <= 10 && !mesaiAyar.odenen[gecen]) ? gecen : bu;
}

function mesaiIzinMetni(x){
  const p = [];
  if(x.izinli) p.push(`🌴 ${x.izinli}`);
  if(x.yillik) p.push(`🏖 ${x.yillik}`);
  if(x.rapor) p.push(`🩺 ${x.rapor}`);
  if(x.borc) p.push(`⏳ ${x.borc}`);
  if(x.kapali) p.push(`kapalı ${x.kapali}`);
  return p.join(' · ') || '-';
}
const mesaiSinif = n => n > 0 ? 'pos' : (n < 0 ? 'neg' : 'zero');
const mesaiKacis = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

function mesaiTabloHtml(r){
  const h = v => `<td class="pcell">${v}</td>`;
  const et = n => `<span class="baltag ${mesaiSinif(n)}">${mFark(n)}</span>`;
  const govde = r.satirlar.map(x => `<tr><td class="pcell"><b>${x.ad}</b></td>`
    + h(`${x.gun} gün · <b>${mSaat(x.saat)}</b> sa`) + h(mesaiIzinMetni(x))
    + (x.tamDegil
      ? `<td class="pcell" colspan="2">tam ay değil (${x.eksikGun} gün boş), elle hesaplanır${x.duzeltme ? `, elle: ${et(x.duzeltme)}` : ''}</td>`
      : h(mSaat(x.normal)) + h(et(x.fark) + (x.duzeltme ? `<div class="mesai-kucuk">elle ${mFark(x.duzeltme)} dahil</div>` : '')))
    + h(x.onceki ? et(x.onceki) : '-') + h(`<b>${mSaat(x.mesai)} sa</b>`)
    + h(x.tutar == null ? '-' : `<b>${mTL(x.tutar)}</b>`) + h(x.sonraki ? et(x.sonraki) : '-') + '</tr>').join('');
  const c = 'style="border-top:2px solid var(--ink)"';
  return `<thead><tr><th class="corner">Personel</th><th>Çalıştığı</th><th>İzinler</th><th>Normal saat</th>
      <th>Bu ayın farkı</th><th>Önceki aydan</th><th>Mesai</th><th>Tutar</th><th>Sonraki aya</th></tr></thead><tbody>`
    + (govde || `<tr><td class="pcell" colspan="9">Bu ay için kayıtlı çizelge yok.</td></tr>`)
    + (govde ? `<tr><td class="pcell" ${c}><b>TOPLAM</b></td><td ${c} colspan="5"></td><td class="pcell" ${c}><b>${mSaat(r.toplamMesai)} sa</b></td>
      <td class="pcell" ${c}><b>${r.toplamTutar == null ? '-' : mTL(r.toplamTutar)}</b></td><td ${c}></td></tr>` : '') + '</tbody>';
}

function mesaiDurumMetni(r){
  const p = [];
  if(r.durum === 'odendi') p.push(`✅ ${mesaiAyAdi(r.ay)} ödendi (${fmtDate(new Date(r.odemeZamani)).split('-').reverse().join('.')}). Rakamlar sabitlendi.`);
  else if(r.durum === 'kapandi') p.push(`${mesaiAyAdi(r.ay)} tamamlandı. Ödeme günü: ${mesaiOdemeGunu(r.ay)}.`);
  else p.push(`⏳ ${mesaiAyAdi(r.ay)} devam ediyor, rakamlar şu an yazılı çizelgeye göre. Ödeme günü: ${mesaiOdemeGunu(r.ay)}.`);
  if(r.durum !== 'odendi' && r.bosGun) p.push(`${r.bosGun} günün çizelgesi henüz yok, o günler sayılmadı.`);
  if(!r.kural.ucret) p.push('⚠ Saat ücreti girilmemiş: Ayarlar → 💰 Mesai kuralı.');
  if(r.acikOnceki) p.push(`⚠ ${mesaiAyAdi(r.acikOnceki)} çizelgesinde boş gün var, o aydan eksi saat aktarılmadı.`);
  if(r.sonraDegisti) p.push('⚠ Ödemeden sonra bu ayın (ya da önceki ayın) çizelgesi değişmiş. Rakamlar ödendiği gibi duruyor.');
  return p.join('<br>');
}

function mesaiDuzeltmeleriCiz(r){
  const el = document.getElementById('mesaiDuzeltmeler');
  if(!el) return;
  const kilitli = r.durum === 'odendi';
  const liste = mesaiAyar.duzeltmeler.filter(d => d.ay === r.ay);
  el.innerHTML = liste.map(d => `<div class="ledger-hist-row"><span class="lh-name">${d.name}</span>
      <span class="lh-hours ${mesaiSinif(Number(d.saat))}">${mFark(Number(d.saat))} sa</span>
      <span class="lh-note">${mesaiKacis(d.not)}</span>${kilitli ? '' : `<button class="blk-del" data-id="${d.id}" title="Sil">✕</button>`}</div>`).join('')
    || '<div class="hint" style="margin:0;">Bu ay için elle düzeltme yok.</div>';
  el.querySelectorAll('button.blk-del').forEach(b => b.addEventListener('click', async () => {
    const d = mesaiAyar.duzeltmeler.find(x => x.id === b.dataset.id);
    if(!d || !confirm(`${d.name}: ${mFark(Number(d.saat))} saatlik düzeltme silinsin mi?`)) return;
    mesaiAyar.duzeltmeler = mesaiAyar.duzeltmeler.filter(x => x !== d);
    await saveSettings(); renderMesai();
  }));
  const kutu = document.getElementById('mesaiDuzeltmeKutu');
  if(kutu) kutu.hidden = kilitli;
  const sec = document.getElementById('mesaiDuzeltKisi');
  if(sec){
    const eski = sec.value;
    const adlar = [...new Set(r.satirlar.map(x => x.ad).concat(ROSTER.map(p => p.name)))];
    sec.innerHTML = adlar.map(ad => `<option value="${ad}">${ad}</option>`).join('');
    if(adlar.includes(eski)) sec.value = eski;
  }
}

// Çizelgenin altındaki "Ocak: 180 / 229,5 sa" yazısı
function mesaiRozetleriniBoya(r){
  document.querySelectorAll('.mesaibadge').forEach(el => {
    const t = el.querySelector('.baltxt');
    if(!t) return;
    const x = r && r.satirlar.find(s => s.ad === el.dataset.name);
    t.textContent = !x ? '-' : (x.tamDegil ? `${mSaat(x.saat)} sa` : `${mSaat(x.sayilan)} / ${mSaat(x.normal)} sa`);
    t.className = 'baltxt ' + (x && !x.tamDegil ? mesaiSinif(x.fark) : 'zero');
  });
}

async function renderMesai(){
  const t = document.getElementById('mesaiTable');
  if(!t) return;
  if(mesaiMesgul){ mesaiBekliyor = true; return; }
  mesaiMesgul = true;
  try{
    do {
      mesaiBekliyor = false;
      const ay = mesaiAy || mesaiAcilisAyi();
      const oku = mesaiHaftaOkuyucu();
      const r = await mesaiHesapla(ay, oku);
      mesaiSon = r;
      const sec = document.getElementById('mesaiAySec');
      if(sec) sec.value = ay;
      t.innerHTML = mesaiTabloHtml(r);
      const d = document.getElementById('mesaiDurum');
      if(d) d.innerHTML = mesaiDurumMetni(r);
      const od = document.getElementById('mesaiOdendi');
      if(od){ od.hidden = r.durum === 'devam'; od.textContent = r.durum === 'odendi' ? '↶ Ödendi işaretini kaldır' : '✔ Ödendi'; }
      mesaiDuzeltmeleriCiz(r);
      if(mesaiDonemiMi(currentMonday)){
        const ha = mesaiHaftaAyi(currentMonday);
        mesaiRozetleriniBoya(ha === ay ? r : await mesaiHesapla(ha, oku));
      }
    } while(mesaiBekliyor);
  } catch(e){ console.warn('Mesai hesaplanamadı:', e && e.message); }
  finally { mesaiMesgul = false; }
}

async function mesaiOdendiYap(r){
  mesaiAyar.odenen[r.ay] = {ts: Date.now(), gunluk: r.kural.gunluk, ucret: r.kural.ucret, satirlar: JSON.parse(JSON.stringify(r.satirlar))};
  await saveSettings();
}

function mesaiCsv(r){
  const bas = ['Personel','Çalıştığı gün','Çalıştığı saat','İzinli','Yıllık izin','Raporlu','Borç izni','Normal saat','Elle düzeltme','Bu ayın farkı','Önceki aydan','Mesai saati','Saat ücreti','Tutar','Sonraki aya','Not'];
  const satir = x => [x.ad, x.gun, mSaat(x.saat), x.izinli, x.yillik, x.rapor, x.borc, x.tamDegil ? '' : mSaat(x.normal), mSaat(x.duzeltme),
    mSaat(x.fark), mSaat(x.onceki), mSaat(x.mesai), r.kural.ucret ? mSaat(r.kural.ucret) : '', x.tutar == null ? '' : mSaat(x.tutar), mSaat(x.sonraki),
    x.tamDegil ? 'tam ay değil, elle hesaplanır' : ''].map(v => /[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(';');
  return '\uFEFF' + [bas.join(';'), ...r.satirlar.map(satir)].join('\r\n');
}

document.getElementById('mesaiAySec').addEventListener('change', e => {
  mesaiAy = e.target.value >= MESAI_BASLANGIC ? e.target.value : MESAI_BASLANGIC;
  renderMesai();
});
document.getElementById('mesaiIndir').addEventListener('click', () => {
  if(!mesaiSon) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([mesaiCsv(mesaiSon)], {type: 'text/csv;charset=utf-8'}));
  a.download = `petek_mesai_${mesaiSon.ay}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
document.getElementById('mesaiOdendi').addEventListener('click', async () => {
  const r = mesaiSon;
  if(!r || r.durum === 'devam') return;
  if(r.durum === 'odendi'){
    if(!confirm(`${mesaiAyAdi(r.ay)} için "ödendi" işareti kaldırılsın mı?\n\nRakamlar çizelgeye göre yeniden hesaplanır.`)) return;
    delete mesaiAyar.odenen[r.ay];
    await saveSettings();
  } else {
    if(!r.kural.ucret){ alert('Önce saat ücretini gir: Ayarlar → 💰 Mesai kuralı.'); return; }
    if(!confirm(`${mesaiAyAdi(r.ay)} mesaisi ödendi olarak işaretlensin mi?\n\nToplam: ${mSaat(r.toplamMesai)} saat, ${mTL(r.toplamTutar)}\nBu ayın rakamları sabitlenir, çizelge sonradan değişse de oynamaz.`)) return;
    await mesaiOdendiYap(r);
  }
  renderMesai();
});
document.getElementById('mesaiDuzeltEkle').addEventListener('click', async () => {
  const name = document.getElementById('mesaiDuzeltKisi').value;
  const saat = Number(String(document.getElementById('mesaiDuzeltSaat').value).replace(',', '.'));
  if(!mesaiSon || !name) return;
  if(!saat){ alert('Saat yaz: eklemek için 2, düşmek için -2 gibi.'); return; }
  mesaiAyar.duzeltmeler.push({id: 'md_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), ay: mesaiSon.ay, name, saat,
    not: document.getElementById('mesaiDuzeltNot').value.trim(), ts: Date.now()});
  document.getElementById('mesaiDuzeltSaat').value = '';
  document.getElementById('mesaiDuzeltNot').value = '';
  await saveSettings(); renderMesai();
});

/* ---------- KURAL (Ayarlar sekmesi) ---------- */
function renderMesaiKural(){
  const el = document.getElementById('mesaiKuralBox');
  if(!el) return;
  el.innerHTML = mesaiAyar.kurallar.map((k, i) => `<div class="mesai-kural" data-i="${i}">
      <label>Geçerli olduğu ay <input type="month" class="mk-from" value="${k.from}" ${i ? '' : 'disabled'} /></label>
      <label>Günlük normal saat <input type="number" class="mk-gunluk" min="1" max="14" step="0.5" value="${k.gunluk}" /></label>
      <label>Mesai saat ücreti (TL) <input type="number" class="mk-ucret" min="0" step="1" value="${k.ucret == null ? '' : k.ucret}" placeholder="girilmedi" /></label>
      ${i ? '<button class="blk-del mk-sil" title="Sil">✕</button>' : ''}</div>`).join('');
  el.querySelectorAll('.mesai-kural').forEach(kutu => {
    const i = Number(kutu.dataset.i);
    const kaydet = () => mesaiKuralDegistir(i, {from: kutu.querySelector('.mk-from').value,
      gunluk: kutu.querySelector('.mk-gunluk').value, ucret: kutu.querySelector('.mk-ucret').value});
    kutu.querySelectorAll('input').forEach(x => x.addEventListener('change', kaydet));
    const sil = kutu.querySelector('.mk-sil');
    if(sil) sil.addEventListener('click', async () => {
      if(!confirm(`${mesaiAyAdi(mesaiAyar.kurallar[i].from)} ile başlayan ücret silinsin mi?`)) return;
      mesaiAyar.kurallar.splice(i, 1);
      await saveSettings(); renderMesaiKural(); renderMesai();
    });
  });
}
async function mesaiKuralDegistir(i, yeni){
  const liste = JSON.parse(JSON.stringify(mesaiAyar.kurallar));
  liste[i] = {from: i ? yeni.from : liste[i].from, gunluk: Number(yeni.gunluk), ucret: Number(yeni.ucret) > 0 ? Number(yeni.ucret) : null};
  const ayni = liste.some((k, j) => j !== i && k.from === liste[i].from);
  const uygun = !ayni && liste[i].from >= MESAI_BASLANGIC && mesaiDogrula({kurallar: liste});
  if(!uygun || uygun.kurallar.length !== liste.length)
    alert(ayni ? 'Bu ay için zaten bir satır var.' : 'Ay ve günlük saat dolu olmalı.');
  else { mesaiAyar.kurallar = uygun.kurallar; await saveSettings(); }
  renderMesaiKural(); renderMesai();
  return !!uygun;
}
async function mesaiKuralEkle(){
  const son = mesaiAyar.kurallar[mesaiAyar.kurallar.length - 1];
  const bu = mesaiAyKey(new Date());
  mesaiAyar.kurallar.push({from: mesaiAyEkle(son.from > bu ? son.from : bu, 1), gunluk: son.gunluk, ucret: son.ucret});
  await saveSettings(); renderMesaiKural(); renderMesai();
}
document.getElementById('mesaiKuralEkle').addEventListener('click', mesaiKuralEkle);
