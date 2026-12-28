// Sürüşe 0-10 puan verir. Her ölçütün hedefi burada açıkça yazılıdır; "keyif" ölçülemez, onu oyuncu söyler.
// node tools/score.mjs [--yol]   (--yol: gerçek Şavşat yolunda bütün araç ve versiyonları da sürer, yavaştır)
import RAPIER from '@dimforge/rapier3d-compat';
import { CARS } from '../src/cars.js';
import { makeSetup, seat, SURFACES } from '../src/config.js';
import { STYLES } from '../src/styles.js';
import { at, measure, pad } from './bench.mjs';
import { drive, loadRoad, PACE } from './drives.mjs';
import { soundScore } from './sound-check.mjs';

await RAPIER.init();
const cars = Object.keys(CARS), styles = Object.keys(STYLES), parts = {}, notes = [];
/** Hedef aralıktaysa 1; dışına çıktıkça doğrusal azalır, "tol" kadar uzakta 0 */
const within = (v, lo, hi, tol) => Math.max(0, 1 - Math.max(0, lo - v, v - hi) / tol);
const item = (group, name, v, detail) => { (parts[group] ??= []).push(v); if (v < 0.9) notes.push(`${group}: ${name} ${(v * 10).toFixed(1)} (${detail})`); };
const M = {}; for (const c of cars) for (const s of styles) M[`${c} ${s}`] = measure(c, s);

// 1. Gerçek araca yakınlık (Gerçekçi versiyon; kaynaklar docs/araclar.md)
const REAL = { golf: { t100: 9.3, top: 203, stop: 38 }, p2008: { t100: 9.9, top: 191, stop: 40 }, crv: { t100: 10, top: 177, stop: 44 } };
for (const c of cars) {
  const m = M[`${c} gercekci`], r = REAL[c];
  item('Gerçeklik', `${c} 0-100`, within(m.t100 / r.t100, 0.95, 1.05, 0.2), `${m.t100.toFixed(1)} / ${r.t100} sn`);
  item('Gerçeklik', `${c} azami hız`, within(m.top / r.top, 0.97, 1.03, 0.12), `${m.top.toFixed(0)} / ${r.top}`);
  item('Gerçeklik', `${c} 100-0`, within(m.stop / r.stop, 0.95, 1.05, 0.2), `${m.stop.toFixed(1)} / ${r.stop} m`);
  item('Gerçeklik', `${c} yanal tutuş`, within(m.latG, 0.78, 0.92, 0.15), `${m.latG.toFixed(2)} g`);
  item('Gerçeklik', `${c} yatma`, within(m.rollGrad, 2.5, 6, 2), `${m.rollGrad.toFixed(1)} derece/g`);
}
item('Gerçeklik', 'yatma sırası Golf < 2008 < CR-V', +(M['golf gercekci'].rollGrad < M['p2008 gercekci'].rollGrad && M['p2008 gercekci'].rollGrad < M['crv gercekci'].rollGrad), '');

// 2. Klavyeyle kontrol edilebilirlik
for (const c of cars) for (const s of styles) {
  const m = M[`${c} ${s}`], k = `${c} ${s}`, wild = s === 'yanlama' || s === 'ralli';
  item('Kontrol', `${k} devrilmiyor`, +(Math.min(m.slalomUp, m.tapUp) > 0.95), '');
  item('Kontrol', `${k} tuş bırakınca toparlıyor`, within(m.tapYaw, 0, 3, 12) * within(m.tapBeta, 0, wild ? 30 : 10, 15), `savrulma ${m.tapBeta.toFixed(0)}°, kalan dönüş ${m.tapYaw.toFixed(1)}°/sn`);
  item('Kontrol', `${k} tepki süresi`, within(m.rise, 0.05, s === 'agir' ? 0.4 : 0.28, 0.15), `${m.rise.toFixed(2)} sn`);
  if (!wild) item('Kontrol', `${k} aşma`, within(m.over, 0, s === 'gercekci' ? 0.5 : 0.25, 0.4), m.over.toFixed(2));
  if (!wild) item('Kontrol', `${k} slalom`, within(m.slalomBeta, 0, 12, 15), `${m.slalomBeta.toFixed(0)}°`);
  if (wild) item('Kontrol', `${k} spin atmıyor`, within(m.driftBeta, 0, 50, 25), `${m.driftBeta.toFixed(0)}°`);
}

// 3. Versiyonların birbirinden farkı: ölçülebilir hislerin normalleştirilmiş uzaklığı
const feel = (m) => [Math.log(m.t100) / 0.15, Math.log(m.stop) / 0.15, Math.log(m.latG) / 0.12, m.rollGrad / 1, m.rise / 0.05, m.slalomBeta / 6, m.tapBeta / 5, m.driftTime / 0.8];
for (const c of cars) for (let i = 0; i < styles.length; i++) for (let j = 0; j < i; j++) {
  const a = feel(M[`${c} ${styles[i]}`]), b = feel(M[`${c} ${styles[j]}`]), d = Math.hypot(...a.map((v, k) => v - b[k]));
  item('Fark', `${c} ${styles[j]} / ${styles[i]}`, Math.min(1, d / 3), d.toFixed(1));
}
for (const s of styles) for (const [a, b] of [['golf', 'p2008'], ['p2008', 'crv'], ['golf', 'crv']]) { const x = feel(M[`${a} ${s}`]), y = feel(M[`${b} ${s}`]), d = Math.hypot(...x.map((v, k) => v - y[k])); item('Fark', `${s}: ${a} / ${b}`, Math.min(1, d / 0.8), d.toFixed(1)); }

// 4. Zeminler: tutuş sırası, tırmanma, sarsıntı
const shake = (c, s, surface, kmh = 40) => { const p = at(makeSetup({ car: c, style: s }), kmh, surface), a = []; let last = p.v.body.linvel().y; p.go(4, () => p.hold(), () => { const y = p.v.body.linvel().y; a.push((y - last) * 120); last = y; }); return Math.sqrt(a.reduce((q, v) => q + v * v, 0) / a.length); };
const stopOn = (c, s, surface) => { const p = at(makeSetup({ car: c, style: s }), 50, surface), z = p.v.pos.z; p.go(12, { brake: 1 }, () => p.v.speed > 0.4); return p.v.pos.z - z; };
for (const c of cars) {
  const order = ['asphalt', 'town', 'broken', 'gravel', 'dirt', 'ground'], d = order.map((s) => stopOn(c, 'gercekci', s)), q = order.map((s) => shake(c, 'gercekci', s));
  item('Zemin', `${c} fren sırası`, order.slice(1).filter((_, i) => d[i + 1] > d[i] * 0.99).length / 5, d.map((v) => v.toFixed(0)).join('/'));
  item('Zemin', `${c} çakılda fren uzaması`, within(d[3] / d[0], 1.35, 2.1, 0.5), (d[3] / d[0]).toFixed(2));
  item('Zemin', `${c} sarsıntı farkı`, within(q[4] / Math.max(q[0], 0.01), 4, 1e9, 3) * within(q[4], 0.8, 3.5, 1), q.map((v) => v.toFixed(2)).join('/') + ' m/s²');
}
for (const s of styles) for (const g of ['gravel', 'dirt', 'ground']) { const v = cars.map((c) => M[`${c} ${s}`].climb[g]); item('Zemin', `${s} ${g} tırmanma: CR-V en iyi`, +(v[2] >= Math.max(v[0], v[1])), v.map((x) => Math.round(x * 100)).join('/')); }
item('Zemin', '2008 çakılda Golf\'ten iyi', +(M['p2008 gercekci'].latGravel / M['p2008 gercekci'].latG >= M['golf gercekci'].latGravel / M['golf gercekci'].latG), '');

// 5. Yük: dört kişi, bagaj ve tavanda 50 kg
for (const c of cars) {
  const load = [...['front', 'rearLeft', 'rearRight'].map((k) => seat(c, k)), seat(c, 'trunk', 80), seat(c, 'roof', 50)], e = M[`${c} gercekci`], f = measure(c, 'gercekci', load), v = pad(makeSetup({ car: c, style: 'gercekci', load })).v, u = pad(makeSetup({ car: c, style: 'gercekci' })).v;
  const sag = (u.wheels[2].length - v.wheels[2].length) * 100, share = (w) => (w.wheels[2].load + w.wheels[3].load) / w.wheels.reduce((q, x) => q + x.load, 0);
  item('Yük', `${c} hızlanma`, within(f.t100 / e.t100, 1.12, 1.5, 0.1), (f.t100 / e.t100).toFixed(2));
  item('Yük', `${c} fren`, within(f.stop / e.stop, 1.05, 1.35, 0.05), (f.stop / e.stop).toFixed(2));
  item('Yük', `${c} arkası çöküyor`, within(sag, 2, 8, 2), `${sag.toFixed(1)} cm`);
  item('Yük', `${c} ağırlık arkaya kayıyor`, within(share(v) - share(u), 0.04, 0.12, 0.03), `${(share(u) * 100).toFixed(0)} -> ${(share(v) * 100).toFixed(0)}`);
  item('Yük', `${c} daha çok yatıyor`, within(f.rollGrad / e.rollGrad, 1.08, 1.6, 0.1), (f.rollGrad / e.rollGrad).toFixed(2));
  item('Yük', `${c} devrilmiyor`, +(!f.flip && Math.min(f.tapUp, f.slalomUp) > 0.93), '');
}

// 6. Yolda: bütün araç ve versiyonlar, tuşlarla süren sanal oyuncu
const roads = [['test', 1]]; if (process.argv.includes('--yol')) roads.push(['savsat', 1]);
for (const [name] of roads) { const track = await loadRoad(name); if (!track) continue; for (const c of cars) for (const s of styles) { const r = drive(track, c, s, { keys: true, pace: PACE[s] * 0.75 }); item('Yol', `${name} ${c} ${s}`, r.state === 'finished' ? Math.max(0, 1 - 0.25 * r.falls - 0.2 * r.stops) : 0, `düşüş ${r.falls}, takılma ${r.stops} [${r.at}]`); } }

for (const [name, v, detail] of soundScore()) item('Ses', name, v, detail);

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, out = {}; for (const [k, v] of Object.entries(parts)) out[k] = +(mean(v) * 10).toFixed(2);
console.table(out); console.log('Zayıf kalanlar:\n' + notes.join('\n')); console.log('GENEL', (mean(Object.values(out))).toFixed(2));
