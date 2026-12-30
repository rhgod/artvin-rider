// OSM, yükseklik ve arazi örtüsü verisini indirir (data-src/). Harita alanı değişirse tekrar çalıştır.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { BBOX, VILLAGE, LAKES } from './config.mjs';
const out = new URL('../data-src/', import.meta.url);
const [s, w, n, e] = BBOX, b = `(${s},${w},${n},${e})`;
// `node tools/fetch.mjs dem` yalnız yükseklik ve arazi örtüsünü indirir (yollar fetch-overture.py'den geliyorsa)
if (process.argv[2] !== 'dem') {
const q = `[out:json][timeout:120];(
way["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential)(_link)?$"]${b};
way["highway"="track"](around:${VILLAGE.r},${VILLAGE.center});${LAKES.map(l => `way["highway"~"^(track|service)$"](around:5000,${l.at});`).join('')}way["power"="line"]${b};
way["building"]${b};way["natural"]${b};way["landuse"]${b};way["waterway"]${b};
nwr["historic"]${b};nwr["amenity"="place_of_worship"]${b};node["place"]${b};
relation["natural"="water"]${b};);out body geom;`;
const r = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'lowpoly-map-builder/0.1' } });
if (!r.ok) throw new Error('Overpass ' + r.status);
fs.writeFileSync(new URL('osm.json', out), JSON.stringify(await r.json()));
}
// Yükseklik: Copernicus GLO-30. Arazi örtüsü: ESA WorldCover 2021 (10 m, CC BY 4.0). Yalnızca gereken pencere okunur.
import { fromUrl } from 'geotiff';
// Alan birden çok karoya yayılabilir: istenen pencere hepsinden okunup birleştirilir
async function crop(urls, name, kind) {
  const m = .012; let meta, arr;
  for (const url of urls) {
    const img = await (await fromUrl(url)).getImage(), [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution();
    if (!meta) { const W = Math.ceil((e - w + 2 * m) / rx), H = Math.ceil((s - n - 2 * m) / ry); meta = { lon0: w - m, lat0: n + m, dx: rx, dy: ry, w: W, h: H }; arr = kind === 'u8' ? new Uint8Array(W * H) : new Int16Array(W * H); }
    const x0 = Math.round((meta.lon0 - ox) / rx), y0 = Math.round((meta.lat0 - oy) / ry); // bu karoda pencerenin sol üstü
    const a = Math.max(0, x0), b = Math.min(img.getWidth(), x0 + meta.w), c = Math.max(0, y0), d = Math.min(img.getHeight(), y0 + meta.h); if (a >= b || c >= d) continue;
    const [r] = await img.readRasters({ window: [a, c, b, d] });
    for (let j = c; j < d; j++) for (let i = a; i < b; i++) { const v = r[(j - c) * (b - a) + i - a]; arr[(j - y0) * meta.w + i - x0] = kind === 'u8' ? v : Math.round(v * 8); }
  }
  fs.writeFileSync(new URL(name + '.bin.gz', out), zlib.gzipSync(Buffer.from(arr.buffer)));
  fs.writeFileSync(new URL(name + '.json', out), JSON.stringify(meta));
  console.log(name, meta.w, meta.h);
}
const p2 = (v, k) => String(v).padStart(k, '0'), span = (a, b, step) => Array.from({ length: Math.floor(b / step) - Math.floor(a / step) + 1 }, (_, i) => (Math.floor(a / step) + i) * step);
const dems = span(s, n, 1).flatMap(la => span(w, e, 1).map(lo => { const D = `Copernicus_DSM_COG_10_N${p2(la, 2)}_00_E${p2(lo, 3)}_00_DEM`; return `https://copernicus-dem-30m.s3.amazonaws.com/${D}/${D}.tif`; }));
await crop(dems, 'dem', 'i16');
await crop(span(s, n, 3).flatMap(la => span(w, e, 3).map(lo => `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N${p2(la, 2)}E${p2(lo, 3)}_Map.tif`)), 'cover', 'u8');
