// Sürücü gözünden görünen araç içi. Dünya çizildikten sonra ayrı bir sahne olarak üstüne çizilir;
// böylece çok yakındaki direksiyon ile kilometrelerce uzaktaki dağlar aynı karede sorunsuz durur.
// Koordinatlar aracın yerel eksenleridir: +Z ileri, +X sol (direksiyon solda).
import * as THREE from 'three';

import { CARS } from './cars.js';
import { RIDE } from './vehicle.js';

export const EYE = new THREE.Vector3(0.36, 0.74, -0.18);

export function createCockpit() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, 0.03, 12);
  const mat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
  const paint = mat('#c8372d'), dash = mat('#5a554c'), dark = mat('#33342f'), trim = mat('#8d7f68'), chrome = mat('#cfcdc4');
  const sky = new THREE.HemisphereLight('#eef5f5', '#7d7564', 2.4), sun = new THREE.DirectionalLight('#ffe9c2', 1.5);
  scene.add(sky, sun, sun.target);

  const box = (m, w, h, d, x, y, z, rx = 0, parent = scene) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; parent.add(o); return o;
  };
  const beam = (m, a, b, w, d) => { // iki nokta arasında direk
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = new THREE.Mesh(new THREE.BoxGeometry(w, d, A.distanceTo(B)), m);
    o.position.copy(A).add(B).multiplyScalar(0.5); o.lookAt(B); scene.add(o);
  };
  // Kaput ve ön cam çerçevesi
  box(paint, 1.5, 0.05, 1.1, 0, 0.42, 1.5, 0.05);
  for (const s of [1, -1]) {
    beam(paint, [s * 0.76, 0.42, 1.0], [s * 0.66, 0.99, 0.42], 0.07, 0.06);
    beam(dark, [s * 0.735, 0.42, 0.97], [s * 0.638, 0.97, 0.4], 0.04, 0.05);
    beam(paint, [s * 0.66, 0.99, 0.42], [s * 0.66, 0.99, -1.0], 0.07, 0.06);
    beam(dark, [s * 0.68, 0.96, -0.5], [s * 0.76, 0.42, -0.5], 0.09, 0.06);
    box(trim, 0.06, 0.5, 1.7, s * 0.77, 0.17, 0.15); box(dark, 0.09, 0.05, 1.7, s * 0.76, 0.43, 0.15);
    box(paint, 0.21, 0.14, 0.1, s * 0.92, 0.57, 0.87); // yan aynalar
    // Arka taraf: baş çevrilince görünür
    beam(paint, [s * 0.66, 0.99, -1.0], [s * 0.7, 0.5, -1.62], 0.09, 0.1); box(trim, 0.06, 0.5, 1.2, s * 0.77, 0.17, -1.2); box(dark, 0.09, 0.05, 1.2, s * 0.76, 0.43, -1.2);
    const seat = mat('#3d3e3c'); box(seat, 0.46, 0.14, 0.5, s * 0.36, -0.02, -0.15); box(seat, 0.44, 0.56, 0.12, s * 0.36, 0.28, -0.52, -0.18); box(seat, 0.24, 0.15, 0.08, s * 0.36, 0.65, -0.6, -0.12);
  }
  box(mat('#3d3e3c'), 1.3, 0.14, 0.45, 0, 0, -1.12); box(mat('#3d3e3c'), 1.3, 0.5, 0.12, 0, 0.28, -1.42, -0.2); box(dark, 1.4, 0.06, 0.4, 0, 0.46, -1.65); box(paint, 1.4, 0.07, 0.08, 0, 0.99, -1.02);
  box(dark, 1.5, 0.03, 2.7, 0, -0.13, -0.6); box(dark, 0.22, 0.14, 0.9, 0, 0.0, 0.1); box(chrome, 0.03, 0.12, 0.03, 0, 0.13, 0.25, -0.2); box(dark, 0.05, 0.05, 0.05, 0, 0.2, 0.24);
  box(dark, 1.36, 0.075, 0.05, 0, 1.02, 0.43); box(trim, 1.3, 0.03, 1.4, 0, 1.05, -0.3);
  // Ön panel
  box(dash, 1.5, 0.1, 0.42, 0, 0.4, 0.82); box(dash, 1.5, 0.3, 0.1, 0, 0.22, 0.63); box(trim, 1.5, 0.012, 0.02, 0, 0.352, 0.575);
  box(trim, 0.42, 0.16, 0.02, -0.42, 0.26, 0.575); box(dark, 0.3, 0.2, 0.03, 0, 0.23, 0.575);
  for (const x of [-0.08, 0.08]) box(chrome, 0.1, 0.05, 0.02, x, 0.29, 0.555);
  // Göstergeler
  box(dark, 0.42, 0.18, 0.12, 0.36, 0.5, 0.63);
  const dial = (x, r, ticks) => {
    const g = new THREE.Group(); g.position.set(x, 0.51, 0.566); g.rotation.y = Math.PI; scene.add(g);
    g.add(new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshBasicMaterial({ color: '#f0ead6' })));
    const ink = new THREE.MeshBasicMaterial({ color: '#23221f' });
    for (let i = 0; i <= ticks; i++) {
      const a = (225 - (270 * i) / ticks) * (Math.PI / 180), t = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.2, r * 0.06), ink);
      t.position.set(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, 0.001); t.rotation.z = a; g.add(t);
    }
    const needle = new THREE.Group(), n = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.8, r * 0.08), new THREE.MeshBasicMaterial({ color: '#c8372d' }));
    n.position.x = r * 0.34; needle.position.z = 0.002; needle.add(n); g.add(needle);
    return (f) => { needle.rotation.z = (225 - 270 * Math.min(1.03, Math.max(0, f))) * (Math.PI / 180); };
  };
  const speedo = dial(0.445, 0.066, 8), rev = dial(0.275, 0.066, 7);
  // Orta ekran: araç ekranının (K) küçük görüntüsü; çalan radyo şarkısını yazar
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 216; const g2 = cv.getContext('2d'), shot = new THREE.CanvasTexture(cv); shot.colorSpace = THREE.SRGBColorSpace; let shown = null;
  box(dark, 0.275, 0.165, 0.02, -0.02, 0.525, 0.6, 0.12);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.255, 0.1434), new THREE.MeshBasicMaterial({ map: shot })); face.position.set(-0.02, 0.5237, 0.5885); face.rotation.set(-0.12, Math.PI, 0, 'YXZ'); scene.add(face);
  function setScreen(song) {
    if (song === shown) return; shown = song;
    g2.fillStyle = '#10231f'; g2.fillRect(0, 0, 384, 216); g2.fillStyle = '#23272b'; g2.fillRect(0, 0, 384, 44); g2.textAlign = 'center'; g2.fillStyle = '#fff7e3'; g2.font = '700 24px "Trebuchet MS", sans-serif'; g2.fillText(song ? 'Çalıyor' : 'Artvin Rider', 192, 31);
    if (song) { g2.font = '700 34px "Trebuchet MS", sans-serif'; g2.fillText(song, 192, 118, 360); [26, 44, 34, 52, 30, 46, 24].forEach((h, i) => { g2.fillStyle = '#ffd23f'; g2.fillRect(107 + i * 26, 200 - h, 16, h); }); } else [['Radyo', '#c8321f'], ['YouTube', '#2f6fb2'], ['Spotify', '#6a4ba3']].forEach(([t, c], i) => { g2.fillStyle = c; g2.fillRect(14 + i * 121, 62, 114, 108); g2.fillStyle = '#fff'; g2.font = '700 23px "Trebuchet MS", sans-serif'; g2.fillText(t, 71 + i * 121, 124); });
    if (!song) { g2.fillStyle = '#fff7e3'; g2.font = '20px "Trebuchet MS", sans-serif'; g2.fillText('Açmak için K', 192, 200); }
    shot.needsUpdate = true;
  }
  setScreen('');
  // Direksiyon: sütun eğik durur, simit kendi ekseninde döner
  const column = new THREE.Group(); column.position.set(0.36, 0.345, 0.38); column.rotation.x = 0.38; scene.add(column);
  const wheel = new THREE.Group(); column.add(wheel);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.015, 7, 26), dark));
  box(dark, 0.36, 0.035, 0.018, 0, 0, 0, 0, wheel); box(dark, 0.035, 0.18, 0.018, 0, -0.09, 0, 0, wheel);
  box(chrome, 0.05, 0.05, 0.03, 0, 0, -0.005, 0, wheel); box(dark, 0.05, 0.05, 0.25, 0, 0, 0.13, 0, column);
  // Dikiz aynası ve sallanan nazar boncuğu
  box(dark, 0.29, 0.088, 0.03, 0, 0.915, 0.42);
  // Ayna yüzeyleri: mirrors.js görüntüyü bunlara verir. Doku ters çevrilir ki soldaki araç aynada da solda görünsün.
  const glass = (x, y, z, w, h, more) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const mesh = new THREE.Mesh(g, chrome); mesh.position.set(x, y, z); mesh.rotation.y = Math.PI; scene.add(mesh); return { mesh, at: mesh.position, w, h, ...more };
  };
  const mirrors = [
    glass(0, 0.915, 0.4, 0.27, 0.068, { px: 384, fov: 12, yaw: 0, pitch: -0.03 }),
    glass(0.92, 0.57, 0.815, 0.18, 0.11, { px: 192, fov: 24, yaw: 0.16, pitch: -0.05 }),
    glass(-0.92, 0.57, 0.815, 0.18, 0.11, { px: 192, fov: 24, yaw: -0.16, pitch: -0.05 }),
  ];
  const charm = new THREE.Group(); charm.position.set(0, 0.877, 0.42); scene.add(charm);
  box(chrome, 0.003, 0.09, 0.003, 0, -0.045, 0, 0, charm);
  [['#1f4fa3', 0.024, 0], ['#f4f4ee', 0.015, 0.005], ['#5fb0dc', 0.0095, 0.007], ['#14202b', 0.005, 0.009]].forEach(([c, r, z]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.008, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: c }));
    m.position.set(0, -0.11, -z); charm.add(m);
  });

  // Araca göre göz yüksekliği, boya ve direksiyon
  const LOOK = { golf: [1.2, 1, '#4a4a49'], p2008: [1.3, 0.84, '#514d49'], crv: [1.44, 1.08, '#66604f'] }, seatAt = EYE.clone();
  function setCar(id) { const [eye, size, tone] = LOOK[id]; seatAt.y = eye - RIDE; paint.color.set(CARS[id].color); dash.color.set(tone); wheel.scale.setScalar(size); }

  const aim = new THREE.Quaternion(), near = new THREE.Vector3(), ray = new THREE.Raycaster(), spot = new THREE.Vector2(), corner = new THREE.Vector3();
  const EDGE = [0.275, 0.165]; // ekran çerçevesi
  const panelWidth = () => Math.min(innerWidth - 16, (innerHeight - 70) * (EDGE[0] / EDGE[1]), 860);
  let turn = 0, swing = 0, rate = 0, pitch = 0, pitchRate = 0, look = 0, lastSpeed = 0, needleRev = 0;
  const inverse = new THREE.Quaternion(), sunDir = new THREE.Vector3(-70, 110, -60).normalize();
  return {
    scene, camera, setCar, setScreen, mirrors,
    get lift() { return seatAt.y - EYE.y; },
    /** Ekrandaki nokta (piksel) orta ekrana denk geliyor mu? */
    hitsScreen(x, y) { ray.setFromCamera(spot.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera); return ray.intersectObject(face).length > 0; },
    /** Orta ekranın çerçevesinin sayfadaki yeri */
    screenRect() {
      const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) {
        corner.set(a * EDGE[0], b * EDGE[1], 0).applyQuaternion(face.quaternion).add(face.position).project(camera);
        const x = ((corner.x + 1) / 2) * innerWidth, y = ((1 - corner.y) / 2) * innerHeight;
        box.left = Math.min(box.left, x); box.right = Math.max(box.right, x); box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y);
      }
      return box;
    },
    /** Direksiyon, göstergeler ve bakış. head: baş dönüşü; dive: 0 sürücü gözü, 1 orta ekranın önü. worldCamera aynı gözden dünyaya bakar. */
    update(dt, vehicle, steer, pos, quat, worldCamera, head, dive = 0) {
      const k = 1 - Math.exp(-12 * dt), v = vehicle.speed, kmh = Math.abs(v) * 3.6;
      turn += (steer * 2.3 - turn) * k; wheel.rotation.z = -turn;
      speedo(kmh / 200);
      needleRev += (vehicle.rpm / 7500 - needleRev) * (1 - Math.exp(-14 * dt)); rev(needleRev);
      // Boncuk: virajda ve frende savrulan küçük sarkaç
      const h = Math.min(dt, 0.04), side = v * vehicle.body.angvel().y, accel = dt > 0 ? THREE.MathUtils.clamp((v - lastSpeed) / dt, -15, 15) : 0; lastSpeed = v;
      rate += (-60 * swing - 2.2 * rate - side * 4) * h; swing = THREE.MathUtils.clamp(swing + rate * h, -0.9, 0.9); charm.rotation.z = swing;
      pitchRate += (-60 * pitch - 2.2 * pitchRate + accel * 4) * h; pitch = THREE.MathUtils.clamp(pitch + pitchRate * h, -0.7, 0.7); charm.rotation.x = pitch;

      look += (steer * 0.2 - look) * (1 - Math.exp(-4 * dt)); // viraja doğru hafif bakış
      camera.position.copy(EYE); camera.up.set(0, 1, 0);
      const yaw = look + head.yaw, tilt = head.pitch - 0.09, flat = Math.cos(tilt);
      camera.lookAt(EYE.x + Math.sin(yaw) * flat, EYE.y + Math.sin(tilt), EYE.z + Math.cos(yaw) * flat);
      camera.aspect = worldCamera.aspect; camera.fov = camera.aspect < 1 ? 82 : 66; camera.updateProjectionMatrix();
      if (dive > 0) {
        const t = dive * dive * (3 - 2 * dive), away = (EDGE[0] * innerHeight) / (2 * Math.tan((camera.fov * Math.PI) / 360) * panelWidth());
        near.set(0, 0, away).applyQuaternion(face.quaternion).add(face.position); camera.position.lerp(near, t); camera.quaternion.slerp(aim.copy(face.quaternion), t);
      }
      camera.updateMatrixWorld();
      sun.position.copy(sunDir).applyQuaternion(inverse.copy(quat).invert()).multiplyScalar(5);

      worldCamera.position.copy(seatAt).add(camera.position).sub(EYE).applyQuaternion(quat).add(pos);
      worldCamera.quaternion.copy(quat).multiply(camera.quaternion);
      worldCamera.fov = camera.fov; worldCamera.updateProjectionMatrix();
    },
    /** Kapalı havada araç içi de loşlaşır */
    setLight(f) { sky.intensity = 2.4 * f.sky; sun.intensity = 1.5 * f.sun; },
    draw(renderer) {
      renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, camera); renderer.autoClear = true;
    },
  };
}
