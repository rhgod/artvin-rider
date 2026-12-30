// Overture dökümünü (data-src/overture/*.jsonl, bkz. fetch-overture.py) build-map'in beklediği osm.json ve houses.json'a çevirir.
import fs from 'node:fs';
import { VILLAGE, LAKES } from './config.mjs';
import { toXZ } from './geo.mjs';
const src = new URL('../data-src/', import.meta.url), read = n => fs.readFileSync(new URL(`overture/${n}.jsonl`, src), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const out = [], ids = new Map(); let nid = 1, wid = 1;
const node = ([lon, lat]) => { const k = lon.toFixed(7) + ',' + lat.toFixed(7); let i = ids.get(k); if (!i) ids.set(k, i = nid++); return i; };
const geo = c => c.map(([lon, lat]) => ({ lat, lon }));
const way = (tags, c) => { if (c.length > 1) out.push({ type: 'way', id: wid++, tags, nodes: c.map(node), geometry: geo(c) }); };
const lines = g => g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
const rings = g => g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : [];

// Yollar. Köprü, tünel ve kaplama parçanın yalnız bir bölümünde olabilir (between: 0..1); parça oradan bölünür.
const CLASS = { trunk: 'trunk', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary', unclassified: 'unclassified', residential: 'residential', living_street: 'residential', track: 'track', service: 'service' };
const SURFACE = { paved: 'asphalt', unpaved: 'unpaved', gravel: 'gravel', dirt: 'dirt', paving_stones: 'paving_stones' };
const around = [VILLAGE, ...LAKES.map(l => ({ center: l.at, r: 5000 }))].map(a => [toXZ(...a.center), a.r]);
const near = c => c.some(([lon, lat]) => { const p = toXZ(lat, lon); return around.some(([q, r]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < r); });
for (const s of read('segment')) {
  const highway = CLASS[s.class], c = s.geometry.coordinates; if (!highway || /track|service/.test(highway) && !near(c)) continue;
  const cum = [0]; for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + Math.hypot((c[i][0] - c[i - 1][0]) * .75, c[i][1] - c[i - 1][1]));
  const L = cum.at(-1) || 1, at = i => cum[i] / L, rules = [...(s.road_flags ?? []), ...(s.road_surface ?? [])];
  const value = (list, f, t) => (list ?? []).filter(r => !r.between || r.between[0] < (f + t) / 2 && r.between[1] > (f + t) / 2);
  const tagsOf = i => {
    const f = at(i - 1), t = at(i), tags = { highway, name: s.names?.primary ?? undefined };
    for (const r of value(s.road_flags, f, t)) { if (r.values.includes('is_bridge')) tags.bridge = 'yes'; if (r.values.includes('is_tunnel')) tags.tunnel = 'yes'; }
    const sf = value(s.road_surface, f, t)[0]?.value; if (SURFACE[sf]) tags.surface = SURFACE[sf];
    return tags;
  };
  let start = 0, tags = rules.length ? tagsOf(1) : { highway, name: s.names?.primary ?? undefined };
  for (let i = 2; i < c.length; i++) { const t = rules.length ? tagsOf(i) : tags; if (JSON.stringify(t) !== JSON.stringify(tags)) way(tags, c.slice(start, i)), start = i - 1, tags = t; }
  way(tags, c.slice(start));
}
// Köyler ve mahalleler
for (const d of read('division')) {
  const name = d.names?.primary, place = d.subtype === 'locality' ? d.class : d.subtype === 'neighborhood' ? 'neighbourhood' : null; if (!name || !place) continue;
  const [lon, lat] = d.geometry.coordinates; out.push({ type: 'node', id: wid++, lat, lon, tags: { name, place } });
}
// Su: dereler çizgi, göller kapalı halka
for (const w of read('water')) {
  const name = w.names?.primary ?? undefined;
  if (/^(river|stream)$/.test(w.class)) for (const c of lines(w.geometry)) way({ waterway: w.class, name }, c);
  if (w.class === 'reservoir' && w.geometry.type !== 'LineString') { for (const poly of w.geometry.type === 'Polygon' ? [w.geometry.coordinates] : w.geometry.coordinates) out.push({ type: 'node', id: wid++, rings: poly, tags: { reservoir: 1, name } }); continue; }
  for (const c of rings(w.geometry)) way({ natural: 'water', name }, c);
}
for (const u of read('land_use')) for (const c of rings(u.geometry)) if (/residential|commercial|industrial|grass/.test(u.class)) way({ landuse: u.class }, c);
for (const u of read('infrastructure')) if (u.class === 'power_line') for (const c of lines(u.geometry)) way({ power: 'line' }, c);
// Binalar: OSM'de çizilenler yapı, Microsoft'un uydu tabanları houses.json
const houses = [];
for (const b of read('building')) for (const c of rings(b.geometry)) {
  if (b.sources[0].dataset === 'OpenStreetMap') way({ building: b.class ?? 'yes', name: b.names?.primary ?? undefined, 'building:levels': b.num_floors ?? undefined }, c);
  else houses.push(c.slice(0, -1).flatMap(([lon, lat]) => [+lat.toFixed(6), +lon.toFixed(6)]));
}
fs.writeFileSync(new URL('osm.json', src), JSON.stringify({ elements: out })); fs.writeFileSync(new URL('houses.json', src), JSON.stringify(houses));
console.log('yol ve alan', out.length, 'uydu binası', houses.length);
