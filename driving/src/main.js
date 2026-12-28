import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { SURFACES } from './config.js';
import { MAPS, loadMap, loadUI } from './maps.js';
import { DT, Simulation } from './simulation.js';
import { createScene } from './scene.js';
import { createChaseCamera } from './camera.js';
import { createCockpit } from './cockpit.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { createScreen } from '../../radio/src/screen.js';
import { createAudioSettings } from './audio-settings.js';
import { createGarage, createPicker } from './garage.js';
import { createTuning } from './tuning.js';
import { STYLES } from './styles.js';
import { autopilot } from './autopilot.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

async function boot() {
  const wanted = params.get('harita') ?? 'test';
  if (MAPS[wanted]) $('menu-text').textContent = MAPS[wanted].intro;
  const [map] = await Promise.all([loadMap(wanted), RAPIER.init()]);
  $('menu-text').textContent = map.intro;
  const BEST = `artvin-rider-best-${map.id}`;
  $('maps').hidden = Object.keys(MAPS).length < 2;
  $('maps').append(...Object.entries(MAPS).map(([id, m]) => {
    const a = document.createElement('a'); a.textContent = m.name; a.href = id === 'test' ? './' : `?harita=${id}`;
    if (id === map.id) a.setAttribute('aria-current', 'true');
    return a;
  }));
  const garage = createGarage((what) => {
    sim.applySetup(garage.setup());
    if (what === 'car') { view.setCar(garage.car); sound.setCar(garage.car); cockpit.setCar(garage.car); sim.respawn(); chase.snap(); }
    if (what !== 'tweak') tuning.refresh();
    refreshPicker();
  });
  const track = map.track, sim = new Simulation(RAPIER, track, garage.setup());
  const view = createScene($('game'), sim, track, map.world), chase = createChaseCamera(view.camera, track), audio = createAudioSettings($('audio')), sound = createSound(audio), cockpit = createCockpit();
  const screen = createScreen({ audio: () => sound.radio }); audio.show('radio');
  const tuning = createTuning(garage), refreshPicker = createPicker(garage, { cars: $('cars'), styles: $('styles'), info: $('pick-info') });
  sound.setCar(garage.car); cockpit.setCar(garage.car);
  let playing = false, noticeUntil = 0, ui = null, fly = null, flying = false, resting = false; // resting: oyun içinde araç menüsü açık

  const notice = (text, seconds = 2) => { $('notice').textContent = text; $('notice').classList.add('on'); noticeUntil = performance.now() + seconds * 1000; };
  const read = createInput((act) => {
    if (act === 'tune') tuning.toggle();
    if (act === 'garage' && started) setResting(!resting);
    const pick = act.startsWith('style') && Object.keys(STYLES)[act.slice(5) - 1];
    if (pick) { garage.setStyle(pick); if (playing) notice(STYLES[pick].name, 1); }
    if (act === 'audio') { screen.close(); audio.toggle(); }
    if (act === 'screen' && playing) { audio.toggle(false); screen.toggle(); }
    if (act === 'mute') { audio.set('mute', !audio.value.mute); if (audio.value.mute) screen.stop(); if (playing) notice(audio.value.mute ? 'Ses kapalı' : 'Ses açık', 1); }
    if (!playing || resting) return;
    if (act === 'map') { screen.close(); ui?.toggle(); } // YouTube penceresinin üstüne bir şey çizilmemeli
    if (act === 'fly' && fly) setFly(!flying);
    if (act === 'reset' && sim.state !== 'finished') sim.respawn(true);
    if (act === 'camera') notice(chase.next(), 1);
  });
  function setFly(on) {
    flying = on;
    if (on) { const f = sim.vehicle.forward; fly.enter(view.camera.position.clone(), Math.atan2(f.x, f.z)); } else { fly.exit(); chase.snap(); }
    document.body.classList.toggle('flying', on);
  }
  if (map.world && loadUI) {
    const teleport = (x, z) => { if (sim.moveTo(x, z)) { chase.snap(); return true; } return false; };
    const mod = await loadUI(), root = document.createElement('div'); root.id = 'map-ui'; $('hud').after(root); root.hidden = true;
    fly = mod.createFly({ camera: view.camera, canvas: $('game'), map: map.world });
    const flyTo = (x, z) => {
      if (ui.open) ui.toggle();
      if (!flying) setFly(true);
      const y = map.world.heightAt(x, z) ?? sim.vehicle.pos.y;
      fly.enter(new Vector3(x, y + 90, z - 120), 0);
    };
    ui = mod.createMapUI({ root, map: map.world, notice, teleport: (x, z) => { if (flying) setFly(false); return teleport(x, z); }, flyTo });
    for (const e of document.querySelectorAll('[data-act=map], [data-act=fly], .has-ui')) e.hidden = false;
  }
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

  let started = false;
  function setResting(on) {
    if (on && (flying || ui?.open)) return;
    resting = on; document.body.classList.toggle('resting', on);
    $('menu').querySelector('h1').textContent = on ? 'Araç ve sürüş' : 'Artvin Rider';
    $('menu-text').hidden = on; $('start').textContent = 'Devam et'; $('menu').hidden = !on;
    $('touch').hidden = on || !document.body.classList.contains('touch');
  }
  const start = () => {
    if (resting) return setResting(false);
    started = true; $('menu-text').hidden = false;
    sim.restart(); playing = true; sound.start();
    $('menu').hidden = true; $('hud').hidden = false; if (ui) $('map-ui').hidden = false; $('touch').hidden = !document.body.classList.contains('touch');
    $('start').blur();
  };
  $('start').addEventListener('click', start);
  $('start').disabled = false; $('start').textContent = 'Sür';

  function finish() {
    let best = null;
    try { best = Number(localStorage.getItem(BEST)) || null; if (!best || sim.time < best) localStorage.setItem(BEST, String(sim.time)); } catch { /* yoksay */ }
    $('menu').querySelector('h1').textContent = map.done;
    $('menu-text').textContent = `Süre ${clock(sim.time)}, düşüş ${sim.falls}. ${!best ? '' : sim.time < best ? `Yeni rekor! Önceki: ${clock(best)}` : `Rekorun: ${clock(best)}`}`;
    $('start').textContent = 'Tekrar sür'; $('menu').hidden = false; $('touch').hidden = true; playing = started = false;
  }

  // Fizik sabit adımla ilerler, görüntü iki adım arasını yumuşatır.
  const a = { p: new Vector3(), q: new Quaternion() }, b = { p: new Vector3(), q: new Quaternion() };
  const pos = new Vector3(), quat = new Quaternion(), idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
  let jammed = 0, last = performance.now(), acc = 0, falls = 0, puff = 0;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1); last = now; acc += dt;
    const paused = playing && (flying || resting || ui?.open);
    const { car, wheels, tail } = view.model;
    const input = !playing || paused ? idle : params.has('auto') ? autopilot(sim, 9) : read();
    if (paused) acc = 0;
    while (acc >= DT) {
      a.p.copy(sim.vehicle.pos); a.q.copy(sim.vehicle.quat);
      sim.step(input); acc -= DT;
      if (sim.respawned) { sim.respawned = false; a.p.copy(sim.vehicle.pos); a.q.copy(sim.vehicle.quat); chase.snap(); }
    }
    const v = sim.vehicle;
    b.p.copy(v.pos); b.q.copy(v.quat);
    pos.lerpVectors(a.p, b.p, acc / DT); quat.slerpQuaternions(a.q, b.q, acc / DT);
    car.position.copy(pos); car.quaternion.copy(quat);
    v.wheels.forEach((w, i) => {
      wheels[i].steer.position.set(w.local.x, w.local.y - w.length, w.local.z);
      wheels[i].steer.rotation.y = w.steer; wheels[i].spin.rotation.x = w.spin;
    });
    tail.color.set(input.brake && v.speed > 0.5 ? '#ff3b2f' : '#7a1512');
    view.cones.forEach((c, i) => { const t = sim.cones[i].translation(), r = sim.cones[i].rotation(); c.position.set(t.x, t.y, t.z); c.quaternion.set(r.x, r.y, r.z, r.w); });

    puff += dt;
    if (puff > 0.03) {
      puff = 0;
      for (const w of v.wheels) {
        if (!w.grounded) continue;
        const loose = !!SURFACES[w.surface].loose;
        if (w.slip > 0.3 || (loose && !w.front && Math.abs(v.speed) > 6 && Math.random() < 0.6)) view.emit(w.point, loose ? '#b7a688' : '#e8e8e4');
      }
    }
    view.updatePuffs(dt);
    // Menüde ve düşerken araç dışarıdan görünür
    const inside = chase.driver && playing && !resting && !sim.falling && !flying;
    car.visible = !inside;
    const showing = (!playing || resting) && !flying;
    if (view.camera.view?.enabled && !showing) view.camera.clearViewOffset();
    if (showing) { chase.showcase(dt, pos, Math.atan2(v.forward.x, v.forward.z)); }
    else if (inside) { const r = screen.radio?.state; cockpit.setScreen(r?.playing ? r.song.title : ''); cockpit.update(dt, v, v.steer, pos, quat, view.camera); chase.snap(); }
    else if (flying) fly.update(dt);
    else chase.update(dt, pos, quat, v.body.linvel(), sim.falling > 0, sim.index);
    const lit = flying ? view.camera.position : pos;
    view.sun.target.position.copy(lit); view.sun.position.copy(lit).add({ x: -70, y: 110, z: -60 });
    sound.update(dt, v, playing && !paused, inside);

    if (sim.falls !== falls) { falls = sim.falls; if (falls) notice('Uçuruma düştün!', 2.4); }
    // Gaza basıp ilerleyemiyorsa çıkış yolunu hatırlat
    jammed = playing && !sim.falling && (input.throttle || input.brake) && Math.abs(v.speed) < 0.7 ? jammed + dt : 0;
    if (jammed > 2.5) { notice(document.body.classList.contains('touch') ? 'Sıkıştın mı? "Yola dön"e bas' : 'Sıkıştın mı? R ile yola dön', 2); jammed = 0; }
    if (noticeUntil && now > noticeUntil) { $('notice').classList.remove('on'); noticeUntil = 0; }
    if (playing) {
      $('time').textContent = clock(sim.time); $('falls').textContent = `Düşüş: ${sim.falls}`;
      $('speed').textContent = Math.round(Math.abs(v.speed) * 3.6);
      $('gear').textContent = v.gear < 0 ? 'G' : v.gear; $('rev').style.width = `${Math.min(100, (100 * v.rpm) / v.setup.car.engine.redline).toFixed(0)}%`;
      $('ride').textContent = `${v.setup.car.name}, ${v.setup.name}`;
      $('surface').textContent = v.grounded ? SURFACES[v.wheels.find((w) => w.grounded).surface].label : 'Havada';
      const left = Math.max(0, track.finish - sim.near.s);
      $('climb-fill').style.height = `${(100 * Math.min(1, sim.near.s / track.finish)).toFixed(1)}%`;
      $('climb-text').textContent = sim.offRoute ? (document.body.classList.contains('touch') ? 'Rota dışı' : 'Rota dışı, dönmek için R') : `${map.goal} ${left < 1000 ? `${Math.round(left / 10) * 10} m` : `${(left / 1000).toFixed(1).replace('.', ',')} km`}`;
      if (sim.state === 'finished') finish();
    }
    const h = v.forward;
    if (playing) ui?.update(dt, { x: pos.x, y: pos.y, z: pos.z, yaw: Math.atan2(h.x, h.z), speed: v.speed });
    map.world?.update(view.camera);
    view.renderer.render(view.scene, view.camera);
    if (inside) cockpit.draw(view.renderer);
    requestAnimationFrame(frame);
  }
  if (params.has('auto')) window.artvin = { garage, chase, sim, view, track, start };
  requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error(e);
  $('start').textContent = 'Oyun açılamadı';
  $('menu-text').textContent = 'Tarayıcın 3D grafikleri açamadı. Güncel bir Chrome, Edge ya da Firefox ile dene.';
});
