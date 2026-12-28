import { data } from '../../scripts/data.js';
import { articleLink, mix, onlineEntries } from '../../scripts/fresh.js';
import { el, icon, card, badge, header, empty, paged } from '../../scripts/ui.js';
import { table, filterBar, countOptions, part } from '../../scripts/visuals.js';

// Phrasal verbs are grouped by the small word that follows the verb.
const PARTICLES = ['up', 'out', 'off', 'on', 'down', 'other'];
const particle = ([phrase]) => {
  const word = phrase.toLowerCase().split(' ')[1];
  return PARTICLES.includes(word) ? word : 'other';
};
const PARTICLE_ICONS = { up: 'arrow-up', out: 'arrow-up-right', off: 'power', on: 'arrow-right', down: 'arrow-down', other: 'puzzle' };
const particleLabel = (p) => (p === 'other' ? 'Other' : `…${p}`);

let group = 'all';
let mode = 'cards';

const verbCard = (verb) => {
  const [phrase, meaning, example, article] = verb;
  const kind = particle(verb);
  return card(
    el('h2', { class: 'heading' }, el('span', { class: 'bubble' }, icon(PARTICLE_ICONS[kind], 16)), phrase),
    el('div', { class: 'row' }, badge(particleLabel(kind), 'accent'), article && badge('From UsingEnglish', 'warn')),
    part('lightbulb', 'Meaning', meaning),
    example && part('quote', 'Example', example),
    article && articleLink(article, 'Read on UsingEnglish ', icon('external-link', 14)));
};

export async function render(view) {
  const bundled = await data('phrasal-verbs');
  const online = (await onlineEntries('ue-phrasal', bundled)).map((a) => [a.title, a.description, '', a]);
  const verbs = mix([...bundled, ...online]);
  let query = '';
  const results = el('div');

  function draw() {
    const found = verbs.filter((v) => (group === 'all' || particle(v) === group) && `${v[0]} ${v[1]}`.toLowerCase().includes(query));
    if (!found.length) results.replaceChildren(empty('Nothing matches your search.'));
    else if (mode === 'table') results.replaceChildren(table({ head: ['Phrasal verb', 'Meaning', 'Example'], rows: found.map((v) => v.slice(0, 3)) }, 'Phrasal verbs'));
    else results.replaceChildren(paged(found, verbCard, 8));
  }

  view.append(
    header('Phrasal Verbs', online.length ? `Includes ${online.length} more from UsingEnglish.` : 'Press Refresh at the top to add more from UsingEnglish.'),
    el('label', { class: 'search' }, icon('search', 16),
      el('input', { class: 'input', type: 'search', placeholder: 'Search', 'aria-label': 'Search phrasal verbs', oninput: (e) => { query = e.target.value.trim().toLowerCase(); draw(); } })),
    filterBar({
      selects: [{ label: 'Particle', options: countOptions(verbs, 'All particles', PARTICLES, particle, particleLabel), selected: group, onSelect: (value) => { group = value; draw(); } }],
      mode,
      onMode: (value) => { mode = value; draw(); },
    }),
    results);
  draw();
}
