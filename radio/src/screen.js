// Araç ekranı: 8-bit radyo + YouTube ve Spotify'ın resmî gömülü oynatıcıları.
// Kurallar: YouTube oynatıcısı en az 200x200 olur, üstüne hiçbir şey çizilmez ve görünmeden çalmaz;
// bu yüzden ekran kapanınca ya da ana sayfaya dönünce dış oynatıcı kaldırılır. 8-bit radyo arka planda çalabilir.
import { createRadio } from './radio.js';
import ataBari from '../songs/ata-bari.js';
import karsida from '../songs/karsida-cevirmeler.js';
import cilveloy from '../songs/cilveloy.js';

const SONGS = [ataBari, karsida, cilveloy];
// Yalnız sanatçının ya da yapımcının doğrulanmış kanalları
const LISTS = {
  youtube: [
    ['Herkesin bir derdi var', 'Volkan Konak', 'https://www.youtube.com/watch?v=z4UE5WzBSOU'],
    ['Çirkini alır mıyım', 'İsmail Türüt', 'https://www.youtube.com/watch?v=0GqfVvnXZFk'],
    ['Haberim var', 'Karataş', 'https://www.youtube.com/watch?v=QdyC-VZNlyU'],
    ['Toz pembe', 'manifest', 'https://www.youtube.com/watch?v=0pg0raFMNIU'],
    ['Çay elinden öteye', 'Şevval Sam', 'https://www.youtube.com/watch?v=oSOdRvoWzZ8'],
  ],
  spotify: [['Haberim var', 'Karataş', 'https://open.spotify.com/track/0UJqWBBndZ8LmpYIkBz1b5']],
};
const SITES = { youtube: ['YouTube', 'https://www.youtube.com/'], spotify: ['Spotify', 'https://open.spotify.com/'] };

/** Yapıştırılan bağlantı → { app, type, id }; tanınmayan her şey null */
export function parseLink(text) {
  let u; try { u = new URL(text.trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const path = u.pathname.split('/').filter(Boolean), host = u.hostname.replace(/^(www|m|music)\./, '');
  if (host === 'youtube.com' || host === 'youtu.be') {
    const id = host === 'youtu.be' ? path[0] : u.searchParams.get('v') ?? (/^(shorts|live|embed)$/.test(path[0]) ? path[1] : null), list = u.searchParams.get('list');
    if (/^[\w-]{11}$/.test(id ?? '')) return { app: 'youtube', type: 'video', id };
    return /^[\w-]{12,64}$/.test(list ?? '') ? { app: 'youtube', type: 'playlist', id: list } : null;
  }
  if (host === 'open.spotify.com') {
    const [type, id] = path[0]?.startsWith('intl-') ? path.slice(1) : path;
    if (/^(track|album|playlist|artist|episode|show)$/.test(type) && /^[A-Za-z0-9]{22}$/.test(id ?? '')) return { app: 'spotify', type, id };
  }
  return null;
}
const embed = ({ app, type, id }) => app === 'spotify' ? `https://open.spotify.com/embed/${type}/${id}`
  : `https://www.youtube-nocookie.com/embed/${type === 'video' ? id : 'videoseries'}?autoplay=1&playsinline=1&rel=0${type === 'video' ? '' : `&list=${id}`}`;

const CSS = `
.car-screen{position:fixed;right:16px;bottom:16px;z-index:20;width:min(420px,calc(100vw - 32px));background:#10231f;color:#fff7e3;border:10px solid #23272b;font:16px/1.4 system-ui,sans-serif;box-sizing:border-box}
.car-screen[hidden],.car-screen [hidden]{display:none!important}.car-screen *{box-sizing:border-box}
.car-screen header{display:flex;align-items:center;gap:8px;background:#23272b;min-height:44px}
.car-screen header b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.car-screen button,.car-screen a{font:inherit;color:inherit;background:#1f4a3d;border:0;min-height:44px;padding:8px 14px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.car-screen button:hover,.car-screen a:hover{background:#2b6654}.car-screen :focus-visible{outline:3px solid #ffd23f;outline-offset:-3px}
.car-screen .home{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:14px}
.car-screen .home button{height:104px;justify-content:center;font-weight:700;font-size:17px;color:#fff}
.car-screen .home [data-app=radio]{background:#c8321f}.car-screen .home [data-app=youtube]{background:#2f6fb2}.car-screen .home [data-app=spotify]{background:#6a4ba3}
.car-screen .list{display:grid;gap:4px;padding:10px;max-height:236px;overflow:auto}
.car-screen .list button{justify-content:space-between;gap:12px;text-align:left}.car-screen .list button[aria-pressed=true]{background:#ffd23f;color:#1c2b12}
.car-screen .list small{opacity:.8;font-size:13px}
.car-screen .row{display:flex;flex-wrap:wrap;gap:6px;padding:0 10px 10px}
.car-screen input{flex:1;min-width:0;min-height:44px;font:inherit;padding:0 10px;border:0;background:#fff7e3;color:#10231f}
.car-screen iframe{display:block;width:100%;height:225px;border:0;background:#000}.car-screen p{margin:0;padding:0 12px 10px;font-size:14px}`;

/**
 * audio(): { ctx, input } ya da ses henüz başlamadıysa null (oyunda: () => sound.radio).
 * Dönen: open, close, toggle, stop, isOpen, radio.
 */
export function createScreen({ audio, parent = document.body }) {
  if (!document.getElementById('car-screen-css')) { const s = document.createElement('style'); s.id = 'car-screen-css'; s.textContent = CSS; document.head.append(s); }
  const el = document.createElement('section');
  el.className = 'car-screen'; el.hidden = true; el.setAttribute('aria-label', 'Araç ekranı');
  el.innerHTML = '<header><button data-do="home">Menü</button><b></b><button data-do="close">Kapat</button></header><div class="body"></div>';
  parent.append(el);
  const title = el.querySelector('b'), body = el.querySelector('.body');
  let radio = null, app = null;

  const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const drop = () => body.querySelector('iframe')?.remove();
  function getRadio() {
    if (radio) return radio;
    const a = audio(); if (!a) return null;
    radio = createRadio({ ctx: a.ctx, out: a.input, songs: SONGS, volume: 0.8 });
    radio.onChange(() => { if (app === 'radio') paintRadio(); });
    return radio;
  }
  function home() {
    drop(); app = null; title.textContent = '';
    body.replaceChildren(make('div', { className: 'home' }, ...[['radio', '8-bit radyo'], ['youtube', 'YouTube'], ['spotify', 'Spotify']].map(([id, name]) => {
      const b = make('button', { textContent: name, onclick: () => show(id) }); b.dataset.app = id; return b;
    })));
  }
  function paintRadio() {
    const s = radio?.state;
    title.textContent = s?.playing ? s.song.title : '8-bit radyo';
    const list = make('div', { className: 'list' }, ...SONGS.map((song, i) => {
      const b = make('button', { onclick: () => { const r = getRadio(); if (r) { r.select(i); r.play(); } } }, make('span', { textContent: song.title }), make('small', { textContent: song.region }));
      b.setAttribute('aria-pressed', !!s?.playing && s.index === i); return b;
    }));
    body.replaceChildren(list, make('div', { className: 'row' },
      make('button', { textContent: s?.playing ? 'Durdur' : 'Çal', onclick: () => getRadio()?.toggle() }),
      make('button', { textContent: 'Sonraki', onclick: () => { const r = getRadio(); if (r) { r.next(); r.play(); } } }),
      make('button', { textContent: s?.speaker ? 'Hoparlör: küçük' : 'Hoparlör: normal', onclick: () => { const r = getRadio(); r?.setSpeaker(!r.state.speaker); } })));
  }
  function show(id) {
    app = id;
    if (id === 'radio') { drop(); paintRadio(); return; }
    const [name, site] = SITES[id]; title.textContent = name;
    const input = make('input', { type: 'url', placeholder: `${name} bağlantısı yapıştır` }), note = make('p', { hidden: true });
    input.setAttribute('aria-label', input.placeholder); note.setAttribute('role', 'status');
    const go = () => { const link = parseLink(input.value); if (link) play(link, input.value.trim(), 'Kendi bağlantın'); else { note.textContent = 'Bu bağlantıyı tanımadım. YouTube veya Spotify bağlantısı olmalı.'; note.hidden = false; } };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); };
    body.replaceChildren(
      make('div', { className: 'list' }, ...LISTS[id].map(([t, who, url]) => make('button', { onclick: () => play(parseLink(url), url, t) }, make('span', { textContent: t }), make('small', { textContent: who })))),
      make('div', { className: 'row' }, input, make('button', { textContent: 'Aç', onclick: go })), note,
      make('div', { className: 'row' }, make('a', { href: site, target: '_blank', rel: 'noopener', textContent: `${name} sitesini aç` })));
  }
  function play(link, url, name) {
    radio?.stop(); app = link.app; title.textContent = name;
    const frame = make('iframe', { src: embed(link), title: name, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', referrerPolicy: 'strict-origin-when-cross-origin' });
    body.replaceChildren(frame, make('div', { className: 'row', style: 'padding-top:10px' },
      make('button', { textContent: 'Liste', onclick: () => show(link.app) }),
      make('a', { href: url, target: '_blank', rel: 'noopener', textContent: 'Sitesinde aç' })));
  }
  // Oynatıcıya tıklanınca klavye çerçevede kalır; kısa süre sonra direksiyona geri ver
  addEventListener('blur', () => setTimeout(() => {
    const f = document.activeElement;
    if (f?.tagName === 'IFRAME' && el.contains(f)) { f.blur(); window.focus(); }
  }, 250));
  el.addEventListener('click', (e) => {
    const act = e.target.dataset?.do;
    if (act === 'home') home(); else if (act === 'close') api.close();
    if (e.target.closest('button')) document.activeElement?.blur?.(); // boşluk tuşu el freni olarak kalsın
  });
  const api = {
    open() { el.hidden = false; if (!body.firstChild) home(); },
    close() { if (body.querySelector('iframe')) home(); el.hidden = true; }, // dış oynatıcı görünmeden çalamaz
    toggle() { if (el.hidden) api.open(); else api.close(); },
    stop() { radio?.stop(); if (body.querySelector('iframe')) home(); },
    get isOpen() { return !el.hidden; },
    get radio() { return radio; },
  };
  return api;
}
