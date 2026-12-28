// Seçilen araç, sürüş versiyonu ve ince ayarlar. Tarayıcıda saklanır; menü ve T paneli burayı kullanır.
import { CARS, DEFAULT_CAR } from './cars.js';
import { makeSetup } from './config.js';
import { DEFAULT_STYLE, STYLES } from './styles.js';

const KEY = 'artvin-rider-garage-v1';

export function createGarage(onChange) {
  const state = { car: DEFAULT_CAR, style: DEFAULT_STYLE, tweaks: {} };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (Object.hasOwn(CARS, s.car)) state.car = s.car;
    if (Object.hasOwn(STYLES, s.style)) state.style = s.style;
    for (const [id, t] of Object.entries(s.tweaks ?? {})) if (Object.hasOwn(STYLES, id)) state.tweaks[id] = Object.fromEntries(Object.entries(t).filter(([k, v]) => k in STYLES[id] && Number.isFinite(v)));
  } catch { /* bozuk ya da kapalı depolama */ }
  const save = (what) => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* yoksay */ } onChange(what); };
  return {
    get car() { return state.car; }, get style() { return state.style; },
    get tweaked() { return Object.keys(state.tweaks[state.style] ?? {}).length > 0; },
    setup: () => makeSetup({ car: state.car, style: state.style, tweaks: state.tweaks[state.style] }),
    setCar(id) { if (id !== state.car) { state.car = id; save('car'); } },
    setStyle(id) { if (id !== state.style) { state.style = id; save('style'); } },
    tweak(k, v) { (state.tweaks[state.style] ??= {})[k] = v; if (v === STYLES[state.style][k]) delete state.tweaks[state.style][k]; save('tweak'); },
    resetTweaks() { delete state.tweaks[state.style]; save('style'); },
  };
}

/** Menüdeki araç ve versiyon düğmeleri */
export function createPicker(garage, { cars, styles, info }) {
  const add = (root, id, label, pick) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.append(...label); b.addEventListener('click', () => { pick(id); b.blur(); }); root.append(b); };
  for (const [id, c] of Object.entries(CARS)) { const dot = document.createElement('i'); dot.style.background = c.color; const small = document.createElement('small'); small.textContent = c.engineName; add(cars, id, [dot, c.name.replace(' 2006', ''), small], garage.setCar); }
  Object.entries(STYLES).forEach(([id, s], i) => { const n = document.createElement('small'); n.textContent = i + 1; add(styles, id, [n, s.name], garage.setStyle); });
  const refresh = () => {
    for (const [root, id] of [[cars, garage.car], [styles, garage.style]]) for (const b of root.children) b.setAttribute('aria-pressed', b.dataset.id === id);
    info.replaceChildren(Object.assign(document.createElement('span'), { textContent: CARS[garage.car].blurb }), Object.assign(document.createElement('span'), { textContent: `${STYLES[garage.style].name}: ${STYLES[garage.style].hint}${garage.tweaked ? ' (ayarların değişik)' : ''}` }));
  };
  refresh(); return refresh;
}
