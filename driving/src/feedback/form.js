// Geri bildirim penceresi: o anki görüntü (üstüne çizilebilir), bulunulan yer ve yazı.
import { SERVER, createStore } from './store.js';
import './feedback.css';

const KINDS = { yer: 'Yer, köy, yol', surus: 'Araba, sürüş', hata: 'Bozuk bir şey', fikir: 'Fikir, istek' };
const NAME = 'artvin-rider-feedback-name', WIDTH = 1280, MAX_SHOT = 600000;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

/**
 * where(): { label, lat, lon, x, y, z, details }, bildirim açıldığı andaki yer ve oyun durumu.
 * capture() her karede, çizimden hemen sonra çağrılmalı: WebGL görüntüsü yalnız o anda okunabilir.
 */
export function createFeedback({ canvas, where, notice, server = SERVER }) {
  const store = createStore({ server });
  let wanted = false, place = null, id = null, clean = null, pen = null, marked = false, sending = false;

  const shot = el('canvas', { className: 'shot' }), ctx = shot.getContext('2d');
  const undo = el('button', { type: 'button', textContent: 'Çizimi sil', hidden: true });
  const spot = el('p', { className: 'spot' }), error = el('p', { className: 'error' }); error.setAttribute('role', 'alert');
  const kinds = Object.entries(KINDS).map(([value, text], i) => el('label', {}, el('input', { type: 'radio', name: 'kind', value, defaultChecked: i === 0 }), el('span', { textContent: text })));
  const text = el('textarea', { name: 'text', required: true, maxLength: 4000, rows: 5, placeholder: 'Örnek: Bu ev iki katlı ve ahşap olmalı, önünde de çeşme var.' });
  const name = el('input', { name: 'name', maxLength: 60, autocomplete: 'nickname', placeholder: 'Kimden geldiğini bilelim' });
  const cancel = el('button', { type: 'button', textContent: 'Vazgeç' }), send = el('button', { type: 'submit', className: 'send', textContent: 'Gönder' });
  const form = el('form', {},
    el('h2', { textContent: 'Geri bildirim' }),
    el('div', { className: 'picture' }, shot, el('div', { className: 'mark' }, el('span', { textContent: 'Göstermek istediğin yeri resmin üstünde çizerek işaretle.' }), undo)), spot,
    el('label', { className: 'field' }, el('span', { textContent: 'Ne yanlış, nasıl olmalı?' }), text),
    el('fieldset', {}, el('legend', { textContent: 'Ne hakkında?' }), ...kinds),
    el('label', { className: 'field' }, el('span', { textContent: 'Adın (istersen)' }), name),
    el('p', { className: 'privacy', textContent: 'Yazın, bu resim, oyundaki yerin ve tarayıcı bilgin gönderilir. Yalnız oyunu yapanlar görür.' }), error,
    el('div', { className: 'acts' }, cancel, send));
  const dialog = el('dialog', { id: 'feedback' }, form); dialog.setAttribute('aria-label', 'Geri bildirim'); document.body.append(dialog);
  try { name.value = localStorage.getItem(NAME) ?? ''; } catch { /* saklama kapalı */ }

  // --- Resmin üstüne çizme ---
  const at = (e) => { const r = shot.getBoundingClientRect(); return [(e.clientX - r.left) * shot.width / r.width, (e.clientY - r.top) * shot.height / r.height]; };
  shot.addEventListener('pointerdown', (e) => {
    if (e.button || sending) return; e.preventDefault(); shot.setPointerCapture(e.pointerId); pen = { id: e.pointerId, p: at(e) }; marked = true; undo.hidden = false;
    ctx.fillStyle = '#ff2d1f'; ctx.beginPath(); ctx.arc(...pen.p, 4, 0, 7); ctx.fill();
  });
  shot.addEventListener('pointermove', (e) => {
    if (pen?.id !== e.pointerId) return; const p = at(e);
    ctx.strokeStyle = '#ff2d1f'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...pen.p); ctx.lineTo(...p); ctx.stroke(); pen.p = p;
  });
  for (const n of ['pointerup', 'pointercancel']) shot.addEventListener(n, (e) => { if (pen?.id === e.pointerId) pen = null; });
  undo.addEventListener('click', () => { ctx.drawImage(clean, 0, 0); marked = false; undo.hidden = true; });

  /** Oyun görüntüsü, üstünde minimap ya da açıksa büyük harita */
  function picture() {
    const k = Math.min(1, WIDTH / Math.max(innerWidth, innerHeight)); shot.width = Math.round(innerWidth * k); shot.height = Math.round(innerHeight * k);
    ctx.drawImage(canvas, 0, 0, shot.width, shot.height);
    for (const c of document.querySelectorAll('.ar-mini canvas, .ar-map canvas')) {
      if (!c.width || !c.checkVisibility({ visibilityProperty: true })) continue;
      const r = c.getBoundingClientRect(); ctx.save();
      if (c.closest('.ar-mini')) { ctx.beginPath(); ctx.ellipse((r.left + r.width / 2) * k, (r.top + r.height / 2) * k, r.width / 2 * k, r.height / 2 * k, 0, 0, 7); ctx.clip(); }
      ctx.drawImage(c, r.left * k, r.top * k, r.width * k, r.height * k); ctx.restore();
    }
    clean = el('canvas', { width: shot.width, height: shot.height }); clean.getContext('2d').drawImage(shot, 0, 0);
  }
  const jpeg = () => { for (const q of [0.82, 0.6, 0.4]) { const s = shot.toDataURL('image/jpeg', q); if (s.length <= MAX_SHOT) return s; } return null; };

  // Oyunun tuşları pencere açıkken çalışmasın
  for (const n of ['keydown', 'keyup']) dialog.addEventListener(n, (e) => { e.stopPropagation(); if (n === 'keydown' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });
  dialog.addEventListener('cancel', (e) => { if (sending || text.value.trim()) e.preventDefault(); }); // Esc, yazılanı silmesin
  cancel.addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (sending) return;
    if (!text.value.trim()) { error.textContent = 'Önce ne gördüğünü yaz.'; text.focus(); return; }
    sending = true; send.disabled = cancel.disabled = true; send.textContent = 'Gönderiliyor…'; error.textContent = '';
    try { localStorage.setItem(NAME, name.value.trim()); } catch { /* önemli değil */ }
    const { label, details, ...spotNow } = place;
    const result = await store.send({ id, kind: new FormData(form).get('kind'), body: text.value.trim(), author: name.value.trim() || null, place: label, ...spotNow, shot: jpeg(), details: { ...details, marked } });
    sending = false; send.disabled = cancel.disabled = false; send.textContent = 'Gönder';
    if (result === 'failed') { error.textContent = 'Gönderilemedi. İnternetini kontrol edip yeniden dene.'; return; }
    text.value = ''; dialog.close();
    notice(result === 'sent' ? 'Geri bildirimin ulaştı, sağ ol!' : 'Kaydedildi, internet gelince gönderilecek', 3);
    if (result === 'sent') store.flush();
  });

  if (server.url) { store.flush(); addEventListener('online', () => store.flush()); }
  return {
    ready: !!server.url,
    get open() { return wanted || dialog.open; },
    start() { if (!wanted && !dialog.open) wanted = true; },
    capture() {
      if (!wanted) return; wanted = false;
      picture(); place = where(); id = uuid(); marked = false; undo.hidden = true; error.textContent = '';
      spot.textContent = place.lat == null ? place.label : `${place.label} · ${place.lat.toFixed(6)}, ${place.lon.toFixed(6)}`;
      dialog.showModal(); form.scrollTop = 0; if (!document.body.classList.contains('touch')) text.focus({ preventScroll: true });
    },
  };
}
