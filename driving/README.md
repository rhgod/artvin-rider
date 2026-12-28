# Sürüş

Araç fiziği ve test pisti. Çalıştırmak için bu klasörde:

```
npm install
npm run dev
```

`npm test` fiziği ekransız dener: hızlanma, fren, viraj, düşme ve yolun baştan sona sürülmesi.
Adrese `?auto` eklenirse araç yolu kendi sürer.

## Sürüş hissini değiştirmek

Oyunda **T** tuşuna bas, değerleri oynat, "Ayarları kopyala" de. Beğenilen değerler [src/config.js](src/config.js) içine yazılır.

## Dosyalar

| Dosya | Görevi |
| --- | --- |
| `src/config.js` | Bütün sürüş değerleri ve zemin türleri |
| `src/vehicle.js` | Araç: süspansiyon, tutuş, motor, fren (Rapier gövdesi üstünde) |
| `src/simulation.js` | Fizik dünyası, düşme, yeniden başlama, süre |
| `src/track.js` | Test pisti geometrisi |
| `src/scene.js` | Görünüm: arazi, ağaçlar, araç modeli |

## Gerçek haritayı bağlamak

`Simulation` ve `createScene`, `createTrack()` ile aynı yapıda bir nesne bekler. Metre, +Y yukarı.

- `road`: yaklaşık 2 m arayla noktalar `{ x, y, z, dx, dz, lx, lz, s, half, surface }`
  (`dx,dz` gidiş yönü, `lx,lz` sol yan, `s` baştan uzaklık, `half` yarı genişlik, `surface`: `asphalt`, `wet`, `gravel`)
- `nearest(x, z, hint, range)`: en yakın yol noktası
- `buildTerrain()` ve `buildRibbon()`: `{ vertices, indices }` üçgen ağları; üçgenlerin ön yüzü yukarı bakmalı
