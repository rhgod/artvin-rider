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
    gravel: ['#a09482', '#aa9f8d', '#958976'],
    forest: ['#34502c', '#3c5a31', '#2d4727'],
    grass: ['#678539', '#718f42', '#5d7a33'],
    rock: ['#7c756a', '#88837b', '#6f675c'],
    town: ['#969389', '#a09d92', '#8b897f'],
    meadow: ['#789a45', '#83a54f', '#6d8e3e'],
    field: ['#9dad50', '#a8b65c', '#91a247'],
    shore: ['#a69c8b', '#b1a797', '#9a907f'],
    scree: ['#94897d', '#9f9488', '#887d72'],
  },
  water: { borcka: '#7fa898', deriner: '#568a72', stream: '#8fb3ab' },
  sky: '#9cc3de', fog: '#bfd0d4', sunlight: '#fff0d2',
  // index = building.c: cement, peach, cream, pale green, off-white, ochre, brick
  facades: ['#a9a69e', '#d9a47c', '#e4d9bd', '#c6ceab', '#dedcd3', '#d8bf86', '#b07c69'],
  // galvanised, dull galvanised, light zinc, oxide red, red-brown, painted green
  roofs: ['#a9b0b3', '#969c9d', '#bcc2c3', '#94433a', '#70423a', '#5f7f6b'],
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
  roadLine: '#e9e6da', barrier: '#b9bab4',
};
