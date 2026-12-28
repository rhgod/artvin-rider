// Sürüş hissini belirleyen bütün değerler burada.
// Oyun içinde T tuşu ile açılan panelden de canlı değiştirilebilirler.
// Birimler: metre, saniye, kilogram, newton, derece.

/** Eğlenceli, arcade his: çok tutuş, kolay toparlanan kayma. */
export const FUN = {
  // Motor ve fren
  engineForce: 8200, // kalkıştaki itiş gücü (N)
  enginePower: 115000, // yüksek hızdaki güç sınırı (W)
  topSpeedKmh: 135,
  reverseSpeedKmh: 32,
  brakeForce: 13500,
  brakeFront: 0.6, // frenin ne kadarı önde (0-1)
  handbrakeForce: 5200,
  engineBraking: 700,
  driveRear: 1, // 1 = arkadan itiş, 0 = önden çekiş

  // Tutuş
  gripFront: 1.5,
  gripRear: 1.45,
  slidingGrip: 0.86, // lastik kaymaya başlayınca kalan tutuş oranı
  peakSlipDeg: 8, // en yüksek tutuşun olduğu kayma açısı
  handbrakeGrip: 0.5, // el freni çekiliyken arka tutuş oranı

  // Direksiyon
  steerLowSpeedDeg: 34,
  steerHighSpeedDeg: 9,
  steerSpeed: 4.2, // direksiyonun dönme hızı (1/s)
  steerReturn: 7,

  // Yardımcılar
  counterSteer: 0.55, // kayarken otomatik karşı direksiyon (0-1)
  yawDamping: 1.1, // spin atmayı zorlaştırır
  airControl: 1.6, // havadayken aracı düzeltme
  downforce: 1.6,
  rollInfluence: 0.35, // 0 = hiç yatmaz, 1 = kolayca devrilir

  // Gövde ve süspansiyon
  mass: 1050,
  centerOfMass: -0.32,
  suspensionLength: 0.34,
  suspensionHz: 2.0,
  suspensionDamping: 0.5,

  // Dünya
  gravity: 12.5,
};

/** Ağır ve gerçekçiye yakın his: az yardım, uzun fren mesafesi. */
export const REALISTIC = {
  ...FUN,
  engineForce: 5200,
  enginePower: 72000,
  topSpeedKmh: 150,
  brakeForce: 9800,
  handbrakeForce: 4200,
  gripFront: 1.0,
  gripRear: 1.02,
  slidingGrip: 0.78,
  peakSlipDeg: 7,
  handbrakeGrip: 0.6,
  steerSpeed: 2.6,
  steerReturn: 4,
  steerHighSpeedDeg: 7,
  counterSteer: 0.15,
  yawDamping: 0.35,
  airControl: 0,
  downforce: 0.4,
  rollInfluence: 0.7,
  mass: 1200,
  suspensionHz: 1.6,
  suspensionDamping: 0.38,
  gravity: 9.81,
};

export const PRESETS = { Eğlenceli: FUN, 'Ağır ve gerçekçi': REALISTIC };

/** Zemin türleri: tutuş çarpanı ve yuvarlanma direnci. */
export const SURFACES = {
  asphalt: { grip: 1, drag: 0.012, label: 'Asfalt' },
  wet: { grip: 0.72, drag: 0.014, label: 'Islak asfalt' },
  gravel: { grip: 0.62, drag: 0.03, label: 'Stabilize' },
  town: { grip: 0.95, drag: 0.014, label: 'Beton' },
  broken: { grip: 0.9, drag: 0.02, label: 'Bozuk asfalt' },
  dirt: { grip: 0.58, drag: 0.04, label: 'Toprak yol' },
  ground: { grip: 0.5, drag: 0.07, label: 'Arazi' },
};
