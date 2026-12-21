// Offline lessons bundled as JSON.
import { dayKey } from '../utils/helpers.js';

const cache = new Map();

async function json(path) {
  if (!cache.has(path)) {
    const res = await fetch(new URL(`../data/${path}`, import.meta.url));
    if (!res.ok) throw new Error(`Could not read ${path}`);
    cache.set(path, await res.json());
  }
  return cache.get(path);
}

export const categories = () => json('categories.json');
export const interviewBank = () => json('interview.json');
export const roadmaps = () => json('roadmaps.json');

export function readingMinutes(l) {
  const words = [l.explanation, l.example, l.useCase, ...l.points, ...l.pros, ...l.cons].join(' ').split(/\s+/).length;
  return Math.max(1, Math.round(words / 180));
}

export async function lessonsFor(categoryId) {
  const list = await json(`lessons/${categoryId}.json`);
  return list.map((l) => ({ ...l, category: categoryId }));
}

export async function allLessons() {
  const cats = await categories();
  return (await Promise.all(cats.map((c) => lessonsFor(c.id)))).flat();
}

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Same lesson all day; prefers the chosen categories and lessons not completed before today. */
export async function todaysLesson(progress) {
  const all = await allLessons();
  const chosen = all.filter((l) => !progress.categories.length || progress.categories.includes(l.category));
  const fresh = chosen.filter((l) => !progress.completed[l.id] || dayKey(new Date(progress.completed[l.id])) === dayKey());
  const pool = fresh.length ? fresh : chosen;
  return pool[hash(dayKey()) % pool.length];
}

/** First unfinished lesson, starting from the one viewed last. */
export async function nextLesson(progress) {
  const all = await allLessons();
  const start = Math.max(0, all.findIndex((l) => l.id === progress.recent[0]));
  return [...all.slice(start), ...all.slice(0, start)].find((l) => !progress.completed[l.id]) || null;
}
