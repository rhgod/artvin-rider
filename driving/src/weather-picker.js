// Menüdeki Hava sekmesi: üstte Artvin'in canlı havası, altında gök renginde seçenekler. Hava verisi weather.js'te.
import { describe } from './weather.js';

const CLOUD = 'M7 18a4 4 0 0 1-.4-8A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.6 8.5z', HIGH = 'M7 14a3.8 3.8 0 0 1-.4-7.6A5.8 5.8 0 0 1 17.8 6a4 4 0 0 1-.6 8z';
export const SKIES = {
  acik: { name: 'Açık', sky: '#8cc4ea', icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4', info: 'Yol kuru, görüş açık.' },
  bulutlu: { name: 'Bulutlu', sky: '#a8cde4', icon: 'M8 5.5V4M3.5 10H2M4.3 6.3L3.2 5.2M11.7 6.3l1.1-1.1M5 12.5A3.5 3.5 0 1 1 11 9M9 20a3.3 3.3 0 0 1-.2-6.6 5 5 0 0 1 9.6-.4 3.5 3.5 0 0 1-.4 7z', info: 'Güneş bulutların arasında, yol kuru.' },
  kapali: { name: 'Kapalı', sky: '#a5b0b7', icon: CLOUD, info: 'Güneş yok, yol kuru.' },
  sis: { name: 'Sisli', sky: '#d0d8da', icon: 'M4 7h12M8 11h12M4 15h13M9 19h9', info: 'Yalnız birkaç yüz metre ilerisi görünür.' },
  yagmur: { name: 'Yağmur', sky: '#6c7c87', dark: true, icon: `${HIGH}M9 17l-1 3M15 17l-1 3`, info: 'Görüş azalır, toprak yollar çamur olur.' },
  saganak: { name: 'Sağanak', sky: '#46545e', dark: true, icon: `${HIGH}M7 17l-1.5 4M12 17l-1.5 4M17 17l-1.5 4`, info: 'Görüş çok azalır, toprak yollar çamur olur.' },
  kar: { name: 'Kar', sky: '#e6edf1', icon: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5', info: 'Yol karlı ve kaygan, lastik izi kalır.' },
};
/** Canlı havaya en yakın seçenek; yalnız simgesi için */
const like = (w) => (w.snow ? 'kar' : w.rain > 0.75 ? 'saganak' : w.rain ? 'yagmur' : w.fog > 0.6 ? 'sis' : w.cloud > 0.8 ? 'kapali' : w.cloud > 0.25 ? 'bulutlu' : 'acik');
const icon = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/** onPick(id): '' canlı hava, yoksa weather.js PRESETS anahtarı */
export function createWeatherPicker(root, tab, onPick) {
  root.innerHTML = `<button type="button" id="live"><span></span><span><small></small><b></b></span></button><div id="skies" role="group" aria-label="Havayı kendin seç"></div><p id="weather-info"><span></span> <a href="https://open-meteo.com/" target="_blank" rel="noopener">Veri: Open-Meteo.com</a></p>`;
  const $ = (q) => root.querySelector(q), button = $('#live');
  const tiles = Object.entries(SKIES).map(([id, s]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.classList.toggle('dark', !!s.dark); b.style.background = s.sky; b.innerHTML = `${icon(s.icon)}<span>${s.name}</span>`;
    b.addEventListener('click', () => { b.blur(); onPick(id); }); return b;
  });
  $('#skies').append(...tiles); button.addEventListener('click', () => { button.blur(); onPick(''); });
  return {
    /** live: fromReport() sonucu ya da null; failed: son istek boşa çıktı */
    draw({ choice, live, failed }) {
      button.setAttribute('aria-pressed', !choice); for (const b of tiles) b.setAttribute('aria-pressed', b.dataset.id === choice);
      button.firstElementChild.innerHTML = icon(live ? SKIES[like(live)].icon : 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z');
      $('small').textContent = 'Artvin’de şu an'; $('b').textContent = live ? describe(live) : failed ? 'Alınamadı' : 'Bakılıyor…';
      $('#weather-info span').textContent = choice ? SKIES[choice].info : live ? 'Oyunda Artvin merkezin canlı havası var.' : failed ? 'Canlı hava gelene kadar hava açık. İstersen yukarıdan seç.' : '';
      $('#weather-info a').hidden = !live;
      tab.lastElementChild.textContent = choice ? SKIES[choice].name : live ? `Canlı${live.temp === null ? '' : `, ${Math.round(live.temp)}°`}` : 'Canlı';
    },
  };
}
