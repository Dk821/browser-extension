// User-added RSS / Atom feeds: storage, per-site access and loading.
import * as rss from './rss.js';
import { safeUrl, storyKey } from './utils.js';

// Same keys as the category dropdown of the mixed list
export const CATEGORIES = {
  all: 'All',
  popular: 'Popular',
  discussed: 'Discussed',
  ai: 'AI',
  software: 'Software',
  coding: 'Coding',
  trending: 'Trending',
  programming: 'Programming',
  security: 'Cyber',
  auto: 'Automobile',
  personal: 'Personal Use',
};
// Feeds saved with the earlier category list
const categoryOf = (value) => (value === 'automobile' ? 'auto' : Object.hasOwn(CATEGORIES, value) ? value : 'all');
const MAX_STORIES = 50;

/** Source key of a feed, next to the built-in 'hn', 'tc', … */
export const keyOf = (feed) => `custom:${feed.id}`;
export const isCustomKey = (key) => key.startsWith('custom:');

export async function getFeeds() {
  const { customFeeds } = await chrome.storage.local.get({ customFeeds: [] });
  return (Array.isArray(customFeeds) ? customFeeds : [])
    .filter((f) => f && f.id && f.name && safeUrl(f.url))
    .map((f) => ({ ...f, category: categoryOf(f.category) }));
}

export const saveFeeds = (feeds) => chrome.storage.local.set({ customFeeds: feeds });

/** Returns the normalised address, or null if it isn't a usable http(s) feed address. */
export function parseFeedUrl(value) {
  const text = value.trim();
  if (!text || /\s/.test(text)) return null;
  const href = safeUrl(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
  if (!href) return null;
  const u = new URL(href);
  if (u.username || u.password || (!u.hostname.includes('.') && u.hostname !== 'localhost')) return null;
  u.hash = '';
  return u.href;
}

// Only the feed's own site, with and without "www." because feeds often redirect between the two.
function originsFor(url) {
  const { protocol, hostname } = new URL(url);
  const hosts = [hostname];
  if (hostname.startsWith('www.')) hosts.push(hostname.slice(4));
  else if (hostname.includes('.') && !/^[\d.]+$/.test(hostname)) hosts.push(`www.${hostname}`);
  const schemes = protocol === 'http:' ? ['http:', 'https:'] : ['https:'];
  return schemes.flatMap((s) => hosts.map((h) => `${s}//${h}/*`));
}

/** Needs a user gesture, so call it before any await. Resolves at once if already granted. */
export const requestAccess = (url) => chrome.permissions.request({ origins: originsFor(url) });

const hasAccess = (url) => chrome.permissions.contains({ origins: originsFor(url) });

/** Give up access to a site that no saved feed uses any more. */
export async function releaseAccess(url, feeds) {
  const used = new Set(feeds.flatMap((f) => originsFor(f.url)));
  for (const origin of originsFor(url)) {
    if (used.has(origin)) continue;
    try { await chrome.permissions.remove({ origins: [origin] }); } catch { /* built-in (required) site */ }
  }
}

async function fetchStories(url, name) {
  let stories;
  try {
    stories = await rss.loadFeed(url, name, MAX_STORIES, { allImages: true });
  } catch (err) {
    // fetch() reports network, permission and cross-site redirect problems as a bare TypeError
    if (err instanceof TypeError) throw new Error('Couldn’t reach the feed. Check the address (it may redirect to another site)');
    if (err.message === 'Invalid feed') throw new Error('This address is not an RSS or Atom feed');
    throw err;
  }
  const seen = new Set();
  return stories.filter((s) => !seen.has(storyKey(s)) && seen.add(storyKey(s)));
}

/** Throws unless the address answers with a feed holding at least one article. */
export async function testFeed(url) {
  const stories = await fetchStories(url, '');
  if (!stories.length) throw new Error('No articles found. Use the address of an RSS or Atom feed');
  return stories.length;
}

export async function load(feed) {
  try {
    const stories = await fetchStories(feed.url, feed.name);
    return stories.map((s) => ({ ...s, category: feed.category, own: true })); // own: user-added
  } catch (err) {
    if (await hasAccess(feed.url).catch(() => true)) throw err;
    // `code` makes the popup show this message instead of the generic one
    throw Object.assign(new Error(`Access to ${new URL(feed.url).hostname} is off. Allow it in Settings`), { code: 'permission' });
  }
}

export { hasAccess };
