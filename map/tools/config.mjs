// Harita bölümü. Yolu Artvin merkeze doğru uzatmak için "via" ve BBOX genişletilir.
export const ORIGIN = [41.2525, 42.3569];                  // (0,0) = Şavşat merkez
export const BBOX = [41.19, 42.195, 41.385, 42.530];       // güney, batı, kuzey, doğu (veri + uzak dağlar)
export const ROUTES = [
  // split: yol tek parça hesaplanır, buradan ikiye ayrılıp yazılır; east = doğuda kalan parça (yönü çevrilir, Şavşat'tan başlar)
  { id: 'savsat', name: 'Şavşat → Artvin yolu (ilk bölüm)', split: [41.2421, 42.3654], east: { id: 'yavuzkoy', name: 'Şavşat → Yavuzköy → Ardahan yolu' }, via: [[41.23908, 42.42704], [41.23219, 42.40214], [41.2234, 42.38052], [41.2421, 42.3654], [41.2525, 42.3569], [41.2553, 42.3400], [41.2584, 42.3248], [41.2841, 42.2332], [41.2838, 42.2312]] },
];
// Kent çevre yolu buradan (Söğütlü kavşağı) doğuda geniş ve taş duvarlı, batıda dar vadi yolu
export const VALLEY = [41.2558, 42.3351];
export const DETAIL = 1100;  // rotaya bu kadar yakın arazi ayrıntılı (m)
// Yolu baştan sona ayrıntılı kurulan köyler (OSM adı). Rota üstündeki köyler kendiliğinden kurulur.
export const VILLAGES = ['Köprüyaka', 'Elmalı', 'Avazanat', 'Susuz', 'Dalkırmaz', 'Kurudere'];
// Ayrıntılı kurulan köy: evleri ve köy içi yolları uydu verisinden (fetch-houses, lanes), r metre içinde
export const VILLAGE = { name: 'Yavuzköy', center: [41.2330, 42.3930], r: 1900 };
// OSM'de olmayan mahalleler (yerleri adres kaydına bakılarak yazıldı) ve adı düzeltilenler
export const QUARTERS = [['Balcılar', 41.23424, 42.40299], ['Sırt', 41.23532, 42.39492], ['Topçular', 41.23582, 42.38954], ['Düz', 41.22970, 42.38457], ['Ramadangil', 41.22300, 42.38229]];
export const CABINS = [[41.2293, 42.3933, 75], [41.2357, 42.4137, 90], [41.24608, 42.41790, 90]]; // ahşap bungalovlar: Seyir Tepesi virajı, Black Forest, Laşet
export const MOSQUE = [[41.2286, 42.3872]];
export const MASTS = [[41.24154, 42.38311], [41.24175, 42.38275]]; // köyün üstündeki sırtta vericiler
// Göller: yolu en kısa gerçek yoldan bağlanır; su kıyısı OSM'den
export const LAKES = [{ name: 'Karagöl', at: [41.30899, 42.48414] }, { name: 'Balık Gölü', at: [41.36601, 42.50446] }];
export const RENAME = { Yavuz: 'Yavuzköy' };
export const SPUR = 420;     // köy yolunun iki yanında ayrıntılı arazi (m)
export const RIVERS = { 'Berta Çayı': 6.5, 'Meydancık Çayı': 5 }; // yarı genişlik (m); diğer dereler 1.8
export const TOWN = { center: [41.2525, 42.3569], r: 1300 };       // apartmanlı ilçe merkezi
export const LANDMARKS = { castle: [41.2592266, 42.3268592], center: [41.2525, 42.3569], tibet: [41.3043736, 42.3893632], meydancik: [41.2841, 42.2332] };
