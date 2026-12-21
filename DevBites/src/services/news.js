// Optional news from public feeds. These sites receive only the feed request.
const TIMEOUT_MS = 10000;

export const FEEDS = {
  ai: { label: 'AI', url: 'https://huggingface.co/blog/feed.xml' },
  cloud: { label: 'Cloud and AWS', url: 'https://aws.amazon.com/blogs/aws/feed/' },
  dev: { label: 'Developer', url: 'https://dev.to/feed' },
  programming: { label: 'Programming', url: 'https://lobste.rs/rss' },
  security: { label: 'Cybersecurity', url: 'https://www.bleepingcomputer.com/feed/' },
};

const origins = (id) => ({ origins: [`${new URL(FEEDS[id].url).origin}/*`] });

/** Must be called from a click: asks for access to that one site. */
export async function requestAccess(id) {
  return globalThis.chrome?.permissions ? chrome.permissions.request(origins(id)) : true;
}

export async function hasAccess(id) {
  return globalThis.chrome?.permissions ? chrome.permissions.contains(origins(id)) : true;
}

const cache = new Map();

export async function loadNews(id) {
  if (cache.has(id)) return cache.get(id);
  const res = await fetch(FEEDS[id].url, { signal: AbortSignal.timeout(TIMEOUT_MS), credentials: 'omit' });
  if (!res.ok) throw new Error(`The feed returned error ${res.status}.`);
  const doc = new DOMParser().parseFromString(await res.text(), 'application/xml');
  const items = [...doc.querySelectorAll('item, entry')].slice(0, 20).map((item) => {
    const text = (tag) => item.querySelector(tag)?.textContent.trim() || '';
    const url = text('link') || item.querySelector('link')?.getAttribute('href') || '';
    const time = Date.parse(text('pubDate') || text('published') || text('updated'));
    return { title: text('title'), url, time: Number.isFinite(time) ? time : 0 };
  }).filter((n) => n.title && n.url.startsWith('https://'));
  if (!items.length) throw new Error('No stories found in this feed.');
  cache.set(id, items);
  return items;
}
