// RSS 2.0 and Atom source (newsletter and news-site feeds). Parsed with DOMParser; only text is taken from the feed.
import { safeUrl, hostname } from './utils.js';

const TIMEOUT_MS = 15000;

const text = (node, tag) => node.querySelector(tag)?.textContent.trim() || '';

// Some feeds put HTML or entities inside CDATA; reduce it to plain text (nothing is rendered).
const plain = (s) => new DOMParser().parseFromString(s, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();

// Atom links may be relative to the feed's address.
const resolve = (href, base) => {
  try { return href ? safeUrl(new URL(href, base).href) : null; } catch { return null; }
};

// Other places feeds put a picture: media:content, an enclosure link, or the first <img> of the post body.
function findImage(item, base) {
  const media = [...item.getElementsByTagName('media:content')].find((m) => {
    const type = m.getAttribute('type');
    const medium = m.getAttribute('medium');
    return medium === 'image' || type?.startsWith('image/') || (!type && !medium);
  });
  let src = media?.getAttribute('url')
    || item.querySelector('link[rel="enclosure"][type^="image/"]')?.getAttribute('href');
  if (!src) {
    const html = [item.getElementsByTagName('content:encoded')[0], item.querySelector('content'), item.querySelector('description'), item.querySelector('summary')]
      .map((n) => n?.textContent || '').join(' ');
    const img = [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img[src]')] // inert
      .find((i) => !['0', '1'].includes(i.getAttribute('width')) && !['0', '1'].includes(i.getAttribute('height'))); // tracking pixels
    src = img?.getAttribute('src') || item.querySelector('content img')?.getAttribute('src'); // XHTML content
  }
  return resolve(src, base);
}

function toStory(item, label, base, allImages) {
  // RSS puts the link in the element text, Atom in its href.
  const url = resolve(text(item, 'link')
    || (item.querySelector('link[rel="alternate"]') || item.querySelector('link'))?.getAttribute('href'), base);
  const title = plain(text(item, 'title'));
  if (!url || !title) return null;
  const t = Date.parse(text(item, 'pubDate') || text(item, 'published') || text(item, 'updated') || text(item, 'date')); // date: RSS 1.0
  let image = safeUrl(item.querySelector('enclosure[type^="image/"]')?.getAttribute('url')
    || item.getElementsByTagName('media:thumbnail')[0]?.getAttribute('url'));
  if (allImages) image = (image || findImage(item, url))?.replace(/^http:/, 'https:'); // only https images may load
  return {
    id: url,
    title,
    url,
    host: hostname(url),
    score: null, // RSS has no points or comments
    comments: null,
    time: Number.isFinite(t) ? Math.floor(t / 1000) : 0,
    summary: plain(text(item, 'description') || text(item, 'summary')).slice(0, 300),
    tags: [...item.querySelectorAll('category')].map((c) => c.textContent || c.getAttribute('term') || '').join(' '),
    image: image && image.startsWith('https:') ? image : null,
    discussUrl: url,
    label,
  };
}

// Google News sitemap entry: headline, date and image, no description.
function fromSitemap(node, label) {
  const tag = (name) => node.getElementsByTagName(name)[0]?.textContent.trim() || '';
  const url = safeUrl(tag('loc'));
  const title = plain(tag('news:title'));
  if (!url || !title) return null;
  const t = Date.parse(tag('news:publication_date'));
  const image = safeUrl(tag('image:loc'));
  return {
    id: url,
    title,
    url,
    host: hostname(url),
    score: null,
    comments: null,
    time: Number.isFinite(t) ? Math.floor(t / 1000) : 0,
    summary: '',
    image: image && image.startsWith('https:') ? image : null,
    discussUrl: url,
    label,
  };
}

/** Accepts an RSS feed or a news sitemap. `allImages` looks harder for a picture. */
export async function loadFeed(feedUrl, label, max = Infinity, { allImages = false } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(feedUrl, { signal: ctrl.signal, credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const doc = new DOMParser().parseFromString(await res.text(), 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Invalid feed');
    if (doc.documentElement.localName === 'urlset') {
      return [...doc.getElementsByTagName('url')].map((n) => fromSitemap(n, label)).filter(Boolean)
        .sort((a, b) => b.time - a.time).slice(0, 40);
    }
    return [...doc.querySelectorAll('item, entry')].map((i) => toStory(i, label, res.url || feedUrl, allImages)).filter(Boolean).slice(0, max);
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
