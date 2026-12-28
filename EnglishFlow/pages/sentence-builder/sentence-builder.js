import { data } from '../../scripts/data.js';
import { saveSentence, percent } from '../../scripts/progress.js';
import { shuffle, sameSentence } from '../../scripts/quiz-engine.js';
import { LEVELS } from '../../scripts/storage.js';
import { filterBar } from '../../scripts/visuals.js';
import { el, button, card, badge, header, progressBar, cap } from '../../scripts/ui.js';

let level = null;

export async function render(view, { state }) {
  const all = await data('sentences');
  const solved = new Set(state.solved);
  level ||= state.prefs.level;
  let index = 0;
  const stage = el('div', { class: 'stack' });

  const pool = () => all.filter((s) => s.level === level);
  const firstUnsolved = () => Math.max(0, pool().findIndex((s) => !solved.has(s.id)));

  function draw() {
    const items = pool();
    const item = items[index];
    const words = item.text.replace(/[.?!]$/, '').split(' ');
    let order = shuffle(words.map((word, id) => ({ word, id })));
    // Never present the words already in the right order.
    if (order.every((w, i) => w.id === i)) order = [...order.slice(1), order[0]];
    const picked = [];
    const answer = el('div', { class: 'row tray', 'aria-label': 'Your sentence', 'aria-live': 'polite' });
    const bank = el('div', { class: 'row tray', 'aria-label': 'Available words' });
    const result = el('p', { role: 'status' });

    const tile = (w, onclick) => el('button', { type: 'button', class: 'chip', onclick }, w.word);
    function tiles() {
      answer.replaceChildren(...picked.map((w) => tile(w, () => { picked.splice(picked.indexOf(w), 1); result.textContent = ''; tiles(); })));
      bank.replaceChildren(...order.filter((w) => !picked.includes(w)).map((w) => tile(w, () => { picked.push(w); result.textContent = ''; tiles(); })));
      check.disabled = picked.length !== words.length;
    }
    const check = button('Check', {
      kind: 'primary',
      iconName: 'check',
      onclick: async () => {
        const right = sameSentence(picked.map((w) => w.word), item.text);
        result.className = right ? 'good' : 'bad';
        result.textContent = right ? `Correct! ${item.text} ${item.tip}` : 'Not yet. Tap a word in your sentence to remove it, then try again.';
        if (right) {
          solved.add(item.id);
          await saveSentence(item.id);
          count();
        }
      },
    });
    const meter = el('div', { class: 'stack' });
    function count() {
      const n = items.filter((s) => solved.has(s.id)).length;
      meter.replaceChildren(el('p', { class: 'muted' }, `${n} of ${items.length} solved`), progressBar(percent(n, items.length), 'Sentences solved'));
    }
    count();
    stage.replaceChildren(meter, card(
      el('div', { class: 'row' }, badge(`Sentence ${index + 1} of ${items.length}`), solved.has(item.id) && badge('Solved before', 'good')),
      el('p', { class: 'muted' }, 'Tap the words in the correct order.'),
      answer, bank, result,
      el('div', { class: 'row' },
        check,
        button('Clear', { iconName: 'rotate-ccw', onclick: () => { picked.length = 0; result.textContent = ''; tiles(); } }),
        button('Show answer', { iconName: 'eye', onclick: () => { result.className = 'muted'; result.textContent = `Answer: ${item.text} ${item.tip}`; } }),
        button('Next sentence', { iconName: 'arrow-right', onclick: () => { index = (index + 1) % items.length; draw(); } }))));
    tiles();
  }

  view.classList.add('narrow');
  view.append(
    header('Sentence Builder', 'Arrange shuffled words into correct English sentences.'),
    filterBar({ selects: [{ label: 'Level', options: LEVELS.map((l) => [l, cap(l), all.filter((s) => s.level === l).length]), selected: level, onSelect: (value) => { level = value; index = firstUnsolved(); draw(); } }] }),
    stage);
  index = firstUnsolved();
  draw();
}
