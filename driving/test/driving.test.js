import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { FUN, REALISTIC } from '../src/config.js';
import { createTrack } from '../src/track.js';
import { DT, Simulation } from '../src/simulation.js';
import { autopilot } from '../src/autopilot.js';

await RAPIER.init();
const track = createTrack();
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
const make = (c = FUN) => new Simulation(RAPIER, track, { ...c });
const run = (sim, seconds, input, each) => {
  for (let t = 0; t < seconds; t += DT) { sim.step(typeof input === 'function' ? input(t) : { ...idle, ...input }); each?.(t); }
};

const settle = (v, go) => { const y = v.pos.y; go(1, {}); return y; };

/** Araç denemeleri için sonsuz düz asfalt. */
async function flat(c = FUN) {
  const { Vehicle } = await import('../src/vehicle.js');
  const world = new RAPIER.World({ x: 0, y: -c.gravity, z: 0 });
  world.timestep = DT;
  world.createCollider(RAPIER.ColliderDesc.cuboid(3000, 1, 3000).setTranslation(0, -1, 0));
  const v = new Vehicle(RAPIER, world, { ...c }, () => 'asphalt');
  v.reset({ x: 0, y: 0, z: 0, yaw: 0 });
  const go = (s, input, each) => {
    for (let t = 0; t < s; t += DT) { v.step(DT, { ...idle, ...input }); world.step(); v.readPose(); if (each?.(t) === false) return t; }
    return s;
  };
  go(1.5, {});
  return { v, go };
}

test('yol eğimi sürülebilir', () => {
  let max = 0;
  for (let i = 1; i < track.road.length; i++) max = Math.max(max, Math.abs(track.road[i].y - track.road[i - 1].y) / track.step);
  console.log('length', track.length.toFixed(0), 'climb', (track.road.at(-1).y - track.road[0].y).toFixed(0), 'max grade', max.toFixed(3));
  assert.ok(max < 0.22);
});

test('arazi yolun üstüne taşmıyor', () => {
  const t = track.buildTerrain();
  let worst = -9;
  for (let k = 0; k < t.indices.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map((o) => t.indices[k + o] * 3);
    for (const [u, w] of [[1 / 3, 1 / 3], [0.5, 0.5], [0, 0.5], [0.5, 0], [0.1, 0.8], [0.8, 0.1]]) {
      const at = (o) => t.vertices[a + o] * (1 - u - w) + t.vertices[b + o] * u + t.vertices[c + o] * w;
      const n = track.nearest(at(0), at(2));
      if (n.dist < n.half) worst = Math.max(worst, at(1) - n.y);
    }
  }
  console.log('terrain above road', worst.toFixed(3));
  assert.ok(worst < 0.0);
});

for (const [name, c] of [['fun', FUN], ['real', REALISTIC]]) {
  test(`${name}: düz zeminde davranış`, async () => {
    let { v, go } = await flat(c);
    assert.equal(v.grounded, 4);
    assert.ok(v.up.y > 0.999 && Math.abs(settle(v, go) - v.pos.y) < 0.002, 'durağan');
    const rest = v.wheels.map((w) => w.length.toFixed(3));
    const t60 = go(20, { throttle: 1 }, () => v.speed < 60 / 3.6), t100 = t60 + go(30, { throttle: 1 }, () => v.speed < 100 / 3.6);
    const z = v.pos.z; go(20, { brake: 1 }, () => v.speed > 0.8);
    const stop = v.pos.z - z;
    ({ v, go } = await flat(c));
    go(20, { throttle: 1 }, () => v.speed < 70 / 3.6);
    let slipMax = 0, roll = 1, yaw0 = 0;
    go(3, { throttle: 0.5, steer: 1 }, () => {
      slipMax = Math.max(slipMax, Math.abs(Math.atan2(v.body.linvel().x * v.left.x + v.body.linvel().z * v.left.z, v.speed)) * 57.3);
      roll = Math.min(roll, v.up.y); yaw0 = v.body.angvel().y;
    });
    const latG = Math.abs(yaw0 * v.speed) / 9.81;
    ({ v, go } = await flat(c));
    go(20, { throttle: 1 }, () => v.speed < 55 / 3.6);
    let turned = 0;
    go(1.3, { steer: 1, handbrake: 1 }, () => { turned += v.body.angvel().y * DT * 57.3; });
    console.log(name, { rest, t60, t100, stop, slipMax, latG, roll, hbTurn: turned });
    assert.ok(turned > 50, 'el freni arkayı savurur');
    assert.ok(slipMax < 40, 'normal virajda spin atmaz');
    assert.ok(roll > 0.9, 'devrilmez');
  });
}

test('ilk adımdan önce gösterge verileri hazır', () => {
  const sim = make();
  assert.ok(Number.isFinite(sim.near.s)); assert.equal(sim.offRoute, false);
});

test('geri vites ve yokuşta durma', async () => {
  const sim = make();
  run(sim, 3, { brake: 1 });
  assert.ok(sim.vehicle.speed < -3);
  sim.index = sim.safeIndex = 120; sim.respawn();
  run(sim, 1.5, {});
  const p = sim.vehicle.pos.clone();
  run(sim, 4, {});
  console.log('hill creep m', p.distanceTo(sim.vehicle.pos).toFixed(3));
  assert.ok(p.distanceTo(sim.vehicle.pos) < 0.15);
});

for (const [name, c, a] of [['fun', FUN, 9], ['real', REALISTIC, 5]]) {
  test(`${name}: otomatik sürücü yaylaya düşmeden varıyor`, () => {
    const sim = make(c);
    let top = 0;
    for (let t = 0; t < 300 && sim.state !== 'finished'; t += DT) { sim.step(autopilot(sim, a)); top = Math.max(top, sim.vehicle.speed); }
    console.log(name, 'finish', sim.state, sim.time.toFixed(1), 's falls', sim.falls, 'at', sim.near.s.toFixed(0), 'top', (top * 3.6).toFixed(0));
    assert.equal(sim.state, 'finished');
    assert.equal(sim.falls, 0);
  });
}

test('uçuruma sürünce düşer ve yola geri gelir', () => {
  const sim = make();
  sim.index = sim.safeIndex = 110; sim.respawn();
  run(sim, 0.5, {});
  let respawned = false; sim.respawned = false;
  run(sim, 14, { throttle: 1, steer: 0.6 }, () => { if (sim.falls && sim.respawned) respawned = true; });
  assert.ok(sim.falls >= 1); assert.ok(respawned);
  run(sim, 3, {});
  assert.ok(sim.near.dist < sim.near.half + 3);
});

// Klavye gibi: tuşlar ya basılı ya değil, tepki 0.17 sn gecikmeli.
test('klavye benzeri sürüşle yol bitirilebiliyor', () => {
  for (const [name, c, a] of [['fun', FUN, 6], ['real', REALISTIC, 3.5]]) {
    const sim = make(c), queue = [];
    let slide = 0;
    for (let t = 0; t < 300 && sim.state !== 'finished'; t += DT) {
      const p = autopilot(sim, a);
      queue.push({ throttle: p.throttle > 0.4 ? 1 : 0, brake: p.brake > 0.4 ? 1 : 0, steer: Math.abs(p.steer) > 0.3 ? Math.sign(p.steer) : 0, handbrake: 0 });
      sim.step(queue.length > 20 ? queue.shift() : idle);
      slide = Math.max(slide, sim.vehicle.skid);
    }
    console.log('keyboard', name, sim.state, sim.time.toFixed(1), 'falls', sim.falls, 'at', sim.near.s.toFixed(0), 'skid', slide.toFixed(2));
    assert.equal(sim.state, 'finished');
    if (name === 'fun') assert.equal(sim.falls, 0); // gerçekçi ayar bilerek daha zor
  }
});
