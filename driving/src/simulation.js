// Fizik dünyası: zemin, bariyerler, dubalar, araç ve oyun kuralları.
// Ekran gerektirmez; testler de aynı kodu Node üzerinde çalıştırır.
import { Euler, Quaternion } from 'three';
import { RIDE, Vehicle } from './vehicle.js';

export const DT = 1 / 120;
const FALL_DEPTH = 7; // son bastığın yoldan bu kadar aşağı, dik bir inişle düşersen düştün sayılır
const FALL_SLOPE = 0.35; // daha yatık yerler (çayır, tarla) uçurum değildir
const FALL_VIEW = 2.6; // düşüşü izleme süresi

export class Simulation {
  constructor(RAPIER, track, setup) {
    this.track = track; this.setup = setup;
    const world = this.world = new RAPIER.World({ x: 0, y: -setup.gravity, z: 0 });
    world.timestep = DT;
    const flag = RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES;

    this.terrain = track.buildTerrain();
    world.createCollider(RAPIER.ColliderDesc.trimesh(this.terrain.vertices, this.terrain.indices, flag).setFriction(0.6));
    this.ribbon = track.buildRibbon();
    // Gerçek haritada yol, arazi ağının içindedir; ayrı bir yol çarpışması gerekmez.
    if (!track.roadInTerrain) world.createCollider(
      RAPIER.ColliderDesc.trimesh(this.ribbon.vertices, this.ribbon.indices, flag).setFriction(0.5));

    this.rails = track.buildRails();
    for (const r of this.rails) {
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 0.42, r.length / 2 + 0.05)
        .setTranslation(r.x, r.y, r.z)
        .setRotation(new Quaternion().setFromEuler(new Euler(r.pitch, r.yaw, 0, 'YXZ')))
        .setFriction(0.15).setRestitution(0.2));
    }

    for (const points of track.solids ?? []) {
      const hull = RAPIER.ColliderDesc.convexHull(points);
      if (hull) world.createCollider(hull.setFriction(0.3));
    }

    // Meydandaki rampa (kama), varsa
    const m = track.ramp, y0 = track.road[track.startIndex].y;
    if (m) {
      const w = m.width / 2, l = m.length / 2;
      this.rampPoints = new Float32Array([-w, 0, -l, w, 0, -l, -w, 0, l, w, 0, l, -w, m.height, l, w, m.height, l]);
      this.rampPose = { x: m.x, y: y0 - 0.02, z: m.z, yaw: m.yaw };
      world.createCollider(RAPIER.ColliderDesc.convexHull(this.rampPoints)
        .setTranslation(m.x, y0 - 0.02, m.z)
        .setRotation({ x: 0, y: Math.sin(m.yaw / 2), z: 0, w: Math.cos(m.yaw / 2) }).setFriction(0.6));
    }

    this.coneY = y0;
    this.cones = track.cones.map(() => {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
      world.createCollider(RAPIER.ColliderDesc.cylinder(0.05, 0.24).setTranslation(0, 0.05, 0).setDensity(60), body);
      world.createCollider(RAPIER.ColliderDesc.cone(0.32, 0.17).setTranslation(0, 0.42, 0).setDensity(20), body);
      return body;
    });

    this.vehicle = new Vehicle(RAPIER, world, setup, (collider, x, z) => {
      const n = track.nearest(x, z, this.index);
      if (n.dist <= n.half + 0.05 && Math.abs(n.y - this.vehicle.pos.y) < 3) return n.surface;
      return track.surfaceAt?.(x, this.vehicle.pos.y, z) ?? 'ground';
    });
    this.falls = 0; this.clock = 0; this.lastFall = -99;
    this.restart();
  }

  /** Araç, sürüş versiyonu, yük ya da panel değeri değişince. */
  applySetup(setup) {
    this.setup = setup;
    this.world.gravity = { x: 0, y: -setup.gravity, z: 0 };
    this.vehicle.applySetup(setup);
  }

  /** Baştan başla. */
  restart() {
    this.index = this.safeIndex = this.track.startIndex;
    this.sidePose = null;
    this.time = 0; this.state = 'ready'; this.falls = 0;
    this.track.cones.forEach((c, i) => {
      const b = this.cones[i];
      b.setTranslation({ x: c.x, y: this.coneY + 0.02, z: c.z }, true);
      b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    });
    this.respawn();
  }

  /** Son güvenli noktaya dön. toRoute: başka bir yoldaysan da rotaya dön (R tuşu). */
  respawn(toRoute = false) {
    const side = !toRoute && this.sidePose;
    this.index = this.safeIndex;
    this.falling = 0; this.stuck = 0;
    const pose = side || this.track.pose(this.index);
    this.vehicle.reset(pose);
    this.near = this.track.nearest(pose.x, pose.z, side ? -1 : this.index); // ilk adımdan önce de okunabilsin
    this.sidePose = this.nextSide = side || null;
    this.trail = [];
    this.lastRoad = { x: pose.x, y: pose.y + RIDE, z: pose.z };
    this.offRoute = !!side;
    this.lookup = 0;
    this.respawned = true; // kamera buna bakıp yerine atlar
  }

  /** Aracı verilen yere en yakın yola koyar (haritadan ışınlanma). */
  moveTo(x, z) {
    const pose = this.track.roadNear?.(x, z);
    if (!pose) return false;
    const n = this.track.nearest(pose.x, pose.z);
    if (n.dist < 1 && Math.abs(n.y - pose.y) < 2) { this.index = this.safeIndex = Math.max(this.track.startIndex, n.index); this.sidePose = null; }
    else this.sidePose = pose;
    this.respawn();
    return true;
  }

  step(input) {
    this.clock += DT;
    const v = this.vehicle, idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
    const locked = this.falling > 0;
    v.step(DT, locked ? idle : this.state === 'finished' ? { ...idle, brake: v.speed > 1 ? 0.7 : 0 } : input);
    this.world.step();
    v.readPose();

    let near = this.track.nearest(v.pos.x, v.pos.z, this.index);
    const onRoute = (n) => n.dist < n.half + 2 && Math.abs(n.y - v.pos.y) < 4;
    // Rotadan çıkıp başka bir yerinden geri girildiyse yeni yeri bul
    if (!onRoute(near) && (this.lookup += DT) > 0.25) {
      this.lookup = 0;
      const all = this.track.nearest(v.pos.x, v.pos.z);
      if (onRoute(all)) near = all;
    }
    this.near = near;
    if (this.state === 'running') this.time += DT;
    if (locked) {
      this.falling += DT;
      if (this.falling > FALL_VIEW) {
        // Aynı yerde üst üste düşüyorsa dönüş noktası kötüdür: rotaya, biraz daha geriye al
        if (this.clock - this.lastFall < 14) { this.sidePose = null; this.safeIndex = Math.max(this.track.startIndex, this.safeIndex - 10); }
        this.lastFall = this.clock; this.respawn();
      }
      return;
    }

    // Tekerleklerden biri herhangi bir yola basıyorsa düşme yoktur; ölçü son basılan yoldur.
    const onRoad = v.wheels.some((w) => w.grounded && w.surface !== 'ground');
    const p = v.pos, last = this.lastRoad;
    if (onRoad) { last.x = p.x; last.y = p.y; last.z = p.z; }
    const drop = last.y - p.y;
    this.trail.push(p.y);
    const recent = (this.trail.length > 180 ? this.trail.shift() : this.trail[0]) - p.y; // son 1,5 saniyedeki iniş
    if (!onRoad && drop > FALL_DEPTH && (drop > FALL_SLOPE * Math.hypot(p.x - last.x, p.z - last.z) || recent > FALL_DEPTH)) {
      this.falling = DT; this.falls++; return;
    }

    // Ters dönüp ya da yoldan inip kaldıysa yola geri koy
    // Yol kıyısında kendi isteğiyle duran (inip yürüyecek) sürücü geri alınmaz; gaza ya da frene basıp gidemeyen alınır.
    const trying = input.throttle > 0.1 || input.brake > 0.1;
    const helpless = v.up.y < 0.35 || (trying && !onRoad && !onRoute(near) && Math.abs(v.speed) < 1);
    this.stuck = helpless ? this.stuck + DT : 0;
    if (this.stuck > 2.2) return this.respawn();

    if (onRoute(near)) {
      this.index = near.index; this.offRoute = false;
      const facing = v.forward.x * this.track.road[near.index].dx + v.forward.z * this.track.road[near.index].dz;
      if (v.grounded === 4 && near.dist < near.half - 0.5 && facing > 0.5) {
        this.safeIndex = Math.max(this.track.startIndex, near.index - 5); this.sidePose = this.nextSide = null;
      }
    } else {
      this.offRoute = true;
      // Başka bir yolda: düşerse buraya yakın bir yere dönsün
      const whole = v.grounded === 4 && v.up.y > 0.9 && v.wheels.every((w) => w.surface !== 'ground');
      const o = this.nextSide;
      if (whole && (!o || Math.hypot(o.x - p.x, o.z - p.z) > 12)) {
        this.nextSide = { x: p.x, y: p.y - RIDE, z: p.z, yaw: Math.atan2(v.forward.x, v.forward.z) };
        this.sidePose = o ?? this.nextSide;
      }
    }
    if (this.state === 'ready' && near.s > this.track.timerStart) this.state = 'running';
    if (this.state === 'running' && near.s > this.track.finish && near.dist < near.half + 2) this.state = 'finished';
  }
}
