// Optional Bluesky source: public curated feeds read through Bluesky's public AppView.
// No account or token needed; nothing is sent besides the feed request.
const BASE = 'https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed';
const TIMEOUT_MS = 10000;

const httpsUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
};

/** Only posts that share an external link are news; others are skipped. */
function toStory(item) {
  const post = item && item.post;
  const ext = post && post.embed && post.embed.external;
  const url = ext && httpsUrl(ext.uri);
  const title = ext && typeof ext.title === 'string' ? ext.title.trim() : '';
  if (!url || !title) return null;
  const rkey = String(post.uri || '').split('/').pop();
  const handle = post.author && post.author.handle;
  const t = Date.parse((post.record && post.record.createdAt) || post.indexedAt || '');
  return {
    id: url,
    title,
    url,
    host: new URL(url).hostname.replace(/^www\./, ''),
    score: Number.isFinite(post.likeCount) ? post.likeCount : 0,
    comments: Number.isFinite(post.replyCount) ? post.replyCount : 0,
    time: Number.isFinite(t) ? Math.floor(t / 1000) : 0,
    summary: typeof ext.description === 'string' ? ext.description.replace(/\s+/g, ' ').trim().slice(0, 300) : '',
    image: ext.thumb ? httpsUrl(ext.thumb) : null,
    discussUrl: handle && rkey ? `https://bsky.app/profile/${encodeURIComponent(handle)}/post/${encodeURIComponent(rkey)}` : url,
    label: 'Bluesky',
    atUri: String(post.uri || ''), // for loading replies
  };
}

export async function loadPage(feedUri, { cursor = '', limit = 30 } = {}) {
  const q = new URLSearchParams({ feed: feedUri, limit: String(limit) });
  if (cursor) q.set('cursor', cursor);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}?${q}`, { signal: ctrl.signal, credentials: 'omit', headers: { Accept: 'application/json' } });
    if (res.status === 429) throw Object.assign(new Error('Bluesky rate limit reached. Try again shortly'), { code: 'rate' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const seen = new Set();
    const stories = (Array.isArray(json.feed) ? json.feed : []).map(toStory).filter((s) => {
      if (!s || seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
    return { stories, cursor: json.cursor || '', exhausted: !json.cursor };
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Search all of Bluesky (not only the curated feeds). One page: deeper pages need a login. */
export async function search(term) {
  const q = new URLSearchParams({ q: term, limit: '100' });
  const res = await fetch(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?${q}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS), credentials: 'omit', headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const seen = new Set();
  return (Array.isArray(json.posts) ? json.posts : []).map((post) => toStory({ post })).filter((x) => {
    if (!x || seen.has(x.id)) return false;
    seen.add(x.id);
    return true;
  });
}
