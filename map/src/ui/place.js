// Gerçek dünya konumu: enlem boylamı gösterir, kopyalar, Google Haritalar'da açar; yapıştırılan konumu okur.
export const coords = ([lat, lon]) => `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
export const mapsURL = ([lat, lon]) => `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)}%2C${lon.toFixed(6)}`;

/** "41.2592, 42.3268" ya da uzun Google Haritalar bağlantısı → [lat, lon]; değilse null */
export function parsePlace(text) {
  let t = text; try { t = decodeURIComponent(text); } catch { /* olduğu gibi */ }
  const m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? t.match(/[?&](?:q|query|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) ?? t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ?? t.trim().match(/^\(?(-?\d+\.\d+)[,;\s]+(-?\d+\.\d+)\)?$/);
  if (!m) return null; const lat = +m[1], lon = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}

/** where(): [lat, lon]. Dönen: { el, refresh } */
export function placeRow(where) {
  const el = document.createElement('div'), out = document.createElement('output'), copy = document.createElement('button'), link = document.createElement('a'); el.className = 'ar-place';
  const refresh = () => { const p = where(), t = coords(p); if (out.textContent !== t) { out.textContent = t; link.href = mapsURL(p); } };
  copy.type = 'button'; copy.textContent = 'Kopyala'; link.textContent = "Google Haritalar'da aç"; link.target = '_blank'; link.rel = 'noopener';
  copy.addEventListener('click', async () => {
    copy.blur(); let ok = true; try { await navigator.clipboard.writeText(out.textContent); } catch { ok = false; }
    copy.textContent = ok ? 'Kopyalandı' : 'Kopyalanamadı'; setTimeout(() => { copy.textContent = 'Kopyala'; }, 1500);
  });
  link.addEventListener('click', () => link.blur());
  el.append(out, copy, link); refresh(); return { el, refresh };
}
