// Optional article previews (og:image + description). Only active when the user grants the
// optional "all sites" permission via the header toggle. Nothing is stored.
import { safeUrl } from './utils.js';

const ORIGINS = ['https://*/*', 'http://*/*'];
const MAX_BYTES = 200 * 1024;
const TIMEOUT_MS = 6000;
const CONCURRENCY = 4;

const cache = new Map(); // article url -> Promise<string|null>
let active = 0;
const queue = [];

export const hasPermissionApi = () => typeof chrome !== 'undefined' && !!chrome.permissions;
export const isEnabled = () => chrome.permissions.contains({ origins: ORIGINS });
export const enable = () => chrome.permissions.request({ origins: ORIGINS }); // needs a user gesture
export const disable = async () => { cache.clear(); return chrome.permissions.remove({ origins: ORIGINS }); };

async function readHead(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer' });
    if (!res.ok || !/html/i.test(res.headers.get('content-type') || '')) return '';
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let text = '';
    let bytes = 0;
    while (bytes < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      text += dec.decode(value, { stream: true });
      if (/<\/head>/i.test(text)) break;
    }
    reader.cancel().catch(() => {});
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function clean(t) {
  return (t || '').replace(/\s+/g, ' ').trim().slice(0, 300);
}

async function extract(url) {
  const out = { image: null, description: '' };
  try {
    const html = await readHead(url);
    if (!html) return out;
    const doc = new DOMParser().parseFromString(html, 'text/html'); // inert: no scripts/resources load
    const meta = (sel) => {
      for (const m of doc.querySelectorAll(sel)) {
        const c = m.getAttribute('content');
        if (c && c.trim()) return c.trim();
      }
      return '';
    };
    out.description = clean(meta('meta[property="og:description"],meta[name="description"],meta[name="twitter:description"]'));
    const img = meta('meta[property="og:image"],meta[property="og:image:secure_url"],meta[name="twitter:image"],meta[name="twitter:image:src"]');
    if (img) {
      try {
        const abs = safeUrl(new URL(img, url).href);
        if (abs && abs.startsWith('https:')) out.image = abs;
      } catch { /* ignore bad URL */ }
    }
  } catch { /* network/timeout: no preview */ }
  return out;
}

function pump() {
  while (active < CONCURRENCY && queue.length) {
    const job = queue.shift();
    active++;
    extract(job.url).then(job.resolve).finally(() => { active--; pump(); });
  }
}

export function getPreview(url) {
  if (!cache.has(url)) cache.set(url, new Promise((resolve) => { queue.push({ url, resolve }); pump(); }));
  return cache.get(url);
}
