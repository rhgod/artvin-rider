// Yol kenarı dolgusu: çalı, ot, kır çiçeği, elektrik hattı, dere kayaları ve bulutlar.
// Yerleri tahmindir; hattın varlığı sokak görüntülerinden (docs/artvin-referans.md) bilinir.
import * as THREE from 'three';
import { hash } from './data.js';
import { Mesher, tint, createBushGeometry, createRockGeometry } from './props.js';

const geo = m => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(m.col, 3)); g.computeVertexNormals(); return g; };
function tuft(heads) {
  const m = new Mesher(), a = tint('#5f7d32'), b = tint('#8fa650');
  for (let i = 0; i < 7; i++) { const t = i * .9, r = .1 + (i % 3) * .11, x = Math.cos(t) * r, z = Math.sin(t) * r, h = .34 + (i * 37 % 10) / 28, dx = Math.cos(t) * .13, dz = Math.sin(t) * .13, w = .045; m.tri([x - w, 0, z + w], [x + w, 0, z - w], [x + dx, h, z + dz], a, a, b); m.tri([x + w, 0, z - w], [x - w, 0, z + w], [x + dx, h, z + dz], a, a, b);
    if (heads && i % 2 === 0) m.box(x + dx, h - .02, z + dz, .15, .1, .15, tint(heads[i / 2 % heads.length]), { skip: 'd' }); }
  return geo(m);
}
function pole() {
  const m = new Mesher(), w = tint('#5f4c3a'), k = tint('#cfd2cf');
  m.tube([0, -.6, 0], [0, 7.6, 0], .15, .1, 6, w); m.box(0, 6.9, 0, 1.7, .12, .12, w);
  for (const x of [-.75, 0, .75]) m.box(x, x ? 7.02 : 7.6, 0, .09, .16, .09, k, { skip: 'd' });
  return geo(m);
}
function cloud(seed) {
  const m = new THREE.IcosahedronGeometry(1, 1), p = [], n = 4 + seed % 3;
  for (let i = 0; i < n; i++) { const g = m.clone(), s = 150 + 170 * hash(seed, i); g.scale(s * 1.5, s * .3, s); g.translate((i - n / 2) * 210 + 60 * hash(i, seed), 60 * hash(seed + i, 3), 160 * (hash(i, seed + 9) - .5)); const q = g.attributes.position; for (let k = 0; k < q.count; k++) if (q.getY(k) < -14) q.setY(k, -14); p.push(...q.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  const N = g.attributes.normal, c = [], lo = new THREE.Color('#b9cfdd'), hi = new THREE.Color('#ffffff'), k = new THREE.Color(); for (let i = 0; i < N.count; i++) { k.copy(lo).lerp(hi, Math.min(1, Math.max(0, .62 + N.getY(i) * .5 - N.getX(i) * .16))); c.push(k.r, k.g, k.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}

export function addRoadside({ meta, group, hit, scatter, lod }) {
  const C = meta.landmarks.center, far = (x, z, r) => Math.hypot(x - C[0], z - C[2]) > r, on = [...meta.roads.filter(r => r.kind === 'road')];
  const cells = new Set(), house = new Set(), key = (x, z) => Math.round(x / 3) + ',' + Math.round(z / 3); // yol ve bina ayak izi
  for (const r of on) for (const p of r.pts) { const R = r.half + (p[3] ?? 0) + 1.6; for (let x = -R; x <= R; x += 1.5) for (let z = -R; z <= R; z += 1.5) if (x * x + z * z < R * R) cells.add(key(p[0] + x, p[2] + z)); }
  for (const b of meta.buildings) { const xs = b.p.map(p => p[0]), zs = b.p.map(p => p[1]); for (let x = Math.min(...xs) - 1; x <= Math.max(...xs) + 1; x += 1.5) for (let z = Math.min(...zs) - 1; z <= Math.max(...zs) + 1; z += 1.5) cells.add(key(x, z)), house.add(key(x, z)); }
  const free = (x, z) => ![[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => house.has(key(x + a, z + b)));
  const bush = [], grass = [], white = [], pink = [], poles = [], stones = [], lines = new Map();
  for (const r of on) {
    let run = null, dist = 0;
    for (let i = 1; i < r.pts.length - 1; i++) {
      const a = r.pts[i - 1], q = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l, half = r.half + (q[3] ?? 0), at = (s, o, t) => [q[0] - uz * s * (half + o) + ux * t, q[2] + ux * s * (half + o) + uz * t];
      dist += 6;
      if (far(q[0], q[2], 520)) for (const s of [-1, 1]) for (let n = 0; n < 9; n++) {
        const h = hash(i * 11 + n, q[0] + s * 3), o = 1.7 + hash(h * 99, n) ** 2.6 * 12, [x, z] = at(s, o, (hash(n, h * 77) - .5) * 6), g = hit(x, z); if (!g || !/grass|meadow|field|forest|scree/.test(g.surface) || cells.has(key(x, z))) continue;
        const turn = h * 40, patch = Math.sin(x / 31) + Math.sin(z / 23); // çiçek ve çalı öbek öbek
        if (n < 1 && h < .34 && o > 3) bush.push([x, g.y - .12, z, .55 + hash(x, z) * .75, turn]);
        else if (g.surface !== 'forest' && patch > .5 && n < 5) (hash(Math.floor(x / 20), Math.floor(z / 20)) < .6 ? white : pink).push([x, g.y, z, .9 + h * .7, turn]);
        else grass.push([x, g.y, z, .8 + h, turn]);
      }
      // Elektrik hattı: bir yanda ~42 m arayla ahşap direk, aralarında üç tel
      if ((r.wild || /broken|gravel|dirt/.test(r.surface) || r.cls === 'secondary') && far(q[0], q[2], 700)) {
        if (dist >= 42 || !run) { const s = hash(r.pts[0][0], 5) < .5 ? -1 : 1, [x, z] = at(s, 3.6, 0), g = hit(x, z); if (g && !g.road && !cells.has(key(x, z)) && free(x, z) && Math.abs(g.y - q[1]) < 7) { const ry = Math.atan2(-ux, -uz), now = { x, y: g.y, z, nx: Math.cos(ry), nz: -Math.sin(ry) }; poles.push([x, g.y, z, 1, ry]); if (run && Math.hypot(run.x - x, run.z - z) < 75 && [.2, .35, .5, .65, .8].every(t => free(run.x + (x - run.x) * t, run.z + (z - run.z) * t))) { const k = Math.floor(x / 900) + ',' + Math.floor(z / 900), L = lines.get(k) ?? lines.set(k, []).get(k); for (const w of [-.75, 0, .75]) { const P = t => { const e = (p, c) => p[c] + (c === 'y' ? w ? 7.1 : 7.7 : p[c === 'x' ? 'nx' : 'nz'] * w), f = c => e(run, c) + (e(now, c) - e(run, c)) * t; return [f('x'), f('y') - 4 * .7 * t * (1 - t), f('z')]; }; for (let t = 0; t < 6; t++) L.push(...P(t / 6), ...P((t + 1) / 6)); } } run = now; dist = 0; } else if (dist > 80) run = null; }
      } else run = null;
    }
  }
  for (const r of meta.rivers) if (r.half > 3) r.pts.forEach((q, i) => { for (let n = 0; n < 2; n++) { const h = hash(q[0], i + n); if (h > .5) continue; const o = (n ? 1 : -1) * r.half * (.45 + hash(h, i) * .8), b = r.pts[Math.min(r.pts.length - 1, i + 1)], a = r.pts[Math.max(0, i - 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, x = q[0] - (b[2] - a[2]) / l * o, z = q[2] + (b[0] - a[0]) / l * o, g = hit(x, z); if (g && !cells.has(key(x, z))) stones.push([x, Math.max(g.y, q[1] - .25) - .1, z, .5 + h * 2.2, h * 30]); } });
  scatter('çalı', createBushGeometry(), bush, 420, .16, 0, 250); scatter('ot', tuft(), grass, 130, .12, 0, 90, false);
  scatter('kır çiçeği', tuft(['#f4f1e2', '#f1c73f']), white, 170, .05, 0, 90, false); scatter('kır çiçeği', tuft(['#c2589a', '#8a6cc4']), pink, 170, .05, 0, 90, false);
  scatter('elektrik direği', pole(), poles, 800); scatter('dere kayası', createRockGeometry(), stones, 500, .12);
  const wire = new THREE.LineBasicMaterial({ color: '#2b2f31', transparent: true, opacity: .75 });
  for (const p of lines.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeBoundingSphere(); const m = new THREE.LineSegments(g, wire); m.name = 'elektrik teli'; lod.push({ m, near: 0, far: 1100, c: g.boundingSphere.center }); group.add(m); }
  // Göller: su, kıyıda tahta iskele, iki sandal ve kamelyalar (varlıkları gezi yazılarından, yerleri tahmin)
  for (const l of meta.lakes ?? []) {
    const g = new THREE.ShapeGeometry(new THREE.Shape(l.p.map(q => new THREE.Vector2(q[0], -q[1])))); g.rotateX(-Math.PI / 2); g.translate(0, l.y, 0);
    const w = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: l.name === 'Karagöl' ? '#2f5a4e' : '#3f7078', shininess: 90, specular: 0x667777, side: THREE.DoubleSide })); w.name = l.name; w.receiveShadow = true; group.add(w);
    const near = meta.roads.filter(r => r.kind === 'road').flatMap(r => r.pts).reduce((m, p) => { const d = Math.hypot(p[0] - l.at[0], p[2] - l.at[1]); return d < m[1] ? [p, d] : m; }, [null, 1e9])[0], i0 = l.p.reduce((m, q, i) => { const d = Math.hypot(q[0] - near[0], q[1] - near[2]); return d < m[1] ? [i, d] : m; }, [0, 1e9])[0];
    const wood = tint('#8a6a48'), dark = tint('#5e4630'), roof = tint('#7a4a35'), put = (m, x, y, z, ry) => { const o = new THREE.Mesh(geo(m), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; group.add(o); };
    const q = l.p[i0], len = Math.hypot(l.at[0] - q[0], l.at[1] - q[1]) || 1, ux = (l.at[0] - q[0]) / len, uz = (l.at[1] - q[1]) / len, ry = Math.atan2(ux, uz);
    { const m = new Mesher(); for (let k = 0; k < 18; k++) m.box(0, .45, -2 + k * .56, 1.7, .08, .5, k % 2 ? wood : tint('#7c5e3f')); for (const x of [-.75, .75]) for (const z of [0, 3.5, 7]) m.box(x, -2.4, z, .16, 3.4, .16, dark); put(m, q[0], l.y, q[1], ry); }
    for (const [s, c] of [[-2.4, '#b3342b'], [2.5, '#e8e6df']]) { const m = new Mesher(), k = tint(c); m.box(0, -.12, 0, 1.2, .1, 3, dark); for (const x of [-.62, .62]) m.box(x, -.1, 0, .1, .5, 3, k); for (const z of [-1.5, 1.5]) m.box(0, -.1, z, 1.3, .55, .12, k); for (const z of [-.6, .6]) m.box(0, .15, z, 1.2, .07, .3, wood); put(m, q[0] + ux * 5 + uz * s, l.y, q[1] + uz * 5 - ux * s, ry + s * .1); }
    for (const f of [.12, .3, .82]) { const p = l.p[(i0 + Math.round(l.p.length * f)) % l.p.length], d = Math.hypot(p[0] - l.at[0], p[1] - l.at[1]) || 1, x = p[0] + (p[0] - l.at[0]) / d * 9, z = p[1] + (p[1] - l.at[1]) / d * 9, h = hit(x, z); if (!h || h.road || cells.has(key(x, z)) || h.y - l.y > 6) continue; const m = new Mesher(); m.box(0, -1.2, 0, 3.6, 1.35, 3.6, wood); for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) m.box(a, .1, b, .15, 2.3, .15, dark); for (const a of [-1.6, 1.6]) m.box(a, .85, 0, .08, .1, 3.2, dark); m.box(0, .1, 0, 1.4, .75, .8, wood); const R = 2.4, T = 2.4, a = [[-R, T, R], [R, T, R], [R, T, -R], [-R, T, -R]]; a.forEach((v, i) => m.tri(v, a[(i + 1) % 4], [0, T + 1.3, 0], roof)); put(m, x, h.y, z, Math.atan2(l.at[0] - x, l.at[1] - z)); }
  }
  // Yüksek gerilim hattı (güzergâh OSM'den), kafes direkler ve sırttaki vericiler
  {
    const steel = tint('#8b9294'), tower = (H, arms) => { const m = new Mesher(), at = y => 2.6 * (1 - y / H) + .35; for (let k = 0; k < 6; k++) { const y0 = H * k / 6, y1 = H * (k + 1) / 6, a = at(y0), b = at(y1); for (const [u, v] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { m.tube([u * a, y0, v * a], [u * b, y1, v * b], .12, .1, 3, steel); const [s, t] = [v, -u]; m.tube([u * a, y0, v * a], [s * b, y1, t * b], .06, .06, 3, steel); } } for (const y of arms) m.box(0, y, 0, 11, .3, .3, steel); return geo(m); };
    const P = [], W = [], H = 30; for (const l of meta.pylons ?? []) l.forEach((q, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], ry = Math.atan2(b[0] - a[0], b[2] - a[2]); P.push([q[0], q[1] - .5, q[2], 1, ry]); if (!i) return; const o = l[i - 1], A = Math.atan2(q[0] - o[0], q[2] - o[2]); for (const [w, y] of [[-5.2, 22], [5.2, 22], [-5.2, 27], [5.2, 27]]) { const e = t => [o[0] + (q[0] - o[0]) * t + Math.cos(A) * w, o[1] + (q[1] - o[1]) * t + y - Math.hypot(q[0] - o[0], q[2] - o[2]) * .1 * t * (1 - t), o[2] + (q[2] - o[2]) * t - Math.sin(A) * w]; for (let t = 0; t < 10; t++) W.push(...e(t / 10), ...e((t + 1) / 10)); } });
    scatter('kafes direk', tower(H, [22, 27]), P, 3500, 0, 0, 1500); scatter('verici', tower(38, []), meta.masts ?? [], 5000);
    if (W.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); const m = new THREE.LineSegments(g, wire); m.name = 'yüksek gerilim teli'; m.frustumCulled = false; group.add(m); }
  }
  const sky = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), shapes = [1, 2, 3].map(cloud), [x0, z0, x1, z1] = meta.bounds;
  for (let i = 0; i < 22; i++) { const m = new THREE.Mesh(shapes[i % 3], sky), k = .8 + hash(i, 1) * .9; m.position.set(x0 - 3500 + hash(i, 2) * (x1 - x0 + 7000), 3300 + hash(i, 3) * 900, z0 - 3500 + hash(i, 4) * (z1 - z0 + 7000)); m.scale.setScalar(k); m.rotation.y = hash(i, 5) * .7; m.name = 'bulut'; group.add(m); }
  return { bush: bush.length, grass: grass.length, flowers: white.length + pink.length, poles: poles.length, stones: stones.length };
}
