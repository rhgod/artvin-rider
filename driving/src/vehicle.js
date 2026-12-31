// Araç fiziği. Gövde bir Rapier katı cismi; dört tekerlek aşağı ışın atar.
// Süspansiyon, lastik, motor, vites, diferansiyel ve fren kuvvetlerini biz hesaplayıp gövdeye uygularız.
// Yerel eksenler: +Z ileri, +Y yukarı, +X sol. steer > 0 sola döner.
import { Quaternion, Vector3 } from 'three';
import { SURFACES, WEATHER_GRIP, underfoot } from './config.js';

const DEG = Math.PI / 180, RPM = 60 / (2 * Math.PI);
export const RIDE = 0.55; // gövde merkezinin, boş araç dururken yerden yüksekliği
const DRIVER = { kg: 75, x: 0.36, y: 0.62, z: 0.05 };
const REST = 0.2; // boş araçta süspansiyon boyu
const KAPPA = 0.1, ALPHA = 7.5 * DEG; // asfaltta en iyi tutuşun geldiği kayma oranı ve açısı
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const approach = (v, target, step) => v + clamp(target - v, -step, step);

/** Konuma bağlı, tekrarlanabilir pürüz: -1..1 */
const hash = (x, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
export const bump = (s, x, z) => (s.rough ? s.rough * (0.75 * noise(x / s.wave, z / s.wave) + 0.35 * noise((x * 2.7) / s.wave + 31, (z * 2.7) / s.wave)) : 0);

export const curveAt = (curve, x) => {
  if (x <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) if (x <= curve[i][0]) { const [a, b] = [curve[i - 1], curve[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); }
  return curve.at(-1)[1];
};

/** Birleşik kayma eğrisi: 1'e kadar yükselir, sonra "slide" değerine iner. */
const tyre = (s, slide) => (s < 1 ? s * (1.5 - 0.5 * s * s) : slide + (1 - slide) * Math.exp(-(s - 1) * 0.8));

export class Vehicle {
  /** Haritadaki zemin türünün bu havadaki tutuşu */
  feel(surface) { return SURFACES[WEATHER_GRIP ? underfoot(surface, this.cover) : surface]; }

  constructor(RAPIER, world, setup, surfaceAt) {
    this.cover = null; // yerin hali: { snow, mud }, hava belirler
    this.RAPIER = RAPIER; this.world = world; this.surfaceAt = surfaceAt;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setCanSleep(false).setAngularDamping(0.05));
    this.colliders = [];
    this.wheels = [[1, 1], [-1, 1], [1, 0], [-1, 0]].map(([side, front]) => ({
      side, front: !!front, local: new Vector3(), length: REST, load: 0, grounded: false, slip: 0, spin: 0, omega: 0, steer: 0, bump: 0, surface: 'asphalt', point: new Vector3(),
    }));
    this.pos = new Vector3(); this.quat = new Quaternion();
    this.up = new Vector3(); this.forward = new Vector3(); this.left = new Vector3();
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.clear();
    this.applySetup(setup);
  }

  clear() {
    this.steer = 0; this.speed = 0; this.grounded = 0; this.skid = 0; this.scrub = 0;
    this.gear = 1; this.rpm = 800; this.shift = 0; this.shiftHold = 0; this.throttle = 0; this.cut = 0; this.ease = 0; this.transfer = 0; this.impact = 0;
    for (const w of this.wheels) { w.omega = 0; w.length = REST; w.slip = 0; }
  }

  /** Araç, versiyon ya da yük değişince çağrılır. */
  applySetup(setup) {
    const { RAPIER, body } = this, car = setup.car;
    if (this.setup?.car !== car) {
      for (const c of this.colliders) this.world.removeCollider(c, false);
      const col = (w, y0, y1, z0, z1) => this.world.createCollider(
        RAPIER.ColliderDesc.roundCuboid(w / 2 - 0.08, (y1 - y0) / 2 - 0.08, (z1 - z0) / 2 - 0.08, 0.08)
          .setTranslation(0, (y0 + y1) / 2 - RIDE, (z0 + z1) / 2).setDensity(0).setFriction(0.35).setRestitution(0.12), body);
      const l = car.length / 2, belt = car.height * 0.62;
      this.colliders = [
        col(car.width - 0.1, car.clearance + 0.1, belt, -l, l), // gövde
        col(car.width - 0.3, car.clearance, car.clearance + 0.3, -car.wheelbase / 2 + 0.35, car.wheelbase / 2 - 0.35), // taban
        col(car.width - 0.34, belt - 0.1, car.height, -l + 0.35, l * 0.42), // kabin
      ];
      this.gear = 1;
    }
    this.setup = setup;

    // Kütle, ağırlık merkezi ve eylemsizlik: boş araç + sürücü + yük
    const empty = { kg: car.mass, x: 0, y: car.cg, z: (car.frontShare - 0.5) * car.wheelbase };
    const items = [empty, DRIVER, ...setup.load];
    const m = this.mass = items.reduce((s, i) => s + i.kg, 0);
    const mean = (k) => items.reduce((s, i) => s + i.kg * i[k], 0) / m;
    const c = this.cg = { x: mean('x') * 0.4, y: mean('y'), z: mean('z') }; // sürücünün yana etkisi yumuşatıldı
    const w = car.width * 0.86, h = car.height * 0.72, l = car.length * 0.95, e = car.mass / 12;
    const I = { x: e * (h * h + l * l), y: e * (w * w + l * l), z: e * (w * w + h * h) * 1.15 };
    for (const i of items) {
      const dx = i.x - c.x, dy = i.y - c.y, dz = i.z - c.z;
      I.x += i.kg * (dy * dy + dz * dz); I.y += i.kg * (dx * dx + dz * dz); I.z += i.kg * (dx * dx + dy * dy);
    }
    this.inertia = I;
    body.setAdditionalMassProperties(m, { x: c.x, y: c.y - RIDE, z: c.z }, I, { x: 0, y: 0, z: 0, w: 1 }, true);

    // Yaylar boş araca göre seçilir; yük binince araç gerçekten çöker ve yumuşar.
    this.brakeMass = (car.mass + DRIVER.kg) / 2; // frenler yükle güçlenmez
    const base = car.mass + DRIVER.kg, bz = (car.mass * empty.z + DRIVER.kg * DRIVER.z) / base;
    this.axles = [1, -1].map((s) => {
      const share = 0.5 + (s * bz) / car.wheelbase, corner = (base * share) / 2, hz = car.hz * setup.stiff ** 0.5 * (s > 0 ? 1 : 1.08);
      const k = corner * (2 * Math.PI * hz) ** 2;
      return { corner, k, c: 2 * car.damp * setup.damp * Math.sqrt(k * corner), free: REST + (corner * setup.gravity) / k, arb: k * (s > 0 ? car.arbFront : car.arbRear) * setup.arb };
    });
    for (const w0 of this.wheels) {
      w0.local.set((w0.side * (w0.front ? car.trackFront : car.trackRear)) / 2, car.wheelRadius - RIDE + REST, (w0.front ? 1 : -1) * car.wheelbase / 2);
      w0.length = Math.min(w0.length, this.axles[w0.front ? 0 : 1].free);
    }
  }

  reset({ x, y, z, yaw }) {
    this.body.setTranslation({ x, y: y + RIDE + 0.06, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.clear(); this.readPose();
  }

  readPose() {
    const t = this.body.translation(), r = this.body.rotation();
    this.pos.set(t.x, t.y, t.z); this.quat.set(r.x, r.y, r.z, r.w);
    this.up.set(0, 1, 0).applyQuaternion(this.quat);
    this.forward.set(0, 0, 1).applyQuaternion(this.quat);
    this.left.set(1, 0, 0).applyQuaternion(this.quat);
  }

  ratio(gear = this.gear) { const c = this.setup.car; return (gear < 0 ? -c.reverse : c.gears[gear - 1]) * c.final; }

  /** Otomatik vites. need: yokuş ve hava direnci için gereken itiş (N). descend: inişte motor freni için küçük vites. */
  shiftGear(dt, drive, speed, need, descend) {
    const { car, power } = this.setup, e = car.engine;
    this.shift = Math.max(0, this.shift - dt); this.shiftHold = Math.max(0, this.shiftHold - dt);
    if (drive < 0) { if (this.gear > 0) { this.gear = -1; this.shift = 0.2; } return; }
    if (this.gear < 0) { this.gear = 1; this.shift = 0.2; return; }
    if (this.shift || this.shiftHold) return;
    const rpmIn = (g) => (Math.max(speed, 0) / car.wheelRadius) * this.ratio(g) * RPM;
    const now = rpmIn(this.gear), up = e.idle + (e.redline - e.idle) * (0.34 + 0.6 * drive), down = e.idle + (e.redline - e.idle) * (0.1 + 0.3 * drive);
    const pull = (g) => (curveAt(e.torque, rpmIn(g)) * power * this.ratio(g) * car.efficiency) / car.wheelRadius;
    let to = this.gear;
    if (descend) { if (this.gear > 2 && rpmIn(this.gear - 1) < e.redline * 0.7) to--; }
    else if (now > up && this.gear < car.gears.length && (pull(this.gear + 1) > need * 1.08 || now > e.redline * 0.985)) to++;
    else if (this.gear > 1 && now < down && rpmIn(this.gear - 1) < e.redline * 0.86) to--;
    else if (this.gear > 1 && drive > 0.7 && pull(this.gear) < need && rpmIn(this.gear - 1) < e.redline * 0.92) to--;
    if (to !== this.gear) { this.shiftHold = to > this.gear ? 0.7 : 0.35; this.gear = to; this.shift = car.shiftTime; }
  }

  /** input: { throttle 0..1, brake 0..1, steer -1..1 (+ sol), handbrake 0..1 } */
  step(dt, input) {
    const s = this.setup, car = s.car, e = car.engine, R = car.wheelRadius, body = this.body, g = s.gravity, m = this.mass;
    this.readPose();
    const { up, forward, left, pos } = this;
    const lv = body.linvel(), vel = new Vector3(lv.x, lv.y, lv.z);
    const av = body.angvel(), ang = new Vector3(av.x, av.y, av.z);
    const speed = this.speed = vel.dot(forward), side = vel.dot(left), abs = Math.abs(speed);
    const planar = Math.hypot(speed, side), beta = planar > 2 ? Math.atan2(side, abs) : 0;

    // Fren tuşu, araç durunca geri vitese dönüşür (gaz da geri giderken frendir).
    let drive = 0, brake = 0;
    if (input.throttle > 0) speed < -0.8 ? (brake = input.throttle) : (drive = input.throttle);
    if (input.brake > 0) speed > 0.8 ? (brake = input.brake) : (drive = drive ? 0 : -input.brake);
    if (brake) drive = 0;

    // Bastığı zeminin ortalaması: direksiyon sınırı ve yardımcılar kullanır
    let mu = 0, peak = 0;
    for (const w of this.wheels) { const f = this.feel(w.surface); mu += f.grip / 4; peak += f.peak / 4; }
    mu *= s.grip * car.grip;

    // Direksiyon: hızlandıkça açı, lastiğin en iyi tuttuğu yere kadar daralır (tuşla sürüş için).
    // Virajda yüklüyken daha yumuşak döner; toplarken ve ters yöne basarken daha hızlıdır.
    const yawRate = ang.dot(up), loaded = clamp(Math.abs(yawRate * speed) / Math.max(mu * g, 1), 0, 1);
    let rate = s.steerReturn;
    if (Math.abs(input.steer) > 0.05) rate = input.steer * this.steer < 0 ? s.steerReturn * 1.4 : Math.abs(input.steer) < Math.abs(this.steer) ? s.steerReturn : s.steerSpeed * (1 - s.steerLoad * loaded);
    this.steer = approach(this.steer, clamp(input.steer, -1, 1), rate * dt);
    const best = Math.atan((car.wheelbase * mu * g) / Math.max(abs * abs, 1)) + ALPHA * s.peak * peak * 0.85;
    let angle = this.steer * Math.min(car.maxSteer * DEG, best * s.steerOver);
    if (speed > 4) angle += clamp(beta, -0.8, 0.8) * s.counter;
    angle = clamp(angle, -car.maxSteer * 1.1 * DEG, car.maxSteer * 1.1 * DEG);

    // Viraj dengesi: direksiyon basılıyken burun istenen kadar dönemiyorsa (önden kaçıyorsa) gaz kısılır. Fren yapılmaz.
    let push = 0;
    if (s.cornerCut && speed > 7 && this.grounded >= 2) {
      const cap = (mu * g * 1.05) / speed, want = clamp((speed / car.wheelbase) * Math.tan(angle), -cap, cap);
      const short = Math.abs(want) > 0.05 ? 1 - (yawRate * Math.sign(want)) / Math.abs(want) : 0;
      push = clamp((short - 0.08) * 6, 0, 1) * clamp((Math.abs(this.steer) - 0.35) * 2.5, 0, 1) * clamp((speed - 7) / 4, 0, 1) * s.cornerCut;
    }
    this.ease += (push - this.ease) * (1 - Math.exp(-dt * (push > this.ease ? 8 : 3)));

    // Motor ve vites
    const drag = 0.6 * car.cdA * speed * speed;
    // Yokuş aşağı, ayak gazda ve frende değilken: hızı tutmak için gereken geri çekiş (N)
    const hold = !drive && !brake && !input.handbrake && speed > 5 && forward.y < -0.03 ? Math.max(0, -m * g * forward.y - drag - m * g * 0.012) : 0;
    this.shiftGear(dt, drive, speed, m * g * forward.y + drag, hold > 0);
    const ratio = this.ratio(), rear = s.driveRear >= 0 ? s.driveRear : 0;
    const [fl, fr, rl, rr] = this.wheels;
    const axleSpeed = ((fl.omega + fr.omega) * (1 - rear) + (rl.omega + rr.omega) * rear) / 2;
    const geared = Math.max(0, axleSpeed * ratio * RPM), launch = drive ? e.idle + (car.launch - e.idle) * Math.abs(drive) : e.idle;
    const slipping = geared < launch; // debriyaj kayıyor
    const target = this.shift && !drive ? Math.max(e.idle, geared) : slipping ? launch : geared;
    this.rpm += (Math.min(target, e.redline * 1.04) - this.rpm) * (1 - Math.exp(-dt * (this.shift ? 9 : 22)));
    this.throttle += ((this.shift ? 0 : Math.abs(drive)) - this.throttle) * (1 - Math.exp(-dt * 14));
    let torque = 0;
    if (drive && !this.shift) {
      const limit = clamp((e.redline * 1.02 - geared) / 150, 0, 1), top = s.topSpeed ? clamp((s.topSpeed / 3.6 - abs) / 2, 0, 1) : 1;
      torque = Math.abs(drive) * curveAt(e.torque, Math.max(geared, launch)) * s.power * limit * top * (1 - this.cut) * (1 - this.ease);
    } else if (!drive && !slipping) {
      const base = (12 + 0.0085 * geared) * s.engineBrake;
      // İnişte motor freni, en çok düzdekinin üç katına kadar, hızın artmasını önleyecek kadar güçlenir.
      torque = -clamp((hold * R) / Math.max(Math.abs(ratio), 1), base, base * 3);
    }
    const axleTorque = torque * ratio * car.efficiency;

    // Dört çeker: bir aks ötekinden hızlı dönünce kavrama torkun bir bölümünü yavaş olana geçirir.
    let share = rear;
    if (car.awd) {
      const slipNow = (fl.omega + fr.omega - rl.omega - rr.omega) / 2 * Math.sign(ratio);
      const want = drive ? clamp((slipNow * car.awd.gain) / Math.max(Math.abs(axleTorque), 200), rear ? -car.awd.max : 0, car.awd.max) : 0;
      this.transfer += (want - this.transfer) * (1 - Math.exp(-dt * (Math.abs(want) > Math.abs(this.transfer) ? 14 : 4)));
      share = clamp(rear + this.transfer, 0, 1);
    }
    const reflected = drive && !slipping ? e.inertia * ratio * ratio / 2 : 0;

    const com = body.worldCom(), comV = new Vector3(com.x, com.y, com.z), quarter = m / 4;
    this.grounded = 0; this.skid = 0; this.scrub = 0; this.impact = 0;
    let spinning = 0;

    // Önce süspansiyon boyları: denge çubuğu iki yanı birbirine bağlar.
    for (const w of this.wheels) {
      const ax = this.axles[w.front ? 0 : 1], top0 = 0.35;
      const mount = w.mount = w.local.clone().applyQuaternion(this.quat).add(pos), reach = ax.free + R;
      this.ray.origin = { x: mount.x + up.x * top0, y: mount.y + up.y * top0, z: mount.z + up.z * top0 };
      this.ray.dir = { x: -up.x, y: -up.y, z: -up.z };
      const hit = this.world.castRayAndGetNormal(this.ray, reach + top0, true, undefined, undefined, undefined, body);
      const n = hit && new Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
      w.steer = w.front ? angle : 0; w.slip = 0; w.load = 0; w.was = w.grounded;
      w.grounded = !!hit && n.dot(up) >= 0.3;
      if (!w.grounded) { w.length = approach(w.length, ax.free, 3 * dt); continue; }
      w.n = n; w.dist = hit.timeOfImpact - top0;
      w.point.copy(mount).addScaledVector(up, -w.dist);
      w.surface = this.surfaceAt(hit.collider, w.point.x, w.point.z);
      const b = bump(this.feel(w.surface), w.point.x, w.point.z) * s.rough;
      w.rise = w.was ? clamp((b - w.bump) / dt, -1.2, 1.2) : 0; w.bump = b;
      w.length = clamp(w.dist - b - R, -0.05, ax.free);
      this.grounded++;
    }

    this.wheels.forEach((w, i) => {
      const ax = this.axles[w.front ? 0 : 1], mate = this.wheels[i ^ 1];
      const Td = (axleTorque * (w.front ? 1 - share : share)) / 2 - clamp((w.omega - mate.omega) * (rear > 0.3 ? 45 : 8), -400, 400) * (drive ? 1 : 0);
      const I = 1.1 + reflected * (w.front ? 1 - share : share), hb = w.front ? 0 : input.handbrake;
      if (!w.grounded) {
        w.omega += (Td / I) * dt; w.omega -= Math.sign(w.omega) * Math.min(Math.abs(w.omega), (brake * 60 + hb * 200 + 1) * dt);
        w.omega = clamp(w.omega, -200, 200); w.spin += w.omega * dt; return;
      }
      const { n, point } = w, arm = point.clone().sub(comV), pv = ang.clone().cross(arm).add(vel);

      // Süspansiyon: yay, amortisör, denge çubuğu ve dibe vurma takozu
      let load = ax.k * (ax.free - w.length) + ax.c * (w.rise * 0.6 - pv.dot(n)) + ax.arb * (mate.length - w.length);
      const stop = REST - car.travel - w.length;
      if (stop > 0) { load += ax.k * 7 * stop; this.impact = Math.max(this.impact, stop / 0.05); }
      load = w.load = clamp(load, 0, m * g * 2.5);

      const cosA = Math.cos(w.steer), sinA = Math.sin(w.steer);
      const fwd = forward.clone().multiplyScalar(cosA).addScaledVector(left, sinA);
      fwd.addScaledVector(n, -fwd.dot(n)).normalize();
      const lat = n.clone().cross(fwd), vf = pv.dot(fwd), vl = pv.dot(lat);

      // Lastik: tutuş zemine, araca, versiyona ve üstündeki yüke bağlı
      const surf = this.feel(w.surface), ref = ax.corner * g;
      const loose = surf.loose ? car.loose : 1;
      const grip = surf.grip * loose * car.grip * s.grip * (w.front ? 1 : s.gripRear) * clamp(1 - s.loadSense * (load / ref - 1), 0.6, 1.25) * (1 - hb * (1 - s.handbrakeGrip));
      const maxF = grip * load, slide = Math.min(1, surf.slide * s.slide);
      const kp = KAPPA * surf.peak * s.peak, ap = Math.tan(ALPHA * surf.peak * s.peak);
      const den = Math.max(Math.abs(vf), 3), slipV = w.omega * R - vf;
      const sx = slipV / den / kp, sy = -vl / (Math.abs(vf) + 0.6) / ap, sum = Math.hypot(sx, sy) || 1e-6;
      const f = (maxF * tyre(sum, slide)) / sum;
      let fx = f * car.long * sx, fy = clamp(f * sy, -(quarter * Math.abs(vl) * 0.6) / dt, (quarter * Math.abs(vl) * 0.6) / dt);

      // Tekerleğin dönüşü (örtük çözüm: düşük hızda da kararlı)
      const K = ((f * car.long) / den / kp) * R, eff = I + dt * K * R;
      let Tb = brake * s.brake * car.brakeG * g * this.brakeMass * R * (w.front ? 0.68 : 0.32);
      if (s.abs && !hb) Tb = Math.min(Tb, Tb * (1 - s.abs) + s.abs * maxF * car.long * R * Math.sqrt(Math.max(0.1, 1 - Math.min(1, sy * sy) * 0.8)) * 0.98);
      Tb += hb * 0.9 * g * quarter * R * 1.6;
      let om = w.omega + (dt * (Td - fx * R)) / eff;
      om -= Math.sign(om) * Math.min(Math.abs(om), (dt * Tb) / eff);
      om = clamp(om, -260, 260);
      fx = clamp(fx + K * (om - w.omega), -maxF * car.long, maxF * car.long); w.omega = om;
      if (!drive && abs < 0.6) { // dururken yokuşta kaymasın
        fx = clamp(-quarter * ((vf * 0.4) / dt - g * fwd.y), -maxF, maxF); w.omega = vf / R;
      } else fx -= Math.sign(vf) * Math.min(surf.drag * load, (quarter * Math.abs(vf) * 0.3) / dt);
      const total = Math.hypot(fx / car.long, fy);
      if (total > maxF) { fx *= maxF / total; fy *= maxF / total; }

      const sliding = Math.hypot(slipV, vl);
      w.slip = clamp((sum - 1.1) * 0.6, 0, 1) * clamp((sliding - 0.8) / 3, 0, 1);
      if (drive && sx * Math.sign(ratio) > 1) spinning = Math.max(spinning, sx * Math.sign(ratio) - 1);
      this.skid = Math.max(this.skid, w.slip); this.scrub = Math.max(this.scrub, Math.min(1, sum));
      w.spin += w.omega * dt;

      body.applyImpulseAtPoint({ x: n.x * load * dt, y: n.y * load * dt, z: n.z * load * dt }, point, true);
      // roll < 1: lastik kuvvetini ağırlık merkezine yaklaştırıp yatmayı azaltır.
      const push = fwd.multiplyScalar(fx * dt).addScaledVector(lat, fy * dt);
      body.applyImpulseAtPoint(push, point.clone().addScaledVector(up, -arm.dot(up) * (1 - s.roll)), true);
    });

    // Patinaj önleyici
    const tc = Math.max(s.tc, (car.tractionControl ?? 0) * (s.tc > 0 ? 1 : 0));
    this.cut += (clamp(spinning * 0.6, 0, 0.9) * tc - this.cut) * (1 - Math.exp(-dt * 18));

    // Hava direnci ve yardımcılar
    const v = vel.length(), air = vel.clone().multiplyScalar(-0.6 * car.cdA * v * dt);
    if (this.grounded) air.addScaledVector(up, -s.downforce * v * v * dt);
    body.applyImpulse(air, true);
    const Iy = this.inertia.y;
    if (this.grounded >= 2) {
      const yaw = ang.dot(up);
      let help = 0;
      if (planar > 3) {
        // Aracın dönmesi gereken hız; fazlası savrulma, azı kafadan kaçırmadır.
        const cap = (mu * g * 1.05) / planar, wantYaw = clamp((speed / car.wheelbase) * Math.tan(angle), -cap, cap);
        help += (wantYaw - yaw) * s.esp * 3.2;
        const over = Math.abs(beta) - s.driftAngle * DEG;
        if (s.driftAngle && over > 0) help += Math.sign(beta) * Math.min(over * 30, 12) - yaw * Math.min(over * 14, 6); // yanlama sınırı
      }
      body.applyTorqueImpulse(up.clone().multiplyScalar(help * Iy * dt), true);
    } else if (this.grounded === 0 && s.airControl) {
      const level = up.clone().cross(new Vector3(0, 1, 0)).multiplyScalar(s.airControl * Iy * dt);
      level.addScaledVector(up, input.steer * s.airControl * 0.5 * Iy * dt);
      body.applyTorqueImpulse(level, true);
    }
  }
}
