// Loads, parses and caches article metadata from the feeds in data/rss-sources.json.
import { FEED_KEY } from './storage.js';

const PER_SOURCE = 100;
const PREVIEW_CHARS = 220;

export const CATEGORIES = ['grammar', 'vocabulary', 'conversations', 'reading', 'listening', 'general'];
const KEYWORDS = {
  grammar: /\b(grammar|tenses?|verbs?|nouns?|adjectives?|adverbs?|prepositions?|articles?|pronouns?|clauses?|punctuation)\b/i,
  vocabulary: /\b(vocabulary|words?|idioms?|phrasal|expressions?|collocations?|slang)\b/i,
  conversations: /\b(conversations?|dialogues?|speaking|interviews?|small talk)\b/i,
  reading: /\b(reading|comprehension)\b/i,
  listening: /\b(listening|podcast|audio)\b/i,
};

export function categorize(text, fallback) {
  const found = Object.keys(KEYWORDS).filter((key) => KEYWORDS[key].test(text));
  return [...new Set([fallback, ...found])];
}

/** Feed descriptions often contain HTML. Parsing as an inert document never runs it. */
export function plainText(value) {
  const doc = new DOMParser().parseFromString(String(value ?? ''), 'text/html');
  doc.querySelectorAll('script,style').forEach((node) => node.remove());
  doc.querySelectorAll('p,br,div,li').forEach((node) => node.append(' '));
  return doc.body.textContent.replace(/\s+/g, ' ').trim();
}

const preview = (text) => (text.length > PREVIEW_CHARS ? `${text.slice(0, PREVIEW_CHARS).replace(/\s+\S*$/, '')}…` : text);

export function safeUrl(value) {
  try {
    const url = new URL(String(value).trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

// BBC publishes no pubDate, but episode links end in ep-YYMMDD.
function dateFromLink(link) {
  const match = /\/ep-(\d{2})(\d{2})(\d{2})(?:$|[/?#])/.exec(link);
  return match ? Date.UTC(2000 + Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12) : null;
}

export function parseFeed(xml, source) {
  const doc = new DOMParser().parseFromString(xml.trim(), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('The feed is not valid XML.');
  const root = doc.documentElement.localName;
  if (root !== 'rss' && root !== 'feed' && root !== 'RDF') throw new Error('The address did not return an RSS feed.');

  const nodes = [...doc.querySelectorAll('item, entry')].slice(0, PER_SOURCE);
  return nodes.map((node) => {
    const read = (...names) => {
      for (const name of names) {
        const child = [...node.children].find((c) => c.nodeName === name);
        if (child?.textContent.trim()) return child.textContent.trim();
      }
      return '';
    };
    const atomLink = node.querySelector('link[href]')?.getAttribute('href');
    const link = safeUrl(read('link') || atomLink || read('guid'));
    const title = plainText(read('title')).replace(/^BBC Learning English - 6 Minute English \/\s*/i, '');
    if (!link || !title) return null;
    const description = preview(plainText(read('description', 'summary')));
    const parsed = Date.parse(read('pubDate', 'published', 'updated', 'dc:date'));
    return {
      title,
      link,
      description,
      date: Number.isNaN(parsed) ? dateFromLink(link) : parsed,
      sourceId: source.id,
      source: source.name,
      publisher: source.publisher,
      categories: categorize(`${title} ${description}`, source.category),
    };
  }).filter(Boolean);
}

/** Removes repeats and sorts newest first; undated items go last. */
export function arrange(articles) {
  const seen = new Set();
  return articles
    .filter((a) => {
      const keys = [a.link.replace(/[#?].*$/, ''), `${a.publisher}|${a.title.toLowerCase()}`];
      if (keys.some((k) => seen.has(k))) return false;
      keys.forEach((k) => seen.add(k));
      return true;
    })
    .sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
}

export async function readCache() {
  const empty = { fetchedAt: 0, articles: [], status: {} };
  try {
    const cache = (await chrome.storage.local.get(FEED_KEY))[FEED_KEY];
    if (!cache || !Array.isArray(cache.articles) || typeof cache.status !== 'object') return empty;
    return { ...cache, articles: cache.articles.filter((a) => a && safeUrl(a.link) && typeof a.title === 'string' && Array.isArray(a.categories)) };
  } catch {
    return empty;
  }
}

/** Fetches every source. A source that fails keeps its previously cached articles and reports why. */
export async function refresh(sources) {
  const old = await readCache();
  const results = await Promise.all(sources.map(async (source) => {
    try {
      const reply = await chrome.runtime.sendMessage({ type: 'rss:fetch', id: source.id });
      if (!reply?.ok) throw new Error(reply?.error || 'The extension could not load this feed.');
      const articles = parseFeed(reply.text, source);
      return { source, articles, status: { ok: true, count: articles.length } };
    } catch (error) {
      const articles = old.articles.filter((a) => a.sourceId === source.id);
      return { source, articles, status: { ok: false, count: articles.length, error: error.message } };
    }
  }));
  const cache = {
    // A refresh where everything failed does not count as fresh data.
    fetchedAt: results.some((r) => r.status.ok) ? Date.now() : old.fetchedAt,
    articles: arrange(results.flatMap((r) => r.articles)),
    status: Object.fromEntries(results.map((r) => [r.source.id, r.status])),
  };
  await chrome.storage.local.set({ [FEED_KEY]: cache });
  return cache;
}
