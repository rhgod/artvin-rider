// Artvin haritasını yükler. Birim metre, Y yukarı, x doğu, z güney.
import * as THREE from 'three';
import { loadMapData, hash, bend } from './data.js';
import { createTrack } from './track.js';
import { PALETTE } from './palette.js';
import * as Props from './props.js';
import { buildTown } from './buildings.js';
import * as LM from './landmarks.js';
import { createShopSigns } from './shop-signs.js';
import { addRoadside } from './roadside.js';
import { addSeyir } from './seyir.js';

// Yağışta boyanacak zemin ('zemin' niteliği): 0 yol değil, 1 kaplamalı yol, 2 toprak yol, 3 çakıl yol
const wayKind = s => ({ asphalt: 1, broken: 1, town: 1, dirt: 2, gravel: 3 })[s] ?? 0;
const CH = 500, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Oyun metresi <-> gerçek enlem ve boylam (tools/geo.mjs ile aynı izdüşüm; (0,0) = Şavşat merkez)
const LAT0 = 41.2525, LON0 = 42.3569, K = 6371008.8 * Math.PI / 180, KX = K * Math.cos(LAT0 * Math.PI / 180);
/** x (doğu), z (güney) metre -> [enlem, boylam] */
export const toLatLon = (x, z) => [LAT0 - z / K, LON0 + x / KX];
/** enlem, boylam -> [x, z] metre */
export const fromLatLon = (lat, lon) => [(lon - LON0) * KX, (LAT0 - lat) * K];

export async function loadArtvinMap({ base = './data/' } = {}) {
  const data = await loadMapData(base), { meta, bin, hit, groundAt, heightAt } = data;
  const group = new THREE.Group(); group.name = 'artvin';
  const [X0, Z0] = meta.bounds, SURF = meta.surfaces;

  // --- Arazi: yüz başına renk, köşeli görünüm ---
  const shades = SURF.map(s => (PALETTE.surfaces[s] ?? PALETTE.surfaces.grass).map(c => new THREE.Color(c)));
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const h of meta.chunks) {
    const { positions: pos, indices: idx, surfaces: surf } = data.chunks.get(h.k);
    const p = new Float32Array(h.nt * 9), n = new Float32Array(h.nt * 9), c = new Uint8Array(h.nt * 9), way = new Uint8Array(h.nt * 3);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let t = 0; t < h.nt; t++) {
      const v = [A, B, C]; for (let k = 0; k < 3; k++) { v[k].fromArray(pos, idx[t * 3 + k] * 3).toArray(p, t * 9 + k * 3); }
      const hx = hash(Math.round(A.x + C.x), Math.round(B.z)), sh = shades[surf[t]], col = sh[Math.floor(hx * sh.length)];
      B.sub(A); C.sub(A); B.cross(C).normalize();
      way.fill(wayKind(SURF[surf[t]]), t * 3, t * 3 + 3);
      const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
      for (let k = 0; k < 3; k++) { B.toArray(n, t * 9 + k * 3); c.set([r, g, b], t * 9 + k * 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setAttribute('zemin', new THREE.BufferAttribute(way, 1));
    const m = new THREE.Mesh(g, terrainMat); m.receiveShadow = true; m.name = 'arazi ' + h.k; group.add(m);
  }

  // --- Dereler ---
  {
    const p = []; for (const r of meta.rivers) for (let i = 1; i < r.pts.length; i++) {
      const e = k => { const a = r.pts[Math.max(0, k - 1)], b = r.pts[Math.min(r.pts.length - 1, k + 1)], q = r.pts[k], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, w = r.half > 3 ? r.half * .72 : r.half + .9; // büyük derenin iki yanında çakıl kalır
        return [[q[0] - (b[2] - a[2]) / l * w, q[1], q[2] + (b[0] - a[0]) / l * w], [q[0] + (b[2] - a[2]) / l * w, q[1], q[2] - (b[0] - a[0]) / l * w]]; };
      const [a, b] = e(i - 1), [c, d] = e(i); p.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: PALETTE.water.stream ?? '#6f9a97', shininess: 70, specular: 0x445555, flatShading: true, side: THREE.DoubleSide })); m.name = 'dereler'; m.receiveShadow = true; group.add(m);
  }

  // --- Baraj gölleri: kıyı çokgeni su kotunda düz yüzey ---
  for (const r of meta.reservoirs ?? []) {
    const mat = new THREE.MeshPhongMaterial({ color: PALETTE.water.stream ?? '#6f9a97', shininess: 60, specular: 0x334444, side: THREE.DoubleSide });
    for (const ring of r.rings) { const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, z)))); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.y = r.y; m.name = r.name; group.add(m); }
  }

  // --- Yol çizgileri ---
  {
    const white = [], gold = []; let p; const quad = (a, b, off, w) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, q = (s, o) => { const x = s[0] + nx * o, z = s[2] + nz * o; return [x, (hit(x, z)?.y ?? s[1]) + .05, z]; }; const [A, B, C, D] = [q(a, off - w), q(a, off + w), q(b, off + w), q(b, off - w)]; if (Math.max(...[A, B, C, D].map(v => Math.abs(v[1] - a[1]))) > 2) return; p.push(...A, ...B, ...C, ...A, ...C, ...D); };
    for (const r of meta.roads) if (r.kind === 'road' && r.surface === 'asphalt' && r.half > 3) for (let i = 1; i < r.pts.length; i++) {
      p = r.gold ? gold : white; const a = r.pts[i - 1], b = r.pts[i]; if (i < 3 || i > r.pts.length - 3) continue; // kavşakları boş bırak
      if (i % 2) quad(a, [(a[0] * .4 + b[0] * .6), 0, (a[2] * .4 + b[2] * .6)], 0, .07);
      const w = r.half + Math.min(a[3] ?? 0, b[3] ?? 0); if (r.half > 3.5 && Math.abs((a[3] ?? 0) - (b[3] ?? 0)) < .7) { quad(a, b, w - .3, .07); quad(a, b, -w + .3, .07); }
    }
    for (const [p, color] of [[white, PALETTE.roadLine], [gold, PALETTE.roadGold]]) if (p.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); g.setAttribute('zemin', new THREE.Uint8BufferAttribute(new Array(p.length / 3).fill(1), 1));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.name = 'yol çizgileri'; m.receiveShadow = true; group.add(m); }
  }

  // --- Örneklenmiş nesneler (parça parça, uzakta gizlenir) ---
  const lod = [], dummy = new THREE.Object3D(), propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  function scatter(name, geo, items, far, tint = 0, near = 0, cs = CH, shadow = true) {
    const by = new Map(); for (const it of items) { const k = Math.floor((it[0] - X0) / cs) + ',' + Math.floor((it[2] - Z0) / cs); (by.get(k) ?? by.set(k, []).get(k)).push(it); }
    for (const [, l] of by) {
      const m = new THREE.InstancedMesh(geo, propMat, l.length); m.name = name; m.castShadow = shadow;
      l.forEach(([x, y, z, s = 1, ry = 0, rz = 0], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, rz, 'YXZ'); dummy.scale.setScalar(s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (tint) { const v = 1 - tint + 2 * tint * hash(x, z); m.setColorAt(i, new THREE.Color(v, v, v)); } });
      m.computeBoundingSphere(); lod.push({ m, near, far, c: m.boundingSphere.center }); group.add(m);
    }
  }
  const tr = new Float32Array(bin, meta.trees.off, meta.trees.n * 5), kinds = [[], [], []];
  for (let i = 0; i < tr.length; i += 5) kinds[tr[i + 4]].push([tr[i], tr[i + 1], tr[i + 2], tr[i + 3], hash(tr[i], tr[i + 2]) * 6.28]);
  // Yakında ayrıntılı model, NEAR'dan sonra üç tür tek ağda 8 üçgenlik ağaç
  const NEAR = 480;
  scatter('ladin', Props.createConiferGeometry(), kinds[0], NEAR, .14); scatter('yapraklı', Props.createBroadleafGeometry(), kinds[1], NEAR, .14); scatter('kavak', Props.createPoplarGeometry(), kinds[2], NEAR, .12);
  {
    const geo = Props.createFarTreeGeometry(), by = new Map(), shape = [[1, 1, PALETTE.conifer[1]], [1.55, .62, PALETTE.broadleaf[1]], [.62, 1.2, PALETTE.poplar[1]]].map(([w, h, c]) => [w, h, new THREE.Color(c)]), col = new THREE.Color();
    kinds.forEach((l, k) => l.forEach(t => { const q = Math.floor((t[0] - X0) / CH) + ',' + Math.floor((t[2] - Z0) / CH); (by.get(q) ?? by.set(q, []).get(q)).push([t, shape[k]]); }));
    for (const [, l] of by) {
      const m = new THREE.InstancedMesh(geo, propMat, l.length); m.name = 'uzak ağaçlar'; m.visible = false;
      l.forEach(([[x, y, z, s, ry], [w, h, c]], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.set(s * w, s * h, s * w); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, col.copy(c).multiplyScalar(.86 + .28 * hash(x, z))); });
      m.computeBoundingSphere(); lod.push({ m, near: NEAR, far: 2000, c: m.boundingSphere.center }); group.add(m);
    }
  }

  // --- Yol dokusu: bozuk asfaltta yama ve çukur, çakılda teker izi, toprakta çamurlu iz ve ortada ot ---
  {
    const paved = { p: [], u: [] }, by = new Map(), C = Object.fromEntries(Object.entries({ patch: '#3f4144', pale: '#77756f', hole: '#4d4338', edge: '#958976', crack: '#35373a', joint: '#6f6d66', rut: '#b9ae9b', loose: '#83786a', mud: '#5d432b', dry: '#99795a', weed: '#66803a' }).map(([k, v]) => [k, new THREE.Color(v)]));
    for (const r of meta.roads) if (r.kind === 'road' && /broken|gravel|dirt|town/.test(r.surface)) for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i], q = Math.floor(a[0] / 700) + ',' + Math.floor(a[2] / 700), o = by.get(q) ?? by.set(q, { p: [], c: [], w: [] }).get(q), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l, up = r.surface === 'broken' ? .045 : .07, R = n => hash(a[0] * .37 + n, b[2] * .53 + i);
      const P = (t, w) => { const x = a[0] + (b[0] - a[0]) * t + nx * w, z = a[2] + (b[2] - a[2]) * t + nz * w, g = hit(x, z); return [x, (g?.y ?? a[1]) + up, z]; };
      const add = (pts, col) => { if (pts.some(v => Math.abs(v[1] - a[1]) > 1.6)) return; for (let k = 2; k < pts.length; k++) for (const v of [pts[0], pts[k - 1], pts[k]]) { o.p.push(...v); o.c.push(col.r, col.g, col.b); o.w.push(wayKind(r.surface)); } };
      const strip = (w0, w1, col, j = .12, from = 0) => { if (from) { add([P(from, w0), P(from, 0), P(from, w1), P(1, w1), P(1, 0), P(1, w0)], col); return; } for (let t = 0; t < 3; t++) { const u = t / 3, v = (t + 1) / 3, e = (k, w) => w + (hash(i * 3 + k, w) - .5) * j; add([P(u, e(t, w0)), P(u, e(t, w1)), P(v, e(t + 1, w1)), P(v, e(t + 1, w0))], col); } };
      const blob = (t, w, s, col, sides = 6) => add(Array.from({ length: sides }, (_, k) => { const e = k / sides * 6.283, m = s * (.7 + .6 * R(k + t * 9)); return P(t + Math.cos(e) * m / l, clamp(w + Math.sin(e) * m, -r.half + .1, r.half - .1)); }), col);
      if (r.surface === 'broken') { for (const s of [-1, 1]) if (hash(i, s + r.pts[0][0]) < .45) { const w = s * r.half, d = s * (.25 + hash(i, w) * .7); add([P(.1, w), P(.35, w - d), P(.7, w - d * .8), P(.95, w)], C.edge); } if (R(11) < .45) { let w = (R(12) - .5) * r.half * 1.6, t = 0; for (let n = 0; n < 4; n++) { const v = clamp(w + (R(13 + n) - .5) * 1.1, -r.half, r.half); add([P(t, w - .035), P(t, w + .035), P(t + .25, v + .035), P(t + .25, v - .035)], C.crack); w = v; t += .25; } } if (R(1) < .7) { const w = (R(2) - .5) * r.half * 1.5, s = .5 + R(3) * .8, t = R(4) * .6; add([P(t, clamp(w - s, -r.half, r.half)), P(t, clamp(w + s, -r.half, r.half)), P(Math.min(1, t + .3 + R(5) * .3), clamp(w + s, -r.half, r.half)), P(Math.min(1, t + .3 + R(5) * .3), clamp(w - s, -r.half, r.half))], R(6) < .7 ? C.patch : C.pale); } for (const n of [0, 1]) if (R(7 + n * 20) < .42) { const t = R(8 + n * 20), w = (R(9 + n * 20) - .5) * r.half * 1.5, s = .25 + R(10 + n * 20) * .4; blob(t, w, s * 1.45, C.pale, 7); blob(t, w, s, C.hole); } }
      else if (r.shop) { for (let t = 0; t < 3; t++) for (let k = 0; k < 4; k++) { const W = j => (j / 2 - 1) * r.half, q = [P(t / 3, W(k)), P(t / 3, W(k + 1)), P((t + 1) / 3, W(k + 1)), P((t + 1) / 3, W(k))]; for (const j of [0, 1, 2, 0, 2, 3]) { const v = q[j]; paved.p.push(...v); paved.u.push(v[0] / 1.6, v[2] / 1.6); } } }
      else if (r.surface === 'town') { strip(-r.half, r.half, C.joint, 0, .97); if (i % 3 === 0) strip(-.03, .03, C.joint, 0); }
      else if (r.surface === 'gravel') { for (const s of [-1, 1]) strip(s * 1.05 - .3, s * 1.05 + .3, C.rut); if (R(1) < .4) blob(R(2), (R(3) - .5) * r.half * 1.5, .3 + R(4) * .5, C.loose, 5); }
      else { for (const s of [-1, 1]) strip(s * .95 - .32, s * .95 + .32, hash(Math.floor(i / 9), r.pts[0][0]) < .35 ? C.dry : C.mud); if (hash(Math.floor(i / 4), a[0] * 0 + r.pts[0][0]) < .8) strip(-.36, .36, C.weed, .4); if (R(5) < .16) blob(R(6), R(7) < .5 ? -.95 : .95, .55 + R(8) * .4, C.mud); }
    }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    for (const { p, c, w } of by.values()) if (p.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('zemin', new THREE.Uint8BufferAttribute(w, 1)); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.name = 'yol dokusu'; m.receiveShadow = true; lod.push({ m, near: 0, far: 1100, c: g.boundingSphere.center }); group.add(m); }
    if (paved.p.length) { // ana cadde: gri kilit parke
      const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n; const x = cv.getContext('2d'); x.fillStyle = '#6d6a65'; x.fillRect(0, 0, n, n);
      for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) { const v = 132 + hash(i, j * 7) * 34, o = j % 2 * 16; x.fillStyle = `rgb(${v},${v - 3},${v - 9})`; for (const e of [0, -n]) x.fillRect(i * 32 + o + 1 + e, j * 16 + 1, 30, 14); }
      const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(paved.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(paved.u, 2)); g.computeVertexNormals(); g.setAttribute('zemin', new THREE.Uint8BufferAttribute(new Array(paved.p.length / 3).fill(1), 1));
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.name = 'parke'; m.receiveShadow = true; group.add(m);
    }
  }
  const { rails, blocks, poles } = data.barriers();
  scatter('oto korkuluk', Props.createGuardrailGeometry(), rails, 650); scatter('beton bariyer', Props.createBarrierGeometry(), blocks, 650); scatter('aydınlatma', Props.createPoleGeometry(), poles, 650);

  // --- Kent çevre yolunun taş kaplı istinat duvarları (yamaç kesilen yerde), üstünde boru korkuluk ---
  {
    const p = [], c = [], stones = PALETTE.stone.map(h => new THREE.Color(h).multiplyScalar(.8)), cap = new THREE.Color('#aaa79e'), pipe = new THREE.Color('#4b5a6b');
    const quad = (a, b, d, e, k) => { for (const v of [a, b, d, a, d, e]) { p.push(...v); c.push(k.r, k.g, k.b); } };
    for (const r of meta.roads) if (r.wall) for (const s of [-1, 1]) {
      const at = r.pts.map((q, i) => { const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l * s, nz = (b[0] - a[0]) / l * s, o = r.half + (q[3] ?? 0) + 1.4, g = d => hit(q[0] + nx * (o + d), q[2] + nz * (o + d)), f = g(.4); if (!f || f.road || [2, 5, 8].some(d => g(d)?.road)) return null; return { x: q[0] + nx * o, z: q[2] + nz * o, nx, nz, y: q[1], h: Math.min(11, Math.max(g(2.2)?.y ?? 0, g(4)?.y ?? 0) - q[1]) }; });
      const ok = at.map(q => q && q.h > 2.4), run = ok.map((v, i) => v && (ok[i - 1] && (ok[i - 2] || ok[i + 1]) || ok[i + 1] && ok[i + 2]));
      const top = at.map((q, i) => { if (!run[i]) return 0; let h = 0, n = 0; for (let j = i - 2; j <= i + 2; j++) if (run[j]) h += at[j].h, n++; return q.y + h / n + .3; });
      for (let i = 1; i < at.length; i++) if (run[i] && run[i - 1]) {
        const A = at[i - 1], B = at[i], P = (u, v, out = 0) => { const lo = A.y + (B.y - A.y) * u - .6, hi = top[i - 1] + (top[i] - top[i - 1]) * u, t = lo + (hi - lo) * v, k = out - v * .35; return [A.x + (B.x - A.x) * u - (A.nx + (B.nx - A.nx) * u) * k, t, A.z + (B.z - A.z) * u - (A.nz + (B.nz - A.nz) * u) * k]; };
        const rows = Math.max(2, Math.round((top[i] - B.y) / 1.1)), f = (...q) => s > 0 ? quad(...q) : quad(q[1], q[0], q[3], q[2], q[4]);
        for (let y = 0; y < rows; y++) for (let x = 0; x < 3; x++) { const o = (y % 2) * .16, u0 = Math.max(0, x / 3 - o), u1 = x === 2 ? 1 : (x + 1) / 3 - o; f(P(u0, y / rows), P(u1, y / rows), P(u1, (y + 1) / rows), P(u0, (y + 1) / rows), stones[Math.floor(hash(i * 7 + x, y + A.x) * 3)].clone().multiplyScalar(.88 + .24 * hash(x + i, y * 3 + s))); }
        const up = (q, d, back) => [q[0], q[1] + d, q[2]], a = P(0, 1), b = P(1, 1), a2 = P(0, 1, -.6), b2 = P(1, 1, -.6); f(a, b, b2, a2, cap);
        for (const [y0, y1] of [[.5, .57], [.95, 1.03]]) { const m0 = P(0, 1, -.25), m1 = P(1, 1, -.25); quad(up(m0, y0), up(m1, y0), up(m1, y1), up(m0, y1), pipe); }
        for (const u of [0, .5]) { const m0 = P(u, 1, -.25), m1 = P(u + .012, 1, -.25); quad(m0, m1, up(m1, 1), up(m0, 1), pipe); }
      }
    }
    if (p.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'istinat duvarları'; m.castShadow = m.receiveShadow = true; group.add(m); }
  }
  // --- Yol kenarı: dış virajlarda oklu levhalar, kaya kesiminin dibinde dökülmüş taşlar ---
  {
    const arrows = { 1: [], [-1]: [] }, rocks = [], center = meta.landmarks.center;
    for (const r of meta.roads) if (r.kind === 'road' && r.half > 3.5) for (let i = 4; i < r.pts.length - 4; i++) {
      const q = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - q[0], b[2] - q[2]) || 1, ux = (b[0] - q[0]) / l, uz = (b[2] - q[2]) / l, half = r.half + (q[3] ?? 0), k = bend(r.pts, i), side = (s, o) => [q[0] - uz * s * (half + o), q[2] + ux * s * (half + o)];
      if (Math.abs(k) > 1 / 48 && i % 2 === 0 && Math.hypot(q[0] - center[0], q[2] - center[2]) > 500) { const [x, z] = side(-Math.sign(k), 1.6), g = hit(x, z); if (g && g.road !== true && Math.abs(g.y - q[1]) < 1.5) arrows[Math.sign(k)].push([x, g.y, z, 1, Math.atan2(-ux, -uz)]); }
      if (r.wild) for (const s of [-1, 1]) if ((hit(...side(s, 6))?.y ?? 0) - q[1] > 4) for (let n = 0; n < 3; n++) if (hash(i * 3 + n, q[0] + s) < .22) { const [x, z] = side(s, .8 + hash(i, n + s) * 1.6), g = hit(x, z); if (g && g.road !== true) rocks.push([x, g.y - .1, z, .22 + hash(z, x) ** 2 * .6, hash(x, n) * 6]); }
    }
    for (const d of [1, -1]) scatter('viraj levhası', Props.createChevronGeometry(d), arrows[d], 700);
    scatter('dökülen taş', Props.createRockGeometry(), rocks, 500, .1);
  }

  // --- Binalar ve simge yapılar ---
  const put = (o, x, z, ry = 0, dy = 0) => { o.position.set(x, (hit(x, z)?.y ?? 0) + dy, z); o.rotation.y = ry; group.add(o); return o; };
  { // 300 m'lik bölgeler halinde, uzakta gizlenir
    const by = new Map(); for (const b of meta.buildings) if (b.k !== 9) { const k = Math.floor(b.p[0][0] / 300) + ',' + Math.floor(b.p[0][1] / 300); (by.get(k) ?? by.set(k, []).get(k)).push(b); }
    for (const [k, l] of by) { const t = buildTown(l), c = new THREE.Box3().setFromObject(t).getCenter(new THREE.Vector3()); t.name = 'binalar ' + k; lod.push({ m: t, near: 0, far: 4200, c }); lod.push({ m: t.getObjectByName('town-detail'), near: 0, far: 420, c }); group.add(t); }
  }
  scatter('çit', Props.createWoodFenceGeometry(), meta.fences ?? [], 600, .1); scatter('odun', Props.createWoodpileGeometry(), meta.wood ?? [], 500, .08);
  {
    const paint = ['#e8e6df', '#b9bdc0', '#8d2f2a', '#2e4a72', '#5b6064', '#c9b98f', '#3f5f49', '#d8d9d6'], l = meta.buildings.filter(b => b.k === 9), geo = Props.createCarGeometry(), by = new Map(); for (const b of l) { const k = Math.floor(b.p[0][0] / 200) + ',' + Math.floor(b.p[0][1] / 200); (by.get(k) ?? by.set(k, []).get(k)).push(b); }
    for (const q of by.values()) { const cars = new THREE.InstancedMesh(geo, propMat, q.length); q.forEach((b, i) => { dummy.position.set((b.p[0][0] + b.p[2][0]) / 2, b.lo, (b.p[0][1] + b.p[2][1]) / 2); dummy.rotation.set(-b.rx, b.ry, 0, 'YXZ'); dummy.scale.setScalar(1); dummy.updateMatrix(); cars.setMatrixAt(i, dummy.matrix); cars.setColorAt(i, new THREE.Color(paint[b.c % 8])); }); cars.computeBoundingSphere(); cars.name = 'park etmiş arabalar'; cars.castShadow = true; lod.push({ m: cars, near: 0, far: 450, c: cars.boundingSphere.center }); group.add(cars); }
  }
  { // Merkezde desenli kaldırım ve bordür
    const p = [], c = [], tone = ['#a8948a', '#b5aa92', '#a39a92'].map(h => new THREE.Color(h)), kerb = new THREE.Color('#c9c7be'), q4 = (a, b, d, e, k) => { for (const v of [a, b, d, a, d, e]) { p.push(...v); c.push(k.r, k.g, k.b); } }, C = meta.landmarks.center;
    for (const r of meta.roads) if (r.kind === 'road' && !r.wall) for (const s of [-1, 1]) for (let i = 3; i < r.pts.length - 2; i++) {
      const a = r.pts[i - 1], b = r.pts[i]; if (Math.hypot(a[0] - C[0], a[2] - C[2]) > 600) continue; const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, d = r.pts[i + 1], e = r.pts[i - 2], n = (u, v) => { const m = Math.hypot(v[0] - u[0], v[2] - u[2]) || 1; return [-(v[2] - u[2]) / m * s, (v[0] - u[0]) / m * s]; }, na = n(e, b), nb = n(a, d), P = (q, m, o, up) => { const x = q[0] + m[0] * o, z = q[2] + m[1] * o; return [x, (hit(x, z)?.y ?? q[1]) + up, z]; }, h = r.half + (a[3] ?? 0);
      if (hit(a[0] + na[0] * (h + 1.6), a[2] + na[1] * (h + 1.6))?.road || hit(b[0] + nb[0] * (h + 1.6), b[2] + nb[1] * (h + 1.6))?.road) continue;
      const f = (...q) => s > 0 ? q4(q[3], q[2], q[1], q[0], q[4]) : q4(...q), a0 = P(a, na, h + .08, .13), b0 = P(b, nb, h + .08, .13), a1 = P(a, na, h + 1.95, .13), b1 = P(b, nb, h + 1.95, .13); if (Math.abs(a1[1] - a0[1]) > .9 || Math.abs(b1[1] - b0[1]) > .9) continue;
      const ak = [a0[0], a0[1] - .2, a0[2]], bk = [b0[0], b0[1] - .2, b0[2]]; f(a0, b0, bk, ak, kerb); const m = (u, v, t) => u.map((x, k) => x + (v[k] - x) * t); for (let t = 0; t < 3; t++) { const u = m(a0, b0, t / 3), v = m(a0, b0, (t + 1) / 3), w = m(a1, b1, (t + 1) / 3), y = m(a1, b1, t / 3); f(u, y, w, v, tone[(i + t) % 3]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'kaldırımlar'; m.receiveShadow = true; group.add(m);
  }
  if (meta.signs?.length) group.add(createShopSigns(meta.signs));
  for (const b of meta.buildings) if (b.k === 1) {
    // en uzun kenara göre hizala
    let best = [0, 0]; b.p.forEach((p, i) => { const q = b.p[(i + 1) % b.p.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best[0]) best = [l, Math.atan2(-(q[1] - p[1]), q[0] - p[0])]; });
    const c = Math.cos(best[1]), s = Math.sin(best[1]), u = b.p.map(p => p[0] * c - p[1] * s), v = b.p.map(p => p[0] * s + p[1] * c), mm = a => [Math.min(...a), Math.max(...a)], [u0, u1] = mm(u), [v0, v1] = mm(v), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    const m = LM.createMosque({ w: u1 - u0, d: v1 - v0, wall: b.hi - b.lo }); m.position.set(cu * c + cv * s, b.lo, -cu * s + cv * c); m.rotation.y = best[1]; m.name = b.name ?? 'cami'; group.add(m);
  }
  const L = meta.landmarks;
  if (L.castle) { const k = LM.createSavsatCastle(); k.position.set(...L.castle); k.name = 'Şavşat Kalesi'; group.add(k); }
  for (const r of meta.roads) {
    if (r.kind === 'bridge') { const lo = Math.min(...r.pts.map(p => hit(p[0], p[2])?.y ?? 0)); const b = LM.createBridge(r.pts, r.half, { pierBottom: lo - 3 }); b.name = 'köprü'; group.add(b); }
  }
  const pace = { last: 0, sum: 0, n: 0 }, roadside = addRoadside({ meta, group, hit, scatter, lod }); addSeyir({ meta, group, hit, lod });
  const map = {
    roadside,
    group, meta, bin, base, routes: meta.routes, roads: meta.roads, groundAt, heightAt, put, hit,
    toLatLon, fromLatLon,
    colliders: data.colliders, track: (id, reverse) => createTrack(data, id, reverse),
    /** Rota başlangıcı: konum + bakış açısı (rotation.y, ileri = +Z). */
    spawn(id = 'savsat') { const p = meta.routes.find(r => r.id === id).points, a = p[4], b = p[7]; return { position: [a[0], a[1] + .6, a[2]], heading: Math.atan2(b[0] - a[0], b[2] - a[2]) }; },
    /** Her karede çağır: uzaktaki ağaçları gizler. */
    update(cam) {
      // Zayıf bilgisayarda görüş mesafesi kendiliğinden kısalır, hızlanınca geri açılır
      const now = performance.now(), dt = now - pace.last; pace.last = now;
      if (dt < 250) { pace.sum += dt; if (++pace.n === 60) { const ms = pace.sum / 60; pace.sum = pace.n = 0; map.quality = clamp(map.quality + (ms > 26 ? -.12 : ms < 18.5 ? .04 : 0), .4, 1); } }
      const k = map.quality; for (const l of lod) { const d = l.c.distanceTo(cam.position); l.m.visible = d >= l.near * k && d < l.far * k; }
    },
    quality: 1,
  };
  decorate(map, L, scatter, (o, far) => lod.push({ m: o, near: 0, far, c: o.position }));
  // Haritada hiçbir şey kımıldamaz: konumlar bir kez hesaplanır, her karede yeniden değil
  group.updateMatrixWorld(true); group.updateMatrixWorld = () => {}; const add = group.add; group.add = (...o) => { add.apply(group, o); o.forEach(q => q.updateMatrixWorld(true)); return group; };
  return map;
}

// Tabelalar ve köy yaşamı
function decorate(map, L, scatter, hide) {
  const { group, put, routes, hit } = map, main = routes[0].points;
  const nearest = q => main.reduce((m, p, i) => { const d = Math.hypot(p[0] - q[0], p[2] - q[2]); return d < m[1] ? [i, d] : m; }, [0, 1e9]);
  const sign = (i, lines, kind, dir = 1) => { i = Math.max(1, Math.min(main.length - 2, i)); const a = main[i], b = main[i + dir], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = a[3] + 2.1, x = a[0] - (b[2] - a[2]) / l * o, z = a[2] + (b[0] - a[0]) / l * o; hide(put(LM.createSign(lines, { kind }), x, z, Math.atan2(a[0] - b[0], a[2] - b[2])), 700); };
  // Yalnızca gerçekte görülen levha metinleri (docs/artvin-referans.md, bölüm 3)
  const at = (lat, lon) => nearest([(lon - 42.3569) * 83600, 0, (41.2525 - lat) * 111195])[0];
  sign(at(41.2557, 42.3355), ['↑ Ardahan', '↑ Kars'], 'direction', -1);
  sign(at(41.2589, 42.3214), [{ text: 'Karagöl', arrow: 'right', box: true }, { text: 'Veliköy', arrow: 'right' }], 'direction');
  sign(at(41.2691, 42.2815), ['Bahçecik'], 'town');
  sign(at(41.2838, 42.2317) - 6, ['← Artvin', '← Rize', '← Trabzon', 'Meydancık →'], 'direction');
  // Köy levhaları: adlar ve uzaklıklar OSM'den, direğin yeri ayrıma göre hesaplandı
  for (const s of map.meta.roadSigns ?? []) { const o = s.half + 2.1; hide(put(LM.createSign(s.lines, { kind: s.kind }), s.at[0] - s.dir[1] * o, s.at[2] + s.dir[0] * o, Math.atan2(-s.dir[0], -s.dir[1])), 700); }
  // Meydan: birkaç ladin ve yüksek projektör direği (2011 fotoğraflarına göre; bugünkü düzeni doğrulanmadı)
  {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), C = L.center, inB = (x, z, m) => map.meta.buildings.some(b => Math.abs(b.p[0][0] - x) < 60 && b.p.some((p, i) => { const q = b.p[(i + 1) % b.p.length], dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < m; })), spots = [];
    for (let k = 0; k < 900 && spots.length < 5; k++) { const a = k * 2.4, r = 6 + k * .07, x = C[0] + Math.cos(a) * r, z = C[2] + Math.sin(a) * r; if (hit(x, z)?.surface !== 'town' || !map.roads.every(q => q.pts.every(p => Math.hypot(p[0] - x, p[2] - z) > q.half + 4.5)) || inB(x, z, 4) || spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 5)) continue; spots.push([x, z]); }
    spots.forEach(([x, z], i) => { const m = new THREE.Mesh(i ? Props.createConiferGeometry() : Props.createPoleGeometry(), mat); m.castShadow = true; m.scale.setScalar(i ? .75 : 1.9); put(m, x, z, i); });
  }
  // Geniş ceplerde bekleyen kamyonlar
  for (const [lat, lon, colour, side] of [[41.2589, 42.3206, '#b5402f', 1], [41.25895, 42.3202, '#d8d5cb', 1], [41.2838, 42.2322, '#2f6a9a', 1]]) {
    const i = Math.min(main.length - 3, at(lat, lon)), a = main[i], b = main[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, spot = [side, -side].map(s => { const o = a[3] + 2.6, x = a[0] - (b[2] - a[2]) / l * o * s, z = a[2] + (b[0] - a[0]) / l * o * s; return { x, z, s, d: Math.abs((hit(x, z)?.y ?? 1e4) - a[1]) }; }).sort((p, q) => p.d - q.d)[0];
    if (spot.d < 1.6) put(Props.createTruck(colour), spot.x, spot.z, Math.atan2((b[0] - a[0]) * spot.s, (b[2] - a[2]) * spot.s));
  }
  // Çayırlarda inekler, ot yığınları ve arı kovanları
  const free = (x, z, m) => !map.roads.some(q => q.pts.some(p => Math.abs(p[0] - x) < m && Math.abs(p[2] - z) < m));
  const hay = Props.createHayGeometry(), hive = Props.createBeehiveGeometry(), hays = [], hives = [], drop = (l, x, z, a = 0) => l.push([x, hit(x, z)?.y ?? 0, z, 1, a]);
  const line = [...main, ...(map.meta.spurs ?? []).flat().map(q => [q[0], 0, q[1]]), ...(map.meta.villages ?? []).flatMap(v => Array(40).fill(v.at))];
  for (let k = 0, cows = 0; k < 2600 && cows < 190; k++) {
    const q = line[Math.floor(hash(k, 1) * line.length)], a = hash(k, 2) * 6.28, r = 16 + hash(k, 3) * 130, x = q[0] + Math.cos(a) * r, z = q[2] + Math.sin(a) * r, g = hit(x, z); if (!g || !['grass', 'meadow', 'field'].includes(g.surface) || Math.abs((hit(x + 4, z)?.y ?? 1e9) - g.y) > 1.8 || Math.abs((hit(x, z + 4)?.y ?? 1e9) - g.y) > 1.8 || !free(x, z, 9)) continue;
    cows++; const t = k % 5; if (t < 2) hide(put(Props.createCow(), x, z, a), 450); else if (t < 4) drop(hays, x, z, a); else for (let i = 0; i < 6; i++) drop(hives, x + (i % 3) * 1.3, z + (i > 2 ? 1.5 : 0));
  }
  scatter('ot yığını', hay, hays, 700); scatter('kovan', hive, hives, 450);
}
