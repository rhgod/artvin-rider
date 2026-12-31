// Menü sekmeleri: aynı panel hem girişte hem molada kullanılır. Seçili değerler sekmenin altında yazar.
const TABS = ['car', 'style', 'weather', 'person', 'help'];

export function createMenu(onTab = () => {}) {
  const $ = (id) => document.getElementById(id);
  let tab = '';
  function show(id) {
    if (id === tab) return;
    tab = id; onTab(id);
    for (const t of TABS) { const b = $(`tab-${t}`), on = t === id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(`pane-${t}`).hidden = !on; }
  }
  for (const t of TABS) $(`tab-${t}`).addEventListener('click', () => show(t));
  $('tabs').addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!step) return;
    const open = TABS.filter((t) => !$(`tab-${t}`).hidden); show(open[(open.indexOf(tab) + step + open.length) % open.length]); $(`tab-${tab}`).focus(); e.stopPropagation();
  });
  show(TABS[0]);
  return { show, get tab() { return tab; } };
}

/** Geri alınamayan düğme: ilk basışta sorar, üç saniye içinde ikinci basışta yapar */
export function twoStep(button, run) {
  const label = button.querySelector('span'), calm = () => { clearTimeout(button.timer); button.classList.remove('sure'); label.textContent = button.dataset.label; };
  if (button.classList.contains('sure')) { calm(); run(); return; }
  button.dataset.label = label.textContent; button.classList.add('sure'); label.textContent = 'Emin misin?';
  button.timer = setTimeout(calm, 3000);
}
