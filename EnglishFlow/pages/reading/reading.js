import { data } from '../../scripts/data.js';
import { href } from '../../scripts/navigation.js';
import { saveReading } from '../../scripts/progress.js';
import { fromRow, shuffle } from '../../scripts/quiz-engine.js';
import { mix } from '../../scripts/fresh.js';
import { table, filterBar, countOptions } from '../../scripts/visuals.js';
import { LEVELS } from '../../scripts/storage.js';
import { el, button, card, badge, header, question, cap, paged } from '../../scripts/ui.js';

let level = 'all';
let mode = 'cards';

export async function render(view, { state, detail }) {
  const passages = await data('reading');
  const passage = passages.find((p) => p.id === detail);

  if (!passage) {
    const results = el('div');
    const mixed = mix(passages);
    const words = (p) => p.text.join(' ').split(' ').length;
    const draw = () => {
      const found = mixed.filter((p) => level === 'all' || p.level === level);
      results.replaceChildren(mode === 'table'
        ? table({ head: ['Passage', 'Level', 'Score'], rows: found.map((p) => [el('a', { href: href('reading', p.id) }, p.title), cap(p.level), state.reading[p.id] ? `${state.reading[p.id].score}/${state.reading[p.id].total}` : 'Not read']) }, 'Reading passages')
        : paged(found, (p) => {
          const result = state.reading[p.id];
          return el('a', { class: 'card tile', href: href('reading', p.id) },
            el('div', { class: 'row' }, badge(cap(p.level), 'accent'), result && badge(`Done ${result.score}/${result.total}`, 'good')),
            el('h2', {}, p.title),
            el('p', { class: 'muted' }, `${words(p)} words`));
        }, 4));
    };
    view.append(
      header('Reading Practice', `${passages.filter((p) => state.reading[p.id]).length} of ${passages.length} passages completed`),
      filterBar({
        selects: [{ label: 'Level', options: countOptions(passages, 'All levels', LEVELS, (p) => p.level, cap), selected: level, onSelect: (value) => { level = value; draw(); } }],
        mode,
        onMode: (value) => { mode = value; draw(); },
      }),
      results);
    draw();
    return;
  }

  view.classList.add('narrow');
  const total = passage.questions.length;
  let answered = 0;
  let right = 0;
  const result = el('div', { role: 'status' });
  const quiz = el('div', { class: 'stack' });
  const build = () => {
    answered = 0;
    right = 0;
    result.replaceChildren();
    quiz.replaceChildren(...passage.questions.map((row, i) => {
      const q = fromRow(row);
      return card(question({ ...q, options: shuffle(q.options) }, async (_, correct) => {
        answered += 1;
        right += correct ? 1 : 0;
        if (answered < total) return;
        await saveReading(passage.id, passage.title, right, total);
        result.replaceChildren(card(el('h2', {}, `You scored ${right} of ${total}`), button('Try again', { iconName: 'rotate-ccw', onclick: build })));
      }, i + 1));
    }));
  };
  view.append(
    el('a', { href: href('reading') }, 'All passages'),
    header(passage.title),
    badge(cap(passage.level), 'accent'),
    card(passage.text.map((p) => el('p', {}, p))),
    el('h2', {}, 'Comprehension questions'),
    quiz, result);
  build();
}
