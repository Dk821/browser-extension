// The top Refresh button: downloads the feeds again and gives the bundled lists a new order.
import { data } from './data.js';
import { refresh, readCache, safeUrl } from './rss-service.js';
import { shuffle } from './quiz-engine.js';
import { refreshRemote } from './remote.js';
import { el, button } from './ui.js';

const SEED = 'englishflow.mix';
export const seed = () => Number(localStorage.getItem(SEED)) || 0;

/** A small seeded generator, so an order stays the same until the next refresh. */
function random(start) {
  let value = start % 2147483646 || 1;
  return () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
}

export const mix = (list) => (seed() ? shuffle(list, random(seed())) : [...list]);

export const articleLink = (article, ...children) => el('a', { href: safeUrl(article.link), target: '_blank', rel: 'noopener noreferrer', referrerpolicy: 'no-referrer' }, ...children);

/** Idioms or phrasal verbs saved from the UsingEnglish feed, skipping ones already bundled. */
export async function onlineEntries(sourceId, bundled) {
  const known = new Set(bundled.map((row) => row[0].toLowerCase()));
  return (await readCache()).articles.filter((a) => a.sourceId === sourceId && !known.has(a.title.toLowerCase()));
}

async function refreshAll() {
  localStorage.setItem(SEED, String(1 + Math.floor(Math.random() * 1e9)));
  const sources = await data('rss-sources');
  const [feeds] = await Promise.all([refresh(sources), refreshRemote()]);
  const results = Object.values(feeds.status);
  const ok = results.filter((r) => r.ok).length;
  if (!ok) return 'Could not reach the feeds. Showing saved data in a new order.';
  return ok === sources.length ? 'Updated with the latest data.' : `Updated ${ok} of ${sources.length} feeds.`;
}

let toast;
function announce(text) {
  toast ||= document.body.appendChild(el('div', { class: 'toast', role: 'status' }));
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(announce.timer);
  announce.timer = setTimeout(() => { toast.hidden = true; }, 3500);
}

export function refreshButton(reload) {
  const node = button('', {
    iconName: 'refresh-cw',
    'aria-label': 'Refresh data',
    title: 'Refresh data',
    onclick: async () => {
      node.disabled = true;
      node.classList.add('spinning');
      announce('Getting new data…');
      try {
        const message = await refreshAll();
        await reload();
        announce(message);
      } catch (error) {
        announce(`Refresh failed: ${error.message}`);
      }
      node.disabled = false;
      node.classList.remove('spinning');
    },
  });
  return node;
}
