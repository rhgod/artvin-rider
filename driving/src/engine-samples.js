// Gerçek kayıtlardan motor sesi: her biri sabit devirli döngüler hep birlikte çalar, devre en yakın ikisi duyulur.
// Gaz, hem sesi hem de tizleri açar. Kayıtların kaynakları: driving/docs/ses-kaynaklari.md
import { LOOPS } from './engine-loops.js';
import golf from './ses/golf.mp3?url';
import p2008 from './ses/p2008.mp3?url';
import crv from './ses/crv.mp3?url';

const URLS = { golf, p2008, crv };

export function createSamples(ctx, out) {
  const buffers = {}, tone = ctx.createBiquadFilter(), body = ctx.createGain(), wobble = ctx.createOscillator(), depth = ctx.createGain();
  tone.type = 'lowpass'; tone.frequency.value = 1200; tone.Q.value = 0.5; body.gain.value = 0.5; depth.gain.value = 0;
  body.connect(tone).connect(out); wobble.connect(depth).connect(body.gain); wobble.start();
  let car = null, voices = [], load = 0, last = 0;
  const set = (p, v, t) => p.setTargetAtTime(v, ctx.currentTime, t);

  async function setCar(id) {
    car = id;
    try { buffers[id] ??= ctx.decodeAudioData(await (await fetch(URLS[id])).arrayBuffer()); } catch (e) { console.warn('Motor kaydı yüklenemedi:', e?.message); return; }
    let buffer; try { buffer = await buffers[id]; } catch (e) { console.warn('Motor kaydı çözülemedi:', e?.message); return; }
    if (car !== id) return;
    for (const v of voices) { set(v.gain.gain, 0, 0.03); v.src.stop(ctx.currentTime + 0.2); }
    voices = LOOPS[id].map((l) => {
      const src = ctx.createBufferSource(), gain = ctx.createGain(); gain.gain.value = 0;
      src.buffer = buffer; src.loop = true; src.loopStart = l.start; src.loopEnd = l.end; src.connect(gain).connect(body); src.start(0, l.start);
      return { hz: l.hz, level: l.gain, src, gain };
    });
    voices.id = id;
  }

  return {
    setCar,
    get ready() { return voices.length > 0 && voices.id === car; },
    update(rpm, cylinders, throttle, on) {
      const now = ctx.currentTime, dt = Math.min(0.1, now - last); last = now;
      load += (throttle - load) * (1 - Math.exp(-dt / (throttle > load ? 0.08 : 0.18))); // klavyede gaz aç kapa olsa da yumuşak geçer
      if (!voices.length) return;
      const hz = (rpm * cylinders) / 120, rev = Math.min(1, rpm / 6000);
      let i = voices.findIndex((v) => v.hz > hz); if (i < 0) i = voices.length;
      const a = voices[i - 1], b = voices[i], k = a && b ? Math.log(hz / a.hz) / Math.log(b.hz / a.hz) : a ? 0 : 1, s = Math.min(1, Math.max(0, (k - 0.25) / 0.5)); // ortada kısa geçiş
      for (const v of voices) {
        const g = !on ? 0 : v === a ? Math.cos((s * Math.PI) / 2) : v === b ? Math.sin((s * Math.PI) / 2) : 0;
        set(v.gain.gain, g * v.level, 0.04); set(v.src.playbackRate, Math.min(2, Math.max(0.5, hz / v.hz)), 0.02);
      }
      const level = (0.42 + 0.58 * load) * (0.7 + 0.5 * rev);
      set(body.gain, 1.15 * level, 0.04); set(tone.frequency, 900 + 1500 * rev + 5200 * load, 0.05);
      // Üç silindirin ritmi: her çevrimde hafif inip çıkma
      set(wobble.frequency, hz / 3, 0.03); set(depth.gain, cylinders === 3 ? 0.16 * level : 0, 0.1);
    },
  };
}
