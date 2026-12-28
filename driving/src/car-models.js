// Üç aracın low poly modelleri. Gövde, arkadan öne kesitlerden örülür; yükseklikler zeminden ölçülür.
// Kesit: [z, alt, omuz, üst, yarı genişlik]. Bütün parçalar renk başına tek ağda birleşir.
// Golf 7'nin oranlarında DR1KING100K'in "Volkswagen Golf 7 mk7" modeline (Sketchfab, CC BY) bakıldı, modelin kendisi kullanılmadı.
// 2008'in oranları danyildizhs'in "2019 Peugeot 2008" modeline (Sketchfab, CC BY) bakılarak ölçüldü; modelin kendisi kullanılmadı.
import * as THREE from 'three';
import { CARS } from './cars.js';
import { RIDE } from './vehicle.js';

const BLACK = '#1b1d1e', PLASTIC = '#2c2f31', GLASS = '#1d2a31', CHROME = '#c9cccb', LAMP = '#f3f0dc', STEEL = '#8d9296';

class Mesher {
  constructor() { this.p = []; this.c = []; this.tint = new THREE.Color(); }
  tri(color, ...pts) { this.tint.set(color); for (const v of pts) { this.p.push(...v); this.c.push(this.tint.r, this.tint.g, this.tint.b); } }
  quad(color, a, b, c, d) { this.tri(color, a, b, c); this.tri(color, a, c, d); }
  /** Dışbükey yüzey */
  face(color, pts) { for (let i = 1; i < pts.length - 1; i++) this.tri(color, pts[0], pts[i], pts[i + 1]); }
  box(color, w, h, d, x, y, z) {
    const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
    this.quad(color, [a, c, g], [b, c, g], [b, e, g], [a, e, g]); this.quad(color, [a, c, f], [a, e, f], [b, e, f], [b, c, f]);
    this.quad(color, [a, e, f], [a, e, g], [b, e, g], [b, e, f]); this.quad(color, [a, c, f], [b, c, f], [b, c, g], [a, c, g]);
    this.quad(color, [a, c, f], [a, c, g], [a, e, g], [a, e, f]); this.quad(color, [b, c, f], [b, e, f], [b, e, g], [b, c, g]);
  }
  /** İki yana aynalı */
  both(fn) { fn(1); fn(-1); }
  /** Noktalar arasında kesiti dikdörtgen çubuk (tavan rayı, direk) */
  bar(color, a, b, w) {
    const o = [[-w, 0], [0, w], [w, 0], [0, -w]];
    for (let i = 0; i < 4; i++) { const p = o[i], q = o[(i + 1) % 4]; this.quad(color, [a[0] + p[0], a[1] + p[1], a[2]], [a[0] + q[0], a[1] + q[1], a[2]], [b[0] + q[0], b[1] + q[1], b[2]], [b[0] + p[0], b[1] + p[1], b[2]]); }
  }
  /** Gövdeye önden, arkadan veya yandan bakınca (a, y) noktasındaki yüzeyin derinliği; ıskalarsa null */
  depth(dir, a, y) {
    const [u, w, sg] = { front: [0, 2, 1], rear: [0, 2, -1], side: [2, 0, 1] }[dir], p = this.p, end = this.solid ?? p.length; let best = null;
    for (let i = 0; i < end; i += 9) {
      const y0 = p[i + 1], y1 = p[i + 4], y2 = p[i + 7]; if ((y0 < y && y1 < y && y2 < y) || (y0 > y && y1 > y && y2 > y)) continue;
      const a0 = p[i + u], a1 = p[i + 3 + u], a2 = p[i + 6 + u], d = (a1 - a0) * (y2 - y0) - (a2 - a0) * (y1 - y0); if (Math.abs(d) < 1e-9) continue;
      const s = ((a - a0) * (y2 - y0) - (a2 - a0) * (y - y0)) / d, t = ((a1 - a0) * (y - y0) - (a - a0) * (y1 - y0)) / d; if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
      const q = p[i + w] * (1 - s - t) + p[i + 3 + w] * s + p[i + 6 + w] * t; if (best === null || q * sg > best * sg) best = q;
    }
    return best;
  }
  /** Dışbükey bir şekli (far, cam, ızgara) gövdenin yüzeyine giydirir ve aynalar. poly: önden/arkadan [x, y], yandan [z, y] */
  project(color, dir, poly, off = 0.009, on = this) {
    on.solid ??= on.p.length; const step = 0.06, cut = (q, k, v, s) => { const o = []; q.forEach((A, i) => { const B = q[(i + 1) % q.length], f = (A[k] - v) * s, g = (B[k] - v) * s; if (f >= 0) o.push(A); if (f * g < 0) o.push([0, 1].map((n) => A[n] + ((B[n] - A[n]) * f) / (f - g))); }); return o; };
    const lo = [0, 1].map((k) => Math.floor(Math.min(...poly.map((v) => v[k])) / step)), hi = [0, 1].map((k) => Math.ceil(Math.max(...poly.map((v) => v[k])) / step));
    for (let i = lo[0]; i < hi[0]; i++) for (let j = lo[1]; j < hi[1]; j++) {
      const q = cut(cut(cut(cut(poly, 0, i * step, 1), 0, (i + 1) * step, -1), 1, j * step, 1), 1, (j + 1) * step, -1); if (q.length < 3) continue;
      const d = q.map(([a, y]) => on.depth(dir, a, y)); if (d.includes(null)) continue; if (dir === 'side') { const out = Math.max(...d); d.forEach((v, n) => { if (v < out * 0.7) d[n] = out; }); } // tekerlek yuvasının içine düşen köşe dış yüzeyde kalır
      this.both((s) => this.face(color, q.map(([a, y], n) => (dir === 'side' ? [s * (d[n] + off), y, a] : [s * a, y, d[n] + (dir === 'front' ? off : -off)]))));
    }
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = true; return m;
  }
}

/** Alt gövde: kesitleri birbirine örer; tekerlek yuvaları alttan oyulur. */
function hull(m, c, paint, lower, st, r, sill = [0.11, 0.24]) {
  const Y = c.wheelRadius, cuts = [], centers = [c.wheelbase / 2, -c.wheelbase / 2];
  for (const z0 of centers) { for (let k = 0; k <= 8; k++) cuts.push(z0 + r * Math.cos((Math.PI * k) / 8)); cuts.push(z0 + r + 0.001, z0 - r - 0.001); }
  const zs = [...st.map((q) => q[0]), ...cuts].sort((a, b) => a - b);
  const ring = (z) => {
    let i = 1; while (i < st.length - 1 && st[i][0] < z) i++;
    const A = st[i - 1], B = st[i], f = (z - A[0]) / (B[0] - A[0]), [y0, ys, yt, w] = [1, 2, 3, 4].map((k) => A[k] + (B[k] - A[k]) * f);
    let arch = 0; for (const z0 of centers) { const d = Math.abs(z - z0); if (d <= r + 1e-6) arch = Y + Math.sqrt(Math.max(0, r * r - d * d)); }
    const up = (y) => Math.max(y, arch);
    return [[arch ? w : w * 0.9, up(y0), z], [w, up(y0 + sill[0]), z], [w, up(y0 + sill[1]), z], [w, up(ys - 0.12), z], [w * 0.955, ys, z], [w * 0.72, yt, z], [0, yt + 0.012, z]];
  };
  m.both((s) => {
    const rows = zs.map((z) => ring(z).map(([x, y, q]) => [x * s, y, q]));
    for (let i = 0; i < rows.length - 1; i++) {
      for (let k = 0; k < 6; k++) m.quad(k < 2 ? lower : paint, rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
      m.quad(BLACK, rows[i][0], rows[i + 1][0], [0, rows[i + 1][0][1], rows[i + 1][0][2]], [0, rows[i][0][1], rows[i][0][2]]);
    }
    for (const q of [rows[0], rows.at(-1)]) { m.quad(lower, q[0], q[1], [0, q[1][1], q[1][2]], [0, q[0][1], q[0][2]]); m.quad(lower, q[1], q[2], [0, q[2][1], q[2][2]], [0, q[1][1], q[1][2]]); m.face(paint, [[0, q[2][1], q[2][2]], ...q.slice(2)]); }
  });
  m.box(BLACK, c.trackFront - c.tyreWidth * 2.1, 0.5, c.length * 0.86, 0, c.clearance + 0.3, 0); // yuvaların iç duvarı
}

/** Köşeyi dönen lamba: önce uç yüzeyde, sonra yanda. st: [uç kesit, sonraki kesit]; y'ler [alt, üst] */
function lamp(m, color, s, [e, n], x0, ya, yc, ye, t, off = 0.012) {
  const d = Math.sign(e[0]), ze = e[0] + d * off, wc = e[4] * 0.97 + off, z2 = e[0] + (n[0] - e[0]) * t, w2 = e[4] + (n[4] - e[4]) * t + off;
  m.quad(color, [s * x0, ya[0], ze], [s * wc, yc[0], ze], [s * wc, yc[1], ze], [s * x0, ya[1], ze]);
  m.quad(color, [s * wc, yc[0], ze], [s * w2, ye[0], z2], [s * w2, ye[1], z2], [s * wc, yc[1], ze]);
}

/**
 * Cam kafes. side: yandan görünüş, [z, y] köşeleri: ön cam dibi, ön cam üstü, arka cam üstü, arka cam dibi.
 * wb/wt: omuz ve tavandaki yarı genişlik. pillars: [altZ, üstZ, kalınlık] orta direkler.
 */
function cabin(m, paint, { side, wb, wt, belt, pillars, roofColor = paint, rearPillar }) {
  const [a, b, c, d] = side, roofY = Math.max(b[1], c[1]) + 0.035;
  const at = (s, z, y) => { const f = (y - belt) / (b[1] - belt); return [s * (wb + (wt - wb) * f), y, z]; };
  // Camlar
  m.quad(GLASS, [wb * 0.95, a[1], a[0]], [-wb * 0.95, a[1], a[0]], [-wt * 0.96, b[1], b[0]], [wt * 0.96, b[1], b[0]]);
  m.quad(GLASS, [wb * 0.93, d[1], d[0]], [-wb * 0.93, d[1], d[0]], [-wt * 0.95, c[1], c[0]], [wt * 0.95, c[1], c[0]]);
  m.both((s) => {
    m.quad(GLASS, at(s, a[0], belt), at(s, b[0], b[1]), at(s, c[0], c[1]), at(s, d[0], belt));
    const out = (p, e = 0.012) => [p[0] + s * e, p[1], p[2]];
    const post = (z0, z1, w0, w1, col = paint) => m.quad(col, out(at(s, z0 + w0, belt)), out(at(s, z0 - w0, belt)), out(at(s, z1 - w1, b[1])), out(at(s, z1 + w1, b[1])));
    // A direği: yandan ve önden görünür
    m.quad(paint, out(at(s, a[0] + 0.05, belt)), out(at(s, a[0] - 0.05, belt)), out(at(s, b[0] - 0.05, b[1])), out(at(s, b[0] + 0.03, b[1])));
    m.quad(paint, [s * (wb + 0.012), a[1], a[0] + 0.05], [s * wb * 0.93, a[1], a[0] + 0.012], [s * wt * 0.93, b[1], b[0] + 0.012], [s * (wt + 0.012), b[1], b[0] + 0.03]);
    for (const [z0, z1, w] of pillars) post(z0, z1, w, w, BLACK);
    // Arka direk
    const [r0, r1] = rearPillar;
    m.quad(paint, out(at(s, r0, belt)), out(at(s, d[0] - 0.02, belt)), out(at(s, c[0] - 0.02, c[1])), out(at(s, r1, b[1])));
    m.quad(paint, [s * (wb + 0.012), d[1], d[0] - 0.02], [s * wb * 0.86, d[1], d[0] - 0.012], [s * wt * 0.88, c[1], c[0] - 0.012], [s * (wt + 0.012), c[1], c[0] - 0.02]);
    // Tavan kenarı
    m.quad(roofColor, [s * (wt + 0.014), b[1] - 0.03, b[0]], [s * (wt + 0.014), c[1] - 0.03, c[0]], [s * wt * 0.86, roofY, c[0] + 0.03], [s * wt * 0.86, roofY, b[0] - 0.12]);
  });
  m.quad(roofColor, [wt * 0.86, roofY, b[0] - 0.12], [-wt * 0.86, roofY, b[0] - 0.12], [-wt * 0.86, roofY, c[0] + 0.03], [wt * 0.86, roofY, c[0] + 0.03]);
  m.quad(roofColor, [wt, b[1] - 0.01, b[0] + 0.01], [-wt, b[1] - 0.01, b[0] + 0.01], [-wt * 0.86, roofY, b[0] - 0.12], [wt * 0.86, roofY, b[0] - 0.12]);
  m.quad(roofColor, [wt, c[1] - 0.01, c[0] - 0.02], [-wt, c[1] - 0.01, c[0] - 0.02], [-wt * 0.86, roofY, c[0] + 0.03], [wt * 0.86, roofY, c[0] + 0.03]);
  return roofY;
}

/** Kapalı kabin: omuz çizgisinden tavana örülür, camlar sonra üstüne giydirilir. base/roof: [ön z, arka z, yarı genişlik]; edge: tavan kenarı [z, y] */
function greenhouse(m, color, st, { base, roof, edge }) {
  const curve = (l, k) => (z) => { let i = 1; while (i < l.length - 1 && l[i][0] < z) i++; const A = l[i - 1], B = l[i], f = Math.min(1, Math.max(0, (z - A[0]) / (B[0] - A[0]))); return A[k] + (B[k] - A[k]) * f; };
  const belt = curve(st, 2), top = curve(edge, 1), F = [0, 0.15, 0.32, 0.5, 0.68, 0.85, 1];
  const line = ([zf, zr, w], y) => [[0, zf + 0.06], [w * 0.6, zf + 0.03], ...F.map((f) => [w * (f === 0 || f === 1 ? 0.96 : 1), zf - 0.05 + (zr + 0.02 - zf + 0.05) * f]), [w * 0.6, zr - 0.04], [0, zr - 0.06]].map(([x, z]) => [x, y(z), z]);
  const lines = [line(base, (z) => belt(z) - 0.015), line(roof, top), line([roof[0] - 0.12, roof[1] + 0.05, roof[2] * 0.84], (z) => top(z) + 0.035)];
  m.both((s) => { const v = lines.map((l) => l.map(([x, y, z]) => [x * s, y, z])); for (let i = 0; i < v[0].length - 1; i++) { for (let k = 0; k < 2; k++) m.quad(color, v[k][i], v[k][i + 1], v[k + 1][i + 1], v[k + 1][i]); const [a, b] = [v[2][i], v[2][i + 1]]; m.quad(color, a, b, [0, b[1] + 0.012, b[2]], [0, a[1] + 0.012, a[2]]); } });
}

function arches(m, c, color, r, stick) {
  const N = 10;
  m.both((s) => { for (const z0 of [c.wheelbase / 2, -c.wheelbase / 2]) {
    const x = s * (c.width / 2 + stick), at = (k, q) => { const a = (Math.PI * k) / N; return [x, c.wheelRadius + Math.sin(a) * q, z0 + Math.cos(a) * q]; };
    for (let k = 0; k < N; k++) m.quad(color, at(k, r - 0.005), at(k + 1, r - 0.005), at(k + 1, r + 0.07), at(k, r + 0.07));
  } });
}

const plateTexture = (text) => {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 56; const g = cv.getContext('2d');
  g.fillStyle = '#f7f7f2'; g.fillRect(0, 0, 256, 56); g.fillStyle = '#1d3f94'; g.fillRect(0, 0, 26, 56); g.fillStyle = '#fff'; g.font = '700 14px sans-serif'; g.textAlign = 'center'; g.fillText('TR', 13, 48);
  g.fillStyle = '#111'; g.font = '700 42px "Trebuchet MS", sans-serif'; g.fillText(text, 141, 43); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 253, 53);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

// ---- Araçlar ----
const BUILD = {
  golf(m, tail, c, P) { // Golf 7, 5 kapılı
    const W = c.width / 2, L = c.length / 2, WIN = '#2a3b45', LINE = '#bfc3c2';
    const st = [
      [-L, 0.3, 0.6, 0.62, 0.74], [-L + 0.04, 0.24, 0.72, 0.74, 0.83], [-L + 0.09, 0.22, 0.95, 0.98, 0.855], [-1.8, 0.2, 0.98, 1.01, 0.885], [-1.3, 0.18, 0.98, 1.01, W], [-0.5, 0.17, 0.955, 0.98, W], [0.5, 0.17, 0.93, 0.96, W],
      [0.98, 0.17, 0.92, 0.98, W], [1.45, 0.19, 0.88, 0.935, 0.892], [1.75, 0.2, 0.82, 0.87, 0.865], [L - 0.2, 0.2, 0.765, 0.815, 0.82], [L - 0.09, 0.21, 0.71, 0.755, 0.74], [L - 0.03, 0.23, 0.66, 0.71, 0.62], [L, 0.28, 0.58, 0.64, 0.48]];
    hull(m, c, P, P, st, 0.375);
    greenhouse(m, P, st, { base: [1.0, -1.97, W * 0.935], roof: [0.16, -1.66, 0.63], edge: [[-1.66, 1.325], [-0.9, 1.395], [-0.4, 1.405], [0.16, 1.365]] });
    const front = (col, p, o) => m.project(col, 'front', p, o), rear = (col, p, o) => m.project(col, 'rear', p, o), side = (col, p, o) => m.project(col, 'side', p, o);
    front(WIN, [[0, 1.0], [0.74, 1.0], [0.585, 1.33], [0, 1.355]]); rear(WIN, [[0, 1.045], [0.63, 1.045], [0.55, 1.265], [0, 1.285]]);
    side(BLACK, [[0.74, 0.965], [-1.32, 1.005], [-1.17, 1.32], [-0.8, 1.355], [0.13, 1.33]], 0.007);
    side(WIN, [[0.64, 0.985], [-0.12, 1.0], [-0.14, 1.335], [0.13, 1.31]], 0.013); side(WIN, [[-0.22, 1.0], [-0.92, 1.015], [-0.92, 1.335], [-0.22, 1.335]], 0.013); side(WIN, [[-0.97, 1.015], [-1.27, 1.02], [-1.14, 1.3], [-0.97, 1.325]], 0.013);
    // Keskin yan çizgi, kapılar, kulplar, eşik
    side(LINE, [[1.62, 0.735], [1.62, 0.75], [-1.78, 0.835], [-1.78, 0.82]]);
    for (const [a, b] of [[0.86, 0.9], [-0.17, -0.17]]) side(LINE, [[a, 0.3], [a - 0.012, 0.3], [b - 0.012, 0.945], [b, 0.945]]);
    side(LINE, [[-0.93, 0.42], [-0.942, 0.42], [-1.16, 0.96], [-1.148, 0.96]]);
    for (const z of [0.0, -0.93]) side('#8f9494', [[z, 0.85], [z - 0.17, 0.855], [z - 0.17, 0.885], [z, 0.88]], 0.02);
    side(PLASTIC, [[0.92, 0.17], [0.92, 0.225], [-0.92, 0.225], [-0.92, 0.17]]);
    // Ön: farları birleştiren ince ızgara, krom çizgi, geniş alt ızgara
    front(BLACK, [[0, 0.605], [0.47, 0.6], [0.49, 0.69], [0, 0.69]]); front(CHROME, [[0, 0.614], [0.47, 0.609], [0.47, 0.622], [0, 0.627]], 0.014); front('#6d7276', [[0, 0.652], [0.48, 0.649], [0.48, 0.657], [0, 0.66]], 0.014);
    front(BLACK, [[0.455, 0.6], [0.66, 0.6], [0.8, 0.655], [0.83, 0.765], [0.74, 0.76], [0.47, 0.695]]); side(BLACK, [[1.98, 0.63], [1.98, 0.745], [1.62, 0.785], [1.68, 0.72], [1.82, 0.65]]);
    front(LAMP, [[0.5, 0.622], [0.6, 0.622], [0.615, 0.7], [0.5, 0.68]], 0.014); front(LAMP, [[0.65, 0.63], [0.745, 0.665], [0.77, 0.74], [0.665, 0.715]], 0.014);
    front('#ffffff', [[0.49, 0.606], [0.655, 0.606], [0.79, 0.655], [0.79, 0.667], [0.655, 0.618], [0.49, 0.618]], 0.018);
    front(BLACK, [[0, 0.25], [0.52, 0.25], [0.45, 0.385], [0, 0.385]]); front('#6d7276', [[0, 0.312], [0.485, 0.312], [0.48, 0.322], [0, 0.322]], 0.014);
    front(BLACK, [[0.57, 0.27], [0.79, 0.29], [0.77, 0.385], [0.55, 0.37]]); front(CHROME, [[0.565, 0.325], [0.78, 0.335], [0.78, 0.347], [0.562, 0.337]], 0.014);
    const disc = (dir, y, r) => { const z = m.depth(dir, 0, y) + (dir === 'front' ? 0.022 : -0.022), q = (k, e) => [Math.cos((k * Math.PI) / 5) * e, y + Math.sin((k * Math.PI) / 5) * e, z]; for (let k = 0; k < 10; k++) { m.tri(BLACK, q(k, r), q(k + 1, r), [0, y, z]); m.quad(CHROME, q(k, r), q(k + 1, r), q(k + 1, r * 0.8), q(k, r * 0.8)); } const o = dir === 'front' ? 0.005 : -0.005; m.both((s) => { m.quad(CHROME, [s * r * 0.5, y + r * 0.7, z + o], [s * r * 0.3, y + r * 0.7, z + o], [0, y - 0.004, z + o], [0, y + r * 0.22, z + o]); m.quad(CHROME, [s * r * 0.85, y + r * 0.3, z + o], [s * r * 0.68, y + r * 0.45, z + o], [s * r * 0.3, y - r * 0.8, z + o], [s * r * 0.45, y - r * 0.8, z + o]); }); };
    disc('front', 0.655, 0.07);
    // Arka: köşeyi dönen iki parçalı stoplar, tamponda plaka
    for (const q of [[[0.42, 0.8], [0.6, 0.785], [0.6, 0.92], [0.44, 0.905]], [[0.615, 0.785], [0.85, 0.765], [0.85, 0.94], [0.615, 0.92]]]) tail.project('#fff', 'rear', q, 0.012, m);
    tail.project('#fff', 'side', [[-L + 0.05, 0.765], [-1.93, 0.765], [-1.79, 0.93], [-L + 0.09, 0.945]], 0.012, m);
    rear('#5a1512', [[0.44, 0.848], [0.84, 0.845], [0.84, 0.862], [0.44, 0.865]], 0.018);
    disc('rear', 0.865, 0.062);
    rear(LINE, [[0, 0.655], [0.62, 0.655], [0.62, 0.665], [0, 0.665]]); rear(LINE, [[0.61, 0.66], [0.622, 0.66], [0.612, 0.79], [0.6, 0.79]]);
    rear(PLASTIC, [[0, 0.2], [0.8, 0.2], [0.72, 0.31], [0, 0.31]]); tail.project('#fff', 'rear', [[0.56, 0.36], [0.8, 0.375], [0.8, 0.4], [0.56, 0.385]], 0.012, m); m.box(STEEL, 0.17, 0.05, 0.06, -0.5, 0.235, -L + 0.02);
    // Spoyler ve aynalar
    m.box(P, 1.14, 0.03, 0.24, 0, 1.355, -1.73);
    m.both((s) => { m.box(P, 0.2, 0.11, 0.11, s * (W + 0.07), 1.0, 0.68); m.box(BLACK, 0.14, 0.03, 0.07, s * (W - 0.01), 0.94, 0.69); });
  },
  p2008(m, tail, c, P) { // ikinci kasa (2020)
    const W = c.width / 2, L = c.length / 2, SILVER = '#b9bec0', WIN = '#2a3b45', LINE = '#8b9194';
    const st = [
      [-L, 0.3, 0.6, 0.62, 0.72], [-L + 0.05, 0.27, 0.82, 0.84, 0.82], [-L + 0.12, 0.26, 1.03, 1.06, 0.85], [-1.85, 0.25, 1.07, 1.1, 0.875], [-1.4, 0.23, 1.08, 1.1, W], [-0.5, 0.21, 1.03, 1.06, W], [0.5, 0.21, 0.99, 1.03, W],
      [0.95, 0.22, 0.98, 1.05, W], [1.5, 0.23, 0.96, 1.02, 0.88], [1.8, 0.24, 0.92, 0.98, 0.86], [L - 0.17, 0.25, 0.87, 0.94, 0.82], [L - 0.07, 0.26, 0.79, 0.88, 0.74], [L - 0.02, 0.28, 0.72, 0.82, 0.62], [L, 0.32, 0.66, 0.74, 0.48]];
    hull(m, c, P, PLASTIC, st, 0.426, [0.06, 0.13]);
    greenhouse(m, BLACK, st, { base: [0.92, -1.93, W * 0.935], roof: [0.24, -1.62, 0.62], edge: [[-1.62, 1.4], [-0.6, 1.465], [0.24, 1.42]] });
    const front = (col, p, o) => m.project(col, 'front', p, o), rear = (col, p, o) => m.project(col, 'rear', p, o), side = (col, p, o) => m.project(col, 'side', p, o);
    // Camlar; siyah tavan ve arka direkte gövde renginde sivri uç
    front(WIN, [[0, 1.05], [0.72, 1.05], [0.565, 1.375], [0, 1.4]]); rear(WIN, [[0, 1.12], [0.64, 1.12], [0.54, 1.34], [0, 1.36]]);
    side(WIN, [[0.62, 1.035], [-0.12, 1.06], [-0.14, 1.395], [0.18, 1.375]]); side(WIN, [[-0.24, 1.065], [-0.95, 1.09], [-0.95, 1.38], [-0.24, 1.4]]); side(WIN, [[-1.02, 1.1], [-1.34, 1.13], [-1.14, 1.35], [-1.02, 1.365]]);
    side(P, [[-1.2, 1.06], [-1.95, 1.06], [-1.86, 1.12], [-1.62, 1.2]]);
    // Çamurluk, eşik, kapı çizgileri
    arches(m, c, PLASTIC, 0.418, 0.012);
    side(SILVER, [[0.66, 0.4], [0.66, 0.425], [-0.74, 0.425], [-0.74, 0.4]]);
    for (const [a, b] of [[0.8, 0.86], [-0.17, -0.17]]) side(LINE, [[a, 0.44], [a - 0.012, 0.44], [b - 0.012, 1.0], [b, 1.0]]);
    for (const z of [-0.02, -0.98]) side(LINE, [[z, 0.915], [z - 0.17, 0.92], [z - 0.17, 0.95], [z, 0.945]], 0.02);
    // Ön: büyük dik ızgara, pençe farlar, aşağı inen gündüz ışığı
    front(BLACK, [[0, 0.52], [0.36, 0.52], [0.45, 0.7], [0.49, 0.835], [0, 0.845]]);
    for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) { const x = k * 0.062 + (r % 2 ? 0.031 : 0), y = 0.55 + r * 0.05; if (x < 0.33 + r * 0.022 && !(x < 0.06 && r > 1)) front('#9aa0a3', [[x - 0.008, y], [x + 0.008, y], [x + 0.008, y + 0.035], [x - 0.008, y + 0.035]], 0.014); }
    m.box(CHROME, 0.09, 0.115, 0.02, 0, 0.7, m.depth('front', 0, 0.7) + 0.015);
    front(BLACK, [[0.5, 0.71], [0.56, 0.685], [0.72, 0.7], [0.805, 0.735], [0.81, 0.872], [0.64, 0.85], [0.49, 0.825]]);
    front(LAMP, [[0.525, 0.73], [0.59, 0.72], [0.6, 0.785], [0.53, 0.795]], 0.014);
    for (const x of [0.635, 0.695, 0.755]) front('#ffffff', [[x + 0.012, 0.725], [x + 0.034, 0.73], [x + 0.022, 0.845], [x - 0.006, 0.84]], 0.014);
    front(BLACK, [[0.63, 0.33], [0.69, 0.33], [0.82, 0.67], [0.745, 0.67]]); front('#ffffff', [[0.65, 0.35], [0.672, 0.35], [0.795, 0.655], [0.768, 0.655]], 0.014);
    front(PLASTIC, [[0.72, 0.27], [0.835, 0.27], [0.835, 0.5], [0.8, 0.5], [0.72, 0.38]]); side(PLASTIC, [[1.71, 0.24], [2.0, 0.26], [2.02, 0.49], [1.71, 0.45]]);
    side(BLACK, [[1.98, 0.74], [1.98, 0.86], [1.7, 0.875], [1.62, 0.86], [1.84, 0.755]]);
    front(BLACK, [[0, 0.285], [0.42, 0.285], [0.49, 0.44], [0, 0.44]]); front(SILVER, [[0, 0.265], [0.5, 0.265], [0.5, 0.285], [0, 0.285]], 0.014);
    // Arka: boydan boya siyah bant, üç pençeli stoplar, siyah tampon
    rear(BLACK, [[0, 0.93], [0.83, 0.93], [0.83, 1.045], [0, 1.045]]); side(BLACK, [[-L, 0.93], [-1.84, 0.945], [-1.74, 1.05], [-L, 1.045]]);
    for (const x of [0.4, 0.52, 0.64]) tail.project('#fff', 'rear', [[x, 0.945], [x + 0.065, 0.945], [x + 0.095, 1.03], [x + 0.03, 1.03]], 0.016, m);
    tail.project('#fff', 'side', [[-2.04, 0.955], [-1.92, 0.955], [-1.86, 1.03], [-2.02, 1.03]], 0.016, m);
    rear(PLASTIC, [[0, 0.26], [0.9, 0.26], [0.9, 0.57], [0, 0.55]]); side(PLASTIC, [[-L, 0.26], [-1.75, 0.26], [-1.77, 0.57], [-L, 0.57]]); rear(SILVER, [[0, 0.52], [0.48, 0.52], [0.44, 0.548], [0, 0.548]], 0.014);
    m.both((s) => m.box(CHROME, 0.2, 0.06, 0.06, s * 0.5, 0.31, -L - 0.005)); tail.project('#fff', 'rear', [[0.66, 0.4], [0.75, 0.4], [0.75, 0.45], [0.66, 0.45]], 0.016, m);
    // Spoyler, tavan rayları, aynalar
    m.box(BLACK, 1.16, 0.035, 0.26, 0, 1.43, -1.68);
    m.both((s) => { m.bar(BLACK, [s * 0.57, 1.46, 0.1], [s * 0.57, 1.525, -0.3], 0.02); m.bar(BLACK, [s * 0.57, 1.525, -0.3], [s * 0.57, 1.51, -1.1], 0.02); m.bar(BLACK, [s * 0.57, 1.51, -1.1], [s * 0.57, 1.43, -1.5], 0.02); m.box(BLACK, 0.2, 0.13, 0.12, s * (W + 0.07), 1.07, 0.6); m.box(BLACK, 0.14, 0.03, 0.06, s * (W - 0.02), 1.01, 0.62); });
  },
  crv(m, tail, c, P) { // ikinci kasa, 2005 makyajı
    const W = c.width / 2, L = c.length / 2, EDGE = '#22305a', WIN = '#2b3f4b', LINE = '#0c1220', B = -L + 0.12;
    const st = [
      [B, 0.42, 0.88, 0.9, 0.82], [B + 0.05, 0.34, 1.04, 1.06, 0.865], [-1.85, 0.3, 1.065, 1.09, 0.885], [-1.4, 0.27, 1.06, 1.09, W], [-0.5, 0.25, 1.05, 1.08, W], [0.5, 0.25, 1.035, 1.07, W],
      [1.0, 0.25, 1.025, 1.09, W], [1.55, 0.27, 1.01, 1.07, 0.885], [L - 0.3, 0.29, 0.97, 1.04, 0.87], [L - 0.13, 0.3, 0.91, 0.99, 0.82], [L - 0.04, 0.32, 0.84, 0.94, 0.73], [L, 0.36, 0.76, 0.87, 0.6]];
    hull(m, c, P, PLASTIC, st, 0.41, [0.05, 0.1]);
    greenhouse(m, P, st, { base: [1.0, B + 0.1, W * 0.94], roof: [0.34, B + 0.17, 0.7], edge: [[-2, 1.575], [-0.7, 1.61], [0.34, 1.565]] });
    const front = (col, p, o) => m.project(col, 'front', p, o), rear = (col, p, o) => m.project(col, 'rear', p, o), side = (col, p, o) => m.project(col, 'side', p, o);
    front(WIN, [[0, 1.1], [0.76, 1.1], [0.655, 1.53], [0, 1.55]]); rear(WIN, [[0, 1.13], [0.66, 1.13], [0.59, 1.5], [0, 1.52]]);
    side(BLACK, [[0.8, 1.07], [-1.86, 1.1], [-1.83, 1.51], [-0.7, 1.56], [0.29, 1.53]], 0.007);
    side(WIN, [[0.7, 1.09], [-0.12, 1.1], [-0.13, 1.54], [0.27, 1.515]], 0.013); side(WIN, [[-0.21, 1.1], [-1.05, 1.11], [-1.05, 1.53], [-0.21, 1.54]], 0.013); side(WIN, [[-1.15, 1.115], [-1.81, 1.12], [-1.79, 1.495], [-1.15, 1.525]], 0.013);
    arches(m, c, EDGE, 0.402, 0.012);
    side(EDGE, [[0.88, 0.62], [0.88, 0.7], [-0.86, 0.7], [-0.86, 0.62]], 0.016);
    for (const [a, b] of [[0.86, 0.9], [-0.16, -0.16]]) side(LINE, [[a, 0.5], [a - 0.012, 0.5], [b - 0.012, 1.04], [b, 1.04]]);
    side(LINE, [[-0.93, 0.62], [-0.942, 0.62], [-1.11, 1.05], [-1.098, 1.05]]);
    for (const z of [0.02, -0.88]) side('#2c3b5c', [[z, 0.93], [z - 0.17, 0.935], [z - 0.17, 0.97], [z, 0.965]], 0.022);
    // Ön: iki krom çubuklu ızgara, büyük dik farlar, gri alt tampon
    front(PLASTIC, [[0, 0.28], [0.8, 0.28], [0.8, 0.36], [0, 0.36]]);
    front(BLACK, [[0, 0.69], [0.39, 0.69], [0.45, 0.865], [0, 0.865]]); for (const y of [0.7, 0.765, 0.83]) front(CHROME, [[0, y], [0.4, y], [0.41, y + 0.02], [0, y + 0.02]], 0.016);
    m.box(CHROME, 0.13, 0.105, 0.02, 0, 0.785, m.depth('front', 0, 0.785) + 0.022); m.box(BLACK, 0.05, 0.06, 0.02, 0, 0.785, m.depth('front', 0, 0.785) + 0.026);
    front(BLACK, [[0.41, 0.69], [0.72, 0.675], [0.81, 0.69], [0.83, 0.9], [0.7, 0.9], [0.47, 0.875]]); side(BLACK, [[2.12, 0.69], [2.12, 0.905], [1.86, 0.94], [1.92, 0.76]]);
    front(LAMP, [[0.44, 0.71], [0.795, 0.7], [0.8, 0.875], [0.49, 0.85]], 0.014); front('#ffffff', [[0.52, 0.735], [0.62, 0.73], [0.63, 0.83], [0.53, 0.825]], 0.018);
    side('#d98324', [[2.1, 0.72], [2.1, 0.88], [1.92, 0.91], [1.96, 0.78]], 0.014);
    front(BLACK, [[0, 0.36], [0.76, 0.36], [0.74, 0.5], [0.52, 0.5], [0.46, 0.44], [0, 0.44]], 0.014); front(LAMP, [[0.6, 0.395], [0.67, 0.395], [0.69, 0.44], [0.66, 0.485], [0.6, 0.485], [0.575, 0.44]], 0.02);
    // Arka: tavana uzanan stoplar, gri tampon, kapıdaki stepne
    rear(PLASTIC, [[0, 0.33], [0.88, 0.33], [0.88, 0.47], [0, 0.47]]); side(PLASTIC, [[B, 0.32], [-1.74, 0.3], [-1.74, 0.47], [B, 0.47]]); m.box(P, W * 1.8, 0.15, 0.1, 0, 0.56, B - 0.03);
    const lampAt = (y) => { // köşeyi dönen dik stop: [iç, köşe, yan] noktaları
      const lv = [[0.8, [0.7, -2.2], [0.85, -2.185], [0.9, -2.06]], [1.05, [0.68, -2.18], [0.875, -2.145], [0.905, -2.0]], [1.52, [0.585, -2.08], [0.705, -2.02], [0.735, -1.92]]], k = y > 1.05 ? 1 : 0, f = (y - lv[k][0]) / (lv[k + 1][0] - lv[k][0]);
      return [1, 2, 3].map((n) => [lv[k][n][0] + (lv[k + 1][n][0] - lv[k][n][0]) * f, y, lv[k][n][1] + (lv[k + 1][n][1] - lv[k][n][1]) * f]);
    };
    for (const [y0, y1, col] of [[0.8, 0.88, '#d9d2c6'], [0.88, 1.05, 0], [1.05, 1.36, 0], [1.36, 1.52, '#e0912f']]) { const a = lampAt(y0), b = lampAt(y1); m.both((s) => { for (const k of [0, 1]) (col ? m : tail).quad(col || '#fff', ...[a[k], a[k + 1], b[k + 1], b[k]].map(([x, y, z]) => [s * x, y, z])); }); }
    const N = 16, r = 0.34, y = 0.96, x = -0.05, z = B - 0.2; // stepne
    for (let i = 0; i < N; i++) { const a = (i / N) * 2 * Math.PI, b = ((i + 1) / N) * 2 * Math.PI, q = (t, k, zz) => [x + Math.cos(t) * k, y + Math.sin(t) * k, zz]; m.quad(BLACK, q(a, r, B + 0.04), q(b, r, B + 0.04), q(b, r, z + 0.03), q(a, r, z + 0.03)); m.quad(BLACK, q(a, r, z + 0.03), q(b, r, z + 0.03), q(b, r * 0.84, z), q(a, r * 0.84, z)); m.tri(P, q(a, r * 0.84, z - 0.002), q(b, r * 0.84, z - 0.002), [x, y, z - 0.03]); }
    m.box(CHROME, 0.1, 0.08, 0.02, x, y, z - 0.03);
    // Tavan rayları, aynalar
    m.both((s) => { m.bar(BLACK, [s * 0.63, 1.69, 0.1], [s * 0.63, 1.69, -1.8], 0.022); for (const q of [0.08, -0.85, -1.78]) m.box(BLACK, 0.05, 0.09, 0.09, s * 0.63, 1.65, q); m.box(P, 0.21, 0.16, 0.12, s * (W + 0.08), 1.15, 0.72); m.box(BLACK, 0.14, 0.04, 0.07, s * (W - 0.01), 1.08, 0.73); });
  },
};
const PLATES = { golf: ['08 GLF 07', 0.47, 0, 0.56], p2008: ['08 PJ 2008', 0.47, 0, 0.74], crv: ['08 CRV 06', 0.57, 0.5, 0.57] }; // [yazı, ön y, arka x, arka y]
const RIMS = { golf: [5, '#b9bdc0'], p2008: [10, '#a9adb0'], crv: [6, '#c4c7c9'] };

/** { car, body, wheels: [{steer, spin}], tail } döner. Grup merkezi fizikteki gövde merkezidir. */
export function createCarMesh(id) {
  const c = CARS[id], car = new THREE.Group(), body = new THREE.Group(); car.add(body); body.position.y = -RIDE;
  const m = new Mesher(), t = new Mesher(); BUILD[id](m, t, c, c.color); body.add(m.mesh());
  const tail = new THREE.MeshBasicMaterial({ color: '#7a1512', side: THREE.DoubleSide }), tm = t.mesh(); tm.material = tail; tm.castShadow = false; body.add(tm);
  const [text, fy, rx, ry] = PLATES[id], pm = new THREE.MeshLambertMaterial({ map: plateTexture(text) }), pg = new THREE.PlaneGeometry(0.5, 0.11);
  const front = new THREE.Mesh(pg, pm), rear = new THREE.Mesh(pg, pm); front.position.set(0, fy, c.length / 2 + (id === 'crv' ? 0.066 : 0.03)); rear.position.set(rx, ry, -c.length / 2 + (id === 'crv' ? 0.02 : -0.024)); rear.rotation.y = Math.PI; body.add(front, rear);

  if (m.solid) { front.position.z = m.depth('front', 0.2, fy) + 0.03; rear.position.z = m.depth('rear', 0.25, ry) - (id === 'crv' ? 0.1 : 0.02); }

  const R = c.wheelRadius, w = c.tyreWidth, wm = new Mesher(), [spokes, rim] = RIMS[id], N = 16;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * Math.PI, b = ((i + 1) / N) * 2 * Math.PI, q = (x, r, k) => [x, Math.sin(k) * r, Math.cos(k) * r];
    wm.quad(BLACK, q(-w / 2, R, a), q(-w / 2, R, b), q(w / 2, R, b), q(w / 2, R, a));
    wm.both((s) => { wm.quad('#232526', q((s * w) / 2, R, a), q((s * w) / 2, R, b), q(s * (w / 2 + 0.004), R * 0.7, b), q(s * (w / 2 + 0.004), R * 0.7, a)); wm.quad(rim, q(s * (w / 2 + 0.006), R * 0.71, a), q(s * (w / 2 + 0.006), R * 0.71, b), q(s * (w / 2 - 0.004), R * 0.63, b), q(s * (w / 2 - 0.004), R * 0.63, a)); wm.tri('#33373a', q(s * (w / 2 - 0.03), R * 0.64, a), q(s * (w / 2 - 0.03), R * 0.64, b), [s * (w / 2 - 0.03), 0, 0]); });
  }
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 2 * Math.PI, e = 0.42 / spokes, q = (x, r, k) => [x, Math.sin(k) * r, Math.cos(k) * r]; wm.both((s) => wm.quad(rim, q(s * (w / 2 + 0.004), R * 0.1, a - 0.8), q(s * (w / 2 + 0.004), R * 0.66, a - e), q(s * (w / 2 + 0.004), R * 0.66, a + e), q(s * (w / 2 + 0.004), R * 0.1, a + 0.8))); }
  const wheel = wm.mesh();
  const wheels = [0, 1, 2, 3].map(() => { const steer = new THREE.Group(), spin = new THREE.Group(); steer.add(spin); spin.add(wheel.clone()); car.add(steer); return { steer, spin }; });
  return { car, body, wheels, tail };
}
