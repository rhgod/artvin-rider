// "Ata Barı" (Artvin), 8-bit düzenleme.
// Ezgi: TRT THM oyun havaları no 139 (kaynak "Artvin ekibi", derleyen ve notaya alan Muzaffer Sarısözen, 12/8).
// Hiçbir ses kaydı kullanılmadı. Ara ezgi, bas, ikinci ses ve davul bu oyun için yazıldı.
import { arrange } from '../src/arrange.js';

const A = ['A4:4 Bq4:2 C5:2 D5:4 D5:2 E5:2 C5:2 D5:6', 'D5:2 C5:2 D5:2 E5:2 C5:4 E5:2 D5:4 D5:6'];
const B = ['D5:2 C5:2 D5:2 E5:2 C5:4 C5:2 Bq4:2 C5:2 Bq4:2 A4:2 G4:2', 'C5:2 Bq4:2 C5:2 D5:2 Bq4:4 Bq4:2 A4:4 A4:6'];
export const SHEET = [...A, ...B];
const TUNE = [...A, ...A, ...B, ...B]; // kâğıttaki tekrarlarla
const A_BASS = ['A2 D3 D3 D3', 'D3 C3 D3 D3'], B_BASS = ['D3 C3 C3 G2', 'A2 G2 A2 A2'];
const BASS = [...A_BASS, ...A_BASS, ...B_BASS, ...B_BASS];
const RIFF = ['A4:4 C5:2 D5:4 C5:2 E5:4 D5:2 C5:4 A4:2', 'A4:4 C5:2 D5:4 C5:2 D5:6 r:6', 'E5:4 D5:2 C5:4 D5:2 C5:4 A4:2 G4:4 A4:2', 'G4:4 A4:2 C5:4 G4:2 A4:6 A4:6'];
const RIFF_BASS = ['A2 D3 A2 A2', 'A2 D3 D3 D3', 'A2 C3 A2 G2', 'G2 C3 A2 A2'];

const tune = (level) => ({ name: `${level}. tur`, lines: TUNE, bass: BASS, level });
const riff = (level, name = 'Ara ezgi') => ({ name, lines: RIFF, bass: RIFF_BASS, riff: true, level });
const beat = [[0, 'dum', 1], [4, 'tek', 0.4], [6, 'tek', 0.6], [12, 'dum', 0.7], [16, 'tek', 0.4], [18, 'tek', 0.6]];

export default {
  id: 'ata-bari', title: 'Ata Barı', region: 'Artvin',
  step: 60 / 116 / 6 / 0.8, // kâğıtta hız yok; noktalı dörtlük = 93
  ...arrange({
    bar: 24, beats: [0, 6, 12, 18], drums: {
      light: beat,
      full: [...beat, [10, 'tek', 0.35], [22, 'tek', 0.45], ...[0, 4, 6, 10, 12, 16, 18, 22].map((t) => [t, 'hat', t % 6 ? 0.5 : 0.8])],
      fill: [[0, 'dum', 1], [4, 'tek', 0.5], [6, 'dum', 0.8], [10, 'tek', 0.5], [12, 'tek', 0.7], [14, 'tek', 0.5], [16, 'tek', 0.6], [18, 'dum', 0.9], [20, 'tek', 0.6], [22, 'tek', 0.8]],
    },
    second: { E5: 'A4', D5: 'A4', C5: 'G4', Bq4: 'E4', A4: 'E4', G4: 'D4' },
    parts: [riff(1, 'Giriş'), tune(1), riff(2), tune(2), riff(2), tune(3)],
    last: { lead: 'A4', second: 'E4', bass: 'A2' },
  }),
};
