import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTrack } from '../src/track.js';
import { SKIES } from '../src/weather-picker.js';
import { PRESETS } from '../src/weather.js';

test('menüdeki hava düğmeleri oyunun tanıdığı havalar', () => {
  assert.deepEqual(Object.keys(SKIES), Object.keys(PRESETS));
});

test('levhadaki test pisti mesafesi doğru', () => {
  assert.equal((createTrack().length / 1000).toFixed(1), '1.2'); // src/maps.js
});
