import test from 'node:test';
import assert from 'node:assert/strict';
import { createHead, YAW } from '../src/head.js';

test('kısa dokunuş tıklama, sürükleme baş dönüşü sayılır', () => {
  const h = createHead();
  h.down(1, 100, 100); h.move(1, 102, 101); assert.equal(h.up(1), true); assert.equal(h.yaw, 0);
  h.down(1, 100, 100); h.move(1, 200, 100); assert.ok(h.yaw < 0, 'sağa sürükleyince sağa bakar'); assert.equal(h.up(1), false);
});
test('baş omurga sınırını aşmaz, ikinci parmak karışmaz', () => {
  const h = createHead(); h.down(1, 0, 0); h.move(2, 500, 0); assert.equal(h.yaw, 0);
  h.move(1, -9000, 0); assert.equal(h.yaw, YAW);
});
test('araç giderken yola döner; dururken ya da tutarken dönmez', () => {
  const h = createHead(); const wait = (v) => { for (let i = 0; i < 240; i++) h.update(1 / 60, v); };
  h.down(1, 0, 0); h.move(1, 100, 0); const y = h.yaw; wait(15); assert.equal(h.yaw, y);
  h.up(1); wait(0); assert.equal(h.yaw, y); wait(15); assert.ok(Math.abs(h.yaw) < 0.01);
});
