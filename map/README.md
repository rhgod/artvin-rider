# Artvin haritası

Gerçek veriden üretilen low-poly harita. Ana yol: Artvin merkez → Deriner Baraj Gölü → Meydancık kavşağı → Şavşat (D010, 72 km). Oyun bu yolu Artvin'den başlayarak sürdürür.
Birim metre, +Y yukarı, x doğu, z güney. (0,0) = Şavşat merkez, Y gerçek rakım.

```
npm install
npm run dev      # haritayı gez: http://localhost:5181
npm test         # yolun sürülebilir olduğunu denetler
npm run fetch    # OSM + yükseklik + arazi örtüsü verisini yeniden indirir (data-src/)
npm run map      # haritayı yeniden üretir (public/data/), 10 dakika kadar
```

Overpass'a erişilemiyorsa (bulut ortamı) aynı veri Overture Maps'in açık kopyasından alınır:

```
pip install pyarrow shapely && python tools/fetch-overture.py
node tools/overture.mjs && node tools/fetch.mjs dem && npm run map
```

## Artvin yolu
- Kavşağın batısında arazi yalnız yolun iki yanında 320 m ayrıntılıdır (`CORRIDOR`); Artvin merkez sade bir kasabadır (`ARTVIN`).
- **Gerçek:** yolun güzergâhı ve köprüleri (OSM), arazi, baraj göllerinin kıyısı, Çoruh ve Berta, evlerin yeri ve taban ölçüsü.
- **Tahmin:** evlerin kat sayısı ve rengi, baraj su kotu (yükseklik verisinden), köprülerin biçimi, Artvin çıkışındaki "Şavşat" levhası.

Bölümü uzatmak için `tools/config.mjs` içindeki `BBOX` ve `ROUTES` değişir, sonra `fetch` ve `map` çalışır.

## Oyuna bağlamak

- `src/data.js`: Three.js'siz veri. `loadMapData(base)` → `groundAt(x, z, yMax)`, `heightAt`, `colliders([x, z, yarıçap])`, `barriers()`.
- `src/track.js`: `createTrack(data, id, ters)` → `driving/` tarafının beklediği `track` nesnesi (`road`, `nearest`, `buildTerrain`, `buildRibbon`, `buildRails`, `pose`...). Arazi ağı yolu ve köprüleri zaten içerir.
- `src/map.js`: `loadArtvinMap()` → `{ group, track(), update(camera), ... }`, yani çizilecek sahne.

## Neresi gerçek, neresi tahmin

Yollar, dereler, köprüler ve çizili binalar OpenStreetMap'ten; arazi Copernicus DEM'den; orman, çayır ve tarla yerleri ESA WorldCover'dan gelir.
OSM'de çizilmemiş evler gerçek yerleşim alanlarının içine üretilmiştir (`fill: 1`). Kat sayıları, renkler, bariyer yerleri ve ağaçların tek tek konumu tahmindir.

## Kaynaklar

© OpenStreetMap contributors (ODbL), bir bölümü Overture Maps Foundation dağıtımından · Microsoft Global ML Building Footprints ve Road Detections (ODbL) · Copernicus DEM GLO-30 © DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, sağlayan: ESA · © ESA WorldCover project 2021 (CC BY 4.0)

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

## Karagöl ve Balık Gölü
`config.mjs` içindeki `LAKES`. Her göle Şavşat'tan OSM'deki en kısa yol bağlanır: Karagöl 20,4 km (Veliköy üzerinden, 1625 m), Balık Gölü 25,6 km (Veliköy ve Pınarlı üzerinden, 2150 m). Yolun iki yanında 420 m ayrıntılı arazi vardır.
- **Gerçek:** yolların güzergâhı, göl kıyısı (OSM), yükseklik, orman ve çayır yerleri, evlerin yeri, Pansyon Karagöl adı ve yeri.
- **Tahmin:** OSM'de yazmayan kaplamalar (Karagöl'ün son bölümü bozuk asfalt, Pınarlı'dan sonrası toprak; gezi yazılarına göre), göl derinliği, iskele, sandal ve kamelyaların yeri.

## Şavşat Evi ve Seyir Tepesi
D010'un Yavuzköy'deki dar kıvrımı elle ayrıntılandırıldı: yerler `tools/seyir.mjs`, biçimler `src/seyir.js` içindedir.
- **Gerçek:** ana yolun biçimi (OSM), Şavşat Evi yolu, kıvrımın içindeki kestirme ve patika, otopark, kapı, tabela, yeşil köşk, taş duvar, jandarma noktası, bungalovlar, otobüs restoran ve ahşap seyir terasının varlığı ve yeri (birkaç metre şaşabilir).
- **Tahmin:** yapıların tam ölçüsü ve renk tonu, arka yüzleri, duvarın yüksekliği, terasın yönü, kamelyalardaki masalar, ağaçların tek tek yeri.
- `lot` etiketli yollar cep ve park yeridir; asfalt ana yol onların üstünde kalır. `k: 8` yapılar yalnız çarpışma içindir, modelleri `src/seyir.js` çizer.

## Kalanlar
1. Göllerde yürüyüş yolu, giriş kulübesi, kahverengi yön levhaları; Pınarlı'da beton yol bölümü.
2. Yavuzköy'de yalak, tel çit, ot biçilmiş teraslar ve kafes aydınlatma direkleri.
3. Zayıf telefonda ölçüm. Harita büyüdü: `terrain.bin` tek parça iniyor, daha da büyürse bölgelere ayrılmalı.
4. Artvin yolunda gerçek yol levhaları, Deriner barajı ve Artvin'in bilinen yapıları (fotoğraf gelirse).

## Yol türleri
`asphalt`, `town` (beton, parke), `broken` (bozuk asfalt), `gravel`, `dirt`. `roads[].src` kaynağını söyler:
- `osm`: OpenStreetMap'te yazılı gerçek kayıt.
- `class`: kaydı olmayan ana yol, asfalt sayılır.
- `rule`: kaydı olmayan yan yol. Ana yoldan 350 m sonra bozuk asfalt, 1,3 km sonra çakıl, 3 km sonra toprak olur; daha kötü bir kayıtlı yoldan sonra iyileşmez.

## Yol kenarı
`src/roadside.js` çalı, ot, çiçek, elektrik hattı, dere kayası ve bulutları ekler. Hattın varlığı sokak görüntülerinden bilinir; direk ve bitki yerleri tahmindir. `map.quality` (0,4 ile 1 arası) kare süresine göre görüş mesafesini ayarlar.
