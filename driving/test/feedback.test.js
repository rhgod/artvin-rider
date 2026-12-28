import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/feedback/store.js';

const memory = (limit = Infinity) => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (v.length > limit) throw new Error('dolu'); m.set(k, v); } }; };
const server = { url: 'https://ornek', key: 'k' }, reply = (status) => async () => ({ ok: status < 300, status });

test('geri bildirim: çevrimdışıyken saklanır, sayfa yeniden açılınca bir kez gönderilir', async () => {
  const storage = memory(), sent = [];
  const off = createStore({ server, storage, request: async () => { throw new Error('ağ yok'); } });
  assert.equal(await off.send({ id: 'a' }), 'waiting');
  const on = createStore({ server, storage, request: async (url, o) => { sent.push([url, JSON.parse(o.body).id]); return { ok: true, status: 201 }; } });
  assert.deepEqual(await Promise.all([on.flush(), on.flush()]), [1, 1]);
  assert.deepEqual(sent, [['https://ornek/rest/v1/feedback', 'a']]);
  assert.equal(createStore({ server, storage }).waiting, 0);
});

test('geri bildirim: ulaşmış kayıt yinelenmez, sunucu reddederse kaybolmaz', async () => {
  assert.equal(await createStore({ server, storage: memory(), request: reply(409) }).send({ id: 'a' }), 'sent');
  const s = createStore({ server, storage: memory(), request: reply(400) });
  assert.equal(await s.send({ id: 'a' }), 'waiting'); assert.equal(await s.flush(), 0); assert.equal(s.waiting, 1);
});

test('geri bildirim: saklanamıyorsa oyuncuya gönderilmiş gibi denmez', async () => {
  const s = createStore({ server, storage: memory(20), request: reply(500) });
  assert.equal(await s.send({ id: 'a', body: 'uzun bir yazı uzun bir yazı' }), 'failed'); assert.equal(s.waiting, 0);
});
