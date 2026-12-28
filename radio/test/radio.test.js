import test from 'node:test';
import assert from 'node:assert/strict';
import { midi, parse, transpose } from '../src/notation.js';
import { createRadio } from '../src/radio.js';
import { parseLink } from '../src/screen.js';
import song, { SHEET as ATA } from '../songs/ata-bari.js';
import karsida, { SHEET as KARSIDA } from '../songs/karsida-cevirmeler.js';
import cilveloy, { SHEET as CILVELOY } from '../songs/cilveloy.js';

const range = (sheet) => [...new Set(sheet.flatMap((l) => parse(l).map((n) => n.note)))].sort((a, b) => midi(a) - midi(b));

test('nota adları ve çarpma doğru okunur', () => {
  assert.equal(midi('A4'), 69); assert.equal(midi('Bb4'), 70); assert.equal(midi('C#5'), 73);
  assert.equal(transpose('Bb4', 12), 'Bb5');
  assert.deepEqual(parse('Bb4~A4:4 r:2 G4:1'), [{ t: 0, d: 0.5, note: 'Bb4' }, { t: 0.5, d: 3.5, note: 'A4' }, { t: 6, d: 1, note: 'G4' }]);
});

test('her ölçü tam ve vuruşlar yerinde başlar', () => {
  for (const [sheet, bar, beats] of [[ATA, 24, [0, 6, 12, 18]], [KARSIDA, 20, [0, 4, 8, 14]], [CILVELOY, 12, [0, 6]]]) for (const [i, line] of sheet.entries()) {
    const total = line.trim().split(/\s+/).reduce((a, x) => a + Number(x.split(':')[1]), 0);
    assert.equal(total, bar, `ölçü ${i + 1}`);
    const starts = parse(line).map((n) => n.t);
    for (const beat of beats) assert.ok(starts.includes(beat), `${line}, vuruş ${beat}`);
  }
});

test('Artvin ezgileri TRT kâğıtlarındaki seslerde', () => {
  assert.deepEqual(range(ATA), ['G4', 'A4', 'Bq4', 'C5', 'D5', 'E5']);
  assert.deepEqual(range(KARSIDA), ['B4', 'C5', 'D5', 'Eb5', 'F#5']); // arşiv: Si-Fa#, karar Si
  assert.deepEqual(range(CILVELOY), ['A4', 'Bq4', 'C5', 'D5', 'E5']);
  assert.equal(KARSIDA.length, 24);
});

test('aynı seste notalar üst üste binmez ve şarkının içinde kalır', () => {
  for (const s of [song, karsida, cilveloy]) for (const voice of ['lead', 'second', 'high', 'bass']) {
    const list = s.events.filter((e) => e.voice === voice);
    for (let i = 1; i < list.length; i++) assert.ok(list[i].t >= list[i - 1].t + list[i - 1].d - 1e-9, `${voice} ${list[i].t}`);
  }
  for (const s of [song, karsida, cilveloy]) assert.ok(s.events.every((e) => e.t + e.d <= s.length));
});

test('radyo: çal, durdur, sonraki, ses', () => {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; } });
  let started = 0;
  const node = () => ({ gain: param(), frequency: param(), detune: param(), connect: (x) => x, disconnect() {}, start() { started++; }, stop() {}, setPeriodicWave() {}, addEventListener() {} });
  const ctx = { currentTime: 0, sampleRate: 8000, createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createPeriodicWave: () => ({}), createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
  const radio = createRadio({ ctx, out: {}, songs: [song, { ...song, id: 'b' }] });
  const seen = []; radio.onChange((s) => seen.push([s.playing, s.song.id]));
  radio.play(); assert.ok(started > 0); assert.ok(radio.state.playing);
  radio.next(); assert.equal(radio.state.song.id, 'b'); assert.ok(radio.state.playing);
  radio.stop(); radio.next(); assert.equal(radio.state.playing, false); assert.equal(radio.state.index, 0);
  radio.setVolume(3); assert.equal(radio.state.volume, 1);
  assert.deepEqual(seen.slice(0, 4), [[false, 'ata-bari'], [true, 'ata-bari'], [true, 'b'], [false, 'b']]);
});

test('ekran yalnız YouTube ve Spotify bağlantılarını kabul eder', () => {
  assert.deepEqual(parseLink('https://www.youtube.com/watch?v=0pg0raFMNIU&t=3'), { app: 'youtube', type: 'video', id: '0pg0raFMNIU' });
  assert.deepEqual(parseLink('https://youtu.be/0pg0raFMNIU'), { app: 'youtube', type: 'video', id: '0pg0raFMNIU' });
  assert.equal(parseLink('https://www.youtube.com/playlist?list=PLabcdefghijkl').type, 'playlist');
  assert.deepEqual(parseLink('https://open.spotify.com/intl-tr/track/0UJqWBBndZ8LmpYIkBz1b5?si=x'), { app: 'spotify', type: 'track', id: '0UJqWBBndZ8LmpYIkBz1b5' });
  for (const bad of ['', 'javascript:alert(1)', 'https://evil.com/watch?v=0pg0raFMNIU', 'https://youtube.com.evil.com/watch?v=0pg0raFMNIU', 'https://youtu.be/"><script>']) assert.equal(parseLink(bad), null);
});
