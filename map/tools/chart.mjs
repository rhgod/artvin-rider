// Oyun içi haritanın kabartma zemini: DEM + ESA arazi örtüsü -> public/data/chart.png (dış bağımlılık yok)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { BBOX, toXZ, dem, cover } from './geo.mjs';
const [X0, Z1] = toXZ(BBOX[0], BBOX[1]), [X1, Z0] = toXZ(BBOX[2], BBOX[3]), M = 11; // metre / piksel
const W = Math.floor((X1 - X0) / M), H = Math.floor((Z1 - Z0) / M), hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// Kâğıt harita tonları: orman yeşil, çayır açık, kayalık gri; yükseldikçe solar
const TONE = { 10: '#a9c295', 20: '#bccb9f', 30: '#d3d9ae', 40: '#e2dfac', 50: '#dcd5c5', 60: '#d5cdbd', 80: '#9fc3cf' }, base = Object.fromEntries(Object.entries(TONE).map(([k, v]) => [k, hex(v)])), snow = hex('#f1ede2');
const at = (i, j) => dem(X0 + Math.min(W - 1, Math.max(0, i)) * M, Z0 + Math.min(H - 1, Math.max(0, j)) * M);
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const h = at(i, j), gx = (at(i + 2, j) - at(i - 2, j)) / (4 * M), gz = (at(i, j + 2) - at(i, j - 2)) / (4 * M);
  const light = (gx * .62 + gz * .62 + 1.05) / Math.hypot(gx, gz, 1) / 1.37; // kuzeybatıdan ışık
  const k = .72 + .4 * Math.round(Math.min(1.1, Math.max(.1, light)) * 14) / 14, up = Math.min(.55, Math.max(0, (h - 1500) / 1400));
  let c = (base[cover(X0 + i * M, Z0 + j * M)] ?? base[30]).map((v, n) => v + (snow[n] - v) * Math.round(up * 8) / 8);
  const line = s => Math.floor(h / s) !== Math.floor(at(i + 1, j) / s) || Math.floor(h / s) !== Math.floor(at(i, j + 1) / s);
  const con = line(250) ? .8 : line(50) ? .93 : 1;
  c.forEach((v, n) => { raw[j * (W * 3 + 1) + 1 + i * 3 + n] = Math.min(255, Math.round(v * k * con / 3) * 3); });
}
const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const v of b) c = crcT[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
const part = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 2, 0, 0, 0], 8);
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', ihdr), part('IDAT', zlib.deflateSync(raw, { level: 9 })), part('IEND', Buffer.alloc(0))]);
fs.writeFileSync(new URL('../public/data/chart.png', import.meta.url), png);
console.log('chart.png', W, 'x', H, (png.length / 1e6).toFixed(2), 'MB');
