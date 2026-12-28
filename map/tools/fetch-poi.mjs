// Adı OSM'de olan dükkân, lokanta, okul, hastane vb. (data-src/poi.json). Levhalar build-map.mjs içinde yerleştirilir.
import fs from 'node:fs';
import { BBOX } from './config.mjs';
const b = `(${[BBOX[0], BBOX[1], BBOX[2], BBOX[3]]})`;
const q = `[out:json][timeout:90];(${['amenity', 'shop', 'tourism', 'office', 'healthcare', 'leisure', 'craft', 'historic', 'building', 'landuse', 'man_made', 'bridge:name'].map(k => `nwr["${k}"]["name"]${b};`).join('')});out center tags;`;
const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'lowpoly-map-builder/0.1' } });
if (!r.ok) throw new Error('Overpass ' + r.status);
const o = (await r.json()).elements.map(e => ({ id: e.type[0] + e.id, lat: e.lat ?? e.center.lat, lon: e.lon ?? e.center.lon, tags: Object.fromEntries(Object.entries(e.tags).filter(([k]) => !/phone|email|contact|fax|website|internet/.test(k))) }));
fs.writeFileSync(new URL('../data-src/poi.json', import.meta.url), JSON.stringify(o, null, 1)); console.log(o.length);
