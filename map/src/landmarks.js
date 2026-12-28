// Landmarks modelled in code. Metres, Y up, origin at base centre, front faces +Z.
import * as THREE from 'three';

// ---------- Builder: flat-shaded, vertex-coloured triangles merged into one mesh ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mulberry = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const colorCache = new Map();
const C = c => { if (c.isColor) return c; let k = colorCache.get(c); if (!k) colorCache.set(c, k = new THREE.Color(c)); return k; };

const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .92, metalness: 0 });

class Builder {
  constructor(seed = 1) { this.p = []; this.c = []; this.rnd = mulberry(seed); }
  // Colour with a small random brightness change, so neighbouring facets separate.
  tint(color, amount = .08) { const k = 1 + (this.rnd() * 2 - 1) * amount; return C(color).clone().multiplyScalar(k); }
  pick(list, amount = .06) { return this.tint(list[Math.floor(this.rnd() * list.length)], amount); }
  tri(a, b, c, color) { const k = C(color); for (const q of [a, b, c]) { this.p.push(q.x, q.y, q.z); this.c.push(k.r, k.g, k.b); } }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  // Closed rings stacked bottom to top; ring points run with rising angle in x=cos, z=sin.
  loft(rings, color, { bottom = false, top = true } = {}) {
    const f = typeof color === 'function' ? color : () => color, n = rings[0].length;
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; this.quad(rings[j][i], rings[j + 1][i], rings[j + 1][k], rings[j][k], f(i, j)); }
    const cap = (r, up) => { const m = r.reduce((s, q) => s.add(q), V(0, 0, 0)).multiplyScalar(1 / n); for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; up ? this.tri(m, b, a, f(i, rings.length - 1)) : this.tri(m, a, b, f(i, 0)); } };
    if (top) cap(rings.at(-1), true); if (bottom) cap(rings[0], false);
  }
  // Round tower, dome or cone from [y, radius] pairs.
  turn(x, z, profile, n, color, o) { this.loft(profile.map(([y, r]) => Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * Math.PI * 2; return V(x + Math.cos(a) * r, y, z + Math.sin(a) * r); })), color, o); }
  box(x, y, z, sx, sy, sz, color, ry = 0, tilt = 0) { // centre, size, turn around Y, slope along X
    const c = Math.cos(ry), s = Math.sin(ry), q = (i, j, k) => { const a = i * sx / 2, e = k * sz / 2; return V(x + a * c + e * s, y + j * sy / 2 + a * tilt, z - a * s + e * c); };
    const r = j => [q(1, j, 1), q(-1, j, 1), q(-1, j, -1), q(1, j, -1)]; this.loft([r(-1), r(1)], color, { bottom: true });
  }
  mesh(mat = material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  }
  group(name, ...extra) { const g = new THREE.Group(); g.name = name; g.add(this.mesh(), ...extra); return g; }
}

// Turkish flag emblem in units of flag height G. put(u, v) gives a point; u runs from the hoist, v from mid-height.
function emblem(b, put, color, both = false) {
  const face = (p, q, r) => { b.tri(put(...p, 1), put(...q, 1), put(...r, 1), color); if (both) b.tri(put(...r, -1), put(...q, -1), put(...p, -1), color); };
  const cx = .5, R = .25, e = .0625, r = .2, al = Math.acos((R * R + e * e - r * r) / (2 * R * e)), be = Math.acos((R * Math.cos(al) - e) / r), n = 14, out = [], inn = [];
  for (let i = 0; i <= n; i++) { const a = lerp(al, 2 * Math.PI - al, i / n), c = lerp(be, 2 * Math.PI - be, i / n); out.push([cx + R * Math.cos(a), R * Math.sin(a)]); inn.push([cx + e + r * Math.cos(c), r * Math.sin(c)]); }
  for (let i = 0; i < n; i++) { face(out[i], out[i + 1], inn[i + 1]); face(out[i], inn[i + 1], inn[i]); }
  const sx = .8208, star = Array.from({ length: 10 }, (_, i) => { const a = Math.PI + i * Math.PI / 5, q = i % 2 ? .0477 : .125; return [sx + q * Math.cos(a), q * Math.sin(a)]; });
  for (let i = 0; i < 10; i++) face([sx, 0], star[i], star[(i + 1) % 10]);
}
const RED = '#d3121f', WHITE = '#f4f3ef';
function flag(b, x, y, z, G, ry = 0) { // top corner at the hoist
  const c = Math.cos(ry), s = Math.sin(ry), at = (u, v, side = 0) => { const w = Math.sin(u * 5.2) * .07 * u + side * .012, X = u * G * .97, Z = w * G; return V(x + X * c + Z * s, y - G / 2 + (v - .06 * u * u) * G, z - X * s + Z * c); };
  const n = 9; for (let i = 0; i < n; i++) { const a = i / n * 1.5, d = (i + 1) / n * 1.5, col = b.tint(RED, .05); const q = [at(a, -.5), at(d, -.5), at(d, .5), at(a, .5)]; b.quad(...q, col); b.quad(...q.reverse(), col); }
  emblem(b, at, WHITE, true);
}

// ---------- Şavşat Kalesi (Satlel) ----------
const STONE_PALE = ['#a4977f', '#b0a48d', '#978a75'], TOPS = ['#a7a294', '#b3ada0', '#999386'];
const WEATHER = ['#5f5446', '#786a56', '#85765f', '#978870'];
const soft = (x, y) => { const h = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); }, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), c = v * v * (3 - 2 * v); return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), c); };
// Wall colour: slow weathering patches, darker towards the broken top, paler re-pointed stone near the foot.
const masonry = (b, x, y, z, up, pale) => { const n = clamp(soft((x + z) * .16 + 40, y * .22 + 9) * 1.5 - .25, 0, 1), k = n * 3, i = Math.min(2, Math.floor(k)), col = C(WEATHER[i]).clone().lerp(C(WEATHER[i + 1]), k - i); if (up < .42 && soft((x - z) * .2 + 7, y * .5) < .3 + pale) col.lerp(C('#aa9d85'), .5); if (up > .72) col.multiplyScalar(.86); return b.tint(col, .045); };
// One or two single stones standing slightly proud of a wall facet.
const pebbles = (b, p0, p1, p3, normal, chance = .8) => { const eu = p1.clone().sub(p0), ev = p3.clone().sub(p0), lu = eu.length(), lv = ev.length(); eu.divideScalar(lu); ev.divideScalar(lv); for (let k = 0; k < 2; k++) { if (b.rnd() > chance) continue; const w = .35 + b.rnd() * .45, h = .22 + b.rnd() * .16, o = p0.clone().addScaledVector(eu, b.rnd() * Math.max(0, lu - w)).addScaledVector(ev, b.rnd() * Math.max(0, lv - h)).addScaledVector(normal, .09), q = (i, j) => o.clone().addScaledVector(eu, i * w).addScaledVector(ev, j * h); b.quad(q(0, 0), q(1, 0), q(1, 1), q(0, 1), b.pick(b.rnd() < .45 ? STONE_PALE : ['#52483c', '#5d5245', '#6a5e4f'], .06)); } };
const ROCK = ['#6c655b', '#7a7266', '#5e584f', '#837a6b'], DRY = ['#857f55', '#74794a', '#8d8560'];

// Ruined masonry wall along pts [x, z, top, bottom]; the outer side is on the right of travel (+Z when heading +X).
function ruin(b, pts, { th = 1.7, step = 1.9, row = 1.9, jag = .7, batter = .05, inner = -1, pale = .12 } = {}) {
  const st = [];
  pts.forEach((p, i) => { if (!i) return st.push([...p]); const a = pts[i - 1], n = Math.max(1, Math.round(Math.hypot(p[0] - a[0], p[1] - a[1]) / step)); for (let k = 1; k <= n; k++) st.push(p.map((v, m) => lerp(a[m], v, k / n))); });
  const dir = (i, k) => { const d = [st[k][0] - st[i][0], st[k][1] - st[i][1]], l = Math.hypot(...d) || 1; return [-d[1] / l, d[0] / l]; };
  const rows = Math.max(1, Math.round(Math.max(...st.map(s => s[2] - s[3])) / row)), O = [], I = [];
  st.forEach((s, i) => {
    const n1 = dir(Math.max(0, i - 1), Math.max(1, i)), n2 = dir(Math.min(i, st.length - 2), Math.min(i + 1, st.length - 1)), l = Math.hypot(n1[0] + n2[0], n1[1] + n2[1]), nx = (n1[0] + n2[0]) / l, nz = (n1[1] + n2[1]) / l, m = Math.min(1.5, 1 / Math.max(.4, nx * n1[0] + nz * n1[1]));
    const t = s[2] + (b.rnd() < .22 ? -1.5 : b.rnd() * .9 - .35) * jag, o = [], q = [];
    for (let j = 0; j <= rows; j++) { const y = lerp(s[3], t, j / rows), w = (th / 2 + (t - y) * batter + (b.rnd() - .5) * .16) * m; o.push(V(s[0] + nx * w, y, s[1] + nz * w)); const yi = lerp(Math.min(inner, t - .3), t, j / rows), wi = (th / 2 + (b.rnd() - .5) * .16) * m; q.push(V(s[0] - nx * wi, yi, s[1] - nz * wi)); }
    O.push(o); I.push(q);
  });
  const N = st.length - 1, shade = (q, j) => masonry(b, q.x, q.y, q.z, j / rows, pale - .12);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < rows; j++) { b.quad(O[i][j], O[i + 1][j], O[i + 1][j + 1], O[i][j + 1], shade(O[i][j], j)); b.quad(I[i + 1][j], I[i][j], I[i][j + 1], I[i + 1][j + 1], shade(I[i][j], j)); if (rows > 2) pebbles(b, O[i][j], O[i + 1][j], O[i][j + 1], O[i][j].clone().sub(I[i][j]).setY(0).normalize()); }
    b.quad(O[i][rows], O[i + 1][rows], I[i + 1][rows], I[i][rows], b.pick(TOPS));
  }
  for (let j = 0; j < rows; j++) { b.quad(I[0][j], O[0][j], O[0][j + 1], I[0][j + 1], b.pick(TOPS)); b.quad(O[N][j], I[N][j], I[N][j + 1], O[N][j + 1], b.pick(TOPS)); }
}

export function createSavsatCastle() {
  const b = new Builder(41), T = { x: -36, z: 5 }; // west tower
  // Rock: rings pushed out from the plan outline, cut steep on the road side (+Z).
  const plan = [[-41, 9], [-36, 11], [-27, 11], [-21, 16], [-18, 20], [-14, 21.5], [-10, 19.5], [-4, 16], [3, 20], [15, 20], [23, 17], [30, 14], [37, 7.5], [40, -1], [38, -13], [30, -18.5], [22, -21], [10, -23.5], [-7, -23.5], [-21, -18.5], [-32, -9], [-41, 0]];
  const reach = a => { const dx = Math.cos(a), dz = Math.sin(a); let best = 20; for (let i = 0; i < plan.length; i++) { const [x1, z1] = plan[i], [x2, z2] = plan[(i + 1) % plan.length], ex = x2 - x1, ez = z2 - z1, det = dx * -ez + dz * ex; if (Math.abs(det) < 1e-6) continue; const t = (x1 * -ez + z1 * ex) / det, u = (dx * z1 - dz * x1) / det; if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t); } return best; };
  const N = 52, bell = (a, m, w) => Math.exp(-(((a - m) / w) ** 2)), rings = [];
  const levels = [[21, -25], [15.5, -18.5], [11.5, -16.5], [9.5, -11], [6, -9], [4.4, -4.2], [2, -2.4], [.7, 0]]; // outward metres, height
  for (const [out, y] of levels) rings.push(Array.from({ length: N }, (_, i) => {
    const a = i / N * Math.PI * 2, south = clamp(Math.sin(a) * 1.6, 0, 1), k = out < 1 ? 0 : 1, r = reach(a) + out * (1 - .32 * south) + (b.rnd() - .5) * k * (out > 4 ? 3.2 : 1) + k * Math.min(out, 9) * .42 * (soft(a * 4.2 + 3, y * .07) - .5) * 2;
    const drop = -3.6 * south - 3.4 * bell(a, 2.2, .22); return V(Math.cos(a) * r, y === -25 ? y : y + drop * clamp(1 + (y + 3) / 22, 0, 1) * (out < 1 ? .72 : 1) + (b.rnd() - .5) * k * 1.8, Math.sin(a) * r);
  }));
  for (const [f, y] of [[.86, 0], [.62, .25], [.38, .7], [.16, .6]]) rings.push(Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, r = reach(a) * f - (f > .8 ? 1 : 0); return V(Math.cos(a) * r, y + (b.rnd() - .5) * .35, Math.sin(a) * r); }));
  const nrm = V(0, 0, 0), e = V(0, 0, 0);
  b.loft(rings, (i, j) => { if (j >= 8) return b.tint('#a2977f', .035); if (j === 7) return b.pick(DRY); const k = (i + 1) % N; nrm.subVectors(rings[j + 1][i], rings[j][i]); e.subVectors(rings[j][k], rings[j][i]); nrm.cross(e).normalize(); return b.pick(nrm.y > .7 && b.rnd() < .8 ? DRY : ROCK, .07); });
  // Below the skirt the rock runs back in and down into the hillside, so the low west side is closed underneath.
  b.loft([rings[0].map(v => V(v.x * .7, -46, v.z * .7)), rings[0]], (i) => ROCK[i % ROCK.length], { top: false });
  // Loose outcrops under the walls and the tower.
  for (const [x, y, z, r] of [[-39, -3, 11, 3.6], [-35, -5, 14, 2.8], [-42.5, -4, 5, 3.6], [-1, -8, 21, 3], [7, -9, 24.5, 3.6], [13, -8, 24, 3], [21, -7, 21.5, 3.4], [29, -8, 19, 3.2], [36, -7, 13, 3.4], [41, -5, 3, 3]]) { // broken blocks, each vertex moved on its own
    const tw = b.rnd() * 6, lx = (b.rnd() - .5) * r * .7, lz = (b.rnd() - .5) * r * .7, rg = [[-1.3, 1.15], [-.2, 1], [.45, .8], [.9, .32]].map(([h, q], j) => Array.from({ length: 6 }, (_, i) => { const a = tw + i / 6 * Math.PI * 2, m = r * q * (.62 + b.rnd() * .62); return V(x + Math.cos(a) * m * 1.25 + lx * h, y + h * r + (j ? (b.rnd() - .5) * r * .4 : 0), z + Math.sin(a) * m * .85 + lz * h); })); b.loft(rg, () => b.pick(ROCK, .08));
  }

  // Curtain walls, west gate to the east side, then the low north side.
  ruin(b, [[-31.5, 8, 3.4, -5], [-27, 9.5, 3, -6], [-20, 12, 4.4, -8]]);
  ruin(b, [[-10, 13, 3.2, -9], [3.5, 14.5, 3.4, -8]], { jag: .35, pale: .3 });
  ruin(b, [[14.5, 9, 14, -1], [14.7, 15.2, 17.2, -6], [21, 15.6, 17.6, -6.5], [27, 13.5, 15.4, -6.5], [32.5, 9.5, 13.2, -6], [36.3, 4, 12, -5.5], [37.8, -3, 12.8, -4]], { th: 2, batter: .06 });
  const mark = b.p.length; ruin(b, [[37.8, -4, 14.5, -4], [37, -13, 13.2, -3], [32, -16.5, 11, -3]], { th: 2.1, jag: 1.6 });
  { // Doorway for walkers: the same wall again, starting further back, with stones bridging the gap. Its own random row keeps the rest of the castle as it was.
    const rnd = b.rnd; b.p.length = b.c.length = mark; b.rnd = mulberry(5);
    ruin(b, [[37.75, -4.9, 14.5, -4], [37, -13, 13.2, -3], [32, -16.5, 11, -3]], { th: 2.1, jag: 1.6 });
    for (let y = 3.3, i = 0; y < 12.4; y += .95, i++) b.box(37.8, y, -3.95, 2 - i * .02, .98, 2.3, b.pick(WEATHER));
    // Timber ramp with cross battens, from the east shoulder of the hill up to the doorway.
    const X = i => 39.2 + i * .42, Y = i => -.1 - i * .3, n = 31;
    b.box(38.1, -.12, -3.95, 2.6, .2, 2, '#8a6b4a');
    for (let i = 0; i < n; i++) { b.box(X(i), Y(i), -3.95, .42, .14, 2, b.pick(['#8a6b4a', '#947452', '#806343'], .05), 0, -.3 / .42); if (i % 2) b.box(X(i), Y(i) + .08, -3.95, .07, .05, 1.8, '#6b5036', 0, -.3 / .42); }
    for (const s of [-1, 1]) {
      const z = -3.95 + s * 1.02, rail = (h, w, c) => { const p = i => [V(X(i), Y(i) + h - w, z - .05), V(X(i), Y(i) + h - w, z + .05), V(X(i), Y(i) + h + w, z + .05), V(X(i), Y(i) + h + w, z - .05)], [q, r] = [p(0), p(n - 1)]; for (let k = 0; k < 4; k++) b.quad(q[k], q[(k + 1) % 4], r[(k + 1) % 4], r[k], c); };
      rail(-.12, .14, '#6b5036'); rail(.95, .05, '#7a5c3e');
      for (let i = 0; i < n; i += 5) b.box(X(i), Y(i) - .9, z, .13, 3.7, .13, '#6b5036');
    }
    b.rnd = rnd;
  }
  ruin(b, [[32, -16.5, 5, -3], [22, -19.5, 2.4, -3], [10, -22, 2, -3], [-7, -22, 1.8, -3], [-20, -17, 1.6, -3], [-30.5, -8.5, 2.4, -3], [-36, 0, 3, -3]], { th: 1.5, step: 2.8, row: 2.6 });
  // Half-round bastion, highest at the west and broken down to the east.
  const arc = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1.04 - i * 1.08 / 8); return [-14.8 + Math.cos(a) * 5.1, 13.5 + Math.sin(a) * 6, [8.8, 10.4, 10.2, 9.2, 10.2, 8.2, 6.6, 5, 4][i], -11]; });
  ruin(b, arc, { pale: .34, batter: .06, jag: .5 });
  // Square bastion with squared corner stones and small windows.
  ruin(b, [[3.6, 12.5, 9.6, -7], [3.6, 18, 11, -8.5], [14, 18, 11.4, -8.5], [14, 14.5, 11.8, -7]], { batter: .03, jag: .5 });
  for (const x of [2.98, 14.62]) for (let i = 0; i < 9; i++) b.box(x + (i % 2 ? .1 : -.1), -6.2 + i * 1.85, 18.62 + (17 - i * 1.85) * .03, .75, 1.75, .6, b.pick(['#9a7a58', '#a07c56', '#8f7455'], .04));
  for (const [x, y] of [[6.3, 6.2], [9.2, 7.3], [11.6, 7.2]]) b.box(x, y, 18.95, .55, .7, .5, '#241f1a');
  b.box(12, 3.8, 19.02, .95, 1.7, .5, '#241f1a');
  b.box(-12.3, -5.2, 19.1, 1.5, 2.3, 1.6, '#241f1a', -.45); // breach at the foot of the round bastion
  // Scar where the facing has fallen from the high wall.
  b.box(24.6, .6, 15.55, 5.4, 4.2, .9, '#4a4136', .32); b.box(24.4, 3.1, 15.3, 3.6, 1.4, .9, '#4a4136', .32);

  // West tower: tapering square plan with cut corners, sheet-metal shelter roof, white crescent and star.
  const TOP = 18.6, turn = -.44, half = y => lerp(4.8, 3.15, clamp((y + 3) / (TOP + 3), 0, 1) ** .85); // about 19 m tall above the rock
  const ring = (h, y) => { const c = h * .72, o = []; for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) { const v = lerp(-c, c, k / 3), a = s * Math.PI / 2 + turn, x = h, z = v; o.push(V(T.x + x * Math.cos(a) - z * Math.sin(a), y, T.z + x * Math.sin(a) + z * Math.cos(a))); } return o; };
  const R = 10; b.loft(Array.from({ length: R + 1 }, (_, j) => ring(half(lerp(-3, TOP, j / R)), lerp(-3, TOP, j / R)).map(v => v.add(V((b.rnd() - .5) * .14, 0, (b.rnd() - .5) * .14)))), (i, j) => masonry(b, i * 2.1, j * 1.9, 0, j / R, .1));
  for (let s = 0; s < 4; s++) for (let j = 1; j < 19; j++) { const y = -1 + j, h = half(y), a = s * Math.PI / 2 + turn, n = V(Math.cos(a), 0, Math.sin(a)), t = V(Math.sin(a), 0, -Math.cos(a)), p = V(T.x, y, T.z).addScaledVector(n, h).addScaledVector(t, -h * .7); pebbles(b, p, p.clone().addScaledVector(t, h * 1.4), p.clone().setY(y + .9), n, 1); }
  const roof = (h, y) => Array.from({ length: 4 }, (_, k) => { const a = (k + .5) * Math.PI / 2 + turn; return V(T.x + Math.cos(a) * h * 1.414, y, T.z + Math.sin(a) * h * 1.414); });
  b.loft([roof(3.3, TOP + .45), roof(3.75, TOP + .55), roof(3.75, TOP + .75)], '#5a3a28', { bottom: true }); b.loft([roof(3.8, TOP + .75), roof(.1, TOP + 1.7)], () => b.tint('#b9c4cc', .04));
  for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const c = Math.cos(turn), n = Math.sin(turn); b.box(T.x + (i * c - k * n) * 2.7, TOP + .2, T.z + (i * n + k * c) * 2.7, .28, .8, .28, '#5a3a28', -turn); }
  // Points on a tower face: side 0 = the crescent face (west-south-west), 1 = the face to its left, and so on.
  const onFace = (side, u, y, out) => { const a = Math.PI + turn + side * Math.PI / 2, h = half(y) + out; return V(T.x + Math.cos(a) * h - Math.sin(a) * u, y, T.z + Math.sin(a) * h + Math.cos(a) * u); };
  emblem(b, (u, v) => onFace(0, (.62 - u) * 4.6, 6.6 + v * 4.6, .16), WHITE);
  for (const [side, u, y, ww, hh] of [[3, .6, 10, .8, 1.4], [2, 0, 6.4, 1, 2]]) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => onFace(side, i * ww / 2, y + k * hh / 2, .14)); b.quad(q[3], q[2], q[1], q[0], '#241f1a'); }
  // Broken spur joining the tower to the enclosure.
  ruin(b, [[-32.5, 3.5, 8.2, -3], [-30.5, 8, 3.2, -5]], { jag: 1.2 });

  // Gate stair in timber.
  for (let i = 0; i < 8; i++) b.box(-29.3 - i * .62, -.9 - i * .5, 12.2 + i * .42, 1.1, .16, 2, '#8a6b4a', -.6);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box(-29.3 - i * 1.1 + s * .6, -1 - i * .9 + .7, 12.2 + i * .75 + s * .85, .12, 1.8, .12, '#7a5c3e');

  // Excavated rooms inside: low walls, the taller hall wall, cistern and blue shelter roof.
  const low = (x1, z1, x2, z2, h) => ruin(b, [[x1, z1, h, -1], [x2, z2, h * .85, -1]], { th: .9, step: 3, row: 3, jag: .35, batter: 0, inner: -.5 });
  low(18, 8, 18, -10, 1.6); low(18, -10, 30, -11, 1.9); low(24, 6, 24, -9, 1.3); low(18, -2, 32, -2, 1.5); low(6, 6, 16, 6, 1.4); low(6, 6, 6, -7, 1.7); low(6, -7, 17, -8, 1.5); low(11, 5, 11, -6, 1.2);
  ruin(b, [[-1, -12, 7.6, -1], [8, -14, 6.2, -1]], { th: 1.3, jag: 1.3 }); ruin(b, [[8, -14, 5, -1], [9, -19, 3, -1]], { th: 1.2, jag: .9 });
  low(-24, 2, -14, 4, 1.5); low(-24, 2, -23, -8, 1.4); low(-14, 4, -13, -7, 1.6);
  b.turn(-3, 2, [[0, 1.9], [1.1, 1.8]], 10, () => b.pick(STONE_PALE)); b.turn(-3, 2, [[1.05, 1.3], [1.13, 1.3]], 10, '#1f2422');
  b.box(-18.5, 3.5, -2.5, 8.4, .2, 6.6, '#3f8fc0', 0, .05); for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box(-18.5 + i * 3.9, 1.6, -2.5 + k * 3, .18, 3.6, .18, '#8b949a');

  // Flags: pole on the high east wall, and the one hung on the curtain.
  b.turn(23, 14.2, [[15, .11], [23.4, .07]], 6, '#d9d9d4'); flag(b, 23, 23.2, 14.2, 2.4, .25);
  const hung = (u, v, s = 0) => V(-5.6 + v * 2.4, 2.6 - u * 2.4, 15.35 + u * .12 + s * .03); b.quad(hung(1.5, -.5), hung(1.5, .5), hung(0, .5), hung(0, -.5), RED); emblem(b, (u, v) => hung(u, v, 1), WHITE);
  // Bushes on the ledges.
  for (const [x, y, z, r] of [[-24, -7, 19, 1.5], [-6, -8.5, 20, 1.3], [18, -8, 23, 1.6], [33, -9, 17, 1.7], [-44, -6, 9, 1.7], [-10, -1, -26.5, 1.6], [14, -2, -27, 1.8], [44, -7, -6, 1.6]]) b.turn(x, z, [[y - r * .7, r * .7], [y, r], [y + r * .9, r * .45]], 6, () => b.pick(['#5c7a38', '#6d8a40', '#4d6a32'], .1), { bottom: true });
  return b.group('Şavşat Kalesi');
}

// ---------- Road bridge ----------
const CONCRETE = ['#b4b1a8', '#bcb9b0', '#aaa79e'], ASPHALT = ['#4b4d4f', '#505254'], LINE = '#e9e6da';
export function createBridge(points, half, { pierBottom, spacing = 28 } = {}) {
  const b = new Builder(7), P = points.map(p => p.isVector3 ? p : V(...p)).filter((p, i, a) => !i || p.distanceTo(a[i - 1]) > .02);
  const run = [0]; for (let i = 1; i < P.length; i++) run.push(run[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z)); const L = run.at(-1);
  const seg = i => { const a = P[i], c = P[i + 1], l = Math.hypot(c.x - a.x, c.z - a.z) || 1; return [-(c.z - a.z) / l, (c.x - a.x) / l]; }, last = P.length - 2;
  const miter = P.map((_, i) => { const a = seg(clamp(i - 1, 0, last)), c = seg(clamp(i, 0, last)), x = a[0] + c[0], z = a[1] + c[1], l = Math.hypot(x, z) || 1, k = Math.min(2, 1 / Math.max(.3, (x * a[0] + z * a[1]) / l)); return [x / l * k, z / l * k]; });
  // Station at distance s: linear between the given points, so the deck top matches them exactly.
  const at = s => { let i = 0; while (i < last && run[i + 1] < s) i++; const t = clamp((s - run[i]) / (run[i + 1] - run[i]), 0, 1), n = [lerp(miter[i][0], miter[i + 1][0], t), lerp(miter[i][1], miter[i + 1][1], t)], p = P[i].clone().lerp(P[i + 1], t), sg = seg(i); return { p, n, ry: Math.atan2(sg[0], sg[1]) }; };
  const pos = (q, o, y) => V(q.p.x + q.n[0] * o, q.p.y + y, q.p.z + q.n[1] * o);
  const extrude = (stations, prof, color, ends) => {
    const S = stations.map(at), n = prof.length;
    for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < n - (ends ? 0 : 1); k++) { const [o1, y1] = prof[k], [o2, y2] = prof[(k + 1) % n]; b.quad(pos(S[i], o1, y1), pos(S[i + 1], o1, y1), pos(S[i + 1], o2, y2), pos(S[i], o2, y2), color(k, i, stations[i])); }
    if (ends) for (const [q, f] of [[S[0], 1], [S.at(-1), 0]]) for (let k = 1; k < n - 1; k++) { const t = [0, k, k + 1].map(m => pos(q, ...prof[m])); if (f) t.reverse(); b.tri(...t, color(0, 0, 0)); }
  };
  const h = half, dash = new Set(run), coarse = new Set(run); for (let s = 0; s < L; s += 5) dash.add(s); for (let s = 0; s < L; s += 12) coarse.add(s);
  const sorted = q => [...q].sort((x, y) => x - y).filter((s, i, a) => !i || s - a[i - 1] > .01), D = sorted(dash), K = sorted(coarse);
  const top = [[h, 0], [h - .2, 0], [h - .34, 0], [.07, 0], [-.07, 0], [-h + .34, 0], [-h + .2, 0], [-h, 0]];
  extrude(D, top, (k, i, s) => k === 1 || k === 5 || (k === 3 && Math.floor(s / 5 + .01) % 2 === 0) ? LINE : ASPHALT[Math.floor(s / 15) % 2]);
  const g = h * .62; extrude(K, [[-h, 0], [-h, .2], [-h - .6, .2], [-h - .6, -.75], [-g - .5, -.95], [-g, -2.1], [g, -2.1], [g + .5, -.95], [h + .6, -.75], [h + .6, .2], [h, .2], [h, 0]], (k, i) => CONCRETE[(k + i) % 3]);
  for (const f of [0, 1]) { const q = at(f ? L : 0), pr = [[-h - .6, .2], [-h - .6, -.75], [-g - .5, -.95], [-g, -2.1], [g, -2.1], [g + .5, -.95], [h + .6, -.75], [h + .6, .2]].map(([o, y]) => pos(q, o, Math.min(y, -.01))); const m = pos(q, 0, -.01); for (let k = 0; k < pr.length - 1; k++) f ? b.tri(m, pr[k + 1], pr[k], CONCRETE[0]) : b.tri(m, pr[k], pr[k + 1], CONCRETE[0]); }
  // Railings: posts with two rails.
  for (const side of [-1, 1]) { const o = side * (h + .36); for (const y of [.62, 1.08]) extrude(K, [[o + .05, y + .05], [o - .05, y + .05], [o - .05, y - .05], [o + .05, y - .05]], () => '#c3c7c8', true); const n = Math.max(2, Math.round(L / 2.4)); for (let i = 0; i <= n; i++) { const q = at(clamp(i / n * L, .08, L - .08)), p = pos(q, o, .64); b.box(p.x, p.y, p.z, .1, .98, .1, '#aeb3b5', q.ry); } }
  // Piers and end walls.
  const floor = q => typeof pierBottom === 'function' ? pierBottom(q.p.x, q.p.z) : pierBottom ?? q.p.y - 25;
  const count = Math.max(0, Math.round(L / spacing) - 1), wide = h > 5;
  for (let i = 1; i <= count; i++) {
    const q = at(L * i / (count + 1)), y1 = q.p.y - 2.1, y0 = Math.min(floor(q), y1 - 1), cap = pos(q, 0, -2.6); b.box(cap.x, cap.y, cap.z, 2, 1, h * 1.7, CONCRETE[0], q.ry);
    for (const o of wide ? [-h * .5, h * .5] : [0]) { const c = pos(q, o, 0), a = wide ? .95 : h * .42, k = .8, cs = Math.cos(q.ry), sn = Math.sin(q.ry), r = (y, f) => Array.from({ length: 8 }, (_, m) => { const t = (m + .5) / 8 * Math.PI * 2, u = Math.cos(t) * k * f, v = Math.sin(t) * a * f; return V(c.x + u * cs + v * sn, y, c.z - u * sn + v * cs); }), top = y1 - .9; b.loft([r(y0, 1.25), r(lerp(y0, top, .5), 1.08), r(top, 1)], m => CONCRETE[m % 3]); }
  }
  for (const s of [.6, L - .6]) { const q = at(s), y1 = q.p.y - .8, y0 = Math.max(floor(q), q.p.y - 9), c = pos(q, 0, 0); if (y1 - y0 > .3) b.box(c.x, (y0 + y1) / 2, c.z, 1.15, y1 - y0, h * 2 + 1, CONCRETE[2], q.ry); }
  return b.group('köprü');
}

// ---------- Mosque ----------
export function createMosque({ w = 16, d = 18, wall = 7 } = {}) {
  const b = new Builder(Math.round(w * 7 + d * 13)), s = Math.min(w, d), W = ['#e9e5da', '#ece9df', '#e4dfd2'], LEAD = ['#7c8a93', '#86949c', '#73818a'], TRIM = '#c9bfa8', GLASS = '#33434c';
  const pd = clamp(d * .2, 2, 4.2), D = d - pd, zc = -pd / 2, zf = d / 2 - pd; // porch inside the footprint
  b.box(0, (wall - 3) / 2, zc, w, wall + 3, D, () => W[0]); b.box(0, .25, zc, w + .16, .9, D + .16, TRIM); b.box(0, wall + .15, zc, w + .5, .4, D + .5, TRIM);
  // Arched windows on every side.
  const win = (x, y, z, ry, ww, hh) => { const c = Math.cos(ry), n = Math.sin(ry), p = (u, v, o) => V(x + u * c + o * n, y + v, z - u * n + o * c); for (const [k, o, col] of [[1.35, .05, TRIM], [1, .1, GLASS]]) { const a = ww / 2 * k, q = [[-a, -hh / 2 * (k > 1 ? 1.1 : 1)], [a, -hh / 2 * (k > 1 ? 1.1 : 1)], [a, hh * .3], [a * .7, hh * .3 + a * .75], [0, hh * .3 + a * 1.15], [-a * .7, hh * .3 + a * .75], [-a, hh * .3]].map(([u, v]) => p(u, v, o)); for (let i = 1; i < q.length - 1; i++) b.tri(q[0], q[i], q[i + 1], col); } };
  const two = wall > 6.2, rows = two ? [wall * .3, wall * .7] : [wall * .5], hh = Math.min(2.2, wall * (two ? .25 : .42));
  for (const y of rows) { for (const sg of [1, -1]) { const n = Math.max(2, Math.floor(D / 3.4)); for (let i = 0; i < n; i++) win(sg * w / 2, y, zc + ((i + .5) / n - .5) * D, sg * Math.PI / 2, 1.05, hh); } const m = Math.max(2, Math.floor(w / 3.4)); for (let i = 0; i < m; i++) { const x = ((i + .5) / m - .5) * w; win(x, y, -d / 2, Math.PI, 1.05, hh); if (Math.abs(x) > 1.4 || y > wall * .5) win(x, y, zf, 0, 1.05, hh); } }
  // Stepped base, drum with windows, lead dome and finial.
  const r = Math.min(w, D) * .39, y1 = wall + .35, y2 = y1 + s * .07, y3 = y2 + s * .11;
  b.box(0, (y1 + y2) / 2, zc, r * 2.3, y2 - y1, r * 2.3, W[1]); b.turn(0, zc, [[y2, r * 1.06], [y3, r * 1.03], [y3 + .01, r * 1.1], [y3 + .3, r * 1.1]], 24, (i, j) => j > 0 ? TRIM : i % 2 ? GLASS : W[0]);
  const dome = (x, z, y, q, n, m, k = .86) => b.turn(x, z, Array.from({ length: m + 1 }, (_, j) => { const a = j / m * Math.PI / 2; return [y + Math.sin(a) * q * k, Math.max(.05, Math.cos(a) * q)]; }), n, i => LEAD[i % 3]);
  const alem = (x, y, z, k) => { b.turn(x, z, [[y - .2, .1 * k], [y + .5 * k, .16 * k], [y + .7 * k, .05 * k], [y + 1.1 * k, .13 * k], [y + 1.4 * k, .04 * k], [y + 1.7 * k, .04 * k]], 6, '#c9a227'); for (const side of [1, -1]) for (let i = 0; i < 8; i++) { const f = t => { const a = lerp(-Math.PI * 1.32, Math.PI * .32, t), wd = .17 * Math.sin(t * Math.PI); return [[.42, a], [.42 - wd, a]].map(([q, g]) => V(x + Math.cos(g) * q * k, y + 2.08 * k + Math.sin(g) * q * k, z)); }, [a, c] = f(i / 8), [e, g] = f((i + 1) / 8); side > 0 ? b.quad(c, a, e, g, '#c9a227') : b.quad(g, e, a, c, '#c9a227'); } };
  dome(0, zc, y3 + .3, r * 1.04, 16, 6); alem(0, y3 + .3 + r * .89, zc, clamp(s / 14, .7, 1.3));
  for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) dome(i * (w / 2 - s * .11), zc + k * (D / 2 - s * .11), wall + .3, s * .09, 8, 3);
  // Porch: columns, arches as a beam with small domes, door.
  const ph = Math.min(wall * .62, 4.6), bays = Math.max(3, Math.round(w / 4.5) | 1), bw = (w - .6) / bays; b.box(0, -1.25, d / 2 - pd / 2, w, 3.1, pd, TRIM); b.box(0, ph, d / 2 - pd / 2, w, .7, pd, W[2]);
  for (let i = 0; i <= bays; i++) { const x = -w / 2 + .3 + i * bw; b.turn(x, d / 2 - .35, [[.3, .27], [.5, .2], [ph - .7, .18], [ph - .35, .32]], 8, '#d8d2c4'); }
  for (let i = 0; i < bays; i++) dome(-w / 2 + .3 + (i + .5) * bw, d / 2 - pd / 2, ph + .35, Math.min(bw, pd) * .44, 10, 3, .7);
  win(0, 1.55, zf + .02, 0, 1.7, 2.5); b.box(0, 1.5, zf + .1, 1.3, 2.3, .12, '#6b4a32');
  // Pencil minaret on the right of someone entering.
  const mr = clamp(s * .055, .75, 1.35), mx = w / 2 - mr * 1.25, mz = zf - mr * 1.25, H = clamp(wall * 1.5 + s * 1.05, 17, 42), by = H * .68;
  b.box(mx, wall * .5, mz, mr * 2.7, wall + 1.2, mr * 2.7, W[2]);
  b.turn(mx, mz, [[wall + 1.1, mr * 1.45], [wall + 1.1 + mr * 1.6, mr], [by - mr, mr * .93], [by - mr * .5, mr * 1.15], [by, mr * 1.75], [by + .25, mr * 1.8]], 12, (i, j) => j > 2 ? TRIM : W[i % 3]);
  b.turn(mx, mz, [[by + .2, mr * 1.72], [by + 1.2, mr * 1.72]], 12, (i, j) => j ? W[0] : i % 2 ? '#d5cdbb' : W[1]);
  b.turn(mx, mz, [[by + 1.2, mr * .82], [H - mr * 4.4, mr * .8], [H - mr * 4.4 + .02, mr * 1.02], [H, .06]], 12, (i, j) => j < 1 ? W[i % 3] : LEAD[i % 3]); b.box(mx, by + 1.15, mz + mr * .8, mr * .7, 1.7, .12, '#4a3a2c');
  alem(mx, H - .1, mz, .75);
  return b.group('cami');
}

// ---------- Old stone arch bridge ----------
// Runs along X with the arch seen from +Z; y = 0 is the springing (stream bank) level, the abutments go 3 m below it.
export function createStoneBridge(span = 14) {
  const b = new Builder(23), r = span / 2, rise = span * .47, crown = rise + Math.max(.75, span * .065), L = r + span * .62, hw = clamp(span * .1, 1.15, 1.8), ST = ['#8f8672', '#9c927c', '#80776a', '#a69b84', '#776f60'], DECK = ['#8a7f6e', '#978b78', '#7d7364'];
  const soffit = x => rise * Math.sqrt(Math.max(0, 1 - (x / r) ** 2)), deck = x => { const t = Math.abs(x) / L; return lerp(crown, .35, clamp(t * 1.12 - .06 * (1 - t), 0, 1) ** 1.12) };
  const inner = Array.from({ length: 17 }, (_, i) => -r * Math.cos(i / 16 * Math.PI)), side = 5, xs = [...Array.from({ length: side }, (_, i) => lerp(-L, -r, i / side)), ...inner, ...Array.from({ length: side }, (_, i) => lerp(r, L, (i + 1) / side))];
  const stone = () => b.pick(ST, .08);
  for (let i = 0; i < xs.length - 1; i++) {
    const x1 = xs[i], x2 = xs[i + 1], open = x1 >= -r - 1e-6 && x2 <= r + 1e-6, lo = x => open ? soffit(x) : -3, t1 = deck(x1), t2 = deck(x2), n = Math.max(1, Math.round((Math.max(t1, t2) - Math.min(lo(x1), lo(x2))) / 1.1));
    for (const s of [1, -1]) for (let j = 0; j < n; j++) { const y = (x, t, k) => lerp(lo(x), t, k / n), q = [V(x1, y(x1, t1, j), s * hw), V(x2, y(x2, t2, j), s * hw), V(x2, y(x2, t2, j + 1), s * hw), V(x1, y(x1, t1, j + 1), s * hw)]; b.quad(...(s > 0 ? q : q.reverse()), stone()); }
    if (open) b.quad(V(x1, soffit(x1), -hw), V(x2, soffit(x2), -hw), V(x2, soffit(x2), hw), V(x1, soffit(x1), hw), b.tint('#5f584c'));
    b.quad(V(x1, t1, hw), V(x2, t2, hw), V(x2, t2, -hw), V(x1, t1, -hw), b.pick(DECK));
    // Low kerb-like parapet on both sides.
    for (const s of [1, -1]) { const z = s * (hw - .13), a = [x1, t1], c = [x2, t2], q = ([x, y], dy, dz) => V(x, y + dy, z + dz); b.quad(q(a, -.1, .19), q(c, -.1, .19), q(c, .42, .19), q(a, .42, .19), stone()); b.quad(q(c, -.1, -.19), q(a, -.1, -.19), q(a, .42, -.19), q(c, .42, -.19), stone()); b.quad(q(a, .42, .19), q(c, .42, .19), q(c, .42, -.19), q(a, .42, -.19), b.pick(['#b0a58e', '#a4987f'])); }
  }
  // Arch ring of cut stones standing slightly proud.
  const rt = Math.max(.42, span * .042), n = 19; for (let i = 0; i < n; i++) for (const s of [1, -1]) { const p = (t, o) => { const a = Math.PI * (1 - t); return V(Math.cos(a) * (r + o), Math.sin(a) * (rise + o), s * (hw + .09)); }, q = [p(i / n, 0), p(i / n, rt), p((i + 1) / n, rt), p((i + 1) / n, 0)]; const col = b.pick(['#b8ad95', '#aa9f88', '#c0b59d']); b.quad(...(s > 0 ? q.reverse() : q), col); for (const o of [0, rt]) { const m = [p(i / n, o), p((i + 1) / n, o)], k = m.map(v => v.clone().setZ(s * (hw - .02))); const f = [m[0], m[1], k[1], k[0]]; b.quad(...((s > 0) === (o > 0) ? f : f.reverse()), col); } }
  // Ends and splayed footings.
  for (const s of [1, -1]) { const x = s * L, y = deck(L), q = [V(x, -3, hw), V(x, -3, -hw), V(x, y, -hw), V(x, y, hw)]; b.quad(...(s > 0 ? q : q.reverse()), stone()); b.box(s * (r + .75), -1.45, 0, 1.7, 3.3, hw * 2 + .8, stone()); }
  return b.group('taş köprü');
}

// ---------- Road signs ----------
const SIGN = { town: '#0b3f9e', direction: '#0b3f9e', route: '#0b3f9e', altitude: '#0b3f9e', mahalle: '#f4f4ef', brown: '#6b3a1c' };
const FONT = 'Bahnschrift, "DIN Alternate", "Arial Narrow", Arial, sans-serif', PX = 200;
const rounded = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function arrow(g, x, y, s, dir) { // dir: left | right | up
  g.save(); g.translate(x, y); g.rotate({ up: 0, right: Math.PI / 2, left: -Math.PI / 2 }[dir]); g.beginPath(); for (const [i, j] of [[0, -.5], [.4, -.05], [.14, -.05], [.14, .5], [-.14, .5], [-.14, -.05], [-.4, -.05]]) g.lineTo(i * s, j * s); g.closePath(); g.fill(); g.restore();
}
function warningSymbol(g, type, x, y, s) {
  g.fillStyle = g.strokeStyle = '#111'; g.lineWidth = s * .13; g.lineJoin = g.lineCap = 'round';
  if (type.startsWith('bend')) { const m = type.endsWith('left') ? -1 : 1; g.beginPath(); g.moveTo(x - m * s * .16, y + s * .4); g.lineTo(x - m * s * .16, y + s * .1); g.quadraticCurveTo(x - m * s * .16, y - s * .1, x + m * s * .1, y - s * .18); g.stroke(); g.beginPath(); g.moveTo(x + m * s * .34, y - s * .27); g.lineTo(x + m * s * .03, y - s * .38); g.lineTo(x + m * s * .12, y - s * .02); g.fill(); }
  else if (type === 'rocks') { g.beginPath(); for (const [i, j] of [[-.42, .42], [-.42, -.2], [-.22, -.12], [-.12, .14], [.02, .2], [.08, .42]]) g.lineTo(x + i * s, y + j * s); g.fill(); for (const [i, j, r] of [[.05, -.12, .09], [.2, .08, .08], [.3, .33, .1], [-.05, -.3, .06]]) { g.beginPath(); g.arc(x + i * s, y + j * s, r * s, 0, 7); g.fill(); } }
  else { g.beginPath(); g.moveTo(x - s * .1, y - s * .42); g.lineTo(x + s * .1, y - s * .42); g.lineTo(x + s * .05, y + s * .16); g.lineTo(x - s * .05, y + s * .16); g.fill(); g.beginPath(); g.arc(x, y + s * .34, s * .09, 0, 7); g.fill(); }
}
// lines: strings. For 'direction' a line may be '← Ardahan 42' or { text, km, arrow: 'left'|'right'|'up', box: true = kahverengi kutu }.
// For 'warning' the lines go on the plate below the triangle; symbol: '!' | 'bend-left' | 'bend-right' | 'rocks' (guessed from the text when absent).
export function createSign(lines, { kind = 'town', symbol } = {}) {
  lines = (Array.isArray(lines) ? lines : [lines]).filter(q => q !== undefined && q !== null && q !== '');
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), font = (m, w = 600) => `${w} ${Math.round(m * PX)}px ${FONT}`, meas = (t, m) => { g.font = font(m); return g.measureText(t).width / PX; };
  const b = new Builder(3), POST = '#9aa0a3', BACK = '#8d9396'; let w, h, y0, alpha = false, draw;
  if (kind === 'warning') {
    alpha = true; const text = lines.map(String), all = text.join(' ').toLocaleLowerCase('tr'), sym = symbol ?? (/heyelan|taş|kaya/.test(all) ? 'rocks' : /viraj/.test(all) ? (/sol/.test(all) ? 'bend-left' : 'bend-right') : '!');
    const tw = .98, th = .86, fs = .15, ph = text.length ? text.length * fs * 1.3 + .1 : 0; w = Math.max(tw, ...text.map(t => meas(t, fs) + .2)); h = th + (ph ? ph + .05 : 0); y0 = 2.25 - h;
    draw = () => {
      const c = w / 2 * PX, T = th * PX, a = tw / 2 * PX; const tri = (k, col) => { const m = T * .64; g.beginPath(); for (const [i, j] of [[0, 0], [a, T], [-a, T]]) g.lineTo(c + i * k, m + (j - m) * k); g.closePath(); g.fillStyle = g.strokeStyle = col; g.lineJoin = 'round'; g.lineWidth = T * .07 * k; g.fill(); g.stroke(); };
      tri(.92, '#c8141c'); tri(.68, '#fbfbf7'); warningSymbol(g, sym, c, T * .66, T * .5);
      if (ph) { rounded(g, 4, h * PX - ph * PX, w * PX - 8, ph * PX - 4, 12); g.fillStyle = '#fbfbf7'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#111'; g.stroke(); g.fillStyle = '#111'; g.font = font(fs); g.textAlign = 'center'; g.textBaseline = 'middle'; text.forEach((t, i) => g.fillText(t, c, (h - ph + .05 + fs * 1.3 * (i + .5)) * PX)); }
    };
    const z = -.012, top = y0 + h, t = [V(-tw * .46, top - th * .97, z), V(tw * .46, top - th * .97, z), V(0, top - th * .06, z)]; b.tri(t[2], t[1], t[0], BACK); if (ph) b.box(0, y0 + ph / 2, -.02, w - .04, ph - .03, .02, BACK);
    b.turn(0, -.06, [[-.6, .035], [y0 + h - .12, .035]], 6, POST);
  } else {
    const bg = SIGN[kind] ?? SIGN.town, ink = kind === 'mahalle' ? '#15171a' : '#f7f7f2'; let rows; if (kind === 'mahalle') kind = 'direction';
    if (kind === 'direction') rows = lines.map(q => { if (typeof q === 'object') return { ...q, text: String(q.text), km: q.km === undefined ? '' : String(q.km) }; const m = String(q).match(/^\s*([←→↑])?\s*(.*?)\s*(\d+)?\s*(?:km)?\s*([←→↑])?\s*$/i), a = m[1] ?? m[4]; return { text: m[2], km: m[3] ?? '', arrow: { '←': 'left', '→': 'right', '↑': 'up' }[a] }; });
    else rows = lines.map(q => ({ text: String(q) }));
    const size = kind === 'direction' ? .27 : kind === 'route' ? .3 : .36, sz = i => kind !== 'direction' && i ? size * .62 : size, pad = kind === 'route' ? .14 : .2, any = rows.some(q => q.arrow), aw = any ? size * 1.5 : 0, kw = Math.max(0, ...rows.map(q => q.km ? meas(q.km, size) + .3 : 0));
    w = Math.max(kind === 'route' ? .9 : 1.3, ...rows.map((q, i) => meas(q.text, sz(i)))) + (kind === 'direction' ? aw + kw : 0) + pad * 2; const rh = rows.map((_, i) => sz(i) * 1.42); h = rh.reduce((x, y) => x + y, 0) + pad * (kind === 'route' ? 1 : 1.3); y0 = Math.max(1.05, 2.25 - h);
    draw = () => {
      const W = w * PX, H = h * PX; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = ink; g.lineWidth = 6; rounded(g, 9, 9, W - 18, H - 18, 16); g.stroke(); g.fillStyle = ink; g.textBaseline = 'middle'; let y = (h - rh.reduce((p, q) => p + q, 0)) / 2;
      rows.forEach((q, i) => { const c = (y + rh[i] / 2) * PX; if (q.box) { g.fillStyle = SIGN.brown; g.fillRect((pad * .55) * PX, c - rh[i] * .46 * PX, W - pad * 1.1 * PX, rh[i] * .92 * PX); g.fillStyle = '#f7f7f2'; } g.font = font(sz(i)); if (kind === 'direction') { const right = q.arrow === 'right'; if (q.arrow) arrow(g, right ? W - (pad + size * .5) * PX : (pad + size * .5) * PX, c, size * PX, q.arrow); const l = pad + (any && !right ? aw : 0); g.textAlign = 'left'; g.fillText(q.text, l * PX, c + 4); if (q.km) { g.textAlign = 'right'; g.fillText(q.km, W - (pad + (right ? aw : 0)) * PX, c + 4); } } else { g.textAlign = 'center'; g.fillText(q.text, W / 2, c + 4); } y += rh[i]; });
    };
    b.box(0, y0 + h / 2, -.025, w, h, .04, BACK);
    for (const x of kind === 'route' ? [0] : [-w * .3, w * .3]) b.turn(x, -.085, [[-.6, .04], [y0 + h - .06, .04]], 6, POST);
  }
  cv.width = Math.ceil(w * PX); cv.height = Math.ceil(h * PX); draw();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: .55, alphaTest: alpha ? .5 : 0 })); face.position.set(0, y0 + h / 2, alpha ? .002 : .001); face.castShadow = false;
  return b.group('levha', face);
}
