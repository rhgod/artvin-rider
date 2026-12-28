// Preview: ?view=props | veg | village | town | street   (&az=&el=&d=&x=&z= override the camera)
import * as THREE from 'three';
import { PALETTE as P } from '../src/palette.js';
import * as R from '../src/props.js';
import { buildTown } from '../src/buildings.js';

const q = new URLSearchParams(location.search), view = q.get('view') ?? 'props';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(P.sky);
scene.add(new THREE.HemisphereLight('#d5e2ea', '#7d8068', 1.7));
const sun = new THREE.DirectionalLight(P.sunlight, 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 6000);
const mat = R.propMaterial();
const flat = (hex) => new THREE.MeshLambertMaterial({ color: hex });

function shot(x, y, z, az, el, d, span = d) {
  const n = (k, v) => +(q.get(k) ?? v);
  x = n('x', x); z = n('z', z); y = n('y', y); az = n('az', az); el = n('el', el); d = n('d', d);
  cam.position.set(x + d * Math.cos(el) * Math.sin(az), y + d * Math.sin(el), z + d * Math.cos(el) * Math.cos(az));
  cam.lookAt(x, y, z);
  const s = sun.shadow.camera; s.left = s.bottom = -span; s.right = s.top = span; s.far = span * 6;
  sun.position.set(x + span * 1.2, y + span * 1.7, z + span * 1.5); sun.target.position.set(x, y, z);
}
function ground(w, d, hex = P.surfaces.meadow[0]) {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), flat(hex));
  g.receiveShadow = true; scene.add(g); return g;
}
const put = (o, x, z, ry = 0, y = 0) => {
  const m = o.isBufferGeometry ? new THREE.Mesh(o, mat) : o;
  m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
};
const rect = (x, z, w, d, a = 0) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) =>
  [x + (u * Math.cos(a) - v * Math.sin(a)) / 2, z + (u * Math.sin(a) + v * Math.cos(a)) / 2]);

if (view === 'props') {
  ground(120, 120);
  put(R.createChalet(), -14, -6, 0.5); put(R.createSerender(), -2.5, -6, 0.5);
  put(R.createMinibus(), 7, -5, 0.6); put(R.createCow(), -4, 3, 0.9); put(R.createBull(), -0.5, 3, 0.9);
  put(R.createHayGeometry(), 3, 2.5); put(R.createBeehiveGeometry(), 5.5, 3, 0.4); put(R.createBeehiveGeometry(), 6.5, 3, 0.4);
  put(R.createRockGeometry(), 8.5, 3); put(R.createPoleGeometry(), 13, -4, 0.8);
  put(R.createGuardrailGeometry(), 12, 2); put(R.createBarrierGeometry(), 12, 4.5);
  put(R.createWoodFenceGeometry(), -9, 4); put(R.createWoodFenceGeometry(), -12, 4);
  shot(-0.5, 1.5, 0, 0.05, 0.3, 34, 30);
} else if (view === 'veg') {
  ground(300, 300);
  const g = [R.createConiferGeometry(), R.createBroadleafGeometry(), R.createPoplarGeometry(), R.createBushGeometry()];
  g.forEach((o, i) => { for (let k = 0; k < 3; k++) { const m = put(o, -20 + i * 12 + k * 3, -k * 4, k * 2.1); m.scale.setScalar(0.85 + k * 0.15); } });
  for (let i = 0; i < 700; i++) {
    const h = (n) => { const s = Math.sin(i * 91.7 + n * 37.3) * 9999; return s - Math.floor(s); };
    put(g[h(1) < 0.62 ? 0 : 1], (h(2) - 0.5) * 220, -25 - h(3) * 110, h(4) * 6).scale.setScalar(0.7 + h(5) * 0.6);
  }
  shot(0, 6, -4, 0, 0.16, 48, 80);
} else if (view === 'village') {
  ground(300, 300);
  const list = [[-22, 0, 12, 9], [-5, -3, 11, 8], [12, 1, 9, 7.5], [27, -4, 13, 9], [-14, -20, 10, 8], [6, -22, 12, 9], [24, -24, 9, 7]];
  scene.add(buildTown(list.map(([x, z, w, d], i) => ({ p: rect(x, z, w, d, 0.15 * (i % 3) - 0.1 + (i % 2 ? Math.PI : 0)), lo: -1, hi: i % 3 === 1 ? 7.6 : 5.6, k: 3, c: i }))));
  for (let i = 0; i < 16; i++) put(R.createWoodFenceGeometry(), -26 + i * 3, 11);
  put(R.createHayGeometry(), 4, 8); put(R.createCow(), 0, 8, 1); put(R.createPoplarGeometry(), 20, -13); put(R.createBroadleafGeometry(), -30, -12);
  shot(2, 3, -4, 0.25, 0.2, 44, 60);
} else {
  const map = await (await fetch('/data/map.json')).json();
  const t = buildTown(map.buildings); scene.add(t);
  let n = 0; t.traverse((o) => { if (o.isMesh) n += o.geometry.attributes.position.count / 3; });
  console.log('town triangles', n);
  const b = map.buildings.filter((o) => o.k !== 3), c = (o) => o.p[0];
  // densest block of the town
  const near = (o, r) => b.filter((e) => Math.hypot(c(e)[0] - c(o)[0], c(e)[1] - c(o)[1]) < r);
  const o = b.reduce((m, e) => (near(e, 120).length > near(m, 120).length ? e : m), b[0]);
  // stand-in hillside: least-squares plane through the building feet
  const N = near(o, 220), A = new THREE.Matrix3(), v = new THREE.Vector3(), k = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const e of N) { const f = [c(e)[0] - c(o)[0], c(e)[1] - c(o)[1], 1]; f.forEach((a, i) => { v.setComponent(i, v.getComponent(i) + a * (e.lo + 1.2)); f.forEach((d, j) => (k[i * 3 + j] += a * d)); }); }
  A.set(...k).invert(); v.applyMatrix3(A);
  const g = ground(520, 520, P.surfaces.town[0]), pos = g.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { const X = pos.getX(i), Z = pos.getZ(i); pos.setXYZ(i, X + c(o)[0], v.x * X + v.y * Z + v.z, Z + c(o)[1]); }
  g.geometry.computeVertexNormals();
  scene.fog = new THREE.Fog(P.fog, 300, 1800);
  const down = Math.atan2(-v.x, -v.y);
  if (view === 'town') shot(c(o)[0], v.z + 8, c(o)[1], down + 0.4, 0.42, 230, 200);
  else shot(c(o)[0], v.z + 5, c(o)[1], down + 0.2, 0.12, 75, 90);
}
renderer.render(scene, cam);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.render(scene, cam); });
document.title = 'ready ' + view;
