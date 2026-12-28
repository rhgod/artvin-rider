// Haritayı uçarak gezme kamerası: WASD + fare, dokunmatikte sol yarı hareket, sağ yarı bakış.
import { Vector3 } from 'three';
import { placeRow } from './place.js';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Uçarken minimap ve büyük harita arabayı değil kamerayı izler. */
export const flight = { on: false, x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const MOVE = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyE: 'u', Space: 'u', KeyQ: 'd', ShiftLeft: 'fast', ShiftRight: 'fast' };

export function createFly({ camera, canvas, map, root = document.body }) {
  const hud = el('div', 'ar-fly'), info = el('b'), hint = el('span', '', matchMedia('(pointer: coarse)').matches ? 'Solda sürükle: hareket · Sağda sürükle: bakış' : 'WASD hareket · Fareyle sürükle: bakış · E/Q yüksel, alçal · Tekerlek hız · Shift hızlı'), labels = el('div', 'ar-fly-labels');
  const place = placeRow(() => map.toLatLon(camera.position.x, camera.position.z)); hud.append(info, place.el, hint); hud.hidden = labels.hidden = true; root.append(labels, hud);
  const seen = new Set(), spots = [...(map.meta.villages ?? []).map(v => ({ ...v, big: true })), ...(map.meta.places ?? [])].filter(v => !/^(Yukarı|Aşağı)$/.test(v.name) && !seen.has(v.name) && seen.add(v.name)).map(v => ({ name: v.name, p: new Vector3(v.at[0], v.at[1] + 22, v.at[2]), far: v.big || v.kind === 'town' ? 6000 : 1800, e: labels.appendChild(el('span', '', v.name)) }));
  const keys = new Set(), touch = new Map(), vel = new Vector3(), want = new Vector3(), v = new Vector3();
  let on = false, yaw = 0, pitch = 0, speed = 70, saved = null, drag = null;
  const [x0, z0, x1, z1] = map.meta.bounds;
  addEventListener('keydown', e => { if (!on || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return; if (MOVE[e.code]) { keys.add(MOVE[e.code]); e.preventDefault(); } });
  // Yakalama aşaması: açık pencere olayı durdursa da tuşun kalktığı görülür. Mac, Cmd basılıyken kalkan tuşu bildirmez.
  addEventListener('keyup', e => { keys.delete(MOVE[e.code]); if (!e.shiftKey) keys.delete('fast'); if (/^(Meta|OS)/.test(e.code)) keys.clear(); }, true);
  for (const n of ['blur', 'contextmenu']) addEventListener(n, () => { keys.clear(); drag = null; }); document.addEventListener('visibilitychange', () => keys.clear());
  const turn = (dx, dy, k) => { yaw -= dx * k; pitch = clamp(pitch - dy * k, -1.5, 1.3); };
  canvas.addEventListener('pointerdown', e => { if (!on) return; canvas.setPointerCapture?.(e.pointerId); if (e.pointerType === 'mouse') drag = [e.clientX, e.clientY]; else touch.set(e.pointerId, { x: e.clientX, y: e.clientY, dx: 0, dy: 0, move: e.clientX < innerWidth / 2 }); });
  canvas.addEventListener('pointermove', e => { if (!on) return; if (drag && !e.buttons) drag = null; if (drag && e.pointerType === 'mouse') { turn(e.clientX - drag[0], e.clientY - drag[1], .0036); drag = [e.clientX, e.clientY]; } const t = touch.get(e.pointerId); if (t) { if (t.move) { t.dx = e.clientX - t.x; t.dy = e.clientY - t.y; } else { turn(e.clientX - t.x, e.clientY - t.y, .006); t.x = e.clientX; t.y = e.clientY; } } });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { drag = null; touch.delete(e.pointerId); });
  canvas.addEventListener('wheel', e => { if (!on) return; e.preventDefault(); speed = clamp(speed * Math.exp(-e.deltaY * .0012), 8, 600); }, { passive: false });

  return {
    get on() { return on; },
    /** position: {x,y,z} ya da [x,y,z]; yaw: aracın yönü (0 = güney, +Z). */
    enter(position, heading = 0) {
      const p = Array.isArray(position) ? position : [position.x, position.y, position.z], fog = map.group.parent?.fog;
      if (!on) saved = { fov: camera.fov, far: camera.far, up: camera.up.clone(), fog, fogFar: fog?.far, order: camera.rotation.order };
      on = flight.on = true; hud.hidden = labels.hidden = false; yaw = heading + Math.PI; pitch = -.32; vel.set(0, 0, 0); keys.clear();
      camera.up.set(0, 1, 0); camera.position.set(p[0] - Math.sin(heading) * 26, p[1] + 20, p[2] - Math.cos(heading) * 26);
      camera.fov = 62; camera.far = 16000; if (fog) fog.far = 13000; camera.updateProjectionMatrix();
    },
    exit() {
      if (!on) return; on = flight.on = false; hud.hidden = labels.hidden = true; keys.clear(); touch.clear(); drag = null;
      camera.rotation.order = saved.order; camera.up.copy(saved.up); camera.fov = saved.fov; camera.far = saved.far; if (saved.fog) saved.fog.far = saved.fogFar; camera.updateProjectionMatrix();
    },
    update(dt) {
      if (!on) return;
      let fx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), fz = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0); const up = (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0);
      for (const t of touch.values()) if (t.move) { fx += clamp(t.dx / 70, -1, 1); fz -= clamp(t.dy / 70, -1, 1); }
      const c = Math.cos(pitch), k = speed * (keys.has('fast') ? 4 : 1);
      want.set(-Math.sin(yaw) * c * fz + Math.cos(yaw) * fx, Math.sin(pitch) * fz + up, -Math.cos(yaw) * c * fz - Math.sin(yaw) * fx); if (want.lengthSq() > 1) want.normalize();
      vel.lerp(want.multiplyScalar(k), 1 - Math.exp(-6 * dt)); camera.position.addScaledVector(vel, dt);
      const p = camera.position; p.x = clamp(p.x, x0 + 30, x1 - 30); p.z = clamp(p.z, z0 + 30, z1 - 30);
      const g = map.heightAt(p.x, p.z) ?? 0; p.y = clamp(p.y, g + 2, 4500);
      camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0); camera.updateMatrixWorld();
      Object.assign(flight, { x: p.x, y: p.y, z: p.z, yaw: yaw - Math.PI, speed: 0 });
      let near = null; for (const s of spots) { const d = s.p.distanceTo(p); if (!near || d < near.d) near = { d, name: s.name }; v.copy(s.p).project(camera); const show = d < s.far && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; s.e.hidden = !show; if (show) { s.e.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(0)}px,${((1 - v.y) / 2 * innerHeight).toFixed(0)}px) translate(-50%,-100%)`; s.e.style.opacity = clamp(1.6 - d / s.far * 1.2, .35, 1); } }
      place.refresh();
      info.textContent = `Yerden ${Math.round(p.y - g)} m · Rakım ${Math.round(p.y)} m · Hız ${Math.round(speed * 3.6)} km/sa${near && near.d < 1500 ? ' · ' + near.name : ''}`;
    },
  };
}
