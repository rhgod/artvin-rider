# Radyo

Araba radyosu için 8-bit şarkılar. Sesler tarayıcıda Web Audio ile üretilir, ses dosyası yoktur.

```js
import { createRadio } from './src/radio.js';
import song from './songs/ata-bari.js';
const radio = createRadio({ ctx, out, songs: [song], volume: 0.6 }); // ctx: AudioContext, out: bağlanacağı düğüm
radio.play(); radio.stop(); radio.toggle(); radio.next(); radio.select(2);
radio.setVolume(0.4); radio.setSpeaker(true); // küçük araba hoparlörü etkisi
radio.onChange(({ playing, song, volume }) => {});
```

`npm test` notaları ve arayüzü sınar. `npm run page` tek dosyalık dinleme sayfasını `dist/index.html` olarak yazar.

## Şarkılar ve haklar

| Şarkı | Kaynak nota | Hak durumu |
| --- | --- | --- |
| Ata Barı | TRT THM oyun havası no 139 (kaynak "Artvin ekibi", derleyen ve notalayan Muzaffer Sarısözen) | Besteci kaydı yok, topluluktan derlenmiş; 1936-37'de Artvin Barı adıyla biliniyordu. |
| Karşıda çevirmeler | TRT THM no 728 (Şavşat, kaynak kişi Vasfi Akyol, derleyen Sarısözen, 1946) | Besteci kaydı bulunmadı. |
| Cilveloy | TRT THM no 1109 "İndim dere ırmağa" (kaynak kişi Osman Aksu, derleyen Sarısözen, 1949) | SymbTr'de "Anonim". Besteci iddiası bulunmadı. |
| Çayeli'nden öteye | TRT THM repertuvar no 1765 (kaynak kişi Dursun Tanyaş, derleyen ve notalayan Yücel Paşmakçı) | **Belirsiz.** TRT kâğıdı besteci yazmıyor, SymbTr "Anonim" diyor. Aydınlık (17.05.2020) Tanyaş'ın bestelediğini, Vikipedi sözleri kardeşiyle yazdığını söylüyor. Tanyaş 2009'da öldü. |

MESAM kayıtlarına bakılamadı; tablo hukuki görüş değildir. Çayeli'nden öteye, durumu netleşmeden herkese açık siteye ve depoya konmaz.
SymbTr'deki bağımsız kayıtlarla karşılaştırma: Ata Barı ve Cilveloy birebir aynı, Çayeli'nden öteye'nin 48 ana vuruşu aynı (süslemeler farklı). Karşıda çevirmeler için ikinci kaynak yok, yalnız TRT kâğıdından okundu. SymbTr'den veri kopyalanmadı.

## Araç ekranı

`src/screen.js`: 8-bit radyo, YouTube ve Spotify uygulamaları olan ekran. Denemek için klasörü bir yerel sunucuyla açıp `screen.html`'e git.

```js
import { createScreen } from '../../radio/src/screen.js';
const screen = createScreen({ audio: () => sound.radio }); // { ctx, input } ya da null
screen.toggle(); // örneğin K tuşu ve ekrandaki "Müzik" düğmesi
```

Oyuna bağlarken:
- Bir tuş (öneri: K) ve bir düğme `screen.toggle()` çağırmalı. Ses, oyunun `radio` ses kanalına bağlanır; radyonun düzeyi oradan ayarlanır.
- Ekran sağ altta 420 piksel genişliğinde bir HTML panelidir (`.car-screen`). Hız göstergesi ve dokunmatik düğmelerle çakışırsa yeri CSS ile değişmeli. Üstüne HUD çizilmemeli, YouTube penceresi 200x200 pikselden küçülmemeli.
- Oyunun "sesi kapat" tuşu YouTube ve Spotify'ı susturmaz; ayrıca `screen.stop()` çağrılmalı. Onların ses düzeyi kendi oynatıcılarında ayarlanır.

Bilinen sınırlar: gerçek CarPlay alıcısı Apple lisanslı donanım ister, web sayfası olamaz. Spotify, giriş yapmayanlara kısa önizleme çalar. Ekran kapanınca YouTube ve Spotify durur (YouTube arka planda çalmayı yasaklıyor), 8-bit radyo çalmaya devam eder.

Yerel denemede (127.0.0.1) plak şirketi videoları "This video is unavailable" der; aynı videolar rhgod.github.io adresinde çalıyor (28.12.2026'da denendi).
