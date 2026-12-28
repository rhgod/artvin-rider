// Motor sesi çekirdeği: küçük bir gaz modeli. Her silindirde basınç, emme, yanma ve egzoz supabı hesaplanır;
// supaptan çıkan gaz egzoz borularında gidip gelen dalgalar olarak yürür ve susturucudan dışarı çıkar.
// Ekransız çalışır: hem ses iş parçacığı hem de ölçüm aracı (tools/sound-check.mjs) kullanır.
const TAU = 2 * Math.PI, SIZE = 2048, MASK = SIZE - 1;

/** runners: her silindirin manifold borusu (ms), pipe: ana boru, muffler: susturucu odaları, block: gövde çınlamaları (Hz) */
export const VOICES = {
  golf: { cylinders: 4, runners: [0.92, 1.18, 1.05, 1.34], pipe: 4.1, muffler: [1.7, 2.6, 3.9], block: [410, 980, 1850], intake: 4.6, damp: 0.5, turbo: 1, gain: 1 },
  p2008: { cylinders: 3, runners: [0.85, 1.2, 1.02], pipe: 3.7, muffler: [1.5, 2.3, 3.3], block: [360, 1120, 2150], intake: 3.9, damp: 0.56, turbo: 1, gain: 1 },
  crv: { cylinders: 4, runners: [1.3, 1.62, 1.45, 1.8], pipe: 5.2, muffler: [2.1, 3.2, 4.7], block: [340, 820, 1500], intake: 5.8, damp: 0.44, turbo: 0, gain: 1 },
};
/** Aynı motorun iki farklı yerden duyuluşu */
export const TONES = {
  kabin: { tail: 0.7, intake: 0.4, block: 1.6, hiss: 0.7, edge: 1.2, bass: 0.9, low: 2400, gain: 1 },
  egzoz: { tail: 1, intake: 0.5, block: 0.8, hiss: 1.6, edge: 2.2, bass: 0.4, low: 7500, gain: 1 },
};

class Pipe { // tek yönlü gecikme, sonunda sıcak borunun tiz kaybı
  constructor(ms, fs, damp) { this.b = new Float32Array(SIZE); this.d = (ms * fs) / 1000; this.i = Math.floor(this.d); this.f = this.d - this.i; this.a = damp; this.z = 0; }
  read(w) { const x = this.b[(w - this.i) & MASK], y = this.b[(w - this.i - 1) & MASK]; this.z += this.a * (x + (y - x) * this.f - this.z); return this.z; }
  write(w, v) { this.b[w & MASK] = v; }
}
class Ring { // çınlayan gövde parçası
  constructor(hz, fs, q) { const r = Math.exp((-Math.PI * hz) / q / fs); this.a = 2 * r * Math.cos((TAU * hz) / fs); this.c = -r * r; this.g = 1 - r; this.y = 0; this.p = 0; }
  run(x) { const y = this.g * x + this.a * this.y + this.c * this.p; this.p = this.y; this.y = y; return y; }
}
/** Supap: a..b arasında yumuşak açılıp kapanır */
const valve = (x, a, b) => { const u = (x - a) / (b - a); return u <= 0 || u >= 1 ? 0 : Math.min(1, 2.6 * Math.sin(Math.PI * u)); };

export class EngineCore {
  constructor(voice, fs, tone = TONES.kabin) {
    this.v = voice; this.fs = fs; this.tone = tone; const N = voice.cylinders, k = 0.55 + voice.damp * 0.5;
    this.cyl = Array.from({ length: N }, (_, i) => ({ P: 1, V: 1, burn: 1, trim: 1 + 0.07 * Math.sin(i * 2.4 + 1), out: new Pipe(voice.runners[i], fs, k), back: new Pipe(voice.runners[i], fs, k) }));
    this.main = new Pipe(voice.pipe, fs, k); this.mainBack = new Pipe(voice.pipe, fs, k);
    this.box = voice.muffler.map((ms) => new Pipe(ms, fs, voice.damp)); this.air = new Pipe(voice.intake, fs, 0.5);
    this.rings = voice.block.map((hz, i) => new Ring(hz, fs, 5 + i * 2));
    this.ph = 0; this.w = 0; this.rpm = 800; this.load = 0; this.cut = 0; this.slow = 0; this.last = 0; this.dc = 0; this.lp = 0; this.lp2 = 0; this.hiss = 0; this.hiss2 = 0; this.whistle = 0; this.spool = 0; this.sub = 0; this.puff = 0; this.snap = new Pipe(voice.pipe * 0.31, fs, 0.8); this.level = 0.2;
  }

  /** out: Float32Array. rpm devir, load 0..1 gaz, cut 0..1 vites kesintisi */
  render(out, rpm, load, cut) {
    const { fs, v, cyl, tone } = this, N = v.cylinders, sm = 1 - Math.exp(-1 / (0.02 * fs)), up = 1 - Math.exp(-1 / (0.07 * fs)), down = 1 - Math.exp(-1 / (0.16 * fs));
    const flow = 1500 / fs, cLow = 1 - Math.exp((-TAU * tone.low) / fs), share = 2 / (N + 1);
    for (let s = 0; s < out.length; s++) {
      this.slow += 0.00008 * (Math.random() * 2 - 1 - this.slow);
      this.rpm += sm * (rpm * (1 + this.slow * 0.8 * Math.max(0.05, 1.6 - rpm / 900)) - this.rpm);
      const want = load * (1 - cut); this.load += (want > this.load ? up : down) * (want - this.load); // klavyede gaz aç kapa olsa da ses yumuşak geçer
      const L = this.load, inc = this.rpm / 120 / fs, w = this.w++, man = 0.34 + 0.66 * L; // manifold basıncı
      this.ph += inc; if (this.ph >= 1) this.ph -= 1;
      const white = Math.random() * 2 - 1;

      // Manifoldun birleştiği yer
      const fromMain = this.mainBack.read(w); let sum = fromMain, breathe = 0, knock = 0, puff = 0; const arrive = this.arrive ??= new Float32Array(N);
      for (let c = 0; c < N; c++) { arrive[c] = cyl[c].out.read(w); sum += arrive[c]; }
      const joint = share * sum; this.main.write(w, joint - fromMain);
      for (let c = 0; c < N; c++) {
        const y = cyl[c]; let x = this.ph + c / N; if (x >= 1) x -= 1;
        y.back.write(w, joint - arrive[c]); const back = y.back.read(w);
        const V = 0.11 + 0.5 * (1 - Math.cos(2 * TAU * x)); y.P *= Math.exp(1.33 * Math.log(y.V / V)); y.V = V; // sıkışma ve genişleme
        const inlet = valve(x, -0.02, 0.29) || valve(x - 1, -0.02, 0.29);
        if (inlet) { const q = inlet * flow * (man - y.P); y.P += q / V; breathe += q; }
        if (x > 0.495 && x < 0.56) { // yanma: her çevrim biraz farklı
          if (x - inc <= 0.495) y.burn = y.trim * (1 + (Math.random() - 0.5) * (0.3 - 0.2 * L));
          const heat = (inc / 0.065) * (1 - Math.cos((TAU * (x - 0.495)) / 0.065)) * man * 3.4 * y.burn; y.P += heat / V; knock += heat;
        }
        const open = valve(x, 0.63, 1.03) || valve(x + 1, 0.63, 1.03); let q = 0;
        if (open) { q = open * flow * (y.P - 1 - 2 * back); q = Math.max(-0.2, Math.min(q, y.P * V * 0.2)); y.P -= q / V; puff += q; }
        y.out.write(w, back * (open ? 0.75 : 0.93) + q * 4.5);
      }

      // Ana boru, susturucu ve ağız
      const inBox = this.main.read(w); let m = 0; for (const b of this.box) { const r = b.read(w); b.write(w, inBox - 0.42 * r); m += r; } m /= this.box.length;
      this.mainBack.write(w, -0.5 * m - 0.12 * inBox);
      const raw = 0.8 * inBox + 0.5 * m, mouth = raw + 0.9 * raw * Math.abs(raw), change = mouth - this.last; this.last = mouth; // yüksek basınçlı dalganın önü dikleşir
      this.hiss += 0.35 * (white - this.hiss); this.hiss2 += 0.03 * (this.hiss - this.hiss2);
      // Ateşlemenin keskin önü: borunun yutmadığı tiz kısım, türbülansla birlikte
      const jump = puff - this.puff; this.puff += 0.25 * jump; const snap = this.snap.read(w); this.snap.write(w, jump - 0.45 * snap);
      const tail = (jump + 0.7 * snap) * (26 + 16 * white) * tone.edge + mouth * 0.9 + change * 14 * tone.edge + (this.hiss - this.hiss2) * Math.abs(mouth) * 1.1 * tone.hiss;
      // Emme ve motor bloğu
      const air = this.air.read(w); this.air.write(w, breathe * 6 - 0.6 * air);
      let ring = 0; const hit = knock * (9 + 5 * white); for (const r of this.rings) ring += r.run(hit);
      this.sub += 0.02 * (mouth - this.sub); // 150 Hz altı: gövde titreşimi
      let y = tail * tone.tail + this.sub * 2 * tone.bass + air * (0.5 + 0.35 * white) * tone.intake + ring * tone.block * 0.8;
      this.dc += 0.0022 * (y - this.dc); y -= this.dc;
      this.lp += cLow * (y - this.lp); this.lp2 += cLow * (this.lp - this.lp2);
      // Yavaş ses düzeyi dengesi: devir ve gazla artar ama kulağı yormaz
      this.level += 0.00006 * (Math.abs(this.lp2) - this.level);
      const goal = (0.05 + 0.1 * L) * (0.72 + 0.5 * Math.min(1, this.rpm / 6000)), rev = Math.min(1, this.rpm / 6000);
      this.spool += ((L * rev) - this.spool) / (0.5 * fs); this.whistle += (TAU * (1900 + 4800 * this.spool)) / fs; if (this.whistle > TAU) this.whistle -= TAU;
      const z = (this.lp2 / Math.max(0.004, this.level)) * goal * tone.gain * v.gain + Math.sin(this.whistle) * this.spool * this.spool * 0.006 * v.turbo;
      out[s] = z / (1 + 0.45 * Math.abs(z));
    }
  }
}
