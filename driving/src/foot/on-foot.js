// Arabadan inip yürüme: tuşlar, dokunmatik, kamera, karakter ve ekrandaki düğme. Fizik walker.js'te, görünüm person.js'te.
import { Vector3 } from 'three';
import { SURFACES } from '../config.js';
import { RIDE } from '../vehicle.js';
import { RUN, Walker } from './walker.js';
import { createPerson, DEFAULT_OUTFIT, OUTFITS } from './person.js';
import { createScenery } from './scenery.js';
import './foot.css';

const KEY = 'artvin-rider-person', EYE = 1.5, ZOOMS = [4.4, 7.5, 2.7], REACH = 1.5; // m
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const el = (tag, id, text) => { const e = document.createElement(tag); if (id) e.id = id; if (text) e.textContent = text; return e; };

/** Haritanın ağaçları ızgarada: gövdelerin içinden geçilmesin */
function treeGrid(world) {
  const { off, n } = world.meta.trees, t = new Float32Array(world.bin, off, n * 5), cells = new Map(), key = (x, z) => Math.floor(x / 6) * 100003 + Math.floor(z / 6), none = [];
  for (let i = 0; i < t.length; i += 5) { const v = [t[i], t[i + 2], t[i + 3]]; for (const k of new Set([-1, 1].flatMap((a) => [-1, 1].map((b) => key(v[0] + a, v[1] + b))))) (cells.get(k) ?? cells.set(k, []).get(k)).push(v); }
  return (x, z) => cells.get(key(x, z)) ?? none;
}
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

/** allowed(): şu an oyun sürüyor mu (menü, harita ve uçuş kapalı mı) */
export function createOnFoot({ RAPIER, sim, track, view, world, sound, notice, canvas, waterLevel = null, allowed, act, seated = () => {} }) {
  const lakes = (world?.meta.lakes ?? []).map((l) => { const xs = l.p.map((q) => q[0]), zs = l.p.map((q) => q[1]); return { ...l, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }; });
  const waterAt = (x, z) => { for (const l of lakes) if (x > l.box[0] && x < l.box[1] && z > l.box[2] && z < l.box[3] && inside(l.p, x, z)) return l.y; return waterLevel; };
  const ground = world ? (x, z) => world.hit(x, z)?.y ?? null : (x, z) => track.terrainHeight(x, z);
  let grid = null;
  const walker = new Walker(RAPIER, sim, { ground, waterAt, trees: world ? (x, z) => (grid ??= treeGrid(world))(x, z) : undefined });
  const scenery = world && createScenery(RAPIER, sim, world.group, lakes.map((l) => l.name));

  // --- Karakter ve menüdeki kıyafet düğmeleri ---
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* yoksay */ }
  const person = createPerson(Object.hasOwn(OUTFITS, saved.outfit ?? '') ? saved.outfit : DEFAULT_OUTFIT, !!saved.glasses);
  person.group.visible = false; view.scene.add(person.group);
  const people = el('div', 'people'); people.setAttribute('role', 'group'); people.setAttribute('aria-label', 'Karakterin kıyafeti'); document.getElementById('pane-person').append(people); const wearing = document.getElementById('tab-person').lastChild;
  const refresh = () => { for (const b of people.children) b.setAttribute('aria-pressed', b.dataset.id ? b.dataset.id === person.outfit : person.glasses); wearing.textContent = OUTFITS[person.outfit].name; };
  const wear = (id, glasses) => { person.dress(id, glasses); try { localStorage.setItem(KEY, JSON.stringify({ outfit: person.outfit, glasses: person.glasses })); } catch { /* yoksay */ } refresh(); };
  for (const [id, o] of [...Object.entries(OUTFITS), ['', { name: 'Gözlük' }]]) { const b = el('button', '', o.name); b.type = 'button'; b.dataset.id = id; b.addEventListener('click', () => { b.blur(); if (id) wear(id, person.glasses); else wear(person.outfit, !person.glasses); }); people.append(b); }
  refresh();

  // --- Ekrandaki düğmeler ---
  const button = el('button', 'foot-act'), label = el('span'), help = el('p', 'foot-help'), pad = el('div', 'foot-touch'), jumpBtn = el('button', '', 'Zıpla'), runBtn = el('button', '', 'Koş'), stick = el('div', 'foot-stick'), knob = el('i');
  button.type = 'button'; button.append(el('kbd', '', 'E'), label); button.addEventListener('click', () => { button.blur(); act(); });
  pad.append(runBtn, jumpBtn); stick.append(knob); button.hidden = help.hidden = pad.hidden = stick.hidden = true; document.getElementById('hud').after(button, help, pad, stick);
  const touch = () => document.body.classList.contains('touch');
  let jump = 0, autoRun = false;
  jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); api.jump(); });
  runBtn.addEventListener('click', () => { autoRun = !autoRun; runBtn.setAttribute('aria-pressed', autoRun); });

  // --- Bakış ve dokunmatik hareket ---
  let yaw = 0, pitch = 0.2, zoom = 0, dist = ZOOMS[0], rest = 9, look = null, move = null, blend = 0;
  const from = new Vector3(), eye = new Vector3(), dir = new Vector3(), prev = new Vector3(), pos = new Vector3();
  const live = () => walker.on && allowed();
  canvas.addEventListener('pointerdown', (e) => {
    if (!live() || e.button > 0) return; canvas.setPointerCapture?.(e.pointerId);
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth / 2 && !move) { move = p; stick.style.left = `${p.x}px`; stick.style.top = `${p.y}px`; knob.style.transform = ''; stick.hidden = false; } else look ??= p;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !e.buttons) look = null; // düğmenin kalktığı haberi kaybolmuş
    if (look?.id === e.pointerId) { const k = e.pointerType === 'mouse' ? 0.0045 : 0.0065; yaw -= (e.clientX - look.x) * k; pitch = clamp(pitch + (e.clientY - look.y) * k * 0.8, -0.5, 1.25); look.x = e.clientX; look.y = e.clientY; rest = 0; }
    if (move?.id === e.pointerId) { const dx = e.clientX - move.x, dy = e.clientY - move.y, k = 1 / Math.max(52, Math.hypot(dx, dy)); move.dx = dx * k; move.dy = dy * k; knob.style.transform = `translate(${move.dx * 46}px,${move.dy * 46}px)`; }
  });
  const lift = (e) => { if (look?.id === e.pointerId) look = null; if (move?.id === e.pointerId) { move = null; stick.hidden = true; } };
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, lift);
  canvas.addEventListener('wheel', (e) => { if (!live()) return; e.preventDefault(); dist = clamp(dist * Math.exp(e.deltaY * 0.001), 1.8, 14); }, { passive: false });
  addEventListener('blur', () => { look = move = null; stick.hidden = true; });

  // --- Ayak sesi ---
  let hiss = null;
  function step(surface, run) {
    const out = sound.effects; if (!out) return; const { ctx, input } = out;
    if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime, soft = SURFACES[surface]?.loose || surface === 'ground';
    s.buffer = hiss; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.value = (surface === 'gravel' ? 2300 : soft ? 620 : 1250) * (0.85 + Math.random() * 0.3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((run ? 0.3 : 0.16) * (soft ? 1.3 : 1), t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + (soft ? 0.13 : 0.07));
    s.connect(f).connect(g).connect(input); s.start(t); s.stop(t + 0.15);
  }

  /** Kapı sesi */
  function door() {
    const out = sound.effects; if (!out) return; const { ctx, input } = out, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g).connect(input); o.start(t); o.stop(t + 0.22);
  }

  // --- İnme ve binme: koltukla ayakta durulan yer arasında kısa bir yol ---
  let ride = null, turned = 0, lift0 = null; // ride: { pts, times, t, out }; turned: karakterin görünen yönü
  const at = (x, y, z) => new Vector3(x, y, z).applyQuaternion(sim.vehicle.quat).add(sim.vehicle.pos), carYaw = () => Math.atan2(sim.vehicle.forward.x, sim.vehicle.forward.z);
  function route(foot) { // ayaktan koltuğa; arabanın köşesinden dolanır
    const v = sim.vehicle, car = v.setup.car, p = foot.clone().sub(v.pos).applyQuaternion(v.quat.clone().invert()), side = p.x < 0 ? -1 : 1, edge = car.width / 2 + 0.42, pts = [foot.clone()];
    if (Math.abs(p.x) < edge - 0.1 && Math.abs(p.z) > car.length / 2) pts.push(at(side * edge, p.y, p.z));
    if (Math.abs(p.x) > edge + 0.25 || Math.abs(p.z - 0.05) > 0.3) pts.push(at(side * edge, -RIDE, 0.05));
    pts.push(at(side * 0.36, 0.08 - RIDE, 0.05)); return pts;
  }
  function startRide(out) {
    const pts = route(walker.pos); if (out) pts.reverse(); const last = out ? 1 : pts.length - 1;
    ride = { pts, out, t: 0, times: pts.map((p, i) => (i === 0 ? 0 : i === last ? 0.42 : Math.max(0.06, p.distanceTo(pts[i - 1]) / 3))) };
    if (out) { turned = carYaw(); door(); }
  }
  /** Yoldaki yeri pos'a yazar, karakterin durumunu döndürür */
  function moveRide(dt) {
    const { pts, times, out } = ride; ride.t += dt; let i = 1, t = ride.t; while (i < pts.length - 1 && t > times[i]) t -= times[i++];
    const k = Math.min(1, t / times[i]), seat = i === (out ? 1 : pts.length - 1), d = pts[i].clone().sub(pts[i - 1]), e = seat ? k * k * (3 - 2 * k) : k;
    pos.copy(pts[i - 1]).addScaledVector(d, e);
    const to = !out && seat ? carYaw() : Math.atan2(d.x, d.z); turned += wrap(to - turned) * (1 - Math.exp(-13 * dt));
    if (i === pts.length - 1 && k >= 1) ride.done = true;
    return { speed: seat ? 0.5 : 3, sit: seat ? (out ? 1 - e : e) : 0 };
  }

  let helped = 0, still = 0, spot = null, spotAge = 9, falls = 0, camSnap = true;
  function mode(on) { document.body.classList.toggle('walking', on); pad.hidden = !(on && touch()); stick.hidden = true; move = look = null; jump = 0; lift0 = null; }
  const api = {
    held: false,
    get on() { return walker.on; }, get pos() { return pos; }, get yaw() { return walker.yaw; }, get speed() { return walker.speed; }, walker, person,
    /** İnerken ya da binerken */
    get moving() { return !!ride; },
    /** Tuşa basıldığı an sayılır; yere değmeden hemen önce basılsa da zıplar, basılı tutunca üst üste zıplamaz */
    jump() { if (live() && !ride) jump = 0.14; },
    /** E: araba durduysa in, arabanın yanındaysan bin. true: durum değişti */
    toggle() {
      if (ride) return false;
      if (walker.on) { if (walker.toCar > REACH) { notice('Arabaya yaklaş', 1.2); return false; } startRide(false); return true; }
      if (sim.falling || sim.state === 'finished') return false;
      if (Math.abs(sim.vehicle.speed) > 1.2 || sim.vehicle.grounded < 2) { notice('Önce arabayı durdur', 1.2); return false; }
      if (!walker.leave()) { notice('Burada kapıyı açacak yer yok', 1.6); return false; }
      const f = sim.vehicle.forward; yaw = Math.atan2(f.x, f.z); pitch = 0.2; rest = 9; blend = 0; from.copy(view.camera.position); falls = walker.falls; helped = 7;
      scenery?.update(walker.pos.x, walker.pos.z); prev.copy(walker.pos); pos.copy(prev); mode(true); startRide(true);
      return true;
    },
    enter() { person.drop(); ride = null; if (!walker.on) return; walker.enter(); scenery?.clear(); mode(false); still = 0; },
    /** R: arabanın yanına dön */
    toCar() { ride = null; if (!walker.back()) notice('Arabanın yanında yer yok', 1.5); },
    zoom() { zoom = (zoom + 1) % ZOOMS.length; dist = ZOOMS[zoom]; return ['Yakın kamera', 'Uzak kamera', 'Omuz kamerası'][zoom]; },
    snap() { camSnap = true; },

    /** Fizik adımı. input: createInput'un verdiği sürüş girdisi */
    step(dt, input) {
      prev.copy(walker.pos);
      if (ride || api.held) { walker.step(dt, {}); return; } // held: elinde telefon, yerinde durur
      let f = input.throttle - input.brake, l = input.steer; if (move) { f -= move.dy; l -= move.dx; }
      const stickY = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard')?.axes[1] ?? 0; if (Math.abs(stickY) > 0.15) f -= stickY;
      const n = Math.max(1, Math.hypot(f, l)); f /= n; l /= n;
      walker.step(dt, { x: Math.sin(yaw) * f + Math.cos(yaw) * l, z: Math.cos(yaw) * f - Math.sin(yaw) * l, run: input.run || autoRun, jump: jump > 0 });
      jump = walker.jumped ? 0 : Math.max(0, jump - dt); walker.jumped = false;
      if (walker.moved) { walker.moved = false; prev.copy(walker.pos); camSnap = true; }
      if (walker.falls !== falls) { falls = walker.falls; notice('Düştün! Az önceki yere döndün', 2); }
    },

    /** Her karede. blendT: iki fizik adımı arası, menu: araç menüsü görünüyor */
    frame(dt, blendT, { menu, playing }) {
      const g = person.group;
      if (walker.on) {
        scenery?.update(walker.pos.x, walker.pos.z);
        let hit = false; const free = allowed();
        if (ride) hit = person.update(dt, moveRide(free ? dt : 0));
        else {
          pos.lerpVectors(prev, walker.pos, blendT); turned = walker.yaw;
          // Basamakta ve pürüzlü zeminde gövde zıplamasın: yükseklik yumuşar, havadayken birebir izler
          if (lift0 === null || !walker.grounded || Math.abs(lift0 - pos.y) > 0.5) lift0 = pos.y; else lift0 += (pos.y - lift0) * (1 - Math.exp(-16 * dt));
          pos.y = lift0;
          // Ayaklar eğime uysun
          const n = walker.grounded && walker.ray({ x: pos.x, y: walker.pos.y + 0.5, z: pos.z }, { x: 0, y: -1, z: 0 }, 1)?.normal, s = Math.sin(turned), c = Math.cos(turned), ok = n && n.y > 0.6;
          if (free) hit = person.update(dt, { speed: walker.speed, grounded: walker.airborne < 0.09, swimming: walker.swimming, vy: walker.vel.y, slope: ok ? -(n.x * s + n.z * c) / n.y : 0, tilt: ok ? -(n.x * c - n.z * s) / n.y : 0 });
        }
        g.position.copy(pos); g.rotation.y = turned; g.visible = true;
        if (ride?.done) { const { out } = ride; ride = null; if (out) walker.yaw = turned; else { door(); api.enter(); seated(); return; } }
        if (hit && walker.grounded) step(track.surfaceAt ? track.surfaceAt(pos.x, pos.y, pos.z) : 'asphalt', walker.speed > 3.5);
      } else if (menu) { // menüde arabanın yanında durur
        if ((spotAge += dt) > 0.7) { spotAge = 0; spot = walker.spotByCar(); }
        g.visible = !!spot; if (spot) { const f = sim.vehicle.forward; g.position.set(spot.x, spot.y, spot.z); g.rotation.y = Math.atan2(f.x, f.z) + 0.75; person.update(dt); }
      } else { g.visible = false; spotAge = 9; }
      // Ekrandaki düğme ve ilk yardım yazısı
      const ok = playing && allowed();
      still = ok && !walker.on && Math.abs(sim.vehicle.speed) < 0.6 && !sim.falling ? still + dt : 0;
      const text = !ok || ride ? '' : walker.on ? (walker.toCar < REACH ? 'Arabaya bin' : '') : still > 0.6 ? 'Arabadan in' : '';
      if (button.hidden !== !text) button.hidden = !text; if (text && label.textContent !== text) label.textContent = text;
      if (walker.on && ok) helped = Math.max(0, helped - dt);
      const show = walker.on && ok && helped > 0; if (help.hidden === show) { help.hidden = !show; help.textContent = touch() ? 'Solda sürükle: yürü. Sağda sürükle: etrafa bak.' : 'WASD yürü, Shift koş, Boşluk zıpla, fareyle sürükle: etrafa bak'; }
    },

    /** Omuz arkasından takip eden kamera; duvar ve yamaca girmez. */
    camera(dt) {
      const { camera } = view; rest += dt;
      if (rest > 1.4 && walker.speed > 0.8 && allowed()) { const d = wrap(walker.yaw - yaw); if (Math.abs(d) < 2.3) yaw += d * (1 - Math.exp(-1.5 * Math.max(0.22, Math.cos(d)) * dt)); } // yana yürürken kamera kendi çevresinde döndürmesin
      eye.set(pos.x, pos.y + EYE, pos.z);
      dir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const hit = walker.ray(eye, dir, dist + 0.3), far = Math.max(0.6, Math.min(dist, (hit?.timeOfImpact ?? 99) - 0.3));
      const to = eye.clone().addScaledVector(dir, far), floor = ground(to.x, to.z); if (floor !== null && Math.abs(floor - eye.y) < 30 && pos.y > floor - 2) to.y = Math.max(to.y, floor + 0.35);
      if (camSnap) { blend = 1; camSnap = false; }
      blend = Math.min(1, blend + dt / 0.6); const k = blend * blend * (3 - 2 * blend); // arabadan inerken yumuşak geçiş
      camera.up.set(0, 1, 0); camera.position.lerpVectors(from, to, k); camera.lookAt(eye);
      camera.fov += (60 + (walker.speed > RUN * 0.8 ? 4 : 0) - camera.fov) * (1 - Math.exp(-5 * dt)); camera.updateProjectionMatrix();
    },
    /** Menüde gösterilecek nokta */
    get focus() { return walker.on ? { x: pos.x, y: pos.y + RIDE, z: pos.z } : null; },
  };
  return api;
}
