// Klavye, oyun kolu ve dokunmatik düğmeler tek bir girdiye çevrilir.
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand',
};
const ACTIONS = { KeyR: 'reset', KeyC: 'camera', KeyT: 'tune', KeyN: 'mute', KeyM: 'map', KeyK: 'screen', KeyF: 'fly', KeyV: 'garage', KeyE: 'foot', KeyG: 'feedback', ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`Digit${n}`, `style${n}`])) };

export function createInput(onAction) {
  const held = new Set();
  let padButtons = [];
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !/^(range|checkbox)$/.test(e.target.type);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || typing(e)) return;
    if (KEYS[e.code]) { held.add(KEYS[e.code]); e.preventDefault(); }
    if (ACTIONS[e.code] && !e.repeat) onAction(ACTIONS[e.code]);
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', () => held.clear());

  for (const b of document.querySelectorAll('[data-key]')) {
    const set = (on) => (e) => {
      e.preventDefault();
      if (on) b.setPointerCapture(e.pointerId);
      held[on ? 'add' : 'delete'](b.dataset.key);
      b.classList.toggle('on', on);
    };
    b.addEventListener('pointerdown', set(true));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, set(false));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { b.blur(); onAction(b.dataset.act); });

  return () => {
    const on = (k) => (held.has(k) ? 1 : 0);
    const out = { throttle: on('up'), brake: on('down'), steer: on('left') - on('right'), handbrake: on('hand') };
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard');
    if (pad) {
      const x = Math.abs(pad.axes[0]) > 0.12 ? -pad.axes[0] : 0;
      if (x) out.steer = x;
      out.throttle = Math.max(out.throttle, pad.buttons[7].value);
      out.brake = Math.max(out.brake, pad.buttons[6].value);
      out.handbrake = Math.max(out.handbrake, pad.buttons[0].value);
      const now = pad.buttons.map((b) => b.pressed);
      if (now[3] && !padButtons[3]) onAction('reset');
      if (now[2] && !padButtons[2]) onAction('camera');
      if (now[1] && !padButtons[1]) onAction('foot');
      padButtons = now;
    }
    return out;
  };
}
