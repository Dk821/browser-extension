import { loadProgress, streakCount } from './src/services/storage.js';
import { el, clear } from './src/utils/helpers.js';
import { icon } from './src/components/icons.js';
import { errorBox } from './src/components/ui.js';
import * as home from './src/pages/home.js';
import * as learn from './src/pages/learn.js';
import * as lesson from './src/pages/lesson.js';
import * as tutor from './src/pages/tutor.js';
import * as quiz from './src/pages/quiz.js';
import * as settings from './src/pages/settings.js';
import * as cards from './src/pages/flashcards.js';
import * as interview from './src/pages/interview.js';
import * as roadmap from './src/pages/roadmap.js';
import * as news from './src/pages/news.js';

const PAGES = { home, learn, lesson, tutor, quiz, settings, cards, interview, roadmap, news };
const NAV = [['home', 'Home', 'home'], ['learn', 'Learn', 'book'], ['tutor', 'AI Tutor', 'sparkles'], ['quiz', 'Quiz', 'help'], ['settings', 'Profile', 'user']];

const $view = document.getElementById('view');
const $back = document.getElementById('back');
const $nav = document.getElementById('nav');
const history = [];
let current = { name: 'home', params: {} };
let renderId = 0;

async function refreshStreak() {
  const n = streakCount(await loadProgress());
  document.getElementById('streak').replaceChildren(icon('flame', 13), String(n));
}

async function render() {
  const id = ++renderId;
  const { name, params } = current;
  const page = PAGES[name];
  // Each render gets its own root, so a slow page can't draw over a newer one.
  const root = el('div', 'page');
  clear($view).append(root);
  $view.scrollTop = 0;
  $back.hidden = history.length === 0;
  document.getElementById('title').textContent = page.title;
  for (const b of $nav.children) b.classList.toggle('active', b.dataset.page === name);
  try {
    await page.render(root, params, { go, replace });
  } catch (err) {
    if (id === renderId) root.append(errorBox(err.message, render));
  }
  refreshStreak();
}

function go(name, params = {}) {
  history.push(current);
  current = { name, params };
  render();
}

function replace(name, params = {}) {
  current = { name, params };
  render();
}

for (const [page, label, ic] of NAV) {
  const b = el('button', 'nav-btn');
  b.type = 'button';
  b.dataset.page = page;
  b.append(icon(ic, 18), el('span', null, label));
  b.addEventListener('click', () => { history.length = 0; replace(page); });
  $nav.append(b);
}
$back.append(icon('arrowLeft', 16));
$back.addEventListener('click', () => { current = history.pop() || { name: 'home', params: {} }; render(); });
const $settings = document.getElementById('open-settings');
$settings.append(icon('settings', 16));
$settings.addEventListener('click', () => go('settings'));
document.addEventListener('progress-changed', refreshStreak);
render();
