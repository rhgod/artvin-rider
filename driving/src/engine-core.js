// Motor sesi çekirdeği. Her silindir ateşlemesi kısa bir basınç darbesi üretir; darbeler egzoz borularının
// sabit yankılarından geçer. Yöntem: "Pulse-Train-Resonator" (2026); kod özgündür.
// Ekransız çalışır: hem ses iş parçacığı hem de ölçüm aracı (tools/sound-check.mjs) kullanır.
const TAU = 2 * Math.PI;

export const VOICES = {
  golf: { cylinders: 4, trim: [1.08, 0.92, 1.05, 0.95], offset: [0, 0.004, -0.003, 0.002], pipes: [5.1, 6.3, 7.7], bright: 1, intake: 0.5, whistle: 0.012, tick: 0.05 },
  p2008: { cylinders: 3, trim: [1.1, 0.9, 1.03], offset: [0, 0.005, -0.004], pipes: [4.3, 5.9, 7.1], bright: 1.15, intake: 0.7, whistle: 0.016, tick: 0.07 },
  crv: { cylinders: 4, trim: [1.06, 0.93, 1.05, 0.96], offset: [0, 0.003, -0.003, 0.002], pipes: [6.1, 7.6, 9.2], bright: 0.85, intake: 0.9, whistle: 0, tick: 0.04 },
};

export class EngineCore {
  constructor(voice, fs) {
    this.v = voice; this.fs = fs;
    this.lines = voice.pipes.map((ms) => ({ b: new Float32Array(4096), d: Math.round((ms * fs) / 1000), lp: 0 }));
    this.jit = new Float32Array(voice.cylinders).fill(1);
    this.ph = 0; this.w = 0; this.lp = 0; this.dc = 0; this.nz = 0; this.in1 = 0; this.in2 = 0; this.wh = 0; this.tk = 0; this.slow = 0; this.pre = 0;
    this.rpm = 800; this.load = 0; this.cut = 0;
  }

  /** out: Float32Array. rpm devir, load 0..1 gaz, cut 0..1 vites kesintisi */
  render(out, rpm, load, cut) {
    const { fs, lines, v } = this, N = v.cylinders, sm = 1 - Math.exp(-1 / (0.02 * fs));
    for (let s = 0; s < out.length; s++) {
      // Rölantide hafif düzensizlik
      this.slow += 0.00006 * (Math.random() * 2 - 1 - this.slow);
      this.rpm += sm * (rpm * (1 + this.slow * 0.9 * Math.max(0, 1.6 - rpm / 900)) - this.rpm);
      this.load += sm * (load - this.load); this.cut += sm * (cut - this.cut);
      const L = this.load, inc = this.rpm / 120 / fs;
      this.ph += inc; if (this.ph >= 1) this.ph -= 1;
      const white = Math.random() * 2 - 1;
      this.nz += 0.3 * (white - this.nz);
      let x = 0;
      for (let c = 0; c < N; c++) {
        let q = this.ph + c / N + v.offset[c]; q -= Math.floor(q);
        if (q < inc) { this.jit[c] = 1 + (Math.random() - 0.5) * (0.16 - 0.12 * L); this.tk = 1; }
        const u = (q * N) / 1.15; // darbe, ateşleme aralığının biraz üstünde sürer
        if (u < 1) {
          const e = (1 - Math.exp(-(10 + 30 * L) * u)) * Math.exp(-(5 - 1.5 * L) * u);
          x += v.trim[c] * this.jit[c] * e * (Math.sin(TAU * Math.pow(u, 0.62)) + (0.05 + 0.13 * L) * this.nz);
        }
      }
      x *= (0.32 + 0.68 * L) * (1 - this.cut);
      let y = 0.4 * x;
      for (const l of lines) { l.lp += 0.35 * (l.b[(this.w - l.d) & 4095] - l.lp); const k = x - 0.55 * l.lp; l.b[this.w & 4095] = k; y += 0.2 * k; }
      this.w++;
      // Küçük hoparlörde de duyulsun: üst mertebeleri öne çıkar
      const edge = y - this.pre; this.pre += 0.045 * edge; y = y * 0.55 + edge * (0.9 + 0.9 * L);
      // Emme sesi: ateşlemeyle nefes alan orta bant hava
      const rev = Math.min(1, this.rpm / 6000), breath = 0.5 + 0.5 * Math.sin(TAU * this.ph * N);
      this.in1 += 0.12 * (white * breath - this.in1); this.in2 += 0.02 * (this.in1 - this.in2);
      y += (this.in1 - this.in2) * v.intake * L * rev * 0.5;
      this.lp += (1 - Math.exp((-TAU * (750 + 2600 * L) * v.bright) / fs)) * (y - this.lp);
      this.dc += 0.0013 * (this.lp - this.dc);
      // Supap tıkırtısı ve turbo ıslığı, filtrenin dışında ve çok kısık
      this.tk *= 1 - 900 / fs; this.wh += (TAU * (2600 + 5200 * rev)) / fs; if (this.wh > TAU) this.wh -= TAU;
      out[s] = Math.tanh(1.5 * (this.lp - this.dc) + white * this.tk * v.tick * (0.35 + 0.65 * rev) + Math.sin(this.wh) * v.whistle * L * L * rev);
    }
  }
}
