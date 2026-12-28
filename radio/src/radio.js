// 8-bit radyo: şarkıları Web Audio ile anlık üretir, ses dosyası kullanmaz.
// Kullanım: const radio = createRadio({ ctx, out: birGainNode, songs }); radio.play();
import { hz } from './notation.js';

const LEVEL = 0.95; // ses açıkken bile toplam tepe 1'i aşmasın
const VOICES = { // duty: kare dalganın doluluk oranı
  lead: { duty: 0.25, gain: 0.34, hold: 0.7, vibrato: true },
  second: { duty: 0.125, gain: 0.17, hold: 0.6 },
  high: { duty: 0.5, gain: 0.12, hold: 0.4 },
  bass: { duty: 0, gain: 0.25, hold: 0.8 }, // 0 = üçgen dalga
};
const DRUM_KIT = {
  dum: { gain: 0.42, length: 0.13 },
  tek: { gain: 0.16, length: 0.05, rate: 1, cut: 1800 },
  hat: { gain: 0.05, length: 0.025, rate: 1, cut: 6000 },
};

const kits = new WeakMap();
function kit(ctx) {
  if (kits.has(ctx)) return kits.get(ctx);
  const waves = {};
  for (const { duty } of Object.values(VOICES)) if (duty) {
    const real = new Float32Array(48), imag = new Float32Array(48);
    for (let n = 1; n < 48; n++) real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    waves[duty] = ctx.createPeriodicWave(real, imag, { disableNormalization: true });
  }
  // NES'teki gibi 15 bitlik kaydırmalı gürültü
  const noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate), d = noise.getChannelData(0);
  for (let i = 0, reg = 1, every = Math.max(1, Math.round(ctx.sampleRate / 16000)); i < d.length; i++) {
    if (i % every === 0) reg = (reg >> 1) | (((reg ^ (reg >> 1)) & 1) << 14);
    d[i] = reg & 1 ? 1 : -1;
  }
  const k = { waves, noise };
  kits.set(ctx, k);
  return k;
}

/** Bütün şarkıyı baştan zamanlar (çevrimdışı ölçüm ve dosyaya alma için). */
export const scheduleAll = (ctx, bus, song) => { for (const e of song.events) playEvent(ctx, bus, e, e.t * song.step, song.step); };

/** Tek bir olayı zamanlar; durdurulabilsin diye ses kaynağını döndürür. */
export function playEvent(ctx, bus, e, when, step) {
  const { waves, noise } = kit(ctx), amp = ctx.createGain(), g = amp.gain;
  g.value = 0; amp.connect(bus); // varsayılan 1 kalırsa her vuruşun başında çıtırtı olur
  let src, end;
  const drum = DRUM_KIT[e.voice];
  if (drum) {
    end = when + drum.length;
    g.setValueAtTime(LEVEL * drum.gain * e.vel, when); g.exponentialRampToValueAtTime(0.001, end);
    if (e.voice === 'dum') {
      src = ctx.createOscillator(); src.type = 'triangle';
      src.frequency.setValueAtTime(170, when); src.frequency.exponentialRampToValueAtTime(48, end);
      src.connect(amp);
    } else {
      const cut = ctx.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = drum.cut;
      src = ctx.createBufferSource(); src.buffer = noise; src.connect(cut).connect(amp);
    }
  } else {
    const v = VOICES[e.voice], peak = LEVEL * v.gain * e.vel, len = Math.max(0.03, e.d * step * 0.9);
    end = when + len;
    g.setValueAtTime(0, when); g.linearRampToValueAtTime(peak, when + 0.004);
    g.linearRampToValueAtTime(peak * v.hold, when + Math.min(0.09, len * 0.6));
    g.setValueAtTime(peak * v.hold, end - 0.01); g.linearRampToValueAtTime(0, end);
    src = ctx.createOscillator();
    if (v.duty) src.setPeriodicWave(waves[v.duty]); else src.type = 'triangle';
    src.frequency.value = hz(e.note);
    if (v.vibrato && e.d >= 3) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 6.5; depth.gain.setValueAtTime(0, when); depth.gain.linearRampToValueAtTime(14, end);
      lfo.connect(depth).connect(src.detune); lfo.start(when); lfo.stop(end);
    }
    src.connect(amp);
  }
  src.start(when); src.stop(end + 0.01);
  src.onended = () => amp.disconnect();
  return src;
}

export function createRadio({ ctx, out = ctx.destination, songs, volume = 0.6 }) {
  const AHEAD = 1.5; // sekme arka plandayken zamanlayıcı saniyede bire düşer
  const master = ctx.createGain(); master.gain.value = volume; master.connect(out);
  // Şarkı ya doğrudan ya da küçük araba hoparlörü süzgecinden geçer (bas ve en tizler kısılır)
  const clean = ctx.createGain(), small = ctx.createGain(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
  low.type = 'highpass'; low.frequency.value = 260; high.type = 'lowpass'; high.frequency.value = 4200;
  clean.connect(master); small.connect(low); low.connect(high); high.connect(master);
  small.gain.value = 0;
  const listeners = new Set();
  let index = 0, session = null, speaker = false;
  const state = () => ({ playing: !!session, index, song: songs[index], volume, speaker, time: session ? Math.max(0, ctx.currentTime - session.start) : 0 });
  const tell = () => { for (const f of listeners) f(state()); };

  function pump() {
    const s = session, song = songs[index], now = ctx.currentTime;
    // Sayfa donup geride kaldıysa kaçan notaları üst üste yığma, kaldığın yerden sür
    const due = song.events[s.next];
    if (due && s.start + due.t * song.step < now - 0.05) s.start = now + 0.05 - due.t * song.step;
    while (s.next < song.events.length) {
      const e = song.events[s.next], when = s.start + e.t * song.step;
      if (when > now + AHEAD) break;
      const src = playEvent(ctx, s.bus, e, Math.max(when, now), song.step);
      s.live.add(src); src.addEventListener('ended', () => s.live.delete(src));
      s.next++;
    }
    if (now >= s.start + song.length * song.step) api.next();
  }
  function end() {
    if (!session) return;
    const { bus, timer, live } = session, now = ctx.currentTime;
    clearInterval(timer); session = null;
    bus.gain.setValueAtTime(1, now); bus.gain.linearRampToValueAtTime(0, now + 0.03);
    for (const src of live) try { src.stop(now + 0.04); } catch { /* zaten bitti */ }
    setTimeout(() => bus.disconnect(), 200);
  }
  function begin() {
    const bus = ctx.createGain(); bus.connect(clean); bus.connect(small);
    session = { bus, start: ctx.currentTime + 0.08, next: 0, live: new Set(), timer: setInterval(pump, 100) };
    pump();
  }
  const api = {
    play() { if (!session) { ctx.resume?.(); begin(); tell(); } },
    stop() { if (session) { end(); tell(); } },
    toggle() { if (session) api.stop(); else api.play(); },
    select(i) { const on = !!session; end(); index = i % songs.length; if (on) begin(); tell(); },
    next() { api.select(index + 1); },
    setVolume(v) { volume = Math.min(1, Math.max(0, v)); master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02); tell(); },
    setSpeaker(on) { speaker = !!on; clean.gain.setTargetAtTime(speaker ? 0 : 1, ctx.currentTime, 0.02); small.gain.setTargetAtTime(speaker ? 1.3 : 0, ctx.currentTime, 0.02); tell(); },
    onChange(f) { listeners.add(f); f(state()); return () => listeners.delete(f); },
    get state() { return state(); },
  };
  return api;
}
