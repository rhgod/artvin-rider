// Araç fiziği. Gövde bir Rapier katı cismi; dört tekerlek aşağı ışın atar.
// Süspansiyon, tutuş, motor ve fren kuvvetlerini biz hesaplayıp gövdeye uygularız.
// Yerel eksenler: +Z ileri, +Y yukarı, +X sol. steer > 0 sola döner.
import { Quaternion, Vector3 } from 'three';
import { SURFACES } from './config.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const approach = (v, target, step) => v + clamp(target - v, -step, step);

export const CAR = {
  halfWidth: 0.82, halfHeight: 0.3, halfLength: 2.0,
  wheelRadius: 0.32, wheelX: 0.72, axleFront: 1.28, axleRear: -1.22, mountY: -0.08,
};

export class Vehicle {
  constructor(RAPIER, world, config, surfaceAt) {
    this.RAPIER = RAPIER; this.world = world; this.config = config; this.surfaceAt = surfaceAt;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setCanSleep(false).setAngularDamping(0.15));
    const col = (hx, hy, hz, y, z) => world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(hx - 0.08, hy - 0.08, hz - 0.08, 0.08)
        .setTranslation(0, y, z).setDensity(0).setFriction(0.35).setRestitution(0.15), this.body);
    this.colliders = [
      col(CAR.halfWidth, CAR.halfHeight, CAR.halfLength, 0.14, 0),
      col(0.68, 0.28, 0.95, 0.68, -0.2),
    ];
    this.wheels = [[1, 1], [-1, 1], [1, 0], [-1, 0]].map(([side, front]) => ({
      front: !!front,
      local: new Vector3(side * CAR.wheelX, CAR.mountY, front ? CAR.axleFront : CAR.axleRear),
      length: config.suspensionLength, load: 0, grounded: false, slip: 0, spin: 0, steer: 0, surface: 'asphalt',
      point: new Vector3(),
    }));
    this.steer = 0; // -1..1
    this.speed = 0; // ileri hız (m/s)
    this.grounded = 0;
    this.skid = 0;
    this.pos = new Vector3(); this.quat = new Quaternion();
    this.up = new Vector3(); this.forward = new Vector3(); this.left = new Vector3();
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.applyConfig();
  }

  /** Kütle ve ağırlık merkezi değişince çağrılır. */
  applyConfig() {
    const { mass: m, centerOfMass } = this.config;
    const w = 1.6, h = 1.0, l = 4;
    this.body.setAdditionalMassProperties(m, { x: 0, y: centerOfMass, z: 0 },
      { x: (m / 12) * (h * h + l * l), y: (m / 12) * (w * w + l * l), z: (m / 12) * (w * w + h * h) * 1.4 },
      { x: 0, y: 0, z: 0, w: 1 }, true);
  }

  reset({ x, y, z, yaw }) {
    this.body.setTranslation({ x, y: y + 0.75, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0;
    this.readPose();
  }

  readPose() {
    const t = this.body.translation(), r = this.body.rotation();
    this.pos.set(t.x, t.y, t.z); this.quat.set(r.x, r.y, r.z, r.w);
    this.up.set(0, 1, 0).applyQuaternion(this.quat);
    this.forward.set(0, 0, 1).applyQuaternion(this.quat);
    this.left.set(1, 0, 0).applyQuaternion(this.quat);
  }

  /** input: { throttle 0..1, brake 0..1, steer -1..1 (+ sol), handbrake 0..1 } */
  step(dt, input) {
    const c = this.config, body = this.body;
    this.readPose();
    const { up, forward, left, pos } = this;
    const lv = body.linvel(), vel = new Vector3(lv.x, lv.y, lv.z);
    const av = body.angvel(), ang = new Vector3(av.x, av.y, av.z);
    const speed = this.speed = vel.dot(forward);
    const side = vel.dot(left);
    const abs = Math.abs(speed);

    // Fren tuşu, araç durunca geri vitese dönüşür (gaz da geri giderken frendir).
    let drive = 0, brake = 0;
    if (input.throttle > 0) speed < -0.8 ? (brake = input.throttle) : (drive = input.throttle);
    if (input.brake > 0) speed > 0.8 ? (brake = input.brake) : (drive = drive ? 0 : -input.brake);

    // Direksiyon: hız arttıkça açı daralır, kayarken hafifçe karşıya kırar.
    const rate = Math.abs(input.steer) > 0.05 && input.steer * this.steer >= 0 ? c.steerSpeed : c.steerReturn;
    this.steer = approach(this.steer, clamp(input.steer, -1, 1), rate * dt);
    const f = clamp(abs / 32, 0, 1);
    let angle = this.steer * (c.steerHighSpeedDeg + (c.steerLowSpeedDeg - c.steerHighSpeedDeg) * (1 - f) ** 2) * DEG;
    if (speed > 5) angle += clamp(Math.atan2(side, speed), -0.7, 0.7) * c.counterSteer;
    angle = clamp(angle, -42 * DEG, 42 * DEG);

    // Motor kuvveti
    let engine = 0;
    const top = (drive >= 0 ? c.topSpeedKmh : c.reverseSpeedKmh) / 3.6;
    if (drive) engine = drive * Math.min(c.engineForce, c.enginePower / Math.max(abs, 1)) * clamp((top - abs) / 3, 0, 1);

    const k = (c.mass / 4) * (2 * Math.PI * c.suspensionHz) ** 2;
    const damp = 2 * c.suspensionDamping * Math.sqrt(k * (c.mass / 4));
    const com = body.worldCom();
    const comV = new Vector3(com.x, com.y, com.z);
    const quarter = c.mass / 4;
    this.grounded = 0; this.skid = 0;

    for (const w of this.wheels) {
      const top0 = 0.35; // ışın bağlantı noktasının biraz üstünden başlar
      const mount = w.local.clone().applyQuaternion(this.quat).add(pos);
      const reach = c.suspensionLength + CAR.wheelRadius;
      this.ray.origin = { x: mount.x + up.x * top0, y: mount.y + up.y * top0, z: mount.z + up.z * top0 };
      this.ray.dir = { x: -up.x, y: -up.y, z: -up.z };
      const hit = this.world.castRayAndGetNormal(this.ray, reach + top0, true, undefined, undefined, undefined, body);
      w.steer = w.front ? angle : 0;
      w.grounded = false; w.slip = 0; w.load = 0;
      const n = hit && new Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
      if (!hit || n.dot(up) < 0.3) {
        w.length = approach(w.length, c.suspensionLength, 3 * dt);
        w.spin += ((w.front ? speed : speed + drive * 12) / CAR.wheelRadius) * dt;
        continue;
      }
      const hitDist = hit.timeOfImpact - top0;
      const length = clamp(hitDist - CAR.wheelRadius, -0.1, c.suspensionLength);
      const point = w.point.copy(mount).addScaledVector(up, -hitDist);
      const arm = point.clone().sub(comV);
      const pv = ang.clone().cross(arm).add(vel);
      w.length = length; w.grounded = true; this.grounded++;

      // Süspansiyon: yay + amortisör. Statik yükü taşıması için ön gerilim eklenir.
      const travel = c.suspensionLength - length;
      const preload = quarter * c.gravity * 0.35;
      let load = k * travel + preload * clamp(travel / 0.05, 0, 1) - damp * pv.dot(n);
      if (length < 0.04) load += k * 4 * (0.04 - length); // dibe vurma takozu
      load = clamp(load, 0, c.mass * c.gravity * 2.5);
      w.load = load;

      // Zemine paralel yönler
      const cosA = Math.cos(w.steer), sinA = Math.sin(w.steer);
      const fwd = forward.clone().multiplyScalar(cosA).addScaledVector(left, sinA);
      fwd.addScaledVector(n, -fwd.dot(n)).normalize();
      const lat = n.clone().cross(fwd);
      const vf = pv.dot(fwd), vl = pv.dot(lat);

      w.surface = this.surfaceAt(hit.collider, point.x, point.z);
      const surf = SURFACES[w.surface];
      const hb = w.front ? 0 : input.handbrake;
      const mu = (w.front ? c.gripFront : c.gripRear) * surf.grip * (1 - hb * (1 - c.handbrakeGrip));
      const maxF = mu * load;

      // Yanal: kayma açısı eğrisi. Tepe açıdan sonra tutuş slidingGrip'e iner.
      const slip = Math.abs(Math.atan2(vl, Math.abs(vf) + 0.5)) / (c.peakSlipDeg * DEG);
      const curve = slip < 1 ? slip * (2 - slip) : c.slidingGrip + (1 - c.slidingGrip) * Math.exp(-(slip - 1) * 0.9);
      let fy = -Math.sign(vl) * Math.min(maxF * curve, (quarter * Math.abs(vl)) / dt * 0.6);

      // Boyuna: motor, fren, el freni, yuvarlanma direnci
      let fx = engine * (w.front ? 1 - c.driveRear : c.driveRear) / 2;
      let resist = brake * c.brakeForce * (w.front ? c.brakeFront : 1 - c.brakeFront) / 2
        + hb * c.handbrakeForce / 2 + surf.drag * load + (drive ? 0 : c.engineBraking / 4);
      if (!drive && !brake && abs < 0.6) resist += c.brakeForce / 4; // dururken yokuşta kaymasın
      fx -= Math.sign(vf) * Math.min(resist, (quarter * Math.abs(vf)) / dt * 0.6);

      const total = Math.hypot(fx, fy);
      if (total > maxF) { fx *= maxF / total; fy *= maxF / total; }
      w.slip = clamp((slip - 1) * 0.6, 0, 1) * clamp((Math.abs(vl) - 1) / 3, 0, 1);
      if (hb && abs > 3) w.slip = Math.max(w.slip, 0.6);
      this.skid = Math.max(this.skid, w.slip);
      if (!(hb > 0.5)) w.spin += (vf / CAR.wheelRadius) * dt;

      body.applyImpulseAtPoint({ x: n.x * load * dt, y: n.y * load * dt, z: n.z * load * dt }, point, true);
      // Yatmayı azaltmak için lastik kuvvetini ağırlık merkezine yaklaştır.
      const grip = fwd.multiplyScalar(fx * dt).addScaledVector(lat, fy * dt);
      const at = point.clone().addScaledVector(up, -arm.dot(up) * (1 - c.rollInfluence));
      body.applyImpulseAtPoint(grip, at, true);
    }

    // Hava direnci, yere basma kuvveti ve yardımcılar
    const v2 = vel.lengthSq(), v = Math.sqrt(v2);
    const air = vel.clone().multiplyScalar(-0.42 * v * dt);
    if (this.grounded) air.addScaledVector(up, -c.downforce * v2 * dt);
    body.applyImpulse(air, true);
    const Iy = (c.mass / 12) * (1.6 * 1.6 + 16);
    if (this.grounded >= 2) {
      const yaw = ang.dot(up);
      body.applyTorqueImpulse(up.clone().multiplyScalar(-yaw * c.yawDamping * Iy * dt), true);
    } else if (this.grounded === 0 && c.airControl) {
      const level = up.clone().cross(new Vector3(0, 1, 0)).multiplyScalar(c.airControl * Iy * dt);
      level.addScaledVector(up, input.steer * c.airControl * 0.5 * Iy * dt);
      body.applyTorqueImpulse(level, true);
    }
  }
}
