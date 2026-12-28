# Artvin haritası

Gerçek veriden üretilen low-poly harita. İlk bölüm: Şavşat üst girişi → Cumhuriyet Caddesi → Şavşat Kalesi → Meydancık kavşağı (14,4 km).
Birim metre, +Y yukarı, x doğu, z güney. (0,0) = Şavşat merkez, Y gerçek rakım.

```
npm install
npm run dev      # haritayı gez: http://localhost:5181
npm test         # yolun sürülebilir olduğunu denetler
npm run fetch    # OSM + yükseklik + arazi örtüsü verisini yeniden indirir (data-src/)
npm run map      # haritayı yeniden üretir (public/data/)
```

Bölümü uzatmak için `tools/config.mjs` içindeki `BBOX` ve `ROUTES` değişir, sonra `fetch` ve `map` çalışır.

## Oyuna bağlamak

- `src/data.js`: Three.js'siz veri. `loadMapData(base)` → `groundAt(x, z, yMax)`, `heightAt`, `colliders([x, z, yarıçap])`, `barriers()`.
- `src/track.js`: `createTrack(data)` → `driving/` tarafının beklediği `track` nesnesi (`road`, `nearest`, `buildTerrain`, `buildRibbon`, `buildRails`, `pose`...). Arazi ağı yolu ve köprüleri zaten içerir.
- `src/map.js`: `loadArtvinMap()` → `{ group, track(), update(camera), ... }`, yani çizilecek sahne.

## Neresi gerçek, neresi tahmin

Yollar, dereler, köprüler ve çizili binalar OpenStreetMap'ten; arazi Copernicus DEM'den; orman, çayır ve tarla yerleri ESA WorldCover'dan gelir.
OSM'de çizilmemiş evler gerçek yerleşim alanlarının içine üretilmiştir (`fill: 1`). Kat sayıları, renkler, bariyer yerleri ve ağaçların tek tek konumu tahmindir.

## Kaynaklar

© OpenStreetMap contributors (ODbL) · Copernicus DEM GLO-30 © DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, sağlayan: ESA · © ESA WorldCover project 2021 (CC BY 4.0)

## Tabelalar ve bilinen yerler
- Dükkân, lokanta, eczane, okul ve kurum adları `tools/places.mjs` içindedir; her satırda kaynağı yazar (`osm`, `bakıldı`, `yaklaşık`). Düzeltmek için satırı değiştirip `npm run map` çalıştırın. `node tools/fetch-poi.mjs` OSM'deki adları yeniden listeler.
- Adlar düz yazıdır, logo kullanılmaz. Üstünde gerçek bina çizimi olmayan yerlere yola bakan tahmini bir bina konur: ad ve yer gerçek, binanın biçimi tahmindir.
- Kent çevre yolundaki taş duvarlar (`wall`), vadi yolundaki seyrek bariyer (`wild`) ve yol levhalarının metinleri `docs/artvin-referans.md` 3. bölüme dayanır.
- Keskin dönüşlerde asfalt genişler: `roads[].pts` içindeki 4. sayı eklenen yarım genişliktir (m).
