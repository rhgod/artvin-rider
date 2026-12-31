import test from 'node:test';
import assert from 'node:assert/strict';
import { SURFACES, underfoot } from '../src/config.js';
import { PRESETS, describe, fetchWeather, fromReport } from '../src/weather.js';

test('açık havada yağış ve sis yok', () => {
  const w = fromReport({ weather_code: 0, cloud_cover: 5, temperature_2m: 12.4, visibility: 40000 });
  assert.deepEqual([w.rain, w.snow, w.fog], [0, 0, 0]);
  assert.equal(describe(w), 'Açık, 12°');
});

test('yağmur, kar ve sis ayrılır; yağışta gök kapanır', () => {
  assert.ok(fromReport({ weather_code: 65, cloud_cover: 10 }).rain === 1);
  assert.ok(fromReport({ weather_code: 65, cloud_cover: 10 }).cloud >= 0.85);
  assert.ok(fromReport(PRESETS.kar).snow > 0 && fromReport(PRESETS.kar).rain === 0);
  assert.equal(fromReport(PRESETS.sis).fog, 1);
  assert.ok(fromReport({ weather_code: 3, visibility: 500 }).fog > 0.5);
});

test('rüzgâr geldiği yönün tersine sürükler', () => {
  const w = fromReport({ weather_code: 61, wind_speed_10m: 5, wind_direction_10m: 90 }); // doğudan: batıya (-x)
  assert.ok(w.wind.x < -4.9 && Math.abs(w.wind.z) < 1e-9);
});

test('hava alınamazsa null döner, oyun etkilenmez', async () => {
  assert.equal(await fetchWeather(async () => { throw new Error('ağ yok'); }), null);
  assert.equal(await fetchWeather(async () => ({ ok: false })), null);
  assert.equal(await fetchWeather(async () => ({ ok: true, json: async () => ({ error: true }) })), null);
  const got = await fetchWeather(async () => ({ ok: true, json: async () => ({ current: PRESETS.yagmur }) }));
  assert.equal(got.label, 'Yağmurlu');
});

test('kar zemini örter, yağmur toprak yolu çamur yapar', () => {
  assert.ok(fromReport(PRESETS.kar).ground.snow > 0.8 && fromReport(PRESETS.kar).ground.mud === 0);
  assert.ok(fromReport(PRESETS.yagmur).ground.mud > 0.8 && fromReport(PRESETS.yagmur).ground.snow === 0);
  assert.ok(fromReport({ weather_code: 0, snow_depth: 0.2 }).ground.snow === 1); // yağmasa da yerde duran kar
  assert.deepEqual(fromReport(PRESETS.acik).ground, { snow: 0, mud: 0 });
});

test('yerin haline göre tekerleğin altındaki zemin değişir', () => {
  const wet = { snow: 0, mud: 1 }, white = { snow: 1, mud: 0 };
  assert.equal(underfoot('dirt', wet), 'mud');
  assert.equal(underfoot('asphalt', wet), 'asphalt');
  assert.equal(underfoot('asphalt', white), 'snowroad');
  assert.equal(underfoot('ground', white), 'snow');
  assert.equal(underfoot('dirt', null), 'dirt');
  assert.ok(SURFACES.mud.grip < SURFACES.dirt.grip && SURFACES.snowroad.grip < SURFACES.asphalt.grip);
});
