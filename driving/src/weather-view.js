// Havanın görünümü: gök, sis, ışık, bulutlar ve kameranın çevresine yağan yağmur ya da kar.
// Açık havada haritanın alışılmış görünümü aynen kalır.
import * as THREE from 'three';
import { coverGround } from './ground.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v) => Math.min(1, Math.max(0, v));
const wrap = (v, centre, size) => centre + ((((v - centre + size / 2) % size) + size) % size) - size / 2;

function flake() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(16, 16, 14, 0, 7); g.fill();
  return new THREE.CanvasTexture(c);
}

/** view: createScene() sonucu; light: telefonda daha az tanecik */
export function createWeatherView({ scene, sun }, { world, clouds, light = false } = {}) {
  const floor = world && coverGround(world);
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  const base = { sky: scene.background.clone(), fog: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far, sun: sun.intensity, hemi: hemi.intensity };
  const tone = (hex) => new THREE.Color(hex), GREY = tone('#9aa5ac'), WET = tone('#6c7880'), WHITE = tone('#c3cbd1'), MIST = tone('#c6ced0');

  const RAIN = light ? 700 : 1600, SNOW = light ? 900 : 2200;
  const drops = (count, per, span, tall, make) => { // yağış kameranın çevresindeki span x tall x span kutuda döner
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random() * (i % 3 === 1 ? tall : span);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3 * per), 3).setUsage(THREE.DynamicDrawUsage));
    const mesh = make(geo); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
    return { seeds, mesh, geo, count, per, span, tall };
  };
  const rain = drops(RAIN, 2, 36, 22, (g) => new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#dbe6ee', transparent: true, opacity: 0.45, depthWrite: false })));
  const snow = drops(SNOW, 1, 26, 16, (g) => new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff', size: 0.09, map: flake(), alphaTest: 0.5 })));

  const now = { cloud: 0, rain: 0, snow: 0, fog: 0, x: 0, z: 0, white: 0, mud: 0 };
  let goal = { ...now }, clock = 0;

  function fall(d, amount, camera, dt, speed, streak) {
    const n = Math.round(d.count * amount);
    d.mesh.visible = n > 0;
    if (!n) return;
    d.geo.setDrawRange(0, n * d.per);
    const p = d.geo.attributes.position, a = p.array, s = d.seeds, c = camera.position;
    for (let i = 0; i < n; i++) {
      const k = i * 3, sway = streak ? 0 : Math.sin(clock * 1.3 + i) * 0.5;
      s[k] += (now.x + sway) * dt; s[k + 1] -= speed * (0.85 + (i % 7) * 0.05) * dt; s[k + 2] += now.z * dt;
      const x = wrap(s[k], c.x, d.span), y = wrap(s[k + 1], c.y, d.tall), z = wrap(s[k + 2], c.z, d.span), o = k * d.per;
      a[o] = x; a[o + 1] = y; a[o + 2] = z;
      if (streak) { a[o + 3] = x - now.x * streak; a[o + 4] = y + speed * streak; a[o + 5] = z - now.z * streak; }
    }
    p.needsUpdate = true;
  }

  return {
    /** w: fromReport() sonucu. at: true ise geçiş yapmadan uygular. */
    set(w, at = false) {
      goal = { cloud: w.cloud, rain: w.rain, snow: w.snow, fog: w.fog, x: w.wind.x, z: w.wind.z, white: w.ground.snow, mud: w.ground.mud };
      if (at) Object.assign(now, goal);
    },
    /** Her karede, kamera yerleştikten sonra. Dönen değer araç içi ışığı için. */
    update(dt, camera, flying) {
      clock += dt;
      const k = Math.min(1, dt * 0.6);
      for (const key in now) now[key] = lerp(now[key], goal[key], k);
      if (floor) { floor.snow.value = now.white; floor.mud.value = now.mud; }
      const over = clamp((now.cloud - 0.3) / 0.6), { rain: r, snow: s, fog: f } = now;
      scene.background.copy(base.sky).lerp(GREY, over).lerp(WET, r * 0.8).lerp(WHITE, s).lerp(MIST, f);
      scene.fog.color.copy(base.fog).lerp(scene.background, Math.max(over, f));
      let near = lerp(base.near, 500, over), far = lerp(base.far, 7000, over);
      near = lerp(near, 120, r); far = lerp(far, 1600, r);
      near = lerp(near, 40, s); far = lerp(far, 800, s);
      near = lerp(near, 5, f); far = lerp(far, 230, f);
      // Uçuş yukarıdan bakar; orada görüş biraz daha uzun
      scene.fog.near = near; scene.fog.far = flying ? far * 1.55 : far;
      const sunlight = (1 - 0.75 * over) * (1 - 0.2 * Math.max(r, f)), skylight = 1 - 0.08 * over - 0.14 * r;
      sun.intensity = base.sun * sunlight; hemi.intensity = base.hemi * skylight;
      if (clouds) { // bulutlar sisten etkilenmez: rengi elle verilir, sisli havada gizlenir
        clouds.color.setScalar(1).lerp(GREY, over).lerp(WET, r * 0.7);
        clouds.visible = Math.max(f, s, r) < 0.3;
      }
      fall(rain, r, camera, dt, 17, 0.045);
      fall(snow, s, camera, dt, 1.6, 0);
      return { sun: sunlight, sky: skylight };
    },
  };
}
