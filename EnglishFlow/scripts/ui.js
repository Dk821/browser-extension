// Small DOM helpers and shared components. Text is only ever set as text nodes.
import { ICONS } from './icons.js';

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export function icon(name, size = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const attrs = { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'icon' };
  for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
  for (const [tag, shape] of ICONS[name] || []) {
    const child = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(shape)) child.setAttribute(k, v);
    svg.append(child);
  }
  return svg;
}

export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function button(label, { onclick, kind = '', iconName, ...props } = {}) {
  return el('button', { type: 'button', class: `btn ${kind}`, onclick, ...props }, iconName && icon(iconName, 16), label);
}

export const card = (...children) => el('section', { class: 'card' }, ...children);
export const badge = (text, tone = '') => el('span', { class: `badge ${tone}` }, text);
export const header = (title, subtitle) => el('header', { class: 'page-head' }, el('h1', {}, title), subtitle && el('p', { class: 'muted' }, subtitle));
export const empty = (text) => el('p', { class: 'empty' }, text);

export function progressBar(value, label) {
  return el('div', { class: 'progress', role: 'progressbar', 'aria-label': label, 'aria-valuenow': value, 'aria-valuemin': 0, 'aria-valuemax': 100 },
    el('span', { style: `width:${Math.min(100, value)}%` }));
}

/** A row of toggle buttons; options are [value, label]. */
export function chips(label, options, selected, onSelect) {
  const group = el('div', { class: 'chips', role: 'group', 'aria-label': label });
  for (const [value, text] of options) {
    group.append(el('button', {
      type: 'button',
      class: 'chip',
      'aria-pressed': String(value === selected),
      onclick: (event) => {
        group.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
        event.currentTarget.setAttribute('aria-pressed', 'true');
        onSelect(value);
      },
    }, text));
  }
  return group;
}

/**
 * One multiple-choice question: pick, submit, then see the result and explanation.
 * onAnswer receives the chosen text and whether it was right.
 */
export function question(q, onAnswer, number) {
  const name = `q${Math.random().toString(36).slice(2)}`;
  let chosen = null;
  const feedback = el('div', { class: 'feedback', 'aria-live': 'polite' });
  const submit = button('Submit answer', {
    kind: 'primary',
    disabled: true,
    onclick: () => {
      const right = chosen === q.correct;
      reveal(chosen);
      onAnswer?.(chosen, right);
    },
  });
  const options = q.options.map((text) => {
    const input = el('input', { type: 'radio', name, value: text, onchange: () => { chosen = text; submit.disabled = false; } });
    return el('label', { class: 'option' }, input, el('span', {}, text));
  });
  const box = el('fieldset', { class: 'question' },
    el('legend', {}, number ? `${number}. ${q.question}` : q.question), options, submit, feedback);

  function reveal(answer) {
    const right = answer === q.correct;
    for (const option of options) {
      const input = option.querySelector('input');
      input.disabled = true;
      input.checked = input.value === answer;
      if (input.value === q.correct) option.append(icon('check'), el('span', { class: 'sr-only' }, ' (correct answer)')), option.classList.add('correct');
      else if (input.value === answer) option.append(icon('x'), el('span', { class: 'sr-only' }, ' (your answer, incorrect)')), option.classList.add('wrong');
    }
    submit.remove();
    feedback.replaceChildren(el('strong', { class: right ? 'good' : 'bad' }, right ? 'Correct!' : 'Not quite.'), el('p', {}, q.explanation));
  }
  box.reveal = reveal;
  return box;
}

/** Shows `size` items at a time with a "Load more" button underneath. */
export function paged(items, draw, size, emptyText = 'Nothing here yet.') {
  const box = el('div', { class: 'stack' });
  if (!items.length) {
    box.append(empty(emptyText));
    return box;
  }
  const grid = el('div', { class: 'grid' });
  let shown = 0;
  const more = button('', {
    kind: 'load-more',
    onclick: () => add(),
  });
  function add() {
    grid.append(...items.slice(shown, shown + size).map((item, i) => draw(item, shown + i)));
    shown = Math.min(shown + size, items.length);
    more.textContent = `Load more (${items.length - shown} left)`;
    if (shown >= items.length) more.remove();
  }
  box.append(grid, more);
  add();
  return box;
}
