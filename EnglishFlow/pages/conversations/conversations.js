import { data } from '../../scripts/data.js';
import { href } from '../../scripts/navigation.js';
import { logPractice } from '../../scripts/progress.js';
import { mix } from '../../scripts/fresh.js';
import { table, filterBar, countOptions } from '../../scripts/visuals.js';
import { el, button, card, badge, header, paged } from '../../scripts/ui.js';

let filter = 'all';
let mode = 'cards';

export async function render(view, { detail }) {
  const list = await data('conversations');
  const talk = list.find((c) => c.id === detail);
  if (talk) return renderOne(view, talk);

  const results = el('div');
  const mixed = mix(list);
  const draw = () => {
    const found = mixed.filter((c) => filter === 'all' || c.category === filter);
    results.replaceChildren(mode === 'table'
      ? table({ head: ['Conversation', 'Category', 'Situation'], rows: found.map((c) => [el('a', { href: href('conversations', c.id) }, c.title), c.category, c.situation]) }, 'Conversations')
      : paged(found, (c) => el('a', { class: 'card tile', href: href('conversations', c.id) },
        badge(c.category, 'accent'), el('h2', {}, c.title), el('p', { class: 'muted' }, c.situation)), 5));
  };
  view.append(
    header('Conversations', 'Everyday dialogues with meanings, useful expressions and alternatives.'),
    filterBar({
      selects: [{ label: 'Category', options: countOptions(list, 'All categories', [...new Set(list.map((c) => c.category))], (c) => c.category), selected: filter, onSelect: (value) => { filter = value; draw(); } }],
      mode,
      onMode: (value) => { mode = value; draw(); },
    }),
    results);
  draw();
}

function renderOne(view, talk) {
  let practised = false;
  const toggles = talk.lines.map(([speaker, text, meaning]) => {
    const hidden = el('p', { class: 'muted', hidden: true }, `Meaning: ${meaning}`);
    const toggle = button('Show meaning', {
      iconName: 'eye',
      'aria-expanded': 'false',
      onclick: () => set(hidden.hidden),
    });
    function set(open) {
      hidden.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.lastChild.textContent = open ? 'Hide meaning' : 'Show meaning';
    }
    const node = el('div', { class: `line ${speaker === 'A' ? 'a' : 'b'}` },
      el('strong', {}, `Speaker ${speaker}`), el('p', {}, text), toggle, hidden);
    return { node, set };
  });
  const finish = button('Mark as practised', {
    kind: 'primary',
    iconName: 'check',
    onclick: async () => {
      if (practised) return;
      practised = true;
      finish.disabled = true;
      finish.lastChild.textContent = 'Practice recorded';
      await logPractice(talk.title);
    },
  });
  const list = (items) => el('ul', {}, items.map((t) => el('li', {}, t)));

  view.classList.add('narrow');
  view.append(
    el('a', { href: href('conversations') }, 'All conversations'),
    header(talk.title, talk.situation),
    el('div', { class: 'row' },
      button('Show all meanings', { onclick: () => toggles.forEach((t) => t.set(true)) }),
      button('Hide all', { onclick: () => toggles.forEach((t) => t.set(false)) })),
    card(el('p', { class: 'muted' }, 'Read both parts aloud, then check the meaning of each sentence.'), toggles.map((t) => t.node), finish),
    card(el('h2', {}, 'Useful expressions'), el('ul', {}, talk.expressions.map(([phrase, meaning]) => el('li', {}, el('strong', {}, phrase), ` — ${meaning}`)))),
    card(el('h2', {}, 'Alternative responses'), list(talk.alternatives)),
    card(el('h2', {}, 'Formal and informal'), el('div', { class: 'grid' },
      talk.styles.map(([formal, informal]) => el('div', {},
        el('p', {}, badge('Formal', 'accent'), ` ${formal}`),
        el('p', {}, badge('Informal'), ` ${informal}`))))));
}
