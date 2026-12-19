// Optional article previews (og:image + description). Only active when the user grants the
// optional "all sites" permission via the header toggle. Nothing is stored.
import { safeUrl } from './utils.js';

const ORIGINS = ['https://*/*', 'http://*/*'];
const MAX_BYTES = 512 * 1024; // some sites have very large <head>s
const TIMEOUT_MS = 6000;
const CONCURRENCY = 4;

const EXCERPT_BYTES = 1500 * 1024; // the article text comes after the <head>
const EXCERPT_CHARS = 8000;

const cache = new Map(); // article url -> Promise<string|null>
let active = 0;
const queue = [];

export const hasPermissionApi = () => typeof chrome !== 'undefined' && !!chrome.permissions;
export const isEnabled = () => chrome.permissions.contains({ origins: ORIGINS });
export const enable = async () => { // needs a user gesture
  const ok = await chrome.permissions.request({ origins: ORIGINS });
  if (ok) { cache.clear(); excerpts.clear(); } // drop previews that failed without access
  return ok;
};
export const disable = async () => { cache.clear(); excerpts.clear(); return chrome.permissions.remove({ origins: ORIGINS }); };

async function readPage(url, maxBytes = MAX_BYTES, stopAt = /<\/head>/i) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer' });
    if (!res.ok || !/html/i.test(res.headers.get('content-type') || '')) return '';
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let text = '';
    let bytes = 0;
    while (bytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      text += dec.decode(value, { stream: true });
      if (stopAt && stopAt.test(text)) break;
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
    const html = await readPage(url);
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

const excerpts = new Map(); // article url -> Promise<string[]>

/** Article text: taken from the block of the page holding the most paragraph text. */
async function readExcerpt(url) {
  try {
    const html = await readPage(url, EXCERPT_BYTES, null);
    const doc = new DOMParser().parseFromString(html, 'text/html'); // inert: no scripts/resources load
    const blocks = new Map(); // parent element -> its paragraphs
    for (const p of doc.querySelectorAll('p')) {
      if (p.closest('nav, header, footer, aside, figure, form')) continue;
      const text = p.textContent.replace(/\s+/g, ' ').trim();
      if (text.length < 60 || /line-clamp/.test(p.className)) continue; // captions, teasers
      if (!blocks.has(p.parentElement)) blocks.set(p.parentElement, []);
      blocks.get(p.parentElement).push(text);
    }
    const size = (list) => list.reduce((n, t) => n + t.length, 0);
    const best = [...blocks.keys()].sort((a, b) => size(blocks.get(b)) - size(blocks.get(a)))[0];
    if (!best) return [];
    // Within that block keep short lines, lists and headings too.
    const out = [];
    for (const node of best.querySelectorAll('p, li, h2, h3, h4')) {
      if (size(out) >= EXCERPT_CHARS) break;
      if (node.closest('nav, header, footer, aside, figure, form') && !best.closest('header')) continue;
      if (node.parentElement.closest('li')) continue; // already part of its list item
      const text = node.textContent.replace(/\s+/g, ' ').trim();
      if (text) out.push(node.tagName === 'LI' ? `• ${text}` : text);
    }
    return out;
  } catch {
    return []; // network/timeout/no access
  }
}

export function getExcerpt(url) {
  if (!excerpts.has(url)) excerpts.set(url, readExcerpt(url));
  return excerpts.get(url);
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
