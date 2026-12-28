// Çalışan aynalar. Dünya, arkaya bakan küçük bir kamerayla düşük çözünürlükte bir kez daha çizilir.
// Pahalı olmaması için: yalnız görünen aynalar, karede en çok bir tane, saniyede toplam en çok 20 çizim (oyun zorlanıyorsa 10);
// gölgeler ve nesne konumları yeniden hesaplanmaz, ana görüntününkiler kullanılır.
import * as THREE from 'three';

const FAR = 1500, KEY = 'artvin-rider-mirrors';
const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);

/** spots: cockpit.mirrors → [{ mesh, at, w, h, fov, yaw, pitch }] */
export function createMirrors(spots) {
  let on = true, wait = 0, turn = 0;
  try { on = localStorage.getItem(KEY) !== '0'; } catch { /* yoksay */ }
  const euler = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3();
  const list = spots.map((s) => {
    const target = new THREE.WebGLRenderTarget(s.px, Math.round((s.px * s.h) / s.w), { type: THREE.HalfFloatType, samples: 2 });
    const camera = new THREE.PerspectiveCamera(s.fov, s.w / s.h, 0.5, FAR);
    return { ...s, target, camera, live: new THREE.MeshBasicMaterial({ map: target.texture, color: '#e4e8ea' }), plain: s.mesh.material, drawn: false };
  });
  const paint = (m) => { m.mesh.material = on && m.drawn ? m.live : m.plain; };
  const seen = (m, eye) => { v.copy(m.at).project(eye); return v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2; };
  function render(m, renderer, scene, pos, quat, lift) {
    m.camera.position.copy(m.at); m.camera.position.y += lift; m.camera.position.applyQuaternion(quat).add(pos);
    // Kamera zaten -Z'ye, yani aracın arkasına bakar
    m.camera.quaternion.copy(quat).multiply(flip.setFromEuler(euler.set(m.pitch, m.yaw, 0)));
    const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = false;
    renderer.setRenderTarget(m.target); renderer.render(scene, m.camera); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows; scene.matrixWorldAutoUpdate = true; m.drawn = true; paint(m);
  }
  return {
    get on() { return on; },
    set on(value) { on = value; for (const m of list) { m.drawn = false; paint(m); } try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* yoksay */ } },
    /** eye: araç içi kamera; lift: aracın göz yüksekliği farkı; weak: oyun zorlanıyor */
    update(dt, renderer, scene, eye, pos, quat, lift, weak = false) {
      const every = weak ? 0.1 : 0.05;
      if (!on || (wait += dt) < every) return; wait = Math.min(wait - every, every);
      for (let i = 0; i < list.length; i++) { const m = list[(turn + i) % list.length]; if (seen(m, eye)) { turn = (turn + i + 1) % list.length; render(m, renderer, scene, pos, quat, lift); return; } }
    },
  };
}
