import { DAILY_DEV_TOKEN } from './config.js';

const BASE = 'https://api.daily.dev/public/v1/';
const FEEDS = [
  ['feeds/foryou', 'For you'], ['feeds/popular', 'Popular'], ['feeds/discussed', 'Discussed'],
  ['feeds/tag/ai', 'AI'], ['feeds/tag/tech-news', 'News'], ['feeds/tag/coding', 'Coding'],
  ['feeds/tag/trending', 'Trending'], ['feeds/tag/programming', 'Programming'],
  ['feeds/tag/cybersecurity', 'Cyber'], ['bookmarks', 'Bookmarks'],
];
const $tabs = document.getElementById('tabs');
const $list = document.getElementById('list');
const $search = document.getElementById('search');
const $refresh = document.getElementById('refresh');
const $header = document.querySelector('.header');
const $searchRow = document.querySelector('.search');
const $detail = document.getElementById('detail');
const $dbody = document.getElementById('detail-body');
let tags = [];
let path = 'feeds/popular';
let cursor = '';
let busy = false;
let posts = [];
let timer = 0;
let ctrl = null;

const safe = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
const ago = (iso) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!Number.isFinite(s)) return '';
  if (s < 3600) return Math.max(1, Math.floor(s / 60)) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h';
  return Math.floor(s / 86400) + 'd';
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function state(title, text, retry) {
  $list.replaceChildren();
  const d = el('div', 'state' + (retry ? ' error' : ''));
  d.append(el('strong', '', title));
  if (text) d.append(text);
  if (retry) { const b = el('button', 'retry', 'Retry'); b.type = 'button'; b.addEventListener('click', () => load(true)); d.append(document.createElement('br'), b); }
  $list.append(d);
}
function skeletons() { $list.replaceChildren(...Array.from({ length: 5 }, () => el('div', 'skeleton'))); }

function card(p) {
  const c = el('article', 'card');
  const img = safe(p.image);
  if (img) { const i = el('img', 'thumb'); i.src = img; i.alt = ''; i.loading = 'lazy'; c.append(i); }
  const body = el('div', 'body');
  const a = el('a', 'card-title', p.title);
  a.href = safe(p.commentsPermalink) || safe(p.url) || '#';
  a.addEventListener('click', (e) => { e.preventDefault(); openDetail(p); });
  body.append(a);
  if (p.summary) body.append(el('p', 'desc', p.summary.replace(/\s+/g, ' ').trim()));
  const meta = el('div', 'meta');
  if (p.tags && p.tags[0]) meta.append(el('span', 'label', p.tags[0]));
  const cb = el('button', 'cbtn', `💬 ${p.numComments ?? 0}`);
  cb.type = 'button'; cb.title = 'View comments';
  cb.addEventListener('click', () => openComments(p, false));
  meta.append(el('span', '', `▲ ${p.numUpvotes ?? 0}`), cb, el('span', '', ago(p.publishedAt || p.createdAt)));
  if (p.source && p.source.name) meta.append(el('span', 'host', p.source.name));
  body.append(meta);
  c.append(body);
  return c;
}

/* ---------- detail view (opens inside the popup, with Back) ---------- */

function link(href, text, cls) {
  const a = el('a', cls, text);
  a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
}

const URL_RE = /https?:\/\/[^\s<>()\]"']+/g;
const linksIn = (p) => {
  const found = [safe(p.url)];
  for (const m of (p.summary || '').match(URL_RE) || []) found.push(safe(m.replace(/[.,;:!?]+$/, '')));
  return [...new Set(found.filter(Boolean))].filter((u) => !/(^|\.)daily\.dev$/.test(new URL(u).hostname));
};
const hostOf = (u) => new URL(u).hostname.replace(/^www\./, '');

/** Fetch an article page and pull out readable text. Text only: nothing from the page is ever inserted as HTML. */
async function fetchArticle(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', headers: { Accept: 'text/html' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const type = res.headers.get('content-type') || '';
    if (!/html/i.test(type)) throw new Error('Not a web page');
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    doc.querySelectorAll('script,style,noscript,nav,footer,aside,header,form,svg,iframe,button,[aria-hidden="true"]').forEach((n) => n.remove());
    const root = doc.querySelector('article') || doc.querySelector('[role="main"]') || doc.querySelector('main') || doc.body;
    const out = [];
    let total = 0;
    let imgs = 0;
    const seen = new Set();
    for (const n of root.querySelectorAll('h2,h3,p,li,pre,blockquote,img')) {
      if (n.tagName === 'IMG') {
        if (imgs >= 8) continue;
        let src = n.getAttribute('src') || '';
        if (!src || src.startsWith('data:')) src = n.getAttribute('data-src') || n.getAttribute('data-lazy-src') || '';
        const set = n.getAttribute('srcset') || n.getAttribute('data-srcset') || '';
        if (set) { // take the last (usually largest) candidate
          const last = set.split(',').pop().trim().split(/\s+/)[0];
          if (last) src = last;
        }
        let abs = '';
        try { abs = new URL(src, res.url || url).href; } catch { continue; }
        const w = parseInt(n.getAttribute('width'), 10);
        const h = parseInt(n.getAttribute('height'), 10);
        if (!abs.startsWith('https:') || seen.has(abs)) continue;
        if ((w && w < 80) || (h && h < 60) || /(logo|icon|avatar|sprite|pixel|badge|emoji|1x1)/i.test(abs)) continue;
        seen.add(abs);
        imgs++;
        out.push({ img: abs, alt: (n.getAttribute('alt') || '').trim().slice(0, 150) });
        continue;
      }
      const text = (n.textContent || '').replace(/\s+/g, ' ').trim();
      const isHead = /^H[23]$/.test(n.tagName);
      if (!text || (!isHead && text.length < 40)) continue;
      out.push({ head: isHead, text: text.slice(0, 1200) });
      total += text.length;
      if (total > 7000) break;
    }
    if (!out.some((x) => x.img)) {
      const og = doc.querySelector('meta[property="og:image"]');
      try { const u = new URL(og && og.getAttribute('content'), res.url || url).href; if (u.startsWith('https:')) out.unshift({ img: u, alt: '' }); } catch { /* none */ }
    }
    if (!out.some((x) => !x.img)) {
      const d = doc.querySelector('meta[property="og:description"],meta[name="description"]');
      const text = d && d.getAttribute('content');
      if (text) out.push({ head: false, text: text.trim() });
    }
    if (!out.length) throw new Error('No readable content on that page');
    return out;
  } catch (e) {
    throw e.name === 'AbortError' ? new Error('Request timed out') : e;
  } finally { clearTimeout(t); }
}

function openDetail(p) {
  $dbody.replaceChildren();
  const img = safe(p.image);
  if (img) { const i = el('img', 'hero'); i.src = img; i.alt = ''; $dbody.append(i); }
  $dbody.append(el('h2', 'd-title', p.title));
  const when = ago(p.publishedAt || p.createdAt);
  const bits = [p.source && p.source.name, p.author && p.author.name, p.readTime ? p.readTime + ' min read' : '', when && when + ' ago'].filter(Boolean);
  $dbody.append(el('div', 'meta', bits.join(' · ')));
  const sum = el('p', 'd-text clamp', (p.summary || 'No description available.').replace(/\s+/g, ' ').trim());
  $dbody.append(sum);
  const full = el('div', 'd-full');
  full.hidden = true;
  const status = el('div', 'meta');
  const links = linksIn(p);
  const more = el('button', 'btn more-btn', 'Read more');
  more.type = 'button';
  let loaded = false;
  let open = false;
  let current = links[0] || '';
  const show = (on) => {
    open = on;
    sum.classList.toggle('clamp', !on);
    full.hidden = !on || !loaded;
    more.textContent = on ? 'Show less' : 'Read more';
  };
  async function loadLink(url) {
    status.textContent = `Loading ${hostOf(url)}…`;
    more.disabled = true;
    try {
      const parts = await fetchArticle(url);
      full.replaceChildren(...parts.map((x) => {
        if (!x.img) return el(x.head ? 'h3' : 'p', x.head ? 'd-h' : 'd-text', x.text);
        const a = link(x.img, '', 'd-imglink');
        const i = el('img', 'd-img');
        i.src = x.img; i.alt = x.alt; i.loading = 'lazy'; i.referrerPolicy = 'no-referrer';
        i.addEventListener('error', () => a.remove(), { once: true });
        a.append(i);
        return a;
      }));
      loaded = true;
      current = url;
      status.textContent = `Content from ${hostOf(url)}`;
      show(true);
    } catch (e) {
      status.textContent = `Couldn’t load ${hostOf(url)}: ${e.message}. Use “Open article” below.`;
    } finally { more.disabled = false; }
  }
  more.addEventListener('click', () => {
    if (open) { show(false); return; }
    if (loaded || !current) { show(true); return; } // no link: the summary is all there is
    // Ask for access to this site; must happen right in the click.
    chrome.permissions.request({ origins: [new URL(current).origin + '/*'] }).then((ok) => {
      if (ok) loadLink(current); else status.textContent = 'Access to that site was not granted.';
    }).catch(() => { status.textContent = 'Could not request access to that site.'; });
  });
  $dbody.append(more, status, full);
  if (links.length > 1 || (links.length === 1 && !p.url)) {
    const row = el('div', 'meta');
    row.append('Links in this post:');
    for (const u of links) {
      const b = el('button', 'chip', hostOf(u));
      b.type = 'button'; b.title = u;
      b.addEventListener('click', () => {
        current = u;
        chrome.permissions.request({ origins: [new URL(u).origin + '/*'] }).then((ok) => { if (ok) loadLink(u); else status.textContent = 'Access to that site was not granted.'; }).catch(() => {});
      });
      row.append(b);
    }
    $dbody.append(row);
  }
  if (Array.isArray(p.tags) && p.tags.length) {
    const t = el('div', 'meta');
    p.tags.slice(0, 6).forEach((x) => t.append(el('span', 'label', x)));
    $dbody.append(t);
  }
  $dbody.append(el('div', 'meta stats', `▲ ${p.numUpvotes ?? 0}`));
  const row = el('div', 'd-actions');

  const url = safe(p.url);
  const disc = safe(p.commentsPermalink);
  if (url) row.append(link(url, 'Open article ↗', 'btn primary'));
  if (disc) row.append(link(disc, 'Discuss on daily.dev ↗', 'btn'));
  $dbody.append(row);
  const cbtn = el('button', 'cm-open');
  cbtn.type = 'button';
  cbtn.append(el('span', '', '💬 Comments'), el('span', 'cm-count', String(p.numComments ?? 0)), el('span', 'cm-arrow', '›'));
  cbtn.addEventListener('click', () => openComments(p, true));
  $dbody.append(cbtn);
  showPane(closeDetail);
}

let backFn = () => {};
function showPane(back) {
  backFn = back;
  for (const n of [$tabs, $list, $header, $searchRow]) n.hidden = true;
  $detail.hidden = false;
  $dbody.scrollTop = 0;
  document.getElementById('back').focus();
}

/* ---------- comments ---------- */

function commentNode(c, depth) {
  const box = el('div', 'cm' + (depth ? ' reply' : ''));
  const a = c.author || {};
  const head = el('div', 'cm-head');
  const au = safe(a.image);
  if (au) { const i = el('img', 'cm-av'); i.src = au; i.alt = ''; i.loading = 'lazy'; i.referrerPolicy = 'no-referrer'; head.append(i); }
  head.append(el('strong', '', a.name || a.username || 'Anonymous'));
  head.append(el('span', 'cm-time', [ago(c.createdAt) && ago(c.createdAt) + ' ago', `▲ ${c.numUpvotes ?? 0}`].filter(Boolean).join(' · ')));
  box.append(head, el('p', 'cm-text', (c.content || '').trim()));
  const kids = Array.isArray(c.children) ? c.children : [];
  for (const k of kids.slice(0, 20)) box.append(commentNode(k, depth + 1));
  return box;
}

async function openComments(p, fromDetail) {
  $dbody.replaceChildren(el('h2', 'd-title', 'Comments'), el('div', 'meta', p.title));
  const wrap = el('div', 'cm-list');
  const status = el('div', 'meta');
  const more = el('button', 'more', 'Load more comments');
  more.type = 'button'; more.hidden = true;
  $dbody.append(wrap, status, more);
  showPane(fromDetail ? () => openDetail(p) : closeDetail);
  let cur = '';
  async function page() {
    status.textContent = 'Loading…';
    more.hidden = true;
    try {
      const q = new URLSearchParams({ limit: '20' });
      if (cur) q.set('cursor', cur);
      const res = await fetch(`${BASE}posts/${encodeURIComponent(p.id)}/comments?${q}`, {
        credentials: 'omit',
        headers: { Authorization: `Bearer ${DAILY_DEV_TOKEN}`, Accept: 'application/json' },
      });
      if (res.status === 429) throw new Error('Rate limit reached, try again shortly');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const items = Array.isArray(json.data) ? json.data : [];
      for (const c of items) wrap.append(commentNode(c, 0));
      const pg = json.pagination || {};
      cur = pg.hasNextPage ? pg.cursor || '' : '';
      more.hidden = !cur;
      status.textContent = wrap.children.length ? '' : 'No comments yet.';
    } catch (e) {
      status.textContent = `Couldn’t load comments: ${e.message}`;
      more.hidden = !cur && wrap.children.length === 0;
      more.textContent = 'Retry';
    }
  }
  more.addEventListener('click', () => { more.textContent = 'Load more comments'; page(); });
  page();
}

function closeDetail() {
  if ($detail.hidden) return;
  $detail.hidden = true;
  for (const n of [$tabs, $list, $header, $searchRow]) n.hidden = false;
}
document.getElementById('back').addEventListener('click', () => backFn());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$detail.hidden) backFn(); });

/* ---------- list ---------- */

function render() {
  const q = $search.value.trim();
  $list.replaceChildren(...posts.map(card));
  if (!posts.length) { state(q ? `No results for “${q}”` : 'No posts found', q ? 'Searched all of daily.dev. Try other words.' : ''); return; }
  if (cursor) {
    const b = el('button', 'more', 'Load more'); b.type = 'button';
    b.addEventListener('click', () => load(false));
    $list.append(b);
  }
}

async function load(reset) {
  if (!reset && busy) return;
  if (reset && ctrl) ctrl.abort();
  ctrl = new AbortController();
  const signal = ctrl.signal;
  busy = true;
  $refresh.classList.add('spinning');
  if (reset) { cursor = ''; posts = []; skeletons(); }
  try {
    const term = $search.value.trim();
    const q = new URLSearchParams({ limit: '20' });
    if (term) q.set('q', term);
    if (cursor) q.set('cursor', cursor);
    const res = await fetch(`${BASE}${term ? 'search/posts' : path}?${q}`, {
      credentials: 'omit',
      signal,
      headers: { Authorization: `Bearer ${DAILY_DEV_TOKEN}`, Accept: 'application/json' },
    });
    if (res.status === 401 || res.status === 403) throw new Error('daily.dev rejected the token');
    if (res.status === 429) throw new Error('Rate limit reached, try again shortly');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    posts = posts.concat((json.data || []).filter((p) => p && p.title));
    const pg = json.pagination || {};
    cursor = pg.hasNextPage ? pg.cursor || '' : '';
    render();
  } catch (e) {
    if (e.name === 'AbortError') return;
    if (reset || !posts.length) state('Couldn’t load posts', e.message, true); else render();
  } finally { if (!signal.aborted) { busy = false; $refresh.classList.remove('spinning'); } }
}

function save() { chrome.storage.local.set({ ddTags: tags, ddPath: path }); }
function select(p) { $search.value = ''; document.body.classList.remove('searching'); path = p; save(); renderTabs(); load(true); }

function renderTabs() {
  $tabs.replaceChildren();
  const all = FEEDS.concat(tags.map((t) => ['feeds/tag/' + t, '#' + t]));
  for (const [p, label] of all) {
    const b = el('button', 'tab' + (p === path ? ' active' : ''), label);
    b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(p === path));
    b.addEventListener('click', () => select(p));
    if (tags.some((t) => 'feeds/tag/' + t === p)) {
      const x = el('span', 'x', '×'); x.title = 'Remove tag';
      x.addEventListener('click', (e) => {
        e.stopPropagation();
        tags = tags.filter((t) => 'feeds/tag/' + t !== p);
        select(path === p ? 'feeds/popular' : path);
      });
      b.append(x);
    }
    $tabs.append(b);
  }
  $tabs.querySelector('.active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

document.getElementById('addform').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = document.getElementById('tag');
  const t = inp.value.trim().toLowerCase().replace(/^#/, '').replace(/[^a-z0-9-]/g, '');
  inp.value = '';
  if (!t) return;
  if (!tags.includes(t) && !FEEDS.some(([p]) => p === 'feeds/tag/' + t)) tags.push(t);
  select('feeds/tag/' + t);
});
// Search the whole daily.dev catalogue (debounced); empty box returns to the current feed.
$search.addEventListener('input', () => {
  clearTimeout(timer);
  document.body.classList.toggle('searching', !!$search.value.trim());
  timer = setTimeout(() => load(true), 350);
});
$search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); load(true); } });
$refresh.addEventListener('click', () => load(true));

chrome.storage.local.get({ ddTags: [], ddPath: 'feeds/popular' }).then((s) => {
  tags = Array.isArray(s.ddTags) ? s.ddTags : [];
  path = s.ddPath;
  renderTabs();
  load(true);
});
