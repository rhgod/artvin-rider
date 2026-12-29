import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARS } from '../src/cars.js';
import { horsepower } from '../src/garage.js';
import { createSequence, tipList } from '../src/tips.js';

const go = { ok: true, speed: 0, portrait: false };
const run = (seq, sec, s) => { let last = null; for (let t = 0; t < sec; t += 0.1) last = seq.step(0.1, s); return last?.id ?? null; };

test('ilk ipucu araç yürüyene kadar kalır, ötekiler sırayla gelip gider', () => {
  const seen = new Set(), seq = createSequence(tipList({ touch: false, map: true }), seen);
  assert.equal(run(seq, 30, go), 'sur');
  assert.equal(run(seq, 1, { ...go, speed: 9 }), null);
  assert.equal(run(seq, 6, { ...go, speed: 9 }), 'kamera');
  assert.equal(run(seq, 13, { ...go, speed: 9 }), 'harita');
  assert.equal(run(seq, 13, { ...go, speed: 9 }), 'mola');
  assert.equal(run(seq, 30, { ...go, speed: 9 }), null);
  assert.deepEqual([...seen], ['sur', 'kamera', 'harita', 'mola']);
  assert.equal(run(createSequence(tipList({ touch: false, map: true }), seen), 5, go), null, 'görülen yeniden çıkmaz');
});

test('molada ipucu ilerlemez; yan çevirme ipucu yalnız dik telefonda çıkar', () => {
  const seq = createSequence(tipList({ touch: true, map: false }));
  assert.equal(run(seq, 20, { ...go, ok: false }), null);
  assert.equal(run(seq, 1, { ...go, portrait: true }), 'yan');
  assert.equal(run(seq, 6, go), 'sur');
  assert.equal(run(createSequence(tipList({ touch: true, map: false })), 1, go), 'sur');
});

test('menüdeki beygir gücü gerçeğe yakın', () => {
  for (const [id, hp] of [['golf', 122], ['p2008', 130], ['crv', 150]]) assert.ok(Math.abs(horsepower(CARS[id]) - hp) < 5, `${id}: ${horsepower(CARS[id])}`);
});
