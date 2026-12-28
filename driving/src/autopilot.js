// Yolu kendi süren basit sürücü. Testlerde ve ayar denemelerinde kullanılır.
import { SURFACES } from './config.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function autopilot(sim, lateralAccel = 6) {
  const { vehicle: v, track } = sim, road = track.road;
  const i = track.nearest(v.pos.x, v.pos.z, sim.index).index;
  const look = road[Math.min(road.length - 1, i + Math.round((5 + Math.abs(v.speed) * 0.45) / track.step))];
  const dx = look.x - v.pos.x, dz = look.z - v.pos.z;
  const err = Math.atan2(dx * v.left.x + dz * v.left.z, dx * v.forward.x + dz * v.forward.z);
  let target = 38;
  for (let k = 2; k < 30; k++) {
    const a = road[Math.min(road.length - 1, i + k)], b = road[Math.min(road.length - 1, i + k + 4)];
    const turn = Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz));
    const curv = turn / (4 * track.step);
    const safe = Math.sqrt((lateralAccel * (SURFACES[a.surface] ?? SURFACES.asphalt).grip) / Math.max(curv, 1e-3));
    target = Math.min(target, Math.sqrt(safe * safe + 2 * 4 * Math.max(0, k * track.step - 6)));
  }
  const dv = target - v.speed;
  return { throttle: clamp(dv * 0.5, 0, 1), brake: v.speed > 2 ? clamp(-dv * 0.4, 0, 1) : 0, steer: clamp(err * 2.6, -1, 1), handbrake: 0 };
}
