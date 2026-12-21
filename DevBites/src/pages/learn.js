import { el, button, clear, percent } from '../utils/helpers.js';
import { linkCard, bar } from '../components/ui.js';
import { allLessons, categories, readingMinutes } from '../services/lessons.js';
import { loadProgress } from '../services/storage.js';

export const title = 'Learn';

export async function render(root, params, { go }) {
  const [all, cats, p] = await Promise.all([allLessons(), categories(), loadProgress()]);
  const row = (l) => linkCard(() => go('lesson', { id: l.id }), el('strong', null, l.title),
    el('span', 'muted', `${readingMinutes(l)} min${p.completed[l.id] ? ' · Completed' : ''}${p.bookmarks.includes(l.id) ? ' · Bookmarked' : ''}`));

  if (params.category) {
    const cat = cats.find((c) => c.id === params.category);
    root.append(el('h2', null, cat.name), ...all.filter((l) => l.category === cat.id).map(row));
    return;
  }
  if (params.list) {
    const items = all.filter((l) => (params.list === 'bookmarks' ? p.bookmarks.includes(l.id) : p.completed[l.id]));
    root.append(el('h2', null, params.list === 'bookmarks' ? 'Bookmarked lessons' : 'Completed lessons'), ...items.map(row));
    if (!items.length) root.append(el('p', 'muted', 'Nothing here yet.'));
    return;
  }

  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Search lessons…';
  search.setAttribute('aria-label', 'Search lessons');
  const results = el('div', 'page flush');

  const draw = () => {
    const q = search.value.trim().toLowerCase();
    clear(results);
    if (q) {
      const found = all.filter((l) => `${l.title} ${l.explanation}`.toLowerCase().includes(q)).slice(0, 30);
      results.append(...found.map(row));
      if (!found.length) results.append(el('p', 'muted', 'No lessons match.'));
      return;
    }
    const lists = el('div', 'row');
    lists.append(button(`Bookmarks (${p.bookmarks.length})`, () => go('learn', { list: 'bookmarks' })),
      button(`Completed (${Object.keys(p.completed).length})`, () => go('learn', { list: 'completed' })));
    results.append(lists);
    for (const c of cats) {
      const items = all.filter((l) => l.category === c.id);
      const done = items.filter((l) => p.completed[l.id]).length;
      results.append(linkCard(() => go('learn', { category: c.id }), el('strong', null, c.name), bar(percent(done, items.length)), el('span', 'muted', `${done} of ${items.length} completed`)));
    }
  };
  search.addEventListener('input', draw);
  root.append(search, results);
  draw();
}
