import test from 'node:test';
import assert from 'node:assert/strict';
import { mapsURL, parsePlace } from '../../map/src/ui/place.js';

test('konum: koordinat ve Google Haritalar bağlantısı okunur, başka yazı okunmaz', () => {
  assert.deepEqual(parsePlace('41.2592, 42.3268'), [41.2592, 42.3268]);
  assert.deepEqual(parsePlace('https://www.google.com/maps/place/X/@41.1,42.1,15z/data=!3d41.2592!4d42.3268'), [41.2592, 42.3268]);
  assert.deepEqual(parsePlace(mapsURL([41.2592, 42.3268])), [41.2592, 42.3268]);
  for (const t of ['Şavşat', '', '%', '41.2', '95.5, 42.1', 'https://maps.app.goo.gl/abc']) assert.equal(parsePlace(t), null);
});
