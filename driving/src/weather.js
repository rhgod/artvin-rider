// Artvin merkezin anlık havası: Open-Meteo (ücretsiz, anahtarsız, CC BY 4.0, ticari olmayan kullanım).
// Ekransız çalışır; görünüm weather-view.js içinde.
export const PLACE = { name: 'Artvin', lat: 41.1828, lon: 41.8183 };
export const SOURCE = `https://api.open-meteo.com/v1/forecast?latitude=${PLACE.lat}&longitude=${PLACE.lon}&current=temperature_2m,weather_code,cloud_cover,visibility,snow_depth,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timezone=auto`;

/** WMO hava kodu -> yağmur ya da kar şiddeti (0-1) */
const RAIN = { 51: 0.2, 53: 0.3, 55: 0.4, 56: 0.25, 57: 0.4, 61: 0.4, 63: 0.65, 65: 1, 66: 0.45, 67: 0.85, 80: 0.45, 81: 0.7, 82: 1, 95: 0.8, 96: 0.9, 99: 1 };
const SNOW = { 71: 0.35, 73: 0.65, 75: 1, 77: 0.25, 85: 0.5, 86: 0.9 };

function label(code) {
  if (code >= 95) return 'Gök gürültülü';
  if (code >= 85) return 'Kar sağanağı';
  if (code >= 80) return 'Sağanak';
  if (code >= 71) return 'Kar yağışlı';
  if (code >= 61) return 'Yağmurlu';
  if (code >= 51) return 'Çiseliyor';
  if (code >= 45) return 'Sisli';
  return ['Açık', 'Az bulutlu', 'Parçalı bulutlu', 'Kapalı'][code] ?? 'Bulutlu';
}

/** Open-Meteo "current" nesnesi -> oyunun havası. Eksik ya da bozuk veride null. */
export function fromReport(now) {
  const code = now?.weather_code;
  if (!Number.isFinite(code)) return null;
  const num = (v, or) => (Number.isFinite(v) ? v : or), clamp = (v) => Math.min(1, Math.max(0, v));
  const rain = RAIN[code] ?? 0, snow = SNOW[code] ?? 0;
  // Kodda sis yoksa da görüş 2 km'nin altına inince hava puslanır
  const fog = code === 45 || code === 48 ? 1 : clamp((2000 - num(now.visibility, 1e5)) / 1800);
  const cloud = Math.max(clamp(num(now.cloud_cover, code * 33) / 100), rain || snow ? 0.85 : 0);
  // Rüzgâr geldiği yönle verilir (0 = kuzey); oyunda x doğu, z güney
  const a = (num(now.wind_direction_10m, 0) * Math.PI) / 180, v = Math.min(12, num(now.wind_speed_10m, 0));
  // Yerin hali: yağan ya da yerde duran (snow_depth, metre) kar zemini örter; yağmur toprak yolu çamur yapar
  const depth = num(now.snow_depth, 0);
  const white = Math.max(depth > 0.01 ? clamp(0.6 + depth * 4) : 0, snow ? clamp(0.75 + snow * 0.25) : 0);
  const ground = { snow: white, mud: !white && rain ? clamp(0.55 + rain * 0.6) : 0 };
  return { ground, label: label(code), temp: num(now.temperature_2m, null), rain, snow, fog, cloud, wind: { x: -Math.sin(a) * v, z: Math.cos(a) * v } };
}

/** Adrese ?hava=kar gibi yazıp denemek için */
export const PRESETS = {
  acik: { weather_code: 0, cloud_cover: 0 },
  bulutlu: { weather_code: 2, cloud_cover: 55 },
  kapali: { weather_code: 3, cloud_cover: 100 },
  sis: { weather_code: 45, cloud_cover: 100 },
  yagmur: { weather_code: 63, cloud_cover: 100, wind_speed_10m: 3, wind_direction_10m: 300 },
  saganak: { weather_code: 82, cloud_cover: 100, wind_speed_10m: 8, wind_direction_10m: 300 },
  kar: { weather_code: 73, cloud_cover: 100, wind_speed_10m: 2, wind_direction_10m: 30 },
};

export const describe = (w) => `${w.label}${w.temp === null ? '' : `, ${Math.round(w.temp)}°`}`;

/** Alınamazsa null döner; oyun olağan açık havayla sürer. */
export async function fetchWeather(get = globalThis.fetch) {
  try {
    const ask = (url) => get(url, { signal: AbortSignal.timeout(8000) });
    let res = await ask(SOURCE);
    // İstek geri çevrilirse yerdeki kar sorulmadan yeniden denenir: hava büsbütün kaybolmasın
    if (!res.ok) res = await ask(SOURCE.replace('snow_depth,', ''));
    return res.ok ? fromReport((await res.json()).current) : null;
  } catch {
    return null;
  }
}
