// Lobsters "hottest" list (public JSON). Has scores and comment counts.
import { safeUrl, hostname } from './utils.js';

const URL_HOTTEST = 'https://lobste.rs/hottest.json';
const TIMEOUT_MS = 10000;

export async function load(label) {
  const res = await fetch(URL_HOTTEST, { signal: AbortSignal.timeout(TIMEOUT_MS), credentials: 'omit' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).map((p) => {
    const discussUrl = safeUrl(p.comments_url);
    const url = safeUrl(p.url) || discussUrl; // text posts have no link
    if (!url || !p.title) return null;
    const t = Date.parse(p.created_at);
    return {
      id: url,
      title: String(p.title),
      url,
      host: hostname(url),
      score: Number.isFinite(p.score) ? p.score : 0,
      comments: Number.isFinite(p.comment_count) ? p.comment_count : 0,
      time: Number.isFinite(t) ? Math.floor(t / 1000) : 0,
      summary: String(p.description_plain || '').slice(0, 300),
      tags: (p.tags || []).join(' '),
      image: null,
      discussUrl: discussUrl || url,
      label,
    };
  }).filter(Boolean);
}
