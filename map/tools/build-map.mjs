// Gerçek veriden (data-src/) oyun haritasını üretir -> public/data/{terrain.bin,map.json}
// Birim: metre, Y yukarı, x = doğu, z = güney, başlangıç noktası ve bölüm: config.mjs.
import fs from 'node:fs';
import Delaunator from 'delaunator';
import CtMod from '@kninnug/constrainautor';
import ClipperLib from 'clipper-lib';
import { BBOX, toXZ, dem, cover } from './geo.mjs';
import { ROUTES, DETAIL, RIVERS, TOWN, LANDMARKS, CORRIDOR, ARTVIN, FAR_CUT, VALLEY, VILLAGES, SPUR, VILLAGE, QUARTERS, RENAME, CABINS, MOSQUE, MASTS, LAKES } from './config.mjs';
import { addLanes } from './lanes.mjs';
import { PLACES } from './places.mjs';
import { WIDE, SPOTS, HIDE, POINTS, WALL, CHALETS } from './seyir.mjs';
const Constrainautor = CtMod.default ?? CtMod;
const osm = JSON.parse(fs.readFileSync(new URL('../data-src/osm.json', import.meta.url))).elements;
for (const e of osm) if (RENAME[e.tags?.name] && e.tags.place) e.tags.name = RENAME[e.tags.name];
for (const [name, lat, lon] of QUARTERS) osm.push({ type: 'node', id: name, lat, lon, tags: { name, place: 'neighbourhood', quarter: 1 } });
osm.push({ type: 'node', id: 'seyir', lat: 41.25250 - 2662 / 111195, lon: 42.3569 + 3117 / 83606, tags: { name: 'Şavşat Seyir Tepesi', place: 'viewpoint' } });
for (const l of LAKES) osm.push({ type: 'node', id: l.name, lat: l.at[0], lon: l.at[1], tags: { name: l.name, place: 'lake' } });
addLanes(osm);
const HOUSES = JSON.parse(fs.readFileSync(new URL('../data-src/houses.json', import.meta.url)));
let seed = 8; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const r1 = v => +v.toFixed(2);
const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const [X0, Z1] = toXZ(BBOX[0], BBOX[1]), [X1, Z0] = toXZ(BBOX[2], BBOX[3]);
const inside = (x, z, m = 0) => x > X0 + m && x < X1 - m && z > Z0 + m && z < Z1 - m;
// ---------- 1. Yol ağı ----------
const HALF = { trunk: 4.5, primary: 4.2, secondary: 3.9, tertiary: 3.2, unclassified: 2.7, residential: 2.7, track: 2.3, service: 2.3 };
const cls = t => t.highway.replace('_link', '');
const ways = osm.filter(e => e.tags?.highway);
const P = {}, G = {};
for (const w of ways) w.nodes.forEach((n, i) => {
  P[n] = toXZ(w.geometry[i].lat, w.geometry[i].lon);
  if (i) { const a = w.nodes[i - 1], l = hyp(P[a][0] - P[n][0], P[a][1] - P[n][1]); (G[a] ??= []).push([n, l, w]); (G[n] ??= []).push([a, l, w]); }
});
const near = (lat, lon, ok = () => 1) => { const q = toXZ(lat, lon); let b, d = 1e9; for (const k in G) { if (!G[k].some(e => ok(e[2]))) continue; const t = hyp(P[k][0] - q[0], P[k][1] - q[1]); if (t < d) d = t, b = k; } return b; };
function dijkstra(a, b) {
  const D = { [a]: 0 }, prev = {}, Q = [[0, a]];
  while (Q.length) {
    let m = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[m][0]) m = i;
    const [x, u] = Q.splice(m, 1)[0]; if (u == b) break; if (x > D[u]) continue;
    for (const [v, l, w] of G[u]) {
      const c = x + l * ({ residential: 6, unclassified: 4 }[cls(w.tags)] ?? 1) * (w.tags.tunnel ? 20 : 1);
      if (c < (D[v] ?? 1e12)) { D[v] = c; prev[v] = u; Q.push([c, v]); }
    }
  }
  const o = [b]; while (o[0] != a) { if (!prev[o[0]]) throw new Error('rota yok'); o.unshift(prev[o[0]]); } return o;
}
const vc = toXZ(...VILLAGE.center), inV = (x, z, m = 0) => hyp(x - vc[0], z - vc[1]) < VILLAGE.r + m;
const main = w => /trunk|primary|secondary|tertiary/.test(cls(w.tags));
for (const r of ROUTES) { r.nodes = []; for (let i = 1; i < r.via.length; i++) { const s = dijkstra(near(...r.via[i - 1], main), near(...r.via[i], main)); r.nodes.push(...(i > 1 ? s.slice(1) : s)); } }
const onRoute = new Set(ROUTES.flatMap(r => r.nodes.slice(1).map((n, i) => [r.nodes[i], n].sort().join())));

// Köyler: her birinden rotaya en kısa gerçek yol (ayrım noktası, uzunluk)
const rset = new Set(ROUTES.flatMap(r => r.nodes.map(String)));
const places = osm.filter(e => e.type === 'node' && e.tags?.place && e.tags.name).map(e => ({ name: e.tags.name, kind: e.tags.place, lat: e.lat, lon: e.lon, p: toXZ(e.lat, e.lon) }));
{
  const D = {}, to = {}, Q = []; for (const n of rset) D[n] = 0, Q.push([0, n]);
  while (Q.length) { let m = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[m][0]) m = i; const [x, u] = Q.splice(m, 1)[0]; if (x > D[u]) continue; for (const [v, l] of G[u]) if (x + l < (D[v] ?? 1e12)) { D[v] = x + l; to[v] = u; Q.push([x + l, String(v)]); } }
  for (const q of places) { let d = 1e9; for (const n in D) { const t = hyp(P[n][0] - q.p[0], P[n][1] - q.p[1]); if (t < d) d = t, q.n = n; } q.off = d; q.len = D[q.n]; q.path = [q.n]; while (to[q.path.at(-1)]) q.path.push(String(to[q.path.at(-1)])); q.j = q.path.at(-1); }
}
const spurs = places.filter(q => (VILLAGES.includes(q.name) || q.kind === 'lake') && q.path.length > 1), onSpur = new Set(spurs.flatMap(q => q.path.slice(1).map((n, i) => [q.path[i], n].sort().join())));

// Ana rotaya uzaklık (kaba ızgara)
const ac = toXZ(...ARTVIN.center), inArtvin = (x, z) => hyp(x - ac[0], z - ac[1]) < ARTVIN.r, JX = toXZ(...CORRIDOR.from)[0] - 100;
const offset = (x, z) => x > JX ? 0 : DETAIL - (inArtvin(x, z) ? ARTVIN.width : CORRIDOR.width); // uzaklığa eklenen pay
const RP = ROUTES.flatMap(r => r.nodes.flatMap((n, i) => { if (!i) return []; const a = P[r.nodes[i - 1]], b = P[n], k = Math.ceil(hyp(a[0] - b[0], a[1] - b[1]) / 40); return Array.from({ length: k }, (_, j) => { const x = a[0] + (b[0] - a[0]) * j / k, z = a[1] + (b[1] - a[1]) * j / k; return [x, z, offset(x, z)]; }); }));
const SP = spurs.flatMap(q => q.path.flatMap((n, i) => { if (!i) return [P[n]]; const a = P[q.path[i - 1]], b = P[n], k = Math.ceil(hyp(a[0] - b[0], a[1] - b[1]) / 40); return Array.from({ length: k }, (_, j) => [a[0] + (b[0] - a[0]) * (j + 1) / k, a[1] + (b[1] - a[1]) * (j + 1) / k]); }));
for (const l of LAKES) { const [x, z] = toXZ(...l.at); for (let r = 60; r < 330; r += 80) for (let a = 0; a < 12; a++) SP.push([x + Math.cos(a / 6 * Math.PI) * r, z + Math.sin(a / 6 * Math.PI) * r]); }
// Göller: kıyı OSM'den, su kotu DEM'den
const lakes = LAKES.map(l => { const c = toXZ(...l.at), w = osm.filter(e => e.type === 'way' && e.tags?.natural === 'water').map(e => e.geometry.slice(0, -1).map(g => toXZ(g.lat, g.lon))).map(p => [Math.min(...p.map(q => hyp(q[0] - c[0], q[1] - c[1]))), p]).sort((a, b) => a[0] - b[0])[0]; if (!w || w[0] > 300) throw new Error('göl yok ' + l.name); const p = w[1], m = [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length]; return { name: l.name, p, m, R: Math.max(...p.map(q => hyp(q[0] - m[0], q[1] - m[1]))), y: Math.min(dem(...m), ...p.map(q => dem(...q))) + .4 }; });
const lakeNear = (x, z, far = 60) => { for (const l of lakes) { if (hyp(x - l.m[0], z - l.m[1]) > l.R + far) continue; let d = 1e9, c = false; for (let i = 0, j = l.p.length - 1; i < l.p.length; j = i++) { const a = l.p[i], b = l.p[j], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, hyp(x - a[0] - dx * t, z - a[1] - dz * t)); if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } if (c || d < far) return { d: c ? -d : d, y: l.y }; } return null; };
const shore = l => l.y + .6 + .22 * Math.min(l.d, 45) + 1.1 * Math.max(0, l.d - 45); // DEM ağaç tepelerini ölçer; kıyı bu yüzden olduğundan dik görünür, yumuşatılır
const DG = 100, dgw = Math.ceil((X1 - X0) / DG) + 1, dgrid = new Float32Array(dgw * (Math.ceil((Z1 - Z0) / DG) + 1)).fill(-1);
const DR = (x, z) => { const i = clamp(Math.round((x - X0) / DG), 0, dgw - 1), j = clamp(Math.round((z - Z0) / DG), 0, dgrid.length / dgw - 1), k = j * dgw + i; if (dgrid[k] < 0) { let d = 1e9; for (const q of RP) d = Math.min(d, q[2] + hyp(q[0] - X0 - i * DG, q[1] - Z0 - j * DG)); for (const q of SP) d = Math.min(d, DETAIL - SPUR + hyp(q[0] - X0 - i * DG, q[1] - Z0 - j * DG)); dgrid[k] = d; } return dgrid[k]; };
const tc = toXZ(...TOWN.center), inTownR = (x, z) => hyp(x - tc[0], z - tc[1]) < TOWN.r || inArtvin(x, z);

// Baraj gölleri (Deriner, Borçka): kıyı OSM'den, su kotu göl içindeki DEM'den. Kıyı çizgisi çok ayrıntılı olduğu için 8 m'lik ızgaraya işlenir.
const reservoirs = osm.filter(e => e.type === 'node' && e.tags?.reservoir && e.tags.name).map(e => {
  const rings = e.rings.map(r => r.map(([lon, lat]) => toXZ(lat, lon))), edges = rings.flatMap(r => r.map((a, i) => [a, r[(i + 1) % r.length]]));
  const WC = 8, xs = rings[0].map(q => q[0]), zs = rings[0].map(q => q[1]), x0 = Math.max(X0, Math.min(...xs)), x1 = Math.min(X1, Math.max(...xs)), z0 = Math.max(Z0, Math.min(...zs)), z1 = Math.min(Z1, Math.max(...zs));
  if (x0 >= x1 || z0 >= z1) return null; const w = Math.ceil((x1 - x0) / WC), h = Math.ceil((z1 - z0) / WC), g = new Uint8Array(w * h), rows = Array.from({ length: h }, () => []);
  for (const [a, b] of edges) { const lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]); for (let j = Math.max(0, Math.ceil((lo - z0) / WC - .5)); j < h && z0 + (j + .5) * WC < hi; j++) rows[j].push(a[0] + (b[0] - a[0]) * (z0 + (j + .5) * WC - a[1]) / (b[1] - a[1])); }
  const ys = []; rows.forEach((r, j) => { r.sort((a, b) => a - b); for (let k = 0; k + 1 < r.length; k += 2) for (let i = Math.max(0, Math.ceil((r[k] - x0) / WC - .5)); i < w && x0 + (i + .5) * WC < r[k + 1]; i++) { g[j * w + i] = 1; if ((i + j * 7) % 97 === 0) ys.push(dem(x0 + (i + .5) * WC, z0 + (j + .5) * WC)); } });
  if (!ys.length) return null; ys.sort((a, b) => a - b);
  return { name: e.tags.name, y: ys[ys.length >> 1], rings, has: (x, z) => { const i = Math.floor((x - x0) / WC), j = Math.floor((z - z0) / WC); return i >= 0 && j >= 0 && i < w && j < h && g[j * w + i] === 1; } };
}).filter(Boolean);
const wet = (x, z) => reservoirs.find(r => r.has(x, z));
console.log('baraj gölü', reservoirs.map(r => r.name + ' ' + r.y.toFixed(0) + ' m').join(', '));

// ---------- 1b. Dereler ----------
const rivers = [];
for (const e of osm) if (/^(river|stream)$/.test(e.tags?.waterway ?? '')) {
  const w = RIVERS[e.tags.name] ?? 1.8; let p = e.geometry.map(g => toXZ(g.lat, g.lon)), cur = null; const parts = [];
  for (let i = 1; i < p.length; i++) { const L = hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), n = Math.max(1, Math.round(L / 9)); for (let k = i > 1 ? 1 : 0; k <= n; k++) { const x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n; if (inside(x, z, 40) && DR(x, z) < DETAIL + 200 && !wet(x, z)) { if (!cur) parts.push(cur = []); cur.push({ x, z, y: dem(x, z) }); } else cur = null; } }
  for (const q of parts) if (q.length > 8) {
    for (let i = 0; i < q.length; i++) { let m = q[i].y; for (const [dx, dz] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) m = Math.min(m, dem(q[i].x + dx, q[i].z + dz)); q[i].y = m; }
    if (q[0].y < q.at(-1).y) q.reverse();
    for (let i = 1; i < q.length; i++) q[i].y = Math.min(q[i].y, q[i - 1].y - .01);
    for (let k = 0; k < 60; k++) for (let i = 1; i < q.length - 1; i++) q[i].y = (q[i - 1].y + q[i].y * 2 + q[i + 1].y) / 4;
    rivers.push({ w, name: e.tags.name ?? '', q });
  }
}
const RC = 60, rhash = new Map();
for (const r of rivers) for (const q of r.q) { q.w = r.w; const k = Math.floor(q.x / RC) + ',' + Math.floor(q.z / RC); (rhash.get(k) ?? rhash.set(k, []).get(k)).push(q); }
const riverNear = (x, z) => { let b = null, d = 60; const i = Math.floor(x / RC), j = Math.floor(z / RC); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const q of rhash.get((i + a) + ',' + (j + c)) ?? []) { const t = hyp(q.x - x, q.z - z) - q.w; if (t < d) d = t, b = q; } return b && { d, y: b.y, w: b.w }; };
// Kale kayası DEM'de yumuşamış: model kendi kayasını getirir, altındaki arazi alçaltılır
const KALE = LANDMARKS.castle && (() => { const [x, z] = toXZ(...LANDMARKS.castle); const y = Math.min(...RP.map(q => [hyp(q[0] - x, q[1] - z), dem(...q)]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(q => q[1])) + 20; return { x, z, y }; })();
function ground(x, z) { const l = lakeNear(x, z, 100); return l ? l.d <= .2 ? l.y - .15 - Math.min(2.6, Math.max(0, -l.d) * .28) : clamp(ground0(x, z), l.y + Math.min(.5, l.d * .12), shore(l)) : ground0(x, z); }
function ground0(x, z) { // DEM + dere yatağı
  let h = dem(x, z); const rs = wet(x, z); if (rs) return Math.min(h, rs.y - 4); if (KALE) { const d = hyp(x - KALE.x, z - KALE.z); if (d < 90) h = Math.min(h, KALE.y - 5 + 1.1 * Math.max(0, d - 34)); }
  const r = riverNear(x, z); if (!r) return h;
  if (r.d < 1.5) return Math.min(h, r.y - (r.w > 3 ? 1.6 : .8));
  return clamp(h, r.y + .8 + Math.min(0, 6 - r.d) * 0, r.y + 1.2 + r.d * 1.5);
}

// Kavşaklar arası zincirler
const VX = toXZ(...VALLEY)[0]; // vadi yolunun başladığı x
// Yol türü: OSM'de yazıyorsa o; yazmıyorsa ana yol asfalt, ötekiler ana yoldan uzaklaştıkça bozulur (kural)
const LEVEL = ['asphalt', 'broken', 'gravel', 'dirt'], tagged = t => /^(concrete|paving_stones|sett|concrete:.*)$/.test(t.surface ?? '') ? 'town' : /^(ground|dirt|earth|mud|grass)$/.test(t.surface ?? '') ? 'dirt' : /^(gravel|fine_gravel|unpaved|compacted|pebblestone)$/.test(t.surface ?? '') ? 'gravel' : t.surface === 'asphalt' ? /bad/.test(t.smoothness ?? '') ? 'broken' : 'asphalt' : null;
const bigRoad = w => /trunk|primary|secondary/.test(cls(w.tags)), wear = {};
{
  const D = {}, Q = []; for (const n in G) if (G[n].some(e => bigRoad(e[2])) || hyp(P[n][0] - tc[0], P[n][1] - tc[1]) < 900 || inArtvin(...P[n])) D[n] = 0, wear[n] = 0, Q.push([0, n]);
  while (Q.length) { let m = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[m][0]) m = i; const [x, u] = Q.splice(m, 1)[0]; if (x > D[u]) continue; for (const [v, l, w] of G[u]) { const d = x + l; if (d < (D[v] ?? 1e12)) { D[v] = d; wear[v] = Math.max(d < 350 ? 0 : d < 1300 ? 1 : d < 3000 ? 2 : 3, Math.max(0, LEVEL.indexOf(tagged(w.tags))), D[u] ? wear[u] : 0); Q.push([d, v]); } } }
}
const lakeRoad = Object.fromEntries(spurs.filter(q => q.kind === 'lake').flatMap(q => q.path.slice(1).map((n, i) => [[q.path[i], n].sort().join(), q.name])));
const surfaceOf = (w, a, b) => { const t = tagged(w.tags), g = lakeRoad[[a, b].sort().join()]; if (!t && g && !bigRoad(w) && cls(w.tags) !== 'residential') return [g === 'Karagöl' || cls(w.tags) === 'tertiary' ? 'broken' : 'dirt', 'rule']; return t ? [t, 'osm'] : w.tags.lane && Math.max(wear[a] ?? 3, wear[b] ?? 3) < 2 ? ['town', 'rule'] : bigRoad(w) ? ['asphalt', 'class'] : [LEVEL[Math.max(wear[a] ?? 3, wear[b] ?? 3)], 'rule']; };
const E = {}; // kenar listesi
for (const w of ways) for (let i = 1; i < w.nodes.length; i++) {
  const a = String(w.nodes[i - 1]), b = String(w.nodes[i]); if (a === b) continue;
  if (!inside(...P[a], 60) || !inside(...P[b], 60)) continue;
  const dr = Math.max(DR(...P[a]), DR(...P[b])), minor = !main(w), rt = onRoute.has([a, b].sort().join()) || onSpur.has([a, b].sort().join()) || DR(...P[a]) < DETAIL && inV(...P[a]) || DR(...P[a]) < DETAIL && spurs.some(q => hyp(P[a][0] - q.p[0], P[a][1] - q.p[1]) < 330);
  if (!rt && !inArtvin(...P[a]) && dr > (minor ? inTownR(...P[a]) ? 700 : 350 : DETAIL)) continue;
  const kind = w.tags.tunnel ? 'tunnel' : w.tags.bridge ? 'bridge' : 'road';
  const e = { a, b, kind, lot: w.tags.lot, half: cls(w.tags) === 'primary' ? (P[a][0] + P[b][0]) / 2 < VX ? 3.6 : (P[a][0] + P[b][0]) / 2 > 700 ? 4.8 : HALF.primary : HALF[cls(w.tags)], name: w.tags.name ?? '', cls: cls(w.tags), ...(([surface, src]) => ({ surface, src }))(surfaceOf(w, a, b)), done: false };
  (E[a] ??= []).push(e); (E[b] ??= []).push(e);
}
const key = e => e.kind + (e.lot ?? '') + e.half + e.surface + (e.src === 'rule');
const isJ = n => E[n].length !== 2 || key(E[n][0]) !== key(E[n][1]);
const chains = [];
function walk(n, e) {
  const c = { ids: [n], kind: e.kind, half: e.half, surface: e.surface, src: e.src, name: e.name, cls: e.cls, lot: e.lot };
  while (!e.done) { e.done = true; n = e.a === n ? e.b : e.a; c.ids.push(n); if (isJ(n)) break; e = E[n].find(x => !x.done) ?? e; }
  chains.push(c);
}
for (const n in E) if (isJ(n)) for (const e of E[n]) if (!e.done) walk(n, e);
for (const n in E) for (const e of E[n]) if (!e.done) walk(n, e);
// Yumuşat + 6 m aralıkla örnekle; noktalar ağ düğümü olur
const nodes = [], nodeOf = {};
const mk = (x, z) => nodes.push({ x, z, nb: [], w: 1 }) - 1;
const STEP = 6;
for (const c of chains) {
  let p = c.ids.map(i => P[i]);
  if (c.kind === 'road') for (let k = 0; k < 2; k++) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; if (i > 1) q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25]); if (i < p.length - 1) q.push([a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } q.push(p.at(-1)); p = q; }
  let L = 0; const cum = p.map((q, i) => i ? L += hyp(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0);
  const n = Math.max(1, Math.round(L / STEP)), s = [];
  for (let i = 0, j = 1; i <= n; i++) { const t = L * i / n; while (j < p.length - 1 && cum[j] < t) j++; const f = (t - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1); s.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * f, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * f]); }
  c.n = s.map((q, i) => i === 0 ? nodeOf[c.ids[0]] ??= mk(...q) : i === n ? nodeOf[c.ids.at(-1)] ??= mk(...q) : mk(...q));
  for (let i = 1; i < c.n.length; i++) { const a = c.n[i - 1], b = c.n[i]; nodes[a].nb.push(b); nodes[b].nb.push(a); }
  if (c.kind === 'bridge' && c.n.some(k => wet(nodes[k].x, nodes[k].z))) c.n.forEach((k, i) => { if (i && i < c.n.length - 1) nodes[k].w = .001, nodes[k].over = true; });
  if (c.kind === 'tunnel') c.n.forEach((k, i) => { if (i && i < c.n.length - 1 || c.kind === 'tunnel') nodes[k].w = .02; });
  c.len = L;
}
// Rotaların düğüm sırası: [{ k: düğüm, c: zincir }]
for (const r of ROUTES) {
  const o = r.seq = []; let i = 0; const ids = r.nodes.map(String);
  while (i < ids.length - 1) {
    let best = null; for (const c of chains) for (const rev of [0, 1]) { const q = rev ? [...c.ids].reverse() : c.ids; const s = q.indexOf(ids[i]); if (s < 0 || q[s + 1] !== ids[i + 1]) continue; let k = 1; while (i + k < ids.length && q[s + k] === ids[i + k]) k++; best = { c, rev, s, n: k - 1, len: q.length }; }
    if (!best) throw new Error('zincir yok'); const pp = best.rev ? [...best.c.n].reverse() : best.c.n;
    const A = P[ids[i]], B = P[ids[i + best.n]], cl = q => { let m = 0, d = 1e9; pp.forEach((k, j) => { const t = hyp(nodes[k].x - q[0], nodes[k].z - q[1]); if (t < d) d = t, m = j; }); return m; };
    const ia = best.s === 0 ? 0 : cl(A), ib = best.s + best.n === best.len - 1 ? pp.length - 1 : cl(B);
    pp.slice(o.length ? ia + 1 : ia, ib + 1).forEach(k => o.push({ k, c: best.c })); i += best.n;
  }
}
// Keskin dönüşlerde asfalt genişler (firketeler gerçekte de geniş)
const wideSeqs = [...ROUTES.map(r => r.seq), ...chains.filter(c => c.kind === 'road' && !onRoute.has([c.ids[0], c.ids[1]].sort().join())).map(c => c.n.map(k => ({ k, c })))];
for (const seq of wideSeqs) {
  const r = { seq }, q = seq.map(s => nodes[s.k]), lock = q.map(() => false);
  r.seq.forEach((s, i) => { if (s.c.kind !== 'road' || i < 3 || i > q.length - 4) for (let j = i - 1; j <= i + 1; j++) lock[j] = true; });
  const rad = i => { const [a, b, c] = [q[i - 2], q[i], q[i + 2]]; if (!a || !c) return 1e9; const A = hyp(a.x - b.x, a.z - b.z), B = hyp(b.x - c.x, b.z - c.z), C = hyp(a.x - c.x, a.z - c.z), s = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)); return s < 1e-6 ? 1e9 : A * B * C / (2 * s); };
  for (let i = 2; i < q.length - 2; i++) if (!lock[i] && rad(i) < 24) { const w = rad(i) < 10 ? 11 : 5; for (let j = i - w; j <= i + w; j++) if (q[j] && !lock[j]) q[j].ex = Math.max(q[j].ex ?? 0, (rad(i) < 10 ? 3 : 1.8) * Math.min(1, (w + 1 - Math.abs(i - j)) / (w > 5 ? 7 : 3)) * clamp((24 - rad(i)) / 8, 0, 1)); }
}
for (const c of chains) if (c.lot) c.n.forEach((k, i) => { const t = clamp(Math.min(i, c.n.length - 1 - i) / 3, 0, 1); if (t) nodes[k].ex = c.lot * t; }); // cepler
for (const [x, z, R, w] of WIDE) for (const c of chains) if (c.cls === 'primary' && c.kind === 'road') for (const k of c.n) { const n = nodes[k], t = clamp((R - hyp(n.x - x, n.z - z)) / 30, 0, 1); if (t) n.ex = Math.max(n.ex ?? 0, w * t); }
const flares = [];
// Dar açılı kavşaklarda ağız genişler: geri dönüş gibi sapan köy yollarına tek seferde girilebilsin
{
  const ends = {}, dirOf = q => { const a = nodes[q[0]], b = nodes[q[Math.min(3, q.length - 1)]], l = hyp(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
  for (const c of chains) if (c.kind === 'road') for (const q of [c.n, [...c.n].reverse()]) (ends[q[0]] ??= []).push({ c, q, d: dirOf(q) });
  for (const k in ends) if (ends[k].length > 2) for (const e of ends[k]) { if (e.c.half >= 3.5 || e.c.lot || e.q.length <= 4) continue; const o = ends[k].find(o => o !== e && o.c.half > e.c.half && o.d[0] * e.d[0] + o.d[1] * e.d[1] > .6); if (!o) continue; flares.push({ side: e.q.slice(0, 5), main: o.q.slice(0, 7), half: o.c.half, own: e.c.half }); e.q.slice(0, Math.min(5, e.q.length - 1)).forEach((n, i) => { nodes[n].ex = Math.max(nodes[n].ex ?? 0, [2, 3.2, 3, 2, 1][i]); }); }
}
const onLine = (n, q) => { let m = { d: 1e9 }; for (let i = 1; i < q.length; i++) { const a = nodes[q[i - 1]], b = nodes[q[i]], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((n.x - a.x) * dx + (n.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = hyp(n.x - a.x - dx * t, n.z - a.z - dz * t); if (d < m.d) m = { d, y: a.y + (b.y - a.y) * t }; } return m; };
// Yol boyu yükseklik profili: DEM'e yakın ama pürüzsüz
for (const n of nodes) { n.d = dem(n.x, n.z); const lk = lakeNear(n.x, n.z, 100); if (lk) n.d = Math.max(lk.y + 1.2, Math.min(n.d, shore(lk))); const rv = riverNear(n.x, n.z); if (rv && rv.d < 30) n.d = Math.max(n.d, rv.y + (rv.w > 3 ? 4.5 : 2) - Math.max(0, rv.d - 8) * .15); const rs = wet(n.x, n.z); if (rs) n.d = Math.max(n.d, rs.y + 6); n.y = n.d; }
for (let it = 0; it < 4000; it++) for (const n of nodes) { let s = 0; for (const k of n.nb) s += nodes[k].y; const K = 70; n.y = (n.w * n.d + K * s) / (n.w + K * n.nb.length); }
const MAXG = .145;
for (let it = 0; it < 6000; it++) for (const c of chains) if (c.kind !== 'tunnel') for (let i = 1; i < c.n.length; i++) { const a = nodes[c.n[i - 1]], b = nodes[c.n[i]], m = MAXG * hyp(a.x - b.x, a.z - b.z), d = b.y - a.y; if (Math.abs(d) > m) { const f = (Math.abs(d) - m) / 2 * Math.sign(d); a.y += f; b.y -= f; } }
// Rotanın dar açılı kavşakları düzleştirilir (iki kol yan yana gelirken basamak oluşmasın)
for (const r of ROUTES) for (let i = 1; i < r.nodes.length - 1; i++) {
  const [A, B, C] = [P[r.nodes[i - 1]], P[r.nodes[i]], P[r.nodes[i + 1]]], u = [B[0] - A[0], B[1] - A[1]], v = [C[0] - B[0], C[1] - B[1]], k = nodeOf[r.nodes[i]];
  if (k === undefined || (u[0] * v[0] + u[1] * v[1]) / hyp(...u) / hyp(...v) > .3) continue;
  const J = nodes[k], y = J.y; for (const n of nodes) { const d = hyp(n.x - J.x, n.z - J.z); if (d < 46 && Math.abs(n.y - y) < 9) { const t = clamp((d - 18) / 28, 0, 1); n.y = y + (n.y - y) * t * t * (3 - 2 * t); if (d <= 18) n.flat = true; } }
}
for (let it = 0; it < 6000; it++) for (const c of chains) if (c.kind !== 'tunnel') for (let i = 1; i < c.n.length; i++) { const a = nodes[c.n[i - 1]], b = nodes[c.n[i]], m = MAXG * hyp(a.x - b.x, a.z - b.z), d = b.y - a.y; if (Math.abs(d) <= m || a.flat && b.flat) continue; const f = (Math.abs(d) - m) * Math.sign(d); if (a.flat) b.y -= f; else if (b.flat) a.y += f; else { a.y += f / 2; b.y -= f / 2; } }
// Tepe ve çukurlar yumuşar: düşey eğri yarıçapı en az 260 m (araba düz yolda havalanmasın)
for (const r of ROUTES) { const q = r.seq.map(s => nodes[s.k]); for (let it = 0; it < 3000; it++) { let any = false; for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], m = MAXG * hyp(a.x - b.x, a.z - b.z), d = b.y - a.y; if (Math.abs(d) > m + .002) { const f = (Math.abs(d) - m) / 2 * Math.sign(d); a.y += f; b.y -= f; any = true; } } for (let i = 1; i < q.length - 1; i++) { const [a, b, c] = [q[i - 1], q[i], q[i + 1]], l1 = hyp(b.x - a.x, b.z - a.z) || 1, l2 = hyp(c.x - b.x, c.z - b.z) || 1, e = a.y + (c.y - a.y) * l1 / (l1 + l2) - b.y, lim = l1 * l2 / 520; if (Math.abs(e) <= lim) continue; any = true; const m = (Math.abs(e) - lim) * Math.sign(e) * .5; b.y += m; a.y -= m / 2; c.y -= m / 2; } if (!any) break; } }
// Yan yollar kavşakta ana rotanın kotuna oturur
for (const c of chains) { c.route = onRoute.has([c.ids[0], c.ids[1]].sort().join()); const mx = c.n.reduce((s, k) => s + nodes[k].x, 0) / c.n.length; c.wall = c.cls === 'primary' && mx > VX && mx < 700; c.shop = c.name === 'Yeni Caddesi'; c.gold = c.cls === 'primary' && mx > 700; c.wild = (c.route || c.cls === 'primary') && mx < VX; if (c.route) c.n.forEach(k => nodes[k].fix = true); }
{
  const rs = chains.filter(c => c.route).flatMap(c => c.n.slice(1).map((k, i) => [nodes[c.n[i]], nodes[k], c.half]));
  for (const c of chains) if (!c.route) for (const k of c.n) { const n = nodes[k]; if (n.fix) continue; for (const [a, b, h] of rs) { if (Math.abs(a.x - n.x) > 25 || Math.abs(a.z - n.z) > 25) continue; const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((n.x - a.x) * dx + (n.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = hyp(n.x - a.x - dx * t, n.z - a.z - dz * t); const y = a.y + (b.y - a.y) * t; if (d < (c.lot ? 22 : h + 3.5) && Math.abs(y - n.y) < 7 && d < (n.pd ?? 1e9)) n.pd = d, n.pin = y; } }
  // Genişleyen ağız ana kolla aynı kotta başlar
  for (const f of flares) { for (const k of f.main) nodes[k].fix = true; f.side.slice(1, 3).forEach(k => { const n = nodes[k], m = onLine(n, f.main); if (!n.fix && n.pin === undefined && m.d < f.half + f.own + 3) n.pin = m.y; }); }
  for (const n of nodes) if (n.pin !== undefined) { n.y = n.pin; n.fix = true; }
  for (let it = 0; it < 1500; it++) for (const n of nodes) if (!n.fix) { let q = 0; for (const k of n.nb) q += nodes[k].y; n.y = (n.w * n.d + 70 * q) / (n.w + 70 * n.nb.length); }
  for (let it = 0; it < 3000; it++) for (const c of chains) if (c.kind !== 'tunnel') for (let i = 1; i < c.n.length; i++) { const a = nodes[c.n[i - 1]], b = nodes[c.n[i]]; if (a.fix && b.fix) continue; const m = MAXG * 1.15 * hyp(a.x - b.x, a.z - b.z), d = b.y - a.y; if (Math.abs(d) > m) { const f = (Math.abs(d) - m) * Math.sign(d); if (a.fix) b.y -= f; else if (b.fix) a.y += f; else { a.y += f / 2; b.y -= f / 2; } } }
}
// Yan yollarda da tepe ve çukurlar yumuşar (düşey eğri yarıçapı en az 110 m); kavşak uçları yerinde kalır
for (const c of chains) if (!c.route && c.kind === 'road') { const q = c.n.map(k => nodes[k]), hold = i => q[i].fix || i === 0 || i === q.length - 1; for (let it = 0; it < 4000; it++) { let any = false; for (let i = 1; i < q.length - 1; i++) { const [a, b, d] = [q[i - 1], q[i], q[i + 1]], l1 = hyp(b.x - a.x, b.z - a.z) || 1, l2 = hyp(d.x - b.x, d.z - b.z) || 1, e = a.y + (d.y - a.y) * l1 / (l1 + l2) - b.y, lim = l1 * l2 / 220; if (Math.abs(e) <= lim + .001) continue; const m = (Math.abs(e) - lim) * Math.sign(e) * .5; if (!hold(i)) b.y += m, any = true; if (!hold(i - 1)) a.y -= m / 2, any = true; if (!hold(i + 1)) d.y -= m / 2, any = true; } if (it % 4 === 0) for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], m = MAXG * 1.15 * hyp(a.x - b.x, a.z - b.z), d = b.y - a.y; if (Math.abs(d) <= m + .01 || hold(i) && hold(i - 1)) continue; any = true; const f = (Math.abs(d) - m) * Math.sign(d); if (hold(i - 1)) b.y -= f; else if (hold(i)) a.y += f; else { a.y += f / 2; b.y -= f / 2; } } if (!any) break; } }
// İki kol farklı kottaysa genişleme ötekinin üstüne taşmaz (basamak olmasın)
for (const f of flares) for (const k of f.side) { const n = nodes[k], m = onLine(n, f.main); if (Math.abs(n.y - m.y) > .3) n.ex = clamp(m.d - f.half - f.own - 1.5, 0, n.ex ?? 0); }
const grades = []; for (const c of chains) if (c.kind === 'road') for (let i = 1; i < c.n.length; i++) { const a = nodes[c.n[i - 1]], b = nodes[c.n[i]]; grades.push(Math.abs(a.y - b.y) / (hyp(a.x - b.x, a.z - b.z) || 1)); }
grades.sort((a, b) => a - b); console.log('yol km', (chains.reduce((s, c) => s + c.len, 0) / 1000).toFixed(1), 'eğim %50/95/max', [.5, .95, .9999].map(p => (grades[Math.floor(grades.length * p)] * 100).toFixed(1)));

// ---------- 2. Yol çevresi sorgusu ----------
const CELL = 40, hash = new Map();
const segs = [];
const bsegs = []; for (const c of chains) if (c.kind === 'bridge') for (let i = 1; i < c.n.length; i++) bsegs.push([nodes[c.n[i - 1]], nodes[c.n[i]], c.half]);
for (const c of chains) if (c.kind === 'road') for (let i = 1; i < c.n.length; i++) {
  const a = nodes[c.n[i - 1]], b = nodes[c.n[i]], s = { a, b, h: c.half + ((a.ex ?? 0) + (b.ex ?? 0)) / 2, c }; segs.push(s);
  const k = Math.floor((a.x + b.x) / 2 / CELL) + ',' + Math.floor((a.z + b.z) / 2 / CELL); (hash.get(k) ?? hash.set(k, []).get(k)).push(s);
}
const FAR = 100;
function roadsNear(x, z, R = FAR) {
  const o = [], r = Math.ceil(R / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const s of hash.get((ci + i) + ',' + (cj + j)) ?? []) {
    const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, t = clamp(((x - s.a.x) * dx + (z - s.a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const d = hyp(x - s.a.x - dx * t, z - s.a.z - dz * t) - s.h; if (d < R) o.push({ d: Math.max(0, d), y: s.a.y + (s.b.y - s.a.y) * t, s, raw: d });
  }
  return o;
}
const SH = 1.3; // banket
function height(x, z, near = roadsNear(x, z)) {
  let h = ground(x, z);
  for (const [a, b, w] of bsegs) { // köprü altı: arazi tabliyenin altında kalır
    if (Math.abs(a.x - x) > 160 || Math.abs(a.z - z) > 160) continue;
    const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.max(0, hyp(x - a.x - dx * t, z - a.z - dz * t) - w - 2);
    if (d < 40) h = Math.min(h, a.y + (b.y - a.y) * t - 1.4 + 1.7 * d);
  }
  const pr = q => q.raw - (q.s.c.route && q.raw <= SH ? 1000 : 0);
  near.sort((a, b) => pr(b) - pr(a));
  for (const r of near) { const d = Math.max(0, r.d - SH); if (r.s.c.shop) { const e = .1 * Math.min(d, 12), f = Math.max(0, d - 12); h = clamp(h, r.y - e - 1.05 * f, r.y + e + 1.7 * f); continue; } h = clamp(h, r.y - (r.s.c.wild ? 1.6 : 1.05) * d, r.y + (r.s.c.wall ? Math.max(1.7 * d, Math.min(6 * d, 9)) : (r.s.c.wild ? 2.3 : 1.7) * d)); }
  for (const [a, b, w] of bsegs) { // yol ucu tabliyenin üstüne taşmasın
    if (Math.abs(a.x - x) > 160 || Math.abs(a.z - z) > 160) continue; const dx = b.x - a.x, dz = b.z - a.z, t = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
    if (t > .02 && t < .98 && Math.abs((x - a.x) * dz - (z - a.z) * dx) / hyp(dx, dz) < w + 1.4) h = Math.min(h, a.y + (b.y - a.y) * t - .25);
  }
  return h;
}

// ---------- 3. Yol alanı (birleşik çokgen) ----------
const S = 100, cp = (x, z) => ({ X: Math.round(x * S), Y: Math.round(z * S) });
const { Clipper, ClipperOffset, JoinType, EndType, ClipType, PolyType, PolyFillType } = ClipperLib;
function area(extra) {
  const groups = {}; for (const c of chains) if (c.kind === 'road') { (groups[c.half] ??= []).push(c.n.map(i => cp(nodes[i].x, nodes[i].z))); for (let i = 1; i < c.n.length; i++) { const a = nodes[c.n[i - 1]], b = nodes[c.n[i]], e = ((a.ex ?? 0) + (b.ex ?? 0)) / 2; if (e > .05) (groups[(c.half + e).toFixed(2)] ??= []).push([cp(a.x, a.z), cp(b.x, b.z)]); } }
  const u = new Clipper();
  for (const h in groups) { const o = new ClipperOffset(2, 12), r = []; o.AddPaths(groups[h], JoinType.jtRound, EndType.etOpenRound); o.Execute(r, (+h + extra) * S); u.AddPaths(r, PolyType.ptSubject, true); }
  const out = []; u.Execute(ClipType.ctUnion, out, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  return Clipper.CleanPolygons(out, .25 * S).filter(p => Math.abs(Clipper.Area(p)) > 6 * S * S);
}
const roadPoly = area(0), shPoly = area(SH);
const ROW = 40 * S, rowsOf = new WeakMap();
const pipFast = (polys, x, z) => {
  let rows = rowsOf.get(polys);
  if (!rows) { rowsOf.set(polys, rows = new Map()); for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; for (let r = Math.floor(Math.min(a.Y, b.Y) / ROW), to = Math.floor(Math.max(a.Y, b.Y) / ROW); r <= to; r++) (rows.get(r) ?? rows.set(r, []).get(r)).push(a, b); } }
  const e = rows.get(Math.floor(z / ROW)); let c = false; if (e) for (let i = 0; i < e.length; i += 2) { const a = e[i], b = e[i + 1]; if ((a.Y > z) !== (b.Y > z) && x < (b.X - a.X) * (z - a.Y) / (b.Y - a.Y) + a.X) c = !c; } return c;
};
const pip = (polys, x, z) => { let c = false; for (const p of polys) { if (x < p.bb[0] || x > p.bb[1] || z < p.bb[2] || z > p.bb[3]) continue; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a.Y > z) !== (b.Y > z) && x < (b.X - a.X) * (z - a.Y) / (b.Y - a.Y) + a.X) c = !c; } } return c; };

// ---------- 4. Üçgenleme ----------
const pts = [], cons = [], seen = new Map();
const add = (x, z) => { const k = Math.round(x * 20) + ',' + Math.round(z * 20); let i = seen.get(k); if (i === undefined) seen.set(k, i = pts.push([x, z]) - 1); return i; };
for (const set of [roadPoly, shPoly]) for (const p of set) {
  const ids = [];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = hyp(a.X - b.X, a.Y - b.Y) / S, n = Math.max(1, Math.round(l / (a.X / S < JX ? 12 : 8))); for (let k = 0; k < n; k++) ids.push(add((a.X + (b.X - a.X) * k / n) / S, (a.Y + (b.Y - a.Y) * k / n) / S)); });
  ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length]; if (a !== b) cons.push([a, b]); });
}
for (const l of lakes) { const ids = []; l.p.forEach((a, i) => { const b = l.p[(i + 1) % l.p.length], n = Math.max(1, Math.round(hyp(a[0] - b[0], a[1] - b[1]) / 7)); for (let k = 0; k < n; k++) ids.push(add(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)); }); ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length]; if (a !== b) cons.push([a, b]); }); }
// Cebin içinden geçen ana yolun kenarı: iki kaplama düzgün bir çizgide ayrılsın
for (const c of chains) if (c.kind === 'road' && !c.lot && c.half >= 3.5) for (const o of [-1, 1]) { let last = null; for (let i = 1; i < c.n.length; i++) { const a = nodes[c.n[i - 1]], b = nodes[c.n[i]], p = nodes[c.n[Math.max(0, i - 2)]], q = nodes[c.n[Math.min(c.n.length - 1, i + 1)]], N = (u, v) => { const l = hyp(v.x - u.x, v.z - u.z) || 1; return [-(v.z - u.z) / l, (v.x - u.x) / l]; }, na = N(p, b), nb = N(a, q); for (const t of [0, .5]) { const w = (c.half + (a.ex ?? 0) + ((b.ex ?? 0) - (a.ex ?? 0)) * t) * o, x = a.x + (b.x - a.x) * t + (na[0] + (nb[0] - na[0]) * t) * w, z = a.z + (b.z - a.z) * t + (na[1] + (nb[1] - na[1]) * t) * w, k = roadsNear(x, z, 4).some(r => r.s.c.lot && r.raw < -.4) ? add(x, z) : null; if (k !== null && last !== null && k !== last) cons.push([last, k]); last = k; } } }
const edgePts = pts.length;
for (const c of chains) if (c.kind === 'road') c.n.forEach((k, i) => { if (c.route || i % 2 === 0) add(nodes[k].x, nodes[k].z); if (c.route && i && i < c.n.length - 1) { const a = nodes[c.n[i - 1]], b = nodes[c.n[i + 1]], l = hyp(b.x - a.x, b.z - a.z) || 1; for (const o of [-.6, .6]) add(nodes[k].x - (b.z - a.z) / l * c.half * o, nodes[k].z + (b.x - a.x) / l * c.half * o); } });
const W = X1 - X0, H = Z1 - Z0;
const bandOf = (d, D, x) => D > 3400 ? 120 : D > DETAIL ? 58 : x < JX ? d < 30 ? 11 : d < FAR ? 18 : 34 : d < 14 ? 7 : d < 45 ? 11 : d < FAR ? 18 : 34;
for (const s of [7, 11, 18, 34, 58, 120]) for (let x = X0 + s / 2; x < X1; x += s) for (let z = Z0 + s / 2; z < Z1; z += s) {
  const px = x + (rnd() - .5) * s * .6, pz = z + (rnd() - .5) * s * .6; if (!inside(px, pz, 5) || DR(px, pz) > FAR_CUT + 200) continue;
  const D = DR(px, pz); if (D > DETAIL + 100 && s < 58 || D < DETAIL - 100 && s > 34) continue;
  let d = 1e9; for (const r of roadsNear(px, pz)) if (r.raw < d) d = r.raw;
  const rv = D < DETAIL ? riverNear(px, pz) : null; if (rv && rv.d < 5) continue;
  if (d > SH + 2 && bandOf(d, D, px) === s) add(px, pz);
}
for (const r of rivers) for (let i = 1; i < r.q.length - 1; i += r.q[i].x < JX ? 2 : 1) { // dere yatağı kesiti
  const a = r.q[i - 1], b = r.q[i + 1], q = r.q[i], l = hyp(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
  for (const o of [-r.w - 4.5, -r.w * .7, r.w * .7, r.w + 4.5]) { const x = q.x + nx * o, z = q.z + nz * o; let d = 1e9; for (const t of roadsNear(x, z, 20)) d = Math.min(d, t.raw); if (d > SH + 1.5 && inside(x, z, 10)) add(x, z); }
}
for (let i = 0; i <= 100; i++) for (const z of [Z0, Z1]) add(i === 100 ? X1 : X0 + W * i / 100, z);
for (let i = 1; i < 70; i++) for (const x of [X0, X1]) add(x, Z0 + H * i / 70);
const del = Delaunator.from(pts); const con = new Constrainautor(del);
let bad = 0; for (const [a, b] of cons) { try { con.constrainOne(a, b); } catch { bad++; } } con.delaunify?.(true);
console.log('nokta', pts.length, 'üçgen', del.triangles.length / 3, 'yok sayılan kenar', bad, '/', cons.length);
for (const set of [roadPoly, shPoly]) for (const p of set) p.bb = [Math.min(...p.map(a => a.X)), Math.max(...p.map(a => a.X)), Math.min(...p.map(a => a.Y)), Math.max(...p.map(a => a.Y))];
const Y = pts.map(([x, z]) => height(x, z));

// ---------- 5. Yüzey sınıfı ----------
export const SURF = ['asphalt', 'gravel', 'forest', 'grass', 'rock', 'town', 'meadow', 'shore', 'field', 'scree', 'broken', 'dirt'];
const poly = e => e.geometry.map(g => { const q = toXZ(g.lat, g.lon); return { X: q[0], Y: q[1] }; });
const withBB = p => (p.bb = [Math.min(...p.map(a => a.X)), Math.max(...p.map(a => a.X)), Math.min(...p.map(a => a.Y)), Math.max(...p.map(a => a.Y))], p);
const town = osm.filter(e => e.type === 'way' && /residential|commercial|industrial/.test(e.tags?.landuse ?? '')).map(e => withBB(poly(e)));
const green = osm.filter(e => e.type === 'way' && (/grass|scrub/.test(e.tags?.natural ?? '') || e.tags?.landuse === 'grass')).map(e => withBB(poly(e)));
const noise = (x, z) => { let s = 0; for (const [f, a] of [[1 / 420, 1], [1 / 170, .6], [1 / 70, .35]]) s += a * Math.sin(x * f * 6.28 + 1.7 * Math.sin(z * f * 5.1)) * Math.cos(z * f * 6.28 + 1.3 * Math.sin(x * f * 4.3)); return s; };
const T = del.triangles, surf = new Uint8Array(T.length / 3);
let steepRoad = 0, nRoad = 0;
for (let t = 0; t < surf.length; t++) {
  const [a, b, c] = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], x = (pts[a][0] + pts[b][0] + pts[c][0]) / 3, z = (pts[a][1] + pts[b][1] + pts[c][1]) / 3, y = (Y[a] + Y[b] + Y[c]) / 3;
  const ux = pts[b][0] - pts[a][0], uy = Y[b] - Y[a], uz = pts[b][1] - pts[a][1], vx = pts[c][0] - pts[a][0], vy = Y[c] - Y[a], vz = pts[c][1] - pts[a][1];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, slope = hyp(nx, nz) / (Math.abs(ny) + 1e-9);
  let s;
  if (pipFast(roadPoly, x * S, z * S)) { nRoad++; if (slope > .3) steepRoad++; let m = null; const pr = r => r.raw - (!r.s.c.lot && r.s.c.half >= 3.5 && r.raw < .05 ? 100 : 0); for (const r of roadsNear(x, z, 12)) if (!m || pr(r) < pr(m)) m = r; s = Math.max(0, SURF.indexOf(m?.s.c.surface)); }
  else if (pipFast(shPoly, x * S, z * S)) { let m = null; for (const r of roadsNear(x, z, 12)) if (!m || r.raw < m.raw) m = r; s = hyp(x - tc[0], z - tc[1]) < 620 ? 5 : m?.s.c.surface === 'dirt' ? 3 : 1; }
  else {
    const rv = riverNear(x, z), k = cover(x, z), far = DR(x, z) > DETAIL + 150;
    if (rv && rv.d < 4 || lakeNear(x, z, 2)) s = 7;
    else if (lakeNear(x, z, 45) && slope < .9) s = k === 10 ? 2 : noise(x, z) > .3 ? 6 : 3;
    else if (slope > (far ? 1.35 : 1.1)) s = 4;
    else if (k === 60) s = slope > .7 ? 4 : 9;
    else if (k === 10) s = 2;
    else if (k === 40) s = 8;
    else if (k === 50) s = hyp(x - tc[0], z - tc[1]) < 650 ? 5 : 3;
    else if (pip(town, x, z)) s = noise(x, z) > 0 ? 3 : 8;
    else s = y > 1750 ? 6 : noise(x, z) > .55 ? 6 : 3;
    if (s === 3 && slope > .85) s = 9;
  }
  surf[t] = s;
}
console.log('dik yol üçgeni', steepRoad, '/', nRoad);

// ---------- 7. Binalar ----------
const buildings = [];
const clip = (p, ex) => { const c = new Clipper(), o = []; c.AddPath(p.map(q => cp(q.X, q.Y)), PolyType.ptSubject, true); c.AddPaths(ex, PolyType.ptClip, true); c.Execute(ClipType.ctDifference, o, PolyFillType.pftNonZero, PolyFillType.pftNonZero); return o.sort((a, b) => Math.abs(Clipper.Area(b)) - Math.abs(Clipper.Area(a)))[0]; };
const clearAt = q => {
  const x = q.reduce((a, p) => a + p.X, 0) / q.length, z = q.reduce((a, p) => a + p.Y, 0) / q.length, R = Math.max(...q.map(p => hyp(p.X - x, p.Y - z))), out = [];
  for (const t of roadsNear(x, z, R + 4)) { const o = new ClipperOffset(2, 12), r = []; o.AddPath([cp(t.s.a.x, t.s.a.z), cp(t.s.b.x, t.s.b.z)], JoinType.jtRound, EndType.etOpenRound); o.Execute(r, (t.s.h + 3) * S); out.push(...r); }
  return out;
};
const near3 = q => { const ex = clearAt(q); return ex.length ? clip(q, ex) : q.map(a => cp(a.X, a.Y)); };
for (const e of osm) if (e.type === 'way' && e.tags?.building && e.geometry.length > 3) {
  const t = e.tags, q = near3(poly(e).slice(0, -1)); if (!q || Math.abs(Clipper.Area(q)) / S / S < 35) continue;
  if (Clipper.Area(q) < 0) q.reverse();
  const p = q.map(a => [a.X / S, a.Y / S]); if (!p.every(a => inside(...a, 5))) continue;
  const A = Math.abs(Clipper.Area(q)) / S / S, hs = p.map(a => height(...a)), top = Math.max(...hs), lo = Math.min(...hs);
  const mosque = t.building === 'mosque' || t.amenity === 'place_of_worship';
  const lv = +t['building:levels'] || (mosque ? 2 : /school|university|hospital|dormitory/.test(t.building) ? 4 : !inTownR(...p[0]) ? 2 : A < 90 ? 2 : A < 160 ? 3 + (e.id % 2) : 4 + (e.id % 3));
  buildings.push({ p: p.map(a => a.map(v => +v.toFixed(1))), lo: +(lo - 1).toFixed(1), hi: +((top + lo) / 2 + lv * 3.1).toFixed(1), k: mosque ? 1 : inTownR(...p[0]) ? A < 110 ? 2 : 0 : A < 220 ? 3 : 0, c: e.id % 7, name: mosque ? t.name : undefined });
}
const real = buildings.length;
// Uydu verisindeki bina tabanları: OSM'de çizilmemiş her yerde (yer ve ölçü gerçek; kat, renk ve malzeme tahmin)
{
  const grid = new Map(), C = 40, key = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C), put = (x, z, R) => { const k = key(x, z); (grid.get(k) ?? grid.set(k, []).get(k)).push([x, z, R]); };
  const mid = p => [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length], hit = (x, z, R) => { const i = Math.floor(x / C), j = Math.floor(z / C); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const t of grid.get((i + a) + ',' + (j + b)) ?? []) if (hyp(t[0] - x, t[1] - z) < (R + t[2]) * .72) return true; return false; };
  for (const b of buildings) { const m = mid(b.p); put(...m, Math.max(...b.p.map(q => hyp(q[0] - m[0], q[1] - m[1])))); }
  for (const [n, h] of HOUSES.entries()) {
    let p = []; for (let i = 0; i < h.length; i += 2) p.push(toXZ(h[i], h[i + 1])); const c0 = mid(p); if (DR(...c0) > DETAIL - 40 || !inside(...c0, 30) || roadsNear(...c0, 4).some(t => t.raw < 0)) continue;
    const q = near3(p.map(a => ({ X: a[0], Y: a[1] }))); if (!q) continue; const A = Math.abs(Clipper.Area(q)) / S / S; if (A < 16) continue; if (Clipper.Area(q) < 0) q.reverse(); p = q.map(a => [a.X / S, a.Y / S]);
    if (HIDE.some(h => hyp(h[0] - c0[0], h[1] - c0[1]) < h[2])) continue; const m = mid(p), R = Math.max(...p.map(a => hyp(a[0] - m[0], a[1] - m[1]))); if (hit(...m, R) || KALE && hyp(m[0] - KALE.x, m[1] - KALE.z) < 60) continue; const rv = riverNear(...m); if (rv && rv.d < 4 || lakeNear(...m, 8)) continue;
    const hs = p.map(a => height(...a)), top = Math.max(...hs), lo = Math.min(...hs); if (top - lo > 8) continue; put(...m, R);
    const r = (n * 7919 % 1000) / 1000, core = inTownR(...m), v = inV(...m), barn = A < 48 && !core, long = A > 230 && !core;
    const k = core ? A < 110 ? 2 : 0 : barn ? 3 : long ? 4 : r < (v ? .66 : .42) ? 2 : 3, lv = core ? A < 90 ? 2 : A < 160 ? 3 + n % 2 : 4 + n % 2 : k === 2 ? A > 75 && r * 10 % 1 < .3 ? 3 : 2 : 2;
    buildings.push({ p: p.map(a => a.map(t => +t.toFixed(1))), lo: +(lo - 1).toFixed(1), hi: +(barn ? top + 2.5 : long ? top + 3.4 : k === 3 ? (top + lo) / 2 + 6 : (top + lo) / 2 + lv * 3).toFixed(1), k, c: v ? [4, 4, 2, 4, 0, 1, 4][n % 7] : n % 7, ms: 1, v: v ? 1 : undefined });
    if (CABINS.some(q => { const t = toXZ(q[0], q[1]); return hyp(t[0] - m[0], t[1] - m[1]) < q[2]; }) && A < 140) { const b = buildings.at(-1); b.k = 3; b.w = 1; b.hi = +((top + lo) / 2 + 4.4).toFixed(1); }
    { const q = CHALETS.find(q => hyp(q[0] - m[0], q[1] - m[1]) < q[2]); if (q) { const b = buildings.at(-1); b.k = 3; b.w = q[4] ?? 1; b.r = q[3]; b.hi = +((top + lo) / 2 + (A > 140 ? 5.6 : 3.8)).toFixed(1); } }
  }
}
for (const q of MOSQUE) { const [x, z] = toXZ(...q), b = buildings.filter(b => b.ms && b.k !== 3).map(b => [hyp(b.p[0][0] - x, b.p[0][1] - z), b]).sort((a, b) => a[0] - b[0])[0]; if (b && b[0] < 70) { b[1].k = 1; b[1].hi = +(b[1].lo + 7).toFixed(1); } else console.log('cami yok', q, b?.[0]); }
// Kendi modeli olan yapıların tabanı (k 8: çizilmez, araba çarpar)
const spots = SPOTS.map(([n, x, z, ry, w, d, h]) => { const c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => [x + u * c + v * s, z - u * s + v * c], ys = [[-1, 1], [0, 1], [1, 1], [0, 0]].map(([a, b]) => height(...at(a * (w ?? 0) / 2, b * (d ?? 0) / 2))), y = Math.max(...ys); if (w) buildings.push({ p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * w / 2, b * d / 2).map(v => +v.toFixed(1))), lo: +(y - 1).toFixed(1), hi: +(y + h).toFixed(1), k: 8, c: 0, ms: 1 }); return { n, at: [r1(x), +y.toFixed(2), r1(z)], ry, w, d }; });
const ms = buildings.length - real; console.log('uydudan bina', ms, 'Yavuzköy', buildings.filter(b => b.ms && inV(...b.p[0])).length);
// OSM'de çizilmemiş evler: yalnızca gerçek yerleşim alanlarının içine, yola bakacak şekilde tamamlanır
const takenGrid = new Map(), tkey = (x, z) => Math.floor(x / 50) * 100003 + Math.floor(z / 50);
const taken = { push(...l) { for (const t of l) { const k = tkey(t[0], t[1]); (takenGrid.get(k) ?? takenGrid.set(k, []).get(k)).push(t); } }, some(f, x, z) { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (takenGrid.get(tkey(x + i * 50, z + j * 50))?.some(f)) return true; return false; } };
taken.push(...buildings.map(b => [b.p.reduce((a, q) => a + q[0], 0) / b.p.length, b.p.reduce((a, q) => a + q[1], 0) / b.p.length, 11]));
const clash = (p, X, Z, r, gap) => buildings.some(q => Math.abs(q.p[0][0] - X) < 90 && Math.abs(q.p[0][1] - Z) < 90 && (pdist(q.p, X, Z) < r + gap || p.some(c => pdist(q.p, ...c) < gap) || q.p.some(c => pdist(p, ...c) < gap)));
// Adı bilinen yerler: üstünde/yanında bina yoksa yola bakan bir bina konur (yeri gerçek, biçimi tahmin)
const SIZE = { hastane: [34, 15, 5], okul: [26, 13, 3], resmi: [20, 13, 3], saglik: [16, 12, 2], itfaiye: [18, 12, 2], akaryakit: [12, 9, 1], otel: [16, 12, 5] };
const pdist = (p, x, z) => { let d = 1e9; p.forEach((a, i) => { const b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, hyp(x - a[0] - dx * t, z - a[1] - dz * t)); }); let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c ? 0 : d; };
const homes = [], shopY = [];
for (const [name, type, lat, lon, src] of PLACES) {
  const [x, z] = toXZ(lat, lon), cand = buildings.map((b, i) => [pdist(b.p, x, z), i]).filter(([, i]) => type === 'cami' ? buildings[i].k === 1 : buildings[i].k !== 1 && buildings[i].k !== 8).sort((a, b) => a[0] - b[0]), full = i => homes.filter(h => h.b === i).length;
  let b = cand.find(([d, i]) => d < (type === 'cami' ? 30 : 7) && (type === 'cami' || !full(i) || full(i) < 3 && !SIZE[type]))?.[1];
  if (b === undefined && type !== 'cami') {
    const [w, d, lv] = SIZE[type] ?? [11, 10, 4], R = hyp(w, d) / 2; let best = null;
    for (const s of segs) { const mx = (s.a.x + s.b.x) / 2, mz = (s.a.z + s.b.z) / 2; if (hyp(mx - x, mz - z) > 75) continue; const L = hyp(s.b.x - s.a.x, s.b.z - s.a.z) || 1, ux = (s.b.x - s.a.x) / L, uz = (s.b.z - s.a.z) / L;
      for (const sd of [-1, 1]) for (const g of [2.6, 6]) { const o = s.h + g + d / 2, X = mx - uz * sd * o, Z = mz + ux * sd * o, m = hyp(X - x, Z - z); if (best && m >= best.m) continue;
        const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [X + ux * u * w / 2 - uz * v * d / 2, Z + uz * u * w / 2 + ux * v * d / 2]);
        if (buildings.some(q => pdist(q.p, X, Z) < Math.min(w, d) / 2 + .6 || p.some(c => pdist(q.p, ...c) < .5) || q.p.some(c => pdist(p, ...c) < .5)) || p.some((c, i) => [0, .25, .5, .75].some(f => roadsNear(c[0] + (p[(i + 1) % 4][0] - c[0]) * f, c[1] + (p[(i + 1) % 4][1] - c[1]) * f, 12).some(t => t.raw < 1.6)))) continue; const rv = riverNear(X, Z); if (rv && rv.d < R + 2) continue;
        const hs = p.map(c => height(...c)); if (Math.max(...hs) - Math.min(...hs) > 9) continue; best = { m, p, hs, X, Z }; } }
    if (best) { b = buildings.length; const lo = Math.min(...best.hs), top = Math.max(...best.hs); buildings.push({ p: best.p.map(q => q.map(v => +v.toFixed(1))), lo: +(lo - 1).toFixed(1), hi: +((top + lo) / 2 + lv * 3.1 + .6).toFixed(1), k: 0, c: Math.floor(rnd() * 7), fill: 1 }); taken.push([best.X, best.Z, R]); if (best.m > 25) console.log('uzağa kondu', name, best.m.toFixed(0), 'm'); }
    else b = cand.find(([d, i]) => d < 40 && full(i) < 4)?.[1];
  }
  if (b === undefined) { console.log('YER BULUNAMADI', name); continue; } homes.push({ name, type, src, b, x, z });
}
// Yeni Cadde'ye bakan her binanın zemin katı dükkân olur; f = caddeye bakan yön, g = cadde kotu
const faceShops = () => { for (const b of buildings) if ((b.k === 0 || b.k === 2) && !b.f) { const cx = b.p.reduce((s, q) => s + q[0], 0) / b.p.length, cz = b.p.reduce((s, q) => s + q[1], 0) / b.p.length; let m = null; for (const r of roadsNear(cx, cz, 24)) if (r.s.c.shop && (!m || r.raw < m.raw)) m = r; if (!m || Math.min(...b.p.map(q => Math.min(...roadsNear(...q, 12).filter(t => t.s.c.shop).map(t => t.raw), 99))) > 6) continue; const { a, b: e } = m.s, dx = e.x - a.x, dz = e.z - a.z, t = clamp(((cx - a.x) * dx + (cz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), x = a.x + dx * t - cx, z = a.z + dz * t - cz, l = hyp(x, z) || 1; b.k = 0; b.f = [+(x / l).toFixed(2), +(z / l).toFixed(2)]; b.g = +(m.y + .15).toFixed(1); b.hi = +(b.g + Math.max(2, Math.round((b.hi - b.g) / 3.1)) * 3.1).toFixed(1); } };
faceShops();
// Tabela: binanın yola bakan cephesine; aynı cephede yer kalmazsa bir üst sıraya
const signs = [];
for (const h of homes) {
  const B = buildings[h.b], p = B.p; let best = null;
  p.forEach((a, i) => { const c = p[(i + 1) % p.length], l = hyp(c[0] - a[0], c[1] - a[1]); if (l < 3.5) return; const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2; let nx = (c[1] - a[1]) / l, nz = -(c[0] - a[0]) / l; if (pdist(p, mx + nx * .3, mz + nz * .3) === 0) nx = -nx, nz = -nz;
    const rd = roadsNear(mx + nx * 2, mz + nz * 2, 60).reduce((m, r) => { const t = r.raw + (r.s.c.route ? -6 : 0); return t < m ? t : m; }, 60), sc = rd - Math.min(l, 14) * .25; if (!best || sc < best.sc) best = { sc, a, c, l, nx, nz, i }; });
  if (!best) continue; const big = /hastane|okul|resmi|itfaiye|otel|akaryakit/.test(h.type), hgt = big ? 1.4 : 1.15, w = Math.min(best.l - .5, Math.max(4, h.name.length * hgt * .5 + .8)), ux = (best.c[0] - best.a[0]) / best.l, uz = (best.c[1] - best.a[1]) / best.l;
  let t = clamp((h.x - best.a[0]) * ux + (h.z - best.a[1]) * uz, w / 2 + .2, best.l - w / 2 - .2); const mid = [(best.a[0] + best.c[0]) / 2 + best.nx, (best.a[1] + best.c[1]) / 2 + best.nz], g = Math.max(height(...mid), B.lo + .5); let row = 0;
  const same = signs.filter(s => s.b === h.b && s.e === best.i); for (; row < 5; row++) { const free = q => !same.some(s => s.row === row && Math.abs(s.t - q) < (s.w + w) / 2 + .3), opt = [t]; for (let q = w / 2 + .2; q <= best.l - w / 2 - .2; q += .5) opt.push(q); const f = opt.filter(free).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0]; if (f !== undefined) { t = f; break; } }
  const split = B.g ?? B.hi - Math.max(1, Math.floor((B.hi - B.lo - .6) / 3.1)) * 3.1; // zemin kat tabanı (buildings.js ile aynı): tabela tentenin üstünde
  const y = Math.min(Math.max(g + 2.9, split + 3.15 + hgt / 2) + row * (hgt + .2), B.hi - .5); if (/lokanta|market|dukkan|eczane|banka/.test(h.type)) B.s = 1;
  signs.push({ b: h.b, e: best.i, row, t, w, n: h.name, k: h.type, s: h.src, h: hgt, at: [best.a[0] + ux * t + best.nx * .3, y, best.a[1] + uz * t + best.nz * .3], ry: Math.atan2(best.nx, best.nz) });
}
console.log('tabela', signs.length, '/', PLACES.length);
for (const c of [...chains].sort((a, b) => !!b.shop - !!a.shop)) if (c.kind === 'road') for (let i = 1; i < c.n.length - 1; i++) for (const sd of [-1, 1]) {
  const a = nodes[c.n[i]], b = nodes[c.n[i + 1]], L = hyp(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
  for (const row of [0, 1]) {
    const ctr = inTownR(a.x, a.z), core = hyp(a.x - tc[0], a.z - tc[1]) < 550; if (rnd() > (c.shop && !row ? 1 : core ? .6 : 0) * (row ? .5 : 1)) continue;
    const w = core ? 11 + rnd() * 6 : ctr ? 9 + rnd() * 4 : 8 + rnd() * 3, d = core ? 10 + rnd() * 3 : 7.5 + rnd() * 2.5, off = c.half + (c.shop ? 2.4 : core ? 3 : 5) + d / 2 + (row ? d + 6 + rnd() * 6 : rnd() * 3);
    const x = a.x - uz * sd * off, z = a.z + ux * sd * off; if (!inside(x, z, 60) || !(pip(town, x, z) || cover(x, z) === 50)) continue;
    const R = hyp(w, d) / 2; if (!core && taken.some(t => hyp(t[0] - x, t[1] - z) < R + t[2] * .75, x, z)) continue; if (roadsNear(x, z, 30).some(t => t.raw < d / 2 + 1.4)) continue; const rv = riverNear(x, z); if (rv && rv.d < R + 3) continue;
    const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + ux * u * w / 2 - uz * v * d / 2, z + uz * u * w / 2 + ux * v * d / 2]), hs = p.map(q => height(...q)), lo = Math.min(...hs), top = Math.max(...hs); if (top - lo > 7 || core && clash(p, x, z, Math.min(w, d) / 2, row ? 2.5 : .35)) continue;
    if (p.some(q => roadsNear(...q, 12).some(t => t.raw < 1.2))) continue;
    const lv = c.shop && !row ? 2 + Math.floor(rnd() * 3) : core ? 3 + Math.floor(rnd() * 3) : 2; taken.push([x, z, R]);
    buildings.push({ p: p.map(q => q.map(v => +v.toFixed(1))), lo: +(lo - 1).toFixed(1), hi: +((top + lo) / 2 + lv * 3).toFixed(1), k: core ? 0 : ctr ? (rnd() < .5 ? 2 : 3) : rnd() < .7 ? 3 : 2, c: Math.floor(rnd() * 7), fill: 1 });
  }
}
faceShops();
console.log('cadde dükkânı', buildings.filter(b => b.f).length);
// ---------- 7b. Köyler: yapılı alanlara (ESA) ve açık yamaçlara dağılmış ahşap evler, samanlıklar, bahçe çitleri ----------
const fences = [], wood = [], villages = [];
for (const q of places) {
  if (!/village|neighbourhood/.test(q.kind) || DR(...q.p) > DETAIL - 60 || !inside(...q.p, 300)) continue;
  const c = q.p; let built = 0; for (let x = -250; x <= 250; x += 10) for (let z = -250; z <= 250; z += 10) if (cover(c[0] + x, c[1] + z) === 50) built++;
  const want = clamp(Math.round(built / 4), 34, 70); let n = 0; const have = buildings.filter(b => b.k !== 9 && hyp(b.p[0][0] - c[0], b.p[0][1] - c[1]) < 320).length;
  if (q.kind === 'village' && !buildings.some(b => b.k === 1 && hyp(b.p[0][0] - c[0], b.p[0][1] - c[1]) < 450)) for (let k = 0; k < 500; k++) { // köy camisi: varlığı olası, yeri tahmin
    const a = rnd() * 6.28, r = 8 + k * .45, x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r, nr = roadsNear(x, z, 40), d = nr.reduce((m, t) => Math.min(m, t.raw), 99); if (d < 9 || d > 24) continue;
    const p = [[-5, -5], [5, -5], [5, 5], [-5, 5]].map(([u, v]) => [x + u, z + v]), hs = p.map(t => height(...t)), lo = Math.min(...hs), top = Math.max(...hs); if (top - lo > 3.5 || clash(p, x, z, 5, 5)) continue; const rv = riverNear(x, z); if (rv && rv.d < 12) continue;
    buildings.push({ p: p.map(t => t.map(v => +v.toFixed(1))), lo: +(lo - 1).toFixed(1), hi: +((top + lo) / 2 + 5).toFixed(1), k: 1, c: 0, fill: 1 }); taken.push([x, z, 9]); break;
  }
  for (let k = 0; k < 6000 && n < want - have; k++) {
    const a = rnd() * 6.28, r = 300 * Math.sqrt(rnd()) * (.35 + .65 * rnd()), x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r, cv = cover(x, z); if (DR(x, z) > DETAIL - 30 || rnd() > (cv === 50 ? 1 : cv === 30 || cv === 40 ? .3 : cv === 10 ? .04 : .15)) continue;
    const gx = (dem(x + 12, z) - dem(x - 12, z)) / 24, gz = (dem(x, z + 12) - dem(x, z - 12)) / 24, g = hyp(gx, gz); if (g > .55) continue; const L = g || 1, ux = g ? -gz / L : 1, uz = g ? gx / L : 0; // uzun kenar eşyükseltiye paralel
    const barn = rnd() < .22, w = barn ? 5 + rnd() * 1.5 : 8.5 + rnd() * 3, d = barn ? 4.4 + rnd() : 7.4 + rnd() * 1.6, R = hyp(w, d) / 2, rv = riverNear(x, z); if (rv && rv.d < R + 6 || roadsNear(x, z, 20).some(t => t.raw < R + 1.5) || taken.some(t => hyp(t[0] - x, t[1] - z) < R + t[2] + 3, x, z)) continue;
    const at = (u, v) => [x + ux * u - uz * v, z + uz * u + ux * v], p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => at(u * w / 2, v * d / 2)), hs = p.map(t => height(...t)), lo = Math.min(...hs), top = Math.max(...hs); if (top - lo > 5) continue;
    n++; taken.push([x, z, R]); buildings.push({ p: p.map(t => t.map(v => +v.toFixed(1))), lo: +(lo - 1).toFixed(1), hi: +(barn ? top + 2.6 : (top + lo) / 2 + 6).toFixed(1), k: 3, c: Math.floor(rnd() * 7), fill: 1 });
    if (barn) continue;
    if (rnd() < .6) { const [X, Z] = at(w / 2 + 1.1, (rnd() - .5) * d * .5); if (roadsNear(X, Z, 6).every(t => t.raw > 2)) wood.push([X, height(X, Z), Z, 1, Math.atan2(-ux, -uz)].map(r1)); }
    if (rnd() < .5) { const gw = 9 + rnd() * 5, gd = 9 + rnd() * 5, cs = [at(-gw, -gd), at(gw, -gd), at(gw, gd), at(-gw, gd)]; cs.forEach((s, i) => { const e = cs[(i + 1) % 4], l = hyp(e[0] - s[0], e[1] - s[1]), m = Math.floor(l / 3), vx = (e[0] - s[0]) / l, vz = (e[1] - s[1]) / l; for (let j = 0; j < m; j++) { if (i === 0 && (j === m >> 1)) continue; const o = (j + .5) * l / m, X = s[0] + vx * o, Z = s[1] + vz * o; if (roadsNear(X, Z, 8).some(t => t.raw < 1.8) || taken.some(t => hyp(t[0] - X, t[1] - Z) < t[2] * .8, X, Z)) continue; const h0 = height(X - vx * 1.5, Z - vz * 1.5), h1 = height(X + vx * 1.5, Z + vz * 1.5); if (Math.abs(h1 - h0) > 2.4) continue; fences.push([X, (h0 + h1) / 2, Z, 1, Math.atan2(-vz, vx), Math.atan2(h1 - h0, 3)].map(r1)); } }); }
  }
  n += have; villages.push({ name: q.name, at: [r1(c[0]), r1(height(...c)), r1(c[1])], houses: n }); console.log('köy', q.name, n, 'ev');
}
// Park etmiş arabalar (k: 9): merkez sokaklarında kaldırım kenarı
let ncar = 0;
for (const c of chains) if (c.kind === 'road') for (let i = 2; i < c.n.length - 3; i++) for (const sd of [-1, 1]) {
  const a = nodes[c.n[i]], b = nodes[c.n[i + 1]]; const D = hyp(a.x - tc[0], a.z - tc[1]); if (D > 700 || rnd() > (c.shop ? .4 : D < 450 ? .13 : .05) || Math.abs(b.y - a.y) > .9) continue; const L = hyp(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, o = c.half + 1.05, x = a.x - uz * sd * o, z = a.z + ux * sd * o;
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + ux * u * 2.05 - uz * v * .85, z + uz * u * 2.05 + ux * v * .85]); if (p.some(q => roadsNear(...q, 10).some(t => t.raw < .08)) || clash(p, x, z, .85, .25)) continue; const y = height(x, z), h0 = height(x - ux * 1.3, z - uz * 1.3), h1 = height(x + ux * 1.3, z + uz * 1.3); if (Math.abs(h1 - h0) > .7) continue;
  ncar++; buildings.push({ p: p.map(q => q.map(v => +v.toFixed(2))), lo: +y.toFixed(2), hi: +(y + 1.4).toFixed(2), k: 9, c: Math.floor(rnd() * 8), ry: +(Math.atan2(ux, uz) + (sd > 0 ? 0 : Math.PI)).toFixed(3), rx: +Math.atan2((h1 - h0) * (sd > 0 ? 1 : -1), 2.6).toFixed(3) });
}
console.log('park etmiş araba', ncar, 'çit', fences.length);

console.log('bina: gerçek', real, 'tamamlanan', buildings.length - real);

// ---------- 8. Ağaçlar ----------
const trees = [];
const bgrid = new Map(); for (const b of buildings) { const q = withBB(b.p.map(a => ({ X: a[0], Y: a[1] }))), [a, c, d, e] = q.bb; for (let i = Math.floor(a / 50); i <= Math.floor(c / 50); i++) for (let j = Math.floor(d / 50); j <= Math.floor(e / 50); j++) (bgrid.get(i * 100003 + j) ?? bgrid.set(i * 100003 + j, []).get(i * 100003 + j)).push(q); }
for (let x = X0 + 5; x < X1; x += 11.5) for (let z = Z0 + 5; z < Z1; z += 11.5) {
  const px = x + (rnd() - .5) * 10, pz = z + (rnd() - .5) * 10, r = rnd(); if (!inside(px, pz, 6) || DR(px, pz) > DETAIL) continue;
  const nr = roadsNear(px, pz); let d = 1e9; for (const q of nr) d = Math.min(d, q.raw);
  if (d < 3.2 || KALE && hyp(px - KALE.x, pz - KALE.z) < 52) continue;
  if (bsegs.some(([a, b, w]) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return hyp(px - a.x - dx * t, pz - a.z - dz * t) < w + 6; })) continue;
  const rv = riverNear(px, pz); if (rv && rv.d < 2 || lakeNear(px, pz, 5)) continue;
  const k = cover(px, pz); let pr = k === 10 ? .72 : k === 20 ? .25 : k === 30 ? .05 : k === 40 ? .03 : k === 50 ? .07 : .02;
  if (rv && rv.d < 14 && rv.w > 3) pr = Math.max(pr, .4); if (d > 300 || px < JX && d > 90) pr *= .5;
  if (r > pr || spots.some(q => hyp(q.at[0] - px, q.at[2] - pz) < (q.n === 'teras' ? 13 : 6))) continue; const y = height(px, pz, nr);
  const sl = hyp(height(px + 4, pz) - y, height(px, pz + 4) - y) / 4; if (sl > 1.3 || pip(bgrid.get(Math.floor(px / 50) * 100003 + Math.floor(pz / 50)) ?? [], px, pz)) continue;
  const shade = clamp((dem(px, pz + 40) - dem(px, pz - 40)) / 60, -.25, .25); // kuzeye bakan yamaç ladin sever
  const type = rv && rv.d < 16 && rv.w > 3 && rnd() < .5 ? 2 : k !== 10 && inV(px, pz, -300) ? (rnd() < .12 ? 2 : rnd() < .12 ? 0 : 1) : rnd() < clamp((y - 700) / 800 + .2 + shade, .1, .92) ? 0 : 1;
  trees.push(px, y - .4, pz, (.75 + rnd() * .6) * 1.05, type);
}
console.log('ağaç', trees.length / 5);

// Douglas-Peucker
function simplify(p, tol) { const keep = new Uint8Array(p.length), st = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1; while (st.length) { const [i, j] = st.pop(); let m = 0, d = tol; const [a, b] = [p[i], p[j]], dx = b[0] - a[0], dz = b[1] - a[1]; for (let k = i + 1; k < j; k++) { const t = clamp(((p[k][0] - a[0]) * dx + (p[k][1] - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), e = hyp(p[k][0] - a[0] - dx * t, p[k][1] - a[1] - dz * t); if (e > d) d = e, m = k; } if (m) keep[m] = 1, st.push([i, m], [m, j]); } return p.filter((_, i) => keep[i]); }

// ---------- 9. Yazdır ----------
const CH = 500, chunks = new Map();
for (let t = 0; t < surf.length; t++) { const a = T[t * 3]; const [p0, p1, p2] = [pts[a], pts[T[t * 3 + 1]], pts[T[t * 3 + 2]]]; if (DR(...p0) > FAR_CUT || Math.abs((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1])) < .02) continue; const fr = DR(...pts[a]) > DETAIL + 100, cs = fr ? 4 * CH : CH, k = (fr ? 'F' : '') + Math.floor((pts[a][0] - X0) / cs) + ',' + Math.floor((pts[a][1] - Z0) / cs); (chunks.get(k) ?? chunks.set(k, []).get(k)).push(t); }
const bufs = [], head = []; let off = 0;
const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = off; bufs.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) bufs.push(Buffer.alloc(pad)), off += pad; return o; };
for (const [k, ts] of chunks) {
  const map = new Map(), v = [], ix = []; ts.sort((a, b) => surf[a] - surf[b]);
  for (const t of ts) { const q = [T[t * 3], T[t * 3 + 2], T[t * 3 + 1]]; // Y yukarı bakacak sıra
    const [a, b, c] = q; if ((pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]) - (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) < 0) q.reverse();
    for (const i of q) { let j = map.get(i); if (j === undefined) { map.set(i, j = v.length / 3); v.push(pts[i][0], Y[i], pts[i][1]); } ix.push(j); } }
  head.push({ k, nv: v.length / 3, nt: ts.length, pos: put(new Float32Array(v)), idx: put(v.length / 3 > 65535 ? new Uint32Array(ix) : new Uint16Array(ix)), surf: put(Uint8Array.from(ts, t => surf[t])), wide: v.length / 3 > 65535 });
}
const treeOff = put(new Float32Array(trees));
fs.writeFileSync(new URL('../public/data/terrain.bin', import.meta.url), Buffer.concat(bufs));
const roads = chains.map(c => ({ name: c.name, cls: c.cls, kind: c.kind, half: c.half, surface: c.surface, src: c.src, wall: c.wall || undefined, gold: c.gold || undefined, shop: c.shop || undefined, wild: c.wild || undefined, pts: c.n.map(i => [r1(nodes[i].x), r1(nodes[i].y), r1(nodes[i].z), ...(nodes[i].ex > .05 ? [r1(nodes[i].ex)] : [])]) }));
{ const km = {}; for (const c of chains) { const k = c.surface + ' / ' + c.src; km[k] = (km[k] ?? 0) + c.len / 1000; } console.log('yol türü km (osm: gerçek kayıt, class: ana yol, rule: kural)', Object.fromEntries(Object.entries(km).sort().map(([k, v]) => [k, +v.toFixed(1)]))); }
const routes = ROUTES.flatMap(r => {
  const o = r.seq.map(({ k, c }) => [r1(nodes[k].x), r1(nodes[k].y), r1(nodes[k].z), r1(c.half + (nodes[k].ex ?? 0)), c.surface]);
  let len = 0; for (let j = 1; j < o.length; j++) len += hyp(o[j][0] - o[j - 1][0], o[j][2] - o[j - 1][2]);
  const cut = (id, name, q) => { let l = 0; for (let j = 1; j < q.length; j++) l += hyp(q[j][0] - q[j - 1][0], q[j][2] - q[j - 1][2]); console.log(name, (l / 1000).toFixed(2), 'km', q[0][1], '->', q.at(-1)[1], 'm'); return { id, name, length: Math.round(l), points: q }; };
  if (!r.split) return [cut(r.id, r.name, o)]; const s = toXZ(...r.split), m = o.reduce((a, q, i) => { const d = hyp(q[0] - s[0], q[2] - s[1]); return d < a[1] ? [i, d] : a; }, [0, 1e9])[0]; return [cut(r.id, r.name, o.slice(m)), cut(r.east.id, r.east.name, o.slice(0, m + 1).reverse())];
});
// ---------- 10. Köy levhaları: ayrımda ok + ad + gerçek yol uzunluğu, köy girişinde ad ----------
const roadSigns = [];
{
  const post = (seq, i, dir, kind, lines) => { i = clamp(i, 1, seq.length - 2); const a = nodes[seq[i].k], b = nodes[seq[i + dir].k], l = hyp(b.x - a.x, b.z - a.z) || 1; roadSigns.push({ kind, lines, at: [r1(a.x), r1(a.y), r1(a.z)], dir: [r1((b.x - a.x) / l), r1((b.z - a.z) / l)], half: r1(seq[i].c.half + (a.ex ?? 0)) }); };
  const R = ROUTES[0].seq, byJ = {}; for (const q of places) if (!/^(Yukarı|Aşağı)$/.test(q.name) && /village|neighbourhood/.test(q.kind) && q.path.length > 2 && q.len > 250 && q.len < 9500 && q.off < 400) (byJ[q.j] ??= []).push(q);
  const chainOf = q => { const o = []; for (let i = q.path.length - 1; i > 0; i--) { const c = chains.find(c => { const s = c.ids.indexOf(q.path[i]); return s >= 0 && (c.ids[s + 1] === q.path[i - 1] || c.ids[s - 1] === q.path[i - 1]); }); if (!c) break; if (o.at(-1)?.c === c) continue; const s = c.ids.indexOf(q.path[i]), fwd = c.ids[s + 1] === q.path[i - 1]; o.push({ c, fwd }); } return o.flatMap(({ c, fwd }) => (fwd ? c.n : [...c.n].reverse()).map(k => ({ k, c }))); };
  for (const j in byJ) {
    const i = R.reduce((m, s, k) => { const d = hyp(nodes[s.k].x - P[j][0], nodes[s.k].z - P[j][1]); return d < m[1] ? [k, d] : m; }, [0, 1e9])[0]; if (i < 12 || i > R.length - 12) continue;
    const l = byJ[j].sort((a, b) => a.len - b.len); const ex = P[l[0].path[Math.max(0, l[0].path.length - 3)]], a = nodes[R[i - 3].k], b = nodes[R[i + 3].k], side = Math.sign((b.x - a.x) * (ex[1] - P[j][1]) - (b.z - a.z) * (ex[0] - P[j][0])) || 1; // + sağda
    const pick = [...l.filter(q => q.kind === 'village'), ...l.filter(q => q.kind !== 'village')].slice(0, 4).sort((a, b) => a.len - b.len), lines = s => pick.map(q => ({ text: q.name, km: Math.max(1, Math.round(q.len / 1000)), arrow: s > 0 ? 'right' : 'left' }));
    post(R, i - 7, 1, 'direction', lines(side)); post(R, i + 7, -1, 'direction', lines(-side)); console.log('ayrım', i, pick.map(q => q.name).join(', '), side > 0 ? 'sağ' : 'sol');
  }
  for (const v of villages) { const q = places.find(t => t.name === v.name && Math.abs(t.p[0] - v.at[0]) < 1); if (q.len < 250) { const i = R.reduce((m, s, k) => { const d = hyp(nodes[s.k].x - q.p[0], nodes[s.k].z - q.p[1]); return d < m[1] ? [k, d] : m; }, [0, 1e9])[0]; post(R, i - 32, 1, 'town', [v.name]); post(R, i + 32, -1, 'town', [v.name]); } else { const s = chainOf(q); if (s.length > 50) post(s, s.length - 42, 1, 'town', [v.name]); } }
}
// Mahalle levhası (Balcılar ayrımı) ve yüksek gerilim hattı (OSM), sırttaki vericiler
{
  const R = ROUTES[0].seq, [x, z] = toXZ(41.23219, 42.40214), i = R.reduce((m, s, k) => { const d = hyp(nodes[s.k].x - x, nodes[s.k].z - z); return d < m[1] ? [k, d] : m; }, [0, 1e9])[0];
  for (const [s, d, side] of [[1, -1, 'left'], [-1, 1, 'right']]) { let j = i + s * 9; while (roadSigns.some(q => hyp(q.at[0] - nodes[R[j].k].x, q.at[2] - nodes[R[j].k].z) < 26) && Math.abs(j - i) < 40) j += s; const a = nodes[R[j].k], b = nodes[R[j + d].k], l = hyp(b.x - a.x, b.z - a.z); roadSigns.push({ kind: 'mahalle', lines: [{ text: 'BALCILAR - SIRT', arrow: side }, { text: 'TOPÇULAR MAH.', arrow: side }], at: [r1(a.x), r1(a.y), r1(a.z)], dir: [r1((b.x - a.x) / l), r1((b.z - a.z) / l)], half: r1(R[j].c.half + (a.ex ?? 0)) }); }
}
{ // Artvin çıkışında uzaklık levhası: uzaklık rotadan ölçülür, levhanın kendisi tahmin
  const R = ROUTES[0].seq, len = R.reduce((s, q, i) => i ? s + hyp(nodes[q.k].x - nodes[R[i - 1].k].x, nodes[q.k].z - nodes[R[i - 1].k].z) : 0, 0), [x, z] = toXZ(...TOWN.center), mid = R.reduce((m, q, i) => { const d = hyp(nodes[q.k].x - x, nodes[q.k].z - z); return d < m[1] ? [i, d] : m; }, [0, 1e9])[0];
  const km = Math.round((len - R.slice(1, mid + 1).reduce((s, q, i) => s + hyp(nodes[q.k].x - nodes[R[i].k].x, nodes[q.k].z - nodes[R[i].k].z), 0)) / 1000), i = R.length - 30, a = nodes[R[i].k], b = nodes[R[i - 1].k], l = hyp(b.x - a.x, b.z - a.z) || 1;
  roadSigns.push({ kind: 'direction', lines: [{ text: 'Şavşat', km, arrow: 'up' }], at: [r1(a.x), r1(a.y), r1(a.z)], dir: [r1((b.x - a.x) / l), r1((b.z - a.z) / l)], half: r1(R[i].c.half + (a.ex ?? 0)) });
}
const pylons = osm.filter(e => e.tags?.power === 'line').map(e => e.geometry.map(g => toXZ(g.lat, g.lon)).filter(q => inside(...q, 20)).map(([x, z]) => [r1(x), r1(height(x, z)), r1(z)])).filter(l => l.length > 1);
const masts = MASTS.map(q => { const [x, z] = toXZ(...q); return [r1(x), r1(height(x, z)), r1(z)]; });
const at = (lat, lon) => { const [x, z] = toXZ(lat, lon); return [r1(x), r1(height(x, z)), r1(z)]; };
fs.writeFileSync(new URL('../public/data/map.json', import.meta.url), JSON.stringify({
  attribution: '© OpenStreetMap contributors (ODbL) · Microsoft Building Footprints ve Road Detections (ODbL) · Copernicus DEM GLO-30 © DLR/Airbus, ESA · ESA WorldCover 2021 (CC BY 4.0)', surfaces: SURF, bounds: [X0, Z0, X1, Z1].map(r1), chunks: head, trees: { off: treeOff, n: trees.length / 5 }, rivers: rivers.map(r => ({ name: r.name, half: r.w, pts: r.q.map(q => [r1(q.x), r1(q.y), r1(q.z)]) })), roads, routes, buildings, villages, roadSigns, lakes: lakes.map(l => ({ name: l.name, y: r1(l.y), at: l.m.map(r1), p: l.p.map(q => q.map(r1)) })), pylons, masts, spots, reservoirs: reservoirs.map(r => ({ name: r.name, y: r1(r.y), rings: r.rings.map(q => simplify(q, 14)).filter(q => q.length > 3 && q.some(v => DR(...v) < FAR_CUT)).map(q => q.map(v => v.map(Math.round))) })), bend: { ...POINTS, wall: WALL.map(([x, z, h]) => [x, r1(roadsNear(x, z, 40).filter(t => t.s.c.lot).sort((a, b) => a.raw - b.raw)[0]?.y ?? height(x, z)), z, h]) }, fences, wood, spurs: spurs.map(q => q.path.map(n => P[n].map(r1))), signs: signs.map(s => ({ n: s.n, k: s.k, s: s.s, w: r1(s.w), h: s.h, at: s.at.map(r1), ry: +s.ry.toFixed(3) })),
  landmarks: Object.fromEntries(Object.entries(LANDMARKS).filter(([, q]) => inside(...toXZ(...q), 20)).map(([k, q]) => [k, at(...q)]).map(([k, q]) => [k, k === 'castle' ? [q[0], r1(KALE.y), q[2]] : q])),
  places: osm.filter(e => e.type === 'node' && e.tags?.place && e.tags.name).map(e => ({ name: e.tags.name, kind: e.tags.place, at: at(e.lat, e.lon) })),
}));
console.log('terrain.bin MB', (off / 1e6).toFixed(2), 'map.json MB', (fs.statSync(new URL('../public/data/map.json', import.meta.url)).size / 1e6).toFixed(2), 'parça', head.length);
