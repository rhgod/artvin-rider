// Köy içi yollar: Microsoft'un uydu görüntüsünden çıkardığı yollar (ODbL, data-src/lanes.json) OSM yol ağına bağlanır.
// OSM'de zaten olan yolun yanından geçen parçalar atılır, uçlar en yakın yola eklenir, ağa bağlanmayanlar kullanılmaz.
import fs from 'node:fs';
import { toXZ, toLL } from './geo.mjs';
import { VILLAGE } from './config.mjs';
import { PATHS } from './seyir.mjs';
// data-src/lanes.json yoksa daha önce üretilmiş köy yolları (lanes-yavuzkoy.json) kullanılır
const own = new URL('../data-src/lanes.json', import.meta.url), f = fs.existsSync(own) ? own : new URL('./lanes-yavuzkoy.json', import.meta.url), hyp = Math.hypot;
export function addLanes(osm) {
  const [cx, cz] = toXZ(...VILLAGE.center), raw = JSON.parse(fs.readFileSync(f)).map(l => l.map(p => toXZ(p[1], p[0]))).filter(l => l.every(p => hyp(p[0] - cx, p[1] - cz) < VILLAGE.r));
  const ways = osm.filter(e => e.tags?.highway); let id = -1;
  const xy = w => w.geometry.map(g => toXZ(g.lat, g.lon));
  const segs = ways.flatMap(w => { const q = xy(w); return q.slice(1).map((b, i) => ({ w, a: q[i], b })); }).filter(s => hyp(s.a[0] - cx, s.a[1] - cz) < VILLAGE.r + 500);
  const near = (p, L) => { let m = { d: 1e9 }; for (const s of L) { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dz) / (dx * dx + dz * dz || 1))), x = s.a[0] + dx * t, z = s.a[1] + dz * t, d = hyp(p[0] - x, p[1] - z); if (d < m.d) m = { d, s, t, x, z }; } return m; };
  // Yola düğüm ekle ya da yakındaki düğümü kullan
  const join = (p, max) => {
    const all = osm.filter(e => e.tags?.highway).flatMap(w => { const q = w.xy ??= xy(w); return q.slice(1).map((b, i) => ({ w, i: i + 1, a: q[i], b })); }), m = near(p, all.filter(s => Math.min(hyp(s.a[0] - p[0], s.a[1] - p[1]), hyp(s.b[0] - p[0], s.b[1] - p[1])) < 400)); if (m.d > max) return null;
    const { w, i, a, b } = m.s; for (const [q, k] of [[a, i - 1], [b, i]]) if (hyp(q[0] - m.x, q[1] - m.z) < 9) return { n: w.nodes[k], p: q };
    const n = id--, [lat, lon] = toLL(m.x, m.z); w.nodes.splice(i, 0, n); w.geometry.splice(i, 0, { lat, lon }); w.xy.splice(i, 0, [m.x, m.z]); return { n, p: [m.x, m.z] };
  };
  const runs = [];
  for (const l of raw) { // 8 m'de bir örnekle, OSM yolundan 16 m'den uzak parçaları al
    const q = [l[0]]; for (let i = 1; i < l.length; i++) { const k = Math.max(1, Math.round(hyp(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) / 8)); for (let j = 1; j <= k; j++) q.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * j / k, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * j / k]); }
    let cur = null; for (const p of q) { if (near(p, segs).d > 16) (cur ??= []).push(p); else if (cur) { cur.push(p); if (cur.length > 4) runs.push(cur); cur = null; } else cur = [p]; } if (cur?.length > 4) runs.push(cur);
  }
  runs.sort((a, b) => b.length - a.length); const thin = p => { const o = [p[0]]; for (let i = 1; i < p.length - 1; i++) if (i % 3 === 0) o.push(p[i]); o.push(p.at(-1)); return o; };
  // Ağa değen parçalardan başlayıp dışa doğru ekle
  let left = runs, added = 0, km = 0;
  for (let pass = 0; pass < 12 && left.length; pass++) { const next = []; for (const r of left) {
    const A = join(r[0], 24), B = join(r.at(-1), 24); if (!A && !B || A && B && A.n === B.n) { if (!A && !B) next.push(r); continue; }
    const q = thin(r), nodes = q.map(() => id--), geometry = q.map(p => { const [lat, lon] = toLL(...p); return { lat, lon }; });
    const put = (e, k) => { const [lat, lon] = toLL(...e.p); if (hyp(e.p[0] - q[k][0], e.p[1] - q[k][1]) < 10) nodes[k] = e.n, geometry[k] = { lat, lon }; else k ? (nodes.push(e.n), geometry.push({ lat, lon })) : (nodes.unshift(e.n), geometry.unshift({ lat, lon })); };
    if (B) put(B, q.length - 1); if (A) put(A, 0);
    osm.push({ type: 'way', id: id--, tags: { highway: 'residential', lane: 1 }, nodes, geometry }); added++; km += r.length * 8 / 1000;
  } if (next.length === left.length) break; left = next; }
  for (const q of PATHS) { // elle yazılmış ara yollar
    const nodes = q.p.map(() => id--), geometry = q.p.map(p => { const [lat, lon] = toLL(...p); return { lat, lon }; });
    for (const [on, k] of [['a', 0], ['b', q.p.length - 1]]) if (q.join.includes(on)) { const e = join(q.p[k], 24); if (!e) throw new Error('bağlanamadı: ' + q.note); const [lat, lon] = toLL(...e.p); nodes[k] = e.n; geometry[k] = { lat, lon }; }
    osm.push({ type: 'way', id: id--, tags: { ...q.tags, own: 1, lot: q.lot }, nodes, geometry });
  }
  for (const w of osm) delete w.xy; console.log('köy içi yol', added, 'parça', km.toFixed(1), 'km; bağlanamayan', left.length);
}
