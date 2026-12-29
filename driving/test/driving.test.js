import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { CARS } from '../src/cars.js';
import { makeSetup, seat } from '../src/config.js';
import { STYLES } from '../src/styles.js';
import { drive, PACE } from '../tools/drives.mjs';
import { descent, pad, turn90 } from '../tools/bench.mjs';
import { soundScore } from '../tools/sound-check.mjs';
import { createTrack } from '../src/track.js';
import { DT, Simulation } from '../src/simulation.js';
import { autopilot } from '../src/autopilot.js';

await RAPIER.init();
const track = createTrack();
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
const make = (o) => new Simulation(RAPIER, track, makeSetup(o));
const run = (sim, seconds, input, each) => {
  for (let t = 0; t < seconds; t += DT) { sim.step(typeof input === 'function' ? input(t) : { ...idle, ...input }); each?.(t); }
};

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

for (const car of Object.keys(CARS)) for (const style of Object.keys(STYLES)) {
  test(`${car} ${style}: duruyor, dönüyor, devrilmiyor`, () => {
    let { v, go, world } = pad(makeSetup({ car, style }));
    assert.equal(v.grounded, 4); assert.ok(v.up.y > 0.999, 'düz duruyor');
    const y = v.pos.y; go(1, {}); assert.ok(Math.abs(v.pos.y - y) < 0.004, 'zıplamıyor');
    go(20, { throttle: 1 }, () => v.speed < 60 / 3.6); assert.ok(v.speed > 16);
    let up = 1; go(3, { throttle: 0.5, steer: 1 }, () => { up = Math.min(up, v.up.y); });
    assert.ok(up > 0.93, `devrilmez ${up}`); assert.ok(v.body.angvel().y > 0.05, 'sola döner');
    go(12, { brake: 1 }, () => v.speed > 0.3); assert.ok(v.speed < 1, 'durur');
    world.free();
  });
}

test('virajda gaz basılı kalınca araç fazla açılmaz', () => {
  for (const car of Object.keys(CARS)) {
    const setup = makeSetup({ car, style: 'gercekci' }), on = turn90(setup, 60, 1), off = turn90({ ...setup, cornerCut: 0 }, 60, 1);
    console.log(car, '90° yol, tam gaz', on.toFixed(0), 'yardımsız', off.toFixed(0));
    assert.ok(on < off * 0.85, `${car} ${on} ${off}`); assert.ok(on < 60);
  }
});

test('yokuş aşağı ayak çekiliyken motor freni hızı tutar', () => {
  for (const car of Object.keys(CARS)) {
    const v = descent(makeSetup({ car, style: 'gercekci' }));
    assert.ok(v < 64 && v > 50, `${car} ${v.toFixed(0)} km/s`);
  }
});

test('yük aracı ağırlaştırır ve arkasını çökertir', () => {
  for (const car of Object.keys(CARS)) {
    const e = pad(makeSetup({ car })), f = pad(makeSetup({ car, load: [seat(car, 'rearLeft'), seat(car, 'rearRight'), seat(car, 'trunk', 80)] }));
    assert.ok(f.v.mass > e.v.mass + 200); assert.ok(f.v.wheels[2].length < e.v.wheels[2].length - 0.01); assert.ok(f.v.cg.z < e.v.cg.z);
  }
});

test('CR-V çakıl yokuşta ötekilerden iyi tırmanır', () => {
  const [golf, p2008, crv] = Object.keys(CARS).map((car) => { const p = pad(makeSetup({ car, style: 'gercekci' }), 'gravel', 0.28), z = p.v.pos.z; p.go(4, { throttle: 1 }); return p.v.pos.z - z; });
  assert.ok(crv > Math.max(golf, p2008) + 3, `${golf} ${p2008} ${crv}`);
});

test('motor sesi: doğru mertebe, kırpılma yok', () => {
  // Motorun gürültüsü rastgeledir; ölçüm her çalıştırmada aynı çıksın diye sabit tohum kullanılır
  const random = Math.random; let seed = 12345; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  try { for (const [name, score, value] of soundScore()) assert.ok(score > 0.5, `${name}: ${value}`); } finally { Math.random = random; }
});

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

test('uçuruma sürünce düşer ve yola geri gelir', () => {
  const sim = make();
  sim.index = sim.safeIndex = 110; sim.respawn();
  run(sim, 0.5, {});
  let respawned = false; sim.respawned = false;
  run(sim, 14, { throttle: 1, steer: 0.6 }, () => { if (sim.falls && sim.respawned) respawned = true; });
  assert.ok(sim.falls >= 1); assert.ok(respawned);
  run(sim, 15, {});
  assert.ok(sim.near.dist < sim.near.half + 3);
});

test('aynı yerde üst üste düşen araç rotaya ve daha geriye döner', () => {
  const sim = make(); sim.index = sim.safeIndex = 200; sim.respawn();
  const fall = () => { sim.falling = DT; sim.falls++; run(sim, 3, {}); };
  sim.sidePose = { ...track.pose(200) }; fall();
  fall(); assert.equal(sim.sidePose, null); assert.ok(sim.near.index <= 191, String(sim.near.index));
  sim.world.free();
});

test('klavyeyle süren sanal oyuncu her araç ve versiyonla yaylaya düşmeden varıyor', () => {
  for (const car of Object.keys(CARS)) for (const style of Object.keys(STYLES)) {
    const r = drive(track, car, style, { keys: true, pace: PACE[style] * 0.75, limit: 300 });
    assert.equal(r.state, 'finished', `${car} ${style} ${r.s.toFixed(0)}. metre`); assert.ok(r.falls === 0, `${car} ${style} düştü: ${r.at}`);
  }
});
