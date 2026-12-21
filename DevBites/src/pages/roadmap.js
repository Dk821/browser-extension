import { el, clear, percent } from '../utils/helpers.js';
import { card, linkCard, bar, select, field } from '../components/ui.js';
import { roadmaps, allLessons } from '../services/lessons.js';
import { loadProgress } from '../services/storage.js';

export const title = 'Roadmaps';

let chosen;

export async function render(root, params, { go }) {
  const [maps, all, p] = await Promise.all([roadmaps(), allLessons(), loadProgress()]);
  const byId = new Map(all.map((l) => [l.id, l]));
  const area = el('div', 'page flush');
  const pick = select(maps.map((m) => [m.id, m.name]), chosen || maps[0].id, () => draw());

  function draw() {
    chosen = pick.value;
    const steps = maps.find((m) => m.id === chosen).lessons.filter((id) => byId.has(id));
    const done = steps.filter((id) => p.completed[id]).length;
    const current = steps.find((id) => !p.completed[id]);
    clear(area).append(card(el('strong', null, `${percent(done, steps.length)}% complete`), bar(percent(done, steps.length)), el('span', 'muted', `${done} of ${steps.length} topics`)));
    steps.forEach((id, i) => {
      const state = p.completed[id] ? 'done' : id === current ? 'current' : 'upcoming';
      const info = el('div', 'grow');
      info.append(el('strong', null, byId.get(id).title), el('div', 'muted', { done: 'Completed', current: 'Current', upcoming: 'Upcoming' }[state]));
      const row = el('div', `step ${state}`);
      row.append(el('span', 'dot', state === 'done' ? '✓' : String(i + 1)), info);
      area.append(linkCard(() => go('lesson', { id }), row));
    });
  }

  root.append(field('Career path', pick), area);
  draw();
}
