/** Haritanın track nesnesine oyunun ihtiyaç duyduğu ekleri koyar. */
export function adaptTrack(track, buildings = [], groundAt) {
  // Yola yakın binalar çarpışır; uzaktakilere araç zaten ulaşamaz.
  const solids = [];
  for (const b of buildings) {
    if (b.p.length < 3 || track.nearest(b.p[0][0], b.p[0][1]).dist > 70) continue;
    solids.push(new Float32Array(b.p.flatMap(([x, z]) => [x, b.lo - 1, z, x, b.hi, z])));
  }
  // Rota dışındaki gerçek yollar da yoldur: zemin türünü haritanın kendisi söyler.
  const surfaceAt = groundAt && ((x, y, z) => {
    const s = groundAt(x, z, y)?.surface;
    return s === 'asphalt' || s === 'gravel' || s === 'town' ? s : 'ground';
  });
  // Arazinin tamamı katı olsun; yoksa rotadan uzak yollarda araç yerin içinden düşer.
  return { ...track, buildTerrain: () => track.buildTerrain(Infinity), roadInTerrain: true, solids, surfaceAt };
}
