// Optional daily.dev source. Requires the user's own Personal Access Token
// (https://app.daily.dev/settings/api). The token is kept in chrome.storage.local
// and is sent only to api.daily.dev.
const BASE = 'https://api.daily.dev/public/v1/';
const ORIGIN = 'https://api.daily.dev/*';
const TIMEOUT_MS = 10000;

export const requestAccess = () => chrome.permissions.request({ origins: [ORIGIN] }); // needs a user gesture
export const hasAccess = () => chrome.permissions.contains({ origins: [ORIGIN] });

// Settings (local only)
export async function getSettings() {
  const s = await chrome.storage.local.get({ sources: null, source: 'hn', ddToken: '' });
  // `source` is the single choice saved by earlier versions
  return { sources: Array.isArray(s.sources) ? s.sources : [s.source], token: String(s.ddToken || '') };
}
export const saveSettings = ({ sources, token }) => chrome.storage.local.set({ sources, ddToken: token });

function toStory(p) {
  if (!p || typeof p.title !== 'string' || !p.title.trim()) return null;
  let url = null;
  try {
    const u = new URL(p.url);
    if (u.protocol === 'https:' || u.protocol === 'http:') url = u.href;
  } catch { /* no url */ }
  let image = null;
  try {
    const i = new URL(p.image);
    if (i.protocol === 'https:') image = i.href;
  } catch { /* no image */ }
  let discuss = null;
  try {
    const d = new URL(p.commentsPermalink);
    if (d.protocol === 'https:') discuss = d.href;
  } catch { /* none */ }
  const host = url ? new URL(url).hostname.replace(/^www\./, '') : '';
  const t = Date.parse(p.publishedAt || p.createdAt || '');
  return {
    id: String(p.id),
    title: p.title.trim(),
    url,
    host,
    score: Number.isFinite(p.numUpvotes) ? p.numUpvotes : 0,
    comments: Number.isFinite(p.numComments) ? p.numComments : 0,
    time: Number.isFinite(t) ? Math.floor(t / 1000) : 0,
    summary: typeof p.summary === 'string' ? p.summary.replace(/\s+/g, ' ').trim().slice(0, 2000) : '',
    image,
    discussUrl: discuss || url,
    ddId: String(p.id), // for loading comments
    label: Array.isArray(p.tags) && p.tags[0] ? String(p.tags[0]) : 'Tech',
  };
}

/** Full text of a post written on daily.dev itself (link posts have none). Returns plain paragraphs. */
export async function loadContent(id, token) {
  try {
    const res = await fetch(`${BASE}posts/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      credentials: 'omit',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const text = String((await res.json()).data?.content || '');
    return text
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // images
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links -> their text
      .replace(/^#{1,6}\s+|\*\*|__|`/gm, '')
      .split(/\n\s*\n/)
      .map((t) => t.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** Fetch one cursor page. `path` like 'feeds/popular' or 'feeds/tag/ai'. */
export async function loadPage(path, { cursor = '', limit = 20, token, q: term = '' }) {
  if (!token) throw Object.assign(new Error('Add your daily.dev token in settings'), { code: 'auth' });
  const q = new URLSearchParams({ limit: String(limit) });
  if (term) q.set('q', term);
  if (cursor) q.set('cursor', cursor);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}${path}?${q}`, {
      signal: ctrl.signal,
      credentials: 'omit',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error('daily.dev rejected your token'), { code: 'auth' });
    if (res.status === 429) throw Object.assign(new Error('daily.dev rate limit reached. Try again shortly'), { code: 'rate' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const stories = (Array.isArray(json.data) ? json.data : []).map(toStory).filter(Boolean);
    const pg = json.pagination || {};
    return { stories, cursor: pg.cursor || '', exhausted: !pg.hasNextPage || !pg.cursor };
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
