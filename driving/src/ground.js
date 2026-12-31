// Yerin hali: kar haritadaki her yukarı bakan yüzeyi örter, yağmur toprak yolu çamurlaştırır, lastikler iz bırakır.
import * as THREE from 'three';
import { underfoot } from './config.js';

/** Haritanın malzemelerine kar ve çamur ekler. Dönen değerler 0 iken görünüm hiç değişmez. */
export function coverGround(group) {
  const snow = { value: 0 }, mud = { value: 0 }, seen = new Set();
  const patch = (shader) => {
    shader.uniforms.uSnow = snow; shader.uniforms.uMud = mud;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float zemin;\nvarying float vZemin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZemin = zemin;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSnow;\nuniform float uMud;\nvarying float vZemin;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float road = step(0.5, vZemin), dirt = step(1.5, vZemin) * step(vZemin, 2.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.047, 0.022), dirt * uMud * 0.8);
        // yüzün dünyaya göre ne kadar yukarı baktığı: duvarlara kar tutmaz
        vec3 face = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        float up = dot(face, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        // yollar tekerden ezilmiş: çevresinden koyu kalır ki seçilsin
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.84, 0.87, 0.9), vec3(0.5, 0.54, 0.58), road), uSnow * smoothstep(0.15, 0.7, up) * 0.95);
      }`);
  };
  group.traverse((o) => {
    // Su (Phong) kar tutmaz; yalnız Lambert yüzeyler
    for (const m of [o.material].flat()) if (m?.isMeshLambertMaterial && !seen.has(m)) { seen.add(m); m.onBeforeCompile = patch; m.customProgramCacheKey = () => 'yer'; m.needsUpdate = true; }
  });
  return { snow, mud };
}

const MAX = 3000, STEP = 0.5, WIDE = 0.1; // iz parçası sayısı, boyu (m), yarı eni (m)

/** Karda ve çamurda lastik izi: en eski parça silinip yenisi yazılır. */
export function createTrails(scene) {
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(MAX * 18), 3), col = new THREE.BufferAttribute(new Float32Array(MAX * 18), 3);
  geo.setAttribute('position', pos.setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', col.setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(MAX * 18).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'tekerlek izleri'; scene.add(mesh);
  const tone = { snow: new THREE.Color('#a3b1bf'), snowroad: new THREE.Color('#79828c'), mud: new THREE.Color('#1f1209') };
  // Toprak yolun dokusu zeminden biraz yüksekte durur; iz onun da üstünde kalmalı
  const lift = { mud: 0.09, snow: 0.09, snowroad: 0.08 };
  const last = [null, null, null, null];
  let next = 0;

  function add(a, b, color) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * WIDE, nz = (dx / l) * WIDE;
    const q = [[a.x + nx, a.y, a.z + nz], [a.x - nx, a.y, a.z - nz], [b.x + nx, b.y, b.z + nz], [b.x + nx, b.y, b.z + nz], [a.x - nx, a.y, a.z - nz], [b.x - nx, b.y, b.z - nz]];
    q.forEach((p, i) => { pos.array.set(p, next * 18 + i * 3); color.toArray(col.array, next * 18 + i * 3); });
    for (const at of [pos, col]) { at.addUpdateRange(next * 18, 18); at.needsUpdate = true; }
    next = (next + 1) % MAX;
  }

  return {
    mesh,
    clear() { pos.array.fill(0); pos.clearUpdateRanges(); pos.needsUpdate = true; last.fill(null); next = 0; },
    update(vehicle) {
      vehicle.wheels.forEach((w, i) => {
        const kind = w.grounded && underfoot(w.surface, vehicle.cover);
        if (!tone[kind]) { last[i] = null; return; }
        const p = { x: w.point.x, y: w.point.y + lift[kind], z: w.point.z }, from = last[i];
        const d = from ? Math.hypot(p.x - from.x, p.z - from.z) : 0;
        if (from && d < STEP) return;
        if (from && d < 4) add(from, p, tone[kind]); // daha uzunu sıçrama ya da ışınlanmadır
        last[i] = p;
      });
    },
  };
}
