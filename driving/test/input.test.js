// Takılı kalan tuşlar: tarayıcının "tuş kalktı" haberini vermediği durumlar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeys } from '../src/input.js';

const make = () => {
  const target = new EventTarget(), keys = createKeys({ KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ShiftLeft: 'run', ShiftRight: 'run' }, target);
  const send = (type, code, more = {}) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, ...more }));
  return { keys, send, target };
};

test('aynı işi yapan iki tuştan biri kalkınca öteki sürer', () => {
  const { keys, send } = make(); send('keydown', 'KeyW'); send('keydown', 'ArrowUp'); send('keyup', 'ArrowUp');
  assert.ok(keys.on('up')); send('keyup', 'KeyW'); assert.ok(!keys.on('up'));
});
test('pencere odağı gidince ya da sağ tık menüsü açılınca tuş takılmaz, basılıysa tekrarla geri gelir', () => {
  for (const lost of ['blur', 'contextmenu']) {
    const { keys, send } = make(); send('keydown', 'KeyW'); send(lost); assert.ok(!keys.on('up'), lost);
    send('keydown', 'KeyW', { repeat: true }); assert.ok(keys.on('up'));
  }
});
test('kalktığı bildirilmeyen Shift ilk olayda düzelir', () => {
  const { keys, send } = make(); send('keydown', 'ShiftLeft', { shiftKey: true }); assert.ok(keys.on('run'));
  send('keydown', 'KeyW'); assert.ok(!keys.on('run')); assert.ok(keys.on('up'));
});
test('Mac: Cmd ile birlikte basılan tuş takılmaz', () => {
  const { keys, send } = make(); send('keydown', 'KeyW'); send('keydown', 'MetaLeft', { metaKey: true }); send('keyup', 'MetaLeft'); assert.ok(!keys.on('up'));
});
test('inip binerken basılı tuş, bırakılıp yeniden basılınca sayılır; Shift sürer', () => {
  const { keys, send } = make(); send('keydown', 'ShiftLeft', { shiftKey: true }); send('keydown', 'KeyW', { shiftKey: true }); keys.release();
  assert.ok(!keys.on('up')); assert.ok(keys.on('run')); send('keydown', 'KeyW', { repeat: true, shiftKey: true }); assert.ok(!keys.on('up'));
  send('keyup', 'KeyW', { shiftKey: true }); send('keydown', 'KeyW', { shiftKey: true }); assert.ok(keys.on('up'));
});
