import { el, button, clear } from '../utils/helpers.js';
import { card } from '../components/ui.js';
import { icon } from '../components/icons.js';
import { allLessons, categories, readingMinutes } from '../services/lessons.js';
import { loadProgress, setCompleted, toggleBookmark, addRecent } from '../services/storage.js';

export const title = 'Lesson';

export async function render(root, { id }, { go, replace }) {
  const [all, cats] = await Promise.all([allLessons(), categories()]);
  const l = all.find((x) => x.id === id);
  const list = all.filter((x) => x.category === l.category);
  const index = list.indexOf(l);
  await addRecent(id);

  const actions = el('div', 'row');
  const drawActions = async () => {
    const p = await loadProgress();
    const done = Boolean(p.completed[id]);
    const marked = p.bookmarks.includes(id);
    const complete = button(done ? 'Completed' : 'Mark as completed', async () => { await setCompleted(id, !done); drawActions(); }, done ? 'btn on grow' : 'btn primary grow');
    if (done) complete.prepend(icon('check', 14));
    const mark = button(marked ? 'Bookmarked' : 'Bookmark', async () => { await toggleBookmark(id); drawActions(); }, marked ? 'btn on' : 'btn');
    mark.prepend(icon('bookmark', 14));
    clear(actions).append(complete, mark);
  };

  const section = (heading, content) => {
    if (!Array.isArray(content)) return card(el('h3', null, heading), el('p', null, content));
    const ul = el('ul');
    ul.append(...content.map((t) => el('li', null, t)));
    return card(el('h3', null, heading), ul);
  };

  const related = el('div', 'row');
  related.append(...l.related.map((r) => button(r, () => go('tutor', { mode: 'explain', input: r }))));

  const step = (label, target) => {
    const b = button(label, () => replace('lesson', { id: target.id }), 'btn grow');
    b.disabled = !target;
    return b;
  };
  const nav = el('div', 'row');
  nav.append(step('← Previous', list[index - 1]), step('Next →', list[index + 1]));

  root.append(
    el('span', 'tag', cats.find((c) => c.id === l.category).name), el('h2', null, l.title),
    el('span', 'muted', `Lesson ${index + 1} of ${list.length} · ${readingMinutes(l)} min read`),
    section('Simple explanation', l.explanation),
    section('Real-world example', l.example),
    section('Practical use case', l.useCase),
    section('Important points', l.points),
    section('Advantages', l.pros),
    section('Disadvantages', l.cons),
    el('h3', null, 'Related technologies'), related,
    button('Ask the AI tutor about this', () => go('tutor', { mode: 'explain', input: l.title })),
    actions, nav,
  );
  await drawActions();
}
