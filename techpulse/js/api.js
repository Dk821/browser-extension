// Hacker News Firebase API layer.
import { safeUrl, hostname } from './utils.js';

const BASE = 'https://hacker-news.firebaseio.com/v0/';
const TIMEOUT_MS = 8000;
const CONCURRENCY = 8;

export const FEEDS = {
  top: 'topstories',
  new: 'newstories',
  best: 'beststories',
  ask: 'askstories',
  show: 'showstories',
};

const idCache = new Map(); // feed -> Promise<number[]>
const itemCache = new Map(); // id -> Promise<story|null>

async function fetchJson(path) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(BASE + path, { signal: ctrl.signal, credentials: 'omit', cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Run fn over items with at most `limit` in flight. Never rejects; yields {ok, value|error}. */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { ok: true, value: await fn(items[i], i) };
      } catch (error) {
        results[i] = { ok: false, error };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** HN `text` is HTML (Ask/Show HN posts); reduce to inert plain text. */
function plainText(html) {
  if (typeof html !== 'string' || !html) return '';
  const doc = new DOMParser().parseFromString(html.replace(/<p>/gi, ' '), 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300);
}

function normalize(raw) {
  if (!raw || raw.deleted || raw.dead) return null;
  if (raw.type !== 'story' || typeof raw.title !== 'string' || !raw.title.trim()) return null;
  const url = safeUrl(raw.url);
  return {
    id: raw.id,
    title: raw.title.trim(),
    url, // null => no external article
    host: url ? hostname(url) : '',
    score: Number.isFinite(raw.score) ? raw.score : 0,
    comments: Number.isFinite(raw.descendants) ? raw.descendants : 0,
    time: Number.isFinite(raw.time) ? raw.time : 0,
    summary: plainText(raw.text),
    by: typeof raw.by === 'string' ? raw.by : '',
  };
}

function fetchFeedIds(feed) {
  if (!idCache.has(feed)) {
    const p = fetchJson(`${FEEDS[feed]}.json`).then((ids) => {
      if (!Array.isArray(ids)) throw new Error('Unexpected API response');
      return ids;
    });
    p.catch(() => idCache.delete(feed));
    idCache.set(feed, p);
  }
  return idCache.get(feed);
}

function fetchStory(id) {
  if (!itemCache.has(id)) {
    const p = fetchJson(`item/${id}.json`).then(normalize);
    p.catch(() => itemCache.delete(id));
    itemCache.set(id, p);
  }
  return itemCache.get(id);
}

/** Drop cached data so the next load hits the network (used by Refresh). */
export function clearCache() {
  idCache.clear();
  itemCache.clear();
}

/**
 * Load valid stories from ids [offset, offset+scan) of a feed.
 * `exhausted` is true when the feed has no ids beyond this window.
 * Throws if the feed ids can't be fetched or every item request failed.
 */
export async function loadStories(feed, { scan = 20, offset = 0 } = {}) {
  const feedIds = await fetchFeedIds(feed);
  const ids = feedIds.slice(offset, offset + scan);
  const results = await mapLimit(ids, CONCURRENCY, fetchStory);
  const stories = results.filter((r) => r.ok && r.value).map((r) => r.value);
  const failed = results.filter((r) => !r.ok).length;
  if (!stories.length && failed) throw new Error('Could not load stories');
  return { stories, partial: failed > 0, exhausted: feedIds.length <= offset + scan };
}
