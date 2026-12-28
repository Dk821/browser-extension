import { entries } from '../../scripts/remote.js';
import { mix } from '../../scripts/fresh.js';
import { el, icon, card, badge, header, paged } from '../../scripts/ui.js';
import { table, guide, filterBar } from '../../scripts/visuals.js';

const TYPE_ICONS = {
  'Verbs and tenses': 'clock',
  Prepositions: 'arrow-right',
  'Nouns and articles': 'book-open',
  'Word choice': 'messages-square',
};

// [icon, short label]
const GUIDE = [
  ['eye', 'Read it'],
  ['search', 'Spot error'],
  ['check', 'Fix it'],
  ['lightbulb', 'Remember why'],
];

let type = 'all';
let mode = 'cards';

const sentence = (tone, name, label, text) => el('div', { class: `verdict ${tone}` },
  icon(name, 18), el('div', {}, el('span', { class: 'label' }, label), el('p', {}, tone === 'bad' ? el('s', {}, text) : text)));

const mistakeCard = ([wrong, right, why, group]) => card(
  el('div', { class: 'row' }, el('span', { class: 'bubble' }, icon(TYPE_ICONS[group] || 'triangle-alert', 16)), badge(group, 'accent')),
  sentence('bad', 'circle-x', 'Incorrect', wrong),
  sentence('good', 'circle-check', 'Correct', right),
  el('div', { class: 'why' }, icon('lightbulb', 16), el('p', {}, why)));

export async function render(view) {
  const mistakes = mix(await entries('common-mistakes'));
  let query = '';
  const results = el('div');

  function draw() {
    const found = mistakes.filter(([wrong, right, why, group]) => (type === 'all' || group === type)
      && `${wrong} ${right} ${why}`.toLowerCase().includes(query));
    if (mode === 'table' && found.length) results.replaceChildren(table({ head: ['Incorrect', 'Correct', 'Why'], rows: found.map((m) => m.slice(0, 3)) }, 'Common mistakes'));
    else results.replaceChildren(paged(found, mistakeCard, 8, 'Nothing matches your search.'));
  }

  view.append(
    header('Common Mistakes', 'Errors learners often make, and how to fix them.'),
    guide('How to fix a mistake', GUIDE),
    el('input', { class: 'input', type: 'search', placeholder: 'Search', 'aria-label': 'Search common mistakes', oninput: (e) => { query = e.target.value.trim().toLowerCase(); draw(); } }),
    filterBar({
      selects: [{ label: 'Type',
      options: [['all', 'All types', mistakes.length], ...[...new Set([...Object.keys(TYPE_ICONS), ...mistakes.map((m) => m[3])])].map((g) => [g, g, mistakes.filter((i) => i[3] === g).length])],
      selected: type,
      onSelect: (value) => { type = value; draw(); } }],
      mode,
      onMode: (value) => { mode = value; draw(); },
    }),
    results);
  draw();
}
