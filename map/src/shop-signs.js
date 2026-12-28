// Gerçek dükkân ve kurum adları: cepheye yatay tabela + sokağa dik küçük tabela (sürerken okunan). Tek doku, tek ağ.
import * as THREE from 'three';

const LOOK = { // zemin, yazı
  hastane: ['#f4f4f0', '#c01f24'], saglik: ['#f4f4f0', '#c01f24'], eczane: ['#c01f24', '#ffffff'], resmi: ['#1f3f74', '#ffffff'], itfaiye: ['#a81d1d', '#ffffff'], okul: ['#f1e9cf', '#23406e'],
  banka: ['#2d5b4a', '#ffffff'], market: ['#e9b43a', '#26221c'], dukkan: ['#eceae2', '#28313a'], akaryakit: ['#b3342b', '#ffffff'], lokanta: ['#5a2f1c', '#f6e2b4'], otel: ['#2b2f3a', '#f0d48a'], cami: ['#2f6b4c', '#ffffff'],
};
const FONT = '"Trebuchet MS", "Segoe UI", Arial, sans-serif', PX = 110, W = 2048;

export function createShopSigns(signs) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); let x = 0, y = 0, rowH = 0;
  const cell = (w, h) => { const a = Math.ceil(w * PX), b = Math.ceil(h * PX); if (x + a + 4 > W) x = 0, y += rowH + 4, rowH = 0; const c = { x, y, w: a, h: b }; x += a + 4; rowH = Math.max(rowH, b); return c; };
  const jobs = signs.map(s => ({ s, a: cell(s.w, s.h), b: cell(2.5, 1.5) }));
  cv.width = W; cv.height = THREE.MathUtils.ceilPowerOfTwo(y + rowH);
  const fit = (text, w, h) => { let f = h; do g.font = `700 ${f}px ${FONT}`; while (g.measureText(text).width > w && (f -= 2) > 10); return f; };
  const paint = (c, lines, [bg, fg]) => {
    g.fillStyle = bg; g.fillRect(c.x, c.y, c.w, c.h); g.strokeStyle = fg; g.globalAlpha = .55; g.lineWidth = 4; g.strokeRect(c.x + 6, c.y + 6, c.w - 12, c.h - 12); g.globalAlpha = 1; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const f = Math.min(...lines.map(t => fit(t, c.w - 30, c.h * (lines.length > 1 ? .8 / lines.length : .62)))); g.font = `700 ${f}px ${FONT}`; lines.forEach((t, i) => g.fillText(t, c.x + c.w / 2, c.y + c.h / 2 + (i - (lines.length - 1) / 2) * f * 1.08 + f * .05));
  };
  // Uzun adı en dengeli biçimde en çok üç satıra böler
  const wrap = t => { const q = t.split(' '); let best = [t], m = t.length; const go = (i, l) => { if (i === q.length) { const k = Math.max(...l.map(s => s.length), l.length * 3.2); if (k < m) m = k, best = l; return; } go(i + 1, [...l.slice(0, -1), l.at(-1) + ' ' + q[i]]); if (l.length < 3) go(i + 1, [...l, q[i]]); }; m = Math.max(t.length, 3.2); go(1, [q[0]]); return best; };
  const pos = [], uv = [], n = [];
  const quad = (o, R, w, h, c, N) => { // o = orta, R = sağa birim, N = yüz yönü
    const v = (i, j) => { pos.push(o[0] + R[0] * w / 2 * i, o[1] + h / 2 * j, o[2] + R[1] * w / 2 * i); n.push(N[0], 0, N[1]); uv.push((c.x + (i + 1) / 2 * c.w) / W, 1 - (c.y + (1 - j) / 2 * c.h) / cv.height); };
    v(-1, -1); v(1, -1); v(1, 1); v(-1, -1); v(1, 1); v(-1, 1);
  };
  for (const { s, a, b } of jobs) {
    const look = LOOK[s.k] ?? LOOK.dukkan; paint(a, [s.n], look); paint(b, wrap(s.n), look);
    const N = [Math.sin(s.ry), Math.cos(s.ry)], R = [N[1], -N[0]]; quad(s.at, R, s.w, s.h, a, N);
    const e = s.w / 2 - .1, q = [s.at[0] + R[0] * e + N[0] * 1.4, s.at[1] + s.h / 2 + .85, s.at[2] + R[1] * e + N[1] * 1.4]; // dik tabela, iki yüzlü
    for (const k of [1, -1]) quad([q[0] + R[0] * .05 * k, q[1], q[2] + R[1] * .05 * k], [-N[0] * k, -N[1] * k], 2.5, 1.5, b, [R[0] * k, R[1] * k]);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .25 })); m.name = 'tabelalar'; return m;
}
