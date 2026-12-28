// "Karşıda çevirmeler" (Artvin / Şavşat, oyun havası), 8-bit düzenleme.
// Ezgi: TRT THM repertuvarı no 728 (Şavşat, kaynak kişi Vasfi Akyol, derleyen ve notaya alan Muzaffer Sarısözen, 5.12.1946, 10/8).
// Hiçbir ses kaydı kullanılmadı. Bas, ikinci ses ve davul bu oyun için yazıldı.
import { arrange } from '../src/arrange.js';

const TURN = 'Eb5:4 Eb5:2 F#5:2 D5:4 C5:2 D5:4 C5:2', END = 'D5:2 C5:2 C5:2 B4:2 B4:6 B4:6', HALF = 'D5:2 C5:2 C5:2 B4:2 B4:6 B4:4 r:2';
const LOW = 'B4:4 B4:2 C5:2 D5:6 D5:4 C5:2', LOW_D = 'D5:4 B4:2 C5:2 D5:6 D5:4 C5:2', REST = 'Eb5:4 Eb5:2 F#5:2 D5:4 C5:2 D5:4 r:2';
/** Kâğıttaki sırayla: 8 ölçü saz, 16 ölçü söz ezgisi */
const SAZ = ['D5:4 B4:2 C5:2 D5:4 C5:2 D5:4 C5:2', 'D5:4 Eb5:2 F#5:2 D5:4 C5:2 D5:4 C5:2', TURN, 'Eb5:4 Eb5:2 F#5:2 D5:4 C5:2 D5:6', LOW, HALF, TURN, END];
const SONG = [
  LOW, 'D5:4 Eb5:2 F#5:2 Eb5:4 D5:2 D5:4 C5:2', TURN, REST, LOW_D, HALF, TURN, END,
  LOW, 'D5:4 Eb5:2 F#5:2 D5:4 C5:2 D5:4 C5:2', TURN, REST, LOW_D, HALF, TURN, END,
];
export const SHEET = [...SAZ, ...SONG];
const TURN_BASS = 'C3 C3 D3 G2', END_BASS = 'G2 C3 B2 B2', LOW_BASS = 'G2 G2 D3 G2';
const SAZ_BASS = ['G2 B2 D3 G2', 'G2 C3 D3 G2', TURN_BASS, TURN_BASS, LOW_BASS, END_BASS, TURN_BASS, END_BASS];
const SONG_BASS = [LOW_BASS, 'G2 C3 C3 G2', TURN_BASS, TURN_BASS, LOW_BASS, END_BASS, TURN_BASS, END_BASS];
const beat = [[0, 'dum', 1], [4, 'tek', 0.6], [8, 'dum', 0.7], [14, 'tek', 0.7]];

export default {
  id: 'karsida-cevirmeler', title: 'Karşıda çevirmeler', region: 'Artvin / Şavşat',
  step: 60 / 340 / 2 / 0.8, // kâğıtta hız yok; sekizlik = 272
  ...arrange({
    bar: 20, beats: [0, 4, 8, 14], drums: {
      light: beat,
      full: [...beat, [6, 'tek', 0.35], [12, 'tek', 0.45], [18, 'tek', 0.45], ...[0, 4, 6, 8, 12, 14, 18].map((t) => [t, 'hat', 0.7])],
      fill: [[0, 'dum', 1], [4, 'tek', 0.6], [6, 'tek', 0.5], [8, 'dum', 0.8], [10, 'tek', 0.5], [12, 'tek', 0.6], [14, 'dum', 0.9], [16, 'tek', 0.6], [18, 'tek', 0.8]],
    },
    second: { 'F#5': 'A4', Eb5: 'G4', D5: 'G4', C5: 'G4', B4: 'G4' },
    parts: [{ name: 'Saz', lines: SAZ, bass: SAZ_BASS, level: 1 }, { name: '1. kıta', lines: SONG, bass: SONG_BASS, level: 2 },
      { name: 'Saz', lines: SAZ, bass: SAZ_BASS, level: 2 }, { name: '2. kıta', lines: SONG, bass: SONG_BASS, level: 3 }],
    last: { lead: 'B4', second: 'G4', bass: 'G2' },
  }),
};
