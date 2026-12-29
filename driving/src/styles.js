// Sürüş versiyonları. Araç verisi (cars.js) her zaman aynı kalır; versiyon onun nasıl hissettirdiğini değiştirir.
// T panelinden canlı ayarlanabilirler.
const BASE = {
  // Motor ve fren
  power: 1, brake: 1, engineBrake: 1, topSpeed: 0, // topSpeed: 0 = aracın kendi sınırı (km/sa)
  driveRear: -1, // -1 = aracın kendi çekişi, 0..1 = torkun arkaya giden payı
  // Tutuş
  grip: 1, gripRear: 1, slide: 1, peak: 1, loadSense: 0.12, handbrakeGrip: 0.55,
  // Direksiyon. steerLoad: virajda yüklüyken tuşun yavaşlama payı
  steerOver: 1, steerSpeed: 3, steerReturn: 5, steerExpo: 0, steerLoad: 0.25,
  // Yardımcılar (0 kapalı, 1 tam). cornerCut: virajda önden kaçınca gazı kısma
  counter: 0.2, esp: 0.3, tc: 0.4, abs: 1, cornerCut: 1, driftAngle: 0, airControl: 0.4, downforce: 0,
  // Gövde
  roll: 1, stiff: 1, damp: 1, arb: 1, rough: 1, gravity: 9.81,
};

export const STYLES = {
  dengeli: {
    ...BASE, name: 'Dengeli', hint: 'Gerçek ağırlık, sana yardım eden bir direksiyon. Başlangıç için bu.',
    power: 1.25, grip: 1.12, gripRear: 1.04, counter: 0.35, esp: 0.5, steerOver: 1.05, steerSpeed: 3.6, steerReturn: 6, roll: 0.75, stiff: 1.2, damp: 1.15,
  },
  gercekci: {
    ...BASE, name: 'Gerçekçi', hint: 'Fabrika verileri. Fren mesafesi uzun, hata affetmez.',
    counter: 0, esp: 0.18, tc: 0.15, airControl: 0, steerOver: 1.25, steerSpeed: 2.3, steerReturn: 3.4,
  },
  kolay: {
    ...BASE, name: 'Kolay', hint: 'Yola yapışır, anında döner. Arkadaşların ilk denemesi için.',
    power: 1.5, brake: 1.4, grip: 1.45, gripRear: 1.1, slide: 1.12, counter: 0.5, esp: 1.2, tc: 1, steerOver: 0.95, steerSpeed: 5.5, steerReturn: 9,
    roll: 0.35, stiff: 1.5, damp: 1.4, rough: 0.6, airControl: 1.8, downforce: 1.2, gravity: 12.5,
  },
  yanlama: {
    ...BASE, name: 'Yanlama', hint: 'Bütün araçlar arkadan iter; arkası kolayca kopar ve kopuk kalır. Virajlara yan gir.',
    power: 1.9, brake: 1.2, driveRear: 0.85, grip: 1.3, gripRear: 0.9, slide: 1.12, peak: 1.25, handbrakeGrip: 0.35,
    counter: 0.85, esp: 0, tc: 0, cornerCut: 0, steerLoad: 0, driftAngle: 26, steerOver: 1.6, steerSpeed: 5, steerReturn: 7, roll: 0.5, stiff: 1.2, damp: 1.2, rough: 0.7, airControl: 1.2, gravity: 11.5,
  },
  ralli: {
    ...BASE, name: 'Ralli', hint: 'Uzun süspansiyon, gevşek arka. Gazı kesince burnu içeri döner; çakılda parlar.',
    power: 1.5, brake: 1.15, grip: 1.05, gripRear: 0.95, slide: 1.1, peak: 1.3, engineBrake: 2.2, handbrakeGrip: 0.4,
    counter: 0.45, esp: 0.25, tc: 0.5, cornerCut: 0, steerLoad: 0, driftAngle: 32, steerOver: 1.45, steerSpeed: 4.2, steerReturn: 6, roll: 0.7, stiff: 1.25, damp: 1.5, arb: 0.7, airControl: 0.6,
  },
  agir: {
    ...BASE, name: 'Ağır yolculuk', hint: 'Yaylanan, yatan, ağırdan alan bir araç. Yolu ve manzarayı hissetmek için.',
    power: 0.9, brake: 0.85, grip: 0.95, gripRear: 1.06, counter: 0.15, esp: 0.45, tc: 0.4, steerOver: 0.9, steerSpeed: 1.7, steerReturn: 2.4,
    stiff: 0.72, damp: 0.72, arb: 0.5, rough: 1.3, engineBrake: 1.3, airControl: 0,
  },
};
export const DEFAULT_STYLE = 'dengeli';
