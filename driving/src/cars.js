// Üç aracın gerçek verileri. Kaynaklar: driving/docs/araclar.md
// Uzunluklar metre, ağırlık kg (sürücüsüz, yakıtlı), tork Nm. Yerel eksenler: +Z ileri, +X sol, zemin y = 0.
export const CARS = {
  golf: {
    name: 'Volkswagen Golf 7', engineName: '1.4 TSI', color: '#f1f1ee', blurb: 'Çevik ve dengeli. Asfaltta en rahatı, bozuk yolda altı alçak.',
    length: 4.255, width: 1.799, height: 1.452, wheelbase: 2.637, trackFront: 1.549, trackRear: 1.52, wheelRadius: 0.316, tyreWidth: 0.205,
    clearance: 0.142, mass: 1255, frontShare: 0.6, cg: 0.575, cdA: 0.65, maxSteer: 37, launch: 2300,
    grip: 0.97, long: 1.16, loose: 1, travel: 0.085, hz: 1.45, damp: 0.34, arbFront: 0.55, arbRear: 0.4, brakeG: 1.13,
    engine: { idle: 800, redline: 6000, inertia: 0.14, cylinders: 4, turbo: true, torque: [[800, 110], [1400, 200], [4000, 200], [5000, 172], [6000, 143], [6500, 110]] },
    gears: [3.615, 1.947, 1.281, 0.973, 0.778, 0.646], reverse: 3.18, final: 4.055, shiftTime: 0.2, efficiency: 0.92,
    awd: null,
  },
  p2008: {
    name: 'Peugeot 2008 (2020)', engineName: '1.2 PureTech 130', color: '#c6cbce', blurb: 'Yüksekçe ve çevik. Kavrama Kontrolü çakılda patinajı azaltır.',
    length: 4.3, width: 1.77, height: 1.55, wheelbase: 2.605, trackFront: 1.54, trackRear: 1.55, wheelRadius: 0.345, tyreWidth: 0.215,
    clearance: 0.175, mass: 1205, frontShare: 0.61, cg: 0.61, cdA: 0.753, maxSteer: 35, launch: 2300,
    grip: 0.93, long: 1.13, loose: 1.08, travel: 0.098, hz: 1.4, damp: 0.32, arbFront: 0.5, arbRear: 0.35, brakeG: 1.08,
    engine: { idle: 850, redline: 6000, inertia: 0.13, cylinders: 3, turbo: true, torque: [[850, 115], [1500, 215], [1750, 230], [3500, 230], [4500, 200], [5500, 167], [6300, 110]] },
    gears: [3.54, 1.92, 1.28, 0.98, 0.82, 0.68], reverse: 3.58, final: 4.2, shiftTime: 0.22, efficiency: 0.92,
    awd: null, tractionControl: 0.5,
  },
  crv: {
    name: 'Honda CR-V 2006', engineName: '2.0 i-VTEC 4x4', color: '#18233f', blurb: 'Ağır ve yüksek, virajda yatar. Dört çeker ile çakılı ve toprağı en iyi o tırmanır.',
    length: 4.575, width: 1.782, height: 1.71, wheelbase: 2.62, trackFront: 1.533, trackRear: 1.538, wheelRadius: 0.343, tyreWidth: 0.215,
    clearance: 0.205, mass: 1485, frontShare: 0.55, cg: 0.645, cdA: 1.14, maxSteer: 36, launch: 3400,
    grip: 0.88, long: 1.06, loose: 1.12, travel: 0.11, hz: 1.3, damp: 0.34, arbFront: 0.45, arbRear: 0.35, brakeG: 0.92,
    engine: { idle: 750, redline: 6700, inertia: 0.16, cylinders: 4, turbo: false, torque: [[750, 110], [1500, 155], [2500, 175], [4000, 192], [5500, 178], [6500, 161], [7000, 135]] },
    gears: [3.533, 1.88, 1.212, 0.921, 0.738], reverse: 3.583, final: 4.765, shiftTime: 0.2, efficiency: 0.93,
    awd: { max: 0.4, gain: 260 }, // ön tekerlek kayınca torkun en çok %40'ı arkaya geçer
  },
};
export const DEFAULT_CAR = 'golf';
