// All user data stays in chrome.storage.local (localStorage is only a fallback for previewing in a normal page).
import { dayKey } from '../utils/helpers.js';

const area = globalThis.chrome?.storage?.local;

async function read(key, fallback) {
  const saved = area ? (await area.get(key))[key] : JSON.parse(localStorage.getItem(key) || 'null');
  return { ...structuredClone(fallback), ...saved };
}

async function write(key, value) {
  if (area) await area.set({ [key]: value });
  else localStorage.setItem(key, JSON.stringify(value));
}

const PROGRESS = { completed: {}, bookmarks: [], recent: [], streak: { count: 0, last: '' }, quizzes: [], cards: {}, categories: [] };
const SETTINGS = { apiKey: '', model: 'openrouter/free', freeOnly: true, requests: 0, tokens: 0 };

export const loadProgress = () => read('progress', PROGRESS);
export const loadSettings = () => read('settings', SETTINGS);
export const loadChat = () => read('chat', { messages: [] });
export const saveChat = (messages) => write('chat', { messages: messages.slice(-12) });

// Updates run one after another so two quick clicks can't overwrite each other.
let queue = Promise.resolve();
function update(key, loader, change) {
  const next = queue.then(async () => {
    const data = await loader();
    change(data);
    await write(key, data);
    return data;
  });
  queue = next.catch(() => {});
  return next;
}
const progress = (change) => update('progress', loadProgress, change);
export const saveSettings = (patch) => update('settings', loadSettings, (s) => Object.assign(s, patch));
export const addUsage = (tokens) => update('settings', loadSettings, (s) => { s.requests += 1; s.tokens += tokens; });

const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };

/** A streak is alive if the last activity was today or yesterday. */
export const streakCount = (p) => ([dayKey(), yesterday()].includes(p.streak.last) ? p.streak.count : 0);

function touchStreak(p) {
  if (p.streak.last === dayKey()) return;
  p.streak = { count: streakCount(p) + 1, last: dayKey() };
}

const changed = () => document.dispatchEvent(new Event('progress-changed'));

export async function setCompleted(id, done) {
  await progress((p) => {
    if (done) { p.completed[id] = Date.now(); touchStreak(p); } else delete p.completed[id];
  });
  changed();
}

export const toggleBookmark = (id) => progress((p) => {
  p.bookmarks = p.bookmarks.includes(id) ? p.bookmarks.filter((x) => x !== id) : [id, ...p.bookmarks];
});

export const addRecent = (id) => progress((p) => { p.recent = [id, ...p.recent.filter((x) => x !== id)].slice(0, 6); });

export async function addQuizResult(result) {
  await progress((p) => { p.quizzes = [{ ...result, date: Date.now() }, ...p.quizzes].slice(0, 30); touchStreak(p); });
  changed();
}

/** status: 'learned' | 'difficult' */
export const setCard = (id, status) => progress((p) => { p.cards[id] = status; });
export const setCategories = (ids) => progress((p) => { p.categories = ids; });
export const resetProgress = () => write('progress', PROGRESS);
