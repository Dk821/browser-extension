// Extra entries downloaded from the files listed in data/remote.json.
// The bundled copy always stays as the offline fallback.
import { data } from './data.js';

const KEY = 'englishflow.remote';
const MAX_ROWS = 2000;
const MAX_CHARS = 400;

/** Keeps only rows shaped like [wrong, right, why, type]; anything else is ignored. */
export function validRows(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_ROWS).filter((row) => Array.isArray(row) && row.length === 4
    && row.every((cell) => typeof cell === 'string' && cell.trim() && cell.length <= MAX_CHARS));
}

/** Online rows replace bundled ones with the same wrong sentence, so entries can be corrected. */
export function mergeRows(bundled, online) {
  const rows = new Map();
  for (const row of [...bundled, ...online]) rows.set(row[0].trim().toLowerCase(), row);
  return [...rows.values()];
}

async function saved() {
  try {
    return (await chrome.storage.local.get(KEY))[KEY] || {};
  } catch {
    return {};
  }
}

export async function entries(name) {
  return mergeRows(await data(name), validRows((await saved())[name]));
}

/** Downloads every listed file. A failed or invalid download keeps the previous copy. */
export async function refreshRemote() {
  const cache = await saved();
  for (const [name, url] of Object.entries(await data('remote'))) {
    try {
      const response = await fetch(url, { credentials: 'omit', cache: 'no-cache', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });
      if (!response.ok) continue;
      const rows = validRows(await response.json());
      if (rows.length) cache[name] = rows;
    } catch (error) {
      console.warn(`Could not update ${name}: ${error.message}`);
    }
  }
  await chrome.storage.local.set({ [KEY]: cache });
}
