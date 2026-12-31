// Oyuncunun low poly karakteri. Dışarıdan model ya da kaplama kullanılmaz; bütün biçim ve renkler buradadır.
// Eksenler araçlarla aynı: +Z ileri, +X sol, y = 0 ayak tabanı. Boy 1,78 m.
import * as THREE from 'three';
import { createGait } from './gait.js';

const SKIN = '#d6a07f', SKIN2 = '#c88f70', EAR = '#cf8a6e', HAIR = '#211a16', HAIR2 = '#2c231d', THIN = '#4d382d', THIN2 = '#5f4536', BROW = '#1e1714', BEARD = '#6a4c3b', BEARD2 = '#5d4233', BEARD3 = '#4e3a2f', LIP = '#b9695c', WHITE = '#f4f2ea', BLACK = '#1c1d20';

/** Kıyafetler. Yeni bir tane eklemek için buraya satır eklemek yeter. */
export const OUTFITS = {
  tisort: { name: 'Tişört', top: '#f3f0e6', trim: '#d9682a', print: '#d9682a', sleeve: 'short', legs: 'shorts', bottom: '#6d8cab', cuff: '#9db4c8', shoe: '#f2f1ec', sole: '#b98f63', accent: '#a9c2b4', sock: '#ffffff', loose: 1.05 },
  kapuson: { name: 'Kapüşonlu', top: '#1d4437', trim: '#173a2f', sleeve: 'long', legs: 'shorts', bottom: '#202226', cuff: '#202226', shoe: '#f2f1ec', sole: '#e4e1d6', accent: '#26282b', sock: '#ffffff', hood: true, bag: true, loose: 1.16 },
  takim: { name: 'Takım elbise', top: '#1e1f24', trim: '#1e1f24', sleeve: 'long', legs: 'long', bottom: '#1b1c20', shoe: '#151517', sole: '#0f0f10', accent: '#151517', sock: '#151517', suit: true, loose: 1.06 },
};
export const DEFAULT_OUTFIT = 'tisort';

// Telefonlu duruşlar, bel kemiğine göre (+x sol, sağ omuz x = -0.19). at: avucun yeri, elbow: dirseğin baktığı yön,
// fingers: parmakların gösterdiği yön (yoksa ön kol neyse o), palm: avucun baktığı yön, head: başın öne ve yana eğilmesi
const POSES = {
  hold: { at: [-0.085, 0.2, 0.25], elbow: [-0.5, -0.5, -0.8], palm: [0.15, 1, -0.35], head: [0.3, 0] },
  ear: { at: [-0.15, 0.595, 0.03], elbow: [-0.3, -0.4, 1], palm: [1, 0, 0.12], head: [0.04, 0.1] },
};
const HAND = 0.3; // dirsekten avucun ortasına

const HIP = 0.92, THIGH = 0.42, SHIN = 0.42, ANKLE = 0.08, UPPER = 0.285, FORE = 0.25;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise = (i, j) => { const s = Math.sin(i * 12.99 + j * 78.23) * 43758.55; return s - Math.floor(s); };

/** Tek kemiğin ağı: üçgenler ve köşe renkleri */
class Part {
  constructor() { this.p = []; this.c = []; this.tint = new THREE.Color(); }
  tri(color, ...pts) { this.tint.set(color); for (const v of pts) { this.p.push(...v); this.c.push(this.tint.r, this.tint.g, this.tint.b); } }
  quad(color, a, b, c, d) { this.tri(color, a, b, c); this.tri(color, a, c, d); }
  /** Dışbükey çokgeni z yönünde kalınlaştırır; pts: [x, y, z] ön yüz */
  slab(color, pts, depth) {
    const back = pts.map(([x, y, z]) => [x, y, z - depth]);
    for (let i = 1; i < pts.length - 1; i++) this.tri(color, pts[0], pts[i], pts[i + 1]);
    pts.forEach((a, i) => { const j = (i + 1) % pts.length; this.quad(color, a, pts[j], back[j], back[i]); });
  }
  box(color, w, h, d, x, y, z) { this.slab(color, [[x - w / 2, y - h / 2, z + d / 2], [x + w / 2, y - h / 2, z + d / 2], [x + w / 2, y + h / 2, z + d / 2], [x - w / 2, y + h / 2, z + d / 2]], d); const b = z - d / 2; this.quad(color, [x + w / 2, y - h / 2, b], [x - w / 2, y - h / 2, b], [x - w / 2, y + h / 2, b], [x + w / 2, y + h / 2, b]); }
  /** Kesitlerden örülen gövde. Kesit: [y, yarı genişlik, ön, arka, x kayması, z kayması]; color renk ya da (açı, y) => renk | null; puff: [dışa, yukarı] kaydırma; lo, hi: açıya göre alt ve üst sınır (saç, sakal) */
  loft(sections, color, { n = 10, square = 2.3, puff, caps = true, lo, hi } = {}) {
    const col = typeof color === 'function' ? color : () => color, e = 2 / square, bend = (v) => Math.sign(v) * Math.abs(v) ** e;
    const at = (y) => { const j = Math.max(1, sections.findIndex((q) => q[0] >= y)), a = sections[j - 1], b = sections[j], t = (y - a[0]) / (b[0] - a[0] || 1); return a.map((v, q) => v + (b[q] - v) * t); };
    const ring = sections.map((section, k) => Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) / n) * Math.PI * 2, side = a > Math.PI ? a - 2 * Math.PI : a, edge = Math.min(Math.max(section[0], lo?.(side) ?? -9), hi?.(side) ?? 9);
      const [y, w, f, b, ox = 0, oz = 0] = edge === section[0] ? section : at(edge), s = bend(Math.sin(a)), c = bend(Math.cos(a)), [o, up] = puff?.(side, y, i, k) ?? [0, 0];
      return [ox + s * (w + o), y + up, oz + (c > 0 ? c * (f + o) : c * (b + o))];
    }));
    for (let k = 0; k < ring.length - 1; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; let a = ((i + 1) / n) * Math.PI * 2; if (a > Math.PI) a -= 2 * Math.PI;
      const q = col(a, (sections[k][0] + sections[k + 1][0]) / 2, i, k); if (q && Math.abs(ring[k][i][1] - ring[k + 1][i][1]) + Math.abs(ring[k][j][1] - ring[k + 1][j][1]) > 1e-6) this.quad(q, ring[k][i], ring[k][j], ring[k + 1][j], ring[k + 1][i]);
    }
    if (caps) for (const [r, k] of [[ring[0], 0], [ring.at(-1), sections.length - 1]]) { const q = col(Math.PI, sections[k][0], 0, k); if (!q) continue; for (let i = 1; i < n - 1; i++) this.tri(q, r[0], r[i], r[i + 1]); }
    return this;
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.castShadow = true; return m;
  }
}

// Baş: çeneden tepeye kesitler. y = 0 çene altı.
const HEAD = [[0, 0.04, 0.082, -0.005], [0.018, 0.058, 0.098, 0.03], [0.045, 0.071, 0.104, 0.065], [0.08, 0.08, 0.105, 0.088], [0.115, 0.086, 0.104, 0.102], [0.15, 0.089, 0.1, 0.11], [0.178, 0.09, 0.104, 0.114], [0.21, 0.089, 0.1, 0.114], [0.24, 0.084, 0.09, 0.108], [0.265, 0.072, 0.072, 0.094], [0.284, 0.05, 0.046, 0.068], [0.293, 0.022, 0.018, 0.034]];
/** Kesitleri sıklaştırır; saç ve sakal sınırı düzgün çıksın */
const dense = (list, step) => { const o = []; for (let i = 0; i < list.length - 1; i++) { const a = list[i], b = list[i + 1], m = Math.max(1, Math.round((b[0] - a[0]) / step)); for (let k = 0; k < m; k++) o.push(a.map((v, q) => v + ((b[q] - v) * k) / m)); } o.push(list.at(-1)); return o; };
const faceZ = (x, y) => { const s = HEAD.findIndex((h) => h[0] >= y), a = HEAD[Math.max(0, s - 1)], b = HEAD[s], t = (y - a[0]) / (b[0] - a[0] || 1), w = a[1] + (b[1] - a[1]) * t, f = a[2] + (b[2] - a[2]) * t; return f * Math.max(0, 1 - (Math.abs(x) / w) ** 2.3) ** (1 / 2.3); };
const DEG = Math.PI / 180;
/** Saç çizgisi: alın yüksek, şakaklar geriye açılmış, ortada dar bir dil kalır; yanlarda kulağın üstüne, arkada enseye iner. */
const hairline = (a) => { const d = Math.abs(a) / DEG; return d < 48 ? 0.268 + 0.0165 * smooth(6, 30, d) : d < 74 ? 0.2845 - 0.1045 * smooth(48, 74, d) : d < 104 ? 0.18 - 0.055 * smooth(72, 90, d) : 0.125 - 0.085 * smooth(104, 135, d); };
/** Sakalın üst sınırı: ağız çevresinden favoriye yükselir. */
const beardline = (a) => { const d = Math.abs(a) / DEG; return 0.064 + 0.024 * smooth(24, 52, d) + 0.08 * smooth(62, 84, d); };

function head(outfit, glasses) {
  const m = new Part(), n = 28, rows = dense(HEAD, 0.011);
  m.loft([[-0.075, 0.053, 0.05, 0.056], [0.03, 0.053, 0.05, 0.06]], SKIN2, { n: 8 }); // boyun
  m.loft(rows, (a, y) => (y < 0.02 ? SKIN2 : SKIN), { n });
  m.loft(rows, (a, y, i) => { const d = Math.abs(a) / DEG; return d > 98 ? null : y < 0.042 || (d < 26 && y < 0.06) ? BEARD3 : noise(i, Math.round(y * 90)) > 0.5 ? BEARD : BEARD2; }, { n, hi: beardline, caps: false, puff: () => [0.0022, 0] });
  // Saç: başın üstünde, sınırda incelip tepede hacimlenen dalgalı kabuk
  const edge = (a, y) => Math.max(0, y - hairline(a) + 0.002);
  m.loft(rows, (a, y, i, k) => { const bare = smooth(0.255, 0.288, y) * (Math.abs(a) < 2 ? 1 : 0.55); return noise(i, k + 40) < bare * 0.75 ? (noise(k, i) > 0.5 ? THIN : THIN2) : noise(i, k) > 0.45 ? HAIR : HAIR2; }, { n, lo: hairline, puff: (a, y, i, k) => {
    const e = edge(a, y), wave = y > 0.235 ? noise(i >> 1, k) - 0.5 : 0;
    return [Math.min(0.0085 + 0.006 * smooth(0.19, 0.235, y), 0.0015 + e * 0.8) + wave * 0.006, Math.min(0.011 * smooth(0.225, 0.285, y), e) + wave * 0.008];
  } });
  // Tepede seyrek, dalgalı tutamlar: aralarından saç derisi görünür. [x, y, z, boy, yön, kabarıklık]
  for (const [x, y, z, l, turn, lift] of [[0.004, 0.297, 0.052, 0.05, 0.5, 0.017], [-0.02, 0.299, 0.04, 0.052, -0.35, 0.02], [0.028, 0.298, 0.034, 0.05, 0.9, 0.018], [0.002, 0.303, 0.022, 0.056, 0.2, 0.023], [-0.038, 0.294, 0.014, 0.048, -0.9, 0.017], [0.044, 0.291, 0.006, 0.046, 1.2, 0.016], [-0.014, 0.303, -0.006, 0.054, -0.5, 0.02], [0.022, 0.301, -0.016, 0.052, 0.7, 0.018], [-0.036, 0.293, -0.03, 0.046, -1.1, 0.014], [0.004, 0.299, -0.042, 0.05, 0.1, 0.014], [0.036, 0.291, -0.044, 0.044, 1, 0.012]]) {
    const c = Math.cos(turn), n = Math.sin(turn), at = (u, v, h) => [x + (u * n + v * c) * l, y + h, z + (u * c - v * n) * l]; // u: tutam boyunca, v: enine
    const A = at(-0.7, 0, -0.008), L = at(-0.05, 0.3, -0.004), R = at(-0.05, -0.3, -0.004), T = at(0, 0, lift * 1.4), B = at(0.55, 0.12, lift * 1.15), E = at(0.85, -0.1, lift * 0.35);
    for (const [q, t] of [[HAIR, [A, L, T]], [HAIR2, [A, T, R]], [HAIR2, [T, L, B]], [HAIR, [T, B, R]], [HAIR, [L, E, B]], [HAIR2, [B, E, R]], [HAIR, [L, R, E]]]) m.tri(q, ...t);
  }
  for (const s of [1, -1]) {
    // Kulak: hafif kepçe
    const ear = [[0.086, 0.118, 0.006], [0.094, 0.112, -0.006], [0.108, 0.13, -0.016], [0.113, 0.158, -0.022], [0.106, 0.176, -0.018], [0.088, 0.172, 0.002]].map(([x, y, z]) => [x * s, y, z]);
    for (let i = 1; i < ear.length - 1; i++) { m.tri(EAR, ear[0], ear[i], ear[i + 1]); m.tri(SKIN2, ...[0, i, i + 1].map((k) => [ear[k][0] - s * 0.003, ear[k][1], ear[k][2] - 0.006])); }
    // Göz: ak, kahverengi iris, koyu üst kirpik
    const X = 0.0365 * s, Y = 0.149, z = faceZ(0.036, Y) + 0.0015;
    m.slab('#eee8df', [[X - 0.0195, Y, z + 0.001], [X - 0.01, Y - 0.0085, z + 0.003], [X + 0.01, Y - 0.0085, z + 0.003], [X + 0.0195, Y, z + 0.001], [X + 0.0105, Y + 0.0075, z + 0.003], [X - 0.0105, Y + 0.0075, z + 0.003]], 0.01);
    m.box('#4a2f1f', 0.0155, 0.016, 0.004, X, Y - 0.0005, z + 0.0035); m.box('#120d0b', 0.0075, 0.0085, 0.004, X, Y, z + 0.0046);
    m.box('#2a1c16', 0.041, 0.004, 0.008, X, Y + 0.0085, z + 0.002); m.box(SKIN2, 0.04, 0.006, 0.008, X, Y + 0.0135, z - 0.001);
    // Kalın kaş: burna yakın ucu kalın ve biraz aşağıda, kuyruğu incelir
    const b = [[0.012, 0.1665], [0.034, 0.1735], [0.066, 0.167], [0.063, 0.1765], [0.042, 0.189], [0.0125, 0.1815]].map(([x, y]) => [x * s, y, faceZ(x, y) + 0.0075]);
    m.slab(BROW, s > 0 ? b : b.reverse(), 0.012);
    // Bıyık: ortadan yana genişleyip aşağı kıvrılır
    for (const poly of [[[0, 0.0785], [0.024, 0.0765], [0.029, 0.0925], [0.012, 0.0995], [0, 0.097]], [[0.024, 0.0765], [0.046, 0.0735], [0.051, 0.0785], [0.029, 0.0925]]]) { const p = poly.map(([x, y]) => [x * s, y, faceZ(x, y) + 0.0125 - x * 0.09]); m.slab(BROW, s > 0 ? p : p.reverse(), 0.016); }
    // Burun kanadı
    const wing = [[0.004, 0.1, 0.02], [0.0195, 0.103, 0.006], [0.0175, 0.117, 0.006], [0.006, 0.122, 0.022]].map(([x, y, d]) => [x * s, y, 0.1 + d]); m.slab(SKIN2, s > 0 ? wing : wing.reverse(), 0.02);
  }
  // Burun: düz ve belirgin sırt
  { const T = [0, 0.111, 0.139], A = [0, 0.168, 0.106], L = [0.0165, 0.106, 0.104], R = [-0.0165, 0.106, 0.104], U = [0, 0.1, 0.122], bl = [0.009, 0.165, 0.099], br = [-0.009, 0.165, 0.099];
    m.quad(SKIN, bl, L, T, A); m.quad(SKIN, A, T, R, br); m.tri(SKIN2, L, U, T); m.tri(SKIN2, T, U, R); m.tri(SKIN2, L, R, U); }
  m.slab(LIP, [[-0.02, 0.0685, 0.112], [-0.012, 0.064, 0.114], [0.012, 0.064, 0.114], [0.02, 0.0685, 0.112], [0.026, 0.0755, 0.108], [-0.026, 0.0755, 0.108]], 0.012); m.box(BEARD2, 0.03, 0.02, 0.01, 0, 0.046, 0.105);
  if (glasses) {
    const z = 0.121;
    for (const s of [1, -1]) {
      const ring = (r) => Array.from({ length: 10 }, (_, i) => [0.037 * s + Math.cos((i / 10) * 6.283) * r, 0.147 + Math.sin((i / 10) * 6.283) * r * 0.95, z - Math.abs(0.037 + Math.cos((i / 10) * 6.283) * r * s) * 0.12]);
      m.slab('#8b7b52', ring(0.0285), 0.004); m.slab('#15171a', ring(0.0255).map(([x, y, q]) => [x, y, q + 0.0015]), 0.004);
      m.quad('#8b7b52', [0.066 * s, 0.152, 0.112], [0.094 * s, 0.152, 0.02], [0.094 * s, 0.157, 0.02], [0.066 * s, 0.157, 0.112]);
    }
    m.box('#8b7b52', 0.018, 0.004, 0.004, 0, 0.154, z);
  }
  return m;
}

function torso(o) { // y = 0 bel, omuz 0.43
  const m = new Part(), k = o.loose, long = o.suit ? -0.14 : -0.1;
  const body = [[long, 0.176 * k, 0.134 * k, 0.138 * k], [0.04, 0.156 * k, 0.112 * k, 0.108 * k], [0.18, 0.163 * k, 0.116 * k, 0.106], [0.31, 0.182 * (k * 0.5 + 0.5), 0.118, 0.11], [0.395, 0.196, 0.094, 0.098], [0.432, 0.16, 0.074, 0.082], [0.455, 0.105, 0.062, 0.07], [0.47, 0.068, 0.054, 0.062]];
  m.loft(dense(body, 0.05), o.top, { n: 14, square: 2.5 });
  if (!o.suit) m.loft([[0.452, 0.076, 0.064, 0.07], [0.482, 0.064, 0.056, 0.064]], o.trim, { n: 10 }); // yaka
  if (o.print) { // plaka kodu: 08
    const seg = (x, y, w, h) => m.box(o.print, w, h, 0.008, x, y, 0.121 - Math.abs(x) * 0.12);
    for (const x of [0.042, -0.042]) { for (const y of [0.235, 0.329]) seg(x, y, 0.052, 0.015); for (const e of [-1, 1]) seg(x + e * 0.024, 0.282, 0.014, 0.094); }
    seg(0.042, 0.283, 0.052, 0.013);
  }
  if (o.suit) { // V açıklıkta gömlek, üstünde kravat, iki yanında yaka: [y, açıklığın yarısı, z, kravatın yarısı, yakanın eni]
    const V = [[0.085, 0.002, 0.131, 0.002, 0.03], [0.12, 0.012, 0.132, 0.022, 0.045], [0.31, 0.05, 0.13, 0.017, 0.052], [0.4, 0.052, 0.113, 0.013, 0.036], [0.452, 0.05, 0.086, 0.014, 0.026]], TIE = '#7f3a48';
    for (let i = 0; i < V.length - 1; i++) {
      const [y0, w0, z0, t0, l0] = V[i], [y1, w1, z1, t1, l1] = V[i + 1], strip = (c, a0, b0, a1, b1, d, e = d) => m.quad(c, [a0, y0, z0 + d], [b0, y0, z0 + e], [b1, y1, z1 + e], [a1, y1, z1 + d]);
      strip(WHITE, -w0, w0, -w1, w1, 0); strip(TIE, -Math.min(t0, w0), Math.min(t0, w0), -t1, t1, 0.005);
      for (const q of [1, -1]) strip('#292a30', q * w0, q * (w0 + l0), q * w1, q * (w1 + l1), 0.004, -0.012);
    }
    m.box(TIE, 0.034, 0.028, 0.014, 0, 0.448, 0.094); // düğüm
    for (const q of [1, -1]) { const A = [q * 0.006, 0.462, 0.09], B = [q * 0.04, 0.428, 0.104], C = [q * 0.062, 0.462, 0.07], D = [q * 0.05, 0.496, 0.055]; m.quad(WHITE, A, B, C, D); }
    m.loft([[0.45, 0.064, 0.056, 0.066], [0.492, 0.06, 0.055, 0.064]], WHITE, { n: 10 }); for (const y of [0.075, 0.0]) m.box('#0c0c0e', 0.014, 0.014, 0.01, 0.006, y, 0.121);
  }
  if (o.hood) {
    m.loft([[0.4, 0.13, 0.06, 0.13, 0, -0.01], [0.45, 0.125, 0.072, 0.142, 0, -0.012], [0.5, 0.098, 0.05, 0.118, 0, -0.018], [0.515, 0.07, 0.035, 0.08, 0, -0.02]], o.trim, { n: 12 });
    m.slab(o.trim, [[-0.11, -0.03, 0.13], [0.11, -0.03, 0.13], [0.085, 0.09, 0.136], [-0.085, 0.09, 0.136]], 0.012);
    for (const x of [-0.03, 0.03]) m.box('#d8d8d0', 0.006, 0.1, 0.006, x, 0.38, 0.117 - 0.004);
  }
  if (o.bag) { // çapraz askılı küçük çanta
    const strap = [[0.09, 0.45, 0.07], [0.05, 0.36, 0.118], [-0.04, 0.2, 0.139], [-0.12, 0.05, 0.124]];
    for (let i = 0; i < 3; i++) { const [a, b] = [strap[i], strap[i + 1]], e = [0.012, 0.008]; m.slab(BLACK, [[a[0] - e[0], a[1] - e[1], a[2] + 0.006], [a[0] + e[0], a[1] + e[1], a[2] + 0.006], [b[0] + e[0], b[1] + e[1], b[2] + 0.006], [b[0] - e[0], b[1] - e[1], b[2] + 0.006]], 0.008); }
    const back = [[0.09, 0.45, -0.09], [0, 0.26, -0.13], [-0.13, 0.05, -0.12]]; for (let i = 0; i < 2; i++) { const [a, b] = [back[i], back[i + 1]]; m.quad(BLACK, [a[0] - 0.012, a[1], a[2]], [a[0] + 0.012, a[1], a[2]], [b[0] + 0.012, b[1], b[2]], [b[0] - 0.012, b[1], b[2]]); }
    m.box('#3a3d42', 0.125, 0.15, 0.05, -0.135, -0.01, 0.125); m.box('#c9cbc8', 0.095, 0.035, 0.006, -0.135, -0.025, 0.153);
  }
  return m;
}

function pelvis(o) { const m = new Part(); m.loft([[-0.09, 0.15, 0.102, 0.112], [0.0, 0.156, 0.104, 0.112], [0.06, 0.13, 0.085, 0.09]], o.bottom, { n: 12, square: 2.6 }); return m; }

function upperArm(o, s) {
  const m = new Part(), cloth = o.sleeve === 'long' ? 1.12 : 1, r = (v) => v * cloth;
  if (o.sleeve === 'long') { m.loft([[-UPPER - 0.02, r(0.043), r(0.044), r(0.044)], [-0.14, r(0.05), r(0.052), r(0.054)], [-0.02, r(0.058), r(0.062), r(0.064)], [0.025, r(0.05), r(0.054), r(0.056), -0.01 * s], [0.052, r(0.026), r(0.032), r(0.034), -0.022 * s]], o.top, { n: 9 }); return m; }
  m.loft([[-UPPER - 0.015, 0.038, 0.039, 0.039], [-0.13, 0.043, 0.046, 0.046], [-0.05, 0.045, 0.048, 0.048]], SKIN, { n: 8 });
  m.loft([[-0.19, 0.064, 0.066, 0.068], [-0.17, 0.064, 0.066, 0.068]], o.trim, { n: 9 });
  m.loft([[-0.17, 0.063, 0.065, 0.067], [-0.03, 0.062, 0.067, 0.068], [0.02, 0.052, 0.057, 0.059, -0.008 * s], [0.05, 0.028, 0.034, 0.036, -0.022 * s]], o.top, { n: 9 });
  return m;
}
function foreArm(o, s) {
  const m = new Part();
  if (o.sleeve === 'long') { m.loft([[-FORE + 0.005, 0.036, 0.038, 0.038], [-0.05, 0.046, 0.048, 0.048], [0.02, 0.047, 0.048, 0.048]], o.top, { n: 9 }); if (o.suit) m.loft([[-FORE - 0.012, 0.031, 0.034, 0.034], [-FORE + 0.01, 0.031, 0.034, 0.034]], WHITE, { n: 8 }); }
  else m.loft([[-FORE - 0.01, 0.025, 0.029, 0.029], [-0.07, 0.038, 0.04, 0.04], [0.015, 0.037, 0.039, 0.039]], SKIN, { n: 8 });
  // El: avuç ve başparmak
  m.loft([[-FORE - 0.105, 0.016, 0.03, 0.026], [-FORE - 0.06, 0.02, 0.04, 0.036], [-FORE, 0.02, 0.028, 0.028]], SKIN, { n: 7 }); m.box(SKIN2, 0.02, 0.052, 0.02, 0, -FORE - 0.045, 0.046);
  if (s > 0 && !o.suit) { const y = -FORE + (o.sleeve === 'long' ? -0.004 : 0.022); m.loft([[y - 0.011, 0.033, 0.036, 0.036], [y + 0.011, 0.034, 0.037, 0.037]], BLACK, { n: 8 }); m.box('#0d0e10', 0.012, 0.036, 0.036, 0.036, y, 0); m.box('#33414c', 0.004, 0.026, 0.026, 0.0425, y, 0); } // saat
  return m;
}
function thigh(o) {
  const m = new Part();
  if (o.legs === 'long') return m.loft([[-THIGH - 0.02, 0.06, 0.064, 0.064], [-0.2, 0.074, 0.08, 0.082], [0.03, 0.084, 0.098, 0.104]], o.bottom, { n: 10 });
  m.loft([[-THIGH - 0.015, 0.049, 0.054, 0.05], [-0.28, 0.062, 0.066, 0.066]], SKIN, { n: 8 });
  m.loft([[-0.365, 0.086, 0.092, 0.094], [-0.325, 0.086, 0.092, 0.094]], o.cuff, { n: 10 });
  return m.loft([[-0.33, 0.084, 0.09, 0.092], [-0.18, 0.084, 0.092, 0.096], [0.03, 0.083, 0.098, 0.106]], o.bottom, { n: 10 });
}
function shin(o) {
  const m = new Part();
  if (o.legs === 'long') return m.loft([[-SHIN + 0.0, 0.054, 0.062, 0.06], [-0.1, 0.06, 0.064, 0.07], [0.02, 0.06, 0.064, 0.064]], o.bottom, { n: 10 });
  m.loft([[-SHIN + 0.02, 0.032, 0.035, 0.038], [-0.3, 0.037, 0.039, 0.046], [-0.13, 0.049, 0.046, 0.066], [0.015, 0.048, 0.053, 0.05]], SKIN, { n: 8 });
  return m.loft([[-SHIN - 0.01, 0.038, 0.042, 0.044], [-SHIN + (o.hood ? 0.09 : 0.1), 0.041, 0.043, 0.048]], o.sock, { n: 8 });
}
function foot(o, s) { // y = 0 bilek
  const m = new Part(), low = -ANKLE;
  const shape = (y, e, h) => [y, 0.046 + e, 0.17 + e - h, 0.08 + e, 0, 0];
  m.loft([shape(low, 0.004, 0), shape(low + 0.026, 0.004, 0)], o.sole, { n: 12, square: 3 });
  m.loft([shape(low + 0.024, 0, 0), shape(low + 0.05, -0.002, 0.012), shape(low + 0.072, -0.004, 0.085), [0.012 + (o.hood ? 0.045 : 0), 0.044, 0.05, 0.064]], (a, y) => (y > low + 0.05 && Math.abs(a) > 2.5 ? o.accent : o.shoe), { n: 12, square: 2.8 });
  if (!o.suit) for (let i = 0; i < 3; i++) m.box(o.accent, 0.04, 0.007, 0.009, 0, low + 0.066 + i * 0.012, 0.108 - i * 0.026);
  return m;
}

export function createPerson(id = DEFAULT_OUTFIT, glasses = false) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const root = new THREE.Group(), lean = new THREE.Group(), bone = (parent, x, y, z) => { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.order = 'YXZ'; parent.add(b); return b; };
  root.add(lean); const hips = bone(lean, 0, HIP, 0), waist = bone(hips, 0, 0.09, 0), neck = bone(waist, 0, 0.47, 0.008);
  const arm = [1, -1].map((s) => { const up = bone(waist, 0.192 * s, 0.375, -0.004); return { s, up, fore: bone(up, 0, -UPPER, 0) }; });
  const leg = [1, -1].map((s) => { const up = bone(hips, 0.082 * s, 0, 0), low = bone(up, 0, -THIGH, 0); return { s, up, low, foot: bone(low, 0, -SHIN, 0) }; });
  let meshes = [], outfit = id, shades = glasses;
  function dress(next = outfit, g = shades) {
    outfit = OUTFITS[next] ? next : DEFAULT_OUTFIT; shades = g; const o = OUTFITS[outfit];
    for (const m of meshes) { m.removeFromParent(); m.geometry.dispose(); } meshes = [];
    const put = (b, part) => { const m = part.mesh(material); b.add(m); meshes.push(m); return m; };
    put(hips, pelvis(o)); put(waist, torso(o)); const h = put(neck, head(o, shades)); h.position.set(0, 0.052, -0.002); h.scale.set(1.1, 1.06, 1.06);
    for (const a of arm) { put(a.up, upperArm(o, a.s)); put(a.fore, foreArm(o, a.s)); }
    for (const l of leg) { put(l.up, thigh(o)); put(l.low, shin(o)); put(l.foot, foot(o, l.s)); }
  }
  dress();

  // Elindeki telefon (fotoğraf çekerken görünür)
  const mobile = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.15, 0.078), new THREE.MeshLambertMaterial({ color: BLACK }));
  mobile.position.set(0.028, -FORE - 0.07, 0.008); mobile.visible = false; arm[1].fore.add(mobile); // avucun içinde
  const down = new THREE.Vector3(0, -1, 0), want = new THREE.Vector3(), turn = new THREE.Quaternion();

  // --- Telefonlu duruşlar: kol, avuç istenen yere gelecek biçimde dirsekten bükülür ---
  const goal = { at: new THREE.Vector3(), elbow: new THREE.Vector3(), palm: new THREE.Vector3() }, nod = [0, 0];
  const S = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), basis = new THREE.Matrix4(), upQ = new THREE.Quaternion(), foreQ = new THREE.Quaternion();
  let posing = null, weight = 0, fresh = true;
  /** -y ekseni along yönünde, +x ekseni palm'a olabildiğince yakın */
  function orient(q, along, palm) {
    Y.copy(along).negate().normalize(); X.copy(palm).addScaledVector(Y, -palm.dot(Y)).normalize(); Z.crossVectors(X, Y);
    return q.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  }
  function reach(dt) {
    const to = POSES[posing];
    weight += ((to ? 1 : 0) - weight) * (1 - Math.exp(-11 * dt));
    if (to) { // duruştan duruşa da yumuşak geçer
      const k = fresh ? 1 : 1 - Math.exp(-10 * dt); fresh = false;
      for (const key of ['at', 'elbow', 'palm']) goal[key].lerp(want.fromArray(to[key]), k);
      for (let i = 0; i < 2; i++) nod[i] += (to.head[i] - nod[i]) * k;
    }
    if (weight < 0.01) { fresh = true; return; }
    const { up, fore } = arm[1];
    S.copy(up.position); U.copy(goal.at).sub(S);
    const d = Math.min(UPPER + HAND - 0.002, Math.max(Math.abs(UPPER - HAND) + 0.002, U.length())); U.normalize();
    const cos = (UPPER * UPPER + d * d - HAND * HAND) / (2 * UPPER * d);
    P.copy(goal.elbow).addScaledVector(U, -goal.elbow.dot(U)).normalize();
    E.copy(S).addScaledVector(U, UPPER * cos).addScaledVector(P, UPPER * Math.sqrt(1 - cos * cos));
    F.copy(S).addScaledVector(U, d).sub(E).normalize();
    orient(upQ, want.copy(E).sub(S), goal.palm); orient(foreQ, F, goal.palm);
    foreQ.premultiply(turn.copy(upQ).invert());
    up.quaternion.slerp(upQ, weight); fore.quaternion.slerp(foreQ, weight);
    neck.rotation.x += nod[0] * weight; neck.rotation.z += nod[1] * weight;
  }

  const gait = createGait({ root, lean, hips, waist, neck, arm, leg }, { HIP, THIGH, SHIN, ANKLE });
  return {
    group: root, dress, get outfit() { return outfit; }, get glasses() { return shades; },
    /** Her karede; state için gait.js'e bak. true: bir ayak yere bastı */
    update(dt, state) { const step = gait(dt, state); reach(dt); mobile.visible = !!posing || weight > 0.4; return step; },
    /** Telefonlu duruş: 'hold' göğüs hizasında bakar, 'ear' kulağında, null telefonu cebine koyar. Geçişi update yapar */
    pose(name) { posing = name; },
    /** Telefonu o an bırakır (arabaya binerken) */
    drop() { posing = null; weight = 0; fresh = true; mobile.visible = false; },
    /** Sağ kolu dünyadaki bir noktaya uzatır, istenirse başı da oraya çevirir. update'ten sonra çağrılır; k: 0..1 ne kadar kalktığı */
    aim(target, k = 1, lookAt = null) {
      const { up, fore } = arm[1]; root.updateMatrixWorld(true); mobile.visible = true;
      waist.worldToLocal(want.copy(target)).sub(up.position).normalize();
      up.quaternion.slerp(turn.setFromUnitVectors(down, want), k); fore.quaternion.slerp(turn.setFromAxisAngle(X.set(1, 0, 0), -0.12), k);
      if (!lookAt) return;
      waist.worldToLocal(want.copy(lookAt)).sub(neck.position); want.y -= 0.15;
      neck.rotation.y += (Math.atan2(want.x, want.z) * 0.8 - neck.rotation.y) * k;
      neck.rotation.x += (-Math.atan2(want.y, Math.hypot(want.x, want.z)) * 0.7 - neck.rotation.x) * k;
    },
  };
}
