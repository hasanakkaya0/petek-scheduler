/* =====================================================================
   GORSEL INDIRME (PNG)
   Haftalik cizelgeyi bir resim dosyasi olarak cizip indirir.
   "Gorsel indir" butonuna basildiginda calisir.

   DUZEN: satirlar = gunler, sutunlar = personel.  Bu duzen KORUNACAK,
   kullanicinin alistigi standart budur, degistirilmedi.

   Bu bolum kendi basina calisir; sadece cizim aninda ROSTER, weekData,
   ZONE_MAP ve currentMonday verilerini okur.
===================================================================== */

function exportPng(mod){
  const scale = 2;
  // Personel sutunu genisligi (empColW) ve gun sutunu AYNI: 16 punto saat 118px sutuna tam sigiyor.
  // Akşam sorumlusu sutunu 150 -> 100 px: baslik ve isimler IKI SATIRA bolunuyor
  // ("Akşam / Sorumlusu", "Kişi J / Sert"), gorsel 50 px daha dar oluyor.
  // Uzun yazilar (isimler, bolum adlari) KESILMEZ ve KUCULTULMEZ: sigmazsa iki satira bolunur
  // (satirlaraBol). Kisaltma ("…") yalnizca tek bir kelime bile sigmiyorsa son care.
  const pad0 = 18, dayColW = 120, empColW = 118, supColW = 100, rowH = 96, headH = 64, titleH = 50;
  const emps = ROSTER;
  const W = pad0*2 + dayColW + emps.length*empColW + supColW;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');       // önce yazı ölçümü için; boyut satır yüksekliklerinden SONRA verilir

  // GÖREV DEĞİŞİMİ satırları: bir kişinin o gün KAÇ görev değişimi varsa HEPSİ yazılır (saat aralığı + bölüm adı),
  // en erken olan üstte. Sığıyorsa tek satır ("11:00–14:00 Kasa"), sığmazsa iki satır (saat / bölüm adı).
  // (Eskiden yalnız ilki yazılıp yanına "+1" konuyordu, kişi ikinci görevi ne zaman yapacağını göremiyordu.)
  // Satır sayısı arttıkça O GÜNÜN yüksekliği uzar; yazı küçülmez/kesilmez.
  const BLOK_MAXW = empColW - 8, BLOK_SATIR = 13, BLOK_ILK_Y = 75;
  function blokSatirlari(a){
    const out = [];
    (a.blocks || []).slice().sort((x, y) => toMin(x.start) - toMin(y.start)).forEach(b => {
      const bz = ZONE_MAP[b.zone], ad = bz ? bz.label : b.zone, renk = bz ? bz.color : '#5B5449';
      const aralik = b.start + '–' + b.end;
      ctx.font = '700 11px ui-monospace, monospace';
      if(ctx.measureText(aralik + ' ' + ad).width <= BLOK_MAXW){ out.push({s: aralik + ' ' + ad, renk, pt: 11}); return; }
      out.push({s: aralik, renk, pt: 11.5});
      let pt = 11.5;
      for(const k of [11.5, 11, 10.5, 10]){ pt = k; ctx.font = '700 ' + k + 'px ui-monospace, monospace'; if(ctx.measureText(ad).width <= BLOK_MAXW) break; }
      out.push({s: ad, renk, pt, kisalt: true});      // bölüm adı bu kadar küçülünce de sığmazsa son çare kısaltılır
    });
    return out;
  }
  const blokSatirlariTablosu = [], satirYuksekligi = [];
  for(let r = 0; r < 7; r++){
    const key = fmtDate(addDays(currentMonday, r));
    let enCok = 0;
    blokSatirlariTablosu[r] = emps.map(p => {
      const a = weekData.days[key].assignments[p.name];
      const l = (a && a.start && a.end && a.blocks && a.blocks.length) ? blokSatirlari(a) : [];
      enCok = Math.max(enCok, l.length);
      return l;
    });
    satirYuksekligi[r] = Math.max(rowH, enCok ? BLOK_ILK_Y + BLOK_SATIR * (enCok - 1) + 9 : rowH);
  }
  const satirUstleri = []; let gunlerToplami = 0;
  satirYuksekligi.forEach(h => { satirUstleri.push(gunlerToplami); gunlerToplami += h; });
  const H = pad0*2 + titleH + headH + gunlerToplami;

  canvas.width = W*scale; canvas.height = H*scale;
  ctx.scale(scale, scale);
  ctx.textBaseline = 'middle';

  // arka plan
  ctx.fillStyle = '#FBF9F3'; ctx.fillRect(0,0,W,H);

  // başlık
  const sunday = addDays(currentMonday,6);
  const rangeTxt = `${pad(currentMonday.getDate())}.${pad(currentMonday.getMonth()+1)} – ${pad(sunday.getDate())}.${pad(sunday.getMonth()+1)}.${sunday.getFullYear()}`;
  ctx.fillStyle = '#262220';
  ctx.font = '700 25px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Petek Çalışma Programı', pad0, pad0 + 16);
  ctx.font = '700 15px ui-monospace, monospace';
  ctx.fillStyle = '#7B2D3B';
  ctx.textAlign = 'right';
  ctx.fillText(rangeTxt, W - pad0, pad0 + 16);

  const gridTop = pad0 + titleH;
  const gridLeft = pad0;
  const colX = i => gridLeft + dayColW + i*empColW;      // i. çalışan sütununun sol kenarı
  const supX = gridLeft + dayColW + emps.length*empColW;

  function truncate(text, maxW){
    if(ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while(t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  // Metni, o anki yazi tipiyle olcerek EN FAZLA IKI SATIRA boler (kisaltmadan once son care).
  // Sigiyorsa tek satir. Bolunecekse kelimeler arasinda iki satiri en dengeli yapan yer secilir
  // ("Kişi F Hanım" -> "Kişi F" / "Hanım"). Tek bir kelime bile sigmiyorsa kisaltilir.
  function satirlaraBol(text, maxW){
    if(ctx.measureText(text).width <= maxW) return [text];
    const kel = text.split(' ').filter(Boolean);
    if(kel.length < 2) return [truncate(text, maxW)];
    let en = null, enFark = Infinity;
    for(let k = 1; k < kel.length; k++){
      const a = kel.slice(0, k).join(' '), b = kel.slice(k).join(' ');
      const wa = ctx.measureText(a).width, wb = ctx.measureText(b).width;
      if(wa <= maxW && wb <= maxW && Math.abs(wa - wb) < enFark){ en = [a, b]; enFark = Math.abs(wa - wb); }
    }
    if(en) return en;
    const orta = Math.ceil(kel.length / 2);
    return [truncate(kel.slice(0, orta).join(' '), maxW), truncate(kel.slice(orta).join(' '), maxW)];
  }
  // 1 ya da 2 satirlik metni dikey olarak ortalayip yazar
  function satirlariYaz(satirlar, cx, cy, satirAraligi){
    const ilkY = cy - (satirlar.length - 1) * satirAraligi / 2;
    satirlar.forEach((s, k) => ctx.fillText(s, cx, ilkY + k * satirAraligi));
  }

  // başlık satırı (çalışan isimleri)
  ctx.textAlign = 'center';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#262220';
  // Sadece isim yazilir. Calisma sekli (Tam zamanli / Part-time) bilerek
  // YAZILMAZ - gorsel personelle paylasiliyor, kimin hangi statude oldugu
  // orada gorunmesin. (Kullanici istegi, 15 Agustos.)
  // Sigmayan isimler IKI SATIRA bolunur ("Kişi F" / "Hanım"), kesilmez.
  emps.forEach((p,i) => {
    const cx = colX(i) + empColW/2;
    satirlariYaz(satirlaraBol(p.name, empColW-10), cx, gridTop + headH/2, 18);
  });
  satirlariYaz(['Akşam', 'Sorumlusu'], supX + supColW/2, gridTop + headH/2, 18);

  // başlık alt çizgisi
  ctx.strokeStyle = '#262220'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(gridLeft, gridTop + headH); ctx.lineTo(W - pad0, gridTop + headH); ctx.stroke();

  // gün satırları
  for(let r=0;r<7;r++){
    const d = addDays(currentMonday, r);
    const key = fmtDate(d);
    const rh = satirYuksekligi[r];                       // görev değişimi çoksa o günün satırı uzar
    const rowTop = gridTop + headH + satirUstleri[r];
    const midY = rowTop + rh/2;

    // Satir ayrimi, gunleri gozle ayirmak icin cok hafif zemin.
    // DUZ ALTERNASYON, istisna yok. (Daha once Pazar'a ayri koyu ton verilmisti;
    // Cumartesi de renkli siraya denk geldigi icin alt alta iki renkli satir
    // olusuyor ve tablo asagi dogru koyulasiyormus gibi duruyordu.)
    // 7 satir tek sayi oldugundan dizilim duz satirla baslar ve duz satirla biter.
    if(r % 2 === 1){
      ctx.fillStyle = '#F5F1E6';
      ctx.fillRect(gridLeft, rowTop, W - pad0 - gridLeft, rh);
    }

    // gün etiketi
    // Gun sutunundaki yazilar OLCULEREK kirpilir; boylece punto degisse de
    // ("Pazartesi", "Cumartesi" gibi uzun adlar dahil) sutun disina tasamaz.
    const gunMaxW = dayColW - 10;
    ctx.textAlign = 'left';
    ctx.font = '700 17px Georgia, serif';
    ctx.fillStyle = '#262220';
    ctx.fillText(truncate(DAY_NAMES[r], gunMaxW), gridLeft + 4, midY - 14);
    ctx.font = '700 14px ui-monospace, monospace';
    ctx.fillStyle = '#5B5449';
    ctx.fillText(truncate(`${pad(d.getDate())}.${pad(d.getMonth()+1)}`, gunMaxW), gridLeft + 4, midY + 6);
    ctx.font = '400 12px ui-monospace, monospace';
    ctx.fillStyle = '#8A8175';
    const oh = operatingHours(d);
    ctx.fillText(truncate(`${oh.open}–${oh.close}`, gunMaxW), gridLeft + 4, midY + 26);

    // çalışan hücreleri
    ctx.textAlign = 'center';
    emps.forEach((p,i) => {
      const a = weekData.days[key].assignments[p.name];
      const cx = colX(i) + empColW/2;
      if(a.leave === 'IZINLI'){
        drawPill(ctx, colX(i)+empColW/2, midY, '🌴 İzinli', '#5B5449', '#fff');
      } else if(a.leave === 'YILLIK'){
        drawPill(ctx, colX(i)+empColW/2, midY, '🏖 Y. İzin', '#B98327', '#241d0a');
      } else if(a.leave === 'BORC'){
        drawPill(ctx, colX(i)+empColW/2, midY, '⏳ Borç', '#AA3327', '#fff');
      } else if(a.leave === 'RAPOR'){
        drawPill(ctx, colX(i)+empColW/2, midY, '🩺 Raporlu', '#4A6785', '#fff');
      } else if(a.start && a.end){
        const z = a.zone ? ZONE_MAP[a.zone] : null;
        if(z){
          // renkli görev şeridi
          // Serit sutunun tamamini kaplamiyor: iki yanda 12'ser px bosluk kaliyor
          // (eskiden 7 idi), boylece yan yana duran seritler yapisik gorunmuyor.
          // Punto 13 -> 12.5: boylece bosluk artarken bolum adlari eskisinden
          // DAHA FAZLA kirpilmiyor ("Okuma Kitabi" hala tam sigiyor).
          // Uzun bolum adi ("Magaza sorumlusu") KESILMEZ: serit uzar ve ad iki satira bolunur.
          ctx.font = '700 12.5px system-ui, sans-serif';
          const bw = empColW - 24, bx = colX(i)+12;
          const adSatirlari = satirlaraBol(z.label, bw-8);
          const ikiSatir = adSatirlari.length > 1;
          const bh = ikiSatir ? 38 : 26, by = rowTop + (ikiSatir ? 7 : 13);
          roundRect(ctx, bx, by, bw, bh, 5); ctx.fillStyle = z.color; ctx.fill();
          ctx.fillStyle = '#fff';
          satirlariYaz(adSatirlari, cx, by + bh/2 + 1, 15);
        }
        // Saat: en onemli bilgi, koyu ve mumkun olan en buyuk punto (16),
        // 118px sutuna tam sigan sinir bu.
        ctx.fillStyle = '#262220'; ctx.font = '700 16px ui-monospace, monospace';
        ctx.fillText(`${a.start}–${a.end}`, cx, rowTop + 59);
        // Gorev degisimleri: HEPSI yazilir (en erken ustte); satirlar yukarida hesaplandi (blokSatirlari).
        // Bolum adi (yardimci bilgi) sigmazsa en fazla 10 punto'ya kadar kuculur, ana yazilar KUCULTULMEZ.
        blokSatirlariTablosu[r][i].forEach((l, k) => {
          ctx.fillStyle = l.renk;
          ctx.font = '700 ' + l.pt + 'px ui-monospace, monospace';
          ctx.fillText(l.kisalt ? truncate(l.s, BLOK_MAXW) : l.s, cx, rowTop + BLOK_ILK_Y + k * BLOK_SATIR);
        });
      } else {
        ctx.fillStyle = '#B7AE9C'; ctx.font = 'italic 14px system-ui, sans-serif';
        ctx.fillText('-', cx, midY);
      }
    });

    // akşam sorumlusu, isim iki satıra bölünür ("Kişi J" / "Sert"); sütun dar (100 px) olsun diye
    ctx.fillStyle = '#262220'; ctx.font = '700 15px ui-monospace, monospace';
    const supAd = weekData.days[key].sup || '-';
    const supBosluk = supAd.indexOf(' ');
    const supSatirlar = supBosluk > 0 ? [supAd.slice(0, supBosluk), supAd.slice(supBosluk + 1)] : [supAd];
    satirlariYaz(supSatirlar.map(s => truncate(s, supColW - 12)), supX + supColW/2, midY, 18);

    // satır alt çizgisi
    ctx.strokeStyle = '#D8CFBA'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(gridLeft, rowTop + rh); ctx.lineTo(W - pad0, rowTop + rh); ctx.stroke();
  }

  // Personel sutunlari arasi ince ayiricilar, 16 sutun yan yana olunca
  // hucreler birbirine karisiyordu; bu cizgiler gozun sutunu takip etmesini saglar.
  ctx.strokeStyle = '#E0DACB'; ctx.lineWidth = 1;
  for(let i = 1; i < emps.length; i++){
    ctx.beginPath();
    ctx.moveTo(colX(i), gridTop + headH);
    ctx.lineTo(colX(i), gridTop + headH + gunlerToplami);
    ctx.stroke();
  }

  // dikey ayraçlar: gün sütunu sağı + sorumlu sütunu solu
  ctx.strokeStyle = '#262220'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(gridLeft + dayColW, gridTop); ctx.lineTo(gridLeft + dayColW, gridTop + headH + gunlerToplami); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(supX, gridTop); ctx.lineTo(supX, gridTop + headH + gunlerToplami); ctx.stroke();

  // kopyala: resim panoya gider, WhatsApp'ta Ctrl+V ile yapıştırılır
  if(mod === 'kopyala') return gorseliPanoyaKopyala(canvas);
  // indir
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `petek_program_${fmtDate(currentMonday)}.png`;
  a.click();
}
// Panoya kopyalama tarayıcı desteği ister (Chrome/Edge, güvenli adres). Olmazsa indirmeye düşer.
// Telefonda Ctrl+V yok: paylaşma penceresi açılır (WhatsApp, Fotoğraflar...). Safari dokunuştan hemen sonra
// ister, o yüzden dosya beklemeden hazırlanır. Paylaşma yoksa eski yol sürer.
function gorselDosyasi(canvas){
  const ham = atob(canvas.toDataURL('image/png').split(',')[1]);
  const bayt = Uint8Array.from(ham, c => c.charCodeAt(0));
  return new File([bayt], `petek_program_${fmtDate(currentMonday)}.png`, {type: 'image/png'});
}
function telefondaPaylasilirMi(){
  return typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && !!navigator.canShare && typeof File !== 'undefined'
    && navigator.canShare({files: [new File([''], 'a.png', {type: 'image/png'})]});
}
function gorseliPanoyaKopyala(canvas){
  if(telefondaPaylasilirMi()){
    return navigator.share({files: [gorselDosyasi(canvas)]}).then(() => true)
      .catch(err => { if(err.name !== 'AbortError') alert('Görsel gönderilemedi (' + err.message + '). "Görsel indir" düğmesini dene.'); return false; });
  }
  const indir = () => {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `petek_program_${fmtDate(currentMonday)}.png`;
    a.click();
  };
  if(!(navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== 'undefined')){
    alert('Bu tarayıcı resmi panoya kopyalayamıyor, görsel indiriliyor.'); indir(); return Promise.resolve(false);
  }
  return new Promise(res => canvas.toBlob(res, 'image/png'))
    .then(blob => navigator.clipboard.write([new ClipboardItem({'image/png': blob})]))
    .then(() => { bildirimGoster('📋 Görsel kopyalandı. WhatsApp\'ta mesaj kutusuna tıklayıp Ctrl+V ile yapıştır.'); return true; })
    .catch(err => { alert('Görsel kopyalanamadı (' + err.message + '), indiriliyor.'); indir(); return false; });
}

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.arcTo(x+w, y, x+w, y+h, r);
  ctx.arcTo(x+w, y+h, x, y+h, r);
  ctx.arcTo(x, y+h, x, y, r);
  ctx.arcTo(x, y, x+w, y, r);
  ctx.closePath();
}
function drawPill(ctx, cx, cy, text, bg, fg){
  ctx.font = '700 14px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 22, h = 26;
  roundRect(ctx, cx - w/2, cy - h/2, w, h, 5); ctx.fillStyle = bg; ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.fillText(text, cx, cy + 1);
}
