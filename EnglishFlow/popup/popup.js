// The popup runs every module inside its own box, reusing the files in pages/.
import { PAGES, parseHash, href, dashboardUrl } from '../scripts/navigation.js';
import { load } from '../scripts/storage.js';
import { applyTheme, applySavedTheme } from '../scripts/theme.js';
import { data } from '../scripts/data.js';
import { streak, dayKey, dailyIndex, percent } from '../scripts/progress.js';
import { footer } from '../scripts/contact.js';
import { refreshButton } from '../scripts/fresh.js';
import { el, icon, button, card, progressBar } from '../scripts/ui.js';

const LAST_PLACE = 'englishflow.popup';
const bar = document.getElementById('bar');
const app = document.getElementById('app');

async function wordCard(level) {
  try {
    const words = await data('vocabulary');
    const pool = words.filter((w) => w.level === level);
    const word = pool[dailyIndex(pool.length)];
    return card(el('span', { class: 'muted' }, 'Word of the Day'), el('h3', {}, word.word), el('p', {}, word.definition));
  } catch (error) {
    // The rest of the popup still works without the word.
    console.warn(error.message);
    return el('p', { class: 'notice', role: 'alert' }, error.message);
  }
}

async function menu(view, state) {
  const done = state.days[dayKey()] || 0;
  view.append(
    card(
      el('div', { class: 'row between' }, el('strong', {}, 'Today’s goal'), el('span', { class: 'muted' }, `${done} of ${state.prefs.goal}`)),
      progressBar(percent(done, state.prefs.goal), 'Daily goal'),
      el('span', { class: 'row muted' }, icon('flame', 16), `${streak(state.days)}-day streak`)),
    await wordCard(state.prefs.level),
    el('nav', { class: 'links', 'aria-label': 'Modules' },
      PAGES.map((p) => el('a', { href: href(p.id) }, icon(p.icon), p.label))),
  );
}

// Kept between redraws so it can keep spinning while the page reloads.
const refresher = refreshButton(() => route());

const COMPACT = 'englishflow.compact';

function sizeButton() {
  const node = button('', { onclick: () => set(!document.body.classList.contains('compact')) });
  function set(compact) {
    document.body.classList.toggle('compact', compact);
    localStorage.setItem(COMPACT, compact ? '1' : '');
    const label = compact ? 'Larger view' : 'Smaller view';
    node.replaceChildren(icon(compact ? 'maximize-2' : 'minimize-2', 16));
    node.setAttribute('aria-label', label);
    node.title = label;
  }
  set(Boolean(localStorage.getItem(COMPACT)));
  return node;
}
const resizer = sizeButton();

function drawBar(page) {
  const meta = PAGES.find((p) => p.id === page);
  bar.replaceChildren(
    meta ? button('', { iconName: 'chevron-left', 'aria-label': 'Back to menu', title: 'Back to menu', onclick: () => { location.hash = ''; } })
      : el('img', { src: '../assets/icons/icon-32.png', alt: '', width: 24, height: 24 }),
    el('strong', {}, meta ? meta.label : 'EnglishFlow'),
    refresher,
    resizer,
    button('', { iconName: 'external-link', 'aria-label': 'Open in a full tab', title: 'Open in a full tab', onclick: () => chrome.tabs.create({ url: dashboardUrl(page || 'home') }) }));
}

let visit = 0;
async function route() {
  const mine = ++visit;
  const { page, detail } = parseHash(location.hash);
  const atMenu = !location.hash.replace(/^#\/?/, '');
  drawBar(atMenu ? null : page);
  // The popup closes when you click away, so remember where you were.
  localStorage.setItem(LAST_PLACE, atMenu ? '' : location.hash);
  const view = el('div', { class: 'stack' });
  try {
    const state = await load();
    applyTheme(state.prefs.theme);
    if (atMenu) await menu(view, state);
    else {
      const module = await import(`../pages/${page}/${page}.js`);
      await module.render(view, { state, detail, setTheme: applyTheme, reload: route });
    }
  } catch (error) {
    console.error(error);
    view.replaceChildren(el('p', { class: 'notice', role: 'alert' }, `This page could not be loaded. ${error.message}`), button('Try again', { onclick: route }));
  }
  if (mine !== visit) return;
  app.replaceChildren(view);
  app.scrollTop = 0;
}

applySavedTheme();
document.body.append(footer());
if (!location.hash) history.replaceState(null, '', localStorage.getItem(LAST_PLACE) || location.pathname);
addEventListener('hashchange', async () => {
  await route();
  app.focus({ preventScroll: true });
});
route();
