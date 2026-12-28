// Haritayı gezmek için basit görüntüleyici (oyunun kendisi değil).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadArtvinMap } from './map.js';
import { PALETTE } from './palette.js';
import { createMapUI, createFly } from './ui.js';
const $ = s => document.querySelector(s);
const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(PALETTE.sky); scene.fog = new THREE.Fog(PALETTE.fog, 900, 9500);
const cam = new THREE.PerspectiveCamera(60, 1, .5, 12000);
scene.add(new THREE.HemisphereLight(PALETTE.sky, PALETTE.surfaces.forest[0], 1.6));
const sun = new THREE.DirectionalLight(PALETTE.sunlight, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -220, right: 220, top: 220, bottom: -220, near: 1, far: 1200 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .6; scene.add(sun, sun.target);
const orbit = new OrbitControls(cam, renderer.domElement); orbit.maxDistance = 6000;
const size = () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const map = await loadArtvinMap().catch(e => { $('#load').textContent = 'Harita yüklenemedi. Sayfayı yenile.'; throw e; }); scene.add(map.group); $('#load').remove();
const fly = createFly({ camera: cam, canvas: renderer.domElement, map }), root = document.body.appendChild(document.createElement('div')); root.style.cssText = 'position:fixed;inset:0;pointer-events:none';
const ui = createMapUI({ root, map, notice: t => { console.log(t); }, flyTo: (x, z) => { ride = null; orbit.enabled = false; fly.enter([x, (map.heightAt(x, z) ?? 0) + 60, z]); } });
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.code === 'KeyM') ui.toggle(); if (e.code === 'KeyF') { if (fly.on) { fly.exit(); views['Rotayı izle'](); } else { orbit.enabled = false; ride = null; fly.enter(cam.position, car.yaw); } } });
const car = { x: 0, y: 0, z: 0, yaw: 0, speed: 14 };
let ride = null; const L = map.meta.landmarks;
const look = (t, d, h) => { ride = null; orbit.enabled = true; orbit.target.set(t[0], t[1], t[2]); cam.position.set(t[0] + d[0], t[1] + h, t[2] + d[1]); orbit.update(); };
const views = {
  'Rotayı izle': () => { ride = { p: map.routes[0].points, s: 4 }; orbit.enabled = false; },
  'Şavşat': () => look(L.center, [520, 620], 300), 'Kale': () => look([L.castle[0], L.castle[1] + 6, L.castle[2]], [95, 85], 32),
  'Vadi': () => { const p = map.routes[0].points[Math.floor(map.routes[0].points.length * .62)]; look(p, [380, 420], 210); }, 'Kuşbakışı': () => look([-4500, 800, -900], [1500, 5200], 3600) };
for (const k in views) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => { document.querySelectorAll('button').forEach(q => q.classList.toggle('on', q === b)); views[k](); }; $('#bar').append(b); }
const clock = new THREE.Clock(), v = new THREE.Vector3(), aim = new THREE.Vector3(); let speed = 14, frames = 0, t0 = 0, fps = 0;
const at = (p, s) => { const i = Math.min(p.length - 2, Math.max(0, Math.floor(s))), f = Math.min(1, s - i); return v.set(...[0, 1, 2].map(k => p[i][k] + (p[i + 1][k] - p[i][k]) * f)); };
function tick(dt = Math.min(.1, clock.getDelta())) {
  let focus = orbit.target;
  if (ride) { ride.s += speed * dt / 6; if (ride.s > ride.p.length - 6) ride.s = 4; const y = at(ride.p, ride.s).y; cam.position.copy(v); cam.position.y = y + 2.6; aim.copy(at(ride.p, ride.s + 4)); aim.y += 1.4; cam.lookAt(aim); focus = cam.position; }
  else if (fly.on) { fly.update(dt); focus = cam.position; }
  else orbit.update();
  if (ride) { const a = at(ride.p, ride.s), [x, y, z] = [a.x, a.y, a.z], b = at(ride.p, ride.s + 1); Object.assign(car, { x, y, z, yaw: Math.atan2(b.x - x, b.z - z), speed: speed }); } ui.update(dt, car);
  sun.position.copy(focus).add(v.set(-320, 520, 260)); sun.target.position.copy(focus);
  map.update(cam); renderer.render(scene, cam);
  frames++; const n = performance.now(); if (n - t0 > 500) { fps = frames * 1000 / (n - t0); frames = 0; t0 = n; $('#info').textContent = `Rakım ${Math.round(cam.position.y)} m · ${Math.round(fps)} kare/sn`; }
}
renderer.setAnimationLoop(() => tick());
window.artvin = { map, ui, fly, car, views, cam, orbit, renderer, tick, THREE, ride: (r, s) => { ride = { p: map.routes[r].points, s }; orbit.enabled = false; }, stop: () => { ride = null; }, look, setSpeed: s => { speed = s; } };
const h = decodeURIComponent(location.hash.slice(1)); [...document.querySelectorAll('button')].find(b => b.textContent === (views[h] ? h : 'Rotayı izle')).click();
