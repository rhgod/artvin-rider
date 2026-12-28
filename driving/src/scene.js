// Low poly görünüm: arazi, yol, ağaçlar, dere, araç modeli.
import * as THREE from 'three';
import { BOUNDS, WATER_Y } from './track.js';
import { CAR } from './vehicle.js';

const mat = (color, extra) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

function box(parent, material, w, h, d, x, y, z, rx = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; parent.add(m); return m;
}

function terrainMesh({ vertices, indices, roadDist }) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  const flat = geo.toNonIndexed(); flat.computeVertexNormals();
  const p = flat.attributes.position, n = flat.attributes.normal, colors = new Float32Array(p.count * 3), c = new THREE.Color();
  const grass = ['#4f8a48', '#5d9750', '#457d45', '#6a9f55'].map((h) => new THREE.Color(h));
  const rock = ['#7d7a70', '#8b867a', '#6f6d66'].map((h) => new THREE.Color(h));
  const dirt = new THREE.Color('#9a8763'), meadow = ['#86b558', '#94bf60'].map((h) => new THREE.Color(h));
  const rand = rng(7);
  for (let i = 0; i < p.count; i += 3) {
    const y = p.getY(i), slope = n.getY(i), near = Math.min(roadDist[indices[i]], roadDist[indices[i + 1]], roadDist[indices[i + 2]]);
    if (near < 1.4) c.copy(dirt);
    else if (slope < 0.68) c.copy(rock[(rand() * 3) | 0]);
    else if (y > 182) c.copy(meadow[(rand() * 2) | 0]);
    else c.copy(grass[(rand() * 4) | 0]);
    c.offsetHSL(0, 0, (rand() - 0.5) * 0.03);
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const m = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.receiveShadow = true;
  return m;
}

function ribbonMesh({ vertices, indices }, material, colorAt) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1)); geo.computeVertexNormals();
  if (colorAt) {
    const col = new Float32Array(vertices.length), c = new THREE.Color();
    for (let i = 0; i < vertices.length / 3; i++) c.set(colorAt(i >> 1)).toArray(col, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const m = new THREE.Mesh(geo, material); m.receiveShadow = true; return m;
}

function scatter(scene, track) {
  const rand = rng(42), spots = [], rocks = [];
  for (let i = 0; i < 9000 && spots.length < 1500; i++) {
    const x = BOUNDS.minX + 6 + rand() * (BOUNDS.maxX - BOUNDS.minX - 12), z = BOUNDS.minZ + 6 + rand() * (BOUNDS.maxZ - BOUNDS.minZ - 12);
    const n = track.nearest(x, z), y = track.terrainHeight(x, z, n);
    if (n.dist < n.half + 5 || y < 5) continue;
    if (y > 184 && rand() < 0.88) continue;
    if (rocks.length < 160 && rand() < 0.1) { rocks.push([x, y, z]); continue; }
    spots.push([x, y, z]);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const put = (geo, material, list, fn) => {
    const im = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((p, i) => { fn(p, i); im.setMatrixAt(i, m); if (material.userData.vary) im.setColorAt(i, c.set('#fff').multiplyScalar(0.78 + ((i * 37) % 10) / 28)); });
    im.castShadow = true; im.frustumCulled = false; scene.add(im);
  };
  // Artvin ladinleri: ince uzun, iki katlı koni
  const sizes = spots.map(() => 0.75 + rand() * 0.8);
  const tree = (h) => ([x, y, z], i) => m.compose(v.set(x, y + h * sizes[i], z), q.setFromAxisAngle(up, i), s.setScalar(sizes[i]));
  const leaf = mat('#2f6b45'); leaf.userData.vary = true; const leaf2 = mat('#3a7c4e'); leaf2.userData.vary = true;
  put(new THREE.CylinderGeometry(0.16, 0.24, 2, 5), mat('#5b4330'), spots, tree(0.6));
  put(new THREE.ConeGeometry(1.7, 4.6, 6), leaf, spots, tree(3.4));
  put(new THREE.ConeGeometry(1.15, 3.8, 6), leaf2, spots, tree(5.7));
  put(new THREE.DodecahedronGeometry(1), mat('#88837a'), rocks, ([x, y, z], i) =>
    m.compose(v.set(x, y + 0.2, z), q.setFromAxisAngle(up, i * 1.7), s.set(0.7 + (i % 5) * 0.35, 0.6 + (i % 3) * 0.3, 0.8 + (i % 4) * 0.3)));
}

/** Yayla evleri ve bitiş kapısı */
function yayla(scene, track) {
  const end = track.road.at(-1), wood = mat('#8a5a35'), dark = mat('#5e3d26'), roof = mat('#8f3b2e'), white = mat('#f4f1e4');
  for (const [dx, dz, r] of [[14, 24, 0.3], [-12, 30, -0.2], [28, 8, 0.9], [-34, 32, 0.5]]) {
    const x = end.x + dx, z = end.z + dz, g = new THREE.Group();
    g.position.set(x, track.terrainHeight(x, z), z); g.rotation.y = r;
    box(g, mat('#9b968a'), 6, 2.4, 5, 0, 0.6, 0);
    box(g, wood, 6.6, 2.6, 5.6, 0, 3.1, 0);
    for (const s of [-1.8, 0, 1.8]) box(g, dark, 0.8, 1, 0.1, s, 3.2, -2.85);
    const top = new THREE.Mesh(new THREE.ConeGeometry(5.4, 2.4, 4), roof);
    top.position.y = 5.6; top.rotation.y = Math.PI / 4; top.castShadow = true; g.add(top);
    scene.add(g);
  }
  const f = track.road[Math.round(track.finish / track.step)], gate = new THREE.Group();
  gate.position.set(f.x, f.y, f.z); gate.rotation.y = Math.atan2(f.dx, f.dz);
  const w = f.half + 1;
  box(gate, wood, 0.4, 5.4, 0.4, w, 2.7, 0); box(gate, wood, 0.4, 5.4, 0.4, -w, 2.7, 0);
  box(gate, white, w * 2 + 0.6, 1.3, 0.2, 0, 4.9, 0);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64;
  const g2 = cv.getContext('2d'); g2.fillStyle = '#c8372d'; g2.font = 'bold 50px Trebuchet MS, sans-serif';
  g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('YAYLAYA HOŞ GELDİN', 256, 34);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.12), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  sign.position.set(0, 4.9, -0.12); sign.rotation.y = Math.PI; gate.add(sign);
  scene.add(gate);
}

function mountains(scene) {
  const rand = rng(99), m = mat('#5c7f6b');
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2, d = 520 + rand() * 420, h = 220 + rand() * 330;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(150 + rand() * 130, h, 5 + (i % 3)), m);
    cone.position.set(Math.cos(a) * d, h / 2 - 60, Math.sin(a) * d + 20); cone.rotation.y = rand() * 6;
    scene.add(cone);
  }
}

export function createCarMesh() {
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body);
  const paint = mat('#c8372d'), glass = mat('#22343c'), trim = mat('#2a2c2b'), chrome = mat('#d8d6cc');
  // Köşeli, eski usul bir sedan
  box(body, paint, 1.62, 0.44, 3.96, 0, 0.12, 0);
  box(body, paint, 1.56, 0.12, 1.2, 0, 0.39, 1.32);
  box(body, paint, 1.56, 0.12, 0.86, 0, 0.39, -1.5);
  box(body, trim, 1.66, 0.12, 4.0, 0, -0.12, 0);
  box(body, glass, 1.34, 0.44, 1.7, 0, 0.62, -0.2);
  box(body, glass, 1.32, 0.05, 0.62, 0, 0.6, 0.82, 0.86);
  box(body, glass, 1.32, 0.05, 0.5, 0, 0.62, -1.14, -0.95);
  box(body, paint, 1.4, 0.07, 1.62, 0, 0.87, -0.2);
  for (const x of [0.68, -0.68]) for (const z of [0.62, -0.2, -1.0]) box(body, paint, 0.06, 0.46, 0.08, x, 0.62, z);
  box(body, chrome, 1.68, 0.1, 0.12, 0, -0.04, 2.0); box(body, chrome, 1.68, 0.1, 0.12, 0, -0.04, -2.0);
  box(body, trim, 1.1, 0.18, 0.04, 0, 0.18, 1.99);
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff3c4' });
  const tail = new THREE.MeshBasicMaterial({ color: '#5a1210' });
  for (const x of [0.64, -0.64]) { box(body, lamp, 0.26, 0.2, 0.05, x, 0.18, 1.99); box(body, tail, 0.3, 0.16, 0.05, x, 0.18, -1.99); }
  // Tavan bagajı ve yayla yükü
  box(body, trim, 1.2, 0.04, 1.3, 0, 0.98, -0.2);
  box(body, mat('#b98b4e'), 0.7, 0.26, 0.6, 0.12, 1.12, -0.05); box(body, mat('#3c6e91'), 0.5, 0.2, 0.42, -0.2, 1.1, -0.58);

  const tyre = new THREE.CylinderGeometry(CAR.wheelRadius, CAR.wheelRadius, 0.22, 12).rotateZ(Math.PI / 2);
  const hub = new THREE.BoxGeometry(0.235, 0.3, 0.09), hub2 = new THREE.BoxGeometry(0.235, 0.09, 0.3);
  const wheels = [0, 1, 2, 3].map(() => {
    const steer = new THREE.Group(), spin = new THREE.Group(); steer.add(spin);
    const t = new THREE.Mesh(tyre, trim); t.castShadow = true;
    spin.add(t, new THREE.Mesh(hub, chrome), new THREE.Mesh(hub2, chrome)); car.add(steer);
    return { steer, spin };
  });
  return { car, body, wheels, tail };
}

/** Test pistinin görünümü */
function testWorld(scene, sim, track) {
  scene.add(terrainMesh(sim.terrain));
  const tones = { asphalt: '#53565a', wet: '#363d46', gravel: '#a3947a' };
  scene.add(ribbonMesh(sim.ribbon, new THREE.MeshLambertMaterial({ vertexColors: true }), (i) => tones[track.road[i].surface]));
  // Yol çizgileri: yalnızca asfaltta, orta kesik çizgi ve kenarlar
  const paint = new THREE.MeshLambertMaterial({ color: '#e9e4d0', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const line = (offset, width, keep) => {
    const v = [], idx = [];
    for (let i = 36; i < track.road.length - 1; i++) {
      const a = track.road[i], b = track.road[i + 1];
      if (!keep(i) || a.surface === 'gravel' || a.half > 6) continue;
      const k = v.length / 3;
      for (const p of [a, b]) for (const e of [1, -1]) {
        const o = offset * (p.half - 0.25) + e * width / 2; v.push(p.x + p.lx * o, p.y + 0.02, p.z + p.lz * o);
      }
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    return ribbonMesh({ vertices: new Float32Array(v), indices: new Uint32Array(idx) }, paint);
  };
  scene.add(line(0, 0.14, (i) => i % 4 < 2), line(1, 0.12, () => true), line(-1, 0.12, () => true));

  const steel = mat('#d9d9d2'), red = mat('#c8372d');
  sim.rails.forEach((r, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, r.length + 0.05), i % 3 ? steel : red);
    m.position.set(r.x, r.y + 0.12, r.z); m.rotation.set(r.pitch, r.yaw, 0, 'YXZ'); m.castShadow = true; scene.add(m);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), steel); post.position.set(r.x, r.y - 0.2, r.z); scene.add(post);
  });

  // Rampa
  const pts = sim.rampPoints, rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  rg.setIndex([0, 4, 1, 1, 4, 5, 2, 3, 4, 3, 5, 4, 0, 2, 4, 1, 5, 3]);
  const ramp = new THREE.Mesh(rg.toNonIndexed(), mat('#b98b4e', { side: THREE.DoubleSide })); ramp.geometry.computeVertexNormals();
  ramp.position.set(sim.rampPose.x, sim.rampPose.y, sim.rampPose.z); ramp.rotation.y = sim.rampPose.yaw; ramp.castShadow = true; scene.add(ramp);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), mat('#3f9c98'));
  water.position.y = WATER_Y; scene.add(water);
  scatter(scene, track); yayla(scene, track); mountains(scene);
}

/** world: map/ klasöründeki loadArtvinMap() sonucu; yoksa test pisti çizilir. */
export function createScene(canvas, sim, track, world) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(), sky = new THREE.Color(world ? '#a9c8da' : '#b9d3d6');
  scene.background = sky; scene.fog = world ? new THREE.Fog('#bfd0d4', 700, 8500) : new THREE.Fog(sky, 140, 950);
  const camera = new THREE.PerspectiveCamera(62, 1, world ? 0.4 : 0.2, world ? 11000 : 1400);
  scene.add(new THREE.HemisphereLight('#e3f1f5', '#5b6b4a', 1.9));
  const sun = new THREE.DirectionalLight('#ffe9c2', 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 300 });
  scene.add(sun, sun.target);

  if (world) scene.add(world.group); else testWorld(scene, sim, track);

  const cones = sim.cones.map(() => {
    const g = new THREE.Group(), o = mat('#e8702a');
    box(g, o, 0.44, 0.07, 0.44, 0, 0.04, 0);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.66, 8), o); c.position.y = 0.4; c.castShadow = true; g.add(c);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.13, 0.13, 8), mat('#fff')); w.position.y = 0.42; g.add(w);
    scene.add(g); return g;
  });

  const model = createCarMesh(); scene.add(model.car);

  // Toz ve lastik dumanı
  const N = 90, puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 0), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.55 }), N);
  puffs.frustumCulled = false; scene.add(puffs);
  const parts = Array.from({ length: N }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
  const pm = new THREE.Matrix4(), pc = new THREE.Color(); let next = 0;
  for (let i = 0; i < N; i++) puffs.setColorAt(i, pc.set('#fff'));
  function emit(p, color) {
    const q = parts[next]; q.life = 1; q.p.copy(p); q.v.set(Math.random() - 0.5, 0.9, Math.random() - 0.5);
    puffs.setColorAt(next, pc.set(color)); puffs.instanceColor.needsUpdate = true; next = (next + 1) % N;
  }
  function updatePuffs(dt) {
    parts.forEach((q, i) => {
      q.life = Math.max(0, q.life - dt * 1.5); q.p.addScaledVector(q.v, dt);
      const s = q.life > 0 ? (1.7 - q.life) * Math.min(1, q.life * 3) : 0;
      puffs.setMatrixAt(i, pm.makeScale(s, s, s).setPosition(q.p));
    });
    puffs.instanceMatrix.needsUpdate = true;
  }

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  return { renderer, scene, camera, sun, model, cones, emit, updatePuffs };
}
