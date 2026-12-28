// Motor sesini ekransız üretip ölçer. Kulakla dinlemenin yerini tutmaz.
import { writeFileSync } from 'node:fs';
import { EngineCore, TONES, VOICES } from '../src/engine-core.js';

const FS = 48000;
export function render(voice, seconds, at, tone = 'kabin') {
  const core = new EngineCore(VOICES[voice], FS, TONES[tone]), out = new Float32Array(Math.floor(seconds * FS)), b = new Float32Array(128);
  for (let i = 0; i + 128 <= out.length; i += 128) { const [rpm, load, cut = 0] = at(i / FS); core.render(b, rpm, load, cut); out.set(b, i); }
  return out;
}
/** Bir frekanstaki güç (Goertzel, Hann pencereli) */
const power = (x, f) => { let re = 0, im = 0; const n = x.length; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), a = (2 * Math.PI * f * i) / FS; re += x[i] * w * Math.cos(a); im += x[i] * w * Math.sin(a); } return (re * re + im * im) / (n * n); };
const band = (x, f) => Math.max(...[-2, -1, 0, 1, 2].map((d) => power(x, f + d * 0.6)));
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length), dB = (r) => 10 * Math.log10(r);
const within = (v, lo, hi, tol) => Math.max(0, 1 - Math.max(0, lo - v, v - hi) / tol);

export function soundScore() {
  const out = [];
  for (const voice of Object.keys(VOICES)) {
    const N = VOICES[voice].cylinders, x = render(voice, 1.5, () => [3000, 1]).slice(FS / 2), order = 3000 / 60; // 1. mertebe
    const p = Array.from({ length: 24 }, (_, i) => [(i + 1) / 2, band(x, ((i + 1) / 2) * order)]), fire = N / 2;
    const top = p.reduce((a, b) => (b[1] > a[1] ? b : a)), off = Math.max(...p.filter(([o]) => o % fire).map((q) => q[1]));
    out.push([`${voice} baskın mertebe ateşleme`, +(top[0] % fire === 0), `${top[0]}`]);
    out.push([`${voice} pürüz`, within(dB(top[1] / off), 14, 35, 8), `${dB(top[1] / off).toFixed(0)} dB`]);
    // Küçük hoparlörün duyurduğu 300-1500 Hz bandında mertebeler gürültünün üstünde mi?
    let h = 0, nz = 0; for (let o = Math.ceil(300 / order / fire); o * fire * order < 1500; o++) { h += band(x, o * fire * order); nz += Math.sqrt([0.31, 0.37, 0.43, 0.57, 0.63, 0.69].reduce((t, f) => t + band(x, (o + f) * fire * order) ** 2, 0) / 6); } // tek frekansta gürültü şansa sıfıra yakın çıkabiliyor
    out.push([`${voice} orta bantta ton / hışırtı`, within(dB(h / nz), 12, 40, 10), `${dB(h / nz).toFixed(0)} dB`]);
    out.push([`${voice} orta bant ana tona göre`, within(dB(h / top[1]), -16, 0, 10), `${dB(h / top[1]).toFixed(0)} dB`]);
    const coast = render(voice, 1.5, () => [3000, 0]).slice(FS / 2), ld = 20 * Math.log10(rms(x) / rms(coast));
    out.push([`${voice} gaz / gazsız farkı`, within(ld, 8, 17, 5), `${ld.toFixed(0)} dB`]);
    const idle = render(voice, 1.5, () => [820, 0.05]).slice(FS / 2); out.push([`${voice} rölanti duyuluyor`, within(20 * Math.log10(rms(idle)), -34, -14, 8), `${(20 * Math.log10(rms(idle))).toFixed(0)} dBFS`]);
    out.push([`${voice} kırpılma yok`, +(x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) < 0.985), '']);
  }
  const at = (v) => { const x = render(v, 1.5, () => [3000, 1]).slice(FS / 2); return [75, 100, 150, 200, 225, 300].map((f) => dB(band(x, f))); };
  const d = Math.hypot(...at('p2008').map((q, i) => q - at('golf')[i])); out.push(['3 ve 4 silindir ayrı duyuluyor', Math.min(1, d / 20), d.toFixed(0)]);
  return out;
}

if (process.argv[1].endsWith('sound-check.mjs')) {
  console.table(soundScore());
  if (process.argv[2]) for (const voice of Object.keys(VOICES)) { // dinlemek için devir taraması
    const x = render(voice, 14, (t) => (t < 2 ? [850, 0.03] : t < 9 ? [900 + ((t - 2) / 7) * 5000, 1] : [5900 - ((t - 9) / 5) * 4800, 0])), h = Buffer.alloc(44 + x.length * 2);
    h.write('RIFF', 0); h.writeUInt32LE(36 + x.length * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(FS, 24); h.writeUInt32LE(FS * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(x.length * 2, 40);
    x.forEach((v, i) => h.writeInt16LE(Math.round(v * 30000), 44 + i * 2)); writeFileSync(`${process.argv[2]}/${voice}.wav`, h);
  }
}
