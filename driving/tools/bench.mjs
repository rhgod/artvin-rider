// Sürüşü sayılarla ölçer: node tools/bench.mjs [araç] [versiyon]
import RAPIER from '@dimforge/rapier3d-compat';
import { makeSetup, seat } from '../src/config.js';
import { CARS } from '../src/cars.js';
import { STYLES } from '../src/styles.js';
import { Vehicle } from '../src/vehicle.js';

await RAPIER.init();
const DT = 1 / 120, idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
const yawOf = (v) => Math.atan2(v.forward.x, v.forward.z);

/** Sonsuz düzlem; grade: eğim (0.2 = %20), +Z yönünde yükselir. */
export function pad(setup, surface = 'asphalt', grade = 0) {
  const world = new RAPIER.World({ x: 0, y: -setup.gravity, z: 0 }); world.timestep = DT;
  const a = -Math.atan(grade);
  world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setTranslation(0, -Math.cos(a), Math.sin(a) * -1).setRotation({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }));
  const v = new Vehicle(RAPIER, world, setup, () => surface);
  v.reset({ x: 0, y: 0, z: 0, yaw: 0 });
  if (grade) v.body.setRotation({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }, true);
  for (const w of v.wheels) w.surface = surface;
  const go = (s, input, each) => {
    let t = 0;
    for (; t < s; t += DT) { v.step(DT, { ...idle, ...(typeof input === 'function' ? input(t) : input) }); world.step(); v.readPose(); if (each?.(t) === false) break; }
    return t;
  };
  go(1.5, {});
  return { v, go, world };
}
const cruise = (kmh) => (v) => { const d = kmh / 3.6 - v.speed; return { throttle: Math.min(1, Math.max(0, d * 0.6 + 0.12)), brake: Math.max(0, Math.min(1, -d * 0.2 - 0.1)) }; };
/** Belli hızda başlat */
export function at(setup, kmh, surface) {
  const p = pad(setup, surface), { v } = p, c = cruise(kmh);
  v.body.setLinvel({ x: 0, y: 0, z: kmh / 3.6 }, true); for (const w of v.wheels) w.omega = kmh / 3.6 / setup.car.wheelRadius;
  v.gear = Math.max(1, [0, 25, 45, 70, 95, 125].findLastIndex((k) => kmh >= k) + 1); v.gear = Math.min(v.gear, setup.car.gears.length);
  p.go(1, () => c(v)); p.hold = () => c(v);
  return p;
}

/** Hızla girip direksiyonu sonuna basınca burnun 90° dönmesi için gidilen yol (m). throttle: 0 gazsız, 1 tam gaz. */
export function turn90(setup, kmh, throttle) {
  const p = at(setup, kmh), { v } = p;
  let prev = yawOf(v), turned = 0, dist = 0;
  p.go(12, { steer: 1, throttle }, () => { const y = yawOf(v); turned += Math.abs(Math.atan2(Math.sin(y - prev), Math.cos(y - prev))); prev = y; dist += Math.abs(v.speed) * DT; return turned < Math.PI / 2; });
  return turned < Math.PI / 2 ? Infinity : dist;
}
/** Yokuş aşağı, ayak gazda ve frende değilken 60 km/s'ten 10 sn sonraki hız (km/s). */
export function descent(setup, grade = -0.12, kmh = 60) {
  const p = pad(setup, 'asphalt', grade), { v } = p, u = kmh / 3.6, a = Math.atan(grade);
  v.body.setLinvel({ x: 0, y: u * Math.sin(a), z: u * Math.cos(a) }, true); for (const w of v.wheels) w.omega = u / setup.car.wheelRadius;
  v.gear = 4; p.go(10, {});
  return v.speed * 3.6;
}

export function measure(car, style, load = []) {
  const setup = makeSetup({ car, style, load }), o = {};
  let { v, go } = pad(setup);
  o.ride = v.pos.y; o.rest = v.wheels.map((w) => +w.length.toFixed(3));
  let shifts = 0, last = 1; const t100 = go(60, { throttle: 1 }, () => { if (v.gear !== last) { shifts++; last = v.gear; } return v.speed < 100 / 3.6; });
  o.t100 = t100; o.shifts = shifts;
  go(70, { throttle: 1 }); o.top = v.speed * 3.6;
  ({ v, go } = at(setup, 100)); let z = v.pos.z; const v0 = v.speed; go(12, { brake: 1 }, () => v.speed > 0.5); o.stop = (v.pos.z - z) * (27.78 / v0) ** 2;
  // Sabit viraj: 60 km/s, direksiyon yavaşça sonuna kadar
  let lateral = (kmh, surface) => { const p = at(setup, kmh, surface); let best = 0, roll = 0, betaMax = 0; const rollAt = [];
    p.go(9, (t) => ({ ...p.hold(), steer: Math.min(1, t / 6) }), (t) => { const a = Math.abs(p.v.body.angvel().y * p.v.speed) / 9.81; if (t > 1) { best = Math.max(best, a); roll = Math.asin(Math.min(1, Math.abs(p.v.left.y))) * 57.3; if (a > 0.4 && !rollAt.length) rollAt.push(roll / a); } betaMax = Math.max(betaMax, Math.abs(Math.atan2(p.v.body.linvel().x * p.v.left.x + p.v.body.linvel().z * p.v.left.z, Math.max(1, p.v.speed))) * 57.3); });
    return { g: best, roll: rollAt[0] ?? 0, beta: betaMax, up: p.v.up.y }; };
  const sk = lateral(60, 'asphalt'); o.latG = sk.g; o.rollGrad = sk.roll; o.skidBeta = sk.beta; o.flip = sk.up < 0.5;
  o.latGravel = lateral(45, 'gravel').g; o.latDirt = lateral(45, 'dirt').g;
  // Ani direksiyon: 80 km/s'te 0,4 g'lik basış; tepki süresi ve aşma
  { const p = at(setup, 80), y = []; const lim = 0.45; p.go(2.5, () => ({ ...p.hold(), steer: lim }), () => { y.push(Math.abs(p.v.body.angvel().y)); });
    const end = y.slice(-40).reduce((a, b) => a + b) / 40, k = y.findIndex((q) => q >= 0.9 * end); o.rise = k * DT; o.over = Math.max(...y) / end - 1; }
  // Tam kilit tuş vuruşu 90 km/s: 1 sn sola bas, bırak. Toparlıyor mu?
  { const p = at(setup, 90); let b = 0; p.go(1, () => ({ ...p.hold(), steer: 1 })); p.go(3, () => p.hold(), () => { b = Math.max(b, Math.abs(Math.atan2(p.v.body.linvel().x * p.v.left.x + p.v.body.linvel().z * p.v.left.z, Math.max(0.5, p.v.speed))) * 57.3); });
    o.tapBeta = b; o.tapYaw = Math.abs(p.v.body.angvel().y) * 57.3; o.tapUp = p.v.up.y; }
  // Slalom: tuşla sola-sağa, 70 km/s
  { const p = at(setup, 70); let b = 0; p.go(6, (t) => ({ ...p.hold(), steer: Math.floor(t / 0.8) % 2 ? -1 : 1 }), () => { b = Math.max(b, Math.abs(Math.atan2(p.v.body.linvel().x * p.v.left.x + p.v.body.linvel().z * p.v.left.z, Math.max(0.5, p.v.speed))) * 57.3); }); o.slalomBeta = b; o.slalomUp = p.v.up.y; o.slalomV = p.v.speed * 3.6; }
  // El freni ve gazla kayma: 60 km/s
  { const p = at(setup, 60); let b = 0; p.go(0.7, { steer: 1, handbrake: 1 }); const sideB = () => Math.abs(Math.atan2(p.v.body.linvel().x * p.v.left.x + p.v.body.linvel().z * p.v.left.z, Math.max(0.5, p.v.speed))) * 57.3; let held = 0; p.go(3, { throttle: 1, steer: 0.6 }, () => { b = Math.max(b, sideB()); if (sideB() > 12) held += DT; }); o.driftBeta = b; o.driftTime = held; }
  // Tırmanabildiği en dik yokuş
  o.climb = {}; for (const s of ['asphalt', 'gravel', 'dirt', 'ground']) { let ok = 0; for (let gr = 0.08; gr < 0.9; gr += 0.04) { const p = pad(setup, s, gr); const z0 = p.v.pos.z; p.go(4, { throttle: 1 }); if (p.v.speed > 1 && p.v.pos.z - z0 > 3) ok = gr; else break; } o.climb[s] = ok; }
  { const p = pad(setup, 'dirt'); const f = []; p.v.body.setLinvel({ x: 0, y: 0, z: 14 }, true); p.go(4, { throttle: 0.4 }, () => { f.push(p.v.body.linvel().y); }); o.shake = Math.sqrt(f.reduce((a, b) => a + b * b, 0) / f.length); }
  return o;
}

if (process.argv[1].endsWith('bench.mjs')) {
  const cars = process.argv[2] && process.argv[2] !== '-' ? [process.argv[2]] : Object.keys(CARS), styles = process.argv[3] ? [process.argv[3]] : Object.keys(STYLES);
  const rows = {};
  for (const c of cars) for (const s of styles) {
    const m = measure(c, s), t = makeSetup({ car: c, style: s }), n = (x, d = 2) => +x.toFixed(d);
    rows[`${c} ${s}`] = { t100: n(m.t100, 1), top: n(m.top, 0), sh: m.shifts, stop: n(m.stop, 1), latG: n(m.latG), grv: n(m.latGravel), dirt: n(m.latDirt), roll: n(m.rollGrad, 1), rise: n(m.rise), over: n(m.over), beta: n(m.skidBeta, 0), tap: n(m.tapBeta, 0), slal: n(m.slalomBeta, 0), up: n(Math.min(m.slalomUp, m.tapUp)), drB: n(m.driftBeta, 0), drT: n(m.driftTime, 1), climb: Object.values(m.climb).map((q) => Math.round(q * 100)).join('/'), shake: n(m.shake), ride: n(m.ride), d90: `${n(turn90(t, 60, 0), 0)}/${n(turn90(t, 60, 1), 0)}`, inis: n(descent(t), 0) };
  }
  console.table(rows);
}
export { seat };
