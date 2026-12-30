import fs from 'node:fs';
import zlib from 'node:zlib';
import { BBOX, ORIGIN } from './config.mjs';
export { BBOX, ORIGIN };
const K = 6371008.8 * Math.PI / 180, C = Math.cos(ORIGIN[0] * Math.PI / 180);
export const toXZ = (lat, lon) => [(lon - ORIGIN[1]) * C * K, -(lat - ORIGIN[0]) * K];
export const toLL = (x, z) => [ORIGIN[0] - z / K, ORIGIN[1] + x / C / K];
const src = new URL('../data-src/', import.meta.url);
const load = (n, T) => { const b = zlib.gunzipSync(fs.readFileSync(new URL(n + '.bin.gz', src))); return { ...JSON.parse(fs.readFileSync(new URL(n + '.json', src))), a: new T(b.buffer, b.byteOffset, b.byteLength / T.BYTES_PER_ELEMENT) }; };
let D, V; // ilk sorguda yüklenir (overture.mjs yalnız izdüşümü kullanır)
/** Deniz seviyesinden yükseklik (m), çift doğrusal. */
export function dem(x, z) {
  D ??= load('dem', Int16Array);
  const [lat, lon] = toLL(x, z), u = (lon - D.lon0) / D.dx - .5, v = (lat - D.lat0) / D.dy - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
  const q = (a, b) => D.a[Math.min(D.h - 1, Math.max(0, b)) * D.w + Math.min(D.w - 1, Math.max(0, a))] / 8;
  return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g;
}
/** ESA WorldCover sınıfı: 10 ağaç, 20 çalı, 30 çayır, 40 tarla, 50 yapı, 60 çıplak, 80 su. */
export function cover(x, z) {
  V ??= load('cover', Uint8Array);
  const [lat, lon] = toLL(x, z), i = Math.floor((lon - V.lon0) / V.dx), j = Math.floor((lat - V.lat0) / V.dy);
  return i < 0 || j < 0 || i >= V.w || j >= V.h ? 0 : V.a[j * V.w + i];
}
