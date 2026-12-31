// Karakterin telefonu: arabadan inip Q'ya basınca sağ altta ana ekran çıkar; uygulamalar oradan açılır.
// Kamera uygulamasında görünüm karakterin gözüne geçer ve iki kez çizilir: arkaya dünya, telefonun ekranına o kameranın gördüğü.
// Yeni uygulama: phone-call.js gibi bir dosya yaz ({ id, name, color, icon, root, pose, back, close, update }) ve APPS listesine ekle.
import * as THREE from 'three';
import { OUTFITS } from './person.js';
import { createCallApp } from './phone-call.js';
import './phone.css';

const RAISE = 0.4, DIVE = 0.35; // önce kol kalkar, sonra kamera karakterin gözüne geçer (sn)
const FOV = { dik: { on: 56, arka: 62 }, yatay: { on: 44, arka: 48 } };
const ZOOMS = { on: [1, 1.4, 0.8], arka: [1, 2, 4, 0.6] };
const SIZE = { dik: [1200, 1600], yatay: [1600, 1200] }; // kaydedilen fotoğraf (px)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
const icon = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const CAMERA = 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z';
const FLIP = 'M4 12a8 8 0 0 1 13.7-5.6M18 2v5h-5M20 12a8 8 0 0 1-13.7 5.6M6 22v-5h5';
const TURN = 'M9 3h11v11H9zM4 10v11h11';
// Alçak poligonlu el, sağ el için; sol el aynalanır. palm: telefonun arkasında, thumb: önünde
const HAND = {
  palm: '<polygon class="sleeve" points="70,200 150,128 200,150 200,200"/><polygon class="skin2" points="28,96 70,70 112,78 158,132 150,150 92,196 62,176"/><polygon class="skin" points="6,62 30,52 78,74 70,94 24,84"/><polygon class="skin" points="4,98 24,88 72,104 66,124 20,118"/><polygon class="skin" points="12,130 30,122 74,134 70,152 30,148"/>',
  thumb: '<polygon class="skin" points="128,170 82,116 46,104 40,120 58,136 80,148 108,188"/><polygon class="skin2" points="46,104 58,101 72,110 62,118"/>',
};

export function createPhone({ view, foot, sound, track, world, canvas, notice, onCameraClose = () => {} }) {
  const APPS = [createCallApp({ sound })]; // kamera ayrı: tam ekrana geçer
  const root = document.createElement('div'); root.id = 'phone'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Telefon');
  const hand = (cls, side, part) => `<svg class="hand ${cls} ${side}" viewBox="0 0 200 200" aria-hidden="true">${HAND[part]}</svg>`;
  root.innerHTML = `<div id="phone-body">${hand('back', 'right', 'palm')}${hand('back', 'left', 'palm')}
    <div id="phone-screen">
      <div class="bar top"><button type="button" data-phone="home" aria-label="Ana ekrana dön">‹</button><b></b><button type="button" data-phone="turn" aria-label="Telefonu çevir">${icon(TURN)}</button></div>
      <div id="phone-view"><i></i><p role="status"></p><button type="button" data-phone="zoom" aria-label="Yakınlaştır">1×</button></div>
      <div class="bar bottom"><button type="button" data-phone="save" aria-label="Son fotoğrafı yeniden indir" disabled></button><button type="button" data-phone="shoot" aria-label="Fotoğraf çek"></button><button type="button" data-phone="flip" aria-label="Ön ya da arka kamera">${icon(FLIP)}</button></div>
    </div>${hand('front', 'right', 'thumb')}${hand('front', 'left', 'thumb')}</div>
    <p id="phone-help"></p>`;
  document.body.append(root);
  // Ana ekran ve uygulamalar: sağ altta duran telefon
  const pocket = document.createElement('div'); pocket.id = 'pocket'; pocket.hidden = true;
  pocket.setAttribute('role', 'dialog'); pocket.setAttribute('aria-label', 'Telefon');
  pocket.innerHTML = `<div class="status"><span></span><span>Artvin ▮▮▮</span></div>
    <div class="pages"><div class="home"><p class="clock"></p><div class="apps"></div></div></div>
    <div class="nav"><button type="button" data-nav="back" aria-label="Geri">‹</button><button type="button" data-nav="close" aria-label="Telefonu kapat">Kapat</button></div>`;
  document.body.append(pocket);
  const home = pocket.querySelector('.home'), grid = pocket.querySelector('.apps'), pages = pocket.querySelector('.pages');
  const appButton = (app, run) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.app = app.id;
    b.innerHTML = `<i style="background:${app.color}">${icon(app.icon)}</i><span>${app.name}</span>`;
    b.addEventListener('click', () => { b.blur(); run(); }); grid.append(b); return b;
  };
  const cameraApp = appButton({ id: 'camera', name: 'Kamera', color: '#4a4d55', icon: CAMERA }, () => api.camera());
  for (const app of APPS) { app.root.hidden = true; pages.append(app.root); appButton(app, () => show(app.id)); }
  pocket.querySelector('[data-nav=back]').addEventListener('click', (e) => { e.currentTarget.blur(); api.back(); });
  pocket.querySelector('[data-nav=close]').addEventListener('click', (e) => { e.currentTarget.blur(); api.close(); });

  const q = (s) => root.querySelector(s), screen = q('#phone-view'), status = screen.querySelector('p'), title = q('.top b'), zoomBtn = q('[data-phone=zoom]'), thumb = q('[data-phone=save]');

  const button = document.createElement('button'); button.type = 'button'; button.id = 'photo-act';
  button.innerHTML = `${icon('M8 3h8v18H8zM11 18h2')}<span>Telefon</span><kbd>Q</kbd>`; document.getElementById('buttons').append(button);

  const cam = new THREE.PerspectiveCamera(56, 0.75, 0.3, view.camera.far);
  const face = new THREE.Vector3(), dir = new THREE.Vector3(), aim = new THREE.Vector3(), lens = new THREE.Vector3(), eyes = new THREE.Vector3(), at = new THREE.Vector3();
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 60 };
  let open = false, app = 'home', minute = -1, t = 0, mode = 'on', shape = 'dik', zoom = 0, pitch = 0, last = null, said = 0, drag = null, hiss = null;
  const ready = () => app === 'camera' && t >= RAISE + DIVE;
  const current = () => APPS.find((a) => a.id === app);

  /** Ana ekran ya da bir uygulama (kamera hariç) */
  function show(next) {
    current()?.close(); app = next;
    home.hidden = app !== 'home';
    for (const a of APPS) a.root.hidden = a.id !== app;
    pocket.querySelector('[data-nav=back]').hidden = app === 'home';
  }
  /** Kamera görünümünü kapatır; omuz arkası kamerasına yumuşak dönülür */
  function leaveCamera() {
    if (app !== 'camera') return;
    root.hidden = true; root.classList.remove('up', 'live'); document.body.classList.remove('lens'); drag = null; onCameraClose();
  }

  function labels() {
    title.textContent = mode === 'on' ? 'Ön kamera' : 'Arka kamera';
    zoomBtn.textContent = `${String(ZOOMS[mode][zoom]).replace('.', ',')}×`;
  }
  function layout() {
    root.dataset.shape = shape;
    const W = innerWidth, H = innerHeight;
    const long = shape === 'dik' ? Math.min(H * 0.84, W * 0.8 * 2) : Math.min(W * 0.66, H * 0.8 * 2);
    root.style.setProperty('--long', `${Math.round(long)}px`);
  }
  addEventListener('resize', () => { if (open) layout(); });

  /** Deklanşör sesi: iki kısa tık */
  function click() {
    const out = sound.effects; if (!out) return;
    const { ctx, input } = out;
    if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    for (const delay of [0, 0.09]) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = hiss; g.gain.value = 0.5; s.connect(g).connect(input); s.start(ctx.currentTime + delay); }
  }

  function download() {
    if (!last) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(last.blob); a.download = last.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }
  const say = (text) => { status.textContent = text; said = 2.6; };

  /** Fotoğraf: dünya bir an tam boyda çizilip kopyalanır, sonra ekran eski boyuna döner. Tuşa basıldığı anda çalışmalı (pano izni için). */
  function shoot() {
    if (!open || !ready()) return;
    const r = view.renderer, [w, h] = SIZE[shape], ratio = r.getPixelRatio();
    r.setPixelRatio(1); r.setSize(w, h, false);
    r.render(view.scene, cam);
    const shot = document.createElement('canvas'); shot.width = w; shot.height = h; shot.getContext('2d').drawImage(canvas, 0, 0);
    r.setPixelRatio(ratio); r.setSize(innerWidth, innerHeight, false); draw();
    click(); screen.classList.remove('flash'); void screen.offsetWidth; screen.classList.add('flash');

    const d = new Date(), two = (n) => String(n).padStart(2, '0');
    const name = `artvin-rider-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.png`;
    const png = new Promise((done, fail) => shot.toBlob((b) => (b ? done(b) : fail(new Error('resim'))), 'image/png'));
    let copy;
    try { copy = navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(() => true, () => false); } catch { copy = Promise.resolve(false); }
    png.then((blob) => {
      last = { blob, name }; download();
      thumb.disabled = false; thumb.style.backgroundImage = `url(${shot.toDataURL('image/jpeg', 0.5)})`;
      copy.then((ok) => say(ok ? 'İndirildi ve panoya kopyalandı' : 'Fotoğraf indirildi'));
    }, () => say('Fotoğraf kaydedilemedi'));
  }

  function flip() { if (app !== 'camera') return; mode = mode === 'on' ? 'arka' : 'on'; zoom = 0; pitch = mode === 'on' ? 0.1 : 0; labels(); }
  const acts = {
    home: () => api.back(), shoot, flip, save: download,
    turn: () => { shape = shape === 'dik' ? 'yatay' : 'dik'; layout(); },
    zoom: () => { zoom = (zoom + 1) % ZOOMS[mode].length; labels(); },
  };
  for (const b of root.querySelectorAll('[data-phone]')) b.addEventListener('click', () => { b.blur(); acts[b.dataset.phone](); });
  addEventListener('keydown', (e) => { if (open && app === 'camera' && e.code === 'Enter' && !e.repeat) { e.preventDefault(); shoot(); } });
  // Sürükleyince: yana karakter döner (arkadaki manzara değişir), yukarı aşağı telefon kalkıp iner
  root.addEventListener('pointerdown', (e) => { if (e.button > 0 || e.target.closest('button')) return; root.setPointerCapture?.(e.pointerId); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  root.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    if (e.pointerType === 'mouse' && !e.buttons) { drag = null; return; }
    const k = e.pointerType === 'mouse' ? 0.0045 : 0.0065;
    foot.walker.yaw -= (e.clientX - drag.x) * k;
    pitch = mode === 'on' ? clamp(pitch + (e.clientY - drag.y) * k * 0.6, -0.3, 0.6) : clamp(pitch - (e.clientY - drag.y) * k * 0.6, -0.7, 0.9);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  for (const n of ['pointerup', 'pointercancel']) root.addEventListener(n, () => { drag = null; });
  addEventListener('blur', () => { drag = null; });
  root.addEventListener('wheel', (e) => { e.preventDefault(); if (e.deltaY) acts.zoom(); }, { passive: false });

  /** Arkadaki görüntü tam ekran, telefonun ekranı onun üstüne kendi kamerasıyla çizilir. */
  function draw() {
    const r = view.renderer, who = foot.person, box = screen.getBoundingClientRect(), base = canvas.getBoundingClientRect();
    who.group.visible = false; r.render(view.scene, view.camera); // oyuncu kendini dışarıdan görmez
    who.group.visible = mode === 'on';
    r.setScissorTest(true); r.setViewport(box.left, base.bottom - box.bottom, box.width, box.height); r.setScissor(box.left, base.bottom - box.bottom, box.width, box.height);
    r.render(view.scene, cam);
    r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight); who.group.visible = true;
  }

  const api = {
    get open() { return open; }, get app() { return open ? app : null; }, shoot, flip,
    start() {
      if (open) return true;
      if (!foot.on) { notice('Telefon için önce arabadan in', 1.6); return false; }
      if (foot.moving || !foot.walker.grounded || foot.walker.swimming) { notice('Şu an telefonu çıkaramazsın', 1.4); return false; }
      open = true; minute = -1; pocket.hidden = false; show('home');
      document.body.classList.add('phone'); foot.held = true;
      return true;
    },
    /** Kamera uygulaması: telefon göz hizasına kalkar */
    camera() {
      if (!api.start() || app === 'camera') return;
      show('camera'); pocket.hidden = true; document.body.classList.add('lens');
      t = 0; mode = 'on'; zoom = 0; pitch = 0.1; drag = null; said = 0; status.textContent = '';
      shape = innerWidth > innerHeight ? 'yatay' : 'dik'; layout(); labels();
      // Eller karakterin ten rengiyle, kol kıyafetiyle
      const o = OUTFITS[foot.person.outfit]; root.style.setProperty('--sleeve', o.top);
      q('#phone-help').textContent = document.body.classList.contains('touch') ? 'Sürükleyerek açını ayarla' : 'Boşluk: çek · C: ön/arka kamera · Sürükle: açını ayarla · Q: kapat';
    },
    /** Bir adım geri: görüşmeden rehbere, uygulamadan ana ekrana, ana ekrandan dışarı */
    back() {
      if (!open) return;
      if (current()?.back()) return;
      if (app === 'home') return api.close();
      leaveCamera(); pocket.hidden = false; show('home');
    },
    close() {
      if (!open) return;
      leaveCamera(); show('home'); open = false; pocket.hidden = true; document.body.classList.remove('phone'); foot.held = false; foot.person.pose(null);
    },
    toggle() { return open ? (api.close(), true) : api.start(); },
    /** Her karede, foot.frame'den sonra: kolu ve kameraları yerleştirir. */
    update(dt) {
      if (!open) return;
      if (!foot.on) { api.close(); return; }
      if (app !== 'camera') {
        const d = new Date();
        if (d.getMinutes() !== minute) { minute = d.getMinutes(); const now = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); pocket.querySelector('.status span').textContent = home.querySelector('.clock').textContent = now; }
        current()?.update(dt); foot.person.pose(current()?.pose ?? 'hold');
        return;
      }
      t += dt;
      const who = foot.person, p = who.group.position, yaw = who.group.rotation.y, k = ease(clamp(t / RAISE, 0, 1));
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      face.set(p.x, p.y + 1.6, p.z);
      // Selfie: telefon yüzün önünde, hafif sağda ve yukarıda. Arka kamera: göz hizasından ileri
      const side = mode === 'on' ? yaw - 0.28 : yaw, up = mode === 'on' ? pitch + 0.04 : pitch;
      dir.set(Math.sin(side) * Math.cos(up), Math.sin(up), Math.cos(side) * Math.cos(up));
      if (mode === 'on') {
        const hit = foot.walker.ray(face, dir, 0.95), far = clamp((hit?.timeOfImpact ?? 9) - 0.1, 0.4, 0.85); // duvarın içine girmesin
        lens.copy(face).addScaledVector(dir, far);
        const floor = world ? world.hit(lens.x, lens.z)?.y : track.terrainHeight(lens.x, lens.z);
        if (floor != null && p.y > floor - 2) lens.y = Math.max(lens.y, floor + 0.2);
        aim.set(lens.x - fz * 0.22, lens.y - 0.3, lens.z + fx * 0.22); /* kol karenin köşesinden çıksın */ at.set(face.x, face.y - 0.09, face.z);
        eyes.copy(face); cam.position.copy(lens); cam.lookAt(at);
      } else {
        eyes.set(p.x + fx * 0.12, p.y + 1.62, p.z + fz * 0.12);
        lens.copy(eyes).addScaledVector(dir, 0.3); aim.copy(lens); aim.y -= 0.12;
        cam.position.copy(lens); cam.lookAt(at.copy(lens).add(dir));
      }
      who.pose(null); who.aim(aim, k, mode === 'on' ? lens : null);
      const [w, h] = SIZE[shape];
      cam.aspect = w / h; cam.fov = (2 * Math.atan(Math.tan((FOV[shape][mode] * Math.PI) / 360) / ZOOMS[mode][zoom]) * 180) / Math.PI; cam.updateProjectionMatrix();
      if (t > RAISE && root.hidden) { root.hidden = false; void root.offsetWidth; root.classList.add('up'); }
      if (ready()) root.classList.add('live');
      if (said > 0 && (said -= dt) <= 0) status.textContent = '';
    },
    /** Oyuncunun kamerası: üçüncü kişiden karakterin gözüne. foot.camera'dan sonra çağrılır. */
    look(dt) {
      const c = view.camera;
      if (app !== 'camera' || t < RAISE) return; // kol kalkarken dışarıdan bakılır
      const k = ease(clamp((t - RAISE) / DIVE, 0, 1));
      from.p.copy(c.position); from.q.copy(c.quaternion);
      c.position.copy(eyes); c.lookAt(mode === 'on' ? lens : at); const to = c.quaternion.clone();
      c.position.lerpVectors(from.p, eyes, k); c.quaternion.slerpQuaternions(from.q, to, k);
      c.fov += (66 - c.fov) * k; c.updateProjectionMatrix();
    },
    /** true: çizimi telefon yaptı */
    render() { if (!open || !ready()) return false; draw(); return true; },
  };
  button.addEventListener('click', () => { button.blur(); api.toggle(); });
  return api;
}
