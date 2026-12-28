// Araç sesi: motor (AudioWorklet), lastik cayırtısı, yol, çakıl, toprak, rüzgâr ve darbe. Kayıt dosyası kullanılmaz.
import { createSamples } from './engine-samples.js';
import workletUrl from './engine.worklet.js?worker&url';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Döngüye uygun gürültü. fill(d, fs) diziyi doldurur; uçlar yumuşakça bağlanır. */
function loop(ctx, seconds, fill) {
  const n = Math.floor(seconds * ctx.sampleRate), fade = Math.floor(0.05 * ctx.sampleRate), raw = new Float32Array(n + fade);
  fill(raw, ctx.sampleRate);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = i < fade ? raw[i] * Math.sqrt(i / fade) + raw[n + i] * Math.sqrt(1 - i / fade) : raw[i];
  return buf;
}
const white = (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; };
/** Rastgele taş taneleri: kısa, sönen, dar bantlı vuruşlar */
const grains = (perSecond, lo, hi, ms) => (d, fs) => {
  for (let k = (d.length / fs) * perSecond; k > 0; k--) {
    const at = Math.floor(Math.random() * d.length), f = lo * (hi / lo) ** Math.random(), len = Math.floor((ms * (0.5 + Math.random()) * fs) / 1000), a = Math.random() ** 3;
    let p = 0; for (let i = 0; i < len && at + i < d.length; i++) { p += (2 * Math.PI * f) / fs; d[at + i] += a * Math.sin(p + Math.random() * 0.9) * Math.exp((-5 * i) / len); }
  }
};

/** Dışarıda duyulan kısa yankı: yol, bariyer ve yamaçtan dönen ses. İki kulak ayrı. */
function echo(ctx) {
  const n = Math.floor(0.45 * ctx.sampleRate), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; lp += (0.5 - 0.4 * (t / 0.45)) * ((Math.random() * 2 - 1) - lp); d[i] = t < 0.004 ? 0 : lp * Math.exp(-t * 14); } }
  return buf;
}

const CORE = { kabin: true, egzoz: true };

export function createSound(settings) {
  let ctx, master, voice = 'golf', tone = settings.value.tone, engine, fallback, out, out2, cabin, parts = null, bus = null, samples = null;
  const set = (param, value, time = 0.05) => param.setTargetAtTime(value, ctx.currentTime, time);

  function noise(to, buffer, type, freq, q) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; filter.type = type; filter.frequency.value = freq; filter.Q.value = q; gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(to); src.start(0, Math.random() * buffer.duration);
    return { src, filter, gain: gain.gain };
  }

  function build() {
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    comp.connect(master).connect(ctx.destination);
    cabin = ctx.createBiquadFilter(); cabin.type = 'lowpass'; cabin.frequency.value = 9000; cabin.Q.value = 0.4; cabin.connect(comp);
    bus = Object.fromEntries(['engine', 'road', 'effects', 'radio'].map((k) => [k, ctx.createGain()]));
    for (const k of ['engine', 'road', 'effects']) bus[k].connect(cabin);
    bus.radio.connect(master); // radyo, aracın içinden gelir; motorla birlikte kısılmaz
    const hall = ctx.createConvolver(), wet = ctx.createGain(); hall.buffer = echo(ctx); wet.gain.value = 0.3; bus.engine.connect(hall).connect(wet).connect(cabin);
    out = ctx.createGain(); out.gain.value = 0; out2 = ctx.createGain(); out2.gain.value = 0;
    const boom = ctx.createBiquadFilter(); boom.type = 'peaking'; boom.frequency.value = 95; boom.Q.value = 0.9; boom.gain.value = 0; out.connect(boom).connect(bus.engine); out2.connect(boom);
    const w = loop(ctx, 2.5, white), g = loop(ctx, 3, grains(900, 1500, 6000, 5)), mud = loop(ctx, 3, grains(160, 220, 1100, 14));
    // Cayırtı: birbirine yakın iki hafif bozuk ton + dar bant gürültü
    const squeal = ctx.createGain(); squeal.gain.value = 0; squeal.connect(bus.effects);
    const shape = ctx.createWaveShaper(), curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.2); shape.curve = curve; shape.connect(squeal);
    const tones = [1, 1.027].map((k) => { const o = ctx.createOscillator(), a = ctx.createGain(); a.gain.value = 0.35; o.type = 'triangle'; o.frequency.value = 800 * k; o.connect(a).connect(shape); o.start(); return { o, k }; });
    const wob = ctx.createBufferSource(), wobF = ctx.createBiquadFilter(), wobG = ctx.createGain(); wob.buffer = w; wob.loop = true; wobF.type = 'lowpass'; wobF.frequency.value = 22; wobG.gain.value = 900; wob.connect(wobF).connect(wobG); for (const t of tones) wobG.connect(t.o.detune); wob.start();
    parts = {
      boom, wet, squeal, tones, scrub: noise(bus.effects, w, 'bandpass', 900, 1.4),
      tyre: noise(bus.road, w, 'bandpass', 950, 0.7), rumble: noise(bus.road, w, 'lowpass', 140, 0.6), gravel: noise(bus.road, g, 'highpass', 900, 0.4), dirt: noise(bus.road, mud, 'lowpass', 1500, 0.4),
      wind: noise(bus.road, w, 'bandpass', 420, 0.5), hit: noise(bus.effects, w, 'lowpass', 180, 0.8),
    };
  }

  /** Ayar değerlerini uygular. Çubuk ortadayken kulağa yarı ses gibi gelsin diye karesi alınır. */
  function mix(v) {
    if (v.tone !== tone) { tone = v.tone; if (CORE[tone]) engine?.port.postMessage({ voice, tone }); }
    if (!bus) return;
    set(master.gain, v.mute ? 0 : 1.25 * v.master ** 2, 0.03);
    for (const k in bus) set(bus[k].gain, 2 * v[k] ** 2, 0.03);
  }
  settings.onChange(mix);

  async function startEngine() {
    const c = ctx;
    try {
      await c.audioWorklet.addModule(workletUrl);
      engine = new AudioWorkletNode(c, 'engine', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { voice, tone: CORE[tone] ? tone : 'kabin' } }); engine.connect(out);
    } catch (e) { // Çok eski tarayıcı: basit osilatör
      console.warn('Motor sesi basit kipte:', e?.message);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.connect(out);
      const osc = [1, 0.5].map((k) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.connect(f); o.start(); return { o, k }; }); fallback = { f, osc };
    }
  }

  return {
    start() {
      if (ctx) { ctx.resume(); return; }
      const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' }); ctx.resume(); build(); samples = createSamples(ctx, out2); samples.setCar(voice); mix(settings.value); startEngine();
      document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
    },
    /** Radyo buraya bağlanır: { ctx, input } ya da ses henüz başlamadıysa null */
    get radio() { return bus && { ctx, input: bus.radio }; },
    /** Ayak sesi gibi kısa sesler için */
    get effects() { return bus && { ctx, input: bus.effects }; },
    setCar(id) { voice = id; engine?.port.postMessage({ voice, tone: CORE[tone] ? tone : 'kabin' }); samples?.setCar(id); },
    /** Her karede. v: Vehicle, on: araç sürülüyor mu, inside: sürücü gözü, off: motor kapalı (arabadan inildi) */
    update(dt, v, on, inside, off = false) {
      if (!ctx || !parts) return;
      const p = parts, abs = Math.abs(v.speed), kmh = abs * 3.6, load = on ? v.throttle : 0;
      const cut = v.shift > 0.05 ? 0.85 : 0;
      if (engine) { const q = engine.parameters; set(q.get('rpm'), v.rpm, 0.015); set(q.get('load'), load, 0.03); set(q.get('cut'), cut, 0.015); }
      else if (fallback) { const n = v.setup.car.engine.cylinders; for (const { o, k } of fallback.osc) set(o.frequency, (n * v.rpm * k) / 120, 0.04); set(fallback.f.frequency, 350 + load * 1200); }
      const real = tone === 'kayit' && samples.ready, level = off ? 0 : on ? (inside ? 0.8 : 0.9) : 0.35;
      samples.update(v.rpm, v.setup.car.engine.cylinders, load * (1 - cut), real);
      set(out.gain, real ? 0 : level, 0.1); set(out2.gain, real ? level : 0, 0.1); set(p.boom.gain, inside ? 4 : 0, 0.1); set(p.wet.gain, inside ? 0.08 : 0.3, 0.1); set(cabin.frequency, inside ? 2200 : 9000, 0.1);

      // Zemin payları
      let hard = 0, loose = 0, soft = 0, rough = 0; const ground = v.grounded / 4;
      for (const w of v.wheels) if (w.grounded) { const s = w.surface; if (s === 'gravel') loose += 0.25; else if (s === 'dirt' || s === 'ground') soft += 0.25; else hard += 0.25; rough += (s === 'broken' ? 1 : s === 'dirt' || s === 'ground' ? 0.8 : s === 'town' ? 0.45 : s === 'gravel' ? 0.5 : 0.08) / 4; }
      const roll = 0.2 * (abs / 11.11) ** 1.3, go = clamp01(abs / 3);
      set(p.tyre.gain, Math.min(0.5, roll) * hard * 0.75); set(p.tyre.filter.frequency, 750 + kmh * 3);
      set(p.rumble.gain, Math.min(0.9, 0.06 * kmh ** 0.5) * rough * go * 1.1);
      set(p.gravel.gain, (Math.min(0.5, 0.05 + roll * 0.7) * go + v.skid * 0.35) * loose * 1.6); set(p.gravel.src.playbackRate, 0.7 + Math.min(0.7, abs / 28));
      set(p.dirt.gain, (Math.min(0.6, 0.08 + roll * 0.8) * go + v.skid * 0.3) * soft * 1.8); set(p.dirt.src.playbackRate, 0.6 + Math.min(0.7, abs / 25));
      const slip = v.skid * hard * ground * clamp01(abs / 4), f = 700 + 250 * slip;
      set(p.squeal.gain, slip * slip * 0.11, 0.04); set(p.scrub.gain, slip * 0.16, 0.04); for (const t of p.tones) set(t.o.frequency, f * t.k, 0.05);
      set(p.wind.gain, Math.min(0.35, 0.009 * Math.max(0, abs - 12)) * (inside ? 0.7 : 1), 0.1); set(p.wind.filter.frequency, 300 + kmh * 3);
      set(p.hit.gain, Math.min(0.9, v.impact * 0.9), v.impact > 0.1 ? 0.005 : 0.07);
    },
  };
}
