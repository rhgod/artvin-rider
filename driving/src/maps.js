// Oynanabilir haritalar. Gerçek harita ../map klasöründen gelir; klasör yoksa yalnızca test pisti görünür.
import { adaptTrack } from './adapt.js';
import { createTrack, WATER_Y } from './track.js';

const real = Object.values(import.meta.glob('../../map/src/map.js'))[0];
// Harita ekranı ve uçuş modu: map/src/ui.js, varsa
export const loadUI = Object.values(import.meta.glob('../../map/src/ui.js'))[0];

export const MAPS = {
  test: { name: 'Test pisti', intro: 'Yol dar, uçurum derin. Düşmeden yaylaya çık.', goal: 'Yaylaya', done: 'Yayladasın!' },
  ...(real && { savsat: { name: 'Artvin → Şavşat', intro: 'Artvin merkezden Şavşat’a gerçek yol.', goal: 'Şavşat’a', done: 'Şavşat’a vardın!', record: '-artvin' } }),
};

export async function loadMap(id) {
  if (id !== 'savsat' || !real) return { id: 'test', ...MAPS.test, track: createTrack(), waterLevel: WATER_Y };
  const { loadArtvinMap } = await real();
  const world = await loadArtvinMap({ base: './map/data/' });
  const track = adaptTrack(world.track(undefined, true), world.meta, world.groundAt) // ters: Artvin’den başlar;
  const intro = `${MAPS[id].intro} ${Math.round(track.length / 1000)} km.`;
  return { id, ...MAPS[id], intro, world, track };
}
