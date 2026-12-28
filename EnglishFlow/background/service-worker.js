// Fetches the RSS XML. Only the feeds listed in data/rss-sources.json can be requested.
// Parsing happens in the page, because service workers have no DOMParser.
const TIMEOUT_MS = 20000;
const MAX_CHARS = 3_000_000;

const sources = fetch(chrome.runtime.getURL('data/rss-sources.json')).then((r) => r.json());

async function fetchFeed(id) {
  const source = (await sources).find((s) => s.id === id);
  if (!source) return { ok: false, error: 'Unknown feed.' };
  try {
    const response = await fetch(source.url, {
      credentials: 'omit',
      cache: 'no-cache',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { ok: false, error: `The publisher refused the request (HTTP ${response.status}).` };
    const text = await response.text();
    if (text.length > MAX_CHARS) return { ok: false, error: 'The feed is too large to read.' };
    return { ok: true, text };
  } catch (error) {
    const timedOut = error.name === 'TimeoutError';
    return { ok: false, error: timedOut ? 'The publisher took too long to respond.' : 'Could not reach the publisher. Check your connection.' };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'rss:fetch') return false;
  fetchFeed(message.id).then(sendResponse);
  return true;
});
