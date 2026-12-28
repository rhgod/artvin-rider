// Gerçek motor kayıtlarından sabit devirli döngüler keser.
// node tools/make-loops.mjs <wav klasörü>   (48 kHz mono wav: mini, r19, elantra; kaynaklar docs/ses-kaynaklari.md)
import { execFileSync } from 'node:child_process';
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { track, wav } from './pitch.mjs';

const FS = 48000, PAD = 0.12, dir = process.argv[2];
// [kayıt, gerçek ateşleme frekansı (Hz), izleyicinin bulduğu frekansın katı]. Frekans, 4 silindirde devir / 30'dur.
const PLAN = {
  golf: [['elantra', 25, 2], ['elantra', 33.6, 2], ['mini', 56.5], ['mini', 86.5], ['mini', 119], ['mini', 132], ['r19', 157], ['r19', 184]],
  p2008: [['elantra', 25, 2], ['elantra', 33.6, 2], ['r19', 62], ['elantra', 81], ['elantra', 92], ['elantra', 100], ['r19', 135], ['r19', 157]],
  crv: [['r19', 25.6], ['elantra', 33.6, 2], ['r19', 62], ['r19', 82], ['r19', 100], ['r19', 118], ['r19', 135], ['r19', 157], ['r19', 184], ['r19', 197]],
};
const files = {}; for (const f of ['mini', 'r19', 'elantra']) { const x = wav(`${dir}/${f}.wav`); files[f] = { x, t: track(x, { hop: 1200 }) }; }
mkdirSync('src/ses', { recursive: true });
const meta = {};
for (const [car, plan] of Object.entries(PLAN)) {
  const all = [], loops = []; let at = 0;
  for (const [name, hz, mul = 1] of plan) {
    const { x, t } = files[name], want = hz * mul; let best = null;
    // En temiz ve en sabit parçayı bul (R19'da 19-25 sn arası motorsuzdur)
    for (const sec of [2.2, 1.6, 1.1, 0.75]) for (let i = 0; i + sec * 40 < t.length; i++) {
      const q = t.slice(i, i + Math.round(sec * 40)); if (name === 'r19' && q[0].t < 26 && q.at(-1).t > 18.5) continue;
      const m = q.reduce((s, v) => s + v.f, 0) / q.length, dev = Math.sqrt(q.reduce((s, v) => s + (v.f / m - 1) ** 2, 0) / q.length), sc = q.reduce((s, v) => s + v.s, 0) / q.length;
      const cost = Math.abs(Math.log(m / want)) * 25 + dev * 30 - sc * 0.25 - sec * 1.6; if (!best || cost < best.cost) best = { cost, q, m, dev, sc, sec };
    }
    // Sabit devire çek: faz izini eşit adımlarla oku
    const { q, m } = best, start = q[0].t, end = q.at(-1).t, phase = [0], step = 1 / FS; const f = (s) => { const k = Math.min(q.length - 2, Math.max(0, (s - start) / 0.025)), i = Math.floor(k); return q[i].f + (q[i + 1].f - q[i].f) * (k - i); };
    for (let s = start; s < end; s += step) phase.push(phase.at(-1) + f(s) * step);
    const y = [], total = phase.at(-1); let j = 0;
    for (let ph = 0; ph < total - 0.01; ph += m * step) { while (phase[j + 1] < ph) j++; const p = start * FS + j + (ph - phase[j]) / (phase[j + 1] - phase[j]), i = Math.floor(p); y.push(x[i] + (x[i + 1] - x[i]) * (p - i)); }
    // Tam çevrim sayısında döngü: ucu başına en çok benzeyen yer
    const fade = Math.floor(0.14 * FS), cycle = (4 * mul * FS) / m; let n = 0, score = -1;
    for (let k = 1; k * cycle + fade < y.length; k++) for (let d = -60; d <= 60; d += 3) {
      const len = Math.round(k * cycle + d); if (len + fade >= y.length || len < y.length * 0.45) continue;
      let a = 0, b = 0, c = 0; for (let i = 0; i < fade; i += 3) { a += y[i] * y[len + i]; b += y[i] ** 2; c += y[len + i] ** 2; }
      const r = a / Math.sqrt(b * c); if (r > score) { score = r; n = len; }
    }
    const loop = new Float32Array(n), gain = score > 0.5 ? (u) => [u, 1 - u] : (u) => [Math.sqrt(u), Math.sqrt(1 - u)];
    for (let i = 0; i < n; i++) { const [a, b] = i < fade ? gain(i / fade) : [1, 0]; loop[i] = y[i] * a + (b ? y[n + i] * b : 0); }
    let dc = 0; for (const v of loop) dc += v / n; const rms = Math.sqrt(loop.reduce((s, v) => s + (v - dc) ** 2, 0) / n);
    let pk = 0; for (const v of loop) pk = Math.max(pk, Math.abs(v - dc)); const g = Math.min(0.14 / rms, 0.95 / pk), pad = Math.round(PAD * FS);
    for (let i = -pad; i < n + pad; i++) all.push((loop[((i % n) + n) % n] - dc) * g);
    loops.push({ hz: +(m / mul).toFixed(2), start: +((at + pad) / FS).toFixed(5), end: +((at + pad + n) / FS).toFixed(5), gain: +(0.14 / rms / g).toFixed(2) }); at += n + 2 * pad;
    console.log(car, name, 'istenen', hz, 'bulunan', (m / mul).toFixed(1), start.toFixed(1) + '-' + end.toFixed(1), 'sapma', (best.dev * 100).toFixed(1) + '%', 'netlik', best.sc.toFixed(1), 'uç', score.toFixed(2), 'uzunluk', (n / FS).toFixed(2));
  }
  const b = Buffer.alloc(44 + all.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + all.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(FS, 24); b.writeUInt32LE(FS * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(all.length * 2, 40);
  all.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  const tmp = `src/ses/${car}.wav`; writeFileSync(tmp, b);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-b:a', '96k', `src/ses/${car}.mp3`]); unlinkSync(tmp); meta[car] = loops;
}
writeFileSync('src/engine-loops.js', `// tools/make-loops.mjs üretir. hz: ateşleme frekansı, start/end: saniye\nexport const LOOPS = ${JSON.stringify(meta, null, 1)};\n`);
