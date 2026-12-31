// "RSS feeds" part of the settings panel. Changes are saved at once (the Save button is for sources).
import * as custom from './customfeeds.js';
import { hostname } from './utils.js';

const DRAFT = 'feedDraft';

const $ = (id) => document.getElementById(id);
const $form = $('feed-form');
const $name = $('feed-name');
const $url = $('feed-url');
const $category = $('feed-category');
const $submit = $('feed-submit');
const $cancel = $('feed-cancel');
const $status = $('feed-status');
const $items = $('feed-list');

let feeds = [];
let editing = null; // id of the feed in the form
let busy = false;
let onChange = () => {};

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

function say(text, kind = '') {
  $status.textContent = text;
  $status.className = `hint ${kind}`;
}

function setBusy(on) {
  busy = on;
  $form.setAttribute('aria-busy', String(on));
  for (const c of $form.querySelectorAll('input, select, button')) c.disabled = on;
  for (const b of $items.querySelectorAll('button')) b.disabled = on;
  $submit.textContent = on ? 'Testing feed…' : editing ? 'Save changes' : 'Add Feed';
}

function resetForm() {
  editing = null;
  $form.reset();
  $('feed-title').textContent = 'Add RSS Feed';
  $submit.textContent = 'Add Feed';
  $cancel.hidden = true;
}

function startEdit(feed) {
  editing = feed.id;
  $name.value = feed.name;
  $url.value = feed.url;
  $category.value = feed.category;
  $('feed-title').textContent = 'Edit feed';
  $submit.textContent = 'Save changes';
  $cancel.hidden = false;
  say('');
  $name.focus();
}

async function commit(next) {
  await custom.saveFeeds(next);
  feeds = next;
  renderList();
  onChange(feeds);
}

async function submit() {
  if (busy) return;
  const name = $name.value.trim();
  const url = custom.parseFeedUrl($url.value);
  const category = $category.value;
  const old = feeds.find((f) => f.id === editing);
  if (!name) { say('Enter a name for the feed.', 'error'); $name.focus(); return; }
  if (!url) { say('Enter a valid feed address, such as https://example.com/feed.xml', 'error'); $url.focus(); return; }
  if (feeds.some((f) => f.id !== editing && f.url === url)) { say('That feed is already in your list.', 'error'); return; }

  const failed = old ? 'Changes were not saved.' : 'The feed was not added.';
  const needsTest = !old || old.url !== url;
  // The permission prompt can close the popup; keep what was typed so nothing is lost.
  chrome.storage.session?.set({ [DRAFT]: { editing, name, url, category } });
  // Must be requested before the first await, while the click still counts as a user gesture.
  const access = needsTest ? custom.requestAccess(url) : Promise.resolve(true);
  setBusy(true);
  try {
    say(needsTest ? 'Waiting for permission…' : 'Saving…');
    let granted = false;
    try { granted = await access; } catch { /* dismissed or refused by the browser */ }
    if (!granted) { say(`Access to ${new URL(url).hostname} was not granted. ${failed}`, 'error'); return; }

    let count = 0;
    if (needsTest) {
      say('Testing the feed…');
      try {
        count = await custom.testFeed(url);
      } catch (err) {
        await custom.releaseAccess(url, feeds);
        say(`${err.message}. ${failed}`, 'error');
        return;
      }
    }

    const feed = { id: old?.id || Date.now().toString(36), name, url, category, enabled: old ? old.enabled : true };
    await commit(old ? feeds.map((f) => (f.id === old.id ? feed : f)) : [...feeds, feed]);
    if (old && needsTest) await custom.releaseAccess(old.url, feeds);
    resetForm();
    say(old ? `Saved “${name}”.` : `Added “${name}” (${count} articles).`, 'success');
  } catch {
    say(`Couldn’t save. ${failed}`, 'error');
  } finally {
    chrome.storage.session?.remove(DRAFT);
    setBusy(false);
  }
}

async function toggle(feed) {
  const enabled = !feed.enabled;
  // Access may have been revoked since the feed was added
  if (enabled && !(await custom.requestAccess(feed.url).catch(() => false))) {
    say(`Access to ${hostname(feed.url)} was not granted. “${feed.name}” stays disabled.`, 'error');
    return;
  }
  await commit(feeds.map((f) => (f.id === feed.id ? { ...f, enabled } : f)));
  say(`${enabled ? 'Enabled' : 'Disabled'} “${feed.name}”.`, 'success');
}

async function allow(feed) {
  if (!(await custom.requestAccess(feed.url).catch(() => false))) {
    say(`Access to ${hostname(feed.url)} was not granted.`, 'error');
    return;
  }
  renderList();
  onChange(feeds);
  say(`Access allowed for “${feed.name}”.`, 'success');
}

async function remove(feed) {
  await commit(feeds.filter((f) => f.id !== feed.id));
  if (editing === feed.id) resetForm();
  await custom.releaseAccess(feed.url, feeds);
  say(`Deleted “${feed.name}”.`, 'success');
}

function button(text, label, onClick) {
  const b = el('button', 'more-sm', text);
  b.type = 'button';
  b.disabled = busy;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', async () => {
    try { await onClick(b); } catch { say('Something went wrong. Nothing was changed.', 'error'); }
  });
  return b;
}

function item(feed) {
  const li = el('li', feed.enabled ? 'feed' : 'feed off');
  const info = el('div', 'feed-info');
  const url = el('small', null, feed.url);
  url.title = feed.url;
  const category = custom.CATEGORIES[feed.category];
  info.append(el('strong', null, feed.name), el('small', null, `${category} · ${feed.enabled ? 'Enabled' : 'Disabled'}`), url);

  const actions = el('div', 'row');
  actions.append(
    button(feed.enabled ? 'Disable' : 'Enable', `${feed.enabled ? 'Disable' : 'Enable'} ${feed.name}`, () => toggle(feed)),
    button('Edit', `Edit ${feed.name}`, () => startEdit(feed)),
    button('Delete', `Delete ${feed.name}`, (b) => { // second click confirms
      if (b.dataset.sure) return remove(feed);
      b.dataset.sure = '1';
      b.textContent = 'Confirm delete';
      b.setAttribute('aria-label', `Confirm delete ${feed.name}`);
      b.classList.add('danger');
      b.addEventListener('blur', () => renderList(), { once: true });
      return undefined;
    }),
  );
  li.append(info, actions);

  if (feed.enabled) {
    custom.hasAccess(feed.url).then((ok) => {
      if (!ok) actions.append(button('Allow access', `Allow access for ${feed.name}`, () => allow(feed)));
    }).catch(() => {});
  }
  return li;
}

function renderList() {
  $items.replaceChildren(...(feeds.length ? feeds.map(item) : [el('li', 'hint', 'No custom feeds yet.')]));
}

/** Clear old messages when the settings panel is opened. */
export function refreshManager() {
  if (busy) return;
  say('');
  renderList();
}

/** Returns the saved feeds. `changed` is called with the new list after every change. */
export async function initFeedManager(changed) {
  onChange = changed;
  $category.replaceChildren(...Object.entries(custom.CATEGORIES).map(([value, text]) => {
    const o = new Option(text, value);
    o.defaultSelected = value === 'all';
    return o;
  }));
  $form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $cancel.addEventListener('click', () => { resetForm(); say(''); });

  try { feeds = await custom.getFeeds(); } catch { /* storage unavailable */ }
  renderList();

  try { // input left over from a popup that closed during the permission prompt
    const { [DRAFT]: draft } = await chrome.storage.session.get(DRAFT);
    if (draft) {
      const old = feeds.find((f) => f.id === draft.editing);
      if (old) startEdit(old);
      $name.value = draft.name;
      $url.value = draft.url;
      $category.value = draft.category;
      say(`“${draft.name}” has not been saved yet. Press ${old ? 'Save changes' : 'Add Feed'} to finish.`);
      chrome.storage.session.remove(DRAFT);
      return { feeds, draft: true };
    }
  } catch { /* no session storage */ }
  return { feeds, draft: false };
}
