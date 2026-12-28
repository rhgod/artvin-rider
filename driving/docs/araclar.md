# Araçlar, versiyonlar ve puan

Sayılar `src/cars.js`, `src/styles.js` ve `src/config.js` içinde. Buradaki gerçek değerler 28 Aralık 2026'da toplandı.

## Kaynaklı değerler

| | VW Golf 7 1.4 TSI | Peugeot 2008 (2020) 1.2 PureTech 130 | Honda CR-V 2.0 (2002-2006) |
|---|---|---|---|
| Çekiş | Önden | Önden | Gerektiğinde dört çeker |
| Güç / tork | 90 kW / 200 Nm | 96 kW / 230 Nm | 110 kW / 192 Nm |
| 0-100 km/sa | 9,3 sn | 9,1-9,7 sn | 10,0 sn (manuel) |
| Azami hız | 203 km/sa | 198-202 km/sa | 177 km/sa |
| 100-0 fren (ADAC ölçümü) | 33,9 m (spor lastik) | 34,4-35,6 m (e-2008) | 44 m |
| Yerden yükseklik | 142 mm | 175 mm (tahmin) | 205 mm |

- Golf: [ADAC testi](https://assets.adac.de/image/upload/Autodatenbank/Autotest/AT4924_VW_Golf_1_4_TSI_BMT_Highline/VW_Golf_1_4_TSI_BMT_Highline.pdf), [ADAC katalog](https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/vw/golf/vii/233874/), [ölçüler](https://www.auto-data.net/en/volkswagen-golf-vii-3-door-1.6-tdi-105hp-45081)
- 2008 (ikinci kasa): [ADAC katalog](https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/peugeot/2008/2generation/308999/), [teknik veriler](https://www.motocaina.pl/wp-content/uploads/2021/02/Dane-techniczne-nowego-SUV-a-PEUGEOT-2008.pdf)
- CR-V: [ADAC testi](https://assets.adac.de/image/upload/Autodatenbank/Autotest/AT1173_Honda_CR_V_2_0i_ES_Automatik/Honda_CR_V_2_0i_ES_Automatik.pdf), [Honda teknik veriler](https://hondanews.com/en-US/releases/release-64ea815d6e8d0126225ce8004c34c80f-2002-honda-cr-v-specifications), [2.0 verileri](https://cars-data.com/en/honda/cr-v/2002/2-0i-ls-25807--25807/specs)

## Tahmin veya ayar olanlar

- 2008'in vites oranları bulunamadı; tahmin.
- Golf'ün vites oranları aynı şanzımanlı Skoda Yeti'den, CR-V'ninkiler Amerikan 2.4 modelinden.
- Golf ve 2008'in ön/arka ağırlık payı, ağırlık merkezi yükseklikleri, süspansiyon sertliği ve rölanti devri tahmin.
- CR-V'nin hava direnci, azami hızı tutsun diye ayarlandı.
- Zemin sayıları gerçek aralıklara yakın, oyun için seçilmiş değerler.

## Puan nasıl hesaplanıyor

`node tools/score.mjs --yol` yedi başlığa 0-10 puan verir ve ortalamasını alır: gerçeklik, klavyeyle kontrol, versiyonların farkı, zemin, yük, yolda sürüş, ses. Hedef aralıklar o dosyada yazılı ve bizim seçimimiz.
Fren hedefi, spor lastikli ADAC ölçümünden biraz uzundur (Golf 38 m, 2008 40 m), çünkü oyundaki araç standart lastikli sayılıyor.
Puan keyfi ve sesin kulağa nasıl geldiğini ölçmez. "Yolda" başlığını insan değil, klavye gibi süren bir program sürer.

## Araç modelleri

2008, ikinci kasaya göre yeniden çizildi. Oranlar [danyildizhs'in "2019 Peugeot 2008" modeline](https://sketchfab.com/models/e37ec909a7524d3ba339d09b6e0e5365) (Sketchfab, CC BY) bakılarak ölçüldü; model dosyası kullanılmadı. Siyah tavan GT donanımından.

Golf 7 ve 2005 makyajlı ikinci kasa CR-V de aynı yöntemle (`project` ve `greenhouse`, `src/car-models.js`) yeniden çizildi. Golf için [DR1KING100K'in modeline](https://sketchfab.com/models/3c86d324d56f4027b08cbd7ba5f10bbb) (Sketchfab, CC BY), CR-V için [Vikipedi'deki fotoğraflara](https://en.wikipedia.org/wiki/Honda_CR-V) bakıldı. Oranlar gözle ayarlandı.

Sırada: üç araçta küçük rötuşlar.
