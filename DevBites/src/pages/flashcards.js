import { el, button, clear, shuffle } from '../utils/helpers.js';
import { card, select, field } from '../components/ui.js';
import { allLessons, categories } from '../services/lessons.js';
import { loadProgress, setCard } from '../services/storage.js';

export const title = 'Flashcards';

export async function render(root) {
  const [all, cats] = await Promise.all([allLessons(), categories()]);
  const area = el('div', 'page flush');
  let deck = [];
  let index = 0;
  const filter = select([['all', 'All cards'], ['difficult', 'Saved (difficult)'], ['learned', 'Learned'], ...cats.map((c) => [c.id, c.name])], 'all', () => build());

  async function build() {
    const p = await loadProgress();
    const f = filter.value;
    deck = shuffle(f === 'difficult' || f === 'learned'
      ? all.filter((l) => p.cards[l.id] === f)
      : all.filter((l) => (f === 'all' || l.category === f) && p.cards[l.id] !== 'learned'));
    index = 0;
    draw();
  }

  function draw() {
    clear(area);
    if (index >= deck.length) {
      area.append(card(el('strong', null, deck.length ? 'Deck finished' : 'No cards here'), el('p', 'muted', 'Choose another set, or restart.')), button('Restart', build, 'btn primary'));
      return;
    }
    const l = deck[index];
    const front = card(el('span', 'muted', 'Question'), el('h2', null, `What is ${l.title}, and when would you use it?`), el('span', 'muted', 'Click to flip'));
    const back = card(el('p', null, l.explanation), el('p', 'muted', l.useCase));
    front.classList.add('face');
    back.classList.add('face', 'back');
    back.setAttribute('aria-hidden', 'true');
    const inner = el('div', 'flip-inner');
    inner.append(front, back);
    const flip = button('', () => {
      const flipped = flip.classList.toggle('flipped');
      front.setAttribute('aria-hidden', String(flipped));
      back.setAttribute('aria-hidden', String(!flipped));
    }, 'flip');
    flip.append(inner);
    const mark = async (status) => { if (status) await setCard(l.id, status); index++; draw(); };
    const actions = el('div', 'row');
    actions.append(button('Learned', () => mark('learned'), 'btn primary grow'), button('Difficult', () => mark('difficult'), 'btn grow'), button('Skip', () => mark(null)));
    area.append(el('span', 'muted', `Card ${index + 1} of ${deck.length}`), flip, actions);
  }

  root.append(field('Cards', filter), area);
  await build();
}
