import { el, button, clear } from '../utils/helpers.js';
import { card, loading, errorBox, select, field } from '../components/ui.js';
import { markdown } from '../components/markdown.js';
import { chat } from '../services/openrouter.js';
import { loadSettings, loadChat, saveChat } from '../services/storage.js';

export const title = 'AI Tutor';

const MODES = {
  explain: ['Explain a technology', 'e.g. Kubernetes', (t) => `Explain "${t}" in simple English with a short example.`],
  example: ['Real-world example', 'e.g. message queues', (t) => `Explain "${t}" using real-world examples.`],
  guide: ['Step-by-step guide', 'e.g. deploy a static site on AWS', (t) => `Write a step-by-step learning guide for: ${t}`],
  compare: ['Compare two technologies', 'e.g. REST vs GraphQL', (t) => `Compare these technologies: ${t}. Cover differences, strengths, weaknesses and when to use each.`],
  code: ['Explain code', 'Paste a code snippet', (t) => `Explain this code step by step:\n\`\`\`\n${t}\n\`\`\``],
  summarize: ['Summarize documentation', 'Paste documentation text', (t) => `Summarize this documentation into key points:\n${t}`],
  architecture: ['Explain an architecture', 'e.g. a URL shortener', (t) => `Explain an architecture for: ${t}. List components, data flow and trade-offs.`],
  free: ['Ask anything', 'Your question', (t) => t],
};

const SYSTEM = { role: 'system', content: 'You are a friendly programming tutor. Use simple English, be accurate and concise, and use short Markdown.' };

export async function render(root, params) {
  const [{ apiKey, model }, saved] = await Promise.all([loadSettings(), loadChat()]);
  let messages = params.input ? [] : saved.messages;
  let busy = false;

  const thread = el('div', 'page flush');
  const input = el('textarea');
  input.maxLength = 12000;
  input.setAttribute('aria-label', 'Your question');
  input.value = params.input || '';
  const mode = select(Object.entries(MODES).map(([k, v]) => [k, v[0]]), params.mode || 'explain', () => setHint());
  const setHint = () => { input.placeholder = messages.length ? 'Ask a follow-up question' : MODES[mode.value][1]; };

  const send = button('Send', () => ask(), 'btn primary grow');
  const reset = button('New chat', async () => { if (busy) return; messages = []; await saveChat(messages); draw(); });

  const draw = (extra) => {
    clear(thread);
    for (const m of messages) thread.append(m.role === 'user' ? el('div', 'bubble-user', m.label || m.content) : card(markdown(m.content)));
    if (extra) thread.append(extra);
    mode.disabled = messages.length > 0; // after the first question, further ones are follow-ups
    reset.hidden = messages.length === 0;
    setHint();
  };

  async function ask(retryMessage) {
    const text = input.value.trim();
    if (busy || (!retryMessage && !text)) return;
    const message = retryMessage || { role: 'user', content: messages.length ? text : MODES[mode.value][2](text), label: text };
    if (!retryMessage) { messages.push(message); input.value = ''; }
    busy = true;
    send.disabled = true;
    draw(loading('Thinking…'));
    thread.lastChild.scrollIntoView({ block: 'end' });
    try {
      const reply = await chat([SYSTEM, ...messages.slice(-8).map(({ role, content }) => ({ role, content }))]);
      messages.push({ role: 'assistant', content: reply });
      await saveChat(messages);
      draw();
      thread.lastChild.scrollIntoView({ block: 'start' });
    } catch (err) {
      draw(errorBox(err.message, () => ask(message)));
    }
    busy = false;
    send.disabled = false;
  }

  const actions = el('div', 'row');
  actions.append(send, reset);
  if (!apiKey) root.append(card(el('strong', null, 'AI is optional'), el('p', 'muted', 'Add your own OpenRouter API key in Profile to use the tutor. Lessons, flashcards and daily quizzes work without it.')));
  root.append(field('Task', mode), thread, input, actions, el('span', 'muted', `Model: ${model}. Only what you type or pick here is sent to OpenRouter.`));
  draw();
}
