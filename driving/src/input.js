// Klavye, oyun kolu ve dokunmatik düğmeler tek bir girdiye çevrilir.
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'run', ShiftRight: 'run',
};
const ACTIONS = { Space: 'jump', KeyR: 'reset', KeyC: 'camera', KeyT: 'tune', KeyN: 'mute', KeyM: 'map', KeyK: 'screen', KeyF: 'fly', KeyV: 'garage', KeyE: 'foot', KeyG: 'feedback', KeyQ: 'photo', KeyP: 'menu', Escape: 'back', ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`Digit${n}`, `style${n}`])) };

/**
 * Basılı tuşlar. Tuşlar koduyla tutulur: W ile yukarı ok aynı işi yapsa da biri kalkınca öteki basılı kalır.
 * Tarayıcı "tuş kalktı" haberini her zaman vermez; haberin kaybolduğu bilinen her durumda liste boşaltılır.
 * O sırada gerçekten basılı olan tuş, klavyenin tekrar olayıyla kendiliğinden geri gelir.
 */
export function createKeys(map, target = globalThis) {
  const down = new Set(), stale = new Set();
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName) && !/^(range|checkbox)$/.test(e.target.type);
  const clear = () => { down.clear(); stale.clear(); };
  const shift = (e) => { if (e.shiftKey === false) for (const c of ['ShiftLeft', 'ShiftRight']) { down.delete(c); stale.delete(c); } };
  target.addEventListener('keydown', (e) => {
    shift(e);
    if (e.ctrlKey || e.metaKey || typing(e) || !map[e.code]) return;
    if (!stale.has(e.code)) down.add(e.code); else if (!e.repeat) { stale.delete(e.code); down.add(e.code); }
    if (!e.code.startsWith('Shift')) e.preventDefault();
  });
  // Yakalama aşamasında dinlenir: açık bir pencere olayı durdursa da tuşun kalktığı görülür
  target.addEventListener('keyup', (e) => {
    down.delete(e.code); stale.delete(e.code); shift(e);
    if (/^(Meta|OS)/.test(e.code)) clear(); // Mac, Cmd basılıyken kalkan tuşları bildirmez
  }, true);
  target.addEventListener('pointerdown', shift, true);
  target.addEventListener('contextmenu', (e) => { if (!e.defaultPrevented) clear(); });
  target.addEventListener('blur', clear);
  target.document?.addEventListener('visibilitychange', clear);
  return {
    typing, clear, on: (name) => { for (const c of down) if (map[c] === name) return true; return false; },
    /** Basılı tuşlar, bırakılıp yeniden basılana kadar sayılmaz (arabadan inip binerken). Shift hariç. */
    release() { for (const c of [...down]) if (map[c] !== 'run') { down.delete(c); stale.add(c); } },
  };
}

export function createInput(onAction) {
  const keys = createKeys(KEYS), touched = new Map(); // touched: düğme → tuş adı
  let padButtons = [];
  addEventListener('keydown', (e) => { if (ACTIONS[e.code] && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !keys.typing(e)) onAction(ACTIONS[e.code]); });

  const lift = (b) => { touched.delete(b); b.classList.remove('on'); }, liftAll = () => { for (const b of [...touched.keys()]) lift(b); };
  for (const b of document.querySelectorAll('[data-key]')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* parmak çoktan kalktı */ } touched.set(b, b.dataset.key); b.classList.add('on'); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => lift(b));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  addEventListener('blur', liftAll); document.addEventListener('visibilitychange', liftAll);
  for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { b.blur(); onAction(b.dataset.act); });
  // Seçim kutusu ya da kaydırıcı odakta kalırsa oyunun tuşlarını yutar
  document.addEventListener('change', (e) => { if (/^(SELECT|INPUT)$/.test(e.target.tagName) && !/^(text|search|url|number)$/.test(e.target.type) && !e.target.closest('dialog')) e.target.blur(); });

  const read = () => {
    const on = (k) => (keys.on(k) || [...touched.values()].includes(k) ? 1 : 0);
    const out = { throttle: on('up'), brake: on('down'), steer: on('left') - on('right'), handbrake: on('hand'), run: !!on('run') };
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard');
    if (pad) {
      const x = Math.abs(pad.axes[0]) > 0.12 ? -pad.axes[0] : 0;
      if (x) out.steer = x;
      out.throttle = Math.max(out.throttle, pad.buttons[7].value);
      out.brake = Math.max(out.brake, pad.buttons[6].value);
      out.handbrake = Math.max(out.handbrake, pad.buttons[0].value);
      out.run ||= pad.buttons[5].pressed || pad.buttons[10].pressed;
      const now = pad.buttons.map((b) => b.pressed), hit = (i) => now[i] && !padButtons[i];
      if (hit(3)) onAction('reset');
      if (hit(2)) onAction('camera');
      if (hit(1)) onAction('foot');
      if (hit(0)) onAction('jump');
      if (hit(9)) onAction('menu');
      if (hit(4)) onAction('photo');
      padButtons = now;
    }
    return out;
  };
  read.release = () => { keys.release(); liftAll(); };
  return read;
}
