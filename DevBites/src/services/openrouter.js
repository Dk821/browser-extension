// All OpenRouter calls. The API key only ever goes in the Authorization header: never logged or shown in errors.
import { loadSettings, addUsage } from './storage.js';

const BASE = 'https://openrouter.ai/api/v1';
const TIMEOUT_MS = 60000;

const MESSAGES = {
  400: 'The model rejected the request. Try another model.',
  401: 'The API key was rejected. Check it in Profile.',
  402: 'This model needs OpenRouter credits. Pick a free model in Profile.',
  403: 'OpenRouter refused the request for this key or model.',
  404: 'This model is not available. Refresh the model list in Profile.',
  408: 'The model took too long. Try again.',
  429: 'Rate limit reached. Wait a minute, or choose another model.',
};

async function request(path, { key, body } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method: body ? 'POST' : 'GET',
      headers: { ...(key && { Authorization: `Bearer ${key}` }), ...(body && { 'Content-Type': 'application/json' }), 'X-Title': 'DevBites' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      credentials: 'omit',
    });
  } catch (err) {
    throw new Error(err.name === 'TimeoutError' ? 'The request timed out. Try again.' : 'Network error. Check your internet connection.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || !data || data.error) {
    const status = res.ok ? data?.error?.code : res.status;
    const err = new Error(MESSAGES[status] || 'OpenRouter is unavailable right now. Try again later.');
    err.status = status;
    throw err;
  }
  return data;
}

/** Sends only the given messages (what the user typed or chose to learn about). */
export async function chat(messages, { json = false, maxTokens = 1500 } = {}) {
  const { apiKey, model } = await loadSettings();
  if (!apiKey) throw new Error('Add your OpenRouter API key in Profile to use AI features.');
  const body = { model, messages, max_tokens: json ? Math.max(maxTokens, 3500) : maxTokens };
  if (json) body.response_format = { type: 'json_object' };
  let data;
  try {
    data = await request('/chat/completions', { key: apiKey, body });
  } catch (err) {
    if (!json || err.status !== 400) throw err;
    delete body.response_format; // not every model supports JSON mode
    data = await request('/chat/completions', { key: apiKey, body });
  }
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('The model returned an empty reply. Try again or pick another model.');
  await addUsage(data.usage?.total_tokens || 0);
  return text;
}

export async function listModels() {
  const data = await request('/models');
  return (data.data || [])
    .filter((m) => !m.architecture?.output_modalities || m.architecture.output_modalities.includes('text'))
    .map((m) => ({ id: m.id, name: m.name || m.id, free: Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0 }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const testKey = (key) => request('/key', { key });
