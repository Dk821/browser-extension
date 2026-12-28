// Loads the bundled JSON datasets (works offline).
const cache = new Map();

export function data(name) {
  if (!cache.has(name)) {
    const request = fetch(chrome.runtime.getURL(`data/${name}.json`))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .catch((error) => {
        throw new Error(`Could not load data/${name}.json (${error.message}). Reload the extension.`);
      });
    request.catch(() => cache.delete(name));
    cache.set(name, request);
  }
  return cache.get(name);
}
