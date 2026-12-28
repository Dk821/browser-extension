import { PAGES, parseHash, href } from '../scripts/navigation.js';
import { load, update } from '../scripts/storage.js';
import { applyTheme, applySavedTheme } from '../scripts/theme.js';
import { el, icon, button } from '../scripts/ui.js';
import { footer } from '../scripts/contact.js';
import { refreshButton } from '../scripts/fresh.js';

const nav = document.getElementById('nav');
const main = document.getElementById('main');
const menu = document.getElementById('menu');
const themeButton = document.getElementById('theme');

function setTheme(theme) {
  const active = applyTheme(theme);
  themeButton.replaceChildren(icon(active === 'dark' ? 'sun' : 'moon'));
}

function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}

setTheme(applySavedTheme());
document.getElementById('refresh-slot').append(refreshButton(() => route()));
menu.append(icon('menu'));
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
document.getElementById('skip').addEventListener('click', (event) => { event.preventDefault(); main.focus(); });
themeButton.addEventListener('click', async () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  await update((s) => { s.prefs.theme = next; });
  if (parseHash(location.hash).page === 'settings') route();
});
nav.append(...PAGES.map((p) => el('a', { href: href(p.id), 'data-page': p.id }, icon(p.icon), p.label)));

const contactFooter = footer();

let visit = 0;
async function route() {
  const mine = ++visit;
  const { page, detail } = parseHash(location.hash);
  const meta = PAGES.find((p) => p.id === page);
  document.title = `${meta.label} · EnglishFlow`;
  nav.querySelectorAll('a').forEach((a) => a.toggleAttribute('aria-current', false));
  nav.querySelector(`[data-page="${page}"]`).setAttribute('aria-current', 'page');
  setMenu(false);
  // Each visit gets its own container, so a slow page cannot draw over a newer one.
  const view = el('div', { class: 'stack' });
  try {
    const module = await import(`../pages/${page}/${page}.js`);
    const state = await load();
    setTheme(state.prefs.theme);
    await module.render(view, { state, detail, setTheme, reload: route });
  } catch (error) {
    console.error(error);
    view.replaceChildren(el('p', { class: 'notice', role: 'alert' }, `This page could not be loaded. ${error.message}`), button('Try again', { onclick: route }));
  }
  if (mine === visit) main.replaceChildren(view, contactFooter);
}

addEventListener('hashchange', async () => {
  await route();
  scrollTo(0, 0);
  main.focus({ preventScroll: true });
});
route();
