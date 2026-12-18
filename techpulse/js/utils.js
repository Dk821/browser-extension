// Small, dependency-free helpers.

const HN_ITEM_URL = 'https://news.ycombinator.com/item?id=';

export function discussionUrl(id) {
  return HN_ITEM_URL + encodeURIComponent(id);
}

/** Only http(s) URLs are allowed to be opened. */
export function safeUrl(url) {
  if (typeof url !== 'string' || !url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

export function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Unix seconds -> "5m ago", "3h ago", "2d ago" ... */
export function relativeTime(unixSeconds, nowMs = Date.now()) {
  const t = Number(unixSeconds);
  if (!Number.isFinite(t) || t <= 0) return '';
  const s = Math.max(0, Math.floor(nowMs / 1000 - t));
  if (s < 60) return 'just now';
  const units = [
    ['y', 31536000],
    ['mo', 2592000],
    ['d', 86400],
    ['h', 3600],
    ['m', 60],
  ];
  for (const [label, size] of units) {
    if (s >= size) return `${Math.floor(s / size)}${label} ago`;
  }
  return 'just now';
}

export function formatDate(unixSeconds) {
  const t = Number(unixSeconds);
  if (!Number.isFinite(t) || t <= 0) return '';
  return new Date(t * 1000).toLocaleString();
}

/** 1234 -> "1.2k"; missing -> "0" */
export function formatCount(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return '0';
  if (v >= 10000) return `${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.floor(v));
}
