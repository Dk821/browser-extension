// All learner data lives in chrome.storage.local on this device.
const KEY = 'englishflow.progress';
export const FEED_KEY = 'englishflow.feed';
export const LEVELS = ['beginner', 'intermediate', 'advanced'];

export function defaults() {
  return {
    prefs: { theme: null, level: 'beginner', goal: 3 },
    lessons: {},       // id -> { step, done }
    lastLesson: null,
    attempts: [],      // { date, category, score, total }
    favorites: [],
    learned: [],
    reading: {},       // id -> { score, total }
    solved: [],        // sentence builder ids
    activity: [],      // { t, type, label }
    days: {},          // 'YYYY-MM-DD' -> count
  };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : []);
const count = (v) => Number.isInteger(v) && v >= 0;
const entries = (v, ok) => (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => ok(x))) : {});

/** Turns anything read from storage into a valid state, dropping only what is broken. */
export function sanitize(raw) {
  const state = defaults();
  if (!isObject(raw)) return state;
  const prefs = isObject(raw.prefs) ? raw.prefs : {};
  if (prefs.theme === 'light' || prefs.theme === 'dark') state.prefs.theme = prefs.theme;
  if (LEVELS.includes(prefs.level)) state.prefs.level = prefs.level;
  if (Number.isInteger(prefs.goal) && prefs.goal >= 1 && prefs.goal <= 20) state.prefs.goal = prefs.goal;
  state.lessons = entries(raw.lessons, (x) => isObject(x) && count(x.step));
  if (typeof raw.lastLesson === 'string') state.lastLesson = raw.lastLesson;
  if (Array.isArray(raw.attempts)) {
    state.attempts = raw.attempts.filter((a) => isObject(a) && typeof a.category === 'string'
      && count(a.score) && count(a.total) && a.total > 0 && a.score <= a.total);
  }
  state.favorites = strings(raw.favorites);
  state.learned = strings(raw.learned);
  state.solved = strings(raw.solved);
  state.reading = entries(raw.reading, (x) => isObject(x) && count(x.score) && count(x.total));
  if (Array.isArray(raw.activity)) {
    state.activity = raw.activity.filter((a) => isObject(a) && typeof a.label === 'string' && Number.isFinite(a.t));
  }
  state.days = entries(raw.days, count);
  return state;
}

export async function load() {
  try {
    const stored = await chrome.storage.local.get(KEY);
    return sanitize(stored[KEY]);
  } catch {
    return defaults();
  }
}

// Writes are queued so two quick actions cannot overwrite each other.
let queue = Promise.resolve();
export function update(change) {
  const next = queue.then(async () => {
    const state = await load();
    change(state);
    await chrome.storage.local.set({ [KEY]: state });
    return state;
  });
  queue = next.catch(() => {});
  return next;
}

/** Clears progress but keeps theme, level and goal. */
export function resetProgress() {
  return update((state) => Object.assign(state, defaults(), { prefs: state.prefs }));
}
