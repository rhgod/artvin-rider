# Sürüş

Araç fiziği ve test pisti. Çalıştırmak için bu klasörde:

```
npm install
npm run dev
```

`npm test` fiziği ekransız dener: hızlanma, fren, viraj, düşme ve yolun baştan sona sürülmesi.
Adrese `?auto` eklenirse araç yolu kendi sürer.

## Sürüş hissini değiştirmek

Oyunda **T** tuşuna bas, değerleri oynat, "Ayarları kopyala" de. Beğenilen değerler [src/styles.js](src/styles.js) içine yazılır.

Fizikte iki sürüş yardımı var, ikisi de fren yapmaz: virajda önden kaçınca gaz kısılır (`cornerCut`; Yanlama ve Ralli'de kapalı), yokuş aşağı gaz bırakılınca vites küçülüp motor freni hızı tutar. `node tools/bench.mjs` 90° dönüş yolunu (`d90`, gazsız/tam gaz) ve iniş hızını (`inis`) da ölçer.

## Arayüz

Menü `index.html` + `src/menu.js`: girişte ve molada (Esc, P, "Menü") aynı panel. Üstteki yol levhasında seçili yol ve kalan mesafe, altında Araç, Sürüş, Hava, Karakter, Yardım sekmeleri. Yalnız molada görünen düğmeler `#acts` içinde. Hava düğmeleri `src/weather-picker.js`, ilk sürüşün ipuçları `src/tips.js`. Renk ve ölçüler `src/style.css` başında; yazı tipi [Overpass](https://github.com/RedHatOfficial/Overpass) (OFL, `src/yazi/`).

**Yeni sürüm:** `src/news.js` içindeki `RELEASES` listesinin başına kayıt ekle. Sürüm numarası menüde, oyunda ve geri bildirimlerde oradan gelir; "Yenilikler" penceresi her sürümde bir kez kendiliğinden açılır.

## Dosyalar

| Dosya | Görevi |
| --- | --- |
| `src/config.js` | Bütün sürüş değerleri ve zemin türleri |
| `src/vehicle.js` | Araç: süspansiyon, tutuş, motor, fren (Rapier gövdesi üstünde) |
| `src/simulation.js` | Fizik dünyası, düşme, yeniden başlama, süre |
| `src/track.js` | Test pisti geometrisi |
| `src/scene.js` | Görünüm: arazi, ağaçlar, araç modeli |

## Arabadan inmek

Araba durunca **E** (telefonda "Arabadan in") ile inilir, yanındayken yine **E** ile binilir. **WASD** yürütür, **Shift** koşturur, **Boşluk** zıplatır, **C** kamerayı yaklaştırıp uzaklaştırır, **R** arabanın yanına döndürür. Haritada araba ayrı bir işaretle görünür.

| Dosya | Görevi |
| --- | --- |
| `src/foot/walker.js` | Yaya fiziği: inme yeri, yürüme, zıplama, yüzme, düşme (ekransız çalışır) |
| `src/foot/person.js` | Karakterin görünüşü ve kıyafetleri; hepsi kodla çizilir |
| `src/foot/gait.js` | Karakterin hareketleri: adım, koşu, zıplama, iniş, yüzme, oturma |
| `src/foot/scenery.js` | Yalnız yayanın dokunduğu yapılar: kale, iskele, seyir terası, duvarlar |
| `src/foot/on-foot.js` | Tuşlar, telefon düğmeleri, kamera, ayak sesi |
| `src/foot/phone.js` | Karakterin telefonu: ana ekran, kamera (selfie) |
| `src/foot/phone-call.js` | Telefondaki arama uygulaması |

Yayayken **Q** (dokunmatikte "Telefon") telefonu çıkarır; ana ekranda Kamera ve Arama var. Yeni uygulama `phone.js` içindeki `APPS` listesine eklenir. Kamerada **C** ön/arka kamera, **Boşluk** çeker, sürükleyince açı değişir. Fotoğraf PNG olarak iner ve tarayıcı izin verirse panoya kopyalanır.

Karaktere yakından bakmak için `npm run dev` açıkken `/dev/kisi.html` (`?yakin`, `?kiyafet=takim`, `?gozluk`, `?hepsi`), harekete kare kare bakmak için `/dev/hareket.html` (`?hiz=5.6`, `?zipla`, `?yuz`, `?bin`, `?egim=0.3`).

## Geri bildirim

Oyunda **G** ya da "Bildir": o anki görüntü, konum ve yazı kaydedilir. Kod `src/feedback/`, kayıtları okuyup işlemek: [docs/geri-bildirim.md](docs/geri-bildirim.md).

## Gerçek haritayı bağlamak

`Simulation` ve `createScene`, `createTrack()` ile aynı yapıda bir nesne bekler. Metre, +Y yukarı.

- `road`: yaklaşık 2 m arayla noktalar `{ x, y, z, dx, dz, lx, lz, s, half, surface }`
  (`dx,dz` gidiş yönü, `lx,lz` sol yan, `s` baştan uzaklık, `half` yarı genişlik, `surface`: `asphalt`, `wet`, `gravel`)
- `nearest(x, z, hint, range)`: en yakın yol noktası
- `buildTerrain()` ve `buildRibbon()`: `{ vertices, indices }` üçgen ağları; üçgenlerin ön yüzü yukarı bakmalı
