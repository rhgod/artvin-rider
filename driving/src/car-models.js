// Üç aracın low poly modelleri. Gövde, arkadan öne kesitlerden örülür; yükseklikler zeminden ölçülür.
// Kesit: [z, alt, omuz, üst, yarı genişlik]. Bütün parçalar renk başına tek ağda birleşir.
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
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = true; return m;
  }
}

/** Alt gövde: kesitleri birbirine örer; tekerlek yuvaları alttan oyulur. */
function hull(m, c, paint, lower, st, r) {
  const Y = c.wheelRadius, cuts = [], centers = [c.wheelbase / 2, -c.wheelbase / 2];
  for (const z0 of centers) { for (let k = 0; k <= 8; k++) cuts.push(z0 + r * Math.cos((Math.PI * k) / 8)); cuts.push(z0 + r + 0.001, z0 - r - 0.001); }
  const zs = [...st.map((q) => q[0]), ...cuts].sort((a, b) => a - b);
  const ring = (z) => {
    let i = 1; while (i < st.length - 1 && st[i][0] < z) i++;
    const A = st[i - 1], B = st[i], f = (z - A[0]) / (B[0] - A[0]), [y0, ys, yt, w] = [1, 2, 3, 4].map((k) => A[k] + (B[k] - A[k]) * f);
    let arch = 0; for (const z0 of centers) { const d = Math.abs(z - z0); if (d <= r + 1e-6) arch = Y + Math.sqrt(Math.max(0, r * r - d * d)); }
    const up = (y) => Math.max(y, arch);
    return [[arch ? w : w * 0.9, up(y0), z], [w, up(y0 + 0.11), z], [w, up(y0 + 0.24), z], [w, up(ys - 0.12), z], [w * 0.955, ys, z], [w * 0.72, yt, z], [0, yt + 0.012, z]];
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
  golf(m, tail, c, P) {
    const W = c.width / 2, L = c.length / 2;
    const st = [
      [-L, 0.3, 0.92, 0.95, W * 0.86], [-L + 0.1, 0.24, 0.93, 0.98, W * 0.94], [-1.5, 0.2, 0.95, 1.0, W], [-0.6, 0.17, 0.94, 0.97, W], [0.55, 0.17, 0.92, 0.96, W],
      [0.95, 0.18, 0.9, 0.95, W], [1.55, 0.2, 0.87, 0.91, W * 0.985], [L - 0.22, 0.22, 0.82, 0.86, W * 0.94], [L, 0.28, 0.76, 0.79, W * 0.8]];
    hull(m, c, P, P, st, 0.365);
    cabin(m, P, { side: [[0.98, 0.95], [0.2, 1.4], [-1.5, 1.37], [-1.98, 0.98]], wb: W * 0.93, wt: W * 0.7, belt: 0.94, pillars: [[-0.18, -0.2, 0.045]], rearPillar: [-1.2, -1.02] });
    m.box(P, 1.15, 0.025, 0.2, 0, 1.415, -1.56); // tavan spoyleri
    m.both((s) => m.quad('#d9d9d5', [s * (W + 0.004), 0.7, 1.45], [s * (W + 0.004), 0.715, 1.45], [s * (W + 0.004), 0.75, -1.75], [s * (W + 0.004), 0.735, -1.75])); // keskin yan çizgi
    // Ön: ince ızgara, uzun farlar
    m.box(BLACK, 0.98, 0.085, 0.03, 0, 0.65, L + 0.002); m.box(CHROME, 0.98, 0.014, 0.034, 0, 0.612, L + 0.004); m.box(CHROME, 0.12, 0.11, 0.02, 0, 0.66, L + 0.02);
    m.both((s) => { lamp(m, BLACK, s, [st.at(-1), st.at(-2)], 0.48, [0.6, 0.7], [0.6, 0.715], [0.64, 0.745], 0.95, 0.012); lamp(m, LAMP, s, [st.at(-1), st.at(-2)], 0.53, [0.62, 0.685], [0.62, 0.7], [0.66, 0.725], 0.7, 0.02); m.box(BLACK, 0.3, 0.1, 0.03, s * 0.56, 0.36, L - 0.02); });
    m.box(BLACK, 0.86, 0.14, 0.03, 0, 0.38, L - 0.004);
    // Arka
    m.box(BLACK, 1.1, 0.12, 0.03, 0, 0.35, -L + 0.006); m.box(CHROME, 0.13, 0.12, 0.02, 0, 0.8, -L - 0.014);
    m.both((s) => { lamp(tail, '#fff', s, st, 0.42, [0.73, 0.85], [0.7, 0.86], [0.76, 0.87], 1.6, 0.014); m.quad(P, [s * 0.42, 0.785, -L - 0.018], [s * 0.6, 0.785, -L - 0.018], [s * 0.6, 0.8, -L - 0.018], [s * 0.42, 0.8, -L - 0.018]); m.box(STEEL, 0.1, 0.04, 0.05, s * 0.55, 0.29, -L); });
    m.both((s) => { m.box(P, 0.17, 0.11, 0.1, s * (W + 0.06), 1.0, 0.72); m.box(BLACK, 0.12, 0.03, 0.06, s * (W - 0.02), 0.95, 0.74); });
  },
  p2008(m, tail, c, P) {
    const W = c.width / 2, L = c.length / 2;
    const st = [
      [-L, 0.36, 0.99, 1.02, W * 0.86], [-L + 0.12, 0.27, 1.0, 1.04, W * 0.95], [-1.4, 0.22, 1.02, 1.05, W], [-0.5, 0.2, 1.0, 1.03, W], [0.5, 0.2, 0.98, 1.02, W],
      [0.85, 0.21, 0.97, 1.03, W], [1.45, 0.23, 0.95, 1.0, W * 0.985], [L - 0.26, 0.25, 0.9, 0.95, W * 0.95], [L, 0.32, 0.82, 0.87, W * 0.8]];
    hull(m, c, P, PLASTIC, st, 0.37);
    const roof = cabin(m, P, { side: [[0.92, 1.02], [0.18, 1.46], [-1.62, 1.44], [-1.92, 1.03]], wb: W * 0.93, wt: W * 0.72, belt: 1.0, pillars: [[-0.2, -0.22, 0.05], [-1.12, -1.1, 0.045]], rearPillar: [-1.55, -1.4] });
    // Arkada yükselen tavan ve gümüş raylar
    m.box(P, W * 1.22, 0.045, 0.95, 0, roof + 0.02, -1.08); m.box(P, 1.1, 0.03, 0.2, 0, 1.475, -1.7);
    m.both((s) => { m.bar('#b9bec0', [s * W * 0.66, roof + 0.02, 0.05], [s * W * 0.66, roof + 0.075, -0.55], 0.022); m.bar('#b9bec0', [s * W * 0.66, roof + 0.075, -0.55], [s * W * 0.66, roof + 0.07, -1.55], 0.022); });
    arches(m, c, PLASTIC, 0.37, 0.008);
    m.both((s) => m.box(PLASTIC, 0.02, 0.13, 1.72, s * (W + 0.004), 0.42, 0));
    // Ön: çerçeveli ızgara ve geriye uzanan farlar
    m.face(CHROME, [[-0.46, 0.68, L + 0.012], [0.46, 0.68, L + 0.012], [0.38, 0.45, L + 0.014], [-0.38, 0.45, L + 0.014]]); m.face(BLACK, [[-0.42, 0.66, L + 0.018], [0.42, 0.66, L + 0.018], [0.35, 0.47, L + 0.02], [-0.35, 0.47, L + 0.02]]);
    for (const y of [0.52, 0.565, 0.61]) m.box('#6d7276', 0.72, 0.01, 0.012, 0, y, L + 0.022);
    m.box(CHROME, 0.1, 0.12, 0.02, 0, 0.585, L + 0.03);
    m.both((s) => { lamp(m, BLACK, s, [st.at(-1), st.at(-2)], 0.46, [0.66, 0.73], [0.65, 0.79], [0.75, 0.86], 1.15, 0.012); lamp(m, LAMP, s, [st.at(-1), st.at(-2)], 0.52, [0.675, 0.725], [0.67, 0.775], [0.755, 0.84], 0.85, 0.02); m.box(PLASTIC, 0.26, 0.13, 0.04, s * 0.6, 0.42, L - 0.03); m.box(LAMP, 0.1, 0.05, 0.03, s * 0.6, 0.42, L - 0.005); });
    m.box('#b9bec0', 0.7, 0.05, 0.05, 0, 0.32, L);
    // Arka: üç pençeli lamba
    m.box(PLASTIC, 1.3, 0.22, 0.03, 0, 0.46, -L - 0.004); m.box('#b9bec0', 0.6, 0.05, 0.03, 0, 0.37, -L - 0.016); m.box(CHROME, 0.1, 0.11, 0.02, 0, 0.86, -L - 0.012);
    m.both((s) => { lamp(m, BLACK, s, st, 0.42, [0.72, 0.9], [0.7, 0.92], [0.78, 0.94], 1.5, 0.012); for (const k of [0, 1, 2]) { const a = s * (0.47 + k * 0.095); tail.quad('#fff', [a, 0.735, -L - 0.022], [a + s * 0.045, 0.735, -L - 0.022], [a + s * 0.085, 0.89, -L - 0.022], [a + s * 0.03, 0.89, -L - 0.022]); } lamp(tail, '#fff', s, st, 0.72, [0.73, 0.89], [0.73, 0.9], [0.8, 0.915], 1.2, 0.02); });
    m.both((s) => { m.box(P, 0.17, 0.13, 0.11, s * (W + 0.06), 1.08, 0.66); m.box(BLACK, 0.12, 0.03, 0.06, s * (W - 0.02), 1.02, 0.68); });
  },
  crv(m, tail, c, P) {
    const W = c.width / 2, L = c.length / 2, GREY = '#4a4e52';
    const st = [
      [-L + 0.12, 0.4, 0.98, 1.0, W * 0.93], [-L + 0.2, 0.32, 1.04, 1.06, W * 0.98], [-1.4, 0.26, 1.06, 1.09, W], [-0.5, 0.25, 1.05, 1.08, W], [0.5, 0.25, 1.03, 1.07, W],
      [0.88, 0.25, 1.02, 1.08, W], [1.55, 0.27, 1.01, 1.06, W * 0.99], [L - 0.24, 0.3, 0.97, 1.02, W * 0.96], [L, 0.36, 0.91, 0.96, W * 0.85]];
    hull(m, c, P, GREY, st, 0.395);
    const roof = cabin(m, P, { side: [[0.95, 1.07], [0.28, 1.6], [-1.98, 1.59], [-2.12, 1.06]], wb: W * 0.94, wt: W * 0.8, belt: 1.05, pillars: [[-0.1, -0.12, 0.05], [-1.02, -1.04, 0.05]], rearPillar: [-1.86, -1.84] });
    m.both((s) => { m.bar(BLACK, [s * W * 0.74, roof + 0.05, 0.05], [s * W * 0.74, roof + 0.05, -1.8], 0.024); for (const z of [0.05, -0.85, -1.8]) m.box(BLACK, 0.05, 0.06, 0.08, s * W * 0.74, roof + 0.02, z); });
    arches(m, c, GREY, 0.395, 0.01);
    m.both((s) => m.box(GREY, 0.024, 0.12, 1.72, s * (W + 0.006), 0.56, 0));
    // Ön: iki çubuklu ızgara, dik ve büyük farlar, gri tampon
    m.box(GREY, W * 1.76, 0.2, 0.1, 0, 0.5, L - 0.005); m.box(BLACK, 0.84, 0.13, 0.03, 0, 0.755, L + 0.004); m.box(CHROME, 0.86, 0.022, 0.04, 0, 0.75, L + 0.008); m.box(CHROME, 0.13, 0.1, 0.02, 0, 0.75, L + 0.028);
    m.both((s) => { lamp(m, BLACK, s, [st.at(-1), st.at(-2)], 0.43, [0.67, 0.84], [0.66, 0.87], [0.7, 0.9], 1.1, 0.012); lamp(m, LAMP, s, [st.at(-1), st.at(-2)], 0.46, [0.69, 0.82], [0.685, 0.85], [0.72, 0.87], 0.6, 0.02); lamp(m, '#d98324', s, [st.at(-1), st.at(-2)], 0.7, [0.69, 0.74], [0.69, 0.74], [0.74, 0.86], 1, 0.016); m.box(LAMP, 0.15, 0.07, 0.03, s * 0.58, 0.47, L + 0.045); });
    m.box(BLACK, 0.8, 0.09, 0.04, 0, 0.47, L + 0.04);
    // Arka: tavana uzanan lambalar ve kapıdaki stepne
    const B = -L + 0.12;
    m.box(GREY, W * 1.84, 0.2, 0.14, 0, 0.55, B - 0.02);
    m.both((s) => tail.face('#fff', [[s * 0.8, 0.86, B - 0.012], [s * 0.875, 0.88, B + 0.05], [s * 0.865, 1.08, B + 0.07], [s * 0.74, 1.5, B + 0.09], [s * 0.66, 1.5, B + 0.06], [s * 0.735, 1.06, B - 0.006]]));
    const N = 14, r = 0.335, y = 0.98, x = -0.06, z = B - 0.2; // stepne kılıfı
    for (let i = 0; i < N; i++) { const a = (i / N) * 2 * Math.PI, b = ((i + 1) / N) * 2 * Math.PI, q = (t, k, zz) => [x + Math.cos(t) * k, y + Math.sin(t) * k, zz]; m.quad(BLACK, q(a, r, B), q(b, r, B), q(b, r, z), q(a, r, z)); m.quad(BLACK, q(a, r, z), q(b, r, z), q(b, r * 0.8, z - 0.02), q(a, r * 0.8, z - 0.02)); m.tri(PLASTIC, q(a, r * 0.8, z - 0.02), q(b, r * 0.8, z - 0.02), [x, y, z - 0.025]); }
    m.both((s) => { m.box(P, 0.19, 0.17, 0.12, s * (W + 0.07), 1.14, 0.68); m.box(BLACK, 0.12, 0.04, 0.06, s * (W - 0.02), 1.08, 0.7); });
  },
};
const PLATES = { golf: ['08 GLF 07', 0.42, 0, 0.6], p2008: ['08 PJ 2008', 0.36, 0, 0.6], crv: ['08 CRV 06', 0.42, 0.52, 0.74] }; // [yazı, ön y, arka x, arka y]
const RIMS = { golf: [5, '#b9bdc0'], p2008: [8, '#a9adb0'], crv: [6, '#c4c7c9'] };

/** { car, body, wheels: [{steer, spin}], tail } döner. Grup merkezi fizikteki gövde merkezidir. */
export function createCarMesh(id) {
  const c = CARS[id], car = new THREE.Group(), body = new THREE.Group(); car.add(body); body.position.y = -RIDE;
  const m = new Mesher(), t = new Mesher(); BUILD[id](m, t, c, c.color); body.add(m.mesh());
  const tail = new THREE.MeshBasicMaterial({ color: '#7a1512', side: THREE.DoubleSide }), tm = t.mesh(); tm.material = tail; tm.castShadow = false; body.add(tm);
  const [text, fy, rx, ry] = PLATES[id], pm = new THREE.MeshLambertMaterial({ map: plateTexture(text) }), pg = new THREE.PlaneGeometry(0.5, 0.11);
  const front = new THREE.Mesh(pg, pm), rear = new THREE.Mesh(pg, pm); front.position.set(0, fy, c.length / 2 + (id === 'crv' ? 0.066 : 0.03)); rear.position.set(rx, ry, -c.length / 2 + (id === 'crv' ? 0.02 : -0.024)); rear.rotation.y = Math.PI; body.add(front, rear);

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
