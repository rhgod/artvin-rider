// Ses ayarları: değerler tarayıcıda saklanır. Radyo eklenince createAudioSettings().show('radio') ile kendi çubuğu görünür.
const KEY = 'artvin-rider-audio-v1';
const LEVELS = { master: ['Ana ses', 0.8], engine: ['Motor', 0.7], road: ['Yol ve rüzgâr', 0.7], effects: ['Lastik ve çarpma', 0.7], radio: ['Radyo', 0.6] };
export const TONE_NAMES = { kayit: ['Gerçek kayıt', 'Gerçek arabalardan alınmış motor sesleri.'], kabin: ['Kabin', 'Yumuşak ve tok, uzun yolda yormaz.'], egzoz: ['Egzoz', 'Dışarıdan duyulan, keskin ve gür.'] };

export function createAudioSettings(root) {
  const value = { mute: false, tone: 'kayit' }; for (const k in LEVELS) value[k] = LEVELS[k][1];
  try {
    const old = JSON.parse(localStorage.getItem(KEY)) ?? {};
    for (const k in LEVELS) if (old[k] >= 0 && old[k] <= 1) value[k] = old[k];
    if (TONE_NAMES[old.tone]) value.tone = old.tone; value.mute = old.mute === true;
  } catch { /* saklama kapalı olabilir */ }
  const listeners = new Set(), rows = {};
  const set = (k, v) => { value[k] = v; try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* önemli değil */ } draw(); for (const f of listeners) f(value); };

  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const close = el('button', { type: 'button', textContent: 'Kapat', onclick: () => api.toggle(false) });
  const tones = Object.entries(TONE_NAMES).map(([id, [name, hint]]) => el('button', { type: 'button', textContent: name, title: hint, onclick: () => set('tone', id) }));
  const hint = el('p'), mute = el('input', { type: 'checkbox', onchange: () => set('mute', mute.checked) });
  root.append(el('header', {}, el('h2', { textContent: 'Ses ayarları' }), close));
  for (const [k, [name]] of Object.entries(LEVELS)) {
    const range = el('input', { type: 'range', min: 0, max: 100, oninput: () => set(k, range.value / 100) }), num = el('output');
    rows[k] = { row: el('label', { className: 'level' }, el('span', { textContent: name }), range, num), range, num }; root.append(rows[k].row);
  }
  rows.radio.row.hidden = true;
  root.append(el('label', { className: 'mute' }, mute, el('span', { textContent: 'Bütün sesleri kapat (N)' })), el('h3', { textContent: 'Motor sesi' }), el('div', { className: 'tones' }, ...tones), hint);
  function draw() {
    for (const k in rows) { const v = Math.round(value[k] * 100); rows[k].range.value = v; rows[k].num.textContent = v; }
    mute.checked = value.mute; Object.keys(TONE_NAMES).forEach((id, i) => tones[i].setAttribute('aria-pressed', id === value.tone)); hint.textContent = TONE_NAMES[value.tone][1];
  }
  draw();
  const api = {
    value, set, show: (k) => { rows[k].row.hidden = false; }, onChange: (f) => { listeners.add(f); f(value); },
    toggle(on = root.hidden) { root.hidden = !on; if (on) close.focus({ preventScroll: true }); else document.activeElement?.blur?.(); },
  };
  return api;
}
