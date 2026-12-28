// Oyun içi harita: minimap, M ile açılan büyük harita ve navigasyon. Uçuş modu: ui/fly.js
import { createNav, SURFACE_NAMES } from './ui/nav.js';
import { CSS } from './ui/style.js';
import { flight } from './ui/fly.js';
import { parsePlace, placeRow } from './ui/place.js';
export { createFly } from './ui/fly.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const far = m => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
if (typeof document !== 'undefined' && !document.getElementById('ar-css')) { const s = el('style'); s.id = 'ar-css'; s.textContent = CSS; document.head.append(s); }

// Yol türü renk ve çizgisiyle ayrılır; renk seçemeyen de okuyabilsin
const STYLE = { asphalt: { c: '#3a3f42' }, town: { c: '#7d8388' }, broken: { c: '#3a3f42', gap: '#f1c04c' }, gravel: { c: '#c47f1d' }, dirt: { c: '#7b4422', dash: [2.2, 1.6] } };
const ORDER = ['dirt', 'gravel', 'town', 'broken', 'asphalt'], BLUE = '#1473d6', RED = '#c8372d';
const KIND = { hastane: 'Hastane', saglik: 'Sağlık', eczane: 'Eczane', okul: 'Okul', resmi: 'Resmî kurum', itfaiye: 'İtfaiye', akaryakit: 'Akaryakıt', otel: 'Konaklama', lokanta: 'Lokanta', market: 'Market', banka: 'Banka', cami: 'Cami', dukkan: 'Dükkân' };
const swatch = s => { const q = STYLE[s]; return `<svg viewBox="0 0 34 10" aria-hidden="true"><path d="M0 5H34" stroke="#fff" stroke-width="9"/><path d="M0 5H34" stroke="${q.c}" stroke-width="5"${q.dash ? ' stroke-dasharray="7 5"' : ''}/>${q.gap ? `<path d="M0 5H34" stroke="${q.gap}" stroke-width="2" stroke-dasharray="4 5"/>` : ''}</svg>`; };

export function createMapUI({ root, map, notice = () => {}, teleport, flyTo }) {
  const { meta } = map, [X0, Z0, X1, Z1] = meta.bounds, nav = createNav(meta.roads), car = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
  // --- Bir kez hazırlanan çizimler (dünya koordinatında) ---
  const paths = {}; for (const s of ORDER) paths[s] = { big: new Path2D(), small: new Path2D(), pave: new Path2D() };
  for (const r of meta.roads) { const p = (paths[r.surface] ?? paths.asphalt)[r.half > 3.4 ? 'big' : 'small']; r.pts.forEach((q, i) => i ? p.lineTo(q[0], q[2]) : p.moveTo(q[0], q[2])); }
  const homes = new Path2D(), rivers = new Path2D();
  for (const b of meta.buildings) if (b.k !== 9) { b.p.forEach((q, i) => i ? homes.lineTo(q[0], q[1]) : homes.moveTo(q[0], q[1])); homes.closePath(); }
  for (const r of meta.rivers) r.pts.forEach((q, i) => i ? rivers.lineTo(q[0], q[2]) : rivers.moveTo(q[0], q[2]));
  const chart = new Image(); chart.src = (map.base ?? './data/') + 'chart.png'; chart.onload = () => { dirty = true; };
  // --- Gidilecek yerler ---
  const seen = new Set(), spots = [];
  const spot = (name, sub, at, rank) => { if (seen.has(name)) return; seen.add(name); const n = nav.nearest(at[0], at[2]); spots.push({ name, sub, x: at[0], z: at[2], rank, off: n.d }); };
  spot('Şavşat merkez', 'İlçe merkezi', meta.landmarks.center, 0);
  if (meta.landmarks.castle) spot('Şavşat Kalesi', 'Tarihî yer', meta.landmarks.castle, 1);
  for (const v of meta.villages) spot(v.name, 'Köy', v.at, 1);
  for (const v of meta.places) if (!/^(Yukarı|Aşağı)$/.test(v.name) && v.kind !== 'town') spot(v.name, v.kind === 'village' ? 'Köy' : v.kind === 'lake' ? 'Göl' : v.kind === 'viewpoint' ? 'Seyir yeri' : 'Mahalle', v.at, /lake|viewpoint/.test(v.kind) ? 0 : 2);
  for (const s of meta.signs) spot(s.n, KIND[s.k] ?? '', s.at, s.k === 'hastane' ? 2 : 3);

  // --- Navigasyon ---
  let route = null, line = null, goal = null, at = 0, astray = 0, said = -1, dirty = true;
  function navigate(target, quiet) {
    const a = nav.nearest(car.x, car.z), b = nav.nearest(target.x, target.z), r = nav.route(a.i, b.i);
    if (!r) { notice('Oraya giden bir yol yok', 2); return; }
    goal = target; route = r; at = 0; astray = 0; said = -1; dirty = true; trim();
    if (!quiet) notice(`${target.name}: ${far(r.length)}`, 2); card();
  }
  // Çizgi hep arabanın simgesinden başlar; geçilen kısım silinir
  function trim() {
    const p = route.pts, a = p[at], b = p[at + 1]; let next = b && (car.x - a.x) * (b.x - a.x) + (car.z - a.z) * (b.z - a.z) > 0 ? at + 1 : at;
    while (next < p.length - 1 && Math.hypot(p[next].x - car.x, p[next].z - car.z) < 5) next++;
    line = new Path2D(); line.moveTo(car.x, car.z); for (let i = next; i < p.length; i++) line.lineTo(p[i].x, p[i].z);
  }
  const cancel = () => { route = line = goal = null; dirty = true; turnBox.hidden = true; card(); };
  function follow(dt) {
    const p = route.pts; let best = Infinity, bi = at;
    for (let i = Math.max(0, at - 12); i < Math.min(p.length, at + 60); i++) { const d = (p[i].x - car.x) ** 2 + (p[i].z - car.z) ** 2; if (d < best) best = d, bi = i; }
    if (best > 45 * 45) { astray += dt; if (astray > 1.2) navigate(goal, true); return; } astray = 0;
    at = bi; trim(); const left = route.length - p[at].s;
    if (left < 25 && best < 900) { notice(`${goal.name}: vardın`, 3); cancel(); return; }
    const t = route.turns.find(q => q.s > p[at].s + 4), d = t ? t.s - p[at].s : left, k = Math.round(d / 10) + (t ? t.s : 0) * 1e4;
    if (k === said) return; said = k;
    const a = t && d < 900 ? t.ang : 0, sharp = Math.abs(a) > 125;
    turnBox.innerHTML = `<svg viewBox="0 0 34 34" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"${a < 0 ? ' style="transform:scaleX(-1)"' : ''}><path d="${!t && d < 200 ? 'M17 30V6M17 7h12l-4 5 4 5H17' : !a ? 'M17 30V6M9 14l8-8 8 8' : sharp ? 'M9 30V14a7 7 0 0 1 14 0v12M17 20l6 6 6-6' : 'M9 30V17a5 5 0 0 1 5-5h14M21 5l7 7-7 7'}"/></svg><div><b></b><span></span></div>`;
    turnBox.querySelector('b').textContent = far(d);
    turnBox.querySelector('span').textContent = a ? `${sharp ? 'Keskin ' : ''}${a > 0 ? sharp ? 'sağa' : 'Sağa' : sharp ? 'sola' : 'Sola'} dön${t.road ? ', ' + t.road : ''}` : t ? 'Düz devam et' : goal.name;
    turnBox.hidden = false;
  }

  // --- Ortak çizim: ctx dünya koordinatına ayarlı, k = piksel / metre ---
  function draw(c, k, { simple } = {}) {
    if (chart.complete && chart.naturalWidth) { c.imageSmoothingEnabled = true; c.drawImage(chart, X0, Z0, chart.naturalWidth * 11, chart.naturalHeight * 11); }
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = '#6fa8bb'; c.lineWidth = Math.max(6, 1.6 / k); c.stroke(rivers);
    if (k > .16) { c.fillStyle = k > .5 ? '#b3a28c' : '#a8957d'; c.fill(homes); }
    const wide = big => Math.max((big ? 4 : 2.6) / k * (simple ? 1.15 : 1) * clamp(k * 5 + .35, .55, 1), big ? 8 : 5.6);
    c.strokeStyle = '#fffdf4'; for (const s of ORDER) for (const b of ['small', 'big']) { c.lineWidth = wide(b === 'big') + 2.4 / k; c.stroke(paths[s][b]); }
    if (line) { c.strokeStyle = BLUE; c.lineWidth = wide(true) + 9 / k; c.stroke(line); }
    for (const s of ORDER) for (const b of ['small', 'big']) { const w = wide(b === 'big'), q = STYLE[s]; c.strokeStyle = q.c; c.lineWidth = w; if (q.dash) { c.lineCap = 'butt'; c.setLineDash(q.dash.map(v => v * w)); } c.stroke(paths[s][b]); c.setLineDash([]); if (q.gap) { c.lineCap = 'butt'; c.strokeStyle = q.gap; c.lineWidth = w * .42; c.setLineDash([w * 1.1, w * 1.5]); c.stroke(paths[s][b]); c.setLineDash([]); } c.lineCap = 'round'; }
  }
  const arrow = (c, s) => { c.beginPath(); c.moveTo(0, -s); c.lineTo(s * .74, s * .8); c.lineTo(0, s * .42); c.lineTo(-s * .74, s * .8); c.closePath(); c.fillStyle = RED; c.strokeStyle = '#fff'; c.lineWidth = s * .24; c.lineJoin = 'round'; c.stroke(); c.fill(); };
  const pin = (c, x, y) => { c.beginPath(); c.arc(x, y - 17, 9, Math.PI * .85, Math.PI * .15); c.lineTo(x, y); c.closePath(); c.fillStyle = BLUE; c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.fill(); c.beginPath(); c.arc(x, y - 17, 3.4, 0, 7); c.fillStyle = '#fff'; c.fill(); };

  // Yayayken arabanın bırakıldığı yer
  const parkedAt = (c, x, y, s) => { c.beginPath(); c.arc(x, y, 9 * s, 0, 7); c.fillStyle = '#14261c'; c.strokeStyle = '#fff'; c.lineWidth = 2.5 * s; c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 6 * s, y + 3 * s); c.lineTo(x - 6 * s, y); c.lineTo(x - 3.6 * s, y - .6 * s); c.lineTo(x - 2 * s, y - 3.6 * s); c.lineTo(x + 2.4 * s, y - 3.6 * s); c.lineTo(x + 4 * s, y - .6 * s); c.lineTo(x + 6 * s, y); c.lineTo(x + 6 * s, y + 3 * s); c.fill(); };

  // --- Minimap: gidiş yönü yukarıda ---
  const mini = el('div', 'ar-mini'), turnBox = el('div', 'ar-turn'), small = el('canvas'), sc = small.getContext('2d'); turnBox.hidden = true; turnBox.setAttribute('role', 'status'); small.title = 'Haritayı aç (M)'; mini.append(turnBox, small); root.append(mini);
  let since = 1, zoom = .5;
  function drawMini(dt) {
    since += dt; if (since < .045) return; const step = since; since = 0;
    const size = small.clientWidth; if (!size) return; const r = Math.min(devicePixelRatio, 2), px = Math.round(size * r); if (small.width !== px) small.width = small.height = px;
    const goalZoom = clamp(.62 - Math.abs(car.speed) * .012, .27, .62) * size / 225; zoom += (goalZoom - zoom) * (1 - Math.exp(-1.5 * Math.min(step, .2)));
    const turn = car.yaw - Math.PI, k = zoom * r, cx = px / 2, cy = px * .6;
    sc.setTransform(1, 0, 0, 1, 0, 0); sc.fillStyle = '#cfd6ae'; sc.fillRect(0, 0, px, px);
    sc.translate(cx, cy); sc.rotate(turn); sc.scale(k, k); sc.translate(-car.x, -car.z); draw(sc, k, { simple: true });
    const put = (x, z) => { const u = (x - car.x) * k, v = (z - car.z) * k; return [cx + u * Math.cos(turn) - v * Math.sin(turn), cy + u * Math.sin(turn) + v * Math.cos(turn)]; };
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.font = `700 ${12 * r}px "Trebuchet MS", sans-serif`; sc.textAlign = 'center'; sc.lineJoin = 'round';
    for (const s of spots) if (s.rank < 2) { const [x, y] = put(s.x, s.z); if (Math.hypot(x - px / 2, y - px / 2) < px * .36) { sc.strokeStyle = '#fffdf4'; sc.lineWidth = 3.5 * r; sc.strokeText(s.name, x, y); sc.fillStyle = '#14261c'; sc.fillText(s.name, x, y); } }
    if (goal) { let [x, y] = put(goal.x, goal.z); const d = Math.hypot(x - px / 2, y - px / 2), m = px * .43; if (d > m) { x = px / 2 + (x - px / 2) * m / d; y = px / 2 + (y - px / 2) * m / d; sc.beginPath(); sc.arc(x, y, 6 * r, 0, 7); sc.fillStyle = BLUE; sc.strokeStyle = '#fff'; sc.lineWidth = 2.5 * r; sc.fill(); sc.stroke(); } else { sc.save(); sc.scale(r, r); pin(sc, x / r, y / r); sc.restore(); } }
    { const a = Math.PI + turn, nx = px / 2 - Math.sin(a) * px * .43, ny = px / 2 + Math.cos(a) * px * .43; sc.fillStyle = '#14261c'; sc.beginPath(); sc.arc(nx, ny, 8.5 * r, 0, 7); sc.fill(); sc.fillStyle = '#fff'; sc.textBaseline = 'middle'; sc.fillText('K', nx, ny + r * .5); sc.textBaseline = 'alphabetic'; }
    if (car.parked) { let [x, y] = put(car.parked.x, car.parked.z); const d = Math.hypot(x - px / 2, y - px / 2), m = px * .42; if (d > m) { x = px / 2 + (x - px / 2) * m / d; y = px / 2 + (y - px / 2) * m / d; } parkedAt(sc, x, y, r); }
    sc.translate(cx, cy); arrow(sc, 10 * r);
  }

  // --- Büyük harita ---
  const box = el('section', 'ar-map'), side = el('div', 'ar-side'), find = el('input'), list = el('div', 'ar-list'), info = el('div', 'ar-card'), key = el('div', 'ar-key'), viewBox = el('div', 'ar-view'), cv = el('canvas'), c = cv.getContext('2d'), tools = el('div', 'ar-tools');
  box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Harita'); find.type = 'search'; find.placeholder = 'Köy, dükkân ya da koordinat'; find.setAttribute('aria-label', find.placeholder);
  const used = ORDER.filter(s => meta.roads.some(r => r.surface === s)).reverse(); key.innerHTML = used.map(s => `${swatch(s)}<span>${SURFACE_NAMES[s]}</span>`).join('');
  const btn = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', () => { b.blur(); fn(); }); return b; };
  const view = { x: 0, z: 0, k: .1 };
  tools.append(btn('Konumum', () => { view.x = car.x; view.z = car.z; view.k = Math.max(view.k, .35); dirty = true; }), btn('Tüm harita', () => { whole(); }), btn(matchMedia('(pointer: coarse)').matches ? 'Kapat' : 'Kapat (M)', () => toggle()));
  side.append(el('h2', '', 'Harita'), find, list, info, key); viewBox.append(cv, tools, el('div', 'ar-credit', '© OpenStreetMap contributors · Microsoft (ODbL) · Copernicus DEM · ESA WorldCover')); box.append(side, viewBox); root.append(box);
  let picked = null, open = false;
  const fold = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  function fill() {
    const q = fold(find.value.trim()); list.replaceChildren(...spots.filter(s => !q ? s.rank < 3 : fold(s.name + ' ' + s.sub).includes(q)).map(s => [s, Math.hypot(s.x - car.x, s.z - car.z)]).sort((a, b) => q ? a[1] - b[1] : a[0].rank - b[0].rank || a[1] - b[1]).slice(0, 60).map(([s]) => { const b = btn('', () => pick(s, true)); b.append(el('b', '', s.name), el('span', '', s.sub)); return b; }));
    if (!list.children.length) list.append(el('p', '', 'Bu adla bir yer bulamadım.'));
  }
  // Yapıştırılan koordinat ya da Google Haritalar bağlantısı o noktayı açar
  const inside = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1;
  const at3 = (name, x, z) => { const n = nav.nearest(x, z); return { name, sub: '', x, z, off: n.d, road: n }; };
  find.addEventListener('input', () => {
    const ll = parsePlace(find.value); if (!ll) return fill(); const [x, z] = map.fromLatLon(...ll);
    if (inside(x, z)) { list.replaceChildren(); pick(at3('Yapıştırdığın konum', x, z), true); } else list.replaceChildren(el('p', '', 'Bu konum oyundaki haritanın dışında.'));
  });
  function pick(s, move) { picked = s; if (move) { view.x = s.x; view.z = s.z; view.k = Math.max(view.k, .3); } dirty = true; card(); }
  function card() {
    if (!open) return; info.replaceChildren(); const s = picked ?? goal; if (!s) { info.append(el('p', '', 'Listeden bir yer seç ya da haritaya dokun. Bulunduğun yer:'), placeRow(() => map.toLatLon(car.x, car.z)).el); return; }
    const mine = goal && s === goal, r = mine ? route : nav.route(nav.nearest(car.x, car.z).i, nav.nearest(s.x, s.z).i); info.append(el('h3', '', s.name), placeRow(() => map.toLatLon(s.x, s.z)).el);
    if (s.off > 250) info.append(el('p', '', `Yol ${far(s.off)} yakınına kadar gidiyor.`));
    if (r) {
      info.append(el('p', '', `${far(r.length)}, ${car.parked ? 'yürüyerek ' : ''}yaklaşık ${Math.max(1, Math.round((car.parked ? r.length / 1.4 : r.seconds) / 60))} dakika`)); const m = el('div', 'ar-mix'), parts = ORDER.slice().reverse().filter(k => r.mix[k] > r.length * .01); m.append(...parts.map(k => { const i = el('i'); i.style.cssText = `flex:${r.mix[k]};background:${k === 'broken' ? `repeating-linear-gradient(90deg,${STYLE.broken.c} 0 7px,${STYLE.broken.gap} 7px 11px)` : STYLE[k].c}`; return i; }));
      info.append(m, el('p', '', parts.map(k => `${SURFACE_NAMES[k]} ${far(r.mix[k])}`).join(', ')));
    }
    const a = el('div', 'ar-acts'); a.append(mine ? btn('Navigasyonu bitir', cancel, 'go') : btn('Navigasyonu başlat', () => { navigate(s); toggle(false); }, 'go'));
    if (teleport) a.append(btn('Arabayı oraya koy', () => { const p = s.road ?? s; teleport(p.x, p.z); toggle(false); })); if (flyTo) a.append(btn('Uçarak bak', () => { toggle(false); flyTo(s.x, s.z); })); info.append(a);
  }
  const whole = () => { let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const r of meta.roads) for (const p of r.pts) a = Math.min(a, p[0]), b = Math.max(b, p[0]), d = Math.min(d, p[2]), e = Math.max(e, p[2]); view.x = (a + b) / 2; view.z = (d + e) / 2; view.k = Math.min(cv.clientWidth / (b - a), cv.clientHeight / (e - d)) * .94; dirty = true; };
  const minK = () => Math.max(cv.clientWidth / (X1 - X0), cv.clientHeight / (Z1 - Z0));
  function drawMap() {
    if (!dirty || !cv.clientWidth) return; dirty = false; const r = Math.min(devicePixelRatio, 2), W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) cv.width = Math.round(W * r), cv.height = Math.round(H * r);
    view.k = clamp(view.k, minK(), 2.5); view.x = clamp(view.x, X0 + W / 2 / view.k, X1 - W / 2 / view.k); view.z = clamp(view.z, Z0 + H / 2 / view.k, Z1 - H / 2 / view.k); const k = view.k;
    c.setTransform(r * k, 0, 0, r * k, r * (W / 2 - view.x * k), r * (H / 2 - view.z * k)); draw(c, k); c.setTransform(r, 0, 0, r, 0, 0);
    const put = (x, z) => [W / 2 + (x - view.x) * k, H / 2 + (z - view.z) * k], boxes = []; c.textAlign = 'center'; c.lineJoin = 'round';
    for (const s of [...spots].sort((a, b) => (b === picked) - (a === picked) || a.rank - b.rank)) {
      if (s !== picked && (s.rank === 2 && k < .16 || s.rank > 2 && k < .75)) continue; const [x, y] = put(s.x, s.z); if (x < -60 || y < -20 || x > W + 60 || y > H + 20) continue;
      const f = s.rank === 0 ? 18 : s.rank === 1 ? 15 : 13; c.font = `${s.rank < 2 ? 700 : 400} ${f}px "Trebuchet MS", sans-serif`; const w = c.measureText(s.name).width / 2 + 4, b = [x - w, y - f - 5, x + w, y + 3]; if (boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; boxes.push(b);
      c.beginPath(); c.arc(x, y, s.rank > 2 ? 2.5 : 3.5, 0, 7); c.fillStyle = s.rank > 2 ? RED : '#14261c'; c.strokeStyle = '#fffdf4'; c.lineWidth = 2; c.stroke(); c.fill();
      c.lineWidth = 4; c.strokeText(s.name, x, y - 7); c.fillStyle = '#14261c'; c.fillText(s.name, x, y - 7);
    }
    const t = picked ?? goal; if (t) pin(c, ...put(t.x, t.z));
    if (car.parked) parkedAt(c, ...put(car.parked.x, car.parked.z), 1.2);
    const [x, y] = put(car.x, car.z); c.save(); c.translate(x, y); c.rotate(Math.PI - car.yaw); arrow(c, 12); c.restore();
    const unit = [50, 100, 200, 500, 1000, 2000].find(u => u * k > 60) ?? 5000; c.fillStyle = c.strokeStyle = '#14261c'; c.lineWidth = 2; c.beginPath(); c.moveTo(16, H - 22); c.lineTo(16, H - 16); c.lineTo(16 + unit * k, H - 16); c.lineTo(16 + unit * k, H - 22); c.stroke(); c.font = '13px "Trebuchet MS", sans-serif'; c.textAlign = 'left'; c.fillText(unit < 1000 ? unit + ' m' : unit / 1000 + ' km', 20, H - 22);
  }
  const zoomAt = (px, py, f) => { const W = cv.clientWidth, H = cv.clientHeight, k = clamp(view.k * f, minK(), 2.5), x = view.x + (px - W / 2) / view.k, z = view.z + (py - H / 2) / view.k; view.x = x - (px - W / 2) / k; view.z = z - (py - H / 2) / k; view.k = k; dirty = true; };
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * .0015)); }, { passive: false });
  const fingers = new Map(); let moved = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId, [e.offsetX, e.offsetY]); if (fingers.size === 1) moved = 0; cv.classList.add('drag'); });
  cv.addEventListener('pointermove', e => { const a = fingers.get(e.pointerId); if (!a) return; const p = [e.offsetX, e.offsetY], other = [...fingers].find(([i]) => i !== e.pointerId)?.[1], dx = p[0] - a[0], dy = p[1] - a[1]; moved += Math.hypot(dx, dy);
    if (other) { zoomAt((p[0] + other[0]) / 2, (p[1] + other[1]) / 2, Math.hypot(p[0] - other[0], p[1] - other[1]) / (Math.hypot(a[0] - other[0], a[1] - other[1]) || 1)); view.x -= dx / 2 / view.k; view.z -= dy / 2 / view.k; } else { view.x -= dx / view.k; view.z -= dy / view.k; } fingers.set(e.pointerId, p); dirty = true; });
  const lift = e => { if (!fingers.delete(e.pointerId)) return; cv.classList.toggle('drag', fingers.size > 0); if (e.type !== 'pointerup' || moved > 6 || fingers.size) return;
    const W = cv.clientWidth, H = cv.clientHeight, x = view.x + (e.offsetX - W / 2) / view.k, z = view.z + (e.offsetY - H / 2) / view.k, near = spots.filter(s => s.rank < 2 || view.k > (s.rank > 2 ? .75 : .16)).map(s => [s, Math.hypot(s.x - x, s.z - z) * view.k]).sort((a, b) => a[1] - b[1])[0];
    if (near && near[1] < 16) return pick(near[0]); const n = nav.nearest(x, z), by = spots.filter(s => s.rank < 3).sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z))[0]; pick(at3(Math.hypot(by.x - n.x, by.z - n.z) < 1500 ? `${by.name} yakını` : 'Seçilen nokta', x, z)); };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  function toggle(want = !open) { if (want === open) return; open = want; box.hidden = !open; if (open) { picked = null; find.value = ''; fill(); card(); if (goal || view.k === .1) whole(); view.x = car.x; view.z = car.z; view.k = Math.max(view.k, .14); dirty = true; drawMap(); } else { find.blur(); fingers.clear(); } }
  small.addEventListener('click', () => toggle()); addEventListener('resize', () => { dirty = true; });
  addEventListener('keydown', e => { if (open && e.code === 'Escape') toggle(false); });

  return {
    toggle: () => toggle(), get open() { return open; }, get route() { return route; }, nav, spots, navigate, cancel,
    update(dt, p) {
      const real = p; if (flight.on) p = flight;
      if (Math.abs(p.x - car.x) + Math.abs(p.z - car.z) > .5 || Math.abs(p.yaw - car.yaw) > .02) dirty = true; Object.assign(car, p);
      if (route && p === real) follow(dt); if (open) drawMap(); else drawMini(dt);
    },
  };
}
