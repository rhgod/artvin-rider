// Arama uygulaması: rehberden birini ara, çalsın, açılsın. Kişiler uydurma; gerçek kişi adı konmaz.
const CONTACTS = [
  { name: 'Muhtar', line: 'Alo? Yayladayım yeğenim, akşama kahveye uğra.' },
  { name: 'Çekici', line: 'Abi yol dar, ben oraya çıkamam. Yavaş sür yeter.' },
  { name: 'Fırın', line: 'Sıcak ekmek çıktı, gelirken al!' },
];
const RINGS = 2, GAP = 2.2; // kaç kez çalar, iki çalış arası (sn)

export function createCallApp({ sound }) {
  const root = document.createElement('div'); root.className = 'app call';
  const list = document.createElement('div'); list.className = 'contacts';
  const talk = document.createElement('div'); talk.className = 'talk'; talk.hidden = true;
  talk.innerHTML = '<i aria-hidden="true"></i><h2></h2><p class="state"></p><p class="line" role="status"></p><button type="button" aria-label="Kapat"></button>';
  root.innerHTML = '<h1>Arama</h1>'; root.append(list, talk);
  const [face, title, state, line, hang] = talk.children;
  let who = null, t = 0, rang = 0;

  /** Türkiye'nin çalma sesi: 1 sn 425 Hz */
  function ring() {
    const out = sound.effects; if (!out) return;
    const { ctx, input } = out, o = ctx.createOscillator(), g = ctx.createGain(), now = ctx.currentTime;
    o.frequency.value = 425; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.12, now + 0.02); g.gain.setValueAtTime(0.12, now + 0.95); g.gain.linearRampToValueAtTime(0, now + 1);
    o.connect(g).connect(input); o.start(now); o.stop(now + 1);
  }
  function stop() { who = null; talk.hidden = true; list.hidden = false; }
  function call(c) {
    who = c; t = 0; rang = 0; list.hidden = true; talk.hidden = false;
    face.textContent = c.name[0]; title.textContent = c.name; state.textContent = 'Aranıyor…'; line.textContent = '';
  }
  for (const c of CONTACTS) {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<i aria-hidden="true">${c.name[0]}</i><span>${c.name}</span>`;
    b.addEventListener('click', () => { b.blur(); call(c); }); list.append(b);
  }
  hang.addEventListener('click', () => { hang.blur(); stop(); });

  return {
    id: 'call', name: 'Arama', color: '#2f9d55', icon: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
    root,
    /** Görüşme sürerken karakter telefonu kulağına götürür */
    get pose() { return who ? 'ear' : 'hold'; },
    close: stop,
    /** Geri: görüşmeyi kapatır. false: kapatacak bir şey yoktu */
    back() { if (!who) return false; stop(); return true; },
    update(dt) {
      if (!who) return;
      t += dt;
      if (rang < RINGS) { if (t >= rang * GAP) { ring(); rang++; } }
      else if (t >= RINGS * GAP) {
        const s = Math.floor(t - RINGS * GAP);
        state.textContent = `0:${String(Math.min(59, s)).padStart(2, '0')}`; if (!line.textContent) line.textContent = who.line;
        if (s >= 9) stop();
      }
    },
  };
}
