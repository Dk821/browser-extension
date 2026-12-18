import { loadStories, clearCache, searchHN } from './js/api.js';
import { filterByCategory, labelFor, searchStories } from './js/filters.js';
import * as bsky from './js/bluesky.js';
import * as dd from './js/dailydev.js';
import * as thumbs from './js/thumbs.js';
import { relativeTime, formatCount, formatDate, discussionUrl } from './js/utils.js';

const PAGE = 20; // stories fetched per page for plain feeds
const POOL_CHUNK = 100; // top-feed ids scanned per step for the AI / Coding / GitHub filters
const MAX_CHUNKS = 3; // max steps per Load more click
const MIN_NEW = 10; // stop scanning once this many new matches were found

// tab -> how to obtain its stories
const HN_TABS = {
  top: { feed: 'top', label: 'Top' },
  latest: { feed: 'new', label: 'Latest' },
  ai: { feed: 'top', filter: 'ai', label: 'AI' },
  coding: { feed: 'top', filter: 'coding', label: 'Coding' },
  github: { feed: 'top', filter: 'github', label: 'GitHub' },
  show: { feed: 'show', label: 'Show HN' },
  ask: { feed: 'ask', label: 'Ask HN' },
};
// daily.dev tabs (tag names are daily.dev tags)
const DD_TABS = {
  popular: { path: 'feeds/popular', label: 'Popular' },
  discussed: { path: 'feeds/discussed', label: 'Discussed' },
  ai: { path: 'feeds/tag/ai', label: 'AI' },
  webdev: { path: 'feeds/tag/webdev', label: 'Web Dev' },
  opensource: { path: 'feeds/tag/opensource', label: 'Open Source' },
  devops: { path: 'feeds/tag/devops', label: 'DevOps' },
};
// Bluesky tabs: public curated feeds (third-party feed generators)
const BSKY_TABS = {
  tech: { feedUri: 'at://did:plc:ke6e3skfhjdsnky5d3ojauh3/app.bsky.feed.generator/news-tech', label: 'Tech News' },
  flipboard: { feedUri: 'at://did:plc:cndfx4udwgvpjaakvxvh7wm5/app.bsky.feed.generator/flipboard-tech', label: 'Flipboard' },
  opensource: { feedUri: 'at://did:plc:tenurhgjptubkk5zf5qhi3og/app.bsky.feed.generator/h-opensource', label: 'Open Source' },
  security: { feedUri: 'at://did:plc:pcievrygrnjjg5ni7mjfgctb/app.bsky.feed.generator/hacker', label: 'Security' },
  ai: { feedUri: 'at://did:plc:rwvx7nvhwavvyi75m43lup6z/app.bsky.feed.generator/criticalai', label: 'AI & Tech' },
};
const SOURCES = { hn: HN_TABS, dd: DD_TABS, bsky: BSKY_TABS };
let TABS = HN_TABS;

// Cursor-paged sources (daily.dev, Bluesky) share one loader shape.
const pagedLoader = (cfg) => (cursor) => (cfg.path
  ? dd.loadPage(cfg.path, { token: state.token, cursor })
  : bsky.loadPage(cfg.feedUri, { cursor }));

const $list = document.getElementById('list');
const $search = document.getElementById('search');
const $refresh = document.getElementById('refresh');
const $tabs = document.getElementById('tabs');
const $thumbs = document.getElementById('thumbs');
let thumbsOn = false;
const $settings = document.getElementById('settings');
const $panel = document.getElementById('settings-panel');
const $footer = document.getElementById('footer-text');
let observer = null;

const state = {
  source: 'hn', // hn | dd
  token: '',
  errorMsg: '',
  tab: 'top',
  query: '',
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

// Shared scan of the top feed used by the AI / Coding / GitHub keyword tabs.
const pool = { all: [], seen: new Set(), offset: 0, exhausted: false };

function resetCaches() {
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

async function fetchFirst(tab) {
  const cfg = TABS[tab];
  if (cfg.path || cfg.feedUri) {
    const r = await pagedLoader(cfg)('');
    const d = { stories: r.stories, cursor: r.cursor, exhausted: r.exhausted };
    tabData.set(tab, d);
    return d;
  }
  if (cfg.filter) {
    if (!pool.all.length) await extendPool();
    return syncFromPool(tab);
  }
  const r = await loadStories(cfg.feed, { scan: PAGE, offset: 0 });
  const d = { stories: r.stories, offset: PAGE, exhausted: r.exhausted };
  tabData.set(tab, d);
  return d;
}

async function fetchMore(tab) {
  const cfg = TABS[tab];
  if (cfg.path || cfg.feedUri) {
    const d = tabData.get(tab);
    const r = await pagedLoader(cfg)(d.cursor);
    const ids = new Set(d.stories.map((x) => x.id));
    d.stories = d.stories.concat(r.stories.filter((x) => !ids.has(x.id)));
    d.cursor = r.cursor;
    d.exhausted = r.exhausted;
    return d;
  }
  if (cfg.filter) {
    const before = syncFromPool(tab).stories.length;
    // Keep scanning deeper into the feed until enough new matches turn up (bounded).
    for (let i = 0; i < MAX_CHUNKS && !pool.exhausted; i++) {
      await extendPool();
      if (filterByCategory(cfg.filter, pool.all).length - before >= MIN_NEW) break;
    }
    return syncFromPool(tab);
  }
  const d = tabData.get(tab);
  const r = await loadStories(cfg.feed, { scan: PAGE, offset: d.offset });
  const ids = new Set(d.stories.map((s) => s.id));
  d.stories = d.stories.concat(r.stories.filter((s) => !ids.has(s.id)));
  d.offset += PAGE;
  d.exhausted = r.exhausted;
  return d;
}

/* ---------- server-side search (all data, not only loaded stories) ---------- */

const canSearchRemote = () => state.source === 'hn' || state.source === 'dd';

async function searchPage(term, d) {
  if (state.source === 'hn') {
    const page = d ? d.page : 0;
    const r = await searchHN(term, page);
    return { stories: r.stories, page: page + 1, exhausted: r.exhausted };
  }
  const r = await dd.loadPage('search/posts', { token: state.token, cursor: d ? d.cursor : '', q: term });
  return { stories: r.stories, cursor: r.cursor, exhausted: r.exhausted };
}

async function runSearch(term) {
  const id = ++state.requestId;
  state.term = term;
  state.moreError = false;
  state.loadingMore = false;
  state.errorMsg = '';
  state.status = 'loading';
  state.stories = [];
  render();
  try {
    const d = await searchPage(term, null);
    if (id !== state.requestId) return;
    state.sdata = d;
    state.stories = d.stories;
    state.exhausted = d.exhausted;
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

  if (tabData.has(tab)) {
    const d = TABS[tab].filter ? syncFromPool(tab) : tabData.get(tab);
    state.stories = d.stories;
    state.exhausted = d.exhausted;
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
      const ids = new Set(state.sdata.stories.map((s) => s.id));
      state.sdata = { ...r, stories: state.sdata.stories.concat(r.stories.filter((s) => !ids.has(s.id))) };
      state.stories = state.sdata.stories;
      state.exhausted = r.exhausted;
      state.loadingMore = false;
      render({ keepScroll: true });
      return;
    }
    const d = await fetchMore(tab);
    if (id !== state.requestId) return;
    state.stories = d.stories;
    state.exhausted = d.exhausted;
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

  const meta = el('div', 'meta');
  meta.append(
    el('span', 'label', story.label || labelFor(story)),
    stat('up', formatCount(story.score), `${story.score} points`),
  );

  const comments = el('a', 'comments');
  comments.href = discuss;
  comments.target = '_blank';
  comments.rel = 'noopener noreferrer';
  comments.title = 'Open Hacker News discussion';
  comments.setAttribute('aria-label', `${story.comments} comments, open discussion`);
  comments.append(icon(ICONS.comment), document.createTextNode(formatCount(story.comments)));
  meta.append(comments);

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
  } else if (state.source === 'hn' && thumbsOn && hasArticle) {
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
  const b = el('button', 'more', state.loadingMore ? 'Loadingâ€¦' : state.moreError ? 'Couldnâ€™t load Â· Retry' : 'Load more');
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
    frag.append(stateBox('error', 'Couldnâ€™t load stories', state.errorMsg || 'Check your connection and try again.', true));
  } else {
    const visible = state.term ? state.stories : searchStories(state.stories, state.query);
    if (!state.stories.length) {
      frag.append(stateBox('empty', state.term ? `No results for “${state.term}”` : 'No matching stories found'));
    } else if (!visible.length) {
      frag.append(stateBox('empty', 'No results for your search'));
    } else {
      for (const s of visible) frag.append(card(s));
    }
    if (!state.exhausted) frag.append(moreButton());
  }
  $list.replaceChildren(frag);
  $list.scrollTop = keepScroll ? prevScroll : 0;
}

/* ---------- events ---------- */

$tabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.tab');
  if (!btn || (btn.dataset.tab === state.tab && !state.term)) return;
  for (const t of $tabs.querySelectorAll('.tab')) {
    const on = t === btn;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
  }
  $search.value = '';
  state.query = '';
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
  document.body.classList.toggle('searching', !!term && canSearchRemote());
  if (term && canSearchRemote()) {
    if (term !== state.term) runSearch(term);
  } else if (state.term) {
    load(state.tab); // box cleared: back to the feed (cached)
  }
}
$search.addEventListener('input', () => {
  state.query = $search.value;
  if (canSearchRemote()) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(commitSearch, 350);
  } else if (state.status === 'ready') {
    render(); // Bluesky has no public search: filter loaded posts only
  }
});
$search.addEventListener('keydown', (e) => { if (e.key === 'Enter') commitSearch(); });

$refresh.addEventListener('click', () => (state.term ? runSearch(state.term) : load(state.tab, { force: true })));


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
  Object.entries(TABS).forEach(([key, cfg], i) => {
    const b = el('button', 'tab' + (i === 0 ? ' active' : ''), cfg.label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(i === 0));
    b.dataset.tab = key;
    frag.append(b);
  });
  $tabs.replaceChildren(frag);
  $tabs.scrollLeft = 0;
}

function applySource(source) {
  state.source = source;
  TABS = SOURCES[source] || HN_TABS;
  $thumbs.hidden = source !== 'hn' || !thumbs.hasPermissionApi();
  $footer.textContent = {
    dd: 'Powered by daily.dev API Â· Your token stays local',
    bsky: 'Powered by Bluesky public feeds Â· No account needed',
  }[source] || 'Powered by Hacker News API Â· Privacy First';
  buildTabs();
  resetCaches();
  state.query = '';
  state.term = '';
  $search.value = '';
  document.body.classList.remove('searching');
  $search.placeholder = source === 'bsky' ? 'Filter loaded posts…' : 'Search all stories…';
  return load(Object.keys(TABS)[0]);
}

const $msg = document.getElementById('settings-msg');
const $token = document.getElementById('token');

function showSettings(show) {
  $panel.hidden = !show;
  $list.hidden = show;
  $tabs.hidden = show;
  $settings.setAttribute('aria-expanded', String(show));
  if (show) {
    $token.value = state.token;
    document.querySelector(`input[name="source"][value="${state.source}"]`).checked = true;
    $msg.textContent = '';
  }
}

$settings.addEventListener('click', () => showSettings($panel.hidden));

document.getElementById('save').addEventListener('click', async () => {
  const picked = document.querySelector('input[name="source"]:checked')?.value;
  const source = SOURCES[picked] ? picked : 'hn';
  const token = $token.value.trim();
  if (source === 'dd') {
    if (!token) { $msg.textContent = 'Paste your daily.dev token to use this source.'; return; }
    let ok = false;
    try { ok = await dd.requestAccess(); } catch { /* denied */ }
    if (!ok) { $msg.textContent = 'Access to api.daily.dev was not granted.'; return; }
  }
  await dd.saveSettings({ source, token });
  state.token = token;
  showSettings(false);
  applySource(source);
});

document.getElementById('clear-token').addEventListener('click', async () => {
  $token.value = '';
  state.token = '';
  await dd.saveSettings({ source: 'hn', token: '' });
  $msg.textContent = 'Token removed. Using Hacker News.';
  document.querySelector('input[name="source"][value="hn"]').checked = true;
  if (state.source !== 'hn') applySource('hn');
});

(async () => {
  let saved = { source: 'hn', token: '' };
  try { saved = await dd.getSettings(); } catch { /* storage unavailable */ }
  state.token = saved.token;
  applySource(saved.source === 'bsky' || (saved.source === 'dd' && saved.token) ? saved.source : 'hn');
})();
