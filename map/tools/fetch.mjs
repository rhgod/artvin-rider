// OSM, yükseklik ve arazi örtüsü verisini indirir (data-src/). Harita alanı değişirse tekrar çalıştır.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { BBOX, VILLAGE, LAKES } from './config.mjs';
const out = new URL('../data-src/', import.meta.url);
const [s, w, n, e] = BBOX, b = `(${s},${w},${n},${e})`;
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
// Yükseklik: Copernicus GLO-30. Arazi örtüsü: ESA WorldCover 2021 (10 m, CC BY 4.0). Yalnızca gereken pencere okunur.
import { fromUrl } from 'geotiff';
async function crop(url, name, kind) {
  const img = await (await fromUrl(url)).getImage(), [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution(), m = .012;
  const a = Math.max(0, Math.floor((w - m - ox) / rx)), b = Math.min(img.getWidth(), Math.ceil((e + m - ox) / rx)), c = Math.max(0, Math.floor((n + m - oy) / ry)), d = Math.min(img.getHeight(), Math.ceil((s - m - oy) / ry));
  const [r] = await img.readRasters({ window: [a, c, b, d] });
  const arr = kind === 'u8' ? Uint8Array.from(r) : Int16Array.from(r, v => Math.round(v * 8));
  fs.writeFileSync(new URL(name + '.bin.gz', out), zlib.gzipSync(Buffer.from(arr.buffer)));
  fs.writeFileSync(new URL(name + '.json', out), JSON.stringify({ lon0: ox + a * rx, lat0: oy + c * ry, dx: rx, dy: ry, w: b - a, h: d - c }));
  console.log(name, b - a, d - c);
}
const LA = Math.floor(s), LO = Math.floor(w), p2 = (v, k) => String(v).padStart(k, '0');
const D = `Copernicus_DSM_COG_10_N${p2(LA, 2)}_00_E${p2(LO, 3)}_00_DEM`;
await crop(`https://copernicus-dem-30m.s3.amazonaws.com/${D}/${D}.tif`, 'dem', 'i16');
const A3 = v => Math.floor(v / 3) * 3;
await crop(`https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N${p2(A3(s), 2)}E${p2(A3(w), 3)}_Map.tif`, 'cover', 'u8');
