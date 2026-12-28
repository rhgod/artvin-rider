// Test pisti: tek bir dağ yamacı, iki keskin viraj ve tepede yayla.
// Yalnızca geometri üretir (Three.js sahnesi ve Rapier bilmez).
import { CatmullRomCurve3, Vector3 } from 'three';

const PLAN = [
  [-222, 0], [-190, 0], [-150, 2], [-110, 12], [-70, 4], [-30, 20], [10, 12],
  [50, 28], [90, 20], [128, 29],
  [158, 30], [168.6, 34.4], [173, 45], [168.6, 55.6], [158, 60], // 1. keskin viraj
  [125, 60], [85, 73], [45, 61], [5, 77], [-35, 69], [-75, 87], [-115, 81],
  [-150, 88], [-160.6, 92.4], [-165, 103], [-160.6, 113.6], [-150, 118], // 2. keskin viraj
  [-110, 117], [-70, 132], [-30, 120], [10, 136], [50, 128], [90, 144], [130, 148], [170, 162], [205, 166],
];
const STEP = 2;
const SLOPE = 0.8;
const BASE_Y = 80;
const SHOULDER = 2.6;
const BLEND = 6;
export const WATER_Y = 1.5;
export const BOUNDS = { minX: -290, maxX: 270, minZ: -190, maxZ: 230 };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function noise(x, z) {
  return Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.052) * 3.2
    + Math.sin(x * 0.11 + z * 0.09) * 1.5
    + Math.sin(x * 0.31 - z * 0.27) * 0.5;
}

function plainSlope(z) {
  if (z < -125) return (-125 - z) * 0.95; // vadinin karşı yamacı
  const y = BASE_Y + SLOPE * z;
  const top = BASE_Y + SLOPE * 148;
  if (y > top - 12) return top - 12 + 12 * (1 - Math.exp(-(y - top + 12) / 12)); // yayla düzlüğü
  return Math.max(0, y);
}
const baseHeight = (x, z) => {
  const y = plainSlope(z);
  return y + noise(x, z) * clamp(y / 15, 0, 1) * (z > 146 ? 0.35 : 1);
};

function buildRoad() {
  const curve = new CatmullRomCurve3(PLAN.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal');
  curve.arcLengthDivisions = 4000;
  const length = curve.getLength();
  const n = Math.round(length / STEP);
  const pts = curve.getSpacedPoints(n);
  // Yol kotu: yamacın yumuşatılmış hali. Böylece bazı yerler dolgu, bazı yerler yarma olur.
  const raw = pts.map((p) => plainSlope(p.z));
  const sigma = 60 / STEP;
  const ys = raw.map((_, i) => {
    let s = 0, w = 0;
    for (let k = -90; k <= 90; k++) {
      const g = Math.exp(-(k * k) / (2 * sigma * sigma));
      s += raw[clamp(i + k, 0, n)] * g; w += g;
    }
    return s / w;
  });
  const flat = ys[20]; // başlangıç meydanı düz olsun
  return pts.map((p, i) => {
    const s = i * STEP;
    const y = s < 70 ? flat : flat + (ys[i] - flat) * smooth((s - 70) / 60);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    const t = s / (n * STEP);
    let half = 3.7;
    if (Math.abs(p.x - 173) < 26 || Math.abs(p.x + 165) < 26) half = 4.7; // keskin virajlar
    if (s < 64) half = 17; else if (s < 86) half = 17 + (3.7 - 17) * smooth((s - 64) / 22);
    if (s > n * STEP - 34) half = 3.7 + 9 * smooth((s - n * STEP + 34) / 20);
    const surface = t > 0.4 && t < 0.52 ? 'wet' : t > 0.7 && t < 0.93 ? 'gravel' : 'asphalt';
    // left: yolun sol yanı (yukarı x ileri)
    return { x: p.x, y, z: p.z, dx: dx / l, dz: dz / l, lx: dz / l, lz: -dx / l, s, half, surface };
  });
}

export function createTrack() {
  const road = buildRoad();
  const length = road.at(-1).s;

  /** (x,z) noktasına en yakın yol noktası. hint verilirse yalnızca çevresine bakar. */
  function nearest(x, z, hint = -1, range = 40) {
    let best = Infinity, bi = 0;
    const from = hint < 0 ? 0 : Math.max(0, hint - range);
    const to = hint < 0 ? road.length - 1 : Math.min(road.length - 1, hint + range);
    for (let i = from; i <= to; i++) {
      const p = road[i], d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    const p = road[bi];
    const along = (x - p.x) * p.dx + (z - p.z) * p.dz;
    const j = clamp(bi + Math.sign(along), 0, road.length - 1);
    const f = j === bi ? 0 : clamp(Math.abs(along) / STEP, 0, 1);
    const q = road[j];
    return {
      index: bi,
      dist: Math.hypot(x - (p.x + (q.x - p.x) * f), z - (p.z + (q.z - p.z) * f)),
      lateral: (x - p.x) * p.lx + (z - p.z) * p.lz,
      y: p.y + (q.y - p.y) * f,
      half: p.half + (q.half - p.half) * f,
      s: p.s + along,
      surface: p.surface,
    };
  }

  function terrainHeight(x, z, n = nearest(x, z)) {
    const base = baseHeight(x, z);
    const t = (n.dist - n.half - SHOULDER) / BLEND;
    return t >= 1 ? base : (n.y - 0.14) + (base - n.y + 0.14) * smooth(t);
  }

  function buildTerrain(cell = 2) {
    const nx = Math.round((BOUNDS.maxX - BOUNDS.minX) / cell), nz = Math.round((BOUNDS.maxZ - BOUNDS.minZ) / cell);
    const vertices = new Float32Array((nx + 1) * (nz + 1) * 3);
    const roadDist = new Float32Array((nx + 1) * (nz + 1));
    const indices = new Uint32Array(nx * nz * 6);
    let v = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = BOUNDS.minX + i * cell, z = BOUNDS.minZ + j * cell, n = nearest(x, z);
      roadDist[v] = n.dist - n.half;
      vertices.set([x, terrainHeight(x, z, n), z], v++ * 3);
    }
    let k = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      indices.set((i + j) % 2 ? [a, c, b, b, c, d] : [a, c, d, a, d, b], k); k += 6;
    }
    return { vertices, indices, roadDist };
  }

  /** Yol boyunca şerit. from/to: merkezden yana doğru uzaklık (yarı genişliğe oran). */
  function buildRibbon(from = 1, to = -1, lift = 0) {
    const vertices = new Float32Array(road.length * 6), indices = new Uint32Array((road.length - 1) * 6);
    road.forEach((p, i) => {
      vertices.set([
        p.x + p.lx * p.half * from, p.y + lift, p.z + p.lz * p.half * from,
        p.x + p.lx * p.half * to, p.y + lift, p.z + p.lz * p.half * to,
      ], i * 6);
      if (i < road.length - 1) {
        const a = i * 2;
        indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
      }
    });
    return { vertices, indices };
  }

  /** Bariyerler: yalnızca birkaç tehlikeli yerde, vadi tarafında. */
  function buildRails() {
    const rails = [];
    const add = (s0, s1, side) => {
      for (let s = s0; s < s1; s += 4) {
        const a = road[Math.round(s / STEP)], b = road[Math.min(road.length - 1, Math.round((s + 4) / STEP))];
        const o = (p) => [p.x + p.lx * side * (p.half + 0.7), p.y, p.z + p.lz * side * (p.half + 0.7)];
        const A = o(a), B = o(b);
        rails.push({
          x: (A[0] + B[0]) / 2, y: (A[1] + B[1]) / 2 + 0.42, z: (A[2] + B[2]) / 2,
          yaw: Math.atan2(B[0] - A[0], B[2] - A[2]),
          pitch: -Math.atan2(B[1] - A[1], Math.hypot(B[0] - A[0], B[2] - A[2])),
          length: Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]),
        });
      }
    };
    const near = (x, z) => nearest(x, z).s;
    add(near(-110, 12) - 12, near(-110, 12) + 16, 1);
    add(near(173, 45) - 16, near(173, 45) + 12, 1);
    add(near(-165, 103) - 14, near(-165, 103) + 14, -1);
    return rails;
  }

  const pose = (i) => {
    const p = road[clamp(i, 0, road.length - 1)];
    return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(p.dx, p.dz) };
  };

  return {
    road, length, step: STEP, nearest, terrainHeight, buildTerrain, buildRibbon, buildRails, pose,
    startIndex: 9,
    timerStart: 74,
    finish: length - 22,
    ramp: { x: -196, z: -9.5, yaw: Math.PI / 2, length: 7, width: 4, height: 1.1 },
    cones: Array.from({ length: 6 }, (_, i) => ({ x: -206 + i * 7.5, z: 9.5 })),
  };
}
