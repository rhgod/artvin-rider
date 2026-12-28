import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as LM from '../src/landmarks.js';

const R = new THREE.WebGLRenderer({ antialias: true }); R.shadowMap.enabled = true; R.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color('#a9c8dc');
const cam = new THREE.PerspectiveCamera(38, 1, .1, 4000), ctl = new OrbitControls(cam, R.domElement);
const sun = new THREE.DirectionalLight('#fff1d6', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); S.add(sun, sun.target, new THREE.HemisphereLight('#cfe3f2', '#6d6a55', 1.5));
const signs = () => { const g = new THREE.Group(); [
  [['ŞAVŞAT'], 'town'], [['Şavşat Kalesi', 'Satlel'], 'brown'], [['TEHLİKELİ VİRAJ'], 'warning'], [['HEYELAN', '2 km'], 'warning'], [['Çam Geçidi', 'Rakım 2470 m'], 'altitude'],
  [['↑ Artvin 65', '→ Karagöl 25', '← Ardahan 44'], 'direction'], [['D.010'], 'route'], [['DİKKAT ığüşöç İĞÜŞÖÇ'], 'warning'],
].forEach(([l, kind], i) => { const s = LM.createSign(l, { kind }); s.position.set((i % 4) * 3.2 - 4.8, 0, i < 4 ? -2.5 : 1); g.add(s); }); return g; };
const curve = Array.from({ length: 12 }, (_, i) => [Math.sin(i / 11 * 1.4) * 80 - 40, 12 + i * .35, (1 - Math.cos(i / 11 * 1.4)) * 60]);
const models = {
  castle: [LM.createSavsatCastle, -14], bridge: [() => LM.createBridge(curve, 4, { pierBottom: 0 }), 0], short: [() => LM.createBridge([[-9, 4, 0], [9, 4, 0]], 3.5, { pierBottom: 0 }), 0],
  mosque: [() => LM.createMosque({ w: 16, d: 19, wall: 7.2 }), 0], mosqueSmall: [() => LM.createMosque({ w: 9, d: 11, wall: 5 }), 0], stone: [() => LM.createStoneBridge(14), -.6], signs: [signs, 0],
};
const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6f8f3f', roughness: 1 })); ground.receiveShadow = true; S.add(ground);
let cur; const box = new THREE.Box3(), c = new THREE.Vector3(), z = new THREE.Vector3();
// show('castle', azimuth from +Z in degrees, elevation, distance factor, [look-at])
window.show = (name, az = 25, el = 12, k = 1, look) => {
  if (cur) S.remove(cur); const [make, gy] = models[name]; cur = make(); S.add(cur); ground.position.y = gy;
  box.setFromObject(cur); box.min.y = Math.max(box.min.y, gy); box.getCenter(c); const r = box.getSize(z).length() / 2; if (look) c.set(...look);
  const a = az * Math.PI / 180, e = el * Math.PI / 180, d = r / Math.sin(19 * Math.PI / 180) * k * .8;
  cam.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d); ctl.target.copy(c); ctl.update();
  sun.position.set(c.x - r, c.y + r * 1.5, c.z + r * 1.2); sun.target.position.copy(c); Object.assign(sun.shadow.camera, { left: -r * 1.2, right: r * 1.2, top: r * 1.2, bottom: -r * 1.2, near: .1, far: r * 6 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -.0006; sun.shadow.normalBias = r * .001;
  let t = 0, bad = 0; cur.traverse(m => { if (m.isMesh) { const p = m.geometry.attributes.position; t += (m.geometry.index?.count ?? p.count) / 3; for (const v of p.array) if (!Number.isFinite(v)) bad++; } });
  document.querySelector('#i').textContent = `${name}: ${t} üçgen${bad ? ' NaN ' + bad : ''}`; draw(); return t;
};
const draw = () => { const w = innerWidth, h = innerHeight; R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); R.render(S, cam); };
ctl.addEventListener('change', draw); addEventListener('resize', draw);
for (const k in models) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => show(k); document.querySelector('#n').append(b); }
show(location.hash.slice(1) || 'castle');
