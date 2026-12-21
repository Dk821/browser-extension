import { el, button, clear } from '../utils/helpers.js';
import { card, loading, errorBox, select, field } from '../components/ui.js';
import { FEEDS, hasAccess, requestAccess, loadNews } from '../services/news.js';

export const title = 'Tech news';

let chosen = 'ai';

export async function render(root) {
  const area = el('div', 'page flush');
  let request = 0;
  const pick = select(Object.entries(FEEDS).map(([k, f]) => [k, f.label]), chosen, (v) => { chosen = v; draw(); });

  async function draw() {
    const id = ++request;
    const feed = pick.value;
    const allowed = await hasAccess(feed);
    if (id !== request) return;
    if (!allowed) {
      const site = new URL(FEEDS[feed].url).hostname;
      clear(area).append(card(el('p', null, `Allow DevBites to read the feed from ${site}.`), button('Allow and load', async () => { if (await requestAccess(feed)) draw(); }, 'btn primary')));
      return;
    }
    clear(area).append(loading('Loading news…'));
    try {
      const items = await loadNews(feed);
      if (id !== request) return;
      clear(area).append(...items.map((n) => {
        const a = el('a', null, n.title);
        a.href = n.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        return card(a, el('span', 'muted', [new URL(n.url).hostname, n.time && new Date(n.time).toLocaleDateString()].filter(Boolean).join(' · ')));
      }));
    } catch (err) {
      if (id === request) clear(area).append(errorBox(navigator.onLine ? err.message : 'You are offline.', draw));
    }
  }

  root.append(field('Topic', pick), area);
  await draw();
}
