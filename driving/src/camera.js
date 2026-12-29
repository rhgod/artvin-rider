// Takip kamerası. Araç düşerken yukarıdan izler.
import { Vector3 } from 'three';

export const VIEWS = ['Takip kamerası', 'Uzak kamera', 'Kaput kamerası', 'Sürücü gözü'];
const KEY = 'artvin-rider-view';

export function createChaseCamera(camera, track) {
  const pos = new Vector3(), look = new Vector3(), dir = new Vector3(0, 0, 1), tmp = new Vector3();
  let mode = 0, yaw = 0, snap = true, last = 0, surge = 0; // surge: yumuşatılmış hızlanma (m/s²)
  try { mode = Number(localStorage.getItem(KEY)) % VIEWS.length || 0; } catch { /* yoksay */ }
  let spin = 0.75;
  return {
    /** Menü: aracın çevresinde yavaşça dolanır, aracı menünün yanında bırakır. */
    showcase(dt, car, yawCar, near = 1) {
      spin += dt * 0.12;
      const a = yawCar + spin, wide = innerWidth > innerHeight * 1.2, r = (wide ? 6 : 11) * near;
      camera.position.set(car.x + Math.sin(a) * r, car.y + 1.25 * near, car.z + Math.cos(a) * r);
      camera.up.set(0, 1, 0); camera.lookAt(car.x, car.y + 0.1, car.z);
      camera.fov = 42; camera.setViewOffset(innerWidth, innerHeight, wide ? -Math.min(300, innerWidth * (innerHeight < 460 ? 0.28 : 0.2)) : 0, wide ? 0 : innerHeight * 0.3, innerWidth, innerHeight);
      snap = true;
    },
    set angle(v) { spin = v; },
    next() {
      mode = (mode + 1) % VIEWS.length; snap = true;
      try { localStorage.setItem(KEY, String(mode)); } catch { /* yoksay */ }
      return VIEWS[mode];
    },
    get driver() { return mode === 3; },
    snap() { snap = true; },
    update(dt, car, quat, vel, falling, hint) {
      const fwd = tmp.set(0, 0, 1).applyQuaternion(quat);
      if (mode === 2 && !falling) { // kaput kamerası
        camera.position.set(0, 0.95, 0.45).applyQuaternion(quat).add(car);
        look.set(0, 0.7, 12).applyQuaternion(quat).add(car);
        camera.up.set(0, 1, 0).applyQuaternion(quat); camera.lookAt(look); camera.fov = 72; camera.updateProjectionMatrix();
        snap = true; return;
      }
      camera.up.set(0, 1, 0);
      const speed = Math.hypot(vel.x, vel.z);
      // Hızlanırken kamera biraz geride kalır ve görüş açılır: itiş hissedilsin
      const acc = snap || dt <= 0 ? 0 : Math.max(0, Math.min(8, (speed - last) / dt));
      last = speed; surge = snap ? 0 : surge + (acc - surge) * (1 - Math.exp(-3 * dt));
      // Bakış yönü: aracın burnu ile gidiş yönünün karışımı (kayarken güzel görünür)
      let dx = fwd.x, dz = fwd.z;
      if (speed > 4 && fwd.x * vel.x + fwd.z * vel.z > 0) { dx = fwd.x * 0.6 + (vel.x / speed) * 0.4; dz = fwd.z * 0.6 + (vel.z / speed) * 0.4; }
      const want = Math.atan2(dx, dz);
      let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (!falling) yaw += snap ? d : d * (1 - Math.exp(-5 * dt));
      dir.set(Math.sin(yaw), 0, Math.cos(yaw));
      const back = (mode === 1 ? 9.5 : 6.2) + Math.min(speed, 35) * 0.05 + surge * 0.12, high = mode === 1 ? 4.6 : 2.5;
      if (!falling) {
        const y = snap ? car.y : pos.y + (car.y - pos.y) * (1 - Math.exp(-9 * dt));
        pos.set(car.x, y, car.z);
        camera.position.copy(pos).addScaledVector(dir, -back); camera.position.y += high;
        const n = track.nearest(camera.position.x, camera.position.z, hint, 30);
        camera.position.y = Math.max(camera.position.y, track.terrainHeight(camera.position.x, camera.position.z, n) + 0.9);
        look.copy(pos).addScaledVector(dir, 5); look.y += 0.9;
      } else {
        // Düşüş: yukarıdan ve yakından izle
        if (snap) { // araç içinden düşüldüyse dışarı çık
          camera.position.set(car.x - fwd.x * 9, car.y + 8, car.z - fwd.z * 9); look.copy(car);
          yaw = Math.atan2(fwd.x, fwd.z);
        }
        const dx2 = camera.position.x - car.x, dz2 = camera.position.z - car.z, h = Math.hypot(dx2, dz2) || 1, k = 1 - Math.exp(-3.5 * dt);
        const tx = car.x + (dx2 / h) * 9, tz = car.z + (dz2 / h) * 9, n = track.nearest(tx, tz);
        const ty = Math.max(car.y + 8, track.terrainHeight(tx, tz, n) + 3);
        camera.position.x += (tx - camera.position.x) * k; camera.position.y += (ty - camera.position.y) * k; camera.position.z += (tz - camera.position.z) * k;
        look.lerp(car, 1 - Math.exp(-8 * dt));
      }
      camera.lookAt(look);
      const fov = 60 + Math.min(speed, 38) * 0.4 + surge * 0.9;
      camera.fov += snap ? fov - camera.fov : (fov - camera.fov) * (1 - Math.exp(-4 * dt));
      camera.updateProjectionMatrix(); snap = false;
    },
  };
}
