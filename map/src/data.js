// Harita verisi ve sorguları. Three.js bilmez; tarayıcıda, Node'da ve testlerde çalışır.
const CH = 500, BIN = 20, ROAD = new Set(['asphalt', 'broken', 'dirt']); // çakıl ve beton banketle ortak, o yüzden burada yok
export const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Yolun i noktasındaki eğriliği (1/m); + sağa, - sola döner. */
export const bend = (p, i) => { const a = p[Math.max(0, i - 3)], b = p[i], c = p[Math.min(p.length - 1, i + 3)], u = [b[0] - a[0], b[2] - a[2]], v = [c[0] - b[0], c[2] - b[2]], l = Math.hypot(...u), m = Math.hypot(...v); return l && m ? Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) / ((l + m) / 2) : 0; };

export async function loadMapData(base = './data/') {
  const get = async (name, kind, left = 3) => {
    try { const r = await fetch(base + name); if (!r.ok) throw new Error(name + ' ' + r.status); return await r[kind](); }
    catch (e) { if (left <= 1) throw e; await new Promise(f => setTimeout(f, 600)); return get(name, kind, left - 1); } // yarıda kesilen indirmeyi yeniden dene
  };
  const [meta, bin] = await Promise.all([get('map.json', 'json'), get('terrain.bin', 'arrayBuffer')]);
  return createMapData(meta, bin);
}

export function createMapData(meta, bin) {
  const [X0, Z0] = meta.bounds, SURF = meta.surfaces, chunks = new Map();
  for (const h of meta.chunks) chunks.set(h.k, { ...h, bins: null, positions: new Float32Array(bin, h.pos, h.nv * 3), indices: new (h.wide ? Uint32Array : Uint16Array)(bin, h.idx, h.nt * 3), surfaces: new Uint8Array(bin, h.surf, h.nt) });

  // --- Yükseklik ve yüzey sorgusu ---
  const bridges = meta.roads.filter(r => r.kind === 'bridge');
  function hit(x, z) {
    for (const [pre, cs] of [['', CH], ['F', CH * 4]]) for (const [i, j] of [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) {
      const c = chunks.get(pre + (Math.floor((x - X0) / cs) + i) + ',' + (Math.floor((z - Z0) / cs) + j)); if (!c) continue;
      if (!c.bins) { c.bins = new Map(); for (let t = 0; t < c.nt; t++) { let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (let k = 0; k < 3; k++) { const o = c.indices[t * 3 + k] * 3; a = Math.min(a, c.positions[o]); b = Math.max(b, c.positions[o]); d = Math.min(d, c.positions[o + 2]); e = Math.max(e, c.positions[o + 2]); } for (let u = Math.floor(a / BIN); u <= Math.floor(b / BIN); u++) for (let v = Math.floor(d / BIN); v <= Math.floor(e / BIN); v++) { const q = u * 100003 + v; (c.bins.get(q) ?? c.bins.set(q, []).get(q)).push(t); } } }
      for (const t of c.bins.get(Math.floor(x / BIN) * 100003 + Math.floor(z / BIN)) ?? []) {
        const P = c.positions, [a, b, d] = [0, 1, 2].map(k => c.indices[t * 3 + k] * 3);
        const den = (P[b + 2] - P[d + 2]) * (P[a] - P[d]) + (P[d] - P[b]) * (P[a + 2] - P[d + 2]); if (!den) continue;
        const u = ((P[b + 2] - P[d + 2]) * (x - P[d]) + (P[d] - P[b]) * (z - P[d + 2])) / den, v = ((P[d + 2] - P[a + 2]) * (x - P[d]) + (P[a] - P[d]) * (z - P[d + 2])) / den, w = 1 - u - v;
        if (u > -1e-4 && v > -1e-4 && w > -1e-4) return { y: u * P[a + 1] + v * P[b + 1] + w * P[d + 1], surface: SURF[c.surfaces[t]], road: ROAD.has(SURF[c.surfaces[t]]) };
      }
    }
    return null;
  }
  const deck = (x, z) => span(x, z)?.y ?? null;
  function span(x, z) {
    for (const r of bridges) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], dx = b[0] - a[0], dz = b[2] - a[2], L = dx * dx + dz * dz, t = ((x - a[0]) * dx + (z - a[2]) * dz) / L, e = 1.2 / Math.sqrt(L); // e: virajlı köprüde parçalar arasında boşluk kalmasın
      if (t >= (i > 1 ? -e : 0) && t <= (i < r.pts.length - 1 ? 1 + e : 1) && Math.abs((x - a[0]) * dz - (z - a[2]) * dx) / Math.sqrt(L) <= r.half) return { y: a[1] + (b[1] - a[1]) * t, surface: r.surface, road: true }; }
    return null;
  }
  /** Zemin: { y, surface }. yMax verilirse köprünün altındayken arazi döner. */
  const groundAt = (x, z, yMax = Infinity) => { const g = hit(x, z), d = span(x, z); return d && d.y <= yMax + 1 && (!g || d.y > g.y) ? d : g; };
  const heightAt = (x, z, yMax) => groundAt(x, z, yMax)?.y ?? null;

  // --- Bariyer ve direk yerleri: [x, y, z, ölçek, rotY, rotZ], nesnenin boyu yerel X ekseninde ---
  let made = null;
  function barriers() {
    if (made) return made;
    // Uçurum tarafında. Kentte çoğunlukla var; vadi yolunda (r.wild) gerçekte olduğu gibi yalnız köprü başlarında ve bazı dış virajlarda
  const ends = bridges.flatMap(b => [b.pts[0], b.pts.at(-1)]);
  const rails = [], blocks = [], poles = [], center = meta.landmarks.center;
  const roadSeg = []; for (const r of meta.roads) if (r.kind !== 'tunnel') for (let i = 0; i < r.pts.length; i++) roadSeg.push([r.pts[i][0], r.pts[i][2], r.half + (r.pts[i][3] ?? 0), r]);
  const rh = new Map(); for (const s of roadSeg) { const k = Math.floor(s[0] / 20) + ',' + Math.floor(s[1] / 20); (rh.get(k) ?? rh.set(k, []).get(k)).push(s); }
  const onOther = (x, z, r) => { const i = Math.floor(x / 20), j = Math.floor(z / 20); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of rh.get((i + a) + ',' + (j + b)) ?? []) if (Math.hypot(s[0] - x, s[1] - z) < s[2] + (s[3] === r ? .1 : 1.5)) return true; return false; };
  for (const r of meta.roads) if (r.kind === 'road') {
    let acc = 0, dist = 0; for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, slope = Math.atan2(b[1] - a[1], L), half = r.half + Math.max(a[3] ?? 0, b[3] ?? 0), turn = bend(r.pts, i);
      const guard = s => half - r.half > 1 ? 1 : !r.wild ? (r.half > 3.5 ? .85 : .4) : ends.some(e => Math.hypot(e[0] - a[0], e[2] - a[2]) < 45) ? 1 : Math.abs(turn) > 1 / 70 && s === -Math.sign(turn) ? .55 : .07;
      for (; acc < L; acc += 4) {
        const f = acc / L, x = a[0] + ux * acc, z = a[2] + uz * acc, y = a[1] + (b[1] - a[1]) * f; dist += 4;
        for (const s of [-1, 1]) {
          const px = x - uz * s * (half + .75), pz = z + ux * s * (half + .75), down = hit(x - uz * s * (half + 9), z + ux * s * (half + 9)); if (!down) continue;
          const g = hit(px, pz), gy = g?.y; if (gy === undefined || g.road || Math.abs(gy - y) > 1.2 || onOther(px, pz, r)) continue;
          const ry = Math.atan2(-uz, ux) + (s > 0 ? Math.PI : 0), part = hash(Math.floor(dist / 72) + s * 7, r.pts[0][0]);
          if (y - down.y > 2.5 && part < guard(s)) (part < .16 && !r.wild ? blocks : rails).push([px, gy, pz, 1, ry, s > 0 ? -slope : slope]), part < .16 && !r.wild && blocks.push([px + ux * 2, gy + Math.tan(slope) * 2, pz + uz * 2, 1, ry, s > 0 ? -slope : slope]);
          else if (s > 0 && dist % 36 === 0 && Math.hypot(x - center[0], z - center[2]) < 1100) poles.push([px, gy, pz, 1, ry]);
        }
      }
      acc -= L;
    }
  }
    return made = { rails, blocks, poles };
  }

  /** Fizik için üçgen ağları: [{ vertices, indices }] (dünya koordinatı). near = [x, z, yarıçap] ile daraltılır. */
  function colliders(near) {
    const o = [];
    for (const c of chunks.values()) { if (near && !c.k.startsWith('F')) { const [i, j] = c.k.split(',').map(Number); if (Math.hypot(X0 + (i + .5) * CH - near[0], Z0 + (j + .5) * CH - near[1]) > near[2] + 360) continue; } else if (near) continue; o.push({ vertices: c.positions, indices: Uint32Array.from(c.indices) }); }
    for (const r of bridges) { const v = [], ix = []; r.pts.forEach((p, i) => { const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]), nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l; v.push(p[0] + nx * r.half, p[1], p[2] + nz * r.half, p[0] - nx * r.half, p[1], p[2] - nz * r.half); if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k, k + 1, k - 1); } }); o.push({ vertices: new Float32Array(v), indices: new Uint32Array(ix) }); }
    return o;
  }
  return { meta, bin, chunks, hit, deck, groundAt, heightAt, barriers, colliders };
}
