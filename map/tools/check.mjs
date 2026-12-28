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
// Navigasyon: her köye yol tarifi çıkmalı, sürekli olmalı ve yol türleri bilinmeli
import { createNav, KMH } from '../src/ui/nav.js';
{
  const m = data.meta, nav = createNav(m.roads), c = m.landmarks.center, bad = m.roads.filter(r => !KMH[r.surface]).length; let fail = 0;
  for (const v of [...m.villages, ...m.places.filter(p => p.kind === 'lake')]) {
    const r = nav.route(nav.nearest(c[0], c[2]).i, nav.nearest(v.at[0], v.at[2]).i); if (!r) { fail++; console.log('yol yok', v.name); continue; }
    if (r.pts.some((p, i) => i && Math.hypot(p.x - r.pts[i - 1].x, p.z - r.pts[i - 1].z) > 60 && p.r.kind === 'road')) fail++;
    console.log(v.name.padEnd(10), (r.length / 1000).toFixed(1) + ' km', Math.round(r.seconds / 60) + ' dk', 'dönüş', r.turns.length, Object.entries(r.mix).map(([k, l]) => k + ' ' + (l / 1000).toFixed(1)).join(', '));
  }
  if (bad || fail) process.exitCode = 1;
}
// Yan yollar: arazi yol çizgisinden ne kadar sapıyor, ardışık iki nokta arasında basamak var mı
{
  const m = data.meta; let n = 0, bad = 0, step = 0; const at = {};
  for (const r of m.roads) if (r.kind === 'road') { let prev = null; r.pts.forEach((p, i) => { const g = data.hit(p[0], p[2]); n++; const d = g ? g.y - p[1] : 9; if (Math.abs(d) > .5) { bad++; const k = r.surface + ' ' + Math.round(r.pts[0][0]) + ',' + Math.round(r.pts[0][2]); (at[k] ??= []).push(i + ':' + d.toFixed(1)); } if (prev !== null && g) { const q = r.pts[i - 1]; if (Math.abs(g.y - prev) / (Math.hypot(p[0] - q[0], p[2] - q[2]) || 1) > .3) step++; } prev = g?.y ?? null; }); }
  console.log('yan yollar: nokta', n, 'sapan', bad, 'basamak', step); if (process.argv.includes('-v')) console.log(at);
}
