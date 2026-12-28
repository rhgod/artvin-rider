# Artvin Rider

Şavşat'ın gerçek yollarında geçen low poly sürüş oyunu: Three.js, Rapier, Vite, düz JS. Arayüz, yorumlar ve belgeler Türkçe.
Canlı: https://rhgod.github.io/artvin-rider/ (`?harita=savsat`), harita gezgini `/map/`.

## Yapı
- `driving/`: oyunun kendisi. `src/main.js` her şeyi bağlar; `map/src` ve `radio/src` kodunu doğrudan içe aktarır.
- `map/`: gerçek veriden üretilen harita, minimap, M haritası, navigasyon, uçuş (`src/ui/`).
- `radio/`: 8-bit şarkılar ve araç ekranı (`src/screen.js`).

Bir alana dokunmadan önce yalnız o klasörün `README.md` dosyasını oku.

## Komutlar
```
cd driving && npm ci && npm run dev    # oyun, harita dahil
cd driving && npm test                 # 3-4 dakika; çalışırken yalnız ilgili dosya: node --test test/head.test.js
cd map && npm ci && npm test           # yol ve navigasyon denetimi
cd radio && npm test
```
`?auto` aracı kendi sürer; `?auto` ya da `?dev` konsolda `window.artvin` açar.

## Nereyi değiştirmeli
- Araç verisi `driving/src/cars.js`, modeli `car-models.js`, 6 sürüş versiyonu `styles.js`, zemin tutuşu `config.js`.
- Karakter ve yürüme `driving/src/foot/`, tuşlar `input.js`, sesler `sound.js`.
- Köy, göl, rota `map/tools/config.mjs`; dükkân adları `places.mjs`; Şavşat Evi ve Seyir Tepesi `seyir.mjs` + `map/src/seyir.js`.

## Dikkat
- Metre, +Y yukarı. Harita: x doğu, z güney, (0,0) Şavşat merkez. Araç ve karakter: +Z ileri, +X sol.
- `map/public/data/` üretilir, elle düzenleme. `npm run map` için önce `npm run fetch` ve `node tools/fetch-houses.mjs` gerekir (`data-src/` git dışında).
- `main`'e her gönderim siteyi yayınlar. CI yalnız `driving` testlerini çalıştırır; `map` ve `radio` testlerini kendin çalıştır.
- Zemin türleri birkaç dosyada tekrar eder; yenisini eklerken `grep -rl broken driving/src map/src map/tools` ile hepsini bul.
- Fizik (`simulation.js`, `vehicle.js`, `walker.js`) ekransız çalışır; DOM ekleme.
- Repo herkese açık: kişisel fotoğraf, özel kişilerin adı, Google görüntüsü ve hakkı belirsiz şarkı koyma. Harita verisi açık kaynaktan gelir, kaynağı README'ye yazılır.
- Haritada gerçek ile tahmini README'de ayrı tut.
