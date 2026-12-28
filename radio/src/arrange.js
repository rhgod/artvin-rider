// Nota satırlarından 8-bit düzenleme kurar: ezgi, ikinci ses, tiz ses, bas ve davul.
import { parse, transpose } from './notation.js';

/**
 * bar: ölçünün onaltılık sayısı, beats: vuruş başları, second: ezgi sesi → ikinci ses,
 * drums: { light, full, fill } vuruşları [t, ses, şiddet],
 * parts: [{ name, lines, bass, riff?, level }] level 1 sade, 2 ikinci sesli, 3 tam kadro; bass her ölçü için vuruş başına bir ses,
 * last: son vuruşun sesleri { lead, second, bass }.
 */
export function arrange({ bar, beats, second, drums, parts, last }) {
  const events = [], sections = [];
  const gaps = beats.map((b, i) => (beats[i + 1] ?? bar) - b);
  let at = 0;
  const line = (lines, voice, vel, map = (n) => n) => lines.forEach((l, i) => {
    for (const n of parse(l)) { const note = map(n.note); if (note) events.push({ t: (at + i) * bar + n.t, d: n.d, note, voice, vel }); }
  });
  for (const { name, lines, bass, riff, level } of parts) {
    sections.push({ t: at * bar, name });
    if (riff) {
      line(lines, 'second', 0.9);
      if (level > 1) line(lines, 'high', 0.25, (n) => transpose(n, 12));
    } else {
      line(lines, 'lead', 1);
      if (level > 1) line(lines, 'second', 0.55, (n) => second[n]);
      if (level > 2) line(lines, 'high', 0.3, (n) => transpose(n, 12));
    }
    for (let i = 0; i < lines.length; i++) {
      bass[i % bass.length].split(' ').forEach((note, k) => events.push({ t: (at + i) * bar + beats[k], d: gaps[k] - 1, note, voice: 'bass', vel: 1 }));
      const kind = i === lines.length - 1 ? 'fill' : level > 1 ? 'full' : 'light';
      for (const [t, voice, vel] of drums[kind]) events.push({ t: (at + i) * bar + t, d: 1, voice, vel });
    }
    at += lines.length;
  }
  const t = at * bar;
  events.push({ t, d: 10, note: last.lead, voice: 'lead', vel: 1 }, { t, d: 10, note: last.second, voice: 'second', vel: 0.6 },
    { t, d: 10, note: last.bass, voice: 'bass', vel: 1 }, { t, d: 1, voice: 'dum', vel: 1 });
  at += 2; // son vuruş ve kısa sessizlik
  return { length: at * bar, sections, events: events.sort((a, b) => a.t - b.t) };
}
