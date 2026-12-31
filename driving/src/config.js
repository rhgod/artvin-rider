// Araç + sürüş versiyonu + yük birleşip fiziğin kullandığı tek ayara dönüşür.
import { CARS, DEFAULT_CAR } from './cars.js';
import { DEFAULT_STYLE, STYLES } from './styles.js';

/**
 * load: araçtaki yolcu ve eşyalar. Her biri { kg, x, y, z }; y zeminden yükseklik, z öne doğru (metre).
 * İleride "kaç kişi, kaç valiz" özelliği yalnızca bu listeyi dolduracak.
 */
export function makeSetup({ car = DEFAULT_CAR, style = DEFAULT_STYLE, tweaks = {}, load = [] } = {}) {
  return { carId: car, styleId: style, car: CARS[car], ...STYLES[style], ...tweaks, load };
}

/** Koltuk ve bagaj yerleri, yük listesi kurarken kullanılır. */
export function seat(car, slot, kg = 75) {
  const c = CARS[car], half = c.wheelbase / 2;
  const at = {
    driver: [0.36, 0.62, 0.05], front: [-0.36, 0.62, 0.05], rearLeft: [0.4, 0.62, -0.8], rearMid: [0, 0.64, -0.8], rearRight: [-0.4, 0.62, -0.8],
    trunk: [0, 0.72, -half - 0.35], roof: [0, c.height + 0.15, -0.15],
  }[slot];
  return { kg, x: at[0], y: at[1] + (slot === 'roof' ? 0 : c.clearance - 0.14), z: at[2] };
}

/**
 * Zemin türleri. grip: tutuş, slide: kayarken kalan tutuş, peak: en iyi tutuşun geldiği kaymanın genişliği,
 * drag: yuvarlanma direnci, rough: tekerleğe gelen tümseklerin yüksekliği (m), wave: tümsek boyu (m).
 */
export const SURFACES = {
  asphalt: { grip: 1, slide: 0.8, peak: 1, drag: 0.012, rough: 0.001, wave: 3, label: 'Asfalt' },
  wet: { grip: 0.72, slide: 0.72, peak: 1, drag: 0.014, rough: 0.001, wave: 3, label: 'Islak asfalt' },
  town: { grip: 0.93, slide: 0.8, peak: 1, drag: 0.014, rough: 0.003, wave: 1.6, label: 'Beton' },
  broken: { grip: 0.9, slide: 0.82, peak: 1.1, drag: 0.02, rough: 0.028, wave: 2.4, label: 'Bozuk asfalt' },
  gravel: { grip: 0.62, slide: 0.92, peak: 2, drag: 0.028, rough: 0.016, wave: 1.2, loose: 1, label: 'Çakıl' },
  dirt: { grip: 0.56, slide: 0.9, peak: 1.9, drag: 0.04, rough: 0.042, wave: 2, loose: 1, label: 'Toprak yol' },
  ground: { grip: 0.48, slide: 0.92, peak: 2.3, drag: 0.075, rough: 0.055, wave: 1.9, loose: 1, label: 'Arazi' },
  // Havaya bağlı haller; haritada yoktur, underfoot() seçer
  mud: { grip: 0.42, slide: 0.92, peak: 2.4, drag: 0.07, rough: 0.048, wave: 2, loose: 1, label: 'Çamur' },
  snowroad: { grip: 0.55, slide: 0.9, peak: 1.6, drag: 0.025, rough: 0.004, wave: 2, label: 'Karlı yol' },
  snow: { grip: 0.4, slide: 0.92, peak: 2.3, drag: 0.09, rough: 0.04, wave: 1.9, loose: 1, label: 'Kar' },
};

/** false: kar ve çamur yalnız görünür, araba eskisi gibi tutar. Kayganlığın ayarı SURFACES içinde. */
export const WEATHER_GRIP = true;

/**
 * Tekerleğin altında asıl ne var: haritadaki zemin türü ve yerin hali ({ snow, mud }, 0-1).
 * Karda yol dışı ve toprak/çakıl "Kar", kaplamalı yol "Karlı yol" olur; yağmurda yalnız toprak yol çamurlaşır.
 */
export function underfoot(surface, cover) {
  if (cover?.snow > 0.3) return ['ground', 'dirt', 'gravel'].includes(surface) ? 'snow' : 'snowroad';
  return cover?.mud > 0.3 && surface === 'dirt' ? 'mud' : surface;
}
