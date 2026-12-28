// Arabaların ulaşamadığı ama yayanın dokunduğu yapılar: kale, seyir terası, iskele, köprü korkulukları, taş duvarlar, kaldırımlar.
// Çizilen üçgenler ızgaraya dizilir; yalnız yayanın çevresindekiler çarpışma ağına girer.
const CELL = 12, REACH = 18, SKIP = /^(arazi|dereler|yol |parke|bulut|binalar|town|tabelalar|elektrik|yüksek|uzak)/;

export function createScenery(RAPIER, sim, group, water = []) {
  let cells = null, body = null, at = null;
  const lakes = new Set(water);
  function index() {
    cells = new Map();
    const visit = (o) => {
      if (SKIP.test(o.name) || lakes.has(o.name) || o.isInstancedMesh || o.isLine || o.isSprite) return;
      if (o.isMesh) add(o);
      o.children.forEach(visit);
    };
    group.children.forEach(visit);
  }
  function add(mesh) {
    const p = mesh.geometry.attributes.position, ix = mesh.geometry.index, e = mesh.matrixWorld.elements, n = ix ? ix.count : p.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const t = new Float32Array(9); let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
      for (let k = 0; k < 3; k++) {
        const v = ix ? ix.getX(i + k) : i + k, x = p.getX(v), y = p.getY(v), z = p.getZ(v);
        t[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; t[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; t[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        a = Math.min(a, t[k * 3]); b = Math.max(b, t[k * 3]); c = Math.min(c, t[k * 3 + 2]); d = Math.max(d, t[k * 3 + 2]);
      }
      if (b - a > 120 || d - c > 120) continue;
      for (let u = Math.floor(a / CELL); u <= Math.floor(b / CELL); u++) for (let v = Math.floor(c / CELL); v <= Math.floor(d / CELL); v++) { const key = `${u},${v}`; (cells.get(key) ?? cells.set(key, []).get(key)).push(t); }
    }
  }
  return {
    /** Yaya 6 m'den çok ilerlediyse çevresindeki ağı yeniler. */
    update(x, z) {
      if (at && Math.hypot(x - at[0], z - at[1]) < 6) return;
      if (!cells) index();
      at = [x, z]; const near = new Set();
      for (let u = Math.floor((x - REACH) / CELL); u <= Math.floor((x + REACH) / CELL); u++) for (let v = Math.floor((z - REACH) / CELL); v <= Math.floor((z + REACH) / CELL); v++) for (const t of cells.get(`${u},${v}`) ?? []) near.add(t);
      if (body) { sim.world.removeCollider(body, false); body = null; }
      if (!near.size) return;
      const vertices = new Float32Array(near.size * 9), indices = new Uint32Array(near.size * 3); let k = 0;
      for (const t of near) vertices.set(t, 9 * k++);
      for (let i = 0; i < indices.length; i++) indices[i] = i;
      body = sim.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices).setFriction(0.6));
    },
    clear() { if (body) sim.world.removeCollider(body, false); body = at = null; },
  };
}
