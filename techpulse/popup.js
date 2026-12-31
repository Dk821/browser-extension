import { loadStories, clearCache, searchHN, mapLimit } from './js/api.js';
import { filterByCategory, matchesCategory, labelFor, searchStories } from './js/filters.js';
import * as bsky from './js/bluesky.js';
import * as devto from './js/devto.js';
import * as dd from './js/dailydev.js';
import * as rss from './js/rss.js';
import * as lobsters from './js/lobsters.js';
import * as conversations from './js/comments.js';
import * as thumbs from './js/thumbs.js';
import * as custom from './js/customfeeds.js';
import { initFeedManager, refreshManager } from './js/feedmanager.js';
import { relativeTime, formatCount, formatDate, discussionUrl, storyKey } from './js/utils.js';

const PAGE = 20; // stories fetched per page for plain feeds
const POOL_CHUNK = 100; // top-feed ids scanned per step for the AI / Coding / GitHub filters
const MAX_CHUNKS = 3; // max steps per Load more click
const MIN_NEW = 10; // stop scanning once this many new matches were found
const SOURCES_AT_ONCE = 6; // more would make slow connections time out
const RETRY_DELAY = 1000;

// The Rundown AI RSS feed
const RUNDOWN = { rss: 'https://rss.beehiiv.com/feeds/2R3C6Bt5wj.xml', label: 'Rundown AI' };
const TECHCRUNCH = { rss: 'https://techcrunch.com/feed/', label: 'TechCrunch' };
const AUTOCAR = { rss: 'https://www.autocarindia.com/news-sitemap.xml', label: 'Autocar India' };
const XDA = { rss: 'https://www.xda-developers.com/feed/', label: 'XDA Developers' };
const REGISTER = { rss: 'https://www.theregister.com/headlines.rss', label: 'The Register' };
const ENGADGET = { rss: 'https://www.engadget.com/rss.xml', label: 'Engadget' };
const HUGGINGFACE = { rss: 'https://huggingface.co/blog/feed.xml', label: 'Hugging Face' };
const MOTOR1 = { rss: 'https://www.motor1.com/rss/news/all/', label: 'Motor1' };
const AUTOEVOLUTION = { rss: 'https://www.autoevolution.com/rss/backend.xml', label: 'autoevolution' };
const BLEEPING = { rss: 'https://www.bleepingcomputer.com/feed/', label: 'BleepingComputer' };
const VERGE = { rss: 'https://www.theverge.com/rss/index.xml', label: 'The Verge' };
const LOBSTERS = { load: lobsters.load, label: 'Lobsters' };
const ARS = { rss: 'https://feeds.arstechnica.com/arstechnica/index', label: 'Ars Technica' };
const GH_BLOG = { rss: 'https://github.blog/feed/', label: 'GitHub Blog' };
const CLOUDFLARE = { rss: 'https://blog.cloudflare.com/rss/', label: 'Cloudflare Blog' };
const ELECTREK = { rss: 'https://electrek.co/feed/', label: 'Electrek', max: 40 }; // the feed holds 150

// tab -> how to obtain its stories
const HN_TABS = {
  top: { feed: 'top', label: 'Top' },
  latest: { feed: 'new', label: 'Latest' },
  ai: { feed: 'top', filter: 'ai', label: 'AI' },
  coding: { feed: 'top', filter: 'coding', label: 'Coding' },
  cyber: { feed: 'top', filter: 'security', label: 'Cyber' },
  github: { feed: 'top', filter: 'github', label: 'GitHub' },
  show: { feed: 'show', label: 'Show HN' },
  ask: { feed: 'ask', label: 'Ask HN' },
};
// daily.dev tabs (tag names are daily.dev tags)
const DD_TABS = {
  popular: { path: 'feeds/popular', label: 'Popular' },
  discussed: { path: 'feeds/discussed', label: 'Discussed' },
  ai: { path: 'feeds/tag/ai', label: 'AI' },
  opensource: { path: 'feeds/tag/opensource', label: 'Open Source' },
  devops: { path: 'feeds/tag/devops', label: 'DevOps' },
};
// DEV Community tabs (public API)
const DEV_TABS = {
  top: { devto: 'articles?top=7', label: 'Top' },
  latest: { devto: 'articles/latest', label: 'Latest' },
  ai: { devto: 'articles?tag=ai&top=7', label: 'AI' },
  programming: { devto: 'articles?tag=programming&top=7', label: 'Programming' },
};
// Bluesky tabs: public curated feeds (third-party feed generators)
const BSKY_TABS = {
  tech: { feedUri: 'at://did:plc:ke6e3skfhjdsnky5d3ojauh3/app.bsky.feed.generator/news-tech', label: 'Tech News' },
  flipboard: { feedUri: 'at://did:plc:cndfx4udwgvpjaakvxvh7wm5/app.bsky.feed.generator/flipboard-tech', label: 'Flipboard' },
  opensource: { feedUri: 'at://did:plc:tenurhgjptubkk5zf5qhi3og/app.bsky.feed.generator/h-opensource', label: 'Open Source' },
  security: { feedUri: 'at://did:plc:pcievrygrnjjg5ni7mjfgctb/app.bsky.feed.generator/hacker', label: 'Security' },
  ai: { feedUri: 'at://did:plc:rwvx7nvhwavvyi75m43lup6z/app.bsky.feed.generator/criticalai', label: 'AI & Tech' },
};
const SOURCES = { hn: HN_TABS, dd: DD_TABS, bsky: BSKY_TABS, rss: { rundown: RUNDOWN }, tc: { techcrunch: TECHCRUNCH }, ac: { autocar: AUTOCAR }, dev: DEV_TABS, xda: { xda: XDA }, reg: { register: REGISTER }, eg: { engadget: ENGADGET }, hf: { huggingface: HUGGINGFACE }, m1: { motor1: MOTOR1 }, ae: { autoevolution: AUTOEVOLUTION }, bc: { bleeping: BLEEPING }, vg: { verge: VERGE }, lob: { lobsters: LOBSTERS }, ars: { ars: ARS }, ghb: { ghblog: GH_BLOG }, cf: { cloudflare: CLOUDFLARE }, el: { electrek: ELECTREK } };
const NAMES = { hn: 'Hacker News', dd: 'daily.dev', bsky: 'Bluesky', rss: 'Rundown AI', tc: 'TechCrunch', ac: 'Autocar India', dev: 'DEV Community', xda: 'XDA Developers', reg: 'The Register', eg: 'Engadget', hf: 'Hugging Face', m1: 'Motor1', ae: 'autoevolution', bc: 'BleepingComputer', vg: 'The Verge', lob: 'Lobsters', ars: 'Ars Technica', ghb: 'GitHub Blog', cf: 'Cloudflare Blog', el: 'Electrek' };
// What each source contributes when several are ticked
const MAIN = { hn: HN_TABS.top, dd: DD_TABS.popular, bsky: BSKY_TABS.tech, rss: RUNDOWN, tc: TECHCRUNCH, ac: AUTOCAR, dev: DEV_TABS.top, xda: XDA, reg: REGISTER, eg: ENGADGET, hf: HUGGINGFACE, m1: MOTOR1, ae: AUTOEVOLUTION, bc: BLEEPING, vg: VERGE, lob: LOBSTERS, ars: ARS, ghb: GH_BLOG, cf: CLOUDFLARE, el: ELECTREK };
let TABS = HN_TABS;
// Category dropdown of the mixed list; they filter or re-order what is loaded (no extra requests)
const TOPICS = {
  '': 'All', popular: 'Popular', discussed: 'Discussed', ai: 'AI', software: 'Software',
  coding: 'Coding', trending: 'Trending', programming: 'Programming', security: 'Cyber', auto: 'Automobile',
  personal: 'Personal Use', // only the user's own feeds, never keyword matches
};
// Engagement (comments count double) weighed against age. A story with no usable time counts as 30 days old.
const trendingScore = (s) => {
  const engagement = (s.score || 0) + 2 * (s.comments || 0);
  const ageHours = s.time > 0 ? Math.max(0, Date.now() / 1000 - s.time) / 3600 : 720;
  return engagement / Math.sqrt(ageHours + 2);
};
const RANKS = {
  popular: (s) => s.score || 0,
  discussed: (s) => s.comments || 0,
  trending: trendingScore,
};

/* ---------- custom feeds: registered next to the built-in sources ---------- */

let customKeys = []; // enabled custom feeds

function registerFeeds(feeds) {
  for (const k of [...Object.keys(SOURCES)].filter(custom.isCustomKey)) {
    delete SOURCES[k];
    delete NAMES[k];
    delete MAIN[k];
  }
  customKeys = feeds.filter((f) => f.enabled).map((feed) => {
    const k = custom.keyOf(feed);
    MAIN[k] = { load: () => custom.load(feed), label: feed.name };
    SOURCES[k] = { [k]: MAIN[k] };
    NAMES[k] = feed.name;
    return k;
  });
}

/** One source keeps its own tabs; several are shown as a single mixed list. */
function tabsFor(sources) {
  return sources.length === 1 ? SOURCES[sources[0]] : { all: { mix: sources, label: 'All' } };
}

// Cursor-paged sources (daily.dev, Bluesky) share one loader shape.
const pagedLoader = (cfg) => (cursor) => {
  if (cfg.path) return dd.loadPage(cfg.path, { token: state.token, cursor });
  if (cfg.devto) return devto.loadPage(cfg.devto, { cursor });
  return bsky.loadPage(cfg.feedUri, { cursor });
};

const $list = document.getElementById('list');
const $search = document.getElementById('search');
const $refresh = document.getElementById('refresh');
const $tabs = document.getElementById('tabs');
const $thumbs = document.getElementById('thumbs');
let thumbsOn = false;
const $settings = document.getElementById('settings');
const $panel = document.getElementById('settings-panel');
let observer = null;

const state = {
  picked: ['hn'], // built-in sources ticked in settings: hn | dd | bsky | rss
  sources: ['hn'], // what is loaded: picked + enabled custom feeds
  topic: '', // category picked for the mixed list
  failed: [], // sources that did not load in the mixed list
  token: '',
  errorMsg: '',
  tab: 'top',
  stories: [], // already-fetched stories for the active tab
  status: 'loading', // loading | ready | error
  exhausted: false,
  loadingMore: false,
  moreError: false,
  requestId: 0,
  term: '', // committed server-side search term ('' = normal feed)
  sdata: null, // { stories, cursor|page, exhausted } for the active search
};

// Per-popup-session cache: tab -> { stories, offset, exhausted }. Switching tabs re-uses it.
const tabData = new Map();
let generation = 0; // bumped when caches are dropped, so late responses aren't cached

// Shared scan of the top feed used by the AI / Coding / GitHub keyword tabs.
const pool = { all: [], seen: new Set(), offset: 0, exhausted: false };

function resetCaches() {
  generation++;
  clearCache();
  tabData.clear();
  Object.assign(pool, { all: [], seen: new Set(), offset: 0, exhausted: false });
}

/* ---------- data ---------- */

async function extendPool() {
  const r = await loadStories('top', { scan: POOL_CHUNK, offset: pool.offset });
  pool.offset += POOL_CHUNK;
  pool.exhausted = r.exhausted;
  for (const s of r.stories) {
    if (!pool.seen.has(s.id)) { pool.seen.add(s.id); pool.all.push(s); }
  }
}

function syncFromPool(tab) {
  const d = { stories: filterByCategory(TABS[tab].filter, pool.all), exhausted: pool.exhausted };
  tabData.set(tab, d);
  return d;
}

/** One page from a single feed; `prev` is the previous page of the same feed. */
async function fetchPage(cfg, prev) {
  // The RSS feed comes as a single document, so there is nothing more to load.
  if (cfg.rss) return { stories: await rss.loadFeed(cfg.rss, cfg.label, cfg.max), exhausted: true };
  if (cfg.load) return { stories: await cfg.load(cfg.label), exhausted: true };
  if (cfg.path || cfg.feedUri || cfg.devto) return pagedLoader(cfg)(prev ? prev.cursor : '');
  const offset = prev ? prev.offset : 0;
  const r = await loadStories(cfg.feed, { scan: PAGE, offset });
  return { stories: r.stories, offset: offset + PAGE, exhausted: r.exhausted };
}

const fetchMain = (k, prev) => fetchPage(MAIN[k], prev);

// Dropped connections, timeouts and server errors are worth a second try; refusals (4xx, token, permission) are not.
const isTemporary = (err) => !err.code && (err instanceof TypeError || err.name === 'TimeoutError' || /timed out|HTTP 5|reach the feed/.test(err.message));

async function withRetry(job) {
  try {
    return await job();
  } catch (err) {
    if (!isTemporary(err)) throw err;
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
    return job();
  }
}

/** Next page of every ticked source, newest first. A failing source doesn't hide the others. */
async function fetchMix(keys, fetchOne, prev) {
  const parts = { ...(prev && prev.parts) };
  const due = keys.filter((k) => !parts[k]?.exhausted);
  const results = await mapLimit(due, SOURCES_AT_ONCE, (k) => withRetry(() => fetchOne(k, parts[k])));
  if (due.length && results.every((r) => !r.ok)) throw results[0].error;

  const stories = prev ? [...prev.stories] : [];
  const seen = new Map(stories.map((s) => [storyKey(s), s]));
  const failed = [];
  results.forEach((r, i) => {
    const k = due[i];
    if (!r.ok) { failed.push(NAMES[k]); return; }
    parts[k] = r.value;
    for (const s of r.value.stories) {
      const first = seen.get(storyKey(s));
      if (first) { if (custom.isCustomKey(k)) { first.custom = true; first.category = s.category; } continue; }
      const story = { ...s, source: k, label: NAMES[k], tag: s.tags || s.label, custom: custom.isCustomKey(k) };
      seen.set(storyKey(s), story);
      stories.push(story);
    }
  });
  stories.sort((a, b) => (b.time || 0) - (a.time || 0));
  return { stories, parts, failed, exhausted: keys.every((k) => parts[k]?.exhausted) };
}

async function fetchFirst(tab) {
  const cfg = TABS[tab];
  const started = generation;
  if (cfg.filter) {
    if (!pool.all.length) await extendPool();
    return syncFromPool(tab);
  }
  const d = cfg.mix ? await fetchMix(cfg.mix, fetchMain) : await fetchPage(cfg);
  if (started === generation) tabData.set(tab, d);
  return d;
}

async function fetchMore(tab) {
  const cfg = TABS[tab];
  if (cfg.filter) {
    const before = syncFromPool(tab).stories.length;
    // Keep scanning deeper into the feed until enough new matches turn up (bounded).
    for (let i = 0; i < MAX_CHUNKS && !pool.exhausted; i++) {
      await extendPool();
      if (filterByCategory(cfg.filter, pool.all).length - before >= MIN_NEW) break;
    }
    return syncFromPool(tab);
  }
  const prev = tabData.get(tab);
  let d;
  if (cfg.mix) {
    d = await fetchMix(cfg.mix, fetchMain, prev);
  } else {
    const r = await fetchPage(cfg, prev);
    const ids = new Set(prev.stories.map((s) => s.id));
    d = { ...r, stories: prev.stories.concat(r.stories.filter((s) => !ids.has(s.id))) };
  }
  tabData.set(tab, d);
  return d;
}

/* ---------- search (asks every ticked source, not only loaded stories) ---------- */

// These offer no search, so only the stories currently in their feed can be checked.
const FEED_ONLY = ['rss', 'ac', 'xda', 'reg', 'eg', 'hf', 'm1', 'ae', 'bc', 'vg', 'lob', 'ars', 'ghb', 'cf', 'el'];

/** One page of results from one source. */
async function searchOne(k, term, prev) {
  const page = prev ? prev.page : 0;
  const cursor = prev ? prev.cursor : '';
  const q = encodeURIComponent(term);
  if (k === 'hn') {
    const r = await searchHN(term, page);
    return { stories: r.stories, page: page + 1, exhausted: r.exhausted };
  }
  if (k === 'dd') return dd.loadPage('search/posts', { token: state.token, cursor, q: term });
  if (k === 'dev') return devto.loadPage(`articles/search?q=${q}`, { cursor });
  if (k === 'bsky') return { stories: await bsky.search(term), exhausted: true };
  if (k === 'tc') {
    const stories = await rss.loadFeed(`https://techcrunch.com/?s=${q}&feed=rss2&paged=${page + 1}`, NAMES.tc);
    return { stories, page: page + 1, exhausted: stories.length < 20 };
  }
  const { stories: all } = await fetchPage(MAIN[k]);
  return { stories: searchStories(all, term), exhausted: true };
}

/** All results so far; pass the previous result to get more. */
async function searchPage(term, prev) {
  const fetchOne = (k, part) => searchOne(k, term, part);
  if (state.sources.length > 1) return fetchMix(state.sources, fetchOne, prev);
  const r = await fetchOne(state.sources[0], prev);
  const seen = new Set((prev ? prev.stories : []).map(storyKey));
  return { ...r, stories: (prev ? prev.stories : []).concat(r.stories.filter((x) => !seen.has(storyKey(x)))) };
}

async function runSearch(term) {
  const id = ++state.requestId;
  state.term = term;
  state.moreError = false;
  state.loadingMore = false;
  state.errorMsg = '';
  state.failed = [];
  state.status = 'loading';
  state.stories = [];
  render();
  try {
    const d = await searchPage(term, null);
    if (id !== state.requestId) return;
    state.sdata = d;
    state.stories = d.stories;
    state.exhausted = d.exhausted;
    state.failed = d.failed || [];
    state.status = 'ready';
  } catch (err) {
    if (id !== state.requestId) return;
    state.status = 'error';
    state.errorMsg = err && err.code ? err.message : '';
  }
  render();
}

async function load(tab, { force = false } = {}) {
  state.term = '';
  if (force) resetCaches();
  const id = ++state.requestId;
  state.tab = tab;
  state.moreError = false;
  state.loadingMore = false;
  state.errorMsg = '';
  state.failed = [];

  if (tabData.has(tab)) {
    const d = TABS[tab].filter ? syncFromPool(tab) : tabData.get(tab);
    state.stories = d.stories;
    state.exhausted = d.exhausted;
    state.failed = d.failed || [];
    state.status = 'ready';
    render();
    return;
  }

  state.status = 'loading';
  state.stories = [];
  render();
  try {
    const d = await fetchFirst(tab);
    if (id !== state.requestId) return; // user moved on
    state.stories = d.stories;
    state.exhausted = d.exhausted;
    state.failed = d.failed || [];
    state.status = 'ready';
  } catch (err) {
    if (id !== state.requestId) return;
    state.status = 'error';
    state.errorMsg = err && err.code ? err.message : '';
  }
  render();
}

async function loadMore() {
  if (state.loadingMore || state.status !== 'ready') return;
  const id = state.requestId;
  const tab = state.tab;
  state.loadingMore = true;
  state.moreError = false;
  render({ keepScroll: true });
  try {
    if (state.term) {
      const term = state.term;
      const r = await searchPage(term, state.sdata);
      if (id !== state.requestId) return;
      state.sdata = r;
      state.stories = r.stories;
      state.exhausted = r.exhausted;
      state.failed = r.failed || [];
      state.loadingMore = false;
      render({ keepScroll: true });
      return;
    }
    const d = await fetchMore(tab);
    if (id !== state.requestId) return;
    state.stories = d.stories;
    state.exhausted = d.exhausted;
    state.failed = d.failed || [];
  } catch {
    if (id !== state.requestId) return;
    state.moreError = true;
  }
  state.loadingMore = false;
  render({ keepScroll: true });
}

/* ---------- rendering ---------- */

const SVG_NS = 'http://www.w3.org/2000/svg';

function icon(paths, size = 11) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

const ICONS = {
  up: ['M12 19V5', 'm5 12 7-7 7 7'],
  comment: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  external: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
  clock: ['M12 6v6l4 2', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'],
};

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

function stat(iconKey, text, title) {
  const s = el('span', 'stat');
  s.title = title;
  s.append(icon(ICONS[iconKey]), document.createTextNode(text));
  return s;
}

function card(story) {
  const art = el('article', 'card');
  const hasArticle = Boolean(story.url);
  const discuss = story.discussUrl || discussionUrl(story.id);

  const title = el('a', 'card-title', story.title);
  title.href = story.url || discuss;
  title.target = '_blank';
  title.rel = 'noopener noreferrer';
  title.title = hasArticle ? story.title : `${story.title} (Hacker News discussion)`;
  title.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // still opens in a new tab / window
    e.preventDefault();
    openDetail(story);
  });

  const meta = el('div', 'meta');
  meta.append(el('span', 'label', story.label || labelFor(story)));
  if (story.score != null) meta.append(stat('up', formatCount(story.score), `${story.score} points`));

  const comments = el('a', 'comments');
  comments.href = discuss;
  comments.target = '_blank';
  comments.rel = 'noopener noreferrer';
  comments.title = 'Show conversation';
  comments.setAttribute('aria-label', `${story.comments} comments, show conversation`);
  comments.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    openDetail(story, { talk: true });
  });
  comments.append(icon(ICONS.comment), document.createTextNode(formatCount(story.comments)));
  if (story.comments > 0) meta.append(comments);

  const when = relativeTime(story.time);
  if (when) {
    const t = stat('clock', when, formatDate(story.time));
    meta.append(t);
  }

  if (hasArticle) {
    const host = el('span', 'host');
    host.title = story.url;
    host.append(document.createTextNode(story.host), icon(ICONS.external, 10));
    meta.append(host);
  }

  const body = el('div', 'body');
  body.append(title);
  if (story.summary) body.append(el('p', 'desc', story.summary));
  body.append(meta);
  art.append(body);
  if (story.image) {
    art.classList.add('has-thumb');
    const img = document.createElement('img');
    img.className = 'thumb';
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => { img.remove(); art.classList.remove('has-thumb'); }, { once: true });
    img.src = story.image;
    art.append(img);
  } else if (hasArticle && (story.own || (thumbsOn && !story.discussUrl))) { // only HN stories lack discussUrl
    // Own feeds without a picture: use the article page's, where the extension may read that site
    art.dataset.url = story.url;
    observer?.observe(art);
  }
  return art;
}

function stateBox(kind, heading, body, retry) {
  const box = el('div', `state ${kind}`);
  box.append(el('strong', null, heading));
  if (body) box.append(document.createTextNode(body));
  if (retry) {
    const b = el('button', 'retry', 'Retry');
    b.type = 'button';
    b.addEventListener('click', () => (state.term ? runSearch(state.term) : load(state.tab, { force: true })));
    box.append(document.createElement('br'), b);
  }
  return box;
}

function moreButton() {
  const b = el('button', 'more', state.loadingMore ? 'Loading…' : state.moreError ? 'Couldn’t load · Retry' : 'Load more');
  b.type = 'button';
  b.disabled = state.loadingMore;
  b.addEventListener('click', loadMore);
  return b;
}

function render({ keepScroll = false } = {}) {
  const prevScroll = $list.scrollTop;
  observer?.disconnect();
  $list.setAttribute('aria-busy', String(state.status === 'loading'));
  $refresh.classList.toggle('spinning', state.status === 'loading');
  const frag = document.createDocumentFragment();

  if (state.status === 'loading') {
    for (let i = 0; i < 7; i++) frag.append(el('div', 'skeleton'));
  } else if (state.status === 'error') {
    frag.append(stateBox('error', 'Couldn’t load stories', state.errorMsg || 'Check your connection and try again.', true));
  } else {
    if (state.failed.length) frag.append(el('p', 'hint', `Couldn’t load ${state.failed.join(', ')}. Press refresh to try again.`));
    const limited = state.sources.filter((k) => FEED_ONLY.includes(k) || custom.isCustomKey(k));
    if (state.term && limited.length) {
      frag.append(el('p', 'hint', `${limited.map((k) => NAMES[k]).join(', ')}: no search available, so only the latest stories are checked.`));
    }
    let visible = state.stories;
    if (state.sources.length > 1) visible = applyFilters(visible);
    if (!state.stories.length) {
      frag.append(stateBox('empty', state.term ? `No results for “${state.term}”` : 'No matching stories found'));
    } else if (!visible.length && state.sources.length > 1 && state.topic === 'personal' && !customKeys.length) {
      frag.append(stateBox('empty', 'No feeds of your own yet', 'Add an RSS or Atom feed in Settings.'));
    } else if (!visible.length && state.sources.length > 1 && state.topic === 'personal' && customKeys.every((k) => state.failed.includes(NAMES[k]))) {
      frag.append(stateBox('error', 'Couldn’t load your feeds', 'Check your connection and try again.', true));
    } else if (!visible.length) {
      frag.append(stateBox('empty', 'No stories match your search or filters'));
    } else {
      for (const s of visible) frag.append(card(s));
    }
    // Feeds arrive whole, so there is nothing more to load for Personal Use
    if (!state.exhausted && !(state.sources.length > 1 && state.topic === 'personal')) frag.append(moreButton());
  }
  $list.replaceChildren(frag);
  $list.scrollTop = keepScroll ? prevScroll : 0;
}

/* ---------- filters (mixed list) ---------- */

const $filters = document.getElementById('filters');
const $byTime = document.getElementById('filter-time');
const $byTopic = document.getElementById('filter-topic');

function applyFilters(stories) {
  const hours = Number($byTime.value) || 0; // 0 = any time
  const since = hours ? Date.now() / 1000 - hours * 3600 : 0;
  const list = stories.filter((s) => (!since || s.time >= since) && matchesTopic(s));
  const rank = RANKS[state.topic]; // otherwise keep newest first
  return rank ? list.sort((a, b) => rank(b) - rank(a)) : list;
}

// Look at the summary and daily.dev tag too; everything from The Rundown AI and Hugging Face counts as AI.
function matchesTopic(s) {
  if (state.topic === 'personal') return Boolean(s.custom);
  if (!state.topic || (state.topic === 'ai' && (s.source === 'rss' || s.source === 'hf')) || (state.topic === 'auto' && ['ac', 'm1', 'ae', 'el'].includes(s.source))
    || (state.topic === 'security' && s.source === 'bc') || s.category === state.topic) return true; // custom feed filed under this tab
  // RSS feeds have no points or comments, so they can't be ranked by them
  if (RANKS[state.topic]) return RANKS[state.topic](s) > 0;
  return matchesCategory(state.topic, { title: `${s.title} ${s.summary || ''} ${s.tag || ''}`, host: s.host || '' });
}

function resetFilters(sources) {
  $byTime.value = '0';
  $filters.hidden = sources.length < 2 || $list.hidden; // stays hidden behind settings
}

$byTime.addEventListener('change', () => { if (state.status === 'ready') render(); });
$byTopic.addEventListener('change', () => { // only filters what is already loaded
  state.topic = $byTopic.value;
  if (state.status === 'ready') render();
});

/* ---------- article view inside the popup ---------- */

const $detail = document.getElementById('detail');
let detailStory = null;
let listScroll = 0;

function setView(view) { // 'list' | 'settings' | 'detail'
  const list = view === 'list';
  if (!list && !$list.hidden) listScroll = $list.scrollTop;
  $list.hidden = !list;
  $tabs.hidden = !list || state.sources.length > 1; // the mixed list has a dropdown instead
  $filters.hidden = !list || state.sources.length < 2;
  document.querySelector('.search').hidden = view === 'detail';
  $panel.hidden = view !== 'settings';
  $detail.hidden = view !== 'detail';
  $settings.setAttribute('aria-expanded', String(view === 'settings'));
  if (list) $list.scrollTop = listScroll;
  if (view !== 'detail') detailStory = null;
}

function link(href, className, text) {
  return Object.assign(el('a', className, text), { href, target: '_blank', rel: 'noopener noreferrer' });
}

// Which conversation a story has. RSS stories have none.
function commentsLoader(story) {
  if (!(story.comments > 0)) return null;
  if (story.atUri) return () => conversations.bluesky(story.atUri);
  if (story.devtoId) return () => conversations.devTo(story.devtoId);
  if (story.ddId) return () => conversations.dailyDev(story.ddId, state.token);
  return story.discussUrl ? null : () => conversations.hackerNews(story.id); // only HN stories lack discussUrl
}

function conversation(story, load) {
  const toggle = el('button', 'more talk-toggle');
  toggle.type = 'button';
  toggle.append(icon(ICONS.comment, 14), document.createTextNode(`${formatCount(story.comments)} comments`));
  toggle.setAttribute('aria-expanded', 'false');
  const thread = el('div', 'thread');
  thread.hidden = true;
  let loaded = false;

  const fill = async () => {
    thread.replaceChildren(el('p', 'hint', 'Loading conversation…'));
    try {
      const list = await load();
      if (detailStory !== story) return;
      loaded = true;
      thread.replaceChildren(...list.map((c) => {
        const item = el('div', 'comment');
        item.style.marginLeft = `${c.depth * 10}px`;
        item.append(el('p', 'hint', [c.author, relativeTime(c.time)].filter(Boolean).join(' · ')), el('p', 'comment-text', c.text));
        return item;
      }));
      if (!list.length) thread.append(el('p', 'hint', 'No comments to show.'));
      else if (list.length < story.comments) thread.append(el('p', 'hint', 'Not every reply is shown here. Use Discussion to see them all.'));
    } catch (err) {
      if (detailStory !== story) return;
      thread.replaceChildren(el('p', 'hint', `Couldn’t load the conversation (${err.message}). Click the comments button twice to retry.`));
    }
  };

  const show = () => {
    thread.hidden = !thread.hidden;
    toggle.setAttribute('aria-expanded', String(!thread.hidden));
    if (!thread.hidden && !loaded) fill();
  };
  toggle.addEventListener('click', show);
  return { toggle, thread, show };
}

function openDetail(story, { talk = false } = {}) {
  setView('detail');
  detailStory = story;

  const back = el('button', 'more-sm back', '← Back');
  back.type = 'button';
  back.addEventListener('click', () => setView('list'));

  const media = el('div', 'detail-media');
  const desc = el('div', 'detail-desc', story.summary || '');
  const extra = el('div', 'detail-extra');
  const meta = [story.label || labelFor(story), story.host, relativeTime(story.time)].filter(Boolean).join(' · ');

  const actions = el('div', 'row');
  const discuss = story.discussUrl || discussionUrl(story.id);
  if (story.url) actions.append(link(story.url, 'retry', 'Read full article'));
  if (discuss !== story.url) actions.append(link(discuss, 'more-sm', 'Discussion'));

  const load = commentsLoader(story);
  const chat = load ? conversation(story, load) : null;
  $detail.replaceChildren(back, media, el('h2', null, story.title), el('p', 'hint', meta), desc, extra, actions,
    ...(chat ? [chat.toggle, chat.thread] : []));
  $detail.scrollTop = 0;
  back.focus();
  if (chat && talk) {
    chat.show();
    chat.toggle.scrollIntoView({ block: 'start' });
  }
  fillDetail(story, { media, desc, extra });
}

function showImage(media, src) {
  const img = document.createElement('img');
  img.alt = '';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => img.remove(), { once: true });
  img.src = src;
  media.replaceChildren(img);
}

/** Long text starts folded, with a Read more / Show less button under it. */
function foldText(desc, extra) {
  if (desc.textContent.length <= 500) return;
  desc.classList.add('folded');
  const b = el('button', 'more', 'Read more');
  b.type = 'button';
  b.setAttribute('aria-expanded', 'false');
  b.addEventListener('click', () => {
    const folded = desc.classList.toggle('folded');
    b.textContent = folded ? 'Read more' : 'Show less';
    b.setAttribute('aria-expanded', String(!folded));
    if (folded) desc.scrollIntoView({ block: 'nearest' });
  });
  extra.append(b);
}

/** Show what the feed gave, then add the opening of the article from its page. */
async function fillDetail(story, { media, desc, extra }) {
  if (story.image) showImage(media, story.image);
  if (!story.url) {
    if (!desc.textContent) desc.textContent = 'No description for this story.';
    return;
  }
  extra.textContent = 'Loading article…';
  // Works for sites the extension may read (TechCrunch, Autocar India, or all sites once previews are allowed).
  const needPreview = !story.image || !story.summary;
  const [preview, written, page] = await Promise.all([
    needPreview ? thumbs.getPreview(story.url) : null,
    story.ddId ? dd.loadContent(story.ddId, state.token) : [],
    thumbs.getExcerpt(story.url),
  ]);
  const paragraphs = written.length ? written : page;
  if (detailStory !== story) return; // closed or switched
  extra.textContent = '';
  if (!story.image && preview?.image) showImage(media, preview.image);
  if (!desc.textContent) desc.textContent = preview?.description || '';
  if (paragraphs.length) {
    desc.replaceChildren(...paragraphs.map((t) => el('p', null, t)));
    foldText(desc, extra);
    return;
  }
  // Only the summary is left (it can still be long, e.g. from daily.dev): fold it too, and say so.
  foldText(desc, extra);

  let allowed = true;
  try { allowed = await thumbs.isEnabled(); } catch { /* no permission API */ }
  if (detailStory !== story) return;
  if (allowed) {
    if (!desc.textContent) desc.textContent = 'No description available for this article.';
    else extra.append(el('p', 'hint', 'This page can’t be read here, so only the summary is shown. Use Read full article.'));
    return;
  }
  const b = el('button', 'more', 'Show more of the article');
  b.type = 'button';
  b.addEventListener('click', async () => {
    let ok = false;
    try { ok = await thumbs.enable(); } catch { /* dismissed */ }
    if (!ok) return;
    thumbsOn = true;
    reflectThumbs();
    render({ keepScroll: true });
    openDetail(story);
  });
  extra.append(el('p', 'hint', 'To show more, the browser must let TechPulse read article pages.'), b);
}

/* ---------- events ---------- */

$tabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.tab');
  if (!btn) return;
  if (btn.dataset.tab === state.tab && !state.term) return;
  for (const t of $tabs.querySelectorAll('.tab')) {
    const on = t === btn;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
  }
  $search.value = '';
  document.body.classList.remove('searching');
  load(btn.dataset.tab);
});

// Arrow-key navigation between tabs
$tabs.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const tabs = [...$tabs.querySelectorAll('.tab')];
  const i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
  next.focus();
  next.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  e.preventDefault();
});

let searchTimer = 0;
function commitSearch() {
  clearTimeout(searchTimer);
  const term = $search.value.trim();
  // In the mixed list there are no tabs to dim.
  document.body.classList.toggle('searching', Boolean(term) && state.sources.length === 1);
  if (term) {
    if (term !== state.term) runSearch(term);
  } else if (state.term) {
    load(state.tab); // box cleared: back to the feed (cached)
  }
}
$search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(commitSearch, 500);
});
$search.addEventListener('keydown', (e) => { if (e.key === 'Enter') commitSearch(); });

$refresh.addEventListener('click', () => {
  if (!$detail.hidden) setView('list');
  if (state.term) runSearch(state.term); else load(state.tab, { force: true });
});


// Logo: back to the start of the home feed, with search and filters cleared
document.getElementById('home').addEventListener('click', () => {
  clearTimeout(searchTimer);
  $search.value = '';
  document.body.classList.remove('searching');
  state.topic = '';
  $byTopic.value = '';
  $byTime.value = '0';
  setView('list');
  $tabs.querySelectorAll('.tab').forEach((t, i) => {
    t.classList.toggle('active', i === 0);
    t.setAttribute('aria-selected', String(i === 0));
  });
  $tabs.scrollLeft = 0;
  load(Object.keys(TABS)[0]); // cached, so no new requests
});

/* ---------- optional thumbnails ---------- */

function setupObserver() {
  observer = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      observer.unobserve(e.target);
      attachThumb(e.target);
    }
  }, { root: $list, rootMargin: '120px' });
}

async function attachThumb(card) {
  const { image: src, description } = await thumbs.getPreview(card.dataset.url);
  if (!card.isConnected || card.dataset.done) return;
  card.dataset.done = '1';
  if (description && !card.querySelector('.desc')) {
    card.querySelector('.card-title').after(el('p', 'desc', description));
  }
  if (!src) return;
  const img = document.createElement('img');
  img.className = 'thumb';
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('load', () => card.classList.add('has-thumb'), { once: true });
  img.addEventListener('error', () => img.remove(), { once: true });
  card.append(img);
  img.src = src;
}

function reflectThumbs() {
  $thumbs.setAttribute('aria-pressed', String(thumbsOn));
  $thumbs.title = thumbsOn ? 'Previews: on (click to turn off)' : 'Previews: off (images and descriptions; requires permission)';
  $thumbs.setAttribute('aria-label', thumbsOn ? 'Hide article previews' : 'Show article previews');
}

$thumbs.addEventListener('click', async () => {
  try {
    thumbsOn = thumbsOn ? !(await thumbs.disable()) : await thumbs.enable();
  } catch { /* request dismissed or failed */ }
  reflectThumbs();
  render();
});

(async () => {
  if (!thumbs.hasPermissionApi()) { $thumbs.hidden = true; return; }
  setupObserver();
  thumbsOn = await thumbs.isEnabled();
  reflectThumbs();
  if (thumbsOn) render();
})();

/* ---------- source, tabs & settings ---------- */

function buildTabs() {
  const frag = document.createDocumentFragment();
  const mixed = state.sources.length > 1;
  $byTopic.replaceChildren(...(mixed ? Object.entries(TOPICS).map(([key, label]) => new Option(label, key)) : []));
  const entries = mixed ? [] : Object.entries(TABS).map(([key, cfg]) => [key, cfg.label]);
  entries.forEach(([key, label], i) => {
    const b = el('button', 'tab' + (i === 0 ? ' active' : ''), label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(i === 0));
    b.dataset.tab = key;
    frag.append(b);
  });
  $tabs.replaceChildren(frag);
  $tabs.scrollLeft = 0;
}

function applySources(picked) {
  state.picked = picked;
  let sources = [...picked, ...customKeys];
  if (!sources.length) sources = ['hn'];
  state.sources = sources;
  listScroll = 0;
  TABS = tabsFor(sources);
  $thumbs.hidden = !(sources.includes('hn') || sources.some(custom.isCustomKey)) || !thumbs.hasPermissionApi();
  state.topic = '';
  buildTabs();
  $tabs.hidden = $list.hidden || sources.length > 1;
  resetFilters(sources);
  resetCaches();
  state.term = '';
  $search.value = '';
  document.body.classList.remove('searching');
  return load(Object.keys(TABS)[0]);
}

const $msg = document.getElementById('settings-msg');
const $token = document.getElementById('token');
const boxes = [...document.querySelectorAll('input[name="source"]')];
const tick = (sources) => boxes.forEach((b) => { b.checked = sources.includes(b.value); });

function showSettings(show) {
  setView(show ? 'settings' : 'list');
  if (show) {
    $token.value = state.token;
    tick(state.sources);
    $msg.textContent = '';
    refreshManager();
  }
}

$settings.addEventListener('click', () => showSettings($panel.hidden));

document.getElementById('save').addEventListener('click', async () => {
  const sources = boxes.filter((b) => b.checked && SOURCES[b.value]).map((b) => b.value);
  const token = $token.value.trim();
  if (!sources.length && !customKeys.length) { $msg.textContent = 'Tick at least one news source.'; return; }
  if (sources.includes('dd')) {
    if (!token) { $msg.textContent = 'Paste your daily.dev token, or untick daily.dev.'; return; }
    let ok = false;
    try { ok = await dd.requestAccess(); } catch { /* denied */ }
    if (!ok) { $msg.textContent = 'Access to api.daily.dev was not granted.'; return; }
  }
  await dd.saveSettings({ sources, token });
  state.token = token;
  showSettings(false);
  applySources(sources);
});

document.getElementById('clear-token').addEventListener('click', async () => {
  $token.value = '';
  state.token = '';
  const rest = state.picked.filter((k) => k !== 'dd');
  const sources = rest.length || customKeys.length ? rest : ['hn'];
  await dd.saveSettings({ sources, token: '' });
  $msg.textContent = 'Token removed.';
  tick(sources.length ? sources : customKeys);
  if (state.sources.includes('dd')) applySources(sources);
});

(async () => {
  let saved = { sources: ['hn'], token: '' };
  try { saved = await dd.getSettings(); } catch { /* storage unavailable */ }
  state.token = saved.token;
  const sources = saved.sources.filter((k) => SOURCES[k] && (k !== 'dd' || saved.token));
  const { feeds, draft } = await initFeedManager((next) => {
    registerFeeds(next);
    applySources(state.picked);
  });
  registerFeeds(feeds);
  applySources(sources);
  if (draft) { setView('settings'); tick(state.sources); $token.value = state.token; }
})();
