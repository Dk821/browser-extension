import { el, button, percent } from '../utils/helpers.js';
import { card, linkCard, bar } from '../components/ui.js';
import { allLessons, categories, todaysLesson, nextLesson, readingMinutes } from '../services/lessons.js';
import { loadProgress, streakCount } from '../services/storage.js';

export const title = 'DevBites';

export async function render(root, params, { go }) {
  const p = await loadProgress();
  const [all, cats, today, next] = await Promise.all([allLessons(), categories(), todaysLesson(p), nextLesson(p)]);
  const byId = new Map(all.map((l) => [l.id, l]));
  const name = (id) => cats.find((c) => c.id === id)?.name || id;
  const done = all.filter((l) => p.completed[l.id]).length;

  const hero = linkCard(() => go('lesson', { id: today.id }),
    el('span', 'tag', "Today's lesson"), el('h2', null, today.title),
    el('span', 'muted', `${name(today.category)} · ${readingMinutes(today)} min read${p.completed[today.id] ? ' · Completed' : ''}`));
  hero.classList.add('hero');
  root.append(hero);
  if (next) root.append(button(`Continue learning: ${next.title}`, () => go('lesson', { id: next.id }), 'btn primary'));

  const stat = (value, label) => { const c = card(el('strong', null, String(value)), el('span', 'muted', label)); c.classList.add('stat'); return c; };
  const grid = el('div', 'grid');
  grid.append(stat(streakCount(p), 'day streak'), stat(done, 'lessons completed'));
  root.append(grid,
    card(el('strong', null, `Learning progress: ${percent(done, all.length)}%`), bar(percent(done, all.length)), el('span', 'muted', `${done} of ${all.length} lessons`)),
    linkCard(() => go('quiz', { daily: true }), el('strong', null, 'Daily quiz'), el('span', 'muted', '5 questions from the lessons. Works offline.')));

  const tools = el('div', 'grid');
  for (const [page, label, note] of [['cards', 'Flashcards', 'Review and recall'], ['interview', 'Interview prep', 'Practise answers'], ['roadmap', 'Roadmaps', 'Career paths'], ['news', 'Tech news', 'Optional, online']]) {
    tools.append(linkCard(() => go(page), el('strong', null, label), el('span', 'muted', note)));
  }
  root.append(tools);

  // Recommend the categories with the least progress.
  const ranked = cats.filter((c) => !p.categories.length || p.categories.includes(c.id))
    .map((c) => ({ ...c, done: all.filter((l) => l.category === c.id && p.completed[l.id]).length }))
    .sort((a, b) => a.done - b.done).slice(0, 3);
  const chips = el('div', 'row');
  chips.append(...ranked.map((c) => button(c.name, () => go('learn', { category: c.id }))));
  root.append(el('h3', null, 'Recommended topics'), chips);

  const recent = p.recent.map((id) => byId.get(id)).filter(Boolean);
  if (recent.length) {
    root.append(el('h3', null, 'Recently viewed'));
    for (const l of recent) root.append(linkCard(() => go('lesson', { id: l.id }), el('strong', null, l.title), el('span', 'muted', name(l.category))));
  }
}
