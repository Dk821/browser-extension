// Tables and flow charts built from lesson data.
import { el, icon, card } from './ui.js';

export const heading = (name, text) => el('h3', { class: 'heading' }, el('span', { class: 'bubble' }, icon(name, 16)), text);

export function table({ head, rows }, caption) {
  return el('div', { class: 'table-wrap' }, el('table', {},
    el('caption', { class: 'sr-only' }, caption),
    el('thead', {}, el('tr', {}, head.map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, rows.map((row) => el('tr', {}, row.map((cell, i) => (i ? el('td', {}, cell) : el('th', { scope: 'row' }, cell))))))));
}

/** An icon beside a small label and its text. */
export const part = (name, label, content) => el('div', { class: 'idiom-part' },
  icon(name, 16), el('div', {}, el('span', { class: 'label' }, label), el('p', {}, content)));

const arrow = (label) => el('li', { class: 'flow-arrow', 'aria-hidden': label ? undefined : 'true' }, icon('arrow-down', 16), label);

/**
 * "steps" is a sequence of [label, example].
 * "choose" is a list of [question, answer if yes], ending with the answer if every reply is no.
 */
export function flowChart(flow) {
  const nodes = flow.type === 'steps'
    ? flow.items.flatMap(([label, example], i) => [
      i > 0 && arrow(),
      el('li', { class: 'flow-node' }, el('span', { class: 'flow-number' }, String(i + 1)), el('span', {}, el('strong', {}, label), el('span', { class: 'muted' }, example))),
    ])
    : [
      ...flow.items.flatMap(([ask, yes], i) => [
        i > 0 && arrow('No'),
        el('li', { class: 'flow-node ask' }, icon('circle-help'), el('strong', {}, ask)),
        el('li', { class: 'flow-yes' }, el('span', { class: 'badge good' }, 'Yes'), icon('arrow-right', 16), el('span', {}, yes)),
      ]),
      arrow('No'),
      el('li', { class: 'flow-node end' }, icon('circle-check'), el('strong', {}, flow.otherwise)),
    ];
  return el('ol', { class: 'flow', 'aria-label': flow.title }, nodes);
}

/** A one-row guide; steps are [icon, short label]. */
export const guide = (title, steps) => card(
  el('h2', { class: 'guide-title' }, title),
  el('ol', { class: 'guide' }, steps.map(([name, label]) => el('li', {}, el('span', { class: 'bubble' }, icon(name, 18)), label))));

/** One row: dropdown filters, then optional Cards / Table icon buttons. options are [value, text, count]. */
export function filterBar({ selects, mode, onMode }) {
  const dropdowns = selects.map(({ label, options, selected, onSelect }) => el('select', { class: 'input', 'aria-label': label, onchange: (e) => onSelect(e.target.value) },
    options.map(([value, text, count]) => el('option', { value, selected: value === selected }, count === undefined ? text : `${text} (${count})`))));
  if (!onMode) return el('div', { class: 'filter-bar' }, dropdowns);
  const views = el('div', { class: 'view-switch', role: 'group', 'aria-label': 'View' });
  for (const [value, name, text] of [['cards', 'layout-grid', 'Cards'], ['table', 'table', 'Table']]) {
    views.append(el('button', {
      type: 'button',
      'aria-pressed': String(value === mode),
      'aria-label': `${text} view`,
      title: `${text} view`,
      onclick: (event) => {
        views.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === event.currentTarget)));
        onMode(value);
      },
    }, icon(name, 16)));
  }
  return el('div', { class: 'filter-bar' }, dropdowns, views);
}

/** Options for a dropdown: "All" followed by each group, with how many items are in it. */
export const countOptions = (items, allText, groups, groupOf, labelOf = (g) => g) => [
  ['all', allText, items.length],
  ...groups.map((g) => [g, labelOf(g), items.filter((i) => groupOf(i) === g).length]),
];
