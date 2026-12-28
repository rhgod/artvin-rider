// Yürüyüş: basan ayak yerde kaymaz, yere batmaz, gövde zıplamaz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createPerson } from '../src/foot/person.js';

const DT = 1 / 60, P = [new Vector3(0, -0.08, 0.1), new Vector3(0, -0.08, -0.06)]; // ayak ucu yastığı ve topuk
function measure(speed, state = {}) {
  const p = createPerson(), feet = p.group.children[0].children[0].children.filter((b) => b.children.some((c) => c.isGroup && c.children.some((d) => d.isGroup)) && b.position.y === 0).map((up) => up.children.find((c) => c.isGroup).children.find((c) => c.isGroup));
  assert.equal(feet.length, 2);
  let slip = 0, stance = 0, sink = 0, steps = 0, top = -9, low = 9, flight = 0, n = 0; const old = [null, null], hips = p.group.children[0].children[0];
  for (let i = 0; i < 420; i++) {
    p.group.position.z += speed * DT; if (p.update(DT, { speed, ...state }) && i >= 180) steps++;
    p.group.updateMatrixWorld(true); let down = 0;
    feet.forEach((f, k) => {
      const pts = P.map((q) => f.localToWorld(q.clone())), c = pts[0].y < pts[1].y ? 0 : 1, at = pts[c], was = old[k]; old[k] = pts;
      if (i < 180) return; sink = Math.min(sink, at.y);
      if (at.y < 0.012) { down++; if (was && was[c].y < 0.012) { slip += Math.abs(at.z - was[c].z); stance += speed * DT; } }
    });
    if (i >= 180) { n++; if (!down) flight++; top = Math.max(top, hips.position.y); low = Math.min(low, hips.position.y); }
  }
  return { slip: slip / Math.max(stance, 1e-6), sink, cadence: steps / 4, bob: top - low, flight: flight / n };
}

for (const [name, speed, air] of [['yavaş', 1, 0], ['yürüme', 2.1, 0], ['koşu', 5.6, 0.12]]) test(name, () => {
  const m = measure(speed); console.log(name, JSON.stringify(m, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
  assert.ok(m.slip < 0.12, `kayma ${m.slip}`); assert.ok(m.sink > -0.03, `batma ${m.sink}`); assert.ok(m.bob < 0.09, `sallanma ${m.bob}`);
  assert.ok(m.flight >= air, 'koşarken iki ayak birden havalanır'); if (!air) assert.ok(m.flight < 0.05, 'yürürken hep bir ayak yerde');
  assert.ok(m.cadence > 1 && m.cadence < 4.8);
});
test('dururken ayaklar yerinden oynamaz', () => { const m = measure(0); assert.ok(m.sink > -0.015); assert.ok(m.flight === 0); });
