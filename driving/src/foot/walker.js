// Yaya fiziği: arabadan inme yeri, yürüme, koşma, zıplama, yüzme, düşme.
// Ekran gerektirmez; testler de aynı kodu Node üzerinde çalıştırır.
import { Quaternion, Vector3 } from 'three';
import { RIDE } from '../vehicle.js';

export const WALK = 2.1, RUN = 5.6, SWIM = 1.5; // m/sn
export const RADIUS = 0.28, HEIGHT = 1.74;
const HALF = HEIGHT / 2 - RADIUS, CENTER = HEIGHT / 2 + 0.02; // kapsülün düz yarısı; ayaktan merkeze
const GRAVITY = 14, JUMP = 5.2;
const HARD = 14; // bu hızdan sert inişte (yaklaşık 7 m düşüş) güvenli yere dönülür
const DEPTH = 1.25; // su bundan derinse yüzülür
const TRUNK = 0.24; // ağaç gövdesi yarıçapı, ölçek 1 için

const DOWN = { x: 0, y: -1, z: 0 };

/** solid(x, z): harita zemini; waterAt(x, z): su yüzeyi ya da null; trees(x, z): yakındaki ağaçlar [x, z, ölçek] */
export class Walker {
  constructor(RAPIER, sim, { ground, waterAt = () => null, trees = () => [] }) {
    Object.assign(this, { RAPIER, sim, ground, waterAt, trees });
    this.on = false;
    this.pos = new Vector3(); this.vel = new Vector3(); // pos: ayakların bastığı nokta
    this.shape = new RAPIER.Capsule(HALF, RADIUS);
    this.falls = 0;
  }

  /** Yakındaki ilk katı yüzey; arabanın kendisi sayılmaz. */
  ray(from, dir, far) {
    const car = this.sim.vehicle.body, me = this.body;
    return this.sim.world.castRayAndGetNormal(new this.RAPIER.Ray(from, dir), far, true, undefined, undefined, undefined, undefined,
      (c) => { const b = c.parent(); return !b || (b.handle !== car.handle && b.handle !== me?.handle); });
  }

  /** Noktada ayakta durulabiliyorsa ayak yüksekliği, yoksa null. */
  stand(x, y, z, up = 1.1, down = 1.1) {
    const hit = this.ray({ x, y: y + up, z }, DOWN, up + down);
    if (!hit || hit.timeOfImpact < 0.02 || hit.normal.y < 0.72) return null;
    const foot = y + up - hit.timeOfImpact, water = this.waterAt(x, z);
    if (water !== null && water - foot > 0.8) return null;
    const lift = 0.16, me = this.body;
    const blocked = this.sim.world.intersectionWithShape({ x, y: foot + CENTER + lift, z }, { x: 0, y: 0, z: 0, w: 1 }, this.shape,
      undefined, undefined, undefined, undefined, (c) => !me || c.parent()?.handle !== me.handle);
    return blocked ? null : foot;
  }

  /** Arabanın yanında inilecek yer: önce sürücü kapısı, sonra öteki kapı, arka ve ön. */
  spotByCar() {
    const v = this.sim.vehicle, car = v.setup.car, w = car.width / 2 + 0.5, l = car.length / 2 + 0.55;
    const middle = v.pos.clone(); middle.y += 0.25;
    for (const [x, z] of [[w, 0.15], [w, -0.75], [-w, 0.15], [-w, -0.75], [0, -l], [0, l]]) {
      const p = new Vector3(x, -RIDE, z).applyQuaternion(v.quat).add(v.pos), y = this.stand(p.x, p.y, p.z);
      if (y === null) continue;
      // Arada duvar ya da bariyer olmasın
      const dir = new Vector3(p.x, y + 0.6, p.z).sub(middle), far = dir.length(); dir.normalize();
      if (this.ray(middle, dir, far)) continue;
      return { x: p.x, y, z: p.z, yaw: Math.atan2(p.x - v.pos.x, p.z - v.pos.z) };
    }
    return null;
  }

  /** Arabaya uzaklık (gövdenin yüzeyinden, m) */
  get toCar() {
    const v = this.sim.vehicle, car = v.setup.car, q = new Quaternion().copy(v.quat).invert(), p = this.pos.clone().sub(v.pos).applyQuaternion(q);
    return Math.hypot(Math.max(0, Math.abs(p.x) - car.width / 2), Math.max(0, Math.abs(p.z) - car.length / 2), Math.max(0, Math.abs(p.y + RIDE) - 0.8));
  }

  /** Arabadan in. Yer yoksa false. */
  leave() {
    const spot = this.spotByCar(); if (!spot) return false;
    const v = this.sim.vehicle, { RAPIER } = this, world = this.sim.world;
    // Araba, binene kadar olduğu yerde sabit durur (yokuşta da)
    v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    v.body.setBodyType(RAPIER.RigidBodyType.Fixed, true); v.speed = v.skid = v.scrub = v.impact = v.throttle = 0;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), this.body);
    const c = this.control = world.createCharacterController(0.02);
    c.setUp({ x: 0, y: 1, z: 0 }); c.enableAutostep(0.38, 0.12, false); c.enableSnapToGround(0.4);
    c.setMaxSlopeClimbAngle(0.86); c.setMinSlopeSlideAngle(0.95); // 49 dereceye kadar tırmanır
    c.setApplyImpulsesToDynamicBodies(true); c.setCharacterMass(70);
    this.on = true; this.put(spot);
    return true;
  }

  put({ x, y, z, yaw = this.yaw }) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw;
    this.body.setTranslation({ x, y: y + CENTER, z }, true);
    this.grounded = true; this.airborne = 0; this.swimming = false; this.speed = 0; this.moved = true; // kamera buna bakıp yerine atlar
    this.safe = [{ x, y, z }]; this.since = 0;
  }

  /** Arabanın yanına dön (R). */
  back() { const spot = this.spotByCar(); if (spot) this.put(spot); return !!spot; }

  /** Arabaya bin. */
  enter() {
    if (!this.on) return;
    const { sim } = this;
    this.on = false; sim.world.removeCharacterController(this.control); sim.world.removeRigidBody(this.body); this.body = this.collider = this.control = null;
    sim.vehicle.body.setBodyType(this.RAPIER.RigidBodyType.Dynamic, true);
    sim.vehicle.readPose(); sim.trail = [];
    sim.stuck = -8; // yol dışına park edildiyse kalkmaya vakit olsun
  }

  /** wish: { x, z } dünya yönünde istek (boyu 0..1), run, jump */
  step(dt, { x = 0, z = 0, run = false, jump = false }) {
    const { pos, vel } = this, water = this.waterAt(pos.x, pos.z);
    this.swimming = water !== null && water - pos.y > DEPTH - 0.02 && (this.ground(pos.x, pos.z) ?? -1e9) < water - DEPTH + 0.05;
    const top = this.swimming ? SWIM : run ? RUN : WALK, k = 1 - Math.exp(-(this.grounded ? 11 : this.swimming ? 4 : 2.5) * dt);
    vel.x += (x * top - vel.x) * k; vel.z += (z * top - vel.z) * k;
    if (this.swimming) vel.y += ((water - DEPTH - pos.y) * 5 - vel.y) * (1 - Math.exp(-6 * dt)); // yüzeyde kal
    else if (jump && (this.grounded || (this.airborne < 0.1 && vel.y <= 0))) { vel.y = JUMP; this.grounded = false; this.airborne = 1; this.jumped = true; } // kenardan az önce ayrıldıysa da zıplar
    else if (this.grounded) vel.y = -1.5;
    else vel.y = Math.max(-40, vel.y - GRAVITY * dt);

    let dx = vel.x * dt, dz = vel.z * dt;
    for (const [tx, tz, s] of this.trees(pos.x, pos.z)) { // gövdenin çevresinden dolan
      const r = TRUNK * s + RADIUS, ox = pos.x + dx - tx, oz = pos.z + dz - tz, d = Math.hypot(ox, oz);
      if (d < r && d > 1e-4) { dx += (ox / d) * (r - d); dz += (oz / d) * (r - d); }
    }
    this.control.computeColliderMovement(this.collider, { x: dx, y: vel.y * dt, z: dz });
    let m = this.control.computedMovement(); const falling = vel.y, far = Math.hypot(dx, dz);
    // Düz zeminde bazen tek adım takılır (üçgen birleşimleri): ayağı bir santim kaldırıp yeniden dene
    if (this.grounded && far > 1e-3 && Math.hypot(m.x, m.z) < far * 0.5) {
      this.control.computeColliderMovement(this.collider, { x: dx, y: 0.012, z: dz });
      const again = this.control.computedMovement();
      if (Math.hypot(again.x, again.z) > Math.hypot(m.x, m.z) * 1.5 + 1e-4) { m = again; this.lifted = true; }
    }
    const was = this.grounded; this.grounded = !this.swimming && (this.control.computedGrounded() || this.lifted) && vel.y <= 0; this.lifted = false;
    this.airborne = this.grounded ? 0 : this.airborne + dt;
    pos.x += m.x; pos.y += m.y; pos.z += m.z;
    this.body.setNextKinematicTranslation({ x: pos.x, y: pos.y + CENTER, z: pos.z });
    this.sim.world.step();

    this.speed = Math.hypot(m.x, m.z) / dt;
    if (this.speed < Math.hypot(vel.x, vel.z) * 0.5) { vel.x = m.x / dt; vel.z = m.z / dt; } // duvara dayandı
    if (!this.grounded && !this.swimming && vel.y < 0) vel.y = Math.max(vel.y, Math.min(0, m.y / dt - 1.5)); // dik yamaçta kayıyor; basamak yukarı fırlatmasın
    if (this.speed > 0.15 && (x || z)) { const want = Math.atan2(x, z), d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += d * (1 - Math.exp(-11 * dt)); }

    const floor = this.ground(pos.x, pos.z);
    if ((!was && this.grounded && falling < -HARD) || falling < -32 || (floor !== null && pos.y < floor - 3)) return this.fall();
    if ((this.since += dt) > 0.5) {
      this.since = 0;
      if (this.grounded && !(water !== null && water > pos.y + 0.6)) { this.safe.push({ x: pos.x, y: pos.y, z: pos.z }); if (this.safe.length > 6) this.safe.shift(); }
    }
  }

  /** Yüksekten düştü ya da haritanın altına kaçtı: az önceki sağlam yere dön, o da olmazsa arabaya. */
  fall() {
    this.falls++; const spot = this.safe[0];
    if (this.stand(spot.x, spot.y, spot.z) !== null) this.put(spot); else if (!this.back()) this.put(spot);
  }
}
