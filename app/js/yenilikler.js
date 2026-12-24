/* =====================================================================
   "NELER DEĞİŞTİ?" PENCERESİ
   Yeni bir özellik yayınlandığında, programı o bilgisayarda İLK açan kişiye
   bir kez kısa bir tanıtım gösterir. "Anladım" deyince o bilgisayarda bir
   daha çıkmaz; ⋯ Daha fazla → "✨ Neler değişti?" ile yeniden açılabilir.

   Yeni bir duyuru için: YENILIK_KIMLIK'i değiştir + adimlar() metnini yaz.
   Gerçek personel adları buraya YAZILMAZ (depo herkese açık), kimin
   ayarlandığı açılışta veriden (PEOPLE) okunur.
===================================================================== */
const Yenilikler = (function(){
  const YENILIK_KIMLIK = '2027-01-fazla-mesai';   // degisince herkese bir kez daha cikar
  const ANAHTAR = 'petek-yenilik-goruldu';
  const GUN = ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'];
  const api = {};

  // Ayarlarda "zorunlu" izni olanların özeti (veriden, ad koda yazılmadan)
  api.zorunluOzet = function(kisiler){
    return (kisiler || []).filter(p => p.prefOffStrict && !p.endWeek).map(p => {
      let ne;
      if(p.prefOff === 'alt' && Array.isArray(p.altDays)) ne = `dönüşümlü ${GUN[p.altDays[0]]} / ${GUN[p.altDays[1]]}`;
      else if(p.prefOff === 'weekend-alt') ne = 'dönüşümlü Cumartesi / Pazar';
      else if(p.prefOffDay != null) ne = 'her hafta ' + GUN[p.prefOffDay];
      else return null;
      const bu = (typeof zorunluIzinGunu === 'function') ? zorunluIzinGunu(p) : null;
      return {ad: p.name, ne, buHafta: bu != null ? GUN[bu] : null};
    }).filter(Boolean);
  };

  function icerik(){
    const erkenler = (typeof PEOPLE !== 'undefined' ? PEOPLE : []).filter(p => p.erkenGelis && !p.endWeek)
      .map(p => `${p.name} (${p.erkenGelis})`);
    const kisiler = api.zorunluOzet(typeof PEOPLE !== 'undefined' ? PEOPLE : []);
    const liste = kisiler.length
      ? `<div class="yn-kutu"><b>Şu an ayarlı zorunlu izinler</b>` +
        kisiler.map(k => `<div>· ${k.ad}: ${k.ne}${k.buHafta && k.ne.startsWith('dönüşümlü') ? ` <span class="yn-soluk">(ekrandaki hafta: ${k.buHafta})</span>` : ''}</div>`).join('') +
        `</div>`
      : '';
    return `
      <div class="yn-baslik">Yeni: 1 Ocak'tan itibaren fazla mesai hesabı</div>
      <ol class="yn-adim">
        <li><b>Mesai ay toplamıyla hesaplanıyor.</b> Haftalık izinler düşünce kalan her gün 8,5 saat normaldir
          (30 günlük ayda 4 izinle 221 saat). Üstü mesai olur. Artık 9 saatçi, 10 saatçi ayrımı yok.</li>
        <li><b>Nerede?</b> <i>Sayaçlar → 💰 Fazla mesai</i>. Ayı seç; herkesin çalıştığı saat, mesaisi ve tutarı çıkar.
          <b>📥 Excel'e indir</b> de var. Çizelgenin altında da ayın durumu yazar: "Ocak: 180 / 221 sa" gibi.</li>
        <li><b>Saati eksik kalan</b> maaşını tam alır, eksiği sonraki ayın mesaisinden düşer.
          Silmek istersen aynı yerde <i>Elle düzeltme</i> ile saat ekle.</li>
        <li><b>Yıllık izin ve rapor</b> günü 8,5 saat çalışılmış sayılır, kimse hakkını kullandığı için mesai kaybetmez.
          Hastalık için çizelgede yeni seçenek var: <b>🩺 Raporlu</b>.</li>
        <li><b>Maaş günü:</b> çizelgedeki saatlerin gerçekle aynı olduğuna bak, öde, sonra <b>✔ Ödendi</b>'ye bas.
          O ayın rakamları sabitlenir.</li>
        <li><b>Pazar telafisi kalktı:</b> Pazar çalışanın hafta içinden artık 1 saati kesilmiyor, çalıştığı her saat mesai hesabına giriyor.</li>
        <li><b>Ücret değişirse</b> <i>Ayarlar → 💰 Mesai kuralı → Yeni ücret ekle</i>. Eski aylar değişmez.</li>
        <li>Eski <b>Borç/Alacak</b> sayacı 31 Aralık'ta kapanır, 2026 arşivi olarak bakılabilir.</li>
      </ol>
      <div class="yn-baslik">Aylık rapor ve kolay paylaşım</div>
      <ol class="yn-adim">
        <li><b>🗓 Aylık saat raporu.</b> <i>Sayaçlar</i> sekmesinin en altında. Ayı seç, herkesin o ay kaç gün ve
          kaç saat çalıştığını, Pazar ve kapanış sayısını, izin günlerini görürsün. Elle saymana gerek kalmaz.
          <b>📥 Excel'e indir</b> ile dosya olarak da alabilirsin.</li>
        <li><b>📋 Görseli kopyala.</b> <i>Görsel indir</i>'in yanında. Basınca çizelge resmi kopyalanır,
          WhatsApp'ta mesaj kutusuna tıklayıp <b>Ctrl+V</b> ile yapıştırırsın. <i>Görsel indir</i> eskisi gibi duruyor.</li>
        <li><b>Dükkân saatlerinde yeni düzen</b> eklerken artık hangi tarihten başlayacağı soruluyor.</li>
      </ol>
      <div class="yn-baslik">Saat kontrolü ve erken gelenler</div>
      <ol class="yn-adim">
        <li><b>Saatler artık haftalık kontrol ediliyor.</b> Bir gün uzun (ör. 09:00-20:00), başka bir gün kısa yazınca
          her gün için ayrı not çıkmaz. Sadece haftanın toplamı eksik ya da fazlaysa bir kez yazar:
          "bu hafta 51 saat, olması gereken 53" gibi.</li>
        <li><b>Hafta içi erken gelenler.</b> <i>Ayarlar → Personel</i> → kişinin adı →
          <i>Hafta içi açılışta erken gelir</i> alanına saati yaz (ör. 08:30). Otomatik liste o kişinin
          Pazartesi-Cuma açılış vardiyasını bu saatte başlatır, günlük saati değişmez.
          ${erkenler.length ? `<span class="yn-soluk">Şu an ayarlı: ${erkenler.join(', ')}</span>` : ''}</li>
        <li><b>Borç/Alacak sayacı düzeltildi.</b> Elle yazılan haftalarda Pazar çalışan kişi, doğru saati
          (10 saatçi 59, 9 saatçi 53) çalışsa bile "1 saat borçlu" yazılıyordu. Artık Pazar telafisi sayılıyor.
          Bu yüzden geçmiş haftalar yeniden hesaplandı, Pazar çalışanların bakiyesi biraz arttı.</li>
        <li><b>Ayarlar tamamlandı.</b> Günlük saati boş kalan kişilerin saatleri girildi. Pazar günü sık
          çalıştıkları bölümler de yedek yetki olarak eklendi, o yüzden Pazar uyarıları azalır.</li>
      </ol>
      <div class="yn-baslik">Önceki yenilik: zorunlu izin günleri</div>
      <ol class="yn-adim">
        <li><b>Zorunlu izin günü.</b> Bir kişinin izin günü artık "tercih" değil kesin olabilir.
          Otomatik liste o kişiye o günü her hafta izin yazar.</li>
        <li><b>İki gün arasında dönüşümlü izin.</b> Eskiden sadece Cumartesi/Pazar dönüşümlü olabiliyordu.
          Artık istediğin iki günü seçebilirsin (ör. bir hafta Cuma, bir hafta Pazar).</li>
        <li><b>Nasıl ayarlanır?</b> <i>Ayarlar → Personel</i> → kişinin adına tıkla →
          <i>İzin günü tercihi</i> veya <i>Tercih edilen izin günü</i> → alttaki <b>Zorunlu</b> kutusunu işaretle → Kaydet.
          Personel listesinde kişinin yanında <span class="ptag zorunlu">izin: Cuma (zorunlu)</span> gibi bir etiket görürsün.</li>
        <li><b>Açık kalırsa?</b> Zorunlu izin yüzünden o gün kafe/kasa açık kalabilecekse izin yine verilir,
          <b>Otomatik oluştur</b> raporunda uyarı çıkar; o günü elle düzeltirsin. Bir güne elle "çalışsın" (📌) yazarsan
          senin yazdığın geçerli olur.</li>
      </ol>
      ${liste}
      <div class="yn-baslik">Görünümde küçük düzenlemeler</div>
      <ul class="yn-adim">
        <li>İzinler ve durum kutuları simgeli: 🌴 İzinli, 🏖 Yıllık izin, ⏳ Borç, 🔴 sorun, ✅ sorun yok.
          Bölüm başlıklarında da simge var. PNG çıktısında da aynısı görünür.</li>
        <li>Çizelgede <b>Cumartesi ve Pazar</b> satırları hafif bir renkle ayrışıyor.</li>
        <li>"Bu haftanın durumu" kutusunda <b>Haftalık fazla mesai</b> listesi kapalı geliyor; görmek için başlığa tıkla.
          Sorunlar ve eksik saatler eskisi gibi açık.</li>
        <li>Yazılar sadeleşti: uzun çizgiler kalktı, daktilo yazı tipi yalnızca saatlerde kaldı.</li>
      </ul>`;
  }

  api.goster = function(){
    const ov = document.getElementById('yenilikOverlay');
    if(!ov) return;
    document.getElementById('yenilikIcerik').innerHTML = icerik();
    ov.classList.add('show');
  };

  api.kapat = function(){
    const ov = document.getElementById('yenilikOverlay');
    if(ov) ov.classList.remove('show');
    try{ localStorage.setItem(ANAHTAR, YENILIK_KIMLIK); }catch(e){ /* depolama yok: bir dahaki açılışta yine çıkar */ }
  };

  api.gorulduMu = function(){
    try{ return localStorage.getItem(ANAHTAR) === YENILIK_KIMLIK; }catch(e){ return false; }
  };

  // Açılışta (veri yüklendikten sonra) çağrılır
  api.baslat = function(){
    const k = document.getElementById('yenilikKapat');
    if(k) k.addEventListener('click', api.kapat);
    const m = document.getElementById('btnYenilikler');
    if(m) m.addEventListener('click', api.goster);
    if(!api.gorulduMu()) api.goster();
  };

  api._kimlik = YENILIK_KIMLIK;
  return api;
})();
