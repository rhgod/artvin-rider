// Canlı ince ayar paneli (T). Seçili sürüş versiyonunu değiştirir; her versiyonun ayarı ayrı saklanır.
import GUI from 'lil-gui';
import { STYLES } from './styles.js';

export function createTuning(garage, mirrors) {
  const gui = new GUI({ title: 'İnce ayar', width: Math.min(330, innerWidth - 32) });
  const values = { ...garage.setup() };
  const names = Object.fromEntries(Object.entries(STYLES).map(([id, s]) => [s.name, id])), state = { style: garage.style };
  gui.add(state, 'style', names).name('Sürüş versiyonu').onChange((id) => garage.setStyle(id));
  gui.add(mirrors, 'on').name('Aynalar çalışsın (sürücü gözü)');
  const group = (title, rows, open) => {
    const f = gui.addFolder(title);
    for (const [k, name, min, max, step] of rows) f.add(values, k, min, max, step).name(name).onChange((v) => garage.tweak(k, v));
    if (!open) f.close();
  };
  group('Motor ve fren', [['power', 'Motor gücü', 0.5, 3, 0.05], ['brake', 'Fren gücü', 0.5, 2.5, 0.05], ['engineBrake', 'Motor freni', 0, 4, 0.1], ['driveRear', 'Arkadan itiş (-1: aracınki)', -1, 1, 0.05]], true);
  group('Tutuş ve kayma', [['grip', 'Tutuş', 0.5, 2, 0.02], ['gripRear', 'Arka tutuş', 0.6, 1.4, 0.02], ['slide', 'Kayarken tutuş', 0.6, 1.3, 0.02], ['peak', 'Kaymanın yumuşaklığı', 0.6, 2, 0.05], ['handbrakeGrip', 'El freninde tutuş', 0.2, 1, 0.05]], true);
  group('Direksiyon', [['steerOver', 'En çok dönüş', 0.6, 2, 0.05], ['steerSpeed', 'Dönme hızı', 1, 10, 0.1], ['steerReturn', 'Toplama hızı', 1, 12, 0.1], ['steerLoad', 'Virajda yumuşama', 0, 0.8, 0.05]], true);
  group('Yardımcılar', [['counter', 'Karşı direksiyon', 0, 1, 0.05], ['esp', 'Savrulma önleme', 0, 2, 0.05], ['tc', 'Patinaj önleme', 0, 1, 0.05], ['abs', 'ABS', 0, 1, 0.05], ['cornerCut', 'Virajda gaz kısma', 0, 1, 0.05], ['driftAngle', 'Yanlama sınırı (derece)', 0, 60, 1], ['airControl', 'Havada düzeltme', 0, 4, 0.1]]);
  group('Gövde', [['stiff', 'Yay sertliği', 0.5, 2.5, 0.05], ['damp', 'Amortisör', 0.4, 2.5, 0.05], ['arb', 'Denge çubuğu', 0, 2, 0.05], ['roll', 'Yana yatma', 0, 1, 0.05], ['rough', 'Yol sarsıntısı', 0, 2, 0.05], ['gravity', 'Yerçekimi', 6, 20, 0.1]]);
  gui.add({ reset: () => garage.resetTweaks() }, 'reset').name('Bu versiyonu sıfırla');
  const copyFn = async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(JSON.stringify({ arac: garage.car, versiyon: garage.style, ayarlar: Object.fromEntries(Object.keys(STYLES[garage.style]).map((k) => [k, garage.setup()[k]])) }, null, 2)); } catch { ok = false; }
    copy.name(ok ? 'Kopyalandı' : 'Kopyalanamadı'); setTimeout(() => copy.name('Ayarları kopyala'), 1500);
  };
  const copy = gui.add({ copy: copyFn }, 'copy').name('Ayarları kopyala');
  gui.hide();
  return {
    get open() { return !gui._hidden; },
    toggle: () => gui.show(gui._hidden),
    refresh() { Object.assign(values, garage.setup()); state.style = garage.style; for (const c of gui.controllersRecursive()) c.updateDisplay(); },
  };
}
