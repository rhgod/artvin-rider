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

© OpenStreetMap contributors (ODbL) · Microsoft Global ML Building Footprints ve Road Detections (ODbL) · Copernicus DEM GLO-30 © DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, sağlayan: ESA · © ESA WorldCover project 2021 (CC BY 4.0)

## Tabelalar ve bilinen yerler
- Dükkân, lokanta, eczane, okul ve kurum adları `tools/places.mjs` içindedir; her satırda kaynağı yazar (`osm`, `bakıldı`, `yaklaşık`). Düzeltmek için satırı değiştirip `npm run map` çalıştırın. `node tools/fetch-poi.mjs` OSM'deki adları yeniden listeler.
- Adlar düz yazıdır, logo kullanılmaz. Üstünde gerçek bina çizimi olmayan yerlere yola bakan tahmini bir bina konur: ad ve yer gerçek, binanın biçimi tahmindir.
- Kent çevre yolundaki taş duvarlar (`wall`), vadi yolundaki seyrek bariyer (`wild`) ve yol levhalarının metinleri `docs/artvin-referans.md` 3. bölüme dayanır.
- Keskin dönüşlerde asfalt genişler: `roads[].pts` içindeki 4. sayı eklenen yarım genişliktir (m).

## Köyler
- `tools/config.mjs` içindeki `VILLAGES` listesindeki köylere rotadan çıkan gerçek yol (OSM) bütünüyle kurulur; `SPUR` o yolun iki yanındaki ayrıntılı arazinin genişliğidir. Yeni köy eklemek için adını (OSM'deki yazımıyla) listeye koyup `npm run map` çalıştırın.
- Gerçek: köy adları, yerleri, yolları ve ayrım levhalarındaki uzaklıklar. Tahmin: evlerin, samanlıkların, çitlerin ve köy camilerinin yeri ve biçimi (evler ESA yapılı alanlarına ve açık yamaçlara dağıtılır), levha direklerinin yeri, merkezdeki meydan ve kaldırım düzeni.
- `meta.buildings` içinde `k: 9` park etmiş arabadır (binalar gibi katıdır, ayrı çizilir).

## Oyun içi harita, navigasyon ve uçuş (`src/ui.js`, `src/ui/`)
- `createMapUI({ root, map, notice, teleport, flyTo })` minimapi, M haritasını ve navigasyonu; `createFly({ camera, canvas, map })` uçuş kamerasını verir. Bağlantıları `driving/src/main.js` içindedir.
- `src/ui/nav.js` yol ağında en hızlı yolu bulur (yol türüne göre hız: `KMH`). `npm test` her köye yol tarifi çıktığını denetler.
- Haritanın kabartma zemini `public/data/chart.png`, `npm run map` sırasında `tools/chart.mjs` ile üretilir.

## Yavuzköy
Şavşat'tan Ardahan yönüne D010 boyunca 9,2 km eklendi (`routes[1]`, kimliği `yavuzkoy`). Yavuzköy ayrıntılıdır: Balcılar, Sırt, Topçular, Düz, Ramadangil, Taşbaşı ve Camiköy mahalleleri.
- **Gerçek:** ana yolun güzergâhı (OSM), arazi, orman ve çayır yerleri, evlerin yeri ve taban ölçüsü (Microsoft bina tabanları), köy içi yolların güzergâhı (Microsoft yol verisi, 15 km), mahalle yerleri, yüksek gerilim hattının güzergâhı.
- **Tahmin:** evlerin kat sayısı, rengi ve malzemesi, köy içi yolların kaplaması ve genişliği, cami biçimi, verici direkleri, ahşap bungalovlar, ağaçların tek tek yeri, levha direğinin yeri.
- Bina tabanları artık bütün köylerde ve ilçede kullanılır. `node tools/fetch-houses.mjs` indirir. `data-src/lanes.json` Road Detections "Western Asia" dosyasından (775 MB) kesildi; `tools/lanes.mjs` bunu OSM yollarına bağlar.

## Kalanlar
1. **Karagöl** (Şavşat, 41.3090, 42.4841): Veliköy ve Meşeli üzerinden ya da Kocabey'den. OSM son bölümü asfalt gösteriyor. Göl çevresinde yürüyüş yolu, konukevi, sandallar, ladin ormanı.
2. **Balık Gölü** (41.3651, 42.5043, yaklaşık 2000 m; OSM su alanı way 288480017): Veliköy, Pınarlı, Demirkapı üzerinden. Son bölüm bozuk toprak yol, Pınarlı'da beton yol ve kütük evler. İkisi için `BBOX` kuzeye 41.39'a, doğuya 42.54'e büyür; veri o boyutta tek parça yüklenmemeli, bölgelere ayrılmalı.
3. Yavuzköy'de yalak, tel çit, ot biçilmiş teraslar ve kafes aydınlatma direkleri.
4. Zayıf telefonda ölçüm; Meydancık ayrımından Artvin merkeze yol (66 km).

## Yol türleri
`asphalt`, `town` (beton, parke), `broken` (bozuk asfalt), `gravel`, `dirt`. `roads[].src` kaynağını söyler:
- `osm`: OpenStreetMap'te yazılı gerçek kayıt.
- `class`: kaydı olmayan ana yol, asfalt sayılır.
- `rule`: kaydı olmayan yan yol. Ana yoldan 350 m sonra bozuk asfalt, 1,3 km sonra çakıl, 3 km sonra toprak olur; daha kötü bir kayıtlı yoldan sonra iyileşmez.

## Yol kenarı
`src/roadside.js` çalı, ot, çiçek, elektrik hattı, dere kayası ve bulutları ekler. Hattın varlığı sokak görüntülerinden bilinir; direk ve bitki yerleri tahmindir. `map.quality` (0,4 ile 1 arası) kare süresine göre görüş mesafesini ayarlar.
