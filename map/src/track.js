// Gerçek harita rotasını driving/ tarafının beklediği "track" nesnesine çevirir (bkz. driving/README.md).
const STEP = 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createTrack(data, id = data.meta.routes[0].id, reverse = false) {
  const pts = data.meta.routes.find(r => r.id === id).points, src = reverse ? [...pts].reverse() : pts;
  // 2 m aralıkla yeniden örnekle
  const cum = [0]; for (let i = 1; i < src.length; i++) cum.push(cum[i - 1] + Math.hypot(src[i][0] - src[i - 1][0], src[i][2] - src[i - 1][2]));
  const n = Math.floor(cum.at(-1) / STEP), raw = [];
  for (let i = 0, j = 1; i <= n; i++) { const s = i * STEP; while (j < src.length - 1 && cum[j] < s) j++; const f = (s - cum[j - 1]) / (cum[j] - cum[j - 1] || 1), a = src[j - 1], b = src[j], m = k => a[k] + (b[k] - a[k]) * f; raw.push({ x: m(0), y: m(1), z: m(2), s, half: m(3), surface: a[4] }); }
  const road = raw.map((p, i) => { const a = raw[Math.max(0, i - 1)], b = raw[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l; return { ...p, dx, dz, lx: dz, lz: -dx }; });
  const length = road.at(-1).s;

  const G = 100, grid = new Map();
  road.forEach((p, i) => { const k = Math.floor(p.x / G) * 100003 + Math.floor(p.z / G); (grid.get(k) ?? grid.set(k, []).get(k)).push(i); });
  const close = (x, z) => { const a = Math.floor(x / G), b = Math.floor(z / G); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) if (grid.has((a + u) * 100003 + b + v)) return true; return false; };
  function nearest(x, z, hint = -1, range = 40) {
    let best = Infinity, bi = 0;
    const see = i => { const p = road[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d, bi = i; };
    if (hint >= 0) for (let i = Math.max(0, hint - range), to = Math.min(n, hint + range); i <= to; i++) see(i);
    else {
      const a = Math.floor(x / G), b = Math.floor(z / G);
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const i of grid.get((a + u) * 100003 + b + v) ?? []) see(i);
      if (best > G * G) for (let i = 0; i <= n; i++) see(i); // yoldan uzakta: hepsine bak
    }
    const p = road[bi], along = (x - p.x) * p.dx + (z - p.z) * p.dz, j = clamp(bi + Math.sign(along), 0, n), f = j === bi ? 0 : clamp(Math.abs(along) / STEP, 0, 1), q = road[j];
    return { index: bi, dist: Math.hypot(x - p.x - (q.x - p.x) * f, z - p.z - (q.z - p.z) * f), lateral: (x - p.x) * p.lx + (z - p.z) * p.lz, y: p.y + (q.y - p.y) * f, half: p.half + (q.half - p.half) * f, s: p.s + along, surface: p.surface };
  }
  const terrainHeight = (x, z) => data.heightAt(x, z) ?? -1e3;
  /** Arazi + yollar + köprüler tek ağda. Rotanın yakınındaki parçalar alınır. */
  function buildTerrain(margin = 700) {
    // Sonsuz pay: bütün ayrıntılı parçalar bir kez alınır (72 km'de her noktadan yeniden sormak saniyeler sürüyordu)
    const whole = margin === Infinity && data.colliders([0, 0, Infinity]);
    const parts = new Set(); for (let i = 0; !whole && i <= n; i += 100) for (const c of data.colliders([road[i].x, road[i].z, margin])) parts.add(c.vertices.buffer === data.bin ? c.vertices.byteOffset : -1 - c.vertices.length * 1e-3 - Math.abs(c.vertices[0]));
    const all = whole || data.colliders().filter(c => c.vertices.buffer !== data.bin || parts.has(c.vertices.byteOffset));
    const nv = all.reduce((s, c) => s + c.vertices.length, 0), ni = all.reduce((s, c) => s + c.indices.length, 0), vertices = new Float32Array(nv), indices = new Uint32Array(ni);
    let v = 0, k = 0; for (const c of all) { vertices.set(c.vertices, v); for (let i = 0; i < c.indices.length; i++) indices[k++] = c.indices[i] + v / 3; v += c.vertices.length; }
    const roadDist = new Float32Array(nv / 3).fill(99); return { vertices, indices, roadDist };
  }
  function buildRibbon(from = 1, to = -1, lift = 0) {
    const vertices = new Float32Array(road.length * 6), indices = new Uint32Array(n * 6);
    road.forEach((p, i) => { [from, to].forEach((o, k) => { const x = p.x + p.lx * p.half * o, z = p.z + p.lz * p.half * o; vertices.set([x, (data.heightAt(x, z, p.y + 1) ?? p.y) + lift, z], i * 6 + k * 3); }); if (i < n) { const a = i * 2; indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6); } });
    return { vertices, indices };
  }
  /** Rotaya 12 m'den yakın korkuluk ve beton bariyerler (kutu çarpışması için). */
  function buildRails() {
    const { rails, blocks } = data.barriers(), o = [];
    for (const [l, len] of [[rails, 4], [blocks, 2]]) for (const [x, y, z, , ry, rz] of l) { if (!close(x, z)) continue; const q = nearest(x, z); if (q.dist < 12) o.push({ x, y: y + .42, z, yaw: ry + Math.PI / 2, pitch: -rz, length: len }); }
    return o;
  }
  const pose = i => { const p = road[clamp(i, 0, n)]; return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(p.dx, p.dz) }; };
  return { road, length, step: STEP, nearest, terrainHeight, buildTerrain, buildRibbon, buildRails, pose, startIndex: 12, timerStart: 40, finish: length - 40, ramp: null, cones: [] };
}
