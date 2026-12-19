// DEV Community source, read through dev.to's public API. No account or token needed.
import { safeUrl, hostname } from './utils.js';

const BASE = 'https://dev.to/api/';
const TIMEOUT_MS = 10000;
const LIMIT = 20;

function toStory(a) {
  const url = a && safeUrl(a.url);
  const title = a && typeof a.title === 'string' ? a.title.trim() : '';
  if (!url || !title) return null;
  const image = safeUrl(a.cover_image || a.social_image);
  const t = Date.parse(a.published_at || '');
  const tags = Array.isArray(a.tag_list) ? a.tag_list.map(String) : [];
  return {
    id: url,
    title,
    url,
    host: hostname(url),
    score: Number.isFinite(a.public_reactions_count) ? a.public_reactions_count : 0,
    comments: Number.isFinite(a.comments_count) ? a.comments_count : 0,
    time: Number.isFinite(t) ? Math.floor(t / 1000) : 0,
    summary: typeof a.description === 'string' ? a.description.replace(/\s+/g, ' ').trim().slice(0, 300) : '',
    image: image && image.startsWith('https:') ? image : null,
    discussUrl: url,
    devtoId: a.id, // for loading comments
    label: tags[0] || 'DEV',
    tags: tags.join(' '),
  };
}

/** One page. `query` like 'articles?top=7' or 'articles/latest'; the cursor is the page number. */
export async function loadPage(query, { cursor = '' } = {}) {
  const page = Number(cursor) || 1;
  const url = `${BASE}${query}${query.includes('?') ? '&' : '?'}per_page=${LIMIT}&page=${page}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', headers: { Accept: 'application/json' } });
    if (res.status === 429) throw Object.assign(new Error('DEV rate limit reached. Try again shortly'), { code: 'rate' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const list = Array.isArray(json) ? json : [];
    return { stories: list.map(toStory).filter(Boolean), cursor: String(page + 1), exhausted: list.length < LIMIT };
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
