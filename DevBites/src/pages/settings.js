import { el, button, clear } from '../utils/helpers.js';
import { card, loading, select, field } from '../components/ui.js';
import { categories } from '../services/lessons.js';
import { listModels, testKey } from '../services/openrouter.js';
import { loadSettings, saveSettings, loadProgress, setCategories, resetProgress, saveChat } from '../services/storage.js';

export const title = 'Profile';

let models = null; // loaded with Refresh, kept while the popup is open

export async function render(root, params, { replace }) {
  const [s, p, cats] = await Promise.all([loadSettings(), loadProgress(), categories()]);
  const status = el('div', 'muted');
  status.setAttribute('role', 'status');
  const say = (text) => { status.textContent = text; };

  const key = el('input');
  key.type = 'password';
  key.autocomplete = 'off';
  key.spellcheck = false;
  const SAVED = 'A key is saved. Paste to replace it';
  key.placeholder = s.apiKey ? SAVED : 'sk-or-…';

  const modelBox = el('div');
  let { freeOnly, model } = s;
  const drawModels = () => {
    const list = (models || []).filter((m) => !freeOnly || m.free);
    const options = list.map((m) => [m.id, `${m.name}${m.free ? ' (free)' : ''}`]);
    if (!list.some((m) => m.id === model)) options.unshift([model, model === 'openrouter/free' ? 'Free models router (free)' : model]);
    clear(modelBox).append(field('Model', select(options, model, async (v) => { model = v; await saveSettings({ model: v }); say('Model saved.'); })));
  };

  const free = el('input');
  free.type = 'checkbox';
  free.checked = freeOnly;
  free.addEventListener('change', async () => { freeOnly = free.checked; await saveSettings({ freeOnly }); drawModels(); });
  const freeLabel = el('label', 'check');
  freeLabel.append(free, 'Show free models only');

  const refresh = button('Refresh models', async () => {
    clear(status).append(loading('Loading models…'));
    try { models = await listModels(); drawModels(); say(`${models.length} models loaded.`); } catch (err) { say(err.message); }
  });
  const save = button('Save key', async () => {
    const value = key.value.trim();
    if (!value) { say('Paste a key first.'); return; }
    await saveSettings({ apiKey: value });
    key.value = '';
    key.placeholder = SAVED;
    say('Key saved on this device.');
  }, 'btn primary');
  const test = button('Test connection', async () => {
    const value = key.value.trim() || (await loadSettings()).apiKey;
    if (!value) { say('Add a key first.'); return; }
    clear(status).append(loading('Testing…'));
    try { await testKey(value); say('Connection works and the key is valid.'); } catch (err) { say(err.message); }
  });
  const remove = button('Remove key', async () => { await saveSettings({ apiKey: '' }); replace('settings'); });
  const row = el('div', 'row');
  row.append(save, test, remove);
  const link = el('a', null, 'Get a key at openrouter.ai/keys');
  link.href = 'https://openrouter.ai/keys';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  root.append(card(el('strong', null, 'AI settings (optional)'), field('OpenRouter API key', key), link, row, modelBox, freeLabel, refresh, status,
    el('p', 'muted', `Usage from this extension: ${s.requests} requests, ${s.tokens.toLocaleString()} tokens. Free models have rate limits.`),
    el('p', 'muted', 'Your key is stored only in this browser and sent only to openrouter.ai.')));
  drawModels();

  const selected = new Set(p.categories.length ? p.categories : cats.map((c) => c.id));
  const boxes = cats.map((c) => {
    const box = el('input');
    box.type = 'checkbox';
    box.checked = selected.has(c.id);
    box.addEventListener('change', async () => {
      if (box.checked) selected.add(c.id); else selected.delete(c.id);
      await setCategories([...selected]);
    });
    const label = el('label', 'check');
    label.append(box, c.name);
    return label;
  });
  root.append(card(el('strong', null, 'My topics'), el('span', 'muted', "Used for today's lesson and recommendations."), ...boxes));

  let armed = false;
  const reset = button('Reset learning data', async () => {
    if (!armed) { armed = true; reset.textContent = 'Click again to erase progress'; return; }
    await resetProgress();
    await saveChat([]);
    replace('home');
  });
  root.append(card(el('strong', null, 'Privacy'), el('p', 'muted', 'No account, analytics or tracking. Progress stays in this browser.'), reset));
}
