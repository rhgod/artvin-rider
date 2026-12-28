const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

/** 'q' = iki koma pes (Uşşak'taki Si bemol 2, yaklaşık 45 sent) */
export function midi(note) {
  const m = /^([A-G])([#bq]?)(\d)$/.exec(note);
  if (!m) throw new Error(`Bilinmeyen nota: ${note}`);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : m[2] === 'q' ? -0.45 : 0);
}
export const hz = (note) => 440 * 2 ** ((midi(note) - 69) / 12);
export function transpose(note, semitones) {
  if (semitones % 12 === 0) return note.replace(/\d$/, (o) => Number(o) + semitones / 12);
  const n = midi(note) + semitones;
  return NAMES[n % 12] + (Math.floor(n / 12) - 1);
}

/** 'F5:2 r:2 Bb4~A4:4' → [{ t, d, note }]. Süre birimi onaltılık; çarpma, asıl notanın başından yer alır. */
export function parse(line) {
  const out = [];
  let t = 0;
  for (const token of line.trim().split(/\s+/)) {
    const [name, length] = token.split(':'), d = Number(length);
    if (!(d > 0)) throw new Error(`Süre yok: ${token}`);
    const [grace, main] = name.includes('~') ? name.split('~') : [null, name];
    if (grace) out.push({ t, d: 0.5, note: grace });
    if (main !== 'r') out.push({ t: t + (grace ? 0.5 : 0), d: d - (grace ? 0.5 : 0), note: main });
    t += d;
  }
  return out;
}
