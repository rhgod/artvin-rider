/**
 * Artvin Rider colour tokens: the single source for every colour family.
 *
 * Place and light: Şavşat (700-1500 m), a clear late-spring morning.
 *  - Greens carry the picture and split by temperature: spruce is cold and nearly
 *    black, broadleaf is warm mid-green, hayfields are the brightest thing around.
 *  - The town is quiet: raw cement, peach, cream and pale green under bare
 *    galvanised roofs with rust streaks; oxide red is the minority roof.
 *  - Timber is weathered grey-brown; fresh orange log (logs) is only for new chalets.
 *  - Water is milky jade in the dammed Çoruh, colder and paler in the stream.
 *  - Saturated accents (awnings, tarps) are small on purpose.
 * Rules: surfaces hold 2-3 close shades to alternate per triangle; use a token
 * scaled by tint(hex, k) for shade variants instead of adding a new hex.
 */
export const PALETTE = {
  surfaces: {
    asphalt: ['#55575a', '#5b5d5f', '#4f5154'],
    broken: ['#66655f', '#5f5f5b', '#6e6b64'],
    dirt: ['#86684a', '#7d6044', '#8e7050'],
    gravel: ['#a09482', '#aa9f8d', '#958976'],
    forest: ['#34502c', '#3c5a31', '#2d4727'],
    grass: ['#678539', '#718f42', '#5d7a33'],
    rock: ['#7c756a', '#88837b', '#6f675c'],
    town: ['#969389', '#a09d92', '#8b897f'],
    meadow: ['#789a45', '#83a54f', '#6d8e3e'],
    field: ['#9dad50', '#a8b65c', '#91a247'],
    shore: ['#b8b2a4', '#aea899', '#c2bcae'],
    scree: ['#94897d', '#9f9488', '#887d72'],
  },
  water: { borcka: '#7fa898', deriner: '#568a72', stream: '#8fa39a' },
  sky: '#9cc3de', fog: '#bfd0d4', sunlight: '#fff0d2',
  // index = building.c: sıva grisi, somon, krem, açık mavi, kirli beyaz, sarı-turuncu, sıvasız tuğla
  facades: ['#a9a69e', '#e3a48f', '#e4d9bd', '#a9c0cb', '#e4e0d6', '#e0b468', '#a9583f'],
  bright: ['#d9708f', '#6f9a78', '#7fa9c4', '#d98b4a'], // tek tük boyalı cephe
  bands: ['#a23b45', '#24406e', '#c9803a', '#ece8de'], // balkon bandı
  fascia: ['#2b5a9a', '#b3342b', '#e8e6df', '#2f6b4c', '#26292d', '#d8a62e'], // yazısız dükkân tabelası
  // galvanised, dull galvanised, light zinc, oxide red, red-brown, painted green
  roofs: ['#a9b0b3', '#969c9d', '#bcc2c3', '#9e3a34', '#7a4a35', '#5f7f6b'],
  rust: ['#a5978a', '#97887b'], // stained sheet, already mixed with the galvanised grey
  stone: ['#918f88', '#85837d', '#9b978d'], // rubble ground floors
  shingle: ['#6d655b', '#5e574f'],
  timber: ['#6b4a31', '#5e402a', '#3d2c22'],
  weathered: ['#746353', '#685848', '#463c33'],
  logs: ['#b56a35', '#a35c2c', '#7d4524'],
  conifer: ['#1d3525', '#28472e', '#355a37'],
  broadleaf: ['#44692d', '#578238', '#6e9a43'],
  poplar: ['#4f7436', '#658c43', '#7ea354'],
  awnings: ['#b0392f', '#2f6a9a', '#3d7a4b', '#d0a03a'],
  glass: ['#2f3d44', '#4a5b63'],
  roadLine: '#e9e6da', roadGold: '#d9b23c', barrier: '#b9bab4',
};
