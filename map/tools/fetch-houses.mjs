// Microsoft'un uydu görüntüsünden çıkardığı bina tabanları (ODbL) -> data-src/houses.json: [[enlem, boylam, ...], ...]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { BBOX } from './config.mjs';
const [s, w, n, e] = BBOX, Z = 9, N = 2 ** Z;
const qk = (lat, lon) => { const x = Math.floor((lon + 180) / 360 * N), k = Math.sin(lat * Math.PI / 180), y = Math.floor((.5 - Math.log((1 + k) / (1 - k)) / (4 * Math.PI)) * N); return Array.from({ length: Z }, (_, i) => (x >> Z - 1 - i & 1) + 2 * (y >> Z - 1 - i & 1)).join(''); };
const want = new Set([qk(s, w), qk(s, e), qk(n, w), qk(n, e)]);
const csv = await (await fetch('https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv')).text();
const urls = csv.split('\n').map(l => l.split(',')).filter(l => l[0] === 'Turkey' && want.has(l[1])).map(l => l[2]), out = [];
for (const u of urls) for (const l of zlib.gunzipSync(Buffer.from(await (await fetch(u)).arrayBuffer())).toString().split('\n')) {
  if (!l) continue; const c = JSON.parse(l).geometry.coordinates[0].slice(0, -1); if (c.some(p => p[0] < w || p[0] > e || p[1] < s || p[1] > n)) continue;
  out.push(c.flatMap(p => [+p[1].toFixed(6), +p[0].toFixed(6)]));
}
fs.writeFileSync(new URL('../data-src/houses.json', import.meta.url), JSON.stringify(out)); console.log('bina', out.length);
