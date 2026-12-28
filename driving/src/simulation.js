// Fizik dünyası: zemin, bariyerler, dubalar, araç ve oyun kuralları.
// Ekran gerektirmez; testler de aynı kodu Node üzerinde çalıştırır.
import { Euler, Quaternion } from 'three';
import { Vehicle } from './vehicle.js';

export const DT = 1 / 120;
const FALL_DEPTH = 7; // yolun bu kadar altına inersen düştün sayılır
const FALL_VIEW = 2.6; // düşüşü izleme süresi

export class Simulation {
  constructor(RAPIER, track, config) {
    this.track = track; this.config = config;
    const world = this.world = new RAPIER.World({ x: 0, y: -config.gravity, z: 0 });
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

    this.vehicle = new Vehicle(RAPIER, world, config, (collider, x, z) => {
      const n = track.nearest(x, z, this.index);
      return n.dist <= n.half + 0.05 ? n.surface : 'ground';
    });
    this.falls = 0;
    this.restart();
  }

  /** Panelden değer değişince. */
  applyConfig() {
    this.world.gravity = { x: 0, y: -this.config.gravity, z: 0 };
    this.vehicle.applyConfig();
  }

  /** Baştan başla. */
  restart() {
    this.index = this.safeIndex = this.track.startIndex;
    this.time = 0; this.state = 'ready'; this.falls = 0;
    this.track.cones.forEach((c, i) => {
      const b = this.cones[i];
      b.setTranslation({ x: c.x, y: this.coneY + 0.02, z: c.z }, true);
      b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    });
    this.respawn();
  }

  /** Son güvenli noktaya dön. */
  respawn() {
    this.index = this.safeIndex;
    this.falling = 0; this.stuck = 0;
    this.vehicle.reset(this.track.pose(this.index));
    this.respawned = true; // kamera buna bakıp yerine atlar
  }

  step(input) {
    const v = this.vehicle, idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
    const locked = this.falling > 0;
    v.step(DT, locked ? idle : this.state === 'finished' ? { ...idle, brake: v.speed > 1 ? 0.7 : 0 } : input);
    this.world.step();
    v.readPose();

    const near = this.track.nearest(v.pos.x, v.pos.z, this.index);
    this.near = near;
    const depth = near.y - v.pos.y;
    if (locked) {
      this.falling += DT;
      if (this.state === 'running') this.time += DT;
      if (this.falling > FALL_VIEW) this.respawn();
      return;
    }
    if (this.state === 'running') this.time += DT;
    if (depth > FALL_DEPTH) { this.falling = DT; this.falls++; return; }

    // Ters dönüp ya da yoldan inip kaldıysa yola geri koy
    const helpless = v.up.y < 0.35 || (near.dist > near.half + 3 && Math.abs(v.speed) < 1);
    this.stuck = helpless ? this.stuck + DT : 0;
    if (this.stuck > 2.2) return this.respawn();

    if (near.dist < near.half + 2) {
      this.index = near.index;
      const facing = v.forward.x * this.track.road[near.index].dx + v.forward.z * this.track.road[near.index].dz;
      if (v.grounded === 4 && near.dist < near.half - 0.5 && facing > 0.5) this.safeIndex = Math.max(this.track.startIndex, near.index - 5);
    }
    if (this.state === 'ready' && near.s > this.track.timerStart) this.state = 'running';
    if (this.state === 'running' && near.s > this.track.finish && near.dist < near.half + 2) this.state = 'finished';
  }
}
