import { data } from '../../scripts/data.js';
import { toggleFavorite, toggleLearned, dailyIndex } from '../../scripts/progress.js';
import { shuffle } from '../../scripts/quiz-engine.js';
import { load, LEVELS } from '../../scripts/storage.js';
import { mix, seed } from '../../scripts/fresh.js';
import { table, filterBar } from '../../scripts/visuals.js';
import { el, button, card, badge, header, cap, paged } from '../../scripts/ui.js';
import { runQuiz } from '../quiz/quiz.js';

const DAILY_COUNT = 5;
let tab = 'today';
let level = null;
let mode = 'cards';

export async function render(view, { state, detail }) {
  const words = await data('vocabulary');
  let saved = state;
  level ||= state.prefs.level;
  if (detail === 'today') tab = 'today';

  const body = el('div', { class: 'stack' });
  const list = el('div');
  let search = '';

  function wordCard(w, featured) {
    const node = el('section', { class: 'card' });
    const draw = () => {
      const fav = saved.favorites.includes(w.word);
      const known = saved.learned.includes(w.word);
      node.replaceChildren(
        el('div', { class: 'row' }, badge(cap(w.level), 'accent'), badge(w.pos), featured && badge('Word of the Day', 'warn')),
        el('h2', {}, w.word),
        el('p', {}, el('strong', {}, 'Meaning: '), w.meaning),
        el('p', {}, w.definition),
        el('p', { class: 'example' }, w.example),
        el('p', { class: 'muted' }, `Synonyms: ${w.synonyms.join(', ') || 'none common'}`),
        el('p', { class: 'muted' }, `Antonyms: ${w.antonyms.join(', ') || 'none common'}`),
        el('div', { class: 'row' },
          button(fav ? 'Favourite' : 'Add favourite', { iconName: 'star', 'aria-pressed': String(fav), onclick: async () => { saved = await toggleFavorite(w.word); draw(); } }),
          button(known ? 'Learned' : 'Mark learned', { iconName: 'check', 'aria-pressed': String(known), onclick: async () => { saved = await toggleLearned(w.word); draw(); } })));
    };
    draw();
    return node;
  }

  const pool = () => words.filter((w) => w.level === level);

  function filtered() {
    if (tab === 'favorites') return words.filter((w) => saved.favorites.includes(w.word));
    if (tab === 'learned') return words.filter((w) => saved.learned.includes(w.word));
    if (tab === 'today') {
      const items = pool();
      const start = (dailyIndex(items.length) + (seed() % items.length)) % items.length;
      return Array.from({ length: DAILY_COUNT }, (_, i) => items[(start + i) % items.length]);
    }
    return mix(pool()).filter((w) => `${w.word} ${w.meaning}`.toLowerCase().includes(search));
  }

  function drawList() {
    const items = filtered();
    if (mode === 'table' && items.length) {
      list.replaceChildren(table({ head: ['Word', 'Meaning', 'Example'], rows: items.map((w) => [w.word, w.meaning, w.example]) }, 'Words'));
      return;
    }
    list.replaceChildren(paged(items, (w) => wordCard(w), 6, tab === 'all' ? 'No words match your search.' : 'Nothing here yet.'));
  }

  function practise() {
    const items = pool();
    const questions = items.map((w) => ({
      question: `Which word means “${w.meaning}”?`,
      correct: w.word,
      options: [w.word, ...shuffle(items.filter((o) => o.word !== w.word)).slice(0, 3).map((o) => o.word)],
      explanation: `${w.word}: ${w.definition} Example: ${w.example}`,
    }));
    runQuiz(view, { id: 'vocabulary-practice', title: `${cap(level)} vocabulary`, questions }, 10, open);
  }

  async function draw() {
    saved = await load();
    body.replaceChildren();
    if (tab === 'today' && mode === 'cards') {
      const items = pool();
      // Starts at today's word, then moves on by one set each time you refresh.
      const day = dailyIndex(items.length);
      const start = (day + (seed() % items.length)) % items.length;
      const daily = items.map((_, i) => items[(start + i) % items.length]);
      body.append(el('h2', {}, 'Today’s collection'), paged(daily, (w) => wordCard(w, w === items[day]), DAILY_COUNT));
    } else {
      if (tab === 'all') body.append(el('input', { class: 'input', type: 'search', placeholder: 'Search words', 'aria-label': 'Search words', value: search, oninput: (e) => { search = e.target.value.toLowerCase(); drawList(); } }));
      body.append(list);
      drawList();
    }
  }

  function open() {
    view.replaceChildren(
      header('Vocabulary', 'Learn a few words each day, then test yourself.'),
      filterBar({
        selects: [
          { label: 'Level', options: LEVELS.map((l) => [l, cap(l), words.filter((w) => w.level === l).length]), selected: level, onSelect: (value) => { level = value; draw(); } },
          { label: 'List', options: [['today', 'Today'], ['all', 'All words'], ['favorites', 'Favourites'], ['learned', 'Learned']], selected: tab, onSelect: (value) => { tab = value; draw(); } },
        ],
        mode,
        onMode: (value) => { mode = value; draw(); },
      }),
      button('Practice quiz', { kind: 'primary', iconName: 'play', onclick: practise }),
      body);
    draw();
  }

  open();
}
