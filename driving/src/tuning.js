// Canlı sürüş ayarları paneli (T). Değerler tarayıcıda saklanır.
import GUI from 'lil-gui';
import { FUN, PRESETS } from './config.js';

const KEY = 'artvin-rider-driving-v1';

export function loadConfig() {
  const config = { ...FUN };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    for (const k of Object.keys(config)) if (Number.isFinite(saved[k])) config[k] = saved[k];
  } catch { /* bozuk ya da kapalı depolama: varsayılanla devam */ }
  return config;
}

export function createTuning(config, onChange) {
  const gui = new GUI({ title: 'Sürüş ayarları', width: Math.min(330, innerWidth - 32) });
  const changed = () => { try { localStorage.setItem(KEY, JSON.stringify(config)); } catch { /* yoksay */ } onChange(); };
  const same = (p) => Object.keys(p).every((k) => p[k] === config[k]);
  const state = {
    preset: Object.keys(PRESETS).find((k) => same(PRESETS[k])) ?? 'Özel',
    copy: async () => {
      let ok = true;
      try { await navigator.clipboard.writeText(JSON.stringify(config, null, 2)); } catch { ok = false; }
      copy.name(ok ? 'Kopyalandı' : 'Kopyalanamadı'); setTimeout(() => copy.name('Ayarları kopyala'), 1500);
    },
  };
  const preset = gui.add(state, 'preset', [...Object.keys(PRESETS), 'Özel']).name('Sürüş hissi').onChange((name) => {
    if (!PRESETS[name]) return;
    Object.assign(config, PRESETS[name]);
    for (const c of gui.controllersRecursive()) c.updateDisplay();
    changed();
  });
  const group = (title, rows, open) => {
    const f = gui.addFolder(title);
    for (const [k, name, min, max, step] of rows) f.add(config, k, min, max, step).name(name).onChange(() => {
      state.preset = 'Özel'; preset.updateDisplay(); changed();
    });
    if (!open) f.close();
  };
  group('Motor ve fren', [
    ['engineForce', 'Kalkış gücü', 2000, 14000, 100], ['topSpeedKmh', 'Azami hız', 60, 220, 5],
    ['brakeForce', 'Fren gücü', 3000, 22000, 100], ['driveRear', 'Arkadan itiş oranı', 0, 1, 0.05],
  ], true);
  group('Tutuş ve kayma', [
    ['gripFront', 'Ön tutuş', 0.4, 2.5, 0.05], ['gripRear', 'Arka tutuş', 0.4, 2.5, 0.05],
    ['slidingGrip', 'Kayarken tutuş', 0.4, 1, 0.02], ['handbrakeGrip', 'El freninde tutuş', 0.2, 1, 0.02],
  ], true);
  group('Direksiyon', [
    ['steerLowSpeedDeg', 'Yavaşken açı', 15, 42, 1], ['steerHighSpeedDeg', 'Hızlıyken açı', 3, 20, 1], ['steerSpeed', 'Dönme hızı', 1, 10, 0.1],
  ], true);
  group('Yardımcılar', [
    ['counterSteer', 'Karşı direksiyon', 0, 1, 0.05], ['yawDamping', 'Spin önleme', 0, 4, 0.05], ['airControl', 'Havada düzeltme', 0, 5, 0.1],
  ]);
  group('Gövde', [
    ['mass', 'Ağırlık (kg)', 600, 2500, 50], ['suspensionHz', 'Yay sertliği', 1, 4, 0.1], ['suspensionDamping', 'Amortisör', 0.1, 1, 0.02],
    ['rollInfluence', 'Yana yatma', 0, 1, 0.05], ['gravity', 'Yerçekimi', 5, 20, 0.1],
  ]);
  const copy = gui.add(state, 'copy').name('Ayarları kopyala');
  gui.hide();
  return { toggle: () => gui.show(gui._hidden) };
}
