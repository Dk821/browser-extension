// Records learning actions and derives every dashboard number from them.
import { update } from './storage.js';

const MAX_ACTIVITY = 30;
const MAX_ATTEMPTS = 200;

export function dayKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Same item all day, a different one tomorrow. */
export function dailyIndex(length, date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return length ? day % length : 0;
}

export function log(state, type, label, now = new Date()) {
  state.activity.unshift({ t: now.getTime(), type, label });
  state.activity.length = Math.min(state.activity.length, MAX_ACTIVITY);
  const key = dayKey(now);
  state.days[key] = (state.days[key] || 0) + 1;
}

/** Consecutive active days ending today, or yesterday if today has no activity yet. */
export function streak(days, today = new Date()) {
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!days[dayKey(cursor)]) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days[dayKey(cursor)]) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

export const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

export function quizStats(attempts) {
  const total = attempts.reduce((sum, a) => sum + a.total, 0);
  const score = attempts.reduce((sum, a) => sum + a.score, 0);
  return {
    count: attempts.length,
    average: percent(score, total),
    best: attempts.reduce((best, a) => Math.max(best, percent(a.score, a.total)), 0),
    recent: attempts.slice(0, 5),
  };
}

export const saveLessonStep = (id, step) => update((s) => {
  s.lessons[id] = { ...s.lessons[id], step };
  s.lastLesson = id;
});

export const setLessonDone = (id, title, done) => update((s) => {
  const lesson = s.lessons[id] || { step: 0 };
  if (done && !lesson.done) log(s, 'lesson', `Completed lesson: ${title}`);
  s.lessons[id] = { ...lesson, done };
});

export const saveAttempt = (category, label, score, total) => update((s) => {
  s.attempts.unshift({ date: Date.now(), category, score, total });
  s.attempts.length = Math.min(s.attempts.length, MAX_ATTEMPTS);
  log(s, 'quiz', `${label} quiz: ${score}/${total}`);
});

export const toggleFavorite = (word) => update((s) => {
  s.favorites = s.favorites.includes(word) ? s.favorites.filter((w) => w !== word) : [...s.favorites, word];
});

export const toggleLearned = (word) => update((s) => {
  if (s.learned.includes(word)) {
    s.learned = s.learned.filter((w) => w !== word);
  } else {
    s.learned.push(word);
    log(s, 'word', `Learned the word “${word}”`);
  }
});

export const saveReading = (id, title, score, total) => update((s) => {
  s.reading[id] = { score, total };
  log(s, 'reading', `Read “${title}”: ${score}/${total}`);
});

export const saveSentence = (id) => update((s) => {
  if (s.solved.includes(id)) return;
  s.solved.push(id);
  log(s, 'sentence', 'Built a sentence correctly');
});

export const logPractice = (title) => update((s) => log(s, 'conversation', `Practised: ${title}`));
