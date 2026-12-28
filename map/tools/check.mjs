// Haritanın sürülebilir olduğunu denetler: yol düzgünlüğü, yüz yönleri, delik ve takılma noktaları.
import fs from 'node:fs';
import { createMapData } from '../src/data.js';
import { createTrack } from '../src/track.js';
const f = n => fs.readFileSync(new URL('../public/data/' + n, import.meta.url)), b = f('terrain.bin');
const data = createMapData(JSON.parse(f('map.json')), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), t = createTrack(data);
let hole = 0, off = 0, bump = 0, obst = 0, worst = 0, prev = null; const at = [];
for (const p of t.road) for (const o of [-.8, 0, .8]) {
  const g = data.groundAt(p.x + p.lx * p.half * o, p.z + p.lz * p.half * o); if (!g) { hole++; continue; }
  const d = Math.abs(g.y - p.y); worst = Math.max(worst, d); if (d > .5) off++, at.push(p.s); if (!['asphalt', 'broken', 'gravel', 'dirt', 'town'].includes(g.surface)) obst++;
  if (o === 0) { if (prev !== null && Math.abs(g.y - prev) > .45) bump++, at.push(p.s); prev = g.y; }
}
let down = 0, tri = 0; for (const c of data.colliders()) for (let i = 0; i < c.indices.length; i += 3) { const [a, q, r] = [0, 1, 2].map(k => c.indices[i + k] * 3), v = c.vertices; tri++; if ((v[q + 2] - v[a + 2]) * (v[r] - v[a]) - (v[q] - v[a]) * (v[r + 2] - v[a + 2]) < 0) down++; }
const T = t.buildTerrain(), R = t.buildRails(); let maxG = 0; for (let i = 5; i < t.road.length; i++) maxG = Math.max(maxG, Math.abs(t.road[i].y - t.road[i - 5].y) / 10);
console.log({ uzunluk: t.length, delik: hole, yoldan_sapan: off, yer: [...new Set(at.map(s => Math.round(s / 50) * 50))].slice(0, 20), en_buyuk_sapma: +worst.toFixed(2), sicrama: bump, yol_disi_yuzey: obst, ters_ucgen: down, ucgen: tri, fizik_ucgen: T.indices.length / 3, bariyer: R.length, en_dik: (maxG * 100).toFixed(1) + '%' });
if (hole || bump || down) process.exitCode = 1;
