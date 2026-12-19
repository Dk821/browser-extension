// Conversations for the article view. Comment bodies are reduced to plain text; nothing is rendered as HTML.
const TIMEOUT_MS = 10000;
const MAX_COMMENTS = 80;
const MAX_DEPTH = 4;

async function getJson(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', headers: { Accept: 'application/json', ...headers } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const seconds = (date) => Math.floor(Date.parse(date || '') / 1000) || 0;

const fromHtml = (html) => {
  const marked = String(html || '').replace(/<(p|br|pre)\b/gi, '\n\n<$1');
  return new DOMParser().parseFromString(marked, 'text/html').body.textContent.trim();
};

/** Depth-first walk into a flat list. `read` returns null for deleted or empty entries. */
function flatten(nodes, read, childrenOf, depth = 0, out = []) {
  for (const node of nodes || []) {
    if (out.length >= MAX_COMMENTS) break;
    const c = node && read(node);
    if (c) out.push({ ...c, depth: Math.min(depth, MAX_DEPTH) });
    flatten(node && childrenOf(node), read, childrenOf, depth + 1, out);
  }
  return out;
}

export async function hackerNews(id) {
  const item = await getJson(`https://hn.algolia.com/api/v1/items/${encodeURIComponent(id)}`);
  return flatten(item.children, (n) => (n.text ? { author: n.author || 'unknown', time: n.created_at_i || 0, text: fromHtml(n.text) } : null), (n) => n.children);
}

export async function dailyDev(id, token) {
  const json = await getJson(
    `https://api.daily.dev/public/v1/posts/${encodeURIComponent(id)}/comments?limit=50`,
    { Authorization: `Bearer ${token}` },
  );
  return flatten(json.data, (n) => (n.content ? {
    author: n.author?.name || n.author?.username || 'unknown',
    time: seconds(n.createdAt),
    text: String(n.content).trim(),
  } : null), (n) => n.children);
}

export async function devTo(id) {
  const json = await getJson(`https://dev.to/api/comments?a_id=${encodeURIComponent(id)}`);
  return flatten(json, (n) => (n.body_html ? {
    author: n.user?.name || n.user?.username || 'unknown',
    time: seconds(n.created_at),
    text: fromHtml(n.body_html),
  } : null), (n) => n.children);
}

export async function bluesky(uri) {
  const q = new URLSearchParams({ uri, depth: String(MAX_DEPTH), parentHeight: '0' });
  const json = await getJson(`https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?${q}`);
  return flatten(json.thread?.replies, (n) => (n.post?.record?.text ? {
    author: n.post.author?.displayName || n.post.author?.handle || 'unknown',
    time: seconds(n.post.record.createdAt),
    text: n.post.record.text,
  } : null), (n) => n.replies);
}
