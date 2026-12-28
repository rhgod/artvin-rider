// Bütün araç ve versiyonları yolda sürer: node tools/drives.mjs [araç] [versiyon] [test|savsat]
import { existsSync, readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { adaptTrack } from '../src/adapt.js';
import { autopilot } from '../src/autopilot.js';
import { CARS } from '../src/cars.js';
import { makeSetup } from '../src/config.js';
import { DT, Simulation } from '../src/simulation.js';
import { STYLES } from '../src/styles.js';
import { createTrack } from '../src/track.js';

const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
export const PACE = { dengeli: 5.5, gercekci: 4.5, kolay: 8, yanlama: 5, ralli: 5, agir: 4 }; // sürücünün virajdaki temposu (m/s²)

export async function loadRoad(name) {
  if (name !== 'savsat') return createTrack();
  const file = (p) => new URL(`../../map/${p}`, import.meta.url);
  if (!existsSync(file('public/data/map.json'))) return null;
  const { createMapData } = await import(file('src/data.js').href), m = await import(file('src/track.js').href), bin = readFileSync(file('public/data/terrain.bin'));
  const data = createMapData(JSON.parse(readFileSync(file('public/data/map.json'))), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
  return adaptTrack(m.createTrack(data), data.meta, data.groundAt);
}

/** keys: gerçek bir oyuncu gibi; tuş ya basılı ya değil, 0,13 sn gecikmeli, direksiyonu dokunarak ayarlar. Sıkışırsa R'ye basar. */
export function drive(track, car, style, { keys = false, pace = PACE[style], load = [], limit = 1500 } = {}) {
  const sim = new Simulation(RAPIER, track, makeSetup({ car, style, load })), queue = [];
  let back = 0, backs = 0, stuck = 0, stops = 0, spin = 0, slide = 0, n = 0, at = [], f = 0, t = 0;
  for (; t < limit && sim.state !== 'finished'; t += DT) {
    let p = autopilot(sim, pace);
    if (keys) { queue.push({ throttle: p.throttle > 0.4 ? 1 : 0, brake: p.brake > 0.4 ? 1 : 0, steer: Math.abs(p.steer - sim.vehicle.steer) > 0.2 && p.steer * (p.steer - sim.vehicle.steer) > 0 ? Math.sign(p.steer) : 0, handbrake: 0 }); p = queue.length > 16 ? queue.shift() : idle; }
    if (back > 0) { back -= DT; p = { ...idle, brake: 1, steer: -Math.sign(autopilot(sim, pace).steer) }; } // duvara dayandıysa geri manevra
    sim.step(p); slide += sim.vehicle.skid; n++;
    stuck = t > 3 && Math.abs(sim.vehicle.speed) < 0.8 && !sim.falling ? stuck + DT : 0;
    if (stuck > 0.8 && back <= 0 && backs < 3 * (stops + 1)) { back = 1.8; backs++; stuck = 0; }
    if (stuck > 2) { stops++; at.push(`S${Math.round(sim.near.s)}`); sim.respawn(true); stuck = 0; if (stops > 12) break; }
    if (sim.falls > f) { f = sim.falls; at.push(Math.round(sim.near.s)); }
  }
  const r = { state: sim.state, time: sim.time, falls: sim.falls, stops, backs, at, slide: slide / n, s: sim.near.s };
  sim.world.free(); return r;
}

if (process.argv[1].endsWith('drives.mjs')) {
  await RAPIER.init();
  const [, , c, s, w] = process.argv, track = await loadRoad(w ?? 'test');
  for (const car of c && c !== '-' ? [c] : Object.keys(CARS)) for (const style of s && s !== '-' ? [s] : Object.keys(STYLES)) for (const keys of w === 'savsat' ? [true] : [false, true]) {
    const r = drive(track, car, style, { keys, pace: PACE[style] * (keys ? 0.75 : 1) });
    console.log(car.padEnd(6), style.padEnd(9), keys ? 'tuş  ' : 'direk', r.state.padEnd(8), r.time.toFixed(0).padStart(4), 'sn düşüş', r.falls, 'takılma', r.stops, 'geri', r.backs, r.at.join(','), 'kayma', r.slide.toFixed(3), 's', r.s.toFixed(0));
  }
}
