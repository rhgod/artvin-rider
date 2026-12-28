const ROADS = new Set(['asphalt', 'broken', 'gravel', 'dirt', 'town']);
const REACH = 60; // yoldan bu kadar uzağa kadar binalar katıdır (m)

/** Noktanın herhangi bir yola yakın olup olmadığını hızlıca söyler. */
function nearRoads(roads) {
  const cells = new Set(), key = (x, z) => `${Math.floor(x / REACH)},${Math.floor(z / REACH)}`;
  for (const { pts } of roads) for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[i + 1] ?? p, n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 20));
    for (let k = 0; k < n; k++) {
      const x = p[0] + ((q[0] - p[0]) * k) / n, z = p[2] + ((q[2] - p[2]) * k) / n;
      for (const dx of [-REACH, 0, REACH]) for (const dz of [-REACH, 0, REACH]) cells.add(key(x + dx, z + dz));
    }
  }
  return (x, z) => cells.has(key(x, z));
}

/** Haritanın track nesnesine oyunun ihtiyaç duyduğu ekleri koyar. meta: map.json, groundAt: zemin sorgusu. */
export function adaptTrack(track, { buildings = [], roads = [] } = {}, groundAt) {
  // Herhangi bir yola yakın binalar ve park etmiş arabalar çarpışır; ötekilere araç pek ulaşamaz.
  const solids = [], close = nearRoads(roads);
  for (const b of buildings) {
    if (b.p.length < 3 || !b.p.some(([x, z]) => close(x, z))) continue;
    solids.push(new Float32Array(b.p.flatMap(([x, z]) => [x, b.lo - 1, z, x, b.hi, z])));
  }
  // Rota dışındaki gerçek yollar da yoldur: zemin türünü haritanın kendisi söyler.
  const surfaceAt = groundAt && ((x, y, z) => {
    const s = groundAt(x, z, y)?.surface;
    return ROADS.has(s) ? s : 'ground';
  });
  // Verilen noktaya en yakın yol noktası ve yönü
  const roadNear = (x, z) => {
    let best = null, d = 200;
    for (const { pts } of roads) for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dz = q[2] - p[2], l = dx * dx + dz * dz || 1;
      const f = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[2]) * dz) / l)), e = Math.hypot(x - p[0] - dx * f, z - p[2] - dz * f);
      if (e < d) { d = e; best = { x: p[0] + dx * f, y: p[1] + (q[1] - p[1]) * f, z: p[2] + dz * f, yaw: Math.atan2(dx, dz) }; }
    }
    return best;
  };
  // Arazinin tamamı katı olsun; yoksa rotadan uzak yollarda araç yerin içinden düşer.
  return { ...track, buildTerrain: () => track.buildTerrain(Infinity), roadInTerrain: true, solids, surfaceAt, roadNear };
}
