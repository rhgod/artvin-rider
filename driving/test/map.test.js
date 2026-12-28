// Gerçek harita üzerinde: rota dışındaki yollar da yoldur, uçurum yine uçurumdur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { FUN } from '../src/config.js';
import { DT, Simulation } from '../src/simulation.js';
import { autopilot } from '../src/autopilot.js';
import { adaptTrack } from '../src/adapt.js';

const file = (p) => new URL(`../../map/${p}`, import.meta.url);
const skip = !existsSync(file('public/data/map.json')) && 'harita yok';
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };

test('gerçek harita', { skip }, async (t) => {
  await RAPIER.init();
  const { createMapData } = await import(file('src/data.js').href);
  const { createTrack } = await import(file('src/track.js').href);
  const bin = readFileSync(file('public/data/terrain.bin'));
  const data = createMapData(JSON.parse(readFileSync(file('public/data/map.json'))), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
  const { meta } = data;
  const track = adaptTrack(createTrack(data), meta.buildings, data.groundAt);
  const make = () => new Simulation(RAPIER, track, { ...FUN });
  const put = (sim, pose, speed = 0) => {
    sim.vehicle.reset(pose); sim.falling = 0; sim.trail = []; sim.sidePose = sim.nextSide = null;
    sim.lastRoad = { x: pose.x, y: pose.y + 0.7, z: pose.z };
    sim.vehicle.body.setLinvel({ x: Math.sin(pose.yaw) * speed, y: 0, z: Math.cos(pose.yaw) * speed }, true);
  };

  await t.test('rota baştan sona düşmeden sürülüyor', () => {
    const sim = make();
    for (let k = 0; k < 120 * 900 && sim.state !== 'finished'; k++) sim.step(autopilot(sim, 8));
    assert.equal(sim.state, 'finished'); assert.equal(sim.falls, 0);
  });

  await t.test('rota dışındaki uzun yollarda sahte düşme yok', () => {
    const roads = meta.roads.filter((r) => r.kind === 'road' && r.pts.length > 40).sort((a, b) => b.pts.length - a.pts.length).slice(0, 12);
    const sim = make();
    let km = 0, below = 0;
    for (const r of roads) {
      const line = createTrack({ ...data, meta: { ...meta, routes: [{ id: 'x', points: r.pts.map((p) => [p[0], p[1], p[2], r.half, 'asphalt']) }] } });
      sim.restart(); sim.state = 'running'; put(sim, line.pose(3));
      const driver = { vehicle: sim.vehicle, track: line, index: 3 };
      const falls = sim.falls;
      for (let k = 0; k < 120 * 60 && driver.index < line.road.length - 12; k++) {
        sim.step(autopilot(driver, 5)); sim.respawned = false;
        const n = line.nearest(sim.vehicle.pos.x, sim.vehicle.pos.z, driver.index);
        if (n.dist > n.half + 6) break; // sürücü yoldan çıktı; bu yolun denemesi bitti
        driver.index = n.index;
        if (sim.near.y - sim.vehicle.pos.y > 7) below++;
        assert.equal(sim.falls, falls, `${r.name ?? r.cls} ${driver.index * 2}. metrede sahte düşme`);
      }
      km += driver.index * 2 / 1000;
    }
    console.log('side roads km', km.toFixed(1), 'steps where the old rule said fall', below);
    assert.ok(km > 4);
    assert.ok(below > 0, 'eski hatanın koşulu gerçekten denendi');
  });

  await t.test('dik yamaçtan uçunca düşme sayılıyor', () => {
    const sim = make();
    let steep = 0, counted = 0;
    for (let i = 60; i < track.road.length - 60; i += 5) for (const side of [1, -1]) {
      const p = track.road[i], at = (d) => data.heightAt(p.x + p.lx * side * d, p.z + p.lz * side * d);
      if (!(p.y - at(14) > 7 && p.y - at(26) > 13) || steep >= 25) continue;
      steep++; sim.restart(); sim.state = 'running'; sim.index = sim.safeIndex = i;
      const yaw = Math.atan2(p.lx * side, p.lz * side);
      put(sim, { x: p.x + p.lx * side * (p.half + 3), y: at(p.half + 3) + 1, z: p.z + p.lz * side * (p.half + 3), yaw }, 12);
      sim.lastRoad = { x: p.x, y: p.y + 0.7, z: p.z };
      for (let k = 0; k < 120 * 6 && !sim.falls; k++) sim.step(idle);
      counted += sim.falls;
    }
    console.log('steep drops', steep, 'counted', counted);
    assert.ok(steep > 5); assert.ok(counted >= steep * 0.9);
  });
});
