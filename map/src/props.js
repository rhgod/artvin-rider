import * as THREE from 'three';
import { PALETTE as P } from './palette.js';

// ---------------------------------------------------------------- mesh helper
const cache = new Map();
/** '#hex' -> linear THREE.Color, optionally scaled in brightness. */
export function tint(hex, k = 1) {
  const key = hex + k;
  let c = cache.get(key);
  if (!c) cache.set(key, (c = new THREE.Color(hex).multiplyScalar(k)));
  return c;
}

/** Collects flat, vertex-coloured triangles (counter-clockwise = front). */
export class Mesher {
  constructor() { this.pos = []; this.col = []; this.m = null; }
  get tris() { return this.pos.length / 9; }
  /** Transform applied to everything added inside fn. */
  at(x, y, z, ry, fn) {
    const old = this.m;
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    this.m = old ? old.clone().multiply(m) : m;
    fn();
    this.m = old;
  }
  v(p, c) {
    let [x, y, z] = p;
    if (this.m) {
      const e = this.m.elements;
      [x, y, z] = [
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14]];
    }
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
  }
  tri(a, b, c, ca, cb = ca, cc = ca) { this.v(a, ca); this.v(b, cb); this.v(c, cc); }
  /** a,b = bottom edge, c,d = top edge; ct = optional top colour. */
  quad(a, b, c, d, cb, ct = cb) { this.tri(a, b, c, cb, cb, ct); this.tri(a, c, d, cb, ct, ct); }
  /** Box centred on x,z with its base at y. skip: string of faces (udlrfb). */
  box(x, y, z, w, h, d, c, { skip = '', top = c, taper = 1 } = {}) {
    const X = w / 2, Z = d / 2, A = X * taper, B = Z * taper, t = y + h;
    const p = [[x - X, y, z - Z], [x + X, y, z - Z], [x + X, y, z + Z], [x - X, y, z + Z],
      [x - A, t, z - B], [x + A, t, z - B], [x + A, t, z + B], [x - A, t, z + B]];
    const f = (k, a, b, e, g, cc) => { if (!skip.includes(k)) this.quad(p[a], p[b], p[e], p[g], cc); };
    f('f', 3, 2, 6, 7, c); f('b', 1, 0, 4, 5, c);
    f('r', 2, 1, 5, 6, c); f('l', 0, 3, 7, 4, c);
    f('u', 7, 6, 5, 4, top); f('d', 0, 1, 2, 3, c);
  }
  /** Tapered n-gon tube between two points. */
  tube(a, b, ra, rb, n, c, { capA = false, capB = false, cTop = c } = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const dir = B.clone().sub(A).normalize();
    const u = new THREE.Vector3(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0).cross(dir).normalize();
    const w = dir.clone().cross(u);
    const ring = (o, r) => Array.from({ length: n }, (_, i) => {
      const t = (i / n) * Math.PI * 2;
      return o.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(w, Math.sin(t) * r).toArray();
    });
    const R = ring(A, ra), S = ring(B, rb);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (rb < 1e-6) this.tri(R[i], R[j], b, c, c, cTop);
      else if (ra < 1e-6) this.tri(a, S[j], S[i], c, cTop, cTop);
      else this.quad(R[i], R[j], S[j], S[i], c, cTop);
    }
    for (let i = 1; i < n - 1; i++) {
      if (capA) this.tri(R[0], R[i + 1], R[i], c);
      if (capB) this.tri(S[0], S[i], S[i + 1], cTop);
    }
  }
  /** Any indexed three geometry, coloured per vertex by colour(x,y,z). */
  blob(geo, warp, colour) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const q = warp(p.getX(i), p.getY(i), p.getZ(i));
      this.v(q, colour(q[0], q[1], q[2]));
    }
  }
  /** Gable roof, ridge along X: base rectangle at y, overhangs included in w,d. */
  gable(x, y, z, w, d, h, c, under, t = 0.16) {
    const X = w / 2, Z = d / 2;
    for (const s of [1, -1]) {
      const e0 = [x - s * X, y, z + s * Z], e1 = [x + s * X, y, z + s * Z];
      const r0 = [x - s * X, y + h, z], r1 = [x + s * X, y + h, z];
      const up = (p) => [p[0], p[1] + t, p[2]];
      this.quad(up(e0), up(e1), up(r1), up(r0), c);
      this.quad(e1, e0, r0, r1, under);
      this.quad(e0, e1, up(e1), up(e0), under);
      this.quad(e1, r1, up(r1), up(e1), under);
      this.quad(r0, e0, up(e0), up(r0), under);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

let shared;
export const propMaterial = () =>
  (shared ??= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

function group(name, m) {
  const g = new THREE.Group(), mesh = new THREE.Mesh(m.geometry(), propMaterial());
  g.name = mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

/** Repeatable noise from a position, so shared corners stay welded. */
const jitter = (x, y, z, k = 1) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 11.13) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};
const mix = (a, b, t) => a.clone().lerp(b, Math.min(1, Math.max(0, t)));

// ------------------------------------------------------------------ vegetation
/** Oriental spruce (Picea orientalis): narrow spire, 14 m, 38 triangles. */
export function createConiferGeometry() {
  const m = new Mesher();
  const [dark, mid, light] = P.conifer.map((h) => tint(h));
  m.tube([0, -0.6, 0], [0, 2, 0], 0.24, 0.17, 3, tint(P.timber[2]));
  const tiers = [[1.2, 2.25, 5.6], [4.0, 1.85, 4.9], [7.0, 1.35, 4.2], [9.9, 0.85, 4.1]];
  tiers.forEach(([y, r, h], k) => {
    const ring = Array.from({ length: 5 }, (_, i) => {
      const a = ((i + k * 0.5) / 5) * Math.PI * 2, q = r * (1 + jitter(i, k, 1) * 0.3);
      return [Math.sin(a) * q, y + jitter(i, k, 2) * 0.7, Math.cos(a) * q];
    });
    const tip = mix(mid, light, k / 3), top = [0, y + h, 0];
    for (let i = 0; i < 5; i++) m.tri(ring[i], ring[(i + 1) % 5], top, tip, tip, mid);
    for (let i = 1; i < 4; i++) m.tri(ring[0], ring[i + 1], ring[i], dark);
  });
  return m.geometry();
}

/** Chestnut / beech: broad uneven crown, 9 m, 34 triangles. */
export function createBroadleafGeometry() {
  const m = new Mesher();
  const [dark, mid, light] = P.broadleaf.map((h) => tint(h));
  m.tube([0, -0.6, 0], [0.1, 2.9, 0], 0.34, 0.24, 3, tint(P.weathered[2]));
  const shade = (x, y) => (y < 4.2 ? mix(dark, mid, (y - 1.4) / 2.8) : mix(mid, light, (y - 4.2) / 4.2));
  m.blob(new THREE.IcosahedronGeometry(1), (x, y, z) => {
    const k = 1 + jitter(x, y, z) * 0.5;
    return [x * 3.1 * k - 0.5, 5.1 + y * 3.5 * k, z * 2.9 * k];
  }, shade);
  m.blob(new THREE.OctahedronGeometry(1), (x, y, z) =>
    [1.7 + (x * 0.8 + z * 0.6) * 2.3, 4.1 + y * 2.2, 0.8 + (z * 0.8 - x * 0.6) * 2.2], shade);
  return m.geometry();
}

/** Lombardy poplar for stream banks: narrow column, 17 m, 36 triangles. */
export function createPoplarGeometry() {
  const m = new Mesher(), n = 5;
  const [dark, mid, light] = P.poplar.map((h) => tint(h));
  m.tube([0, -0.6, 0], [0, 2.2, 0], 0.26, 0.2, 3, tint(P.weathered[1]));
  const ring = (y, r, o) => Array.from({ length: n }, (_, i) => {
    const a = ((i + o) / n) * Math.PI * 2, q = r * (1 + jitter(i, y, 6) * 0.35);
    return [Math.sin(a) * q, y + jitter(i, y, 7) * 0.9, Math.cos(a) * q];
  });
  const R = [ring(3.6, 1.05, 0), ring(8, 1.4, 0.5), ring(12.6, 0.95, 1)], C = [dark, mid, light];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.tri([0, 1.5, 0], R[0][j], R[0][i], dark);
    for (let k = 0; k < 2; k++) {
      m.tri(R[k][i], R[k][j], R[k + 1][i], C[k], C[k], C[k + 1]);
      m.tri(R[k][j], R[k + 1][j], R[k + 1][i], C[k], C[k + 1], C[k + 1]);
    }
    m.tri(R[2][i], R[2][j], [0, 17, 0], light);
  }
  return m.geometry();
}

/** Hazel / rhododendron clump. 15 triangles. */
export function createBushGeometry() {
  const m = new Mesher(), n = 5;
  const [dark, mid, light] = P.broadleaf.map((h) => tint(h));
  const ring = (y, r, o) => Array.from({ length: n }, (_, i) => {
    const a = ((i + o) / n) * Math.PI * 2, q = r * (1 + jitter(i, y, 3) * 0.4);
    return [Math.sin(a) * q, y + (y > 0 ? jitter(i, y, 4) * 0.3 : 0), Math.cos(a) * q];
  });
  const a = ring(-0.2, 0.85, 0), b = ring(0.75, 1.05, 0.5), top = [0.1, 1.55, 0];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.tri(a[i], a[j], b[i], dark, dark, mid);
    m.tri(a[j], b[j], b[i], dark, mid, mid);
    m.tri(b[i], b[j], top, mid, mid, light);
  }
  return m.geometry();
}

// ---------------------------------------------------------------- road furniture
/** 4 m W-beam rail along X; the beam faces +Z (towards the road). */
export function createGuardrailGeometry() {
  const m = new Mesher(), hi = tint('#b8bdbe'), lo = tint('#8d9394'), post = tint('#7d8283');
  const prof = [[0.45, 0.05], [0.53, 0.13], [0.605, 0.06], [0.68, 0.13], [0.76, 0.05]];
  for (let i = 0; i < 4; i++) {
    const [y0, z0] = prof[i], [y1, z1] = prof[i + 1], c = i % 2 ? hi : lo;
    m.quad([-2, y0, z0], [2, y0, z0], [2, y1, z1], [-2, y1, z1], c);
    m.quad([2, y0, z0], [-2, y0, z0], [-2, y1, z1], [2, y1, z1], post);
  }
  for (const x of [-1, 1]) m.box(x, -0.5, -0.03, 0.1, 1.24, 0.13, post, { skip: 'd' });
  return m.geometry();
}

/** 3 m of village picket fence along X: split, pointed, uneven boards. */
export function createWoodFenceGeometry() {
  const m = new Mesher(), cols = P.weathered.map((h) => tint(h));
  for (const y of [0.35, 0.82]) m.box(0, y, -0.03, 3, 0.07, 0.05, cols[2], { skip: 'dlr' });
  for (const x of [-0.75, 0.75]) m.box(x, -0.4, -0.1, 0.11, 1.5, 0.1, cols[1], { skip: 'd' });
  for (let i = 0; i < 13; i++) {
    const x = -1.385 + i * 0.231, lean = jitter(i, 1, 8) * 0.07, h = 1.08 + jitter(i, 2, 8) * 0.22, w = 0.055;
    const c = cols[i % 3 === 2 ? 1 : 0], z = 0.02;
    const a = [x - w, -0.15, z], b = [x + w, -0.15, z], d = [x + w + lean, h, z], e = [x - w + lean, h, z], t = [x + lean, h + 0.11, z];
    m.quad(a, b, d, e, cols[1], c); m.tri(e, d, t, c);
    m.quad(b, a, e, d, cols[1], c); m.tri(d, e, t, c);
  }
  return m.geometry();
}

/** 2 m New Jersey concrete block along X. */
export function createBarrierGeometry() {
  const m = new Mesher(), c = tint(P.barrier), d = tint(P.barrier, 0.8);
  const prof = [[0.3, -0.15], [0.3, 0.08], [0.17, 0.33], [0.09, 0.85]];
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const [z0, y0] = prof[i], [z1, y1] = prof[i + 1];
      m.quad([-s * 0.99, y0, s * z0], [s * 0.99, y0, s * z0], [s * 0.99, y1, s * z1], [-s * 0.99, y1, s * z1], i ? c : d);
      m.quad([s * 0.99, y0, s * z0], [s * 0.99, y0, -s * z0], [s * 0.99, y1, -s * z1], [s * 0.99, y1, s * z1], d);
    }
  }
  m.quad([-0.99, 0.85, 0.09], [0.99, 0.85, 0.09], [0.99, 0.85, -0.09], [-0.99, 0.85, -0.09], c);
  return m.geometry();
}

/** 8 m galvanised street lamp; the arm reaches out over +Z. */
export function createPoleGeometry() {
  const m = new Mesher(), c = tint('#8f9695');
  m.box(0, -0.4, 0, 0.42, 0.55, 0.42, tint(P.barrier, 0.85), { skip: 'd' });
  m.tube([0, 0.1, 0], [0, 7.6, 0], 0.1, 0.06, 5, c);
  m.tube([0, 7.55, 0], [0, 8.1, 1.7], 0.055, 0.045, 4, c);
  m.box(0, 8.03, 1.95, 0.28, 0.13, 0.75, tint('#6f7676'), { skip: 'd' });
  m.quad([-0.14, 8.03, 1.575], [0.14, 8.03, 1.575], [0.14, 8.03, 2.325], [-0.14, 8.03, 2.325], tint('#fff3cf'));
  return m.geometry();
}

export function createRockGeometry() {
  const m = new Mesher(), [a, b, c] = P.surfaces.rock.map((h) => tint(h));
  m.blob(new THREE.IcosahedronGeometry(1), (x, y, z) => {
    const k = 1 + jitter(x, y, z, 5) * 0.5;
    return [x * 0.95 * k, 0.35 + y * 0.72 * k, z * 0.75 * k];
  }, (x, y) => (y > 0.7 ? b : y > 0.15 ? a : c));
  return m.geometry();
}

/** Langstroth hive. Pale on purpose so an instance colour can tint it. */
export function createBeehiveGeometry() {
  const m = new Mesher(), body = tint('#e6e2d3'), leg = tint(P.timber[0]);
  for (const x of [-0.19, 0.19]) m.box(x, -0.15, 0, 0.06, 0.37, 0.44, leg, { skip: 'ud' });
  m.box(0, 0.22, 0.03, 0.46, 0.05, 0.6, leg);
  m.box(0, 0.27, 0, 0.42, 0.26, 0.5, body, { skip: 'ud' });
  m.box(0, 0.53, 0, 0.4, 0.22, 0.48, tint('#d6d1bf'), { skip: 'ud' });
  m.box(0, 0.75, 0, 0.48, 0.08, 0.56, tint('#b4babb'));
  m.quad([-0.13, 0.275, 0.256], [0.13, 0.275, 0.256], [0.13, 0.31, 0.256], [-0.13, 0.31, 0.256], tint('#2b2119'));
  return m.geometry();
}

/** Hand-built meadow haystack around a pole: slumped layers, 73 triangles. */
export function createHayGeometry() {
  const m = new Mesher(), n = 7, cols = ['#94854a', '#a99755', '#b9a763', '#c6b672'].map((h) => tint(h));
  const ring = (y, r, k) => Array.from({ length: n }, (_, i) => {
    const a = ((i + k * 0.5) / n) * Math.PI * 2, q = r * (1 + jitter(i, k, 9) * 0.2);
    return [Math.sin(a) * q, y + jitter(i, k, 10) * 0.18, Math.cos(a) * q];
  });
  const R = [ring(-0.2, 1.05, 0), ring(0.55, 1.3, 1), ring(1.25, 1.12, 2), ring(1.95, 0.72, 3), ring(2.5, 0.3, 4)];
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = R[k], b = R[k + 1], f = cols[(k + (i % 2)) % 4], o = k % 2;
    // odd rings are turned half a step, so the diagonal alternates
    m.tri(a[i], a[j], b[i], f); m.tri(a[j], b[j], b[i], cols[Math.min(3, k + 1 - o)]);
  }
  for (let i = 0; i < n; i++) m.tri(R[4][i], R[4][(i + 1) % n], [0, 2.8, 0], cols[3]);
  m.tube([0, 2.6, 0], [0.05, 3.4, 0], 0.045, 0.03, 3, tint(P.weathered[1]));
  return m.geometry();
}

// -------------------------------------------------------------- wooden buildings
const GLASS = '#33434a', TRIM = '#d8cdb4';
/** Window with a frame on a +Z wall. */
function pane(m, x, y, z, w, h, frame = TRIM, glass = GLASS) {
  const q = (e, zz, c) => m.quad([x - w / 2 - e, y - e, zz], [x + w / 2 + e, y - e, zz], [x + w / 2 + e, y + h + e, zz], [x - w / 2 - e, y + h + e, zz], c);
  q(0.09, z + 0.02, tint(frame)); q(0, z + 0.035, tint(glass));
  m.box(x, y, z + 0.05, 0.05, h, 0.03, tint(frame), { skip: 'udb' });
}
/** Horizontal board wall on +Z, alternating shades. */
function boards(m, x0, x1, y0, y1, z, step, cols) {
  const n = Math.max(1, Math.round((y1 - y0) / step)), h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) m.quad([x0, y0 + i * h, z], [x1, y0 + i * h, z], [x1, y0 + (i + 1) * h, z], [x0, y0 + (i + 1) * h, z], cols[i % cols.length]);
}
const SIDES = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

/** Kafkasör wooden house, about 8 x 7 m, gable to the front. */
export function createChalet() {
  const m = new Mesher(), [t0, t1, t2] = P.logs.map((h) => tint(h));
  const W = 6.6, D = 7.2, F = 1.0, H = 2.7, stone = tint(P.surfaces.rock[0]);
  m.box(0, -1.2, 0, W, F + 1.2, D, stone, { skip: 'ud' });
  SIDES.forEach((r, i) => m.at(0, 0, 0, r, () => {
    const w = i % 2 ? D : W, d = i % 2 ? W : D;
    boards(m, -w / 2, w / 2, F, F + H, d / 2, 0.34, [t0, t1]);
    if (i % 2) for (const x of [-1.8, 1.8]) pane(m, x, F + 0.95, d / 2, 1.1, 1.15);
  }));
  const y = F + H, rh = 3.5;
  for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
    m.tri([-W / 2, y, D / 2], [W / 2, y, D / 2], [0, y + rh * 0.86, D / 2], t1);
    pane(m, 0, y + 0.55, D / 2, 1.0, 1.1);
  });
  m.at(0, 0, 0, Math.PI / 2, () => m.gable(0, y - 0.36, 0.0, D + 3.2, W + 1.5, rh + 0.1, tint(P.roofs[5]), t2));
  // porch
  m.box(0, F - 0.18, D / 2 + 0.75, W, 0.18, 1.5, t1);
  for (const x of [-W / 2 + 0.1, 0.95, W / 2 - 0.1]) {
    m.box(x, -1, D / 2 + 1.4, 0.15, F + 1, 0.15, t2, { skip: 'ud' });
    m.box(x, F, D / 2 + 1.4, 0.15, H, 0.15, t2, { skip: 'ud' });
  }
  for (const h of [0.45, 0.9]) m.box((0.95 + W / 2) / 2, F + h, D / 2 + 1.4, W / 2 - 0.95, 0.08, 0.07, t0);
  m.box(0, F, D / 2 + 0.02, 0.95, 2.05, 0.08, t2, { skip: 'db' });
  pane(m, 2.1, F + 0.95, D / 2, 1.2, 1.15);
  pane(m, -2.1, F + 0.95, D / 2, 1.2, 1.15);
  for (let i = 0; i < 4; i++) m.box(-0.0, -0.05 + i * 0.22, D / 2 + 2.4 - i * 0.28, 1.4, 0.2, 0.3, t0);
  m.box(1.5, y + 1, -1.6, 0.6, 3.1, 0.6, stone, { skip: 'd' });
  return group('chalet', m);
}

/**
 * Serender after a photographed one in Arhavi: grey plank box on four posts with
 * broad mouse-proof discs, railed porch on +Z and a corrugated gable roof.
 */
export function createSerender() {
  const m = new Mesher(), [w0, w1, w2] = P.weathered.map((h) => tint(h));
  const W = 4.4, L = 2.5, H = 2.1, Z0 = -2.0, Z1 = 1.0, ZP = 2.1, mid = (Z0 + ZP) / 2;
  const stone = tint(P.surfaces.rock[1]);
  for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) for (const z of [Z0 + 0.3, ZP - 0.4]) {
    m.box(x, -0.6, z, 0.5, 0.75, 0.5, stone, { skip: 'd' });
    m.tube([x, 0.15, z], [x, L - 0.42, z], 0.16, 0.12, 5, w1);
    m.tube([x, L - 0.45, z], [x, L - 0.28, z], 0.5, 0.5, 8, tint(P.barrier, 0.85), { capA: true, capB: true });
  }
  m.box(0, L - 0.28, mid, W, 0.28, ZP - Z0, w2);
  const zc = (Z0 + Z1) / 2, D = Z1 - Z0;
  SIDES.forEach((r, i) => m.at(0, 0, zc, r, () => {
    const w = i % 2 ? D : W, d = i % 2 ? W : D;
    boards(m, -w / 2, w / 2, L, L + H, d / 2, 0.42, [w1, w0]);
    for (const s of [-1, 1]) m.box(s * (w / 2 - 0.08), L, d / 2 + 0.03, 0.16, H, 0.06, w2, { skip: 'udb' });
    if (i % 2) m.box(0, L + 0.65, d / 2 + 0.03, 0.75, 1.0, 0.06, w2, { skip: 'db' });
  }));
  m.box(-0.7, L, Z1 + 0.03, 0.85, 1.75, 0.06, w2, { skip: 'db' });
  for (const x of [-W / 2 + 0.07, 0, W / 2 - 0.07]) m.box(x, L, ZP - 0.07, 0.13, H, 0.13, w2, { skip: 'ud' });
  for (const y of [0.05, 0.82]) m.box(0, L + y, ZP - 0.06, W, 0.09, 0.08, w1);
  for (let i = 0; i < 14; i++) m.quad([-2.05 + i * 0.3, L + 0.1, ZP - 0.05], [-1.88 + i * 0.3, L + 0.1, ZP - 0.05], [-1.88 + i * 0.3, L + 0.85, ZP - 0.05], [-2.05 + i * 0.3, L + 0.85, ZP - 0.05], w0);
  const y = L + H, rh = 1.35, half = (ZP - Z0) / 2;
  for (const s of [1, -1]) {
    const x = s * W / 2, a = [x, y, mid + s * half], b = [x, y, mid - s * half];
    m.tri(a, b, [x, y + rh, mid], w1);
  }
  m.gable(0, y - 0.2, mid, W + 1.5, ZP - Z0 + 1.4, rh + 0.28, tint(P.roofs[4]), w2, 0.09);
  for (const x of [0.75, 1.3]) m.tube([x, -0.2, ZP + 1.0], [x, L, ZP + 0.02], 0.05, 0.05, 4, w1);
  for (let i = 1; i < 7; i++) m.box(1.02, i * 0.385 - 0.15, ZP + 1.0 - i * 0.14, 0.6, 0.06, 0.08, w0);
  return group('serender', m);
}

// ---------------------------------------------------------------------- animals
function cattle(name, s) {
  const m = new Mesher(), c = tint(s.coat), d = tint(s.dark), horn = tint('#d9cfb8');
  const legs = [[0.2, 0.62], [-0.2, 0.62], [0.2, -0.62], [-0.2, -0.62]];
  for (const [x, z] of legs) {
    m.tube([x, 0.1, z], [x * 1.1, 0.78, z], 0.06, 0.12, 5, d, { cTop: c });
    m.tube([x, -0.03, z], [x, 0.1, z], 0.075, 0.06, 5, tint('#2a2420'));
  }
  // body rings along Z: [z, centre y, half width, half height]
  const rings = s.rings, n = 8;
  const R = rings.map(([z, y, w, h]) => Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    return [Math.cos(a) * w, y + Math.sin(a) * h, z];
  }));
  const col = (p) => (p[1] < s.belly ? d : c);
  for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = R[k][i], b = R[k][j], e = R[k + 1][j], f = R[k + 1][i];
    m.tri(a, b, e, col(a), col(b), col(e)); m.tri(a, e, f, col(a), col(e), col(f));
  }
  for (let i = 1; i < n - 1; i++) {
    m.tri(R[0][0], R[0][i + 1], R[0][i], c);
    m.tri(R.at(-1)[0], R.at(-1)[i], R.at(-1)[i + 1], tint(s.muzzle));
  }
  const [hz, hy, hw] = s.head;
  for (const q of [1, -1]) {
    m.tube([q * hw, hy, hz], [q * (hw + 0.19), hy - 0.04, hz - 0.05], 0.075, 0.02, 4, d);
    const h = s.horn;
    m.tube([q * hw * 0.7, hy + 0.08, hz], [q * (hw + h * 0.7), hy + 0.12 + h * 0.25, hz + h * 0.25], 0.045, 0.032, 5, horn);
    m.tube([q * (hw + h * 0.7), hy + 0.12 + h * 0.25, hz + h * 0.25], [q * (hw + h * 0.6), hy + 0.12 + h, hz + h * 0.6], 0.032, 0, 5, horn, { cTop: tint('#3a322a') });
    m.box(q * (hw + 0.0), hy - 0.06, hz + 0.13, 0.03, 0.05, 0.05, tint('#120f0d'));
  }
  const z0 = rings[0][0];
  m.tube([0, s.tail, z0 + 0.03], [0, 0.55, z0 - 0.1], 0.035, 0.02, 4, c);
  m.tube([0, 0.6, z0 - 0.1], [0, 0.32, z0 - 0.1], 0.03, 0.06, 4, d, { capB: true });
  if (s.udder) m.tube([0, 0.62, -0.42], [0, 0.85, -0.42], 0.1, 0.18, 6, tint('#c79a86'), { capA: true });
  return group(name, m);
}

/** Small brown highland cow, faces +Z, 1.25 m at the shoulder. */
export const createCow = () => cattle('cow', {
  coat: '#8a5a37', dark: '#4e3322', muzzle: '#c9b59c', belly: 0.72, tail: 1.2, horn: 0.16, udder: true,
  head: [1.12, 1.34, 0.12],
  rings: [[-0.86, 1.05, 0.15, 0.17], [-0.7, 1.0, 0.27, 0.27], [-0.1, 0.95, 0.33, 0.31], [0.5, 0.98, 0.28, 0.31],
    [0.82, 1.08, 0.17, 0.24], [1.05, 1.27, 0.13, 0.17], [1.24, 1.24, 0.12, 0.14], [1.5, 1.04, 0.08, 0.085]],
});

/** Kafkasör fighting bull: heavy neck, dark coat, head lowered. */
export const createBull = () => cattle('bull', {
  coat: '#33251d', dark: '#1c1613', muzzle: '#8d7c6b', belly: 0.75, tail: 1.3, horn: 0.27,
  head: [1.3, 1.2, 0.16],
  rings: [[-0.95, 1.1, 0.17, 0.19], [-0.78, 1.05, 0.3, 0.31], [-0.15, 1.02, 0.35, 0.33], [0.4, 1.1, 0.38, 0.41],
    [0.78, 1.2, 0.31, 0.4], [1.08, 1.17, 0.23, 0.28], [1.34, 1.08, 0.17, 0.19], [1.64, 0.84, 0.11, 0.11]],
});

// ---------------------------------------------------------------------- vehicle
/** Dolmuş: long high-roof van, 6 m, faces +Z. */
export function createMinibus() {
  const m = new Mesher(), W = 1.0, body = tint('#eceae4'), low = tint('#d9d7d0');
  const glass = tint('#27333a'), trim = tint('#2c2e30'), stripe = tint('#2d5f93');
  // side profile (z, y), front at +Z, counter-clockwise seen from +X... upper hull narrows a little
  const side = [[-2.95, 0.42], [2.95, 0.42], [3.0, 0.95], [2.72, 1.22], [1.95, 2.2], [1.5, 2.55], [-2.8, 2.55], [-2.95, 2.3]];
  const hw = (y) => W - Math.max(0, y - 1.2) * 0.09;
  const V = (i, s) => [s * hw(side[i][1]), side[i][1], side[i][0]];
  for (let i = 0; i < side.length; i++) {
    const j = (i + 1) % side.length;
    m.quad(V(i, 1), V(j, 1), V(j, -1), V(i, -1), i === 0 ? trim : body);
  }
  const tris = THREE.ShapeUtils.triangulateShape(side.map(([z, y]) => new THREE.Vector2(z, y)), []);
  for (const [a, b, c] of tris) {
    m.tri(V(a, 1), V(c, 1), V(b, 1), body);
    m.tri(V(a, -1), V(b, -1), V(c, -1), body);
  }
  const panel = (z0, z1, y0, y1, c, e = 0.012, cut = 0) => {
    for (const s of [1, -1]) {
      const p = (z, y) => [s * (hw(y) + e), y, z];
      const q = [p(z0, y0), p(z1, y0), p(z1 - cut, y1), p(z0, y1)];
      if (s > 0) m.quad(q[1], q[0], q[3], q[2], c); else m.quad(q[0], q[1], q[2], q[3], c);
    }
  };
  panel(-2.94, 2.94, 0.43, 0.6, low);
  panel(-2.9, 2.68, 0.92, 1.1, stripe);
  for (const [a, b] of [[-2.75, -1.75], [-1.67, -0.67], [-0.59, 0.41]]) panel(a, b, 1.35, 2.12, glass);
  panel(0.55, 1.1, 1.35, 2.12, glass);
  panel(1.22, 2.42, 1.35, 2.05, glass, 0.012, 0.55);
  for (const z of [0.48, 1.16]) panel(z, z + 0.03, 0.62, 2.2, trim, 0.014);
  // windscreen lies on the sloping face between profile points 3 and 4
  const ws = (t, x) => { const z = 2.72 - 0.77 * t, y = 1.22 + 0.98 * t; return [x * (hw(y) - 0.09), y + 0.012, z + 0.015]; };
  m.quad(ws(0.08, -1), ws(0.08, 1), ws(0.95, 1), ws(0.95, -1), glass);
  m.box(0, 2.3, 1.75, 1.15, 0.26, 0.12, tint('#d8b23a'), { skip: 'd' });
  m.box(0, 0.35, 2.98, 1.96, 0.3, 0.16, trim);
  m.box(0, 0.35, -2.95, 1.94, 0.26, 0.14, trim);
  m.box(0, 0.72, 2.97, 1.0, 0.2, 0.05, trim);
  m.quad([0.8, 1.35, -2.965], [-0.8, 1.35, -2.965], [-0.76, 2.1, -2.965], [0.76, 2.1, -2.965], glass);
  for (const s of [1, -1]) {
    m.box(s * 0.76, 0.74, 2.96, 0.34, 0.24, 0.07, tint('#f6f1da'));
    m.box(s * 0.88, 0.85, -2.96, 0.14, 0.5, 0.05, tint('#a8281f'));
    m.box(s * 1.12, 1.35, 2.18, 0.16, 0.34, 0.1, trim);
    for (const z of [1.98, -1.85]) {
      m.tube([s * 0.78, 0.36, z], [s * 1.02, 0.36, z], 0.36, 0.36, 10, tint('#1b1c1d'), { capA: true, capB: true });
      m.tube([s * 1.02, 0.36, z], [s * 1.035, 0.36, z], 0.2, 0.17, 8, tint('#a7abac'), { capB: true });
    }
  }
  return group('minibus', m);
}

/** Uzaktaki ağaç: 14 birim boy, 2,2 yarıçap, 8 üçgen. Rengi örnekten (instanceColor) gelir. */
export function createFarTreeGeometry() {
  const m = new Mesher(), hi = new THREE.Color(1.12, 1.12, 1.12), lo = new THREE.Color(0.72, 0.72, 0.72), n = 4;
  const ring = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.sin(a) * 2.2, 4.2, Math.cos(a) * 2.2]; });
  for (let i = 0; i < n; i++) { m.tri(ring[i], ring[(i + 1) % n], [0, 14, 0], lo, lo, hi); m.tri(ring[(i + 1) % n], ring[i], [0, 0.2, 0], lo); }
  return m.geometry();
}

/** Dış viraj levhası: beyaz zemin, kırmızı ok; dir = 1 ise ok +X yönünü gösterir. */
export function createChevronGeometry(dir = 1) {
  const m = new Mesher(), white = tint('#f1f0ea'), red = tint('#c0211d'), y = 1.25, h = 0.36;
  m.box(0, -0.4, 0, 0.07, 1.3, 0.07, tint('#9aa0a3'), { skip: 'd' });
  m.box(0, y - 0.42, 0, 0.84, 0.84, 0.05, white);
  for (const s of [1, -1]) {
    const z = s * 0.032, w = 0.2;
    for (const k of [1, -1]) {
      const q = [[-0.22 * dir, y + k * h, z], [(-0.22 + w) * dir, y + k * h, z], [(0.08 + w) * dir, y, z], [0.08 * dir, y, z]];
      if (s * k * dir > 0) q.reverse(); m.quad(...q, red);
    }
  }
  return m.geometry();
}

/** Park etmiş damperli kamyon, ~7,4 m, ön yüzü +Z. */
export function createTruck(colour = '#b5402f') {
  const m = new Mesher(), cab = tint(colour), dark = tint('#26292b'), bed = tint('#8a8f8c'), glass = tint('#27333a');
  m.box(0, 0.62, -0.2, 0.95, 0.25, 7, dark);
  m.box(0, 0.75, 2.55, 2.35, 1.0, 1.9, cab); m.box(0, 1.75, 2.45, 2.3, 1.0, 1.65, cab, { taper: 0.92 });
  m.box(0, 1.85, 3.2, 1.95, 0.68, 0.1, glass); for (const s of [1, -1]) m.box(s * 1.1, 1.85, 2.6, 0.08, 0.62, 0.8, glass);
  m.box(0, 0.5, 3.5, 2.35, 0.4, 0.15, dark); for (const s of [1, -1]) m.box(s * 0.85, 0.95, 3.5, 0.32, 0.22, 0.05, tint('#f6f1da'));
  m.box(0, 0.95, -1.35, 2.45, 0.12, 4.9, bed);
  for (const s of [1, -1]) { m.box(s * 1.2, 1.05, -1.35, 0.08, 1.05, 4.9, bed); for (let i = 0; i < 5; i++) m.box(s * 1.26, 1.0, -3.5 + i * 1.08, 0.07, 1.1, 0.1, tint('#6f7472')); }
  m.box(0, 1.05, 1.08, 2.45, 1.3, 0.1, bed); m.box(0, 1.05, -3.78, 2.45, 1.0, 0.08, bed); m.box(0, 1.05, -1.35, 2.3, 0.75, 4.6, tint('#a09482'), { taper: 0.6, skip: 'd' });
  for (const s of [1, -1]) for (const z of [2.45, -1.5, -2.65]) m.tube([s * 0.78, 0.5, z], [s * 1.18, 0.5, z], 0.5, 0.5, 10, tint('#1b1c1d'), { capA: true, capB: true });
  m.box(0, 0.62, 3.59, 0.62, 0.14, 0.02, tint('#f1f0ea')); m.box(0, 0.62, -3.84, 0.62, 0.14, 0.02, tint('#f1f0ea'));
  return group('kamyon', m);
}

/** İstiflenmiş odun, 2,4 m, yerel X boyunca. */
export function createWoodpileGeometry() {
  const m = new Mesher(), cols = ['#8a6a48', '#a07d55', '#75583c'].map((h) => tint(h)), end = tint('#c9a877');
  for (let r = 0; r < 4; r++) for (let i = 0; i < 7 - (r === 3 ? 2 : 0); i++) m.box(-1.02 + i * 0.34 + (r === 3 ? 0.34 : 0), -0.15 + r * 0.32, 0, 0.31, 0.3, 0.8, cols[(i + r) % 3], { skip: 'd' });
  for (let i = 0; i < 7; i++) m.box(-1.02 + i * 0.34, 0.25, 0, 0.2, 0.2, 0.83, end, { skip: 'udlr' });
  return m.geometry();
}

/** Park etmiş köşeli sedan, 4,1 x 1,7 m, önü +Z. Gövde beyazdır; rengi örnekten gelir. */
export function createCarGeometry() {
  const m = new Mesher(), body = new THREE.Color(1, 1, 1), dark = new THREE.Color(0.05, 0.05, 0.055), glass = new THREE.Color(0.07, 0.1, 0.12), trim = new THREE.Color(0.35, 0.35, 0.35);
  m.box(0, 0.3, 0, 1.68, 0.5, 4.08, body); m.box(0, 0.8, -0.2, 1.5, 0.56, 2.2, glass, { taper: 0.8, top: body, skip: 'd' });
  for (const s of [1, -1]) { m.box(s * 0.68, 0.8, -0.2, 0.1, 0.5, 0.1, body, { skip: 'd' }); for (const z of [1.25, -1.25]) m.tube([s * 0.6, 0.3, z], [s * 0.87, 0.3, z], 0.3, 0.3, 8, dark, { capA: true, capB: true }); }
  for (const s of [1, -1]) { m.box(0, 0.3, s * 2.05, 1.6, 0.16, 0.08, trim); for (const x of [0.62, -0.62]) m.box(x, 0.58, s * 2.045, 0.3, 0.14, 0.03, s > 0 ? new THREE.Color(1, 0.97, 0.85) : new THREE.Color(0.5, 0.05, 0.04)); }
  return m.geometry();
}
