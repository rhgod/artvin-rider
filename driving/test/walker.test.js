// Arabadan inip yürümek: test pistinde ve gerçek haritada, ekransız.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { makeSetup } from '../src/config.js';
import { DT, Simulation } from '../src/simulation.js';
import { createTrack } from '../src/track.js';
import { adaptTrack } from '../src/adapt.js';
import { RUN, WALK, Walker } from '../src/foot/walker.js';

await RAPIER.init();
const brake = { throttle: 0, brake: 0, steer: 0, handbrake: 1 };
const settle = (sim) => { for (let i = 0; i < 120; i++) sim.step(brake); };
const go = (w, seconds, wish = {}) => { for (let i = 0; i < seconds / DT; i++) w.step(DT, wish); };

const flat = () => {
  const track = createTrack(), sim = new Simulation(RAPIER, track, makeSetup()); settle(sim);
  return { track, sim, w: new Walker(RAPIER, sim, { ground: (x, z) => track.terrainHeight(x, z) }) };
};

test('iner, araba yerinde kalır, geri biner ve araba yine sürülür', () => {
  const { sim, w } = flat(), at = sim.vehicle.pos.clone();
  assert.ok(w.leave()); assert.ok(w.toCar > 0.2 && w.toCar < 0.9);
  const side = w.pos.clone().sub(sim.vehicle.pos).dot(sim.vehicle.left); assert.ok(side > 1, 'sürücü kapısı soldadır');
  go(w, 5); sim.vehicle.readPose();
  assert.ok(sim.vehicle.pos.distanceTo(at) < 0.01);
  w.enter(); assert.equal(w.on, false);
  for (let i = 0; i < 360; i++) sim.step({ ...brake, handbrake: 0, throttle: 1 });
  assert.ok(sim.vehicle.speed > 5);
});

test('yürür, koşar, zıplar; arabanın içinden geçmez', () => {
  const { sim, w } = flat(); w.leave();
  const f = sim.vehicle.forward, l = sim.vehicle.left;
  const speed = (wish) => { go(w, 0.8, wish); const a = w.pos.clone(); go(w, 1, wish); return Math.hypot(w.pos.x - a.x, w.pos.z - a.z); };
  assert.ok(Math.abs(speed({ x: l.x, z: l.z }) - WALK) < 0.3);
  assert.ok(Math.abs(speed({ x: -f.x, z: -f.z, run: true }) - RUN) < 0.6);
  w.back(); go(w, 0.2); const y = w.pos.y; w.step(DT, { jump: true }); let top = y;
  for (let i = 0; i < 120; i++) { w.step(DT, {}); top = Math.max(top, w.pos.y); }
  assert.ok(top - y > 0.6 && top - y < 1.3, `zıplama ${top - y}`); assert.ok(w.grounded);
  w.back(); go(w, 3, { x: -l.x, z: -l.z });
  assert.ok(w.pos.clone().sub(sim.vehicle.pos).dot(l) > 0.9, 'arabaya dayanıp durur');
});

const file = (p) => new URL(`../../map/${p}`, import.meta.url);
test('gerçek harita', { skip: !existsSync(file('public/data/map.json')) && 'harita yok' }, async (t) => {
  const { createMapData } = await import(file('src/data.js').href), { createTrack: real } = await import(file('src/track.js').href);
  const bin = readFileSync(file('public/data/terrain.bin')), meta = JSON.parse(readFileSync(file('public/data/map.json')));
  const data = createMapData(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
  const track = adaptTrack(real(data), meta, data.groundAt), sim = new Simulation(RAPIER, track, makeSetup());
  const w = new Walker(RAPIER, sim, { ground: (x, z) => data.hit(x, z)?.y ?? null }); settle(sim);
  let up = 0; const step = w.step.bind(w); w.step = (dt, wish) => { step(dt, wish); up = Math.max(up, w.vel.y); }; // hiçbir yer yukarı fırlatmasın
  const roads = meta.roads.filter((r) => r.kind === 'road' && r.pts.length > 12);

  await t.test('her tür yolda inilir; ayakta duran kaymaz, yolda yürüyen düşmez', () => {
    let tried = 0, out = 0, crept = 0, slow = 0; const bad = [];
    for (let i = 0; i < roads.length; i += 5) {
      const r = roads[i], k = r.pts.length >> 1, p = r.pts[k]; sim.moveTo(p[0], p[2]); settle(sim); tried++;
      if (!w.leave()) { bad.push(`${p[0]},${p[2]}`); continue; }
      out++; const a = w.pos.clone(); go(w, 2); crept = Math.max(crept, Math.hypot(w.pos.x - a.x, w.pos.z - a.z));
      const falls = w.falls; let walked = 0;
      for (const q of r.pts.slice(k, k + 6)) for (let n = 0; n < 1200; n++) { const x = q[0] - w.pos.x, z = q[2] - w.pos.z, d = Math.hypot(x, z); if (d < 1.5) { walked++; break; } w.step(DT, { x: x / d, z: z / d, run: true }); }
      if (walked < 5) slow++;
      assert.equal(w.falls, falls); assert.ok(Math.abs(w.pos.y - data.heightAt(w.pos.x, w.pos.z, w.pos.y + 0.5)) < 0.6);
      w.enter();
    }
    console.log('stops', tried, 'got out', out, 'crept', crept.toFixed(3), 'blocked walks', slow, bad.slice(0, 6).join(' | '));
    assert.ok(out >= tried * 0.95); assert.ok(crept < 0.05); assert.ok(slow <= tried * 0.08);
  });

  await t.test('evin içine giremez', () => {
    let tried = 0, through = 0; const c = meta.landmarks.center;
    for (const b of meta.buildings) {
      if (b.k === 9 || b.p.length !== 4 || tried >= 40) continue;
      const x = b.p.reduce((s, p) => s + p[0], 0) / 4, z = b.p.reduce((s, p) => s + p[1], 0) / 4; if (Math.hypot(x - c[0], z - c[2]) > 900) continue;
      sim.moveTo(x, z); settle(sim); if (!w.leave()) continue; tried++;
      for (let n = 0; n < 120 * 8; n++) { const dx = x - w.pos.x, dz = z - w.pos.z, d = Math.hypot(dx, dz); if (d < 0.6 && w.pos.y < b.hi - 1) { through++; break; } if (d < 0.6) break; w.step(DT, { x: dx / d, z: dz / d, run: true }); }
      w.enter();
    }
    console.log('houses', tried, 'entered', through); assert.ok(tried > 15); assert.equal(through, 0);
  });

  await t.test('uçurumdan düşünce sağlam yere döner', () => {
    let steep = 0, lost = 0, falls = 0;
    for (let i = 60; i < track.road.length - 60 && steep < 15; i += 9) for (const side of [1, -1]) {
      const p = track.road[i], at = (d) => data.hit(p.x + p.lx * side * d, p.z + p.lz * side * d)?.y ?? 0;
      if (!(p.y - at(14) > 8)) continue;
      steep++; sim.moveTo(p.x, p.z); settle(sim); if (!w.leave()) continue;
      const before = w.falls; go(w, 8, { x: p.lx * side, z: p.lz * side, run: true }); falls += w.falls - before;
      const g = data.hit(w.pos.x, w.pos.z)?.y ?? 1e9; if (w.pos.y < g - 1) lost++;
      w.enter();
    }
    console.log('cliffs', steep, 'falls', falls, 'under ground', lost); assert.ok(steep > 5); assert.equal(lost, 0);
  });

  await t.test('basamak ya da dik yamaç yukarı fırlatmaz', () => {
    const c = meta.landmarks.castle; sim.moveTo(c[0], c[2]); settle(sim); assert.ok(w.leave());
    for (let a = 0; a < 6.28; a += 0.4) { const x = c[0] + Math.cos(a) * 70, z = c[2] + Math.sin(a) * 70; w.put({ x, y: data.hit(x, z).y + 0.1, z, yaw: 0 }); go(w, 6, { x: -Math.cos(a), z: -Math.sin(a), run: true }); }
    w.enter(); assert.ok(up < 0.5, `yukarı ${up}`);
  });
});

test('yol dışında kendi isteğiyle duran araba geri alınmaz; gaza basıp gidemeyen alınır', () => {
  const run = (input) => {
    const { sim } = flat();
    for (let k = sim.index; k < sim.track.road.length - 20; k += 15) for (const side of [1, -1]) for (const d of [8, 12, 16]) {
      const r = sim.track.road[k], x = r.x + r.lx * side * (r.half + d), z = r.z + r.lz * side * (r.half + d), y = sim.track.terrainHeight(x, z); if (Math.abs(y - r.y) > 2) continue;
      sim.vehicle.reset({ x, y, z, yaw: 0 }); sim.index = k; sim.lastRoad = { x: r.x, y: r.y, z: r.z }; sim.stuck = 0; for (let i = 0; i < 60; i++) sim.step(brake);
      if (sim.vehicle.wheels.some((w) => w.surface !== 'ground') || sim.vehicle.up.y < 0.8 || sim.falling || Math.abs(sim.vehicle.speed) > 0.3) continue;
      sim.respawned = false; for (let i = 0; i < 4 / DT; i++) sim.step(input); return sim.respawned;
    }
    return 'yer yok';
  };
  assert.equal(run(brake), false); assert.equal(run({ ...brake, handbrake: 0, brake: 1, throttle: 1 }), true);
});
