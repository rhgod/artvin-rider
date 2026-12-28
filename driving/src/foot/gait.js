// Karakterin hareketleri: adım, koşu, zıplama, iniş, yüzme, oturma. Hazır animasyon yok; hepsi her karede hesaplanır.
// Adımda önce ayağın yeri bulunur, bacak ona göre bükülür: yere basan ayak gövdeyle aynı hızda geriye gider, yerde kaymaz.
const TAU = Math.PI * 2, HEEL = -0.06, BALL = 0.1; // topuk ve ayak ucu yastığı, bileğe göre (m)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Bir adım döngüsünün ölçüleri. run: 0 yürüme, 1 koşu */
export function strideOf(speed, run) {
  const length = mix(0.62 + 0.45 * Math.min(speed, 2.6), 2.55, run); // iki adımda alınan yol
  return { length, duty: mix(0.6, 0.34, run) }; // duty: ayağın yerde kaldığı pay
}

/** Ayağın döngüdeki yeri. u: 0 topuk basar … duty: ayak kalkar … 1. z: bileğin öne uzaklığı, y: yerden yüksekliği, pitch > 0: ayak ucu aşağı */
export function footAt(u, { length, duty }, run, ankle = 0.08) {
  const reach = duty * length / 2, middle = mix(0.02, -0.06, run), front = middle + reach, back = middle - reach;
  const strike = mix(-0.32, -0.08, run), push = mix(0.62, 0.95, run);
  let z, pitch, lift = 0;
  if (u < duty) {
    const s = u / duty; z = front - u * length;
    pitch = s < 0.16 ? strike * (1 - smooth(0, 0.16, s)) : push * smooth(mix(0.55, 0.42, run), 1.12, s);
  } else {
    // Havada öne gelir; iki uçta hızı yerdekiyle uyuşur, bu yüzden bacak basmadan hemen önce geri çekilir
    const s = (u - duty) / (1 - duty), m = -length * (1 - duty) * mix(0.75, 0.5, run), s2 = s * s, s3 = s2 * s;
    z = (2 * s3 - 3 * s2 + 1) * back + (s3 - 2 * s2 + s) * m + (3 * s2 - 2 * s3) * front + (s3 - s2) * m;
    const off = push * smooth(mix(0.55, 0.42, run), 1.12, 1);
    pitch = mix(mix(off, mix(0.5, 1.15, run), smooth(0, 0.3, s)), strike, smooth(0.3, mix(0.85, 0.95, run), s));
    lift = mix(0.055, 0.36, run) * Math.sin(Math.PI * s ** mix(0.8, 0.72, run)) ** mix(1, 1.25, run);
  }
  const pivot = pitch > 0 ? BALL : HEEL, c = Math.cos(pitch), n = Math.sin(pitch); // ayak ucu ya da topuk çevresinde döner
  return { z: z + pivot + ankle * n - pivot * c, y: ankle * c + pivot * n + lift, pitch };
}

/**
 * state: speed yerdeki hız (m/sn), grounded, swimming, vy düşey hız, slope yürünen yöndeki eğim (tanjant), tilt soldaki eğim, sit 0..1 koltukta.
 * Dönüş: bu karede bir ayak yere bastıysa true.
 */
export function createGait({ root, lean, hips, waist, neck, arm, leg }, { HIP, THIGH, SHIN, ANKLE }) {
  const LEG = THIGH + SHIN - 0.004;
  let phase = 0, speed = 0, go = 0, run = 0, air = 0, swim = 0, crawl = 0, sit = 0, t = 0, rise = 0, slope = 0, tilt = 0;
  let turn = 0, push = 0, facing = null, before = 0, dip = 0, dipV = 0, wasAir = false, fell = 0, height = HIP - 0.01;
  return (dt, { speed: v = 0, grounded = true, swimming = false, vy = 0, slope: sl = 0, tilt: ti = 0, sit: seat = 0 } = {}) => {
    if (!(dt > 0)) return false;
    t += dt; speed = ease(speed, v, 16, dt);
    const flying = !grounded && !swimming;
    go = ease(go, smooth(0.08, 0.7, v), v > speed ? 12 : 9, dt); run = ease(run, smooth(2.9, 4.6, v), 8, dt);
    air = ease(air, flying ? 1 : 0, flying ? 14 : 18, dt); swim = ease(swim, swimming ? 1 : 0, 5, dt); crawl = ease(crawl, swimming ? smooth(0.3, 1, v) : 0, 3.5, dt);
    sit = seat; rise = ease(rise, clamp(vy / 5, -1.6, 1), 14, dt); slope = ease(slope, clamp(sl, -0.7, 0.7), 9, dt); tilt = ease(tilt, clamp(ti, -0.5, 0.5), 9, dt);
    // Dönüşe ve hızlanmaya yatma
    const yaw = root.rotation.y; facing ??= yaw; const rate = wrap(yaw - facing) / dt; facing = yaw;
    turn = ease(turn, clamp(Math.abs(rate) > 30 ? 0 : rate, -7, 7), 9, dt); push = ease(push, clamp((v - before) / dt, -14, 14), 7, dt); before = v;
    // İnişte dizler çöker, sonra toparlanır
    if (flying) { wasAir = true; fell = Math.min(fell, vy); } else { if (wasAir && grounded && !swimming) dipV -= clamp(-fell * 0.5, 0, 4.2); wasAir = false; fell = 0; }
    for (let k = 0; k < 2; k++) { dipV += (-190 * dip - 21 * dipV) * dt / 2; dip = clamp(dip + dipV * dt / 2, -0.3, 0.05); }

    const land = (1 - air) * (1 - swim) * (1 - sit), w = go * land, idle = (1 - go) * land, step = strideOf(speed, run);
    const old = phase; phase += (speed / step.length) * dt;
    const breath = Math.sin(t * 1.7), sway = Math.sin(t * 0.52) * smooth(0.1, 0.8, Math.abs(Math.sin(t * 0.52))) * idle; // dururken ağırlık bir bacaktan ötekine geçer

    // 1. Ayakların yeri
    const feet = leg.map((l) => {
      const u = (((phase + (l.s > 0 ? 0 : 0.5)) % 1) + 1) % 1, f = footAt(u, step, run, ANKLE), rest = l.s > 0 ? 0.035 : -0.045;
      const z = mix(rest, f.z, go), x = l.s * mix(0.105, mix(0.062, 0.03, run), go);
      return { u, z, x, y: mix(ANKLE, f.y, go) + z * slope * land + x * tilt * land, pitch: mix(0, f.pitch, go) - Math.atan(slope) * land, down: u < step.duty };
    });
    // 2. Kalça: basan bacak yetişecek kadar alçak. Yürürken basan bacağın üstünden aşar, koşarken yaylanır.
    const beat = phase * 2 * TAU, bounce = Math.cos(beat - (step.duty + 0.5) * TAU); // koşuda iki basış arasında en yüksek
    let want = mix(HIP - 0.003 - Math.abs(sway) * 0.006, mix(HIP - 0.03 - 0.01 * Math.cos(beat), HIP - 0.055 + 0.034 * bounce, run), go);
    for (const f of feet) if (f.down || go < 0.5) want = Math.min(want, f.y + Math.sqrt(Math.max(0.2, LEG * LEG - f.z * f.z)) + run * 0.02);
    height = ease(height, want, 40, dt);
    const crouch = dip * land, H = height + crouch;
    const roll = Math.sin(phase * TAU) * mix(0.045, 0.03, run) * w + sway * 0.05, twist = Math.cos(phase * TAU) * mix(0.1, 0.16, run) * w; // önde olan bacağın kalçası öne
    const shift = Math.sin(phase * TAU) * mix(0.022, 0.01, run) * w + sway * 0.035;

    // Bütün gövde ayakların çevresinde yatar
    lean.rotation.set(clamp(push * 0.011, -0.13, 0.1) * w, 0, clamp(-turn * speed * 0.011, -0.24, 0.24) * w);
    const prone = swim * crawl, kick = t * 13;
    hips.position.set(shift, mix(mix(mix(H, HIP - 0.02, air), mix(HIP + 0.015 * breath, 1.02 + 0.015 * breath, crawl), swim), 0.5, sit), -crouch * 0.25 - 0.25 * prone);
    hips.rotation.set(1.28 * prone, -twist + 0.05 * Math.sin(kick * 0.27) * prone, -roll + Math.sin(phase * TAU) * 0.22 * prone);

    // 3. Bacaklar
    for (const [i, l] of leg.entries()) {
      const f = feet[i], y = H - f.y, d = clamp(Math.hypot(y, f.z), 0.3, LEG), side = l.s > 0 ? 1 : -1;
      let kn = 2 * Math.acos(clamp(d / (THIGH + SHIN), 0, 1)), th = Math.atan2(f.z + crouch * 0.25, y) + kn / 2, ft = f.pitch + th - kn;
      // Havada: çıkarken bir diz yukarı çekilir, inerken bacaklar yere uzanır
      const up = clamp(rise * 0.8 + 0.35, 0, 1), ahead = Math.cos(f.u * TAU) * go;
      const aTh = mix(0.2 + 0.18 * side, 0.45 + 0.42 * (go > 0.3 ? ahead : side), up), aKn = mix(0.32 + 0.1 * side, 0.95 + 0.25 * side, up), aFt = mix(-0.02, 0.5, up);
      // Suda: dururken su çiğner, yüzerken kısa kısa ayak çırpar
      const tread = Math.sin(t * 3.6 + (side > 0 ? 0 : Math.PI)), flutter = Math.sin(kick + (side > 0 ? 0 : Math.PI));
      const sTh = mix(0.5 + 0.35 * tread, -0.04 + 0.24 * flutter, crawl), sKn = mix(0.8 - 0.45 * tread, 0.2 - 0.17 * flutter, crawl), sFt = mix(0.4, 0.75, crawl);
      th = mix(mix(mix(th, aTh, air), sTh, swim), 1.42, sit); kn = mix(mix(mix(kn, aKn, air), sKn, swim), 1.25, sit); ft = mix(mix(mix(ft, aFt, air), sFt, swim), -0.1, sit);
      const splay = Math.atan2(f.x - 0.082 * l.s - shift, 0.85) * land + 0.05 * l.s * (1 - land);
      l.up.rotation.set(-th, twist * 0.9 + 0.09 * l.s * idle, splay + (roll - 0) * land); l.low.rotation.x = kn; l.foot.rotation.set(ft, 0.06 * l.s * idle, -splay * 0.8);
    }

    // 4. Gövde: omuzlar kalçanın tersine döner, baş ileri bakmayı sürdürür
    const bodyLean = (0.035 + run * 0.17 + Math.abs(crouch) * 1.5 + slope * 0.22) * land + (0.09 - 0.12 * rise) * air + mix(0.1, -0.1, crawl) * swim - 0.12 * sit;
    const counter = twist * mix(2.1, 2.3, run), stroke = t * 5.2, reachRoll = Math.sin(stroke) * 0.3 * prone;
    waist.rotation.set(bodyLean + 0.02 * Math.cos(beat) * run * w, counter + reachRoll * 0.4, roll * 1.3 + reachRoll * 0.2 - sway * 0.06); waist.scale.set(1, 1, 1 + (breath * 0.5 + 0.5) * mix(0.013, 0.02, run));
    const glance = Math.sin(t * 0.43) * 0.42 * smooth(0.1, 0.9, Math.sin(t * 0.19)) * idle;
    neck.rotation.set(-bodyLean * 0.75 + breath * 0.012 * idle - 0.95 * prone + 0.12 * clamp(-rise, 0, 1) * air, twist - counter + glance + clamp(turn * 0.05, -0.3, 0.3) * w, -roll * 0.4);

    // 5. Kollar: karşı bacakla birlikte sallanır, dirsek öne gelirken biraz daha bükülür
    for (const r of arm) {
      const u = (phase + (r.s > 0 ? 0 : 0.5)) * TAU, f = -Math.cos(u - 0.22), late = -Math.cos(u - 0.75), forward = Math.max(0, late);
      const side = r.s, panic = Math.sin(t * 15 + side) * clamp(-rise - 0.9, 0, 0.7);
      const wUp = f * mix(0.36, 0.62, run) - 0.1 * run + mix(0.02, 0, run), wFore = mix(0.2 + 0.26 * forward, 1.5 + 0.28 * late, run), wOut = mix(0.075, 0.13, run);
      const iUp = 0.02 + 0.015 * breath + 0.03 * side, iFore = 0.2 + 0.03 * breath, iOut = 0.085 + 0.012 * breath;
      const aUp = mix(-0.15, 0.55, clamp(rise, 0, 1)) + panic, aOut = mix(0.75, 0.38, clamp(rise, 0, 1)) + Math.abs(crouch), aFore = 0.6;
      // Kulaç: kol önde suya girer, gövdenin altından çeker, dirsek kırılıp sudan çıkar
      const c = stroke + (side > 0 ? 0 : Math.PI), scull = Math.sin(t * 3.6), over = Math.max(0, Math.sin(c));
      const cUp = Math.PI - 0.25 - ((((c + Math.PI / 2) / TAU) % 1 + 1) % 1) * TAU, sUp = mix(0.95 + 0.1 * scull, 0, crawl), sOut = mix(0.65 + 0.35 * scull, 0.12 + 0.35 * over, crawl), sFore = mix(0.75, 0.2 + 0.9 * over, crawl);
      const upX = mix(mix(mix(iUp, wUp, go), aUp, air) + clamp(-crouch, 0, 0.3) * -1.2, sUp, swim), out = mix(mix(mix(iOut, wOut, go), aOut, air) + clamp(-crouch, 0, 0.3) * 1.6, sOut, swim), fore = mix(mix(mix(iFore, wFore, go), aFore, air), sFore, swim);
      r.up.rotation.set(-mix(upX, 0.85, sit) - cUp * prone, -side * 0.12 * run * w, side * mix(out, 0.1, sit));
      r.fore.rotation.set(-mix(fore, 0.75, sit), -side * mix(0.12, 0.45, run) * land, -side * 0.04);
    }
    return w > 0.45 && Math.floor(old * 2) !== Math.floor(phase * 2);
  };
}
