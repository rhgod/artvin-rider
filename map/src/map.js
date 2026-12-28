// Artvin haritasını yükler. Birim metre, Y yukarı, x doğu, z güney.
import * as THREE from 'three';
import { loadMapData, hash } from './data.js';
import { createTrack } from './track.js';
import { PALETTE } from './palette.js';
import * as Props from './props.js';
import { buildTown } from './buildings.js';
const LM = Object.values(import.meta.glob('./landmarks.js', { eager: true }))[0] ?? {}; // GECICI

const CH = 500;

export async function loadArtvinMap({ base = './data/' } = {}) {
  const data = await loadMapData(base), { meta, bin, hit, groundAt, heightAt } = data;
  const group = new THREE.Group(); group.name = 'artvin';
  const [X0, Z0] = meta.bounds, SURF = meta.surfaces;

  // --- Arazi: yüz başına renk, köşeli görünüm ---
  const shades = SURF.map(s => (PALETTE.surfaces[s] ?? PALETTE.surfaces.grass).map(c => new THREE.Color(c)));
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const h of meta.chunks) {
    const { positions: pos, indices: idx, surfaces: surf } = data.chunks.get(h.k);
    const p = new Float32Array(h.nt * 9), n = new Float32Array(h.nt * 9), c = new Uint8Array(h.nt * 9);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let t = 0; t < h.nt; t++) {
      const v = [A, B, C]; for (let k = 0; k < 3; k++) { v[k].fromArray(pos, idx[t * 3 + k] * 3).toArray(p, t * 9 + k * 3); }
      const hx = hash(Math.round(A.x + C.x), Math.round(B.z)), sh = shades[surf[t]], col = sh[Math.floor(hx * sh.length)];
      B.sub(A); C.sub(A); B.cross(C).normalize();
      const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
      for (let k = 0; k < 3; k++) { B.toArray(n, t * 9 + k * 3); c.set([r, g, b], t * 9 + k * 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
    const m = new THREE.Mesh(g, terrainMat); m.receiveShadow = true; m.name = 'arazi ' + h.k; group.add(m);
  }

  // --- Dereler ---
  {
    const p = []; for (const r of meta.rivers) for (let i = 1; i < r.pts.length; i++) {
      const e = k => { const a = r.pts[Math.max(0, k - 1)], b = r.pts[Math.min(r.pts.length - 1, k + 1)], q = r.pts[k], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, w = r.half + 1.6; return [[q[0] - (b[2] - a[2]) / l * w, q[1], q[2] + (b[0] - a[0]) / l * w], [q[0] + (b[2] - a[2]) / l * w, q[1], q[2] - (b[0] - a[0]) / l * w]]; };
      const [a, b] = e(i - 1), [c, d] = e(i); p.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: PALETTE.water.stream ?? '#6f9a97', shininess: 70, specular: 0x445555, flatShading: true, side: THREE.DoubleSide })); m.name = 'dereler'; m.receiveShadow = true; group.add(m);
  }

  // --- Yol çizgileri ---
  {
    const p = [], quad = (a, b, off, w) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, q = (s, o) => { const x = s[0] + nx * o, z = s[2] + nz * o; return [x, (hit(x, z)?.y ?? s[1]) + .05, z]; }; const [A, B, C, D] = [q(a, off - w), q(a, off + w), q(b, off + w), q(b, off - w)]; if (Math.max(...[A, B, C, D].map(v => Math.abs(v[1] - a[1]))) > 2) return; p.push(...A, ...B, ...C, ...A, ...C, ...D); };
    for (const r of meta.roads) if (r.kind === 'road' && r.surface === 'asphalt' && r.half > 3) for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i]; if (i < 3 || i > r.pts.length - 3) continue; // kavşakları boş bırak
      if (i % 2) quad(a, [(a[0] * .4 + b[0] * .6), 0, (a[2] * .4 + b[2] * .6)], 0, .07);
      if (r.half > 3.5) { quad(a, b, r.half - .3, .07); quad(a, b, -r.half + .3, .07); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: PALETTE.roadLine, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.name = 'yol çizgileri'; m.receiveShadow = true; group.add(m);
  }

  // --- Örneklenmiş nesneler (parça parça, uzakta gizlenir) ---
  const lod = [], dummy = new THREE.Object3D(), propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  function scatter(name, geo, items, far, tint = 0) {
    const by = new Map(); for (const it of items) { const k = Math.floor((it[0] - X0) / CH) + ',' + Math.floor((it[2] - Z0) / CH); (by.get(k) ?? by.set(k, []).get(k)).push(it); }
    for (const [, l] of by) {
      const m = new THREE.InstancedMesh(geo, propMat, l.length); m.name = name; m.castShadow = true;
      l.forEach(([x, y, z, s = 1, ry = 0, rz = 0], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, rz, 'YXZ'); dummy.scale.setScalar(s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (tint) { const v = 1 - tint + 2 * tint * hash(x, z); m.setColorAt(i, new THREE.Color(v, v, v)); } });
      m.computeBoundingSphere(); lod.push({ m, far, c: m.boundingSphere.center }); group.add(m);
    }
  }
  const tr = new Float32Array(bin, meta.trees.off, meta.trees.n * 5), kinds = [[], [], []];
  for (let i = 0; i < tr.length; i += 5) kinds[tr[i + 4]].push([tr[i], tr[i + 1], tr[i + 2], tr[i + 3], hash(tr[i], tr[i + 2]) * 6.28]);
  scatter('ladin', Props.createConiferGeometry(), kinds[0], 1800, .14); scatter('yapraklı', Props.createBroadleafGeometry(), kinds[1], 1800, .14);
  scatter('kavak', (Props.createPoplarGeometry ?? Props.createBroadleafGeometry)(), kinds[2], 1800, .12);

  const { rails, blocks, poles } = data.barriers();
  scatter('oto korkuluk', Props.createGuardrailGeometry(), rails, 900); scatter('beton bariyer', Props.createBarrierGeometry(), blocks, 900); scatter('aydınlatma', Props.createPoleGeometry(), poles, 900);

  // --- Binalar ve simge yapılar ---
  const put = (o, x, z, ry = 0, dy = 0) => { o.position.set(x, (hit(x, z)?.y ?? 0) + dy, z); o.rotation.y = ry; group.add(o); return o; };
  const town = buildTown(meta.buildings); town.name = 'binalar'; group.add(town);
  for (const b of meta.buildings) if (b.k === 1 && LM.createMosque) {
    // en uzun kenara göre hizala
    let best = [0, 0]; b.p.forEach((p, i) => { const q = b.p[(i + 1) % b.p.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best[0]) best = [l, Math.atan2(-(q[1] - p[1]), q[0] - p[0])]; });
    const c = Math.cos(best[1]), s = Math.sin(best[1]), u = b.p.map(p => p[0] * c - p[1] * s), v = b.p.map(p => p[0] * s + p[1] * c), mm = a => [Math.min(...a), Math.max(...a)], [u0, u1] = mm(u), [v0, v1] = mm(v), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    const m = LM.createMosque({ w: u1 - u0, d: v1 - v0, wall: b.hi - b.lo }); m.position.set(cu * c + cv * s, b.lo, -cu * s + cv * c); m.rotation.y = best[1]; m.name = b.name ?? 'cami'; group.add(m);
  }
  const L = meta.landmarks;
  if (L.castle && LM.createSavsatCastle) put(LM.createSavsatCastle(), L.castle[0], L.castle[2], 0).name = 'Şavşat Kalesi';
  for (const r of meta.roads) {
    if (r.kind === 'bridge' && LM.createBridge) { const lo = Math.min(...r.pts.map(p => hit(p[0], p[2])?.y ?? 0)); const b = LM.createBridge(r.pts, r.half, { pierBottom: lo - 3 }); b.name = 'köprü'; group.add(b); }
    if (r.kind === 'tunnel' && LM.createTunnelPortal) for (const [a, b] of [[r.pts[0], r.pts[1]], [r.pts.at(-1), r.pts.at(-2)]]) {
      if (!meta.roads.some(q => q.kind === 'road' && [q.pts[0], q.pts.at(-1)].some(p => p[0] === a[0] && p[2] === a[2]))) continue;
      const t = LM.createTunnelPortal(r.half); t.position.set(a[0], a[1], a[2]); t.rotation.y = Math.atan2(a[0] - b[0], a[2] - b[2]); t.name = 'tünel'; group.add(t);
    }
  }
  const map = {
    group, meta, routes: meta.routes, roads: meta.roads, groundAt, heightAt, put, hit,
    colliders: data.colliders, track: id => createTrack(data, id),
    /** Rota başlangıcı: konum + bakış açısı (rotation.y, ileri = +Z). */
    spawn(id = 'savsat') { const p = meta.routes.find(r => r.id === id).points, a = p[4], b = p[7]; return { position: [a[0], a[1] + .6, a[2]], heading: Math.atan2(b[0] - a[0], b[2] - a[2]) }; },
    /** Her karede çağır: uzaktaki ağaçları gizler. */
    update(cam) { for (const l of lod) l.m.visible = l.c.distanceTo(cam.position) < l.far; },
  };
  decorate(map, L); return map;
}

// Tabelalar ve köy yaşamı
function decorate(map, L) {
  const { group, put, routes, hit } = map, main = routes[0].points;
  const nearest = q => main.reduce((m, p, i) => { const d = Math.hypot(p[0] - q[0], p[2] - q[2]); return d < m[1] ? [i, d] : m; }, [0, 1e9]);
  const sign = (i, lines, kind, dir = 1) => { if (!LM.createSign) return; i = Math.max(1, Math.min(main.length - 2, i)); const a = main[i], b = main[i + dir], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = a[3] + 2.1, x = a[0] - (b[2] - a[2]) / l * o, z = a[2] + (b[0] - a[0]) / l * o; put(LM.createSign(lines, { kind }), x, z, Math.atan2(a[0] - b[0], a[2] - b[2])); };
  const ic = nearest(L.center)[0]; sign(ic - 60, ['ŞAVŞAT'], 'town'); sign(ic + 70, ['ARTVİN', 'ARDANUÇ'], 'direction');
  if (L.castle) sign(nearest(L.castle)[0] - 30, ['ŞAVŞAT KALESİ'], 'brown');
  for (const p of map.meta.places) if (p.kind === 'village') { const [i, d] = nearest(p.at); if (d < 500) sign(i - 25, [p.name.toLocaleUpperCase('tr')], 'town'); }
  // Çayırlarda inekler, ot yığınları ve arı kovanları
  const free = (x, z, m) => !map.roads.some(q => q.pts.some(p => Math.abs(p[0] - x) < m && Math.abs(p[2] - z) < m));
  const hay = Props.createHayGeometry(), hive = Props.createBeehiveGeometry(), mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (let k = 0, cows = 0; k < 1500 && cows < 120; k++) {
    const q = main[Math.floor(hash(k, 1) * main.length)], a = hash(k, 2) * 6.28, r = 16 + hash(k, 3) * 130, x = q[0] + Math.cos(a) * r, z = q[2] + Math.sin(a) * r, g = hit(x, z); if (!g || !['grass', 'meadow', 'field'].includes(g.surface) || Math.abs((hit(x + 4, z)?.y ?? 1e9) - g.y) > 1.8 || Math.abs((hit(x, z + 4)?.y ?? 1e9) - g.y) > 1.8 || !free(x, z, 9)) continue;
    cows++; const t = k % 5; if (t < 2) put(Props.createCow(), x, z, a); else if (t < 4) { const m = new THREE.Mesh(hay, mat); m.castShadow = true; put(m, x, z, a); } else for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(hive, mat); m.castShadow = true; put(m, x + (i % 3) * 1.3, z + (i > 2 ? 1.5 : 0)); }
  }
}
