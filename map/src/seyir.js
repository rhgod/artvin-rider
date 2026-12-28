// Şavşat Evi ve Seyir Tepesi kıvrımının yapıları. Yerleri tools/seyir.mjs'de; biçimleri görüntülere bakılarak elle modellendi.
// Yerel eksen: x sağa, z öne (ön yüz +z), y=0 zemin.
import * as THREE from 'three';
import { hash } from './data.js';
import { PALETTE as P } from './palette.js';
import { Mesher, tint, createTruck, createPoleGeometry } from './props.js';

const T = h => tint(h), WOOD = ['#96583a', '#8a4f33', '#a06242'].map(T), DARK = T('#4b3425'), GREEN = T('#24473a'), GREEN2 = T('#1c392f'), RED = T('#8d3128'), WHITE = T('#ecebe5'), CONC = T('#b9b4a8'), GLASS = T(P.glass[0]), STEEL = T('#8b9294'), BLUE = T('#2348a0');
const hip = (m, w, d, y, h, over, c, c2) => { const X = w / 2 + over, Z = d / 2 + over, k = Math.max(0, X - Z), a = [-X, y, Z], b = [X, y, Z], e = [X, y, -Z], f = [-X, y, -Z], p = [-k, y + h, 0], q = [k, y + h, 0]; m.quad(a, b, q, p, c); m.quad(e, f, p, q, c2); m.tri(b, e, q, c); m.tri(f, a, p, c2); m.quad(f, e, b, a, DARK); };
const rail = (m, a, b, h, c, gap = .14) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / gap)), at = t => a.map((v, i) => v + (b[i] - v) * t); for (const y of [.12, h]) m.tube([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], .025, .025, 4, c); for (let i = 1; i < n; i++) { const p = at(i / n); m.tube([p[0], p[1] + .12, p[2]], [p[0], p[1] + h, p[2]], .012, .012, 3, c); } };
const sideAt = (w, d, i, fn, m) => m.at(0, 0, 0, i * Math.PI / 2, () => fn(i % 2 ? d : w, (i % 2 ? w : d) / 2));

const MODEL = {
  kapi(m) { // ahşap giriş kapısı
    for (const s of [-1, 1]) { m.box(s * 3.75, -.8, 0, 1.15, 1, .8, CONC); for (let k = 0; k < 12; k++) m.box(s * 3.75, .15 + k * .36, 0, .95, .35, .6, WOOD[(k + (s > 0)) % 3]); }
    for (let k = 0; k < 5; k++) m.box(0, 4.45 + k * .28, 0, 8.6, .27, .62, WOOD[k % 3]);
  },
  'evi-tabela'(m) { for (const s of [-.9, .9]) m.box(s, -.6, 0, .12, 2, .12, DARK); },
  kosk(m) { // yeşil ahşap köşk
    const w = 9, d = 6.5; m.box(0, -1.2, 0, w + .3, 1.35, d + .3, CONC); m.box(0, .15, 0, w, 2.75, d, GREEN);
    for (let i = 0; i < 4; i++) sideAt(w, d, i, (L, z) => { const n = Math.round(L / 1.5), g = L / n; for (let k = 0; k < n; k++) { const x = -L / 2 + g * (k + .5), door = i === 0 && k === 3 || i === 1 && k === 1; if (door) { m.box(x, .15, z + .03, 1.05, 2.2, .08, RED); m.box(x, 1.1, z + .08, .6, .9, .03, GLASS); } else { m.box(x, 1.1, z + .02, g - .28, 1.45, .06, i === 3 || i === 2 ? RED : GREEN2); m.box(x, 1.18, z + .06, g - .44, 1.28, .04, GLASS); m.box(x, 1.18, z + .09, .06, 1.28, .03, i > 1 ? RED : GREEN2); } } for (let k = 0; k < 3; k++) m.box(0, .3 + k * .26, z + .02, L, .03, .04, GREEN2); }, m);
    hip(m, w, d, 2.85, 1.55, .55, T('#5d6a52'), T('#525f49'));
  },
  beton(m) { m.box(0, -.8, 0, 3.2, 2.7, 1.6, T('#c3b3a2')); m.box(0, 1.9, 0, 3.4, .14, 1.8, CONC); },
  mezar(m) { // beyaz, dalgalı duvarlı küçük mezarlık
    const w = 8.4, d = 6, S = T('#cbb493'), S2 = T('#bda683'); m.box(0, -1, 0, w - .3, 1.05, d - .3, T('#8d8a72'));
    for (let i = 0; i < 4; i++) sideAt(w, d, i, (L, z) => { const n = Math.round(L / 1.2), g = L / n; for (let k = 0; k < n; k++) { const x0 = -L / 2 + g * k; if (i === 3 && k === 1) { rail(m, [x0, 0, z], [x0 + g, 0, z], 1.25, T('#3a3d3f'), .16); continue; } const WHITE = T('#ffffff').multiplyScalar(1.2); for (let q = 0; q < 6; q++) { const y = t => 1.15 - .52 * Math.sin(Math.PI * t), a = x0 + g * q / 6, b = x0 + g * (q + 1) / 6, ya = y(q / 6), yb = y((q + 1) / 6); for (const s of [z, z - .22]) m.quad(...(s === z ? [[a, -1, s], [b, -1, s], [b, yb, s], [a, ya, s]] : [[b, -1, s], [a, -1, s], [a, ya, s], [b, yb, s]]), WHITE); m.quad([a, ya, z], [b, yb, z], [b, yb, z - .22], [a, ya, z - .22], T('#f7f6f1')); } } for (let k = 0; k < n; k++) { const x = -L / 2 + g * k; m.box(x, -1, z - .11, .3, 2.35, .3, WHITE); m.tube([x, 1.35, z - .11], [x, 1.5, z - .11], .2, .12, 6, WHITE); m.tube([x, 1.5, z - .11], [x, 1.68, z - .11], .16, .13, 6, WHITE, { capB: true }); } }, m);
    m.at(1.2, 0, -.6, 0, () => { for (const x of [-.7, .7]) for (const z of [-.7, .7]) m.box(x, 0, z, .26, 1.9, .26, S); m.box(0, 1.9, 0, 1.9, .35, 1.9, S2); let r = .85, y = 2.25; for (const [r1, y1] of [[.82, 2.5], [.62, 2.85], [.3, 3.1], [.08, 3.2], [.07, 3.45]]) { m.tube([0, y, 0], [0, y1, 0], r, r1, 10, S); r = r1; y = y1; } });
    m.box(-1.3, 0, -.8, .75, 1.5, .16, S2); m.box(-1.3, 0, .2, .9, .35, 1.9, S2); m.box(1.2, 0, -.6, .8, .5, 1.1, S2);
  },
  kamelya(m) { pavilion(m, 7.2, 4.4, [T('#6b5a4c'), T('#5f4f43')], T('#5e4630')); },
  'kamelya-kirmizi'(m, s) { pavilion(m, s.w, s.d, [T('#9e3a34'), T('#8d322d')], T('#7a4427')); },
  jandarma(m) { // ahşap ön cepheli yol kontrol noktası: mavi demir direkler, tek yöne eğimli koyu kırmızı sac çatı
    m.box(0, -1.4, 0, 11.6, 1.55, 4.3, CONC); const x0 = -4.4, w = 6.8, cx = x0 + w / 2; m.box(cx, .15, -.7, w, 2.4, 2.5, WOOD[1]);
    for (let k = 0; k < 17; k++) m.box(x0 + .2 + k * .4, .15, .57, .38, 2.4, .05, T(['#a8693a', '#99592f', '#b27443'][k % 3]));
    for (const x of [-1.9, 1.7]) { m.box(x, 1, .62, 1, 1.15, .05, WHITE); m.box(x, 1.08, .65, .84, .99, .04, GLASS); } m.box(.1, .15, .62, .95, 2.15, .06, T('#c9cbc6'));
    for (const x of [-5.4, -2.7, .9, 5.4]) m.box(x, .1, 1.9, .13, 2.75, .13, BLUE); m.box(0, 2.72, 1.9, 11, .14, .14, BLUE); m.box(-5.4, .1, -1.8, .13, 2.4, .13, BLUE);
    const a = [-5.9, 3.05, 2.4], b = [5.9, 3.05, 2.4], c = [5.9, 2.65, -2.2], e = [-5.9, 2.65, -2.2], u = v => [v[0], v[1] - .14, v[2]]; m.quad(a, b, c, e, T('#7a2f35')); m.quad(u(e), u(c), u(b), u(a), DARK); m.quad(u(a), u(b), b, a, T('#6a272d')); m.quad(u(b), u(c), c, b, T('#6a272d')); m.quad(u(e), u(a), a, e, T('#6a272d'));
  },
  kabin(m) { m.box(0, -1, 0, 3.6, 1.1, 2.8, CONC); m.box(0, .1, 0, 3.2, 2.35, 2.4, WHITE); m.box(0, .15, 1.21, .85, 2.05, .05, T('#8b8593')); for (const x of [-1.05, 1.05]) { m.box(x, 1.1, 1.21, .7, .75, .05, T('#cfd2cc')); m.box(x, 1.17, 1.24, .56, .6, .04, T('#35503f')); } },
  otobus(m) { // lokantaya çevrilmiş boyalı eski otobüs
    const pink = T('#c98a86'), red = T('#a8322c'), cream = T('#e3ddd0'); m.box(0, .45, 0, 10.8, 1.05, 2.5, cream); m.box(0, 1.5, 0, 10.8, 1.2, 2.5, cream); m.box(0, 2.7, 0, 10.7, .22, 2.4, WHITE, { taper: .97 });
    for (const s of [1, -1]) { for (let k = 0; k < 6; k++) { const x = -3.6 + k * 1.42; m.box(x, 1.62, s * 1.26, 1.28, .85, .04, DARK); m.box(x, 1.7, s * 1.28, 1.14, .7, .04, k % 2 ? T('#8d9b9c') : T('#a9b3b0')); m.box(x, .6, s * 1.26, 1.2, .75, .03, [pink, cream, red][k % 3]); m.box(x + (k % 2 ? .2 : -.2), .75, s * 1.28, .6, .4, .02, [cream, pink, cream][k % 3]); } for (const x of [-4.8, 4.75]) m.box(x, .5, s * 1.26, .9, 2.05, .04, x > 0 ? DARK : red); for (const x of [-3.3, 3]) m.tube([x, .48, s * .95], [x, .48, s * 1.3], .48, .48, 12, T('#1b1c1d'), { capA: true, capB: true }); }
    m.box(5.42, 1.45, 0, .05, 1.05, 2.2, GLASS); m.box(5.42, .5, 0, .06, .85, 2.4, red); m.box(-5.42, 1.6, 0, .05, .8, 2, GLASS); m.tube([1.8, 2.9, 0], [1.8, 3.4, 0], .04, .04, 4, STEEL); m.tube([1.8, 3.45, .1], [1.8, 3.6, -.12], .5, .12, 10, WHITE, { capB: true }); m.box(-2, 2.9, .3, .5, .3, .5, STEEL);
  },
  teras(m) { // ahşap seyir terası: önü yuvarlak, yeşil korkuluklu, dürbünlü
    const R = 6.5, n = 8, ring = [[-R, 0, -4.2], ...Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - i / n * Math.PI; return [Math.cos(a) * R, 0, Math.sin(a) * R * .85]; }), [R, 0, -4.2]], G = T('#1f7a57'), plank = ['#c3a67e', '#b89a73', '#cbb08a'].map(T), Y = .5, zAt = x => Math.sqrt(Math.max(0, 1 - x * x / R / R)) * R * .85;
    for (let k = 0; k < 44; k++) { const a = -R + k * R / 22, b = a + R / 22 - .02, za = zAt(a), zb = zAt(b); m.quad([a, Y, za], [b, Y, zb], [b, Y, -4.2], [a, Y, -4.2], plank[k * 7 % 3]); m.quad([a, Y - .16, za], [b, Y - .16, zb], [b, Y, zb], [a, Y, za], DARK); }
    m.quad([R, Y - .16, -4.2], [-R, Y - .16, -4.2], [-R, Y, -4.2], [R, Y, -4.2], DARK); ring.forEach((p, i) => { m.box(p[0] * .96, -5, p[2] * .96, .2, 5.4, .2, DARK); m.box(p[0], Y, p[2], .1, 1.12, .1, G); const q = ring[i + 1]; if (q) rail(m, [p[0], Y, p[2]], [q[0], Y, q[2]], 1.02, G); });
    for (const s of [-1, 1]) rail(m, [s * R, Y, -4.2], [s * 1.6, Y, -4.2], 1.02, G); for (const s of [-1.6, 1.6]) m.box(s, Y, -4.2, .1, 1.12, .1, G); m.box(0, .1, -4.8, 2.8, .2, .8, plank[0]);
    m.tube([1.6, Y, 3.4], [1.6, Y + 1.25, 3.4], .1, .08, 8, STEEL); m.box(1.6, Y + 1.2, 3.4, .3, .4, .26, STEEL); m.tube([1.6, Y + 1.72, 3], [1.6, Y + 1.6, 3.9], .17, .2, 8, T('#b9bfc0'), { capA: true, capB: true }); m.box(1.6, Y, 2.8, .9, .22, .5, STEEL);
  },
};
function pavilion(m, w, d, roof, wood) {
  m.box(0, -1, 0, w, 1.12, d, CONC); const n = Math.max(2, Math.round(w / 2.4)), X = w / 2 - .15, Z = d / 2 - .15; for (const z of [-Z, Z]) for (let k = 0; k <= n; k++) m.box(-X + 2 * X * k / n, .1, z, .15, 2.3, .15, wood);
  for (const y of [.55, .95]) { m.box(0, y, -Z, w - .3, .09, .08, wood); for (const s of [-1, 1]) m.box(s * X, y, 0, .08, .09, d - .3, wood); } for (let k = 0; k < 2; k++) { const x = (k - .5) * w * .45; m.box(x, .75, 0, 1.6, .08, .8, wood); m.box(x, .1, 0, .2, .65, .5, wood); for (const s of [-1, 1]) m.box(x, .45, s * .75, 1.6, .07, .32, wood); }
  hip(m, w, d, 2.4, 1.15, .5, ...roof);
}
/** Yazılı levha: draw(g, en, boy) tuvale çizer. */
function board(w, h, draw, alpha = false) {
  const cv = document.createElement('canvas'), k = 128; cv.width = w * k; cv.height = h * k; const g = cv.getContext('2d'); draw(g, cv.width, cv.height); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, transparent: alpha, alphaTest: alpha ? .4 : 0, side: alpha ? THREE.FrontSide : THREE.DoubleSide }));
}
const write = (g, t, x, y, size, max, font = '700', face = 'Georgia, serif') => { do g.font = `${font} ${size}px ${face}`; while (g.measureText(t).width > max && --size > 8); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };

export function addSeyir({ meta, group, hit, lod }) {
  if (!meta.spots?.length) return; const B = meta.bend, y = (x, z) => hit(x, z)?.y ?? 0, by = new Map(), at = (x, z) => { const k = Math.floor(x / 300); return by.get(k) ?? by.set(k, new Mesher()).get(k); };
  const hang = (s, mesh, lx, ly, lz) => { const c = Math.cos(s.ry), n = Math.sin(s.ry); mesh.position.set(s.at[0] + lx * c + lz * n, s.at[1] + ly, s.at[2] - lx * n + lz * c); mesh.rotation.y = s.ry; mesh.name = 'tabela ' + s.n; lod.push({ m: mesh, near: 0, far: 900, c: mesh.position }); group.add(mesh); };
  for (const s of meta.spots) {
    const m = at(s.at[0]); m.at(...s.at, s.ry, () => MODEL[s.n]?.(m, s));
    if (s.n === 'kapi') hang(s, board(8.4, 1.3, (g, w, h) => { g.fillStyle = '#d8d6cf'; g.shadowColor = '#2b1a10'; g.shadowOffsetX = 4; g.shadowOffsetY = 4; write(g, 'ŞAVŞAT EVİ', w / 2, h * .34, h * .5, w * .6); write(g, 'HOŞGELDİNİZ', w / 2, h * .78, h * .28, w * .5); for (const x of [.055, .945]) { g.fillStyle = '#2f7a4c'; g.beginPath(); g.arc(w * x, h * .4, h * .24, 0, 7); g.fill(); } }, true), 0, 5.14, .34);
    if (s.n === 'evi-tabela') hang(s, board(3.3, 1.9, (g, w, h) => { g.fillStyle = '#1d6b45'; g.beginPath(); g.moveTo(w * .02, h * .95); g.lineTo(w * .02, h * .42); g.quadraticCurveTo(w * .2, h * .4, w * .27, h * .22); g.quadraticCurveTo(w * .5, -h * .14, w * .73, h * .22); g.quadraticCurveTo(w * .8, h * .4, w * .98, h * .42); g.lineTo(w * .98, h * .95); g.fill(); g.strokeStyle = '#efeee6'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#e8a13a'; g.beginPath(); g.moveTo(w * .36, h * .33); g.lineTo(w * .5, h * .12); g.lineTo(w * .64, h * .33); g.fill(); g.fillStyle = '#ffffff'; write(g, 'ŞAVŞAT EVİ', w / 2, h * .54, h * .3, w * .9); g.fillStyle = '#d9652b'; g.fillRect(w * .06, h * .74, w * .88, h * .15); }, true), 0, 2.1, .1);
    if (s.n === 'jandarma') hang(s, board(2.2, .8, (g, w, h) => { g.fillStyle = '#1f3f94'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; write(g, 'JANDARMA', w / 2, h / 2, h * .5, w * .86, '700', 'Arial, sans-serif'); }), -4.3, .75, 2.02);
  }
  // Moloz taş duvar
  { const m = at(B.wall[0][0]), stones = P.stone.map(h => tint(h)), light = stones.map(c => c.clone().multiplyScalar(1.18)), joint = tint('#c9c4b6');
    for (let i = 1; i < B.wall.length; i++) { const a = B.wall[i - 1], b = B.wall[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / .75)), nx = -(b[2] - a[2]) / L, nz = (b[0] - a[0]) / L, q = (t, v, o = 0) => { const h = a[3] + (b[3] - a[3]) * t, y0 = a[1] + (b[1] - a[1]) * t - .8; return [a[0] + (b[0] - a[0]) * t + nx * o, y0 + (h + .8) * v, a[2] + (b[2] - a[2]) * t + nz * o]; };
      m.quad(q(0, 0, .0), q(1, 0, .0), q(1, 1, .0), q(0, 1, .0), joint); m.quad(q(0, 1), q(1, 1), q(1, 1, -.5), q(0, 1, -.5), tint('#aaa79e')); m.quad(q(1, 0, -.5), q(0, 0, -.5), q(0, 1, -.5), q(1, 1, -.5), joint);
      for (let r = 0; r < 6; r++) for (let k = 0; k < n; k++) { const o = (r % 2) * .5, R = e => hash(i * 31 + k * 7 + e, r * 13 + e), u0 = Math.max(0, (k + o + .05 + R(1) * .1) / n), u1 = Math.min(1, (k + o + .92 - R(2) * .1) / n), v0 = (r + .06 + R(3) * .1) / 6, v1 = (r + .94 - R(4) * .1) / 6; if (u1 - u0 < .15 / n) continue; const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, c = (R(5) < .5 ? stones : light)[Math.floor(R(6) * 3)], p = [q(u0, vm - (vm - v0) * .5, .07), q(um, v0, .07), q(u1, vm - (vm - v0) * .4, .07), q(u1, vm + (v1 - vm) * .5, .07), q(um, v1, .07), q(u0, vm + (v1 - vm) * .5, .07)]; for (let e = 1; e < 5; e++) m.tri(p[0], p[e], p[e + 1], c); } } }
  // Bayrak direği, lamba, Seyir Tepesi levhası, tomruk yüklü kamyon
  { const [x, z] = B.flag, m = at(x), g = y(x, z), red = tint('#c8202a'); m.tube([x, g - .5, z], [x, g + 7, z], .06, .045, 6, WHITE); for (let k = 0; k < 4; k++) { const o = v => .1 * Math.sin(v * 2.2), a = x + .05 + k * .22, b = a + .22; m.quad([a, g + 5.2 - k * .12, z + o(k)], [b, g + 5.08 - k * .12, z + o(k + 1)], [b, g + 6.7 - k * .14, z + o(k + 1)], [a, g + 6.84 - k * .14, z + o(k)], red); m.quad([b, g + 5.08 - k * .12, z + o(k + 1)], [a, g + 5.2 - k * .12, z + o(k)], [a, g + 6.84 - k * .14, z + o(k)], [b, g + 6.7 - k * .14, z + o(k + 1)], red); } }
  { const [x, z] = B.lamp, m = new THREE.Mesh(createPoleGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); m.position.set(x, y(x, z), z); m.rotation.y = 2.4; m.castShadow = true; group.add(m); }
  { const [x, z, ry] = B.hill, m = at(x), g = y(x, z); m.at(x, g, z, ry, () => { for (const s of [-.8, .8]) m.box(s, -.5, 0, .1, 2.3, .1, STEEL); }); hang({ n: 'seyir', at: [x, g, z], ry }, board(2.2, 1.2, (c, w, h) => { c.fillStyle = '#6b3f22'; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = '#f4f1e6'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); write(c, 'ŞAVŞAT', w / 2, h * .33, h * .28, w * .8, '700', 'Arial, sans-serif'); write(c, 'SEYİR TEPESİ', w / 2, h * .67, h * .28, w * .84, '700', 'Arial, sans-serif'); }), 0, 1.7, .08); }
  { const [x, z, ry] = B.truck, t = createTruck('#e6e8ea'), m = new Mesher(), log = ['#8a6240', '#7b5637', '#9a7048'].map(T); for (let r = 0; r < 3; r++) for (let k = 0; k < 5 - r; k++) { const u = (k - (4 - r) / 2) * .44, v = 1.95 + r * .38; m.tube([u, v, -3.7], [u, v, 1], .21, .21, 7, log[(k + r) % 3], { capA: true, capB: true }); } const q = new THREE.Mesh(m.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); q.castShadow = true; t.add(q); t.position.set(x, y(x, z), z); t.rotation.y = ry; lod.push({ m: t, near: 0, far: 900, c: t.position }); group.add(t); }
  for (const m of by.values()) { const o = new THREE.Mesh(m.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })); o.name = 'Şavşat Evi çevresi'; o.castShadow = o.receiveShadow = true; o.geometry.computeBoundingSphere(); lod.push({ m: o, near: 0, far: 1600, c: o.geometry.boundingSphere.center }); group.add(o); }
}
