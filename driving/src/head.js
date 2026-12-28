// Sürücü gözünde baş hareketi: sürükleyince başı çevirir, dokunup bırakmak tıklama sayılır.
// Yola bakış, araç giderken bırakıldıktan kısa süre sonra kendiliğinden geri gelir.
export const YAW = 1.9, UP = 0.55, DOWN = 0.75, TAP = 6;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createHead() {
  let id = null, x = 0, y = 0, moved = 0, idle = 0;
  const head = {
    yaw: 0, pitch: 0, // yaw > 0 sola, pitch > 0 yukarı
    get held() { return id !== null; },
    down(pointer, px, py) { if (id !== null) return; id = pointer; x = px; y = py; moved = 0; },
    /** still: baş dönmesin, yalnız tıklama izlensin (ekrana yakınken). */
    move(pointer, px, py, still = false) {
      if (pointer !== id) return;
      const dx = px - x, dy = py - y; x = px; y = py; moved += Math.hypot(dx, dy); idle = 0;
      if (still || moved < TAP) return;
      head.yaw = clamp(head.yaw - dx * 0.0042, -YAW, YAW); head.pitch = clamp(head.pitch - dy * 0.0036, -DOWN, UP);
    },
    /** true: sürükleme değil, tıklama */
    up(pointer) { if (pointer !== id) return false; id = null; idle = 0; return moved < TAP; },
    cancel() { id = null; },
    reset() { id = null; head.yaw = head.pitch = 0; },
    update(dt, speed) {
      idle += dt;
      if (id !== null || idle < 1.2 || Math.abs(speed) < 2) return;
      const k = Math.exp(-3 * dt); head.yaw *= k; head.pitch *= k;
    },
  };
  return head;
}
