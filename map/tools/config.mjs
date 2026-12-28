// Harita bölümü. Yolu Artvin merkeze doğru uzatmak için "via" ve BBOX genişletilir.
export const ORIGIN = [41.2525, 42.3569];                  // (0,0) = Şavşat merkez
export const BBOX = [41.205, 42.195, 41.312, 42.405];      // güney, batı, kuzey, doğu (veri + uzak dağlar)
export const ROUTES = [
  { id: 'savsat', name: 'Şavşat → Artvin yolu (ilk bölüm)', via: [[41.2421, 42.3654], [41.2525, 42.3569], [41.2553, 42.3400], [41.2584, 42.3248], [41.2841, 42.2332], [41.2838, 42.2312]] },
];
// Kent çevre yolu buradan (Söğütlü kavşağı) doğuda geniş ve taş duvarlı, batıda dar vadi yolu
export const VALLEY = [41.2558, 42.3351];
export const DETAIL = 1100;  // rotaya bu kadar yakın arazi ayrıntılı (m)
// Yolu baştan sona ayrıntılı kurulan köyler (OSM adı). Rota üstündeki köyler kendiliğinden kurulur.
export const VILLAGES = ['Köprüyaka', 'Elmalı', 'Avazanat', 'Susuz', 'Dalkırmaz', 'Kurudere'];
export const SPUR = 420;     // köy yolunun iki yanında ayrıntılı arazi (m)
export const RIVERS = { 'Berta Çayı': 6.5, 'Meydancık Çayı': 5 }; // yarı genişlik (m); diğer dereler 1.8
export const TOWN = { center: [41.2525, 42.3569], r: 1300 };       // apartmanlı ilçe merkezi
export const LANDMARKS = { castle: [41.2592266, 42.3268592], center: [41.2525, 42.3569], tibet: [41.3043736, 42.3893632], meydancik: [41.2841, 42.2332] };
