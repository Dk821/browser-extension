import { el, button } from '../utils/helpers.js';

export const card = (...children) => {
  const c = el('div', 'card');
  c.append(...children.filter(Boolean));
  return c;
};

/** A whole card that acts as a button. */
export function linkCard(onClick, ...children) {
  const b = button('', onClick, 'card');
  b.append(...children.filter(Boolean));
  return b;
}

export function bar(percent) {
  const outer = el('div', 'bar');
  outer.setAttribute('role', 'progressbar');
  outer.setAttribute('aria-valuenow', Math.round(percent));
  const inner = el('i');
  inner.style.width = `${percent}%`;
  outer.append(inner);
  return outer;
}

export function loading(text) {
  const d = el('div', 'loading');
  d.setAttribute('role', 'status');
  d.append(el('span', 'spinner'), text);
  return d;
}

export function errorBox(message, retry) {
  const c = card(el('strong', null, 'Something went wrong'), el('p', null, message), retry && button('Retry', retry));
  c.classList.add('error');
  c.setAttribute('role', 'alert');
  return c;
}

export function select(options, value, onChange) {
  const s = el('select');
  for (const [v, label] of options) {
    const o = el('option', null, label);
    o.value = v;
    s.append(o);
  }
  if (value != null) s.value = value;
  if (onChange) s.addEventListener('change', () => onChange(s.value));
  return s;
}

export function field(label, control) {
  const l = el('label', 'field', label);
  l.append(control);
  return l;
}
