import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { SURFACES } from './config.js';
import { createTrails } from './ground.js';
import { MAPS, loadMap, loadUI } from './maps.js';
import { DT, Simulation } from './simulation.js';
import { createScene } from './scene.js';
import { createChaseCamera } from './camera.js';
import { createCockpit } from './cockpit.js';
import { createHead } from './head.js';
import { createMirrors } from './mirrors.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { createScreen } from '../../radio/src/screen.js';
import { createAudioSettings } from './audio-settings.js';
import { createGarage, createPicker } from './garage.js';
import { createMenu, twoStep } from './menu.js';
import { createTips } from './tips.js';
import { createNews, VERSION } from './news.js';
import { createWeatherPicker } from './weather-picker.js';
import { createTuning } from './tuning.js';
import { createOnFoot } from './foot/on-foot.js';
import { createPhone } from './foot/phone.js';
import { createFeedback } from './feedback/form.js';
import { STYLES } from './styles.js';
import { autopilot } from './autopilot.js';
import { PRESETS, describe, fetchWeather, fromReport } from './weather.js';
import { createWeatherView } from './weather-view.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const far = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

const news = createNews(); // yükleme sürerken okunabilsin
for (const e of document.querySelectorAll('.version')) e.textContent = `Beta ${VERSION}`;

/** Levhadaki yollar: seçili olan düz ok, öteki sayfayı o yolla açan bağlantı */
function drawSign(current) {
  $('maps').replaceChildren(...Object.entries(MAPS).sort(([a], [b]) => (b === current) - (a === current)).map(([id, m]) => {
    const on = id === current, row = document.createElement(on ? 'div' : 'a'), add = (tag, text) => Object.assign(row.appendChild(document.createElement(tag)), { textContent: text });
    row.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${on ? 'M12 21V4M5 11l7-7 7 7' : 'M4 21v-7a4 4 0 0 1 4-4h12M14 4l6 6-6 6'}"/></svg>`;
    if (on) row.setAttribute('aria-current', 'true'); else row.href = `?harita=${id}`;
    add('b', m.name); if (m.road) add('em', m.road); add('span', `${String(m.km).replace('.', ',')} km`); return row;
  }));
}

async function boot() {
  const wanted = params.get('harita') ?? (MAPS.savsat ? 'savsat' : 'test');
  if (MAPS[wanted]) { drawSign(wanted); $('menu-text').textContent = MAPS[wanted].intro; }
  const [map] = await Promise.all([loadMap(wanted), RAPIER.init()]);
  drawSign(map.id);
  const BEST = `artvin-rider-best-${map.id}${map.record ?? ''}`;
  const garage = createGarage((what) => {
    sim.applySetup(garage.setup());
    if (what === 'car') { view.setCar(garage.car); sound.setCar(garage.car); cockpit.setCar(garage.car); if (foot.on) foot.toCar(); else { sim.respawn(); chase.snap(); } }
    if (what !== 'tweak') tuning.refresh();
    refreshPicker();
  });
  const track = map.track, sim = new Simulation(RAPIER, track, garage.setup());
  const view = createScene($('game'), sim, track, map.world), chase = createChaseCamera(view.camera, track), audio = createAudioSettings($('audio')), sound = createSound(audio), cockpit = createCockpit();
  const screen = createScreen({ audio: () => sound.radio }); audio.show('radio');
  const head = createHead(), mirrors = createMirrors(cockpit.mirrors);
  const tuning = createTuning(garage, mirrors), refreshPicker = createPicker(garage, { cars: $('cars'), styles: $('styles'), carFacts: $('car-facts'), carInfo: $('car-info'), styleInfo: $('style-info'), carNow: $('tab-car').lastChild, styleNow: $('tab-style').lastChild });
  sound.setCar(garage.car); cockpit.setCar(garage.car);
  let playing = false, noticeUntil = 0, ui = null, fly = null, flying = false, resting = false; // resting: oyun içinde araç menüsü açık

  const notice = (text, seconds = 2) => { $('notice').textContent = text; $('notice').classList.add('on'); noticeUntil = performance.now() + seconds * 1000; };
  const read = createInput((act) => {
    if (feedback.open || news.open) return;
    if (act === 'news') return news.show();
    if (phone.open) { // telefon elindeyken tuşlar onun; başka bir şey açılacaksa önce telefon kapanır
      if (act === 'jump') return phone.shoot();
      if (act === 'camera' && phone.app === 'camera') return phone.flip();
      if (act === 'back') return phone.back();
      if (act === 'photo' || act === 'foot') return phone.close();
      if (act === 'reset' || act.startsWith('style') || act === 'restart' || act === 'home') return;
      if (act !== 'mute' && act !== 'full' && !(act === 'camera' && phone.app !== 'camera')) phone.close();
    }
    if (act === 'back') return back();
    if (act === 'menu') { if (!started) { if (!playing) start(); } else if (!flying && !ui?.open) { audio.toggle(false); setResting(!resting); } }
    if (act === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
    if (act === 'restart' && resting) twoStep(document.querySelector('#acts [data-act=restart]'), () => { setResting(false); start(); });
    if (act === 'home' && resting) twoStep(document.querySelector('#acts [data-act=home]'), () => { setResting(false); showHome('Artvin Rider', '', 'Sür'); });
    if (resting && /^(feedback|fly|map|screen)$/.test(act)) setResting(false); // moladan seçilen iş oyunun içinde açılır
    if (act === 'feedback' && feedback.ready) { if (near) leaveScreen(); if (playerOn()) screen.close(); audio.toggle(false); feedback.start(); }
    if (act === 'tune') tuning.toggle();
    if (act === 'garage' && started) { setResting(!resting); if (resting) menu.show('car'); }
    const pick = act.startsWith('style') && Object.keys(STYLES)[act.slice(5) - 1];
    if (pick) { garage.setStyle(pick); if (playing) notice(STYLES[pick].name, 1); }
    if (act === 'audio') { near = false; screen.close(); audio.toggle(); }
    if (act === 'screen' && playing) { audio.toggle(false); if (!inside) screen.toggle(); else if (near) leaveScreen(); else near = true; }
    if (act === 'mute') { audio.set('mute', !audio.value.mute); if (audio.value.mute) screen.stop(); if (playing) notice(audio.value.mute ? 'Ses kapalı' : 'Ses açık', 1); }
    if (!playing || resting) return;
    if (act === 'map') { screen.close(); ui?.toggle(); } // YouTube penceresinin üstüne bir şey çizilmemeli
    if (act === 'fly' && fly) setFly(!flying);
    if (act === 'foot' && !flying && !ui?.open) toggleFoot();
    if (act === 'jump' && !flying && !ui?.open) foot.jump();
    if (act === 'photo' && !flying && !ui?.open) phone.start();
    if (act === 'reset' && sim.state !== 'finished' && !foot.moving) { if (foot.on) foot.toCar(); else sim.respawn(true); }
    if (act === 'camera') notice(foot.on ? foot.zoom() : chase.next(), 1);
  });
  // Sürücü gözünde orta ekran: tıklayınca (ya da K) kamera yaklaşır, gerçek ekran tam üstüne oturur.
  let inside = false, near = false, dive = 0, docked = false;
  const panel = document.querySelector('section.car-screen'), playerOn = () => !!panel.querySelector('iframe');
  // Uzaklaşınca YouTube/Spotify susmasın: oynatıcı köşedeki küçük pencerede görünür kalır. Başka bir şey açıksa ekran kapanır.
  function leaveScreen() { near = false; if (docked) { undock(); if (!playerOn()) screen.close(); } }
  function undock() { docked = false; panel.classList.remove('at-dash'); panel.style.cssText = ''; }
  function placeScreen() {
    const r = cockpit.screenRect(), w = r.right - r.left, h = Math.min(innerHeight - 16, Math.max(r.bottom - r.top, 340)), y = Math.max(8, Math.min(innerHeight - h - 8, (r.top + r.bottom - h) / 2));
    panel.style.cssText = `left:${r.left.toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`;
  }
  function moveScreen(dt) {
    if (!inside || ui?.open) { if (near || docked) leaveScreen(); dive = 0; }
    else dive = Math.max(0, Math.min(1, dive + (near ? dt : -dt) / 0.45));
    if (docked && !screen.isOpen) { undock(); near = false; } // "Kapat" düğmesi
    document.body.classList.toggle('at-screen', near);
  }
  // Arabadan inip yürüme: foot/
  const foot = createOnFoot({ RAPIER, sim, track, view, world: map.world, sound, notice, canvas: $('game'), waterLevel: map.waterLevel, allowed: () => playing && !resting && !flying && !ui?.open && !feedback.open, act: () => toggleFoot(),
    seated: () => { read.release(); chase.snap(); glide.from(view.camera); toggleLabel(); } });
  // Karakterin telefonu (foot/phone.js). Fotoğraf kamerası kapanınca görünüm omuz arkasına yumuşak döner
  const phone = createPhone({ view, foot, sound, track, world: map.world, canvas: $('game'), notice, onCameraClose: () => { read.release(); glide.from(view.camera); } });
  function toggleFoot() { if (!foot.toggle()) return; read.release(); toggleLabel(); }
  // Arabaya binince kamera yayadan araca yumuşak geçer
  const glide = { t: 1, p: new Vector3(), q: new Quaternion(), from(c) { this.t = 0; this.p.copy(c.position); this.q.copy(c.quaternion); }, apply(c, dt) {
    if (this.t >= 1) return; this.t = Math.min(1, this.t + dt / 0.55); const k = 1 - this.t * this.t * (3 - 2 * this.t); c.position.lerp(this.p, k); c.quaternion.slerp(this.q, k);
  } };
  function toggleLabel() { document.querySelector('#buttons [data-act=reset] span').textContent = foot.on ? 'Arabaya dön' : 'Yola dön'; }
  // Geri bildirim: feedback/. Konum, o an izlenen şeyindir: araba, karakter ya da uçuş kamerası
  const feedback = createFeedback({ canvas: $('game'), notice, where: () => {
    const cam = view.camera.position, look = view.camera.getWorldDirection(new Vector3()), me = flying ? cam : foot.on ? foot.pos : sim.vehicle.pos, r = (n, d = 2) => Number(n.toFixed(d)), at = (p) => [r(p.x), r(p.y), r(p.z)];
    const [lat, lon] = map.world?.toLatLon(me.x, me.z) ?? [null, null];
    let by = null; for (const s of ui?.spots ?? []) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (!by || d < by.d) by = { d, name: s.name }; }
    return {
      label: by ? `${by.name}${by.d > 60 ? `, ${by.d < 950 ? `${Math.round(by.d / 10) * 10} m` : `${(by.d / 1000).toFixed(1).replace('.', ',')} km`} uzağı` : ''}` : map.name,
      lat, lon, x: r(me.x), y: r(me.y), z: r(me.z),
      details: {
        version: __VERSION__, release: VERSION, map: map.id, mode: !playing ? 'menu' : flying ? 'ucus' : foot.on ? 'yaya' : 'araba', mapOpen: !!ui?.open, camera: at(cam), look: at(look), fov: r(view.camera.fov, 0),
        car: garage.car, style: sim.vehicle.setup.name, speed: r(sim.vehicle.speed * 3.6, 0), weather: sky && describe(sky), carAt: at(sim.vehicle.pos), time: r(sim.time, 1), falls: sim.falls,
        screen: [innerWidth, innerHeight, devicePixelRatio], browser: navigator.userAgent.slice(0, 300),
      },
    };
  } });
  for (const e of document.querySelectorAll('[data-act=feedback], .has-feedback')) e.hidden = !feedback.ready;
  const canvas = $('game'), looking = () => inside && !ui?.open;
  canvas.addEventListener('pointerdown', (e) => { if (!looking() || e.button) return; canvas.setPointerCapture?.(e.pointerId); head.down(e.pointerId, e.clientX, e.clientY); });
  canvas.addEventListener('pointermove', (e) => {
    if (head.held && e.pointerType === 'mouse' && !e.buttons) head.cancel(); // düğmenin kalktığı haberi kaybolmuş
    if (head.held) head.move(e.pointerId, e.clientX, e.clientY, near);
    canvas.style.cursor = !looking() ? '' : head.held ? 'grabbing' : !near && cockpit.hitsScreen(e.clientX, e.clientY) ? 'pointer' : '';
  });
  canvas.addEventListener('pointerup', (e) => { if (!head.up(e.pointerId) || !looking()) return; if (near) leaveScreen(); else if (cockpit.hitsScreen(e.clientX, e.clientY)) { audio.toggle(false); near = true; } });
  canvas.addEventListener('pointercancel', () => head.cancel());
  canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // sağ tık menüsü açıkken tuşların kalktığı görülmez
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && near) { leaveScreen(); e.stopImmediatePropagation(); } }, true);
  function setFly(on) {
    flying = on;
    if (on) { const f = sim.vehicle.forward; fly.enter(view.camera.position.clone(), Math.atan2(f.x, f.z)); } else { fly.exit(); chase.snap(); foot.snap(); }
    document.body.classList.toggle('flying', on);
  }
  if (map.world && loadUI) {
    const teleport = (x, z) => { if (foot.on) { foot.enter(); toggleLabel(); } if (sim.moveTo(x, z)) { chase.snap(); return true; } return false; };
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
  if (matchMedia('(pointer: coarse)').matches) { document.body.classList.add('touch'); $('screen-hint').textContent = 'Geri dönmek için ekranın dışına dokun'; }

  const touch = document.body.classList.contains('touch');
  const menu = createMenu((tab) => { if (tab === 'person') chase.angle = 0.25; }), tips = createTips({ el: $('tip'), touch, map: !!ui });
  $('full').hidden = !document.fullscreenEnabled;
  document.addEventListener('fullscreenchange', () => { $('full').lastElementChild.textContent = document.fullscreenElement ? 'Küçült' : 'Tam ekran'; });

  let started = false;
  /** Esc: en üstteki şeyi kapatır; kapatacak bir şey yoksa mola verir ya da moladan çıkar. Haritanın kendi Esc'i var. */
  function back() {
    if (!$('audio').hidden) audio.toggle(false);
    else if (tuning.open) tuning.toggle();
    else if (!started || ui?.open) return;
    else if (flying) setFly(false);
    else if (screen.isOpen && !resting) screen.close();
    else setResting(!resting);
  }
  function showHome(title, text, label) {
    foot.enter(); toggleLabel(); screen.close(); audio.toggle(false); playing = started = false;
    $('menu').querySelector('h1').textContent = title; $('menu-text').textContent = text; $('start').textContent = label;
    $('menu').hidden = false; $('hud').hidden = $('touch').hidden = true; if (ui) $('map-ui').hidden = true;
  }
  /** Molada levha kalan yolu gösterir */
  function signKm(left) { $('maps').querySelector('[aria-current] span').textContent = left ? far(Math.max(0, track.finish - sim.near.s)) : `${String(map.km).replace('.', ',')} km`; }
  function setResting(on) {
    if (on && (flying || ui?.open)) return;
    resting = on; document.body.classList.toggle('resting', on);
    $('menu').querySelector('h1').textContent = on ? 'Mola' : 'Artvin Rider';
    $('menu-text').textContent = `Süre ${clock(sim.time)}, düşüş ${sim.falls}`; signKm(on); $('start').textContent = 'Devam et'; $('menu').hidden = !on; $('menu-body').scrollTop = 0;
    if (on) { near = false; if (!playerOn()) screen.close(); } else { audio.toggle(false); if (tuning.open) tuning.toggle(); }
    $('touch').hidden = on || !document.body.classList.contains('touch');
  }
  const start = () => {
    if (resting) return setResting(false);
    started = true; foot.enter(); toggleLabel(); audio.toggle(false);
    sim.restart(); chase.snap(); playing = true; sound.start();
    $('menu').hidden = true; $('hud').hidden = false; if (ui) $('map-ui').hidden = false; $('touch').hidden = !document.body.classList.contains('touch');
    $('start').blur();
  };
  $('start').addEventListener('click', start);
  $('start').disabled = false; $('start').textContent = 'Sür'; $('menu-text').textContent = ''; $('menu').classList.remove('loading');

  function finish() {
    let best = null;
    try { best = Number(localStorage.getItem(BEST)) || null; if (!best || sim.time < best) localStorage.setItem(BEST, String(sim.time)); } catch { /* yoksay */ }
    showHome(map.done, `Süre ${clock(sim.time)}, düşüş ${sim.falls}. ${!best ? '' : sim.time < best ? `Yeni rekor! Önceki: ${clock(best)}` : `Rekorun: ${clock(best)}`}`, 'Tekrar sür');
  }

  // Artvin'in o anki havası (yalnız gerçek haritada). ?hava=kar gibi yazılırsa o hava denenir.
  const weather = map.world && createWeatherView(view, { world: map.world.group, clouds: map.world.group.getObjectByName('bulut')?.material, light: touch });
  const trails = map.world && createTrails(view.scene);
  // Menüdeki seçim: boşsa Artvin'in canlı havası (her açılışta böyle başlar), doluysa o hava
  let sky = null, live = null, failed = false, choice = PRESETS[params.get('hava')] ? params.get('hava') : '';
  function showWeather(now = false) {
    const w = choice ? fromReport(PRESETS[choice]) : live, next = w ?? fromReport(PRESETS.acik); // canlı hava yoksa olağan açık hava
    picker.draw({ choice, live, failed });
    $('weather').hidden = !w; if (w) $('weather').textContent = choice ? w.label : describe(w);
    weather.set(next, now || !sky); sky = next; sim.vehicle.cover = next.ground;
  }
  const picker = weather && createWeatherPicker($('pane-weather'), $('tab-weather'), (id) => { if (id === choice) return; choice = id; showWeather(true); trails.clear(); }); // elle seçilen hava hemen gelir, eski izler silinir
  if (weather) {
    $('tab-weather').hidden = false;
    const refresh = () => fetchWeather().then((w) => { if (w) live = w; else failed = true; showWeather(); });
    showWeather(); refresh(); setInterval(refresh, 15 * 60_000);
  }

  // Fizik sabit adımla ilerler, görüntü iki adım arasını yumuşatır.
  const a = { p: new Vector3(), q: new Quaternion() }, b = { p: new Vector3(), q: new Quaternion() };
  a.p.copy(sim.vehicle.pos); a.q.copy(sim.vehicle.quat); // yoksa ilk karede araba haritanın dışında görünür
  const pos = new Vector3(), quat = new Quaternion(), idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0, run: false };
  let jammed = 0, last = performance.now(), acc = 0, falls = 0, puff = 0;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1); last = now; acc += dt;
    const paused = playing && (flying || resting || ui?.open || feedback.open || news.open);
    const { car, wheels, tail } = view.model;
    const held = params.has('auto') ? null : read(); // molada da okunur: oyun kolunun menü düğmesi çalışsın
    const input = !playing || paused ? idle : held ?? autopilot(sim, 9);
    if (paused) acc = 0;
    while (acc >= DT) {
      a.p.copy(sim.vehicle.pos); a.q.copy(sim.vehicle.quat);
      acc -= DT; if (foot.on) { foot.step(DT, input); continue; }
      sim.step(input);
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
    tail.color.set(!foot.on && input.brake && v.speed > 0.5 ? '#ff3b2f' : '#7a1512');
    view.cones.forEach((c, i) => { const t = sim.cones[i].translation(), r = sim.cones[i].rotation(); c.position.set(t.x, t.y, t.z); c.quaternion.set(r.x, r.y, r.z, r.w); });

    puff += dt;
    if (puff > 0.03) {
      puff = 0;
      for (const w of v.wheels) {
        if (!w.grounded) continue;
        const under = sim.vehicle.feel(w.surface), loose = !!under.loose;
        if (w.slip > 0.3 || (loose && !w.front && Math.abs(v.speed) > 6 && Math.random() < 0.6)) view.emit(w.point, sim.vehicle.cover?.snow > 0.3 ? '#f2f5f8' : under === SURFACES.mud ? '#6b4d33' : loose ? '#b7a688' : '#e8e8e4');
      }
    }
    view.updatePuffs(dt);
    if (!foot.on) trails?.update(v);
    // Menüde ve düşerken araç dışarıdan görünür
    const was = inside; inside = chase.driver && playing && !resting && !sim.falling && !flying && !foot.on;
    car.visible = !inside; if (inside !== was) head.reset(); moveScreen(dt);
    const showing = (!playing || resting) && !flying;
    if (phone.open && (showing || flying || ui?.open || feedback.open)) phone.close();
    if (view.camera.view?.enabled && !showing) view.camera.clearViewOffset();
    foot.frame(dt, acc / DT, { menu: showing, playing });
    phone.update(dt);
    if (showing) {
      const who = foot.person.group, person = menu.tab === 'person' && who.visible; // Karakter sekmesinde kamera ona yaklaşır
      if (person) chase.showcase(dt, { x: who.position.x, y: who.position.y + 0.85, z: who.position.z }, who.rotation.y, 0.62);
      else chase.showcase(dt, foot.focus ?? pos, foot.on ? foot.yaw : Math.atan2(v.forward.x, v.forward.z));
      foot.snap();
    }
    else if (inside) { const r = screen.radio?.state; cockpit.setScreen(r?.playing ? r.song.title : ''); head.update(dt, v.speed); cockpit.update(dt, v, v.steer, pos, quat, view.camera, head, dive); chase.snap(); glide.t = 1;
      if (near && dive === 1) { if (!docked) { docked = true; screen.open(); panel.classList.add('at-dash'); } placeScreen(); } }
    else if (flying) { if (!feedback.open) fly.update(dt); }
    else if (foot.on) { foot.camera(dt); if (phone.app === 'camera') phone.look(); else glide.apply(view.camera, dt); }
    else { chase.update(dt, pos, quat, v.body.linvel(), sim.falling > 0, sim.index); glide.apply(view.camera, dt); }
    const lit = flying ? view.camera.position : foot.on ? foot.pos : pos;
    view.sun.target.position.copy(lit); view.sun.position.copy(lit).add({ x: -70, y: 110, z: -60 });
    sound.update(dt, v, playing && !paused, inside, foot.on);

    if (sim.falls !== falls) { falls = sim.falls; if (falls) notice('Uçuruma düştün!', 2.4); }
    // Gaza basıp ilerleyemiyorsa çıkış yolunu hatırlat
    jammed = playing && !foot.on && !sim.falling && (input.throttle || input.brake) && Math.abs(v.speed) < 0.7 ? jammed + dt : 0;
    if (jammed > 2.5) { notice(document.body.classList.contains('touch') ? 'Sıkıştın mı? "Yola dön"e bas' : 'Sıkıştın mı? R ile yola dön', 2); jammed = 0; }
    if (noticeUntil && now > noticeUntil) { $('notice').classList.remove('on'); noticeUntil = 0; }
    if (playing) {
      $('time').textContent = clock(sim.time); $('falls').textContent = `Düşüş: ${sim.falls}`;
      $('speed').textContent = Math.round(Math.abs(v.speed) * 3.6);
      $('gear').textContent = v.gear < 0 ? 'G' : v.gear; $('rev').style.width = `${Math.min(100, (100 * v.rpm) / v.setup.car.engine.redline).toFixed(0)}%`;
      $('surface').textContent = v.grounded ? v.feel(v.wheels.find((w) => w.grounded).surface).label : 'Havada';
      const left = Math.max(0, track.finish - sim.near.s);
      $('climb-fill').style.width = `${(100 * Math.min(1, sim.near.s / track.finish)).toFixed(1)}%`;
      $('climb-text').textContent = sim.offRoute ? (document.body.classList.contains('touch') ? 'Rota dışı' : 'Rota dışı, dönmek için R') : `${map.goal} ${far(left)}`;
      if (sim.state === 'finished') finish();
    }
    tips.step(dt, { ok: playing && !paused && !foot.on && !sim.falling && !near && !screen.isOpen && $('audio').hidden, speed: Math.abs(v.speed) });
    const h = v.forward;
    const car2 = { x: pos.x, y: pos.y, z: pos.z, yaw: Math.atan2(h.x, h.z), speed: v.speed, parked: null }, me = foot.pos;
    if (playing) ui?.update(dt, foot.on ? { x: me.x, y: me.y, z: me.z, yaw: foot.yaw, speed: foot.speed, parked: car2 } : car2);
    map.world?.update(view.camera);
    if (weather) cockpit.setLight(weather.update(dt, view.camera, flying));
    if (inside && dive < 1) mirrors.update(dt, view.renderer, view.scene, cockpit.camera, pos, quat, cockpit.lift, map.world?.quality < 0.7);
    if (!phone.render()) view.renderer.render(view.scene, view.camera);
    if (inside) cockpit.draw(view.renderer);
    feedback.capture();
    requestAnimationFrame(frame);
  }
  if (params.has('auto') || params.has('dev')) window.artvin = { map, get ui() { return ui; }, menu, cockpit, mirrors, head, foot, phone, garage, chase, feedback, sim, view, track, start };
  requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error(e);
  $('start').textContent = 'Oyun açılamadı';
  $('menu-text').textContent = 'Tarayıcın 3D grafikleri açamadı. Güncel bir Chrome, Edge ya da Firefox ile dene.';
});
