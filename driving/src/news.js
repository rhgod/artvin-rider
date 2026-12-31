// Sürüm ve "Yenilikler" penceresi. Yeni sürümde en üste bir kayıt ekle: herkes ilk girişte bir kez görür.
import './news.css';

export const RELEASES = [
  { version: '0.10', news: [
    ['Telefon', 'Arabadan inip Q’ya bas (dokunmatikte “Telefon”). Ana ekranda kamera ve arama var.'],
    ['Selfie ve fotoğraf', 'Ön ya da arka kamerayla çek; resim iner, izin verirsen panoya da kopyalanır.'],
  ] },
  { version: '0.9', news: [
    ['Artvin’den Şavşat’a', 'Yol artık Artvin merkezden başlıyor: 72 km, gerçek harita.'],
    ['Canlı hava', 'Artvin’de o an hava nasılsa oyunda da öyle. İstersen menüden kendin seç.'],
    ['Kar ve çamur', 'Karda yol kayar, lastik izin kalır. Yağmurda toprak yollar çamur olur.'],
    ['Daha kontrollü sürüş', 'Virajda ve yokuş aşağı arabayı yolda tutmak kolaylaştı.'],
    ['Yeni menü', 'Yol, araç, hava ve karakter seçimi tek yerde.'],
  ] },
];
export const VERSION = RELEASES[0].version;
const KEY = 'artvin-rider-version';

export function createNews() {
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const ok = el('button', { type: 'button', textContent: 'Tamam' }), [now] = RELEASES;
  const dialog = el('dialog', { id: 'news' },
    el('header', {}, el('h2', { textContent: `Beta ${now.version} yenilikleri` })),
    el('div', { className: 'body', tabIndex: -1 }, el('dl', {}, ...now.news.map(([title, text]) => el('div', {}, el('dt', { textContent: title }), el('dd', { textContent: text })))),
      el('p', { textContent: 'Oyun daha bitmedi, buna beta diyoruz. Yanlış bir yer ya da hata görürsen oyundaki “Bildir” ile bize yaz.' })), ok);
  dialog.setAttribute('aria-labelledby', 'news-title'); dialog.querySelector('h2').id = 'news-title'; document.body.append(dialog);
  ok.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // pencerenin dışı
  for (const n of ['keydown', 'keyup']) dialog.addEventListener(n, (e) => e.stopPropagation()); // oyunun tuşları çalışmasın
  const show = () => { if (!dialog.open) { dialog.showModal(); ok.focus({ preventScroll: true }); } };
  let seen = null; try { seen = localStorage.getItem(KEY); } catch { /* saklama kapalı */ }
  if (seen !== VERSION) { show(); dialog.addEventListener('close', () => { try { localStorage.setItem(KEY, VERSION); } catch { /* önemli değil */ } }, { once: true }); }
  return { show, get open() { return dialog.open; } };
}
