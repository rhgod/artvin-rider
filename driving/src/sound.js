// Dosyasız, basit motor ve lastik sesi.
export function createSound() {
  let ctx, osc, sub, engine, filter, skid, master, muted = false;
  return {
    start() {
      if (ctx) return ctx.resume();
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
      engine = ctx.createGain(); engine.gain.value = 0;
      filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 400;
      osc = ctx.createOscillator(); osc.type = 'sawtooth'; sub = ctx.createOscillator(); sub.type = 'square';
      osc.connect(filter); sub.connect(filter); filter.connect(engine).connect(master);
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
      const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 1100; band.Q.value = 1.6;
      skid = ctx.createGain(); skid.gain.value = 0;
      noise.connect(band).connect(skid).connect(master);
      osc.start(); sub.start(); noise.start();
    },
    toggle() { muted = !muted; if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02); return muted; },
    update(speed, throttle, slip) {
      if (!ctx) return;
      const kmh = Math.abs(speed) * 3.6, gears = [0, 28, 52, 82, 118, 170];
      let g = 0; while (g < 4 && kmh > gears[g + 1]) g++;
      const rev = 0.25 + 0.75 * ((kmh - gears[g] * 0.55) / (gears[g + 1] - gears[g] * 0.55));
      const hz = 42 + rev * 95, t = ctx.currentTime;
      osc.frequency.setTargetAtTime(hz, t, 0.06); sub.frequency.setTargetAtTime(hz / 2, t, 0.06);
      filter.frequency.setTargetAtTime(280 + rev * 500 + throttle * 600, t, 0.08);
      engine.gain.setTargetAtTime(0.07 + throttle * 0.1, t, 0.08);
      skid.gain.setTargetAtTime(slip * 0.22, t, 0.05);
    },
  };
}
