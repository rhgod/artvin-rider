// Şavşat Evi ve Şavşat Seyir Tepesi: D010'un Yavuzköy'deki dar kıvrımı.
// OSM'de çizilmemiş ara yollar, cepler ve yapılar. Yerler sokak ve uydu görüntülerine bakılıp göz kararı yazıldı
// (birkaç metre şaşabilir); birim oyun metresi: x doğu, z güney, (0,0) = Şavşat merkez.
// lot: yolun iki yanına eklenen genişlik (cep ve park yeri). join: uç, en yakın yola bağlanır.
export const PATHS = [
  { note: 'Şavşat Evi yolu', tags: { highway: 'service', surface: 'concrete' }, join: 'a', p: [[3222, 2455], [3228, 2438], [3249.7, 2420.3], [3279, 2400.7], [3290, 2383.5], [3288, 2368.8], [3275.2, 2357], [3264.4, 2350.1], [3239.9, 2329.5], [3215.3, 2300], [3212.9, 2285.3], [3221.2, 2276.5], [3246, 2278], [3262, 2282.5], [3277, 2294]] },
  { note: 'restoranın önü', tags: { highway: 'service', surface: 'concrete' }, join: 'ab', p: [[3277, 2294], [3284, 2309], [3303.7, 2328.6], [3325, 2346.7], [3327, 2359], [3303.7, 2359], [3275.2, 2357]] },
  { note: 'bungalovların yolu', tags: { highway: 'service', surface: 'concrete' }, join: 'a', p: [[3277, 2294], [3275.5, 2266], [3273.5, 2242], [3272.5, 2203]] },
  { note: 'Otopart', tags: { highway: 'service', surface: 'gravel' }, join: 'a', p: [[3327, 2359], [3355.2, 2357], [3382, 2350.5]] },
  { note: 'kıvrımın içindeki kestirme', tags: { highway: 'service', surface: 'gravel' }, join: 'ab', p: [[3203, 2508], [3176, 2510.7], [3124.5, 2526.5], [3085.2, 2546], [3050.8, 2560.8], [3038.5, 2575.5], [3022, 2596], [3006, 2603]] },
  { note: 'Seyir Tepesi patikası', tags: { highway: 'track', surface: 'dirt' }, join: 'a', p: [[3180, 2510.5], [3168.6, 2538.7], [3149, 2563.2], [3127, 2582.9], [3119.5, 2607.4], [3117, 2640], [3117, 2652]] },
  { note: 'otopark cebi', tags: { highway: 'service', surface: 'gravel' }, lot: 5.6, join: 'ab', p: [[3223, 2451], [3212, 2463], [3201, 2478], [3192.5, 2495], [3187, 2509.5]] },
  { note: 'jandarma noktasının önü', tags: { highway: 'service', surface: 'asphalt' }, lot: 9.2, join: 'ab', p: [[3227, 2441], [3242, 2443], [3258, 2441], [3276, 2441.5], [3294, 2446], [3308, 2456]] },
  { note: 'otobüs restoranın önü', tags: { highway: 'service', surface: 'asphalt' }, lot: 8.4, join: 'ab', p: [[3541, 2510], [3556, 2520], [3575, 2522.5], [3594, 2521], [3608, 2515], [3621, 2500]] },
];
// Kıvrımda asfalt genişler: [x, z, yarıçap, ek yarı genişlik]
export const WIDE = [[3240, 2462, 85, 1.7]];
// Kendi modeli olan yapılar; yakındaki uydu tabanı çizilmez. [ad, x, z, dönüş (yerel +z'nin baktığı yön), taban genişlik, derinlik, yükseklik]
export const SPOTS = [
  ['kapi', 3228.1, 2437.8, -.596], ['evi-tabela', 3236, 2430.5, .15], ['kosk', 3213.2, 2449.6, .25, 9, 6.5, 4], ['beton', 3204.4, 2454.5, .5, 3.2, 1.6, 2],
  ['mezar', 3217.6, 2437.2, .72, 8.4, 6, 1.4], ['kamelya', 3194.5, 2462.5, 1.1, 7.2, 4.4, 2.8], ['jandarma', 3262, 2432.6, -.03, 11.4, 4, 3], ['kabin', 3281, 2433.2, -.12, 3.2, 2.4, 2.5],
  ['otobus', 3598.6, 2522.4, Math.PI, 10.8, 2.5, 3], ['kamelya-kirmizi', 3584, 2527.5, Math.PI, 6, 4, 2.8], ['kamelya-kirmizi', 3574.5, 2528.5, Math.PI, 8, 5, 2.8], ['teras', 3117, 2662, -.2],
];
export const HIDE = [[3213, 2450, 5], [3219, 2438, 5], [3225.8, 2405.4, 3]]; // yerine model konan ya da yerinde görülmeyen uydu tabanları
export const POINTS = { flag: [3254.6, 2434], lamp: [3233.4, 2441.2], truck: [3194, 2490, -.32], hill: [3190, 2519, 1.2] };
// Yol boyunca moloz taş duvar: [x, z, yolun üstündeki yükseklik]
export const WALL = [[3234.2, 2438.4, .7], [3238, 2433.4, 1.3], [3246, 2430.6, 2], [3258, 2429.2, 2.6], [3276, 2429.7, 2.7], [3292, 2433.6, 2.4]];
// Ahşap, yeşil çatılı restoran binaları ve bungalovlar: [x, z, yarıçap, çatı rengi (PALETTE.roofs sırası)]
export const CHALETS = [[3268, 2313, 6, 5], [3241, 2298, 6, 5], [3254, 2240, 48, 4], [3264, 2287, 5, 3], [3360, 2341, 24, 3, 0], [3283, 2468, 7, 3, 0]];
