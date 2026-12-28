import * as THREE from 'three';
import { PALETTE as P } from './palette.js';
import { Mesher, tint } from './props.js';

const STOREY = 3.1;
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Removes doubled / collinear points and returns a positive-area ring. */
function clean(p) {
  let q = p.filter((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.05; });
  q = q.filter((b, i) => {
    const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length];
    const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
    return Math.abs(u[0] * v[1] - u[1] * v[0]) > 0.02 * Math.hypot(...u) * Math.hypot(...v);
  });
  return area(q) < 0 ? q.reverse() : q;
}
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** Minimum-area bounding rectangle: centre, half sizes, long axis angle. */
function minRect(p) {
  let best = null;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of p) {
      const u = x * ux + z * uz, v = -x * uz + z * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const A = (u1 - u0) * (v1 - v0);
    if (!best || A < best.A - 1e-6) best = { A, ux, uz, u0, u1, v0, v1 };
  });
  let { A, ux, uz, u0, u1, v0, v1 } = best;
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const c = [cu * ux - cv * uz, cu * uz + cv * ux];
  let hu = (u1 - u0) / 2, hv = (v1 - v0) / 2;
  if (hv > hu) { [hu, hv] = [hv, hu]; [ux, uz] = [-uz, ux]; }
  return { A, c, hu, hv, ux, uz };
}

/** Maps rectangle coordinates (u along the ridge, v across) to world space. */
const frame = (r) => (u, y, v) => [r.c[0] + u * r.ux - v * r.uz, y, r.c[1] + u * r.uz + v * r.ux];

/** Sheet colour for roof strip i: mostly the base, sometimes rusted. */
function sheet(kind, rnd, i) {
  const k = 0.94 + rnd(i * 5 + 40) * 0.12;
  if (kind <= 2 && rnd(i * 3 + 70) < 0.3) return tint(P.rust[i % 2], Math.round(k * 20) / 20);
  return tint(kind === 'shingle' ? P.shingle[i % 2] : P.roofs[kind], Math.round(k * 20) / 20);
}

function hipRoof(m, r, y, over, pitch, kind, rnd) {
  const U = r.hu + over, V = r.hv + over, h = V * pitch, k = U - V, t = 0.18, w = frame(r);
  const e = [w(-U, y, V), w(U, y, V), w(U, y, -V), w(-U, y, -V)], f = e.map((p) => [p[0], y + t, p[2]]);
  const a = w(-k, y + t + h, 0), b = w(k, y + t + h, 0), edge = tint(P.barrier, 0.7);
  const c = (i) => sheet(kind, rnd, i);
  m.quad(f[0], f[1], b, a, c(1)); m.quad(f[2], f[3], a, b, c(2));
  m.tri(f[1], f[2], b, c(3)); m.tri(f[3], f[0], a, c(4));
  for (let i = 0; i < 4; i++) m.quad(e[i], e[(i + 1) % 4], f[(i + 1) % 4], f[i], edge);
  m.quad(e[3], e[2], e[1], e[0], edge);
  return (u, v) => y + t + Math.min(V - Math.abs(v), U - Math.abs(u)) * pitch;
}

/** Sheet-metal gable in strips; the ridge runs along u. walls = gable end colour. */
function gableRoof(m, r, y, over, pitch, kind, rnd, ends) {
  const U = r.hu + over, V = r.hv + over, t = 0.14, w = frame(r), n = Math.max(2, Math.round(U / 1.9));
  const top = y + V * pitch, eave = y - 0.02, edge = tint(P.timber[0], 0.9);
  for (const s of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const u0 = s * (-U + (2 * U * i) / n), u1 = s * (-U + (2 * U * (i + 1)) / n);
      m.quad(w(u0, eave + t, s * V), w(u1, eave + t, s * V), w(u1, top + t, 0), w(u0, top + t, 0), sheet(kind, rnd, i + (s > 0 ? 0 : 50)));
    }
    m.quad(w(s * U, eave, s * V), w(-s * U, eave, s * V), w(-s * U, top, 0), w(s * U, top, 0), edge);
    m.quad(w(-s * U, eave, s * V), w(s * U, eave, s * V), w(s * U, eave + t, s * V), w(-s * U, eave + t, s * V), edge);
    for (const q of [1, -1]) {
      const a = w(s * U, eave, q * V), b = w(s * U, top, 0), A = w(s * U, eave + t, q * V), B = w(s * U, top + t, 0);
      if (s * q > 0) m.quad(a, b, B, A, edge); else m.quad(b, a, A, B, edge);
    }
    const x = s * (r.hu - 0.02);
    m.tri(w(x, y, s * r.hv), w(x, y, -s * r.hv), w(x, y + r.hv * pitch + over * pitch, 0), ends);
  }
  return (u, v) => eave + t + (V - Math.abs(v)) * pitch;
}

function flatRoof(m, p, y, col, wall) {
  const pts = p.map(([x, z]) => new THREE.Vector2(x, z));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, []))
    m.tri([p[a][0], y, p[a][1]], [p[c][0], y, p[c][1]], [p[b][0], y, p[b][1]], col);
  const T = 0.25, H = 0.8, n = p.length;
  // mitred inner ring
  const inner = p.map((b, i) => {
    const a = p[(i + n - 1) % n], c = p[(i + 1) % n];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const n1 = [-(b[1] - a[1]) / l1, (b[0] - a[0]) / l1], n2 = [-(c[1] - b[1]) / l2, (c[0] - b[0]) / l2];
    const k = T / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k];
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = p[i], b = p[j], c = inner[i], d = inner[j], t = y + H;
    m.quad([b[0], y, b[1]], [a[0], y, a[1]], [a[0], t, a[1]], [b[0], t, b[1]], wall);
    m.quad([c[0], y, c[1]], [d[0], y, d[1]], [d[0], t, d[1]], [c[0], t, c[1]], wall);
    m.quad([b[0], t, b[1]], [a[0], t, a[1]], [c[0], t, c[1]], [d[0], t, d[1]], tint(P.barrier));
  }
}

/** Solar water heater: tilted collector with a white tank along its top. */
function solar(m, w, u, v, y) {
  const s = Math.sign(v) || 1, p = (a, h, b) => w(u + a * s, y + h, v + b * s), white = tint('#e4e6e4');
  m.quad(p(-1, 0.1, 0.8), p(1, 0.1, 0.8), p(1, 1.15, -0.4), p(-1, 1.15, -0.4), tint(P.glass[0]));
  m.quad(p(1, 0.1, 0.8), p(-1, 0.1, 0.8), p(-1, 1.15, -0.4), p(1, 1.15, -0.4), tint(P.barrier, 0.6));
  const q = [[-1.05, 1.05, -0.3], [-1.05, 1.05, -0.85], [-1.05, 1.55, -0.85], [-1.05, 1.55, -0.3]];
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4];
    m.quad(p(1.05, a[1], a[2]), p(-1.05, a[1], a[2]), p(-1.05, b[1], b[2]), p(1.05, b[1], b[2]), white);
  }
  m.quad(p(-1.05, 1.05, -0.85), p(-1.05, 1.05, -0.3), p(-1.05, 1.55, -0.3), p(-1.05, 1.55, -0.85), white);
  m.quad(p(1.05, 1.05, -0.3), p(1.05, 1.05, -0.85), p(1.05, 1.55, -0.85), p(1.05, 1.55, -0.3), white);
}

function chimney(m, r, u, v, yRoof, top, col) {
  const p = frame(r)(u, 0, v);
  m.at(p[0], 0, p[2], -Math.atan2(r.uz, r.ux), () => {
    m.box(0, yRoof - 0.5, 0, 0.65, top - yRoof + 0.5, 0.6, col, { skip: 'd' });
    m.box(0, top, 0, 0.85, 0.12, 0.8, tint(P.barrier, 0.7), { skip: 'd' });
  });
}

/**
 * Şavşat village house (k 3) after two photographed ones: stone byre below, dark
 * horizontal logs above, a balcony on posts under the long eave, sometimes with the
 * projecting köşk, and a shallow sheet or shingle gable roof.
 */
function addVillageHouse(walls, detail, roofs, r, b, rnd) {
  const flip = rnd(5) < 0.5 ? -1 : 1;
  if (flip < 0) { r.ux *= -1; r.uz *= -1; }
  const w = frame(r), U = r.hu, V = r.hv, y1 = b.hi, tall = b.hi - b.lo;
  const depth = V > 2.6 ? 1.35 : 0, VB = V - depth; // balcony taken out of the footprint
  const floors = tall > 7.2 ? 2 : 1, y0 = Math.max(b.lo + 0.4, y1 - floors * 2.7);
  const set = b.w ? P.logs : rnd(6) < 0.75 ? P.timber : P.weathered, [t0, t1, t2] = set.map((h) => tint(h));
  const stone = tint(P.stone[Math.floor(rnd(7) * 3)]), glass = tint(P.glass[0]), frameCol = tint(rnd(8) < 0.4 ? '#d9dbd3' : P.timber[0]);
  // sides seen from outside: [left corner, right corner]
  const sides = [[[-U, VB], [U, VB]], [[U, VB], [U, -V]], [[U, -V], [-U, -V]], [[-U, -V], [-U, VB]]];
  sides.forEach(([a, c], i) => {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), d = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], n = [-d[1], d[0]];
    const at = (s, y, o) => w(a[0] + d[0] * s + n[0] * o, y, a[1] + d[1] * s + n[1] * o);
    const face = (m, s0, s1, ya, yb, o, col) => m.quad(at(s0, ya, o), at(s1, ya, o), at(s1, yb, o), at(s0, yb, o), col);
    face(walls, -0.06, L + 0.06, b.lo, y0, 0.06, stone);
    const k = Math.round((y1 - y0) / 0.4), h = (y1 - y0) / k;
    for (let j = 0; j < k; j++) face(walls, 0, L, y0 + j * h, y0 + (j + 1) * h, 0, j % 2 ? t0 : t1);
    for (const s of [0.05, L - 0.05]) face(detail, s - 0.14, s + 0.14, y0, y1, 0.09, t2); // interlocked log ends
    const bays = Math.max(1, Math.floor(L / 2.8));
    for (let f = 0; f < floors; f++) for (let q = 0; q < bays; q++) {
      const s = (L * (q + 0.5)) / bays, y = y1 - (f + 1) * 2.7, door = i === 0 && q === bays >> 1;
      face(detail, s - 0.56, s + 0.56, y + (door ? 0.05 : 0.85), y + 2.16, 0.05, frameCol);
      if (door) face(detail, s - 0.45, s + 0.45, y + 0.05, y + 2.05, 0.08, t2);
      else face(detail, s - 0.44, s + 0.44, y + 0.97, y + 2.04, 0.08, glass);
    }
    if (y0 - b.lo > 2.6 && i % 2) face(detail, L * 0.3 - 0.5, L * 0.3 + 0.5, y0 - 2.1, y0 - 0.1, 0.1, t2);
  });
  if (depth) {
    const yf = y1 - 2.7, posts = Math.max(3, Math.round(U / 1.5) + 1);
    const bar = (u0, u1, v0, v1, ya, yb, col) => {
      const p = (u, y, v) => w(u, y, v);
      walls.quad(p(u0, ya, v1), p(u1, ya, v1), p(u1, yb, v1), p(u0, yb, v1), col);
      walls.quad(p(u1, ya, v0), p(u0, ya, v0), p(u0, yb, v0), p(u1, yb, v0), col);
      walls.quad(p(u1, ya, v1), p(u1, ya, v0), p(u1, yb, v0), p(u1, yb, v1), col);
      walls.quad(p(u0, ya, v0), p(u0, ya, v1), p(u0, yb, v1), p(u0, yb, v0), col);
      walls.quad(p(u0, yb, v1), p(u1, yb, v1), p(u1, yb, v0), p(u0, yb, v0), col);
      walls.quad(p(u0, ya, v0), p(u1, ya, v0), p(u1, ya, v1), p(u0, ya, v1), col);
    };
    bar(-U, U, VB, V, yf - 0.18, yf, t1);
    bar(-U, U, V - 0.08, V, yf + 0.85, yf + 0.95, t0);
    for (let i = 0; i < posts; i++) {
      const u = -U + 0.07 + ((2 * U - 0.14) * i) / (posts - 1);
      const p = (a, y, o) => w(u + a, y, V - 0.07 + o);
      for (const [a, c] of [[[-0.07, 0.07], [0.07, 0.07]], [[0.07, 0.07], [0.07, -0.07]], [[0.07, -0.07], [-0.07, -0.07]], [[-0.07, -0.07], [-0.07, 0.07]]])
        walls.quad(p(a[0], b.lo, a[1]), p(c[0], b.lo, c[1]), p(c[0], y1, c[1]), p(a[0], y1, a[1]), t2);
      if (i < posts - 1) { // crossed rails
        const g = (2 * U - 0.14) / (posts - 1);
        for (const [ya, yb] of [[0.06, 0.8], [0.8, 0.06]]) {
          const q = [p(0, yf + ya - 0.05, 0), p(g, yf + yb - 0.05, 0), p(g, yf + yb + 0.05, 0), p(0, yf + ya + 0.05, 0)];
          walls.quad(q[0], q[1], q[2], q[3], t0);
        }
      }
    }
    if (rnd(9) < 0.45 && U > 3.5) { // köşk bay
      const k = 1.25, o = V + 0.85;
      bar(-k, k, V - 0.1, o, yf - 0.18, yf + 0.95, t0);
      for (const u of [-k + 0.07, k - 0.07]) bar(u - 0.07, u + 0.07, o - 0.14, o, yf + 0.95, y1 - 0.15, t2);
      const a = w(-k - 0.3, y1 - 0.2, o + 0.35), c = w(k + 0.3, y1 - 0.2, o + 0.35), e = w(0, y1 + 0.65, o + 0.35);
      const a2 = w(-k - 0.3, y1 - 0.2, V - 0.6), c2 = w(k + 0.3, y1 - 0.2, V - 0.6), e2 = w(0, y1 + 0.65, V - 1.6);
      const rc = tint(P.shingle[0]);
      roofs.quad(c, c2, e2, e, rc); roofs.quad(a2, a, e, e2, rc);
      roofs.quad(c2, c, e, e2, t2); roofs.quad(a, a2, e2, e, t2);
      roofs.tri(a, c, e, t1);
    }
  }
  const x = rnd(1), kind = b.r ?? (x < 0.5 ? Math.floor(x * 6) : x < 0.72 ? 'shingle' : x < 0.84 ? 4 : x < 0.93 ? 3 : 5);
  const roofY = gableRoof(roofs, r, y1, 0.75, 0.34 + rnd(2) * 0.1, kind, rnd, t1);
  const u = U * (rnd(3) < 0.5 ? 0.45 : -0.45);
  chimney(roofs, r, u, -V * 0.25, roofY(u, V * 0.25), roofY(0, 0) + 0.6, stone);
}

function addBuilding(walls, detail, roofs, b, id, blocked) {
  const p = clean(b.p);
  if (p.length < 3) return;
  const rnd = (k) => hash(id * 7.31 + k), house = b.k === 2, r = minRect(p);
  if (b.k === 3) return addVillageHouse(walls, detail, roofs, r, b, rnd);
  if (b.k === 4) { // uzun ahır / depo: sıvalı alt, sac üst, alçak çatı
    const w = frame(r), U = r.hu, V = r.hv, tin = [tint(P.roofs[0], 0.92), tint(P.roofs[1])], base = tint(rnd(6) < 0.5 ? P.facades[4] : P.facades[0]), dark = tint(P.glass[0]), s = [[[-U, V], [U, V]], [[U, V], [U, -V]], [[U, -V], [-U, -V]], [[-U, -V], [-U, V]]];
    s.forEach(([a, c], i) => {
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(2, Math.round(L / 1.2)), at = (t, y, o = 0) => w(a[0] + (c[0] - a[0]) * t - (c[1] - a[1]) / L * o, y, a[1] + (c[1] - a[1]) * t + (c[0] - a[0]) / L * o), mid = b.hi - 1.3;
      walls.quad(at(0, b.lo), at(1, b.lo), at(1, mid), at(0, mid), base);
      for (let k = 0; k < n; k++) walls.quad(at(k / n, mid), at((k + 1) / n, mid), at((k + 1) / n, b.hi), at(k / n, b.hi), tin[k % 2]);
      if (i % 2 === 0) for (let k = 0; k < Math.floor(L / 4); k++) { const t = (k + 0.5) / Math.floor(L / 4), e = 0.6 / L; detail.quad(at(t - e, mid - 0.9, 0.06), at(t + e, mid - 0.9, 0.06), at(t + e, mid - 0.15, 0.06), at(t - e, mid - 0.15, 0.06), dark); }
    });
    gableRoof(roofs, r, b.hi, 0.5, 0.26, rnd(1) < 0.6 ? 0 : 3, rnd, tin[1]); return;
  }
  const cement = tint(P.facades[0]);
  const wall = rnd(20) < 0.14 ? cement : !b.v && rnd(25) < 0.16 ? tint(P.bright[Math.floor(rnd(27) * 4)]) : tint(P.facades[b.c % P.facades.length]), low = wall.clone().multiplyScalar(0.88);
  const concrete = tint(P.barrier, 0.7), glass = P.glass.map((h) => tint(h));
  const band = rnd(28) < 0.55 ? tint(P.bands[Math.floor(rnd(29) * 4)]) : wall.clone().lerp(tint(P.facades[2]), 0.5), brick = rnd(26) < 0.25 ? tint(P.facades[6]) : null, wood = tint(P.timber[0]), sill = tint('#eceae3');
  const rows = Math.max(1, b.g !== undefined ? Math.round((b.hi - b.g) / STOREY) : Math.floor((b.hi - b.lo - 0.6) / STOREY)), ySplit = b.hi - rows * STOREY;
  const len = p.map((q, i) => { const c = p[(i + 1) % p.length]; return Math.hypot(c[0] - q[0], c[1] - q[1]); });
  const longest = len.indexOf(Math.max(...len)), shop = b.f || (b.s ? rows >= 2 : !house && rows >= 3 && rnd(21) < 0.55);
  const banded = !house && rnd(23) < 0.4, framed = rnd(24) < 0.85;
  p.forEach((q, i) => {
    const e = p[(i + 1) % p.length], L = len[i];
    const d = [(q[0] - e[0]) / L, (q[1] - e[1]) / L], n = [-d[1], d[0]]; // d = left to right seen from outside
    const at = (s, y, o) => [e[0] + d[0] * s + n[0] * o, y, e[1] + d[1] * s + n[1] * o];
    const face = (m, s0, s1, y0, y1, o, c, ct) => m.quad(at(s0, y0, o), at(s1, y0, o), at(s1, y1, o), at(s0, y1, o), c, ct);
    face(walls, 0, L, b.lo, ySplit, 0, concrete);
    const front = b.f ? n[0] * b.f[0] + n[1] * b.f[1] > 0.7 : i === longest || L > len[longest] * 0.9;
    const bare = brick && !front;
    face(walls, 0, L, ySplit, b.hi, 0, bare ? brick : low, bare ? brick : wall);
    if (blocked(at(L / 2, 0, 1.2), b)) return; // party wall
    const bays = Math.floor((L - 0.6) / (house ? 3.4 : 3.7)), shopSide = shop && L > 4 && front;
    const balconyBay = !house && bays >= 3 && rnd(i) < 0.65 ? Math.floor(rnd(i + 9) * (bays - 1)) : -1;
    for (let s = 0; s < rows; s++) {
      const y = b.hi - (s + 1) * STOREY, ground = s === rows - 1;
      if (banded && L > 3 && !ground) face(detail, 0, L, y - 0.11, y + 0.11, 0.05, band);
      if (ground && shopSide) {
        for (let k = 0; k < bays; k++) {
          const c = (L * (k + 0.5)) / bays, h = (L / bays) * 0.42;
          face(detail, c - h - 0.09, c + h + 0.09, y + 0.26, y + 2.4, 0.05, sill);
          face(detail, c - h, c - 0.05, y + 0.35, y + 2.3, 0.08, glass[k % 3 === 1 ? 1 : 0]);
          face(detail, c + 0.05, c + h, y + (k % 2 ? 0.35 : 0.08), y + 2.3, 0.08, glass[1]);
        }
        // yan yana birkaç dükkân: her birinin tentesi ve yazısız tabelası ayrı renk
        const units = Math.max(1, Math.round(L / 6));
        for (let k = 0; k < units; k++) {
          const s0 = (L * k) / units + 0.15, s1 = (L * (k + 1)) / units - 0.15, q = rnd(k * 5 + 60), a = tint(P.awnings[Math.floor(q * 4)]), o = 1.3 + rnd(k + 70) * 0.4;
          face(detail, s0, s1, y + 2.5, y + 3.02, 0.09, tint(P.fascia[Math.floor(rnd(k * 3 + 80) * 6)]));
          if (rnd(k + 90) < 0.22) continue;
          walls.quad(at(s0, y + 2.1, o), at(s1, y + 2.1, o), at(s1, y + 2.55, 0.05), at(s0, y + 2.55, 0.05), a);
          walls.quad(at(s1, y + 2.1, o), at(s0, y + 2.1, o), at(s0, y + 2.55, 0.05), at(s1, y + 2.55, 0.05), tint(P.barrier, 0.6));
          walls.quad(at(s0, y + 1.88, o), at(s1, y + 1.88, o), at(s1, y + 2.1, o), at(s0, y + 2.1, o), a);
        }
        continue;
      }
      const balc = balconyBay >= 0 && !ground;
      for (let k = 0; k < bays; k++) {
        const c = (L * (k + 0.5)) / bays, door = balc && k === balconyBay, w = door ? 0.95 : 0.76, y0 = y + (door ? 0.12 : 0.95);
        if (!door && framed) face(detail, c - w - 0.1, c + w + 0.1, y0 - 0.1, y + 2.38, 0.05, sill);
        face(detail, c - w, c + w, y0, y + 2.28, 0.08, glass[rnd(k * 3 + s * 17 + i * 5) < 0.2 ? 1 : 0]);
        if (framed) face(detail, c - 0.035, c + 0.035, y0, y + 2.28, 0.1, sill);
        const q = rnd(k * 11 + s * 5 + i * 3 + 40);
        if (q < 0.3) face(detail, c - w, c - w + 0.42, y0, y + 2.28, 0.09, sill); // perde
        if (q > 0.93 && !door) { face(detail, c + w + 0.12, c + w + 0.26, y + 1.9, y + 4.4, 0.22, tint(P.barrier, 0.45)); } // soba borusu
      }
      if (balc) {
        const c0 = (L * balconyBay) / bays + 0.2, c1 = (L * (balconyBay + 2)) / bays - 0.2, o = 1.2, y1 = y + 0.98, yb = y - 0.15;
        walls.quad(at(c0, yb, o), at(c1, yb, o), at(c1, y1, o), at(c0, y1, o), band);
        walls.quad(at(c0, yb, 0), at(c0, yb, o), at(c0, y1, o), at(c0, y1, 0), band);
        walls.quad(at(c1, yb, o), at(c1, yb, 0), at(c1, y1, 0), at(c1, y1, o), band);
        walls.quad(at(c0, yb, 0), at(c1, yb, 0), at(c1, yb, o), at(c0, yb, o), concrete);
        walls.quad(at(c0, y, o), at(c1, y, o), at(c1, y, 0), at(c0, y, 0), concrete);
        walls.quad(at(c1, y, o - 0.06), at(c0, y, o - 0.06), at(c0, y1, o - 0.06), at(c1, y1, o - 0.06), band);
        if (rnd(s * 7 + i + 50) < 0.5) { // çanak anten
          const m = c0 + 0.6, ring = Array.from({ length: 7 }, (_, j) => at(m + Math.cos(j * 1.047) * 0.42, y1 + 0.42 + Math.sin(j * 1.047) * 0.42, o + 0.1 + Math.sin(j * 1.047) * -0.12));
          for (let j = 0; j < 6; j++) { detail.tri(at(m, y1 + 0.42, o - 0.02), ring[j], ring[j + 1], sill); detail.tri(at(m, y1 + 0.42, o - 0.02), ring[j + 1], ring[j], cement); }
        }
      }
    }
  });
  // two thirds bare sheet metal, the rest oxide red, red-brown or green
  const x = rnd(1), kind = x < 0.66 ? Math.floor((x / 0.66) * 3) : x < 0.82 ? 3 : x < 0.95 ? 4 : 5;
  if (area(p) / r.A > 0.76) {
    const over = house ? 0.7 : 1;
    const y = rnd(4) < 0.68 ? gableRoof(roofs, r, b.hi, over, 0.36 + rnd(2) * 0.14, kind, rnd, rnd(30) < 0.5 ? wood : low)
      : hipRoof(roofs, r, b.hi, over, 0.36 + rnd(2) * 0.1, kind, rnd);
    const u = (rnd(3) - 0.5) * r.hu, s = rnd(12) < 0.5 ? 1 : -1;
    chimney(roofs, r, u, s * r.hv * 0.25, y(u, r.hv * 0.25), y(0, 0) + 0.7, cement);
    if (rnd(13) < 0.4) { const a = u > 0 ? -r.hu * 0.4 : r.hu * 0.4; solar(roofs, frame(r), a, -s * r.hv * 0.45, y(a, r.hv * 0.45)); }
  } else {
    flatRoof(roofs, p, b.hi, tint(P.surfaces.town[0]), low);
  }
}

/** Every building except mosques (k 1), merged into three meshes: walls, detail, roofs. */
export function buildTown(buildings) {
  const g = new THREE.Group(), walls = new Mesher(), detail = new Mesher(), roofs = new Mesher();
  g.name = 'town';
  // coarse grid of footprints, to leave windows off walls that touch a neighbour of similar height
  const grid = new Map(), C = 30, key = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C);
  for (const b of buildings) {
    const xs = b.p.map((a) => a[0]), zs = b.p.map((a) => a[1]);
    for (let i = Math.floor(Math.min(...xs) / C); i <= Math.max(...xs) / C; i++) for (let j = Math.floor(Math.min(...zs) / C); j <= Math.max(...zs) / C; j++) {
      const k = i + ',' + j;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(b);
    }
  }
  const inside = (p, x, z) => p.reduce((c, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
  const blocked = ([x, , z], self) => (grid.get(key(x, z)) ?? []).some((o) => o !== self && o.hi > self.hi - STOREY && inside(o.p, x, z));
  buildings.forEach((b, i) => { if (b.k !== 1 && b.k !== 8) addBuilding(walls, detail, roofs, b, i, blocked); });
  for (const [name, m] of Object.entries({ walls, detail, roofs })) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    if (name === 'detail') Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(m.geometry(), mat);
    mesh.name = 'town-' + name;
    mesh.castShadow = name !== 'detail';
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}
