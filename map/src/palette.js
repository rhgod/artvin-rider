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
    grass: ['#6c8f3d', '#779a46', '#628436'],
    rock: ['#7f7a72', '#8b857b', '#736e67'],
    town: ['#969389', '#a09d92', '#8b897f'],
    meadow: ['#7fa63f', '#8bb149', '#739939'],
    field: ['#9dad50', '#a8b65c', '#91a247'],
    shore: ['#a69c8b', '#b1a797', '#9a907f'],
    scree: ['#94897d', '#9f9488', '#887d72'],
  },
  water: { borcka: '#7fa898', deriner: '#5f9c93', stream: '#8fb3ab' },
  sky: '#9cc3de', fog: '#bfd0d4', sunlight: '#fff0d2',
  // index = building.c: cement, peach, cream, pale green, off-white, ochre, brick
  facades: ['#a9a69e', '#dfa877', '#e6d8b6', '#c5d0a4', '#dedcd3', '#dcbc6e', '#b9705a'],
  // galvanised, dull galvanised, light zinc, oxide red, red-brown, painted green
  roofs: ['#a9b0b3', '#969c9d', '#bcc2c3', '#94433a', '#70423a', '#5f7f6b'],
  rust: ['#a07a5c', '#8a6650'],
  shingle: ['#6d655b', '#5e574f'],
  timber: ['#7a5a40', '#66482f', '#4b3628'],
  weathered: ['#857a6d', '#6f6558', '#564d44'],
  logs: ['#b56a35', '#a35c2c', '#7d4524'],
  conifer: ['#1d3525', '#28472e', '#355a37'],
  broadleaf: ['#44692d', '#578238', '#6e9a43'],
  poplar: ['#4f7436', '#658c43', '#7ea354'],
  awnings: ['#b0392f', '#2f6a9a', '#3d7a4b', '#d0a03a'],
  glass: ['#2f3d44', '#4a5b63'],
  roadLine: '#e9e6da', barrier: '#b9bab4',
};
