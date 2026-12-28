// "Cilveloy" / "İndim dere ırmağa" (Artvin), 8-bit düzenleme.
// Ezgi: TRT THM repertuvarı no 1109 (kaynak kişi Osman Aksu, derleyen ve notaya alan Muzaffer Sarısözen, 1949, 6/8).
// Hiçbir ses kaydı kullanılmadı. Ara ezgi, bas, ikinci ses ve davul bu oyun için yazıldı.
import { arrange } from '../src/arrange.js';

export const SHEET = ['A4:4 E5:2 E5:2 D5:4', 'D5:2 C5:2 D5:2 D5:2 E5:4', 'D5:2 C5:2 Bq4:2 A4:6', 'C5:2 Bq4:2 C5:2 D5:6', 'D5:2 C5:2 Bq4:2 A4:6'];
const VERSE = [1, 2, 3, 4, 5].flatMap(() => SHEET); // kâğıtta aynı beş ölçü beş kez: dört dize ve nakarat
const BASS = ['A2 A2', 'D3 A2', 'D3 A2', 'C3 D3', 'D3 A2'];
const RIFF = ['A4:2 C5:2 A4:2 D5:4 C5:2', 'E5:2 D5:2 C5:2 D5:4 A4:2', 'A4:2 C5:2 A4:2 D5:4 C5:2', 'G4:2 A4:2 C5:2 A4:6'];
const RIFF_BASS = ['A2 D3', 'A2 D3', 'A2 D3', 'G2 A2'];

const verse = (level) => ({ name: `${level}. kıta`, lines: VERSE, bass: BASS, level });
const riff = (level, name = 'Ara ezgi') => ({ name, lines: RIFF, bass: RIFF_BASS, riff: true, level });
const beat = [[0, 'dum', 1], [4, 'tek', 0.45], [6, 'tek', 0.7]];

export default {
  id: 'cilveloy', title: 'Cilveloy', region: 'Artvin',
  step: 60 / 126 / 6 / 0.8, // kâğıtta hız yok; noktalı dörtlük = 101
  ...arrange({
    bar: 12, beats: [0, 6], drums: {
      light: beat,
      full: [...beat, [10, 'tek', 0.45], ...[0, 2, 4, 6, 8, 10].map((t) => [t, 'hat', t % 6 ? 0.5 : 0.8])],
      fill: [[0, 'dum', 1], [4, 'tek', 0.6], [6, 'dum', 0.8], [8, 'tek', 0.6], [10, 'tek', 0.8]],
    },
    second: { E5: 'A4', D5: 'A4', C5: 'G4', Bq4: 'E4', A4: 'E4' },
    parts: [riff(1, 'Giriş'), verse(1), riff(2), verse(2), riff(2), verse(3)],
    last: { lead: 'A4', second: 'E4', bass: 'A2' },
  }),
};
