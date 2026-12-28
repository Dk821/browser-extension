import { data } from '../../scripts/data.js';
import { el, icon, card, badge, header, empty, paged } from '../../scripts/ui.js';
import { table, guide, filterBar, part } from '../../scripts/visuals.js';
import { mix, onlineEntries } from '../../scripts/fresh.js';
import { articleLink } from '../../scripts/fresh.js';

const ONLINE = 'From UsingEnglish';

const TOPIC_ICONS = {
  [ONLINE]: 'rss',
  'Work and study': 'graduation-cap',
  'Feelings and health': 'flame',
  'Talking and secrets': 'messages-square',
  'Time and chance': 'clock',
  'Money and trouble': 'triangle-alert',
};

// [icon, short label]
const GUIDE = [
  ['book-open', 'Read it'],
  ['lightbulb', 'Get meaning'],
  ['messages-square', 'See example'],
  ['pencil', 'Use it'],
];

let topic = 'all';
let mode = 'cards';

const idiomCard = ([phrase, meaning, example, group, article]) => card(
  el('h2', { class: 'heading' }, el('span', { class: 'bubble' }, icon(TOPIC_ICONS[group] || 'quote', 16)), phrase),
  badge(group, 'accent'),
  part('lightbulb', 'Meaning', meaning),
  example && icon('arrow-down', 14),
  example && part('quote', 'Example', example),
  article && articleLink(article, 'Read on UsingEnglish'));

export async function render(view) {
  const bundled = await data('idioms');
  const online = (await onlineEntries('ue-idioms', bundled)).map((a) => [a.title, a.description, '', ONLINE, a]);
  const idioms = mix([...bundled, ...online]);
  const groups = [...new Set(idioms.map((i) => i[3]))];
  let query = '';
  if (topic !== 'all' && !groups.includes(topic)) topic = 'all';
  const results = el('div');

  function draw() {
    const found = idioms.filter(([phrase, meaning, , group]) => (topic === 'all' || group === topic)
      && `${phrase} ${meaning}`.toLowerCase().includes(query));
    if (!found.length) results.replaceChildren(empty('Nothing matches your search.'));
    else if (mode === 'table') results.replaceChildren(table({ head: ['Idiom', 'Meaning', 'Example'], rows: found.map((i) => i.slice(0, 3)) }, 'Idioms'));
    else results.replaceChildren(paged(found, idiomCard, 8));
  }

  view.append(
    header('Idioms', 'Common expressions whose meaning is different from the words.'),
    el('p', { class: 'muted' }, online.length ? `Includes ${online.length} more from UsingEnglish.` : 'Press Refresh at the top to add more from UsingEnglish.'),
    guide('How to learn an idiom', GUIDE),
    el('input', { class: 'input', type: 'search', placeholder: 'Search', 'aria-label': 'Search idioms', oninput: (e) => { query = e.target.value.trim().toLowerCase(); draw(); } }),
    filterBar({
      selects: [{ label: 'Topic',
      options: [['all', 'All topics', idioms.length], ...groups.map((g) => [g, g, idioms.filter((i) => i[3] === g).length])],
      selected: topic,
      onSelect: (value) => { topic = value; draw(); } }],
      mode,
      onMode: (value) => { mode = value; draw(); },
    }),
    results);
  draw();
}
