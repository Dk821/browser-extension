import { load, update, resetProgress, LEVELS } from '../../scripts/storage.js';
import { el, button, card, chips, header, cap } from '../../scripts/ui.js';

export async function render(view, { state, setTheme, reload }) {
  const saved = el('p', { class: 'muted', role: 'status' });
  const note = (text) => { saved.textContent = text; };
  const set = async (key, value) => { await update((s) => { s.prefs[key] = value; }); note('Saved.'); };

  // Two-step confirmation inside the page.
  const resetArea = el('div', { class: 'stack' });
  const askReset = () => resetArea.replaceChildren(button('Reset learning progress', { kind: 'danger', iconName: 'rotate-ccw', onclick: confirmReset }));
  function confirmReset() {
    const cancel = button('Cancel', { onclick: askReset });
    resetArea.replaceChildren(
      el('p', { class: 'notice', role: 'alert' }, 'This permanently deletes completed lessons, quiz history, vocabulary lists, reading results and your streak. It cannot be undone.'),
      el('div', { class: 'row' },
        button('Yes, delete my progress', { kind: 'danger', onclick: async () => { await resetProgress(); askReset(); note('Learning progress was reset.'); } }),
        cancel));
    cancel.focus();
  }
  askReset();

  const theme = document.documentElement.dataset.theme;
  view.classList.add('narrow');
  view.append(
    header('Settings'),
    saved,
    card(el('h2', {}, 'Theme'), chips('Theme', [['light', 'Light'], ['dark', 'Dark']], theme, async (value) => { setTheme(value); await set('theme', value); })),
    card(el('h2', {}, 'Default learning level'), chips('Level', LEVELS.map((l) => [l, cap(l)]), state.prefs.level, (value) => set('level', value))),
    card(el('h2', {}, 'Daily learning goal'),
      el('label', { class: 'field' }, 'Activities per day',
        el('select', { class: 'input', onchange: (e) => set('goal', Number(e.target.value)) },
          [1, 2, 3, 5, 8, 10, 15, 20].map((n) => el('option', { value: n, selected: n === state.prefs.goal }, String(n))))),
      el('p', { class: 'muted' }, 'Lessons, quizzes, learned words, built sentences, readings and practised conversations each count as one.')),
    card(el('h2', {}, 'Learning progress'), resetArea),
    card(el('h2', {}, 'Privacy'),
      el('ul', {}, [
        'Your progress and settings stay in this browser (chrome.storage.local). Nothing is synced or uploaded.',
        'There is no account, analytics, tracking or advertising.',
        'The Refresh button gets idioms and phrasal verbs from UsingEnglish and new common mistakes from GitHub. They see an ordinary request from your IP address, without cookies or progress data.',
        '“Contact us” loads a Google Form, only when you open it. What you send goes to Google under its privacy policy.',
        'The extension does not record which links you open. Opening one takes you to that site, under its own privacy policy.',
      ].map((t) => el('li', {}, t)))),
    card(el('h2', {}, 'About'),
      el('p', {}, `EnglishFlow ${chrome.runtime.getManifest().version} — offline-first English practice.`),
      el('p', { class: 'muted' }, 'Icons by Lucide (ISC licence). Online idioms and phrasal verbs belong to UsingEnglish.')),
  );
}
