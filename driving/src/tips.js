// İlk sürüşte sırayla çıkan kısa ipuçları. Görülen ipucu bir daha gösterilmez.
const KEY = 'artvin-rider-tips-v1', GAP = 5, SHOW = 8; // sn

/** İpuçları: until(durum) doğru olunca, yoksa SHOW saniye sonra biter. text: yazı ya da [tuş, iş] çiftleri */
export const tipList = ({ touch, map }) => (touch ? [
  { id: 'yan', text: 'Telefonu yan çevirirsen yolu daha iyi görürsün.', when: (s) => s.portrait, until: (s) => !s.portrait },
  { id: 'sur', text: 'Gaz sağda, yön okları solda. Hadi bas gaza!', until: (s) => s.speed > 3, stay: true },
  { id: 'kamera', text: '“Kamera” düğmesiyle görüşü değiştir, biri sürücü gözü.' },
  ...(map ? [{ id: 'harita', text: 'Küçük haritaya dokun, bir köy seç, yol tarifiyle git.' }] : []),
] : [
  { id: 'sur', text: [['W', 'gaz'], ['A', ''], ['D', 'direksiyon'], ['S', 'fren']], until: (s) => s.speed > 3, stay: true },
  { id: 'kamera', text: [['C', 'kamerayı değiştir, biri sürücü gözü']] },
  ...(map ? [{ id: 'harita', text: [['M', 'haritayı aç, bir köy seç, yol tarifiyle git']] }] : []),
  { id: 'mola', text: [['Esc', 'mola ver: araç, ses, bütün tuşlar']] },
]);

/** Sırayı tutar; ekrandan bağımsız. step() gösterilecek ipucunu ya da null döndürür. */
export function createSequence(list, seen = new Set(), onSeen = () => {}) {
  let i = 0, t = 0, wait = 0;
  return {
    step(dt, s) {
      if (!s.ok) return null;
      if (wait > 0) { wait -= dt; return null; }
      while (i < list.length && (seen.has(list[i].id) || (t === 0 && list[i].when && !list[i].when(s)))) i++;
      const tip = list[i]; if (!tip) return null;
      t += dt;
      if (tip.until?.(s) || (!tip.stay && t > SHOW)) { seen.add(tip.id); onSeen(seen); i++; t = 0; wait = GAP; return null; }
      return tip;
    },
  };
}

export function createTips({ el, touch, map }) {
  let seen = []; try { seen = JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { /* saklama kapalı */ }
  const seq = createSequence(tipList({ touch, map }), new Set(Array.isArray(seen) ? seen : []), (s) => { try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* önemli değil */ } });
  const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  let shown = null;
  return { step(dt, s) {
    const tip = seq.step(dt, { ...s, portrait: innerHeight > innerWidth }); if (tip === shown) return;
    shown = tip; el.hidden = !tip; if (!tip) return;
    el.replaceChildren(...(typeof tip.text === 'string' ? [make('span', tip.text)] : tip.text.flatMap(([k, what]) => [make('kbd', k), ...(what ? [make('span', what)] : [])])));
  } };
}
