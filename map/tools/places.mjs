// Tabelası asılan gerçek yerler: [ad, tür, enlem, boylam, kaynak]
// kaynak: osm = OpenStreetMap · bakıldı = Google Haritalar'da tek tek bakıldı · yaklaşık = yeri haritadan göz kararı okundu
// Adlar düz yazıdır, logo kullanılmaz. Yanlış ya da kapanmış yerleri buradan düzeltin, sonra "npm run map".
export const PLACES = [
  ['Şavşat Devlet Hastanesi', 'hastane', 41.25676, 42.35070, 'osm'],
  ['Toplum Sağlığı Merkezi', 'saglik', 41.25104, 42.36185, 'bakıldı'],
  ['Şavşat 1 Nolu ASM', 'saglik', 41.25132, 42.36179, 'bakıldı'],
  ['Şavşat Eczanesi', 'eczane', 41.25235, 42.35886, 'osm'], ['Merkez Eczanesi', 'eczane', 41.25196, 42.35812, 'osm'], ['Özcan Eczanesi', 'eczane', 41.25215, 42.35768, 'osm'],
  ['Serhat Eczanesi', 'eczane', 41.25212, 42.35709, 'osm'], ['Özışık Eczanesi', 'eczane', 41.25233, 42.35717, 'osm'],
  ['Şavşat Kaymakamlığı', 'resmi', 41.25158, 42.36065, 'osm'], ['Şavşat Belediyesi', 'resmi', 41.25264, 42.35754, 'osm'], ['Şavşat Adliyesi', 'resmi', 41.25270, 42.35707, 'osm'],
  ['İlçe Emniyet Müdürlüğü', 'resmi', 41.25131, 42.36093, 'osm'], ['Orman İşletme Müdürlüğü', 'resmi', 41.25345, 42.35351, 'osm'], ['Şavşat İtfaiyesi', 'itfaiye', 41.25503, 42.34904, 'osm'],
  ['Şavşat Otobüs Terminali', 'resmi', 41.24984, 42.36112, 'osm'],
  ['Atatürk Ortaokulu', 'okul', 41.25137, 42.35999, 'osm'], ['Atatürk İlkokulu', 'okul', 41.25168, 42.35984, 'osm'], ['İmam Hatip Ortaokulu ve Lisesi', 'okul', 41.25194, 42.35971, 'osm'], ['Şavşat Anadolu Lisesi', 'okul', 41.25549, 42.34710, 'osm'],
  ['Ziraat Bankası', 'banka', 41.25288, 42.35734, 'osm'], ['Halkbank', 'banka', 41.25241, 42.35778, 'osm'],
  ['A101', 'market', 41.25282, 42.35415, 'osm'], ['A101', 'market', 41.25212, 42.36027, 'osm'], ['BİM', 'market', 41.25357, 42.35212, 'osm'], ['ŞOK', 'market', 41.25026, 42.36124, 'osm'], ['ŞOK', 'market', 41.25502, 42.35079, 'osm'],
  ['Harfana Market', 'market', 41.25312, 42.35575, 'bakıldı'], ['Bonmar Market', 'market', 41.25198, 42.35727, 'bakıldı'], ['Ustalar Market', 'market', 41.25295, 42.35432, 'bakıldı'], ['Ekomini', 'market', 41.25332, 42.35282, 'bakıldı'], ['Bizim Market', 'market', 41.24603, 42.36304, 'bakıldı'],
  ['Panayır Mağazası', 'dukkan', 41.25254, 42.35828, 'osm'], ['Yençaroğlu Ticaret', 'dukkan', 41.25274, 42.35436, 'osm'], ['Arçelik', 'dukkan', 41.25230, 42.35796, 'bakıldı'], ['Vestel Köroğlu', 'dukkan', 41.25291, 42.35607, 'bakıldı'], ['Koton & Collezione', 'dukkan', 41.25260, 42.35775, 'bakıldı'], ['Damla Çiçek Dünyası', 'dukkan', 41.25254, 42.35813, 'bakıldı'],
  ['Petrol Ofisi', 'akaryakit', 41.25363, 42.35174, 'osm'],
  ['Hacıalioğlu Çiğ Köfte', 'lokanta', 41.25246, 42.35842, 'osm'], ['Adı Yörem Çiğ Köfte', 'lokanta', 41.25214, 42.35883, 'osm'], ['Pansyon Karagöl', 'otel', 41.30905, 42.48243, 'osm'], ['Tavacı Faruk', 'lokanta', 41.23326, 42.39256, 'osm'], ['Şavşat Evi Restorant', 'lokanta', 41.23170, 42.39599, 'bakıldı'], ['Otopart', 'lokanta', 41.23145, 42.39706, 'bakıldı'], ['Black Forest Hotel', 'otel', 41.23570, 42.41370, 'bakıldı'], ['Laşet Motel Bungalov', 'otel', 41.24608, 42.41790, 'osm'],
  ['Şavşat Merkez Lokantası', 'lokanta', 41.25203, 42.35691, 'bakıldı'], ['Yörem Kete Evi', 'lokanta', 41.25230, 42.35849, 'bakıldı'], ['Tatlı Mola', 'lokanta', 41.25016, 42.36062, 'bakıldı'], ['Zirve Ocakbaşı', 'lokanta', 41.25411, 42.35102, 'bakıldı'], ['Efkar Tepesi Restoran', 'lokanta', 41.25710, 42.34687, 'bakıldı'], ['The Velta Cafe & Restaurant', 'lokanta', 41.24166, 42.36523, 'bakıldı'],
  ['Livane Cağ Döner', 'lokanta', 41.25152, 42.35836, 'yaklaşık'], ['Lezzet Durağı', 'lokanta', 41.25285, 42.35763, 'yaklaşık'],
  ['Şavşat Köşk Otel', 'otel', 41.25653, 42.35461, 'bakıldı'], ['Otel 7 Mart', 'otel', 41.25239, 42.35610, 'bakıldı'], ['Beykonağı Otel', 'otel', 41.25224, 42.35730, 'bakıldı'], ['Saray Otel Restaurant', 'otel', 41.25467, 42.35057, 'bakıldı'], ['Otel Gece Yıldızı', 'otel', 41.24923, 42.36174, 'bakıldı'], ['Yeşilvadi Turistik Otel', 'otel', 41.24585, 42.36315, 'bakıldı'],
  ['Merkez Camii', 'cami', 41.25294, 42.35609, 'osm'], ['Kemal Paşa Camii', 'cami', 41.25226, 42.36019, 'osm'], ['Söğütlü Mahallesi Camii', 'cami', 41.25656, 42.33911, 'osm'],
];
