// Oynanabilir haritalar. Gerçek harita ../map klasöründen gelir; klasör yoksa yalnızca test pisti görünür.
import { createTrack } from './track.js';

const real = Object.values(import.meta.glob('../../map/src/map.js'))[0];

export const MAPS = {
  test: { name: 'Test pisti', intro: 'Yol dar, uçurum derin. Düşmeden yaylaya çık.', goal: 'Yaylaya', done: 'Yayladasın!' },
  ...(real && { savsat: { name: 'Şavşat yolu', intro: 'Şavşat’tan Meydancık kavşağına gerçek yol.', goal: 'Kavşağa', done: 'Vardın!' } }),
};

export async function loadMap(id) {
  if (id !== 'savsat' || !real) return { id: 'test', ...MAPS.test, track: createTrack() };
  const { loadArtvinMap } = await real();
  const world = await loadArtvinMap({ base: './map/data/' });
  const track = adaptTrack(world.track(), world.meta.buildings);
  const intro = `${MAPS[id].intro} ${Math.round(track.length / 1000)} km.`;
  return { id, ...MAPS[id], intro, world, track };
}

/** Haritanın track nesnesine oyunun ihtiyaç duyduğu ekleri koyar. */
export function adaptTrack(track, buildings = []) {
  // Yola yakın binalar çarpışır; uzaktakilere araç zaten ulaşamaz.
  const solids = [];
  for (const b of buildings) {
    if (b.p.length < 3 || track.nearest(b.p[0][0], b.p[0][1]).dist > 70) continue;
    solids.push(new Float32Array(b.p.flatMap(([x, z]) => [x, b.lo - 1, z, x, b.hi, z])));
  }
  return { ...track, roadInTerrain: true, solids };
}
