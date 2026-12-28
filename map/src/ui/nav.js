// Yol ağı üzerinde yer bulma ve en hızlı yol. Three.js ve DOM bilmez.
export const KMH = { asphalt: 60, broken: 38, gravel: 32, dirt: 22, town: 35 };
export const SURFACE_NAMES = { asphalt: 'Asfalt', broken: 'Bozuk asfalt', gravel: 'Çakıl', dirt: 'Toprak', town: 'Beton, parke' };

export function createNav(roads) {
  const N = [], id = new Map();
  const node = (p, end) => { if (!end) return N.push({ x: p[0], y: p[1], z: p[2], e: [] }) - 1; const k = p[0].toFixed(1) + ',' + p[2].toFixed(1); let i = id.get(k); if (i === undefined) id.set(k, i = node(p)); return i; };
  for (const r of roads) { let a = -1; r.pts.forEach((p, i) => { const b = node(p, i === 0 || i === r.pts.length - 1); if (a >= 0 && a !== b) { const l = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z); N[a].e.push({ to: b, l, r }); N[b].e.push({ to: a, l, r }); } a = b; }); }
  // Kopuk küçük parçalara yol tarif edilmez
  let big = []; const seen = new Uint8Array(N.length);
  for (let s = 0; s < N.length; s++) if (!seen[s]) { const c = [s]; seen[s] = 1; for (let i = 0; i < c.length; i++) for (const e of N[c[i]].e) if (!seen[e.to]) seen[e.to] = 1, c.push(e.to); if (c.length > big.length) big = c; }
  const nearest = (x, z) => { let b = -1, d = Infinity; for (const i of big) { const q = (N[i].x - x) ** 2 + (N[i].z - z) ** 2; if (q < d) d = q, b = i; } return { i: b, d: Math.sqrt(d), ...N[b] }; };

  function route(from, to) {
    const D = new Float64Array(N.length).fill(Infinity), prev = new Int32Array(N.length).fill(-1), via = [], H = [[0, from]]; D[from] = 0;
    const push = v => { let i = H.push(v) - 1; while (i) { const p = i - 1 >> 1; if (H[p][0] <= v[0]) break; H[i] = H[p]; i = p; } H[i] = v; };
    const pop = () => { const t = H[0], v = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= v[0]) break; H[i] = H[c]; i = c; } H[i] = v; } return t; };
    while (H.length) { const [d, u] = pop(); if (u === to) break; if (d > D[u]) continue; for (const e of N[u].e) { const c = d + e.l / (KMH[e.r.surface] ?? 30) * 3.6; if (c < D[e.to]) { D[e.to] = c; prev[e.to] = u; via[e.to] = e; push([c, e.to]); } } }
    if (D[to] === Infinity) return null;
    const ids = [to]; while (ids[0] !== from) ids.unshift(prev[ids[0]]);
    const pts = [], mix = {}; let s = 0; ids.forEach((i, k) => { if (k) { const e = via[i]; s += e.l; mix[e.r.surface] = (mix[e.r.surface] ?? 0) + e.l; } pts.push({ x: N[i].x, y: N[i].y, z: N[i].z, s, r: k ? via[i].r : null }); });
    // Dönüşler: üç ve daha fazla kolun birleştiği yerde yön belirgin değişiyorsa
    const turns = [], ahead = (k, dir) => { let j = k; while (pts[j + dir] && Math.abs(pts[j].s - pts[k].s) < 16) j += dir; const a = pts[k], b = pts[j], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
    for (let k = 1; k < ids.length - 1; k++) if (N[ids[k]].e.length > 2) { const [ax, az] = ahead(k, -1), [bx, bz] = ahead(k, 1), ang = Math.atan2(-ax * bz + az * bx, -ax * bx - az * bz) * 57.3; if (Math.abs(ang) > 32 && pts[k].s - (turns.at(-1)?.s ?? -99) > 18) turns.push({ s: pts[k].s, ang, road: pts[k + 1].r.name }); }
    return { pts, length: s, seconds: D[to], mix, turns };
  }
  return { nearest, route, nodes: N };
}
